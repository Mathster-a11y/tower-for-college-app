/**
 * Dibujos 3D en líneas, como se dibujan en arquitectura: axonometría y perspectivas «sin líneas ocultas».
 *
 * Método (propio): de las mallas del 3D (solo el edificio: losas, muros, fachada, techo, barandas, entrepiso y exo) se
 * sacan las aristas que se dibujan —las vivas (donde la superficie dobla más de 20°), los bordes y las siluetas (donde
 * una cara mira a la cámara y la vecina no: el contorno de una torre redonda)—; se dibuja la escena en un búfer de
 * profundidad y cada arista se recorre en tramos de un píxel y medio: se queda lo que está adelante de lo que
 * registró el búfer (con una tolerancia) y se descarta lo tapado. Lo que queda son líneas vectoriales en el plano del
 * dibujo. Con un plano de corte (el corte perspectivado de una planta), las mallas se recortan antes y lo cortado se
 * rellena (poché).
 */
import * as THREE from 'three';
import { zlibSync } from 'fflate';
import { cajaDibujo, type Dibujo, type Entidad, type P } from './dibujo';

export const CAPAS_EDIFICIO = new Set(['Losas', 'Muros', 'Fachada', 'Techo', 'Barandas', 'Entrepiso', 'Exoesqueleto', 'Artefactos']);
type V3 = THREE.Vector3;

/** los triángulos del edificio, en coordenadas del mundo (sin lo que el plano de corte saca) */
function triangulos(raiz: THREE.Object3D, cortes: THREE.Plane[] = [], capas: Set<string> = CAPAS_EDIFICIO, piezas?: { ini: number; fin: number; capa: string }[]): V3[][] {
  const out: V3[][] = [];
  raiz.updateMatrixWorld(true);
  raiz.traverse(o => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.visible || !(capas.has(String(o.userData.capa ?? '')) || o.userData.capa === 'Extra')) return;
    // (un objeto oculto por un padre no cuenta)
    for (let q: THREE.Object3D | null = o; q; q = q.parent) if (!q.visible) return;
    const g = m.geometry as THREE.BufferGeometry, pos = g.getAttribute('position'); if (!pos) return;
    const idx = g.getIndex(), n = idx ? idx.count : pos.count;
    const v = (i: number) => new THREE.Vector3().fromBufferAttribute(pos, idx ? idx.getX(i) : i).applyMatrix4(m.matrixWorld);
    // una malla con partes (las barras del exo juntadas, los paños de la fachada): cada parte es una pieza aparte
    const partes = !idx ? (o.userData.partes as { ini: number; fin: number }[] | undefined) : undefined;
    const cortesDe = partes?.length ? partes.map(pt => [pt.ini * 1, pt.fin * 1] as [number, number]) : [[0, n] as [number, number]];
    for (const [v0, v1] of cortesDe) {
      const ini = out.length;
      for (let i = v0; i + 2 < v1; i += 3) {
        const t = [v(i), v(i + 1), v(i + 2)];
        let ts = [t];
        for (const pl of cortes) ts = ts.flatMap(x => recortarTri(x, pl));
        out.push(...ts);
      }
      piezas?.push({ ini, fin: out.length, capa: String(o.userData.capa ?? '') });
    }
  });
  return out;
}

/** las capas sólidas: donde dos piezas se encuentran (la losa y el núcleo, la columna y la viga) se dibuja la línea */
const CAPAS_ENCUENTRO = new Set(['Losas', 'Entrepiso', 'Muros', 'Exoesqueleto', 'Techo', 'Artefactos', 'Barandas']);
type Caja3 = { min: V3; max: V3 };
const cajaTris = (ts: V3[][]): Caja3 => { const b = new THREE.Box3(); ts.forEach(t => t.forEach(p => b.expandByPoint(p))); return { min: b.min, max: b.max }; };
const tocan = (a: Caja3, b: Caja3, e = 1e-3) => a.min.x <= b.max.x + e && b.min.x <= a.max.x + e && a.min.y <= b.max.y + e && b.min.y <= a.max.y + e && a.min.z <= b.max.z + e && b.min.z <= a.max.z + e;
/** el tramo donde un triángulo atraviesa el plano de otro, como intervalo sobre la recta común (o nada) */
function cruceTri(t: V3[], n: V3, d0: number, eps: number): V3[] | null {
  const d = t.map(p => n.dot(p) - d0);
  if ((d[0] > eps && d[1] > eps && d[2] > eps) || (d[0] < -eps && d[1] < -eps && d[2] < -eps)) return null;
  const ps: V3[] = [];
  for (let i = 0; i < 3; i++) {
    const a = t[i], b = t[(i + 1) % 3], da = d[i], db = d[(i + 1) % 3];
    if (Math.abs(da) <= eps) ps.push(a);
    if ((da > eps && db < -eps) || (da < -eps && db > eps)) ps.push(a.clone().lerp(b, da / (da - db)));
  }
  return ps.length >= 2 ? ps : null;
}
/**
 * Las líneas de encuentro entre piezas distintas (una losa que atraviesa el núcleo, una viga que llega a la columna):
 * no son aristas de ninguna de las dos mallas, así que se calculan cruzando sus triángulos. Las caras que se tocan en
 * el mismo plano no cuentan (no hay línea: es la misma superficie).
 */
