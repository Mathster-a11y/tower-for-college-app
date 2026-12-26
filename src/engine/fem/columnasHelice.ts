/**
 * Columnas inclinadas (en hélice) para el motor pseudo-3D: la extensión que pide la torre retorcida cuando las columnas
 * giran con la losa (pedido del usuario, 26/12, opción C).
 *
 *  - Cada columna es un pórtico 3D de barras rectas, una por piso, con sus seis movimientos por nudo (barra de Euler o de
 *    Timoshenko: normal, flexión en dos planos y torsión), empotrada donde arranca.
 *  - En cada losa el nudo acompaña al diafragma rígido (ux, uy y θ de la losa); lo que baja (uz) y los dos cabeceos quedan
 *    libres: la losa no los frena, la misma hipótesis de las ménsulas del motor. Esos tres se eliminan (condensación).
 *  - El peso entra en los nudos. Por la inclinación, al bajar empuja a las losas en horizontal (H = N · d / h): eso es lo
 *    que tuerce el núcleo sin que haya viento.
 *
 * Con la columna a plomo da lo mismo que una ménsula de rigidezMensula en cada dirección, y nada por el peso. Se verifica
 * contra OpenSees y Pynite (tools/motor_fem/helice.py, test/helice.test.ts). Unidades: m, t.
 */
import { resolverVarios } from './pseudo3d';

type Mat = number[][];
export interface ColumnaHelice {
  nombre: string;
  /** lugar del centro en la base y en cada losa: k = −1 es la base (PB); después, el índice de la losa en el modelo */
  nudos: { k: number; z: number; x: number; y: number }[];
  /** una por tramo (nudos.length − 1): área, inercias principales (I1, la mayor), hacia dónde va el lado largo respecto de x (rad) y torsión */
  tramos: { A: number; I1: number; I2: number; ang: number; It: number }[];
  /** cargas verticales en cada nudo de arriba de la base (t, hacia abajo): permanente y sobrecarga */
  PD: number[]; PL: number[];
}
/** la columna condensada a los movimientos de sus losas, en el orden (ux, uy, θ) de cada nudo de arriba de la base */
export interface CondensadaHelice {
  K: Mat;
  /** lo que el peso empuja a las losas (con el mismo orden) */
  FD: number[]; FL: number[];
  /** recupera los esfuerzos de cada tramo con los movimientos de las losas y el peso (D, L o nada) */
  recuperar: (u: number[], base: [number, number, number], peso: 'D' | 'L' | null) => EsfuerzosTramo[];
}
/** esfuerzos de un tramo: normal (compresión positiva), lo que lo sostiene desde abajo en horizontal (x, y), el momento
 *  máximo y el torsor de esas fuerzas alrededor del origen de la planta (es el que toma, al revés, la estructura fija) */
export interface EsfuerzosTramo { N: number; Hx: number; Hy: number; M: number; T: number }

const ceros = (n: number, m = n): Mat => Array.from({ length: n }, () => new Array(m).fill(0));

/** matriz de una barra 3D en ejes globales (12 × 12: u, v, w, rx, ry, rz de cada punta) */
function barra3D(E: number, G: number, t: ColumnaHelice['tramos'][number], d: [number, number, number], timo: boolean): Mat {
  const L = Math.hypot(...d), x = d.map(v => v / L);
  // ejes locales: y' en la dirección del ángulo de la sección (perpendicular a la barra), z' = x' × y'
  const h = [Math.cos(t.ang), Math.sin(t.ang), 0], p = h[0] * x[0] + h[1] * x[1];
  let y = h.map((v, i) => v - p * x[i]); const ny = Math.hypot(...y); y = y.map(v => v / ny);
  const z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]], R = [x, y, z];
  const k = ceros(12), sim = (i: number, j: number, v: number) => { k[i][j] += v; if (i !== j) k[j][i] += v; };
  const ax = (E * t.A) / L, to = (G * t.It) / L;
  sim(0, 0, ax); sim(6, 6, ax); sim(0, 6, -ax); sim(3, 3, to); sim(9, 9, to); sim(3, 9, -to);
  // flexión en el plano (x', y') con el momento alrededor de z' y en el (x', z') alrededor de y' (con el signo cambiado)
  const flex = (I: number, w: [number, number], r: [number, number], s: number) => {
    const fi = timo ? (12 * E * I) / (G * (5 / 6) * t.A * L * L) : 0, c = (E * I) / ((1 + fi) * L ** 3);
    sim(w[0], w[0], 12 * c); sim(w[1], w[1], 12 * c); sim(w[0], w[1], -12 * c);
    sim(w[0], r[0], s * 6 * L * c); sim(w[0], r[1], s * 6 * L * c); sim(w[1], r[0], -s * 6 * L * c); sim(w[1], r[1], -s * 6 * L * c);
    sim(r[0], r[0], (4 + fi) * L * L * c); sim(r[1], r[1], (4 + fi) * L * L * c); sim(r[0], r[1], (2 - fi) * L * L * c);
  };
  flex(t.I1, [1, 7], [5, 11], 1);      // se mueve en y' (la dirección larga de la sección): inercia fuerte
  flex(t.I2, [2, 8], [4, 10], -1);
  // a ejes globales: Tᵀ · k · T, con T = R en cada terna
  const kT = ceros(12), out = ceros(12);
  for (let i = 0; i < 12; i++) for (let b = 0; b < 4; b++) for (let j = 0; j < 3; j++) { let s = 0; for (let q = 0; q < 3; q++) s += k[i][3 * b + q] * R[q][j]; kT[i][3 * b + j] = s; }
  for (let a = 0; a < 4; a++) for (let i = 0; i < 3; i++) for (let j = 0; j < 12; j++) { let s = 0; for (let q = 0; q < 3; q++) s += R[q][i] * kT[3 * a + q][j]; out[3 * a + i][j] = s; }
  return out;
}

