/**
 * Suavizar una curva (pedido del usuario, 25/12). Donde un lado recto sigue en un arco no hay quiebre, pero la curvatura
 * salta de golpe y se nota en el reflejo de un vidrio. Dos maneras de repartir ese salto, sin correr la línea más de lo
 * que se diga:
 *  - «uniones»: solo se cambia alrededor de cada unión, con una curva que tiene la misma curvatura de cada lado (la de
 *    curvaLibre.ts). Lo demás queda igual: los tramos rectos siguen rectos y los arcos, arcos.
 *  - «toda»: la curva entera pasa a ser un spline (curvatura continua en todos lados). Para un dibujo a mano con ondas.
 */
import type { Punto, Vertice } from './silueta';
import { areaSilueta } from './silueta';
import { curvaturaTramo, derivada, direccionTramo, masCercano, pedazo, puntoTramo, tramosDeContorno, type Tramo } from './tangencias';
import { trio } from './curvaLibre';

type P = Punto;
type Bz = [P, P, P, P];
const mas = (a: P, b: P, k = 1): P => ({ x: a.x + b.x * k, y: a.y + b.y * k });
const me = (a: P, b: P): P => ({ x: a.x - b.x, y: a.y - b.y });
const po = (a: P, b: P) => a.x * b.x + a.y * b.y;
const cr = (a: P, b: P) => a.x * b.y - a.y * b.x;
const H = (a: P) => Math.hypot(a.x, a.y);
const r6 = (v: number) => Math.round(v * 1e6) / 1e6 + 0;
const red = (q: P): P => ({ x: r6(q.x), y: r6(q.y) });
const limpio = (z: Vertice): Vertice => ({ ...red(z), ...(z.b ? { b: +z.b.toFixed(8) } : {}), ...(z.c1 && z.c2 ? { c1: red(z.c1), c2: red(z.c2) } : {}) });

/** un vértice donde la línea se quiebra o la curvatura salta */
export interface Union { i: number; p: P; quiebre: boolean; /** cuánto salta la curvatura (1/m) */ salto: number }
const SALTO = 0.003, GIRO = (0.6 * Math.PI) / 180;
/** los lados, uno por vértice (los de largo cero no cuentan) */
const ladosDe = (v: Vertice[], cerrado: boolean) => tramosDeContorno(v, cerrado);
export function uniones(v: Vertice[], cerrado: boolean): Union[] {
  const T = ladosDe(v, cerrado), n = T.length, out: Union[] = [];
  for (let k = cerrado ? 0 : 1; k < n; k++) {
    const a = T[(k - 1 + n) % n], b = T[k], u = direccionTramo(a, 1), w = direccionTramo(b, 0), giro = Math.abs(Math.atan2(cr(u, w), po(u, w))), salto = Math.abs(curvaturaTramo(b, 0) - curvaturaTramo(a, 1));
    if (giro > GIRO) out.push({ i: b.lado, p: puntoTramo(b, 0), quiebre: true, salto }); else if (salto > SALTO) out.push({ i: b.lado, p: puntoTramo(b, 0), quiebre: false, salto });
  }
  return out;
}
/** el radio más chico de la curva (sin contar los quiebres) */
export function radioMinimo(v: Vertice[], cerrado: boolean): number {
  let k = 0; ladosDe(v, cerrado).forEach(T => { for (let i = 0; i <= 16; i++) k = Math.max(k, Math.abs(curvaturaTramo(T, i / 16))); });
  return k > 1e-6 ? 1 / k : Infinity;
}

export interface Suave { v: Vertice[]; /** lo más que se corrió la línea (m) */ desvio: number; /** cuántas uniones quedaron sin salto */ hechas: number }
export interface OpSuavizar { modo: 'uniones' | 'toda'; /** lo más que se puede correr (m) */ tope: number; /** qué uniones se tocan; sin decirlo, todos los saltos y ningún quiebre */ cuales?: (u: Union) => boolean }

