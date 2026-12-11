"""Pruebas del microservicio de alerta temprana con fuentes falsas (no usan internet)."""
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from servicio import riesgo
from servicio.app import crear_app
from servicio.estado import Estado

CAPAS = Path(__file__).resolve().parent.parent / "capas"


def fuentes_falsas(lluvia_mm=0.0, razon_caudal=1.0, reportes=None, falla=()):
    def lluvia(puntos):
        if "lluvia" in falla:
            raise OSError("sin red")
        return [{"fechas": ["d"] * 6, "mm": [lluvia_mm] * 6} for _ in puntos]

    def caudal(puntos):
        if "caudal" in falla:
            raise OSError("sin red")
        return [{"fechas": ["d"] * 6, "caudal": [100 * razon_caudal] * 6, "mediana": [100.0] * 6} for _ in puntos]

    def buscar_reportes():
        if "reportes" in falla:
            raise OSError("módulo 4 apagado")
        return reportes or []

    return {"lluvia": lluvia, "caudal": caudal, "reportes": buscar_reportes}


def cliente(enviar_sos=lambda *_: None, **kw):
    estado = Estado(CAPAS, buscar=fuentes_falsas(**kw))
    return TestClient(crear_app(estado, enviar_sos)), estado


@pytest.fixture(scope="module")
def cuencas():
    return Estado(CAPAS, buscar=fuentes_falsas()).cuencas


def test_salud_y_capas():
    c, estado = cliente()
    assert c.get("/api/alertas/salud").json() == {"estado": "ok", "servicio": "alertas", "cuencas": len(estado.cuencas)}
    for capa in ("cuencas", "rios"):
        r = c.get(f"/api/alertas/capas/{capa}")
        assert r.status_code == 200 and r.json()["type"] == "FeatureCollection"
        assert "max-age" in r.headers["cache-control"]


def test_sin_lluvia_todo_bajo():
    c, _ = cliente()
    datos = c.get("/api/alertas/riesgo").json()
    assert datos["resumen"]["alto"] == 0 and datos["resumen"]["medio"] == 0
    assert datos["fuentes"]["lluvia"]["estado"] == "ok"


def test_lluvia_fuerte_sube_a_alto():
    c, _ = cliente(lluvia_mm=70)
    datos = c.get("/api/alertas/riesgo").json()
    assert datos["resumen"]["alto"] == len(datos["cuencas"])
    assert any("Lluvia fuerte" in m for m in next(iter(datos["cuencas"].values()))["motivos"])


def test_caudal_sobre_lo_normal():
    c, _ = cliente(razon_caudal=1.5)
    assert c.get("/api/alertas/riesgo").json()["resumen"]["medio"] > 0


def test_riesgo_aguas_arriba_se_propaga(cuencas):
    abajo = next(k for k, v in cuencas.items() if v["aguas_arriba"])
    arriba = str(cuencas[abajo]["aguas_arriba"][0])
    lluvias = {k: {"mm": [0.0] * 6} for k in cuencas}
    lluvias[arriba] = {"mm": [80.0] + [0.0] * 5}  # 80 mm en un día solo aguas arriba
    resultado = riesgo.calcular(cuencas, lluvias, {}, {})
    assert resultado[arriba]["nivel"] == "alto"
    assert resultado[abajo]["nivel"] in ("medio", "alto")
    assert any("aguas arriba" in m for m in resultado[abajo]["motivos"])


def test_reporte_de_inundacion_confiable_en_la_cuenca(cuencas):
    cid = next(iter(cuencas))
    confirmado = {"categoria": "inundacion", "estado": "en_revision", "revision": "confirmado"}
    descartado = {"categoria": "inundacion", "estado": "probable", "revision": "descartado"}
    assert riesgo.calcular(cuencas, {}, {}, {cid: [confirmado]})[cid]["nivel"] == "alto"
    assert riesgo.calcular(cuencas, {}, {}, {cid: [descartado]})[cid]["nivel"] == "medio"


def test_mi_zona_por_gps():
    reporte = {"id": "r1", "categoria": "inundacion", "estado": "probable", "revision": None, "lat": -0.01, "lon": -79.38}
    c, estado = cliente(reportes=[reporte])
    cid = estado.cuenca_de(-0.01, -79.38)
    assert cid
    r = c.get("/api/alertas/mi-zona", params={"lat": -0.01, "lon": -79.38}).json()
    assert r["cuenca"] == cid and r["nivel"] == "alto" and "ALTO" in r["aviso"]
    assert r["datos"]["reportes"] == 1
    mapa = c.get("/api/alertas/riesgo").json()
    assert mapa["reportes"][0]["cuenca"] == cid


def test_mi_zona_fuera_de_ecuador():
    c, _ = cliente()
    assert c.get("/api/alertas/mi-zona", params={"lat": 1.0, "lon": -81.9}).status_code == 404  # mar
    assert c.get("/api/alertas/mi-zona", params={"lat": 40, "lon": -3}).status_code == 422


