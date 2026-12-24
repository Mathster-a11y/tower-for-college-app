import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { camaraAxonometrica, recortarTri } from './lineas3d';

describe('dibujos 3D en líneas', () => {
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  it('un plano recorta un triángulo: entero, nada, uno o dos pedazos', () => {
    const t = [V(0, 0, 0), V(2, 0, 0), V(0, 2, 0)];
    expect(recortarTri(t, new THREE.Plane(V(0, 1, 0), 1))).toHaveLength(1);       // y ≥ −1: entero
    expect(recortarTri(t, new THREE.Plane(V(0, 1, 0), -3))).toHaveLength(0);      // y ≥ 3: nada
    expect(recortarTri(t, new THREE.Plane(V(0, -1, 0), 1))).toHaveLength(2);      // y ≤ 1: un trapecio en dos
    const arriba = recortarTri(t, new THREE.Plane(V(0, 1, 0), -1));               // y ≥ 1: la punta
    expect(arriba).toHaveLength(1);
    arriba[0].forEach(p => expect(p.y).toBeGreaterThanOrEqual(1 - 1e-9));
  });
  it('la axonometría es isométrica: los tres ejes se ven del mismo largo', () => {
    const cam = camaraAxonometrica(new THREE.Box3(V(-10, 0, -10), V(10, 20, 10)), 'SO');
    cam.updateMatrixWorld(true);
    const m = new THREE.Matrix4().copy(cam.matrixWorldInverse);
    const largo = (v: THREE.Vector3) => { const q = v.clone().transformDirection(m).multiplyScalar(1); const w = v.clone().applyMatrix4(new THREE.Matrix4().extractRotation(m)); return Math.hypot(w.x, w.y) || q.length(); };
    const [a, b, c] = [V(1, 0, 0), V(0, 1, 0), V(0, 0, 1)].map(largo);
    expect(a).toBeCloseTo(b, 6); expect(b).toBeCloseTo(c, 6);
  });
});
