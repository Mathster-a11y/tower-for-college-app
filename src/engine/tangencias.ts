/**
 * Rectas y círculos tangentes (pedido del usuario, 25/12): se juntan condiciones hasta que alcanzan (una recta pide 2;
 * un círculo, 3) y salen todas las soluciones.
 *
 * Una sola cuenta para todos los casos. Desde un punto a de la primera curva, con su normal n, los círculos tangentes a
 * ella ahí tienen el centro en a + n/κ (κ = 1/radio, con signo; κ = 0 es la recta tangente). Cada una de las otras
 * condiciones fija unos pocos κ posibles:
 *  - pasar por un punto P:       κ = 2 n·(P − a) / |P − a|²
 *  - ser tangente a una recta:   κ = (m·n ∓ 1) / (e − m·a), con la recta m·x = e
 *  - ser tangente a un círculo:  κ = 2 (w·n ∓ R) / (R² − |w|²), con w = a − centro
 *  - ser tangente a una Bézier:  los valores estacionarios de 2 n·(B(t) − a) / |B(t) − a|²
 *  - tener el radio r:           κ = ± 1/r;   ser una recta: κ = 0
 * Se recorre la primera curva y se buscan los puntos donde dos condiciones piden el mismo κ.
 */
import type { Camino, Proyecto } from './modelo';
import { huecoEn } from './modelo';
import { carpinteriaDeNivel, plantaDeNivel, puntosSilueta, type Punto, type Vertice } from './silueta';
import { circuloDeArco } from './tangente';
import { perfilDeMuro } from './perfil';
import { circulo3p } from './guias';
import { seCruza } from './losas';

type P = Punto;
const mas = (a: P, b: P, k = 1): P => ({ x: a.x + b.x * k, y: a.y + b.y * k });
const me = (a: P, b: P): P => ({ x: a.x - b.x, y: a.y - b.y });
const po = (a: P, b: P) => a.x * b.x + a.y * b.y;
const cr = (a: P, b: P) => a.x * b.y - a.y * b.x;
const H = (a: P) => Math.hypot(a.x, a.y);
const un = (a: P): P => { const h = H(a) || 1; return { x: a.x / h, y: a.y / h }; };
const iz = (a: P): P => ({ x: -a.y, y: a.x });
const r4 = (v: number) => Math.round(v * 1e4) / 1e4;
const TAU = 2 * Math.PI;

/** un pedazo de curva con el parámetro t de 0 a 1; «lado»: el lado del contorno del que sale */
export type Tramo = { lado: number } & (
  | { k: 'recta'; a: P; b: P; /** recta sin fin (guía) */ inf?: boolean }
  | { k: 'arco'; c: P; r: number; a0: number; da: number }
  | { k: 'bez'; p: [P, P, P, P] });
export type OrigenCurva = 'losa' | 'carpinteria' | 'hueco' | 'muro' | 'camino' | 'guia';
export interface Curva { /** clave estable mientras no cambie el dibujo */ id: string; nombre: string; de: OrigenCurva; tramos: Tramo[] }

const ESC = 25;                                                     // las rectas sin fin se recorren con más detalle cerca
const infS = (t: number) => ESC * Math.tan((t - 0.5) * 0.985 * Math.PI);
export function puntoTramo(T: Tramo, t: number): P {
  if (T.k === 'recta') return T.inf ? mas(T.a, un(me(T.b, T.a)), infS(t)) : mas(T.a, me(T.b, T.a), t);
  if (T.k === 'arco') { const w = T.a0 + T.da * t; return { x: T.c.x + T.r * Math.cos(w), y: T.c.y + T.r * Math.sin(w) }; }
  const [a, b, c, d] = T.p, u = 1 - t, f = (k: 'x' | 'y') => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * d[k];
  return { x: f('x'), y: f('y') };
}
export function derivada(T: Tramo, t: number): P {
  if (T.k === 'recta') return me(T.b, T.a);
  if (T.k === 'arco') { const w = T.a0 + T.da * t; return { x: -T.r * T.da * Math.sin(w), y: T.r * T.da * Math.cos(w) }; }
  const [a, b, c, d] = T.p, u = 1 - t, f = (k: 'x' | 'y') => 3 * (u * u * (b[k] - a[k]) + 2 * u * t * (c[k] - b[k]) + t * t * (d[k] - c[k]));
  return { x: f('x'), y: f('y') };
}
/** dirección del recorrido (unitaria), también donde la derivada se anula (una punta con el control encima) */
export function direccionTramo(T: Tramo, t: number): P {
  const d = derivada(T, t);
  if (H(d) > 1e-9) return un(d);
  const h = t < 0.5 ? 1e-3 : -1e-3; return un(mas({ x: 0, y: 0 }, me(puntoTramo(T, t + h), puntoTramo(T, t)), Math.sign(h)));
}

/** curvatura (1/radio) en el sentido del recorrido: positiva si dobla a la izquierda */
export function curvaturaTramo(T: Tramo, t: number): number {
  if (T.k === 'recta') return 0;
  if (T.k === 'arco') return Math.sign(T.da) / T.r;
  const [a, b, c, d] = T.p, v = derivada(T, t), h = H(v); if (h < 1e-9) return 0;
  const e = (k: 'x' | 'y') => 6 * ((1 - t) * (c[k] - 2 * b[k] + a[k]) + t * (d[k] - 2 * c[k] + b[k]));
  return cr(v, { x: e('x'), y: e('y') }) / h ** 3;
}

