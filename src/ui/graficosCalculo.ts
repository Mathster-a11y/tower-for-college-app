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
import { anchoPB, dintelesCirsoc, torsoresNucleos, type DintelCirsoc } from '../engine/metodos/cirsoc';
import { dintelesGuia, type DintelGuia } from '../engine/verificaciones';
import { torsorFem } from '../engine/metodos/fem';
import { rectangulos, tipoDe } from '../engine/modelo';
import type { NucleoCerrado } from '../engine/torsionNucleos';

const NS = 'http://www.w3.org/2000/svg';
type Attrs = Record<string, string | number>;
export const el = <K extends keyof SVGElementTagNameMap>(tag: K, a: Attrs = {}, txt?: string) => {
  const e = document.createElementNS(NS, tag);
  Object.entries(a).forEach(([k, v]) => e.setAttribute(k, String(v)));
  if (txt !== undefined) e.textContent = txt;
  return e;
};
export const figura = (titulo: string) => {
  const fig = document.createElement('figure');
  fig.className = 'diagrama';
  const cap = document.createElement('figcaption');
  cap.textContent = titulo;
  fig.append(cap);
  return fig;
};
export const nota = (t: string) => Object.assign(document.createElement('p'), { className: 'nota', textContent: t });
const MOVIMIENTO = { x: 'en x', y: 'en y', giro: 'giro' } as const;

