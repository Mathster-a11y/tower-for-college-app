/**
 * El exoesqueleto en los planos: las barras salen del 3D que se está viendo (vista3d / barras3d), sean de la ficha que
 * sean (caras planas, diagrid circular, malla sobre la fachada), con sus extremos, su grosor y el color con el que el 3D
 * muestra su esfuerzo (rojo tracción, azul compresión, gris sin esfuerzo con ese viento).
 */
import type { Proyecto } from '../engine/modelo';
import { TIPOS_EXO, propsSeccion, gammaExo, type Seccion } from '../engine/exo';
import { plantaDeNivel, puntosSilueta } from '../engine/silueta';
import { losasJuntas } from '../engine/losasJuntas';
import { espesorLosaEn } from '../engine/losasTipo';
import { corteArq, gruposDePlantas, cortesConLetra, ejesDe } from './generar';
import { fm, type Dibujo, type Entidad, type P } from './dibujo';

export interface P3 { x: number; y: number; z: number }
/** una barra del exo en coordenadas de la planta (x, y) y la altura z (m); r es el radio dibujado */
export interface BarraExo { a: P3; b: P3; r: number; clase: 'columna' | 'diagonal' | 'viga' | 'anillo' | 'barra'; color?: string; nombre?: string; /** esfuerzo normal con el viento elegido (t; + tracción) */ N?: number }
type Ents = Entidad[];
const rect = (x0: number, y0: number, x1: number, y1: number): P[] => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
/** como en generar.ts: la cara de arriba de la losa en el NPT, igual que el 3D */
const TERM = 0;
const horizontal = (b: BarraExo) => Math.abs(b.b.z - b.a.z) < 0.05;
const vertical = (b: BarraExo) => Math.hypot(b.b.x - b.a.x, b.b.y - b.a.y) < 0.05;
const largo = (b: BarraExo) => Math.hypot(b.b.x - b.a.x, b.b.y - b.a.y, b.b.z - b.a.z);
/** la banda de un tubo de a a b (en el dibujo), de ancho 2r */
function tubo(A: P, B: P, r: number): P[] {
  const L = Math.hypot(B.x - A.x, B.y - A.y) || 1, nx = (-(B.y - A.y) / L) * r, ny = ((B.x - A.x) / L) * r;
  return [{ x: A.x + nx, y: A.y + ny }, { x: B.x + nx, y: B.y + ny }, { x: B.x - nx, y: B.y - ny }, { x: A.x - nx, y: A.y - ny }];
}
/** el nivel del piso tipo del exo (el primero del grupo de plantas más repetido) */
function nivelTipo(p: Proyecto): number {
  const g = gruposDePlantas(p).filter(x => p.niveles[x.i].cota > 0.5).sort((a, b) => b.niveles.length - a.niveles.length)[0];
  return g ? g.i : p.niveles.findIndex(n => Math.abs(n.cota) < 1e-6);
}

