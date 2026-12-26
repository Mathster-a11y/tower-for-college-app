/**
 * Los dibujos de arquitectura que salen del modelo: plantas por nivel (agrupadas en «planta tipo» cuando se repiten),
 * cortes, vistas (las cuatro fachadas), quinta fachada (la planta de techos) y planta de cimientos. Siguen la
 * convención de los planos de arquitectura:
 *  - lo cortado en línea gruesa y rayado como hormigón (muros, columnas, losas y vigas forman una sola pieza: su
 *    contorno es uno, y una línea fina marca dónde se encuentran la losa y el muro);
 *  - lo visto más allá en línea fina, más fina cuanto más lejos; lo que está arriba del plano, en trazos;
 *  - la grilla de ejes (las guías o, si no hay, los ejes de muros y columnas) con su burbuja, en plantas, cortes y vistas;
 *  - cotas en cadena (entre ejes, del contorno y totales), niveles con signo, cortes marcados con su flecha;
 *  - la carpintería con su símbolo (vidrio en dos líneas y montantes), el vidrio y las sombras en las vistas, la
 *    escala humana (figuras y árboles) y los edificios vecinos en línea fina.
 */
import type { Proyecto, Muro } from '../engine/modelo';
import { corteInclinado, esInclinado } from '../engine/helice';
import { huecoEn, muroEn, rectangulos, tipoDe } from '../engine/modelo';
import { enPlanta } from '../engine/perfil';
import { carpinteriaDeNivel, plantaDeNivel, puntosSilueta, type Vertice } from '../engine/silueta';
import { discretizarCurva } from '../engine/curvas';
import { solidosEnAltura, prismasCalados } from '../engine/aberturas';
import { espesorLosaEn } from '../engine/losasTipo';
import { losasJuntas } from '../engine/losasJuntas';
import { tramoGiro } from '../engine/giroMuro';
import { contornoViga, enCota, enLaColumna, vigasDe, vigasEn, abacosDe, contornoForma, NOMBRE_TIPO_VIGA } from '../engine/entrepiso';
import { esColumna, formaColumna } from '../engine/renumerar';
import { tramosBaranda } from '../engine/barandas';
import { geometriaTecho } from '../engine/techo';
import { bandasFachada, calcularPaneleria, tramoEn } from '../engine/carpinteria';
import { union, diferencia, interseccion as interPol } from '../engine/poligonos';
import type { GuiaRecta } from '../engine/guias';
import { corteFachada } from './detalle';
import type { BarraExo } from './exoPlano';
import { ESCALAS_BASE, cajaDibujo, fm, nombreCorto, anchoTextoMm, type Dibujo, type Entidad, type P, type Relleno } from './dibujo';

type Ents = Entidad[];
export const rect = (x0: number, y0: number, x1: number, y1: number): P[] => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
export const nivelesOrden = (p: Proyecto) => p.niveles.map((n, i) => ({ n, i })).sort((a, b) => a.n.cota - b.n.cota);
export const zTope = (p: Proyecto) => Math.max(...p.niveles.map(n => n.cota));
export const zFondo = (p: Proyecto) => Math.min(...p.niveles.map(n => n.cota));
export const presente = (m: Muro, z: number, p: Proyecto) => z >= (m.zDesde ?? zFondo(p)) - 1e-6 && z <= (m.zHasta ?? zTope(p)) + 1e-6;
/** terminaciones sobre la losa y espesor dibujado de la platea (los mismos del corte de fachada) */
/**
 * TERM: lo que la losa queda por debajo del NPT en los dibujos. Es 0: el modelo 3D pone la cara de arriba de la losa en el
 * NPT y los cortes, vistas y cortes perspectivados tienen que coincidir con él. La terminación (contrapiso y solado) se
 * dibuja en el corte de fachada, con sus capas (detalle.ts).
 */
const TERM = 0, PLATEA = 1.0, MURO_SS = 0.25;
/** las losas que se dibujan: la de cada nivel y las de los pisos que junta un nivel (losasJuntas, como en el 3D) */
export function losasDibujo(p: Proyecto, desde = -Infinity): { n: Proyecto['niveles'][number]; i: number; z: number; pol: P[] }[] {
  const out = nivelesOrden(p).filter(x => !x.n.sinLosa && x.n.cota >= desde - 1e-6).map(({ n, i }) => ({ n, i, z: n.cota, pol: puntosSilueta(plantaDeNivel(p, i).silueta, 3) }));
  losasJuntas(p).filter(j => j.z >= desde - 1e-6).forEach(j => out.push({ n: p.niveles[j.i], i: j.i, z: j.z, pol: puntosSilueta(j.v, 3) }));
  return out.sort((a, b) => a.z - b.z);
}

/** la planta de un muro en una altura h sobre su piso (con sus vanos cortados si los atraviesa) */
export function plantaMuro(m: Muro, hSobrePiso: number): { pts: P[]; huecos?: P[][] }[] {
  if (tipoDe(m) === 'perfil' && !(m.receta && m.aberturas?.length)) { const pp = enPlanta(m); return [{ pts: discretizarCurva(pp.v), huecos: (pp.huecos ?? []).map(h => discretizarCurva(h)) }]; }
  return solidosEnAltura(m, hSobrePiso).map(pts => ({ pts }));
}

/** un corte general: el plano y = c («x»: se dibuja x a lo ancho, mirando hacia +y) o x = c («y»: mirando hacia −x) */
export interface CorteDef { eje: 'x' | 'y'; c: number; letra?: string }
/** los cortes por defecto: por los ejes x = 0 e y = 0 */
export const CORTES_POR_DEFECTO: CorteDef[] = [{ eje: 'x', c: 0 }, { eje: 'y', c: 0 }];
export interface OpcionesPlano {
  escala?: number;
  /** los cortes generales que se marcan en las plantas (con su letra) */
  cortes?: (CorteDef & { letra: string })[];
  /** cómo se rellena la estructura cortada: rayado de hormigón sobre gris (vacío) o relleno oscuro (poché) */
  relleno?: 'rayado' | 'macizo';
  /** las barras del exoesqueleto (del 3D) para dibujarlas en plantas, cortes y vistas */
  exo?: BarraExo[] | null;
}
const rellenoEst = (o: OpcionesPlano): Relleno => (o.relleno === 'macizo' ? 'macizo' : 'estructura');

