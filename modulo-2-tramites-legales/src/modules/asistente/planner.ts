/**
 * Motor de reglas del asistente (función pura, sin base de datos, fácil de probar).
 *
 * Dadas las pérdidas que marcó el ciudadano y el catálogo de trámites, arma un plan
 * ordenado: primero lo urgente (registro de afectación, documentos de identidad),
 * luego los documentos de propiedad que piden los subsidios y al final las ayudas.
 */
export type TramitePlanificable = {
  slug: string;
  nombre: string;
  prioridad: number;
  perdidas: string[];
};

export type PasoPlan<T extends TramitePlanificable> = {
  orden: number;
  tramite: T;
  motivos: string[]; // qué pérdidas activaron este trámite
};

export function construirPlan<T extends TramitePlanificable>(perdidas: string[], catalogo: T[]): PasoPlan<T>[] {
  const seleccion = new Set(perdidas);
  return catalogo
    .map((tramite) => ({ tramite, motivos: tramite.perdidas.filter((p) => seleccion.has(p)) }))
    .filter((x) => x.motivos.length > 0)
    .sort((a, b) => a.tramite.prioridad - b.tramite.prioridad || a.tramite.nombre.localeCompare(b.tramite.nombre))
    .map((x, i) => ({ orden: i + 1, ...x }));
}

/** Consejos generales que se añaden según la situación. */
export function consejosGenerales(perdidas: string[]): string[] {
  const s = new Set(perdidas);
  const consejos = ['Todos los registros y bonos del Estado son gratuitos: no pague a intermediarios.'];
  if (s.has('cedula')) consejos.push('Haga primero el duplicado de cédula: la piden casi todos los demás trámites.');
  if (s.has('vivienda_destruida') || s.has('vivienda_danada'))
    consejos.push('Tome fotos de los daños antes de limpiar o demoler: son su respaldo.');
  if (s.has('bienes_asegurados')) consejos.push('Avise a su aseguradora dentro de los 5 días hábiles.');
  return consejos;
}
