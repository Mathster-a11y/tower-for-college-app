/**
 * Contornos por tangencia (pedido del usuario, 25/12):
 *  - correa: el contorno que abraza varias formas, con rectas tangentes entre una y otra (con separación, si se pide);
 *  - por tangentes: una curva cerrada que apoya en cada lado de un polígono; mover un vértice cambia solo esa parte;
 *  - inscripto: el círculo más grande que entra en un contorno; circunscripto: el más chico que contiene lo elegido.
 */
import type { Punto, Vertice } from './silueta';
import { curvaturaTramo, derivada, direccionTramo, masCercano, pedazo, puntoTramo, tramosDeContorno, type Curva, type Tramo } from './tangencias';
import { dentro } from './areas';

type P = Punto;
const mas = (a: P, b: P, k = 1): P => ({ x: a.x + b.x * k, y: a.y + b.y * k });
const me = (a: P, b: P): P => ({ x: a.x - b.x, y: a.y - b.y });
const po = (a: P, b: P) => a.x * b.x + a.y * b.y;
const cr = (a: P, b: P) => a.x * b.y - a.y * b.x;
const H = (a: P) => Math.hypot(a.x, a.y);
const de = (w: number): P => ({ x: Math.cos(w), y: Math.sin(w) });
const r6 = (v: number) => Math.round(v * 1e6) / 1e6 + 0;
const red = (q: P): P => ({ x: r6(q.x), y: r6(q.y) });
export const limpio = (z: Vertice): Vertice => ({ ...red(z), ...(z.b ? { b: +z.b.toFixed(8) } : {}), ...(z.c1 && z.c2 ? { c1: red(z.c1), c2: red(z.c2) } : {}) });
const TAU = 2 * Math.PI;

/** Bézier de a hasta b con esas direcciones que pasa por el medio que se le da (para pedazos cortos de otra curva) */
export function bezPor(a: P, ua: P, b: P, ub: P, medio: P): { c1: P; c2: P } {
  const c = H(me(b, a)), q = { x: (8 / 3) * (medio.x - (a.x + b.x) / 2), y: (8 / 3) * (medio.y - (a.y + b.y) / 2) }, det = -cr(ua, ub);
  // 3/8 (α·ua − β·ub) = medio − (a + b)/2
  let al = c / 3, be = c / 3; if (Math.abs(det) > 1e-4) { const x = -cr(q, ub) / det, y = cr(ua, q) / det; if (x > 0.05 * c && x < 2 * c && y > 0.05 * c && y < 2 * c) { al = x; be = y; } }
  return { c1: mas(a, ua, al), c2: mas(b, ub, -be) };
}

