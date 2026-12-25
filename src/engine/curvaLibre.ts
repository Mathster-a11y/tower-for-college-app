/**
 * Curva libre tangente a otras dos (pedido del usuario, 25/12): una Bézier que sale de la curva A y llega a la curva B
 * sin quiebre, y que se corrige sin perder la tangencia. Las puntas solo corren sobre su curva y la manija de cada punta
 * solo se alarga o se acorta sobre la tangente (o se da vuelta); los puntos del medio son libres.
 */
import type { Punto, Vertice } from './silueta';
import { direccionTramo, masCercano, puntoTramo, tramosDeContorno, type Contacto, type Curva } from './tangencias';

type P = Punto;
const mas = (a: P, b: P, k = 1): P => ({ x: a.x + b.x * k, y: a.y + b.y * k });
const me = (a: P, b: P): P => ({ x: a.x - b.x, y: a.y - b.y });
const po = (a: P, b: P) => a.x * b.x + a.y * b.y;
const cr = (a: P, b: P) => a.x * b.y - a.y * b.x;
const H = (a: P) => Math.hypot(a.x, a.y);
const r4 = (v: number) => Math.round(v * 1e4) / 1e4;
/** largo mínimo de una manija (m) */
export const MANIJA_MIN = 0.05;

/** una punta: el contacto, el sentido en que se recorre la curva ahí (1: el de la curva) y el largo de la manija */
export interface Punta { c: Contacto; s: 1 | -1; l: number }
/** un punto del medio: posición, dirección (unitaria) y largo de las manijas que llegan y salen */
export interface Medio { p: P; u: P; l0: number; l1: number }
export interface CurvaLibre { a: Punta; m: Medio[]; b: Punta }
export type Cual = 'a' | 'b' | number;

export const dirPunta = (e: Punta): P => { const d = direccionTramo(e.c.curva.tramos[e.c.tramo], e.c.t); return { x: d.x * e.s, y: d.y * e.s }; };
interface Nodo { p: P; u: P; l0: number; l1: number }
export const nodos = (c: CurvaLibre): Nodo[] => [{ p: c.a.c.p, u: dirPunta(c.a), l0: 0, l1: c.a.l }, ...c.m, { p: c.b.c.p, u: dirPunta(c.b), l0: c.b.l, l1: 0 }];
/** los lados como Bézier */
export const lados = (c: CurvaLibre): [P, P, P, P][] => { const n = nodos(c); return n.slice(1).map((b, i) => [n[i].p, mas(n[i].p, n[i].u, n[i].l1), mas(b.p, b.u, -b.l0), b.p]); };
const enBez = (b: [P, P, P, P], t: number): P => puntoTramo({ lado: 0, k: 'bez', p: b }, t);
/** los vértices del camino (para guardar o dibujar) */
export function verticesDe(c: CurvaLibre): Vertice[] {
  const L = lados(c), red = (q: P) => ({ x: r4(q.x), y: r4(q.y) });
  return [...L.map(b => ({ ...red(b[0]), c1: red(b[1]), c2: red(b[2]) })), red(L[L.length - 1][3])];
}
/** largo, radio más chico y energía de doblado (cuanto menos, más pareja) */
export function medidas(c: CurvaLibre): { L: number; rMin: number; E: number } {
  let L = 0, k2 = 0, kM = 0;
  lados(c).forEach(b => { for (let i = 0; i < 40; i++) {
    const t = (i + 0.5) / 40, u = 1 - t, d = (f: 'x' | 'y') => 3 * (u * u * (b[1][f] - b[0][f]) + 2 * u * t * (b[2][f] - b[1][f]) + t * t * (b[3][f] - b[2][f])), e = (f: 'x' | 'y') => 6 * (u * (b[2][f] - 2 * b[1][f] + b[0][f]) + t * (b[3][f] - 2 * b[2][f] + b[1][f]));
    const v = { x: d('x'), y: d('y') }, h = Math.max(H(v), 1e-9), k = Math.abs(cr(v, { x: e('x'), y: e('y') })) / h ** 3, ds = h / 40;
    L += ds; k2 += k * k * ds; kM = Math.max(kM, k);
  } });
  return { L, rMin: kM > 1e-6 ? 1 / kM : Infinity, E: k2 * L };
}

