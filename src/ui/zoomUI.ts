/**
 * El zoom propio de la app: agranda o achica toda la interfaz (letras, botones, cartas, paneles) sin tocar el zoom del
 * navegador. Usa la propiedad «zoom» de CSS sobre la raíz (estándar en los navegadores actuales: las coordenadas del
 * mouse, el lápiz y el toque siguen coincidiendo con lo dibujado). Se guarda en el navegador.
 * Botones A− / 100 % / A+ en la barra y atajos Alt + «+», Alt + «−» y Alt + 0.
 */
export const NIVELES_ZOOM = [0.8, 0.9, 1, 1.1, 1.25, 1.4, 1.6];
const CLAVE = 'torre3d.zoomUI';

let actual = 1;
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

export function ponerZoom(z: number) {
  instalarUnidades();
  const n = NIVELES_ZOOM.reduce((m, x) => (Math.abs(x - z) < Math.abs(m - z) ? x : m), 1);
  actual = n;
  document.documentElement.style.setProperty('zoom', n === 1 ? '' : String(n));
  document.documentElement.style.setProperty('--zoom-ui', String(n));
  document.documentElement.dataset.zoom = String(Math.round(n * 100));
  try { localStorage.setItem(CLAVE, String(n)); } catch { /* sin almacenamiento */ }
  ajustarMedias(); vigilarMedias();
  avisos.forEach(f => f(n));
  // los lienzos (planta, 3D, diagramas) se vuelven a medir
  window.dispatchEvent(new Event('resize'));
}
export const zoomMas = () => ponerZoom(NIVELES_ZOOM[Math.min(NIVELES_ZOOM.length - 1, NIVELES_ZOOM.indexOf(actual) + 1)]);
export const zoomMenos = () => ponerZoom(NIVELES_ZOOM[Math.max(0, NIVELES_ZOOM.indexOf(actual) - 1)]);

/** lee el zoom guardado, conecta los botones (si están) y los atajos */
export function montarZoomUI(menos: HTMLButtonElement | null, valor: HTMLButtonElement | null, mas: HTMLButtonElement | null) {
  const pintar = (z: number) => {
    if (valor) { valor.textContent = `${Math.round(z * 100)} %`; valor.setAttribute('aria-label', `Tamaño de la interfaz: ${Math.round(z * 100)} %. Volver al 100 %`); }
    if (menos) menos.disabled = z <= NIVELES_ZOOM[0];
    if (mas) mas.disabled = z >= NIVELES_ZOOM[NIVELES_ZOOM.length - 1];
  };
  alCambiarZoom(pintar);
  menos?.addEventListener('click', zoomMenos);
  mas?.addEventListener('click', zoomMas);
  valor?.addEventListener('click', () => ponerZoom(1));
  document.addEventListener('keydown', ev => {
    if (!ev.altKey || ev.ctrlKey || ev.metaKey) return;
    if (ev.key === '+' || ev.key === '=' || ev.code === 'NumpadAdd') { ev.preventDefault(); zoomMas(); }
    else if (ev.key === '-' || ev.code === 'NumpadSubtract') { ev.preventDefault(); zoomMenos(); }
    else if (ev.key === '0' || ev.code === 'Numpad0') { ev.preventDefault(); ponerZoom(1); }
  });
  let z = 1;
  try { z = Number(localStorage.getItem(CLAVE) ?? '1') || 1; } catch { /* sin almacenamiento */ }
  ponerZoom(z);
}
