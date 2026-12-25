/**
 * El vidrio de la carpintería se interrumpe en cada losa. Es el dibujo de la entidad, no la entidad: la carpintería
 * sigue siendo una sola en el proyecto (y para el viento), pero en el 3D cada triángulo de la piel se parte en las caras
 * de abajo y de arriba de cada losa:
 *  - lo que queda entre losas sigue siendo vidrio (o panel, o marco);
 *  - lo que cae en el espesor de una losa y toca su borde se saca (ahí se ve el canto de la losa, sin vidrio encima);
 *  - lo que cae en el espesor de una losa pero va por delante de ella (una envolvente separada del borde, hasta
 *    «vueloMax») pasa a ser el frente de losa: un paño ciego que tapa el canto;
 *  - más lejos que eso, la losa no llega a la piel y el vidrio sigue de largo.
 * Las coordenadas son las del 3D (x, altura, −y) con el corrimiento de una torre inclinada: «aPlanta» las pasa a la
 * planta de cada nivel para comparar con la losa.
 */
import type { Punto } from './silueta';

export interface LosaCorte { zb: number; zt: number; pol: Punto[] }

const EPS = 1e-6;
type V = [number, number, number];

/** recorta un polígono convexo (3D) entre dos alturas (la coordenada 1) */
function entreAlturas(q: V[], lo: number, hi: number): V[] {
  const corte = (pol: V[], f: (v: V) => number) => {
    const out: V[] = [];
    for (let i = 0; i < pol.length; i++) {
      const a = pol[i], b = pol[(i + 1) % pol.length], fa = f(a), fb = f(b);
      if (fa >= -EPS) out.push(a);
      if ((fa > EPS && fb < -EPS) || (fa < -EPS && fb > EPS)) { const t = fa / (fa - fb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]); }
    }
    return out;
  };
  const r = corte(corte(q, v => v[1] - lo), v => hi - v[1]);
  return r.length >= 3 ? r : [];
}

export function dentroPoligono(pol: Punto[], x: number, y: number): boolean {
  let d = false;
  for (let i = 0, j = pol.length - 1; i < pol.length; j = i++) {
    const a = pol[i], b = pol[j];
    if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) d = !d;
  }
  return d;
}
export function distanciaBorde(pol: Punto[], x: number, y: number): number {
  let m = Infinity;
  for (let i = 0; i < pol.length; i++) {
    const a = pol[i], b = pol[(i + 1) % pol.length], dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
    const t = l2 > 1e-18 ? Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / l2)) : 0;
    m = Math.min(m, Math.hypot(x - a.x - dx * t, y - a.y - dy * t));
  }
  return m;
}

export interface OpcionesCorte {
  /** pasa del 3D a la planta del nivel (sin el corrimiento de la torre inclinada) */
  aPlanta?: (x: number, h: number, z: number) => Punto;
  /** hasta dónde una piel por delante de la losa lleva frente de losa (m); más lejos, el vidrio sigue */
  vueloMax?: number;
  /** a qué distancia del borde se considera que la piel toca la losa (m) */
  toca?: number;
}
export interface PielCortada { fuera: number[]; frente: number[] }

/**
 * Corta los triángulos «pos» (x, altura, z, de a 9 números) con las losas. «fuera» es lo que sigue (vidrio, panel o
 * marco), «frente» lo que pasa por delante del canto de una losa.
 */
export function cortarEnLosas(pos: number[], losas: LosaCorte[], o: OpcionesCorte = {}): PielCortada {
  const aPlanta = o.aPlanta ?? ((x: number, _h: number, z: number) => ({ x, y: -z }));
  const vueloMax = o.vueloMax ?? 1, toca = o.toca ?? 0.06;
  const ls = [...losas].filter(s => s.zt - s.zb > 1e-4).sort((a, b) => a.zb - b.zb);
  const fuera: number[] = [], frente: number[] = [];
  const poner = (dst: number[], q: V[]) => { for (let i = 1; i + 1 < q.length; i++) dst.push(...q[0], ...q[i], ...q[i + 1]); };
  for (let t = 0; t + 8 < pos.length; t += 9) {
    const tri: V[] = [[pos[t], pos[t + 1], pos[t + 2]], [pos[t + 3], pos[t + 4], pos[t + 5]], [pos[t + 6], pos[t + 7], pos[t + 8]]];
    const y0 = Math.min(tri[0][1], tri[1][1], tri[2][1]), y1 = Math.max(tri[0][1], tri[1][1], tri[2][1]);
    const cruza = ls.filter(s => s.zt > y0 + EPS && s.zb < y1 - EPS);
    if (!cruza.length) { fuera.push(...pos.slice(t, t + 9)); continue; }
    const hs = [...new Set([y0, y1, ...cruza.flatMap(s => [s.zb, s.zt]).filter(h => h > y0 + EPS && h < y1 - EPS)])].sort((a, b) => a - b);
    for (let k = 0; k + 1 < hs.length; k++) {
      const q = entreAlturas(tri, hs[k], hs[k + 1]);
      if (!q.length) continue;
      const ym = (hs[k] + hs[k + 1]) / 2, s = cruza.find(l => l.zb < ym && l.zt > ym);
      if (!s) { poner(fuera, q); continue; }
      const c = q.reduce((a, v) => [a[0] + v[0] / q.length, a[1] + v[1] / q.length, a[2] + v[2] / q.length], [0, 0, 0]);
      const pl = aPlanta(c[0], c[1], c[2]);
      if (dentroPoligono(s.pol, pl.x, pl.y)) continue;                           // dentro de la losa: no se ve
      const d = distanciaBorde(s.pol, pl.x, pl.y);
      if (d <= toca) continue;                                                     // contra el canto: se ve la losa
      poner(d <= vueloMax ? frente : fuera, q);
    }
  }
  return { fuera, frente };
}

