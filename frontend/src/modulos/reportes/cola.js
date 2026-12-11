import { leerSesion } from '../../api.js';
import { urlServidor } from '../../servidor.js';

// Los reportes se guardan primero en el celular y después se envían.
// Si no hay señal o el servicio no responde, quedan "pendientes" y se reenvían solos al volver la conexión.
// Más adelante, la APK podrá pasar estos mismos pendientes por la red mesh (Bluetooth) hasta un celular con internet.

const EVENTO = 'reportes-cambiaron';

const clave = () => `reportes:${leerSesion()?.usuario?.id ?? 'anonimo'}`;

export const leerReportes = () => {
  try {
    return JSON.parse(localStorage.getItem(clave())) ?? [];
  } catch {
    return [];
  }
};

const guardar = (reportes) => {
  try {
    localStorage.setItem(clave(), JSON.stringify(reportes));
  } catch {
    // Sin espacio: se quitan las fotos de los reportes ya enviados y se intenta otra vez
    const livianos = reportes.map((r) => (r.envio.estado === 'enviado' ? { ...r, foto: null } : r));
    localStorage.setItem(clave(), JSON.stringify(livianos));
  }
  window.dispatchEvent(new Event(EVENTO));
};

const actualizar = (id, cambios) => guardar(leerReportes().map((r) => (r.id === id ? { ...r, ...cambios } : r)));

export const alCambiar = (escuchar) => {
  window.addEventListener(EVENTO, escuchar);
  return () => window.removeEventListener(EVENTO, escuchar);
};

const nuevoId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);

// Envía un reporte al microservicio. Devuelve el resultado del modelo o lanza un error con `reintentar`
const enviar = async (reporte) => {
  const { envio, ...datos } = reporte;
  const sesion = leerSesion();
  let respuesta;
  try {
    // Con barra final: Nginx redirige /api/reportes a /api/reportes/ y en la redirección se pierde el POST
    respuesta = await fetch(`${urlServidor()}/api/reportes/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(sesion ? { Authorization: `Bearer ${sesion.token}` } : {}) },
      body: JSON.stringify(datos),
    });
  } catch {
    throw Object.assign(new Error('Sin conexión'), { reintentar: true });
  }
  const cuerpo = await respuesta.json().catch(() => null);
  if (respuesta.ok) return cuerpo ?? {};
  // 5xx: el servicio no está o falló; 404/405: el servicio todavía no existe. Se reintenta después
  const reintentar = respuesta.status >= 500 || respuesta.status === 404 || respuesta.status === 405;
  if (respuesta.status === 401 && sesion) window.dispatchEvent(new Event('sesion-vencida'));
  throw Object.assign(new Error(cuerpo?.mensaje ?? `Error ${respuesta.status}`), { reintentar });
};

const procesar = async (reporte) => {
  try {
    const resultado = await enviar(reporte);
    actualizar(reporte.id, {
      envio: {
        estado: 'enviado',
        enviadoEn: new Date().toISOString(),
        validacion: resultado.estado ?? 'en_revision',
        probabilidad: resultado.probabilidad ?? null,
      },
    });
  } catch (error) {
    actualizar(reporte.id, {
      envio: { estado: error.reintentar ? 'pendiente' : 'error', mensaje: error.message, intentos: (reporte.envio.intentos ?? 0) + 1 },
    });
  }
  return leerReportes().find((r) => r.id === reporte.id);
};

// Guarda el reporte en el celular y lo intenta enviar de inmediato
export const crearReporte = async (datos) => {
  const reporte = { id: nuevoId(), creadoEn: new Date().toISOString(), ...datos, envio: { estado: 'pendiente', intentos: 0 } };
  guardar([reporte, ...leerReportes()]);
  if (!navigator.onLine) return reporte;
  return procesar(reporte);
};

// Reenvía todos los pendientes (al abrir la pantalla, al volver la señal o con el botón "Reintentar")
let sincronizando = false;
export const sincronizar = async () => {
  if (sincronizando || !navigator.onLine) return;
  sincronizando = true;
  try {
    for (const reporte of leerReportes().filter((r) => r.envio.estado === 'pendiente')) {
      // eslint-disable-next-line no-await-in-loop
      await procesar(reporte);
    }
    await traerRevisiones();
  } finally {
    sincronizando = false;
  }
};

// Trae del servicio si un operador ya confirmó o descartó los reportes enviados
const traerRevisiones = async () => {
  const sesion = leerSesion();
  if (!sesion || !leerReportes().some((r) => r.envio.estado === 'enviado' && !r.envio.revision)) return;
  try {
    const respuesta = await fetch(`${urlServidor()}/api/reportes/mios`, { headers: { Authorization: `Bearer ${sesion.token}` } });
    if (!respuesta.ok) return;
    const { reportes } = await respuesta.json();
    const revisados = new Map(reportes.filter((r) => r.revision).map((r) => [r.id, r]));
    if (!revisados.size) return;
    guardar(leerReportes().map((r) => (revisados.has(r.id) && !r.envio.revision
      ? { ...r, envio: { ...r.envio, revision: revisados.get(r.id).revision, nota_revision: revisados.get(r.id).nota_revision } }
      : r)));
  } catch {
    // sin conexión: se intenta la próxima vez
  }
};

export const borrarReporte = (id) => guardar(leerReportes().filter((r) => r.id !== id));

// Reduce la foto a 1024 px y JPEG para que el reporte pese poco (importante sin buena señal)
export const comprimirFoto = (archivo, lado = 1024, calidad = 0.7) => new Promise((resolver, rechazar) => {
  const url = URL.createObjectURL(archivo);
  const imagen = new Image();
  imagen.onload = () => {
    const escala = Math.min(1, lado / Math.max(imagen.width, imagen.height));
    const lienzo = document.createElement('canvas');
    lienzo.width = Math.round(imagen.width * escala);
    lienzo.height = Math.round(imagen.height * escala);
    lienzo.getContext('2d').drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
    URL.revokeObjectURL(url);
    resolver(lienzo.toDataURL('image/jpeg', calidad));
  };
  imagen.onerror = () => {
    URL.revokeObjectURL(url);
    rechazar(new Error('No se pudo leer la foto'));
  };
  imagen.src = url;
});
