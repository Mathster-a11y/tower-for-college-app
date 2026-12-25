import { describe, expect, it } from 'vitest';
import { cercaDe, curvaEntre, curvaturaPunta, darVuelta, dirPunta, emparejar, lados, medidas, mover, moverManija, partir, reapoyar, reconocer, sacar, trio, verticesDe, type CurvaLibre } from './curvaLibre';
import { curvasParaIman, imanTangente, rotuloIman } from './imanTangente';
import { cadenas, curvaturaTramo, direccionTramo, masCercano, puntoTramo, tramosDeContorno, unirPieza, type Curva } from './tangencias';
import { circulo, rectangulo, suavizarAnillo } from './contorno';
import { areaSilueta, type Punto, type Vertice } from './silueta';
import { ejemploGuia } from './modelo';

const uno = (v: Vertice[], id: string): Curva => cadenas(v, true, id, id, 'camino')[0];
const A = uno(circulo(0, 0, 3), 'A'), B = uno(suavizarAnillo([{ x: 10, y: 4 }, { x: 14, y: 5 }, { x: 15, y: 9 }, { x: 11, y: 10 }]), 'B');
/** lo más que se aparta de ser tangente en las puntas, medido sobre los vértices guardados */
const falla = (c: CurvaLibre, a = A, b = B) => {
  const v = verticesDe(c), T = tramosDeContorno(v, false), n = T.length;
  return Math.max(...([[a, v[0], direccionTramo(T[0], 0)], [b, v[v.length - 1], direccionTramo(T[n - 1], 1)]] as [Curva, Punto, Punto][]).map(([k, p, u]) => { const m = masCercano(k, p), d = direccionTramo(k.tramos[m.tramo], m.t); return Math.max(m.d, Math.abs(d.x * u.y - d.y * u.x)); }));
};
let sem = 11; const al = (a: number, b: number) => { sem = (sem * 16807) % 2147483647; return a + ((b - a) * sem) / 2147483647; };

describe('curva libre entre dos curvas', () => {
  const c0 = curvaEntre(masCercano(A, { x: 0, y: 3 }), masCercano(B, { x: 11, y: 10 }))!;
  it('sale tangente y sigue tangente con cualquier corrección', () => {
    expect(falla(c0)).toBeLessThan(1e-3);
    let c = c0;
    for (let k = 0; k < 400; k++) {
      const q = { x: al(-6, 20), y: al(-6, 16) }, que = Math.floor(al(0, 7));
      if (que === 0) c = mover(c, 'a', q); else if (que === 1) c = mover(c, 'b', q);
      else if (que === 2) c = moverManija(c, 'a', 1, q); else if (que === 3) c = moverManija(c, 'b', 0, q);
      else if (que === 4) c = darVuelta(c, 'a');
      else if (que === 5) { if (c.m.length < 4) { const z = cercaDe(c, q); c = partir(c, z.i, z.t); } else c = sacar(c, Math.floor(al(0, c.m.length))); }
      else if (c.m.length) { const i = Math.floor(al(0, c.m.length)); c = al(0, 1) < 0.5 ? mover(c, i, q) : moverManija(c, i, al(0, 1) < 0.5 ? 0 : 1, q); }
      // (guardado a 0,1 mm, una manija corta gira hasta 0,1 mm / largo)
      expect(falla(c)).toBeLessThan(Math.max(1e-3, 1.5e-4 / Math.min(c.a.l, c.b.l)));
    }
  });
  it('agregar un punto no cambia la forma', () => {
    const c = partir(c0, 0, 0.37), L = lados(c0)[0];
    for (let i = 0; i <= 20; i++) expect(cercaDe(c, puntoTramo({ lado: 0, k: 'bez', p: L }, i / 20)).d).toBeLessThan(1e-6);
    expect(medidas(c).L).toBeCloseTo(medidas(c0).L, 3);
    expect(sacar(c, 0).m.length).toBe(0);
  });
  it('la manija que pasa para el otro lado da vuelta la salida', () => {
    const u = dirPunta(c0.a), c = moverManija(c0, 'a', 1, { x: c0.a.c.p.x - u.x * 2, y: c0.a.c.p.y - u.y * 2 });
    expect(c.a.s).toBe(-c0.a.s); expect(c.a.l).toBeCloseTo(2, 9);
  });
  it('se reconoce después de guardada, también si la curva de apoyo se movió', () => {
    const c = mover(partir(c0, 0, 0.5), 0, { x: 5, y: 8 }), r = reconocer(verticesDe(c), false, [A, B])!;
    expect(r.corrida).toBe(false); expect(r.c.a.c.curva.id).toBe('A:0'); expect(r.c.m.length).toBe(1); expect(r.c.a.l).toBeCloseTo(c.a.l, 3);
    const A2 = uno(circulo(0.2, 0.1, 3), 'A'), r2 = reconocer(verticesDe(c), false, [A2, B])!;
    expect(r2.corrida).toBe(true); expect(falla(r2.c, A2)).toBeLessThan(1e-3);
    expect(falla(reapoyar(c, [A2, B])!, A2)).toBeLessThan(1e-3); expect(reapoyar(c, [A2])).toBeNull();
    expect(reconocer(rectangulo(0, 0, 4, 4), true, [A, B])).toBeNull();
    expect(reconocer([{ x: 30, y: 30, c1: { x: 31, y: 30 }, c2: { x: 32, y: 31 } }, { x: 33, y: 31 }], false, [A, B])).toBeNull();
  });
  it('pasa a ser parte del borde, en los dos sentidos, sin quiebres', () => {
    const v = circulo(0, 0, 6), k = uno(v, 'losa');
    for (const [p, q] of [[{ x: 6, y: 1 }, { x: -1, y: 6 }], [{ x: -1, y: 6 }, { x: 6, y: 1 }]]) {
      const c = curvaEntre(masCercano(k, p), masCercano(k, q))!, r = unirPieza(v, c.a.c, c.b.c, [{ v: verticesDe(c), sa: c.a.s, sb: c.b.s }]);
      expect(Array.isArray(r), JSON.stringify(r)).toBe(true);
      const w = (r as Vertice[][])[0];
      expect(cadenas(w, true, 'x', 'x', 'losa').length).toBe(1);
      expect(Math.sign(areaSilueta(w))).toBe(Math.sign(areaSilueta(v)));
    }
  });
});

