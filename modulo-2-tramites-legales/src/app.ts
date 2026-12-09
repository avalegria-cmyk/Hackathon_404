import express, { Router } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import pinoHttp from 'pino-http';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env';
import { logger } from './lib/logger';
import { pool } from './db/client';
import { errorHandler, notFoundHandler } from './middlewares/errorHandler';
import { capacitacionRouter } from './modules/capacitacion/capacitacion.routes';
import { tramitesRouter } from './modules/tramites/tramites.routes';
import { institucionesRouter } from './modules/instituciones/instituciones.routes';
import { asistenteRouter } from './modules/asistente/asistente.routes';
import { alertasRouter, integracionesRouter } from './modules/alertas/alertas.routes';
import { adminRouter } from './modules/admin/admin.routes';
import { openapi } from './docs/openapi';

export const BASE_PATH = '/api/tramites';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1); // detrás del Nginx del frontend

  app.use(pinoHttp({ logger, autoLogging: env.NODE_ENV !== 'test' }));
  app.use(cors({ origin: env.corsOrigins, credentials: false }));
  app.use(express.json({ limit: '100kb' }));
  app.use(rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: 'draft-7', legacyHeaders: false }));

  const api = Router();

  // Comprobación de vida que usa el equipo (Docker Compose / Nginx). /health queda como alias.
  const salud: express.RequestHandler = async (_req, res) => {
    let db = 'ok';
    try {
      await pool.query('SELECT 1');
    } catch {
      db = 'caida';
    }
    res.status(db === 'ok' ? 200 : 503).json({ servicio: 'tramites-service', modulo: 2, estado: db === 'ok' ? 'ok' : 'degradado', db, hora: new Date().toISOString() });
  };
  api.get('/salud', salud);
  api.get('/health', salud);

  // Swagger UI necesita relajar la CSP solo en /docs
  api.use('/docs', helmet({ contentSecurityPolicy: false }), swaggerUi.serve, swaggerUi.setup(openapi, { customSiteTitle: 'Módulo 2 – API de trámites' }));
  api.get('/openapi.json', (_req, res) => res.json(openapi));

  api.use(helmet());
  api.use('/capacitacion', capacitacionRouter);
  api.use('/', tramitesRouter);
  api.use('/instituciones', institucionesRouter);
  api.use('/asistente', asistenteRouter);
  api.use('/alertas', alertasRouter);
  api.use('/integraciones', integracionesRouter);
  api.use('/admin', adminRouter);

  app.use(BASE_PATH, api);
  app.get('/', (_req, res) => res.redirect(`${BASE_PATH}/docs`));
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
