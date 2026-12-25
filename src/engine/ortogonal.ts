/**
 * Ortogonalidad de losas y carpinterías (pedido del usuario, 30/11: «faltan herramientas de ortogonalidad»).
 *  - alinear90: al arrastrar un vértice, si el lado que lo une con un vecino queda casi horizontal o casi vertical
 *    (menos de «tol» grados), se lo deja exacto: el vértice toma la y (o la x) del vecino.
 *  - enderezarSilueta: los lados rectos casi horizontales o casi verticales de un contorno quedan exactos (los dos
 *    vértices de cada uno toman la coordenada media). Los arcos y las Bézier no se tocan.
 */
import type { Vertice } from './silueta';

type P = { x: number; y: number };
const casi = (dx: number, dy: number, tol: number) => {
  const a = (Math.atan2(Math.abs(dy), Math.abs(dx)) * 180) / Math.PI;       // 0 = horizontal, 90 = vertical
  return a <= tol ? 'h' : a >= 90 - tol ? 'v' : null;
};

/**
 * el punto q con los lados hacia sus vecinos a y c a 90° (si están cerca); dice qué se alineó. dMax: lo más que se corre
 * el punto para alinearlo (solo con el ángulo, en un lado de 20 m el vértice quedaba clavado casi 3 m)
 */
export function alinear90(q: P, a: P | null, c: P | null, tol = 8, dMax = Infinity): { p: P; h: boolean; v: boolean } {
  let x = q.x, y = q.y, h = false, v = false;
  for (const o of [a, c]) {
    if (!o) continue;
    const t = casi(q.x - o.x, q.y - o.y, tol);
    if (t === 'h' && !h && Math.abs(q.y - o.y) <= dMax) { y = o.y; h = true; }
    if (t === 'v' && !v && Math.abs(q.x - o.x) <= dMax) { x = o.x; v = true; }
  }
  return { p: { x, y }, h, v };
}

/** el contorno con sus lados rectos casi ortogonales a 90° exactos; devuelve cuántos lados se enderezaron */
export function enderezarSilueta(v: Vertice[], tol = 10): number {
  const n = v.length;
  if (n < 3) return 0;
  const rectos = (i: number) => !(Math.abs(v[i].b ?? 0) > 1e-9 || (v[i] as { c1?: unknown }).c1);
  let cambios = 0;
  for (let pasada = 0; pasada < 3; pasada++) {
    let hubo = false;
    for (let i = 0; i < n; i++) {
      if (!rectos(i)) continue;
      const a = v[i], b = v[(i + 1) % n], t = casi(b.x - a.x, b.y - a.y, tol);
      if (t === 'h' && Math.abs(a.y - b.y) > 1e-9) { const m = +((a.y + b.y) / 2).toFixed(4); a.y = m; b.y = m; hubo = true; if (!pasada) cambios++; }
      if (t === 'v' && Math.abs(a.x - b.x) > 1e-9) { const m = +((a.x + b.x) / 2).toFixed(4); a.x = m; b.x = m; hubo = true; if (!pasada) cambios++; }
    }
    if (!hubo) break;
  }
  return cambios;
}
