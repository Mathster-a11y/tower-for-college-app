import { describe, expect, it } from 'vitest';
import { ejemploGuia } from './modelo';
import { areaSilueta, type Punto, type Vertice } from './silueta';
import { circulo, elipse, rectangulo, suavizarAnillo, empalme } from './contorno';
import { arcoEntre, cadenas, caminoDe, combaDe, curvasDePlanta, direccionTramo, faltan, masCercano, porQueNo, puntoTramo, resolver, unirAlContorno, type Condicion, type Curva, type Solucion } from './tangencias';

const T = (curva: Curva, cerca: Punto = { x: 0, y: 0 }): Condicion => ({ k: 'tangente', curva, cerca });
const uno = (v: Vertice[], id = 'a') => { const c = cadenas(v, true, id, id, 'losa'); expect(c.length).toBe(1); return c[0]; };
const circ = (x: number, y: number, r: number, id = 'a') => uno(circulo(x, y, r), id);
const guia = (x: number, y: number, dx: number, dy: number, id: string): Curva => ({ id, nombre: id, de: 'guia', tramos: [{ lado: 0, k: 'recta', a: { x, y }, b: { x: x + dx, y: y + dy }, inf: true }] });
/** comprueba la solución por su cuenta: cada toque está en la curva y ahí tienen la misma dirección */
const peor = (s: Solucion) => Math.max(...s.toques.map(q => {
  const sobre = s.t === 'recta' ? Math.abs((q.p.x - s.p.x) * s.u.y - (q.p.y - s.p.y) * s.u.x) : Math.abs(Math.hypot(q.p.x - s.c.x, q.p.y - s.c.y) - s.r);
  if (!q.curva) return sobre;
  const tr = q.curva.tramos[q.tramo!], d = direccionTramo(tr, q.t!), en = tr.k === 'recta' && tr.inf ? 0 : Math.hypot(puntoTramo(tr, q.t!).x - q.p.x, puntoTramo(tr, q.t!).y - q.p.y);
  const u = s.t === 'recta' ? s.u : { x: -(q.p.y - s.c.y) / s.r, y: (q.p.x - s.c.x) / s.r };
  return Math.max(sobre, en, Math.abs(d.x * u.y - d.y * u.x));
}));
let sem = 7; const al = (a: number, b: number) => { sem = (sem * 16807) % 2147483647; return a + ((b - a) * sem) / 2147483647; };
const bahia = suavizarAnillo([{ x: 0, y: -4 }, { x: 6, y: -4.6 }, { x: 9, y: -1 }, { x: 5.6, y: 0.7 }, { x: 8, y: 4 }, { x: 2, y: 5 }, { x: -2, y: 1 }]);

describe('tangencias: rectas', () => {
  it('dos círculos: 4, 2 o ninguna, siempre', () => {
    for (let k = 0; k < 100; k++) {
      const r1 = al(0.5, 5), r2 = al(0.5, 5), x = al(-12, 12), y = al(-12, 12), d = Math.hypot(x, y);
      if (Math.abs(d - r1 - r2) < 0.02 || Math.abs(d - Math.abs(r1 - r2)) < 0.02) continue;
      const s = resolver('recta', [T(circ(0, 0, r1)), T(circ(x, y, r2, 'b'))]);
      expect(s.length, `${r1} ${r2} ${x} ${y}`).toBe(d > r1 + r2 ? 4 : d > Math.abs(r1 - r2) ? 2 : 0);
      s.forEach(q => expect(peor(q)).toBeLessThan(1e-6));
    }
  });
  it('círculos iguales y alineados: los contactos caen en los cuadrantes, donde se juntan los arcos', () => {
    const s = resolver('recta', [T(circ(0, 0, 2)), T(circ(10, 0, 2, 'b'))]);
    expect(s.length).toBe(4);
    expect(s.filter(q => q.t === 'recta' && Math.abs(q.u.y) < 1e-9).length).toBe(2);
  });
  it('desde un punto: 2 afuera, ninguna adentro, 1 si está sobre la curva', () => {
    const e = uno(elipse(0, 0, 5, 3));
    const f = resolver('recta', [T(e), { k: 'punto', p: { x: 9, y: 2 } }]);
    expect(f.length).toBe(2); f.forEach(q => expect(peor(q)).toBeLessThan(1e-6));
    expect(resolver('recta', [T(e), { k: 'punto', p: { x: 1, y: 1 } }])).toEqual([]);
    expect(porQueNo('recta', [T(e), { k: 'punto', p: { x: 1, y: 1 } }])).toMatch(/adentro/);
    const en = resolver('recta', [T(e), { k: 'punto', p: { x: 5, y: 0 } }]);
    expect(en.length).toBe(1); expect(en[0].t === 'recta' && Math.abs(en[0].u.x)).toBeLessThan(1e-6);
  });
  it('una losa con entrante y una elipse: 6 rectas; la primera es la más cercana a donde se tocó', () => {
    const A = uno(bahia), B = uno(elipse(16, 1, 2.6, 4), 'b');
    const s = resolver('recta', [T(A, { x: 3, y: 5 }), T(B, { x: 16, y: 5 })]);
    expect(s.length).toBe(6); s.forEach(q => expect(peor(q)).toBeLessThan(1e-6));
    expect(s[0].toques.every(q => q.p.y > 3)).toBe(true);
  });
  it('con una dirección, y con el contacto fijo', () => {
    const e = uno(elipse(0, 0, 5, 3));
    const s = resolver('recta', [T(e), { k: 'direccion', ang: 30 }]);
    expect(s.length).toBe(2); s.forEach(q => expect(peor(q)).toBeLessThan(1e-9));
    const m = masCercano(e, { x: 4, y: 4 }), con: Condicion = { k: 'contacto', c: m };
    expect(faltan('recta', [con])).toBe(0);
    expect(resolver('recta', [con]).length).toBe(1);
  });
  it('si no toca el arco, busca en su prolongación y lo dice', () => {
    const cuarto = cadenas([{ x: 3, y: 0, b: Math.SQRT2 - 1 }, { x: 0, y: 3 }, { x: 0, y: 0 }], true, 'c', 'c', 'losa').find(c => c.tramos[0].k === 'arco')!;
    const s = resolver('recta', [T(cuarto), { k: 'punto', p: { x: -8, y: -8 } }]);
    expect(s.length).toBe(2); expect(s.every(q => q.fuera)).toBe(true);
  });
});

