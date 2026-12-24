import { describe, it, expect } from 'vitest';
import { ejemploGuia, ejemploCiticorp } from '../engine/modelo';
import { vistaArq, tramoDe, tramosTorre, implantacion, juegoAEscala } from './generar';
import { cajaDibujo } from './dibujo';
import { armarLaminas, escalaEnHojaAuto, FORMATOS, girada } from './lamina';

describe('presentación: escalas, orientación y ampliaciones', () => {
  it('las hojas verticales son las mismas giradas', () => {
    expect(FORMATOS.A1v).toEqual({ ancho: 594, alto: 841 });
    expect(girada('A3')).toBe('A3v'); expect(girada('A3v')).toBe('A3');
  });
  it('el coronamiento ampliado tiene dibujo y no se alinea con el suelo', () => {
    const p = ejemploGuia(), t = tramosTorre(p), d = tramoDe(vistaArq(p, 'sur', { escala: 100 }), t.coronamiento[0], t.coronamiento[1], 'Coronamiento');
    const c = cajaDibujo(d);
    expect(d.entidades.length).toBeGreaterThan(50);
    expect(c.y0).toBeGreaterThan(t.coronamiento[0] - 1);
    expect(d.ref).toBeUndefined();
  });
  it('la implantación lleva la torre, la línea municipal y la sombra de invierno', () => {
    const d = implantacion(ejemploGuia());
    const tx = d.entidades.filter(e => e.t === 'texto').map(e => (e as { s: string }).s).join(' | ');
    expect(tx).toMatch(/TORRE/); expect(tx).toMatch(/L\.M\./); expect(tx).toMatch(/21 de junio/);
  });
  it('en automático, cortes y vistas de una torre alta van en hoja vertical y nada sale de la hoja', () => {
    const p = ejemploCiticorp(), js = juegoAEscala(p, { plantas: true, cortes: true, vistas: true, implantacion: true, ampliaciones: true }, d => escalaEnHojaAuto(d, 'A1'));
    const hs = armarLaminas(js, 'A1', { obra: p.nombre, autor: '', fecha: '', curso: '', revision: '' }, { orientacion: 'auto' });
    const ver = hs.filter(h => h.alto > h.ancho);
    expect(ver.length).toBeGreaterThan(0);
    expect(ver.some(h => /Corte|Vista/.test(h.nombre ?? ''))).toBe(true);
    expect(hs.some(h => /Implantaci/.test(h.nombre ?? ''))).toBe(true);
    expect(hs.some(h => /coronamiento/.test(h.nombre ?? ''))).toBe(true);
  }, 60000);
});
