/**
 * Predimensionado de la estructura secundaria según CIRSOC 201-25 (opcional; estructura_secundaria.md).
 *
 * Son controles de predimensionado, no el cálculo de la losa: no reemplazan el análisis por flechas (8.3.2, 9.3.2) ni
 * el de la transferencia de momento en el nudo losa-columna (8.4.4.2).
 *
 *  - Espesor mínimo de losas en dos direcciones sin vigas interiores (8.3.1.1, Tabla 8.3.1.1, fy = 420 MPa): ln/30
 *    paneles exteriores sin vigas de borde, ln/33 exteriores con vigas de borde e interiores; con ábacos (8.2.4)
 *    ln/33, ln/36 y ln/36. Nunca menos de 120 mm sin ábacos ni de 100 mm con ábacos. ln es la luz libre en la
 *    dirección larga, entre caras de las columnas. Se aplica a las losas macizas, sin vigas y casetonadas que apoyan en
 *    columnas.
 *  - Altura mínima de vigas (9.3.1.1, Tabla 9.3.1.1, fy = 420 MPa): ℓ/16 simplemente apoyada, ℓ/18,5 con un extremo
 *    continuo, ℓ/21 con los dos continuos y ℓ/8 en voladizo.
 *  - Ábacos (8.2.4): (a) se proyectan bajo la losa al menos h/4; (b) se extienden desde el eje de la columna al menos
 *    1/6 de la luz entre ejes en cada dirección.
 *  - Punzonado (22.6, sin armadura de corte): sección crítica a d/2 de la cara de la columna (o del borde del capitel)
 *    y, con ábaco, otra a d/2 de su borde (22.6.4.1); columnas circulares o poligonales como cuadradas de igual área
 *    (22.6.4.1.2). vc es el menor de 0,33 λs √f′c, 0,17 (1 + 2/β) λs √f′c y 0,083 (2 + αs d/bo) λs √f′c (Tabla
 *    22.6.5.2), con λs = √(2 / (1 + 0,004 d)) ≤ 1 (22.5.5.1.3) y αs = 40, 30 y 20 para columnas interiores, de borde y de
 *    esquina (22.6.5.3); φ = 0,75. Vu = qu · (área de influencia − área dentro de la sección), qu = 1,2 D + 1,6 L
 *    (101-25, 2.3.2). Sin la transferencia de momento: en columnas de borde y de esquina conviene dejar margen.
 *
 * Supuestos: d = h − 30 mm (recubrimiento y media barra); hormigón de peso normal (λ = 1). Las luces salen de la grilla
 * de columnas del nivel: la columna más cercana en cada sentido (x e y), dentro de una franja.
 */
import { losasDeNivel, presenteEn, type Muro, type Nivel, type Proyecto } from './modelo';
import { esColumna, formaColumna, type FormaColumna } from './renumerar';
import { espesorLosaEn, tramoLosaEn, cargaPermanenteEn } from './losasTipo';
import { datos101De, sobrecarga } from './cargas/cirsoc101';
import { fcDe, PHI_CORTE } from './verificacion/cirsoc201';
import { plantaDeNivel, puntosSilueta } from './silueta';
import { abacoDe, agrandar, areaForma, capitelesDe, columnaLlegaA, enCota, formaAbaco, largoViga, puntaApoyada, vigasDe, distanciaViga, nombresEntrepiso, type Abaco, type Punto, type Viga, enLaColumna, vigasEn } from './entrepiso';
import { rectangulos } from './modelo';

const T_POR_N = 1 / 9806.65;
/** d = h − 30 mm */
export const RECUBRIMIENTO_D = 0.03;

export type Ubicacion = 'interior' | 'borde' | 'esquina';
export interface Espesor {
  /** a qué se refiere: «losa de PB», «V3»… */
  nombre: string;
  h: number; hMin: number; ok: boolean;
  /** de dónde sale el mínimo, para leerlo: «ln/33 (panel interior, 5,40 m)» */
  regla: string;
}
export interface Punzonado {
  columna: string; ubicacion: Ubicacion;
  /** «columna», «capitel» o «borde del ábaco» */
  seccion: string;
  d: number; bo: number; beta: number; alfaS: number; lambdaS: number;
  /** tensión vc (MPa), resistencia φVc (t), carga Vu (t), uso Vu / φVc */
  vc: number; phiVc: number; Vu: number; uso: number; ok: boolean;
  /** área de influencia usada (m²) y si salió de la grilla (no estaba cargada en el muro) */
  area: number; areaEstimada: boolean;
}
export interface PredimNivel { z: number; nivel: string; losa: Espesor | null; abacos: Espesor[]; punzonado: Punzonado[]; notas: string[] }
export interface Predimensionado { niveles: PredimNivel[]; vigas: Espesor[] }

