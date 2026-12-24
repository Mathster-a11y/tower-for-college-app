/**
 * Láminas: los dibujos puestos a escala en una hoja IRAM (4504) con su recuadro y el rótulo (4508), como primitivas en
 * milímetros de papel (origen abajo a la izquierda). El PDF y la vista previa dibujan estas primitivas; el DXF va en
 * metros, directo del dibujo (dxf.ts).
 */
import { CAPAS, anchoTextoMm, cajaDibujo, ESCALAS, fm, fNivel, type Dibujo, type Entidad, type P, type TipoLinea } from './dibujo';

export type Prim =
  | { t: 'trazo'; pts: P[]; cerrado: boolean; grosor: number; tipo: TipoLinea; gris: number }
  | { t: 'relleno'; pts: P[]; huecos?: P[][]; gris: number }
  | { t: 'texto'; p: P; s: string; alto: number; ancla: 'inicio' | 'medio' | 'fin'; rot: number; negrita: boolean; gris: number };

export interface Hoja { ancho: number; alto: number; prims: Prim[]; nombre: string }
export type Formato = 'A1' | 'A3';
export const FORMATOS: Record<Formato, { ancho: number; alto: number }> = { A1: { ancho: 841, alto: 594 }, A3: { ancho: 420, alto: 297 } };

