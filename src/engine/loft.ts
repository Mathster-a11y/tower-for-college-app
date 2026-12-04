/**
 * Loft de losas (como el Loft de Rhino): se eligen dos o más losas «sección» y la silueta de todas las losas que quedan
 * entre ellas sale de interpolar esas secciones en altura.
 *
 *  1. Cada sección se recorre en sentido antihorario y se mide por largo de arco (0 a 1 desde su «costura»).
 *  2. Las costuras se alinean: la de cada sección se corre hasta la que mejor calza con la sección anterior (como el
 *     «Align curves» de Rhino; así el loft no se retuerce solo).
 *  3. Se toman puntos en los mismos parámetros en todas las secciones: una grilla pareja más los vértices (esquinas) de
 *     cada sección, para que las esquinas no se redondeen.
 *  4. En la cota z de cada losa intermedia cada punto se interpola: «recto» (tramos rectos entre secciones, como
 *     «Straight sections» de Rhino) o «suave» (curva de Hermite en z; en las secciones de los extremos las caras llegan
 *     verticales). Opcionalmente se gira la planta (giro total en grados, repartido con la altura).
 *
 * Las losas generadas quedan escritas en el proyecto (silueta, B y L de la caja), así la planilla, el Excel, el 3D y
 * las áreas usan lo mismo. Cuando cambia una sección, el loft se vuelve a aplicar solo (estado.cambiar).
 */
import type { Nivel, Proyecto } from './modelo';
import { ajustarArcos, cajaSilueta, plantaDeNivel, puntosSilueta, type Punto, type Vertice } from './silueta';

export interface Loft {
  id: string;
  /** cotas de las losas sección (al menos dos); las del medio también mandan (loft por varias curvas) */
  cotas: number[];
  /** recto: tramos rectos entre secciones · suave: curva suave en altura (vacío = recto) */
  tipo?: 'recto' | 'suave' | null;
  /** giro total de la planta de la sección más baja a la más alta (grados, antihorario; vacío = 0) */
  giro?: number | null;
  /** escribir en las losas intermedias B y L de la caja de su silueta (lo que lee la planilla; vacío = sí) */
  bl?: boolean | null;
}

const UNIFORMES = 96;
/** error máximo (m) al pasar los puntos interpolados a arcos: 5 mm, menos que el espesor de una línea en la planta */
const TOL_ARCO = 0.005;

const areaConSigno = (p: Punto[]) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a.x * b.y - b.x * a.y; }, 0) / 2;
const centroide = (p: Punto[]) => {
  let A = 0, cx = 0, cy = 0;
  p.forEach((a, i) => { const b = p[(i + 1) % p.length], c = a.x * b.y - b.x * a.y; A += c; cx += (a.x + b.x) * c; cy += (a.y + b.y) * c; });
  if (Math.abs(A) < 1e-12) return { x: p.reduce((s, q) => s + q.x, 0) / p.length, y: p.reduce((s, q) => s + q.y, 0) / p.length };
  return { x: cx / (3 * A), y: cy / (3 * A) };
};

