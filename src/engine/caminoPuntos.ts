/**
 * Camino por puntos (pedido del usuario, 25/12): se marcan puntos sobre la foto de una planta y la app traza un camino
 * que pasa por todos; cada punto es «de curva» (el camino pasa suave) o «vértice» (el camino se quiebra), y se agregan
 * puntos de a poco para mejorarlo.
 *
 *  - Entre dos vértices seguidos, el lado es recto. Los demás lados son Bézier cúbicas que en cada punto de curva tienen
 *    la tangente de la parábola que pasa por él y sus dos vecinos (Bessel): es local, así que mover un punto solo cambia
 *    los lados de al lado.
 *  - Un lado marcado recto entra y sale tangente: el punto de curva de su punta toma su dirección (recta y curva sin quiebre).
 *  - Si los puntos entre dos vértices (o todo un contorno suave) caen en un círculo, ese tramo queda como arco exacto.
 *  - Al traer un contorno ya hecho, los lados que no salen iguales de esta regla quedan fijos («f») hasta que se toca uno
 *    de sus puntos: abrir y guardar sin cambiar nada no mueve la forma.
 */
import { polilinea } from './perfil';
import { copiarVertice, type Vertice } from './silueta';

type P = { x: number; y: number };
export interface PuntoCamino extends P {
  /** vértice: el camino se quiebra (vacío: pasa suave) */
  v?: boolean;
  /** el lado que sale de este punto es recto */
  recto?: boolean;
  /** forma fija del lado que sale (traída de un contorno que ya estaba) */
  f?: { b: number } | { c1: P; c2: P };
}
export interface ArcoReconocido { de: number; a: number; R: number; c: P }

const r4 = (v: number) => Math.round(v * 1e4) / 1e4;
const dist = (a: P, b: P) => Math.hypot(b.x - a.x, b.y - a.y);
const uni = (a: P, b: P): P => { const d = dist(a, b) || 1; return { x: (b.x - a.x) / d, y: (b.y - a.y) / d }; };
const rotar = (u: P, t: number): P => ({ x: u.x * Math.cos(t) - u.y * Math.sin(t), y: u.x * Math.sin(t) + u.y * Math.cos(t) });

/** direcciones con las que sale de «a» y llega a «b» un lado ya armado */
function tangentesLado(a: Vertice, b: P): { sale: P; llega: P } {
  if (a.c1 && a.c2) return { sale: dist(a, a.c1) > 1e-9 ? uni(a, a.c1) : uni(a, a.c2), llega: dist(a.c2, b) > 1e-9 ? uni(a.c2, b) : uni(a.c1, b) };
  const u = uni(a, b), th = 4 * Math.atan(a.b ?? 0);
  return { sale: rotar(u, -th / 2), llega: rotar(u, th / 2) };
}

/** centro y radio del círculo que mejor pasa por los puntos (si «ancla», exacto por el primero y el último) */
function circuloPor(ps: P[], ancla: boolean): { c: P; R: number } | null {
  const n = ps.length;
  if (n < 3) return null;
  if (ancla) {
    // el centro está en la mediatriz de los extremos: queda una sola incógnita (t), por mínimos cuadrados
    const a = ps[0], b = ps[n - 1], L = dist(a, b);
    if (L < 1e-6) return null;
    const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, u = uni(a, b), w = { x: -u.y, y: u.x };
    let s1 = 0, s2 = 0;
    for (const q of ps.slice(1, -1)) { const X = (q.x - m.x) * u.x + (q.y - m.y) * u.y, Y = (q.x - m.x) * w.x + (q.y - m.y) * w.y; s1 += 2 * Y * (X * X + Y * Y - (L * L) / 4); s2 += 4 * Y * Y; }
    if (s2 < 1e-12) return null;
    const t = s1 / s2;
    return { c: { x: m.x + w.x * t, y: m.y + w.y * t }, R: Math.hypot(L / 2, t) };
  }
  // Kåsa: x² + y² = 2·cx·x + 2·cy·y + k, desde el centro de los puntos
  const g = { x: ps.reduce((s, q) => s + q.x, 0) / n, y: ps.reduce((s, q) => s + q.y, 0) / n };
  let xx = 0, yy = 0, xy = 0, xz = 0, yz = 0, z = 0;
  for (const q of ps) { const x = q.x - g.x, y = q.y - g.y, r = x * x + y * y; xx += x * x; yy += y * y; xy += x * y; xz += x * r; yz += y * r; z += r; }
  const det = xx * yy - xy * xy;
  if (Math.abs(det) < 1e-9) return null;
  const cx = (xz * yy - yz * xy) / (2 * det), cy = (yz * xx - xz * xy) / (2 * det);
  return { c: { x: g.x + cx, y: g.y + cy }, R: Math.sqrt(cx * cx + cy * cy + z / n) };
}

