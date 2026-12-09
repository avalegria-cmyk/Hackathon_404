/** Consultas reutilizadas por varias rutas. */
import { eq, type SQL } from 'drizzle-orm';
import { db } from './client';
import { tramites, type Institucion, type Tramite } from './schema';

export type TramiteConInstituciones = Tramite & { instituciones: Institucion[] };

const conInstituciones = { instituciones: { with: { institucion: true } } } as const;

type FilaTramite = Tramite & { instituciones: { institucion: Institucion }[] };

/** Aplana la tabla intermedia para que el JSON sea cómodo en el frontend. */
export const aplanar = (t: FilaTramite): TramiteConInstituciones => ({
  ...t,
  instituciones: t.instituciones.map((ti) => ti.institucion),
});

export async function buscarTramites(where?: SQL) {
  const filas = await db.query.tramites.findMany({
    where,
    with: conInstituciones,
    orderBy: (t, { asc }) => [asc(t.prioridad), asc(t.nombre)],
  });
  return filas.map(aplanar);
}

export async function tramitePorSlug(slug: string) {
  const fila = await db.query.tramites.findFirst({
    where: eq(tramites.slug, slug),
    with: conInstituciones,
  });
  return fila ? aplanar(fila) : null;
}
