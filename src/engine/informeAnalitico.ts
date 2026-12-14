/**
 * Informe analítico del método CIRSOC: todas las cuentas del cálculo de la torre, sustitución por sustitución, para
 * poder seguirlas a mano y verificarlas.
 *
 * Cada paso tiene la fórmula (con el artículo del reglamento), la fórmula con los números puestos y el resultado. El
 * resultado se vuelve a calcular ACÁ con esos mismos números, en un código aparte del motor, y se compara con el valor
 * que usa la app (✓ si coinciden; si no, la diferencia queda a la vista). Así el informe no repite lo que dice el
 * motor: lo comprueba.
 *
 * Capítulos: datos; viento del CIRSOC 102-25 en las dos direcciones (presión dinámica, frecuencia, ráfaga, presiones y
 * fuerzas por nivel, corte y momento); casos de carga; viento de servicio; combinaciones del 101-25; vuelco; suelo;
 * deriva; reparto entre piezas (rototraslación); exoesqueleto (la parte que toma y sus barras con el CIRSOC 301/302);
 * tabiques con el CIRSOC 201 muro por muro; resumen de controles y margen de capacidad.
 *
 * Unidades: m, t, tm; presiones en N/m² (como el reglamento); 1 t = 9,80665 kN.
 */
import type { Calculo } from './calculoProyecto';
import { calcularCirsocCompleto, type Capacidad } from './capacidad';
import { EXPOSICIONES, GCPI, KN_POR_T, datos102De, type Direccion102, type Viento102 } from './cargas/cirsoc102';
import { combinaciones, datos101De, sobrecarga } from './cargas/cirsoc101';
import { cargaPermanenteMedia, cargaPermanenteNivel } from './losasTipo';
import { vuelco102, recubrimientoMm, datos201De, partesPorCaso, esSoloColumnas, type VerifPieza201 } from './metodos/cirsoc';
import { pesoExoFundacion, type ExoDireccion } from './exoReglamento';
import { sueloCirsoc } from './fundaciones';
import { losasDeNivel, type Muro, type Proyecto } from './modelo';
import { datosAlturaDe, partesDePieza, verificarPieza } from './flexocompresion';
import { diagrama, momentoResistente, fcDe, moduloEc201, beta1, FY, N_POR_T, PHI_CORTE } from './verificacion/cirsoc201';
import { ExoDeCalculo } from './exoDeCalculo';
import type { Cirsoc301Barra } from './exo';
import type { RotoGuia } from './correcciones';
import type { Control } from './verificaciones';

// ---------------------------------------------------------------------------------------------------- estructura
export interface PasoA {
  titulo: string;
  /** la fórmula, con su referencia (HTML simple: sub, sup) */
  formula: string;
  /** la fórmula con los números */
  sustitucion: string;
  /** el resultado, calculado en el informe con esos números */
  resultado: number;
  unidad: string; dec: number;
  /** el valor que usa la app (para comparar); null si el paso es solo del informe */
  app: number | null;
  ref?: string; nota?: string;
  /** el resultado en palabras (sí/no, rígido/flexible), en lugar del número */
  texto?: string;
}
export interface TablaA { titulo: string; cab: string[]; filas: (string | number)[][]; dec: number[]; nota?: string }
export interface BloqueA { titulo?: string; texto?: string; pasos: PasoA[]; tablas: TablaA[] }
export interface SeccionA { id: string; titulo: string; intro?: string; bloques: BloqueA[] }
export interface InformeAnalitico {
  proyecto: string; fecha: string;
  secciones: SeccionA[];
  /** pasos comparados con la app y cuántos coinciden */
  comparados: number; coinciden: number; difieren: { seccion: string; paso: string; resultado: number; app: number }[];
  controles: Control[];
  capacidad?: Capacidad | null;
}

// ---------------------------------------------------------------------------------------------------- formato
/** número en castellano (coma decimal, punto de miles, signo menos verdadero) */
export const nA = (x: number, d = 3): string => {
  if (x === Infinity) return '∞';
  if (x === -Infinity) return '−∞';
  if (!isFinite(x)) return '—';
  const r = Math.abs(x) < 0.5 * 10 ** -d ? 0 : x;
  return r.toLocaleString('es-AR', { minimumFractionDigits: d, maximumFractionDigits: d }).replace('-', '−');
};
/** entre paréntesis si es negativo (para sustituir dentro de una fórmula) */
const nP = (x: number, d = 3) => (x < 0 ? `(${nA(x, d)})` : nA(x, d));
/** tolerancia relativa con la que dos valores «coinciden» */
const TOL = 1e-6;
export const coincide = (a: number, b: number) => (!isFinite(a) || !isFinite(b) ? a === b : Math.abs(a - b) <= TOL * Math.max(1, Math.abs(a), Math.abs(b)));

const paso = (titulo: string, formula: string, sustitucion: string, resultado: number, unidad: string, dec: number, app: number | null, ref?: string, nota?: string): PasoA =>
  ({ titulo, formula, sustitucion, resultado, unidad, dec, app, ref, nota });
const bloque = (titulo: string | undefined, pasos: PasoA[] = [], tablas: TablaA[] = [], texto?: string): BloqueA => ({ titulo, pasos, tablas, texto });

// ---------------------------------------------------------------------------------------------------- informe
export interface OpcionesInforme {
  /** el margen de capacidad ya calculado (capacidad.ts), para su capítulo */
  capacidad?: Capacidad | null;
  /** hasta cuántas barras del exo por viento se desarrollan (las más cargadas) */
  barrasExo?: number;
}

/** arma el informe con el método CIRSOC (sea cual sea el método elegido en el proyecto) */
export function informeAnalitico(p: Proyecto, op: OpcionesInforme = {}): InformeAnalitico {
  const c = calcularCirsocCompleto(p);
  const pc: Proyecto = { ...p, calculo: { ...(p.calculo ?? {}), metodo: 'cirsoc' } } as Proyecto;
  return armar(pc, c, op);
}

function armar(p: Proyecto, c: Calculo, op: OpcionesInforme): InformeAnalitico {
  const w = c.cirsoc!.viento;
  const secciones: SeccionA[] = [];
  secciones.push(seccionDatos(p, w));
  secciones.push(seccionViento(p, w, 'A'), seccionViento(p, w, 'B'));
  secciones.push(seccionCasos(w), seccionServicio(w), seccionCombinaciones(p));
  const acero = pesoExoFundacion(p, c.cirsoc!.exo ?? null);
  secciones.push(seccionVuelco(p, w, acero.total), seccionSuelo(p, w, acero.total));
  secciones.push(seccionDeriva(p, c, w));
  secciones.push(seccionReparto(c, w));
  if (p.exo && c.cirsoc!.exo) secciones.push(seccionExo(p, c, w, op.barrasExo ?? 6));
  secciones.push(seccion201(p, c, w));
  // las comparaciones
  let comparados = 0, coinciden = 0;
  const difieren: InformeAnalitico['difieren'] = [];
  for (const s of secciones) for (const b of s.bloques) for (const x of b.pasos) {
    if (x.app === null) continue;
    comparados++;
    if (coincide(x.resultado, x.app)) coinciden++;
    else difieren.push({ seccion: s.titulo, paso: x.titulo, resultado: x.resultado, app: x.app });
  }
  return { proyecto: p.nombre || 'Proyecto', fecha: new Date().toLocaleDateString('es-AR'), secciones, comparados, coinciden, difieren, controles: c.controles, capacidad: op.capacidad ?? null };
}

// ---------------------------------------------------------------------------------------------------- 1 · datos
function seccionDatos(p: Proyecto, w: Viento102): SeccionA {
  const d2 = datos102De(p), d1 = datos101De(p), ex = EXPOSICIONES[w.exposicion], fc = fcDe(p.hormigon || 'H30');
  const Ke = Math.exp(-0.000119 * Math.max(0, d2.altitud));
  const pasos = [
    paso('Velocidad básica del viento', 'V: Fig. 1.5-1D, por ciudad y categoría de riesgo', w.ciudad ? `${w.ciudad}, categoría ${w.categoria}` : 'escrita a mano', w.V, 'm/s', 1, w.V, 'CIRSOC 102-25, art. 1.5'),
    paso('Factor de direccionalidad', 'K<sub>d</sub> (Tabla 1.6-1, edificios, SPRFV)', '0,85', 0.85, '', 2, w.Kd, 'CIRSOC 102-25, Tabla 1.6-1'),
    paso('Factor de altitud', 'K<sub>e</sub> = e<sup>−0,000119·z<sub>g,s</sub></sup>', `e<sup>−0,000119 · ${nA(d2.altitud, 0)}</sup>`, Ke, '', 4, w.Ke, 'CIRSOC 102-25, Tabla 1.12-1, nota 2'),
    paso('Factor topográfico', 'K<sub>zt</sub> (art. 1.8; 1 en terreno llano)', nA(w.Kzt, 2), w.Kzt, '', 2, w.Kzt, 'CIRSOC 102-25, art. 1.8'),
    paso('Presión interna', `GC<sub>pi</sub> = ±${nA(GCPI[d2.cerramiento], 2)} (edificio ${d2.cerramiento})`, nA(GCPI[d2.cerramiento], 2), GCPI[d2.cerramiento], '', 2, w.GCpi, 'CIRSOC 102-25, Tabla 1.11-1'),
    paso('Altura media de la cubierta', 'h = cota de la azotea − cota de PB', `${nA(w.h, 2)}`, w.h, 'm', 2, w.h),
    paso('Hormigón', "f′<sub>c</sub>", p.hormigon || 'H30', fc, 'MPa', 0, null, 'CIRSOC 201-25'),
    paso('Módulo de elasticidad del hormigón', "E<sub>c</sub> = 4700·√f′<sub>c</sub> (MPa) · 101,97 = t/m²", `4700 · √${nA(fc, 0)} · 10⁶ / 9806,65`, 4700 * Math.sqrt(fc) * 1e6 / 9806.65, 't/m²', 0, moduloEc201(fc), 'CIRSOC 201-25, art. 19.2.2.1'),
    ...(p.losaTramos?.length
      ? [paso('Carga permanente media de las losas', 'D = Σ (2,4·e<sub>eq</sub> + relleno + D<sub>adicional</sub>)·área / Σ área', 'losas por tramos (peso propio del espesor)', cargaPermanenteMedia(p), 't/m²', 3, null, 'CIRSOC 101-25; espesores de Diseño → Niveles')]
      : [paso('Carga permanente de las losas', 'D', `${nA(d1.D, 2)} t/m²`, d1.D, 't/m²', 2, null, 'CIRSOC 101-25')]),
    paso('Sobrecarga de uso', 'L (Tabla 4.1) / 9,80665', `${nA(sobrecarga(d1) * KN_POR_T, 2)} kN/m² / 9,80665`, sobrecarga(d1), 't/m²', 3, sobrecarga(d1), 'CIRSOC 101-25, Tabla 4.1'),
  ];
  if (w.factorViento !== 1) pasos.push(paso('Factor de viento', 'λ (margen de capacidad)', nA(w.factorViento, 2), w.factorViento, '', 2, null));
  return {
    id: 'datos', titulo: '1. Datos', intro: 'Los datos del proyecto que entran en las cuentas. El viento es el del CIRSOC 102-25 (procedimiento direccional, capítulo 2, parte 1), las cargas gravitatorias las del 101-25 y el hormigón el del 201-25.',
    bloques: [bloque(undefined, pasos, [{ titulo: `Constantes de la exposición ${w.exposicion} (Tabla 1.9-1)`, cab: ['α', 'z<sub>g</sub> (m)', 'ĉ', 'ℓ (m)', 'ε̄', 'b̄', 'ā', 'z<sub>mín</sub> (m)'],
      filas: [[ex.alfa, ex.zg, ex.c, ex.l, ex.eBar, ex.bBar, ex.aBar, ex.zmin]], dec: [1, 0, 2, 0, 3, 2, 3, 1] }])],
  };
}

