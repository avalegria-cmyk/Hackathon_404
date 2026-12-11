import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { abrirAlmacen } from '../src/almacen.js';
import { crearApp } from '../src/app.js';
import { buscarCercanos } from '../src/cercanos.js';
import { distanciaKm } from '../src/geo.js';
import { leerImportacion } from '../src/importador.js';
import { crearRutas } from '../src/rutas.js';
import { calcularHuella } from '../src/sos.js';

const SECRETO = 'secreto-de-prueba-con-mas-de-treinta-y-dos-caracteres';
const SEMILLA = join(dirname(fileURLToPath(import.meta.url)), '..', 'semilla', 'albergues-sngr-2016.json');

const token = (datos, segundos = 600) => {
  const b = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const ahora = Math.floor(Date.now() / 1000);
  const contenido = `${b({ alg: 'HS256', typ: 'JWT' })}.${b({ ...datos, iat: ahora, exp: ahora + segundos })}`;
  return `${contenido}.${createHmac('sha256', SECRETO).update(contenido).digest('base64url')}`;
};
const OPERADOR = token({ sub: 2, rol: 'OPERADOR' });
const ADMIN = token({ sub: 1, rol: 'ADMIN' });
const CIUDADANO = token({ sub: 3, rol: 'CIUDADANO' });

let servidor;
let base;
let almacen;

