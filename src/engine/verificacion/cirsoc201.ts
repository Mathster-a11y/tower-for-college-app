/**
 * Verificación de tabiques según CIRSOC 201-25 (Reglamento Argentino de Estructuras de Hormigón), por resistencia.
 * Capa «verificación» de los métodos CIRSOC y FEM (plan de trabajo, etapa 4; pasada del 201-2005 al 201-25 el 05/12,
 * pedido del usuario).
 *
 *  - Materiales: f'c del hormigón (H-30 → 30 MPa), acero ADN 420 (fy = 420 MPa, Es = 200.000 MPa), εcu = 0,003.
 *  - Bloque de tensiones (22.2.2.4): 0,85 f'c en a = β1·c; β1 (Tabla 22.2.2.4.3) = 0,85 hasta 28 MPa y 0,05 menos
 *    cada 7 MPa (≥ 0,65).
 *  - φ (Tabla 21.2.2, εty = 0,002 para fy = 420 MPa, 21.2.2.1): 0,65 controlada por compresión (εt ≤ εty), 0,90 por
 *    tracción (εt ≥ εty + 0,003), lineal entre medio; corte 0,75 (Tabla 21.2.1). Carga axial máxima (Tabla 22.4.2.1):
 *    Pn,máx = 0,80 Po, Po = 0,85 f'c (Ag − Ast) + fy Ast.
 *  - Corte en el plano del tabique (11.5.4): Vn = (αc √f'c + ρt fy) Acv, Acv = h·lw; αc = 0,25 con hw/lw ≤ 1,5, 0,17
 *    con hw/lw ≥ 2 y lineal entre medio; con tracción axial neta, αc = 0,17 (1 + Nu / 3,5 Ag) ≥ 0 (11.5.4.4);
 *    Vn ≤ 0,66 √f'c Acv (11.5.4.2).
 *  - Cuantías mínimas (11.6): con Vu ≤ 0,04 φ αc λ √f'c Acv (así lo dice el texto del reglamento), Tabla 11.6.1:
 *    vertical 0,0012 y horizontal 0,0020 (barras ≤ Ø16, fy ≥ 420); si no, 11.6.2: horizontal ≥ 0,0025 y vertical
 *    ≥ 0,0025 + 0,5 (2,5 − hw/lw)(ρt − 0,0025) ≥ 0,0025 (sin pasar de la horizontal que pide la resistencia).
 *  - Método simplificado (11.5.3.1, verificación simple): φPn = 0,55 φ f'c Ag [1 − (k lc / 32 h)²], con φ = 0,65.
 *
 * Unidades de entrada y salida: m, t, tm (como el resto de la app). Adentro: N y mm.
 */

export const FY = 420, ES = 200_000, ECU = 0.003, EY = FY / ES;
export const N_POR_T = 9806.65;
export const fcDe = (hormigon: string) => parseFloat(hormigon.replace(/[^\d.]/g, '')) || 30;
/** módulo de elasticidad del hormigón, CIRSOC 201-25 art. 19.2.2.1: Ec = 4700·√f′c (f′c en MPa), en t/m² */
export const moduloEc201 = (fc: number) => 4700 * Math.sqrt(fc) * (1e6 / 9806.65);
/** Tabla 22.2.2.4.3 */
export const beta1 = (fc: number) => (fc <= 28 ? 0.85 : Math.max(0.65, 0.85 - (0.05 * (fc - 28)) / 7));
/** Tabla 21.2.2: φ según la deformación neta de tracción del acero más traccionado */
/** εty: para barras conformadas de fy = 420 MPa se permite 0,002 (21.2.2.1); controlada por tracción desde εty + 0,003 */
export const ET_COMPRESION = 0.002;
export const phiFlexo = (et: number) => (et <= ET_COMPRESION ? 0.65 : et >= 0.005 ? 0.9 : 0.65 + ((et - ET_COMPRESION) / (0.005 - ET_COMPRESION)) * 0.25);
export const PHI_CORTE = 0.75;

export interface Seccion {
  /** largo del tabique (m), espesor (m), cuantía vertical total (As / Ag), recubrimiento al eje de las barras (m) */
  lw: number; h: number; rho: number; rec: number; fc: number;
}
export interface PuntoNM { c: number; Pn: number; Mn: number; phi: number; phiPn: number; phiMn: number; et: number }

