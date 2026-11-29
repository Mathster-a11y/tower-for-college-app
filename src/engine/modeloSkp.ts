/**
 * El modelo 3D como archivo de SketchUp (.skp) nativo, escrito con OpenSKP (MIT, sin el SDK de SketchUp): formato
 * SketchUp 2017, que abre cualquier SketchUp desde 2017 (también el de la web). Cada elemento es un grupo con su
 * nombre, en la etiqueta (capa) de su capa, con su material (color y transparencia). Unidades del modelo: metros.
 *
 * El 3D de la app son triángulos; SketchUp trabaja con caras planas, así que los triángulos coplanares que se tocan se
 * juntan en una cara con su contorno y sus huecos (una losa es una cara arriba y una abajo, no cientos de triángulos con
 * sus diagonales a la vista).
 */
import { create } from 'openskp';
import type { ObjetoModelo } from './modelo3d';

export type P3 = [number, number, number];
export interface CaraPlana { contorno: P3[]; huecos: P3[][]; normal: P3 }

const sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cruz = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const punto = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const largo = (a: P3) => Math.hypot(a[0], a[1], a[2]);

/** área con signo de un anillo, mirada desde la normal (positiva: antihoraria) */
function areaSigno(pol: P3[], n: P3): number {
  let s: P3 = [0, 0, 0];
  for (let i = 0; i < pol.length; i++) { const c = cruz(pol[i], pol[(i + 1) % pol.length]); s = [s[0] + c[0], s[1] + c[1], s[2] + c[2]]; }
  return punto(s, n) / 2;
}
/** el punto adentro del anillo (proyectado en el plano de la normal) */
function adentro(q: P3, pol: P3[], n: P3): boolean {
  const k = Math.abs(n[0]) >= Math.abs(n[1]) && Math.abs(n[0]) >= Math.abs(n[2]) ? 0 : Math.abs(n[1]) >= Math.abs(n[2]) ? 1 : 2;
  const [u, v] = [[1, 2], [2, 0], [0, 1]][k];
  let dentro = false;
  for (let i = 0, j = pol.length - 1; i < pol.length; j = i++) {
    const a = pol[i], b = pol[j];
    if ((a[v] > q[v]) !== (b[v] > q[v]) && q[u] < ((b[u] - a[u]) * (q[v] - a[v])) / (b[v] - a[v]) + a[u]) dentro = !dentro;
  }
  return dentro;
}
/** saca los vértices que quedan en línea recta con sus vecinos (SketchUp los dejaría como aristas partidas) */
function sinColineales(pol: P3[]): P3[] {
  let out = pol;
  for (let cambio = true; cambio && out.length > 3;) {
    cambio = false;
    for (let i = 0; i < out.length && out.length > 3; i++) {
      const a = out[(i + out.length - 1) % out.length], b = out[i], c = out[(i + 1) % out.length];
      const ab = sub(b, a), bc = sub(c, b), l = largo(ab) * largo(bc);
      if (l === 0 || largo(cruz(ab, bc)) <= 1e-9 * l) { out = out.filter((_, j) => j !== i); cambio = true; break; }
    }
  }
  return out;
}

/**
 * Junta los triángulos coplanares (y que se tocan) en caras planas con su contorno y sus huecos. «tri»: x, y, z de cada
 * vértice, de a tres por triángulo. Los vértices que coinciden al décimo de milímetro se toman como el mismo.
 */
