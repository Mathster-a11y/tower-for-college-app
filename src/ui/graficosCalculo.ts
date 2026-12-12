/**
 * Dos gráficos de cálculo que antes eran solo tablas:
 *  - Rigidez (método FEM): la forma de cada modo de vibrar en altura y la planta de arriba movida por el modo.
 *  - Estabilidad (métodos CIRSOC y FEM): la presión bajo la platea en cada combinación de servicio del suelo, contra la
 *    tensión admisible del estudio de suelos.
 * Solo dibujan: los números salen del cálculo (metodos/fem y fundaciones.sueloCirsoc).
 */
import { estado, fmt } from './estado';
import { vientoCirsoc } from './cirsoc102';
import { muestra, type Tam } from './diagramas';
import { formaModo, perfilPresion } from '../engine/graficosCalculo';
import { plantaDeNivel, puntosSilueta } from '../engine/silueta';
import type { ResultadoMetodoFem } from '../engine/metodos/fem';
import type { Proyecto } from '../engine/modelo';
import { sueloCirsoc, type SueloCirsoc } from '../engine/fundaciones';
import { pesoExoFundacion, type ExoDireccion } from '../engine/exoReglamento';

const NS = 'http://www.w3.org/2000/svg';
type Attrs = Record<string, string | number>;
const el = <K extends keyof SVGElementTagNameMap>(tag: K, a: Attrs = {}, txt?: string) => {
  const e = document.createElementNS(NS, tag);
  Object.entries(a).forEach(([k, v]) => e.setAttribute(k, String(v)));
  if (txt !== undefined) e.textContent = txt;
  return e;
};
const figura = (titulo: string) => {
  const fig = document.createElement('figure');
  fig.className = 'diagrama';
  const cap = document.createElement('figcaption');
  cap.textContent = titulo;
  fig.append(cap);
  return fig;
};
const nota = (t: string) => Object.assign(document.createElement('p'), { className: 'nota', textContent: t });
const MOVIMIENTO = { x: 'en x (viento B)', y: 'en y (viento A)', giro: 'giro' } as const;

