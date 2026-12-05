/**
 * Cuadros flotantes movibles (planta): cada cuadro o barra lleva un asa (⠿) para arrastrarlo con el mouse, el dedo o
 * el lápiz adonde no tape lo que se está dibujando ni otra barra; también se arrastra desde cualquier parte del borde. No sale del área de la planta. La posición se
 * recuerda en este navegador; doble clic (o doble toque) en el asa lo devuelve a su lugar.
 *
 * Las cartas también cambian de tamaño: el tirador de la esquina de abajo a la derecha (◢) se arrastra; el tamaño se
 * recuerda y doble clic en el tirador vuelve al de siempre.
 */
const CLAVE = 'torre3d.flotantes.v1';
type Pos = [number, number];
let memoria: Record<string, Pos> | null = null;
function leer(): Record<string, Pos> {
  if (memoria) return memoria;
  try { memoria = JSON.parse(localStorage.getItem(CLAVE) ?? '{}') as Record<string, Pos>; } catch { memoria = {}; }
  return memoria!;
}
function guardar() { try { localStorage.setItem(CLAVE, JSON.stringify(memoria ?? {})); } catch { /* sin almacenamiento */ } }

const desplazamiento = (el: HTMLElement): Pos => {
  const t = (el.style.translate || '').split(/\s+/).map(parseFloat);
  return [isFinite(t[0]) ? t[0] : 0, isFinite(t[1]) ? t[1] : 0];
};

/** corre el cuadro para que entre entero en el área (si es más grande, queda pegado arriba a la izquierda) */
function acotar(el: HTMLElement, area: HTMLElement, p: Pos): Pos {
  const r = el.getBoundingClientRect(), a = area.getBoundingClientRect();
  if (!(r.width > 0) || !(a.width > 0)) return p;
  const [tx, ty] = desplazamiento(el);
  const x0 = r.left - tx, y0 = r.top - ty;                       // dónde estaría sin moverlo
  const m = 4;
  const x = Math.max(a.left + m - x0, Math.min(a.right - m - (x0 + r.width), p[0]));
  const y = Math.max(a.top + m - y0, Math.min(a.bottom - m - (y0 + r.height), p[1]));
  return [Math.round(r.width > a.width ? a.left + m - x0 : x), Math.round(r.height > a.height ? a.top + m - y0 : y)];
}

function poner(el: HTMLElement, p: Pos) {
  el.style.translate = p[0] || p[1] ? `${p[0]}px ${p[1]}px` : '';
  el.classList.toggle('movido', !!(p[0] || p[1]));
}

/**
 * Agrega el asa al cuadro y lo hace movible dentro de «area». «clave» identifica el cuadro para recordar dónde quedó.
 * en línea: el asa va como primer elemento de una barra horizontal; si no, arriba al centro del cuadro.
 */
/**
 * los cuadros que ya se hicieron movibles o redimensionables (por el cuadro, no buscando el asa adentro: un cuadro que
 * se rearma queda un instante sin su asa, y si justo ahí se lo preparaba de nuevo recibía una segunda asa con su propio
 * vigilante; los dos vigilantes querían su asa primera y se corregían uno al otro para siempre: la app quedaba colgada.
 * Le pasó al usuario en la tablet, con las cartas debajo del 3D, al pegar una copia)
 */
