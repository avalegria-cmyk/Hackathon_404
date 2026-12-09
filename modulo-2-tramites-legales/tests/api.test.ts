/**
 * Pruebas de integración contra una base PostgreSQL real (la de DATABASE_URL).
 * Ejecutar antes: npm run db:migrate && npm run db:seed
 */
import { afterAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';
import { pool } from '../src/db/client';
import { firmarJwt } from '../src/lib/jwt';

const app = createApp();
const API = '/api/tramites';
const KEY = process.env.SERVICE_API_KEY!;
const SECRETO = process.env.JWT_SECRET!;
const TOKEN_ADMIN = firmarJwt({ sub: '1', nombre: 'Admin pruebas', rol: 'ADMIN' }, SECRETO);
const TOKEN_CIUDADANO = firmarJwt({ sub: '2', nombre: 'Ciudadano pruebas', rol: 'CIUDADANO' }, SECRETO);
const CENTRO = { lat: -0.2531, lng: -79.1735 }; // Municipio de Santo Domingo

afterAll(async () => {
  await pool.end();
});

describe('Salud y documentación', () => {
  it('GET /salud responde 200 con la BD conectada', async () => {
    const r = await request(app).get(`${API}/salud`);
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ servicio: 'tramites-service', db: 'ok' });
  });

  it('expone la especificación OpenAPI', async () => {
    const r = await request(app).get(`${API}/openapi.json`);
    expect(r.status).toBe(200);
    expect(r.body.paths['/asistente/plan']).toBeDefined();
  });
});

describe('Capacitación', () => {
  it('filtra por fase y respeta el orden', async () => {
    const r = await request(app).get(`${API}/capacitacion?fase=ANTES`);
    expect(r.status).toBe(200);
    expect(r.body.length).toBeGreaterThan(0);
    expect(r.body.every((c: { fase: string }) => c.fase === 'ANTES')).toBe(true);
    expect(r.body.map((c: { orden: number }) => c.orden)).toEqual([...r.body.map((c: { orden: number }) => c.orden)].sort());
  });

  it('el quiz no expone la respuesta correcta y se califica en el servidor', async () => {
    const preguntas = (await request(app).get(`${API}/capacitacion/quiz`)).body;
    expect(preguntas[0]).not.toHaveProperty('correcta');
    const r = await request(app)
      .post(`${API}/capacitacion/quiz/evaluar`)
      .send({ respuestas: preguntas.map((p: { id: number }) => ({ preguntaId: p.id, opcion: 0 })) });
    expect(r.status).toBe(200);
    expect(r.body.total).toBe(preguntas.length);
    expect(r.body.resultados[0]).toHaveProperty('explicacion');
  });

  it('rechaza una fase inválida', async () => {
    expect((await request(app).get(`${API}/capacitacion?fase=NUNCA`)).status).toBe(400);
  });
});

describe('Trámites e instituciones', () => {
  it('filtra trámites por pérdida', async () => {
    const r = await request(app).get(`${API}/catalogo?perdida=cedula`);
    const slugs = r.body.map((t: { slug: string }) => t.slug);
    expect(slugs).toEqual(['constancia-documentos-extraviados', 'duplicado-cedula']);
  });

  it('devuelve el detalle con sus instituciones', async () => {
    const r = await request(app).get(`${API}/catalogo/certificado-gravamenes`);
    expect(r.status).toBe(200);
    expect(r.body.instituciones[0].slug).toBe('registro-propiedad-santo-domingo');
    expect(r.body.requisitos.length).toBeGreaterThan(0);
  });

  it('404 para un trámite inexistente', async () => {
    expect((await request(app).get(`${API}/catalogo/no-existe`)).status).toBe(404);
  });

  it('ordena las oficinas cercanas por distancia y excluye las que son solo en línea', async () => {
    const r = await request(app).get(`${API}/instituciones/cercanas`).query({ ...CENTRO, limite: 20 });
    expect(r.status).toBe(200);
    const d = r.body.map((i: { distanciaKm: number }) => i.distanciaKm);
    expect(d).toEqual([...d].sort((a, b) => a - b));
    expect(r.body.some((i: { enLinea: boolean }) => i.enLinea)).toBe(false);
    expect(r.body[0].slug).toBe('gad-santo-domingo');
  });

  it('filtra las oficinas cercanas por trámite', async () => {
    const r = await request(app).get(`${API}/instituciones/cercanas`).query({ ...CENTRO, tramite: 'siniestro-seguro-agricola' });
    expect(r.body.map((i: { slug: string }) => i.slug).sort()).toEqual(['banecuador-santo-domingo', 'mag-santo-domingo']);
  });
});

