/**
 * Sumar, restar o dejar lo común entre el contorno de una losa y una forma puesta encima. La cuenta se hace con los dos
 * contornos pasados a puntos, y después cada borde del resultado vuelve a su lado de origen: los arcos siguen siendo
 * arcos y las Bézier, Bézier (partidas donde se cortan), así el contorno se puede seguir editando.
 */
import { diferencia, interseccion, union } from './poligonos';
import { antihorario } from './losas';
import type { Punto, Vertice } from './silueta';

export type OpForma = 'sumar' | 'restar' | 'comun';
type Lado = { a: Vertice; b: Vertice };
const r4 = (v: number) => Math.round(v * 1e4) / 1e4;
const mezcla = (p: Punto, q: Punto, t: number) => ({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });

/** el punto del lado en el parámetro t (0 a 1) */
function enLado({ a, b }: Lado, t: number): Punto {
  if (a.c1 && a.c2) { const u = 1 - t; return { x: u * u * u * a.x + 3 * u * u * t * a.c1.x + 3 * u * t * t * a.c2.x + t * t * t * b.x, y: u * u * u * a.y + 3 * u * u * t * a.c1.y + 3 * u * t * t * a.c2.y + t * t * t * b.y }; }
  const c = Math.hypot(b.x - a.x, b.y - a.y);
  if (!a.b || Math.abs(a.b) < 1e-9 || c < 1e-12) return mezcla(a, b, t);
  const th = 4 * Math.atan(a.b), d = c / 2 / Math.tan(th / 2), ox = (a.x + b.x) / 2 - ((b.y - a.y) / c) * d, oy = (a.y + b.y) / 2 + ((b.x - a.x) / c) * d;
  const r = Math.hypot(a.x - ox, a.y - oy), w = Math.atan2(a.y - oy, a.x - ox) + th * t;
  return { x: ox + r * Math.cos(w), y: oy + r * Math.sin(w) };
}
const tramos = ({ a }: Lado) => (a.c1 && a.c2 ? 64 : a.b && Math.abs(a.b) > 1e-9 ? Math.max(4, Math.ceil((Math.abs(4 * Math.atan(a.b)) * 180) / Math.PI / 1.5)) : 1);

/** la parte del lado entre t0 y t1 (t1 < t0: al revés), como vértice con su curva; empieza en «p» y termina en «q» */
function parte(l: Lado, t0: number, t1: number, p: Punto, q: Punto): Vertice {
  const { a, b } = l, v: Vertice = { x: r4(p.x), y: r4(p.y) };
  if (a.c1 && a.c2) {
    const s0 = Math.min(t0, t1), s1 = Math.max(t0, t1);
    // de Casteljau: la Bézier entre s0 y s1 (polos de la forma polar)
    const polo = (u: number, w: number, z: number) => { const f = (x: Punto[], t: number) => x.slice(1).map((y, i) => mezcla(x[i], y, t)); return f(f(f([a, a.c1!, a.c2!, b], u), w), z)[0]; };
    let c1 = polo(s0, s0, s1), c2 = polo(s0, s1, s1); if (t1 < t0) [c1, c2] = [c2, c1];
    v.c1 = { x: r4(c1.x), y: r4(c1.y) }; v.c2 = { x: r4(c2.x), y: r4(c2.y) };
  } else if (a.b && Math.abs(a.b) > 1e-9) v.b = Math.tan((Math.atan(a.b) * (t1 - t0)));
  void q; return v;
}

interface Seg { a: Punto; b: Punto; lado: number; t0: number; t1: number }
function segmentos(lados: Lado[], base: number): Seg[] {
  return lados.flatMap((l, i) => { const n = tramos(l); return Array.from({ length: n }, (_, k) => ({ a: enLado(l, k / n), b: enLado(l, (k + 1) / n), lado: base + i, t0: k / n, t1: (k + 1) / n })); });
}
const ladosDe = (v: Vertice[]): Lado[] => v.map((a, i) => ({ a, b: v[(i + 1) % v.length] }));

