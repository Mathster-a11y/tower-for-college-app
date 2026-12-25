/** Lo común de las herramientas que comparten la carta «Tangentes»: qué tiene que saber hacer cada una, sus controles y el peine de curvatura. */
import type { Curva, Contacto, Tramo } from '../engine/tangencias';
import { curvaturaTramo, direccionTramo, puntoTramo } from '../engine/tangencias';
import type { Punto } from '../engine/silueta';
import type { ApiPlanta, Vista } from './colocar';
import { estado } from './estado';
import type { Proyecto } from '../engine/modelo';
import type { Vertice } from '../engine/silueta';
import { idGuia, type Guia } from '../engine/guias';
import { muroSobreCamino } from '../engine/colocar';
import { muroDesdeReceta } from '../engine/muroCamino';
import { motivoNoEditable } from '../engine/grupos';
import type { PiezaTangente } from '../engine/seguirTangencias';

export interface ModoTangentes {
  activo: () => boolean;
  poner: (on: boolean) => void;
  instr: () => string;
  /** la parte de la carta que le toca */
  llenar: (panel: HTMLElement) => void;
  capa: (v: Vista, g: SVGElement, curva: (k: Curva, cls: string) => void) => void;
  /** devuelve true si agarró algo (el toque ya no cuenta como toque) */
  abajo: (ev: PointerEvent) => boolean;
  mueve: (ev: PointerEvent) => void;
  arriba: (ev: PointerEvent) => void;
  /** un toque sin arrastrar */
  tocar: (ev: PointerEvent) => void;
  /** devuelve true si la tecla era para la herramienta */
  tecla: (ev: KeyboardEvent) => boolean;
  soltarTodo: () => void;
  arrastrando: () => boolean;
  fuera: () => void;
  /** cambió el proyecto o el nivel */
  ponerAlDia: (cu: Curva[]) => void;
}
export interface AyudaModo {
  armar: () => void;
  curvas: () => Curva[];
  /** la curva que está bajo el puntero */
  bajo: (w: Punto) => (Contacto & { d: number }) | null;
  a: (nombre: string) => string;
  boton: (t: string, titulo: string, f: () => void, activo?: boolean) => HTMLButtonElement;
  fila: (...h: (Node | string)[]) => HTMLDivElement;
}

const num = (t: string) => { const v = parseFloat(t.replace(',', '.')); return isFinite(v) ? v : NaN; };
export const mk = <K extends keyof HTMLElementTagNameMap>(t: K, txt = '', cls = '') => { const e = document.createElement(t); if (txt) e.textContent = txt; if (cls) e.className = cls; return e; };
/** un número con su unidad; fuera de rango avisa y vuelve al que estaba */
export function campo(etq: string, val: number, f: (v: number) => void, o: { titulo: string; min: number; max: number; unidad?: string; ancho?: number; mensaje: (t: string) => void }): HTMLLabelElement {
  const l = mk('label', '', 'col-campo'), i = mk('input'), t = (v: number) => String(+v.toFixed(3)).replace('.', ',');
  i.type = 'text'; i.inputMode = 'decimal'; i.style.width = `${o.ancho ?? 52}px`; i.value = t(val); l.title = o.titulo;
  i.addEventListener('change', () => { const v = num(i.value); if (v >= o.min && v <= o.max) f(v); else { o.mensaje(`Escribí un valor entre ${t(o.min)} y ${t(o.max)}${o.unidad ? ` ${o.unidad}` : ''}.`); i.value = t(val); } });
  l.append(etq, i, o.unidad ?? ''); return l;
}
export function tilde(etq: string, val: boolean, f: (on: boolean) => void, titulo: string): HTMLLabelElement {
  const l = mk('label', '', 'col-campo tg-seguir'), i = mk('input'); i.type = 'checkbox'; i.checked = val; i.addEventListener('change', () => f(i.checked)); l.append(i, etq); l.title = titulo; return l;
}
export function segmento<K extends string>(etq: string, ops: readonly (readonly [K, string, string, string?])[], val: K, f: (k: K) => void, boton: AyudaModo['boton']): HTMLDivElement {
  const s = mk('div', '', 'seg seg-chico'); s.setAttribute('role', 'group'); s.setAttribute('aria-label', etq);
  ops.forEach(([k, t, ti, no]) => { const b = boton(t, no ?? ti, () => f(k), val === k); if (no) b.classList.add('tg-no'); s.append(b); }); return s;
}

/**
 * Peine de curvatura: una raya perpendicular a la curva, más larga donde dobla más, para el lado de afuera. Un escalón es
 * un salto de curvatura. La escala sale de la primera curva; las demás usan la misma.
 */
