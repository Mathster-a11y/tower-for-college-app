/**
 * Una columna inclinada (sube en hélice con la losa, giroMuro.ts) como cuerpo: su contorno a cualquier cota, con los
 * vértices siempre en el mismo orden, y lo que corta de ella un plano vertical. Lo usan el 3D, los cortes y los planos.
 */
import { puntoQueGira } from './giroMuro';
import { espesorEn, type Muro } from './modelo';
import { perfilDeMuro, polilinea } from './perfil';

export { esInclinado } from './giroMuro';
type P = { x: number; y: number };

/** el contorno de la sección como se dibujó (en la losa base), con el espesor que tiene a la cota z */
export const contornoBase = (m: Muro, z: number, seg = 12): P[] => polilinea(perfilDeMuro({ ...m, espesor: espesorEn(m, z), gira: null }).v, seg).map(q => ({ x: q.x, y: q.y }));
/** el contorno a la cota z (zEsp: la cota de donde sale el espesor, si z es justo un cambio) */
export const contornoA = (m: Muro, z: number, zEsp = z, seg = 12): P[] => contornoBase(m, zEsp, seg).map(puntoQueGira(m, z));

/** un pedazo cortado: entre z0 y z1, de a0 a b0 abajo y de a1 a b1 arriba (un trapecio) */
export interface TrapecioCorte { z0: number; z1: number; a0: number; b0: number; a1: number; b1: number }
/**
 * lo que un plano vertical corta de la columna entre dos cotas; «cruces» da dónde corta el plano a un contorno. Si la
 * corta en todo el tramo es un solo trapecio; si entra o sale del plano en el camino, va en tajadas.
 */
export function corteInclinado(m: Muro, za: number, zb: number, cruces: (pol: P[]) => number[]): TrapecioCorte[] {
  const n = 12, zm = (za + zb) / 2, base = contornoBase(m, zm);
  const en = (z: number) => { const xs = cruces(base.map(puntoQueGira(m, z))); return xs.length >= 2 ? [Math.min(...xs), Math.max(...xs)] : null; };
  const zs = Array.from({ length: n + 1 }, (_, i) => za + ((zb - za) * i) / n), cs = zs.map(en);
  if (cs.every(Boolean)) return [{ z0: za, z1: zb, a0: cs[0]![0], b0: cs[0]![1], a1: cs[n]![0], b1: cs[n]![1] }];
  const out: TrapecioCorte[] = [];
  for (let i = 0; i < n; i++) {
    const a = cs[i], b = cs[i + 1]; if (!a && !b) continue;
    const A = a ?? [(b![0] + b![1]) / 2, (b![0] + b![1]) / 2], B = b ?? [(a![0] + a![1]) / 2, (a![0] + a![1]) / 2];
    out.push({ z0: zs[i], z1: zs[i + 1], a0: A[0], b0: A[1], a1: B[0], b1: B[1] });
  }
  return out;
}
