import { describe, expect, it } from 'vitest';
import { conFlecha, conicaV, conLargo, corteTangentes, isosceles, leerConica, medidasConica, nombreConica, problemaConica, type Conica } from './conicas';
import { curvaturaTramo, direccionTramo, puntoTramo, tramosDeContorno } from './tangencias';
import type { Punto } from './silueta';

const pts = (c: Conica, n = 12): Punto[] => tramosDeContorno(conicaV(c), false).flatMap(T => Array.from({ length: n + 1 }, (_, i) => puntoTramo(T, i / n)));
let sem = 9; const al = (a: number, b: number) => { sem = (sem * 16807) % 2147483647; return a + ((b - a) * sem) / 2147483647; };

describe('cónicas y catenaria', () => {
  it('círculo, parábola, elipse e hipérbola: las Bézier están sobre la curva exacta', () => {
    const w = Math.SQRT1_2, circ: Conica = { a: { x: 5, y: 0 }, v: { x: 5, y: 5 }, b: { x: 0, y: 5 }, rho: w / (1 + w) };
    pts(circ).forEach(p => expect(Math.hypot(p.x, p.y)).toBeCloseTo(5, 3)); expect(nombreConica(circ)).toBe('arco de círculo');
    // y = x² / 4 entre −6 y 6: V en (0; −9)
    const par: Conica = { a: { x: -6, y: 9 }, v: { x: 0, y: -9 }, b: { x: 6, y: 9 }, rho: 0.5 }; pts(par).forEach(p => expect(p.y).toBeCloseTo((p.x * p.x) / 4, 2)); expect(medidasConica(par).flecha).toBeCloseTo(9, 6); expect(nombreConica(par)).toBe('parábola');
    // un cuarto de elipse de 10 × 4
    pts({ a: { x: 10, y: 0 }, v: { x: 10, y: 4 }, b: { x: 0, y: 4 }, rho: w / (1 + w) }).forEach(p => expect(Math.abs((p.x / 10) ** 2 + (p.y / 4) ** 2 - 1)).toBeLessThan(6e-4));
    // hipérbola x·y = 4 entre (1; 4) y (4; 1): V en (1,6; 1,6)
    const h: Conica = { a: { x: 1, y: 4 }, v: { x: 1.6, y: 1.6 }, b: { x: 4, y: 1 }, rho: 0 }; h.rho = (2.5 - 2) / (2.5 - 1.6); pts(h).forEach(p => expect(p.x * p.y).toBeCloseTo(4, 2)); expect(nombreConica(h)).toBe('hipérbola');
  });
  it('catenaria: la ecuación, el largo y hacia dónde cuelga, también inclinada', () => {
    const a = 3, y = (x: number) => a * Math.cosh(x / a), x0 = -4, x1 = 6, s = (x: number) => Math.sinh(x / a);
    for (const g of [0, 1, 2.5]) for (const esp of [1, -1]) {
      const R = (q: Punto): Punto => ({ x: q.x * Math.cos(g) - q.y * esp * Math.sin(g), y: q.x * Math.sin(g) + q.y * esp * Math.cos(g) }), A = { x: x0, y: y(x0) }, B = { x: x1, y: y(x1) }, V = corteTangentes(A, { x: 1, y: s(x0) }, B, { x: 1, y: s(x1) })!, c: Conica = { a: R(A), b: R(B), v: R(V), rho: 0.5, cat: true };
      const inv = (q: Punto): Punto => ({ x: q.x * Math.cos(g) + q.y * Math.sin(g), y: esp * (-q.x * Math.sin(g) + q.y * Math.cos(g)) });
      pts(c).map(inv).forEach(p => expect(p.y).toBeCloseTo(y(p.x), 2)); const m = medidasConica(c); expect(m.largo).toBeCloseTo(a * (s(x1) - s(x0)), 5);
      const e = R({ x: 0, y: 1 }); expect(Math.abs(m.eje!.x * e.x + m.eje!.y * e.y)).toBeCloseTo(1, 6);
      expect(leerConica(conicaV(c))?.cat).toBe(true);
    }
  });
  it('al azar: tangente en las puntas, sin quiebres, y se vuelve a reconocer', () => {
    let n = 0; for (let k = 0; k < 300; k++) {
      const c: Conica = { a: { x: al(-9, 9), y: al(-9, 9) }, b: { x: al(-9, 9), y: al(-9, 9) }, v: { x: al(-14, 14), y: al(-14, 14) }, rho: al(0.12, 0.88), ...(k % 3 ? {} : { cat: true }) }; if (problemaConica(c)) continue;
      const D = Math.hypot(c.a.x - c.b.x, c.a.y - c.b.y), h = Math.abs((c.b.x - c.a.x) * (c.v.y - c.a.y) - (c.b.y - c.a.y) * (c.v.x - c.a.x)) / D; if (D < 1 || h < 0.3 || h > 6 * D) continue; n++;
      const T = tramosDeContorno(conicaV(c), false); T.slice(1).forEach((t, i) => { const a = direccionTramo(T[i], 1), b = direccionTramo(t, 0); expect(a.x * b.x + a.y * b.y).toBeGreaterThan(0.99999); const x = curvaturaTramo(T[i], 1), y = curvaturaTramo(t, 0); expect(Math.sign(x)).toBe(Math.sign(y)); });
      const u = direccionTramo(T[0], 0); expect(Math.abs(u.x * (c.v.y - c.a.y) - u.y * (c.v.x - c.a.x)) / Math.hypot(c.v.x - c.a.x, c.v.y - c.a.y)).toBeLessThan(1e-3);
      const r = leerConica(conicaV(c)); expect(r, JSON.stringify(c)).not.toBeNull(); expect(Math.hypot(r!.v.x - c.v.x, r!.v.y - c.v.y)).toBeLessThan(0.02 * D); if (!c.cat && !r!.cat) expect(r!.rho).toBeCloseTo(c.rho, 2);
    }
    expect(n).toBeGreaterThan(150);
  });
  it('por flecha y por largo', () => {
    for (const cat of [false, true]) { const c: Conica = { a: { x: 0, y: 0 }, b: { x: 10, y: 0 }, v: { x: 4, y: 5 }, rho: 0.4, cat }; expect(medidasConica(conFlecha(c, 3)).flecha).toBeCloseTo(3, 6); expect(medidasConica(conLargo(c, 14)!).largo).toBeCloseTo(14, 5); expect(conLargo(c, 9)).toBeNull(); }
  });
  it('dónde se cortan las tangentes', () => {
    const v = isosceles({ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 8, y: 6 })!; expect(Math.hypot(v.x - 8, v.y - 6)).toBeCloseTo(v.y, 9); expect(isosceles({ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 8, y: 0 })).toBeNull(); expect(corteTangentes({ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 5, y: 0 }, { x: 0, y: 1 })).toBeNull();
  });
});