/** contorno discretizado, antihorario, con el largo de arco acumulado (0..1) de cada punto y qué puntos son vértices */
interface Curva { p: Punto[]; s: number[]; esquina: boolean[]; c: Punto }
function curvaDe(v: Vertice[]): Curva {
  // se marca qué puntos discretizados son vértices del contorno (las esquinas)
  const pts: Punto[] = [], esq: boolean[] = [];
  v.forEach((a, i) => {
    const sig = v[(i + 1) % v.length];
    // el tramo de «a» al siguiente (recto, arco o Bézier): [a, intermedios…, siguiente]; el siguiente se saca
    const tramo = puntosSilueta([a, { x: sig.x, y: sig.y }], 4);
    const hasta = tramo.findIndex((q, k) => k > 0 && Math.abs(q.x - sig.x) < 1e-12 && Math.abs(q.y - sig.y) < 1e-12);
    tramo.slice(0, hasta > 0 ? hasta : 1).forEach((q, k) => { pts.push(q); esq.push(k === 0); });
  });
  let p = pts, e = esq;
  if (areaConSigno(p) < 0) {
    // al revés: se invierte dejando el primer punto en su lugar
    p = [p[0], ...p.slice(1).reverse()];
    e = [e[0], ...e.slice(1).reverse()];
  }
  return { ...largos(p), esquina: e, c: centroide(p) };
}
function largos(p: Punto[]): { p: Punto[]; s: number[] } {
  const s = [0];
  for (let i = 1; i <= p.length; i++) { const a = p[i - 1], b = p[i % p.length]; s.push(s[i - 1] + Math.hypot(b.x - a.x, b.y - a.y)); }
  const tot = s[p.length] || 1;
  return { p, s: s.slice(0, p.length).map(x => x / tot) };
}
/** punto de la curva en el parámetro u (0..1, desde su costura) */
function enParametro(c: Curva, u: number): Punto {
  u = ((u % 1) + 1) % 1;
  const n = c.p.length;
  // búsqueda binaria del tramo
  let lo = 0, hi = n - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (c.s[m] <= u) lo = m; else hi = m - 1; }
  const a = c.p[lo], b = c.p[(lo + 1) % n], s0 = c.s[lo], s1 = lo + 1 < n ? c.s[lo + 1] : 1;
  const t = s1 - s0 > 1e-12 ? (u - s0) / (s1 - s0) : 0;
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}
/** corre la costura de la curva al parámetro u0 */
function correr(c: Curva, u0: number): Curva {
  const pts: { q: Punto; s: number; e: boolean }[] = c.p.map((q, i) => ({ q, s: (((c.s[i] - u0) % 1) + 1) % 1, e: c.esquina[i] }));
  pts.sort((a, b) => a.s - b.s);
  if (pts[0].s > 1e-9) pts.unshift({ q: enParametro(c, u0), s: 0, e: false });
  return { p: pts.map(x => x.q), s: pts.map(x => x.s), esquina: pts.map(x => x.e), c: c.c };
}
/** el corrimiento de la costura de «b» que mejor calza con «a» (centradas) */
function mejorCostura(a: Curva, b: Curva): number {
  const M = 128;
  const A = Array.from({ length: M }, (_, i) => { const q = enParametro(a, i / M); return { x: q.x - a.c.x, y: q.y - a.c.y }; });
  const Bq = Array.from({ length: M }, (_, i) => { const q = enParametro(b, i / M); return { x: q.x - b.c.x, y: q.y - b.c.y }; });
  let mejor = 0, dmin = Infinity;
  for (let k = 0; k < M; k++) {
    let d = 0;
    for (let i = 0; i < M; i++) { const p = A[i], q = Bq[(i + k) % M]; d += (p.x - q.x) ** 2 + (p.y - q.y) ** 2; }
    if (d < dmin - 1e-9) { dmin = d; mejor = k; }
  }
  // afinado entre las muestras vecinas (el mínimo no tiene por qué caer justo en una)
  let u = mejor / M, paso = 1 / M;
  const costo = (u0: number) => { let d = 0; for (let i = 0; i < M; i++) { const q = enParametro(b, i / M + u0); d += (A[i].x - q.x + b.c.x) ** 2 + (A[i].y - q.y + b.c.y) ** 2; } return d; };
  for (let it = 0; it < 12; it++) { paso /= 2; const c0 = costo(u), cm = costo(u - paso), cp = costo(u + paso); if (cm < c0 && cm <= cp) u -= paso; else if (cp < c0) u += paso; }
  return ((u % 1) + 1) % 1;
}