/** los lados de un contorno (o de un camino abierto) como tramos */
export function tramosDeContorno(v: Vertice[], cerrado = true): Tramo[] {
  const out: Tramo[] = [];
  for (let i = 0; i < (cerrado ? v.length : v.length - 1); i++) {
    const a = v[i], b = v[(i + 1) % v.length], A = { x: a.x, y: a.y }, B = { x: b.x, y: b.y };
    if (a.c1 && a.c2) { out.push({ lado: i, k: 'bez', p: [A, a.c1, a.c2, B] }); continue; }
    if (H(me(B, A)) < 1e-9) continue;
    const c = Math.abs(a.b ?? 0) > 1e-9 ? circuloDeArco(A, B, a.b!) : null;
    out.push(c ? { lado: i, k: 'arco', c: c.c, r: c.r, a0: Math.atan2(A.y - c.c.y, A.x - c.c.x), da: 4 * Math.atan(a.b!) } : { lado: i, k: 'recta', a: A, b: B });
  }
  return out;
}
/** parte un contorno en curvas: cada una es una cadena de lados que siguen sin quiebre (una elipse entera, un lado recto…) */
export function cadenas(v: Vertice[], cerrado: boolean, id: string, nombre: string, de: OrigenCurva): Curva[] {
  const ts = tramosDeContorno(v, cerrado), n = ts.length;
  if (!n) return [];
  const sigue = (i: number) => { const a = ts[i], b = ts[(i + 1) % n]; return (i < n - 1 || cerrado) && H(me(puntoTramo(a, 1), puntoTramo(b, 0))) < 1e-6 && po(direccionTramo(a, 1), direccionTramo(b, 0)) > Math.cos((0.6 * Math.PI) / 180); };
  const ini = ts.findIndex((_, i) => !sigue((i - 1 + n) % n)), out: Tramo[][] = [];
  for (let k = 0; k < n; k++) { const i = ((ini < 0 ? 0 : ini) + k) % n; if (k === 0 || !sigue((i - 1 + n) % n)) out.push([]); out[out.length - 1].push(ts[i]); }
  return out.map(tramos => ({ id: `${id}:${tramos[0].lado}`, nombre, de, tramos }));
}

/** todas las curvas que se ven en la planta del nivel i */
export function curvasDePlanta(p: Proyecto, i: number, o: { muros?: Proyecto['muros']; guias?: boolean; caminos?: boolean } = {}): Curva[] {
  const out: Curva[] = [], z = p.niveles[i]?.cota ?? 0;
  if (o.guias !== false) (p.guias ?? []).forEach(g => {
    const nombre = g.eje ? `el eje ${g.eje}` : `la guía ${g.id}`;
    if (g.t === 'circulo') { out.push({ id: `g:${g.id}`, nombre, de: 'guia', tramos: [{ lado: 0, k: 'arco', c: g.c, r: g.r, a0: 0, da: TAU }] }); return; }
    const u = { x: Math.cos((g.ang * Math.PI) / 180), y: Math.sin((g.ang * Math.PI) / 180) }, fin = g.desde !== undefined && g.hasta !== undefined;
    out.push({ id: `g:${g.id}`, nombre, de: 'guia', tramos: [fin ? { lado: 0, k: 'recta', a: mas(g.p, u, g.desde), b: mas(g.p, u, g.hasta) } : { lado: 0, k: 'recta', a: g.p, b: mas(g.p, u), inf: true }] });
  });
  const pl = plantaDeNivel(p, i), car = carpinteriaDeNivel(p, i);
  out.push(...cadenas(pl.silueta, true, 'losa', 'la losa', 'losa'));
  if (car) out.push(...cadenas(car.v, true, 'carp', 'la carpintería', 'carpinteria'));
  (p.huecosLosa ?? []).filter(h => huecoEn(h, z)).forEach(h => out.push(...cadenas(h.v, true, `h:${h.id}`, `el hueco ${h.nombre}`, 'hueco')));
  if (o.caminos !== false) (p.caminos ?? []).forEach(c => out.push(...cadenas(c.v, c.cerrado, `c:${c.id}`, `«${c.nombre || c.id}»`, 'camino')));
  (o.muros ?? p.muros).forEach(m => { const pf = perfilDeMuro(m); [pf.v, ...(pf.huecos ?? [])].forEach((v, k) => out.push(...cadenas(v, true, `m:${m.id}:${k}`, `el muro ${m.id}`, 'muro'))); });
  return out;
}

export interface Contacto { curva: Curva; tramo: number; t: number; p: P }
/** el punto de la curva más cercano a q */
export function masCercano(c: Curva, q: P): Contacto & { d: number } {
  let mejor: (Contacto & { d: number }) | null = null;
  c.tramos.forEach((T, k) => {
    let t = 0;
    if (T.k === 'recta') {
      const u = me(T.b, T.a), s = po(me(q, T.a), u) / po(u, u);
      if (T.inf) { const p = mas(T.a, u, s); const d = H(me(p, q)); if (!mejor || d < mejor.d) mejor = { curva: c, tramo: k, t: 0.5 + Math.atan((s * H(u)) / ESC) / (0.985 * Math.PI), p, d }; return; }
      t = Math.max(0, Math.min(1, s));
    } else if (T.k === 'arco') { const w = Math.atan2(q.y - T.c.y, q.x - T.c.x); t = enArco(T, w); if (t > 1) { const e0 = H(me(puntoTramo(T, 0), q)), e1 = H(me(puntoTramo(T, 1), q)); t = e0 <= e1 ? 0 : 1; } }
    else {
      let b = Infinity; for (let j = 0; j <= 40; j++) { const d = H(me(puntoTramo(T, j / 40), q)); if (d < b) { b = d; t = j / 40; } }
      for (let h = 1 / 40; h > 1e-9; h /= 2) for (const s of [t - h, t + h]) if (s >= 0 && s <= 1) { const d = H(me(puntoTramo(T, s), q)); if (d < b) { b = d; t = s; } }
    }
    const p = puntoTramo(T, t), d = H(me(p, q));
    if (!mejor || d < mejor.d) mejor = { curva: c, tramo: k, t, p, d };
  });
  return mejor!;
}
/** parámetro del ángulo w en el arco (más de 1 si cae afuera) */
function enArco(T: Extract<Tramo, { k: 'arco' }>, w: number): number {
  let d = T.da > 0 ? w - T.a0 : T.a0 - w; d = ((d % TAU) + TAU) % TAU;
  if (TAU - d < 1e-7) d = 0;
  return d / Math.abs(T.da);
}

