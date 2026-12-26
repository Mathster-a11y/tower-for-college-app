import { describe, expect, it } from 'vitest';
import { condensarHelice, type ColumnaHelice } from '../src/engine/fem/columnasHelice';
import { resolverPeso, resolverTorre, rigidezMensula } from '../src/engine/fem/pseudo3d';

import { CASOS_HELICE, modeloHelice } from '../src/engine/fem/helicePrueba';
import { contornoA, corteInclinado } from '../src/engine/helice';
import { muroEn } from '../src/engine/modelo';
import { leerProyecto } from '../src/engine/lector';
import { proyectoDesdeTablas, tablasProyecto } from '../src/xlsx/proyectoTablas';
import { HOJA_PESO, reporteFem } from '../src/xlsx/libros/reporteFem';
import { datosGuia } from '../src/engine/metodos/guiaPasos';
import { calcularFem } from '../src/engine/metodos/fem';
import { torreQueGira } from '../src/engine/torresPrueba';
import { resumenGiro, saltosDe } from '../src/engine/giraLosa';
import { calcularProyecto } from '../src/engine/calculoProyecto';
import { configDe } from '../src/engine/metodos/tipos';
import resultados from './fixtures/motor_fem/helice.resultados.json';

const E = 3.4e6, G = E / 2.4, sec = { A: 0.64, I1: 0.8 ** 4 / 12, I2: 0.8 ** 4 / 12, ang: 0, It: 0.0577 };
const vertical = (n = 5, h = 3.5): ColumnaHelice => ({ nombre: 'C', nudos: Array.from({ length: n + 1 }, (_, i) => ({ k: i - 1, z: i * h, x: 6, y: -4 })), tramos: Array.from({ length: n }, () => ({ ...sec, I1: 0.09, I2: 0.02 })), PD: Array(n).fill(50), PL: Array(n).fill(10) });
describe('columnas en hélice en el motor FEM', () => {
  it('a plomo es la misma ménsula del motor en cada dirección, y el peso no empuja', () => {
    for (const timo of [false, true]) {
      const c = vertical(), q = condensarHelice(c, E, G, timo), zs = c.nudos.slice(1).map(x => x.z), GA = timo ? G * (5 / 6) * 0.64 : null;
      const kx = rigidezMensula(zs, E * 0.09, GA), ky = rigidezMensula(zs, E * 0.02, GA);
      for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) {
        expect(Math.abs(q.K[3 + 3 * i][3 + 3 * j] / kx[i][j] - 1)).toBeLessThan(1e-6); expect(Math.abs(q.K[4 + 3 * i][4 + 3 * j] / ky[i][j] - 1)).toBeLessThan(1e-6);
      }
      expect(Math.max(...q.FD.map(Math.abs))).toBeLessThan(1e-9);
    }
  });
  it('la matriz es simétrica y mover toda la columna como un cuerpo rígido no la esfuerza', () => {
    const c = modeloHelice().helices![0], q = condensarHelice({ ...c, nudos: c.nudos.map((x, i) => ({ ...x, k: i })) }, E, G, true), m = q.K.length;
    const mx = Math.max(...q.K.flat().map(Math.abs)); q.K.forEach((f, i) => f.forEach((v, j) => expect(Math.abs(v - q.K[j][i])).toBeLessThan(1e-8 * mx)));
    for (const d of [0, 1, 2]) q.K.forEach(f => expect(Math.abs(f.reduce((s, v, j) => s + (j % 3 === d ? v : 0), 0))).toBeLessThan(1e-6 * mx * (d === 2 ? 15 : 1)));
    expect(m).toBe(33);
  });
  it('el peso tuerce el núcleo con Σ N · (r × d) / h, y las columnas y el núcleo se equilibran', () => {
    const n = 10, mo = modeloHelice(n), r = resolverPeso(mo, 'D'), dt = (1.2 * Math.PI) / 180;
    const T = (q: typeof r, k: number) => (mo.torsores![0].GJt * (q.rz[k] - (k ? q.rz[k - 1] : 0))) / 3.5;
    for (let k = 0; k < n; k++) {
      const esperado = (8 * 45 * (n - k) * 14 * 14 * Math.sin(dt)) / 3.5, enCol = r.helices!.reduce((s, c) => s + c.tramos[k].T, 0);
      expect(Math.abs(T(r, k) - enCol)).toBeLessThan(1e-6 * esperado);       // equilibrio del piso
      // el pie empotrado de las columnas se queda con una parte en PB; más arriba, el núcleo toma casi todo
      expect(Math.abs(T(r, k) / esperado - 1)).toBeLessThan(k === 0 ? 0.16 : k < n - 1 ? 0.05 : 0.6);
    }
    expect(Math.max(...r.ux.map(Math.abs), ...r.uy.map(Math.abs))).toBeLessThan(1e-9);    // simétrica: gira, no se corre
    expect(T(resolverPeso(modeloHelice(n, -1.2), 'D'), 0)).toBeCloseTo(-T(r, 0), 4);
  });
  it('con viento, las columnas suman poca rigidez (cada una es una ménsula fina)', () => {
    const mo = modeloHelice(), sin = { ...mo, helices: undefined }, c = { Fx: mo.z.map(() => 0), Fy: mo.z.map(() => 10), Mz: mo.z.map(() => 0) };
    const a = resolverTorre(mo, c), b = resolverTorre(sin, c); expect(a.uy[9]).toBeLessThan(b.uy[9]); expect(a.uy[9] / b.uy[9]).toBeGreaterThan(0.95);
  });
  it('da lo mismo que OpenSees y Pynite, con el peso y con viento', () => {
    for (const [caso, mo] of Object.entries(CASOS_HELICE)) {
      const w = { Fx: mo.z.map(() => 0), Fy: mo.z.map(() => 10), Mz: mo.z.map(() => 0) }, ref = (resultados as Record<string, Record<string, Record<string, { uy: number[]; rz: number[]; pie?: Record<string, number | string> }>>>)[caso];
      for (const [q, r] of [['peso', resolverPeso(mo, 'D')], ['viento', resolverTorre(mo, w)]] as const) for (const motor of ['opensees', 'pynite']) {
        const o = ref[q][motor], tol = motor === 'opensees' ? 1e-7 : 1e-4, mu = Math.max(...o.uy.map(Math.abs), 1e-5), mr = Math.max(...o.rz.map(Math.abs), 1e-6);
        r.uy.forEach((v, k) => expect(Math.abs(v - o.uy[k]), `${caso} ${q} ${motor} uy ${k}`).toBeLessThan(tol * mu));
        r.rz.forEach((v, k) => expect(Math.abs(v - o.rz[k]), `${caso} ${q} ${motor} rz ${k}`).toBeLessThan(tol * mr));
        if (o.pie) { const e = r.helices![0].tramos[0]; expect(Math.abs(e.Hx - Number(o.pie.Fx))).toBeLessThan(1e-4); expect(Math.abs(e.Hy - Number(o.pie.Fy))).toBeLessThan(1e-4); }
      }
    }
  });
});

