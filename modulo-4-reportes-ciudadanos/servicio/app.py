"""Rutas del microservicio de reportes ciudadanos (módulo 4)."""
import hmac
import time
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone
from typing import Literal

from fastapi import BackgroundTasks, FastAPI, Query, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field, ValidationError, field_validator

from .almacen import Almacen
from .avisos import Avisador, distancia_m, endpoint_valido
from .seguridad import verificar_token
from .validador import Validador

LIMITE_CUERPO = 2 * 1024 * 1024  # la foto llega comprimida a ~1024 px; 2 MB sobra
LARGO_FOTO = 1_600_000
DIAS_ATRAS = 30  # con la red mesh un reporte puede tardar en llegar, pero no más de esto

Categoria = Literal["inundacion", "deslizamiento", "lluvia_fuerte", "incendio_forestal", "sismo", "otro"]
Afectacion = Literal["viviendas", "via", "puente", "personas", "cultivos", "servicios"]


class Ubicacion(BaseModel):
    model_config = ConfigDict(extra="ignore")
    # Ecuador continental y Galápagos
    lat: float = Field(ge=-6, le=2.5)
    lon: float = Field(ge=-92.5, le=-75)
    precision_m: float | None = Field(default=None, ge=0, le=100_000)
    origen: Literal["gps", "manual"] | None = None