// ------------------------------------------------------------------ muros y columnas sobre la piel
/** distancia por defecto a la que un muro o una columna tapa la carpintería (m): solo lo que la toca o la cruza */
export const CARP_MUROS_DEF = 0.05;
/** un pedazo macizo de un muro o una columna en un piso: su planta (convexa) y sus cotas */
export interface Bloque { pol: Punto[]; za: number; zb: number }
const area2 = (q: Punto[]) => q.reduce((s, a, i) => { const b = q[(i + 1) % q.length]; return s + a.x * b.y - b.x * a.y; }, 0);

/** envolvente convexa (cadena monótona) */
export function envolventeConvexa(ps: Punto[]): Punto[] {
  const q = [...ps].sort((a, b) => a.x - b.x || a.y - b.y);
  if (q.length < 3) return q;
  const cr = (o: Punto, a: Punto, b: Punto) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lo: Punto[] = [], hi: Punto[] = [];
  for (const p of q) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 1e-12) lo.pop(); lo.push(p); }
  for (const p of [...q].reverse()) { while (hi.length >= 2 && cr(hi[hi.length - 2], hi[hi.length - 1], p) <= 1e-12) hi.pop(); hi.push(p); }
  return [...lo.slice(0, -1), ...hi.slice(0, -1)];
}
/**
 * un muro (convexo) que está a menos de «hasta» m de la piel: su planta barrida hasta la piel (lo que tapa en la
 * fachada, con el ancho del muro). null si está más lejos.
 */
export function bloqueHastaPiel(pol: Punto[], anillo: Punto[], hasta: number): Punto[] | null {
  // el punto de la piel más cerca del muro, y la dirección hacia él
  let mejor = { d: Infinity, p: pol[0], q: pol[0] };
  for (let i = 0; i < anillo.length; i++) {
    const a = anillo[i], b = anillo[(i + 1) % anillo.length], dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
    for (const p of pol) {
      const t = l2 > 1e-18 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0, q = { x: a.x + dx * t, y: a.y + dy * t }, d = Math.hypot(p.x - q.x, p.y - q.y);
      if (d < mejor.d) mejor = { d, p, q };
    }
  }
  if (bloqueTocaAnillo(pol, anillo, 0.03)) return pol;
  if (mejor.d > hasta) return null;
  const ux = mejor.q.x - mejor.p.x, uy = mejor.q.y - mejor.p.y, L = Math.hypot(ux, uy) || 1, k = (mejor.d + 0.05) / L;
  return envolventeConvexa([...pol, ...pol.map(p => ({ x: p.x + ux * k, y: p.y + uy * k }))]);
}

/** ¿el bloque toca la línea de la piel (un anillo de puntos)? con una tolerancia (m) */
export function bloqueTocaAnillo(pol: Punto[], anillo: Punto[], tol: number): boolean {
  const dSeg = (p: Punto, a: Punto, b: Punto) => { const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy; const t = l2 > 1e-18 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0; return Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t); };
  const cruzan = (a: Punto, b: Punto, c: Punto, d: Punto) => { const o = (p: Punto, q: Punto, r: Punto) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x); return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0; };
  for (let i = 0; i < anillo.length; i++) {
    const a = anillo[i], b = anillo[(i + 1) % anillo.length];
    if (dentroPoligono(pol, a.x, a.y)) return true;
    for (let k = 0; k < pol.length; k++) {
      const c = pol[k], d = pol[(k + 1) % pol.length];
      if (cruzan(a, b, c, d) || dSeg(c, a, b) <= tol || dSeg(a, c, d) <= tol) return true;
    }
  }
  return false;
}

