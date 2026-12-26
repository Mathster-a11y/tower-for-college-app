/**
 * Referencias del corte en la Vista 3D (como en un plano de obra): nombres, cotas, materiales y detalles dibujados sobre
 * el plano del corte en planta o en alzado. Son parte del dibujo 3D (texto y líneas en la escena), así que salen en
 * «⤓ Guardar imagen» tal como se ven: se prenden y apagan una por una para elegir qué va en la imagen.
 *
 * Coordenadas de three: x = x de la planta, y = altura, z = −y de la planta.
 */
import * as THREE from 'three';
import { muroEn, presenteEn, type Proyecto, cambiosDeEspesor } from '../engine/modelo';
import { huellaMuro } from '../engine/seccionPieza';
import { plantaDeNivel } from '../engine/silueta';
import { discretizarCurva } from '../engine/curvas';
import type { GuiaRecta } from '../engine/guias';
import { letraLienzo } from './tipografia';
import { espesorLosaEn, nombreLosa, tramoLosaEn } from '../engine/losasTipo';
import { contornoViga, cotasViga, nombresEntrepiso, vigasEn } from '../engine/entrepiso';

export type ClaveRef = 'titulo' | 'muros' | 'piezas' | 'niveles' | 'alturas' | 'cotasNivel' | 'alturaTotal' | 'medidas' | 'largos' | 'material' | 'espesores' | 'ejes' | 'orientacion';
export type Referencias = Partial<Record<ClaveRef, boolean>>;
export const REFERENCIAS_INICIALES: Referencias = { titulo: true, muros: true, alturas: true, cotasNivel: true };

type Donde = 'ambos' | 'planta' | 'alzado';
/** los botones, por grupo: clave, texto, ayuda y en qué corte valen */
export const GRUPOS_REF: { grupo: string; items: [ClaveRef, string, string, Donde][] }[] = [
  { grupo: 'Nombres', items: [
    ['titulo', 'Título', 'El nombre del corte: el nivel y la altura del plano en planta, el eje y la posición en alzado', 'ambos'],
    ['muros', 'Muros', 'El nombre de cada muro y columna cortados', 'ambos'],
    ['piezas', 'Piezas', 'El nombre de cada pieza (T1, C3…) cortada', 'ambos'],
    ['niveles', 'Niveles', 'El nombre de cada nivel, al costado del corte', 'alzado'],
  ] },
  { grupo: 'Cotas', items: [
    ['alturas', 'Alturas de piso', 'Una cota por piso, con su altura', 'alzado'],
    ['cotasNivel', 'Cotas de nivel', 'El nivel de cada piso (±0,00 en PB), de la fundación a la azotea', 'alzado'],
    ['alturaTotal', 'Altura total', 'De PB a la azotea y de la fundación a PB', 'alzado'],
    ['medidas', 'Medidas de la planta', 'Largo y ancho de la losa del nivel cortado', 'planta'],
    ['largos', 'Largo de los muros', 'El largo de cada muro cortado', 'planta'],
  ] },
  { grupo: 'Materiales', items: [
    ['material', 'Hormigón', 'La leyenda del relleno: hormigón armado de los muros y las losas cortados', 'ambos'],
    ['espesores', 'Espesores', 'El espesor de cada muro cortado (en planta) y el de las losas (en alzado)', 'ambos'],
  ] },
  { grupo: 'Detalles', items: [
    ['ejes', 'Ejes', 'Los ejes con nombre de la grilla (Diseño → guías), con su globo', 'ambos'],
    ['orientacion', 'Orientación', 'Hacia dónde sopla el viento A y el B (en planta) o desde dónde se mira (en alzado)', 'ambos'],
  ] },
];
export const valeEn = (d: Donde, tipo: 'planta' | 'alzado') => d === 'ambos' || d === tipo;

const fmt = (x: number, d = 2) => x.toFixed(d).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const nivelTxt = (z: number) => (Math.abs(z) < 0.005 ? '±0,00' : `${z > 0 ? '+' : '−'}${fmt(Math.abs(z))}`);

export interface ContextoRef {
  grupo: THREE.Group;
  p: Proyecto;
  corte: { tipo: 'planta' | 'alzado'; z: number; eje: 'x' | 'y'; pos: number; lado: 1 | -1 };
  corr: (z: number) => { x: number; y: number };
  colores: { tinta: string; suave: string; fondo: string; poche: string; acento: string };
  medidas: { B: number; L: number; top: number; fondoCota: number };
}

