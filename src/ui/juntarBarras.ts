/**
 * El exoesqueleto en pocas mallas. Cada barra se arma como un cilindro suelto (con su nombre, su clase y su esfuerzo):
 * con miles de barras (el Citicorp tiene unas 1500) eso eran miles de llamadas de dibujo por cuadro. Acá se juntan las
 * barras del mismo material en una sola malla, sin las tapas de los cilindros (nunca se ven: las barras llegan a los
 * nudos), y cada barra sigue existiendo como «parte» de la malla (para exportar a SketchUp o Rhino, como la fachada) y
 * como dato (userData.barras: extremos, radio, clase, nombre y esfuerzo, para los planos del exo).
 */
import * as THREE from 'three';

export interface DatoBarra { a: { x: number; y: number; z: number }; b: { x: number; y: number; z: number }; r: number; clase: string; nombre: string; N?: number }

const claseDe = (nombre: string) => { const n = nombre.toLowerCase(); return n.startsWith('columna') ? 'columna' : n.startsWith('diagonal') ? 'diagonal' : n.startsWith('viga') ? 'viga' : n.startsWith('anillo') ? 'anillo' : 'barra'; };

/** junta las barras (mallas de cilindro) de «objs» por material; devuelve las mallas nuevas (las viejas se sacan del padre) */
export function juntarBarras(objs: THREE.Object3D[], padre: THREE.Object3D): THREE.Mesh[] {
  const porMat = new Map<THREE.Material, { pos: number[]; nor: number[]; partes: { ruta: string[]; ini: number; fin: number }[]; barras: DatoBarra[] }>();
  const sin = new Map<string, THREE.BufferGeometry>(), viejas = new Set<THREE.BufferGeometry>();
  objs.forEach(o => {
    const m = o as THREE.Mesh, g = m.geometry as THREE.CylinderGeometry | undefined;
    if (!m.isMesh || !g || g.type !== 'CylinderGeometry' || Array.isArray(m.material)) return;
    m.updateMatrixWorld(true);
    // el mismo cilindro, sin tapas y sin índice
    const pr = g.parameters, k = `${pr.radiusTop}|${pr.radiusBottom}|${pr.height}|${pr.radialSegments}`;
    let gs = sin.get(k); if (!gs) sin.set(k, (gs = new THREE.CylinderGeometry(pr.radiusTop, pr.radiusBottom, pr.height, pr.radialSegments, 1, true).toNonIndexed()));
    const pos = gs.getAttribute('position') as THREE.BufferAttribute, v = new THREE.Vector3();
    let e = porMat.get(m.material); if (!e) porMat.set(m.material, (e = { pos: [], nor: [], partes: [], barras: [] }));
    const ini = e.pos.length / 3;
    const nor = gs.getAttribute('normal') as THREE.BufferAttribute, nm = new THREE.Matrix3().getNormalMatrix(m.matrixWorld);
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld); e.pos.push(v.x, v.y, v.z); v.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize(); e.nor.push(v.x, v.y, v.z); }
    e.partes.push({ ruta: [...((m.userData.ruta as string[] | undefined) ?? []), m.name || 'Barra'], ini, fin: e.pos.length / 3 });
    const A = new THREE.Vector3(0, -pr.height / 2, 0).applyMatrix4(m.matrixWorld), B = new THREE.Vector3(0, pr.height / 2, 0).applyMatrix4(m.matrixWorld);
    const esc = new THREE.Vector3(); m.matrixWorld.decompose(new THREE.Vector3(), new THREE.Quaternion(), esc);
    e.barras.push({ a: { x: A.x, y: -A.z, z: A.y }, b: { x: B.x, y: -B.z, z: B.y }, r: pr.radiusTop * esc.x, clase: claseDe(m.name || ''), nombre: m.name, ...(typeof m.userData.N === 'number' ? { N: m.userData.N } : {}) });
    viejas.add(m.geometry); padre.remove(m);
  });
  sin.forEach(g => g.dispose()); viejas.forEach(g => g.dispose());
  const out: THREE.Mesh[] = [];
  porMat.forEach((e, mat) => {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(e.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(e.nor, 3)); g.computeBoundingSphere();
    const ms = new THREE.Mesh(g, mat);
    ms.name = 'Exoesqueleto'; ms.userData.partes = e.partes; ms.userData.barras = e.barras;
    padre.add(ms); out.push(ms);
  });
  return out;
}
