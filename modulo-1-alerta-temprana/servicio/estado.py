"""Capas del mapa y datos en tiempo real guardados en memoria, con su tiempo de vida."""
import json
import logging
import threading
import time
from datetime import datetime, timezone
from pathlib import Path

from shapely.geometry import Point, shape
from shapely.strtree import STRtree

from . import fuentes, riesgo

log = logging.getLogger("alertas")

# Cada cuánto se vuelve a pedir cada fuente (segundos). Open-Meteo es gratis hasta 10.000 consultas al día
VIDA = {"lluvia": 60 * 60, "caudal": 6 * 60 * 60, "reportes": 2 * 60}


class Estado:
    def __init__(self, carpeta_capas: Path, buscar=None):
        self.cuencas = json.loads((carpeta_capas / "cuencas.json").read_text(encoding="utf-8"))
        self.geo_cuencas = (carpeta_capas / "cuencas.geojson").read_bytes()
        self.geo_rios = (carpeta_capas / "rios.geojson").read_bytes()
        poligonos = json.loads(self.geo_cuencas)["features"]
        self._ids = [str(f["properties"]["id"]) for f in poligonos]
        self._formas = [shape(f["geometry"]) for f in poligonos]
        self._arbol = STRtree(self._formas)
        rios = json.loads((carpeta_capas / "rios_cercania.geojson").read_bytes())["features"]
        self._rios = [shape(f["geometry"]) for f in rios]
        self._rios_info = [(str(f["properties"]["cuenca"]), f["properties"]["orden"]) for f in rios]
        self._arbol_rios = STRtree(self._rios)
        self._orden = list(self.cuencas)
        self.buscar = buscar or {"lluvia": fuentes.lluvia, "caudal": fuentes.caudal, "reportes": fuentes.reportes}
        self._datos = {"lluvia": {}, "caudal": {}, "reportes": []}
        self._proximo = {"lluvia": 0.0, "caudal": 0.0, "reportes": 0.0}
        self._estado_fuente = {"lluvia": "sin_datos", "caudal": "sin_datos", "reportes": "sin_datos"}
        self._actualizado = {}
        self._riesgo = None
        self._lock = threading.Lock()

    def cuenca_de(self, lat: float, lon: float) -> str | None:
        punto = Point(lon, lat)
        for i in self._arbol.query(punto):
            if self._formas[i].contains(punto):
                return self._ids[i]
        return None

    def rio_cercano(self, lat: float, lon: float) -> dict | None:
        """Tramo de río (orden 3 o más) más cercano: su cuenca, su orden y la distancia en km."""
        indice, distancia = self._arbol_rios.query_nearest(Point(lon, lat), return_distance=True, max_distance=0.5)
        if not len(indice):
            return None
        cuenca, orden = self._rios_info[int(indice[0])]
        # Cerca del ecuador un grado mide ~111 km en ambos ejes; basta para comparar con umbrales de 1 y 2 km
        return {"cuenca": cuenca, "orden": orden, "km": round(float(distancia[0]) * 111.2, 2)}

    def _refrescar(self, fuente: str) -> bool:
        if time.monotonic() < self._proximo[fuente]:
            return False
        try:
            if fuente == "lluvia":
                puntos = [(self.cuencas[c]["centro"]["lat"], self.cuencas[c]["centro"]["lon"]) for c in self._orden]
                self._datos[fuente] = dict(zip(self._orden, self.buscar["lluvia"](puntos)))
            elif fuente == "caudal":
                puntos = [(self.cuencas[c]["salida"]["lat"], self.cuencas[c]["salida"]["lon"]) for c in self._orden]
                self._datos[fuente] = dict(zip(self._orden, self.buscar["caudal"](puntos)))
            else:
                self._datos[fuente] = self.buscar["reportes"]()
            self._estado_fuente[fuente] = "ok"
            self._actualizado[fuente] = datetime.now(timezone.utc).isoformat(timespec="seconds")
        except Exception as error:  # noqa: BLE001 (una fuente caída no debe tumbar el mapa)
            log.warning("No se pudo actualizar %s: %s", fuente, error)
            self._estado_fuente[fuente] = "error"
        # Si falla no se reintenta en cada solicitud: se espera un minuto
        self._proximo[fuente] = time.monotonic() + (VIDA[fuente] if self._estado_fuente[fuente] == "ok" else 60)
        return True

    def riesgo(self) -> dict:
        with self._lock:
            cambio = [self._refrescar(f) for f in ("lluvia", "caudal", "reportes")]
            if any(cambio) or self._riesgo is None:
                reportes = []
                por_cuenca: dict[str, list] = {}
                for r in self._datos["reportes"]:
                    cid = self.cuenca_de(r["lat"], r["lon"])
                    reportes.append({**r, "cuenca": cid})
                    if cid:
                        por_cuenca.setdefault(cid, []).append(r)
                self._riesgo = {
                    "calculado": datetime.now(timezone.utc).isoformat(timespec="seconds"),
                    "fuentes": {f: {"estado": self._estado_fuente[f], "actualizado": self._actualizado.get(f)}
                                for f in self._estado_fuente},
                    "cuencas": riesgo.calcular(self.cuencas, self._datos["lluvia"], self._datos["caudal"], por_cuenca),
                    "reportes": reportes,
                }
            return self._riesgo