// ---------------------------------------------------------------- correa
/** lo que más sale en la dirección w: un vértice («clave» por posición), un arco o una Bézier */
interface Sale { clave: string; d: number; p: P; T?: Tramo; t?: number; w: number }
function saliente(ts: { T: Tramo; k: string }[], w: number): Sale {
  const u = de(w); let m: Sale | null = null;
  const punta = (p: P) => { const d = po(p, u); if (!m || d > m.d + 1e-10) m = { clave: `p${p.x.toFixed(5)},${p.y.toFixed(5)}`, d, p, w }; };
  for (const { T, k } of ts) {
    if (T.k === 'arco') { let x = ((w - T.a0) * Math.sign(T.da)) % TAU; if (x < 0) x += TAU; if (x <= Math.abs(T.da) + 1e-9) { const p = mas(T.c, u, T.r), d = po(p, u); if (!m || d > (m as Sale).d - 1e-10) m = { clave: `a${T.c.x.toFixed(5)},${T.c.y.toFixed(5)},${T.r.toFixed(5)}`, d, p, T, w }; continue; } }
    if (T.k === 'bez') {
      if (m && Math.max(...T.p.map(q => po(q, u))) < (m as Sale).d) continue;              // todo adentro: ni se mira
      const f = (t: number) => po(puntoTramo(T, t), u); let b = 0, fb = -Infinity; for (let i = 0; i <= 16; i++) { const v = f(i / 16); if (v > fb) { fb = v; b = i / 16; } }
      let x = Math.max(0, b - 1 / 16), y = Math.min(1, b + 1 / 16); const g = (t: number) => po(derivada(T, t), u);
      if (g(x) > 0 && g(y) < 0) { for (let i = 0; i < 44; i++) { const z = (x + y) / 2; if (g(z) > 0) x = z; else y = z; } const t = (x + y) / 2, p = puntoTramo(T, t), d = po(p, u); if (t > 1e-7 && t < 1 - 1e-7) { if (!m || d > (m as Sale).d + 1e-10) m = { clave: k, d, p, T, t, w }; continue; } }
    }
    punta(puntoTramo(T, 0)); punta(puntoTramo(T, 1));
  }
  return m!;
}
export function correa(curvas: Curva[], sep = 0): Vertice[] | { error: string } {
  const ts = curvas.flatMap((c, i) => c.tramos.filter(T => !(T.k === 'recta' && T.inf)).map((T, j) => ({ T, k: `b${i}:${j}` })));
  if (!ts.length) return { error: 'Tocá al menos una forma.' };
  // se da la vuelta mirando qué sale más; donde cambia de una forma a otra, ahí va la recta
  const igual = (a: Sale, b: Sale) => a.clave === b.clave && (a.t === undefined || Math.abs(a.t - b.t!) < 0.03), lista: { s: Sale; corte: boolean }[] = [];
  const entre = (a: Sale, b: Sale) => { if (igual(a, b)) { lista.push({ s: b, corte: false }); return; } if (b.w - a.w < 1e-11) { lista.push({ s: b, corte: true }); return; } const m = saliente(ts, (a.w + b.w) / 2); entre(a, m); entre(m, b); };
  const N = 240, w0 = 0.0123; let ant = saliente(ts, w0); lista.push({ s: ant, corte: false });
  for (let i = 1; i <= N; i++) { const b = saliente(ts, w0 + (TAU * i) / N); entre(ant, b); ant = b; }
  type Tramada = { a: Sale; b: Sale }; const rs: Tramada[] = [];
  lista.forEach(({ s, corte }) => { const r = rs[rs.length - 1]; if (!r || corte) rs.push({ a: s, b: s }); else r.b = s; });
  if (rs.length > 1 && igual(rs[rs.length - 1].b, rs[0].a)) { const u = rs.pop()!; rs[0] = { a: { ...u.a, w: u.a.w - TAU }, b: rs[0].b }; }
  const out: Vertice[] = [], arco = (c: P, r: number, a: number, b: number) => { const n = b - a > Math.PI + 1e-9 ? 2 : 1; for (let i = 0; i < n; i++) out.push({ ...mas(c, de(a + ((b - a) * i) / n), r), b: Math.tan((b - a) / n / 4) }); out.push(mas(c, de(b), r)); };
  for (const { a, b } of rs) {
    const T = a.T;
    if (T || sep > 0) { const l = H(me(mas(b.p, de(b.w), sep), mas(a.p, de(a.w), sep))); if (l < 3e-4 && b.w - a.w < 1) { out.push(mas(a.p, de(a.w), sep)); continue; } }     // (un pedacito perdido en el cambio)
    if (!T) { if (sep > 0) arco(a.p, sep, a.w, b.w); else out.push({ ...a.p }); }
    else if (T.k === 'arco') arco(T.c, T.r + sep, a.w, b.w);
    else if (T.k === 'bez') {
      if (Math.abs(b.t! - a.t!) < 1e-6) { out.push(mas(a.p, de(a.w), sep)); continue; }
      const n = sep > 0 ? Math.max(1, Math.ceil((b.w - a.w) / 0.3), Math.ceil(Math.abs(b.t! - a.t!) / 0.34)) : 1, atras = b.t! < a.t!, pt = (t: number) => { const u = direccionTramo(T, t), v = atras ? mas({ x: 0, y: 0 }, u, -1) : u; return { p: mas(puntoTramo(T, t), { x: v.y, y: -v.x }, sep), u: v }; };
      if (!sep) { const [q0, q1, q2, q3] = T.p, V: Vertice[] = [{ ...q0, c1: q1, c2: q2 }, { ...q3 }], z = pedazo(V[0], V[1], Math.min(a.t!, b.t!), Math.max(a.t!, b.t!)); out.push(...(atras ? [{ ...z.fin, c1: z.v.c2, c2: z.v.c1 } as Vertice, { x: z.v.x, y: z.v.y }] : [z.v, { ...z.fin }])); continue; }
      for (let i = 0; i < n; i++) { const t0 = a.t! + ((b.t! - a.t!) * i) / n, t1 = a.t! + ((b.t! - a.t!) * (i + 1)) / n, x = pt(t0), y = pt(t1); out.push({ ...x.p, ...bezPor(x.p, x.u, y.p, y.u, pt((t0 + t1) / 2).p) }); if (i === n - 1) out.push(y.p); }
    }
  }
  // los finales que coinciden con el comienzo del que sigue sobran
  const v = out.filter((q, i) => { const z = out[(i + 1) % out.length]; return q.b || q.c1 || H(me(z, q)) > 3e-4; }).map(limpio);
  return v.length > 2 || (v.length === 2 && v.some(q => q.b || q.c1)) ? v : { error: 'Lo elegido está todo en una línea: no encierra nada.' };
}

