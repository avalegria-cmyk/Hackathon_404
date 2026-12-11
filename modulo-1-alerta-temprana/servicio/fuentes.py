"""Datos en tiempo real: lluvia y caudal de Open-Meteo, y reportes del módulo 4.

- Lluvia: Open-Meteo Forecast API, precipitación diaria de los 3 días pasados, hoy y 2 días de pronóstico,
  en el centro de cada cuenca. Gratis y sin clave.
- Caudal: Open-Meteo Flood API (GloFAS, Copernicus), caudal diario y su mediana histórica para ese día,
  en el punto de salida del río principal de cada cuenca. GloFAS se actualiza una vez al día.
- Reportes: GET /api/reportes/mapa del microservicio del módulo 4 (sin nombres ni fotos).
"""
import json
import os
import ssl
import uuid
import urllib.parse
import urllib.request
from datetime import datetime, timezone

try:
    import certifi

    _SSL = ssl.create_default_context(cafile=certifi.where())
except ImportError:  # pragma: no cover
    _SSL = ssl.create_default_context()

LLUVIA_URL = "https://api.open-meteo.com/v1/forecast"
CAUDAL_URL = "https://flood-api.open-meteo.com/v1/flood"
REPORTES_URL = os.environ.get("REPORTES_URL", "http://localhost:4004")
LOTE = 100  # coordenadas por solicitud


def _pedir_json(url: str, timeout: int = 30):
    pedido = urllib.request.Request(url, headers={"User-Agent": "alerta-temprana/1.0"})
    contexto = _SSL if url.startswith("https") else None
    with urllib.request.urlopen(pedido, timeout=timeout, context=contexto) as respuesta:  # noqa: S310 (URLs fijas)
        return json.load(respuesta)


def _por_lotes(url: str, puntos: list[tuple[float, float]], parametros: dict) -> list[dict]:
    salida = []
    for i in range(0, len(puntos), LOTE):
        lote = puntos[i:i + LOTE]
        consulta = {**parametros,
                    "latitude": ",".join(f"{lat:.4f}" for lat, _ in lote),
                    "longitude": ",".join(f"{lon:.4f}" for _, lon in lote)}
        datos = _pedir_json(f"{url}?{urllib.parse.urlencode(consulta)}")
        salida.extend(datos if isinstance(datos, list) else [datos])
    return salida


def lluvia(puntos: list[tuple[float, float]]) -> list[dict]:
    """Por punto: {'fechas': [...], 'mm': [...]} con 3 días pasados, hoy y 2 de pronóstico."""
    datos = _por_lotes(LLUVIA_URL, puntos, {"daily": "precipitation_sum", "past_days": 3, "forecast_days": 3,
                                            "timezone": "America/Guayaquil"})
    return [{"fechas": d["daily"]["time"], "mm": [v or 0.0 for v in d["daily"]["precipitation_sum"]]} for d in datos]


def caudal(puntos: list[tuple[float, float]]) -> list[dict]:
    """Por punto: caudal diario (m³/s) y su mediana histórica, de ayer a 4 días de pronóstico."""
    datos = _por_lotes(CAUDAL_URL, puntos, {"daily": "river_discharge,river_discharge_median",
                                            "past_days": 1, "forecast_days": 5})
    return [{"fechas": d["daily"]["time"], "caudal": d["daily"]["river_discharge"],
             "mediana": d["daily"]["river_discharge_median"]} for d in datos]


def reportes(horas: int = 48) -> list[dict]:
    """Reportes recientes del módulo 4. Si ese servicio no está, se sigue sin reportes."""
    return _pedir_json(f"{REPORTES_URL}/api/reportes/mapa?horas={horas}", timeout=10)["reportes"]


def enviar_sos_estacion(lat: float, lon: float, clave: str) -> None:
    """Botón SOS de la estación ESP32 → SOS del módulo 4: lo ve el operador y se avisa a los celulares cercanos."""
    cuerpo = {
        "id": f"estacion-{uuid.uuid4()}",
        "ubicacion": {"lat": lat, "lon": lon},
        "personas": 1,
        "mensaje": "Un vecino pulsó el botón SOS de la estación comunitaria",
        "creado_en": datetime.now(timezone.utc).isoformat(),
        "canal": "nodo",
    }
    pedido = urllib.request.Request(
        f"{REPORTES_URL}/api/reportes/sos", data=json.dumps(cuerpo).encode(), method="POST",
        headers={"Content-Type": "application/json", "X-Clave-Dispositivo": clave, "User-Agent": "alerta-temprana/1.0"})
    with urllib.request.urlopen(pedido, timeout=10):  # noqa: S310 (URL fija del módulo 4)
        pass