// ---------------------------------------------------------------------------------------------------- 2 · viento
function seccionViento(p: Proyecto, w: Viento102, dir: 'A' | 'B'): SeccionA {
  const d = w[dir], ex = EXPOSICIONES[w.exposicion], fW = w.factorViento, V = w.V, h = w.h;
  const Kz = (z: number) => 2.41 * (Math.min(Math.max(z, 5), ex.zg) / ex.zg) ** (2 / ex.alfa);
  const qz = (kz: number) => fW * 0.613 * kz * w.Kzt * w.Kd * w.Ke * V * V;
  const cte = fW * 0.613 * w.Kzt * w.Kd * w.Ke * V * V;
  const lam = fW !== 1 ? `${nA(fW, 2)} · ` : '';
  const b1: PasoA[] = [];
  const Kh = Kz(h);
  b1.push(paso('Coeficiente de exposición en la azotea', 'K<sub>h</sub> = 2,41 · (z/z<sub>g</sub>)<sup>2/α</sup>, con z ≥ 5 m', `2,41 · (${nA(Math.max(h, 5), 2)} / ${nA(ex.zg, 0)})<sup>2/${nA(ex.alfa, 1)}</sup>`, Kh, '', 4, d.Kh, 'CIRSOC 102-25, Tabla 1.13-1, nota 1'));
  b1.push(paso('Constante de la presión dinámica', `${lam}0,613 · K<sub>zt</sub> · K<sub>d</sub> · K<sub>e</sub> · V²`, `${lam}0,613 · ${nA(w.Kzt, 2)} · ${nA(w.Kd, 2)} · ${nA(w.Ke, 4)} · ${nA(V, 1)}²`, cte, 'N/m²', 2, null, 'CIRSOC 102-25, ec. 1.13-1'));
  b1.push(paso('Presión dinámica en la azotea', 'q<sub>h</sub> = constante · K<sub>h</sub>', `${nA(cte, 2)} · ${nA(Kh, 4)}`, qz(Kh), 'N/m²', 2, d.qh, 'CIRSOC 102-25, ec. 1.13-1'));
  const LB = d.B > 0 ? d.L / d.B : 1;
  const Cps = LB <= 1 ? -0.5 : LB <= 2 ? -0.5 + (LB - 1) * 0.2 : LB <= 4 ? -0.3 + ((LB - 2) / 2) * 0.1 : -0.2;
  b1.push(paso('Relación de la planta', 'L/B (L paralelo al viento, B normal)', `${nA(d.L, 2)} / ${nA(d.B, 2)}`, LB, '', 3, null));
  b1.push(paso('Coeficiente de presión a sotavento', 'C<sub>p</sub>: −0,5 (L/B ≤ 1), −0,3 (2), −0,2 (≥ 4), interpolado', `L/B = ${nA(LB, 3)}`, Cps, '', 3, d.Cps, 'CIRSOC 102-25, Fig. 2.4-1'));
  // frecuencia
  const fr: PasoA[] = [];
  fr.push(paso('Largo efectivo', 'L<sub>ef</sub> = Σ h<sub>i</sub>·L<sub>i</sub> / Σ h<sub>i</sub>', 'con la planta de cada nivel', d.Lef, 'm', 2, d.Lef, 'CIRSOC 102-25, ec. 1.9-1'));
  const valida = h < 90 && h < 4 * d.Lef;
  fr.push({ ...paso('¿Vale la fórmula aproximada?', 'h < 90 m y h < 4·L<sub>ef</sub>', `${nA(h, 2)} < 90 y ${nA(h, 2)} < ${nA(4 * d.Lef, 2)}`, valida ? 1 : 0, '', 0, d.aproximadaValida ? 1 : 0, 'CIRSOC 102-25, art. 1.9.3'), texto: valida ? 'sí' : 'no: hace falta un análisis' });
  if (d.Cw !== undefined) {
    const na = (117.3 * Math.sqrt(d.Cw)) / h;
    fr.push(paso('Coeficiente de los tabiques', 'C<sub>w</sub> = 100/A<sub>B</sub> · Σ (h/h<sub>i</sub>)² · A<sub>i</sub> / (1 + 0,83 (h<sub>i</sub>/D<sub>i</sub>)²)', 'los tabiques paralelos al viento', d.Cw, '', 4, d.Cw, 'CIRSOC 102-25, ec. 1.9-5'));
    fr.push(paso('Frecuencia aproximada', 'n<sub>a</sub> = 117,3 · √C<sub>w</sub> / h', `117,3 · √${nA(d.Cw, 4)} / ${nA(h, 2)}`, na, 'Hz', 4, /1\.9-5/.test(d.metodoFrecuencia) && !/Rayleigh/.test(d.metodoFrecuencia) ? d.n1 : null, 'CIRSOC 102-25, ec. 1.9-5'));
  }
  if (/Rayleigh/.test(d.metodoFrecuencia)) fr.push(paso('Frecuencia por Rayleigh', 'n<sub>1</sub> = (1/2π) · √(g · Σ W<sub>i</sub>δ<sub>i</sub> / Σ W<sub>i</sub>δ<sub>i</sub>²), ménsula con E<sub>c</sub> y ΣJ', d.metodoFrecuencia, d.n1, 'Hz', 4, d.n1, 'CIRSOC 102-25, art. 1.9.2 (análisis)'));
  else if (d.Cw === undefined) fr.push(paso('Frecuencia', 'n<sub>1</sub>', d.metodoFrecuencia, d.n1, 'Hz', 4, d.n1));
  fr.push({ ...paso('¿Rígido o flexible?', 'n<sub>1</sub> ≥ 1 Hz: rígido (G = 0,85); si no, flexible (G<sub>f</sub>)', `n<sub>1</sub> = ${nA(d.n1, 4)} Hz`, d.n1 >= 1 ? 1 : 0, '', 0, d.rigido ? 1 : 0, 'CIRSOC 102-25, art. 1.9.4 y 1.9.5'), texto: d.n1 >= 1 ? 'rígido' : 'flexible' });
  // ráfaga
  const rf = d.rafaga, gQ = 3.4, gv = 3.4, beta = datos102De(p).beta;
  const zBar = Math.max(0.6 * h, ex.zmin), Iz = ex.c * (10 / zBar) ** (1 / 6), Lz = ex.l * (zBar / 10) ** ex.eBar;
  const Q = Math.sqrt(1 / (1 + 0.63 * ((d.B + h) / Lz) ** 0.63));
  const G = 0.925 * ((1 + 1.7 * gQ * Iz * Q) / (1 + 1.7 * gv * Iz));
  const ra: PasoA[] = [
    paso('Altura equivalente', 'z̄ = máx(0,6 h; z<sub>mín</sub>)', `máx(0,6 · ${nA(h, 2)}; ${nA(ex.zmin, 1)})`, zBar, 'm', 3, rf.zBar, 'CIRSOC 102-25, art. 1.9.4'),
    paso('Intensidad de la turbulencia', 'I<sub>z̄</sub> = ĉ · (10/z̄)<sup>1/6</sup>', `${nA(ex.c, 2)} · (10 / ${nA(zBar, 3)})<sup>1/6</sup>`, Iz, '', 5, rf.Iz, 'CIRSOC 102-25, ec. 1.9-7'),
    paso('Escala integral de la turbulencia', 'L<sub>z̄</sub> = ℓ · (z̄/10)<sup>ε̄</sup>', `${nA(ex.l, 0)} · (${nA(zBar, 3)} / 10)<sup>${nA(ex.eBar, 4)}</sup>`, Lz, 'm', 3, rf.Lz, 'CIRSOC 102-25, ec. 1.9-9'),
    paso('Respuesta de fondo', 'Q = √(1 / (1 + 0,63 · ((B + h)/L<sub>z̄</sub>)<sup>0,63</sup>))', `√(1 / (1 + 0,63 · ((${nA(d.B, 2)} + ${nA(h, 2)}) / ${nA(Lz, 3)})<sup>0,63</sup>))`, Q, '', 5, rf.Q, 'CIRSOC 102-25, ec. 1.9-8'),
    paso('Factor de ráfaga (rígido)', 'G = 0,925 · (1 + 1,7 g<sub>Q</sub> I<sub>z̄</sub> Q) / (1 + 1,7 g<sub>v</sub> I<sub>z̄</sub>), g<sub>Q</sub> = g<sub>v</sub> = 3,4', `0,925 · (1 + 1,7 · 3,4 · ${nA(Iz, 5)} · ${nA(Q, 5)}) / (1 + 1,7 · 3,4 · ${nA(Iz, 5)})`, G, '', 5, rf.G, 'CIRSOC 102-25, ec. 1.9-6'),
  ];
  let Gusado = d.rigido ? 0.85 : G;
  if (!d.rigido && rf.Gf !== undefined) {
    const n1 = d.n1;
    const Vz = ex.bBar * (zBar / 10) ** ex.aBar * V;
    const N1 = (n1 * Lz) / Vz;
    const Rn = (7.47 * N1) / (1 + 10.3 * N1) ** (5 / 3);
    const Rl = (eta: number) => (eta > 0 ? 1 / eta - (1 - Math.exp(-2 * eta)) / (2 * eta * eta) : 1);
    const eh = (4.6 * n1 * h) / Vz, eB = (4.6 * n1 * d.B) / Vz, eL = (15.4 * n1 * d.L) / Vz;
    const Rh = Rl(eh), RB = Rl(eB), RL = Rl(eL);
    const R = Math.sqrt((1 / beta) * Rn * Rh * RB * (0.53 + 0.47 * RL));
    const ln = Math.sqrt(2 * Math.log(3600 * n1)), gR = ln + 0.577 / ln;
    const Gf = 0.925 * ((1 + 1.7 * Iz * Math.sqrt(gQ * gQ * Q * Q + gR * gR * R * R)) / (1 + 1.7 * gv * Iz));
    Gusado = Gf;
    ra.push(
      paso('Velocidad media en z̄', 'V̄<sub>z̄</sub> = b̄ · (z̄/10)<sup>ā</sup> · V', `${nA(ex.bBar, 2)} · (${nA(zBar, 3)} / 10)<sup>${nA(ex.aBar, 4)}</sup> · ${nA(V, 1)}`, Vz, 'm/s', 4, rf.Vz ?? null, 'CIRSOC 102-25, ec. 1.9-16'),
      paso('Frecuencia reducida', 'N<sub>1</sub> = n<sub>1</sub> · L<sub>z̄</sub> / V̄<sub>z̄</sub>', `${nA(n1, 4)} · ${nA(Lz, 3)} / ${nA(Vz, 4)}`, N1, '', 5, rf.N1 ?? null, 'CIRSOC 102-25, ec. 1.9-14'),
      paso('R<sub>n</sub>', 'R<sub>n</sub> = 7,47 N<sub>1</sub> / (1 + 10,3 N<sub>1</sub>)<sup>5/3</sup>', `7,47 · ${nA(N1, 5)} / (1 + 10,3 · ${nA(N1, 5)})<sup>5/3</sup>`, Rn, '', 5, rf.Rn ?? null, 'CIRSOC 102-25, ec. 1.9-13'),
      paso('R<sub>h</sub>', 'R<sub>ℓ</sub> = 1/η − (1 − e<sup>−2η</sup>)/(2η²), η = 4,6 n<sub>1</sub> h / V̄<sub>z̄</sub>', `η = 4,6 · ${nA(n1, 4)} · ${nA(h, 2)} / ${nA(Vz, 4)} = ${nA(eh, 4)}`, Rh, '', 5, rf.Rh ?? null, 'CIRSOC 102-25, ec. 1.9-15a'),
      paso('R<sub>B</sub>', 'η = 4,6 n<sub>1</sub> B / V̄<sub>z̄</sub>', `η = 4,6 · ${nA(n1, 4)} · ${nA(d.B, 2)} / ${nA(Vz, 4)} = ${nA(eB, 4)}`, RB, '', 5, rf.RB ?? null, 'CIRSOC 102-25, ec. 1.9-15a'),
      paso('R<sub>L</sub>', 'η = 15,4 n<sub>1</sub> L / V̄<sub>z̄</sub>', `η = 15,4 · ${nA(n1, 4)} · ${nA(d.L, 2)} / ${nA(Vz, 4)} = ${nA(eL, 4)}`, RL, '', 5, rf.RL ?? null, 'CIRSOC 102-25, ec. 1.9-15a'),
      paso('Respuesta resonante', 'R = √((1/β) · R<sub>n</sub> R<sub>h</sub> R<sub>B</sub> (0,53 + 0,47 R<sub>L</sub>))', `√((1/${nA(beta, 3)}) · ${nA(Rn, 5)} · ${nA(Rh, 5)} · ${nA(RB, 5)} · (0,53 + 0,47 · ${nA(RL, 5)}))`, R, '', 5, rf.R ?? null, 'CIRSOC 102-25, ec. 1.9-12'),
      paso('Factor de pico resonante', 'g<sub>R</sub> = √(2 ln(3600 n<sub>1</sub>)) + 0,577 / √(2 ln(3600 n<sub>1</sub>))', `√(2 ln(3600 · ${nA(n1, 4)})) = ${nA(ln, 4)}`, gR, '', 5, rf.gR ?? null, 'CIRSOC 102-25, ec. 1.9-11'),
      paso('Factor de ráfaga (flexible)', 'G<sub>f</sub> = 0,925 · (1 + 1,7 I<sub>z̄</sub> √(g<sub>Q</sub>²Q² + g<sub>R</sub>²R²)) / (1 + 1,7 g<sub>v</sub> I<sub>z̄</sub>)', `0,925 · (1 + 1,7 · ${nA(Iz, 5)} · √(3,4² · ${nA(Q, 5)}² + ${nA(gR, 4)}² · ${nA(R, 5)}²)) / (1 + 1,7 · 3,4 · ${nA(Iz, 5)})`, Gf, '', 5, rf.Gf ?? null, 'CIRSOC 102-25, ec. 1.9-10'),
    );
  }
  ra.push(paso('Factor de ráfaga que se usa', d.rigido ? 'G = 0,85 (rígido, art. 1.9.4)' : 'G<sub>f</sub> (flexible)', nA(Gusado, 5), Gusado, '', 5, d.Gusado));
  // presiones y fuerzas por nivel
  const Gx = d.Gusado, qh = d.qh, gcpi = w.GCpi;
  let maxDif = 0;
  const filas: (string | number)[][] = [];
  let Qa = 0, Ma = 0, zAnt = 0;
  const factorMin = d.mandaMinimo && d.niveles.length ? d.W / d.niveles.reduce((s, x) => s + ((x.pBarlo - x.pSota) * x.ancho * x.hInf) / 1000 / KN_POR_T, 0) : 1;
  d.niveles.forEach(x => {
    const kz = Kz(x.z), q = qz(kz);
    const pB = q * Gx * 0.8 - qh * gcpi, pS = qh * Gx * d.Cps - qh * gcpi;
    const W = (((pB - pS) * x.ancho * x.hInf) / 1000 / KN_POR_T) * factorMin;
    Ma += Qa * (zAnt - x.z); Qa += W; zAnt = x.z;
    maxDif = Math.max(maxDif, Math.abs(W - x.W) / Math.max(1e-9, Math.abs(x.W)), Math.abs(Qa - x.Q) / Math.max(1e-9, Math.abs(x.Q)));
    filas.push([x.nivel, x.z, kz, q, pB, pS, pB - pS, x.ancho, x.hInf, W, Qa, Ma]);
  });
  const ult = d.niveles[d.niveles.length - 1], top = d.niveles[0];
  const ej: PasoA[] = [];
  if (top) {
    const kz = Kz(top.z), q = qz(kz), pB = q * Gx * 0.8 - qh * gcpi, pS = qh * Gx * d.Cps - qh * gcpi;
    ej.push(
      paso(`Ejemplo: ${top.nivel}, K<sub>z</sub>`, 'K<sub>z</sub> = 2,41 · (z/z<sub>g</sub>)<sup>2/α</sup>', `2,41 · (${nA(Math.max(top.z, 5), 2)} / ${nA(ex.zg, 0)})<sup>2/${nA(ex.alfa, 1)}</sup>`, kz, '', 4, top.Kz),
      paso(`Ejemplo: ${top.nivel}, q<sub>z</sub>`, 'q<sub>z</sub> = constante · K<sub>z</sub>', `${nA(cte, 2)} · ${nA(kz, 4)}`, q, 'N/m²', 2, top.qz),
      paso(`Ejemplo: ${top.nivel}, barlovento`, 'p = q<sub>z</sub> · G · C<sub>p</sub> − q<sub>h</sub> · GC<sub>pi</sub> (C<sub>p</sub> = 0,8)', `${nA(q, 2)} · ${nA(Gx, 4)} · 0,8 − ${nA(qh, 2)} · ${nA(gcpi, 2)}`, pB, 'N/m²', 2, top.pBarlo, 'CIRSOC 102-25, ec. 2.4-1'),
      paso(`Ejemplo: ${top.nivel}, sotavento`, 'p = q<sub>h</sub> · G · C<sub>p</sub> − q<sub>h</sub> · GC<sub>pi</sub>', `${nA(qh, 2)} · ${nA(Gx, 4)} · ${nP(d.Cps, 3)} − ${nA(qh, 2)} · ${nA(gcpi, 2)}`, pS, 'N/m²', 2, top.pSota, 'CIRSOC 102-25, ec. 2.4-1'),
      paso(`Ejemplo: ${top.nivel}, fuerza del nivel`, 'W = (p<sub>barlo</sub> − p<sub>sota</sub>) · ancho · h<sub>inf</sub> / 1000 / 9,80665', `(${nA(pB, 2)} − ${nP(pS, 2)}) · ${nA(top.ancho, 2)} · ${nA(top.hInf, 2)} / 1000 / 9,80665${factorMin !== 1 ? ` · ${nA(factorMin, 4)} (mínima)` : ''}`, (((pB - pS) * top.ancho * top.hInf) / 1000 / KN_POR_T) * factorMin, 't', 3, top.W,
        'La presión interna se anula en la acción conjunta (va con el mismo signo en las dos caras)'),
    );
  }
  const area = d.niveles.reduce((s, x) => s + x.ancho * x.hInf, 0);
  const Wsum = d.niveles.reduce((s, x) => s + ((x.pBarlo - x.pSota) * x.ancho * x.hInf) / 1000 / KN_POR_T, 0);
  const Wmin = (fW * 0.75 * area) / KN_POR_T;
  const MPB = ult ? Ma + Qa * ult.z : 0;
  const tot: PasoA[] = [
    paso('Fuerza total del viento', 'W = Σ W<sub>i</sub>', `Σ de ${d.niveles.length} niveles`, Wsum, 't', 2, null),
    paso('Carga mínima', `W<sub>mín</sub> = ${lam}0,75 kN/m² · Σ ancho·h<sub>inf</sub> / 9,80665`, `${lam}0,75 · ${nA(area, 1)} / 9,80665`, Wmin, 't', 2, d.Wmin, 'CIRSOC 102-25, art. 2.1.5'),
    { ...paso('¿Manda la mínima?', 'W < W<sub>mín</sub>', `${nA(Wsum, 2)} ${Wsum < Wmin ? '<' : '≥'} ${nA(Wmin, 2)}`, Wsum < Wmin ? 1 : 0, '', 0, d.mandaMinimo ? 1 : 0), texto: Wsum < Wmin ? 'sí: las fuerzas se escalan a la mínima' : 'no' },
    paso('Corte en PB', 'Q<sub>PB</sub> = Σ W<sub>i</sub>', 'la suma de la tabla', Qa, 't', 2, d.QPB),
    paso('Momento en PB', 'M<sub>PB</sub> = M<sub>1º</sub> + Q<sub>1º</sub> · z<sub>1º</sub>', ult ? `${nA(Ma, 2)} + ${nA(Qa, 2)} · ${nA(ult.z, 2)}` : '—', MPB, 'tm', 1, d.MPB),
  ];
  const q5 = qz(Kz(0)), hPB = ult ? ult.z / 2 : 0;
  tot.push(paso('Franja de PB (va al terreno)', 'W<sub>PB</sub> = (q<sub>5 m</sub> · G · 0,8 − q<sub>h</sub> · G · C<sub>p</sub>) · B · z<sub>1º</sub>/2', `(${nA(q5, 2)} · ${nA(Gx, 4)} · 0,8 − ${nA(qh, 2)} · ${nA(Gx, 4)} · ${nP(d.Cps, 3)}) · ${nA(d.B, 2)} · ${nA(hPB, 2)} / 1000 / 9,80665`,
    ((q5 * Gx * 0.8 - qh * Gx * d.Cps) * d.B * hPB) / 1000 / KN_POR_T, 't', 2, d.WPB));
  return {
    id: `viento${dir}`, titulo: `${dir === 'A' ? 2 : 3}. Viento ${dir} (${dir === 'A' ? 'contra la cara de B' : 'contra la cara de L'}): CIRSOC 102-25`,
    intro: `Viento ${dir}: B = ${nA(d.B, 2)} m normal al viento y L = ${nA(d.L, 2)} m paralelo. Presión dinámica, frecuencia, ráfaga, presiones de diseño y la fuerza de cada nivel, el corte y el momento acumulados desde arriba.`,
    bloques: [
      bloque('Presión dinámica y coeficientes', b1),
      bloque('Frecuencia natural', fr),
      bloque('Factor de efecto de ráfaga', ra),
      bloque('Presiones y fuerzas: un nivel desarrollado', ej),
      bloque('Todos los niveles', [], [{ titulo: `Viento ${dir}: niveles (recalculados en el informe; diferencia máxima con la app ${nA(maxDif * 100, 4)} %)`,
        cab: ['Nivel', 'z (m)', 'K<sub>z</sub>', 'q<sub>z</sub> (N/m²)', 'p barlo (N/m²)', 'p sota (N/m²)', 'p neta (N/m²)', 'ancho (m)', 'h<sub>inf</sub> (m)', 'W (t)', 'Q (t)', 'M (tm)'],
        filas, dec: [0, 2, 4, 2, 2, 2, 2, 2, 2, 3, 2, 1], nota: 'K<sub>z</sub> con z ≥ 5 m; barlovento con q<sub>z</sub>, sotavento con q<sub>h</sub>; M sobre cada nivel = M del de arriba + Q del de arriba · Δz.' }]),
      bloque('Totales en PB', tot),
    ],
  };
}

