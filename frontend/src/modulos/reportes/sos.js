import { api, leerSesion } from '../../api.js';
import { esApp, urlServidor } from '../../servidor.js';

// SOS: pedido de ayuda de un toque. Igual que los reportes, primero se guarda en el celular y después se envía:
// sin señal queda pendiente y se reenvía solo. El paquete (id, ubicación, hora, canal, saltos) es el mismo
// que pasará la red mesh de la APK de un celular a otro hasta llegar a uno con internet.

const CLAVE = 'sos:enviados';
const EVENTO = 'sos-cambio';

const leer = () => {
  try {
    return JSON.parse(localStorage.getItem(CLAVE)) ?? [];
  } catch {
    return [];
  }
};
const guardar = (lista) => {
  localStorage.setItem(CLAVE, JSON.stringify(lista.slice(0, 20)));
  window.dispatchEvent(new Event(EVENTO));
};
const actualizar = (id, cambios) => guardar(leer().map((s) => (s.id === id ? { ...s, ...cambios } : s)));

export const leerSos = leer;
export const alCambiarSos = (escuchar) => {
  window.addEventListener(EVENTO, escuchar);
  return () => window.removeEventListener(EVENTO, escuchar);
};

const nuevoId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);

const enviar = async (sos) => {
  const { envio, ...paquete } = sos;
  const sesion = leerSesion();
  let respuesta;
  try {
    respuesta = await fetch(`${urlServidor()}/api/reportes/sos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(sesion ? { Authorization: `Bearer ${sesion.token}` } : {}) },
      body: JSON.stringify({ ...paquete, endpoint: await miEndpoint() }),
    });
  } catch {
    throw Object.assign(new Error('Sin conexión'), { reintentar: true });
  }
  const cuerpo = await respuesta.json().catch(() => null);
  if (respuesta.ok) return cuerpo ?? {};
  // 401 con una sesión vencida: el SOS no espera, se reintenta sin cuenta
  if (respuesta.status === 401 && sesion) window.dispatchEvent(new Event('sesion-vencida'));
  const reintentar = respuesta.status >= 500 || [401, 404, 405, 429].includes(respuesta.status);
  throw Object.assign(new Error(cuerpo?.mensaje ?? `Error ${respuesta.status}`), { reintentar });
};

// Sin internet el SOS sale además por la red mesh de la APK (malla.js escucha este evento)
const avisarPendiente = () => window.dispatchEvent(new Event('sos-pendiente'));

const procesar = async (sos) => {
  try {
    const r = await enviar(sos);
    actualizar(sos.id, { envio: { estado: 'enviado', enviadoEn: new Date().toISOString(), lugar: r.lugar ?? null } });
  } catch (e) {
    actualizar(sos.id, { envio: { estado: e.reintentar ? 'pendiente' : 'error', mensaje: e.message } });
    if (e.reintentar) avisarPendiente();
  }
  return leer().find((s) => s.id === sos.id);
};

// Otro celular de la red mesh lo entregó al servidor
export const marcarEntregadoPorMalla = (id) => actualizar(id, {
  envio: { estado: 'enviado', enviadoEn: new Date().toISOString(), porMalla: true },
});

export async function crearSos({ lat, lon, precision, personas = 1, mensaje = '' }) {
  const sos = {
    id: nuevoId(), creado_en: new Date().toISOString(), canal: 'internet', saltos: 0,
    ubicacion: { lat, lon, precision_m: precision ?? null }, personas, mensaje: mensaje.trim() || null,
    envio: { estado: 'pendiente' },
  };
  guardar([sos, ...leer()]);
  if (navigator.onLine) return procesar(sos);
  avisarPendiente();
  return sos;
}

let sincronizando = false;
export async function sincronizarSos() {
  if (sincronizando || !navigator.onLine) return;
  sincronizando = true;
  try {
    for (const s of leer().filter((x) => x.envio.estado === 'pendiente')) {
      // eslint-disable-next-line no-await-in-loop
      await procesar(s);
    }
  } finally {
    sincronizando = false;
  }
}

export const borrarSos = (id) => guardar(leer().filter((s) => s.id !== id));

// ---- Avisos de SOS cercanos (notificaciones push) ----
const CLAVE_AVISOS = 'sos:avisos';

// En la APK las notificaciones push necesitan Firebase (siguiente versión): por ahora solo en el navegador
export const avisosSoportados = () => !esApp() && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

const registro = async () => {
  if (!avisosSoportados()) return null;
  return navigator.serviceWorker.register('/sw.js');
};

const miEndpoint = async () => {
  try {
    const r = await navigator.serviceWorker?.getRegistration('/');
    return (await r?.pushManager.getSubscription())?.endpoint ?? null;
  } catch {
    return null;
  }
};

const base64AUint8 = (texto) => {
  const relleno = '='.repeat((4 - (texto.length % 4)) % 4);
  const binario = atob((texto + relleno).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(binario, (c) => c.charCodeAt(0));
};

// Sin la clave VAPID en el servidor (responde 503) no hay avisos que activar: se oculta la opción
let servidorConAvisos;
const avisosEnServidor = () => {
  servidorConAvisos ??= fetch(`${urlServidor()}/api/reportes/sos/clave`)
    .then((r) => r.status !== 503)
    .catch(() => { servidorConAvisos = undefined; return true; }); // sin conexión: se vuelve a preguntar luego
  return servidorConAvisos;
};

// ¿Este celular ya recibe avisos? (permiso concedido y suscripción activa)
export async function estadoAvisos() {
  if (!avisosSoportados()) return 'no_soportado';
  if (!(await avisosEnServidor())) return 'no_soportado';
  if (Notification.permission === 'denied') return 'bloqueado';
  const r = await navigator.serviceWorker.getRegistration('/');
  const sus = await r?.pushManager.getSubscription();
  return sus && localStorage.getItem(CLAVE_AVISOS) ? 'activo' : 'inactivo';
}

// Pide permiso, se suscribe y envía la ubicación aproximada (el servicio la redondea a ~100 m)
export async function activarAvisos({ lat, lon }) {
  if (!avisosSoportados()) throw new Error('Este navegador no permite notificaciones. Abre la app en Chrome.');
  const permiso = await Notification.requestPermission();
  if (permiso !== 'granted') throw new Error('No diste permiso para las notificaciones.');
  const { clave_publica: clave } = await api('/reportes/sos/clave');
  const r = await registro();
  await navigator.serviceWorker.ready;
  const sus = (await r.pushManager.getSubscription())
    ?? await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64AUint8(clave) });
  const { endpoint, keys } = sus.toJSON();
  await api('/reportes/sos/suscripcion', { method: 'POST', body: { endpoint, p256dh: keys.p256dh, auth: keys.auth, lat, lon } });
  localStorage.setItem(CLAVE_AVISOS, JSON.stringify({ lat, lon, en: Date.now() }));
}

// Al moverse, la zona se actualiza (como mucho cada 30 minutos)
export async function actualizarZonaAvisos({ lat, lon }) {
  const guardado = JSON.parse(localStorage.getItem(CLAVE_AVISOS) || 'null');
  if (!guardado || Date.now() - guardado.en < 30 * 60 * 1000) return;
  if (await estadoAvisos() === 'activo') await activarAvisos({ lat, lon }).catch(() => {});
}

export async function desactivarAvisos() {
  const r = await navigator.serviceWorker?.getRegistration('/');
  const sus = await r?.pushManager.getSubscription();
  if (sus) {
    await api('/reportes/sos/suscripcion', { method: 'DELETE', body: { endpoint: sus.endpoint } }).catch(() => {});
    await sus.unsubscribe();
  }
  localStorage.removeItem(CLAVE_AVISOS);
}

export const sosCercanos = ({ lat, lon }) => api(`/reportes/sos/cercanos?lat=${lat}&lon=${lon}`);
export const verSos = (id) => api(`/reportes/sos/${encodeURIComponent(id)}`);
export const sosDelPanel = () => api('/reportes/sos/activos');
// SOS que este dispositivo quitó de sus listas con "Limpiar" (se olvidan solos pasadas 48 h)
const CLAVE_OCULTOS = 'sos:ocultos';
export const leerOcultos = () => {
  try {
    const lista = JSON.parse(localStorage.getItem(CLAVE_OCULTOS)) ?? [];
    return new Set(lista.filter((o) => Date.now() - o.en < 48 * 3600 * 1000).map((o) => o.id));
  } catch {
    return new Set();
  }
};
export const ocultarSos = (ids) => {
  const ahora = Date.now();
  let lista = [];
  try {
    lista = (JSON.parse(localStorage.getItem(CLAVE_OCULTOS)) ?? []).filter((o) => ahora - o.en < 48 * 3600 * 1000);
  } catch {
    // lista dañada: se empieza de nuevo
  }
  const nuevos = ids.filter((id) => !lista.some((o) => o.id === id)).map((id) => ({ id, en: ahora }));
  localStorage.setItem(CLAVE_OCULTOS, JSON.stringify([...lista, ...nuevos].slice(-500)));
};

export const atenderSos = (id) => api(`/reportes/sos/${encodeURIComponent(id)}/atendido`, { method: 'PATCH' });

export const formatoDistancia = (m) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`);