/** secciones listas para interpolar: mismas cantidades de puntos, en los mismos parámetros */
/** @param maxPuntos si las esquinas de todas las secciones juntas pasan este número, se usa solo la grilla pareja (para no armar mallas enormes) */
export function prepararSecciones(siluetas: Vertice[][], maxPuntos = Infinity): Punto[][] {
  const cs = siluetas.map(curvaDe);
  // costura de la primera: su primer vértice; las demás, alineadas una con la anterior
  for (let k = 1; k < cs.length; k++) cs[k] = correr(cs[k], mejorCostura(cs[k - 1], cs[k]));
  // parámetros comunes: grilla pareja + esquinas de todas (sin repetir los muy cercanos)
  const us = new Set<number>();
  for (let i = 0; i < UNIFORMES; i++) us.add(i / UNIFORMES);
  cs.forEach(c => c.s.forEach((s, i) => { if (c.esquina[i]) us.add(s); }));
  const lista = [...us].sort((a, b) => a - b).filter((u, i, a) => i === 0 || u - a[i - 1] > 1e-6);
  if (lista.length && 1 - lista[lista.length - 1] < 1e-6) lista.pop();
  if (lista.length > maxPuntos) return cs.map(c => Array.from({ length: UNIFORMES }, (_, i) => enParametro(c, i / UNIFORMES)));
  return cs.map(c => lista.map(u => enParametro(c, u)));
}

/** silueta interpolada en la cota z entre las secciones (zs creciente) */
export function interpolarSilueta(secs: Punto[][], zs: number[], z: number, tipo: 'recto' | 'suave' = 'recto', giro = 0): Vertice[] {
  const n = zs.length, m = secs[0].length;
  let k = 0;
  while (k < n - 2 && z > zs[k + 1]) k++;
  const h = zs[k + 1] - zs[k], t = h > 1e-12 ? Math.min(1, Math.max(0, (z - zs[k]) / h)) : 0;
  const out: Punto[] = [];
  // derivada en z de cada punto en la sección j (Hermite): 0 en los extremos, diferencia centrada en el medio
  const der = (j: number, i: number): Punto => (j <= 0 || j >= n - 1 ? { x: 0, y: 0 }
    : { x: (secs[j + 1][i].x - secs[j - 1][i].x) / (zs[j + 1] - zs[j - 1]), y: (secs[j + 1][i].y - secs[j - 1][i].y) / (zs[j + 1] - zs[j - 1]) });
  const h00 = 2 * t ** 3 - 3 * t ** 2 + 1, h10 = t ** 3 - 2 * t ** 2 + t, h01 = -2 * t ** 3 + 3 * t ** 2, h11 = t ** 3 - t ** 2;
  for (let i = 0; i < m; i++) {
    const a = secs[k][i], b = secs[k + 1][i];
    if (tipo === 'suave') {
      const da = der(k, i), db = der(k + 1, i);
      out.push({ x: h00 * a.x + h10 * h * da.x + h01 * b.x + h11 * h * db.x, y: h00 * a.y + h10 * h * da.y + h01 * b.y + h11 * h * db.y });
    } else out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  }
  let res = out;
  if (giro) {
    const f = zs[n - 1] - zs[0] > 1e-12 ? (z - zs[0]) / (zs[n - 1] - zs[0]) : 0, ang = (giro * f * Math.PI) / 180;
    const c = centroide(out), co = Math.cos(ang), si = Math.sin(ang);
    res = out.map(q => ({ x: c.x + (q.x - c.x) * co - (q.y - c.y) * si, y: c.y + (q.x - c.x) * si + (q.y - c.y) * co }));
  }
  // las curvas salen como arcos de verdad (no un polígono de cien lados): se ven suaves en la planta, el 3D y la fachada,
  // y la losa queda con pocos vértices para editar. Lo recto sigue recto y las esquinas, esquinas
  // (con todos los puntos: si antes se sacaban los alineados, en un borde recto largo quedaban solo sus puntas y el
  //  ajuste metía un arco por tres puntos lejanos, sin nada que lo controlara: la losa se inflaba hasta 0,9 m. El ajuste
  //  ya junta los tramos rectos en un solo vértice; solo se sacan los puntos repetidos)
  const sinRepetidos = res.filter((q, i) => { const a = res[(i - 1 + res.length) % res.length]; return Math.hypot(q.x - a.x, q.y - a.y) > 1e-9; });
  return ajustarArcos(sinRepetidos, TOL_ARCO).map(v => (v.b ? { x: +v.x.toFixed(4), y: +v.y.toFixed(4), b: +v.b.toFixed(6) } : { x: +v.x.toFixed(4), y: +v.y.toFixed(4) }));
}

