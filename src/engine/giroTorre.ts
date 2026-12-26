/**
 * Cuánto gira y cambia de tamaño la losa de cada piso respecto de la losa base, según el perfil de la torre
 * (perfil_torre.ts). Lo usan los muros que giran con la losa (giraLosa.ts) y las vigas del entrepiso.
 */
import type { Proyecto } from './modelo';
import { puntoQueGira, type TramoGiro } from './giroMuro';
import { nivelBase, valorPerfil } from './perfil_torre';
import { cajaSilueta, plantaDeNivel, type Vertice } from './silueta';

const r = (v: number, d: number) => +v.toFixed(d);
type P = { x: number; y: number };

/** los tramos de la torre: el centro de la losa base y, en cada nivel de arriba, el ángulo y los factores del perfil */
export function tramosGiro(p: Proyecto): { cx: number; cy: number; tramos: TramoGiro[]; z0: number } {
  const nada = { cx: 0, cy: 0, tramos: [] as TramoGiro[], z0: 0 }, pf = p.perfilTorre;
  if (!pf || pf.aplica === 'medidas' || !pf.puntos.length) return nada;
  const ib = nivelBase(p, pf); if (ib < 1) return nada;
  const z0 = p.niveles[ib].cota, z1 = p.niveles[0].cota; if (z1 <= z0 + 1e-6) return nada;
  const c = cajaSilueta(plantaDeNivel(p, ib).silueta as Vertice[]), tramos: TramoGiro[] = [];
  let algo = false;
  for (let i = ib - 1; i >= 0; i--) {
    const z = p.niveles[i].cota, v = valorPerfil(pf, (z - z0) / (z1 - z0));
    if (!(v.fx > 0.02 && v.fy > 0.02)) continue;
    const ang = r(v.giro, 5), kx = r(v.fx, 5), ky = r(v.fy, 5);
    if (Math.abs(ang) > 1e-6 || Math.abs(kx - 1) > 1e-6 || Math.abs(ky - 1) > 1e-6) algo = true;
    tramos.push(ky !== kx ? [z, ang, kx, ky] : kx !== 1 ? [z, ang, kx] : [z, ang]);
  }
  return algo ? { cx: r(c.cx, 4), cy: r(c.cy, 4), tramos, z0 } : nada;
}
/** a dónde va un punto de la losa de cota zr en la losa de cota z (null: la torre no gira ni cambia de tamaño) */
export function pasoEntreLosas(p: Proyecto, zr: number, z: number): ((q: P) => P) | null {
  const t = tramosGiro(p); if (!t.tramos.length) return null;
  const f = (x: number, y: number, zz: number) => puntoQueGira({ x, y, gira: t }, zz)({ x, y });
  const tr = t.tramos.filter(q => q[0] <= zr + 1e-6).pop(), a = -((tr?.[1] ?? 0) * Math.PI) / 180, kx = tr?.[2] ?? 1, ky = tr?.[3] ?? kx;
  return q => {
    const ux = q.x - t.cx, uy = q.y - t.cy;         // primero, a la losa base (al revés: desgirar y desescalar); después, a la otra
    return f(t.cx + (ux * Math.cos(a) - uy * Math.sin(a)) / kx, t.cy + (ux * Math.sin(a) + uy * Math.cos(a)) / ky, z);
  };
}
