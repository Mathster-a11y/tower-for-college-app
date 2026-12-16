/**
 * Más gráficos de resultados que eran solo tablas (pedido del 12/12):
 *  - Rigidez: la planta con cada pieza teñida por su rigidez relativa (J / ΣJ) y, si hay, el ala efectiva excedida.
 *  - Viento, CIRSOC 102-25: los cuatro casos de carga en planta y las combinaciones del 101-25 en barras.
 *  - Rototrasl. (FEM): el reparto del modelo contra el de la planilla, pieza por pieza.
 *  - Rigidez (FEM): el contraste con OpenSees y Pynite.
 *  - Diseño → Muros, «¿Qué pasa si…?»: antes y después en barras.
 *  - Resumen (Combinado): los cuatro métodos en barras, capa por capa.
 *  - Resumen: el margen de capacidad (cuántos controles fallan al crecer el viento), a pedido.
 * Solo dibujan: los números salen del cálculo.
 */
import { estado, fmt } from './estado';
import { muestra, type Tam } from './diagramas';
import { el, figura, nota } from './graficosCalculo';
import { cuadroRigidez } from '../engine/rigidezRelativa';
import { vuelosDeAla } from '../engine/alaEfectiva';
import { plantaDeNivel, puntosSilueta } from '../engine/silueta';
import { rectangulos, type Proyecto } from '../engine/modelo';
import { combinaciones, SERVICIO } from '../engine/cargas/cirsoc101';
import { margenCapacidad, type Capacidad } from '../engine/capacidad';
import type { Asignacion } from '../engine/mapping';
import type { Viento102 } from '../engine/cargas/cirsoc102';
import type { Medida } from '../engine/quePasaSi';
import type { FilaComparacion, MetodoComparado } from '../engine/metodos/combinado';

const svgDe = (W: number, H: number, etiqueta: string) => {
  const s = el('svg', { viewBox: `0 0 ${W} ${H}`, class: 'grafico', role: 'img', 'aria-label': etiqueta });
  s.style.cssText = `width:100%;max-width:${W}px;height:auto`;
  return s;
};
const leyenda = (...xs: HTMLElement[]) => { const d = document.createElement('div'); d.className = 'leyenda'; d.append(...xs); return d; };
/** muestra de leyenda con un color cualquiera (las de diagramas.ts van por significado) */
const muestraColor = (color: string, texto: string) => { const sp = document.createElement('span'); const i = document.createElement('i'); i.style.setProperty('--c', color); sp.append(i, texto); return sp; };

// ---------------------------------------------------------------------------------------------------- planta
/** índice del nivel de PB (la cota no negativa más baja; los niveles van de arriba hacia abajo) */
const nivelPB = (p: Proyecto) => Math.max(0, p.niveles.reduce((k, n, i) => (n.cota >= -1e-9 && (k < 0 || n.cota < p.niveles[k].cota) ? i : k), -1));
/** dibuja una planta (silueta y muros) en un rectángulo de la hoja; devuelve la transformación */
function planta(svg: SVGSVGElement, p: Proyecto, x0: number, y0: number, w: number, h: number, iNivel = 0) {
  const pts = puntosSilueta(plantaDeNivel(p, iNivel).silueta);
  const rs = p.muros.flatMap(m => rectangulos(m));
  const xs = [...pts.map(q => q.x), ...rs.flatMap(r => [r.x - r.ax / 2, r.x + r.ax / 2])], ys = [...pts.map(q => q.y), ...rs.flatMap(r => [r.y - r.ay / 2, r.y + r.ay / 2])];
  const xa = Math.min(...xs), xb = Math.max(...xs), ya = Math.min(...ys), yb = Math.max(...ys);
  const k = Math.min(w / (xb - xa || 1), h / (yb - ya || 1));
  const ox = x0 + (w - (xb - xa) * k) / 2, oy = y0 + (h - (yb - ya) * k) / 2;
  const X = (x: number) => ox + (x - xa) * k, Y = (y: number) => oy + (yb - y) * k;
  svg.append(el('polygon', { points: pts.map(q => `${X(q.x).toFixed(1)},${Y(q.y).toFixed(1)}`).join(' '), class: 'd-contorno' }));
  return { X, Y, k, caja: { xa, xb, ya, yb } };
}