describe('la torre retorcida con columnas en hélice', () => {
  const p = torreQueGira(true), f = calcularFem(p), q = f.peso!;
  it('entran las ocho columnas, se inclinan lo que dice la carta y el torsor es el de la estimación', () => {
    const e = resumenGiro(p)!;
    expect(q.columnas.map(c => c.nombre)).toEqual(p.muros.slice(1).map(m => m.id));
    q.columnas.forEach(c => expect(c.inc).toBeCloseTo(e.muros.find(m => m.id === c.nombre)!.inc, 6));
    // la estimación usa 0,9 t/m² de losa cargada; el FEM, D + L del 101-25: se comparan por tonelada de columna
    const [Cf, Ce] = [q.D.helices!.reduce((s, c, i) => s + c.tramos[1].N + q.L.helices![i].tramos[1].N, 0), p.muros.slice(1).reduce((s, m) => s + saltosDe(p, m)[1].N, 0)], T1 = Math.abs(q.T[1].D + q.T[1].L), r = (T1 / Cf) / (p.muros.slice(1).reduce((s, m) => s + saltosDe(p, m)[1].T, 0) / Ce);
    expect(Math.abs(Math.abs(r) - 1)).toBeLessThan(0.05);
    expect(Math.max(...q.D.ux.map(Math.abs), ...q.D.uy.map(Math.abs))).toBeLessThan(1e-6);
  });
  it('la verificación con el 201 exige más corte en el núcleo que con las columnas a plomo', () => {
    const v = (h: boolean) => { const t = torreQueGira(h), c = calcularProyecto({ ...t, calculo: { ...configDe(t), metodo: 'fem' } }); return c.cirsoc!.verif.map((x: { muros: { corte: { Vu: number } }[] }) => x.muros[0].corte.Vu); };
    const con = v(true), sin = v(false); expect(con.length).toBeGreaterThan(0);
    con.forEach((m, i) => { expect(m).toBeGreaterThan(sin[i] * 1.05); });
  });
  it('sin columnas en hélice el cálculo no cambia: no hay parte de peso', () => { expect(calcularFem(torreQueGira()).peso).toBeUndefined(); });
  it('pasa por el mismo lugar que la escalonada en cada losa, y en el medio va derecho', () => {
    const c = p.muros[1], e = torreQueGira().muros[1], a = muroEn(c, 7), b = muroEn(c, 10.5), m = muroEn(c, 8.75);
    for (const z of [0, 3.5, 7, 105]) { const q = muroEn(c, z), w = muroEn(e, z); expect(Math.hypot(q.x - w.x, q.y - w.y)).toBeLessThan(1e-6); }
    expect(m.x).toBeCloseTo((a.x + b.x) / 2, 5); expect(m.y).toBeCloseTo((a.y + b.y) / 2, 5); expect(muroEn(c, -2).x).toBeCloseTo(c.x, 9);
  });
  it('un plano vertical la corta en trapecios que siguen de piso a piso', () => {
    const c = p.muros[2], cruces = (pol: { x: number; y: number }[]) => pol.flatMap((q, i) => { const r = pol[(i + 1) % pol.length]; return q.y > 10.4 !== r.y > 10.4 ? [q.x + ((10.4 - q.y) * (r.x - q.x)) / (r.y - q.y)] : []; });
    const [a] = corteInclinado(c, 0, 3.5, cruces), [b] = corteInclinado(c, 3.5, 7, cruces);
    expect(a.a1).toBeCloseTo(b.a0, 6); expect(a.b1).toBeCloseTo(b.b0, 6); expect(a.b0 - a.a0).toBeGreaterThan(0.79); expect(a.a0).not.toBeCloseTo(a.a1, 2);
    expect(contornoA(c, 0)).toHaveLength(4);
  });
  it('vuelve igual del archivo y del Excel', () => {
    const j = leerProyecto(JSON.parse(JSON.stringify(p))), t = proyectoDesdeTablas(tablasProyecto(p).map(x => ({ nombre: x.nombre, filas: x.filas })) as never, torreQueGira())!;
    if (!j.ok) throw new Error('no abrió');
    for (const q of [j.proyecto, t.proyecto]) expect(q.muros.map(m => m.gira ?? null)).toEqual(p.muros.map(m => m.gira ?? null));
  });
  it('el reporte FEM suma la hoja del peso, solo con columnas en hélice', () => {
    const hojas = (h: boolean) => { const t = torreQueGira(h), c = calcularProyecto({ ...t, calculo: { ...configDe(t), metodo: 'fem' } }); return reporteFem({ p: t, fem: c.fem!, verif: c.cirsoc!.verif, controles: c.controles, rects: datosGuia(t, c.asig.piezas).rects, teoria: 'timoshenko', limiteDeriva: 500 }).hojas; };
    const hoja = hojas(true).find(x => x.nombre === HOJA_PESO)!; expect(hoja.celdas.get('D5')!.v).toBe(q.T[0].D);
    expect(hojas(false).some(x => x.nombre === HOJA_PESO)).toBe(false);
  });
});
