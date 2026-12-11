"""Rutas del microservicio de alerta temprana (módulo 1). Las alertas son públicas: no piden cuenta."""
import logging
from collections.abc import Callable

from fastapi import BackgroundTasks, FastAPI, Header, Query, Request
from fastapi.responses import JSONResponse, Response

from . import fuentes
from .estado import Estado
from .riesgo import AVISOS, NIVELES, nivel_personal
#GPS
import hmac
import os
from datetime import datetime, timezone
from pydantic import BaseModel, Field

INCLINACION_MEDIA, INCLINACION_ALTA = 5, 15

class ErrorHttp(Exception):
    def __init__(self, estado: int, mensaje: str):
        self.estado, self.mensaje = estado, mensaje

class Lectura(BaseModel):
    """ Datos del ESP32, ubicacion, inclinacion, SOS """
    lat: float = Field(ge=-6, le=2.5)
    lon: float = Field(ge=-82, le=-74)
    inclinacion: float = Field(ge=0, le=90)
    sos: bool = False
    modo: str = Field(default="real", pattern="^(real|demo)$")

def crear_app(estado: Estado, enviar_sos: Callable[[float, float, str], None] = fuentes.enviar_sos_estacion) -> FastAPI:
    app = FastAPI(title="Alerta temprana", docs_url=None, redoc_url=None, openapi_url=None, redirect_slashes=False)

    @app.exception_handler(ErrorHttp)
    async def _error(_, e: ErrorHttp):
        return JSONResponse({"mensaje": e.mensaje}, status_code=e.estado)

    @app.middleware("http")
    async def _cabeceras(request: Request, siguiente):
        respuesta = await siguiente(request)
        respuesta.headers.setdefault("Cache-Control", "no-store")
        respuesta.headers["X-Content-Type-Options"] = "nosniff"
        return respuesta

    @app.get("/api/alertas/salud")
    def salud():
        return {"estado": "ok", "servicio": "alertas", "cuencas": len(estado.cuencas)}

    # Capas fijas del mapa: el navegador las guarda un día
    @app.get("/api/alertas/capas/cuencas")
    def capas_cuencas():
        return Response(estado.geo_cuencas, media_type="application/geo+json", headers={"Cache-Control": "public, max-age=86400"})

    @app.get("/api/alertas/capas/rios")
    def capas_rios():
        return Response(estado.geo_rios, media_type="application/geo+json", headers={"Cache-Control": "public, max-age=86400"})

    @app.get("/api/alertas/riesgo")
    def riesgo_actual():
        """Nivel de riesgo de cada cuenca, las fuentes usadas y los reportes ciudadanos recientes."""
        datos = estado.riesgo()
        resumen = {n: sum(1 for c in datos["cuencas"].values() if c["nivel"] == n) for n in NIVELES}
        # Cada cuenca lleva los códigos de sus parroquias para mostrar nombres de lugares en el mapa
        cuencas = {cid: {**c, "parroquias": estado.cuencas[cid]["parroquias"],
                         "centro": estado.cuencas[cid]["centro"]} for cid, c in datos["cuencas"].items()}
        return {**datos, "cuencas": cuencas, "resumen": resumen}

    @app.get("/api/alertas/mi-zona")
    def mi_zona(lat: float = Query(ge=-6, le=2.5), lon: float = Query(ge=-82, le=-74)):
        """Riesgo en la cuenca donde está la persona (GPS del ESP32, del celular o del navegador)."""
        cid = estado.cuenca_de(lat, lon)
        if not cid:
            raise ErrorHttp(404, "Tu ubicación no está dentro de una cuenca de Ecuador continental")
        datos = estado.riesgo()
        c = datos["cuencas"][cid]
        arriba = [{"cuenca": str(a), "nivel": datos["cuencas"][str(a)]["nivel"]}
                  for a in estado.cuencas[cid]["aguas_arriba"] if datos["cuencas"][str(a)]["nivel"] != "bajo"]
        rio = estado.rio_cercano(lat, lon)
        nivel_rio = datos["cuencas"][rio["cuenca"]]["nivel"] if rio and rio["cuenca"] in datos["cuencas"] else None
        nivel, motivo_rio = nivel_personal(c["nivel"], nivel_rio, rio["km"] if rio else None)
        return {
            "cuenca": cid,
            "parroquias": estado.cuencas[cid]["parroquias"],
            "centro": estado.cuencas[cid]["centro"],
            "nivel": nivel,
            "nivel_cuenca": c["nivel"],
            "aviso": AVISOS[nivel],
            "motivos": [motivo_rio, *c["motivos"]],
            "rio_cercano": {**rio, "nivel": nivel_rio} if rio else None,
            "datos": {k: v for k, v in c.items() if k not in ("motivos", "nivel", "nivel_propio", "cuencas_arriba_en_alto")},
            "aguas_arriba_en_riesgo": arriba,
            "fuentes": datos["fuentes"],
        }

    clave = os.environ.get("CLAVE_DISPOSITIVO", "")
    nodo: dict = {} #  ultima lectura de un nodo y en memoria

    @app.post("/api/alertas/lecturas")
    def recibir_lectura(lectura: Lectura, tareas: BackgroundTasks, x_clave_dispositivo: str = Header(default="")):
        """Avisa si el terreno se mueve o si alguien presiono el boton SOS"""
        if not clave or not hmac.compare_digest(x_clave_dispositivo.encode(), clave.encode()):
            raise ErrorHttp(401,"Clave de dispositivo incorrecta")
        motivos = []
        if lectura.sos:
            motivos.append("Se activo el boton SOS")
        if lectura.inclinacion >= INCLINACION_MEDIA:
            motivos.append(f"El terreno se inclino {lectura.inclinacion:.0f}°: posible deslizamiento")
        nivel = ("alto" if lectura.sos or lectura.inclinacion >= INCLINACION_ALTA
                 else "medio" if lectura.inclinacion >= INCLINACION_MEDIA else "bajo")
        # Solo al pulsar (antes no estaba en SOS): la estación repite la lectura cada 10 s
        if lectura.sos and not nodo.get("sos"):
            tareas.add_task(reenviar_sos, lectura.lat, lectura.lon)
        nodo.update(lectura.model_dump(), nivel=nivel, motivos=motivos,
                    cuenca=estado.cuenca_de(lectura.lat, lectura.lon),
                    hora=datetime.now(timezone.utc).isoformat(timespec="seconds"))
        return {"nivel": nivel}
    
    def reenviar_sos(lat: float, lon: float) -> None:
        try:
            enviar_sos(lat, lon, clave)
        except Exception:  # noqa: BLE001 (si el módulo 4 no está, la estación sigue en el mapa)
            logging.getLogger("alertas").exception("No se pudo reenviar el SOS de la estación al módulo 4")

    @app.get("/api/alertas/nodo")
    def ultimo_nodo():
        """Ultima lectura"""
        if not nodo:
            raise ErrorHttp(404, "No hay lecturas de nodo")
        return nodo
    
    return app