// ---------------------------------------------------------------- curva cerrada por tangentes
export interface PorTangentes { /** el polígono */ v: P[]; /** dónde apoya en cada lado (0 a 1) */ s: number[]; /** cuánto se pega a los vértices: 0,55 casi círculo; 0,67 parábola; 0,9 casi el polígono */ k: number }
export const LLENO: [number, number] = [0.35, 0.95];
export const apoyo = (c: PorTangentes, i: number): P => { const a = c.v[i], b = c.v[(i + 1) % c.v.length]; return mas(a, me(b, a), c.s[i] ?? 0.5); };
export function porTangentes(c: PorTangentes): Vertice[] {
  const n = c.v.length;
  return c.v.map((_, i) => { const q = apoyo(c, i), v = c.v[(i + 1) % n], z = apoyo(c, (i + 1) % n); return limpio({ ...q, c1: mas(q, me(v, q), c.k), c2: mas(z, me(v, z), c.k) }); });
}
/** reconoce una de estas en un contorno guardado, para volver a abrirla */
export function leerPorTangentes(v: Vertice[]): PorTangentes | null {
  const n = v.length; if (n < 3 || v.some(q => !q.c1 || !q.c2)) return null;
  const ps: P[] = [], ks: number[] = [];
  for (let i = 0; i < n; i++) {                                     // el vértice i+1: donde se cortan las tangentes de los apoyos i e i+1
    const a = v[i], b = v[(i + 1) % n], u = me(a.c1!, a), w = me(b, a.c2!), d = cr(u, w); if (Math.abs(d) < 1e-9 * (1 + H(u) * H(w))) return null;
    const t = cr(me(b, a), w) / d, q = mas(a, u, t); if (t < 1) return null; ps.push(q); ks.push(1 / t);
  }
  const k = ks.reduce((x, y) => x + y, 0) / n; if (ks.some(x => Math.abs(x - k) > 0.004)) return null;
  const V = ps.map((_, i) => ps[(i - 1 + n) % n]), s = V.map((a, i) => { const b = V[(i + 1) % n], d = me(b, a); return po(me(v[i], a), d) / (po(d, d) || 1); });
  const c = { v: V, s, k }, w = porTangentes(c); if (s.some(x => x <= 0 || x >= 1)) return null;
  return w.every((q, i) => H(me(q, v[i])) < 2e-3 && H(me(q.c1!, v[i].c1!)) < 5e-3) ? { v: V.map(red), s: s.map(x => +x.toFixed(5)), k: +k.toFixed(4) } : null;
}