/**
 * Saca de la piel lo que queda tapado por un muro o una columna: cada triángulo se recorta por las cotas y por los
 * lados (agrandados «tol») de cada bloque convexo, y se queda solo lo de afuera. Donde el muro tiene un vano, el bloque
 * no está (prismasCalados), así que la carpintería vuelve a aparecer en el hueco.
 */
export function cortarEnBloques(pos: number[], bloques: Bloque[], o: { aPlanta?: OpcionesCorte['aPlanta']; tol?: number } = {}): number[] {
  if (!bloques.length || !pos.length) return pos;
  const aPlanta = o.aPlanta ?? ((x: number, _h: number, z: number) => ({ x, y: -z }));
  const tol = o.tol ?? 0.03;
  // los lados de cada bloque como semiplanos (adentro: g ≤ 0), corridos «tol» hacia afuera; y su caja
  const bs = bloques.map(b => {
    const s = Math.sign(area2(b.pol)) || 1;
    const lados = b.pol.map((a, i) => { const c = b.pol[(i + 1) % b.pol.length], L = Math.hypot(c.x - a.x, c.y - a.y) || 1; return { a, nx: (s * (c.y - a.y)) / L, ny: (-s * (c.x - a.x)) / L }; });
    const xs = b.pol.map(q => q.x), ys = b.pol.map(q => q.y);
    return { ...b, lados, x0: Math.min(...xs) - tol, x1: Math.max(...xs) + tol, y0: Math.min(...ys) - tol, y1: Math.max(...ys) + tol };
  });
  type Pz = { v: V[]; pl: Punto[] };
  const conPlanta = (v: V[]): Pz => ({ v, pl: v.map(p => aPlanta(p[0], p[1], p[2])) });
  /** recorte por una función afín de los vértices (dada en cada vértice): se queda g ≤ 0 */
  const corte = (pz: Pz, g: (k: number) => number): Pz | null => {
    const v: V[] = [], pl: Punto[] = [];
    for (let i = 0; i < pz.v.length; i++) {
      const j = (i + 1) % pz.v.length, gi = g(i), gj = g(j);
      if (gi <= EPS) { v.push(pz.v[i]); pl.push(pz.pl[i]); }
      if ((gi < -EPS && gj > EPS) || (gi > EPS && gj < -EPS)) {
        const t = gi / (gi - gj), a = pz.v[i], b = pz.v[j], pa = pz.pl[i], pb = pz.pl[j];
        v.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]); pl.push({ x: pa.x + (pb.x - pa.x) * t, y: pa.y + (pb.y - pa.y) * t });
      }
    }
    return v.length >= 3 ? { v, pl } : null;
  };
  const out: number[] = [];
  for (let t = 0; t + 8 < pos.length; t += 9) {
    let piezas: Pz[] = [conPlanta([[pos[t], pos[t + 1], pos[t + 2]], [pos[t + 3], pos[t + 4], pos[t + 5]], [pos[t + 6], pos[t + 7], pos[t + 8]]])];
    const p0 = piezas[0];
    const h0 = Math.min(...p0.v.map(q => q[1])), h1 = Math.max(...p0.v.map(q => q[1]));
    const px0 = Math.min(...p0.pl.map(q => q.x)), px1 = Math.max(...p0.pl.map(q => q.x)), py0 = Math.min(...p0.pl.map(q => q.y)), py1 = Math.max(...p0.pl.map(q => q.y));
    for (const b of bs) {
      if (b.zb <= h0 + EPS || b.za >= h1 - EPS || b.x1 < px0 || b.x0 > px1 || b.y1 < py0 || b.y0 > py1) continue;
      const nuevas: Pz[] = [];
      for (const pz of piezas) {
        // abajo y arriba del bloque quedan
        const ab = corte(pz, k => pz.v[k][1] - b.za); if (ab) nuevas.push(ab);
        const ar = corte(pz, k => b.zb - pz.v[k][1]); if (ar) nuevas.push(ar);
        let medio = corte(pz, k => b.za - pz.v[k][1]); if (medio) medio = corte(medio, k => medio!.v[k][1] - b.zb);
        // en las cotas del bloque: lo de afuera de cada lado queda; lo de adentro de todos, se saca
        for (const l of b.lados) {
          if (!medio) break;
          const m: Pz = medio;
          const g = (k: number) => (m.pl[k].x - l.a.x) * l.nx + (m.pl[k].y - l.a.y) * l.ny - tol;
          const afuera = corte(m, k => -g(k)); if (afuera) nuevas.push(afuera);
          medio = corte(m, g);
        }
      }
      piezas = nuevas;
      if (!piezas.length) break;
    }
    piezas.forEach(pz => { for (let i = 1; i + 1 < pz.v.length; i++) out.push(...pz.v[0], ...pz.v[i], ...pz.v[i + 1]); });
  }
  return out;
}
