import { useCallback, useState } from 'react';
import { SANTO_DOMINGO } from './utilidades.js';

const CLAVE = 'tramites:ultima-ubicacion';

function leerGuardada() {
  try {
    const guardada = JSON.parse(localStorage.getItem(CLAVE));
    const valida = (v, max) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= max;
    if (guardada && valida(guardada.lat, 90) && valida(guardada.lng, 180)) {
      return { lat: guardada.lat, lng: guardada.lng, fuente: 'guardada' };
    }
  } catch {
    // Valor dañado: se ignora
  }
  return null;
}

// Pide la ubicación del navegador. Si falla, usa la última guardada o el centro de Santo Domingo
export function useUbicacion(inicial = null) {
  const [ubicacion, setUbicacion] = useState(() => inicial ?? leerGuardada());
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');

  const pedir = useCallback(() => {
    const respaldo = (mensaje) => {
      const guardada = leerGuardada();
      setUbicacion(guardada ?? { ...SANTO_DOMINGO, fuente: 'predeterminada' });
      setError(guardada ? 'No se pudo obtener una ubicación nueva; usamos la última guardada.' : mensaje);
      setCargando(false);
    };
    if (!('geolocation' in navigator)) return respaldo('Su navegador no permite obtener la ubicación.');

    setCargando(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setUbicacion({ lat: coords.latitude, lng: coords.longitude, fuente: 'gps' });
        setError('');
        setCargando(false);
        try {
          localStorage.setItem(CLAVE, JSON.stringify({ lat: coords.latitude, lng: coords.longitude }));
        } catch {
          // Sin permiso para guardar: no pasa nada
        }
      },
      () => respaldo('No se pudo obtener su ubicación; usamos el centro de Santo Domingo.'),
      { enableHighAccuracy: true, timeout: 8000 },
    );
  }, []);

  return { ubicacion, cargando, error, pedir };
}

export const textoUbicacion = (fuente) =>
  fuente === 'gps'
    ? 'Ubicación del GPS lista'
    : fuente === 'guardada'
      ? 'Usando la última ubicación guardada (puede no ser actual)'
      : 'Usando el centro de Santo Domingo';
