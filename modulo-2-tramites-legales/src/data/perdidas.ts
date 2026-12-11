/**
 * Catálogo de tipos de pérdida que el ciudadano puede marcar en el asistente.
 * Cada trámite declara en su campo `perdidas` cuáles de estas claves lo activan.
 */
export const PERDIDAS = [
  { clave: 'cedula', etiqueta: 'Perdí mi cédula de identidad', icono: 'id-card' },
  { clave: 'licencia', etiqueta: 'Perdí mi licencia de conducir', icono: 'car' },
  { clave: 'vivienda_destruida', etiqueta: 'Mi casa colapsó o quedó inhabitable', icono: 'house-x' },
  { clave: 'vivienda_danada', etiqueta: 'Mi casa tiene daños que se pueden reparar', icono: 'house-crack' },
  { clave: 'escrituras', etiqueta: 'Perdí las escrituras o papeles de mi terreno/casa', icono: 'file' },
  { clave: 'enseres', etiqueta: 'Perdí enseres, ropa, colchones o alimentos', icono: 'box' },
  { clave: 'cultivos', etiqueta: 'Perdí cultivos o animales', icono: 'leaf' },
  { clave: 'bienes_asegurados', etiqueta: 'Tengo bienes asegurados (casa, vehículo)', icono: 'shield' },
] as const;

export type ClavePerdida = (typeof PERDIDAS)[number]['clave'];

export const CLAVES_PERDIDA = PERDIDAS.map((p) => p.clave) as [ClavePerdida, ...ClavePerdida[]];