export function encuentros(tris: V3[][], piezas: { ini: number; fin: number; capa: string }[]): { a: V3; b: V3; silueta: boolean }[] {
  // de qué pieza es cada triángulo (solo las capas sólidas) y su caja
  const dueño = new Int32Array(tris.length).fill(-1);
  piezas.forEach((pz, k) => { if (CAPAS_ENCUENTRO.has(pz.capa)) for (let t = pz.ini; t < pz.fin; t++) dueño[t] = k; });
  const idx: number[] = []; for (let t = 0; t < tris.length; t++) if (dueño[t] >= 0) idx.push(t);
  if (!idx.length) return [];
  const cajas = new Map<number, Caja3>(); idx.forEach(t => cajas.set(t, cajaTris([tris[t]])));
  // una grilla espacial: cada triángulo en las celdas que toca su caja; se comparan los de piezas distintas que comparten
  // una celda (antes, pieza contra pieza: con mallas grandes, como el exo juntado, la comparación era de todos contra todos)
  const tot = cajaTris(idx.map(t => tris[t])), diag = tot.max.clone().sub(tot.min).length(), h = Math.max(0.5, diag / 80);
  const celda = (x: number) => Math.floor(x / h), grilla = new Map<string, number[]>();
  idx.forEach(t => { const c = cajas.get(t)!; const x0 = celda(c.min.x), x1 = celda(c.max.x), y0 = celda(c.min.y), y1 = celda(c.max.y), z0 = celda(c.min.z), z1 = celda(c.max.z);
    if ((x1 - x0 + 1) * (y1 - y0 + 1) * (z1 - z0 + 1) > 4000) { const k = 'grande'; (grilla.get(k) ?? grilla.set(k, []).get(k)!).push(t); return; }
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) { const k = `${x},${y},${z}`; (grilla.get(k) ?? grilla.set(k, []).get(k)!).push(t); } });
  const grandes = grilla.get('grande') ?? [];
  const out: { a: V3; b: V3; silueta: boolean }[] = [], vistos = new Set<number>();
  const normal = (t: V3[]) => new THREE.Vector3().subVectors(t[1], t[0]).cross(new THREE.Vector3().subVectors(t[2], t[0]));
  const par = (ta: number, tb: number) => {
    if (dueño[ta] === dueño[tb]) return;
    const kk = ta < tb ? ta * tris.length + tb : tb * tris.length + ta; if (vistos.has(kk)) return; vistos.add(kk);
    if (!tocan(cajas.get(ta)!, cajas.get(tb)!)) return;
    const A = tris[ta], B = tris[tb];
    const nA = normal(A); if (nA.lengthSq() < 1e-12) return; nA.normalize(); const dA = nA.dot(A[0]);
    const nB = normal(B); if (nB.lengthSq() < 1e-12) return; nB.normalize();
    const dir = new THREE.Vector3().crossVectors(nA, nB); if (dir.lengthSq() < 1e-6) return;   // paralelos o en el mismo plano
    const dB = nB.dot(B[0]), sA = cruceTri(A, nB, dB, 1e-5), sB = cruceTri(B, nA, dA, 1e-5);
    if (!sA || !sB) return;
    dir.normalize();
    const pa = sA.map(p => p.dot(dir)), pb = sB.map(p => p.dot(dir));
    const lo = Math.max(Math.min(...pa), Math.min(...pb)), hi = Math.min(Math.max(...pa), Math.max(...pb));
    if (hi - lo < 1e-3) return;
    const p0 = sA[pa.indexOf(Math.min(...pa))], p1 = sA[pa.indexOf(Math.max(...pa))], L = Math.max(...pa) - Math.min(...pa) || 1;
    const en = (x: number) => p0.clone().lerp(p1, (x - Math.min(...pa)) / L);
    out.push({ a: en(lo), b: en(hi), silueta: true });
  };
  grilla.forEach((ts, k) => { if (k === 'grande') return; for (let i = 0; i < ts.length; i++) for (let j = i + 1; j < ts.length; j++) par(ts[i], ts[j]); });
  // los triángulos enormes (una losa entera en dos triángulos): contra todos los que tocan su caja
  grandes.forEach(g => idx.forEach(t => { if (t !== g) par(g, t); }));
  return out;
}
/** un triángulo recortado por un plano (se queda lo de su lado positivo), en uno o dos triángulos */
export function recortarTri(t: V3[], pl: THREE.Plane): V3[][] {
  const d = t.map(p => pl.distanceToPoint(p)), poly: V3[] = [];
  for (let i = 0; i < 3; i++) {
    const a = t[i], b = t[(i + 1) % 3], da = d[i], db = d[(i + 1) % 3];
    if (da >= 0) poly.push(a);
    if ((da >= 0) !== (db >= 0)) poly.push(a.clone().lerp(b, da / (da - db)));
  }
  const out: V3[][] = [];
  for (let i = 1; i + 1 < poly.length; i++) out.push([poly[0], poly[i], poly[i + 1]]);
  return out;
}

/** las aristas que se dibujan: bordes, vivas (> 20°) y siluetas vistas desde la cámara */
function aristas(tris: V3[][], cam: THREE.Camera): { a: V3; b: V3; silueta: boolean }[] {
  const clave = (p: V3) => `${Math.round(p.x * 500)},${Math.round(p.y * 500)},${Math.round(p.z * 500)}`;
  const mapa = new Map<string, { a: V3; b: V3; ns: V3[]; cs: V3[] }>();
  const camPos = new THREE.Vector3().setFromMatrixPosition(cam.matrixWorld), dir = new THREE.Vector3(); cam.getWorldDirection(dir);
  const orto = (cam as THREE.OrthographicCamera).isOrthographicCamera;
  tris.forEach(t => {
    const n = new THREE.Vector3().subVectors(t[1], t[0]).cross(new THREE.Vector3().subVectors(t[2], t[0]));
    if (n.lengthSq() < 1e-12) return;
    n.normalize();
    const c = t[0].clone().add(t[1]).add(t[2]).multiplyScalar(1 / 3);
    for (let i = 0; i < 3; i++) {
      const a = t[i], b = t[(i + 1) % 3], ka = clave(a), kb = clave(b);
      if (ka === kb) continue;
      const k = ka < kb ? ka + '|' + kb : kb + '|' + ka, e = mapa.get(k);
      if (e) { e.ns.push(n); e.cs.push(c); } else mapa.set(k, { a, b, ns: [n], cs: [c] });
    }
  });
  const mira = (n: V3, c: V3) => (orto ? -n.dot(dir) : n.dot(camPos.clone().sub(c))) > 0;
  const out: { a: V3; b: V3; silueta: boolean }[] = [];
  const cos20 = Math.cos((20 * Math.PI) / 180);
  mapa.forEach(e => {
    if (e.ns.length === 1) { out.push({ a: e.a, b: e.b, silueta: true }); return; }
    const [n1, n2] = e.ns, [c1, c2] = e.cs;
    // las caras de doble lado (vidrio, chapa) pueden venir con la normal al revés: se compara el plano, no el sentido
    const d = Math.abs(n1.dot(n2));
    if (d < cos20) { out.push({ a: e.a, b: e.b, silueta: mira(n1, c1) !== mira(n2, c2) }); return; }
    if (n1.dot(n2) > 0 && mira(n1, c1) !== mira(n2, c2)) out.push({ a: e.a, b: e.b, silueta: true });
  });
  return out;
}

