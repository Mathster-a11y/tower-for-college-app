/**
 * Láminas: los dibujos puestos a escala en una hoja IRAM (4504) con su recuadro y el rótulo (4508), como primitivas en
 * milímetros de papel (origen abajo a la izquierda). El PDF y la vista previa dibujan estas primitivas; el DXF va en
 * metros, directo del dibujo (dxf.ts).
 */
import { CAPAS, PATRONES, anchoTextoMm, cajaDibujo, ESCALAS, fm, fNivel, type Dibujo, type Entidad, type P, type TipoLinea } from './dibujo';

/** «rgb»: un color (#rrggbb) en lugar del gris (los esfuerzos del exo) */
export type Prim =
  | { t: 'trazo'; pts: P[]; cerrado: boolean; grosor: number; tipo: TipoLinea; gris: number; rgb?: string }
  | { t: 'relleno'; pts: P[]; huecos?: P[][]; gris: number; rgb?: string }
  | { t: 'texto'; p: P; s: string; alto: number; ancla: 'inicio' | 'medio' | 'fin'; rot: number; negrita: boolean; gris: number; rgb?: string };

export interface Hoja { ancho: number; alto: number; prims: Prim[]; nombre: string }
export type Formato = 'A1' | 'A3';
export const FORMATOS: Record<Formato, { ancho: number; alto: number }> = { A1: { ancho: 841, alto: 594 }, A3: { ancho: 420, alto: 297 } };

export interface DatosRotulo {
  obra: string; autor: string; curso?: string; fecha: string;
  /** código de la lámina (PL-01, CO-01…), revisión y norma */
  codigo?: string; revision?: string;
  /** lámina n de m */
  n: number; de: number;
}

// ------------------------------------------------------------------ rayados
/** segmentos de un rayado a «angulo» grados cada «paso» (en las unidades del polígono), recortados al área (par-impar) */
export function rayar(pts: P[], huecos: P[][] = [], angulo = 45, paso = 1): [P, P][] {
  const a = (angulo * Math.PI) / 180, ux = Math.cos(a), uy = Math.sin(a), nx = -uy, ny = ux;
  const anillos = [pts, ...huecos].filter(r => r.length >= 3);
  const ds = anillos.flat().map(q => q.x * nx + q.y * ny);
  const d0 = Math.min(...ds), d1 = Math.max(...ds), out: [P, P][] = [];
  if (!(paso > 0) || !isFinite(d0)) return out;
  for (let d = Math.ceil(d0 / paso) * paso; d <= d1; d += paso) {
    const ts: number[] = [];
    anillos.forEach(r => r.forEach((p, i) => {
      const q = r[(i + 1) % r.length], dp = p.x * nx + p.y * ny - d, dq = q.x * nx + q.y * ny - d;
      if ((dp < 0) !== (dq < 0)) { const t = dp / (dp - dq); ts.push((p.x + (q.x - p.x) * t) * ux + (p.y + (q.y - p.y) * t) * uy); }
    }));
    ts.sort((x, y) => x - y);
    for (let k = 0; k + 1 < ts.length; k += 2) out.push([{ x: nx * d + ux * ts[k], y: ny * d + uy * ts[k] }, { x: nx * d + ux * ts[k + 1], y: ny * d + uy * ts[k + 1] }]);
  }
  return out;
}