// ------------------------------------------------------------------ losas «polígono con esquinas redondeadas»
/**
 * Muchas losas son un polígono de lados rectos con las esquinas redondeadas (empalmes) o vivas. Si todas las secciones
 * de un loft son así y tienen la misma cantidad de lados, el loft no interpola puntos sueltos (al mezclar una esquina
 * viva con un arco quedaba un quiebre en el medio de cada curva intermedia, y la losa se veía poligonal: pedido del
 * usuario, 04/12, en las esquinas de la torre de 34). Interpola cada esquina (dónde se cortan los dos lados) y su radio
 * de empalme, y rearma la losa con arcos tangentes exactos.
 */
export interface Empalmes { c: Punto[]; r: number[] }
/** el contorno al revés (con las combas de cada lado cambiadas de signo) */
function invertirContorno(v: Vertice[]): Vertice[] {
  const n = v.length;
  return v.map((_, k) => { const i = (n - k) % n, prev = v[(i - 1 + n) % n]; const b = -(prev.b ?? 0); return Math.abs(b) > 1e-12 ? { x: v[i].x, y: v[i].y, b } : { x: v[i].x, y: v[i].y }; });
}
/** las esquinas (cruce de los lados rectos) y sus radios, o null si la losa no es un polígono con empalmes */
export function aEmpalmes(v0: Vertice[]): Empalmes | null {
  if (v0.length < 3 || v0.some(q => (q as { c1?: unknown }).c1)) return null;
  const v = areaConSigno(puntosSilueta(v0, 6)) < 0 ? invertirContorno(v0) : v0;
  const n = v.length;
  // los lados de a uno: rectos (una recta) o arcos (un empalme entre dos rectos)
  type Lado = { recto: true; a: Punto; b: Punto } | { recto: false; r: number };
  const lados: Lado[] = [];
  for (let i = 0; i < n; i++) {
    const a = v[i], b = v[(i + 1) % n], L = Math.hypot(b.x - a.x, b.y - a.y), bu = a.b ?? 0;
    if (L < 1e-6) continue;
    if (Math.abs(bu) < 1e-9) lados.push({ recto: true, a, b });
    else { if (bu < 0) return null;                                  // un arco hacia adentro no es un empalme de esquina
      const th = 4 * Math.atan(bu); lados.push({ recto: false, r: L / (2 * Math.sin(th / 2)) }); }
  }
  // junta los rectos seguidos que van en la misma dirección (un vértice en el medio de un lado)
  const dirDe = (l: { a: Punto; b: Punto }) => Math.atan2(l.b.y - l.a.y, l.b.x - l.a.x);
  const unidos: Lado[] = [];
  lados.forEach(l => {
    const u = unidos[unidos.length - 1];
    if (l.recto && u && u.recto) { let d = Math.abs(dirDe(l) - dirDe(u)); if (d > Math.PI) d = 2 * Math.PI - d; if (d < 0.01) { unidos[unidos.length - 1] = { recto: true, a: u.a, b: l.b }; return; } }
    unidos.push(l);
  });
  // (la vuelta: el último y el primero también pueden ir en la misma dirección)
  if (unidos.length > 2) { const u = unidos[unidos.length - 1], l = unidos[0]; if (u.recto && l.recto) { let d = Math.abs(dirDe(l) - dirDe(u)); if (d > Math.PI) d = 2 * Math.PI - d; if (d < 0.01) { unidos[0] = { recto: true, a: u.a, b: l.b }; unidos.pop(); } } }
  // tiene que alternar: recto, (empalme), recto… sin dos arcos seguidos
  const k0 = unidos.findIndex(l => l.recto);
  if (k0 < 0) return null;
  const orden = [...unidos.slice(k0), ...unidos.slice(0, k0)];
  const rectos: { a: Punto; b: Punto }[] = [], radios: number[] = [];
  for (let i = 0; i < orden.length; i++) {
    const l = orden[i];
    if (!l.recto) return null;                                       // dos arcos seguidos (o un arco que no sigue a un recto)
    rectos.push(l);
    const sig = orden[(i + 1) % orden.length];
    if (!sig.recto) { radios.push(sig.r); i++; if (!orden[(i + 1) % orden.length].recto) return null; }
    else radios.push(0);
  }
  if (rectos.length < 3) return null;
  // la esquina k: donde se cortan el lado k y el k+1
  const c: Punto[] = [];
  for (let k = 0; k < rectos.length; k++) {
    const A = rectos[k], B = rectos[(k + 1) % rectos.length];
    const d1 = { x: A.b.x - A.a.x, y: A.b.y - A.a.y }, d2 = { x: B.b.x - B.a.x, y: B.b.y - B.a.y };
    const den = d1.x * d2.y - d1.y * d2.x;
    if (Math.abs(den) < 1e-9 * Math.hypot(d1.x, d1.y) * Math.hypot(d2.x, d2.y)) return null;
    const t = ((B.a.x - A.a.x) * d2.y - (B.a.y - A.a.y) * d2.x) / den;
    c.push({ x: A.a.x + d1.x * t, y: A.a.y + d1.y * t });
  }
  return { c, r: radios };
}
/** la losa con esquinas c (antihorario) redondeadas con los radios r: cada empalme, tangente a sus dos lados */
export function deEmpalmes(e: Empalmes): Vertice[] {
  const { c, r } = e, n = c.length, out: Vertice[] = [];
  for (let k = 0; k < n; k++) {
    const P = c[k], A = c[(k - 1 + n) % n], B = c[(k + 1) % n];
    const la = Math.hypot(P.x - A.x, P.y - A.y), lb = Math.hypot(B.x - P.x, B.y - P.y);
    if (la < 1e-9 || lb < 1e-9) { out.push({ x: P.x, y: P.y }); continue; }
    const u1 = { x: (P.x - A.x) / la, y: (P.y - A.y) / la }, u2 = { x: (B.x - P.x) / lb, y: (B.y - P.y) / lb };
    const phi = Math.atan2(u1.x * u2.y - u1.y * u2.x, u1.x * u2.x + u1.y * u2.y);      // giro (+: a la izquierda)
    if (r[k] <= 1e-6 || Math.abs(phi) < 1e-6) { out.push({ x: +P.x.toFixed(4), y: +P.y.toFixed(4) }); continue; }
    // el empalme no puede comerse más de medio lado de cada lado
    const d = Math.min(r[k] * Math.tan(Math.abs(phi) / 2), 0.49 * la, 0.49 * lb);
    out.push({ x: +(P.x - u1.x * d).toFixed(4), y: +(P.y - u1.y * d).toFixed(4), b: +Math.tan(phi / 4).toFixed(6) });
    out.push({ x: +(P.x + u2.x * d).toFixed(4), y: +(P.y + u2.y * d).toFixed(4) });
  }
  return out;
}
/** las secciones como empalmes con la misma cantidad de esquinas, alineadas (la esquina 0 de cada una calza con la de la anterior); null si alguna no sirve */
export function seccionesEmpalmes(siluetas: Vertice[][]): Empalmes[] | null {
  const es = siluetas.map(aEmpalmes);
  if (es.some(x => !x) || new Set(es.map(x => x!.c.length)).size !== 1) return null;
  const out: Empalmes[] = [es[0]!];
  for (let j = 1; j < es.length; j++) {
    const a = out[j - 1], b = es[j]!, N = b.c.length;
    const ca = centroide(a.c), cb = centroide(b.c);
    let mejor = 0, dmin = Infinity;
    for (let s = 0; s < N; s++) {
      let d = 0;
      for (let i = 0; i < N; i++) { const p = a.c[i], q = b.c[(i + s) % N]; d += (p.x - ca.x - q.x + cb.x) ** 2 + (p.y - ca.y - q.y + cb.y) ** 2; }
      if (d < dmin) { dmin = d; mejor = s; }
    }
    out.push({ c: b.c.map((_, i) => b.c[(i + mejor) % N]), r: b.r.map((_, i) => b.r[(i + mejor) % N]) });
  }
  return out;
}
/** la losa en la cota z, interpolando las esquinas y los radios (recto o suave, y el giro, como el loft de puntos) */
export function interpolarEmpalmes(secs: Empalmes[], zs: number[], z: number, tipo: 'recto' | 'suave' = 'recto', giro = 0): Vertice[] {
  // (cada esquina y cada radio se interpolan como un punto del loft de siempre: el radio va en la x de un punto)
  const pts = secs.map(e => [...e.c, ...e.r.map(r => ({ x: r, y: 0 }))]);
  const n = zs.length, m = pts[0].length, N = secs[0].c.length;
  let k = 0;
  while (k < n - 2 && z > zs[k + 1]) k++;
  const h = zs[k + 1] - zs[k], t = h > 1e-12 ? Math.min(1, Math.max(0, (z - zs[k]) / h)) : 0;
  const der = (j: number, i: number): Punto => (j <= 0 || j >= n - 1 ? { x: 0, y: 0 }
    : { x: (pts[j + 1][i].x - pts[j - 1][i].x) / (zs[j + 1] - zs[j - 1]), y: (pts[j + 1][i].y - pts[j - 1][i].y) / (zs[j + 1] - zs[j - 1]) });
  const h00 = 2 * t ** 3 - 3 * t ** 2 + 1, h10 = t ** 3 - 2 * t ** 2 + t, h01 = -2 * t ** 3 + 3 * t ** 2, h11 = t ** 3 - t ** 2;
  const q: Punto[] = [];
  for (let i = 0; i < m; i++) {
    const a = pts[k][i], b = pts[k + 1][i];
    if (tipo === 'suave') { const da = der(k, i), db = der(k + 1, i); q.push({ x: h00 * a.x + h10 * h * da.x + h01 * b.x + h11 * h * db.x, y: h00 * a.y + h10 * h * da.y + h01 * b.y + h11 * h * db.y }); }
    else q.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  }
  let c = q.slice(0, N);
  const r = q.slice(N).map(p => Math.max(0, p.x));
  if (giro) {
    const f = zs[n - 1] - zs[0] > 1e-12 ? (z - zs[0]) / (zs[n - 1] - zs[0]) : 0, ang = (giro * f * Math.PI) / 180;
    const cc = centroide(c), co = Math.cos(ang), si = Math.sin(ang);
    c = c.map(p => ({ x: cc.x + (p.x - cc.x) * co - (p.y - cc.y) * si, y: cc.y + (p.x - cc.x) * si + (p.y - cc.y) * co }));
  }
  return deEmpalmes({ c, r });
}