/** Rigidez: cada pieza teñida por su parte de ΣJ, con el porcentaje escrito */
export function graficoRigidezPlanta(p: Proyecto, asig: Asignacion, dir: 'A' | 'B', Jde: ((pz: Asignacion['piezas'][number]) => number) | undefined, tam: Tam = {}): HTMLElement | null {
  const q = cuadroRigidez(p, asig, dir, Jde);
  if (!q.filas.length) return null;
  const fig = figura(`Rigidez relativa en planta, viento ${dir}: cada pieza con su parte de ΣJ`);
  fig.append(leyenda(muestra('deformada', 'más oscuro = más rígida'), muestraColor('var(--ink2)', 'muros que no toman este viento')));
  const W = Math.max(360, Math.min(760, tam.ancho ?? 640)), H = Math.round(W * 0.62);
  const svg = svgDe(W, H, `Rigidez relativa en planta, viento ${dir}`);
  const { X, Y } = planta(svg, p, 20, 16, W - 40, H - 40, nivelPB(p));
  const porId = new Map(p.muros.map(m => [m.id, m]));
  const relMax = Math.max(...q.filas.map(f => f.rel), 1e-9);
  const enCuadro = new Set<string>();
  for (const f of q.filas) {
    const pz = asig.piezas.find(x => x.nombre === f.nombre && x.dir === dir);
    if (!pz) continue;
    const rs = pz.muros.map(id => porId.get(id)).filter((m): m is NonNullable<typeof m> => !!m).flatMap(m => { enCuadro.add(m.id); return rectangulos(m); });
    for (const r of rs) svg.append(el('rect', { x: X(r.x - r.ax / 2), y: Y(r.y + r.ay / 2), width: Math.max(1.5, r.ax * (X(1) - X(0))), height: Math.max(1.5, r.ay * (X(1) - X(0))), fill: 'var(--deformada)', opacity: (0.25 + 0.75 * f.rel / relMax).toFixed(2) }));
    const cx = rs.reduce((s, r) => s + r.x * r.ax * r.ay, 0) / (rs.reduce((s, r) => s + r.ax * r.ay, 0) || 1), cy = rs.reduce((s, r) => s + r.y * r.ax * r.ay, 0) / (rs.reduce((s, r) => s + r.ax * r.ay, 0) || 1);
    svg.append(el('text', { x: X(cx), y: Y(cy) - 3, class: 'd-valor', 'text-anchor': 'middle' }, `${fmt(f.rel * 100, 1)} %`));
    svg.append(el('text', { x: X(cx), y: Y(cy) + 11, class: 'd-eje', 'text-anchor': 'middle' }, f.nombre));
  }
  for (const m of p.muros) if (!enCuadro.has(m.id)) for (const r of rectangulos(m)) svg.append(el('rect', { x: X(r.x - r.ax / 2), y: Y(r.y + r.ay / 2), width: Math.max(1, r.ax * (X(1) - X(0))), height: Math.max(1, r.ay * (X(1) - X(0))), class: 'd-muro' }));
  fig.append(svg);
  fig.append(nota(`Cada pieza toma del viento ${dir} una parte proporcional a su J (traslación): el porcentaje es J / ΣJ de las piezas del cuadro (ΣJ = ${fmt(q.SJ, 2)} m⁴). Las piezas chicas (J < 1 m⁴) y los muros perpendiculares van en gris.`));
  return fig;
}