export function carasPlanas(tri: number[]): CaraPlana[] {
  const pts: P3[] = [], idx = new Map<string, number>();
  const id = (x: number, y: number, z: number) => {
    const k = `${Math.round(x * 1e4)},${Math.round(y * 1e4)},${Math.round(z * 1e4)}`;
    let i = idx.get(k);
    if (i === undefined) { i = pts.length; idx.set(k, i); pts.push([x, y, z]); }
    return i;
  };
  // los triángulos por plano (normal y distancia al origen, redondeadas)
  const planos = new Map<string, { n: P3; t: [number, number, number][] }>();
  for (let i = 0; i + 8 < tri.length; i += 9) {
    const a = id(tri[i], tri[i + 1], tri[i + 2]), b = id(tri[i + 3], tri[i + 4], tri[i + 5]), c = id(tri[i + 6], tri[i + 7], tri[i + 8]);
    if (a === b || b === c || a === c) continue;
    const nn = cruz(sub(pts[b], pts[a]), sub(pts[c], pts[a])), l = largo(nn);
    if (l < 1e-12) continue;
    const n: P3 = [nn[0] / l, nn[1] / l, nn[2] / l], d = punto(n, pts[a]);
    const k = `${Math.round(n[0] * 1e4)},${Math.round(n[1] * 1e4)},${Math.round(n[2] * 1e4)},${Math.round(d * 1e4)}`;
    let p = planos.get(k);
    if (!p) planos.set(k, p = { n, t: [] });
    p.t.push([a, b, c]);
  }
  const caras: CaraPlana[] = [];
  for (const { n, t } of planos.values()) {
    // los bordes: las aristas que no comparte otro triángulo del plano (las de adentro se anulan de a pares)
    const borde = new Map<string, [number, number]>();
    for (const [a, b, c] of t) for (const [u, v] of [[a, b], [b, c], [c, a]]) {
      const inv = `${v}>${u}`;
      if (borde.has(inv)) borde.delete(inv); else borde.set(`${u}>${v}`, [u, v]);
    }
    const salen = new Map<number, number[]>();
    for (const [u, v] of borde.values()) { const l = salen.get(u); if (l) l.push(v); else salen.set(u, [v]); }
    // los anillos, encadenando los bordes
    const anillos: P3[][] = [];
    for (const [u0] of borde.values()) {
      if (!salen.get(u0)?.length) continue;
      const anillo: number[] = [u0];
      let u = u0;
      for (let paso = 0; paso <= borde.size; paso++) {
        const l = salen.get(u); if (!l?.length) break;
        const v = l.pop()!;
        if (v === u0) break;
        anillo.push(v); u = v;
      }
      // un anillo que pasa dos veces por el mismo vértice (dos caras que se tocan en una punta) se parte en dos:
      // SketchUp no acepta una cara cuyo borde se toca a sí mismo
      const pila: number[] = [];
      const cerrar = (l: number[]) => { const pol = sinColineales(l.map(i => pts[i])); if (pol.length >= 3) anillos.push(pol); };
      for (const i of anillo) {
        const k = pila.indexOf(i);
        if (k >= 0) cerrar(pila.splice(k));
        pila.push(i);
      }
      cerrar(pila);
    }
    // contornos (antihorarios desde la normal) y huecos (horarios), cada hueco en el contorno más chico que lo contiene
    const ext = anillos.filter(p => areaSigno(p, n) > 0).map(p => ({ p, a: areaSigno(p, n), huecos: [] as P3[][] })).sort((x, y) => x.a - y.a);
    for (const h of anillos.filter(p => areaSigno(p, n) < 0)) {
      const e = ext.find(x => adentro(h[0], x.p, n));
      if (e) e.huecos.push(h);
    }
    ext.forEach(e => caras.push({ contorno: e.p, huecos: e.huecos, normal: n }));
  }
  return caras;
}

const PULGADA = 0.0254;
const aPulg = (p: P3): P3 => [p[0] / PULGADA, p[1] / PULGADA, p[2] / PULGADA];
const a255 = (c: number) => Math.max(0, Math.min(255, Math.round(c * 255)));

interface Nodo { nombre: string; hijos: Map<string, Nodo>; objs: { o: ObjetoModelo; cs: CaraPlana[] }[] }

/**
 * El .skp con todos los objetos (metros, z hacia arriba, como los da objetosDelModelo). Cada elemento es un grupo, dentro
 * de los grupos de su ruta y de su capa: «Muros» → «Pieza T1» → «Muro M3»; «Exoesqueleto» → «Columnas» → «Columna 12»;
 * «Fachada» → «Carpintería piso 3º» (→ «Paño 4»); «Losas» → «Losa 3º». Los objetos con la misma ruta y el mismo nombre
 * (los tramos de un muro con aberturas, por ejemplo) van en un mismo grupo. Todos los grupos llevan la etiqueta de su capa.
 */
