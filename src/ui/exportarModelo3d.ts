/**
 * Exportar → «Modelo 3D (Rhino, SketchUp)»: lo que se ve en la axonometría (losas, muros, fachada y exoesqueleto, con
 * las capas que estén prendidas) en un .zip con el OBJ y su MTL (Rhino, Blender), el Collada .dae (SketchUp, Rhino) y el
 * .skp de SketchUp. «Modelo 3D para SketchUp (.skp)» baja el .skp solo.
 */
import * as THREE from 'three';
import { estado } from './estado';
import { modelo3DVisible } from './vista3d';
import { aDAE, aOBJ, type ObjetoModelo } from '../engine/modelo3d';
import { tipoDe, type Muro } from '../engine/modelo';

/** con más elementos que esto en una capa (las barras de un diagrid), se juntan por color: archivos livianos */
const MAX_POR_CAPA = 300;

/** un muro de la planta es columna si es de pórtico, un tubo circular macizo o un tabique corto (largo ≤ 4 espesores) */
function esColumna(m: Muro): boolean {
  const t = tipoDe(m);
  return !!m.portico || (t === 'tubo-circ' && m.espesor >= m.largo / 2 - 1e-9) || (t === 'tabique' && m.largo <= 4 * m.espesor + 1e-9);
}

/**
 * Los objetos del 3D marcados con su capa, en metros y con z hacia arriba (la vista usa y hacia arriba y −y en z).
 * Cada muro va con su pieza (los muros de una pieza de dos o más, en el grupo «Pieza T1»), cada barra del exo con su
 * clase y la carpintería partida por piso y por paño. «juntar»: las capas con muchísimos elementos se juntan por color
 * (OBJ y Collada livianos); el .skp los deja separados, cada uno su grupo.
 */
export function objetosDelModelo(raiz: THREE.Object3D, juntar = true): ObjetoModelo[] {
  raiz.updateMatrixWorld(true);
  const out: ObjetoModelo[] = [], v = new THREE.Vector3();
  const p = estado.proyecto, muros = new Map(p.muros.map(m => [m.id, m]));
  const enPieza = new Map<string, number>();
  p.muros.forEach(m => { if (m.piezaA) enPieza.set(m.piezaA, (enPieza.get(m.piezaA) ?? 0) + 1); });
  raiz.traverseVisible(o => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !o.userData.capa) return;
    const g = m.geometry as THREE.BufferGeometry, pos = g.getAttribute('position');
    if (!pos) return;
    const mat = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial;
    const idx = g.getIndex(), n = idx ? idx.count : pos.count, tri: number[] = [];
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(pos, idx ? idx.getX(i) : i).applyMatrix4(m.matrixWorld);
      tri.push(v.x, -v.z, v.y);
    }
    const c = mat?.color ?? new THREE.Color(0.8, 0.8, 0.8);
    const base = { capa: o.userData.capa as string, color: [c.r, c.g, c.b] as [number, number, number], opacidad: mat?.transparent ? mat.opacity : 1 };
    // una malla con partes (la carpintería): una por piso o paño
    const partes = o.userData.partes as { ruta: string[]; ini: number; fin: number }[] | undefined;
    if (partes?.length && !idx) {
      partes.forEach(pt => out.push({ ...base, ruta: pt.ruta.slice(0, -1), nombre: pt.ruta[pt.ruta.length - 1], tri: tri.slice(pt.ini * 3, pt.fin * 3) }));
      return;
    }
    // un muro: en su pieza (si la pieza tiene más de un muro); las columnas con su nombre
    const mu = o.userData.muro ? muros.get(o.userData.muro as string) : undefined;
    if (mu) {
      const pieza = mu.piezaA && (enPieza.get(mu.piezaA) ?? 0) > 1 ? mu.piezaA : '';
      out.push({ ...base, ruta: pieza ? [`Pieza ${pieza}`] : [], nombre: `${esColumna(mu) ? 'Columna' : 'Muro'} ${mu.id}`, tri });
      return;
    }
    out.push({ ...base, ruta: (o.userData.ruta as string[] | undefined) ?? [], nombre: o.name || o.userData.capa, tri });
  });
  if (!juntar) return out;
  // capas con muchísimos elementos: un objeto por color
  const porCapa = new Map<string, ObjetoModelo[]>();
  out.forEach(o => { const l = porCapa.get(o.capa); if (l) l.push(o); else porCapa.set(o.capa, [o]); });
  return [...porCapa.values()].flatMap(l => {
    if (l.length <= MAX_POR_CAPA) return l;
    const juntos = new Map<string, ObjetoModelo>();
    l.forEach(o => { const k = `${o.color.join(',')}|${o.opacidad}`, j = juntos.get(k); if (j) j.tri.push(...o.tri); else juntos.set(k, { ...o, ruta: [], nombre: `${o.capa} ${juntos.size + 1}`, tri: [...o.tri] }); });
    return [...juntos.values()];
  });
}

