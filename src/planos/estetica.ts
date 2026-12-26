/**
 * Láminas estéticas: los mismos datos del modelo que las técnicas, pero pensadas para mostrar (un cliente, un jurado, un
 * taller) y no para construir. Lo que cambia, según lo relevado en docs/laminas_esteticas.md:
 *  - una imagen que manda por lámina, sobre un campo de color a sangre, y el texto siempre en el mismo lugar;
 *  - sin ejes, cotas, rótulo ni recuadro: título, un párrafo, pocas cifras, escala gráfica y norte donde hacen falta;
 *  - paleta corta (papel, tinta, un acento y los materiales), la misma en todo el juego; sin rojo ni azul, que en la app
 *    son tracción y compresión;
 *  - luz desde la izquierda a 45° en todas: volúmenes con cara clara y cara en sombra, sombras proyectadas en planta;
 *  - lo cortado en un solo tono oscuro; gente y árboles contados, como escala; los vecinos, apagados.
 * Sale en las mismas primitivas (mm de papel) que las láminas técnicas: el PDF y la vista previa las dibujan igual.
 */
import type { Proyecto } from '../engine/modelo';
import { contornoA, esInclinado } from '../engine/helice';
import { tramoGiro } from '../engine/giroMuro';
import { huecoEn, muroEn, rectangulos, tipoDe, cambiosDeEspesor } from '../engine/modelo';
import { enPlanta } from '../engine/perfil';
import { discretizarCurva } from '../engine/curvas';
import { bandasFachada, calcularPaneleria, tramoEn } from '../engine/carpinteria';
import { carpinteriaDeNivel, plantaDeNivel, puntosSilueta, type Vertice } from '../engine/silueta';
import { espesorLosaEn } from '../engine/losasTipo';
import { tramosBaranda } from '../engine/barandas';
import { geometriaTecho } from '../engine/techo';
import { interseccion as interPol } from '../engine/poligonos';
import { anchoTextoMm, nombreCorto, type Dibujo, type P } from './dibujo';
import { FORMATOS, type Formato, type Hoja, type Prim } from './lamina';
import type { BarraExo } from './exoPlano';
import { corteArq, dentro, gruposDePlantas, haciaAdentro, inclinadoVisible, losasDibujo, nivelesOrden, normalInclinada, pisoDeReferencia, plantaMuro, presente, rect, superficieCubierta, unir, zFondo, zTope, type CorteDef, type Lado } from './generar';

