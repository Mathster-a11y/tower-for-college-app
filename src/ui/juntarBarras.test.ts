import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { juntarBarras } from './juntarBarras';
import { fundirTramos } from './fundirTramos';

describe('el 3D en pocas mallas', () => {
  it('junta las barras por material, sin tapas, y guarda cada barra como parte y como dato', () => {
    const g = new THREE.Group(), m1 = new THREE.MeshStandardMaterial(), m2 = new THREE.MeshStandardMaterial(), geo = new THREE.CylinderGeometry(0.2, 0.2, 1, 8);
    const barra = (x: number, mat: THREE.Material, nombre: string, N?: number) => { const b = new THREE.Mesh(geo, mat); b.position.set(x, 2, 0); b.scale.y = 4; b.name = nombre; b.userData.ruta = ['Columnas']; if (N !== undefined) b.userData.N = N; g.add(b); return b; };
    const bs = [barra(0, m1, 'Columna 1', 10), barra(3, m1, 'Columna 2', -5), barra(6, m2, 'Diagonal 1')];
    const ms = juntarBarras(bs, g);
    expect(ms).toHaveLength(2);
    expect(g.children).toHaveLength(2);
    const a = ms.find(m => m.material === m1)!;
    // tubo cuadrado: 4 caras × 2 triángulos × 3 vértices por barra, sin tapas; el lado, el diámetro que tenía (0,4)
    expect(a.geometry.getAttribute('position').count).toBe(2 * 4 * 2 * 3);
    a.geometry.computeBoundingBox(); const bb = a.geometry.boundingBox!;
    expect(bb.max.z - bb.min.z).toBeCloseTo(0.4, 5);
    expect(a.userData.partes.map((p: { ruta: string[] }) => p.ruta.join('/'))).toEqual(['Columnas/Columna 1', 'Columnas/Columna 2']);
    const d = a.userData.barras[0];
    expect(d.clase).toBe('columna'); expect(d.N).toBe(10);
    expect(d.a.z).toBeCloseTo(0, 6); expect(d.b.z).toBeCloseTo(4, 6); expect(d.r).toBeCloseTo(0.2, 6);
  });
  it('funde los tramos horizontales en línea y deja los quiebres y los verticales', () => {
    const t = (x0: number, y0: number, x1: number, y1: number, z = 3): [{ x: number; y: number; z: number }, { x: number; y: number; z: number }] => [{ x: x0, y: y0, z }, { x: x1, y: y1, z }];
    // un rectángulo de 3 × 2 partido en tramos de 1 m: 10 tramos → 4 lados
    const r = [t(0, 0, 1, 0), t(1, 0, 2, 0), t(2, 0, 3, 0), t(3, 0, 3, 1), t(3, 1, 3, 2), t(3, 2, 2, 2), t(2, 2, 1, 2), t(1, 2, 0, 2), t(0, 2, 0, 1), t(0, 1, 0, 0)];
    expect(fundirTramos(r)).toHaveLength(4);
    // un montante (vertical) no se funde
    const v: [{ x: number; y: number; z: number }, { x: number; y: number; z: number }][] = [[{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 3 }], [{ x: 0, y: 0, z: 3 }, { x: 0, y: 0, z: 6 }]];
    expect(fundirTramos(v)).toHaveLength(2);
  });
});

import { normalFachada } from './juntarBarras';
describe('los tubos alineados con la fachada', () => {
  const c = new THREE.Vector3(0, 0, 0), V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  it('una diagonal o una viga de la cara x = 10: la normal es +x, aunque la barra no esté en el medio de la cara', () => {
    expect(normalFachada(V(10, 0, -8), V(10, 4, -4), c, true).toArray().map(v => +v.toFixed(6))).toEqual([1, 0, 0]);
    expect(normalFachada(V(10, 4, -8), V(10, 4, -2), c, true).toArray().map(v => +v.toFixed(6))).toEqual([1, 0, 0]);
  });
  it('una columna fuera del medio de su cara y la de una esquina: con los ejes de la planta', () => {
    expect(normalFachada(V(10, 0, -7), V(10, 4, -7), c, true).toArray().map(v => +v.toFixed(6))).toEqual([1, 0, 0]);
    const esq = normalFachada(V(10, 0, 10), V(10, 4, 10), c, true);
    expect(Math.abs(esq.x) === 1 || Math.abs(esq.z) === 1).toBe(true);
  });
  it('en una torre curva, la columna mira hacia afuera desde el centro', () => {
    const n = normalFachada(V(7, 0, 7), V(7, 4, 7), c, false);
    expect(n.x).toBeCloseTo(Math.SQRT1_2, 6); expect(n.z).toBeCloseTo(Math.SQRT1_2, 6);
  });
});
