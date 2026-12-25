/**
 * Tangencias que se mantienen solas (pedido del usuario, 25/12): cada recta, arco, círculo o curva libre puesta desde la
 * carta «Tangentes» recuerda a qué curvas toca. Después de cada cambio del proyecto se compara con el anterior y, si se
 * movió la losa, un muro, un camino o una guía de apoyo (o la propia pieza), se rehace para que siga tangente.
 *
 *  - El contacto conserva su lugar en la curva de apoyo (el mismo lado y la misma proporción): si el círculo se corre,
 *    gira o crece, el contacto va con él.
 *  - De las varias soluciones queda la del mismo tipo que había (por fuera o cruzada, por adentro o por afuera), así no
 *    salta de un lado al otro. Si esa ya no existe, la pieza queda donde estaba y se avisa; cuando vuelve a existir, sigue.
 *  - La correa y los círculos inscripto y circunscripto se vuelven a calcular con las formas como están; si una se borra,
 *    siguen con las demás.
 *  - Si se mueven juntas la pieza y sus curvas, no se toca nada.
 */
import type { Muro, Proyecto } from './modelo';
import type { Punto, Vertice } from './silueta';
import { rectaPorDosPuntos, type Guia } from './guias';
import { muroBloqueado, muroFijo } from './grupos';
import { ejeDeMuro } from './juntas';
import { muroDesdeReceta, recetaEnPlanta } from './muroCamino';
import { circuloDeArco } from './tangente';
import { caminoDe, curvasDePlanta, curvaturaTramo, direccionTramo, masCercano, puntoTramo, resolver, tramosDeContorno, type Condicion, type Contacto, type Curva, type Solucion } from './tangencias';
import { abrazar, esAbrazo, lazoDe, lazos, type Hecho } from './contornosTg';
import { conicaV, corteTangentes, leerConica, problemaConica, type Conica } from './conicas';
import { curvaturaPunta, leerLibre, MANIJA_MIN, verticesDe, type CurvaLibre } from './curvaLibre';

type P = Punto;
/** «a»: la curva de apoyo (la clave de Curva); «en»: el último contacto */
export type CondTangencia =
  | { k: 'tangente' | 'contacto'; a: string; en: P; /** además, la misma curvatura (curva libre) */ g2?: boolean }
  | { /** la correa y los círculos: el elemento entero (o el contorno, en el inscripto), y lo que no hay que pisar */ k: 'abraza' | 'esquiva'; a: string; en: P }
  | { k: 'punto'; p: P }
  | { k: 'radio'; r: number }
  | { k: 'direccion'; ang: number; a?: string; en?: P };
export interface PiezaTangente { t: 'camino' | 'muro' | 'guia'; id: string }
export interface Tangencia {
  id: string; pieza: PiezaTangente; que: 'recta' | 'circulo' | 'libre' | 'conica' | 'correa' | 'inscripto' | 'circunscripto';
  /** el nivel donde se dibujó (de ahí salen la losa y la carpintería) */
  cota: number; nivel: string;
  cs: CondTangencia[];
  /** de qué lado toca a cada curva: distingue una solución de las otras */
  lados?: number[];
  /** el contacto caía en la prolongación de la curva */
  fuera?: boolean;
  /** la separación de la correa y de los círculos (m) */
  sep?: number;
}

const me = (a: P, b: P): P => ({ x: a.x - b.x, y: a.y - b.y });
const po = (a: P, b: P) => a.x * b.x + a.y * b.y;
const cr = (a: P, b: P) => a.x * b.y - a.y * b.x;
const H = (a: P) => Math.hypot(a.x, a.y);
const r4 = (v: number) => Math.round(v * 1e4) / 1e4 + 0;
const r4p = (p: P): P => ({ x: r4(p.x), y: r4(p.y) });
const de = (ang: number): P => ({ x: Math.cos((ang * Math.PI) / 180), y: Math.sin((ang * Math.PI) / 180) });
const sg = (x: number) => (x < 0 ? -1 : 1);
const dirC = (c: Contacto) => direccionTramo(c.curva.tramos[c.tramo], c.t);

/** el elemento del que sale una curva: «losa», «carp», «m:M1», «c:c2», «g:L1», «h:…» */
export const elementoDe = (idCurva: string) => { const q = idCurva.split(':'); return q[0] === 'losa' || q[0] === 'carp' ? q[0] : `${q[0]}:${q[1]}`; };
const LETRA = { camino: 'c', muro: 'm', guia: 'g' } as const;
const elementoPieza = (z: PiezaTangente) => `${LETRA[z.t]}:${z.id}`;

