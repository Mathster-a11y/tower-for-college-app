import { describe, expect, it } from 'vitest';
import { alternarLado, copiarBarandasARango, ladoMasCercano, largoBarandas, puntosDeLado, tramosBaranda } from './barandas';
import { ejemploPlanta34 } from './ejemplo34';
import type { Nivel } from './modelo';
import { leerProyecto } from './lector';
import type { Vertice } from './silueta';

// cuadrado de 10 m con el lado de arriba (2: de (5, 5) a (−5, 5)) en arco
const cuad = (): Vertice[] => [{ x: -5, y: -5 }, { x: 5, y: -5 }, { x: 5, y: 5, b: 0.3 }, { x: -5, y: 5 }];

describe('barandas en los lados elegidos de la losa', () => {
  it('los puntos de un lado: de un vértice al otro, con el arco en el medio', () => {
    const v = cuad();
    expect(puntosDeLado(v, 0)).toEqual([{ x: -5, y: -5 }, { x: 5, y: -5 }]);
    const arco = puntosDeLado(v, 2);
    expect(arco[0]).toEqual({ x: 5, y: 5 }); expect(arco[arco.length - 1]).toEqual({ x: -5, y: 5 });
    expect(arco.length).toBeGreaterThan(3);
    expect(Math.max(...arco.map(q => q.y))).toBeGreaterThan(6);        // el arco sale hacia afuera
  });
  it('el lado más cercano a un toque, también sobre el arco', () => {
    const v = cuad();
    expect(ladoMasCercano(v, { x: 0, y: -5.2 }).k).toBe(0);
    expect(ladoMasCercano(v, { x: 0, y: 6.3 })).toMatchObject({ k: 2 });
    expect(ladoMasCercano(v, { x: 0, y: 6.3 }).d).toBeLessThan(0.3);
  });
  it('lados seguidos se juntan en un tramo; todo el contorno es un tramo cerrado', () => {
    const v = cuad();
    const t = tramosBaranda(v, { lados: [3, 0, 2] });
    expect(t).toHaveLength(1);
    expect(t[0].puntos[0]).toEqual({ x: 5, y: 5 });                   // empieza en el lado 2 (el 1 no tiene)
    expect(t[0].puntos[t[0].puntos.length - 1]).toEqual({ x: 5, y: -5 });
    expect(tramosBaranda(v, { lados: [0, 2] })).toHaveLength(2);
    expect(tramosBaranda(v, { lados: [0, 1, 2, 3] })[0].cerrado).toBe(true);
    expect(tramosBaranda(v, { lados: [7] })).toEqual([]);              // un lado que ya no existe no se dibuja
  });
  it('alternar un lado lo pone y lo saca; sin lados, el nivel queda sin barandas', () => {
    const n = { nombre: 'x', cota: 3 } as Nivel;
    expect(alternarLado(n, 2)).toBe(true); expect(n.barandas?.lados).toEqual([2]);
    expect(alternarLado(n, 2)).toBe(false); expect(n.barandas).toBeNull();
  });
  it('copiar a un rango: los mismos lados en los niveles con el mismo contorno, y el largo', () => {
    const p = ejemploPlanta34();
    const i = p.niveles.findIndex(n => n.nombre === '10º'), j = p.niveles.findIndex(n => n.nombre === '12º');
    p.niveles[i].barandas = { lados: [0], alto: 1.1, tipo: 'metalica' };
    const c = copiarBarandasARango(p, i, p.niveles[i].cota, p.niveles[j].cota);
    expect(c).toBe(Math.abs(j - i));
    expect(p.niveles[j].barandas?.lados.length).toBe(1);
    expect(p.niveles[j].barandas?.tipo).toBe('metalica');
    expect(largoBarandas(p, j)).toBeGreaterThan(1);
  });
  it('el lector acepta barandas y rechaza las dañadas', () => {
    const p = ejemploPlanta34();
    p.niveles[3].barandas = { lados: [0, 1], alto: 1, tipo: 'vidrio' };
    expect(leerProyecto(JSON.stringify(p)).ok).toBe(true);
    (p.niveles[3] as unknown as { barandas: unknown }).barandas = { lados: ['a'] };
    const r = leerProyecto(JSON.stringify(p));
    expect(r.ok).toBe(false);
  });
});

describe('barandas en todo el contorno (torre de 34, pedido del usuario)', () => {
  it('del 1º al 31º en todo el perímetro, aunque el loft cambie los lados; sin barandas en la azotea, PB ni subsuelos', async () => {
    const { aplicarLofts } = await import('./loft');
    const { plantaDeNivel } = await import('./silueta');
    const p = ejemploPlanta34();
    aplicarLofts(p);
    const top = Math.max(...p.niveles.map(n => n.cota));
    p.niveles.forEach((n, i) => {
      if (n.cota > 0 && n.cota < top) {
        expect(n.barandas?.todo, n.nombre).toBe(true);
        const t = tramosBaranda(plantaDeNivel(p, i).silueta, n.barandas);
        expect(t).toHaveLength(1); expect(t[0].cerrado).toBe(true);
        expect(largoBarandas(p, i)).toBeGreaterThan(100);
      } else expect(n.barandas ?? null, n.nombre).toBeNull();
    });
  });
  it('con todo el contorno, sacar un lado deja los demás', () => {
    const n = { nombre: 'x', cota: 3, barandas: { lados: [], todo: true } } as Nivel;
    expect(alternarLado(n, 2, 4)).toBe(false);
    expect(n.barandas).toEqual({ lados: [0, 1, 3] });
  });
});