// ---------------------------------------------------------------------------------------------------- 4 · casos
function seccionCasos(w: Viento102): SeccionA {
  const t = (x: Direccion102) => x.QPB * 0.15 * x.B;
  const pasos = [
    paso('Torsión del caso 2, viento A', 'M<sub>T</sub> = 0,75 · Q<sub>PB</sub> · 0,15 · B', `0,75 · ${nA(w.A.QPB, 2)} · 0,15 · ${nA(w.A.B, 2)}`, 0.75 * t(w.A), 'tm', 1, w.casos[1].MtA, 'CIRSOC 102-25, Fig. 2.4-8'),
    paso('Torsión del caso 2, viento B', 'M<sub>T</sub> = 0,75 · Q<sub>PB</sub> · 0,15 · B', `0,75 · ${nA(w.B.QPB, 2)} · 0,15 · ${nA(w.B.B, 2)}`, 0.75 * t(w.B), 'tm', 1, w.casos[1].MtB, 'CIRSOC 102-25, Fig. 2.4-8'),
    paso('Torsión del caso 4', 'M<sub>T</sub> = 0,563 · (Q<sub>A</sub> · 0,15 B<sub>A</sub> + Q<sub>B</sub> · 0,15 B<sub>B</sub>)', `0,563 · (${nA(w.A.QPB, 2)} · 0,15 · ${nA(w.A.B, 2)} + ${nA(w.B.QPB, 2)} · 0,15 · ${nA(w.B.B, 2)})`, 0.563 * (t(w.A) + t(w.B)), 'tm', 1, w.casos[3].Mt, 'CIRSOC 102-25, Fig. 2.4-8'),
  ];
  return {
    id: 'casos', titulo: '4. Casos de carga del viento', intro: 'Los cuatro casos de la Fig. 2.4-8: 1, cada dirección sola; 2, el 75 % con una excentricidad de ±0,15 B; 3, el 75 % de las dos direcciones juntas; 4, el 56,3 % de las dos con las dos torsiones. Las piezas se verifican con el peor.',
    bloques: [bloque(undefined, pasos, [{ titulo: 'Casos de carga en PB', cab: ['Caso', 'Q<sub>A</sub> (t)', 'Q<sub>B</sub> (t)', 'M<sub>T,A</sub> (tm)', 'M<sub>T,B</sub> (tm)', 'M<sub>T</sub> (tm)', ''], filas: w.casos.map(x => [x.caso, x.QA, x.QB, x.MtA, x.MtB, x.Mt, x.texto]), dec: [0, 2, 2, 1, 1, 1, 0] }])],
  };
}

