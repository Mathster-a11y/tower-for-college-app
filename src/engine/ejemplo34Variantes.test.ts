/** Las dos variantes de la torre de 34 que verifican: la 01 con la planilla y la 02 con todo lo del CIRSOC. */
import { describe, expect, it } from 'vitest';
import { calcularProyecto } from './calculoProyecto';
import { ejemplo34Cirsoc, ejemplo34Planilla } from './ejemplo34Variantes';
import { ejemploPlanta34 } from './ejemplo34';
import { leerProyecto } from './lector';

const noVerifican = (p: ReturnType<typeof ejemploPlanta34>) => calcularProyecto(p).controles.filter(c => c.estado === 'no verifica').map(c => `${c.grupo} · ${c.nombre}`);

describe('torre de 34 pisos: las variantes que verifican', () => {
  it('01: con la planilla (su método) verifica todo; la planta es la misma, con columnas de Ø 0,70 m y las áreas reales', () => {
    const p = ejemplo34Planilla(), o = ejemploPlanta34();
    expect(leerProyecto(JSON.parse(JSON.stringify(p))).ok).toBe(true);
    expect(p.calculo?.metodo).toBe('planilla');
    expect(noVerifican(p)).toEqual([]);
    expect(p.muros.map(m => [m.id, m.x, m.y])).toEqual(o.muros.map(m => [m.id, m.x, m.y]));
    expect(p.muros.filter(m => m.tipo === 'tubo-circ').every(m => m.largo === 0.7)).toBe(true);
    // las áreas de influencia son las de la losa (las mismas que la torre original, que ya las trae: pedido del usuario)
    expect(p.muros.map(m => m.areaInf)).toEqual(o.muros.map(m => m.areaInf));
    expect(p.muros.reduce((s, m) => s + m.areaInf, 0)).toBeGreaterThan(2 * 10 * p.muros.length);
    expect(o.areasAuto).toBeDefined();
  });
  it('02: con el CIRSOC (viento del 102-25, 101-25 y 201) verifica todo; también con la planilla', () => {
    const p = ejemplo34Cirsoc();
    expect(leerProyecto(JSON.parse(JSON.stringify(p))).ok).toBe(true);
    expect(p.calculo?.metodo).toBe('cirsoc');
    expect(noVerifican(p)).toEqual([]);
    const q = ejemplo34Cirsoc(); q.calculo = { ...q.calculo!, metodo: 'planilla' };
    expect(noVerifican(q)).toEqual([]);
    expect(p.hormigon).toBe('H40');
    expect(p.muros.filter(m => !m.tipo).every(m => m.espesor === 0.5)).toBe(true);
  });
  it('la torre original con el CIRSOC no verifica (por eso las variantes)', () => {
    const p = ejemploPlanta34(); p.calculo = { ...p.calculo!, metodo: 'cirsoc' };
    expect(noVerifican(p).length).toBeGreaterThan(0);
  });
});
