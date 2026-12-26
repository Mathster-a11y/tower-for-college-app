/**
 * El entrepiso en el 3D (engine/entrepiso.ts): vigas y ábacos como prismas, capiteles como troncos con la forma de su
 * columna (cono, pirámide de 4 lados o de n lados con el mismo giro), en cada nivel con losa donde están.
 *
 * Una malla por clase (vigas, ábacos, capiteles) con sus «partes» (cada elemento en cada piso), como la fachada: la
 * vista dibuja pocas mallas y, al exportar a SketchUp, cada parte es un grupo («Entrepiso → Vigas → V1 · piso 12»).
 * Coordenadas de three: (x, z, −y), con el corrimiento de cada nivel (torre con perfil).
 */
import * as THREE from 'three';
import { suavizar } from './suave3d';
import type { Proyecto } from '../engine/modelo';
import { esColumna, formaColumna } from '../engine/renumerar';
import { espesorLosaEn } from '../engine/losasTipo';
import {
  abacoDe, abacosDe, agrandar, capitelesDe, centroColumna, columnaLlegaA, contornoForma, contornoViga, cotasAbaco, cotasCapitel, cotasViga, enLaColumna, vigasEn,
  enCota, formaAbaco, nombresEntrepiso, vigasDe, type Punto,
} from '../engine/entrepiso';

type Parte = { ruta: string[]; ini: number; fin: number };
interface Armado { pos: number[]; lin: number[]; partes: Parte[] }
const nuevo = (): Armado => ({ pos: [], lin: [], partes: [] });

/**
 * un tronco entre el contorno «abajo» (en z0) y el contorno «arriba» (en z1), de la misma cantidad de vértices (un
 * prisma si son iguales); contornos convexos (rectángulos, polígonos regulares, círculos)
 */
/**
 * un tronco entre dos contornos de igual cantidad de vértices. Con «tira», el contorno es el de una viga (curva o
 * recta): el borde izquierdo y el derecho de vuelta; las tapas se arman de a pares de puntos (el abanico desde un
 * vértice solo sirve para contornos convexos, y un arco no lo es).
 */
function tronco(a: Armado, abajo: Punto[], arriba: Punto[], z0: number, z1: number, d: Punto, ruta: string[], tira = false) {
  const ini = a.pos.length / 3, n = abajo.length;
  const v = (q: Punto, z: number) => [q.x + d.x, z, -(q.y + d.y)];
  // sentido antihorario visto desde arriba (las caras hacia afuera)
  const area = abajo.reduce((s, p, i) => { const q = abajo[(i + 1) % n]; return s + p.x * q.y - q.x * p.y; }, 0);
  const A = area >= 0 ? abajo : [...abajo].reverse(), B = area >= 0 ? arriba : [...arriba].reverse();
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    a.pos.push(...v(A[i], z0), ...v(A[j], z0), ...v(B[j], z1), ...v(A[i], z0), ...v(B[j], z1), ...v(B[i], z1));
  }
  if (tira) {
    for (let i = 0; i + 1 < n / 2; i++) {
      const j = n - 1 - i;   // el punto de enfrente
      a.pos.push(...v(B[i], z1), ...v(B[i + 1], z1), ...v(B[j - 1], z1), ...v(B[i], z1), ...v(B[j - 1], z1), ...v(B[j], z1));   // arriba
      a.pos.push(...v(A[i], z0), ...v(A[j - 1], z0), ...v(A[i + 1], z0), ...v(A[i], z0), ...v(A[j], z0), ...v(A[j - 1], z0));   // abajo
    }
  } else for (let i = 1; i + 1 < n; i++) {
    a.pos.push(...v(B[0], z1), ...v(B[i], z1), ...v(B[i + 1], z1));          // tapa de arriba
    a.pos.push(...v(A[0], z0), ...v(A[i + 1], z0), ...v(A[i], z0));          // tapa de abajo
  }
  // aristas: los dos contornos y, si tiene pocos lados, las verticales (o inclinadas)
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    a.lin.push(...v(A[i], z0), ...v(A[j], z0), ...v(B[i], z1), ...v(B[j], z1));
    if (tira ? i === 0 || i === n / 2 - 1 || i === n / 2 || i === n - 1 : n <= 12) a.lin.push(...v(A[i], z0), ...v(B[i], z1));
  }
  a.partes.push({ ruta, ini, fin: a.pos.length / 3 });
}

