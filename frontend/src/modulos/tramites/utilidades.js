// Centro de Santo Domingo de los Tsáchilas (Municipio), usado si el GPS no está disponible
export const SANTO_DOMINGO = { lat: -0.2531, lng: -79.1735 };

export const CATEGORIAS = {
  REGISTRO: 'Registro',
  DOCUMENTOS: 'Documentos',
  VIVIENDA: 'Vivienda',
  PROPIEDAD: 'Propiedad',
  AYUDA_ECONOMICA: 'Ayuda económica',
  AGRO: 'Agro',
  SEGUROS: 'Seguros',
};

export const TIPOS_INSTITUCION = ['nacional', 'municipal', 'financiera', 'judicial'];

export const PERDIDAS = [
  'cedula',
  'licencia',
  'vivienda_destruida',
  'vivienda_danada',
  'escrituras',
  'enseres',
  'cultivos',
  'bienes_asegurados',
];

// Distancia en km (Haversine). Misma fórmula que el backend
export function distanciaKm(lat1, lng1, lat2, lng2) {
  const rad = (g) => (g * Math.PI) / 180;
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(a));
}

// Ruta en Google Maps como respaldo si el servidor de rutas no responde
export const enlaceGoogleMaps = (lat, lng, origen) =>
  `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}${origen ? `&origin=${origen.lat},${origen.lng}` : ''}`;
