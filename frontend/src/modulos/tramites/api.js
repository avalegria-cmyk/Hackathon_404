// Cliente del microservicio de trámites (Módulo 2). Usa el api() común del equipo,
// que agrega el token de la sesión y cierra la sesión si el token venció.
import { api } from '../../api.js';

const PREFIJO = '/tramites';
const CACHE = 'tramites:offline:v1:';

const consulta = (params) => {
  const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v));
  return qs.size ? `?${qs}` : '';
};

// Las consultas públicas se guardan para poder verlas sin conexión
async function leer(ruta) {
  try {
    const datos = await api(`${PREFIJO}${ruta}`);
    try {
      localStorage.setItem(`${CACHE}${ruta}`, JSON.stringify(datos));
    } catch {
      // Sin espacio o sin permiso: se sigue sin caché
    }
    return datos;
  } catch (error) {
    try {
      const guardado = localStorage.getItem(`${CACHE}${ruta}`);
      if (guardado !== null) return JSON.parse(guardado);
    } catch {
      // Caché ilegible: se informa el error original
    }
    throw error;
  }
}

const enviar = (ruta, method, body) => api(`${PREFIJO}${ruta}`, { method, body });

export const tramitesApi = {
  capacitacion: (fase) => leer(`/capacitacion${consulta({ fase })}`),
  quiz: (fase) => leer(`/capacitacion/quiz${consulta({ fase })}`),
  evaluarQuiz: (respuestas) => enviar('/capacitacion/quiz/evaluar', 'POST', { respuestas }),
  catalogo: ({ categoria, q } = {}) => leer(`/catalogo${consulta({ categoria, q })}`),
  tramite: (slug) => leer(`/catalogo/${encodeURIComponent(slug)}`),
  perdidas: () => leer('/perdidas'),
  instituciones: (tramite) => leer(`/instituciones${consulta({ tramite })}`),
  plan: (datos) => enviar('/asistente/plan', 'POST', datos),
  alertaActiva: () => api(`${PREFIJO}/alertas/activa`),
  admin: {
    yo: () => api(`${PREFIJO}/admin/me`),
    guardarTramite: (datos, slug) =>
      enviar(slug ? `/admin/tramites/${encodeURIComponent(slug)}` : '/admin/tramites', slug ? 'PUT' : 'POST', datos),
    borrarTramite: (slug) => enviar(`/admin/tramites/${encodeURIComponent(slug)}`, 'DELETE'),
    guardarInstitucion: (datos, slug) =>
      enviar(slug ? `/admin/instituciones/${encodeURIComponent(slug)}` : '/admin/instituciones', slug ? 'PUT' : 'POST', datos),
    borrarInstitucion: (slug) => enviar(`/admin/instituciones/${encodeURIComponent(slug)}`, 'DELETE'),
  },
};
