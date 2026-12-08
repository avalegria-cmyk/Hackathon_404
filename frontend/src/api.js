// Todas las solicitudes van a /api/...; en desarrollo Vite las reenvía a cada microservicio
const API_URL = import.meta.env.VITE_API_URL || '';
const CLAVE = 'sesion';

// sessionStorage se borra al cerrar la pestaña
export const leerSesion = () => {
  try {
    return JSON.parse(sessionStorage.getItem(CLAVE));
  } catch {
    return null;
  }
};
export const guardarSesion = (sesion) => sessionStorage.setItem(CLAVE, JSON.stringify(sesion));
export const borrarSesion = () => sessionStorage.removeItem(CLAVE);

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
    respuesta = await fetch(`${API_URL}/api${ruta}`, {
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
