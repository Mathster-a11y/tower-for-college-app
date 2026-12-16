/**
 * Ancho de ala efectivo de los muros estructurales (método CIRSOC; pedido del usuario, 30/11). El ala de una pieza
 * (los muros perpendiculares al viento) cuenta desde la cara del alma hasta la menor de: la mitad de la distancia al
 * alma vecina y el 25 % de la altura total del muro (ACI 318-19, 18.10.5.2). El CIRSOC 201-25 no da un ancho de ala
 * para tabiques (6.3.2 es para vigas T, y el proyecto sismorresistente de tabiques va al INPRES-CIRSOC 103, Parte II,
 * según 11.1.2): se mantiene ese criterio, el mismo del 21.7.5.2 del ACI 318-05 en que se basaba el 201-2005.
 * Entre dos almas el ala siempre cuenta entera (cada mitad va a su alma); el límite que puede mandar es el del vuelo
 * de afuera de las almas de los extremos: 0,25·H. En una torre H es de decenas de metros y casi nunca manda; sí, en un
 * muro corto en altura (zDesde/zHasta) con un ala muy larga o una extensión grande.
 * La Planilla y la Guía siguen con sus métodos (alas enteras, como la cátedra): este control es solo del CIRSOC.
 */
import type { Muro, Proyecto } from './modelo';
import { rectangulos } from './modelo';
import type { Asignacion, Direccion } from './mapping';
import type { Control } from './verificaciones';

export interface VueloAla { pieza: string; dir: Direccion; muro: string; vuelo: number; limite: number; H: number }

const f2 = (x: number) => x.toFixed(2).replace('.', ',');

/** los vuelos de ala de cada pieza que pasan el ancho efectivo (y el mayor cociente vuelo / límite de todas) */
export function vuelosDeAla(p: Proyecto, asig: Asignacion): { excedidos: VueloAla[]; peor: VueloAla | null } {
  const zTop = p.niveles[0]?.cota ?? 0;
  const zBase = Math.min(0, ...p.niveles.map(n => n.cota).filter(z => z >= 0));
  const porId = new Map(p.muros.map(m => [m.id, m]));
  const excedidos: VueloAla[] = [];
  let peor: VueloAla | null = null;
  for (const pz of asig.piezas) {
    if (pz.filaHoja === null) continue;
    const dir = pz.dir, ms = pz.muros.map(id => porId.get(id)).filter((m): m is Muro => !!m);
    const papel = (m: Muro) => asig.papeles[m.id]?.[dir] ?? '';
    const almas = ms.filter(m => /^alma/.test(papel(m))), alas = ms.filter(m => /^ala/.test(papel(m)));
    if (!almas.length || !alas.length) continue;
    // a lo largo del ala: x en el viento A (las alas van en x), y en el B
    const s = (r: { x: number; y: number; ax: number; ay: number }) => (dir === 'A' ? [r.x - r.ax / 2, r.x + r.ax / 2] : [r.y - r.ay / 2, r.y + r.ay / 2]);
    const caras = almas.flatMap(m => rectangulos(m).map(s));
    const c0 = Math.min(...caras.map(c => c[0])), c1 = Math.max(...caras.map(c => c[1]));
    for (const a of alas) {
      const H = (a.zHasta ?? zTop) - (a.zDesde ?? zBase);
      if (!(H > 0)) continue;
      const limite = 0.25 * H;
      for (const r of rectangulos(a)) {
        const [a0, a1] = s(r), vuelo = Math.max(0, c0 - a0, a1 - c1);
        const v: VueloAla = { pieza: pz.nombre, dir, muro: a.id, vuelo, limite, H };
        if (!peor || vuelo / limite > peor.vuelo / peor.limite) peor = v;
        if (vuelo > limite + 1e-6) excedidos.push(v);
      }
    }
  }
  return { excedidos, peor };
}

/** el control del método CIRSOC (uno solo, con el peor caso) */
export function controlAlaEfectiva(p: Proyecto, asig: Asignacion): Control | null {
  const { excedidos, peor } = vuelosDeAla(p, asig);
  if (!peor) return null;
  const ok = !excedidos.length;
  return {
    grupo: 'Rigidez', nombre: 'Ancho de ala efectivo (CIRSOC)', fuente: 'ACI 318-19 18.10.5.2 (INPRES-CIRSOC 103-II; el 201-25 no lo trae)',
    criterio: 'vuelo del ala desde la cara del alma ≤ 0,25 · altura total del muro (entre almas, la mitad de la distancia: cuenta entera)',
    planilla: null, guia: peor.vuelo / peor.limite, unidad: 'vuelo / límite', estado: ok ? 'verifica' : 'atención',
    nota: ok
      ? `El mayor vuelo es el de ${peor.muro} (pieza ${peor.pieza}): ${f2(peor.vuelo)} m, con un límite de ${f2(peor.limite)} m (H = ${f2(peor.H)} m). Las alas cuentan enteras.`
      : `${excedidos.map(v => `${v.muro} (pieza ${v.pieza}, viento ${v.dir}): vuela ${f2(v.vuelo)} m y cuentan ${f2(v.limite)} m`).join('; ')}. El J de esas piezas está tomado con el ala entera: es un poco más rígido de lo que admite el reglamento. Acortá el ala (o la extensión) o sumá un alma cerca de la punta.`,
  };
}
