import { describe, expect, it } from 'vitest';
import { antepecho } from './barandas';

const cuadrado = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }];
const area = (q: { x: number; y: number }[]) => Math.abs(q.reduce((s, a, i) => { const b = q[(i + 1) % q.length]; return s + a.x * b.y - b.x * a.y; }, 0) / 2);

describe('antepecho de hormigón: una sola pieza con las esquinas rematadas', () => {
  it('viva: la cara de adentro es el cuadrado metido 0,15 (inglete exacto)', () => {
    const r = antepecho(cuadrado, true, 0.15, 1, 'viva');
    expect(area(r.dentro)).toBeCloseTo(9.7 * 9.7, 9);
    expect(r.fuera).toHaveLength(4);
  });
  it('en chanfle: cada esquina de afuera cortada a 0,15 de la esquina', () => {
    const r = antepecho(cuadrado, true, 0.15, 1, 'chanfle');
    expect(r.fuera).toHaveLength(8);
    expect(area(r.fuera)).toBeCloseTo(100 - 4 * 0.15 * 0.15 / 2, 9);
    expect(r.dentro).toHaveLength(8);
  });
  it('redonda: la cara de afuera con un arco de radio 0,15 en cada esquina (casi un cuarto de círculo)', () => {
    const r = antepecho(cuadrado, true, 0.15, 1, 'redonda');
    expect(area(r.fuera)).toBeCloseTo(100 - 4 * 0.15 * 0.15 * (1 - Math.PI / 4), 3);
    // la cara de adentro queda a 0,15 de la de afuera: la esquina de adentro, viva (el centro del arco)
    expect(area(r.dentro)).toBeCloseTo(9.7 * 9.7, 3);
  });
  it('un tramo abierto en L: solo se remata la esquina del medio', () => {
    const r = antepecho([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }], false, 0.2, 1, 'chanfle');
    expect(r.fuera).toEqual([{ x: 0, y: 0 }, { x: 9.8, y: 0 }, { x: 10, y: 0.2 }, { x: 10, y: 10 }]);
  });
});
