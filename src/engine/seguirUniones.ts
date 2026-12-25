/**
 * Las uniones se mantienen al mover un muro (pedido del usuario, 30/11: «nudos guardados», lo último de los muros del
 * análisis ANALISIS_DISENO_MUROS_TIPO_B.md). Si se corre el alma de un núcleo, las alas que llegaban a ella se estiran
 * o se acortan sobre su propio eje hasta el eje nuevo del alma: no giran ni mueven su otra punta. Vale para tabiques
 * en x o en y que llegaban en L o en T a un tabique perpendicular. Una punta con extensión (extensiones.ts) no sigue:
 * su nudo es otro punto. Si después de mover, el muro ya no pasa por delante de esa punta, la unión se suelta.
 */
import type { Muro } from './modelo';
import { tipoDe } from './modelo';

const TOL = 0.02;
const recto = (m: Muro) => tipoDe(m) === 'tabique';
/** coordenada a lo largo del eje (x para un muro en x) y la de costado */
const lo = (m: Muro) => (m.dir === 'X' ? m.x : m.y), cost = (m: Muro) => (m.dir === 'X' ? m.y : m.x);
const puntas = (m: Muro) => [lo(m) - m.largo / 2, lo(m) + m.largo / 2];

/**
 * Corrige en «muros» (después de mover) los que no se movieron, tomando cómo estaban en «antes». Devuelve los ids que
 * se estiraron o acortaron.
 */
export function seguirUniones(antes: Muro[], muros: Muro[], movidos: Set<string>): string[] {
  const previo = new Map(antes.map(m => [m.id, m]));
  const ahora = new Map(muros.map(m => [m.id, m]));
  const cambiados: string[] = [];
  for (const W of muros) {
    if (movidos.has(W.id) || !recto(W)) continue;
    const W0 = previo.get(W.id);
    if (!W0 || W0.dir !== W.dir || Math.abs(lo(W0) - lo(W)) > 1e-9 || Math.abs(cost(W0) - cost(W)) > 1e-9 || Math.abs(W0.largo - W.largo) > 1e-9) continue;
    const [a0, b0] = puntas(W0);
    let ini = a0, fin = b0, cambio = false;
    for (const k of [0, 1] as const) {
      if ((k === 0 ? W0.extIni : W0.extFin)) continue;
      const p = k === 0 ? a0 : b0;
      for (const id of movidos) {
        const M0 = previo.get(id), M = ahora.get(id);
        if (!M0 || !M || !recto(M0) || !recto(M) || M0.dir === W0.dir || M.dir !== M0.dir) continue;
        // la punta de W estaba sobre el eje de M (L o T): en el eje de M, a lo largo, y W pasaba por delante de M
        if (Math.abs(p - cost(M0)) > TOL) continue;
        const [m0, m1] = puntas(M0);
        if (cost(W0) < m0 - TOL || cost(W0) > m1 + TOL) continue;
        // después: el eje nuevo de M, si W sigue pasando por delante
        const [n0, n1] = puntas(M);
        if (cost(W0) < n0 - TOL || cost(W0) > n1 + TOL) continue;
        const nuevo = cost(M);
        if (Math.abs(nuevo - p) < 1e-9) continue;
        if (k === 0) ini = nuevo; else fin = nuevo;
        cambio = true;
        break;
      }
    }
    if (!cambio || fin - ini < 0.1) continue;
    const L = +(fin - ini).toFixed(4), c = +((ini + fin) / 2).toFixed(4);
    // (sus puertas y ventanas quedan donde estaban: se miden desde el centro del muro)
    if (W0.aberturas?.length) W.aberturas = W0.aberturas.map(o => ({ ...o, s: +(o.s + lo(W0) - c).toFixed(4) }));
    W.largo = L;
    if (W.dir === 'X') W.x = c; else W.y = c;
    cambiados.push(W.id);
  }
  return cambiados;
}
