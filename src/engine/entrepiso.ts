/**
 * Entrepiso: vigas, ábacos y capiteles (estructura secundaria, etapas 2 y 3; docs/estructura_secundaria.md).
 *
 * Todo se refiere al NPT de cada nivel, con la losa de NPT − e a NPT (e: el espesor del tramo de losa, losasTipo.ts):
 *  - viga descolgada: de NPT − alto a NPT (debajo de la losa);
 *  - viga invertida: de NPT − e a NPT − e + alto (sobresale arriba; en el borde puede hacer de antepecho);
 *  - viga plana: dentro de la losa (alto = e), más ancha que alta;
 *  - ábaco: un engrosamiento bajo la losa, centrado en la columna, de NPT − e − espesor a NPT − e; con la forma de la
 *    columna (circular, rectangular o poligonal con el mismo giro) o rectangular;
 *  - capitel: un tronco con la forma de la columna (cono, pirámide de 4 lados o de n lados) desde la sección de la
 *    columna hasta esa sección agrandada en su vuelo, debajo del ábaco (o de la losa si no hay ábaco).
 *
 * Cada elemento existe en los niveles con losa entre su «desde» y su «hasta» (vacío = todos), como los muros: una viga
 * que se repite en 30 pisos es un solo objeto. Los ábacos y capiteles van en los niveles donde su columna llega a la
 * losa desde abajo.
 *
 * Peso: hormigón a 2,4 t/m³ de lo que no está ya en la losa (la parte de la viga fuera del espesor de la losa, el
 * ábaco y el capitel). Se suma a la carga permanente del nivel (losasTipo.cargaPermanenteEn), repartido en su área.
 */
import { losasDeNivel, muroEn, rectangulos, type Muro, type Nivel, type Proyecto } from './modelo';
import { puntoQueGira } from './giroMuro';
import { pasoEntreLosas } from './giroTorre';
import { plantaDeNivel, puntosSilueta } from './silueta';
import { esColumna, formaColumna, type FormaColumna } from './renumerar';

export type TipoViga = 'descolgada' | 'invertida' | 'plana';
/** qué es la línea dibujada: el eje de la viga, o una de sus caras (la viga queda a la izquierda o a la derecha yendo de a a b) */
export type JustifViga = 'eje' | 'izq' | 'der';
export const NOMBRE_JUSTIF: Record<JustifViga, string> = { eje: 'Eje', izq: 'A la izquierda', der: 'A la derecha' };
export interface Punto { x: number; y: number }
export interface Viga {
  id: string;
  /** las dos puntas del eje de la viga (m, en planta) */
  a: Punto; b: Punto;
  tipo: TipoViga;
  /** ancho (b) y alto total (h) de la sección (m); en la viga plana el alto es el de la losa */
  ancho: number; alto: number;
  /**
   * viga curva: la flecha del arco (m), la distancia del medio de la cuerda a–b al medio del arco; positiva hacia la
   * izquierda yendo de a a b. Vacío o 0: recta. Como mucho media cuerda (medio círculo).
   */
  flecha?: number | null;
  /** justificación: la línea dibujada es el eje (vacío) o una cara, con la viga a la izquierda o a la derecha */
  justif?: JustifViga | null;
  zDesde?: number | null; zHasta?: number | null;
}
export interface Abaco {
  id: string;
  /** el id del muro-columna donde va */
  columna: string;
  /** con la forma de la columna (agrandada) o rectangular */
  forma: 'columna' | 'rectangular';
  /** medidas en planta (m): rectangular, a en x y b en y; con la forma de la columna, a es el ancho total (diámetro o lado mayor) */
  a: number; b: number;
  /** espesor bajo la losa (m) */
  espesor: number;
  zDesde?: number | null; zHasta?: number | null;
}
export interface Capitel {
  id: string;
  columna: string;
  /** alto del tronco (m) y cuánto se agranda la sección en cada lado arriba (m) */
  alto: number; vuelo: number;
  zDesde?: number | null; zHasta?: number | null;
}
export interface Entrepiso {
  vigas?: Viga[];
  abacos?: Abaco[];
  capiteles?: Capitel[];
  /** vigas de acople en el cálculo lateral (método CIRSOC): una viga que une dos tabiques en línea de la misma pieza es un dintel */
  acoplarVigas?: boolean | null;
}