/** los primeros modos del modelo FEM: forma en altura (x, y y giro) y la planta de arriba movida */
export function graficoModos(r: ResultadoMetodoFem, p: Proyecto, tam: Tam = {}): HTMLElement {
  const fig = figura('Modos de vibrar del modelo FEM: forma en altura y planta de arriba');
  const modos = r.modos.filter(m => m.f > 1e-6).slice(0, 6);
  if (!modos.length || !r.modelo.z.length) { fig.append(nota('El modelo no tiene modos.')); return fig; }
  const ley = document.createElement('div');
  ley.className = 'leyenda';
  ley.append(muestra('deformada', 'corrimiento en x'), muestra('deformada', 'corrimiento en y', true), muestra('corte', 'giro × radio de giro'));
  fig.append(ley);
  const n = modos.length, ancho = Math.max(560, tam.ancho ?? 760), col = ancho / n;
  const hTit = 64, hPlanta = Math.min(110, col * 0.9), alto = Math.max(380, Math.min(560, (tam.alto ?? 460))), hAlt = alto - hTit - hPlanta - 22;
  const svg = el('svg', { viewBox: `0 0 ${ancho} ${alto}`, class: 'grafico', role: 'img', 'aria-label': 'Formas de los modos de vibrar' });
  const z = r.modelo.z, zTop = z[z.length - 1] || 1;
  const Z = (zz: number) => hTit + hAlt - (zz / zTop) * hAlt;
  // la planta de arriba: silueta del nivel más alto, en sus coordenadas (centro de PB = 0, 0)
  const pts = puntosSilueta(plantaDeNivel(p, 0).silueta);
  const xs = pts.map(q => q.x), ys = pts.map(q => q.y);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const tam0 = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) || 1;
  const usaA = r.n1.A, usaB = r.n1.B;
  modos.forEach((m, i) => {
    const x0 = col * i + col / 2, A = col * 0.36;
    const f = formaModo(m, z, r.masas, r.inercias);
    // títulos
    svg.append(el('text', { x: x0, y: 14, class: 'd-valor', 'text-anchor': 'middle' }, `Modo ${i + 1}`));
    svg.append(el('text', { x: x0, y: 28, class: 'd-eje', 'text-anchor': 'middle' }, `f = ${fmt(m.f, 3)} Hz`));
    svg.append(el('text', { x: x0, y: 41, class: 'd-eje', 'text-anchor': 'middle' }, `T = ${fmt(m.T, 2)} s`));
    const entra = Math.abs(m.f - usaA) < 1e-9 ? 'entra al viento A' : Math.abs(m.f - usaB) < 1e-9 ? 'entra al viento B' : MOVIMIENTO[m.dominante];
    svg.append(el('text', { x: x0, y: 55, class: entra.startsWith('entra') ? 'd-valor' : 'd-eje', 'text-anchor': 'middle' }, entra));
    // eje sin deformar y niveles de referencia
    if (i > 0) svg.append(el('line', { x1: col * i, x2: col * i, y1: 4, y2: alto - 4, class: 'd-grilla' }));
    svg.append(el('line', { x1: x0, x2: x0, y1: Z(0), y2: Z(zTop), class: 'd-cero' }));
    svg.append(el('line', { x1: x0 - A, x2: x0 + A, y1: Z(0), y2: Z(0), class: 'd-pb' }));
    // las tres componentes (se omite la que no se mueve)
    const linea = (v: number[], cls: string) => {
      if (Math.max(...v.map(Math.abs)) < 0.02) return;
      svg.append(el('polyline', { points: v.map((u, k) => `${(x0 + u * A).toFixed(1)},${Z(f.z[k]).toFixed(1)}`).join(' '), class: `d-linea ${cls}` }));
    };
    linea(f.giro, 'd-c-corte-l');
    linea(f.uy, 'd-c-deformada-l punteada');
    linea(f.ux, 'd-c-deformada-l');
    // planta de arriba, quieta (contorno) y movida por el modo
    const pyc = hTit + hAlt + 14 + hPlanta / 2, esc = (Math.min(col * 0.78, hPlanta) / tam0) * 0.8;
    const P = (x: number, y: number) => `${(x0 + (x - cx) * esc).toFixed(1)},${(pyc - (y - cy) * esc).toFixed(1)}`;
    svg.append(el('polygon', { points: pts.map(q => P(q.x, q.y)).join(' '), class: 'd-contorno' }));
    const { ux, uy, th } = f.arriba;
    // corrimiento máximo de la planta = 18 % de su tamaño, para que se lea el movimiento
    const mov = (q: { x: number; y: number }) => ({ dx: ux - th * q.y, dy: uy + th * q.x });
    const mx = Math.max(...pts.map(q => { const d = mov(q); return Math.hypot(d.dx, d.dy); })) || 1, k = (0.18 * tam0) / mx;
    svg.append(el('polygon', { points: pts.map(q => { const d = mov(q); return P(q.x + d.dx * k, q.y + d.dy * k); }).join(' '), class: m.dominante === 'giro' ? 'd-linea d-c-corte-l' : 'd-linea d-c-deformada-l' }));
  });
  svg.append(el('text', { x: 4, y: Z(0) - 4, class: 'd-eje' }, 'PB'));
  fig.append(svg);
  fig.append(nota(`Cada columna es un modo, del más lento al más rápido. Arriba, la forma en altura (el mayor corrimiento vale 1; el giro se pasa a corrimiento con el radio de giro de cada losa). Abajo, la planta de arriba quieta (gris) y movida por el modo. La primera frecuencia con movimiento en y entra al viento A y la primera en x, al viento B (CIRSOC 102-25, art. 1.9).`));
  return fig;
}

