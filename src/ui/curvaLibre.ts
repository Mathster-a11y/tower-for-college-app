/**
 * «Curva libre» de la carta Tangentes (pedido del usuario, 25/12): se tocan dos curvas y sale una Bézier tangente a las
 * dos. Se corrige con el mouse, el lápiz o el dedo y no pierde la tangencia: las puntas corren sobre su curva y sus
 * manijas solo cambian cuánto se estira. Con «misma curvatura», además no se nota dónde empieza. Un toque en la línea agrega un punto libre. Queda como camino, muro o borde, y
 * las que ya están guardadas se vuelven a abrir desde la carta.
 */
import { estado, fmt } from './estado';
import type { Proyecto } from '../engine/modelo';
import type { Vertice, Punto } from '../engine/silueta';
import { caminoSilueta } from '../engine/silueta';
import { muroSobreCamino, perfilSobreCamino } from '../engine/colocar';
import { muroDesdeReceta, recetaEnPlanta } from '../engine/muroCamino';
import { motivoNoEditable } from '../engine/grupos';
import { unirPieza, type Contacto, type Curva } from '../engine/tangencias';
import { cercaDe, curvaEntre, darVuelta, emparejar, enLado, enTrios, lados, medidas, mover, moverManija, nodos, partir, reapoyar, reconocer, sacar, verticesDe, type Cual, type CurvaLibre } from '../engine/curvaLibre';
import type { Vista } from './colocar';
import { atar, soltar, tangenciaDe, type PiezaTangente } from '../engine/seguirTangencias';
import { casillaSeguir, opSeguir, ponerSeguir } from './seguir';
import type { ApiTangentes } from './tangentes';
import { peine, tilde, type AyudaModo, type ModoTangentes } from './modoTg';

type Queda = 'camino' | 'muro' | 'borde';
type Agarre = { t: 'punto'; k: Cual } | { t: 'manija'; k: Cual; lado: 0 | 1 };
const num = (t: string) => { const v = parseFloat(t.replace(',', '.')); return isFinite(v) ? v : NaN; };