// ------------------------------------------------------------------ un dibujo a escala
/** las primitivas de un dibujo a escala 1:n, con su punto (x0, y0) en el punto (ox, oy) del papel */
export function aPapel(d: Dibujo, n: number, ox: number, oy: number, x0: number, y0: number): Prim[] {
  const k = 1000 / n, X = (q: P): P => ({ x: ox + (q.x - x0) * k, y: oy + (q.y - y0) * k });
  const out: Prim[] = [];
  const trazo = (pts: P[], cerrado: boolean, capa: keyof typeof CAPAS, rgb?: string) => { const c = CAPAS[capa]; out.push({ t: 'trazo', pts: pts.map(X), cerrado, grosor: c.grosor, tipo: c.tipo, gris: c.gris, ...(rgb ? { rgb } : {}) }); };
  const texto = (p: P, s: string, alto: number, ancla: 'inicio' | 'medio' | 'fin' = 'inicio', rot = 0, negrita = false) => out.push({ t: 'texto', p, s, alto, ancla, rot, negrita, gris: 0 });
  const una = (e: Entidad) => {
    switch (e.t) {
      case 'linea': trazo([e.a, e.b], false, e.capa, e.color); break;
      case 'poli': trazo(e.pts, e.cerrada, e.capa, e.color); break;
      case 'circulo': {
        const pts = Array.from({ length: 48 }, (_, i) => ({ x: e.c.x + e.r * Math.cos((i / 48) * 2 * Math.PI), y: e.c.y + e.r * Math.sin((i / 48) * 2 * Math.PI) }));
        if (e.relleno) out.push({ t: 'relleno', pts: pts.map(X), gris: PATRONES[e.relleno]?.gris ?? 0.85, ...(e.color ? { rgb: e.color } : {}) });
        trazo(pts, true, e.capa, e.color); break;
      }
      case 'area': {
        const pp = e.pts.map(X), hh = (e.huecos ?? []).map(h => h.map(X));
        const pat = e.relleno ? PATRONES[e.relleno] : null;
        if (pat?.gris !== undefined || e.color) out.push({ t: 'relleno', pts: pp, huecos: hh, gris: pat?.gris ?? 0.5, ...(e.color ? { rgb: e.color } : {}) });
        // los rayados: cada raya cada «paso» mm del papel (se ven iguales a cualquier escala)
        pat?.rayas?.forEach(({ ang, paso }) => rayar(pp, hh, ang, paso).forEach(([a, b]) => out.push({ t: 'trazo', pts: [a, b], cerrado: false, grosor: CAPAS.rayado.grosor, tipo: 'continua', gris: CAPAS.rayado.gris })));
        if (e.borde !== false) { trazo(e.pts, true, e.capa, e.color); (e.huecos ?? []).forEach(h => trazo(h, true, e.capa, e.color)); }
        break;
      }
      case 'texto': texto(X(e.p), e.s, e.alto, e.ancla ?? 'inicio', e.rot ?? 0, !!e.negrita); break;
      case 'cota': {
        // IRAM 4513: línea de cota paralela, líneas auxiliares, extremos con un trazo a 45° (arquitectura) y la medida arriba
        const A = X(e.a), B = X(e.b), L = Math.hypot(B.x - A.x, B.y - A.y);
        if (L < 0.5) break;
        const ux = (B.x - A.x) / L, uy = (B.y - A.y) / L, nx = -uy, ny = ux, dd = e.d * k;
        const A2 = { x: A.x + nx * dd, y: A.y + ny * dd }, B2 = { x: B.x + nx * dd, y: B.y + ny * dd }, c = CAPAS.cotas;
        const t = (pts: P[]) => out.push({ t: 'trazo', pts, cerrado: false, grosor: c.grosor, tipo: 'continua', gris: c.gris });
        const sg = Math.sign(dd) || 1;
        t([{ x: A.x + nx * sg * 1, y: A.y + ny * sg * 1 }, { x: A2.x + nx * sg * 1.5, y: A2.y + ny * sg * 1.5 }]);
        t([{ x: B.x + nx * sg * 1, y: B.y + ny * sg * 1 }, { x: B2.x + nx * sg * 1.5, y: B2.y + ny * sg * 1.5 }]);
        t([{ x: A2.x - ux * 1.5, y: A2.y - uy * 1.5 }, { x: B2.x + ux * 1.5, y: B2.y + uy * 1.5 }]);
        const tick = (q: P) => out.push({ t: 'trazo', pts: [{ x: q.x - (ux + nx) * 1.1, y: q.y - (uy + ny) * 1.1 }, { x: q.x + (ux + nx) * 1.1, y: q.y + (uy + ny) * 1.1 }], cerrado: false, grosor: 0.35, tipo: 'continua', gris: 0 });
        tick(A2); tick(B2);
        let rot = (Math.atan2(uy, ux) * 180) / Math.PI; if (rot > 90.01 || rot < -89.99) rot += 180;
        const sube = rot === (Math.atan2(uy, ux) * 180) / Math.PI ? 1 : -1;
        const m = { x: (A2.x + B2.x) / 2 + nx * 1 * sube, y: (A2.y + B2.y) / 2 + ny * 1 * sube };
        texto(m, e.texto ?? fm(L / k), 2.2, 'medio', rot);
        break;
      }
      case 'nivel': {
        // el nivel: triángulo apoyado en la línea, una línea corta y la cota con signo (+3,50)
        const q = X(e.p), s = e.lado === 'izq' ? -1 : 1, c = CAPAS.cotas;
        out.push({ t: 'relleno', pts: [{ x: q.x, y: q.y }, { x: q.x - 1.4, y: q.y + 2.4 }, { x: q.x + 1.4, y: q.y + 2.4 }], gris: 0 });
        out.push({ t: 'trazo', pts: [{ x: q.x - s * 2, y: q.y }, { x: q.x + s * (e.nombre ? 24 : 16), y: q.y }], cerrado: false, grosor: c.grosor, tipo: 'continua', gris: 0 });
        texto({ x: q.x + s * 2.5, y: q.y + 1 }, e.nombre ? (s > 0 ? `${fNivel(e.valor)}  ${e.nombre}` : `${e.nombre}  ${fNivel(e.valor)}`) : fNivel(e.valor), 2.5, s > 0 ? 'inicio' : 'fin');
        break;
      }
    }
  };
  d.entidades.forEach(una);
  return out;
}

