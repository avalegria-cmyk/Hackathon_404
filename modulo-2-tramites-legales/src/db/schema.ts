/**
 * Esquema de la base de datos PROPIA del microservicio tramites-service
 * (patrón database-per-service). ORM: Drizzle (TypeScript puro, sin binarios).
 */
import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const CATEGORIAS = ['REGISTRO', 'DOCUMENTOS', 'VIVIENDA', 'PROPIEDAD', 'AYUDA_ECONOMICA', 'AGRO', 'SEGUROS'] as const;
export const FASES = ['ANTES', 'DURANTE', 'DESPUES'] as const;
export const NIVELES_ALERTA = ['VERDE', 'AMARILLA', 'NARANJA', 'ROJA'] as const;

export const categoriaEnum = pgEnum('categoria', CATEGORIAS);
export const faseEnum = pgEnum('fase', FASES);
export const nivelAlertaEnum = pgEnum('nivel_alerta', NIVELES_ALERTA);

/** Oficina física (o canal en línea) donde se realiza un trámite. */
export const instituciones = pgTable('instituciones', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  nombre: text('nombre').notNull(),
  siglas: text('siglas'),
  tipo: text('tipo').notNull(), // nacional | municipal | financiera | judicial
  direccion: text('direccion').notNull(),
  telefono: text('telefono'),
  horario: text('horario'),
  web: text('web'),
  enLinea: boolean('en_linea').notNull().default(false),
  lat: doublePrecision('lat'),
  lng: doublePrecision('lng'),
  direccionVerificada: boolean('direccion_verificada').notNull().default(false),
  coordenadasAproximadas: boolean('coordenadas_aproximadas').notNull().default(true),
  nota: text('nota'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

/** Trámite legal o administrativo post-desastre. */
export const tramites = pgTable('tramites', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  nombre: text('nombre').notNull(),
  descripcion: text('descripcion').notNull(),
  categoria: categoriaEnum('categoria').notNull(),
  costo: text('costo').notNull(),
  modalidad: text('modalidad').notNull(),
  duracion: text('duracion'),
  prioridad: integer('prioridad').notNull(), // menor = se hace primero en el plan
  requisitos: text('requisitos').array().notNull().default([]),
  pasos: text('pasos').array().notNull().default([]),
  perdidas: text('perdidas').array().notNull().default([]), // claves de data/perdidas.ts
  notas: text('notas'),
  urlOficial: text('url_oficial'),
  fuente: text('fuente').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const tramiteInstitucion = pgTable(
  'tramite_institucion',
  {
    tramiteId: integer('tramite_id')
      .notNull()
      .references(() => tramites.id, { onDelete: 'cascade' }),
    institucionId: integer('institucion_id')
      .notNull()
      .references(() => instituciones.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.tramiteId, t.institucionId] })],
);

/** Tarjetas de capacitación: qué hacer antes, durante y después. */
export const contenidoCapacitacion = pgTable(
  'contenido_capacitacion',
  {
    id: serial('id').primaryKey(),
    fase: faseEnum('fase').notNull(),
    orden: integer('orden').notNull(),
    titulo: text('titulo').notNull(),
    resumen: text('resumen').notNull(),
    pasos: text('pasos').array().notNull().default([]),
    icono: text('icono').notNull(),
  },
  (t) => [index('capacitacion_fase_orden_idx').on(t.fase, t.orden)],
);

export const preguntasQuiz = pgTable('preguntas_quiz', {
  id: serial('id').primaryKey(),
  fase: faseEnum('fase').notNull(),
  enunciado: text('enunciado').notNull(),
  opciones: text('opciones').array().notNull(),
  correcta: integer('correcta').notNull(),
  explicacion: text('explicacion').notNull(),
});

/** Alertas recibidas desde el Módulo 1 (alerta temprana) vía webhook. */
export const alertasRecibidas = pgTable('alertas_recibidas', {
  id: serial('id').primaryKey(),
  nivel: nivelAlertaEnum('nivel').notNull(),
  zona: text('zona').notNull(),
  mensaje: text('mensaje').notNull(),
  origen: text('origen').notNull().default('modulo-1-alerta-temprana'),
  lat: doublePrecision('lat'),
  lng: doublePrecision('lng'),
  activa: boolean('activa').notNull().default(true),
  recibidaEn: timestamp('recibida_en', { withTimezone: true }).notNull().defaultNow(),
  expiraEn: timestamp('expira_en', { withTimezone: true }),
});

// ---------- Relaciones (para consultas con `with`) ----------
export const institucionesRelations = relations(instituciones, ({ many }) => ({
  tramites: many(tramiteInstitucion),
}));
export const tramitesRelations = relations(tramites, ({ many }) => ({
  instituciones: many(tramiteInstitucion),
}));
export const tramiteInstitucionRelations = relations(tramiteInstitucion, ({ one }) => ({
  tramite: one(tramites, { fields: [tramiteInstitucion.tramiteId], references: [tramites.id] }),
  institucion: one(instituciones, { fields: [tramiteInstitucion.institucionId], references: [instituciones.id] }),
}));

export type Institucion = typeof instituciones.$inferSelect;
export type Tramite = typeof tramites.$inferSelect;
export type Categoria = (typeof CATEGORIAS)[number];
export type Fase = (typeof FASES)[number];
export type NivelAlerta = (typeof NIVELES_ALERTA)[number];
