"""Pruebas del SOS y de los avisos a celulares cercanos. Correr: .venv/bin/python -m pytest test -q"""
import json
import uuid
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient
from pywebpush import WebPushException

from servicio.almacen import Almacen
from servicio.app import crear_app
from servicio.avisos import Avisador, endpoint_valido, generar_claves
from servicio.validador import Validador
from test_servicio import MODELO, SECRETO, token

# La Concordia (Santo Domingo de los Tsáchilas)
LAT, LON = -0.0067, -79.3889


class EnvioFalso:
    """Reemplaza a webpush: guarda lo que se habría enviado y simula celulares que ya no existen."""
    def __init__(self):
        self.enviados, self.caducados = [], set()

    def __call__(self, subscription_info, data, **_):
        if subscription_info["endpoint"] in self.caducados:
            raise WebPushException("gone", response=type("R", (), {"status_code": 410})())
        self.enviados.append((subscription_info["endpoint"], json.loads(data)))


@pytest.fixture(scope="module")
def validador():
    return Validador(MODELO)


@pytest.fixture
def envio():
    return EnvioFalso()


@pytest.fixture
def almacen():
    return Almacen(":memory:")


@pytest.fixture
def cliente(validador, almacen, envio):
    avisador = Avisador(generar_claves()[0], enviar=envio)
    return TestClient(crear_app(validador, almacen, SECRETO, avisador))


def sos(**cambios):
    base = {"id": str(uuid.uuid4()), "ubicacion": {"lat": LAT, "lon": LON, "precision_m": 8},
            "personas": 3, "mensaje": "  agua hasta el techo  ", "creado_en": datetime.now(timezone.utc).isoformat()}
    return {**base, **cambios}


def suscripcion(n: int, lat=LAT, lon=LON):
    return {"endpoint": f"https://fcm.googleapis.com/fcm/send/celular-{n}", "p256dh": "B" * 87, "auth": "a" * 22,
            "lat": lat, "lon": lon}


def test_entrega_la_clave_publica(cliente):
    r = cliente.get("/api/reportes/sos/clave").json()
    assert len(r["clave_publica"]) == 87 and r["radio_km"] == 2


def test_sin_claves_el_sos_igual_se_guarda(validador):
    c = TestClient(crear_app(validador, Almacen(":memory:"), SECRETO))
    assert c.get("/api/reportes/sos/clave").status_code == 503
    assert c.post("/api/reportes/sos", json=sos()).status_code == 201


def test_sos_sin_cuenta_guarda_parroquia_y_limpia_mensaje(cliente):
    r = cliente.post("/api/reportes/sos", json=sos())
    assert r.status_code == 201
    datos = r.json()
    assert datos["mensaje"] == "agua hasta el techo" and datos["personas"] == 3
    assert datos["cod_parroquia"] and datos["lugar"]["provincia"]
    assert "usuario_nombre" not in datos


def test_sos_repetido_no_duplica_ni_vuelve_a_avisar(cliente, envio):
    cliente.post("/api/reportes/sos/suscripcion", json=suscripcion(1))
    datos = sos()
    assert cliente.post("/api/reportes/sos", json=datos).status_code == 201
    repetido = cliente.post("/api/reportes/sos", json={**datos, "canal": "mesh", "saltos": 3})
    assert repetido.status_code == 200 and repetido.json()["canal"] == "internet"
    assert len(envio.enviados) == 1


def test_avisa_solo_a_los_cercanos_y_no_a_quien_pide_ayuda(cliente, envio, almacen):
    cliente.post("/api/reportes/sos/suscripcion", json=suscripcion(1, LAT + 0.009))  # ~1 km
    cliente.post("/api/reportes/sos/suscripcion", json=suscripcion(2, LAT + 0.05))  # ~5.5 km
    cliente.post("/api/reportes/sos/suscripcion", json=suscripcion(3))  # quien pide ayuda
    datos = sos(endpoint=suscripcion(3)["endpoint"])
    cliente.post("/api/reportes/sos", json=datos)
    assert [e for e, _ in envio.enviados] == [suscripcion(1)["endpoint"]]
    aviso = envio.enviados[0][1]
    assert aviso["tipo"] == "sos" and aviso["id"] == datos["id"] and 900 <= aviso["distancia_m"] <= 1100
    assert almacen.buscar_sos(datos["id"])["avisados"] == 1


