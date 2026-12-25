/**
 * El zoom propio de la app: agranda o achica toda la interfaz (letras, botones, cartas, paneles) sin tocar el zoom del
 * navegador. Usa la propiedad «zoom» de CSS sobre la raíz (estándar en los navegadores actuales: las coordenadas del
 * mouse, el lápiz y el toque siguen coincidiendo con lo dibujado). Se guarda en el navegador.
 * Una pastilla con el porcentaje en la cabecera, siempre a la vista, abre la lista de tamaños (y «Automático», según la
 * pantalla). Atajos: Alt + «+», Alt + «−» y Alt + 0.
 */
export const NIVELES_ZOOM = [0.8, 0.9, 1, 1.1, 1.25, 1.4, 1.6];
const CLAVE = 'torre3d.zoomUI';

let actual = 1;
let auto = false;
const avisos: ((z: number) => void)[] = [];

/**
 * Con «zoom» en la raíz, el navegador da la posición del puntero (clientX…), las cajas (getBoundingClientRect) y el
 * ancho de la ventana (innerWidth) en píxeles de pantalla, pero el resto de las medidas (clientWidth, style.left, los
 * viewBox, ox/escala de la planta) quedan en píxeles de la página sin zoom. En vez de corregir cada cuenta de la app
 * (unas 80, en la planta, los cortes, el túnel, las cartas y el 3D), acá se corrige en un solo lugar: esas lecturas se
 * dividen por el zoom (y elementFromPoint multiplica), así todo el código ve las mismas unidades que al 100 %.
 * Con el zoom en 100 % no cambia nada.
 */
function instalarUnidades() {
  const w = window as unknown as { __zoomUI?: boolean };
  if (w.__zoomUI || typeof Element === 'undefined') return;
  w.__zoomUI = true;
  const getter = (proto: object, prop: string) => {
    for (let p: object | null = proto; p; p = Object.getPrototypeOf(p)) { const d = Object.getOwnPropertyDescriptor(p, prop); if (d?.get) return d.get; }
    return null;
  };
  const dividir = (proto: object | undefined, props: string[]) => {
    if (!proto) return;
    props.forEach(prop => {
      const g = getter(proto, prop); if (!g) return;
      Object.defineProperty(proto, prop, { configurable: true, enumerable: true, get(this: unknown) { const v = g.call(this) as number; return actual === 1 ? v : v / actual; } });
    });
  };
  dividir(MouseEvent.prototype, ['clientX', 'clientY', 'pageX', 'pageY', 'x', 'y', 'movementX', 'movementY']);
  if (typeof Touch !== 'undefined') dividir(Touch.prototype, ['clientX', 'clientY', 'pageX', 'pageY']);
  const caja = (r: DOMRect) => (actual === 1 ? r : new DOMRect(r.x / actual, r.y / actual, r.width / actual, r.height / actual));
  const gbcr = Element.prototype.getBoundingClientRect;
  Element.prototype.getBoundingClientRect = function (this: Element) { return caja(gbcr.call(this)); };
  const efp = Document.prototype.elementFromPoint, efps = Document.prototype.elementsFromPoint;
  Document.prototype.elementFromPoint = function (this: Document, x: number, y: number) { return efp.call(this, x * actual, y * actual); };
  Document.prototype.elementsFromPoint = function (this: Document, x: number, y: number) { return efps.call(this, x * actual, y * actual); };
  (['innerWidth', 'innerHeight'] as const).forEach(prop => {
    const d = Object.getOwnPropertyDescriptor(window, prop) ?? Object.getOwnPropertyDescriptor(Window.prototype, prop);
    const g = d?.get; if (!g) return;
    Object.defineProperty(window, prop, { configurable: true, enumerable: true, get() { const v = g.call(window) as number; return actual === 1 ? v : v / actual; } });
  });
}

export const zoomUI = () => actual;

