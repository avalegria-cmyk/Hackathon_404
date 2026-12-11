import { esApp, urlServidor } from './servidor.js';
// Todas las solicitudes van a /api/...; en desarrollo Vite las reenvía a cada microservicio
const CLAVE = 'sesion';

// En el navegador la sesión vive en sessionStorage (se borra al cerrar la pestaña). En la APK va en
// localStorage: Android puede cerrar la app mientras la cámara está abierta y sessionStorage se pierde
const almacen = () => (esApp() ? localStorage : sessionStorage);
export const leerSesion = () => {
  try {
    return JSON.parse(almacen().getItem(CLAVE));
  } catch {
    return null;
  }
};
export const guardarSesion = (sesion) => almacen().setItem(CLAVE, JSON.stringify(sesion));
export const borrarSesion = () => almacen().removeItem(CLAVE);

// Cada microservicio puede devolver el error con un nombre distinto
const leerError = (datos, estado) => {
  const error = datos?.mensaje ?? datos?.message ?? datos?.detail ?? datos?.error;
  if (Array.isArray(error)) return error.map((e) => e.msg ?? e).join('. ');
  return error || `No se pudo completar la operación (código ${estado})`;
};

export const api = async (ruta, { method = 'GET', body } = {}) => {
  const sesion = leerSesion();
  let respuesta;
  try {
    respuesta = await fetch(`${urlServidor()}/api${ruta}`, {
      method,
      headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(sesion ? { Authorization: `Bearer ${sesion.token}` } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  } catch {
    throw new Error('No se pudo conectar con el servidor');
  }

  const datos = await respuesta.json().catch(() => null);
  if (!respuesta.ok) {
    // Si el token venció, se cierra la sesión
    if (respuesta.status === 401 && sesion) window.dispatchEvent(new Event('sesion-vencida'));
    if (respuesta.status >= 500 && !datos) throw new Error('El servicio no está disponible en este momento');
    throw new Error(leerError(datos, respuesta.status));
  }
  return datos;
};