// ------------------------------------------------------------------ la hoja
/** norte: una flecha con la N arriba (ángulo en grados, 90 = hacia arriba de la hoja) */
function norte(c: P, ang: number, R = 7): Prim[] {
  const a = (ang * Math.PI) / 180, ux = Math.cos(a), uy = Math.sin(a), nx = -uy, ny = ux;
  const punta = { x: c.x + ux * R, y: c.y + uy * R }, iz = { x: c.x - ux * R * 0.6 + nx * R * 0.45, y: c.y - uy * R * 0.6 + ny * R * 0.45 }, de = { x: c.x - ux * R * 0.6 - nx * R * 0.45, y: c.y - uy * R * 0.6 - ny * R * 0.45 };
  const circ = Array.from({ length: 40 }, (_, i) => ({ x: c.x + R * Math.cos((i / 40) * 2 * Math.PI), y: c.y + R * Math.sin((i / 40) * 2 * Math.PI) }));
  return [{ t: 'trazo', pts: circ, cerrado: true, grosor: 0.25, tipo: 'continua', gris: 0 }, { t: 'relleno', pts: [punta, iz, c], gris: 0 },
    { t: 'trazo', pts: [punta, de, c], cerrado: true, grosor: 0.25, tipo: 'continua', gris: 0 },
    { t: 'texto', p: { x: c.x + ux * (R + 4), y: c.y + uy * (R + 4) - 1.4 }, s: 'N', alto: 3.5, ancla: 'medio', rot: 0, negrita: true, gris: 0 }];
}
/** los tramos de la escala gráfica (m): de 5 cm (detalles a 1:5) a 50 m */
const PASOS_EG = [0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50];
/** escala gráfica: una barra en tramos de metros redondos (0 · 5 · 10 m a 1:100) */
function escalaGrafica(o: P, n: number): Prim[] {
  const k = 1000 / n, paso = PASOS_EG.find(m => m * k >= 8) ?? 50, tramos = 4, out: Prim[] = [];
  for (let i = 0; i < tramos; i++) {
    const r = [{ x: o.x + i * paso * k, y: o.y }, { x: o.x + (i + 1) * paso * k, y: o.y }, { x: o.x + (i + 1) * paso * k, y: o.y + 1.6 }, { x: o.x + i * paso * k, y: o.y + 1.6 }];
    if (i % 2 === 0) out.push({ t: 'relleno', pts: r, gris: 0 });
    out.push({ t: 'trazo', pts: r, cerrado: true, grosor: 0.18, tipo: 'continua', gris: 0 });
    out.push({ t: 'texto', p: { x: o.x + i * paso * k, y: o.y + 2.6 }, s: fm(i * paso).replace(/,00$/, ''), alto: 2, ancla: 'medio', rot: 0, negrita: false, gris: 0 });
  }
  out.push({ t: 'texto', p: { x: o.x + tramos * paso * k, y: o.y + 2.6 }, s: `${fm(tramos * paso).replace(/,00$/, '')} m`, alto: 2, ancla: 'medio', rot: 0, negrita: false, gris: 0 });
  return out;
}

