import { describe, expect, it } from 'vitest';
import { ejemploGuia, ejemploCiticorp } from '../engine/modelo';
import { corteFachada } from './detalle';
import { juegoAEscala } from './generar';
import { escalaEnHoja } from './lamina';
import { cajaDibujo } from './dibujo';

describe('corte de fachada con detalle constructivo', () => {
  it('lleva la losa con su espesor, la carpintería, el parapeto y las referencias numeradas', () => {
    const d = corteFachada(ejemploGuia(), { escala: 25 });
    const textos = d.entidades.filter(e => e.t === 'texto').map(e => (e as { s: string }).s).join(' | ');
    expect(d.clase).toBe('detalle');
    expect(textos).toMatch(/REFERENCIAS/);
    expect(textos).toMatch(/Losa de hormigón armado maciza 20 cm/);
    expect(textos).toMatch(/Doble vidriado hermético/);
    expect(textos).toMatch(/Parapeto de hormigón armado/);
    expect(textos).toMatch(/Platea de fundación/);
    // cada número de la tabla tiene su burbuja
    const burbujas = d.entidades.filter(e => e.t === 'texto' && /^\d+$/.test((e as { s: string }).s) && (e as { ancla?: string }).ancla === 'medio').length;
    const tabla = d.entidades.filter(e => e.t === 'texto' && /^\d+$/.test((e as { s: string }).s) && (e as { ancla?: string }).ancla === 'fin').length;
    expect(burbujas).toBe(tabla);
    expect(tabla).toBeGreaterThan(15);
  });
  it('va a escala de detalle en A1, también una torre de 280 m con niveles de varios pisos', () => {
    for (const p of [ejemploGuia(), ejemploCiticorp()]) {
      const [x] = juegoAEscala(p, { plantas: false, cortes: false, vistas: false, quinta: false, cimientos: false, fachada: true, escala: 100 }, d => escalaEnHoja(d, 'A1'));
      expect(x.escala).toBeLessThanOrEqual(25);            // la escala fija de los planos no manda sobre el detalle
      const c = cajaDibujo(x.dibujo);
      expect(c.y1 - c.y0).toBeLessThan(13);                 // un piso de verdad, interrumpido, no el nivel de 8 m
    }
  });
});