// ---------------------------------------------------------------- círculos inscripto y circunscripto
export interface CirculoTg { c: P; r: number; toques: P[] }
/** cada medida, linealizada cerca de q: d + n·δ */
type Medida = { d: number; n: P; p: P };
/** el centro que hace máxima la menor distancia (s = 1) o mínima la mayor (s = −1), mejorando de a pasos desde q */
function afinar(medir: (q: P) => Medida[], q: P, h: number, s: 1 | -1): { q: P; r: number; toques: P[] } {
  const val = (m: Medida[]) => (s > 0 ? Math.min(...m.map(x => x.d)) : Math.max(...m.map(x => x.d)));
  let m = medir(q), r = val(m);
  for (let it = 0; it < 80 && h > 1e-10; it++) {
    // r ≤ d + n·δ (o ≥): con las más ajustadas y sin salirse del cuadrado de lado 2h
    const act = m.filter(x => s * (x.d - r) < 2.9 * h + 1e-9).sort((a, b) => s * (a.d - b.d)).slice(0, 10).map(x => ({ a: x.n.x, b: x.n.y, c: x.d, r: 1 })), caja = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => ({ a: -s * a, b: -s * b, c: s * h, r: 0 })), f = [...act, ...caja];
    let mejor: { x: number; y: number; r: number } | null = null;
    for (let i = 0; i < act.length; i++) for (let j = i + 1; j < f.length; j++) for (let k = j + 1; k < f.length; k++) {
      // f.r·r − a·x − b·y = c
      const [A, B, C] = [f[i], f[j], f[k]], det = A.r * (B.a * C.b - B.b * C.a) - A.a * (B.r * C.b - B.b * C.r) + A.b * (B.r * C.a - B.a * C.r); if (Math.abs(det) < 1e-9) continue;
      const D = (p: number[][]) => p[0][0] * (p[1][1] * p[2][2] - p[1][2] * p[2][1]) - p[0][1] * (p[1][0] * p[2][2] - p[1][2] * p[2][0]) + p[0][2] * (p[1][0] * p[2][1] - p[1][1] * p[2][0]), M = [A, B, C].map(z => [z.r, -z.a, -z.b]), d0 = D(M); if (Math.abs(d0) < 1e-9) continue;
      const sol = [0, 1, 2].map(col => D(M.map((fi, w) => fi.map((v, c) => (c === col ? [A, B, C][w].c : v)))) / d0), [R, x, y] = sol;
      if (f.some(z => s * (z.c + z.a * x + z.b * y - z.r * R) < -1e-9)) continue;
      if (!mejor || s * (R - mejor.r) > 1e-10 || (Math.abs(R - mejor.r) <= 1e-10 && x * x + y * y < mejor.x ** 2 + mejor.y ** 2)) mejor = { x, y, r: R };
    }
    if (!mejor) { h /= 3; continue; }
    const q2 = { x: q.x + mejor.x, y: q.y + mejor.y }, m2 = medir(q2), r2 = val(m2);
    if (s * (r2 - r) > 1e-13) { const g = s * (r2 - r); q = q2; m = m2; r = r2; if (g < 0.25 * s * (mejor.r - r + g)) h /= 2; } else h /= 4;
  }
  const toques: P[] = []; m.filter(x => Math.abs(x.d - r) < 2e-5 * (1 + r)).forEach(x => { if (!toques.some(p => H(me(p, x.p)) < 1e-3)) toques.push(x.p); });
  return { q, r, toques };
}
const poligono = (T: Tramo[]): P[] => T.flatMap(t => { const n = t.k === 'recta' ? 1 : t.k === 'arco' ? Math.max(3, Math.ceil(Math.abs(t.da) / 0.07)) : 16; return Array.from({ length: n }, (_, i) => puntoTramo(t, i / n)); });

