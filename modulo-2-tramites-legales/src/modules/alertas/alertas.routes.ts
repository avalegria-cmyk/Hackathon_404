import { Router } from 'express';
import { z } from 'zod';
import { and, desc, eq, gt, isNull, or } from 'drizzle-orm';
import { db } from '../../db/client';
import { NIVELES_ALERTA, type NivelAlerta, alertasRecibidas } from '../../db/schema';
import { notFound } from '../../lib/httpError';
import { logger } from '../../lib/logger';
import { asyncHandler } from '../../middlewares/errorHandler';
import { requireServiceKey } from '../../middlewares/auth';

/**
 * Integración con el Módulo 1 (Alerta temprana).
 * El Módulo 1 hace POST al webhook cuando detecta riesgo; este módulo guarda la alerta
 * y el frontend cambia automáticamente a la guía "DURANTE" mientras esté activa.
 */
export const alertasRouter = Router();
export const integracionesRouter = Router();

const PESO: Record<NivelAlerta, number> = { VERDE: 0, AMARILLA: 1, NARANJA: 2, ROJA: 3 };

const AlertaBody = z.object({
  nivel: z.enum(NIVELES_ALERTA),
  zona: z.string().min(2),
  mensaje: z.string().min(5),
  lat: z.number().optional(),
  lng: z.number().optional(),
  vigenciaHoras: z.number().positive().max(72).default(6),
});

/** POST /integraciones/alertas (header x-service-key) */
integracionesRouter.post(
  '/alertas',
  requireServiceKey,
  asyncHandler(async (req, res) => {
    const { vigenciaHoras, ...datos } = AlertaBody.parse(req.body);
    const [alerta] = await db
      .insert(alertasRecibidas)
      .values({ ...datos, expiraEn: new Date(Date.now() + vigenciaHoras * 3_600_000) })
      .returning();
    logger.info({ alertaId: alerta.id, nivel: alerta.nivel, zona: alerta.zona }, 'Alerta recibida del Módulo 1');
    res.status(201).json(alerta);
  }),
);

/** PATCH /integraciones/alertas/:id/cerrar — el Módulo 1 cierra la alerta cuando pasa el riesgo. */
integracionesRouter.patch(
  '/alertas/:id/cerrar',
  requireServiceKey,
  asyncHandler(async (req, res) => {
    const id = z.coerce.number().int().parse(req.params.id);
    const [alerta] = await db.update(alertasRecibidas).set({ activa: false }).where(eq(alertasRecibidas.id, id)).returning();
    if (!alerta) throw notFound('Alerta');
    res.json(alerta);
  }),
);

/** GET /alertas/activa — la alerta vigente de mayor nivel (o null) y la fase sugerida para la guía. */
alertasRouter.get(
  '/activa',
  asyncHandler(async (_req, res) => {
    const activas = await db
      .select()
      .from(alertasRecibidas)
      .where(and(eq(alertasRecibidas.activa, true), or(isNull(alertasRecibidas.expiraEn), gt(alertasRecibidas.expiraEn, new Date()))))
      .orderBy(desc(alertasRecibidas.recibidaEn));
    const principal = activas.sort((a, b) => PESO[b.nivel] - PESO[a.nivel])[0] ?? null;
    res.json({ alerta: principal, faseSugerida: principal && PESO[principal.nivel] >= PESO.NARANJA ? 'DURANTE' : 'ANTES' });
  }),
);
