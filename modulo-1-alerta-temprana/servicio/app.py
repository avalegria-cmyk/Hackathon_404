"""Rutas del microservicio de alerta temprana (módulo 1). Las alertas son públicas: no piden cuenta."""
from fastapi import FastAPI, Query, Request
from fastapi.responses import JSONResponse, Response

from .estado import Estado
from .riesgo import AVISOS, NIVELES, nivel_personal


class ErrorHttp(Exception):
    def __init__(self, estado: int, mensaje: str):
        self.estado, self.mensaje = estado, mensaje


def crear_app(estado: Estado) -> FastAPI:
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

    return app
