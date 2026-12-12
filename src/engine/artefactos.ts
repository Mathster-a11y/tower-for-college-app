/**
 * Artefactos de la obra que atraviesan las losas: ascensores y plenos. Son huecos de la losa (HuecoLosa) con su tipo:
 * no hay losa ahí (no carga a los muros vecinos), y se dibujan con su símbolo en la planta y en el 3D.
 */
import type { HuecoLosa } from './modelo';

export type TipoArtefacto = 'hueco' | 'ascensor' | 'pleno';
/** lado mínimo del pasadizo de un ascensor (m) */
export const LADO_MIN_ASCENSOR = 1.8;
export const NOMBRE_ARTEFACTO: Record<TipoArtefacto, string> = { hueco: 'Hueco', ascensor: 'Ascensor', pleno: 'Pleno' };
export const tipoArtefacto = (h: HuecoLosa): TipoArtefacto => h.tipo ?? 'hueco';
export const ladoMinimo = (t: TipoArtefacto) => (t === 'ascensor' ? LADO_MIN_ASCENSOR : 0.1);

const r3 = (v: number) => +v.toFixed(3);
/**
 * el rectángulo de dos esquinas opuestas, con cada lado de al menos «min» m: si un lado queda corto, la segunda esquina se
 * corre hacia donde se arrastró (la primera queda fija)
 */
export function rectanguloMinimo(a: { x: number; y: number }, b: { x: number; y: number }, min: number): { x: number; y: number }[] {
  const sx = b.x >= a.x ? 1 : -1, sy = b.y >= a.y ? 1 : -1;
  const bx = Math.abs(b.x - a.x) < min ? a.x + sx * min : b.x, by = Math.abs(b.y - a.y) < min ? a.y + sy * min : b.y;
  return [{ x: a.x, y: a.y }, { x: bx, y: a.y }, { x: bx, y: by }, { x: a.x, y: by }].map(q => ({ x: r3(q.x), y: r3(q.y) }));
}
/** id y nombre libres para un artefacto nuevo («Ascensor 2», «Pleno 1»…) */
export function nuevoArtefacto(hs: HuecoLosa[], tipo: TipoArtefacto, v: { x: number; y: number }[]): HuecoLosa {
  let k = 1; while (hs.some(h => h.id === `H${k}`)) k++;
  let n = 1; while (hs.some(h => h.nombre === `${NOMBRE_ARTEFACTO[tipo]} ${n}`)) n++;
  return { id: `H${k}`, nombre: `${NOMBRE_ARTEFACTO[tipo]} ${n}`, v, ...(tipo === 'hueco' ? {} : { tipo }) };
}
/** caja del hueco */
export function cajaHueco(h: HuecoLosa) {
  const xs = h.v.map(q => q.x), ys = h.v.map(q => q.y);
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
}