/** lo más que se corre un punto para que su tramo sea un arco exacto (m) */
export const tolArco = (R: number) => Math.min(0.12, Math.max(0.03, R * 0.01));

/** el camino que pasa por los puntos */
export function trazarPuntos(ps: PuntoCamino[], o: { cerrado: boolean; arcos?: boolean }): { v: Vertice[]; arcos: ArcoReconocido[] } {
  const n = ps.length, cerr = o.cerrado && n >= 3, lados = cerr ? n : n - 1;
  if (n < 2) return { v: ps.map(q => ({ x: r4(q.x), y: r4(q.y) })), arcos: [] };
  const sig = (i: number) => (i + 1) % n, ant = (i: number) => (i - 1 + n) % n;
  const quiebra = (i: number) => !!ps[i].v || (!cerr && (i === 0 || i === n - 1));
  const recto = (i: number) => !ps[i].f && (!!ps[i].recto || (quiebra(i) && quiebra(sig(i))));
  const pos: P[] = ps.map(q => ({ x: q.x, y: q.y }));
  const out: Vertice[] = pos.map(q => ({ ...q }));
  const hecho = new Array<boolean>(n).fill(false);
  for (let i = 0; i < lados; i++) { const f = ps[i].f; if (f) { Object.assign(out[i], 'b' in f ? (f.b ? { b: f.b } : {}) : { c1: { ...f.c1 }, c2: { ...f.c2 } }); hecho[i] = true; } else if (recto(i)) hecho[i] = true; }

  // ---- arcos exactos: tramos enteros entre quiebres (o el contorno suave completo) que caen en un círculo
  const arcos: ArcoReconocido[] = [];
  if (o.arcos !== false) {
    const libres = (i: number) => !hecho[i];
    const tramos: number[][] = [];
    const algun = Array.from({ length: n }, (_, i) => i).find(quiebra);
    if (algun === undefined) { if (cerr && n >= 4 && Array.from({ length: n }, (_, i) => i).every(libres)) tramos.push([...Array.from({ length: n }, (_, i) => i), 0]); }
    else {
      let act = [algun];
      for (let k = 0; k < lados; k++) { const i = (algun + k) % n, j = sig(i); if (!libres(i)) act = [NaN]; act.push(j); if (quiebra(j)) { if (!act.some(Number.isNaN) && act.length >= 3) tramos.push(act); act = [j]; } }
    }
    for (const t of tramos) {
      const vuelta = t[0] === t[t.length - 1], q = (vuelta ? t.slice(0, -1) : t).map(i => pos[i]);
      const c = circuloPor(q, !vuelta);
      if (!c || !isFinite(c.R) || c.R > 2000) continue;
      if (q.some(p => Math.abs(dist(p, c.c) - c.R) > tolArco(c.R))) continue;
      // sentido y ángulos: cada paso tiene que avanzar para el mismo lado, sin volver
      const ang = q.map(p => Math.atan2(p.y - c.c.y, p.x - c.c.x));
      const paso = (a: number, b: number, s: number) => (((b - a) * s) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
      const pares = vuelta ? ang.map((a, k) => [a, ang[(k + 1) % ang.length]]) : ang.slice(1).map((b, k) => [ang[k], b]);
      const s = [1, -1].find(x => pares.reduce((u, [a, b]) => u + paso(a, b, x), 0) < 2 * Math.PI + 1e-6);
      if (!s) continue;
      const pasos = pares.map(([a, b]) => paso(a, b, s)), total = pasos.reduce((a, b) => a + b, 0);
      if (pasos.some(x => x < 1e-6) || c.R * (1 - Math.cos(Math.min(total, Math.PI) / 2)) < 0.005) continue;
      t.slice(vuelta ? 0 : 1, -1).forEach((i, k) => { const a = ang[vuelta ? k : k + 1]; pos[i] = { x: c.c.x + c.R * Math.cos(a), y: c.c.y + c.R * Math.sin(a) }; });
      pasos.forEach((x, k) => { const i = t[k]; out[i] = { ...pos[i], b: s * Math.tan(x / 4) }; hecho[i] = true; });
      arcos.push({ de: t[0], a: t[t.length - 1], R: c.R, c: c.c });
    }
    pos.forEach((q, i) => { out[i].x = q.x; out[i].y = q.y; });
  }

  // ---- tangentes de los puntos de curva
  const tan: (P | null)[] = pos.map((q, i) => {
    if (quiebra(i)) return null;
    const a = ant(i), s = sig(i);
    const dirs = [hecho[a] ? tangentesLado(out[a], q).llega : null, hecho[i] ? tangentesLado(out[i], pos[s]).sale : null].filter(Boolean) as P[];
    if (dirs.length) return dirs[0];
    const d1 = dist(pos[a], q), d2 = dist(q, pos[s]);
    if (d1 < 1e-9 || d2 < 1e-9) return uni(pos[a], pos[s]);
    const u1 = uni(pos[a], q), u2 = uni(q, pos[s]), k = d1 + d2;
    return { x: (u1.x * d2 + u2.x * d1) / k, y: (u1.y * d2 + u2.y * d1) / k };
  });
  for (let i = 0; i < lados; i++) {
    if (hecho[i]) continue;
    const a = pos[i], b = pos[sig(i)], d = dist(a, b), u = uni(a, b);
    // en un quiebre la curva termina sin curvatura forzada (extremo natural)
    const ta = tan[i] ?? (() => { const t = tan[sig(i)] ?? u; return { x: (3 * u.x - t.x) / 2, y: (3 * u.y - t.y) / 2 }; })();
    const tb = tan[sig(i)] ?? { x: (3 * u.x - ta.x) / 2, y: (3 * u.y - ta.y) / 2 };
    const c1 = { x: a.x + (ta.x * d) / 3, y: a.y + (ta.y * d) / 3 }, c2 = { x: b.x - (tb.x * d) / 3, y: b.y - (tb.y * d) / 3 };
    const flecha = (c: P) => Math.abs((c.x - a.x) * u.y - (c.y - a.y) * u.x);
    if (Math.max(flecha(c1), flecha(c2)) > 0.002) { out[i].c1 = c1; out[i].c2 = c2; }
  }
  const red = (q: P): P => ({ x: r4(q.x), y: r4(q.y) });
  return { v: out.map((q, i) => (i === n - 1 && !cerr ? red(q) : copiarVertice({ ...red(q), ...(q.c1 && q.c2 ? { c1: red(q.c1), c2: red(q.c2) } : q.b ? { b: Math.round(q.b * 1e6) / 1e6 } : {}) }))), arcos };
}

const muestra = (a: Vertice, b: P, n = 24): P[] => (a.c1 || a.b ? [...polilinea([a, { x: b.x, y: b.y }], 3, n).slice(0, -1), { x: b.x, y: b.y }] : [{ x: a.x, y: a.y }, { x: b.x, y: b.y }]);
const distSeg = (q: P, a: P, b: P) => { const dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / L)) : 0; return Math.hypot(q.x - a.x - t * dx, q.y - a.y - t * dy); };
const distPoli = (q: P, ps: P[]) => { let d = Infinity; for (let k = 1; k < ps.length; k++) d = Math.min(d, distSeg(q, ps[k - 1], ps[k])); return d; };
/** los puntos del camino en polilínea, lado por lado */
export const ladosEnPuntos = (v: Vertice[], cerrado: boolean): P[][] => v.slice(0, cerrado ? v.length : -1).map((a, i) => muestra(a, v[(i + 1) % v.length]));

