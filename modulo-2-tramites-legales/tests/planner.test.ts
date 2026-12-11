import { describe, expect, it } from 'vitest';
import { construirPlan, consejosGenerales } from '../src/modules/asistente/planner';
import { distanciaKm } from '../src/lib/geo';

const catalogo = [
  { slug: 'subsidio', nombre: 'Subsidio', prioridad: 70, perdidas: ['vivienda_destruida'] },
  { slug: 'registro', nombre: 'Registro EVIN', prioridad: 10, perdidas: ['vivienda_destruida', 'enseres'] },
  { slug: 'cedula', nombre: 'Duplicado cédula', prioridad: 30, perdidas: ['cedula'] },
  { slug: 'agro', nombre: 'Seguro agrícola', prioridad: 35, perdidas: ['cultivos'] },
];

describe('construirPlan', () => {
  it('incluye solo los trámites activados y los ordena por prioridad', () => {
    const plan = construirPlan(['vivienda_destruida', 'cedula'], catalogo);
    expect(plan.map((p) => p.tramite.slug)).toEqual(['registro', 'cedula', 'subsidio']);
    expect(plan.map((p) => p.orden)).toEqual([1, 2, 3]);
  });

  it('no duplica un trámite activado por varias pérdidas y guarda los motivos', () => {
    const plan = construirPlan(['vivienda_destruida', 'enseres'], catalogo);
    const registro = plan.filter((p) => p.tramite.slug === 'registro');
    expect(registro).toHaveLength(1);
    expect(registro[0].motivos).toEqual(['vivienda_destruida', 'enseres']);
  });

  it('devuelve un plan vacío si ninguna pérdida coincide', () => {
    expect(construirPlan(['licencia'], catalogo)).toEqual([]);
  });
});

describe('consejosGenerales', () => {
  it('recuerda que los trámites son gratuitos y prioriza la cédula', () => {
    const c = consejosGenerales(['cedula']);
    expect(c[0]).toMatch(/gratuitos/);
    expect(c.some((x) => x.includes('cédula'))).toBe(true);
  });
});

describe('distanciaKm', () => {
  it('Santo Domingo → Quito ≈ 100 km en línea recta', () => {
    const d = distanciaKm(-0.2531, -79.1735, -0.1807, -78.4678);
    expect(d).toBeGreaterThan(70);
    expect(d).toBeLessThan(90);
  });
});
