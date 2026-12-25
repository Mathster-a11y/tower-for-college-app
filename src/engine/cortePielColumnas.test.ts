import { describe, expect, it } from 'vitest';
import { CARP_MUROS_DEF, bloqueHastaPiel } from './cortePiel';

// la piel: un cuadrado de 20 × 20 m; una columna de 40 × 40 cm adentro
const piel = [{ x: 0, y: 0 }, { x: 20, y: 0 }, { x: 20, y: 20 }, { x: 0, y: 20 }];
const columna = (x: number, y: number) => [{ x: x - 0.2, y: y - 0.2 }, { x: x + 0.2, y: y - 0.2 }, { x: x + 0.2, y: y + 0.2 }, { x: x - 0.2, y: y + 0.2 }];

describe('carpintería y columnas cercanas', () => {
  it('una columna detrás del vidrio, sin tocarlo, no tapa la carpintería', () => {
    expect(bloqueHastaPiel(columna(10, 0.5), piel, CARP_MUROS_DEF)).toBeNull();   // a 30 cm de la piel
    expect(bloqueHastaPiel(columna(10, 0.3), piel, CARP_MUROS_DEF)).toBeNull();   // a 10 cm
  });
  it('una columna sobre la línea de la carpintería la tapa con su ancho', () => {
    const b = bloqueHastaPiel(columna(10, 0.1), piel, CARP_MUROS_DEF);             // la cruza
    expect(b).not.toBeNull();
    const xs = b!.map(q => q.x);
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(0.4, 6);
  });
  it('con una distancia mayor elegida a mano, la de 30 cm vuelve a tapar', () => {
    expect(bloqueHastaPiel(columna(10, 0.5), piel, 0.5)).not.toBeNull();
  });
});