/** planta del exo: las barras cortadas a 1,20 m del piso tipo (numeradas), los anillos de ese piso, la losa y las cotas */
export function plantaExo(p: Proyecto, barras: BarraExo[], o: { escala?: number } = {}): Dibujo {
  const esc = o.escala ?? 100, mm = esc / 1000, E: Ents = [], i = nivelTipo(p), z = p.niveles[i].cota, zc = z + 1.2;
  const sil = puntosSilueta(plantaDeNivel(p, i).silueta, 3);
  E.push({ t: 'poli', pts: sil, cerrada: true, capa: 'contorno' });
  // las barras horizontales más cercanas al piso (vigas y anillos), vistas desde arriba
  const zs = [...new Set(barras.filter(horizontal).map(b => Math.round(b.a.z * 100) / 100))].sort((a, b) => Math.abs(a - z) - Math.abs(b - z));
  const zAn = zs[0];
  if (zAn !== undefined) barras.filter(b => horizontal(b) && Math.abs(b.a.z - zAn) < 0.05).forEach(b => E.push({ t: 'area', pts: tubo({ x: b.a.x, y: b.a.y }, { x: b.b.x, y: b.b.y }, Math.max(b.r, 0.08)), relleno: 'claro', capa: Math.abs(zAn - z) < 0.3 ? 'contorno' : 'oculto' }));
  // las cortadas: un cuadrado negro del lado del tubo, con su número
  const cortes: { q: P; b: BarraExo }[] = [];
  barras.forEach(b => {
    if ((b.a.z - zc) * (b.b.z - zc) > 0 || horizontal(b)) return;
    const t = (zc - b.a.z) / (b.b.z - b.a.z), q = { x: b.a.x + (b.b.x - b.a.x) * t, y: b.a.y + (b.b.y - b.a.y) * t }, r = Math.max(b.r, 0.08);
    E.push({ t: 'area', pts: rect(q.x - r, q.y - r, q.x + r, q.y + r), relleno: 'metal', capa: 'corte' });
    cortes.push({ q, b });
  });
  const cx = sil.reduce((s, v) => s + v.x, 0) / sil.length, cy = sil.reduce((s, v) => s + v.y, 0) / sil.length;
  cortes.forEach(({ q, b }, k) => {
    const d = Math.hypot(q.x - cx, q.y - cy) || 1, ux = (q.x - cx) / d, uy = (q.y - cy) / d, off = Math.max(b.r, 0.08) + 4 * mm;
    E.push({ t: 'texto', p: { x: q.x + ux * off, y: q.y + uy * off - 1.2 * mm }, s: `${vertical(b) ? 'C' : 'D'}${k + 1}`, alto: 2.6, capa: 'textos', ancla: 'medio', negrita: true, fondo: true });
  });
  // cotas: la separación de las barras a lo largo de las caras de abajo y de la izquierda, y el total
  const xs = cortes.filter(c => c.q.y < cy).map(c => c.q.x), ys = cortes.filter(c => c.q.x < cx).map(c => c.q.y);
  const todos = [...sil, ...cortes.map(c => c.q)], x0 = Math.min(...todos.map(q => q.x)), x1 = Math.max(...todos.map(q => q.x)), y0 = Math.min(...todos.map(q => q.y)), y1 = Math.max(...todos.map(q => q.y));
  const cad = (vs: number[], dir: 'x' | 'y', d: number) => { const u = [...new Set(vs.map(v => Math.round(v * 100) / 100))].sort((a, b) => a - b); for (let k = 0; k + 1 < u.length; k++) if (u[k + 1] - u[k] > 0.3) E.push(dir === 'x' ? { t: 'cota', a: { x: u[k], y: y0 }, b: { x: u[k + 1], y: y0 }, d, capa: 'cotas' } : { t: 'cota', a: { x: x0, y: u[k + 1] }, b: { x: x0, y: u[k] }, d, capa: 'cotas' }); };
  cad(xs, 'x', -8 * mm); cad(ys, 'y', -8 * mm);
  E.push({ t: 'cota', a: { x: x0, y: y0 }, b: { x: x1, y: y0 }, d: -16 * mm, capa: 'cotas' }, { t: 'cota', a: { x: x0, y: y1 }, b: { x: x0, y: y0 }, d: -16 * mm, capa: 'cotas' });
  // los ejes de la torre, para ubicar el exo
  ejesDe(p).forEach(e => {
    const [A, B] = e.dir === 'x' ? [{ x: e.v, y: y0 - 24 * mm }, { x: e.v, y: y1 + 8 * mm }] : [{ x: x0 - 24 * mm, y: e.v }, { x: x1 + 8 * mm, y: e.v }];
    E.push({ t: 'linea', a: A, b: B, capa: 'ejes' }, { t: 'circulo', c: e.dir === 'x' ? { x: A.x, y: A.y - 3.5 * mm } : { x: A.x - 3.5 * mm, y: A.y }, r: 3.5 * mm, capa: 'ejes' }, { t: 'texto', p: e.dir === 'x' ? { x: A.x, y: A.y - 4.6 * mm } : { x: A.x - 3.5 * mm, y: A.y - 1.1 * mm }, s: e.nombre, alto: 3, capa: 'textos', ancla: 'medio', negrita: true });
  });
  // la separación del exo a la fachada
  const sep = p.exo?.separacion ?? 0;
  if (sep > 0.05) E.push({ t: 'texto', p: { x: cx, y: y1 + 6 * mm }, s: `El exo va a ${fm(sep)} m por fuera de la fachada de PB`, alto: 2.2, capa: 'textos', ancla: 'medio' });
  return { titulo: 'Planta del exoesqueleto', sub: `${p.niveles[i].nombre} · corte a 1,20 m · C: columna, D: diagonal${zAn !== undefined ? ` · anillo a ${fm(zAn)} m` : ''}`, entidades: E, escala: esc, norte: 90, clase: 'exo' };
}