// ------------------------------------------------------------------ geometría
/** lado de la columna cuadrada equivalente (22.6.4.1.2) o los dos lados de la rectangular */
export function ladosEquivalentes(f: FormaColumna): [number, number] {
  if (f.forma === 'rectangular') return [f.ax, f.ay];
  const c = Math.sqrt(areaForma(f));
  return [c, c];
}
/** la distancia del punto al borde del contorno en una dirección (rayo); Infinity si no lo corta */
function distanciaAlBorde(q: Punto, dx: number, dy: number, pol: Punto[]): number {
  let mejor = Infinity;
  for (let i = 0; i < pol.length; i++) {
    const a = pol[i], b = pol[(i + 1) % pol.length];
    const ex = b.x - a.x, ey = b.y - a.y, den = dx * ey - dy * ex;
    if (Math.abs(den) < 1e-12) continue;
    const t = ((a.x - q.x) * ey - (a.y - q.y) * ex) / den, u = ((a.x - q.x) * dy - (a.y - q.y) * dx) / den;
    if (t > 1e-9 && u >= -1e-9 && u <= 1 + 1e-9) mejor = Math.min(mejor, t);
  }
  return mejor;
}
interface Vecinas { px: number | null; nx: number | null; py: number | null; ny: number | null }
/** la columna más cercana en cada sentido (dentro de una franja de ±45°): distancia entre ejes */
export function vecinas(c: Punto, otras: Punto[]): Vecinas {
  const r: Vecinas = { px: null, nx: null, py: null, ny: null };
  otras.forEach(o => {
    const dx = o.x - c.x, dy = o.y - c.y;
    if (Math.abs(dx) > 0.3 && Math.abs(dy) <= Math.abs(dx) * 0.5) { const k = dx > 0 ? 'px' : 'nx'; if (r[k] === null || Math.abs(dx) < r[k]!) r[k] = Math.abs(dx); }
    if (Math.abs(dy) > 0.3 && Math.abs(dx) <= Math.abs(dy) * 0.5) { const k = dy > 0 ? 'py' : 'ny'; if (r[k] === null || Math.abs(dy) < r[k]!) r[k] = Math.abs(dy); }
  });
  return r;
}

// ------------------------------------------------------------------ tablas
/** Tabla 8.3.1.1 (fy = 420 MPa): el divisor de ln */
export function divisor831(exterior: boolean, vigaDeBorde: boolean, conAbaco: boolean): number {
  if (!conAbaco) return exterior && !vigaDeBorde ? 30 : 33;
  return exterior && !vigaDeBorde ? 33 : 36;
}
/** Tabla 9.3.1.1 (fy = 420 MPa) */
export function divisor931(continuos: 0 | 1 | 2, voladizo: boolean): number { return voladizo ? 8 : continuos === 2 ? 21 : continuos === 1 ? 18.5 : 16; }
/** λs, 22.5.5.1.3 (d en mm) */
export const lambdaS = (dmm: number) => Math.min(1, Math.sqrt(2 / (1 + 0.004 * dmm)));
/** vc (MPa), Tabla 22.6.5.2; d y bo en mm */
export function vc2265(fc: number, beta: number, alfaS: number, dmm: number, bomm: number): number {
  const ls = lambdaS(dmm), r = Math.sqrt(fc);
  return Math.min(0.33 * ls * r, 0.17 * (1 + 2 / beta) * ls * r, 0.083 * (2 + (alfaS * dmm) / bomm) * ls * r);
}
/** perímetro crítico y área encerrada de un apoyo rectangular c1 × c2 (m) a d/2, con lados libres según la ubicación */
export function seccionCritica(c1: number, c2: number, d: number, libreX: boolean, libreY: boolean): { bo: number; area: number } {
  if (libreX && libreY) return { bo: c1 + d / 2 + c2 + d / 2, area: (c1 + d / 2) * (c2 + d / 2) };
  if (libreX) return { bo: 2 * (c1 + d / 2) + (c2 + d), area: (c1 + d / 2) * (c2 + d) };
  if (libreY) return { bo: 2 * (c2 + d / 2) + (c1 + d), area: (c1 + d) * (c2 + d / 2) };
  return { bo: 2 * (c1 + d) + 2 * (c2 + d), area: (c1 + d) * (c2 + d) };
}

