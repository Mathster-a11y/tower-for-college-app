import { describe, expect, it } from 'vitest';
import { ejemploPlanta34 } from './ejemplo34';
import { aPlanilla } from './mapping';
import { cuadroRigidez } from './rigidezRelativa';

describe('cuadro de rigidez relativa', () => {
  const p = ejemploPlanta34();
  const asig = aPlanilla(p);
  for (const dir of ['A', 'B'] as const) {
    it(`viento ${dir}: núcleos arriba, sin J < 1 m⁴, alma + alas = J, Σ relativa = 1`, () => {
      const q = cuadroRigidez(p, asig, dir);
      expect(q.filas.length).toBeGreaterThan(0);
      q.filas.forEach(f => expect(f.J).toBeGreaterThanOrEqual(1));
      const iNoNucleo = q.filas.findIndex(f => !f.nucleo);
      if (iNoNucleo >= 0) q.filas.slice(iNoNucleo).forEach(f => expect(f.nucleo).toBe(false));
      q.filas.filter(f => f.alma !== undefined).forEach(f => { expect(f.alma! + f.alas!).toBeCloseTo(f.J, 9); expect(f.alma!).toBeGreaterThanOrEqual(0); expect(f.alas!).toBeGreaterThanOrEqual(-1e-9); });
      expect(q.filas.reduce((s, f) => s + f.rel, 0)).toBeCloseTo(1, 9);
      expect(q.SJ + q.chicas.J).toBeCloseTo(q.SJtodas, 9);
    });
  }
  it('las piezas fuera del cálculo no entran', () => {
    const q0 = cuadroRigidez(p, asig, 'A');
    const n = q0.filas[0].nombre;
    const p2 = { ...p, clasesPieza: { ...p.clasesPieza, [n]: { enJ: false } } };
    expect(cuadroRigidez(p2, asig, 'A').filas.some(f => f.nombre === n)).toBe(false);
  });
});