/** punto del diagrama para una profundidad del eje neutro c (mm); armadura repartida en «nb» barras a lo largo de lw */
function punto(s: Seccion, c: number, nb = 40): PuntoNM {
  const L = s.lw * 1000, h = s.h * 1000, d1 = s.rec * 1000, fc = s.fc, b1 = beta1(fc);
  const As = s.rho * L * h, Asi = As / nb;
  const a = Math.min(b1 * c, L);
  let Pn = 0.85 * fc * a * h, Mn = 0.85 * fc * a * h * (L / 2 - a / 2), et = 0;
  for (let k = 0; k < nb; k++) {
    const y = d1 + ((L - 2 * d1) * k) / (nb - 1);                       // desde la fibra más comprimida
    const es = c > 0 ? (ECU * (c - y)) / c : -1;                          // + compresión
    let fs = Math.max(-FY, Math.min(FY, es * ES));
    if (y < a && fs > 0) fs -= 0.85 * fc;                                  // la barra ocupa hormigón comprimido
    Pn += fs * Asi; Mn += fs * Asi * (L / 2 - y);
    if (k === nb - 1) et = -es;                                            // deformación de tracción del acero extremo
  }
  const phi = phiFlexo(et);
  return { c, Pn, Mn, phi, phiPn: phi * Pn, phiMn: phi * Mn, et };
}

export interface Diagrama { puntos: PuntoNM[]; phiPnMax: number; phiPnMin: number; P0: number }
/**
 * diagrama de interacción φPn–φMn en el plano del tabique (sección rectangular simétrica: se da la rama Mn ≥ 0).
 * Los puntos van en el orden de la curva: tracción pura y después el eje neutro c creciendo (en la transición de φ
 * de 0,90 a 0,65, φPn puede bajar al crecer c: ordenarlos por φPn juntaría puntos que no son vecinos).
 */
export function diagrama(s: Seccion): Diagrama {
  const L = s.lw * 1000, h = s.h * 1000, Ag = L * h, As = s.rho * Ag;
  const P0 = 0.85 * s.fc * (Ag - As) + FY * As;
  const phiPnMax = 0.8 * 0.65 * P0;                                          // (10-2)
  const phiPnMin = -0.9 * FY * As;                                           // tracción pura
  const puntos: PuntoNM[] = [];
  for (let i = 1; i <= 120; i++) puntos.push(punto(s, (L * 1.6 * i) / 120));
  puntos.forEach(q => { if (q.phiPn > phiPnMax) { q.phiPn = phiPnMax; } });
  puntos.unshift({ c: 0, Pn: -FY * As, Mn: 0, phi: 0.9, phiPn: phiPnMin, phiMn: 0, et: Infinity });
  return { puntos, phiPnMax, phiPnMin, P0 };
}
/** φMn (N·mm) que resiste la sección con la carga axial φPn = Pu (N): el mayor de los tramos de la curva que cruzan Pu; 0 si Pu está fuera del diagrama */
export function momentoResistente(dg: Diagrama, Pu: number): number {
  if (Pu > dg.phiPnMax + 1e-6 || Pu < dg.phiPnMin - 1e-6) return 0;
  let mejor = 0;
  for (let i = 0; i + 1 < dg.puntos.length; i++) {
    const p = dg.puntos[i], q = dg.puntos[i + 1];
    if ((p.phiPn - Pu) * (q.phiPn - Pu) > 0 || p.phiPn === q.phiPn) continue;
    const t = (Pu - p.phiPn) / (q.phiPn - p.phiPn);
    mejor = Math.max(mejor, p.phiMn + t * (q.phiMn - p.phiMn));
  }
  return mejor;
}

// ---------------------------------------------------------------------------------------------------- corte
export interface Corte { Vu: number; d: number; Vc: number; VnMax: number; phiVc: number; rhoT: number; Vs: number; phiVn: number; verifica: boolean; necesitaArmaduraCorte: boolean;
  /** αc (11.5.4.3 o 11.5.4.4) y Acv = h·lw (m²) */
  alfaC: number; Acv: number }
/** αc de 11.5.4.3 (según hw/lw) o, con tracción axial neta, de 11.5.4.4 (Nu en N, Ag en mm²; Nu + compresión) */
export function alfaC(hw: number, lw: number, Nu: number, Ag: number): number {
  if (Nu < 0) return Math.max(0, 0.17 * (1 + Nu / (3.5 * Ag)));
  const r = hw / lw;
  return r <= 1.5 ? 0.25 : r >= 2 ? 0.17 : 0.25 - ((r - 1.5) / 0.5) * 0.08;
}
/**
 * 11.5.4: Vu y Nu en t (Nu + compresión), lw, h, hw en m, ρt cuantía horizontal colocada. Vc = αc √f'c Acv (la parte del
 * hormigón de 11.5.4.3), Vs = ρt fy Acv, Vn ≤ 0,66 √f'c Acv. «d» queda como lw (el 201-25 usa Acv = h·lw).
 */