/** Rigidez: el ala que pasa del ancho efectivo (0,25 H desde la cara del alma) */
export function graficoAlaEfectiva(p: Proyecto, asig: Asignacion, dir: 'A' | 'B', tam: Tam = {}): HTMLElement | null {
  const { excedidos } = vuelosDeAla(p, asig);
  const xs = excedidos.filter(x => x.dir === dir);
  if (!xs.length) return null;
  const fig = figura(`Ala efectiva, viento ${dir}: vuelos que pasan 0,25 H`);
  fig.append(leyenda(muestra('deformada', 'ala que cuenta'), muestraColor('var(--elegido)', 'vuelo de más')));
  const porId = new Map(p.muros.map(m => [m.id, m]));
  const caja = document.createElement('div'); caja.style.cssText = 'display:flex;flex-wrap:wrap;gap:12px';
  const W = Math.max(260, Math.min(340, ((tam.ancho ?? 680) - 12) / 2)), H = 230;
  for (const v of xs) {
    const pz = asig.piezas.find(x => x.nombre === v.pieza && x.dir === dir);
    if (!pz) continue;
    const ms = pz.muros.map(id => porId.get(id)).filter((m): m is NonNullable<typeof m> => !!m);
    const papel = (id: string) => asig.papeles[id]?.[dir] ?? '';
    const rs = ms.flatMap(m => rectangulos(m).map(r => ({ ...r, id: m.id })));
    const xa = Math.min(...rs.map(r => r.x - r.ax / 2)), xb = Math.max(...rs.map(r => r.x + r.ax / 2)), ya = Math.min(...rs.map(r => r.y - r.ay / 2)), yb = Math.max(...rs.map(r => r.y + r.ay / 2));
    const k = Math.min((W - 40) / (xb - xa || 1), (H - 90) / (yb - ya || 1)), ox = (W - (xb - xa) * k) / 2, oy = 30;
    const X = (x: number) => ox + (x - xa) * k, Y = (y: number) => oy + (yb - y) * k;
    const svg = svgDe(W, H, `Ala efectiva de ${v.pieza}`);
    svg.append(el('text', { x: 8, y: 16, class: 'd-valor' }, `${v.pieza} · ${v.muro}`));
    // caras de las almas a lo largo del ala, y el ancho que cuenta a cada lado
    const almas = rs.filter(r => /^alma/.test(papel(r.id)));
    const s = (r: { x: number; y: number; ax: number; ay: number }) => (dir === 'A' ? [r.x - r.ax / 2, r.x + r.ax / 2] : [r.y - r.ay / 2, r.y + r.ay / 2]);
    const c0 = Math.min(...almas.map(r => s(r)[0])), c1 = Math.max(...almas.map(r => s(r)[1]));
    for (const r of rs) {
      const esAla = r.id === v.muro;
      svg.append(el('rect', { x: X(r.x - r.ax / 2), y: Y(r.y + r.ay / 2), width: Math.max(1.5, r.ax * k), height: Math.max(1.5, r.ay * k), class: /^alma/.test(papel(r.id)) ? 'd-muro-alma' : 'd-muro' }));
      if (!esAla) continue;
      const [a0, a1] = s(r), e0 = Math.max(a0, c0 - v.limite), e1 = Math.min(a1, c1 + v.limite);
      const tramo = (u0: number, u1: number, fill: string, op: number) => {
        if (u1 - u0 < 1e-6) return;
        const R = dir === 'A' ? { x0: u0, x1: u1, y0: r.y - r.ay / 2, y1: r.y + r.ay / 2 } : { x0: r.x - r.ax / 2, x1: r.x + r.ax / 2, y0: u0, y1: u1 };
        svg.append(el('rect', { x: X(R.x0), y: Y(R.y1), width: Math.max(1.5, (R.x1 - R.x0) * k), height: Math.max(1.5, (R.y1 - R.y0) * k), fill, opacity: op }));
      };
      tramo(e0, e1, 'var(--deformada)', 0.85);
      tramo(a0, e0, 'var(--elegido)', 0.9);
      tramo(e1, a1, 'var(--elegido)', 0.9);
    }
    svg.append(el('text', { x: 8, y: H - 26, class: 'd-eje' }, `vuelo ${fmt(v.vuelo, 2)} m > 0,25 H = 0,25 · ${fmt(v.H, 1)} = ${fmt(v.limite, 2)} m`));
    svg.append(el('text', { x: 8, y: H - 10, class: 'd-valor' }, `sobran ${fmt(v.vuelo - v.limite, 2)} m de ala`));
    const ficha = document.createElement('div'); ficha.style.cssText = `width:${W}px;max-width:100%`; ficha.append(svg); caja.append(ficha);
  }
  fig.append(caja);
  fig.append(nota('El ala colabora con el alma solo hasta un ancho efectivo: 0,25 de la altura del muro desde la cara del alma (ACI 318-19, 18.10.5.2, que adopta el INPRES-CIRSOC 103-II; el CIRSOC 201-25 no da un ancho de ala para tabiques). Lo que vuela más allá no debería contarse en el J de la pieza.'));
  return fig;
}