/** las curvas de un elemento, en el nivel de la tangencia ([]: ya no está) */
function curvasDe(p: Proyecto, t: Pick<Tangencia, 'cota' | 'nivel'>, el: string): Curva[] {
  const [k, id] = el.split(':'), enNivel = k === 'losa' || k === 'carp';
  let i = p.niveles.findIndex(n => Math.abs(n.cota - t.cota) < 1e-6);
  if (i < 0) i = p.niveles.findIndex(n => n.nombre === t.nivel);
  if (i < 0) { if (enNivel) return []; i = 0; }
  const q: Proyecto = { ...p, guias: k === 'g' ? (p.guias ?? []).filter(g => g.id === id) : [], caminos: k === 'c' ? (p.caminos ?? []).filter(c => c.id === id) : [], muros: k === 'm' ? p.muros.filter(m => m.id === id) : [],
    huecosLosa: k === 'h' ? (p.huecosLosa ?? []).filter(h => h.id === id).map(h => ({ ...h, zDesde: undefined, zHasta: undefined })) : [] };
  return curvasDePlanta(q, i).filter(c => elementoDe(c.id) === el);
}
const masCerca = (cs: Curva[], q: P): (Contacto & { d: number }) | null => cs.reduce<(Contacto & { d: number }) | null>((m, c) => { const x = masCercano(c, q); return !m || x.d < m.d ? x : m; }, null);
/** el mismo lugar de la curva de apoyo, en su forma nueva */
function llevar(a: string, en: P, antes: Curva[], ahora: Curva[]): { viejo: Contacto; nuevo: Contacto } | null {
  const c0 = antes.find(c => c.id === a), viejo = c0 ? masCercano(c0, en) : masCerca(antes, en); if (!viejo || !ahora.length) return null;
  const n = ahora.find(c => c.id === viejo.curva.id && c.tramos.length === viejo.curva.tramos.length && c.tramos.every((T, i) => T.k === viejo.curva.tramos[i].k));
  if (n) return { viejo, nuevo: { curva: n, tramo: viejo.tramo, t: viejo.t, p: puntoTramo(n.tramos[viejo.tramo], viejo.t) } };
  return { viejo, nuevo: masCerca(ahora, en)! };
}

// ---------------------------------------------------------------- la pieza
interface Forma { v: Vertice[]; cerrado: boolean }
const caminoMuro = (m: Muro): Forma | null => { const r = recetaEnPlanta(m); if (r) return { v: r.v as Vertice[], cerrado: r.cerrado }; const e = ejeDeMuro(m); return e ? { v: [{ ...e.a }, { ...e.b }], cerrado: false } : null; };
type Pieza = { guia: Guia } | { forma: Forma };
function piezaDe(p: Proyecto, z: PiezaTangente): Pieza | null {
  if (z.t === 'guia') { const g = p.guias?.find(x => x.id === z.id); return g ? { guia: g } : null; }
  if (z.t === 'camino') { const c = p.caminos?.find(x => x.id === z.id); return c ? { forma: { v: c.v as Vertice[], cerrado: c.cerrado } } : null; }
  const m = p.muros.find(x => x.id === z.id), f = m && caminoMuro(m); return f ? { forma: f } : null;
}
/** recta o círculo de la pieza, con sus puntas si las tiene (null: se editó y ya no es ni una cosa ni la otra) */
type Geo = { t: 'recta'; p: P; u: P; ext?: [P, P] } | { t: 'circulo'; c: P; r: number; ext?: [P, P]; b?: number };
function geoDe(z: Pieza): Geo | null {
  if ('guia' in z) return z.guia.t === 'recta' ? { t: 'recta', p: z.guia.p, u: de(z.guia.ang) } : { t: 'circulo', c: z.guia.c, r: z.guia.r };
  const { v, cerrado } = z.forma, [a, b] = v; if (v.length !== 2 || v.some(q => q.c1)) return null;
  if (!a.b) { const d = me(b, a), h = H(d); return cerrado || h < 1e-6 ? null : { t: 'recta', p: a, u: { x: d.x / h, y: d.y / h }, ext: [a, b] }; }
  const k = circuloDeArco(a, b, a.b); return k ? { t: 'circulo', c: k.c, r: k.r, ...(cerrado ? {} : { ext: [a, b] as [P, P], b: a.b }) } : null;
}
function poner(p: Proyecto, z: PiezaTangente, n: Pieza): string | null {
  if ('guia' in n) { p.guias = p.guias!.map(g => (g.id === z.id ? n.guia : g)); return null; }
  if (z.t === 'camino') { p.caminos!.find(c => c.id === z.id)!.v = n.forma.v; return null; }
  const i = p.muros.findIndex(m => m.id === z.id), m = p.muros[i], r = recetaEnPlanta(m) ?? { v: [], cerrado: false, e: m.espesor, just: 'eje' as const };
  const q = muroDesdeReceta(m, { ...r, v: n.forma.v }); if ('error' in q) return q.error;
  p.muros[i] = q; return null;
}

