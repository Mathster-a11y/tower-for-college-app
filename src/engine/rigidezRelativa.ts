/**
 * «Rigidez relativa en planta» (como el cuadro 4.4 de la guía): el J de cada pieza en el viento elegido, cuánto pone
 * el alma y cuánto las alas en los núcleos y tubos, y qué parte del total toma cada una (J / ΣJ).
 * Pedido del usuario: los tubos y núcleos arriba de todo; sin las piezas de J < 1 m⁴ ni las que están fuera del cálculo.
 */
import type { Muro, Proyecto } from './modelo';
import { rectangulos, tipoDe } from './modelo';
import type { Asignacion, Direccion } from './mapping';

export interface FilaRigidez {
  nombre: string;
  J: number;
  /** núcleo o tubo: lo que pone el alma (paralela al viento) y lo que ponen las alas, en m⁴ (suman J) */
  alma?: number; alas?: number;
  nucleo: boolean;
  /** J / ΣJ de las piezas del cuadro */
  rel: number;
}
export interface CuadroRigidez {
  filas: FilaRigidez[];
  SJ: number;
  /** las que no entran al cuadro por tener J < 1 m⁴ (entran al cálculo igual) */
  chicas: { n: number; J: number };
  /** ΣJ de todas las piezas que entran al cálculo */
  SJtodas: number;
}

export const J_MINIMO_CUADRO = 1;

const macizo = (m: Muro) => (tipoDe(m) === 'tubo-circ' || tipoDe(m) === 'tubo-rect') && m.espesor >= Math.min(m.largo, m.ladoY ?? m.largo) / 2 - 1e-9;

/** fracción del J que pone el alma: rectángulos de las almas (o los alargados en el sentido del viento, en un tubo), con Steiner al baricentro de la pieza */
function fraccionAlma(ms: Muro[], papel: (m: Muro) => string, dir: Direccion): number | null {
  const rs = ms.flatMap(m => {
    const p = papel(m), t = tipoDe(m);
    return rectangulos(m).map(r => {
      const b = dir === 'A' ? r.ax : r.ay, h = dir === 'A' ? r.ay : r.ax, s = dir === 'A' ? r.y : r.x;
      const alma = t === 'tubo-rect' ? h > b : p === 'alma' || p === 'alma der.';
      return { A: b * h, I: (b * h ** 3) / 12, s, alma };
    });
  });
  const A = rs.reduce((q, r) => q + r.A, 0);
  if (!(A > 0)) return null;
  const sg = rs.reduce((q, r) => q + r.A * r.s, 0) / A;
  const Jr = (r: (typeof rs)[number]) => r.I + r.A * (r.s - sg) ** 2;
  const tot = rs.reduce((q, r) => q + Jr(r), 0), alma = rs.filter(r => r.alma).reduce((q, r) => q + Jr(r), 0);
  return tot > 0 ? alma / tot : null;
}

/**
 * @param Jde el J con el que el método reparte (el de la hoja J en la Planilla); por defecto, el de la sección real
 */
export function cuadroRigidez(p: Proyecto, asig: Asignacion, dir: Direccion, Jde?: (pz: Asignacion['piezas'][number]) => number): CuadroRigidez {
  const porId = new Map(p.muros.map(m => [m.id, m]));
  const fuera = (n: string) => p.clasesPieza?.[n]?.enJ === false;
  const piezas = asig.piezas.filter(x => x.dir === dir && x.filaHoja !== null && !fuera(x.nombre));
  const J = (x: (typeof piezas)[number]) => (Jde ? Jde(x) : (x.Jreal ?? x.Jhoja ?? 0));
  const SJtodas = piezas.reduce((q, x) => q + J(x), 0);
  const grandes = piezas.filter(x => J(x) >= J_MINIMO_CUADRO - 1e-12);
  const chicas = piezas.filter(x => J(x) < J_MINIMO_CUADRO - 1e-12);
  const SJ = grandes.reduce((q, x) => q + J(x), 0);
  const filas: FilaRigidez[] = grandes.map(x => {
    const ms = x.muros.map(id => porId.get(id)).filter((m): m is Muro => !!m);
    const papel = (m: Muro) => asig.papeles[m.id]?.[dir] ?? '';
    const conAlas = ms.some(m => /^ala/.test(papel(m)));
    const tubo = ms.some(m => (tipoDe(m) === 'tubo-rect' || tipoDe(m) === 'tubo-circ') && !macizo(m));
    const nucleo = conAlas || tubo || x.molde === 'tubo';
    const Jx = J(x);
    let alma: number | undefined, alas: number | undefined;
    // (un tubo circular no tiene alma y alas)
    if (nucleo && !ms.some(m => tipoDe(m) === 'tubo-circ')) {
      const f = fraccionAlma(ms, papel, dir);
      if (f !== null) { alma = f * Jx; alas = Jx - alma; }
    }
    return { nombre: x.nombre, J: Jx, alma, alas, nucleo, rel: SJ > 0 ? Jx / SJ : 0 };
  });
  filas.sort((a, b) => Number(b.nucleo) - Number(a.nucleo) || b.J - a.J || a.nombre.localeCompare(b.nombre, 'es', { numeric: true }));
  return { filas, SJ, chicas: { n: chicas.length, J: chicas.reduce((q, x) => q + J(x), 0) }, SJtodas };
}