const largoTramo = (T: Tramo): number => { if (T.k === 'recta') return H(me(T.b, T.a)); if (T.k === 'arco') return Math.abs(T.da) * T.r; let l = 0; for (let i = 0; i < 48; i++) l += H(derivada(T, (i + 0.5) / 48)) / 48; return l; };
/** el parámetro que está a la distancia s del comienzo */
const paramEn = (T: Tramo, L: number, s: number): number => { if (T.k !== 'bez') return s / L; let x = 0, l = 0; const N = 96; for (; x < N; x++) { const d = H(derivada(T, (x + 0.5) / N)) / N; if (l + d >= s) return (x + (s - l) / d) / N; l += d; } return 1; };

/** la unión entre el lado A (cortado en ta) y el B (en tb): misma dirección y curvatura que cada uno */
function enlace(A: Tramo, ta: number, B: Tramo, tb: number): Bz[] {
  const a = puntoTramo(A, ta), b = puntoTramo(B, tb), u = direccionTramo(A, ta), w = direccionTramo(B, tb), c = H(me(b, a)), giro = Math.abs(Math.atan2(cr(u, w), po(u, w))), k0 = curvaturaTramo(A, ta), k1 = curvaturaTramo(B, tb);
  let m: { z: Bz[]; e: number } | null = null;
  for (const f of [0.8, 0.9, 1, 1.1, 1.22, 1.36, 1.5]) {
    const l = (f * c) / (3 * Math.cos(giro / 4) ** 2), z = trio([a, mas(a, u, l), mas(b, w, -l), b], k0, k1); let e = 0;
    z.forEach(p => { const T: Tramo = { lado: 0, k: 'bez', p }; let q = curvaturaTramo(T, 0); for (let i = 1; i <= 6; i++) { const k = curvaturaTramo(T, i / 6); e += (k - q) ** 2 / Math.max(1e-9, H(derivada(T, (i - 0.5) / 6))); q = k; } });
    if (!m || e < m.e) m = { z, e };
  }
  return m!.z;
}

export function suavizar(v: Vertice[], cerrado: boolean, o: OpSuavizar): Suave | { error: string } {
  if (!(o.tope > 0)) return { error: 'Escribí cuánto se puede correr la línea.' };
  if (v.length < (cerrado ? 2 : 2)) return { error: 'Le faltan puntos.' };
  return o.modo === 'toda' ? todaLaCurva(v, cerrado, o) : enUniones(v, cerrado, o);
}

