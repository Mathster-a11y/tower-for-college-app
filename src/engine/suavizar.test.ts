import { describe, expect, it } from 'vitest';
import { aspereza, radioMinimo, suavizar, uniones, type Suave } from './suavizar';
import { circulo, empalme, rectangulo } from './contorno';
import { curvaturaTramo, masCercano, puntoTramo, tramosDeContorno, type Curva } from './tangencias';
import { areaSilueta, type Vertice } from './silueta';

/** un rectángulo de 20 × 12 con esquinas de radio 3 */
const redondeado = () => { let v: Vertice[] = rectangulo(0, 0, 20, 12); for (const i of [6, 4, 2, 0]) { const r = empalme(v, i / 2, 3); if ('error' in r) throw new Error(r.error); v = r; } return v; };
const comoCurva = (v: Vertice[], cerrado = true): Curva => ({ id: '', nombre: '', de: 'camino', tramos: tramosDeContorno(v, cerrado) });
/** lo más lejos que está una de la otra, para los dos lados */
const separacion = (a: Vertice[], b: Vertice[], cerrado = true) => Math.max(...[[a, b], [b, a]].map(([p, q]) => { const c = comoCurva(q, cerrado); return Math.max(...tramosDeContorno(p, cerrado).flatMap(T => [0.1, 0.3, 0.5, 0.7, 0.9].map(t => masCercano(c, puntoTramo(T, t)).d))); }));
const bien = (r: Suave | { error: string }): Suave => { if ('error' in r) throw new Error(r.error); return r; };

describe('suavizar', () => {
  const v = redondeado();
  it('encuentra los saltos y los quiebres', () => {
    expect(uniones(v, true).map(u => [u.quiebre, +u.salto.toFixed(4)])).toEqual(Array(8).fill([false, 0.3333]));
    expect(uniones(rectangulo(0, 0, 8, 6), true).every(u => u.quiebre)).toBe(true); expect(uniones(circulo(0, 0, 5), true)).toEqual([]);
  });
  it('en las uniones: no quedan saltos, no se corre más que el tope y lo demás sigue recto', () => {
    for (const tope of [0.01, 0.05, 0.2, 1]) {
      const r = bien(suavizar(v, true, { modo: 'uniones', tope }));
      expect(uniones(r.v, true)).toEqual([]); expect(r.hechas).toBe(8); expect(r.desvio).toBeLessThanOrEqual(tope + 1e-9); expect(separacion(v, r.v)).toBeLessThan(tope + 1e-3);
      if (tope < 0.02) { const rectos = tramosDeContorno(r.v).filter(T => T.k === 'recta').length, arcos = tramosDeContorno(r.v).filter(T => T.k === 'arco').length; expect([rectos, arcos]).toEqual([4, 4]); }
      expect(Math.sign(areaSilueta(r.v))).toBe(Math.sign(areaSilueta(v)));
    }
  });
  it('redondea solo los quiebres elegidos', () => {
    const q = rectangulo(0, 0, 8, 6) as Vertice[], r = bien(suavizar(q, true, { modo: 'uniones', tope: 0.4, cuales: u => u.i === 1 }));
    const u = uniones(r.v, true); expect(u.length).toBe(3); expect(u.every(x => x.quiebre)).toBe(true); expect(separacion(q, r.v)).toBeLessThan(0.41); expect(radioMinimo(r.v, true)).toBeGreaterThan(0.4);
    expect(suavizar(q, true, { modo: 'uniones', tope: 0.4 })).toHaveProperty('error');
  });
  it('toda la curva: un dibujo con ondas queda parejo y dentro del tope; los quiebres que se dejan no se mueven', () => {
    const ondas: Vertice[] = circulo(0, 0, 10).length ? Array.from({ length: 24 }, (_, i) => { const w = (i * Math.PI) / 12, r = 10 + (i % 2 ? 0.12 : -0.12); return { x: r * Math.cos(w), y: r * Math.sin(w), b: 0.0655 }; }) : [];
    const r = bien(suavizar(ondas, true, { modo: 'toda', tope: 0.3, cuales: () => true }));
    expect(uniones(r.v, true)).toEqual([]); expect(r.desvio).toBeLessThanOrEqual(0.3); expect(separacion(ondas, r.v)).toBeLessThan(0.31); expect(radioMinimo(r.v, true)).toBeGreaterThan(7);
    const mixto: Vertice[] = [{ x: 0, y: 0 }, { x: 12, y: 0 }, { x: 12, y: 4, b: Math.SQRT2 - 1 }, { x: 8, y: 8 }, { x: 0, y: 8 }], s = bien(suavizar(mixto, true, { modo: 'toda', tope: 0.25 }));
    const fijos = uniones(mixto, true).filter(u => u.quiebre), qs = uniones(s.v, true); expect(qs.length).toBe(fijos.length); fijos.forEach(f => expect(qs.some(x => Math.hypot(x.p.x - f.p.x, x.p.y - f.p.y) < 1e-6)).toBe(true));
  });
  it('toda la curva rápido, y mejor que antes', () => {
    const v = redondeado(), t0 = performance.now(), r = bien(suavizar(v, true, { modo: 'toda', tope: 0.2 })); expect(performance.now() - t0).toBeLessThan(900);
    expect(aspereza(tramosDeContorno(r.v), true)).toBeLessThan(0.5 * aspereza(tramosDeContorno(v), true)); expect(separacion(v, r.v)).toBeLessThan(0.21);
  });
  it('un camino abierto conserva sus puntas', () => {
    const c: Vertice[] = [{ x: 0, y: 0 }, { x: 5, y: 0, b: Math.SQRT2 - 1 }, { x: 8, y: 3 }, { x: 8, y: 9 }];
    for (const modo of ['uniones', 'toda'] as const) {
      const r = bien(suavizar(c, false, { modo, tope: 0.15 })), f = r.v[r.v.length - 1];
      expect([r.v[0].x, r.v[0].y, f.x, f.y]).toEqual([0, 0, 8, 9]); expect(uniones(r.v, false)).toEqual([]); expect(separacion(c, r.v, false)).toBeLessThan(0.16);
      const T = tramosDeContorno(r.v, false); T.slice(1).forEach((t, i) => expect(Math.abs(curvaturaTramo(t, 0) - curvaturaTramo(T[i], 1))).toBeLessThan(0.003));
    }
  });
  it('lo que ya es parejo lo dice', () => { for (const modo of ['uniones', 'toda'] as const) expect(suavizar(circulo(0, 0, 5), true, { modo, tope: 0.2 })).toHaveProperty('error'); });
});