/** presión bajo la platea en cada combinación de servicio (CIRSOC 102-25, B.4.2), contra σt adm */
export function graficoSuelo(su: SueloCirsoc, dir: 'A' | 'B', b: number, tam: Tam = {}): HTMLElement {
  const d = su.dirs.find(x => x.dir === dir);
  const fig = figura(`3 · Presión bajo la platea, viento ${dir} (CIRSOC: combinaciones de servicio)`);
  if (!d) { fig.append(nota('Sin datos.')); return fig; }
  const ley = document.createElement('div');
  ley.className = 'leyenda';
  ley.append(muestra('compresion', 'presión del suelo (compresión)'), muestra('tinta', `σt adm = ${fmt(su.sigmaAdm, 2)} kg/cm²`, true));
  fig.append(ley);
  const ancho = Math.max(460, tam.ancho ?? 640), mi = 178, md = 70, fila = 118, alto = d.combos.length * fila + 28;
  const svg = el('svg', { viewBox: `0 0 ${ancho} ${alto}`, class: 'grafico', role: 'img', 'aria-label': `Presión bajo la platea, viento ${dir}` });
  const X = (x: number) => mi + ((x + b / 2) / b) * (ancho - mi - md);
  const sMax = Math.max(su.sigmaAdm, ...d.combos.map(c => (isFinite(c.sMax) ? c.sMax : 0))) || 1;
  // el viento empuja hacia la derecha
  svg.append(el('text', { x: X(-b / 2), y: 14, class: 'd-eje' }, `viento ${dir} →`));
  svg.append(el('text', { x: X(b / 2), y: 14, class: 'd-eje', 'text-anchor': 'end' }, `platea b = ${fmt(b, 2)} m`));
  d.combos.forEach((c, i) => {
    const y0 = 28 + i * fila, yP = y0 + 30, hS = fila - 52, S = (s: number) => yP + 8 + (s / sMax) * hS;
    // rótulo de la combinación
    svg.append(el('text', { x: 6, y: y0 + 14, class: 'd-valor' }, c.nombre));
    svg.append(el('text', { x: 6, y: y0 + 29, class: 'd-eje' }, `N = ${fmt(c.N, 0)} t`));
    svg.append(el('text', { x: 6, y: y0 + 43, class: 'd-eje' }, `e = ${fmt(c.e, 2)} m · b/6 = ${fmt(c.nucleo, 2)}`));
    const est = c.vuelca ? 'R sale de la platea' : c.sMax > su.sigmaAdm ? 'σ máx > σt adm' : c.parcial ? 'contacto parcial' : 'verifica';
    svg.append(el('text', { x: 6, y: y0 + 57, class: 'd-eje' }, est));
    // platea y núcleo central
    svg.append(el('rect', { x: X(-b / 2), y: yP, width: X(b / 2) - X(-b / 2), height: 8, class: 'd-muro' }));
    for (const s of [-1, 1]) svg.append(el('line', { x1: X((s * b) / 6), x2: X((s * b) / 6), y1: yP - 4, y2: yP + 12, class: 'd-cero' }));
    // la resultante, a e del centro hacia sotavento
    if (isFinite(c.e) && c.e < b / 2) {
      const xr = X(Math.min(c.e, b / 2));
      svg.append(el('line', { x1: xr, x2: xr, y1: y0 + 6, y2: yP - 2, class: 'd-c-tinta-l', 'stroke-width': 2 }));
      svg.append(el('polygon', { points: `${xr - 4},${yP - 8} ${xr + 4},${yP - 8} ${xr},${yP - 1}`, class: 'd-c-tinta' }));
    }
    // diagrama de presiones (compresión hacia abajo)
    const pp = perfilPresion(c, b);
    if (pp.length) {
      const [a1, a2] = pp;
      svg.append(el('polygon', { points: `${X(a1.x)},${yP + 8} ${X(a2.x)},${yP + 8} ${X(a2.x)},${S(a2.s)} ${X(a1.x)},${S(a1.s)}`, class: 'd-c-compresion', opacity: 0.35 }));
      svg.append(el('line', { x1: X(a1.x), x2: X(a2.x), y1: S(a1.s), y2: S(a2.s), class: 'd-linea d-c-compresion-l' }));
      svg.append(el('text', { x: X(a2.x) + 4, y: S(a2.s) + 4, class: 'd-valor' }, fmt(a2.s, 2)));
      if (!c.parcial) svg.append(el('text', { x: X(a1.x) + 4, y: Math.max(S(a1.s), yP + 10) + 13, class: 'd-valor' }, fmt(a1.s, 2)));
      else svg.append(el('text', { x: (X(-b / 2) + X(a1.x)) / 2, y: yP + 22, class: 'd-eje', 'text-anchor': 'middle' }, 'se despega'));
    }
    // tensión admisible
    svg.append(el('line', { x1: X(-b / 2), x2: X(b / 2), y1: S(su.sigmaAdm), y2: S(su.sigmaAdm), class: 'd-ref' }));
    if (i < d.combos.length - 1) svg.append(el('line', { x1: 4, x2: ancho - 4, y1: y0 + fila - 6, y2: y0 + fila - 6, class: 'd-grilla' }));
  });
  fig.append(svg);
  fig.append(nota(`Platea rígida de ${fmt(b, 2)} m en el sentido del viento ${dir}, con el peso G = ${fmt(su.G, 0)} t, la sobrecarga L = ${fmt(su.Lt, 0)} t y el momento del viento en la fundación (${fmt(d.Mw, 0)} tm). Las fundaciones van por tensiones admisibles, con las combinaciones de servicio del 102-25 (Apéndice B.4.2). Las marcas sobre la platea son el núcleo central (±b/6): con la resultante adentro, toda la platea apoya; afuera, se despega del lado de barlovento. Kg/cm², compresión hacia abajo.`));
  return fig;
}

/** la presión en el suelo del método elegido (CIRSOC y FEM: 102-25 y combinaciones de servicio); null con Planilla y Guía */
export function sueloDelMetodo(): { su: SueloCirsoc; b: number } | null {
  const met = estado.config.metodo, p = estado.proyecto;
  if (met !== 'cirsoc' && met !== 'fem') return null;
  try {
    const exo = estado.calculo.cirsoc?.exo;
    const acero = pesoExoFundacion(p, exo && 'W' in exo.A ? (exo as Record<'A' | 'B', ExoDireccion>) : null).total;
    return { su: sueloCirsoc(p, vientoCirsoc(), acero), b: estado.dir === 'A' ? p.fundacion.b1 : p.fundacion.a1 };
  } catch { return null; }
}
