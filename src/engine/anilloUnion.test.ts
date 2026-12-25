import { describe, expect, it } from 'vitest';
import { AnilloUnion, ESPERA_ANILLO, GIRO_ANILLO, llegaEnOrto } from './anilloUnion';

const n = { p: { x: 2, y: 3 }, id: 'M1', rotulo: 'extremo de M1' };
describe('anillo de unión', () => {
  it('no aparece al pasar de largo, se cierra al quedarse y toma el nodo', () => {
    const a = new AnilloUnion();
    expect(a.apuntar(n, 1000)).toBe(true);
    expect(a.avance(1000 + ESPERA_ANILLO)).toBe(0);
    expect(a.avance(1000 + ESPERA_ANILLO + GIRO_ANILLO / 2)).toBeCloseTo(0.5);
    expect(a.tomado(n.p, 0.2, 1000 + ESPERA_ANILLO + GIRO_ANILLO / 2)).toBeNull();
    expect(a.tomado(n.p, 0.2, 1000 + ESPERA_ANILLO + GIRO_ANILLO)).toEqual(n);
  });
  it('seguir en el mismo nodo no lo reinicia; irse o cambiar de nodo, sí', () => {
    const a = new AnilloUnion(); a.apuntar(n, 0);
    expect(a.apuntar({ ...n }, 400)).toBe(false);
    expect(a.avance(ESPERA_ANILLO + GIRO_ANILLO)).toBe(1);
    expect(a.apuntar({ ...n, id: 'M2' }, 900)).toBe(true);
    expect(a.avance(1000)).toBe(0);
    a.apuntar(null, 1000); expect(a.avance(9000)).toBe(0);
  });
  it('tomado aguanta el pulso (2 veces el imán) y se suelta más lejos', () => {
    const a = new AnilloUnion(); a.apuntar(n, 0);
    expect(a.tomado({ x: 2.35, y: 3 }, 0.2, 2000)).toEqual(n);
    expect(a.tomado({ x: 2.45, y: 3 }, 0.2, 2000)).toBeNull();
  });
  it('en ortogonal solo llega a un nodo alineado con el arranque', () => {
    expect(llegaEnOrto({ x: 0, y: 3 }, n.p)).toBe(true);
    expect(llegaEnOrto({ x: 0, y: 1 }, n.p)).toBe(false);
  });
});