/** el círculo más grande que entra en el contorno (cerrado), sin pisar lo que haya que esquivar */
export function inscripto(cont: Tramo[], esquivar: Tramo[][] = []): CirculoTg | { error: string } {
  const pol = poligono(cont), obs = esquivar.map(poligono).filter(q => q.length > 2 && q.some(p => dentro(p, pol))); if (pol.length < 3) return { error: 'El contorno no está cerrado.' };
  const segs = [pol, ...obs].flatMap(q => q.map((a, i) => [a, q[(i + 1) % q.length]] as [P, P])), ok = (q: P) => dentro(q, pol) && !obs.some(o => dentro(q, o));
  const dist = (q: P) => { let d = Infinity; for (const [a, b] of segs) { const dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / L)) : 0, ex = q.x - a.x - t * dx, ey = q.y - a.y - t * dy, e = ex * ex + ey * ey; if (e < d) d = e; } return Math.sqrt(d) * (ok(q) ? 1 : -1); };
  const xs = pol.map(p => p.x), ys = pol.map(p => p.y), x0 = Math.min(...xs), y0 = Math.min(...ys), W = Math.max(...xs) - x0, Hh = Math.max(...ys) - y0, prec = Math.max(W, Hh) / 400;
  const cen = pol.reduce((s, p) => mas(s, p, 1 / pol.length), { x: 0, y: 0 });
  type Cel = { q: P; h: number; d: number; max: number }; const cel = (q: P, h: number): Cel => { const d = dist(q); return { q, h, d, max: d + h * Math.SQRT2 }; };
  // celdas que se parten mientras puedan tener algo mejor
  const h0 = Math.max(Math.min(W, Hh) / 8, Math.max(W, Hh) / 24); let cola: Cel[] = [], mejor = cel(cen, 0); const todas: Cel[] = [mejor];
  for (let x = x0 + h0; x < x0 + W + h0; x += 2 * h0) for (let y = y0 + h0; y < y0 + Hh + h0; y += 2 * h0) cola.push(cel({ x, y }, h0));
  for (let g = 0; g < 12 && cola.length; g++) { cola.forEach(c => { todas.push(c); if (c.d > mejor.d) mejor = c; }); cola = cola.filter(c => c.max > mejor.d + prec).flatMap(c => [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => cel({ x: c.q.x + (a * c.h) / 2, y: c.q.y + (b * c.h) / 2 }, c.h / 2))); }
  if (mejor.d <= 0) return { error: 'No queda lugar para ningún círculo.' };
  const T = [cont, ...esquivar.filter(q => poligono(q).some(p => dentro(p, pol)))].flat().map((t, i): Curva => ({ id: String(i), nombre: '', de: 'camino', tramos: [t] }));
  const medir = (q: P): Medida[] => T.map(c => { const z = masCercano(c, q), d = z.d || 1e-12; return { d: z.d, p: z.p, n: { x: (q.x - z.p.x) / d, y: (q.y - z.p.y) / d } }; });
  // si hay varios lugares igual de buenos, el más cercano al medio
  const cand = todas.filter(c => c.d > mejor.d - 2 * prec).sort((a, b) => H(me(a.q, cen)) - H(me(b.q, cen))), ini = [cand[0], mejor].map(c => afinar(medir, c.q, 4 * prec, 1)); let m = ini[0].r >= ini[1].r - 1e-6 ? ini[0] : ini[1];
  if (m.toques.length === 2) {                                      // dos lados paralelos: se corre hacia el medio mientras no achique
    const n = me(m.toques[1], m.toques[0]), h = H(n), u = { x: -n.y / h, y: n.x / h }, val = (q: P) => Math.min(...medir(q).map(x => x.d)); let k = po(me(cen, m.q), u);
    for (let i = 0; i < 20; i++, k /= 1.5) { const q = mas(m.q, u, k); if (val(q) >= m.r - 1e-7) { m = afinar(medir, q, 1e-6, 1); break; } }
  }
  return { c: red(m.q), r: r6(m.r), toques: m.toques };
}

