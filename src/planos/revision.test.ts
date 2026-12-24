import { describe, expect, it } from 'vitest';
import { ejemploGuia, ejemploCiticorp } from '../engine/modelo';
import { torresPrueba } from '../engine/torresPrueba';
import { ejesDe, juegoAEscala, plantaArq, corteArq, unir, gruposDePlantas, letrasCorte } from './generar';
import { escalaEnHoja, repartir, armarLaminas, FORMATOS, type Formato } from './lamina';
import { pdfDeHojas } from './pdf';
import { plantaExo, alzadoExo, nudoYTabla, type BarraExo } from './exoPlano';
import { cajaDibujo } from './dibujo';

describe('planos: revisión de presentación', () => {
  it('ejes automáticos cuando no hay guías: numerados en x, con letras en y, a lo sumo 12 por dirección', () => {
    const p = torresPrueba()[4]; p.guias = [];
    const es = ejesDe(p), ex = es.filter(e => e.dir === 'x'), ey = es.filter(e => e.dir === 'y');
    expect(ex.length).toBeGreaterThanOrEqual(2); expect(ey.length).toBeGreaterThanOrEqual(2);
    expect(ex.length).toBeLessThanOrEqual(12);
    expect(ex.map(e => e.nombre)).toEqual(ex.map((_, k) => String(k + 1)));
    expect(ey[0].nombre).toBe('A');
    for (let k = 1; k < ex.length; k++) expect(ex[k].v).toBeGreaterThan(ex[k - 1].v);
  });
  it('los cortes llevan letras que no usan los ejes (no hay dos «A» en el mismo plano)', () => {
    for (const p of [ejemploGuia(), torresPrueba()[4], ejemploCiticorp()]) {
      const ejes = new Set(ejesDe(p).map(e => e.nombre)), ls = letrasCorte(p, 3);
      ls.forEach(l => expect(ejes.has(l)).toBe(false));
      expect(new Set(ls).size).toBe(3);
    }
  });
  it('los muros que se tocan salen como una sola pieza rayada', () => {
    const u = unir([{ pts: [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 0.2 }, { x: 0, y: 0.2 }] }, { pts: [{ x: 1.9, y: 0 }, { x: 2.1, y: 0 }, { x: 2.1, y: 3 }, { x: 1.9, y: 3 }] }]);
    expect(u).toHaveLength(1);
    const p = torresPrueba()[4], pl = plantaArq(p, gruposDePlantas(p)[1].i);
    expect(pl.entidades.some(e => e.t === 'area' && e.relleno === 'estructura' && e.capa === 'corte')).toBe(true);
    // el borde de la losa va por encima de los muros (marca dónde se encuentran)
    const k = pl.entidades.findIndex(e => e.t === 'area' && e.relleno === 'estructura'), kl = pl.entidades.findIndex(e => e.t === 'poli' && e.capa === 'contorno');
    expect(kl).toBeGreaterThan(k);
  });
  it('el corte une losas, muros y platea y marca el encuentro con la losa en línea fina', () => {
    const co = corteArq(ejemploGuia(), 'x', 0, 'A-A');
    const piezas = co.entidades.filter(e => e.t === 'area' && e.relleno === 'estructura');
    expect(piezas.length).toBeGreaterThanOrEqual(1);
    expect(co.entidades.some(e => e.t === 'poli' && e.capa === 'vista')).toBe(true);
    expect(co.entidades.some(e => e.t === 'area' && e.relleno === 'tierra')).toBe(true);
  });
  for (const f of ['A3', 'A1'] as Formato[]) it(`en ${f} los dibujos de cada lámina no se pisan, ni pisan el rótulo, ni se salen de la hoja`, () => {
    for (const p of [ejemploGuia(), torresPrueba()[4], ejemploCiticorp()]) {
      const js = juegoAEscala(p, { plantas: true, cortes: true, vistas: true, quinta: true, cimientos: true, fachada: true }, d => escalaEnHoja(d, f));
      const det = js.find(x => x.dibujo.clase === 'detalle' && x.dibujo.titulo === 'Corte de fachada')!;
      expect(det.escala).toBeLessThanOrEqual(50);
      const F = FORMATOS[f];
      repartir(js, f).forEach(hoja => {
        const cajas = hoja.map(c => ({ x0: c.x, x1: c.x + c.w, y0: c.y - 16, y1: c.y + c.h }));
        cajas.forEach((a, i) => {
          expect(a.x0).toBeGreaterThanOrEqual(25 - 1e-6); expect(a.x1).toBeLessThanOrEqual(F.ancho - 10 + 1e-6); expect(a.y1).toBeLessThanOrEqual(F.alto - 10 + 1e-6);
          // el rótulo: 185 × 50 abajo a la derecha
          const pisaRotulo = a.x1 > F.ancho - 10 - 185 + 1e-6 && a.y0 < 10 + 50 - 1e-6;
          expect(pisaRotulo).toBe(false);
          cajas.slice(i + 1).forEach(b => expect(a.x1 <= b.x0 + 1e-6 || b.x1 <= a.x0 + 1e-6 || a.y1 <= b.y0 + 1e-6 || b.y1 <= a.y0 + 1e-6).toBe(true));
        });
      });
    }
  });
  it('las vistas comparten lámina y la línea de terreno', () => {
    const p = ejemploGuia(), js = juegoAEscala(p, { plantas: false, cortes: false, vistas: true, quinta: false, cimientos: false }, d => escalaEnHoja(d, 'A1'));
    const hs = repartir(js, 'A1');
    expect(hs.length).toBe(1);
    const suelo = hs[0].map(c => c.y + (0 - c.c.y0) * 1000 / c.pz.escala);
    suelo.forEach(y => expect(y).toBeCloseTo(suelo[0], 3));
  });
  const barras: BarraExo[] = [];
  for (const [x, y] of [[-12, -12], [12, -12], [12, 12], [-12, 12]]) for (let z = 0; z < 60; z += 12) {
    barras.push({ a: { x, y, z }, b: { x, y, z: z + 12 }, r: 0.3, clase: 'columna', color: '#e24b4a' });
    barras.push({ a: { x, y, z: z + 12 }, b: { x: x === -12 ? 12 : -12, y, z: z + 12 }, r: 0.2, clase: 'viga' });
  }
  it('las láminas del exo: planta con las barras cortadas, alzado con esfuerzos en color y la tabla de barras', () => {
    const p = ejemploCiticorp();
    const pl = plantaExo(p, barras, { escala: 200 });
    expect(pl.entidades.filter(e => e.t === 'area' && e.relleno === 'metal').length).toBe(4);
    const al = alzadoExo(p, barras, 'sur', { escala: 200, esfuerzos: true });
    expect(al.entidades.some(e => e.t === 'area' && e.color === '#e24b4a')).toBe(true);
    const nu = nudoYTabla(p, barras, { escala: 25 }), txt = nu.entidades.filter(e => e.t === 'texto').map(e => (e as { s: string }).s).join(' | ');
    expect(txt).toMatch(/TABLA DE BARRAS/); expect(txt).toMatch(/Columnas/); expect(txt).toMatch(/Total/);
    expect(cajaDibujo(nu).x1).toBeGreaterThan(0);
    // el color llega al PDF (rojo de la tracción)
    const hs = armarLaminas([{ dibujo: al, escala: 200 }], 'A3', { obra: 'x', autor: '', fecha: '' });
    const pdf = new TextDecoder('latin1').decode(pdfDeHojas(hs));
    expect(pdf).toMatch(/0\.89 0\.29 0\.29 rg/);
  });
  it('la carátula lleva el índice con el código de cada lámina', () => {
    const p = ejemploGuia(), js = juegoAEscala(p, { plantas: true, cortes: true, vistas: false, quinta: false, cimientos: false }, d => escalaEnHoja(d, 'A3'));
    const hs = armarLaminas(js, 'A3', { obra: p.nombre, autor: 'a', fecha: 'f' }, { caratula: true });
    const txt = hs[0].prims.filter(q => q.t === 'texto').map(q => (q as { s: string }).s).join(' ');
    expect(txt).toMatch(/ÍNDICE DE LÁMINAS/); expect(txt).toMatch(/PL-01/); expect(txt).toMatch(/CO-01/);
  });
});