export function montarLibre(api: ApiTangentes, h: AyudaModo): ModoTangentes {
  const { svg, el } = api;
  let activo = false, primera: Contacto | null = null, c: CurvaLibre | null = null, sel: number | null = null, queda: Queda = 'camino', esp = 0.25;
  let editando: { que: 'camino' | 'muro'; id: string } | null = null, sigue = opSeguir.on, atras: CurvaLibre[] = [], adelante: CurvaLibre[] = [], esc = 0, verPeine = false, igualada = false;
  let vista: Vista = { X: x => x, Y: y => y, escala: 1 }, cursor: Punto | null = null, sobre: Agarre | null = null;
  let arr: { g: Agarre; base: CurvaLibre; x: number; y: number; movio: boolean } | null = null, radio: HTMLElement | null = null;

  const vaciar = () => { sigue = opSeguir.on; primera = null; c = null; sel = null; editando = null; igualada = false; atras = []; adelante = []; arr = null; sobre = null; };
  const cambio = (n: CurvaLibre) => { if (c) { atras.push(c); if (atras.length > 200) atras.shift(); } adelante = []; c = n; esc = 0; };
  const refrescar = () => { h.armar(); api.dibujar(); };
  const nombre = (k: Contacto) => h.a(k.curva.nombre);
  const instr = () => (!c ? (primera ? 'Curva libre: tocá la segunda curva, donde querés que llegue.' : 'Curva libre: tocá la primera curva, donde querés que salga.')
    : 'Arrastrá las puntas (corren sobre su curva) o las manijas (cambian cuánto se estira). Tocá la línea para agregar un punto libre.');

  // ---------------------------------------------------------------- las que ya están guardadas
  const guardadas = (): { que: 'camino' | 'muro'; id: string; nombre: string; r: NonNullable<ReturnType<typeof reconocer>> }[] => {
    const cu = h.curvas(), p = estado.proyecto;
    const cam = (p.caminos ?? []).flatMap(k => { const r = k.v.some(q => q.c1) ? reconocer(k.v as Vertice[], k.cerrado, cu.filter(z => !z.id.startsWith(`c:${k.id}:`))) : null; return r ? [{ que: 'camino' as const, id: k.id, nombre: k.nombre || k.id, r }] : []; });
    const mur = api.muros().flatMap(m => { const z = m.receta?.v.some(q => q.c1) ? recetaEnPlanta(m) : null, r = z ? reconocer(z.v as Vertice[], z.cerrado, cu.filter(k => !k.id.startsWith(`m:${m.id}:`))) : null; return r ? [{ que: 'muro' as const, id: m.id, nombre: m.id, r }] : []; });
    return [...cam, ...mur];
  };
  const abrirGuardada = (g: ReturnType<typeof guardadas>[number]) => {
    if (g.que === 'muro') { const m = estado.proyecto.muros.find(x => x.id === g.id), mot = m && motivoNoEditable(estado.proyecto, m, estado.contexto); if (mot) { api.mensaje(mot); return; } esp = m?.receta?.e ?? esp; }
    vaciar(); c = g.r.c; editando = { que: g.que, id: g.id }; queda = g.que; sigue = !!tangenciaDe(estado.proyecto, { t: g.que, id: g.id }); refrescar();
    api.mensaje(g.r.corrida ? `${g.nombre}: sus puntas ya no llegaban tangentes. Ahora sí; «Guardar» lo deja así.` : `${g.nombre}: corregila y tocá «Guardar».`);
  };

  // ---------------------------------------------------------------- cómo queda
  const bordeDe = () => { const x = c?.a.c.curva.de, y = c?.b.c.curva.de; return x === y && (x === 'losa' || x === 'carpinteria') ? x : null; };
  const conBorde = (): Vertice[] | string => { const de = bordeDe(); if (!c || !de) return 'Las dos puntas tienen que estar en el borde de la losa, o las dos en la carpintería'; const r = unirPieza(api.contorno(de), c.a.c, c.b.c, [{ v: verticesDe(c), sa: c.a.s, sb: c.b.s }]); return 'error' in r ? 'Así el borde quedaría con una punta o se cruzaría. Da vuelta una de las salidas' : r[0]; };
  const problema = (): string | null => { if (!c) return null; if (queda === 'borde') { const r = conBorde(); return typeof r === 'string' ? r : null; } if (queda === 'muro') { const r = perfilSobreCamino({ v: verticesDe(c), cerrado: false }, esp); return 'error' in r ? r.error.replace(/\.$/, '') : null; } return null; };
  const guardar = () => {
    if (!c) return;
    const mal = problema(), v = verticesDe(c), ed = editando; if (mal) { api.mensaje(`${mal}.`); return; }
    if (queda === 'borde') { const de = bordeDe()!, r = conBorde() as Vertice[]; vaciar(); api.ponerContorno(de, r); api.mensaje(`La curva ya es parte del borde de ${de === 'losa' ? 'la losa' : 'la carpintería'}, sin quiebres.`); refrescar(); return; }
    let err = '', hecho = '', noSigue = '';
    const cc = c, seguir = (p: Proyecto, z: PiezaTangente) => { if (!sigue) { soltar(p, z); return; } const e = atar(p, api.nivel(), z, 'libre', [cc.a, cc.b].map(q => ({ k: 'tangente', a: q.c.curva.id, en: q.c.p, ...(q.g2 ? { g2: true } : {}) }))); if (e) noSigue = ` No va a seguir a sus curvas: ${e}.`; };
    estado.cambiar(p => {
      if (queda === 'camino') {
        const k = ed?.que === 'camino' ? p.caminos?.find(z => z.id === ed.id) : undefined;
        if (k) { k.v = v; hecho = k.nombre; seguir(p, { t: 'camino', id: k.id }); return; }
        const usados = new Set((p.caminos ?? []).map(z => z.id)); let i = 1; while (usados.has(`c${i}`)) i++;
        hecho = `Camino ${i}`; (p.caminos ??= []).push({ id: `c${i}`, nombre: hecho, v, cerrado: false }); seguir(p, { t: 'camino', id: `c${i}` }); return;
      }
      const i = ed?.que === 'muro' ? p.muros.findIndex(z => z.id === ed.id) : -1, rec = i >= 0 ? p.muros[i].receta : undefined;
      if (rec) { const n = muroDesdeReceta(p.muros[i], { v, cerrado: false, e: esp, just: rec.just }); if ('error' in n) { err = n.error; return; } p.muros[i] = n; hecho = n.id; seguir(p, { t: 'muro', id: n.id }); return; }
      const r = muroSobreCamino(p, { id: '', nombre: '', v, cerrado: false }, esp, estado.contexto ?? undefined, 'eje'); if ('error' in r) { err = r.error; return; }
      hecho = r.id; seguir(p, { t: 'muro', id: r.id }); estado.multi = { m: [], g: [] }; estado.grupoSel = null; estado.seleccion = r.id;
    });
    if (err) { api.mensaje(err); return; }
    vaciar(); refrescar();
    api.mensaje(`${hecho}: ${ed ? 'corregida' : 'lista'}, ${cc.a.g2 && cc.b.g2 ? 'con la misma curvatura' : 'tangente'} en las dos puntas. Para corregirla otra vez, elegila en esta carta.${noSigue}`);
  };
  /** «misma curvatura» en una punta, o solo tangente. Si todavía no se corrigió nada a mano, acomoda las manijas */
  const igualar = (k: 'a' | 'b') => {
    if (!c) return; const on = !c[k].g2, limpia = !atras.length && !c.m.length && !editando, n: CurvaLibre = { ...c, [k]: { ...c[k], g2: on } };
    if (!on) delete n[k].g2; cambio(limpia || (igualada && !c.m.length) ? emparejar(n) : n); igualada = limpia || igualada; if (on) verPeine = true; refrescar();
    api.mensaje(on ? `Ahora ${k === 'a' ? 'sale' : 'llega'} con la misma curvatura que ${c[k].c.curva.nombre}: el peine no tiene escalón en esa punta.${medidas(c).rMin < 0.5 * medidas(n).rMin || medidas(c).rMin < 1.5 ? ' Si dobla muy cerrada, probá darla vuelta (⇄) o correr la punta.' : ''}` : 'Otra vez solo tangente: la curvatura puede saltar en esa punta.');
  };
  const deshacer = (reh: boolean) => { const q = (reh ? adelante : atras).pop(); if (!q || !c) { api.mensaje(reh ? 'Nada para rehacer en la curva.' : 'Nada para deshacer en la curva.'); return; } (reh ? atras : adelante).push(c); c = q; if (sel !== null && sel >= c.m.length) sel = null; refrescar(); };

  // ---------------------------------------------------------------- punteros
  /** dónde está cada cosa que se agarra (las manijas de las puntas siempre; las de los puntos libres, con el punto elegido) */
  const agarres = (): { g: Agarre; p: Punto; de: Punto }[] => {
    if (!c) return [];
    const n = nodos(c), u = n.length - 1, k = (i: number): Cual => (i === 0 ? 'a' : i === u ? 'b' : i - 1), man = (i: number, lado: 0 | 1) => { const q = n[i], l = lado ? q.l1 : -q.l0; return { g: { t: 'manija' as const, k: k(i), lado }, p: { x: q.p.x + q.u.x * l, y: q.p.y + q.u.y * l }, de: q.p }; };
    return [...n.map((q, i) => ({ g: { t: 'punto' as const, k: k(i) }, p: q.p, de: q.p })), man(0, 1), man(u, 0), ...(sel !== null && c.m[sel] ? [man(sel + 1, 0), man(sel + 1, 1)] : [])];
  };
  const tocado = (w: Punto, tipo: string): Agarre | null => agarres().map(x => ({ g: x.g, d: Math.hypot(x.p.x - w.x, x.p.y - w.y) * vista.escala })).filter(x => x.d < (tipo === 'touch' ? 24 : 12)).sort((x, y) => x.d - y.d)[0]?.g ?? null;
  const soltarTodo = () => { if (arr) { c = arr.base; arr = null; api.dibujar(); } };
  /** devuelve true si agarró algo (el toque ya no cuenta como toque) */
  const abajo = (ev: PointerEvent): boolean => {
    if (!c) return false;
    const g = tocado(api.aMundo(ev), ev.pointerType); if (!g) return false;
    ev.preventDefault(); ev.stopImmediatePropagation();
    arr = { g, base: c, x: ev.clientX, y: ev.clientY, movio: false };
    try { svg.setPointerCapture(ev.pointerId); } catch { /* sintético */ }
    return true;
  };
  const mueve = (ev: PointerEvent) => {
    const w = api.aMundo(ev);
    if (!arr) { if (ev.pointerType === 'touch') return; cursor = w; sobre = tocado(w, ev.pointerType); svg.style.cursor = sobre ? 'move' : ''; api.pedirDibujo(); return; }
    if (!arr.movio && Math.hypot(ev.clientX - arr.x, ev.clientY - arr.y) < (ev.pointerType === 'mouse' ? 3 : 7)) return;
    arr.movio = true; cursor = null;
    const { g, base } = arr;
    // el punto libre usa el imán de la planta (Alt: suelto); las puntas van por su curva y las manijas por la tangente
    c = g.t === 'manija' ? moverManija(base, g.k, g.lado, w) : mover(base, g.k, typeof g.k === 'number' && !ev.altKey ? api.pegar(ev).p : w);
    if (radio) radio.textContent = datos();
    api.pedirDibujo();
  };
  const arriba = (ev: PointerEvent) => {
    if (!arr) return;
    const a = arr; arr = null;
    if (ev.type === 'pointercancel') { c = a.base; refrescar(); return; }
    // un toque sobre la línea, aunque caiga al lado de una manija, es para la línea
    if (!a.movio && a.g.t === 'manija' && c && cercaDe(c, api.aMundo(ev)).d * vista.escala < (ev.pointerType === 'touch' ? 14 : 6)) { tocar(ev); return; }
    if (a.movio) { const n = c!; c = a.base; cambio(n); igualada = false; if (typeof a.g.k === 'number') sel = a.g.k; } else if (a.g.t === 'punto') sel = typeof a.g.k === 'number' && a.g.k !== sel ? a.g.k : null;
    refrescar();
  };
  /** un toque sin arrastrar */
  const tocar = (ev: PointerEvent) => {
    const w = api.aMundo(ev);
    if (c) {
      const z = cercaDe(c, w);
      if (z.d * vista.escala > (ev.pointerType === 'touch' ? 20 : 10)) { if (sel !== null) { sel = null; refrescar(); } else api.mensaje(instr()); return; }
      if (c.m.length >= 10) { api.mensaje('Ya tiene diez puntos libres. Borrá alguno o arrastrá los que están.'); return; }
      const casi = enTrios(c); cambio(partir(c, z.i, z.t)); sel = z.i; refrescar(); api.mensaje(`Punto agregado: la forma ${casi ? 'casi ' : ''}no cambió. Arrastralo, o girá su dirección con las manijas.`); return;
    }
    const t = h.bajo(w);
    if (!t) { api.mensaje(primera ? 'Tocá sobre la segunda curva.' : 'Tocá sobre una curva: losa, carpintería, muro, camino o guía.'); return; }
    if (!primera) { primera = t; refrescar(); api.mensaje(instr()); return; }
    const n = curvaEntre(primera, t);
    if (!n) { api.mensaje('Los dos lugares están pegados. Tocá más lejos.'); return; }
    c = n; primera = null; atras = []; adelante = []; if (queda === 'borde' && !bordeDe()) queda = 'camino'; refrescar(); api.mensaje(`Curva tangente ${nombre(c.a.c)} y ${nombre(c.b.c)}. ${instr()}`);
  };
  const borrarPunto = () => { if (c && sel !== null) { cambio(sacar(c, sel)); sel = null; refrescar(); } };
  /** devuelve true si la tecla era para la curva */
  const tecla = (ev: KeyboardEvent): boolean => {
    if ((ev.ctrlKey || ev.metaKey) && /^[zy]$/i.test(ev.key) && c && (atras.length || adelante.length)) { deshacer(ev.key.toLowerCase() === 'y' || ev.shiftKey); return true; }
    if (ev.ctrlKey || ev.metaKey) return false;
    if (ev.key === 'Enter' && c && !(ev.target as HTMLElement).closest?.('button')) { guardar(); return true; }
    if ((ev.key === 'Delete' || ev.key === 'Backspace') && sel !== null) { borrarPunto(); return true; }
    if (ev.key !== 'Escape') return false;
    if (arr) { soltarTodo(); return true; }
    if (sel !== null) { sel = null; refrescar(); return true; }
    if (c && atras.length && Date.now() - esc > 4000) { esc = Date.now(); api.mensaje('Esc otra vez descarta la curva. «Guardar» la deja.'); return true; }
    if (c || primera) { vaciar(); refrescar(); api.mensaje(instr()); return true; }
    return false;
  };

  // ---------------------------------------------------------------- carta
  const datos = () => { if (!c) return ''; const m = medidas(c); return `Largo ${fmt(m.L)} m · radio más chico ${m.rMin > 500 ? 'casi recta' : `${fmt(m.rMin)} m`}`; };
  const mk = <K extends keyof HTMLElementTagNameMap>(t: K, txt = '', cls = '') => { const e = document.createElement(t); if (txt) e.textContent = txt; if (cls) e.className = cls; return e; };
  const campo = (etq: string, val: number, f: (v: number) => void, titulo: string) => { const l = mk('label', '', 'col-campo'), i = mk('input'); i.type = 'text'; i.inputMode = 'decimal'; i.style.width = '52px'; i.value = String(+val.toFixed(2)).replace('.', ','); l.title = titulo; i.addEventListener('change', () => { const v = num(i.value); if (v >= 0.05 && v <= 500) f(v); else { api.mensaje('Escribí un largo entre 0,05 y 500 m.'); i.value = String(+val.toFixed(2)).replace('.', ','); } }); l.append(etq, i, 'm'); return l; };
  function llenar(panel: HTMLElement) {
    radio = null;
    if (!c) {
      const n = primera ? 1 : 0, cont = mk('div', '', 'tg-cuenta'), pips = mk('span', '', 'tg-pips'); pips.setAttribute('aria-hidden', 'true'); for (let i = 0; i < 2; i++) pips.append(mk('i', '', i < n ? 'lleno' : ''));
      cont.append(pips, mk('span', n ? 'falta 1 curva' : 'faltan 2 curvas')); panel.append(cont);
      if (primera) { const l = mk('ul', '', 'tg-lista'), li = mk('li'); li.append(mk('span', `sale tangente ${nombre(primera)}`), Object.assign(h.boton('✕', 'Sacar', () => { vaciar(); refrescar(); }), { className: 'tg-sacar', ariaLabel: 'Sacar la primera curva' })); l.append(li); panel.append(l); }
      panel.append(mk('p', instr(), 'col-instr'));
      const gs = primera ? [] : guardadas().slice(0, 8);
      if (gs.length) panel.append(mk('div', 'Corregir una que ya está', 'col-sub'), h.fila(...gs.map(g => h.boton(g.r.corrida ? `${g.nombre} ⚠` : g.nombre, g.r.corrida ? 'Sus puntas no llegan justo tangentes (cambió la curva donde apoyan): la abre y las acomoda' : 'La abre para corregirla sin perder la tangencia', () => abrirGuardada(g)))));
      return;
    }
    panel.append(mk('p', instr(), 'col-instr'));
    ([['a', 'Sale tangente'], ['b', 'Llega tangente']] as const).forEach(([k, t]) => panel.append(h.fila(mk('span', `${t} ${nombre(c![k].c)}`, 'tg-punta'), campo('manija', c![k].l, v => { cambio({ ...c!, [k]: { ...c![k], l: v } }); refrescar(); }, 'Cuánto sigue pegada a la tangente antes de doblar'), h.boton('⇄', 'Dar vuelta: sale para el otro lado, siempre tangente', () => { cambio(darVuelta(c!, k)); refrescar(); }),
      h.boton('misma curvatura', 'Misma curvatura: además de tangente, ahí dobla igual que la curva de apoyo. No se nota la unión en un vidrio ni en una baranda', () => igualar(k), !!c![k].g2))));
    panel.append(h.fila(h.boton('Emparejar', 'Busca las manijas con las que la curva dobla más pareja', () => { cambio(emparejar(c!)); refrescar(); }), tilde('ver curvatura', verPeine, on => { verPeine = on; refrescar(); }, 'Peine de curvatura: rayas más largas donde dobla más. Un escalón en la unión es un salto de curvatura')));
    if (sel !== null && c.m[sel]) panel.append(h.fila(mk('span', `Punto libre ${sel + 1}`), h.boton('Borrar punto', 'Supr', borrarPunto)));
    radio = mk('p', datos(), 'col-nota'); panel.append(radio);
    if (!editando) {
      panel.append(mk('div', 'Queda como', 'col-sub'));
      const s = mk('div', '', 'seg seg-chico tg-queda'); s.setAttribute('role', 'group'); s.setAttribute('aria-label', 'Queda como');
      ([['camino', 'Camino', 'Una línea para muros, columnas o matrices sobre ella'], ['muro', 'Muro', 'Un muro curvo con espesor'], ['borde', 'Borde', 'Pasa a ser parte del borde de la losa o de la carpintería: reemplaza lo que hay entre las dos puntas']] as const).forEach(([k, t, ti]) => { const no = k === 'borde' && !bordeDe(), b = h.boton(t, ti, () => { queda = k; refrescar(); }, queda === k); if (no) b.classList.add('tg-no'); s.append(b); });
      panel.append(s);
    }
    const mal = problema(); if (mal) panel.append(mk('p', `${mal}.`, 'col-nota tg-aviso'));
    if (queda === 'muro') panel.append(h.fila(campo('espesor', esp, v => { if (v <= 3) esp = v; else api.mensaje('El espesor va de 0,05 a 3 m.'); refrescar(); }, 'Espesor del muro')));
    if (queda !== 'borde') panel.append(casillaSeguir(sigue, on => { sigue = on; if (!editando) ponerSeguir(on); }));
    const ok = h.boton('Guardar', 'Enter', guardar); ok.className = 'tg-poner'; ok.disabled = !!mal;
    const z = h.boton('↶', 'Deshacer (Ctrl+Z)', () => deshacer(false)), y = h.boton('↷', 'Rehacer (Ctrl+Y)', () => deshacer(true)); z.setAttribute('aria-label', 'Deshacer'); y.setAttribute('aria-label', 'Rehacer'); z.disabled = !atras.length; y.disabled = !adelante.length;
    panel.append(h.fila(ok, z, y, h.boton(editando ? 'Cancelar' : 'De nuevo', editando ? 'Deja la curva como estaba' : 'Descarta la curva y empieza otra', () => { vaciar(); refrescar(); })));
  }

  // ---------------------------------------------------------------- dibujo
  function capa(v: Vista, g: SVGElement, curva: (k: Curva, cls: string) => void) {
    vista = v; const { X, Y } = v;
    if (!c) {
      if (primera) { curva(primera.curva, 'tg-curva'); g.append(el('circle', { cx: X(primera.p.x), cy: Y(primera.p.y), r: 5, class: 'tg-punto fijo' })); }
      const t = cursor && h.bajo(cursor); if (!t) return;
      curva(t.curva, 'tg-curva sobre');
      const n = primera && curvaEntre(primera, t); if (n) curva({ id: '', nombre: '', de: 'camino', tramos: lados(n).map((p, lado) => ({ lado, k: 'bez' as const, p })) }, 'tg-sol previa');
      g.append(el('circle', { cx: X(t.p.x), cy: Y(t.p.y), r: 4, class: 'cursor-colocar' }), el('text', { x: X(cursor!.x) + 14, y: Y(cursor!.y) - 10, class: 'tg-medida' }, `${primera ? 'llega' : 'sale'} tangente ${nombre(t)}`)); return;
    }
    curva(c.a.c.curva, 'tg-curva'); curva(c.b.c.curva, 'tg-curva');
    if (queda === 'muro') { const pf = perfilSobreCamino({ v: verticesDe(c), cerrado: false }, esp); if (!('error' in pf)) g.append(el('path', { d: caminoSilueta(pf.v as Vertice[], X, Y), class: 'curva-muro' })); }
    if (queda === 'borde' && !arr) { const r = conBorde(); if (typeof r !== 'string') g.append(el('path', { d: caminoSilueta(r, X, Y), class: 'tg-borde-nuevo' })); }
    const propios = lados(c).map((p, lado) => ({ lado, k: 'bez' as const, p }));
    if (verPeine) { const r = medidas(c).L * 0.45; peine(g, el, v, [{ tramos: propios }, { tramos: c.a.c.curva.tramos, cerca: [{ p: c.a.c.p, r }] }, { tramos: c.b.c.curva.tramos, cerca: [{ p: c.b.c.p, r }] }]); }
    curva({ id: '', nombre: '', de: 'camino', tramos: propios }, 'tg-sol elegida');
    // con el mouse sobre la línea: dónde caería el punto nuevo
    if (cursor && !sobre && !arr) { const z = cercaDe(c, cursor); if (z.d * v.escala < 10) { const { p } = enLado(c, z.i, z.t); g.append(el('circle', { cx: X(p.x), cy: Y(p.y), r: 4, class: 'cursor-colocar' })); } }
    const q = agarres(); q.filter(x => x.g.t === 'manija').forEach(x => g.append(el('line', { x1: X(x.de.x), y1: Y(x.de.y), x2: X(x.p.x), y2: Y(x.p.y), class: 'tg-manija-lin' })));
    q.forEach(x => { const s = JSON.stringify(sobre ?? arr?.g) === JSON.stringify(x.g) ? ' sobre' : ''; g.append(x.g.t === 'manija' ? el('rect', { x: X(x.p.x) - 5, y: Y(x.p.y) - 5, width: 10, height: 10, transform: `rotate(45 ${X(x.p.x)} ${Y(x.p.y)})`, class: 'tg-manija' + s }) : el('circle', { cx: X(x.p.x), cy: Y(x.p.y), r: typeof x.g.k === 'number' ? 5.5 : 7, class: (typeof x.g.k === 'number' ? 'tg-medio' + (x.g.k === sel ? ' sel' : '') : 'tg-punto fijo') + s })); });
  }
  return {
    activo: () => activo, instr, llenar, capa, abajo, mueve, arriba, tocar, tecla, soltarTodo, arrastrando: () => !!arr,
    poner: (on: boolean) => { activo = on; vaciar(); cursor = null; if (!on) svg.style.cursor = ''; },
    fuera: () => { cursor = null; sobre = null; },
    /** cambió el proyecto o el nivel: la curva sigue a las de apoyo; si alguna ya no está, se suelta */
    ponerAlDia: (cu: Curva[]) => {
      if (primera) { const z = cu.find(k => k.id === primera!.curva.id); if (!z) primera = null; else primera = { ...primera, curva: z, ...(JSON.stringify(z.tramos) === JSON.stringify(primera.curva.tramos) ? {} : h.bajo(primera.p) ?? {}) }; }
      if (c && !arr) { const mismas = [c.a, c.b].every(e => { const z = cu.find(k => k.id === e.c.curva.id); return z && JSON.stringify(z.tramos) === JSON.stringify(e.c.curva.tramos); }); if (!mismas) { const n = reapoyar(c, cu); if (n) c = n; else { vaciar(); api.mensaje('Una de las curvas de apoyo ya no está: empezá la curva de nuevo.'); } atras = []; adelante = []; h.armar(); } }
    },
  };
}
