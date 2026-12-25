import { describe, expect, it } from 'vitest';
import { losaConHuecos } from './losaHuecos';
import { avisosDiseno } from './avisos';
import { ejemploGuia } from './modelo';
import { centroLosa } from './distanciaCentro';
import { copiarVertice } from './silueta';

const caja = (x0: number, y0: number, x1: number, y1: number) => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
const area = (v: { x: number; y: number }[]) => Math.abs(v.reduce((s, p, i) => { const q = v[(i + 1) % v.length]; return s + p.x * q.y - q.x * p.y; }, 0) / 2);

describe('losa con huecos para el 3D', () => {
  it('un hueco adentro queda como agujero, sin tocar nada', () => {
    const l = caja(-10, -8, 10, 8), h = caja(-1, -1, 1, 1);
    expect(losaConHuecos(l, [h])).toEqual([{ v: l, huecos: [h] }]);
  });
  it('un hueco que cruza el borde es una entrada del contorno: ningún punto queda afuera de la losa', () => {
    const r = losaConHuecos(caja(-10, -8, 10, 8), [caja(-2, -9, 2, -6), caja(4, 0, 6, 2)]);
    expect(r.length).toBe(1);
    expect(r[0].huecos.length).toBe(1);
    expect(area(r[0].v)).toBeCloseTo(320 - 8, 6);
    r[0].v.forEach(q => expect(q.y).toBeGreaterThanOrEqual(-8 - 1e-9));
  });
  it('un hueco afuera de la losa no la cambia, y uno que la parte da dos piezas', () => {
    expect(area(losaConHuecos(caja(0, 0, 10, 10), [caja(20, 0, 22, 2)])[0].v)).toBeCloseTo(100, 6);
    expect(losaConHuecos(caja(0, 0, 10, 10), [caja(4, -1, 6, 11)]).length).toBe(2);
  });
  it('avisa del hueco que sale de la losa', () => {
    const p = ejemploGuia();
    p.huecosLosa = [{ id: 'H1', nombre: 'Escalera', v: caja(-2, -9, 2, -6) }];
    const a = avisosDiseno(p).find(x => x.tipo === 'hueco-fuera')!;
    expect(a.texto).toMatch(/«Escalera» sale de la losa .*1,00 m/);
    p.huecosLosa[0].v = caja(-2, -4, 2, -1);
    expect(avisosDiseno(p).some(x => x.tipo === 'hueco-fuera')).toBe(false);
  });
});

describe('los lados Bézier no se pierden al copiar un contorno', () => {
  const bz = { x: 0, y: 0, c1: { x: 3, y: -4 }, c2: { x: 7, y: -4 } };
  it('copiarVertice guarda recto, arco y Bézier, y no comparte los puntos de control', () => {
    expect(copiarVertice({ x: 1, y: 2 })).toEqual({ x: 1, y: 2 });
    expect(copiarVertice({ x: 1, y: 2, b: 0.5 })).toEqual({ x: 1, y: 2, b: 0.5 });
    const k = copiarVertice(bz); expect(k).toEqual(bz); expect(k.c1).not.toBe(bz.c1);
  });
  it('el centro de la losa cuenta la panza de la Bézier', () => {
    const p = ejemploGuia();
    p.niveles.forEach(n => { n.silueta = [bz, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }]; });
    expect(centroLosa(p, 0).y).toBeLessThan(4.5);          // sin la panza daba 5
  });
});