const igual = (a: number, b: number) => Math.abs(a - b) < 1e-6;
/** índices de los niveles sección y de los intermedios de un loft (los intermedios, de arriba hacia abajo) */
export function nivelesDeLoft(p: Proyecto, l: Loft): { secciones: number[]; intermedios: number[] } {
  const cs = [...l.cotas].sort((a, b) => a - b);
  const secciones = cs.map(c => p.niveles.findIndex(n => igual(n.cota, c))).filter(i => i >= 0);
  const z0 = cs[0], z1 = cs[cs.length - 1];
  const intermedios = p.niveles.map((n, i) => ({ n, i })).filter(({ n }) => n.cota > z0 + 1e-6 && n.cota < z1 - 1e-6 && !cs.some(c => igual(c, n.cota))).map(x => x.i);
  return { secciones, intermedios };
}
/** el loft que genera la losa del nivel i (si la genera alguno) */
export function loftDeNivel(p: Proyecto, i: number): Loft | null {
  if (p.niveles[i]?.manual) return null;                      // suelta: editada a mano
  return (p.lofts ?? []).find(l => nivelesDeLoft(p, l).intermedios.includes(i)) ?? null;
}
/** el loft del que el nivel i es sección */
export function loftsConSeccion(p: Proyecto, i: number): Loft[] {
  return (p.lofts ?? []).filter(l => nivelesDeLoft(p, l).secciones.includes(i));
}
/** qué le falta a un loft para poder aplicarse (vacío = nada) */
export function problemaLoft(p: Proyecto, l: Loft): string {
  const { secciones, intermedios } = nivelesDeLoft(p, l);
  if (new Set(l.cotas.map(c => c.toFixed(4))).size < 2) return 'Hacen falta dos losas distintas.';
  if (secciones.length < l.cotas.length) return 'Una de las losas elegidas ya no existe (se borró o cambió su cota).';
  if (!intermedios.length) return 'Entre las losas elegidas no hay ninguna otra losa: no hay nada que generar.';
  return '';
}