// ------------------------------------------------------------------ geometría común
/** une polígonos que se tocan o se pisan: una sola pieza con un solo contorno */
export function unir(ps: { pts: P[]; huecos?: P[][] }[]): { pts: P[]; huecos: P[][] }[] {
  const ok = ps.filter(q => q.pts.length >= 3);
  if (!ok.length) return [];
  const g = ok.map(q => [q.pts.map(v => [v.x, v.y] as [number, number]), ...(q.huecos ?? []).map(h => h.map(v => [v.x, v.y] as [number, number]))]);
  const r = union(g[0], ...g.slice(1));
  if (!r) return ok.map(q => ({ pts: q.pts, huecos: q.huecos ?? [] }));
  const anillo = (a: [number, number][]) => a.slice(0, a.length > 1 && a[0][0] === a[a.length - 1][0] && a[0][1] === a[a.length - 1][1] ? -1 : undefined).map(([x, y]) => ({ x, y }));
  return r.map(poly => ({ pts: anillo(poly[0]), huecos: poly.slice(1).map(anillo) }));
}
const areaPol = (q: P[]) => q.reduce((s, a, i) => { const b = q[(i + 1) % q.length]; return s + a.x * b.y - b.x * a.y; }, 0) / 2;
/** el contorno corrido d hacia adentro (esquinas en inglete) */
export function haciaAdentro(q0: P[], d: number): P[] {
  const q = areaPol(q0) < 0 ? [...q0].reverse() : q0, n = q.length;
  const nor = (a: P, b: P) => { const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1; return { x: -dy / l, y: dx / l }; };   // normal hacia adentro (antihorario)
  return q.map((p, i) => {
    const n1 = nor(q[(i - 1 + n) % n], p), n2 = nor(p, q[(i + 1) % n]);
    let mx = n1.x + n2.x, my = n1.y + n2.y; const lm = Math.hypot(mx, my) || 1; mx /= lm; my /= lm;
    const cos = Math.max(0.33, mx * n1.x + my * n1.y);
    return { x: p.x + (mx * d) / cos, y: p.y + (my * d) / cos };
  });
}
export function dentro(q: P, pol: P[]): boolean {
  let c = false;
  for (let i = 0, j = pol.length - 1; i < pol.length; j = i++) { const a = pol[i], b = pol[j]; if ((a.y > q.y) !== (b.y > q.y) && q.x < ((b.x - a.x) * (q.y - a.y)) / (b.y - a.y) + a.x) c = !c; }
  return c;
}
const distSeg = (q: P, a: P, b: P) => { const dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(a.x + t * dx - q.x, a.y + t * dy - q.y); };
/** un punto adentro de la planta y lejos de muros y bordes (para el nivel o un texto) */
function puntoLibre(sil: P[], estorbos: P[][], prefer: P): P {
  const xs = sil.map(v => v.x), ys = sil.map(v => v.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  let mejor = prefer, dMejor = -Infinity;
  for (let i = 1; i < 12; i++) for (let j = 1; j < 12; j++) {
    const q = { x: x0 + ((x1 - x0) * i) / 12, y: y0 + ((y1 - y0) * j) / 12 };
    if (!dentro(q, sil)) continue;
    let d = Infinity;
    [sil, ...estorbos].forEach(pol => pol.forEach((a, k) => { d = Math.min(d, distSeg(q, a, pol[(k + 1) % pol.length])); }));
    const sc = Math.min(d, 3) - Math.hypot(q.x - prefer.x, q.y - prefer.y) * 0.05;
    if (sc > dMejor) { dMejor = sc; mejor = q; }
  }
  return mejor;
}

/** la planta tipo (el grupo más repetido sobre PB): es la del corte de fachada */
function esTipo(p: Proyecto, i: number): boolean {
  const g = gruposDePlantas(p).filter(x => p.niveles[x.i].cota > 0.5).sort((a, b) => b.niveles.length - a.niveles.length)[0];
  return !!g && g.niveles.includes(i);
}
/** dónde la recta x = 0 corta la fachada sur (la menor y) */
function cruceSur(sil: P[]): number | null {
  let y: number | null = null;
  sil.forEach((a, k) => { const b = sil[(k + 1) % sil.length]; if ((a.x <= 0) !== (b.x <= 0)) { const t = a.x / (a.x - b.x), yy = a.y + (b.y - a.y) * t; if (y === null || yy < y) y = yy; } });
  return y;
}

/** la superficie cubierta de una planta: la losa menos sus huecos (m²) */
export function superficieCubierta(p: Proyecto, i: number): number {
  const n = p.niveles[i]; if (n.sinLosa) return 0;
  const a = Math.abs(areaPol(puntosSilueta(plantaDeNivel(p, i).silueta, 3)));
  const h = (p.huecosLosa ?? []).filter(x => huecoEn(x, n.cota) && x.v.length >= 3).reduce((s2, x) => s2 + Math.abs(areaPol(x.v)), 0);
  return Math.max(0, a - h) * Math.max(1, n.pisos ?? 1);
}
/** los datos de la obra para la carátula: altura, pisos, superficie y estructura */
export function datosObra(p: Proyecto): string[] {
  const ord = nivelesOrden(p), sobre = ord.filter(x => x.n.cota > 1e-6), bajo = ord.filter(x => x.n.cota < -1e-6);
  const pisos = sobre.reduce((s2, x) => s2 + Math.max(1, x.n.pisos ?? 1), 0) - (sobre.length ? 1 : 0);
  const total = ord.reduce((s2, x) => s2 + superficieCubierta(p, x.i), 0);
  const out = [`Altura: ${fm(zTope(p))} m sobre la planta baja`, `Planta baja, ${pisos} pisos y azotea${bajo.length ? ` · ${bajo.length} subsuelo${bajo.length > 1 ? 's' : ''}` : ''}`, `Superficie cubierta total: ${fm(total)} m²`];
  out.push(`Estructura: núcleo y tabiques de hormigón armado${p.exo ? ' con exoesqueleto de acero' : ''}; platea de ${fm(p.fundacion.a1)} × ${fm(p.fundacion.b1)} m`);
  return out;
}

// ------------------------------------------------------------------ ejes
/** un eje de la grilla: «x» es la recta x = v (vertical en planta), «y» la recta y = v */
export interface Eje { dir: 'x' | 'y'; v: number; nombre: string }
const LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
/**
 * La grilla de ejes: las guías rectas a plomo con su nombre, o, si no hay guías, los ejes de los muros y columnas de
 * planta baja (las caras largas de un tabique dan un eje paralelo; una columna, los dos), agrupados a menos de 0,6 m
 * (hasta 12 por dirección). Los verticales se numeran 1, 2, 3… de izquierda a derecha y los horizontales A, B, C… de
 * abajo hacia arriba.
 */
export function ejesDe(p: Proyecto): Eje[] {
  const rectas = (p.guias ?? []).filter((g): g is GuiaRecta => g.t === 'recta' && g.hasta === undefined);
  const ver = rectas.filter(g => Math.abs(Math.cos((g.ang * Math.PI) / 180)) < 1e-6).sort((a, b) => a.p.x - b.p.x);
  const hor = rectas.filter(g => Math.abs(Math.sin((g.ang * Math.PI) / 180)) < 1e-6).sort((a, b) => a.p.y - b.p.y);
  if (ver.length + hor.length >= 2) return [...ver.map((g, k) => ({ dir: 'x' as const, v: g.p.x, nombre: g.eje ?? String(k + 1) })), ...hor.map((g, k) => ({ dir: 'y' as const, v: g.p.y, nombre: g.eje ?? LETRAS[k % LETRAS.length] }))];
  if (rayosDe(p).length) return [];   // grilla radial: van los rayos y los círculos (radialesPlanta), no ejes supuestos
  const z = Math.max(0, zFondo(p)) + 1.2, xs: number[] = [], ys: number[] = [];
  p.muros.filter(m => presente(m, z, p) && tipoDe(m) !== 'perfil').forEach(m => rectangulos(muroEn(m, z)).forEach(r => {
    if (r.ax <= r.ay * 1.5) xs.push(r.x);
    if (r.ay <= r.ax * 1.5) ys.push(r.y);
  }));
  const agrupar = (vs: number[]) => {
    let tol = 0.6, g: number[] = [];
    for (let k = 0; k < 8; k++, tol *= 1.6) {
      g = [];
      const ord = [...vs].sort((a, b) => a - b);
      let grupo: number[] = [];
      ord.forEach(v => { if (grupo.length && v - grupo[grupo.length - 1] > tol) { g.push(grupo.reduce((s, x) => s + x, 0) / grupo.length); grupo = []; } grupo.push(v); });
      if (grupo.length) g.push(grupo.reduce((s, x) => s + x, 0) / grupo.length);
      if (g.length <= 12) break;
    }
    return g.map(v => Math.round(v * 100) / 100);
  };
  return [...agrupar(xs).map((v, k) => ({ dir: 'x' as const, v, nombre: String(k + 1) })), ...agrupar(ys).map((v, k) => ({ dir: 'y' as const, v, nombre: LETRAS[k % LETRAS.length] }))];
}
/** los ejes radiales de la grilla (medias rectas desde el centro) */
const rayosDe = (p: Proyecto) => (p.guias ?? []).filter((g): g is GuiaRecta => g.t === 'recta' && g.hasta !== undefined && !!g.eje);
/** la grilla radial en planta: cada rayo con su burbuja afuera del dibujo y los círculos con la suya entre los dos primeros rayos */
function radialesPlanta(p: Proyecto, c: { x0: number; y0: number; x1: number; y1: number }, mm: number, d: number): Ents {
  const out: Ents = [], r = 3.5 * mm, rs = rayosDe(p); if (!rs.length) return out;
  const burbuja = (cc: { x: number; y: number }, s: string) => out.push({ t: 'circulo', c: cc, r, capa: 'ejes' }, { t: 'texto', p: { x: cc.x, y: cc.y - 1.1 * mm }, s, alto: 3, capa: 'textos', ancla: 'medio', negrita: true });
  const rad = (a: number) => (a * Math.PI) / 180, o = rs[0].p;
  const afuera = Math.max(...[[c.x0, c.y0], [c.x1, c.y0], [c.x1, c.y1], [c.x0, c.y1]].map(([x, y]) => Math.hypot(x - o.x, y - o.y)));
  rs.forEach(g => {
    // hasta afuera de la caja del dibujo, sin pasarse de la esquina más lejana
    const u = { x: Math.cos(rad(g.ang)), y: Math.sin(rad(g.ang)) };
    const tx = Math.abs(u.x) < 1e-9 ? Infinity : ((u.x > 0 ? c.x1 : c.x0) - g.p.x) / u.x, ty = Math.abs(u.y) < 1e-9 ? Infinity : ((u.y > 0 ? c.y1 : c.y0) - g.p.y) / u.y, L = Math.min(afuera, Math.max(0, Math.min(tx, ty))) + d;
    out.push({ t: 'linea', a: { x: g.p.x, y: g.p.y }, b: { x: g.p.x + u.x * L, y: g.p.y + u.y * L }, capa: 'ejes' });
    burbuja({ x: g.p.x + u.x * (L + r), y: g.p.y + u.y * (L + r) }, g.eje!);
  });
  const a0 = rs[0].ang, medio = rad(a0 + (rs.length > 1 ? ((((rs[1].ang - a0) % 360) + 360) % 360) / 2 : 30));
  (p.guias ?? []).forEach(g => { if (g.t !== 'circulo' || !g.eje) return; out.push({ t: 'circulo', c: { ...g.c }, r: g.r, capa: 'ejes' }); burbuja({ x: g.c.x + g.r * Math.cos(medio), y: g.c.y + g.r * Math.sin(medio) }, g.eje); });
  return out;
}
/** en qué fila va la burbuja de cada eje: si dos quedan a menos de un diámetro, la segunda baja una fila */
function filasBurbuja(vs: number[], r: number): number[] {
  const orden = vs.map((v, k) => ({ v, k })).sort((a, b) => a.v - b.v), fila = new Array(vs.length).fill(0);
  let ultimo = -Infinity, fUlt = 1;
  orden.forEach(({ v, k }) => { const f = v - ultimo < 2.3 * r && fUlt === 0 ? 1 : 0; fila[k] = f; fUlt = f; ultimo = v; });
  return fila;
}
/** los ejes en planta: la recta en trazo y punto y una burbuja en cada punta, afuera de todo («d»: a cuánto del dibujo) */
function ejesPlanta(es: Eje[], c: { x0: number; y0: number; x1: number; y1: number }, mm: number, d: number): Ents {
  const out: Ents = [], r = 3.5 * mm;
  (['x', 'y'] as const).forEach(dir => {
    const ee = es.filter(e => e.dir === dir), filas = filasBurbuja(ee.map(e => e.v), r);
    ee.forEach((e, j) => {
      const dd = d + filas[j] * 2.4 * r;
      const [a, b] = dir === 'x' ? [{ x: e.v, y: c.y0 - dd }, { x: e.v, y: c.y1 + dd }] : [{ x: c.x0 - dd, y: e.v }, { x: c.x1 + dd, y: e.v }];
      out.push({ t: 'linea', a, b, capa: 'ejes' });
      [a, b].forEach((q, k) => {
        const s = k === 0 ? -1 : 1, cc = dir === 'x' ? { x: q.x, y: q.y + s * r } : { x: q.x + s * r, y: q.y };
        out.push({ t: 'circulo', c: cc, r, capa: 'ejes' }, { t: 'texto', p: { x: cc.x, y: cc.y - 1.1 * mm }, s: e.nombre, alto: 3, capa: 'textos', ancla: 'medio', negrita: true });
      });
    });
  });
  return out;
}
/** los ejes en un corte (enteros) o una vista (solo abajo del terreno y arriba de la torre), con la burbuja abajo */
function ejesAlzado(ws: { w: number; nombre: string }[], zA: number, zB: number, mm: number, tramos?: [number, number][]): Ents {
  const out: Ents = [], r = 3.5 * mm, filas = filasBurbuja(ws.map(x => x.w), r);
  ws.forEach(({ w, nombre }, j) => {
    const z0 = zA - filas[j] * 2.4 * r;
    (tramos ?? [[zA, zB]]).forEach(([a, b], k) => out.push({ t: 'linea', a: { x: w, y: k === 0 ? z0 : a }, b: { x: w, y: b }, capa: 'ejes' }));
    out.push({ t: 'circulo', c: { x: w, y: z0 - r }, r, capa: 'ejes' }, { t: 'texto', p: { x: w, y: z0 - r - 1.1 * mm }, s: nombre, alto: 3, capa: 'textos', ancla: 'medio', negrita: true });
  });
  return out;
}

// ------------------------------------------------------------------ niveles y cotas de altura
/** qué niveles llevan su nombre en un corte o vista: PB, el de abajo, el de arriba, los cambios de planta y uno cada 5 */
function nivelesRotulados(p: Proyecto, cotas: number[], esc: number): Set<number> {
  const cambios = new Set(gruposDePlantas(p).map(g => p.niveles[g.i].cota));
  const top = cotas[cotas.length - 1], k0 = Math.max(0, cotas.findIndex(z => z >= -1e-6));
  const quiero = (z: number, k: number) => z === cotas[0] || z === top || Math.abs(z) < 1e-6 || cambios.has(z) || (k - k0) % 5 === 0;
  const out = new Set<number>(); let ult = -Infinity;
  cotas.forEach((z, k) => { const obligado = z === top || Math.abs(z) < 1e-6 || z === cotas[0]; if (quiero(z, k) && ((z - ult) * 1000 / esc >= 4.5 || obligado)) { out.add(z); ult = z; } });
  return out;
}
/** la cadena de cotas de altura: los pisos iguales seguidos van juntos («28 × 3,00 = 84,00»), y afuera la altura total */
function cotasAltura(cotas: number[], x: number, mm: number): Ents {
  const out: Ents = [];
  for (let k = 0; k + 1 < cotas.length;) {
    const h = cotas[k + 1] - cotas[k];
    let j = k + 1; while (j + 1 < cotas.length && Math.abs(cotas[j + 1] - cotas[j] - h) < 0.01) j++;
    const n = j - k, alto = cotas[j] - cotas[k];
    if (alto / mm >= 6) out.push({ t: 'cota', a: { x, y: cotas[k] }, b: { x, y: cotas[j] }, d: 0, capa: 'cotas', texto: n > 1 ? `${n} × ${fm(h)} = ${fm(alto)}` : fm(alto) });
    k = j;
  }
  if (cotas.length > 2) out.push({ t: 'cota', a: { x, y: cotas[0] }, b: { x, y: cotas[cotas.length - 1] }, d: -8 * mm, capa: 'cotas' });
  return out;
}

// ------------------------------------------------------------------ plantas
/** firma de lo que se ve en la planta de un nivel (para juntar los niveles iguales en una planta tipo) */
function firmaPlanta(p: Proyecto, i: number): string {
  const n = p.niveles[i], z = n.cota + 1.2;
  return JSON.stringify([plantaDeNivel(p, i).silueta, carpinteriaDeNivel(p, i)?.v ?? null, n.barandas ?? null, n.sinLosa ?? false,
    p.muros.filter(m => presente(m, z, p)).map(m => [m.id, muroEn(m, z).espesor, m.aberturas ?? null, ...(m.gira ? [tramoGiro(m, z)] : [])]),
    (p.huecosLosa ?? []).filter(h => huecoEn(h, n.cota)).map(h => h.id), vigasDe(p).filter(v => enCota(v, n.cota)).map(v => v.id)]);
}
/** los niveles agrupados: consecutivos con la misma planta van juntos («planta tipo») */
/**
 * Las plantas que se dibujan cuando hay muchas distintas (una torre curva cambia de planta en cada piso, como el
 * Gherkin): los subsuelos, la planta baja, la azotea y cinco pisos repartidos en altura. Con 10 o menos, todas.
 */
export function plantasRepresentativas(p: Proyecto, max = 10, intermedias = 5): ReturnType<typeof gruposDePlantas> {
  const gs = gruposDePlantas(p);
  if (gs.length <= max) return gs;
  const cota = (g: typeof gs[number]) => p.niveles[g.i]?.cota ?? 0;
  const bajo = gs.filter(g => cota(g) <= 1e-6), arriba = gs.filter(g => cota(g) > 1e-6).sort((a, b) => cota(a) - cota(b));
  const ult = arriba[arriba.length - 1], medio = arriba.slice(0, -1);
  const elegidas = new Set<number>();
  for (let k = 1; k <= intermedias; k++) { const j = Math.round((k * (medio.length - 1)) / (intermedias + 1)); if (medio[j]) elegidas.add(j); }
  return [...bajo, ...medio.filter((_, j) => elegidas.has(j)), ...(ult ? [ult] : [])];
}
/** el piso de referencia de una torre: el del medio de la planta tipo o, si no hay una que se repita, uno a media altura */
export function pisoDeReferencia(p: Proyecto): number {
  const gs = gruposDePlantas(p), gT = gs.find(g => /tipo/i.test(g.nombre) && !/cajón|transici/i.test(g.nombre) && g.niveles.length > 1) ?? [...gs].filter(g => g.niveles.length > 1).sort((a, b) => b.niveles.length - a.niveles.length)[0];
  if (gT) return gT.niveles[Math.floor(gT.niveles.length / 2)] ?? gT.i;
  const sobre = p.niveles.map((n, i) => ({ n, i })).filter(x => x.n.cota > 0 && !x.n.sinLosa).sort((a, b) => a.n.cota - b.n.cota);
  return sobre[Math.floor(sobre.length * 0.4)]?.i ?? 0;
}
export function gruposDePlantas(p: Proyecto): { i: number; niveles: number[]; nombre: string }[] {
  const ord = nivelesOrden(p);
  const out: { i: number; niveles: number[]; nombre: string; firma: string }[] = [];
  ord.forEach(({ n, i }) => {
    const f = firmaPlanta(p, i), u = out[out.length - 1];
    if (u && u.firma === f && n.cota > 0) u.niveles.push(i); else out.push({ i, niveles: [i], nombre: n.nombre, firma: f });
  });
  return out.map(g => {
    const a = p.niveles[g.niveles[0]], b = p.niveles[g.niveles[g.niveles.length - 1]];
    const nom = g.niveles.length > 1 ? `Planta tipo (${nombreCorto(a.nombre, 12)} a ${nombreCorto(b.nombre, 12)})` : Math.abs(a.cota) < 1e-6 ? 'Planta baja' : a.cota < 0 ? `Planta ${nombreCorto(a.nombre)}` : a === p.niveles.reduce((m, x) => (x.cota > m.cota ? x : m)) ? 'Planta de azotea' : `Planta ${nombreCorto(a.nombre)}`;
    return { i: g.i, niveles: g.niveles, nombre: nom };
  });
}
/** cadena de cotas de una lista de posiciones (en x a la cota y, o en y a la cota x) corrida «d» */
function cadena(vs: number[], fijo: number, dir: 'x' | 'y', d: number, minimo: number): Ents {
  const u = [...new Set(vs.map(v => Math.round(v * 100) / 100))].sort((a, b) => a - b), out: Ents = [];
  for (let k = 0; k + 1 < u.length; k++) {
    if (u[k + 1] - u[k] < minimo) continue;
    out.push(dir === 'x' ? { t: 'cota', a: { x: u[k], y: fijo }, b: { x: u[k + 1], y: fijo }, d, capa: 'cotas' } : { t: 'cota', a: { x: fijo, y: u[k + 1] }, b: { x: fijo, y: u[k] }, d, capa: 'cotas' });
  }
  return out;
}
/**
 * Las letras de los cortes: las que siguen a las de los ejes (si los ejes van de A a D, los cortes son E-E, F-F…), así
 * un corte nunca tiene la letra de un eje y no se confunden (los ejes llevan letras en un sentido y números en el otro).
 */
export function letrasCorte(p: Proyecto, n: number): string[] {
  const usadas = new Set(ejesDe(p).map(e => e.nombre));
  const libres = LETRAS.split('').filter(l => !usadas.has(l));
  const k0 = Math.max(0, ...ejesDe(p).filter(e => e.dir === 'y').map(e => LETRAS.indexOf(e.nombre) + 1));
  const despues = libres.filter(l => LETRAS.indexOf(l) >= k0);
  return Array.from({ length: n }, (_, k) => (despues[k] ?? libres[k] ?? `C${k + 1}`));
}
/** los cortes con su letra (los pedidos o los de siempre) */
export function cortesConLetra(p: Proyecto, cs: CorteDef[] = CORTES_POR_DEFECTO): (CorteDef & { letra: string })[] {
  const ls = letrasCorte(p, cs.length);
  return cs.map((c, k) => ({ ...c, letra: c.letra || ls[k] }));
}
/** las marcas de los cortes: la traza en trazo y punto, los extremos gruesos con la flecha de hacia dónde se mira y la letra */
function marcasCorte(c: { x0: number; y0: number; x1: number; y1: number }, mm: number, d: number, cortes: (CorteDef & { letra: string })[]): Ents {
  const out: Ents = [], L = 8 * mm, fl = 3 * mm;
  cortes.forEach(({ letra, eje, c: pos }) => {
    const mira = eje === 'x' ? { x: 0, y: 1 } : { x: -1, y: 0 };
    const [a, b] = eje === 'x' ? [{ x: c.x0 - d, y: pos }, { x: c.x1 + d, y: pos }] : [{ x: pos, y: c.y0 - d }, { x: pos, y: c.y1 + d }];
    out.push({ t: 'linea', a, b, capa: 'ejes' });
    [a, b].forEach((q, k) => {
      const t = eje === 'x' ? { x: k === 0 ? 1 : -1, y: 0 } : { x: 0, y: k === 0 ? 1 : -1 };
      const r = { x: q.x + t.x * L, y: q.y + t.y * L };
      out.push({ t: 'linea', a: q, b: r, capa: 'corte' });
      // la flecha: un triángulo lleno que sale del extremo hacia donde se mira
      const base = { x: q.x + t.x * L * 0.35, y: q.y + t.y * L * 0.35 };
      out.push({ t: 'area', pts: [{ x: base.x - t.x * fl * 0.5, y: base.y - t.y * fl * 0.5 }, { x: base.x + t.x * fl * 0.5, y: base.y + t.y * fl * 0.5 }, { x: base.x + mira.x * fl * 1.6, y: base.y + mira.y * fl * 1.6 }], relleno: 'metal', capa: 'corte', borde: false });
      out.push({ t: 'texto', p: { x: q.x - t.x * 3 * mm + mira.x * 3 * mm, y: q.y - t.y * 3 * mm + mira.y * 3 * mm - 1.6 * mm }, s: letra, alto: 4.5, capa: 'textos', ancla: 'medio', negrita: true });
    });
  });
  return out;
}

export function plantaArq(p: Proyecto, i: number, titulo?: string, o: OpcionesPlano = {}): Dibujo {
  const n = p.niveles[i], z = n.cota, hc = 1.2, zc = z + hc, esc = o.escala ?? 100, mm = esc / 1000;
  const E: Ents = [];
  const sil = puntosSilueta(plantaDeNivel(p, i).silueta, 3);
  const arriba = p.niveles.filter(x => x.cota > z + 1e-6).sort((a, b) => a.cota - b.cota)[0];
  // edificios vecinos (en la planta baja y las de abajo), en línea fina
  if (z <= 1e-6) (p.contexto?.edificios ?? []).forEach(v => { if (v.v.length >= 3) E.push({ t: 'poli', pts: v.v, cerrada: true, capa: 'lejos' }, { t: 'texto', p: v.v.reduce((s, q) => ({ x: s.x + q.x / v.v.length, y: s.y + q.y / v.v.length }), { x: 0, y: 0 }), s: v.nombre || 'Lindero', alto: 2.2, capa: 'textos', ancla: 'medio' }); });
  // la losa de arriba si vuela más (en trazos)
  if (arriba) {
    const ia = p.niveles.indexOf(arriba), sa = puntosSilueta(plantaDeNivel(p, ia).silueta, 3);
    if (JSON.stringify(sa) !== JSON.stringify(sil)) E.push({ t: 'poli', pts: sa, cerrada: true, capa: 'oculto' });
  }
  // huecos de losa: el contorno y la cruz (vacío), con su nombre
  (p.huecosLosa ?? []).filter(h => huecoEn(h, z) && h.v.length >= 3).forEach(h => {
    const pts = h.v.map(q => ({ x: q.x, y: q.y }));
    E.push({ t: 'poli', pts, cerrada: true, capa: 'vista' }, { t: 'linea', a: pts[0], b: pts[2 % pts.length], capa: 'lejos' }, { t: 'linea', a: pts[1], b: pts[3 % pts.length], capa: 'lejos' });
    const c = pts.reduce((s, q) => ({ x: s.x + q.x / pts.length, y: s.y + q.y / pts.length }), { x: 0, y: 0 });
    E.push({ t: 'texto', p: { x: c.x, y: c.y + 1.5 * mm }, s: h.tipo === 'ascensor' ? 'ASCENSOR' : h.tipo === 'pleno' ? 'PLENO' : (h.nombre || 'VACÍO').toUpperCase(), alto: 2.2, capa: 'textos', ancla: 'medio' });
  });
  // la carpintería: el vidrio en dos líneas (cara de afuera y de adentro del marco) y los montantes como cuadritos
  const carp = carpinteriaDeNivel(p, i)?.v;
  if (carp && carp.length >= 3) {
    let c = puntosSilueta(carp as Vertice[], 3);
    const prof = Math.max(0.05, p.paneleria?.marco?.prof ?? 0.08);
    // al ras del borde de la losa se taparía con el borde: se dibuja apenas adentro (6 cm), como se ve en planta
    if (c.every(q => sil.some((a, k) => distSeg(q, a, sil[(k + 1) % sil.length]) < 0.05))) c = haciaAdentro(c, 0.06);
    E.push({ t: 'poli', pts: c, cerrada: true, capa: 'carpinteria' }, { t: 'poli', pts: haciaAdentro(c, prof), cerrada: true, capa: 'carpinteria' });
    try {
      const pn = p.paneleria && p.paneleria.modulo > 0 ? p.paneleria : { modulo: 1.5 };
      const r = calcularPaneleria(bandasFachada(p).filter(b => b.z0 <= zc && b.z1 >= zc), pn), a0 = Math.max(0.05, p.paneleria?.marco?.cara ?? 0.06) / 2;
      const vistos = new Set<string>();
      r.montantes.forEach(([a]) => { const k = `${a.x.toFixed(2)},${a.y.toFixed(2)}`; if (vistos.has(k)) return; vistos.add(k); E.push({ t: 'area', pts: rect(a.x - a0, a.y - a0, a.x + a0, a.y + a0), relleno: 'metal', capa: 'carpinteria', borde: false }); });
    } catch { /* sin panelería: solo el vidrio */ }
  }
  // vigas de la losa de arriba (están arriba del plano de corte): en trazos
  if (arriba) vigasEn(p, arriba.cota).forEach(v => E.push({ t: 'poli', pts: contornoViga(v), cerrada: true, capa: 'oculto' }));
  tramosBaranda(plantaDeNivel(p, i).silueta, n.barandas).forEach(t => E.push({ t: 'poli', pts: t.puntos, cerrada: t.cerrado, capa: n.barandas?.tipo === 'hormigon' ? 'contorno' : 'vista' }));
  // muros y columnas cortados a 1,20 m: una sola pieza por grupo que se toca, rayada como hormigón, contorno grueso
  const cortados = p.muros.filter(m => presente(m, zc, p)).flatMap(m => plantaMuro(muroEn(m, zc), hc));
  unir(cortados).forEach(s => E.push({ t: 'area', pts: s.pts, huecos: s.huecos, relleno: rellenoEst(o), capa: 'corte' }));
  // el núcleo con su nombre (un tubo: ascensores, escaleras y plenos adentro)
  p.muros.filter(m => presente(m, zc, p) && tipoDe(m) === 'tubo-rect' && !tramoGiro(m, zc)).forEach(m => {
    const caja = rect(m.x - m.largo / 2, m.y - (m.ladoY ?? m.largo) / 2, m.x + m.largo / 2, m.y + (m.ladoY ?? m.largo) / 2);
    const tieneHuecos = (p.huecosLosa ?? []).some(h => huecoEn(h, z) && h.v.length && dentro(h.v[0], caja));
    if (!tieneHuecos) E.push({ t: 'texto', p: { x: m.x, y: m.y + 1.2 * mm }, s: 'NÚCLEO', alto: 2.5, capa: 'textos', ancla: 'medio', negrita: true }, { t: 'texto', p: { x: m.x, y: m.y - 3 * mm }, s: 'circulación vertical', alto: 1.9, capa: 'textos', ancla: 'medio' });
  });
  // el borde de la losa por encima de los muros: marca dónde termina la losa (también donde un muro sale de ella)
  if (!n.sinLosa) E.push({ t: 'poli', pts: sil, cerrada: true, capa: 'contorno' });
  // el exoesqueleto cortado a 1,20 m: la sección de cada barra que pasa por el plano
  (o.exo ?? []).forEach(b => {
    if ((b.a.z - zc) * (b.b.z - zc) > 0 || Math.abs(b.b.z - b.a.z) < 1e-6) return;
    const t = (zc - b.a.z) / (b.b.z - b.a.z), x = b.a.x + (b.b.x - b.a.x) * t, y = b.a.y + (b.b.y - b.a.y) * t, r = Math.max(b.r, 0.08);
    E.push({ t: 'area', pts: rect(x - r, y - r, x + r, y + r), relleno: 'metal', capa: 'corte' });
  });
  // cotas: entre ejes y totales (abajo y a la izquierda), del contorno (arriba y a la derecha)
  const c0 = cajaDibujo({ titulo: '', entidades: E });
  const es = ejesDe(p), ex = es.filter(e => e.dir === 'x').map(e => e.v), ey = es.filter(e => e.dir === 'y').map(e => e.v);
  const d1 = 7 * mm, d2 = 14 * mm;
  if (ex.length >= 2) E.push(...cadena([c0.x0, ...ex, c0.x1], c0.y0, 'x', -d1, 0.3));
  if (ey.length >= 2) E.push(...cadena([c0.y0, ...ey, c0.y1], c0.x0, 'y', -d1, 0.3));
  E.push({ t: 'cota', a: { x: c0.x0, y: c0.y0 }, b: { x: c0.x1, y: c0.y0 }, d: -d2, capa: 'cotas' }, { t: 'cota', a: { x: c0.x0, y: c0.y1 }, b: { x: c0.x0, y: c0.y0 }, d: -d2, capa: 'cotas' });
  const vx = sil.map(v => v.x), vy = sil.map(v => v.y);
  if (new Set(vx.map(v => v.toFixed(2))).size > 2 && sil.length <= 40) E.push(...cadena(vx, c0.y1, 'x', -d1, 0.3));
  if (new Set(vy.map(v => v.toFixed(2))).size > 2 && sil.length <= 40) E.push(...cadena(vy, c0.x1, 'y', d1, 0.3));
  // el retiro de la carpintería en la fachada sur (si se retira)
  const tr = tramoEn(p, z), ret = tr?.modo === 'losa' ? Math.max(0, tr.retiro ?? p.carpinteriaRetiro ?? 0) : 0;
  if (ret > 0.04 && carp) E.push({ t: 'cota', a: { x: (c0.x0 + c0.x1) / 2 + 2, y: c0.y0 }, b: { x: (c0.x0 + c0.x1) / 2 + 2, y: c0.y0 + ret }, d: 0, capa: 'cotas', texto: fm(ret) });
  E.push(...ejesPlanta(es, c0, mm, 22 * mm), ...radialesPlanta(p, c0, mm, 22 * mm));
  E.push(...marcasCorte(c0, mm, 26 * mm, o.cortes ?? cortesConLetra(p)));
  // dónde pasa el corte de fachada (en la planta tipo): una traza corta en la fachada sur y su burbuja «CF»
  if (esTipo(p, i)) {
    const ySur = cruceSur(sil);
    if (ySur !== null) {
      const r = 3.5 * mm;
      E.push({ t: 'linea', a: { x: 0, y: ySur - 4 * mm }, b: { x: 0, y: ySur + 6 * mm }, capa: 'corte' });
      E.push({ t: 'circulo', c: { x: 0, y: ySur - 4 * mm - r }, r, capa: 'textos' }, { t: 'texto', p: { x: 0, y: ySur - 4 * mm - r - 1.1 * mm }, s: 'CF', alto: 2.6, capa: 'textos', ancla: 'medio', negrita: true });
    }
  }
  // planta baja: la vereda, la línea municipal, el acceso y el nivel de vereda (ubicación de referencia)
  if (Math.abs(z) < 1e-6 && !n.sinLosa) {
    const ver = haciaAdentro(sil, -3), ys = sil.map(v => v.y), ySur = Math.min(...ys), xs = sil.map(v => v.x);
    E.push({ t: 'poli', pts: ver, cerrada: true, capa: 'lejos' }, { t: 'texto', p: { x: (Math.min(...xs) + Math.max(...xs)) / 2 + 5, y: ySur - 1.6 }, s: 'VEREDA', alto: 2.2, capa: 'textos', ancla: 'medio' });
    E.push({ t: 'linea', a: { x: Math.min(...xs) - 6, y: ySur - 3 }, b: { x: Math.max(...xs) + 6, y: ySur - 3 }, capa: 'ejes' }, { t: 'texto', p: { x: Math.min(...xs) - 6, y: ySur - 3 + 1.2 * mm }, s: 'L.M.', alto: 2.5, capa: 'textos', negrita: true });
    const xa = (Math.min(...xs) + Math.max(...xs)) / 2 - 3, f = 2.5 * mm;
    E.push({ t: 'area', pts: [{ x: xa, y: ySur - 0.15 }, { x: xa - f, y: ySur - 0.15 - 1.8 * f }, { x: xa + f, y: ySur - 0.15 - 1.8 * f }], relleno: 'metal', capa: 'vista', borde: false }, { t: 'texto', p: { x: xa, y: ySur - 0.3 - 1.8 * f - 3 * mm }, s: 'ACCESO', alto: 2.5, capa: 'textos', ancla: 'medio', negrita: true });
    E.push({ t: 'nivel', p: { x: Math.max(...xs) + 1, y: ySur - 1.5 }, valor: -0.12, capa: 'cotas', nombre: 'vereda' });
  }
  // el nivel del piso terminado, adentro de la planta, en un lugar libre
  const q = puntoLibre(sil, cortados.map(s => s.pts), { x: c0.x0 + (c0.x1 - c0.x0) * 0.2, y: c0.y0 + (c0.y1 - c0.y0) * 0.2 });
  E.push({ t: 'nivel', p: q, valor: z, capa: 'cotas', nombre: 'NPT' });
  const sup = superficieCubierta(p, i), nPl = gruposDePlantas(p).find(g => g.niveles.includes(i))?.niveles.length ?? 1;
  const supTxt = sup > 0 ? ` · superficie cubierta ${fm(sup)} m²${nPl > 1 ? ` por planta (${nPl} plantas: ${fm(sup * nPl)} m²)` : ''}` : '';
  return { titulo: titulo ?? `Planta ${n.nombre}`, sub: `Nivel ${fm(z)} m · corte a 1,20 m${supTxt}`, entidades: E, escala: esc, norte: 90, clase: 'planta' };
}

// ------------------------------------------------------------------ cortes
export type EjeCorteArq = 'x' | 'y';
/** corte por el plano y = c («x»: se dibuja x a lo ancho, mirando hacia +y) o x = c («y»: y a lo ancho, mirando hacia −x) */
export function corteArq(p: Proyecto, eje: EjeCorteArq, c: number, titulo: string, o: OpcionesPlano = {}): Dibujo {
  const esc = o.escala ?? 100, mm = esc / 1000;
  const u = (q: P) => (eje === 'x' ? q.y : q.x), w = (q: P) => (eje === 'x' ? q.x : -q.y);
  const E: Ents = [];
  const cruces = (pol: P[]): number[] => {
    const out: number[] = [];
    for (let k = 0; k < pol.length; k++) { const a = pol[k], b = pol[(k + 1) % pol.length], ua = u(a) - c, ub = u(b) - c; if ((ua < 0) !== (ub < 0)) out.push(w(a) + (w(b) - w(a)) * (ua / (ua - ub))); }
    return out.sort((x, y) => x - y);
  };
  const ord = nivelesOrden(p), top = zTope(p), fondo = zFondo(p), hayS = fondo < -0.5;
  let w0 = Infinity, w1 = -Infinity;
  // 1 · lo visto más allá del plano: el borde de cada losa y la carpintería, en línea fina
  losasDibujo(p).forEach(({ z, pol }) => {
    const ws = pol.filter(q => u(q) >= c - 1e-6).map(w);
    if (!ws.length) return;
    const a = Math.min(...ws), b = Math.max(...ws), e = espesorLosaEn(p, z);
    w0 = Math.min(w0, a); w1 = Math.max(w1, b);
    E.push({ t: 'poli', pts: rect(a, z - TERM - e, b, z - TERM), cerrada: true, capa: 'lejos' });
  });
  const bandas = bandasFachada(p);
  bandas.forEach(bd => {
    const ws = [...bd.a, ...bd.b].filter(q => u(q) >= c - 1e-6).map(w);
    if (!ws.length) return;
    const a = Math.min(...ws), b = Math.max(...ws);
    E.push({ t: 'linea', a: { x: a, y: bd.z0 }, b: { x: a, y: bd.z1 }, capa: 'lejos' }, { t: 'linea', a: { x: b, y: bd.z0 }, b: { x: b, y: bd.z1 }, capa: 'lejos' });
  });
  // el exo más allá del plano (en tubos finos) y el que el plano corta (su sección, en negro)
  const exoCortado: Ents = [];
  (o.exo ?? []).forEach(b => {
    const ua = u(b.a) - c, ub = u(b.b) - c, r = Math.max(b.r, 0.08);
    if (ua > 0 && ub > 0) {
      const A = { x: w(b.a), y: b.a.z }, B = { x: w(b.b), y: b.b.z }, L = Math.hypot(B.x - A.x, B.y - A.y) || 1, nx = (-(B.y - A.y) / L) * r, ny = ((B.x - A.x) / L) * r;
      E.push({ t: 'area', pts: [{ x: A.x + nx, y: A.y + ny }, { x: B.x + nx, y: B.y + ny }, { x: B.x - nx, y: B.y - ny }, { x: A.x - nx, y: A.y - ny }], relleno: 'claro', capa: 'vista' });
    } else if ((ua < 0) !== (ub < 0)) {
      const t = ua / (ua - ub), x = w(b.a) + (w(b.b) - w(b.a)) * t, z = b.a.z + (b.b.z - b.a.z) * t;
      exoCortado.push({ t: 'area', pts: rect(x - r, z - r, x + r, z + r), relleno: 'metal', capa: 'corte' });
    }
  });
  // 2 · lo cortado: losas, vigas, muros, muros de contención y platea, unidos en una sola pieza de hormigón
  const piezas: P[][] = [], losas: P[][] = [];
  losasDibujo(p).forEach(({ n, z, pol }) => {
    const xs = cruces(pol), e = espesorLosaEn(p, z), zs = z - TERM;
    for (let k = 0; k + 1 < xs.length; k += 2) { const r = rect(xs[k], zs - e, xs[k + 1], zs); piezas.push(r); losas.push(r); }
    vigasEn(p, z).filter(v => v.tipo !== 'plana').forEach(v => {
      const vs = cruces(contornoViga(v));
      for (let k = 0; k + 1 < vs.length; k += 2) piezas.push(v.tipo === 'invertida' ? rect(vs[k], zs - e, vs[k + 1], zs - e + v.alto) : rect(vs[k], zs - v.alto, vs[k + 1], zs));
    });
    // el muro de contención en el borde de cada subsuelo
    if (z === n.cota && n.cota < -0.5 && xs.length >= 2) { piezas.push(rect(xs[0] - MURO_SS, fondo - TERM, xs[0], 0 - TERM)); piezas.push(rect(xs[xs.length - 1], fondo - TERM, xs[xs.length - 1] + MURO_SS, 0 - TERM)); }
  });
  const cotas = [...new Set(ord.map(x => x.n.cota))].sort((a, b) => a - b);
  p.muros.forEach(m => {
    const z0 = Math.max(fondo, m.zDesde ?? fondo), z1 = Math.min(top, m.zHasta ?? top);
    const pisos = [z0, ...cotas.filter(z => z > z0 + 1e-6 && z < z1 - 1e-6), z1];
    // en hélice: inclinada de losa a losa
    if (esInclinado(m)) {
      for (let k = 0; k + 1 < pisos.length; k++) corteInclinado(m, pisos[k], pisos[k + 1], cruces).forEach(t => piezas.push([{ x: t.a0, y: t.z0 - TERM }, { x: t.b0, y: t.z0 - TERM }, { x: t.b1, y: t.z1 - TERM }, { x: t.a1, y: t.z1 - TERM }]));
      return;
    }
    for (let k = 0; k + 1 < pisos.length; k++) {
      const za = pisos[k], zb = pisos[k + 1], mm2 = muroEn(m, (za + zb) / 2);
      const trozos = mm2.aberturas?.length && za >= 0 ? prismasCalados(mm2, za, zb) : null;
      const ps = trozos?.length ? trozos.map(t => ({ pol: t.pol, za: t.za, zb: t.zb }))
        : (tipoDe(mm2) === 'perfil' ? [discretizarCurva(enPlanta(mm2).v)] : rectangulos(mm2).map(r => rect(r.x - r.ax / 2, r.y - r.ay / 2, r.x + r.ax / 2, r.y + r.ay / 2))).map(pol => ({ pol, za, zb }));
      // (los muros van del fondo de la losa de abajo al fondo de la de arriba: se tocan con las losas)
      ps.forEach(pz => { const xs = cruces(pz.pol); for (let q = 0; q + 1 < xs.length; q += 2) piezas.push(rect(xs[q], pz.za - TERM, xs[q + 1], pz.zb - TERM)); });
    }
  });
  // la platea (b1 o a1 del proyecto) debajo de todo
  const fu = p.fundacion, semi = eje === 'x' ? fu.a1 / 2 : fu.b1 / 2, zPl = fondo - TERM;
  piezas.push(rect(-semi, zPl - PLATEA, semi, zPl));
  if (!isFinite(w0)) { w0 = -10; w1 = 10; }
  const wIzq = Math.min(w0 - (hayS ? MURO_SS : 0), -semi), wDer = Math.max(w1 + (hayS ? MURO_SS : 0), semi);
  // 3 · el terreno: rayado a los dos lados hasta el fondo de la platea y debajo de ella
  const ext = 30 * mm, zT = zPl - PLATEA - 1.0;
  E.push({ t: 'area', pts: rect(w0 - ext - 4, zT, wIzq, 0), relleno: 'tierra', capa: 'rayado', borde: false });
  E.push({ t: 'area', pts: rect(wDer, zT, w1 + ext + 4, 0), relleno: 'tierra', capa: 'rayado', borde: false });
  E.push({ t: 'area', pts: rect(wIzq, zT, wDer, zPl - PLATEA), relleno: 'tierra', capa: 'rayado', borde: false });
  unir(piezas.map(pts => ({ pts }))).forEach(s => E.push({ t: 'area', pts: s.pts, huecos: s.huecos, relleno: rellenoEst(o), capa: 'corte' }));
  // dónde se encuentran losa y muro: el borde de cada losa en línea fina por encima del rayado
  losas.forEach(r => E.push({ t: 'poli', pts: r, cerrada: true, capa: 'vista' }));
  // la carpintería cortada en el borde de cada losa (el vidrio, de losa a losa)
  bandas.forEach(bd => {
    const xa = cruces(bd.a.map(q => ({ x: q.x, y: q.y }))), xb = cruces(bd.b.map(q => ({ x: q.x, y: q.y })));
    if (xa.length && xa.length === xb.length) xa.forEach((x, k) => E.push({ t: 'linea', a: { x, y: bd.z0 }, b: { x: xb[k], y: bd.z1 }, capa: 'contorno' }));
  });
  E.push(...exoCortado);
  // techo de remate: su corte por el plano
  if (p.techo && p.techo.tipo !== 'plano') {
    const iTop = p.niveles.findIndex(n => n.cota === top), g = geometriaTecho(puntosSilueta(carpinteriaDeNivel(p, iTop)?.v ?? plantaDeNivel(p, iTop).silueta, 2), p.techo);
    g.caras.forEach(tr => {
      const seg: P[] = [];
      for (let k = 0; k < 3; k++) { const a = tr[k], b = tr[(k + 1) % 3], ua = u(a) - c, ub = u(b) - c; if ((ua < 0) !== (ub < 0)) { const t = ua / (ua - ub); seg.push({ x: w(a) + (w(b) - w(a)) * t, y: top + a.z + (b.z - a.z) * t }); } }
      if (seg.length === 2) E.push({ t: 'linea', a: seg[0], b: seg[1], capa: 'corte' });
    });
  }
  E.push({ t: 'linea', a: { x: w0 - ext - 4, y: 0 }, b: { x: w1 + ext + 4, y: 0 }, capa: 'terreno' });
  // en el corte por x = 0 la fachada sur está a la derecha: el recuadro del corte de fachada sobre el piso tipo
  if (eje === 'y' && Math.abs(c) < 1e-6) {
    const gT = gruposDePlantas(p).filter(x => p.niveles[x.i].cota > 0.5).sort((a, b) => b.niveles.length - a.niveles.length)[0];
    const iT = gT?.i, ySur = iT !== undefined ? cruceSur(puntosSilueta(plantaDeNivel(p, iT).silueta, 3)) : null;
    if (iT !== undefined && ySur !== null) {
      const wS = -ySur, zT0 = p.niveles[iT].cota, r = 3.5 * mm;
      E.push({ t: 'poli', pts: rect(wS - 2.4, zT0 - 1, wS + 1.2, zT0 + 4), cerrada: true, capa: 'oculto' });
      E.push({ t: 'circulo', c: { x: wS + 1.2 + r + 1 * mm, y: zT0 + 4 }, r, capa: 'textos' }, { t: 'texto', p: { x: wS + 1.2 + r + 1 * mm, y: zT0 + 4 - 1.1 * mm }, s: 'CF', alto: 2.6, capa: 'textos', ancla: 'medio', negrita: true });
    }
  }
  // 4 · ejes, niveles y cotas de altura
  const es = ejesDe(p).filter(e => e.dir === (eje === 'x' ? 'x' : 'y')).map(e => ({ w: eje === 'x' ? e.v : -e.v, nombre: e.nombre }));
  E.push(...ejesAlzado(es, zT - 1, top + 3, mm));
  const xn = w0 - ext - 2, rot = nivelesRotulados(p, cotas, esc);
  ord.forEach(({ n }) => { if (rot.has(n.cota)) E.push({ t: 'nivel', p: { x: xn, y: n.cota }, valor: n.cota, capa: 'cotas', lado: 'izq', nombre: nombreCorto(n.nombre, 14) }); });
  E.push(...cotasAltura(cotas, w1 + ext + 2, mm));
  return { titulo, sub: eje === 'x' ? `Plano y = ${fm(c)} m, mirando hacia +y` : `Plano x = ${fm(c)} m, mirando hacia −x`, entidades: E, escala: esc, norte: null, clase: 'corte', ref: 0 };
}

// ------------------------------------------------------------------ vistas (fachadas)
export type Lado = 'sur' | 'norte' | 'este' | 'oeste';
export const NOMBRE_LADO: Record<Lado, string> = { sur: 'Vista sur (frente, hacia +y)', norte: 'Vista norte (contrafrente)', este: 'Vista este (lateral derecho)', oeste: 'Vista oeste (lateral izquierdo)' };
/** una figura humana de 1,75 m parada en x (escala humana) */
function figura(x: number): Ents {
  const pts = (q: [number, number][]) => q.map(([a, b]) => ({ x: x + a, y: b }));
  return [{ t: 'circulo', c: { x, y: 1.62 }, r: 0.12, capa: 'lejos' },
    { t: 'poli', pts: pts([[-0.22, 1.42], [-0.2, 0.85], [-0.12, 0], [0, 0.82], [0.12, 0], [0.2, 0.85], [0.22, 1.42], [0, 1.48], [-0.22, 1.42]]), cerrada: true, capa: 'lejos' }];
}
/** un árbol de «h» m de alto en x */
function arbol(x: number, h = 7): Ents {
  const r = h * 0.3, c = { x, y: h - r };
  return [{ t: 'linea', a: { x, y: 0 }, b: { x, y: h - 2 * r * 0.8 }, capa: 'lejos' }, { t: 'circulo', c, r, capa: 'lejos' }, { t: 'circulo', c: { x: x - r * 0.35, y: c.y + r * 0.2 }, r: r * 0.55, capa: 'lejos' }];
}
/**
 * Un paño que se ve desde un lado aunque esté detrás del medio de la torre: el de una cara inclinada (una corona) que sube
 * y se aleja del que mira. (hx, hy) apunta al observador.
 */
export function inclinadoVisible(q: { x: number; y: number; z: number }[], hx: number, hy: number): boolean {
  const n = normalInclinada(q); return !!n && n.x * hx + n.y * hy > 0.1;
}
/** la normal hacia arriba de un paño inclinado (ni vertical ni horizontal); null si no lo es */
export function normalInclinada(q: { x: number; y: number; z: number }[]): { x: number; y: number; z: number } | null {
  if (q.length < 3) return null;
  const [a, b, c] = [q[0], q[1], q[q.length - 1]], ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z, vx = c.x - a.x, vy = c.y - a.y, vz = c.z - a.z;
  let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const L = Math.hypot(nx, ny, nz) || 1, s = nz < 0 ? -1 : 1; nx *= s / L; ny *= s / L; nz *= s / L;
  return nz > 0.12 && nz < 0.995 ? { x: nx, y: ny, z: nz } : null;
}
/** la fachada vista desde un lado (sur: el observador en −y, mirando hacia +y, con x a la derecha) */
export function vistaArq(p: Proyecto, lado: Lado, o: OpcionesPlano = {}): Dibujo {
  const esc = o.escala ?? 100, mm = esc / 1000;
  // w: lo que va a la derecha; h: dirección hacia el observador (en planta)
  const cfg = { sur: { w: (q: P) => q.x, hx: 0, hy: -1 }, norte: { w: (q: P) => -q.x, hx: 0, hy: 1 }, este: { w: (q: P) => q.y, hx: 1, hy: 0 }, oeste: { w: (q: P) => -q.y, hx: -1, hy: 0 } }[lado];
  const prof = (q: P) => q.x * cfg.hx + q.y * cfg.hy;          // más grande = más cerca del observador
  const E: Ents = [], ord = nivelesOrden(p).filter(x => x.n.cota >= -1e-6 && !x.n.sinLosa), top = zTope(p);
  // edificios vecinos detrás (línea muy fina)
  (p.contexto?.edificios ?? []).forEach(v => { if (v.v.length < 3) return; const ws = v.v.map(cfg.w); E.push({ t: 'poli', pts: rect(Math.min(...ws), 0, Math.max(...ws), Math.max(v.altura, ...(v.retiros ?? []).map(r => r.altura))), cerrada: true, capa: 'lejos' }); });
  // las bandas de cada losa: su ancho visto y qué tan cerca está su cara de adelante
  const bandasLosa = losasDibujo(p, 0).map(({ z, pol }) => {
    const ws = pol.map(cfg.w), e = espesorLosaEn(p, z);
    return { a: Math.min(...ws), b: Math.max(...ws), z0: z - TERM - e, z1: z, d: Math.max(...pol.map(prof)) };
  });
  const dMax = Math.max(...bandasLosa.map(b => b.d), 0), dMin = Math.min(...bandasLosa.map(b => b.d), 0);
  const capaProf = (d: number) => (d >= dMax - 0.6 ? 'contorno' : d >= dMax - Math.max(2, (dMax - dMin) / 2) ? 'vista' : 'lejos') as 'contorno' | 'vista' | 'lejos';
  let w0 = Infinity, w1 = -Infinity;
  bandasLosa.forEach(b => { w0 = Math.min(w0, b.a); w1 = Math.max(w1, b.b); });
  // la carpintería: el vidrio (gris muy claro), las sombras de las losas que vuelan y la panelería que mira al observador
  const bandas = bandasFachada(p);
  const pn = p.paneleria && p.paneleria.modulo > 0 ? p.paneleria : { modulo: 1.5 };
  const r = calcularPaneleria(bandas, pn);
  const centro = (() => { const q = puntosSilueta(plantaDeNivel(p, 0).silueta, 6); return q.reduce((s, v) => ({ x: s.x + v.x / q.length, y: s.y + v.y / q.length }), { x: 0, y: 0 }); })();
  const frente = (a: { x: number; y: number }) => (a.x - centro.x) * cfg.hx + (a.y - centro.y) * cfg.hy > -0.05;
  const seVe = (pa: { p: { x: number; y: number; z: number }[] }) => pa.p.every(frente) || inclinadoVisible(pa.p, cfg.hx, cfg.hy);
  r.paneles.filter(pa => !pa.opaco && seVe(pa)).forEach(pa => E.push({ t: 'area', pts: pa.p.map(q => ({ x: cfg.w(q), y: q.z })), relleno: 'vidrio', capa: 'lejos', borde: false }));
  r.paneles.filter(pa => pa.opaco && seVe(pa)).forEach(pa => E.push({ t: 'area', pts: pa.p.map(q => ({ x: cfg.w(q), y: q.z })), relleno: 'claro', capa: 'lejos', borde: false }));
  // sombra a 45°: debajo de cada losa, tan alta como lo que la losa sale por delante del vidrio
  bandas.forEach(bd => {
    const tr = tramoEn(p, bd.z0), ret = tr?.modo === 'losa' ? Math.max(0, tr.retiro ?? p.carpinteriaRetiro ?? 0) : 0;
    if (ret < 0.05) return;
    const ws = [...bd.a, ...bd.b].map(cfg.w), e = espesorLosaEn(p, bd.z1);
    E.push({ t: 'area', pts: rect(Math.min(...ws), bd.z1 - TERM - e - Math.min(ret, (bd.z1 - bd.z0) * 0.5), Math.max(...ws), bd.z1 - TERM - e), relleno: 'sombra', capa: 'lejos', borde: false });
  });
  r.montantes.forEach(([a, b]) => { if (frente(a) && frente(b)) E.push({ t: 'linea', a: { x: cfg.w(a), y: a.z }, b: { x: cfg.w(b), y: b.z }, capa: capaProf(Math.max(prof(a), prof(b))) === 'contorno' ? 'carpinteria' : 'lejos' }); });
  r.travesanos.forEach(([a, b]) => { if (frente(a) && frente(b)) E.push({ t: 'linea', a: { x: cfg.w(a), y: a.z }, b: { x: cfg.w(b), y: b.z }, capa: 'lejos' }); });
  bandas.forEach(bd => {
    const ws = [...bd.a, ...bd.b].map(cfg.w), a = Math.min(...ws), b = Math.max(...ws), cp = capaProf(Math.max(...[...bd.a, ...bd.b].map(prof)));
    w0 = Math.min(w0, a); w1 = Math.max(w1, b);
    E.push({ t: 'linea', a: { x: a, y: bd.z0 }, b: { x: a, y: bd.z1 }, capa: cp }, { t: 'linea', a: { x: b, y: bd.z0 }, b: { x: b, y: bd.z1 }, capa: cp });
  });
  // los cantos de las losas, con el grosor según lo cerca que están
  bandasLosa.forEach(b => E.push({ t: 'area', pts: rect(b.a, b.z0, b.b, b.z1), relleno: 'claro', capa: capaProf(b.d) }));
  // barandas que miran al observador
  ord.forEach(({ n, i }) => {
    const v = plantaDeNivel(p, i).silueta, H = n.barandas?.alto ?? 1;
    tramosBaranda(v, n.barandas).forEach(t => { for (let k = 0; k + 1 < t.puntos.length; k++) { const a = t.puntos[k], b = t.puntos[k + 1]; if (frente(a) && frente(b)) E.push({ t: 'linea', a: { x: cfg.w(a), y: n.cota + H }, b: { x: cfg.w(b), y: n.cota + H }, capa: 'vista' }); } });
  });
  // techo de remate: las aristas vivas proyectadas
  if (p.techo && p.techo.tipo !== 'plano') {
    const iTop = p.niveles.findIndex(n => n.cota === top), g = geometriaTecho(puntosSilueta(carpinteriaDeNivel(p, iTop)?.v ?? plantaDeNivel(p, iTop).silueta, 2), p.techo);
    aristasVivas(g.caras).forEach(([a, b]) => E.push({ t: 'linea', a: { x: cfg.w(a), y: top + a.z }, b: { x: cfg.w(b), y: top + b.z }, capa: 'contorno' }));
    g.cierres.forEach(q => { const ws = q.map(cfg.w); E.push({ t: 'poli', pts: q.map((v, k) => ({ x: ws[k], y: top + v.z })), cerrada: true, capa: 'lejos' }); });
  }
  // el exoesqueleto de la mitad que mira al observador, por delante de la fachada (tubos con su contorno)
  (o.exo ?? []).filter(b => frente(b.a) && frente(b.b)).forEach(b => {
    const A = { x: cfg.w(b.a), y: b.a.z }, B = { x: cfg.w(b.b), y: b.b.z }, L = Math.hypot(B.x - A.x, B.y - A.y) || 1, rr = Math.max(b.r, 0.08), nx = (-(B.y - A.y) / L) * rr, ny = ((B.x - A.x) / L) * rr;
    E.push({ t: 'area', pts: [{ x: A.x + nx, y: A.y + ny }, { x: B.x + nx, y: B.y + ny }, { x: B.x - nx, y: B.y - ny }, { x: A.x - nx, y: A.y - ny }], relleno: 'claro', capa: 'contorno' });
    w0 = Math.min(w0, A.x, B.x); w1 = Math.max(w1, A.x, B.x);
  });
  if (!isFinite(w0)) { w0 = -10; w1 = 10; }
  // la silueta de toda la torre, en la línea más gruesa (después del terreno)
  const sil = unir([...bandasLosa.map(b => ({ pts: rect(b.a, b.z0, b.b, b.z1) })), ...bandas.map(bd => { const ws = [...bd.a, ...bd.b].map(cfg.w); return { pts: rect(Math.min(...ws), bd.z0, Math.max(...ws), bd.z1) }; })]);
  sil.forEach(s => E.push({ t: 'poli', pts: s.pts, cerrada: true, capa: 'corte' }));
  // el terreno, la escala humana y los ejes
  const ext = 8 * mm + 4.5;
  E.push({ t: 'linea', a: { x: w0 - ext, y: 0 }, b: { x: w1 + ext, y: 0 }, capa: 'terreno' });
  E.push(...figura(w0 - 1.5), ...figura(w1 + 1.5), ...figura(w1 + 2.4), ...arbol(w0 - ext + 2.2, 5.5), ...arbol(w1 + ext - 2, 5));
  const es = ejesDe(p).filter(e => e.dir === (lado === 'sur' || lado === 'norte' ? 'x' : 'y')).map(e => ({ w: cfg.w(e.dir === 'x' ? { x: e.v, y: 0 } : { x: 0, y: e.v }), nombre: e.nombre }));
  const zEje = -1 - 14 * mm;
  E.push(...ejesAlzado(es, zEje, top + 3, mm, [[zEje, -0.3], [top + 1, top + 3]]));
  const cotas = [...new Set(ord.map(x => x.n.cota))].sort((a, b) => a - b), rot = nivelesRotulados(p, cotas, esc);
  ord.forEach(({ n }) => { if (rot.has(n.cota)) E.push({ t: 'nivel', p: { x: w0 - ext + 1, y: n.cota }, valor: n.cota, capa: 'cotas', lado: 'izq', nombre: nombreCorto(n.nombre, 14) }); });
  E.push({ t: 'cota', a: { x: w0, y: -1 }, b: { x: w1, y: -1 }, d: -4 * mm, capa: 'cotas' });
  return { titulo: NOMBRE_LADO[lado].split(' (')[0], sub: NOMBRE_LADO[lado], entidades: E, escala: esc, norte: null, clase: 'vista', ref: 0 };
}

/** las aristas de un techo donde cambia la pendiente (o el borde): las que se dibujan */
function aristasVivas(caras: { x: number; y: number; z: number }[][]): [{ x: number; y: number; z: number }, { x: number; y: number; z: number }][] {
  const k = (v: { x: number; y: number; z: number }) => `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`;
  const normal = (t: { x: number; y: number; z: number }[]) => { const [a, b, c] = t, ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z, vx = c.x - a.x, vy = c.y - a.y, vz = c.z - a.z; const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx], L = Math.hypot(...n) || 1; return n.map(x => x / L); };
  const mapa = new Map<string, { a: { x: number; y: number; z: number }; b: { x: number; y: number; z: number }; ns: number[][] }>();
  caras.forEach(t => { const n = normal(t); for (let i = 0; i < 3; i++) { const a = t[i], b = t[(i + 1) % 3], kk = [k(a), k(b)].sort().join('|'); const e = mapa.get(kk); if (e) e.ns.push(n); else mapa.set(kk, { a, b, ns: [n] }); } });
  const out: [{ x: number; y: number; z: number }, { x: number; y: number; z: number }][] = [];
  mapa.forEach(e => { if (e.ns.length === 1) out.push([e.a, e.b]); else { const [n1, n2] = e.ns, d = n1[0] * n2[0] + n1[1] * n2[1] + n1[2] * n2[2]; if (Math.abs(d) < Math.cos((12 * Math.PI) / 180)) out.push([e.a, e.b]); } });
  return out;
}