// ---------------------------------------------------------------- condiciones
/** «cerca»: dónde se tocó; ordena las soluciones */
export type Condicion =
  | { k: 'tangente'; curva: Curva; cerca: P }
  | { k: 'punto'; p: P }
  | { k: 'contacto'; c: Contacto }
  | { k: 'radio'; r: number }
  | { k: 'direccion'; ang: number; nombre?: string; /** de qué recta salió */ c?: Contacto };
export type Figura = 'recta' | 'circulo';
export const PIDE: Record<Figura, number> = { recta: 2, circulo: 3 };
export const vale = (c: Condicion) => (c.k === 'contacto' ? 2 : 1);
export const faltan = (f: Figura, cs: Condicion[]) => PIDE[f] - cs.reduce((s, c) => s + vale(c), 0);

export interface Toque { p: P; /** la curva y su tramo; sin curva es un punto por donde pasa */ curva?: Curva; tramo?: number; t?: number }
export type Solucion = ({ t: 'recta'; p: P; u: P } | { t: 'circulo'; c: P; r: number }) & { toques: Toque[]; /** el contacto cae en la prolongación de un arco o de un lado */ fuera?: boolean };

/** lo que cada condición pide desde (a, n) */
type Rama = { id: number; k: number; toque: (k: number) => Toque | null };
type Fuente = { ramas: (a: P, n: P) => Rama[]; /** la misma rama, recalculada desde otro punto */ cerca: (a: P, n: P, r: Rama) => Rama | null };
type RamaB = Rama & { tb?: number };

