/**
 * «Contorno» de la carta Tangentes (pedido del usuario, 25/12). Cuatro maneras de sacar un contorno cerrado:
 *  - Correa: se tocan formas y sale la línea que las abraza, con rectas tangentes entre una y otra.
 *  - Por tangentes: se marca un polígono y la curva apoya en cada lado; mover un vértice cambia solo esa parte.
 *  - Inscripto: el círculo más grande que entra. Circunscripto: el más chico que contiene lo elegido.
 * Las cuentas están en engine/contornosTg.ts.
 */
import { estado, fmt } from './estado';
import { areaSilueta, caminoSilueta, type Punto, type Vertice } from '../engine/silueta';
import { masCercano, tramosDeContorno, type Curva } from '../engine/tangencias';
import { apoyo, desdeContorno, esAbrazo, lazoDe, lazos, leerPorTangentes, LLENO, porTangentes, radioMenor, type Abrazo, type Hecho, type PorTangentes } from '../engine/contornosTg';
import { atar, elementoDe, hacerAbrazo, soltar, tangenciaDe, type CondTangencia } from '../engine/seguirTangencias';
import { recetaEnPlanta } from '../engine/muroCamino';
import { perfilSobreCamino } from '../engine/colocar';
import { dentro } from '../engine/areas';
import type { Vista } from './colocar';
import type { ApiTangentes } from './tangentes';
import { casillaSeguir, opSeguir, ponerSeguir } from './seguir';
import { campo, guardarForma, historia, mk, segmento, tilde, type AyudaModo, type Editando, type ModoTangentes } from './modoTg';

type Que = Abrazo | 'tangentes';
type Queda = 'guia' | 'camino' | 'muro' | 'losa' | 'carpinteria';
type Agarre = { t: 'v' | 's'; i: number };
type Elegida = { /** elemento, o contorno en el inscripto */ id: string; a: string; en: Punto; nombre: string };
const EN: Record<'losa' | 'carpinteria', string> = { losa: 'la losa', carpinteria: 'la carpintería' };