describe('imán tangente y perpendicular', () => {
  const C = uno(circulo(10, 0, 3), 'la losa');
  it('desde afuera de un círculo: dos tangentes y dos perpendiculares, exactas', () => {
    const t = imanTangente([C], { x: 0, y: 0 }, { x: 9.2, y: 2.8 }, 0.5)!;
    expect(t.tipo).toBe('tangente'); expect(Math.hypot(t.p.x, t.p.y)).toBeCloseTo(Math.sqrt(91), 3); expect(t.p.x * (t.p.x - 10) + t.p.y * t.p.y).toBeCloseTo(0, 2);
    const q = imanTangente([C], { x: 0, y: 0 }, { x: 7.1, y: 0.2 }, 0.5)!;
    expect(q.tipo).toBe('perpendicular'); expect(q.p).toEqual({ x: 7, y: 0 }); expect(rotuloIman(q)).toBe('⊥ perpendicular a la losa');
    expect(imanTangente([C], { x: 0, y: 0 }, { x: 12, y: 2.3 }, 0.3)).toBeNull();
  });
  it('perpendicular a un lado recto y a una guía sin fin; nunca «tangente» a una recta', () => {
    const R = cadenas(rectangulo(0, 0, 20, 10), true, 'l', 'la losa', 'losa'), r = imanTangente(R, { x: 3, y: 0 }, { x: 3.2, y: 4.9 }, 0.4)!;
    expect(r.tipo).toBe('perpendicular'); expect(r.p).toEqual({ x: 3, y: 5 });
    const g: Curva = { id: 'g', nombre: 'la guía L1', de: 'guia', tramos: [{ lado: 0, k: 'recta', a: { x: 0, y: 0 }, b: { x: 1, y: 1 }, inf: true }] };
    const s = imanTangente([g], { x: 40, y: 0 }, { x: 20.1, y: 20 }, 0.4)!; expect(s.p.x).toBeCloseTo(20, 3); expect(s.p.y).toBeCloseTo(20, 3);
  });
  it('si el punto fijo está sobre la curva, ofrece salir tangente o perpendicular', () => {
    const t = imanTangente([C], { x: 10, y: 3 }, { x: 16, y: 3.1 }, 0.4)!; expect(t.tipo).toBe('sale tangente'); expect(t.p).toEqual({ x: 16, y: 3 });
    const n = imanTangente([C], { x: 10, y: 3 }, { x: 10.1, y: 8 }, 0.4)!; expect(n.tipo).toBe('sale perpendicular'); expect(n.p.x).toBeCloseTo(10, 4);
  });
  it('a los muros se pega por el eje', () => {
    const p = ejemploGuia(), m = p.muros.find(x => x.id === 'M1')!, c = curvasParaIman(p, 0).filter(x => x.id.startsWith('e:M1:'));
    expect(c.length).toBe(1);
    const r = imanTangente(c, { x: m.x + 4, y: m.y + 0.3 }, { x: m.x + 0.1, y: m.y + 0.2 }, 0.4)!; expect(r.p.x).toBeCloseTo(m.x, 4); expect(r.p.y).toBeCloseTo(m.y + 0.3, 4);
  });
});

