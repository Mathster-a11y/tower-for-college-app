/** Informe analítico CIRSOC y margen de capacidad: las cuentas del informe coinciden con la app y el factor de viento escala bien. */
import { describe, expect, it } from 'vitest';
import { ejemploGuia, type Proyecto } from './modelo';
import { ejemploHancock } from './ejemplosExo';
import { informeAnalitico } from './informeAnalitico';
import { calcularCirsocCompleto, margenCapacidad, lambdasBarrido } from './capacidad';
import { calcularProyecto } from './calculoProyecto';

const conCirsoc = (p: Proyecto): Proyecto => ({ ...p, calculo: { ...(p.calculo ?? {}), metodo: 'cirsoc' } } as Proyecto);

describe('informe analítico CIRSOC', () => {
  it('guía: todas las cuentas que se comparan coinciden con la app', () => {
    const r = informeAnalitico(ejemploGuia());
    expect(r.comparados).toBeGreaterThan(200);
    expect(r.difieren).toEqual([]);
    expect(r.secciones.map(s => s.id)).toEqual(['datos', 'vientoA', 'vientoB', 'casos', 'servicio', 'combinaciones', 'vuelco', 'suelo', 'deriva', 'reparto', 'cirsoc201']);
  });
  it('torre con exoesqueleto: capítulo del exo y cuentas que coinciden', () => {
    const r = informeAnalitico(ejemploHancock());
    expect(r.secciones.some(s => s.id === 'exo')).toBe(true);
    expect(r.comparados).toBeGreaterThan(80);
    expect(r.difieren).toEqual([]);
  });
});

describe('margen de capacidad', () => {
  it('el factor 1 no cambia el cálculo y el factor 2 duplica el corte y el momento', () => {
    const p = ejemploGuia();
    const base = calcularProyecto(conCirsoc(p)).cirsoc!.viento;
    const f1 = calcularCirsocCompleto(p, 1).cirsoc!.viento, f2 = calcularCirsocCompleto(p, 2).cirsoc!.viento;
    expect(f1.A.QPB).toBeCloseTo(base.A.QPB, 9);
    expect(f1.B.MPB).toBeCloseTo(base.B.MPB, 6);
    expect(f2.A.QPB / f1.A.QPB).toBeCloseTo(2, 9);
    expect(f2.B.MPB / f1.B.MPB).toBeCloseTo(2, 9);
    expect(f2.A.Gusado).toBeCloseTo(f1.A.Gusado, 12);           // la ráfaga no depende del valor del viento
  });
  it('barrido de λ: ordenado, fino cerca de 1', () => {
    const xs = lambdasBarrido(4);
    expect(xs).toEqual([...xs].sort((a, b) => a - b));
    expect(xs).toContain(1);
    expect(xs).toContain(1.2);
    expect(xs[xs.length - 1]).toBe(4);
  });
  it('guía: no cumple la deriva del viento B y soporta ≈ 66 % del viento', async () => {
    const c = await margenCapacidad(ejemploGuia());
    expect(c.fallanYa.some(k => /Deriva de servicio, viento B/.test(k))).toBe(true);
    expect(c.lambdaMax).toBeGreaterThan(0.6);
    expect(c.lambdaMax).toBeLessThan(0.7);
    expect(c.limitante?.nombre).toMatch(/Deriva de servicio/);
  });
});
