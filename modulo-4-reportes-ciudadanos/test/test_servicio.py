"""Pruebas del microservicio. Correr desde modulo-4-reportes-ciudadanos: .venv/bin/python -m pytest test -q"""
import base64
import hashlib
import hmac
import json
import time
import uuid
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from servicio.almacen import Almacen
from servicio.app import crear_app
from servicio.lluvia import resumir
from servicio.validador import Validador

SECRETO = "secreto-de-prueba"
MODELO = Path(__file__).resolve().parent.parent / "modelo-2"
LLUVIOSO = {"lluvia_mes": 600.0, "lluvia_max_1d": 80.0, "lluvia_max_3d": 170.0, "lluvia_mes_anterior": 450.0, "hasta": "x"}
SECO = {"lluvia_mes": 5.0, "lluvia_max_1d": 2.0, "lluvia_max_3d": 4.0, "lluvia_mes_anterior": 10.0, "hasta": "x"}


def token(sub="1", segundos=600, secreto=SECRETO, rol="CIUDADANO"):
    b64 = lambda o: base64.urlsafe_b64encode(json.dumps(o).encode()).rstrip(b"=").decode()  # noqa: E731
    contenido = f"{b64({'alg': 'HS256', 'typ': 'JWT'})}.{b64({'sub': sub, 'nombre': 'Prueba', 'rol': rol, 'exp': int(time.time()) + segundos})}"
    firma = base64.urlsafe_b64encode(hmac.new(secreto.encode(), contenido.encode(), hashlib.sha256).digest()).rstrip(b"=").decode()
    return {"Authorization": f"Bearer {contenido}.{firma}"}


@pytest.fixture(scope="module")
def validador():
    return Validador(MODELO)


@pytest.fixture
def cliente(validador):
    validador.buscar_lluvia = lambda *_: LLUVIOSO
    return TestClient(crear_app(validador, Almacen(":memory:"), SECRETO))


def reporte(**cambios):
    base = {
        "id": str(uuid.uuid4()), "categoria": "inundacion", "afectaciones": ["viviendas"], "gravedad": "moderada",
        "personas_en_peligro": False, "cod_parroquia": "230250",
        "ubicacion": {"lat": -0.01, "lon": -79.38, "precision_m": 12, "origen": "gps"},
        "fecha_evento": datetime.now(timezone.utc).isoformat(), "descripcion": "  el río subió  ", "foto": None,
        "lugar": {"parroquia": "La Concordia"}, "creadoEn": "ignorado",
    }
    return {**base, **cambios}


def test_salud(cliente):
    r = cliente.get("/api/reportes/salud")
    assert r.status_code == 200 and r.json()["estado"] == "ok"


def test_token_invalido_401(cliente):
    assert cliente.post("/api/reportes", json=reporte(), headers=token(secreto="otro")).status_code == 401
    assert cliente.get("/api/reportes/mios").status_code == 401
    assert cliente.post("/api/reportes", json=reporte(), headers=token(segundos=-10)).status_code == 401


def test_crea_y_valida(cliente):
    r = cliente.post("/api/reportes", json=reporte(), headers=token())
    assert r.status_code == 201, r.text
    datos = r.json()
    assert datos["estado"] in ("probable", "en_revision")
    assert 0 <= datos["probabilidad"] <= 1
    assert datos["localidad"] == "confirmada"
    assert datos["descripcion"] == "el río subió"
    assert "foto" not in datos and "usuario_id" not in datos


def test_lluvia_cambia_la_probabilidad(validador):
    hoy = date.today()
    validador.buscar_lluvia = lambda *_: LLUVIOSO
    mojado = validador.validar("230250", "inundacion", hoy)["probabilidad"]
    validador.buscar_lluvia = lambda *_: SECO
    seco = validador.validar("230250", "inundacion", hoy)["probabilidad"]
    assert mojado > seco


def test_sismo_y_sin_lluvia_quedan_en_revision(validador):
    assert validador.validar("230250", "sismo", date.today())["estado"] == "en_revision"
    validador.buscar_lluvia = lambda *_: None
    r = validador.validar("230250", "inundacion", date.today())
    assert r["estado"] == "en_revision" and r["motivo"] == "sin_datos_de_lluvia"