// ---------------------------------------------------------------- rectas y círculos
type CC = { c: CondTangencia; con?: Contacto };                     // una condición con su contacto de ahora
const TOL = 2.5e-3;
function cumple(g: Geo, cs: CC[]): boolean {
  const ok = cs.every(({ c, con }) => {
    const q = c.k === 'punto' ? c.p : con && c.k !== 'direccion' ? con.p : null;
    if (q && Math.abs(g.t === 'recta' ? cr(g.u, me(q, g.p)) : H(me(q, g.c)) - g.r) > TOL) return false;
    if (con && c.k !== 'direccion') { const d = dirC(con); if (Math.abs(g.t === 'recta' ? cr(g.u, d) : po(d, me(con.p, g.c)) / g.r) > 2 * TOL) return false; }
    if (c.k === 'direccion') return g.t === 'recta' && Math.abs(cr(g.u, de(c.ang))) < 1e-3;
    return c.k !== 'radio' || (g.t === 'circulo' && Math.abs(g.r - c.r) < TOL);
  });
  if (!ok || !g.ext) return ok;
  const ts = cs.flatMap(x => (x.c.k === 'punto' ? [x.c.p] : x.con && x.c.k !== 'direccion' ? [x.con.p] : [])).slice(0, 2);
  return ts.length < 2 || [[0, 1], [1, 0]].some(([i, j]) => H(me(g.ext![0], ts[i])) < 2 * TOL && H(me(g.ext![1], ts[j])) < 2 * TOL);
}
/** de qué lado toca a cada curva; no cambia mientras la pieza se mueve de a poco */
function ladosDe(g: Geo, cs: CC[]): number[] {
  const tg = cs.filter(x => x.con && x.c.k === 'tangente');
  if (g.t === 'circulo') return tg.map(x => sg(cr(me(x.con!.p, g.c), dirC(x.con!))));
  const pt = cs.find(x => x.c.k === 'punto')?.c, d = cs.find(x => x.c.k === 'direccion')?.c;
  if (!tg.length) return [];
  const u = d?.k === 'direccion' ? de(d.ang) : pt?.k === 'punto' ? me(tg[0].con!.p, pt.p) : g.u, s = tg.map(x => sg(po(u, dirC(x.con!))));
  return d || pt ? s : s.map(x => x * s[0]);
}
const geoSol = (s: Solucion): Geo => (s.t === 'recta' ? { t: 'recta', p: s.p, u: s.u } : { t: 'circulo', c: s.c, r: s.r });

/** rehace la recta o el círculo; null si la solución que había ya no existe */
function rehacer(z: Pieza, g: Geo, t: Tangencia, cs: CC[]): { n: Pieza; cs: CondTangencia[] } | null {
  const cond = cs.map(({ c, con }): Condicion => {
    if (c.k === 'punto' || c.k === 'radio') return c;
    if (c.k === 'direccion') return { k: 'direccion', ang: c.ang };
    return c.k === 'tangente' ? { k: 'tangente', curva: con!.curva, cerca: con!.p } : { k: 'contacto', c: con! };
  });
  const quiere = JSON.stringify(t.lados ?? []);
  let m: { s: Solucion; cs: CC[]; d: number } | null = null;
  for (const s of resolver(t.que as 'recta' | 'circulo', cond)) {
    if (s.fuera && !t.fuera) continue;
    // a qué condición corresponde cada contacto (dos veces la misma curva: de las dos maneras)
    const libres = s.toques.filter(q => q.curva), idx = cs.map((x, i) => (x.con && x.c.k !== 'direccion' ? i : -1)).filter(i => i >= 0);
    const ordenes = idx.length === 2 && cs[idx[0]].con!.curva.id === cs[idx[1]].con!.curva.id ? [[0, 1], [1, 0]] : [null];
    for (const o of ordenes) {
      const usados = new Set<number>(), nu = cs.map(x => ({ ...x })); let d = 0, mal = false;
      idx.forEach((i, n) => {
        const k = o ? o[n] : libres.findIndex((q, h) => !usados.has(h) && q.curva!.id === cs[i].con!.curva.id), q = libres[k]; if (!q) { mal = true; return; }
        usados.add(k); d += H(me(q.p, cs[i].con!.p)); nu[i].con = { curva: q.curva!, tramo: q.tramo!, t: q.t ?? 0, p: q.p };
      });
      if (mal || JSON.stringify(ladosDe(geoSol(s), nu)) !== quiere) continue;
      if (!m || d < m.d) m = { s, cs: nu, d };
    }
  }
  if (!m) return null;
  const { s } = m, out = m.cs.map(({ c, con }): CondTangencia => (con && c.k !== 'punto' && c.k !== 'radio' ? { ...c, a: con.curva.id, en: r4p(con.p) } : c));
  if ('guia' in z) {
    const q = s.t === 'recta' ? s.toques[0]?.p ?? s.p : null;
    return { cs: out, n: { guia: s.t === 'recta' ? { ...z.guia, ...rectaPorDosPuntos(q!, { x: q!.x + s.u.x, y: q!.y + s.u.y }) } as Guia : { ...z.guia, c: r4p(s.c), r: r4(s.r) } as Guia } };
  }
  if (!g.ext) { const f = caminoDe(s, 'entero'); return f ? { cs: out, n: { forma: { v: f.v as Vertice[], cerrado: true } } } : null; }
  // el mismo arco (el corto o el largo) y el mismo sentido de recorrido que tenía
  const [a0, b0] = g.ext, fs = (s.t === 'recta' ? [caminoDe(s, 'entre')] : [caminoDe(s, 'entre'), caminoDe(s, 'entre', true)]).flatMap(f => (f ? [f.v as Vertice[]] : []));
  const alDerecho = (v: Vertice[]): Vertice[] => (H(me(v[0], a0)) + H(me(v[1], b0)) <= H(me(v[1], a0)) + H(me(v[0], b0)) ? v : [{ x: v[1].x, y: v[1].y, ...(v[0].b ? { b: -v[0].b } : {}) }, { x: v[0].x, y: v[0].y }]);
  const b1 = g.t === 'circulo' ? Math.atan(g.b ?? 0) : 0, v = fs.map(alDerecho).sort((x, y) => Math.abs(Math.atan(x[0].b ?? 0) - b1) - Math.abs(Math.atan(y[0].b ?? 0) - b1))[0];
  return v && H(me(v[1], v[0])) > 0.05 ? { cs: out, n: { forma: { v, cerrado: false } } } : null;
}

