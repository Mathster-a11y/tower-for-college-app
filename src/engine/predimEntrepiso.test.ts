import { describe, expect, it } from 'vitest';
import { ejemploGuia, type Muro, type Proyecto } from './modelo';
import { cargaPermanenteEn } from './losasTipo';
import { datos101De, sobrecarga } from './cargas/cirsoc101';
import { divisor831, divisor931, lambdaS, predimensionado, seccionCritica, vc2265, vecinas } from './predimEntrepiso';

const columna = (base: Muro, id: string, x: number, y: number, D: number, areaInf = 36): Muro =>
  ({ ...base, id, x, y, largo: D, espesor: D / 2, tipo: 'tubo-circ', piezaA: '', piezaB: '', pegadoA: '', pegadoB: '', aberturas: undefined, zDesde: null, zHasta: null, areaInf, llega: true });

/** el ejemplo de la guía con una grilla de 3 × 3 columnas circulares de 0,50 m cada 6 m (sin los tabiques) */
function grilla(extra: (p: Proyecto) => void = () => undefined): Proyecto {
  const p = ejemploGuia(), base = p.muros[0];
  p.muros = [-6, 0, 6].flatMap((x, i) => [-6, 0, 6].map((y, j) => columna(base, `C${i * 3 + j + 1}`, x, y, 0.5)));
  extra(p);
  return p;
}

describe('predimensionado: tablas del CIRSOC 201-25', () => {
  it('Tabla 8.3.1.1 y Tabla 9.3.1.1 para fy = 420 MPa', () => {
    expect([divisor831(true, false, false), divisor831(true, true, false), divisor831(false, false, false)]).toEqual([30, 33, 33]);
    expect([divisor831(true, false, true), divisor831(true, true, true), divisor831(false, false, true)]).toEqual([33, 36, 36]);
    expect([divisor931(0, false), divisor931(1, false), divisor931(2, false), divisor931(0, true)]).toEqual([16, 18.5, 21, 8]);
  });
  it('Tabla 22.6.5.2 y λs (22.5.5.1.3): columna interior de 0,50 m, d = 170 mm, H-30', () => {
    expect(lambdaS(170)).toBe(1);                                         // √(2/1,68) > 1 → 1
    expect(lambdaS(400)).toBeCloseTo(Math.sqrt(2 / 2.6), 9);
    const bo = 4 * (500 + 170);
    // (a) 0,33·√30 = 1,807; (b) 0,17·3·√30 = 2,793; (c) 0,083·(2 + 40·170/2680)·√30 = 2,063 → manda (a)
    expect(vc2265(30, 1, 40, 170, bo)).toBeCloseTo(0.33 * Math.sqrt(30), 9);
    // columna muy alargada (β = 4): manda (b) = 0,17·1,5·√30
    expect(vc2265(30, 4, 40, 170, 2 * (2000 + 170) + 2 * (500 + 170))).toBeCloseTo(0.17 * 1.5 * Math.sqrt(30), 9);
    // borde y esquina: la sección pierde lados
    expect(seccionCritica(0.5, 0.5, 0.17, false, false).bo).toBeCloseTo(2.68, 9);
    expect(seccionCritica(0.5, 0.5, 0.17, true, false).bo).toBeCloseTo(2 * 0.585 + 0.67, 9);
    expect(seccionCritica(0.5, 0.5, 0.17, true, true).bo).toBeCloseTo(0.585 * 2, 9);
  });
  it('vecinas: la columna más cercana en cada sentido, dentro de la franja', () => {
    expect(vecinas({ x: 0, y: 0 }, [{ x: 6, y: 0.5 }, { x: 9, y: 0 }, { x: -6, y: 0 }, { x: 0, y: 5 }, { x: 4, y: 4.1 }])).toEqual({ px: 6, nx: 6, py: 5, ny: null });
  });
});