export const PESO_HORMIGON_ENTREPISO = 2.4;
export const NOMBRE_TIPO_VIGA: Record<TipoViga, string> = { descolgada: 'Descolgada', invertida: 'Invertida', plana: 'Plana' };
export const VIGA_POR_DEFECTO: Record<TipoViga, { ancho: number; alto: number }> = {
  descolgada: { ancho: 0.2, alto: 0.6 }, invertida: { ancho: 0.2, alto: 0.9 }, plana: { ancho: 0.6, alto: 0.2 },
};
export const ABACO_POR_DEFECTO = { espesor: 0.15, vuelo: 0.9 };   // ábaco: espesor y cuánto sale de la cara de la columna (m)
export const CAPITEL_POR_DEFECTO = { alto: 0.5, vuelo: 0.3 };

export const vigasDe = (p: Proyecto) => p.entrepiso?.vigas ?? [];
export const abacosDe = (p: Proyecto) => p.entrepiso?.abacos ?? [];
export const capitelesDe = (p: Proyecto) => p.entrepiso?.capiteles ?? [];
export const hayEntrepiso = (p: Proyecto) => !!(vigasDe(p).length || abacosDe(p).length || capitelesDe(p).length);

/** ¿el elemento está en la cota z? (entre su «desde» y su «hasta», incluidos) */
export const enCota = (e: { zDesde?: number | null; zHasta?: number | null }, z: number) =>
  z >= (e.zDesde ?? -Infinity) - 1e-6 && z <= (e.zHasta ?? Infinity) + 1e-6;
/** ¿la columna llega desde abajo a la losa de cota z? (arranca debajo y termina en z o más arriba) */
export const columnaLlegaA = (m: Muro, z: number) => (m.zDesde ?? -Infinity) < z - 1e-6 && (m.zHasta ?? Infinity) >= z - 1e-6;

/**
 * un contorno centrado en la columna, llevado a donde está la columna que llega a la losa de cota z (si gira con la losa,
 * la de abajo: el ábaco y el capitel van en su cabeza)
 */
export const enLaColumna = (m: Muro, z: number, pts: Punto[]): Punto[] => (m.gira?.tramos.length ? pts.map(puntoQueGira(m, z - 0.01)) : pts);
/** qué puntas de una viga dibujada en la losa de cota z acompañan a la losa: las que están en su borde o en un muro que gira */
function siguenALaLosa(p: Proyecto, z: number): (q: Punto) => boolean {
  const i = p.niveles.findIndex(n => Math.abs(n.cota - z) < 1e-6), pol = puntosSilueta(plantaDeNivel(p, i).silueta, 3);
  const toca = (m: Muro, q: Punto) => rectangulos(muroEn(m, z)).some(r => Math.abs(q.x - r.x) <= r.ax / 2 + 0.1 && Math.abs(q.y - r.y) <= r.ay / 2 + 0.1);
  const borde = (q: Punto) => pol.some((a, j) => { const b = pol[(j + 1) % pol.length], dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(q.x - a.x - t * dx, q.y - a.y - t * dy) < 0.35; });
  return q => { const m = p.muros.find(x => toca(x, q)); return m ? !!m.gira?.tramos.length : borde(q); };
}
/** el primer nivel de la viga (de planta baja para arriba): ahí vale el lugar donde está dibujada */
const cotaViga = (p: Proyecto, v: Pick<Viga, 'zDesde' | 'zHasta'>) => Math.min(...p.niveles.map(n => n.cota).filter(c => c >= -1e-6 && enCota(v, c)));
function llevarViga<V extends Pick<Viga, 'a' | 'b' | 'flecha'>>(v: V, sigue: (q: Punto) => boolean, paso: (q: Punto) => Punto): V {
  const a = sigue(v.a) ? paso(v.a) : v.a, b = sigue(v.b) ? paso(v.b) : v.b;
  if (a === v.a && b === v.b) return v;
  const c0 = Math.hypot(v.b.x - v.a.x, v.b.y - v.a.y) || 1;
  return { ...v, a, b, ...(v.flecha ? { flecha: (v.flecha * Math.hypot(b.x - a.x, b.y - a.y)) / c0 } : {}) };
}
/**
 * las vigas del nivel de cota z, en su lugar. En una torre que gira (o se afina), la punta que está en el borde de la losa
 * o en una columna que gira con ella acompaña a la losa; la que está en algo fijo (el núcleo) queda donde se dibujó. El
 * lugar dibujado es el del primer nivel de la viga.
 */