/** la curva de arranque entre dos contactos: de los cuatro sentidos posibles, el que menos dobla */
export function curvaEntre(a: Contacto, b: Contacto): CurvaLibre | null {
  const D = H(me(b.p, a.p)); if (D < 0.1) return null;
  let m: { c: CurvaLibre; E: number } | null = null;
  for (const sa of [1, -1] as const) for (const sb of [1, -1] as const) for (const k of [0.34, 0.42, 0.55, 0.7]) {
    const c: CurvaLibre = { a: { c: a, s: sa, l: D * k }, m: [], b: { c: b, s: sb, l: D * k } }, E = medidas(c).E;
    if (!m || E < m.E - 1e-9) m = { c, E };
  }
  return m!.c;
}

/** corre una punta sobre su curva, o un punto del medio a cualquier lado */
export function mover(c: CurvaLibre, k: Cual, q: P): CurvaLibre {
  if (typeof k === 'number') return { ...c, m: c.m.map((n, i) => (i === k ? { ...n, p: { x: q.x, y: q.y } } : n)) };
  const e = c[k], n = masCercano(e.c.curva, q), otro = k === 'a' ? (c.m[0]?.p ?? c.b.c.p) : (c.m[c.m.length - 1]?.p ?? c.a.c.p);
  const d0 = H(me(e.c.p, otro)), d1 = H(me(n.p, otro));
  if (d1 < 0.05) return c;
  // la manija acompaña a la distancia: la curva conserva su aire al correr la punta
  return { ...c, [k]: { ...e, c: n, l: Math.max(MANIJA_MIN, d0 > 1e-6 ? e.l * (d1 / d0) : e.l) } };
}
/** corre una manija: en las puntas, solo sobre la tangente (al pasar para el otro lado, la curva sale al revés) */
export function moverManija(c: CurvaLibre, k: Cual, lado: 0 | 1, q: P): CurvaLibre {
  if (typeof k === 'number') {
    return { ...c, m: c.m.map((n, i) => {
      if (i !== k) return n;
      const d = lado ? me(q, n.p) : me(n.p, q), l = H(d); if (l < MANIJA_MIN) return n;
      return { ...n, u: { x: d.x / l, y: d.y / l }, ...(lado ? { l1: l } : { l0: l }) };
    }) };
  }
  const e = c[k], u = dirPunta(e), x = po(k === 'a' ? me(q, e.c.p) : me(e.c.p, q), u);
  return { ...c, [k]: { ...e, s: (x < 0 ? -e.s : e.s) as 1 | -1, l: Math.max(MANIJA_MIN, Math.abs(x)) } };
}
export const darVuelta = (c: CurvaLibre, k: 'a' | 'b'): CurvaLibre => ({ ...c, [k]: { ...c[k], s: -c[k].s as 1 | -1 } });

/** el lugar de la curva más cercano a q */
export function cercaDe(c: CurvaLibre, q: P): { i: number; t: number; d: number } {
  const n = masCercano({ id: '', nombre: '', de: 'camino', tramos: lados(c).map((p, lado) => ({ lado, k: 'bez' as const, p })) }, q);
  return { i: n.tramo, t: n.t, d: n.d };
}
/** agrega un punto en el lado i, sin cambiar la forma */
export function partir(c: CurvaLibre, i: number, t: number): CurvaLibre {
  const b = lados(c)[i], x = Math.max(0.05, Math.min(0.95, t)), mez = (p: P, q: P) => mas(p, me(q, p), x);
  const a1 = mez(b[0], b[1]), m = mez(b[1], b[2]), b2 = mez(b[2], b[3]), a2 = mez(a1, m), b1 = mez(m, b2), p = enBez(b, x), d = me(b1, a2), h = H(d);
  if (h < 1e-6) return c;
  const n: Medio = { p, u: { x: d.x / h, y: d.y / h }, l0: H(me(p, a2)), l1: H(me(b1, p)) }, out: CurvaLibre = { a: { ...c.a }, m: c.m.map(z => ({ ...z })), b: { ...c.b } };
  if (i === 0) out.a.l = H(me(a1, b[0])); else out.m[i - 1].l1 = H(me(a1, b[0]));
  if (i === c.m.length) out.b.l = H(me(b[3], b2)); else out.m[i].l0 = H(me(b[3], b2));
  out.m.splice(i, 0, n);
  return out;
}
/** saca un punto del medio: las manijas vecinas se estiran para cubrir su lado */
export function sacar(c: CurvaLibre, i: number): CurvaLibre {
  const n = nodos(c), k = i + 1, d0 = H(me(n[k].p, n[k - 1].p)) || 1, d1 = H(me(n[k + 1].p, n[k].p)) || 1, D = H(me(n[k + 1].p, n[k - 1].p));
  const out: CurvaLibre = { a: { ...c.a }, m: c.m.map(z => ({ ...z })), b: { ...c.b } }, f0 = Math.max(1, D / d0), f1 = Math.max(1, D / d1);
  if (i === 0) out.a.l *= f0; else out.m[i - 1].l1 *= f0;
  if (i === c.m.length - 1) out.b.l *= f1; else out.m[i + 1].l0 *= f1;
  out.m.splice(i, 1);
  return out;
}
/** la misma curva con las curvas de apoyo como están ahora (null si alguna ya no está) */
export function reapoyar(c: CurvaLibre, curvas: Curva[]): CurvaLibre | null {
  const e = (x: Punta): Punta | null => { const z = curvas.find(k => k.id === x.c.curva.id); if (!z) return null; const u = dirPunta(x), n = masCercano(z, x.c.p), p: Punta = { ...x, c: n }; return po(dirPunta(p), u) < 0 ? { ...p, s: -p.s as 1 | -1 } : p; };
  const a = e(c.a), b = e(c.b); return a && b ? { ...c, a, b } : null;
}

