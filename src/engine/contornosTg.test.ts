import { describe, expect, it } from 'vitest';
import { apoyo, circunscripto, correa, desdeContorno, inscripto, leerPorTangentes, porTangentes, type CirculoTg } from './contornosTg';
import { direccionTramo, masCercano, puntoTramo, tramosDeContorno, type Curva } from './tangencias';
import { circulo, elipse, rectangulo, suavizarAnillo } from './contorno';
import { areaSilueta, type Punto, type Vertice } from './silueta';
import { ejemploGuia } from './modelo';
import { perfilDeMuro } from './perfil';

const K = (v: Vertice[], cerrado = true): Curva => ({ id: '', nombre: '', de: 'camino', tramos: tramosDeContorno(v, cerrado) });
const bien = <T,>(r: T | { error: string }): T => { if ((r as { error?: string }).error) throw new Error((r as { error: string }).error); return r as T; };
/** quiebres (en grados) mayores que 0,2 */
const quiebres = (v: Vertice[]) => { const T = tramosDeContorno(v); return T.filter((t, i) => { const a = direccionTramo(T[(i - 1 + T.length) % T.length], 1), b = direccionTramo(t, 0); return a.x * b.x + a.y * b.y < Math.cos((0.2 * Math.PI) / 180); }).length; };
const pts = (c: Curva, n = 40) => c.tramos.flatMap(t => Array.from({ length: n }, (_, i) => puntoTramo(t, i / n)));
/** cuánto sale p del contorno convexo (antihorario): positivo, afuera */
const afuera = (v: Vertice[], p: Punto) => { const m = masCercano(K(v), p), T = K(v).tramos[m.tramo], u = direccionTramo(T, m.t); return Math.sign(-(u.x * (p.y - m.p.y) - u.y * (p.x - m.p.x))) * m.d; };
let sem = 5; const al = (a: number, b: number) => { sem = (sem * 16807) % 2147483647; return a + ((b - a) * sem) / 2147483647; };

