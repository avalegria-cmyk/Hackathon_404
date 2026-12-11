import { resumirDistancia } from './cercanos.js';

// Ruta por calles con OSRM (servidor público o uno propio con OSRM_URL).
// Sin internet o si OSRM no responde, se devuelve la línea recta con distancia, rumbo y tiempo estimado
const PERFILES = { pie: 'foot', auto: 'driving' };
const cache = new Map();

export function crearRutas({ osrmUrl, tiempoMs = 6000, fetchFn = fetch }) {
  const lineaRecta = (desde, hasta, motivo) => {
    const d = resumirDistancia(desde.lat, desde.lon, hasta);
    return {
      tipo: 'linea_recta',
      motivo,
      distancia_km: d.km,
      minutos: d.minutos_a_pie,
      rumbo: d.rumbo,
      hacia: d.hacia,
      coordenadas: [[desde.lat, desde.lon], [hasta.lat, hasta.lon]],
      pasos: [`Camina hacia el ${d.hacia} unos ${d.km.toFixed(1)} km (línea recta). Sigue caminos seguros y aléjate de ríos y quebradas.`],
    };
  };

  return async function calcular(desde, hasta, modo = 'pie') {
    const perfil = PERFILES[modo] ?? 'foot';
    if (!osrmUrl) return lineaRecta(desde, hasta, 'sin_servidor_rutas');
    const clave = [desde.lat, desde.lon, hasta.lat, hasta.lon].map((n) => n.toFixed(4)).join(',') + perfil;
    if (cache.has(clave)) return cache.get(clave);

    const url = `${osrmUrl.replace(/\/$/, '')}/route/v1/${perfil}/${desde.lon},${desde.lat};${hasta.lon},${hasta.lat}`
      + '?overview=full&geometries=geojson&steps=true';
    try {
      const respuesta = await fetchFn(url, { signal: AbortSignal.timeout(tiempoMs), headers: { 'User-Agent': 'Hackathon404-PuntosSeguros/1.0' } });
      if (!respuesta.ok) return lineaRecta(desde, hasta, 'servidor_rutas_no_disponible');
      const datos = await respuesta.json();
      const ruta = datos?.routes?.[0];
      if (!ruta) return lineaRecta(desde, hasta, 'sin_camino');
      const resultado = {
        tipo: 'calles',
        motivo: 'osrm',
        distancia_km: Math.round(ruta.distance / 10) / 100,
        // El perfil a pie del servidor público a veces usa velocidad de auto: se calcula a 4,5 km/h
        minutos: perfil === 'foot' ? Math.round((ruta.distance / 1000 / 4.5) * 60) : Math.round(ruta.duration / 60),
        coordenadas: ruta.geometry.coordinates.map(([lon, lat]) => [lat, lon]),
        pasos: (ruta.legs?.[0]?.steps ?? []).map(describirPaso).filter(Boolean).slice(0, 40),
      };
      if (cache.size > 500) cache.clear();
      cache.set(clave, resultado);
      return resultado;
    } catch {
      return lineaRecta(desde, hasta, 'sin_conexion');
    }
  };
}

const GIROS = { left: 'a la izquierda', right: 'a la derecha', 'slight left': 'levemente a la izquierda',
  'slight right': 'levemente a la derecha', 'sharp left': 'cerrado a la izquierda', 'sharp right': 'cerrado a la derecha',
  straight: 'recto', uturn: 'en U' };

function describirPaso(paso) {
  const calle = paso.name ? ` por ${paso.name}` : '';
  const metros = paso.distance >= 1000 ? `${(paso.distance / 1000).toFixed(1)} km` : `${Math.round(paso.distance)} m`;
  const giro = GIROS[paso.maneuver?.modifier] ?? '';
  switch (paso.maneuver?.type) {
    case 'depart': return `Sal${calle} y avanza ${metros}`;
    case 'arrive': return 'Llegaste al punto seguro';
    case 'roundabout': case 'rotary': return `En el redondel toma la salida ${paso.maneuver.exit ?? ''}${calle}`.trim();
    default: return `Gira ${giro}${calle} y sigue ${metros}`.replace('Gira recto', 'Sigue recto');
  }
}