// ---------------------------------------------------------------- curva libre
const PIDE_PUNTA = (l: number) => Math.max(TOL, 2.5e-4 / Math.max(l, 1e-3));
type PuntaV = { p: P; u: P; l: number; k: number };
function puntas(v: Vertice[]): PuntaV[] {
  const T = tramosDeContorno(v, false), n = T.length, f = v[v.length - 1];
  return [{ p: { x: v[0].x, y: v[0].y }, u: direccionTramo(T[0], 0), l: v[0].c1 ? H(me(v[0].c1, v[0])) : 1, k: curvaturaTramo(T[0], 0) }, { p: { x: f.x, y: f.y }, u: direccionTramo(T[n - 1], 1), l: v[v.length - 2].c2 ? H(me(f, v[v.length - 2].c2!)) : 1, k: curvaturaTramo(T[n - 1], 1) }];
}
const mismaCurva = (e: PuntaV, c: Contacto) => { const k = curvaturaPunta({ c, s: sg(po(dirC(c), e.u)) as 1 | -1, l: 0 }); return Math.abs(e.k - k) < 0.003 + 0.03 * Math.abs(k); };
const puntaCumple = (e: PuntaV, c: Contacto & { d: number }, g2?: boolean) => c.d < TOL && Math.abs(cr(dirC(c), e.u)) < PIDE_PUNTA(e.l) && (!g2 || mismaCurva(e, c));
function rehacerLibre(v: Vertice[], cs: { viejo: Contacto; nuevo: Contacto; ahora: Curva[]; g2?: boolean }[], tocada: boolean): { v: Vertice[]; con: Contacto[] } | null {
  const E = puntas(v), con: Contacto[] = [], s: (1 | -1)[] = [];
  let igual = true;
  E.forEach((e, i) => {
    const c = masCerca(cs[i].ahora, e.p)!, ok = puntaCumple(e, c, cs[i].g2); if (!ok) igual = false;
    const x = ok || tocada ? c : cs[i].nuevo; con.push(x);
    s.push(sg(po(ok || tocada ? dirC(x) : dirC(cs[i].viejo), e.u)) as 1 | -1);
  });
  if (igual) return { v, con };
  const c0 = leerLibre(v, con[0], con[1], [!!cs[0].g2, !!cs[1].g2]); if (!c0) return null;
  const D0 = H(me(E[1].p, E[0].p)) || 1, D1 = H(me(con[1].p, con[0].p)); if (D1 < 0.1) return null;
  const f = D1 / D0, l = (x: number) => Math.max(MANIJA_MIN, x * f), dA = me(con[0].p, E[0].p), dB = me(con[1].p, E[1].p);
  // los puntos libres acompañan a las puntas, en proporción a lo que tienen más cerca (si se movió la pieza, ya están en su lugar)
  const pts = [E[0].p, ...c0.m.map(q => q.p), E[1].p], ac = [0]; for (let i = 1; i < pts.length; i++) ac.push(ac[i - 1] + H(me(pts[i], pts[i - 1])));
  const c: CurvaLibre = { a: { ...c0.a, c: con[0], s: s[0], l: tocada ? c0.a.l : l(c0.a.l) }, b: { ...c0.b, c: con[1], s: s[1], l: tocada ? c0.b.l : l(c0.b.l) }, m: tocada ? c0.m : c0.m.map((q, i) => { const w = ac[i + 1] / (ac[ac.length - 1] || 1); return { ...q, p: { x: q.p.x + dA.x * (1 - w) + dB.x * w, y: q.p.y + dA.y * (1 - w) + dB.y * w } }; }) };
  return { v: verticesDe(c), con };
}

