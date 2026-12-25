/**
 * Curva libre tangente a otras dos (pedido del usuario, 25/12): una Bézier que sale de la curva A y llega a la curva B
 * sin quiebre, y que se corrige sin perder la tangencia. Las puntas solo corren sobre su curva y la manija de cada punta
 * solo se alarga o se acorta sobre la tangente (o se da vuelta); los puntos del medio son libres.
 *
 * Con «misma curvatura» (g2) en una punta, además dobla ahí igual que la curva de apoyo. Una Bézier sola no siempre
 * alcanza, así que cada lado se guarda en tres: son los tres pedazos de un spline cúbico, que tiene justo los datos que
 * hacen falta (posición, dirección y curvatura en cada extremo) y no salta en ningún lado, tampoco en los puntos libres.
 */
import type { Punto, Vertice } from './silueta';
import { curvaturaTramo, derivada, direccionTramo, masCercano, puntoTramo, tramosDeContorno, type Contacto, type Curva } from './tangencias';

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
export interface Punta { c: Contacto; s: 1 | -1; l: number; /** misma curvatura que la curva de apoyo */ g2?: boolean }
/** un punto del medio: posición, dirección (unitaria) y largo de las manijas que llegan y salen */
export interface Medio { p: P; u: P; l0: number; l1: number }
export interface CurvaLibre { a: Punta; m: Medio[]; b: Punta }
export type Cual = 'a' | 'b' | number;