export function corteTabique(Vu: number, Nu: number, lw: number, h: number, rhoT: number, fc: number, hw: number): Corte {
  const L = lw * 1000, hh = h * 1000, Acv = L * hh, sq = Math.sqrt(fc);
  const V = Math.abs(Vu) * N_POR_T, N = Nu * N_POR_T;
  const ac = alfaC(hw, lw, N, Acv);
  const Vc = ac * sq * Acv, Vs = rhoT * FY * Acv, VnMax = 0.66 * sq * Acv;
  const phiVn = PHI_CORTE * Math.min(Vc + Vs, VnMax);
  return { Vu: Math.abs(Vu), d: lw, Vc: Vc / N_POR_T, VnMax: VnMax / N_POR_T, phiVc: (PHI_CORTE * Vc) / N_POR_T, rhoT, Vs: Vs / N_POR_T, phiVn: phiVn / N_POR_T, verifica: V <= phiVn,
    // 11.6.1: el límite para las cuantías de la Tabla 11.6.1 (0,04 φ αc λ √f'c Acv, como el texto del reglamento; λ = 1)
    necesitaArmaduraCorte: V > 0.04 * PHI_CORTE * ac * sq * Acv, alfaC: ac, Acv: Acv / 1e6 };
}

// ---------------------------------------------------------------------------------------------------- dinteles
export interface CorteDintel201 {
  Vu: number; d: number; Vc: number; phiVc: number; VnMax: number; phiVnMax: number;
  /** estribos (cm²/m, las dos ramas): los necesarios por corte y el mínimo (Tabla 9.6.3.4), que siempre se colocan */
  AvsNec: number; AvsMin: number; Avs: number;
  /** luz libre / alto ≤ 4: proporciones de viga de gran altura (9.9.1.1 a; como referencia: el dintel no está cargado en una cara) */
  granAltura: boolean;
  verifica: boolean;
}
/**
 * Dintel (viga de acople entre dos tramos de tabique) por resistencia, CIRSOC 201-25: Vu (t) mayorado, b espesor (m),
 * hd alto del dintel (m), ln luz libre (ancho de la abertura, m). d = 0,9 hd. Con los estribos mínimos siempre
 * colocados (Av ≥ Av,min, Tabla 9.6.3.4: el mayor de 0,062 √f'c bw/fyt y 0,35 bw/fyt), Vc = 0,17 √f'c bw d (Tabla
 * 22.5.5.1 a, Nu = 0); Vs = Av fy d / s; Vu ≤ φ (Vc + 0,66 √f'c bw d) (22.5.1.2); φ = 0,75.
 */
export function corteDintel201(Vu: number, b: number, hd: number, ln: number, fc: number): CorteDintel201 {
  const bb = b * 1000, d = 0.9 * hd * 1000, sq = Math.sqrt(fc), V = Math.abs(Vu) * N_POR_T;
  const Vc = 0.17 * sq * bb * d, VnMax = Vc + 0.66 * sq * bb * d;
  const Vs = Math.max(0, V / PHI_CORTE - Vc);
  const AvsNec = (Vs / (FY * d)) * 10;                                                        // mm²/mm → cm²/m
  const AvsMin = Math.max(0.062 * sq * bb / FY, (0.35 * bb) / FY) * 10;
  return { Vu: Math.abs(Vu), d: d / 1000, Vc: Vc / N_POR_T, phiVc: (PHI_CORTE * Vc) / N_POR_T, VnMax: VnMax / N_POR_T, phiVnMax: (PHI_CORTE * VnMax) / N_POR_T,
    AvsNec, AvsMin, Avs: Math.max(AvsNec, AvsMin), granAltura: hd > 0 && ln / hd <= 4, verifica: hd > 0 && V <= PHI_CORTE * VnMax };
}

// ---------------------------------------------------------------------------------------------------- cuantías
/**
 * 11.6: cuantías mínimas. Sin corte alto (11.6.1, Tabla 11.6.1): vertical 0,0012 y horizontal 0,0020. Con corte alto
 * (11.6.2): horizontal 0,0025 y vertical 0,0025 + 0,5 (2,5 − hw/lw)(ρt − 0,0025) ≥ 0,0025, con la horizontal colocada
 * ρt, sin pasar de la horizontal que pide la resistencia (ρtNec, 11.5.4.3).
 */
