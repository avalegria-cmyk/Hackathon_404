"""Nivel de riesgo de crecida por cuenca, con reglas sobre datos en tiempo real.

Es la primera versión del módulo: reglas claras y explicables. Más adelante el Random Forest (entrenado con
las inundaciones del SNGR) reemplaza los umbrales de lluvia; el caudal y los reportes se mantienen como señales.

Señales:
1. Lluvia en la propia cuenca: el día más lluvioso entre los 3 días pasados, hoy y los 2 de pronóstico.
2. Lluvia aguas arriba: acumulado de esos 6 días promediado por área en la cuenca y todas las que drenan hacia ella.
3. Caudal (GloFAS): el mayor caudal de hoy a 3 días frente a su mediana histórica para esa fecha.
4. Propagación: si una cuenca aguas arriba está en riesgo alto por lluvia o caudal, la cuenca queda al menos en medio.
5. Reportes ciudadanos del módulo 4 de las últimas 48 horas dentro de la cuenca.
"""

NIVELES = ["bajo", "medio", "alto"]

# Umbrales provisionales (mm y veces la mediana). Se ajustan con el Random Forest
LLUVIA_DIA = {"alto": 60.0, "medio": 35.0}
LLUVIA_ARRIBA = {"alto": 150.0, "medio": 90.0}
CAUDAL_RAZON = {"alto": 2.0, "medio": 1.4}
CAUDAL_MINIMO = 5.0  # m³/s: en quebradas muy pequeñas la razón no dice mucho

CATEGORIAS_AGUA = {"inundacion", "lluvia_fuerte", "deslizamiento"}


def _nivel(valor, umbrales) -> str:
    if valor is None:
        return "bajo"
    if valor >= umbrales["alto"]:
        return "alto"
    return "medio" if valor >= umbrales["medio"] else "bajo"


def _maximo(*niveles: str) -> str:
    return max(niveles, key=NIVELES.index)