// ------------------------------------------------------------------------------------------------ texto y líneas
/** un texto como un rectángulo plano con su textura (alto en m); con un halo del color del fondo para que se lea */
function texto(t: string, alto: number, color: string, fondo: string, negrita = false): THREE.Mesh {
  const px = 96, cv = document.createElement('canvas'), cx = cv.getContext('2d')!;
  const fuente = letraLienzo(px, negrita ? 600 : 400);
  cx.font = fuente;
  const w = Math.ceil(cx.measureText(t).width) + 24, hh = Math.ceil(px * 1.3);
  cv.width = w; cv.height = hh;
  cx.font = fuente; cx.textBaseline = 'middle'; cx.textAlign = 'center'; cx.lineJoin = 'round';
  cx.strokeStyle = fondo; cx.lineWidth = 12; cx.strokeText(t, w / 2, hh / 2);
  cx.fillStyle = color; cx.fillText(t, w / 2, hh / 2);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const ms = new THREE.Mesh(new THREE.PlaneGeometry((alto * w) / hh, alto), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide }));
  ms.renderOrder = 20;
  ms.userData.ref = true; ms.userData.ancho = (alto * w) / hh;
  return ms;
}
const lineas = (pts: THREE.Vector3[], color: string, opacidad = 1) => {
  const l = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: new THREE.Color(color), depthTest: false, transparent: opacidad < 1, opacity: opacidad }));
  l.renderOrder = 19; l.userData.ref = true;
  return l;
};

/**
 * El plano del dibujo: «u» y «v» son las coordenadas del corte (en planta, x e y; en alzado, la posición a lo largo del
 * plano y la altura), «a3» las lleva a three; «f» mira hacia quien mira el corte y «arriba» es el arriba del texto.
 */
interface Plano { a3: (u: number, v: number) => THREE.Vector3; f: THREE.Vector3; arriba: THREE.Vector3; derecha: THREE.Vector3 }
function plano(c: ContextoRef): Plano {
  const k = c.corte;
  if (k.tipo === 'planta') {
    const d = c.corr(k.z), y = k.z + 0.05;
    return { a3: (u, v) => new THREE.Vector3(u + d.x, y, -(v + d.y)), f: new THREE.Vector3(0, 1, 0), arriba: new THREE.Vector3(0, 0, -1), derecha: new THREE.Vector3(1, 0, 0) };
  }
  // alzado: se ve la mitad del lado positivo del plano de corte; el que mira está del otro lado
  const l = k.lado, f = k.eje === 'x' ? new THREE.Vector3(l, 0, 0) : new THREE.Vector3(0, 0, -l);
  const sDir = k.eje === 'x' ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(1, 0, 0);
  const a3 = (s: number, z: number) => (k.eje === 'x' ? new THREE.Vector3(k.pos, z, -s) : new THREE.Vector3(s, z, -k.pos)).addScaledVector(f, 0.08);
  // a la derecha de quien mira: arriba × hacia el que mira
  const der = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), f).normalize();
  return { a3, f, arriba: new THREE.Vector3(0, 1, 0), derecha: der.dot(sDir) >= 0 ? sDir : sDir.clone().negate() };
}
/** pone un texto en el plano, centrado en (u, v), girado «giro» rad dentro del plano */
function poner(pl: Plano, ms: THREE.Mesh, u: number, v: number, giro = 0) {
  const o = pl.a3(u, v);
  ms.position.copy(o); ms.up.copy(pl.arriba); ms.lookAt(o.clone().add(pl.f)); ms.rotateZ(giro);
  return ms;
}