describe('misma curvatura en las puntas', () => {
  const salto = (v: Vertice[]) => { const T = tramosDeContorno(v, false); return Math.max(0, ...T.slice(1).map((t, i) => Math.abs(curvaturaTramo(t, 0) - curvaturaTramo(T[i], 1)))); };
  const enPuntas = (c: CurvaLibre) => { const T = tramosDeContorno(verticesDe(c), false); return [Math.abs(curvaturaTramo(T[0], 0) - curvaturaPunta(c.a)), Math.abs(curvaturaTramo(T[T.length - 1], 1) - curvaturaPunta(c.b))]; };
  const con = (c: CurvaLibre, a = true, b = true): CurvaLibre => ({ ...c, a: { ...c.a, g2: a }, b: { ...c.b, g2: b } });
  it('siempre se logra, sin saltos en el medio, con y sin puntos libres', () => {
    for (let k = 0; k < 300; k++) {
      const c0 = curvaEntre(masCercano(A, { x: al(-6, 6), y: al(-6, 6) }), masCercano(B, { x: al(6, 20), y: al(0, 14) }))!;
      let c = emparejar(con(c0)); { const x = medidas(c), y = medidas(con(c0)); expect(x.V + 60 * x.E).toBeLessThanOrEqual(y.V + 60 * y.E + 1e-6); }
      if (k % 3 === 0) c = mover(partir(c, 0, al(0.2, 0.8)), 0, { x: al(2, 9), y: al(-3, 9) });
      const [x, y] = enPuntas(c); expect(Math.max(x, y)).toBeLessThan(2e-3); expect(salto(verticesDe(c))).toBeLessThan(5e-3 + 0.01 / medidas(c).rMin); expect(falla(c)).toBeLessThan(1e-3);
    }
  });
  it('si el lado ya tenía esa curvatura, no cambia', () => {
    const b = lados(curvaEntre(masCercano(A, { x: 0, y: 3 }), masCercano(B, { x: 11, y: 10 }))!)[0], T = { lado: 0, k: 'bez' as const, p: b }, t = trio(b, curvaturaTramo(T, 0), curvaturaTramo(T, 1));
    for (let i = 0; i <= 30; i++) { const s = i / 10, j = Math.min(2, Math.floor(s)), p = puntoTramo({ lado: 0, k: 'bez', p: t[j] }, s - j), q = puntoTramo(T, s / 3); expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeLessThan(1e-9); }
  });
  it('se vuelve a abrir con las mismas puntas, manijas y puntos', () => {
    const c0 = curvaEntre(masCercano(A, { x: 0, y: 3 }), masCercano(B, { x: 11, y: 10 }))!;
    for (const [a, b] of [[true, true], [true, false], [false, true]]) {
      const c = mover(partir(emparejar(con(c0, a, b)), 0, 0.5), 0, { x: 5, y: 8 }), r = reconocer(verticesDe(c), false, [A, B])!;
      expect([!!r.c.a.g2, !!r.c.b.g2]).toEqual([a, b]); expect(r.c.m.length).toBe(1); expect(r.c.a.l).toBeCloseTo(c.a.l, 3); expect(r.c.m[0].l1).toBeCloseTo(c.m[0].l1, 3);
    }
    // una común, aunque tenga tres lados, sigue siendo común
    const n = reconocer(verticesDe(partir(partir(c0, 0, 0.3), 1, 0.4)), false, [A, B])!; expect(n.c.a.g2).toBeFalsy(); expect(n.c.m.length).toBe(2);
  });
  it('agregar un punto casi no cambia la forma', () => {
    const peor: number[] = [];
    for (let k = 0; k < 40; k++) {
      const c = emparejar(con(curvaEntre(masCercano(A, { x: al(-6, 6), y: al(-6, 6) }), masCercano(B, { x: al(6, 20), y: al(0, 14) }))!)), d = partir(c, 0, al(0.2, 0.8)); let m = 0;
      lados(c).forEach(p => { for (let i = 0; i <= 5; i++) m = Math.max(m, cercaDe(d, puntoTramo({ lado: 0, k: 'bez', p }, i / 5)).d); });
      peor.push(m / medidas(c).L);
    }
    peor.sort((a, b) => b - a); expect(peor[0]).toBeLessThan(0.045); expect(peor[10]).toBeLessThan(0.015);
  });
});
