/**
 * Cónicas y catenaria (pedido del usuario, 25/12): arcos de elipse, parábola o hipérbola entre dos puntas, y la curva de
 * un cable colgado. Todos se definen igual: las dos puntas A y B y el punto V donde se cortan sus tangentes.
 *
 *  - Cónica: un solo número más, ρ. El medio del arco queda a la proporción ρ del camino que va del medio de la cuerda a V:
 *    menos de 0,5 es elipse; 0,5, parábola; más de 0,5, hipérbola.
 *  - Catenaria: con A, B y V alcanza; sale sola hacia dónde «cuelga».
 *
 * Se guardan como Bézier cortas, a menos de 1 mm de la curva exacta.
 */
import type { Punto, Vertice } from './silueta';

type P = Punto;
const mas = (a: P, b: P, k = 1): P => ({ x: a.x + b.x * k, y: a.y + b.y * k });
const me = (a: P, b: P): P => ({ x: a.x - b.x, y: a.y - b.y });
const po = (a: P, b: P) => a.x * b.x + a.y * b.y;
const cr = (a: P, b: P) => a.x * b.y - a.y * b.x;
const H = (a: P) => Math.hypot(a.x, a.y);
const un = (a: P): P => { const h = H(a) || 1; return { x: a.x / h, y: a.y / h }; };
const medio = (a: P, b: P): P => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

// con más decimales que lo demás: cerca de una punta los pedazos son de milímetros
const r8 = (v: number) => Math.round(v * 1e8) / 1e8 + 0, r8p = (q: P): P => ({ x: r8(q.x), y: r8(q.y) }), limpio = (z: Vertice): Vertice => ({ ...r8p(z), ...(z.c1 && z.c2 ? { c1: r8p(z.c1), c2: r8p(z.c2) } : {}) });

export interface Conica { a: P; b: P; /** donde se cortan las tangentes de las puntas */ v: P; rho: number; /** es una catenaria (ρ no cuenta) */ cat?: boolean }
export const RHO: [number, number] = [0.05, 0.95];

