/**
 * Barandas en los bordes de la losa (pedido del usuario, 30/11): solo en los lados que se eligen, no en todo el
 * contorno. Son dibujo (planta, 3D y SketchUp): no entran al cálculo.
 *
 * Se guardan por nivel como los lados del contorno de la losa que rige en ese nivel (plantaDeNivel): el lado k va del
 * vértice k al k+1, con su arco o su Bézier. Si después el contorno cambia de cantidad de vértices, los lados que ya no
 * existen se ignoran.
 */
import type { Nivel, Proyecto } from './modelo';
import { plantaDeNivel, puntosSilueta, type Punto, type Vertice } from './silueta';

/**
 * El material de la baranda, que cambia su diseño: vidrio templado con pasamanos y parantes chicos; metálica de barras
 * horizontales; de barrotes verticales; un antepecho macizo de hormigón con su remate; chapa perforada en un marco; o
 * cables de acero tensados entre parantes.
 */
export type TipoBaranda = 'vidrio' | 'metalica' | 'barrotes' | 'hormigon' | 'perforada' | 'cables';
export const TIPOS_BARANDA: TipoBaranda[] = ['vidrio', 'metalica', 'barrotes', 'hormigon', 'perforada', 'cables'];
export const NOMBRE_BARANDA: Record<TipoBaranda, string> = {
  vidrio: 'Vidrio y metal', metalica: 'Metal: barras horizontales', barrotes: 'Metal: barrotes', hormigon: 'Hormigón (antepecho)', perforada: 'Chapa perforada', cables: 'Cables de acero',
};
/** la terminación del metal (pasamanos, parantes, barras, marcos); vacío = bronce */
export type AcabadoMetal = 'bronce' | 'inox' | 'negro' | 'blanco';
export const ACABADOS: AcabadoMetal[] = ['bronce', 'inox', 'negro', 'blanco'];
export const NOMBRE_ACABADO: Record<AcabadoMetal, string> = { bronce: 'Bronce', inox: 'Acero inoxidable', negro: 'Negro', blanco: 'Blanco' };
export const COLOR_ACABADO: Record<AcabadoMetal, string> = { bronce: '#a77a2c', inox: '#b9bec3', negro: '#2b2f33', blanco: '#e9ecee' };
export type EsquinaAntepecho = 'redonda' | 'chanfle' | 'viva';
export const NOMBRE_ESQUINA: Record<EsquinaAntepecho, string> = { redonda: 'Redonda', chanfle: 'En chanfle', viva: 'Viva' };
/** espesor del antepecho de hormigón por defecto (m) */
export const ESPESOR_ANTEPECHO = 0.15;
export interface Barandas {
  /** lados del contorno de la losa con baranda (índice del vértice donde empieza cada lado) */
  lados: number[];
  /** todo el contorno, aunque cambie de cantidad de lados (un loft, un perfil): «lados» no se mira */
  todo?: boolean | null;
  /** alto sobre el piso terminado (m); vacío = 1,00 */
  alto?: number | null;
  /** el material (y con él, el diseño); vacío = vidrio */
  tipo?: TipoBaranda | null;
  /** terminación del metal; vacío = bronce */
  acabado?: AcabadoMetal | null;
  /** espesor del antepecho de hormigón (m); vacío = 0,15 */
  espesor?: number | null;
  /** cómo se remata la esquina de afuera del antepecho de hormigón: redonda (vacío), en chanfle o viva */
  esquina?: EsquinaAntepecho | null;
}
export const ALTO_BARANDA = 1;

/** los puntos del lado k del contorno (de v[k] a v[k+1], con los del arco o la Bézier en el medio) */
export function puntosDeLado(v: Vertice[], k: number, grados = 2): Punto[] {
  const n = v.length, a = v[((k % n) + n) % n], b = v[(k + 1) % n];
  // un contorno de dos vértices: el lado a → b (con su curva) y la vuelta b → a recta, que no agrega puntos
  return puntosSilueta([a, { x: b.x, y: b.y }], grados);
}

/** el lado del contorno más cercano al punto q y su distancia (m) */
export function ladoMasCercano(v: Vertice[], q: Punto): { k: number; d: number } {
  let k = -1, d = Infinity;
  v.forEach((_, i) => {
    const ps = puntosDeLado(v, i);
    for (let j = 0; j + 1 < ps.length; j++) {
      const a = ps[j], b = ps[j + 1], dx = b.x - a.x, dy = b.y - a.y;
      const t = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
      const e = Math.hypot(a.x + t * dx - q.x, a.y + t * dy - q.y);
      if (e < d) { d = e; k = i; }
    }
  });
  return { k, d };
}