/** las mallas del entrepiso, listas para agregar al grupo (vacío si no hay entrepiso) */
export function mallasEntrepiso(p: Proyecto, colorHormigon: number, colorTinta: number): { obj: THREE.Object3D; nombre: string }[] {
  const vigas = nuevo(), abacos = nuevo(), capiteles = nuevo();
  if (!vigasDe(p).length && !abacosDe(p).length && !capitelesDe(p).length) return [];
  const nom = nombresEntrepiso(p), cols = new Map(p.muros.filter(esColumna).map(m => [m.id, m]));
  p.niveles.forEach(n => {
    if (n.sinLosa) return;
    const z = n.cota, e = espesorLosaEn(p, z), d = { x: n.dx ?? 0, y: n.dy ?? 0 }, piso = `piso ${n.nombre}`;
    vigasEn(p, z).forEach(v => {
      const [z0, z1] = cotasViga(v, z, e), c = contornoViga(v);
      tronco(vigas, c, c, z0, z1, d, ['Entrepiso', 'Vigas', `${nom.get(v.id)} · ${piso}`], true);
    });
    abacosDe(p).forEach(ab => {
      const m = cols.get(ab.columna);
      if (!m || !enCota(ab, z) || !columnaLlegaA(m, z)) return;
      const c = centroColumna(m), pol = enLaColumna(m, z, contornoForma(formaAbaco(ab, formaColumna(m)), c.x, c.y)), [z0, z1] = cotasAbaco(ab, z, e);
      tronco(abacos, pol, pol, z0, z1, d, ['Entrepiso', 'Ábacos', `${nom.get(ab.id)} · ${piso}`]);
    });
    capitelesDe(p).forEach(k => {
      const m = cols.get(k.columna), fc = m ? formaColumna(m) : null;
      if (!m || !fc || !enCota(k, z) || !columnaLlegaA(m, z)) return;
      const c = centroColumna(m), [z0, z1] = cotasCapitel(k, z, e, abacoDe(p, m.id, z));
      // la misma cantidad de vértices abajo y arriba: el círculo con 32 lados en los dos
      tronco(capiteles, enLaColumna(m, z, contornoForma(fc, c.x, c.y)), enLaColumna(m, z, contornoForma(agrandar(fc, k.vuelo), c.x, c.y)), z0, z1, d, ['Entrepiso', 'Capiteles', `${nom.get(k.id)} · ${piso}`]);
    });
  });
  const out: { obj: THREE.Object3D; nombre: string }[] = [];
  const mat = new THREE.MeshStandardMaterial({ color: colorHormigon, roughness: 0.85, side: THREE.DoubleSide });
  const matL = new THREE.LineBasicMaterial({ color: colorTinta, transparent: true, opacity: 0.55 });
  ([[vigas, 'Vigas'], [abacos, 'Ábacos'], [capiteles, 'Capiteles']] as const).forEach(([a, nombre]) => {
    if (!a.pos.length) return;
    const g = suavizar((() => { const g0 = new THREE.BufferGeometry(); g0.setAttribute('position', new THREE.Float32BufferAttribute(a.pos, 3)); return g0; })());
    const ms = new THREE.Mesh(g, mat); ms.userData.partes = a.partes; ms.userData.ruta = ['Entrepiso', nombre];
    out.push({ obj: ms, nombre });
    const gl = new THREE.BufferGeometry(); gl.setAttribute('position', new THREE.Float32BufferAttribute(a.lin, 3));
    out.push({ obj: new THREE.LineSegments(gl, matL), nombre: `${nombre} (aristas)` });
  });
  return out;
}
