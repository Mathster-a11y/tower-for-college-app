/**
 * Enderezar una foto sacada en perspectiva: la transformación proyectiva que lleva cuatro puntos a otros cuatro (los de
 * un rectángulo) y el remuestreo de la imagen. Solo cuentas, sin DOM.
 */
import type { Punto } from './silueta';

/** matriz 3 × 3 por filas (la última cifra vale 1) */
export type Homografia = [number, number, number, number, number, number, number, number, number];

/** la que lleva cada punto de «de» al de «a» (cuatro y cuatro), o null si tres quedan alineados */
export function homografia(de: Punto[], a: Punto[]): Homografia | null {
  const M: number[][] = [];
  for (let i = 0; i < 4; i++) {
    const { x, y } = de[i], { x: u, y: v } = a[i];
    M.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  }
  for (let c = 0; c < 8; c++) {
    let p = c; for (let r = c + 1; r < 8; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-9) return null;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < 8; r++) { if (r === c) continue; const f = M[r][c] / M[c][c]; if (f) for (let k = c; k < 9; k++) M[r][k] -= f * M[c][k]; }
  }
  return [...M.map((f, i) => f[8] / f[i]), 1] as Homografia;
}

export function aplicarH(h: Homografia, p: Punto): Punto {
  const w = h[6] * p.x + h[7] * p.y + h[8];
  return { x: (h[0] * p.x + h[1] * p.y + h[2]) / w, y: (h[3] * p.x + h[4] * p.y + h[5]) / w };
}

/** ordena cuatro puntos en vuelta: arriba izq., arriba der., abajo der., abajo izq. (con la y para arriba) */
export function ordenarCuatro(ps: Punto[]): Punto[] {
  const c = { x: ps.reduce((s, p) => s + p.x, 0) / 4, y: ps.reduce((s, p) => s + p.y, 0) / 4 };
  const v = [...ps].sort((a, b) => Math.atan2(b.y - c.y, b.x - c.x) - Math.atan2(a.y - c.y, a.x - c.x));   // horario
  // empieza en el que está más arriba y a la izquierda
  let k = 0; v.forEach((p, i) => { if (p.y - p.x > v[k].y - v[k].x + 1e-9) k = i; });
  return [...v.slice(k), ...v.slice(0, k)];
}

/** ¿los cuatro, en vuelta, forman un cuadrilátero convexo con lugar adentro? */
export function cuadrilateroSano(ps: Punto[]): boolean {
  let s = 0;
  for (let i = 0; i < 4; i++) {
    const a = ps[i], b = ps[(i + 1) % 4], c = ps[(i + 2) % 4], z = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (Math.abs(z) < 1e-4) return false;
    if (s && Math.sign(z) !== s) return false;
    s = Math.sign(z);
  }
  return true;
}

export interface Pixeles { data: Uint8ClampedArray; width: number; height: number }

/**
 * Qué parte del plano (en unidades del rectángulo: 0 a 1 en los dos ejes) entra en la foto enderezada: la foto entera si
 * se puede, sin pasar de `max` rectángulos para cada lado (cerca del horizonte de la foto, se iría al infinito).
 */
export function cuadroEnderezado(aUnidad: Homografia, w: number, h: number, max = 2): { x0: number; y0: number; x1: number; y1: number } {
  let x0 = 0, y0 = 0, x1 = 1, y1 = 1;
  const dentro = (p: Punto) => { const q = aplicarH(aUnidad, p), s = aUnidad[6] * p.x + aUnidad[7] * p.y + aUnidad[8]; return { ...q, ok: s > 0 }; };
  // (el signo de la escala cambia pasado el horizonte: esos puntos no cuentan)
  const N = 24;
  for (let i = 0; i <= N; i++) for (const p of [{ x: (w * i) / N, y: 0 }, { x: (w * i) / N, y: h }, { x: 0, y: (h * i) / N }, { x: w, y: (h * i) / N }]) {
    const q = dentro(p);
    if (!q.ok || !isFinite(q.x) || !isFinite(q.y)) continue;
    x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y);
  }
  return { x0: Math.max(x0, -max), y0: Math.max(y0, -max), x1: Math.min(x1, 1 + max), y1: Math.min(y1, 1 + max) };
}

/** remuestrea «src» en «dst»: cada píxel (i, j) de dst se busca en aFuente(i, j) (bilineal; afuera, blanco) */
export function remuestrear(src: Pixeles, dst: Pixeles, aFuente: Homografia) {
  const { data: S, width: w, height: h } = src, D = dst.data, H = aFuente;
  for (let j = 0, o = 0; j < dst.height; j++) for (let i = 0; i < dst.width; i++, o += 4) {
    const px = i + 0.5, py = j + 0.5, q = H[6] * px + H[7] * py + H[8];
    const x = (H[0] * px + H[1] * py + H[2]) / q - 0.5, y = (H[3] * px + H[4] * py + H[5]) / q - 0.5;
    D[o + 3] = 255;
    if (!(q > 0) || !(x > -0.5 && y > -0.5 && x < w - 0.5 && y < h - 0.5)) { D[o] = D[o + 1] = D[o + 2] = 255; continue; }
    const xi = Math.max(0, Math.floor(x)), yi = Math.max(0, Math.floor(y)), xj = Math.min(w - 1, xi + 1), yj = Math.min(h - 1, yi + 1);
    const fx = Math.max(0, x - xi), fy = Math.max(0, y - yi);
    const a = (yi * w + xi) * 4, b = (yi * w + xj) * 4, c = (yj * w + xi) * 4, d = (yj * w + xj) * 4;
    for (let k = 0; k < 3; k++) D[o + k] = (S[a + k] * (1 - fx) + S[b + k] * fx) * (1 - fy) + (S[c + k] * (1 - fx) + S[d + k] * fx) * fy;
  }
}

/** la compuesta: primero b, después a */
export const componerH = (a: Homografia, b: Homografia): Homografia => {
  const m = [0, 1, 2].flatMap(f => [0, 1, 2].map(c => a[f * 3] * b[c] + a[f * 3 + 1] * b[3 + c] + a[f * 3 + 2] * b[6 + c]));
  return m.map(v => v / m[8]) as Homografia;
};
