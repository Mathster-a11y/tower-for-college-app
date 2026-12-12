import { describe, expect, it } from 'vitest';
import { piezaTipo, poligonoRegular, problemaMedidas, rehacerPieza } from './piezasTipo';
import { esColumna, formaColumna } from './renumerar';
import { propiedades } from './perfil';
import { ejemploGuia } from './modelo';
import { calcularProyecto } from './calculoProyecto';
import { piezaPropia } from './piezasGrupos';

describe('columnas cuadradas, poligonales y circulares (pedido del usuario, 12/12)', () => {
  it('poligonal: polígono regular de n lados, maciza, con área y J exactos', () => {
    const [m] = piezaTipo('columna polig.', { h: 0.6, b: 0, e: 0.3, n: 6, giro: 0 }, 2, 3, new Set());
    expect(m.tipo).toBe('perfil');
    expect(m.perfil!.v).toHaveLength(6);
    expect(m.x).toBeCloseTo(2, 6); expect(m.y).toBeCloseTo(3, 6);
    // hexágono de radio R = 0,3: área 3√3/2·R², J = 5√3/16·R⁴ respecto de los dos ejes
    const pr = propiedades(m.perfil!), R = 0.3;
    expect(pr.A).toBeCloseTo((3 * Math.sqrt(3) / 2) * R * R, 4);
    expect(pr.JA).toBeCloseTo((5 * Math.sqrt(3) / 16) * R ** 4, 6);
    expect(pr.JB).toBeCloseTo(pr.JA, 6);
    expect(esColumna(m)).toBe(true);
    expect(formaColumna(m)).toEqual({ forma: 'poligonal', n: 6, D: 0.6, giro: 0 });
    // el cuadrado poligonal queda con los lados en x e y
    const q = poligonoRegular({ h: Math.SQRT2, n: 4, giro: 0 });
    q.forEach(v => { expect(Math.abs(v.x)).toBeCloseTo(0.5, 9); expect(Math.abs(v.y)).toBeCloseTo(0.5, 9); });
    expect(problemaMedidas('columna polig.', { h: 0.6, b: 0, e: 0.3, n: 2, giro: 0 })).toMatch(/3 a 24/);
    // se reconoce por la geometría: al insertarla queda como pieza propia (sin la pieza tipo) y sigue siendo columna
    const [g] = piezaTipo('columna polig.', { h: 0.5, b: 0, e: 0.25, n: 8, giro: 90 }, 0, 0, new Set());
    piezaPropia(ejemploGuia(), g);
    expect(g.pieza).toBeUndefined();
    expect(formaColumna(g)).toEqual({ forma: 'poligonal', n: 8, D: 0.5, giro: 0 });
    // un tabique dibujado como perfil no es columna
    const [t] = piezaTipo('L', { h: 3, b: 2, e: 0.2, giro: 0 }, 0, 0, new Set());
    expect(formaColumna(t)).toBeNull();
  });
  it('cuadrada o rectangular (hasta 4 a 1) y circular: columnas con su forma', () => {
    const [c] = piezaTipo('columna rect.', { h: 0.5, b: 0, e: 0.5, giro: 0 }, 0, 0, new Set());
    expect(esColumna(c)).toBe(true);
    expect(formaColumna(c)).toEqual({ forma: 'rectangular', ax: 0.5, ay: 0.5 });
    const [r] = piezaTipo('columna rect.', { h: 0.8, b: 0, e: 0.3, giro: 90 }, 0, 0, new Set());
    expect(formaColumna(r)).toEqual({ forma: 'rectangular', ax: 0.8, ay: 0.3 });
    expect(problemaMedidas('columna rect.', { h: 2, b: 0, e: 0.3, giro: 0 })).toMatch(/tabique/);
    const [o] = piezaTipo('columna', { h: 0.6, b: 0, e: 0.3, giro: 0 }, 0, 0, new Set());
    expect(formaColumna(o)).toEqual({ forma: 'circular', D: 0.6 });
  });
  it('una torre con columnas hexagonales calcula con todos los métodos, y la pieza se rehace con otros lados', () => {
    const p = ejemploGuia();
    const usados = new Set(p.muros.map(m => m.id));
    const cols = [[-8, -6], [8, -6], [-8, 6], [8, 6]].flatMap(([x, y], k) => piezaTipo('columna polig.', { h: 0.6, b: 0, e: 0.3, n: 6, giro: 0 }, x, y, usados).map(m => ({ ...m, grupo: `HX${k}`, piezaA: `HX${k}`, piezaB: `HX${k}` })));
    p.muros.push(...cols);
    for (const metodo of ['planilla', 'guia', 'cirsoc', 'fem'] as const) {
      p.calculo = { ...(p.calculo ?? {}), metodo } as typeof p.calculo;
      const c = calcularProyecto(p);
      expect(c.error ?? null).toBeNull();
    }
    p.muros = rehacerPieza(p.muros, 'HX0', { h: 0.7, b: 0, e: 0.35, n: 8, giro: 0 });
    const m = p.muros.find(x => x.grupo === 'HX0')!;
    expect(m.perfil!.v).toHaveLength(8);
    expect(formaColumna(m)).toMatchObject({ forma: 'poligonal', n: 8, D: 0.7 });
  });
});
