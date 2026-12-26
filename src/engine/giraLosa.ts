/**
 * La estructura que gira junto con la losa (torre retorcida; pedido del usuario, 26/12). De dos maneras: escalonada (en
 * cada piso la columna va a plomo y en cada losa salta al lugar que le toca) o en hélice (la columna va inclinada de una
 * losa a la siguiente, sin saltos). Acá se decide qué gira, se rehacen los tramos de cada muro con el perfil de la torre
 * y se dice lo que cuesta:
 *
 *  - el salto en cada losa, d: cuánto se corre la columna de un piso al otro; si es grande frente a la columna, la de
 *    arriba ya no pisa la de abajo;
 *  - el momento de cada salto, N · d, que toman la columna y la losa;
 *  - el empuje sobre lo que queda fijo (el núcleo): si ese momento lo toman las columnas, cada una queda con un corte
 *    N · d / h en el sentido del giro, y entre todas tuercen el núcleo con T = Σ N · (r × d) / h. Es el máximo: lo que
 *    tome la losa a flexión, se descuenta. Con columnas en hélice no hay salto ni momento, pero el empuje va entero: es
 *    la parte horizontal del peso que baja inclinado, H = N · d / h.
 *
 * Los pesos son los de servicio de la flexocompresión (Q cargado por el área de influencia de cada losa, más el peso
 * propio). Es una estimación para decidir. El método FEM sí resuelve las columnas en hélice (fem/columnasHelice.ts): con
 * su peso y el del 101-25, le suma ese torsor a lo que queda fijo.
 */
import { interseccion } from './poligonos';
import { tramosGiro } from './giroTorre';
import { esInclinado, muroGirado, puntoQueGira } from './giroMuro';
import type { GiraLosa } from './giroMuro';
import { PE_HORMIGON, Q_CARGADO } from './flexocompresion';
import { areaMuro, entraEnCalculo, huella, losasDeNivel, presenteEn, type Muro, type Proyecto } from './modelo';
import { perfilDeMuro, polilinea } from './perfil';
import { esColumna } from './renumerar';

export const GIRA_PERFIL = 'Diseño → Forma en altura';

/** por qué no puede girar nada con la losa en este proyecto (null: puede) */
export function motivoSinGiro(p: Proyecto): string | null {
  const pf = p.perfilTorre;
  if (pf?.aplica === 'medidas' && (pf.giro || pf.puntos.some(q => q.fx !== 1))) return `El perfil de la torre cambia solo las medidas de la planilla, no las losas: prendé «Las plantas dibujadas siguen al perfil» en ${GIRA_PERFIL}.`;
  if (!tramosGiro(p).tramos.length) return `Las losas de esta torre no giran ni cambian de tamaño: poné un giro en ${GIRA_PERFIL} (por ejemplo «Retorcida») y después elegí qué gira con ellas.`;
  return null;
}
/** rehace los tramos de los muros que giran (después del perfil de la torre, en cada cambio y al abrir) */
export function actualizarGiro(p: Proyecto): void {
  if (!p.muros.some(m => m.gira)) return;
  const { salto, helice } = marcasGiro(p);
  p.muros.forEach(m => { if (m.gira) m.gira = m.gira.incl && puedeInclinarse(m) ? helice : salto; else if (m.gira === null) delete m.gira; });
}
/** lo que se guarda en cada muro que gira: el centro y los tramos (los mismos objetos para todos) */
const marcasGiro = (p: Proyecto): { salto: GiraLosa; helice: GiraLosa } => { const { cx, cy, tramos, z0 } = tramosGiro(p); return { salto: { cx, cy, tramos }, helice: { cx, cy, tramos, incl: true, z0 } }; };
/** en hélice van las columnas: un tabique inclinado quedaría alabeado, y una puerta no entra */
export const puedeInclinarse = (m: Muro) => esColumna(m) && !m.aberturas?.length;
export const giraActivo = (m: Pick<Muro, 'gira'>) => !!m.gira?.tramos.length;

