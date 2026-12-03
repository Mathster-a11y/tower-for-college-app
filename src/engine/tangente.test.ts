import { describe, expect, it } from 'vitest';
import { circuloDeArco, tangenteEntreArcos } from './tangente';
import { puntosSilueta } from './silueta';

/** dirección del contorno al llegar y al salir de un vértice (sobre la curva discretizada fina) */
const quiebre = (v: { x: number; y: number; b?: number }[], i: number) => {
  const pts = puntosSilueta(v as never, 0.5);
  const k = pts.reduce((m, q, j) => (Math.hypot(q.x - v[i].x, q.y - v[i].y) < Math.hypot(pts[m].x - v[i].x, pts[m].y - v[i].y) ? j : m), 0);
  const a = pts[(k - 1 + pts.length) % pts.length], b = pts[k], c = pts[(k + 1) % pts.length];
  const t1 = Math.atan2(b.y - a.y, b.x - a.x), t2 = Math.atan2(c.y - b.y, c.x - b.x);
  let d = Math.abs(t2 - t1); if (d > Math.PI) d = 2 * Math.PI - d;
  return (d * 180) / Math.PI;
};

describe('recta tangente entre dos arcos', () => {
  it('dos arcos de radios distintos: la recta queda tangente a los dos, sin quiebres, y los círculos no cambian', () => {
    // losa: abajo recta, arco en la esquina derecha (r 2), lado derecho recto torcido, arco arriba a la derecha (r 4)…
    const v = [
      { x: -10, y: -5 }, { x: 8, y: -5, b: 0.4142 }, { x: 10.5, y: -2.2 }, { x: 10, y: 1, b: 0.4142 }, { x: 6, y: 5 }, { x: -10, y: 5 },
    ];
    const c1 = circuloDeArco(v[1], v[2], v[1].b!)!, c2 = circuloDeArco(v[3], v[4], v[3].b!)!;
    expect(tangenteEntreArcos(v, 2)).toBeNull();
    // los círculos siguen siendo los mismos
    const n1 = circuloDeArco(v[1], v[2], v[1].b!)!, n2 = circuloDeArco(v[3], v[4], v[3].b!)!;
    expect(n1.c.x).toBeCloseTo(c1.c.x, 3); expect(n1.r).toBeCloseTo(c1.r, 3);
    expect(n2.c.y).toBeCloseTo(c2.c.y, 3); expect(n2.r).toBeCloseTo(c2.r, 3);
    // la recta es tangente: la distancia de cada centro a la recta es su radio
    const a = v[2], b = v[3], L = Math.hypot(b.x - a.x, b.y - a.y), dist = (c: { x: number; y: number }) => Math.abs((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)) / L;
    expect(dist(n1.c)).toBeCloseTo(n1.r, 3); expect(dist(n2.c)).toBeCloseTo(n2.r, 3);
    // y el contorno no quiebra en las puntas de la recta
    expect(quiebre(v, 2)).toBeLessThan(2); expect(quiebre(v, 3)).toBeLessThan(2);
  });
  it('arcos que giran para lados opuestos (una S): la tangente cruza entre los círculos, sin quiebres', () => {
    const v = [
      { x: -10, y: -5 }, { x: 0, y: -5, b: 0.4142 }, { x: 3, y: -2 }, { x: 5, y: 1, b: -0.4142 }, { x: 8, y: 4 }, { x: 8, y: 6 }, { x: -10, y: 6 },
    ];
    expect(tangenteEntreArcos(v, 2)).toBeNull();
    const n1 = circuloDeArco(v[1], v[2], v[1].b!)!, n2 = circuloDeArco(v[3], v[4], v[3].b!)!;
    const a = v[2], b = v[3], L = Math.hypot(b.x - a.x, b.y - a.y), dist = (c: { x: number; y: number }) => Math.abs((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)) / L;
    expect(dist(n1.c)).toBeCloseTo(n1.r, 3); expect(dist(n2.c)).toBeCloseTo(n2.r, 3);
    expect(quiebre(v, 2)).toBeLessThan(2); expect(quiebre(v, 3)).toBeLessThan(2);
  });
  it('si el tramo no es recto o no tiene un arco a cada lado, avisa y no cambia nada', () => {
    const v = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }];
    const antes = JSON.stringify(v);
    expect(tangenteEntreArcos(v, 1)).toMatch(/arco/);
    expect(JSON.stringify(v)).toBe(antes);
  });
});
