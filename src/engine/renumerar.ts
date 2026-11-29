/**
 * «Renumerar»: vuelve a nombrar las piezas y los muros después de agregar o borrar elementos, para que los nombres
 * sigan el orden de la hoja J de la planilla (J decreciente):
 *  - piezas del viento A por J decreciente, con dos series: T (tabiques, núcleos, perfiles) y C (columnas: las piezas
 *    cuyos muros son todos columnas). Con el mismo J, en orden de lectura de la planta (de arriba abajo y de izquierda a
 *    derecha);
 *  - en el viento B, la pieza con los mismos muros que una del viento A se llama como ella más «B» (T1 → T1B); las que
 *    solo existen en el viento B siguen la serie de su tipo por su J del viento B (T7B, T8B…);
 *  - muros: los de cada pieza del viento A, pieza por pieza, en sentido horario desde arriba (M1, M2… y C1, C2… los de
 *    las columnas); después, los que no son de ninguna pieza del viento A, en orden de lectura.
 * Se actualizan todas las referencias: piezas A y B de cada muro, «pegado a», dinteles, cotas pegadas a muros, juntas,
 * clases de pieza, el par de la rototraslación y los nombres de los grupos que nombran una pieza.
 */
import type { Muro, Proyecto } from './modelo';
import { tipoDe } from './modelo';
import { Jreal } from './mapping';
import { claveJunta } from './juntas';

/** un muro es columna si es de pórtico, un tubo circular macizo o un tabique corto (largo ≤ 4 espesores) */
export function esColumna(m: Muro): boolean {
  const t = tipoDe(m);
  return !!m.portico || (t === 'tubo-circ' && m.espesor >= m.largo / 2 - 1e-9) || (t === 'tabique' && m.largo <= 4 * m.espesor + 1e-9);
}

export interface PlanRenumerar {
  /** nombre viejo → nuevo, de cada viento (solo los que cambian) */
  piezasA: [string, string][]; piezasB: [string, string][];
  /** id viejo → nuevo de los muros (solo los que cambian) */
  muros: [string, string][];
}

const porNumero = (a: string, b: string) => a.localeCompare(b, 'es', { numeric: true });
const centro = (ms: Muro[]) => ({ x: ms.reduce((s, m) => s + m.x, 0) / ms.length, y: ms.reduce((s, m) => s + m.y, 0) / ms.length });
/** orden de lectura: de arriba abajo y, en la misma altura (±5 cm), de izquierda a derecha */
const lectura = (a: { x: number; y: number }, b: { x: number; y: number }) => (Math.abs(a.y - b.y) > 0.05 ? b.y - a.y : a.x - b.x);

export function planRenumerar(p: Proyecto): PlanRenumerar {
  const piezas = (k: 'piezaA' | 'piezaB') => {
    const g = new Map<string, Muro[]>();
    p.muros.forEach(m => { const n = m[k]; if (n) { const l = g.get(n); if (l) l.push(m); else g.set(n, [m]); } });
    return g;
  };
  const gA = piezas('piezaA'), gB = piezas('piezaB');
  const serie = (ms: Muro[]) => (ms.every(esColumna) ? 'C' : 'T');
  const ordenar = (g: Map<string, Muro[]>, dir: 'A' | 'B') => [...g].map(([n, ms]) => ({ n, ms, J: Jreal(ms, dir), c: centro(ms) }))
    .sort((a, b) => (Math.abs(a.J - b.J) > 1e-9 * Math.max(a.J, b.J, 1e-12) ? b.J - a.J : lectura(a.c, b.c) || porNumero(a.n, b.n)));
  // viento A
  const nA = new Map<string, string>(), cuenta = { T: 0, C: 0 };
  const listaA = ordenar(gA, 'A');
  listaA.forEach(x => { const s = serie(x.ms); nA.set(x.n, `${s}${++cuenta[s]}`); });
  // viento B: la misma pieza que en A, con «B»; las propias, siguiendo la serie
  const firma = (ms: Muro[]) => ms.map(m => m.id).sort().join('|');
  const deFirmaA = new Map(listaA.map(x => [firma(x.ms), nA.get(x.n)!]));
  const nB = new Map<string, string>();
  ordenar(gB, 'B').forEach(x => {
    const igual = deFirmaA.get(firma(x.ms));
    if (igual) nB.set(x.n, `${igual}B`);
    else { const s = serie(x.ms); nB.set(x.n, `${s}${++cuenta[s]}B`); }
  });
  // muros: pieza por pieza del viento A (en sentido horario desde arriba), después los demás en orden de lectura
  const nM = new Map<string, string>(), cuentaM = { M: 0, C: 0 };
  const nombrar = (m: Muro, s: 'M' | 'C') => { if (!nM.has(m.id)) nM.set(m.id, `${s}${++cuentaM[s]}`); };
  const angulo = (m: Muro, c: { x: number; y: number }) => { let a = Math.atan2(m.x - c.x, m.y - c.y); if (a < -1e-9) a += 2 * Math.PI; return a; };
  listaA.forEach(x => {
    const s = serie(x.ms) === 'C' ? 'C' : 'M';
    [...x.ms].sort((a, b) => angulo(a, x.c) - angulo(b, x.c) || lectura(a, b)).forEach(m => nombrar(m, s));
  });
  p.muros.filter(m => !nM.has(m.id)).sort(lectura).forEach(m => nombrar(m, esColumna(m) ? 'C' : 'M'));
  const cambian = (mp: Map<string, string>) => [...mp].filter(([a, b]) => a !== b);
  return { piezasA: cambian(nA), piezasB: cambian(nB), muros: cambian(nM) };
}

