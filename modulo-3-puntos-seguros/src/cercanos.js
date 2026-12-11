import { direccionCardinal, distanciaKm, rumbo } from './geo.js';

// Velocidades para estimar el tiempo cuando no hay ruta real (sin internet)
const KMH_A_PIE = 4.5;
const FACTOR_CAMINO = 1.35; // los caminos no van en línea recta: se suma un 35 %

export const resumirDistancia = (lat, lon, p) => {
  const km = distanciaKm(lat, lon, p.lat, p.lon);
  const grados = rumbo(lat, lon, p.lat, p.lon);
  return {
    km: Math.round(km * 100) / 100,
    rumbo: Math.round(grados),
    hacia: direccionCardinal(grados),
    minutos_a_pie: Math.round(((km * FACTOR_CAMINO) / KMH_A_PIE) * 60),
  };
};

const sirveParaEvento = (p, evento) => !evento || p.tipo !== 'albergue' || p.eventos.includes(evento) || p.eventos.includes('otros');

const ordenarPorDistancia = (puntos, lat, lon) => puntos
  .map((p) => ({ ...p, distancia: resumirDistancia(lat, lon, p) }))
  .sort((a, b) => a.distancia.km - b.distancia.km);

// Puntos seguros más cercanos a una ubicación.
// Regla: primero un albergue abierto. Si no hay ninguno dentro de radioKm, se recomienda el comité comunitario
// más cercano (ellos conocen las zonas seguras del barrio) y, si tampoco hay, la zona alta o punto de encuentro.
export function buscarCercanos(puntos, { lat, lon, evento, limite = 5, radioKm = 15 }) {
  const disponibles = puntos.filter((p) => p.estado !== 'cerrado' && sirveParaEvento(p, evento));
  const ordenados = ordenarPorDistancia(disponibles, lat, lon);
  const deTipo = (tipos) => ordenados.filter((p) => tipos.includes(p.tipo));

  const albergues = deTipo(['albergue']).filter((p) => p.estado !== 'lleno');
  const comites = deTipo(['comite_comunitario']);
  const encuentro = deTipo(['zona_alta', 'punto_encuentro']);

  let recomendado = null;
  let motivo = '';
  if (albergues[0] && albergues[0].distancia.km <= radioKm) {
    recomendado = albergues[0];
    motivo = 'albergue';
  } else if (comites[0]) {
    recomendado = comites[0];
    motivo = albergues[0] ? 'sin_albergue_cercano' : 'sin_albergues';
  } else if (encuentro[0]) {
    recomendado = encuentro[0];
    motivo = 'zona_segura';
  } else if (albergues[0]) {
    recomendado = albergues[0];
    motivo = 'albergue_lejano';
  }

  return {
    recomendado,
    motivo,
    radio_km: radioKm,
    albergues: albergues.slice(0, limite),
    comites: comites.slice(0, limite),
    zonas_seguras: encuentro.slice(0, limite),
  };
}