/** el lado que le corresponde a un punto nuevo: el más cercano; en la punta de un vértice, el que menos se estira */
export function ladoCercano(v: Vertice[], cerrado: boolean, q: P): { i: number; d: number } | null {
  let mejor: { i: number; d: number; e: number } | null = null;
  ladosEnPuntos(v, cerrado).forEach((ps, i) => {
    const d = distPoli(q, ps), a = v[i], b = v[(i + 1) % v.length], e = dist(a, q) + dist(q, b) - dist(a, b);
    if (!mejor || d < mejor.d - 1e-6 || (d < mejor.d + 1e-6 && e < mejor.e)) mejor = { i, d, e };
  });
  return mejor;
}

/** agrega un punto en el lado i (el lado deja de estar fijo o de ser recto) */
export function agregarEn(ps: PuntoCamino[], i: number, q: PuntoCamino): PuntoCamino[] {
  const out = ps.map(p => ({ ...p }));
  delete out[i].f; delete out[i].recto;
  out.splice(i + 1, 0, q);
  return out;
}
/** suelta los lados de un punto que se movió o cambió (dejan de estar fijos) */
export function soltarLados(ps: PuntoCamino[], i: number, cerrado: boolean): void {
  delete ps[i].f;
  if (i > 0 || cerrado) delete ps[(i - 1 + ps.length) % ps.length].f;
}
/** saca un punto: el lado que queda se vuelve a trazar */
export function sacarPunto(ps: PuntoCamino[], i: number, cerrado: boolean): PuntoCamino[] {
  const out = ps.map(p => ({ ...p })), a = (i - 1 + ps.length) % ps.length;
  soltarLados(out, i, cerrado);
  if (i > 0 || cerrado) { if (!out[i].recto) delete out[a].recto; }
  out.splice(i, 1);
  return out;
}

