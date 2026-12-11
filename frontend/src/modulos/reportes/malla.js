import { registerPlugin } from '@capacitor/core';
import { esApp, urlServidor } from '../../servidor.js';
import { leerSos, marcarEntregadoPorMalla } from './sos.js';

// Red mesh del SOS (solo en la APK). El plugin nativo (MallaPlugin.java, Google Nearby Connections) conecta
// los celulares cercanos por Bluetooth y Wi-Fi Direct sin internet; aquí se decide qué pasar:
//  - mi SOS pendiente se envía a todos los conectados (y otra vez a cada celular que se conecta después)
//  - un SOS ajeno se guarda; si este celular tiene internet lo entrega al servidor (canal "mesh") y avisa
//    a la red que ya llegó; si no, lo reenvía con un salto más (hasta MAX_SALTOS)
// El servidor no duplica: el mismo id que llega por dos caminos se guarda una sola vez.

const Malla = registerPlugin('Malla');
const CLAVE = 'malla:recibidos';
const EVENTO = 'malla-cambio';
const MAX_SALTOS = 8;
const VIGENCIA_MS = 6 * 3600 * 1000; // igual que HORAS_SOS_ACTIVO del servidor
const REINTENTO_MS = 15_000;

let estado = { activa: false, vecinos: 0, conectando: 0, dispositivos: [], nombre: '', error: '' };
let sinVecinosDesde = Date.now();
const REINICIO_MS = 45_000; // si nadie se conecta en este tiempo se vuelve a buscar desde cero
let iniciada = false;

export const estadoMalla = () => estado;
export const mallaSoportada = esApp;

const avisar = () => window.dispatchEvent(new Event(EVENTO));
export const alCambiarMalla = (escuchar) => {
  window.addEventListener(EVENTO, escuchar);
  return () => window.removeEventListener(EVENTO, escuchar);
};

// ---- SOS recibidos de otros celulares ----
export const leerRecibidos = () => {
  try {
    const lista = JSON.parse(localStorage.getItem(CLAVE)) ?? [];
    return lista.filter((s) => Date.now() - new Date(s.recibido_en) < VIGENCIA_MS);
  } catch {
    return [];
  }
};
const guardarRecibidos = (lista) => {
  localStorage.setItem(CLAVE, JSON.stringify(lista.slice(0, 30)));
  avisar();
};
const marcarRecibido = (id, cambios) => guardarRecibidos(leerRecibidos().map((s) => (s.id === id ? { ...s, ...cambios } : s)));

// ---- Mensajes ----
const enviarAVecinos = async (mensaje) => {
  if (!estado.activa || estado.vecinos === 0) return 0;
  try {
    const { enviados } = await Malla.enviar({ datos: JSON.stringify({ v: 1, ...mensaje }) });
    return enviados;
  } catch {
    return 0;
  }
};

// Ubicación exacta tal como la leyó el GPS de quien pide ayuda (lat/lon con 6 decimales ≈ 10 cm y su precisión)
const ubicacionExacta = (u) => ({
  lat: Number(u.lat.toFixed(6)),
  lon: Number(u.lon.toFixed(6)),
  precision_m: Number.isFinite(u.precision_m) ? Math.round(u.precision_m) : null,
});

// Lo que viaja por la red mesh. "dispositivo" (modelo del celular que pidió ayuda) solo se muestra en los
// celulares; al servidor van los mismos campos de siempre
const paquete = (s, saltos) => ({
  id: s.id, creado_en: s.creado_en, ubicacion: ubicacionExacta(s.ubicacion), personas: s.personas,
  mensaje: s.mensaje ?? null, saltos, dispositivo: s.dispositivo ?? null,
});
const textoCorto = (t, max) => (typeof t === 'string' && t.trim() ? t.trim().slice(0, max) : null);

const valido = (s) => s && typeof s.id === 'string' && /^[A-Za-z0-9-]{8,64}$/.test(s.id)
  && Number.isFinite(s.ubicacion?.lat) && Number.isFinite(s.ubicacion?.lon) && typeof s.creado_en === 'string'
  && Number.isInteger(s.saltos) && s.saltos >= 0 && s.saltos <= MAX_SALTOS;