def test_borra_suscripciones_caducadas(cliente, envio, almacen):
    cliente.post("/api/reportes/sos/suscripcion", json=suscripcion(1))
    envio.caducados.add(suscripcion(1)["endpoint"])
    cliente.post("/api/reportes/sos", json=sos())
    assert almacen.suscripciones_en_caja(LAT, LON, 2) == []


def test_suscripcion_guarda_ubicacion_redondeada(cliente, almacen):
    cliente.post("/api/reportes/sos/suscripcion", json=suscripcion(1, -0.006789, -79.388912))
    guardada = almacen.suscripciones_en_caja(LAT, LON, 2)[0]
    assert (guardada["lat"], guardada["lon"]) == (-0.007, -79.389)


@pytest.mark.parametrize("endpoint", ["http://fcm.googleapis.com/x", "https://evil.example.com/push",
                                      "https://fcm.googleapis.com.evil.com/x", "https://169.254.169.254/latest"])
def test_rechaza_servidores_push_desconocidos(cliente, endpoint):
    r = cliente.post("/api/reportes/sos/suscripcion", json={**suscripcion(1), "endpoint": endpoint})
    assert r.status_code == 422


def test_endpoints_de_navegadores_conocidos():
    assert endpoint_valido("https://fcm.googleapis.com/fcm/send/abc")
    assert endpoint_valido("https://web.push.apple.com/abc")
    assert endpoint_valido("https://wns2-bl2p.notify.windows.com/w/?token=abc")


def test_baja_de_suscripcion(cliente, almacen):
    cliente.post("/api/reportes/sos/suscripcion", json=suscripcion(1))
    r = cliente.request("DELETE", "/api/reportes/sos/suscripcion", json={"endpoint": suscripcion(1)["endpoint"]})
    assert r.status_code == 204 and almacen.suscripciones_en_caja(LAT, LON, 2) == []


def test_cercanos_ordenados_por_distancia(cliente):
    lejos = sos(ubicacion={"lat": LAT + 0.012, "lon": LON})
    cerca = sos()
    fuera = sos(ubicacion={"lat": LAT + 0.1, "lon": LON})
    for s in (lejos, cerca, fuera):
        cliente.post("/api/reportes/sos", json=s)
    r = cliente.get("/api/reportes/sos/cercanos", params={"lat": LAT, "lon": LON}).json()
    assert [s["id"] for s in r["sos"]] == [cerca["id"], lejos["id"]]


@pytest.mark.parametrize("cambio", [{"personas": 0}, {"personas": 51}, {"ubicacion": {"lat": 10, "lon": LON}},
                                    {"mensaje": "x" * 141}, {"id": "corto"}, {"saltos": 21},
                                    {"creado_en": (datetime.now(timezone.utc) - timedelta(days=3)).isoformat()}])
def test_sos_no_valido(cliente, cambio):
    assert cliente.post("/api/reportes/sos", json=sos(**cambio)).status_code == 422


def test_sos_demasiado_grande(cliente):
    assert cliente.post("/api/reportes/sos", content=b"x" * 9000,
                        headers={"content-type": "application/json"}).status_code == 413


def test_limite_de_sos_sin_cuenta(cliente):
    estados = [cliente.post("/api/reportes/sos", json=sos()).status_code for _ in range(6)]
    assert estados[:5] == [201] * 5 and estados[5] == 429


def test_la_red_mesh_tiene_su_propio_limite(cliente):
    # Agotado el límite de SOS sin cuenta, lo que entrega la red mesh sigue llegando
    for _ in range(6):
        cliente.post("/api/reportes/sos", json=sos())
    estados = [cliente.post("/api/reportes/sos", json=sos(canal="mesh", saltos=1)).status_code for _ in range(30)]
    assert estados == [201] * 30
    assert cliente.post("/api/reportes/sos", json=sos(canal="mesh", saltos=1)).status_code == 429


def test_con_cuenta_no_hay_limite_y_el_operador_ve_el_nombre(cliente):
    for _ in range(6):
        assert cliente.post("/api/reportes/sos", json=sos(), headers=token(sub="7")).status_code == 201
    panel = cliente.get("/api/reportes/sos/activos", headers=token(rol="OPERADOR")).json()["sos"]
    assert len(panel) == 6 and panel[0]["usuario_nombre"] == "Prueba"


def test_panel_solo_para_operadores(cliente):
    assert cliente.get("/api/reportes/sos/activos").status_code == 401
    assert cliente.get("/api/reportes/sos/activos", headers=token()).status_code == 403


