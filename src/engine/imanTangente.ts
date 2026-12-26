/**
 * Imán tangente y perpendicular (pedido del usuario, 25/12): al dibujar un tramo recto desde un punto fijo, el otro
 * extremo se pega a donde el tramo toca una curva sin cortarla, o a donde le llega a 90°. Si el punto fijo ya está sobre
 * una curva, también se ofrece salir tangente o perpendicular a ella.
 */
import type { Proyecto } from './modelo';
import type { Punto, Vertice } from './silueta';
import { ejeDeMuro } from './juntas';
import { recetaEnPlanta } from './muroCamino';
import { cadenas, curvasDePlanta, direccionTramo, masCercano, puntoTramo, type Curva } from './tangencias';

export type TipoIman = 'tangente' | 'perpendicular' | 'sale tangente' | 'sale perpendicular';
export interface ImanTangente { p: Punto; tipo: TipoIman; curva: Curva; /** dirección de la curva en el contacto */ dir: Punto; /** el contacto (en las que salen, el punto fijo) */ en: Punto; d: number }

/** las curvas a las que se pega: las de la planta, con los muros rectos y curvos por su eje (así el muro nuevo llega al eje) */
export function curvasParaIman(p: Proyecto, i: number, o: { muros?: Proyecto['muros']; guias?: boolean; caminos?: boolean; /** los muros por sus caras */ caras?: boolean } = {}): Curva[] {
  if (o.caras) return curvasDePlanta(p, i, o);
  const ms = o.muros ?? p.muros, resto: Proyecto['muros'] = [], ejes: Curva[] = [];
  ms.forEach(m => {
    const r = recetaEnPlanta(m), e = r ? null : ejeDeMuro(m), nombre = `el muro ${m.id}`;
    if (r) ejes.push(...cadenas(r.v as Vertice[], r.cerrado, `e:${m.id}`, nombre, 'muro'));
    else if (e) ejes.push(...cadenas([{ x: e.a.x, y: e.a.y }, { x: e.b.x, y: e.b.y }], false, `e:${m.id}`, nombre, 'muro'));
    else resto.push(m);
  });
  return [...curvasDePlanta(p, i, { ...o, muros: resto }), ...ejes];
}

const r4 = (v: number) => Math.round(v * 1e4) / 1e4 + 0;
/** el contacto más cercano al cursor q, para un tramo que sale de u; null si no hay ninguno a menos de tol */
export function imanTangente(curvas: Curva[], u: Punto, q: Punto, tol: number, ofrece: (t: TipoIman) => boolean = () => true): ImanTangente | null {
  let m: ImanTangente | null = null;
  const prueba = (c: ImanTangente) => { if (ofrece(c.tipo) && c.d <= tol && Math.hypot(c.p.x - u.x, c.p.y - u.y) > 0.05 && (!m || c.d < m.d - 1e-9)) m = c; };
  for (const c of curvas) {
    const en = masCercano(c, u), sobre = en.d < 0.006, cerca = masCercano(c, q);
    if (sobre) {
      const t = direccionTramo(c.tramos[en.tramo], en.t), recta = c.tramos[en.tramo].k === 'recta';
      (['sale tangente', 'sale perpendicular'] as const).forEach((tipo, k) => {
        if (recta && k === 0) return;                                // salir a lo largo de un lado recto ya lo dan las alineaciones
        const w = k ? { x: -t.y, y: t.x } : t, s = (q.x - u.x) * w.x + (q.y - u.y) * w.y, p = { x: r4(u.x + w.x * s), y: r4(u.y + w.y * s) };
        // (con menos alcance: vale en toda la línea, y no tiene que ganarle a un contacto)
        prueba({ p, tipo, curva: c, dir: t, en: u, d: Math.hypot(p.x - q.x, p.y - q.y) * 1.6 });
      });
    }
    if (cerca.d > tol) continue;
    c.tramos.forEach(T => {
      const f = (t: number, k: 0 | 1) => { const p = puntoTramo(T, t), d = direccionTramo(T, t), dx = p.x - u.x, dy = p.y - u.y, L = Math.hypot(dx, dy) || 1; return k ? (dx * d.x + dy * d.y) / L : (dx * d.y - dy * d.x) / L; };
      const N = T.k === 'recta' ? (T.inf ? 60 : 2) : 48;
      for (const k of [0, 1] as const) {
        if (T.k === 'recta' && k === 0) continue;
        let t0 = 0, f0 = f(0, k);
        for (let j = 1; j <= N; j++) {
          const t1 = j / N, f1 = f(t1, k);
          if (f0 === 0 || f0 * f1 < 0) {
            let a = t0, b = t1, fa = f0;
            for (let z = 0; z < 48 && fa !== 0; z++) { const mm = (a + b) / 2, fm = f(mm, k); if (fa * fm <= 0) b = mm; else { a = mm; fa = fm; } }
            const t = fa === 0 ? a : (a + b) / 2, p = puntoTramo(T, t);
            if (Math.abs(f(t, k)) < 1e-6 && !(sobre && Math.hypot(p.x - u.x, p.y - u.y) < 0.05)) prueba({ p: { x: r4(p.x), y: r4(p.y) }, tipo: k ? 'perpendicular' : 'tangente', curva: c, dir: direccionTramo(T, t), en: p, d: Math.hypot(p.x - q.x, p.y - q.y) });
          }
          t0 = t1; f0 = f1;
        }
        if (f0 === 0) { const p = puntoTramo(T, 1); prueba({ p: { x: r4(p.x), y: r4(p.y) }, tipo: k ? 'perpendicular' : 'tangente', curva: c, dir: direccionTramo(T, 1), en: p, d: Math.hypot(p.x - q.x, p.y - q.y) }); }
      }
    });
  }
  return m;
}
const a = (n: string) => (n.startsWith('el ') ? `al ${n.slice(3)}` : `a ${n}`);
export const rotuloIman = (m: ImanTangente) => `${m.tipo.includes('perp') ? '⊥' : '⌒'} ${m.tipo} ${a(m.curva.nombre)}`;