/** el relleno de las vistas 3D: líneas (blanco y negro), sombreado (grises con luz) o color (los materiales del 3D) */
export type ModoRelleno3D = 'lineas' | 'sombreado' | 'sistemas' | 'estructura' | 'color';
/**
 * «estructura»: la estructura (núcleo, tabiques, columnas, vigas y el exo) en rojo y todo lo demás en grises cálidos,
 * como en las láminas de referencia. El rojo aquí es «estructura», no tracción (excepción pedida por el usuario, anotada
 * en CLAUDE.md, como la planta de estructura); el subtítulo del dibujo lo aclara.
 */
export const COLOR_ESTRUCTURA: Record<string, number> = { Muros: 0xc62828, Exoesqueleto: 0xc62828, Entrepiso: 0xd0605c, Losas: 0xeae7e2, Fachada: 0xf3f2ef, Barandas: 0xbcb8b1, Techo: 0xdedad3, Artefactos: 0xcfcac2, Extra: 0xf1efeb };
/** los colores por sistema (pocos y apagados; sin rojo ni azul, que en la app son tracción y compresión) */
export const COLOR_SISTEMA: Record<string, number> = { Muros: 0x9a9a94, Losas: 0xd9d7d0, Entrepiso: 0xbab7ae, Fachada: 0xbfe0d6, Barandas: 0x6f7377, Techo: 0xc9b9a0, Exoesqueleto: 0xc8963e, Artefactos: 0xa8a39a, Extra: 0xecebe6 };
export const NOMBRE_SISTEMA3D: Record<string, string> = { Muros: 'Núcleo, tabiques y columnas (hormigón)', Losas: 'Losas', Fachada: 'Fachada (vidrio)', Exoesqueleto: 'Exoesqueleto (acero)', Techo: 'Techo', Barandas: 'Barandas' };
export interface OpcionesLineas {
  camara: THREE.PerspectiveCamera | THREE.OrthographicCamera;
  /** tamaño del búfer de profundidad (px) */
  ancho?: number; alto?: number;
  /** planos de corte: se queda lo del lado positivo de todos */
  cortes?: THREE.Plane[];
  /** qué capas del 3D entran (por defecto, todo el edificio); «Exoesqueleto» y «Losas» para el exo solo */
  capas?: Set<string>;
  /** mallas que se agregan al dibujo (la vereda y el piso de una perspectiva de planta baja) */
  extras?: THREE.Object3D[];
  /** líneas finas (las vistas 3D, por defecto): aristas a 0,13 mm y silueta a 0,25 mm, más finas que en los planos */
  fino?: boolean;
  /**
   * perspectiva con un plano de corte de frente: la distancia (m) de la cámara a ese plano. Lo que está en el plano sale
   * a escala (1 unidad = 1 m), así el corte perspectivado tiene escala como un corte (vale en el plano de corte).
   */
  distPlano?: number;
  /**
   * notas con flecha por capa (sistema y materialidad): el ancla es un punto visible de esa capa, del lado derecho y a media
   * altura de lo que se ve; ponerNotas las dibuja después, cuando se conoce la escala
   */
  notas?: { capa: string; titulo: string; sub?: string }[];
  /** marco alrededor de la imagen (las perspectivas, que se cortan en el borde) */
  recuadro?: boolean;
  /** cómo se rellenan las caras: solo líneas (blanco y negro), sombreado en grises, por sistemas o con los colores del 3D */
  modo?: ModoRelleno3D;
  /** con «sistemas»: otros colores por capa (la paleta de las láminas estéticas) */
  colores?: Record<string, number>;
  /** sombras proyectadas (sol fijo desde el sudoeste, el mismo en todas las láminas) */
  sombras?: boolean;
  /** líneas del mundo que se dibujan encima, sin tapar (los ejes en el piso de un corte perspectivado) */
  ejes?: { a: V3; b: V3; nombre: string }[];
  /** polígonos sobre el plano de corte (en el mundo) que se rellenan: lo cortado */
  poche?: (V3[] | { ext: V3[]; huecos: V3[][] })[];
  /** ortogonal: 1 unidad del mundo = 1 m del dibujo (axonometría a escala); en perspectiva, sin escala */
  titulo: string; sub?: string;
}

