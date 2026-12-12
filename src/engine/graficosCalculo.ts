/**
 * Datos para dos gráficos de cálculo que antes eran solo tablas (sin DOM: se prueban solos):
 *  - la forma de cada modo de vibrar del modelo FEM en altura (corrimiento en x, en y y giro) y en la planta de arriba;
 *  - el perfil de presiones bajo la platea para cada combinación de servicio del suelo (CIRSOC).
 */
import type { Modo } from './fem/pseudo3d';
import type { Presion } from './fundaciones';

export interface FormaModo {
  /** cotas sobre PB, con la base (0) primero (m) */
  z: number[];
  /** corrimientos en x, en y y giro por el radio de giro de la losa, en la misma escala: el mayor vale 1 */
  ux: number[]; uy: number[]; giro: number[];
  /** el piso de arriba, con la misma normalización: corrimientos (adimensionales) y giro (rad por unidad) */
  arriba: { ux: number; uy: number; th: number };
}

/**
 * La forma de un modo con sus tres componentes comparables: el giro θ se pasa a corrimiento con el radio de giro de
 * cada losa, r = √(I/m). Se normaliza para que el mayor valga 1 y el componente dominante quede positivo arriba.
 * La forma viene piso por piso de abajo hacia arriba, en el orden [ux, uy, θ] (pseudo3d.modal).
 */
export function formaModo(m: Modo, z: number[], masas: number[], inercias: number[]): FormaModo {
  const n = z.length, ux: number[] = [], uy: number[] = [], gi: number[] = [], th: number[] = [];
  for (let k = 0; k < n; k++) {
    const r = masas[k] > 0 ? Math.sqrt(inercias[k] / masas[k]) : 1;
    ux.push(m.forma[3 * k] ?? 0); uy.push(m.forma[3 * k + 1] ?? 0); th.push(m.forma[3 * k + 2] ?? 0); gi.push((m.forma[3 * k + 2] ?? 0) * r);
  }
  let mx = 0;
  for (const v of [...ux, ...uy, ...gi]) mx = Math.max(mx, Math.abs(v));
  const top = n - 1, dom = m.dominante === 'x' ? ux : m.dominante === 'y' ? uy : gi;
  const s = (mx > 0 ? 1 / mx : 0) * (top >= 0 && dom[top] < 0 ? -1 : 1);
  return {
    z: [0, ...z], ux: [0, ...ux.map(v => v * s)], uy: [0, ...uy.map(v => v * s)], giro: [0, ...gi.map(v => v * s)],
    arriba: top >= 0 ? { ux: ux[top] * s, uy: uy[top] * s, th: th[top] * s } : { ux: 0, uy: 0, th: 0 },
  };
}

/**
 * Perfil de presiones bajo una platea de largo b: puntos (x, σ) con x desde el centro (m) y σ en kg/cm² (compresión
 * positiva). El viento empuja hacia +x: la presión máxima va del lado de sotavento (x = +b/2). Con contacto parcial,
 * el triángulo arranca en b/2 − contacto; si vuelca, no hay perfil.
 */
export function perfilPresion(c: Presion, b: number): { x: number; s: number }[] {
  if (c.vuelca || !isFinite(c.sMax)) return [];
  if (c.parcial) return [{ x: b / 2 - c.contacto, s: 0 }, { x: b / 2, s: c.sMax }];
  return [{ x: -b / 2, s: c.sMin }, { x: b / 2, s: c.sMax }];
}