export function montarContornos(api: ApiTangentes, h: AyudaModo): ModoTangentes {
  const { svg, el } = api;
  let activo = false, que: Que = 'correa', elegidas: Elegida[] = [], sep = 0, evitar = true, esp = 0.25, editando: Editando | null = null, sigue = opSeguir.on, edContorno: 'losa' | 'carpinteria' | null = null;
  const queda: Record<Que, Queda> = { correa: 'camino', tangentes: 'camino', inscripto: 'guia', circunscripto: 'guia' };
  let puntos: Punto[] = [], c: PorTangentes | null = null, sel: number | null = null, sobre: Agarre | null = null, arr: { g: Agarre; base: PorTangentes; x: number; y: number; movio: boolean } | null = null;
  const his = historia<PorTangentes>(); let esc = 0, cambiado = false;
  let vista: Vista = { X: x => x, Y: y => y, escala: 1 }, cursor: Punto | null = null, pega: Punto | null = null, datos: HTMLElement | null = null;

  const vaciar = () => { elegidas = []; editando = null; edContorno = null; sigue = opSeguir.on; puntos = []; c = null; sel = null; sobre = null; arr = null; his.vaciar(); cambiado = false; memo = null; prev = null; };
  const refrescar = () => { h.armar(); api.dibujar(); };
  const de = (e: string) => h.curvas().filter(k => elementoDe(k.id) === e);

  // ---------------------------------------------------------------- lo que sale
  const condiciones = (es: Elegida[]): CondTangencia[] => {
    const cs: CondTangencia[] = es.map(e => ({ k: 'abraza', a: e.a, en: e.en }));
    if (que === 'inscripto' && evitar && es.length) { const yo = elementoDe(es[0].a), vistos = new Set([yo, ...(editando ? [`${{ camino: 'c', muro: 'm', guia: 'g' }[editando.que]}:${editando.id}`] : [])]); h.curvas().forEach(k => { const e = elementoDe(k.id); if (/^[hm]:/.test(e) && !vistos.has(e)) { vistos.add(e); cs.push({ k: 'esquiva', a: k.id, en: { ...(k.tramos[0].k === 'recta' ? k.tramos[0].a : k.tramos[0].k === 'arco' ? k.tramos[0].c : k.tramos[0].p[0]) } }); } }); }
    return cs;
  };
  const hacer = (es: Elegida[]) => hacerAbrazo({ que: que as Abrazo, cs: condiciones(es), sep }, de);
  let memo: { k: string; r: Hecho | { error: string } } | null = null, prev: { k: string; r: Hecho | { error: string } } | null = null;
  const clave = (es: Elegida[]) => `${que}|${sep}|${evitar}|${es.map(e => e.a)}`;
  const resultado = (): Hecho | { error: string } | null => {
    if (que === 'tangentes') return c && { v: porTangentes(c) };
    if (!elegidas.length) return null; const k = clave(elegidas); if (memo?.k !== k) memo = { k, r: hacer(elegidas) }; return memo.r;
  };
  const problema = (): string | null => {
    const r = resultado(); if (!r) return null; if ('error' in r) return r.error;
    if (queda[que] === 'muro') { const m = perfilSobreCamino({ v: r.v, cerrado: true }, esp); if ('error' in m) return m.error; }
    return null;
  };

  const instr = (): string => {
    if (que === 'correa') return elegidas.length ? 'Tocá otra forma para sumarla, o una elegida para sacarla.' : 'Correa: tocá las formas que tiene que abrazar (muros, columnas, huecos, caminos, guías).';
    if (que === 'circunscripto') return elegidas.length ? 'Tocá otra forma para que también quede adentro, o una elegida para sacarla.' : 'Circunscripto: tocá la losa, o las formas que tienen que quedar adentro del círculo.';
    if (que === 'inscripto') return elegidas.length ? 'El círculo más grande que entra. Tocá otro contorno para cambiarlo.' : 'Inscripto: tocá adentro de la losa o de otro contorno cerrado.';
    if (c) return 'Arrastrá los vértices (○) o los apoyos (◇), que corren por su lado. Tocá un lado para agregar un vértice.';
    return puntos.length < 3 ? 'Por tangentes: marcá los vértices de un polígono. La curva va a apoyar en cada lado.' : 'Seguí marcando, o tocá el primer punto para cerrar.';
  };

  // ---------------------------------------------------------------- elegir
  const finito = (e: string) => de(e).every(k => k.tramos.every(t => !(t.k === 'recta' && t.inf)));
  /** lo que sumaría un toque ahí */
  const enCursor = (w: Punto): Elegida | string | null => {
    const t = h.bajo(w);
    if (que === 'inscripto') {
      const todos = lazos(h.curvas()); let l = t && todos.find(x => x.id === lazoDe(t.curva.id)), sueltos = todos.filter(x => !/^(m:.*:0|g:.*)$/.test(x.id));
      if (t && !l) return 'Ese contorno no está cerrado. Tocá la losa, la carpintería, un hueco o un camino cerrado.';
      // un toque adentro: el contorno más chico que lo encierra
      if (!l) { sueltos = sueltos.filter(x => dentro(w, puntosDe(x.curvas))).sort((a, b) => Math.abs(area(a.curvas)) - Math.abs(area(b.curvas))); l = sueltos[0]; }
      return l ? { id: l.id, a: l.curvas[0].id, en: t?.p ?? w, nombre: l.curvas[0].nombre } : null;
    }
    if (!t) return null; const e = elementoDe(t.curva.id); if (!finito(e)) return `${t.curva.nombre[0].toUpperCase()}${t.curva.nombre.slice(1)} no tiene fin. Tocá una forma con medida.`;
    return { id: e, a: t.curva.id, en: t.p, nombre: t.curva.nombre };
  };
  const puntosDe = (cs: Curva[]) => cs.flatMap(k => k.tramos.flatMap(T => { const n = T.k === 'recta' ? 1 : 24; return Array.from({ length: n }, (_, i) => { const t = i / n; if (T.k === 'recta') return T.a; if (T.k === 'arco') return { x: T.c.x + T.r * Math.cos(T.a0 + T.da * t), y: T.c.y + T.r * Math.sin(T.a0 + T.da * t) }; const u = 1 - t, [p, q, r, s] = T.p, f = (z: 'x' | 'y') => u * u * u * p[z] + 3 * u * u * t * q[z] + 3 * u * t * t * r[z] + t * t * t * s[z]; return { x: f('x'), y: f('y') }; }); }));
  const area = (cs: Curva[]) => { const p = puntosDe(cs); return p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + (a.x * b.y - b.x * a.y) / 2; }, 0); };
  const alternar = (e: Elegida) => {
    if (que === 'inscripto') elegidas = [e]; else elegidas = elegidas.some(x => x.id === e.id) ? elegidas.filter(x => x.id !== e.id) : [...elegidas, e];
    prev = null; refrescar(); const r = resultado(); api.mensaje(r && 'error' in r ? r.error : instr());
  };
  const todosLosMuros = () => { const ya = new Set(elegidas.map(e => e.id)); h.curvas().forEach(k => { const e = elementoDe(k.id); if (e[0] === 'm' && !ya.has(e)) { ya.add(e); const T = k.tramos[0]; elegidas.push({ id: e, a: k.id, en: masCercano(k, T.k === 'recta' ? T.a : T.k === 'arco' ? T.c : T.p[0]).p, nombre: k.nombre }); } }); refrescar(); };

  // ---------------------------------------------------------------- polígono
  const cambio = (n: PorTangentes) => { if (c) his.anotar(c); c = n; esc = 0; cambiado = true; };
  const cerrarPoligono = () => { if (puntos.length < 3) { api.mensaje('Hacen falta tres puntos por lo menos.'); return; } c = { v: puntos, s: puntos.map(() => 0.5), k: 0.6 }; puntos = []; his.vaciar(); cambiado = true; refrescar(); api.mensaje(instr()); };
  const deContorno = (k: 'losa' | 'carpinteria') => { const r = desdeContorno(api.contorno(k)); if (!r) { api.mensaje('No se pudo sacar un polígono de ahí.'); return; } if (r.v.length > 40) { api.mensaje('Tiene demasiados lados: marcá el polígono a mano.'); return; } c = r; puntos = []; his.vaciar(); cambiado = true; refrescar(); api.mensaje(instr()); };
  const agarres = (): { g: Agarre; p: Punto }[] => (c ? [...c.v.map((p, i) => ({ g: { t: 'v' as const, i }, p })), ...c.v.map((_, i) => ({ g: { t: 's' as const, i }, p: apoyo(c!, i) }))] : []);
  const tocado = (w: Punto, tipo: string): Agarre | null => agarres().map(x => ({ g: x.g, d: Math.hypot(x.p.x - w.x, x.p.y - w.y) * vista.escala })).filter(x => x.d < (tipo === 'touch' ? 24 : 12)).sort((a, b) => a.d - b.d)[0]?.g ?? null;
  /** el lado que está bajo el puntero, y en qué parte */
  const ladoEn = (w: Punto, tol: number) => { let m: { i: number; t: number; d: number; p: Punto } | null = null; c?.v.forEach((a, i) => { const b = c!.v[(i + 1) % c!.v.length], dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, ((w.x - a.x) * dx + (w.y - a.y) * dy) / L)) : 0, p = { x: a.x + t * dx, y: a.y + t * dy }, d = Math.hypot(p.x - w.x, p.y - w.y) * vista.escala; if (d < tol && (!m || d < m.d)) m = { i, t, d, p }; }); return m as { i: number; t: number; d: number; p: Punto } | null; };
  const moverA = (b: PorTangentes, g: Agarre, w: Punto): PorTangentes => {
    if (g.t === 'v') return { ...b, v: b.v.map((q, i) => (i === g.i ? { x: +w.x.toFixed(4), y: +w.y.toFixed(4) } : q)) };
    const a = b.v[g.i], z = b.v[(g.i + 1) % b.v.length], dx = z.x - a.x, dy = z.y - a.y, L = Math.hypot(dx, dy) || 1; let t = Math.max(0.05, Math.min(0.95, ((w.x - a.x) * dx + (w.y - a.y) * dy) / L / L)); if (Math.abs(t - 0.5) * L * vista.escala < 6) t = 0.5;
    return { ...b, s: b.s.map((s, i) => (i === g.i ? t : s)) };
  };
  const borrarVertice = () => { if (!c || sel === null) return; if (c.v.length < 4) { api.mensaje('Con menos de tres vértices no hay contorno.'); return; } const n = c.v.length, i = sel; cambio({ ...c, v: c.v.filter((_, j) => j !== i), s: c.s.map((s, j) => (j === (i - 1 + n) % n ? 0.5 : s)).filter((_, j) => j !== i) }); sel = null; refrescar(); };
  const deshacer = (reh: boolean) => { if (!c) return; const q = his.volver(c, reh); if (!q) { api.mensaje(reh ? 'Nada para rehacer en el contorno.' : 'Nada para deshacer en el contorno.'); return; } c = q; if (sel !== null && sel >= c.v.length) sel = null; refrescar(); };

  // ---------------------------------------------------------------- los que ya están guardados
  type Guardada = { nombre: string; abrir: () => void };
  const guardadas = (): Guardada[] => {
    const p = estado.proyecto;
    if (que !== 'tangentes') return (p.tangencias ?? []).filter(t => t.que === que).map(t => ({ nombre: t.pieza.t === 'camino' ? p.caminos?.find(k => k.id === t.pieza.id)?.nombre || t.pieza.id : t.pieza.t === 'guia' ? `Guía ${t.pieza.id}` : t.pieza.id, abrir: () => {
      vaciar(); const cu = h.curvas(); sep = t.sep ?? 0; if (t.que === 'inscripto') evitar = t.cs.some(x => x.k === 'esquiva');
      elegidas = t.cs.flatMap((x): Elegida[] => { if (x.k !== 'abraza') return []; const k = cu.find(z => elementoDe(z.id) === elementoDe(x.a)); return k ? [{ id: que === 'inscripto' ? lazoDe(x.a) : elementoDe(x.a), a: x.a, en: x.en, nombre: k.nombre }] : []; });
      if (!elegidas.length) { api.mensaje('En este nivel no están las formas que abraza.'); return; }
      editando = { que: t.pieza.t, id: t.pieza.id }; queda[que] = t.pieza.t; if (t.pieza.t === 'muro') esp = p.muros.find(m => m.id === t.pieza.id)?.receta?.e ?? esp; refrescar();
    } }));
    const abre = (r: PorTangentes, q: Queda, ed: Editando | null, k: 'losa' | 'carpinteria' | null, e?: number) => () => { vaciar(); c = r; editando = ed; edContorno = k; queda.tangentes = q; if (e) esp = e; refrescar(); api.mensaje(instr()); };
    const out: Guardada[] = [];
    (['losa', 'carpinteria'] as const).forEach(k => { const r = leerPorTangentes(api.contorno(k)); if (r) out.push({ nombre: EN[k], abrir: abre(r, k, null, k) }); });
    (p.caminos ?? []).forEach(k => { const r = k.cerrado ? leerPorTangentes(k.v as Vertice[]) : null; if (r) out.push({ nombre: k.nombre || k.id, abrir: abre(r, 'camino', { que: 'camino', id: k.id }, null) }); });
    api.muros().forEach(m => { const z = m.receta?.cerrado ? recetaEnPlanta(m) : null, r = z && leerPorTangentes(z.v as Vertice[]); if (r) out.push({ nombre: m.id, abrir: abre(r, 'muro', { que: 'muro', id: m.id }, null, z.e) }); });
    return out;
  };

  const guardar = () => {
    const r = resultado(), mal = problema(); if (!r || 'error' in r || mal) { api.mensaje(mal ?? instr()); return; }
    const q = queda[que], N = { correa: 'La correa', tangentes: 'La curva por tangentes', inscripto: `El círculo inscripto (radio ${r.circ ? fmt(r.circ.r) : ''} m)`, circunscripto: `El círculo circunscripto (radio ${r.circ ? fmt(r.circ.r) : ''} m)` }[que];
    if (q === 'losa' || q === 'carpinteria') { vaciar(); api.ponerContorno(q, r.v); refrescar(); api.mensaje(`${N} ya es ${EN[q]} de este nivel. Ctrl+Z deshace.`); return; }
    const cs = que === 'tangentes' ? [] : condiciones(elegidas), Q = que, S = sep, ed = editando, si = sigue; let no = '';
    const g = guardarForma({ que: q, v: r.v, cerrado: true, circ: r.circ, esp, ed, despues: (p, z) => { if (Q === 'tangentes' || !si) { soltar(p, z); return; } const e = atar(p, api.nivel(), z, Q, cs, false, S || undefined); if (e) no = ` No va a seguir a sus formas: ${e}.`; } });
    if ('error' in g) { api.mensaje(g.error); return; }
    vaciar(); refrescar(); api.mensaje(`${N} quedó como «${g.nombre}».${no || (Q !== 'tangentes' && si ? ' Si las formas cambian, se acomoda.' : '')}`);
  };

  // ---------------------------------------------------------------- punteros
  const abajo = (ev: PointerEvent): boolean => {
    if (que !== 'tangentes' || !c) return false; const g = tocado(api.aMundo(ev), ev.pointerType); if (!g) return false;
    ev.preventDefault(); ev.stopImmediatePropagation(); arr = { g, base: c, x: ev.clientX, y: ev.clientY, movio: false }; try { svg.setPointerCapture(ev.pointerId); } catch { /* sintético */ } return true;
  };
  const mueve = (ev: PointerEvent) => {
    const w = api.aMundo(ev);
    if (!arr) { if (ev.pointerType === 'touch') return; cursor = w; pega = que === 'tangentes' && !c ? api.pegar(ev).p : null; sobre = c ? tocado(w, ev.pointerType) : null; svg.style.cursor = sobre ? 'move' : ''; api.pedirDibujo(); return; }
    if (!arr.movio && Math.hypot(ev.clientX - arr.x, ev.clientY - arr.y) < (ev.pointerType === 'mouse' ? 3 : 7)) return;
    arr.movio = true; cursor = null; c = moverA(arr.base, arr.g, arr.g.t === 'v' && !ev.altKey ? api.pegar(ev).p : w); if (datos) datos.textContent = medidas(); api.pedirDibujo();
  };
  const soltarTodo = () => { if (arr) { c = arr.base; arr = null; api.dibujar(); } };
  const arriba = (ev: PointerEvent) => {
    if (!arr) return; const a = arr; arr = null; if (ev.type === 'pointercancel') { c = a.base; refrescar(); return; }
    if (a.movio) { const n = c!; c = a.base; cambio(n); if (a.g.t === 'v') sel = a.g.i; } else if (a.g.t === 'v') sel = sel === a.g.i ? null : a.g.i;
    refrescar();
  };
  const tocar = (ev: PointerEvent) => {
    const w = api.aMundo(ev), dedo = ev.pointerType === 'touch';
    if (que !== 'tangentes') { const e = enCursor(w); if (!e) { api.mensaje(instr()); return; } if (typeof e === 'string') { api.mensaje(e); return; } alternar(e); return; }
    if (c) {
      const l = ladoEn(w, dedo ? 20 : 10); if (!l) { if (sel !== null) { sel = null; refrescar(); } else api.mensaje(instr()); return; }
      if (c.v.length >= 40) { api.mensaje('Ya tiene cuarenta vértices.'); return; }
      cambio({ ...c, v: [...c.v.slice(0, l.i + 1), { x: +l.p.x.toFixed(4), y: +l.p.y.toFixed(4) }, ...c.v.slice(l.i + 1)], s: [...c.s.slice(0, l.i), 0.5, 0.5, ...c.s.slice(l.i + 1)] }); sel = l.i + 1; refrescar(); api.mensaje('Vértice agregado: arrastralo para darle forma.'); return;
    }
    if (puntos.length > 2 && Math.hypot(puntos[0].x - w.x, puntos[0].y - w.y) * vista.escala < (dedo ? 24 : 13)) { cerrarPoligono(); return; }
    const p = api.pegar(ev).p; if (puntos.length && Math.hypot(puntos[puntos.length - 1].x - p.x, puntos[puntos.length - 1].y - p.y) < 0.05) return;
    if (puntos.length >= 40) { api.mensaje('Hasta cuarenta vértices: tocá el primero para cerrar.'); return; }
    puntos = [...puntos, { x: +p.x.toFixed(4), y: +p.y.toFixed(4) }]; refrescar(); if (puntos.length === 1 || puntos.length === 3) api.mensaje(instr());
  };
  const tecla = (ev: KeyboardEvent): boolean => {
    if ((ev.ctrlKey || ev.metaKey) && /^[zy]$/i.test(ev.key)) { const reh = ev.key.toLowerCase() === 'y' || ev.shiftKey; if (c && (his.hay(false) || his.hay(true))) { deshacer(reh); return true; } if (puntos.length && !reh) { puntos = puntos.slice(0, -1); refrescar(); return true; } return false; }
    if (ev.ctrlKey || ev.metaKey) return false;
    if (ev.key === 'Enter' && !(ev.target as HTMLElement).closest?.('button')) { if (que === 'tangentes' && !c) { if (!puntos.length) return false; cerrarPoligono(); } else if (resultado()) guardar(); else return false; return true; }
    if (ev.key === 'Delete' || ev.key === 'Backspace') { if (c && sel !== null) { borrarVertice(); return true; } if (puntos.length) { puntos = puntos.slice(0, -1); refrescar(); return true; } if (que !== 'tangentes' && elegidas.length && ev.key === 'Backspace') { elegidas = elegidas.slice(0, -1); refrescar(); return true; } return false; }
    if (ev.key !== 'Escape') return false;
    if (arr) { soltarTodo(); return true; } if (sel !== null) { sel = null; refrescar(); return true; }
    if (c && cambiado && Date.now() - esc > 4000) { esc = Date.now(); api.mensaje('Esc otra vez descarta el contorno. «Guardar» lo deja.'); return true; }
    if (c || puntos.length || elegidas.length) { vaciar(); refrescar(); api.mensaje(instr()); return true; }
    return false;
  };

  // ---------------------------------------------------------------- carta
  const medidas = (): string => {
    const r = resultado(); if (!r || 'error' in r) return ''; const A = `Área ${fmt(Math.abs(areaSilueta(r.v)))} m²`; if (r.circ) return `Radio ${fmt(r.circ.r)} m · centro (${fmt(r.circ.c.x)}; ${fmt(r.circ.c.y)}) · ${A[0].toLowerCase()}${A.slice(1)}`;
    const m = radioMenor(r.v); return que === 'tangentes' && isFinite(m) ? `${A} · radio más chico ${fmt(m)} m` : A;
  };
  function llenar(panel: HTMLElement) {
    datos = null;
    const s = segmento('Qué contorno', [['correa', 'Correa', 'La línea que abraza varias formas, con rectas tangentes entre una y otra'], ['tangentes', 'Por tangentes', 'Una curva cerrada que apoya en cada lado de un polígono'], ['inscripto', 'Inscripto', 'El círculo más grande que entra en un contorno'], ['circunscripto', 'Circunscripto', 'El círculo más chico que contiene lo que elijas']] as const, que, k => { if (k === que) return; const es = que !== 'tangentes' && k !== 'tangentes' && que !== 'inscripto' && k !== 'inscripto' && !editando ? elegidas : []; vaciar(); que = k; sep = 0; elegidas = es; refrescar(); api.mensaje(instr()); }, h.boton);
    s.classList.add('tg-sub'); panel.append(s, mk('p', instr(), 'col-instr'));
    const r = resultado(), vacio = que === 'tangentes' ? !c && !puntos.length : !elegidas.length;
    if (que !== 'tangentes') {
      if (elegidas.length > 6) panel.append(mk('p', `${elegidas.length} formas elegidas.`, 'col-nota'));
      else if (elegidas.length) { const l = mk('ul', '', 'tg-lista'); elegidas.forEach(e => { const li = mk('li'); li.append(mk('span', `${que === 'inscripto' ? 'adentro de' : que === 'correa' ? 'abraza' : 'contiene'} ${e.nombre}`), Object.assign(h.boton('✕', 'Sacar', () => { elegidas = elegidas.filter(x => x !== e); refrescar(); }), { className: 'tg-sacar', ariaLabel: `Sacar ${e.nombre}` })); l.append(li); }); panel.append(l); }
      if (que !== 'inscripto' && api.muros().some(m => !elegidas.some(e => e.id === `m:${m.id}`)) && !editando) panel.append(h.fila(h.boton('Todos los muros y columnas', 'Suma todos los del nivel', todosLosMuros)));
    } else if (!c) {
      const b = h.boton('Cerrar', 'Enter, o tocá el primer punto', cerrarPoligono), z = h.boton('↶', 'Sacar el último punto', () => { puntos = puntos.slice(0, -1); refrescar(); }); z.setAttribute('aria-label', 'Sacar el último punto'); b.disabled = puntos.length < 3;
      if (puntos.length) panel.append(h.fila(b, z)); else panel.append(mk('div', 'O usar los lados de', 'col-sub'), h.fila(h.boton('La losa', 'El polígono sale de los lados de la losa de este nivel', () => deContorno('losa')), ...(api.contorno('carpinteria').length ? [h.boton('La carpintería', 'El polígono sale de los lados de la carpintería', () => deContorno('carpinteria'))] : [])));
    }
    if (vacio) { const gs = guardadas().slice(0, 8); if (gs.length) panel.append(mk('div', 'Corregir uno que ya está', 'col-sub'), h.fila(...gs.map(g => h.boton(g.nombre, 'Lo abre para corregirlo', g.abrir)))); return; }
    if (que === 'tangentes') {
      if (!c) return;
      const ran = mk('input'); ran.type = 'range'; ran.min = String(LLENO[0] * 100); ran.max = String(LLENO[1] * 100); ran.step = '1'; ran.value = String(c.k * 100); ran.className = 'tg-rango'; ran.setAttribute('aria-label', 'Cuánto se pega a los vértices'); const lab = mk('label', '', 'col-campo tg-ancho'); lab.append('redonda', ran, 'pegada'); lab.title = 'Hacia la derecha, la curva se acerca más a los vértices del polígono';
      let base: PorTangentes | null = null; ran.addEventListener('input', () => { base ??= c!; c = { ...c!, k: +ran.value / 100 }; if (datos) datos.textContent = medidas(); api.pedirDibujo(); }); ran.addEventListener('change', () => { if (base) { const n = c!; c = base; cambio(n); base = null; refrescar(); } });
      panel.append(lab);
      const cen = h.boton('Apoyos al medio', 'Cada apoyo vuelve al medio de su lado', () => { cambio({ ...c!, s: c!.s.map(() => 0.5) }); refrescar(); }), bor = h.boton('Borrar vértice', 'Supr', borrarVertice); cen.disabled = c.s.every(x => Math.abs(x - 0.5) < 1e-6); bor.disabled = sel === null || c.v.length < 4; panel.append(h.fila(cen, bor));
    } else {
      panel.append(h.fila(campo(que === 'inscripto' ? 'separación hacia adentro' : 'separación', sep, v => { sep = v; refrescar(); }, { titulo: que === 'inscripto' ? 'Cuánto queda entre el círculo y lo que toca' : 'Cuánto queda entre la línea y las formas; las esquinas se redondean con ese radio', min: 0, max: 50, unidad: 'm', mensaje: api.mensaje })));
      if (que === 'inscripto') panel.append(tilde('sin pisar huecos ni muros', evitar, on => { evitar = on; refrescar(); }, 'El círculo esquiva los huecos, los muros y las columnas de este nivel'));
    }
    datos = mk('p', medidas(), 'col-nota'); panel.append(datos);
    const circ = que === 'inscripto' || que === 'circunscripto', q = queda[que];
    if (!editando && !edContorno) {
      panel.append(mk('div', 'Queda como', 'col-sub'));
      const ops = [['guia', 'Guía', 'Un círculo guía: el imán lo toma'], ['camino', 'Camino', 'Una línea para muros, columnas o matrices sobre ella'], ['muro', 'Muro', 'Un muro cerrado, en anillo'], ['losa', 'Losa', 'Reemplaza la losa de este nivel'], ['carpinteria', 'Carpintería', 'Reemplaza la carpintería de este nivel']] as const;
      const sq = segmento('Queda como', ops.filter(([k]) => (circ || k !== 'guia') && (que !== 'inscripto' || (k !== 'losa' && k !== 'carpinteria'))), q, k => { queda[que] = k; refrescar(); }, h.boton); sq.classList.add('tg-queda5'); panel.append(sq);
    }
    const mal = problema(); if (mal) panel.append(mk('p', mal, 'col-nota tg-aviso'));
    if (q === 'muro') panel.append(h.fila(campo('espesor', esp, v => { esp = v; refrescar(); }, { titulo: 'Espesor del muro', min: 0.05, max: 3, unidad: 'm', ancho: 46, mensaje: api.mensaje })));
    if (que !== 'tangentes' && q !== 'losa' && q !== 'carpinteria') { const l = casillaSeguir(sigue, on => { sigue = on; if (!editando) ponerSeguir(on); }); l.lastChild!.textContent = 'se acomoda si las formas cambian'; l.title = 'Si después movés, agrandás o borrás una de las formas, se vuelve a calcular sola. Se suelta en esta misma carta'; panel.append(l); }
    const ok = h.boton('Guardar', 'Enter', guardar); ok.className = 'tg-poner'; ok.disabled = !r || !!mal;
    const z = h.boton('↶', 'Deshacer (Ctrl+Z)', () => deshacer(false)), y = h.boton('↷', 'Rehacer (Ctrl+Y)', () => deshacer(true)); z.setAttribute('aria-label', 'Deshacer'); y.setAttribute('aria-label', 'Rehacer'); z.disabled = !his.hay(false); y.disabled = !his.hay(true);
    panel.append(h.fila(ok, ...(c ? [z, y] : []), h.boton(editando || edContorno ? 'Cancelar' : 'De nuevo', editando || edContorno ? 'Lo deja como estaba' : 'Descarta y empieza otro', () => { vaciar(); refrescar(); })));
  }

  // ---------------------------------------------------------------- dibujo
  function capa(v: Vista, g: SVGElement, curva: (k: Curva, cls: string) => void) {
    vista = v; const { X, Y } = v, forma = (z: Vertice[], cls: string) => curva({ id: '', nombre: '', de: 'camino', tramos: tramosDeContorno(z) }, cls), txt = (p: Punto, t: string) => g.append(el('text', { x: X(p.x) + 14, y: Y(p.y) - 10, class: 'tg-medida' }, t));
    const pinta = (r: Hecho, cls: string) => { if (queda[que] === 'losa' || queda[que] === 'carpinteria') g.append(el('path', { d: caminoSilueta(r.v, X, Y), class: 'tg-borde-nuevo' })); if (queda[que] === 'muro') { const m = perfilSobreCamino({ v: r.v, cerrado: true }, esp); if (!('error' in m)) g.append(el('path', { d: [m.v, ...(m.huecos ?? [])].map(z => caminoSilueta(z as Vertice[], X, Y)).join(' '), class: 'curva-muro', 'fill-rule': 'evenodd' })); } forma(r.v, cls); };
    if (que !== 'tangentes') {
      const suya = (e: Elegida) => h.curvas().filter(k => (que === 'inscripto' ? lazoDe(k.id) : elementoDe(k.id)) === e.id), en = cursor && enCursor(cursor), e = en && typeof en !== 'string' ? en : null, ya = !!e && elegidas.some(x => x.id === e.id);
      elegidas.forEach(x => suya(x).forEach(k => curva(k, 'tg-curva'))); if (e) suya(e).forEach(k => curva(k, 'tg-curva sobre'));
      const r = resultado(); let previa: Hecho | null = null;
      if (e && !(ya && que === 'inscripto')) { const es = que === 'inscripto' ? [e] : ya ? elegidas.filter(x => x.id !== e.id) : [...elegidas, e]; if (es.length) { const k = clave(es); if (prev?.k !== k) prev = { k, r: hacer(es) }; if (!('error' in prev.r)) previa = prev.r; } }
      if (r && !('error' in r)) { pinta(r, 'tg-sol elegida'); if (r.circ) { r.circ.toques.forEach(p => g.append(el('circle', { cx: X(p.x), cy: Y(p.y), r: 4, class: 'tg-punto' }))); g.append(el('path', { d: `M${X(r.circ.c.x) - 6} ${Y(r.circ.c.y)}h12M${X(r.circ.c.x)} ${Y(r.circ.c.y) - 6}v12`, class: 'tg-centro' })); } }
      if (previa) forma(previa.v, r ? 'tg-sol' : 'tg-sol previa');
      if (e) txt(cursor!, ya ? (que === 'inscripto' ? e.nombre : `sacar ${e.nombre}`) : que === 'inscripto' ? `en ${e.nombre}` : `${elegidas.length ? 'sumar' : que === 'correa' ? 'abrazar' : 'contener'} ${e.nombre}`); else if (typeof en === 'string' && cursor) txt(cursor, 'no se puede');
      return;
    }
    const linea = (ps: Punto[], cls: string, cerrada = false) => g.append(el('path', { d: 'M' + ps.map(p => `${X(p.x).toFixed(1)} ${Y(p.y).toFixed(1)}`).join('L') + (cerrada ? 'Z' : ''), class: cls }));
    if (!c) {
      const con = pega && !(puntos.length > 2 && cursor && Math.hypot(puntos[0].x - cursor.x, puntos[0].y - cursor.y) * v.escala < 13) ? [...puntos, pega] : puntos, cierra = pega && con === puntos && puntos.length > 2;
      if (con.length > 1) linea(con, 'tg-poligono', con.length > 2); if (con.length > 2 && Math.hypot(con[con.length - 1].x - con[con.length - 2].x, con[con.length - 1].y - con[con.length - 2].y) > 0.02) forma(porTangentes({ v: con, s: con.map(() => 0.5), k: 0.6 }), 'tg-sol previa');
      puntos.forEach((p, i) => g.append(el('circle', { cx: X(p.x), cy: Y(p.y), r: i ? 4 : 6, class: `tg-medio${!i && cierra ? ' sel' : ''}` }))); if (pega && con !== puntos) g.append(el('circle', { cx: X(pega.x), cy: Y(pega.y), r: 4, class: 'cursor-colocar' })); if (cierra) txt(puntos[0], 'cerrar'); return;
    }
    linea(c.v, 'tg-poligono', true); pinta({ v: porTangentes(c) }, 'tg-sol elegida');
    if (cursor && !sobre && !arr) { const l = ladoEn(cursor, 10); if (l) g.append(el('circle', { cx: X(l.p.x), cy: Y(l.p.y), r: 4, class: 'cursor-colocar' })); }
    agarres().reverse().forEach(x => { const s = JSON.stringify(sobre ?? arr?.g) === JSON.stringify(x.g) ? ' sobre' : ''; g.append(x.g.t === 's' ? el('rect', { x: X(x.p.x) - 4.5, y: Y(x.p.y) - 4.5, width: 9, height: 9, transform: `rotate(45 ${X(x.p.x)} ${Y(x.p.y)})`, class: 'tg-manija' + s }) : el('circle', { cx: X(x.p.x), cy: Y(x.p.y), r: 6, class: 'tg-medio' + (x.g.i === sel ? ' sel' : '') + s })); });
  }
  return {
    activo: () => activo, instr, llenar, capa, abajo, mueve, arriba, tocar, tecla, soltarTodo, arrastrando: () => !!arr,
    poner: on => { activo = on; vaciar(); cursor = null; pega = null; if (!on) svg.style.cursor = ''; },
    fuera: () => { cursor = null; pega = null; sobre = null; },
    ponerAlDia: cu => {
      memo = null; prev = null; if (que === 'tangentes') return; const n = elegidas.length, hay = new Set(cu.map(k => (que === 'inscripto' ? lazoDe(k.id) : elementoDe(k.id)))); elegidas = elegidas.filter(e => hay.has(e.id));
      if (editando && !(tangenciaDe(estado.proyecto, { t: editando.que, id: editando.id }) && esAbrazo(que))) editando = null; if (elegidas.length !== n || n) h.armar();
    },
  };
}