/** el dibujo de líneas sin ocultas del edificio que cuelga de «raiz», visto desde la cámara */
export function dibujoLineas(raiz: THREE.Object3D, o: OpcionesLineas): Dibujo {
  const cam = o.camara;
  // el búfer con la misma proporción que la vista (una torre alta, una imagen alta): el lado largo de 2600 px
  const oc0 = cam as THREE.OrthographicCamera, asp = oc0.isOrthographicCamera ? (oc0.right - oc0.left) / (oc0.top - oc0.bottom) : (cam as THREE.PerspectiveCamera).aspect || 4 / 3;
  const W = o.ancho ?? Math.round(asp >= 1 ? 2600 : 2600 * asp), H = o.alto ?? Math.round(asp >= 1 ? 2600 / asp : 2600);
  cam.updateMatrixWorld(true); (cam as THREE.PerspectiveCamera).updateProjectionMatrix();
  const tmp = new THREE.Group();
  (o.extras ?? []).forEach(x => { x.traverse(q => { q.userData.capa = 'Extra'; }); tmp.add(x); });
  const piezas: { ini: number; fin: number; capa: string }[] = [];
  const tris = [...triangulos(raiz, o.cortes, o.capas, piezas), ...(o.extras?.length ? triangulos(tmp, o.cortes) : [])];
  // 1 · el búfer de profundidad (las mismas mallas, recortadas, en una escena aparte)
  const geo = new THREE.BufferGeometry(), arr = new Float32Array(tris.length * 9);
  tris.forEach((t, i) => t.forEach((p, k) => { arr[i * 9 + k * 3] = p.x; arr[i * 9 + k * 3 + 1] = p.y; arr[i * 9 + k * 3 + 2] = p.z; }));
  geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  const escena = new THREE.Scene();
  escena.add(new THREE.Mesh(geo, new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide })));
  const lienzo = document.createElement('canvas'); lienzo.width = W; lienzo.height = H;
  const r = new THREE.WebGLRenderer({ canvas: lienzo, antialias: false, preserveDrawingBuffer: true });
  r.setPixelRatio(1); r.setSize(W, H, false); r.setClearColor(0xffffff, 1);
  const rt = new THREE.WebGLRenderTarget(W, H);
  r.setRenderTarget(rt); r.render(escena, cam);
  const px = new Uint8Array(W * H * 4); r.readRenderTargetPixels(rt, 0, 0, W, H, px);
  r.setRenderTarget(null); rt.dispose(); r.dispose(); geo.dispose();
  const prof = (x: number, y: number) => {
    const i = (Math.min(H - 1, Math.max(0, y)) * W + Math.min(W - 1, Math.max(0, x))) * 4;
    // RGBADepthPacking de three 0.170: r/256 + g/256² + b/256³ (+ a, despreciable)
    return px[i] / 256 + px[i + 1] / 65536 + px[i + 2] / 16777216 + px[i + 3] / (255 * 16777216);
  };
  // 2 · cada arista, en tramos: lo que no está tapado
  const proy = (p: V3) => { const q = p.clone().project(cam); return { x: (q.x + 1) / 2 * W, y: (q.y + 1) / 2 * H, z: (q.z + 1) / 2 }; };
  const orto = (cam as THREE.OrthographicCamera).isOrthographicCamera;
  // del píxel al dibujo: en la ortogonal, metros del plano de la vista; en perspectiva, una medida cualquiera
  const oc = cam as THREE.OrthographicCamera;
  const pc = cam as THREE.PerspectiveCamera, altoPlano = o.distPlano ? 2 * o.distPlano * Math.tan((pc.fov * Math.PI) / 360) : 0;
  const kx = orto ? (oc.right - oc.left) / oc.zoom / W : o.distPlano ? (altoPlano * pc.aspect) / W : 0.02, ky = orto ? (oc.top - oc.bottom) / oc.zoom / H : o.distPlano ? altoPlano / H : 0.02;
  const aDib = (x: number, y: number): P => ({ x: x * kx, y: y * ky });
  const E: Entidad[] = [];
  const eps = orto ? 2e-4 : 6e-5;
  [...aristas(tris, cam), ...encuentros(tris, piezas)].forEach(({ a, b, silueta }) => {
    const pa = proy(a), pb = proy(b);
    if ((pa.z < 0 || pa.z > 1) && (pb.z < 0 || pb.z > 1)) return;
    const L = Math.hypot(pb.x - pa.x, pb.y - pa.y), n = Math.max(1, Math.ceil(L / 1.5));
    let tramo: P[] = [];
    const fino = o.fino !== false, cerrar = () => { if (tramo.length >= 2) E.push({ t: 'poli', pts: tramo, cerrada: false, capa: silueta ? (fino ? 'vista' : 'contorno') : (fino ? 'lejos' : 'vista') }); tramo = []; };
    for (let k = 0; k <= n; k++) {
      const p = proy(a.clone().lerp(b, k / n));
      const xi = Math.round(p.x), yi = Math.round(p.y);
      if (xi < 0 || yi < 0 || xi >= W || yi >= H || p.z < 0 || p.z > 1) { cerrar(); continue; }
      // visible si está adelante (o casi) de lo más lejano de su entorno de 3 × 3 (las aristas están en un borde de profundidad)
      let zmax = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) zmax = Math.max(zmax, prof(xi + dx, yi + dy));
      if (p.z <= zmax + eps) tramo.push(aDib(p.x, p.y)); else cerrar();
    }
    cerrar();
  });
  // las anclas de las notas: para cada capa, un punto visible (no tapado), del lado derecho y cerca del medio en altura
  const anclas: { p: P; titulo: string; sub?: string }[] = [];
  (o.notas ?? []).forEach(nt => {
    const ps = piezas.filter(pz => pz.capa === nt.capa);
    let mejor: { x: number; y: number; sc: number } | null = null;
    ps.forEach(pz => { for (let k = pz.ini; k < pz.fin; k += Math.max(1, Math.floor((pz.fin - pz.ini) / 60))) {
      const t = tris[k], c = t[0].clone().add(t[1]).add(t[2]).multiplyScalar(1 / 3), q = proy(c), xi = Math.round(q.x), yi = Math.round(q.y);
      if (xi < 2 || yi < 2 || xi >= W - 2 || yi >= H - 2 || q.z < 0 || q.z > 1 || q.z > prof(xi, yi) + eps * 4) continue;
      const sc = q.x / W - Math.abs(q.y / H - 0.5) * 0.8;
      if (!mejor || sc > mejor.sc) mejor = { x: q.x, y: q.y, sc };
    } });
    const m = mejor as { x: number; y: number; sc: number } | null;
    if (m) anclas.push({ p: aDib(m.x, m.y), titulo: nt.titulo, sub: nt.sub });
  });
  // 3 · lo cortado, relleno
  (o.poche ?? []).forEach(pol => { const a2 = (pp: V3[]) => pp.map(p => { const q = proy(p); return aDib(q.x, q.y); }); const ext = Array.isArray(pol) ? pol : pol.ext, hs = Array.isArray(pol) ? [] : pol.huecos; const pts = a2(ext); if (pts.length >= 3) E.push({ t: 'area', pts, ...(hs.length ? { huecos: hs.map(a2) } : {}), relleno: 'macizo', capa: 'vista' }); });   // (borde fino: uno grueso engorda la losa en el dibujo)
  // las líneas cortas sueltas (ruido de un píxel) no se dibujan; las polilíneas se simplifican
  const limpias = E.filter(e => e.t !== 'poli' || e.pts.length > 2 || Math.hypot(e.pts[1].x - e.pts[0].x, e.pts[1].y - e.pts[0].y) > 2.5 * kx).map(e => (e.t === 'poli' ? { ...e, pts: simplificar(e.pts, kx * 0.4) } : e));
  (o.ejes ?? []).forEach(e => {
    const a = proy(e.a), b = proy(e.b);
    if (a.z < 0 || a.z > 1 || b.z < 0 || b.z > 1) return;
    limpias.push({ t: 'linea', a: aDib(a.x, a.y), b: aDib(b.x, b.y), capa: 'ejes' }, { t: 'texto', p: aDib(a.x, a.y), s: e.nombre, alto: 3, capa: 'textos', ancla: 'medio', negrita: true, fondo: true });
  });
  // sombreado o color: la imagen del 3D con la misma cámara, debajo de las líneas
  if (o.modo && o.modo !== 'lineas') {
    const jpeg = imagen3D(raiz, cam, W, H, o.modo, o.capas ?? CAPAS_EDIFICIO, o.cortes ?? [], o.extras ?? [], !!o.sombras, o.colores);
    if (jpeg) limpias.unshift({ t: 'imagen', p0: aDib(0, 0), p1: aDib(W, H), jpeg: jpeg.jpeg, alfa: jpeg.alfa, png: jpeg.png, ancho: W, alto: H, capa: 'vista' });
  }
  if (o.recuadro) limpias.push({ t: 'poli', pts: [aDib(0, 0), aDib(W, 0), aDib(W, H), aDib(0, H)], cerrada: true, capa: 'vista' });
  return { titulo: o.titulo, sub: o.sub, entidades: limpias, norte: null, clase: 'imagen', sinEscala: !orto && !o.distPlano, ...(anclas.length ? { notas: anclas } : {}) };
}