// ------------------------------------------------------------------ paletas
export type NombrePaleta = 'salvia' | 'arena' | 'grafito' | 'noche';
export interface Paleta {
  nombre: string; ayuda: string;
  /** el papel, la tinta de los textos y la de los secundarios, y el único acento */
  papel: string; tinta: string; tinta2: string; acento: string;
  /** el campo de color detrás del dibujo, el suelo y los vecinos */
  cielo: string; suelo: string; ciudad: string; calle: string; vereda: string; verde: string; verdeLuz: string;
  /** el edificio */
  losa: string; piso: string; muro: string; muroLejos: string; vidrio: string; vidrioLuz: string; marco: string; exo: string; interior: string;
  sombra: string; sombraPiso: string; figura: string; mueble: string;
  /** de noche, la parte de las ventanas que está prendida */
  luces?: string;
}
export const PALETAS: Record<NombrePaleta, Paleta> = {
  salvia: { nombre: 'Salvia', ayuda: 'Verdes grisados, piso de madera clara y acento ocre',
    papel: '#f7f6f1', tinta: '#24302b', tinta2: '#5d6a63', acento: '#a8741f', cielo: '#cbd9cf', suelo: '#8c9d8e', ciudad: '#b4c5b9', calle: '#b5c5ba', vereda: '#dde5dd', verde: '#6d8c70', verdeLuz: '#87a588',
    losa: '#fbfaf6', piso: '#ece3d0', muro: '#24302b', muroLejos: '#a7b3a9', vidrio: '#7fa396', vidrioLuz: '#dcebe3', marco: '#50645b', exo: '#c08a33', interior: '#f3ead6', sombra: '#98aa9e', sombraPiso: '#cfc4ad', figura: '#24302b', mueble: '#fdfcf8' },
  arena: { nombre: 'Arena', ayuda: 'Ocres claros y tinta marrón, con el verde de los árboles como acento',
    papel: '#fbf8f2', tinta: '#3b2f26', tinta2: '#75665a', acento: '#5f7140', cielo: '#ebdcc4', suelo: '#b39a75', ciudad: '#d8c4a4', calle: '#d9c8aa', vereda: '#f3e8d5', verde: '#8a9566', verdeLuz: '#a4ae80',
    losa: '#fffdf8', piso: '#f1e4cb', muro: '#3b2f26', muroLejos: '#c2b196', vidrio: '#97a796', vidrioLuz: '#e8ecdf', marco: '#6c6353', exo: '#94632a', interior: '#fbf0d9', sombra: '#bfa884', sombraPiso: '#d9c6a4', figura: '#3b2f26', mueble: '#fffdf8' },
  grafito: { nombre: 'Grafito', ayuda: 'Blancos y grises, como una maqueta de cartón, con un solo color: el mostaza',
    papel: '#ffffff', tinta: '#1d1d1c', tinta2: '#666663', acento: '#b98512', cielo: '#e4e4e1', suelo: '#8b8b87', ciudad: '#cdcdc9', calle: '#c4c4c0', vereda: '#f1f1ee', verde: '#a3a69c', verdeLuz: '#b7baaf',
    losa: '#ffffff', piso: '#f4f2ec', muro: '#1d1d1c', muroLejos: '#b9b9b4', vidrio: '#9aa19f', vidrioLuz: '#eceeed', marco: '#5b5e5d', exo: '#d09a1f', interior: '#faf7ee', sombra: '#b0b0ac', sombraPiso: '#d8d5cc', figura: '#1d1d1c', mueble: '#ffffff' },
  noche: { nombre: 'Noche', ayuda: 'Fondo oscuro y ventanas prendidas: para proyectar o para una lámina de impacto (gasta mucha tinta)',
    papel: '#1c2322', tinta: '#f3ecdc', tinta2: '#aab3ad', acento: '#e2b04f', cielo: '#26302e', suelo: '#121716', ciudad: '#33403d', calle: '#2f3a37', vereda: '#3b4744', verde: '#3f5a4b', verdeLuz: '#4d6a59',
    losa: '#c9c5b8', piso: '#e9d9b0', muro: '#0f1413', muroLejos: '#6b675b', vidrio: '#3a4a47', vidrioLuz: '#60736e', marco: '#161c1b', exo: '#d6a24a', interior: '#f0d592', sombra: '#1b2321', sombraPiso: '#c9b88d', figura: '#0f1413', mueble: '#f7edd0', luces: '#f1cf7d' },
};
const canales = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
/** mezcla de dos colores: 0 el primero, 1 el segundo */
export const mezcla = (a: string, b: string, t: number) => { const A = canales(a), B = canales(b), k = Math.max(0, Math.min(1, t)); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * k).toString(16).padStart(2, '0')).join(''); };
const luminancia = (h: string) => { const [r, g, b] = canales(h).map(v => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
/** contraste entre dos colores (WCAG: 4,5 o más para textos) */
export const contraste = (a: string, b: string) => { const x = luminancia(a), y = luminancia(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
/** de la tinta y el papel, el que mejor se lee sobre un color */
const sobre = (fondo: string, q: Paleta) => (contraste(q.tinta, fondo) >= contraste(q.papel, fondo) ? q.tinta : q.papel);
/** los colores de cada capa del 3D con esta paleta (para las imágenes de lineas3d) */
export const colores3D = (q: Paleta): Record<string, number> => { const n = (h: string) => parseInt(h.slice(1), 16); return { Muros: n(q.luces ? '#8f897a' : mezcla(q.muro, q.muroLejos, 0.65)), Losas: n(q.losa), Entrepiso: n(mezcla(q.losa, q.muroLejos, 0.5)), Fachada: n(q.luces ? q.luces : mezcla(q.vidrio, q.vidrioLuz, 0.35)), Barandas: n(q.marco), Techo: n(q.suelo), Exoesqueleto: n(q.exo), Artefactos: n(q.muroLejos), Extra: n(q.vereda) }; };

// ------------------------------------------------------------------ figuras en metros
type Fig =
  | { t: 'area'; pts: P[]; huecos?: P[][]; c: string }
  | { t: 'linea'; pts: P[]; cerrada?: boolean; g: number; c: string }
  | { t: 'texto'; p: P; s: string; alto: number; c: string; ancla?: 'inicio' | 'medio' | 'fin'; negrita?: boolean }
  | { t: 'imagen'; p0: P; p1: P; jpeg: string; ancho: number; alto: number; alfa?: string; png?: string };
interface Caja { x0: number; y0: number; x1: number; y1: number }
/** un número fijo entre 0 y 1 para cada semilla: lo «casual» (ventanas, gente, árboles) sale siempre igual */
const azar = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const cajaDe = (ps: P[]): Caja => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; ps.forEach(q => { x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x); y1 = Math.max(y1, q.y); }); return { x0, y0, x1, y1 }; };
const circulo = (x: number, y: number, r: number, n = 20): P[] => Array.from({ length: n }, (_, i) => ({ x: x + r * Math.cos((i / n) * 2 * Math.PI), y: y + r * Math.sin((i / n) * 2 * Math.PI) }));
/** las figuras a escala 1:n, con el punto (x0, y0) del dibujo en (ox, oy) del papel */
function alPapel(fs: Fig[], n: number, ox: number, oy: number, x0: number, y0: number): Prim[] {
  const k = 1000 / n, X = (q: P): P => ({ x: ox + (q.x - x0) * k, y: oy + (q.y - y0) * k });
  return fs.map((f): Prim => f.t === 'area' ? { t: 'relleno', pts: f.pts.map(X), ...(f.huecos?.length ? { huecos: f.huecos.map(h => h.map(X)) } : {}), gris: 0.5, rgb: f.c }
    : f.t === 'linea' ? { t: 'trazo', pts: f.pts.map(X), cerrado: !!f.cerrada, grosor: f.g, tipo: 'continua', gris: 0, rgb: f.c }
    : f.t === 'texto' ? { t: 'texto', p: X(f.p), s: f.s, alto: f.alto, ancla: f.ancla ?? 'inicio', rot: 0, negrita: !!f.negrita, gris: 0, rgb: f.c }
    : { ...f, p0: X(f.p0), p1: X(f.p1) });
}
/** un polígono recortado a otro (los dos en las mismas unidades) */
function recortar(pts: P[], huecos: P[][] | undefined, a: P[]): { pts: P[]; huecos: P[][] }[] {
  const g = (q: P[]) => q.map(v => [v.x, v.y] as [number, number]), sin = (r: [number, number][]) => r.slice(0, -1).map(([x, y]) => ({ x, y }));
  return (interPol([g(pts), ...(huecos ?? []).map(g)], [g(a)]) ?? []).map(r => ({ pts: sin(r[0]), huecos: r.slice(1).map(sin) }));
}
/** la envolvente convexa de unos puntos (cadena monótona) */
function capsula(ps: P[]): P[] {
  const o = [...ps].sort((a, b) => a.x - b.x || a.y - b.y), giro = (a: P, b: P, c: P) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  const media = (xs: P[]) => { const h: P[] = []; xs.forEach(q => { while (h.length > 1 && giro(h[h.length - 2], h[h.length - 1], q) <= 1e-12) h.pop(); h.push(q); }); return h.slice(0, -1); };
  return [...media(o), ...media(o.reverse())];
}
/** la sombra de un contorno corrido por un vector: lo que barre al moverse */
export function sombraDe(pol: P[], vx: number, vy: number): { pts: P[]; huecos: P[][] }[] {
  const mov = pol.map(q => ({ x: q.x + vx, y: q.y + vy }));
  // un contorno convexo (una columna, una torre rectangular): lo que barre es la cápsula convexa de los dos, sin unir pedazos
  let mas = false, menos = false; pol.forEach((p0, i) => { const p1 = pol[(i + 1) % pol.length], p2 = pol[(i + 2) % pol.length], c = (p1.x - p0.x) * (p2.y - p1.y) - (p1.y - p0.y) * (p2.x - p1.x); if (c > 1e-9) mas = true; if (c < -1e-9) menos = true; });
  if (!(mas && menos)) return [{ pts: capsula([...pol, ...mov]), huecos: [] }];
  return unir([{ pts: pol }, { pts: mov }, ...pol.map((a, i) => { const j = (i + 1) % pol.length; return { pts: [a, pol[j], mov[j], mov[i]] }; })
    .filter(r => Math.abs((r.pts[1].x - r.pts[0].x) * vy - (r.pts[1].y - r.pts[0].y) * vx) > 1e-9)]);
}

/** el contorno del vidrio a la cota z, sacado de la fachada (también en las torres curvas, donde cambia dentro del piso) */
function vidrioEn(p: Proyecto, z: number): P[] | null {
  const b = bandasFachada(p).find(x => x.z0 <= z && x.z1 >= z && x.a.length >= 3 && x.a.length === x.b.length); if (!b) return null;
  const t = (z - b.z0) / Math.max(1e-6, b.z1 - b.z0); return b.a.map((v, i) => ({ x: v.x + (b.b[i].x - v.x) * t, y: v.y + (b.b[i].y - v.y) * t }));
}
/** el nombre de un piso como se dice: «17º» es «Piso 17» */
const nombrePiso = (s: string, max = 18) => { const t = nombreCorto(s, max), m = /^(\d+)\s*[º°]?$/.exec(t); return m ? `Piso ${m[1]}` : t; };

// ------------------------------------------------------------------ gente y árboles
/** una persona de 1,70 m, caminando o parada */
function persona(x: number, y: number, s: number, c: string): Fig[] {
  const k = 0.93 + azar(s) * 0.1, d = azar(s + 7) > 0.5 ? 1 : -1, paso = azar(s + 3) > 0.4 ? 0.2 : 0.07;
  const cu: [number, number][] = [[-0.2, 1.4], [-0.25, 0.86], [-0.16, 0.84], [-0.16 - paso * 0.5, 0.02], [-0.02 - paso * 0.5, 0], [0, 0.72], [0.06 + paso, 0], [0.2 + paso, 0.02], [0.16, 0.84], [0.25, 0.9], [0.2, 1.4], [0.07, 1.48], [-0.07, 1.48]];
  return [{ t: 'area', pts: circulo(x + 0.02 * d, y + 1.6 * k, 0.115, 12), c }, { t: 'area', pts: cu.map(([a, b]) => ({ x: x + a * d, y: y + b * k })), c }];
}
/** un árbol de alzado: tronco y copa en dos tonos, la luz de la izquierda */
function arbol(x: number, h: number, s: number, q: Paleta): Fig[] {
  const r = h * 0.27, cy = h - r * 1.15, bolas = [[0, 0, 1], [-0.62, -0.32, 0.68], [0.6, -0.36, 0.7], [0.18, 0.42, 0.7], [-0.3, 0.32, 0.66]].map(([a, b, k]) => circulo(x + a * r * (0.9 + azar(s + a) * 0.25), cy + b * r, r * k, 18));
  const copa = unir(bolas.map(pts => ({ pts })));
  return [{ t: 'area', pts: [{ x: x - 0.13, y: 0 }, { x: x + 0.13, y: 0 }, { x: x + 0.07, y: cy }, { x: x - 0.07, y: cy }], c: mezcla(q.verde, q.tinta, 0.45) },
    ...copa.map((p): Fig => ({ t: 'area', pts: p.pts, c: q.verde })), { t: 'area', pts: circulo(x - r * 0.38, cy + r * 0.3, r * 0.55, 18), c: q.verdeLuz }];
}

// ------------------------------------------------------------------ la fachada
const EJES: Record<Lado, { w: (q: P) => number; hx: number; hy: number; rx: number; ry: number }> = {
  sur: { w: q => q.x, hx: 0, hy: -1, rx: 1, ry: 0 }, norte: { w: q => -q.x, hx: 0, hy: 1, rx: -1, ry: 0 },
  este: { w: q => q.y, hx: 1, hy: 0, rx: 0, ry: 1 }, oeste: { w: q => -q.y, hx: -1, hy: 0, rx: 0, ry: -1 } };
interface Escena { figs: Fig[]; caja: Caja }
/** la torre de frente: cada paño con el tono de la luz que recibe, de atrás hacia adelante, y las losas y el exo encima */
export function fachadaEstetica(p: Proyecto, lado: Lado, q: Paleta, exo: BarraExo[] | null | undefined): Escena {
  const e = EJES[lado], prof = (v: P) => v.x * e.hx + v.y * e.hy, top = zTope(p);
  const pila: { d: number; f: Fig }[] = [], losas = losasDibujo(p, 0);
  const c0 = (() => { const s = losas.length ? losas[0].pol : [{ x: 0, y: 0 }]; const c = cajaDe(s); return { x: (c.x0 + c.x1) / 2, y: (c.y0 + c.y1) / 2 }; })();
  const frente = (a: P) => (a.x - c0.x) * e.hx + (a.y - c0.y) * e.hy > -0.05;
  // 1 · la estructura de los pisos sin vidrio (una planta baja libre): se ve por detrás de todo
  const cotas = [...new Set(losas.map(l => l.z))].sort((a, b) => a - b);
  p.muros.forEach(m => {
    const z0 = Math.max(0, m.zDesde ?? zFondo(p)), z1 = Math.min(top, m.zHasta ?? top);
    const zs = [z0, ...cotas.filter(z => z > z0 + 1e-6 && z < z1 - 1e-6), z1];
    for (let k = 0; k + 1 < zs.length; k++) {
      if (esInclinado(m)) {
        const zm = (zs[k] + zs[k + 1]) / 2, ab = contornoA(m, zs[k], zm), ar = contornoA(m, zs[k + 1], zm), a = ab.map(e.w), b = ar.map(e.w);
        pila.push({ d: Math.max(...ab.map(prof), ...ar.map(prof)) - 1000, f: { t: 'area', pts: [{ x: Math.min(...a), y: zs[k] }, { x: Math.max(...a), y: zs[k] }, { x: Math.max(...b), y: zs[k + 1] }, { x: Math.min(...b), y: zs[k + 1] }], c: q.muroLejos } });
        continue;
      }
      const mm = muroEn(m, (zs[k] + zs[k + 1]) / 2), pts = tipoDe(mm) === 'perfil' ? discretizarCurva(enPlanta(mm).v) : rectangulos(mm).flatMap(r => rect(r.x - r.ax / 2, r.y - r.ay / 2, r.x + r.ax / 2, r.y + r.ay / 2));
      if (!pts.length) continue;
      const ws = pts.map(e.w), d = Math.max(...pts.map(prof));
      pila.push({ d: d - 1000, f: { t: 'area', pts: rect(Math.min(...ws), zs[k], Math.max(...ws), zs[k + 1]), c: q.muroLejos } });
    }
  });
  // 2 · los paños: claro el que mira a la luz (de la izquierda, a 45°), oscuro el que se aleja, y una variación chica
  const bandas = bandasFachada(p), r = calcularPaneleria(bandas, p.paneleria && p.paneleria.modulo > 0 ? p.paneleria : { modulo: 1.5 });
  const lx = (e.hx - e.rx) / Math.SQRT2, ly = (e.hy - e.ry) / Math.SQRT2;
  r.paneles.filter(pa => pa.p.every(frente) || inclinadoVisible(pa.p, e.hx, e.hy)).forEach((pa, i) => {
    const a = pa.p[0], b = pa.p.reduce((m, v) => (Math.hypot(v.x - a.x, v.y - a.y) > Math.hypot(m.x - a.x, m.y - a.y) ? v : m), a), L = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    let nx = (b.y - a.y) / L, ny = -(b.x - a.x) / L; if (nx * (a.x - c0.x) + ny * (a.y - c0.y) < 0) { nx = -nx; ny = -ny; }
    // (un paño inclinado que mira para arriba: su normal de verdad, más la luz del cielo)
    const ni = pa.p.every(frente) ? null : normalInclinada(pa.p), luz = ni ? Math.min(1, Math.max(0, ni.x * lx + ni.y * ly) + ni.z * 0.6) : Math.max(0, nx * lx + ny * ly), z = azar(i + 1);
    const vidrio = q.luces && z > 0.62 ? mezcla(q.luces, q.vidrio, z > 0.9 ? 0.45 : azar(i + 50) * 0.25) : mezcla(q.vidrio, q.vidrioLuz, luz * 0.75 + (z - 0.5) * 0.16);
    pila.push({ d: pa.p.reduce((s, v) => s + prof(v), 0) / pa.p.length, f: { t: 'area', pts: pa.p.map(v => ({ x: e.w(v), y: v.z })), c: pa.opaco ? mezcla(q.muroLejos, q.losa, luz * 0.8) : vidrio } });
  });
  // la sombra que tira cada losa sobre el vidrio retirado
  bandas.forEach(bd => {
    const tr = tramoEn(p, bd.z0), ret = tr?.modo === 'losa' ? Math.max(0, tr.retiro ?? p.carpinteriaRetiro ?? 0) : 0; if (ret < 0.05) return;
    const ws = [...bd.a, ...bd.b].map(e.w), y1 = bd.z1 - espesorLosaEn(p, bd.z1);
    pila.push({ d: Math.max(...bd.a.map(prof)) + 0.01, f: { t: 'area', pts: rect(Math.min(...ws), y1 - Math.min(ret, (bd.z1 - bd.z0) * 0.5), Math.max(...ws), y1), c: mezcla(q.vidrio, q.tinta, q.luces ? 0 : 0.45) } });
  });
  r.montantes.forEach(([a, b]) => { if (frente(a) && frente(b)) pila.push({ d: Math.max(prof(a), prof(b)) + 0.02, f: { t: 'linea', pts: [{ x: e.w(a), y: a.z }, { x: e.w(b), y: b.z }], g: 0.13, c: q.marco } }); });
  // 3 · los cantos de losa y las barandas
  losas.forEach(({ n, z, pol }) => {
    const ws = pol.map(e.w), a = Math.min(...ws), b = Math.max(...ws), d = Math.max(...pol.map(prof));
    // una losa que queda detrás del vidrio (una fachada que pasa de largo): solo la línea del piso, de punta a punta
    const bd = bandas.find(x => Math.abs(x.z0 - z) < 0.05) ?? bandas.find(x => x.z0 < z && x.z1 > z);
    if (bd && z > 0.01) { const vs = bd.z1 - bd.z0 > 0 && Math.abs(bd.z0 - z) < 0.05 ? bd.a : bd.b, dv = Math.max(...vs.map(prof)); if (d < dv + 0.03) { const wv = vs.map(e.w); pila.push({ d: dv + 0.03, f: { t: 'linea', pts: [{ x: Math.min(...wv), y: z }, { x: Math.max(...wv), y: z }], g: 0.18, c: mezcla(q.marco, q.vidrio, 0.3) } }); return; } }
    pila.push({ d: d + 0.05, f: { t: 'area', pts: rect(a, z - espesorLosaEn(p, z), b, z), c: q.losa } });
    if (z === n.cota) tramosBaranda(plantaDeNivel(p, p.niveles.indexOf(n)).silueta, n.barandas).forEach(t => { const f = t.puntos.filter(frente); if (f.length < 2) return; const w2 = f.map(e.w), H = n.barandas?.alto ?? 1; pila.push({ d: d + 0.06, f: { t: 'linea', pts: [{ x: Math.min(...w2), y: z + H }, { x: Math.max(...w2), y: z + H }], g: 0.18, c: q.marco } }); });
  });
  pila.sort((a, b) => a.d - b.d);
  const figs = pila.map(x => x.f);
  // 4 · el techo de remate y el exoesqueleto, por delante
  if (p.techo && p.techo.tipo !== 'plano') {
    const iT = p.niveles.findIndex(n => n.cota === top), g = geometriaTecho(puntosSilueta(carpinteriaDeNivel(p, iT)?.v ?? plantaDeNivel(p, iT).silueta, 2), p.techo);
    [...g.caras, ...g.cierres].map(c => ({ c, d: c.reduce((s, v) => s + prof(v), 0) / c.length })).sort((a, b) => a.d - b.d).forEach(({ c }) => figs.push({ t: 'area', pts: c.map(v => ({ x: e.w(v), y: top + v.z })), c: mezcla(q.suelo, q.losa, 0.25) }));
  }
  const barras: P[] = [];
  (exo ?? []).filter(b => frente(b.a) && frente(b.b) && Math.max(b.a.z, b.b.z) > 0).map(b => ({ b, d: (prof(b.a) + prof(b.b)) / 2 })).sort((x, y) => x.d - y.d).forEach(({ b }) => {
    const A = { x: e.w(b.a), y: Math.max(0, b.a.z) }, B = { x: e.w(b.b), y: Math.max(0, b.b.z) }, L = Math.hypot(B.x - A.x, B.y - A.y); if (L < 1e-6) return;
    const rr = Math.max(b.r, 0.12), nx = (-(B.y - A.y) / L) * rr, ny = ((B.x - A.x) / L) * rr;
    figs.push({ t: 'area', pts: [{ x: A.x + nx, y: A.y + ny }, { x: B.x + nx, y: B.y + ny }, { x: B.x - nx, y: B.y - ny }, { x: A.x - nx, y: A.y - ny }], c: q.exo });
    barras.push(A, B);
  });
  const ps = [...figs.flatMap(f => (f.t === 'area' || f.t === 'linea' ? [cajaDe(f.pts)].flatMap(c => [{ x: c.x0, y: c.y0 }, { x: c.x1, y: c.y1 }]) : [])), ...barras];
  return { figs, caja: ps.length ? cajaDe(ps) : { x0: -10, y0: 0, x1: 10, y1: top || 10 } };
}
/** los vecinos vistos desde ese lado, planos y apagados, recortados al ancho que se muestra */
function vecinosDe(p: Proyecto, lado: Lado, x0: number, x1: number, yMax: number, q: Paleta): Fig[] {
  const e = EJES[lado];
  return (p.contexto?.edificios ?? []).filter(v => v.v.length >= 3).map(v => { const ws = v.v.map(e.w); return { a: Math.max(x0, Math.min(...ws)), b: Math.min(x1, Math.max(...ws)), h: Math.min(yMax, Math.max(v.altura, ...(v.retiros ?? []).map(r => r.altura))), d: Math.max(...v.v.map(s => s.x * e.hx + s.y * e.hy)) }; })
    .filter(v => v.b - v.a > 0.2).sort((a, b) => a.d - b.d).map((v, i, t): Fig => ({ t: 'area', pts: rect(v.a, 0, v.b, v.h), c: mezcla(q.ciudad, q.cielo, 0.45 * (1 - i / Math.max(1, t.length - 1))) }));
}

// ------------------------------------------------------------------ el corte
/** la torre cortada: los ambientes iluminados, el núcleo del fondo apagado y lo cortado en un solo tono */
export function corteEstetico(p: Proyecto, k: CorteDef, q: Paleta, exo: BarraExo[] | null | undefined): Escena {
  const d = corteArq(p, k.eje, k.c, '', { escala: 200, relleno: 'macizo', exo }), figs: Fig[] = [];
  const u = (v: P) => (k.eje === 'x' ? v.y : v.x) - k.c, w = (v: P) => (k.eje === 'x' ? v.x : -v.y), top = zTope(p);
  // el ancho cortado de cada losa: de ahí salen los ambientes, de piso a techo
  const cruces = (pol: P[]) => { const o: number[] = []; pol.forEach((a, i) => { const b = pol[(i + 1) % pol.length], ua = u(a), ub = u(b); if ((ua < 0) !== (ub < 0)) o.push(w(a) + (w(b) - w(a)) * (ua / (ua - ub))); }); return o.sort((a, b) => a - b); };
  const pisos = losasDibujo(p).map(l => ({ z: l.z, xs: cruces(l.pol) })).filter(l => l.xs.length >= 2);
  const bandas = bandasFachada(p);
  pisos.forEach((a, i) => {
    const b = pisos[i + 1]; if (!b || b.z - a.z < 0.5) return;
    if (a.z >= -1e-6 && !bandas.some(x => x.z0 <= a.z + 1 && x.z1 >= a.z + 1)) return;      // piso abierto, sin vidrio
    const A0 = a.xs[0], A1 = a.xs[a.xs.length - 1], B0 = b.xs[0], B1 = b.xs[b.xs.length - 1], ss = a.z < -1e-6;
    figs.push({ t: 'area', pts: ss ? rect(A0, a.z, A1, b.z) : [{ x: A0, y: a.z }, { x: A1, y: a.z }, { x: Math.max(B1, B0 + 1), y: b.z }, { x: B0, y: b.z }], c: ss ? mezcla(q.interior, q.suelo, 0.45) : q.interior });
  });
  // lo de atrás del plano: los muros y columnas, en un tono suave
  p.muros.forEach(m => {
    const za = Math.max(zFondo(p), m.zDesde ?? -Infinity), zb = Math.min(top, m.zHasta ?? top), zs = m.gira?.tramos.length ? [za, ...cambiosDeEspesor(m, za, zb), zb] : [za, zb];
    if (esInclinado(m)) {
      // (lo que queda detrás del plano: la columna entera, inclinada)
      zs.slice(1).forEach((z1, j) => { const zm = (zs[j] + z1) / 2, ab = contornoA(m, zs[j], zm), ar = contornoA(m, z1, zm); if (![...ab, ...ar].some(v => u(v) > 0)) return; const a = ab.map(w), b = ar.map(w); figs.push({ t: 'area', pts: [{ x: Math.min(...a), y: zs[j] }, { x: Math.max(...a), y: zs[j] }, { x: Math.max(...b), y: z1 }, { x: Math.min(...b), y: z1 }], c: mezcla(q.interior, q.muroLejos, 0.55) }); });
      return;
    }
    zs.slice(1).forEach((z1, j) => { const z0 = zs[j], mm = muroEn(m, (z0 + z1) / 2);
    const pts = tipoDe(mm) === 'perfil' ? discretizarCurva(enPlanta(mm).v) : rectangulos(mm).flatMap(r => rect(r.x - r.ax / 2, r.y - r.ay / 2, r.x + r.ax / 2, r.y + r.ay / 2)), at = pts.filter(v => u(v) > 0);
    if (at.length < 2) return; const ws = at.map(w), a = Math.min(...ws), b = Math.max(...ws);
    if (b - a > 0.05) figs.push({ t: 'area', pts: rect(a, z0, b, z1), c: mezcla(q.interior, q.muroLejos, 0.55) }); });
  });
  // la gente, unas pocas por piso
  pisos.forEach((a, i) => {
    const b = pisos[i + 1], h = b ? b.z - a.z : 0; if (!b || h < 2.4 || a.z < -1e-6) return;
    const x0 = Math.max(a.xs[0], b.xs[0]) + 1, x1 = Math.min(a.xs[a.xs.length - 1], b.xs[b.xs.length - 1]) - 1; if (x1 - x0 < 3) return;
    const nG = 1 + Math.floor(azar(i * 5 + 1) * 3);
    for (let g = 0; g < nG; g++) figs.push(...persona(x0 + (x1 - x0) * azar(i * 17 + g * 3 + 2), a.z, i * 9 + g, mezcla(q.figura, q.interior, 0.25)));
  });
  // del corte técnico: lo cortado, el exo del fondo, el vidrio y el techo (sin ejes, cotas ni rayados)
  d.entidades.forEach(x => {
    if (x.t === 'area' && x.relleno === 'claro') figs.push({ t: 'area', pts: x.pts, c: mezcla(q.exo, q.cielo, 0.35) });
    else if (x.t === 'area' && x.capa === 'corte') figs.push({ t: 'area', pts: x.pts, huecos: x.huecos, c: x.relleno === 'metal' ? q.exo : q.muro });
    else if (x.t === 'linea' && x.capa === 'contorno') figs.push({ t: 'linea', pts: [x.a, x.b], g: 0.35, c: q.luces ? q.vidrioLuz : q.marco });
    else if (x.t === 'linea' && x.capa === 'corte') figs.push({ t: 'linea', pts: [x.a, x.b], g: 0.7, c: q.muro });
  });
  return { figs, caja: cajaDe(figs.flatMap(f => (f.t === 'area' || f.t === 'linea' ? f.pts : []))) };
}

// ------------------------------------------------------------------ la planta
export interface OpcionesPlantaEstetica { muebles?: boolean; exo?: BarraExo[] | null; altoTexto?: number }
/** la planta de un piso como la lee quien no lee planos: piso, muros con su sombra, vidrio y muebles de referencia */
export function plantaEstetica(p: Proyecto, i: number, q: Paleta, o: OpcionesPlantaEstetica = {}): Escena {
  const n = p.niveles[i], z = n.cota, zc = z + 1.2, top = zTope(p), azotea = z >= top - 1e-6, figs: Fig[] = [];
  const sil = puntosSilueta(plantaDeNivel(p, i).silueta, 3), at = o.altoTexto ?? 3;
  const carp0 = azotea ? null : carpinteriaDeNivel(p, i)?.v, carp = azotea ? null : vidrioEn(p, zc) ?? (carp0 && carp0.length >= 3 && tramoEn(p, zc)?.modo !== 'sin' ? puntosSilueta(carp0 as Vertice[], 3) : null);
  // la losa flota sobre el fondo con su sombra
  const S = Math.max(0.8, Math.min(2.2, (cajaDe(sil).x1 - cajaDe(sil).x0) * 0.05));
  sombraDe(sil, S, -S).forEach(s => figs.push({ t: 'area', pts: s.pts, huecos: s.huecos, c: q.sombra }));
  figs.push({ t: 'area', pts: sil, c: azotea ? mezcla(q.losa, q.vereda, 0.4) : q.losa });
  // el piso: lo que hay de losa adentro del vidrio (los vacíos quedan del color del fondo)
  if (carp) recortar(carp, undefined, sil).forEach(x => figs.push({ t: 'area', ...x, c: q.piso }));
  const huecos = (p.huecosLosa ?? []).filter(h => huecoEn(h, z) && h.v.length >= 3);
  // lo cortado: muros, columnas y el exo
  const muros = azotea ? [] : p.muros.filter(m => presente(m, zc, p)).flatMap(m => plantaMuro(muroEn(m, zc), 1.2));
  const barras = (o.exo ?? []).flatMap(b => { if ((b.a.z - zc) * (b.b.z - zc) > 0 || Math.abs(b.b.z - b.a.z) < 1e-6) return []; const t = (zc - b.a.z) / (b.b.z - b.a.z), x = b.a.x + (b.b.x - b.a.x) * t, y = b.a.y + (b.b.y - b.a.y) * t, r = Math.max(b.r, 0.12); return [rect(x - r, y - r, x + r, y + r)]; });
  // sus sombras sobre el piso (luz desde arriba a la izquierda), sin salir de la losa
  const cortados = unir(muros), piso = carp ? recortar(haciaAdentro(carp, 0.7), undefined, sil).map(x => x.pts) : [];
  const tubos = p.muros.filter(m => tipoDe(m) === 'tubo-rect' && !tramoGiro(m, azotea ? top - 0.5 : zc) && presente(m, azotea ? top - 0.5 : zc, p)).map(m => ({ m, r: rect(m.x - m.largo / 2, m.y - (m.ladoY ?? m.largo) / 2, m.x + m.largo / 2, m.y + (m.ladoY ?? m.largo) / 2) }));
  if (azotea) tubos.forEach(({ r }) => sombraDe(r, 1.6, -1.6).forEach(s => recortar(s.pts, s.huecos, sil).forEach(x => figs.push({ t: 'area', ...x, c: mezcla(q.sombraPiso, q.losa, 0.3) }))));
  else unir(cortados.flatMap(m => sombraDe(m.pts, 0.55, -0.55))).forEach(s => recortar(s.pts, s.huecos, sil).forEach(x => figs.push({ t: 'area', ...x, c: q.sombraPiso })));
  huecos.forEach(h => figs.push({ t: 'area', pts: h.v.map(v => ({ x: v.x, y: v.y })), c: h.tipo === 'ascensor' || h.tipo === 'pleno' ? mezcla(q.muroLejos, q.piso, 0.35) : q.cielo }, { t: 'linea', pts: h.v.map(v => ({ x: v.x, y: v.y })), cerrada: true, g: 0.18, c: q.marco }));
  if (o.muebles !== false) piso.forEach(z2 => figs.push(...mueblesDe(z2, [...cortados.map(m => m.pts), ...tubos.map(t => t.r), ...huecos.map(h => h.v), ...barras], Math.abs(z) < 0.5, q)));
  if (azotea) tubos.forEach(({ r }) => figs.push({ t: 'area', pts: r, c: q.muroLejos }));
  cortados.forEach(m => figs.push({ t: 'area', pts: m.pts, huecos: m.huecos, c: q.muro }));
  if (carp) figs.push({ t: 'linea', pts: carp, cerrada: true, g: 0.7, c: q.luces ? q.vidrioLuz : q.vidrio }, { t: 'linea', pts: carp, cerrada: true, g: 0.18, c: q.luces ? q.losa : q.marco });
  tramosBaranda(plantaDeNivel(p, i).silueta, n.barandas).forEach(t => figs.push({ t: 'linea', pts: t.puntos, cerrada: t.cerrado, g: 0.25, c: q.marco }));
  barras.forEach(pts => figs.push({ t: 'area', pts, c: q.exo }));
  // un solo rótulo adentro, donde hay lugar: el núcleo (o la sala de máquinas en la azotea)
  tubos.slice(0, 1).forEach(({ m }) => figs.push({ t: 'texto', p: { x: m.x, y: m.y }, s: azotea ? 'Sala de máquinas' : 'Núcleo', alto: at, c: azotea ? sobre(q.muroLejos, q) : q.luces ? q.muro : q.tinta, ancla: 'medio', negrita: true }));
  return { figs, caja: cajaDe([...sil, ...(carp ?? []), ...sil.map(v => ({ x: v.x + S, y: v.y - S })), ...barras.flat()]) };
}
/** mesas, sillones y plantas donde entran, lejos de muros, huecos y columnas: dan la escala, no son un proyecto de interiores */
export function mueblesDe(zona: P[], estorbos: P[][], entrada: boolean, q: Paleta): Fig[] {
  const out: Fig[] = [], c = cajaDe(zona), px = 5.2, py = 4.6, cajas = estorbos.filter(e => e.length).map(cajaDe), borde = mezcla(q.mueble, q.tinta, q.luces ? 0.5 : 0.38);
  const pieza = (pts: P[], col = q.mueble) => out.push({ t: 'area', pts, c: col }, { t: 'linea', pts, cerrada: true, g: 0.13, c: borde });
  const nx = Math.floor((c.x1 - c.x0) / px), ny = Math.floor((c.y1 - c.y0) / py), ox = (c.x0 + c.x1) / 2 - ((nx - 1) * px) / 2, oy = (c.y0 + c.y1) / 2 - ((ny - 1) * py) / 2;
  let puestos = 0;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = ox + i * px, y = oy + j * py, w = 1.95, h = 1.6, r = rect(x - w, y - h, x + w, y + h);
    if (![...r, { x, y: y - h }, { x, y: y + h }, { x: x - w, y }, { x: x + w, y }].every(v => dentro(v, zona))) continue;
    if (cajas.some(b => b.x0 < x + w + 0.5 && b.x1 > x - w - 0.5 && b.y0 < y + h + 0.5 && b.y1 > y - h - 0.5)) continue;
    if (puestos++ > 120) return out;
    const s = i * 13 + j * 7, sala = entrada || azar(s) > 0.78;
    if (entrada && azar(s + 2) > 0.6) { out.push({ t: 'area', pts: circulo(x, y, 0.7, 16), c: q.verde }, { t: 'area', pts: circulo(x - 0.18, y + 0.18, 0.38, 14), c: q.verdeLuz }); continue; }
    if (sala) {
      // dos sillones enfrentados y una mesa baja
      [1, -1].forEach(d => { pieza(rect(x - 1.05, y + d * 1.05 - 0.42, x + 1.05, y + d * 1.05 + 0.42)); out.push({ t: 'linea', pts: [{ x: x - 0.95, y: y + d * 1.27 }, { x: x + 0.95, y: y + d * 1.27 }], g: 0.13, c: borde }); });
      pieza(circulo(x, y, 0.38, 18), mezcla(q.mueble, q.piso, 0.4));
      out.push({ t: 'area', pts: circulo(x + 1.55, y - 1.05, 0.32, 14), c: q.verde });
    } else {
      // una mesa larga con seis sillas
      for (let k = -1; k <= 1; k++) [1, -1].forEach(d => pieza(circulo(x + k * 0.95, y + d * 0.92, 0.24, 14), mezcla(q.mueble, q.piso, 0.35)));
      pieza(rect(x - 1.45, y - 0.6, x + 1.45, y + 0.6));
    }
  }
  return out;
}

// ------------------------------------------------------------------ el lugar
/** la torre en su manzana, vista de arriba: los vecinos apagados con su sombra, la calle de referencia y la torre en claro */
export function lugarEstetico(p: Proyecto, ventana: Caja, q: Paleta, altoTexto: number, mm: number): Fig[] {
  const V = rect(ventana.x0, ventana.y0, ventana.x1, ventana.y1), figs: Fig[] = [], top = zTope(p);
  const suma = (pts: P[], c: string, huecos?: P[][]) => recortar(pts, huecos, V).forEach(r => figs.push({ t: 'area', ...r, c }));
  const losas = losasDibujo(p, 0), huella = unir(losas.map(l => ({ pts: l.pol })));
  const ys = (losas[0]?.pol ?? [{ x: 0, y: 0 }]).map(v => v.y), yS = Math.min(...ys) - 6;
  const vec = (p.contexto?.edificios ?? []).filter(v => v.v.length >= 3).map(v => ({ ...v, h: Math.max(v.altura, ...(v.retiros ?? []).map(r => r.altura)), c: cajaDe(v.v) })).sort((a, b) => a.h - b.h);
  // la calle solo si no pisa a un vecino (el modelo no guarda las calles: es una referencia)
  const calle = !vec.some(v => v.c.y0 < yS && v.c.y1 > yS - 12);
  if (calle) {
    suma(rect(ventana.x0, yS - 12, ventana.x1, yS), q.calle);
    for (let x = ventana.x0 + 2; x < ventana.x1 - 3; x += 6) figs.push({ t: 'linea', pts: [{ x, y: yS - 6 }, { x: x + 3, y: yS - 6 }], g: 0.25, c: q.vereda });
  }
  // 0,5 m de sombra por metro de altura (con tope: una torre taparía media ciudad)
  const v = (h: number) => Math.min(h * 0.5, 38);
  // la vereda alrededor de la torre
  if (losas[0]) suma(haciaAdentro(losas[0].pol, -3), q.vereda);
  if (calle) suma(rect(ventana.x0, yS, ventana.x1, yS + 3.2), q.vereda), suma(rect(ventana.x0, yS - 15.2, ventana.x1, yS - 12), q.vereda);
  const sombras = unir([...vec.flatMap(e => sombraDe(e.v, v(e.h) * 0.7, -v(e.h) * 0.7)), ...huella.flatMap(h => sombraDe(h.pts, v(top) * 0.7, -v(top) * 0.7))]);
  sombras.forEach(s => suma(s.pts, q.sombra, s.huecos));
  const lejos = (x: number, y: number, r: number) => ![...vec.map(e => e.c), ...huella.map(h => cajaDe(h.pts))].some(c => x > c.x0 - r && x < c.x1 + r && y > c.y0 - r && y < c.y1 + r);
  if (calle) [yS + 1.8, yS - 13.8].forEach((y, f) => { for (let x = ventana.x0 + 4; x < ventana.x1 - 4; x += 8.5) { const r = 2 + azar(x + f * 9) * 0.7; if (!lejos(x, y, 2.9) || y - r < ventana.y0) continue; figs.push({ t: 'area', pts: circulo(x + 0.9, y - 0.9, r, 18), c: mezcla(q.sombra, q.tinta, 0.12) }, { t: 'area', pts: circulo(x, y, r, 18), c: q.verde }, { t: 'area', pts: circulo(x - r * 0.25, y + r * 0.25, r * 0.55, 16), c: q.verdeLuz }); } });
  const techoV = mezcla(q.ciudad, q.papel, q.luces ? 0 : 0.5);
  vec.forEach(e => {
    suma(e.v, techoV); recortar(e.v, undefined, V).forEach(r => figs.push({ t: 'linea', pts: r.pts, cerrada: true, g: 0.13, c: mezcla(techoV, q.tinta, 0.35) }));
    // la sombra de la torre sobre el techo del vecino, si la torre lo pasa
    if (top > e.h) huella.forEach(h => sombraDe(h.pts, v(top) * 0.7 - v(e.h) * 0.7, -v(top) * 0.7 + v(e.h) * 0.7).forEach(s => recortar(s.pts, s.huecos, e.v).forEach(r => suma(r.pts, mezcla(techoV, q.sombra, 0.7), r.huecos))));
    const c = { x: (e.c.x0 + e.c.x1) / 2, y: (e.c.y0 + e.c.y1) / 2 }, nom = nombreCorto(e.nombre || 'Lindero', 18), an = anchoTextoMm(nom, altoTexto) * mm;
    if (dentro(c, V) && an < e.c.x1 - e.c.x0 && c.x - an / 2 > ventana.x0 && c.x + an / 2 < ventana.x1) figs.push({ t: 'texto', p: { x: c.x, y: c.y - altoTexto * mm * 0.5 }, s: nom, alto: altoTexto, c: sobre(techoV, q), ancla: 'medio' });
  });
  // la torre: sus plantas de abajo hacia arriba, cada vez más claras (los retiros se leen como terrazas)
  const distintas = losas.filter((l, i) => i === 0 || JSON.stringify(l.pol) !== JSON.stringify(losas[i - 1].pol));
  distintas.forEach((l, i) => { const c = mezcla(q.luces ? q.muroLejos : mezcla(q.losa, q.suelo, 0.35), q.losa, distintas.length > 1 ? i / (distintas.length - 1) : 1); figs.push({ t: 'area', pts: l.pol, c }); if (i % Math.ceil(distintas.length / 8) === 0) figs.push({ t: 'linea', pts: l.pol, cerrada: true, g: 0.13, c: q.marco }); });
  huella.forEach(h => figs.push({ t: 'linea', pts: h.pts, cerrada: true, g: 0.7, c: q.acento }));
  return figs;
}

// ------------------------------------------------------------------ la composición de la lámina
export type ClaveEstetica = 'portada' | 'lugar' | 'fachadas' | 'corte' | 'plantas' | 'sistemas' | 'calle';
export const HOJAS_ESTETICAS: [ClaveEstetica, string, string][] = [
  ['portada', 'Portada', 'la torre grande sobre un campo de color, con su nombre y tres cifras'],
  ['lugar', 'El lugar', 'la torre en su manzana, vista de arriba, con los vecinos y las sombras'],
  ['fachadas', 'Las fachadas', 'las dos caras que se ven desde el punto elegido, sobre la misma línea de tierra'],
  ['corte', 'El corte', 'la torre por dentro: los pisos iluminados, el núcleo y los subsuelos'],
  ['plantas', 'Las plantas', 'el piso de referencia grande y las demás al lado, con la torre chica que dice a qué altura está cada una'],
  ['sistemas', 'Cómo está hecha', 'una axonometría por sistema, con lo que hace cada uno'],
  ['calle', 'Desde la calle', 'la torre como la ve quien llega caminando']];
export interface AjusteEstetico { quitar?: boolean; titulo?: string; texto?: string }
export interface PedidoEstetico {
  paleta: NombrePaleta; formato: Formato; lados: [Lado, Lado]; corte: CorteDef; muebles?: boolean; lema?: string;
  autor?: string; curso?: string; fecha: string;
  ajustes?: Partial<Record<ClaveEstetica, AjusteEstetico>> | null;
  exo?: BarraExo[] | null;
  /** las imágenes del 3D (lineas3d con la paleta): si no hay, la portada usa la fachada y esas láminas no van */
  vistas?: { axo?: Dibujo | null; calle?: Dibujo | null; /** en la vista del peatón: la altura del horizonte y cuánto mide 1 m al pie de la torre (en unidades del dibujo) */ horizonte?: { y: number; m: number } | null; sistemas?: { titulo: string; texto: string; dibujo: Dibujo }[] } | null;
}
/** la proporción (ancho ÷ alto) del campo de color de una hoja: la de la imagen que va a sangre */
export function campoDe(f: Formato): { x: number; y: number; w: number; h: number } {
  const { ancho: W, alto: H } = FORMATOS[f], u = Math.min(W, H) / 594;
  return H > W ? { x: 0, y: 34 * u, w: W, h: H - 176 * u } : { x: 200 * u, y: 34 * u, w: W - 200 * u, h: H - 34 * u };
}
/** la hoja que conviene: la torre alta, en vertical; la baja y ancha, apaisada */
export function orientacionEstetica(p: Proyecto): 'horizontal' | 'vertical' {
  const c = cajaDe(losasDibujo(p, 0).flatMap(l => l.pol)); return zTope(p) > 1.1 * Math.max(c.x1 - c.x0, c.y1 - c.y0) ? 'vertical' : 'horizontal';
}
const num = (x: number, d = 0) => x.toLocaleString('es-AR', { minimumFractionDigits: d, maximumFractionDigits: d });
const supPlanta = (p: Proyecto, i: number) => superficieCubierta(p, i) / Math.max(1, p.niveles[i].pisos ?? 1);
const metros = (x: number) => (Math.abs(x - Math.round(x)) < 0.05 ? num(x) : num(x, 1));
/** lo que se cuenta de la torre, sacado del modelo */
export function cifrasDe(p: Proyecto): { altura: number; pisos: number; subsuelos: number; superficie: number; piso: number } {
  const ord = nivelesOrden(p), cotas = losasDibujo(p, 0).map(l => l.z), dz = cotas.slice(1).map((z, i) => Math.round((z - cotas[i]) * 100) / 100).filter(x => x > 0.5);
  const moda = [...new Set(dz)].map(v => ({ v, n: dz.filter(x => x === v).length })).sort((a, b) => b.n - a.n)[0]?.v ?? 0;
  return { altura: zTope(p), pisos: Math.max(0, cotas.filter(z => z > 1e-6).length - 1), subsuelos: ord.filter(x => x.n.cota < -1e-6).length, superficie: ord.reduce((s, x) => s + superficieCubierta(p, x.i), 0), piso: moda };
}
const NOMBRE_CARA: Record<Lado, string> = { sur: 'Frente sur', norte: 'Contrafrente norte', este: 'Lateral este', oeste: 'Lateral oeste' };

/**
 * El título de la portada en uno a cuatro renglones: el corte que lo deja más grande, con preferencia por cortar donde el
 * nombre respira (después de una coma o antes de unas comillas) y por usar pocos renglones.
 */
export function partirTitulo(s: string, w: number, max: number): { lineas: string[]; alto: number } {
  const ps = s.split(/\s+/).filter(Boolean); let mejor = { lineas: [s], alto: 0, puntos: -1 };
  const probar = (lineas: string[], i: number) => {
    if (i === ps.length) {
      const alto = Math.min(max, w / Math.max(...lineas.map(l => anchoTextoMm(l, 1, true))));
      const malos = lineas.slice(1).filter((l, j) => !/[,:;]$/.test(lineas[j]) && !/^[«"(]/.test(l)).length, puntos = alto * 0.93 ** (lineas.length - 1) * (/[,:;«]/.test(s) ? 0.8 ** malos : 1);
      if (puntos > mejor.puntos) mejor = { lineas, alto, puntos }; return;
    }
    for (let j = i + 1; j <= ps.length; j++) if (lineas.length < 4) probar([...lineas, ps.slice(i, j).join(' ')], j);
  };
  if (ps.length <= 14) probar([], 0);
  return mejor.alto ? mejor : { lineas: [nombreCorto(s, 40)], alto: Math.min(max, w / anchoTextoMm(nombreCorto(s, 40), 1, true)) };
}
/** todas las láminas estéticas pedidas, con la misma grilla, los mismos tamaños de letra y la misma paleta */
export function laminasEsteticas(p: Proyecto, o: PedidoEstetico): Hoja[] {
  const q = PALETAS[o.paleta] ?? PALETAS.salvia, F = FORMATOS[o.formato], W = F.ancho, H = F.alto, vert = H > W, u = Math.min(W, H) / 594, M = 34 * u;
  // cuatro tamaños de letra para todo el juego (alto de la mayúscula, mm): se leen en A1 a dos metros y en A3 en la mano
  const T = { titulo: 17 * u, cifra: 12.5 * u, cuerpo: Math.max(4.6 * u, 1.9), chico: Math.max(3.6 * u, 1.8) };
  const cf = cifrasDe(p), corto = p.nombre.split(' (')[0].trim(), ex = o.exo?.length ? o.exo : null;
  const hechas: { clave: ClaveEstetica; hacer: (n: number, de: number) => Hoja }[] = [];
  const pone = (clave: ClaveEstetica) => !o.ajustes?.[clave]?.quitar;
  const texto = (x: number, y: number, s: string, alto: number, c: string, negrita = false, ancla: 'inicio' | 'medio' | 'fin' = 'inicio'): Prim => ({ t: 'texto', p: { x, y }, s, alto, ancla, rot: 0, negrita, gris: 0, rgb: c });
  const caja = (x: number, y: number, w: number, h: number, c: string): Prim => ({ t: 'relleno', pts: rect(x, y, x + w, y + h), gris: 1, rgb: c });
  const linea = (a: P, b: P, c: string, g = 0.25): Prim => ({ t: 'trazo', pts: [a, b], cerrado: false, grosor: g, tipo: 'continua', gris: 0, rgb: c });
  /** un texto en renglones que entra en «w», desde arriba (y es la línea de base del primero); devuelve la y del que sigue */
  const parrafo = (out: Prim[], s: string, x: number, y: number, w: number, alto: number, c: string, negrita = false, inter = 2.05): number => {
    let ln = '';
    const saca = () => { if (ln) { out.push(texto(x, y, ln, alto, c, negrita)); y -= alto * inter; ln = ''; } };
    s.split(/\s+/).forEach(pal => { const t = ln ? `${ln} ${pal}` : pal; if (ln && anchoTextoMm(t, alto, negrita) > w) { saca(); ln = pal; } else ln = t; }); saca();
    return y;
  };
  const cifras = (out: Prim[], xs: [string, string][], x: number, y: number, w: number, c: string, c2: string, enColumna = false) => {
    xs.forEach(([v, t], i) => { const xx = enColumna ? x : x + (i * w) / xs.length, yy = enColumna ? y - i * (T.cifra + T.chico + 18 * u) : y, max = enColumna ? w : w / xs.length - 6 * u, an = anchoTextoMm(v, T.cifra, true); out.push(texto(xx, yy, v, an > max ? T.cifra * (max / an) : T.cifra, c, true), texto(xx, yy - T.chico - 4 * u, t, T.chico, c2)); });
  };
  /** la escala gráfica: una línea con sus marcas, en metros redondos */
  const barra = (out: Prim[], x: number, y: number, n: number, c: string, derecha = false) => {
    const paso = [1, 2, 5, 10, 20, 50, 100].find(m => (m * 1000) / n >= 26 * u) ?? 100, L = (paso * 1000) / n, x0 = derecha ? x - L : x;
    out.push(linea({ x: x0, y }, { x: x0 + L, y }, c, 0.5), linea({ x: x0, y: y - 1.2 * u }, { x: x0, y: y + 1.2 * u }, c, 0.5), linea({ x: x0 + L, y: y - 1.2 * u }, { x: x0 + L, y: y + 1.2 * u }, c, 0.5));
    out.push(texto(x0 + L / 2, y + 2.4 * u, `${paso} m`, T.chico, c, false, 'medio'));
  };
  /** la escala que llena el lugar, redondeada de a 5 o de a 10: acá la medida la da la escala gráfica, no el «1:n» */
  const escala = (w: number, h: number, wmm: number, hmm: number) => { const nec = Math.max((w * 1000) / wmm, (h * 1000) / hmm), r = nec < 200 ? 5 : 10; return Math.ceil(nec / r - 1e-9) * r; };

  /**
   * El esqueleto de todas: un campo de color a sangre (abajo en la hoja vertical, a la derecha en la apaisada), el título
   * y el texto siempre en el mismo lugar, y al pie la obra y el número. Devuelve el campo, en mm.
   */
  const hoja = (clave: ClaveEstetica, titulo0: string, texto0: string, datos: [string, string][], n: number, de: number): { h: Hoja; B: { x: number; y: number; w: number; h: number } } => {
    const aj = o.ajustes?.[clave], titulo = aj?.titulo?.trim() || titulo0, cuerpo = aj?.texto?.trim() || texto0, prims: Prim[] = [caja(0, 0, W, H, q.papel)], pieY = 15 * u;
    const colW = vert ? 0 : 200 * u, B = campoDe(o.formato);
    prims.push(caja(B.x, B.y, B.w, B.h, q.cielo));
    if (vert) {
      const yT = H - M - T.titulo * 0.75, wT = W * 0.46;
      parrafo(prims, titulo, M, yT, wT - M, T.titulo, q.tinta, true, 1.5);
      const xc = W * 0.48, wc = W - M - xc, y2 = parrafo(prims, cuerpo, xc, yT + T.titulo - T.cuerpo, wc, T.cuerpo, q.tinta);
      if (datos.length) cifras(prims, datos.slice(0, 3), xc, Math.min(y2 - 9 * u, H - 112 * u), wc, q.acento, q.tinta2);
    } else {
      const y1 = parrafo(prims, titulo, M, H - M - T.titulo, colW - M - 8 * u, T.titulo, q.tinta, true, 1.5), y2 = parrafo(prims, cuerpo, M, y1 - 8 * u, colW - M - 16 * u, T.cuerpo, q.tinta);
      cifras(prims, datos.slice(0, 4), M, y2 - 26 * u, colW - M - 16 * u, q.acento, q.tinta2, true);
    }
    prims.push(texto(M, pieY, [corto, o.autor, o.curso].filter(Boolean).join('  ·  '), T.chico, q.tinta2), texto(W - M, pieY, `${n} / ${de}`, T.chico, q.tinta2, true, 'fin'));
    return { h: { ancho: W, alto: H, prims, nombre: titulo }, B };
  };
  /** un dibujo de lineas3d (imagen y aristas) en una zona, centrado y apoyado abajo; devuelve el ancho en mm que ocupó */
  const ponerDibujo = (out: Prim[], d: Dibujo, z: { x: number; y: number; w: number; h: number }, op: { n?: number } = {}) => {
    const im = d.entidades.find(e => e.t === 'imagen'), pts = im && im.t === 'imagen' ? [im.p0, im.p1] : d.entidades.flatMap(e => (e.t === 'poli' ? e.pts : [])); if (!pts.length) return 0;
    // la caja: lo dibujado (las líneas); en una perspectiva, el cuadro entero de la imagen
    const c = d.sinEscala ? cajaDe(pts) : cajaDe(d.entidades.flatMap(e => (e.t === 'poli' ? e.pts : [])).concat(d.entidades.some(e => e.t === 'poli') ? [] : pts));
    const n = op.n ?? Math.max(((c.x1 - c.x0) * 1000) / z.w, ((c.y1 - c.y0) * 1000) / z.h), k = 1000 / n, wd = (c.x1 - c.x0) * k;
    const tinta = q.luces ? q.papel : mezcla(q.tinta, q.vidrio, 0.25), fina = mezcla(q.luces ? q.papel : q.tinta, q.vidrio, 0.55), marco = c.x1 - c.x0, figs: Fig[] = [];
    d.entidades.forEach(e => {
      if (e.t === 'imagen') figs.push({ t: 'imagen', p0: e.p0, p1: e.p1, jpeg: e.jpeg, ancho: e.ancho, alto: e.alto, alfa: e.alfa, png: e.png });
      else if (e.t === 'poli' && !(e.cerrada && d.sinEscala && cajaDe(e.pts).x1 - cajaDe(e.pts).x0 > marco * 0.98)) figs.push({ t: 'linea', pts: e.pts, cerrada: e.cerrada, g: e.capa === 'vista' ? 0.18 : 0.07, c: e.capa === 'vista' ? tinta : fina });
      else if (e.t === 'area') figs.push({ t: 'area', pts: e.pts, c: q.sombra });
    });
    out.push(...alPapel(figs, n, z.x + (z.w - wd) / 2, z.y, c.x0, c.y0));
    return wd;
  };
  /** el entorno de una fachada en el campo B: suelo, vecinos, árboles y gente; X es de metros a papel */
  const entorno = (figsTras: Fig[], figsDel: Fig[], lado: Lado, x0: number, x1: number, a: number, b: number, yMax: number, s: number) => {
    figsTras.push(...vecinosDe(p, lado, x0, x1, yMax, q));
    // un árbol o dos por lado y gente en grupos chicos, sin tapar la torre
    const hA = Math.max(6, Math.min(9, (x1 - x0) * 0.08));
    [[a - 4 - hA * 0.4, 0.9], [b + 5 + hA * 0.4, 1], [b + 7 + hA * 1.05, 0.78], [a - 6 - hA * 1.1, 0.72]].forEach(([x, k], i) => { if (x - hA * 0.5 > x0 && x + hA * 0.5 < x1) figsTras.push(...arbol(x, hA * k, s + i, q)); });
    [a - 2, a - 1.2, b + 1.8, b + 2.7, b + 5.2].forEach((x, i) => { if (x > x0 + 0.5 && x < x1 - 0.5) figsDel.push(...persona(x, 0, s * 3 + i, q.luces ? mezcla(q.tinta, q.cielo, 0.3) : q.figura)); });
  };

  // ---- las láminas
  if (pone('portada')) hechas.push({ clave: 'portada', hacer: () => {
    const prims: Prim[] = [caja(0, 0, W, H, q.cielo)], ajP = o.ajustes?.portada, tit = ajP?.titulo?.trim() || corto, sub = o.lema?.trim() || ajP?.texto?.trim() || '';
    const banda = 92 * u, ax = o.vistas?.axo, wT = vert ? W * 0.44 : W * 0.46;
    // la torre: de la banda de abajo hasta cerca del borde de arriba, corrida a la derecha para dejarle lugar al nombre
    const z = vert ? { x: W * 0.4, y: banda + 26 * u, w: W * 0.6 - M, h: H - banda - 26 * u - M } : { x: W * 0.5, y: banda + 16 * u, w: W * 0.5 - M, h: H - banda - 16 * u - M * 0.8 };
    if (ax) ponerDibujo(prims, ax, z);
    else {
      const f = fachadaEstetica(p, o.lados[0], q, ex), cc = f.caja, n = Math.max(((cc.x1 - cc.x0) * 1000) / z.w, (cc.y1 * 1000) / z.h), k = 1000 / n, wd = (cc.x1 - cc.x0) * k, ox = z.x + (z.w - wd) / 2, tras: Fig[] = [], del: Fig[] = [];
      entorno(tras, del, o.lados[0], cc.x0 - ox / k, cc.x0 + (W - ox) / k, cc.x0, cc.x1, cc.y1 * 0.9, 3);
      prims.push(caja(0, banda, W, z.y - banda, q.suelo), ...alPapel([...tras, ...f.figs, ...del], n, ox, z.y, cc.x0, 0));
    }
    prims.push(caja(0, 0, W, banda, q.papel));
    // el nombre: tan grande como entra, en dos o tres renglones
    const { lineas, alto } = partirTitulo(tit, wT - M, 26 * u); let y1 = H - M - alto;
    lineas.forEach(l => { prims.push(texto(M, y1, l, alto, sobre(q.cielo, q), true)); y1 -= alto * 1.45; });
    if (sub) parrafo(prims, sub, M, y1 - 2 * u, vert ? W * 0.3 : wT - M, T.cuerpo * 1.25, sobre(q.cielo, q));
    const ds: [string, string][] = [[`${metros(cf.altura)} m`, 'de altura'], [`${cf.pisos}`, cf.pisos === 1 ? 'nivel sobre la planta baja' : 'niveles sobre la planta baja'], [`${num(cf.superficie)} m²`, 'de superficie cubierta']];
    cifras(prims, ds, M, banda - 20 * u - T.cifra, W - 2 * M, q.acento, q.tinta2);
    prims.push(texto(M, 15 * u, [o.autor, o.curso, o.fecha].filter(Boolean).join('  ·  '), T.chico, q.tinta2));
    return { ancho: W, alto: H, prims, nombre: `Portada · ${tit}` };
  } });

  if (pone('lugar')) hechas.push({ clave: 'lugar', hacer: (n, de) => {
    const vecs = (p.contexto?.edificios ?? []).filter(v => v.v.length >= 3), altos = vecs.map(v => Math.max(v.altura, ...(v.retiros ?? []).map(r => r.altura))), cT = cajaDe(losasDibujo(p, 0).flatMap(l => l.pol));
    const { h, B } = hoja('lugar', 'El lugar', vecs.length ? `La torre, de ${metros(cf.altura)} m, se levanta entre ${vecs.length === 1 ? 'un edificio vecino' : `${vecs.length} edificios vecinos`}; el más alto llega a ${metros(Math.max(...altos))} m. Las sombras muestran cuánto sube cada uno; la calle y los árboles son de referencia.` : 'La torre vista de arriba. La calle y los árboles son de referencia; la sombra da idea de su altura.',
      [[`${num(superficieCubierta(p, Math.max(0, p.niveles.findIndex(x => Math.abs(x.cota) < 1e-6))))} m²`, 'en planta baja'], [`${metros(cT.x1 - cT.x0)} × ${metros(cT.y1 - cT.y0)} m`, 'mide la torre en planta']], n, de);
    const lado = Math.max(cT.x1 - cT.x0, cT.y1 - cT.y0), aire = vecs.length ? 4.6 : 2.5, nE = escala(lado * aire, lado * aire, Math.min(B.w, B.h), Math.min(B.w, B.h)), k = nE / 1000;
    // la ventana: la torre apenas arriba y a la izquierda del centro, para que entre su sombra
    const cx = (cT.x0 + cT.x1) / 2 + B.w * k * 0.05, cy = (cT.y0 + cT.y1) / 2 - B.h * k * 0.05, V = { x0: cx - (B.w * k) / 2, y0: cy - (B.h * k) / 2, x1: cx + (B.w * k) / 2, y1: cy + (B.h * k) / 2 };
    h.prims.push(...alPapel(lugarEstetico(p, V, q, T.chico, k), nE, B.x, B.y, V.x0, V.y0));
    // norte y escala, sobre una pastilla del papel para que se lean arriba de cualquier cosa
    const paso = [1, 2, 5, 10, 20, 50, 100].find(m => (m * 1000) / nE >= 26 * u) ?? 100, aP = (paso * 1000) / nE + 38 * u, px = B.x + B.w - M - aP, py = B.y + 14 * u; h.prims.push(caja(px, py, aP, 20 * u, q.papel)); barra(h.prims, px + 8 * u, py + 6.5 * u, nE, q.tinta);
    const nx = px + aP - 9 * u; h.prims.push({ t: 'relleno', pts: [{ x: nx, y: py + 16 * u }, { x: nx - 3 * u, y: py + 5 * u }, { x: nx, y: py + 7.5 * u }, { x: nx + 3 * u, y: py + 5 * u }], gris: 0, rgb: q.tinta }, texto(nx - 8 * u, py + 8.5 * u, 'N', T.chico, q.tinta, true, 'medio'));
    return h;
  } });

  if (pone('fachadas')) hechas.push({ clave: 'fachadas', hacer: (n, de) => {
    const fs = [...new Set(o.lados)].map(l => ({ l, f: fachadaEstetica(p, l, q, ex) })), alto = Math.max(...fs.map(x => x.f.caja.y1));
    const { h, B } = hoja('fachadas', 'Las fachadas', `Las dos caras de la torre a la misma escala y sobre la misma línea de tierra. La luz viene de la izquierda: lo más claro la recibe de frente y las sombras marcan lo que sobresale.${ex ? ' El exoesqueleto se lee por delante del vidrio.' : ''}`,
      [[`${metros(cf.altura)} m`, 'de altura'], ...fs.map(({ l, f }): [string, string] => [`${metros(f.caja.x1 - f.caja.x0)} m`, `de ancho, ${NOMBRE_CARA[l].toLowerCase()}`])], n, de);
    const g = B.h * 0.1, ancho = fs.reduce((s, x) => s + x.f.caja.x1 - x.f.caja.x0, 0), sep = Math.max(9, ancho * 0.16);
    const nE = escala(ancho + sep * (fs.length - 1) + 14, alto * 1.05, B.w - M, B.h - g - 12 * u), k = 1000 / nE, libre = B.w - (ancho + sep * (fs.length - 1)) * k;
    h.prims.push(caja(B.x, B.y, B.w, g, q.suelo));
    // el campo se reparte: cada torre con su entorno, sin pasarse al de la otra
    let x = B.x + libre / 2;
    const zonas = fs.map(({ f }) => { const a = x, b = x + (f.caja.x1 - f.caja.x0) * k; x = b + sep * k; return { a, b }; });
    const tras: Prim[] = [], medio: Prim[] = [], del: Prim[] = [];
    fs.forEach(({ l, f }, i) => {
      const xa = i ? (zonas[i - 1].b + zonas[i].a) / 2 : B.x, xb = i < fs.length - 1 ? (zonas[i].b + zonas[i + 1].a) / 2 : B.x + B.w, m0 = f.caja.x0 - (zonas[i].a - xa) / k, m1 = f.caja.x1 + (xb - zonas[i].b) / k, t: Fig[] = [], d: Fig[] = [];
      entorno(t, d, l, m0, m1, f.caja.x0, f.caja.x1, (B.h - g) / k, 11 + i * 7);
      tras.push(...alPapel(t, nE, zonas[i].a, B.y + g, f.caja.x0, 0)); medio.push(...alPapel(f.figs, nE, zonas[i].a, B.y + g, f.caja.x0, 0)); del.push(...alPapel(d, nE, zonas[i].a, B.y + g, f.caja.x0, 0));
      del.push(texto((zonas[i].a + zonas[i].b) / 2, B.y + g - T.cuerpo - 7 * u, NOMBRE_CARA[l], T.cuerpo, sobre(q.suelo, q), true, 'medio'));
    });
    h.prims.push(...tras, ...medio, ...del); barra(h.prims, B.x + B.w - M, B.y + 6 * u, nE, sobre(q.suelo, q), true);
    return h;
  } });

  if (pone('corte')) hechas.push({ clave: 'corte', hacer: (n, de) => {
    const e = corteEstetico(p, o.corte, q, ex), c = e.caja;
    const { h, B } = hoja('corte', 'El corte', `La torre cortada al medio, como una casa de muñecas. En oscuro, lo que se corta: el hormigón de las losas, los muros y la fundación. ${cf.subsuelos ? `Bajo la calle hay ${cf.subsuelos === 1 ? 'un subsuelo' : `${cf.subsuelos} subsuelos`}.` : ''}`.trim(),
      [[`${metros(cf.piso)} m`, 'de piso a piso'], [`${cf.pisos}`, cf.pisos === 1 ? 'nivel sobre la planta baja' : 'niveles sobre la planta baja'], ...(cf.subsuelos ? [[`${cf.subsuelos}`, cf.subsuelos === 1 ? 'subsuelo' : 'subsuelos'] as [string, string]] : [])], n, de);
    const der = 78 * u, nE = escala(c.x1 - c.x0 + 8, c.y1 - Math.min(0, c.y0) + 2, B.w - der - M, B.h - 26 * u), k = 1000 / nE, wd = (c.x1 - c.x0) * k, hueco = Math.max(16 * u, -Math.min(0, c.y0) * k + 13 * u), ox = B.x + (B.w - der - wd) / 2 + M * 0.3, oy = B.y + hueco;
    const x0 = c.x0 - (ox - B.x) / k, x1 = c.x0 + (B.x + B.w - ox) / k, tras: Fig[] = [], del: Fig[] = [], lado: Lado = o.corte.eje === 'x' ? 'sur' : 'este';
    // (del corte por x = c se mira hacia −x: lo que se ve atrás es la ciudad del lado este dada vuelta)
    entorno(tras, del, lado, x0, x1, c.x0, c.x1, (B.h - hueco) / k, 23);
    h.prims.push(caja(B.x, B.y, B.w, hueco, q.suelo), ...alPapel([...tras, ...e.figs, ...del], nE, ox, oy, c.x0, 0));
    // cuatro o cinco niveles con su nombre, a la derecha, con una línea fina hasta la torre
    const ord = nivelesOrden(p).filter(x => !x.n.sinLosa), ref = p.niveles[pisoDeReferencia(p)], marca = [ord[0]?.n, ord.find(x => Math.abs(x.n.cota) < 1e-6)?.n, ref, ord[ord.length - 1]?.n].filter((x, i, t) => x && t.indexOf(x) === i && (x.cota > -1e-6 || -x.cota * k > T.cuerpo + T.chico + 9 * u)) as Proyecto['niveles'];
    const xt = B.x + B.w - der + 8 * u; let ult = -Infinity;
    marca.sort((a, b) => a.cota - b.cota).forEach(m => { const y = oy + m.cota * k; if (y - ult < T.cuerpo + T.chico + 9 * u) return; ult = y; const col = m.cota < -1e-6 ? sobre(q.suelo, q) : sobre(q.cielo, q); const lo = losasDibujo(p).find(l => Math.abs(l.z - m.cota) < 1e-6), bx = lo ? Math.max(...lo.pol.map(v => (o.corte.eje === 'x' ? v.x : -v.y))) : c.x1; h.prims.push(linea({ x: ox + (bx - c.x0) * k + 3 * u, y }, { x: B.x + B.w - M, y }, col, 0.18), texto(xt, y + T.chico + 5.5 * u, nombrePiso(m.nombre, 16), T.cuerpo, col, true), texto(xt, y + 2 * u, Math.abs(m.cota) < 1e-6 ? 'nivel de la calle' : `${m.cota > 0 ? '+' : '−'}${metros(Math.abs(m.cota))} m`, T.chico, col)); });
    barra(h.prims, B.x + M, B.y + 5 * u, nE, sobre(q.suelo, q));
    return h;
  } });

  if (pone('plantas')) hechas.push({ clave: 'plantas', hacer: (n, de) => {
    const gs = gruposDePlantas(p).filter(g => p.niveles[g.i].cota >= -1e-6 && !p.niveles[g.i].sinLosa), iR = pisoDeReferencia(p), gR = gs.find(g => g.niveles.includes(iR)) ?? gs[Math.floor(gs.length / 2)], otras = gs.filter(g => g !== gR);
    // el resto: la planta baja, la azotea y, si hay más, una del medio
    const elegidas = [otras.find(g => Math.abs(p.niveles[g.i].cota) < 1e-6), otras.length > 3 ? otras[Math.round(otras.length * 0.7)] : otras[1], otras[otras.length - 1]].filter((g, i, t) => g && t.indexOf(g) === i).slice(0, 3) as typeof gs;
    const iG = gR ? (gR.niveles.includes(iR) ? iR : gR.i) : 0, sup = supPlanta(p, iG);
    const { h, B } = hoja('plantas', 'Las plantas', `La torre cortada a la altura de la cintura y vista de arriba. En oscuro, los muros y las columnas; el contorno claro es el vidrio.${o.muebles !== false ? ' Los muebles son de referencia: dan la escala.' : ''}`,
      [[`${num(sup)} m²`, `por planta, en ${nombrePiso(p.niveles[iG].nombre, 16).replace(/^P/, 'p')}`], ...(gR && gR.niveles.length > 1 ? [[`${gR.niveles.length}`, 'plantas iguales'] as [string, string]] : [])], n, de);
    /** la torre chica con el piso marcado: a qué altura está la planta */
    const anchos = losasDibujo(p, 0).map(l => { const c = cajaDe(l.pol); return { z: l.z, a: c.x0, b: c.x1 }; });
    const clave = (x: number, y: number, alto: number, z: number, c: string): number => { const k = alto / zTope(p), a = Math.min(...anchos.map(v => v.a)), b = Math.max(...anchos.map(v => v.b)); h.prims.push({ t: 'relleno', pts: [...anchos.map(v => ({ x: x + (v.b - a) * k, y: y + v.z * k })), ...[...anchos].reverse().map(v => ({ x: x + (v.a - a) * k, y: y + v.z * k }))], gris: 0.5, rgb: mezcla(q.cielo, q.tinta, q.luces ? 0.3 : 0.28) }); const g = Math.max(1.3 * u, 3 * k), yz = Math.min(y + alto - g, y + z * k); h.prims.push(caja(x - 1.5 * u, yz, (b - a) * k + 3 * u, g, c)); return (b - a) * k; };
    const poner = (i: number, nombre: string, z: { x: number; y: number; w: number; h: number }, grande: boolean, nFija?: number) => {
      const e0 = plantaEstetica(p, i, q, { muebles: o.muebles, exo: ex, altoTexto: grande ? T.cuerpo : T.chico }), c = e0.caja, pie = grande ? 30 * u : 25 * u;
      const nE = nFija ?? escala(c.x1 - c.x0, c.y1 - c.y0, z.w, z.h - pie), k = 1000 / nE, wd = (c.x1 - c.x0) * k, hd = (c.y1 - c.y0) * k;
      // (el nombre del núcleo, solo si entra en el núcleo)
      const figs = e0.figs.filter(f => { if (f.t !== 'texto') return true; const m = p.muros.find(x => tipoDe(x) === 'tubo-rect' && Math.abs(x.x - f.p.x) < 1e-6 && Math.abs(x.y - f.p.y) < 1e-6); return !!m && anchoTextoMm(f.s, f.alto, true) < m.largo * k * 0.85; });
      const ox = z.x + (z.w - wd) / 2, oy = z.y + pie + (grande || !vert ? (z.h - pie - hd) / 2 : 0); h.prims.push(...alPapel(figs, nE, ox, oy, c.x0, c.y0));
      const col = sobre(q.cielo, q), hK = (grande ? 25 : 20) * u, xL = Math.max(z.x, Math.min(ox, z.x + z.w - 60 * u)), wK = clave(xL + 1.5 * u, Math.max(z.y, oy - pie), hK, p.niveles[i].cota, q.acento), xt = xL + wK + 7 * u, yt = Math.max(z.y, oy - pie);
      const nom = nombre.replace(/^Planta (de )?(?!tipo|baja)/, s => (s === 'Planta de ' ? '' : '')), nm = nombrePiso(nom[0].toUpperCase() + nom.slice(1), 40), mx = z.x + z.w - xt, aT = grande ? T.cuerpo * 1.25 : T.cuerpo, an = anchoTextoMm(nm, aT, true);
      h.prims.push(texto(xt, yt + hK * 0.5, nm, an > mx ? Math.max(T.chico, aT * (mx / an)) : aT, col, true), texto(xt, yt + hK * 0.5 - T.chico - 4 * u, `${num(supPlanta(p, i))} m²${p.niveles[i].cota > 0 ? `  ·  a ${metros(p.niveles[i].cota)} m de altura` : ''}`, T.chico, col));
      if (grande) barra(h.prims, z.x + z.w, yt + 3 * u, nE, col, true);
      return nE;
    };
    const pad = M, Z = { x: B.x + pad, y: B.y + 16 * u, w: B.w - 2 * pad, h: B.h - 42 * u };
    if (!elegidas.length) poner(iG, gR?.nombre ?? 'Planta', Z, true);
    else {
      // (en la hoja vertical, cada franja mide lo que piden las plantas, y el conjunto va centrado: sin un hueco en el medio)
      const f = 0.6, gap = 14 * u, asp = (i: number) => { const c = plantaEstetica(p, i, q, { muebles: false, exo: ex }).caja; return (c.y1 - c.y0) / (c.x1 - c.x0); };
      const hG = vert ? Math.min(Z.h * 0.62, Z.w * asp(iG) + 32 * u) : Z.h, wC = (Z.w + gap) / elegidas.length - gap, hC = Math.min(Z.h - hG - 24 * u, wC * Math.max(...elegidas.map(g => asp(g.i))) + 27 * u), aire = (Z.h - hG - hC) / 3, y0C = Z.y + aire, y0G = y0C + hC + aire;
      const chicas = elegidas.map((_, j) => (vert ? { x: Z.x + (j * (Z.w + gap)) / elegidas.length, y: y0C, w: wC, h: hC } : { x: Z.x + Z.w * f + gap, y: Z.y + Z.h - ((j + 1) * (Z.h + gap)) / elegidas.length + gap, w: Z.w * (1 - f) - gap, h: (Z.h + gap) / elegidas.length - gap }));
      poner(iG, gR.nombre, vert ? { x: Z.x, y: y0G, w: Z.w, h: hG } : { x: Z.x, y: Z.y, w: Z.w * f, h: Z.h }, true);
      // las chicas, todas a la misma escala
      const nC = Math.max(...elegidas.map((g, j) => { const c = plantaEstetica(p, g.i, q, { muebles: false, exo: ex }).caja; return escala(c.x1 - c.x0, c.y1 - c.y0, chicas[j].w, chicas[j].h - 25 * u); }));
      elegidas.forEach((g, j) => poner(g.i, g.nombre, chicas[j], false, nC));
    }
    return h;
  } });

  const sis = o.vistas?.sistemas ?? [];
  if (pone('sistemas') && sis.length) hechas.push({ clave: 'sistemas', hacer: (n, de) => {
    const { h, B } = hoja('sistemas', 'Cómo está hecha', `La torre desarmada en ${sis.length} capas, todas a la misma escala. Juntas forman el edificio; separadas se ve qué hace cada una.`, [], n, de);
    // en una fila si entran grandes; si no, de a dos
    const cs = sis.map(s => cajaDe(s.dibujo.entidades.flatMap(e => (e.t === 'poli' ? e.pts : [])))), wM = Math.max(...cs.map(c => c.x1 - c.x0)), hM = Math.max(...cs.map(c => c.y1 - c.y0)), pie = 46 * u;
    const tam = (cols: number) => { const fil = Math.ceil(sis.length / cols); return Math.min((B.w - 2 * M - (cols - 1) * 14 * u) / cols / wM, ((B.h - 24 * u) / fil - pie - 8 * u) / hM); };
    const cols = [sis.length, 2, 3].filter(x => x <= sis.length).reduce((m, x) => (tam(x) > tam(m) ? x : m)), fil = Math.ceil(sis.length / cols), nE = 1000 / tam(cols), cw = (B.w - 2 * M + 14 * u) / cols, alto = Math.min((B.h - 24 * u) / fil, (hM * 1000) / nE + pie + 24 * u), ch = alto, base = B.y + (B.h - alto * fil) / 2, col = sobre(q.cielo, q);
    sis.forEach((s, i) => {
      const x = B.x + M + (i % cols) * cw, y = base + (fil - 1 - Math.floor(i / cols)) * ch;
      ponerDibujo(h.prims, s.dibujo, { x, y: y + pie, w: cw - 14 * u, h: ch - pie - 8 * u }, { n: nE });
      h.prims.push(texto(x, y + pie - 11 * u, s.titulo, T.cuerpo * 1.15, col, true)); parrafo(h.prims, s.texto, x, y + pie - 11 * u - T.cuerpo * 1.9, cw - 16 * u, T.chico, col);
    });
    return h;
  } });

  const dC = o.vistas?.calle, hz = o.vistas?.horizonte;
  if (pone('calle') && dC && hz) hechas.push({ clave: 'calle', hacer: (n, de) => {
    const { h, B } = hoja('calle', 'Desde la calle', 'La torre como la ve quien llega caminando. Los ojos de la gente están en el horizonte: los que se ven más grandes, más cerca.', [], n, de);
    const im = dC.entidades.find(e => e.t === 'imagen'); if (!im || im.t !== 'imagen') return h;
    // el suelo a sangre hasta el horizonte, la imagen a todo el campo y la gente a distintas distancias
    const k = B.w / (im.p1.x - im.p0.x), yH = B.y + hz.y * k;
    h.prims.push(caja(B.x, B.y, B.w, yH - B.y, q.suelo)); ponerDibujo(h.prims, dC, B);
    [[0.07, 0.9], [0.11, 0.84], [0.93, 1.05], [0.2, 1.6], [0.8, 2.5], [0.865, 2.35]].forEach(([fx, f], i) => { const esc = 1000 / (hz.m * k * f); h.prims.push(...alPapel(persona(0, 0, i * 7 + 2, q.luces ? mezcla(q.tinta, q.cielo, 0.25) : q.figura), esc, B.x + B.w * fx, yH - (1.6 * 1000) / esc, 0, 0)); });
    return h;
  } });
  return hechas.map((x, i) => x.hacer(i + 1, hechas.length));
}
