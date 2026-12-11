import type { RequestHandler } from 'express';
import { timingSafeEqual } from 'node:crypto';
import { env } from '../config/env';
import { HttpError } from '../lib/httpError';
import { verificarJwt } from '../lib/jwt';

export type Usuario = { id: string; nombre?: string; rol: string };

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      usuario?: Usuario;
    }
  }
}

/**
 * Valida el token que emite el servicio-auth del equipo.
 * El frontend lo envía como `Authorization: Bearer <token>` (JWT HS256 firmado con JWT_SECRET).
 */
export const requireAuth: RequestHandler = (req, _res, next) => {
  const [tipo, token] = String(req.headers.authorization ?? '').split(' ');
  if (tipo !== 'Bearer' || !token) return next(new HttpError(401, 'Falta el token de autenticación'));

  const datos = verificarJwt(token, env.JWT_SECRET);
  if (!datos?.sub) return next(new HttpError(401, 'Tu sesión no es válida o ya venció'));

  req.usuario = { id: String(datos.sub), nombre: datos.nombre, rol: String(datos.rol ?? 'CIUDADANO').toUpperCase() };
  next();
};

/** Solo los roles listados en ADMIN_ROLES pueden modificar el catálogo. */
export const requireAdmin: RequestHandler = (req, _res, next) => {
  if (!req.usuario) return next(new HttpError(401, 'No autenticado'));
  if (!env.adminRoles.includes(req.usuario.rol)) return next(new HttpError(403, 'No tiene permisos de administrador'));
  next();
};

/** Autenticación servicio-a-servicio (Módulo 1 → Módulo 2) con una clave compartida. */
export const requireServiceKey: RequestHandler = (req, _res, next) => {
  if (!env.SERVICE_API_KEY) return next(new HttpError(503, 'La integración con alertas no está configurada'));
  const recibida = Buffer.from(req.header('x-service-key') ?? '');
  const esperada = Buffer.from(env.SERVICE_API_KEY);
  if (recibida.length !== esperada.length || !timingSafeEqual(recibida, esperada)) {
    return next(new HttpError(401, 'Clave de servicio inválida'));
  }
  next();
};
