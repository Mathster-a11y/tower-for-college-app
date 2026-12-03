import { describe, expect, it } from 'vitest';
import { ejemploPlanta34 } from './ejemplo34';
import { baricentroPieza, centroLosa, distanciaAlCentro } from './distanciaCentro';
import type { Proyecto } from './modelo';

describe('distancia de una pieza al centro de la losa', () => {
  const p = ejemploPlanta34(), iPB = p.niveles.findIndex(n => n.cota === 0);
  it('la losa del ejemplo de 34 pisos está (casi) centrada en el origen', () => {
    const O = centroLosa(p, iPB);
    expect(Math.abs(O.x)).toBeLessThan(0.5); expect(Math.abs(O.y)).toBeLessThan(0.5);
  });
  it('T1 (M1 a M4): Δx, Δy, r y θ antihorario desde +x, desde el centro de la losa', () => {
    const d = distanciaAlCentro(p, 'M1', 'A', iPB)!, O = centroLosa(p, iPB);
    expect(d.pieza).toBe('T1'); expect([...d.muros].sort()).toEqual(['M1', 'M2', 'M3', 'M4']);
    expect(d.dx).toBeCloseTo(d.G.x - O.x, 9); expect(d.dy).toBeCloseTo(d.G.y - O.y, 9);
    expect(d.r).toBeCloseTo(Math.hypot(d.dx, d.dy), 9);
    expect(d.theta).toBeCloseTo((((Math.atan2(d.dy, d.dx) * 180) / Math.PI) + 360) % 360, 6);
  });
  it('cualquier muro de la pieza da el mismo baricentro; con el viento B, la pieza B', () => {
    const a = baricentroPieza(p, 'M1', 'A')!, b = baricentroPieza(p, 'M4', 'A')!, c = baricentroPieza(p, 'M1', 'B')!;
    expect(b.G).toEqual(a.G); expect(c.pieza).toBe(p.muros.find(m => m.id === 'M1')!.piezaB);
  });
  it('θ entre 0° y 360° (abajo a la derecha, cerca de 360°)', () => {
    const q: Proyecto = { ...p, muros: [{ ...p.muros[0], id: 'X', piezaA: '', x: 4, y: -0.5, dir: 'Y' }] };
    const d = distanciaAlCentro(q, 'X', 'A', iPB)!;
    expect(d.sinPieza).toBe(true); expect(d.theta).toBeGreaterThan(270); expect(d.theta).toBeLessThan(360);
  });
  it('el centro es el de la losa, no el origen: una losa corrida corre O', () => {
    const q: Proyecto = { ...p, niveles: p.niveles.map(n => ({ ...n, silueta: [{ x: 10, y: 0 }, { x: 30, y: 0 }, { x: 30, y: 10 }, { x: 10, y: 10 }] })) };
    const O = centroLosa(q, iPB);
    expect(O.x).toBeCloseTo(20, 6); expect(O.y).toBeCloseTo(5, 6);
  });
  it('hasta los ejes de simetría (el origen, como la planilla) y el muro solo', () => {
    const d = distanciaAlCentro(p, 'M1', 'A', iPB, { centro: 'simetria' })!;
    expect(d.O).toEqual({ x: 0, y: 0 });
    expect(d.dx).toBeCloseTo(-5.4, 6); expect(d.dy).toBeCloseTo(3.605, 6);
    // el muro solo: M1 está a y = 9 (su baricentro), no en el de la pieza T1
    const m = distanciaAlCentro(p, 'M1', 'A', iPB, { centro: 'simetria', alcance: 'muro' })!;
    expect(m.muros).toEqual(['M1']); expect(m.dx).toBeCloseTo(-5.4, 6); expect(m.dy).toBeCloseTo(9, 6);
    // con la losa del 1º (esquinas redondeadas, no simétrica) O no cae en el origen; la de PB es un rectángulo centrado
    const i1 = p.niveles.findIndex(n => n.nombre === '1º');
    const l = distanciaAlCentro(p, 'M1', 'A', i1, { centro: 'losa' })!;
    expect(Math.hypot(l.O.x, l.O.y)).toBeGreaterThan(0.05);
    const l0 = distanciaAlCentro(p, 'M1', 'A', iPB, { centro: 'losa' })!;
    expect(Math.hypot(l0.O.x, l0.O.y)).toBeLessThan(1e-6);
  });
});
