/**
 * Dos variantes de la torre de 34 pisos de Justo y Augusto que sí verifican, con la planta casi igual (pedido del
 * usuario, 29/11). Las dos parten de ejemplo34.json y cambian lo mínimo:
 *  - 01, con las solicitaciones de la planilla (método Planilla): las áreas de influencia reales de la losa (en el
 *    archivo eran 10 m² por pieza, provisorias) y columnas de Ø 0,70 m en lugar de Ø 0,40 m.
 *  - 02, con todo lo del CIRSOC (viento del 102-25, combinaciones del 101-25, hormigón del 201): lo de la 01 con
 *    columnas de Ø 0,80 m, los tabiques de los núcleos de 0,50 m (eran 0,35 m), hormigón H40 y una platea de 40 × 50 m.
 */
import { ejemploPlanta34 } from './ejemplo34';
import { areasInfluencia } from './areas';
import type { Proyecto } from './modelo';

/** el nivel tipo del que salen las áreas de influencia (el 15º, a media altura) */
const NIVEL_TIPO = '15º';

/** qué cambia cada variante respecto de la torre original (para mostrarlo con el ejemplo) */
export const CAMBIOS_34: Record<'01' | '02', string[]> = {
  '01': [
    'Áreas de influencia: las de la losa del 15º (Diseño → Áreas), en lugar de 10 m² en cada pieza.',
    'Columnas de Ø 0,70 m macizas (eran de Ø 0,40 m): con su área real, las de Ø 0,40 m no alcanzan a compresión.',
  ],
  '02': [
    'Áreas de influencia: las de la losa del 15º (Diseño → Áreas), en lugar de 10 m² en cada pieza.',
    'Columnas de Ø 0,80 m macizas (eran de Ø 0,40 m).',
    'Tabiques de los núcleos de 0,50 m (eran de 0,35 m): con 0,35 m el núcleo T1 pedía más del 4 % de acero.',
    'Hormigón H40 (era H30).',
    'Platea de 40 × 50 m (era de 30 × 40,1 m): sin ella, con 0,6 D + 0,6 W un borde de la platea se levanta.',
  ],
};

function base(nombre: string): Proyecto {
  const p = ejemploPlanta34();
  p.nombre = nombre;
  // áreas de influencia: las de la losa del nivel tipo, y que sigan solas a la planta si se cambia
  const i = Math.max(0, p.niveles.findIndex(n => n.nombre === NIVEL_TIPO));
  const a = areasInfluencia(p, i);
  p.muros.forEach(m => { if (a.area[m.id] !== undefined) m.areaInf = Math.round(a.area[m.id] * 10) / 10; });
  p.areasAuto = p.niveles[i].cota;
  return p;
}
const columnas = (p: Proyecto, D: number) => p.muros.forEach(m => { if (m.tipo === 'tubo-circ') { m.largo = D; m.espesor = D / 2; } });

export function ejemplo34Planilla(): Proyecto {
  const p = base('Torre 34 pisos (Justo y Augusto) 01');
  columnas(p, 0.7);
  p.calculo = { ...p.calculo!, metodo: 'planilla' };
  return p;
}

export function ejemplo34Cirsoc(): Proyecto {
  const p = base('Torre 34 pisos (Justo y Augusto) 02');
  columnas(p, 0.8);
  p.muros.forEach(m => { if (!m.tipo) m.espesor = 0.5; });
  p.hormigon = 'H40';
  p.fundacion = { ...p.fundacion, b1: 40, a1: 50 };
  p.calculo = { ...p.calculo!, metodo: 'cirsoc' };
  return p;
}
