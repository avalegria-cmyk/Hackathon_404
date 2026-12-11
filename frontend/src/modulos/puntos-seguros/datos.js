import { api } from '../../api.js';

// Datos del módulo 3. Los puntos se guardan en el celular para que el mapa y "¿Qué hay cerca de mí?"
// funcionen sin conexión con la última lista descargada.

const CLAVE_PUNTOS = 'puntos-seguros:datos';

export const CAPAS = {
  albergue: { nombre: 'Lugares calificados para alojamiento temporal', corto: 'Albergues', color: 'albergue', grupo: 'capacidades' },
};

// Calificación de cada albergue (como los estados verde / naranja / rojo del visor de la SNGR)
export const CALIFICACIONES = {
  apto: { nombre: 'Aptos', color: 'verde' },
  con_recomendaciones: { nombre: 'Con recomendaciones', color: 'naranja' },
  no_disponible: { nombre: 'Llenos o cerrados', color: 'rojo' },
};
export const calificacionDe = (p) => (p.estado === 'lleno' || p.estado === 'cerrado' ? 'no_disponible'
  : p.calificacion === 'apto' ? 'apto' : 'con_recomendaciones');

// Por ahora el módulo trabaja solo con el fenómeno El Niño (albergues calificados para inundaciones)
export const EVENTO = 'inundacion';
export const NOMBRE_EVENTO_ACTIVO = 'Fenómeno El Niño';
export const sirveParaNino = (p) => p.tipo === 'albergue' && p.eventos?.includes(EVENTO);

export const PRECISION = {
  verificada: { texto: 'Ubicación verificada', exacta: true },
  importada: { texto: 'Ubicación de la capa importada', exacta: true },
  parroquia: { texto: 'Ubicación aproximada: centro de la parroquia', exacta: false },
  parroquia_urbana: { texto: 'Ubicación aproximada: sector de la parroquia urbana', exacta: false },
  cabecera_cantonal: { texto: 'Ubicación aproximada: cabecera del cantón', exacta: false },
};

export const leerGuardados = () => {
  try {
    return JSON.parse(localStorage.getItem(CLAVE_PUNTOS));
  } catch {
    return null;
  }
};

// Descarga la lista completa. Sin conexión devuelve la última guardada
export async function cargarPuntos() {
  try {
    const datos = await api('/puntos-seguros/puntos');
    const guardar = { puntos: datos.puntos.filter((p) => p.tipo in CAPAS), fuente: datos.fuente, descargado: new Date().toISOString() };
    try {
      localStorage.setItem(CLAVE_PUNTOS, JSON.stringify(guardar));
    } catch {
      // sin espacio en el celular: se usa igual en memoria
    }
    return { ...guardar, enLinea: true };
  } catch (error) {
    const guardados = leerGuardados();
    if (guardados) return { ...guardados, puntos: guardados.puntos.filter((p) => p.tipo in CAPAS), enLinea: false };
    throw error;
  }
}

const rad = (g) => (g * Math.PI) / 180;
export const distanciaKm = (lat1, lon1, lat2, lon2) => {
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2
    + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lon2 - lon1) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(a)));
};
const rumbo = (lat1, lon1, lat2, lon2) => {
  const y = Math.sin(rad(lon2 - lon1)) * Math.cos(rad(lat2));
  const x = Math.cos(rad(lat1)) * Math.sin(rad(lat2)) - Math.sin(rad(lat1)) * Math.cos(rad(lat2)) * Math.cos(rad(lon2 - lon1));
  return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
};
const CARDINALES = ['norte', 'noreste', 'este', 'sureste', 'sur', 'suroeste', 'oeste', 'noroeste'];

const conDistancia = (p, lat, lon) => {
  const km = distanciaKm(lat, lon, p.lat, p.lon);
  return { ...p, distancia: { km, minutos_a_pie: Math.round(((km * 1.35) / 4.5) * 60), hacia: CARDINALES[Math.round(rumbo(lat, lon, p.lat, p.lon) / 45) % 8] } };
};

// Misma regla que el servicio (modulo-3-puntos-seguros/src/cercanos.js), para que funcione sin conexión:
// primero un albergue a menos de radioKm; si no hay, una zona alta o punto de encuentro
export function cercanosLocal(puntos, { lat, lon, evento = '', radioKm = 15, limite = 5 }) {
  const sirve = (p) => p.estado !== 'cerrado' && (!evento || p.tipo !== 'albergue' || p.eventos.includes(evento) || p.eventos.includes('otros'));
  const ordenados = puntos.filter(sirve).map((p) => conDistancia(p, lat, lon)).sort((a, b) => a.distancia.km - b.distancia.km);
  const albergues = ordenados.filter((p) => p.tipo === 'albergue' && p.estado !== 'lleno');
  const zonas = ordenados.filter((p) => ['zona_alta', 'punto_encuentro'].includes(p.tipo));
  let recomendado = null;
  let motivo = '';
  if (albergues[0] && albergues[0].distancia.km <= radioKm) [recomendado, motivo] = [albergues[0], 'albergue'];
  else if (zonas[0]) [recomendado, motivo] = [zonas[0], 'zona_segura'];
  else if (albergues[0]) [recomendado, motivo] = [albergues[0], 'albergue_lejano'];
  return { recomendado, motivo, radioKm, albergues: albergues.slice(0, limite), zonas: zonas.slice(0, limite) };
}

export const MOTIVOS = {
  albergue: 'Es el albergue habilitado más cercano a ti.',
  albergue_lejano: 'El albergue más cercano está lejos. Si el agua sube, busca primero una zona alta cerca de ti.',
};

// Ruta por calles (OSRM a través del servicio). Sin conexión: línea recta con distancia y rumbo
export async function pedirRuta(desde, hasta, modo = 'pie') {
  try {
    return await api(`/puntos-seguros/ruta?desde=${desde.lat},${desde.lon}&hasta=${hasta.lat},${hasta.lon}&modo=${modo}`);
  } catch {
    const p = conDistancia(hasta, desde.lat, desde.lon);
    return {
      tipo: 'linea_recta', motivo: 'sin_conexion', distancia_km: p.distancia.km, minutos: p.distancia.minutos_a_pie,
      hacia: p.distancia.hacia, coordenadas: [[desde.lat, desde.lon], [hasta.lat, hasta.lon]],
      pasos: [`Camina hacia el ${p.distancia.hacia} unos ${p.distancia.km.toFixed(1)} km (línea recta). Sigue caminos seguros y aléjate de ríos y quebradas.`],
    };
  }
}

export const sinTildes = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export const formatoKm = (km) => (km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(km < 10 ? 1 : 0)} km`);
export const formatoMin = (min) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`);