export function vigasEn(p: Proyecto, z: number): Viga[] {
  const vs = vigasDe(p).filter(v => enCota(v, z));
  if (!vs.length || !p.perfilTorre) return vs;
  const caja = new Map<number, { paso: ((q: Punto) => Punto) | null; sigue: (q: Punto) => boolean }>();
  return vs.map(v => {
    const zr = cotaViga(p, v); if (!isFinite(zr) || z <= zr + 1e-6) return v;
    let k = caja.get(zr); if (!k) { const paso = pasoEntreLosas(p, zr, z); k = { paso, sigue: paso ? siguenALaLosa(p, zr) : () => false }; caja.set(zr, k); }
    return k.paso ? llevarViga(v, k.sigue, k.paso) : v;
  });
}
/** al revés: una viga dibujada o movida mirando la losa de cota z, llevada a su primer nivel (donde se guarda) */
export function vigaDesdeNivel<V extends Pick<Viga, 'a' | 'b' | 'flecha' | 'zDesde' | 'zHasta'>>(p: Proyecto, v: V, z: number): V {
  const zr = cotaViga(p, v); if (!p.perfilTorre || !isFinite(zr) || Math.abs(z - zr) < 1e-6) return v;
  const paso = pasoEntreLosas(p, z, zr); return paso ? llevarViga(v, siguenALaLosa(p, z), paso) : v;
}

/** los niveles con losa donde está el elemento */
export const nivelesDe = (p: Proyecto, e: { zDesde?: number | null; zHasta?: number | null }): Nivel[] =>
  p.niveles.filter(n => losasDeNivel(n) > 0 && enCota(e, n.cota));

// ------------------------------------------------------------------ geometría
/** cotas de abajo y de arriba de la viga en el nivel de NPT z, con losa de espesor e */
export function cotasViga(v: Viga, z: number, e: number): [number, number] {
  if (v.tipo === 'plana') return [z - e, z];
  if (v.tipo === 'invertida') return [z - e, z - e + Math.max(v.alto, e)];
  return [z - Math.max(v.alto, e), z];
}
/** la flecha de la viga, acotada a media cuerda (medio círculo); 0 si es recta */
export function flechaViga(v: Viga): number {
  const c = Math.hypot(v.b.x - v.a.x, v.b.y - v.a.y), s = v.flecha ?? 0;
  if (!isFinite(s) || Math.abs(s) < 1e-4 || c < 1e-9) return 0;
  return Math.max(-c / 2, Math.min(c / 2, s));
}
/** el arco de una viga curva: centro, radio, ángulo inicial y el ángulo que barre (con signo) */
function arcoViga(v: Viga): { cx: number; cy: number; r: number; a0: number; barre: number } | null {
  const s = flechaViga(v);
  if (!s) return null;
  const dx = v.b.x - v.a.x, dy = v.b.y - v.a.y, c = Math.hypot(dx, dy), h = c / 2;
  // el centro está sobre la normal a la cuerda por su medio: a (r − |s|) del medio, del lado contrario a la flecha
  const r = (h * h + s * s) / (2 * Math.abs(s)), nx = -dy / c, ny = dx / c, k = s - Math.sign(s) * r;
  const cx = v.a.x + dx / 2 + nx * k, cy = v.a.y + dy / 2 + ny * k;
  const a0 = Math.atan2(v.a.y - cy, v.a.x - cx);
  let a1 = Math.atan2(v.b.y - cy, v.b.x - cx);
  // la flecha a la izquierda (s > 0) es un giro horario visto desde arriba (y hacia arriba)
  if (s > 0) { while (a1 > a0) a1 -= 2 * Math.PI; } else { while (a1 < a0) a1 += 2 * Math.PI; }
  return { cx, cy, r, a0, barre: a1 - a0 };
}
/** el eje de la viga en planta: las dos puntas, o el arco cada «grados» grados si es curva */
export function ejeViga(v: Viga, grados = 3): Punto[] {
  const ar = arcoViga(v);
  if (!ar) return [{ ...v.a }, { ...v.b }];
  const n = Math.max(2, Math.ceil(Math.abs(ar.barre) / ((grados * Math.PI) / 180)));
  return Array.from({ length: n + 1 }, (_, i) => i === 0 ? { ...v.a } : i === n ? { ...v.b }
    : { x: ar.cx + ar.r * Math.cos(ar.a0 + (ar.barre * i) / n), y: ar.cy + ar.r * Math.sin(ar.a0 + (ar.barre * i) / n) });
}
/** el medio del eje (para el nombre y el tirador de la flecha) */
export function medioViga(v: Viga): Punto {
  const dx = v.b.x - v.a.x, dy = v.b.y - v.a.y, c = Math.hypot(dx, dy) || 1, s = flechaViga(v);
  return { x: v.a.x + dx / 2 - (dy / c) * s, y: v.a.y + dy / 2 + (dx / c) * s };
}
/** el largo del eje: la cuerda si es recta, el arco si es curva */
export function largoViga(v: Viga): number {
  const ar = arcoViga(v);
  return ar ? ar.r * Math.abs(ar.barre) : Math.hypot(v.b.x - v.a.x, v.b.y - v.a.y);
}
/**
 * el contorno de la viga en planta: el borde izquierdo de a a b y el derecho de b a a, a medio ancho del eje.
 * Recta, son las cuatro esquinas; curva, 2·k puntos (k los del eje), una tira que se triangula de a pares.
 */
