/**
 * Los perfiles horizontales de la carpintería (travesaños, remates contra las losas) llegan tramo por tramo, uno por
 * módulo de la panelería: en una cara recta de 32 m son 21 perfiles en hilera, cada uno con sus caras. Acá se funden
 * los tramos horizontales consecutivos que siguen la misma recta (a la misma altura, uno empieza donde termina el otro)
 * en un solo perfil: el mismo dibujo con muchísimas menos caras.
 */
type P3 = { x: number; y: number; z?: number };

const misma = (a: P3, b: P3, tol = 1e-4) => Math.abs(a.x - b.x) < tol && Math.abs(a.y - b.y) < tol && Math.abs((a.z ?? 0) - (b.z ?? 0)) < tol;
const alineados = (a: P3, b: P3, c: P3) => {
  const ux = b.x - a.x, uy = b.y - a.y, vx = c.x - b.x, vy = c.y - b.y, la = Math.hypot(ux, uy), lb = Math.hypot(vx, vy);
  if (la < 1e-9 || lb < 1e-9) return false;
  return Math.abs(ux * vy - uy * vx) / (la * lb) < 1e-4 && ux * vx + uy * vy > 0;
};

/** funde los tramos [a, b, ...extra] horizontales y en línea; los demás (verticales, inclinados) quedan como están */
export function fundirTramos<T extends [P3, P3, ...unknown[]]>(ts: T[], misma2: (x: T, y: T) => boolean = () => true): T[] {
  const out: T[] = [];
  for (const t of ts) {
    const [a, b] = t, horiz = Math.abs((a.z ?? 0) - (b.z ?? 0)) < 1e-6;
    const u = out[out.length - 1];
    if (horiz && u && Math.abs((u[0].z ?? 0) - (u[1].z ?? 0)) < 1e-6 && misma(u[1], a) && alineados(u[0], u[1], b) && misma2(u, t)) { u[1] = b; continue; }
    out.push([...t] as T);
  }
  // (el último y el primero de un anillo cerrado también pueden seguir la misma recta)
  if (out.length > 1) {
    const f = out[0], l = out[out.length - 1];
    if (Math.abs((f[0].z ?? 0) - (f[1].z ?? 0)) < 1e-6 && Math.abs((l[0].z ?? 0) - (l[1].z ?? 0)) < 1e-6 && misma(l[1], f[0]) && alineados(l[0], l[1], f[1]) && misma2(l, f)) { f[0] = l[0]; out.pop(); }
  }
  return out;
}
