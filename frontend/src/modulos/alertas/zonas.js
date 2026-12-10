import { buscarParroquia, parroquiaCercana } from '../reportes/ubicacion.js';

// Colores y nombres de los niveles de riesgo
export const NIVEL = {
  alto: { nombre: 'Riesgo alto', color: '#d64545' },
  medio: { nombre: 'Riesgo medio', color: '#e0a030' },
  bajo: { nombre: 'Riesgo bajo', color: '#4f93b5' },
};
// Nombre de una cuenca a partir de sus parroquias: "Esmeraldas, Tachina y 3 más (Esmeraldas)".
// Si no tiene ninguna dentro, se nombra por la parroquia más cercana a su centro
export const nombreZona = (codigos = [], centro = null) => {
  const lugares = codigos.map(buscarParroquia).filter(Boolean);
  if (!lugares.length) {
    const cerca = centro && parroquiaCercana(centro.lat, centro.lon);
    return cerca ? `Cerca de ${cerca.parroquia} (${cerca.provincia})` : 'Zona de frontera';
  }
  const nombres = lugares.slice(0, 2).map((p) => p.parroquia);
  const resto = lugares.length - nombres.length;
  return `${nombres.join(', ')}${resto > 0 ? ` y ${resto} más` : ''} (${lugares[0].provincia})`;
};