// ---------------------------------------------------------------------------------------------------- viento
/** los cuatro casos de carga del 102-25 (Fig. 2.4-8) en planta, en PB */
export function graficoCasosCarga(p: Proyecto, w: Viento102, dir: 'A' | 'B', tam: Tam = {}): HTMLElement {
  const fig = figura(`Casos de carga del CIRSOC 102-25 (Fig. 2.4-8) en PB, viento ${dir}`);
  fig.append(leyenda(muestra('carga', 'viento (fracción del corte en PB)'), muestra('corte', 'momento torsor')));
  const W = Math.max(360, Math.min(820, tam.ancho ?? 720)), col = W / 4, H = Math.round(col * 1.25) + 70;
  const svg = svgDe(W, H, 'Casos de carga en planta');
  const otro = dir === 'A' ? 'B' : 'A';
  w.casos.forEach((cs, i) => {
    const x0 = i * col;
    if (i) svg.append(el('line', { x1: x0, x2: x0, y1: 4, y2: H - 4, class: 'd-grilla' }));
    svg.append(el('text', { x: x0 + col / 2, y: 15, class: 'd-valor', 'text-anchor': 'middle' }, `Caso ${cs.caso}`));
    const { X, Y, caja } = planta(svg, p, x0 + 26, 30, col - 52, col * 1.0, nivelPB(p));
    const flechas = (d: 'A' | 'B', f: number, exc: number) => {
      if (!(f > 0)) return;
      const n = 4, largo = 22 * f;
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n;
        if (d === 'A') {        // el viento A sube por la planta (+y)
          const x = X(caja.xa + t * (caja.xb - caja.xa)), y = Y(caja.ya) + 4;
          svg.append(el('line', { x1: x, x2: x, y1: y + largo, y2: y, class: 'd-c-carga-l', 'stroke-width': 2 }));
          svg.append(el('polygon', { points: `${x},${y} ${x - 3.5},${y + 6} ${x + 3.5},${y + 6}`, class: 'd-c-carga' }));
        } else {                // el viento B entra por la izquierda (+x)
          const y = Y(caja.ya + t * (caja.yb - caja.ya)), x = X(caja.xa) - 4;
          svg.append(el('line', { x1: x - largo, x2: x, y1: y, y2: y, class: 'd-c-carga-l', 'stroke-width': 2 }));
          svg.append(el('polygon', { points: `${x},${y} ${x - 6},${y - 3.5} ${x - 6},${y + 3.5}`, class: 'd-c-carga' }));
        }
      }
      // la resultante corrida e = 0,15 B (casos 2 y 4)
      if (exc) {
        const cx = (caja.xa + caja.xb) / 2, cy = (caja.ya + caja.yb) / 2;
        if (d === 'A') { const x = X(cx + exc); svg.append(el('line', { x1: x, x2: x, y1: Y(caja.ya), y2: Y(caja.yb), class: 'd-ref' })); }
        else { const y = Y(cy + exc); svg.append(el('line', { x1: X(caja.xa), x2: X(caja.xb), y1: y, y2: y, class: 'd-ref' })); }
      }
    };
    const fr = cs.caso === 1 || cs.caso === 2 ? [[dir, cs.caso === 1 ? 1 : 0.75]] : [[dir, cs.caso === 3 ? 0.75 : 0.563], [otro, cs.caso === 3 ? 0.75 : 0.563]];
    for (const [d, f] of fr as ['A' | 'B', number][]) flechas(d, f, cs.caso === 2 || cs.caso === 4 ? 0.15 * w[d].B : 0);
    // torsor
    const Mt = cs.caso === 2 ? (dir === 'A' ? cs.MtA : cs.MtB) : cs.Mt;
    if (Mt > 0) {
      const cx = X((caja.xa + caja.xb) / 2), cy = Y((caja.ya + caja.yb) / 2), r = 12;
      svg.append(el('path', { d: `M ${cx + r} ${cy} A ${r} ${r} 0 1 1 ${cx} ${cy - r}`, fill: 'none', class: 'd-c-corte-l', 'stroke-width': 2 }));
      svg.append(el('polygon', { points: `${cx},${cy - r - 4} ${cx + 6},${cy - r} ${cx},${cy - r + 4}`, class: 'd-c-corte' }));
    }
    // números
    const yT = 30 + col * 1.0 + 18;
    const Q = (d: 'A' | 'B') => (d === 'A' ? cs.QA : cs.QB);
    const l1 = cs.caso <= 2 ? `${fmt(cs.caso === 1 ? 100 : 75, 0)} % · Q${dir} = ${fmt(Q(dir), 1)} t` : `${cs.caso === 3 ? '75' : '56,3'} % de A y de B`;
    svg.append(el('text', { x: x0 + col / 2, y: yT, class: 'd-eje', 'text-anchor': 'middle' }, l1));
    if (cs.caso >= 3) svg.append(el('text', { x: x0 + col / 2, y: yT + 14, class: 'd-eje', 'text-anchor': 'middle' }, `QA ${fmt(cs.QA, 1)} · QB ${fmt(cs.QB, 1)} t`));
    if (Mt > 0) svg.append(el('text', { x: x0 + col / 2, y: yT + (cs.caso >= 3 ? 28 : 14), class: 'd-valor', 'text-anchor': 'middle' }, `Mt = ${fmt(Mt, 0)} tm`));
  });
  fig.append(svg);
  fig.append(nota('Caso 1: el viento entero en una dirección. Caso 2: el 75 %, con la resultante corrida e = ±0,15 B (la línea de trazos): aparece un momento torsor. Caso 3: el 75 % en las dos direcciones a la vez. Caso 4: el 56,3 % en las dos, con los dos torsores. La rototraslación reparte el torsor entre los tabiques.'));
  return fig;
}