// ------------------------------------------------------------------------------------------------ geometría
const anillo = (m: Proyecto['muros'][number], z?: number) => (huellaMuro(z === undefined ? m : muroEn(m, z))[0] ?? []).map(([x, y]) => ({ x, y }));
function centroide(q: { x: number; y: number }[]) { const n = q.length || 1; return { x: q.reduce((s, a) => s + a.x, 0) / n, y: q.reduce((s, a) => s + a.y, 0) / n }; }
/** el lado más largo del contorno: su largo y su ángulo (rad, entre −90° y 90°, para que el texto se lea) */
function ladoLargo(q: { x: number; y: number }[]) {
  let L = 0, ang = 0;
  q.forEach((a, i) => { const b = q[(i + 1) % q.length], l = Math.hypot(b.x - a.x, b.y - a.y); if (l > L) { L = l; ang = Math.atan2(b.y - a.y, b.x - a.x); } });
  if (ang > Math.PI / 2 + 1e-6) ang -= Math.PI; if (ang < -Math.PI / 2 + 1e-6) ang += Math.PI;
  return { L, ang };
}
/** el ancho perpendicular al lado más largo (el espesor de un muro recto) */
function anchoPerp(q: { x: number; y: number }[], ang: number) {
  const nx = -Math.sin(ang), ny = Math.cos(ang), ds = q.map(a => a.x * nx + a.y * ny);
  return Math.max(...ds) - Math.min(...ds);
}
/** intervalos donde la recta (x = c o y = c de la planta) corta un polígono */
function cortes(pol: { x: number; y: number }[], eje: 'x' | 'y', c: number): [number, number][] {
  const xs: number[] = [];
  for (let i = 0; i < pol.length; i++) {
    const a = pol[i], b = pol[(i + 1) % pol.length];
    const [ua, ub, va, vb] = eje === 'x' ? [a.x, b.x, a.y, b.y] : [a.y, b.y, a.x, b.x];
    if ((ua > c) !== (ub > c)) xs.push(va + ((c - ua) * (vb - va)) / (ub - ua));
  }
  xs.sort((a, b) => a - b);
  const out: [number, number][] = [];
  for (let i = 0; i + 1 < xs.length; i += 2) out.push([xs[i], xs[i + 1]]);
  return out;
}
/** filas de rótulos sin pisarse: cada uno va en la primera fila donde entra (u0..u1 libres) */
function enFilas<T extends { u: number; ancho: number }>(xs: T[], sep: number): (T & { fila: number })[] {
  const filas: [number, number][][] = [];
  return [...xs].sort((a, b) => a.u - b.u).map(x => {
    const a = x.u - x.ancho / 2 - sep / 2, b = x.u + x.ancho / 2 + sep / 2;
    let k = filas.findIndex(f => f.every(([c, d]) => b <= c || a >= d));
    if (k < 0) { filas.push([]); k = filas.length - 1; }
    filas[k].push([a, b]);
    return { ...x, fila: k };
  });
}

/** los pisos de abajo arriba, cada uno con su altura (una cota por piso, pedido del usuario del 12/12) */
export function alturasDePiso(cotas: number[]): { z0: number; z1: number; hp: number }[] {
  const zs = [...new Set(cotas.map(z => +z.toFixed(4)))].sort((a, b) => a - b);
  return zs.slice(1).map((z1, i) => ({ z0: zs[i], z1, hp: +(z1 - zs[i]).toFixed(3) }));
}

// ------------------------------------------------------------------------------------------------ las referencias
/** dibuja las referencias prendidas sobre el plano del corte; devuelve la caja que ocupan (para encuadrarlas) */
export function agregarReferencias(c: ContextoRef, refs: Referencias): THREE.Box3 {
  const g = new THREE.Group(); g.userData.ref = true;
  const on = (k: ClaveRef) => !!refs[k] && GRUPOS_REF.some(x => x.items.some(([kk, , , d]) => kk === k && valeEn(d, c.corte.tipo)));
  if (c.corte.tipo === 'planta') referenciasPlanta(c, g, on); else referenciasAlzado(c, g, on);
  c.grupo.add(g);
  return new THREE.Box3().setFromObject(g);
}

