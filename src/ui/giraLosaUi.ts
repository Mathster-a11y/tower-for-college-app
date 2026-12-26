/**
 * «Girar con la losa» (torre retorcida; pedido del usuario, 26/12): la carta que dice qué gira, qué queda fijo y cuánto
 * cuesta; el botón «Queda fija / Gira con la losa» de lo elegido, y el dibujo de lo que gira en la planta de cada piso
 * (ahí se ve dónde queda; se mueve y se edita en planta baja). Las cuentas son de giraLosa.ts.
 */
import { tramoGiro } from '../engine/giroMuro';
import { giraActivo, motivoSinGiro, ponerGiro, puedeInclinarse, resumenGiro, type ResumenGiro } from '../engine/giraLosa';
import { muroBloqueado, muroOculto } from '../engine/grupos';
import { muroEn, presenteEn, tipoDe, type Muro, type Proyecto } from '../engine/modelo';
import { perfilDeMuro, polilinea } from '../engine/perfil';
import { esColumna } from '../engine/renumerar';
import { h } from './comp';
import { estado, fmt } from './estado';

const decir = (t: string) => { const e = document.getElementById('mensaje'); if (e) e.textContent = t; };
const lista = (ids: string[], max = 6) => { const v = ids.length > max ? [...ids.slice(0, max - 1), `${ids.length - max + 1} más`] : ids; return v.length < 2 ? v[0] ?? '' : `${v.slice(0, -1).join(', ')} y ${v[v.length - 1]}`; };
const nombreDe = (p: Proyecto, z: number) => p.niveles.find(n => Math.abs(n.cota - z) < 1e-6)?.nombre ?? `${fmt(z, 1)} m`;

/** pone o saca el giro de esos muros y dice qué pasó */
export function cambiarGiro(ids: string[], si: boolean, incl?: boolean): void {
  const p0 = estado.proyecto, trab = p0.muros.filter(m => ids.includes(m.id) && muroBloqueado(p0, m)).map(m => m.id);
  if (!ids.length) { decir('Elegí primero las columnas o los tabiques que giran.'); return; }
  if (trab.length) { decir(`${lista(trab)}: está bloqueado 🔒. Desbloquealo en el Esquema.`); return; }
  const o: { r: ReturnType<typeof ponerGiro> } = { r: { error: '' } };
  estado.cambiar(p => { o.r = ponerGiro(p, ids, si, incl); });
  const r = o.r;
  if ('error' in r) { decir(r.error); return; }
  if (!r.ids.length) { decir(si ? 'Ya giraba así con la losa.' : 'Ya quedaba fijo.'); return; }
  if (si && incl !== undefined) {
    const van = r.ids.filter(id => !!estado.proyecto.muros.find(m => m.id === id)?.gira?.incl), otros = r.ids.filter(id => !van.includes(id)), t = (v: string[], a: string, b: string) => `${lista(v)} ${v.length > 1 ? a : b}`;
    decir(incl ? `${t(van, 'suben inclinadas', 'sube inclinada')}, en hélice, derecho de una losa a la siguiente.${otros.length ? ` ${t(otros, 'giran', 'gira')} a saltos.` : ''} El peso, al bajar inclinado, tuerce lo que queda fijo: el método FEM ya lo cuenta.` : `${t(r.ids, 'giran', 'gira')} a saltos: a plomo en cada piso, y en cada losa ${r.ids.length > 1 ? 'pasan' : 'pasa'} a su lugar.`);
    return;
  }
  const uno = r.ids.length === 1, junto = r.sumados.length ? ` (${lista(r.sumados)} ${r.sumados.length > 1 ? 'van' : 'va'} en la misma pieza)` : '';
  decir(si ? `${lista(r.ids)} ${uno ? 'gira' : 'giran'} con la losa${junto}: en cada piso ${uno ? 'está' : 'están'} en el mismo lugar de la losa. ${uno ? 'Lleva' : 'Llevan'} solo peso; el viento queda para lo que está fijo.`
    : `${lista(r.ids)} ${uno ? 'queda fijo, a plomo, y vuelve' : 'quedan fijos, a plomo, y vuelven'} al cálculo del viento${junto}.`);
}