// ------------------------------------------------------------------ cálculo
export function predimensionado(p: Proyecto): Predimensionado {
  const fc = fcDe(p.hormigon || 'H30'), L = sobrecarga(datos101De(p));
  const zF = p.niveles.at(-1)?.cota ?? 0, zT = p.niveles[0]?.cota ?? 0;
  const cols = p.muros.filter(esColumna);
  const niveles: PredimNivel[] = [];
  p.niveles.forEach((n: Nivel, i) => {
    if (losasDeNivel(n) <= 0) return;
    const z = n.cota, presentes = cols.filter(m => formaColumna(m) && (presenteEn(m, z, zF, zT) || columnaLlegaA(m, z)) && m.llega !== false);
    if (!presentes.length) return;
    const h = espesorLosaEn(p, z), t = tramoLosaEn(p, z), notas: string[] = [];
    const sil = puntosSilueta(plantaDeNivel(p, i).silueta, 5);
    // (la columna que gira con la losa, donde llega a este piso)
    const centroEn = (m: Muro) => enLaColumna(m, z, [{ x: m.x, y: m.y }])[0], centros = presentes.map(centroEn);
    const vigasN = vigasEn(p, z);
    // la losa: ¿se aplica la Tabla 8.3.1.1?
    const aplica = !t || t.tipo === 'maciza' || t.tipo === 'sinVigas' || (t.tipo === 'nervurada' && t.nervurada?.direccion === 'dos' && t.nervurada?.sistema !== 'viguetas');
    if (!aplica) notas.push('La Tabla 8.3.1.1 es para losas en dos direcciones: esta losa (en una dirección, de viguetas o colaborante) no se controla acá.');
    let losa: Espesor | null = null;
    const abacos: Espesor[] = [], punz: Punzonado[] = [];
    const D = cargaPermanenteEn(p, z), qu = 1.2 * D + 1.6 * L;           // t/m²
    const nom = nombresEntrepiso(p);
    presentes.forEach(m => {
      const fcol = formaColumna(m)!, [c1, c2] = ladosEquivalentes(fcol), c = centroEn(m);
      const v = vecinas(c, centros.filter(o => o.x !== c.x || o.y !== c.y));
      // un lado es libre si el borde de la losa queda antes de cerrar la sección crítica
      const dLosa = h - RECUBRIMIENTO_D;
      const borde = { px: distanciaAlBorde(c, 1, 0, sil), nx: distanciaAlBorde(c, -1, 0, sil), py: distanciaAlBorde(c, 0, 1, sil), ny: distanciaAlBorde(c, 0, -1, sil) };
      const libreX = Math.min(borde.px, borde.nx) <= c1 / 2 + dLosa, libreY = Math.min(borde.py, borde.ny) <= c2 / 2 + dLosa;
      const ubic: Ubicacion = libreX && libreY ? 'esquina' : libreX || libreY ? 'borde' : 'interior';
      const exterior = ubic !== 'interior' || v.px === null || v.nx === null || v.py === null || v.ny === null;
      const conViga = vigasN.some(vg => distanciaViga(c, vg) <= Math.max(c1, c2) / 2 + vg.ancho + 0.1);
      const ab = abacoDe(p, m.id, z), cap = capitelesDe(p).find(k => k.columna === m.id && enCota(k, z)) ?? null;
      // 8.2.4: el ábaco cuenta para la tabla si cumple (a) y (b)
      let abacoValido = false;
      if (ab) {
        const fa = formaAbaco(ab, fcol), [ax, ay] = fa.forma === 'rectangular' ? [fa.ax, fa.ay] : [fa.D, fa.D];
        const lx = Math.max(v.px ?? 0, v.nx ?? 0), ly = Math.max(v.py ?? 0, v.ny ?? 0);
        const okA = ab.espesor >= h / 4 - 1e-9, okBx = !lx || ax / 2 >= lx / 6 - 1e-9, okBy = !ly || ay / 2 >= ly / 6 - 1e-9;
        abacoValido = okA && okBx && okBy;
        const reqExt = Math.max(lx, ly) / 6, falta = [!okA && `espesor ${f2(ab.espesor)} < h/4 = ${f2(h / 4)} m`, !(okBx && okBy) && `sale ${f2(Math.min(ax, ay) / 2)} m del eje < ℓ/6 = ${f2(reqExt)} m`].filter(Boolean);
        abacos.push({ nombre: `${nom.get(ab.id) ?? ab.id} en ${m.id}`, h: ab.espesor, hMin: h / 4, ok: abacoValido, regla: abacoValido ? `8.2.4: espesor ≥ h/4 y sale ≥ ℓ/6 del eje (${f2(reqExt)} m)` : `8.2.4: ${falta.join('; ')}` });
      }
      // 8.3.1.1: la luz libre larga de los paneles que toca la columna
      if (aplica) {
        const lnx = Math.max(v.px ?? 0, v.nx ?? 0) - c1, lny = Math.max(v.py ?? 0, v.ny ?? 0) - c2, ln = Math.max(lnx, lny);
        if (ln > 0) {
          const k = divisor831(exterior, conViga, abacoValido), minimo = abacoValido ? 0.1 : 0.12, hMin = Math.max(ln / k, minimo);
          if (!losa || hMin > losa.hMin) losa = { nombre: `losa de ${n.nombre}`, h, hMin, ok: h >= hMin - 1e-9, regla: `8.3.1.1: ℓn/${k} con ℓn = ${f2(ln)} m (panel ${exterior ? 'exterior' : 'interior'}${exterior ? (conViga ? ' con viga de borde' : ' sin viga de borde') : ''}${abacoValido ? ', con ábaco' : ''}, junto a ${m.id})${hMin === minimo ? `; mínimo ${minimo * 1000} mm` : ''}` };
        }
      }
      // 22.6: punzonado
      const areaPropia = m.areaInf > 0;
      const media = (a: number | null, b: number | null, lib: number) => (a ?? lib) / 2 + (b ?? lib) / 2;
      const area = areaPropia ? m.areaInf : media(v.px, v.nx, Math.min(borde.px, borde.nx) * 2) * media(v.py, v.ny, Math.min(borde.py, borde.ny) * 2);
      const alfaS = ubic === 'interior' ? 40 : ubic === 'borde' ? 30 : 20;
      const secciones: { que: string; a1: number; a2: number; d: number }[] = [];
      const apoyo = cap ? ladosEquivalentes(agrandar(fcol, cap.vuelo)) : [c1, c2];
      secciones.push({ que: cap ? 'capitel' : 'columna', a1: apoyo[0], a2: apoyo[1], d: dLosa + (ab ? ab.espesor : 0) });
      if (ab) { const fa = formaAbaco(ab as Abaco, fcol), lados = ladosEquivalentes(fa); secciones.push({ que: 'borde del ábaco', a1: lados[0], a2: lados[1], d: dLosa }); }
      secciones.forEach(s => {
        const sc = seccionCritica(s.a1, s.a2, s.d, libreX, libreY), dmm = s.d * 1000, bomm = sc.bo * 1000;
        const beta = Math.max(s.a1, s.a2) / Math.min(s.a1, s.a2);
        const vc = vc2265(fc, beta, alfaS, dmm, bomm), phiVc = PHI_CORTE * vc * bomm * dmm * T_POR_N, Vu = Math.max(0, qu * (area - sc.area));
        punz.push({ columna: m.id, ubicacion: ubic, seccion: s.que, d: s.d, bo: sc.bo, beta, alfaS, lambdaS: lambdaS(dmm), vc, phiVc, Vu, uso: phiVc > 0 ? Vu / phiVc : Infinity, ok: Vu <= phiVc + 1e-9, area, areaEstimada: !areaPropia });
      });
    });
    if (punz.some(x => x.areaEstimada)) notas.push('Las columnas sin área de influencia cargada usan la de la grilla (la mitad de las luces a cada lado).');
    if (punz.some(x => x.ubicacion !== 'interior')) notas.push('Columnas de borde y de esquina: falta la transferencia de momento (8.4.4.2); dejá margen.');
    niveles.push({ z, nivel: n.nombre, losa, abacos, punzonado: punz, notas });
  });
  // 9.3.1.1: vigas
  const rects = p.muros.flatMap(m => rectangulos(m)), nom = nombresEntrepiso(p);
  const vigas: Espesor[] = vigasDe(p).map(v => {
    const otras = vigasDe(p).filter(o => o.id !== v.id);
    const punta = (q: Punto) => ({ apoya: puntaApoyada(q, rects) || otras.some(o => distanciaViga(q, o) <= o.ancho + 0.05), sigue: otras.some(o => sigueRecta(v, q, o)) });
    const a = punta(v.a), b = punta(v.b), voladizo = !a.apoya || !b.apoya, L = largoViga(v);
    // apoyos intermedios: columnas y muros que la viga cruza (en una viga recta); cada uno corta la luz y la hace continua
    const intermedios = v.flecha ? [] : apoyosIntermedios(v, rects);
    const cortes = [0, ...intermedios, L];
    const tramos = cortes.slice(1).map((x, i) => ({ l: x - cortes[i], izq: i === 0 ? a.sigue : true, der: i === cortes.length - 2 ? b.sigue : true }));
    // el tramo que pide más altura
    const peor = tramos.map(t => { const c = ((t.izq ? 1 : 0) + (t.der ? 1 : 0)) as 0 | 1 | 2, k = divisor931(c, voladizo && tramos.length === 1); return { ...t, c, k, hMin: t.l / k }; }).reduce((m, t) => (t.hMin > m.hMin ? t : m));
    const h = v.alto, k = peor.k;
    const como = voladizo && tramos.length === 1 ? 'en voladizo' : peor.c === 2 ? 'continua en los dos extremos' : peor.c === 1 ? 'continua en un extremo' : 'simplemente apoyada';
    return { nombre: nom.get(v.id) ?? v.id, h, hMin: peor.hMin, ok: h >= peor.hMin - 1e-9, regla: `9.3.1.1: ℓ/${String(k).replace('.', ',')} con ℓ = ${f2(peor.l)} m (${como}${tramos.length > 1 ? `; ${tramos.length} tramos` : ''})` };
  });
  return { niveles, vigas };
}
const f2 = (x: number) => x.toFixed(2).replace('.', ',');
/** dónde la viga recta cruza un apoyo (columna o muro) entre sus puntas: distancia desde la punta a (m), ordenadas */
function apoyosIntermedios(v: Viga, rects: { x: number; y: number; ax: number; ay: number }[]): number[] {
  const L = Math.hypot(v.b.x - v.a.x, v.b.y - v.a.y) || 1, ux = (v.b.x - v.a.x) / L, uy = (v.b.y - v.a.y) / L;
  const xs: number[] = [];
  rects.forEach(r => {
    const t = (r.x - v.a.x) * ux + (r.y - v.a.y) * uy;
    if (t < 0.3 || t > L - 0.3) return;                                   // las puntas no cuentan
    const px = v.a.x + ux * t, py = v.a.y + uy * t;
    if (Math.abs(px - r.x) <= r.ax / 2 + 0.05 && Math.abs(py - r.y) <= r.ay / 2 + 0.05) xs.push(t);
  });
  return [...new Set(xs.map(x => +x.toFixed(2)))].sort((a, b) => a - b);
}
/** ¿la viga «o» sigue a «v» desde la punta q, casi en la misma dirección? (continuidad) */
function sigueRecta(v: Viga, q: Punto, o: Viga): boolean {
  const cerca = (r: Punto) => Math.hypot(r.x - q.x, r.y - q.y) < 0.15;
  const otra = cerca(o.a) ? o.b : cerca(o.b) ? o.a : null;
  if (!otra) return false;
  const lejos = Math.hypot(v.a.x - q.x, v.a.y - q.y) < 0.15 ? v.b : v.a;
  const u1 = { x: q.x - lejos.x, y: q.y - lejos.y }, u2 = { x: otra.x - q.x, y: otra.y - q.y };
  const cos = (u1.x * u2.x + u1.y * u2.y) / (Math.hypot(u1.x, u1.y) * Math.hypot(u2.x, u2.y) || 1);
  return cos > 0.94;                                                      // menos de 20° de quiebre
}
/** las columnas del nivel (para que la planta marque el uso de cada una) */
export const columnasConPunzonado = (r: PredimNivel | undefined) => new Map((r?.punzonado ?? []).reduce((acc, x) => { const y = acc.get(x.columna); if (!y || x.uso > y.uso) acc.set(x.columna, x); return acc; }, new Map<string, Punzonado>()));
export type { Muro };
