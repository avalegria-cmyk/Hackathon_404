CREATE TYPE "public"."categoria" AS ENUM('REGISTRO', 'DOCUMENTOS', 'VIVIENDA', 'PROPIEDAD', 'AYUDA_ECONOMICA', 'AGRO', 'SEGUROS');--> statement-breakpoint
CREATE TYPE "public"."fase" AS ENUM('ANTES', 'DURANTE', 'DESPUES');--> statement-breakpoint
CREATE TYPE "public"."nivel_alerta" AS ENUM('VERDE', 'AMARILLA', 'NARANJA', 'ROJA');--> statement-breakpoint
CREATE TABLE "alertas_recibidas" (
	"id" serial PRIMARY KEY NOT NULL,
	"nivel" "nivel_alerta" NOT NULL,
	"zona" text NOT NULL,
	"mensaje" text NOT NULL,
	"origen" text DEFAULT 'modulo-1-alerta-temprana' NOT NULL,
	"lat" double precision,
	"lng" double precision,
	"activa" boolean DEFAULT true NOT NULL,
	"recibida_en" timestamp with time zone DEFAULT now() NOT NULL,
	"expira_en" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "contenido_capacitacion" (
	"id" serial PRIMARY KEY NOT NULL,
	"fase" "fase" NOT NULL,
	"orden" integer NOT NULL,
	"titulo" text NOT NULL,
	"resumen" text NOT NULL,
	"pasos" text[] DEFAULT '{}' NOT NULL,
	"icono" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "instituciones" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"nombre" text NOT NULL,
	"siglas" text,
	"tipo" text NOT NULL,
	"direccion" text NOT NULL,
	"telefono" text,
	"horario" text,
	"web" text,
	"en_linea" boolean DEFAULT false NOT NULL,
	"lat" double precision,
	"lng" double precision,
	"direccion_verificada" boolean DEFAULT false NOT NULL,
	"coordenadas_aproximadas" boolean DEFAULT true NOT NULL,
	"nota" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "instituciones_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "preguntas_quiz" (
	"id" serial PRIMARY KEY NOT NULL,
	"fase" "fase" NOT NULL,
	"enunciado" text NOT NULL,
	"opciones" text[] NOT NULL,
	"correcta" integer NOT NULL,
	"explicacion" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tramite_institucion" (
	"tramite_id" integer NOT NULL,
	"institucion_id" integer NOT NULL,
	CONSTRAINT "tramite_institucion_tramite_id_institucion_id_pk" PRIMARY KEY("tramite_id","institucion_id")
);
--> statement-breakpoint
CREATE TABLE "tramites" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"nombre" text NOT NULL,
	"descripcion" text NOT NULL,
	"categoria" "categoria" NOT NULL,
	"costo" text NOT NULL,
	"modalidad" text NOT NULL,
	"duracion" text,
	"prioridad" integer NOT NULL,
	"requisitos" text[] DEFAULT '{}' NOT NULL,
	"pasos" text[] DEFAULT '{}' NOT NULL,
	"perdidas" text[] DEFAULT '{}' NOT NULL,
	"notas" text,
	"url_oficial" text,
	"fuente" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tramites_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
ALTER TABLE "tramite_institucion" ADD CONSTRAINT "tramite_institucion_tramite_id_tramites_id_fk" FOREIGN KEY ("tramite_id") REFERENCES "public"."tramites"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tramite_institucion" ADD CONSTRAINT "tramite_institucion_institucion_id_instituciones_id_fk" FOREIGN KEY ("institucion_id") REFERENCES "public"."instituciones"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "capacitacion_fase_orden_idx" ON "contenido_capacitacion" USING btree ("fase","orden");