describe('predimensionado de una grilla de columnas', () => {
  it('espesor mínimo de la losa sin vigas: ℓn de la grilla, panel exterior sin viga de borde', () => {
    const r = predimensionado(grilla()), pb = r.niveles.find(n => Math.abs(n.z) < 1e-6)!;
    const c = Math.sqrt(Math.PI * 0.25 * 0.25);                           // lado del cuadrado equivalente
    expect(pb.losa!.hMin).toBeCloseTo((6 - c) / 30, 6);
    expect(pb.losa!.ok).toBe(pb.losa!.h >= (6 - c) / 30);
  });
  it('punzonado de la columna central: φVc con la Tabla 22.6.5.2 y Vu con 1,2 D + 1,6 L', () => {
    const p = grilla(), r = predimensionado(p), pb = r.niveles.find(n => Math.abs(n.z) < 1e-6)!;
    const x = pb.punzonado.find(q => q.columna === 'C5')!;
    expect(x.ubicacion).toBe('interior');
    const h = 0.2, d = h - 0.03, c = Math.sqrt(Math.PI * 0.25 * 0.25), bo = 4 * (c + d);
    expect(x.d).toBeCloseTo(d, 9); expect(x.bo).toBeCloseTo(bo, 9);
    const vc = Math.min(0.33, 0.083 * (2 + (40 * d) / bo)) * Math.sqrt(30);
    expect(x.vc).toBeCloseTo(vc, 9);
    expect(x.phiVc).toBeCloseTo((0.75 * vc * bo * 1000 * d * 1000) / 9806.65, 6);
    const qu = 1.2 * cargaPermanenteEn(p, 0) + 1.6 * sobrecarga(datos101De(p));
    expect(x.Vu).toBeCloseTo(qu * (36 - (c + d) ** 2), 6);
    expect(x.uso).toBeCloseTo(x.Vu / x.phiVc, 9);
  });
  it('ábaco: cumple 8.2.4 y la losa pasa a ℓn/33; agrega la sección del borde del ábaco', () => {
    const conAbacos = grilla(p => { p.entrepiso = { abacos: p.muros.map((m, i) => ({ id: `ab${i}`, columna: m.id, forma: 'rectangular', a: 2.2, b: 2.2, espesor: 0.06 })) }; });
    const pb = predimensionado(conAbacos).niveles.find(n => Math.abs(n.z) < 1e-6)!;
    expect(pb.abacos.every(a => a.ok)).toBe(true);                       // 1,10 ≥ 6/6 y 0,06 ≥ 0,20/4
    const c = Math.sqrt(Math.PI * 0.25 * 0.25);
    expect(pb.losa!.hMin).toBeCloseTo((6 - c) / 33, 6);
    const c5 = pb.punzonado.filter(q => q.columna === 'C5');
    expect(c5.map(q => q.seccion)).toEqual(['columna', 'borde del ábaco']);
    expect(c5[0].d).toBeCloseTo(0.2 - 0.03 + 0.06, 9);
    // un ábaco corto no cuenta para la tabla
    const corto = grilla(p => { p.entrepiso = { abacos: [{ id: 'a', columna: 'C5', forma: 'rectangular', a: 1.2, b: 1.2, espesor: 0.06 }] }; });
    expect(predimensionado(corto).niveles.find(n => Math.abs(n.z) < 1e-6)!.abacos[0].ok).toBe(false);
  });
  it('vigas: 9.3.1.1 con la continuidad de las vigas que siguen en línea', () => {
    const p = grilla(p => { p.entrepiso = { vigas: [
      { id: 'v1', a: { x: -6, y: 0 }, b: { x: 0, y: 0 }, tipo: 'descolgada', ancho: 0.2, alto: 0.3 },
      { id: 'v2', a: { x: 0, y: 0 }, b: { x: 6, y: 0 }, tipo: 'descolgada', ancho: 0.2, alto: 0.3 },
      { id: 'v3', a: { x: -6, y: 6 }, b: { x: 0, y: 6 }, tipo: 'descolgada', ancho: 0.2, alto: 0.4 },
    ] }; });
    const vs = predimensionado(p).vigas;
    const de = (k: string) => vs.find(v => v.regla && v.nombre && v.nombre === k)!;
    // v1 y v2 siguen en línea: cada una con un extremo continuo → ℓ/18,5; la otra, simplemente apoyada → ℓ/16
    const nombres = vs.map(v => v.nombre);
    expect(nombres.length).toBe(3);
    const continuas = vs.filter(v => v.regla.includes('continua en un extremo'));
    expect(continuas).toHaveLength(2);
    continuas.forEach(v => { expect(v.hMin).toBeCloseTo(6 / 18.5, 9); expect(v.ok).toBe(false); });
    const sola = vs.find(v => v.regla.includes('simplemente apoyada'))!;
    expect(sola.hMin).toBeCloseTo(6 / 16, 9); expect(sola.ok).toBe(true);
    expect(de(sola.nombre).h).toBe(0.4);
  });
  it('una viga que pasa sobre una columna intermedia son dos tramos continuos sobre ella', () => {
    const p = grilla(p => { p.entrepiso = { vigas: [{ id: 'v1', a: { x: -6, y: 0 }, b: { x: 6, y: 0 }, tipo: 'descolgada', ancho: 0.2, alto: 0.4 }] }; });
    const v = predimensionado(p).vigas[0];
    expect(v.hMin).toBeCloseTo(6 / 18.5, 9);                              // cada tramo: 6 m con un extremo continuo
    expect(v.regla).toContain('2 tramos');
    expect(v.ok).toBe(true);
  });
});
