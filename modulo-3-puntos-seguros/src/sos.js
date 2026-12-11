import { enEcuador } from './geo.js';
import { sha256, textoLimpio } from './seguridad.js';

// Botón de pánico (SOS) y su paso por la red mesh.
//
// Una alerta es un "paquete" pequeño que el celular arma una sola vez. Si hay internet, lo envía directo.
// Si no, la APK lo pasa a los celulares cercanos (Bluetooth / Wi-Fi Direct) y cada uno lo retransmite,
// hasta que alguno con internet lo entrega aquí en /sos/relevo. Precauciones con el paquete:
//   - id único (UUID): llega varias veces por distintos caminos y se guarda una sola vez
//   - ttl: máximo de saltos; un celular no retransmite si saltos >= ttl (evita que circule para siempre)
//   - vence: se descarta si se creó hace más de VIGENCIA_HORAS (una alerta vieja ya no sirve)
//   - huella: SHA-256 de los datos originales; si un celular del camino los cambia, no coincide y se rechaza
//   - sin datos personales: solo ubicación, número de personas y un mensaje corto opcional

export const TTL_MAXIMO = 8;
const VIGENCIA_HORAS = 6;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ID_RELEVO = /^[a-z0-9-]{4,40}$/i;

// Texto exacto sobre el que se calcula la huella. El frontend usa la misma función (ver sos.js del frontend)
export const textoHuella = (p) => [p.id, Number(p.lat).toFixed(5), Number(p.lon).toFixed(5), p.personas, p.creado, p.mensaje ?? ''].join('|');
export const calcularHuella = (p) => sha256(textoHuella(p));

export function validarPaquete(entrada, { via = 'directo' } = {}) {
  if (!entrada || typeof entrada !== 'object') return { error: 'Paquete vacío' };
  const id = String(entrada.id ?? '');
  if (!UUID.test(id)) return { error: 'id debe ser un UUID' };
  const lat = Number(entrada.lat);
  const lon = Number(entrada.lon);
  if (!enEcuador(lat, lon)) return { error: 'La ubicación no está dentro de Ecuador' };
  const personas = Number.isInteger(entrada.personas) ? entrada.personas : 1;
  if (personas < 1 || personas > 500) return { error: 'personas debe estar entre 1 y 500' };

  const creado = new Date(entrada.creado);
  const ahora = Date.now();
  if (Number.isNaN(creado.getTime())) return { error: 'creado debe ser una fecha ISO' };
  if (creado.getTime() > ahora + 5 * 60 * 1000) return { error: 'La fecha de la alerta está en el futuro' };
  if (ahora - creado.getTime() > VIGENCIA_HORAS * 3600 * 1000) return { error: 'La alerta venció', vencida: true };

  const ttl = Number.isInteger(entrada.ttl) ? Math.min(entrada.ttl, TTL_MAXIMO) : TTL_MAXIMO;
  const saltos = Number.isInteger(entrada.saltos) ? entrada.saltos : 0;
  if (saltos < 0 || saltos > ttl) return { error: 'El paquete superó el máximo de saltos' };
  const relevos = Array.isArray(entrada.relevos) ? entrada.relevos.filter((r) => ID_RELEVO.test(String(r))).slice(0, TTL_MAXIMO) : [];

  // El mensaje se compara tal como lo armó el celular (la huella usa el texto original)
  const mensajeOriginal = typeof entrada.mensaje === 'string' ? entrada.mensaje.slice(0, 140) : '';
  const paquete = { id: id.toLowerCase(), lat, lon, personas, creado: creado.toISOString(), mensaje: mensajeOriginal };
  if (entrada.huella !== undefined || via === 'mesh') {
    const esperada = calcularHuella({ ...paquete, id, creado: entrada.creado });
    if (String(entrada.huella ?? '') !== esperada) return { error: 'La huella no coincide: el paquete fue alterado en el camino' };
  }

  const precision = Number(entrada.precision_m);
  return {
    paquete: {
      ...paquete,
      mensaje: textoLimpio(mensajeOriginal, 140),
      precision_m: Number.isFinite(precision) && precision >= 0 ? Math.min(Math.round(precision), 100000) : null,
      saltos,
      relevos,
      via: saltos > 0 || via === 'mesh' ? 'mesh' : 'directo',
    },
  };
}
