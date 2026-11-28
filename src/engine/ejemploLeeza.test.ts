/** Leeza SOHO (modelo aproximado, todavía fuera del menú de ejemplos): se abre, se calcula y el atrio corta las losas. */
import { describe, expect, it } from 'vitest';
import { ATRIO_BORDES } from './datosLeeza';
import { ejemploLeeza, losaDesdeBordes, pielLeeza } from './ejemploLeeza';
import { leerProyecto } from './lector';
import { calcularProyecto } from './calculoProyecto';

const area = (v: { x: number; y: number }[]) => v.reduce((s, a, i) => { const b = v[(i + 1) % v.length]; return s + a.x * b.y - b.x * a.y; }, 0) / 2;

describe('Leeza SOHO', () => {
  it('la losa: dos mitades sin el atrio, pero con el pasillo de 3 m alrededor de cada núcleo', () => {
    const v = losaDesdeBordes(79, 62, 51.5, ATRIO_BORDES[10]);
    const dentro = (p: { x: number; y: number }) => {
      let c = false;
      for (let i = 0, j = v.length - 1; i < v.length; j = i++) {
        const a = v[i], b = v[j];
        if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c;
      }
      return c;
    };
    expect(area(v)).toBeGreaterThan(0);
    expect(area(v)).toBeLessThan((Math.PI / 4) * 79 * 62 - 19 * 30);
    expect(dentro({ x: 0, y: 0 })).toBe(false);                 // el centro del atrio
    expect(dentro({ x: 9.65 + 15, y: 17.09 + 12 })).toBe(true);   // oficinas, del lado de la fachada del núcleo de arriba
    // el pasillo: 1,5 m afuera del núcleo de arriba, del lado del atrio (hacia el centro de la torre)
    const c = { x: 9.65, y: 17.09 }, r = Math.hypot(c.x, c.y), borde = 7.0;   // el núcleo mide ~15,75 m de ancho
    expect(dentro({ x: c.x - (c.x / r) * (borde + 1.5), y: c.y - (c.y / r) * (borde + 1.5) })).toBe(true);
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