/** rótulo IRAM 4508: abajo a la derecha, 185 mm de ancho, dentro del recuadro */
function rotulo(x1: number, y0: number, r: DatosRotulo, plano: string, escala: string): Prim[] {
  const W = 185, H = 50, x0 = x1 - W, out: Prim[] = [];
  const caja = (a: number, b: number, c: number, d: number, g = 0.5) => out.push({ t: 'trazo', pts: [{ x: a, y: b }, { x: c, y: b }, { x: c, y: d }, { x: a, y: d }], cerrado: true, grosor: g, tipo: 'continua', gris: 0 });
  // (un texto que no entra en su casilla se achica hasta entrar)
  const tx = (x: number, y: number, s: string, alto: number, negrita = false, ancla: 'inicio' | 'medio' | 'fin' = 'inicio', max = W - 4) => { const w = anchoTextoMm(s, alto, negrita) * 1.08; out.push({ t: 'texto', p: { x, y }, s, alto: w > max ? alto * (max / w) : alto, ancla, rot: 0, negrita, gris: 0 }); };
  caja(x0, y0, x1, y0 + H, 0.7);
  // filas: obra (arriba), plano, y abajo escala · fecha · dibujó · lámina (con su código y revisión)
  caja(x0, y0 + 34, x1, y0 + H, 0.35); caja(x0, y0 + 16, x1, y0 + 34, 0.35);
  [x0 + 34, x0 + 66, x0 + 120].forEach(x => out.push({ t: 'trazo', pts: [{ x, y: y0 }, { x, y: y0 + 16 }], cerrado: false, grosor: 0.35, tipo: 'continua', gris: 0 }));
  tx(x0 + 2, y0 + H - 4, 'OBRA', 1.8); tx(x0 + 2, y0 + 38, r.obra.toUpperCase(), 4.2, true);
  if (r.curso) tx(x1 - 2, y0 + H - 4, r.curso, 1.8, false, 'fin', 120);
  tx(x0 + 2, y0 + 30, 'PLANO', 1.8); tx(x0 + 2, y0 + 20.5, plano.toUpperCase(), 4.2, true);
  tx(x1 - 2, y0 + 30, 'IRAM 4504 · 4508 · 4502 · 4513', 1.8, false, 'fin', 80);
  tx(x0 + 2, y0 + 12.5, 'ESCALA', 1.8); tx(x0 + 2, y0 + 4, escala, 4, true, 'inicio', 30);
  tx(x0 + 36, y0 + 12.5, 'FECHA', 1.8); tx(x0 + 36, y0 + 4, r.fecha, 3.2, false, 'inicio', 28);
  tx(x0 + 68, y0 + 12.5, 'DIBUJÓ', 1.8); tx(x0 + 68, y0 + 4, r.autor || '—', 3.2, false, 'inicio', 50);
  tx(x0 + 122, y0 + 12.5, `LÁMINA${r.revision ? ` · REV. ${r.revision}` : ''}`, 1.8);
  tx(x0 + 122, y0 + 3.5, r.codigo ?? '', 5, true, 'inicio', 36); tx(x1 - 2, y0 + 3.5, `${r.n} / ${r.de}`, 3.2, false, 'fin', 22);
  return out;
}

export interface OpcionesLamina { formato: Formato; escala?: number | null }
const MARGEN = { izq: 25, der: 10, arr: 10, aba: 10 }, ROT_W = 185, ROT_H = 50, TITULO_H = 16;
/** la escala (de la serie) con la que el dibujo entra en la hoja, en el mejor lugar */
export function escalaEnHoja(d: Dibujo, formato: Formato): number {
  const c = cajaDibujo(d), w0 = (c.x1 - c.x0) * 1000, h0 = (c.y1 - c.y0) * 1000;
  return Math.min(...zonasHoja(formato).map(z => ESCALAS.find(e => w0 / e <= z.x1 - z.x0 && h0 / e <= z.y1 - z.y0) ?? ESCALAS[ESCALAS.length - 1]));
}
/** los dos lugares para un dibujo: arriba del rótulo (todo el ancho) o a su izquierda (todo el alto) */
export function zonasHoja(formato: Formato) {
  const F = FORMATOS[formato], m = MARGEN, aire = 12;
  return [
    { x0: m.izq + aire, x1: F.ancho - m.der - aire, y0: m.aba + ROT_H + TITULO_H + 4, y1: F.alto - m.arr - aire },
    { x0: m.izq + aire, x1: F.ancho - m.der - ROT_W - aire, y0: m.aba + TITULO_H + 6, y1: F.alto - m.arr - aire },
  ];
}

