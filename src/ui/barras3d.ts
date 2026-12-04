/**
 * Las barras del exoesqueleto como se dibujan en 3D, iguales en la vista 3D (vista3d.ts) y en el diseñador de la etapa 08
 * (exo3d.ts), para todas las fichas: caras planas, diagrid circular y malla sobre la fachada (pedido del usuario, 30/11:
 * «el display 3D no funciona de la misma manera en las distintas mallas»).
 *  - El grosor sale de la sección de cada barra (el lado del tubo), con un tope para que se vea en cualquier torre.
 *  - El color con esfuerzo: tracción en rojo y compresión en azul, más intenso cuanto mayor |N| (como en toda la app).
 */
import * as THREE from 'three';
import { estado } from './estado';
import { datosExo } from './exo';
import { radiosFachada, type DiagridCircular } from '../engine/diagridCircular';
import { seccionEn } from '../engine/exo';

export type ClaseDibujo = 'columna' | 'diagonal' | 'viga' | 'anillo';
const BASE: Record<ClaseDibujo, number> = { columna: 0.32, diagonal: 0.22, viga: 0.25, anillo: 0.22 };
/** radio del cilindro de una barra (m): el de su clase, escalado con el lado del tubo (0,4 m = 1) */
export function radioBarra(clase: ClaseDibujo, lado?: number | null): number {
  return BASE[clase] * Math.max(0.6, Math.min(2.2, (lado ?? 0.4) / 0.4));
}
/** el color de una barra con esfuerzo N (t) entre las de |N| hasta Nmax: del acero al rojo (tracción) o al azul (compresión) */
export function colorEsfuerzo(acero: THREE.Color, traccion: THREE.Color, compresion: THREE.Color, N: number, Nmax: number): THREE.Color {
  return acero.clone().lerp(N >= 0 ? traccion : compresion, 0.35 + 0.65 * Math.min(1, Math.abs(N) / Math.max(1e-9, Nmax)));
}

type P3 = { x: number; y: number; z: number };
const clave3 = (a: P3) => `${a.x.toFixed(4)},${a.y.toFixed(4)},${a.z.toFixed(3)}`;
export const claveTramo = (a: P3, b: P3) => `${clave3(a)}|${clave3(b)}`;

export interface BarraMalla3D {
  a: P3; b: P3; clase: ClaseDibujo;
  /** la barra entera de anillo a anillo (para sacarla o devolverla) */
  clave?: string;
  /** esfuerzo con el viento elegido (t); vacío en los anillos y las sacadas */
  N?: number;
  /** id de la barra en el cálculo (para sus controles) */
  id?: string;
  /** lado del tubo (m) */
  lado: number;
  quitada?: boolean;
}
/** la malla (ficha M) del viento elegido: sus barras en el espacio con su esfuerzo, y las sacadas a mano */
export function barrasMalla(dir: 'A' | 'B' = estado.dir): { barras: BarraMalla3D[]; Nmax: number; malas: Set<string> } | null {
  const d = datosExo(dir), g = d?.entrada.malla;
  if (!d || !g) return null;
  const esf = new Map(d.r.caras[0].esfuerzos.filter(e => e.p3).map(e => [claveTramo(e.p3!.a, e.p3!.b), e]));
  const malas = new Set(d.r.controles.filter(x => x.estado !== 'verifica').map(x => x.id));
  const def = d.def;
  const lado = (clase: ClaseDibujo, z: number) => seccionEn(def, clase === 'anillo' ? 'viga' : clase, z).b;
  const barras: BarraMalla3D[] = g.barras.map(b => {
    const a3 = g.nudos[b.a], b3 = g.nudos[b.b], e = b.clase === 'anillo' ? undefined : esf.get(claveTramo(a3, b3));
    return { a: a3, b: b3, clase: b.clase, clave: b.clave, N: e?.N, id: e?.id, lado: lado(b.clase, (a3.z + b3.z) / 2) };
  });
  (g.quitadas ?? []).forEach(b => { const a3 = g.nudos[b.a], b3 = g.nudos[b.b]; barras.push({ a: a3, b: b3, clase: b.clase, clave: b.clave, lado: lado(b.clase, (a3.z + b3.z) / 2), quitada: true }); });
  const Nmax = Math.max(1e-9, ...barras.map(b => Math.abs(b.N ?? 0)));
  return { barras, Nmax, malas };
}

/**
 * diagrid circular (ficha A sobre una fachada redonda): el esfuerzo de cada diagonal como un tubo de n barras con el
 * momento que toma el exo a esa altura (tracción del lado del viento, compresión del otro) más el peso de las losas que
 * apoyan en él. Es la lectura del cálculo con caras planas, repartida en la vuelta.
 */
export function esfuerzosCircular(dc: DiagridCircular): { N: number[]; Nmax: number } {
  const d = datosExo(estado.dir), def = estado.proyecto.exo!;
  const interp = (vs: number[], zs: number[], z: number) => { const k = zs.findIndex(q => q >= z - 1e-9); return k <= 0 ? vs[Math.max(0, k)] ?? 0 : vs[k - 1] + ((vs[k] - vs[k - 1]) * (z - zs[k - 1])) / (zs[k] - zs[k - 1] || 1); };
  const Mexo = (z: number) => (d ? interp(d.r.Msin.map((m, k) => m - d.r.Mtab[k]), d.r.zs, z) : 0);
  const franja = def.losas?.franja ?? 0, q = (def.losas?.qD ?? 0.7) + 0.5 * (def.losas?.qL ?? 0.2);
  const radioEn = radiosFachada(estado.proyecto);
  const pesos = estado.proyecto.niveles.filter(n => n.cota > 0).map(n => { const R = radioEn(n.cota); return { z: n.cota, P: franja > 0 ? Math.PI * (R * R - Math.max(0, R - franja) ** 2) * q : 0 }; });
  const G = (z: number) => pesos.filter(x => x.z > z + 1e-6).reduce((a, x) => a + x.P, 0);
  let Nmax = 1e-9;
  const N = dc.barras.map(b => {
    if (b.clase !== 'diagonal') return 0;
    const zm = (b.a.z + b.b.z) / 2, R = radioEn(zm) || 1, L = Math.hypot(b.b.x - b.a.x, b.b.y - b.a.y, b.b.z - b.a.z), sen = Math.abs(b.b.z - b.a.z) / (L || 1);
    // viento A hacia +y: del lado y < 0 tracciona; viento B hacia +x: del lado x < 0
    const s = estado.dir === 'A' ? -Math.sin(b.th) : -Math.cos(b.th);
    const n = ((Mexo(zm) * s) / (dc.n * R) - G(zm) / (2 * dc.n)) / (sen || 1);
    Nmax = Math.max(Nmax, Math.abs(n));
    return n;
  });
  return { N, Nmax };
}

/** un cilindro de a a b (en coordenadas de la planta: x, y y la cota z) */
export function cilindro(a: P3, b: P3, r: number, mat: THREE.Material, lados = 8): THREE.Mesh | null {
  const A = new THREE.Vector3(a.x, a.z, -a.y), B = new THREE.Vector3(b.x, b.z, -b.y), L = A.distanceTo(B);
  if (L < 1e-6) return null;
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, L, lados), mat);
  m.position.copy(A.clone().add(B).multiplyScalar(0.5));
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
  return m;
}