/** las combinaciones del 101-25 en barras apiladas: cuánto pesa D, L y W en cada una */
export function graficoCombinaciones(tam: Tam = {}): HTMLElement {
  const fig = figura('Combinaciones del CIRSOC 101-25: el factor de cada carga');
  fig.append(leyenda(muestraColor('var(--ink2)', 'D (permanente)'), muestraColor('var(--elegido)', 'L (sobrecarga)'), muestra('carga', 'W (viento)')));
  const cs = [...combinaciones(), SERVICIO];
  const W = Math.max(360, Math.min(760, tam.ancho ?? 640)), fila = 24, mi = 170, H = cs.length * fila + 34;
  const svg = svgDe(W, H, 'Combinaciones del 101-25');
  const max = Math.max(...cs.map(c => c.D + c.L + Math.abs(c.W))), k = (W - mi - 40) / max;
  cs.forEach((c, i) => {
    const y = 10 + i * fila;
    svg.append(el('text', { x: mi - 8, y: y + 13, class: c === SERVICIO ? 'd-eje' : 'd-valor', 'text-anchor': 'end' }, c.nombre));
    let x = mi;
    for (const [v, col, t] of [[c.D, 'var(--ink2)', 'D'], [c.L, 'var(--elegido)', 'L'], [Math.abs(c.W), 'var(--carga)', 'W']] as [number, string, string][]) {
      if (!(v > 0)) continue;
      svg.append(el('rect', { x, y, width: v * k, height: 17, fill: col, opacity: c === SERVICIO ? 0.5 : 0.9 }));
      if (v * k > 26) svg.append(el('text', { x: x + (v * k) / 2, y: y + 13, 'text-anchor': 'middle', fill: 'var(--lienzo)', 'font-size': 11, 'font-family': 'var(--mono)' }, `${fmt(v, 2)} ${t}`));
      x += v * k + 1;
    }
  });
  svg.append(el('line', { x1: mi + k, x2: mi + k, y1: 4, y2: H - 22, class: 'd-ref' }));
  svg.append(el('text', { x: mi + k, y: H - 8, class: 'd-eje', 'text-anchor': 'middle' }, '1,0'));
  fig.append(svg);
  fig.append(nota('Cada barra suma los factores de la combinación (la línea marca 1,0). El viento del 102-25 ya es de resistencia: entra con 1,0 en las de rotura y con el viento de servicio en la de deriva (la última, más clara).'));
  return fig;
}

// ---------------------------------------------------------------------------------------------------- FEM
/** barras pareadas con el nombre arriba (entran en el panel angosto): gris la referencia, violeta la otra */
function pares(etiqueta: string, filas: { nombre: string; a: number | null; b: number; texto: string; sinA?: string }[]): SVGSVGElement {
  const W = 320, bar = 9, fila = 16 + 2 * (bar + 2) + 8, H = filas.length * fila + 4;
  const svg = svgDe(W, H, etiqueta);
  const max = Math.max(...filas.flatMap(f => [Math.abs(f.a ?? 0), Math.abs(f.b)]), 1e-9), k = (W - 110) / max;
  filas.forEach((f, i) => {
    const y = 4 + i * fila;
    svg.append(el('text', { x: 0, y: y + 11, class: 'd-valor' }, f.nombre));
    if (f.a === null) svg.append(el('text', { x: 0, y: y + 16 + bar - 1, class: 'd-eje', 'font-size': 10 }, f.sinA ?? '—'));
    else svg.append(el('rect', { x: 0, y: y + 16, width: Math.max(1, Math.abs(f.a) * k), height: bar, rx: 2, fill: 'var(--ink2)', opacity: 0.6 }));
    svg.append(el('rect', { x: 0, y: y + 16 + bar + 2, width: Math.max(1, Math.abs(f.b) * k), height: bar, rx: 2, fill: 'var(--corte)' }));
    svg.append(el('text', { x: Math.max(f.a === null ? 90 : Math.abs(f.a) * k, Math.abs(f.b) * k) + 5, y: y + 16 + bar + 1, class: 'd-eje' }, f.texto));
  });
  return svg;
}

