/**
 * «Suavizar» de la carta Tangentes (pedido del usuario, 25/12): se toca una curva y se ve su peine de curvatura, con una
 * marca donde salta. Se dice cuánto se puede correr y la curva nueva aparece encima antes de aplicarla. Las cuentas están
 * en engine/suavizar.ts.
 */
import { estado, fmt } from './estado';
import type { Punto, Vertice } from '../engine/silueta';
import { tramosDeContorno, type Curva } from '../engine/tangencias';
import { cambioArea, radioMinimo, suavizar, uniones, type Suave, type Union } from '../engine/suavizar';
import { elementoDe } from '../engine/seguirTangencias';
import { muroDesdeReceta, recetaEnPlanta } from '../engine/muroCamino';
import { motivoNoEditable } from '../engine/grupos';
import type { Vista } from './colocar';
import type { ApiTangentes } from './tangentes';
import { campo, mk, peine, segmento, tilde, type AyudaModo, type ModoTangentes } from './modoTg';

type Forma = { v: Vertice[]; cerrado: boolean; nombre: string };
export function montarSuavizar(api: ApiTangentes, h: AyudaModo): ModoTangentes {
  const { svg, el } = api;
  let activo = false, que: string | null = null, f: Forma | null = null, us: Union[] = [], cambiadas = new Map<number, boolean>(), r: Suave | { error: string } | null = null;
  const op = { modo: 'uniones' as 'uniones' | 'toda', tope: 0.1, quiebres: false, peine: true };
  let vista: Vista = { X: x => x, Y: y => y, escala: 1 }, cursor: Punto | null = null;

  const vaciar = () => { que = null; f = null; us = []; cambiadas = new Map(); r = null; };
  const refrescar = () => { h.armar(); api.dibujar(); };
  /** la forma de un elemento de la planta, o por qué no se puede */
  const formaDe = (e: string): Forma | string => {
    const p = estado.proyecto, id = e.slice(2);
    if (e === 'losa') return { v: api.contorno('losa'), cerrado: true, nombre: 'la losa' };
    if (e === 'carp') return { v: api.contorno('carpinteria'), cerrado: true, nombre: 'la carpintería' };
    if (e[0] === 'c') { const c = p.caminos?.find(x => x.id === id); return c ? { v: c.v as Vertice[], cerrado: c.cerrado, nombre: `«${c.nombre || c.id}»` } : 'Ese camino ya no está.'; }
    if (e[0] === 'm') { const m = p.muros.find(x => x.id === id), z = m && recetaEnPlanta(m); if (!m || !z) return 'Ese muro no sigue una curva. Tocá la losa, la carpintería, un camino o un muro hecho sobre una curva.'; return motivoNoEditable(p, m, estado.contexto) || { v: z.v as Vertice[], cerrado: z.cerrado, nombre: `el muro ${m.id}` }; }
    return e[0] === 'g' ? 'Las guías son rectas y círculos: ya son parejas. Tocá la losa, la carpintería, un camino o un muro curvo.' : 'Los huecos son poligonales. Tocá la losa, la carpintería, un camino o un muro curvo.';
  };
  const entra = (u: Union) => cambiadas.get(u.i) ?? (!u.quiebre || op.quiebres);
  const calcular = () => { r = f ? suavizar(f.v, f.cerrado, { modo: op.modo, tope: op.tope, cuales: entra }) : null; };
  const elegir = (e: string) => {
    const z = formaDe(e); if (typeof z === 'string') { api.mensaje(z); return; }
    vaciar(); que = e; f = z; us = uniones(z.v, z.cerrado); calcular(); refrescar(); api.mensaje(instr());
  };
  const instr = () => (!f ? 'Suavizar: tocá la losa, la carpintería, un camino o un muro curvo.' : us.length ? 'Las marcas son los lugares donde la curvatura salta (●) o la línea se quiebra (◆). Tocá una para que quede como está, o para sumarla.' : 'La curvatura ya es pareja en las uniones.');
  const aplicar = () => {
    if (!f || !que || !r) return; if ('error' in r) { api.mensaje(r.error); return; }
    const v = r.v, n = f.nombre, d = r.desvio, e = que, id = e.slice(2); let err = '';
    if (e === 'losa' || e === 'carp') { vaciar(); api.ponerContorno(e === 'losa' ? 'losa' : 'carpinteria', v); }
    else {
      estado.cambiar(p => {
        if (e[0] === 'c') { const c = p.caminos?.find(x => x.id === id); if (c) c.v = v; return; }
        const i = p.muros.findIndex(x => x.id === id), z = i >= 0 ? recetaEnPlanta(p.muros[i]) : null; if (!z) { err = 'Ese muro ya no está.'; return; }
        const q = muroDesdeReceta(p.muros[i], { ...z, v }); if ('error' in q) err = q.error; else p.muros[i] = q;
      });
      if (err) { api.mensaje(err); return; } vaciar();
    }
    refrescar(); api.mensaje(`${n[0].toUpperCase()}${n.slice(1)}: suavizada, se corrió hasta ${fmt(d * 100, 1)} cm. Ctrl+Z deshace.`);
  };

  const unionEn = (w: Punto, tipo: string): Union | null => us.map(u => ({ u, d: Math.hypot(u.p.x - w.x, u.p.y - w.y) * vista.escala })).filter(x => x.d < (tipo === 'touch' ? 24 : 12)).sort((a, b) => a.d - b.d)[0]?.u ?? null;
  const tocar = (ev: PointerEvent) => {
    const w = api.aMundo(ev), u = f ? unionEn(w, ev.pointerType) : null;
    if (u && (op.modo === 'uniones' || u.quiebre)) { cambiadas.set(u.i, !entra(u)); calcular(); refrescar(); return; }
    const c = h.bajo(w); if (!c) { api.mensaje(f ? instr() : 'Tocá sobre una curva: la losa, la carpintería, un camino o un muro curvo.'); return; }
    const e = elementoDe(c.curva.id); if (e !== que) elegir(e);
  };
  const tecla = (ev: KeyboardEvent): boolean => {
    if (ev.ctrlKey || ev.metaKey) return false;
    if (ev.key === 'Enter' && f && !(ev.target as HTMLElement).closest?.('button')) { aplicar(); return true; }
    if (ev.key === 'Escape' && f) { vaciar(); refrescar(); api.mensaje(instr()); return true; }
    return false;
  };

  function llenar(panel: HTMLElement) {
    panel.append(mk('p', instr(), 'col-instr'));
    if (!f) return;
    const s = us.filter(u => !u.quiebre).length, q = us.length - s, y = [s ? `${s} ${s === 1 ? 'salto' : 'saltos'} de curvatura` : '', q ? `${q} ${q === 1 ? 'quiebre' : 'quiebres'}` : ''].filter(Boolean).join(' y ');
    panel.append(mk('p', `${f.nombre[0].toUpperCase()}${f.nombre.slice(1)}: ${y || 'sin saltos ni quiebres'}.`, 'tg-punta'));
    panel.append(segmento('Qué se suaviza', [['uniones', 'Solo las uniones', 'Cambia alrededor de cada unión: los tramos rectos siguen rectos y los arcos, arcos'], ['toda', 'Toda la curva', 'Rehace la curva entera, pareja. Sirve para un contorno hecho a mano, con ondas']] as const, op.modo, k => { op.modo = k; calcular(); refrescar(); }, h.boton));
    const ran = mk('input'), pos = (v: number) => (Math.log(v / 0.005) / Math.log(400)) * 100; ran.type = 'range'; ran.min = '0'; ran.max = '100'; ran.step = '1'; ran.value = String(pos(op.tope)); ran.setAttribute('aria-label', 'Hasta cuánto se puede correr'); ran.className = 'tg-rango';
    const datos = mk('p', '', 'col-nota'), ok = h.boton('Aplicar', 'Enter', aplicar), entrada = campo('se corre hasta', op.tope, v => { op.tope = v; calcular(); refrescar(); }, { titulo: 'Lo más que la línea se puede apartar de donde está', min: 0.005, max: 5, unidad: 'm', ancho: 48, mensaje: api.mensaje });
    const poner = () => {
      const mal = !r || 'error' in r; ok.disabled = mal; datos.classList.toggle('tg-aviso', mal);
      if (!r) return; if ('error' in r) { datos.textContent = r.error; return; }
      const a = radioMinimo(f!.v, f!.cerrado), b = radioMinimo(r.v, f!.cerrado), R = (x: number) => (x > 500 ? 'recto' : `${fmt(x)} m`), dA = f!.cerrado ? cambioArea(f!.v, r.v) : 0;
      datos.textContent = `Se corre ${fmt(r.desvio * 100, 1)} cm. Radio más chico: ${R(a)} → ${R(b)}.${f!.cerrado ? ` Área: ${dA >= 0 ? '+' : '−'}${fmt(Math.abs(dA))} m².` : ''}`;
    };
    ran.addEventListener('input', () => { const v = 0.005 * 400 ** (+ran.value / 100); op.tope = +(v < 0.1 ? v.toFixed(3) : v.toFixed(2)); calcular(); entrada.querySelector('input')!.value = String(op.tope).replace('.', ','); poner(); api.pedirDibujo(); });
    panel.append(h.fila(entrada, ran));
    if (q) panel.append(tilde('redondear también los quiebres', op.quiebres, on => { op.quiebres = on; us.filter(u => u.quiebre).forEach(u => cambiadas.delete(u.i)); calcular(); refrescar(); }, 'Las esquinas pasan a ser curvas. Para elegir algunas, tocá sus marcas'));
    panel.append(tilde('ver el peine de curvatura', op.peine, on => { op.peine = on; refrescar(); }, 'Las rayas son más largas donde la curva dobla más. Un escalón es un salto'));
    panel.append(datos); poner(); ok.className = 'tg-poner';
    panel.append(h.fila(ok, h.boton('Otra curva', 'Esc', () => { vaciar(); refrescar(); })));
  }

  function capa(v: Vista, g: SVGElement, curva: (k: Curva, cls: string) => void) {
    vista = v; const { X, Y } = v, pinta = (z: Vertice[], cls: string) => curva({ id: '', nombre: '', de: 'camino', tramos: tramosDeContorno(z, f!.cerrado) }, cls);
    const t = cursor && h.bajo(cursor), e = t && elementoDe(t.curva.id);
    if (!f) { if (t && e) { h.curvas().filter(c => elementoDe(c.id) === e).forEach(c => curva(c, 'tg-curva sobre')); g.append(el('text', { x: X(cursor!.x) + 14, y: Y(cursor!.y) - 10, class: 'tg-medida' }, `suavizar ${t.curva.nombre}`)); } return; }
    const n = r && !('error' in r) ? r.v : null;
    if (op.peine) peine(g, el, v, [{ tramos: tramosDeContorno(n ?? f.v, f.cerrado) }]);
    pinta(f.v, n ? 'tg-sol' : 'tg-curva'); if (n) pinta(n, 'tg-sol elegida');
    us.forEach(u => { const x = X(u.p.x), y = Y(u.p.y), cls = `tg-union${entra(u) ? ' si' : ''}`; g.append(u.quiebre ? el('rect', { x: x - 5, y: y - 5, width: 10, height: 10, transform: `rotate(45 ${x} ${y})`, class: cls }) : el('circle', { cx: x, cy: y, r: 5, class: cls })); });
    const u = cursor && unionEn(cursor, 'mouse'); if (u) g.append(el('text', { x: X(u.p.x) + 12, y: Y(u.p.y) - 10, class: 'tg-medida' }, `${u.quiebre ? 'quiebre' : 'salto'}: ${entra(u) ? 'se suaviza' : 'queda como está'}`));
  }
  return {
    activo: () => activo, instr, llenar, capa, tocar, tecla, abajo: () => false, arriba: () => {}, soltarTodo: () => {}, arrastrando: () => false,
    mueve: ev => { if (ev.pointerType === 'touch') return; cursor = api.aMundo(ev); svg.style.cursor = f && unionEn(cursor, 'mouse') ? 'pointer' : ''; api.pedirDibujo(); },
    poner: on => { activo = on; vaciar(); cursor = null; if (!on) svg.style.cursor = ''; }, fuera: () => { cursor = null; },
    ponerAlDia: () => { if (!que) return; const z = formaDe(que); if (typeof z === 'string') { vaciar(); h.armar(); return; } if (JSON.stringify(z.v) === JSON.stringify(f!.v)) return; f = z; us = uniones(z.v, z.cerrado); cambiadas = new Map(); calcular(); h.armar(); },
  };
}