def test_duplicado_devuelve_el_mismo(cliente):
    datos = reporte()
    primero = cliente.post("/api/reportes", json=datos, headers=token()).json()
    segundo = cliente.post("/api/reportes", json=datos, headers=token())
    assert segundo.status_code == 200 and segundo.json()["id"] == primero["id"]
    assert cliente.post("/api/reportes", json=datos, headers=token(sub="2")).status_code == 409


def test_gps_lejos_no_coincide(cliente):
    r = cliente.post("/api/reportes", json=reporte(ubicacion={"lat": -2.9, "lon": -79.0}), headers=token())
    assert r.json()["localidad"] == "no_coincide"
    r = cliente.post("/api/reportes", json=reporte(ubicacion=None), headers=token())
    assert r.json()["localidad"] == "sin_gps"


@pytest.mark.parametrize("cambio", [
    {"categoria": "volcan"},
    {"gravedad": "extrema"},
    {"cod_parroquia": "12"},
    {"cod_parroquia": "999999"},
    {"afectaciones": ["casas"]},
    {"descripcion": "x" * 141},
    {"foto": "data:text/html;base64,PHNjcmlwdD4="},
    {"ubicacion": {"lat": 40.0, "lon": -79.0}},
    {"fecha_evento": (datetime.now(timezone.utc) + timedelta(days=2)).isoformat()},
    {"fecha_evento": (datetime.now(timezone.utc) - timedelta(days=60)).isoformat()},
    {"id": "../../etc"},
])
def test_rechaza_datos_invalidos(cliente, cambio):
    r = cliente.post("/api/reportes", json=reporte(**cambio), headers=token())
    assert r.status_code == 422 and "mensaje" in r.json()


def test_cuerpo_grande_413(cliente):
    r = cliente.post("/api/reportes", content=b"x" * (3 * 1024 * 1024), headers={**token(), "Content-Type": "application/json"})
    assert r.status_code == 413


def test_mios_solo_del_usuario(cliente):
    cliente.post("/api/reportes", json=reporte(), headers=token(sub="7"))
    cliente.post("/api/reportes", json=reporte(), headers=token(sub="8"))
    mios = cliente.get("/api/reportes/mios", headers=token(sub="7")).json()["reportes"]
    assert len(mios) == 1


def test_resumir_lluvia():
    hoy = date(2026, 12, 9)
    diaria = {hoy - timedelta(days=i): 10.0 for i in range(2, 70)}  # los 2 últimos días aún no publicados
    r = resumir(diaria, hoy)
    assert r["lluvia_mes"] == 300.0 and r["lluvia_max_1d"] == 10.0 and r["lluvia_max_3d"] == 30.0
    assert r["lluvia_mes_anterior"] == 300.0
    assert resumir({hoy: 5.0}, hoy) is None


def test_acepta_ruta_con_barra(cliente):
    r = cliente.post("/api/reportes/", json=reporte(), headers=token())
    assert r.status_code == 201


def test_panel_solo_para_operadores(cliente):
    assert cliente.get("/api/reportes/revision").status_code == 401
    assert cliente.get("/api/reportes/revision", headers=token()).status_code == 403
    assert cliente.get("/api/reportes/revision", headers=token(rol="OPERADOR")).status_code == 200
    assert cliente.get("/api/reportes/revision", headers=token(rol="ADMIN")).status_code == 200


