/**
 * Muro sobre un camino que recuerda su receta (pedido del usuario, 04/12: «evitar simplificaciones; un camino sobre el cual
 * dibujar un muro de un grosor dado, con su dominio y su justificación», y poder rotarlo o escalarlo).
 *
 * El muro guarda el camino (rectas, arcos y Bézier, en las coordenadas de su perfil: relativo a x, y), el espesor y la
 * justificación (el camino es la cara izquierda, el eje o la cara derecha, según el sentido en que se recorre). El
 * contorno se rehace desde la receta cada vez que cambia algo, así que:
 *  - girar, espejar o escalar transforman el camino y vuelven a armar el muro: los arcos siguen exactos y el espesor
 *    queda igual (al escalar, solo se escala si se pide);
 *  - un arco simple se edita por sus números: centro, radio, ángulo inicial y ángulo abarcado.
 * Si el contorno se edita a mano (vértice por vértice), la receta se suelta y el muro queda como un perfil cualquiera.
 */
import type { Muro } from './modelo';
import { largoCamino, perfilSobreCamino, puntosCamino, type Justificacion } from './colocar';
import { ponerPerfil, type VerticePerfil } from './perfil';

export type Receta = NonNullable<Muro['receta']>;
type P = { x: number; y: number };
const r6 = (v: number) => Math.round(v * 1e6) / 1e6;

const mover = (v: VerticePerfil[], dx: number, dy: number): VerticePerfil[] =>
  v.map(q => ({ ...q, x: r6(q.x + dx), y: r6(q.y + dy), ...(q.c1 && q.c2 ? { c1: { x: r6(q.c1.x + dx), y: r6(q.c1.y + dy) }, c2: { x: r6(q.c2.x + dx), y: r6(q.c2.y + dy) } } : {}) }));

/** la receta del muro en coordenadas de la planta */
export function recetaEnPlanta(m: Muro): Receta | null {
  return m.receta ? { ...m.receta, v: mover(m.receta.v, m.x, m.y) } : null;
}

/**
 * el muro armado desde una receta en coordenadas de la planta: su perfil, su posición (el baricentro) y la receta
 * guardada relativa a esa posición
 */
export function muroDesdeReceta(m: Muro, r: Receta): Muro | { error: string } {
  const pf = perfilSobreCamino({ v: r.v, cerrado: r.cerrado }, r.e, r.just);
  if ('error' in pf) return pf;
  const n = ponerPerfil(m, pf);
  n.receta = { v: mover(r.v, -n.x, -n.y), cerrado: r.cerrado, e: r.e, just: r.just };
  // las puertas y ventanas siguen a la misma distancia del comienzo del camino; las que ya no entran, salen
  if (m.aberturas?.length) {
    const L = ejeDe(n)!.L, ab = m.aberturas.filter(a => (r.cerrado ? a.ancho < L / 2 : a.s - a.ancho / 2 >= 0.1 - 1e-6 && a.s + a.ancho / 2 <= L - 0.1 + 1e-6));
    if (ab.length) n.aberturas = ab;
  }
  return n;
}