/** el título de un dibujo, debajo: el nombre subrayado, la escala, la escala gráfica y el norte chico si lo tiene */
function tituloDibujo(d: Dibujo, n: number, tx: number, ty: number): Prim[] {
  const out: Prim[] = [], T = d.titulo.toUpperCase(), largoT = anchoTextoMm(T, 4.5, true);
  out.push({ t: 'texto', p: { x: tx, y: ty }, s: T, alto: 4.5, ancla: 'inicio', rot: 0, negrita: true, gris: 0 });
  out.push({ t: 'trazo', pts: [{ x: tx, y: ty - 1.5 }, { x: tx + largoT, y: ty - 1.5 }], cerrado: false, grosor: 0.5, tipo: 'continua', gris: 0 });
  const esc = d.sinEscala ? 'SIN ESCALA' : `ESC. 1:${n}`;
  out.push({ t: 'texto', p: { x: tx + largoT + 4, y: ty }, s: esc, alto: 3.2, ancla: 'inicio', rot: 0, negrita: false, gris: 0 });
  let x = tx + largoT + 8 + anchoTextoMm(esc, 3.2);
  if (!d.sinEscala) { out.push(...escalaGrafica({ x, y: ty - 0.5 }, n)); x += 4 * (PASOS_EG.find(m => m * 1000 / n >= 8) ?? 50) * 1000 / n + 12; }
  if (d.norte !== null && d.norte !== undefined) out.push(...norte({ x: x + 4, y: ty + 1 }, d.norte, 4.5));
  if (d.sub) out.push({ t: 'texto', p: { x: tx, y: ty - 5.5 }, s: d.sub, alto: 2.2, ancla: 'inicio', rot: 0, negrita: false, gris: 0 });
  return out;
}
const anchoTitulo = (d: Dibujo, n: number) => anchoTextoMm(d.titulo.toUpperCase(), 4.5, true) + 12 + anchoTextoMm(d.sinEscala ? 'SIN ESCALA' : `ESC. 1:${n}`, 3.2) + (d.sinEscala ? 0 : 4 * (PASOS_EG.find(m => m * 1000 / n >= 8) ?? 50) * 1000 / n + 14) + (d.norte != null ? 14 : 0);

function marcoHoja(F: { ancho: number; alto: number }): Prim {
  const m = MARGEN;
  return { t: 'trazo', pts: [{ x: m.izq, y: m.aba }, { x: F.ancho - m.der, y: m.aba }, { x: F.ancho - m.der, y: F.alto - m.arr }, { x: m.izq, y: F.alto - m.arr }], cerrado: true, grosor: 0.7, tipo: 'continua', gris: 0 };
}

/**
 * Una lámina con un dibujo: recuadro (IRAM 4504: margen de 25 mm a la izquierda para archivar y 10 mm en el resto),
 * el dibujo a la escala que entra (o la pedida) arriba del rótulo o a su izquierda, con su título.
 */
export function lamina(d: Dibujo, o: OpcionesLamina, r: DatosRotulo): Hoja {
  const F = FORMATOS[o.formato], prims: Prim[] = [marcoHoja(F)];
  const zonas = zonasHoja(o.formato);
  const c = cajaDibujo(d), w0 = (c.x1 - c.x0) * 1000, h0 = (c.y1 - c.y0) * 1000;
  const entra = (z: typeof zonas[0]) => ESCALAS.find(e => w0 / e <= z.x1 - z.x0 && h0 / e <= z.y1 - z.y0) ?? ESCALAS[ESCALAS.length - 1];
  const libre = (z: typeof zonas[0]) => Math.max(w0 / (z.x1 - z.x0), h0 / (z.y1 - z.y0)) * 1.02;
  // la zona: donde el dibujo entra a su escala, y de las dos la que deja más aire (no la primera por empate)
  const holgura = (z: typeof zonas[0], n: number) => Math.min((z.x1 - z.x0) - w0 / n, (z.y1 - z.y0) - h0 / n);
  const nPedida = o.escala ?? Math.min(entra(zonas[0]), entra(zonas[1]));
  const zona = d.sinEscala ? (libre(zonas[1]) < libre(zonas[0]) ? zonas[1] : zonas[0]) : (holgura(zonas[1], nPedida) > holgura(zonas[0], nPedida) ? zonas[1] : zonas[0]);
  // una perspectiva no tiene escala: entra justo en el lugar (el número solo sirve para ubicarla)
  const n = d.sinEscala ? libre(zona) : o.escala ?? entra(zona);
  const k = 1000 / n, w = (c.x1 - c.x0) * k, h = (c.y1 - c.y0) * k;
  const ox = zona.x0 + (zona.x1 - zona.x0 - w) / 2, oy = zona.y0 + (zona.y1 - zona.y0 - h) / 2;
  prims.push(...aPapel(d, n, ox, oy, c.x0, c.y0));
  prims.push(...tituloDibujo(d, n, Math.max(zona.x0, ox), Math.max(zona.y0 - TITULO_H + 8, oy - 11)));
  prims.push(...rotulo(F.ancho - MARGEN.der, MARGEN.aba, r, d.titulo, d.sinEscala ? 'S/E' : `1:${n}`));
  return { ancho: F.ancho, alto: F.alto, prims, nombre: d.titulo };
}

