import { describe, expect, it } from 'vitest';
import { combinarFormas, ubicarForma, type ResultadoForma } from './formas';
import { formaLosa } from './losas';
import { areaSilueta, rectangulo, type Vertice } from './silueta';
import { ejemploGuia, type Muro } from './modelo';
import { movidosONuevos, traerAdentro, zonaComun, type Traido } from './zonaComun';
import { ejesRadiales, imanGuias, puntosNotables } from './guias';

const ok = (r: ResultadoForma | { error: string }) => { if ('error' in r) throw new Error(r.error); return r; };
const circ = (d: number, c = { x: 0, y: 0 }) => ubicarForma(formaLosa('circulo', { B: d, L: d }) as Vertice[], c);
describe('sumar y restar formas', () => {
  it('rectángulo + círculo en el borde: área exacta y el arco sigue siendo arco', () => {
    const r = ok(combinarFormas(rectangulo(20, 10), circ(6, { x: 10, y: 0 }), 'sumar'));
    expect(areaSilueta(r.v)).toBeCloseTo(200 + (Math.PI * 9) / 2, 1);
    expect(r.v.length).toBeLessThanOrEqual(8); expect(r.v.some(q => q.b)).toBe(true);
  });
  it('restar el círculo muerde el borde (arco para adentro)', () => {
    const r = ok(combinarFormas(rectangulo(20, 10), circ(6, { x: 10, y: 0 }), 'restar'));
    expect(areaSilueta(r.v)).toBeCloseTo(200 - (Math.PI * 9) / 2, 1); expect(r.v.some(q => (q.b ?? 0) < 0)).toBe(true);
  });
  it('dos rectángulos que comparten un lado se unen sin vértices de más; una L girada 30° también', () => {
    const r = ok(combinarFormas(rectangulo(10, 10), ubicarForma(rectangulo(4, 4), { x: 7, y: 0 }), 'sumar'));
    expect(r.v).toHaveLength(8); expect(areaSilueta(r.v)).toBeCloseTo(116, 3);
    const g = ok(combinarFormas(rectangulo(10, 10), ubicarForma(rectangulo(4, 4), { x: 5, y: 5 }, 30), 'sumar')); expect(areaSilueta(g.v)).toBeGreaterThan(110);
  });
  it('una Bézier cortada sigue siendo Bézier y pasa por el mismo lugar', () => {
    const v: Vertice[] = [{ x: -10, y: 0 }, { x: 10, y: 0, c1: { x: 14, y: 8 }, c2: { x: -14, y: 14 } }, { x: -10, y: 5 }];
    const r = ok(combinarFormas(v, ubicarForma(rectangulo(6, 6), { x: 10, y: 1 }), 'restar'));
    expect(r.v.some(q => q.c1)).toBe(true); expect(areaSilueta(r.v)).toBeCloseTo(r.despues, 1);
  });
  it('restar en el medio deja un hueco; lo que no se puede, lo dice', () => {
    const r = ok(combinarFormas(rectangulo(20, 10), circ(3), 'restar')); expect(r.huecos).toHaveLength(1); expect(r.v).toHaveLength(4);
    const err = (o: 'sumar' | 'restar' | 'comun', c: { x: number; y: number }) => { const q = combinarFormas(rectangulo(20, 10), circ(3, c), o); return 'error' in q ? q.error : ''; };
    expect(err('sumar', { x: 30, y: 0 })).toMatch(/no toca/); expect(err('restar', { x: 30, y: 0 })).toMatch(/no toca/); expect(err('sumar', { x: 0, y: 0 })).toMatch(/ya está adentro/);
    const p = combinarFormas(rectangulo(20, 10), rectangulo(2, 20), 'restar'); expect('error' in p && p.error).toMatch(/partida en 2/);
  });
  it('lo común', () => { expect(areaSilueta(ok(combinarFormas(rectangulo(20, 10), circ(8), 'comun')).v)).toBeCloseTo(Math.PI * 16, 1); });
});
describe('zona común a todos los pisos', () => {
  const torre = () => { const p = ejemploGuia(); p.niveles.forEach((n, k) => { n.silueta = ubicarForma(rectangulo(20, 20), { x: 0, y: 0 }, k * 3); }); return p; };
  it('en una torre que gira es más chica que la losa, y un muro de la esquina entra corriéndose lo mínimo', () => {
    const p = torre(), z = zonaComun(p); expect(z).toHaveLength(1);
    const m = p.muros[0]; Object.assign(m, { tipo: 'tabique', dir: 'X', x: 9, y: 9, largo: 2, espesor: 0.2 }); const antes = { x: m.x, y: m.y };
    const r = traerAdentro(p, [m.id]) as Traido; expect(r.ids).toEqual([m.id]);
    expect(Math.hypot(m.x, m.y)).toBeLessThan(Math.hypot(antes.x, antes.y)); expect(traerAdentro(p, [m.id])).toBeNull();
  });
  it('un muro que solo va en unos pisos usa la zona de esos pisos; uno que no entra lo dice', () => {
    const p = ejemploGuia(); p.niveles.forEach((n, k) => { n.silueta = k < 5 ? rectangulo(8, 8) : rectangulo(20, 16); });
    const m = p.muros[0]; Object.assign(m, { tipo: 'tabique', dir: 'X', x: 8, y: 0, largo: 2, espesor: 0.2, zHasta: 20 }); expect(traerAdentro(p, [m.id])).toBeNull();
    delete (m as Partial<Muro>).zHasta; expect((traerAdentro(p, [m.id]) as Traido).dx).toBeCloseTo(-5, 2);
    m.largo = 12; expect(traerAdentro(p, [m.id])).toHaveProperty('error');
  });
  it('sabe qué se movió', () => { const a = ejemploGuia(), b = ejemploGuia(); b.muros[2].x += 1; expect(movidosONuevos(a, b)).toEqual([b.muros[2].id]); });
});
describe('ejes radiales', () => {
  const gs = ejesRadiales({ c: { x: 1, y: 2 }, n: 6, inicio: 0, total: 360, radios: [3, 3], nombresRad: 'numeros', nombresCirc: 'letras' }, []);
  it('6 rayos y 2 círculos con nombre; se cruzan una sola vez cada uno', () => {
    expect(gs).toHaveLength(8); expect(gs.filter(g => g.t === 'recta').map(g => (g as { ang: number }).ang)).toEqual([0, 60, 120, 180, 240, 300]);
    expect(puntosNotables(gs).filter(x => /cruce de ejes/.test(x.t))).toHaveLength(12);
  });
  it('el imán toma los cruces y no la prolongación del rayo para el otro lado', () => {
    expect(imanGuias({ x: 4.05, y: 2.05 }, gs, 0.2)).toMatchObject({ p: { x: 4, y: 2 }, t: 'cruce de ejes A-1' });
    const uno = [gs[1]]; expect(imanGuias({ x: 1 - 2, y: 2 - 2 * Math.tan(Math.PI / 3) }, uno, 0.2)).toBeNull();
  });
});
