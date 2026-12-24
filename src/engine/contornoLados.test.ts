import { describe, expect, it } from 'vitest';
import { areaConSigno, balconEnLado, circulo, desfasarLado, rectangulo } from './contorno';

const A = (r: ReturnType<typeof desfasarLado>) => { if ('error' in r) throw new Error(r.error); return Math.abs(areaConSigno(r)); };

describe('offset de un lado', () => {
  it('rectángulo 20 × 10: correr el lado de abajo 2 m afuera agranda 20 × 2 y sigue siendo un rectángulo', () => {
    const r = desfasarLado(rectangulo(0, 0, 20, 10), 0, 2);
    expect(A(r)).toBeCloseTo(240, 6);
    if ('error' in r) return;
    expect(r).toHaveLength(4);
    expect(Math.min(...r.map(q => q.y))).toBeCloseTo(-7, 9);
  });
  it('hacia adentro achica, y demasiado da error', () => {
    expect(A(desfasarLado(rectangulo(0, 0, 20, 10), 0, -3))).toBeCloseTo(140, 6);
    expect('error' in desfasarLado(rectangulo(0, 0, 20, 10), 0, -12)).toBe(true);
  });
  it('el último lado (el que cierra el anillo) también', () => {
    expect(A(desfasarLado(rectangulo(0, 0, 20, 10), 3, 1))).toBeCloseTo(210, 6);
  });
  it('un arco de un círculo de radio 10 corrido 2 m afuera: un cuarto de corona más', () => {
    const r = desfasarLado(circulo(0, 0, 10), 0, 2);
    expect(A(r)).toBeCloseTo(Math.PI * 100 + (Math.PI / 4) * (144 - 100), 1);
  });
});

describe('balcón y retiro en una parte del lado', () => {
  it('balcón de 4 × 1,5 en el medio del lado de abajo de 20 × 10 (y retiro igual)', () => {
    expect(A(balconEnLado(rectangulo(0, 0, 20, 10), 0, { ancho: 4, vuelo: 1.5 }))).toBeCloseTo(206, 6);
    expect(A(balconEnLado(rectangulo(0, 0, 20, 10), 0, { ancho: 4, vuelo: -1.5 }))).toBeCloseTo(194, 6);
  });
  it('con las esquinas de afuera redondeadas: un poco menos que el rectángulo', () => {
    const a = A(balconEnLado(rectangulo(0, 0, 20, 10), 0, { ancho: 4, vuelo: 1.5, redondeo: 1 }));
    expect(a).toBeCloseTo(206 - 2 * (1 - Math.PI / 4), 2);
  });
  it('corrido hacia un extremo con «centro», y si no entra, error', () => {
    expect(A(balconEnLado(rectangulo(0, 0, 20, 10), 0, { ancho: 4, vuelo: 1, centro: 2 }))).toBeCloseTo(204, 6);
    expect('error' in balconEnLado(rectangulo(0, 0, 20, 10), 0, { ancho: 4, vuelo: 1, centro: 1 })).toBe(true);
  });
  it('en un arco: un balcón curvo que sigue la fachada (corona de radio 10 a 12 en el ángulo de 4 m)', () => {
    const r = balconEnLado(circulo(0, 0, 10), 0, { ancho: 4, vuelo: 2 });
    const dth = 4 / 10;
    expect(A(r)).toBeCloseTo(Math.PI * 100 + (dth / 2) * (144 - 100), 1);
  });
});
