"""Verificación del token que firma servicio-auth (JWT HS256 con el mismo JWT_SECRET)."""
import base64
import hashlib
import hmac
import json
import time


def _de_base64(texto: str) -> bytes:
    return base64.urlsafe_b64decode(texto + "=" * (-len(texto) % 4))


def verificar_token(token: str, secreto: str) -> dict | None:
    """Devuelve los datos del token si la firma es válida y no venció; si no, None."""
    partes = token.split(".") if isinstance(token, str) else []
    if len(partes) != 3:
        return None
    cabecera, cuerpo, firma = partes
    esperada = hmac.new(secreto.encode(), f"{cabecera}.{cuerpo}".encode(), hashlib.sha256).digest()
    try:
        if not hmac.compare_digest(_de_base64(firma), esperada):
            return None
        if json.loads(_de_base64(cabecera)).get("alg") != "HS256":
            return None
        datos = json.loads(_de_base64(cuerpo))
    except (ValueError, json.JSONDecodeError):
        return None
    if not isinstance(datos.get("exp"), (int, float)) or datos["exp"] <= time.time():
        return None
    return datos