def test_fuente_caida_no_tumba_el_mapa():
    c, estado = cliente(lluvia_mm=70, falla=("caudal", "reportes"))
    datos = c.get("/api/alertas/riesgo").json()
    assert datos["fuentes"]["caudal"]["estado"] == "error"
    assert datos["fuentes"]["reportes"]["estado"] == "error"
    assert datos["resumen"]["alto"] > 0  # sigue con la lluvia
    llamadas = []
    estado.buscar["caudal"] = lambda p: llamadas.append(1) or []
    c.get("/api/alertas/riesgo")
    assert not llamadas  # espera un minuto antes de reintentar


def test_riesgo_personal_segun_distancia_al_rio():
    assert riesgo.nivel_personal("medio", "alto", 0.5)[0] == "alto"   # junto a un río en crecida
    assert riesgo.nivel_personal("medio", "alto", 1.5)[0] == "medio"  # entre 1 y 2 km baja un nivel
    assert riesgo.nivel_personal("medio", "alto", 4.0)[0] == "bajo"   # lejos: el río ya no cuenta
    assert riesgo.nivel_personal("alto", "bajo", 4.0)[0] == "medio"   # lluvia fuerte local: cuidado con quebradas
    assert riesgo.nivel_personal("alto", None, None)[0] == "medio"


def test_mi_zona_lejos_del_rio_baja_el_riesgo():
    c, estado = cliente(lluvia_mm=70)  # todo en riesgo alto por lluvia
    lat, lon = -0.3553, -79.2928  # Luz de América (Santo Domingo)
    rio = estado.rio_cercano(lat, lon)
    r = c.get("/api/alertas/mi-zona", params={"lat": lat, "lon": lon}).json()
    assert r["nivel_cuenca"] == "alto" and r["rio_cercano"]["km"] == rio["km"]
    assert r["nivel"] == ("alto" if rio["km"] <= 1 else "medio")
    assert "río" in r["motivos"][0]

def test_estacion_comunitaria(monkeypatch):
    monkeypatch.setenv("CLAVE_DISPOSITIVO", "clave-de-prueba")
    c, _ = cliente()
    lectura = {"lat": -0.25, "lon": -79.17, "inclinacion": 0}
    clave = {"X-Clave-Dispositivo": "clave-de-prueba"}
    enviar = lambda **cambios: c.post("/api/alertas/lecturas", json={**lectura, **cambios}, headers=clave)

    assert c.get("/api/alertas/nodo").status_code == 404
    assert c.post("/api/alertas/lecturas", json=lectura).status_code == 401
    assert c.post("/api/alertas/lecturas", json=lectura, headers={"X-Clave-Dispositivo": "otra"}).status_code == 401
    assert enviar(lat=50).status_code == 422

    assert enviar().json() == {"nivel": "bajo"}
    assert enviar(inclinacion=8).json() == {"nivel": "medio"}
    assert enviar(inclinacion=20).json() == {"nivel": "alto"}
    assert enviar(sos=True).json() == {"nivel": "alto"}
    nodo = c.get("/api/alertas/nodo").json()
    assert nodo["sos"] and nodo["cuenca"] and "SOS" in nodo["motivos"][0]


def test_el_boton_sos_de_la_estacion_llega_al_modulo_de_reportes(monkeypatch):
    monkeypatch.setenv("CLAVE_DISPOSITIVO", "clave-de-prueba")
    enviados = []
    c, _ = cliente(enviar_sos=lambda lat, lon, clave: enviados.append((lat, lon, clave)))
    enviar = lambda sos: c.post("/api/alertas/lecturas", headers={"X-Clave-Dispositivo": "clave-de-prueba"},
                                json={"lat": -0.25, "lon": -79.17, "inclinacion": 0, "sos": sos})

    enviar(False)
    assert enviados == []
    enviar(True)
    enviar(True)  # la estación repite la lectura cada 10 s: no es un SOS nuevo
    assert enviados == [(-0.25, -79.17, "clave-de-prueba")]
    enviar(False)
    enviar(True)  # se volvió a pulsar
    assert len(enviados) == 2


def test_si_el_modulo_de_reportes_no_responde_la_lectura_igual_se_guarda(monkeypatch):
    monkeypatch.setenv("CLAVE_DISPOSITIVO", "clave-de-prueba")

    def caido(*_):
        raise OSError("sin conexión")

    c, _ = cliente(enviar_sos=caido)
    r = c.post("/api/alertas/lecturas", headers={"X-Clave-Dispositivo": "clave-de-prueba"},
               json={"lat": -0.25, "lon": -79.17, "inclinacion": 0, "sos": True})
    assert r.json() == {"nivel": "alto"} and c.get("/api/alertas/nodo").json()["sos"]