def test_operador_confirma_y_ciudadano_lo_ve(cliente):
    leve = cliente.post("/api/reportes", json=reporte(gravedad="leve"), headers=token(sub="5")).json()
    urgente = cliente.post("/api/reportes", json=reporte(personas_en_peligro=True), headers=token(sub="5")).json()
    lista = cliente.get("/api/reportes/revision", headers=token(sub="9", rol="OPERADOR")).json()["reportes"]
    assert [r["id"] for r in lista][:1] == [urgente["id"]]  # personas en peligro primero
    assert lista[0]["lugar"]["parroquia"] and "usuario_id" not in lista[0]

    op = token(sub="9", rol="OPERADOR")
    assert cliente.patch(f"/api/reportes/{leve['id']}/revision", json={"decision": "aprobado"}, headers=op).status_code == 422
    assert cliente.patch(f"/api/reportes/{leve['id']}/revision", json={"decision": "confirmado"}, headers=token(sub="5")).status_code == 403
    assert cliente.patch("/api/reportes/no-existe-123/revision", json={"decision": "confirmado"}, headers=op).status_code == 404
    r = cliente.patch(f"/api/reportes/{leve['id']}/revision", json={"decision": "confirmado", "nota": " visto en cámara "}, headers=op)
    assert r.status_code == 200 and r.json()["revision"] == "confirmado" and r.json()["nota_revision"] == "visto en cámara"

    pendientes = cliente.get("/api/reportes/revision", headers=op).json()["reportes"]
    assert leve["id"] not in [x["id"] for x in pendientes]
    revisados = cliente.get("/api/reportes/revision?revisados=true", headers=op).json()["reportes"]
    assert leve["id"] in [x["id"] for x in revisados]
    mios = cliente.get("/api/reportes/mios", headers=token(sub="5")).json()["reportes"]
    assert {m["id"]: m["revision"] for m in mios}[leve["id"]] == "confirmado"


def test_reporte_sin_cuenta_queda_en_revision(cliente):
    datos = reporte(personas_en_peligro=True)
    r = cliente.post("/api/reportes/", json=datos)
    assert r.status_code == 201, r.text
    assert r.json()["estado"] == "en_revision" and r.json()["motivo"] == "sin_cuenta"
    assert r.json()["probabilidad"] is not None  # el operador igual ve lo que estima el modelo
    assert cliente.post("/api/reportes/", json=datos).status_code == 200  # reenvío del mismo reporte
    assert cliente.post("/api/reportes/", json=datos, headers=token()).status_code == 409
    lista = cliente.get("/api/reportes/revision", headers=token(rol="OPERADOR")).json()["reportes"]
    assert lista[0]["id"] == datos["id"] and lista[0]["usuario_nombre"] is None


def test_limite_de_reportes_sin_cuenta(cliente):
    ip = {"X-Real-IP": "10.0.0.9"}
    estados = [cliente.post("/api/reportes/", json=reporte(), headers=ip).status_code for _ in range(6)]
    assert estados == [201] * 5 + [429]
    assert cliente.post("/api/reportes/", json=reporte(), headers={"X-Real-IP": "10.0.0.10"}).status_code == 201
    assert cliente.post("/api/reportes/", json=reporte(), headers=token()).status_code == 201  # con cuenta no hay límite


def test_mapa_publico_sin_datos_personales(cliente):
    con_gps = cliente.post("/api/reportes/", json=reporte(), headers=token(sub="7")).json()
    sin_gps = cliente.post("/api/reportes/", json=reporte(ubicacion=None), headers=token(sub="7")).json()
    descartado = cliente.post("/api/reportes/", json=reporte(), headers=token(sub="7")).json()
    cliente.patch(f"/api/reportes/{descartado['id']}/revision", json={"decision": "descartado"}, headers=token(rol="OPERADOR"))

    r = cliente.get("/api/reportes/mapa")  # sin token: el mapa es público
    assert r.status_code == 200
    por_id = {x["id"]: x for x in r.json()["reportes"]}
    assert descartado["id"] not in por_id
    a, b = por_id[con_gps["id"]], por_id[sin_gps["id"]]
    assert (a["lat"], a["lon"], a["ubicacion_aproximada"]) == (-0.01, -79.38, False)
    assert b["ubicacion_aproximada"] is True and b["lugar"]["parroquia"]
    for campo in ("usuario_id", "usuario_nombre", "foto", "descripcion", "nota_revision", "precision_m"):
        assert campo not in a
    assert cliente.get("/api/reportes/mapa?horas=500").status_code == 422