function referenciasPlanta(c: ContextoRef, g: THREE.Group, on: (k: ClaveRef) => boolean) {
  const { p, colores: col } = c, z = c.corte.z, pl = plano(c);
  const zTop = p.niveles[0]?.cota ?? 0, zFund = p.niveles[p.niveles.length - 1]?.cota ?? 0;
  // el nivel cortado: el de cota más alta que queda abajo del plano
  let iN = -1; p.niveles.forEach((n, i) => { if (n.cota <= z + 1e-6 && (iN < 0 || n.cota > p.niveles[iN].cota)) iN = i; });
  if (iN < 0) iN = p.niveles.length - 1;
  const nv = p.niveles[iN];
  const losa = discretizarCurva(plantaDeNivel(p, iN).silueta).map(q => ({ x: q.x + (nv.dx ?? 0), y: q.y + (nv.dy ?? 0) }));
  const xs = losa.map(q => q.x), ys = losa.map(q => q.y);
  const caja = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  const S = Math.max(caja.x1 - caja.x0, caja.y1 - caja.y0, 8), h = Math.min(1.2, Math.max(0.22, S / 55)), m = h * 2.2;
  const ms = p.muros.filter(mm => presenteEn(mm, z, zFund, zTop)).map(mm => { const q = anillo(mm, z); const lr = ladoLargo(q); return { m: mm, q, c: centroide(q), ...lr, e: anchoPerp(q, lr.ang) }; }).filter(x => x.q.length >= 3);

  // muros: el nombre a lo largo del muro, en su centro (las columnas, al lado)
  // muros: el nombre al costado del muro (encima del relleno negro no se leía), con el espesor si está prendido;
  // las columnas y los muros cortos, a la derecha (el espesor, abajo)
  if (on('muros') || on('espesores')) ms.forEach(x => {
    const larga = x.L > h * 3, nx = -Math.sin(x.ang), ny = Math.cos(x.ang);
    if (larga) {
      const txt = [on('muros') ? x.m.id : '', on('espesores') ? `e ${fmt(x.e)}` : ''].filter(Boolean).join(' · ');
      const d = x.e / 2 + h * 0.7;
      g.add(poner(pl, texto(txt, h * 0.75, col.tinta, col.fondo), x.c.x + nx * d, x.c.y + ny * d, x.ang));
      return;
    }
    if (on('muros')) { const t = texto(x.m.id, h * 0.8, col.tinta, col.fondo); g.add(poner(pl, t, x.c.x + x.e / 2 + (t.userData.ancho as number) / 2 + h * 0.25, x.c.y)); }
    if (on('espesores')) g.add(poner(pl, texto(`e ${fmt(x.e)}`, h * 0.62, col.suave, col.fondo), x.c.x, x.c.y - x.e / 2 - h * 0.75));
  });
  if (on('piezas')) {
    const porPieza = new Map<string, { x: number; y: number }[]>();
    const solos = new Map<string, string[]>();
    ms.forEach(x => { const n = x.m.piezaA || x.m.piezaB; if (!n) return; porPieza.set(n, [...(porPieza.get(n) ?? []), ...x.q]); solos.set(n, [...(solos.get(n) ?? []), x.m.id]); });
    porPieza.forEach((q, n) => {
      // una columna sola (la pieza C3 es el muro C3) ya tiene su nombre: no se repite
      if (on('muros') && solos.get(n)?.length === 1 && solos.get(n)![0] === n) return; const xx = q.map(a => a.x), yy = q.map(a => a.y); g.add(poner(pl, texto(n, h * 1.25, col.acento, col.fondo, true), (Math.min(...xx) + Math.max(...xx)) / 2, (Math.min(...yy) + Math.max(...yy)) / 2 + h * 1.3)); });
  }
  if (on('largos')) ms.filter(x => x.L > h * 3).forEach(x => {
    const nx = -Math.sin(x.ang), ny = Math.cos(x.ang), d = x.e / 2 + h * 0.75;
    g.add(poner(pl, texto(fmt(x.L), h * 0.7, col.suave, col.fondo), x.c.x - nx * d, x.c.y - ny * d, x.ang));
  });
  // medidas de la losa: abajo el largo en x y a la izquierda el ancho en y, con sus líneas de cota
  if (on('medidas')) {
    const yC = caja.y0 - m, xC = caja.x0 - m, t = h * 0.45;
    g.add(lineas([pl.a3(caja.x0, yC), pl.a3(caja.x1, yC), pl.a3(caja.x0 - t, yC - t), pl.a3(caja.x0 + t, yC + t), pl.a3(caja.x1 - t, yC - t), pl.a3(caja.x1 + t, yC + t),
      pl.a3(caja.x0, caja.y0 - h * 0.3), pl.a3(caja.x0, yC - t), pl.a3(caja.x1, caja.y0 - h * 0.3), pl.a3(caja.x1, yC - t),
      pl.a3(xC, caja.y0), pl.a3(xC, caja.y1), pl.a3(xC - t, caja.y0 - t), pl.a3(xC + t, caja.y0 + t), pl.a3(xC - t, caja.y1 - t), pl.a3(xC + t, caja.y1 + t),
      pl.a3(caja.x0 - h * 0.3, caja.y0), pl.a3(xC - t, caja.y0), pl.a3(caja.x0 - h * 0.3, caja.y1), pl.a3(xC - t, caja.y1)], col.tinta, 0.8));
    g.add(poner(pl, texto(fmt(caja.x1 - caja.x0), h * 0.85, col.tinta, col.fondo), (caja.x0 + caja.x1) / 2, yC + h * 0.6));
    g.add(poner(pl, texto(fmt(caja.y1 - caja.y0), h * 0.85, col.tinta, col.fondo), xC - h * 0.6, (caja.y0 + caja.y1) / 2, Math.PI / 2));
  }
  // ejes: la recta recortada a un rectángulo alrededor de la losa, con un globo en cada punta
  const conEjes = on('ejes') && (p.guias ?? []).some(x => x.t === 'recta' && !!x.eje), mE = m * 2.2;
  if (conEjes) {
    const R = { x0: caja.x0 - mE, x1: caja.x1 + mE, y0: caja.y0 - mE, y1: caja.y1 + mE };
    (p.guias ?? []).filter((x): x is GuiaRecta => x.t === 'recta' && !!x.eje).forEach(e => {
      const a = (e.ang * Math.PI) / 180, ux = Math.cos(a), uy = Math.sin(a);
      // recorte de la recta e.p + t·u al rectángulo (Liang-Barsky)
      let t0 = -Infinity, t1 = Infinity;
      for (const [d, lo, hi, p0] of [[ux, R.x0, R.x1, e.p.x], [uy, R.y0, R.y1, e.p.y]] as [number, number, number, number][]) {
        if (Math.abs(d) < 1e-9) { if (p0 < lo || p0 > hi) return; continue; }
        const ta = (lo - p0) / d, tb = (hi - p0) / d; t0 = Math.max(t0, Math.min(ta, tb)); t1 = Math.min(t1, Math.max(ta, tb));
      }
      t0 = Math.max(t0, e.desde ?? -Infinity); t1 = Math.min(t1, e.hasta ?? Infinity);
      if (!(t1 > t0)) return;
      const r = h * 0.9, A = { x: e.p.x + ux * (t0 + r), y: e.p.y + uy * (t0 + r) }, Bp = { x: e.p.x + ux * (t1 - r), y: e.p.y + uy * (t1 - r) };
      const tramos: THREE.Vector3[] = [], L = t1 - t0 - 4 * r, paso = h * 1.6;
      for (let s = 0; s < L; s += paso) { const s1 = Math.min(L, s + paso * 0.6), q0 = { x: A.x + ux * r, y: A.y + uy * r }; tramos.push(pl.a3(q0.x + ux * s, q0.y + uy * s), pl.a3(q0.x + ux * s1, q0.y + uy * s1)); }
      g.add(lineas(tramos, col.suave, 0.7));
      for (const q of e.hasta === undefined ? [A, Bp] : [Bp]) globo(g, pl, q.x, q.y, e.eje!, h, col);
    });
  }
  // debajo del dibujo: la leyenda a la izquierda, la orientación a la derecha y el título abajo de todo
  const yInf = caja.y0 - (conEjes ? mE + m * 1.3 : m * (on('medidas') ? 2.6 : 1.6));
  if (on('material')) leyenda(g, pl, caja.x0, yInf, h, col, false);
  if (on('orientacion')) {
    const xA = caja.x1 - h * 12, xB = caja.x1 - h * 7;
    flecha(g, pl, xA, yInf - h * 1.4, xA, yInf + h * 1.4, h, col.acento); g.add(poner(pl, texto('viento A', h * 0.75, col.acento, col.fondo), xA + h * 2.6, yInf));
    flecha(g, pl, xB, yInf, xB + h * 3, yInf, h, col.acento); g.add(poner(pl, texto('viento B', h * 0.75, col.acento, col.fondo), xB + h * 5.6, yInf));
  }
  if (on('titulo')) g.add(poner(pl, texto(`Planta ${nv.nombre} · NPT ${nivelTxt(nv.cota)} · corte a ${nivelTxt(z)}`, h * 1.15, col.tinta, col.fondo, true), (caja.x0 + caja.x1) / 2, yInf - h * (on('material') || on('orientacion') ? 3.4 : 1.2)));
}