/** arma la columna y la condensa a los movimientos de las losas */
export function condensarHelice(c: ColumnaHelice, E: number, G: number, timo: boolean): CondensadaHelice {
  const n = c.nudos.length - 1, ke = c.tramos.map((t, i) => { const a = c.nudos[i], b = c.nudos[i + 1]; return barra3D(E, G, t, [b.x - a.x, b.y - a.y, b.z - a.z], timo); });
  // cada nudo i ≥ 0 (la base es −1): losa 3i..3i+2 = (Ux, Uy, θ) y libres 3i..3i+2 = (uz, rx, ry)
  // del nudo a la losa: ux = Ux − y·θ, uy = Uy + x·θ, rz = θ. La base: igual, con la losa donde nace (o quieta, en PB)
  const aLosa = (q: { x: number; y: number }): [number, number, number][] => [[0, 0, 1], [0, 2, -q.y], [1, 1, 1], [1, 2, q.x], [5, 2, 1]], libre: [number, number][] = [[2, 0], [3, 1], [4, 2]];
  const Kdd = ceros(3 * n), Kdf = ceros(3 * n), Kff = ceros(3 * n), Kbd = ceros(3, 3 * n), Kbf = ceros(3, 3 * n), Kbb = ceros(3);
  ke.forEach((k, e) => {
    const L = [0, 1].map(s => aLosa(c.nudos[e + s])), id = [e - 1, e];
    for (const s of [0, 1]) for (const t of [0, 1]) {
      const i = id[s], j = id[t], K = (a: number, b: number) => k[6 * s + a][6 * t + b];
      for (const [a, p, ca] of L[s]) {
        for (const [b, q, cb] of L[t]) { const v = ca * cb * K(a, b); if (i >= 0 && j >= 0) Kdd[3 * i + p][3 * j + q] += v; else if (i < 0 && j >= 0) Kbd[p][3 * j + q] += v; else if (i < 0) Kbb[p][q] += v; }
        if (j >= 0) for (const [b, q] of libre) { if (i >= 0) Kdf[3 * i + p][3 * j + q] += ca * K(a, b); else Kbf[p][3 * j + q] += ca * K(a, b); }
      }
      if (i >= 0 && j >= 0) for (const [a, p] of libre) for (const [b, q] of libre) Kff[3 * i + p][3 * j + q] += K(a, b);
    }
  });
  const m = 3 * n, idx = Array.from({ length: m }, (_, i) => i);
  // X = Kff⁻¹ · [Kfd | PD | PL] de una sola vez (y lo que mueve la base, si nace en una losa)
  const carga = (P: number[]) => idx.map(i => (i % 3 === 0 ? -P[i / 3] : 0));
  const X = resolverVarios(Kff, [...idx.map(d => idx.map(f => Kdf[d][f])), carga(c.PD), carga(c.PL), ...[0, 1, 2].map(b => idx.map(f => Kbf[b][f]))]);
  const prod = (a: number[], b: number[]) => a.reduce((s, v, i) => s + v * b[i], 0);
  // grados de libertad de la columna condensada: primero los tres de la base (cero si es PB) y después los de cada losa
  const filas = [...Kbf, ...Kdf], col = (j: number) => (j < 3 ? X[m + 2 + j] : X[j - 3]), KD = [...Kbb.map((f, i) => [...f, ...Kbd[i]]), ...Kdd.map((f, i) => [Kbd[0][i], Kbd[1][i], Kbd[2][i], ...f])];
  const K = KD.map((f, i) => f.map((v, j) => v - prod(filas[i], col(j))));
  const fuerza = (x: number[]) => filas.map(f => -prod(f, x));
  return {
    K, FD: fuerza(X[m]), FL: fuerza(X[m + 1]),
    recuperar: (u, base, peso) => {
      const uf = new Array(m).fill(0), xP = peso ? X[m + (peso === 'D' ? 0 : 1)] : null;
      idx.forEach(f => { let s = xP ? xP[f] : 0; for (let j = 0; j < m; j++) s -= X[j][f] * u[j]; for (let b = 0; b < 3; b++) s -= X[m + 2 + b][f] * base[b]; uf[f] = s; });
      return ke.map((k, e) => {
        const v = [0, 1].flatMap(s => { const i = e - 1 + s, q = c.nudos[e + s], [Ux, Uy, th] = i >= 0 ? u.slice(3 * i, 3 * i + 3) : base; return [Ux - q.y * th, Uy + q.x * th, ...(i >= 0 ? uf.slice(3 * i, 3 * i + 3) : [0, 0, 0]), th]; });
        const f = k.map(fila => prod(fila, v)), a = c.nudos[e], b = c.nudos[e + 1], d = [b.x - a.x, b.y - a.y, b.z - a.z], L = Math.hypot(...d);
        // la fuerza en la punta de abajo empuja a la barra: la normal es su parte a lo largo del eje (compresión positiva)
        return { N: (f[0] * d[0] + f[1] * d[1] + f[2] * d[2]) / L, Hx: f[0], Hy: f[1], M: Math.max(Math.hypot(f[3], f[4]), Math.hypot(f[9], f[10])), T: a.x * f[1] - a.y * f[0] + f[5] };
      });
    },
  };
}
