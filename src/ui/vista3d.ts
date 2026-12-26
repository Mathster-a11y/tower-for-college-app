/**
 * Vista 3D de la torre: losas de cada nivel, muros del contraviento con el color de su papel y el viento.
 * Con «deformada» muestra la rototraslación exagerada: cada nivel se corre δ(z) en el sentido del viento y gira
 * θ(z) alrededor del centro de rigidez CR (ver rototraslacion3D en el motor). Cada muro se arma como un prisma con
 * un anillo en cada nivel, así se dobla y se revira piso por piso; la torre sin deformar queda en línea de trazos.
 */
import { losasJuntas } from '../engine/losasJuntas';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { estado, COLORES, fmt } from './estado';
import { cambiosDeEspesor, entraEnCalculo, huecoEn, muroEn, rectangulos, tipoDe } from '../engine/modelo';
import { enPlanta } from '../engine/perfil';
import { desplazar, movimientoEn, type Rototraslacion3D } from '../engine/diagramas';
import { carpinteriaDeNivel, plantaDeNivel, puntosSilueta } from '../engine/silueta';
import { geometriaTecho, NOMBRE_TECHO } from '../engine/techo';
import { suavizar } from './suave3d';
import { CARP_MUROS_DEF, bloqueHastaPiel, cortarEnBloques, cortarEnLosas, dentroPoligono, distanciaBorde, type Bloque, type LosaCorte } from '../engine/cortePiel';
import { limpiar, triangular } from '../engine/interseccion';
import { medir } from './medidor';
import { ALTO_BARANDA, antepecho, COLOR_ACABADO, ESPESOR_ANTEPECHO, tramosBaranda } from '../engine/barandas';
import { circuloFino, discretizarCurva } from '../engine/curvas';
import { contornoBase, esInclinado } from '../engine/helice';
import { puntoQueGira } from '../engine/giroMuro';
import { prepararSecciones } from '../engine/loft';
import { bandasFachada, calcularPaneleria, COLOR_MARCO, COLOR_VIDRIO, MARCO_POR_DEFECTO, type MarcoCarpinteria } from '../engine/carpinteria';
import { datosExo, momentoTabiques } from './exo';
import { nivelesOutrigger } from '../engine/exo';
import { diagridCircular, type DiagridCircular } from '../engine/diagridCircular';
import { barrasMalla, cilindro, colorEsfuerzo, esfuerzosCircular, radioBarra } from './barras3d';
import { juntarBarras } from './juntarBarras';
import { fundirTramos } from './fundirTramos';
import { fibrasDireccion, peorFibraPorMuro } from '../engine/fibras';
import { prismasCalados, solidosEnAltura } from '../engine/aberturas';
import { TENSION_ADM } from '../engine/verificaciones';
import { capaPresiones, leyendaPresiones } from './presiones3d';

type P2 = { x: number; y: number };
const css = (v: string, def: string) => getComputedStyle(document.documentElement).getPropertyValue(v).trim() || def;

export { movMaximo, ultimaDeformada, exageracionAuto, giroExtraAuto } from './deformadaAuto';
import { movMaximo, ultimaDeformada, exageracionAuto, giroExtraAuto } from './deformadaAuto';
import { aplicarPresentacion, direccionVista, soltarAristas, type Presentacion3D } from './presentacion3d';
import { Caminante } from './recorrido3d';
import { losaConHuecos } from '../engine/losaHuecos';
import { espesorLosaEn } from '../engine/losasTipo';
import { mallasEntrepiso } from './entrepiso3d';

const f2z = (z: number) => z.toFixed(2).replace('.', ',');
/** el corrimiento (dx, dy) a la altura z, lineal entre las cotas de los niveles (la piel entre dos niveles corridos) */
function corrimientoLineal(p: { niveles: { cota: number; dx?: number | null; dy?: number | null }[] }): (z: number) => P2 {
  const ns = [...p.niveles].sort((a, b) => a.cota - b.cota);
  if (!ns.some(n => n.dx || n.dy)) return () => ({ x: 0, y: 0 });
  const de = (n: typeof ns[number]) => ({ x: n.dx ?? 0, y: n.dy ?? 0 });
  return z => {
    if (z <= ns[0].cota) return de(ns[0]);
    for (let k = 0; k + 1 < ns.length; k++) {
      const a = ns[k], b = ns[k + 1];
      if (z <= b.cota + 1e-9) { const t = b.cota > a.cota ? (z - a.cota) / (b.cota - a.cota) : 1; return { x: (a.dx ?? 0) + ((b.dx ?? 0) - (a.dx ?? 0)) * t, y: (a.dy ?? 0) + ((b.dy ?? 0) - (a.dy ?? 0)) * t }; }
    }
    return de(ns[ns.length - 1]);
  };
}
/** el corrimiento (dx, dy) del nivel que contiene la altura z: el de cota más alta que no pasa z (0 sin perfil) */
let corrimientoActual: (z: number) => P2 = () => ({ x: 0, y: 0 });
function corrimientoDe(p: { niveles: { cota: number; dx?: number | null; dy?: number | null }[] }): (z: number) => P2 {
  const ns = [...p.niveles].sort((a, b) => a.cota - b.cota);
  if (!ns.some(n => n.dx || n.dy)) return () => ({ x: 0, y: 0 });
  return z => { let r = { x: 0, y: 0 }; for (const n of ns) if (n.cota <= z + 1e-6) r = { x: n.dx ?? 0, y: n.dy ?? 0 }; return r; };
}
/**
 * Prisma deformable: una planta (polígono) repetida en varias cotas. Las posiciones se recalculan con mover()
 * sin rehacer la geometría (sirve para animar).
 */
class Prisma {
  malla: THREE.Mesh; bordes: THREE.LineSegments; conBordes = true;
  private base: number[] = []; private baseB: number[] = [];
  /** normales de cada vértice, en planta (x, y, z arriba): suaves donde el contorno dobla poco (curvas), planas en las esquinas */
  private norm: number[] = [];
  constructor(pol: P2[], zs: number[], mat: THREE.Material, matB: THREE.LineBasicMaterial, private zMover?: number, huecos: P2[][] = [], corr: (z: number) => P2 = corrimientoActual,
    /** una columna inclinada: a dónde va cada punto del contorno a la cota z (los lados quedan alabeados) */
    enZ: ((q: P2, z: number) => P2) | null = null) {
    const E = enZ ?? ((q: P2) => q);
    // torre con perfil (Diseño → Perfil): cada tramo se corre lo que se corre su nivel respecto de PB
    const cs = zs.slice(0, -1).map((z, k) => corr((z + zs[k + 1]) / 2));
    const csz = (z: number) => corr(z === zs[0] ? (zs[0] + zs[1]) / 2 : (zs[zs.length - 2] + zs[zs.length - 1]) / 2);
    let dk: P2 = { x: 0, y: 0 };
    const tri = (a: [number, number, number], b: [number, number, number], c: [number, number, number]) => this.base.push(a[0] + dk.x, a[1] + dk.y, a[2], b[0] + dk.x, b[1] + dk.y, b[2], c[0] + dk.x, c[1] + dk.y, c[2]);
    const n = pol.length;
    // normales de los lados: la de cada arista, hacia afuera del sólido; en un vértice donde el contorno dobla menos de
    // 30° (una curva discretizada) se promedian con la arista vecina, así la luz pasa sin escalones; en una esquina, no
    const nrm = (...v: number[]) => this.norm.push(...v);
    const area = (a: P2[]) => a.reduce((s, p, i) => { const q = a[(i + 1) % a.length]; return s + p.x * q.y - q.x * p.y; }, 0);
    const lisa = Math.cos((30 * Math.PI) / 180);
    [pol, ...huecos].forEach((anillo, ia) => {
      const m = anillo.length, sg = (area(anillo) >= 0 ? 1 : -1) * (ia === 0 ? 1 : -1);
      const ne = anillo.map((p, i) => { const q = anillo[(i + 1) % m], dx = q.x - p.x, dy = q.y - p.y, L = Math.hypot(dx, dy) || 1; return { x: (sg * dy) / L, y: (-sg * dx) / L }; });
      const junto = (a: P2, b: P2) => { if (a.x * b.x + a.y * b.y < lisa) return a; const x = a.x + b.x, y = a.y + b.y, L = Math.hypot(x, y) || 1; return { x: x / L, y: y / L }; };
      for (let k = 0; k + 1 < zs.length; k++) for (let i = 0; i < m; i++) {
        const p = anillo[i], q = anillo[(i + 1) % m], z0 = zs[k], z1 = zs[k + 1];
        let np = junto(ne[i], ne[(i - 1 + m) % m]), nq = junto(ne[i], ne[(i + 1) % m]);
        dk = cs[k];
        if (enZ) {
          const zm = (z0 + z1) / 2, gira = (v: P2) => { const a = E({ x: p.x + v.x, y: p.y + v.y }, zm), b = E(p, zm); return { x: a.x - b.x, y: a.y - b.y }; };
          np = gira(np); nq = gira(nq);
          const p0 = E(p, z0), q0 = E(q, z0), p1 = E(p, z1), q1 = E(q, z1);
          tri([p0.x, p0.y, z0], [q0.x, q0.y, z0], [q1.x, q1.y, z1]); nrm(np.x, np.y, 0, nq.x, nq.y, 0, nq.x, nq.y, 0);
          tri([p0.x, p0.y, z0], [q1.x, q1.y, z1], [p1.x, p1.y, z1]); nrm(np.x, np.y, 0, nq.x, nq.y, 0, np.x, np.y, 0);
          continue;
        }
        tri([p.x, p.y, z0], [q.x, q.y, z0], [q.x, q.y, z1]); nrm(np.x, np.y, 0, nq.x, nq.y, 0, nq.x, nq.y, 0);
        tri([p.x, p.y, z0], [q.x, q.y, z1], [p.x, p.y, z1]); nrm(np.x, np.y, 0, nq.x, nq.y, 0, np.x, np.y, 0);
      }
    });
    // tapas: triangulación que sirve también para contornos cóncavos (siluetas en L, con arcos, etc.) y con huecos
    const todos = [...pol, ...huecos.flat()];
    const tris = n <= 4 && !huecos.length ? Array.from({ length: n - 2 }, (_, i) => [0, i + 1, i + 2]) : THREE.ShapeUtils.triangulateShape(pol.map(p => new THREE.Vector2(p.x, p.y)), huecos.map(h => h.map(p => new THREE.Vector2(p.x, p.y))));
    const horario = THREE.ShapeUtils.isClockWise(pol.map(p => new THREE.Vector2(p.x, p.y)));
    for (const [z, arriba] of [[zs[0], false], [zs[zs.length - 1], true]] as const) { dk = csz(z); tris.forEach(([i0, i1, i2]) => {
      const [ta, tb, tc] = [todos[i0], todos[i1], todos[i2]].map(q => E(q, z));
      const a: [number, number, number] = [ta.x, ta.y, z], b: [number, number, number] = [tb.x, tb.y, z], c: [number, number, number] = [tc.x, tc.y, z];
      // (el giro del triángulo, de acuerdo con su normal: si no, el 3D ilumina la tapa como si mirara para el otro lado)
      if (arriba === horario) tri(a, c, b); else tri(a, b, c);
      const nz = arriba ? 1 : -1; nrm(0, 0, nz, 0, 0, nz, 0, 0, nz);
    }); }
    // bordes: contorno arriba y abajo y, si es un rectángulo, las aristas verticales piso por piso
    const seg = (a: number[], b: number[]) => this.baseB.push(a[0] + dk.x, a[1] + dk.y, a[2], b[0] + dk.x, b[1] + dk.y, b[2]);
    for (const anillo of [pol, ...huecos]) for (const z of [zs[0], zs[zs.length - 1]]) for (let i = 0; i < anillo.length && ((dk = csz(z)), true); i++) { const a = E(anillo[i], z), b = E(anillo[(i + 1) % anillo.length], z); seg([a.x, a.y, z], [b.x, b.y, z]); }
    if (n <= 8) for (let k = 0; k + 1 < zs.length; k++) for (const p of pol) { dk = cs[k]; const a = E(p, zs[k]), b = E(p, zs[k + 1]); seg([a.x, a.y, zs[k]], [b.x, b.y, zs[k + 1]]); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.base.length), 3));
    const gb = new THREE.BufferGeometry();
    gb.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.baseB.length), 3));
    this.malla = new THREE.Mesh(g, mat);
    this.bordes = new THREE.LineSegments(gb, matB);
  }
  /**
   * Espectro de la deformada: cada vértice se pinta según su corrimiento real (traslación más giro, sin exagerar),
   * de blanco (casi cero) a verde (el mayor de la torre), como en la app de estéreo-estructuras.
   */
  colorear(r: Rototraslacion3D, maximo: number, blanco: THREE.Color, verde: THREE.Color) {
    const col = new Float32Array(this.base.length), c = new THREE.Color();
    for (let i = 0; i < this.base.length; i += 3) {
      const x = this.base[i], y = this.base[i + 1], z = this.zMover ?? this.base[i + 2];
      const q = desplazar(r, x, y, z, 1, 1);
      const t = maximo > 0 ? Math.min(1, Math.hypot(q.x - x, q.y - y) / maximo) : 0;
      c.copy(blanco).lerp(verde, Math.pow(t, 0.8));
      col[i] = c.r; col[i + 1] = c.g; col[i + 2] = c.b;
    }
    this.malla.geometry.setAttribute('color', new THREE.BufferAttribute(col, 3));
  }
  /** planta (x, y) y cota z → three (x, z, −y), con el movimiento de cada cota multiplicado por f */
  mover(r: Rototraslacion3D | null, f: number, fg = f) {
    const poner = (src: number[], attr: THREE.BufferAttribute) => {
      const a = attr.array as Float32Array;
      for (let i = 0; i < src.length; i += 3) {
        const q = r && f ? desplazar(r, src[i], src[i + 1], this.zMover ?? src[i + 2], f, fg) : { x: src[i], y: src[i + 1] };
        a[i] = q.x; a[i + 1] = src[i + 2]; a[i + 2] = -q.y;
      }
      attr.needsUpdate = true;
    };
    poner(this.base, this.malla.geometry.getAttribute('position') as THREE.BufferAttribute);
    // normales propias (planta → three: x, z, −y); el movimiento de la rototraslación es casi rígido y chico
    if (this.norm.length === this.base.length) {
      const na = new Float32Array(this.norm.length);
      for (let i = 0; i < this.norm.length; i += 3) { na[i] = this.norm[i]; na[i + 1] = this.norm[i + 2]; na[i + 2] = -this.norm[i + 1]; }
      this.malla.geometry.setAttribute('normal', new THREE.BufferAttribute(na, 3));
    } else this.malla.geometry.computeVertexNormals();
    this.malla.geometry.computeBoundingSphere();
    poner(this.baseB, this.bordes.geometry.getAttribute('position') as THREE.BufferAttribute);
    this.bordes.geometry.computeBoundingSphere();
  }
}