// ---------------------------------------------------------------- cónica
const adelante = (a: P, u: P, b: P) => po(me(b, a), u) > 1e-3;
/** «x»: el contacto de ahora y el de antes en cada punta (null: punto suelto) */
function rehacerConica(v: Vertice[], cs: ({ viejo: Contacto; nuevo: Contacto; ahora: Curva[] } | null)[], tocada: boolean): { v: Vertice[]; con: (Contacto | null)[] } | null {
  const c0 = leerConica(v); if (!c0) return null;
  const E = puntas(v), con: (Contacto | null)[] = [], q: { p: P; u: P | null }[] = []; let igual = true;
  E.forEach((e, i) => {
    const x = cs[i]; if (!x) { con.push(null); q.push({ p: e.p, u: null }); return; }
    const c = masCerca(x.ahora, e.p)!, ok = puntaCumple(e, c); if (!ok) igual = false;
    const k = ok || tocada ? c : x.nuevo, s = sg(po(ok || tocada ? dirC(k) : dirC(x.viejo), e.u)), d = dirC(k); con.push(k); q.push({ p: k.p, u: { x: d.x * s, y: d.y * s } });
  });
  if (igual) return { v, con };
  const [A, B] = q, f = H(me(B.p, A.p)) / (H(me(c0.b, c0.a)) || 1); let V: P | null;
  if (A.u && B.u) { V = corteTangentes(A.p, A.u, B.p, B.u); if (V && !(adelante(A.p, A.u, V) && adelante(V, B.u, B.p))) V = null; }
  else { const k = A.u ? H(me(c0.v, c0.a)) * f : -H(me(c0.b, c0.v)) * f, z = A.u ? A : B; V = { x: z.p.x + z.u!.x * k, y: z.p.y + z.u!.y * k }; }
  const c: Conica | null = V && { ...c0, a: A.p, b: B.p, v: V }; return c && !problemaConica(c) ? { v: conicaV(c), con } : null;
}
// ---------------------------------------------------------------- correa, inscripto y circunscripto
const conA = (t: Tangencia) => t.cs.filter((c): c is Extract<CondTangencia, { k: 'abraza' | 'esquiva' }> => c.k === 'abraza' || c.k === 'esquiva');
export function hacerAbrazo(t: Pick<Tangencia, 'que' | 'cs' | 'sep'>, curvas: (el: string) => Curva[]): Hecho | { error: string } {
  if (!esAbrazo(t.que)) return { error: '' };
  const cs = conA(t as Tangencia), ab = cs.filter(c => c.k === 'abraza'), sep = t.sep ?? 0;
  if (t.que !== 'inscripto') return abrazar(t.que, sep, [...new Set(ab.map(c => elementoDe(c.a)))].flatMap(curvas));
  const l = ab[0] && lazos(curvas(elementoDe(ab[0].a))).find(x => x.id === lazoDe(ab[0].a)); if (!l) return { error: 'El contorno ya no está cerrado.' };
  return abrazar('inscripto', sep, l.curvas, [...new Set(cs.filter(c => c.k === 'esquiva').map(c => elementoDe(c.a)))].flatMap(e => lazos(curvas(e)).slice(0, 1).map(x => x.tramos)));
}
/** la pieza, con la forma recién calculada */
const piezaHecha = (z: Pieza, h: Hecho): Pieza | null => ('guia' in z ? (h.circ && z.guia.t === 'circulo' ? { guia: { ...z.guia, c: r4p(h.circ.c), r: r4(h.circ.r) } } : null) : { forma: { v: h.v, cerrado: true } });
const iguales = (x: Pieza, y: Pieza): boolean => {
  if ('guia' in x || 'guia' in y) return 'guia' in x && 'guia' in y && x.guia.t === 'circulo' && y.guia.t === 'circulo' && H(me(x.guia.c, y.guia.c)) < 2e-4 && Math.abs(x.guia.r - y.guia.r) < 2e-4;
  const a = x.forma.v, b = y.forma.v, cerca = (p?: P, q?: P) => (!p && !q) || (!!p && !!q && H(me(p, q)) < 2e-4); return a.length === b.length && a.every((q, i) => cerca(q, b[i]) && cerca(q.c1, b[i].c1) && cerca(q.c2, b[i].c2) && Math.abs((q.b ?? 0) - (b[i].b ?? 0)) < 1e-4);
};

