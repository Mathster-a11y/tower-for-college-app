/**
 * La losa con sus huecos, lista para dibujar en 3D. Un hueco que cruza el borde no es un agujero sino una entrada en el
 * contorno: se resta de la losa (que puede quedar en más de una pieza). Dibujado como agujero dejaba un marco flotando
 * afuera de la losa, algo fácil de provocar en una planta curva o en una torre retorcida, donde el borde se corre de
 * piso en piso y el hueco no.
 */
import { diferencia } from './poligonos';
import { adentro, distanciaBorde } from './avisos';
import type { Punto } from './silueta';

/** ¿el hueco cruza el contorno o lo toca? se mira cada 25 cm de su borde: en una planta cóncava no alcanzan los vértices */
export function huecoSale(contorno: Punto[], hueco: Punto[]): boolean {
  return hueco.some((a, i) => {
    const b = hueco[(i + 1) % hueco.length], n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 0.25));
    return Array.from({ length: n }, (_, k) => ({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n })).some(q => !adentro(q, contorno, -1) || distanciaBorde(q, contorno) < 0.01);
  });
}

/** las piezas de losa que quedan: contorno y huecos de cada una */
export function losaConHuecos(contorno: Punto[], huecos: Punto[][]): { v: Punto[]; huecos: Punto[][] }[] {
  if (!huecos.some(h => huecoSale(contorno, h))) return [{ v: contorno, huecos }];
  const anillo = (v: Punto[]) => v.map(q => [q.x, q.y] as [number, number]);
  const r = diferencia([anillo(contorno)], ...huecos.map(h => [anillo(h)]));
  if (!r) return [{ v: contorno, huecos: huecos.filter(h => !huecoSale(contorno, h)) }];
  const sinCierre = (a: [number, number][]) => a.slice(0, -1).map(([x, y]) => ({ x, y }));
  return r.map(([ext, ...hs]) => ({ v: sinCierre(ext), huecos: hs.map(sinCierre) })).filter(q => q.v.length >= 3);
}
