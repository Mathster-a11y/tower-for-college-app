/**
 * Un muro que gira con la losa, a la altura de un piso (pedido del usuario, 26/12: «la estructura que gira junto con la
 * losa»). El muro se dibuja una sola vez, en la losa base; en cada piso de arriba está en el mismo lugar de la losa: su
 * centro gira (y se acerca o se aleja, si la torre se afina) alrededor del centro de la losa, y su sección gira el mismo
 * ángulo. En altura cada tramo es recto y a plomo: el cambio es un salto en cada losa (escalonado).
 *
 * Los tramos los calcula giraLosa.ts desde el perfil de la torre y quedan guardados en el muro: `muroEn` (modelo.ts) los
 * usa, así que el 3D, los cortes, los planos y las láminas ven el muro donde está en cada piso.
 */
import type { Muro } from './modelo';
import { girar, perfilDeMuro, propiedades, trasladar, type VerticePerfil } from './perfil';

/** desde qué cota, el ángulo acumulado (grados, antihorario) y, si la torre se afina, los factores en x y en y */
export type TramoGiro = [desde: number, ang: number, kx?: number, ky?: number];
export interface GiraLosa { cx: number; cy: number; tramos: TramoGiro[] }

const r6 = (v: number) => Math.round(v * 1e6) / 1e6, r4 = (v: number) => Math.round(v * 1e4) / 1e4;

/** el tramo que rige a la cota z (null: en la losa base o más abajo, donde el muro está como se dibujó) */
export function tramoGiro(m: Pick<Muro, 'gira'>, z: number): TramoGiro | null {
  let t: TramoGiro | null = null;
  for (const x of m.gira?.tramos ?? []) { if (x[0] > z + 1e-6) break; t = x; }
  return t;
}
/** a dónde va un punto que acompaña a ese muro (el centro se mueve con la losa; alrededor de él todo gira sin deformarse) */
export function puntoQueGira(m: Pick<Muro, 'gira' | 'x' | 'y'>, z: number): (q: { x: number; y: number }) => { x: number; y: number } {
  const t = tramoGiro(m, z);
  if (!t) return q => q;
  const a = (t[1] * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), g = m.gira!;
  const ux = (m.x - g.cx) * (t[2] ?? 1), uy = (m.y - g.cy) * (t[3] ?? t[2] ?? 1);
  const x = g.cx + ux * c - uy * s, y = g.cy + ux * s + uy * c;
  return q => ({ x: r6(x + (q.x - m.x) * c - (q.y - m.y) * s), y: r6(y + (q.x - m.x) * s + (q.y - m.y) * c) });
}

/** el muro como está en ese tramo: en su lugar y con la sección girada (sin la marca, para no girarlo dos veces) */
export function muroGirado(m: Muro, z: number): Muro {
  const t = tramoGiro(m, z);
  if (!t) return m;
  const c = puntoQueGira(m, z)(m), ang = ((t[1] % 360) + 360) % 360, tipo = m.tipo ?? 'tabique', ab = m.aberturas?.length ? m.aberturas : null;
  const n: Muro = { ...m, x: c.x, y: c.y, gira: null, pegadoA: '', pegadoB: '' };
  if (tipo === 'tubo-circ') { if (ab) n.aberturas = ab.map(q => ({ ...q, s: (((q.s + ang) % 360) + 360) % 360 })); return n; }
  // un cuarto de vuelta justo: sigue siendo el mismo tipo de muro, en x o en y
  const cuartos = Math.round(ang / 90), justo = Math.abs(ang - cuartos * 90) < 1e-6;
  if (justo && !ab && tipo !== 'perfil') {
    if (cuartos % 2) { if (tipo === 'tubo-rect') { n.largo = m.ladoY ?? m.largo; n.ladoY = m.largo; } else n.dir = m.dir === 'X' ? 'Y' : 'X'; }
    return n;
  }
  const local = tipo === 'perfil' ? m.perfil! : trasladar(perfilDeMuro(m), -m.x, -m.y);
  let receta = m.receta ?? null, abs = ab;
  // un tabique con puertas pasa a ser un muro sobre su eje: así sigue teniendo sus puertas y ventanas en diagonal
  if (tipo === 'tabique' && ab) {
    const h = m.largo / 2, d = m.dir === 'X' ? { x: h, y: 0 } : { x: 0, y: h };
    receta = { v: [{ x: -d.x, y: -d.y }, d], cerrado: false, e: m.espesor, just: 'eje' };
    abs = ab.map(q => ({ ...q, s: r6(q.s + h) }));
  }
  const pf = girar(local, ang), k = propiedades(pf), ax = k.x1 - k.x0, ay = k.y1 - k.y0;
  Object.assign(n, { tipo: 'perfil', perfil: pf, dir: ay >= ax ? 'Y' : 'X', largo: r4(Math.max(ax, ay)), espesor: r4(Math.min(ax, ay)) });
  delete n.ladoY; delete n.receta; delete n.aberturas; delete n.espesores;
  if (receta) n.receta = { ...receta, v: girar({ v: receta.v as VerticePerfil[] }, ang).v };
  if (abs && receta) n.aberturas = abs;       // (un tubo rectangular con puertas se ve sin ellas cuando está en diagonal)
  return n;
}
