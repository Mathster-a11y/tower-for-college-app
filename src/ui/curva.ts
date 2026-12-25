/**
 * Herramienta «Curva» (pedido del usuario, 25/12): se marcan puntos en la planta (o sobre la foto de un plano) y el camino
 * que pasa por todos se traza en vivo. Un toque en un punto lo cambia entre curva y vértice; un toque en el camino agrega
 * un punto ahí; arrastrar corrige. Al terminar se elige qué es: losa, carpintería, muro con espesor, vacío o camino.
 * También abre lo que ya está hecho (la losa, la carpintería o el camino de un muro) para corregirlo igual.
 */
import { marcaIman, type ImanTangente } from './imanTangente';
import { estado, fmt } from './estado';
import type { ApiPlanta, Vista } from './colocar';
import { largoCamino, muroSobreCamino, perfilSobreCamino, type Justificacion } from '../engine/colocar';
import { agregarEn, cerrarEnEspejo, ladoCercano, ladosEnPuntos, moverManija, moverPunto, puntosDesde, sacarPunto, soltarLados, trazarPuntos, type PuntoCamino } from '../engine/caminoPuntos';
import { areaSilueta, caminoSilueta, puntosSilueta, type Punto, type Vertice } from '../engine/silueta';
import { antihorario, seCruza } from '../engine/losas';
import { muroDesdeReceta, recetaEnPlanta } from '../engine/muroCamino';
import { nuevoArtefacto } from '../engine/artefactos';
import { motivoNoEditable } from '../engine/grupos';

export type QueEs = 'losa' | 'carpinteria' | 'muro' | 'vacio' | 'camino';
export interface ApiCurva extends ApiPlanta {
  /** nombre del nivel que se ve */
  nivel: () => string;
  /** hay más de un nivel con losa propia (si no, la primera losa vale para todos) */
  otrasLosas: () => boolean;
  /** el cartel de indicaciones está prendido (si no, la carta las repite) */
  indicaciones: () => boolean;
  /** el contorno que tiene ahora la losa o la carpintería del nivel que se ve */
  contornoDe: (q: 'losa' | 'carpinteria') => Vertice[];
  ponerLosa: (v: Vertice[], todos: boolean) => void;
  ponerCarpinteria: (v: Vertice[]) => void;
}

const NOMBRE: Record<QueEs, string> = { losa: 'Losa', carpinteria: 'Carpintería', muro: 'Muro', vacio: 'Vacío', camino: 'Camino' };
const AYUDA: Record<QueEs, string> = {
  losa: 'El borde de la losa de este piso (o de todos)', carpinteria: 'El contorno de la carpintería de este piso', muro: 'Un muro con espesor que sigue la curva, abierto o cerrado (un anillo)',
  vacio: 'Un hueco en las losas (patio, doble altura) con esta forma, en todos los pisos', camino: 'Una línea para repetir columnas u otras piezas a lo largo («Colocar» → matriz sobre un camino)',
};
const num = (t: string) => { const v = parseFloat(t.replace(',', '.')); return isFinite(v) ? v : NaN; };
const dist = (a: Punto, b: Punto) => Math.hypot(a.x - b.x, a.y - b.y);