export function peine(g: SVGElement, el: ApiPlanta['el'], v: Vista, grupos: { tramos: Tramo[]; /** solo cerca de estos puntos (m) */ cerca?: { p: Punto; r: number }[] }[], alto = 38) {
  const { X, Y } = v; let k = 0;
  grupos.forEach(({ tramos, cerca }, gi) => {
    const pts = tramos.filter(T => T.k !== 'recta' || !T.inf).map(T => { const n = T.k === 'recta' ? 2 : 22; return Array.from({ length: n + 1 }, (_, i) => { const t = i / n, p = puntoTramo(T, t), u = direccionTramo(T, t); return { p, n: { x: u.y, y: -u.x }, c: curvaturaTramo(T, t) }; }); });
    if (!gi) { const c = pts.flat().map(q => Math.abs(q.c)).sort((a, b) => a - b), m = c[Math.floor(c.length * 0.97)] || 0; k = m > 1e-6 ? alto / m : 0; }
    if (!k) return;
    let rayas = '', borde = '', seguido = false;
    pts.forEach(q => q.forEach((z, i) => {
      if (cerca && !cerca.some(c => Math.hypot(c.p.x - z.p.x, c.p.y - z.p.y) < c.r)) { seguido = false; return; }
      const l = Math.max(-1.8 * alto, Math.min(1.8 * alto, z.c * k)), x = X(z.p.x), y = Y(z.p.y), x1 = x + z.n.x * l, y1 = y - z.n.y * l;
      if (Math.abs(l) > 0.5) rayas += `M${x.toFixed(1)} ${y.toFixed(1)}L${x1.toFixed(1)} ${y1.toFixed(1)}`;
      borde += `${seguido || i ? 'L' : 'M'}${x1.toFixed(1)} ${y1.toFixed(1)}`; seguido = true;
    }));
    g.append(el('path', { d: rayas || 'M0 0', class: `tg-peine${gi ? ' tenue' : ''}` }), el('path', { d: borde.replace(/^L/, 'M') || 'M0 0', class: `tg-peine-borde${gi ? ' tenue' : ''}` }));
  });
}

/** deshacer y rehacer de lo que se está dibujando */
export function historia<T>() {
  let atras: T[] = [], adelante: T[] = [];
  return {
    anotar: (x: T) => { atras.push(x); if (atras.length > 200) atras.shift(); adelante = []; }, vaciar: () => { atras = []; adelante = []; },
    volver: (ahora: T, reh: boolean): T | undefined => { const q = (reh ? adelante : atras).pop(); if (q !== undefined) (reh ? atras : adelante).push(ahora); return q; },
    hay: (reh: boolean) => (reh ? adelante : atras).length > 0,
  };
}
export type Editando = { que: 'camino' | 'muro' | 'guia'; id: string };
/** guarda lo dibujado como guía, camino o muro (o corrige el que se había abierto) y devuelve su nombre */
export function guardarForma(o: { que: 'camino' | 'muro' | 'guia'; v: Vertice[]; cerrado: boolean; circ?: { c: Punto; r: number }; esp: number; ed?: Editando | null; despues: (p: Proyecto, z: PiezaTangente) => void }): { nombre: string } | { error: string } {
  const ed = o.ed?.que === o.que ? o.ed.id : null; let nombre = '', error = '';
  if (ed && o.que === 'muro') { const m = estado.proyecto.muros.find(x => x.id === ed), mot = m && motivoNoEditable(estado.proyecto, m, estado.contexto); if (mot) return { error: mot }; }
  estado.cambiar(p => {
    if (o.que === 'guia') {
      const gs = (p.guias ??= []), i = ed ? gs.findIndex(g => g.id === ed) : -1, c = { x: +o.circ!.c.x.toFixed(4), y: +o.circ!.c.y.toFixed(4) }, r = +o.circ!.r.toFixed(4), id = i >= 0 ? ed! : idGuia(gs);
      if (i >= 0) gs[i] = { ...gs[i], c, r } as Guia; else gs.push({ id, t: 'circulo', c, r } as Guia);
      nombre = `Guía ${id}`; o.despues(p, { t: 'guia', id }); return;
    }
    if (o.que === 'camino') {
      const k = ed ? p.caminos?.find(z => z.id === ed) : undefined; if (k) { k.v = o.v; k.cerrado = o.cerrado; nombre = k.nombre || k.id; o.despues(p, { t: 'camino', id: k.id }); return; }
      const usados = new Set((p.caminos ?? []).map(z => z.id)); let i = 1; while (usados.has(`c${i}`)) i++;
      nombre = `Camino ${i}`; (p.caminos ??= []).push({ id: `c${i}`, nombre, v: o.v, cerrado: o.cerrado }); o.despues(p, { t: 'camino', id: `c${i}` }); return;
    }
    const i = ed ? p.muros.findIndex(z => z.id === ed) : -1, rec = i >= 0 ? p.muros[i].receta : undefined;
    if (rec) { const n = muroDesdeReceta(p.muros[i], { v: o.v, cerrado: o.cerrado, e: o.esp, just: rec.just }); if ('error' in n) { error = n.error; return; } p.muros[i] = n; nombre = n.id; o.despues(p, { t: 'muro', id: n.id }); return; }
    const r = muroSobreCamino(p, { id: '', nombre: '', v: o.v, cerrado: o.cerrado }, o.esp, estado.contexto ?? undefined, 'eje'); if ('error' in r) { error = r.error; return; }
    nombre = r.id; o.despues(p, { t: 'muro', id: r.id }); estado.multi = { m: [], g: [] }; estado.grupoSel = null; estado.seleccion = r.id;
  });
  return error ? { error } : { nombre };
}