describe('Asistente', () => {
  it('arma el plan empezando por el registro de afectación', async () => {
    const r = await request(app)
      .post(`${API}/asistente/plan`)
      .send({ perdidas: ['cedula', 'vivienda_destruida', 'escrituras'], ...CENTRO });
    expect(r.status).toBe(200);
    expect(r.body.pasos[0].tramite.slug).toBe('registro-afectacion-evin');
    const slugs = r.body.pasos.map((p: { tramite: { slug: string } }) => p.tramite.slug);
    expect(slugs).toContain('duplicado-cedula');
    expect(slugs).toContain('certificado-gravamenes');
    expect(slugs.indexOf('certificado-gravamenes')).toBeLessThan(slugs.indexOf('subsidio-vivienda-emergencia'));
    const cedula = r.body.pasos.find((p: { tramite: { slug: string } }) => p.tramite.slug === 'duplicado-cedula');
    expect(cedula.masCercana.slug).toBe('registro-civil-santo-domingo');
    const constancia = r.body.pasos.find((p: { tramite: { slug: string } }) => p.tramite.slug === 'constancia-documentos-extraviados');
    expect(constancia.canalesEnLinea[0].slug).toBe('consejo-judicatura-en-linea');
  });

  it('valida las pérdidas', async () => {
    const r = await request(app).post(`${API}/asistente/plan`).send({ perdidas: ['inventada'] });
    expect(r.status).toBe(400);
  });

  it('exige lat y lng juntos', async () => {
    const r = await request(app).post(`${API}/asistente/plan`).send({ perdidas: ['cedula'], lat: -0.25 });
    expect(r.status).toBe(400);
  });
});

describe('Integración con el Módulo 1 (alertas)', () => {
  it('rechaza el webhook sin clave de servicio', async () => {
    const r = await request(app).post(`${API}/integraciones/alertas`).send({ nivel: 'ROJA', zona: 'Baba', mensaje: 'Crecida' });
    expect(r.status).toBe(401);
  });

  it('registra una alerta roja, sugiere la fase DURANTE y luego se cierra', async () => {
    const creada = await request(app)
      .post(`${API}/integraciones/alertas`)
      .set('x-service-key', KEY)
      .send({ nivel: 'ROJA', zona: 'San Gabriel del Baba', mensaje: 'Crecida del río Baba en 40 min' });
    expect(creada.status).toBe(201);

    const activa = await request(app).get(`${API}/alertas/activa`);
    expect(activa.body.alerta.nivel).toBe('ROJA');
    expect(activa.body.faseSugerida).toBe('DURANTE');

    const cerrada = await request(app).patch(`${API}/integraciones/alertas/${creada.body.id}/cerrar`).set('x-service-key', KEY);
    expect(cerrada.body.activa).toBe(false);
  });
});

describe('Admin (JWT del servicio-auth)', () => {
  const nuevo = {
    slug: 'tramite-de-prueba',
    nombre: 'Trámite de prueba',
    descripcion: 'Creado por las pruebas automáticas',
    categoria: 'DOCUMENTOS',
    costo: 'Gratuito',
    modalidad: 'en línea',
    prioridad: 999,
    requisitos: ['Cédula'],
    pasos: ['Paso 1'],
    perdidas: ['cedula'],
    fuente: 'test',
    instituciones: ['consejo-judicatura-en-linea'],
  };

  it('401 sin token', async () => {
    expect((await request(app).post(`${API}/admin/tramites`).send(nuevo)).status).toBe(401);
  });

  it('401 con un token falso o firmado con otro secreto', async () => {
    expect((await request(app).get(`${API}/admin/me`).set('Authorization', 'Bearer token-falso')).status).toBe(401);
    const otro = firmarJwt({ sub: '1', rol: 'ADMIN' }, 'otro-secreto-distinto-de-al-menos-32-caracteres');
    expect((await request(app).get(`${API}/admin/me`).set('Authorization', `Bearer ${otro}`)).status).toBe(401);
  });

  it('401 con un token vencido', async () => {
    const vencido = firmarJwt({ sub: '1', rol: 'ADMIN' }, SECRETO, -10);
    expect((await request(app).get(`${API}/admin/me`).set('Authorization', `Bearer ${vencido}`)).status).toBe(401);
  });

  it('403 si el usuario no es administrador', async () => {
    const r = await request(app).get(`${API}/admin/me`).set('Authorization', `Bearer ${TOKEN_CIUDADANO}`);
    expect(r.status).toBe(403);
  });

  it('crea, edita y elimina un trámite con un token de administrador', async () => {
    const auth = { Authorization: `Bearer ${TOKEN_ADMIN}` };
    await request(app).delete(`${API}/admin/tramites/${nuevo.slug}`).set(auth);

    const creado = await request(app).post(`${API}/admin/tramites`).set(auth).send(nuevo);
    expect(creado.status).toBe(201);
    expect(creado.body.instituciones[0].slug).toBe('consejo-judicatura-en-linea');

    const duplicado = await request(app).post(`${API}/admin/tramites`).set(auth).send(nuevo);
    expect(duplicado.status).toBe(409);

    const editado = await request(app)
      .put(`${API}/admin/tramites/${nuevo.slug}`)
      .set(auth)
      .send({ ...nuevo, costo: 'USD 1,00', instituciones: [] });
    expect(editado.body.costo).toBe('USD 1,00');
    expect(editado.body.instituciones).toEqual([]);

    expect((await request(app).delete(`${API}/admin/tramites/${nuevo.slug}`).set(auth)).status).toBe(204);
    expect((await request(app).get(`${API}/catalogo/${nuevo.slug}`)).status).toBe(404);
  });
});
