/**
 * «Cónica» de la carta Tangentes (pedido del usuario, 25/12): un arco de elipse, parábola o hipérbola, o una catenaria,
 * entre dos puntas. Una punta que se toca sobre una curva sale tangente a ella; en un lugar vacío es un punto suelto. La
 * forma se corrige con el punto V (donde se cortan las tangentes) y con la panza de la curva. Cuentas: engine/conicas.ts.
 */
import { estado, fmt } from './estado';
import { caminoSilueta, type Punto, type Vertice } from '../engine/silueta';
import { direccionTramo, masCercano, tramosDeContorno, unirPieza, type Contacto, type Curva } from '../engine/tangencias';
import { conFlecha, conicaV, conLargo, corteTangentes, isosceles, leerConica, medidasConica, nombreConica, problemaConica, RHO, type Conica } from '../engine/conicas';
import { atar, soltar, tangenciaDe, type CondTangencia } from '../engine/seguirTangencias';
import { recetaEnPlanta } from '../engine/muroCamino';
import { perfilSobreCamino } from '../engine/colocar';
import type { Vista } from './colocar';
import type { ApiTangentes } from './tangentes';
import { casillaSeguir, opSeguir, ponerSeguir } from './seguir';
import { campo, guardarForma, historia, mk, segmento, type AyudaModo, type Editando, type ModoTangentes } from './modoTg';

type Queda = 'camino' | 'muro' | 'borde';
/** una punta: sobre una curva (tangente) o suelta */
interface Punta { p: Punto; c: Contacto | null }
interface Dibujo { a: Punta; b: Punta; v: Punto; rho: number; cat: boolean }
type Cual = 'a' | 'b' | 'v' | 's';
type Tipo = 'elipse' | 'parabola' | 'hiperbola' | 'catenaria';
const RHO_DE = { elipse: 0.36, parabola: 0.5, hiperbola: 0.66 };

