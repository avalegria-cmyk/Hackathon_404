"""Lluvia reciente de la celda de la parroquia, desde la API gratuita de NASA POWER.

El modelo se entrenó con PRECTOTCORR diaria de NASA POWER por mes. Para un reporte de hoy el mes no
está completo, así que se usan ventanas móviles: los 30 días antes del reporte hacen de "lluvia del mes"
y los 30 anteriores de "mes anterior". NASA publica con 2 o 3 días de retraso; esos días se saltan.
"""
import json
import ssl
import urllib.request
from datetime import date, timedelta

URL = "https://power.larc.nasa.gov/api/temporal/daily/point"
VENTANA = 30
MINIMO_DIAS = 20  # con menos días válidos en la ventana, no se confía en el dato

try:
    import certifi

    _SSL = ssl.create_default_context(cafile=certifi.where())
except ImportError:  # pragma: no cover
    _SSL = ssl.create_default_context()

_cache: dict[tuple, dict | None] = {}


def _descargar(lat: float, lon: float, inicio: date, fin: date) -> dict[date, float]:
    consulta = (f"{URL}?parameters=PRECTOTCORR&community=AG&latitude={lat:.2f}&longitude={lon:.2f}"
                f"&start={inicio:%Y%m%d}&end={fin:%Y%m%d}&format=JSON")
    pedido = urllib.request.Request(consulta, headers={"User-Agent": "alerta-temprana-reportes/1.0"})
    with urllib.request.urlopen(pedido, timeout=20, context=_SSL) as respuesta:  # noqa: S310 (URL fija https)
        datos = json.load(respuesta)
    valores = datos["properties"]["parameter"]["PRECTOTCORR"]
    return {date(int(k[:4]), int(k[4:6]), int(k[6:])): float(v) for k, v in valores.items() if float(v) >= 0}


def resumir(diaria: dict[date, float], hasta: date) -> dict | None:
    """Convierte lluvia diaria (mm) en las 4 variables de lluvia del modelo."""
    dias = sorted(d for d in diaria if d <= hasta)
    if not dias:
        return None
    ultimo = dias[-1]
    actual = [ultimo - timedelta(days=i) for i in range(VENTANA - 1, -1, -1)]
    anterior = [ultimo - timedelta(days=VENTANA + i) for i in range(VENTANA - 1, -1, -1)]
    serie = [diaria.get(d) for d in actual]
    validos = [v for v in serie if v is not None]
    if len(validos) < MINIMO_DIAS:
        return None
    escala = VENTANA / len(validos)  # si faltan días se completa en proporción
    tres_dias = [sum(v or 0 for v in serie[max(0, i - 2): i + 1]) for i in range(len(serie))]
    previos = [diaria[d] for d in anterior if d in diaria]
    return {
        "lluvia_mes": round(sum(validos) * escala, 2),
        "lluvia_max_1d": round(max(validos), 2),
        "lluvia_max_3d": round(max(tres_dias), 2),
        "lluvia_mes_anterior": round(sum(previos) * VENTANA / len(previos), 2) if len(previos) >= MINIMO_DIAS else round(sum(validos) * escala, 2),
        "hasta": ultimo.isoformat(),
    }


def lluvia_reciente(celda_lat: float, celda_lon: float, hasta: date) -> dict | None:
    """Lluvia de la celda en los 60 días previos a `hasta`. None si la API no responde."""
    clave = (celda_lat, celda_lon, hasta)
    if clave in _cache:
        return _cache[clave]
    try:
        diaria = _descargar(celda_lat, celda_lon, hasta - timedelta(days=2 * VENTANA + 7), hasta)
        resultado = resumir(diaria, hasta)
    except Exception:  # noqa: BLE001 (sin red, API caída o respuesta rara: el reporte queda en revisión)
        return None
    if len(_cache) > 2000:
        _cache.clear()
    _cache[clave] = resultado
    return resultado