/** alzado de una cara del exo: las barras que miran al observador, las losas detrás, los niveles de los módulos */
export function alzadoExo(p: Proyecto, barras: BarraExo[], lado: 'sur' | 'norte' | 'este' | 'oeste', o: { escala?: number; esfuerzos?: boolean; viento?: string } = {}): Dibujo {
  const esc = o.escala ?? 100, mm = esc / 1000, E: Ents = [];
  const cfg = { sur: { w: (q: P) => q.x, hx: 0, hy: -1 }, norte: { w: (q: P) => -q.x, hx: 0, hy: 1 }, este: { w: (q: P) => q.y, hx: 1, hy: 0 }, oeste: { w: (q: P) => -q.y, hx: -1, hy: 0 } }[lado];
  const s0 = puntosSilueta(plantaDeNivel(p, 0).silueta, 6), centro = s0.reduce((s, v) => ({ x: s.x + v.x / s0.length, y: s.y + v.y / s0.length }), { x: 0, y: 0 });
  const frente = (a: { x: number; y: number }) => (a.x - centro.x) * cfg.hx + (a.y - centro.y) * cfg.hy > 0.3;
  // las losas detrás, en línea muy fina
  // las losas (también las de los pisos que junta un nivel, como en el 3D)
  [...p.niveles.filter(n => n.cota >= 0 && !n.sinLosa).map(n => ({ z: n.cota, sil: plantaDeNivel(p, p.niveles.indexOf(n)).silueta })), ...losasJuntas(p).map(j => ({ z: j.z, sil: j.v }))].forEach(({ z, sil }) => { const pol = puntosSilueta(sil, 3), ws = pol.map(cfg.w), e = espesorLosaEn(p, z); E.push({ t: 'poli', pts: rect(Math.min(...ws), z - TERM - e, Math.max(...ws), z - TERM), cerrada: true, capa: 'lejos' }); });
  const delante = barras.filter(b => frente(b.a) && frente(b.b));
  let w0 = Infinity, w1 = -Infinity, top = 0;
  delante.forEach(b => {
    const A = { x: cfg.w(b.a), y: b.a.z }, B = { x: cfg.w(b.b), y: b.b.z };
    w0 = Math.min(w0, A.x, B.x); w1 = Math.max(w1, A.x, B.x); top = Math.max(top, A.y, B.y);
    E.push({ t: 'area', pts: tubo(A, B, Math.max(b.r, 0.08)), relleno: o.esfuerzos ? 'claro' : 'claro', capa: 'contorno', ...(o.esfuerzos && b.color ? { color: b.color } : {}) });
  });
  if (!isFinite(w0)) { w0 = -10; w1 = 10; }
  E.push({ t: 'linea', a: { x: w0 - 6, y: 0 }, b: { x: w1 + 6, y: 0 }, capa: 'terreno' });
  // los niveles de los nudos horizontales (anillos, vigas de módulo) y sus cotas
  const zs = [...new Set(delante.filter(horizontal).map(b => Math.round(b.a.z * 100) / 100))].sort((a, b) => a - b);
  let ult = -Infinity;
  zs.forEach(z => { if ((z - ult) / mm >= 4.5) { E.push({ t: 'nivel', p: { x: w0 - 4, y: z }, valor: z, capa: 'cotas', lado: 'izq' }); ult = z; } });
  const cz = [0, ...zs.filter(z => z > 0.5)];
  for (let k = 0; k + 1 < cz.length; k++) if ((cz[k + 1] - cz[k]) / mm >= 6) E.push({ t: 'cota', a: { x: w1 + 4, y: cz[k] }, b: { x: w1 + 4, y: cz[k + 1] }, d: 0, capa: 'cotas' });
  E.push({ t: 'cota', a: { x: w1 + 4, y: 0 }, b: { x: w1 + 4, y: top }, d: -8 * mm, capa: 'cotas' });
  // la separación de las columnas abajo
  const pies = [...new Set(delante.filter(b => Math.min(b.a.z, b.b.z) < 0.5 && !horizontal(b)).map(b => Math.round(cfg.w(b.a.z < b.b.z ? b.a : b.b) * 100) / 100))].sort((a, b) => a - b);
  for (let k = 0; k + 1 < pies.length; k++) if ((pies[k + 1] - pies[k]) / mm >= 6) E.push({ t: 'cota', a: { x: pies[k], y: -1.5 }, b: { x: pies[k + 1], y: -1.5 }, d: 0, capa: 'cotas' });
  if (o.esfuerzos) {
    // los valores de N en las barras más cargadas (las 3 de más tracción y las 3 de más compresión de la cara)
    const conN = delante.filter(b => typeof b.N === 'number');
    [...conN].sort((a, b) => b.N! - a.N!).slice(0, 3).concat([...conN].sort((a, b) => a.N! - b.N!).slice(0, 3)).forEach(b => {
      const m = { x: (cfg.w(b.a) + cfg.w(b.b)) / 2, y: (b.a.z + b.b.z) / 2 };
      E.push({ t: 'texto', p: { x: m.x + Math.max(b.r, 0.08) + 1 * mm, y: m.y }, s: `${b.N! > 0 ? '+' : ''}${fm(b.N!)} t`, alto: 2.2, capa: 'textos', negrita: true, fondo: true, ...(b.color ? {} : {}) });
    });
    if (o.viento) E.push({ t: 'texto', p: { x: w0, y: top + 16 * mm }, s: `Con el viento ${o.viento} del cálculo · N en t (+ tracción, − compresión) en las barras más cargadas`, alto: 2.2, capa: 'textos' });
  }
  if (o.esfuerzos) {
    // la leyenda de colores (los mismos del 3D)
    const ly = top + 10 * mm, items: [string, string][] = [['#e24b4a', 'tracción (más intenso, más esfuerzo)'], ['#378add', 'compresión'], ['#6b7480', 'sin esfuerzo con este viento']];
    items.forEach(([c, t], k) => { const x = w0 + k * 55 * mm; E.push({ t: 'area', pts: rect(x, ly, x + 8 * mm, ly + 3 * mm), relleno: 'claro', capa: 'contorno', color: c }, { t: 'texto', p: { x: x + 10 * mm, y: ly + 0.5 * mm }, s: t, alto: 2.2, capa: 'textos' }); });
  }
  const nom = { sur: 'sur', norte: 'norte', este: 'este', oeste: 'oeste' }[lado];
  return { titulo: o.esfuerzos ? `Esfuerzos del exo · cara ${nom}` : `Alzado del exoesqueleto · cara ${nom}`, sub: o.esfuerzos ? 'Esfuerzo normal de cada barra con el viento del cálculo, como en la Vista 3D' : 'Las barras de la cara que mira al observador; las losas, detrás', entidades: E, escala: esc, norte: null, clase: 'exo', ref: 0 };
}

