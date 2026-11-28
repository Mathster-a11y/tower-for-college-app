/** Leeza SOHO (modelo aproximado, todavía fuera del menú de ejemplos): se abre, se calcula y el atrio corta las losas. */
import { describe, expect, it } from 'vitest';
import { ejemploLeeza, losaConAtrio, pielLeeza } from './ejemploLeeza';
import { leerProyecto } from './lector';
import { calcularProyecto } from './calculoProyecto';

const area = (v: { x: number; y: number }[]) => v.reduce((s, a, i) => { const b = v[(i + 1) % v.length]; return s + a.x * b.y - b.x * a.y; }, 0) / 2;

describe('Leeza SOHO', () => {
  it('la losa pierde la franja del atrio y queda en un solo contorno antihorario', () => {
    const v = losaConAtrio(79, 62, 51.5, 136.6, 19);
    const elipse = (Math.PI / 4) * 79 * 62;
    expect(area(v)).toBeGreaterThan(0);
    // la franja de 19 m por unos 62 m de largo, menos la tira de 0,3 m y lo que la elipse redondea
    expect(elipse - area(v)).toBeGreaterThan(19 * 55);
    expect(elipse - area(v)).toBeLessThan(19 * 66);
  });
  it('la piel tiene panza: más ancha en el medio que abajo y arriba', () => {
    expect(pielLeeza(100).largo).toBeGreaterThan(pielLeeza(17.2).largo);
    expect(pielLeeza(100).largo).toBeGreaterThan(pielLeeza(184.8).largo);
    expect(pielLeeza(100).largo / pielLeeza(100).corto).toBeCloseTo(84.78 / 68.45, 2);
  });
  for (const o of ['lamina', 'alineada'] as const) {
    it(`se abre y se calcula sin errores (${o})`, () => {
      const p = ejemploLeeza(o);
      const l = leerProyecto(p);
      expect(l.ok).toBe(true);
      expect(p.niveles.filter(n => n.cota >= 0)).toHaveLength(46);
      expect(p.muros.filter(m => m.tipo === 'perfil')).toHaveLength(2);
      const c = calcularProyecto(p);
      expect(c.error).toBeUndefined();
      expect(c.controles.filter(x => x.estado === 'no verifica').map(x => x.nombre)).toEqual([]);
    });
  }
});
