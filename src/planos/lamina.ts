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
  | { t: 'texto'; p: P; s: string; alto: number; ancla: 'inicio' | 'medio' | 'fin'; rot: number; negrita: boolean; gris: number; rgb?: string }
  /** una imagen JPEG (base64) en el rectángulo de p0 a p1 del papel */
  | { t: 'imagen'; p0: P; p1: P; jpeg: string; ancho: number; alto: number; alfa?: string; png?: string };

export interface Hoja { ancho: number; alto: number; prims: Prim[]; nombre: string }
/** las hojas: A1 y A3 apaisadas y en vertical («v»); las verticales sirven para lo alto y angosto (cortes y vistas de una torre) */
export type Formato = 'A1' | 'A3' | 'A1v' | 'A3v';
export const FORMATOS: Record<Formato, { ancho: number; alto: number }> = { A1: { ancho: 841, alto: 594 }, A3: { ancho: 420, alto: 297 }, A1v: { ancho: 594, alto: 841 }, A3v: { ancho: 297, alto: 420 } };
/** la otra orientación de la misma hoja */
export const girada = (f: Formato): Formato => (f.endsWith('v') ? (f.slice(0, 2) as Formato) : (`${f}v` as Formato));
/** cómo se orientan las láminas: todas apaisadas, todas verticales o cada grupo como le conviene */
export type Orientacion = 'horizontal' | 'vertical' | 'auto';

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
/** «minAlto»: el alto mínimo de los textos en el papel (mm): 2,5 en A1 y 1,8 en A3 */
export function aPapel(d: Dibujo, n: number, ox: number, oy: number, x0: number, y0: number, minAlto = 0): Prim[] {
  const k = 1000 / n, X = (q: P): P => ({ x: ox + (q.x - x0) * k, y: oy + (q.y - y0) * k });
  const out: Prim[] = [];
  const trazo = (pts: P[], cerrado: boolean, capa: keyof typeof CAPAS, rgb?: string) => { const c = CAPAS[capa]; out.push({ t: 'trazo', pts: pts.map(X), cerrado, grosor: c.grosor, tipo: c.tipo, gris: c.gris, ...(rgb ? { rgb } : {}) }); };
  const fondoTexto = (p: P, s: string, alto: number, ancla: 'inicio' | 'medio' | 'fin', rot: number, negrita: boolean) => {
    if (Math.abs(rot) > 1) return;
    const w = anchoTextoMm(s, alto, negrita) + 1.2, x = ancla === 'medio' ? p.x - w / 2 : ancla === 'fin' ? p.x - w + 0.6 : p.x - 0.6;
    out.push({ t: 'relleno', pts: [{ x, y: p.y - 0.7 }, { x: x + w, y: p.y - 0.7 }, { x: x + w, y: p.y + alto * 1.05 }, { x, y: p.y + alto * 1.05 }], gris: 1 });
  };
  const texto = (p: P, s: string, alto0: number, ancla: 'inicio' | 'medio' | 'fin' = 'inicio', rot = 0, negrita = false, fondo = false) => {
    const alto = Math.max(alto0, minAlto);
    if (fondo) fondoTexto(p, s, alto, ancla, rot, negrita);
    out.push({ t: 'texto', p, s, alto, ancla, rot, negrita, gris: 0 });
  };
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
      case 'texto': texto(X(e.p), e.s, e.alto, e.ancla ?? 'inicio', e.rot ?? 0, !!e.negrita, !!e.fondo); break;
      case 'imagen': out.push({ t: 'imagen', p0: X(e.p0), p1: X(e.p1), jpeg: e.jpeg, ancho: e.ancho, alto: e.alto, ...(e.alfa ? { alfa: e.alfa } : {}), ...(e.png ? { png: e.png } : {}) }); break;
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
        texto(m, e.texto ?? fm(L / k), 2.2, 'medio', rot, false, rot === 0);
        break;
      }
      case 'nivel': {
        // el nivel: triángulo apoyado en la línea, una línea corta y la cota con signo (+3,50)
        const q = X(e.p), s = e.lado === 'izq' ? -1 : 1, c = CAPAS.cotas;
        out.push({ t: 'relleno', pts: [{ x: q.x, y: q.y }, { x: q.x - 1.4, y: q.y + 2.4 }, { x: q.x + 1.4, y: q.y + 2.4 }], gris: 0 });
        out.push({ t: 'trazo', pts: [{ x: q.x - s * 2, y: q.y }, { x: q.x + s * (e.nombre ? 24 : 16), y: q.y }], cerrado: false, grosor: c.grosor, tipo: 'continua', gris: 0 });
        texto({ x: q.x + s * 2.5, y: q.y + 1 }, e.nombre ? (s > 0 ? `${fNivel(e.valor)}  ${e.nombre}` : `${e.nombre}  ${fNivel(e.valor)}`) : fNivel(e.valor), 2.5, s > 0 ? 'inicio' : 'fin', 0, false, true);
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

/** el rótulo en columna: la misma información, de arriba hacia abajo, en una franja de 64 mm a la derecha */
function rotuloColumna(F: { ancho: number; alto: number }, r: DatosRotulo, plano: string, escala: string): Prim[] {
  const m = MARGEN, x1 = F.ancho - m.der, x0 = x1 - COL_W, y0 = m.aba, y1 = F.alto - m.arr, W = COL_W, out: Prim[] = [];
  const linea = (a: number, b: number, c: number, d: number, g = 0.35) => out.push({ t: 'trazo', pts: [{ x: a, y: b }, { x: c, y: d }], cerrado: false, grosor: g, tipo: 'continua', gris: 0 });
  const tx = (y: number, s: string, alto: number, negrita = false) => { const w = anchoTextoMm(s, alto, negrita) * 1.08, max = W - 4; out.push({ t: 'texto', p: { x: x0 + 2, y }, s, alto: w > max ? alto * (max / w) : alto, ancla: 'inicio', rot: 0, negrita, gris: 0 }); };
  linea(x0, y0, x0, y1, 0.7);
  // de abajo hacia arriba: lámina, escala/fecha, dibujó, materia, plano, obra
  const filas: [string, string, number, boolean][] = [[`LÁMINA${r.revision ? ` · REV. ${r.revision}` : ''}`, `${r.codigo ?? ''}   ${r.n} / ${r.de}`, 5, true], ['ESCALA', escala, 4, true], ['FECHA', r.fecha, 3.2, false], ['DIBUJÓ', r.autor || '—', 3.2, false], ['MATERIA', r.curso || '—', 2.6, false]];
  let y = y0;
  filas.forEach(([t, v, a, n]) => { tx(y + 3, v, a, n); tx(y + 3 + a + 2, t, 1.8); y += a + 9; linea(x0, y, x1, y); });
  // el plano y la obra, más altos: los textos se parten en renglones
  const bloque = (t: string, v: string, alto: number) => {
    const ren: string[] = []; let lin = '';
    v.toUpperCase().split(' ').forEach(w => { if (anchoTextoMm((lin + ' ' + w).trim(), alto, true) > W - 4) { ren.push(lin.trim()); lin = w; } else lin += ' ' + w; }); if (lin.trim()) ren.push(lin.trim());
    ren.reverse().forEach((s, k) => out.push({ t: 'texto', p: { x: x0 + 2, y: y + 3 + k * (alto + 1.5) }, s, alto, ancla: 'inicio', rot: 0, negrita: true, gris: 0 }));
    y += 3 + ren.length * (alto + 1.5); tx(y, t, 1.8); y += 5; linea(x0, y, x1, y);
  };
  bloque('PLANO', plano, 4); bloque('OBRA', r.obra, 4.2);
  tx(y + 3, 'IRAM 4504 · 4508 · 4502 · 4513', 1.8);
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

/** dónde va el rótulo: abajo a la derecha (IRAM 4508) o en una columna a la derecha de toda la altura (deja libre la fila de abajo) */
export type ModoRotulo = 'abajo' | 'columna';
export interface OpcionesLamina { formato: Formato; escala?: number | null; rotulo?: ModoRotulo }
const COL_W = 64;
/** el alto mínimo de los textos según la hoja (en A1 se plotea y se mira de más lejos) */
export const minTexto = (f: Formato) => (f.startsWith('A1') ? 2.5 : 1.8);
/** la escala que entra en la mejor de las dos orientaciones */
export const escalaEnHojaAuto = (d: Dibujo, f: Formato, rot: ModoRotulo = 'abajo') => Math.min(escalaEnHoja(d, f, rot), escalaEnHoja(d, girada(f), rot));
const MARGEN = { izq: 25, der: 10, arr: 10, aba: 10 }, ROT_W = 185, ROT_H = 50, TITULO_H = 16;
/** la escala (de la serie) con la que el dibujo entra en la hoja, en el mejor lugar */
export function escalaEnHoja(d: Dibujo, formato: Formato, rot: ModoRotulo = 'abajo'): number {
  const c = cajaDibujo(d), w0 = (c.x1 - c.x0) * 1000, h0 = (c.y1 - c.y0) * 1000;
  return Math.min(...zonasHoja(formato, rot).map(z => ESCALAS.find(e => w0 / e <= z.x1 - z.x0 && h0 / e <= z.y1 - z.y0) ?? ESCALAS[ESCALAS.length - 1]));
}
/** los dos lugares para un dibujo: arriba del rótulo (todo el ancho) o a su izquierda (todo el alto) */
export function zonasHoja(formato: Formato, rot: ModoRotulo = 'abajo') {
  const F = FORMATOS[formato], m = MARGEN, aire = 12;
  if (rot === 'columna') { const z = { x0: m.izq + aire, x1: F.ancho - m.der - COL_W - aire, y0: m.aba + aire + TITULO_H, y1: F.alto - m.arr - aire }; return [z, z]; }
  return [
    { x0: m.izq + aire, x1: F.ancho - m.der - aire, y0: m.aba + ROT_H + TITULO_H + 4, y1: F.alto - m.arr - aire },
    { x0: m.izq + aire, x1: F.ancho - m.der - ROT_W - aire, y0: m.aba + TITULO_H + 6, y1: F.alto - m.arr - aire },
  ];
}

/** el título de un dibujo, debajo: el nombre subrayado, la escala, la escala gráfica y el norte chico si lo tiene */
function tituloDibujo(d: Dibujo, n: number, tx: number, ty: number, maxAncho = Infinity): Prim[] {
  const out: Prim[] = [], T = d.titulo.toUpperCase(), largoT = anchoTextoMm(T, 4.5, true);
  out.push({ t: 'texto', p: { x: tx, y: ty }, s: T, alto: 4.5, ancla: 'inicio', rot: 0, negrita: true, gris: 0 });
  out.push({ t: 'trazo', pts: [{ x: tx, y: ty - 1.5 }, { x: tx + largoT, y: ty - 1.5 }], cerrado: false, grosor: 0.5, tipo: 'continua', gris: 0 });
  // si no entra en un renglón (una columna angosta), la escala, la escala gráfica y el norte van en el de abajo
  const dos = anchoTitulo(d, n) > maxAncho, yE = dos ? ty - 6 : ty;
  const esc = d.sinEscala ? 'SIN ESCALA' : `ESC. 1:${n}`;
  let x = dos ? tx : tx + largoT + 4;
  out.push({ t: 'texto', p: { x, y: yE }, s: esc, alto: 3.2, ancla: 'inicio', rot: 0, negrita: false, gris: 0 });
  x += 4 + anchoTextoMm(esc, 3.2);
  if (!d.sinEscala) { out.push(...escalaGrafica({ x, y: yE - 0.5 }, n)); x += 4 * (PASOS_EG.find(m => m * 1000 / n >= 8) ?? 50) * 1000 / n + 12; }
  if (d.norte !== null && d.norte !== undefined) out.push(...norte({ x: x + 4, y: yE + 1 }, d.norte, 4.5));
  if (d.sub) out.push({ t: 'texto', p: { x: tx, y: yE - 5.5 }, s: d.sub, alto: 2.2, ancla: 'inicio', rot: 0, negrita: false, gris: 0 });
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
  const zonas = zonasHoja(o.formato, o.rotulo);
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
  prims.push(...aPapel(d, n, ox, oy, c.x0, c.y0, minTexto(o.formato)));
  prims.push(...tituloDibujo(d, n, Math.max(zona.x0, ox), Math.max(zona.y0 - TITULO_H + 8, oy - 11)));
  prims.push(...(o.rotulo === 'columna' ? rotuloColumna(F, r, d.titulo, d.sinEscala ? 'S/E' : `1:${n}`) : rotulo(F.ancho - MARGEN.der, MARGEN.aba, r, d.titulo, d.sinEscala ? 'S/E' : `1:${n}`)));
  return { ancho: F.ancho, alto: F.alto, prims, nombre: d.titulo };
}

// ------------------------------------------------------------------ láminas con varios dibujos
/** «rehacer»: el mismo dibujo armado a otra escala (textos, cotas y notas miden mm del papel), para poder cambiarla */
export interface Pieza { dibujo: Dibujo; escala: number; rehacer?: (esc: number) => Dibujo }
/** qué dibujos comparten lámina y con qué código: plantas · cimientos y techos · cortes · vistas · detalle · 3D · exo */
export function grupoDe(d: Dibujo): { clave: string; codigo: string; nombre: string } {
  switch (d.clase) {
    case 'implantacion': return { clave: 'IM', codigo: 'IM', nombre: 'Implantación' };
    case 'planta': return { clave: 'PL', codigo: 'PL', nombre: 'Plantas' };
    case 'estructura': return { clave: 'ES', codigo: 'ES', nombre: 'Plantas de estructura' };
    case 'ampliacion': return { clave: 'AM', codigo: 'AM', nombre: 'Ampliaciones' };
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
export function repartir(piezas: Pieza[], formato: Formato, rot: ModoRotulo = 'abajo'): Colocado[][] {
  const F = FORMATOS[formato], m = MARGEN, aire = 10, sep = 14, col = rot === 'columna';
  const X0 = m.izq + aire, X1 = F.ancho - m.der - aire - (col ? COL_W : 0), Y0 = m.aba + aire, Y1 = F.alto - m.arr - aire, xRot = col ? X1 : F.ancho - m.der - ROT_W - aire, yRot = col ? Y0 : m.aba + ROT_H + aire;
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
  const ts = cs.map(c => c.pz.dibujo.titulo);
  if (ts.length === 1) return ts[0];
  // el comienzo común a todos (hasta una palabra entera) va una vez: «Alzado del exoesqueleto · caras sur, este y norte»
  let k = 0; while (k < ts[0].length && ts.every(t => t[k] === ts[0][k])) k++;
  const corte = ts[0].lastIndexOf(' ', k);
  const pre = corte > 6 ? ts[0].slice(0, corte).replace(/[·\-–]\s*$/, '').trim() : '';
  const resto = ts.map(t => (pre ? t.slice(pre.length).replace(/^\s*[·\-–]?\s*/, '') : t));
  const lista = resto.length > 1 ? `${resto.slice(0, -1).join(', ')} y ${resto[resto.length - 1]}` : resto[0];
  return pre ? `${pre}: ${lista}` : lista;
}

export interface LaminaArmada { hoja: Hoja; codigo: string; contenido: string; escala: string }
/**
 * Todas las láminas: carátula con el índice (si se pide) y los grupos en orden. Las perspectivas van solas, a toda la
 * hoja. «portada»: un dibujo para la carátula (la axonometría), opcional.
 */
export function armarLaminas(piezas: Pieza[], formato: Formato, r: Omit<DatosRotulo, 'n' | 'de'>, op: { caratula?: boolean; portada?: Pieza | null; rotulo?: ModoRotulo; datosObra?: string[]; orientacion?: Orientacion } = {}): Hoja[] {
  const rm = op.rotulo ?? 'abajo';
  const grupos = new Map<string, Pieza[]>();
  piezas.forEach(pz => { const g = grupoDe(pz.dibujo).clave; if (!grupos.has(g)) grupos.set(g, []); grupos.get(g)!.push(pz); });
  const armadas: { cs: Colocado[] | null; solo?: Pieza; grilla?: PaginaGrilla; codigo: string; f?: Formato }[] = [];
  // de lo general a lo particular: implantación, plantas, techos y cimientos, cortes, vistas, ampliaciones, detalle, 3D, exo
  const ORDEN = ['IM', 'PL', 'ES', 'TC', 'CO', 'VI', 'AM', 'DE', '3D', 'EX'];
  [...grupos.entries()].sort((a, b) => ORDEN.indexOf(a[0]) - ORDEN.indexOf(b[0])).forEach(([clave, ps]) => {
    let k = 0;
    const cod = () => `${clave}-${String(++k).padStart(2, '0')}`;
    const sueltas = ps.filter(p => p.dibujo.sinEscala), juntas = ps.filter(p => !p.dibujo.sinEscala);
    // la orientación del grupo: la pedida o, en automático, la que no se pasa de la hoja y usa menos láminas
    const base = formato.slice(0, 2) as Formato, h = base, v = girada(base);
    const opciones = op.orientacion === 'vertical' ? [v] : op.orientacion === 'auto' ? [h, v] : [h];
    const evaluar = (ps: Pieza[], f: Formato) => { const hs = repartir(ps, f, rm), F2 = FORMATOS[f]; const pasa = hs.flat().filter(c => c.y + c.h > F2.alto - MARGEN.arr + 1 || c.x + c.w > F2.ancho - MARGEN.der + 1).length; return { f, hs, pasa, costo: pasa * 100 + hs.length }; };
    /** el grupo armado en la hoja f: los dibujos que no entran se achican y después todo el grupo se agranda mientras entre */
    const armar = (f: Formato) => {
      let mejor = evaluar(juntas, f);
      // achicar: un dibujo que no entra en la hoja (la escala se eligió para la otra orientación) va a la escala siguiente
      for (let k = 0; k < 6 && mejor.pasa > 0; k++) {
        const F2 = FORMATOS[mejor.f], fuera = new Set(mejor.hs.flat().filter(c => c.y + c.h > F2.alto - MARGEN.arr + 1 || c.x + c.w > F2.ancho - MARGEN.der + 1).map(c => c.pz));
        let cambio = false;
        const ps = mejor.hs.flat().map(c => c.pz).map(pz => {
          if (!fuera.has(pz) || !pz.rehacer || pz.dibujo.sinEscala) return pz;
          const e2 = ESCALAS.find(e => e > pz.escala + 1e-9); if (!e2) return pz;
          cambio = true; return { ...pz, escala: e2, dibujo: pz.rehacer(e2) };
        });
        if (!cambio) break;
        mejor = evaluar(ps, mejor.f);
      }
      // agrandar: todo el grupo a la escala siguiente (más grande) mientras entre en las mismas hojas sin salirse; así los
      // dibujos llenan la lámina y los del mismo tipo siguen a la misma escala entre sí
      for (let k = 0, ps = mejor.hs.flat().map(c => c.pz); k < 6 && mejor.pasa === 0; k++) {
        const sig = agrandar(ps); if (!sig) break;
        const ev = evaluar(sig, mejor.f);
        if (ev.pasa > 0 || ev.hs.length > mejor.hs.length) break;
        mejor = ev; ps = sig;
      }
      // y la hoja con un solo dibujo: ese dibujo, solo, tan grande como entre
      return mejor;
    };
    // la orientación: la que usa menos hojas sin salirse y, entre esas, la que deja los dibujos más grandes
    const tamaño = (ev: ReturnType<typeof evaluar>) => ev.hs.flat().reduce((a, c) => a + c.w * c.h, 0);
    const mejor = opciones.map(armar).reduce((m, x) => (x.costo < m.costo || (x.costo === m.costo && tamaño(x) > tamaño(m) * 1.05) ? x : m));
    // (en las vistas 3D, el exo, los detalles y las ampliaciones, cada hoja por su lado aunque tenga varios dibujos)
    const porHoja = ['3D', 'EX', 'DE', 'AM', 'IM'].includes(clave);
    mejor.hs = mejor.hs.map(cs => {
      if (cs.length !== 1 && !porHoja) return cs;
      let mejorCs = cs, ps = cs.map(c => c.pz);
      for (let k = 0; k < 6; k++) { const sig = agrandar(ps); if (!sig) break; const ev = evaluar(sig, mejor.f); if (ev.pasa > 0 || ev.hs.length > 1) break; mejorCs = ev.hs[0]; ps = sig; }
      return mejorCs;
    });
    mejor.hs.forEach(cs => armadas.push({ cs, codigo: cod(), f: mejor.f }));
    // una perspectiva sola: en la orientación de su imagen (alta, vertical)
    // las perspectivas: varias por lámina, en una grilla (cada una del tamaño más grande que entra en su celda)
    let resto = [...sueltas];
    while (resto.length) {
      const pag = paginaGrilla(resto, opciones, rm);
      armadas.push({ cs: null, grilla: pag, codigo: cod(), f: pag.f });
      resto = resto.slice(pag.celdas.length);
    }
  });
  const total = armadas.length + (op.caratula ? 1 : 0);
  const hojas: Hoja[] = [];
  const nombreGrilla = (g: PaginaGrilla) => g.celdas.map(c => c.pz.dibujo.titulo).join(' · ');
  const indice: { codigo: string; contenido: string; escala: string }[] = armadas.map(a => a.cs
    ? { codigo: a.codigo, contenido: nombrePlano(a.cs), escala: [...new Set(a.cs.map(c => `1:${c.pz.escala}`))].join(' · ') }
    : a.grilla ? { codigo: a.codigo, contenido: nombreGrilla(a.grilla), escala: 'S/E' }
    : { codigo: a.codigo, contenido: a.solo!.dibujo.titulo, escala: a.solo!.dibujo.sinEscala ? 'S/E' : `1:${a.solo!.escala}` });
  if (op.caratula) hojas.push(caratula(formato, r, indice, op.portada ?? null, total, rm, op.datosObra ?? []));
  armadas.forEach((a, i) => {
    const n = i + 1 + (op.caratula ? 1 : 0), datos = { ...r, codigo: a.codigo, n, de: total };
    const fH = a.f ?? formato, FH = FORMATOS[fH];
    if (a.grilla) {
      const prims: Prim[] = [marcoHoja(FH)];
      a.grilla.celdas.forEach(c => {
        prims.push(...aPapel(c.pz.dibujo, c.n, c.ox, c.oy, c.c.x0, c.c.y0, minTexto(fH)));
        prims.push(...tituloDibujo(c.pz.dibujo, c.n, c.ox, c.oy - 9));
      });
      const nom = nombreGrilla(a.grilla);
      prims.push(...(rm === 'columna' ? rotuloColumna(FH, datos, nom, 'S/E') : rotulo(FH.ancho - MARGEN.der, MARGEN.aba, datos, nom, 'S/E')));
      hojas.push({ ancho: FH.ancho, alto: FH.alto, prims, nombre: nom }); return;
    }
    if (!a.cs) { hojas.push(lamina(a.solo!.dibujo, { formato: fH, escala: a.solo!.dibujo.sinEscala ? null : a.solo!.escala, rotulo: rm }, datos)); return; }
    const prims: Prim[] = [marcoHoja(FH)];
    a.cs.forEach(c => {
      const k = 1000 / c.pz.escala, wd = (c.c.x1 - c.c.x0) * k;
      const ox = c.x + Math.max(0, (c.w - wd) / 2);
      prims.push(...aPapel(c.pz.dibujo, c.pz.escala, ox, c.y, c.c.x0, c.c.y0, minTexto(fH)));
      prims.push(...tituloDibujo(c.pz.dibujo, c.pz.escala, ox, c.y - 9));
    });
    const escalas = [...new Set(a.cs.map(c => c.pz.escala))];
    const esc = escalas.length === 1 ? `1:${escalas[0]}` : 'INDICADAS';
    prims.push(...(rm === 'columna' ? rotuloColumna(FH, datos, nombrePlano(a.cs), esc) : rotulo(FH.ancho - MARGEN.der, MARGEN.aba, datos, nombrePlano(a.cs), esc)));
    hojas.push({ ancho: FH.ancho, alto: FH.alto, prims, nombre: nombrePlano(a.cs) });
  });
  return hojas;
}

/** las piezas a la escala normalizada siguiente, más grande (las que se pueden volver a armar); null si ninguna cambia */
function agrandar(ps: Pieza[]): Pieza[] | null {
  let cambio = false;
  const out = ps.map(pz => {
    if (!pz.rehacer || pz.dibujo.sinEscala) return pz;
    const e2 = [...ESCALAS].reverse().find(e => e < pz.escala - 1e-9);
    // (no más grande que 1:50 para los dibujos generales: el detalle tiene su propia serie)
    const esDetalle = pz.dibujo.clase === 'detalle' || /^nudo|^detalle/i.test(pz.dibujo.titulo);
    if (!e2 || (e2 < 50 && pz.escala >= 50 && !esDetalle) || (e2 < 10 && esDetalle)) return pz;
    cambio = true;
    return { ...pz, escala: e2, dibujo: pz.rehacer(e2) };
  });
  return cambio ? out : null;
}
/** una lámina de perspectivas en grilla: cada celda con su dibujo, su «escala» (solo para ubicarlo) y su origen en el papel */
interface PaginaGrilla { f: Formato; celdas: { pz: Pieza; n: number; ox: number; oy: number; c: ReturnType<typeof cajaDibujo> }[] }
/**
 * Arma la lámina siguiente de perspectivas: prueba cuántas entran (de una a seis), en qué orientación y en qué grilla
 * (columnas × filas), y se queda con la que pone más dibujos sin que ninguno quede chico (el lado mayor de cada uno, al
 * menos un 30 % del lado menor de la hoja). Entre las que ponen la misma cantidad, la de dibujos más grandes.
 */
function paginaGrilla(ps: Pieza[], formatos: Formato[], rm: ModoRotulo): PaginaGrilla {
  let mejor: { f: Formato; k: number; cols: number; filas: number; zona: ReturnType<typeof zonasHoja>[0]; area: number } | null = null;
  const cajas = ps.map(p => cajaDibujo(p.dibujo));
  formatos.forEach(f => {
    const F = FORMATOS[f], minLado = Math.min(F.ancho, F.alto) * 0.3;
    zonasHoja(f, rm).forEach(zona => {
      for (let k = Math.min(6, ps.length); k >= 1; k--) for (let cols = 1; cols <= k; cols++) {
        const filas = Math.ceil(k / cols), cw = (zona.x1 - zona.x0) / cols - 8, ch = (zona.y1 - zona.y0) / filas - TITULO_H - 4;
        if (cw <= 0 || ch <= 0) continue;
        let area = 0, chico = false;
        for (let j = 0; j < k; j++) { const c = cajas[j], w = (c.x1 - c.x0) * 1000, h = (c.y1 - c.y0) * 1000, n = Math.max(w / cw, h / ch); const wp = w / n, hp = h / n; if (Math.max(wp, hp) < minLado) chico = true; area += wp * hp; }
        if (chico && k > 1) continue;
        if (!mejor || k > mejor.k || (k === mejor.k && area > mejor.area)) mejor = { f, k, cols, filas, zona, area };
      }
    });
  });
  const m = mejor!, cw = (m.zona.x1 - m.zona.x0) / m.cols, ch = (m.zona.y1 - m.zona.y0) / m.filas;
  const celdas = ps.slice(0, m.k).map((pz, j) => {
    const c = cajas[j], w = (c.x1 - c.x0) * 1000, h = (c.y1 - c.y0) * 1000, cwi = cw - 8, chi = ch - TITULO_H - 4, n = Math.max(w / cwi, h / chi) * 1.02;
    const col = j % m.cols, fila = Math.floor(j / m.cols), x0 = m.zona.x0 + col * cw, yTop = m.zona.y1 - fila * ch;
    return { pz, n, c, ox: x0 + (cw - w / n) / 2, oy: yTop - 2 - chi + (chi - h / n) / 2 + 0 };
  });
  return { f: m.f, celdas };
}

/** la carátula: la obra, quién y cuándo, el índice de láminas y (si hay) la axonometría */
function caratula(formato: Formato, r: Omit<DatosRotulo, 'n' | 'de'>, indice: { codigo: string; contenido: string; escala: string }[], portada: Pieza | null, total: number, rm: ModoRotulo = 'abajo', datosObra: string[] = []): Hoja {
  const F = FORMATOS[formato], prims: Prim[] = [marcoHoja(F)], m = MARGEN, s = F.ancho / 841;
  const tx = (x: number, y: number, t: string, alto: number, negrita = false, ancla: 'inicio' | 'medio' | 'fin' = 'inicio') => prims.push({ t: 'texto', p: { x, y }, s: t, alto, ancla, rot: 0, negrita, gris: 0 });
  const x0 = m.izq + 20 * s, yT = F.alto - m.arr - 40 * s;
  tx(x0, yT, r.obra.toUpperCase(), Math.min(14 * s, (F.ancho * 0.55) / Math.max(10, r.obra.length) * 1.6), true);
  tx(x0, yT - 14 * s, 'PLANOS DE ARQUITECTURA', 6 * s);
  if (r.curso) tx(x0, yT - 24 * s, r.curso, 4 * s);
  tx(x0, yT - 32 * s, `${r.autor ? r.autor + ' · ' : ''}${r.fecha}`, 4 * s);
  // los datos de la obra (altura, pisos, superficie, estructura)
  let y = yT - 46 * s;
  datosObra.forEach(t => { tx(x0, y, t, 3.2 * s); y -= 5 * s; });
  // el índice
  y -= 6 * s;
  tx(x0, y, 'ÍNDICE DE LÁMINAS', 4.5 * s, true); y -= 8 * s;
  prims.push({ t: 'trazo', pts: [{ x: x0, y: y + 5 * s }, { x: x0 + 150 * s, y: y + 5 * s }], cerrado: false, grosor: 0.35, tipo: 'continua', gris: 0 });
  const alto = Math.min(3.2 * s, (y - m.aba - 70) / Math.max(1, indice.length) / 1.7);
  indice.forEach(it => {
    tx(x0, y, it.codigo, alto, true); tx(x0 + 22 * s, y, it.contenido.length > 60 ? it.contenido.slice(0, 59) + '…' : it.contenido, alto); tx(x0 + 150 * s, y, it.escala, alto, false, 'fin');
    y -= alto * 1.7;
  });
  if (portada) {
    const zona = { x0: F.ancho * 0.5, x1: F.ancho - m.der - 15 - (rm === 'columna' ? COL_W : 0), y0: m.aba + (rm === 'columna' ? 15 : ROT_H + 20), y1: F.alto - m.arr - 15 };
    const c = cajaDibujo(portada.dibujo), n = Math.max((c.x1 - c.x0) * 1000 / (zona.x1 - zona.x0), (c.y1 - c.y0) * 1000 / (zona.y1 - zona.y0)) * 1.02;
    const k = 1000 / n, w = (c.x1 - c.x0) * k, h = (c.y1 - c.y0) * k;
    prims.push(...aPapel(portada.dibujo, n, zona.x0 + (zona.x1 - zona.x0 - w) / 2, zona.y0 + (zona.y1 - zona.y0 - h) / 2, c.x0, c.y0));
  }
  prims.push(...(rm === 'columna' ? rotuloColumna(F, { ...r, codigo: 'CA-00', n: 1, de: total }, 'Carátula e índice', '—') : rotulo(F.ancho - m.der, m.aba, { ...r, codigo: 'CA-00', n: 1, de: total }, 'Carátula e índice', '—')));
  return { ancho: F.ancho, alto: F.alto, prims, nombre: 'Carátula' };
}

// ------------------------------------------------------------------ láminas de presentación
export interface PedidoPresentacion {
  titulo: string; epigrafe: string;
  /** la imagen que domina la lámina (columna izquierda, grande) */
  dominante: Pieza;
  /** las piezas de apoyo, apiladas en la columna derecha */
  apoyo: Pieza[];
  /** una pieza apaisada a todo el ancho, abajo (el corte perspectivado de un piso) */
  abajo?: Pieza | null;
}
/**
 * Una lámina de presentación en vertical: una imagen dominante a la izquierda (casi dos tercios del ancho), las piezas de
 * apoyo apiladas a la derecha, una franja a todo el ancho abajo si hace falta y la banda de título con el epígrafe al pie,
 * junto al rótulo. Cada pieza guarda su escala si entra en su lugar; si no, va a la escala normalizada que entra (y lo
 * dice su título); las perspectivas se ajustan al lugar.
 */
export function laminaPresentacion(formato: Formato, q: PedidoPresentacion, r: DatosRotulo): Hoja {
  const f = formato.endsWith('v') ? formato : girada(formato), F = FORMATOS[f], m = MARGEN, s = F.ancho / 594;
  const prims: Prim[] = [marcoHoja(F)];
  const x0 = m.izq + 12 * s, x1 = F.ancho - m.der - 12 * s, yTop = F.alto - m.arr - 12 * s, yBanda = m.aba + ROT_H, yBot = yBanda + 16 * s;
  const W = x1 - x0, gap = 10 * s;
  const hAbajo = q.abajo ? (() => { const c = cajaDibujo(q.abajo!.dibujo), asp = (c.x1 - c.x0) / Math.max(0.01, c.y1 - c.y0); return Math.min((yTop - yBot) * 0.34, W / asp + TITULO_H + 10); })() : 0;
  const yMedio = yBot + (hAbajo ? hAbajo + gap : 0);
  const wIzq = q.apoyo.length ? W * 0.6 : W;
  /** pone una pieza en la celda (x, y, w, h), con su título debajo */
  const poner = (pz: Pieza, x: number, y: number, w: number, h: number) => {
    const hu = h - TITULO_H - 2;
    if (hu <= 5 || w <= 5) return;
    const nec = (d: Dibujo) => { const c = cajaDibujo(d); return Math.max((c.x1 - c.x0) * 1000 / w, (c.y1 - c.y0) * 1000 / hu); };
    // cada pieza, a la escala normalizada más grande que entra en su lugar (en una lámina de presentación el dibujo llena
    // su lugar); si se puede, el dibujo se vuelve a armar a esa escala, así sus textos y notas no se pisan
    let d = pz.dibujo, n: number;
    if (d.sinEscala) n = nec(d) * 1.02;
    else {
      n = ESCALAS.find(e => e >= nec(d)) ?? nec(d);
      if (pz.rehacer) for (let k = 0; k < 6; k++) { const d2 = pz.rehacer(n), n2 = nec(d2); d = d2; if (n2 <= n * 1.001) break; const sig = ESCALAS.find(e => e > n); if (!sig) break; n = sig; }
    }
    const c = cajaDibujo(d), wd = (c.x1 - c.x0) * 1000, hd = (c.y1 - c.y0) * 1000;
    const ox = x + (w - wd / n) / 2, oy = y + TITULO_H + (hu - hd / n) / 2;
    prims.push(...aPapel(d, n, ox, oy, c.x0, c.y0, minTexto(f)));
    // el título entra en su lugar: se corre a la izquierda y, si igual no entra, va sin el paréntesis
    let dT = d; if (anchoTitulo(dT, n) > w && dT.titulo.includes(' (')) dT = { ...dT, titulo: dT.titulo.split(' (')[0] };
    const tx = Math.max(x, Math.min(ox, x + w - anchoTitulo(dT, n)));
    prims.push(...tituloDibujo(dT, n, tx, oy - 9, x + w - tx));
  };
  // dos disposiciones: en columnas (la dominante a la izquierda, el apoyo apilado a la derecha) o en filas (la dominante
  // arriba a todo el ancho y el apoyo en una fila debajo); se elige la que deja más grande a la dominante
  const cD = cajaDibujo(q.dominante.dibujo), aspD = (cD.x1 - cD.x0) / Math.max(0.01, cD.y1 - cD.y0), hTot = yTop - yMedio;
  const lado = (w: number, h: number) => Math.min(w, h * aspD);       // el ancho que alcanza la dominante en una celda
  const enFilas = q.apoyo.length > 0 && lado(W, hTot * 0.58) > lado(wIzq, hTot) * 1.15;
  if (enFilas) {
    const hD = hTot * 0.58, hA = hTot - hD - gap, wa = (W - gap * (q.apoyo.length - 1)) / q.apoyo.length;
    poner(q.dominante, x0, yTop - hD, W, hD);
    q.apoyo.forEach((pz, k) => poner(pz, x0 + k * (wa + gap), yMedio, wa, hA));
  } else {
    poner(q.dominante, x0, yMedio, wIzq, hTot);
    if (q.apoyo.length) { const hc = hTot / q.apoyo.length; q.apoyo.forEach((pz, k) => poner(pz, x0 + wIzq + gap, yTop - hc * (k + 1), W - wIzq - gap, hc)); }
  }
  if (q.abajo) poner(q.abajo, x0, yBot, W, hAbajo);
  // la banda de título, al pie y a la izquierda del rótulo
  const xT = m.izq + 12 * s, anchoBanda = F.ancho - m.der - ROT_W - xT - 10 * s;
  prims.push({ t: 'trazo', pts: [{ x: xT, y: yBanda + 4 * s }, { x: x1, y: yBanda + 4 * s }], cerrado: false, grosor: 0.7, tipo: 'continua', gris: 0 });
  // (el título entra en la banda, sin meterse en el rótulo: el alto sale del ancho real del texto)
  const altoT = Math.min(11 * s, anchoBanda / Math.max(1e-6, anchoTextoMm(q.titulo.toUpperCase(), 1, true)));
  prims.push({ t: 'texto', p: { x: xT, y: yBanda - 16 * s }, s: q.titulo.toUpperCase(), alto: altoT, ancla: 'inicio', rot: 0, negrita: true, gris: 0 });
  const palabras = q.epigrafe.split(' '), lineas: string[] = []; let ln = '';
  const maxC = Math.floor(anchoBanda / (3.4 * s * 0.55));
  palabras.forEach(w => { if ((ln + ' ' + w).trim().length > maxC) { lineas.push(ln.trim()); ln = w; } else ln += ' ' + w; }); if (ln.trim()) lineas.push(ln.trim());
  lineas.slice(0, 3).forEach((t, k) => prims.push({ t: 'texto', p: { x: xT, y: yBanda - 24 * s - k * 5 * s }, s: t, alto: 3.4 * s, ancla: 'inicio', rot: 0, negrita: false, gris: 0.25 }));
  prims.push(...rotulo(F.ancho - m.der, m.aba, r, q.titulo, 'INDICADAS'));
  return { ancho: F.ancho, alto: F.alto, prims, nombre: q.titulo };
}