/** los muros pedidos con todos los de sus piezas (una pieza gira entera o no gira) */
export function piezasEnteras(p: Proyecto, ids: string[]): string[] {
  const set = new Set(ids);
  for (let n = -1; n !== set.size;) {
    n = set.size;
    const a = new Set<string>(), b = new Set<string>();
    p.muros.forEach(m => { if (set.has(m.id)) { if (m.piezaA) a.add(m.piezaA); if (m.piezaB) b.add(m.piezaB); } });
    p.muros.forEach(m => { if (a.has(m.piezaA) || b.has(m.piezaB)) set.add(m.id); });
  }
  return p.muros.filter(m => set.has(m.id)).map(m => m.id);
}
/** pone o saca el giro de los muros pedidos (y de los que forman pieza con ellos); devuelve cuáles cambiaron o por qué no */
export function ponerGiro(p: Proyecto, ids: string[], si: boolean,
  /** en hélice (inclinadas) o a saltos; sin nada, lo que ya gira queda como está y lo nuevo va a saltos */
  incl?: boolean): { ids: string[]; sumados: string[] } | { error: string } {
  const todos = piezasEnteras(p, ids), set = new Set(todos);
  if (!todos.length) return { error: 'No hay ningún muro elegido.' };
  if (si) {
    const mot = motivoSinGiro(p); if (mot) return { error: mot };
    const zF = Math.min(...p.niveles.map(n => n.cota)), zT = Math.max(...p.niveles.map(n => n.cota));
    const quedan = p.muros.some(m => !set.has(m.id) && !m.soloGravedad && entraEnCalculo(m, zF, zT));
    if (!quedan && !p.exo && p.muros.some(m => set.has(m.id) && entraEnCalculo(m, zF, zT))) return { error: 'No queda nada fijo que tome el viento: lo que gira lleva solo peso. Dejá fijo el núcleo (o los tabiques que van de la fundación a la azotea a plomo) y hacé girar el resto.' };
  }
  if (si && incl && !p.muros.some(m => set.has(m.id) && puedeInclinarse(m))) return { error: 'En hélice van las columnas (sin puertas): un tabique inclinado quedaría alabeado. Puede girar a saltos.' };
  const { salto, helice } = marcasGiro(p), quiere = (m: Muro) => (si ? (incl ?? !!m.gira?.incl) && puedeInclinarse(m) ? helice : salto : null);
  const cambian = p.muros.filter(m => set.has(m.id) && (!!m.gira !== si || !!m.gira?.incl !== !!quiere(m)?.incl));
  cambian.forEach(m => { const q = quiere(m); if (q) m.gira = q; else delete m.gira; });
  return { ids: cambian.map(m => m.id), sumados: todos.filter(id => !ids.includes(id)) };
}

