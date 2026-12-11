import { leerSesion } from '../../api.js';
import { urlServidor } from '../../servidor.js';

// Botón de pánico. La alerta se guarda primero en el celular y se envía apenas haya cómo:
//   1. Con internet: directo a /api/puntos-seguros/sos
//   2. Sin internet: queda "pendiente". La APK (Capacitor) la pasa a celulares cercanos por la red mesh
//      (Bluetooth / Wi-Fi Direct) con paquetesParaMesh() y recibirDeMesh(); el primero que tenga internet
//      la entrega en /api/puntos-seguros/sos/relevo. El formato y las precauciones están en el README del módulo.

const CLAVE = 'puntos-seguros:sos';
const CLAVE_EQUIPO = 'puntos-seguros:equipo';
const EVENTO = 'sos-cambio';
export const TTL = 8; // máximo de saltos entre celulares

const leer = () => {
  try {
    return JSON.parse(localStorage.getItem(CLAVE)) ?? [];
  } catch {
    return [];
  }
};
const guardar = (lista) => {
  localStorage.setItem(CLAVE, JSON.stringify(lista.slice(0, 30)));
  window.dispatchEvent(new Event(EVENTO));
};
const actualizar = (id, cambios) => guardar(leer().map((s) => (s.id === id ? { ...s, ...cambios } : s)));

export const leerAlertas = leer;
export const alCambiarSos = (fn) => {
  window.addEventListener(EVENTO, fn);
  return () => window.removeEventListener(EVENTO, fn);
};

// Id corto y anónimo de este celular, para que los relevos sepan por dónde pasó la alerta
const idEquipo = () => {
  let id = localStorage.getItem(CLAVE_EQUIPO);
  if (!id) {
    id = `cel-${crypto.getRandomValues(new Uint32Array(2)).join('').slice(0, 12)}`;
    localStorage.setItem(CLAVE_EQUIPO, id);
  }
  return id;
};

const uuid = () => (crypto.randomUUID ? crypto.randomUUID()
  : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16)));

// SHA-256. crypto.subtle solo existe en https o localhost; en otro caso se usa la versión en JS
const K = new Uint32Array([0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
  0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7,
  0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb,
  0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f,
  0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]);