/** los primeros modos del modelo FEM: forma en altura (x, y y giro) y la planta de arriba movida */
export function graficoModos(r: ResultadoMetodoFem, p: Proyecto, tam: Tam = {}): HTMLElement {
  const fig = figura('Modos de vibrar del modelo FEM: forma en altura y planta de arriba');
  // columnas de al menos 110 px: en pantallas angostas, menos modos
  const modos = r.modos.filter(m => m.f > 1e-6).slice(0, Math.max(3, Math.min(6, Math.floor(Math.max(560, tam.ancho ?? 760) / 110))));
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
    const entra = Math.abs(m.f - usaA) < 1e-9 ? '→ viento A' : Math.abs(m.f - usaB) < 1e-9 ? '→ viento B' : MOVIMIENTO[m.dominante];
    svg.append(el('text', { x: x0, y: 55, class: entra.startsWith('→') ? 'd-valor' : 'd-eje', 'text-anchor': 'middle' }, entra));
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
  fig.append(nota(`Cada columna es un modo, del más lento al más rápido. Arriba, la forma en altura (el mayor corrimiento vale 1; el giro se pasa a corrimiento con el radio de giro de cada losa). Abajo, la planta de arriba quieta (gris) y movida por el modo. «→ viento A»: la primera frecuencia con movimiento en y, que entra al viento A; «→ viento B», la primera en x (CIRSOC 102-25, art. 1.9). En x es el sentido del viento B y en y, el del A.`));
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

// ---------------------------------------------------------------------------------------------------- dinteles
type ListaDinteles = { tipo: 'cirsoc'; lista: DintelCirsoc[] } | { tipo: 'guia'; lista: DintelGuia[] };
/** los dinteles de PB del método elegido en el viento «dir»: CIRSOC y FEM con el 201-25; los demás, con la guía */
export function dintelesDelMetodo(dir: 'A' | 'B'): ListaDinteles | null {
  const c = estado.calculo, p = estado.proyecto, met = estado.config.metodo;
  try {
    if ((met === 'cirsoc' || met === 'fem') && c.cirsoc) return { tipo: 'cirsoc', lista: dintelesCirsoc(p, c.cirsoc.verif).filter(x => x.v.dir === dir) };
    if (!c.asig || !c.corr) return null;
    return { tipo: 'guia', lista: dintelesGuia(p, c.asig.piezas, c.asig.filaNivel, c.corr, p.hormigon || 'H30').filter(x => x.dir === dir) };
  } catch { return null; }
}

/** una flecha horizontal con punta, de x1 a x2 a la altura y */
export function flechaH(svg: SVGSVGElement, x1: number, x2: number, y: number, cls: string) {
  svg.append(el('line', { x1, x2, y1: y, y2: y, class: cls, 'stroke-width': 2 }));
  const s = Math.sign(x2 - x1) || 1;
  svg.append(el('polygon', { points: `${x2},${y} ${x2 - 7 * s},${y - 4} ${x2 - 7 * s},${y + 4}`, class: cls.replace('-l', '') }));
}

/** corte en los dinteles de PB: el alzado del tabique con la abertura y el dintel, el resbalamiento y el uso */
export function graficoDinteles(dir: 'A' | 'B', tam: Tam = {}): HTMLElement | null {
  const d = dintelesDelMetodo(dir);
  if (!d || !d.lista.length) return null;
  const fig = figura(`Corte en los dinteles de PB, viento ${dir} (${d.tipo === 'cirsoc' ? 'CIRSOC 201-25' : 'guía, sección 5'})`);
  const ley = document.createElement('div');
  ley.className = 'leyenda';
  ley.append(muestra('corte', 'dintel y resbalamiento T'), muestra('tinta', 'límite', true));
  fig.append(ley);
  const caja = document.createElement('div');
  caja.style.cssText = 'display:flex;flex-wrap:wrap;gap:12px';
  const W = Math.max(260, Math.min(340, ((tam.ancho ?? 680) - 12) / 2)), H = 284;
  for (const x of d.lista) {
    const m = x.m, ab = x.ab;
    const hPiso = d.tipo === 'guia' ? (x as DintelGuia).cd.hPiso : (x as DintelCirsoc).hPiso;
    const hd = d.tipo === 'guia' ? (x as DintelGuia).cd.hDintel : (x as DintelCirsoc).hd;
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, class: 'grafico', role: 'img', 'aria-label': `Dintel de ${m.id}`, width: W, height: H });
    svg.style.cssText = `width:${W}px;max-width:100%;height:auto`;
    const titulo = `${m.id}${m.aberturas!.length > 1 ? ` · abertura ${x.k + 1}` : ''}`;
    svg.append(el('text', { x: 8, y: 16, class: 'd-valor' }, titulo));
    svg.append(el('text', { x: W - 8, y: 16, class: 'd-eje', 'text-anchor': 'end' }, `${fmt(m.largo, 2)} × ${fmt(m.espesor, 2)} m · PB`));
    // alzado: el tabique de largo m.largo y alto hPiso, con las losas
    const k = Math.min((W - 60) / m.largo, 120 / Math.max(hPiso, 0.1)), x0 = W / 2, y0 = 160;
    const X = (u: number) => x0 + u * k, Y = (z: number) => y0 - z * k;
    svg.append(el('rect', { x: X(-m.largo / 2) - 10, y: Y(hPiso) - 5, width: m.largo * k + 20, height: 5, class: 'd-contorno' }));
    svg.append(el('rect', { x: X(-m.largo / 2) - 10, y: Y(0), width: m.largo * k + 20, height: 5, class: 'd-contorno' }));
    svg.append(el('rect', { x: X(-m.largo / 2), y: Y(hPiso), width: m.largo * k, height: hPiso * k, class: 'd-muro' }));
    const a0 = ab.s - ab.ancho / 2, a1 = ab.s + ab.ancho / 2, zA = ab.desde + ab.alto;
    svg.append(el('rect', { x: X(a0), y: Y(zA), width: ab.ancho * k, height: ab.alto * k, fill: 'var(--lienzo)', stroke: 'var(--ink2)', 'stroke-width': 1 }));
    if (hd > 0) {
      svg.append(el('rect', { x: X(a0), y: Y(hPiso), width: ab.ancho * k, height: hd * k, class: 'd-c-corte', opacity: 0.45 }));
      // el par del resbalamiento: arriba hacia un lado, abajo hacia el otro
      const yA = Y(hPiso) + Math.min(6, (hd * k) / 4), yB = Y(zA) - Math.min(6, (hd * k) / 4);
      flechaH(svg, X(a0) + 4, X(a1) - 4, yA, 'd-c-corte-l');
      flechaH(svg, X(a1) - 4, X(a0) + 4, yB, 'd-c-corte-l');
      // cota del alto del dintel
      const xc = X(a1) + 8;
      svg.append(el('line', { x1: xc, x2: xc, y1: Y(hPiso), y2: Y(zA), class: 'd-cero' }));
      svg.append(el('text', { x: xc + 4, y: (Y(hPiso) + Y(zA)) / 2 + 4, class: 'd-eje' }, `hd ${fmt(hd, 2)}`));
    }
    svg.append(el('text', { x: (X(a0) + X(a1)) / 2, y: Y(0) + 18, class: 'd-eje', 'text-anchor': 'middle' }, `luz ${fmt(ab.ancho, 2)}`));
    // números y barra de uso
    let uso: number, lim: string, l1: string, l2: string, l3: string, ok: boolean;
    if (d.tipo === 'guia') {
      const cd = (x as DintelGuia).cd;
      uso = cd.tau / cd.tauAdm; ok = cd.verifica; lim = `τ adm ${fmt(cd.tauAdm, 1)}`;
      l1 = `t = ${fmt(cd.t, 2)} t/m (resbalamiento)`;
      l2 = `T = t · h = ${fmt(cd.t, 2)} · ${fmt(cd.hPiso, 2)} = ${fmt(cd.T, 2)} t`;
      l3 = `τ = T / (hd · b) = ${fmt(cd.tau, 1)} kg/cm²`;
    } else {
      const xc = x as DintelCirsoc, cd = xc.cd;
      uso = cd.phiVnMax > 0 ? cd.Vu / cd.phiVnMax : Infinity; ok = cd.verifica; lim = `φVn máx ${fmt(cd.phiVnMax, 1)} t`;
      l1 = `Vu = t · h = ${fmt(xc.t, 2)} · ${fmt(xc.hPiso, 2)} = ${fmt(cd.Vu, 2)} t`;
      l2 = `φVc = ${fmt(cd.phiVc, 1)} t (hormigón)`;
      l3 = `estribos ${fmt(cd.Avs, 2)} cm²/m${cd.AvsNec > cd.AvsMin ? ' (por corte)' : ' (mínimos)'}`;
    }
    svg.append(el('text', { x: 8, y: 194, class: 'd-eje' }, l1));
    svg.append(el('text', { x: 8, y: 208, class: 'd-eje' }, l2));
    svg.append(el('text', { x: 8, y: 222, class: 'd-eje' }, l3));
    const bx = 8, bw = W - 16, by = 246, f = Math.min(isFinite(uso) ? uso : 1.5, 1.5) / 1.5;
    svg.append(el('rect', { x: bx, y: by, width: bw, height: 10, rx: 3, fill: 'var(--grilla)' }));
    svg.append(el('rect', { x: bx, y: by, width: Math.max(2, bw * f), height: 10, rx: 3, fill: ok ? 'var(--ok)' : 'var(--mal)' }));
    const xl = bx + bw / 1.5;
    svg.append(el('line', { x1: xl, x2: xl, y1: by - 4, y2: by + 14, class: 'd-ref fuerte' }));
    svg.append(el('text', { x: Math.min(xl, W - 8), y: by - 7, class: 'd-eje', 'text-anchor': xl > W - 60 ? 'end' : 'middle' }, lim));
    svg.append(el('text', { x: bx, y: by + 26, class: 'd-valor', fill: ok ? 'var(--ok)' : 'var(--mal)' }, `uso ${isFinite(uso) ? fmt(uso, 2) : '—'} · ${ok ? 'verifica' : 'no verifica'}`));
    const ficha = document.createElement('div');
    ficha.style.cssText = `width:${W}px;max-width:100%`;
    ficha.append(svg);
    caja.append(ficha);
  }
  fig.append(caja);
  fig.append(nota(d.tipo === 'guia'
    ? 'El dintel une los dos tramos del tabique. Por la junta resbala el flujo t = Qj·S/J (S: momento estático del tramo hasta la abertura); en la altura del piso suma T = t·h, que el dintel toma como corte en su sección hd × b. Barra: τ contra τ adm (lleno, hasta 1,5 veces).'
    : 'El dintel une los dos tramos del tabique. El resbalamiento de la guía, t = Qj·S/J, con el corte de la pieza en el peor caso de carga, por la altura del piso da Vu; el dintel lo toma con el hormigón (φVc) y estribos, hasta φ(Vc + 0,66 √f′c b d). Barra: Vu contra ese máximo.'));
  return fig;
}

