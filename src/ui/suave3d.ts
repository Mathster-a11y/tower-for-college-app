/**
 * Normales suaves para las mallas armadas a mano (fachada, barandas, techo, vigas): donde la superficie dobla menos que
 * el ángulo (una curva partida en tramos chicos) la luz pasa pareja y la curva se ve curva; donde dobla más (una
 * esquina, una arista viva) queda la arista. Sin esto cada tramo de una curva se veía como una cara plana.
 */
import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export function suavizar(g: THREE.BufferGeometry, grados = 30): THREE.BufferGeometry {
  if (!g.getAttribute('position') || g.getAttribute('position').count < 3) { g.computeVertexNormals(); return g; }
  const s = toCreasedNormals(g, (grados * Math.PI) / 180);
  g.dispose();
  return s;
}
