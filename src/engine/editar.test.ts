import { describe, expect, it } from 'vitest';
import { alargar, estirarPunta, unir } from './editar';
import type { Muro, Proyecto } from './modelo';
import { seguirUniones } from './seguirUniones';

const muro = (o: Partial<Muro> = {}): Muro => ({ id: 'M1', dir: 'X', x: 0, y: 0, largo: 6, espesor: 0.3, llega: true, areaInf: 10, piezaA: '', piezaB: '', pegadoA: '', pegadoB: '', ...o } as Muro);
const puerta = { s: 1, ancho: 0.9, desde: 0, alto: 2.1 };
const ini = (m: Muro) => (m.dir === 'X' ? m.x : m.y) - m.largo / 2, fin = (m: Muro) => (m.dir === 'X' ? m.x : m.y) + m.largo / 2;

describe('estirar un muro desde la punta', () => {
  it('la otra punta no se mueve', () => {
    const a = estirarPunta(muro(), 1, 5); expect(ini(a)).toBeCloseTo(-3); expect(fin(a)).toBeCloseTo(5);
    const b = estirarPunta(muro({ dir: 'Y' }), 0, -4.2); expect(ini(b)).toBeCloseTo(-4.2); expect(fin(b)).toBeCloseTo(3);
  });
  it('las dos por igual', () => { const a = estirarPunta(muro({ x: 1 }), 1, 6, true); expect(a.x).toBeCloseTo(1); expect(a.largo).toBeCloseTo(10); });
  it('no se da vuelta ni queda sin largo', () => { const a = estirarPunta(muro(), 1, -8); expect(ini(a)).toBeCloseTo(-3); expect(a.largo).toBeCloseTo(0.2); });
  it('la puerta queda en su lugar y el muro no la pasa por encima', () => {
    const m = muro({ aberturas: [puerta] }), a = estirarPunta(m, 1, 8);
    expect(a.x + a.aberturas![0].s).toBeCloseTo(1);
    const b = estirarPunta(m, 1, 0); expect(fin(b)).toBeCloseTo(1.55); expect(b.x + b.aberturas![0].s).toBeCloseTo(1);
  });
  it('alargar, unir y seguir una unión tampoco corren las puertas', () => {
    const p = { muros: [muro({ aberturas: [puerta] }), muro({ id: 'M2', x: 5, largo: 4, aberturas: [{ ...puerta, s: 0 }] })], grupos: [] } as unknown as Proyecto;
    expect(unir(p, 'M1', 'M2')).toBeNull();
    expect(p.muros[0].aberturas!.map(o => +(p.muros[0].x + o.s).toFixed(3))).toEqual([1, 5]);
    expect(alargar(p, 'M1', { x: -3, y: 0 }, { x: -4, y: 0 })).toBeNull();
    expect(p.muros[0].aberturas!.map(o => +(p.muros[0].x + o.s).toFixed(3))).toEqual([1, 5]);
    const antes = [muro({ aberturas: [puerta] }), muro({ id: 'A', dir: 'Y', x: 3, largo: 5 })], des = structuredClone(antes); des[1].x = 4;
    expect(seguirUniones(antes, des, new Set(['A']))).toEqual(['M1']);
    expect(des[0].x + des[0].aberturas![0].s).toBeCloseTo(1);
  });
});
