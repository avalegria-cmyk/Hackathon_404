"""Prepara las capas del mapa del módulo 1 a partir de HydroSHEDS (no se suben los datos crudos).

Entrada (datos-entrenamiento/, ignorada por git):
  hydrosheds/rios/HydroRIVERS_v10_sa.gdb        ríos de Sudamérica con su red (qué tramo desemboca en cuál)
  hydrosheds/cuencas/hybas_sa_lev08_v1c.shp     cuencas de nivel 8 (~870 km² en promedio)
  ../modulo-4-reportes-ciudadanos/modelo-2/parroquias.csv   punto de cada parroquia
  ../modulo-4-reportes-ciudadanos/datos-entrenamiento/sngr_eventos_peligrosos_2010_2023.csv  eventos con coordenadas

Salida (capas/, sí se sube):
  cuencas.geojson   polígonos simplificados de las cuencas de Ecuador
  rios.geojson      ríos principales (orden de Strahler >= 4) con la cuenca a la que pertenecen
  rios_cercania.geojson  ríos de orden >= 3 (no se dibujan): para medir qué tan cerca del río está una persona
  cuencas.json      por cuenca: centro, punto de salida del río principal, área, cuencas aguas arriba y parroquias

Uso: entrenamiento/.venv/bin/python entrenamiento/preparar_capas.py   (desde modulo-1-alerta-temprana)
"""
import json
import warnings
from pathlib import Path

import geopandas as gpd
import pandas as pd

RAIZ = Path(__file__).resolve().parent.parent
CRUDOS = RAIZ / "datos-entrenamiento" / "hydrosheds"
MOD4 = RAIZ.parent / "modulo-4-reportes-ciudadanos"
SALIDA = RAIZ / "capas"
CAJA = (-81.5, -5.3, -74.8, 1.9)  # Ecuador continental con margen para cuencas que vienen de Colombia y Perú
ORDEN_CERCANIA = 3  # ríos que cuentan para la distancia de una persona al río
ORDEN_MINIMO = 4  # ríos que se dibujan; el punto de caudal usa todos los tramos
TOLERANCIA = 0.004  # grados (~400 m) para simplificar las líneas