describe('tangencias: círculos', () => {
  it('tres círculos separados: 8', () => {
    const s = resolver('circulo', [T(circ(0, 0, 2)), T(circ(8, 0.8, 2.6, 'b')), T(circ(3.6, 6.6, 1.5, 'c'))]);
    expect(s.length).toBe(8); s.forEach(q => { expect(q.toques.length).toBe(3); expect(peor(q)).toBeLessThan(1e-6); });
  });
  it('tres rectas: el inscripto y los tres de afuera', () => {
    const s = resolver('circulo', [T(guia(0, 0, 1, 0, 'a')), T(guia(0, 0, 0, 1, 'b')), T(guia(4, 0, -4, 3, 'c'))]);
    expect(s.map(q => q.t === 'circulo' && +q.r.toFixed(5)).sort((a, b) => +a - +b)).toEqual([1, 2, 3, 6]);
  });
  it('dos rectas y un radio: cuatro; dos círculos y un radio: ocho', () => {
    expect(resolver('circulo', [T(guia(0, 0, 1, 0, 'a')), T(guia(0, 0, 0, 1, 'b')), { k: 'radio', r: 2 }]).length).toBe(4);
    const s = resolver('circulo', [T(circ(0, 0, 2)), T(circ(7, 0, 1, 'b')), { k: 'radio', r: 6 }]);
    expect(s.length).toBe(8); s.forEach(q => { expect(q.t === 'circulo' && q.r).toBeCloseTo(6, 9); expect(peor(q)).toBeLessThan(1e-6); });
  });
  it('dos curvas y un punto; una curva y dos puntos; tres puntos; dos puntos y un radio', () => {
    const A = uno(bahia), B = uno(elipse(16, 1, 2.6, 4), 'b'), P = { x: 12, y: -6 };
    const s = resolver('circulo', [T(A), T(B), { k: 'punto', p: P }]);
    expect(s.length).toBeGreaterThanOrEqual(4); s.forEach(q => expect(peor(q)).toBeLessThan(1e-6));
    expect(resolver('circulo', [T(circ(0, 0, 2)), { k: 'punto', p: { x: 5, y: 0 } }, { k: 'punto', p: { x: 5, y: 3 } }]).length).toBe(2);
    expect(resolver('circulo', [{ k: 'punto', p: { x: 1, y: 0 } }, { k: 'punto', p: { x: 0, y: 1 } }, { k: 'punto', p: { x: -1, y: 0 } }]).length).toBe(1);
    expect(resolver('circulo', [{ k: 'punto', p: { x: 0, y: 0 } }, { k: 'punto', p: { x: 2, y: 0 } }, { k: 'radio', r: 2 }]).length).toBe(2);
    expect(resolver('circulo', [{ k: 'punto', p: { x: 0, y: 0 } }, { k: 'punto', p: { x: 9, y: 0 } }, { k: 'radio', r: 2 }])).toEqual([]);
  });
  it('el contacto fijo vale por dos', () => {
    const A = circ(0, 0, 2), con: Condicion = { k: 'contacto', c: masCercano(A, { x: 3, y: 0 }) };
    expect(faltan('circulo', [con])).toBe(1);
    const s = resolver('circulo', [con, T(circ(10, 0, 3, 'b'))]);
    expect(s.length).toBe(2);
    expect(s.map(q => q.t === 'circulo' && +q.r.toFixed(6)).sort()).toEqual([2.5, 5.5]);
  });
  it('curvas libres al azar: no se pierde ninguna solución (mismo resultado con el triple de detalle)', () => {
    for (let k = 0; k < 10; k++) {
      const N = 5 + Math.floor(al(0, 4)), g = uno(suavizarAnillo(Array.from({ length: N }, (_, i) => { const w = (2 * Math.PI * i) / N, r = al(2, 7); return { x: r * Math.cos(w), y: r * Math.sin(w) }; }))), h = uno(elipse(al(9, 15), al(-6, 6), al(1, 4), al(1, 4)), 'b');
      for (const [f, x] of [['recta', []], ['circulo', [{ k: 'radio', r: al(1, 8) }]], ['circulo', [{ k: 'punto', p: { x: al(-9, 16), y: al(8, 12) } }]]] as ['recta' | 'circulo', Condicion[]][]) {
        const s = resolver(f, [T(g), T(h), ...x]);
        expect(s.length, `${k} ${f}`).toBe(resolver(f, [T(g), T(h), ...x], 12).length); s.forEach(q => expect(peor(q)).toBeLessThan(1e-5));
      }
    }
  });
  it('las soluciones salen rápido, para verlas mientras se mueve el cursor', () => {
    const A = uno(bahia), B = uno(elipse(16, 1, 2.6, 4), 'b'), C = uno(elipse(8, 14, 5, 3), 'c'), t0 = performance.now();
    const s = resolver('circulo', [T(A), T(B), T(C)]);
    expect(performance.now() - t0).toBeLessThan(1500);
    expect(s.length).toBeGreaterThanOrEqual(8); s.forEach(q => expect(peor(q)).toBeLessThan(1e-6));
  });
});