/**
 * Las notas con flecha, a la escala 1:esc: una columna de textos a la derecha del dibujo, ordenada por la altura de las
 * anclas (así las flechas no se cruzan), con el nombre en negrita y la materialidad debajo; cada flecha sale de un punto
 * sobre el elemento, va en diagonal y termina en horizontal junto al texto.
 */
export function ponerNotas(d: Dibujo, esc: number): Dibujo {
  if (!d.notas?.length) return d;
  const mm = esc / 1000, c = cajaDibujo({ ...d, notas: undefined, entidades: d.entidades.filter(e => e.t !== 'texto') }), xCol = c.x1 + 14 * mm, paso = 10 * mm;
  const ns = [...d.notas].sort((a, b) => b.p.y - a.p.y);
  // las alturas de los textos: cerca de su ancla, sin pisarse
  const ys: number[] = [];
  ns.forEach((n, k) => { let y = Math.min(n.p.y, c.y1 - 2 * mm); if (k > 0) y = Math.min(y, ys[k - 1] - paso); ys.push(y); });
  const bajo = c.y0 + 2 * mm; if (ys.length && ys[ys.length - 1] < bajo) { const sube = bajo - ys[ys.length - 1]; for (let k = 0; k < ys.length; k++) ys[k] += sube; }
  const E: Entidad[] = [...d.entidades];
  ns.forEach((n, k) => {
    const y = ys[k];
    E.push({ t: 'circulo', c: n.p, r: 0.7 * mm, capa: 'contorno', relleno: 'macizo' });
    E.push({ t: 'poli', pts: [n.p, { x: xCol - 4 * mm, y: y + 0.9 * mm }, { x: xCol - 1 * mm, y: y + 0.9 * mm }], cerrada: false, capa: 'vista' });
    E.push({ t: 'texto', p: { x: xCol, y }, s: n.titulo, alto: 2.5, capa: 'textos', negrita: true });
    if (n.sub) E.push({ t: 'texto', p: { x: xCol, y: y - 3.6 * mm }, s: n.sub, alto: 2, capa: 'textos' });
  });
  // (con su escala: así la caja del dibujo mide bien el ancho de los textos y nada se sale de la hoja)
  return { ...d, entidades: E, notas: undefined, escala: esc };
}

/** Douglas–Peucker: saca los puntos alineados de una polilínea */
function simplificar(pts: P[], tol: number): P[] {
  if (pts.length <= 2) return pts;
  const a = pts[0], b = pts[pts.length - 1], L = Math.hypot(b.x - a.x, b.y - a.y) || 1e-12;
  let iMax = 0, dMax = 0;
  for (let i = 1; i < pts.length - 1; i++) { const d = Math.abs((b.x - a.x) * (a.y - pts[i].y) - (a.x - pts[i].x) * (b.y - a.y)) / L; if (d > dMax) { dMax = d; iMax = i; } }
  if (dMax <= tol) return [a, b];
  return [...simplificar(pts.slice(0, iMax + 1), tol).slice(0, -1), ...simplificar(pts.slice(iMax), tol)];
}