def main():
    SALIDA.mkdir(exist_ok=True)
    cuencas = gpd.read_file(CRUDOS / "cuencas" / "hybas_sa_lev08_v1c.shp", bbox=CAJA)
    cuencas = cuencas[["HYBAS_ID", "NEXT_DOWN", "SUB_AREA", "UP_AREA", "geometry"]].rename(columns={
        "HYBAS_ID": "id", "NEXT_DOWN": "aguas_abajo", "SUB_AREA": "area_km2", "UP_AREA": "area_arriba_km2"})

    # Cuencas de Ecuador: las que tienen al menos una parroquia o un evento del SNGR dentro
    parroquias = pd.read_csv(MOD4 / "modelo-2" / "parroquias.csv", dtype={"cod_parroquia": str})
    p_geo = gpd.GeoDataFrame(parroquias, geometry=gpd.points_from_xy(parroquias.lon, parroquias.lat), crs=4326)
    eventos = pd.read_csv(MOD4 / "datos-entrenamiento" / "sngr_eventos_peligrosos_2010_2023.csv",
                          usecols=["LATITUD", "LONGITUD"]).dropna()
    e_geo = gpd.GeoDataFrame(geometry=gpd.points_from_xy(eventos.LONGITUD, eventos.LATITUD), crs=4326)
    con_parroquia = gpd.sjoin(p_geo, cuencas[["id", "geometry"]], predicate="within")
    con_evento = gpd.sjoin(e_geo, cuencas[["id", "geometry"]], predicate="within")
    en_ecuador = set(con_parroquia["id"]) | set(con_evento["id"][con_evento.groupby("id")["id"].transform("size") >= 3])

    # Red de cuencas: para cada una, todas las que drenan hacia ella (incluidas las de Colombia o Perú)
    abajo = dict(zip(cuencas["id"], cuencas["aguas_abajo"]))
    arriba = {c: set() for c in abajo}
    for c in abajo:
        actual, vistos = abajo[c], 0
        while actual in arriba and vistos < 500:
            arriba[actual].add(c)
            actual, vistos = abajo[actual], vistos + 1

    # Ríos principales y la cuenca a la que pertenece cada tramo (por su punto medio)
    todos = gpd.read_file(next((CRUDOS / "rios").glob("*.gdb")), bbox=CAJA)
    todos = todos[["HYRIV_ID", "NEXT_DOWN", "ORD_STRA", "UPLAND_SKM", "DIS_AV_CMS", "geometry"]]
    medio = todos.copy()
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")  # el punto medio en grados basta para ubicar el tramo
        medio["geometry"] = todos.geometry.interpolate(0.5, normalized=True)
    todos["cuenca"] = gpd.sjoin(medio, cuencas[["id", "geometry"]], predicate="within")["id"].reindex(todos.index)
    todos = todos[todos["cuenca"].isin(en_ecuador)].copy()
    rios = todos[todos["ORD_STRA"] >= ORDEN_MINIMO].copy()
    cercania = todos[todos["ORD_STRA"] >= ORDEN_CERCANIA].copy()

    # Punto de salida de cada cuenca: el final del tramo con más área drenada (donde se mide el caudal)
    salida = {}
    for cid, grupo in todos.groupby("cuenca"):
        tramo = grupo.loc[grupo["UPLAND_SKM"].idxmax()]
        x, y = list(tramo.geometry.geoms)[-1].coords[-1] if tramo.geometry.geom_type == "MultiLineString" else tramo.geometry.coords[-1]
        salida[int(cid)] = {"lat": round(y, 4), "lon": round(x, 4), "area_drenada_km2": round(float(tramo["UPLAND_SKM"])),
                            "caudal_medio_m3s": round(float(tramo["DIS_AV_CMS"]), 1)}

    ec = cuencas[cuencas["id"].isin(en_ecuador)].copy()
    centro = ec.geometry.representative_point()
    parroquias_por_cuenca = con_parroquia.groupby("id")["cod_parroquia"].apply(list).to_dict()
    detalle = {}
    for fila, punto in zip(ec.itertuples(), centro):
        cid = int(fila.id)
        detalle[str(cid)] = {
            "centro": {"lat": round(punto.y, 4), "lon": round(punto.x, 4)},
            "salida": salida.get(cid),
            "area_km2": round(float(fila.area_km2), 1),
            "area_arriba_km2": round(float(fila.area_arriba_km2), 1),
            "aguas_abajo": int(fila.aguas_abajo) if int(fila.aguas_abajo) in en_ecuador else None,
            "aguas_arriba": sorted(int(a) for a in arriba[cid] if a in en_ecuador),
            "aguas_arriba_fuera": len([a for a in arriba[cid] if a not in en_ecuador]),
            "parroquias": parroquias_por_cuenca.get(cid, []),
        }

    ec["geometry"] = ec.geometry.simplify(TOLERANCIA, preserve_topology=True)
    ec["id"] = ec["id"].astype("int64")
    ec[["id", "area_km2", "geometry"]].to_file(SALIDA / "cuencas.geojson", driver="GeoJSON", COORDINATE_PRECISION=4)
    rios["geometry"] = rios.geometry.simplify(TOLERANCIA)
    rios = rios.rename(columns={"HYRIV_ID": "id", "ORD_STRA": "orden"})
    rios["cuenca"] = rios["cuenca"].astype("int64")
    rios[["id", "orden", "cuenca", "geometry"]].to_file(SALIDA / "rios.geojson", driver="GeoJSON", COORDINATE_PRECISION=4)
    cercania["geometry"] = cercania.geometry.simplify(TOLERANCIA)
    cercania = cercania.rename(columns={"HYRIV_ID": "id", "ORD_STRA": "orden"})
    cercania["cuenca"] = cercania["cuenca"].astype("int64")
    cercania[["orden", "cuenca", "geometry"]].to_file(SALIDA / "rios_cercania.geojson", driver="GeoJSON", COORDINATE_PRECISION=4)
    (SALIDA / "cuencas.json").write_text(json.dumps(detalle, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    sin_salida = sum(1 for d in detalle.values() if not d["salida"])
    print(f"{len(ec)} cuencas en Ecuador ({sin_salida} sin río principal), {len(rios)} tramos de río")
    for f in ("cuencas.geojson", "rios.geojson", "rios_cercania.geojson", "cuencas.json"):
        print(f, round((SALIDA / f).stat().st_size / 1e6, 2), "MB")


if __name__ == "__main__":
    main()