/** el círculo más chico que contiene todo lo elegido */
export function circunscripto(curvas: Curva[]): CirculoTg | { error: string } {
  const T = curvas.flatMap(c => c.tramos).filter(t => !(t.k === 'recta' && t.inf)); if (!T.length) return { error: 'Tocá al menos una forma.' };
  const lejos = (t: Tramo, q: P): P[] => {
    const e = [puntoTramo(t, 0), puntoTramo(t, 1)]; if (t.k === 'recta') return e;
    if (t.k === 'arco') { const w = Math.atan2(t.c.y - q.y, t.c.x - q.x); let x = ((w - t.a0) * Math.sign(t.da)) % TAU; if (x < 0) x += TAU; return x <= Math.abs(t.da) + 1e-12 || H(me(t.c, q)) < 1e-9 ? [mas(t.c, de(w), t.r)] : e; }
    // todos los lugares que se alejan más que sus vecinos
    const d = (x: number) => H(me(puntoTramo(t, x), q)), v = Array.from({ length: 25 }, (_, i) => d(i / 24)), out: P[] = [];
    v.forEach((z, i) => { if (z < (v[i - 1] ?? -1) || z < (v[i + 1] ?? -1)) return; let b = i / 24, fb = z; for (let h = 1 / 24; h > 1e-9; h /= 2) for (const s of [b - h, b + h]) if (s >= 0 && s <= 1) { const w = d(s); if (w > fb) { fb = w; b = s; } } out.push(puntoTramo(t, b)); });
    return out;
  };
  const medir = (q: P): Medida[] => T.flatMap(t => lejos(t, q)).map(p => { const d = H(me(q, p)) || 1e-12; return { d, p, n: { x: (q.x - p.x) / d, y: (q.y - p.y) / d } }; });
  const ps = poligono(T), cen = ps.reduce((s, p) => mas(s, p, 1 / ps.length), { x: 0, y: 0 }), R = Math.max(...ps.map(p => H(me(p, cen)))) || 1, m = afinar(medir, cen, R, -1);
  if (m.r < 0.01) return { error: 'Lo elegido es un punto.' };
  return { c: red(m.q), r: r6(m.r), toques: m.toques };
}
export const circuloV = (c: P, r: number): Vertice[] => [{ x: r6(c.x + r), y: r6(c.y), b: 1 }, { x: r6(c.x - r), y: r6(c.y), b: 1 }];
/** el radio más chico de un contorno, sin mirar los quiebres */
export const radioMenor = (v: Vertice[]) => { let k = 0; tramosDeContorno(v).forEach(T => { for (let i = 0; i <= 12; i++) k = Math.max(k, Math.abs(curvaturaTramo(T, i / 12))); }); return k > 1e-6 ? 1 / k : Infinity; };