function seccionServicio(w: Viento102): SeccionA {
  const s = w.servicio;
  const V50 = w.V50;
  return {
    id: 'servicio', titulo: '5. Viento de servicio (deriva)', intro: 'La deriva se controla con un viento de servicio, de menor recurrencia que el de resistencia (comentario C B.4.2 del 102-25).',
    bloques: [bloque(undefined, [
      paso('Velocidad de 50 años', 'V<sub>50</sub> = V<sub>cat. II</sub> / √1,5', `V<sub>cat. II</sub> / √1,5`, V50, 'm/s', 2, w.V50, 'CIRSOC 102-25, C 1.5-6.1'),
      paso(`Velocidad de servicio (${s.recurrencia} años)`, 'V<sub>a</sub> = factor · V<sub>50</sub>', `${nA(s.factor, 2)} · ${nA(V50, 2)}`, s.factor * V50, 'm/s', 2, s.Va, 'CIRSOC 102-25, Fig. C AB.4.2-1'),
      paso('Relación de presiones', '(V<sub>a</sub> / V)²', `(${nA(s.Va, 2)} / ${nA(w.V, 1)})²`, (s.Va / w.V) ** 2, '', 4, s.relacion),
    ])],
  };
}

function seccionCombinaciones(p: Proyecto): SeccionA {
  const cs = combinaciones();
  return {
    id: 'combinaciones', titulo: '6. Combinaciones de carga', intro: 'Por resistencia (101-25, art. 2.3.2, con el viento de resistencia del 102-25: 1,0 W) para el hormigón y el acero; de servicio (102-25, Apéndice B.4.2) para el suelo; y la de la deriva (C B.4.2).',
    bloques: [bloque(undefined, [], [
      { titulo: 'Resistencia (CIRSOC 101-25, art. 2.3.2)', cab: ['Combinación', 'D', 'L', 'W', ''], filas: cs.map(c => [c.nombre, c.D, c.L, c.W, c.nota]), dec: [0, 2, 2, 2, 0] },
      { titulo: 'Servicio', cab: ['Combinación', 'uso'], filas: [['D + 0,6 W', 'suelo (B.4.2)'], ['D + 0,75 L + 0,45 W', 'suelo (B.4.2)'], ['0,6 D + 0,6 W', 'suelo (B.4.2)'], ['D + 0,5 L + W<sub>a</sub>', 'deriva (C B.4.2)']], dec: [0, 0] },
    ], `Sobrecarga L = ${nA(sobrecarga(datos101De(p)), 3)} t/m²; con L ≤ 5 kN/m² (no garajes ni reuniones) va 0,5 L en las combinaciones con viento (excepción 1).`)],
  };
}

