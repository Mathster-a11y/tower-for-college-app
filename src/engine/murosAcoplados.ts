/**
 * Muros acoplados por dinteles (pedido del usuario, 04/12: «calados con un dintel uniendo las dos o más mitades»).
 *
 * Método continuo (Stafford Smith y Coull, «Tall Building Structures», cap. 10; Rosman): los dinteles de todos los pisos
 * se reemplazan por una lámina continua que transmite un corte q(x) por unidad de altura. Con x medida desde arriba, el
 * esfuerzo axil de cada muro, T(x) = ∫ q, cumple
 *
 *     T'' − (kα)² T = − α² M(x) / l          T(0) = 0 (arriba) · T'(H) = 0 (en la base no hay corte en la lámina)
 *
 *  - I = I1 + I2, A = A1 + A2, l = distancia entre los baricentros de los dos muros;
 *  - α² = 12 Ic l² / (b³ h I): rigidez de los dinteles (b luz libre, h altura de piso, Ic inercia del dintel con la
 *    corrección por corte: Ic = Ib / (1 + 2,88 (d/b)²), con ν = 0,2);
 *  - k² = 1 + A I / (A1 A2 l²): k² − 1 mide cuánto aporta el par (axil de los muros) frente a la flexión de cada uno.
 *
 * Con carga repartida uniforme w (M = w x²/2), la flecha arriba es
 *     y_H = w H⁴ / (8 E I) · [ 1 − (1 − F) / k² ]       F(s) = 8/s⁴ · (1 + s²/2 − (1 + s·sinh s) / cosh s),  s = kαH
 * con F = 1 sin dinteles (los muros sueltos: J = I) y F → 0 con dinteles infinitamente rígidos (la sección neta:
 * J = I k² / (k² − 1)). El J que va a la rototraslación es el que da la misma flecha: J = I / [1 − (1 − F)/k²].
 * El par en la base (lo que toman los axiles de los dos muros) sale de la misma ecuación con su solución cerrada.
 *
 * Todo cabe en celdas de Excel (COSH, SINH): la planilla usa las mismas fórmulas. Se verificó contra un pórtico plano
 * con los dinteles piso por piso (murosAcoplados.test.ts): con dos muros el J da dentro del 0,5 % y el par dentro de
 * 0,015; con tres o cuatro muros, el J dentro del 3,5 %. Con la carga creciendo con la altura (como el viento) en vez de
 * pareja, el J del pórtico cambia menos del 1 % con dos muros y del 3 % con cuatro: alcanza la fórmula de carga uniforme.
 */

export interface DatosAcople {
  /** área (m²) e inercia propia (m⁴) de cada muro, en el sentido del viento */
  A1: number; I1: number; A2: number; I2: number;
  /** distancia entre los baricentros de los dos muros (m) */
  l: number;
  /** luz libre del dintel (el ancho de la abertura, m), su altura d y su espesor t (m) */
  b: number; d: number; t: number;
  /** altura de piso (m) y altura de la torre sobre la base (m) */
  h: number; H: number;
}

export interface ResultadoAcople {
  /** inercia del dintel, con y sin la corrección por corte (m⁴) */
  Ib: number; Ic: number;
  alfa: number; k: number;
  /** kαH: chico, muros casi sueltos; grande, casi una sola sección */
  s: number;
  /** F(kαH): 1 sin dinteles, 0 con dinteles infinitamente rígidos */
  F: number;
  /** J de los muros sueltos (I1 + I2), de la sección neta (con Steiner) y el efectivo con los dinteles (m⁴) */
  Jsueltos: number; Jneta: number; Jef: number;
  /** κ = (Jef − Jsueltos) / (Jneta − Jsueltos): cuánto del acople total se alcanza */
  kappa: number;
  /** fracción del momento de vuelco en la base que toma el par de axiles (T·l / M) */
  fraccionPar: number;
}

/** G(s) = 1 + 2(1 − sech s)/s² − 2 tanh s / s: 0 sin dinteles, 1 con dinteles infinitamente rígidos (s²/4 para s chico) */
export function Gpar(s: number): number {
  if (s < 1e-3) return (s * s) / 4;
  return 1 + (2 * (1 - 1 / Math.cosh(s))) / (s * s) - (2 * Math.tanh(s)) / s;
}