describe('correa', () => {
  it('dos círculos: largo exacto, sin quiebres', () => {
    const v = bien(correa([K(circulo(0, 0, 3)), K(circulo(10, 0, 3))])); expect(areaSilueta(v)).toBeCloseTo(60 + 9 * Math.PI, 1); expect(quiebres(v)).toBe(0); expect(v.length).toBeLessThanOrEqual(6);
    expect(Math.abs(areaSilueta(bien(correa([K(circulo(0, 0, 3))], 1))))).toBeCloseTo(16 * Math.PI, 0);
  });
  it('círculos, rectángulos y curvas al azar: todo queda adentro y nada sobra', () => {
    for (let k = 0; k < 40; k++) {
      const cs = Array.from({ length: 2 + (k % 4) }, (_, i) => { const x = al(-15, 15), y = al(-12, 12); return K(i % 3 === 0 ? circulo(x, y, al(0.5, 4)) : i % 3 === 1 ? rectangulo(x, y, al(0.4, 6), al(0.4, 6)) : suavizarAnillo([{ x, y }, { x: x + al(2, 5), y: y + 1 }, { x: x + 3, y: y + al(3, 6) }, { x: x - 1, y: y + 3 }])); });
      for (const sep of [0, 0.6]) {
        const v = bien(correa(cs, sep)); expect(areaSilueta(v)).toBeGreaterThan(0); if (sep) expect(quiebres(v)).toBe(0);
        const d = cs.flatMap(c => pts(c, 24)).map(p => afuera(v, p)); expect(Math.max(...d)).toBeLessThan(-sep + 2e-3);
        // cada lado curvo está a «sep» de alguna forma
        K(v).tramos.filter(t => t.k !== 'recta').forEach(t => { for (const s of [0.2, 0.5, 0.8]) expect(Math.min(...cs.map(c => masCercano(c, puntoTramo(t, s)).d))).toBeLessThan(sep + 3e-3); });
        expect(Math.min(...K(v).tramos.map(t => { const a = direccionTramo(t, 0), b = direccionTramo(t, 1); return a.x * b.y - a.y * b.x + (a.x * b.x + a.y * b.y < 0 ? 9 : 0); }))).toBeGreaterThan(-1e-3);
      }
    }
  });
  it('una forma con entrante: la salva con una recta', () => {
    const v = bien(correa([K(suavizarAnillo([{ x: 0, y: 0 }, { x: 5, y: 2 }, { x: 10, y: 0 }, { x: 10, y: 8 }, { x: 0, y: 8 }]))])); expect(K(v).tramos.some(t => t.k === 'recta')).toBe(true); expect(quiebres(v)).toBe(0);
  });
});
describe('curva cerrada por tangentes', () => {
  const c = { v: [{ x: 0, y: 0 }, { x: 12, y: -2 }, { x: 15, y: 7 }, { x: 5, y: 12 }, { x: 4, y: 6 }], s: [0.5, 0.4, 0.5, 0.6, 0.5], k: 0.6 };
  it('apoya en cada lado, sin quiebres; mover un vértice cambia solo tres lados', () => {
    const v = porTangentes(c); expect(quiebres(v)).toBe(0);
    c.v.forEach((a, i) => { const b = c.v[(i + 1) % 5], q = apoyo(c, i), u = direccionTramo(K(v).tramos[i], 0); expect(masCercano(K(v), q).d).toBeLessThan(1e-5); expect(Math.abs(u.x * (b.y - a.y) - u.y * (b.x - a.x)) / Math.hypot(b.x - a.x, b.y - a.y)).toBeLessThan(1e-4); });
    const w = porTangentes({ ...c, v: c.v.map((q, i) => (i === 1 ? { x: 14, y: -4 } : q)) }); expect(v.filter((q, i) => JSON.stringify(q) !== JSON.stringify(w[i])).length).toBe(3);
  });
  it('se reconoce después de guardada', () => {
    const r = leerPorTangentes(porTangentes(c))!; expect(r.k).toBeCloseTo(0.6, 3); r.v.forEach((q, i) => { expect(q.x).toBeCloseTo(c.v[i].x, 2); expect(r.s[i]).toBeCloseTo(c.s[i], 3); });
    expect(leerPorTangentes(elipse(0, 0, 9, 5))?.v.length ?? 4).toBe(4); expect(leerPorTangentes(rectangulo(0, 0, 4, 4))).toBeNull(); expect(leerPorTangentes(suavizarAnillo(c.v))).toBeNull();
  });
});
describe('polígono desde un contorno', () => {
  it('rectángulo, círculo, elipse y una losa ondulada: queda cerca de lo que había, sin quiebres', () => {
    expect(desdeContorno(rectangulo(0, 0, 8, 6))!.v.length).toBe(4); expect(desdeContorno(rectangulo(0, 0, 8, 6))!.s).toEqual([0.5, 0.5, 0.5, 0.5]);
    for (const [v, tol] of [[circulo(0, 0, 5), 0.3], [elipse(0, 0, 9, 5), 0.6], [suavizarAnillo([{ x: -11, y: -8 }, { x: 2, y: -10 }, { x: 12, y: -7 }, { x: 8.5, y: 1 }, { x: 12, y: 8 }, { x: 0, y: 10 }, { x: -11, y: 8 }]), 1.2]] as [Vertice[], number][]) {
      const c = desdeContorno(v)!, w = porTangentes(c); expect(quiebres(w)).toBe(0); expect(c.v.length).toBeLessThan(14); expect(Math.max(...pts(K(w), 20).map(p => masCercano(K(v), p).d))).toBeLessThan(tol);
    }
  });
});
describe('círculos inscripto y circunscripto', () => {
  const ins = (v: Vertice[], o: Vertice[][] = []): CirculoTg => bien(inscripto(tramosDeContorno(v), o.map(q => tramosDeContorno(q))));
  it('casos exactos', () => {
    const r = ins(rectangulo(0, 0, 20, 12)); expect(r.r).toBeCloseTo(6, 5); expect(r.c.x).toBeCloseTo(0, 3); expect(r.toques.length).toBe(2);
    const t = ins([{ x: 0, y: 0 }, { x: 6, y: 0 }, { x: 0, y: 8 }]); expect(t.r).toBeCloseTo(2, 5); expect(t.c.x).toBeCloseTo(2, 5); expect(t.toques.length).toBe(3);
    expect(ins(circulo(3, 2, 5)).r).toBeCloseTo(5, 5); expect(ins(elipse(0, 0, 9, 5)).r).toBeCloseTo(5, 2);
    const e = bien(circunscripto([K(rectangulo(1, 2, 8, 6))])); expect(e.r).toBeCloseTo(5, 5); expect(e.c.x).toBeCloseTo(1, 5);
    const d = bien(circunscripto([K(circulo(0, 0, 1)), K(circulo(10, 0, 3))])); expect(d.r).toBeCloseTo(7, 5); expect(d.c.x).toBeCloseTo(6, 5); expect(d.toques.length).toBe(2);
    expect(bien(circunscripto([K(circulo(4, 4, 3))])).r).toBeCloseTo(3, 5);
  });
  it('formas al azar: entra justo, y ningún centro cercano da algo mejor', () => {
    for (let k = 0; k < 25; k++) {
      const v = suavizarAnillo(Array.from({ length: 5 + (k % 4) }, (_, i) => { const w = (i * 2 * Math.PI) / (5 + (k % 4)), r = al(4, 12); return { x: r * Math.cos(w), y: r * Math.sin(w) }; })), c = K(v), r = ins(v), f = (q: Punto) => masCercano(c, q).d;
      expect(f(r.c)).toBeCloseTo(r.r, 4); for (let i = 0; i < 12; i++) { const w = (i * Math.PI) / 6, h = i % 2 ? 0.02 : 0.5; expect(f({ x: r.c.x + h * Math.cos(w), y: r.c.y + h * Math.sin(w) })).toBeLessThan(r.r + 1e-5); }
      const e = bien(circunscripto([c])), g = (q: Punto) => Math.max(...pts(c, 60).map(p => Math.hypot(p.x - q.x, p.y - q.y)));
      expect(g(e.c)).toBeLessThan(e.r + 1e-5); expect(g(e.c)).toBeGreaterThan(e.r - 2e-3); expect(e.toques.length).toBeGreaterThanOrEqual(2); for (let i = 0; i < 8; i++) expect(g({ x: e.c.x + 0.05 * Math.cos(i), y: e.c.y + 0.05 * Math.sin(i) })).toBeGreaterThan(e.r - 2e-3);
    }
  });
  it('esquiva el núcleo y los muros', () => {
    const r = ins(rectangulo(0, 0, 20, 12), [rectangulo(0, 0, 4, 4)]); expect(r.r).toBeCloseTo(4, 4); expect(Math.hypot(Math.max(0, Math.abs(r.c.x) - 2), Math.max(0, Math.abs(r.c.y) - 2))).toBeGreaterThan(r.r - 1e-4);
    const p = ejemploGuia(), t0 = performance.now(), o = ins(rectangulo(0, 0, 20, 16), p.muros.map(m => perfilDeMuro(m).v)); expect(o.r).toBeGreaterThan(1.5); expect(performance.now() - t0).toBeLessThan(700);
  });
});