def calcular(cuencas: dict, lluvias: dict, caudales: dict, reportes_por_cuenca: dict) -> dict:
    """cuencas: el contenido de capas/cuencas.json. lluvias/caudales: por id de cuenca (o ausentes).

    Devuelve por id: nivel, motivos y los números que lo explican.
    """
    resultado = {}
    for cid, c in cuencas.items():
        ll = lluvias.get(cid)
        q = caudales.get(cid)
        datos = {"lluvia_max_dia_mm": None, "lluvia_6_dias_mm": None, "lluvia_arriba_mm": None,
                 "caudal_hoy_m3s": None, "caudal_normal_m3s": None, "caudal_max_3d_m3s": None, "razon_caudal": None}
        if ll:
            datos["lluvia_max_dia_mm"] = round(max(ll["mm"]), 1)
            datos["lluvia_6_dias_mm"] = round(sum(ll["mm"]), 1)
        # Lluvia aguas arriba: promedio por área de la cuenca y las que drenan hacia ella
        suma = area = 0.0
        for otra in [cid, *map(str, c["aguas_arriba"])]:
            o = lluvias.get(otra)
            if o:
                peso = cuencas[otra]["area_km2"]
                suma += sum(o["mm"]) * peso
                area += peso
        if area:
            datos["lluvia_arriba_mm"] = round(suma / area, 1)
        if q and q["caudal"]:
            hoy = 1  # la serie empieza ayer
            futuros = [v for v in q["caudal"][hoy:hoy + 4] if v is not None]
            medianas = [v for v in q["mediana"][hoy:hoy + 4] if v is not None]
            if futuros and medianas:
                datos["caudal_hoy_m3s"] = round(q["caudal"][hoy] or 0, 1)
                datos["caudal_normal_m3s"] = round(medianas[0], 1)
                datos["caudal_max_3d_m3s"] = round(max(futuros), 1)
                if medianas[0] >= CAUDAL_MINIMO:
                    datos["razon_caudal"] = round(max(futuros) / max(medianas[0], 0.1), 2)
        resultado[cid] = datos

    # Niveles propios por lluvia y caudal
    for cid, d in resultado.items():
        motivos = []
        n_lluvia = _maximo(_nivel(d["lluvia_max_dia_mm"], LLUVIA_DIA), _nivel(d["lluvia_arriba_mm"], LLUVIA_ARRIBA))
        if n_lluvia != "bajo":
            motivos.append(f"Lluvia fuerte: hasta {d['lluvia_max_dia_mm']} mm en un día y {d['lluvia_arriba_mm']} mm "
                           "acumulados en la cuenca y aguas arriba (6 días)")
        n_caudal = _nivel(d["razon_caudal"], CAUDAL_RAZON)
        if n_caudal != "bajo":
            motivos.append(f"Caudal del río {d['razon_caudal']} veces sobre lo normal "
                           f"({d['caudal_max_3d_m3s']} m³/s frente a {d['caudal_normal_m3s']} m³/s)")
        d["nivel_propio"] = _maximo(n_lluvia, n_caudal)
        d["motivos"] = motivos

    # Propagación hacia aguas abajo y reportes ciudadanos
    for cid, d in resultado.items():
        nivel = d["nivel_propio"]
        en_alto = [a for a in cuencas[cid]["aguas_arriba"] if resultado.get(str(a), {}).get("nivel_propio") == "alto"]
        if en_alto and nivel == "bajo":
            nivel = "medio"
        if en_alto:
            d["motivos"].append(f"Crecida posible desde aguas arriba: {len(en_alto)} cuenca(s) en riesgo alto drenan hacia aquí")
        reps = reportes_por_cuenca.get(cid, [])
        d["reportes"] = len(reps)
        for r in reps:
            confiable = r.get("revision") == "confirmado" or (r.get("estado") == "probable" and r.get("revision") != "descartado")
            if r["categoria"] == "inundacion" and confiable:
                nivel = "alto"
            elif r["categoria"] in CATEGORIAS_AGUA:
                nivel = _maximo(nivel, "medio")
        if reps:
            d["motivos"].append(f"{len(reps)} reporte(s) ciudadano(s) en las últimas 48 horas")
        d["nivel"] = nivel
        d["cuencas_arriba_en_alto"] = en_alto
    return resultado


# Riesgo de la persona según qué tan cerca está del río principal más cercano (km)
RIO_CERCA = 1.0
RIO_MEDIO = 2.0


def _bajar(nivel: str, pasos: int) -> str:
    return NIVELES[max(0, NIVELES.index(nivel) - pasos)]


def nivel_personal(nivel_cuenca: str, nivel_rio: str | None, km: float | None) -> tuple[str, str | None]:
    """Una crecida afecta a quien vive cerca del río. Lejos de él solo queda el riesgo por lluvia local (quebradas).

    - A 1 km o menos del río: cuenta todo el riesgo del río y de la propia cuenca.
    - Entre 1 y 2 km: ambos bajan un nivel.
    - A más de 2 km: el río ya no cuenta y la cuenca baja un nivel.
    """
    if km is None or nivel_rio is None:
        return _bajar(nivel_cuenca, 1), "No hay un río cerca de tu ubicación"
    pasos = 0 if km <= RIO_CERCA else 1
    if km > RIO_MEDIO:
        return _bajar(nivel_cuenca, 1), f"El río más cercano está a {km:.1f} km: una crecida no debería llegar hasta ti"
    nivel = max(_bajar(nivel_rio, pasos), _bajar(nivel_cuenca, pasos), key=NIVELES.index)
    return nivel, f"Estás a {km:.1f} km de un río cuya cuenca está en riesgo {nivel_rio}"


AVISOS = {
    "alto": "Riesgo ALTO de crecida en tu zona. Aléjate de ríos y quebradas, ten lista tu mochila y ubica tu punto seguro.",
    "medio": "Riesgo MEDIO de crecida. Mantente atento a los avisos y evita cruzar ríos o quebradas.",
    "bajo": "Sin riesgo de crecida por ahora en tu zona.",
}
