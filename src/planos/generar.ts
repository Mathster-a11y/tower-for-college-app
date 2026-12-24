/**
 * Los dibujos de arquitectura que salen del modelo: plantas por nivel (agrupadas en «planta tipo» cuando se repiten),
 * cortes, vistas (las cuatro fachadas), quinta fachada (la planta de techos) y planta de cimientos. Siguen la
 * convención de los planos de arquitectura: lo cortado en línea gruesa y relleno (poché), lo visto más allá en línea
 * fina, lo que está arriba del plano en trazos, ejes en trazo y punto con su burbuja, cotas y niveles con signo.
 */
import type { Proyecto, Muro } from '../engine/modelo';
import { huecoEn, muroEn, rectangulos, tipoDe } from '../engine/modelo';
import { enPlanta } from '../engine/perfil';
import { carpinteriaDeNivel, plantaDeNivel, puntosSilueta, type Vertice } from '../engine/silueta';
import { discretizarCurva } from '../engine/curvas';
import { solidosEnAltura, prismasCalados } from '../engine/aberturas';
import { espesorLosaEn } from '../engine/losasTipo';
import { contornoViga, enCota, vigasDe } from '../engine/entrepiso';
import { tramosBaranda } from '../engine/barandas';
import { geometriaTecho } from '../engine/techo';
import { bandasFachada, calcularPaneleria } from '../engine/carpinteria';
import type { Guia } from '../engine/guias';
import { corteFachada } from './detalle';
import { cajaDibujo, fm, nombreCorto, type Dibujo, type Entidad, type P } from './dibujo';

type Ents = Entidad[];
const cerrado = (q: P[]) => q;
const rect = (x0: number, y0: number, x1: number, y1: number): P[] => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
const nivelesOrden = (p: Proyecto) => p.niveles.map((n, i) => ({ n, i })).sort((a, b) => a.n.cota - b.n.cota);
const zTope = (p: Proyecto) => Math.max(...p.niveles.map(n => n.cota));
const zFondo = (p: Proyecto) => Math.min(...p.niveles.map(n => n.cota));
const presente = (m: Muro, z: number, p: Proyecto) => z >= (m.zDesde ?? zFondo(p)) - 1e-6 && z <= (m.zHasta ?? zTope(p)) + 1e-6;

/** la planta de un muro en una altura h sobre su piso (con sus vanos cortados si los atraviesa) */
function plantaMuro(m: Muro, hSobrePiso: number): { pts: P[]; huecos?: P[][] }[] {
  if (tipoDe(m) === 'perfil') { const pp = enPlanta(m); return [{ pts: discretizarCurva(pp.v), huecos: (pp.huecos ?? []).map(h => discretizarCurva(h)) }]; }
  return solidosEnAltura(m, hSobrePiso).map(pts => ({ pts }));
}

