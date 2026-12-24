import { describe, expect, it } from 'vitest';
import { cortarEnLosas, type LosaCorte } from './cortePiel';

// un paño de vidrio vertical en el plano x = X, de y = −2 a 2 (en el 3D z = −y) y de 0 a 7 m de alto (dos pisos)
const pano = (X: number): number[] => {
  const a = [X, 0, 2], b = [X, 0, -2], c = [X, 7, -2], d = [X, 7, 2];
  return [...a, ...b, ...c, ...a, ...c, ...d];
};
const losa = (z: number): LosaCorte => ({ zb: z - 0.2, zt: z, pol: [{ x: -10, y: -10 }, { x: 10, y: -10 }, { x: 10, y: 10 }, { x: -10, y: 10 }] });
const losas = [losa(0), losa(3.5), losa(7)];
const area = (pos: number[]) => { let s = 0; for (let t = 0; t < pos.length; t += 9) { const u = [pos[t + 3] - pos[t], pos[t + 4] - pos[t + 1], pos[t + 5] - pos[t + 2]], v = [pos[t + 6] - pos[t], pos[t + 7] - pos[t + 1], pos[t + 8] - pos[t + 2]]; s += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2; } return s; };
const alturas = (pos: number[]) => [...new Set(pos.filter((_, i) => i % 3 === 1).map(h => +h.toFixed(4)))].sort((a, b) => a - b);

describe('el vidrio se interrumpe en las losas', () => {
  it('contra el canto de la losa: el vidrio va de losa a losa y no pasa por el espesor', () => {
    const r = cortarEnLosas(pano(10), losas);
    expect(area(r.fuera)).toBeCloseTo(4 * (7 - 2 * 0.2), 9);                // 7 m menos dos losas de 0,20 m
    expect(r.frente).toHaveLength(0);
    expect(alturas(r.fuera)).toEqual([0, 3.3, 3.5, 6.8]);
  });
  it('medio metro por delante de la losa: el espesor de la losa pasa a ser frente de losa (ciego)', () => {
    const r = cortarEnLosas(pano(10.5), losas);
    expect(area(r.fuera)).toBeCloseTo(4 * 6.6, 9);
    expect(area(r.frente)).toBeCloseTo(4 * 0.4, 9);
  });
  it('lejos de la losa (más que el vuelo máximo): el vidrio sigue de largo', () => {
    const r = cortarEnLosas(pano(12), losas);
    expect(area(r.fuera)).toBeCloseTo(28, 9);
    expect(r.frente).toHaveLength(0);
  });
  it('torre inclinada: compara con la planta corrida de cada nivel', () => {
    // el paño está en x = 13 en el 3D pero la torre se corre 3 m en x: en planta está contra el canto
    const r = cortarEnLosas(pano(13), losas, { aPlanta: (x, _h, z) => ({ x: x - 3, y: -z }) });
    expect(area(r.fuera)).toBeCloseTo(4 * 6.6, 9);
  });
});