// ------------------------------------------------------------------ cortes y vistas interrumpidos
/**
 * Los pisos tipo de una torre alta, interrumpidos: del grupo de plantas iguales más largo (8 o más niveles) se dejan los
 * dos primeros y los dos últimos y el medio se saca, con dos líneas de quiebre (como se dibuja una torre alta en una hoja
 * chica). Las cotas que cruzan el corte conservan su medida real; los niveles de arriba bajan con el dibujo.
 */
export function tramoInterrumpido(p: Proyecto): { zA: number; zB: number } | null {
  const g = gruposDePlantas(p).filter(x => x.niveles.length >= 8).sort((a, b) => b.niveles.length - a.niveles.length)[0];
  if (!g) return null;
  const cs = g.niveles.map(i => p.niveles[i].cota).sort((a, b) => a - b);
  return { zA: cs[2] + 0.6, zB: cs[cs.length - 2] - 0.6 };
}
export function interrumpir(d: Dibujo, zA: number, zB: number): Dibujo {
  const mm = (d.escala ?? 100) / 1000, hueco = 10 * mm, baja = zB - zA - hueco, out: Entidad[] = [];
  const Y = (y: number) => (y >= zB ? y - baja : y);
  const recorta = (a: P, b: P): [P, P][] => {
    // el segmento en las dos ventanas (abajo de zA y arriba de zB), ya bajado
    const res: [P, P][] = [];
    for (const [y0, y1] of [[-Infinity, zA], [zB, Infinity]] as [number, number][]) {
      const lo = Math.max(y0, Math.min(a.y, b.y)), hi = Math.min(y1, Math.max(a.y, b.y));
      if (hi < lo - 1e-9) continue;
      if (Math.abs(b.y - a.y) < 1e-9) { if (a.y >= y0 && a.y <= y1) res.push([{ x: a.x, y: Y(a.y) }, { x: b.x, y: Y(b.y) }]); continue; }
      const t = (y: number) => (y - a.y) / (b.y - a.y), pa = { x: a.x + (b.x - a.x) * t(lo), y: lo }, pb = { x: a.x + (b.x - a.x) * t(hi), y: hi };
      res.push([{ x: pa.x, y: Y(pa.y) }, { x: pb.x, y: Y(pb.y) }]);
    }
    return res;
  };
  const c = cajaDibujo(d);
  d.entidades.forEach(e => {
    if (e.t === 'linea') recorta(e.a, e.b).forEach(([a, b]) => out.push({ ...e, a, b }));
    else if (e.t === 'poli') { for (let k = 0; k + 1 < e.pts.length + (e.cerrada ? 1 : 0); k++) recorta(e.pts[k], e.pts[(k + 1) % e.pts.length]).forEach(([a, b]) => out.push({ t: 'linea', a, b, capa: e.capa, ...(e.color ? { color: e.color } : {}) })); }
    else if (e.t === 'area') {
      for (const [y0, y1] of [[c.y0 - 1, zA], [zB, c.y1 + 1]] as [number, number][]) {
        const r = interPol([e.pts.map(q => [q.x, q.y] as [number, number]), ...(e.huecos ?? []).map(h => h.map(q => [q.x, q.y] as [number, number]))], [[[c.x0 - 1, y0], [c.x1 + 1, y0], [c.x1 + 1, y1], [c.x0 - 1, y1]]]);
        (r ?? []).forEach(poly => out.push({ ...e, pts: poly[0].slice(0, -1).map(([x, y]) => ({ x, y: Y(y) })), huecos: poly.slice(1).map(h => h.slice(0, -1).map(([x, y]) => ({ x, y: Y(y) }))) }));
      }
    } else if (e.t === 'cota') {
      const ya = e.a.y, yb = e.b.y, cruza = (Math.min(ya, yb) < zA && Math.max(ya, yb) > zB);
      if ((ya > zA && ya < zB) || (yb > zA && yb < zB)) return;
      out.push({ ...e, a: { x: e.a.x, y: Y(ya) }, b: { x: e.b.x, y: Y(yb) }, ...(cruza && !e.texto ? { texto: fm(Math.hypot(e.b.x - e.a.x, e.b.y - e.a.y)) } : {}) });
    } else if (e.t === 'imagen') { out.push(e); } else {
      const q = e.t === 'circulo' ? e.c : e.p;
      if (q.y > zA && q.y < zB) return;
      if (e.t === 'circulo') out.push({ ...e, c: { x: q.x, y: Y(q.y) } }); else out.push({ ...e, p: { x: q.x, y: Y(q.y) } } as Entidad);
    }
  });
  // las dos líneas de quiebre, de punta a punta
  const quiebre = (y: number) => { const xm = (c.x0 + c.x1) / 2, a = 3 * mm; out.push({ t: 'poli', pts: [{ x: c.x0, y }, { x: xm - a, y }, { x: xm - a / 2, y: y + a }, { x: xm + a / 2, y: y - a }, { x: xm + a, y }, { x: c.x1, y }], cerrada: false, capa: 'vista' }); };
  quiebre(zA + 1 * mm); quiebre(zA + hueco - 1 * mm);
  return { ...d, entidades: out, sub: `${d.sub ?? ''} · pisos tipo interrumpidos entre ${fm(zA)} y ${fm(zB)} m` };
}

