import { describe, expect, it } from 'vitest';
import { alinear90, enderezarSilueta } from './ortogonal';

describe('ortogonalidad de losas', () => {
  it('no clava un vértice lejos: con un tope de distancia, solo alinea lo que está cerca', () => {
    // lado de 20 m corrido 1,5 m (4,3°): con el ángulo solo se alineaba; con 0,4 m de tope, no
    expect(alinear90({ x: 20, y: 1.5 }, { x: 0, y: 0 }, null).p.y).toBe(0);
    expect(alinear90({ x: 20, y: 1.5 }, { x: 0, y: 0 }, null, 8, 0.4).p.y).toBe(1.5);
    expect(alinear90({ x: 20, y: 0.3 }, { x: 0, y: 0 }, null, 8, 0.4).p.y).toBe(0);
  });
  it('al arrastrar, el lado casi horizontal o vertical queda a 90°', () => {
    const r = alinear90({ x: 10.3, y: 5.2 }, { x: 0, y: 5 }, { x: 10, y: -3 });
    expect(r.p).toEqual({ x: 10, y: 5 }); expect(r.h).toBe(true); expect(r.v).toBe(true);
    // en diagonal (45°) no se toca
    expect(alinear90({ x: 5, y: 5 }, { x: 0, y: 0 }, null).p).toEqual({ x: 5, y: 5 });
  });
  it('enderezar: un cuadrilátero torcido queda rectángulo; los arcos no se tocan', () => {
    const v = [{ x: -20, y: -12.6 }, { x: 20.1, y: -12.4 }, { x: 20.3, y: 12.5, b: 0.2 }, { x: -20.2, y: 12.4 }];
    const n = enderezarSilueta(v);
    expect(n).toBeGreaterThan(0);
    expect(v[0].y).toBeCloseTo(v[1].y, 9);                          // abajo, horizontal
    expect(v[3].x).toBeCloseTo(v[0].x, 9);                          // izquierda, vertical
    expect(v[2].b).toBe(0.2);
  });
});
