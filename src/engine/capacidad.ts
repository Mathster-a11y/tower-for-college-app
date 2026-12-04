/**
 * Margen de capacidad de la torre con el método CIRSOC: ¿cuánto más viento soporta la torre tal como está diseñada
 * (las piezas, sus espesores y el exoesqueleto) antes de que algún control deje de verificar?
 *
 * Se multiplica el viento del CIRSOC 102-25 por un factor λ (todas las presiones, y con ellas las fuerzas por nivel,
 * el corte, los momentos, los casos de carga, el viento de servicio y la carga mínima; la ráfaga G o Gf no cambia,
 * porque depende de la forma y de la frecuencia de la torre, no del valor del viento) y se vuelve a calcular todo:
 * los mismos controles que la lista del Resumen, con el exoesqueleto y sus barras (CIRSOC 301/302). Las cargas
 * gravitatorias (D, L y el peso propio) quedan como están: son las del destino del edificio.
 *
 *  - λ máx: el mayor factor con el que todos los controles que hoy verifican siguen verificando.
 *    λ máx = 1,20 → la torre cumple lo pedido y soporta un 20 % más de viento.
 *    λ máx < 1 → hoy no cumple; λ máx dice qué parte del viento del reglamento soporta.
 *  - Por control: el λ con el que cada uno deja de verificar (el que manda es el más chico).
 *
 * La relación no es lineal (el peso propio no crece con el viento, la armadura pasa de la mínima a la necesaria, la
 * resultante puede salir del núcleo central de la platea), por eso se recalcula en lugar de dividir por el uso.
 */
import { calcularProyecto, type Calculo } from './calculoProyecto';
import { ExoDeCalculo } from './exoDeCalculo';
import type { Proyecto } from './modelo';
import type { Control } from './verificaciones';

/** el cálculo completo con el método CIRSOC, con los controles del exoesqueleto (como el worker del cálculo) */
export function calcularCirsocCompleto(p0: Proyecto, factorViento = 1): Calculo {
  const p: Proyecto = { ...p0, calculo: { ...(p0.calculo ?? {}), metodo: 'cirsoc' }, cirsoc102: { ...(p0.cirsoc102 ?? {}), factorViento } } as Proyecto;
  const c = calcularProyecto(p);
  const extra = new ExoDeCalculo(p, c, 'cirsoc').controles();
  return extra.length ? { ...c, controles: [...c.controles, ...extra] } : c;
}

/** un control falla si «no verifica»; las «atención» (por ejemplo, la cuantía necesaria mayor que la mínima) no */
const falla = (c: Control) => c.estado === 'no verifica';
const clave = (c: Control) => `${c.grupo} · ${c.nombre}`;

export interface CapacidadControl {
  clave: string; grupo: string; nombre: string; fuente: string;
  /** estado con el viento del reglamento (λ = 1) */
  estado1: Control['estado'];
  /** el mayor λ de la búsqueda con el que verifica (∞: verifica con todos los que se probaron; 0: no verifica nunca) */
  lambda: number;
  /** verdadero si el control deja de verificar entre dos λ de la búsqueda (si no, está fuera del rango probado) */
  acotado: boolean;
}
export interface Capacidad {
  /** el mayor λ con el que todos los controles que verifican con λ = 1 siguen verificando (afinado por bisección) */
  lambdaMax: number;
  /** los controles que no verifican ya con λ = 1 (λ máx es entonces < 1, salvo que no dependan del viento) */
  fallanYa: string[];
  /** los que no verifican ni con el viento más chico del barrido: no dependen del viento y no cuentan para λ máx */
  sinViento: string[];
  /** el control que deja de verificar primero */
  limitante: CapacidadControl | null;
  controles: CapacidadControl[];
  /** λ probados y cuántos controles fallan con cada uno */
  barrido: { lambda: number; fallan: number }[];
  /** límite superior de la búsqueda (si λ máx llega, la torre aguanta al menos eso) */
  tope: number;
  evaluaciones: number;
}

export interface OpcionesCapacidad {
  /** límite de la búsqueda (por defecto 4: cuatro veces el viento del reglamento) */
  tope?: number;
  /** aviso de avance (para la interfaz): evaluaciones hechas y previstas */
  avance?: (hechas: number, total: number) => void | Promise<void>;
}

/** los λ del barrido: finos cerca de 1 (cada 0,05 entre 0,5 y 2), más gruesos lejos */
export function lambdasBarrido(tope = 4): number[] {
  const xs = new Set<number>();
  for (let x = 0.1; x < 0.5 - 1e-9; x += 0.1) xs.add(+x.toFixed(2));
  for (let x = 0.5; x <= Math.min(2, tope) + 1e-9; x += 0.05) xs.add(+x.toFixed(2));
  for (let x = 2.1; x <= Math.min(3, tope) + 1e-9; x += 0.1) xs.add(+x.toFixed(2));
  for (let x = 3.25; x <= tope + 1e-9; x += 0.25) xs.add(+x.toFixed(2));
  return [...xs].sort((a, b) => a - b);
}

