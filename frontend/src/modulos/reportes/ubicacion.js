import PARROQUIAS from './parroquias.json';

// Catálogo de parroquias con su punto de referencia (sale de modulo-4-reportes-ciudadanos/modelo-2/parroquias.csv).
// Va dentro de la app para que el reporte funcione sin conexión
export { PARROQUIAS };

const LIMITE_KM = 35; // más lejos que esto, la parroquia más cercana no es confiable

const distanciaKm = (lat1, lon1, lat2, lon2) => {
  const rad = (g) => (g * Math.PI) / 180;
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2
    + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lon2 - lon1) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(a));
};

// Parroquia aproximada: la de punto de referencia más cercano. El servicio la confirma con los límites oficiales
export const parroquiaCercana = (lat, lon) => {
  let mejor = null;
  for (const p of PARROQUIAS) {
    const km = distanciaKm(lat, lon, p.lat, p.lon);
    if (!mejor || km < mejor.km) mejor = { ...p, km };
  }
  return mejor && mejor.km <= LIMITE_KM ? mejor : null;
};

export const buscarParroquia = (cod) => PARROQUIAS.find((p) => p.cod === cod) ?? null;

export const PROVINCIAS = [...new Set(PARROQUIAS.map((p) => p.provincia))];
export const cantonesDe = (provincia) => [...new Set(PARROQUIAS.filter((p) => p.provincia === provincia).map((p) => p.canton))];
export const parroquiasDe = (provincia, canton) => PARROQUIAS.filter((p) => p.provincia === provincia && p.canton === canton);

// Pide la ubicación del celular (GPS). En la APK la pide Capacitor con el mismo API del navegador
export const leerGps = () => new Promise((resolver, rechazar) => {
  if (!('geolocation' in navigator)) {
    rechazar(new Error('Este dispositivo no permite leer la ubicación'));
    return;
  }
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => resolver({ lat: coords.latitude, lon: coords.longitude, precision: Math.round(coords.accuracy) }),
    (error) => rechazar(new Error(error.code === error.PERMISSION_DENIED
      ? 'No diste permiso para usar tu ubicación. Elige la parroquia abajo.'
      : 'No se pudo obtener tu ubicación. Elige la parroquia abajo.')),
    // Sin internet el celular usa solo los satélites y la primera lectura puede tardar: se le dan 30 s
    { enableHighAccuracy: true, timeout: 30000, maximumAge: 60000 },
  );
});
