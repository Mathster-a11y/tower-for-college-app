/**
 * Losas por tramos de altura: tipo y espesor (estructura secundaria, etapa 1; docs/estructura_secundaria.md).
 *
 * Desde una cota hacia arriba, cada tramo dice qué losa lleva el edificio: maciza, sin vigas (losa plana sobre
 * columnas), nervurada (en una dirección o casetonada, con su capa de compresión, nervios y relleno) o colaborante (sobre
 * chapa). El espesor se dibuja en el 3D, en los cortes y en sus referencias.
 *
 * Con tramos, el peso propio sale del espesor (pedido del usuario, 12/12): la carga permanente de cada piso es el peso
 * del hormigón (2,4 t/m³ por el espesor equivalente: el volumen por m²), más el del relleno de la nervurada, más las
 * cargas permanentes adicionales (contrapiso, solado, cielorraso, tabiquería; por defecto 0,22 t/m²). Sin tramos, todo
 * sigue con la carga D del 101-25 de siempre (0,7 t/m²). La planilla de la cátedra no cambia (usa su 0,7 / 0,9).
 */
import { losasDeNivel, type Nivel, type Proyecto } from './modelo';
import { datos101De } from './cargas/cirsoc101';
import { hayEntrepiso, pesoEntrepisoNivel } from './entrepiso';

export type TipoLosa = 'maciza' | 'sinVigas' | 'nervurada' | 'colaborante';
export type RellenoNervurada = 'eps' | 'ceramico' | 'vacio';
export interface Nervurada {
  /** nervios en una dirección (paralelos al viento A o al B) o en las dos (casetonada) */
  direccion: 'A' | 'B' | 'dos';
  /** capa de compresión (m), ancho de los nervios (m) y separación entre ejes de nervios (m) */
  capa: number; b: number; s: number;
  /** qué llena los huecos entre nervios: casetón perdido de EPS, bloque cerámico o nada (casetón recuperable) */
  relleno: RellenoNervurada;
  /** sistema constructivo: viguetas pretensadas con bloques (los nervios son las viguetas); vacío = nervios hormigonados en obra */
  sistema?: 'viguetas' | null;
}
export interface TramoLosa { desde: number; tipo: TipoLosa; espesor: number; nervurada?: Nervurada | null }

export const PESO_HORMIGON = 2.4;                 // t/m³
/** peso aparente del relleno (t/m³ del hueco que ocupa): EPS ≈ 20 kg/m³, bloque cerámico aligerante ≈ 0,8 t/m³ (supuesto) */
export const PESO_RELLENO: Record<RellenoNervurada, number> = { eps: 0.02, ceramico: 0.8, vacio: 0 };
export const NOMBRE_TIPO_LOSA: Record<TipoLosa, string> = { maciza: 'Maciza', sinVigas: 'Sin vigas', nervurada: 'Nervurada', colaborante: 'Colaborante' };
/** el nombre de la losa de un tramo, con su variante: maciza, sin vigas, nervurada, casetonada, de viguetas o colaborante */
export function nombreLosa(t: TramoLosa): string {
  if (t.tipo !== 'nervurada') return NOMBRE_TIPO_LOSA[t.tipo];
  if (t.nervurada?.sistema === 'viguetas') return 'Viguetas pretensadas';
  return t.nervurada?.direccion === 'dos' || !t.nervurada ? 'Casetonada' : 'Nervurada';
}
/** viguetas pretensadas cada 50 cm con bloque cerámico de 12 cm y capa de 5 cm (valores habituales; se cambian en la carta) */
export const VIGUETAS_POR_DEFECTO: Nervurada = { direccion: 'A', capa: 0.05, b: 0.12, s: 0.5, relleno: 'ceramico', sistema: 'viguetas' };
export const NOMBRE_RELLENO: Record<RellenoNervurada, string> = { eps: 'casetón de EPS', ceramico: 'bloque cerámico', vacio: 'sin relleno' };
/** cargas permanentes además del peso propio de la losa (t/m²): contrapiso, solado, cielorraso, tabiquería liviana */
export const D_ADICIONAL_POR_DEFECTO = 0.22;
/** espesor del dibujo cuando no hay tramos (el de siempre) */
export const ESPESOR_POR_DEFECTO = 0.2;
/** chapa de la losa colaborante: alto del trapecio (m; la mitad del hueco va sin hormigón) y peso (t/m²) — supuestos */
const CHAPA = { alto: 0.05, peso: 0.012 };
export const NERVURADA_POR_DEFECTO: Nervurada = { direccion: 'dos', capa: 0.07, b: 0.12, s: 0.6, relleno: 'eps' };