// ------------------------------------------------------------------ plantas
/** firma de lo que se ve en la planta de un nivel (para juntar los niveles iguales en una planta tipo) */
function firmaPlanta(p: Proyecto, i: number): string {
  const n = p.niveles[i], z = n.cota + 1.2;
  return JSON.stringify([plantaDeNivel(p, i).silueta, carpinteriaDeNivel(p, i)?.v ?? null, n.barandas ?? null, n.sinLosa ?? false,
    p.muros.filter(m => presente(m, z, p)).map(m => [m.id, muroEn(m, z).espesor, m.aberturas ?? null]),
    (p.huecosLosa ?? []).filter(h => huecoEn(h, n.cota)).map(h => h.id), vigasDe(p).filter(v => enCota(v, n.cota)).map(v => v.id)]);
}
/** los niveles agrupados: consecutivos con la misma planta van juntos («planta tipo») */
export function gruposDePlantas(p: Proyecto): { i: number; niveles: number[]; nombre: string }[] {
  const ord = nivelesOrden(p).filter(x => x.n.cota >= -1e-6 || true);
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

/** ejes (las guías con nombre) que cruzan la caja, con su burbuja en un extremo; r en metros */
function ejes(gs: Guia[], caja: { x0: number; y0: number; x1: number; y1: number }, r: number): Ents {
  const out: Ents = [], m = 2.5 * r;
  gs.forEach(g => {
    if (g.t !== 'recta') return;
    const a = (g.ang * Math.PI) / 180, ux = Math.cos(a), uy = Math.sin(a);
    // el tramo de la recta dentro de la caja agrandada
    const ts: number[] = [];
    const X0 = caja.x0 - m, X1 = caja.x1 + m, Y0 = caja.y0 - m, Y1 = caja.y1 + m;
    if (Math.abs(ux) > 1e-9) [X0, X1].forEach(x => { const t = (x - g.p.x) / ux, y = g.p.y + uy * t; if (y >= Y0 - 1e-9 && y <= Y1 + 1e-9) ts.push(t); });
    if (Math.abs(uy) > 1e-9) [Y0, Y1].forEach(y => { const t = (y - g.p.y) / uy, x = g.p.x + ux * t; if (x >= X0 - 1e-9 && x <= X1 + 1e-9) ts.push(t); });
    if (ts.length < 2) return;
    const t0 = Math.min(...ts), t1 = Math.max(...ts), A = { x: g.p.x + ux * t0, y: g.p.y + uy * t0 }, B = { x: g.p.x + ux * t1, y: g.p.y + uy * t1 };
    out.push({ t: 'linea', a: A, b: B, capa: 'ejes' });
    if (g.eje) {
      // burbuja en el extremo de abajo o de la izquierda
      const e = Math.abs(uy) > Math.abs(ux) ? (A.y < B.y ? A : B) : (A.x < B.x ? A : B), d = e === A ? -1 : 1;
      const c = { x: e.x + ux * d * r, y: e.y + uy * d * r };
      out.push({ t: 'circulo', c, r, capa: 'ejes' }, { t: 'texto', p: { x: c.x, y: c.y - r * 0.35 }, s: g.eje, alto: 3, capa: 'textos', ancla: 'medio', negrita: true });
    }
  });
  return out;
}

export interface OpcionesPlano { escala?: number }

export function plantaArq(p: Proyecto, i: number, titulo?: string, o: OpcionesPlano = {}): Dibujo {
  const n = p.niveles[i], z = n.cota, hc = 1.2, zc = z + hc, esc = o.escala ?? 100, mm = esc / 1000;
  const E: Ents = [];
  const sil = puntosSilueta(plantaDeNivel(p, i).silueta, 3);
  // la losa del piso (vista desde arriba) y la de arriba si vuela más (en trazos)
  if (!n.sinLosa) E.push({ t: 'poli', pts: sil, cerrada: true, capa: 'contorno' });
  const arriba = p.niveles.filter(x => x.cota > z + 1e-6).sort((a, b) => a.cota - b.cota)[0];
  if (arriba) {
    const ia = p.niveles.indexOf(arriba), sa = puntosSilueta(plantaDeNivel(p, ia).silueta, 3);
    if (JSON.stringify(sa) !== JSON.stringify(sil)) E.push({ t: 'poli', pts: sa, cerrada: true, capa: 'oculto' });
  }
  // huecos de losa: el contorno y la cruz (vacío), con su nombre
  (p.huecosLosa ?? []).filter(h => huecoEn(h, z) && h.v.length >= 3).forEach(h => {
    const pts = h.v.map(q => ({ x: q.x, y: q.y }));
    E.push({ t: 'poli', pts, cerrada: true, capa: 'vista' }, { t: 'linea', a: pts[0], b: pts[2 % pts.length], capa: 'vista' }, { t: 'linea', a: pts[1], b: pts[3 % pts.length], capa: 'vista' });
    const c = pts.reduce((s, q) => ({ x: s.x + q.x / pts.length, y: s.y + q.y / pts.length }), { x: 0, y: 0 });
    E.push({ t: 'texto', p: { x: c.x, y: c.y + 0.3 * esc / 100 }, s: h.tipo === 'ascensor' ? 'ASC.' : h.tipo === 'pleno' ? 'PLENO' : 'VACÍO', alto: 2, capa: 'textos', ancla: 'medio' });
  });
  // carpintería: la línea del vidrio y su marco (dos líneas a 6 cm)
  const carp = carpinteriaDeNivel(p, i)?.v;
  if (carp && carp.length >= 3) {
    const c = puntosSilueta(carp as Vertice[], 3);
    E.push({ t: 'poli', pts: c, cerrada: true, capa: 'carpinteria' });
  }
  // vigas de la losa de arriba (están arriba del plano de corte): en trazos
  if (arriba) vigasDe(p).filter(v => enCota(v, arriba.cota)).forEach(v => E.push({ t: 'poli', pts: contornoViga(v), cerrada: true, capa: 'oculto' }));
  // barandas de este nivel
  tramosBaranda(plantaDeNivel(p, i).silueta, n.barandas).forEach(t => E.push({ t: 'poli', pts: t.puntos, cerrada: t.cerrado, capa: n.barandas?.tipo === 'hormigon' ? 'contorno' : 'vista' }));
  // muros y columnas cortados a 1,20 m: rellenos (poché) con línea gruesa
  p.muros.filter(m => presente(m, zc, p)).forEach(m => {
    const mm2 = muroEn(m, zc);
    plantaMuro(mm2, hc).forEach(s => E.push({ t: 'area', pts: s.pts, huecos: s.huecos, relleno: 'macizo', capa: 'corte' }));
  });
  // ejes y cotas generales (de la losa)
  const c0 = cajaDibujo({ titulo: '', entidades: E });
  E.push(...ejes(p.guias ?? [], c0, 4 * mm));
  const d0 = 6 * mm;
  E.push({ t: 'cota', a: { x: c0.x0, y: c0.y0 }, b: { x: c0.x1, y: c0.y0 }, d: -d0 - 9 * mm, capa: 'cotas' });
  E.push({ t: 'cota', a: { x: c0.x0, y: c0.y1 }, b: { x: c0.x0, y: c0.y0 }, d: -d0 - 9 * mm, capa: 'cotas' });
  // cadena de cotas entre ejes (si hay ejes rectos a plomo)
  const ex = (p.guias ?? []).filter((g): g is Extract<Guia, { t: 'recta' }> => g.t === 'recta' && Math.abs(Math.cos((g.ang * Math.PI) / 180)) < 1e-6).map(g => g.p.x).sort((a, b) => a - b);
  for (let k = 0; k + 1 < ex.length; k++) E.push({ t: 'cota', a: { x: ex[k], y: c0.y0 }, b: { x: ex[k + 1], y: c0.y0 }, d: -d0, capa: 'cotas' });
  const ey = (p.guias ?? []).filter((g): g is Extract<Guia, { t: 'recta' }> => g.t === 'recta' && Math.abs(Math.sin((g.ang * Math.PI) / 180)) < 1e-6).map(g => g.p.y).sort((a, b) => a - b);
  for (let k = 0; k + 1 < ey.length; k++) E.push({ t: 'cota', a: { x: c0.x0, y: ey[k + 1] }, b: { x: c0.x0, y: ey[k] }, d: -d0, capa: 'cotas' });
  // marcas de los cortes A-A (y = 0, mirando hacia +y) y B-B (x = 0)
  const mk = 3 * mm;
  [['A', 'x'], ['B', 'y']].forEach(([l, eje]) => {
    const [a, b] = eje === 'x' ? [{ x: c0.x0 - 9 * mk, y: 0 }, { x: c0.x1 + 9 * mk, y: 0 }] : [{ x: 0, y: c0.y0 - 9 * mk }, { x: 0, y: c0.y1 + 9 * mk }];
    [a, b].forEach(q => {
      const d = eje === 'x' ? { x: 0, y: 1 } : { x: 1, y: 0 }, t = eje === 'x' ? { x: Math.sign(q.x), y: 0 } : { x: 0, y: Math.sign(q.y) };
      E.push({ t: 'linea', a: q, b: { x: q.x - t.x * 3 * mk, y: q.y - t.y * 3 * mk }, capa: 'corte' });
      E.push({ t: 'linea', a: q, b: { x: q.x + d.x * 2 * mk, y: q.y + d.y * 2 * mk }, capa: 'corte' });
      E.push({ t: 'texto', p: { x: q.x + d.x * 3 * mk + t.x * mk, y: q.y + d.y * 3 * mk + t.y * mk - mk * 0.4 }, s: l, alto: 4, capa: 'textos', ancla: 'medio', negrita: true });
    });
  });
  E.push({ t: 'nivel', p: { x: c0.x1 + 6 * mm, y: c0.y0 + 4 * mm }, valor: z, capa: 'cotas' });
  return { titulo: titulo ?? `Planta ${n.nombre}`, sub: `Nivel ${fm(z).replace('−', '−')} m · plano de corte a 1,20 m del piso`, entidades: E, escala: esc, norte: 90, clase: 'planta' };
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
  const ord = nivelesOrden(p), top = zTope(p), fondo = zFondo(p);
  let w0 = Infinity, w1 = -Infinity;
  // 1 · lo visto más allá del plano: el borde de cada losa (de punta a punta de lo que se ve) y la carpintería
  ord.forEach(({ n, i }) => {
    const pol = puntosSilueta(plantaDeNivel(p, i).silueta, 3), ws = pol.filter(q => u(q) >= c - 1e-6).map(w);
    if (!ws.length || n.sinLosa) return;
    const a = Math.min(...ws), b = Math.max(...ws), e = espesorLosaEn(p, n.cota);
    w0 = Math.min(w0, a); w1 = Math.max(w1, b);
    E.push({ t: 'poli', pts: rect(a, n.cota - e, b, n.cota), cerrada: true, capa: 'vista' });
  });
  // la carpintería vista: en cada banda, sus dos bordes (de losa a losa)
  bandasFachada(p).forEach(bd => {
    const ws = [...bd.a, ...bd.b].filter(q => u(q) >= c - 1e-6).map(w);
    if (!ws.length) return;
    const a = Math.min(...ws), b = Math.max(...ws);
    E.push({ t: 'linea', a: { x: a, y: bd.z0 }, b: { x: a, y: bd.z1 }, capa: 'carpinteria' }, { t: 'linea', a: { x: b, y: bd.z0 }, b: { x: b, y: bd.z1 }, capa: 'carpinteria' });
  });
  // 2 · lo cortado: losas (rellenas) y muros y columnas, piso por piso con sus vanos
  ord.forEach(({ n, i }) => {
    if (n.sinLosa) return;
    const xs = cruces(puntosSilueta(plantaDeNivel(p, i).silueta, 3)), e = espesorLosaEn(p, n.cota);
    for (let k = 0; k + 1 < xs.length; k += 2) E.push({ t: 'area', pts: rect(xs[k], n.cota - e, xs[k + 1], n.cota), relleno: 'macizo', capa: 'corte' });
    // vigas cortadas debajo de la losa
    vigasDe(p).filter(v => enCota(v, n.cota) && v.tipo !== 'plana').forEach(v => {
      const vs = cruces(contornoViga(v));
      for (let k = 0; k + 1 < vs.length; k += 2) E.push({ t: 'area', pts: v.tipo === 'invertida' ? rect(vs[k], n.cota, vs[k + 1], n.cota - e + v.alto) : rect(vs[k], n.cota - v.alto, vs[k + 1], n.cota - e), relleno: 'macizo', capa: 'corte' });
    });
  });
  const cotas = [...new Set(ord.map(x => x.n.cota))].sort((a, b) => a - b);
  p.muros.forEach(m => {
    const z0 = Math.max(fondo, m.zDesde ?? fondo), z1 = Math.min(top, m.zHasta ?? top);
    const pisos = [z0, ...cotas.filter(z => z > z0 + 1e-6 && z < z1 - 1e-6), z1];
    for (let k = 0; k + 1 < pisos.length; k++) {
      const za = pisos[k], zb = pisos[k + 1], mm2 = muroEn(m, (za + zb) / 2);
      const trozos = mm2.aberturas?.length && za >= 0 ? prismasCalados(mm2, za, zb) : null;
      const piezas = trozos?.length ? trozos.map(t => ({ pol: t.pol, za: t.za, zb: t.zb }))
        : (tipoDe(mm2) === 'perfil' ? [discretizarCurva(enPlanta(mm2).v)] : rectangulos(mm2).map(r => rect(r.x - r.ax / 2, r.y - r.ay / 2, r.x + r.ax / 2, r.y + r.ay / 2))).map(pol => ({ pol, za, zb }));
      piezas.forEach(pz => { const xs = cruces(pz.pol); for (let q = 0; q + 1 < xs.length; q += 2) E.push({ t: 'area', pts: rect(xs[q], pz.za, xs[q + 1], pz.zb), relleno: 'macizo', capa: 'corte', borde: true }); });
    }
  });
  // techo de remate: su corte por el plano
  if (p.techo && p.techo.tipo !== 'plano') {
    const iTop = p.niveles.findIndex(n => n.cota === top), g = geometriaTecho(puntosSilueta(carpinteriaDeNivel(p, iTop)?.v ?? plantaDeNivel(p, iTop).silueta, 2), p.techo);
    g.caras.forEach(tr => {
      const seg: P[] = [];
      for (let k = 0; k < 3; k++) { const a = tr[k], b = tr[(k + 1) % 3], ua = u(a) - c, ub = u(b) - c; if ((ua < 0) !== (ub < 0)) { const t = ua / (ua - ub); seg.push({ x: w(a) + (w(b) - w(a)) * t, y: top + a.z + (b.z - a.z) * t }); } }
      if (seg.length === 2) E.push({ t: 'linea', a: seg[0], b: seg[1], capa: 'corte' });
    });
  }
  if (!isFinite(w0)) { w0 = -10; w1 = 10; }
  // 3 · terreno, niveles y cotas de altura
  const ext = 30 * mm;
  E.push({ t: 'linea', a: { x: w0 - ext, y: 0 }, b: { x: w1 + ext, y: 0 }, capa: 'terreno' });
  E.push({ t: 'area', pts: rect(w0 - ext, Math.min(-1.2, fondo - 0.6), w0 - 0.3, 0), relleno: 'tierra', capa: 'rayado', borde: false });
  E.push({ t: 'area', pts: rect(w1 + 0.3, Math.min(-1.2, fondo - 0.6), w1 + ext, 0), relleno: 'tierra', capa: 'rayado', borde: false });
  const xn = w0 - 6 * mm;
  // los niveles a la izquierda, con su nombre; si dos quedan muy juntos en el papel, solo el primero lleva el nombre
  let ultimo = -Infinity;
  ord.forEach(({ n }) => { const lleva = (n.cota - ultimo) * 1000 / esc >= 4; E.push({ t: 'nivel', p: { x: xn, y: n.cota }, valor: n.cota, capa: 'cotas', lado: 'izq', ...(lleva ? { nombre: nombreCorto(n.nombre, 14) } : {}) }); if (lleva) ultimo = n.cota; });
  // a la derecha, la cadena de cotas de piso a piso (si cada tramo tiene lugar para su número) y la altura total
  const xc = w1 + 10 * mm;
  const entra = cotas.every((z, k) => k === 0 || (z - cotas[k - 1]) * 1000 / esc >= 7);
  if (entra) for (let k = 0; k + 1 < cotas.length; k++) E.push({ t: 'cota', a: { x: xc, y: cotas[k] }, b: { x: xc, y: cotas[k + 1] }, d: 0, capa: 'cotas' });
  if (cotas.length > 2) E.push({ t: 'cota', a: { x: xc, y: cotas[0] }, b: { x: xc, y: cotas[cotas.length - 1] }, d: entra ? -8 * mm : 0, capa: 'cotas' });
  return { titulo, sub: eje === 'x' ? `Plano y = ${fm(c)} m, mirando hacia +y` : `Plano x = ${fm(c)} m, mirando hacia −x`, entidades: E, escala: esc, norte: null, clase: 'corte' };
}

// ------------------------------------------------------------------ vistas (fachadas)
export type Lado = 'sur' | 'norte' | 'este' | 'oeste';
export const NOMBRE_LADO: Record<Lado, string> = { sur: 'Vista sur (frente, hacia +y)', norte: 'Vista norte (contrafrente)', este: 'Vista este (lateral derecho)', oeste: 'Vista oeste (lateral izquierdo)' };
/** la fachada vista desde un lado (sur: el observador en −y, mirando hacia +y, con x a la derecha) */
export function vistaArq(p: Proyecto, lado: Lado, o: OpcionesPlano = {}): Dibujo {
  const esc = o.escala ?? 100, mm = esc / 1000;
  // w: lo que va a la derecha; hacia: dirección hacia el observador (en planta)
  const cfg = { sur: { w: (q: P) => q.x, hx: 0, hy: -1 }, norte: { w: (q: P) => -q.x, hx: 0, hy: 1 }, este: { w: (q: P) => q.y, hx: 1, hy: 0 }, oeste: { w: (q: P) => -q.y, hx: -1, hy: 0 } }[lado];
  const E: Ents = [], ord = nivelesOrden(p), top = zTope(p);
  const mira = (a: P, b: P, centro: P) => {
    // un tramo del borde mira al observador si su normal hacia afuera tiene componente hacia él
    const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1; let nx = dy / L, ny = -dx / L;
    const mx = (a.x + b.x) / 2 - centro.x, my = (a.y + b.y) / 2 - centro.y; if (nx * mx + ny * my < 0) { nx = -nx; ny = -ny; }
    return nx * cfg.hx + ny * cfg.hy > 0.05;
  };
  let w0 = Infinity, w1 = -Infinity;
  // los cantos de las losas, de lo más lejos a lo más cerca (los de adelante tapan)
  ord.forEach(({ n, i }) => {
    if (n.sinLosa || n.cota < -1e-6) return;                       // los subsuelos no se ven en una fachada
    const pol = puntosSilueta(plantaDeNivel(p, i).silueta, 3), ws = pol.map(cfg.w), a = Math.min(...ws), b = Math.max(...ws), e = espesorLosaEn(p, n.cota);
    w0 = Math.min(w0, a); w1 = Math.max(w1, b);
    E.push({ t: 'area', pts: rect(a, n.cota - e, b, n.cota), relleno: 'claro', capa: 'contorno' });
  });
  // la carpintería: el borde de cada banda y la panelería que mira al observador
  const bandas = bandasFachada(p);
  const pn = p.paneleria && p.paneleria.modulo > 0 ? p.paneleria : { modulo: 1.5 };
  const r = calcularPaneleria(bandas, pn);
  const centro = (() => { const q = puntosSilueta(plantaDeNivel(p, 0).silueta, 6); return q.reduce((s, v) => ({ x: s.x + v.x / q.length, y: s.y + v.y / q.length }), { x: 0, y: 0 }); })();
  const frente = (a: { x: number; y: number }) => (a.x - centro.x) * cfg.hx + (a.y - centro.y) * cfg.hy > -0.05;
  r.montantes.forEach(([a, b]) => { if (frente(a) && frente(b)) E.push({ t: 'linea', a: { x: cfg.w(a), y: a.z }, b: { x: cfg.w(b), y: b.z }, capa: 'carpinteria' }); });
  r.travesanos.forEach(([a, b]) => { if (frente(a) && frente(b)) E.push({ t: 'linea', a: { x: cfg.w(a), y: a.z }, b: { x: cfg.w(b), y: b.z }, capa: 'lejos' }); });
  r.paneles.filter(pa => pa.opaco && pa.p.every(frente)).forEach(pa => E.push({ t: 'area', pts: pa.p.map(q => ({ x: cfg.w(q), y: q.z })), relleno: 'claro', capa: 'lejos', borde: false }));
  bandas.forEach(bd => {
    const ws = [...bd.a, ...bd.b].map(cfg.w), a = Math.min(...ws), b = Math.max(...ws);
    E.push({ t: 'linea', a: { x: a, y: bd.z0 }, b: { x: a, y: bd.z1 }, capa: 'contorno' }, { t: 'linea', a: { x: b, y: bd.z0 }, b: { x: b, y: bd.z1 }, capa: 'contorno' });
  });
  // barandas que miran al observador
  ord.forEach(({ n, i }) => {
    const v = plantaDeNivel(p, i).silueta, H = n.barandas?.alto ?? 1;
    tramosBaranda(v, n.barandas).forEach(t => { for (let k = 0; k + 1 < t.puntos.length; k++) { const a = t.puntos[k], b = t.puntos[k + 1]; if (mira(a, b, centro)) E.push({ t: 'linea', a: { x: cfg.w(a), y: n.cota + H }, b: { x: cfg.w(b), y: n.cota + H }, capa: 'vista' }); } });
  });
  // techo de remate: las aristas vivas proyectadas
  if (p.techo && p.techo.tipo !== 'plano') {
    const iTop = p.niveles.findIndex(n => n.cota === top), g = geometriaTecho(puntosSilueta(carpinteriaDeNivel(p, iTop)?.v ?? plantaDeNivel(p, iTop).silueta, 2), p.techo);
    aristasVivas(g.caras).forEach(([a, b]) => E.push({ t: 'linea', a: { x: cfg.w(a), y: top + a.z }, b: { x: cfg.w(b), y: top + b.z }, capa: 'contorno' }));
    g.cierres.forEach(q => { const ws = q.map(cfg.w); E.push({ t: 'poli', pts: q.map((v, k) => ({ x: ws[k], y: top + v.z })), cerrada: true, capa: 'lejos' }); });
  }
  if (!isFinite(w0)) { w0 = -10; w1 = 10; }
  const ext = 30 * mm;
  E.push({ t: 'linea', a: { x: w0 - ext, y: 0 }, b: { x: w1 + ext, y: 0 }, capa: 'terreno' });
  let ultimo = -Infinity;
  ord.filter(({ n }) => n.cota >= -1e-6).forEach(({ n }) => { const lleva = (n.cota - ultimo) * 1000 / esc >= 4; E.push({ t: 'nivel', p: { x: w0 - 6 * mm, y: n.cota }, valor: n.cota, capa: 'cotas', lado: 'izq', ...(lleva ? { nombre: nombreCorto(n.nombre, 14) } : {}) }); if (lleva) ultimo = n.cota; });
  E.push({ t: 'cota', a: { x: w0, y: -0.5 }, b: { x: w1, y: -0.5 }, d: -6 * mm, capa: 'cotas' });
  return { titulo: NOMBRE_LADO[lado].split(' (')[0], sub: NOMBRE_LADO[lado], entidades: E, escala: esc, norte: null, clase: 'vista' };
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

// ------------------------------------------------------------------ quinta fachada y cimientos
/** la planta de techos: lo que se ve desde arriba (la azotea, el techo con sus aristas, las terrazas de abajo) */
export function quintaFachada(p: Proyecto, o: OpcionesPlano = {}): Dibujo {
  const esc = o.escala ?? 100, mm = esc / 1000, E: Ents = [], ord = nivelesOrden(p).filter(x => x.n.cota >= 0), top = zTope(p);
  ord.forEach(({ n, i }) => { if (!n.sinLosa) E.push({ t: 'poli', pts: puntosSilueta(plantaDeNivel(p, i).silueta, 3), cerrada: true, capa: n.cota === top ? 'contorno' : 'lejos' }); });
  const iTop = p.niveles.findIndex(n => n.cota === top);
  if (p.techo && p.techo.tipo !== 'plano') {
    const g = geometriaTecho(puntosSilueta(carpinteriaDeNivel(p, iTop)?.v ?? plantaDeNivel(p, iTop).silueta, 2), p.techo);
    aristasVivas(g.caras).forEach(([a, b]) => E.push({ t: 'linea', a, b, capa: 'contorno' }));
  }
  tramosBaranda(plantaDeNivel(p, iTop).silueta, p.niveles[iTop].barandas).forEach(t => E.push({ t: 'poli', pts: t.puntos, cerrada: t.cerrado, capa: 'vista' }));
  (p.huecosLosa ?? []).filter(h => huecoEn(h, top) && h.v.length >= 3).forEach(h => E.push({ t: 'poli', pts: h.v.map(q => ({ x: q.x, y: q.y })), cerrada: true, capa: 'vista' }));
  const c0 = cajaDibujo({ titulo: '', entidades: E });
  E.push({ t: 'cota', a: { x: c0.x0, y: c0.y0 }, b: { x: c0.x1, y: c0.y0 }, d: -8 * mm, capa: 'cotas' }, { t: 'cota', a: { x: c0.x0, y: c0.y1 }, b: { x: c0.x0, y: c0.y0 }, d: -8 * mm, capa: 'cotas' });
  E.push({ t: 'nivel', p: { x: c0.x1 + 6 * mm, y: c0.y0 + 4 * mm }, valor: top, capa: 'cotas' });
  return { titulo: 'Quinta fachada', sub: 'Planta de techos: la torre vista desde arriba', entidades: E, escala: esc, norte: 90, clase: 'techos' };
}

/** planta de cimientos: la platea (b1 × a1 del proyecto) con los muros y las columnas que arrancan en ella */
export function plantaCimientos(p: Proyecto, o: OpcionesPlano = {}): Dibujo {
  const esc = o.escala ?? 100, mm = esc / 1000, E: Ents = [], fondo = zFondo(p), fu = p.fundacion;
  const pl = rect(-fu.a1 / 2, -fu.b1 / 2, fu.a1 / 2, fu.b1 / 2);
  E.push({ t: 'area', pts: pl, relleno: null, capa: 'contorno' });
  p.muros.filter(m => presente(m, fondo + 0.5, p)).forEach(m => plantaMuro(muroEn(m, fondo + 0.5), 0.5).forEach(s => E.push({ t: 'area', pts: s.pts, huecos: s.huecos, relleno: 'macizo', capa: 'corte' })));
  const c0 = cajaDibujo({ titulo: '', entidades: E });
  E.push(...ejes(p.guias ?? [], c0, 4 * mm));
  E.push({ t: 'cota', a: { x: pl[0].x, y: pl[0].y }, b: { x: pl[1].x, y: pl[1].y }, d: -12 * mm, capa: 'cotas' }, { t: 'cota', a: { x: pl[3].x, y: pl[3].y }, b: { x: pl[0].x, y: pl[0].y }, d: -12 * mm, capa: 'cotas' });
  E.push({ t: 'texto', p: { x: 0, y: -fu.b1 / 2 + 2 * mm * 10 }, s: `PLATEA DE FUNDACIÓN ${fm(fu.a1)} × ${fm(fu.b1)} m`, alto: 3, capa: 'textos', ancla: 'medio', negrita: true });
  E.push({ t: 'texto', p: { x: 0, y: -fu.b1 / 2 + 2 * mm * 10 - 5 * mm }, s: `σ adm del suelo ${String(fu.sigmaAdm ?? 2.5).replace('.', ',')} kg/cm² · espesor y armadura según el cálculo`, alto: 2.2, capa: 'textos', ancla: 'medio' });
  E.push({ t: 'nivel', p: { x: c0.x1 + 6 * mm, y: c0.y0 + 4 * mm }, valor: fondo, capa: 'cotas' });
  void cerrado;
  return { titulo: 'Planta de cimientos', sub: 'La platea con el arranque de muros y columnas', entidades: E, escala: esc, norte: 90, clase: 'cimientos' };
}

// ------------------------------------------------------------------ el juego de planos
export interface PedidoPlanos {
  plantas: boolean; cortes: boolean; vistas: boolean; quinta: boolean; cimientos: boolean;
  /** corte de fachada con detalle constructivo (escala de detalle) */
  fachada?: boolean;
  /** escala fija (1:n) para todos; vacío: la que entra, la misma para todos los dibujos de un tipo */
  escala?: number | null;
}
/** los dibujos pedidos como funciones de la escala (se arman a la escala final, así textos y cotas quedan bien) */
export function dibujosPedidos(p: Proyecto, q: PedidoPlanos): { clase: string; hacer: (esc: number) => Dibujo }[] {
  const out: { clase: string; hacer: (esc: number) => Dibujo }[] = [];
  if (q.plantas) gruposDePlantas(p).forEach(g => out.push({ clase: 'planta', hacer: esc => plantaArq(p, g.i, g.nombre, { escala: esc }) }));
  if (q.cimientos) out.push({ clase: 'planta', hacer: esc => plantaCimientos(p, { escala: esc }) });
  if (q.cortes) { out.push({ clase: 'corte', hacer: esc => corteArq(p, 'x', 0, 'Corte A-A', { escala: esc }) }); out.push({ clase: 'corte', hacer: esc => corteArq(p, 'y', 0, 'Corte B-B', { escala: esc }) }); }
  if (q.vistas) (['sur', 'norte', 'este', 'oeste'] as Lado[]).forEach(l => out.push({ clase: 'corte', hacer: esc => vistaArq(p, l, { escala: esc }) }));
  if (q.quinta) out.push({ clase: 'planta', hacer: esc => quintaFachada(p, { escala: esc }) });
  if (q.fachada) out.push({ clase: 'detalle', hacer: esc => corteFachada(p, { escala: esc }) });
  return out;
}
/**
 * El juego de dibujos a su escala: cada clase (las plantas, los cortes y vistas) con una sola escala, la que hace
 * entrar al más grande de la clase en la hoja (o la escala pedida). «escalaDe» dice qué escala entra para un dibujo.
 */
export function juegoAEscala(p: Proyecto, q: PedidoPlanos, escalaDe: (d: Dibujo) => number): { dibujo: Dibujo; escala: number }[] {
  const ds = dibujosPedidos(p, q);
  const porClase = new Map<string, number>();
  // el detalle va siempre a la escala de detalle que entra (1:20, 1:25 o 1:50), aunque se pida una escala fija
  // (textos, burbujas y cotas miden mm del papel: a otra escala el dibujo cambia; se repite hasta que la escala no cambia)
  ds.forEach(x => {
    if (q.escala && x.clase !== 'detalle') return;
    let e = escalaDe(x.hacer(x.clase === 'detalle' ? 20 : 100));
    for (let k = 0; k < 4; k++) { const e2 = escalaDe(x.hacer(e)); if (e2 <= e) break; e = e2; }
    porClase.set(x.clase, Math.max(porClase.get(x.clase) ?? 0, e));
  });
  return ds.map(x => { const e = (x.clase === 'detalle' ? null : q.escala) ?? porClase.get(x.clase) ?? 100; return { dibujo: x.hacer(e), escala: e }; });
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
