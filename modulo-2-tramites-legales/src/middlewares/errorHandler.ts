import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import { HttpError } from '../lib/httpError';
import { logger } from '../lib/logger';

export const notFoundHandler: RequestHandler = (req, res) => {
  res.status(404).json({ error: `Ruta no encontrada: ${req.method} ${req.originalUrl}` });
};

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof ZodError) {
    return res.status(400).json({ error: 'Datos inválidos', detalles: err.flatten().fieldErrors });
  }
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message, detalles: err.details });
  }
  // Errores de PostgreSQL (driver pg)
  const pgCode = (err?.cause?.code ?? err?.code) as string | undefined;
  if (pgCode === '23505') return res.status(409).json({ error: 'Ya existe un registro con ese slug' });
  if (pgCode === '23503') return res.status(409).json({ error: 'El registro está relacionado con otros datos' });
  logger.error({ err }, 'Error no controlado');
  return res.status(500).json({ error: 'Error interno del servidor' });
};

/** Envuelve handlers async para que los errores lleguen al errorHandler. */
export const asyncHandler =
  (fn: (...args: Parameters<RequestHandler>) => Promise<unknown>): RequestHandler =>
  (req, res, next) => {
    fn(req, res, next).catch(next);
  };