function referenciasAlzado(c: ContextoRef, g: THREE.Group, on: (k: ClaveRef) => boolean) {
  const { p, colores: col } = c, k = c.corte, pl = plano(c);
  const zTop = p.niveles[0]?.cota ?? 0, zFund = p.niveles[p.niveles.length - 1]?.cota ?? 0;
  // lo cortado: muros (con su alto) y losas
  const ms = p.muros.flatMap(m => {
    const z0 = m.zDesde ?? zFund, z1 = Math.min(m.zHasta ?? zTop, zTop);
    if (!(z1 > z0)) return [];
    // si gira con la losa, el nombre va una sola vez: en el tramo más alto donde el plano lo corta
    const zs = m.gira?.tramos.length ? [z0, ...cambiosDeEspesor(m, z0, z1), z1] : [z0, z1];
    for (let i = zs.length - 2; i >= 0; i--) { const xs = cortes(anillo(m, zs.length > 2 ? (zs[i] + zs[i + 1]) / 2 : undefined), k.eje, k.pos); if (xs.length) return xs.map(([s0, s1]) => ({ m, s0, s1, z0: zs[i], z1: zs[i + 1] })); }
    return [];
  });
  const losas = p.niveles.flatMap((n, i) => n.sinLosa ? [] : cortes(discretizarCurva(plantaDeNivel(p, i).silueta).map(q => ({ x: q.x + (n.dx ?? 0), y: q.y + (n.dy ?? 0) })), k.eje, k.pos).map(([s0, s1]) => ({ n, s0, s1 })));
  const ss = [...ms.flatMap(x => [x.s0, x.s1]), ...losas.flatMap(x => [x.s0, x.s1])];
  if (!ss.length) return;
  const H = zTop - zFund, h = Math.min(2.2, Math.max(0.3, H / 75));
  // «izquierda» y «derecha» de quien mira el corte, en la coordenada s del plano
  const sgn = pl.derecha.dot(k.eje === 'x' ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(1, 0, 0)) >= 0 ? 1 : -1;
  const sIzq = sgn > 0 ? Math.min(...ss) : Math.max(...ss), sDer = sgn > 0 ? Math.max(...ss) : Math.min(...ss);
  const izq = (d: number) => sIzq - sgn * d, der = (d: number) => sDer + sgn * d;
  const cotas = [...new Set(p.niveles.map(n => +n.cota.toFixed(4)))].sort((a, b) => a - b);
  // una cota por piso; el texto, del tamaño que entra en el piso más bajo (no se pisan)
  const pisos = alturasDePiso(cotas), hMin = Math.min(...pisos.map(t => t.hp), Infinity), hc = Math.min(h * 0.7, hMin * 0.3);
  const rot = sgn > 0 ? Math.PI / 2 : -Math.PI / 2, tq = h * 0.4;
  const tope = (s: number, z: number) => [pl.a3(s - tq, z - tq), pl.a3(s + tq, z + tq)];
  // alturas de piso: una cadena a la izquierda
  if (on('alturas')) {
    const s = izq(h * 3), pts: THREE.Vector3[] = [pl.a3(s, cotas[0]), pl.a3(s, cotas[cotas.length - 1])];
    pisos.forEach(t => { pts.push(...tope(s, t.z0), ...tope(s, t.z1), pl.a3(sIzq - sgn * h * 0.4, t.z0), pl.a3(s - sgn * tq, t.z0)); });
    pts.push(pl.a3(sIzq - sgn * h * 0.4, cotas[cotas.length - 1]), pl.a3(s - sgn * tq, cotas[cotas.length - 1]));
    g.add(lineas(pts, col.tinta, 0.85));
    pisos.forEach(t => {
      const tm = texto(fmt(t.hp), hc, col.tinta, col.fondo);
      // si no entra a lo largo del tramo, va derecho al lado
      g.add(poner(pl, tm, s - sgn * hc * 0.75, (t.z0 + t.z1) / 2, rot));
    });
  }
  if (on('alturaTotal')) {
    const s = izq(h * (on('alturas') ? 8 : 3)), zPB = cotas.find(z => z >= -1e-6) ?? cotas[0], pts: THREE.Vector3[] = [pl.a3(s, cotas[0]), pl.a3(s, cotas[cotas.length - 1]), ...tope(s, cotas[0]), ...tope(s, zPB), ...tope(s, cotas[cotas.length - 1])];
    g.add(lineas(pts, col.tinta, 0.85));
    const tramo = (a: number, b: number) => { if (b - a > 1e-3) g.add(poner(pl, texto(fmt(b - a), h * 0.9, col.tinta, col.fondo, true), s - sgn * h * 0.65, (a + b) / 2, rot)); };
    tramo(zPB, cotas[cotas.length - 1]); tramo(cotas[0], zPB);
  }
  // cotas de nivel: una en cada nivel, a la derecha
  if (on('cotasNivel')) {
    const zs = cotas;
    const s = der(h * (on('niveles') ? 7 : 1.2));
    zs.forEach(z => {
      const t = hc * 0.7;
      g.add(lineas([pl.a3(s - sgn * t, z + t), pl.a3(s, z), pl.a3(s, z), pl.a3(s + sgn * t, z + t), pl.a3(s - sgn * t, z + t), pl.a3(s + sgn * t, z + t), pl.a3(sDer + sgn * h * 0.3, z), pl.a3(s + sgn * h * 3.5, z)], col.tinta, 0.85));
      const tm = texto(nivelTxt(z), hc, col.tinta, col.fondo);
      g.add(poner(pl, tm, s + sgn * (t + (tm.userData.ancho as number) / 2 + hc * 0.3), z + hc * 0.6));
    });
  }
  if (on('niveles')) p.niveles.forEach(n => { const tm = texto(n.nombre, hc * 0.95, col.tinta, col.fondo); g.add(poner(pl, tm, der(h * 0.6 + (tm.userData.ancho as number) / 2), n.cota + hc * 0.6)); });
  // nombres de los muros cortados: arriba de cada uno, en filas que no se pisan, con una línea hasta el muro
  const rotulos = (lista: { u: number; zBase: number; t: string; color: string; negrita: boolean }[], base: number, hacia: 1 | -1, alto: number): number => {
    const xs = lista.map(x => { const tm = texto(x.t, alto, x.color, col.fondo, x.negrita); return { ...x, tm, ancho: tm.userData.ancho as number }; });
    const lin: THREE.Vector3[] = [];
    let filas = 0;
    enFilas(xs, alto * 0.5).forEach(x => {
      filas = Math.max(filas, x.fila + 1);
      const v = base + hacia * (alto * 1.4 * (x.fila + 1));
      g.add(poner(pl, x.tm, x.u, v));
      lin.push(pl.a3(x.u, x.zBase), pl.a3(x.u, v - hacia * alto * 0.6));
    });
    g.add(lineas(lin, col.suave, 0.5));
    return filas * alto * 1.4;
  };
  // lo que va abajo de la fundación se apila: piezas, ejes, orientación, leyenda y título
  let abajo = zFund - h * 0.3;
  const dedup = <T extends { u: number; t: string }>(xs: T[]) => xs.filter((x, i) => xs.findIndex(y => y.t === x.t && Math.abs(y.u - x.u) < 0.05) === i);
  if (on('muros')) rotulos(dedup(ms.map(x => ({ u: (x.s0 + x.s1) / 2, zBase: x.z1, t: x.m.id, color: col.tinta, negrita: false }))), zTop + h * 0.3, 1, h * 0.75);
  if (on('piezas')) {
    const pz = new Map<string, { s0: number; s1: number; z0: number }>();
    ms.forEach(x => { const n = x.m.piezaA || x.m.piezaB; if (!n) return; const q = pz.get(n); pz.set(n, q ? { s0: Math.min(q.s0, x.s0), s1: Math.max(q.s1, x.s1), z0: Math.min(q.z0, x.z0) } : { s0: x.s0, s1: x.s1, z0: x.z0 }); });
    abajo -= rotulos([...pz].map(([n, q]) => ({ u: (q.s0 + q.s1) / 2, zBase: q.z0, t: n, color: col.acento, negrita: true })), abajo, -1, h) + h * 0.4;
  }
  if (on('espesores')) {
    const l = losas.find(x => Math.abs(x.n.cota) < 1e-6) ?? losas[0];
    if (l) { const t = tramoLosaEn(p, l.n.cota), tm = texto(`losa ${t ? `${nombreLosa(t).toLowerCase()} ` : ''}e ${fmt(espesorLosaEn(p, l.n.cota))}`, h * 0.6, col.tinta, col.fondo); g.add(poner(pl, tm, (sgn > 0 ? Math.max(l.s0, l.s1) : Math.min(l.s0, l.s1)) - sgn * ((tm.userData.ancho as number) / 2 + h * 0.4), l.n.cota + h * 0.6)); }
    // las vigas que corta el plano en ese nivel: nombre y sección b × h (cm) debajo de cada una
    if (l) {
      const nom = nombresEntrepiso(p), e = espesorLosaEn(p, l.n.cota), d = { x: l.n.dx ?? 0, y: l.n.dy ?? 0 };
      vigasEn(p, l.n.cota).forEach(v => cortes(contornoViga(v).map(q => ({ x: q.x + d.x, y: q.y + d.y })), k.eje, k.pos).slice(0, 1).forEach(([s0, s1]) => {
        const [z0] = cotasViga(v, l.n.cota, e), tm = texto(`${nom.get(v.id)} ${Math.round(v.ancho * 100)}×${Math.round(v.alto * 100)}`, h * 0.55, col.tinta, col.fondo);
        g.add(poner(pl, tm, (s0 + s1) / 2, z0 - h * 0.7));
      }));
    }
    // el espesor de los muros cortados de canto (angostos): al pie de cada uno
    ms.filter(x => x.s1 - x.s0 < 1.2).forEach(x => g.add(poner(pl, texto(fmt(x.s1 - x.s0), h * 0.55, col.suave, col.fondo), (x.s0 + x.s1) / 2, x.z0 + h * 2.2, Math.PI / 2)));
  }
  if (on('ejes')) {
    // dónde cada recta de eje cruza el plano del corte (x = pos o y = pos)
    const ejes = (p.guias ?? []).filter((x): x is GuiaRecta => x.t === 'recta' && !!x.eje).flatMap(e => {
      const a = (e.ang * Math.PI) / 180, ux = Math.cos(a), uy = Math.sin(a), d = k.eje === 'x' ? ux : uy;
      if (Math.abs(d) < 0.2) return [];
      const t = (k.pos - (k.eje === 'x' ? e.p.x : e.p.y)) / d;
      if (t < (e.desde ?? -Infinity) || t > (e.hasta ?? Infinity)) return [];
      return [{ s: k.eje === 'x' ? e.p.y + t * uy : e.p.x + t * ux, nombre: e.eje! }];
    }).sort((a, b) => a.s - b.s);
    if (ejes.length) {
      // el globo, del tamaño que entra entre dos ejes; si quedaría muy chico, alternados en dos filas
      const gap = Math.min(Infinity, ...ejes.slice(1).map((e, i) => e.s - ejes[i].s));
      const dosFilas = gap * 0.46 < h * 0.6, r = Math.min(h * 0.9, gap * (dosFilas ? 0.9 : 0.46));
      const yG = abajo - r * 1.4;
      ejes.forEach((e, i) => {
        const v = yG - (dosFilas && i % 2 ? r * 2.3 : 0);
        const tr: THREE.Vector3[] = []; const z0 = v + r, z1 = zTop + h * 2, paso = h * 2;
        for (let z = z0; z < z1; z += paso) tr.push(pl.a3(e.s, z), pl.a3(e.s, Math.min(z1, z + paso * 0.6)));
        g.add(lineas(tr, col.suave, 0.6));
        globo(g, pl, e.s, v, e.nombre, r / 0.9, col);
      });
      abajo = yG - r * (dosFilas ? 3.6 : 1.4);
    }
  }
  if (on('orientacion')) {
    const mira = k.eje === 'y' ? (k.lado === -1 ? 'desde el −y (cara A)' : 'desde el +y (cara A′)') : (k.lado === -1 ? 'desde el −x (cara B)' : 'desde el +x (cara B′)');
    g.add(poner(pl, texto(`mirando ${mira}`, h * 0.75, col.suave, col.fondo), (sIzq + sDer) / 2, abajo - h * 0.8));
    abajo -= h * 1.6;
  }
  if (on('material')) { leyenda(g, pl, sIzq + sgn * h, abajo - h * 0.8, h, col, true, sgn); abajo -= h * 1.8; }
  if (on('titulo')) g.add(poner(pl, texto(`Corte ${k.eje === 'y' ? 'longitudinal' : 'transversal'} · ${k.eje} = ${fmt(k.pos)}`, h * 1.15, col.tinta, col.fondo, true), (sIzq + sDer) / 2, abajo - h * 1.2));
}

