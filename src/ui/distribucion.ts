/**
 * Dónde van las herramientas de Diseño, alrededor de la planta (pedido del usuario, 26/12). Tres distribuciones con las
 * mismas herramientas (herramientas.ts), que se eligen en «Ver» y se recuerdan en este navegador:
 *  - C «Mesa de dibujo»: columna de íconos en dos filas a la izquierda, renglón de órdenes arriba e imanes abajo;
 *  - D «Columna con nombres»: una columna con el ícono y el nombre de cada herramienta;
 *  - E «Barra abajo»: pestañas y una fila de herramientas con nombre, al pie de la planta.
 * En las tres, arriba van los siete pasos de Diseño. Nada tapa la planta: el dibujo ocupa lo que queda.
 */
import { ICONOS, type NombreIcono } from './iconosHerr';
import type { GrupoHerr, Herramienta, Juego } from './herramientas';
import { todasLasHerramientas } from './herramientas';
import { PASOS_DISENO, type IdPaso } from './pasosDiseno';

export type Dist = 'C' | 'D' | 'E';
export const DISTRIBUCIONES: { id: Dist; nombre: string; que: string }[] = [
  { id: 'C', nombre: 'Mesa de dibujo', que: 'Íconos a la izquierda, órdenes arriba e imanes abajo' },
  { id: 'D', nombre: 'Columna con nombres', que: 'Cada herramienta con su nombre, a la izquierda' },
  { id: 'E', nombre: 'Barra abajo', que: 'Pestañas y herramientas con nombre al pie' },
];
const CLAVE = 'torre3d.distribucion', CLAVE_GRANDE = 'torre3d.botonesGrandes';
const leer = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const guardar = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* sin almacenamiento */ } };
let actual: Dist = (() => { const v = leer(CLAVE); return v === 'D' || v === 'E' ? v : 'C'; })();
/** botones de 44 px: solos con lápiz o dedo, o elegidos en «Ver» */
let grandes = leer(CLAVE_GRANDE) === '1' || (leer(CLAVE_GRANDE) === null && matchMedia('(pointer: coarse)').matches);
export const distribucion = () => actual;
export const botonesGrandes = () => grandes;
let alCambiar: () => void = () => { /* lo pone montarDistribucion */ };
export function ponerDistribucion(d: Dist) { actual = d; guardar(CLAVE, d); alCambiar(); document.dispatchEvent(new CustomEvent('torre:distribucion', { detail: d })); }
export function ponerBotonesGrandes(v: boolean) { grandes = v; guardar(CLAVE_GRANDE, v ? '1' : '0'); alCambiar(); }

/** el dibujito de una distribución, para el menú «Ver» */
export function miniDistribucion(d: Dist): HTMLElement {
  const s = crear('span', 'mini-dist'); s.setAttribute('aria-hidden', 'true');
  const r = (x: number, y: number, w: number, h: number) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1"/>`;
  s.innerHTML = `<svg viewBox="0 0 34 24"><rect class="m" x=".5" y=".5" width="33" height="23" rx="2.5"/>${r(3, 3, 28, 2)}${d === 'C' ? `${r(3, 7, 28, 1.6)}${r(3, 10.5, 2.6, 7)}${r(6.8, 10.5, 2.6, 7)}${r(3, 19.6, 28, 1.6)}` : d === 'D' ? r(3, 7.5, 7, 13.5) : r(3, 16, 28, 5)}</svg>`;
  return s;
}
export interface CampoOrden { id: string; rotulo: string; valor: string; tipo: 'num' | 'sino' | 'lista'; ops?: [string, string][]; ayuda?: string; unidad?: string; poner: (v: string) => void; /** solo con Enter (salir del campo no lo aplica) */ enter?: (v: string) => void }
export interface Orden { titulo: string; texto: string; campos: CampoOrden[]; /** no se anuncia en el renglón de estado (elegir) */ quieto?: boolean }
export interface ImanBarra { id: string; nombre: string; ayuda: string; on: () => boolean; poner: (v: boolean) => void }
export interface ApiDistribucion {
  /** #vista-planta */
  cont: HTMLElement;
  juego: Juego;
  paso: () => IdPaso; irPaso: (p: IdPaso) => void; hecho: (p: IdPaso) => boolean;
  hayEleccion: () => boolean; nombreElegido: () => string;
  orden: () => Orden;
  /** lo escrito en el renglón de órdenes: devuelve por qué no se pudo, o null */
  escribir: (t: string) => string | null;
  imanes: ImanBarra[];
  mensaje: (t: string) => void;
  /** la planta cambió de lugar o de tamaño */
  acomodar: () => void;
}