function enUniones(v: Vertice[], cerrado: boolean, o: OpSuavizar): Suave | { error: string } {
  const T = ladosDe(v, cerrado), n = T.length, L = T.map(largoTramo), cual = o.cuales ?? (u => !u.quiebre), us = uniones(v, cerrado).filter(cual);
  if (!us.length) return { error: uniones(v, cerrado).length ? 'Los saltos que quedan son quiebres: tocá los que quieras redondear.' : 'La curvatura ya es pareja: no hay nada para suavizar.' };
  const k = us.map(u => T.findIndex(t => t.lado === u.i)), toca = new Set(k), sig = (i: number) => (i + 1) % n;
  // cada lado se reparte por mitades si tiene una unión en cada punta; si no, se puede usar casi entero
  const corte0 = new Array<number>(n).fill(0), corte1 = new Array<number>(n).fill(0), pieza = new Map<number, Bz[]>(); let desvio = 0;
  for (const j of k) {
    const i = (j - 1 + n) % n, A = T[i], B = T[j], libre = (lado: number, otra: boolean) => L[lado] * (otra ? 0.5 : 0.96);
    const max = Math.min(libre(i, toca.has(i) && (cerrado || i > 0)), libre(j, toca.has(sig(j)) && (cerrado || sig(j) > 0))), esq = puntoTramo(B, 0), dos = { id: '', nombre: '', de: 'camino' as const, tramos: [A, B] };
    const prueba = (d: number) => {
      const ta = paramEn(A, L[i], L[i] - d), tb = paramEn(B, L[j], d), z = enlace(A, ta, B, tb), pts = z.flatMap(p => [0.2, 0.4, 0.6, 0.8, 1].map(t => puntoTramo({ lado: 0, k: 'bez', p }, t)));
      return { ta, tb, z, dev: Math.max(...pts.map(q => masCercano(dos, q).d), Math.min(...pts.map(q => H(me(q, esq))) , Infinity) * (H(me(esq, puntoTramo(A, 1))) < 1e-6 && Math.abs(cr(direccionTramo(A, 1), direccionTramo(B, 0))) > 0.01 ? 1 : 0)) };
    };
    let x = 0, y = max, m = prueba(max);
    if (m.dev > o.tope) { let b: typeof m | null = null; for (let h = 0; h < 22; h++) { const d = (x + y) / 2, q = prueba(d); if (q.dev <= o.tope) { x = d; b = q; } else y = d; } if (!b) continue; m = b; }
    corte1[i] = 1 - m.ta; corte0[j] = m.tb; pieza.set(j, m.z); desvio = Math.max(desvio, m.dev);
  }
  if (!pieza.size) return { error: 'Con ese tope no se puede. Subilo un poco.' };
  const out: Vertice[] = [];
  for (let i = 0; i < n; i++) {
    pieza.get(i)?.forEach(p => out.push({ ...p[0], c1: p[1], c2: p[2] }));
    const t0 = corte0[i], t1 = 1 - corte1[i], a = v[T[i].lado], b = v[(T[i].lado + 1) % v.length];
    if (t1 - t0 > 1e-6) out.push(t0 < 1e-9 && t1 > 1 - 1e-9 ? { ...a } : pedazo(a, b, t0, t1).v);
  }
  if (!cerrado) out.push({ x: v[v.length - 1].x, y: v[v.length - 1].y });
  return { v: out.map(limpio), desvio, hechas: pieza.size };
}

/** cuánto cambia la curvatura a lo largo (0: recta o círculo). Un salto pesa como si se repartiera en 10 cm */
export function aspereza(T: Tramo[], cerrado: boolean): number {
  let e = 0, a: number | null = null; const salto = (k: number) => { if (a !== null) e += (k - a) ** 2 / 0.1; };
  T.forEach(t => { const n = t.k === 'bez' ? 10 : 1, l = largoTramo(t); let q = curvaturaTramo(t, 0); salto(q); for (let i = 1; i <= n; i++) { const k = curvaturaTramo(t, i / n); e += (k - q) ** 2 / Math.max(1e-9, n > 1 ? H(derivada(t, (i - 0.5) / n)) / n : l); q = k; } a = q; });
  if (cerrado) salto(curvaturaTramo(T[0], 0));
  return e;
}