/** marca un objeto del 3D con su capa y su nombre (para exportar el modelo a Rhino o SketchUp por capas) */
function capa(o: THREE.Object3D, nombreCapa: string, nombre: string) { o.traverse(x => { x.userData.capa = nombreCapa; if (!x.name) x.name = nombre; }); }
/** cada barra del exo con su nombre y su clase (al exportar a SketchUp, cada barra es un grupo dentro de «Columnas», «Diagonales»…) */
const CLASES_EXO: Record<string, [string, string]> = { columna: ['Columna', 'Columnas'], diagonal: ['Diagonal', 'Diagonales'], viga: ['Viga', 'Vigas'], anillo: ['Anillo', 'Anillos'] };
function nombrarBarra(m: THREE.Object3D, clase: string, cuenta: Map<string, number>, extra = '') {
  const [uno, varios] = CLASES_EXO[clase] ?? ['Barra', 'Barras'], n = (cuenta.get(clase) ?? 0) + 1;
  cuenta.set(clase, n); m.name = `${uno} ${n}${extra}`; m.userData.ruta = [varios];
}
/** el grupo del último 3D armado (lo que se ve en la axonometría), para exportarlo */
let grupoVisible: THREE.Group | null = null;
export const modelo3DVisible = () => grupoVisible;

export interface Opciones3D {
  /** ¿mostrar la deformada? */
  deformada: () => boolean;
  /** datos de la rototraslación en altura (null si no hay piezas) */
  roto: () => Rototraslacion3D | null;
  /** rótulo con la exageración y los movimientos */
  rotulo?: boolean;
  /** nombres de las piezas, CR, ejes y cotas sobre el dibujo */
  etiquetas?: boolean;
  /** etapa «Vista 3D»: estilo, cortes y cámara (presentacion3d.ts) */
  presentacion?: () => Presentacion3D;
}

