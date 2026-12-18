/**
 * Cables: el camino SVG de un puerto de salida a uno de entrada, pasando por los puntos de paso (los nodos de paso
 * de las aristas que saltan capas). Cada puerto tiene su dirección: hacia afuera del borde de la tarjeta.
 *
 *  - curva (piel Circuito): curvas de Bézier cúbicas que salen y entran perpendiculares al borde y pasan por los
 *    puntos de paso en el sentido del flujo;
 *  - plano (piel Plano técnico): tramos rectos con quiebres a 45°, como en un plano o un circuito impreso.
 */
export interface Punto { x: number; y: number }
export interface Puerto extends Punto { dx: number; dy: number }

const r = (v: number) => Math.round(v * 10) / 10;
const P = (p: Punto) => `${r(p.x)} ${r(p.y)}`;

/** curva suave: `eje` es el sentido del flujo en los puntos de paso ('x' horizontal, 'y' vertical) */
export function cableCurvo(o: Puerto, l: Puerto, paso: Punto[] = [], eje: 'x' | 'y' = 'x'): string {
  const pts: Puerto[] = [o, ...paso.map(p => ({ ...p, dx: eje === 'x' ? 1 : 0, dy: eje === 'y' ? 1 : 0 })), l];
  let d = `M${P(o)}`;
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1], k = Math.max(26, Math.hypot(b.x - a.x, b.y - a.y) * 0.42);
    // en un punto de paso la curva sigue el flujo; en la llegada entra en contra de la dirección del puerto (que
    // apunta hacia afuera de la tarjeta)
    const sb = i + 1 === pts.length - 1 ? 1 : -1;
    d += ` C${P({ x: a.x + a.dx * k, y: a.y + a.dy * k })} ${P({ x: b.x + sb * b.dx * k, y: b.y + sb * b.dy * k })} ${P(b)}`;
  }
  return d;
}

/**
 * de «a» a «b» en un marco donde «u» es el sentido del flujo y «w» el transversal: avanza, cambia de carril con un
 * tramo a 45° y sigue; si no hay largo para los 45°, cambia de carril en dos diagonales y un tramo transversal
 */
function tramo45(a: Punto, b: Punto, eje: 'x' | 'y'): Punto[] {
  const U = (p: Punto) => (eje === 'x' ? p.x : p.y), W = (p: Punto) => (eje === 'x' ? p.y : p.x);
  const mk = (u: number, w: number): Punto => (eje === 'x' ? { x: u, y: w } : { x: w, y: u });
  const du = U(b) - U(a), dw = W(b) - W(a), adw = Math.abs(dw), s = Math.sign(dw);
  if (adw < 0.5) return [b];
  if (du >= adw) {
    // la diagonal en el medio del tramo
    const u0 = U(a) + (du - adw) / 2;
    return [mk(u0, W(a)), mk(u0 + adw, W(b)), b];
  }
  const d = Math.max(0, du / 2);
  return [mk(U(a) + d, W(a) + s * d), mk(U(a) + d, W(b) - s * d), b];
}

/** quiebres a 45°: sale un tramo recto del puerto, recorre los puntos de paso y entra recto al otro puerto */
export function cablePlano(o: Puerto, l: Puerto, paso: Punto[] = [], eje: 'x' | 'y' = 'x', recto = 12): string {
  const s0 = { x: o.x + o.dx * recto, y: o.y + o.dy * recto }, s1 = { x: l.x + l.dx * recto, y: l.y + l.dy * recto };
  const pts: Punto[] = [o, s0];
  // si un puerto no mira en el sentido del flujo, primero se alinea con el flujo
  let actual = s0;
  for (const p of [...paso, s1]) { pts.push(...tramo45(actual, p, eje)); actual = p; }
  pts.push(l);
  // sin puntos repetidos
  const lim = pts.filter((p, i) => i === 0 || Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y) > 0.3);
  return `M${lim.map(P).join(' L')}`;
}
