// Planilla 2025 corregida (opciones B y C del reporte de errores): el libro corregido y el motor «corregida» dan lo mismo.
// La comparación completa, celda por celda con LibreOffice, está en tools/verificar_motor_nuevo.ts (MOTOR=corregida).
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { ejemploGuia, ejemploAsimetrico } from '../src/engine/modelo';
import { aPlanilla } from '../src/engine/mapping';
import { calcularPlanilla } from '../src/engine/planilla';
import { usarConfig } from '../src/engine/config';
import { valoresFormulas } from '../src/xlsx/vistaPrevia';
import { corregirPlanilla2025, correcciones2025, HC } from '../src/xlsx/planillaCorregida';

const original = readFileSync('src/assets/planilla_catedra_2025.xlsx');

describe('planilla 2025 corregida', () => {
  it('el registro tiene una entrada por corrección, con la fórmula de antes y la de después', async () => {
    const copia = Buffer.from(original);
    const { cambios } = await corregirPlanilla2025(copia);
    expect(cambios).toHaveLength(correcciones2025().length);
    expect(copia.equals(original)).toBe(true);                       // la original no se toca
    const o5 = cambios.find(c => c.hoja === HC.rotA && c.celda === 'O5')!;
    expect(o5.antes).not.toBe(o5.despues);
    expect(o5.despues).toBe('=G5+N5*$F$5/$D$5');
    for (const c of cambios) expect(c.despues).not.toBe('');
  });

  for (const f of [ejemploGuia, ejemploAsimetrico]) it(`${f().nombre}: el libro corregido da lo mismo que el motor`, async () => {
    const p = f(), a = usarConfig({ motor: 'corregida' }, () => aPlanilla(p)), r = calcularPlanilla(a.datos, { motor: 'corregida' });
    const v = await valoresFormulas(original, a.datos, r, 'corregida', { asig: a, p });
    for (let i = 0; i < 20; i++) {
      expect(v[HC.rotA][`O${5 + i}`] as number).toBeCloseTo(r.rotA.O[i], 6);
      expect(v[HC.rotB][`O${5 + i}`] as number).toBeCloseTo(r.rotB.O[i], 6);
    }
    for (let i = 0; i < 20; i++) {
      const o = v[HC.flex][`O${4 + i}`], q = v[HC.flex][`P${4 + i}`];
      if (typeof o === 'number') expect(o).toBeCloseTo(r.flex.O[i], 4);
      if (typeof q === 'number') expect(q).toBeCloseTo(r.flex.P[i], 4);
    }
    for (let k = 0; k < 40; k++) {
      const x = v[HC.viento][`V${5 + k}`];
      if (typeof x === 'number' && r.viento.SB) expect(x).toBeCloseTo(r.viento.SB[k], 8);
    }
  });
});

describe('planilla anterior (CIRSOC 102-2005) corregida', () => {
  it('cambia solo las celdas de la lista, sin tocar la original, y las columnas nuevas llevan el formato de sus pares', async () => {
    const { correccionesAnterior, corregirPlanillaAnterior } = await import('../src/xlsx/planillaCorregida');
    const virgen = readFileSync('src/assets/planilla_virgen.xlsx'), copia = Buffer.from(virgen);
    const { bytes, cambios } = await corregirPlanillaAnterior(copia);
    expect(copia.equals(virgen)).toBe(true);
    expect(cambios).toHaveLength(correccionesAnterior().length);
    expect(cambios.find(c => c.hoja === HC.mnyq && c.celda === 'G55')!.antes).toContain('[1]viento');
    const JSZip = (await import('jszip')).default;
    const z = await JSZip.loadAsync(bytes), x = await z.file('xl/worksheets/sheet1.xml')!.async('string');
    const s = (ref: string) => new RegExp(`<c r="${ref}"[^>]*?\\ss="(\\d+)"`).exec(x)?.[1];
    expect(s('U5')).toBe(s('Q5')); expect(s('V5')).toBe(s('S5'));
  });
});