// ---------------------------------------------------------------------------------------------------- 7 · vuelco
function seccionVuelco(p: Proyecto, w: Viento102, acero: number): SeccionA {
  let B = 0, L = 0, area = 0, Gl = 0;
  const filas: (string | number)[][] = [];
  // cada losa con su D (con losas por tramos sale del espesor)
  p.niveles.forEach(n => { B = n.B ?? B; L = n.L ?? L; const k = losasDeNivel(n), D = cargaPermanenteNivel(p, n); area += B * L * k; Gl += D * B * L * k; filas.push([n.nombre, n.cota, B, L, k, D * B * L * k]); });
  const G = Gl + acero;
  const zPB = p.niveles.reduce((z, n) => (n.cota >= 0 ? n.cota : z), 0), zFund = p.niveles[p.niveles.length - 1]?.cota ?? zPB;
  const brazo = zPB - zFund;
  const Mv = w.A.MPB + (w.A.QPB + Math.max(0, w.A.WPB)) * brazo, Me = (G * p.fundacion.b1) / 2;
  const vu = vuelco102(p, w, acero);
  return {
    id: 'vuelco', titulo: '7. Vuelco (0,9 D + 1,0 W)', intro: 'La torre no vuelca si el momento estabilizante, reducido al 90 %, supera al volcador llevado a la fundación.',
    bloques: [bloque(undefined, [
      paso('Peso de las losas', 'G = Σ D · B · L · losas del nivel' + (acero > 0 ? ' + acero del exo' : ''), `${p.losaTramos?.length ? `Σ (D de cada losa) · área` : nA(Gl / (area || 1), 2)} · ${nA(area, 1)} m²${acero > 0 ? ` + ${nA(acero, 1)}` : ''}`, G, 't', 1, vu.G, 'CIRSOC 101-25'),
      paso('Brazo de los subsuelos', 'z<sub>PB</sub> − z<sub>fundación</sub>', `${nA(zPB, 2)} − ${nP(zFund, 2)}`, brazo, 'm', 2, vu.brazo),
      paso('Momento volcador', 'M<sub>v</sub> = M<sub>PB</sub> + (Q<sub>PB</sub> + W<sub>PB</sub>) · brazo', `${nA(w.A.MPB, 1)} + (${nA(w.A.QPB, 2)} + ${nA(Math.max(0, w.A.WPB), 2)}) · ${nA(brazo, 2)}`, Mv, 'tm', 1, vu.Mv),
      paso('Momento estabilizante', 'M<sub>e</sub> = G · b<sub>1</sub>/2', `${nA(G, 1)} · ${nA(p.fundacion.b1, 2)}/2`, Me, 'tm', 1, vu.Me),
      paso('Verificación', '0,9 · M<sub>e</sub> ≥ M<sub>v</sub> ⇔ M<sub>e</sub>/M<sub>v</sub> ≥ 1,11', `${nA(Me, 1)} / ${nA(Mv, 1)} ${0.9 * Me >= Mv ? '≥' : '<'} 1,11 → ${0.9 * Me >= Mv ? 'verifica' : 'no verifica'}`, Me / Mv, '', 3, vu.Me / vu.Mv, 'CIRSOC 101-25, art. 1.3.5 y 2.3.2'),
    ], [{ titulo: 'Peso de las losas por nivel', cab: ['Nivel', 'cota (m)', 'B (m)', 'L (m)', 'losas', 'D·B·L·losas (t)'], filas, dec: [0, 2, 2, 2, 0, 1] }])],
  };
}

// ---------------------------------------------------------------------------------------------------- 8 · suelo
function seccionSuelo(p: Proyecto, w: Viento102, acero: number): SeccionA {
  const su = sueloCirsoc(p, w, acero);
  const bloques: BloqueA[] = [];
  const zPB = p.niveles.reduce((z, n) => (n.cota >= 0 ? n.cota : z), 0), zFund = p.niveles[p.niveles.length - 1]?.cota ?? zPB, brazo = zPB - zFund;
  for (const d of su.dirs) {
    const x = w[d.dir], b = d.dir === 'A' ? p.fundacion.b1 : p.fundacion.a1, a = d.dir === 'A' ? p.fundacion.a1 : p.fundacion.b1;
    const Mw = x.MPB + (x.QPB + Math.max(0, x.WPB)) * brazo;
    const pasos: PasoA[] = [paso(`Momento del viento ${d.dir} en la fundación`, 'M<sub>w</sub> = M<sub>PB</sub> + (Q<sub>PB</sub> + W<sub>PB</sub>) · brazo', `${nA(x.MPB, 1)} + (${nA(x.QPB, 2)} + ${nA(Math.max(0, x.WPB), 2)}) · ${nA(brazo, 2)}`, Mw, 'tm', 1, d.Mw)];
    const comb = [{ n: 'D + 0,6 W', D: 1, L: 0, W: 0.6 }, { n: 'D + 0,75 L + 0,45 W', D: 1, L: 0.75, W: 0.45 }, { n: '0,6 D + 0,6 W', D: 0.6, L: 0, W: 0.6 }];
    comb.forEach((cb, k) => {
      const N = cb.D * su.G + cb.L * su.Lt, M = cb.W * Mw, e = M / N, nuc = b / 6, app = d.combos[k];
      pasos.push(paso(`${cb.n}: excentricidad`, 'e = M / N', `(${nA(cb.W, 2)} · ${nA(Mw, 1)}) / (${nA(cb.D, 2)} · ${nA(su.G, 1)}${cb.L ? ` + ${nA(cb.L, 2)} · ${nA(su.Lt, 1)}` : ''})`, e, 'm', 3, app.e, undefined, `núcleo central b/6 = ${nA(nuc, 3)} m`));
      let sMax: number, fm: string, sub: string;
      if (e <= nuc) { sMax = (N / (a * b) / 10) * (1 + (6 * e) / b); fm = 'σ<sub>máx</sub> = N/(a·b) · (1 + 6e/b) / 10'; sub = `${nA(N, 1)} / (${nA(a, 2)} · ${nA(b, 2)}) · (1 + 6 · ${nA(e, 3)} / ${nA(b, 2)}) / 10`; }
      else if (e < b / 2) { sMax = (2 * N) / (3 * a * (b / 2 - e)) / 10; fm = 'σ<sub>máx</sub> = 2N / (3a (b/2 − e)) / 10 (contacto parcial)'; sub = `2 · ${nA(N, 1)} / (3 · ${nA(a, 2)} · (${nA(b / 2, 2)} − ${nA(e, 3)})) / 10`; }
      else { sMax = Infinity; fm = 'e ≥ b/2: la resultante sale de la platea'; sub = `${nA(e, 3)} ≥ ${nA(b / 2, 2)}`; }
      pasos.push(paso(`${cb.n}: presión máxima`, fm, sub, sMax, 'kg/cm²', 3, app.sMax, 'CIRSOC 401, art. 7.4; 102-25, B.4.2', `σ<sub>t adm</sub> = ${nA(su.sigmaAdm, 2)} kg/cm² → ${sMax <= su.sigmaAdm ? 'verifica' : 'no verifica'}`));
    });
    bloques.push(bloque(`Viento ${d.dir}: platea ${nA(a, 2)} × ${nA(b, 2)} m (b en el sentido del viento)`, pasos));
  }
  bloques.unshift(bloque('Cargas verticales', [
    paso('Peso permanente', 'G = D · Σ B·L·losas' + (acero > 0 ? ' + acero del exo' : ''), 'ver el capítulo 7', su.G, 't', 1, su.G),
    paso('Sobrecarga total', 'L<sub>t</sub> = L · Σ B·L·losas', `${nA(sobrecarga(datos101De(p)), 3)} · área`, su.Lt, 't', 1, su.Lt),
  ]));
  return { id: 'suelo', titulo: '8. Presión en el suelo (platea rígida)', intro: 'Combinaciones de servicio del 102-25 (B.4.2) contra la tensión admisible del estudio de suelos. Con la resultante dentro del núcleo central, σ = N/(a·b)·(1 ± 6e/b); si sale, contacto parcial.', bloques };
}

