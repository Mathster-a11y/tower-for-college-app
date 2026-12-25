import { describe, expect, it } from 'vitest';
import { aplicarH, componerH, cuadrilateroSano, cuadroEnderezado, homografia, ordenarCuatro, remuestrear } from './homografia';

const R = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];
const Q = [{ x: 20, y: 30 }, { x: 180, y: 10 }, { x: 150, y: 110 }, { x: 40, y: 90 }];

describe('enderezar la foto', () => {
  it('lleva las cuatro esquinas a las del rectángulo y vuelve', () => {
    const h = homografia(Q, R)!, v = homografia(R, Q)!;
    Q.forEach((q, i) => { const p = aplicarH(h, q); expect(p.x).toBeCloseTo(R[i].x, 9); expect(p.y).toBeCloseTo(R[i].y, 9); });
    const p = aplicarH(componerH(v, h), { x: 77, y: 51 });
    expect(p.x).toBeCloseTo(77, 6); expect(p.y).toBeCloseTo(51, 6);
  });
  it('tres alineados: no hay transformación', () => {
    expect(cuadrilateroSano([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }, { x: 1, y: 2 }])).toBe(false);
    expect(cuadrilateroSano(Q)).toBe(true);
  });
  it('ordena los cuatro toques en cualquier orden, con la y para arriba', () => {
    const o = ordenarCuatro([{ x: 9, y: 1 }, { x: 0, y: 0 }, { x: 10, y: 8 }, { x: 1, y: 9 }]);
    expect(o).toEqual([{ x: 1, y: 9 }, { x: 10, y: 8 }, { x: 9, y: 1 }, { x: 0, y: 0 }]);
  });
  it('el cuadro abarca la foto y no se va al infinito', () => {
    const c = cuadroEnderezado(homografia(Q, R)!, 200, 120);
    expect(c.x0).toBeLessThan(0); expect(c.x1).toBeGreaterThan(1);
    expect(c.x0).toBeGreaterThanOrEqual(-2); expect(c.y1).toBeLessThanOrEqual(3);
  });
  it('una cuña dibujada en perspectiva queda recta después de remuestrear', () => {
    const w = 200, h = 120, S = { data: new Uint8ClampedArray(w * h * 4).fill(255), width: w, height: h }, aU = homografia(Q, R)!;
    // negro donde el rectángulo original tiene x < 0,5
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const p = aplicarH(aU, { x: i + 0.5, y: j + 0.5 }); if (p.x > 0 && p.x < 0.5 && p.y > 0 && p.y < 1) for (let k = 0; k < 3; k++) S.data[(j * w + i) * 4 + k] = 0; }
    const n = 80, D = { data: new Uint8ClampedArray(n * n * 4), width: n, height: n };
    remuestrear(S, D, componerH(homografia(R, Q)!, [1 / n, 0, 0, 0, 1 / n, 0, 0, 0, 1]));
    const en = (i: number, j: number) => D.data[(j * n + i) * 4];
    for (const j of [6, 40, 73]) { expect(en(20, j)).toBeLessThan(20); expect(en(36, j)).toBeLessThan(60); expect(en(44, j)).toBeGreaterThan(195); expect(en(70, j)).toBeGreaterThan(235); }
  });
});
