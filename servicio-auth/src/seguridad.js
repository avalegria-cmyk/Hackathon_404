import { createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt);
const LARGO_HASH = 64;

// La contraseña se guarda como "sal.hash" (scrypt), nunca en texto plano
export async function cifrarContrasena(contrasena) {
  const sal = randomBytes(16);
  const hash = await scryptAsync(contrasena, sal, LARGO_HASH);
  return `${sal.toString('base64url')}.${hash.toString('base64url')}`;
}

export async function compararContrasena(contrasena, guardada) {
  const [sal, hash] = String(guardada).split('.');
  if (!sal || !hash) return false;
  const esperado = Buffer.from(hash, 'base64url');
  const calculado = await scryptAsync(contrasena, Buffer.from(sal, 'base64url'), esperado.length);
  return esperado.length === calculado.length && timingSafeEqual(esperado, calculado);
}

const aBase64 = (objeto) => Buffer.from(JSON.stringify(objeto)).toString('base64url');
const deBase64 = (texto) => JSON.parse(Buffer.from(texto, 'base64url').toString('utf8'));
const firmar = (contenido, secreto) => createHmac('sha256', secreto).update(contenido).digest();

// JWT estándar con HS256: cualquier librería JWT lo valida con el mismo secreto
export function firmarToken(datos, secreto, segundos = 1800) {
  const ahora = Math.floor(Date.now() / 1000);
  const contenido = `${aBase64({ alg: 'HS256', typ: 'JWT' })}.${aBase64({ ...datos, iat: ahora, exp: ahora + segundos })}`;
  return `${contenido}.${firmar(contenido, secreto).toString('base64url')}`;
}

// Devuelve los datos del token si la firma es válida y no venció; si no, null
export function verificarToken(token, secreto) {
  const partes = typeof token === 'string' ? token.split('.') : [];
  if (partes.length !== 3) return null;
  const [cabecera, cuerpo, firma] = partes;
  const esperada = firmar(`${cabecera}.${cuerpo}`, secreto);
  const recibida = Buffer.from(firma, 'base64url');
  if (recibida.length !== esperada.length || !timingSafeEqual(recibida, esperada)) return null;
  try {
    if (deBase64(cabecera).alg !== 'HS256') return null;
    const datos = deBase64(cuerpo);
    if (typeof datos.exp !== 'number' || datos.exp <= Math.floor(Date.now() / 1000)) return null;
    return datos;
  } catch {
    return null;
  }
}