/** los lados válidos para un contorno de n vértices, sin repetir y en orden */
export const ladosValidos = (b: Barandas | null | undefined, n: number) => (b?.todo ? Array.from({ length: n }, (_, k) => k) : [...new Set((b?.lados ?? []).filter(k => Number.isInteger(k) && k >= 0 && k < n))].sort((x, y) => x - y));

/**
 * los tramos de baranda del nivel como polilíneas (lados seguidos se juntan en una, así el parante de la esquina no se
 * repite); «cerrado» si es todo el contorno
 */
export function tramosBaranda(v: Vertice[], b: Barandas | null | undefined): { puntos: Punto[]; cerrado: boolean }[] {
  const n = v.length, lados = ladosValidos(b, n);
  if (!lados.length) return [];
  if (lados.length === n) {
    const ps = v.flatMap((_, k) => puntosDeLado(v, k).slice(0, -1));
    return [{ puntos: ps, cerrado: true }];
  }
  const elegido = new Set(lados);
  // se arranca en un lado elegido cuyo anterior no lo está: cada tramo corre hasta el primer lado sin baranda
  const out: { puntos: Punto[]; cerrado: boolean }[] = [];
  lados.forEach(k => {
    if (elegido.has((k - 1 + n) % n)) return;
    const ps: Punto[] = [];
    for (let j = k; elegido.has(j % n) && ps.length < 1e5; j++) {
      const l = puntosDeLado(v, j % n);
      ps.push(...(ps.length ? l.slice(1) : l));
      if ((j + 1) % n === k) break;
    }
    out.push({ puntos: ps, cerrado: false });
  });
  return out;
}

/** largo total de baranda del nivel i (m) */
export function largoBarandas(p: Proyecto, i: number): number {
  const n = p.niveles[i]; if (!n?.barandas) return 0;
  return tramosBaranda(plantaDeNivel(p, i).silueta, n.barandas).reduce((s, t) => s + t.puntos.reduce((a, q, j) => a + (j ? Math.hypot(q.x - t.puntos[j - 1].x, q.y - t.puntos[j - 1].y) : 0), 0) + (t.cerrado ? Math.hypot(t.puntos[0].x - t.puntos[t.puntos.length - 1].x, t.puntos[0].y - t.puntos[t.puntos.length - 1].y) : 0), 0);
}

/** pone o saca la baranda del lado k en el nivel; devuelve si quedó puesta */
export function alternarLado(n: Nivel, k: number, nLados?: number): boolean {
  const b = n.barandas ?? { lados: [] };
  // con «todo el contorno», primero se escriben sus lados (para sacar uno)
  if (b.todo) { b.lados = Array.from({ length: nLados ?? Math.max(0, ...b.lados) + 1 }, (_, j) => j); delete b.todo; }
  const i = b.lados.indexOf(k);
  if (i >= 0) b.lados.splice(i, 1); else b.lados.push(k);
  b.lados.sort((x, y) => x - y);
  n.barandas = b.lados.length ? b : null;
  return i < 0;
}

/** todo el contorno con baranda (o ninguno) */
export function barandaEnTodo(p: Proyecto, i: number, poner: boolean) {
  const n = p.niveles[i];
  n.barandas = poner ? { ...(n.barandas ?? {}), lados: [], todo: true } : null;
}

/**
 * las barandas del nivel i en los niveles de las cotas z0 a z1 (incluidas): los mismos lados si el contorno de cada uno
 * tiene la misma cantidad de vértices (aunque cambie de tamaño, como en un loft); si no, el lado más cercano al punto
 * medio de cada lado con baranda (a menos de 2 m). Devuelve cuántos niveles cambiaron.
 */
export function copiarBarandasARango(p: Proyecto, i: number, z0: number, z1: number): number {
  const src = p.niveles[i]; if (!src) return 0;
  const vs = plantaDeNivel(p, i).silueta, lados = ladosValidos(src.barandas, vs.length);
  const medios = lados.map(k => { const ps = puntosDeLado(vs, k); return ps[Math.floor(ps.length / 2)]; });
  const lo = Math.min(z0, z1) - 1e-6, hi = Math.max(z0, z1) + 1e-6;
  let c = 0;
  p.niveles.forEach((n, j) => {
    if (j === i || n.cota < lo || n.cota > hi) return;
    const v = plantaDeNivel(p, j).silueta;
    if (src.barandas?.todo) { n.barandas = { lados: [], todo: true, alto: src.barandas.alto ?? null, tipo: src.barandas.tipo ?? null, acabado: src.barandas.acabado ?? null, espesor: src.barandas.espesor ?? null, esquina: src.barandas.esquina ?? null }; c++; return; }
    const nuevos = v.length === vs.length ? [...lados] : [...new Set(medios.map(m => ladoMasCercano(v, m)).filter(r => r.d < 2).map(r => r.k))].sort((x, y) => x - y);
    n.barandas = nuevos.length ? { lados: nuevos, alto: src.barandas?.alto ?? null, tipo: src.barandas?.tipo ?? null, acabado: src.barandas?.acabado ?? null, espesor: src.barandas?.espesor ?? null, esquina: src.barandas?.esquina ?? null } : null;
    c++;
  });
  return c;
}

