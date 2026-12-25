import { describe, expect, it } from 'vitest';
import { ejemploCiticorp, ejemploGuia, type Proyecto } from '../engine/modelo';
import { ejemploGherkin } from '../engine/ejemplosExo';
import { ejemploPlanta34 } from '../engine/ejemplo34';
import { anchoTextoMm } from './dibujo';
import { FORMATOS, type Formato } from './lamina';
import { cifrasDe, contraste, laminasEsteticas, mueblesDe, orientacionEstetica, PALETAS, partirTitulo, sombraDe, type NombrePaleta, type PedidoEstetico } from './estetica';

const pedido = (o: Partial<PedidoEstetico> = {}): PedidoEstetico => ({ paleta: 'salvia', formato: 'A3v', lados: ['sur', 'oeste'], corte: { eje: 'x', c: 0, letra: 'A' } as PedidoEstetico['corte'], fecha: '25/12/2026', ...o });
const R = (x: number, y: number, a: number, b: number) => [{ x, y }, { x: x + a, y }, { x: x + a, y: y + b }, { x, y: y + b }];
const conVecinos = (p: Proyecto): Proyecto => { p.contexto = { ...(p.contexto ?? {}), edificios: [{ id: 'a', nombre: 'Banco', v: R(-62, -14, 24, 30), altura: 42 }, { id: 'b', nombre: 'Hotel', v: R(36, -10, 26, 22), altura: 166 }] } as Proyecto['contexto']; return p; };

describe('láminas estéticas', () => {
  const casos: [string, () => Proyecto, Formato][] = [['guía', ejemploGuia, 'A3'], ['guía con vecinos', () => conVecinos(ejemploGuia()), 'A1v'], ['Citicorp', ejemploCiticorp, 'A3v'], ['Gherkin', ejemploGherkin, 'A1'], ['34 pisos', ejemploPlanta34, 'A3v']];
  casos.forEach(([nom, f, formato]) => it(`${nom} (${formato}): nada se sale de la hoja, los textos no se pisan y el título está`, () => {
    const p = f(), hs = laminasEsteticas(p, pedido({ formato })), F = FORMATOS[formato];
    expect(hs.length).toBe(5);     // sin el 3D: portada, lugar, fachadas, corte y plantas
    hs.forEach(h => {
      expect([h.ancho, h.alto]).toEqual([F.ancho, F.alto]);
      const cajas: { s: string; x0: number; x1: number; y0: number; y1: number }[] = [];
      h.prims.forEach(q => {
        const ps = q.t === 'texto' ? [] : q.t === 'imagen' ? [q.p0, q.p1] : q.pts;
        ps.forEach(v => { expect(Number.isFinite(v.x) && Number.isFinite(v.y)).toBe(true); expect(v.x, `${h.nombre} ${q.t}`).toBeGreaterThan(-0.6); expect(v.x).toBeLessThan(F.ancho + 0.6); expect(v.y).toBeGreaterThan(-0.6); expect(v.y).toBeLessThan(F.alto + 0.6); });
        if (q.t !== 'texto') return;
        const w = anchoTextoMm(q.s, q.alto, q.negrita), x0 = q.ancla === 'medio' ? q.p.x - w / 2 : q.ancla === 'fin' ? q.p.x - w : q.p.x, c = { s: q.s, x0, x1: x0 + w, y0: q.p.y, y1: q.p.y + q.alto };
        expect(c.x0, c.s).toBeGreaterThan(0); expect(c.x1, c.s).toBeLessThan(F.ancho); expect(c.y0, c.s).toBeGreaterThan(0); expect(c.y1, c.s).toBeLessThan(F.alto);
        expect(q.alto).toBeGreaterThanOrEqual(1.7);
        cajas.forEach(b => expect(c.x0 < b.x1 && c.x1 > b.x0 && c.y0 < b.y1 && c.y1 > b.y0, `«${c.s}» pisa «${b.s}» en ${h.nombre}`).toBe(false));
        cajas.push(c);
      });
    });
  }));
  it('las paletas se leen, y no usan el rojo ni el azul de tracción y compresión', () => {
    (Object.keys(PALETAS) as NombrePaleta[]).forEach(k => {
      const q = PALETAS[k]; [[q.tinta, q.papel], [q.tinta2, q.papel], [q.tinta, q.cielo]].forEach(([a, b]) => expect(contraste(a, b), `${k} ${a} ${b}`).toBeGreaterThan(4.5));
      expect(contraste(q.acento, q.papel), `${k} acento`).toBeGreaterThan(3);      // solo en cifras grandes
      Object.entries(q).filter(([, v]) => /^#/.test(v)).forEach(([c, h]) => { const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); expect(r > g + 70 && r > b + 70 && g < r * 0.55, `${k}.${c} rojo`).toBe(false); expect(b > r + 25 && b > g + 25, `${k}.${c} azul`).toBe(false); });
    });
  });
  it('se pueden sacar láminas y cambiar título y texto; sin ninguna, no falla', () => {
    const p = ejemploGuia(), hs = laminasEsteticas(p, pedido({ ajustes: { portada: { quitar: true }, lugar: { quitar: true }, corte: { titulo: 'Por dentro', texto: 'Veinte pisos iguales.' } } }));
    expect(hs.map(h => h.nombre)).toEqual(['Las fachadas', 'Por dentro', 'Las plantas']);
    expect(hs[1].prims.some(q => q.t === 'texto' && q.s === 'Veinte pisos iguales.')).toBe(true);
    expect(hs[1].prims.some(q => q.t === 'texto' && q.s === '2 / 3')).toBe(true);
    const nada = Object.fromEntries(['portada', 'lugar', 'fachadas', 'corte', 'plantas', 'sistemas', 'calle'].map(k => [k, { quitar: true }]));
    expect(laminasEsteticas(p, pedido({ ajustes: nada }))).toEqual([]);
  });
  it('las cifras salen del modelo y la hoja se elige por la proporción', () => {
    const c = cifrasDe(ejemploGuia()); expect(c.altura).toBeCloseTo(64); expect(c.pisos).toBe(20); expect(c.subsuelos).toBe(2); expect(c.piso).toBeCloseTo(3);
    expect(orientacionEstetica(ejemploGuia())).toBe('vertical');
  });
  it('la sombra de un contorno barre los dos y los muebles no pisan columnas', () => {
    const area = (q: { x: number; y: number }[]) => Math.abs(q.reduce((s, a, i) => { const b = q[(i + 1) % q.length]; return s + a.x * b.y - b.x * a.y; }, 0) / 2);
    expect(area(sombraDe(R(0, 0, 10, 4), 3, -3)[0].pts)).toBeCloseTo(40 + 3 * 4 + 3 * 10);
    const L = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 4 }, { x: 4, y: 4 }, { x: 4, y: 10 }, { x: 0, y: 10 }];
    expect(sombraDe(L, 0, -2).reduce((s, r) => s + area(r.pts) - r.huecos.reduce((t, h) => t + area(h), 0), 0)).toBeCloseTo(64 + 20);
    const col = R(9, 9, 2, 2); mueblesDe(R(0, 0, 20, 20), [col], false, PALETAS.salvia).forEach(f => { if (f.t === 'area') f.pts.forEach(v => expect(v.x > 9 && v.x < 11 && v.y > 9 && v.y < 11).toBe(false)); });
    expect(partirTitulo('30 St Mary Axe, «the Gherkin»', 220, 26).lineas).toEqual(['30 St Mary Axe,', '«the Gherkin»']);
  });
});
