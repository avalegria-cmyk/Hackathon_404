/** Siembra (idempotente) los datos de Santo Domingo de los Tsáchilas. */
import { eq } from 'drizzle-orm';
import { db, pool } from './client';
import { contenidoCapacitacion, instituciones, preguntasQuiz, tramiteInstitucion, tramites } from './schema';
import { CAPACITACION, INSTITUCIONES, QUIZ, TRAMITES } from '../data/seedData';

export async function sembrar() {
  for (const inst of INSTITUCIONES) {
    await db.insert(instituciones).values(inst).onConflictDoUpdate({ target: instituciones.slug, set: inst });
  }
  const instPorSlug = new Map((await db.select().from(instituciones)).map((i) => [i.slug, i.id]));

  for (const { instituciones: slugs, ...t } of TRAMITES) {
    const [fila] = await db
      .insert(tramites)
      .values(t)
      .onConflictDoUpdate({ target: tramites.slug, set: t })
      .returning({ id: tramites.id });
    await db.delete(tramiteInstitucion).where(eq(tramiteInstitucion.tramiteId, fila.id));
    const relaciones = slugs.map((s) => {
      const institucionId = instPorSlug.get(s);
      if (!institucionId) throw new Error(`Institución inexistente en seed: ${s}`);
      return { tramiteId: fila.id, institucionId };
    });
    if (relaciones.length) await db.insert(tramiteInstitucion).values(relaciones);
  }

  await db.delete(contenidoCapacitacion);
  const orden: Record<string, number> = {};
  await db.insert(contenidoCapacitacion).values(
    CAPACITACION.map((c) => {
      orden[c.fase] = (orden[c.fase] ?? 0) + 1;
      return { ...c, orden: orden[c.fase] };
    }),
  );

  await db.delete(preguntasQuiz);
  await db.insert(preguntasQuiz).values(QUIZ);

  return { instituciones: INSTITUCIONES.length, tramites: TRAMITES.length, tarjetas: CAPACITACION.length, preguntas: QUIZ.length };
}

if (require.main === module) {
  sembrar()
    .then((r) => console.log('Datos sembrados:', r))
    .catch((e) => {
      console.error(e);
      process.exit(1);
    })
    .finally(() => pool.end());
}