export function montarCurva(api: ApiCurva) {
  const { svg, el } = api;
  let activo = false, ps: PuntoCamino[] = [], cerrado = false, que: QueEs = 'losa', sel: number | null = null;
  /** lo que se está corrigiendo (vacío: algo nuevo) */
  let editando: { que: 'losa' | 'carpinteria' } | { que: 'muro'; id: string } | null = null;
  const op = { nuevo: 'curva' as 'curva' | 'vertice', arcos: true, todos: false, e: 0.25, just: 'eje' as Justificacion };
  let v: Vertice[] = [], arcos: ReturnType<typeof trazarPuntos>['arcos'] = [];
  let tgCursor: { m: ImanTangente; u: Punto } | null = null;
  let cursor: Punto | null = null, sobre: Toque | null = null, vista: Vista = { X: x => x, Y: y => y, escala: 1 };
  let atras: { ps: PuntoCamino[]; cerrado: boolean }[] = [], adelante: typeof atras = [];
  let arr: { t: 'punto' | 'c1' | 'c2'; i: number; base: PuntoCamino[]; sx: number; sy: number; movio: boolean; nuevo: boolean } | null = null;
  let trabajando = false, escDescarta = 0, nivelPanel = '';
  type Toque = { t: 'punto' | 'c1' | 'c2' | 'camino'; i: number };

  const clon = () => ({ ps: JSON.parse(JSON.stringify(ps)) as PuntoCamino[], cerrado });
  const guardar = () => { atras.push(clon()); if (atras.length > 200) atras.shift(); adelante = []; };
  const trazar = () => { ({ v, arcos } = trazarPuntos(ps, { cerrado, arcos: op.arcos })); };
  const refrescar = () => { trazar(); armar(); api.dibujar(); };
  const deshacer = (reh = false) => {
    const q = (reh ? adelante : atras).pop();
    if (!q) { api.mensaje(reh ? 'Nada para rehacer en la curva.' : 'Nada para deshacer en la curva.'); return; }
    (reh ? atras : adelante).push(clon()); ({ ps, cerrado } = q); sel = null; refrescar();
  };
  const tipoNuevo = () => (op.nuevo === 'vertice' ? { v: true } : {});

  // ---------------------------------------------------------------- botón de la barra
  const bCurva = document.createElement('button'); bCurva.type = 'button'; bCurva.textContent = 'Curva';
  bCurva.title = 'Marcá puntos (por ejemplo, sobre la foto de una planta) y la curva pasa por todos. Cada punto es de curva o vértice; al terminar elegís si es losa, carpintería, muro, vacío o camino.';
  bCurva.setAttribute('aria-pressed', 'false');

  // ---------------------------------------------------------------- abrir y cerrar
  function abrir(q: QueEs, ed: typeof editando = null, desde?: { v: Vertice[]; cerrado: boolean }) {
    api.activar(true);
    activo = true; que = q; editando = ed; sel = null; cursor = null; sobre = null; arr = null; atras = []; adelante = []; trabajando = false;
    ps = desde ? puntosDesde(desde.v, desde.cerrado) : []; cerrado = !!desde?.cerrado;
    // un contorno hecho con lados que son arcos conserva sus arcos (van fijos); el tilde solo decide los tramos nuevos
    svg.classList.add('trazando-curva'); svg.parentElement?.classList.add('con-contorno');
    bCurva.setAttribute('aria-pressed', 'true');
    panel.classList.remove('plegado');
    refrescar(); api.mensaje(instr());
  }
  const nueva = (q?: QueEs) => abrir(q ?? que);
  function editarContorno(q: 'losa' | 'carpinteria') { abrir(q, { que: q }, { v: api.contornoDe(q), cerrado: true }); }
  /** abre el camino de un muro curvo (los que tienen receta) */
  function editarMuro(id: string): boolean {
    const m = estado.proyecto.muros.find(x => x.id === id), r = m && recetaEnPlanta(m);
    if (!m || !r) return false;
    const mot = motivoNoEditable(estado.proyecto, m, estado.contexto);
    if (mot) { api.mensaje(mot); return false; }
    op.e = r.e; op.just = r.just;
    abrir('muro', { que: 'muro', id }, { v: r.v as Vertice[], cerrado: r.cerrado });
    return true;
  }
  function cerrar(activar = true) {
    if (!activo) return;
    activo = false; ps = []; v = []; arcos = []; arr = null; editando = null; panel.hidden = true;
    svg.classList.remove('trazando-curva'); svg.parentElement?.classList.remove('con-contorno'); bCurva.setAttribute('aria-pressed', 'false');
    if (activar) api.activar(false);
    api.dibujar();
  }

  // ---------------------------------------------------------------- guardar
  const minimo = () => (que === 'muro' || que === 'camino' ? 2 : 3);
  /** lo que falta o está mal para poder guardar (null: se puede) */
  function problema(): string | null {
    const cerr = cerrado || que === 'losa' || que === 'carpinteria' || que === 'vacio';
    if (ps.length < minimo()) return `Faltan puntos: ${NOMBRE[que].toLowerCase()} necesita al menos ${minimo()}.`;
    const w = cerr && !cerrado ? trazarPuntos(ps, { cerrado: true, arcos: op.arcos }).v : v;
    if (cerr && seCruza(puntosSilueta(w, 10).filter((q, i, a) => dist(q, a[(i + 1) % a.length]) > 1e-4) as Vertice[])) return 'La línea se cruza a sí misma: corregí los puntos marcados fuera de orden.';
    if (que === 'muro') { const pf = perfilSobreCamino({ v, cerrado }, op.e, op.just); if ('error' in pf) return pf.error; }
    return null;
  }
  function listo() {
    const mal = problema();
    if (mal) { api.mensaje(mal); return; }
    if (!cerrado && (que === 'losa' || que === 'carpinteria' || que === 'vacio')) { cerrado = true; trazar(); }
    const q = que, ed = editando, w = v, cerr = cerrado, res = `${ps.length} puntos`;
    const cv = q === 'losa' || q === 'carpinteria' || q === 'vacio' ? antihorario(w) : w, A = cerr ? Math.abs(areaSilueta(cv)) : 0;
    if (q === 'losa') { const todos = op.todos, unica = !api.otrasLosas(); cerrar(); api.ponerLosa(cv, todos); api.mensaje(`Losa ${todos || unica ? 'de todos los pisos' : `del nivel ${api.nivel()}`}: ${res}, ${fmt(A, 1)} m². «Corregir la curva», en la carta de la losa, la vuelve a abrir.`); return; }
    if (q === 'carpinteria') { cerrar(); api.ponerCarpinteria(cv); api.mensaje(`Carpintería del nivel ${api.nivel()}: ${res}, ${fmt(A, 1)} m².`); return; }
    if (q === 'vacio') {
      const pol = puntosSilueta(cv, 6).map(p => ({ x: +p.x.toFixed(3), y: +p.y.toFixed(3) }));
      let nombre = '';
      cerrar();
      estado.cambiar(p => { const hs = (p.huecosLosa ??= []), h = nuevoArtefacto(hs, 'hueco', pol); nombre = h.nombre; hs.push(h); });
      api.mensaje(`${nombre}: ${fmt(A, 1)} m² en todos los pisos. Tocalo con «Mover» para cambiar sus niveles o borrarlo.`); return;
    }
    if (q === 'camino') {
      let k = 1; while ((estado.proyecto.caminos ?? []).some(c => c.id === `C${k}`)) k++;
      const c = { id: `C${k}`, nombre: `Camino ${k}`, v: w, cerrado: cerr };
      cerrar();
      estado.cambiar(p => { (p.caminos ??= []).push(c); });
      api.mensaje(`«${c.nombre}» listo: ${fmt(largoCamino(c))} m. Se usa en «Colocar» → «Matriz sobre un camino».`); return;
    }
    const e = op.e, just = op.just;
    if (ed?.que === 'muro') {
      const m = estado.proyecto.muros.find(x => x.id === ed.id), n = m && muroDesdeReceta(m, { v: w, cerrado: cerr, e, just });
      if (!n || 'error' in n) { api.mensaje(n ? n.error : 'Ese muro ya no está.'); return; }
      cerrar();
      estado.cambiar(p => { const i = p.muros.findIndex(x => x.id === ed.id); if (i >= 0) p.muros[i] = n; });
      estado.seleccion = n.id; estado.avisarPanel(); api.mensaje(`${n.id}: curva corregida. Ctrl+Z deshace.`); return;
    }
    let id = '', err = '';
    estado.cambiar(p => { const r = muroSobreCamino(p, { id: '', nombre: '', v: w, cerrado: cerr }, e, estado.contexto ?? undefined, just); if ('error' in r) err = r.error; else id = r.id; });
    if (err) { api.mensaje(err); return; }
    cerrar();
    estado.multi = { m: [], g: [] }; estado.grupoSel = null; estado.seleccion = id; estado.avisarPanel(); api.dibujar();
    api.mensaje(`${id}: muro de ${fmt(e)} m sobre la curva. En su carta, «Editar la curva» la vuelve a abrir.`);
  }

  // ---------------------------------------------------------------- punteros
  /** con una foto de fondo el punto queda donde se toca (al centímetro); sin foto, se pega a muros, guías y grilla */
  const puntoEn = (ev: PointerEvent, ref?: Punto): Punto => {
    // entre dos vértices el tramo es recto: también se pega a donde quede tangente o perpendicular
    const recto = op.nuevo === 'vertice' && !arr && !cerrado && ps.length && (ps.length === 1 || ps[ps.length - 1].v) ? ps[ps.length - 1] : undefined;
    const w = api.aMundo(ev), suelto = estado.calco || ev.altKey, t = suelto ? null : api.pegar(ev, ev.shiftKey ? undefined : recto), q = t ? t.p : { x: +w.x.toFixed(2), y: +w.y.toFixed(2) };
    tgCursor = t?.tg && recto ? { m: t.tg, u: recto } : null;
    if (ev.shiftKey && ref) return Math.abs(q.x - ref.x) >= Math.abs(q.y - ref.y) ? { x: q.x, y: ref.y } : { x: ref.x, y: q.y };
    return q;
  };
  const manijas = (): { t: 'c1' | 'c2'; q: Punto }[] => {
    if (sel === null || !v[sel]) return [];
    const a = sel > 0 ? v[sel - 1] : cerrado ? v[v.length - 1] : undefined;
    return [...(v[sel].c1 && v[sel].c2 ? [{ t: 'c1' as const, q: v[sel].c1! }] : []), ...(a?.c1 && a.c2 ? [{ t: 'c2' as const, q: a.c2 }] : [])];
  };
  function tocado(w: Punto, dedo: boolean): Toque | null {
    const e = vista.escala, tol = (dedo ? 22 : 11) / e;
    let m: { t: Toque; d: number } | null = null;
    v.forEach((q, i) => { const d = dist(q, w); if (d < tol && (!m || d < m.d)) m = { t: { t: 'punto', i }, d }; });
    manijas().forEach(h => { const d = dist(h.q, w); if (d < tol && (!m || d < m.d)) m = { t: { t: h.t, i: sel! }, d }; });
    if (m) return (m as { t: Toque }).t;
    if (ps.length < 2) return null;
    const c = ladoCercano(v, cerrado, w);
    return c && c.d < (dedo ? 14 : 7) / e ? { t: 'camino', i: c.i } : null;
  }
  svg.addEventListener('pointerdown', ev => {
    if (!activo || ev.button !== 0) return;
    ev.preventDefault(); ev.stopPropagation();
    if (arr) return;
    trabajando = true;
    const w = api.aMundo(ev), t = tocado(w, ev.pointerType === 'touch');
    escDescarta = 0; guardar();
    const empezar = (tipo: 'punto' | 'c1' | 'c2', i: number, nuevo: boolean) => { arr = { t: tipo, i, base: JSON.parse(JSON.stringify(ps)), sx: ev.clientX, sy: ev.clientY, movio: false, nuevo }; };
    if (t && t.t !== 'camino') empezar(t.t, t.i, false);
    else if (t) { ps = agregarEn(ps, t.i, { ...puntoEn(ev), ...tipoNuevo() }); sel = t.i + 1; empezar('punto', sel, true); }
    else if (cerrado) { const i = ladoCercano(v, true, w)!.i; ps = agregarEn(ps, i, { ...puntoEn(ev, ps[i]), ...tipoNuevo() }); sel = i + 1; empezar('punto', sel, true); }
    else { ps.push({ ...puntoEn(ev, ps[ps.length - 1]), ...tipoNuevo() }); sel = null; empezar('punto', ps.length - 1, true); }
    try { svg.setPointerCapture(ev.pointerId); } catch { /* sintético */ }
    cursor = null; trazar(); api.dibujar();
  });
  let cuadro = 0, ult: PointerEvent | null = null;
  svg.addEventListener('pointermove', ev => {
    if (!activo) return;
    ult = ev;
    if (cuadro) return;
    cuadro = requestAnimationFrame(() => {
      cuadro = 0; const e = ult; ult = null;
      if (!e || !activo) return;
      if (arr) {
        if (!arr.movio && Math.hypot(e.clientX - arr.sx, e.clientY - arr.sy) < (e.pointerType === 'mouse' ? 3 : 7)) return;
        arr.movio = true;
        const ref = ps[arr.i - 1] ?? (cerrado ? ps[ps.length - 1] : undefined);
        if (arr.t === 'punto') { ps = moverPunto(arr.base, arr.i, puntoEn(e, ref), cerrado); if (!arr.nuevo || cerrado) sel = arr.i; } else ps = moverManija(arr.base, arr.i, arr.t, api.aMundo(e), cerrado);
        cursor = null; trazar();
      } else { sobre = tocado(api.aMundo(e), false); cursor = sobre ? null : puntoEn(e, cerrado ? undefined : ps[ps.length - 1]); svg.style.cursor = sobre ? (sobre.t === 'camino' ? 'copy' : 'move') : ''; }
      soloCapa();
    });
  });
  const soltar = (ev: PointerEvent) => {
    if (!activo || !arr) return;
    const a = arr; arr = null;
    if (ev.type === 'pointercancel') { const q = atras.pop(); if (q) ({ ps, cerrado } = q); refrescar(); return; }
    if (!a.movio && !a.nuevo && a.t === 'punto') {
      if (a.i === 0 && !cerrado && ps.length >= 3) { cerrado = true; sel = null; api.mensaje('Curva cerrada. Tocá un punto para cambiarlo entre curva y vértice; tocá la línea para agregar otro; arrastrá para corregir.'); }
      else { soltarLados(ps, a.i, cerrado); if (ps[a.i].v) delete ps[a.i].v; else ps[a.i].v = true; sel = a.i; api.mensaje(`Punto ${a.i + 1}: ${ps[a.i].v ? 'vértice (la línea se quiebra)' : 'de curva (la línea pasa suave)'}.`); }
    } else if (!a.movio && !a.nuevo) atras.pop();
    refrescar();
  };
  svg.addEventListener('pointerup', soltar); svg.addEventListener('pointercancel', soltar);
  // segundo dedo: se deshace lo que empezó el primero y se pellizca
  svg.addEventListener('pointerdown', ev => { if (activo && arr && ev.pointerType === 'touch' && !ev.isPrimary) { const q = atras.pop(); if (q) ({ ps, cerrado } = q); arr = null; trazar(); } }, true);
  svg.addEventListener('contextmenu', ev => {
    if (!activo) return;
    ev.preventDefault(); ev.stopImmediatePropagation();
    const t = tocado(api.aMundo(ev as PointerEvent), false);
    if (t?.t === 'punto') borrar(t.i);
  }, true);
  svg.addEventListener('dblclick', ev => { if (activo) { ev.stopPropagation(); ev.preventDefault(); } }, true);
  function borrar(i: number) {
    if (!ps[i]) return;
    guardar(); ps = sacarPunto(ps, i, cerrado); if (ps.length < 3) cerrado = false; sel = null; sobre = null; refrescar();
  }
  document.addEventListener('keydown', ev => {
    if (!activo || (ev.target as HTMLElement).closest?.('input, textarea, select, [contenteditable]')) return;
    const fin = () => { ev.preventDefault(); ev.stopImmediatePropagation(); };
    if ((ev.ctrlKey || ev.metaKey) && /^[zy]$/i.test(ev.key)) { fin(); deshacer(ev.key.toLowerCase() === 'y' || ev.shiftKey); return; }
    if (ev.ctrlKey || ev.metaKey) return;
    if (ev.key === 'Escape') {
      fin();
      if (sel !== null) { sel = null; refrescar(); return; }
      if (atras.length && ps.length > 1 && Date.now() - escDescarta > 4000) { escDescarta = Date.now(); api.mensaje(editando ? 'Esc otra vez descarta los cambios de la curva.' : `Esc otra vez descarta los ${ps.length} puntos. «Guardar» los usa.`); return; }
      cerrar(); api.mensaje('Curva cancelada.');
    } else if (ev.key === 'Enter') { if ((ev.target as HTMLElement).closest?.('button')) return; fin(); listo(); }
    else if (ev.key === 'Backspace' || ev.key === 'Delete') { fin(); if (sel !== null) borrar(sel); else if (!cerrado && ps.length) borrar(ps.length - 1); else api.mensaje('Tocá primero el punto que querés borrar.'); }
    else if ((ev.key === 'v' || ev.key === 'V') && !ev.altKey) { fin(); op.nuevo = op.nuevo === 'curva' ? 'vertice' : 'curva'; armar(); api.mensaje(`Los puntos que siguen: ${op.nuevo === 'curva' ? 'de curva' : 'vértices'}.`); }
  }, true);

  // ---------------------------------------------------------------- carta
  const panel = document.createElement('div'); panel.className = 'calco-panel colocar-panel contorno-panel curva-panel'; panel.hidden = true;
  (svg.parentElement ?? api.dock).appendChild(panel);
  const mk = <K extends keyof HTMLElementTagNameMap>(t: K, txt = '', cls = '') => { const e = document.createElement(t); if (txt) e.textContent = txt; if (cls) e.className = cls; return e; };
  const boton = (t: string, titulo: string, f: () => void, primario = false) => { const b = mk('button', t); b.type = 'button'; b.title = titulo; if (primario) b.classList.add('primario'); b.addEventListener('click', f); return b; };
  const fila = (...h: (Node | string)[]) => { const d = mk('div', '', 'col-fila'); d.append(...h); return d; };
  const seg = (etq: string, ops: [string, string, string][], val: string, f: (x: string) => void) => { const d = mk('div', '', 'seg chico'); d.setAttribute('role', 'group'); d.setAttribute('aria-label', etq); ops.forEach(([k, t, a]) => { const b = boton(t, a, () => f(k)); b.setAttribute('aria-pressed', String(k === val)); d.append(b); }); return d; };
  const campoN = (etq: string, val: number, f: (x: number) => void, unidad = 'm') => { const l = mk('label', '', 'col-campo'); const i = mk('input'); i.type = 'text'; i.inputMode = 'decimal'; i.value = String(+val.toFixed(3)).replace('.', ','); i.style.width = '56px'; i.setAttribute('aria-label', etq); i.addEventListener('change', () => { const x = num(i.value); if (isFinite(x)) f(x); else i.value = String(val).replace('.', ','); }); l.append(etq, i, unidad); return l; };
  const tilde = (etq: string, val: boolean, f: (x: boolean) => void, titulo = '') => { const l = mk('label', '', 'col-campo'); l.title = titulo; const i = mk('input'); i.type = 'checkbox'; i.checked = val; i.addEventListener('change', () => f(i.checked)); l.append(i, etq); return l; };
  const instr = () => (!ps.length ? 'Tocá el borde, punto por punto: la curva pasa por todos.'
    : cerrado ? 'Tocá un punto: curva ↔ vértice. Tocá la línea (o el lugar por donde tendría que pasar): agrega un punto. Arrastrá para corregir.'
      : ps.length < 3 ? 'Seguí tocando el borde. Un toque en un punto lo cambia entre curva y vértice.'
        : 'Seguí, o tocá el primer punto para cerrar. Un toque en un punto lo cambia entre curva y vértice.');
  let estLinea: HTMLElement | null = null;
  const resumen = () => { const L = ps.length > 1 ? largoCamino({ id: '', nombre: '', v, cerrado }) : 0; return `${ps.length} ${ps.length === 1 ? 'punto' : 'puntos'}${L ? ` · ${fmt(L, 1)} m` : ''}${cerrado ? ` · ${fmt(Math.abs(areaSilueta(v)), 1)} m²` : ''}`; };

  function armar() {
    panel.hidden = !activo;
    if (!activo) return;
    nivelPanel = api.nivel();
    panel.replaceChildren();
    const tit = mk('b', editando ? (editando.que === 'muro' ? `Curva de ${editando.id}` : `Curva: ${NOMBRE[editando.que].toLowerCase()} · ${nivelPanel}`) : 'Curva por puntos');
    panel.append(tit, ...(api.indicaciones() ? [] : [mk('p', instr(), 'col-instr')]));
    if (editando) panel.append(mk('p', editando.que === 'muro' ? `El muro ${editando.id} toma esta curva.` : `${NOMBRE[editando.que]} del nivel ${nivelPanel}.`, 'col-nota'));
    else { const s = seg('Qué es', (Object.keys(NOMBRE) as QueEs[]).map(k => [k, NOMBRE[k], AYUDA[k]]), que, k => { que = k as QueEs; armar(); api.dibujar(); }); s.classList.add('curva-que'); panel.append(s); }
    if (que === 'losa') panel.append(api.otrasLosas() || editando ? fila(tilde('en todos los pisos', op.todos, on => { op.todos = on; armar(); }, 'Todas las losas toman esta forma (si había un loft, se quita)')) : mk('p', 'Es la primera losa: la usan todos los pisos.', 'col-nota'));
    if (que === 'muro') panel.append(fila(campoN('espesor', op.e, x2 => { if (x2 > 0) op.e = x2; armar(); api.dibujar(); }), seg('Dónde queda el muro', [['izq', 'izq.', 'El muro queda a la izquierda de la línea, en el sentido en que la marcaste'], ['eje', 'eje', 'La línea es el eje del muro'], ['der', 'der.', 'El muro queda a la derecha de la línea']], op.just, k => { op.just = k as Justificacion; armar(); api.dibujar(); })));
    panel.append(fila('Punto nuevo', seg('Punto nuevo', [['curva', '○ Curva', 'La línea pasa suave por el punto (tecla V cambia)'], ['vertice', '□ Vértice', 'La línea se quiebra en el punto (tecla V cambia)']], op.nuevo, k => { op.nuevo = k as typeof op.nuevo; armar(); })));
    estLinea = mk('p', resumen(), 'col-nota curva-resumen'); panel.append(estLinea);
    if (sel !== null && ps[sel]) {
      const i = sel, p = ps[i], mover = (q: Punto) => { guardar(); ps = moverPunto(ps, i, q, cerrado); refrescar(); };
      panel.append(mk('div', `Punto ${i + 1}`, 'col-sub'),
        fila(seg('Tipo del punto', [['curva', '○ Curva', 'Pasa suave'], ['vertice', '□ Vértice', 'Se quiebra']], p.v ? 'vertice' : 'curva', k => { if ((k === 'vertice') === !!p.v) return; guardar(); soltarLados(ps, i, cerrado); if (k === 'vertice') ps[i].v = true; else delete ps[i].v; refrescar(); }),
          boton('Borrar', 'También: Supr, o clic derecho en el punto', () => borrar(i))),
        fila(campoN('x', p.x, q => mover({ x: q, y: p.y })), campoN('y', p.y, q => mover({ x: p.x, y: q }))));
      if (i < ps.length - 1 || cerrado) {
        const w = ps[(i + 1) % ps.length];
        if (!(p.v && w.v)) panel.append(fila(tilde('recto hasta el punto que sigue', !!p.recto, on => { guardar(); delete ps[i].f; if (on) ps[i].recto = true; else delete ps[i].recto; refrescar(); }, 'El lado que sale de este punto es una recta; la curva entra y sale de ella sin quiebre')));
      }
      if (manijas().length) panel.append(mk('p', 'Las manijas naranjas (Bézier) cambian cuánto y hacia dónde se curva.', 'col-nota'));
    }
    if (ps.length >= 3) panel.append(fila(
      ...(cerrado ? [boton('Abrir', 'Saca el lado que une el último punto con el primero', () => { guardar(); cerrado = false; sel = null; refrescar(); })]
        : [boton('Cerrar', 'Une el último punto con el primero (también: tocá el primero)', () => { guardar(); cerrado = true; sel = null; refrescar(); }),
          boton('Cerrar en espejo', 'Para una planta simétrica: calcá una mitad. El primer punto y el último marcan el eje; la otra mitad sale sola.', () => { const r = cerrarEnEspejo(ps); if ('error' in r) { api.mensaje(r.error); return; } guardar(); ps = r; cerrado = true; sel = null; refrescar(); api.mensaje('Cerrada en espejo: el eje va del primer punto al último.'); })])));
    panel.append(fila(tilde('reconocer arcos de círculo', op.arcos, on => { op.arcos = on; refrescar(); }, 'Si los puntos entre dos vértices caen en un círculo, ese tramo queda como arco exacto, con su radio')));
    const mal = ps.length >= minimo() ? problema() : null;
    if (mal) { const p = mk('p', mal, 'error-losa mal'); p.setAttribute('role', 'status'); panel.append(p); }
    const bl = boton(editando ? 'Guardar' : `Guardar ${{ losa: 'la losa', carpinteria: 'la carpintería', muro: 'el muro', vacio: 'el vacío', camino: 'el camino' }[que]}`, 'Enter', listo, true); bl.disabled = ps.length < minimo() || !!mal;
    const pie = mk('div', '', 'contorno-pie');
    const bz = boton('Deshacer', 'Ctrl+Z', () => deshacer()), by = boton('Rehacer', 'Ctrl+Y', () => deshacer(true)); bz.disabled = !atras.length; by.disabled = !adelante.length;
    pie.append(fila(bz, by), fila(bl, boton('Cancelar', 'Esc', () => { cerrar(); api.mensaje('Curva cancelada.'); })));
    panel.append(pie);
  }

  // ---------------------------------------------------------------- dibujo
  function soloCapa() {
    const vieja = svg.querySelector(':scope > g.capa-curva');
    if (!vieja) { api.pedirDibujo(); return; }
    vieja.remove(); capa(vista);
    if (estLinea) estLinea.textContent = resumen();
  }
  const camino = (w: Vertice[], cerr: boolean, X: Vista['X'], Y: Vista['Y']) => (cerr ? caminoSilueta(w, X, Y) : ladosEnPuntos(w, false).map((l, k) => l.map((q, i) => `${k || i ? 'L' : 'M'}${X(q.x).toFixed(1)} ${Y(q.y).toFixed(1)}`).join('')).join(''));
  function capa(vi: Vista) {
    vista = vi;
    if (!activo) return;
    if (nivelPanel !== api.nivel()) armar();
    const { X, Y } = vi, g = el('g', { class: 'capa-contorno capa-curva' });
    // mientras se marca, la línea ya pasa por el cursor
    const conCursor = cursor && !cerrado && ps.length ? trazarPuntos([...ps, { ...cursor, ...tipoNuevo() }], { cerrado: false, arcos: op.arcos }) : null;
    const w = conCursor?.v ?? v;
    if (que === 'muro' && w.length >= 2) {
      const pf = perfilSobreCamino({ v: w, cerrado }, op.e, op.just);
      if (!('error' in pf)) g.append(el('path', { d: [pf.v, ...(pf.huecos ?? [])].map(a => caminoSilueta(a as Vertice[], X, Y)).join(' '), class: 'curva-muro', 'fill-rule': 'evenodd' }));
    }
    if (w.length >= 2) { const d = camino(w, cerrado, X, Y); g.append(el('path', { d, class: 'curva-halo' }), el('path', { d, class: 'curva-linea' + (cerrado && que !== 'muro' && que !== 'camino' ? ' llena' : '') })); }
    // cerrada, con el cursor afuera de la línea: cómo quedaría con un punto más ahí
    if (cerrado && cursor && !arr) { const c = ladoCercano(v, true, cursor); if (c) g.append(el('path', { d: camino(trazarPuntos(agregarEn(ps, c.i, { ...cursor, ...tipoNuevo() }), { cerrado: true, arcos: op.arcos }).v, true, X, Y), class: 'curva-previa' })); }
    if (sobre?.t === 'camino' && cursor === null && !arr && v[sobre.i]) g.append(el('path', { d: ladosEnPuntos(v, cerrado)[sobre.i].map((q, i) => `${i ? 'L' : 'M'}${X(q.x)} ${Y(q.y)}`).join(''), class: 'curva-sobre' }));
    // arcos exactos: el radio en el medio del tramo
    (conCursor ? conCursor.arcos : arcos).forEach(a => {
      const n = w.length, m = ((a.a <= a.de ? a.a + n : a.a) + a.de) >> 1, q = ladosEnPuntos(w, cerrado)[m % n]?.[0]; if (!q) return;
      const dx = q.x - a.c.x, dy = q.y - a.c.y, l = Math.hypot(dx, dy) || 1;
      g.append(el('text', { x: X(q.x) - (dx / l) * 26, y: Y(q.y) + (dy / l) * 16 + 4, class: 'rot-centro', 'text-anchor': 'middle' }, `r = ${fmt(a.R)} m`));
    });
    manijas().forEach(h => { const q = v[sel!]; g.append(el('line', { x1: X(q.x), y1: Y(q.y), x2: X(h.q.x), y2: Y(h.q.y), class: 'ctrl-lin' }), el('circle', { cx: X(h.q.x), cy: Y(h.q.y), r: 5, class: 'h-ctrl' })); });
    v.forEach((q, i) => {
      const cls = 'curva-punto' + (i === sel ? ' sel' : '') + (sobre?.t === 'punto' && sobre.i === i ? ' sobre' : ''), x = X(q.x), y = Y(q.y);
      if (i === 0 && !cerrado && ps.length >= 3) g.append(el('circle', { cx: x, cy: y, r: 11, class: 'curva-cierre' }));
      g.append(ps[i]?.v ? el('rect', { x: x - 5, y: y - 5, width: 10, height: 10, class: cls }) : el('circle', { cx: x, cy: y, r: 5, class: cls }));
    });
    if (cursor && !arr && tgCursor) g.append(marcaIman(el, tgCursor.m, tgCursor.u, { X, Y }, true));
    if (cursor && !arr) g.append(op.nuevo === 'vertice' ? el('rect', { x: X(cursor.x) - 4, y: Y(cursor.y) - 4, width: 8, height: 8, class: 'curva-cursor' }) : el('circle', { cx: X(cursor.x), cy: Y(cursor.y), r: 4, class: 'curva-cursor' }));
    svg.append(g);
  }
  return { boton: bCurva, nueva, editarContorno, editarMuro, capa, cerrar, activo: () => activo, trabajando: () => activo && trabajando, que: () => que, instr };
}
