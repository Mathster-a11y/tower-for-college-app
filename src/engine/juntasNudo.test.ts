import { describe, expect, it } from 'vitest';
import type { Muro } from './modelo';
import { detectarJuntas, huellasLimpias, areaPoligono, propiedadesPoligonos } from './juntas';
import { union, interseccion } from './poligonos';
import { seccionReal } from './seccionPieza';

const mk = (id: string, dir: 'X' | 'Y', x: number, y: number, largo: number, e: number): Muro => ({ id, dir, x, y, largo, espesor: e, llega: true, areaInf: 0, piezaA: '', pegadoA: '', piezaB: '', pegadoB: '' });
const geo = (q: { x: number; y: number }[]) => [q.map(p => [p.x, p.y] as [number, number])];
const areaMP = (mp: [number, number][][][]) => mp.reduce((s, pg) => s + pg.reduce((t, r, i) => t + (i ? -1 : 1) * Math.abs(areaPoligono(r.map(([x, y]) => ({ x, y })))), 0), 0);

function revisar(ms: Muro[]) {
  const h = huellasLimpias(ms, detectarJuntas(ms));
  const pols = ms.flatMap(m => h.get(m.id) ?? []);
  const suma = pols.reduce((s, q) => s + Math.abs(areaPoligono(q)), 0);
  const uni = areaMP(union(...(pols.map(geo) as [ReturnType<typeof geo>])) as unknown as [number, number][][][]);
  let doble = 0;
  for (let i = 0; i < pols.length; i++) for (let j = i + 1; j < pols.length; j++) doble += areaMP(interseccion(geo(pols[i]), geo(pols[j])) as unknown as [number, number][][][]);
  return { h, pols, suma, uni, doble };
}

describe('nudos de tres o más muros', () => {
  it('cruz de cuatro muros de espesores distintos: sin pedazos contados dos veces ni huecos', () => {
    const ms = [mk('A', 'X', 2, 0, 4, 0.5), mk('B', 'Y', 0, 2, 4, 0.2), mk('C', 'X', -2, 0, 4, 0.3), mk('D', 'Y', 0, -2, 4, 0.2)];
    const r = revisar(ms);
    expect(r.doble).toBeLessThan(1e-9);
    expect(r.suma).toBeCloseTo(r.uni, 9);
    // la unión de las huellas es la de los rectángulos enteros (la sección real)
    expect(r.uni).toBeCloseTo(seccionReal(ms)?.A ?? r.uni, 6);
    // el nudo es de A (el más grueso, perpendicular al viento A)
    expect(r.h.get('A')!.length).toBe(2);
  });
  it('T de tres muros (dos en línea y uno que llega): el que llega se corta en la cara del más grueso', () => {
    const ms = [mk('A', 'X', 2, 0, 4, 0.5), mk('C', 'X', -2, 0, 4, 0.5), mk('B', 'Y', 0, 2, 4, 0.2)];
    const r = revisar(ms);
    expect(r.doble).toBeLessThan(1e-9);
    expect(r.suma).toBeCloseTo(r.uni, 9);
    const yB = r.h.get('B')![0].map(p => p.y);
    expect(Math.min(...yB)).toBeCloseTo(0.25, 9);
  });
  it('el J de la pieza no cambia (la sección es la misma, solo se reparte bien entre los muros)', () => {
    const ms = [mk('A', 'X', 2, 0, 4, 0.5), mk('B', 'Y', 0, 2, 4, 0.2), mk('C', 'X', -2, 0, 4, 0.3), mk('D', 'Y', 0, -2, 4, 0.2)];
    const r = revisar(ms), k = propiedadesPoligonos(r.pols), s = seccionReal(ms);
    if (s) { expect(k.Jx).toBeCloseTo(s.Jx, 6); expect(k.Jy).toBeCloseTo(s.Jy, 6); }
    expect(k.A).toBeCloseTo(r.uni, 9);
  });
  it('una L de dos muros sigue igual que antes', () => {
    const ms = [mk('A', 'X', 1.5, 0, 3, 0.5), mk('B', 'Y', 0, 1.5, 3, 0.2)];
    const r = revisar(ms);
    expect(r.doble).toBeLessThan(1e-9);
    expect(r.suma).toBeCloseTo(r.uni, 9);
  });
});