/** las piezas de nudo a nudo: los tramos de una misma barra (alineados y seguidos) cuentan como una */
function piezas(bs: BarraExo[]): number {
  const k = (q: P3) => `${q.x.toFixed(2)},${q.y.toFixed(2)},${q.z.toFixed(2)}`, dir = (b: BarraExo) => { const L = largo(b) || 1; return [(b.b.x - b.a.x) / L, (b.b.y - b.a.y) / L, (b.b.z - b.a.z) / L]; };
  const porPunto = new Map<string, BarraExo[]>();
  bs.forEach(b => [b.a, b.b].forEach(q => { const kk = k(q); if (!porPunto.has(kk)) porPunto.set(kk, []); porPunto.get(kk)!.push(b); }));
  // una pieza empieza en cada tramo que no sigue a otro alineado
  return bs.filter(b => !(porPunto.get(k(b.a)) ?? []).some(o => o !== b && k(o.b) === k(b.a) && dir(o).every((v, i) => Math.abs(v - dir(b)[i]) < 0.01))).length;
}
/** el nudo típico (columna, diagonal y viga con su chapa de nudo) y la tabla de barras: secciones, cantidad, largo y peso */
export function nudoYTabla(p: Proyecto, barras: BarraExo[], o: { escala?: number } = {}): Dibujo {
  const esc = o.escala ?? 20, mm = esc / 1000, E: Ents = [], def = p.exo;
  const col: Seccion = def?.columna ?? { b: 0.5, e: 0.025 }, dia: Seccion = def?.diagonal ?? { b: 0.35, e: 0.02 }, vig: Seccion = def?.viga ?? { b: 0.4, e: 0.02 };
  // la columna (vertical), la viga (horizontal) y la diagonal a 45°, cortadas a 1,5 m del nudo, con la chapa
  const tuboRect = (A: P, B: P, b: number, e: number) => { const ext = tubo(A, B, b / 2), int = tubo(A, B, Math.max(0, b / 2 - e)); E.push({ t: 'area', pts: ext, relleno: 'claro', capa: 'contorno' }, { t: 'poli', pts: int, cerrada: true, capa: 'oculto' }); };
  const bMax = Math.max(col.b, dia.b, vig.b), L = Math.max(1.5, 2.6 * bMax), O = { x: 0, y: 0 };
  tuboRect({ x: 0, y: -L }, { x: 0, y: L }, col.b, col.e);
  tuboRect({ x: col.b / 2, y: 0 }, { x: col.b / 2 + L, y: 0 }, vig.b, vig.e);
  const d45 = { x: Math.SQRT1_2, y: Math.SQRT1_2 };
  tuboRect({ x: col.b / 2 + dia.b * 0.5, y: vig.b / 2 + dia.b * 0.5 }, { x: col.b / 2 + L, y: vig.b / 2 + L }, dia.b, dia.e);
  const g0 = Math.max(0.85, 1.6 * dia.b), ch = [{ x: col.b / 2, y: vig.b / 2 }, { x: col.b / 2 + g0, y: vig.b / 2 }, { x: col.b / 2 + g0, y: vig.b / 2 + g0 * 0.3 }, { x: col.b / 2 + g0 * 0.55, y: vig.b / 2 + g0 }, { x: col.b / 2, y: vig.b / 2 + g0 }];
  E.push({ t: 'area', pts: ch, relleno: 'sombra', capa: 'contorno' });
  // bulones en la chapa (Ø 24 mm) a lo largo del eje de la diagonal
  for (let k = 1; k <= 3; k++) { const c = { x: col.b / 2 + g0 * 0.25 + d45.x * g0 * 0.15 * k, y: vig.b / 2 + g0 * 0.12 + d45.y * g0 * 0.15 * k }; E.push({ t: 'circulo', c, r: 0.012, capa: 'corte', relleno: 'metal' }); }
  void O;
  const xR = col.b / 2 + L + 0.4 * bMax + 0.4, ref = (q: P, t: string, dy: number) => { E.push({ t: 'poli', pts: [q, { x: xR, y: dy }, { x: xR + 0.15, y: dy }], cerrada: false, capa: 'cotas' }, { t: 'texto', p: { x: xR + 0.2, y: dy - 0.9 * mm }, s: t, alto: 2.2, capa: 'textos' }); };
  const mmS = (s: Seccion) => `tubo ${Math.round(s.b * 1000)} × ${Math.round(s.e * 1000)} mm${s.relleno ? ` relleno H-${s.relleno}` : ''}`;
  ref({ x: 0, y: -L * 0.75 }, `Columna ${mmS(col)}`, -L * 0.75);
  ref({ x: col.b / 2 + L * 0.85, y: 0 }, `Viga / anillo ${mmS(vig)}`, 0);
  ref({ x: col.b / 2 + L * 0.8, y: vig.b / 2 + L * 0.8 }, `Diagonal ${mmS(dia)}`, vig.b / 2 + L * 0.85);
  ref({ x: col.b / 2 + g0 * 0.2, y: vig.b / 2 + g0 * 0.8 }, 'Chapa de nudo 25 mm soldada a la columna; bulones Ø 24 mm (s/cálculo)', vig.b / 2 + L * 0.45);
  // el nudo de base: la columna sobre la platea con su placa de anclaje, pernos y mortero de nivelación
  const xb0 = col.b / 2 + L + 0.4 * bMax + 0.4 + 2.2, yb0 = -L;
  const placa = col.b + 0.3, ep = 0.05;
  E.push({ t: 'area', pts: [{ x: xb0 - placa / 2 - 0.4, y: yb0 - 0.6 }, { x: xb0 + placa / 2 + 0.4, y: yb0 - 0.6 }, { x: xb0 + placa / 2 + 0.4, y: yb0 - 0.05 }, { x: xb0 - placa / 2 - 0.4, y: yb0 - 0.05 }], relleno: 'hormigon', capa: 'corte' });
  E.push({ t: 'area', pts: [{ x: xb0 - placa / 2, y: yb0 - 0.05 }, { x: xb0 + placa / 2, y: yb0 - 0.05 }, { x: xb0 + placa / 2, y: yb0 }, { x: xb0 - placa / 2, y: yb0 }], relleno: 'mortero', capa: 'contorno' });
  E.push({ t: 'area', pts: [{ x: xb0 - placa / 2, y: yb0 }, { x: xb0 + placa / 2, y: yb0 }, { x: xb0 + placa / 2, y: yb0 + ep }, { x: xb0 - placa / 2, y: yb0 + ep }], relleno: 'metal', capa: 'corte' });
  tuboRect({ x: xb0, y: yb0 + ep }, { x: xb0, y: yb0 + ep + 1.2 }, col.b, col.e);
  [-1, 1].forEach(sg => E.push({ t: 'linea', a: { x: xb0 + sg * (col.b / 2 + 0.08), y: yb0 + ep + 0.08 }, b: { x: xb0 + sg * (col.b / 2 + 0.08), y: yb0 - 0.5 }, capa: 'corte' }));
  E.push({ t: 'texto', p: { x: xb0 - placa / 2 - 0.4, y: yb0 - 0.6 - 5 * mm }, s: 'Base: placa de anclaje 50 mm, mortero sin contracción 50 mm y pernos de anclaje a la platea (s/cálculo)', alto: 2.2, capa: 'textos' });
  // el encuentro del anillo con la losa: la losa apoya en el anillo con conectores de corte
  const xa0 = xb0, ya0 = 0.6, lo = espesorLosaEn(p, 0);
  E.push({ t: 'area', pts: [{ x: xa0 - 1.6, y: ya0 }, { x: xa0 - vig.b / 2 + 0.02, y: ya0 }, { x: xa0 - vig.b / 2 + 0.02, y: ya0 + lo }, { x: xa0 - 1.6, y: ya0 + lo }], relleno: 'hormigon', capa: 'corte' });
  tuboRect({ x: xa0 - 0.4, y: ya0 - vig.b / 2 }, { x: xa0 + 0.6, y: ya0 - vig.b / 2 }, vig.b, vig.e);
  for (let k = 0; k < 3; k++) E.push({ t: 'linea', a: { x: xa0 - vig.b / 2 - 0.2 - k * 0.25, y: ya0 + 0.01 }, b: { x: xa0 - vig.b / 2 - 0.2 - k * 0.25, y: ya0 + lo * 0.7 }, capa: 'corte' });
  E.push({ t: 'texto', p: { x: xa0 - 1.6, y: ya0 + lo + 3 * mm }, s: 'Anillo y losa: la losa apoya en el anillo con conectores de corte (pernos tipo Nelson, s/cálculo)', alto: 2.2, capa: 'textos' });
  // la tabla de barras
  const clases = ['columna', 'diagonal', 'viga', 'anillo', 'barra'] as const, nombre = { columna: 'Columnas', diagonal: 'Diagonales', viga: 'Vigas', anillo: 'Anillos', barra: 'Otras' };
  const sec = { columna: col, diagonal: dia, viga: vig, anillo: vig, barra: vig };
  const g = def ? gammaExo(def) : 7.85;
  const x0 = -col.b / 2, yT = -L - 14 * mm, paso = 5 * mm, cols = [0, 30, 70, 88, 106, 132].map(v => x0 + v * mm);
  E.push({ t: 'texto', p: { x: x0, y: yT }, s: 'TABLA DE BARRAS', alto: 3.2, capa: 'textos', negrita: true });
  ['Clase', 'Sección', 'Piezas', 'Tramos', 'Largo (m)', 'Peso (t)'].forEach((h, k) => E.push({ t: 'texto', p: { x: cols[k], y: yT - paso * 1.4 }, s: h, alto: 2.2, capa: 'textos', negrita: true }));
  let fila = 2, total = 0;
  clases.forEach(c => {
    const bs = barras.filter(b => b.clase === c); if (!bs.length) return;
    const Lt = bs.reduce((s, b) => s + largo(b), 0), peso = g * propsSeccion(sec[c]).Ap * Lt; total += peso;
    [nombre[c], mmS(sec[c]).replace(' relleno', ''), String(piezas(bs)), String(bs.length), fm(Lt), fm(peso)].forEach((t, k) => E.push({ t: 'texto', p: { x: cols[k], y: yT - paso * (fila + 0.4) }, s: t, alto: 2.2, capa: 'textos' }));
    fila++;
  });
  E.push({ t: 'texto', p: { x: cols[4], y: yT - paso * (fila + 0.6) }, s: 'Total', alto: 2.2, capa: 'textos', negrita: true }, { t: 'texto', p: { x: cols[5], y: yT - paso * (fila + 0.6) }, s: `${fm(total)} t`, alto: 2.2, capa: 'textos', negrita: true });
  E.push({ t: 'texto', p: { x: x0, y: yT - paso * (fila + 2.2) }, s: `${def ? TIPOS_EXO[def.tipo]?.nombre ?? '' : ''} · secciones del exo (las de cada tramo pueden cambiar con la altura) · peso específico del acero ${fm(g)} t/m³`, alto: 2, capa: 'textos' });
  return { titulo: 'Nudo típico y tabla de barras', sub: 'Esquema del encuentro columna, viga y diagonal (las uniones salen del cálculo)', entidades: E, escala: esc, norte: null, clase: 'exo' };
}

/** el corte por el exo: el corte A-A de la torre con el exo cortado y visto más allá */
export const corteExo = (p: Proyecto, barras: BarraExo[], o: { escala?: number } = {}): Dibujo => ({ ...corteArq(p, 'x', 0, `Corte ${cortesConLetra(p)[0].letra}-${cortesConLetra(p)[0].letra} por el exoesqueleto`, { escala: o.escala, exo: barras }), clase: 'exo' });