const fija = (ks: number[]): Fuente => { const rs = ks.map((k, id): Rama => ({ id, k, toque: () => null })); return { ramas: () => rs, cerca: (_a, _n, r) => rs[r.id] }; };
const porPunto = (q: P): Fuente => {
  const f = (a: P, n: P): Rama[] => { const v = me(q, a), h = po(v, v); return h < 1e-12 ? [] : [{ id: 0, k: (2 * po(n, v)) / h, toque: () => ({ p: q }) }]; };
  return { ramas: f, cerca: (a, n) => f(a, n)[0] ?? null };
};
const TOL = 1e-6;
function porTramo(C: Curva, k: number, recta: boolean): Fuente {
  const T = C.tramos[k];
  if (T.k === 'recta') {
    if (recta) return { ramas: () => [], cerca: () => null };
    const L = H(me(T.b, T.a)), u = un(me(T.b, T.a)), m = iz(u), e = po(m, T.a);
    const f = (a: P, n: P): Rama[] => { const den = e - po(m, a); if (Math.abs(den) < 1e-9) return []; return [1, -1].map((s, id) => ({ id, k: (po(m, n) - s) / den, toque: (kk: number) => {
      const c = mas(a, n, 1 / kk), q = mas(c, m, e - po(m, c)), x = po(me(q, T.a), u);
      return T.inf || (x > -TOL && x < L + TOL) ? { p: q, curva: C, tramo: k, t: T.inf ? 0.5 : Math.max(0, Math.min(1, x / L)) } : null; } })); };
    return { ramas: f, cerca: (a, n, r) => f(a, n)[r.id] ?? null };
  }
  if (T.k === 'arco') {
    const f = (a: P, n: P): Rama[] => { const w = me(a, T.c), den = T.r * T.r - po(w, w); if (Math.abs(den) < 1e-9) return []; return [1, -1].map((s, id) => ({ id, k: (2 * (po(w, n) - s * T.r)) / den, toque: (kk: number) => {
      const z = 1 + s * T.r * kk; if (Math.abs(z) < 1e-12) return null;
      const q = mas(T.c, mas({ x: w.x * kk, y: w.y * kk }, n), (s * T.r) / z), t = enArco(T, Math.atan2(q.y - T.c.y, q.x - T.c.x));
      const tt = t > 1 && (t - 1) * Math.abs(T.da) < 1e-6 ? 1 : t;
      return tt <= 1 ? { p: q, curva: C, tramo: k, t: tt } : null; } })); };
    return { ramas: f, cerca: (a, n, r) => f(a, n)[r.id] ?? null };
  }
  // Bézier: los valores estacionarios de κ(t). Se sigue más allá de las puntas: el contacto pasa de un tramo al que sigue
  // entre dos pasos, y sin eso se perdía la solución que cae ahí (solo valen los contactos entre 0 y 1)
  const M = 44, ts = Array.from({ length: M + 1 }, (_, j) => -0.25 + (1.5 * j) / M), pb = ts.map(t => puntoTramo(T, t)), db = ts.map(t => derivada(T, t));
  const g = (a: P, n: P, p: P, d: P) => { const vx = p.x - a.x, vy = p.y - a.y; return (n.x * d.x + n.y * d.y) * (vx * vx + vy * vy) - 2 * (n.x * vx + n.y * vy) * (vx * d.x + vy * d.y); };
  const G = (a: P, n: P, t: number) => g(a, n, puntoTramo(T, t), derivada(T, t));
  const rama = (a: P, n: P, t: number): RamaB => { const v = me(puntoTramo(T, t), a); return { id: 0, tb: t, k: (2 * po(n, v)) / po(v, v), toque: () => (t >= -TOL && t <= 1 + TOL ? { p: puntoTramo(T, t), curva: C, tramo: k, t: Math.max(0, Math.min(1, t)) } : null) }; };
  const raiz = (a: P, n: P, x: number, y: number, fx: number) => { for (let j = 0; j < 46; j++) { const m = (x + y) / 2, fm = G(a, n, m); if (fx * fm <= 0) y = m; else { x = m; fx = fm; } } return (x + y) / 2; };
  return {
    ramas: (a, n) => {
      const out: RamaB[] = [], h = ts[1] - ts[0], d2 = (j: number) => (pb[j].x - a.x) ** 2 + (pb[j].y - a.y) ** 2;
      const tramo = (t0: number, f0: number, t1: number, f1: number) => { if (f0 * f1 <= 0 && f0 !== f1) out.push(rama(a, n, t0 + ((t1 - t0) * f0) / (f0 - f1))); };
      let f0 = g(a, n, pb[0], db[0]), fa = f0, ea = Infinity, e0 = d2(0);
      for (let j = 1; j <= M; j++) {
        const f1 = g(a, n, pb[j], db[j]), e1 = d2(j);
        // la curva pasa casi rozando el punto a: los contactos quedan apretados alrededor del punto más cercano, a una
        // distancia parecida a la que las separa; se mira ahí con pasos cada vez más chicos
        if (j > 1 && e0 <= ea && e0 < e1 && e0 < (1.6 * h) ** 2 * po(db[j - 1], db[j - 1])) {
          let tc = ts[j - 1]; for (let m = 0; m < 4; m++) { const v = me(puntoTramo(T, tc), a), d = derivada(T, tc); tc = Math.max(ts[j - 2], Math.min(ts[j], tc - po(v, d) / (po(d, d) || 1))); }
          const w = Math.max(1e-7, H(me(puntoTramo(T, tc), a)) / (H(derivada(T, tc)) || 1)), xs = [ts[j - 2], ts[j]];
          for (let k = w / 4; k < 2 * h; k *= 2) xs.push(tc - k, tc + k); xs.push(tc);
          const ys = xs.filter(x => x >= ts[j - 2] && x <= ts[j]).sort((x, y) => x - y);
          while (out.length && out[out.length - 1].tb! >= ts[j - 2]) out.pop();
          let tp = ys[0], fp = G(a, n, tp); for (const x of ys.slice(1)) { const fx = G(a, n, x); tramo(tp, fp, x, fx); tp = x; fp = fx; }
        } else tramo(ts[j - 1], f0, ts[j], f1);
        // dos contactos muy juntos, entre dos puntos mirados: el vértice de la parábola por los tres valores
        if (j > 1 && fa * f0 > 0 && f0 * f1 > 0 && Math.abs(f0) <= Math.abs(fa) && Math.abs(f0) <= Math.abs(f1)) {
          const q = fa - 2 * f0 + f1, tv = ts[j - 1] + (h * (fa - f1)) / (2 * q || 1), fv = q ? G(a, n, tv) : f0;
          if (fv * f0 < 0 && !out.some(o => o.tb! > ts[j - 2] && o.tb! < ts[j])) out.push(rama(a, n, raiz(a, n, ts[j - 2], tv, fa)), rama(a, n, raiz(a, n, tv, ts[j], fv)));
        }
        fa = f0; f0 = f1; ea = e0; e0 = e1;
      }
      return out;
    },
    cerca: (a, n, r) => { const t0 = (r as RamaB).tb!; for (const h of [0.003, 0.01, 0.03, 0.07]) { const f0 = G(a, n, t0 - h), f1 = G(a, n, t0 + h); if (f0 * f1 <= 0) return rama(a, n, raiz(a, n, t0 - h, t0 + h, f0)); } return null; },
  };
}
const fuentes = (c: Condicion, recta: boolean): Fuente[] =>
  c.k === 'tangente' ? c.curva.tramos.map((_, k) => porTramo(c.curva, k, recta)) : c.k === 'punto' ? [porPunto(c.p)] : c.k === 'radio' ? [fija([1 / c.r, -1 / c.r])] : [];

