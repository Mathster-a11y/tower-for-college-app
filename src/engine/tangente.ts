/**
 * Recta tangente entre dos arcos (pedido del usuario, 30/11): un tramo recto de un contorno (losa o carpintería) que
 * está entre dos arcos se acomoda como la tangente común a los dos. Los círculos de los arcos no cambian: se mueven
 * las dos puntas de la recta a los puntos de tangencia y cada arco cambia cuánto abarca.
 *
 * Contorno con arcos: el vértice v[k] lleva la comba (b = tan(θ/4), positiva = antihoraria) del lado v[k] → v[k+1].
 * De las cuatro tangentes comunes se toma la que sigue el giro de cada arco: si el arco gira a la izquierda, su centro
 * queda a la izquierda de la recta (mirando hacia donde va el contorno); a la derecha si gira a la derecha. Así el
 * contorno queda sin quiebres (la recta sale del primer arco y entra al segundo con la misma dirección).
 */
import type { Vertice } from './silueta';

type P = { x: number; y: number };

/** el círculo del arco a → b con comba bu */
export function circuloDeArco(a: P, b: P, bu: number): { c: P; r: number } | null {
  const ch = Math.hypot(b.x - a.x, b.y - a.y);
  if (Math.abs(bu) < 1e-9 || ch < 1e-12) return null;
  const th = 4 * Math.atan(bu), r = ch / (2 * Math.sin(Math.abs(th) / 2));
  const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, d = ch / 2 / Math.tan(th / 2);
  return { c: { x: mx - ((b.y - a.y) / ch) * d, y: my + ((b.x - a.x) / ch) * d }, r };
}

/** comba del arco de p a q sobre el círculo de centro c, girando a la izquierda (s = 1) o a la derecha (s = −1) */
function combaEntre(c: P, p: P, q: P, s: number): number {
  const a0 = Math.atan2(p.y - c.y, p.x - c.x), a1 = Math.atan2(q.y - c.y, q.x - c.x);
  let th = s > 0 ? a1 - a0 : a0 - a1;
  while (th <= 1e-12) th += 2 * Math.PI;
  while (th > 2 * Math.PI) th -= 2 * Math.PI;
  return s * Math.tan(th / 4);
}

/**
 * acomoda el lado recto i (de v[i] a v[i+1]) como tangente entre el arco de antes (v[i−1] → v[i]) y el de después
 * (v[i+1] → v[i+2]). Cambia v; devuelve null si salió bien o el motivo si no se puede.
 */
export function tangenteEntreArcos(v: Vertice[], i: number): string | null {
  const n = v.length;
  if (n < 4) return 'El contorno tiene muy pocos vértices.';
  const im = (i - 1 + n) % n, i1 = (i + 1) % n, i2 = (i + 2) % n;
  if (Math.abs(v[i].b ?? 0) > 1e-9 || (v[i] as { c1?: unknown }).c1) return 'Ese tramo no es recto: elegí la recta que está entre los dos arcos.';
  const k1 = circuloDeArco(v[im], v[i], v[im].b ?? 0), k2 = circuloDeArco(v[i1], v[i2], v[i1].b ?? 0);
  if (!k1 || !k2) return 'La recta tiene que tener un arco de cada lado (antes y después).';
  const s1 = Math.sign(v[im].b!), s2 = Math.sign(v[i1].b!);
  const D = { x: k2.c.x - k1.c.x, y: k2.c.y - k1.c.y }, L = Math.hypot(D.x, D.y);
  if (L < 1e-9) return 'Los dos arcos son del mismo círculo: no hay una recta tangente entre ellos.';
  const k = (s2 * k2.r - s1 * k1.r) / L;
  if (Math.abs(k) > 1) return 'Los dos círculos se pisan: no hay una tangente con ese giro.';
  const u = { x: D.x / L, y: D.y / L }, uP = { x: -u.y, y: u.x }, w = Math.sqrt(1 - k * k);
  // la normal izquierda de la recta (la que tiene a los centros del lado que gira cada arco)
  const nn = { x: k * u.x + w * uP.x, y: k * u.y + w * uP.y };
  const T1 = { x: k1.c.x - s1 * k1.r * nn.x, y: k1.c.y - s1 * k1.r * nn.y }, T2 = { x: k2.c.x - s2 * k2.r * nn.x, y: k2.c.y - s2 * k2.r * nn.y };
  const r4 = (x: number) => +x.toFixed(4);
  const b1 = combaEntre(k1.c, v[im], T1, s1), b2 = combaEntre(k2.c, T2, v[i2], s2);
  v[im] = { ...v[im], b: +b1.toFixed(6) };
  v[i] = { x: r4(T1.x), y: r4(T1.y) };
  v[i1] = { x: r4(T2.x), y: r4(T2.y), b: +b2.toFixed(6) };
  return null;
}