/** los puntos de un contorno o camino que ya está: vértices donde se quiebra; los lados que no salgan iguales, fijos */
export function puntosDesde(v: Vertice[], cerrado: boolean): PuntoCamino[] {
  const n = v.length, lados = cerrado ? n : n - 1, curvo = (i: number) => !!(v[i].b || (v[i].c1 && v[i].c2));
  const tg = v.map((a, i) => (i < lados ? tangentesLado(a, v[(i + 1) % n]) : null));
  const ps: PuntoCamino[] = v.map((q, i) => {
    const a = (i - 1 + n) % n, hayA = i > 0 || cerrado, hayS = i < lados;
    const u = hayA ? tg[a]!.llega : null, w = hayS ? tg[i]!.sale : null;
    // entre dos rectas siempre hay un vértice, aunque estén alineadas
    const suave = u && w && (curvo(a) || curvo(i)) && Math.abs(u.x * w.y - u.y * w.x) < 0.06 && u.x * w.x + u.y * w.y > 0;
    return { x: q.x, y: q.y, ...(suave ? {} : { v: true }) };
  });
  for (let i = 0; i < lados; i++) if (!curvo(i) && !(ps[i].v && ps[(i + 1) % n].v)) ps[i].recto = true;
  const nuevo = trazarPuntos(ps, { cerrado }).v, viejos = ladosEnPuntos(v, cerrado), nuevos = ladosEnPuntos(nuevo, cerrado);
  for (let i = 0; i < lados; i++) {
    if (!curvo(i)) continue;
    if (viejos[i].some(q => distPoli(q, nuevos[i]) > 0.005)) ps[i].f = v[i].c1 && v[i].c2 ? { c1: { ...v[i].c1! }, c2: { ...v[i].c2! } } : { b: v[i].b! };
  }
  return ps;
}

/**
 * cierra un camino abierto con su espejo: el eje es la recta que une el primer punto con el último (se calca media planta)
 */