/** ¿se puede dibujar? */
export function problemaConica(c: Conica): string | null {
  const D = H(me(c.b, c.a)); if (D < 0.05) return 'Las dos puntas están pegadas';
  const h = Math.abs(cr(me(c.b, c.a), me(c.v, c.a))) / D; if (h < 1e-3 * D || h < 0.002) return 'Así es una recta: alejá la punta de las tangentes';
  if (H(me(c.v, c.a)) > 60 * D) return 'Las tangentes son casi paralelas: se cortan demasiado lejos';
  return null;
}
/** la curva exacta, recorrida de A a B: punto y dirección para s de 0 a 1 */
function exacta(c: Conica): { giro: number; en: (s: number) => { p: P; u: P }; largo?: number; eje?: P } {
  const uA = un(me(c.v, c.a)), uB = un(me(c.b, c.v)), giro = Math.atan2(cr(uA, uB), po(uA, uB)), sg = Math.sign(giro) || 1;
  if (!c.cat) {
    const w = c.rho / (1 - c.rho);
    const en = (t: number) => { const u = 1 - t, a = u * u, b = 2 * u * t * w, d = t * t, W = a + b + d, p = { x: (a * c.a.x + b * c.v.x + d * c.b.x) / W, y: (a * c.a.y + b * c.v.y + d * c.b.y) / W };
      // tangente: del punto entre A y V al punto entre V y B (de Casteljau racional)
      const q0 = { x: (u * c.a.x + t * w * c.v.x) / (u + t * w), y: (u * c.a.y + t * w * c.v.y) / (u + t * w) }, q1 = { x: (u * w * c.v.x + t * c.b.x) / (u * w + t), y: (u * w * c.v.y + t * c.b.y) / (u * w + t) }; return { p, u: un(me(q1, q0)) }; };
    return { giro, en: t => (t <= 0 ? { p: c.a, u: uA } : t >= 1 ? { p: c.b, u: uB } : en(t)) };
  }
  // catenaria: y = a·cosh(x/a) en unos ejes girados ψ. Con φ el ángulo de la tangente en esos ejes: x = a·asinh(tan φ), y = a/cos φ.
  // ψ sale de que la cuerda tenga la dirección que corresponde (siempre hay una sola solución)
  const m = (q: P): P => ({ x: q.x, y: q.y * sg }), A = m(c.a), B = m(c.b), tA = Math.atan2(m(uA).y, m(uA).x), g = Math.abs(giro), tB = tA + g, C = me(B, A), tC = tA + Math.atan2(cr(m(uA), un(C)), po(m(uA), un(C)));
  const X = (f: number) => Math.asinh(Math.tan(f)), Y = (f: number) => 1 / Math.cos(f), G = (ps: number) => Math.atan2(Y(tB - ps) - Y(tA - ps), X(tB - ps) - X(tA - ps)) + ps - tC;
  let x = tB - Math.PI / 2 + 1e-9, y = tA + Math.PI / 2 - 1e-9; for (let i = 0; i < 80; i++) { const z = (x + y) / 2; if (G(z) > 0) x = z; else y = z; }
  const ps = (x + y) / 2, fA = tA - ps, fB = tB - ps, k = H(C) / Math.hypot(X(fB) - X(fA), Y(fB) - Y(fA)), co = Math.cos(ps), si = Math.sin(ps);
  const en = (f: number) => { const p = { x: k * (X(f) - X(fA)), y: k * (Y(f) - Y(fA)) }, u = { x: Math.cos(f), y: Math.sin(f) }, gi = (q: P): P => m({ x: q.x * co - q.y * si, y: q.x * si + q.y * co }), d = gi(p); return { p: mas(c.a, d), u: gi(u) }; };
  return { giro, en: s => (s <= 0 ? { p: c.a, u: uA } : s >= 1 ? { p: c.b, u: uB } : en(fA + (fB - fA) * s)), largo: k * (Math.tan(fB) - Math.tan(fA)), eje: un(m({ x: -si, y: co })) };
}
/** el recorrido en partes parejas, mitad por giro y mitad por avance: así ningún pedazo queda minúsculo ni gira de más */
function parejo(c: Conica, e: ReturnType<typeof exacta>): (x: number) => number {
  const uA = un(me(c.v, c.a)), uB = un(me(c.b, c.v)), d = un(mas(uA, uB)), W = po(me(c.b, c.a), d) || 1;
  const f = (s: number) => { const { p, u } = e.en(s); return Math.atan2(cr(uA, u), po(uA, u)) / e.giro / 2 + po(me(p, c.a), d) / W / 2; };
  return x => { if (x <= 0) return 0; if (x >= 1) return 1; let a = 0, b = 1; for (let i = 0; i < 44; i++) { const z = (a + b) / 2; if (f(z) < x) a = z; else b = z; } return (a + b) / 2; };
}
/** los vértices (Bézier) del arco */
export function conicaV(c: Conica): Vertice[] {
  const e = exacta(c), n = Math.max(4, Math.ceil(Math.abs(e.giro) / 0.3)), pj = parejo(c, e), ss = Array.from({ length: n + 1 }, (_, i) => pj(i / n)), ps = ss.map(x => e.en(x)), out: Vertice[] = [];
  for (let i = 0; i < n; i++) {
    // cada pedazo es otra curva con su propio V: las manijas van hacia ahí, y el medio cae donde la curva cruza la línea que va del medio de la cuerda a V
    const A = ps[i], B = ps[i + 1], d = cr(A.u, B.u), V = mas(A.p, A.u, cr(me(B.p, A.p), B.u) / d), M = medio(A.p, B.p), l = me(V, M); let x = ss[i], y = ss[i + 1]; const lado = (s: number) => cr(l, me(e.en(s).p, M)), f = lado(x);
    for (let j = 0; j < 40; j++) { const z = (x + y) / 2; if (lado(z) * f > 0) x = z; else y = z; }
    const k = Math.min(0.98, ((4 / 3) * po(me(e.en((x + y) / 2).p, M), l)) / po(l, l)); out.push({ ...A.p, c1: mas(A.p, me(V, A.p), k), c2: mas(B.p, me(V, B.p), k) });
  }
  out.push({ ...ps[n].p }); return out.map(limpio);
}
export function medidasConica(c: Conica): { largo: number; flecha: number; /** donde está más lejos de la cuerda */ medio: P; /** hacia dónde cuelga */ eje?: P } {
  const e = exacta(c), u = un(me(c.b, c.a)); let L = e.largo ?? 0;
  if (e.largo === undefined) { let q = c.a; const N = 200, pj = parejo(c, e); for (let i = 1; i <= N; i++) { const p = e.en(pj(i / N)).p; L += H(me(p, q)); q = p; } }
  // el lugar donde la tangente es paralela a la cuerda
  const uA = un(me(c.v, c.a)), s = Math.abs(Math.atan2(cr(uA, u), po(uA, u))) / Math.abs(e.giro), p = c.cat ? e.en(s).p : mas(medio(c.a, c.b), me(c.v, medio(c.a, c.b)), c.rho);
  return { largo: L, flecha: Math.abs(cr(u, me(p, c.a))), medio: p, eje: e.eje };
}
export const nombreConica = (c: Conica): string => {
  if (c.cat) return 'catenaria';
  if (Math.abs(c.rho - 0.5) < 0.004) return 'parábola';
  if (c.rho > 0.5) return 'hipérbola';
  const x = me(c.a, c.v), y = me(c.b, c.v), w = Math.sqrt((1 - po(un(x), un(y))) / 2);
  return Math.abs(H(x) - H(y)) < 2e-3 * H(x) && Math.abs(c.rho - w / (1 + w)) < 0.003 ? 'arco de círculo' : 'elipse';
};
/** cambia la flecha o el largo corriendo V en línea recta desde «o» (una punta tangente, o el medio de la cuerda si las dos están sueltas) */
export function conFlecha(c: Conica, f: number, o?: P): Conica { return escalar(c, x => medidasConica(x).flecha, f, o); }
export function conLargo(c: Conica, L: number, o?: P): Conica | null { return L > H(me(c.b, c.a)) * 1.0005 ? escalar(c, x => medidasConica(x).largo, L, o) : null; }
function escalar(c: Conica, f: (c: Conica) => number, val: number, o = medio(c.a, c.b)): Conica {
  const con = (k: number): Conica => ({ ...c, v: mas(o, me(c.v, o), k) }); let x = -7, y = 5; for (let i = 0; i < 44; i++) { const z = (x + y) / 2; if (f(con(Math.exp(z))) < val) x = z; else y = z; }
  return con(Math.exp((x + y) / 2));
}
/** donde se cortan las tangentes de las dos puntas (null: paralelas, o en la misma recta) */
export function corteTangentes(a: P, ua: P, b: P, ub: P, min = 0.02): P | null {
  const d = cr(ua, ub); if (Math.abs(d) < min) return null;
  const v = mas(a, ua, cr(me(b, a), ub) / d); return H(me(v, a)) < 1e-3 || H(me(v, b)) < 1e-3 ? null : v;
}
/** V sobre la tangente de una punta, a la misma distancia de las dos (null: la otra punta está al costado, a 90°) */
export function isosceles(a: P, ua: P, b: P): P | null { const c = me(b, a), x = 2 * po(ua, c); return Math.abs(x) < 0.03 * H(c) || Math.abs(cr(ua, c)) < 0.01 * H(c) ? null : mas(a, ua, po(c, c) / x); }