/** F(s) = 8/s⁴ · (1 + s²/2 − (1 + s·sinh s)/cosh s), con la serie para s chico, 1 − 7s²/18 + 113s⁴/720 (evita la resta de casi iguales) */
export function Fdeflexion(s: number): number {
  if (s < 0.05) return 1 - (7 / 18) * s * s + (113 / 720) * s ** 4;
  if (s > 30) return (8 / s ** 4) * (1 + (s * s) / 2 - s);          // tanh s = 1 y 1/cosh s = 0 a precisión de máquina
  return (8 / s ** 4) * (1 + (s * s) / 2 - (1 + s * Math.sinh(s)) / Math.cosh(s));
}

export function acoplarMuros(D: DatosAcople): ResultadoAcople {
  const I = D.I1 + D.I2, A = D.A1 + D.A2;
  const Ib = (D.t * D.d ** 3) / 12;
  const Ic = Ib / (1 + 2.88 * (D.d / D.b) ** 2);
  const alfa = Math.sqrt((12 * Ic * D.l * D.l) / (D.b ** 3 * D.h * I));
  const k = Math.sqrt(1 + (A * I) / (D.A1 * D.A2 * D.l * D.l));
  const s = k * alfa * D.H;
  const F = Fdeflexion(s);
  const Jneta = I + (D.A1 * D.A2 * D.l * D.l) / A;
  const Jef = I / (1 - (1 - F) / (k * k));
  // par en la base (carga uniforme): T(H)·l / M(H) = G(kαH) / k² (solución cerrada de la ecuación de T)
  const fraccionPar = Gpar(s) / (k * k);
  return { Ib, Ic, alfa, k, s, F, Jsueltos: I, Jneta, Jef, kappa: (Jef - I) / (Jneta - I), fraccionPar };
}

// ------------------------------------------------------------------ tres o más muros en fila (dos o más aberturas)
export interface MuroFila { A: number; I: number; /** posición del baricentro en el sentido del viento (m) */ x: number }
export interface AberturaFila { /** luz libre (m), altura del dintel (m) y espesor (m) */ b: number; d: number; t: number }

/**
 * n muros en fila unidos por n − 1 filas de dinteles (la abertura j está entre los muros j y j + 1). Forma generalizada
 * del método continuo: la misma ecuación con
 *   I = Σ Ii,   k² = 1 + I / Σ Ai (xi − x̄)²,   α² = Σ 12 Ic,j l_j² / (b_j³ h I)   (l_j: entre los muros j y j + 1).
 * Con dos muros es exactamente acoplarMuros. Verificada contra el pórtico plano con tres y cuatro muros.
 */
export function acoplarFila(muros: MuroFila[], aberturas: AberturaFila[], h: number, H: number): ResultadoAcople {
  if (muros.length < 2 || aberturas.length !== muros.length - 1) throw new Error('Hacen falta n muros y n − 1 aberturas.');
  const I = muros.reduce((a, m) => a + m.I, 0), A = muros.reduce((a, m) => a + m.A, 0);
  const xg = muros.reduce((a, m) => a + m.A * m.x, 0) / A;
  const S = muros.reduce((a, m) => a + m.A * (m.x - xg) ** 2, 0);
  let alfa2 = 0, Ib = 0, Ic = 0;
  aberturas.forEach((o, j) => {
    const ib = (o.t * o.d ** 3) / 12, ic = ib / (1 + 2.88 * (o.d / o.b) ** 2), l = Math.abs(muros[j + 1].x - muros[j].x);
    alfa2 += (12 * ic * l * l) / (o.b ** 3 * h * I);
    Ib += ib; Ic += ic;
  });
  const alfa = Math.sqrt(alfa2), k = Math.sqrt(1 + I / S), s = k * alfa * H, F = Fdeflexion(s);
  const Jneta = I + S, Jef = I / (1 - (1 - F) / (k * k));
  // fracción del vuelco en la base que toman los axiles (el par): G(s) / k², con G = 1 + 2(1 − sech s)/s² − 2 tanh s / s
  // (de la solución cerrada de T; con dinteles infinitamente rígidos tiende a 1/k² = 1 − I/Jneta)
  const fraccionPar = Gpar(s) / (k * k);
  return { Ib, Ic, alfa, k, s, F, Jsueltos: I, Jneta, Jef, kappa: (Jef - I) / (Jneta - I), fraccionPar };
}
