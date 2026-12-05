import { describe, expect, it } from 'vitest';
import { acoplarFila, acoplarMuros, Fdeflexion, type DatosAcople } from './murosAcoplados';

/**
 * Pórtico plano de referencia: los muros como columnas en sus baricentros (con su A y su I), y en cada piso un dintel
 * por abertura, con brazos rígidos desde el baricentro de cada muro hasta su cara. Carga horizontal w·h en cada piso
 * (w·h/2 arriba). Rigidez directa, nudos con (u, v, θ), empotrados en la base. Devuelve el J de la ménsula que da la
 * misma flecha arriba y la fracción del vuelco en la base que no toman los momentos de los muros (el par de axiles).
 */
function porticoFila(anchos: number[], t: number, aberturas: { b: number; d: number }[], h: number, pisos: number) {
  const E = 1, H = h * pisos;
  const xs: number[] = []; let x = anchos[0] / 2; xs.push(x);
  for (let i = 1; i < anchos.length; i++) { x += anchos[i - 1] / 2 + aberturas[i - 1].b + anchos[i] / 2; xs.push(x); }
  type N = { x: number; y: number };
  const nudos: N[] = [];
  const el: { a: number; b: number; EA: number; EI: number; col?: boolean }[] = [];
  const nudo = (x0: number, y0: number) => { nudos.push({ x: x0, y: y0 }); return nudos.length - 1; };
  const bases = xs.map(x0 => nudo(x0, 0));
  let ant = [...bases];
  const grande = 1e6 * Math.max(...anchos.map(w => (t * w ** 3) / 12));
  const izq: number[] = [];
  for (let j = 1; j <= pisos; j++) {
    const z = j * h, cs = xs.map(x0 => nudo(x0, z));
    cs.forEach((c, i) => { el.push({ a: ant[i], b: c, EA: E * t * anchos[i], EI: (E * t * anchos[i] ** 3) / 12, col: j === 1 }); });
    aberturas.forEach((o, i) => {
      const f1 = nudo(xs[i] + anchos[i] / 2, z), f2 = nudo(xs[i + 1] - anchos[i + 1] / 2, z);
      const Ic = (t * o.d ** 3) / 12 / (1 + 2.88 * (o.d / o.b) ** 2);
      el.push({ a: cs[i], b: f1, EA: grande, EI: grande }, { a: f2, b: cs[i + 1], EA: grande, EI: grande }, { a: f1, b: f2, EA: grande, EI: E * Ic });
    });
    izq.push(cs[0]); ant = cs;
  }
  const n = nudos.length * 3, K = Array.from({ length: n }, () => new Float64Array(n)), F = new Float64Array(n);
  const locales = el.map(e => {
    const A = nudos[e.a], B = nudos[e.b], L = Math.hypot(B.x - A.x, B.y - A.y), c = (B.x - A.x) / L, s = (B.y - A.y) / L;
    const k1 = e.EA / L, k2 = (12 * e.EI) / L ** 3, k3 = (6 * e.EI) / L ** 2, k4 = (4 * e.EI) / L, k5 = (2 * e.EI) / L;
    const kl = [[k1, 0, 0, -k1, 0, 0], [0, k2, k3, 0, -k2, k3], [0, k3, k4, 0, -k3, k5], [-k1, 0, 0, k1, 0, 0], [0, -k2, -k3, 0, k2, -k3], [0, k3, k5, 0, -k3, k4]];
    const T = [[c, s, 0, 0, 0, 0], [-s, c, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0], [0, 0, 0, c, s, 0], [0, 0, 0, -s, c, 0], [0, 0, 0, 0, 0, 1]];
    const dof = [e.a * 3, e.a * 3 + 1, e.a * 3 + 2, e.b * 3, e.b * 3 + 1, e.b * 3 + 2];
    for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) {
      let v = 0;
      for (let p = 0; p < 6; p++) for (let q = 0; q < 6; q++) v += T[p][i] * kl[p][q] * T[q][j];
      K[dof[i]][dof[j]] += v;
    }
    return { kl, T, dof };
  });
  izq.forEach((c, j) => { F[c * 3] = j === pisos - 1 ? h / 2 : h; });          // w = 1
  const fijos = new Set(bases.flatMap(b => [b * 3, b * 3 + 1, b * 3 + 2]));
  const libres = [...Array(n).keys()].filter(i => !fijos.has(i));
  const m = libres.length, M = libres.map(i => Float64Array.from([...libres.map(j => K[i][j]), F[i]]));
  for (let i = 0; i < m; i++) {
    let p = i; for (let r = i + 1; r < m; r++) if (Math.abs(M[r][i]) > Math.abs(M[p][i])) p = r;
    [M[i], M[p]] = [M[p], M[i]];
    for (let r = i + 1; r < m; r++) { const f = M[r][i] / M[i][i]; if (f) for (let c = i; c <= m; c++) M[r][c] -= f * M[i][c]; }
  }
  const sol = new Float64Array(m);
  for (let i = m - 1; i >= 0; i--) { let v = M[i][m]; for (let c = i + 1; c < m; c++) v -= M[i][c] * sol[c]; sol[i] = v / M[i][i]; }
  const u = new Float64Array(n);
  libres.forEach((g, i) => { u[g] = sol[i]; });
  const yTop = u[izq[pisos - 1] * 3];
  let suma = 0;
  izq.forEach((_, j) => { const z = (j + 1) * h, P = j === pisos - 1 ? h / 2 : h; suma += (P * z * z * (3 * H - z)) / 6; });
  // momentos de los muros en la base (extremo de abajo del primer tramo de cada columna)
  let Mmuros = 0;
  el.forEach((e, i) => {
    if (!e.col) return;
    const { kl, T, dof } = locales[i], ue = dof.map(d => u[d]), ul = T.map(r => r.reduce((a, v, q) => a + v * ue[q], 0));
    Mmuros += kl[2].reduce((a, v, q) => a + v * ul[q], 0);
  });
  return { J: suma / yTop, fraccionPar: 1 - Math.abs(Mmuros) / ((H * H) / 2) };
}

