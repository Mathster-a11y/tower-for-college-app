import { describe, expect, it } from 'vitest';
import { proyectoVacio, type Muro } from './modelo';
import { aplicar, girarLibre, muroSobreCamino } from './colocar';
import { datosArco, muroDesdeReceta, recetaArco, recetaEnPlanta } from './muroCamino';
import { propiedades } from './perfil';
import { espejarMuro, girarMuro } from './grupos';
import { leerProyecto } from './lector';
import { proyectoDesdeTablas, tablasProyecto } from '../xlsx/proyectoTablas';

/** media corona de radio de eje R y espesor t, de 0° a 180° (semicírculo por arriba, centro en c) */
function semicirculo(cx = 0, cy = 0, R = 5, t = 0.3) {
  const p = proyectoVacio();
  const r = muroSobreCamino(p, { id: 'C', nombre: '', v: [{ x: cx + R, y: cy, b: 1 }, { x: cx - R, y: cy }], cerrado: false }, t, undefined, 'eje');
  if ('error' in r) throw new Error(r.error);
  return { p, m: p.muros.find(x => x.id === r.id)! };
}
const area = (m: Muro) => Math.abs(propiedades(m.perfil!).A);

describe('muro sobre un camino que recuerda su receta (pedido del usuario, 04/12)', () => {
  it('guarda camino, espesor y justificación; el arco se lee por sus números', () => {
    const { m } = semicirculo(2, 3);
    expect(m.receta).toMatchObject({ e: 0.3, just: 'eje', cerrado: false });
    const d = datosArco(m)!;
    expect(d.cx).toBeCloseTo(2, 6); expect(d.cy).toBeCloseTo(3, 6); expect(d.R).toBeCloseTo(5, 5);
    expect(d.desde).toBeCloseTo(0, 6); expect(d.abarca).toBeCloseTo(180, 6); expect(d.lado).toBe('eje');
    // baricentro de la media corona: ȳ = (R + t²/12R)·sen α/α con α = 90°
    expect(m.y - 3).toBeCloseTo((5 + 0.09 / 60) * (2 / Math.PI), 3);
  });
  it('girar 90°, girar 30°, espejar y escalar: los arcos siguen exactos y el espesor queda igual', () => {
    const { p, m } = semicirculo();
    const A0 = area(m);
    const g = girarMuro(m, 0, 0);
    expect(datosArco(g)!.R).toBeCloseTo(5, 5); expect(area(g)).toBeCloseTo(A0, 3);
    const e = espejarMuro(m, 'y', 0);
    expect(datosArco(e)!.R).toBeCloseTo(5, 5); expect(e.y).toBeCloseTo(-m.y, 6); expect(e.receta!.e).toBe(0.3);
    p.muros = [m];
    girarLibre(p, { m: [m.id], g: [] }, { x: 0, y: 0 }, 30);
    const gl = p.muros[0];
    expect(gl.receta).toBeTruthy(); expect(datosArco(gl)!.desde).toBeCloseTo(30, 4); expect(area(gl)).toBeCloseTo(A0, 3);
    aplicar(p, { m: [gl.id], g: [] }, { t: 'escalar', c: { x: 0, y: 0 }, f: 2, espesor: false });
    const es = p.muros[0];
    expect(datosArco(es)!.R).toBeCloseTo(10, 4);
    expect(es.receta!.e).toBe(0.3);                                   // el espesor no se escala
    expect(area(es)).toBeCloseTo(Math.PI * 10 * 0.3, 2);              // media corona de radio 10 y espesor 0,3
  });
  it('editar por números: radio, ángulo y lado (adentro, eje, afuera) rehacen el muro', () => {
    const { m } = semicirculo();
    const d = { ...datosArco(m)!, R: 4, abarca: 90, lado: 'adentro' as const };
    const r = recetaArco(d); if ('error' in r) throw new Error(r.error);
    const n = muroDesdeReceta(m, r); if ('error' in n) throw new Error(n.error);
    const d2 = datosArco(n)!;
    expect(d2.R).toBeCloseTo(4, 5); expect(d2.abarca).toBeCloseTo(90, 3); expect(d2.lado).toBe('adentro');
    // cuarto de corona entre 3,7 y 4
    expect(area(n)).toBeCloseTo((Math.PI / 4) * (16 - 3.7 ** 2), 3);
    expect(recetaArco({ ...d, R: 0.2, e: 0.3 })).toHaveProperty('error');
  });
  it('editar el contorno a mano suelta la receta', async () => {
    const { m } = semicirculo();
    const { ponerPerfil } = await import('./perfil');
    expect(ponerPerfil(m, { v: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }] }).receta).toBeUndefined();
  });
  it('se guarda en el proyecto y en la planilla (T3D), y un cambio del espesor en la planilla rehace el muro', () => {
    const { p, m } = semicirculo(1, 1);
    expect(leerProyecto(JSON.stringify(p)).ok).toBe(true);
    const tablas = tablasProyecto(p);
    const hojas = tablas.map(t => ({ nombre: t.nombre, filas: t.filas }));
    const muros = hojas.find(h => h.nombre === 'T3D Muros')!;
    const col = (muros.filas[0] as string[]).indexOf('Muro sobre camino');
    expect(muros.filas[1][col]).toContain('justificación=eje');
    muros.filas[1][col] = 'espesor=0,5; justificación=eje; cerrado=no';
    const r = proyectoDesdeTablas(hojas as never, proyectoVacio())!;
    const n = r.proyecto.muros[0];
    expect(n.receta!.e).toBe(0.5);
    expect(datosArco(n)!.R).toBeCloseTo(5, 4);
    expect(recetaEnPlanta(n)!.v[0].x).toBeCloseTo(recetaEnPlanta(m)!.v[0].x, 4);
    expect(area(n)).toBeCloseTo(Math.PI * 5 * 0.5, 3);
  });
});
