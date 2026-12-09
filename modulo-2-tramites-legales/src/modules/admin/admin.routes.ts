import { Router } from 'express';
import { z } from 'zod';
import { eq, inArray } from 'drizzle-orm';
import { db } from '../../db/client';
import { CATEGORIAS, instituciones, tramiteInstitucion, tramites } from '../../db/schema';
import { tramitePorSlug } from '../../db/queries';
import { notFound } from '../../lib/httpError';
import { asyncHandler } from '../../middlewares/errorHandler';
import { requireAdmin, requireAuth } from '../../middlewares/auth';
import { CLAVES_PERDIDA } from '../../data/perdidas';

/** Rutas protegidas: token del servicio-auth (JWT) y rol incluido en ADMIN_ROLES. */
export const adminRouter = Router();
adminRouter.use(requireAuth, requireAdmin);

adminRouter.get('/me', (req, res) => {
  res.json({ ...req.usuario, esAdmin: true });
});

const slug = z.string().regex(/^[a-z0-9-]+$/, 'Solo minúsculas, números y guiones');
const opcional = z.string().trim().min(1).optional().nullable();

const TramiteBody = z.object({
  slug,
  nombre: z.string().min(3),
  descripcion: z.string().min(10),
  categoria: z.enum(CATEGORIAS),
  costo: z.string().min(1),
  modalidad: z.string().min(3),
  duracion: opcional,
  prioridad: z.number().int().min(1).max(999),
  requisitos: z.array(z.string().min(1)).default([]),
  pasos: z.array(z.string().min(1)).default([]),
  perdidas: z.array(z.enum(CLAVES_PERDIDA)).default([]),
  notas: opcional,
  urlOficial: z.string().url().optional().nullable(),
  fuente: z.string().min(3),
  instituciones: z.array(slug).default([]),
});

async function guardarTramite(data: z.infer<typeof TramiteBody>, slugActual?: string) {
  const { instituciones: slugsInst, ...campos } = data;
  await db.transaction(async (tx) => {
    let id: number;
    if (slugActual) {
      const [fila] = await tx.update(tramites).set(campos).where(eq(tramites.slug, slugActual)).returning({ id: tramites.id });
      if (!fila) throw notFound('Trámite');
      id = fila.id;
      await tx.delete(tramiteInstitucion).where(eq(tramiteInstitucion.tramiteId, id));
    } else {
      const [fila] = await tx.insert(tramites).values(campos).returning({ id: tramites.id });
      id = fila.id;
    }
    if (slugsInst.length) {
      const insts = await tx.select({ id: instituciones.id }).from(instituciones).where(inArray(instituciones.slug, slugsInst));
      if (insts.length) await tx.insert(tramiteInstitucion).values(insts.map((i) => ({ tramiteId: id, institucionId: i.id })));
    }
  });
  return tramitePorSlug(data.slug);
}

adminRouter.post(
  '/tramites',
  asyncHandler(async (req, res) => {
    res.status(201).json(await guardarTramite(TramiteBody.parse(req.body)));
  }),
);

adminRouter.put(
  '/tramites/:slug',
  asyncHandler(async (req, res) => {
    res.json(await guardarTramite(TramiteBody.parse(req.body), String(req.params.slug)));
  }),
);

adminRouter.delete(
  '/tramites/:slug',
  asyncHandler(async (req, res) => {
    const borrados = await db.delete(tramites).where(eq(tramites.slug, String(req.params.slug))).returning({ id: tramites.id });
    if (!borrados.length) throw notFound('Trámite');
    res.status(204).end();
  }),
);

const InstitucionBody = z.object({
  slug,
  nombre: z.string().min(3),
  siglas: opcional,
  tipo: z.string().min(3),
  direccion: z.string().min(3),
  telefono: opcional,
  horario: opcional,
  web: z.string().url().optional().nullable(),
  enLinea: z.boolean().default(false),
  lat: z.number().min(-90).max(90).optional().nullable(),
  lng: z.number().min(-180).max(180).optional().nullable(),
  direccionVerificada: z.boolean().default(false),
  coordenadasAproximadas: z.boolean().default(true),
  nota: opcional,
});

adminRouter.post(
  '/instituciones',
  asyncHandler(async (req, res) => {
    const [fila] = await db.insert(instituciones).values(InstitucionBody.parse(req.body)).returning();
    res.status(201).json(fila);
  }),
);

adminRouter.put(
  '/instituciones/:slug',
  asyncHandler(async (req, res) => {
    const [fila] = await db
      .update(instituciones)
      .set(InstitucionBody.parse(req.body))
      .where(eq(instituciones.slug, String(req.params.slug)))
      .returning();
    if (!fila) throw notFound('Institución');
    res.json(fila);
  }),
);

adminRouter.delete(
  '/instituciones/:slug',
  asyncHandler(async (req, res) => {
    const borrados = await db
      .delete(instituciones)
      .where(eq(instituciones.slug, String(req.params.slug)))
      .returning({ id: instituciones.id });
    if (!borrados.length) throw notFound('Institución');
    res.status(204).end();
  }),
);