export function cerrarEnEspejo(ps: PuntoCamino[]): PuntoCamino[] | { error: string } {
  const n = ps.length;
  if (n < 3) return { error: 'Para cerrar en espejo hacen falta al menos tres puntos: el primero y el último marcan el eje.' };
  const a = ps[0], b = ps[n - 1];
  if (dist(a, b) < 0.05) return { error: 'El primer punto y el último están en el mismo lugar: no marcan un eje.' };
  const u = uni(a, b), refl = (q: P): P => { const t = (q.x - a.x) * u.x + (q.y - a.y) * u.y, px = a.x + u.x * t, py = a.y + u.y * t; return { x: r4(2 * px - q.x), y: r4(2 * py - q.y) }; };
  const out: PuntoCamino[] = ps.map(p => ({ ...p }));
  for (let i = n - 1; i >= 1; i--) {
    // el lado i−1 → i, espejado, sale del punto i
    const L = ps[i - 1], q: PuntoCamino = i === n - 1 ? out[n - 1] : { ...refl(ps[i]), ...(ps[i].v ? { v: true } : {}) };
    delete q.recto; delete q.f;
    if (L.recto) q.recto = true;
    if (L.f) q.f = 'b' in L.f ? { b: L.f.b } : { c1: refl(L.f.c2), c2: refl(L.f.c1) };
    if (i !== n - 1) out.push(q);
  }
  return out;
}

/** corre el punto i a q: las Bézier fijas de sus lados lo acompañan; los arcos fijos se vuelven a trazar */
export function moverPunto(base: PuntoCamino[], i: number, q: P, cerrado: boolean): PuntoCamino[] {
  const ps = base.map(p => ({ ...p })), dx = q.x - ps[i].x, dy = q.y - ps[i].y, a = i > 0 ? i - 1 : cerrado ? ps.length - 1 : -1;
  ps[i].x = r4(q.x); ps[i].y = r4(q.y);
  const f = ps[i].f, g = a >= 0 ? ps[a].f : undefined;
  if (f && 'c1' in f) ps[i].f = { c1: { x: f.c1.x + dx, y: f.c1.y + dy }, c2: f.c2 }; else delete ps[i].f;
  if (g && 'c1' in g) ps[a].f = { c1: g.c1, c2: { x: g.c2.x + dx, y: g.c2.y + dy } }; else if (a >= 0) delete ps[a].f;
  return ps;
}

/**
 * corre una manija de Bézier del punto i («c1»: la del lado que sale; «c2»: la del que llega) a q. En un punto de curva
 * la otra manija gira con ella (sin quiebre); en un vértice, cada una va por su lado. Los lados quedan con esa forma.
 */
export function moverManija(base: PuntoCamino[], i: number, cual: 'c1' | 'c2', q: P, cerrado: boolean): PuntoCamino[] {
  const v = trazarPuntos(base, { cerrado }).v, n = base.length, a = (i - 1 + n) % n;
  const ps = base.map((p, k) => ({ ...p, x: v[k].x, y: v[k].y }));
  const fijar = (k: number) => { const w = v[k]; if (w.c1 && w.c2) ps[k].f = { c1: { ...w.c1 }, c2: { ...w.c2 } }; return ps[k].f; };
  const sale = i < n - 1 || cerrado ? fijar(i) : undefined, llega = i > 0 || cerrado ? fijar(a) : undefined;
  const mia = cual === 'c1' ? sale : llega, otra = cual === 'c1' ? llega : sale;
  if (!mia || !('c1' in mia)) return base;
  mia[cual] = { x: r4(q.x), y: r4(q.y) };
  if (!ps[i].v && otra && 'c1' in otra) {
    const k = cual === 'c1' ? 'c2' : 'c1', l = dist(ps[i], otra[k]), u = uni(q, ps[i]);
    if (dist(q, ps[i]) > 1e-6) otra[k] = { x: r4(ps[i].x + u.x * l), y: r4(ps[i].y + u.y * l) };
  }
  return ps;
}