function crear<K extends keyof HTMLElementTagNameMap>(t: K, c = '', txt = ''): HTMLElementTagNameMap[K] { const e = document.createElement(t); if (c) e.className = c; if (txt) e.textContent = txt; return e; }
export function iconoHerr(n: NombreIcono): SVGSVGElement {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', 'ic-h'); s.innerHTML = ICONOS[n];
  return s;
}

export function montarDistribucion(api: ApiDistribucion) {
  const lienzo = document.getElementById('lienzo')!, centro = lienzo.parentElement!;
  const pasos = crear('div', 'dist dist-pasos'), orden = crear('div', 'dist dist-orden'), medio = crear('div', 'dist-medio'), col = crear('div', 'dist dist-col'), pie = crear('div', 'dist dist-pie'), mini = crear('div', 'dist dist-mini');
  pasos.setAttribute('role', 'navigation'); pasos.setAttribute('aria-label', 'Pasos de Diseño');
  orden.setAttribute('role', 'group'); orden.setAttribute('aria-label', 'Qué espera la herramienta');
  [col, pie, mini].forEach(e => e.setAttribute('role', 'toolbar')); col.setAttribute('aria-label', 'Herramientas de Diseño'); mini.setAttribute('aria-label', 'Lazo y líneas de ayuda');
  lienzo.before(pasos, orden, medio); medio.append(col, lienzo); medio.after(pie); api.cont.append(mini);
  const globo = crear('div', 'dist-globo'); globo.hidden = true; globo.setAttribute('role', 'tooltip');
  const vuelo = crear('div', 'dist-vuelo'); vuelo.hidden = true; vuelo.setAttribute('role', 'menu');
  document.body.append(globo, vuelo);

  // ---------------------------------------------------------------- nombre al pasar por encima y abanico de variantes
  /** la ventana puede estar agrandada con el zoom de la app: las medidas de pantalla se llevan a las del documento */
  const lugar = (e: HTMLElement, b: DOMRect, arriba: boolean) => {
    const z = (Number(getComputedStyle(document.documentElement).zoom) || 1) * (Number(getComputedStyle(document.body).zoom) || 1);
    e.style.left = '0px'; e.style.top = '0px'; e.hidden = false;
    const w = e.offsetWidth, h = e.offsetHeight, W = innerWidth / z, H = innerHeight / z, r = { l: b.left / z, r: b.right / z, t: b.top / z, b: b.bottom / z };
    let x = r.r + 8, y = r.t + (r.b - r.t) / 2 - (e === globo ? h / 2 : 20);
    if (arriba) { x = r.l + (r.r - r.l) / 2 - w / 2; y = r.t - h - 8; if (y < 6) y = r.b + 8; }
    else if (x + w > W - 6) x = r.l - w - 8;
    e.style.left = `${Math.round(Math.max(6, Math.min(x, W - w - 6)))}px`; e.style.top = `${Math.round(Math.max(6, Math.min(y, H - h - 6)))}px`;
  };
  let reloj = 0;
  const sinGlobo = () => { clearTimeout(reloj); globo.hidden = true; };
  let deQuien: HTMLElement | null = null;
  const cerrarVuelo = (foco = false) => { if (vuelo.hidden) return; vuelo.hidden = true; deQuien?.setAttribute('aria-expanded', 'false'); if (foco) deQuien?.focus(); deQuien = null; };
  const abrirVuelo = (h: Herramienta, b: HTMLElement) => {
    if (deQuien === b) { cerrarVuelo(); return; }
    cerrarVuelo(); sinGlobo(); deQuien = b; b.setAttribute('aria-expanded', 'true');
    vuelo.replaceChildren(crear('b', '', h.nombre), ...h.variantes!.map(v => {
      const x = crear('button'); x.type = 'button'; x.setAttribute('role', 'menuitem'); x.dataset.herr = v.id; x.title = v.ayuda;
      if (v.activa?.()) x.classList.add('on');
      const t = crear('span', 'tx', v.nombre); t.append(crear('small', '', v.ayuda)); x.append(iconoHerr(v.icono), t);
      x.addEventListener('click', () => { cerrarVuelo(); usar(v); });
      return x;
    }));
    lugar(vuelo, b.getBoundingClientRect(), !col.contains(b));
    vuelo.querySelector('button')?.focus({ preventScroll: true });
  };
  document.addEventListener('pointerdown', ev => { const t = ev.target as Node; if (!vuelo.hidden && !vuelo.contains(t) && !deQuien?.contains(t)) cerrarVuelo(); }, true);
  vuelo.addEventListener('keydown', ev => {
    const bs = [...vuelo.querySelectorAll('button')], i = bs.indexOf(document.activeElement as HTMLButtonElement);
    if (ev.key === 'Escape' || ev.key === 'ArrowLeft') { ev.preventDefault(); ev.stopPropagation(); cerrarVuelo(true); }
    else if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); ev.stopPropagation(); bs[(i + (ev.key === 'ArrowDown' ? 1 : -1) + bs.length) % bs.length].focus(); }
  });
  /** la vista del paso: un toque en una herramienta que pide algo elegido, sin nada elegido, lo dice */
  const usar = (h: Herramienta) => {
    if (h.conEleccion && !api.hayEleccion()) { api.mensaje(`${h.nombre}: primero elegí un muro (o varios con el lazo).`); return; }
    h.hacer(); pedir();
  };

  const botones: { b: HTMLButtonElement; h: Herramienta }[] = [];
  const boton = (h: Herramienta, conNombre: boolean): HTMLButtonElement => {
    const b = crear('button', `herr${conNombre ? ' con-nombre' : ''}${h.peligro ? ' peligro' : ''}${h.variantes ? ' con-mas' : ''}`); b.type = 'button'; b.dataset.herr = h.id;
    b.append(iconoHerr(h.icono)); if (conNombre) b.append(crear('span', 'tx', h.corto ?? h.nombre));
    b.setAttribute('aria-label', h.nombre); if (h.variantes) { b.setAttribute('aria-haspopup', 'menu'); b.setAttribute('aria-expanded', 'false'); }
    // tocar usa la herramienta; el triángulo, el clic derecho o dejar apretado abren las variantes
    let largo = 0, abierto = false;
    const enTriangulo = (ev: MouseEvent) => { const r = b.getBoundingClientRect(); return !!h.variantes && ev.clientX > r.right - r.width * 0.36 && ev.clientY > r.bottom - r.height * 0.36; };
    b.addEventListener('pointerdown', ev => { abierto = false; sinGlobo(); if (h.variantes && ev.button === 0) largo = window.setTimeout(() => { abierto = true; abrirVuelo(h, b); }, 420); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(e => b.addEventListener(e, () => clearTimeout(largo)));
    b.addEventListener('click', ev => { if (abierto) { abierto = false; return; } if (h.menu || (ev.detail > 0 && enTriangulo(ev))) { abrirVuelo(h, b); return; } cerrarVuelo(); usar(h); });
    b.addEventListener('contextmenu', ev => { ev.preventDefault(); if (h.variantes && !abierto) { clearTimeout(largo); abrirVuelo(h, b); } });
    b.addEventListener('keydown', ev => { if (h.variantes && ev.key === 'ArrowRight') { ev.preventDefault(); abrirVuelo(h, b); } });
    b.addEventListener('pointerenter', ev => { if (ev.pointerType === 'touch') return; clearTimeout(reloj); reloj = window.setTimeout(() => { if (deQuien) return; globo.replaceChildren(crear('b', '', h.nombre), crear('span', '', h.ayuda + (h.variantes ? ' El triángulo abre las variantes.' : ''))); lugar(globo, b.getBoundingClientRect(), !col.contains(b)); }, globo.hidden ? 380 : 60); });
    b.addEventListener('pointerleave', sinGlobo); b.addEventListener('blur', sinGlobo);
    botones.push({ b, h }); return b;
  };

  // ---------------------------------------------------------------- pasos
  const pestanas = PASOS_DISENO.map(p => {
    const b = crear('button'); b.type = 'button'; b.dataset.paso = p.id; b.title = p.que;
    b.append(crear('i'), p.nombre); b.addEventListener('click', () => { cerrarVuelo(); api.irPaso(p.id); pedir(); }); return b;
  });
  pasos.append(...pestanas);

  // ---------------------------------------------------------------- renglón de órdenes (C)
  const oTit = crear('b'), oTxt = crear('span', 'o-tx'), oCampos = crear('span', 'o-campos'), oEsc = crear('input', 'o-escribir'), oLugar = crear('span', 'o-carta');
  oEsc.type = 'text'; oEsc.placeholder = 'Escribí una orden'; oEsc.setAttribute('aria-label', 'Escribí una orden o el nombre de una herramienta'); oEsc.title = 'El nombre de una herramienta (muro, columna, partir…) o su abreviatura, y Enter. Mientras dibujás un muro, el largo.'; oEsc.setAttribute('list', 'dist-ordenes');
  const lista = crear('datalist'); lista.id = 'dist-ordenes'; todasLasHerramientas(api.juego).forEach(({ h }) => { const o = crear('option'); o.value = h.nombre; lista.append(o); });
  const probar = () => { const t = oEsc.value.trim(); if (!t) return; const e = api.escribir(t); if (e) { api.mensaje(e); oEsc.select(); return; } oEsc.value = ''; oEsc.blur(); pedir(); };
  oEsc.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); probar(); } else if (ev.key === 'Escape') { oEsc.value = ''; oEsc.blur(); } ev.stopPropagation(); });
  orden.append(oTit, oTxt, oLugar, oCampos, oEsc, lista);
  let firmaCampos = '';
  const pintarOrden = () => {
    const o = api.orden(); oTit.textContent = o.campos.length || o.texto ? `${o.titulo}${o.texto ? ':' : ''}` : o.titulo; oTxt.textContent = o.texto; oTxt.title = o.texto;
    orden.classList.toggle('con-campos', o.campos.length > 0); orden.classList.toggle('llena', o.campos.length > 2);
    const f = o.titulo + o.campos.map(c => c.id + c.tipo + (c.ops?.length ?? '')).join('|');
    if (f !== firmaCampos) {
      firmaCampos = f;
      oCampos.replaceChildren(...o.campos.map((c, i) => {
        const l = crear('label', `o-campo ${c.tipo}`); l.title = c.ayuda ?? ''; l.append(crear('span', '', c.rotulo));
        const vivo = () => api.orden().campos[i];
        if (c.tipo === 'num') {
          const x = crear('input'); x.type = 'text'; x.inputMode = 'decimal'; x.dataset.campo = c.id;
          const poner = (conEnter = false) => { const c1 = vivo(); if (c1?.enter) { if (conEnter && x.value.trim()) c1.enter(x.value); return; } if (conEnter || x.value !== x.dataset.v) { x.dataset.v = x.value; c1?.poner(x.value); } };
          x.addEventListener('focus', () => { x.dataset.v = x.value; x.select(); });
          x.addEventListener('change', () => poner());
          x.addEventListener('keydown', ev => { ev.stopPropagation(); if (ev.key === 'Enter') { ev.preventDefault(); poner(true); x.blur(); pedir(); } if (ev.key === 'Escape') { x.value = x.dataset.v ?? ''; x.blur(); } });
          l.append(x); if (c.unidad) l.append(crear('small', '', c.unidad));
        } else if (c.tipo === 'sino') { const x = crear('button'); x.type = 'button'; x.dataset.campo = c.id; x.addEventListener('click', ev => { ev.preventDefault(); const v = vivo(); v?.poner(v.valor === 'sí' ? 'no' : 'sí'); pedir(); }); l.append(x); }
        else { const x = crear('select'); x.dataset.campo = c.id; c.ops!.forEach(([v, t]) => x.append(new Option(t, v))); x.addEventListener('change', () => { vivo()?.poner(x.value); pedir(); }); l.append(x); }
        return l;
      }));
    }
    o.campos.forEach(c => {
      const x = oCampos.querySelector<HTMLInputElement>(`[data-campo="${c.id}"]`); if (!x || (document.activeElement === x && c.tipo !== 'sino')) return;
      if (c.tipo === 'sino') { x.textContent = c.valor; x.setAttribute('aria-pressed', String(c.valor === 'sí')); x.setAttribute('aria-label', `${c.rotulo}: ${c.valor}`); } else x.value = c.valor;
    });
    return o;
  };

  // ---------------------------------------------------------------- imanes (C)
  const bIm = api.imanes.map(m => { const b = crear('button', 'iman', m.nombre); b.type = 'button'; b.title = m.ayuda; b.dataset.iman = m.id; b.addEventListener('click', () => { m.poner(!m.on()); api.mensaje(`${m.nombre}: ${m.on() ? 'prendido' : 'apagado'}.`); pedir(); }); return { b, m }; });
  const conNombres = () => { const n = crear('button', 'con-nombres', 'Con nombres'); n.type = 'button'; n.title = 'Pasa a la columna con el nombre de cada herramienta. Se vuelve desde «Ver».'; n.addEventListener('click', () => { ponerDistribucion('D'); api.mensaje('Herramientas con nombre. Para volver a los íconos: Ver → Mesa de dibujo.'); }); return n; };
  const barraImanes = () => [crear('b', '', 'Imanes'), ...bIm.map(x => x.b)];

  // ---------------------------------------------------------------- armado
  let firma = '', pestE: 'paso' | 'elegido' | 'trazar' | 'medir' = 'paso', habia = false;
  const sep = () => crear('span', 'sep');
  const armar = () => {
    const p = api.paso(), hay = api.hayEleccion(), j = api.juego;
    botones.length = 0; sinGlobo(); cerrarVuelo();
    // con algo elegido, primero lo que se le puede hacer; lo del paso queda debajo
    const grupos: GrupoHerr[] = j.pasos[p], ordenados = hay && p === 'estructura' ? [grupos[1], grupos[2], grupos[0]] : grupos;
    centro.dataset.dist = actual; document.body.dataset.dist = actual; document.body.dataset.paso = p; centro.classList.toggle('grandes', grandes);
    orden.hidden = actual !== 'C'; col.hidden = actual === 'E'; pie.hidden = actual === 'D'; mini.hidden = actual !== 'D';
    if (actual === 'C') {
      const doble = (g: GrupoHerr) => { const d = crear('div', 'grupo'); d.setAttribute('role', 'group'); d.setAttribute('aria-label', g.rotulo); const r = crear('div', 'rejilla'); r.append(...g.hs.map(h => boton(h, false))); d.append(...(g.rotulo ? [crear('p', '', g.rotulo)] : []), r); return d; };
      col.replaceChildren(doble({ rotulo: '', hs: j.elegir }), ...(hay ? [doble({ rotulo: 'Transformar', hs: j.transformar })] : []), ...ordenados.map(doble), doble({ rotulo: 'Trazar', hs: j.trazar }), conNombres());
      pie.replaceChildren(...barraImanes()); pie.setAttribute('aria-label', 'Imanes');
    } else if (actual === 'D') {
      const gs = hay ? [{ rotulo: 'Transformar', hs: j.transformar }, ...ordenados] : ordenados;
      col.replaceChildren(boton(j.elegir[0], true), ...gs.flatMap(g => [sep(), ...g.hs.map(h => boton(h, true))]));
      mini.replaceChildren(...[j.elegir[1], ...j.trazar].map(h => boton(h, true)));
    } else {
      const nombre = PASOS_DISENO.find(x => x.id === p)!.nombre;
      const ps: [typeof pestE, string][] = [['paso', nombre], ...(hay ? [['elegido', api.nombreElegido()] as [typeof pestE, string]] : []), ['trazar', 'Trazar'], ['medir', 'Medir']];
      if (!ps.some(x => x[0] === pestE)) pestE = 'paso';
      const tabs = crear('div', 'pest'); tabs.setAttribute('role', 'tablist');
      ps.forEach(([id, t]) => { const b = crear('button', '', t); b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(id === pestE)); b.dataset.pest = id; b.addEventListener('click', () => { pestE = id; firma = ''; pintar(); }); tabs.append(b); });
      const fila = crear('div', 'fila'), gs: Herramienta[][] = pestE === 'paso' ? grupos.map(g => g.hs) : pestE === 'elegido' ? [j.transformar, ...(p === 'estructura' ? [grupos[2].hs] : [])] : pestE === 'trazar' ? [j.trazar.slice(0, 1).concat(j.trazar[0].variantes!.slice(1)), j.trazar[1].variantes!] : [j.medir];
      fila.append(...j.elegir.map(h => boton(h, true)), ...gs.flatMap(g => [sep(), ...g.map(h => boton(h, true))]));
      pie.replaceChildren(tabs, fila); pie.setAttribute('aria-label', 'Herramientas de Diseño');
    }
  };
  let tituloAntes = '';
  const pintar = () => {
    const visible = document.body.dataset.etapa === 'diseno';
    [pasos, orden, col, pie, mini].forEach(e => e.classList.toggle('no-va', !visible));
    if (!visible) { cerrarVuelo(); sinGlobo(); return; }
    const p = api.paso(), hay = api.hayEleccion();
    // en la barra de abajo, elegir algo muestra lo que se le puede hacer (y al soltarlo vuelve el paso)
    if (hay !== habia) { habia = hay; if (actual === 'E' && (hay || pestE === 'elegido') && !['trazar', 'medir'].includes(pestE)) pestE = hay ? 'elegido' : 'paso'; }
    const f = [actual, grandes, p, hay, hay && actual === 'E' ? api.nombreElegido() : '', pestE].join('|');
    if (f !== firma) {
      const antes = firma.split('|'), y = col.scrollTop; if (antes[2] !== p && antes[2]) pestE = hay ? pestE : 'paso';
      firma = f; armar(); col.scrollTop = antes[2] === p && antes[3] === String(hay) ? y : 0; api.acomodar();
    }
    pestanas.forEach((b, i) => { const id = PASOS_DISENO[i].id, ok = api.hecho(id); b.classList.toggle('hecho', ok); b.setAttribute('aria-current', id === p ? 'step' : 'false'); b.setAttribute('aria-label', `${PASOS_DISENO[i].nombre}${ok ? ' (listo)' : ''}`); });
    botones.forEach(({ b, h }) => { const on = !!h.activa?.() || (!!h.menu && !!h.variantes?.some(v => v.activa?.())); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); b.classList.toggle('apagada', !!h.conEleccion && !hay); });
    if (actual === 'C') bIm.forEach(({ b, m }) => b.setAttribute('aria-pressed', String(m.on())));
    const o = actual === 'C' ? pintarOrden() : api.orden();
    // el renglón de estado dice qué hacer cada vez que cambia la herramienta
    if (o.titulo !== tituloAntes) { if (tituloAntes && o.texto && !o.quieto) api.mensaje(`${o.titulo}: ${o.texto}.`); tituloAntes = o.titulo; }
  };
  let cuadro = 0;
  const pedir = () => { if (!cuadro) cuadro = requestAnimationFrame(() => { cuadro = 0; pintar(); }); };
  alCambiar = () => { firma = ''; firmaCampos = ''; pintar(); api.acomodar(); document.dispatchEvent(new Event('torre:acomodar')); };
  // el paso a la vista, si la fila se desliza (tablet)
  new ResizeObserver(() => { const b = pasos.querySelector<HTMLElement>('[aria-current="step"]'); if (b && pasos.scrollWidth > pasos.clientWidth) pasos.scrollLeft = Math.max(0, b.offsetLeft - 40); }).observe(pasos);
  document.addEventListener('torre:etapa', () => pintar());
  pintar();
  return { pedir, /** donde va la carta chica de la herramienta en uso (en C, el renglón de órdenes) */ lugarCarta: (): HTMLElement | null => (actual === 'C' ? oLugar : null), mini };
}
