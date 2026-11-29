import { describe, expect, it } from 'vitest';
import { calarMuro, tuboEnTabiques } from './dibujo';
import { aPlanilla, Jreal } from './mapping';
import { proyectoVacio, type Muro } from './modelo';

const tab = (id: string, x: number, y: number, largo: number, extra: Partial<Muro> = {}): Muro => ({ id, dir: 'Y', x, y, largo, espesor: 0.25, llega: true, areaInf: 12, piezaA: 'T1', pegadoA: '', piezaB: 'T1B', pegadoB: '', ...extra });

describe('calar tabiques y tubos', () => {
  it('un tabique con un hueco de toda la altura queda en dos piezas, con el área repartida por largo', () => {
    const r = calarMuro([tab('M1', 0, 0, 6)], 'M1', { x: 0, y: 1 }, 1, 'hueco');
    if ('error' in r) throw new Error(r.error);
    expect(r.muros).toHaveLength(2);
    const [a, b] = r.muros;
    expect(a.largo + b.largo).toBeCloseTo(5, 9);
    expect(a.areaInf + b.areaInf).toBeCloseTo(12, 6);
    expect(a.piezaA).not.toBe(b.piezaA);
    expect(a.vano).toEqual({ con: b.id, ancho: 1, tipo: 'hueco' });
    // el vano queda centrado donde se tocó: entre y = 0,5 y 1,5
    expect(a.y + a.largo / 2).toBeCloseTo(0.5, 9); expect(b.y - b.largo / 2).toBeCloseTo(1.5, 9);
  });
  it('con dintel los dos tramos siguen en la misma pieza y la hoja lleva su J (con Steiner)', () => {
    const p = proyectoVacio();
    const r = calarMuro([tab('M1', 0, 0, 6)], 'M1', { x: 0, y: 0 }, 0.9, 'dintel');
    if ('error' in r) throw new Error(r.error);
    p.muros = r.muros;
    expect(new Set(p.muros.map(m => m.piezaA)).size).toBe(1);
    const pz = aPlanilla(p).piezas.find(z => z.dir === 'A')!;
    expect(pz.Jreal!).toBeCloseTo(Jreal(r.muros, 'A'), 9);
    expect(pz.Jreal!).toBeLessThan((0.25 * 6 ** 3) / 12);            // menos que el muro entero
    expect(Math.abs(pz.Jhoja! - pz.Jreal!) / pz.Jreal!).toBeLessThan(0.05);
  });
  it('un vano que no entra devuelve un error', () => {
    expect('error' in calarMuro([tab('M1', 0, 0, 1)], 'M1', { x: 0, y: 0 }, 0.9, 'dintel')).toBe(true);
  });
  it('un tubo se pasa a sus cuatro tabiques (mismo J) y se cala la cara más cercana', () => {
    const tubo: Muro = { ...tab('M1', 0, 0, 6), tipo: 'tubo-rect', ladoY: 4, espesor: 0.3, areaInf: 40 };
    let k = 1; const caras = tuboEnTabiques(tubo, () => `N${k++}`);
    expect(caras).toHaveLength(4);
    expect(Jreal(caras, 'A')).toBeCloseTo(Jreal([tubo], 'A'), 6);
    expect(Jreal(caras, 'B')).toBeCloseTo(Jreal([tubo], 'B'), 6);
    expect(caras.reduce((s, c) => s + c.areaInf, 0)).toBeCloseTo(40, 1);
    const r = calarMuro([tubo], 'M1', { x: 1, y: 2 }, 1.2, 'dintel');            // cara de arriba
    if ('error' in r) throw new Error(r.error);
    expect(r.muros).toHaveLength(5);
    expect(new Set(r.muros.map(m => m.piezaA)).size).toBe(1);
    expect(r.muros.some(m => m.vano && m.dir === 'X' && m.y > 1.8)).toBe(true);
  });
});

describe('torre de 34 pisos (la de Justo y Augusto, ejemplo de la planilla)', () => {
  it('se arma completa: niveles sobre PB hasta la azotea, piezas en los dos vientos y la planilla calcula', async () => {
    const { ejemploPlanta34 } = await import('./ejemplo34');
    const { calcularPlanilla } = await import('./planilla');
    const p = ejemploPlanta34();
    expect(p.niveles.filter(n => n.cota > 0)).toHaveLength(32);
    expect(p.niveles[0].cota).toBeCloseTo(118.8, 6);
    expect(p.calculo?.metodo).toBe('planilla');
    const asig = aPlanilla(p);
    // la hoja J tiene 20 filas por viento: se llenan y las piezas que sobran se avisan
    expect(asig.piezas.filter(z => z.dir === 'A' && z.filaHoja !== null)).toHaveLength(20);
    expect(asig.piezas.filter(z => z.dir === 'B' && z.filaHoja !== null)).toHaveLength(20);
    // los dos núcleos entran en los dos vientos, arriba (antes, con el viento B, las columnas circulares llenaban las
    // filas primero y el núcleo T2B quedaba afuera); afuera quedan las columnas de menos J, en orden
    const fila = (n: string) => asig.piezas.find(z => z.nombre === n)!.filaHoja;
    expect([fila('T1'), fila('T2'), fila('T1B'), fila('T2B')]).toEqual([0, 1, 0, 1]);
    expect(['C1', 'C2', 'C18', 'C1B', 'C18B'].map(fila)).toEqual([2, 3, 19, 2, 19]);
    const afuera = asig.avisos.filter(a => a.includes('Quedan afuera las 5 de menos J'));
    expect(afuera).toHaveLength(2);
    expect(afuera[1]).toContain('C19B, C20B, C21B, C22B, C23B');
    const r = calcularPlanilla(asig.datos);
    [r.mnyq.H61, r.mnyq.L99, r.jpar.AY24, r.jort.AY24].forEach(v => expect(Number.isFinite(v)).toBe(true));
    // cada llamada da una copia nueva (editar el ejemplo abierto no lo cambia)
    p.muros[0].largo = 99;
    expect(ejemploPlanta34().muros[0].largo).not.toBe(99);
  });
});