/** Rototrasl. (FEM): la parte de cada pieza con el modelo y con la planilla, en barras pareadas */
export function graficoRepartoFem(filas: { nombre: string; fem: number; planilla: number }[]): HTMLElement | null {
  const xs = filas.filter(f => Math.abs(f.fem) >= 0.05 || Math.abs(f.planilla) >= 0.05), resto = filas.length - xs.length;
  if (!xs.length) return null;
  const fig = figura('Reparto del viento: modelo FEM contra la planilla (%)');
  fig.append(leyenda(muestraColor('var(--ink2)', 'planilla'), muestra('corte', 'modelo FEM')));
  fig.append(pares('Reparto FEM contra planilla', xs.map(f => ({ nombre: f.nombre, a: f.planilla, b: f.fem, texto: `${fmt(f.planilla, 1)} → ${fmt(f.fem, 1)} %` }))));
  if (resto) fig.append(nota(`${resto === 1 ? 'Otra pieza toma' : `Otras ${resto} piezas toman`} menos del 0,05 % en los dos.`));
  return fig;
}

/** Rigidez (FEM): cuánto difieren la planilla y Pynite de OpenSees, torre por torre (puntos de % del corte) */
export function graficoContraste(filas: { torre: string; planilla: number | null; pynite: number }[]): HTMLElement {
  const fig = figura('Contraste con OpenSees: la mayor diferencia en el reparto (puntos de %; 0 = igual)');
  fig.append(leyenda(muestraColor('var(--ink2)', 'planilla'), muestra('corte', 'Pynite')));
  fig.append(pares('Contraste con OpenSees', filas.map(f => ({ nombre: f.torre, a: f.planilla, b: f.pynite, sinA: 'planilla: no vale', texto: `${f.planilla === null ? '' : `${fmt(f.planilla, 2)} · `}${fmt(f.pynite, 2)}` }))));
  return fig;
}

// ---------------------------------------------------------------------------------------------------- ¿qué pasa si…?
/** antes y con el cambio, en barras (cada medida en su propia escala) */
export function barrasQuePasaSi(ms: Medida[]): HTMLElement | null {
  const xs = ms.filter(m => m.antes !== null && m.ahora !== null && isFinite(m.antes) && isFinite(m.ahora));
  if (!xs.length) return null;
  const W = 320, fila = 34, H = xs.length * fila + 8;
  const svg = svgDe(W, H, 'Antes y con el cambio');
  xs.forEach((m, i) => {
    const y = 4 + i * fila, a = Math.abs(m.antes!), b = Math.abs(m.ahora!), max = Math.max(a, b, 1e-12), k = (W - 130) / max;
    const mejora = m.mejor === null || Math.abs(b - a) < 1e-12 ? null : (m.mejor === 'sube') === b > a;
    const nom = m.nombre + (m.unidad ? ` (${m.unidad})` : ''), t = el('text', { x: 0, y: y + 10, class: 'd-eje', 'font-size': 10.5 }, nom.length > 46 ? nom.slice(0, 45) + '…' : nom); t.append(el('title', {}, nom)); svg.append(t);
    svg.append(el('rect', { x: 0, y: y + 14, width: Math.max(1, a * k), height: 7, rx: 2, fill: 'var(--ink2)', opacity: 0.5 }));
    svg.append(el('rect', { x: 0, y: y + 22, width: Math.max(1, b * k), height: 7, rx: 2, fill: mejora === null ? 'var(--corte)' : mejora ? 'var(--ok)' : 'var(--mal)' }));
    svg.append(el('text', { x: Math.max(a, b) * k + 5, y: y + 28, class: 'd-eje', 'font-size': 10 }, `${fmt(m.antes!, m.decimales)} → ${fmt(m.ahora!, m.decimales)}`));
  });
  const fig = document.createElement('div');
  fig.append(leyenda(muestraColor('var(--ink2)', 'antes'), muestraColor('var(--ok)', 'mejora'), muestraColor('var(--mal)', 'empeora'), muestraColor('var(--corte)', 'cambia')), svg);
  return fig;
}