// ------------------------------------------------------------------ las cámaras de cada dibujo
/** la caja del edificio (mundo) */
export function cajaEdificio(raiz: THREE.Object3D): THREE.Box3 {
  const b = new THREE.Box3();
  raiz.updateMatrixWorld(true);
  raiz.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh && CAPAS_EDIFICIO.has(String(o.userData.capa ?? ''))) b.expandByObject(m); });
  return b;
}
export type Cuadrante = 'SO' | 'SE' | 'NE' | 'NO';
/** axonometría isométrica (30° en el papel) desde un cuadrante; el sur es −y de la planta (+z del 3D) */
/** «iso»: isométrica (los tres ejes iguales); «dimetrica»: la mirada más baja (≈ 20°), que muestra más fachada */
export function camaraAxonometrica(caja: THREE.Box3, cu: Cuadrante, tipo: 'iso' | 'dimetrica' = 'iso'): THREE.OrthographicCamera {
  const c = caja.getCenter(new THREE.Vector3()), R = caja.getSize(new THREE.Vector3()).length() * 0.6 + 1;
  const sx = cu === 'SE' || cu === 'NE' ? 1 : -1, sz = cu === 'SO' || cu === 'SE' ? 1 : -1;
  const d = new THREE.Vector3(sx, tipo === 'dimetrica' ? 0.52 : Math.SQRT2 * Math.tan(Math.atan(1 / Math.SQRT2)), sz).normalize();
  const cam = new THREE.OrthographicCamera(-R, R, R * 0.75, -R * 0.75, 0.1, R * 8);
  cam.position.copy(c).addScaledVector(d, R * 3); cam.up.set(0, 1, 0); cam.lookAt(c);
  encuadrar(cam, caja);
  return cam;
}
/** el marco de una cámara ortogonal justo a lo que ocupa la caja en la vista (con un 4 % de aire): nada se corta */
export function encuadrar(cam: THREE.OrthographicCamera, caja: THREE.Box3, aire = 0.04) {
  cam.updateMatrixWorld(true);
  const inv = cam.matrixWorldInverse, xs: number[] = [], ys: number[] = [];
  for (const x of [caja.min.x, caja.max.x]) for (const y of [caja.min.y, caja.max.y]) for (const z of [caja.min.z, caja.max.z]) { const q = new THREE.Vector3(x, y, z).applyMatrix4(inv); xs.push(q.x); ys.push(q.y); }
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), mx = (x1 - x0) * aire, my = (y1 - y0) * aire;
  cam.left = x0 - mx; cam.right = x1 + mx; cam.bottom = y0 - my; cam.top = y1 + my; cam.zoom = 1;
  cam.updateProjectionMatrix();
}
/** perspectiva aérea: de un cuadrante, a 28° de altura, que entra la torre entera */
export function camaraAerea(caja: THREE.Box3, cu: Cuadrante): THREE.PerspectiveCamera {
  const c = caja.getCenter(new THREE.Vector3()), s = caja.getSize(new THREE.Vector3());
  const sx = cu === 'SE' || cu === 'NE' ? 1 : -1, sz = cu === 'SO' || cu === 'SE' ? 1 : -1;
  // (la proporción de la imagen, la de la torre vista: alta y angosta para una torre)
  const asp = Math.max(0.42, Math.min(1.5, (Math.hypot(s.x, s.z) * 1.25) / (s.y * 0.95 + Math.hypot(s.x, s.z) * 0.45)));
  const cam = new THREE.PerspectiveCamera(30, asp, 1, 5000);
  const dist = (Math.max(s.y * 0.95 + Math.hypot(s.x, s.z) * 0.45, Math.hypot(s.x, s.z) / asp) / 2) / Math.tan((15 * Math.PI) / 180) * 1.12;
  const el = (28 * Math.PI) / 180, h = Math.cos(el);
  cam.position.set(c.x + (sx * h * dist) / Math.SQRT2, c.y + Math.sin(el) * dist, c.z + (sz * h * dist) / Math.SQRT2);
  cam.lookAt(c);
  return cam;
}
/** perspectiva de planta baja: un peatón (ojo a 1,60 m) en la vereda sur, con las verticales a plomo (dos puntos de fuga) */
export function camaraPeaton(caja: THREE.Box3, cu: Cuadrante): THREE.PerspectiveCamera {
  const c = caja.getCenter(new THREE.Vector3()), s = caja.getSize(new THREE.Vector3());
  const sx = cu === 'SE' || cu === 'NE' ? 1 : -1, sz = cu === 'SO' || cu === 'SE' ? 1 : -1;
  // a media cuadra del borde de la torre (afuera de cualquier voladizo), para que entren la PB y los primeros pisos
  const ancho = Math.hypot(s.x, s.z), dist = ancho / 2 + Math.max(18, ancho * 0.6);
  const cam = new THREE.PerspectiveCamera(58, 4 / 3, 0.5, 5000);
  const ojo = Math.max(0, caja.min.y < 0 ? 0 : caja.min.y) + 1.6;
  cam.position.set(c.x + (sx * dist) / Math.SQRT2, ojo, c.z + (sz * dist) / Math.SQRT2);
  // mirada horizontal (verticales a plomo); el marco se corre hacia arriba para que entren los primeros pisos
  cam.lookAt(new THREE.Vector3(c.x, ojo, c.z));
  cam.setViewOffset(1200, 900, 0, -300, 1200, 900);
  return cam;
}
/**
 * La vista del peatón para una lámina de proporción «asp» (ancho ÷ alto), a sangre: verticales a plomo, el horizonte a un
 * 12 % del borde de abajo y la torre un poco más angosta que el cuadro. «m»: cuánto mide 1 m al pie de la torre.
 */
export function camaraCalle(caja: THREE.Box3, cu: Cuadrante, asp: number): { camara: THREE.PerspectiveCamera; ancho: number; alto: number } {
  const c = caja.getCenter(new THREE.Vector3()), s = caja.getSize(new THREE.Vector3()), diag = Math.hypot(s.x, s.z), BAJO = 0.12;
  const sx = cu === 'SE' || cu === 'NE' ? 1 : -1, sz = cu === 'SO' || cu === 'SE' ? 1 : -1, dist = diag / 2 + Math.max(24, diag * 0.85), ojo = Math.max(0, caja.min.y) + 1.6;
  // el cuadro a la distancia de la torre: 1,45 veces su diagonal de ancho; el objetivo descentrado sube el encuadre
  const w = diag * 1.45, h = w / asp, sube = (1 - BAJO) * h;
  const cam = new THREE.PerspectiveCamera((2 * Math.atan(sube / dist) * 180) / Math.PI, w / (2 * sube), 0.5, 5000);
  // (apenas corrida del bisel, para que una cara domine)
  const ang = Math.atan2(sz, sx) + 0.16; cam.position.set(c.x + Math.cos(ang) * dist, ojo, c.z + Math.sin(ang) * dist); cam.lookAt(new THREE.Vector3(c.x, ojo, c.z));
  const alto = asp >= 1 ? Math.round(2600 / asp) : 2600, ancho = Math.round(alto * asp);
  cam.setViewOffset(ancho, Math.round(alto * 2 * (1 - BAJO)), 0, 0, ancho, alto);
  return { camara: cam, ancho, alto };
}
/** corte perspectivado de una planta: la torre cortada a «zc» (1,20 m sobre el piso), vista desde arriba en perspectiva */
export function camaraPlantaPerspectivada(caja: THREE.Box3, zc: number): THREE.PerspectiveCamera {
  const c = caja.getCenter(new THREE.Vector3()), s = caja.getSize(new THREE.Vector3());
  const cam = new THREE.PerspectiveCamera(40, 4 / 3, 0.5, 5000);
  const dist = Math.hypot(s.x, s.z) * 1.55;
  const el = (55 * Math.PI) / 180, h = Math.cos(el) * dist;
  cam.position.set(c.x - h * 0.5, zc + Math.sin(el) * dist, c.z + h * 0.87);
  cam.lookAt(new THREE.Vector3(c.x, zc - 1.2, c.z));
  return cam;
}