/** la curva libre de unos vértices guardados, apoyada en dos contactos (null: tiene un quiebre o un lado que no es Bézier) */
export function leerLibre(v: Vertice[], a: Contacto, b: Contacto): CurvaLibre | null {
  const T = tramosDeContorno(v, false), n = v.length - 1, m: Medio[] = [];
  if (n < 1 || v.slice(0, -1).some(q => !q.c1 || !q.c2)) return null;
  for (let i = 1; i < n; i++) {
    const p = { x: v[i].x, y: v[i].y }, d0 = me(p, v[i - 1].c2!), d1 = me(v[i].c1!, p), l0 = H(d0), l1 = H(d1);
    if (l0 < 1e-6 || l1 < 1e-6 || po(d0, d1) / (l0 * l1) < 0.999) return null;        // un quiebre en el medio: no es una de estas
    m.push({ p, u: { x: d1.x / l1, y: d1.y / l1 }, l0, l1 });
  }
  const s = (c: Contacto, u: P) => (po(direccionTramo(c.curva.tramos[c.tramo], c.t), u) < 0 ? -1 : 1);
  return { a: { c: a, s: s(a, direccionTramo(T[0], 0)), l: Math.max(MANIJA_MIN, H(me(v[0].c1!, v[0]))) }, m, b: { c: b, s: s(b, direccionTramo(T[n - 1], 1)), l: Math.max(MANIJA_MIN, H(me(v[n], v[n - 1].c2!))) } };
}

/**
 * reconoce una curva libre en un camino (o en el eje de un muro) ya guardado, para volver a abrirla: sus dos puntas están
 * sobre otras curvas y salen tangentes. Si las curvas de apoyo cambiaron y las puntas quedaron cerca (1 m, 25°), la
 * vuelve a apoyar y lo avisa con «corrida».
 */
export function reconocer(v: Vertice[], cerrado: boolean, curvas: Curva[]): { c: CurvaLibre; corrida: boolean } | null {
  if (cerrado || v.length < 2 || v.length > 12 || v.slice(0, -1).some(q => !q.c1 || !q.c2)) return null;
  const T = tramosDeContorno(v, false), n = v.length - 1;
  const busca = (p: P, u: P): { c: Contacto; s: 1 | -1; d: number } | null => {
    let m: { c: Contacto; s: 1 | -1; d: number } | null = null;
    for (const k of curvas) { const z = masCercano(k, p); if (z.d > 1) continue; const w = direccionTramo(z.curva.tramos[z.tramo], z.t), co = po(w, u), pena = z.d + Math.abs(cr(w, u)); if (Math.abs(co) > Math.cos((25 * Math.PI) / 180) && (!m || pena < m.d)) m = { c: z, s: co < 0 ? -1 : 1, d: pena }; }
    return m;
  };
  const a = busca(v[0], direccionTramo(T[0], 0)), b = busca(v[n], direccionTramo(T[n - 1], 1));
  if (!a || !b) return null;
  const c = leerLibre(v, a.c, b.c);
  return c && { c, corrida: Math.max(a.d, b.d) > 0.004 };
}
