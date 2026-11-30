/**
 * Losas: igualar todas a una forma y tomar la forma de la carpintería (pedido del usuario, 30/11).
 *
 * Igualar: antes, «Copiar a todos los niveles» copiaba la silueta pero no B y L (lo que la planilla usa para el viento:
 * quedaban los de antes, como el 40,1 × 18,5 de PB en la torre de 34) y, si había un loft, el loft volvía a generar sus
 * losas del medio enseguida, así que en esos pisos parecía que no hacía nada. Ahora se quitan los lofts (se avisa antes)
 * y cada nivel queda con la silueta, B y L de su caja, y suelto (sin la marca de «editada a mano»).
 *
 * Forma de la carpintería: la losa pasa a tener exactamente el contorno de la carpintería de su nivel (con sus arcos).
 * Es una copia, no un vínculo: si después cambia la carpintería, la losa no la sigue (para eso se vuelve a tocar).
 */
import type { Proyecto } from './modelo';
import { cajaSilueta, carpinteriaDeNivel, type Vertice } from './silueta';
import { loftDeNivel } from './loft';

const copia = (v: Vertice[]) => v.map(q => JSON.parse(JSON.stringify(q)) as Vertice);

/**
 * la carpintería de cada nivel queda escrita tal cual está y fija: si seguía a las losas (tramos «sigue a la losa»), al
 * cambiar las losas también cambiaba la carpintería de todos los pisos (pasó con «Copiar a todos los niveles»).
 * Devuelve cuántos niveles se fijaron.
 */
export function fijarCarpinteria(p: Proyecto): number {
  if (p.carpinteriaFija || !p.carpinteriaTramos?.length) return 0;
  let k = 0;
  const actuales = p.niveles.map((_, i) => carpinteriaDeNivel(p, i));
  p.niveles.forEach((n, i) => { const c = actuales[i]; if (c && c.v.length >= 3) { n.carpinteria = copia(c.v as Vertice[]) as typeof n.carpinteria; k++; } });
  p.carpinteriaFija = true;
  return k;
}

/** todas las losas con la silueta «sil» (la carpintería no cambia); devuelve cuántos lofts se quitaron */
export function igualarLosas(p: Proyecto, sil: Vertice[], bl = true, niveles?: number[]): { lofts: number; carpinteria: number } {
  const carpinteria = fijarCarpinteria(p);
  const lofts = p.lofts?.length ?? 0;
  if (lofts) delete p.lofts;
  const c = cajaSilueta(sil);
  (niveles ?? p.niveles.map((_, i) => i)).forEach(i => {
    const n = p.niveles[i];
    n.silueta = copia(sil);
    if (bl) { n.B = +c.B.toFixed(2); n.L = +c.L.toFixed(2); }
    delete n.manual;
  });
  return { lofts, carpinteria };
}

/** la losa del nivel i toma la forma de su carpintería; false si el nivel no tiene carpintería */
export function losaDeCarpinteria(p: Proyecto, i: number, bl = true): boolean {
  const c = carpinteriaDeNivel(p, i);
  if (!c || c.v.length < 3) return false;
  const n = p.niveles[i];
  n.silueta = copia(c.v as Vertice[]);
  if (bl) { const k = cajaSilueta(n.silueta); n.B = +k.B.toFixed(2); n.L = +k.L.toFixed(2); }
  // si era una losa generada por un loft, queda suelta (si no, el loft la volvería a pisar)
  if ((p.lofts ?? []).length) n.manual = true;
  return true;
}

/**
 * la losa «sil» en los niveles de las cotas z0 a z1 (incluidas, en cualquier orden). No quita los lofts: los pisos del
 * rango que generaba un loft quedan sueltos (si no, el loft los volvería a pisar) y el resto del loft sigue andando. La
 * carpintería no cambia. Devuelve los índices de los niveles cambiados.
 */
export function copiarLosaARango(p: Proyecto, sil: Vertice[], z0: number, z1: number, bl = true): number[] {
  fijarCarpinteria(p);
  const lo = Math.min(z0, z1) - 1e-6, hi = Math.max(z0, z1) + 1e-6, c = cajaSilueta(sil), hechos: number[] = [];
  p.niveles.forEach((n, i) => {
    if (n.cota < lo || n.cota > hi) return;
    const generado = !!loftDeNivel(p, i);
    n.silueta = copia(sil);
    if (bl) { n.B = +c.B.toFixed(2); n.L = +c.L.toFixed(2); }
    if (generado) n.manual = true;
    hechos.push(i);
  });
  return hechos;
}