/** escribe en las losas intermedias la silueta (y B y L) de cada loft; devuelve cuántas losas generó */
export function aplicarLofts(p: Proyecto): number {
  let total = 0;
  // de abajo hacia arriba no importa: las secciones se leen antes de escribir cada loft y son siluetas propias
  (p.lofts ?? []).forEach(l => {
    if (problemaLoft(p, l)) return;
    const { secciones, intermedios } = nivelesDeLoft(p, l);
    const orden = secciones.map(i => ({ i, z: p.niveles[i].cota })).sort((a, b) => a.z - b.z);
    // cada sección queda con silueta propia (si la heredaba, se copia: así el loft no se lee a sí mismo)
    orden.forEach(({ i }) => { const n = p.niveles[i]; if (!n.silueta || n.silueta.length < 3) n.silueta = plantaDeNivel(p, i).silueta.map(v => ({ ...v })); });
    const sils = orden.map(({ i }) => p.niveles[i].silueta as Vertice[]);
    // polígonos con esquinas redondeadas y la misma cantidad de lados: se interpolan las esquinas y los radios (curvas
    // exactas); si no, los puntos del contorno
    const emp = seccionesEmpalmes(sils);
    const secs = emp ? null : prepararSecciones(sils);
    const zs = orden.map(o => o.z);
    intermedios.forEach(i => {
      const n: Nivel = p.niveles[i];
      if (n.manual) return;                                   // editada a mano: el loft no la pisa
      const s = emp ? interpolarEmpalmes(emp, zs, n.cota, l.tipo ?? 'recto', l.giro ?? 0) : interpolarSilueta(secs!, zs, n.cota, l.tipo ?? 'recto', l.giro ?? 0);
      n.silueta = s;
      if (l.bl ?? true) { const c = cajaSilueta(s); n.B = +c.B.toFixed(2); n.L = +c.L.toFixed(2); }
      total++;
    });
  });
  return total;
}

let cuenta = 0;
export const nuevoIdLoft = (p: Proyecto) => { let id: string; do id = `LF${++cuenta}`; while ((p.lofts ?? []).some(l => l.id === id)); return id; };