// ---------------------------------------------------------------- atar y soltar
const nombreElemento = (p: Proyecto, el: string): string => { const [k, id] = el.split(':'); return k === 'losa' ? 'la losa' : k === 'carp' ? 'la carpintería' : k === 'm' ? `el muro ${id}` : k === 'g' ? `la guía ${id}` : k === 'h' ? `el hueco ${p.huecosLosa?.find(h => h.id === id)?.nombre ?? id}` : `«${p.caminos?.find(c => c.id === id)?.nombre || id}»`; };
export const nombrePieza = (p: Proyecto, z: PiezaTangente) => (z.t === 'muro' ? z.id : z.t === 'guia' ? `Guía ${z.id}` : p.caminos?.find(c => c.id === z.id)?.nombre || z.id);
const apoyos = (t: Tangencia) => [...new Set(t.cs.flatMap(c => ('a' in c && c.a ? [elementoDe(c.a)] : [])))];
const a = (n: string) => (n.startsWith('el ') ? `al ${n.slice(3)}` : `a ${n}`);
/** «la losa y a «Camino 1»», para decir a qué sigue */
export const sigueA = (p: Proyecto, t: Tangencia) => { const v = apoyos({ ...t, cs: t.cs.filter(c => c.k !== 'esquiva') }); return v.length > 3 ? `a ${v.length} formas` : v.map(e => a(nombreElemento(p, e))).join(' y '); };
export const tangenciaDe = (p: Proyecto, z: PiezaTangente) => p.tangencias?.find(t => t.pieza.t === z.t && t.pieza.id === z.id);
export function soltar(p: Proyecto, z: PiezaTangente) { p.tangencias = (p.tangencias ?? []).filter(t => !(t.pieza.t === z.t && t.pieza.id === z.id)); if (!p.tangencias.length) delete p.tangencias; }
/** la pieza queda siguiendo a sus curvas. Devuelve por qué no se pudo (una da la vuelta: la curva de apoyo ya la sigue a ella) */
export function atar(p: Proyecto, nivel: number, z: PiezaTangente, que: Tangencia['que'], cs: CondTangencia[], fuera = false, sep?: number): string | null {
  soltar(p, z);
  const n = p.niveles[nivel], t: Tangencia = { id: '', pieza: z, que, cota: n?.cota ?? 0, nivel: n?.nombre ?? '', cs: cs.map(c => ('en' in c && c.en ? { ...c, en: r4p(c.en) } : c)), ...(fuera ? { fuera } : {}), ...(sep ? { sep } : {}) };
  if (!apoyos(t).length) return null;
  const yo = elementoPieza(z), vistos = new Set<string>(), sigue = (e: string): boolean => { if (e === yo) return true; if (vistos.has(e)) return false; vistos.add(e); return (p.tangencias ?? []).some(x => elementoPieza(x.pieza) === e && apoyos(x).some(sigue)); };
  if (apoyos(t).some(sigue)) return 'una de esas curvas ya la sigue a ella';
  if (que === 'recta' || que === 'circulo') {
    const pz = piezaDe(p, z), g = pz && geoDe(pz); if (!g) return 'la forma no es una recta ni un arco';
    t.lados = ladosDe(g, t.cs.map(c => ({ c, con: 'a' in c && c.a && c.en ? masCerca(curvasDe(p, t, elementoDe(c.a)).filter(x => x.id === c.a), c.en) ?? undefined : undefined })));
  }
  const usados = new Set((p.tangencias ?? []).map(x => x.id)); let k = 1; while (usados.has(`t${k}`)) k++; t.id = `t${k}`;
  (p.tangencias ??= []).push(t); return null;
}

/** ¿los datos leídos de un archivo están completos? */
export function tangenciaSana(t: Tangencia): boolean {
  const n = (x: unknown) => typeof x === 'number' && isFinite(x), pt = (q?: P) => !!q && n(q.x) && n(q.y), en = (c: { a?: string; en?: P }) => typeof c.a === 'string' && pt(c.en);
  return !!t && typeof t.id === 'string' && !!t.pieza && ['camino', 'muro', 'guia'].includes(t.pieza.t) && typeof t.pieza.id === 'string' && ['recta', 'circulo', 'libre', 'conica', 'correa', 'inscripto', 'circunscripto'].includes(t.que) && n(t.cota) && (t.sep === undefined || n(t.sep)) && Array.isArray(t.cs)
    && t.cs.every(c => !!c && (c.k === 'punto' ? pt(c.p) : c.k === 'radio' ? n(c.r) : c.k === 'direccion' ? n(c.ang) && (!c.a || en(c)) : ['tangente', 'contacto', 'abraza', 'esquiva'].includes(c.k) && en(c)));
}
/** cambió el nombre de un muro */
export function renombrarMuroTangencias(p: Proyecto, muro: (id: string) => string) {
  p.tangencias?.forEach(t => {
    if (t.pieza.t === 'muro') t.pieza = { ...t.pieza, id: muro(t.pieza.id) };
    t.cs = t.cs.map(c => { if (!('a' in c) || !c.a?.startsWith('m:')) return c; const q = c.a.split(':'); q[1] = muro(q[1]); return { ...c, a: q.join(':') } as CondTangencia; });
  });
}

/** corre un camino o una guía */
export function correr(p: Proyecto, z: PiezaTangente, d: P) {
  const m = (q: P): P => r4p({ x: q.x + d.x, y: q.y + d.y });
  if (z.t === 'camino') p.caminos = p.caminos?.map(c => (c.id !== z.id ? c : { ...c, v: c.v.map(q => ({ ...q, ...m(q), ...(q.c1 && q.c2 ? { c1: m(q.c1), c2: m(q.c2) } : {}) })) }));
  if (z.t === 'guia') p.guias = p.guias?.map(g => (g.id !== z.id ? g : g.t === 'recta' ? { ...g, p: m(g.p) } : { ...g, c: m(g.c) }));
}

// ---------------------------------------------------------------- mantener
export interface Seguidas { /** se rehicieron porque cambió su apoyo */ siguieron: string[]; /** las movió el usuario y volvieron a sus curvas */ volvieron: string[]; /** su solución ya no existe: quedaron donde estaban */ no: string[]; /** dejaron de seguir (falta el apoyo o cambió su forma) */ sueltas: string[] }
const huella = (p: Proyecto, z: PiezaTangente) => { if (z.t === 'muro') { const m = p.muros.find(x => x.id === z.id); return m ? JSON.stringify([m.x, m.y, m.dir, m.largo, m.perfil, m.receta]) : ''; } return JSON.stringify((z.t === 'camino' ? p.caminos?.find(c => c.id === z.id)?.v : p.guias?.find(g => g.id === z.id)) ?? ''); };

