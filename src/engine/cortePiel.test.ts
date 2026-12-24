import { describe, expect, it } from 'vitest';
import { bloqueHastaPiel, bloqueTocaAnillo, cortarEnBloques, cortarEnLosas, type LosaCorte } from './cortePiel';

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

describe('la carpintería desaparece detrás de un muro o una columna y reaparece en sus vanos', () => {
  const rect = (x0: number, x1: number, y0: number, y1: number) => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
  it('un tabique de 2 m sobre la fachada, en el primer piso, tapa 2 × 3,5 m del paño', () => {
    const r = cortarEnBloques(pano(10), [{ pol: rect(9.9, 10.1, -1, 1), za: 0, zb: 3.5 }], { tol: 0 });
    expect(area(r)).toBeCloseTo(28 - 2 * 3.5, 9);
  });
  it('con una ventana de 1 × 1,2 m en el tabique (antepecho y dintel), el vidrio se ve por la ventana', () => {
    // los pedazos macizos del tabique calado: a los lados de la ventana, abajo (antepecho) y arriba (dintel)
    const bloques = [
      { pol: rect(9.9, 10.1, -1, -0.5), za: 0, zb: 3.5 }, { pol: rect(9.9, 10.1, 0.5, 1), za: 0, zb: 3.5 },
      { pol: rect(9.9, 10.1, -0.5, 0.5), za: 0, zb: 0.9 }, { pol: rect(9.9, 10.1, -0.5, 0.5), za: 2.1, zb: 3.5 },
    ];
    expect(area(cortarEnBloques(pano(10), bloques, { tol: 0 }))).toBeCloseTo(28 - 7 + 1 * 1.2, 9);
  });
  it('un muro metido hacia adentro (lejos de la piel) no tapa nada', () => {
    expect(area(cortarEnBloques(pano(10), [{ pol: rect(8, 8.2, -1, 1), za: 0, zb: 3.5 }]))).toBeCloseTo(28, 9);
  });
  it('¿el bloque toca la línea de la piel?', () => {
    const anillo = rect(-10, 10, -10, 10);
    expect(bloqueTocaAnillo(rect(9.9, 10.1, -1, 1), anillo, 0.03)).toBe(true);
    expect(bloqueTocaAnillo(rect(8, 8.2, -1, 1), anillo, 0.03)).toBe(false);
  });
});

describe('un muro cerca de la piel la tapa con su ancho', () => {
  const rect = (x0: number, x1: number, y0: number, y1: number) => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
  it('un tabique 35 cm adentro: el corte llega hasta la piel con los 2 m del tabique', () => {
    const anillo = rect(-10, 10, -10, 10), b = bloqueHastaPiel(rect(9.35, 9.65, -1, 1), anillo, 0.5);
    expect(b).not.toBeNull();
    expect(area(cortarEnBloques(pano(10), [{ pol: b!, za: 0, zb: 7 }], { tol: 0.03 }))).toBeCloseTo(28 - 4 * 7 * (2 + 0.06) / 4, 6);
  });
  it('más lejos que «hasta»: no tapa', () => {
    expect(bloqueHastaPiel(rect(8, 8.3, -1, 1), rect(-10, 10, -10, 10), 0.5)).toBeNull();
  });
});
