import { Router } from 'express';
import { z } from 'zod';
import { and, arrayContains, eq, ilike, or } from 'drizzle-orm';
import { CATEGORIAS, tramites } from '../../db/schema';
import { buscarTramites, tramitePorSlug } from '../../db/queries';
import { notFound } from '../../lib/httpError';
import { asyncHandler } from '../../middlewares/errorHandler';
import { PERDIDAS } from '../../data/perdidas';

export const tramitesRouter = Router();

const ListQuery = z.object({
  categoria: z.enum(CATEGORIAS).optional(),
  perdida: z.string().optional(),
  q: z.string().trim().min(2).optional(),
});

/** GET /catalogo?categoria=&perdida=&q= */
tramitesRouter.get(
  '/catalogo',
  asyncHandler(async (req, res) => {
    const { categoria, perdida, q } = ListQuery.parse(req.query);
    const where = and(
      categoria ? eq(tramites.categoria, categoria) : undefined,
      perdida ? arrayContains(tramites.perdidas, [perdida]) : undefined,
      q ? or(ilike(tramites.nombre, `%${q}%`), ilike(tramites.descripcion, `%${q}%`)) : undefined,
    );
    res.json(await buscarTramites(where));
  }),
);

/** GET /catalogo/:slug */
tramitesRouter.get(
  '/catalogo/:slug',
  asyncHandler(async (req, res) => {
    const tramite = await tramitePorSlug(String(req.params.slug));
    if (!tramite) throw notFound('Trámite');
    res.json(tramite);
  }),
);

/** GET /perdidas — catálogo de tipos de pérdida para el asistente. */
tramitesRouter.get('/perdidas', (_req, res) => {
  res.json(PERDIDAS);
});

/** GET /categorias */
tramitesRouter.get('/categorias', (_req, res) => {
  res.json(CATEGORIAS);
});