export function contornoViga(v: Viga): Punto[] {
  // cuánto sale la viga hacia cada lado de la línea dibujada, según su justificación
  const wi = v.justif === 'izq' ? v.ancho : v.justif === 'der' ? 0 : v.ancho / 2, wd = v.ancho - wi;
  const e = ejeViga(v), izq: Punto[] = [], der: Punto[] = [], ar = arcoViga(v);
  // la normal izquierda: en la recta, girando la cuerda; en el arco, radial (hacia afuera si gira en sentido horario)
  const dx = v.b.x - v.a.x, dy = v.b.y - v.a.y, c = Math.hypot(dx, dy) || 1, sg = Math.sign(flechaViga(v));
  e.forEach(q => {
    const nx = ar ? ((q.x - ar.cx) / ar.r) * sg : -dy / c, ny = ar ? ((q.y - ar.cy) / ar.r) * sg : dx / c;
    izq.push({ x: q.x + nx * wi, y: q.y + ny * wi }); der.push({ x: q.x - nx * wd, y: q.y - ny * wd });
  });
  return [...izq, ...der.reverse()];
}
/**
 * vigas de borde (zuncho perimetral) de una losa: una por lado del contorno, recta o en arco (los arcos de la
 * silueta llevan su flecha), con la cara de afuera al ras del borde. Los tramos de Bézier van rectos (de punta a punta).
 */
export function vigasDeBorde(silueta: { x: number; y: number; b?: number }[], ancho: number, alto: number, tipo: TipoViga): Omit<Viga, 'id'>[] {
  const n = silueta.length;
  if (n < 3) return [];
  // sentido del contorno: antihorario (área > 0) deja el interior a la izquierda de cada lado
  const area = silueta.reduce((s, p, i) => { const q = silueta[(i + 1) % n]; return s + p.x * q.y - q.x * p.y; }, 0) / 2;
  const adentro: JustifViga = area >= 0 ? 'izq' : 'der';
  return silueta.map((p, i) => {
    const q = silueta[(i + 1) % n], c = Math.hypot(q.x - p.x, q.y - p.y);
    // bulge = tan(θ/4) con giro antihorario positivo: la flecha mide c/2·bulge y va hacia la derecha de p→q
    const flecha = p.b ? +(-(c / 2) * p.b).toFixed(4) : null;
    return { a: { x: +p.x.toFixed(4), y: +p.y.toFixed(4) }, b: { x: +q.x.toFixed(4), y: +q.y.toFixed(4) }, tipo, ancho, alto, flecha, justif: adentro };
  }).filter(v => Math.hypot(v.b.x - v.a.x, v.b.y - v.a.y) > 0.05);
}

/** la distancia de un punto al eje de la viga (para elegirla tocándola) */
export function distanciaViga(q: Punto, v: Viga): number {
  const e = ejeViga(v);
  let d = Infinity;
  for (let i = 0; i + 1 < e.length; i++) {
    const a = e[i], b = e[i + 1], dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / L2));
    d = Math.min(d, Math.hypot(q.x - a.x - t * dx, q.y - a.y - t * dy));
  }
  return d;
}