/**
 * Corte perspectivado de un piso, de frente: la torre cortada por un plano vertical (plano y = c, se mira al norte; o
 * plano x = c, se mira al este) y recortada en altura a la banda z0..z1; la cámara enfrente del corte, a la altura del
 * medio de la banda, con un punto de fuga (la sección perspectivada clásica).
 */
export function camaraPisoEnCorte(caja: THREE.Box3, eje: 'x' | 'y', c: number, zPiso: number, hPiso: number): { camara: THREE.PerspectiveCamera; planos: THREE.Plane[]; dist: number; z0: number; z1: number } {
  const s = caja.getSize(new THREE.Vector3()), cc = caja.getCenter(new THREE.Vector3());
  // el horizonte (y el punto de fuga) a media altura del piso elegido; la banda, simétrica: ese piso entero y un
  // tercio del de abajo y del de arriba, para ver las losas y los arranques
  const zm = zPiso + hPiso / 2, z0 = zm - hPiso * 0.85, z1 = zm + hPiso * 0.85;
  const ancho = (eje === 'x' ? s.x : s.z) * 1.06, alto = z1 - z0, asp = Math.max(1.2, ancho / alto);
  const fov = 50, cam = new THREE.PerspectiveCamera(fov, asp, 0.3, 5000);
  const dist = (alto / 2) / Math.tan((fov * Math.PI) / 360);
  // en el 3D la planta y va a −z: el plano y = c es z = −c; lo que queda es lo de atrás (y ≥ c, z ≤ −c). Mirada horizontal.
  if (eje === 'x') { cam.position.set(cc.x, zm, -c + dist); cam.lookAt(new THREE.Vector3(cc.x, zm, -c)); }
  else { cam.position.set(c - dist, zm, cc.z); cam.lookAt(new THREE.Vector3(c, zm, cc.z)); }
  const planos = [new THREE.Plane(new THREE.Vector3(0, -1, 0), z1), new THREE.Plane(new THREE.Vector3(0, 1, 0), -z0),
    eje === 'x' ? new THREE.Plane(new THREE.Vector3(0, 0, -1), -c) : new THREE.Plane(new THREE.Vector3(1, 0, 0), -c)];
  return { camara: cam, planos, dist, z0, z1 };
}

/** la vereda y el piso alrededor de la planta baja (para las perspectivas): un plano a −0,15 y el cordón de la vereda */
export function veredaPara(caja: THREE.Box3, ancho = 4): THREE.Object3D[] {
  const s = caja.getSize(new THREE.Vector3()), c = caja.getCenter(new THREE.Vector3()), y0 = Math.max(caja.min.y, 0);
  const vereda = new THREE.Mesh(new THREE.BoxGeometry(s.x + 2 * ancho, 0.15, s.z + 2 * ancho), new THREE.MeshBasicMaterial());
  vereda.position.set(c.x, y0 - 0.075, c.z);
  const calle = new THREE.Mesh(new THREE.BoxGeometry(s.x + 2 * ancho + 40, 0.02, s.z + 2 * ancho + 40), new THREE.MeshBasicMaterial());
  calle.position.set(c.x, y0 - 0.16, c.z);
  return [vereda, calle];
}

/** las barras del exoesqueleto del 3D (cilindros de la capa «Exoesqueleto»): extremos en planta, radio, color y clase */
export function barrasDel3D(raiz: THREE.Object3D): import('./exoPlano').BarraExo[] {
  const out: import('./exoPlano').BarraExo[] = [];
  raiz.updateMatrixWorld(true);
  raiz.traverse(o => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || o.userData.capa !== 'Exoesqueleto') return;
    // las barras juntadas en una malla por material (juntarBarras.ts): sus datos van aparte
    const datos = o.userData.barras as { a: { x: number; y: number; z: number }; b: { x: number; y: number; z: number }; r: number; clase: string; nombre: string; N?: number }[] | undefined;
    if (datos) { const mt = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial, color = mt?.color ? '#' + mt.color.getHexString() : undefined; datos.forEach(d => out.push({ ...d, clase: d.clase as import('./exoPlano').BarraExo['clase'], color })); return; }
    const g = m.geometry as THREE.CylinderGeometry;
    if (g.type !== 'CylinderGeometry') return;
    const h = g.parameters.height, A = new THREE.Vector3(0, -h / 2, 0).applyMatrix4(m.matrixWorld), B = new THREE.Vector3(0, h / 2, 0).applyMatrix4(m.matrixWorld);
    const esc = new THREE.Vector3(); m.matrixWorld.decompose(new THREE.Vector3(), new THREE.Quaternion(), esc);
    const nom = (m.name || '').toLowerCase(), clase = nom.startsWith('columna') ? 'columna' : nom.startsWith('diagonal') ? 'diagonal' : nom.startsWith('viga') ? 'viga' : nom.startsWith('anillo') ? 'anillo' : 'barra';
    const mat = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial;
    out.push({ a: { x: A.x, y: -A.z, z: A.y }, b: { x: B.x, y: -B.z, z: B.y }, r: g.parameters.radiusTop * esc.x, clase, color: mat?.color ? '#' + mat.color.getHexString() : undefined, nombre: m.name, ...(typeof o.userData.N === 'number' ? { N: o.userData.N } : {}) });
  });
  return out;
}