export function cuantiasMinimas(corteAlto: boolean, hw: number, lw: number, rhoT = 0.0025, rhoTNec = 0): { rhoV: number; rhoH: number } {
  if (!corteAlto) return { rhoV: 0.0012, rhoH: 0.002 };
  const f = 0.0025 + 0.5 * (2.5 - hw / lw) * (rhoT - 0.0025);
  return { rhoV: Math.max(0.0025, Math.min(f, Math.max(0.0025, rhoTNec))), rhoH: 0.0025 };
}

/** horizontal que pide la resistencia (11.5.4.3): ρt = (Vu/φ − Vc) / (fy Acv), Vu y Vc en t */
export const rhoTNecesaria = (Vu: number, Vc: number, lw: number, h: number) => ((Vu / PHI_CORTE - Vc) * N_POR_T) / (lw * 1000 * h * 1000 * FY);

/**
 * cuantía horizontal por corte: la mínima, o la que da Vs = Vu/φ − Vc (con Vs = ρt·fy·Acv), redondeada hacia arriba
 * de a 0,0005 desde la mínima; no pasa de 0,02. Vu y Vc en t.
 */
export function rhoHorizontal(Vu: number, Vc: number, lw: number, h: number, rhoMin: number, fc: number): number {
  const Acv = lw * 1000 * h * 1000;
  if ((Vu * N_POR_T) / PHI_CORTE > 0.66 * Math.sqrt(fc) * Acv) return Math.max(rhoMin, 0.02);   // ni con armadura: la sección no alcanza
  const nec = rhoTNecesaria(Vu, Vc, lw, h);
  if (!(nec > rhoMin)) return rhoMin;
  const pasos = Math.ceil((nec - rhoMin) / 0.0005 - 1e-9);
  return Math.min(0.02, Math.round((rhoMin + pasos * 0.0005) * 1e6) / 1e6);
}

// ---------------------------------------------------------------------------------------------------- empírico
/** 11.5.3.1 (método simplificado): resistencia axial de diseño (t) de un tabique macizo; lc altura libre (m), k factor de longitud efectiva (Tabla 11.5.3.2) */
export function axialEmpirico(lw: number, h: number, lc: number, fc: number, k = 0.8): number {
  const Ag = lw * 1000 * h * 1000;
  return (0.55 * 0.65 * fc * Ag * (1 - ((k * lc) / (32 * h)) ** 2)) / N_POR_T;
}

// ---------------------------------------------------------------------------------------------------- verificación de un muro
/** búsqueda de la cuantía necesaria: bisección (por defecto) o lineal, de a un escalón (para comparar en las pruebas) */
export const BUSQUEDA_CUANTIA = { lineal: false };
export interface Solicitacion { combinacion: string; Nu: number; Mu: number; Vu: number }
export interface VerifMuro201 {
  id: string; papel: string; lw: number; h: number;
  /** la peor solicitación para flexocompresión y su relación Mu / φMn (≤ 1 verifica) */
  peor: Solicitacion; phiMn: number; relacion: number;
  /** cuantía vertical: la mínima y la necesaria (completa) */
  rhoMin: number; rhoNecesaria: number;
  corte: Corte; rhoH: number;
  /** simple: compresión con el método empírico y cordones de borde */
  axialEmp: number; NuMax: number; cordon: { T: number; AsBorde: number; C: number; Cadm: number };
  verifica: boolean; diagrama: Diagrama;
  /** relación de uso con la cuantía necesaria (≤ 1 si alcanzó) */
  relacionNecesaria: number;
  /** todas las solicitaciones (combinaciones × casos de viento × sentido) */
  solicitaciones: Solicitacion[];
}
/**
 * Verifica un muro (rectángulo lw × h) con sus solicitaciones mayoradas.
 *  - Completa: busca la cuantía vertical mínima (desde la de 11.6, de a 0,0005) con la que todas las combinaciones
 *    quedan dentro del diagrama de interacción.
 *  - Simple (para hacer a mano): compresión con el método empírico (14.5) y flexión con dos cordones de borde de
 *    0,15 lw separados z = 0,85 lw: T = Mu/z − Nu/2 (acero: As = T / 0,9 fy) y C = Mu/z + Nu/2 ≤ 0,65·0,85 f'c·área del cordón.
 *    No es un artículo del reglamento: es el modelo de bielas más simple del tabique, y se compara con la completa.
 */