/** un anillo del resultado, con sus curvas de vuelta */
function rearmar(anillo: Punto[], segs: Seg[], lados: Lado[]): Vertice[] {
  const n = anillo.length;
  // de qué lado de origen es cada segmento, y entre qué parámetros
  const de = anillo.map((p, i) => {
    const q = anillo[(i + 1) % n], m = mezcla(p, q, 0.5); let mejor: Seg | null = null, dm = Infinity;
    const largo = Math.hypot(q.x - p.x, q.y - p.y) || 1;
    for (const s of segs) {
      const dx = s.b.x - s.a.x, dy = s.b.y - s.a.y, l2 = dx * dx + dy * dy; if (l2 < 1e-16) continue;
      const t = Math.max(0, Math.min(1, ((m.x - s.a.x) * dx + (m.y - s.a.y) * dy) / l2));
      // cerca y paralelo: dos bordes que se cruzan justo en el medio no se confunden
      const d = Math.hypot(m.x - s.a.x - t * dx, m.y - s.a.y - t * dy) + (Math.abs(dx * (q.y - p.y) - dy * (q.x - p.x)) / Math.sqrt(l2) / largo) * 0.01;
      if (d < dm) { dm = d; mejor = s; }
    }
    const s = mejor!, dx = s.b.x - s.a.x, dy = s.b.y - s.a.y, l2 = dx * dx + dy * dy || 1;
    const par = (w: Punto) => s.t0 + (s.t1 - s.t0) * Math.max(0, Math.min(1, ((w.x - s.a.x) * dx + (w.y - s.a.y) * dy) / l2));
    return { lado: s.lado, t0: par(p), t1: par(q) };
  });
  const sigue = (i: number) => { const u = de[(i + n - 1) % n], w = de[i]; return u.lado === w.lado && Math.abs(u.t1 - w.t0) < 1e-3 && (u.t1 - u.t0) * (w.t1 - w.t0) > 0; };
  const ini = anillo.map((_, i) => i).filter(i => !sigue(i));
  if (!ini.length) return anillo.map(q => ({ x: r4(q.x), y: r4(q.y) }));
  return ini.map((i, k) => { const j = ini[(k + 1) % ini.length], ult = (j + n - 1) % n; return parte(lados[de[i].lado], de[i].t0, de[ult].t1, anillo[i], anillo[j]); });
}
/** saca los vértices que sobran: puntos pegados y los del medio de un lado recto */
function limpiar(v: Vertice[]): Vertice[] {
  let r = v.filter((a, i) => { const b = v[(i + 1) % v.length]; return Math.hypot(a.x - b.x, a.y - b.y) > 2e-3; });
  const recto = (q: Vertice) => !q.c1 && Math.abs(q.b ?? 0) < 1e-9;
  r = r.filter((q, i) => { const a = r[(i + r.length - 1) % r.length], b = r[(i + 1) % r.length]; return !(recto(a) && recto(q) && Math.abs((q.x - a.x) * (b.y - a.y) - (q.y - a.y) * (b.x - a.x)) < 1e-3 * Math.hypot(b.x - a.x, b.y - a.y)); });
  return r;
}
const areaP = (q: Punto[]) => Math.abs(q.reduce((s, a, i) => { const b = q[(i + 1) % q.length]; return s + a.x * b.y - b.x * a.y; }, 0)) / 2;

export interface ResultadoForma { v: Vertice[]; /** lo que quedó como agujero adentro (al restar en el medio): va como hueco de losa */ huecos: Punto[][]; /** área antes y después (m²) */ antes: number; despues: number }
export function combinarFormas(base: Vertice[], forma: Vertice[], op: OpForma): ResultadoForma | { error: string } {
  const A = antihorario(base), B = antihorario(forma), la = ladosDe(A), lb = ladosDe(B), sa = segmentos(la, 0), sb = segmentos(lb, la.length);
  const an = (s: Seg[]) => [s.map(x => [x.a.x, x.a.y] as [number, number])];
  const r = op === 'sumar' ? union(an(sa), an(sb)) : op === 'restar' ? diferencia(an(sa), an(sb)) : interseccion(an(sa), an(sb));
  if (!r) return { error: 'No se pudo hacer la cuenta con esos contornos: corré un poco la forma.' };
  const pts = (x: [number, number][]) => x.slice(0, -1).map(([a, b]) => ({ x: a, y: b }));
  // astillas de menos de 100 cm² (dos bordes casi pegados): no cuentan
  const pz = r.map(q => ({ ext: pts(q[0]), hs: q.slice(1).map(pts).filter(h => areaP(h) > 0.01) })).filter(q => areaP(q.ext) > 0.01);
  if (!pz.length) return { error: op === 'comun' ? 'La forma no toca la losa: no queda nada en común.' : 'La forma tapa toda la losa: no queda nada.' };
  if (pz.length > 1) return { error: op === 'sumar' ? 'La forma no toca la losa: quedarían dos losas sueltas. Acercala hasta que se pisen.' : `La losa quedaría partida en ${pz.length} pedazos, y cada nivel lleva uno solo.` };
  const antes = areaP(sa.map(s => s.a)), despues = areaP(pz[0].ext) - pz[0].hs.reduce((s, h) => s + areaP(h), 0);
  if (Math.abs(antes - despues) < 1e-3) return { error: op === 'sumar' ? 'La forma ya está adentro de la losa: no agrega nada.' : op === 'restar' ? 'La forma no toca la losa: no hay nada para restar.' : 'La losa ya está entera adentro de la forma.' };
  const v = limpiar(rearmar(pz[0].ext, [...sa, ...sb], [...la, ...lb]));
  if (v.length < 2) return { error: 'No queda un contorno válido.' };
  return { v: antihorario(v), huecos: pz[0].hs, antes, despues };
}
/** la forma girada (°) y llevada a su lugar */
export function ubicarForma(v: Vertice[], c: Punto, grados = 0): Vertice[] {
  const w = (grados * Math.PI) / 180, cs = Math.cos(w), sn = Math.sin(w), f = (q: Punto) => ({ x: r4(c.x + q.x * cs - q.y * sn), y: r4(c.y + q.x * sn + q.y * cs) });
  return v.map(q => ({ ...f(q), ...(q.c1 && q.c2 ? { c1: f(q.c1), c2: f(q.c2) } : q.b ? { b: q.b } : {}) }));
}
