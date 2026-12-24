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