// ------------------------------------------------------------------ el eje recorrido por su largo (puertas y ventanas)
interface Eje { pts: P[]; acum: number[]; L: number; cerrado: boolean }
const ejes = new WeakMap<Receta, Eje>();
/** el camino del muro como polilínea fina, relativo a (x, y), con el largo acumulado (null si el muro no sigue un camino) */
export function ejeDe(m: Muro): Eje | null {
  const r = m.receta; if (!r) return null;
  const ya = ejes.get(r); if (ya) return ya;
  const pts = puntosCamino({ id: '', nombre: '', v: r.v, cerrado: r.cerrado }, 2), acum = [0];
  if (r.cerrado && pts.length && Math.hypot(pts[0].x - pts[pts.length - 1].x, pts[0].y - pts[pts.length - 1].y) > 1e-6) pts.push({ ...pts[0] });
  for (let i = 1; i < pts.length; i++) acum.push(acum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  const e = { pts, acum, L: acum[acum.length - 1] ?? 0, cerrado: r.cerrado }; ejes.set(r, e); return e;
}
/** el punto del camino a la distancia s del comienzo (planta) y su dirección */
export function enEje(m: Muro, s: number): { p: P; u: P } | null {
  const e = ejeDe(m); if (!e || e.pts.length < 2) return null;
  const q = e.cerrado ? ((s % e.L) + e.L) % e.L : Math.max(0, Math.min(e.L, s));
  let i = 1; while (i < e.pts.length - 1 && e.acum[i] < q) i++;
  const a = e.pts[i - 1], b = e.pts[i], d = e.acum[i] - e.acum[i - 1] || 1, t = (q - e.acum[i - 1]) / d;
  return { p: { x: m.x + a.x + (b.x - a.x) * t, y: m.y + a.y + (b.y - a.y) * t }, u: { x: (b.x - a.x) / d, y: (b.y - a.y) / d } };
}
/** a qué distancia del comienzo del camino cae el punto q (planta) */
export function sobreEje(m: Muro, q: P): number | null {
  const e = ejeDe(m); if (!e || e.pts.length < 2) return null;
  let mejor = 0, dm = Infinity;
  for (let i = 1; i < e.pts.length; i++) {
    const a = e.pts[i - 1], b = e.pts[i], dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((q.x - m.x - a.x) * dx + (q.y - m.y - a.y) * dy) / l2));
    const d = Math.hypot(m.x + a.x + dx * t - q.x, m.y + a.y + dy * t - q.y);
    if (d < dm - 1e-12) { dm = d; mejor = e.acum[i - 1] + Math.sqrt(l2) * t; }
  }
  return mejor;
}
/** el pedazo del muro entre las distancias s0 y s1 del camino (en uno cerrado, s1 puede pasar del largo): polígono en planta */
export function tramoDeMuro(m: Muro, s0: number, s1: number): P[] {
  const e = ejeDe(m), r = m.receta; if (!e || !r || s1 - s0 < 1e-6) return [];
  const a = enEje(m, s0)!.p, b = enEje(m, s1)!.p, v: P[] = [a];
  for (let k = 0; k <= (e.cerrado ? 1 : 0); k++) e.pts.forEach((q, i) => { const s = e.acum[i] + k * e.L; if ((k && !i) || s <= s0 + 1e-4 || s >= s1 - 1e-4) return; v.push({ x: m.x + q.x, y: m.y + q.y }); });
  v.push(b);
  // las dos caras, en paralelo a la polilínea (en inglete en los quiebres): sin redondeos, para que el área dé exacta
  const u = v.slice(1).map((q, i) => { const d = Math.hypot(q.x - v[i].x, q.y - v[i].y) || 1; return { x: (q.x - v[i].x) / d, y: (q.y - v[i].y) / d }; });
  const cara = (d: number) => v.map((q, i) => {
    const a0 = u[Math.max(0, i - 1)], b0 = u[Math.min(u.length - 1, i)], k = 1 + a0.x * b0.x + a0.y * b0.y;
    return k < 0.05 ? { x: q.x - b0.y * d, y: q.y + b0.x * d } : { x: q.x - ((a0.y + b0.y) / k) * d, y: q.y + ((a0.x + b0.x) / k) * d };
  });
  const dI = r.just === 'izq' ? r.e : r.just === 'eje' ? r.e / 2 : 0;
  return [...cara(dI - r.e), ...cara(dI).reverse()];
}

/**
 * aplica una transformación de la planta (punto → punto) a un muro con receta y lo vuelve a armar; «espejo»: la
 * transformación invierte el sentido de giro (los arcos cambian de signo y la izquierda pasa a ser la derecha).
 * Devuelve null si el muro no tiene receta (se transforma como cualquier perfil).
 */
export function transformarConReceta(m: Muro, f: (q: P) => P, op: { espejo?: boolean; factorEspesor?: number } = {}): Muro | null {
  const r = recetaEnPlanta(m);
  if (!r) return null;
  const v = r.v.map(q => {
    const a = f(q);
    return { x: r6(a.x), y: r6(a.y), ...(q.b ? { b: op.espejo ? -q.b : q.b } : {}), ...(q.c1 && q.c2 ? { c1: f(q.c1), c2: f(q.c2) } : {}) };
  });
  const just: Justificacion = op.espejo ? (r.just === 'izq' ? 'der' : r.just === 'der' ? 'izq' : 'eje') : r.just;
  // al escalar, las puertas y ventanas guardan su lugar relativo (el ancho no cambia)
  const largo = (w: VerticePerfil[]) => largoCamino({ id: '', nombre: '', v: w, cerrado: r.cerrado }), k = m.aberturas?.length ? largo(v) / (largo(r.v) || 1) : 1;
  const m1 = Math.abs(k - 1) > 1e-4 ? { ...m, aberturas: m.aberturas!.map(a => ({ ...a, s: Math.round(a.s * k * 1000) / 1000 })) } : m;
  const n = muroDesdeReceta(m1, { v, cerrado: r.cerrado, e: r6(r.e * (op.factorEspesor ?? 1)), just });
  return 'error' in n ? null : n;
}