// Entrega al servidor un SOS que llegó por la red (sin la cuenta de este celular: no es suyo)
const entregar = async (s) => {
  try {
    const r = await fetch(`${urlServidor()}/api/reportes/sos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: s.id, creado_en: s.creado_en, ubicacion: s.ubicacion, personas: s.personas, mensaje: s.mensaje, saltos: s.saltos, canal: 'mesh',
      }),
    });
    if (r.ok) return { ok: true };
    const datos = await r.json().catch(() => null);
    return { ok: false, motivo: datos?.mensaje ?? `El servidor respondió ${r.status}`, definitivo: r.status === 422 };
  } catch {
    return { ok: false, motivo: 'Sin conexión con el servidor' };
  }
};

const yaEntregado = async (id) => {
  const conocido = leerRecibidos().find((s) => s.id === id);
  if (conocido) {
    if (conocido.entregado) return;
    marcarRecibido(id, { entregado: true });
  }
  const propio = leerSos().find((s) => s.id === id);
  if (propio && propio.envio.estado !== 'enviado') marcarEntregadoPorMalla(id);
  if (!conocido && !propio) return; // no lo conocíamos: no hace falta repetir el aviso
  await enviarAVecinos({ tipo: 'entregado', id });
};

const intentarEntregar = async (s) => {
  const r = await entregar(s);
  if (r.ok) {
    await yaEntregado(s.id);
    return true;
  }
  // Se guarda el motivo para verlo en el detalle; un SOS con datos no válidos (422) no se vuelve a intentar
  marcarRecibido(s.id, { motivo: r.motivo, rechazado: Boolean(r.definitivo) });
  return false;
};

// El celular puente vuelve a intentar solo cada tanto (el servidor pudo estar caído o con el límite lleno)
const entregarPendientes = async () => {
  if (!navigator.onLine) return;
  for (const s of leerRecibidos().filter((x) => !x.entregado && !x.rechazado)) {
    // eslint-disable-next-line no-await-in-loop
    await intentarEntregar(s);
  }
};

const alRecibir = async ({ datos }) => {
  let m;
  try {
    m = JSON.parse(datos);
  } catch {
    return;
  }
  if (m?.v !== 1) return;
  if (m.tipo === 'entregado' && typeof m.id === 'string') {
    await yaEntregado(m.id);
    return;
  }
  if (m.tipo !== 'sos' || !valido(m.sos)) return;

  const { id } = m.sos;
  if (leerSos().some((s) => s.id === id) || leerRecibidos().some((s) => s.id === id)) return; // repetido
  const s = {
    ...paquete({ ...m.sos, dispositivo: textoCorto(m.sos.dispositivo, 60), mensaje: textoCorto(m.sos.mensaje, 140) }, m.sos.saltos + 1),
    recibido_en: new Date().toISOString(), entregado: false,
  };
  if (s.saltos > MAX_SALTOS) return;
  guardarRecibidos([s, ...leerRecibidos()]);

  if (!(await intentarEntregar(s))) await enviarAVecinos({ tipo: 'sos', sos: paquete(s, s.saltos) });
};

// Todo lo pendiente (mío y ajeno) vuelve a salir: a un celular recién conectado o al volver la señal
export const difundirPendientes = async () => {
  for (const s of leerSos().filter((x) => x.envio.estado === 'pendiente')) {
    // eslint-disable-next-line no-await-in-loop
    await enviarAVecinos({ tipo: 'sos', sos: paquete({ ...s, dispositivo: estado.nombre || null }, 0) });
  }
  for (const s of leerRecibidos().filter((x) => !x.entregado && !x.rechazado)) {
    // eslint-disable-next-line no-await-in-loop
    if (!(await intentarEntregar(s))) await enviarAVecinos({ tipo: 'sos', sos: paquete(s, s.saltos) });
  }
};

const actualizarEstado = (cambios) => {
  estado = { ...estado, ...cambios };
  avisar();
};

// "Samsung SM-A125F~a1b2" -> "Samsung SM-A125F"
const datosEstado = (r) => ({
  activa: r.activa,
  vecinos: r.vecinos,
  conectando: r.conectando ?? 0,
  dispositivos: (r.dispositivos ?? []).map((n) => String(n).split('~')[0] || 'celular'),
  ...(r.nombre ? { nombre: String(r.nombre).split('~')[0] } : {}),
});

const encender = async () => {
  try {
    const r = await Malla.iniciar({});
    actualizarEstado({ ...datosEstado(r), error: '' });
    sinVecinosDesde = Date.now();
    return true;
  } catch (e) {
    // Sin permisos todavía, Bluetooth apagado o sin servicios de Google Play: se reintenta
    actualizarEstado({ activa: false, error: e?.message ?? 'No se pudo activar la red mesh' });
    return false;
  }
};

// Se llama una vez al abrir la app
export async function iniciarMalla() {
  if (!esApp() || iniciada) return;
  iniciada = true;
  await Malla.addListener('mensaje', alRecibir);
  await Malla.addListener('vecinos', (r) => {
    actualizarEstado(datosEstado({ ...r, activa: estado.activa }));
    if (r.vecinos > 0) sinVecinosDesde = Date.now();
    if (r.nuevo) difundirPendientes();
  });
  // Un SOS mío que no salió por internet se pasa de inmediato a la red
  window.addEventListener('sos-pendiente', () => difundirPendientes());
  window.addEventListener('online', () => difundirPendientes());

  // Vigila la red: la enciende cuando haya permisos/Bluetooth y, si nadie se conecta en un rato,
  // vuelve a buscar desde cero (el Bluetooth se apagó y prendió, o se agotaron los reintentos)
  await encender();
  setInterval(async () => {
    await entregarPendientes();
    if (!estado.activa) {
      await encender();
    } else if (estado.vecinos === 0 && estado.conectando === 0 && Date.now() - sinVecinosDesde > REINICIO_MS) {
      await reiniciarMalla();
    }
  }, REINTENTO_MS);
}

// También lo usa el botón "Buscar de nuevo" de la pantalla del SOS
export async function reiniciarMalla() {
  try {
    await Malla.detener();
  } catch {
    // ya estaba apagada
  }
  actualizarEstado({ activa: false, vecinos: 0, conectando: 0, dispositivos: [] });
  return encender();
}