// ------------------------------------------------------------------ planta de estructura
/** el rojo de la planta de estructura (pedido del usuario; aquí no es tracción: lo dice la leyenda) */
export const ROJO_ESTRUCTURA = '#c62828';
/** el tipo estructural de un elemento vertical, con su prefijo y su sección */
export function tipoEstructural(m: Muro): { pref: string; nombre: string; seccion: string } {
  const t = tipoDe(m), cm = (v: number) => String(Math.round(v * 100));
  if (t === 'tubo-rect') return { pref: 'N', nombre: 'Núcleo de hormigón (tubo)', seccion: `${cm(m.largo)}×${cm(m.ladoY ?? m.largo)} e=${cm(m.espesor)}` };
  if (t === 'tubo-circ') return m.espesor >= m.largo / 2 - 1e-9 ? { pref: 'C', nombre: 'Columna circular', seccion: `Ø${cm(m.largo)}` } : { pref: 'N', nombre: 'Núcleo circular', seccion: `Ø${cm(m.largo)} e=${cm(m.espesor)}` };
  if (esColumna(m)) return { pref: 'C', nombre: 'Columna de hormigón armado', seccion: m.dir === 'X' ? `${cm(m.largo)}×${cm(m.espesor)}` : `${cm(m.espesor)}×${cm(m.largo)}` };
  return { pref: 'T', nombre: 'Tabique de hormigón armado', seccion: `${cm(m.largo)}×${cm(m.espesor)}` };
}
/**
 * La planta de estructura de un nivel: lo que sostiene la torre en rojo (columnas, tabiques y núcleos cortados,
 * rellenos; vigas y ábacos bajo la losa, en trazos; el exo cortado), cada elemento con su nombre y su sección, los ejes,
 * las cotas y la leyenda con los tipos.
 */