// ------------------------------------------------------------------ láminas con varios dibujos
export interface Pieza { dibujo: Dibujo; escala: number }
/** qué dibujos comparten lámina y con qué código: plantas · cimientos y techos · cortes · vistas · detalle · 3D · exo */
export function grupoDe(d: Dibujo): { clave: string; codigo: string; nombre: string } {
  switch (d.clase) {
    case 'planta': return { clave: 'PL', codigo: 'PL', nombre: 'Plantas' };
    case 'cimientos': case 'techos': return { clave: 'TC', codigo: 'TC', nombre: 'Cimientos y quinta fachada' };
    case 'corte': return { clave: 'CO', codigo: 'CO', nombre: 'Cortes' };
    case 'vista': return { clave: 'VI', codigo: 'VI', nombre: 'Vistas' };
    case 'detalle': return { clave: 'DE', codigo: 'DE', nombre: 'Corte de fachada' };
    case 'exo': return { clave: 'EX', codigo: 'EX', nombre: 'Exoesqueleto' };
    default: return { clave: '3D', codigo: '3D', nombre: 'Vistas 3D' };
  }
}
interface Colocado { pz: Pieza; x: number; y: number; w: number; h: number; c: ReturnType<typeof cajaDibujo> }
/**
 * Reparte los dibujos de un grupo en láminas: filas de abajo hacia arriba (las plantas, la de abajo primero, como se
 * construye), cada fila con los dibujos uno al lado del otro y alineados por su «ref» (el terreno de las vistas) o por
 * abajo. La fila que pasa por el rótulo termina antes. Lo que no entra va a la lámina siguiente.
 */
export function repartir(piezas: Pieza[], formato: Formato): Colocado[][] {
  const F = FORMATOS[formato], m = MARGEN, aire = 10, sep = 14;
  const X0 = m.izq + aire, X1 = F.ancho - m.der - aire, Y0 = m.aba + aire, Y1 = F.alto - m.arr - aire, xRot = F.ancho - m.der - ROT_W - aire, yRot = m.aba + ROT_H + aire;
  const medida = (pz: Pieza) => { const c = cajaDibujo(pz.dibujo), k = 1000 / pz.escala; return { c, w: Math.max((c.x1 - c.x0) * k, anchoTitulo(pz.dibujo, pz.escala)), h: (c.y1 - c.y0) * k + TITULO_H, dib: (c.y1 - c.y0) * k, refo: pz.dibujo.ref !== undefined ? (pz.dibujo.ref - c.y0) * k : null }; };
  const hojas: Colocado[][] = [];
  let hoja: Colocado[] = [], y = Y0, fila: { pz: Pieza; M: ReturnType<typeof medida> }[] = [];
  /** la fila con sus piezas, alineadas por su ref; si no entra al lado del rótulo, sube por encima del rótulo */
  const medidaFila = (fs: { M: ReturnType<typeof medida> }[]) => {
    const refMax = Math.max(0, ...fs.map(f => f.M.refo ?? 0));
    const alto = Math.max(...fs.map(f => TITULO_H + (f.M.refo !== null ? refMax - f.M.refo : 0) + f.M.dib));
    const ancho = fs.reduce((s, f) => s + f.M.w, 0) + sep * (fs.length - 1);
    return { refMax, alto, ancho };
  };
  /** dónde va una fila que empieza en y: al lado del rótulo (si entra en el ancho que deja) o arriba de él */
  const lugar = (yy: number, ancho: number) => (yy < yRot && ancho > xRot - X0 ? { y: yRot, x1: X1 } : { y: yy, x1: yy < yRot ? xRot : X1 });
  const cerrarFila = () => {
    if (!fila.length) return;
    const { refMax, alto, ancho } = medidaFila(fila), L = lugar(y, ancho);
    const libreW = L.x1 - X0 - ancho, gap = fila.length > 1 ? sep + Math.min(30, Math.max(0, libreW) / (fila.length - 1)) : 0;
    let x = X0 + Math.max(0, (L.x1 - X0 - (ancho - sep * (fila.length - 1) + gap * (fila.length - 1))) / 2);
    fila.forEach(f => { const dy = f.M.refo !== null ? refMax - f.M.refo : 0; hoja.push({ pz: f.pz, x, y: L.y + TITULO_H + dy, w: f.M.w, h: f.M.dib, c: f.M.c }); x += f.M.w + gap; });
    y = L.y + alto + sep; fila = [];
  };
  const entra = (fs: { M: ReturnType<typeof medida> }[]) => { const m = medidaFila(fs), L = lugar(y, m.ancho); return m.ancho <= L.x1 - X0 + 1e-6 && L.y + m.alto <= Y1 + 1e-6; };
  piezas.forEach(pz => {
    const M = medida(pz);
    if (entra([...fila, { M }])) { fila.push({ pz, M }); return; }
    if (fila.length) { cerrarFila(); if (entra([{ M }])) { fila.push({ pz, M }); return; } }
    // no entra en lo que queda de la hoja: lámina nueva
    if (hoja.length) { hojas.push(hoja); hoja = []; y = Y0; }
    fila.push({ pz, M });
  });
  cerrarFila();
  if (hoja.length) hojas.push(hoja);
  return hojas;
}

