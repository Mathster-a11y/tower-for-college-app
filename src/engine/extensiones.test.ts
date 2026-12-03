import { describe, expect, it } from 'vitest';
import type { Muro } from './modelo';
import { conExtension, largoEntreNudos, nudos } from './extensiones';
import { detectarJuntas, huellasLimpias, areaPoligono } from './juntas';
import { leerProyecto } from './lector';
import { ejemploPlanta34 } from './ejemplo34';

const mk = (id: string, dir: 'X' | 'Y', x: number, y: number, largo: number, e: number): Muro => ({ id, dir, x, y, largo, espesor: e, llega: true, areaInf: 0, piezaA: '', pegadoA: '', piezaB: '', pegadoB: '' });

describe('extensiones de un tabique más allá de su nudo', () => {
  it('el nudo no se mueve: cambian el largo y el centro', () => {
    const m = mk('A', 'Y', 0, 3, 6, 0.5);                       // de (0,0) a (0,6)
    const n0 = nudos(m);
    const e = conExtension(m, 'ini', 1)!;
    expect(e.largo).toBeCloseTo(7, 9); expect(e.y).toBeCloseTo(2.5, 9); expect(e.extIni).toBe(1);
    expect(nudos(e)).toEqual(n0);
    expect(largoEntreNudos(e)).toBeCloseTo(6, 9);
    const f = conExtension(e, 'fin', 0.5)!;
    expect(nudos(f)[0].y).toBeCloseTo(0, 9); expect(nudos(f)[1].y).toBeCloseTo(6, 9);
    expect(f.largo).toBeCloseTo(7.5, 9);
    // volver a 0 deja el muro como estaba
    const g = conExtension(conExtension(f, 'ini', 0)!, 'fin', 0)!;
    expect(g.largo).toBeCloseTo(6, 9); expect(g.y).toBeCloseTo(3, 9); expect(g.extIni).toBeUndefined(); expect(g.extFin).toBeUndefined();
  });
  it('no se puede recortar (valores negativos) ni extender un tubo', () => {
    const m = mk('A', 'X', 0, 0, 4, 0.3);
    expect(conExtension(m, 'fin', -0.5)).toBeNull();
    expect(conExtension({ ...m, tipo: 'tubo-circ' }, 'fin', 1)).toBeNull();
  });
  it('en una esquina: el vecino pasa a cortarse contra la cara del muro extendido (contrafuerte)', () => {
    const A = mk('A', 'Y', 0, 3, 6, 0.5), B = mk('B', 'X', 2, 0, 4, 0.2);     // L en (0,0)
    expect(detectarJuntas([A, B])[0].tipo).toBe('L');
    const Ae = conExtension(A, 'ini', 1)!;
    const j = detectarJuntas([Ae, B]);
    expect(j[0].tipo).toBe('T');
    const h = huellasLimpias([Ae, B], j);
    // B arranca en la cara de A (x = 0,25) y A sigue entero, 1 m por debajo del nudo
    const xsB = h.get('B')![0].map(p => p.x);
    expect(Math.min(...xsB)).toBeCloseTo(0.25, 9);
    expect(h.has('A')).toBe(false);                               // A no se recorta: se dibuja entero
    expect(Math.abs(areaPoligono(h.get('B')![0]))).toBeCloseTo((4 - 0.25) * 0.2, 9);
  });
  it('el lector acepta extensiones válidas y rechaza las que no', () => {
    const p = ejemploPlanta34();
    const t = p.muros.find(m => !m.tipo)!;
    Object.assign(t, conExtension(t, 'fin', 0.5)!);
    expect(leerProyecto(JSON.parse(JSON.stringify(p))).ok).toBe(true);
    (t as Muro).extFin = -1;
    expect(leerProyecto(JSON.parse(JSON.stringify(p))).ok).toBe(false);
  });
});