/**
 * La imagen (JPEG, base64) del edificio visto desde la cámara: «color» con los materiales del 3D (vidrio, hormigón, el
 * exo con su esfuerzo) y «sombreado» en grises con una luz desde arriba a la izquierda, como una maqueta blanca. Lo que
 * no es del edificio (cotas, etiquetas, el terreno del 3D) no entra; los planos de corte recortan igual que las líneas.
 */
function imagen3D(raiz: THREE.Object3D, cam: THREE.Camera, W: number, H: number, modo: 'sombreado' | 'sistemas' | 'estructura' | 'color', capas: Set<string>, cortes: THREE.Plane[], extras: THREE.Object3D[], sombras = false, colores?: Record<string, number>): { jpeg: string; alfa: string; png: string } | null {
  // con planos de corte no hay sombras: lo que el corte saca seguiría tirando sombra sobre la losa cortada y el piso
  if (cortes.length) sombras = false;
  try {
    const escena = new THREE.Scene();   // sin fondo: transparente
    const copia = raiz.clone(true);
    copia.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh && !(o as THREE.Line).isLine && !(o as THREE.Sprite).isSprite) return; if (!(capas.has(String(o.userData.capa ?? '')) || o.userData.capa === 'Extra') || (o as THREE.Line).isLine || (o as THREE.Sprite).isSprite) o.visible = false; });
    escena.add(copia);
    extras.forEach(x => { const c = x.clone(); c.userData.capa = 'Extra'; escena.add(c); });
    const gris = new THREE.MeshLambertMaterial({ color: 0xf2f2ef, side: THREE.DoubleSide });
    if (modo === 'sombreado') escena.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) m.material = gris; });   // (no overrideMaterial: taparía el piso que recibe la sombra)
    // por sistemas: cada capa con su color (el vidrio apenas transparente)
    const mats = new Map<string, THREE.Material>();
    const paleta = modo === 'estructura' ? COLOR_ESTRUCTURA : { ...COLOR_SISTEMA, ...colores }, planos = modo === 'sistemas' || modo === 'estructura';
    if (planos) escena.traverse(o => {
      const m = o as THREE.Mesh; if (!m.isMesh) return;
      const capa = String(o.userData.capa ?? 'Extra'); let mt = mats.get(capa);
      if (!mt) mats.set(capa, (mt = new THREE.MeshLambertMaterial({ color: paleta[capa] ?? 0xdddddd, side: THREE.DoubleSide, transparent: capa === 'Fachada', opacity: capa === 'Fachada' ? 0.55 : 1 })));
      m.material = mt;
    });
    const caja = new THREE.Box3().setFromObject(copia), cc = caja.getCenter(new THREE.Vector3()), R = caja.getSize(new THREE.Vector3()).length() * 0.6 + 2;
    // (con la paleta de las láminas estéticas, lo que mira para abajo queda en penumbra)
    escena.add(colores ? new THREE.HemisphereLight(0xffffff, 0x8f8b80, 2.3) : new THREE.AmbientLight(0xffffff, modo === 'sombreado' ? 0.55 : planos ? 1.6 : 0.7));
    const sol = new THREE.DirectionalLight(0xffffff, modo === 'sombreado' ? 1.6 : colores ? 1.5 : planos ? 0.9 : 1.3);
    // el sol: desde el sudoeste, a 50° de altura (en el 3D el sur es +z y el oeste −x)
    sol.position.copy(cc).add(new THREE.Vector3(-0.55, 1.15, 0.55).normalize().multiplyScalar(R * 2)); sol.target.position.copy(cc); escena.add(sol, sol.target);
    if (sombras) {
      sol.castShadow = true; sol.shadow.mapSize.set(4096, 4096);
      const sc = sol.shadow.camera as THREE.OrthographicCamera; sc.left = -R; sc.right = R; sc.top = R; sc.bottom = -R; sc.near = 0.1; sc.far = R * 5; sc.updateProjectionMatrix();
      sol.shadow.bias = -0.0005;
      escena.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
      // el piso que recibe la sombra de la torre
      const piso = new THREE.Mesh(new THREE.PlaneGeometry(R * 6, R * 6), new THREE.ShadowMaterial({ opacity: 0.28 }));
      piso.rotation.x = -Math.PI / 2; piso.position.set(cc.x, Math.max(caja.min.y, 0) - 0.01, cc.z); piso.receiveShadow = true; escena.add(piso);
    }
    const rel = new THREE.DirectionalLight(0xffffff, 0.35); rel.position.set(1, 0.4, -0.6); escena.add(rel);
    const lienzo = document.createElement('canvas'); lienzo.width = W; lienzo.height = H;
    const r = new THREE.WebGLRenderer({ canvas: lienzo, antialias: true, preserveDrawingBuffer: true, alpha: true, premultipliedAlpha: false });
    r.setClearColor(0xffffff, 0);
    r.setPixelRatio(1); r.setSize(W, H, false); r.localClippingEnabled = true; r.clippingPlanes = cortes;
    if (sombras) { r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; }
    r.render(escena, cam);
    // sin fondo: el color va en JPEG (sobre blanco) y la transparencia aparte, como máscara (y en PNG para la pantalla)
    const c2 = document.createElement('canvas'); c2.width = W; c2.height = H;
    const g2 = c2.getContext('2d')!; g2.drawImage(lienzo, 0, 0);
    const px = g2.getImageData(0, 0, W, H).data, a = new Uint8Array(W * H);
    for (let i = 0; i < W * H; i++) a[i] = px[i * 4 + 3];
    const png = c2.toDataURL('image/png').split(',')[1] ?? '';
    g2.globalCompositeOperation = 'destination-over'; g2.fillStyle = '#fff'; g2.fillRect(0, 0, W, H);
    const jpeg = c2.toDataURL('image/jpeg', 0.86).split(',')[1] ?? '';
    const z = zlibSync(a, { level: 6 }); let bin = ''; for (let i = 0; i < z.length; i += 0x8000) bin += String.fromCharCode(...z.subarray(i, i + 0x8000));
    r.dispose(); gris.dispose(); mats.forEach(m => m.dispose());
    return jpeg ? { jpeg, alfa: btoa(bin), png } : null;
  } catch { return null; }
}