export function verificarMuro201(id: string, papel: string, lw: number, h: number, sol: Solicitacion[], fc: number, rec: number, hw: number, lc: number): VerifMuro201 {
  const Vmax = Math.max(0, ...sol.map(s => Math.abs(s.Vu)));
  const NuCorte = Math.min(...sol.map(s => s.Nu));
  const c0 = corteTabique(Vmax, NuCorte, lw, h, 0, fc, hw);
  const min0 = cuantiasMinimas(c0.necesitaArmaduraCorte, hw, lw);
  // horizontal: la mínima o la que pide el corte, redondeada hacia arriba de a 0,0005 (sin pasar de 0,02); si ni así
  // alcanza (Vu > φ·0,66 √f'c Acv) queda en 0,02 y no verifica
  const rhoH = rhoHorizontal(Vmax, c0.Vc, lw, h, min0.rhoH, fc);
  const corte = corteTabique(Vmax, NuCorte, lw, h, rhoH, fc, hw);
  // vertical mínima (11.6.2) con la horizontal colocada
  const min = cuantiasMinimas(c0.necesitaArmaduraCorte, hw, lw, rhoH, rhoTNecesaria(Vmax, c0.Vc, lw, h));
  // vertical: la menor cuantía que deja todas las combinaciones adentro del diagrama
  const relacionCon = (rho: number) => {
    const dg = diagrama({ lw, h, rho, rec, fc });
    let peor = sol[0], rel = 0, mR = 0;
    for (const s of sol) {
      const mr = momentoResistente(dg, s.Nu * N_POR_T) / N_POR_T / 1000;
      // sin momento (alas, gravitatorias): la relación es la de la carga axial con la máxima de compresión o de tracción
      const r = Math.abs(s.Mu) < 1e-9 ? (s.Nu >= 0 ? (s.Nu * N_POR_T) / dg.phiPnMax : (s.Nu * N_POR_T) / dg.phiPnMin)
        : mr > 0 ? Math.abs(s.Mu) / mr : Infinity;
      if (r > rel) { rel = r; peor = s; mR = mr; }
    }
    return { dg, peor, rel, mR, rho };
  };
  // los escalones de cuantía: desde la mínima, de a 0,0005, hasta pasar 0,04 (los mismos valores que antes)
  const escalones = [min.rhoV];
  while (escalones[escalones.length - 1] < 0.04) escalones.push(Math.round((escalones[escalones.length - 1] + 0.0005) * 1e5) / 1e5);
  const conMin = relacionCon(min.rhoV);
  let res = conMin;
  if (conMin.rel > 1) {
    if (BUSQUEDA_CUANTIA.lineal) {
      for (let k = 1; k < escalones.length && res.rel > 1; k++) res = relacionCon(escalones[k]);
    } else {
      // con más armadura el diagrama de interacción solo crece: bisección sobre los escalones (el primero que alcanza,
      // o el último si ninguno alcanza), con el mismo resultado que recorrerlos uno por uno
      const ultimo = relacionCon(escalones[escalones.length - 1]);
      if (ultimo.rel > 1) res = ultimo;
      else {
        let lo = 0, hi = escalones.length - 1, mejor = ultimo;   // rel(lo) > 1, rel(hi) ≤ 1
        while (hi - lo > 1) { const mid = (lo + hi) >> 1, r = relacionCon(escalones[mid]); if (r.rel > 1) lo = mid; else { hi = mid; mejor = r; } }
        res = mejor;
      }
    }
  }
  const rho = res.rho;
  // simple
  const NuMax = Math.max(...sol.map(s => s.Nu));
  const axialEmp = axialEmpirico(lw, h, lc, fc);
  const z = 0.85 * lw, Acord = 0.15 * lw * h;
  const peorT = sol.reduce((a, s) => Math.max(a, Math.abs(s.Mu) / z - s.Nu / 2), -Infinity);
  const peorC = sol.reduce((a, s) => Math.max(a, Math.abs(s.Mu) / z + s.Nu / 2), -Infinity);
  const cordon = { T: peorT, AsBorde: Math.max(0, (peorT * N_POR_T) / (0.9 * FY)) / 100, C: peorC, Cadm: (0.65 * 0.85 * fc * Acord * 1e6) / N_POR_T };
  return {
    id, papel, lw, h, peor: conMin.peor, phiMn: conMin.mR, relacion: conMin.rel, rhoMin: min.rhoV, rhoNecesaria: rho,
    corte, rhoH, axialEmp, NuMax, cordon, verifica: res.rel <= 1 && corte.verifica, diagrama: res.dg, solicitaciones: sol, relacionNecesaria: res.rel,
  };
}