/** rehace las piezas que siguen a otras curvas; «previo» es el proyecto antes del cambio */
export function mantenerTangencias(previo: Proyecto, p: Proyecto): Seguidas {
  const r: Seguidas = { siguieron: [], volvieron: [], no: [], sueltas: [] }, ts = p.tangencias ?? [];
  if (!ts.length) return r;
  // primero las que sirven de apoyo a otras
  const orden: Tangencia[] = [], puesto = new Set<string>();
  const meter = (t: Tangencia) => { if (puesto.has(t.id)) return; puesto.add(t.id); apoyos(t).forEach(e => ts.filter(x => elementoPieza(x.pieza) === e).forEach(meter)); orden.push(t); };
  ts.forEach(meter);
  // las curvas de cada elemento, antes y ahora (una sola vez para todas las piezas que lo siguen)
  const mem = new Map<string, { antes: Curva[]; ahora: Curva[]; igual: boolean }>();
  const viejas = new Map((previo.tangencias ?? []).map(t => [t.id, JSON.stringify(t)])), tocadas = new Set(ts.filter(t => huella(previo, t.pieza) !== huella(p, t.pieza)).map(t => t.id)), fuera = new Set<string>();
  for (const t of orden) {
    const z0 = piezaDe(p, t.pieza), quien = nombrePieza(p, t.pieza); if (!z0) { fuera.add(t.id); continue; }
    if (viejas.get(t.id) !== JSON.stringify(t)) continue;           // recién puesta o corregida desde la carta
    const tocada = tocadas.has(t.id), enNivel = `${t.cota}|${t.nivel}|`;
    const curvas = (e: string) => { let x = mem.get(enNivel + e); if (!x) { const antes = curvasDe(previo, t, e), ahora = curvasDe(p, t, e); x = { antes, ahora, igual: JSON.stringify(antes) === JSON.stringify(ahora) }; mem.set(enNivel + e, x); } return x; };
    const m = t.pieza.t === 'muro' ? p.muros.find(x => x.id === t.pieza.id) : undefined, trabado = !!m && (muroBloqueado(p, m) || muroFijo(p, m));
    const lleva = (c: { a: string; en: P }) => { const q = curvas(elementoDe(c.a)); return llevar(c.a, c.en, q.antes, q.ahora); };
    const hecho = (n: Pieza | null, cs: CondTangencia[]) => {
      if (n && !trabado && !poner(p, t.pieza, n)) { t.cs = cs; [...mem.keys()].filter(k => k.endsWith(`|${elementoPieza(t.pieza)}`)).forEach(k => mem.delete(k)); (tocada ? r.volvieron : r.siguieron).push(quien); return; }
      // no se pudo: los contactos siguen a su curva, para retomar cuando se pueda
      t.cs = t.cs.map(c => { const q = 'a' in c && c.a && c.en ? lleva(c as { a: string; en: P }) : null; return q ? { ...c, a: q.nuevo.curva.id, en: r4p(q.nuevo.p) } as CondTangencia : c; }); r.no.push(quien);
    };
    if (esAbrazo(t.que)) {
      if (!tocada && apoyos(t).every(e => curvas(e).igual)) continue;
      const cs = conA(t).filter(c => curvas(elementoDe(c.a)).ahora.length); if (!cs.some(c => c.k === 'abraza')) { fuera.add(t.id); r.sueltas.push(quien); continue; }
      t.cs = cs; const h = hacerAbrazo(t, e => curvas(e).ahora), n = 'error' in h ? null : piezaHecha(z0, h); if (n && iguales(z0, n)) continue;
      hecho(n, cs); continue;
    }
    if (apoyos(t).some(e => !curvas(e).ahora.length)) { fuera.add(t.id); r.sueltas.push(quien); continue; }
    if (!tocada && apoyos(t).every(e => curvas(e).igual)) continue;
    if (t.que === 'conica') {
      const forma = 'forma' in z0 ? z0.forma : null; if (!forma || forma.cerrado || t.cs.length !== 2 || !leerConica(forma.v)) { fuera.add(t.id); r.sueltas.push(quien); continue; }
      const E = puntas(forma.v), n = rehacerConica(forma.v, t.cs.map(c => { const x = 'a' in c && c.a && c.en ? lleva(c as { a: string; en: P }) : null; return x && { ...x, ahora: curvas(elementoDe((c as { a: string }).a)).ahora }; }), tocada);
      const cs = n ? t.cs.map((_, i): CondTangencia => { const k = n.con[i]; return k ? { k: 'tangente', a: k.curva.id, en: r4p(k.p) } : { k: 'punto', p: r4p(E[i].p) }; }) : t.cs;
      if (n && n.v === forma.v) { t.cs = cs; continue; }
      hecho(n && { forma: { v: n.v, cerrado: false } }, cs); continue;
    }
    if (t.que === 'libre') {
      const forma = 'forma' in z0 ? z0.forma : null, ll = t.cs.map(c => ('a' in c && c.a && c.en ? lleva(c as { a: string; en: P }) : null));
      if (!forma || forma.cerrado || forma.v.length < 2 || !forma.v.slice(0, -1).every(q => q.c1 && q.c2) || ll.length !== 2 || !ll[0] || !ll[1]) { fuera.add(t.id); r.sueltas.push(quien); continue; }
      const n = rehacerLibre(forma.v, ll.map((x, i) => ({ ...x!, ahora: curvas(elementoDe((t.cs[i] as { a: string }).a)).ahora, g2: (t.cs[i] as { g2?: boolean }).g2 })), tocada);
      const cond = (con: Contacto[]): CondTangencia[] => con.map((c, i) => ({ ...(t.cs[i] as { k: 'tangente'; a: string; en: P }), a: c.curva.id, en: r4p(c.p) }));
      if (n && n.v === forma.v) { t.cs = cond(n.con); continue; }
      hecho(n && { forma: { v: n.v, cerrado: false } }, n ? cond(n.con) : t.cs); continue;
    }
    const g = geoDe(z0), g0 = (() => { const x = piezaDe(previo, t.pieza); return x && geoDe(x); })();
    if (!g || g.t !== t.que) { fuera.add(t.id); r.sueltas.push(quien); continue; }
    const cs = t.cs.map((c): CC => {
      // un punto que es la punta de la pieza va con ella
      if (c.k === 'punto') { const i = tocada && g0?.ext && g.ext ? g0.ext.findIndex(q => H(me(q, c.p)) < 0.01) : -1; return { c: i < 0 ? c : { k: 'punto', p: { x: g.ext![i].x, y: g.ext![i].y } } }; }
      if (c.k === 'radio' || !c.a || !c.en) return { c };
      const q = lleva({ a: c.a, en: c.en })!; if (c.k !== 'direccion') return { c, con: q.nuevo };
      const d = dirC(q.nuevo), n = (Math.atan2(d.y, d.x) * 180) / Math.PI; let x = (n - c.ang) % 180; if (x > 90) x -= 180; if (x <= -90) x += 180;
      return { c: { ...c, ang: c.ang + x }, con: q.nuevo };
    });
    if (cumple(g, cs)) { t.cs = cs.map(({ c, con }) => (con && 'a' in c ? { ...c, a: con.curva.id, en: r4p(con.p) } as CondTangencia : c)); continue; }
    const n = rehacer(z0, g, t, cs); hecho(n?.n ?? null, n?.cs ?? t.cs);
  }
  if (fuera.size) { p.tangencias = ts.filter(t => !fuera.has(t.id)); if (!p.tangencias.length) delete p.tangencias; }
  return r;
}