export function plantaEstructura(p: Proyecto, i: number, titulo?: string, o: OpcionesPlano = {}): Dibujo {
  const n = p.niveles[i], z = n.cota, zc = z + 1.2, esc = o.escala ?? 100, mm = esc / 1000, E: Ents = [], R = ROJO_ESTRUCTURA;
  const sil = puntosSilueta(plantaDeNivel(p, i).silueta, 3);
  E.push({ t: 'poli', pts: sil, cerrada: true, capa: 'contorno' });
  (p.huecosLosa ?? []).filter(h => huecoEn(h, z) && h.v.length >= 3).forEach(h => { const pts = h.v.map(q => ({ x: q.x, y: q.y })); E.push({ t: 'poli', pts, cerrada: true, capa: 'vista' }, { t: 'linea', a: pts[0], b: pts[2 % pts.length], capa: 'lejos' }, { t: 'linea', a: pts[1], b: pts[3 % pts.length], capa: 'lejos' }); });
  const usados = new Map<string, { nombre: string; n: number; secciones: Set<string> }>();
  const cuenta: Record<string, number> = {};
  // los elementos verticales cortados
  type Caja = { x0: number; y0: number; x1: number; y1: number };
  const ocupado: Caja[] = [], cajaDe = (pts: P[]): Caja => ({ x0: Math.min(...pts.map(q => q.x)), y0: Math.min(...pts.map(q => q.y)), x1: Math.max(...pts.map(q => q.x)), y1: Math.max(...pts.map(q => q.y)) });
  const pisa = (a2: Caja, b2: Caja) => Math.max(0, Math.min(a2.x1, b2.x1) - Math.max(a2.x0, b2.x0)) * Math.max(0, Math.min(a2.y1, b2.y1) - Math.max(a2.y0, b2.y0));
  const rotulos: { txt: string; sec: string; cands: P[]; ancla: P }[] = [];
  p.muros.filter(m => presente(m, zc, p)).forEach(m => {
    const me = muroEn(m, zc), tp = tipoEstructural(muroEn({ ...m, gira: null }, zc)), partes = plantaMuro(me, 1.2);
    partes.forEach(s2 => { E.push({ t: 'area', pts: s2.pts, ...(s2.huecos ? { huecos: s2.huecos } : {}), relleno: 'macizo', capa: 'corte', color: R }); if (!s2.huecos) ocupado.push(cajaDe(s2.pts)); else { const c2 = cajaDe(s2.pts), e2 = me.espesor; ocupado.push({ ...c2, y1: c2.y0 + e2 }, { ...c2, y0: c2.y1 - e2 }, { ...c2, x1: c2.x0 + e2 }, { ...c2, x0: c2.x1 - e2 }); } });
    cuenta[tp.pref] = (cuenta[tp.pref] ?? 0) + 1;
    const nom = `${tp.pref}${cuenta[tp.pref]}`;
    const u = usados.get(tp.pref) ?? { nombre: tp.nombre, n: 0, secciones: new Set<string>() }; u.n++; u.secciones.add(tp.seccion); usados.set(tp.pref, u);
    const cj = cajaDe(partes.flatMap(s2 => s2.pts)), cx = (cj.x0 + cj.x1) / 2, cy = (cj.y0 + cj.y1) / 2, g = 2.8 * mm;
    // dónde puede ir el nombre: adentro del núcleo, o a los costados y en las puntas del elemento
    const cands: P[] = tp.pref === 'N' ? [{ x: cx, y: cy }] : [{ x: cx, y: cj.y1 + g }, { x: cx, y: cj.y0 - g - 2.2 * mm }, { x: cj.x1 + g, y: cy - 1.1 * mm }, { x: cj.x0 - g, y: cy - 1.1 * mm }, { x: cj.x1 + g, y: cj.y1 + g }, { x: cj.x0 - g, y: cj.y0 - g - 2.2 * mm }];
    rotulos.push({ txt: nom, sec: tp.seccion, cands, ancla: { x: cx, y: cy } });
  });
  // los nombres, cada uno donde no pisa estructura ni otro nombre (y del lado de afuera si se puede)
  // con muchos elementos, solo el nombre (las secciones están en la leyenda): si no, los rótulos se pisan
  const conSeccion = rotulos.length <= 24;
  // el que no encuentra lugar libre junto a su elemento (un núcleo denso) sale afuera de la planta, con línea guía
  const afuera: { txt: string; ancla: P }[] = [];
  rotulos.forEach(({ txt: nom0, sec, cands, ancla }) => {
    const txt = conSeccion ? `${nom0} · ${sec}` : nom0;
    const w = anchoTextoMm(txt, 2.2, true) * mm + 1.2 * mm, h = 2.9 * mm;
    let mejor = cands[0], costo = Infinity;
    cands.forEach((q, k) => {
      const xa = q.x - w / 2, b2 = { x0: xa, y0: q.y - 0.6 * mm, x1: xa + w, y1: q.y - 0.6 * mm + h };
      const c2 = ocupado.reduce((s3, o2) => s3 + pisa(b2, o2), 0) / (w * h) + k * 0.001;
      if (c2 < costo) { costo = c2; mejor = q; }
    });
    if (costo > 0.01) { afuera.push({ txt, ancla }); return; }
    ocupado.push({ x0: mejor.x - w / 2, y0: mejor.y - 0.6 * mm, x1: mejor.x + w / 2, y1: mejor.y + 2.3 * mm });
    E.push({ t: 'texto', p: mejor, s: txt, alto: 2.2, capa: 'textos', ancla: 'medio', negrita: true, fondo: true });
  });
  if (afuera.length) {
    // dos columnas, una a cada lado de la planta; en cada una, ordenados por altura y sin pisarse (las guías no se cruzan)
    const xs = sil.map(q => q.x), ys = sil.map(q => q.y), xc = (Math.min(...xs) + Math.max(...xs)) / 2;
    const paso = 3.4 * mm, yTop = Math.max(...ys), yBot = Math.min(...ys);
    ([['der', Math.max(...xs) + 9 * mm], ['izq', Math.min(...xs) - 9 * mm]] as const).forEach(([lado, xCol]) => {
      const ls = afuera.filter(r => (lado === 'der') === (r.ancla.x >= xc)).sort((a2, b2) => b2.ancla.y - a2.ancla.y);
      if (!ls.length) return;
      // las alturas: cerca de su elemento, bajando de a un paso; si no entran, la columna se reparte en el alto de la planta
      const ys2: number[] = [];
      ls.forEach((r, k) => { let y = r.ancla.y; if (k > 0) y = Math.min(y, ys2[k - 1] - paso); ys2.push(y); });
      const alto = (ls.length - 1) * paso, medio = (yTop + yBot) / 2;
      if (ys2[ys2.length - 1] < yBot - 2 * paso) { const y0 = Math.min(yTop + paso, medio + alto / 2); ys2.forEach((_, k) => { ys2[k] = y0 - k * paso; }); }
      ls.forEach((r, k) => {
        const y = ys2[k], sg = lado === 'der' ? 1 : -1;
        E.push({ t: 'circulo', c: r.ancla, r: 0.35 * mm, capa: 'vista', relleno: 'macizo' });
        E.push({ t: 'poli', pts: [r.ancla, { x: xCol - sg * 4 * mm, y: y + 0.9 * mm }, { x: xCol - sg * 1 * mm, y: y + 0.9 * mm }], cerrada: false, capa: 'lejos' });
        E.push({ t: 'texto', p: { x: xCol, y }, s: r.txt, alto: 2.2, capa: 'textos', ancla: lado === 'der' ? 'inicio' : 'fin', negrita: true });
      });
    });
  }
  // vigas (bajo la losa, en trazos) y ábacos
  let nV = 0;
  vigasEn(p, z).forEach(v => {
    E.push({ t: 'poli', pts: contornoViga(v), cerrada: true, capa: 'oculto', color: R });
    const mx = (v.a.x + v.b.x) / 2, my = (v.a.y + v.b.y) / 2, L = Math.hypot(v.b.x - v.a.x, v.b.y - v.a.y) || 1, nx = -(v.b.y - v.a.y) / L, ny = (v.b.x - v.a.x) / L, d = v.ancho / 2 + 3 * mm;
    E.push({ t: 'texto', p: { x: mx + nx * d, y: my + ny * d - 1 * mm }, s: `V${++nV} · ${Math.round(v.ancho * 100)}×${Math.round(v.alto * 100)}`, alto: 2, capa: 'textos', ancla: 'medio', fondo: true });
    const u = usados.get('V') ?? { nombre: `Viga de hormigón armado (bajo la losa, en trazos)`, n: 0, secciones: new Set<string>() }; u.n++; u.secciones.add(`${NOMBRE_TIPO_VIGA[v.tipo].toLowerCase()} ${Math.round(v.ancho * 100)}×${Math.round(v.alto * 100)}`); usados.set('V', u);
  });
  abacosDe(p).filter(a => enCota(a, z)).forEach(a => {
    const m = p.muros.find(x => x.id === a.columna); if (!m) return;
    const fc = formaColumna(m), pts = a.forma === 'rectangular' || !fc ? rect(m.x - a.a / 2, m.y - a.b / 2, m.x + a.a / 2, m.y + a.b / 2) : contornoForma(fc.forma === 'circular' ? { forma: 'circular', D: a.a } : fc.forma === 'poligonal' ? { ...fc, D: a.a } : { forma: 'rectangular', ax: a.a, ay: a.b }, m.x, m.y);
    E.push({ t: 'poli', pts: enLaColumna(m, z, pts), cerrada: true, capa: 'oculto', color: R });
    const u = usados.get('A') ?? { nombre: 'Ábaco (bajo la losa, en trazos)', n: 0, secciones: new Set<string>() }; u.n++; u.secciones.add(`${Math.round(a.a * 100)}×${Math.round(a.b * 100)} e=${Math.round(a.espesor * 100)}`); usados.set('A', u);
  });
  // el exoesqueleto: las barras cortadas (acero, rellenas) y las vigas de borde más cercanas, en trazos
  if (o.exo?.length) {
    let nE = 0;
    o.exo.forEach(b => {
      if (Math.abs(b.b.z - b.a.z) < 0.05) { if (Math.abs(b.a.z - z) < 0.6) { const L = Math.hypot(b.b.x - b.a.x, b.b.y - b.a.y) || 1, r = Math.max(b.r, 0.08), nx = -(b.b.y - b.a.y) / L * r, ny = (b.b.x - b.a.x) / L * r; E.push({ t: 'poli', pts: [{ x: b.a.x + nx, y: b.a.y + ny }, { x: b.b.x + nx, y: b.b.y + ny }, { x: b.b.x - nx, y: b.b.y - ny }, { x: b.a.x - nx, y: b.a.y - ny }], cerrada: true, capa: 'oculto', color: R }); } return; }
      if ((b.a.z - zc) * (b.b.z - zc) > 0) return;
      const t = (zc - b.a.z) / (b.b.z - b.a.z), q = { x: b.a.x + (b.b.x - b.a.x) * t, y: b.a.y + (b.b.y - b.a.y) * t }, r = Math.max(b.r, 0.08);
      E.push({ t: 'area', pts: rect(q.x - r, q.y - r, q.x + r, q.y + r), relleno: 'metal', capa: 'corte', color: R });
      nE++;
    });
    if (nE) { const u = { nombre: 'Exoesqueleto de acero (vigas de borde en trazos)', n: nE, secciones: new Set<string>([`tubos de ${Math.round(Math.max(...o.exo.map(b => b.r)) * 200)} cm máx.`]) }; usados.set('E', u); }
  }
  // ejes y cotas
  const c0 = cajaDibujo({ titulo: '', entidades: E, escala: esc });
  E.push(...ejesPlanta(ejesDe(p), c0, mm, 18 * mm), ...radialesPlanta(p, c0, mm, 18 * mm));
  // la leyenda: debajo de la planta (así la planta entra en una columna angosta), un renglón por tipo, con su muestra
  const c1 = cajaDibujo({ titulo: '', entidades: E, escala: esc }), lx = c1.x0;
  let ly = c1.y0 - 22 * mm;
  E.push({ t: 'texto', p: { x: lx, y: ly }, s: 'ESTRUCTURA PRINCIPAL', alto: 2.8, capa: 'textos', negrita: true }); ly -= 4 * mm;
  E.push({ t: 'texto', p: { x: lx, y: ly }, s: 'en rojo: estructura (no indica esfuerzos)', alto: 2, capa: 'textos' }); ly -= 6 * mm;
  (['N', 'T', 'C', 'V', 'A', 'E'] as const).forEach(k => {
    const u = usados.get(k); if (!u) return;
    const sw = 4 * mm, dash = k === 'V' || k === 'A';
    if (dash) E.push({ t: 'poli', pts: rect(lx, ly - sw * 0.6, lx + sw * 1.4, ly + sw * 0.1), cerrada: true, capa: 'oculto', color: R });
    else E.push({ t: 'area', pts: rect(lx, ly - sw * 0.6, lx + sw * 1.4, ly + sw * 0.1), relleno: k === 'E' ? 'metal' : 'macizo', capa: 'corte', color: R });
    E.push({ t: 'texto', p: { x: lx + sw * 1.8, y: ly - sw * 0.5 }, s: `${k === 'E' ? 'EXO' : k} · ${u.nombre} (${u.n})`, alto: 2.2, capa: 'textos', negrita: true });
    const secs = [...u.secciones]; const txt = secs.slice(0, 4).join(' · ') + (secs.length > 4 ? ` y ${secs.length - 4} más` : '');
    E.push({ t: 'texto', p: { x: lx + sw * 1.8, y: ly - sw * 0.5 - 3.4 * mm }, s: txt, alto: 1.9, capa: 'textos' });
    ly -= 9.5 * mm;
  });
  const nombre = titulo ?? n.nombre;
  return { titulo: `Estructura · ${nombre}`, sub: `Cortada a 1,20 m sobre el NPT ${fm(z)}: lo que se corta, relleno; vigas y ábacos bajo la losa, en trazos`, entidades: E, escala: esc, norte: 90, clase: 'estructura' as Dibujo['clase'] };
}