/**
 * El antepecho de hormigón como una sola pieza: la cara de afuera (la línea «ps», con sus esquinas rematadas) y la de
 * adentro, «e» hacia adentro con las uniones en inglete, punto por punto (las dos listas tienen el mismo largo). En
 * cada esquina saliente de más de 20° la cara de afuera se redondea con radio «e» o se corta en chanfle a «e» de la
 * esquina; las entrantes y los tramos de curva (que doblan de a poco) quedan en inglete. «sg»: +1 si el contorno es
 * antihorario (adentro a la izquierda).
 */
export function antepecho(ps: Punto[], cerrado: boolean, e: number, sg: number, esquina: EsquinaAntepecho = 'redonda'): { fuera: Punto[]; dentro: Punto[] } {
  const n = ps.length;
  if (n < 2) return { fuera: [...ps], dentro: [...ps] };
  const dir = (a: Punto, b: Punto) => { const L = Math.hypot(b.x - a.x, b.y - a.y) || 1; return { x: (b.x - a.x) / L, y: (b.y - a.y) / L, L }; };
  // 1 · la cara de afuera con las esquinas rematadas
  const fuera: Punto[] = [];
  for (let i = 0; i < n; i++) {
    const p = ps[i], prev = i > 0 ? ps[i - 1] : cerrado ? ps[n - 1] : null, sig = i < n - 1 ? ps[i + 1] : cerrado ? ps[0] : null;
    if (!prev || !sig || esquina === 'viva') { fuera.push(p); continue; }
    const u = dir(prev, p), w = dir(p, sig);
    const giro = Math.atan2(u.x * w.y - u.y * w.x, u.x * w.x + u.y * w.y);       // + hacia la izquierda
    // saliente: dobla hacia adentro (a la izquierda en antihorario)
    if (Math.abs(giro) < (20 * Math.PI) / 180 || Math.sign(giro) !== Math.sign(sg)) { fuera.push(p); continue; }
    const lim = Math.min(u.L, w.L) / 2;
    if (esquina === 'chanfle') {
      const d = Math.min(e, lim);
      fuera.push({ x: p.x - u.x * d, y: p.y - u.y * d }, { x: p.x + w.x * d, y: p.y + w.y * d });
      continue;
    }
    // redonda: arco tangente de radio e (o menos, si el lado es corto)
    const t = Math.min(e * Math.tan(Math.abs(giro) / 2), lim), r = t / Math.tan(Math.abs(giro) / 2);
    const a0 = { x: p.x - u.x * t, y: p.y - u.y * t };
    const nx = -u.y * Math.sign(giro), ny = u.x * Math.sign(giro), c = { x: a0.x + nx * r, y: a0.y + ny * r };
    const k = Math.max(2, Math.ceil(Math.abs(giro) / ((5 * Math.PI) / 180)));
    const ang0 = Math.atan2(a0.y - c.y, a0.x - c.x);
    for (let j = 0; j <= k; j++) { const an = ang0 + (giro * j) / k; fuera.push({ x: c.x + r * Math.cos(an), y: c.y + r * Math.sin(an) }); }
  }
  // 2 · la cara de adentro: cada punto corrido e hacia adentro, por la bisectriz de sus dos lados (inglete, con tope)
  const m = fuera.length, dentro: Punto[] = [];
  const normal = (a: Punto, b: Punto) => { const d = dir(a, b); return { x: -sg * d.y, y: sg * d.x }; };   // hacia adentro
  for (let i = 0; i < m; i++) {
    const prev = i > 0 ? fuera[i - 1] : cerrado ? fuera[m - 1] : null, sig = i < m - 1 ? fuera[i + 1] : cerrado ? fuera[0] : null, p = fuera[i];
    const n1 = prev ? normal(prev, p) : null, n2 = sig ? normal(p, sig) : null;
    let bx = (n1?.x ?? 0) + (n2?.x ?? 0), by = (n1?.y ?? 0) + (n2?.y ?? 0);
    const L = Math.hypot(bx, by) || 1; bx /= L; by /= L;
    const ref = n1 ?? n2!, cos = Math.max(0.33, bx * ref.x + by * ref.y);
    dentro.push({ x: p.x + (bx * e) / cos, y: p.y + (by * e) / cos });
  }
  return { fuera, dentro };
}