// ---------------------------------------------------------------------------------------------------- 9 · deriva
function seccionDeriva(p: Proyecto, c: Calculo, w: Viento102): SeccionA {
  const fc = fcDe(p.hormigon || 'H30'), E = moduloEc201(fc), lim = datos201De(p).limiteDeriva, rel = w.servicio.relacion;
  const bloques: BloqueA[] = [];
  const ctl = (dir: 'A' | 'B') => c.controles.find(x => x.nombre === `Deriva de servicio, viento ${dir}`);
  for (const dir of ['A', 'B'] as const) {
    const d = w[dir], ex = c.cirsoc?.exo?.[dir];
    const SJ = (dir === 'A' ? c.cirsoc!.corr.rotoA?.SJ : c.cirsoc!.corr.rotoB?.SJ) ?? 0;
    const k = ctl(dir);
    const pasos: PasoA[] = [];
    if (ex) {
      const u = ex.r.u[ex.r.u.length - 1];
      pasos.push(paso('Corrimiento de la azotea con el exo (viento de cálculo)', 'u<sub>azotea</sub> (torre de tabiques + exo, capítulo 11)', 'del modelo de la torre con el exo', u, 'm', 4, null));
      pasos.push(paso('Con el viento de servicio', 'u<sub>s</sub> = u · (V<sub>a</sub>/V)²', `${nA(u, 4)} · ${nA(rel, 4)}`, u * rel, 'm', 4, k?.guia ?? null));
      pasos.push(paso('Límite', `h/${lim}`, `${nA(ex.h, 2)} / ${lim}`, ex.h / lim, 'm', 4, null, 'CIRSOC 102-25, C B.4.2'));
    } else {
      // la ménsula empotrada en PB: curvatura M/(E·J) integrada dos veces (trapecios), como la app
      const pts = [{ z: 0, M: d.MPB }, ...d.niveles.map(n => ({ z: n.z, M: n.M }))].sort((a, b) => a.z - b.z);
      let th = 0, dd = 0;
      const filas: (string | number)[][] = [[ 'PB', 0, d.MPB, 0, 0 ]];
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i], dz = b.z - a.z;
        const th1 = th + ((a.M + b.M) / 2 / (E * SJ)) * dz;
        dd += ((th + th1) / 2) * dz; th = th1;
        filas.push([d.niveles.find(n => n.z === b.z)?.nivel ?? '', b.z, b.M, th, dd * rel]);
      }
      const H = pts[pts.length - 1]?.z ?? 0;
      // por otro camino: fuerzas puntuales en una ménsula, δ = Σ F z² (3H − z) / 6EJ
      const exacta = d.niveles.reduce((s, n) => s + (n.W * n.z ** 2 * (3 * H - n.z)) / (6 * E * SJ), 0);
      pasos.push(
        paso('Rigidez de la ménsula', 'E<sub>c</sub> · ΣJ', `${nA(E, 0)} · ${nA(SJ, 3)}`, E * SJ, 't·m²', 0, null, 'CIRSOC 201-25, 19.2.2.1; ΣJ de la rototraslación'),
        paso('Corrimiento de la azotea (viento de cálculo)', 'δ = ∬ M/(E·J) dz (trapecios entre niveles)', 'la tabla de abajo', dd, 'm', 4, null),
        paso('Por otro camino: fuerzas puntuales', 'δ = Σ W<sub>i</sub> z<sub>i</sub>² (3H − z<sub>i</sub>) / (6 E J)', `${d.niveles.length} fuerzas, H = ${nA(H, 2)} m`, exacta, 'm', 4, null, undefined, `diferencia con los trapecios: ${nA(((dd - exacta) / (exacta || 1)) * 100, 2)} %`),
        paso('Con el viento de servicio', 'δ<sub>s</sub> = δ · (V<sub>a</sub>/V)²', `${nA(dd, 4)} · ${nA(rel, 4)}`, dd * rel, 'm', 4, k?.guia ?? null),
        paso('Límite', `h/${lim}`, `${nA(H, 2)} / ${lim}`, H / lim, 'm', 4, null, 'CIRSOC 102-25, C B.4.2 (1/600 a 1/400)', `${dd * rel <= H / lim ? 'verifica' : 'no verifica'} en la azotea; cada piso: Δδ/Δz ≤ 1/${lim} (${k?.nota ?? ''})`),
      );
      bloques.push(bloque(`Viento ${dir}`, pasos, [{ titulo: `Viento ${dir}: ménsula (servicio en la última columna)`, cab: ['Nivel', 'z (m)', 'M (tm)', 'θ (rad)', 'δ<sub>s</sub> (m)'], filas, dec: [0, 2, 1, 6, 4] }]));
      continue;
    }
    bloques.push(bloque(`Viento ${dir}`, pasos, [], k?.nota));
  }
  return { id: 'deriva', titulo: '9. Deriva de servicio', intro: `La torre como ménsula empotrada en PB con el E<sub>c</sub> del 201 (${nA(E, 0)} t/m²) y el ΣJ de cada dirección, bajo el momento del viento de cada nivel; el resultado se lleva al viento de servicio con (V<sub>a</sub>/V)².`, bloques };
}

// ---------------------------------------------------------------------------------------------------- 10 · reparto
function seccionReparto(c: Calculo, w: Viento102): SeccionA {
  const bloques: BloqueA[] = [];
  for (const dir of ['A', 'B'] as const) {
    const rg: RotoGuia | undefined = dir === 'A' ? c.cirsoc!.corr.rotoA : c.cirsoc!.corr.rotoB;
    if (!rg) continue;
    const d = w[dir], otro = w[dir === 'A' ? 'B' : 'A'];
    const Botro = otro.B, torsionOtro = 0.15 * Botro * otro.QPB;
    const SJ = rg.paralelos.reduce((s, x) => s + x.J, 0);
    const pasos: PasoA[] = [
      paso('Suma de los J paralelos', 'ΣJ = Σ J<sub>j</sub>', rg.paralelos.map(x => nA(x.J, 3)).join(' + ') || '—', SJ, 'm⁴', 3, rg.SJ),
      paso('Excentricidad', 'e = X<sub>r</sub> (eje de rigidez − eje de simetría)', `${nA(rg.e, 3)}`, rg.e, 'm', 3, rg.e),
      paso('Rigidez al giro', 'ΣJ·a² (paralelos y perpendiculares' + (rg.nucleos?.length ? ', más los núcleos cerrados por Bredt' : '') + ')', 'ver la tabla', rg.SJa2, 'm⁶', 2, null),
    ];
    const filas = rg.paralelos.map(x => {
      const parte = (e: number) => x.J / rg.SJ - (rg.SJa2 > 0 ? (e * x.J * x.a) / rg.SJa2 : 0);
      const peor = (e: number) => Math.max(parte(e + 0.15 * d.B), parte(e - 0.15 * d.B));
      const cruz = rg.SJa2 > 0 && d.QPB > 0 ? (torsionOtro / d.QPB) * Math.abs(x.J * x.a) / rg.SJa2 : 0;
      const ps = [parte(rg.e), 0.75 * peor(rg.e), 0.75 * parte(rg.e), 0.563 * peor(rg.e) + 0.563 * cruz];
      const app = partesPorCaso(rg, x.nombre, d.B, d.QPB, torsionOtro);
      return { x, ps, app };
    });
    // un ejemplo desarrollado: la pieza más rígida
    const pr = filas.reduce((a, b) => (b.x.J > a.x.J ? b : a), filas[0]);
    if (pr) {
      const x = pr.x;
      pasos.push(paso(`Ejemplo: ${x.nombre}, caso 1`, 'parte = J/ΣJ − e·J·a / ΣJa²', `${nA(x.J, 3)} / ${nA(rg.SJ, 3)} − ${nP(rg.e, 3)} · ${nA(x.J, 3)} · ${nP(x.a, 3)} / ${nA(rg.SJa2, 2)}`, pr.ps[0], '', 5, pr.app[0], 'guía de la cátedra (rototraslación); CIRSOC 102-25, Fig. 2.4-8'));
      pasos.push(paso(`Ejemplo: ${x.nombre}, caso 2`, 'parte = 0,75 · máx(parte(e ± 0,15 B))', `0,75 · máx(parte(${nA(rg.e, 3)} ± 0,15 · ${nA(d.B, 2)}))`, pr.ps[1], '', 5, pr.app[1]));
      pasos.push(paso(`Ejemplo: ${x.nombre}, caso 4`, 'parte = 0,563 · máx(parte(e ± 0,15 B)) + 0,563 · (M<sub>T,otro</sub>/Q)·|J·a|/ΣJa²', `M<sub>T,otro</sub> = 0,15 · ${nA(Botro, 2)} · ${nA(otro.QPB, 2)} = ${nA(torsionOtro, 1)} tm`, pr.ps[3], '', 5, pr.app[3]));
    }
    bloques.push(bloque(`Viento ${dir}`, pasos, [
      { titulo: `Viento ${dir}: piezas paralelas (parte del corte y del momento en PB en cada caso)`, cab: ['Pieza', 'J (m⁴)', 'a (m)', 'J/ΣJ', 'caso 1', 'caso 2', 'caso 3', 'caso 4', '¿= app?'],
        filas: filas.map(f => [f.x.nombre, f.x.J, f.x.a, f.x.J / rg.SJ, f.ps[0], f.ps[1], f.ps[2], f.ps[3], f.ps.every((v, i) => coincide(v, f.app[i])) ? '✓' : '✗']), dec: [0, 3, 3, 4, 4, 4, 4, 4, 0] },
      ...(rg.perpendiculares.length ? [{ titulo: `Viento ${dir}: piezas perpendiculares (solo giro)`, cab: ['Pieza', 'J (m⁴)', 'a (m)', 'J·a² (m⁶)'], filas: rg.perpendiculares.map(x => [x.nombre, x.J, x.a, x.J * x.a * x.a]), dec: [0, 3, 3, 2] }] : []),
      ...(rg.nucleos?.length ? [{ titulo: 'Núcleos cerrados (Bredt): rigidez a la torsión propia', cab: ['Núcleo', 'J<sub>t</sub> (m⁴)', 'A<sub>m</sub> (m²)', '∮ds/t'], filas: rg.nucleos.map(n => [n.nombre, n.Jt, n.Am, n.dsT]), dec: [0, 3, 2, 2] }] : []),
    ]));
  }
  return { id: 'reparto', titulo: '10. Reparto del viento entre las piezas (rototraslación)', intro: 'Cada pieza paralela al viento toma la parte J/ΣJ (traslación) más o menos la del giro, e·J·a/ΣJa², con a la distancia al eje de rigidez. Con los cuatro casos de carga del 102-25.', bloques };
}