/** una forma de columna agrandada «d» de cada lado (el vuelo): la misma forma, con el mismo giro */
export function agrandar(f: FormaColumna, d: number): FormaColumna {
  if (f.forma === 'circular') return { forma: 'circular', D: f.D + 2 * d };
  if (f.forma === 'rectangular') return { forma: 'rectangular', ax: f.ax + 2 * d, ay: f.ay + 2 * d };
  // polígono regular: la apotema crece d (los lados quedan paralelos); el diámetro (por los vértices) crece d / cos(π/n)
  return { ...f, D: f.D + (2 * d) / Math.cos(Math.PI / f.n) };
}
/** el contorno de una forma de columna centrado en (cx, cy) (el círculo como polígono de «lados» lados) */
export function contornoForma(f: FormaColumna, cx: number, cy: number, lados = 32): Punto[] {
  if (f.forma === 'rectangular') return [{ x: cx - f.ax / 2, y: cy - f.ay / 2 }, { x: cx + f.ax / 2, y: cy - f.ay / 2 }, { x: cx + f.ax / 2, y: cy + f.ay / 2 }, { x: cx - f.ax / 2, y: cy + f.ay / 2 }];
  const n = f.forma === 'circular' ? lados : f.n, R = f.D / 2;
  // poligonal: con un lado abajo, paralelo a x, girado «giro» grados (como poligonoRegularDe)
  const a0 = f.forma === 'circular' ? 0 : ((-90 + 180 / n + f.giro) * Math.PI) / 180;
  return Array.from({ length: n }, (_, i) => { const a = a0 + (2 * Math.PI * i) / n; return { x: cx + R * Math.cos(a), y: cy + R * Math.sin(a) }; });
}
/** área de una forma de columna (m²) */
export function areaForma(f: FormaColumna): number {
  if (f.forma === 'circular') return (Math.PI * f.D * f.D) / 4;
  if (f.forma === 'rectangular') return f.ax * f.ay;
  const R = f.D / 2;
  return (f.n * R * R * Math.sin((2 * Math.PI) / f.n)) / 2;
}
/** el centro de la columna (los perfiles guardan sus vértices respecto del baricentro, que es x, y) */
export const centroColumna = (m: Muro): Punto => ({ x: m.x, y: m.y });
/** la forma del ábaco en planta */
export function formaAbaco(ab: Abaco, col: FormaColumna | null): FormaColumna {
  if (ab.forma === 'rectangular' || !col) return { forma: 'rectangular', ax: ab.a, ay: ab.b };
  if (col.forma === 'circular') return { forma: 'circular', D: ab.a };
  if (col.forma === 'poligonal') return { ...col, D: ab.a };
  // rectangular con la proporción de la columna, de lado mayor a
  const k = ab.a / Math.max(col.ax, col.ay);
  return { forma: 'rectangular', ax: col.ax * k, ay: col.ay * k };
}
/** el ábaco que lleva la columna (si hay varios, el primero) en la cota z */
export const abacoDe = (p: Proyecto, columna: string, z: number) => abacosDe(p).find(a => a.columna === columna && enCota(a, z)) ?? null;

/** cotas de abajo y de arriba del ábaco y del capitel en el nivel de NPT z, con losa de espesor e */
export function cotasAbaco(ab: Abaco, z: number, e: number): [number, number] { return [z - e - ab.espesor, z - e]; }
export function cotasCapitel(k: Capitel, z: number, e: number, abaco: Abaco | null): [number, number] {
  const arriba = z - e - (abaco ? abaco.espesor : 0);
  return [arriba - k.alto, arriba];
}

// ------------------------------------------------------------------ peso
const columnaPorId = (p: Proyecto) => new Map(p.muros.filter(esColumna).map(m => [m.id, m]));
/**
 * peso del entrepiso del nivel (t): vigas (la parte fuera del espesor de la losa), ábacos y capiteles.
 * «e» es el espesor de la losa del nivel.
 */
