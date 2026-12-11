"""Notificaciones push (Web Push con claves VAPID) para avisar de un SOS a los celulares cercanos."""
import base64
import json
import logging
import math
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlparse

from cryptography.hazmat.primitives import serialization
from py_vapid import Vapid
from pywebpush import WebPushException, webpush

log = logging.getLogger("reportes.avisos")

# Solo se envía a los servicios de push de los navegadores: el servidor nunca llama a una dirección cualquiera
SERVIDORES_PUSH = ("fcm.googleapis.com", "android.googleapis.com", "updates.push.services.mozilla.com",
                   "push.services.mozilla.com", "web.push.apple.com")
SUFIJOS_PUSH = (".notify.windows.com", ".push.apple.com")

# Contacto que va en la firma VAPID: un mailto: o un https://dominio (sin ruta). Al desplegar, poner el dominio real
CONTACTO = "mailto:alertas@localhost"


def distancia_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = math.radians
    a = math.sin(r(lat2 - lat1) / 2) ** 2 + math.cos(r(lat1)) * math.cos(r(lat2)) * math.sin(r(lon2 - lon1) / 2) ** 2
    return 6_371_000 * 2 * math.asin(math.sqrt(a))


def endpoint_valido(endpoint: str) -> bool:
    try:
        url = urlparse(endpoint)
    except ValueError:
        return False
    host = (url.hostname or "").lower()
    return url.scheme == "https" and (host in SERVIDORES_PUSH or host.endswith(SUFIJOS_PUSH))


def _b64(datos: bytes) -> str:
    return base64.urlsafe_b64encode(datos).rstrip(b"=").decode()


def generar_claves() -> tuple[str, str]:
    """Devuelve (privada, pública) en base64url. La privada va en VAPID_PRIVADA, nunca en el repositorio."""
    v = Vapid()
    v.generate_keys()
    privada = v.private_key.private_numbers().private_value.to_bytes(32, "big")
    return _b64(privada), Avisador(_b64(privada)).clave_publica


class Avisador:
    def __init__(self, privada: str, contacto: str = CONTACTO, enviar=webpush):
        self.vapid = Vapid.from_string(privada)
        publica = self.vapid.public_key.public_bytes(serialization.Encoding.X962,
                                                     serialization.PublicFormat.UncompressedPoint)
        self.clave_publica = _b64(publica)
        self.contacto = contacto
        self._enviar = enviar

    def _uno(self, suscripcion: dict, datos: str) -> str | None:
        """Envía a un celular. Devuelve el endpoint si la suscripción ya no existe (para borrarla)."""
        try:
            self._enviar(
                subscription_info={"endpoint": suscripcion["endpoint"],
                                   "keys": {"p256dh": suscripcion["p256dh"], "auth": suscripcion["auth"]}},
                data=datos, vapid_private_key=self.vapid, vapid_claims={"sub": self.contacto},
                ttl=3600, headers={"Urgency": "high"}, timeout=10)
        except WebPushException as e:
            estado = getattr(e.response, "status_code", None)
            if estado in (404, 410):
                return suscripcion["endpoint"]
            log.warning("No se pudo enviar un aviso (estado %s)", estado)
        except Exception:  # noqa: BLE001 - un celular que falla no debe frenar a los demás
            log.warning("No se pudo enviar un aviso", exc_info=True)
        return None

    def avisar(self, suscripciones: list[dict], aviso: dict) -> list[str]:
        """Envía el aviso a cada celular (con su distancia) y devuelve las suscripciones caducadas."""
        if not suscripciones:
            return []
        with ThreadPoolExecutor(max_workers=8) as hilos:
            resultados = hilos.map(lambda s: self._uno(s, json.dumps({**aviso, "distancia_m": s["distancia_m"]})),
                                   suscripciones)
            return [r for r in resultados if r]


if __name__ == "__main__":
    privada, publica = generar_claves()
    print(f"VAPID_PRIVADA={privada}\n# pública (la entrega el servicio solo): {publica}")