export function aSKP(objs: ObjetoModelo[]): { bytes: Uint8Array; caras: number; grupos: number; rotas: number } {
  const skp = create();
  skp.setDocumentOptions({ lengthUnit: 4, lengthPrecision: 3 });
  // primero los materiales, después las etiquetas y al final la geometría (el formato lo pide en ese orden)
  const mats = new Map<string, number>(), usados = new Set<string>();
  const nombre = (b: string) => { let s = b, k = 2; while (usados.has(s)) s = `${b} ${k++}`; usados.add(s); return s; };
  const matDe = (o: ObjetoModelo) => {
    const k = `${o.color.map(a255).join(',')}|${o.opacidad.toFixed(3)}`;
    let m = mats.get(k);
    if (m === undefined) { m = skp.addMaterial(nombre(`${o.capa} ${mats.size + 1}`), o.color.map(a255), Math.max(0, Math.min(1, o.opacidad))); mats.set(k, m); }
    return m;
  };
  objs.forEach(o => matDe(o));
  const capas = new Map<string, number>();
  objs.forEach(o => { if (!capas.has(o.capa)) capas.set(o.capa, skp.addLayer(o.capa, { color: o.color.map(a255) })); });

  // el árbol de grupos: capa → ruta → elemento
  const raices = new Map<string, Nodo>();
  const nodo = (en: Map<string, Nodo>, n: string) => { let x = en.get(n); if (!x) en.set(n, x = { nombre: n, hijos: new Map(), objs: [] }); return x; };
  // un elemento sin caras (triángulos degenerados) no entra: un grupo vacío deja el archivo sin poder escribirse
  objs.forEach(o => {
    const cs = o.tri.length >= 9 ? carasPlanas(o.tri) : [];
    if (!cs.length) return;
    let x = nodo(raices, o.capa);
    for (const r of o.ruta ?? []) x = nodo(x.hijos, r);
    nodo(x.hijos, o.nombre).objs.push({ o, cs });
  });

  let caras = 0, grupos = 0, rotas = 0;
  type Def = Parameters<Parameters<typeof skp.addGroup>[0]>[0];
  const ponerCaras = (g: Def, { o, cs }: { o: ObjetoModelo; cs: CaraPlana[] }) => {
    const material = matDe(o);
    for (const c of cs) {
      try {
        g.addFace(c.contorno.map(aPulg), { material, backMaterial: material, holes: c.huecos.map(h => h.map(aPulg)) });
        caras++;
      } catch {
        // un contorno que el formato no acepta (se toca a sí mismo): la cara va en triángulos
        rotas++;
        const t = c.contorno;
        for (let i = 1; i + 1 < t.length; i++) { try { g.addFace([t[0], t[i], t[i + 1]].map(aPulg), { material, backMaterial: material }); caras++; } catch { /* degenerado */ } }
      }
    }
  };
  // los grupos de adentro primero (cada uno, una definición cerrada que el de arriba coloca como grupo)
  const defs = new Set<string>();
  const nombreDef = (b: string) => { let s = b, k = 2; while (defs.has(s)) s = `${b} #${k++}`; defs.add(s); return s; };
  const armar = (x: Nodo, layer: number): { def: ReturnType<typeof skp.addComponentDefinition>; nombre: string } | null => {
    const hijos = [...x.hijos.values()].map(h => armar(h, layer)).filter(h => h !== null);
    if (!hijos.length && !x.objs.length) return null;
    const def = skp.addComponentDefinition(nombreDef(x.nombre), d => {
      x.objs.forEach(o => ponerCaras(d, o));
      hijos.forEach(h => d.addGroupInstance(h.def, { name: h.nombre, layer }));
    });
    grupos++;
    return { def, nombre: x.nombre };
  };
  const arriba = [...raices.values()].map(r => {
    const layer = capas.get(r.nombre)!;
    return { r, layer, hijos: [...r.hijos.values()].map(h => armar(h, layer)).filter(h => h !== null) };
  });
  // y al final un grupo por capa en el modelo
  if (!raices.size) throw new Error('No quedó ninguna cara para exportar: prendé las losas, los muros, la fachada o el exoesqueleto en la vista 3D.');
  arriba.forEach(({ r, layer, hijos }) => {
    if (!hijos.length && !r.objs.length) return;
    skp.addGroup(g => {
      r.objs.forEach(o => ponerCaras(g, o));
      hijos.forEach(h => g.addGroupInstance(h.def, { name: h.nombre, layer }));
    }, { name: r.nombre, layer });
    grupos++;
  });
  if (!caras) throw new Error('No quedó ninguna cara para exportar: prendé las losas, los muros, la fachada o el exoesqueleto en la vista 3D.');
  return { bytes: skp.toBytes(), caras, grupos, rotas };
}
