/** Lo que se escribe a mano: cómo se lee un número, qué campo lo acepta y que un dato imposible no impida abrir la torre. */
import { describe, expect, it } from 'vitest';
import { aNumero } from '../src/ui/grilla';
import { motivoNumero } from '../src/ui/paneles';
import { leerProyecto } from '../src/engine/lector';
import { ejemploGuia } from '../src/engine/modelo';

describe('números escritos a mano', () => {
  it.each([['2,5', 2.5], ['2.5', 2.5], ['1.234,5', 1234.5], ['1,234.5', 1234.5], ['−3', -3], [' 48 ', 48], ['1e3', 1000], ['.5', 0.5], ['10 000', 10000]])('«%s» es %d', (t, x) => expect(aNumero(t)).toBe(x));
  it('vacío es null y lo que no es un número, NaN', () => {
    expect(aNumero('  ')).toBeNull();
    for (const t of ['abc', '4x', '480 cm', '1,2,3.4.5', '-', '3-2', 'Infinity']) expect(aNumero(t), t).toBeNaN();
  });
});
describe('límites de un campo', () => {
  it('dice por qué no vale', () => {
    expect(motivoNumero('48', { min: 1, max: 150 })).toBeNull();
    expect(motivoNumero('0', { min: 1, max: 150, unidad: 'm/s' })).toBe('tiene que estar entre 1 y 150 m/s');
    expect(motivoNumero('-5', { positivo: true })).toMatch(/mayor que 0/);
    expect(motivoNumero('48 m/s', { min: 1, max: 150, unidad: 'm/s' })).toBeNull();
    expect(motivoNumero('300 kg/cm2', { unidad: 'kg/cm²' })).toBeNull();
    expect(motivoNumero('480 cm', { positivo: true, unidad: 'm' })).toBe('va en m, no en cm');
    expect(motivoNumero('abc', {})).toMatch(/no es un número/);
    expect(motivoNumero('', {})).toMatch(/vacío/);
    expect(motivoNumero('', { vacio: true })).toBeNull();
  });
});
describe('un dato imposible guardado no hace perder la torre', () => {
  it.each([-5, 0])('V = %d', V => {
    const p = JSON.parse(JSON.stringify(ejemploGuia())); p.nombre = 'MI TORRE'; p.sitio.V = V;
    const r = leerProyecto(JSON.stringify(p));
    expect(r.ok).toBe(true); if (!r.ok) return;
    expect(r.proyecto.nombre).toBe('MI TORRE'); expect(r.proyecto.sitio.V).toBe(48);
    expect(r.avisos.some(a => /velocidad V/.test(a))).toBe(true);
  });
  it('fundación negativa', () => {
    const p = JSON.parse(JSON.stringify(ejemploGuia())); p.fundacion.b1 = -5;
    const r = leerProyecto(JSON.stringify(p));
    expect(r.ok).toBe(true); if (r.ok) expect(r.proyecto.fundacion.b1).toBe(5);
  });
});
