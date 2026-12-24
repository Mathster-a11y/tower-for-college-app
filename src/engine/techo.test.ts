import { describe, expect, it } from 'vitest';
import { areaCubierta, areaProyectada, geometriaTecho, type Techo } from './techo';
import type { Punto } from './silueta';

const rect = (B: number, L: number): Punto[] => [{ x: -B / 2, y: -L / 2 }, { x: B / 2, y: -L / 2 }, { x: B / 2, y: L / 2 }, { x: -B / 2, y: L / 2 }];
const t = (tipo: Techo['tipo'], o: Partial<Techo> = {}): Techo => ({ tipo, altura: 4, giro: 0, ...o });
const zMax = (g: ReturnType<typeof geometriaTecho>) => Math.max(...g.caras.flat().map(v => v.z));

describe('techo de remate', () => {
  it('plano o sin altura: nada', () => {
    expect(geometriaTecho(rect(20, 10), t('plano')).caras).toHaveLength(0);
    expect(geometriaTecho(rect(20, 10), t('dos-aguas', { altura: 0 })).caras).toHaveLength(0);
  });

  it('a dos aguas sobre 20 × 10 con la cumbrera en x: cubre la planta, sube a 4 m en y = 0 y cierra los dos hastiales', () => {
    const g = geometriaTecho(rect(20, 10), t('dos-aguas'));
    expect(areaProyectada(g)).toBeCloseTo(200, 6);
    expect(zMax(g)).toBeCloseTo(4, 9);
    // cada agua: 20 × √(5² + 4²)
    expect(areaCubierta(g)).toBeCloseTo(2 * 20 * Math.hypot(5, 4), 6);
    // las caras son planas: cada vértice cumple z = 4 − 0,8·|y|
    g.caras.flat().forEach(v => expect(v.z).toBeCloseTo(4 - 0.8 * Math.abs(v.y), 9));
    // hastiales: los lados x = ±10 (dos triángulos de 10 × 4 / 2 = 20 m², en tramos)
    const aCierre = g.cierres.reduce((s, c) => s + Math.abs(c[1].y - c[0].y + c[1].x - c[0].x) * (c[2].z + c[3].z) / 2, 0);
    expect(aCierre).toBeCloseTo(40, 6);
  });

  it('girada 90°: la cumbrera pasa a y (sube en x = 0)', () => {
    const g = geometriaTecho(rect(20, 10), t('dos-aguas', { giro: 90 }));
    g.caras.flat().forEach(v => expect(v.z).toBeCloseTo(4 - 0.4 * Math.abs(v.x), 9));
  });

  it('invertido (mariposa): baja al medio y sube a los bordes', () => {
    const g = geometriaTecho(rect(20, 10), t('mariposa'));
    g.caras.flat().forEach(v => expect(v.z).toBeCloseTo(0.8 * Math.abs(v.y), 9));
    expect(areaProyectada(g)).toBeCloseTo(200, 6);
  });

  it('a un agua: de 0 a 4 m de un lado al otro', () => {
    const g = geometriaTecho(rect(20, 10), t('una-agua'));
    g.caras.flat().forEach(v => expect(v.z).toBeCloseTo(0.4 * (v.y + 5), 9));
  });

  it('a cuatro aguas sobre 20 × 10: misma pendiente, cumbrera de 10 m y limatesas a 45° en planta', () => {
    const g = geometriaTecho(rect(20, 10), t('cuatro-aguas'));
    expect(areaProyectada(g)).toBeCloseTo(200, 6);
    expect(zMax(g)).toBeCloseTo(4, 9);
    g.caras.flat().forEach(v => expect(v.z).toBeCloseTo(Math.min(0.8 * (5 - Math.abs(v.y)), 0.8 * (10 - Math.abs(v.x))), 9));
    // sin hastiales: el borde apoya entero en la azotea
    expect(g.cierres).toHaveLength(0);
  });

  it('piramidal y cúpula sobre un cuadrado: la clave en el centro, sin cierres', () => {
    const p = geometriaTecho(rect(10, 10), t('piramidal'));
    expect(areaProyectada(p)).toBeCloseTo(100, 6);
    expect(areaCubierta(p)).toBeCloseTo(4 * 10 * Math.hypot(5, 4) / 2, 6);
    const c = geometriaTecho(rect(10, 10), t('cupula'));
    expect(zMax(c)).toBeCloseTo(4, 9);
    expect(c.cierres).toHaveLength(0);
  });

  it('bóveda: medio cilindro elíptico, con los testeros cerrados', () => {
    const g = geometriaTecho(rect(20, 10), t('boveda'));
    expect(areaProyectada(g)).toBeCloseTo(200, 6);
    g.caras.flat().forEach(v => expect(v.z).toBeCloseTo(4 * Math.sqrt(Math.max(0, 1 - (v.y / 5) ** 2)), 6));
    expect(g.cierres.length).toBeGreaterThan(0);
  });

  it('diente de sierra: tres dientes de 0 a 4 m y dos caras verticales entre ellos', () => {
    const g = geometriaTecho(rect(20, 12), t('sierra', { dientes: 3 }));
    expect(areaProyectada(g)).toBeCloseTo(240, 6);
    const verticales = g.cierres.filter(c => Math.abs(Math.abs(c[0].y) - 2) < 1e-6 && Math.abs(c[0].y - c[1].y) < 1e-9);
    expect(verticales.reduce((s, c) => s + Math.abs(c[1].x - c[0].x), 0)).toBeCloseTo(2 * 20, 6);
  });

  it('una planta en L a dos aguas también se cubre entera', () => {
    const L: Punto[] = [{ x: 0, y: 0 }, { x: 20, y: 0 }, { x: 20, y: 8 }, { x: 8, y: 8 }, { x: 8, y: 20 }, { x: 0, y: 20 }];
    const g = geometriaTecho(L, t('dos-aguas'));
    expect(areaProyectada(g)).toBeCloseTo(20 * 8 + 8 * 12, 6);
  });
});
