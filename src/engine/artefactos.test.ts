import { describe, expect, it } from 'vitest';
import { LADO_MIN_ASCENSOR, cajaHueco, nuevoArtefacto, rectanguloMinimo } from './artefactos';
import { ejemploGuia, huecoEn } from './modelo';
import { calcularProyecto } from './calculoProyecto';

describe('artefactos: ascensores y plenos (pedido del usuario, 12/12)', () => {
  it('el ascensor tiene lado mínimo 1,80 m: si se dibuja más chico, crece hacia donde se arrastró', () => {
    const v = rectanguloMinimo({ x: 2, y: 3 }, { x: 1, y: 3.5 }, LADO_MIN_ASCENSOR);
    const c = cajaHueco({ id: 'x', nombre: 'x', v });
    expect(c).toEqual({ x0: 0.2, x1: 2, y0: 3, y1: 4.8 });
    // más grande que el mínimo: queda como se dibujó
    expect(cajaHueco({ id: 'x', nombre: 'x', v: rectanguloMinimo({ x: 0, y: 0 }, { x: 2.5, y: -2 }, LADO_MIN_ASCENSOR) })).toEqual({ x0: 0, x1: 2.5, y0: -2, y1: 0 });
  });
  it('nombres e ids libres; un pleno de un nivel a otro saca la losa solo ahí', () => {
    const p = ejemploGuia();
    const hs = p.huecosLosa = [] as NonNullable<typeof p.huecosLosa>;
    hs.push(nuevoArtefacto(hs, 'ascensor', rectanguloMinimo({ x: -1, y: -1 }, { x: 1, y: 1 }, LADO_MIN_ASCENSOR)));
    hs.push(nuevoArtefacto(hs, 'ascensor', rectanguloMinimo({ x: 3, y: -1 }, { x: 5, y: 1 }, LADO_MIN_ASCENSOR)));
    const pl = nuevoArtefacto(hs, 'pleno', rectanguloMinimo({ x: 6, y: 0 }, { x: 6.6, y: 0.8 }, 0.1));
    const cotas = p.niveles.map(n => n.cota).sort((a, b) => a - b);
    pl.zDesde = cotas[2]; pl.zHasta = cotas[5];
    hs.push(pl);
    expect(hs.map(h => `${h.id} ${h.nombre} ${h.tipo}`)).toEqual(['H1 Ascensor 1 ascensor', 'H2 Ascensor 2 ascensor', 'H3 Pleno 1 pleno']);
    expect(huecoEn(pl, cotas[1])).toBe(false);
    expect(huecoEn(pl, cotas[3])).toBe(true);
    expect(calcularProyecto(p).error ?? null).toBeNull();
  });
});

describe('artefactos en el Excel del proyecto', () => {
  it('el tipo (ascensor o pleno) va y vuelve con la tabla de huecos', async () => {
    const { proyectoDesdeTablas, tablasProyecto } = await import('../xlsx/proyectoTablas');
    const { escribirLibro, leerLibro } = await import('../xlsx/tablas');
    const p = ejemploGuia();
    const hs = p.huecosLosa = [] as NonNullable<typeof p.huecosLosa>;
    hs.push(nuevoArtefacto(hs, 'ascensor', rectanguloMinimo({ x: 0, y: 0 }, { x: 2, y: 2 }, LADO_MIN_ASCENSOR)));
    hs.push(nuevoArtefacto(hs, 'pleno', rectanguloMinimo({ x: 4, y: 0 }, { x: 5, y: 1 }, 0.1)));
    hs.push(nuevoArtefacto(hs, 'hueco', rectanguloMinimo({ x: 6, y: 0 }, { x: 8, y: 3 }, 0.1)));
    const r = proyectoDesdeTablas(await leerLibro(await escribirLibro(tablasProyecto(p))), ejemploGuia())!;
    expect(r.proyecto.huecosLosa!.map(h => h.tipo ?? 'hueco')).toEqual(['ascensor', 'pleno', 'hueco']);
  });
});
