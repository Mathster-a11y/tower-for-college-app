/**
 * Carta «Tangentes» (pedido del usuario, 25/12): rectas y círculos tangentes a cualquier curva de la planta (losa,
 * carpintería, huecos, muros, caminos y guías).
 *
 * Se juntan condiciones hasta que alcanzan: tocar una curva suma «tangente a…», tocar un lugar vacío suma «pasa por…», y
 * se puede escribir el radio o el ángulo. La carta cuenta cuántas faltan. Con la última salen todas las soluciones
 * numeradas: se toca una (o su número) y queda como guía, camino, muro o parte del borde.
 *
 * Las demás herramientas de la carta (curva libre, cónica, contorno, suavizar) son «modos» (modoTg.ts), cada una en su archivo: acá se les
 * pasan los toques y se comparte la carta.
 */
import { estado, fmt } from './estado';
import type { Muro, Proyecto } from '../engine/modelo';
import type { Punto, Vertice } from '../engine/silueta';
import { idGuia, rectaPorDosPuntos, type Guia } from '../engine/guias';
import { muroSobreCamino } from '../engine/colocar';
import { caminoDe, curvasDePlanta, faltan, masCercano, PIDE, porQueNo, puntoTramo, resolver, segmentoEntre, tramosDeContorno, unirAlContorno, vale, type Condicion, type Contacto, type Curva, type Figura, type Solucion } from '../engine/tangencias';
import type { ApiPlanta, Vista } from './colocar';
import { opGuias } from './guias';
import { montarLibre } from './curvaLibre';
import { montarSuavizar } from './suavizar';
import { montarConica } from './conica';
import { montarContornos } from './contornosTg';
import type { ModoTangentes } from './modoTg';
import { opIman, ponerIman } from './imanTangente';
import { atar, correr, elementoDe, mantenerTangencias, type CondTangencia, type PiezaTangente } from '../engine/seguirTangencias';
import { casillaSeguir, enFoco, listaSeguidas, opSeguir, papel, ponerSeguir, sacarFoco } from './seguir';

export interface ApiTangentes extends ApiPlanta {
  nivel: () => number;
  /** los muros que se ven en el nivel */
  muros: () => Muro[];
  /** la planta tiene que saber de un dedo que se quedó la carta, para que con otro se pueda pellizcar */
  anotarPuntero: (ev: PointerEvent) => void;
  contorno: (que: 'losa' | 'carpinteria') => Vertice[];
  ponerContorno: (que: 'losa' | 'carpinteria', v: Vertice[]) => void;
}
type Toca = 'auto' | 'punto' | 'contacto';
type NombreModo = 'libre' | 'conica' | 'contorno' | 'suavizar';
type Queda = 'guia' | 'entre' | 'entero' | 'muro' | 'borde';
const num = (t: string) => { const v = parseFloat(t.replace(',', '.')); return isFinite(v) ? v : NaN; };
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const MAX = 12;

