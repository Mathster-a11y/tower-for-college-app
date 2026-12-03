/** «Renumerar»: piezas por J decreciente (T y C), la pieza B como la A con «B», muros en sentido horario, y todas las referencias. */
import { describe, expect, it } from 'vitest';
import { aplicarRenumerar, planRenumerar } from './renumerar';
import { ejemploPlanta34 } from './ejemplo34';
import { aPlanilla } from './mapping';
import type { Muro, Proyecto } from './modelo';

describe('renumerar', () => {
  it('la torre de 34 ya está en orden: no cambia nada (salvo dar vuelta los núcleos si el J manda)', () => {
    const p = ejemploPlanta34(), plan = planRenumerar(p);
    // T1 (220,46) tiene un poco más de J que T2 (220,36): los núcleos quedan; las columnas tienen todas el mismo J y van en orden de lectura
    expect(plan.piezasA.filter(([a]) => a.startsWith('T'))).toEqual([]);
    expect(plan.muros.filter(([a]) => a.startsWith('M'))).toEqual([]);
  });
  it('después de borrar una columna y agregar otra, los nombres vuelven a ser seguidos y las referencias siguen', () => {
    const p: Proyecto = ejemploPlanta34();
    // se borra C5 y se agrega una columna nueva con nombres sueltos
    p.muros = p.muros.filter(m => m.id !== 'C5');
    const c1 = p.muros.find(m => m.id === 'C1')!;
    p.muros.push({ ...c1, id: 'M99', x: 0, y: 9, piezaA: 'T77', piezaB: 'T77B', gd: undefined });
    // una referencia a un muro (ala pegada) y una clase de pieza por nombre
    p.muros.find(m => m.id === 'M1')!.pegadoA = 'M2';
    p.clasesPieza = { C6: { enJ: false } };
    const c6 = p.muros.find(m => m.piezaA === 'C6')!, donde = [c6.x, c6.y];
    const plan = planRenumerar(p);
    const antes = Object.fromEntries(p.muros.map(m => [m.id, { x: m.x, y: m.y }]));
    aplicarRenumerar(p, plan);
    const cols = p.muros.filter(m => m.id.startsWith('C')).map(m => m.id).sort((a, b) => a.localeCompare(b, 'es', { numeric: true }));
    expect(cols).toEqual(Array.from({ length: 23 }, (_, i) => `C${i + 1}`));
    expect(new Set(p.muros.map(m => m.id)).size).toBe(p.muros.length);
    // cada columna es su propia pieza C#, con su par C#B
    p.muros.filter(m => m.id.startsWith('C')).forEach(m => { expect(m.piezaA).toMatch(/^C\d+$/); expect(m.piezaB).toBe(`${m.piezaA}B`); });
    // la clase de pieza siguió a la columna (a la misma posición)
    const conClase = Object.keys(p.clasesPieza!)[0], m6 = p.muros.find(m => m.piezaA === conClase)!;
    expect([m6.x, m6.y]).toEqual(donde);
    // el ala sigue pegada al mismo muro (por posición)
    const ala = p.muros.find(m => m.pegadoA)!, alma = p.muros.find(m => m.id === ala.pegadoA)!;
    expect([alma.x, alma.y]).toEqual([antes.M2.x, antes.M2.y]);
    // la planilla sigue calculando igual: los dos núcleos y las columnas
    const a = aPlanilla(p);
    expect(a.piezas.filter(z => z.dir === 'B' && z.filaHoja !== null).map(z => z.nombre).slice(0, 2).sort()).toEqual(['T1B', 'T2B']);
  });
  it('juntas: la clave se rehace y «pasa A / pasa B» sigue al mismo muro', () => {
    const m = (id: string, x: number): Muro => ({ id, dir: 'Y', x, y: 0, largo: 4, espesor: 0.2, llega: true, areaInf: 1, piezaA: `P${id}`, pegadoA: '', piezaB: `P${id}B`, pegadoB: '' });
    const p = { muros: [m('Z9', -2), m('A1', 2)], juntas: { 'A1|Z9': 'pasaA' } } as unknown as Proyecto;
    aplicarRenumerar(p, planRenumerar(p));
    // los dos muros tienen el mismo J: en orden de lectura, Z9 (x = −2) pasa a M1 y A1 a M2; pasaba A1, que ahora es M2
    expect(p.muros.map(x => x.id)).toEqual(['M1', 'M2']);
    expect(p.juntas).toEqual({ 'M1|M2': 'pasaB' });
  });
});