/** las que hoy no están tangentes (para los avisos y la carta) */
export function tangenciasRotas(p: Proyecto): Tangencia[] {
  return (p.tangencias ?? []).filter(t => {
    const z = piezaDe(p, t.pieza); if (!z) return false;
    if (esAbrazo(t.que)) { const h = hacerAbrazo(t, e => curvasDe(p, t, e)), n = 'error' in h ? null : piezaHecha(z, h); return !n || !iguales(z, n); }
    const cs = t.cs.map((c): CC => ({ c, con: 'a' in c && c.a && c.en ? masCerca(curvasDe(p, t, elementoDe(c.a)), c.en) ?? undefined : undefined }));
    if (t.que === 'conica') { if (!('forma' in z) || z.forma.v.length < 2) return true; const E = puntas(z.forma.v); return !cs.every((x, i) => x.c.k === 'punto' || (!!x.con && puntaCumple(E[i], masCercano(x.con.curva, E[i].p)))); }
    if (t.que === 'libre') { if (!('forma' in z) || z.forma.v.length < 2) return true; const E = puntas(z.forma.v); return !cs.every((x, i) => !!x.con && puntaCumple(E[i], masCercano(x.con.curva, E[i].p), (x.c as { g2?: boolean }).g2)); }
    const g = geoDe(z); return !g || !cumple(g, cs);
  });
}
/** el texto para el cartel, o vacío */
export function textoSeguidas(r: Seguidas): string {
  const y = (v: string[]) => (v.length > 4 ? `${v.length} piezas` : v.length > 1 ? `${v.slice(0, -1).join(', ')} y ${v[v.length - 1]}` : v[0]), s = (v: string[], uno: string, mas: string) => (v.length ? [`${y(v)} ${v.length > 1 ? mas : uno}`] : []);
  return [...s(r.siguieron, 'se acomodó y sigue a sus curvas.', 'se acomodaron y siguen a sus curvas.'), ...s(r.volvieron, 'volvió a sus curvas. Para moverla libre, soltala en «Tangentes».', 'volvieron a sus curvas. Para moverlas libres, soltalas en «Tangentes».'),
    ...s(r.no, 'ya no puede seguir a sus curvas y quedó donde estaba.', 'ya no pueden seguir a sus curvas y quedaron donde estaban.'), ...s(r.sueltas, 'dejó de seguir a sus curvas.', 'dejaron de seguir a sus curvas.')].join(' ');
}