describe('tangencias: cómo queda', () => {
  it('el arco entre los contactos: el corto y el otro', () => {
    const s = resolver('circulo', [T(circ(0, 0, 2)), T(circ(8, 0, 2, 'b')), { k: 'radio', r: 5 }])[0];
    const a = arcoEntre(s)!, b = arcoEntre(s, true)!;
    expect(Math.abs(a[0].b!)).toBeLessThanOrEqual(1); expect(Math.sign(a[0].b!)).toBe(-Math.sign(b[0].b!));
    expect(Math.atan(Math.abs(a[0].b!)) + Math.atan(Math.abs(b[0].b!))).toBeCloseTo(Math.PI / 2, 6);
    expect(combaDe({ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }, 1)).toBeCloseTo(Math.SQRT2 - 1, 9);
    expect(caminoDe(s, 'entero')!.cerrado).toBe(true);
  });
  it('un círculo entre dos lados de la losa la redondea igual que «empalme»', () => {
    const v = rectangulo(0, 0, 20, 16), cs = cadenas(v, true, 'losa', 'la losa', 'losa');
    expect(cs.length).toBe(4);
    const s = resolver('circulo', [T(cs[0], { x: 9, y: -8 }), T(cs[1], { x: 10, y: -7 }), { k: 'radio', r: 3 }]);
    expect(s.length).toBe(1);
    const u = unirAlContorno(v, s[0]); expect(Array.isArray(u)).toBe(true);
    const e = empalme(v, 1, 3) as Vertice[];
    expect(areaSilueta((u as Vertice[][])[0])).toBeCloseTo(areaSilueta(e), 3);
  });
  it('la recta que cierra una entrante: el contorno queda sin la bahía y sin quiebres', () => {
    const A = uno(bahia, 'losa'), s = resolver('recta', [T(A, { x: 9, y: -1 }), T(A, { x: 8, y: 4 })]);
    expect(s.length).toBeGreaterThanOrEqual(1); expect(peor(s[0])).toBeLessThan(1e-6);
    const u = unirAlContorno(bahia, s[0]) as Vertice[][]; expect(Array.isArray(u)).toBe(true);
    expect(areaSilueta(u[0])).toBeGreaterThan(areaSilueta(bahia) + 2);
    expect(cadenas(u[0], true, 'x', 'x', 'losa').length).toBe(1);
  });
  it('una recta que dejaría una punta no se puede unir', () => {
    const v = circulo(0, 0, 5), A = uno(v), s = resolver('recta', [T(A), { k: 'punto', p: { x: 9, y: 0 } }])[0];
    expect(unirAlContorno(v, s)).toHaveProperty('error');
  });
  it('las curvas de la planta de la guía: losa, muros, guías y caminos', () => {
    const p = ejemploGuia(); p.guias = [{ id: 'L1', t: 'recta', p: { x: 0, y: 0 }, ang: 90, eje: 'A' }]; p.caminos = [{ id: 'c1', nombre: 'uno', v: [{ x: 0, y: 0 }, { x: 5, y: 0 }], cerrado: false }];
    const cs = curvasDePlanta(p, p.niveles.findIndex(n => n.nombre === 'PB'));
    expect(new Set(cs.map(c => c.de))).toEqual(new Set(['losa', 'muro', 'guia', 'camino']));
    expect(cs.find(c => c.de === 'guia')!.nombre).toBe('el eje A');
    expect(cs.filter(c => c.de === 'losa').length).toBe(4);
  });
});
