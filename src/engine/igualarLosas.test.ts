import { describe, expect, it } from 'vitest';
import { ejemploPlanta34 } from './ejemplo34';
import { igualarLosas, losaDeCarpinteria } from './igualarLosas';
import { aplicarLofts } from './loft';
import { cajaSilueta, carpinteriaDeNivel } from './silueta';

describe('igualar las losas y tomar la forma de la carpintería', () => {
  it('igualar: todos los niveles con la silueta y su B y L, y sin el loft (que si no las volvía a pisar)', () => {
    const p = ejemploPlanta34();
    const sil = [{ x: -20.2, y: -12.5 }, { x: 20.2, y: -12.5 }, { x: 20.2, y: 12.5 }, { x: -20.2, y: 12.5 }];
    expect(igualarLosas(p, sil).lofts).toBe(1);
    aplicarLofts(p);
    p.niveles.forEach(n => { expect(cajaSilueta(n.silueta!).B).toBeCloseTo(40.4, 6); expect(n.B).toBe(40.4); expect(n.L).toBe(25); });
  });
  it('la losa toma la forma de la carpintería de su nivel', () => {
    const p = ejemploPlanta34();
    const i = p.niveles.findIndex(n => n.nombre === '15º');
    expect(losaDeCarpinteria(p, i)).toBe(true);
    expect(p.niveles[i].silueta).toEqual(carpinteriaDeNivel(p, i)!.v);
    // y el loft ya no la pisa
    aplicarLofts(p);
    expect(p.niveles[i].silueta).toEqual(carpinteriaDeNivel(p, i)!.v);
  });
});

describe('igualar no cambia la carpintería', () => {
  it('con la carpintería siguiendo a las losas, queda como estaba (y fija)', async () => {
    const { aplicarCarpinteriaTramos } = await import('./carpinteria');
    const p = ejemploPlanta34();
    delete p.carpinteriaFija;
    const antes = p.niveles.map((_, i) => JSON.stringify(carpinteriaDeNivel(p, i)?.v ?? null));
    const i1 = p.niveles.findIndex(n => n.nombre === '1º');
    igualarLosas(p, p.niveles[i1].silueta!);
    aplicarLofts(p); aplicarCarpinteriaTramos(p);
    expect(p.carpinteriaFija).toBe(true);
    p.niveles.forEach((_, i) => expect(JSON.stringify(carpinteriaDeNivel(p, i)?.v ?? null)).toBe(antes[i]));
  });
});

describe('copiar la losa a un rango de pisos', () => {
  it('cambia solo los niveles del rango (en cualquier orden), con su B y L; el loft no los pisa y la carpintería no cambia', async () => {
    const { copiarLosaARango } = await import('./igualarLosas');
    const p = ejemploPlanta34();
    aplicarLofts(p);
    const i5 = p.niveles.findIndex(n => n.nombre === '5º'), i12 = p.niveles.findIndex(n => n.nombre === '12º');
    const carp = p.niveles.map((_, i) => JSON.stringify(carpinteriaDeNivel(p, i)?.v ?? null));
    const antes = p.niveles.map(n => JSON.stringify(n.silueta));
    const sil = [{ x: -15, y: -9 }, { x: 15, y: -9 }, { x: 15, y: 9 }, { x: -15, y: 9 }];
    const hechos = copiarLosaARango(p, sil, p.niveles[i12].cota, p.niveles[i5].cota);
    expect(hechos.length).toBe(Math.abs(i12 - i5) + 1);
    aplicarLofts(p);
    p.niveles.forEach((n, i) => {
      if (hechos.includes(i)) { expect(n.silueta).toEqual(sil); expect(n.B).toBe(30); expect(n.L).toBe(18); }
      else expect(JSON.stringify(n.silueta)).toBe(antes[i]);
      expect(JSON.stringify(carpinteriaDeNivel(p, i)?.v ?? null)).toBe(carp[i]);
    });
    expect(p.lofts?.length ?? 0).toBeGreaterThan(0);
  });
});
