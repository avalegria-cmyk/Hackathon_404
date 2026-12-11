// Cálculos geográficos simples (sin librerías)

// Rectángulo que cubre Ecuador continental y Galápagos, con un margen
export const ECUADOR = { latMin: -5.2, latMax: 1.8, lonMin: -92.2, lonMax: -75.0 };

export const enEcuador = (lat, lon) => Number.isFinite(lat) && Number.isFinite(lon)
  && lat >= ECUADOR.latMin && lat <= ECUADOR.latMax && lon >= ECUADOR.lonMin && lon <= ECUADOR.lonMax;

const rad = (g) => (g * Math.PI) / 180;

// Distancia en línea recta entre dos puntos (fórmula del haversine), en km
export function distanciaKm(lat1, lon1, lat2, lon2) {
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2
    + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lon2 - lon1) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(a)));
}

// Rumbo inicial de 1 a 2, en grados (0 = norte)
export function rumbo(lat1, lon1, lat2, lon2) {
  const y = Math.sin(rad(lon2 - lon1)) * Math.cos(rad(lat2));
  const x = Math.cos(rad(lat1)) * Math.sin(rad(lat2)) - Math.sin(rad(lat1)) * Math.cos(rad(lat2)) * Math.cos(rad(lon2 - lon1));
  return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
}

const PUNTOS_CARDINALES = ['norte', 'noreste', 'este', 'sureste', 'sur', 'suroeste', 'oeste', 'noroeste'];
export const direccionCardinal = (grados) => PUNTOS_CARDINALES[Math.round(grados / 45) % 8];

// Lee "lat,lon" de un parámetro de la URL
export function leerCoordenada(texto) {
  const partes = String(texto ?? '').split(',').map(Number);
  if (partes.length !== 2) return null;
  const [lat, lon] = partes;
  return enEcuador(lat, lon) ? { lat, lon } : null;
}