export function pesoEntrepisoNivel(p: Proyecto, n: Nivel, e: number): { vigas: number; abacos: number; capiteles: number; total: number } {
  const z = n.cota, g = PESO_HORMIGON_ENTREPISO, cols = columnaPorId(p);
  let vigas = 0, abacos = 0, capiteles = 0;
  vigasEn(p, z).forEach(v => { if (v.tipo !== 'plana') vigas += g * v.ancho * Math.max(0, v.alto - e) * largoViga(v); });
  abacosDe(p).forEach(ab => {
    const m = cols.get(ab.columna);
    if (!m || !enCota(ab, z) || !columnaLlegaA(m, z)) return;
    const fc = formaColumna(m);
    abacos += g * Math.max(0, areaForma(formaAbaco(ab, fc)) - (fc ? areaForma(fc) : 0)) * ab.espesor;
  });
  capiteles += capitelesDe(p).reduce((s, k) => {
    const m = cols.get(k.columna), fc = m ? formaColumna(m) : null;
    if (!m || !fc || !enCota(k, z) || !columnaLlegaA(m, z)) return s;
    // tronco de bases semejantes: h/3·(A1 + A2 + √(A1·A2)), menos la columna que ya se cuenta
    const A1 = areaForma(fc), A2 = areaForma(agrandar(fc, k.vuelo));
    return s + g * ((k.alto / 3) * (A1 + A2 + Math.sqrt(A1 * A2)) - A1 * k.alto);
  }, 0);
  // si el nivel junta varios pisos, pesa como esos pisos
  const f = Math.max(1, losasDeNivel(n));
  return { vigas: vigas * f, abacos: abacos * f, capiteles: capiteles * f, total: (vigas + abacos + capiteles) * f };
}

// ------------------------------------------------------------------ nombres
const lectura = (a: Punto, b: Punto) => (Math.abs(a.y - b.y) > 0.05 ? b.y - a.y : a.x - b.x);
/** nombres para las referencias y el Excel: V1, V2… (orden de lectura por el medio de la viga), A1…, K1… */
export function nombresEntrepiso(p: Proyecto): Map<string, string> {
  const r = new Map<string, string>(), cols = columnaPorId(p);
  const medio = medioViga;
  [...vigasDe(p)].sort((a, b) => lectura(medio(a), medio(b))).forEach((v, i) => r.set(v.id, `V${i + 1}`));
  const enCol = (id: string) => { const m = cols.get(id); return m ? centroColumna(m) : { x: 0, y: 0 }; };
  [...abacosDe(p)].sort((a, b) => lectura(enCol(a.columna), enCol(b.columna))).forEach((a, i) => r.set(a.id, `A${i + 1}`));
  [...capitelesDe(p)].sort((a, b) => lectura(enCol(a.columna), enCol(b.columna))).forEach((k, i) => r.set(k.id, `K${i + 1}`));
  return r;
}

// ------------------------------------------------------------------ apoyos y avisos
type Rect = { x: number; y: number; ax: number; ay: number };
/** ¿la punta toca un muro o una columna (con tolerancia)? */
export const puntaApoyada = (q: Punto, rects: Rect[], tol = 0.05) => rects.some(r => Math.abs(q.x - r.x) <= r.ax / 2 + tol && Math.abs(q.y - r.y) <= r.ay / 2 + tol);
export function avisosEntrepiso(p: Proyecto, rects: Rect[], espesor: (z: number) => number): string[] {
  const av: string[] = [], nom = nombresEntrepiso(p), cols = columnaPorId(p);
  vigasDe(p).forEach(v => {
    const n = nom.get(v.id) ?? v.id;
    // apoya en un muro, en una columna o en otra viga (viga sobre viga) del mismo nivel
    const otras = vigasDe(p).filter(o => o.id !== v.id && (o.zDesde ?? -Infinity) <= (v.zHasta ?? Infinity) && (v.zDesde ?? -Infinity) <= (o.zHasta ?? Infinity));
    const enViga = (q: Punto) => otras.some(o => distanciaViga(q, o) <= o.ancho + 0.05);
    const sueltas = [v.a, v.b].filter(q => !puntaApoyada(q, rects) && !enViga(q)).length;
    if (sueltas) av.push(`${n}: ${sueltas === 2 ? 'ninguna punta apoya' : 'una punta no apoya'} en un muro o una columna.`);
    if (v.tipo === 'plana') { const e = espesor(nivelesDe(p, v)[0]?.cota ?? 0); if (v.ancho < e) av.push(`${n}: viga plana más angosta que el espesor de la losa (${e.toFixed(2)} m).`); }
  });
  abacosDe(p).forEach(ab => { if (!cols.has(ab.columna)) av.push(`${nom.get(ab.id)}: la columna ya no existe.`); });
  capitelesDe(p).forEach(k => {
    const m = cols.get(k.columna);
    if (!m) { av.push(`${nom.get(k.id)}: la columna ya no existe.`); return; }
    const ab = abacosDe(p).find(a => a.columna === k.columna), fc = formaColumna(m);
    if (ab && fc) {
      const sup = agrandar(fc, k.vuelo), fa = formaAbaco(ab, fc);
      const ancho = (f: FormaColumna) => (f.forma === 'rectangular' ? Math.min(f.ax, f.ay) : f.D);
      if (ancho(sup) > ancho(fa) + 1e-6) av.push(`${nom.get(k.id)}: el capitel es más ancho que el ábaco ${nom.get(ab.id)}.`);
    }
  });
  return av;
}