// ---------------------------------------------------------------- toda la curva: un spline
/** muestra pareja de una cadena de lados: N+1 puntos a distancias iguales */
function parejos(T: Tramo[], N: number): P[] {
  const L = T.map(largoTramo), tot = L.reduce((a, b) => a + b, 0), out: P[] = []; let k = 0, ac = 0;
  for (let i = 0; i <= N; i++) { const s = (tot * i) / N; while (k < T.length - 1 && s > ac + L[k] + 1e-9) ac += L[k++]; out.push(puntoTramo(T[k], Math.min(1, Math.max(0, paramEn(T[k], L[k], Math.min(L[k], s - ac)))))); }
  return out;
}
/** resuelve A·x = b (dos columnas), A simétrica */
function resolverSim(A: number[][], b: P[]): P[] {
  const n = A.length, a = A.map(f => f.slice()), x = b.map(q => ({ ...q }));
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const f = a[j][i] / a[i][i]; if (!f) continue; for (let k = i; k < n; k++) a[j][k] -= f * a[i][k]; x[j].x -= f * x[i].x; x[j].y -= f * x[i].y; }
  for (let i = n - 1; i >= 0; i--) { for (let k = i + 1; k < n; k++) { x[i].x -= a[i][k] * x[k].x; x[i].y -= a[i][k] * x[k].y; } x[i].x /= a[i][i]; x[i].y /= a[i][i]; }
  return x;
}
/** las cuatro funciones de base del tramo m (de M) en u, y sus derivadas respecto de todo el tramo; los nudos se repiten en las puntas si es abierta */
function base(M: number, cerrado: boolean, m: number, u: number): { w: number[]; d: number[] } {
  const nudo = (i: number) => (cerrado ? i : Math.max(0, Math.min(M, i))), t = m + u, N = [1, 0, 0, 0], izq = [0, 0, 0, 0], der = [0, 0, 0, 0]; let N2 = [0, 0, 0];
  for (let j = 1; j <= 3; j++) {
    izq[j] = t - nudo(m + 1 - j); der[j] = nudo(m + j) - t; let s = 0;
    for (let r = 0; r < j; r++) { const x = N[r] / (der[r + 1] + izq[j - r]); N[r] = s + der[r + 1] * x; s = izq[j - r] * x; }
    N[j] = s; if (j === 2) N2 = N.slice(0, 3);
  }
  const q = (i: number) => { const h = nudo(m + i + 1) - nudo(m + i - 2); return h ? 3 / h : 0; };          // (i de 0 a 2: funciones de grado 2)
  const g = N2.map((z, i) => z * q(i));
  return { w: N, d: [-g[0], g[0] - g[1], g[1] - g[2], g[2]] };
}
/** el spline de M tramos más liso que no se aparta de los puntos más que el tope (null: con M no alcanza) */
function ajustar(ps: P[], M: number, cerrado: boolean, tope: number): { v: Vertice[]; desvio: number; nota: number } | null {
  const N = ps.length - 1, nc = cerrado ? M : M + 3, ix = (m: number, k: number) => (cerrado ? (((m + k - 3) % M) + M) % M : m + k), fijo = new Set(cerrado ? [] : [0, nc - 1]);
  const fila = (i: number) => { const t = (M * i) / N, m = Math.min(M - 1, Math.floor(t)); return { m, w: base(M, cerrado, m, t - m).w }; };
  const filas = Array.from({ length: cerrado ? N : N + 1 }, (_, i) => fila(i)), B = Array.from({ length: nc }, () => new Array<number>(nc).fill(0)), D = B.map(f => f.slice()), b = B.map(() => ({ x: 0, y: 0 }));
  filas.forEach(({ m, w }, i) => w.forEach((x, k) => { const p = ix(m, k); b[p].x += x * ps[i].x; b[p].y += x * ps[i].y; w.forEach((y, h) => { B[p][ix(m, h)] += x * y; }); }));
  const q = [-1, 3, -3, 1]; for (let i = 0; i < (cerrado ? nc : nc - 3); i++) q.forEach((x, k) => q.forEach((y, h) => { D[(i + k) % nc][(i + h) % nc] += x * y; }));
  const con = (lam: number) => {
    const A = B.map((f, i) => f.map((x, j) => x + lam * D[i][j] + (i === j ? 1e-9 : 0))), z = b.map(p => ({ ...p }));
    fijo.forEach(i => { const p = i ? ps[N] : ps[0]; for (let j = 0; j < nc; j++) if (j !== i) { z[j].x -= A[j][i] * p.x; z[j].y -= A[j][i] * p.y; A[j][i] = A[i][j] = 0; } A[i][i] = 1; z[i] = { ...p }; });
    const c = resolverSim(A, z), en = (m: number, w: number[]): P => w.reduce((s, x, k) => mas(s, c[ix(m, k)], x), { x: 0, y: 0 });
    return { en, dev: Math.max(...filas.map(({ m, w }, i) => H(me(en(m, w), ps[i])))) };
  };
  if (con(0).dev > tope * 0.8) return null;
  const armar = (m: ReturnType<typeof con>) => {
    const pd = (k: number, u: number) => { const z = base(M, cerrado, k, u); return { p: m.en(k, z.w), d: m.en(k, z.d) }; }, out: Vertice[] = [];
    for (let k = 0; k < M; k++) { const a = pd(k, 0), z = pd(k, 1); out.push({ ...a.p, c1: mas(a.p, a.d, 1 / 3), c2: mas(z.p, z.d, -1 / 3) }); }
    if (!cerrado) out.push({ ...ps[N] });
    return { v: out, desvio: m.dev, nota: aspereza(ladosDe(out, cerrado), cerrado) };
  };
  // de lo más ajustado a lo más liso, hasta el tope: queda la que dobla más pareja (de más, un círculo se achataría)
  let mejor = armar(con(0)); for (let l = -5; l <= 6; l += 0.75) { const z = con(10 ** l); if (z.dev > tope) break; const q = armar(z); if (q.nota < mejor.nota) mejor = q; }
  return mejor;
}
function todaLaCurva(v: Vertice[], cerrado: boolean, o: OpSuavizar): Suave | { error: string } {
  const T = ladosDe(v, cerrado), n = T.length, us = uniones(v, cerrado), cual = o.cuales ?? (() => false), quedan = us.filter(u => u.quiebre && !cual(u)).map(u => T.findIndex(t => t.lado === u.i));
  const cadenas: Tramo[][] = []; let desvio = 0, cambio = false; const out: Vertice[] = [];
  const sueltos = (c: Tramo[]): Vertice[] => { const w = c.map(t => ({ ...v[t.lado] })), f = puntoTramo(c[c.length - 1], 1); return entera ? w : [...w, { ...f }]; };
  const entera = cerrado && !quedan.length;
  if (entera) cadenas.push(T);
  else { const ini = cerrado ? quedan[0] : 0, corta = new Set(quedan); for (let k = 0; k < n; k++) { const i = (ini + k) % n; if (!k || corta.has(i)) cadenas.push([]); cadenas[cadenas.length - 1].push(T[i]); } }
  for (const c of cadenas) {
    if (c.length === 1 && c[0].k !== 'bez') { const a = v[c[0].lado]; out.push({ ...a }); if (!cerrado && c === cadenas[cadenas.length - 1]) out.push({ x: v[v.length - 1].x, y: v[v.length - 1].y }); continue; }     // un lado solo ya es parejo
    // cuatro cantidades de tramos desde la primera que alcanza: entre las que no se pasan del tope, la más pareja
    let r: ReturnType<typeof ajustar> = null, van = 0; const ps = parejos(c, 240);
    for (const M of entera ? [6, 8, 12, 16, 24, 32, 48, 64] : [2, 4, 8, 12, 16, 24, 32, 48]) { const q = ajustar(ps, M, entera, o.tope); if (!q) continue; if (!r || q.nota < 0.8 * r.nota) r = q; if (++van === 4) break; }
    const quieta = !uniones(sueltos(c), entera).length && aspereza(c, entera); if (quieta !== false && (!r || r.nota > 0.8 * quieta - 1e-9)) { c.forEach(t => out.push({ ...v[t.lado] })); if (!cerrado && c === cadenas[cadenas.length - 1]) out.push({ x: v[v.length - 1].x, y: v[v.length - 1].y }); continue; }
    cambio = true;
    if (!r) return { error: us.some(u => u.quiebre && cual(u)) ? 'Con ese tope no se pueden redondear los quiebres. Subilo, o dejalos.' : 'Con ese tope no se puede: la curva cambia muy rápido. Subilo un poco.' };
    out.push(...(entera || (!cerrado && c === cadenas[cadenas.length - 1]) ? r.v : r.v.slice(0, -1))); desvio = Math.max(desvio, r.desvio);
  }
  if (!cambio) return { error: quedan.length ? 'Entre los quiebres ya es pareja. Para redondearlos, tocá sus marcas o tildá la opción.' : 'La curva ya es pareja: no hay nada para suavizar.' };
  return { v: out.map(limpio), desvio, hechas: us.filter(u => !u.quiebre || cual(u)).length };
}
/** cuánto cambia el área de un contorno (m²) */
export const cambioArea = (a: Vertice[], b: Vertice[]) => Math.abs(areaSilueta(b)) - Math.abs(areaSilueta(a));