const RMAX = 2000, RMIN = 2e-3;
/** cuántos pasos se dan al recorrer una curva. Con 1 se perdía el 2 % de las soluciones muy juntas en curvas libres al azar; con 4, ninguna, y tarda casi lo mismo */
let detalle = 4;
/** recorre la curva A y junta las soluciones donde las fuentes F y G piden el mismo κ */
function barrer(A: Curva, F: Fuente[], G: Fuente[], out: Solucion[], recta: boolean) {
  A.tramos.forEach((T, ia) => {
    if (T.k === 'recta' && recta) return;
    const N = Math.round(detalle * (T.k === 'arco' ? Math.max(20, Math.ceil(Math.abs(T.da) / 0.035)) : T.k === 'bez' ? 56 : T.inf ? 260 : 60));
    // se pasa un poco de las puntas: los contactos en un cuadrante (lo más común) caen justo ahí
    const e = T.k === 'recta' && T.inf ? 0 : 0.0021, S = (j: number) => -e + ((1 + 2 * e) * (j + 0.0137 * (j > 0 && j < N ? 1 : 0))) / N;
    const marco = (s: number): [P, P] => [puntoTramo(T, s), iz(direccionTramo(T, s))];
    type Ev = { s: number; f: Rama[][]; g: Rama[][] };
    const medir = (s: number): Ev => { const [a, n] = marco(s); return { s, f: F.map(x => x.ramas(a, n)), g: G.map(x => x.ramas(a, n)) }; };
    const ev: Ev[] = [medir(S(0))];
    const cambia = (x: Rama[][], y: Rama[][]) => x.some((q, i) => q.length !== y[i].length);
    // donde aparecen o desaparecen contactos (una entrante) se mira con más detalle
    const meter = (y: Ev, prof: number) => { const x = ev[ev.length - 1]; if (prof > 0 && (cambia(x.f, y.f) || cambia(x.g, y.g))) for (let m = 1; m <= 6; m++) meter(m === 6 ? y : medir(x.s + ((y.s - x.s) * m) / 6), prof - 1); else ev.push(y); };
    for (let j = 1; j <= N; j++) meter(medir(S(j)), 2);
    const misma = (rs: RamaB[], r: RamaB) => { if (r.tb === undefined) return rs.find(x => x.id === r.id); let b: RamaB | undefined, d = 0.16; for (const x of rs) { const y = Math.abs(x.tb! - r.tb); if (y < d) { d = y; b = x; } } return b; };
    const afinar = (x: number, y: number, f0: Rama, g0: Rama, qf: Fuente, qg: Fuente, sx: number) => {
      let rf: Rama | null = f0, rg: Rama | null = g0;
      for (let j = 0; j < 48; j++) { const m = (x + y) / 2, [a, n] = marco(m); rf = qf.cerca(a, n, rf!); rg = qg.cerca(a, n, rg!); if (!rf || !rg) return; const d = rf.k - rg.k; if (sx * d <= 0) y = m; else x = m; }
      const s = (x + y) / 2, [a, n] = marco(s), k = recta ? 0 : esFija(qf) ? rf!.k : esFija(qg) ? rg!.k : (rf!.k + rg!.k) / 2;
      if (Math.abs(rf!.k - rg!.k) > 1e-6 * (1 + Math.abs(k)) || s < -TOL || s > 1 + TOL) return;            // (un salto por infinito no es solución)
      if (!recta && (Math.abs(k) < 1 / RMAX || Math.abs(k) > 1 / RMIN)) return;
      const tf = rf!.toque(k), tg = rg!.toque(k);
      if ((!tf && !esFija(qf)) || (!tg && !esFija(qg))) return;
      const ta: Toque = { p: a, curva: A, tramo: ia, t: Math.max(0, Math.min(1, s)) }, toques = [ta, ...(tf ? [tf] : []), ...(tg ? [tg] : [])];
      // dos contactos en el mismo lugar: la curva tocándose a sí misma, no es una solución
      if (toques.some((x1, i) => toques.some((y1, j) => j > i && H(me(x1.p, y1.p)) < 1e-3))) return;
      agregar(out, recta ? { t: 'recta', p: a, u: { x: n.y, y: -n.x }, toques } : { t: 'circulo', c: mas(a, n, 1 / k), r: Math.abs(1 / k), toques });
    };
    for (let j = 0; j < ev.length - 1; j++) F.forEach((qf, i) => G.forEach((qg, h) => {
      for (const f0 of ev[j].f[i]) { const f1 = misma(ev[j + 1].f[i], f0); if (!f1) continue;
        for (const g0 of ev[j].g[h]) { const g1 = misma(ev[j + 1].g[h], g0); if (!g1) continue;
          const d0 = f0.k - g0.k, d1 = f1.k - g1.k;
          if (Math.abs(d0) < 1e-13 && Math.abs(d1) < 1e-13) continue;                                          // coincide en todo el tramo
          if (d0 * d1 <= 0) { afinar(ev[j].s, ev[j + 1].s, f0, g0, qf, qg, d0 || -d1); continue; }
          // dos soluciones entre dos pasos: la diferencia se acerca a cero y vuelve
          const p2 = ev[j + 2] && misma(ev[j + 2].f[i], f1), q2 = ev[j + 2] && misma(ev[j + 2].g[h], g1), d2 = p2 && q2 ? p2.k - q2.k : NaN;
          if (d1 * d2 > 0 && Math.abs(d1) < Math.abs(d0) && Math.abs(d1) <= Math.abs(d2) && Math.abs(d1) < 0.25 * Math.max(Math.abs(d0), Math.abs(d2)) + 1e-4) {
            let ra: Rama = f0, rb: Rama = g0, s0 = ev[j].s, z0 = d0; const paso = (ev[j + 2].s - s0) / 40, s00 = s0;
            for (let m = 1; m <= 40; m++) { const s1 = s00 + m * paso, [a, n] = marco(s1), x = qf.cerca(a, n, ra), y = qg.cerca(a, n, rb); if (!x || !y) break; const z1 = x.k - y.k; if (z0 * z1 <= 0) afinar(s0, s1, ra, rb, qf, qg, z0); ra = x; rb = y; s0 = s1; z0 = z1; }
          }
        } }
    }));
  });
}
const FIJAS = new WeakSet<Fuente>();
const esFija = (f: Fuente) => FIJAS.has(f);
const marcar = (f: Fuente[]) => { f.forEach(x => FIJAS.add(x)); return f; };
function agregar(out: Solucion[], s: Solucion) {
  const igual = (o: Solucion) => (o.t === 'recta' && s.t === 'recta' ? Math.abs(cr(o.u, s.u)) < 1e-5 && Math.abs(cr(o.u, me(s.p, o.p))) < 2e-4 : o.t === 'circulo' && s.t === 'circulo' ? H(me(o.c, s.c)) < 3e-4 && Math.abs(o.r - s.r) < 3e-4 : false);
  if (!out.some(igual)) out.push(s);
}