/**
 * Las reglas @media por ancho (tablet, pantalla chica, cabecera en un renglón…) miran la ventana sin zoom: con la
 * interfaz al 160 % en una pantalla de 1440 px queda lugar para 900 px, pero la app seguiría armada como en 1440. Con
 * zoom, cada regla por ancho, alto u orientación se evalúa con el lugar que queda de verdad (la ventana dividida por el
 * zoom) y se prende o se apaga a mano; al 100 % vuelven a ser las originales.
 */
const MEDIA_ORIG = new WeakMap<CSSMediaRule, string>();
const POR_TAMANO = /width|height|orientation/;
export function coincideMedia(q: string): boolean {
  if (actual === 1) return matchMedia(q).matches;
  const W = window.innerWidth, H = window.innerHeight;
  return q.split(',').some(parte => parte.trim().split(/\s+and\s+/i).every(t0 => {
    const t = t0.trim().replace(/^only\s+/i, '');
    if (/^(screen|all)$/i.test(t)) return true;
    if (/^print$/i.test(t)) return false;
    const m = /^\(\s*(min|max)-(width|height)\s*:\s*([\d.]+)px\s*\)$/i.exec(t);
    if (m) { const v = m[2].toLowerCase() === 'width' ? W : H, n = Number(m[3]); return m[1].toLowerCase() === 'min' ? v >= n : v <= n; }
    const o = /^\(\s*orientation\s*:\s*(portrait|landscape)\s*\)$/i.exec(t);
    if (o) return (H >= W) === (o[1].toLowerCase() === 'portrait');
    return matchMedia(t).matches;
  }));
}
function ajustarMedias() {
  const recorrer = (reglas: CSSRuleList) => {
    for (const r of Array.from(reglas)) {
      if (r instanceof CSSMediaRule) {
        const orig = MEDIA_ORIG.get(r) ?? r.media.mediaText;
        if (POR_TAMANO.test(orig) && !/print/i.test(orig)) {
          MEDIA_ORIG.set(r, orig);
          const nuevo = actual === 1 ? orig : coincideMedia(orig) ? 'all' : 'not all';
          if (r.media.mediaText !== nuevo) r.media.mediaText = nuevo;
        }
        recorrer(r.cssRules);
      } else if ('cssRules' in r && (r as CSSGroupingRule).cssRules) recorrer((r as CSSGroupingRule).cssRules);
    }
  };
  for (const h of Array.from(document.styleSheets)) { try { recorrer(h.cssRules); } catch { /* hoja de otro origen */ } }
}
let mediasVigiladas = false;
function vigilarMedias() {
  if (mediasVigiladas) return; mediasVigiladas = true;
  window.addEventListener('resize', () => { if (actual !== 1) ajustarMedias(); });
  // hojas que llegan después (las de un módulo que se carga más tarde)
  new MutationObserver(() => { if (actual !== 1) ajustarMedias(); }).observe(document.head, { childList: true });
}
export function alCambiarZoom(f: (z: number) => void) { avisos.push(f); }

/**
 * «Automático»: el tamaño según la pantalla. Una notebook chica necesita la interfaz un punto más chica para que la
 * cabecera y los paneles entren; un monitor muy grande, más grande para leerla de lejos. En una pantalla táctil nunca
 * se achica (los botones tienen que alcanzar para el dedo).
 */
export function zoomAutomatico(ancho: number, tactil = false): number {
  if (ancho >= 3200) return 1.4;
  if (ancho >= 2400) return 1.25;
  if (ancho >= 1100 && ancho < 1400 && !tactil) return 0.9;
  return 1;
}
const anchoVentana = () => window.innerWidth * actual;
const zoomDeAuto = () => zoomAutomatico(anchoVentana(), matchMedia('(pointer: coarse)').matches);
export const zoomEsAuto = () => auto;
export function ponerZoomAuto() { ponerZoom(zoomDeAuto(), true); }

