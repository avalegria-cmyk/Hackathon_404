"""Punto de entrada: uvicorn servicio.servidor:app --port 4004"""
import os
import sys
from pathlib import Path

from .almacen import Almacen
from .app import crear_app
from .validador import Validador

RAIZ = Path(__file__).resolve().parent.parent

# En desarrollo lee modulo-4-reportes-ciudadanos/.env (no se sube). En Docker las variables vienen del compose
_env = RAIZ / ".env"
if _env.exists():
    for linea in _env.read_text(encoding="utf-8").splitlines():
        clave, igual, valor = linea.strip().partition("=")
        if igual and clave and not clave.startswith("#"):
            os.environ.setdefault(clave.strip(), valor.strip())

secreto = os.environ.get("JWT_SECRET")
if not secreto:
    sys.exit("Falta JWT_SECRET. Copia .env.example a .env con el mismo secreto de servicio-auth.")

app = crear_app(
    Validador(Path(os.environ.get("MODELO_DIR", RAIZ / "modelo-2"))),
    Almacen(os.environ.get("DB_PATH", str(RAIZ / "datos" / "reportes.db"))),
    secreto,
)
