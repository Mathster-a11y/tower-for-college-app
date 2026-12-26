/** Imán tangente y perpendicular en la planta: la opción (se recuerda), las curvas a mano y la marca que se dibuja. */
import { estado } from './estado';
import type { Muro } from '../engine/modelo';
import type { Punto } from '../engine/silueta';
import type { Curva } from '../engine/tangencias';
import { curvasParaIman, imanTangente, rotuloIman, type ImanTangente } from '../engine/imanTangente';
import { opGuias } from './guias';
import { imanes } from './imanes';
import type { ApiPlanta, Vista } from './colocar';

export type { ImanTangente };
export { rotuloIman };
const CLAVE = 'torre3d.imanTangente';
export const opIman = { on: true };
try { opIman.on = localStorage.getItem(CLAVE) !== '0'; } catch { /* sin almacenamiento */ }
export const ponerIman = (on: boolean) => { opIman.on = on; try { localStorage.setItem(CLAVE, on ? '1' : '0'); } catch { /* sin almacenamiento */ } };

let memo: { nivel: number; caras: boolean; guias: boolean; v: Curva[] } | null = null;
estado.suscribir(() => { memo = null; });
/** «caras»: a los muros se llega por sus caras (para medir y acotar) y no por el eje (para dibujar) */
export function buscarIman(nivel: number, muros: () => Muro[], u: Punto, q: Punto, tol: number, caras = false): ImanTangente | null {
  if (!opIman.on || (!imanes.tangente && !imanes.perpendicular)) return null;
  if (!memo || memo.nivel !== nivel || memo.caras !== caras || memo.guias !== opGuias.ver) memo = { nivel, caras, guias: opGuias.ver, v: curvasParaIman(estado.proyecto, nivel, { muros: muros(), guias: opGuias.ver, caras }) };
  return imanTangente(memo.v, u, q, tol, t => (t.includes('perp') ? imanes.perpendicular : imanes.tangente));
}
/** un punto notable (extremo, medio, cruce) le gana al contacto, salvo que el contacto esté bastante más cerca; un cuadrante no le gana */
export const ganaIman = (m: ImanTangente | null, nodo: Punto | null, q: Punto, rotulo: string): ImanTangente | null => (m && (!nodo || rotulo.startsWith('cuadrante') || m.d < 0.5 * Math.hypot(nodo.x - q.x, nodo.y - q.y)) ? m : null);
/** la marca: un ángulo recto o un pedacito de la curva en el contacto; «texto»: con su rótulo al lado */
export function marcaIman(el: ApiPlanta['el'], m: ImanTangente, u: Punto, { X, Y }: Pick<Vista, 'X' | 'Y'>, texto = false): SVGGElement {
  const g = el('g', { class: 'marca-iman' }), x = X(m.en.x), y = Y(m.en.y), d = { x: m.dir.x, y: -m.dir.y };
  // hacia dónde queda el tramo que se dibuja, visto desde el contacto
  const o = m.en === u ? m.p : u, w = { x: X(o.x) - x, y: Y(o.y) - y }, L = Math.hypot(w.x, w.y) || 1;
  if (m.tipo.startsWith('sale')) g.append(el('line', { x1: X(u.x), y1: Y(u.y), x2: X(m.p.x), y2: Y(m.p.y), class: 'guia-inferencia' }));
  if (m.tipo.includes('perp')) { const k = 9, a = { x: (w.x / L) * k, y: (w.y / L) * k }; g.append(el('path', { d: `M${x + a.x},${y + a.y}l${d.x * k},${d.y * k}l${-a.x},${-a.y}` })); }
  else g.append(el('line', { x1: x - d.x * 16, y1: y - d.y * 16, x2: x + d.x * 16, y2: y + d.y * 16 }));
  if (texto) g.append(el('text', { x: X(m.p.x) + 12, y: Y(m.p.y) + 20 }, rotuloIman(m)));
  return g;
}