/** el renglón de lo elegido en el panel derecho: «En altura: Queda fija | Gira con la losa» (null: esta torre no gira) */
export function renglonGiro(ms: Muro[]): HTMLElement[] | null {
  const p = estado.proyecto;
  if (!ms.length || (!ms.some(m => m.gira) && motivoSinGiro(p))) return null;
  const si = ms.every(m => m.gira), no = ms.every(m => !m.gira), ids = ms.map(m => m.id);
  const b = (t: string, on: boolean, v: boolean, ayuda: string) => { const x = h('button', { type: 'button', 'aria-pressed': String(on), title: ayuda }, t); x.addEventListener('click', () => { if (!on) cambiarGiro(ids, v); }); return x; };
  const out: HTMLElement[] = [h('div', { class: 'giro-eleccion', role: 'group', 'aria-label': 'En altura' },
    b('Queda fija', no, false, 'A plomo, de abajo hasta arriba. Entra en el cálculo del viento.'), b('Gira con la losa', si, true, 'En cada piso, en el mismo lugar de la losa. Lleva solo peso.'))];
  if (si && ms.some(puedeInclinarse) && p.muros.some(giraActivo)) out.push(comoSube(ids, ms.filter(puedeInclinarse)));
  const r = si ? resumenGiro(p) : null, mio = r?.muros.filter(x => ids.includes(x.id)).sort((a, c) => c.d - a.d)[0];
  if (mio && mio.d > 1e-3 && mio.incl) out.push(h('p', { class: 'giro-nota' }, `Se inclina ${fmt(mio.inc, 1)}° (${fmt(mio.d, 2)} m por piso) y empuja a las losas con hasta ${fmt(mio.H, 0)} t.`));
  else if (mio && mio.d > 1e-3) out.push(h('p', { class: `giro-nota${mio.apoyo < 0.5 ? ' ojo' : ''}` }, `Salta ${fmt(mio.d, 2)} m en cada losa; ${apoya(mio.apoyo)}.`));
  return out;
}
/** «A saltos | En hélice» para esas columnas */
function comoSube(ids: string[], ms: Muro[]): HTMLElement {
  const en = ms.every(m => m.gira?.incl), sal = ms.every(m => !m.gira?.incl);
  const b = (t: string, on: boolean, v: boolean, ayuda: string) => { const x = h('button', { type: 'button', 'aria-pressed': String(on), title: ayuda }, t); x.addEventListener('click', () => { if (!on) cambiarGiro(ids, true, v); }); return x; };
  return h('div', { class: 'giro-eleccion giro-como', role: 'group', 'aria-label': 'Cómo sube' },
    b('A saltos', sal, false, 'A plomo en cada piso; en cada losa pasa a su lugar. Encofrado simple; la carga cruza por la losa.'),
    b('En hélice', en, true, 'Inclinada: va derecho de su lugar en una losa a su lugar en la siguiente. Sin saltos; el peso tuerce lo que queda fijo.'));
}
const apoya = (a: number) => (a < 0.005 ? 'la de arriba no pisa la de abajo' : `la de arriba pisa el ${fmt(a * 100, 0)}\u00a0% de la de abajo`);

/** las filas de la carta: los muros con el mismo salto y el mismo apoyo, juntos */
function filas(r: ResumenGiro) {
  const g = new Map<string, { ids: string[]; x: ResumenGiro['muros'][number] }>();
  r.muros.forEach(x => { const k = `${x.incl}|${x.d.toFixed(2)}|${Math.round(x.apoyo * 50)}|${x.lado.toFixed(2)}`, e = g.get(k); if (e) { e.ids.push(x.id); if (x.M > e.x.M) e.x = x; } else g.set(k, { ids: [x.id], x }); });
  return [...g.values()].sort((a, b) => a.x.apoyo - b.x.apoyo || b.x.d - a.x.d);
}