/** el nombre del plano en el rótulo de una lámina con varios dibujos */
function nombrePlano(cs: Colocado[]): string {
  if (cs.length === 1) return cs[0].pz.dibujo.titulo;
  const ts = cs.map(c => c.pz.dibujo.titulo);
  const junto = ts.join(' · ');
  return junto.length <= 46 ? junto : `${grupoDe(cs[0].pz.dibujo).nombre} (${cs.length})`;
}

export interface LaminaArmada { hoja: Hoja; codigo: string; contenido: string; escala: string }
/**
 * Todas las láminas: carátula con el índice (si se pide) y los grupos en orden. Las perspectivas van solas, a toda la
 * hoja. «portada»: un dibujo para la carátula (la axonometría), opcional.
 */
export function armarLaminas(piezas: Pieza[], formato: Formato, r: Omit<DatosRotulo, 'n' | 'de'>, op: { caratula?: boolean; portada?: Pieza | null } = {}): Hoja[] {
  const F = FORMATOS[formato];
  const grupos = new Map<string, Pieza[]>();
  piezas.forEach(pz => { const g = grupoDe(pz.dibujo).clave; if (!grupos.has(g)) grupos.set(g, []); grupos.get(g)!.push(pz); });
  const armadas: { cs: Colocado[] | null; solo?: Pieza; codigo: string }[] = [];
  grupos.forEach((ps, clave) => {
    let k = 0;
    const cod = () => `${clave}-${String(++k).padStart(2, '0')}`;
    const sueltas = ps.filter(p => p.dibujo.sinEscala), juntas = ps.filter(p => !p.dibujo.sinEscala);
    repartir(juntas, formato).forEach(cs => armadas.push({ cs, codigo: cod() }));
    sueltas.forEach(p => armadas.push({ cs: null, solo: p, codigo: cod() }));
  });
  const total = armadas.length + (op.caratula ? 1 : 0);
  const hojas: Hoja[] = [];
  const indice: { codigo: string; contenido: string; escala: string }[] = armadas.map(a => a.cs
    ? { codigo: a.codigo, contenido: nombrePlano(a.cs), escala: [...new Set(a.cs.map(c => `1:${c.pz.escala}`))].join(' · ') }
    : { codigo: a.codigo, contenido: a.solo!.dibujo.titulo, escala: a.solo!.dibujo.sinEscala ? 'S/E' : `1:${a.solo!.escala}` });
  if (op.caratula) hojas.push(caratula(formato, r, indice, op.portada ?? null, total));
  armadas.forEach((a, i) => {
    const n = i + 1 + (op.caratula ? 1 : 0), datos = { ...r, codigo: a.codigo, n, de: total };
    if (!a.cs) { hojas.push(lamina(a.solo!.dibujo, { formato, escala: a.solo!.dibujo.sinEscala ? null : a.solo!.escala }, datos)); return; }
    const prims: Prim[] = [marcoHoja(F)];
    a.cs.forEach(c => {
      const k = 1000 / c.pz.escala, wd = (c.c.x1 - c.c.x0) * k;
      const ox = c.x + Math.max(0, (c.w - wd) / 2);
      prims.push(...aPapel(c.pz.dibujo, c.pz.escala, ox, c.y, c.c.x0, c.c.y0));
      prims.push(...tituloDibujo(c.pz.dibujo, c.pz.escala, ox, c.y - 9));
    });
    const escalas = [...new Set(a.cs.map(c => c.pz.escala))];
    prims.push(...rotulo(F.ancho - MARGEN.der, MARGEN.aba, datos, nombrePlano(a.cs), escalas.length === 1 ? `1:${escalas[0]}` : 'INDICADAS'));
    hojas.push({ ancho: F.ancho, alto: F.alto, prims, nombre: nombrePlano(a.cs) });
  });
  return hojas;
}