/** una curva con los arcos completados y los lados sin fin (para buscar en la prolongación) */
const prolongar = (c: Curva): Curva => ({ ...c, tramos: c.tramos.map(T => (T.k === 'arco' ? { ...T, da: Math.sign(T.da || 1) * TAU } : T.k === 'recta' ? { ...T, inf: true } : T)) });
const sePuedeProlongar = (c: Curva) => c.tramos.some(T => (T.k === 'arco' && Math.abs(T.da) < TAU - 1e-6) || (T.k === 'recta' && !T.inf));

function buscar(fig: Figura, cs: Condicion[]): Solucion[] {
  const out: Solucion[] = [], recta = fig === 'recta';
  const con = cs.find((c): c is Extract<Condicion, { k: 'contacto' }> => c.k === 'contacto'), tg = cs.filter((c): c is Extract<Condicion, { k: 'tangente' }> => c.k === 'tangente');
  const pts = cs.filter((c): c is Extract<Condicion, { k: 'punto' }> => c.k === 'punto').map(c => c.p), rad = cs.find((c): c is Extract<Condicion, { k: 'radio' }> => c.k === 'radio'), dir = cs.find((c): c is Extract<Condicion, { k: 'direccion' }> => c.k === 'direccion');
  if (con) {
    const T = con.c.curva.tramos[con.c.tramo], a = con.c.p, u = direccionTramo(T, con.c.t), n = iz(u), t0: Toque = { p: a, curva: con.c.curva, tramo: con.c.tramo, t: con.c.t };
    if (recta) return [{ t: 'recta', p: a, u, toques: [t0] }];
    const otra = cs.find(c => c !== con); if (!otra) return [];
    fuentes(otra, false).forEach(f => f.ramas(a, n).forEach(r0 => { const r = otra.k === 'radio' ? r0 : f.cerca(a, n, r0); if (!r || Math.abs(r.k) < 1 / RMAX || Math.abs(r.k) > 1 / RMIN) return; const t = r.toque(r.k); if (!t && otra.k !== 'radio') return; if (t && H(me(t.p, a)) < 1e-3) return; agregar(out, { t: 'circulo', c: mas(a, n, 1 / r.k), r: Math.abs(1 / r.k), toques: [t0, ...(t ? [t] : [])] }); }));
    return out;
  }
  if (recta) {
    if (dir) {
      const u = { x: Math.cos((dir.ang * Math.PI) / 180), y: Math.sin((dir.ang * Math.PI) / 180) };
      if (pts[0]) return [{ t: 'recta', p: pts[0], u, toques: [{ p: pts[0] }] }];
      tg[0]?.curva.tramos.forEach((T, k) => {
        if (T.k === 'recta') return;
        const f = (t: number) => cr(direccionTramo(T, t), u), N = 90, S = (j: number) => -0.0021 + (1.0042 * j) / N;
        for (let j = 0; j < N; j++) { let x = S(j), y = S(j + 1), fx = f(x); if (fx * f(y) > 0) continue; for (let m = 0; m < 48; m++) { const z = (x + y) / 2, fz = f(z); if (fx * fz <= 0) y = z; else { x = z; fx = fz; } } const t = (x + y) / 2; if (t < -TOL || t > 1 + TOL) continue; const p = puntoTramo(T, t); agregar(out, { t: 'recta', p, u, toques: [{ p, curva: tg[0].curva, tramo: k, t: Math.max(0, Math.min(1, t)) }] }); }
      });
      return out;
    }
    if (pts.length === 2) return H(me(pts[1], pts[0])) < 1e-6 ? [] : [{ t: 'recta', p: pts[0], u: un(me(pts[1], pts[0])), toques: pts.map(p => ({ p })) }];
    if (!tg.length) return [];
    barrer(tg[0].curva, tg[1] ? fuentes(tg[1], true) : [porPunto(pts[0])], marcar([fija([0])]), out, true);
    return out;
  }
  if (!tg.length) {
    if (pts.length === 3) { const c = circulo3p(pts[0], pts[1], pts[2]); return c ? [{ t: 'circulo', ...c, toques: pts.map(p => ({ p })) }] : []; }
    if (pts.length === 2 && rad) { const m = mas(pts[0], me(pts[1], pts[0]), 0.5), h2 = rad.r * rad.r - (H(me(pts[1], pts[0])) / 2) ** 2; if (h2 < -1e-9 || H(me(pts[1], pts[0])) < 1e-6) return []; const n = iz(un(me(pts[1], pts[0]))); [1, -1].forEach(s => agregar(out, { t: 'circulo', c: mas(m, n, s * Math.sqrt(Math.max(0, h2))), r: rad.r, toques: pts.map(p => ({ p })) })); }
    return out;
  }
  // se recorre una curva con fin, si hay
  const A = tg.find(c => !c.curva.tramos.some(T => T.k === 'recta' && T.inf)) ?? tg[0];
  const [x, y] = cs.filter(c => c !== A);
  if (!x || !y) return [];
  const F = (c: Condicion) => (c.k === 'radio' ? marcar(fuentes(c, false)) : fuentes(c, false));
  barrer(A.curva, F(x), F(y), out, false);
  // los contactos, en el orden en que se eligieron
  const orden = cs.filter(c => c.k !== 'radio'), pos = (t: Toque) => orden.findIndex(c => (c.k === 'tangente' ? t.curva === c.curva : c.k === 'punto' ? !t.curva && t.p === c.p : false));
  out.forEach(s => s.toques.sort((a, b) => pos(a) - pos(b)));
  return out;
}

