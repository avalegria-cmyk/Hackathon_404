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

let estado = { activa: false, vecinos: 0, error: '' };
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

// Solo los campos del SOS que entiende el servidor (sin datos de envío ni de la cuenta)
const paquete = (s, saltos) => ({
  id: s.id, creado_en: s.creado_en, ubicacion: s.ubicacion, personas: s.personas, mensaje: s.mensaje ?? null, saltos,
});

const valido = (s) => s && typeof s.id === 'string' && /^[A-Za-z0-9-]{8,64}$/.test(s.id)
  && Number.isFinite(s.ubicacion?.lat) && Number.isFinite(s.ubicacion?.lon) && typeof s.creado_en === 'string'
  && Number.isInteger(s.saltos) && s.saltos >= 0 && s.saltos <= MAX_SALTOS;

// Entrega al servidor un SOS que llegó por la red (sin la cuenta de este celular: no es suyo)
const entregar = async (s) => {
  try {
    const r = await fetch(`${urlServidor()}/api/reportes/sos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...paquete(s, s.saltos), canal: 'mesh' }),
    });
    return r.ok;
  } catch {
    return false;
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
  if (await entregar(s)) {
    await yaEntregado(s.id);
    return true;
  }
  return false;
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
  const s = { ...paquete(m.sos, m.sos.saltos + 1), recibido_en: new Date().toISOString(), entregado: false };
  if (s.saltos > MAX_SALTOS) return;
  guardarRecibidos([s, ...leerRecibidos()]);

  if (!(await intentarEntregar(s))) await enviarAVecinos({ tipo: 'sos', sos: paquete(s, s.saltos) });
};

// Todo lo pendiente (mío y ajeno) vuelve a salir: a un celular recién conectado o al volver la señal
export const difundirPendientes = async () => {
  for (const s of leerSos().filter((x) => x.envio.estado === 'pendiente')) {
    // eslint-disable-next-line no-await-in-loop
    await enviarAVecinos({ tipo: 'sos', sos: paquete(s, 0) });
  }
  for (const s of leerRecibidos().filter((x) => !x.entregado)) {
    // eslint-disable-next-line no-await-in-loop
    if (!(await intentarEntregar(s))) await enviarAVecinos({ tipo: 'sos', sos: paquete(s, s.saltos) });
  }
};

const actualizarEstado = (cambios) => {
  estado = { ...estado, ...cambios };
  avisar();
};

const encender = async () => {
  try {
    const r = await Malla.iniciar({});
    actualizarEstado({ activa: r.activa, vecinos: r.vecinos, error: '' });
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
    actualizarEstado({ vecinos: r.vecinos });
    if (r.nuevo) difundirPendientes();
  });
  // Un SOS mío que no salió por internet se pasa de inmediato a la red
  window.addEventListener('sos-pendiente', () => difundirPendientes());
  window.addEventListener('online', () => difundirPendientes());

  if (!(await encender())) {
    const reintento = setInterval(async () => {
      if (await encender()) clearInterval(reintento);
    }, REINTENTO_MS);
  }
}