/** la carátula: la obra, quién y cuándo, el índice de láminas y (si hay) la axonometría */
function caratula(formato: Formato, r: Omit<DatosRotulo, 'n' | 'de'>, indice: { codigo: string; contenido: string; escala: string }[], portada: Pieza | null, total: number): Hoja {
  const F = FORMATOS[formato], prims: Prim[] = [marcoHoja(F)], m = MARGEN, s = F.ancho / 841;
  const tx = (x: number, y: number, t: string, alto: number, negrita = false, ancla: 'inicio' | 'medio' | 'fin' = 'inicio') => prims.push({ t: 'texto', p: { x, y }, s: t, alto, ancla, rot: 0, negrita, gris: 0 });
  const x0 = m.izq + 20 * s, yT = F.alto - m.arr - 40 * s;
  tx(x0, yT, r.obra.toUpperCase(), Math.min(14 * s, (F.ancho * 0.55) / Math.max(10, r.obra.length) * 1.6), true);
  tx(x0, yT - 14 * s, 'PLANOS DE ARQUITECTURA', 6 * s);
  if (r.curso) tx(x0, yT - 24 * s, r.curso, 4 * s);
  tx(x0, yT - 32 * s, `${r.autor ? r.autor + ' · ' : ''}${r.fecha}`, 4 * s);
  // el índice
  let y = yT - 52 * s;
  tx(x0, y, 'ÍNDICE DE LÁMINAS', 4.5 * s, true); y -= 8 * s;
  prims.push({ t: 'trazo', pts: [{ x: x0, y: y + 5 * s }, { x: x0 + 150 * s, y: y + 5 * s }], cerrado: false, grosor: 0.35, tipo: 'continua', gris: 0 });
  const alto = Math.min(3.2 * s, (y - m.aba - 70) / Math.max(1, indice.length) / 1.7);
  indice.forEach(it => {
    tx(x0, y, it.codigo, alto, true); tx(x0 + 22 * s, y, it.contenido.length > 60 ? it.contenido.slice(0, 59) + '…' : it.contenido, alto); tx(x0 + 150 * s, y, it.escala, alto, false, 'fin');
    y -= alto * 1.7;
  });
  if (portada) {
    const zona = { x0: F.ancho * 0.5, x1: F.ancho - m.der - 15, y0: m.aba + ROT_H + 20, y1: F.alto - m.arr - 15 };
    const c = cajaDibujo(portada.dibujo), n = Math.max((c.x1 - c.x0) * 1000 / (zona.x1 - zona.x0), (c.y1 - c.y0) * 1000 / (zona.y1 - zona.y0)) * 1.02;
    const k = 1000 / n, w = (c.x1 - c.x0) * k, h = (c.y1 - c.y0) * k;
    prims.push(...aPapel(portada.dibujo, n, zona.x0 + (zona.x1 - zona.x0 - w) / 2, zona.y0 + (zona.y1 - zona.y0 - h) / 2, c.x0, c.y0));
  }
  prims.push(...rotulo(F.ancho - m.der, m.aba, { ...r, codigo: 'CA-00', n: 1, de: total }, 'Carátula e índice', '—'));
  return { ancho: F.ancho, alto: F.alto, prims, nombre: 'Carátula' };
}