// ------------------------------------------------------------------------------------------------ piezas del dibujo
function globo(g: THREE.Group, pl: Plano, u: number, v: number, nombre: string, h: number, col: ContextoRef['colores']) {
  const r = h * 0.9, pts: THREE.Vector3[] = [];
  for (let i = 0; i < 24; i++) { const a = (i / 24) * 2 * Math.PI, b = ((i + 1) / 24) * 2 * Math.PI; pts.push(pl.a3(u + r * Math.cos(a), v + r * Math.sin(a)), pl.a3(u + r * Math.cos(b), v + r * Math.sin(b))); }
  g.add(lineas(pts, col.tinta, 0.9));
  g.add(poner(pl, texto(nombre, h * 0.95, col.tinta, col.fondo, true), u, v));
}
function flecha(g: THREE.Group, pl: Plano, x0: number, y0: number, x1: number, y1: number, h: number, color: string) {
  const a = Math.atan2(y1 - y0, x1 - x0), t = h * 0.7;
  g.add(lineas([pl.a3(x0, y0), pl.a3(x1, y1), pl.a3(x1, y1), pl.a3(x1 - t * Math.cos(a - 0.45), y1 - t * Math.sin(a - 0.45)), pl.a3(x1, y1), pl.a3(x1 - t * Math.cos(a + 0.45), y1 - t * Math.sin(a + 0.45))], color));
}
/** la leyenda del relleno: un cuadrado con el poché de los muros y otro con el de las losas */
function leyenda(g: THREE.Group, pl: Plano, u: number, v: number, h: number, col: ContextoRef['colores'], alzado: boolean, sgn = 1) {
  const cuadro = (u0: number, color: THREE.Color) => {
    const ms = new THREE.Mesh(new THREE.PlaneGeometry(h * 1.2, h * 0.9), new THREE.MeshBasicMaterial({ color, depthTest: false, side: THREE.DoubleSide }));
    ms.renderOrder = 18; ms.userData.ref = true;
    g.add(poner(pl, ms, u0, v));
  };
  const muro = new THREE.Color(col.poche), losa = new THREE.Color(col.poche).lerp(new THREE.Color(0xffffff), 0.35);
  const t1 = texto('Hormigón armado (muros cortados)', h * 0.75, col.tinta, col.fondo), a1 = t1.userData.ancho as number;
  cuadro(u + sgn * h * 0.6, muro); g.add(poner(pl, t1, u + sgn * (h * 1.5 + a1 / 2), v));
  if (alzado) {
    const u2 = u + sgn * (h * 2.2 + a1 + h), t2 = texto('Losas cortadas', h * 0.75, col.tinta, col.fondo);
    cuadro(u2 + sgn * h * 0.6, losa); g.add(poner(pl, t2, u2 + sgn * (h * 1.5 + (t2.userData.ancho as number) / 2), v));
  }
}
