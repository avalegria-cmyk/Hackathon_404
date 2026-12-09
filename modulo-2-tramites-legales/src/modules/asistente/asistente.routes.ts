import { Router } from 'express';
import { z } from 'zod';
import { arrayOverlaps } from 'drizzle-orm';
import { tramites } from '../../db/schema';
import { buscarTramites } from '../../db/queries';
import { asyncHandler } from '../../middlewares/errorHandler';
import { CLAVES_PERDIDA } from '../../data/perdidas';
import { ordenarPorDistancia } from '../instituciones/instituciones.service';
import { construirPlan, consejosGenerales } from './planner';

export const asistenteRouter = Router();

const PlanBody = z
  .object({
    perdidas: z.array(z.enum(CLAVES_PERDIDA)).min(1, 'Seleccione al menos una pérdida'),
    lat: z.number().min(-90).max(90).optional(),
    lng: z.number().min(-180).max(180).optional(),
  })
  .refine((b) => (b.lat == null) === (b.lng == null), { message: 'Envíe lat y lng juntos' });

/**
 * POST /asistente/plan
 * Body: { perdidas: ["cedula","vivienda_destruida"], lat?, lng? }
 * Devuelve el plan paso a paso y, si hay ubicación, la oficina más cercana para cada trámite.
 */
asistenteRouter.post(
  '/plan',
  asyncHandler(async (req, res) => {
    const { perdidas, lat, lng } = PlanBody.parse(req.body);
    const catalogo = await buscarTramites(arrayOverlaps(tramites.perdidas, perdidas));

    const pasos = construirPlan(perdidas, catalogo).map((paso) => {
      const fisicas = paso.tramite.instituciones.filter((i) => !i.enLinea);
      const canalesEnLinea = paso.tramite.instituciones.filter((i) => i.enLinea);
      const masCercana = lat != null && lng != null ? (ordenarPorDistancia(fisicas, lat, lng)[0] ?? null) : null;
      return { ...paso, masCercana, canalesEnLinea };
    });

    res.json({
      generadoEn: new Date().toISOString(),
      perdidas,
      ubicacion: lat != null ? { lat, lng } : null,
      totalPasos: pasos.length,
      pasos,
      consejos: consejosGenerales(perdidas),
    });
  }),
);
