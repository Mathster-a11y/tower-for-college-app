import { describe, expect, it } from 'vitest';
import { alturasDePiso, GRUPOS_REF, valeEn } from './referencias3d';
import { completarPresentacion } from './presentacion3d';

describe('referencias del corte (Vista 3D)', () => {
  it('una cota por piso (cada piso con su altura, aunque se repita)', () => {
    const cotas = [-7.2, -3.6, 0, 7.2, 10.8, 14.4];
    expect(alturasDePiso(cotas)).toEqual([
      { z0: -7.2, z1: -3.6, hp: 3.6 }, { z0: -3.6, z1: 0, hp: 3.6 }, { z0: 0, z1: 7.2, hp: 7.2 }, { z0: 7.2, z1: 10.8, hp: 3.6 }, { z0: 10.8, z1: 14.4, hp: 3.6 },
    ]);
    // cotas repetidas o desordenadas no cambian nada
    expect(alturasDePiso([3, 0, 3, 6])).toEqual([{ z0: 0, z1: 3, hp: 3 }, { z0: 3, z1: 6, hp: 3 }]);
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