/** el salto de un muro en una losa */
export interface Salto {
  z: number;
  /** cuánto se corre (m) y el salto en x e y */
  d: number; dx: number; dy: number;
  /** de lo que pisa la de arriba, cuánto apoya en la de abajo (0 a 1) */
  apoyo: number;
  /** el peso que baja por la de arriba (t) y el momento del salto (t·m) */
  N: number; M: number;
  /** el empuje horizontal N · d / h (t) y cuánto se aparta de la vertical (grados), si va inclinada */
  H: number; inc: number;
  /** lo que tuerce lo fijo (t·m, antihorario positivo), si el momento lo toma la columna */
  T: number;
}
const contorno = (m: Muro) => { const q = polilinea(perfilDeMuro(m).v, 10); return [q.map(a => [a.x, a.y] as [number, number])]; };
const area = (g: [number, number][][][] | null | undefined) => (g ?? []).reduce((s, pg) => s + pg.reduce((t, an, k) => t + (k ? -1 : 1) * Math.abs(an.reduce((u, a, i) => { const b = an[(i + 1) % an.length]; return u + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2, 0), 0);
/** cuánto de la sección de arriba pisa la de abajo (0 a 1); un tubo cuenta como lleno */
export function apoyoEntre(abajo: Muro, arriba: Muro): number {
  const A = contorno(abajo), B = contorno(arriba), t = area([B]);
  return t > 0 ? Math.max(0, Math.min(1, area(interseccion([A], [B]) as [number, number][][][]) / t)) : 1;
}
/**
 * los saltos del muro, de abajo hacia arriba; en una columna inclinada no hay saltos: es lo que se corre entre una losa y
 * la siguiente (z: la de arriba), con el peso que baja por ese tramo
 */
export function saltosDe(p: Proyecto, m: Muro, conApoyo = true): Salto[] {
  if (!giraActivo(m)) return [];
  const zF = Math.min(...p.niveles.map(n => n.cota)), zT = Math.max(...p.niveles.map(n => n.cota)), top = Math.min(m.zHasta ?? zT, zT), A = areaMuro(m), incl = esInclinado(m);
  const niv = [...p.niveles].sort((a, b) => a.cota - b.cota), out: Salto[] = [];
  niv.forEach((n, i) => {
    const z = n.cota, ab = niv[i - 1];
    if (!ab || z >= top + (incl ? 1e-6 : -1e-6) || (m.zDesde ?? zF) > ab.cota + 1e-6) return;
    const a = puntoQueGira(m, ab.cota)(m), b = puntoQueGira(m, z)(m), dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
    if (d < 1e-4 && (m.gira!.tramos.find(t => Math.abs(t[0] - z) < 1e-6)?.[1] ?? 0) === 0) return;
    const losas = niv.reduce((s, x) => s + (x.cota > z + (incl ? -1e-6 : 1e-6) && x.cota <= top + 1e-6 && (presenteEn(m, x.cota, zF, zT) || Math.abs(x.cota - top) < 1e-6) ? losasDeNivel(x) : 0), 0);
    const h = z - ab.cota, N = Q_CARGADO * m.areaInf * losas + A * PE_HORMIGON * (top - z + (incl ? h / 2 : 0));
    const mx = (a.x + b.x) / 2 - m.gira!.cx, my = (a.y + b.y) / 2 - m.gira!.cy;
    out.push({ z, d, dx, dy, apoyo: conApoyo && !incl ? apoyoEntre(muroGirado(m, ab.cota), muroGirado(m, z)) : 1, N, M: N * d, H: h > 0 ? (N * d) / h : 0, inc: h > 0 ? (Math.atan2(d, h) * 180) / Math.PI : 0, T: h > 0 ? (N * (mx * dy - my * dx)) / h : 0 });
  });
  return out;
}

export interface ResumenGiro {
  /** los muros que giran, por id */
  ids: string[];
  /** grados por piso (el mayor) y en total */
  porPiso: number; total: number;
  /** cada muro: su mayor salto, lo que apoya ahí y el momento más grande */
  muros: { id: string; d: number; lado: number; apoyo: number; M: number; z: number; incl: boolean; H: number; inc: number }[];
  /** el mayor empuje de torsión sobre lo que queda fijo, y dónde */
  T: number; zT: number;
}
const memo = new Map<string, ResumenGiro>();
export function resumenGiro(p: Proyecto): ResumenGiro | null {
  const ms = p.muros.filter(giraActivo); if (!ms.length) return null;
  const clave = JSON.stringify([ms, p.niveles.map(n => [n.cota, losasDeNivel(n)])]), ya = memo.get(clave); if (ya) return ya;
  const porZ = new Map<number, number>(), tr = ms[0].gira!.tramos;
  const muros = ms.map(m => {
    const ss = saltosDe(p, m, false); ss.forEach(s => porZ.set(s.z, (porZ.get(s.z) ?? 0) + s.T));
    const peor = ss.reduce<Salto | null>((a, s) => (!a || s.d > a.d + 1e-6 ? s : a), null), k = huella(m);
    const lado = Math.min(k.ax, k.ay);
    const incl = esInclinado(m), H = Math.max(0, ...ss.map(s => s.H)), inc = Math.max(0, ...ss.map(s => s.inc));
    if (!peor) return { id: m.id, d: 0, lado, apoyo: 1, M: 0, z: 0, incl, H, inc };
    const abajo = Math.max(...p.niveles.map(n => n.cota).filter(z => z < peor.z - 1e-6));
    return { id: m.id, d: peor.d, lado, apoyo: incl ? 1 : apoyoEntre(muroGirado(m, abajo), muroGirado(m, peor.z)), M: Math.max(...ss.map(s => s.M)), z: peor.z, incl, H, inc };
  });
  let T = 0, zT = 0; porZ.forEach((t, z) => { if (Math.abs(t) > Math.abs(T)) { T = t; zT = z; } });
  const out: ResumenGiro = { ids: ms.map(m => m.id), porPiso: tr.reduce((a, t, i) => Math.max(a, Math.abs(t[1] - (i ? tr[i - 1][1] : 0))), 0), total: tr[tr.length - 1][1], muros, T, zT };
  if (memo.size > 30) memo.clear();
  memo.set(clave, out); return out;
}
