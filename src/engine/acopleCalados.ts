/**
 * Piezas con muros unidos por dinteles (método CIRSOC; pedido del usuario, 04/12: «con un dintel uniendo las dos o más
 * mitades»). Una pieza cuyos muros quedan separados por aberturas en el sentido del viento no es una sola sección
 * (la sección neta supone dinteles infinitamente rígidos) ni muros sueltos (sin dinteles): es un conjunto de muros
 * acoplados, y su J sale del método continuo (murosAcoplados.ts).
 *
 * Se arman los «lados» de la pieza: cada muro calado (aberturas en todos los pisos) se parte en sus tramos por el corte
 * más débil, los dos tramos de una puerta hecha con «Calar» (vano con dintel) quedan separados, y lo que se toca queda
 * en el mismo lado. Si la pieza queda en dos o más lados en fila, cada abertura entre dos lados es una fila de dinteles:
 *  - luz b: el ancho de la abertura;
 *  - altura del dintel d: la altura de piso menos la de la abertura (en una ventana, dintel y antepecho juntos);
 *  - espesor t: el del muro.
 * Si queda en un solo lado (las aberturas no la parten), sigue siendo una sola sección y no hace falta.
 */
import type { Muro, Proyecto } from './modelo';
import { losasDeNivel, rectangulos, tipoDe } from './modelo';
import { seccionDebil } from './aberturas';
import { acoplarFila, type AberturaFila, type ResultadoAcople } from './murosAcoplados';

/** altura de una puerta hecha con «Calar» (el vano no guarda su alto): la de una puerta común */
export const ALTO_PUERTA = 2.1;

type R = { x: number; y: number; ax: number; ay: number };
interface Lado { rects: R[]; muros: Set<string> }
export interface AcoplePieza extends ResultadoAcople {
  /** cuántos lados quedan y las filas de dinteles entre ellos (de abajo hacia arriba en el sentido del viento) */
  lados: { A: number; I: number; s: number; muros: string[] }[];
  dinteles: (AberturaFila & { entre: [number, number]; muro: string })[];
  /** altura de piso usada y altura de la torre sobre PB (m) */
  h: number; H: number;
  area: number;
}

const toca = (a: R, b: R, tol = 0.01) => Math.abs(a.x - b.x) <= (a.ax + b.ax) / 2 + tol && Math.abs(a.y - b.y) <= (a.ay + b.ay) / 2 + tol;

/** altura de piso típica y altura de la torre sobre PB */
function alturas(p: Proyecto): { h: number; H: number } {
  const niv = p.niveles, iPB = niv.reduce((k, n, i) => (n.cota >= 0 ? i : k), -1), zPB = iPB >= 0 ? niv[iPB].cota : 0;
  const sobre = niv.filter(n => n.cota > zPB + 1e-6);
  const H = (niv[0]?.cota ?? 0) - zPB, pisos = sobre.reduce((a, n) => a + losasDeNivel(n), 0);
  return { h: pisos > 0 ? H / pisos : 3, H };
}

/**
 * el acople de la pieza en el viento «dir», o null si sus muros no quedan separados por aberturas en ese sentido
 * (entonces vale la sección de siempre)
 */
