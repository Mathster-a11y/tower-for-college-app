/** El .skp de SketchUp: caras planas (no triángulos), con huecos, por grupos y etiquetas, y que OpenSKP lo vuelva a leer. */
import { describe, expect, it } from 'vitest';
import { parseSkp } from 'openskp';
import { aSKP, carasPlanas } from './modeloSkp';
import type { ObjetoModelo } from './modelo3d';

function cubo(dx: number, l = 1): number[] {
  const v = [[0, 0, 0], [l, 0, 0], [l, l, 0], [0, l, 0], [0, 0, l], [l, 0, l], [l, l, l], [0, l, l]].map(([x, y, z]) => [x + dx, y, z]);
  const f = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
  return f.flatMap(t => t.flatMap(i => v[i]));
}
/** una losa cuadrada de 3 × 3 con un hueco de 1 × 1 en el medio, triangulada como lo hace three (8 triángulos, z = 0, mirando arriba) */
function losaConHueco(): number[] {
  const o = [[0, 0], [3, 0], [3, 3], [0, 3]], h = [[1, 1], [2, 1], [2, 2], [1, 2]];
  const q = (a: number[], b: number[], c: number[], d: number[]) => [a, b, c, a, c, d].flatMap(p => [p[0], p[1], 0]);
  return [...q(o[0], o[1], h[1], h[0]), ...q(o[1], o[2], h[2], h[1]), ...q(o[2], o[3], h[3], h[2]), ...q(o[3], o[0], h[0], h[3])];
}

describe('modelo 3D para SketchUp (.skp)', () => {
  it('un cubo triangulado son 6 caras de 4 vértices, sin las diagonales', () => {
    const cs = carasPlanas(cubo(0));
    expect(cs.length).toBe(6);
    cs.forEach(c => { expect(c.contorno.length).toBe(4); expect(c.huecos.length).toBe(0); });
  });
  it('una losa con un hueco: una sola cara con su contorno y el hueco', () => {
    const cs = carasPlanas(losaConHueco());
    expect(cs.length).toBe(1);
    expect(cs[0].contorno.length).toBe(4);
    expect(cs[0].huecos.length).toBe(1);
    expect(cs[0].huecos[0].length).toBe(4);
  });
  it('el archivo: cada elemento un grupo dentro de su pieza o clase y de su capa, con etiqueta; OpenSKP lo vuelve a leer', () => {
    const objs: ObjetoModelo[] = [
      { capa: 'Losas', nombre: 'Losa 1°', color: [0.8, 0.8, 0.8], opacidad: 0.5, tri: cubo(0, 2) },
      { capa: 'Losas', nombre: 'Losa 2°', color: [0.8, 0.8, 0.8], opacidad: 0.5, tri: cubo(3, 2) },
      { capa: 'Muros', ruta: ['Pieza T1'], nombre: 'Muro M1', color: [0.2, 0.3, 0.4], opacidad: 1, tri: cubo(6, 2) },
      // un muro con aberturas llega en tramos: un solo grupo
      { capa: 'Muros', ruta: ['Pieza T1'], nombre: 'Muro M2', color: [0.2, 0.3, 0.4], opacidad: 1, tri: cubo(9, 1) },
      { capa: 'Muros', ruta: ['Pieza T1'], nombre: 'Muro M2', color: [0.2, 0.3, 0.4], opacidad: 1, tri: cubo(11, 1) },
      { capa: 'Muros', nombre: 'Columna C1', color: [0.2, 0.3, 0.4], opacidad: 1, tri: cubo(13, 1) },
      { capa: 'Exoesqueleto', ruta: ['Columnas'], nombre: 'Columna 1', color: [0.5, 0.5, 0.5], opacidad: 1, tri: cubo(15, 1) },
    ];
    const r = aSKP(objs);
    // Losas, Muros, Exoesqueleto · Losa 1°, Losa 2° · Pieza T1, Muro M1, Muro M2, Columna C1 · Columnas, Columna 1
    expect(r.grupos).toBe(11); expect(r.caras).toBe(42); expect(r.rotas).toBe(0);
    const m = parseSkp(r.bytes);
    expect(m.layers.map(l => l.name)).toEqual(expect.arrayContaining(['Losas', 'Muros', 'Exoesqueleto']));
    const defs = [...m.definitions.values()];
    expect(defs.reduce((s, d) => s + d.faces.length, 0)).toBe(42);
    const porNombre = new Map(defs.map(d => [d.name, d]));
    // la pieza tiene adentro los dos muros, cada uno su grupo; el muro de dos tramos, 12 caras en un grupo
    const pieza = porNombre.get('Pieza T1')!;
    expect(pieza.instances.length).toBe(2);
    expect(porNombre.get('Muro M2')!.faces.length).toBe(12);
    expect(porNombre.get('Columnas')!.instances.length).toBe(1);
    // en el modelo, un grupo por capa con su etiqueta
    expect(m.root.instances.length).toBe(3);
  });
});

describe('modelo 3D para SketchUp: casos borde', () => {
  const q = (x: number, y: number) => [[x, y], [x + 1, y], [x + 1, y + 1], [x, y], [x + 1, y + 1], [x, y + 1]].flatMap(p => [p[0], p[1], 0]);
  it('dos caras coplanares que se tocan en una punta son dos caras, ninguna con un vértice repetido', () => {
    const cs = carasPlanas([...q(0, 0), ...q(1, 1)]);
    expect(cs.length).toBe(2);
    cs.forEach(c => { expect(c.contorno.length).toBe(4); expect(new Set(c.contorno.map(p => p.join(','))).size).toBe(4); });
  });
  it('sin nada que exportar avisa en castellano', () => {
    expect(() => aSKP([])).toThrow(/ninguna cara/);
    expect(() => aSKP([{ capa: 'X', nombre: 'x', color: [0, 0, 0], opacidad: 1, tri: [0, 0, 0, 0, 0, 0, 0, 0, 0] }])).toThrow(/ninguna cara/);
  });
});