def test_operador_marca_atendido_y_deja_de_mostrarse_a_vecinos(cliente):
    datos = sos()
    cliente.post("/api/reportes/sos", json=datos)
    assert cliente.patch(f"/api/reportes/sos/{datos['id']}/atendido", headers=token()).status_code == 403
    r = cliente.patch(f"/api/reportes/sos/{datos['id']}/atendido", headers=token(rol="OPERADOR"))
    assert r.status_code == 200 and r.json()["atendido_en"]
    assert cliente.get("/api/reportes/sos/cercanos", params={"lat": LAT, "lon": LON}).json()["sos"] == []
    panel = cliente.get("/api/reportes/sos/activos", headers=token(rol="OPERADOR")).json()["sos"]
    assert panel[0]["atendido_en"]


def test_ver_un_sos(cliente):
    datos = sos()
    cliente.post("/api/reportes/sos", json=datos)
    assert cliente.get(f"/api/reportes/sos/{datos['id']}").json()["personas"] == 3
    assert cliente.get("/api/reportes/sos/no-existe-123").status_code == 404
    assert cliente.patch("/api/reportes/sos/no-existe-123/atendido", headers=token(rol="OPERADOR")).status_code == 404


def test_el_aviso_va_cifrado_y_firmado_como_lo_pide_el_navegador():
    """Usa el webpush real (sin red): el celular podría descifrar el aviso y el servidor push validar la firma."""
    import base64

    import http_ece
    from cryptography.hazmat.primitives import serialization
    from cryptography.hazmat.primitives.asymmetric import ec
    from pywebpush import webpush

    celular = ec.generate_private_key(ec.SECP256R1())
    publica = celular.public_key().public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)
    secreto = b"0123456789abcdef"
    b64 = lambda d: base64.urlsafe_b64encode(d).rstrip(b"=").decode()  # noqa: E731
    capturado = {}

    class Sesion:
        def post(self, url, data, headers, timeout):
            capturado.update(url=url, data=data, headers=headers)
            return type("R", (), {"status_code": 201, "text": ""})()

    avisador = Avisador(generar_claves()[0], enviar=lambda **k: webpush(**k, requests_session=Sesion()))
    sus = {"endpoint": "https://fcm.googleapis.com/fcm/send/abc", "p256dh": b64(publica), "auth": b64(secreto),
           "distancia_m": 850}
    assert avisador.avisar([sus], {"tipo": "sos", "id": "x1234567", "personas": 2}) == []
    claro = json.loads(http_ece.decrypt(capturado["data"], private_key=celular, auth_secret=secreto, version="aes128gcm"))
    assert claro == {"tipo": "sos", "id": "x1234567", "personas": 2, "distancia_m": 850}
    assert capturado["headers"]["Urgency"] == "high" and capturado["headers"]["Authorization"].startswith("vapid t=")


def test_sos_de_la_estacion_esp32(validador, almacen, envio):
    """El módulo de alertas reenvía el botón SOS de la estación con la clave del dispositivo, sin límite por IP."""
    avisador = Avisador(generar_claves()[0], enviar=envio)
    c = TestClient(crear_app(validador, almacen, SECRETO, avisador, clave_dispositivo="clave-estacion"))
    clave = {"X-Clave-Dispositivo": "clave-estacion"}

    assert c.post("/api/reportes/sos", json=sos(canal="nodo")).status_code == 401
    assert c.post("/api/reportes/sos", json=sos(canal="nodo"), headers={"X-Clave-Dispositivo": "otra"}).status_code == 401

    for _ in range(8):  # más que el límite de SOS sin cuenta
        r = c.post("/api/reportes/sos", json=sos(canal="nodo"), headers=clave)
        assert r.status_code == 201
    assert r.json()["canal"] == "nodo"

    activo = almacen.buscar_sos(r.json()["id"], operador=True)
    assert activo["usuario_nombre"] == "Estación comunitaria (ESP32)"
    cercanos = c.get(f"/api/reportes/sos/cercanos?lat={LAT}&lon={LON}").json()["sos"]
    assert any(s["id"] == activo["id"] for s in cercanos)


def test_sin_clave_configurada_no_se_acepta_la_estacion(validador):
    c = TestClient(crear_app(validador, Almacen(":memory:"), SECRETO))
    assert c.post("/api/reportes/sos", json=sos(canal="nodo"), headers={"X-Clave-Dispositivo": ""}).status_code == 401