export const dirPunta = (e: Punta): P => { const d = direccionTramo(e.c.curva.tramos[e.c.tramo], e.c.t); return { x: d.x * e.s, y: d.y * e.s }; };
interface Nodo { p: P; u: P; l0: number; l1: number }
export const nodos = (c: CurvaLibre): Nodo[] => [{ p: c.a.c.p, u: dirPunta(c.a), l0: 0, l1: c.a.l }, ...c.m, { p: c.b.c.p, u: dirPunta(c.b), l0: c.b.l, l1: 0 }];
type Bz = [P, P, P, P];
const kBz = (p: Bz, t: number) => curvaturaTramo({ lado: 0, k: 'bez', p }, t);
/** la curvatura que pide la curva de apoyo en la punta, en el sentido en que se recorre */
export const curvaturaPunta = (e: Punta) => curvaturaTramo(e.c.curva.tramos[e.c.tramo], e.c.t) * e.s;
/** ¿se guarda en tríos? */
export const enTrios = (c: CurvaLibre) => !!(c.a.g2 || c.b.g2);
/** el lado con las curvaturas k0 y k1 en sus extremos: tres Bézier sin saltos de curvatura, con las mismas tangentes. Si el lado ya tenía esas curvaturas, es el mismo */
export function trio(b: Bz, k0: number, k1: number): [Bz, Bz, Bz] {
  // segunda derivada en un extremo: la del lado, con la parte que dobla cambiada por la que hace falta
  const seg = (v: P, a: P, k: number): P => { const h = H(v); if (h < 1e-9) return a; const u = { x: v.x / h, y: v.y / h }; return { x: u.x * po(a, u) - u.y * k * h * h, y: u.y * po(a, u) + u.x * k * h * h }; };
  const v0 = { x: 3 * (b[1].x - b[0].x), y: 3 * (b[1].y - b[0].y) }, v1 = { x: 3 * (b[3].x - b[2].x), y: 3 * (b[3].y - b[2].y) };
  const a0 = seg(v0, { x: 6 * (b[2].x - 2 * b[1].x + b[0].x), y: 6 * (b[2].y - 2 * b[1].y + b[0].y) }, k0), a1 = seg(v1, { x: 6 * (b[3].x - 2 * b[2].x + b[1].x), y: 6 * (b[3].y - 2 * b[2].y + b[1].y) }, k1);
  const c = (f: (k: 'x' | 'y') => number): P => ({ x: f('x'), y: f('y') });
  const q1 = mas(b[0], v0, 1 / 9), q2 = c(k => 2 * q1[k] - b[0][k] + a0[k] / 54), r2 = mas(b[3], v1, -1 / 9), r1 = c(k => 2 * r2[k] - b[3][k] + a1[k] / 54);
  const d2 = c(k => 2 * q2[k] - q1[k]), d3 = c(k => 2 * r1[k] - r2[k]), m1 = c(k => (2 * d2[k] + d3[k]) / 3), m2 = c(k => (d2[k] + 2 * d3[k]) / 3), j1 = c(k => (q2[k] + m1[k]) / 2), j2 = c(k => (m2[k] + r1[k]) / 2);
  return [[b[0], q1, q2, j1], [j1, m1, m2, j2], [j2, r1, r2, b[3]]];
}
/** los lados como Bézier (de a tres por lado con «misma curvatura») */
export const lados = (c: CurvaLibre): Bz[] => {
  const L = simples(c); if (!enTrios(c)) return L;
  const k = [c.a.g2 ? curvaturaPunta(c.a) : kBz(L[0], 0), ...c.m.map((_, i) => (kBz(L[i], 1) + kBz(L[i + 1], 0)) / 2), c.b.g2 ? curvaturaPunta(c.b) : kBz(L[L.length - 1], 1)];
  return L.flatMap((b, i) => trio(b, k[i], k[i + 1]));
};
/** un solo tramo por lado: puntas y manijas tal cual */
const simples = (c: CurvaLibre): Bz[] => { const n = nodos(c); return n.slice(1).map((b, i) => [n[i].p, mas(n[i].p, n[i].u, n[i].l1), mas(b.p, b.u, -b.l0), b.p]); };
/** los vértices del camino (para guardar o dibujar) */
export function verticesDe(c: CurvaLibre): Vertice[] {
  const L = lados(c), r = enTrios(c) ? (v: number) => Math.round(v * 1e6) / 1e6 : r4, red = (q: P) => ({ x: r(q.x), y: r(q.y) });
  return [...L.map(b => ({ ...red(b[0]), c1: red(b[1]), c2: red(b[2]) })), red(L[L.length - 1][3])];
}
/** largo, radio más chico y energía de doblado (cuanto menos, más pareja) */
export function medidas(c: CurvaLibre): { L: number; rMin: number; E: number; /** cuánto cambia la curvatura a lo largo */ V: number } {
  let L = 0, k2 = 0, kM = 0, kv = 0;
  lados(c).forEach(b => { for (let i = 0; i < 40; i++) {
    const t = (i + 0.5) / 40, u = 1 - t, d = (f: 'x' | 'y') => 3 * (u * u * (b[1][f] - b[0][f]) + 2 * u * t * (b[2][f] - b[1][f]) + t * t * (b[3][f] - b[2][f])), e = (f: 'x' | 'y') => 6 * (u * (b[2][f] - 2 * b[1][f] + b[0][f]) + t * (b[3][f] - 2 * b[2][f] + b[1][f]));
    const v = { x: d('x'), y: d('y') }, h = Math.max(H(v), 1e-9), k = Math.abs(cr(v, { x: e('x'), y: e('y') })) / h ** 3, ds = h / 40;
    L += ds; k2 += k * k * ds; kM = Math.max(kM, k);
  } });
  lados(c).forEach(b => { let a = kBz(b, 0); for (let i = 1; i <= 16; i++) { const k = kBz(b, i / 16), ds = Math.max(1e-9, H(derivada({ lado: 0, k: 'bez', p: b }, (i - 0.5) / 16)) / 16); kv += (k - a) ** 2 / ds; a = k; } });
  return { L, rMin: kM > 1e-6 ? 1 / kM : Infinity, E: k2 * L, V: kv * L ** 3 };
}
/** las manijas de las puntas con las que dobla más parejo (los puntos libres no se tocan) */
export function emparejar(c: CurvaLibre): CurvaLibre {
  const con = (la: number, lb: number): CurvaLibre => ({ ...c, a: { ...c.a, l: la }, b: { ...c.b, l: lb } }), nota = (x: CurvaLibre) => { const m = medidas(x); return enTrios(x) ? m.V + 60 * m.E : m.E; };
  const n = nodos(c), D0 = H(me(n[1].p, n[0].p)), D1 = H(me(n[n.length - 1].p, n[n.length - 2].p));
  let la = c.a.l, lb = c.b.l, m = nota(c);
  const prueba = (x: number, y: number) => { if (x < Math.max(MANIJA_MIN, 0.08 * D0) || y < Math.max(MANIJA_MIN, 0.08 * D1) || x > 2 * D0 || y > 2 * D1) return; const e = nota(con(x, y)); if (e < m - 1e-9) { m = e; la = x; lb = y; } };
  for (const f of [0.25, 0.34, 0.42, 0.55, 0.7, 0.95]) for (const g of [0.25, 0.34, 0.42, 0.55, 0.7, 0.95]) prueba(D0 * f, D1 * g);
  for (let p = 1.18; p > 1.004; p = Math.sqrt(p)) for (let k = 0; k < 6; k++) { const z = m; for (const [x, y] of [[p, 1], [1 / p, 1], [1, p], [1, 1 / p], [p, p], [1 / p, 1 / p]]) prueba(la * x, lb * y); if (m === z) break; }
  return con(la, lb);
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
  return enTrios(c) ? { i: Math.floor(n.tramo / 3), t: ((n.tramo % 3) + n.t) / 3, d: n.d } : { i: n.tramo, t: n.t, d: n.d };
}
/** el punto y la derivada en el lugar t del lado i (t de 0 a 1 en todo el lado) */
export function enLado(c: CurvaLibre, i: number, t: number): { p: P; d: P } {
  const L = lados(c), k = enTrios(c) ? Math.min(2, Math.floor(t * 3)) : 0, tr = { lado: 0, k: 'bez' as const, p: L[enTrios(c) ? 3 * i + k : i] }, x = enTrios(c) ? t * 3 - k : t, d = derivada(tr, x), f = enTrios(c) ? 3 : 1;
  return { p: puntoTramo(tr, x), d: { x: d.x * f, y: d.y * f } };
}
/** agrega un punto en el lado i, sin cambiar la forma (con «misma curvatura», casi) */
export function partir(c: CurvaLibre, i: number, t: number): CurvaLibre {
  const x = Math.max(0.05, Math.min(0.95, t)), { p, d } = enLado(c, i, x), h = H(d);
  if (h < 1e-6) return c;
  const n: Medio = { p, u: { x: d.x / h, y: d.y / h }, l0: (h * x) / 3, l1: (h * (1 - x)) / 3 }, out: CurvaLibre = { a: { ...c.a }, m: c.m.map(z => ({ ...z })), b: { ...c.b } };
  if (i === 0) out.a.l *= x; else out.m[i - 1].l1 *= x;
  if (i === c.m.length) out.b.l *= 1 - x; else out.m[i].l0 *= 1 - x;
  out.m.splice(i, 0, n);
  return enTrios(c) ? parecer(out, c, i, x) : out;
}
/** ajusta las cuatro manijas de los lados i e i+1 para que la curva partida se parezca lo más posible a la de antes */
function parecer(c: CurvaLibre, de: CurvaLibre, i: number, x: number): CurvaLibre {
  const N = 8, q = Array.from({ length: 2 * N - 2 }, (_, j) => (j < N - 1 ? (x * (j + 1)) / N : x + ((1 - x) * (j - N + 2)) / N)).map(t => enLado(de, i, t).p);
  const con = (f: number[]): CurvaLibre => { const o: CurvaLibre = { a: { ...c.a }, m: c.m.map(z => ({ ...z })), b: { ...c.b } }; if (i === 0) o.a.l *= f[0]; else o.m[i - 1].l1 *= f[0]; o.m[i].l0 *= f[1]; o.m[i].l1 *= f[2]; if (i === c.m.length - 1) o.b.l *= f[3]; else o.m[i + 1].l0 *= f[3]; return o; };
  const nota = (o: CurvaLibre) => q.reduce((s, p, j) => { const z = enLado(o, j < N - 1 ? i : i + 1, ((j % (N - 1)) + 1) / N).p; return s + (z.x - p.x) ** 2 + (z.y - p.y) ** 2; }, 0);
  let f = [1, 1, 1, 1], m = nota(con(f));
  for (let p = 0.24; p > 0.006; p /= 2) for (let k = 0; k < 8; k++) { const z = m; for (let j = 0; j < 4; j++) for (const y of [1 + p, 1 / (1 + p)]) { const g = f.map((w, h) => (h === j ? w * y : w)), e = nota(con(g)); if (e < m) { m = e; f = g; } } if (z === m) break; }
  return con(f);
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

/** la curva libre de unos vértices guardados, apoyada en dos contactos (null: tiene un quiebre o un lado que no es Bézier). «g2»: las puntas con misma curvatura; si no se dice, se fija en la forma */
export function leerLibre(v: Vertice[], a: Contacto, b: Contacto, g2?: [boolean, boolean]): CurvaLibre | null {
  if (v.length < 2 || v.slice(0, -1).some(q => !q.c1 || !q.c2)) return null;
  return leerTrios(v, a, b, g2) ?? leerSimple(v, a, b);
}
/** guardada de a tres: se queda con las puntas de cada trío, si con eso vuelve a dar la misma curva */
function leerTrios(v: Vertice[], a: Contacto, b: Contacto, g2?: [boolean, boolean]): CurvaLibre | null {
  const n = v.length - 1; if (n % 3 || (g2 && !g2[0] && !g2[1])) return null;
  const w: Vertice[] = []; const tri = (q: P, z: P): P => mas(q, me(z, q), 3);
  for (let i = 0; i < n; i += 3) w.push({ x: v[i].x, y: v[i].y, c1: tri(v[i], v[i].c1!), c2: tri(v[i + 3], v[i + 2].c2!) });
  w.push({ x: v[n].x, y: v[n].y });
  const c = leerSimple(w, a, b); if (!c) return null;
  const T = tramosDeContorno(v, false), igual = (e: Punta, k: number) => { const k0 = curvaturaPunta(e); return Math.abs(k - k0) < 0.002 + 0.02 * Math.abs(k0); };
  const s = g2 ?? [igual(c.a, curvaturaTramo(T[0], 0)), igual(c.b, curvaturaTramo(T[n - 1], 1))], dos = !s[0] && !s[1];
  c.a.g2 = s[0] || dos; c.b.g2 = s[1] || dos;
  // la forma guardada, comparada con el spline que sale de sus propias puntas y curvaturas (sin mirar el apoyo, que puede haberse movido)
  const L = w.slice(0, -1).map((q, i): Bz => [{ x: q.x, y: q.y }, q.c1!, q.c2!, { x: w[i + 1].x, y: w[i + 1].y }]), k = [curvaturaTramo(T[0], 0), ...c.m.map((_, i) => curvaturaTramo(T[3 * i + 3], 0)), curvaturaTramo(T[n - 1], 1)];
  const D = L.flatMap((x, i) => trio(x, k[i], k[i + 1])), tol = 2e-3 + 0.004 * H(me(v[n], v[0]));
  return D.every((x, i) => H(me(x[3], v[i + 1])) < tol && H(me(x[1], v[i].c1!)) < tol && H(me(x[2], v[i].c2!)) < tol) ? c : null;
}
function leerSimple(v: Vertice[], a: Contacto, b: Contacto): CurvaLibre | null {
  const T = tramosDeContorno(v, false), n = v.length - 1, m: Medio[] = [];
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
  if (cerrado || v.length < 2 || v.length > 34 || v.slice(0, -1).some(q => !q.c1 || !q.c2)) return null;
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