/** todas las soluciones; primero, la más cercana a donde se tocó. Vacío: no hay (o faltan condiciones) */
export function resolver(fig: Figura, cs: Condicion[], fino = 4): Solucion[] {
  detalle = fino;
  if (faltan(fig, cs) !== 0) return [];
  let out = buscar(fig, cs);
  // un punto que está sobre una de las curvas: la tangente (o el círculo) que la toca justo ahí
  cs.forEach((c, i) => { if (c.k !== 'tangente') return; cs.forEach((q, j) => { if (q.k !== 'punto') return; const m = masCercano(c.curva, q.p); if (m.d < 1e-4) { const con = buscar(fig, [{ k: 'contacto', c: m }, ...cs.filter((_, h) => h !== i && h !== j)]); con.reverse().forEach(s => { const n = out.length; agregar(out, s); if (out.length > n) out = [out[n], ...out.slice(0, n)]; }); } }); });
  if (!out.length && cs.some(c => c.k === 'tangente' && sePuedeProlongar(c.curva))) {
    out = buscar(fig, cs.map(c => (c.k === 'tangente' ? { ...c, curva: prolongar(c.curva) } : c))).map(s => ({ ...s, fuera: true }));
  }
  const cercas = cs.flatMap(c => (c.k === 'tangente' ? [c] : []));
  const nota = (s: Solucion) => cercas.reduce((t, c) => { const q = s.toques.filter(x => x.curva && x.curva.id === c.curva.id).map(x => H(me(x.p, c.cerca))); return t + (q.length ? Math.min(...q) : 0); }, 0);
  return out.map(s => ({ s, n: nota(s) })).sort((a, b) => a.n - b.n || (a.s.t === 'circulo' && b.s.t === 'circulo' ? a.s.r - b.s.r : 0)).map(x => x.s);
}

/** por qué no hay ninguna (para el mensaje) */
export function porQueNo(fig: Figura, cs: Condicion[]): string {
  const tg = cs.filter(c => c.k === 'tangente').length, pt = cs.filter(c => c.k === 'punto').length, rad = cs.find(c => c.k === 'radio') as { r: number } | undefined;
  if (fig === 'recta') {
    if (tg === 1 && pt === 1) return 'Desde ese punto no sale ninguna recta tangente a la curva (el punto quedó adentro). Tocá otro.';
    if (tg === 2) return 'No hay ninguna recta que toque a las dos sin cortarlas (una está adentro de la otra, o se miran de otro lado).';
    return 'La curva no toma esa dirección en ningún punto.';
  }
  if (rad) return `Con radio ${String(rad.r).replace('.', ',')} m no hay ningún círculo que cumpla todo. Probá otro radio.`;
  return 'No hay ningún círculo que cumpla las tres condiciones. Sacá una y tocá otra cosa.';
}

// ---------------------------------------------------------------- cómo queda
/** el tramo recto entre los dos toques (o null si hay uno solo) */
export const segmentoEntre = (s: Solucion): [P, P] | null => (s.t === 'recta' && s.toques.length > 1 ? [s.toques[0].p, s.toques[1].p] : null);
/** comba del arco del círculo de centro c, de a hasta b, girando a la izquierda (1) o a la derecha (−1) */
export function combaDe(c: P, a: P, b: P, giro: 1 | -1): number {
  const w0 = Math.atan2(a.y - c.y, a.x - c.x), w1 = Math.atan2(b.y - c.y, b.x - c.x);
  let d = giro > 0 ? w1 - w0 : w0 - w1; d = ((d % TAU) + TAU) % TAU;
  return giro * Math.tan(d / 4);
}
/** el arco entre los dos primeros toques: el corto, o el otro */
export function arcoEntre(s: Solucion, otro = false): Vertice[] | null {
  if (s.t !== 'circulo' || s.toques.length < 2) return null;
  const [a, b] = s.toques, bi = combaDe(s.c, a.p, b.p, 1), corto = Math.abs(bi) <= 1 ? 1 : -1, g = (otro ? -corto : corto) as 1 | -1, bb = combaDe(s.c, a.p, b.p, g);
  if (Math.abs(bb) > 400) return null;
  return [{ x: r4(a.p.x), y: r4(a.p.y), b: +bb.toFixed(8) }, { x: r4(b.p.x), y: r4(b.p.y) }];
}