/**
 * Busca el margen de capacidad: un barrido de λ (todos los controles) y una bisección del λ máx global.
 * Es asíncrona para que la interfaz pueda mostrar el avance entre cálculo y cálculo.
 */
export async function margenCapacidad(p: Proyecto, op: OpcionesCapacidad = {}): Promise<Capacidad> {
  const tope = op.tope ?? 4;
  const lambdas = lambdasBarrido(tope);
  const total = lambdas.length + 8;
  let hechas = 0;
  const memo = new Map<number, Map<string, Control>>();
  const evaluar = async (l: number) => {
    const k = +l.toFixed(4);
    if (memo.has(k)) return memo.get(k)!;
    const c = calcularCirsocCompleto(p, k);
    const m = new Map(c.controles.map(x => [clave(x), x] as const));
    memo.set(k, m);
    hechas++;
    await op.avance?.(hechas, total);
    return m;
  };
  const base = await evaluar(1);
  const fallanYa = [...base.values()].filter(falla).map(clave);
  // el barrido: cada control, el mayor λ con el que verifica antes de fallar por primera vez al subir
  const res = new Map<string, Map<number, boolean>>();
  const barrido: Capacidad['barrido'] = [];
  for (const l of lambdas) {
    const m = await evaluar(l);
    barrido.push({ lambda: l, fallan: [...m.values()].filter(falla).length });
    for (const [k, x] of m) { if (!res.has(k)) res.set(k, new Map()); res.get(k)!.set(l, !falla(x)); }
  }
  const controles: CapacidadControl[] = [...base.values()].map(x => {
    const k = clave(x), r = res.get(k) ?? new Map<number, boolean>();
    let lambda = 0, acotado = false;
    if (!falla(x)) {
      // desde λ = 1 hacia arriba: el último que verifica antes del primero que falla
      lambda = Infinity;
      let ant = 1;
      for (const l of lambdas.filter(v => v > 1)) { if (r.get(l) === false) { lambda = ant; acotado = true; break; } ant = l; }
    } else {
      // ya falla: el mayor λ < 1 con el que verifica
      const ok = lambdas.filter(v => v < 1 && r.get(v) === true);
      lambda = ok.length ? Math.max(...ok) : 0;
      acotado = ok.length > 0;
    }
    return { clave: k, grupo: x.grupo, nombre: x.nombre, fuente: x.fuente, estado1: x.estado, lambda, acotado };
  }).sort((a, b) => a.lambda - b.lambda);
  // los que fallan también con el viento más chico del barrido no dependen del viento (f'c mínimo, un dato que falta…):
  // no cuentan para λ máx (se informan aparte)
  const minimo = await evaluar(lambdas[0]);
  const fijos = fallanYa.filter(k => { const x = minimo.get(k); return !x || falla(x); });
  const okEn = async (l: number) => [...(await evaluar(l)).values()].every(x => fijos.includes(clave(x)) || !falla(x));
  let lambdaMax: number;
  if (await okEn(1)) {
    let lo = 1, hi = Infinity;
    for (const l of lambdas.filter(v => v > 1)) { if (await okEn(l)) lo = l; else { hi = l; break; } }
    if (isFinite(hi)) for (let i = 0; i < 6; i++) { const mid = (lo + hi) / 2; if (await okEn(mid)) lo = mid; else hi = mid; }
    lambdaMax = isFinite(hi) ? lo : tope;
  } else {
    // ya no cumple: el mayor λ < 1 con el que verifica todo lo que depende del viento
    let lo = 0, hi = 1;
    const ok: number[] = [];
    for (const l of lambdas.filter(v => v < 1)) if (await okEn(l)) ok.push(l);
    if (ok.length) { lo = Math.max(...ok); hi = lambdas.find(v => v > lo) ?? 1; for (let i = 0; i < 6; i++) { const mid = (lo + hi) / 2; if (await okEn(mid)) lo = mid; else hi = mid; } }
    lambdaMax = lo;
  }
  const candidatos = controles.filter(x => !fijos.includes(x.clave) && x.acotado);
  const limitante = candidatos.length ? candidatos.reduce((a, b) => (b.lambda < a.lambda ? b : a)) : null;
  return { lambdaMax, fallanYa, sinViento: fijos, limitante, controles, barrido, tope, evaluaciones: memo.size };
}
