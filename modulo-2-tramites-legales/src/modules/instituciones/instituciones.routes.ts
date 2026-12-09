import { Router } from 'express';
import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { db } from '../../db/client';
import { instituciones } from '../../db/schema';
import { notFound } from '../../lib/httpError';
import { asyncHandler } from '../../middlewares/errorHandler';
import { institucionesCercanas } from './instituciones.service';

export const institucionesRouter = Router();

const conTramites = {
  tramites: { with: { tramite: { columns: { slug: true, nombre: true, categoria: true } } } },
} as const;

type FilaInst = { tramites: { tramite: { slug: string; nombre: string; categoria: string } }[] };
const aplanar = <T extends FilaInst>({ tramites, ...i }: T) => ({ ...i, tramites: tramites.map((t) => t.tramite) });

/** GET /instituciones?tramite=slug */
institucionesRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const { tramite } = z.object({ tramite: z.string().optional() }).parse(req.query);
    const lista = (
      await db.query.instituciones.findMany({ with: conTramites, orderBy: (i, { asc }) => [asc(i.nombre)] })
    ).map(aplanar);
    res.json(tramite ? lista.filter((i) => i.tramites.some((t) => t.slug === tramite)) : lista);
  }),
);

const CercanasQuery = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  tramite: z.string().optional(),
  limite: z.coerce.number().int().min(1).max(20).default(5),
});

/** GET /instituciones/cercanas?lat=&lng=&tramite=&limite= */
institucionesRouter.get(
  '/cercanas',
  asyncHandler(async (req, res) => {
    const q = CercanasQuery.parse(req.query);
    res.json(await institucionesCercanas({ lat: q.lat, lng: q.lng, tramiteSlug: q.tramite, limite: q.limite }));
  }),
);

/** GET /instituciones/:slug */
institucionesRouter.get(
  '/:slug',
  asyncHandler(async (req, res) => {
    const inst = await db.query.instituciones.findFirst({
      where: eq(instituciones.slug, String(req.params.slug)),
      with: conTramites,
    });
    if (!inst) throw notFound('Institución');
    res.json(aplanar(inst));
  }),
);
