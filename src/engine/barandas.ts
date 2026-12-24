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
    if (src.barandas?.todo) { n.barandas = { lados: [], todo: true, alto: src.barandas.alto ?? null, tipo: src.barandas.tipo ?? null, acabado: src.barandas.acabado ?? null, espesor: src.barandas.espesor ?? null }; c++; return; }
    const nuevos = v.length === vs.length ? [...lados] : [...new Set(medios.map(m => ladoMasCercano(v, m)).filter(r => r.d < 2).map(r => r.k))].sort((x, y) => x - y);
    n.barandas = nuevos.length ? { lados: nuevos, alto: src.barandas?.alto ?? null, tipo: src.barandas?.tipo ?? null, acabado: src.barandas?.acabado ?? null, espesor: src.barandas?.espesor ?? null } : null;
    c++;
  });
  return c;
}