const movibles = new WeakSet<HTMLElement>(), redimensionables = new WeakSet<HTMLElement>();
export function hacerMovible(el: HTMLElement, area: HTMLElement, clave: string, o: { enLinea?: boolean } = {}) {
  if (movibles.has(el) || el.querySelector(':scope > .asa-mover')) return;
  movibles.add(el);
  el.classList.add('movible');
  const asa = document.createElement('button');
  asa.type = 'button';
  asa.className = `asa-mover${o.enLinea ? ' en-linea' : ''}`;
  asa.textContent = o.enLinea ? '⠿' : '';
  asa.title = 'Arrastrá para mover este cuadro (doble clic: vuelve a su lugar)';
  asa.setAttribute('aria-label', 'Mover este cuadro');
  el.prepend(asa);
  const guardado = leer()[clave];
  // (lo guardado puede haber quedado afuera si cambió la ventana: se vuelve a meter en la planta)
  if (guardado) { poner(el, guardado); requestAnimationFrame(() => { const p = desplazamiento(el); if (p[0] || p[1]) poner(el, acotar(el, area, p)); }); }

  let arr: { id: number; x: number; y: number; p: Pos; quien: HTMLElement } | null = null;
  const empezar = (ev: PointerEvent, quien: HTMLElement) => {
    ev.preventDefault(); ev.stopPropagation();
    arr = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, p: desplazamiento(el), quien };
    try { quien.setPointerCapture(ev.pointerId); } catch { /* el puntero ya se soltó */ }
    el.classList.add('moviendose');
  };
  const mover = (ev: PointerEvent) => {
    if (!arr || ev.pointerId !== arr.id) return;
    ev.stopPropagation();
    poner(el, acotar(el, area, [arr.p[0] + ev.clientX - arr.x, arr.p[1] + ev.clientY - arr.y]));
  };
  const fin = (ev: PointerEvent) => {
    if (!arr || ev.pointerId !== arr.id) return;
    arr = null; el.classList.remove('moviendose');
    const p = desplazamiento(el);
    const mem = leer();
    if (p[0] || p[1]) mem[clave] = p; else delete mem[clave];
    guardar();
  };
  asa.addEventListener('pointerdown', ev => { if (ev.button === 0) empezar(ev, asa); });
  asa.addEventListener('pointermove', mover);
  asa.addEventListener('pointerup', fin);
  asa.addEventListener('pointercancel', fin);
  // también se arrastra desde cualquier parte del borde (con el dedo, una franja un poco más ancha), salvo sobre un
  // control (un botón o un campo pegado al borde siguen andando), la barra de desplazamiento o el tirador del tamaño
  el.addEventListener('pointerdown', ev => {
    if (ev.button !== 0 || arr || !enBorde(el, ev, ev.pointerType === 'touch' ? BORDE_DEDO : BORDE)) return;
    empezar(ev, el);
  }, true);
  el.addEventListener('pointermove', ev => {
    if (arr) { mover(ev); return; }
    if (ev.pointerType === 'mouse') el.classList.toggle('borde-mover', enBorde(el, ev, BORDE));
  });
  el.addEventListener('pointerleave', () => el.classList.remove('borde-mover'));
  el.addEventListener('pointerup', fin);
  el.addEventListener('pointercancel', fin);
  // con el dedo, el borde no desplaza el contenido de la carta: la arrastra
  el.addEventListener('touchstart', ev => { const t = ev.touches[0]; if (ev.touches.length === 1 && t && enBorde(el, { clientX: t.clientX, clientY: t.clientY, target: ev.target }, BORDE_DEDO)) ev.preventDefault(); }, { capture: true, passive: false });
  asa.addEventListener('click', ev => ev.stopPropagation());
  asa.addEventListener('dblclick', ev => { ev.stopPropagation(); poner(el, [0, 0]); delete leer()[clave]; guardar(); });
  asa.addEventListener('keydown', ev => {
    const d: Record<string, Pos> = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] };
    if (!d[ev.key]) return;
    ev.preventDefault(); ev.stopPropagation();
    const p0 = desplazamiento(el), p = acotar(el, area, [p0[0] + d[ev.key][0], p0[1] + d[ev.key][1]]);
    poner(el, p); leer()[clave] = p; guardar();
  });
  // los cuadros que se rearman (replaceChildren) pierden el asa: se vuelve a poner primera
  // (si ya hay otra asa primera, no se pelea con ella: se saca la de más)
  new MutationObserver(() => {
    if (el.firstElementChild === asa) return;
    if (el.firstElementChild?.classList.contains('asa-mover')) { if (asa.parentElement === el) asa.remove(); return; }
    el.prepend(asa);
  }).observe(el, { childList: true });
  // si la ventana o el panel cambian de tamaño, el cuadro vuelve a entrar en la planta
  new ResizeObserver(() => { const p = desplazamiento(el); if (p[0] || p[1]) poner(el, acotar(el, area, p)); }).observe(area);
}

/** ancho de la franja del borde que arrastra el cuadro (px): con el mouse o el lápiz, y con el dedo */
const BORDE = 10, BORDE_DEDO = 16;
/** el puntero está en el borde del cuadro, y no sobre un control, la barra de desplazamiento ni el tirador del tamaño */
function enBorde(el: HTMLElement, ev: { clientX: number; clientY: number; target: EventTarget | null }, b: number): boolean {
  const r = el.getBoundingClientRect(), x = ev.clientX - r.left, y = ev.clientY - r.top;
  if (!(x >= 0 && y >= 0 && x <= r.width && y <= r.height)) return false;
  if (!(x < b || y < b || r.width - x < b || r.height - y < b)) return false;
  const t = ev.target instanceof Element ? ev.target : null;
  if (t && t !== el && t.closest('button, input, select, textarea, a, label, summary, [contenteditable], .asa-tamano, .asa-mover')) return false;
  // la barra de desplazamiento (a la derecha o abajo, entre el contenido y el borde)
  const sx = el.clientLeft + el.clientWidth, sy = el.clientTop + el.clientHeight;
  if ((x >= sx && x < r.width - el.clientLeft) || (y >= sy && y < r.height - el.clientTop)) return false;
  return true;
}

/**
 * Corre el cuadro dy px hacia abajo (sin recordarlo: es para que no quede debajo de la barra de herramientas). Si el
 * usuario lo había movido, se corre su desplazamiento; si no, su «top».
 */