/** dos muros rectangulares de largo w1 y w2 (en el sentido del viento), espesor t, separados por una abertura b */
const caso = (w1: number, w2: number, t: number, b: number, d: number, h: number, pisos: number) => {
  const D: DatosAcople & { w1: number; w2: number } = { A1: t * w1, I1: (t * w1 ** 3) / 12, A2: t * w2, I2: (t * w2 ** 3) / 12, l: w1 / 2 + b + w2 / 2, b, d, t, h, H: h * pisos, w1, w2 };
  return { D, pisos };
};

describe('muros acoplados por dinteles: método continuo contra un pórtico plano', () => {
  it('F(s): 1 sin dinteles, 0 con dinteles infinitamente rígidos, continua en los cambios de fórmula', () => {
    expect(Fdeflexion(0)).toBe(1);
    expect(Fdeflexion(1e3)).toBeLessThan(1e-4);
    expect(Fdeflexion(0.049999)).toBeCloseTo(Fdeflexion(0.050001), 6);
    expect(Fdeflexion(29.9999)).toBeCloseTo(Fdeflexion(30.0001), 6);
  });
  it('el tabique de 6 m con una puerta de 1 m: el J queda entre los muros sueltos y la sección neta', () => {
    const { D } = caso(2.5, 2.5, 0.25, 1, 0.6, 3, 20);
    const r = acoplarMuros(D);
    expect(r.Jsueltos).toBeCloseTo(0.651, 3);
    expect(r.Jneta).toBeCloseTo(4.479, 3);
    expect(r.Jef).toBeGreaterThan(r.Jsueltos); expect(r.Jef).toBeLessThan(r.Jneta);
    expect(r.kappa).toBeGreaterThan(0); expect(r.kappa).toBeLessThan(1);
  });
  // dos muros: dinteles flojos a muy rígidos, torres de 10 a 40 pisos, muros iguales y distintos
  const casos: [string, ReturnType<typeof caso>][] = [
    ['dintel de 0,3 m, 20 pisos', caso(2.5, 2.5, 0.25, 1, 0.3, 3, 20)],
    ['dintel de 0,6 m, 20 pisos', caso(2.5, 2.5, 0.25, 1, 0.6, 3, 20)],
    ['dintel de 1,0 m, 30 pisos', caso(2.5, 2.5, 0.25, 1, 1.0, 3, 30)],
    ['muros distintos (4 m y 1,5 m), puerta de 1,2 m, 25 pisos', caso(4, 1.5, 0.3, 1.2, 0.7, 3, 25)],
    ['torre baja de 10 pisos', caso(3, 3, 0.25, 1.5, 0.5, 3, 10)],
    ['torre de 40 pisos, dintel alto', caso(3, 3, 0.3, 1.5, 1.2, 3.2, 40)],
  ];
  it.each(casos)('%s: J dentro del 1,5 % del pórtico y par dentro de 0,02', (_n, { D, pisos }) => {
    const r = acoplarMuros(D), p = porticoFila([D.w1, D.w2], D.t, [{ b: D.b, d: D.d }], D.h, pisos);
    expect(Math.abs(r.Jef / p.J - 1), `J continuo ${r.Jef.toFixed(3)} · pórtico ${p.J.toFixed(3)} · κ ${r.kappa.toFixed(2)}`).toBeLessThan(0.015);
    expect(Math.abs(r.fraccionPar - p.fraccionPar), `par continuo ${r.fraccionPar.toFixed(3)} · pórtico ${p.fraccionPar.toFixed(3)}`).toBeLessThan(0.02);
  });
  it('dos muros: la forma de n muros da lo mismo que la de dos', () => {
    const { D } = caso(4, 1.5, 0.3, 1.2, 0.7, 3, 25);
    const a = acoplarMuros(D), b = acoplarFila([{ A: D.A1, I: D.I1, x: 0 }, { A: D.A2, I: D.I2, x: D.l }], [{ b: D.b, d: D.d, t: D.t }], D.h, D.H);
    expect(b.Jef).toBeCloseTo(a.Jef, 9); expect(b.fraccionPar).toBeCloseTo(a.fraccionPar, 9);
  });
  const filas: [string, number[], { b: number; d: number }[], number, number, number][] = [
    ['tres muros iguales, dos puertas', [2.5, 2.5, 2.5], [{ b: 1, d: 0.6 }, { b: 1, d: 0.6 }], 0.25, 3, 20],
    ['tres muros distintos, aberturas distintas', [4, 1.5, 3], [{ b: 1.2, d: 0.8 }, { b: 0.9, d: 0.5 }], 0.3, 3, 25],
    ['cuatro muros, 30 pisos', [3, 2, 2, 3], [{ b: 1, d: 0.7 }, { b: 1.5, d: 0.7 }, { b: 1, d: 0.7 }], 0.3, 3, 30],
  ];
  it.each(filas)('%s: J dentro del 4 % del pórtico y par dentro de 0,025', (_n, anchos, ab, t, h, pisos) => {
    const xs: number[] = []; let x = anchos[0] / 2; xs.push(x);
    for (let i = 1; i < anchos.length; i++) { x += anchos[i - 1] / 2 + ab[i - 1].b + anchos[i] / 2; xs.push(x); }
    const r = acoplarFila(anchos.map((w, i) => ({ A: t * w, I: (t * w ** 3) / 12, x: xs[i] })), ab.map(o => ({ ...o, t })), h, h * pisos);
    const p = porticoFila(anchos, t, ab, h, pisos);
    expect(Math.abs(r.Jef / p.J - 1), `J continuo ${r.Jef.toFixed(3)} · pórtico ${p.J.toFixed(3)}`).toBeLessThan(0.04);
    expect(Math.abs(r.fraccionPar - p.fraccionPar), `par continuo ${r.fraccionPar.toFixed(3)} · pórtico ${p.fraccionPar.toFixed(3)}`).toBeLessThan(0.025);
  });
});
