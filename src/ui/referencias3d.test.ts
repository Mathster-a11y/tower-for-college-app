import { describe, expect, it } from 'vitest';
import { tramosDeAltura, GRUPOS_REF, valeEn } from './referencias3d';
import { completarPresentacion } from './presentacion3d';

describe('referencias del corte (Vista 3D)', () => {
  it('una cota por altura de piso: los pisos seguidos de la misma altura van juntos', () => {
    // torre de 34: tres subsuelos de 3,60, PB de 7,20 y 31 pisos de 3,60
    const cotas = [-10.8, -7.2, -3.6, 0, 7.2, ...Array.from({ length: 31 }, (_, k) => 10.8 + 3.6 * k)];
    expect(tramosDeAltura(cotas)).toEqual([
      { z0: -10.8, z1: 0, n: 3, hp: 3.6 },
      { z0: 0, z1: 7.2, n: 1, hp: 7.2 },
      { z0: 7.2, z1: 118.8, n: 31, hp: 3.6 },
    ]);
    // cotas repetidas o desordenadas no cambian nada
    expect(tramosDeAltura([3, 0, 6, 3, 9.5])).toEqual([{ z0: 0, z1: 6, n: 2, hp: 3 }, { z0: 6, z1: 9.5, n: 1, hp: 3.5 }]);
  });
  it('los botones van por grupo y cada uno dice en qué corte vale; una vista vieja recibe las de siempre', () => {
    expect(GRUPOS_REF.map(g => g.grupo)).toEqual(['Nombres', 'Cotas', 'Materiales', 'Detalles']);
    expect(valeEn('alzado', 'planta')).toBe(false);
    expect(valeEn('ambos', 'planta')).toBe(true);
    const v = completarPresentacion({ estilo: 'render' });
    expect(v.refs.muros).toBe(true);
    expect(completarPresentacion({ refs: { muros: false, ejes: true } }).refs).toMatchObject({ muros: false, ejes: true, alturas: true });
  });
});