// ---------------------------------------------------------------------------------------------------- combinado
const NOMBRE: Record<MetodoComparado, string> = { planilla: 'Planilla', guia: 'Guía', cirsoc: 'CIRSOC', fem: 'FEM' };
const COLOR: Record<MetodoComparado, string> = { planilla: 'var(--ink2)', guia: 'var(--carga)', cirsoc: 'var(--deformada)', fem: 'var(--corte)' };
/** una capa del Combinado en barras: cada resultado con los cuatro métodos (cada fila en su propia escala) */
export function graficoCapa(filas: FilaComparacion[], metodos: readonly MetodoComparado[], tam: Tam = {}): HTMLElement | null {
  const fs = filas.filter(f => metodos.some(m => f.valores[m] !== null && isFinite(f.valores[m]!)));
  if (!fs.length) return null;
  // el nombre arriba y las barras debajo: así entra el nombre entero aun en tablet
  const W = Math.max(320, Math.min(760, tam.ancho ?? 640)), bar = 10, paso = bar + 3, cab = 18, fila = cab + metodos.length * paso + 10, H = fs.length * fila + 4;
  const svg = svgDe(W, H, 'Comparación de los métodos');
  fs.forEach((f, i) => {
    const y = 4 + i * fila, vs = metodos.map(m => f.valores[m]), max = Math.max(...vs.map(v => Math.abs(v ?? 0)), 1e-12), k = (W - 90) / max;
    svg.append(el('text', { x: 0, y: y + 12, class: 'd-valor' }, `${f.nombre}${f.unidad ? ` (${f.unidad})` : ''}`));
    metodos.forEach((m, j) => {
      const v = f.valores[m], yb = y + cab + j * paso;
      if (v === null || !isFinite(v)) return;
      const e = f.estados?.[m];
      svg.append(el('rect', { x: 0, y: yb, width: Math.max(1, Math.abs(v) * k), height: bar, rx: 2, fill: COLOR[m], stroke: e === 'no verifica' ? 'var(--mal)' : 'none', 'stroke-width': 1.5 }));
      svg.append(el('text', { x: Math.abs(v) * k + 5, y: yb + bar - 1, class: 'd-eje', 'font-size': 10.5 }, `${fmt(v, Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 10 ? 1 : 2)}${e === 'no verifica' ? ' ✗' : ''}`));
    });
    if (i < fs.length - 1) svg.append(el('line', { x1: 0, x2: W, y1: y + fila - 4, y2: y + fila - 4, class: 'd-grilla' }));
  });
  const fig = document.createElement('div');
  fig.append(leyenda(...metodos.map(m => muestraColor(COLOR[m], NOMBRE[m])), muestraColor('var(--mal)', 'borde: no verifica')), svg);
  return fig;
}

