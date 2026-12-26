/** Las columnas en hélice de una torre, listas para el motor FEM (fem/columnasHelice.ts): nudos, secciones y pesos. */
import type { ColumnaHelice } from './fem/columnasHelice';
import { PE_HORMIGON } from './flexocompresion';
import { esInclinado, puntoQueGira, tramoGiro } from './giroMuro';
import { espesorEn, losasDeNivel, type Nivel, type Proyecto } from './modelo';
import { perfilDeMuro, principales, propiedades } from './perfil';

/** @param z cotas de las losas del modelo, sobre PB  @param q peso permanente de la losa de un nivel (t/m²)  @param sobre sobrecarga (t/m²) */
export function helicesDeProyecto(p: Proyecto, z: number[], zPB: number, q: (n: Nivel) => number, sobre: number): ColumnaHelice[] {
  return p.muros.filter(esInclinado).flatMap(m => {
    // de la losa donde nace (PB: empotrada) a la última que sostiene
    const nace = (m.zDesde ?? -Infinity) - zPB, hasta = (m.zHasta ?? Infinity) - zPB, ks = [-1, ...z.map((_, k) => k)].filter(k => (k < 0 ? 0 : z[k]) >= nace - 1e-6 && (k < 0 ? 0 : z[k]) <= hasta + 1e-6);
    if (ks.length < 2) return [];
    const nudos = ks.map(k => { const zk = k < 0 ? 0 : z[k]; const c = puntoQueGira(m, zk + zPB)({ x: m.x, y: m.y }); return { k, z: zk, x: c.x, y: c.y }; });
    const tramos = nudos.slice(1).map((b, i) => {
      const zm = (nudos[i].z + b.z) / 2 + zPB, pf = perfilDeMuro({ ...m, espesor: espesorEn(m, zm), gira: null }), pr = propiedades(pf), { J1, J2, ang } = principales(pr);
      // torsión propia: maciza A⁴ / (40 · Ip), Saint-Venant. En un tubo queda del lado flojo, y casi no participa
      return { A: pr.A, I1: J1, I2: J2, It: pr.A ** 4 / (40 * (J1 + J2)), ang: ((ang - 90 + (tramoGiro(m, zm)?.[1] ?? 0)) * Math.PI) / 180 };
    });
    // en cada losa: su parte del piso y la mitad de la columna de abajo y de la de arriba
    const propio = tramos.map((t, i) => t.A * PE_HORMIGON * (nudos[i + 1].z - nudos[i].z)), n = nudos.slice(1).map(x => p.niveles.find(v => Math.abs(v.cota - zPB - x.z) < 1e-6)!);
    return [{ nombre: m.id, nudos, tramos, PD: n.map((v, i) => q(v) * m.areaInf * losasDeNivel(v) + propio[i] / 2 + (propio[i + 1] ?? 0) / 2), PL: n.map(v => sobre * m.areaInf * losasDeNivel(v)) }];
  });
}
