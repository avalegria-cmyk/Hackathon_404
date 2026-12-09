/**
 * JWT HS256 compatible con el servicio-auth del equipo (mismo JWT_SECRET).
 * Se implementa con node:crypto para no agregar dependencias.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

export type DatosToken = { sub?: string; nombre?: string; rol?: string; iat?: number; exp?: number; [k: string]: unknown };

const aBase64 = (objeto: unknown) => Buffer.from(JSON.stringify(objeto)).toString('base64url');
const deBase64 = (texto: string) => JSON.parse(Buffer.from(texto, 'base64url').toString('utf8'));
const firmar = (contenido: string, secreto: string) => createHmac('sha256', secreto).update(contenido).digest();

/** Devuelve los datos del token si la firma es válida y no venció; si no, null. */
export function verificarJwt(token: string, secreto: string): DatosToken | null {
  const partes = token.split('.');
  if (partes.length !== 3) return null;
  const [cabecera, cuerpo, firma] = partes;
  const esperada = firmar(`${cabecera}.${cuerpo}`, secreto);
  const recibida = Buffer.from(firma, 'base64url');
  if (recibida.length !== esperada.length || !timingSafeEqual(recibida, esperada)) return null;
  try {
    if (deBase64(cabecera).alg !== 'HS256') return null;
    const datos = deBase64(cuerpo) as DatosToken;
    if (typeof datos.exp !== 'number' || datos.exp <= Math.floor(Date.now() / 1000)) return null;
    return datos;
  } catch {
    return null;
  }
}

/** Firma un token igual que el servicio-auth. Útil para pruebas. */
export function firmarJwt(datos: DatosToken, secreto: string, segundos = 1800): string {
  const ahora = Math.floor(Date.now() / 1000);
  const contenido = `${aBase64({ alg: 'HS256', typ: 'JWT' })}.${aBase64({ ...datos, iat: ahora, exp: ahora + segundos })}`;
  return `${contenido}.${firmar(contenido, secreto).toString('base64url')}`;
}
