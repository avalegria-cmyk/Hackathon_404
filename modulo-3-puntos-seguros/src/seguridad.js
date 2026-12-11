import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

// Verifica el JWT HS256 que firma servicio-auth con el mismo JWT_SECRET.
// Devuelve los datos del token si la firma es válida y no venció; si no, null
export function verificarToken(token, secreto) {
  const partes = typeof token === 'string' ? token.split('.') : [];
  if (partes.length !== 3) return null;
  const [cabecera, cuerpo, firma] = partes;
  const esperada = createHmac('sha256', secreto).update(`${cabecera}.${cuerpo}`).digest();
  const recibida = Buffer.from(firma, 'base64url');
  if (recibida.length !== esperada.length || !timingSafeEqual(recibida, esperada)) return null;
  try {
    const leer = (t) => JSON.parse(Buffer.from(t, 'base64url').toString('utf8'));
    if (leer(cabecera).alg !== 'HS256') return null;
    const datos = leer(cuerpo);
    if (typeof datos.exp !== 'number' || datos.exp <= Math.floor(Date.now() / 1000)) return null;
    return datos;
  } catch {
    return null;
  }
}

export const usuarioDe = (solicitud, secreto) => {
  const [tipo, token] = String(solicitud.headers.authorization ?? '').split(' ');
  return tipo === 'Bearer' ? verificarToken(token, secreto) : null;
};

export const esOperador = (usuario) => ['OPERADOR', 'ADMIN'].includes(usuario?.rol);

// Límite de solicitudes por IP en una ventana de tiempo (en memoria; basta para un solo contenedor)
export function crearLimitador({ maximo, ventanaMs }) {
  const registros = new Map();
  return (clave) => {
    const ahora = Date.now();
    const lista = (registros.get(clave) ?? []).filter((t) => ahora - t < ventanaMs);
    if (lista.length >= maximo) {
      registros.set(clave, lista);
      return false;
    }
    lista.push(ahora);
    registros.set(clave, lista);
    if (registros.size > 10000) registros.clear(); // no crece sin límite
    return true;
  };
}

// Texto del usuario: sin caracteres de control y con largo máximo
export const textoLimpio = (valor, maximo = 200) => (typeof valor === 'string'
  ? valor.replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maximo)
  : '');

export const sha256 = (texto) => createHash('sha256').update(texto).digest('hex');