/** un id nuevo que no esté usado */
export function idNuevo(p: Proyecto, prefijo: 'v' | 'ab' | 'k'): string {
  const usados = new Set([...vigasDe(p), ...abacosDe(p), ...capitelesDe(p)].map(e => e.id));
  for (let i = 1; ; i++) { const id = `${prefijo}${i}`; if (!usados.has(id)) return id; }
}

/** las medidas, dentro de lo que el lector acepta al volver a abrir el proyecto (m): si no, la torre guardada no se podía abrir */
export const LIMITES_ENTREPISO = { ancho: [0.05, 4.9], alto: [0.05, 4.9], espesor: [0.02, 4.9], vuelo: [0, 9.9], lado: [0.1, 49.9] } as const;
export const enLimite = (k: keyof typeof LIMITES_ENTREPISO, v: number) => Math.min(LIMITES_ENTREPISO[k][1], Math.max(LIMITES_ENTREPISO[k][0], v));
/** acota las medidas en el lugar; devuelve si tuvo que cambiar alguna */
export function acotarEntrepiso(e: Entrepiso): boolean {
  let cambio = false;
  const f = <T, K extends keyof T>(o: T, k: K, q: keyof typeof LIMITES_ENTREPISO) => { const v = o[k] as number, x = enLimite(q, v); if (x !== v) { (o[k] as number) = x; cambio = true; } };
  e.vigas?.forEach(v => { f(v, 'ancho', 'ancho'); f(v, 'alto', 'alto'); });
  e.abacos?.forEach(b => { f(b, 'a', 'lado'); f(b, 'b', 'lado'); f(b, 'espesor', 'espesor'); });
  e.capiteles?.forEach(k => { f(k, 'alto', 'alto'); f(k, 'vuelo', 'vuelo'); });
  return cambio;
}

/** ¿es un entrepiso bien formado? (para el lector de proyectos y el Excel) */
export function entrepisoValido(x: unknown): x is Entrepiso {
  const o = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
  const n = (v: unknown, min = 0, max = 50) => typeof v === 'number' && isFinite(v) && v > min && v < max;
  const pt = (v: unknown) => o(v) && typeof v.x === 'number' && isFinite(v.x) && typeof v.y === 'number' && isFinite(v.y);
  const z = (e: Record<string, unknown>) => (e.zDesde == null || typeof e.zDesde === 'number') && (e.zHasta == null || typeof e.zHasta === 'number');
  const lista = (v: unknown, ok: (e: Record<string, unknown>) => boolean) => v == null || (Array.isArray(v) && v.every(e => o(e) && typeof e.id === 'string' && z(e) && ok(e)));
  if (!o(x)) return false;
  return lista(x.vigas, e => pt(e.a) && pt(e.b) && ['descolgada', 'invertida', 'plana'].includes(e.tipo as string) && n(e.ancho, 0, 5) && n(e.alto, 0, 5)
    && (e.flecha == null || (typeof e.flecha === 'number' && isFinite(e.flecha) && Math.abs(e.flecha) < 1000))
    && (e.justif == null || ['eje', 'izq', 'der'].includes(e.justif as string)))
    && lista(x.abacos, e => typeof e.columna === 'string' && ['columna', 'rectangular'].includes(e.forma as string) && n(e.a) && n(e.b) && n(e.espesor, 0, 5))
    && lista(x.capiteles, e => typeof e.columna === 'string' && n(e.alto, 0, 5) && typeof e.vuelo === 'number' && e.vuelo >= 0 && e.vuelo < 10)
    && (x.acoplarVigas == null || typeof x.acoplarVigas === 'boolean');
}
