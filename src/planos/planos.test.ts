import { describe, expect, it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { ejemploGuia } from '../engine/modelo';
import { ejemploCiticorpFachada } from '../engine/ejemploCiticorpFachada';
import { gruposDePlantas, juegoAEscala, juegoDePlanos, plantaArq, corteArq } from './generar';
import { escalaEnHoja, lamina, rayar } from './lamina';
import { pdfDeHojas } from './pdf';
import { dxfDeDibujos } from './dxf';
import { escalaQueEntra } from './dibujo';

const rot = { obra: 'Torre de prueba', autor: 'Estudiante', fecha: '24/12/2026', n: 1, de: 1 };

describe('planos de arquitectura', () => {
  it('rayado: líneas paralelas recortadas al área (un cuadrado de 10 rayado cada 1 a 0°: 9 líneas de 10)', () => {
    const r = rayar([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }], [], 0, 1);
    expect(r.length).toBeGreaterThanOrEqual(9);
    r.forEach(([a, b]) => expect(Math.abs(b.x - a.x)).toBeCloseTo(10, 9));
  });
  it('la torre de la guía: plantas agrupadas (PB, tipo y azotea), cortes, vistas, quinta fachada y cimientos', () => {
    const p = ejemploGuia();
    const g = gruposDePlantas(p);
    expect(g.length).toBeLessThan(p.niveles.length);
    expect(g.some(x => x.nombre.startsWith('Planta tipo'))).toBe(true);
    const ds = juegoDePlanos(p, { plantas: true, cortes: true, vistas: true, quinta: true, cimientos: true });
    expect(ds.length).toBe(g.length + 1 + 2 + 4 + 1);
    // la planta tiene muros cortados rellenos y cotas
    const pl = plantaArq(p, g[1].i);
    expect(pl.entidades.some(e => e.t === 'area' && e.relleno === 'estructura')).toBe(true);
    expect(plantaArq(p, g[1].i, 'x', { relleno: 'macizo' }).entidades.some(e => e.t === 'area' && e.relleno === 'macizo')).toBe(true);
    expect(pl.entidades.filter(e => e.t === 'cota').length).toBeGreaterThanOrEqual(2);
    // el corte: losas cortadas, terreno y un nivel por losa
    const co = corteArq(p, 'x', 0, 'Corte A-A');
    // (no todos los niveles llevan rótulo: PB, extremos, cambios y uno cada 5)
    const nn = co.entidades.filter(e => e.t === 'nivel').length;
    expect(nn).toBeGreaterThanOrEqual(3); expect(nn).toBeLessThanOrEqual(p.niveles.length);
    expect(co.entidades.some(e => e.capa === 'terreno')).toBe(true);
  });
  it('PDF y DXF: bien formados, una página por lámina, a la escala que entra', () => {
    const p = ejemploGuia(), ds = juegoDePlanos(p, { plantas: true, cortes: true, vistas: true, quinta: true, cimientos: true });
    const hojas = ds.map((d, k) => lamina(d, { formato: 'A3' }, { ...rot, n: k + 1, de: ds.length }));
    const pdf = pdfDeHojas(hojas, 'Planos');
    const txt = new TextDecoder('latin1').decode(pdf);
    expect(txt.startsWith('%PDF-1.4')).toBe(true);
    expect((txt.match(/\/Type \/Page /g) ?? []).length).toBe(ds.length);
    expect(txt).toContain('/MediaBox [0 0 1190.55 841.89]');                          // A3 apaisado en puntos
    const dxf = dxfDeDibujos(ds, 100);
    expect(dxf).toContain('A-CORTE'); expect(dxf.trim().endsWith('EOF')).toBe(true);
    expect(escalaQueEntra(ds[0], 380, 200)).toBeGreaterThanOrEqual(100);
    if (process.env.PLANOS_SALIDA) {
      writeFileSync(`${process.env.PLANOS_SALIDA}/guia.pdf`, pdf); writeFileSync(`${process.env.PLANOS_SALIDA}/guia.dxf`, dxf);
      for (const [nom, pp, fmt] of [['guia3', ejemploGuia(), 'A3'], ['citicorp', ejemploCiticorpFachada(), 'A1']] as const) {
        const js = juegoAEscala(pp, { plantas: true, cortes: true, vistas: true, quinta: true, cimientos: true }, d => escalaEnHoja(d, fmt));
        writeFileSync(`${process.env.PLANOS_SALIDA}/${nom}.pdf`, pdfDeHojas(js.map((x, k) => lamina(x.dibujo, { formato: fmt, escala: x.escala }, { ...rot, obra: nom, n: k + 1, de: js.length })), nom));
      }
    }
  });
});