/** un tabique recto como muro sobre un camino (su eje, del extremo menor al mayor): así gira a cualquier ángulo con sus puertas y ventanas */
export function tabiqueConReceta(m: Muro): Muro {
  const h = m.largo / 2, d = m.dir === 'X' ? { x: h, y: 0 } : { x: 0, y: h };
  const n = muroDesdeReceta({ ...m, ...(m.aberturas?.length ? { aberturas: m.aberturas.map(a => ({ ...a, s: r6(a.s + h) })) } : {}) }, { v: [{ x: m.x - d.x, y: m.y - d.y }, { x: m.x + d.x, y: m.y + d.y }], cerrado: false, e: m.espesor, just: 'eje' });
  return 'error' in n ? m : n;
}

// ------------------------------------------------------------------ arco simple: sus números
export interface DatosArco {
  /** centro del círculo (m, planta) */
  cx: number; cy: number;
  /** radio del camino (m) */
  R: number;
  /** ángulo donde empieza, medido desde +x antihorario (grados) */
  desde: number;
  /** ángulo que abarca (grados, 0 a 360; con signo: + antihorario, − horario) */
  abarca: number;
  e: number;
  /** dónde queda el muro respecto del camino: hacia el centro, centrado o hacia afuera */
  lado: 'adentro' | 'eje' | 'afuera';
}

/** si la receta es un solo arco abierto, sus números (si no, null) */
export function datosArco(m: Muro): DatosArco | null {
  const r = recetaEnPlanta(m);
  if (!r || r.cerrado || r.v.length !== 2 || !r.v[0].b || r.v[0].c1) return null;
  const a = r.v[0], b = r.v[1], th = 4 * Math.atan(a.b!);
  const c = Math.hypot(b.x - a.x, b.y - a.y);
  if (c < 1e-9) return null;
  const R = c / 2 / Math.abs(Math.sin(th / 2));
  // el centro: sobre la mediatriz, a la izquierda de la cuerda si el arco va antihorario
  const d = (c / 2) / Math.tan(th / 2), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
  const cx = mx - ((b.y - a.y) / c) * d, cy = my + ((b.x - a.x) / c) * d;
  const desde = (Math.atan2(a.y - cy, a.x - cx) * 180) / Math.PI;
  // antihorario: la izquierda del camino es el centro
  const lado: DatosArco['lado'] = r.just === 'eje' ? 'eje' : (r.just === 'izq') === th > 0 ? 'adentro' : 'afuera';
  // al décimo de milímetro y al diezmilésimo de grado (lo que se muestra y se vuelve a escribir: sin restos de redondeo)
  const r4 = (v: number) => Math.round(v * 1e4) / 1e4 || 0;
  return { cx: r4(cx), cy: r4(cy), R: r4(R), desde: r4(((desde % 360) + 360) % 360) % 360, abarca: r4((th * 180) / Math.PI), e: r.e, lado };
}

/** la receta de un arco con sus números (planta) */
export function recetaArco(d: DatosArco): Receta | { error: string } {
  if (!(d.R > 0)) return { error: 'El radio tiene que ser mayor que cero.' };
  if (!(d.e > 0)) return { error: 'El espesor tiene que ser mayor que cero.' };
  if (!(Math.abs(d.abarca) > 0.01 && Math.abs(d.abarca) < 360)) return { error: 'El ángulo que abarca tiene que estar entre 0° y 360° (para un anillo entero, «Forma» → círculo).' };
  const Ri = d.lado === 'adentro' ? d.R - d.e : d.lado === 'eje' ? d.R - d.e / 2 : d.R;
  if (Ri <= 0) return { error: `Con ${d.e} m de espesor hacia adentro el muro pasa el centro: el radio tiene que ser mayor.` };
  const a0 = (d.desde * Math.PI) / 180, a1 = a0 + (d.abarca * Math.PI) / 180;
  const v: VerticePerfil[] = [
    { x: r6(d.cx + d.R * Math.cos(a0)), y: r6(d.cy + d.R * Math.sin(a0)), b: r6(Math.tan((d.abarca * Math.PI) / 180 / 4)) },
    { x: r6(d.cx + d.R * Math.cos(a1)), y: r6(d.cy + d.R * Math.sin(a1)) },
  ];
  const antihorario = d.abarca > 0;
  const just: Justificacion = d.lado === 'eje' ? 'eje' : (d.lado === 'adentro') === antihorario ? 'izq' : 'der';
  return { v, cerrado: false, e: d.e, just };
}
