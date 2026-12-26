/**
 * Manijas de lo elegido en la planta (distribución «Mesa de dibujo»): dos flechas que lo corren en una sola dirección y un
 * arco que lo gira, desde su centro. Al soltar queda hecho; Esc lo cancela. Con «Copiar», el original se queda.
 */
import type { Muro, Proyecto } from '../engine/modelo';
import { rectangulos, tipoDe } from '../engine/modelo';
import { aplicar, cajaSel, copiarCon, girarLibre, resolver, type Seleccion } from '../engine/colocar';
import { muroBloqueado, muroFijo } from '../engine/grupos';
import { puntosSilueta, type Punto } from '../engine/silueta';
import { estado } from './estado';
import type { Vista } from './colocar';

interface Api {
  svg: SVGSVGElement;
  el: <K extends keyof SVGElementTagNameMap>(tag: K, attrs?: Record<string, string | number>, txt?: string) => SVGElementTagNameMap[K];
  aMundo: (ev: PointerEvent) => Punto; ajustar: (v: number) => number; seleccion: () => Seleccion;
  mostrar: () => boolean; copiar: () => boolean; pedirDibujo: () => void; dibujar: () => void; mensaje: (t: string) => void;
  seguir: (foto: Muro[], movidos: Set<string>, soltar: boolean) => void;
}
type Eje = 'x' | 'y' | 'giro';
const f2 = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(2).replace('.', ',')}`;
const R0 = 16, R1 = 70, RA = 42;

export function montarManijas(api: Api) {
  const { svg, el } = api;
  let ar: { eje: Eje; id: number; sel: Seleccion; ids: Set<string>; foto: Muro[]; q0: Punto; c: Punto; px: { x: number; y: number }; d: number; movio: boolean } | null = null;

  /** lo elegido, si se puede mover: ni bloqueado ni fijo */
  const objetivo = (p: Proyecto): { sel: Seleccion; ids: Set<string> } | null => {
    const sel = api.seleccion(), { ids } = resolver(p, sel);
    return ids.size && !p.muros.some(m => ids.has(m.id) && (muroBloqueado(p, m) || muroFijo(p, m))) ? { sel, ids } : null;
  };
  const contornos = (m: Muro): Punto[][] => (m.perfil ? [puntosSilueta(m.perfil.v, 6).map(q => ({ x: m.x + q.x, y: m.y + q.y }))]
    : tipoDe(m) === 'tubo-circ' ? [Array.from({ length: 28 }, (_, i) => ({ x: m.x + (m.largo / 2) * Math.cos((i * Math.PI) / 14), y: m.y + (m.largo / 2) * Math.sin((i * Math.PI) / 14) }))]
      : rectangulos(m).map(r => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => ({ x: r.x + (a * r.ax) / 2, y: r.y + (b * r.ay) / 2 }))));

  function capa(v: Vista) {
    if (!ar && !api.mostrar()) return;
    const p = estado.proyecto, o = ar ?? objetivo(p); if (!o) return;
    const k = ar ? null : cajaSel(p, o.sel), c = ar ? { x: ar.c.x + (ar.eje === 'x' ? ar.d : 0), y: ar.c.y + (ar.eje === 'y' ? ar.d : 0) } : { x: k!.cx, y: k!.cy };
    const x = v.X(c.x), y = v.Y(c.y), g = el('g', { class: 'manijas' });
    if (ar?.eje === 'giro') {
      // cómo quedaría, en línea de trazos: se aplica al soltar
      const a = (ar.d * Math.PI) / 180, gir = (q: Punto) => ({ x: c.x + (q.x - c.x) * Math.cos(a) - (q.y - c.y) * Math.sin(a), y: c.y + (q.x - c.x) * Math.sin(a) + (q.y - c.y) * Math.cos(a) });
      p.muros.filter(m => ar!.ids.has(m.id)).forEach(m => contornos(m).forEach(ps => g.append(el('polygon', { class: 'fantasma', points: ps.map(gir).map(q => `${v.X(q.x).toFixed(1)},${v.Y(q.y).toFixed(1)}`).join(' ') }))));
    }
    const manija = (eje: Eje, cls: string, trazo: string, punta: string, ayuda: string) => {
      const m = el('g', { class: `manija ${cls}${ar?.eje === eje ? ' act' : ''}`, 'data-manija': eje });
      m.append(el('path', { class: 'hit', d: trazo }), el('path', { d: trazo }), el('path', { class: 'punta', d: punta }), el('title', {}, ayuda));
      m.addEventListener('pointerdown', e => empezar(eje, e as PointerEvent, c));
      g.append(m);
    };
    const q = RA * Math.SQRT1_2;
    manija('x', 'mx', `M${x + R0} ${y}H${x + R1 - 8}`, `M${x + R1} ${y}l-10 -5v10z`, 'Arrastrar: lo corre de costado, sin subir ni bajar');
    manija('y', 'my', `M${x} ${y - R0}V${y - R1 + 8}`, `M${x} ${y - R1}l-5 10h10z`, 'Arrastrar: lo corre hacia arriba o abajo, sin ir de costado');
    manija('giro', 'mg', `M${x + RA * 0.94} ${y - RA * 0.34}A${RA} ${RA} 0 0 0 ${x + RA * 0.34} ${y - RA * 0.94}`, `M${x + q - 4.5} ${y - q}a4.5 4.5 0 1 0 9 0a4.5 4.5 0 1 0 -9 0`, 'Arrastrar: lo gira de a 15° (con Mayúsculas, de a 1°)');
    if (ar?.movio) g.append(el('text', { x: x + (ar.eje === 'y' ? 14 : R1 + 8), y: y + (ar.eje === 'y' ? -R1 : 4), class: 'medida-manija' }, ar.eje === 'giro' ? `${ar.d > 0 ? '+' : ar.d < 0 ? '−' : ''}${Math.abs(ar.d)}°` : `${f2(ar.d)} m`));
    svg.append(g);
  }
  const empezar = (eje: Eje, ev: PointerEvent, c: Punto) => {
    if (ev.button !== 0 || ar) return;
    const o = objetivo(estado.proyecto); if (!o) return;
    ev.preventDefault(); ev.stopPropagation();
    ar = { eje, id: ev.pointerId, ...o, foto: structuredClone(estado.proyecto.muros), q0: api.aMundo(ev), c, px: { x: ev.clientX, y: ev.clientY }, d: 0, movio: false };
    try { svg.setPointerCapture(ev.pointerId); } catch { /* sintético */ }
  };
  const correr = (d: number, soltar: boolean) => {
    if (!ar || ar.eje === 'giro') return;
    const a = ar, dx = a.eje === 'x' ? d : 0, dy = a.eje === 'y' ? d : 0;
    estado.proyecto.muros.forEach(w => { const f = a.ids.has(w.id) && a.foto.find(m => m.id === w.id); if (f) { w.x = +(f.x + dx).toFixed(4); w.y = +(f.y + dy).toFixed(4); } });
    api.seguir(a.foto, a.ids, soltar);
  };
  const cancelar = () => { if (!ar) return false; if (ar.movio && ar.eje !== 'giro') estado.proyecto.muros = ar.foto; ar = null; api.dibujar(); return true; };
  svg.addEventListener('pointermove', ev => {
    if (!ar) return;
    if (ev.pointerId !== ar.id) return;
    ev.stopImmediatePropagation();
    if (!ar.movio && Math.hypot(ev.clientX - ar.px.x, ev.clientY - ar.px.y) < (ev.pointerType === 'mouse' ? 3 : 7)) return;
    ar.movio = true;
    const q = api.aMundo(ev);
    if (ar.eje === 'giro') {
      const ang = (u: Punto) => Math.atan2(u.y - ar!.c.y, u.x - ar!.c.x), paso = ev.shiftKey ? 1 : 15;
      let g = ((ang(q) - ang(ar.q0)) * 180) / Math.PI; g = ((g + 540) % 360) - 180;
      ar.d = Math.round(g / paso) * paso;
    } else { ar.d = api.ajustar(ar.eje === 'x' ? q.x - ar.q0.x : q.y - ar.q0.y); correr(ar.d, ev.altKey || api.copiar()); }
    api.pedirDibujo();
  }, true);
  const fin = (ev: PointerEvent) => {
    if (!ar || ev.pointerId !== ar.id) return;
    ev.stopImmediatePropagation();
    if (ev.type === 'pointercancel') { cancelar(); return; }
    const a = ar; ar = null;
    if (!a.movio || !a.d) { if (a.eje !== 'giro') estado.proyecto.muros = a.foto; api.dibujar(); return; }
    const cop = api.copiar(), sentido = a.eje === 'x' ? 'de costado' : 'en vertical';
    let err: string | null = null, conv = 0;
    const cuarto = a.eje === 'giro' && a.d % 90 === 0;
    const op = a.eje === 'giro' ? { t: 'girar' as const, c: a.c, q: ((((a.d / 90) % 4) + 4) % 4) as 1 | 2 | 3 } : { t: 'mover' as const, dx: a.eje === 'x' ? a.d : 0, dy: a.eje === 'y' ? a.d : 0 };
    if (cop) {
      if (a.eje !== 'giro') estado.proyecto.muros = a.foto;
      estado.cambiar(p => {
        const r = copiarCon(p, a.sel, estado.contexto, cuarto || a.eje !== 'giro' ? op : { t: 'mover', dx: 0, dy: 0 }, false);
        if ('error' in r) { err = r.error; return; }
        if (a.eje === 'giro' && !cuarto) { const g = girarLibre(p, r.copia, a.c, a.d); if ('error' in g) err = g.error; else conv = g.convertidos; }
      });
    } else if (a.eje !== 'giro') estado.cambiar();
    else estado.cambiar(p => { if (cuarto) err = aplicar(p, a.sel, op); else { const g = girarLibre(p, a.sel, a.c, a.d); if ('error' in g) err = g.error; else conv = g.convertidos; } });
    api.mensaje(err ?? `${cop ? 'Copia lista' : a.eje === 'giro' ? 'Girado' : 'Corrido'}: ${a.eje === 'giro' ? `${Math.abs(a.d)}° ${a.d > 0 ? 'a la izquierda' : 'a la derecha'}${conv ? ' (en diagonal queda como perfil)' : ''}` : `${f2(a.d)} m ${sentido}`}. Ctrl+Z deshace.`);
    estado.avisarPanel();
  };
  svg.addEventListener('pointerup', fin, true); svg.addEventListener('pointercancel', fin, true);
  // un segundo dedo (pellizco) o Esc: se arrepintió
  svg.addEventListener('pointerdown', ev => { if (ar && ev.pointerId !== ar.id) cancelar(); }, true);
  document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && cancelar()) { ev.preventDefault(); ev.stopImmediatePropagation(); api.mensaje('Se canceló: quedó como estaba.'); } }, true);
  return { capa, activa: () => !!ar };
}