/** aplica el plan al proyecto (cambia el proyecto que recibe) */
export function aplicarRenumerar(p: Proyecto, plan: PlanRenumerar): void {
  const mA = new Map(plan.piezasA), mB = new Map(plan.piezasB), mM = new Map(plan.muros);
  const pieza = (n: string) => mA.get(n) ?? mB.get(n) ?? n;
  const muro = (id: string) => mM.get(id) ?? id;
  // juntas: la clave es «a|b» ordenada; «pasaA» es el primero de la clave, así que si el orden se da vuelta, se cambia
  if (p.juntas) {
    const nuevas: NonNullable<Proyecto['juntas']> = {};
    for (const [k, v] of Object.entries(p.juntas)) {
      const [a, b] = k.split('|'), na = muro(a), nb = muro(b), nk = claveJunta(na, nb);
      const seDaVuelta = nk.split('|')[0] !== na;
      nuevas[nk] = seDaVuelta && v !== 'inglete' ? (v === 'pasaA' ? 'pasaB' : 'pasaA') : v;
    }
    p.juntas = nuevas;
  }
  p.muros.forEach(m => {
    m.id = muro(m.id);
    if (m.piezaA) m.piezaA = mA.get(m.piezaA) ?? m.piezaA;
    if (m.piezaB) m.piezaB = mB.get(m.piezaB) ?? m.piezaB;
    if (m.pegadoA) m.pegadoA = muro(m.pegadoA);
    if (m.pegadoB) m.pegadoB = muro(m.pegadoB);
    if (m.vano?.con) m.vano = { ...m.vano, con: muro(m.vano.con) };
    if (m.grupo) m.grupo = pieza(m.grupo);
  });
  p.cotas?.forEach(c => [c.a, c.b].forEach(q => { if (q.ref) q.ref = { ...q.ref, id: muro(q.ref.id) }; }));
  if (p.clasesPieza) p.clasesPieza = Object.fromEntries(Object.entries(p.clasesPieza).map(([k, v]) => [pieza(k), v]));
  if (p.parPerp) {
    // la clave es el viento de la hoja; los nombres son piezas del otro viento
    const par = (x: [string, string] | null | undefined, m: Map<string, string>) => (x ? (x.map(n => m.get(n) ?? n) as [string, string]) : x);
    p.parPerp = { ...(p.parPerp.A !== undefined ? { A: par(p.parPerp.A, mB) } : {}), ...(p.parPerp.B !== undefined ? { B: par(p.parPerp.B, mA) } : {}) };
  }
  // grupos que nombran una pieza: «Pieza T6», «Columna T7 (2)»… El de un solo muro toma el nombre de la pieza de su muro
  const viejos = [...mA.keys(), ...mB.keys()].sort((a, b) => b.length - a.length);
  const re = viejos.length ? new RegExp(`(^|[^\\w])(${viejos.map(v => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?=$|[^\\w])`, 'g') : null;
  p.grupos?.forEach(g => {
    const propios = p.muros.filter(m => m.gd === g.id);
    const m1 = propios.length === 1 ? propios[0] : null;
    const pal = /^(Columna|Pieza|Muro|Tabique)\b/.exec(g.nombre)?.[1];
    if (m1 && pal && m1.piezaA) g.nombre = `${pal} ${m1.piezaA}`;
    else if (re) g.nombre = g.nombre.replace(re, (_t, a: string, n: string) => `${a}${pieza(n)}`);
  });
}

/** la lista para mostrar antes de aplicar */
export function textoPlan(plan: PlanRenumerar): string {
  const l = (t: string, xs: [string, string][]) => (xs.length ? `${t}:\n${[...xs].sort((a, b) => porNumero(a[1], b[1])).map(([a, b]) => `  ${a} → ${b}`).join('\n')}` : '');
  return [l('Piezas del viento A', plan.piezasA), l('Piezas del viento B', plan.piezasB), l('Muros', plan.muros)].filter(Boolean).join('\n\n');
}
