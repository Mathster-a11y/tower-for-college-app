/**
 * Extensiones de un tabique más allá de su nudo (pedido del usuario, 29/11): para ganar rigidez se alarga una pantalla
 * sin mover el nudo donde se encuentra con los demás muros ni deformar a los vecinos. El muro guarda su largo total (el
 * cálculo, el 3D, el Excel y el SKP lo toman entero) y cuánto de ese largo es extensión en cada punta; el nudo es la
 * punta menos la extensión. Solo extensiones positivas: no se recorta un muro sin mover el nudo.
 * Como la punta del muro extendido ya no coincide con la del vecino, la unión pasa de L a T (juntas.ts): el vecino se
 * corta contra la cara del muro que sigue de largo, que es el contrafuerte que se busca.
 */
import type { Muro } from './modelo';
import { tipoDe } from './modelo';

export type Punta = 'ini' | 'fin';
const campo = (k: Punta) => (k === 'ini' ? 'extIni' : 'extFin') as 'extIni' | 'extFin';

/** se puede extender: tabiques rectos (en x o en y) */
export const extensible = (m: Muro) => tipoDe(m) === 'tabique';

/** el largo entre nudos (sin las extensiones) */
export const largoEntreNudos = (m: Muro) => m.largo - (m.extIni ?? 0) - (m.extFin ?? 0);

/** los dos nudos del muro (las puntas del eje sin las extensiones) */
export function nudos(m: Muro): [{ x: number; y: number }, { x: number; y: number }] {
  const h = m.largo / 2, a = -h + (m.extIni ?? 0), b = h - (m.extFin ?? 0);
  return m.dir === 'X' ? [{ x: m.x + a, y: m.y }, { x: m.x + b, y: m.y }] : [{ x: m.x, y: m.y + a }, { x: m.x, y: m.y + b }];
}

/**
 * el mismo muro con la extensión de una punta en x (m, ≥ 0): el nudo queda quieto, cambian el largo y el centro.
 * Devuelve null (y no cambia nada) si el valor no vale.
 */
export function conExtension(m: Muro, punta: Punta, x: number): Muro | null {
  if (!extensible(m) || !Number.isFinite(x) || x < 0) return null;
  const k = campo(punta), antes = m[k] ?? 0, d = +(x - antes).toFixed(4);
  if (largoEntreNudos(m) <= 1e-6) return null;
  const s = punta === 'ini' ? -1 : 1;          // la punta de inicio es la de menor x (o y)
  const r: Muro = { ...m, largo: +(m.largo + d).toFixed(4) };
  if (m.dir === 'X') r.x = +(m.x + (s * d) / 2).toFixed(4); else r.y = +(m.y + (s * d) / 2).toFixed(4);
  if (x > 1e-9) r[k] = +x.toFixed(4); else delete r[k];
  return r;
}