// ---------------------------------------------------------------------------------------------------- 11 · exo
function seccionExo(p: Proyecto, c: Calculo, w: Viento102, nBarras: number): SeccionA {
  const ex = c.cirsoc!.exo!;
  const bloques: BloqueA[] = [];
  const edc = new ExoDeCalculo(p, c, 'cirsoc');
  for (const dir of ['A', 'B'] as const) {
    const x: ExoDireccion = ex[dir], r = x.r;
    const fM = Math.abs(r.Msin[0]) > 1e-9 ? Math.abs(r.Mtab[0] / r.Msin[0]) : 1, fV = Math.abs(r.Vsin[0]) > 1e-9 ? Math.abs(r.Vtab[0] / r.Vsin[0]) : 1;
    const pasos: PasoA[] = [
      paso('Momento en la base sin el exo', 'M<sub>sin</sub> = Σ W<sub>i</sub> · z<sub>i</sub>', 'los tabiques solos', r.Msin[0], 'tm', 1, null),
      paso('Momento en la base de los tabiques con el exo', 'M<sub>tab</sub>', 'la torre de tabiques + exo resuelta en conjunto (mismo corrimiento en cada losa)', r.Mtab[0], 'tm', 1, null),
      paso('Parte del momento que les queda a los tabiques', 'f<sub>M</sub> = M<sub>tab</sub> / M<sub>sin</sub>', `${nA(r.Mtab[0], 1)} / ${nA(r.Msin[0], 1)}`, fM, '', 4, x.fM),
      paso('Parte del corte que les queda a los tabiques', 'f<sub>V</sub> = V<sub>tab</sub> / V<sub>sin</sub>', `${nA(r.Vtab[0], 2)} / ${nA(r.Vsin[0], 2)}`, fV, '', 4, x.fV),
      paso('Momento que toma el exo', 'fracción del momento volcador en la base', `1 − f<sub>M</sub> (aprox.)`, r.fraccionExo, '', 4, null),
      paso('Tabiques: momento en PB para el 201', 'M<sub>PB</sub> · f<sub>M</sub>', `${nA(w[dir].MPB, 1)} · ${nA(x.fM, 4)}`, w[dir].MPB * x.fM, 'tm', 1, null),
      paso('Tabiques: corte en PB para el 201', 'Q<sub>PB</sub> · f<sub>V</sub>', `${nA(w[dir].QPB, 2)} · ${nA(x.fV, 4)}`, w[dir].QPB * x.fV, 't', 2, null),
    ];
    const tablas: TablaA[] = [];
    if (p.exo!.material !== 'hormigon') {
      let barras: Cirsoc301Barra[] = [];
      try { const d = edc.datos(dir, p.exo!); barras = d ? edc.verif301(d) : []; } catch { barras = []; }
      const peores = [...barras].sort((a, b) => b.ratio - a.ratio).slice(0, nBarras);
      peores.forEach((b, i) => {
        const P = Math.abs(b.Pu), phiP = b.Pu < 0 ? b.phiPc : b.phiPt, q = phiP > 0 ? P / phiP : Infinity;
        const r1 = q >= 0.2 ? q + (8 / 9) * (b.Mu / b.phiMn) : q / 2 + b.Mu / b.phiMn;
        if (i < 3) pasos.push(paso(`Barra ${b.id} (${b.clase}, cara ${b.cara}), ${b.combinacion}`, q >= 0.2 ? 'P<sub>u</sub>/φP<sub>n</sub> + 8/9 · M<sub>u</sub>/φM<sub>n</sub> ≤ 1 (H1-1a)' : 'P<sub>u</sub>/(2φP<sub>n</sub>) + M<sub>u</sub>/φM<sub>n</sub> ≤ 1 (H1-1b)',
          q >= 0.2 ? `${nA(P, 2)} / ${nA(phiP, 2)} + 8/9 · ${nA(b.Mu, 3)} / ${nA(b.phiMn, 3)}` : `${nA(P, 2)} / (2 · ${nA(phiP, 2)}) + ${nA(b.Mu, 3)} / ${nA(b.phiMn, 3)}`, r1, '', 3, null, 'CIRSOC 301, cap. H',
          `la app da ${nA(b.ratio, 3)} con la combinación que manda (M<sub>u</sub> es el mayor de las combinaciones: la cuenta de acá es una cota)${b.ratio <= 1 ? '' : ' → no verifica'}`));
      });
      tablas.push({ titulo: `Viento ${dir}: las ${peores.length} barras más cargadas (CIRSOC 301/302) de ${barras.length}`, cab: ['Barra', 'cara', 'clase', 'combinación', 'P<sub>u</sub> (t)', 'M<sub>u</sub> (tm)', 'φP<sub>c</sub> (t)', 'φP<sub>t</sub> (t)', 'φM<sub>n</sub> (tm)', 'λ<sub>c</sub>', 'pared', 'ec.', 'relación'],
        filas: peores.map(b => [b.id, b.cara, b.clase, b.combinacion, b.Pu, b.Mu, b.phiPc, b.phiPt, b.phiMn, b.lambdaC, b.pared, b.ecuacion, b.ratio]), dec: [0, 0, 0, 0, 2, 3, 2, 2, 3, 3, 0, 0, 3],
        nota: 'P<sub>u</sub> negativa: compresión. φP<sub>c</sub> = 0,85 F<sub>cr</sub> A con F<sub>cr</sub> = 0,658<sup>λc²</sup> F<sub>y</sub> (λ<sub>c</sub> ≤ 1,5) o 0,877/λ<sub>c</sub>² F<sub>y</sub>; φP<sub>t</sub> = 0,9 F<sub>y</sub> A; φM<sub>n</sub> = 0,9 M<sub>n</sub>.' });
    }
    tablas.push({ titulo: `Viento ${dir}: tabiques y exo en altura`, cab: ['z (m)', 'u (m)', 'u sin exo (m)', 'W tabiques (t)', 'W exo (t)', 'V tabiques (t)', 'M tabiques (tm)'],
      filas: r.zs.slice(1).map((z, i) => [z - r.zs[0], r.u[i], r.uSin[i], r.Ftab[i], r.Fexo[i], r.Vtab[i + 1] ?? NaN, r.Mtab[i + 1] ?? NaN]), dec: [2, 4, 4, 2, 2, 2, 1] });
    bloques.push(bloque(`Viento ${dir}`, pasos, tablas));
  }
  return { id: 'exo', titulo: '11. Exoesqueleto', intro: 'La torre de tabiques y el exoesqueleto se resuelven juntos con el viento del 102-25 (las losas los obligan a moverse igual en cada piso). De ahí salen la parte del viento que les queda a los tabiques (para el 201) y los esfuerzos de cada barra del exo, que se verifican con el CIRSOC 301/302 con las combinaciones del 101-25.', bloques };
}

