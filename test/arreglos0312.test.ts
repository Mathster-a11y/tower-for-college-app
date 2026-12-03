/**
 * Arreglos del 03/12 (pedido del usuario, a partir de los documentos paso a paso de la torre de 34 pisos):
 *  1. método CIRSOC: si la fórmula 1.9-5 no vale (h ≥ 90 m o h ≥ 4·Lef), n1 por Rayleigh con la ménsula de la deriva;
 *  2. método CIRSOC: las columnas no se verifican como tabiques;
 *  3. método Guía: el viento B con su Cp de sotavento según L/B (Fig. 3), no con el del viento A.
 */
import { describe, expect, it } from 'vitest';
import { ejemploPlanta34 } from '../src/engine/ejemplo34';
import { calcularProyecto } from '../src/engine/calculoProyecto';
import { aPlanilla } from '../src/engine/mapping';
import { cpsVientoB } from '../src/engine/correcciones';
import { calcularGuiaPasos, datosGuia } from '../src/engine/metodos/guiaPasos';
import type { Proyecto } from '../src/engine/modelo';

const con = (metodo: 'cirsoc' | 'fem' | 'guia'): Proyecto => ({ ...ejemploPlanta34(), calculo: { metodo, version: 'actual', armado: 'app', verificacion: 'completa' } } as Proyecto);

describe('torre de 34: método CIRSOC', () => {
  const c = calcularProyecto(con('cirsoc'));
  const w = c.cirsoc!.viento;
  it('n1 por Rayleigh (h = 118,8 m: la 1.9-5 no vale) y cerca del modal del FEM', () => {
    expect(w.A.aproximadaValida).toBe(false);
    expect(w.A.metodoFrecuencia).toMatch(/Rayleigh/);
    expect(w.A.n1).toBeCloseTo(0.3016, 3);
    expect(w.B.n1).toBeCloseTo(0.2225, 3);
    const f = calcularProyecto(con('fem')).cirsoc!.viento;
    expect(Math.abs(w.A.n1 / f.A.n1 - 1)).toBeLessThan(0.05);
    expect(Math.abs(w.B.n1 / f.B.n1 - 1)).toBeLessThan(0.05);
    // con la frecuencia bien, Gf ≈ 1 y el viento A baja de 2281 t a unas 1614 t (como el documento del CIRSOC, cap. 8)
    expect(w.A.Gusado).toBeCloseTo(0.989, 2);
    expect(w.A.QPB).toBeCloseTo(1614.4, 0);
  });
  it('las columnas (Ø 0,40 macizas) no se verifican como tabiques', () => {
    expect(c.cirsoc!.verif.map(v => v.nombre).sort()).toEqual(['T1', 'T1B', 'T2', 'T2B']);
    expect(c.controles.some(x => /^C\d+B?: /.test(x.nombre))).toBe(false);
  });
});

describe('torre de 34: método Guía, viento B', () => {
  const p = con('guia'), asig = aPlanilla(p);
  const iPB = p.niveles.reduce((k, n, i) => (n.cota >= 0 ? i : k), -1);
  it('Cp de sotavento del B con L/B = 40,4/25 = 1,62 → −0,377', () => {
    expect(cpsVientoB(asig.datos, asig.filaNivel[iPB])).toBeCloseTo(-0.3768, 4);
    expect(datosGuia(p, asig.piezas).viento.CpsB).toBeCloseTo(-0.3768, 4);
  });
  it('el viento B baja un 11 % y el A no cambia; el método Guía y la planilla de la guía dan lo mismo', () => {
    const g = calcularGuiaPasos(datosGuia(p, asig.piezas));
    expect(g.totales.WA).toBeCloseTo(958.92, 1);
    expect(g.totales.WB).toBeCloseTo(431.29, 1);
    const c = calcularProyecto(p);
    expect(c.valores.rotB.D5).toBeCloseTo(g.totales.WB, 6);
    expect(c.valores.rotA.D5).toBeCloseTo(g.totales.WA, 6);
  });
});