// ------------------------------------------------------------------ ampliaciones (un tramo de un corte o vista a escala mayor)
/** el dibujo recortado entre las alturas y0 e y1 (m), con una línea de quiebre donde se corta: una vista o un corte parcial */
export function tramoDe(d: Dibujo, y0: number, y1: number, titulo: string): Dibujo {
  const c = cajaDibujo(d), dentro2 = (y: number) => y >= y0 - 1e-6 && y <= y1 + 1e-6, out: Entidad[] = [];
  const recorta = (a: P, b: P): [P, P] | null => {
    const lo = Math.max(y0, Math.min(a.y, b.y)), hi = Math.min(y1, Math.max(a.y, b.y));
    if (hi < lo - 1e-9) return null;
    if (Math.abs(b.y - a.y) < 1e-9) return dentro2(a.y) ? [a, b] : null;
    const t = (y: number) => (y - a.y) / (b.y - a.y);
    return [{ x: a.x + (b.x - a.x) * t(lo), y: lo }, { x: a.x + (b.x - a.x) * t(hi), y: hi }];
  };
  d.entidades.forEach(e => {
    if (e.t === 'linea') { const r = recorta(e.a, e.b); if (r) out.push({ ...e, a: r[0], b: r[1] }); }
    else if (e.t === 'poli') { for (let k = 0; k + 1 < e.pts.length + (e.cerrada ? 1 : 0); k++) { const r = recorta(e.pts[k], e.pts[(k + 1) % e.pts.length]); if (r) out.push({ t: 'linea', a: r[0], b: r[1], capa: e.capa, ...(e.color ? { color: e.color } : {}) }); } }
    else if (e.t === 'area') {
      const r = interPol([e.pts.map(q => [q.x, q.y] as [number, number]), ...(e.huecos ?? []).map(h => h.map(q => [q.x, q.y] as [number, number]))], [[[c.x0 - 1, y0], [c.x1 + 1, y0], [c.x1 + 1, y1], [c.x0 - 1, y1]]]);
      (r ?? []).forEach(poly => out.push({ ...e, pts: poly[0].slice(0, -1).map(([x, y]) => ({ x, y })), huecos: poly.slice(1).map(h => h.slice(0, -1).map(([x, y]) => ({ x, y }))) }));
    } else if (e.t === 'cota') { if (dentro2(e.a.y) && dentro2(e.b.y)) out.push(e); }
    else if (e.t === 'imagen') { /* no */ }
    else { const q = e.t === 'circulo' ? e.c : e.p; if (dentro2(q.y)) out.push(e); }
  });
  const mm = (d.escala ?? 100) / 1000, quiebre = (y: number) => { const xm = (c.x0 + c.x1) / 2, a = 3 * mm; out.push({ t: 'poli', pts: [{ x: c.x0, y }, { x: xm - a, y }, { x: xm - a / 2, y: y + a }, { x: xm + a / 2, y: y - a }, { x: xm + a, y }, { x: c.x1, y }], cerrada: false, capa: 'vista' }); };
  if (y1 < c.y1 - 1e-6) quiebre(y1); if (y0 > c.y0 + 1e-6) quiebre(y0);
  // (sin la línea de apoyo si el tramo no llega al suelo: si no, se alinearía con algo que no está)
  return { ...d, titulo, entidades: out, clase: 'ampliacion' as Dibujo['clase'], ...(y0 > c.y0 + 1e-6 ? { ref: undefined } : {}) };
}
/** las alturas del basamento (de abajo hasta 3 pisos sobre PB) y del coronamiento (los 3 últimos pisos y lo de arriba) */
export function tramosTorre(p: Proyecto): { basamento: [number, number]; coronamiento: [number, number] } {
  const cs = nivelesOrden(p).map(x => x.n.cota).filter(z => z >= -1e-6), top = zTope(p);
  const z3 = cs[Math.min(3, cs.length - 1)] ?? 10, zc = cs[Math.max(0, cs.length - 4)] ?? top - 10;
  return { basamento: [-1e9, z3 + 1.2], coronamiento: [zc - 1.2, 1e9] };
}

