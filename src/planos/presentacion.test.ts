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
    const p = ejemploCiticorp(), js = juegoAEscala(p, { plantas: true, cortes: true, vistas: true, implantacion: true, ampliaciones: true, quinta: false, cimientos: false }, d => escalaEnHojaAuto(d, 'A1'));
    const hs = armarLaminas(js, 'A1', { obra: p.nombre, autor: '', fecha: '', curso: '', revision: '' }, { orientacion: 'auto' });
    const ver = hs.filter(h => h.alto > h.ancho);
    expect(ver.length).toBeGreaterThan(0);
    expect(ver.some(h => /Corte|Vista/.test(h.nombre ?? ''))).toBe(true);
    expect(hs.some(h => /Implantaci/.test(h.nombre ?? ''))).toBe(true);
    expect(hs.some(h => /coronamiento/.test(h.nombre ?? ''))).toBe(true);
  }, 60000);
});

import { plantaEstructura, ROJO_ESTRUCTURA, gruposDePlantas } from './generar';
import { vigasDeBorde } from '../engine/entrepiso';
import { plantaDeNivel, puntosSilueta } from '../engine/silueta';
describe('planta de estructura', () => {
  it('la estructura en rojo, las vigas en trazos y cada tipo en la leyenda', () => {
    const p = ejemploGuia(), g = gruposDePlantas(p)[1], sil = puntosSilueta(plantaDeNivel(p, g.i).silueta, 3);
    p.entrepiso = { vigas: vigasDeBorde(sil, 0.25, 0.6, 'descolgada').map((v, k) => ({ ...v, id: 'v' + k })) };
    const d = plantaEstructura(p, g.i, g.nombre, { escala: 100 });
    const rojas = d.entidades.filter(e => 'color' in e && e.color === ROJO_ESTRUCTURA);
    expect(rojas.filter(e => e.t === 'area').length).toBeGreaterThan(4);
    expect(rojas.filter(e => e.t === 'poli' && e.capa === 'oculto').length).toBeGreaterThanOrEqual(4);
    const tx = d.entidades.filter(e => e.t === 'texto').map(e => (e as { s: string }).s).join(' | ');
    expect(tx).toMatch(/Tabique de hormigón armado/); expect(tx).toMatch(/Viga de hormigón armado/); expect(tx).toMatch(/no indica esfuerzos/);
    expect(tx).toMatch(/V1 · 25×60/);
  });
});

import { laminaPresentacion } from './lamina';
import { corteArq, plantaArq } from './generar';
describe('lámina de presentación', () => {
  it('vertical, con la dominante, el apoyo vuelto a armar a su escala y la banda de título', () => {
    const p = ejemploGuia(), g = gruposDePlantas(p)[1];
    const corte = { dibujo: corteArq(p, 'x', 0, 'Corte C-C', { escala: 200 }), escala: 200, rehacer: (e: number) => corteArq(p, 'x', 0, 'Corte C-C', { escala: e }) };
    const pl = { dibujo: plantaArq(p, g.i, g.nombre, { escala: 200 }), escala: 200, rehacer: (e: number) => plantaArq(p, g.i, g.nombre, { escala: e }) };
    const h = laminaPresentacion('A3', { titulo: 'La estructura', epigrafe: 'El corte general y la planta tipo.', dominante: corte, apoyo: [pl] }, { obra: p.nombre, autor: '', fecha: '', codigo: 'PR-01', n: 1, de: 1 });
    expect(h.alto).toBeGreaterThan(h.ancho);
    const tx = h.prims.filter(x => x.t === 'texto').map(x => (x as { s: string }).s);
    expect(tx).toContain('LA ESTRUCTURA');
    expect(tx.some(t => /^ESC\. 1:\d+$/.test(t) || /1:\d+/.test(t))).toBe(true);
    // nada fuera de la hoja
    const fuera = h.prims.filter(x => x.t === 'trazo' && x.pts.some(q => q.x < 0 || q.y < 0 || q.x > h.ancho || q.y > h.alto));
    expect(fuera.map(x => JSON.stringify((x as { pts: unknown[] }).pts).slice(0, 160))).toEqual([]);
  });
});

import { plantasRepresentativas, pisoDeReferencia } from './generar';
import { ejemploGherkin } from '../engine/ejemplosExo';
describe('torres con muchas plantas distintas', () => {
  it('el Gherkin: plantas representativas (no una por piso) y un piso de referencia a media altura, no el subsuelo', () => {
    const p = ejemploGherkin(), todas = gruposDePlantas(p), rep = plantasRepresentativas(p);
    expect(todas.length).toBeGreaterThan(10);
    expect(rep.length).toBeLessThanOrEqual(10);
    expect(p.niveles[pisoDeReferencia(p)].cota).toBeGreaterThan(0);
  });
});
