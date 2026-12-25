/**
 * La zona común: lo que está en la losa de todos los pisos (de planta baja para arriba). Un muro que va de la fundación
 * a la azotea y queda ahí adentro apoya en losa en toda su altura, aunque la torre gire o se achique. «Traer adentro»
 * corre lo que quedó afuera lo mínimo que hace falta. No cambia el cálculo: solo dónde se ponen las piezas.
 */
import { adentro, distanciaBorde } from './avisos';
import { interseccion } from './poligonos';
import { enPlanta, polilinea } from './perfil';
import { presenteEn, tipoDe, type Muro, type Proyecto } from './modelo';
import { plantaDeNivel, puntosSilueta, type Punto } from './silueta';

const memo = new Map<string, Punto[][]>();
/** los pedazos comunes a las losas de los niveles pedidos (sin «vale»: todos los de PB para arriba), del más grande al más chico */
export function zonaComun(p: Proyecto, vale: (z: number) => boolean = () => true): Punto[][] {
  const formas = [...new Set(p.niveles.map((n, i) => ({ n, i })).filter(({ n }) => n.cota >= -1e-6 && vale(n.cota)).map(({ i }) => JSON.stringify(plantaDeNivel(p, i).silueta)))];
  if (!formas.length) return [];
  const clave = formas.join('|'), ya = memo.get(clave); if (ya) return ya;
  const an = (s: string) => [[puntosSilueta(JSON.parse(s), 3).map(q => [q.x, q.y] as [number, number])]];
  const r = formas.length === 1 ? an(formas[0]) : interseccion(an(formas[0]), ...formas.slice(1).map(an));
  const ar = (q: Punto[]) => Math.abs(q.reduce((s, a, i) => { const b = q[(i + 1) % q.length]; return s + a.x * b.y - b.x * a.y; }, 0)) / 2;
  const out = (r ?? []).map(q => q[0].map(([x, y]) => ({ x, y }))).filter(q => ar(q) > 0.05).sort((a, b) => ar(b) - ar(a));
  if (memo.size > 60) memo.clear();
  memo.set(clave, out); return out;
}
/** el contorno del muro en planta, con puntos cada 25 cm */
function borde(m: Muro): Punto[] {
  const t = tipoDe(m), h = m.largo / 2;
  if (t === 'tubo-circ') return Array.from({ length: 24 }, (_, k) => ({ x: m.x + h * Math.cos((k * Math.PI) / 12), y: m.y + h * Math.sin((k * Math.PI) / 12) }));
  const ax = t === 'tubo-rect' || m.dir === 'X' ? h : m.espesor / 2, ay = t === 'tubo-rect' ? (m.ladoY ?? m.largo) / 2 : m.dir === 'X' ? m.espesor / 2 : h;
  const v = t === 'perfil' ? polilinea(enPlanta(m).v) : [{ x: m.x - ax, y: m.y - ay }, { x: m.x + ax, y: m.y - ay }, { x: m.x + ax, y: m.y + ay }, { x: m.x - ax, y: m.y + ay }];
  return v.flatMap((a, i) => { const b = v[(i + 1) % v.length], n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 0.25)); return Array.from({ length: n }, (_, k) => ({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n })); });
}
/** lo mínimo que hay que correr esos puntos para que entren en el polígono (null: no entran) */
function corrimiento(pts: Punto[], pol: Punto[]): Punto | null {
  let dx = 0, dy = 0;
  for (let k = 0; k < 200; k++) {
    let peor: Punto | null = null, dm = 5e-4;
    for (const q0 of pts) {
      const q = { x: q0.x + dx, y: q0.y + dy }; if (adentro(q, pol, 5e-4)) continue;
      const d = distanciaBorde(q, pol); if (d <= dm) continue;
      let cerca = pol[0], dc = Infinity;
      pol.forEach((a, i) => { const b = pol[(i + 1) % pol.length], ux = b.x - a.x, uy = b.y - a.y, l2 = ux * ux + uy * uy || 1, t = Math.max(0, Math.min(1, ((q.x - a.x) * ux + (q.y - a.y) * uy) / l2)), w = { x: a.x + t * ux, y: a.y + t * uy }, e = Math.hypot(w.x - q.x, w.y - q.y); if (e < dc) { dc = e; cerca = w; } });
      dm = d; peor = { x: cerca.x - q.x, y: cerca.y - q.y };
    }
    if (!peor) return { x: dx, y: dy };
    dx += peor.x; dy += peor.y;
  }
  return null;
}
export interface Traido { ids: string[]; dx: number; dy: number }
/**
 * Corre los muros pedidos para que queden adentro de la zona común a los pisos por donde pasan. Los que se mueven juntos
 * («juntos») se corren lo mismo. Devuelve cuánto se corrió, null si ya estaban adentro, o un error si no entran.
 */
export function traerAdentro(p: Proyecto, ids: string[]): Traido | { error: string } | null {
  const ms = p.muros.filter(m => ids.includes(m.id)); if (!ms.length) return null;
  const zT = Math.max(...p.niveles.map(n => n.cota)), zF = Math.min(...p.niveles.map(n => n.cota));
  const zona = zonaComun(p, z => ms.some(m => presenteEn(m, z, zF, zT)));
  if (!zona.length) return { error: 'Las losas de esos pisos no tienen ninguna zona en común.' };
  const pts = ms.flatMap(borde), d = zona.map(z => corrimiento(pts, z)).filter((q): q is Punto => !!q).sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y))[0];
  if (!d) return { error: `${ms.length > 1 ? 'Lo elegido no entra' : `${ms[0].id} no entra`} en la zona común a todos sus pisos: es más grande que ella. Achicalo o partilo por alturas.` };
  if (Math.hypot(d.x, d.y) < 2e-3) return null;
  // al milímetro, para el lado de adentro
  const mm = (v: number) => (Math.abs(v) < 1e-4 ? 0 : (Math.sign(v) * Math.ceil(Math.abs(v) * 1000)) / 1000), dx = mm(d.x), dy = mm(d.y);
  ms.forEach(m => { m.x = Math.round((m.x + dx) * 1000) / 1000; m.y = Math.round((m.y + dy) * 1000) / 1000; });
  return { ids: ms.map(m => m.id), dx, dy };
}
/** los muros que cambiaron de lugar o son nuevos respecto de «previo» */
export function movidosONuevos(previo: Proyecto, p: Proyecto): string[] {
  const v = new Map(previo.muros.map(m => [m.id, m]));
  return p.muros.filter(m => { const a = v.get(m.id); return !a || Math.hypot(a.x - m.x, a.y - m.y) > 1e-6; }).map(m => m.id);
}
