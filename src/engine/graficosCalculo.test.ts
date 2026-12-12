import { describe, expect, it } from 'vitest';
import { formaModo, perfilPresion } from './graficosCalculo';
import { presionPlatea } from './fundaciones';
import type { Modo } from './fem/pseudo3d';

const modo = (forma: number[], dominante: Modo['dominante']): Modo => ({ omega: 1, f: 0.16, T: 6.3, forma, dominante, participacion: { x: 0, y: 0, giro: 0 } });

describe('gráficos de cálculo · forma de un modo de vibrar', () => {
  it('normaliza el mayor componente a 1, con la base fija en cero', () => {
    // dos pisos, modo en x: [ux, uy, θ] por piso
    const f = formaModo(modo([0.5, 0, 0, 2, 0, 0], 'x'), [3, 6], [1, 1], [1, 1]);
    expect(f.z).toEqual([0, 3, 6]);
    expect(f.ux).toEqual([0, 0.25, 1]);
    expect(f.uy.every(v => v === 0)).toBe(true);
    expect(f.arriba).toEqual({ ux: 1, uy: 0, th: 0 });
  });
  it('el dominante queda positivo arriba aunque el autovector venga al revés', () => {
    const f = formaModo(modo([0, -1, 0, 0, -3, 0], 'y'), [3, 6], [1, 1], [1, 1]);
    expect(f.uy[2]).toBeCloseTo(1);
    expect(f.uy[1]).toBeCloseTo(1 / 3);
  });
  it('el giro se compara con los corrimientos por el radio de giro de la losa', () => {
    // r = √(I/m) = 10 m: un giro de 0,1 rad equivale a 1 m de corrimiento, contra 0,5 m en x
    const f = formaModo(modo([0.5, 0, 0.1], 'giro'), [3], [2], [200]);
    expect(f.giro[1]).toBeCloseTo(1);
    expect(f.ux[1]).toBeCloseTo(0.5);
    expect(f.arriba.th).toBeCloseTo(0.1);
  });
});

describe('gráficos de cálculo · perfil de presiones bajo la platea', () => {
  it('con la resultante en el núcleo central, un trapecio con el máximo a sotavento', () => {
    const c = presionPlatea(1000, 1000, 20, 10);              // e = 1 m < b/6
    const p = perfilPresion(c, 20);
    expect(p).toEqual([{ x: -10, s: c.sMin }, { x: 10, s: c.sMax }]);
    expect(c.sMax).toBeGreaterThan(c.sMin);
  });
  it('con contacto parcial, un triángulo de largo «contacto» desde el borde', () => {
    const c = presionPlatea(1000, 5000, 20, 10);              // e = 5 m > b/6
    const p = perfilPresion(c, 20);
    expect(c.parcial).toBe(true);
    expect(p[0]).toEqual({ x: 10 - c.contacto, s: 0 });
    expect(p[1].x).toBe(10);
  });
  it('si vuelca no hay perfil', () => {
    expect(perfilPresion(presionPlatea(1000, 20000, 20, 10), 20)).toEqual([]);
  });
});