const pedir = async (ruta, { method = 'GET', body, auth } = {}) => {
  const r = await fetch(`${base}/api/puntos-seguros${ruta}`, {
    method,
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(auth ? { Authorization: `Bearer ${auth}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { estado: r.status, datos: r.headers.get('content-type')?.includes('json') ? await r.json() : null };
};

before(async () => {
  almacen = abrirAlmacen(':memory:', SEMILLA);
  const rutas = crearRutas({ osrmUrl: '' }); // sin internet en las pruebas
  const teselas = { tieneMapaLocal: false, obtener: async () => null };
  servidor = createServer(crearApp({ almacen, secreto: SECRETO, rutas, teselas }));
  servidor.listen(0);
  await once(servidor, 'listening');
  base = `http://127.0.0.1:${servidor.address().port}`;
});
after(() => servidor.close());

describe('datos de la SNGR', () => {
  test('carga los 1127 albergues, todos dentro de Ecuador', async () => {
    const { estado, datos } = await pedir('/puntos?tipo=albergue');
    assert.equal(estado, 200);
    assert.equal(datos.total, 1127);
    assert.ok(datos.puntos.every((p) => p.lat > -5.2 && p.lat < 1.8 && p.lon > -92.2 && p.lon < -75));
    assert.ok(!('responsable' in datos.puntos[0]), 'no publica nombres de responsables');
  });

  test('filtra por provincia sin importar tildes y por evento', async () => {
    const { datos } = await pedir('/puntos?provincia=galapagos');
    assert.equal(datos.total, 13);
    const volcan = await pedir('/puntos?tipo=albergue&evento=volcan_cotopaxi');
    assert.ok(volcan.datos.total > 300);
    assert.ok(volcan.datos.puntos.every((p) => p.eventos.includes('volcan_cotopaxi')));
  });

  test('catálogo provincia → cantón → parroquia', async () => {
    const { datos } = await pedir('/catalogo');
    assert.ok(datos.Cotopaxi.Latacunga.includes('Toacaso'));
  });
});

describe('punto más cercano', () => {
  test('en Latacunga recomienda un albergue cercano', async () => {
    const { estado, datos } = await pedir('/cercanos?lat=-0.9346&lon=-78.6156');
    assert.equal(estado, 200);
    assert.equal(datos.motivo, 'albergue');
    assert.equal(datos.recomendado.tipo, 'albergue');
    assert.ok(datos.recomendado.distancia.km < 15);
  });

  test('si no hay albergue cerca, recomienda el comité comunitario', () => {
    const puntos = [
      { id: 'a', tipo: 'albergue', lat: -2.0, lon: -79.0, estado: 'activo', eventos: ['otros'] },
      { id: 'c', tipo: 'comite_comunitario', lat: -1.01, lon: -78.01, estado: 'activo', eventos: ['otros'] },
    ];
    const r = buscarCercanos(puntos, { lat: -1.0, lon: -78.0, radioKm: 15 });
    assert.equal(r.recomendado.id, 'c');
    assert.equal(r.motivo, 'sin_albergue_cercano');
  });

  test('no recomienda albergues cerrados ni llenos', () => {
    const puntos = [
      { id: 'lleno', tipo: 'albergue', lat: -1.0, lon: -78.0, estado: 'lleno', eventos: ['otros'] },
      { id: 'abierto', tipo: 'albergue', lat: -1.05, lon: -78.0, estado: 'activo', eventos: ['otros'] },
    ];
    assert.equal(buscarCercanos(puntos, { lat: -1.0, lon: -78.0 }).recomendado.id, 'abierto');
  });

  test('rechaza coordenadas fuera de Ecuador', async () => {
    assert.equal((await pedir('/cercanos?lat=40&lon=-3')).estado, 400);
  });
});

describe('rutas', () => {
  test('sin servidor de rutas devuelve línea recta con rumbo', async () => {
    const { datos } = await pedir('/ruta?desde=-0.93,-78.61&hasta=-0.90,-78.61');
    assert.equal(datos.tipo, 'linea_recta');
    assert.equal(datos.hacia, 'norte');
    assert.ok(Math.abs(datos.distancia_km - distanciaKm(-0.93, -78.61, -0.90, -78.61)) < 0.01);
  });

  test('usa OSRM cuando responde', async () => {
    const falso = async () => ({ ok: true, json: async () => ({ routes: [{ distance: 1500, duration: 120, geometry: { coordinates: [[-78.61, -0.93], [-78.61, -0.92]] }, legs: [{ steps: [{ maneuver: { type: 'depart' }, name: 'Calle Quito', distance: 1500 }] }] }] }) });
    const ruta = await crearRutas({ osrmUrl: 'http://osrm', fetchFn: falso })({ lat: -0.93, lon: -78.61 }, { lat: -0.92, lon: -78.61 });
    assert.equal(ruta.tipo, 'calles');
    assert.equal(ruta.minutos, 20);
    assert.match(ruta.pasos[0], /Calle Quito/);
  });

  test('si OSRM falla, vuelve a la línea recta', async () => {
    const roto = async () => { throw new Error('sin red'); };
    const ruta = await crearRutas({ osrmUrl: 'http://osrm', fetchFn: roto })({ lat: -0.5, lon: -78.5 }, { lat: -0.6, lon: -78.5 });
    assert.equal(ruta.motivo, 'sin_conexion');
  });
});

describe('botón SOS y red mesh', () => {
  const paquete = (extra = {}) => {
    const p = { id: randomUUID(), lat: -0.9346, lon: -78.6156, personas: 3, creado: new Date().toISOString(), mensaje: 'Agua sube', ...extra };
    return { ...p, huella: calcularHuella(p), ttl: 8, saltos: 0 };
  };

  test('recibe una alerta directa y devuelve el punto recomendado', async () => {
    const { estado, datos } = await pedir('/sos', { method: 'POST', body: paquete() });
    assert.equal(estado, 201);
    assert.equal(datos.recomendado.tipo, 'albergue');
  });

  test('la misma alerta por dos celulares se guarda una sola vez', async () => {
    const p = paquete();
    const a = await pedir('/sos/relevo', { method: 'POST', body: { paquetes: [{ ...p, saltos: 2, relevos: ['cel-a1', 'cel-b2'] }] } });
    const b = await pedir('/sos/relevo', { method: 'POST', body: { paquetes: [{ ...p, saltos: 1, relevos: ['cel-c3'] }] } });
    assert.equal(a.datos.resultados[0].duplicada, false);
    assert.equal(b.datos.resultados[0].duplicada, true);
    const guardada = almacen.sos(p.id);
    assert.equal(guardada.via, 'mesh');
    assert.equal(guardada.saltos, 1);
    assert.deepEqual(guardada.relevos.sort(), ['cel-a1', 'cel-b2', 'cel-c3']);
  });

  test('rechaza paquetes alterados, vencidos o con demasiados saltos', async () => {
    const alterado = { ...paquete(), personas: 50 };
    const viejo = paquete({ creado: new Date(Date.now() - 7 * 3600 * 1000).toISOString() });
    const saltado = { ...paquete(), saltos: 9, ttl: 8 };
    const { datos } = await pedir('/sos/relevo', { method: 'POST', body: { paquetes: [alterado, viejo, saltado] } });
    assert.deepEqual(datos.resultados.map((r) => r.aceptado), [false, false, false]);
    assert.match(datos.resultados[0].error, /huella/);
  });

  test('solo un operador ve y atiende las alertas', async () => {
    assert.equal((await pedir('/sos')).estado, 401);
    assert.equal((await pedir('/sos', { auth: CIUDADANO })).estado, 403);
    const { datos } = await pedir('/sos', { auth: OPERADOR });
    const id = datos.alertas[0].id;
    const cambio = await pedir(`/sos/${id}`, { method: 'PATCH', auth: OPERADOR, body: { estado: 'en_camino', nota: 'Brigada sale' } });
    assert.equal(cambio.datos.estado, 'en_camino');
    const visto = await pedir(`/sos/${id}`);
    assert.equal(visto.datos.nota, 'Brigada sale');
  });
});

describe('operadores y administradores', () => {
  test('un operador agrega un comité comunitario y corrige un albergue', async () => {
    const nuevo = await pedir('/puntos', { method: 'POST', auth: OPERADOR, body: { tipo: 'comite_comunitario', nombre: 'Comité barrio La Laguna', lat: -0.93, lon: -78.61 } });
    assert.equal(nuevo.estado, 201);
    assert.equal(nuevo.datos.precision, 'verificada');
    const corregido = await pedir('/puntos/sngr-0093', { method: 'PATCH', auth: OPERADOR, body: { lat: -0.9301, lon: -78.6042, estado: 'lleno' } });
    assert.equal(corregido.datos.precision, 'verificada');
    assert.equal(corregido.datos.estado, 'lleno');
  });

  test('un ciudadano no puede editar', async () => {
    const r = await pedir('/puntos/sngr-0001', { method: 'PATCH', auth: CIUDADANO, body: { estado: 'cerrado' } });
    assert.equal(r.estado, 403);
  });

  test('el administrador importa GeoJSON de OpenStreetMap sin duplicar', async () => {
    const geo = { type: 'FeatureCollection', features: [
      { type: 'Feature', properties: { name: 'Punto de encuentro Parque', emergency: 'assembly_point' }, geometry: { type: 'Point', coordinates: [-78.5, -0.2] } },
      { type: 'Feature', properties: { name: 'Fuera del país' }, geometry: { type: 'Point', coordinates: [2.3, 48.8] } },
    ] };
    const primera = await pedir('/importar', { method: 'POST', auth: ADMIN, body: { formato: 'geojson', contenido: geo, tipo: 'zona_alta' } });
    assert.deepEqual(primera.datos, { leidos: 1, nuevos: 1, repetidos: 0 });
    const segunda = await pedir('/importar', { method: 'POST', auth: ADMIN, body: { formato: 'geojson', contenido: geo } });
    assert.equal(segunda.datos.nuevos, 0);
    assert.equal((await pedir('/importar', { method: 'POST', auth: OPERADOR, body: {} })).estado, 403);
  });

  test('lee CSV con punto y coma', () => {
    const lista = leerImportacion({ formato: 'csv', tipo: 'comite_comunitario', contenido: 'nombre;latitud;longitud\n"Comité San Juan";-1,25;-78,62\n' });
    assert.equal(lista.length, 1);
    assert.equal(lista[0].tipo, 'comite_comunitario');
    assert.equal(lista[0].lat, -1.25);
  });
});
