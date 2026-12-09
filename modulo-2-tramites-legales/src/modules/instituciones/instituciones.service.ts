import { and, eq, inArray, isNotNull } from 'drizzle-orm';
import { db } from '../../db/client';
import { type Institucion, instituciones, tramiteInstitucion, tramites } from '../../db/schema';
import { distanciaKm } from '../../lib/geo';

export type InstitucionConDistancia = Institucion & { distanciaKm: number };

/**
 * Devuelve las oficinas físicas más cercanas a un punto, opcionalmente solo las que
 * atienden un trámite. Para el tamaño de una ciudad (decenas de oficinas) calcular
 * Haversine en memoria es suficiente y no requiere PostGIS.
 */
export async function institucionesCercanas(params: {
  lat: number;
  lng: number;
  tramiteSlug?: string;
  limite?: number;
}): Promise<InstitucionConDistancia[]> {
  const { lat, lng, tramiteSlug, limite = 5 } = params;

  let filtroTramite;
  if (tramiteSlug) {
    const ids = db
      .select({ id: tramiteInstitucion.institucionId })
      .from(tramiteInstitucion)
      .innerJoin(tramites, eq(tramites.id, tramiteInstitucion.tramiteId))
      .where(eq(tramites.slug, tramiteSlug));
    filtroTramite = inArray(instituciones.id, ids);
  }

  const lista = await db
    .select()
    .from(instituciones)
    .where(and(eq(instituciones.enLinea, false), isNotNull(instituciones.lat), isNotNull(instituciones.lng), filtroTramite));
  return ordenarPorDistancia(lista, lat, lng).slice(0, limite);
}

export function ordenarPorDistancia(lista: Institucion[], lat: number, lng: number): InstitucionConDistancia[] {
  return lista
    .filter((i) => i.lat != null && i.lng != null)
    .map((i) => ({ ...i, distanciaKm: Math.round(distanciaKm(lat, lng, i.lat!, i.lng!) * 100) / 100 }))
    .sort((a, b) => a.distanciaKm - b.distanciaKm);
}