// ---------------------------------------------------------------------------------------------------- 12 · CIRSOC 201
function seccion201(p: Proyecto, c: Calculo, w: Viento102): SeccionA {
  const verif: VerifPieza201[] = c.cirsoc!.verif;
  const fc = fcDe(p.hormigon || 'H30'), b1 = beta1(fc);
  const rec = (recubrimientoMm(datos201De(p)) + 12) / 1000;
  const d1 = datos101De(p), Lq = sobrecarga(d1), Dlosa = cargaPermanenteMedia(p);
  const alt = datosAlturaDe(p);
  const porId = new Map(p.muros.map(m => [m.id, m]));
  const bloques: BloqueA[] = [bloque('Materiales y bloque de tensiones', [
    paso('Factor del bloque', 'β<sub>1</sub> = 0,85 (f′<sub>c</sub> ≤ 28 MPa); − 0,05 cada 7 MPa (≥ 0,65)', `f′<sub>c</sub> = ${nA(fc, 0)} MPa`, fc <= 28 ? 0.85 : Math.max(0.65, 0.85 - (0.05 * (fc - 28)) / 7), '', 3, b1, 'CIRSOC 201-25, Tabla 22.2.2.4.3'),
    paso('Recubrimiento al eje de las barras', 'r = R<sub>nom</sub> + Ø6 + Ø12/2', `${recubrimientoMm(datos201De(p))} + 6 + 6 mm`, rec, 'm', 3, null, 'CIRSOC 200-24, 8.3'),
    paso('Acero', 'f<sub>y</sub> (ADN 420)', '420', FY, 'MPa', 0, FY, 'CIRSOC 201-25, 20.2'),
  ], [], 'Unidades adentro de las cuentas del 201: N y mm (1 t = 9806,65 N). φ = 0,65 con ε<sub>t</sub> ≤ ε<sub>ty</sub> = 0,002, 0,90 con ε<sub>t</sub> ≥ ε<sub>ty</sub> + 0,003, lineal en el medio (Tabla 21.2.2); corte φ = 0,75 (Tabla 21.2.1).')];
  for (const v of verif) {
    const dir = v.dir, d = w[dir];
    const QPB = d.QPB * (c.cirsoc!.exo?.[dir].fV ?? 1), MPB = d.MPB * (c.cirsoc!.exo?.[dir].fM ?? 1);
    const pz = c.asig.piezas.find(x => x.nombre === v.nombre && x.dir === dir);
    if (!pz || esSoloColumnas(pz, porId)) continue;
    const muros = pz.muros.map(id => porId.get(id)).filter((m): m is Muro => !!m);
    const { partes, J } = partesDePieza(muros, dir);
    const base = verificarPieza(pz.nombre, dir, muros, 1, alt, 300).muros;
    const areaAlmas = partes.filter(x => x.h >= x.b).reduce((s, x) => s + x.A, 0) || 1;
    const pasos: PasoA[] = [
      paso(`${v.nombre}: J de la pieza`, 'J = Σ (J<sub>propio</sub> + A·d²) de sus partes', `${partes.length} partes`, J, 'm⁴', 4, null),
      paso(`${v.nombre}: momento en PB (caso 1)`, 'M = parte · M<sub>PB</sub>' + (c.cirsoc!.exo ? ' (M<sub>PB</sub> ya con f<sub>M</sub> del exo)' : ''), `${nA(v.partes[0], 5)} · ${nA(MPB, 1)}`, v.partes[0] * MPB, 'tm', 1, v.M),
      paso(`${v.nombre}: corte en PB (caso 1)`, 'V = parte · Q<sub>PB</sub>', `${nA(v.partes[0], 5)} · ${nA(QPB, 2)}`, v.partes[0] * QPB, 't', 2, v.V),
    ];
    const tablas: TablaA[] = [];
    v.muros.forEach((mv) => {
      const k = partes.findIndex(x => x.id === mv.id && Math.abs(Math.max(x.b, x.h) - mv.lw) < 1e-9);
      const pt = partes[k], b0 = base[k];
      if (!pt || !b0) return;
      const esAlma = pt.h >= pt.b;
      const D = b0.Pp + Dlosa * (b0.losaDesc / 0.7), Lm = Lq * (b0.losaDesc / 0.7);
      // la peor solicitación con la cuantía mínima: se rehace desde el nombre de la combinación
      const s = mv.peor, mt = /^(.*?) · caso (\d)( \(viento al revés\))?$/.exec(s.combinacion);
      const cb = combinaciones().find(x => x.nombre === (mt ? mt[1] : s.combinacion));
      pasos.push(paso(`${mv.id} (${mv.papel}, ${nA(mv.lw, 2)} × ${nA(mv.h, 2)} m): carga permanente`, 'D = P<sub>p</sub> + D<sub>losa</sub> · área de influencia · losas', `${nA(b0.Pp, 2)} + ${nA(Dlosa, 3)} · ${nA(b0.losaDesc / 0.7, 2)} m²`, D, 't', 2, null, 'P<sub>p</sub> = A · altura · 2,4 t/m³'));
      if (cb && mt) {
        const ci = +mt[2] - 1, sg = mt[3] ? -1 : 1;
        const f = v.partes[ci], M = f * MPB;
        const Nw = J > 0 ? (M * pt.A * pt.d) / J : 0, Mw = esAlma && J > 0 ? (M * (pt.b * pt.h ** 3) / 12) / J : 0;
        const Nu = cb.D * D + cb.L * Lm + sg * cb.W * Nw, Mu = cb.W * Mw;
        pasos.push(
          paso(`${mv.id}: momento de la pieza en la combinación que manda`, `M = parte<sub>caso ${ci + 1}</sub> · M<sub>PB</sub>`, `${nA(f, 5)} · ${nA(MPB, 1)}`, M, 'tm', 1, null, undefined, s.combinacion),
          paso(`${mv.id}: axial por el momento de la pieza`, 'N<sub>w</sub> = M · A · d / J', `${nA(M, 1)} · ${nA(pt.A, 3)} · ${nP(pt.d, 3)} / ${nA(J, 4)}`, Nw, 't', 2, null),
          ...(esAlma ? [paso(`${mv.id}: momento propio del alma`, 'M<sub>w</sub> = M · (b·h³/12) / J', `${nA(M, 1)} · (${nA(pt.b, 2)} · ${nA(pt.h, 2)}³ / 12) / ${nA(J, 4)}`, Mw, 'tm', 2, null)] : []),
          paso(`${mv.id}: N<sub>u</sub>`, `N<sub>u</sub> = ${nA(cb.D, 1)} D + ${nA(cb.L, 1)} L ${sg > 0 ? '+' : '−'} ${nA(cb.W, 1)} N<sub>w</sub>`, `${nA(cb.D, 1)} · ${nA(D, 2)} + ${nA(cb.L, 1)} · ${nA(Lm, 2)} ${sg > 0 ? '+' : '−'} ${nA(cb.W, 1)} · ${nP(Nw, 2)}`, Nu, 't', 2, s.Nu, 'CIRSOC 101-25, 2.3.2'),
          paso(`${mv.id}: M<sub>u</sub>`, `M<sub>u</sub> = ${nA(cb.W, 1)} M<sub>w</sub>`, `${nA(cb.W, 1)} · ${nA(Mw, 2)}`, Mu, 'tm', 2, s.Mu),
        );
      }
      // diagrama de interacción con la cuantía mínima
      const L = mv.lw * 1000, hh = mv.h * 1000, Ag = L * hh, As = mv.rhoMin * Ag;
      const P0 = 0.85 * fc * (Ag - As) + FY * As;
      const dg = diagrama({ lw: mv.lw, h: mv.h, rho: mv.rhoMin, rec, fc });
      const mR = momentoResistente(dg, s.Nu * N_POR_T) / N_POR_T / 1000;
      pasos.push(
        paso(`${mv.id}: compresión pura`, 'P<sub>0</sub> = 0,85 f′<sub>c</sub> (A<sub>g</sub> − A<sub>st</sub>) + f<sub>y</sub> A<sub>st</sub>', `(0,85 · ${nA(fc, 0)} · (${nA(Ag, 0)} − ${nA(As, 0)}) + 420 · ${nA(As, 0)}) / 9806,65`, P0 / N_POR_T, 't', 1, dg.P0 / N_POR_T, 'CIRSOC 201-25, 22.4.2.2'),
        paso(`${mv.id}: carga axial máxima`, 'φP<sub>n,máx</sub> = 0,80 · 0,65 · P<sub>0</sub>', `0,80 · 0,65 · ${nA(P0 / N_POR_T, 1)}`, (0.8 * 0.65 * P0) / N_POR_T, 't', 1, dg.phiPnMax / N_POR_T, 'CIRSOC 201-25, Tabla 22.4.2.1'),
        paso(`${mv.id}: momento resistente con N<sub>u</sub>`, `φM<sub>n</sub>(N<sub>u</sub>) en el diagrama con ρ<sub>mín</sub> = ${nA(mv.rhoMin * 100, 3)} %`, `N<sub>u</sub> = ${nA(s.Nu, 1)} t; bloque 0,85 f′<sub>c</sub> en a = β<sub>1</sub>c, ε<sub>cu</sub> = 0,003, 40 barras repartidas`, mR, 'tm', 2, mv.phiMn, 'CIRSOC 201-25, 22.2 y 22.4'),
        paso(`${mv.id}: uso con la cuantía mínima`, 'M<sub>u</sub> / φM<sub>n</sub> ≤ 1', Math.abs(s.Mu) < 1e-9 ? `sin momento: N<sub>u</sub> / φP<sub>n</sub>` : `${nA(Math.abs(s.Mu), 2)} / ${nA(mR, 2)}`, Math.abs(s.Mu) < 1e-9 ? (s.Nu >= 0 ? (s.Nu * N_POR_T) / dg.phiPnMax : (s.Nu * N_POR_T) / dg.phiPnMin) : mR > 0 ? Math.abs(s.Mu) / mR : Infinity, '', 3, mv.relacion, undefined,
          mv.rhoNecesaria > mv.rhoMin ? `no alcanza la mínima: hace falta ρ = ${nA(mv.rhoNecesaria * 100, 2)} % (${mv.relacionNecesaria <= 1 ? 'con ella verifica' : 'ni con el 4 % verifica'})` : 'alcanza la mínima'),
      );
      // corte en el plano
      if (mv.papel === 'alma') {
        const cr = mv.corte, sq = Math.sqrt(fc), Acv = L * hh;
        const NuC = Math.min(...mv.solicitaciones.map(x => x.Nu)), Nn = NuC * N_POR_T;
        const hw = Math.max(0.1, Math.min(porId.get(mv.id)?.zHasta ?? alt.zTop, alt.zTop) - alt.zPB), rel = hw / mv.lw;
        // αc: 11.5.4.3 según hw/lw; con tracción axial neta, 11.5.4.4
        const ac = Nn < 0 ? Math.max(0, 0.17 * (1 + Nn / (3.5 * Acv))) : rel <= 1.5 ? 0.25 : rel >= 2 ? 0.17 : 0.25 - ((rel - 1.5) / 0.5) * 0.08;
        const Vc = ac * sq * Acv, VnMax = 0.66 * sq * Acv, Vs = mv.rhoH * FY * Acv;
        const phiVn = PHI_CORTE * Math.min(Vc + Vs, VnMax);
        pasos.push(
          paso(`${mv.id}: α<sub>c</sub>`, Nn < 0 ? 'α<sub>c</sub> = 0,17 (1 + N<sub>u</sub> / 3,5 A<sub>g</sub>) ≥ 0 (tracción axial neta)' : 'α<sub>c</sub> = 0,25 con h<sub>w</sub>/ℓ<sub>w</sub> ≤ 1,5; 0,17 con h<sub>w</sub>/ℓ<sub>w</sub> ≥ 2; lineal en el medio',
            Nn < 0 ? `N<sub>u</sub> = ${nA(NuC, 1)} t` : `h<sub>w</sub>/ℓ<sub>w</sub> = ${nA(hw, 2)} / ${nA(mv.lw, 2)} = ${nA(rel, 2)}`, ac, '', 3, cr.alfaC, Nn < 0 ? 'CIRSOC 201-25, 11.5.4.4' : 'CIRSOC 201-25, 11.5.4.3'),
          paso(`${mv.id}: V<sub>c</sub>`, 'V<sub>c</sub> = α<sub>c</sub> √f′<sub>c</sub> A<sub>cv</sub>, A<sub>cv</sub> = h · ℓ<sub>w</sub>', `${nA(ac, 3)} · √${nA(fc, 0)} · ${nA(hh, 0)} · ${nA(L, 0)} / 9806,65`, Vc / N_POR_T, 't', 1, cr.Vc, 'CIRSOC 201-25, 11.5.4.3'),
          paso(`${mv.id}: resistencia al corte`, 'φV<sub>n</sub> = 0,75 · mín(V<sub>c</sub> + ρ<sub>t</sub> f<sub>y</sub> A<sub>cv</sub>; 0,66 √f′<sub>c</sub> A<sub>cv</sub>)', `0,75 · mín(${nA(Vc / N_POR_T, 1)} + ${nA(Vs / N_POR_T, 1)}; ${nA(VnMax / N_POR_T, 1)}) (ρ<sub>t</sub> = ${nA(mv.rhoH * 100, 3)} %)`, phiVn / N_POR_T, 't', 1, cr.phiVn, 'CIRSOC 201-25, 11.5.4', `V<sub>u</sub> = ${nA(cr.Vu, 1)} t → ${cr.verifica ? 'verifica' : 'no verifica'}`),
        );
      }
    });
    tablas.push({ titulo: `${v.nombre} (viento ${dir}): resumen por muro`, cab: ['Muro', 'papel', 'ℓ<sub>w</sub> (m)', 'h (m)', 'peor combinación', 'N<sub>u</sub> (t)', 'M<sub>u</sub> (tm)', 'φM<sub>n</sub> (tm)', 'uso ρ mín', 'ρ necesaria', 'V<sub>u</sub> / φV<sub>n</sub>'],
      filas: v.muros.map(m => [m.id, m.papel, m.lw, m.h, m.peor.combinacion, m.peor.Nu, m.peor.Mu, m.phiMn, m.relacion, `${nA(m.rhoNecesaria * 100, 2)} %`, m.papel === 'alma' && m.corte.phiVn > 0 ? m.corte.Vu / m.corte.phiVn : '—']), dec: [0, 0, 2, 2, 0, 1, 2, 2, 3, 0, 3] });
    void areaAlmas;
    bloques.push(bloque(`${v.nombre}, viento ${dir} · ${v.verifica ? 'verifica' : 'no verifica'}`, pasos, tablas));
  }
  return { id: 'cirsoc201', titulo: `${c.cirsoc!.exo ? 12 : 11}. Tabiques: CIRSOC 201-25, muro por muro`, intro: 'Cada pieza se verifica en PB como la guía: las almas a flexocompresión con su parte del momento y el corte, las alas con la fuerza del par. Todas las combinaciones del 101-25 por los cuatro casos de viento y los dos sentidos; se busca la cuantía vertical mínima con la que todas quedan dentro del diagrama de interacción.', bloques };
}
