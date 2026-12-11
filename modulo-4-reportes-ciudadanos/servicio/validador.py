"""Aplica el Modelo 2 (modelo-2/) a un reporte. Es la misma lógica de la sección 9.1 del notebook."""
import json
import math
from datetime import date
from pathlib import Path

import joblib
import numpy as np
import pandas as pd

from .lluvia import lluvia_reciente

LIMITE_KM = 35  # GPS a más de esto del punto de la parroquia: la ubicación no coincide


def _distancia_km(lat1, lon1, lat2, lon2):
    r = math.radians
    a = math.sin(r(lat2 - lat1) / 2) ** 2 + math.cos(r(lat1)) * math.cos(r(lat2)) * math.sin(r(lon2 - lon1) / 2) ** 2
    return 6371 * 2 * math.asin(math.sqrt(a))


class Validador:
    def __init__(self, carpeta: Path, buscar_lluvia=lluvia_reciente):
        self.modelo = joblib.load(carpeta / "modelo_validacion.joblib")
        self.meta = json.loads((carpeta / "metadatos.json").read_text(encoding="utf-8"))
        parroquias = pd.read_csv(carpeta / "parroquias.csv", dtype={"cod_parroquia": str, "cod_canton": str})
        self.parroquias = parroquias.set_index("cod_parroquia")
        hist = pd.read_csv(carpeta / "historial.csv", dtype={"cod_parroquia": str})
        self.historial = hist.set_index(["cod_parroquia", "categoria"])
        hist_mes = pd.read_csv(carpeta / "historial_mes.csv", dtype={"cod_parroquia": str})
        self.historial_mes = hist_mes.set_index(["cod_parroquia", "categoria", "mes"])["historial_parroquia_mes"]
        normal = pd.read_csv(carpeta / "lluvia_normal.csv")
        self.normal = normal.set_index(["celda_lat", "celda_lon", "mes"])["lluvia_normal"]
        self.columnas = self.meta["variables_numericas"] + self.meta["variables_categoricas"]
        self.buscar_lluvia = buscar_lluvia

    def existe_parroquia(self, cod: str) -> bool:
        return cod in self.parroquias.index

    def lugar(self, cod: str) -> dict:
        p = self.parroquias.loc[cod]
        return {"parroquia": p["parroquia"], "canton": p["canton"], "provincia": p["provincia"]}

    def parroquia_cercana(self, lat: float, lon: float) -> str | None:
        """Código de la parroquia cuyo punto está más cerca (o None si el más cercano queda a más de LIMITE_KM)."""
        p = self.parroquias
        lat_r, lon_r = np.radians(p["lat"].to_numpy(float)), np.radians(p["lon"].to_numpy(float))
        a = (np.sin((lat_r - math.radians(lat)) / 2) ** 2
             + np.cos(lat_r) * math.cos(math.radians(lat)) * np.sin((lon_r - math.radians(lon)) / 2) ** 2)
        km = 6371 * 2 * np.arcsin(np.sqrt(a))
        i = int(np.argmin(km))
        return str(p.index[i]) if km[i] <= LIMITE_KM else None

    def localidad(self, cod: str, lat: float | None, lon: float | None) -> str:
        """¿El GPS del celular cae cerca de la parroquia que se reportó?"""
        if lat is None or lon is None:
            return "sin_gps"
        p = self.parroquias.loc[cod]
        return "confirmada" if _distancia_km(lat, lon, p["lat"], p["lon"]) <= LIMITE_KM else "no_coincide"

    def validar(self, cod: str, categoria: str, fecha: date) -> dict:
        if categoria not in self.meta["umbral_por_categoria"]:
            return {"estado": "en_revision", "probabilidad": None, "motivo": "categoria_sin_modelo"}
        p = self.parroquias.loc[cod]
        lluvia = self.buscar_lluvia(float(p["celda_lat"]), float(p["celda_lon"]), fecha)
        if lluvia is None:
            return {"estado": "en_revision", "probabilidad": None, "motivo": "sin_datos_de_lluvia"}
        mes = fecha.month
        try:
            h = self.historial.loc[(cod, categoria)]
            historial = {k: float(h[k]) for k in ("historial_parroquia", "historial_canton", "actividad_log")}
        except KeyError:
            historial = {"historial_parroquia": 0.0, "historial_canton": 0.0, "actividad_log": 0.0}
        normal = float(self.normal.get((p["celda_lat"], p["celda_lon"], mes), lluvia["lluvia_mes"]))
        fila = {
            **historial,
            "historial_parroquia_mes": float(self.historial_mes.get((cod, categoria, mes), 0.0)),
            **{k: lluvia[k] for k in ("lluvia_mes", "lluvia_max_1d", "lluvia_max_3d", "lluvia_mes_anterior")},
            "anomalia_lluvia": lluvia["lluvia_mes"] / (normal + 1),
            "area_inundable_log": float(p["area_inundable_log"]),
            "area_inundable_alta_log": float(p["area_inundable_alta_log"]),
            "susceptibilidad_mm": float(p["susceptibilidad_mm"]),
            "mes_sin": float(np.sin(2 * np.pi * mes / 12)),
            "mes_cos": float(np.cos(2 * np.pi * mes / 12)),
            "categoria": categoria, "region": p["region"], "provincia": p["provincia"],
        }
        probabilidad = float(self.modelo.predict_proba(pd.DataFrame([fila])[self.columnas])[:, 1][0])
        umbral = self.meta["umbral_por_categoria"][categoria]
        return {
            "estado": "probable" if probabilidad >= umbral else "en_revision",
            "probabilidad": round(probabilidad, 3),
            "motivo": "modelo",
            "lluvia_30_dias_mm": lluvia["lluvia_mes"],
        }