/** reconoce una cónica o una catenaria en un camino guardado, para volver a abrirla */
export function leerConica(v: Vertice[]): Conica | null {
  const n = v.length - 1; if (n < 4 || n > 14 || v.slice(0, -1).some(q => !q.c1 || !q.c2)) return null;
  const p = (q: P): P => ({ x: q.x, y: q.y }), a = p(v[0]), b = p(v[n]), ua = un(me(v[0].c1!, a)), ub = un(me(b, v[n - 1].c2!)), V = corteTangentes(a, ua, b, ub, 1e-5); if (!V || po(me(V, a), ua) <= 0 || po(me(b, V), ub) <= 0) return null;
  const parecida = (c: Conica) => { if (problemaConica(c)) return false; const w = conicaV(c); return w.length === v.length && w.every((q, i) => H(me(q, v[i])) < 3e-3 + 2e-4 * H(me(b, a))); };
  const cat: Conica = { a, b, v: V, rho: 0.5, cat: true }; if (parecida(cat)) return cat;
  // ρ: por un punto del medio de la curva, que cumple la ecuación de la cónica en coordenadas de A, V y B
  const q = v[n >> 1], ar = cr(me(V, a), me(b, a)), la = cr(me(V, q), me(b, q)) / ar, lb = cr(me(V, a), me(q, a)) / ar, lv = 1 - la - lb; if (la <= 0 || lb <= 0 || lv <= 0) return null;
  const w = lv / (2 * Math.sqrt(la * lb)), c: Conica = { a, b, v: V, rho: w / (1 + w) }; return parecida(c) ? { ...c, rho: Math.abs(c.rho - 0.5) < 5e-4 ? 0.5 : +c.rho.toFixed(4) } : null;
}
