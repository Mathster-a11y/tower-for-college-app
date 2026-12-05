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
import { perfilSobreCamino, type Justificacion } from './colocar';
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
  return n;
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
  const n = muroDesdeReceta(m, { v, cerrado: r.cerrado, e: r6(r.e * (op.factorEspesor ?? 1)), just });
  return 'error' in n ? null : n;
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