// ---------------------------------------------------------------- las tres que abrazan o caben, juntas
export type Abrazo = 'correa' | 'inscripto' | 'circunscripto';
export const esAbrazo = (q: string): q is Abrazo => q === 'correa' || q === 'inscripto' || q === 'circunscripto';
/** el contorno al que pertenece una curva: «losa», «c:c2», «m:M1:0»… */
export const lazoDe = (idCurva: string) => { const q = idCurva.split(':'); return q[0] === 'g' ? idCurva : q.slice(0, -1).join(':'); };
/** los contornos cerrados que forman esas curvas */
export function lazos(cs: Curva[]): { id: string; curvas: Curva[]; tramos: Tramo[] }[] {
  const g = new Map<string, Curva[]>(); cs.forEach(c => { const k = lazoDe(c.id); g.set(k, [...(g.get(k) ?? []), c]); });
  return [...g].map(([id, curvas]) => ({ id, curvas, tramos: curvas.flatMap(c => c.tramos) })).filter(({ tramos: T }) => !T.some(t => t.k === 'recta' && t.inf) && H(me(puntoTramo(T[T.length - 1], 1), puntoTramo(T[0], 0))) < 1e-4);
}
export type Hecho = { v: Vertice[]; circ?: CirculoTg };
/** «sep» es lo que se separa: hacia afuera en la correa y el circunscripto, hacia adentro en el inscripto */
export function abrazar(que: Abrazo, sep: number, curvas: Curva[], esquivar: Tramo[][] = []): Hecho | { error: string } {
  if (que === 'correa') { const v = correa(curvas, sep); return 'error' in v ? v : { v }; }
  const k = que === 'inscripto' ? inscripto(curvas.flatMap(c => c.tramos), esquivar) : circunscripto(curvas); if ('error' in k) return k;
  const r = r6(k.r + (que === 'inscripto' ? -sep : sep)); return r < 0.05 ? { error: 'Con esa separación no queda círculo.' } : { v: circuloV(k.c, r), circ: { ...k, r } };
}
/** la curva por tangentes más parecida a un contorno: donde dobla, el vértice va donde se cortan las tangentes, y los apoyos quedan donde la línea ya tocaba */
export function desdeContorno(v: Vertice[]): PorTangentes | null {
  const pts: P[] = [], push = (p: P) => { if (!pts.length || H(me(p, pts[pts.length - 1])) > 0.02) pts.push(p); };
  tramosDeContorno(v).forEach(T => {
    if (T.k === 'recta') { push(puntoTramo(T, 0)); push(puntoTramo(T, 1)); return; }
    // se corta donde cambia de lado la curvatura, y cada 80° de giro
    const N = 48, cortes = [0]; let g = 0, s0 = 0;
    for (let i = 0; i < N; i++) { const a = direccionTramo(T, i / N), b = direccionTramo(T, (i + 1) / N), d = Math.atan2(cr(a, b), po(a, b)), s = Math.abs(d) < 1e-7 ? 0 : Math.sign(d); if (i && ((s && s0 && s !== s0) || Math.abs(g + d) > 1.4)) { cortes.push(i / N); g = 0; } g += d; if (s) s0 = s; }
    cortes.push(1); push(puntoTramo(T, 0));
    for (let i = 1; i < cortes.length; i++) { const x = cortes[i - 1], y = cortes[i], a = puntoTramo(T, x), b = puntoTramo(T, y), ua = direccionTramo(T, x), ub = direccionTramo(T, y), d = cr(ua, ub); if (Math.abs(d) > 0.03) { const t = cr(me(b, a), ub) / d, q = mas(a, ua, t); if (t > 0 && po(me(b, q), ub) > 0) push(q); } push(b); }
  });
  if (pts.length > 1 && H(me(pts[0], pts[pts.length - 1])) < 0.02) pts.pop();
  // los que están en medio de un lado no son vértices: marcan dónde apoya
  type V = { p: P; en: P[] }; const o: V[] = pts.map(p => ({ p, en: [] }));
  for (let i = 0, vueltas = 0; i < o.length && o.length > 3 && vueltas < 999; vueltas++) {
    const n = o.length, a = o[(i - 1 + n) % n], b = o[i], c = o[(i + 1) % n], u = me(b.p, a.p), w = me(c.p, b.p);
    if (Math.abs(cr(u, w)) < 0.06 * H(u) * H(w) && po(u, w) > 0) { a.en.push(b.p, ...b.en); o.splice(i, 1); i = Math.max(0, i - 1); } else i++;
  }
  if (o.length < 3) return null;
  const s = o.map((z, i) => { const d = me(o[(i + 1) % o.length].p, z.p); if (!z.en.length) return 0.5; const m = z.en.reduce((q, p) => mas(q, p, 1 / z.en.length), { x: 0, y: 0 }); return +Math.max(0.05, Math.min(0.95, po(me(m, z.p), d) / po(d, d))).toFixed(4); });
  return { v: o.map(z => red(z.p)), s, k: 0.6 };
}