/** el pedazo de un lado entre los parámetros t0 y t1 (con su vértice de arranque) */
export function pedazo(a: Vertice, b: Vertice, t0: number, t1: number): { v: Vertice; fin: P } {
  const T = tramosDeContorno([a, b], false)[0];
  if (!T) return { v: { x: a.x, y: a.y }, fin: { x: b.x, y: b.y } };
  const p = puntoTramo(T, t0), q = puntoTramo(T, t1);
  if (T.k === 'recta') return { v: p, fin: q };
  if (T.k === 'arco') return { v: { ...p, b: Math.tan((T.da * (t1 - t0)) / 4) }, fin: q };
  const d0 = derivada(T, t0), d1 = derivada(T, t1), h = (t1 - t0) / 3;
  return { v: { ...p, c1: mas(p, d0, h), c2: mas(q, d1, -h) }, fin: q };
}
/** los lados del contorno desde el contacto A hasta el B, hacia adelante */
function recorrido(v: Vertice[], A: { lado: number; t: number }, B: { lado: number; t: number }): { v: Vertice[]; fin: P } {
  const n = v.length, out: Vertice[] = []; let fin: P = v[0];
  const pone = (i: number, t0: number, t1: number) => { if (t1 - t0 < 1e-7) return; const r = pedazo(v[i], v[(i + 1) % n], t0, t1); out.push(r.v); fin = r.fin; };
  if (A.lado === B.lado && B.t > A.t) { pone(A.lado, A.t, B.t); return { v: out, fin }; }
  pone(A.lado, A.t, 1);
  for (let k = (A.lado + 1) % n; k !== B.lado; k = (k + 1) % n) pone(k, 0, 1);
  pone(B.lado, 0, B.t);
  return { v: out, fin };
}
/** los lados de una pieza abierta, recorrida al revés */
function alReves(v: Vertice[]): Vertice[] {
  const n = v.length - 1;
  return v.map((_, i) => { const q = v[n - i], a = v[n - i - 1]; return { x: q.x, y: q.y, ...(a?.b ? { b: -a.b } : {}), ...(a?.c1 && a.c2 ? { c1: a.c2, c2: a.c1 } : {}) }; });
}
/**
 * mete en el contorno una pieza que va del contacto A al B: reemplaza lo que hay entre los dos. «sa» y «sb»: si ahí la
 * pieza avanza como el contorno (1) o al revés (−1). Primero, la manera que conserva más borde.
 */
export function unirPieza(v: Vertice[], a: Contacto, b: Contacto, piezas: { v: Vertice[]; sa: number; sb: number }[]): Vertice[][] | { error: string } {
  const A = { lado: a.curva.tramos[a.tramo].lado, t: a.t }, B = { lado: b.curva.tramos[b.tramo].lado, t: b.t }, ops: { v: Vertice[]; l: number }[] = [];
  const armar = (X: typeof A, Y: typeof A, pz: Vertice[]) => {
    // de X a Y va la pieza nueva; de Y a X queda el borde
    const q = recorrido(v, Y, X), w = [...pz.slice(0, -1), ...q.v].map(z => ({ x: r4(z.x), y: r4(z.y), ...(z.b ? { b: +z.b.toFixed(8) } : {}), ...(z.c1 && z.c2 ? { c1: { x: r4(z.c1.x), y: r4(z.c1.y) }, c2: { x: r4(z.c2.x), y: r4(z.c2.y) } } : {}) } as Vertice));
    const pts = puntosSilueta(q.v.length > 1 ? q.v : [...q.v, q.fin], 6); let l = 0; for (let i = 1; i < pts.length; i++) l += H(me(pts[i], pts[i - 1]));
    if (w.length >= 2 && !(w.length === 2 && w.every(z => !z.b && !z.c1)) && !seCruza(w.some(z => z.c1) ? (puntosSilueta(w, 10).filter((z, i, t) => H(me(z, t[(i + 1) % t.length])) > 1e-4) as Vertice[]) : w)) ops.push({ v: w, l });
  };
  piezas.forEach(p => { if (p.sa > 0 && p.sb > 0) armar(A, B, p.v); else if (p.sa < 0 && p.sb < 0) armar(B, A, alReves(p.v)); });
  if (!ops.length) return { error: 'Con esa solución el borde quedaría con una punta o se cruzaría. Elegí otra.' };
  return ops.sort((x, y) => y.l - x.l).map(o => o.v);
}
/** lo mismo con una recta o un círculo tangentes */
export function unirAlContorno(v: Vertice[], s: Solucion): Vertice[][] | { error: string } {
  const [a, b] = s.toques;
  if (!a?.curva || !b?.curva || a.tramo === undefined || b.tramo === undefined || s.toques.length !== 2) return { error: 'Para recortar el contorno, la tangente tiene que tocar dos lugares del mismo borde.' };
  if (s.fuera) return { error: 'El contacto cae en la prolongación del borde, no sobre él: no se puede recortar ahí.' };
  const da = direccionTramo(a.curva.tramos[a.tramo], a.t!), db = direccionTramo(b.curva.tramos[b.tramo], b.t!), sg = (x: number) => (x > 0.999 ? 1 : x < -0.999 ? -1 : 0);
  const piezas: { v: Vertice[]; sa: number; sb: number }[] = [];
  if (s.t === 'recta') { const d = un(me(b.p, a.p)); piezas.push({ v: [{ ...a.p }, { ...b.p }], sa: sg(po(da, d)), sb: sg(po(db, d)) }); }
  else ([1, -1] as const).forEach(g => piezas.push({ v: [{ ...a.p, b: combaDe(s.c, a.p, b.p, g) }, { ...b.p }], sa: g * Math.sign(cr(me(a.p, s.c), da)), sb: g * Math.sign(cr(me(b.p, s.c), db)) }));
  return unirPieza(v, a as Contacto, b as Contacto, piezas);
}
/** camino (abierto o cerrado) con lo elegido */
export function caminoDe(s: Solucion, que: 'entre' | 'entero', otro = false): Pick<Camino, 'v' | 'cerrado'> | null {
  if (s.t === 'recta') { const q = segmentoEntre(s); return q ? { v: q.map(p => ({ x: r4(p.x), y: r4(p.y) })), cerrado: false } : null; }
  if (que === 'entre') { const v = arcoEntre(s, otro); return v ? { v, cerrado: false } : null; }
  return { v: [{ x: r4(s.c.x + s.r), y: r4(s.c.y), b: 1 }, { x: r4(s.c.x - s.r), y: r4(s.c.y), b: 1 }], cerrado: true };
}