export function acopleDePieza(p: Proyecto, muros: Muro[], dir: 'A' | 'B'): AcoplePieza | null {
  const dirAlma = dir === 'A' ? 'Y' : 'X';
  const s = (r: { x: number; y: number }) => (dir === 'A' ? r.y : r.x);
  const { h, H } = alturas(p);
  if (!(H > 0)) return null;
  const ids = new Set(muros.map(m => m.id));
  // los tramos de cada muro y las aberturas (en coordenadas del sentido del viento)
  const nodos: { r: R; muro: string }[] = [];
  const huecos: { c: number; b: number; d: number; t: number; muro: string }[] = [];
  for (const m of muros) {
    const deb = tipoDe(m) === 'tabique' && m.dir === dirAlma && m.aberturas?.length ? (seccionDebil(m) ?? []).filter(pg => pg.length >= 3) : [];
    if (deb.length > 1) {
      deb.forEach(pg => {
        const xs = pg.map(q => q.x), ys = pg.map(q => q.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
        nodos.push({ r: { x: (x0 + x1) / 2, y: (y0 + y1) / 2, ax: x1 - x0, ay: y1 - y0 }, muro: m.id });
      });
      const c0 = dir === 'A' ? m.y : m.x;
      m.aberturas!.forEach(a => huecos.push({ c: c0 + a.s, b: a.ancho, d: Math.max(0, h - a.alto), t: m.espesor, muro: m.id }));
      continue;
    }
    rectangulos(m).forEach(r => nodos.push({ r, muro: m.id }));
    // puerta hecha con «Calar»: el hueco entre este tramo y el otro (si es de la misma pieza y está en el sentido del viento)
    const o = m.vano?.tipo === 'dintel' && ids.has(m.vano.con) ? muros.find(x => x.id === m.vano!.con) : undefined;
    if (o && m.dir === dirAlma && o.dir === dirAlma) {
      const fin = (w: Muro) => [s(w) - w.largo / 2, s(w) + w.largo / 2];
      const [a0, a1] = fin(m), [b0, b1] = fin(o), lo = a1 <= b0 ? a1 : b1, hi = a1 <= b0 ? b0 : a0;
      if (hi > lo) huecos.push({ c: (lo + hi) / 2, b: hi - lo, d: Math.max(0, h - ALTO_PUERTA), t: m.espesor, muro: m.id });
    }
  }
  // vigas de acople (entrepiso.ts, opción del proyecto): una viga en el sentido del viento que une dos tabiques de la
  // pieza en línea es un dintel de luz b = el hueco entre los dos, altura d = el alto de la viga y espesor t = su ancho
  if (p.entrepiso?.acoplarVigas) {
    const almas = muros.filter(m => tipoDe(m) === 'tabique' && m.dir === dirAlma);
    const dentro = (q: { x: number; y: number }, m: Muro) => rectangulos(m).some(r => Math.abs(q.x - r.x) <= r.ax / 2 + 0.05 && Math.abs(q.y - r.y) <= r.ay / 2 + 0.05);
    for (const v of p.entrepiso.vigas ?? []) {
      if (v.flecha) continue;   // una viga curva no es un dintel entre dos tabiques en línea
      const enSentido = dir === 'A' ? Math.abs(v.b.x - v.a.x) < 0.05 : Math.abs(v.b.y - v.a.y) < 0.05;
      if (!enSentido) continue;
      const ma = almas.find(m => dentro(v.a, m)), mb = almas.find(m => dentro(v.b, m));
      if (!ma || !mb || ma === mb) continue;
      const fin = (w: Muro) => [s(w) - w.largo / 2, s(w) + w.largo / 2];
      const [a0, a1] = fin(ma), [b0, b1] = fin(mb), lo = a1 <= b0 ? a1 : b1, hi = a1 <= b0 ? b0 : a0;
      if (hi > lo + 1e-3) huecos.push({ c: (lo + hi) / 2, b: hi - lo, d: v.alto, t: v.ancho, muro: ma.id });
    }
  }
  if (!huecos.length) return null;
  // lados: lo que se toca
  const padre = nodos.map((_, i) => i);
  const raiz = (i: number): number => (padre[i] === i ? i : (padre[i] = raiz(padre[i])));
  for (let i = 0; i < nodos.length; i++) for (let j = i + 1; j < nodos.length; j++) if (toca(nodos[i].r, nodos[j].r)) padre[raiz(i)] = raiz(j);
  const grupos = new Map<number, Lado>();
  nodos.forEach((n, i) => { const g = grupos.get(raiz(i)) ?? { rects: [], muros: new Set<string>() }; g.rects.push(n.r); g.muros.add(n.muro); grupos.set(raiz(i), g); });
  if (grupos.size < 2) return null;
  // propiedades de cada lado en el sentido del viento (J respecto de su propio baricentro)
  const lados = [...grupos.values()].map(g => {
    const A = g.rects.reduce((a, r) => a + r.ax * r.ay, 0), sg = g.rects.reduce((a, r) => a + r.ax * r.ay * s(r), 0) / A;
    const I = g.rects.reduce((a, r) => a + (dir === 'A' ? (r.ax * r.ay ** 3) / 12 : (r.ay * r.ax ** 3) / 12) + r.ax * r.ay * (s(r) - sg) ** 2, 0);
    const ext = [Math.min(...g.rects.map(r => s(r) - (dir === 'A' ? r.ay : r.ax) / 2)), Math.max(...g.rects.map(r => s(r) + (dir === 'A' ? r.ay : r.ax) / 2))];
    return { A, I, s: sg, ext, muros: [...g.muros] };
  }).sort((a, b) => a.s - b.s);
  // entre cada par de lados seguidos, la abertura que los separa
  const dinteles: AcoplePieza['dinteles'] = [];
  for (let i = 0; i + 1 < lados.length; i++) {
    const lo = lados[i].ext[1], hi = lados[i + 1].ext[0];
    const hz = huecos.find(x => x.c > lo - 1e-6 && x.c < hi + 1e-6);
    if (!hz) return null;                 // dos lados que no separa una abertura: la pieza no es de muros en fila; queda como siempre
    dinteles.push({ b: hz.b, d: hz.d, t: hz.t, entre: [i, i + 1], muro: hz.muro });
  }
  const r = acoplarFila(lados.map(l => ({ A: l.A, I: l.I, x: l.s })), dinteles, h, H);
  return { ...r, lados: lados.map(l => ({ A: l.A, I: l.I, s: l.s, muros: l.muros })), dinteles, h, H, area: lados.reduce((a, l) => a + l.A, 0) };
}