/** la envolvente convexa de unos puntos (cadena monótona) */
function envolvente(ps: P[]): P[] {
  const q = [...ps].sort((a, b) => a.x - b.x || a.y - b.y), cr = (o: P, a: P, b: P) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lo: P[] = [], hi: P[] = [];
  q.forEach(p => { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); });
  [...q].reverse().forEach(p => { while (hi.length >= 2 && cr(hi[hi.length - 2], hi[hi.length - 1], p) <= 0) hi.pop(); hi.push(p); });
  return [...lo.slice(0, -1), ...hi.slice(0, -1)];
}

// ------------------------------------------------------------------ implantación
/** la implantación: la torre en su contexto (vecinos con su altura), la vereda, la línea municipal y la calle de referencia */
export function implantacion(p: Proyecto, o: OpcionesPlano = {}): Dibujo {
  const esc = o.escala ?? 500, mm = esc / 1000, E: Ents = [];
  const iPB = p.niveles.findIndex(n => Math.abs(n.cota) < 1e-6), iB = iPB >= 0 ? iPB : nivelesOrden(p)[0].i;
  const pb = puntosSilueta(plantaDeNivel(p, iB).silueta, 4), top = zTope(p), iT = p.niveles.findIndex(n => n.cota === top), techo = puntosSilueta(plantaDeNivel(p, iT).silueta, 4);
  const xs = pb.map(q => q.x), ys = pb.map(q => q.y), ySur = Math.min(...ys);
  // la calle (al sur, de referencia) y la vereda
  const x0 = Math.min(...xs) - 25, x1 = Math.max(...xs) + 25;
  E.push({ t: 'linea', a: { x: x0, y: ySur - 3 - 0.15 }, b: { x: x1, y: ySur - 3 - 0.15 }, capa: 'vista' }, { t: 'linea', a: { x: x0, y: ySur - 3 - 12 }, b: { x: x1, y: ySur - 3 - 12 }, capa: 'vista' }, { t: 'linea', a: { x: x0, y: ySur - 9 }, b: { x: x1, y: ySur - 9 }, capa: 'ejes' }, { t: 'texto', p: { x: x0 + 3, y: ySur - 8.2 }, s: 'CALLE (de referencia)', alto: 2.5, capa: 'textos', fondo: true });
  E.push({ t: 'linea', a: { x: x0, y: ySur - 3 }, b: { x: x1, y: ySur - 3 }, capa: 'ejes' }, { t: 'texto', p: { x: x0 + 1, y: ySur - 3 + 1.2 * mm }, s: 'L.M.', alto: 2.5, capa: 'textos', negrita: true });
  // los vecinos con su altura
  (p.contexto?.edificios ?? []).forEach(v => { if (v.v.length < 3) return; const c = v.v.reduce((s2, q) => ({ x: s2.x + q.x / v.v.length, y: s2.y + q.y / v.v.length }), { x: 0, y: 0 }); E.push({ t: 'area', pts: v.v, relleno: 'claro', capa: 'vista' }, { t: 'texto', p: { x: c.x, y: c.y - 1 * mm }, s: `${v.nombre || 'Lindero'} · ${fm(Math.max(v.altura, ...(v.retiros ?? []).map(r => r.altura)))} m`, alto: 2.2, capa: 'textos', ancla: 'medio', fondo: true }); });
  // la torre: la huella de PB rayada y el techo en trazos, con su altura
  E.push({ t: 'area', pts: pb, relleno: 'estructura', capa: 'corte' }, { t: 'poli', pts: techo, cerrada: true, capa: 'oculto' });
  const cx = xs.reduce((a, b) => a + b, 0) / xs.length, cy = ys.reduce((a, b) => a + b, 0) / ys.length;
  const pisos = nivelesOrden(p).filter(x => x.n.cota > 0).reduce((s2, x) => s2 + Math.max(1, x.n.pisos ?? 1), 0);
  E.push({ t: 'texto', p: { x: cx, y: cy + 1 * mm }, s: 'TORRE', alto: 3, capa: 'textos', ancla: 'medio', negrita: true, fondo: true }, { t: 'texto', p: { x: cx, y: cy - 3.5 * mm }, s: `PB + ${pisos} · ${fm(top)} m`, alto: 2.2, capa: 'textos', ancla: 'medio', fondo: true });
  // la sombra de la torre al mediodía del invierno (sol al norte, a 32° de altura en Buenos Aires): referencia de asoleamiento
  const largoSombra = top / Math.tan((32 * Math.PI) / 180);
  // (se dibuja hasta 60 m: una torre alta la tira mucho más lejos, y lo dice el texto)
  const sDib = Math.min(largoSombra, 60);
  E.unshift({ t: 'area', pts: envolvente([...pb, ...pb.map(q => ({ x: q.x, y: q.y - sDib }))]), relleno: 'claro', capa: 'lejos', borde: false });
  E.push({ t: 'texto', p: { x: cx, y: Math.min(...ys) - sDib + 2 }, s: `sombra al mediodía del 21 de junio: ${fm(largoSombra)} m${largoSombra > sDib ? ' (dibujada hasta 60 m)' : ''}`, alto: 2, capa: 'textos', ancla: 'medio', fondo: true });
  const c0 = cajaDibujo({ titulo: '', entidades: E, escala: esc });
  E.push({ t: 'cota', a: { x: Math.min(...xs), y: ySur }, b: { x: Math.max(...xs), y: ySur }, d: -6 * mm, capa: 'cotas' });
  void c0;
  return { titulo: 'Implantación', sub: 'La torre en su contexto: huella de PB, techo en trazos, linderos con su altura y la sombra de invierno', entidades: E, escala: esc, norte: 90, clase: 'implantacion' as Dibujo['clase'] };
}

// ------------------------------------------------------------------ quinta fachada y cimientos
/** una flecha de pendiente de a hacia b con su porcentaje */
function flechaPendiente(a: P, b: P, mm: number, texto: string): Ents {
  const L = Math.hypot(b.x - a.x, b.y - a.y) || 1, ux = (b.x - a.x) / L, uy = (b.y - a.y) / L, f = 2.2 * mm;
  let ang = (Math.atan2(uy, ux) * 180) / Math.PI; if (ang > 90 || ang < -90) ang += 180;
  return [{ t: 'linea', a, b, capa: 'vista' }, { t: 'area', pts: [b, { x: b.x - ux * f * 1.6 - uy * f * 0.6, y: b.y - uy * f * 1.6 + ux * f * 0.6 }, { x: b.x - ux * f * 1.6 + uy * f * 0.6, y: b.y - uy * f * 1.6 - ux * f * 0.6 }], relleno: 'metal', capa: 'vista', borde: false },
    { t: 'texto', p: { x: (a.x + b.x) / 2 - uy * 2 * mm, y: (a.y + b.y) / 2 + ux * 2 * mm }, s: texto, alto: 2, capa: 'textos', ancla: 'medio', rot: ang }];
}
/** la planta de techos: la azotea con su parapeto, pendientes y embudos, la sala de máquinas, el techo y las terrazas */
export function quintaFachada(p: Proyecto, o: OpcionesPlano = {}): Dibujo {
  const esc = o.escala ?? 100, mm = esc / 1000, E: Ents = [], ord = nivelesOrden(p).filter(x => x.n.cota >= 0), top = zTope(p);
  let notaQuinta = '';
  (p.contexto?.edificios ?? []).forEach(v => { if (v.v.length >= 3) E.push({ t: 'poli', pts: v.v, cerrada: true, capa: 'lejos' }); });
  ord.forEach(({ n, i }) => { if (!n.sinLosa && n.cota !== top) E.push({ t: 'poli', pts: puntosSilueta(plantaDeNivel(p, i).silueta, 3), cerrada: true, capa: 'lejos' }); });
  const iTop = p.niveles.findIndex(n => n.cota === top), sil = puntosSilueta(plantaDeNivel(p, iTop).silueta, 3);
  E.push({ t: 'poli', pts: sil, cerrada: true, capa: 'contorno' });
  if (p.techo && p.techo.tipo !== 'plano') {
    const g = geometriaTecho(puntosSilueta(carpinteriaDeNivel(p, iTop)?.v ?? plantaDeNivel(p, iTop).silueta, 2), p.techo);
    aristasVivas(g.caras).forEach(([a, b]) => E.push({ t: 'linea', a, b, capa: 'contorno' }));
  } else {
    // azotea: el parapeto (su cara de adentro), los embudos cerca de las esquinas y las pendientes hacia ellos
    const dentroP = haciaAdentro(sil, 0.15);
    E.push({ t: 'poli', pts: dentroP, cerrada: true, capa: 'vista' });
    const cx = sil.reduce((s, q) => s + q.x, 0) / sil.length, cy = sil.reduce((s, q) => s + q.y, 0) / sil.length;
    const xs = sil.map(q => q.x), ys = sil.map(q => q.y), esq = [[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)], [Math.min(...xs), Math.max(...ys)]];
    esq.forEach(([ex, ey]) => {
      const v = dentroP.reduce((m, q) => (Math.hypot(q.x - ex, q.y - ey) < Math.hypot(m.x - ex, m.y - ey) ? q : m), dentroP[0]);
      const L = Math.hypot(cx - v.x, cy - v.y) || 1, emb = { x: v.x + ((cx - v.x) / L) * 0.8, y: v.y + ((cy - v.y) / L) * 0.8 };
      if (!dentro(emb, sil)) return;
      E.push({ t: 'circulo', c: emb, r: 0.12, capa: 'vista' }, { t: 'linea', a: { x: emb.x - 0.12, y: emb.y }, b: { x: emb.x + 0.12, y: emb.y }, capa: 'vista' });
      E.push(...flechaPendiente({ x: emb.x + (cx - emb.x) * 0.55, y: emb.y + (cy - emb.y) * 0.55 }, { x: emb.x + (cx - emb.x) * 0.12, y: emb.y + (cy - emb.y) * 0.12 }, mm, 'i = 1,5 %'));
    });
    notaQuinta = 'Azotea: embudos Ø 110 mm cerca de las esquinas, pendiente mínima 1,5 %, membrana con protección de baldosas';
  }
  // la sala de máquinas y el tanque sobre el núcleo (lo que sobresale de la azotea)
  p.muros.filter(m => presente(m, top - 0.5, p) && tipoDe(m) === 'tubo-rect' && !tramoGiro(m, top - 0.5)).forEach(m => {
    const B = m.largo, H = m.ladoY ?? m.largo, r = rect(m.x - B / 2, m.y - H / 2, m.x + B / 2, m.y + H / 2);
    E.push({ t: 'area', pts: r, relleno: 'claro', capa: 'contorno' }, { t: 'linea', a: r[0], b: r[2], capa: 'lejos' }, { t: 'linea', a: r[1], b: r[3], capa: 'lejos' });
    E.push({ t: 'texto', p: { x: m.x, y: m.y + 1.5 * mm }, s: 'SALA DE MÁQUINAS', alto: 2.2, capa: 'textos', ancla: 'medio', negrita: true }, { t: 'texto', p: { x: m.x, y: m.y - 2.5 * mm }, s: 'y tanque de reserva', alto: 1.9, capa: 'textos', ancla: 'medio' });
  });
  tramosBaranda(plantaDeNivel(p, iTop).silueta, p.niveles[iTop].barandas).forEach(t => E.push({ t: 'poli', pts: t.puntos, cerrada: t.cerrado, capa: 'vista' }));
  (p.huecosLosa ?? []).filter(h => huecoEn(h, top) && h.v.length >= 3).forEach(h => E.push({ t: 'poli', pts: h.v.map(q => ({ x: q.x, y: q.y })), cerrada: true, capa: 'vista' }));
  // las terrazas de los retiros: lo que una losa sale por fuera de la de arriba, con su nombre y su nivel
  const ordT = nivelesOrden(p).filter(x => x.n.cota >= 0 && !x.n.sinLosa);
  ordT.forEach(({ n, i }, k) => {
    const sig = ordT[k + 1]; if (!sig) return;
    const a0 = puntosSilueta(plantaDeNivel(p, sig.i).silueta, 3), b0 = puntosSilueta(plantaDeNivel(p, i).silueta, 3);
    const r = diferencia([b0.map(q => [q.x, q.y] as [number, number])], [a0.map(q => [q.x, q.y] as [number, number])]);
    (r ?? []).forEach(poly => {
      const q = poly[0].map(([x, y]) => ({ x, y })), A = Math.abs(areaPol(q));
      if (A < 4) return;
      const c = q.reduce((s2, v) => ({ x: s2.x + v.x / q.length, y: s2.y + v.y / q.length }), { x: 0, y: 0 });
      E.push({ t: 'texto', p: { x: c.x, y: c.y + 1 * mm }, s: 'TERRAZA', alto: 2.2, capa: 'textos', ancla: 'medio', negrita: true, fondo: true }, { t: 'texto', p: { x: c.x, y: c.y - 3 * mm }, s: `${fm(A)} m² · ${n.cota + (sig.n.cota - n.cota) >= 0 ? '+' : ''}${fm(sig.n.cota)}`, alto: 1.9, capa: 'textos', ancla: 'medio', fondo: true });
    });
    void n;
  });
  const c0 = cajaDibujo({ titulo: '', entidades: E });
  E.push({ t: 'cota', a: { x: c0.x0, y: c0.y0 }, b: { x: c0.x1, y: c0.y0 }, d: -10 * mm, capa: 'cotas' }, { t: 'cota', a: { x: c0.x0, y: c0.y1 }, b: { x: c0.x0, y: c0.y0 }, d: -10 * mm, capa: 'cotas' });
  E.push(...ejesPlanta(ejesDe(p), c0, mm, 20 * mm), ...radialesPlanta(p, c0, mm, 20 * mm));
  // el nivel de la azotea donde no lo pisen las flechas ni la sala de máquinas
  const estorbos = E.filter(e => e.t === 'linea' || (e.t === 'area' && e.relleno === 'claro')).map(e => (e.t === 'linea' ? [e.a, e.b] : (e as { pts: P[] }).pts));
  E.push({ t: 'nivel', p: puntoLibre(sil, estorbos, { x: c0.x0 + (c0.x1 - c0.x0) * 0.25, y: c0.y0 + (c0.y1 - c0.y0) * 0.75 }), valor: top, capa: 'cotas', nombre: 'Azotea' });
  if (notaQuinta) E.push({ t: 'texto', p: { x: c0.x0, y: c0.y0 - 30 * mm }, s: notaQuinta, alto: 2.2, capa: 'textos' });
  return { titulo: 'Quinta fachada', sub: 'Planta de techos: la torre vista desde arriba', entidades: E, escala: esc, norte: 90, clase: 'techos' };
}