export function apartarHaciaAbajo(el: HTMLElement, area: HTMLElement, dy: number) {
  if (!(dy > 0)) return;
  const a = area.getBoundingClientRect(), r0 = el.getBoundingClientRect();
  if (el.classList.contains('movido')) { const p = desplazamiento(el); poner(el, [p[0], p[1] + dy]); }
  else el.style.top = `${Math.round(r0.top - a.top + dy)}px`;
  // si así no entra, se achica hasta el borde de abajo de la planta y su contenido se desplaza por dentro
  const r = el.getBoundingClientRect(), alto = Math.floor(a.bottom - 4 - r.top);
  if (r.bottom > a.bottom - 4 && alto > 0) {
    el.style.setProperty('max-height', `${Math.max(80, alto)}px`, el.classList.contains('con-tamano') ? 'important' : '');
    if (el.classList.contains('con-tamano')) el.style.setProperty('height', `${Math.max(80, alto)}px`, 'important');
    el.style.overflowY = 'auto';
  }
}

const CLAVE_TAM = 'torre3d.tamanos.v1';
let tamanos: Record<string, [number, number]> | null = null;
function leerTam(): Record<string, [number, number]> {
  if (tamanos) return tamanos;
  try { tamanos = JSON.parse(localStorage.getItem(CLAVE_TAM) ?? '{}') as Record<string, [number, number]>; } catch { tamanos = {}; }
  return tamanos!;
}
function guardarTam() { try { localStorage.setItem(CLAVE_TAM, JSON.stringify(tamanos ?? {})); } catch { /* sin almacenamiento */ } }
function ponerTam(el: HTMLElement, t: [number, number] | null) {
  if (!t) { el.style.removeProperty('width'); el.style.removeProperty('height'); el.style.removeProperty('max-height'); el.classList.remove('con-tamano'); return; }
  el.style.setProperty('width', `${t[0]}px`, 'important');
  el.style.setProperty('height', `${t[1]}px`, 'important');
  el.style.setProperty('max-height', `${t[1]}px`, 'important');
  el.classList.add('con-tamano');
}

/** agrega el tirador para cambiar el tamaño de la carta (dentro de «area»); «clave» recuerda el tamaño */
export function hacerRedimensionable(el: HTMLElement, area: HTMLElement, clave: string) {
  if (redimensionables.has(el) || el.querySelector(':scope > .asa-tamano')) return;
  redimensionables.add(el);
  el.classList.add('redimensionable');
  const asa = document.createElement('button');
  asa.type = 'button';
  asa.className = 'asa-tamano';
  asa.title = 'Arrastrá para cambiar el tamaño de esta carta (doble clic: vuelve al tamaño de siempre)';
  asa.setAttribute('aria-label', 'Cambiar el tamaño de esta carta');
  el.append(asa);
  const t0 = leerTam()[clave];
  if (t0) ponerTam(el, t0);
  let arr: { id: number; x: number; y: number; w: number; h: number } | null = null;
  asa.addEventListener('pointerdown', ev => {
    if (ev.button !== 0) return;
    ev.preventDefault(); ev.stopPropagation();
    const r = el.getBoundingClientRect();
    arr = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, w: r.width, h: r.height };
    asa.setPointerCapture(ev.pointerId);
    el.classList.add('cambiando-tamano');
  });
  asa.addEventListener('pointermove', ev => {
    if (!arr || ev.pointerId !== arr.id) return;
    const r = el.getBoundingClientRect(), a = area.getBoundingClientRect();
    // no más allá del área de la planta, y no tan chica que no se pueda usar
    const w = Math.round(Math.max(170, Math.min(a.right - r.left - 4, arr.w + ev.clientX - arr.x)));
    const h = Math.round(Math.max(90, Math.min(a.bottom - r.top - 4, arr.h + ev.clientY - arr.y)));
    ponerTam(el, [w, h]);
  });
  const fin = (ev: PointerEvent) => {
    if (!arr || ev.pointerId !== arr.id) return;
    arr = null; el.classList.remove('cambiando-tamano');
    const r = el.getBoundingClientRect();
    leerTam()[clave] = [Math.round(r.width), Math.round(r.height)]; guardarTam();
    area.dispatchEvent(new Event('carta-cambiada'));
  };
  asa.addEventListener('pointerup', fin);
  asa.addEventListener('pointercancel', fin);
  asa.addEventListener('click', ev => ev.stopPropagation());
  asa.addEventListener('dblclick', ev => { ev.stopPropagation(); ponerTam(el, null); delete leerTam()[clave]; guardarTam(); area.dispatchEvent(new Event('carta-cambiada')); });
  // los cuadros que se rearman pierden el tirador: se vuelve a poner último
  new MutationObserver(() => {
    if (el.lastElementChild === asa) return;
    if (el.lastElementChild?.classList.contains('asa-tamano')) { if (asa.parentElement === el) asa.remove(); return; }
    el.append(asa);
  }).observe(el, { childList: true });
}
