import { describe, expect, it } from 'vitest';
import { ejemploGuia, type Muro, type Proyecto } from './modelo';
import { calcularProyecto } from './calculoProyecto';
import { acopleDePieza } from './acopleCalados';
import { acoplarFila } from './murosAcoplados';

/** la torre de la guía (20 pisos) con su tabique T1 (M1, 4,5 m en y) calado por una puerta en el medio en cada piso */
function conPuerta(metodo: 'cirsoc' | 'planilla'): Proyecto {
  const p = ejemploGuia();
  p.calculo = { metodo };
  const m1 = p.muros.find(m => m.id === 'M1')!;
  m1.aberturas = [{ s: 0, ancho: 0.9, desde: 0, alto: 2.1 }];
  return p;
}

describe('calados con dintel en el método CIRSOC: muros acoplados (pedido del usuario, 04/12)', () => {
  it('un tabique con una puerta en el medio: dos lados, una fila de dinteles y el J entre sueltos y sección neta', () => {
    const p = conPuerta('cirsoc');
    const m1 = p.muros.find(m => m.id === 'M1')!;
    const ac = acopleDePieza(p, [m1], 'A')!;
    expect(ac.lados).toHaveLength(2);
    expect(ac.dinteles).toHaveLength(1);
    expect(ac.dinteles[0].b).toBeCloseTo(0.9, 6);
    // la altura de piso de la guía es de 3 m (la PB de 4 m entra en el promedio de 64 m / 21 pisos)
    expect(ac.dinteles[0].d).toBeCloseTo(64 / 21 - 2.1, 6);
    const L = (4.5 - 0.9) / 2, t = 0.2;
    const ref = acoplarFila([{ A: L * t, I: (t * L ** 3) / 12, x: -(0.45 + L / 2) }, { A: L * t, I: (t * L ** 3) / 12, x: 0.45 + L / 2 }], [{ b: 0.9, d: 64 / 21 - 2.1, t }], 64 / 21, 64);
    expect(ac.Jef).toBeCloseTo(ref.Jef, 9);
    expect(ac.Jef).toBeGreaterThan(ac.Jsueltos); expect(ac.Jef).toBeLessThan(ac.Jneta);
    // en el viento B el tabique no se parte en el sentido del viento: sin acople
    expect(acopleDePieza(p, [m1], 'B')).toBeNull();
  });
  it('el cálculo CIRSOC lleva a la hoja J el J acoplado; la planilla de la cátedra sigue con el calado entero', () => {
    const cir = calcularProyecto(conPuerta('cirsoc')), pla = calcularProyecto(conPuerta('planilla'));
    const t1c = cir.asig.piezas.find(x => x.dir === 'A' && x.nombre === 'T1')!, t1p = pla.asig.piezas.find(x => x.dir === 'A' && x.nombre === 'T1')!;
    expect(t1c.acople).toBeTruthy();
    expect(t1c.Jreal).toBeCloseTo(t1c.acople!.Jef, 6);
    const b = t1c.fila.B!, h = t1c.fila.C!;
    expect((b * h ** 3) / 12).toBeCloseTo(t1c.acople!.Jef, 6);       // el rectángulo equivalente de la hoja J
    expect(t1p.acople).toBeUndefined();
    expect(t1p.Jhoja).toBeCloseTo((0.2 * 4.5 ** 3) / 12, 6);          // entero, como la cátedra
    expect(t1c.avisos.some(a => a.startsWith('Muros acoplados'))).toBe(true);
  });
  it('una puerta hecha con «Calar» (dos tramos y un vano con dintel) también se acopla', () => {
    const p = ejemploGuia(); p.calculo = { metodo: 'cirsoc' };
    const m1 = p.muros.find(m => m.id === 'M1')!;
    const a: Muro = { ...m1, largo: 1.8, y: m1.y - 1.35, vano: { con: 'M1b', ancho: 0.9, tipo: 'dintel' } };
    const b: Muro = { ...m1, id: 'M1b', largo: 1.8, y: m1.y + 1.35, areaInf: 0 };
    p.muros = p.muros.filter(m => m.id !== 'M1').concat(a, b);
    const ac = acopleDePieza(p, [a, b], 'A')!;
    expect(ac.lados).toHaveLength(2);
    expect(ac.dinteles[0].b).toBeCloseTo(0.9, 6);
    const t1 = calcularProyecto(p).asig.piezas.find(x => x.dir === 'A' && x.nombre === 'T1')!;
    expect(t1.acople?.Jef).toBeCloseTo(ac.Jef, 9);
  });
  it('un calado que no parte la pieza (puerta en un ala, la pieza sigue unida) no se acopla', () => {
    const p = ejemploGuia(); p.calculo = { metodo: 'cirsoc' };
    const t5 = p.muros.filter(m => m.piezaA === 'T5');
    t5.find(m => m.id === 'M6')!.aberturas = [{ s: 0, ancho: 0.9, desde: 0, alto: 2.1 }];
    expect(acopleDePieza(p, t5, 'A')).toBeNull();
  });
});