export function ponerZoom(z: number, esAuto = false) {
  instalarUnidades();
  auto = esAuto;
  const n = NIVELES_ZOOM.reduce((m, x) => (Math.abs(x - z) < Math.abs(m - z) ? x : m), 1);
  actual = n;
  document.documentElement.style.setProperty('zoom', n === 1 ? '' : String(n));
  document.documentElement.style.setProperty('--zoom-ui', String(n));
  document.documentElement.dataset.zoom = String(Math.round(n * 100));
  try { localStorage.setItem(CLAVE, auto ? 'auto' : String(n)); } catch { /* sin almacenamiento */ }
  ajustarMedias(); vigilarMedias();
  avisos.forEach(f => f(n));
  // los lienzos (planta, 3D, diagramas) se vuelven a medir
  window.dispatchEvent(new Event('resize'));
}
export const zoomMas = () => ponerZoom(NIVELES_ZOOM[Math.min(NIVELES_ZOOM.length - 1, NIVELES_ZOOM.indexOf(actual) + 1)]);
export const zoomMenos = () => ponerZoom(NIVELES_ZOOM[Math.max(0, NIVELES_ZOOM.indexOf(actual) - 1)]);

/** lee el zoom guardado, arma la lista de tamaños de la pastilla y conecta los atajos */
export function montarZoomUI(boton: HTMLButtonElement, valor: HTMLElement, menu: HTMLElement, cerrar: () => void) {
  const crear = (texto: string, rol: string, accion: () => void) => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = texto; b.setAttribute('role', rol); b.addEventListener('click', accion);
    return b;
  };
  const pasos = document.createElement('div'); pasos.className = 'zoom-pasos';
  const menos = crear('A−', 'menuitem', zoomMenos), mas = crear('A+', 'menuitem', zoomMas);
  menos.title = 'Achicar la interfaz (Alt + −)'; menos.setAttribute('aria-label', 'Achicar la interfaz');
  mas.title = 'Agrandar la interfaz (Alt + +)'; mas.setAttribute('aria-label', 'Agrandar la interfaz');
  pasos.append(menos, mas);
  const lista = document.createElement('div'); lista.className = 'zoom-niveles';
  const bAuto = crear('Automático (según la pantalla)', 'menuitemradio', () => { ponerZoomAuto(); cerrar(); });
  const niveles = NIVELES_ZOOM.map(z => crear(`${Math.round(z * 100)} %`, 'menuitemradio', () => { ponerZoom(z); cerrar(); }));
  lista.append(bAuto, ...niveles);
  menu.replaceChildren(pasos, lista);
  const pintar = (z: number) => {
    const pct = `${Math.round(z * 100)} %`;
    valor.textContent = pct;
    const marca = boton.querySelector<HTMLElement>('#b-zoom-auto'); if (marca) marca.hidden = !auto;
    boton.setAttribute('aria-label', `Tamaño de la interfaz: ${pct}${auto ? ', automático' : ''}. Elegir otro`);
    menos.disabled = z <= NIVELES_ZOOM[0]; mas.disabled = z >= NIVELES_ZOOM[NIVELES_ZOOM.length - 1];
    bAuto.setAttribute('aria-checked', String(auto));
    niveles.forEach((b, i) => b.setAttribute('aria-checked', String(!auto && NIVELES_ZOOM[i] === z)));
  };
  alCambiarZoom(pintar);
  document.addEventListener('keydown', ev => {
    if (!ev.altKey || ev.ctrlKey || ev.metaKey) return;
    if (ev.key === '+' || ev.key === '=' || ev.code === 'NumpadAdd') { ev.preventDefault(); zoomMas(); }
    else if (ev.key === '-' || ev.code === 'NumpadSubtract') { ev.preventDefault(); zoomMenos(); }
    else if (ev.key === '0' || ev.code === 'Numpad0') { ev.preventDefault(); ponerZoom(1); }
  });
  // en automático, si la ventana cambia de tamaño (otra pantalla) el zoom se vuelve a elegir
  window.addEventListener('resize', () => { if (auto && zoomDeAuto() !== actual) ponerZoomAuto(); });
  let g: string | null = null;
  try { g = localStorage.getItem(CLAVE); } catch { /* sin almacenamiento */ }
  if (g === 'auto') ponerZoomAuto(); else ponerZoom(Number(g ?? '1') || 1);
}