export const tramosLosa = (p: Proyecto): TramoLosa[] => [...(p.losaTramos ?? [])].sort((a, b) => a.desde - b.desde);
/** el tramo que rige en la cota z (el más alto que arranca en z o abajo; si z queda debajo de todos, el primero) */
export function tramoLosaEn(p: Proyecto, z: number): TramoLosa | null {
  const ts = tramosLosa(p);
  if (!ts.length) return null;
  const abajo = ts.filter(t => t.desde <= z + 1e-6);
  return abajo.length ? abajo[abajo.length - 1] : ts[0];
}
/** espesor total de la losa en la cota z (m): lo que se dibuja */
export const espesorLosaEn = (p: Proyecto, z: number) => tramoLosaEn(p, z)?.espesor ?? ESPESOR_POR_DEFECTO;

/**
 * el hormigón por m² de losa (espesor equivalente, m) y su peso propio (t/m², con el relleno y la chapa).
 * Nervurada en una dirección: capa + (h − capa)·b/s; casetonada: capa + (h − capa)·(1 − ((s − b)/s)²).
 */
export function pesoPropioLosa(t: TramoLosa): { equivalente: number; peso: number; relleno: number } {
  const h = Math.max(0, t.espesor);
  if (t.tipo === 'colaborante') {
    const eq = Math.max(0, h - CHAPA.alto / 2);
    return { equivalente: eq, peso: PESO_HORMIGON * eq + CHAPA.peso, relleno: 0 };
  }
  if (t.tipo === 'nervurada') {
    const n = { ...NERVURADA_POR_DEFECTO, ...(t.nervurada ?? {}) };
    const capa = Math.min(h, Math.max(0, n.capa)), s = Math.max(1e-3, n.s), b = Math.min(s, Math.max(0, n.b));
    const fr = n.direccion === 'dos' ? 1 - ((s - b) / s) ** 2 : b / s;          // parte del alma de nervios que es hormigón
    const eq = capa + (h - capa) * fr, hueco = h - eq;
    const relleno = PESO_RELLENO[n.relleno] * hueco;
    return { equivalente: eq, peso: PESO_HORMIGON * eq + relleno, relleno };
  }
  return { equivalente: h, peso: PESO_HORMIGON * h, relleno: 0 };
}

/** cargas permanentes adicionales del proyecto (t/m²) */
export const dAdicional = (p: Proyecto) => p.cirsoc101?.Dadicional ?? D_ADICIONAL_POR_DEFECTO;
/**
 * la carga permanente D de la losa del nivel de cota z (t/m²): con tramos, peso propio del espesor + adicionales; sin
 * tramos, la D del 101-25 (la de siempre)
 */
export function cargaPermanenteEn(p: Proyecto, z: number): number {
  const t = tramoLosaEn(p, z);
  return (t ? pesoPropioLosa(t).peso + dAdicional(p) : datos101De(p).D) + entrepisoPorM2(p, z);
}
/** medidas B × L del nivel (vacías = las del nivel de arriba) */
function areaPlanta(p: Proyecto, n: Nivel): number {
  let B = 0, L = 0;
  for (const m of p.niveles) { B = m.B ?? B; L = m.L ?? L; if (m === n) break; }
  return B * L;
}
/**
 * el peso de las vigas, ábacos y capiteles del nivel de cota z repartido en su losa (t/m²; entrepiso.ts). Sin
 * entrepiso dibujado, 0: todo queda como antes.
 */
export function entrepisoPorM2(p: Proyecto, z: number): number {
  if (!hayEntrepiso(p)) return 0;
  const n = p.niveles.find(m => Math.abs(m.cota - z) < 1e-6);
  if (!n || !losasDeNivel(n)) return 0;
  const A = areaPlanta(p, n) * losasDeNivel(n);
  return A > 0 ? pesoEntrepisoNivel(p, n, espesorLosaEn(p, z)).total / A : 0;
}
/** la D de un nivel */
export const cargaPermanenteNivel = (p: Proyecto, n: Nivel) => cargaPermanenteEn(p, n.cota);
/**
 * la D media de la torre, pesada por el área de cada losa (para lo que reparte una sola D por área de influencia, como
 * las cargas verticales de cada muro en el 201)
 */
export function cargaPermanenteMedia(p: Proyecto): number {
  if (!p.losaTramos?.length && !hayEntrepiso(p)) return datos101De(p).D;
  let B = 0, L = 0, a = 0, g = 0;
  p.niveles.forEach(n => {
    B = n.B ?? B; L = n.L ?? L;
    const ar = B * L * losasDeNivel(n);
    if (!ar) return;
    a += ar; g += ar * cargaPermanenteNivel(p, n);
  });
  return a > 0 ? g / a : datos101De(p).D;
}