export function montar3D(cont: HTMLElement, op: Opciones3D) {
  // sin WebGL (algunos visores de HTML de Android, tablets viejas): el 3D no se dibuja, pero el resto de la app anda
  let renderer: THREE.WebGLRenderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); }
  catch {
    const aviso = document.createElement('div'); aviso.className = 'sin-3d';
    aviso.textContent = 'Este navegador no puede dibujar en 3D (no tiene WebGL). El cálculo, la planta y los diagramas funcionan igual; para ver el 3D abrí la app en Chrome.';
    cont.appendChild(aviso);
    return;
  }
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
  cont.appendChild(renderer.domElement);
  const info = document.createElement('div');
  info.className = 'info3d';
  info.hidden = true;
  cont.appendChild(info);
  // leyenda de la capa de tensiones (abajo a la izquierda)
  const leyT = document.createElement('div');
  leyT.className = 'leyenda-tensiones3d';
  leyT.hidden = true;
  cont.appendChild(leyT);
  // leyenda de las presiones del viento (botón «p»), con los casos de carga para elegir
  const leyP = document.createElement('div');
  leyP.className = 'leyenda-presiones3d';
  leyP.hidden = true;
  cont.appendChild(leyP);
  const capaEt = new CSS2DRenderer();
  capaEt.domElement.className = 'etiquetas3d';
  if (op.etiquetas) cont.appendChild(capaEt.domElement);
  const escena = new THREE.Scene();
  const camara = new THREE.PerspectiveCamera(40, 1, 0.5, 2000);
  // proyección paralela (axonometrías, isométrica, planta y alzados de la etapa «Vista 3D»)
  const orto = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 5000);
  let cam: THREE.PerspectiveCamera | THREE.OrthographicCamera = camara;
  const controles = new OrbitControls(camara, renderer.domElement);
  let hayQueDibujar = true;
  function pedirCuadro() { hayQueDibujar = true; }
  controles.enableDamping = true;
  // la rueda y el pellizco acercan hacia donde apunta el cursor (no hacia el centro de la torre): así se llega a un detalle
  controles.zoomToCursor = true;
  escena.add(new THREE.HemisphereLight(0xffffff, 0x8899aa, 1.6));
  const sol = new THREE.DirectionalLight(0xffffff, 1.4);
  sol.position.set(-60, 120, 80);
  escena.add(sol);
  const grupo = new THREE.Group();
  grupoVisible = grupo;
  escena.add(grupo);
  let encuadre = '';
  /** recorrido por dentro de un piso: quien camina, las teclas apretadas y el último cuadro (para la velocidad) */
  let caminante: Caminante | null = null, ultimoPaso = 0;
  const teclas = new Set<string>();
  let prismas: Prisma[] = [];
  let extras: { mover: (f: number) => void }[] = [];
  let roto: Rototraslacion3D | null = null;
  let fMax = 0, kGiro = 1;

  function fondo() { escena.background = new THREE.Color(css('--lienzo', '#ffffff')); }

  /** tensiones de la peor fibra de cada muro piso a piso y un material por color (escala simétrica en ± el mayor |σ|) */
  function mapaTensiones() {
    const { asig, corr } = estado.calculo, p = estado.proyecto;
    if (!asig || !corr) return null;
    const adm = TENSION_ADM(p.hormigon || 'H30');
    let fs;
    try { fs = fibrasDireccion(p, asig.piezas, corr, asig.filaNivel, estado.dir, adm, momentoTabiques(estado.dir)); } catch { return null; }
    const porMuro = peorFibraPorMuro(fs);
    if (!porMuro.size) return null;
    const todas = [...porMuro.values()].flat().map(x => x.sigma);
    // una escala por signo: la compresión llega a su máximo y la tracción al suyo (si no, la tracción casi no se ve)
    const maxC = Math.max(1, ...todas.map(x => -x)), maxT = Math.max(0, ...todas);
    const neutro = new THREE.Color(css('--tension-0', '#eceef0')), cTr = new THREE.Color(css('--traccion', '#e24b4a')), cCo = new THREE.Color(css('--compresion', '#378add'));
    const cache = new Map<string, THREE.MeshStandardMaterial>();
    const material = (sigma: number | null, sel: boolean) => {
      // 10 escalones por lado; el primero ya se distingue del gris de los muros que no toman este viento
      const paso = sigma === null ? 0 : sigma > 0 ? Math.max(1, Math.round((sigma / (maxT || 1)) * 10)) : -Math.max(1, Math.round((-sigma / maxC) * 10));
      const k = (sigma === null ? 'n' : String(paso)) + (sel ? 's' : '');
      let m = cache.get(k);
      if (!m) {
        const t = sigma === null ? 0 : 0.15 + 0.85 * (Math.abs(paso) / 10);
        const c = neutro.clone().lerp(paso > 0 ? cTr : cCo, t);
        m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.75, emissive: sel ? new THREE.Color(0x1f6f8b) : new THREE.Color(0), emissiveIntensity: 0.5 });
        cache.set(k, m);
      }
      return m;
    };
    return { porMuro, maxC, maxT, material, supera: todas.some(x => x < -adm) };
  }

  let construido = false, viejo = false;
  function construir() { medir('rearmar el 3D', construirSinMedir, () => `${grupo.children.length} objetos`); }
  function construirSinMedir() {
    if (!cont.isConnected) return;
    // modo con botón: con cambios sin calcular el 3D espera al botón «Calcular» (es lo que más recursos usa)
    if (estado.pendiente && construido) {
      if (!viejo) { viejo = true; cont.classList.add('vista-vieja'); }
      return;
    }
    construido = true; viejo = false; cont.classList.remove('vista-vieja');
    pedirCuadro();
    fondo();
    // (también los materiales y sus texturas: cada armado crea cientos y, sin liberarlos, la memoria de la placa crecía con cada cambio)
    const mats = new Set<THREE.Material>();
    grupo.traverse(o => { const m = o as THREE.Mesh; if (!m.geometry?.userData?.enCache) m.geometry?.dispose?.(); if (m.material) ([] as THREE.Material[]).concat(m.material).forEach(x => mats.add(x)); if (o instanceof CSS2DObject) o.element.remove(); });
    mats.forEach(x => { const t = (x as THREE.MeshStandardMaterial).map; if (t && !t.userData?.compartida) t.dispose(); x.dispose(); });
    grupo.clear();
    prismas = []; extras = [];
    const p = estado.proyecto;
    if (!p.niveles.length) return;
    corrimientoActual = corrimientoDe(p);
    const top = p.niveles[0].cota;
    const fondoCota = p.niveles[p.niveles.length - 1].cota;
    const def = op.deformada();
    roto = def ? op.roto() : null;
    let B = 0, L = 0;
    p.niveles.forEach(n => { B = n.B ?? B; L = n.L ?? L; });
    fMax = roto ? (estado.roto3d.exag ?? exageracionAuto(roto, B, L)) : 0;
    kGiro = roto ? (estado.roto3d.giro ?? giroExtraAuto(roto, fMax)) : 1;
    if (roto) { ultimaDeformada.auto = exageracionAuto(roto, B, L); ultimaDeformada.giroAuto = giroExtraAuto(roto, fMax); ultimaDeformada.f = fMax; ultimaDeformada.k = kGiro; }
    const cotas = p.niveles.map(n => n.cota).sort((a, b) => a - b);
    const tinta = new THREE.LineBasicMaterial({ color: new THREE.Color(css('--ink2', '#556')), transparent: true, opacity: 0.55 });
    // losas (con el espectro, también se pintan según su corrimiento)
    const espectro = !!roto && estado.capas.espectro;
    const matLosa = espectro
      ? new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, transparent: true, opacity: 0.9, roughness: 0.9, side: THREE.DoubleSide })
      : new THREE.MeshStandardMaterial({ color: 0xdfe3e6, transparent: true, opacity: def ? 0.4 : 0.55, roughness: 0.9, side: THREE.DoubleSide });
    const matSub = new THREE.MeshStandardMaterial({ color: 0xb9c0c6, transparent: true, opacity: 0.45, roughness: 0.9, side: THREE.DoubleSide });
    // las losas de los pisos que junta un nivel (el cálculo tiene lugar para 49 niveles): el 11º–12º y la corona del
    // Citicorp, los niveles del Hancock; en una «Envolvente» las recortan sus planos (la corona a 45°)
    const juntas = losasJuntas(p);
    p.niveles.forEach((n, iN) => {
      if (!estado.capas.losas || n.sinLosa) return;                  // un nivel sin losa (cúpula, corona) no tiene placa
      const pol = discretizarCurva(plantaDeNivel(p, iN).silueta);
      const hs = (p.huecosLosa ?? []).filter(hh => huecoEn(hh, n.cota) && hh.v.length >= 3).map(hh => hh.v.map(q => ({ x: q.x, y: q.y })));
      const dN = { x: n.dx ?? 0, y: n.dy ?? 0 };
      for (const { z, v } of [{ z: n.cota, v: pol }, ...juntas.filter(j => j.i === iN).map(j => ({ z: j.z, v: discretizarCurva(j.v) }))]) {
        // (un hueco que cruza el borde se resta del contorno; puede dejar la losa en más de una pieza)
        for (const pz of losaConHuecos(v, hs)) {
          const losa = new Prisma(pz.v, [z - espesorLosaEn(p, z), z], z < 0 ? matSub : matLosa, new THREE.LineBasicMaterial({ color: 0x7d8a94 }), z, pz.huecos, () => dN);
          capa(losa.malla, 'Losas', `Losa ${n.nombre}${z === n.cota ? '' : ` (piso de ${f2z(z)} m)`}`);
          losa.malla.userData.nivel = n.cota;
          prismas.push(losa);
        }
      }
    });
    // ascensores y plenos (artefactos.ts): las aristas del pasadizo de punta a punta y, en el ascensor, la cabina abajo
    if (estado.capas.losas && !roto && !def) agregarArtefactos(top, fondoCota);
    // vigas, ábacos y capiteles (entrepiso3d.ts): su propia capa
    if (estado.capas.entrepiso && !roto && !def) mallasEntrepiso(p, 0xcfd3d6, new THREE.Color(css('--ink2', '#5f6b76')).getHex()).forEach(({ obj, nombre }) => { capa(obj, 'Entrepiso', nombre); grupo.add(obj); });
    // barandas en los lados elegidos del borde de cada losa (solo dibujo; sin la deformada, que mueve las losas)
    if (estado.capas.losas && !roto) agregarBarandas();
    // fachada: una superficie que une la carpintería (o, si no hay, la losa) de cada nivel de PB a la azotea; muestra
    // el perfil, los lofts y las curvas como una piel continua (sin la deformada: ahí se mueven las losas)
    if (estado.capas.fachada && !roto) { const n0 = grupo.children.length; fachadaGuardada(false); grupo.children.slice(n0).forEach(o => capa(o, 'Fachada', 'Fachada')); }
    // (con la capa «Fachada» apagada) la carpintería (el cerramiento que ve el viento), si el proyecto la tiene: la misma
    // piel que la fachada (tramo por tramo: sin vidrio donde no hay carpintería, como la plaza del Citicorp, y bien unida
    // aunque el contorno cambie de forma, como una corona recortada), en vidrio liviano y sin la panelería
    else if (estado.capas.losas && !def && !roto && p.niveles.some(n => n.carpinteria && n.carpinteria.length >= 3)) { const n0 = grupo.children.length; fachadaGuardada(true); grupo.children.slice(n0).forEach(o => capa(o, 'Fachada', 'Carpintería')); }
    // techo de remate (techo.ts): la cubierta arriba de la azotea y sus cierres verticales; solo de diseño
    if (estado.capas.losas && !roto && p.techo && p.techo.tipo !== 'plano') agregarTecho();
    // muros
    const papeles = estado.calculo.asig?.papeles ?? {};
    const h = top - fondoCota;
    const zNivel = estado.nivelPlanta;
    if (zNivel !== null && !def) {
      const n = p.niveles.find(x => Math.abs(x.cota - zNivel) < 1e-6);
      if (n) {
        // con la forma de la losa del nivel (era un rectángulo B × L: en una planta curva o girada no coincidía)
        const iS = p.niveles.indexOf(n), dS = { x: n.dx ?? 0, y: n.dy ?? 0 };
        const resalte = new Prisma(discretizarCurva(plantaDeNivel(p, iS).silueta), [n.cota - 0.25, n.cota + 0.05], new THREE.MeshStandardMaterial({ color: 0x1f6f8b, transparent: true, opacity: 0.35, side: THREE.DoubleSide }), new THREE.LineBasicMaterial({ color: 0x1f6f8b }), n.cota, [], () => dS);
        prismas.push(resalte);
      }
    }
    // capa de tensiones: cada muro de las piezas del viento, piso por piso, con su peor fibra
    // también sobre la deformada: cada piso de cada muro, del color de su peor fibra, se mueve con la torre
    const tens = estado.capas.tensiones ? mapaTensiones() : null;
    leyT.hidden = !tens;
    leyT.classList.toggle('arriba', !!roto);            // con la deformada, abajo a la izquierda va el recuadro del giro
    if (tens) leyT.innerHTML = `<b>Peor fibra de cada piso · viento ${estado.dir}</b><div class="escala"><span>−${fmt(tens.maxC, 0)}</span><i class="c"></i><span>0</span>${tens.maxT > 0 ? `<i class="t"></i><span>+${fmt(tens.maxT, 1)}</span>` : ''}</div><small>${roto ? 'sobre la deformada exagerada · ' : ''}kg/cm² · compresión con sobrecarga${tens.maxT > 0 ? ' · tracción sin sobrecarga' : ' · no hay tracción'} · gris: no toma este viento${tens.supera ? ' · <b>⚠ supera σbk</b>' : ''}</small>`;
    p.muros.forEach(m => {
      // cada prisma del muro lleva su nombre (para exportar el modelo): con try/finally, también los que salen por «return»
      const k0 = prismas.length;
      try {
      const papel = papeles[m.id]?.[estado.dir] ?? 'sin pieza';
      const porPiso = tens?.porMuro.get(m.id);
      if (porPiso && porPiso.length) {
        // un prisma por piso, del color de su tensión (el muro de los subsuelos y el de arriba de la azotea quedan grises)
        const z0 = Math.max(fondoCota, m.zDesde ?? fondoCota), z1 = Math.min(top, m.zHasta ?? top);
        const zs = [z0, ...cotas.filter(z => z > z0 + 1e-6 && z < z1 - 1e-6), ...cambiosDeEspesor(m, z0, z1), z1].sort((a, b) => a - b).filter((z, i, a) => i === 0 || z - a[i - 1] > 1e-6);
        for (let k = 0; k + 1 < zs.length; k++) {
          const za = zs[k], zb = zs[k + 1], mm = muroEn(m, (za + zb) / 2);
          const f = [...porPiso].reverse().find(x => x.z <= za + 1e-6);
          const mat = tens!.material(f ? f.sigma : null, estado.seleccion === m.id);
          const pols: P2[][] = tipoDe(mm) === 'perfil' ? [discretizarCurva(enPlanta(mm).v)] : tipoDe(mm) === 'tubo-circ'
            ? [circuloFino(mm.x, mm.y, mm.largo / 2)]
            : rectangulos(mm).map(r => [{ x: r.x - r.ax / 2, y: r.y - r.ay / 2 }, { x: r.x + r.ax / 2, y: r.y - r.ay / 2 }, { x: r.x + r.ax / 2, y: r.y + r.ay / 2 }, { x: r.x - r.ax / 2, y: r.y + r.ay / 2 }]);
          const hs = tipoDe(mm) === 'perfil' ? (enPlanta(mm).huecos ?? []).map(hh => discretizarCurva(hh)) : [];
          pols.forEach(pol => { const pr = new Prisma(pol, [za, zb], mat, tinta, undefined, hs); pr.conBordes = true; prismas.push(pr); });
        }
        return;
      }
      const color = espectro ? new THREE.Color(0xffffff) : new THREE.Color(COLORES[papel] === '#FFFFFF' ? '#d9d9d9' : COLORES[papel]);
      const gira = !!m.gira?.tramos.length, entra = gira || entraEnCalculo(m, fondoCota, top);   // (lo que gira con la losa no toma viento, pero está)
      if (!entra && !estado.capas.fuera) return;
      const mat = new THREE.MeshStandardMaterial({ color, vertexColors: espectro, roughness: 0.7, transparent: !entra, opacity: entra ? 1 : 0.4,
        emissive: estado.seleccion === m.id ? new THREE.Color(0x1f6f8b) : new THREE.Color(0x000000), emissiveIntensity: 0.6 });
      const z0 = Math.max(fondoCota, m.zDesde ?? fondoCota), z1 = Math.min(top, m.zHasta ?? top);
      if (z1 - z0 <= 0) return;
      const zs = [z0, ...cotas.filter(z => z > z0 + 1e-6 && z < z1 - 1e-6), z1];
      // en hélice: un cuerpo por tramo de espesor, con los lados que van de losa a losa
      if (esInclinado(m)) {
        const ce = [z0, ...(m.espesores ?? []).map(t => t.desde).filter(z => z > z0 + 1e-6 && z < z1 - 1e-6).sort((a, b) => a - b), z1], quiebres = [...new Set([...zs, ...cambiosDeEspesor(m, z0, z1)])].sort((a, b) => a - b);
        for (let k = 0; k + 1 < ce.length; k++) {
          const pr = new Prisma(contornoBase(m, (ce[k] + ce[k + 1]) / 2, 6), quiebres.filter(z => z >= ce[k] - 1e-6 && z <= ce[k + 1] + 1e-6), mat, tinta, undefined, [], undefined, (q, z) => puntoQueGira(m, z)(q));
          pr.conBordes = true; prismas.push(pr);
        }
        return;
      }
      if (tipoDe(m) === 'perfil' && !gira && !(m.aberturas?.length && m.receta)) {
        const pp = enPlanta(m), ext = discretizarCurva(pp.v), hs = (pp.huecos ?? []).map(hh => discretizarCurva(hh));
        const pr = new Prisma(ext, zs, mat, tinta, undefined, hs); pr.conBordes = def; prismas.push(pr);
        return;
      }
      // con puertas o ventanas: piso por piso, el elemento con sus huecos, el antepecho abajo y el dintel arriba
      if (m.aberturas?.length) {
        const pisos = [z0, ...zs.filter(z => z > z0 + 1e-6 && z < z1 - 1e-6), z1];
        for (let k = 0; k + 1 < pisos.length; k++) {
          const za = pisos[k], zb = pisos[k + 1], mm = muroEn(m, (za + zb) / 2);
          // debajo de PB (subsuelos) el elemento va entero
          const trozos = za >= 0 ? prismasCalados(mm, za, zb) : [];
          if (trozos.length) trozos.forEach(t => { const pr = new Prisma(t.pol, [t.za, t.zb], mat, tinta); pr.conBordes = true; prismas.push(pr); });
          else solidosEnAltura({ ...mm, aberturas: null }, 0).forEach(pol => { const pr = new Prisma(pol, [za, zb], mat, tinta); pr.conBordes = def; prismas.push(pr); });
        }
        return;
      }
      // con espesor por tramos, un prisma por tramo (el muro se afina en altura)
      const cortes = [z0, ...cambiosDeEspesor(m, z0, z1), z1];
      for (let k = 0; k + 1 < cortes.length; k++) {
        const za = cortes[k], zb = cortes[k + 1], mm = muroEn(m, (za + zb) / 2);
        const zsT = [za, ...zs.filter(z => z > za + 1e-6 && z < zb - 1e-6), zb];
        const pols: P2[][] = tipoDe(mm) === 'tubo-circ'
          ? [circuloFino(mm.x, mm.y, mm.largo / 2)]
          : tipoDe(mm) === 'perfil' ? [discretizarCurva(enPlanta(mm).v)]
          : rectangulos(mm).map(r => [{ x: r.x - r.ax / 2, y: r.y - r.ay / 2 }, { x: r.x + r.ax / 2, y: r.y - r.ay / 2 }, { x: r.x + r.ax / 2, y: r.y + r.ay / 2 }, { x: r.x - r.ax / 2, y: r.y + r.ay / 2 }]);
        const hs = tipoDe(mm) === 'perfil' ? (enPlanta(mm).huecos ?? []).map(hh => discretizarCurva(hh)) : [];
        pols.forEach(pol => { const pr = new Prisma(pol, zsT, mat, tinta, undefined, hs); pr.conBordes = def || cortes.length > 2; prismas.push(pr); });
      }
      } finally { prismas.slice(k0).forEach(pr => { capa(pr.malla, 'Muros', `Muro ${m.id}`); pr.malla.userData.muro = m.id; }); }
    });
    if (espectro && roto) {
      // el mayor corrimiento real de la torre: el de la esquina más alejada del CR en la azotea
      const maximo = Math.max(movMaximo(roto, B, L), 1e-12);
      const blanco = new THREE.Color(0xffffff), verde = new THREE.Color(css('--deformada', '#1d9e75'));
      prismas.forEach(pr => { if (!(pr.malla.material as THREE.MeshStandardMaterial).vertexColors) return; pr.colorear(roto!, maximo, blanco, verde); });
    }
    // lo que no es losa es muro (para exportar el modelo por capas)
    prismas.forEach(pr => {
      if (!pr.malla.userData.capa) capa(pr.malla, 'Muros', 'Muro');
      // las aristas, del mismo muro o losa (la etapa «Vista 3D» las oculta o las aclara con aislar y rayos X)
      pr.bordes.userData.capa = pr.malla.userData.capa; pr.bordes.userData.muro = pr.malla.userData.muro;
      grupo.add(pr.malla); if (pr.conBordes) grupo.add(pr.bordes);
    });
    // presiones del viento sobre las fachadas (simulador de viento, etapa V1): sin la deformada
    const pres = estado.capas.presiones && !roto ? capaPresiones() : null;
    leyP.hidden = !pres;
    leyP.classList.add('arriba');                       // arriba: abajo quedan el corte y la base, y la leyenda de σ
    if (pres) { pres.objetos.forEach(o => grupo.add(o)); leyendaPresiones(leyP, pres); }
    // viento
    const largo = 8;
    const dirV = estado.dir === 'A' ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(1, 0, 0);
    const origen = estado.dir === 'A' ? new THREE.Vector3(0, top * 0.6, L / 2 + largo + 3) : new THREE.Vector3(-B / 2 - largo - 3, top * 0.6, 0);
    if (estado.capas.viento) grupo.add(new THREE.ArrowHelper(dirV, origen, largo, new THREE.Color(css('--carga', '#e07b00')).getHex(), 2.5, 1.6));
    if (estado.proyecto.exo && estado.capas.exo && !roto) { const n0 = grupo.children.length; agregarExo(); juntarBarras(grupo.children.slice(n0), grupo).forEach(o => capa(o, 'Exoesqueleto', 'Exoesqueleto')); grupo.children.slice(n0).forEach(o => capa(o, 'Exoesqueleto', 'Barra')); }   // (las barras, en una malla por material: ver juntarBarras.ts)
    if (roto) agregarRoto(roto, B, L, top, fondoCota, cotas);
    if (roto && op.etiquetas && estado.roto3d.rotulos) agregarRotulos(roto, B, L, top, fondoCota);
    mover(fMax);
    // la cámara se vuelve a encuadrar cuando cambia el tamaño de la torre (no al mover un muro)
    const clave = [B, L, top, fondoCota].map(v => v.toFixed(1)).join('|') + (roto ? estado.dir : '');
    medidas = { B, L, h, top, fondoCota };
    // la etapa «Vista 3D»: estilo, cortes y cámara (la cámara cambia de proyección o de punto de vista: se encuadra)
    if (op.presentacion) {
      // adentro de un piso, la torre entera y junta: sin corte, sin pisos separados, sin render parcial ni aislar
      const pr0 = op.presentacion();
      const pr: Presentacion3D = caminante ? { ...pr0, corte: { ...pr0.corte, tipo: 'no' }, separar: 0, parcial: { ...pr0.parcial, activo: false }, aislar: { ...pr0.aislar, modo: 'no' } } : pr0;
      const { extra, refs } = aplicarPresentacion({ grupo, renderer, sol, medidas: { B, L, top, fondoCota }, corr: corrimientoActual,
        colores: { tinta: css('--ink', '#222'), poche: css('--ink', '#2b2f33'), plano: css('--deformada', '#2a9d5c'), suave: css('--ink2', '#5f6b76'), fondo: css('--lienzo', '#ffffff'), acento: css('--corte', '#7f77dd') } }, pr);
      // pisos separados: la torre crece (el encuadre la toma entera)
      if (extra > 0) medidas = { ...medidas, top: medidas.top + extra, h: medidas.h + extra };
      // las referencias del corte (cotas, ejes, títulos) entran en el encuadre
      if (refs) { const f = Math.min(medidas.fondoCota, refs.min.y), t = Math.max(medidas.top, refs.max.y); medidas = { ...medidas, B: Math.max(medidas.B, 2 * Math.max(-refs.min.x, refs.max.x)), L: Math.max(medidas.L, 2 * Math.max(-refs.min.z, refs.max.z)), fondoCota: f, top: t, h: t - f }; }
      const claveCam = `${pr.proyeccion}|${pr.vista}|${pr.corte.tipo}|${pr.corte.tipo === 'planta' ? pr.corte.z.toFixed(1) : ''}|${pr.separar}|${refs ? `r${refs.min.y.toFixed(0)}` : ''}`;
      if (claveCam !== camaraPres) { camaraPres = claveCam; encuadre = ''; }
    }
    if (caminante) { caminante.refrescar(estado.proyecto); opacarLosas(); caminante.aplicar(camara); }
    else if (clave !== encuadre) { encuadrar(); encuadre = clave; }
    rotular();
  }
  let camaraPres = '';

  /**
   * Exoesqueleto: las cuatro caras como tubos de acero. Las dos caras paralelas al viento elegido se pintan con su
   * esfuerzo normal (tracción o compresión, más intenso cuanto mayor |N|); las otras dos, en gris acero.
   */
  /**
   * diagrid circular (30 St Mary Axe): las barras sobre la fachada real. El color es el esfuerzo de un tubo de n barras
   * con el momento que toma el exo en esa altura (rojo tracción del lado del viento, azul compresión del otro) más el
   * peso de las losas que apoyan en él; es la lectura del cálculo con caras planas, repartida en la vuelta.
   */
  function agregarExoCircular(dc: DiagridCircular) {
    const acero = new THREE.Color(css('--ink2', '#6b7480')), cT = new THREE.Color(css('--traccion', '#e24b4a')), cC = new THREE.Color(css('--compresion', '#378add'));
    const def = estado.proyecto.exo!, { N, Nmax } = esfuerzosCircular(dc);
    const matAnillo = new THREE.MeshStandardMaterial({ color: acero, roughness: 0.45, metalness: 0.3 });
    const cuenta = new Map<string, number>();
    dc.barras.forEach((b, i) => {
      const anillo = b.clase === 'anillo';
      const mat = anillo ? matAnillo : new THREE.MeshStandardMaterial({ color: colorEsfuerzo(acero, cT, cC, N[i], Nmax), roughness: 0.45, metalness: 0.3 });
      const m = cilindro(b.a, b.b, radioBarra(anillo ? 'anillo' : 'diagonal', anillo ? def.viga?.b : def.diagonal?.b), mat);
      if (!m) return;
      nombrarBarra(m, b.clase, cuenta); m.userData.N = N[i];
      grupo.add(m);
    });
  }

  /**
   * ficha M: la malla sobre la fachada real, cada barra con su esfuerzo del viento elegido (tracción en rojo, compresión
   * en azul, más intenso cuanto mayor |N|); los anillos y las barras que no trabajan con ese viento, en gris acero
   */
  function agregarExoMalla(): boolean {
    const bm = barrasMalla();
    if (!bm) return false;
    const acero = new THREE.Color(css('--ink2', '#6b7480')), cT = new THREE.Color(css('--traccion', '#e24b4a')), cC = new THREE.Color(css('--compresion', '#378add'));
    const matGris = new THREE.MeshStandardMaterial({ color: acero, roughness: 0.45, metalness: 0.3 });
    const cuenta = new Map<string, number>();
    bm.barras.forEach(b => {
      if (b.quitada) return;
      const mat = b.N === undefined ? matGris : new THREE.MeshStandardMaterial({ color: colorEsfuerzo(acero, cT, cC, b.N, bm.Nmax), roughness: 0.45, metalness: 0.3 });
      const m = cilindro(b.a, b.b, radioBarra(b.clase, b.lado), mat);
      if (!m) return;
      nombrarBarra(m, b.clase, cuenta); if (b.N !== undefined) m.userData.N = b.N;
      grupo.add(m);
    });
    return true;
  }

  function agregarExo() {
    if (estado.proyecto.exo?.tipo === 'M') { agregarExoMalla(); return; }
    const dc = diagridCircular(estado.proyecto);
    if (dc) { agregarExoCircular(dc); return; }
    const caras = (['A', 'B'] as const).map(dir => ({ dir, d: datosExo(dir) }));
    // N > 0 tracción (rojo, --traccion) y N < 0 compresión (azul, --compresion), como en el alzado de la etapa 08
    const acero = new THREE.Color(css('--ink2', '#6b7480')), cT = new THREE.Color(css('--traccion', '#e24b4a')), cC = new THREE.Color(css('--compresion', '#378add'));
    const radio = { columna: 0.32, diagonal: 0.2, viga: 0.24 } as const;
    const eje = new THREE.Vector3(0, 1, 0);
    // las columnas que arrancan en PB siguen por los subsuelos hasta la platea (el viento se calcula empotrado en PB; el
    // tramo de abajo lleva su peso a la fundación): una vez por posición en planta (las esquinas son de dos caras)
    const zFundExo = estado.proyecto.niveles[estado.proyecto.niveles.length - 1]?.cota ?? 0;
    const bajadas = new Set<string>();
    const matBajada = new THREE.MeshStandardMaterial({ color: acero, roughness: 0.45, metalness: 0.3 });
    const cilindros = new Map<number, THREE.CylinderGeometry>(), materiales = new Map<string, THREE.MeshStandardMaterial>();
    const cuenta = new Map<string, number>();
    const cilindroU = (r: number) => { let g = cilindros.get(r); if (!g) cilindros.set(r, (g = new THREE.CylinderGeometry(r, r, 1, 8))); return g; };
    const materialBarra = (activa: boolean, signo: number, tono: number) => {
      const k = `${activa ? 1 : 0}|${signo}|${tono}`;
      let m = materiales.get(k);
      if (!m) {
        const col = activa ? acero.clone().lerp(signo >= 0 ? cT : cC, 0.35 + (0.65 * tono) / 32) : acero;
        materiales.set(k, (m = new THREE.MeshStandardMaterial({ color: col, roughness: 0.45, metalness: 0.3, transparent: !activa, opacity: activa ? 1 : 0.55 })));
      }
      return m;
    };
    caras.forEach(({ dir, d }) => {
      if (!d) return;
      const activa = dir === estado.dir;
      const Nmax = Math.max(...d.r.caras[0].esfuerzos.map(e => Math.abs(e.N)), 1e-9);
      // viento A: las caras van en x = ±t y la cara corre a lo largo de y; viento B: en y = ±t, a lo largo de x
      const aPlanta = (s2: number, t: number) => (dir === 'A' ? { x: t, y: s2 } : { x: s2, y: t });
      d.r.caras.forEach(c => c.esfuerzos.forEach(e => {
        if (e.nucleo) return;                               // ficha F: el núcleo ya está (son los tabiques)
        if ((e.fraccion ?? 1) !== 1 && d.def.tipo !== 'F') return;   // las alas son los mástiles de las otras caras: se dibujan con ellas
        // caras que siguen la planta (Hancock): la cara se mete hacia adentro con la altura
        const interp = (vs: number[], z: number) => {
          const zs = d.r.zs, k = zs.findIndex(zz => zz >= z - 1e-9);
          return k <= 0 ? vs[Math.max(0, k)] : vs[k - 1] + (vs[k] - vs[k - 1]) * ((z - zs[k - 1]) / (zs[k] - zs[k - 1] || 1));
        };
        // torre inclinada: la cara también se corre de costado con su nivel (tc)
        const tEn = (z: number) => (d.ts ? Math.sign(c.t) * interp(d.ts, z) : c.t) + (d.tc ? interp(d.tc, z) : 0);
        const pa = aPlanta(e.a.s, tEn(e.a.z)), pb = aPlanta(e.b.s, tEn(e.b.z));
        const A = new THREE.Vector3(pa.x, e.a.z, -pa.y), Bv = new THREE.Vector3(pb.x, e.b.z, -pb.y);
        const L = A.distanceTo(Bv);
        if (L < 1e-6) return;
        // (un cilindro de alto 1 por radio, estirado, y un material por color: con miles de barras, uno por barra era lo
        //  que más tardaba en armar el 3D; el color va en 32 tonos por signo, que a la vista son continuos)
        const tono = activa ? Math.round(32 * Math.min(1, Math.abs(e.N) / Nmax)) : 0, signo = e.N >= 0 ? 1 : -1;
        const m = new THREE.Mesh(cilindroU(+radioBarra(e.clase, e.sec?.b).toFixed(3)), materialBarra(activa, signo, tono));
        m.scale.y = L;
        m.position.copy(A.clone().add(Bv).multiplyScalar(0.5));
        m.quaternion.setFromUnitVectors(eje, Bv.clone().sub(A).normalize());
        nombrarBarra(m, e.clase, cuenta, ` (cara ${dir === 'A' ? 'x' : 'y'}${c.t < 0 ? '−' : '+'})`);
        if (activa) m.userData.N = e.N;   // (el esfuerzo con el viento elegido, para los planos del exo)
        grupo.add(m);
        const zPBexo = d.r.zs[0];
        if (e.clase === 'columna' && zFundExo < zPBexo - 0.05) {
          const pie = Math.abs(e.a.z - zPBexo) < 1e-6 ? A : Math.abs(e.b.z - zPBexo) < 1e-6 ? Bv : null;
          const k = pie ? `${pie.x.toFixed(2)},${pie.z.toFixed(2)}` : '';
          if (pie && !bajadas.has(k)) {
            bajadas.add(k);
            const h = zPBexo - zFundExo;
            const b = new THREE.Mesh(new THREE.CylinderGeometry(radio.columna, radio.columna, h, 8), matBajada);
            b.position.set(pie.x, zPBexo - h / 2, pie.z);
            b.name = `Columna ${bajadas.size} bajo PB (hasta la platea)`; b.userData.ruta = ['Columnas'];
            grupo.add(b);
          }
        }
      }));
    });
    // ficha F: el cinturón, un anillo por el perímetro arriba y abajo de cada brazo
    const dA = caras[0].d, dB = caras[1].d;
    if (dA && dB && dA.def.tipo === 'F' && dA.def.cinturon !== false) {
      const hy = dA.ancho / 2, hx = dB.ancho / 2;
      const mat = new THREE.MeshStandardMaterial({ color: acero, roughness: 0.45, metalness: 0.3 });
      let nc = 0;
      const tubo = (a: THREE.Vector3, b: THREE.Vector3) => { const L = a.distanceTo(b); const m = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, L, 8), mat); m.position.copy(a.clone().add(b).multiplyScalar(0.5)); m.quaternion.setFromUnitVectors(eje, b.clone().sub(a).normalize()); m.name = `Cinturón ${++nc}`; m.userData.ruta = ['Cinturón']; grupo.add(m); };
      nivelesOutrigger(dA.def, dA.r.zs).forEach(k => [dA.r.zs[k], dA.r.zs[k - 1]].forEach(z => {
        const p = [[-hx, -hy], [hx, -hy], [hx, hy], [-hx, hy]].map(([x, y]) => new THREE.Vector3(x, z, -y));
        p.forEach((q, i) => tubo(q, p[(i + 1) % 4]));
      }));
    }
  }

  /**
   * barandas (barandas.ts): en cada tramo elegido del borde de la losa, 4 cm hacia adentro. Vidrio: un paño corrido con
   * pasamanos arriba. Metálica: pasamanos, dos barras y parantes cada 1,5 m. Cada tramo es un objeto (capa «Barandas»).
   */
  function agregarBarandas() {
    const p = estado.proyecto;
    // (el vidrio, apenas visible: con 0,16 y celeste claro se leía como una losa maciza que tapaba la de abajo)
    const matV = new THREE.MeshStandardMaterial({ color: 0xc9d8de, transparent: true, opacity: 0.09, roughness: 0.05, metalness: 0.2, side: THREE.DoubleSide, depthWrite: false });
    // la chapa perforada: un paño metálico que deja ver a medias; el hormigón, gris claro mate
    const matP = new THREE.MeshStandardMaterial({ color: 0x6d747b, transparent: true, opacity: 0.55, roughness: 0.6, metalness: 0.5, side: THREE.DoubleSide, depthWrite: false });
    const matH = new THREE.MeshStandardMaterial({ color: 0xc9c6bf, roughness: 0.95, side: THREE.DoubleSide });
    /** una barra de sección cuadrada de lado 2r de a a b (sus triángulos en «pos») */
    const barra = (pos: number[], a: THREE.Vector3, b: THREE.Vector3, r: number) => {
      const d = b.clone().sub(a); if (d.length() < 1e-6) return;
      const u = Math.abs(d.y) > 0.9 * d.length() ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
      const e1 = new THREE.Vector3().crossVectors(d, u).normalize().multiplyScalar(r), e2 = new THREE.Vector3().crossVectors(d, e1).normalize().multiplyScalar(r);
      const esq = [e1.clone().add(e2), e1.clone().sub(e2), e1.clone().negate().sub(e2), e1.clone().negate().add(e2)];
      for (let k = 0; k < 4; k++) {
        const p0 = a.clone().add(esq[k]), p1 = a.clone().add(esq[(k + 1) % 4]), q0 = b.clone().add(esq[k]), q1 = b.clone().add(esq[(k + 1) % 4]);
        pos.push(...p0.toArray(), ...p1.toArray(), ...q1.toArray(), ...p0.toArray(), ...q1.toArray(), ...q0.toArray());
      }
    };
    const malla = (pos: number[], mat: THREE.Material, nombre: string, ruta: string[]) => {
      if (!pos.length) return;
      const g = suavizar((() => { const g0 = new THREE.BufferGeometry(); g0.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); return g0; })());
      const m = new THREE.Mesh(g, mat); m.name = nombre; m.userData.ruta = ruta; capa(m, 'Barandas', nombre); grupo.add(m);
    };
    p.niveles.forEach((n, iN) => {
      if (!n.barandas || n.sinLosa) return;
      const v = plantaDeNivel(p, iN).silueta, H = n.barandas.alto ?? ALTO_BARANDA;
      const dN = { x: n.dx ?? 0, y: n.dy ?? 0 }, z = n.cota;
      // sentido del contorno (para saber de qué lado es «adentro»)
      const area = v.reduce((s2, a, k) => { const b = v[(k + 1) % v.length]; return s2 + a.x * b.y - b.x * a.y; }, 0), sg = area >= 0 ? 1 : -1;
      tramosBaranda(v, n.barandas).forEach((t, k) => {
        const ps = t.puntos, m = ps.length;
        // cada punto, 4 cm hacia adentro (la normal media de sus dos lados)
        const adentro = ps.map((q, j) => {
          const a = ps[j === 0 ? (t.cerrado ? m - 1 : 0) : j - 1], b = ps[j === m - 1 ? (t.cerrado ? 0 : m - 1) : j + 1];
          let dx = b.x - a.x, dy = b.y - a.y; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
          return { x: q.x - sg * dy * 0.04 + dN.x, y: q.y + sg * dx * 0.04 + dN.y };
        });
        const P = (q: { x: number; y: number }, h: number) => new THREE.Vector3(q.x, z + h, -q.y);
        const seq = t.cerrado ? [...adentro, adentro[0]] : adentro;
        const pv: number[] = [], pm: number[] = [], ph: number[] = [];
        const tipo = n.barandas!.tipo ?? 'vidrio';
        const cuad = (dst: number[], a0: THREE.Vector3, b0: THREE.Vector3, b1: THREE.Vector3, a1: THREE.Vector3) => dst.push(...a0.toArray(), ...b0.toArray(), ...b1.toArray(), ...a0.toArray(), ...b1.toArray(), ...a1.toArray());
        /** parantes (o barrotes) cada «paso» m a lo largo del tramo, y en las puntas */
        const parantes = (paso: number, r: number, h0 = 0, h1 = H) => {
          let rec = 0, sig = 0;
          for (let j = 0; j < seq.length; j++) {
            if (j) {
              const a = seq[j - 1], b = seq[j], L = Math.hypot(b.x - a.x, b.y - a.y);
              // dentro del tramo, cada «paso» (los barrotes van parejos aunque el lado sea largo)
              while (sig < rec + L - 1e-6) { const tt = (sig - rec) / (L || 1); const q = { x: a.x + (b.x - a.x) * tt, y: a.y + (b.y - a.y) * tt }; if (sig > 1e-6) barra(pm, P(q, h0), P(q, h1), r); sig += paso; }
              rec += L;
            }
            if (j === 0 || (j === seq.length - 1 && !t.cerrado)) barra(pm, P(seq[j], h0), P(seq[j], h1), r * 1.2);
          }
        };
        if (tipo === 'hormigon') {
          // antepecho macizo, una sola pieza: la cara de afuera casi al ras del borde de la losa (con las esquinas
          // salientes redondeadas o en chanfle), la de adentro «espesor» hacia adentro en inglete, la tapa y las cabezas
          const e = n.barandas!.espesor ?? ESPESOR_ANTEPECHO, { fuera, dentro } = antepecho(adentro, t.cerrado, Math.max(0.03, e - 0.04), sg, n.barandas!.esquina ?? 'redonda');
          const m2 = fuera.length, hasta = t.cerrado ? m2 : m2 - 1;
          for (let j = 0; j < hasta; j++) {
            const k2 = (j + 1) % m2, a = fuera[j], b = fuera[k2], a2 = dentro[j], b2 = dentro[k2];
            cuad(ph, P(a, 0), P(b, 0), P(b, H), P(a, H)); cuad(ph, P(b2, 0), P(a2, 0), P(a2, H), P(b2, H)); cuad(ph, P(a, H), P(b, H), P(b2, H), P(a2, H));
          }
          if (!t.cerrado) { cuad(ph, P(dentro[0], 0), P(fuera[0], 0), P(fuera[0], H), P(dentro[0], H)); cuad(ph, P(fuera[m2 - 1], 0), P(dentro[m2 - 1], 0), P(dentro[m2 - 1], H), P(fuera[m2 - 1], H)); }
        }
        for (let j = 0; tipo !== 'hormigon' && j + 1 < seq.length; j++) {
          const a = seq[j], b = seq[j + 1];
          barra(pm, P(a, H), P(b, H), 0.025);                                    // pasamanos
          if (tipo === 'metalica') [0.45 * H, 0.1].forEach(h => barra(pm, P(a, h), P(b, h), 0.012));
          else if (tipo === 'barrotes') barra(pm, P(a, 0.08), P(b, 0.08), 0.015);
          else if (tipo === 'cables') for (let c = 1; c <= 7; c++) barra(pm, P(a, (H * c) / 8), P(b, (H * c) / 8), 0.003);
          else if (tipo === 'perforada') { barra(pm, P(a, 0.08), P(b, 0.08), 0.015); cuad(pv, P(a, 0.08), P(b, 0.08), P(b, H - 0.05), P(a, H - 0.05)); }
          else cuad(pv, P(a, 0.03), P(b, 0.03), P(b, H - 0.04), P(a, H - 0.04));
        }
        if (tipo === 'metalica') parantes(1.5, 0.02);
        else if (tipo === 'barrotes') parantes(0.12, 0.009, 0.08, H);
        else if (tipo === 'cables') parantes(1.2, 0.022);
        else if (tipo === 'perforada') parantes(1.5, 0.018);
        else if (tipo === 'vidrio') {
          // el vidrio va tomado por un perfil de base continuo (antes, soportes sueltos de 25 cm cada 1,5 m: parecían palitos)
          for (let j = 0; j + 1 < seq.length; j++) barra(pm, P(seq[j], 0.04), P(seq[j + 1], 0.04), 0.03);
        }
        const nombre = `Baranda ${n.nombre}${k ? ` ${k + 1}` : ''}`, ruta = [`Nivel ${n.nombre}`];
        const matMet = new THREE.MeshStandardMaterial({ color: new THREE.Color(COLOR_ACABADO[n.barandas!.acabado ?? 'bronce']), roughness: 0.4, metalness: 0.55 });
        malla(pm, matMet, nombre + ' (metal)', ruta);
        malla(pv, tipo === 'perforada' ? matP : matV, nombre + (tipo === 'perforada' ? ' (chapa perforada)' : ' (vidrio)'), ruta);
        malla(ph, matH, nombre + ' (hormigón)', ruta);
      });
    });
  }

  /** ascensores (pasadizo y cabina) y plenos: de su nivel de arranque a su nivel de llegada */
  function agregarArtefactos(top: number, fondo: number) {
    const p = estado.proyecto;
    (p.huecosLosa ?? []).filter(hh => hh.tipo && hh.v.length >= 3).forEach(hh => {
      const xs = hh.v.map(q => q.x), ys = hh.v.map(q => q.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      const z0 = Math.max(fondo, hh.zDesde ?? fondo), z1 = Math.min(top, hh.zHasta ?? top);
      if (!(z1 > z0)) return;
      const esq = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], pts: THREE.Vector3[] = [];
      esq.forEach(([x, y]) => pts.push(new THREE.Vector3(x, z0, -y), new THREE.Vector3(x, z1, -y)));
      const ln = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: new THREE.Color(css('--ink2', '#5f6b76')), transparent: true, opacity: 0.6 }));
      capa(ln, 'Losas', hh.nombre); grupo.add(ln);
      if (hh.tipo !== 'ascensor') return;
      // la cabina: 15 cm adentro del pasadizo, de 2,30 m de alto, en el nivel de abajo
      const m = 0.15, ax = x1 - x0 - 2 * m, ay = y1 - y0 - 2 * m;
      if (!(ax > 0.2 && ay > 0.2)) return;
      const cab = new THREE.Mesh(new THREE.BoxGeometry(ax, 2.3, ay), new THREE.MeshStandardMaterial({ color: 0x9aa3ab, metalness: 0.5, roughness: 0.4 }));
      cab.position.set((x0 + x1) / 2, z0 + 1.15, -(y0 + y1) / 2);
      capa(cab, 'Artefactos', `${hh.nombre} (cabina)`); cab.userData.ruta = ['Artefactos']; grupo.add(cab);
    });
  }

  /** la piel de la torre: con la panelería (capa «Fachada») o, liviano, un vidrio tenue sin paños ni grilla */
  /**
   * La fachada es lo más pesado del armado (corte de la piel en las losas, normales suaves, marcos): con el Gherkin,
   * unos 5 s. No depende del estilo, del corte ni de la cámara: se arma una vez por proyecto y se vuelve a poner
   * (las mismas geometrías, con materiales nuevos, porque la presentación los cambia). Cambiar de estilo ya no la rehace.
   */
  let cacheFachada: { clave: string; objs: THREE.Object3D[] } | null = null;
  function fachadaGuardada(liviano: boolean) {
    const clave = JSON.stringify([liviano, estado.capas.marcos, ['--ink', '--ink2', '--corte', '--dim', '--elegido', '--losa', '--marco', '--remate', '--techo'].map(v => css(v, ''))]) + JSON.stringify(estado.proyecto);
    if (!cacheFachada || cacheFachada.clave !== clave) {
      if (cacheFachada) cacheFachada.objs.forEach(o => o.traverse(x => { const m = x as THREE.Mesh; if (m.geometry) { soltarAristas(m.geometry); m.geometry.dispose(); } ([] as THREE.Material[]).concat(m.material ?? []).forEach(q => q.dispose()); }));
      const n0 = grupo.children.length;
      agregarFachada(liviano);
      const objs = grupo.children.slice(n0);
      objs.forEach(o => { grupo.remove(o); o.traverse(x => { const m = x as THREE.Mesh; if (m.geometry) m.geometry.userData.enCache = true; ([] as THREE.Material[]).concat(m.material ?? []).forEach(q => { const t = (q as THREE.MeshStandardMaterial).map; if (t) t.userData.compartida = true; }); }); });
      cacheFachada = { clave, objs };
    }
    cacheFachada.objs.forEach(o => {
      const c = o.clone(true);
      c.traverse(x => { const m = x as THREE.Mesh; if (m.material) m.material = Array.isArray(m.material) ? m.material.map(q => q.clone()) : m.material.clone(); });
      grupo.add(c);
    });
  }
  function agregarFachada(liviano = false) {
    const p = estado.proyecto;
    const bandas = bandasFachada(p, prepararSecciones);
    // torre inclinada (Diseño → Perfil): cada nivel se corre entero (dx, dy); entre dos niveles la piel pasa de un
    // corrimiento al otro (los contornos están en las coordenadas de cada nivel)
    const corr = corrimientoLineal(p);
    if (!bandas.length) return;
    // el vidrio con su tono (claro, verdoso, gris, bronce o espejado)
    const tono = p.paneleria?.vidrio ? COLOR_VIDRIO[p.paneleria.vidrio] : null;
    const vidrio = new THREE.MeshStandardMaterial({ color: new THREE.Color(tono?.color ?? css('--dim', '#8a949e')), transparent: true, opacity: tono?.opacidad ?? 0.28, roughness: 0.15, metalness: tono?.metal ?? 0.1, side: THREE.DoubleSide, depthWrite: false });
    // «partes»: qué triángulos son de cada piso o paño (la vista dibuja una malla sola; al exportar a SketchUp, cada parte es un grupo)
    type Parte = { ruta: string[]; ini: number; fin: number };
    const malla = (pos: number[], mat: THREE.Material, partes?: Parte[]) => { if (!pos.length) return; const g0 = new THREE.BufferGeometry(); g0.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); const g = suavizar(g0); const ms = new THREE.Mesh(g, mat); if (partes) ms.userData.partes = partes; grupo.add(ms); };
    const piso = (z: number) => { const n = p.niveles.find(q => Math.abs(q.cota - z) < 0.02); return n ? `piso ${n.nombre}` : `z = ${z.toFixed(2)} m`; };
    const parte = (l: Parte[], pos: number[], ruta: string[], f: () => void) => { const ini = pos.length / 3; f(); if (pos.length / 3 > ini) l.push({ ruta, ini, fin: pos.length / 3 }); };
    const lineas = (lin: number[], color: string, opacidad: number) => { if (!lin.length) return; const gl = new THREE.BufferGeometry(); gl.setAttribute('position', new THREE.Float32BufferAttribute(lin, 3)); grupo.add(new THREE.LineSegments(gl, new THREE.LineBasicMaterial({ color: new THREE.Color(color), transparent: opacidad < 1, opacity: opacidad }))); };
    const v3 = (q: { x: number; y: number; z?: number }, z = q.z ?? 0) => { const c = corr(z); return [q.x + c.x, z, -(q.y + c.y)]; };
    // el vidrio se interrumpe en cada losa (cortePiel.ts): es el dibujo, la carpintería sigue siendo una sola. Las losas
    // con su espesor y su planta; lo que pasa por delante del canto es frente de losa (ciego)
    const losasC: LosaCorte[] = [];
    {
      const juntas = losasJuntas(p);
      p.niveles.forEach((n, i) => {
        if (n.sinLosa || n.cota < -1e-6) return;
        losasC.push({ zb: n.cota - espesorLosaEn(p, n.cota), zt: n.cota, pol: discretizarCurva(plantaDeNivel(p, i).silueta) });
        juntas.filter(j => j.i === i).forEach(j => losasC.push({ zb: j.z - espesorLosaEn(p, j.z), zt: j.z, pol: discretizarCurva(j.v) }));
      });
    }
    const aPlanta = (x: number, h: number, z: number) => { const c = corr(h); return { x: x - c.x, y: -z - c.y }; };
    // muros y columnas que caen sobre la línea de la carpintería: la tapan (y donde tienen un vano, se ve el vidrio).
    // Piso por piso, los pedazos macizos de cada uno (convexos), solo los que tocan la piel de ese piso
    const bloques: Bloque[] = [];
    {
      const cotasN = [...new Set(p.niveles.map(n => n.cota))].filter(z => z >= -1e-6).sort((x, y) => x - y), zTop = cotasN[cotasN.length - 1] ?? 0;
      const convexos = (pol: P2[]): P2[][] => { const q = limpiar(pol); if (q.length < 3) return []; const cv = q.every((b, i) => { const a = q[(i - 1 + q.length) % q.length], c = q[(i + 1) % q.length]; return (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x) >= -1e-9; }); return cv ? [q] : triangular(q); };
      const anillosEn = (za: number, zb: number) => bandas.filter(bd => bd.z0 < zb - 1e-6 && bd.z1 > za + 1e-6).flatMap(bd => [bd.a, bd.b]);
      // hasta qué distancia de la piel un muro la corta (vacío: 5 cm, o sea solo lo que la toca; 0: nunca). Antes eran
      // 0,5 m: una columna detrás del vidrio, sin tocarlo, se estiraba hasta la piel y borraba la carpintería de adelante
      const hastaMuro = p.carpinteriaMuros ?? CARP_MUROS_DEF;
      if (hastaMuro > 0) p.muros.forEach(m => {
        const z0 = Math.max(0, m.zDesde ?? 0), z1 = Math.min(zTop, m.zHasta ?? zTop);
        if (z1 - z0 <= 1e-6) return;
        const pisos = [z0, ...cotasN.filter(z => z > z0 + 1e-6 && z < z1 - 1e-6), z1];
        for (let k = 0; k + 1 < pisos.length; k++) {
          const za = pisos[k], zb = pisos[k + 1], mm = muroEn(m, (za + zb) / 2), an = anillosEn(za, zb);
          if (!an.length) continue;
          const tr = mm.aberturas?.length ? prismasCalados(mm, za, zb) : [];
          const piezas = tr.length ? tr.map(t => ({ pol: t.pol, za: t.za, zb: t.zb }))
            : (tipoDe(mm) === 'perfil' ? [discretizarCurva(enPlanta(mm).v)] : tipoDe(mm) === 'tubo-circ' ? [circuloFino(mm.x, mm.y, mm.largo / 2)]
              : rectangulos(mm).map(r => [{ x: r.x - r.ax / 2, y: r.y - r.ay / 2 }, { x: r.x + r.ax / 2, y: r.y - r.ay / 2 }, { x: r.x + r.ax / 2, y: r.y + r.ay / 2 }, { x: r.x - r.ax / 2, y: r.y + r.ay / 2 }])).map(pol => ({ pol, za, zb }));
          // cada pedazo convexo, barrido hasta la piel si está cerca (el muro «es» la fachada ahí)
          piezas.forEach(pz => convexos(pz.pol).forEach(c => { for (const r of an) { const b = bloqueHastaPiel(c, r, hastaMuro); if (b) { bloques.push({ pol: b, za: pz.za, zb: pz.zb }); break; } } }));
        }
      });
    }
    const tapar = (pos: number[]) => cortarEnBloques(pos, bloques, { aPlanta, tol: 0.03 });
    const frentes: number[] = [], pFrente: Parte[] = [];
    /** la malla de la piel cortada en las losas (cada parte por separado, para que siga siendo su grupo al exportar) */
    const mallaPiel = (pos: number[], mat: THREE.Material, partes: Parte[] | undefined, conFrente = true) => {
      if (!pos.length) return;
      const out: number[] = [], nuevas: Parte[] = [];
      const tramo = (ini: number, fin: number, ruta: string[] | null) => {
        const r0 = cortarEnLosas(pos.slice(ini * 3, fin * 3), losasC, { aPlanta }), r = { fuera: tapar(r0.fuera), frente: tapar(r0.frente) };
        // (de a uno: con «push(...arr)» una fachada grande pasa el límite de argumentos)
        const sumar = (d: number[], o: number[]) => { for (let k = 0; k < o.length; k++) d.push(o[k]); };
        const i0 = out.length / 3; sumar(out, r.fuera); if (!conFrente) sumar(out, r.frente);
        if (ruta && out.length / 3 > i0) nuevas.push({ ruta, ini: i0, fin: out.length / 3 });
        if (conFrente && r.frente.length) { const f0 = frentes.length / 3; sumar(frentes, r.frente); if (ruta) pFrente.push({ ruta: [...ruta, 'Frente de losa'], ini: f0, fin: frentes.length / 3 }); }
      };
      let cur = 0;
      [...(partes ?? [])].sort((x, y) => x.ini - y.ini).forEach(pa => { if (pa.ini > cur) tramo(cur, pa.ini, null); tramo(pa.ini, pa.fin, pa.ruta); cur = pa.fin; });
      if (cur < pos.length / 3) tramo(cur, pos.length / 3, null);
      malla(out, mat, partes ? nuevas : undefined);
    };
    const matFrente = () => new THREE.MeshStandardMaterial({ color: new THREE.Color(css('--ink2', '#5f6b76')), roughness: 0.7, metalness: 0.2, side: THREE.DoubleSide });
    /**
     * marcos de remate: donde el vidrio llega a una losa, un perfil horizontal arriba de la losa (el de abajo del paño) y
     * otro debajo de la losa de arriba (el de arriba del paño), por todo el contorno de la carpintería a esa altura;
     * no donde la losa no llega a la piel (pasa de largo)
     */
    const remates: [{ x: number; y: number; z: number }, { x: number; y: number; z: number }, number][] = [];
    bandas.forEach(bd => {
      const H = bd.z1 - bd.z0; if (H <= 1e-6 || bd.a.length !== bd.b.length) return;
      losasC.forEach(s => {
        ([[s.zt, 1], [s.zb, -1]] as const).forEach(([h, lado]) => {
          // la cara de arriba de una losa es el remate de abajo de la banda que arranca ahí; la de abajo, el de arriba
          if (lado === 1 ? (h < bd.z0 - 1e-6 || h >= bd.z1 - 1e-6) : (h <= bd.z0 + 1e-6 || h > bd.z1 + 1e-6)) return;
          const t = (h - bd.z0) / H, anillo = bd.a.map((q, i) => ({ x: q.x + (bd.b[i].x - q.x) * t, y: q.y + (bd.b[i].y - q.y) * t }));
          const llega = (q: { x: number; y: number }) => dentroPoligono(s.pol, q.x, q.y) || distanciaBorde(s.pol, q.x, q.y) <= 1;
          for (let i = 0; i < anillo.length; i++) {
            const a0 = anillo[i], a1 = anillo[(i + 1) % anillo.length];
            if (bd.modo === 'continua' && bd.montantes && i === anillo.length - 1) continue;
            if (!llega({ x: (a0.x + a1.x) / 2, y: (a0.y + a1.y) / 2 })) continue;
            remates.push([{ ...a0, z: h }, { ...a1, z: h }, lado]);
          }
        });
      });
    });
    // donde la carpintería toca las losas, abajo y arriba de cada piso: una línea del color de la losa (así se lee dónde
    // empieza y termina el vidrio de cada piso)
    {
      const enc: number[] = [], vistos = new Set<string>();
      const anillo = (q: { x: number; y: number }[], z: number) => { const k = `${z.toFixed(3)}|${q.length}|${q[0]?.x.toFixed(3)}`; if (vistos.has(k)) return; vistos.add(k); for (let j = 0; j < q.length; j++) enc.push(...v3(q[j], z + 0.02), ...v3(q[(j + 1) % q.length], z + 0.02)); };
      bandas.forEach(bd => { anillo(bd.a, bd.z0); anillo(bd.b, bd.z1); });
      // (con los marcos, el encuentro lo dibujan los remates)
      if (!estado.capas.marcos) lineas(enc, css('--losa', '#0c8a73'), 0.85);
    }
    /**
     * marcos: cada montante, travesaño y parteluz es un perfil rectangular de «cara» × «prof», con la cara exterior en
     * el plano del vidrio y la profundidad hacia adentro (la normal, hacia afuera desde el eje de la torre)
     */
    const marcos = (r: ReturnType<typeof calcularPaneleria>, mc: MarcoCarpinteria) => {
      const pm: number[] = [], partesM: Parte[] = [];
      // el perfil va centrado en el vidrio (mitad afuera, mitad adentro): se lee como marco desde afuera; antes iba todo
      // hacia adentro y se veía apagado a través del vidrio
      const perfil = (a: { x: number; y: number; z?: number }, b: { x: number; y: number; z?: number }, cara: number, sale = mc.prof / 2) => {
        const A = new THREE.Vector3(...v3(a)), B = new THREE.Vector3(...v3(b)), d = B.clone().sub(A), L = d.length();
        if (L < 1e-4) return;
        d.divideScalar(L);
        const mid = A.clone().add(B).multiplyScalar(0.5), nh = new THREE.Vector3(mid.x, 0, mid.z);
        if (nh.lengthSq() < 1e-9) nh.set(0, 0, 1);
        // la normal (horizontal, hacia afuera) sin la parte a lo largo del perfil; el ancho, perpendicular a las dos
        const n = nh.normalize().addScaledVector(d, -nh.dot(d)); if (n.lengthSq() < 1e-9) return; n.normalize();
        const w = new THREE.Vector3().crossVectors(d, n).normalize().multiplyScalar(cara / 2);
        const fuera = n.clone().multiplyScalar(sale), dentro = n.clone().multiplyScalar(-Math.max(0.005, mc.prof - sale));
        const esq = [w.clone().add(fuera), w.clone().negate().add(fuera), w.clone().negate().add(dentro), w.clone().add(dentro)];
        for (let k = 0; k < 4; k++) {
          const p0 = A.clone().add(esq[k]), p1 = A.clone().add(esq[(k + 1) % 4]), q0 = B.clone().add(esq[k]), q1 = B.clone().add(esq[(k + 1) % 4]);
          pm.push(...p0.toArray(), ...p1.toArray(), ...q1.toArray(), ...p0.toArray(), ...q1.toArray(), ...q0.toArray());
        }
      };
      // el sistema decide qué perfiles se ven: todos, solo los montantes, solo los travesaños o ninguno (vidrio estructural)
      const sis = mc.sistema ?? 'visto';
      if (sis === 'visto' || sis === 'verticales') parte(partesM, pm, ['Marcos', 'Montantes'], () => r.montantes.forEach(([a, b]) => perfil(a, b, mc.cara)));
      if (sis === 'visto' || sis === 'horizontales') parte(partesM, pm, ['Marcos', 'Travesaños'], () => fundirTramos(r.travesanos).forEach(([a, b]) => perfil(a, b, mc.caraT ?? mc.cara)));   // (los tramos en línea, en un perfil: fundirTramos.ts)
      if (sis !== 'estructural') parte(partesM, pm, ['Marcos', 'Parteluces'], () => r.secundarios.forEach(([a, b]) => perfil(a, b, mc.cara * 0.6)));
      // (las dos caras: según el sentido del perfil, la vuelta de las caras de un travesaño queda al revés que la de un montante)
      mallaPiel(pm, new THREE.MeshStandardMaterial({ color: new THREE.Color(mc.color ? COLOR_MARCO[mc.color] : css('--marco', '#4b525a')), roughness: 0.45, metalness: 0.6, side: THREE.DoubleSide }), partesM, false);
      // remates contra las losas: un perfil más alto que el marco (1,5 veces la cara), apoyado sobre la losa o colgado de
      // ella, que sobresale 3,5 cm del vidrio (por delante de los montantes); en aluminio claro, para que se lea el encuentro de la carpintería con la losa
      const ini = pm.length, cr = mc.cara * 1.5;
      if (mc.remate === false) remates.length = 0;
      fundirTramos(remates, (x, y) => x[2] === y[2]).forEach(([a, b, lado]) => perfil({ ...a, z: a.z + lado * cr / 2 }, { ...b, z: b.z + lado * cr / 2 }, cr, 0.035));
      const pr = tapar(pm.splice(ini));
      if (pr.length) malla(pr, new THREE.MeshStandardMaterial({ color: new THREE.Color(mc.color ? COLOR_MARCO[mc.color] : css('--remate', '#a9b1b8')), roughness: 0.35, metalness: 0.7, side: THREE.DoubleSide }), [{ ruta: ['Marcos', 'Remates contra las losas'], ini: 0, fin: pr.length / 3 }]);
    };
    // sin panelería propia, los marcos se dibujan con una modulación de vista (paños de 1,5 m, perfil de 5 × 10 cm):
    // solo para ver la carpintería; no cambia el proyecto
    const mDef: MarcoCarpinteria = { ...MARCO_POR_DEFECTO, ...(p.marcoVista ?? {}) };
    const pnVista = p.paneleria && p.paneleria.modulo > 0 ? p.paneleria : { modulo: 1.5, marco: mDef };
    const mcVista: MarcoCarpinteria = pnVista.marco && pnVista.marco.cara > 0 && pnVista.marco.prof > 0 ? pnVista.marco : mDef;
    if (liviano) {
      const pos: number[] = [], partes: Parte[] = [];
      bandas.forEach(bd => parte(partes, pos, [`Carpintería ${piso(bd.z0)}`], () => { const m = bd.a.length; for (let j = 0; j < m; j++) { const a0 = bd.a[j], a1 = bd.a[(j + 1) % m], b0 = bd.b[j], b1 = bd.b[(j + 1) % m]; pos.push(...v3(a0, bd.z0), ...v3(a1, bd.z0), ...v3(b1, bd.z1), ...v3(a0, bd.z0), ...v3(b1, bd.z1), ...v3(b0, bd.z1)); } }));
      mallaPiel(pos, new THREE.MeshStandardMaterial({ color: 0x8fb3cc, transparent: true, opacity: 0.16, roughness: 0.15, metalness: 0.1, side: THREE.DoubleSide, depthWrite: false }), partes);
      if (estado.capas.marcos) marcos(calcularPaneleria(bandas, pnVista), mcVista);
      malla(frentes, matFrente(), pFrente);
      return;
    }
    if (p.paneleria && p.paneleria.modulo > 0) {
      // panelería: vidrio, antepechos opacos (gris más oscuro: no es tracción ni compresión) y montantes y travesaños
      const r = calcularPaneleria(bandas, p.paneleria), vid: number[] = [], opa: number[] = [], lin: number[] = [], pVid: Parte[] = [], pOpa: Parte[] = [];
      const nPaño = new Map<string, number>();
      r.paneles.forEach(pa => {
        const q = pa.p, dst = pa.opaco ? opa : vid;
        const zMin = Math.min(...q.map(x => x.z ?? 0)), bd = bandas.find(b => zMin >= b.z0 - 1e-3 && zMin < b.z1 - 1e-3), ps = `Carpintería ${piso(bd ? bd.z0 : zMin)}`, k = (nPaño.get(ps) ?? 0) + 1;
        nPaño.set(ps, k);
        parte(pa.opaco ? pOpa : pVid, dst, [ps, `Paño ${k}${pa.opaco ? ' (opaco)' : ''}`], () => { for (let i = 1; i + 1 < q.length; i++) dst.push(...v3(q[0]), ...v3(q[i]), ...v3(q[i + 1])); });

      });
      const mc = p.paneleria.marco;
      if (mc && mc.cara > 0 && mc.prof > 0 && estado.capas.marcos) {
        marcos(r, mc);
      } else {
        r.montantes.forEach(([a, b]) => lin.push(...v3(a), ...v3(b)));
        // travesaños: en cada losa donde toca la piel, el antepecho, los intermedios y el remate (donde la losa no llega, la piel sigue de largo)
        r.travesanos.forEach(([a, b]) => lin.push(...v3(a), ...v3(b)));
        r.secundarios.forEach(([a, b]) => lin.push(...v3(a), ...v3(b)));
      }
      mallaPiel(vid, vidrio, pVid);
      mallaPiel(opa, new THREE.MeshStandardMaterial({ color: new THREE.Color(css('--ink2', '#5f6b76')), transparent: true, opacity: 0.6, roughness: 0.8, side: THREE.DoubleSide }), pOpa);
      if (lin.length) lineas(lin, css('--ink', '#1f2328'), 0.55);
      malla(frentes, matFrente(), pFrente);
      return;
    }
    const pos: number[] = [], lin: number[] = [], partes: Parte[] = [];
    bandas.forEach(bd => {
      const m = bd.a.length;
      parte(partes, pos, [`Fachada ${piso(bd.z0)}`], () => { for (let j = 0; j < m; j++) { const a0 = bd.a[j], a1 = bd.a[(j + 1) % m], b0 = bd.b[j], b1 = bd.b[(j + 1) % m]; pos.push(...v3(a0, bd.z0), ...v3(a1, bd.z0), ...v3(b1, bd.z1), ...v3(a0, bd.z0), ...v3(b1, bd.z1), ...v3(b0, bd.z1)); } });
      const paso = Math.max(1, Math.round(m / 24));
      for (let j = 0; j < m; j += paso) lin.push(...v3(bd.a[j], bd.z0), ...v3(bd.b[j], bd.z1));
    });
    mallaPiel(pos, vidrio, partes);
    if (estado.capas.marcos) marcos(calcularPaneleria(bandas, pnVista), mcVista); else lineas(lin, css('--ink2', '#556'), 0.35);
    malla(frentes, matFrente(), pFrente);
  }

  /**
   * techo de remate sobre la azotea: la cubierta (gris de chapa, con sus cumbreras y limatesas marcadas) y los cierres
   * verticales (hastiales, el lado alto de un agua, la cara de cada diente) en vidrio o ciegos. Apoya en la carpintería
   * de la azotea si la hay (la piel), o en la losa.
   */
  function agregarTecho() {
    const p = estado.proyecto, t = p.techo!;
    const iTop = p.niveles.reduce((m, n, i) => (n.cota > p.niveles[m].cota ? i : m), 0), nTop = p.niveles[iTop];
    const v = carpinteriaDeNivel(p, iTop)?.v ?? plantaDeNivel(p, iTop).silueta;
    const g = geometriaTecho(puntosSilueta(v, 2), t);
    if (!g.caras.length) return;
    const z0 = nTop.cota, dx = nTop.dx ?? 0, dy = nTop.dy ?? 0;
    const v3 = (q: { x: number; y: number; z: number }) => [q.x + dx, z0 + q.z, -(q.y + dy)];
    const pos: number[] = [];
    g.caras.forEach(tr => tr.forEach(q => pos.push(...v3(q))));
    const geo0 = new THREE.BufferGeometry(); geo0.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); const geo = suavizar(geo0);
    const cub = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: new THREE.Color(css('--techo', '#7c868f')), roughness: 0.55, metalness: 0.35, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }));
    capa(cub, 'Techo', `Techo ${NOMBRE_TECHO[t.tipo].toLowerCase()}`); grupo.add(cub);
    // las aristas vivas (cumbrera, limatesas, borde): no las de la triangulación
    const ar = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 12), new THREE.LineBasicMaterial({ color: new THREE.Color(css('--ink', '#1f2328')), transparent: true, opacity: 0.6 }));
    capa(ar, 'Techo', 'Aristas del techo'); grupo.add(ar);
    if (g.cierres.length) {
      const pc: number[] = [];
      g.cierres.forEach(([a, b, c, d]) => pc.push(...v3(a), ...v3(b), ...v3(c), ...v3(a), ...v3(c), ...v3(d)));
      const gc0 = new THREE.BufferGeometry(); gc0.setAttribute('position', new THREE.Float32BufferAttribute(pc, 3)); const gc = suavizar(gc0);
      const mat = t.cierre === 'opaco'
        ? new THREE.MeshStandardMaterial({ color: new THREE.Color(css('--ink2', '#5f6b76')), roughness: 0.8, side: THREE.DoubleSide })
        : new THREE.MeshStandardMaterial({ color: 0x8fb3cc, transparent: true, opacity: 0.3, roughness: 0.15, metalness: 0.1, side: THREE.DoubleSide, depthWrite: false });
      const ci = new THREE.Mesh(gc, mat);
      capa(ci, 'Techo', 'Cierres del techo'); grupo.add(ci);
    }
  }

  /** torre sin deformar (trazos), eje del CR deformado y flecha curva del giro en la azotea */
  function agregarRoto(r: Rototraslacion3D, B: number, L: number, top: number, zPB: number, cotas: number[]) {
    const z0 = Math.max(0, zPB);
    const cDim = new THREE.Color(css('--ink2', '#556'));
    if (estado.roto3d.original) {
      const caja = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(B, top - z0, L)), new THREE.LineDashedMaterial({ color: cDim, dashSize: 0.8, gapSize: 0.6 }));
      caja.position.set(0, (top + z0) / 2, 0);
      caja.computeLineDistances();
      grupo.add(caja);
    }
    // eje vertical por el CR: sin deformar (trazos) y deformado (se traslada, no gira)
    const cEle = new THREE.Color(css('--elegido', '#e8a317'));
    // si un muro no llega arriba, el CR cambia de lugar en altura: el eje sigue al CR de cada nivel
    const crEn = (z: number) => movimientoEn(r, Math.min(z, top)).cr;
    const zsE = [...cotas.filter(z => z >= z0), top + 2];
    const eje0 = new THREE.Line(new THREE.BufferGeometry().setFromPoints(zsE.map(z => { const c = crEn(Math.max(z, z0 + 1e-6)); return new THREE.Vector3(c.x, z, -c.y); })), new THREE.LineDashedMaterial({ color: cEle, dashSize: 0.6, gapSize: 0.5 }));
    eje0.computeLineDistances();
    grupo.add(eje0);
    const gE = new THREE.BufferGeometry().setFromPoints(zsE.map(z => new THREE.Vector3(r.cr.x, z, -r.cr.y)));
    const ejeD = new THREE.Line(gE, new THREE.LineBasicMaterial({ color: cEle }));
    grupo.add(ejeD);
    extras.push({ mover: f => {
      const a = gE.getAttribute('position') as THREE.BufferAttribute;
      zsE.forEach((z, i) => { const zz = Math.min(z, top), c = crEn(Math.max(zz, z0 + 1e-6)), q = desplazar(r, c.x, c.y, zz, f, f * kGiro); a.setXYZ(i, q.x, z, -q.y); });
      a.needsUpdate = true; gE.computeBoundingSphere();
    } });
    // flecha curva del giro sobre la azotea (sentido de θ), como en las láminas de la clase
    if (Math.abs(r.thTop) > 1e-12) {
      const rad = 0.32 * Math.min(B, L), sgn = Math.sign(r.thTop);              // θ > 0: antihorario visto desde arriba
      const a0 = -Math.PI / 2 - sgn * 0.9, a1 = -Math.PI / 2 + sgn * 0.9;
      const cCor = new THREE.Color(css('--corte', '#7b4fd1'));
      const arco = new THREE.Group();
      const pts = Array.from({ length: 25 }, (_, i) => { const a = a0 + (a1 - a0) * (i / 24); return new THREE.Vector3(rad * Math.cos(a), 0, -rad * Math.sin(a)); });
      arco.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.18, 6), new THREE.MeshStandardMaterial({ color: cCor })));
      const fin = pts[pts.length - 1], ant = pts[pts.length - 2];
      const cono = new THREE.Mesh(new THREE.ConeGeometry(0.6, 1.6, 12), new THREE.MeshStandardMaterial({ color: cCor }));
      cono.position.copy(fin);
      cono.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), fin.clone().sub(ant).normalize());
      arco.add(cono);
      grupo.add(arco);
      extras.push({ mover: f => {
        const c = movimientoEn(r, top).cr, q = desplazar(r, c.x, c.y, top, f, f * kGiro);
        arco.position.set(q.x, top + 1.2, -q.y);
        arco.rotation.y = movimientoEn(r, top).th * f * kGiro;
        arco.visible = f > 0;
      } });
    }
  }

  /** etiqueta pegada a un punto 3D. El texto va siempre como texto (los nombres vienen del proyecto: nunca como HTML) */
  function etiqueta(texto: string | (string | Node)[], clase: string, globo?: string): CSS2DObject {
    const e = document.createElement('div');
    e.className = `et3d ${clase}`;
    e.append(...(Array.isArray(texto) ? texto : [texto]));
    if (globo) e.title = globo;
    const o = new CSS2DObject(e);
    grupo.add(o);
    return o;
  }
  /** línea de cota con topes (en coordenadas de three) */
  function cota(a: THREE.Vector3, b: THREE.Vector3, texto: string, color: THREE.Color, globo?: string) {
    const mat = new THREE.LineBasicMaterial({ color });
    const u = b.clone().sub(a).normalize();
    const n = Math.abs(u.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const t = n.clone().multiplyScalar(0.6);
    const pts = [a, b, a.clone().add(t), a.clone().sub(t), b.clone().add(t), b.clone().sub(t)];
    grupo.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), mat));
    etiqueta(texto, 'cota', globo).position.copy(a.clone().add(b).multiplyScalar(0.5));
  }

  /**
   * Lo que marca la planilla, sobre el dibujo: el nombre de cada pieza (en la azotea, se mueve con ella), el CR
   * (punto de giro) con el eje de inercia y el de simetría en el suelo, y las cotas de análisis: B, L, h, e,
   * los niveles y la δ de la azotea.
   */
  function agregarRotulos(r: Rototraslacion3D, B: number, L: number, top: number, zFondo: number) {
    const p = estado.proyecto;
    const z0 = Math.max(0, zFondo);
    const cTin = new THREE.Color(css('--ink', '#223'));
    const cEle = new THREE.Color(css('--elegido', '#e8a317'));
    const cCar = new THREE.Color(css('--carga', '#e07b00'));
    const A = estado.dir === 'A';
    // piezas: nombre en la azotea, en el baricentro de sus muros
    const porId = new Map(p.muros.map(m => [m.id, m]));
    (estado.calculo.asig?.piezas ?? []).filter(pz => pz.dir === estado.dir && pz.filaHoja !== null).forEach(pz => {
      const ms = pz.muros.map(id => porId.get(id)).filter((m): m is NonNullable<typeof m> => !!m);
      if (!ms.length) return;
      const a = ms.reduce((s2, m) => s2 + m.largo * m.espesor, 0) || 1;
      const x = ms.reduce((s2, m) => s2 + m.x * m.largo * m.espesor, 0) / a, y = ms.reduce((s2, m) => s2 + m.y * m.largo * m.espesor, 0) / a;
      const zt = Math.min(top, Math.max(...ms.map(m => m.zHasta ?? top)));
      const o = etiqueta(pz.nombre, 'pieza', `${pz.nombre}: ${pz.muros.join(', ')}`);
      extras.push({ mover: f => { const q = desplazar(r, x, y, zt, f, f * kGiro); o.position.set(q.x, zt + 1.6, -q.y); } });
    });
    // CR: punto de giro arriba y abajo
    const crAbajo = etiqueta('CR', 'cr', 'Centro de rigidez: cada planta gira alrededor de este punto (rototraslación)');
    // punto de giro del vuelco (M,NyQ): el borde de la base del lado de sotavento, a nivel de fundación
    const fu = p.fundacion, bB = A ? fu.b1 : fu.a1, aB = A ? fu.a1 : fu.b1;
    const zFu = p.niveles[p.niveles.length - 1]?.cota ?? 0;
    const g0 = A ? new THREE.Vector3(-aB / 2, zFu, -bB / 2) : new THREE.Vector3(bB / 2, zFu, -aB / 2);
    const g1 = A ? new THREE.Vector3(aB / 2, zFu, -bB / 2) : new THREE.Vector3(bB / 2, zFu, aB / 2);
    grupo.add(new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, g0.distanceTo(g1), 12).rotateZ(A ? Math.PI / 2 : 0).rotateX(A ? 0 : Math.PI / 2), new THREE.MeshStandardMaterial({ color: new THREE.Color(css('--ink', '#222')) })).translateX((g0.x + g1.x) / 2).translateY(zFu).translateZ((g0.z + g1.z) / 2));
    etiqueta('punto de giro (vuelco)', 'giro', 'Borde de la base a sotavento: el viento hace volcar la torre alrededor de esta arista (M,NyQ: Mv contra Me = P · b\'/2)').position.copy(g1.clone().add(new THREE.Vector3(A ? 1 : 0.5, 0.8, A ? 0 : 0.5)));
    crAbajo.position.set(r.cr.x, z0 + 0.4, -r.cr.y);
    const crArriba = etiqueta('CR · centro de rotación de la planta', 'cr arriba');
    extras.push({ mover: f => { const c = movimientoEn(r, top).cr, q = desplazar(r, c.x, c.y, top, f, f * kGiro); crArriba.position.set(q.x, top + 6, -q.y); } });
    // ejes en el suelo, en el sentido del viento: simetría (donde actúa W) e inercia (por el CR)
    const largoEje = (A ? L : B) / 2 + 3;
    const eje = (t: number, color: THREE.Color, texto: string, trazos: boolean, alFinal = false) => {
      const a = A ? new THREE.Vector3(t, z0 + 0.05, largoEje) : new THREE.Vector3(-largoEje, z0 + 0.05, -t);
      const b = A ? new THREE.Vector3(t, z0 + 0.05, -largoEje) : new THREE.Vector3(largoEje, z0 + 0.05, -t);
      const ln = new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), trazos ? new THREE.LineDashedMaterial({ color, dashSize: 0.7, gapSize: 0.5 }) : new THREE.LineBasicMaterial({ color }));
      ln.computeLineDistances();
      grupo.add(ln);
      etiqueta(texto, 'eje').position.copy(alFinal ? b : a);
    };
    // t del eje de inercia en planta: A: x = Xr · B: y = −Xr (marco del viento)
    eje(0, cCar, 'eje de simetría (W)', true);
    if (Math.abs(r.e) > 1e-3) eje(A ? r.cr.x : r.cr.y, cEle, 'eje de inercia', false, true);
    // cotas: B y L en el suelo (del lado de sotavento), e entre los ejes (barlovento), h y los niveles en la esquina
    // de barlovento más cercana a la cámara, hacia afuera, así no tapan la torre
    const d2 = 2.2;
    cota(new THREE.Vector3(-B / 2, z0, A ? -L / 2 - d2 : L / 2 + d2), new THREE.Vector3(B / 2, z0, A ? -L / 2 - d2 : L / 2 + d2), `B = ${fmt(B)} m`, cTin, 'Largo del edificio en x');
    cota(new THREE.Vector3(B / 2 + d2, z0, L / 2), new THREE.Vector3(B / 2 + d2, z0, -L / 2), `L = ${fmt(L)} m`, cTin, 'Ancho del edificio en y');
    if (Math.abs(r.e) > 1e-3) {
      const ze = z0 + 0.1;
      const a = A ? new THREE.Vector3(0, ze, L / 2 + d2) : new THREE.Vector3(-B / 2 - d2, ze, 0);
      const b = A ? new THREE.Vector3(r.cr.x, ze, L / 2 + d2) : new THREE.Vector3(-B / 2 - d2, ze, -r.cr.y);
      cota(a, b, `e = ${fmt(Math.abs(r.e))} m`, cEle, 'Excentricidad: distancia del eje de simetría (donde actúa W) al eje de inercia. Mt = W · e');
    }
    // esquina de barlovento del lado de la cámara (three): A → (B/2, L/2 + 4) · B → (−B/2 − 4, L/2)
    const esq = A ? new THREE.Vector3(B / 2, 0, L / 2 + 4.5) : new THREE.Vector3(-B / 2 - 4.5, 0, L / 2);
    cota(esq.clone().setY(z0), esq.clone().setY(top), `h = ${fmt(top - z0)} m`, cTin, 'Altura sobre PB (la del J mínimo: h/500)');
    const nivs = p.niveles.filter(n => n.cota >= z0).sort((a2, b2) => a2.cota - b2.cota);
    const paso = Math.max(1, Math.ceil(nivs.length / 7));
    const tick = new THREE.LineBasicMaterial({ color: cTin });
    nivs.forEach((n, i) => {
      if (i % paso && i !== nivs.length - 1) return;
      const pt = esq.clone().setY(n.cota);
      grupo.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([pt.clone().add(new THREE.Vector3(A ? 0 : 0, 0, A ? 0.5 : 0)), pt.clone().add(A ? new THREE.Vector3(0, 0, 1.2) : new THREE.Vector3(-1.2, 0, 0))]), tick));
      const cotaN = document.createElement('span'); cotaN.textContent = `${n.cota > 0 ? '+' : ''}${fmt(n.cota)}`;
      etiqueta([`${n.nombre} `, cotaN], 'nivel').position.copy(pt.add(A ? new THREE.Vector3(0, 0, 1.4) : new THREE.Vector3(-1.4, 0, 0)));
    });
    // δ en la azotea: del CR sin deformar al CR corrido (solo la traslación)
    const gD = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    grupo.add(new THREE.Line(gD, new THREE.LineBasicMaterial({ color: new THREE.Color(css('--deformada', '#2a9d5c')) })));
    const etD = etiqueta(`δ = ${fmt(r.dTop * 1000, 1)} mm`, 'delta', 'Corrimiento real de la azotea (el dibujo está exagerado)');
    extras.push({ mover: f => {
      const c = movimientoEn(r, top).cr, q = desplazar(r, c.x, c.y, top, f, f * kGiro);
      const a = gD.getAttribute('position') as THREE.BufferAttribute;
      a.setXYZ(0, c.x, top + 2, -c.y); a.setXYZ(1, q.x, top + 2, -q.y); a.needsUpdate = true; gD.computeBoundingSphere();
      etD.position.set(q.x, top + 2, -q.y);
    } });
  }

  function mover(f: number) {
    pedirCuadro();
    prismas.forEach(pr => pr.mover(roto, f, f * kGiro));
    extras.forEach(x => x.mover(f));
  }

  function rotular() {
    info.hidden = !(op.rotulo && roto);
    if (!roto || info.hidden) return;
    const giro = Math.abs(roto.thTop);
    info.innerHTML = `<b>Traslación × ${fmt(fMax, 0)}${giro > 1e-12 ? ` · giro × ${fmt(fMax * kGiro, 0)}` : ''}</b><br>azotea: δ = ${fmt(roto.dTop * 1000, 1)} mm` +
      (giro > 1e-12 ? ` · θ = ${fmt(giro * 1e3, 3)} ‰ rad = ${fmt((giro * 180) / Math.PI * 60, 2)}′ (${roto.thTop < 0 ? 'horario' : 'antihorario'})` : ' · sin giro (solo traslación)') +
      (estado.capas.espectro ? (() => {
        const { B, L } = medidas, max = movMaximo(roto, B, L);
        return `<div class="espectro"><span>0</span><i></i><span>${fmt(max * 1000, 1)} mm</span></div><small>corrimiento real de cada punto (traslación + giro)</small>`;
      })() : '');
  }

  let medidas = { B: 20, L: 16, h: 20, top: 20, fondoCota: 0 };
  /** la torre entera entra en el visor, sea ancha o angosta */
  function encuadrar() {
    pedirCuadro();
    if (caminante) return;                                   // adentro de un piso la cámara es la de quien camina
    const pr0 = op.presentacion?.();
    // con un corte en planta queda la parte de abajo; la vista «Planta» encuadra la planta (no la altura)
    const { B, L, fondoCota } = medidas;
    const top = pr0?.corte.tipo === 'planta' ? Math.min(medidas.top, pr0.corte.z) : medidas.top;
    const h = pr0?.vista === 'planta' ? 0 : pr0?.corte.tipo === 'planta' ? top - fondoCota : medidas.h;
    const r = 0.5 * Math.sqrt(B * B + L * L + h * h) + (roto ? 9 : 4);
    const pr = op.presentacion?.();
    const nueva = pr?.proyeccion === 'paralela' ? orto : camara;
    if (nueva !== cam) { nueva.position.copy(cam.position); cam = nueva; controles.object = nueva; }
    const fovV = (camara.fov * Math.PI) / 180;
    const fovH = 2 * Math.atan(Math.tan(fovV / 2) * camara.aspect);
    const d = r / Math.sin(Math.min(fovV, fovH) / 2);
    // deformada: de costado al viento (el viento va de izquierda a derecha en pantalla), un poco desde arriba
    // y desde barlovento, así se ven la flexión y el giro; si no, la axonometría de siempre
    const w = roto ? new THREE.Vector3(roto.viento.x, 0, -roto.viento.y) : null;
    const dir = w ? new THREE.Vector3(-w.z, 0, w.x).multiplyScalar(0.8).add(new THREE.Vector3(0, 0.45, 0)).addScaledVector(w, -0.42).normalize()
      : new THREE.Vector3(-0.62, 0.38, 0.69).normalize();
    const preset = pr ? direccionVista(pr.vista) : null;
    controles.target.set(0, pr0?.vista === 'planta' ? top : (top + fondoCota) / 2, 0);
    if (cam === orto) {
      // paralela: el mismo encuadre con un marco de ± r (la distancia no cambia el tamaño, solo que no corte)
      const aspect = camara.aspect || 1;
      orto.top = r * 1.05; orto.bottom = -r * 1.05; orto.left = -r * 1.05 * aspect; orto.right = r * 1.05 * aspect;
      orto.zoom = 1; orto.near = 0.1; orto.far = Math.max(2000, r * 12);
      orto.position.copy(controles.target).addScaledVector(preset ?? dir, r * 5);
      orto.updateProjectionMatrix();
    } else {
      camara.position.copy(controles.target).addScaledVector(preset ?? dir, d);
      camara.far = Math.max(2000, d * 4);
      camara.updateProjectionMatrix();
    }
    controles.update();
  }
  renderer.domElement.addEventListener('dblclick', encuadrar);
  renderer.domElement.title = 'Arrastrar: girar · rueda: acercar · doble clic: encuadrar la torre';

  function tamaño() {
    pedirCuadro();
    const w = cont.clientWidth || 400, h = cont.clientHeight || 400;
    renderer.setSize(w, h, false);
    capaEt.setSize(w, h);
    const antes = camara.aspect;
    camara.aspect = w / h;
    camara.updateProjectionMatrix();
    { const hh = (orto.top - orto.bottom) / 2; orto.left = -hh * camara.aspect; orto.right = hh * camara.aspect; orto.updateProjectionMatrix(); }
    if (Math.abs(antes - camara.aspect) > 0.05) encuadrar();
  }
  new ResizeObserver(tamaño).observe(cont);
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', construir);
  // los avisos de cambio se juntan en un solo rearmado por cuadro de pantalla: al pegar una copia llegaban dos seguidos
  // (el cambio y, enseguida, el cálculo en segundo plano) y el 3D se rearmaba dos veces (lo más pesado de cada copia)
  let rearmePedido = 0;
  const pedirRearme = () => { if (!rearmePedido) rearmePedido = requestAnimationFrame(() => { rearmePedido = 0; construir(); }); };
  estado.suscribir(pedirRearme);
  estado.suscribirSeleccion(pedirRearme);
  construir();
  tamaño();
  const t0 = performance.now();
  let cuadro = 0;
  /** rótulos 3D: si dos se pisan en pantalla, se oculta el de menor prioridad (cotas y punto de giro primero) */
  const PRIORIDAD: Record<string, number> = { cota: 6, giro: 6, cr: 5, delta: 4, pieza: 3, nivel: 2, eje: 1 };
  function ordenarRotulos() {
    const es = [...capaEt.domElement.querySelectorAll<HTMLElement>('.et3d')].filter(e => e.style.display !== 'none');
    const prio = (e: HTMLElement) => Math.max(0, ...[...e.classList].map(c => PRIORIDAD[c] ?? 0));
    es.sort((a, b) => prio(b) - prio(a));
    const puestos: DOMRect[] = [];
    es.forEach(e => {
      e.style.visibility = 'visible';
      const r = e.getBoundingClientRect();
      const choca = puestos.some(q => r.left < q.right - 1 && r.right > q.left + 1 && r.top < q.bottom - 1 && r.bottom > q.top + 1);
      if (choca) e.style.visibility = 'hidden'; else puestos.push(r);
    });
  }
  let animando = false;
  // se dibuja solo cuando hace falta: la cámara se movió (o sigue frenando), algo pidió un cuadro, hay animación, o
  // pasó un segundo (refresco de seguridad). Antes se dibujaba 60 veces por segundo aunque nada cambiara.
  let ultimoCuadro = 0;
  controles.addEventListener('change', pedirCuadro);
  renderer.setAnimationLoop(() => {
    if (!cont.isConnected) return;
    // ráfaga: la deformada va y vuelve entre la torre quieta y la exageración elegida
    if (roto && estado.roto3d.animar) { animando = true; mover(fMax * (0.5 - 0.5 * Math.cos(((performance.now() - t0) / 2600) * 2 * Math.PI))); }
    else if (animando) { animando = false; mover(fMax); }
    if (anim) pasoAnim();
    // recorrido por dentro: las teclas apretadas mueven a quien camina (a 1,4 m/s; con Mayús, corriendo)
    if (caminante) {
      const ahora0 = performance.now(), dt = Math.min(0.1, (ahora0 - ultimoPaso) / 1000); ultimoPaso = ahora0;
      const v = (teclas.has('shift') ? 4 : 1.4) * dt, g = 1.6 * dt;
      const ad = (teclas.has('w') || teclas.has('arrowup') ? 1 : 0) - (teclas.has('s') || teclas.has('arrowdown') ? 1 : 0);
      const co = (teclas.has('d') ? 1 : 0) - (teclas.has('a') ? 1 : 0), gi = (teclas.has('arrowright') || teclas.has('e') ? 1 : 0) - (teclas.has('arrowleft') || teclas.has('q') ? 1 : 0);
      if (ad || co) caminante.mover(ad * v, co * v);
      if (gi) caminante.girar(gi * g);
      if (ad || co || gi) hayQueDibujar = true;
      caminante.aplicar(camara);
    }
    const movio = caminante ? false : controles.update() || !!anim;
    const ahora = performance.now();
    if (!(movio || hayQueDibujar || animando || ahora - ultimoCuadro > 1000)) return;
    hayQueDibujar = false; ultimoCuadro = ahora;
    renderer.render(escena, cam);
    if (op.etiquetas) { capaEt.render(escena, cam); if (++cuadro % 6 === 0 || !movio) ordenarRotulos(); }
  });
  /** la etapa «Vista 3D»: el muro (o la losa) bajo el punto (x, y) de la pantalla */
  const rayo = new THREE.Raycaster();
  function elegirEn(x: number, y: number): { muro?: string; nivel?: number; punto: THREE.Vector3 } | null {
    const r = renderer.domElement.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    rayo.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), cam);
    const planos = renderer.localClippingEnabled ? ((grupo.children.find(o => (o as THREE.Mesh).isMesh && ((o as THREE.Mesh).material as THREE.Material)?.clippingPlanes?.length) as THREE.Mesh | undefined)?.material as THREE.Material | undefined)?.clippingPlanes ?? [] : [];
    for (const i of rayo.intersectObjects(grupo.children, true)) {
      if (!i.object.visible || !(i.object as THREE.Mesh).isMesh) continue;
      if (planos.some(pl => pl.distanceToPoint(i.point) < 0)) continue;      // lo que el corte ya sacó no se elige
      const mat = (i.object as THREE.Mesh).material as THREE.Material;
      if (mat && !Array.isArray(mat) && mat.transparent && mat.opacity < 0.15) continue;   // lo fantasma (rayos X) tampoco
      const u = i.object.userData;
      if (u.muro || u.nivel !== undefined) return { muro: u.muro, nivel: u.nivel, punto: i.point };
    }
    return null;
  }
  /** la cámara de ahora (para guardar una vista) y ponerla de nuevo */
  const camaraAhora = () => ({ pos: cam.position.toArray() as [number, number, number], obj: controles.target.toArray() as [number, number, number], zoom: cam.zoom });
  function ponerCamara(c: { pos: [number, number, number]; obj: [number, number, number]; zoom: number }) {
    if (![...c.pos, ...c.obj, c.zoom].every(Number.isFinite)) return;
    cam.position.fromArray(c.pos); controles.target.fromArray(c.obj);
    cam.zoom = c.zoom > 0 ? c.zoom : 1; cam.updateProjectionMatrix(); controles.update(); pedirCuadro();
  }
  /**
   * giro animado (esfera de vistas): de la cámara «c0» a la de ahora (ya encuadrada en la vista nueva) en 0,6 s, girando
   * alrededor de la torre (la dirección va por el arco más corto) y acercándose o alejándose a la vez
   */
  type Cam = ReturnType<typeof camaraAhora>;
  let anim: { t0: number; c0: Cam; c1: Cam } | null = null;
  const DUR = 600;
  function animarDesde(c0: Cam) {
    const c1 = camaraAhora();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (c0.pos.every((x, i) => Math.abs(x - c1.pos[i]) < 1e-3) && c0.obj.every((x, i) => Math.abs(x - c1.obj[i]) < 1e-3)) return;
    anim = { t0: performance.now(), c0, c1 };
    pasoAnim();
  }
  function pasoAnim() {
    if (!anim) return;
    const t = Math.min(1, (performance.now() - anim.t0) / DUR), e = t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
    const T0 = new THREE.Vector3().fromArray(anim.c0.obj), T1 = new THREE.Vector3().fromArray(anim.c1.obj);
    const D0 = new THREE.Vector3().fromArray(anim.c0.pos).sub(T0), D1 = new THREE.Vector3().fromArray(anim.c1.pos).sub(T1);
    const l0 = D0.length() || 1, l1 = D1.length() || 1, u0 = D0.clone().divideScalar(l0), u1 = D1.clone().divideScalar(l1);
    const q = new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(u0, u1), e);
    const T = T0.lerp(T1, e);
    controles.target.copy(T);
    cam.position.copy(T).addScaledVector(u0.applyQuaternion(q), l0 + (l1 - l0) * e);
    cam.zoom = anim.c0.zoom + (anim.c1.zoom - anim.c0.zoom) * e; cam.updateProjectionMatrix();
    controles.update();
    if (t >= 1) anim = null;
    pedirCuadro();
  }
  // si la persona agarra la vista mientras gira, el giro se corta ahí
  controles.addEventListener('start', () => { anim = null; });
  /** hacia dónde mira la cámara (la esfera de vistas lo sigue) */
  const orientacion = () => cam.quaternion;

  // ---------------------------------------------------------------- recorrido por dentro de un piso (recorrido3d.ts)
  /** entra al piso del nivel i (o sale, con null): la cámara a la altura de los ojos, con perspectiva amplia */
  function recorrer(i: number | null) {
    if (i === null) {
      if (!caminante) return;
      caminante = null; teclas.clear(); controles.enabled = true;
      camara.fov = 40; camara.near = 0.5; camara.updateProjectionMatrix();
      encuadre = ''; construir(); return;
    }
    const nuevo = !caminante;
    caminante ??= new Caminante();
    const r = caminante.rumbo;
    caminante.entrar(estado.proyecto, i);
    if (!nuevo) caminante.rumbo = r;
    cam = camara; controles.object = camara; controles.enabled = false; anim = null;
    camara.fov = 70; camara.near = 0.05; camara.far = 2000; camara.updateProjectionMatrix();
    ultimoPaso = performance.now();
    construir();
  }
  /** adentro, las losas opacas (traslúcidas se veían los pisos de arriba y de abajo a través del techo y del piso) */
  function opacarLosas() {
    grupo.traverse(o => {
      const ms = o as THREE.Mesh;
      if (!ms.isMesh || o.userData.capa !== 'Losas') return;
      if (ms.userData.opaca) return;
      // piso y techo claros y parejos (con luz, la cara de arriba de la losa salía en sombra)
      ms.material = new THREE.MeshBasicMaterial({ color: ms.userData.nivel !== undefined && ms.userData.nivel < 0 ? 0xc9c6bf : 0xdedbd4, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
      ms.userData.opaca = true;
    });
  }
  /** para los botones sobre el 3D (tablet): un paso adelante o al costado, o un giro */
  function caminar(adelante: number, costado: number, giro = 0, cabeceo = 0) {
    if (!caminante) return;
    caminante.mover(adelante, costado); caminante.girar(giro, cabeceo); caminante.aplicar(camara); pedirCuadro();
  }
  // mirar arrastrando (mouse, lápiz o dedo) y caminar con la rueda; las teclas, solo con la vista a la vista
  let mirando: { id: number; x: number; y: number } | null = null;
  renderer.domElement.addEventListener('pointerdown', ev => { if (!caminante) return; mirando = { id: ev.pointerId, x: ev.clientX, y: ev.clientY }; });
  renderer.domElement.addEventListener('pointermove', ev => {
    if (!caminante || !mirando || mirando.id !== ev.pointerId) return;
    const k = ev.pointerType === 'touch' ? 0.006 : 0.004;
    caminante.girar(-(ev.clientX - mirando.x) * k * -1, -(ev.clientY - mirando.y) * k);
    mirando = { id: ev.pointerId, x: ev.clientX, y: ev.clientY }; caminante.aplicar(camara); pedirCuadro();
  });
  const soltar = (ev: PointerEvent) => { if (mirando?.id === ev.pointerId) mirando = null; };
  renderer.domElement.addEventListener('pointerup', soltar); renderer.domElement.addEventListener('pointercancel', soltar);
  renderer.domElement.addEventListener('wheel', ev => { if (!caminante) return; ev.preventDefault(); caminar(ev.deltaY < 0 ? 0.6 : -0.6, 0); }, { passive: false });
  const teclaDe = (ev: KeyboardEvent) => ev.key.toLowerCase();
  const enCampo = (ev: KeyboardEvent) => !!(ev.target as HTMLElement | null)?.closest?.('input, select, textarea, [contenteditable]');
  window.addEventListener('keydown', ev => {
    if (!caminante || !cont.isConnected || enCampo(ev)) return;
    const k = teclaDe(ev);
    if (['w', 'a', 's', 'd', 'q', 'e', 'shift', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) { teclas.add(k); ev.preventDefault(); pedirCuadro(); }
  });
  window.addEventListener('keyup', ev => { teclas.delete(teclaDe(ev)); });
  window.addEventListener('blur', () => teclas.clear());
  return { construir, encuadrar, tamaño, elegirEn, camaraAhora, ponerCamara, animarDesde, orientacion, recorrer, caminar, caminando: () => !!caminante, alCambiarCamara: (f: () => void) => controles.addEventListener('change', f) };
}