class ReporteEntrada(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(pattern=r"^[A-Za-z0-9-]{8,64}$")
    categoria: Categoria
    afectaciones: list[Afectacion] = Field(default_factory=list, max_length=6)
    gravedad: Literal["leve", "moderada", "grave"]
    personas_en_peligro: bool
    cod_parroquia: str = Field(pattern=r"^\d{6}$")
    ubicacion: Ubicacion | None = None
    fecha_evento: datetime
    descripcion: str | None = Field(default=None, max_length=140)
    foto: str | None = Field(default=None, max_length=LARGO_FOTO, pattern=r"^data:image/jpeg;base64,[A-Za-z0-9+/]+=*$")

    @field_validator("afectaciones")
    @classmethod
    def sin_repetidas(cls, valor):
        return list(dict.fromkeys(valor))

    @field_validator("descripcion")
    @classmethod
    def limpiar(cls, valor):
        valor = (valor or "").strip()
        return valor or None

    @field_validator("fecha_evento")
    @classmethod
    def fecha_razonable(cls, valor: datetime):
        if valor.tzinfo is None:
            valor = valor.replace(tzinfo=timezone.utc)
        ahora = datetime.now(timezone.utc)
        if valor > ahora + timedelta(hours=1) or valor < ahora - timedelta(days=DIAS_ATRAS):
            raise ValueError(f"la fecha debe estar entre hoy y {DIAS_ATRAS} días atrás")
        return valor


class Revision(BaseModel):
    decision: Literal["confirmado", "descartado"]
    nota: str | None = Field(default=None, max_length=200)

    @field_validator("nota")
    @classmethod
    def limpiar(cls, valor):
        valor = (valor or "").strip()
        return valor or None


# ---- SOS: pedido de ayuda de un toque ----
LIMITE_SOS = 8 * 1024
RADIO_SOS_KM = 2  # se avisa a los celulares suscritos a esta distancia
HORAS_SOS_ACTIVO = 6  # un SOS sin atender se muestra a los vecinos durante este tiempo
HORAS_PANEL_SOS = 48


class UbicacionSos(BaseModel):
    model_config = ConfigDict(extra="ignore")
    lat: float = Field(ge=-6, le=2.5)
    lon: float = Field(ge=-92.5, le=-75)
    precision_m: float | None = Field(default=None, ge=0, le=100_000)


class SosEntrada(BaseModel):
    """El mismo formato viajará después por la red mesh: id único, hora del celular y número de saltos."""
    model_config = ConfigDict(extra="ignore")
    id: str = Field(pattern=r"^[A-Za-z0-9-]{8,64}$")
    ubicacion: UbicacionSos
    personas: int = Field(default=1, ge=1, le=50)
    mensaje: str | None = Field(default=None, max_length=140)
    creado_en: datetime
    canal: Literal["internet", "mesh", "nodo"] = "internet"  # nodo: botón SOS de la estación ESP32
    saltos: int = Field(default=0, ge=0, le=20)
    endpoint: str | None = Field(default=None, max_length=1000)  # la suscripción de quien pide ayuda: a él no se le avisa

    @field_validator("mensaje")
    @classmethod
    def limpiar(cls, valor):
        valor = (valor or "").strip()
        return valor or None

    @field_validator("creado_en")
    @classmethod
    def fecha_razonable(cls, valor: datetime):
        if valor.tzinfo is None:
            valor = valor.replace(tzinfo=timezone.utc)
        ahora = datetime.now(timezone.utc)
        if valor > ahora + timedelta(hours=1) or valor < ahora - timedelta(days=2):
            raise ValueError("la hora del SOS no es válida")
        return valor


class Suscripcion(BaseModel):
    model_config = ConfigDict(extra="ignore")
    endpoint: str = Field(max_length=1000)
    p256dh: str = Field(pattern=r"^[A-Za-z0-9_-]{80,100}$")
    auth: str = Field(pattern=r"^[A-Za-z0-9_-]{16,32}$")
    lat: float = Field(ge=-6, le=2.5)
    lon: float = Field(ge=-92.5, le=-75)


class Baja(BaseModel):
    endpoint: str = Field(max_length=1000)


def _hace(horas: float) -> str:
    return (datetime.now(timezone.utc) - timedelta(hours=horas)).strftime("%Y-%m-%dT%H:%M:%S")


ROLES_OPERADOR = {"OPERADOR", "ADMIN"}

# Reportes sin cuenta: se permiten para emergencias, pero con límite por dirección IP para frenar el spam
ANONIMO = "anonimo"
ESTACION = "Estación comunitaria (ESP32)"
LIMITE_ANONIMOS = 5
# Los SOS que entrega la red mesh llegan sin cuenta y varios pueden salir por el mismo celular con internet:
# tienen su propio límite, más amplio (el mismo id llegando por dos caminos no cuenta dos veces: ya existe)
LIMITE_MESH = 30
VENTANA_ANONIMOS = 600  # segundos


class ErrorHttp(Exception):
    def __init__(self, estado: int, mensaje: str):
        self.estado, self.mensaje = estado, mensaje


def crear_app(validador: Validador, almacen: Almacen, secreto: str, avisador: Avisador | None = None,
              clave_dispositivo: str = "") -> FastAPI:
    app = FastAPI(title="Reportes ciudadanos", docs_url=None, redoc_url=None, openapi_url=None, redirect_slashes=False)

    @app.exception_handler(ErrorHttp)
    async def _error(_, e: ErrorHttp):
        return JSONResponse({"mensaje": e.mensaje}, status_code=e.estado)

    @app.middleware("http")
    async def _cabeceras(request: Request, siguiente):
        respuesta = await siguiente(request)
        respuesta.headers["Cache-Control"] = "no-store"
        respuesta.headers["X-Content-Type-Options"] = "nosniff"
        return respuesta

    def usuario(request: Request) -> dict:
        cabecera = request.headers.get("authorization", "")
        datos = verificar_token(cabecera[7:], secreto) if cabecera.startswith("Bearer ") else None
        if not datos or not datos.get("sub"):
            raise ErrorHttp(401, "Inicia sesión para continuar")
        return datos

    def usuario_opcional(request: Request) -> dict | None:
        """Sin cabecera Authorization es un reporte anónimo; con una cabecera inválida o vencida, 401."""
        return usuario(request) if request.headers.get("authorization") else None

    recientes: dict[str, deque] = defaultdict(deque)

    def limitar_anonimo(request: Request, canal: str = "internet") -> None:
        # Detrás de Nginx la IP real llega en X-Real-IP
        ip = request.headers.get("x-real-ip") or (request.client.host if request.client else "desconocida")
        limite = LIMITE_MESH if canal == "mesh" else LIMITE_ANONIMOS
        ahora = time.monotonic()
        cola = recientes[f"{canal}:{ip}"]
        while cola and ahora - cola[0] > VENTANA_ANONIMOS:
            cola.popleft()
        if len(cola) >= limite:
            raise ErrorHttp(429, "Demasiados reportes sin cuenta desde esta conexión. Espera unos minutos o inicia sesión.")
        cola.append(ahora)
        if len(recientes) > 10_000:
            recientes.clear()

    def es_estacion(request: Request) -> bool:
        """El módulo de alertas reenvía el botón SOS de la estación ESP32 con la clave del dispositivo."""
        recibida = request.headers.get("x-clave-dispositivo", "")
        return bool(clave_dispositivo) and hmac.compare_digest(recibida.encode(), clave_dispositivo.encode())

    def operador(request: Request) -> dict:
        datos = usuario(request)
        if datos.get("rol") not in ROLES_OPERADOR:
            raise ErrorHttp(403, "Solo los operadores pueden revisar reportes")
        return datos

    @app.get("/api/reportes/salud")
    def salud():
        return {"estado": "ok", "servicio": "reportes", "modelo": validador.meta["version"]}

    async def leer(request: Request, limite: int = LIMITE_SOS) -> bytes:
        if int(request.headers.get("content-length") or 0) > limite:
            raise ErrorHttp(413, "La solicitud es demasiado grande")
        cuerpo = b""
        async for parte in request.stream():
            cuerpo += parte
            if len(cuerpo) > limite:
                raise ErrorHttp(413, "La solicitud es demasiado grande")
        return cuerpo

    # ---- SOS ----
    def con_lugar(s: dict) -> dict:
        return {**s, "lugar": validador.lugar(s["cod_parroquia"]) if s.get("cod_parroquia") else None}

    def avisar_cercanos(s: dict, excluir: str | None) -> None:
        cercanas = []
        for sus in almacen.suscripciones_en_caja(s["lat"], s["lon"], RADIO_SOS_KM):
            d = distancia_m(s["lat"], s["lon"], sus["lat"], sus["lon"])
            if d <= RADIO_SOS_KM * 1000 and sus["endpoint"] != excluir:
                cercanas.append({**sus, "distancia_m": round(d, -1)})
        aviso = {"tipo": "sos", "id": s["id"], "personas": s["personas"]}
        caducadas = avisador.avisar(cercanas, aviso)
        if caducadas:
            almacen.desuscribir(caducadas)
        almacen.marcar_avisados(s["id"], len(cercanas) - len(caducadas))

    @app.get("/api/reportes/sos/clave")
    def clave_avisos():
        if not avisador:
            raise ErrorHttp(503, "Los avisos a celulares no están configurados en este servidor")
        return {"clave_publica": avisador.clave_publica, "radio_km": RADIO_SOS_KM}

    @app.post("/api/reportes/sos/suscripcion", status_code=204)
    async def suscribir(request: Request):
        if not avisador:
            raise ErrorHttp(503, "Los avisos a celulares no están configurados en este servidor")
        try:
            s = Suscripcion.model_validate_json(await leer(request))
        except ValidationError:
            raise ErrorHttp(422, "Suscripción no válida") from None
        if not endpoint_valido(s.endpoint):
            raise ErrorHttp(422, "Servicio de notificaciones no reconocido")
        almacen.suscribir(s.endpoint, s.p256dh, s.auth, s.lat, s.lon)

    @app.delete("/api/reportes/sos/suscripcion", status_code=204)
    async def desuscribir(request: Request):
        try:
            b = Baja.model_validate_json(await leer(request))
        except ValidationError:
            raise ErrorHttp(422, "Suscripción no válida") from None
        almacen.desuscribir([b.endpoint])

    @app.post("/api/reportes/sos")
    async def crear_sos(request: Request, tareas: BackgroundTasks):
        quien = usuario_opcional(request)
        try:
            s = SosEntrada.model_validate_json(await leer(request))
        except ValidationError as e:
            campos = sorted({str(err["loc"][0]) for err in e.errors() if err["loc"]})
            raise ErrorHttp(422, f"Datos del SOS no válidos: {', '.join(campos) or 'formato'}") from None

        # Un reintento o el mismo SOS llegando por la red mesh: se responde el que ya está y no se avisa otra vez
        existente = almacen.buscar_sos(s.id)
        if existente:
            return JSONResponse(con_lugar(existente), status_code=200)
        estacion = s.canal == "nodo"
        if estacion and not es_estacion(request):
            raise ErrorHttp(401, "Clave de dispositivo incorrecta")
        if not quien and not estacion:
            limitar_anonimo(request, s.canal)
        u = s.ubicacion
        almacen.guardar_sos({
            "id": s.id, "usuario_id": str(quien["sub"]) if quien else "estacion" if estacion else ANONIMO,
            "usuario_nombre": quien.get("nombre") if quien else ESTACION if estacion else None,
            "lat": u.lat, "lon": u.lon, "precision_m": u.precision_m, "personas": s.personas, "mensaje": s.mensaje,
            "cod_parroquia": validador.parroquia_cercana(u.lat, u.lon), "creado_en": s.creado_en.isoformat(),
            "canal": s.canal, "saltos": s.saltos,
        })
        guardado = almacen.buscar_sos(s.id)
        if avisador:
            tareas.add_task(avisar_cercanos, guardado, s.endpoint)
        return JSONResponse(con_lugar(guardado), status_code=201)

    @app.get("/api/reportes/sos/cercanos")
    def sos_cercanos(lat: float = Query(ge=-6, le=2.5), lon: float = Query(ge=-92.5, le=-75)):
        """SOS sin atender a menos de RADIO_SOS_KM: lo que ve un vecino en la app aunque no tenga notificaciones."""
        salida = []
        for s in almacen.sos_en_caja(lat, lon, RADIO_SOS_KM, _hace(HORAS_SOS_ACTIVO)):
            d = distancia_m(lat, lon, s["lat"], s["lon"])
            if d <= RADIO_SOS_KM * 1000:
                salida.append({**con_lugar(s), "distancia_m": round(d, -1)})
        return {"radio_km": RADIO_SOS_KM, "sos": sorted(salida, key=lambda s: s["distancia_m"])}

    @app.get("/api/reportes/sos/activos")
    def sos_panel(request: Request):
        operador(request)
        return {"sos": [con_lugar(s) for s in almacen.sos_desde(_hace(HORAS_PANEL_SOS), operador=True)]}

    @app.get("/api/reportes/sos/{id_}")
    def ver_sos(id_: str):
        s = almacen.buscar_sos(id_)
        if not s or s["recibido_en"] < _hace(24):
            raise ErrorHttp(404, "Ese pedido de ayuda ya no está disponible")
        return con_lugar(s)

    @app.patch("/api/reportes/sos/{id_}/atendido")
    def atender(id_: str, request: Request):
        quien = operador(request)
        if not almacen.atender_sos(id_, str(quien["sub"])):
            if not almacen.buscar_sos(id_):
                raise ErrorHttp(404, "SOS no encontrado")
        return con_lugar(almacen.buscar_sos(id_, operador=True))

    # Nginx solo reenvía /api/reportes/... (con barra), así que se aceptan las dos formas
    @app.post("/api/reportes/")
    @app.post("/api/reportes")
    async def crear(request: Request):
        quien = usuario_opcional(request)
        dueno = str(quien["sub"]) if quien else ANONIMO
        if int(request.headers.get("content-length") or 0) > LIMITE_CUERPO:
            raise ErrorHttp(413, "El reporte es demasiado grande")
        cuerpo = b""
        async for parte in request.stream():
            cuerpo += parte
            if len(cuerpo) > LIMITE_CUERPO:
                raise ErrorHttp(413, "El reporte es demasiado grande")
        try:
            r = ReporteEntrada.model_validate_json(cuerpo)
        except ValidationError as e:
            campos = sorted({str(err["loc"][0]) for err in e.errors() if err["loc"]})
            raise ErrorHttp(422, f"Datos del reporte no válidos: {', '.join(campos) or 'formato'}") from None

        # El mismo reporte puede llegar dos veces (reintentos o, más adelante, la red mesh): se responde el que ya está
        existente = almacen.buscar(r.id)
        if existente:
            if almacen.dueno(r.id) != dueno:
                raise ErrorHttp(409, "Ese identificador de reporte ya existe")
            return JSONResponse({**existente, "lugar": validador.lugar(existente["cod_parroquia"])}, status_code=200)

        if not validador.existe_parroquia(r.cod_parroquia):
            raise ErrorHttp(422, "Parroquia desconocida")

        if not quien:
            limitar_anonimo(request)
        resultado = validador.validar(r.cod_parroquia, r.categoria, r.fecha_evento.date())
        if not quien:
            # Sin cuenta el modelo igual calcula la probabilidad, pero siempre decide un operador
            resultado = {**resultado, "estado": "en_revision", "motivo": "sin_cuenta"}
        u = r.ubicacion
        almacen.guardar({
            "id": r.id, "usuario_id": dueno, "usuario_nombre": quien.get("nombre") if quien else None,
            "categoria": r.categoria, "gravedad": r.gravedad, "afectaciones": r.afectaciones,
            "personas_en_peligro": r.personas_en_peligro, "cod_parroquia": r.cod_parroquia,
            "lat": u.lat if u else None, "lon": u.lon if u else None,
            "precision_m": u.precision_m if u else None, "origen_ubicacion": u.origen if u else None,
            "localidad": validador.localidad(r.cod_parroquia, u.lat if u else None, u.lon if u else None),
            "descripcion": r.descripcion, "foto": r.foto,
            "fecha_evento": r.fecha_evento.isoformat(),
            "estado": resultado["estado"], "probabilidad": resultado["probabilidad"], "motivo": resultado["motivo"],
        })
        return JSONResponse({**almacen.buscar(r.id), "lugar": validador.lugar(r.cod_parroquia)}, status_code=201)

    @app.get("/api/reportes/mios")
    def mios(request: Request):
        return {"reportes": almacen.de_usuario(str(usuario(request)["sub"]))}

    # ---- Mapa de alerta temprana (módulo 1): público y sin datos personales ----
    @app.get("/api/reportes/mapa")
    def mapa(horas: int = Query(48, ge=1, le=168)):
        desde = (datetime.now(timezone.utc) - timedelta(hours=horas)).strftime("%Y-%m-%dT%H:%M:%S")
        salida = []
        for r in almacen.para_mapa(desde):
            lugar = validador.lugar(r["cod_parroquia"])
            p = validador.parroquias.loc[r["cod_parroquia"]]
            # Con GPS que coincide con la parroquia se usa el punto redondeado a ~100 m; si no, el centro de la parroquia
            if r["localidad"] == "confirmada" and r["lat"] is not None:
                lat, lon, aproximada = round(r["lat"], 3), round(r["lon"], 3), False
            else:
                lat, lon, aproximada = round(float(p["lat"]), 4), round(float(p["lon"]), 4), True
            salida.append({"id": r["id"], "categoria": r["categoria"], "gravedad": r["gravedad"],
                           "personas_en_peligro": bool(r["personas_en_peligro"]), "estado": r["estado"],
                           "revision": r["revision"], "recibido_en": r["recibido_en"], "lat": lat, "lon": lon,
                           "ubicacion_aproximada": aproximada, "lugar": lugar})
        return {"horas": horas, "reportes": salida}

    # ---- Panel del operador ----
    @app.get("/api/reportes/revision")
    def pendientes(request: Request, estado: Literal["en_revision", "probable", "todos"] = "todos",
                   revisados: bool = False):
        operador(request)
        reportes = almacen.para_revision(None if estado == "todos" else estado, revisados)
        return {"reportes": [{**r, "lugar": validador.lugar(r["cod_parroquia"])} for r in reportes]}

    @app.patch("/api/reportes/{id_}/revision")
    async def revisar(id_: str, request: Request):
        quien = operador(request)
        try:
            r = Revision.model_validate_json(await request.body())
        except ValidationError:
            raise ErrorHttp(422, "La decisión debe ser confirmado o descartado") from None
        if not almacen.revisar(id_, r.decision, str(quien["sub"]), r.nota):
            raise ErrorHttp(404, "Reporte no encontrado")
        return {**almacen.buscar(id_), "lugar": validador.lugar(almacen.buscar(id_)["cod_parroquia"])}

    return app