/** planta de cimientos: la platea (b1 × a1 del proyecto) con los muros y las columnas que arrancan en ella */
export function plantaCimientos(p: Proyecto, o: OpcionesPlano = {}): Dibujo {
  const esc = o.escala ?? 100, mm = esc / 1000, E: Ents = [], fondo = zFondo(p), fu = p.fundacion;
  const pl = rect(-fu.a1 / 2, -fu.b1 / 2, fu.a1 / 2, fu.b1 / 2);
  E.push({ t: 'poli', pts: pl, cerrada: true, capa: 'corte' });
  // el edificio de arriba (la planta del nivel más bajo), en trazos
  const iB = nivelesOrden(p)[0].i, sb = puntosSilueta(plantaDeNivel(p, iB).silueta, 3);
  E.push({ t: 'poli', pts: sb, cerrada: true, capa: 'oculto' });
  const arr = p.muros.filter(m => presente(m, fondo + 0.5, p)).flatMap(m => plantaMuro(muroEn(m, fondo + 0.5), 0.5));
  unir(arr).forEach(s => E.push({ t: 'area', pts: s.pts, huecos: s.huecos, relleno: rellenoEst(o), capa: 'corte' }));
  const c0 = cajaDibujo({ titulo: '', entidades: E });
  // cotas: la platea entera y su vuelo respecto del edificio
  const bx = sb.map(q => q.x), by = sb.map(q => q.y);
  E.push(...cadena([pl[0].x, Math.min(...bx), Math.max(...bx), pl[1].x], pl[0].y, 'x', -7 * mm, 0.05), ...cadena([pl[0].y, Math.min(...by), Math.max(...by), pl[2].y], pl[0].x, 'y', 7 * mm, 0.05));
  E.push({ t: 'cota', a: { x: pl[0].x, y: pl[0].y }, b: { x: pl[1].x, y: pl[1].y }, d: -14 * mm, capa: 'cotas' }, { t: 'cota', a: { x: pl[3].x, y: pl[3].y }, b: { x: pl[0].x, y: pl[0].y }, d: -14 * mm, capa: 'cotas' });
  E.push(...ejesPlanta(ejesDe(p), c0, mm, 22 * mm), ...radialesPlanta(p, c0, mm, 22 * mm));
  E.push(...marcasCorte(c0, mm, 26 * mm, o.cortes ?? cortesConLetra(p)));
  // las notas, debajo del dibujo (afuera de la platea, legibles)
  const yN = c0.y0 - 42 * mm;
  [`PLATEA DE FUNDACIÓN DE HORMIGÓN ARMADO ${fm(fu.a1)} × ${fm(fu.b1)} m`,
    `Tensión admisible del suelo: ${String(fu.sigmaAdm ?? 2.5).replace('.', ',')} kg/cm² (estudio de suelos) · espesor y armadura según el cálculo`,
    `Pilotes o vigas de fundación, si hicieran falta, según el estudio de suelos · ver cortes ${(o.cortes ?? cortesConLetra(p)).map(x => `${x.letra}-${x.letra}`).join(' y ')}`].forEach((t, k) => E.push({ t: 'texto', p: { x: c0.x0, y: yN - k * 4.5 * mm }, s: t, alto: k ? 2.5 : 3.2, capa: 'textos', negrita: !k }));
  E.push({ t: 'nivel', p: puntoLibre(pl, arr.map(s => s.pts), { x: c0.x0 + (c0.x1 - c0.x0) * 0.2, y: c0.y0 + (c0.y1 - c0.y0) * 0.2 }), valor: fondo - TERM, capa: 'cotas', nombre: 'Sup. platea' });
  return { titulo: 'Planta de cimientos', sub: `Platea con el arranque de muros y columnas · fondo de platea ${fm(fondo - TERM - PLATEA)} m (espesor dibujado ${fm(PLATEA)} m, s/cálculo)`, entidades: E, escala: esc, norte: 90, clase: 'cimientos' };
}

// ------------------------------------------------------------------ el juego de planos
/** lo que se puede cambiar de un dibujo en el editor de láminas */
export interface AjusteDibujo { quitar?: boolean; titulo?: string; escala?: number | null }
export interface PedidoPlanos {
  plantas: boolean; cortes: boolean; vistas: boolean; quinta: boolean; cimientos: boolean;
  /** corte de fachada con detalle constructivo (escala de detalle) y sus detalles ampliados */
  fachada?: boolean;
  /** escala fija (1:n) para todos; vacío: la que entra, la misma para todos los dibujos de un tipo */
  escala?: number | null;
  relleno?: 'rayado' | 'macizo';
  /** los cortes generales (dirección y posición); vacío: por x = 0 e y = 0 */
  cortesDef?: CorteDef[] | null;
  /** interrumpir los pisos tipo en cortes y vistas (torres altas en hojas chicas) */
  interrumpir?: boolean;
  /** qué vistas (vacío: las cuatro) */
  lados?: Lado[] | null;
  /** todas las plantas distintas (si no: con muchas, las representativas; ver plantasRepresentativas) */
  todasLasPlantas?: boolean;
  /** las plantas de estructura (estructura principal en rojo, vigas en trazos, tipos y secciones) */
  estructura?: boolean;
  /** la implantación (la torre en su contexto) */
  implantacion?: boolean;
  /** vistas y cortes parciales del basamento y del coronamiento, a escala mayor */
  ampliaciones?: boolean;
  /** ajustes de cada dibujo, por su título de siempre: sacarlo, otro título, otra escala */
  ajustes?: Record<string, AjusteDibujo> | null;
}
/** los dibujos pedidos como funciones de la escala (se arman a la escala final, así textos y cotas quedan bien) */
export function dibujosPedidos(p: Proyecto, q: PedidoPlanos, exo?: BarraExo[] | null): { clase: string; hacer: (esc: number) => Dibujo }[] {
  const cs = cortesConLetra(p, q.cortesDef?.length ? q.cortesDef : CORTES_POR_DEFECTO);
  const out: { clase: string; hacer: (esc: number) => Dibujo }[] = [], o = (esc: number): OpcionesPlano => ({ escala: esc, relleno: q.relleno, exo, cortes: cs });
  const gps = q.todasLasPlantas ? gruposDePlantas(p) : plantasRepresentativas(p);
  if (q.plantas) gps.forEach(g => out.push({ clase: 'planta', hacer: esc => plantaArq(p, g.i, g.nombre, o(esc)) }));
  if (q.estructura) gps.forEach(g => out.push({ clase: 'planta', hacer: esc => plantaEstructura(p, g.i, g.nombre, o(esc)) }));
  if (q.cimientos) out.push({ clase: 'planta', hacer: esc => plantaCimientos(p, o(esc)) });
  if (q.quinta) out.push({ clase: 'planta', hacer: esc => quintaFachada(p, o(esc)) });
  const tr = q.interrumpir ? tramoInterrumpido(p) : null, corta = (d: Dibujo) => (tr ? interrumpir(d, tr.zA, tr.zB) : d);
  if (q.cortes) cs.forEach(k => out.push({ clase: 'corte', hacer: esc => corta(corteArq(p, k.eje, k.c, `Corte ${k.letra}-${k.letra}`, o(esc))) }));
  if (q.vistas) (q.lados?.length ? q.lados : (['sur', 'norte', 'este', 'oeste'] as Lado[])).forEach(l => out.push({ clase: 'corte', hacer: esc => corta(vistaArq(p, l, o(esc))) }));
  if (q.implantacion) out.push({ clase: 'implantacion', hacer: esc => implantacion(p, o(esc)) });
  if (q.ampliaciones) {
    const t = tramosTorre(p), l0 = (q.lados?.length ? q.lados[0] : 'sur') as Lado, k0 = cs[0];
    out.push({ clase: 'ampliacion1', hacer: esc => tramoDe(vistaArq(p, l0, o(esc)), t.basamento[0], t.basamento[1], `${NOMBRE_LADO[l0].split(' (')[0]} · basamento`) });
    out.push({ clase: 'ampliacion2', hacer: esc => tramoDe(vistaArq(p, l0, o(esc)), t.coronamiento[0], t.coronamiento[1], `${NOMBRE_LADO[l0].split(' (')[0]} · coronamiento`) });
    if (k0) out.push({ clase: 'ampliacion3', hacer: esc => tramoDe(corteArq(p, k0.eje, k0.c, `Corte ${k0.letra}-${k0.letra}`, o(esc)), t.basamento[0], t.basamento[1], `Corte ${k0.letra}-${k0.letra} · basamento`) });
  }
  if (q.fachada) {
    out.push({ clase: 'detalle', hacer: esc => corteFachada(p, { escala: esc }) });
    (['umbral', 'dintel', 'parapeto'] as const).forEach(cual => out.push({ clase: 'ampliado', hacer: esc => corteFachada(p, { escala: esc, ampliado: cual }) }));
  }
  return out;
}
/**
 * El juego de dibujos a su escala. Textos, burbujas y cotas miden mm del papel: un dibujo cambia con la escala. Para
 * cada clase se busca la primera escala de la serie en la que todos sus dibujos, armados a esa escala, entran en la
 * hoja. El detalle va de 1:20 a 1:50 y los ampliados de 1:5 a 1:10; la escala fija de los planos no manda sobre ellos.
 */
export function juegoAEscala(p: Proyecto, q: PedidoPlanos, escalaDe: (d: Dibujo) => number, exo?: BarraExo[] | null): { dibujo: Dibujo; escala: number; clave: string; rehacer: (esc: number) => Dibujo }[] {
  const ds = dibujosPedidos(p, q, exo);
  const porClase = new Map<string, number>();
  [...new Set(ds.map(x => x.clase))].forEach(cl => {
    const xs = ds.filter(x => x.clase === cl);
    if (q.escala && !['detalle', 'ampliado', 'implantacion'].includes(cl) && !cl.startsWith('ampliacion')) { porClase.set(cl, q.escala); return; }
    const serie = cl === 'detalle' ? ESCALAS_BASE.filter(e => e >= 20 && e <= 50) : cl === 'ampliado' ? [5, 10] : cl.startsWith('ampliacion') ? [50, 100, 200] : cl === 'implantacion' ? [500, 1000, 2000] : ESCALAS_BASE.filter(e => e >= 50);
    const e = serie.find(e => xs.every(x => escalaDe(x.hacer(e)) <= e)) ?? serie[serie.length - 1];
    porClase.set(cl, e);
  });
  const out: { dibujo: Dibujo; escala: number; clave: string; rehacer: (esc: number) => Dibujo }[] = [];
  ds.forEach(x => {
    let e = porClase.get(x.clase) ?? 100, d = x.hacer(e);
    const clave = d.titulo, aj = q.ajustes?.[clave];
    if (aj?.quitar) return;
    if (aj?.escala && aj.escala !== e) { e = aj.escala; d = x.hacer(e); }
    const tit = aj?.titulo?.trim();
    if (tit) d = { ...d, titulo: tit };
    out.push({ dibujo: d, escala: e, clave, rehacer: esc => { const d2 = x.hacer(esc); return tit ? { ...d2, titulo: tit } : d2; } });
  });
  return out;
}
/** compatibilidad: los dibujos a 1:100 */
export function juegoDePlanos(p: Proyecto, q: PedidoPlanos): Dibujo[] { return dibujosPedidos(p, q).map(x => x.hacer(q.escala ?? 100)); }

/** los muros y columnas cortados a la cota «zc» (para el poché de una planta perspectivada), en planta */
export function murosCortados(p: Proyecto, zc: number): P[][] {
  const out: P[][] = [];
  p.muros.filter(m => presente(m, zc, p)).forEach(m => {
    const piso = [...p.niveles].filter(n => n.cota <= zc + 1e-6).sort((a, b) => b.cota - a.cota)[0]?.cota ?? 0;
    plantaMuro(muroEn(m, zc), zc - piso).forEach(s => out.push(s.pts));
  });
  return out;
}
