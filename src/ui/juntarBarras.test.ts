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