// ---------------------------------------------------------------------------------------------------- capacidad
let capCache: { rev: number; cap: Capacidad } | null = null;
/** Resumen: el margen de capacidad, a pedido (son unas 70 corridas del cálculo CIRSOC) */
export function seccionMargen(tam: Tam = {}): HTMLElement {
  const fig = figura('Margen de capacidad: hasta cuánto viento aguanta la torre (método CIRSOC)');
  const cuerpo = document.createElement('div');
  fig.append(cuerpo);
  const dibujar = (cap: Capacidad) => { cuerpo.replaceChildren(dibujoMargen(cap, tam)); };
  if (capCache && capCache.rev === estado.revision) { dibujar(capCache.cap); return fig; }
  const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Calcular el margen de capacidad';
  const est = nota('Repite el cálculo CIRSOC con el viento multiplicado por λ (de 0,1 a 4) y cuenta los controles que fallan. Tarda unos segundos.');
  cuerpo.append(b, est);
  b.addEventListener('click', async () => {
    b.disabled = true;
    const rev = estado.revision;
    try {
      const cap = await margenCapacidad(estado.proyecto, { avance: async (k, t) => { est.textContent = `Calculando: ${k} de ~${t}…`; await new Promise(r => setTimeout(r, 0)); } });
      capCache = { rev, cap };
      dibujar(cap);
    } catch (e) { est.textContent = `No se pudo calcular: ${String(e)}`; b.disabled = false; }
  });
  return fig;
}
function dibujoMargen(cap: Capacidad, tam: Tam): HTMLElement {
  const caja = document.createElement('div');
  const W = Math.max(360, Math.min(760, tam.ancho ?? 640)), H = 230, mi = 46, mb = 34, md = 16;
  const svg = svgDe(W, H, 'Controles que fallan según el viento');
  const lmax = Math.max(cap.tope, ...cap.barrido.map(b => b.lambda)), fmax = Math.max(1, ...cap.barrido.map(b => b.fallan));
  const X = (l: number) => mi + (l / lmax) * (W - mi - md), Y = (f: number) => 12 + (1 - f / fmax) * (H - 12 - mb);
  for (const l of [0, 1, 2, 3, 4].filter(v => v <= lmax)) {
    svg.append(el('line', { x1: X(l), x2: X(l), y1: 12, y2: H - mb, class: 'd-grilla' }));
    svg.append(el('text', { x: X(l), y: H - mb + 14, class: 'd-eje', 'text-anchor': 'middle' }, fmt(l, 0)));
  }
  svg.append(el('text', { x: (mi + W - md) / 2, y: H - 4, class: 'd-eje', 'text-anchor': 'middle' }, 'λ: viento del reglamento multiplicado por'));
  svg.append(el('text', { x: 4, y: 12, class: 'd-eje' }, `${fmax}`));
  svg.append(el('text', { x: 4, y: H - mb, class: 'd-eje' }, '0'));
  // escalera: cuántos controles fallan con cada λ
  const pts = cap.barrido.map(b => `${X(b.lambda).toFixed(1)},${Y(b.fallan).toFixed(1)}`);
  svg.append(el('polyline', { points: pts.join(' '), class: 'd-linea d-c-carga-l' }));
  svg.append(el('line', { x1: X(1), x2: X(1), y1: 12, y2: H - mb, class: 'd-ref' }));
  svg.append(el('text', { x: X(1) + 4, y: 24, class: 'd-eje' }, 'reglamento (λ = 1)'));
  const lm = cap.lambdaMax;
  svg.append(el('line', { x1: X(lm), x2: X(lm), y1: 12, y2: H - mb, class: 'd-ref fuerte' }));
  svg.append(el('text', { x: X(lm) + (lm < 1 ? -4 : 4), y: 40, class: 'd-valor', 'text-anchor': lm < 1 ? 'end' : 'start' }, `λ máx = ${fmt(lm, 2)}`));
  caja.append(leyenda(muestra('carga', 'controles que no verifican'), muestraColor('var(--ink)', 'λ = 1 y λ máx')), svg);
  // los que fallan primero
  const prim = cap.controles.filter(c => isFinite(c.lambda) && c.estado1 !== 'informativo').slice(0, 6);
  if (prim.length) {
    const W2 = W, fila = 20, mi2 = Math.min(320, W * 0.52), H2 = prim.length * fila + 26, largoMax = Math.floor((mi2 - 12) / 7.2);
    const s2 = svgDe(W2, H2, 'Controles que fallan primero');
    s2.append(el('text', { x: 0, y: 12, class: 'd-valor' }, 'Los primeros en fallar (λ con el que dejan de verificar)'));
    prim.forEach((c, i) => {
      const y = 20 + i * fila, k = (W2 - mi2 - 50) / lmax;
      const t = el('text', { x: mi2 - 8, y: y + 11, class: 'd-eje', 'text-anchor': 'end' }, c.nombre.length > largoMax ? c.nombre.slice(0, largoMax - 1) + '…' : c.nombre); t.append(el('title', {}, `${c.grupo} · ${c.nombre}`)); s2.append(t);
      s2.append(el('rect', { x: mi2, y, width: Math.max(1, Math.min(c.lambda, lmax) * k), height: 13, rx: 2, fill: c.lambda < 1 ? 'var(--mal)' : 'var(--ok)', opacity: 0.85 }));
      s2.append(el('text', { x: mi2 + Math.min(c.lambda, lmax) * k + 4, y: y + 11, class: 'd-eje' }, fmt(c.lambda, 2)));
    });
    caja.append(s2);
  }
  caja.append(nota(`Con λ = 1 la torre recibe el viento del reglamento. λ máx = ${fmt(lm, 2)} es el mayor factor con el que todo lo que verifica sigue verificando${cap.limitante ? `; el primero que falla es «${cap.limitante.nombre}»` : ''}.${cap.sinViento.length ? ` ${cap.sinViento.length} control(es) no dependen del viento y no cuentan.` : ''}`));
  return caja;
}
