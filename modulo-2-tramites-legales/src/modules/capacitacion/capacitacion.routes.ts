import { Router } from 'express';
import { z } from 'zod';
import { asc, eq, inArray } from 'drizzle-orm';
import { db } from '../../db/client';
import { FASES, contenidoCapacitacion, preguntasQuiz } from '../../db/schema';
import { asyncHandler } from '../../middlewares/errorHandler';

export const capacitacionRouter = Router();

const FaseQuery = z.object({ fase: z.enum(FASES).optional() });

/** GET /capacitacion?fase=ANTES|DURANTE|DESPUES */
capacitacionRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const { fase } = FaseQuery.parse(req.query);
    const contenido = await db
      .select()
      .from(contenidoCapacitacion)
      .where(fase ? eq(contenidoCapacitacion.fase, fase) : undefined)
      .orderBy(asc(contenidoCapacitacion.fase), asc(contenidoCapacitacion.orden));
    res.json(contenido);
  }),
);

/** GET /capacitacion/quiz?fase= — devuelve las preguntas SIN la respuesta correcta. */
capacitacionRouter.get(
  '/quiz',
  asyncHandler(async (req, res) => {
    const { fase } = FaseQuery.parse(req.query);
    const preguntas = await db
      .select({ id: preguntasQuiz.id, fase: preguntasQuiz.fase, enunciado: preguntasQuiz.enunciado, opciones: preguntasQuiz.opciones })
      .from(preguntasQuiz)
      .where(fase ? eq(preguntasQuiz.fase, fase) : undefined)
      .orderBy(asc(preguntasQuiz.id));
    res.json(preguntas);
  }),
);

const EvaluarBody = z.object({
  respuestas: z
    .array(z.object({ preguntaId: z.number().int().positive(), opcion: z.number().int().min(0) }))
    .min(1),
});

/** POST /capacitacion/quiz/evaluar — califica en el servidor para no exponer las respuestas. */
capacitacionRouter.post(
  '/quiz/evaluar',
  asyncHandler(async (req, res) => {
    const { respuestas } = EvaluarBody.parse(req.body);
    const preguntas = await db
      .select()
      .from(preguntasQuiz)
      .where(inArray(preguntasQuiz.id, respuestas.map((r) => r.preguntaId)));
    const porId = new Map(preguntas.map((p) => [p.id, p]));

    const resultados = respuestas
      .filter((r) => porId.has(r.preguntaId))
      .map((r) => {
        const p = porId.get(r.preguntaId)!;
        return { preguntaId: p.id, correcta: p.correcta === r.opcion, opcionCorrecta: p.correcta, explicacion: p.explicacion };
      });
    const aciertos = resultados.filter((r) => r.correcta).length;
    res.json({
      total: resultados.length,
      aciertos,
      porcentaje: resultados.length ? Math.round((aciertos / resultados.length) * 100) : 0,
      resultados,
    });
  }),
);
