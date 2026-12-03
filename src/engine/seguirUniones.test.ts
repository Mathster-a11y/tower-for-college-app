import { describe, expect, it } from 'vitest';
import type { Muro } from './modelo';
import { seguirUniones } from './seguirUniones';
import { conExtension } from './extensiones';

const mk = (id: string, dir: 'X' | 'Y', x: number, y: number, largo: number, e = 0.3): Muro => ({ id, dir, x, y, largo, espesor: e, llega: true, areaInf: 0, piezaA: '', pegadoA: '', piezaB: '', pegadoB: '' });
const mover = (ms: Muro[], id: string, dx: number, dy: number) => { const antes = structuredClone(ms); const m = ms.find(x => x.id === id)!; m.x += dx; m.y += dy; return seguirUniones(antes, ms, new Set([id])); };

describe('las uniones se mantienen al mover un muro', () => {
  // núcleo en C: alma en y (x = 0, de y 0 a 6) y dos alas en x que llegan a ella
  const nucleo = () => [mk('ALMA', 'Y', 0, 3, 6), mk('SUP', 'X', 2, 6, 4), mk('INF', 'X', 2, 0, 4)];
  it('correr el alma 1 m a la izquierda: las alas se estiran y su otra punta no se mueve', () => {
    const ms = nucleo();
    expect(mover(ms, 'ALMA', -1, 0).sort()).toEqual(['INF', 'SUP']);
    const sup = ms.find(m => m.id === 'SUP')!;
    expect(sup.largo).toBeCloseTo(5, 9); expect(sup.x - sup.largo / 2).toBeCloseTo(-1, 9); expect(sup.x + sup.largo / 2).toBeCloseTo(4, 9);
    expect(sup.y).toBeCloseTo(6, 9);
  });
  it('correrla hacia adentro las acorta', () => {
    const ms = nucleo(); mover(ms, 'ALMA', 1.5, 0);
    expect(ms.find(m => m.id === 'INF')!.largo).toBeCloseTo(2.5, 9);
  });
  it('correr el alma a lo largo de su eje no cambia nada mientras las alas sigan tocándola', () => {
    const ms = nucleo();
    expect(mover(ms, 'ALMA', 0, 0.5)).toEqual([]);
  });
  it('T: un muro que llega al medio de otro lo sigue', () => {
    const ms = [mk('A', 'X', 0, 0, 8), mk('B', 'Y', 0, 2, 4)];       // B llega a A en (0, 0)
    mover(ms, 'A', 0, -1);
    const b = ms.find(m => m.id === 'B')!;
    expect(b.y - b.largo / 2).toBeCloseTo(-1, 9); expect(b.y + b.largo / 2).toBeCloseTo(4, 9);
  });
  it('si el movido ya no pasa por delante, la unión se suelta (no se estira)', () => {
    const ms = nucleo();
    expect(mover(ms, 'ALMA', -1, 7)).toEqual([]);
  });
  it('una punta con extensión no sigue (su nudo es otro)', () => {
    const ms = nucleo();
    const sup = ms.find(m => m.id === 'SUP')!;
    Object.assign(sup, conExtension(sup, 'ini', 0.5)!);
    expect(mover(ms, 'ALMA', -1, 0)).toEqual(['INF']);
  });
  it('mover dos muros a la vez: los dos movidos no se tocan entre sí', () => {
    const ms = nucleo(); const antes = structuredClone(ms);
    ms.forEach(m => { if (m.id !== 'INF') m.x -= 1; });
    expect(seguirUniones(antes, ms, new Set(['ALMA', 'SUP']))).toEqual(['INF']);
    expect(ms.find(m => m.id === 'SUP')!.largo).toBeCloseTo(4, 9);
  });
});