function sha256Js(bytes) {
  const largo = bytes.length;
  const total = Math.ceil((largo + 9) / 64) * 64;
  const m = new Uint8Array(total);
  m.set(bytes);
  m[largo] = 0x80;
  const vista = new DataView(m.buffer);
  vista.setUint32(total - 4, largo * 8);
  vista.setUint32(total - 8, Math.floor((largo * 8) / 2 ** 32));
  const h = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
  const w = new Uint32Array(64);
  const rot = (x, n) => (x >>> n) | (x << (32 - n));
  for (let i = 0; i < total; i += 64) {
    for (let t = 0; t < 16; t += 1) w[t] = vista.getUint32(i + t * 4);
    for (let t = 16; t < 64; t += 1) {
      const s0 = rot(w[t - 15], 7) ^ rot(w[t - 15], 18) ^ (w[t - 15] >>> 3);
      const s1 = rot(w[t - 2], 17) ^ rot(w[t - 2], 19) ^ (w[t - 2] >>> 10);
      w[t] = (w[t - 16] + s0 + w[t - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, hh] = h;
    for (let t = 0; t < 64; t += 1) {
      const t1 = (hh + (rot(e, 6) ^ rot(e, 11) ^ rot(e, 25)) + ((e & f) ^ (~e & g)) + K[t] + w[t]) >>> 0;
      const t2 = ((rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
      [hh, g, f, e, d, c, b, a] = [g, f, e, (d + t1) >>> 0, c, b, a, (t1 + t2) >>> 0];
    }
    [a, b, c, d, e, f, g, hh].forEach((v, k) => { h[k] = (h[k] + v) >>> 0; });
  }
  return [...h].map((x) => x.toString(16).padStart(8, '0')).join('');
}
const sha256 = async (texto) => {
  const bytes = new TextEncoder().encode(texto);
  if (crypto.subtle) {
    const r = await crypto.subtle.digest('SHA-256', bytes);
    return [...new Uint8Array(r)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  return sha256Js(bytes);
};

// Mismo texto que usa el servicio (modulo-3-puntos-seguros/src/sos.js) para comprobar que nadie cambió la alerta
const textoHuella = (p) => [p.id, Number(p.lat).toFixed(5), Number(p.lon).toFixed(5), p.personas, p.creado, p.mensaje ?? ''].join('|');

async function enviar(alerta) {
  const sesion = leerSesion();
  const { estado, respuesta, error, ...paquete } = alerta; // eslint-disable-line no-unused-vars
  let r;
  try {
    r = await fetch(`${urlServidor()}/api/puntos-seguros/sos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(sesion ? { Authorization: `Bearer ${sesion.token}` } : {}) },
      body: JSON.stringify(paquete),
    });
  } catch {
    actualizar(alerta.id, { estado: 'pendiente', error: 'Sin conexión' });
    return leer().find((s) => s.id === alerta.id);
  }
  const cuerpo = await r.json().catch(() => null);
  if (r.ok) actualizar(alerta.id, { estado: 'enviada', respuesta: cuerpo, error: '' });
  else if (r.status >= 500 || r.status === 429) actualizar(alerta.id, { estado: 'pendiente', error: cuerpo?.mensaje ?? 'Servicio no disponible' });
  else actualizar(alerta.id, { estado: 'rechazada', error: cuerpo?.mensaje ?? `Error ${r.status}` });
  return leer().find((s) => s.id === alerta.id);
}

export async function crearAlerta({ lat, lon, precision, personas = 1, mensaje = '' }) {
  const base = { id: uuid(), lat: Number(lat.toFixed(5)), lon: Number(lon.toFixed(5)), personas, creado: new Date().toISOString(), mensaje: mensaje.slice(0, 140) };
  const alerta = { ...base, huella: await sha256(textoHuella(base)), precision_m: precision ?? null, ttl: TTL, saltos: 0, relevos: [], estado: 'pendiente' };
  guardar([alerta, ...leer()]);
  if (!navigator.onLine) return alerta;
  return enviar(alerta);
}

let enviando = false;
export async function sincronizarSos() {
  if (enviando || !navigator.onLine) return;
  enviando = true;
  try {
    for (const a of leer().filter((s) => s.estado === 'pendiente')) await enviar(a); // eslint-disable-line no-await-in-loop
    // Estado que pone el operador (por ejemplo, "brigada en camino")
    for (const a of leer().filter((s) => s.estado === 'enviada')) {
      // eslint-disable-next-line no-await-in-loop
      const r = await fetch(`${urlServidor()}/api/puntos-seguros/sos/${a.id}`).catch(() => null);
      if (r?.ok) {
        const d = await r.json(); // eslint-disable-line no-await-in-loop
        actualizar(a.id, { seguimiento: { estado: d.estado, nota: d.nota, actualizado: d.actualizado } });
      }
    }
  } finally {
    enviando = false;
  }
}

export const borrarAlerta = (id) => guardar(leer().filter((s) => s.id !== id));

// ---- Puente para la APK (red mesh). La web no puede hablar por Bluetooth con otros celulares ----
// Paquetes que este celular debe retransmitir: los suyos pendientes y los que recibió de otros, vigentes y con saltos libres
export const paquetesParaMesh = () => leer()
  .filter((s) => s.estado === 'pendiente' && s.saltos < s.ttl && Date.now() - new Date(s.creado).getTime() < 6 * 3600 * 1000)
  .map(({ estado, respuesta, error, seguimiento, ...p }) => ({ ...p, saltos: p.saltos + 1, relevos: [...p.relevos, idEquipo()] })); // eslint-disable-line no-unused-vars

// Un paquete que llegó de otro celular: se guarda (sin duplicar) para entregarlo o seguir pasándolo
export function recibirDeMesh(paquete) {
  if (!paquete?.id || leer().some((s) => s.id === paquete.id)) return false;
  if (paquete.saltos > paquete.ttl || paquete.ttl > TTL) return false;
  guardar([...leer(), { ...paquete, estado: 'pendiente', ajena: true }]);
  if (navigator.onLine) entregarRelevos();
  return true;
}

// Entrega en un solo envío las alertas de otros celulares que pasaron por aquí
export async function entregarRelevos() {
  const ajenas = leer().filter((s) => s.ajena && s.estado === 'pendiente');
  if (!ajenas.length) return;
  try {
    const r = await fetch(`${urlServidor()}/api/puntos-seguros/sos/relevo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ paquetes: ajenas.map(({ estado, ajena, ...p }) => p) }), // eslint-disable-line no-unused-vars
    });
    if (!r.ok) return;
    const { resultados } = await r.json();
    for (const res of resultados) actualizar(res.id, { estado: res.aceptado ? 'entregada' : 'rechazada', error: res.error ?? '' });
  } catch {
    // sin conexión: queda para el próximo intento
  }
}

// La APK registra aquí su transporte mesh cuando arranca: window.puntosSegurosMesh = { paquetesParaMesh, recibirDeMesh }
if (typeof window !== 'undefined') window.puntosSegurosMesh = { paquetesParaMesh, recibirDeMesh, entregarRelevos };
