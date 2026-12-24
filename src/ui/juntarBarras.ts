/**
 * El exoesqueleto en pocas mallas, con su perfil: un tubo cuadrado (la sección del cálculo es un cajón de lado b, ver
 * propsSeccion en exo.ts), con una cara paralela a la fachada. Cada barra se arma como un cilindro suelto (con su nombre, su clase y su esfuerzo):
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
  const viejas = new Set<THREE.BufferGeometry>();
  // el centro de la torre (en planta): las caras de los tubos miran hacia afuera desde ahí
  const caja = new THREE.Box3(); objs.forEach(o => { if ((o as THREE.Mesh).isMesh) caja.expandByObject(o); });
  const centro = caja.isEmpty() ? new THREE.Vector3() : caja.getCenter(new THREE.Vector3());
  // ¿torre de caras rectas con los ejes? (las barras que no son verticales corren a lo largo de x o de z)
  let ortogonal = true;
  objs.forEach(o => { const m = o as THREE.Mesh, g = m.geometry as THREE.CylinderGeometry | undefined; if (!ortogonal || !m.isMesh || g?.type !== 'CylinderGeometry') return; m.updateMatrixWorld(true);
    const A = new THREE.Vector3(0, -g.parameters.height / 2, 0).applyMatrix4(m.matrixWorld), B = new THREE.Vector3(0, g.parameters.height / 2, 0).applyMatrix4(m.matrixWorld), d = B.sub(A);
    const h = Math.hypot(d.x, d.z); if (h > 0.05 * d.length() && Math.min(Math.abs(d.x), Math.abs(d.z)) > 0.05 * h) ortogonal = false; });
  objs.forEach(o => {
    const m = o as THREE.Mesh, g = m.geometry as THREE.CylinderGeometry | undefined;
    if (!m.isMesh || !g || g.type !== 'CylinderGeometry' || Array.isArray(m.material)) return;
    m.updateMatrixWorld(true);
    const pr = g.parameters;
    const A0 = new THREE.Vector3(0, -pr.height / 2, 0).applyMatrix4(m.matrixWorld), B0 = new THREE.Vector3(0, pr.height / 2, 0).applyMatrix4(m.matrixWorld);
    const esc0 = new THREE.Vector3(); m.matrixWorld.decompose(new THREE.Vector3(), new THREE.Quaternion(), esc0);
    let e = porMat.get(m.material); if (!e) porMat.set(m.material, (e = { pos: [], nor: [], partes: [], barras: [] }));
    const ini = e.pos.length / 3;
    tuboCuadrado(e.pos, e.nor, A0, B0, pr.radiusTop * esc0.x, centro, ortogonal);
    e.partes.push({ ruta: [...((m.userData.ruta as string[] | undefined) ?? []), m.name || 'Barra'], ini, fin: e.pos.length / 3 });
    e.barras.push({ a: { x: A0.x, y: -A0.z, z: A0.y }, b: { x: B0.x, y: -B0.z, z: B0.y }, r: pr.radiusTop * esc0.x, clase: claseDe(m.name || ''), nombre: m.name, ...(typeof m.userData.N === 'number' ? { N: m.userData.N } : {}) });
    viejas.add(m.geometry); padre.remove(m);
  });
  viejas.forEach(g => g.dispose());
  const out: THREE.Mesh[] = [];
  porMat.forEach((e, mat) => {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(e.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(e.nor, 3)); g.computeBoundingSphere();
    const ms = new THREE.Mesh(g, mat);
    ms.name = 'Exoesqueleto'; ms.userData.partes = e.partes; ms.userData.barras = e.barras;
    padre.add(ms); out.push(ms);
  });
  return out;
}

/**
 * Un tubo cuadrado de lado 2r de A a B (mundo del 3D, y arriba), sin tapas: cuatro caras planas (dos triángulos cada una)
 * con su normal. Una cara mira hacia afuera de la torre (la horizontal desde el centro, sin la parte a lo largo de la
 * barra), así el perfil queda paralelo a la fachada como en obra.
 */
/**
 * La normal de la fachada en una barra (horizontal, hacia afuera): una diagonal o una viga está en el plano de su cara,
 * que contiene la barra y la vertical, así que la normal es la horizontal perpendicular a la barra. Una columna no define
 * su cara: en una torre de caras rectas (ortogonal) va con los ejes de la planta (también en las esquinas), en una curva,
 * hacia afuera desde el centro.
 */
export function normalFachada(A: THREE.Vector3, B: THREE.Vector3, centro: THREE.Vector3, ortogonal: boolean): THREE.Vector3 {
  const d = B.clone().sub(A).normalize(), mid = A.clone().add(B).multiplyScalar(0.5), fuera = new THREE.Vector3(mid.x - centro.x, 0, mid.z - centro.z);
  const h = Math.hypot(d.x, d.z);
  let n: THREE.Vector3;
  if (h > 0.05) n = new THREE.Vector3(-d.z, 0, d.x).normalize();
  else if (ortogonal) n = Math.abs(fuera.x) >= Math.abs(fuera.z) ? new THREE.Vector3(Math.sign(fuera.x) || 1, 0, 0) : new THREE.Vector3(0, 0, Math.sign(fuera.z) || 1);
  else n = fuera.lengthSq() > 1e-9 ? fuera.clone().normalize() : new THREE.Vector3(1, 0, 0);
  if (n.dot(fuera) < 0) n.negate();
  return n;
}
export function tuboCuadrado(pos: number[], nor: number[], A: THREE.Vector3, B: THREE.Vector3, r: number, centro: THREE.Vector3, ortogonal = true) {
  const d = B.clone().sub(A); if (d.lengthSq() < 1e-12) return; d.normalize();
  const n = normalFachada(A, B, centro, ortogonal);
  const w = new THREE.Vector3().crossVectors(d, n).normalize();
  // las cuatro caras: afuera (+n), un costado (+w), adentro (−n), el otro costado (−w)
  const caras: [THREE.Vector3, THREE.Vector3][] = [[n, w], [w, n.clone().negate()], [n.clone().negate(), w.clone().negate()], [w.clone().negate(), n]];
  for (const [nc, t] of caras) {
    const o = nc.clone().multiplyScalar(r), u = t.clone().multiplyScalar(r);
    const a0 = A.clone().add(o).sub(u), a1 = A.clone().add(o).add(u), b0 = B.clone().add(o).sub(u), b1 = B.clone().add(o).add(u);
    // (el sentido de los triángulos, con la normal hacia afuera de la cara)
    const tri = (p: THREE.Vector3, q: THREE.Vector3, s: THREE.Vector3) => {
      const nn = q.clone().sub(p).cross(s.clone().sub(p));
      const [x, y, z] = nn.dot(nc) >= 0 ? [p, q, s] : [p, s, q];
      pos.push(x.x, x.y, x.z, y.x, y.y, y.z, z.x, z.y, z.z); for (let k = 0; k < 3; k++) nor.push(nc.x, nc.y, nc.z);
    };
    tri(a0, a1, b1); tri(a0, b1, b0);
  }
}
