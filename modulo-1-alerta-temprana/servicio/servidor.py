"""Punto de entrada: uvicorn servicio.servidor:app --port 4001"""
import logging
import os
import threading
import time
from pathlib import Path

from .app import crear_app
from .estado import Estado

logging.basicConfig(level=logging.INFO)
RAIZ = Path(__file__).resolve().parent.parent
REVISAR_CADA = 120  # segundos; cada fuente decide si de verdad toca pedir datos nuevos

estado = Estado(Path(os.environ.get("CAPAS_DIR", RAIZ / "capas")))
app = crear_app(estado)


def _mantener_al_dia():
    """Calcula el riesgo al arrancar y lo mantiene al día, aunque nadie tenga el mapa abierto."""
    while True:
        try:
            estado.riesgo()
        except Exception:  # noqa: BLE001
            logging.getLogger("alertas").exception("Falló el cálculo de riesgo")
        time.sleep(REVISAR_CADA)


threading.Thread(target=_mantener_al_dia, name="riesgo", daemon=True).start()