export function montarConica(api: ApiTangentes, h: AyudaModo): ModoTangentes {
  const { svg, el } = api;
  let activo = false, primera: Punta | null = null, d: Dibujo | null = null, tipo: Tipo = 'elipse', queda: Queda = 'camino', esp = 0.25, editando: Editando | null = null, sigue = opSeguir.on;
  const his = historia<Dibujo>(); let esc = 0;
  let vista: Vista = { X: x => x, Y: y => y, escala: 1 }, cursor: { w: Punto; p: Punto } | null = null, sobre: Cual | null = null, datos: HTMLElement | null = null;
  let arr: { k: Cual; base: Dibujo; x: number; y: number; movio: boolean } | null = null;

  const vaciar = () => { primera = null; d = null; editando = null; sigue = opSeguir.on; his.vaciar(); arr = null; sobre = null; };
  const cambio = (n: Dibujo) => { if (d) his.anotar(d); d = n; esc = 0; };
  const refrescar = () => { h.armar(); api.dibujar(); };
  const me = (a: Punto, b: Punto): Punto => ({ x: a.x - b.x, y: a.y - b.y }), po = (a: Punto, b: Punto) => a.x * b.x + a.y * b.y, L = (a: Punto) => Math.hypot(a.x, a.y), mas = (a: Punto, b: Punto, k: number): Punto => ({ x: a.x + b.x * k, y: a.y + b.y * k });
  const dir = (c: Contacto) => direccionTramo(c.curva.tramos[c.tramo], c.t), dirP = (q: Punta) => dir(q.c!), medio = (a: Punto, b: Punto): Punto => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const con = (z: Dibujo): Conica => ({ a: z.a.p, b: z.b.p, v: z.v, rho: z.rho, ...(z.cat ? { cat: true } : {}) });
  const fijas = (z: Dibujo) => (z.a.c ? 1 : 0) + (z.b.c ? 1 : 0);
  /** desde dónde se estira V: la punta tangente, o el medio de la cuerda */
  const origen = (z: Dibujo) => (z.a.c ? z.a.p : z.b.c ? z.b.p : medio(z.a.p, z.b.p));

  /** V para dos puntas recién puestas, o por qué no se puede */
  const vInicial = (a: Punta, b: Punta): Punto | string => {
    const D = L(me(b.p, a.p)); if (D < 0.1) return 'Las dos puntas están pegadas. Tocá más lejos.';
    if (a.c && b.c) return corteTangentes(a.p, dirP(a), b.p, dirP(b)) ?? 'Ahí las dos tangentes son paralelas y no se cortan. Corré una de las puntas.';
    if (!a.c && !b.c) { const u = me(b.p, a.p); return mas(medio(a.p, b.p), { x: -u.y, y: u.x }, 0.5); }
    const [t, o] = a.c ? [a, b] : [b, a], u = dirP(t), w = me(o.p, t.p), x = po(u, w), al = Math.abs(u.x * w.y - u.y * w.x);
    if (al < 0.03 * D) return 'Ese punto está sobre la tangente: saldría una recta. Tocá más al costado.';
    const v = isosceles(t.p, u, o.p), l = v ? Math.min(1.2 * D, L(me(v, t.p))) : 0.7 * D; return mas(t.p, u, (x < 0 ? -1 : 1) * l);
  };
  const armarDibujo = (a: Punta, b: Punta): Dibujo | string => { const v = vInicial(a, b); return typeof v === 'string' ? v : { a, b, v, rho: tipo === 'catenaria' ? 0.5 : RHO_DE[tipo], cat: tipo === 'catenaria' }; };
  const puntaEn = (ev: PointerEvent): Punta => { const w = api.aMundo(ev), c = h.bajo(w); return c ? { p: c.p, c } : { p: api.pegar(ev).p, c: null }; };
  /** la V que corresponde después de correr las puntas */
  const reV = (z: Dibujo, n: Dibujo): Dibujo => {
    if (n.a.c && n.b.c) { const v = corteTangentes(n.a.p, dirP(n.a), n.b.p, dirP(n.b)); return v ? { ...n, v } : n; }
    if (n.a.c || n.b.c) { const [q0, q] = n.a.c ? [z.a, n.a] : [z.b, n.b]; if (q0.p === q.p) return n; const u = dirP(q), s = Math.sign(po(me(z.v, q0.p), dirP(q0.c ? q0 : q))) || 1; return { ...n, v: mas(q.p, u, s * L(me(z.v, q0.p))) }; }
    // las dos sueltas: la figura gira y crece con la cuerda
    const u = me(z.b.p, z.a.p), w = me(n.b.p, n.a.p), k = po(u, u) || 1, re = po(u, w) / k, im = (u.x * w.y - u.y * w.x) / k, q = me(z.v, z.a.p); return { ...n, v: { x: n.a.p.x + q.x * re - q.y * im, y: n.a.p.y + q.x * im + q.y * re } };
  };
  const tipoDe = (z: Dibujo): Tipo => (z.cat ? 'catenaria' : Math.abs(z.rho - 0.5) < 0.004 ? 'parabola' : z.rho < 0.5 ? 'elipse' : 'hiperbola');
  const TXT = 'Arrastrá las puntas, la V (◇, donde se cortan las tangentes) o la panza (●).';
  const instr = () => (d ? (fijas(d) === 2 ? `Tangente en las dos puntas: ${d.cat ? 'la catenaria queda definida. Arrastrá las puntas por su curva.' : 'arrastrá las puntas por su curva, o la panza (●).'}` : TXT) : primera ? 'Tocá la otra punta: sobre una curva llega tangente; en un lugar vacío, es un punto suelto.' : 'Tocá una punta: sobre una curva sale tangente; en un lugar vacío, es un punto suelto.');
  const deQue = (q: Punta) => (q.c ? `tangente ${h.a(q.c.curva.nombre)}` : `en (${fmt(q.p.x)}; ${fmt(q.p.y)})`);

  // ---------------------------------------------------------------- las que ya están guardadas
  const puntaLeida = (p: Punto, hacia: Punto, cu: Curva[]): Punta => {
    const l = L(me(hacia, p)) || 1, u = { x: (hacia.x - p.x) / l, y: (hacia.y - p.y) / l }; let m: (Contacto & { d: number }) | null = null;
    cu.forEach(k => { const x = masCercano(k, p); if (x.d < 4e-3 && Math.abs(dir(x).x * u.y - dir(x).y * u.x) < 6e-3 && (!m || x.d < m.d)) m = x; }); return { p: m ? (m as Contacto).p : p, c: m };
  };
  const guardadas = () => {
    const cu = h.curvas(), p = estado.proyecto, abre = (r: Conica, que: 'camino' | 'muro', id: string, e?: number) => () => {
      vaciar(); const otras = cu.filter(k => !k.id.startsWith(`${que === 'camino' ? 'c' : 'm'}:${id}:`)); d = { a: puntaLeida(r.a, r.v, otras), b: puntaLeida(r.b, r.v, otras), v: r.v, rho: r.rho, cat: !!r.cat }; tipo = tipoDe(d); editando = { que, id }; queda = que; if (e) esp = e; sigue = !!tangenciaDe(estado.proyecto, { t: que, id }); refrescar(); api.mensaje(instr());
    };
    return [...(p.caminos ?? []).flatMap(k => { const r = k.cerrado ? null : leerConica(k.v as Vertice[]); return r ? [{ nombre: k.nombre || k.id, abrir: abre(r, 'camino', k.id) }] : []; }),
      ...api.muros().flatMap(m => { const z = m.receta && !m.receta.cerrado ? recetaEnPlanta(m) : null, r = z && leerConica(z.v as Vertice[]); return r ? [{ nombre: m.id, abrir: abre(r, 'muro', m.id, z.e) }] : []; })];
  };

  // ---------------------------------------------------------------- cómo queda
  const bordeDe = () => { const x = d?.a.c?.curva.de, y = d?.b.c?.curva.de; return x === y && (x === 'losa' || x === 'carpinteria') ? x : null; };
  const conBorde = (): Vertice[] | string => {
    const de = bordeDe(); if (!d || !de) return 'Las dos puntas tienen que estar en el borde de la losa, o las dos en la carpintería';
    const s = (x: number) => (x < 0 ? -1 : 1) as 1 | -1, r = unirPieza(api.contorno(de), d.a.c!, d.b.c!, [{ v: conicaV(con(d)), sa: s(po(me(d.v, d.a.p), dirP(d.a))), sb: s(po(me(d.b.p, d.v), dirP(d.b))) }]); return 'error' in r ? 'Así el borde quedaría con una punta o se cruzaría. Corré las puntas' : r[0];
  };
  const problema = (): string | null => {
    if (!d) return null; const p = problemaConica(con(d)); if (p) return p;
    if (queda === 'borde') { const r = conBorde(); return typeof r === 'string' ? r : null; }
    if (queda === 'muro') { const r = perfilSobreCamino({ v: conicaV(con(d)), cerrado: false }, esp); return 'error' in r ? r.error.replace(/\.$/, '') : null; } return null;
  };
  const guardar = () => {
    if (!d) return; const mal = problema(); if (mal) { api.mensaje(`${mal}.`); return; }
    const z = d, k = con(z), v = conicaV(k), n = nombreConica(k), N = `${n[0].toUpperCase()}${n.slice(1)}`;
    if (queda === 'borde') { const de = bordeDe()!, r = conBorde() as Vertice[]; vaciar(); api.ponerContorno(de, r); refrescar(); api.mensaje(`${N}: ya es parte del borde de ${de === 'losa' ? 'la losa' : 'la carpintería'}, sin quiebres.`); return; }
    let no = ''; const si = sigue && fijas(z) > 0, cs = [z.a, z.b].map((q): CondTangencia => (q.c ? { k: 'tangente', a: q.c.curva.id, en: q.c.p } : { k: 'punto', p: q.p })), ed = editando;
    const g = guardarForma({ que: queda, v, cerrado: false, esp, ed, despues: (p, t) => { if (!si) { soltar(p, t); return; } const e = atar(p, api.nivel(), t, 'conica', cs); if (e) no = ` No va a seguir a sus curvas: ${e}.`; } });
    if ('error' in g) { api.mensaje(g.error); return; } vaciar(); refrescar(); api.mensaje(`${N}: quedó como «${g.nombre}»${ed ? ', corregida' : ''}. Para corregirla, elegila en esta carta.${no}`);
  };

  // ---------------------------------------------------------------- punteros
  const panza = (z: Dibujo) => medidasConica(con(z)).medio;
  const agarres = (): { k: Cual; p: Punto }[] => { if (!d) return []; const f = fijas(d); return [{ k: 'a', p: d.a.p }, { k: 'b', p: d.b.p }, ...(f < 2 ? [{ k: 'v' as const, p: d.v }] : []), ...(!problemaConica(con(d)) && !(d.cat && f === 2) ? [{ k: 's' as const, p: panza(d) }] : [])]; };
  const tocado = (w: Punto, t: string): Cual | null => agarres().map(x => ({ k: x.k, d: Math.hypot(x.p.x - w.x, x.p.y - w.y) * vista.escala })).filter(x => x.d < (t === 'touch' ? 24 : 12)).sort((a, b) => a.d - b.d)[0]?.k ?? null;
  const moverA = (z: Dibujo, k: Cual, w: Punto, pega: Punto): Dibujo => {
    if (k === 'a' || k === 'b') { const q = z[k], n: Punta = q.c ? (() => { const c = masCercano(q.c!.curva, w); return { p: c.p, c }; })() : { p: pega, c: null }; return reV(z, { ...z, [k]: n }); }
    if (k === 'v') { const t = z.a.c ? z.a : z.b.c ? z.b : null; if (!t) return { ...z, v: pega }; const u = dirP(t); return { ...z, v: mas(t.p, u, po(me(w, t.p), u)) }; }
    const m = medio(z.a.p, z.b.p), q = me(z.v, m), t = po(me(w, m), q) / (po(q, q) || 1);
    if (z.cat) { const c = me(z.b.p, z.a.p), D = L(c) || 1, lado = (p: Punto) => (c.x * (p.y - z.a.p.y) - c.y * (p.x - z.a.p.x)) / D, f = lado(w) * (Math.sign(lado(z.v)) || 1); return { ...z, v: conFlecha(con(z), Math.max(0.02 * D, f), origen(z)).v }; }
    return { ...z, rho: Math.max(RHO[0], Math.min(RHO[1], Math.abs(t - 0.5) * L(q) * vista.escala < 5 ? 0.5 : +t.toFixed(4))) };
  };
  const abajo = (ev: PointerEvent): boolean => {
    if (!d) return false; const k = tocado(api.aMundo(ev), ev.pointerType); if (!k) return false;
    ev.preventDefault(); ev.stopImmediatePropagation(); arr = { k, base: d, x: ev.clientX, y: ev.clientY, movio: false }; try { svg.setPointerCapture(ev.pointerId); } catch { /* sintético */ } return true;
  };
  const mueve = (ev: PointerEvent) => {
    const w = api.aMundo(ev);
    if (!arr) { if (ev.pointerType === 'touch') return; cursor = { w, p: api.pegar(ev).p }; sobre = tocado(w, ev.pointerType); svg.style.cursor = sobre ? 'move' : ''; api.pedirDibujo(); return; }
    if (!arr.movio && Math.hypot(ev.clientX - arr.x, ev.clientY - arr.y) < (ev.pointerType === 'mouse' ? 3 : 7)) return;
    arr.movio = true; cursor = null; d = moverA(arr.base, arr.k, w, ev.altKey ? w : api.pegar(ev).p); if (datos) datos.textContent = medidas(); api.pedirDibujo();
  };
  const soltarTodo = () => { if (arr) { d = arr.base; arr = null; api.dibujar(); } };
  const arriba = (ev: PointerEvent) => { if (!arr) return; const a = arr; arr = null; if (ev.type === 'pointercancel') d = a.base; else if (a.movio) { const n = d!; d = a.base; cambio(n); tipo = tipoDe(n); } refrescar(); };
  const tocar = (ev: PointerEvent) => {
    if (d) { api.mensaje(instr()); return; } const q = puntaEn(ev);
    if (!primera) { primera = q; refrescar(); api.mensaje(instr()); return; }
    const z = armarDibujo(primera, q); if (typeof z === 'string') { api.mensaje(z); return; }
    d = z; primera = null; his.vaciar(); if (queda === 'borde' && !bordeDe()) queda = 'camino'; refrescar(); api.mensaje(instr());
  };
  const deshacer = (reh: boolean) => { if (!d) return; const q = his.volver(d, reh); if (!q) { api.mensaje(reh ? 'Nada para rehacer en la curva.' : 'Nada para deshacer en la curva.'); return; } d = q; tipo = tipoDe(q); refrescar(); };
  const tecla = (ev: KeyboardEvent): boolean => {
    if ((ev.ctrlKey || ev.metaKey) && /^[zy]$/i.test(ev.key) && d && (his.hay(false) || his.hay(true))) { deshacer(ev.key.toLowerCase() === 'y' || ev.shiftKey); return true; }
    if (ev.ctrlKey || ev.metaKey) return false;
    if (ev.key === 'Enter' && d && !(ev.target as HTMLElement).closest?.('button')) { guardar(); return true; }
    if (ev.key !== 'Escape') return false; if (arr) { soltarTodo(); return true; }
    if (d && his.hay(false) && Date.now() - esc > 4000) { esc = Date.now(); api.mensaje('Esc otra vez descarta la curva. «Guardar» la deja.'); return true; }
    if (d || primera) { vaciar(); refrescar(); api.mensaje(instr()); return true; } return false;
  };

  // ---------------------------------------------------------------- carta
  const medidas = () => { if (!d || problemaConica(con(d))) return ''; const k = con(d), m = medidasConica(k), n = nombreConica(k); return `${n[0].toUpperCase()}${n.slice(1)}: largo ${fmt(m.largo)} m · flecha ${fmt(m.flecha)} m`; };
  const ponerTipo = (t: Tipo) => { tipo = t; if (d && tipoDe(d) !== t) cambio({ ...d, cat: t === 'catenaria', rho: t === 'catenaria' ? d.rho : RHO_DE[t] }); refrescar(); };
  function llenar(panel: HTMLElement) {
    datos = null;
    const s = segmento('Qué curva', [['elipse', 'Elipse', 'Un arco de elipse: la panza queda más cerca de la cuerda'], ['parabola', 'Parábola', 'Un arco de parábola: la panza queda justo al medio entre la cuerda y la V'], ['hiperbola', 'Hipérbola', 'Un arco de hipérbola: la panza se acerca a la V'], ['catenaria', 'Catenaria', 'La forma de un cable o una cadena que cuelga de las dos puntas']] as const, d ? tipoDe(d) : tipo, ponerTipo, h.boton); s.classList.add('tg-sub');
    panel.append(s, mk('p', instr(), 'col-instr'));
    if (!d) {
      if (primera) { const l = mk('ul', '', 'tg-lista'), li = mk('li'); li.append(mk('span', `sale ${deQue(primera)}`), Object.assign(h.boton('✕', 'Sacar', () => { vaciar(); refrescar(); }), { className: 'tg-sacar', ariaLabel: 'Sacar la primera punta' })); l.append(li); panel.append(l); return; }
      const gs = guardadas().slice(0, 8); if (gs.length) panel.append(mk('div', 'Corregir una que ya está', 'col-sub'), h.fila(...gs.map(g => h.boton(g.nombre, 'La abre para corregirla', g.abrir)))); return;
    }
    const f = fijas(d), D = L(me(d.b.p, d.a.p)), mal0 = problemaConica(con(d));
    panel.append(mk('p', `Sale ${deQue(d.a)}; llega ${deQue(d.b)}.`, 'tg-punta'));
    if (!d.cat) {
      const ran = mk('input'); ran.type = 'range'; ran.min = '5'; ran.max = '95'; ran.step = '0.5'; ran.value = String(d.rho * 100); ran.className = 'tg-rango'; ran.setAttribute('aria-label', 'Forma de la curva, ρ');
      const cr = campo('ρ', +d.rho.toFixed(3), v => { cambio({ ...d!, rho: v }); refrescar(); }, { titulo: 'Un solo número define la curva: menos de 0,5 es elipse; 0,5, parábola; más de 0,5, hipérbola', min: RHO[0], max: RHO[1], ancho: 46, mensaje: api.mensaje });
      let base: Dibujo | null = null; ran.addEventListener('input', () => { base ??= d!; const v = +ran.value / 100; d = { ...d!, rho: Math.abs(v - 0.5) < 0.012 ? 0.5 : v }; cr.querySelector('input')!.value = String(+d.rho.toFixed(3)).replace('.', ','); if (datos) datos.textContent = medidas(); api.pedirDibujo(); }); ran.addEventListener('change', () => { if (base) { const n = d!; d = base; cambio(n); base = null; refrescar(); } });
      panel.append(h.fila(cr, ran));
    }
    if (!mal0 && f < 2) {
      const m = medidasConica(con(d)); panel.append(h.fila(campo('flecha', +m.flecha.toFixed(2), v => { cambio({ ...d!, v: conFlecha(con(d!), v, origen(d!)).v }); refrescar(); }, { titulo: 'Lo más que se aparta la curva de la línea entre las dos puntas', min: 0.05, max: Math.max(1, +(8 * D).toFixed(1)), unidad: 'm', ancho: 42, mensaje: api.mensaje }),
        campo('largo', +m.largo.toFixed(2), v => { const n = conLargo(con(d!), v, origen(d!)); if (!n) { api.mensaje(`Tiene que ser más larga que la distancia entre las puntas (${fmt(D)} m).`); h.armar(); return; } cambio({ ...d!, v: n.v }); refrescar(); }, { titulo: d.cat ? 'El largo del cable' : 'El largo de la curva', min: 0.1, max: +(20 * D).toFixed(1), unidad: 'm', ancho: 42, mensaje: api.mensaje }),
        h.boton('⇄', 'Para el otro lado', () => { const z = d!, o = origen(z); cambio({ ...z, v: mas(o, me(z.v, o), -1) }); refrescar(); })));
    }
    datos = mk('p', medidas(), 'col-nota'); panel.append(datos);
    if (!editando) {
      panel.append(mk('div', 'Queda como', 'col-sub')); const no = bordeDe() ? undefined : 'Las dos puntas tienen que estar en el borde de la losa, o las dos en la carpintería';
      const sq = segmento('Queda como', [['camino', 'Camino', 'Una línea para muros, columnas o matrices sobre ella'], ['muro', 'Muro', 'Un muro curvo con espesor'], ['borde', 'Borde', 'Pasa a ser parte del borde de la losa o de la carpintería: reemplaza lo que hay entre las dos puntas', no]] as const, queda, k => { queda = k; refrescar(); }, h.boton); sq.classList.add('tg-queda'); panel.append(sq);
    }
    const mal = problema(); if (mal) panel.append(mk('p', `${mal}.`, 'col-nota tg-aviso'));
    if (queda === 'muro') panel.append(h.fila(campo('espesor', esp, v => { esp = v; refrescar(); }, { titulo: 'Espesor del muro', min: 0.05, max: 3, unidad: 'm', ancho: 46, mensaje: api.mensaje })));
    if (queda !== 'borde' && f) panel.append(casillaSeguir(sigue, on => { sigue = on; if (!editando) ponerSeguir(on); }));
    const ok = h.boton('Guardar', 'Enter', guardar), z = h.boton('↶', 'Deshacer (Ctrl+Z)', () => deshacer(false)), y = h.boton('↷', 'Rehacer (Ctrl+Y)', () => deshacer(true)); ok.className = 'tg-poner'; ok.disabled = !!mal; z.setAttribute('aria-label', 'Deshacer'); y.setAttribute('aria-label', 'Rehacer'); z.disabled = !his.hay(false); y.disabled = !his.hay(true);
    panel.append(h.fila(ok, z, y, h.boton(editando ? 'Cancelar' : 'De nuevo', editando ? 'Deja la curva como estaba' : 'Descarta la curva y empieza otra', () => { vaciar(); refrescar(); })));
  }

  // ---------------------------------------------------------------- dibujo
  function capa(v: Vista, g: SVGElement, curva: (k: Curva, cls: string) => void) {
    vista = v; const { X, Y } = v, forma = (z: Vertice[], cls: string) => curva({ id: '', nombre: '', de: 'camino', tramos: tramosDeContorno(z, false) }, cls), lin = (a: Punto, b: Punto) => g.append(el('line', { x1: X(a.x), y1: Y(a.y), x2: X(b.x), y2: Y(b.y), class: 'tg-manija-lin' })), txt = (p: Punto, t: string) => g.append(el('text', { x: X(p.x) + 14, y: Y(p.y) - 10, class: 'tg-medida' }, t));
    if (!d) {
      if (primera) { if (primera.c) curva(primera.c.curva, 'tg-curva'); g.append(el('circle', { cx: X(primera.p.x), cy: Y(primera.p.y), r: 6, class: primera.c ? 'tg-punto fijo' : 'tg-medio' })); }
      if (!cursor) return; const c = h.bajo(cursor.w), q: Punta = c ? { p: c.p, c } : { p: cursor.p, c: null }; if (c) curva(c.curva, 'tg-curva sobre');
      const z = primera && armarDibujo(primera, q); if (z && typeof z !== 'string' && !problemaConica(con(z))) forma(conicaV(con(z)), 'tg-sol previa');
      g.append(el('circle', { cx: X(q.p.x), cy: Y(q.p.y), r: 4, class: 'cursor-colocar' })); txt(cursor.w, c ? `${primera ? 'llega' : 'sale'} tangente ${h.a(c.curva.nombre)}` : 'punto suelto'); return;
    }
    [d.a, d.b].forEach(q => { if (q.c) curva(q.c.curva, 'tg-curva'); });
    if (problemaConica(con(d))) { lin(d.a.p, d.b.p); } else {
      const V = conicaV(con(d)); if (queda === 'muro') { const m = perfilSobreCamino({ v: V, cerrado: false }, esp); if (!('error' in m)) g.append(el('path', { d: caminoSilueta(m.v as Vertice[], X, Y), class: 'curva-muro' })); }
      if (queda === 'borde' && !arr) { const r = conBorde(); if (typeof r !== 'string') g.append(el('path', { d: caminoSilueta(r, X, Y), class: 'tg-borde-nuevo' })); }
      forma(V, 'tg-sol elegida');
    }
    lin(d.a.p, d.v); lin(d.v, d.b.p);
    agarres().forEach(x => { const s = (sobre ?? arr?.k) === x.k ? ' sobre' : ''; g.append(x.k === 'v' ? el('rect', { x: X(x.p.x) - 5, y: Y(x.p.y) - 5, width: 10, height: 10, transform: `rotate(45 ${X(x.p.x)} ${Y(x.p.y)})`, class: 'tg-manija' + s }) : el('circle', { cx: X(x.p.x), cy: Y(x.p.y), r: x.k === 's' ? 5.5 : 7, class: (x.k === 's' ? 'tg-punto' : d![x.k as 'a' | 'b'].c ? 'tg-punto fijo' : 'tg-medio') + s })); });
  }
  return {
    activo: () => activo, instr, llenar, capa, abajo, mueve, arriba, tocar, tecla, soltarTodo, arrastrando: () => !!arr,
    poner: on => { activo = on; vaciar(); cursor = null; if (!on) svg.style.cursor = ''; }, fuera: () => { cursor = null; sobre = null; },
    /** cambió el proyecto o el nivel: las puntas siguen a su curva; si ya no está, quedan sueltas */
    ponerAlDia: cu => {
      const al = (q: Punta): Punta => { if (!q.c) return q; const k = cu.find(z => z.id === q.c!.curva.id); if (!k) return { p: q.p, c: null }; if (JSON.stringify(k.tramos) === JSON.stringify(q.c.curva.tramos)) return q; const c = masCercano(k, q.p); return { p: c.p, c }; };
      if (primera) primera = al(primera); if (!d || arr) return; const a = al(d.a), b = al(d.b); if (a !== d.a || b !== d.b) { d = reV(d, { ...d, a, b }); his.vaciar(); h.armar(); }
    },
  };
}