export interface ApiGiro {
  dock: HTMLElement; elegidos: () => string[]; irPB: () => void; abrirPerfil: () => void; redibujar: () => void;
  el: (t: string, a?: Record<string, string | number>, txt?: string) => SVGElement;
  /** elige un muro tocándolo (como en la planta) */
  elegir: (m: Muro, suma: boolean) => void; puedeElegir: () => boolean;
}
export function montarGiro(api: ApiGiro) {
  const panel = h('div', { class: 'calco-panel giro-panel' }); panel.hidden = true; api.dock.append(panel);
  let abierta = false, ult = '';
  const boton = (t: string, ayuda: string, f: () => void, off = false) => { const b = h('button', { type: 'button', title: ayuda }, t) as HTMLButtonElement; b.disabled = off; b.addEventListener('click', f); return b; };
  /** las columnas sueltas (las que son parte de un núcleo o de una pieza con tabiques quedan con él) */
  const columnas = () => {
    const p = estado.proyecto, cols = p.muros.filter(m => esColumna(m) && !muroOculto(p, m) && !muroBloqueado(p, m));
    const conMuro = new Set(p.muros.filter(m => !esColumna(m)).flatMap(m => [m.piezaA, m.piezaB]).filter(Boolean));
    return cols.filter(m => !conMuro.has(m.piezaA) && !conMuro.has(m.piezaB)).map(m => m.id);
  };
  function armar(fuerza = false) {
    panel.hidden = !abierta; if (!abierta) { ult = ''; return; }
    const p = estado.proyecto, mot = motivoSinGiro(p), sel = api.elegidos(), r = mot ? null : resumenGiro(p), cols = columnas();
    const clave = JSON.stringify([mot, sel, cols, r, p.niveles.length, estado.config.metodo]); if (!fuerza && clave === ult) return; ult = clave;
    panel.replaceChildren(h('b', {}, 'Girar con la losa'));
    if (mot) { panel.append(h('span', {}, mot), boton('Poner un giro a la torre', 'Abre el perfil de la torre: «Retorcida» o el giro que escribas', () => api.abrirPerfil())); return; }
    const todosSel = sel.length > 0 && sel.every(id => p.muros.find(m => m.id === id)?.gira);
    panel.append(h('span', {}, 'En cada piso, lo que gira queda en el mismo lugar de la losa. Lo demás sube a plomo.'),
      h('div', { class: 'giro-botones' },
        boton(sel.length ? (todosSel ? `Dejar fijo ${lista(sel, 2)}` : `Girar ${lista(sel, 2)}`) : 'Girar lo elegido', sel.length ? '' : 'Tocá antes una columna o un tabique', () => cambiarGiro(sel, !todosSel), !sel.length),
        boton('Girar todas las columnas', 'Las columnas sueltas; las que son parte del núcleo quedan con él', () => cambiarGiro(cols, true), !cols.length || cols.every(id => p.muros.find(m => m.id === id)?.gira)),
        boton('Dejar todo fijo', 'Todo vuelve a subir a plomo y al cálculo del viento', () => cambiarGiro(r?.ids ?? [], false), !r)));
    if (!r) return;
    panel.append(h('span', { class: 'giro-total' }, `${r.ids.length === 1 ? 'Gira 1' : `Giran ${r.ids.length}`}: ${fmt(r.porPiso, 1)}° por piso, ${fmt(Math.abs(r.total), 0)}° hasta la azotea.`));
    const giran = p.muros.filter(m => giraActivo(m) && puedeInclinarse(m)), selG = giran.filter(m => sel.includes(m.id)), van = selG.length ? selG : giran;
    if (van.length) panel.append(h('span', {}, selG.length ? `Cómo sube${selG.length > 1 ? 'n' : ''} ${lista(selG.map(m => m.id), 2)}:` : 'Cómo suben las columnas:'), comoSube(van.map(m => m.id), van));
    const todas = filas(r).filter(f => f.x.d > 1e-3), hs = todas.filter(f => f.x.incl), fs = todas.filter(f => !f.x.incl);
    if (hs.length) {
      const t = h('table', { class: 'giro-tabla' }, h('tr', {}, h('th', {}, 'En hélice'), h('th', { title: 'Cuánto se corre de una losa a la siguiente' }, 'Corre (m)'), h('th', { title: 'Cuánto se aparta de la vertical' }, 'Inclina'), h('th', { title: 'La parte horizontal del peso, N · d / h: la reciben las losas y lo que queda fijo' }, 'Empuja (t)')));
      hs.slice(0, 7).forEach(({ ids, x }) => t.append(h('tr', {}, h('td', { title: ids.join(', ') }, lista(ids, 2)), h('td', {}, fmt(x.d, 2)), h('td', {}, `${fmt(x.inc, 1)}°`), h('td', {}, fmt(x.H, 0)))));
      panel.append(t); if (hs.length > 7) panel.append(h('span', { class: 'nota-chica' }, `Y ${hs.length - 7} grupos más, que se inclinan menos.`));
    }
    if (fs.length) {
      const t = h('table', { class: 'giro-tabla' }, h('tr', {}, h('th', {}, 'Muro'), h('th', { title: 'Cuánto se corre de un piso al siguiente' }, 'Salto (m)'), h('th', { title: 'Qué parte de la sección de abajo pisa la de arriba' }, 'Apoya'), h('th', { title: 'El peso que baja por el salto: lo toman la columna y la losa de ese piso' }, 'N·d (t·m)')));
      fs.slice(0, 7).forEach(({ ids, x }) => t.append(h('tr', x.apoyo < 0.5 ? { class: 'ojo' } : {}, h('td', { title: ids.join(', ') }, lista(ids, 2)), h('td', {}, fmt(x.d, 2)), h('td', {}, `${fmt(x.apoyo * 100, 0)} %`), h('td', {}, fmt(x.M, 0)))));
      panel.append(t);
      if (fs.length > 7) panel.append(h('span', { class: 'nota-chica' }, `Y ${fs.length - 7} grupos más, con menos salto.`));
    }
    if (Math.abs(r.T) >= 1 && hs.length) panel.append(h('p', { class: 'giro-empuje' }, h('b', {}, `Tuerce lo fijo con ${fs.length ? 'hasta ' : ''}${fmt(Math.abs(r.T), 0)} t·m`), ` (${nombreDe(p, r.zT)}, solo por el peso de servicio). ${estado.config.metodo === 'fem' ? `Este método (FEM) ya cuenta lo de las columnas en hélice${fs.length ? '; lo de los saltos, no' : ''}.` : 'El método FEM lo cuenta; en este hay que sumarlo a mano.'}`));
    else if (Math.abs(r.T) >= 1) panel.append(h('p', { class: 'giro-empuje' }, h('b', {}, `Tuerce lo fijo con hasta ${fmt(Math.abs(r.T), 0)} t·m`), ` (${nombreDe(p, r.zT)}, solo por el peso): es lo más que puede ser, si los saltos los toman las columnas y no la losa. Sumalo a mano: no está en ningún método.`));
    if (fs.some(f => f.x.apoyo < 0.5)) panel.append(h('p', { class: 'giro-nota ojo' }, 'Donde apoya menos de la mitad, la carga pasa por la losa: achicá el giro, agrandá la columna, acercala al centro o prevé una viga en cada piso.'));
    else if (fs.some(f => f.x.d >= 0.075)) panel.append(h('span', { class: 'nota-chica' }, 'Con saltos de 75 mm o más, las barras no se doblan: van empalmes aparte en cada piso (CIRSOC 201-25, 10.7.4.2).'));
    panel.append(h('span', { class: 'nota-chica' }, 'Lo que gira lleva solo peso y no entra en la hoja J (su J cambia en cada piso). Pesos de servicio: 0,9 t/m² de losa y el peso propio.'));
  }
  const abrir = (v = !abierta) => { abierta = v; armar(true); if (v && !motivoSinGiro(estado.proyecto)) decir('Tocá las columnas que giran, o usá «Girar todas las columnas».'); };
  /** lo que gira, en el nivel que se mira: dónde está ahí, y el recorrido de lo elegido */
  function dibujar(svg: SVGSVGElement, z: number, X: (x: number) => number, Y: (y: number) => number) {
    const p = estado.proyecto; if (!p.muros.some(giraActivo)) return;
    const zF = p.niveles.at(-1)?.cota ?? 0, zT = p.niveles[0]?.cota ?? 0, { el } = api, g = el('g', { class: 'giro-nivel' }), sel = new Set(api.elegidos());
    const d = (v: { x: number; y: number }[]) => `M${v.map(q => `${X(q.x).toFixed(1)},${Y(q.y).toFixed(1)}`).join('L')}Z`;
    p.muros.forEach(m => {
      if (!giraActivo(m) || muroOculto(p, m)) return;
      // el recorrido del centro, de la base a la azotea, solo de lo elegido
      if (sel.has(m.id)) {
        const zs = p.niveles.map(n => n.cota).filter(c => c >= -1e-6 && presenteEn(m, c, zF, zT)).sort((a, b) => a - b), pts = zs.map(c => muroEn(m, c));
        g.append(el('polyline', { points: pts.map(q => `${X(q.x).toFixed(1)},${Y(q.y).toFixed(1)}`).join(' '), class: 'giro-recorrido' }), ...pts.map(q => el('circle', { cx: X(q.x), cy: Y(q.y), r: 1.8, class: 'giro-paso' })));
      }
      if (!tramoGiro(m, z) || !presenteEn(m, z, zF, zT)) return;
      const q = muroEn(m, z), pf = perfilDeMuro(q), k = el('g', { class: `giro-muro${sel.has(m.id) ? ' sel' : ''}`, 'data-gira': m.id });
      k.append(el('path', { d: [pf.v, ...(pf.huecos ?? [])].map(v => d(polilinea(v))).join(' '), 'fill-rule': 'evenodd' }), el('title', {}, `${m.id} · gira con la losa: acá está en ${nombreDe(p, z)}. Se mueve y se edita en planta baja.`));
      if (p.muros.length <= 24) { const izq = q.x < 0, w = tipoDe(q) === 'tubo-circ' ? q.largo / 2 : Math.max(q.largo, q.espesor) / 2; k.append(el('text', { x: X(q.x + (izq ? -w : w)) + (izq ? -4 : 4), y: Y(q.y) + 4, class: 'etiqueta', 'text-anchor': izq ? 'end' : 'start' }, m.id)); }
      k.addEventListener('pointerdown', ev => {
        if (!api.puedeElegir()) return;
        ev.preventDefault(); ev.stopPropagation();
        api.elegir(m, (ev as PointerEvent).shiftKey || (ev as PointerEvent).ctrlKey || (ev as PointerEvent).metaKey);
        decir(`${m.id} gira con la losa: acá se ve dónde queda en ${nombreDe(p, z)}. Se mueve y se edita en planta baja.`);
      });
      g.append(k);
    });
    svg.append(g);
  }
  return { abrir, abierta: () => abierta, armar, dibujar,
    /** si algo de eso gira y se mira un piso de arriba, lleva a planta baja (ahí se mueve); devuelve si cambió de piso */
    aPlantaBaja: (ids: string[], z: number): boolean => {
      if (!estado.proyecto.muros.some(m => ids.includes(m.id) && tramoGiro(m, z))) return false;
      api.irPB(); setTimeout(() => decir('Estás en planta baja: lo que gira con la losa se mueve acá, y los pisos de arriba lo siguen.'), 0); return true;
    } };
}