export function montarTangentes(api: ApiTangentes) {
  const { svg, el } = api;
  let abierto = false, fig: Figura | null = null, cs: Condicion[] = [], sols: Solucion[] = [], sobre = 0, cursor: { p: Punto; w: Punto } | null = null;
  let toca: Toca = 'auto', otro = false;
  const queda: Record<Figura, Queda> = { recta: 'guia', circulo: 'guia' }, op = { esp: 0.25 };
  let vista: Vista = { X: x => x, Y: y => y, escala: 1 };

  const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Tangentes';
  b.title = 'Rectas y círculos tangentes a cualquier curva: desde un punto, a dos curvas, a tres, con un radio… Si hay varias soluciones, elegís cuál';
  const panel = document.createElement('div'); panel.className = 'calco-panel colocar-panel tangentes-panel'; panel.hidden = true;
  api.dock.appendChild(panel);

  // ---------------------------------------------------------------- estado
  const falta = () => (fig ? faltan(fig, cs) : 0);
  const limpiar = () => { cs = []; sols = []; sobre = 0; otro = false; };
  const esModo = (f: Figura | NombreModo | null): f is NombreModo => !!f && f in modos;
  const poner = (f: Figura | NombreModo | null) => { sacarFoco(); fig = esModo(f) ? null : f; (Object.keys(modos) as NombreModo[]).forEach(k => { if (k === f || modos[k].activo()) modos[k].poner(k === f); }); limpiar(); cursor = null; api.activar(!!f); svg.classList.toggle('colocando', !!f); armar(); api.dibujar(); if (f) api.mensaje(instr()); };
  const modo = (): ModoTangentes | null => Object.values(modos).find(m => m.activo()) ?? null;
  const usando = () => !!fig || !!modo();
  const abrir = (f: Figura | NombreModo | null = null) => { abierto = true; panel.classList.remove('plegado'); document.dispatchEvent(new CustomEvent('torre:panel-planta', { detail: 'tangentes' })); poner(f); };
  const cerrar = () => { if (!abierto && !usando()) return; abierto = false; fig = null; modo()?.poner(false); limpiar(); svg.classList.remove('colocando'); armar(); };
  b.addEventListener('click', () => { if (abierto) { const usaba = usando(); cerrar(); if (usaba) api.activar(false); api.dibujar(); } else abrir(); });
  document.addEventListener('torre:panel-planta', ev => { if ((ev as CustomEvent).detail !== 'tangentes') cerrar(); });

  const curvas = (): Curva[] => curvasDePlanta(estado.proyecto, api.nivel(), { muros: api.muros(), guias: opGuias.ver });
  let memo: { clave: unknown; n: number; v: Curva[] } | null = null;
  const curvasMemo = () => { const clave = estado.proyecto, n = api.nivel(); if (!memo || memo.clave !== clave || memo.n !== n || !cursor) memo = { clave, n, v: curvas() }; return memo.v; };
  estado.suscribir(() => { memo = null; vieja = true; });
  /** cambió el proyecto o el nivel: las condiciones siguen a su curva, y la que ya no está se saca */
  let vieja = false, nivelDe = -1;
  const ponerAlDia = () => {
    const n = api.nivel(); if (!vieja && n === nivelDe) return;
    vieja = false; nivelDe = n; modo()?.ponerAlDia(curvas()); if (!cs.length) return;
    const hay = new Map(curvas().map(c => [c.id, c])); let cambio = false;
    cs = cs.flatMap((c): Condicion[] => {
      const de = c.k === 'tangente' ? c.curva : c.k === 'contacto' ? c.c.curva : null; if (!de) return [c];
      const z = hay.get(de.id); if (z && JSON.stringify(z.tramos) === JSON.stringify(de.tramos)) return [c];
      cambio = true; if (!z) return [];
      return [c.k === 'tangente' ? { ...c, curva: z } : { k: 'contacto', c: masCercano(z, (c as { c: Contacto }).c.p) }];
    });
    if (cambio) { sobre = 0; sols = fig && falta() === 0 ? resolver(fig, cs, 12) : []; armar(); }
  };
  /** la curva que está bajo el puntero */
  const bajo = (w: Punto): (Contacto & { d: number }) | null => {
    const tol = 13 / vista.escala; let m: (Contacto & { d: number }) | null = null;
    for (const c of curvasMemo()) { const x = masCercano(c, w); if (x.d <= tol && (!m || x.d < m.d - 1e-9)) m = x; }
    return m;
  };
  const recta = (c: Curva) => c.tramos.every(t => t.k === 'recta');
  const angDe = (c: Contacto) => { const t = c.curva.tramos[c.tramo]; return t.k === 'recta' ? ((Math.atan2(t.b.y - t.a.y, t.b.x - t.a.x) * 180) / Math.PI + 180) % 180 : 0; };
  /** lo que sumaría un toque ahí */
  const condicionEn = (w: Punto, p: Punto): Condicion | string => {
    const c = bajo(w);
    if (toca === 'contacto') return !c ? 'Tocá sobre la curva, en el lugar exacto del contacto.' : fig === 'recta' && recta(c.curva) ? 'Eso es una recta: su tangente es ella misma. Tocá una curva.' : { k: 'contacto', c };
    if (toca === 'auto' && c) {
      if (fig === 'recta' && recta(c.curva)) return cs.some(x => x.k === 'direccion') ? 'La dirección ya está elegida: tocá una curva o un punto.' : { k: 'direccion', ang: angDe(c), nombre: c.curva.nombre, c };
      return { k: 'tangente', curva: c.curva, cerca: w };
    }
    // un punto por donde pasa: con el imán de siempre; sobre una curva, justo en ella
    return { k: 'punto', p: c && Math.hypot(c.p.x - p.x, c.p.y - p.y) < 0.06 ? c.p : p };
  };
  const a = (n: string) => (n.startsWith('el ') ? `al ${n.slice(3)}` : `a ${n}`);
  const texto = (c: Condicion): string => (c.k === 'tangente' ? `tangente ${a(c.curva.nombre)}` : c.k === 'punto' ? `pasa por (${fmt(c.p.x)}; ${fmt(c.p.y)})` : c.k === 'contacto' ? `toca ${a(c.c.curva.nombre)} justo en (${fmt(c.c.p.x)}; ${fmt(c.c.p.y)})` : c.k === 'radio' ? `radio ${fmt(c.r)} m` : c.nombre ? `paralela ${a(c.nombre)}` : `a ${fmt(c.ang, 1)}°`);

  const instr = (): string => {
    const m = modo(); if (m) return m.instr();
    if (!fig) return 'Tangentes: elegí una herramienta de la carta y tocá la planta: con «Recta» o «Círculo», una curva suma una tangencia; un lugar vacío, un punto por donde pasa.';
    const n = falta();
    if (n === 0) return sols.length ? (sols.length === 1 ? 'Hay una sola: tocala para ponerla.' : `Hay ${sols.length} soluciones: tocá la que querés, o su número.`) : porQueNo(fig, cs);
    if (!cs.length) return fig === 'recta' ? 'Recta tangente: tocá una curva.' : 'Círculo tangente: tocá la primera curva.';
    const q = n === 1 ? 'Falta 1 condición' : `Faltan ${n} condiciones`;
    return `${q}: ${fig === 'recta' ? 'otra curva, un punto, una recta paralela o el ángulo.' : cs.some(c => c.k === 'radio') ? 'otra curva o un punto por donde pase.' : 'otra curva, un punto por donde pase o el radio.'}`;
  };

  /** después de cambiar las condiciones: si alcanzan, busca las soluciones */
  const alCambiar = (ultima?: Condicion) => {
    sols = []; sobre = 0;
    if (fig && falta() === 0) {
      sols = resolver(fig, cs, 12);
      // el último toque no dio nada: se saca, para probar en otro lado (con el radio o el ángulo escritos, se corrigen ahí)
      if (!sols.length && ultima && !cs.some(c => c.k === 'radio' || (c.k === 'direccion' && !c.nombre))) { const t = porQueNo(fig, cs); cs = cs.filter(c => c !== ultima); api.mensaje(t); armar(); api.dibujar(); return; }
    }
    armar(); api.dibujar(); api.mensaje(instr());
  };
  const sumar = (c: Condicion) => {
    if (!fig) return;
    if (falta() === 0 && !sols.length) { const i = cs.map(x => x.k !== 'radio' && !(x.k === 'direccion' && !x.nombre)).lastIndexOf(true); if (i >= 0) cs.splice(i, 1); }
    // tocar el contacto fijo de una curva que ya estaba: la reemplaza
    if (c.k === 'contacto') cs = cs.filter(x => !(x.k === 'tangente' && x.curva.id === c.c.curva.id));
    if (c.k === 'punto' && cs.some(x => x.k === 'punto' && Math.hypot(x.p.x - c.p.x, x.p.y - c.p.y) < 1e-3)) { api.mensaje('Ese punto ya está. Tocá otro.'); return; }
    if (vale(c) > falta()) { api.mensaje(`Un contacto fijo vale por dos condiciones y falta ${falta()}. Sacá una de la lista, o cambiá a «Según toque».`); return; }
    cs = [...cs, c]; alCambiar(c);
  };
  /** el radio o el ángulo escritos (vacío = libre) */
  const escribir = (v: number | null) => {
    if (!fig) return;
    const k = fig === 'recta' ? 'direccion' : 'radio', sin = cs.filter(c => c.k !== k), nueva: Condicion | null = v === null ? null : fig === 'recta' ? { k: 'direccion', ang: v } : { k: 'radio', r: v };
    if (nueva && faltan(fig, sin) < 1) { api.mensaje(`Con eso serían demasiadas condiciones. Sacá una de la lista y volvé a escribir el ${fig === 'recta' ? 'ángulo' : 'radio'}.`); armar(); return; }
    cs = nueva ? [...sin, nueva] : sin; alCambiar();
  };

  // ---------------------------------------------------------------- cómo queda
  const bordeDe = (s: Solucion | undefined): 'losa' | 'carpinteria' | null => { const [x, y] = s?.toques ?? []; return s && s.toques.length === 2 && x.curva && y.curva && x.curva.de === y.curva.de && (x.curva.de === 'losa' || x.curva.de === 'carpinteria') ? x.curva.de : null; };
  const poderQueda = (q: Queda, s: Solucion | undefined): string | null => {
    if (!s) return null;
    if (q === 'borde') { const de = bordeDe(s); if (!de) return 'Los dos contactos tienen que estar en el borde de la losa, o los dos en la carpintería'; const r = unirAlContorno(api.contorno(de), s); return 'error' in r ? r.error : null; }
    if ((q === 'entre' || (q === 'muro' && s.t === 'recta')) && s.toques.length < 2) return 'Hacen falta dos contactos para que tenga principio y fin';
    return null;
  };
  /** lo que quedaría dibujado (para la vista previa) */
  const forma = (s: Solucion): { v: Vertice[]; cerrado: boolean } | null => {
    const q = queda[s.t];
    if (q === 'guia' || poderQueda(q, s)) return null;
    if (q === 'borde') { const de = bordeDe(s)!, r = unirAlContorno(api.contorno(de), s); return 'error' in r ? null : { v: r[otro && r.length > 1 ? 1 : 0], cerrado: true }; }
    const c = caminoDe(s, q === 'entero' ? 'entero' : 'entre', otro); return c ? { v: c.v, cerrado: c.cerrado } : null;
  };
  /** las condiciones de ahora, con el contacto de la solución elegida, para que la pieza siga a sus curvas */
  const condiciones = (s: Solucion): CondTangencia[] => {
    const libres = s.toques.filter(t => t.curva);
    return cs.map((c): CondTangencia => {
      if (c.k === 'punto' || c.k === 'radio') return { ...c };
      if (c.k === 'direccion') return { k: 'direccion', ang: c.ang, ...(c.c ? { a: c.c.curva.id, en: c.c.p } : {}) };
      const id = c.k === 'tangente' ? c.curva.id : c.c.curva.id, i = libres.findIndex(t => t.curva!.id === id), t = i >= 0 ? libres.splice(i, 1)[0] : null;
      return { k: c.k, a: id, en: t ? t.p : c.k === 'tangente' ? c.cerca : c.c.p };
    });
  };
  const colocar = (s: Solucion) => {
    let noSigue = '';
    const seguir = (p: Proyecto, z: PiezaTangente) => { if (opSeguir.on) { const e = atar(p, api.nivel(), z, s.t, condiciones(s), s.fuera); if (e) noSigue = ` No va a seguir a sus curvas: ${e}.`; } };
    const q = queda[s.t], no = poderQueda(q, s), tg = s.toques.some(t => t.curva) ? ' tangente' : '', que = s.t === 'recta' ? `Recta${tg}` : `Círculo${tg} de radio ${fmt(s.r)} m`;
    if (no) { api.mensaje(`${no}. Elegí otra opción en «Queda como».`); return; }
    if (q === 'guia') {
      estado.cambiar(p => { const gs = (p.guias ??= []), id = idGuia(gs); gs.push((s.t === 'recta' ? { id, t: 'recta', ...rectaPorDosPuntos(s.toques[0]?.p ?? s.p, { x: (s.toques[0]?.p ?? s.p).x + s.u.x, y: (s.toques[0]?.p ?? s.p).y + s.u.y }) } : { id, t: 'circulo', c: { x: +s.c.x.toFixed(4), y: +s.c.y.toFixed(4) }, r: +s.r.toFixed(4) }) as Guia); seguir(p, { t: 'guia', id }); });
      opGuias.ver = true; api.mensaje(`${que}: quedó como guía. El imán la toma.${noSigue}`);
    } else {
      const f = forma(s); if (!f) return;
      if (q === 'borde') { api.ponerContorno(bordeDe(s)!, f.v); api.mensaje(`${s.t === 'recta' ? 'La recta' : `El arco de radio ${fmt(s.r)} m`} ya es parte del borde de ${bordeDe(s) === 'losa' ? 'la losa' : 'la carpintería'}, sin quiebres.`); }
      else if (q === 'muro') {
        let err = '';
        estado.cambiar(p => { const r = muroSobreCamino(p, { id: '', nombre: '', ...f }, op.esp, estado.contexto ?? undefined, 'eje'); if ('error' in r) err = r.error; else { estado.multi = { m: [], g: [] }; estado.grupoSel = null; estado.seleccion = r.id; seguir(p, { t: 'muro', id: r.id }); } });
        if (err) { api.mensaje(err); return; }
        api.mensaje(`${que}: quedó como muro de ${fmt(op.esp)} m (${estado.seleccion}).${noSigue}`);
      } else {
        const usados = new Set((estado.proyecto.caminos ?? []).map(c => c.id)); let k = 1; while (usados.has(`c${k}`)) k++;
        estado.cambiar(p => { (p.caminos ??= []).push({ id: `c${k}`, nombre: `Camino ${k}`, v: f.v, cerrado: f.cerrado }); seguir(p, { t: 'camino', id: `c${k}` }); });
        api.mensaje(`${que}: quedó como «Camino ${k}». En «Colocar» se puede unir, hacer muro o repartir piezas sobre él.${noSigue}`);
      }
    }
    limpiar(); armar(); api.dibujar();
  };

  // ---------------------------------------------------------------- toques
  const distSol = (s: Solucion, w: Punto) => {
    if (s.t === 'circulo') return Math.abs(Math.hypot(w.x - s.c.x, w.y - s.c.y) - s.r);
    return Math.abs((w.x - s.p.x) * s.u.y - (w.y - s.p.y) * s.u.x);
  };
  let rotulos: { i: number; x: number; y: number }[] = [];
  /** la solución bajo el puntero: primero los números, después la línea más cercana */
  const solEn = (w: Punto, tolPx: number): number => {
    const px = vista.X(w.x), py = vista.Y(w.y), r = rotulos.map(z => ({ i: z.i, d: Math.hypot(z.x - px, z.y - py) })).sort((x, y) => x.d - y.d)[0];
    if (r && r.d < tolPx + 4) return r.i;
    const m = sols.slice(0, MAX).map((s, i) => ({ i, d: distSol(s, w) * vista.escala })).sort((x, y) => x.d - y.d)[0];
    return m && m.d < tolPx ? m.i : -1;
  };
  const tocar = (ev: PointerEvent) => {
    const w = api.aMundo(ev);
    if (falta() === 0 && sols.length) {
      const i = solEn(w, ev.pointerType === 'mouse' ? 14 : 22);
      if (i < 0) { api.mensaje(`Tocá una de las ${sols.length} soluciones o su número (Esc vuelve un paso).`); return; }
      sobre = i; colocar(sols[i]); return;
    }
    const c = condicionEn(w, api.pegar(ev).p);
    if (typeof c === 'string') { api.mensaje(c); return; }
    sumar(c);
  };
  // el toque vale al soltar y sin haberse movido: así se puede desplazar y pellizcar con el dedo sin sumar condiciones
  let ap: { id: number; x: number; y: number } | null = null; const dedos = new Set<number>();
  window.addEventListener('pointerdown', ev => { dedos.add(ev.pointerId); if (dedos.size > 1) { ap = null; modo()?.soltarTodo(); } }, true);   // (el segundo dedo puede caer fuera del dibujo, o quedárselo el pellizco)
  svg.addEventListener('pointerdown', ev => { if (ev.button === 0 && dedos.size <= 1 && modo()?.abajo(ev)) { ap = null; return; } ap = usando() && ev.button === 0 && dedos.size === 1 ? { id: ev.pointerId, x: ev.clientX, y: ev.clientY } : null; if (ap) ev.preventDefault(); });
  const suelta = (ev: PointerEvent) => { dedos.delete(ev.pointerId); const m = modo(); if (m?.arrastrando()) { m.arriba(ev); return; } const a = ap; if (!a || a.id !== ev.pointerId) return; ap = null; if (ev.type === 'pointerup' && usando() && Math.hypot(ev.clientX - a.x, ev.clientY - a.y) < (ev.pointerType === 'mouse' ? 5 : 11)) (m ? m.tocar : tocar)(ev); };
  window.addEventListener('pointerup', suelta); window.addEventListener('pointercancel', suelta);
  svg.addEventListener('pointermove', ev => {
    const m = modo(); if (m) { m.mueve(ev); return; }
    if (!fig || (ev.pointerType === 'touch')) return;
    const w = api.aMundo(ev); cursor = { w, p: api.pegar(ev).p };
    if (falta() === 0 && sols.length) { const i = solEn(w, 16); if (i >= 0 && i !== sobre) { sobre = i; armar(); } }
    api.pedirDibujo();
  });
  // con la carta abierta y sin dibujar: arrastrar un camino o una guía lo mueve, y se ve en vivo cómo lo siguen
  type Mov = { id: number; z: PiezaTangente; w: Punto; x: number; y: number; d: Punto; movio: boolean };
  let mov: Mov | null = null, agarrable = false;
  const paraMover = (ev: PointerEvent): PiezaTangente | null => {
    if (!abierto || usando() || svg.classList.contains('colocando') || (ev.target as Element).closest?.('[data-muro], [data-h]')) return null;
    const w = api.aMundo(ev), tol = (ev.pointerType === 'mouse' ? 7 : 16) / vista.escala; let m: { d: number; e: string } | null = null;
    for (const c of curvasDePlanta(estado.proyecto, api.nivel(), { muros: [], guias: opGuias.ver })) { const e = elementoDe(c.id); if (!/^[cg]:/.test(e)) continue; const x = masCercano(c, w); if (x.d <= tol && (!m || x.d < m.d)) m = { d: x.d, e }; }
    if (!m) return null;
    const id = m.e.slice(2); return m.e[0] === 'c' ? { t: 'camino', id } : estado.proyecto.guias?.find(g => g.id === id)?.deEjes ? null : { t: 'guia', id };   // (los ejes de la grilla se mueven desde sus reglas)
  };
  svg.addEventListener('pointerdown', ev => {
    if (mov) { mov = null; api.dibujar(); return; }                    // un segundo dedo: es un pellizco
    if (ev.button !== 0) return;
    const z = paraMover(ev); if (!z) return;
    ev.preventDefault(); ev.stopImmediatePropagation(); api.anotarPuntero(ev); mov = { id: ev.pointerId, z, w: api.aMundo(ev), x: ev.clientX, y: ev.clientY, d: { x: 0, y: 0 }, movio: false };
    try { svg.setPointerCapture(ev.pointerId); } catch { /* sintético */ }
  }, true);
  const movido = (d: Punto) => { const n = structuredClone(estado.proyecto); correr(n, mov!.z, d); mantenerTangencias(estado.proyecto, n); return n; };
  svg.addEventListener('pointermove', ev => {
    if (!mov) { if (ev.pointerType !== 'touch') { const on = !!paraMover(ev); if (on !== agarrable) { agarrable = on; svg.style.cursor = on ? 'move' : ''; } } return; }
    if (mov.id !== ev.pointerId) return;
    api.anotarPuntero(ev);
    if (!mov.movio && Math.hypot(ev.clientX - mov.x, ev.clientY - mov.y) < (ev.pointerType === 'mouse' ? 3 : 8)) return;
    // de a 5 cm (Alt: suelto); Mayúsculas: en horizontal o en vertical
    const w = api.aMundo(ev), paso = (v: number) => (ev.altKey ? v : Math.round(v * 20) / 20); let d = { x: paso(w.x - mov.w.x), y: paso(w.y - mov.w.y) };
    if (ev.shiftKey) d = Math.abs(d.x) >= Math.abs(d.y) ? { x: d.x, y: 0 } : { x: 0, y: d.y };
    ev.stopImmediatePropagation(); mov.movio = true; mov.d = d; api.pedirDibujo();
  }, true);
  const sueltaMov = (ev: PointerEvent) => {
    if (!mov || mov.id !== ev.pointerId) return;
    const m = mov; mov = null;
    if (ev.type === 'pointercancel' || !m.movio || (!m.d.x && !m.d.y)) { api.dibujar(); return; }
    const n = m.z.t === 'guia' ? `Guía ${m.z.id}` : estado.proyecto.caminos?.find(c => c.id === m.z.id)?.nombre ?? m.z.id;
    estado.cambiar(p => correr(p, m.z, m.d)); armar(); api.mensaje(`${n}: se corrió ${fmt(Math.hypot(m.d.x, m.d.y))} m.`);
  };
  window.addEventListener('pointerup', sueltaMov); window.addEventListener('pointercancel', sueltaMov);
  document.addEventListener('keydown', ev => { if (mov && ev.key === 'Escape') { ev.preventDefault(); ev.stopImmediatePropagation(); mov = null; api.dibujar(); } }, true);
  svg.addEventListener('pointerleave', () => { const m = modo(); if (m && !m.arrastrando()) { m.fuera(); api.pedirDibujo(); } if (fig && cursor) { cursor = null; api.pedirDibujo(); } });
  document.addEventListener('keydown', ev => {
    if (!usando() || (ev.target as HTMLElement).closest?.('input, textarea, select, [contenteditable]')) return;
    const come = () => { ev.preventDefault(); ev.stopImmediatePropagation(); };
    const m = modo(); if (m) { if (m.tecla(ev)) come(); else if (ev.key === 'Escape') { come(); poner(null); } return; }
    if (ev.key === 'Escape' || ev.key === 'Backspace') { if (cs.length) { come(); cs = cs.slice(0, -1); alCambiar(); } else if (ev.key === 'Escape') { come(); poner(null); } return; }
    if (falta() || !sols.length) return;
    if (ev.key === 'Enter') { come(); colocar(sols[sobre]); }
    else if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') { come(); const n = Math.min(MAX, sols.length); sobre = (sobre + (ev.key === 'ArrowRight' ? 1 : n - 1)) % n; armar(); api.dibujar(); }
    else if (/^[1-9]$/.test(ev.key) && +ev.key <= sols.length) { come(); colocar(sols[+ev.key - 1]); }
  }, true);

  // ---------------------------------------------------------------- carta
  const mk = <K extends keyof HTMLElementTagNameMap>(t: K, txt = '', cls = '') => { const e = document.createElement(t); if (txt) e.textContent = txt; if (cls) e.className = cls; return e; };
  const boton = (t: string, titulo: string, f: () => void, activo?: boolean) => { const x = mk('button', t); x.type = 'button'; if (titulo) x.title = titulo; if (activo !== undefined) x.setAttribute('aria-pressed', String(activo)); x.addEventListener('click', f); return x; };
  const fila = (...h: (Node | string)[]) => { const d = mk('div', '', 'col-fila'); d.append(...h); return d; };
  const ayuda = { armar: () => armar(), curvas: () => curvasMemo(), bajo, a, boton, fila };
  const modos: Record<NombreModo, ModoTangentes> = { libre: montarLibre(api, ayuda), conica: montarConica(api, ayuda), contorno: montarContornos(api, ayuda), suavizar: montarSuavizar(api, ayuda) };
  function armar() {
    b.setAttribute('aria-pressed', String(abierto));
    panel.hidden = !abierto;
    if (!abierto) return;
    panel.replaceChildren();
    const tit = mk('b', 'Tangentes'); tit.title = 'Tocá el título para plegar o desplegar el panel';
    const x = boton('✕', 'Cerrar', () => { const usaba = usando(); cerrar(); if (usaba) api.activar(false); api.dibujar(); }); x.className = 'col-cerrar'; x.setAttribute('aria-label', 'Cerrar Tangentes');
    panel.append(tit, x);
    const seg = mk('div', '', 'seg seg-chico tg-que'); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'Qué dibujar');
    ([['recta', 'Recta', 'Tangente a dos curvas, desde un punto o con una dirección'], ['circulo', 'Círculo', 'Tangente a dos curvas con un radio, a tres curvas, o que pase por un punto']] as const).forEach(([k, t, ti]) => seg.append(boton(t, ti, () => poner(fig === k ? null : k), fig === k)));
    ([['libre', 'Curva libre', 'Una curva que se corrige a mano, siempre tangente a otras dos; también con la misma curvatura'], ['conica', 'Cónica', 'Arcos de elipse, parábola o hipérbola, y la catenaria'], ['contorno', 'Contorno', 'La correa que abraza varias formas, una curva cerrada por tangentes, y los círculos inscripto y circunscripto'], ['suavizar', 'Suavizar', 'Reparte los saltos de curvatura de una curva que ya está, sin correrla más de lo que digas']] as const).forEach(([k, t, ti]) => seg.append(boton(t, ti, () => poner(modos[k].activo() ? null : k), modos[k].activo())));
    panel.append(seg);
    const m = modo(); if (m) { m.llenar(panel); return; }
    if (!fig) {
      const l = mk('label', '', 'col-campo'), i = mk('input'); i.type = 'checkbox'; i.checked = opIman.on; i.addEventListener('change', () => { ponerIman(i.checked); api.mensaje(i.checked ? 'Imán tangente y perpendicular prendido.' : 'Imán tangente y perpendicular apagado.'); }); l.append(i, 'imán tangente y perpendicular al dibujar');
      l.title = 'Al dibujar un muro en cualquier ángulo, la losa a mano, un camino, una guía por dos puntos o una medida, la punta se pega donde queda tangente o a 90° de otra curva';
      panel.append(mk('p', 'Elegí qué dibujar y tocá la planta. Vale cualquier curva: losa, carpintería, muros, caminos, guías. Con esta carta abierta, los caminos y las guías se mueven arrastrándolos.', 'col-nota'), l, ...listaSeguidas(() => api.dibujar(), api.mensaje, armar)); return;
    }
    const n = falta(), tot = PIDE[fig];
    // el contador: un punto por condición
    const cont = mk('div', '', 'tg-cuenta'); const pips = mk('span', '', 'tg-pips'); pips.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < tot; i++) pips.append(mk('i', '', i < tot - n ? 'lleno' : ''));
    cont.append(pips, mk('span', n > 1 ? `faltan ${n}` : n === 1 ? 'falta 1' : sols.length === 1 ? '1 solución' : sols.length ? `${sols.length} soluciones` : 'sin solución'));
    if (n === 0) cont.classList.add(sols.length ? 'listo' : 'nada');
    panel.append(cont);
    if (cs.length) {
      const l = mk('ul', '', 'tg-lista');
      cs.forEach(c => { const li = mk('li'); li.append(mk('span', texto(c)), Object.assign(boton('✕', 'Sacar esta condición', () => { cs = cs.filter(z => z !== c); alCambiar(); }), { className: 'tg-sacar', ariaLabel: `Sacar: ${texto(c)}` })); l.append(li); });
      panel.append(l);
    }
    panel.append(mk('p', instr(), 'col-instr'));
    if (n === 0 && sols.length > 1) {
      const f = mk('div', '', 'tg-sols'); f.setAttribute('role', 'group'); f.setAttribute('aria-label', 'Soluciones');
      sols.slice(0, MAX).forEach((s, i) => { const bt = boton(String(i + 1), `${s.t === 'circulo' ? `Radio ${fmt(s.r)} m` : `Recta a ${fmt(rectaPorDosPuntos({ x: 0, y: 0 }, s.u).ang, 1)}°`}${s.fuera ? ', toca en la prolongación' : ''}`, () => { sobre = i; armar(); api.dibujar(); }, i === sobre); bt.addEventListener('pointerenter', ev => { if (ev.pointerType !== 'touch' && sobre !== i) { sobre = i; f.querySelectorAll('button').forEach((q, j) => q.setAttribute('aria-pressed', String(j === i))); api.pedirDibujo(); } }); f.append(bt); });
      panel.append(f);
      if (sols.length > MAX) panel.append(mk('p', `Se muestran las ${MAX} más cercanas a donde tocaste, de ${sols.length}.`, 'col-nota'));
    }
    const s = sols[sobre];
    if (n === 0 && s) {
      if (s.t === 'circulo') panel.append(mk('p', `La ${sobre + 1}: radio ${fmt(s.r)} m, centro (${fmt(s.c.x)}; ${fmt(s.c.y)}).`, 'col-nota'));
      if (s.fuera) panel.append(mk('p', 'Sobre el borde no hay ninguna: estas tocan en su prolongación (el círculo completo del arco, o el lado alargado).', 'col-nota'));
    } else {
      if (cs.length < tot) {
        const sg = mk('div', '', 'seg seg-chico'); sg.setAttribute('role', 'group'); sg.setAttribute('aria-label', 'Qué suma el próximo toque');
        ([['auto', 'Según toque', 'Una curva suma una tangencia; un lugar vacío, un punto por donde pasa'], ['punto', 'Pasa por', 'El toque es siempre un punto por donde pasa, aunque esté sobre una curva'], ['contacto', 'Contacto fijo', 'Toca a la curva justo donde tocás (vale por dos condiciones)']] as const).forEach(([k, t, ti]) => sg.append(boton(t, ti, () => { toca = k; armar(); }, toca === k)));
        panel.append(sg);
      }
      const l = mk('label', '', 'col-campo'), i = mk('input'); i.type = 'text'; i.inputMode = 'decimal'; i.style.width = '56px'; i.placeholder = 'libre';
      const dado = cs.find(c => (fig === 'recta' ? c.k === 'direccion' && !c.nombre : c.k === 'radio'));
      i.value = dado?.k === 'radio' ? String(dado.r).replace('.', ',') : dado?.k === 'direccion' ? String(r3(dado.ang)).replace('.', ',') : '';
      i.addEventListener('change', () => { const v = num(i.value); if (!i.value.trim()) escribir(null); else if (!isFinite(v) || (fig === 'circulo' && !(v > 0 && v <= 1000))) { api.mensaje(fig === 'circulo' ? 'El radio va de 0 a 1000 m. Vacío = libre.' : 'Escribí el ángulo en grados. Vacío = libre.'); armar(); } else escribir(v); });
      l.append(fig === 'recta' ? 'ángulo' : 'radio', i, fig === 'recta' ? '°' : 'm'); panel.append(fila(l));
    }
    // cómo queda
    panel.append(mk('div', 'Queda como', 'col-sub'));
    const ops: [Queda, string, string][] = fig === 'recta' ? [['guia', 'Guía', 'Una línea guía, sin fin: el imán la toma'], ['entre', 'Tramo', 'Un camino recto entre los dos contactos'], ['muro', 'Muro', 'Un muro entre los dos contactos'], ['borde', 'Borde', 'Pasa a ser parte del borde de la losa o de la carpintería: reemplaza lo que hay entre los dos contactos']]
      : [['guia', 'Guía', 'Un círculo guía: el imán lo toma'], ['entre', 'Arco', 'Un camino: el arco entre los dos primeros contactos'], ['entero', 'Entero', 'Un camino con el círculo completo'], ['muro', 'Muro', 'Un muro curvo entre los dos primeros contactos'], ['borde', 'Borde', 'El arco pasa a ser parte del borde de la losa o de la carpintería']];
    const sq = mk('div', '', 'seg seg-chico tg-queda'); sq.setAttribute('role', 'group'); sq.setAttribute('aria-label', 'Queda como');
    ops.forEach(([k, t, ti]) => { const no = poderQueda(k, s), bt = boton(t, no ?? ti, () => { queda[fig!] = k; armar(); api.dibujar(); }, queda[fig!] === k); if (no) bt.classList.add('tg-no'); sq.append(bt); });
    panel.append(sq);
    const q = queda[fig], no = poderQueda(q, s);
    if (no) panel.append(mk('p', `${no}.`, 'col-nota tg-aviso'));
    const extra: HTMLElement[] = [];
    if (q === 'muro') { const l = mk('label', '', 'col-campo'), i = mk('input'); i.type = 'text'; i.inputMode = 'decimal'; i.style.width = '46px'; i.value = String(op.esp).replace('.', ','); i.addEventListener('change', () => { const v = num(i.value); if (v > 0 && v <= 3) op.esp = v; else api.mensaje('El espesor va de 0 a 3 m.'); armar(); }); l.append('espesor', i, 'm'); extra.push(l); }
    if (fig === 'circulo' && (q === 'entre' || q === 'muro' || q === 'borde')) { const l = mk('label', '', 'col-campo'), i = mk('input'); i.type = 'checkbox'; i.checked = otro; i.addEventListener('change', () => { otro = i.checked; api.dibujar(); }); l.append(i, 'el otro arco'); l.title = 'Usa la otra parte del círculo'; extra.push(l); }
    if (extra.length) panel.append(fila(...extra));
    if (q !== 'borde' && cs.some(c => c.k === 'tangente' || c.k === 'contacto')) panel.append(casillaSeguir(opSeguir.on, ponerSeguir));
    const pon = boton(sols.length > 1 ? `Poner la ${sobre + 1}` : 'Poner', 'Enter', () => { if (sols[sobre]) colocar(sols[sobre]); }); pon.className = 'tg-poner'; pon.disabled = !s || !!no;
    panel.append(fila(pon, boton('De nuevo', 'Saca todas las condiciones', () => { limpiar(); alCambiar(); }), boton('Listo', 'Esc', () => poner(null))));
  }

  // ---------------------------------------------------------------- dibujo
  /** lo que se está corriendo y todo lo que lo sigue, en su lugar nuevo */
  function capaMover(v: Vista, p: Proyecto, z: PiezaTangente, d: Punto) {
    const { X, Y } = v, g = el('g', { class: 'capa-tangentes' }), clave = (q: PiezaTangente) => `${{ camino: 'c', muro: 'm', guia: 'g' }[q.t]}:${q.id}`, yo = clave(z), siguen = new Set((p.tangencias ?? []).map(t => clave(t.pieza)));
    const antes = new Map(curvasDePlanta(estado.proyecto, api.nivel(), { muros: api.muros() }).map(c => [c.id, JSON.stringify(c.tramos)])), ids = new Set(api.muros().map(m => m.id));
    curvasDePlanta(p, api.nivel(), { muros: p.muros.filter(m => ids.has(m.id)) }).forEach(c => {
      const e = elementoDe(c.id); if (e !== yo && (!siguen.has(e) || antes.get(c.id) === JSON.stringify(c.tramos))) return;
      g.append(el('path', { d: c.tramos.map(T => { const n = T.k === 'recta' ? 1 : 32, L = T.k === 'recta' && T.inf ? 400 : 0; return 'M' + Array.from({ length: n + 1 }, (_, i) => { const q = puntoTramo(T, L ? (i ? 1 + L : -L) : i / n); return `${X(q.x).toFixed(1)},${Y(q.y).toFixed(1)}`; }).join('L'); }).join(''), class: e === yo ? 'tg-curva' : 'tg-sol elegida' }));
    });
    const c = curvasDePlanta(p, api.nivel(), { muros: [] }).find(q => elementoDe(q.id) === yo), q = c && puntoTramo(c.tramos[0], 0.5);
    if (q) g.append(el('text', { x: X(q.x) + 12, y: Y(q.y) - 8, class: 'tg-medida' }, `Δx ${fmt(d.x)} · Δy ${fmt(d.y)} m`));
    svg.append(g);
  }
  function capa(v: Vista) {
    vista = v; rotulos = [];
    if (mov?.movio) { capaMover(v, movido(mov.d), mov.z, mov.d); return; }
    const foco = abierto && !usando() ? enFoco() : undefined;
    if (!usando() && !foco) return;
    if (!foco) ponerAlDia();
    const { X, Y, escala } = v, w = svg.clientWidth || 600, h = svg.clientHeight || 500, largo = (w + h) / escala, g = el('g', { class: 'capa-tangentes' });
    const linea = (p: Punto, u: Punto, cls: string) => { const c = { x: (w / 2 - X(0)) / escala, y: (Y(0) - h / 2) / escala }, t = (c.x - p.x) * u.x + (c.y - p.y) * u.y; g.append(el('line', { x1: X(p.x + (t - largo) * u.x), y1: Y(p.y + (t - largo) * u.y), x2: X(p.x + (t + largo) * u.x), y2: Y(p.y + (t + largo) * u.y), class: cls })); };
    const curva = (c: Curva, cls: string) => c.tramos.forEach(T => {
      if (T.k === 'recta' && T.inf) { const d = Math.hypot(T.b.x - T.a.x, T.b.y - T.a.y); linea(T.a, { x: (T.b.x - T.a.x) / d, y: (T.b.y - T.a.y) / d }, cls); return; }
      const n = T.k === 'recta' ? 1 : 32; g.append(el('path', { d: 'M' + Array.from({ length: n + 1 }, (_, i) => { const q = puntoTramo(T, i / n); return `${X(q.x).toFixed(1)},${Y(q.y).toFixed(1)}`; }).join('L'), class: cls }));
    });
    const sol = (s: Solucion, cls: string) => { if (s.t === 'recta') linea(s.p, s.u, cls); else if (s.r * escala < 20000) g.append(el('circle', { cx: X(s.c.x), cy: Y(s.c.y), r: s.r * escala, class: cls })); };
    const punto = (p: Punto, cls = 'tg-punto') => g.append(el('circle', { cx: X(p.x), cy: Y(p.y), r: 4, class: cls }));
    if (foco) { const de = curvasDePlanta(estado.proyecto, api.nivel(), { muros: api.muros() }); de.forEach(c => { if (papel(foco, c) === 'apoyo') curva(c, 'tg-curva'); }); de.forEach(c => { if (papel(foco, c) === 'pieza') curva(c, 'tg-sol elegida'); }); svg.append(g); return; }
    const md = modo(); if (md) { md.capa(v, g, curva); svg.append(g); return; }
    cs.forEach(c => { if (c.k === 'tangente') curva(c.curva, 'tg-curva'); else if (c.k === 'contacto') { curva(c.c.curva, 'tg-curva'); punto(c.c.p, 'tg-punto fijo'); } else if (c.k === 'punto') punto(c.p, 'tg-punto fijo'); });
    const n = falta(), F = fig!;
    if (n > 0 && cursor) {
      // lo que se está por tocar, y con la última condición, cómo quedaría
      const c = condicionEn(cursor.w, cursor.p);
      if (typeof c !== 'string') {
        if (c.k === 'tangente') curva(c.curva, 'tg-curva sobre'); else if (c.k === 'direccion') { const m = bajo(cursor.w); if (m) curva(m.curva, 'tg-curva sobre'); }
        const p = c.k === 'punto' ? c.p : c.k === 'contacto' ? c.c.p : null; if (p) punto(p, 'cursor-colocar');
        if (cs.length && vale(c) === n) { const z = resolver(F, [...cs, c], 2); z.slice(1, 8).forEach(s => sol(s, 'tg-sol tenue')); if (z[0]) { sol(z[0], 'tg-sol previa'); z[0].toques.forEach(t => punto(t.p)); if (z[0].t === 'circulo') g.append(el('text', { x: X(cursor.w.x) + 14, y: Y(cursor.w.y) + 22, class: 'tg-medida' }, `r ${fmt(z[0].r)} m`)); } }
        g.append(el('text', { x: X(cursor.w.x) + 14, y: Y(cursor.w.y) - 10, class: 'tg-medida' }, c.k === 'punto' ? (cs.length ? 'pasa por acá' : 'un punto') : c.k === 'direccion' ? texto(c) : c.k === 'contacto' ? 'contacto justo acá' : texto(c)));
      }
    }
    if (n === 0 && sols.length) {
      const vis = sols.slice(0, MAX);
      vis.forEach((s, i) => { if (i !== sobre) sol(s, 'tg-sol'); });
      const s0 = vis[sobre] ?? vis[0], f = forma(s0);
      sol(s0, f ? 'tg-sol' : 'tg-sol elegida');
      if (f) curva({ id: '', nombre: '', de: 'camino', tramos: tramosDeContorno(f.v, f.cerrado) }, `tg-sol elegida${queda[s0.t] === 'borde' ? ' borde' : ''}`);
      s0.toques.forEach(t => punto(t.p));
      // números: donde no se pisen, no tapen un contacto y queden a la vista
      const cj = svg.getBoundingClientRect(), kx = cj.width / w, ky = cj.height / h;
      const aLaVista = (x: number, y: number) => { const q = document.elementFromPoint(cj.x + x * kx, cj.y + y * ky); return !!q && (q === svg || svg.contains(q)); };
      const libre = (x: number, y: number) => x > 16 && x < w - 16 && y > 16 && y < h - 16 && [[-10, -10], [10, -10], [-10, 10], [10, 10]].every(([a, b]) => aLaVista(x + a, y + b)) && rotulos.every(r => Math.hypot(r.x - x, r.y - y) > 27);
      if (vis.length > 1) vis.forEach((s, i) => {
        const cand: Punto[] = [];
        if (s.t === 'recta') { const sg = segmentoEntre(s), a = sg ? sg[0] : s.p, d = sg ? { x: sg[1].x - a.x, y: sg[1].y - a.y } : { x: (s.u.x * 90) / escala, y: (s.u.y * 90) / escala }; for (const t of [0.5, 0.35, 0.65, 0.22, 0.78, 0.1, 0.9, 1.2, -0.2, 1.4, -0.4]) cand.push({ x: a.x + d.x * t, y: a.y + d.y * t }); }
        else { const m = s.toques[0].p, a0 = Math.atan2(m.y - s.c.y, m.x - s.c.x) + Math.PI; for (let k = 0; k < 48; k++) { const a = a0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.131; cand.push({ x: s.c.x + s.r * Math.cos(a), y: s.c.y + s.r * Math.sin(a) }); } }
        const q = cand.find(c => libre(X(c.x), Y(c.y))) ?? cand[0], x = X(q.x), y = Y(q.y); rotulos.push({ i, x, y });
      });
      [...rotulos].sort((x, y) => +(x.i === sobre) - +(y.i === sobre)).forEach(r => g.append(el('circle', { cx: r.x, cy: r.y, r: 11, class: 'tg-num' + (r.i === sobre ? ' elegida' : '') }), el('text', { x: r.x, y: r.y + 4.5, 'text-anchor': 'middle', class: 'tg-num-txt' + (r.i === sobre ? ' elegida' : '') }, String(r.i + 1))));
    }
    svg.append(g);
  }
  return { boton: b, capa, cerrar, abrir, activo: () => abierto, instr, refrescar: () => { if (abierto && !panel.contains(document.activeElement)) armar(); } };
}