/** los objetos visibles, el título y el nombre de archivo (o el aviso de por qué no hay nada) */
function preparar(juntar = true): { objs: ObjetoModelo[]; titulo: string; base: string } | string {
  const g = modelo3DVisible();
  if (!g) return 'Abrí la axonometría (la vista 3D de la derecha) para exportar el modelo.';
  const objs = objetosDelModelo(g, juntar);
  if (!objs.length) return 'No hay nada para exportar: prendé las losas, la fachada o el exoesqueleto en la vista 3D.';
  const titulo = estado.proyecto.nombre || 'torre';
  const base = titulo.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w.-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60) || 'torre';
  return { objs, titulo, base };
}
const bajar = (blob: Blob, nombre: string) => {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nombre;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
};

/** el .skp solo (OpenSKP se carga recién al pedirlo) */
export async function exportarSKP(): Promise<string> {
  const pr = preparar(false); if (typeof pr === 'string') return pr;
  const { aSKP } = await import('../engine/modeloSkp');
  const r = aSKP(pr.objs);
  bajar(new Blob([r.bytes as BlobPart], { type: 'application/vnd.sketchup.skp' }), `${pr.base}.skp`);
  const capas = [...new Set(pr.objs.map(o => o.capa))];
  return `Archivo de SketchUp exportado (${pr.base}.skp): ${r.grupos} grupos con ${r.caras} caras, en las etiquetas ${capas.join(', ')}. Se abre con doble clic en SketchUp 2017 o más nuevo.`;
}

export async function exportarModelo3D(): Promise<string> {
  const pr = preparar(); if (typeof pr === 'string') return pr;
  const { objs, titulo, base } = pr;
  const { obj, mtl } = aOBJ(objs, `${base}.mtl`, titulo);
  const dae = aDAE(objs, titulo);
  const capas = [...new Set(objs.map(o => o.capa))];
  const leame = [
    `${titulo} · modelo 3D exportado de Torre 3D`,
    '',
    `Capas: ${capas.join(', ')} (lo que estaba prendido en la vista 3D). Unidades: metros, z hacia arriba.`,
    '',
    `Rhino: Archivo → Importar → ${base}.obj (dejá el .mtl en la misma carpeta; en las opciones, «grupos como capas»).`,
    `SketchUp: doble clic en ${base}.skp (SketchUp 2017 o más nuevo): cada elemento es un grupo con su nombre, en la etiqueta`,
    `de su capa. Si tu SketchUp es más viejo: Archivo → Importar → ${base}.dae (tipo COLLADA).`,
    'Blender, 3ds Max y otros: el .obj o el .dae.',
    '',
    'Las curvas llegan como mallas finas (el render las suaviza con «Suavizar» / «Smooth»). Los colores son los de la',
    'vista; para el render conviene asignarles los materiales del programa.',
  ].join('\n');
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  const { aSKP } = await import('../engine/modeloSkp');
  zip.file(`${base}.obj`, obj); zip.file(`${base}.mtl`, mtl); zip.file(`${base}.dae`, dae); zip.file(`${base}.skp`, aSKP(objetosDelModelo(modelo3DVisible()!, false)).bytes); zip.file('LEAME.txt', leame);
  bajar(await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' }), `${base}_modelo3d.zip`);
  return `Modelo 3D exportado: ${objs.length} objetos en ${capas.length} capas (${capas.join(', ')}), en .obj (Rhino), .dae y .skp (SketchUp).`;
}