export interface DatosRotulo {
  obra: string; autor: string; curso?: string; fecha: string;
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
  const trazo = (pts: P[], cerrado: boolean, capa: keyof typeof CAPAS) => { const c = CAPAS[capa]; out.push({ t: 'trazo', pts: pts.map(X), cerrado, grosor: c.grosor, tipo: c.tipo, gris: c.gris }); };
  const texto = (p: P, s: string, alto: number, ancla: 'inicio' | 'medio' | 'fin' = 'inicio', rot = 0, negrita = false) => out.push({ t: 'texto', p, s, alto, ancla, rot, negrita, gris: 0 });
  const una = (e: Entidad) => {
    switch (e.t) {
      case 'linea': trazo([e.a, e.b], false, e.capa); break;
      case 'poli': trazo(e.pts, e.cerrada, e.capa); break;
      case 'circulo': {
        const pts = Array.from({ length: 48 }, (_, i) => ({ x: e.c.x + e.r * Math.cos((i / 48) * 2 * Math.PI), y: e.c.y + e.r * Math.sin((i / 48) * 2 * Math.PI) }));
        if (e.relleno) out.push({ t: 'relleno', pts: pts.map(X), gris: e.relleno === 'macizo' ? 0.3 : 0.85 });
        trazo(pts, true, e.capa); break;
      }
      case 'area': {
        const pp = e.pts.map(X), hh = (e.huecos ?? []).map(h => h.map(X));
        if (e.relleno === 'macizo') out.push({ t: 'relleno', pts: pp, huecos: hh, gris: 0.32 });
        else if (e.relleno === 'vidrio') out.push({ t: 'relleno', pts: pp, huecos: hh, gris: 0.93 });
        else if (e.relleno === 'claro') out.push({ t: 'relleno', pts: pp, huecos: hh, gris: 0.86 });
        else if (e.relleno === 'hormigon' || e.relleno === 'tierra') {
          // hormigón: rayado a 45° cada 2 mm de papel; tierra: a 45° cada 1,2 mm, más fino
          const r = CAPAS.rayado, paso = e.relleno === 'hormigon' ? 2 : 1.2;
          rayar(pp, hh, 45, paso).forEach(([a, b]) => out.push({ t: 'trazo', pts: [a, b], cerrado: false, grosor: r.grosor, tipo: 'continua', gris: r.gris }));
        }
        if (e.borde !== false) { trazo(e.pts, true, e.capa); (e.huecos ?? []).forEach(h => trazo(h, true, e.capa)); }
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
/** escala gráfica: una barra en tramos de metros redondos (0 · 5 · 10 m a 1:100) */
function escalaGrafica(o: P, n: number): Prim[] {
  const k = 1000 / n, paso = [1, 2, 5, 10, 20, 50].find(m => m * k >= 8) ?? 50, tramos = 4, out: Prim[] = [];
  for (let i = 0; i < tramos; i++) {
    const r = [{ x: o.x + i * paso * k, y: o.y }, { x: o.x + (i + 1) * paso * k, y: o.y }, { x: o.x + (i + 1) * paso * k, y: o.y + 1.6 }, { x: o.x + i * paso * k, y: o.y + 1.6 }];
    if (i % 2 === 0) out.push({ t: 'relleno', pts: r, gris: 0 });
    out.push({ t: 'trazo', pts: r, cerrado: true, grosor: 0.18, tipo: 'continua', gris: 0 });
    out.push({ t: 'texto', p: { x: o.x + i * paso * k, y: o.y + 2.6 }, s: String(i * paso), alto: 2, ancla: 'medio', rot: 0, negrita: false, gris: 0 });
  }
  out.push({ t: 'texto', p: { x: o.x + tramos * paso * k, y: o.y + 2.6 }, s: `${tramos * paso} m`, alto: 2, ancla: 'medio', rot: 0, negrita: false, gris: 0 });
  return out;
}

/** rótulo IRAM 4508: abajo a la derecha, 185 mm de ancho, dentro del recuadro */
function rotulo(x1: number, y0: number, r: DatosRotulo, plano: string, escala: string): Prim[] {
  const W = 185, H = 50, x0 = x1 - W, out: Prim[] = [];
  const caja = (a: number, b: number, c: number, d: number, g = 0.5) => out.push({ t: 'trazo', pts: [{ x: a, y: b }, { x: c, y: b }, { x: c, y: d }, { x: a, y: d }], cerrado: true, grosor: g, tipo: 'continua', gris: 0 });
  // (un texto que no entra en su casilla se achica hasta entrar)
  const tx = (x: number, y: number, s: string, alto: number, negrita = false, ancla: 'inicio' | 'medio' | 'fin' = 'inicio', max = W - 4) => { const w = anchoTextoMm(s, alto, negrita); out.push({ t: 'texto', p: { x, y }, s, alto: w > max ? alto * (max / w) : alto, ancla, rot: 0, negrita, gris: 0 }); };
  caja(x0, y0, x1, y0 + H, 0.7);
  // filas: obra (arriba), plano, y abajo escala · fecha · dibujó · lámina
  caja(x0, y0 + 34, x1, y0 + H, 0.35); caja(x0, y0 + 16, x1, y0 + 34, 0.35);
  [x0 + 40, x0 + 80, x0 + 140].forEach(x => out.push({ t: 'trazo', pts: [{ x, y: y0 }, { x, y: y0 + 16 }], cerrado: false, grosor: 0.35, tipo: 'continua', gris: 0 }));
  tx(x0 + 2, y0 + H - 4, 'OBRA', 1.8); tx(x0 + 2, y0 + 38, r.obra.toUpperCase(), 4.2, true);
  tx(x0 + 2, y0 + 30, 'PLANO', 1.8); tx(x0 + 2, y0 + 20.5, plano.toUpperCase(), 4.2, true);
  tx(x0 + 2, y0 + 12.5, 'ESCALA', 1.8); tx(x0 + 2, y0 + 4, escala, 4, true, 'inicio', 36);
  tx(x0 + 42, y0 + 12.5, 'FECHA', 1.8); tx(x0 + 42, y0 + 4, r.fecha, 3.2, false, 'inicio', 36);
  tx(x0 + 82, y0 + 12.5, 'DIBUJÓ', 1.8); tx(x0 + 82, y0 + 4, r.autor || '—', 3.2, false, 'inicio', 56);
  tx(x0 + 142, y0 + 12.5, 'LÁMINA', 1.8); tx(x0 + 162, y0 + 3.5, `${r.n} / ${r.de}`, 5, true, 'medio');
  if (r.curso) tx(x1 - 2, y0 + H - 4, r.curso, 1.8, false, 'fin', 120);
  return out;
}

export interface OpcionesLamina { formato: Formato; escala?: number | null }
/** la escala (de la serie) con la que el dibujo entra en la hoja, en el mejor lugar */
export function escalaEnHoja(d: Dibujo, formato: Formato): number {
  const F = FORMATOS[formato], c = cajaDibujo(d), w0 = (c.x1 - c.x0) * 1000, h0 = (c.y1 - c.y0) * 1000;
  const zonas = [{ w: F.ancho - 35 - 24, h: F.alto - 20 - 70 - 12 }, { w: F.ancho - 35 - 185 - 24, h: F.alto - 20 - 22 - 12 }];
  return Math.min(...zonas.map(z => ESCALAS.find(e => w0 / e <= z.w && h0 / e <= z.h) ?? ESCALAS[ESCALAS.length - 1]));
}
/**
 * Una lámina con un dibujo: recuadro (IRAM 4504: margen de 25 mm a la izquierda para archivar y 10 mm en el resto),
 * el dibujo a la escala que entra (o la pedida), centrado arriba del rótulo, su título subrayado con la escala, la
 * escala gráfica y el norte si el dibujo lo tiene.
 */
export function lamina(d: Dibujo, o: OpcionesLamina, r: DatosRotulo): Hoja {
  const F = FORMATOS[o.formato], m = { izq: 25, der: 10, arr: 10, aba: 10 };
  const prims: Prim[] = [];
  const marco = [{ x: m.izq, y: m.aba }, { x: F.ancho - m.der, y: m.aba }, { x: F.ancho - m.der, y: F.alto - m.arr }, { x: m.izq, y: F.alto - m.arr }];
  prims.push({ t: 'trazo', pts: marco, cerrado: true, grosor: 0.7, tipo: 'continua', gris: 0 });
  // lugar para el dibujo: arriba del rótulo (todo el ancho) o a la izquierda del rótulo (todo el alto); el que deja la
  // escala más grande (una torre alta y angosta va a la izquierda, a lo alto de la hoja)
  const aire = 12, tituloH = 16, rotW = 185, rotH = 50;
  const zonas = [
    { x0: m.izq + aire, x1: F.ancho - m.der - aire, y0: m.aba + rotH + tituloH + 4, y1: F.alto - m.arr - aire },
    { x0: m.izq + aire, x1: F.ancho - m.der - rotW - aire, y0: m.aba + tituloH + 6, y1: F.alto - m.arr - aire },
  ];
  const c = cajaDibujo(d), w0 = (c.x1 - c.x0) * 1000, h0 = (c.y1 - c.y0) * 1000;
  const entra = (z: typeof zonas[0]) => ESCALAS.find(e => w0 / e <= z.x1 - z.x0 && h0 / e <= z.y1 - z.y0) ?? ESCALAS[ESCALAS.length - 1];
  const libre = (z: typeof zonas[0]) => Math.max(w0 / (z.x1 - z.x0), h0 / (z.y1 - z.y0)) * 1.02;
  const zona = d.sinEscala ? (libre(zonas[1]) < libre(zonas[0]) ? zonas[1] : zonas[0]) : o.escala ? zonas.find(z => w0 / o.escala! <= z.x1 - z.x0 && h0 / o.escala! <= z.y1 - z.y0) ?? zonas[0] : (entra(zonas[1]) < entra(zonas[0]) ? zonas[1] : zonas[0]);
  // una perspectiva no tiene escala: entra justo en el lugar (el número solo sirve para ubicarla)
  const n = d.sinEscala ? libre(zona) : o.escala ?? entra(zona);
  const k = 1000 / n, w = (c.x1 - c.x0) * k, h = (c.y1 - c.y0) * k;
  const zx0 = zona.x0, zx1 = zona.x1, zy0 = zona.y0, zy1 = zona.y1;
  const ox = zx0 + (zx1 - zx0 - w) / 2, oy = zy0 + (zy1 - zy0 - h) / 2;
  prims.push(...aPapel(d, n, ox, oy, c.x0, c.y0));
  // título debajo del dibujo: el nombre subrayado y la escala (como se rotula en arquitectura)
  const ty = Math.max(zy0 - tituloH + 8, oy - 12), tx = Math.max(zx0, ox);
  prims.push({ t: 'texto', p: { x: tx, y: ty }, s: d.titulo.toUpperCase(), alto: 5, ancla: 'inicio', rot: 0, negrita: true, gris: 0 });
  const largoT = anchoTextoMm(d.titulo.toUpperCase(), 5, true);
  prims.push({ t: 'trazo', pts: [{ x: tx, y: ty - 1.6 }, { x: tx + largoT, y: ty - 1.6 }], cerrado: false, grosor: 0.5, tipo: 'continua', gris: 0 });
  prims.push({ t: 'texto', p: { x: tx + largoT + 4, y: ty }, s: d.sinEscala ? 'SIN ESCALA' : `ESC. 1:${n}`, alto: 3.5, ancla: 'inicio', rot: 0, negrita: false, gris: 0 });
  if (d.sub) prims.push({ t: 'texto', p: { x: tx, y: ty - 6 }, s: d.sub, alto: 2.5, ancla: 'inicio', rot: 0, negrita: false, gris: 0 });
  if (!d.sinEscala) prims.push(...escalaGrafica({ x: tx + largoT + 8 + anchoTextoMm(`ESC. 1:${n}`, 3.5) + 6, y: ty - 0.5 }, n));
  if (d.norte !== null && d.norte !== undefined) prims.push(...norte({ x: F.ancho - m.der - 22, y: F.alto - m.arr - 22 }, d.norte));
  prims.push(...rotulo(F.ancho - m.der, m.aba, r, d.titulo, d.sinEscala ? 'S/E' : `1:${n}`));
  return { ancho: F.ancho, alto: F.alto, prims, nombre: d.titulo };
}