// ---------------------------------------------------------------------------------------------------- Bredt
/** torsor de cada núcleo cerrado en los casos 1 a 4 del viento «dir», como lo usa la verificación (CIRSOC y FEM) */
export function torsoresDelMetodo(dir: 'A' | 'B'): { n: NucleoCerrado; T: number[] }[] {
  const c = estado.calculo, p = estado.proyecto;
  if (!c.cirsoc) return [];
  const rg = c.cirsoc.corr[dir === 'A' ? 'rotoA' : 'rotoB'];
  if (!rg?.nucleos?.length) return [];
  const w = c.cirsoc.viento, ex = c.cirsoc.exo, fV = (d: 'A' | 'B') => ex?.[d].fV ?? 1, otro = dir === 'A' ? 'B' : 'A';
  const tor = c.fem ? (n: string) => torsorFem(c.fem!, dir, n)?.map(T => T * fV(dir)) ?? null : undefined;
  return torsoresNucleos(rg, anchoPB(p, dir), w[dir].QPB * fV(dir), 0.15 * w[otro].B * w[otro].QPB * fV(otro), tor);
}

/** flujo de corte de Bredt en cada núcleo cerrado: q = T / (2·Am) alrededor de la línea media */
export function graficoBredt(dir: 'A' | 'B', tam: Tam = {}): HTMLElement | null {
  const ts = torsoresDelMetodo(dir);
  if (!ts.length) return null;
  const p = estado.proyecto;
  const fig = figura(`Torsión de los núcleos cerrados (Bredt), viento ${dir}: flujo de corte q = T / (2·Am)`);
  const ley = document.createElement('div');
  ley.className = 'leyenda';
  ley.append(muestra('corte', 'flujo de corte q'), muestra('tinta', 'línea media (encierra Am)', true));
  fig.append(ley);
  const caja = document.createElement('div');
  caja.style.cssText = 'display:flex;flex-wrap:wrap;gap:12px';
  const W = Math.max(320, Math.min(420, ((tam.ancho ?? 700) - 12) / Math.min(2, ts.length))), H = 350;
  for (const { n, T } of ts) {
    const iMax = T.reduce((b, v, i) => (Math.abs(v) > Math.abs(T[b]) ? i : b), 0), Tm = Math.abs(T[iMax] ?? 0);
    const q = n.Am > 0 ? Tm / (2 * n.Am) : 0;
    const ms = n.muros.map(id => p.muros.find(m => m.id === id)).filter((m): m is NonNullable<typeof m> => !!m);
    const rs = ms.flatMap(m => rectangulos(m).map(r => ({ ...r, m })));
    const xs = rs.flatMap(r => [r.x - r.ax / 2, r.x + r.ax / 2]), ys = rs.flatMap(r => [r.y - r.ay / 2, r.y + r.ay / 2]);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    const tamN = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) || 1;
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, class: 'grafico', role: 'img', 'aria-label': `Flujo de corte en ${n.nombre}`, width: W, height: H });
    svg.style.cssText = `width:${W}px;max-width:100%;height:auto`;
    svg.append(el('text', { x: 8, y: 16, class: 'd-valor' }, n.nombre));
    svg.append(el('text', { x: W - 8, y: 16, class: 'd-eje', 'text-anchor': 'end' }, `Jt ${fmt(n.Jt, 1)} m⁴ · Am ${fmt(n.Am, 2)} m²`));
    const lado = Math.min(W - 150, 170), k = lado / tamN, ox = W / 2, oy = 34 + lado / 2;
    const P = (x: number, y: number): [number, number] => [ox + (x - cx) * k, oy - (y - cy) * k];
    // paredes: oscuras las que trabajan con este viento
    const trabaja = (r: { ax: number; ay: number }) => (dir === 'A' ? r.ay > r.ax : r.ax > r.ay);
    for (const r of rs) {
      const [a, b] = P(r.x - r.ax / 2, r.y + r.ay / 2);
      svg.append(el('rect', { x: a, y: b, width: r.ax * k, height: r.ay * k, class: tipoDe(r.m) === 'tubo-circ' ? 'd-muro' : trabaja(r) ? 'd-muro-alma' : 'd-muro' }));
    }
    // línea media y flujo
    if (n.tipo === 'tubo-circ') {
      const rm = Math.sqrt(n.Am / Math.PI), [ccx, ccy] = P(cx, cy);
      svg.append(el('circle', { cx: ccx, cy: ccy, r: rm * k, fill: 'none', class: 'd-ref' }));
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * 2 * Math.PI, x1 = ccx + rm * k * Math.cos(a), y1 = ccy - rm * k * Math.sin(a), tx = -Math.sin(a), ty = -Math.cos(a);
        svg.append(el('polygon', { points: `${x1 + tx * 7},${y1 + ty * 7} ${x1 - ty * 4},${y1 + tx * 4} ${x1 + ty * 4},${y1 - tx * 4}`, class: 'd-c-corte' }));
      }
    } else {
      // caja de la línea media: el rectángulo de área Am centrado en el núcleo, con la proporción de sus paredes
      const px = n.paredes.find(w => w.dir === 'X')?.largo ?? Math.sqrt(n.Am), py = n.paredes.find(w => w.dir === 'Y')?.largo ?? Math.sqrt(n.Am);
      const [a, b] = P(cx - px / 2, cy + py / 2), [c2, d2] = P(cx + px / 2, cy - py / 2);
      svg.append(el('rect', { x: a, y: b, width: c2 - a, height: d2 - b, fill: 'none', class: 'd-ref' }));
      // el flujo da la vuelta (antihorario): una flecha por lado
      flechaH(svg, a + (c2 - a) * 0.65, a + (c2 - a) * 0.35, b, 'd-c-corte-l');
      flechaH(svg, a + (c2 - a) * 0.35, a + (c2 - a) * 0.65, d2, 'd-c-corte-l');
      const flechaV = (xv: number, y1: number, y2: number) => {
        svg.append(el('line', { x1: xv, x2: xv, y1, y2, class: 'd-c-corte-l', 'stroke-width': 2 }));
        const s2 = Math.sign(y2 - y1) || 1;
        svg.append(el('polygon', { points: `${xv},${y2} ${xv - 4},${y2 - 7 * s2} ${xv + 4},${y2 - 7 * s2}`, class: 'd-c-corte' }));
      };
      flechaV(a, b + (d2 - b) * 0.35, b + (d2 - b) * 0.65);
      flechaV(c2, b + (d2 - b) * 0.65, b + (d2 - b) * 0.35);
      // corte que suma cada pared que trabaja con este viento
      for (const w of n.paredes.filter(w => w.dir === (dir === 'A' ? 'Y' : 'X'))) {
        const V = q * w.largo;
        const r = rs.find(r2 => r2.m.id === w.id);
        if (!r) continue;
        const [vx, vy] = P(r.x, r.y);
        svg.append(el('text', { x: vx + (vx < ox ? -8 : 8), y: vy + 4, class: 'd-valor', 'text-anchor': vx < ox ? 'end' : 'start' }, `+${fmt(V, 1)} t`));
      }
    }
    svg.append(el('text', { x: ox, y: 34 + lado + 22, class: 'd-valor', 'text-anchor': 'middle' }, `q = T / (2·Am) = ${fmt(q, 2)} t/m`));
    svg.append(el('text', { x: ox, y: 34 + lado + 37, class: 'd-eje', 'text-anchor': 'middle' }, `= ${fmt(Tm, 1)} / (2 · ${fmt(n.Am, 2)}) · caso ${iMax + 1}`));
    // el torsor en los cuatro casos
    const by = 34 + lado + 66, bx = 16, bw = W - 32, tmax = Math.max(...T.map(Math.abs), 1e-9);
    svg.append(el('text', { x: bx, y: by - 8, class: 'd-eje' }, 'torsor T en cada caso de carga (tm)'));
    T.forEach((v, i) => {
      const y = by + i * 16, w = (Math.abs(v) / tmax) * (bw - 120);
      svg.append(el('text', { x: bx, y: y + 9, class: 'd-eje' }, `caso ${i + 1}`));
      svg.append(el('rect', { x: bx + 52, y, width: Math.max(1, w), height: 10, rx: 2, class: 'd-c-corte', opacity: i === iMax ? 1 : 0.45 }));
      svg.append(el('text', { x: bx + 58 + w, y: y + 9, class: i === iMax ? 'd-valor' : 'd-eje' }, fmt(Math.abs(v), 1)));
    });
    const ficha = document.createElement('div');
    ficha.style.cssText = `width:${W}px;max-width:100%`;
    ficha.append(svg);
    caja.append(ficha);
  }
  fig.append(caja);
  fig.append(nota('Un núcleo cerrado resiste el giro de la planta con el flujo de corte que da vuelta por sus paredes (Saint-Venant, pared delgada). Con el torsor T que le toca, el flujo es q = T / (2·Am), igual en todas las paredes; cada pared que trabaja con este viento suma q por su largo a su corte (lo que verifica el CIRSOC 201). La Planilla y la Guía no lo cuentan, del lado seguro para los tabiques alejados del centro.'));
  return fig;
}
