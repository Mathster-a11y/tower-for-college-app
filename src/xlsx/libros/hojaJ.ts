/**
 * Hojas «J Tabiques paralelos» y «J Tabiques ortogonales» de la Planilla CIRSOC 2025 (pedido del usuario, 05/12: la
 * planilla sobre la base de la de la cátedra, opción A). Una fila por pieza, con:
 *  - las columnas de la hoja J de la cátedra (A a BD): el molde de la pieza (alma, alas, tubo, asimétrica, pórtico) y
 *    sus fórmulas, las de la cátedra con los «1E-8» de relleno cambiados por un SI (si no hay ala, no se divide por 0);
 *  - un bloque de arco (tabique en arco de círculo de espesor constante): radio del eje, espesor, ángulo que abarca y
 *    ángulo de la bisectriz con el viento → área, baricentro, inercias y J en el viento;
 *  - el J acoplado de la tabla de calados con dintel (abajo, en la misma hoja), si la pieza la tiene;
 *  - el ajuste a la sección real que calcula la app (superposiciones en las esquinas, rectángulos equivalentes): lo que
 *    le falta al J calculado acá para dar el de la app. Si se carga una pieza a mano, va vacío.
 * El J de la pieza (última columna) es el que usan la hoja «3 Secciones» y la rototraslación.
 *
 * La tabla de calados con dintel tiene una fila por lado (área, J propio y posición en el sentido del viento) y una
 * por fila de dinteles (luz b, altura d y espesor t; la distancia entre los lados que une sale de sus posiciones), y un
 * resumen por pieza con el método continuo de muros acoplados (murosAcoplados.ts): α, k, kαH, F, G, J acoplado, κ y la
 * fracción del vuelco que toma el par.
 */
import { hojaRef, rc, type LibroK } from '../kit/libro';
import { dato, num, res } from './comun';
import type { PiezaEquivalente } from '../../engine/mapping';
import type { FilaJ } from '../../engine/planilla';
import type { Proyecto } from '../../engine/modelo';
import type { RectG } from '../../engine/metodos/guiaPasos';
import { datosArco } from '../../engine/muroCamino';
import { Fdeflexion, Gpar } from '../../engine/murosAcoplados';

export const HOJA_J = { A: 'J Tabiques paralelos', B: 'J Tabiques ortogonales' } as const;

/** columnas de la cátedra que son datos del molde */
const DATOS_MOLDE = ['B', 'C', 'F', 'G', 'J', 'K', 'S', 'T', 'W', 'X', 'Z', 'AB', 'AE', 'AF', 'AH', 'AI', 'AO', 'AP', 'AQ', 'AT', 'AU'] as const;
type ColM = typeof DATOS_MOLDE[number];

/** J de la fila del molde (columna AY), con las mismas fórmulas que escribe la hoja */
export function jMolde(f: Partial<Record<ColM, number>>): number {
  const g = (k: ColM) => f[k] ?? 0;
  const B = g('B'), C = g('C'), F = g('F'), G = g('G'), J = g('J'), K = g('K'), S = g('S'), T = g('T');
  const W = g('W'), X = g('X'), Z = g('Z'), AB = g('AB'), AE = g('AE'), AF = g('AF'), AH = g('AH'), AI = g('AI');
  const AO = g('AO'), AP = g('AP'), AQ = g('AQ'), AT = g('AT'), AU = g('AU');
  const D = (B * C ** 3) / 12, H = C / 2 + G / 2, I = (F * G ** 3) / 12 + F * G * H * H, L = C / 2 + K / 2, M = (J * K ** 3) / 12 + J * K * L * L;
  const N = D + I + M, U = (Math.PI * (S ** 4 - T ** 4)) / 64;
  const area = W * X + Z * AB + AE * AF + AH * AI;
  const AK = area > 0 ? (W * X * X / 2 + Z * AB * (X + AB / 2) + AE * AF * (X + AF / 2) + AH * AI * (X + AB + AI / 2)) / area : 0;
  const AM = (W * X ** 3) / 12 + W * X * (AK - X / 2) ** 2 + (Z * AB ** 3) / 12 + Z * AB * (AB / 2 + X - AK) ** 2 + (AE * AF ** 3) / 12 + AE * AF * (AF / 2 + X - AK) ** 2 + (AH * AI ** 3) / 12 + AH * AI * (X + AB + AI / 2 - AK) ** 2;
  const AR = AQ / 2 - AP / 2, AV = AQ / 2 - AU / 2;
  const AX = (AO * AP ** 3) / 12 + AO * AP * AR ** 2 + (AT * AU ** 3) / 12 + AT * AU * AV ** 2;
  return N + U + AM + AX;
}

export interface ArcoJ { R: number; t: number; ang: number; theta: number }
/** J de un tabique en arco en el viento (las fórmulas de la hoja) */
export function jArco(a: ArcoJ): number {
  const al = (a.ang * Math.PI) / 180 / 2, Ro = a.R + a.t / 2, Ri = a.R - a.t / 2, A = 2 * al * a.R * a.t;
  const yb = (a.R + (a.t * a.t) / (12 * a.R)) * Math.sin(al) / al;
  const k = (Ro ** 4 - Ri ** 4) / 8, Iu = k * (2 * al + Math.sin(2 * al)), Iv = k * (2 * al - Math.sin(2 * al)), IuG = Iu - A * yb * yb;
  return (IuG + Iv) / 2 + ((IuG - Iv) / 2) * Math.cos((2 * a.theta * Math.PI) / 180);
}

/** el arco de la pieza (si es un solo muro hecho como arco con «Camino»), con el ángulo de la bisectriz al viento */
export function arcoDePieza(p: Proyecto, pz: PiezaEquivalente): ArcoJ | null {
  if (pz.muros.length !== 1) return null;
  const m = p.muros.find(x => x.id === pz.muros[0]);
  const d = m ? datosArco(m) : null;
  if (!d) return null;
  const R = d.lado === 'adentro' ? d.R - d.e / 2 : d.lado === 'afuera' ? d.R + d.e / 2 : d.R;
  const bis = d.desde + d.abarca / 2;
  return { R, t: d.e, ang: Math.abs(d.abarca), theta: bis - (pz.dir === 'A' ? 90 : 0) };
}

/** J de la pieza con sus rectángulos de «Datos» (como «3 Secciones»: J propio + Steiner + acople), el que usa la app */
export function jPorRectangulos(rects: RectG[], nombre: string, dir: 'A' | 'B'): number {
  const A_ = dir === 'A', del = rects.filter(r => (A_ ? r.piezaA : r.piezaB) === nombre);
  const ps = del.map(r => {
    const h = A_ ? r.ay : r.ax, Ar = r.A ?? r.ax * r.ay, b = r.A === null ? (A_ ? r.ax : r.ay) : Ar / h;
    return { A: Ar, s: A_ ? r.y : r.x, J: (A_ ? r.JA : r.JB) ?? (b * h ** 3) / 12, dJ: (A_ ? r.dJA : r.dJB) ?? 0 };
  });
  const At = ps.reduce((a, q) => a + q.A, 0), sg = ps.reduce((a, q) => a + q.A * q.s, 0) / At;
  return ps.reduce((a, q) => a + q.J + q.A * (q.s - sg) ** 2 + q.dJ, 0);
}

/** el J acoplado con las fórmulas de la hoja (h altura de piso, H altura sobre PB) */
function jAcoplado(pz: PiezaEquivalente, h: number, H: number): number {
  const ac = pz.acople!;
  const I = ac.lados.reduce((a, l) => a + l.I, 0), A = ac.lados.reduce((a, l) => a + l.A, 0), xg = ac.lados.reduce((a, l) => a + l.A * l.s, 0) / A;
  const S = ac.lados.reduce((a, l) => a + l.A * (l.s - xg) ** 2, 0);
  const a2 = ac.dinteles.reduce((a, d) => { const ib = (d.t * d.d ** 3) / 12, ic = ib / (1 + 2.88 * (d.d / d.b) ** 2), l = Math.abs(ac.lados[d.entre[1]].s - ac.lados[d.entre[0]].s); return a + (12 * ic * l * l) / d.b ** 3; }, 0) / (h * I);
  const k = Math.sqrt(1 + I / S), s = k * Math.sqrt(a2) * H;
  return I / (1 - (1 - Fdeflexion(s)) / (k * k));
}

const CAB1: [string, string, string][] = [
  ['A', 'Nº del TABIQUE', ''], ['B', 'ANCHO DEL ALMA', 'b (m)'], ['C', 'ALTURA DEL ALMA (largo)', 'h (m)'], ['D', 'MOMENTO DE INERC. ALMA', 'J=b·h³/12 (m⁴)'],
  ['F', 'ANCHO ALA SUPERIOR', 'bm (m)'], ['G', 'ALTO DEL ALA SUPERIOR', 'd (m)'], ['H', 'DIS. ENTRE EJES DE INERCIA', 'X=(h+d)/2 (m)'], ['I', 'MOMENTO DE INERCIA ALA SUPERIOR', "J'=b·d³/12+b·d·x²"],
  ['J', 'ANCHO ALA INFERIOR', 'bn (m)'], ['K', 'ALTO DEL ALA INFERIOR', "d' (m)"], ['L', 'DIS. ENTRE EJES DE INERCIA', "x' (m)"], ['M', 'MOMENTO DE INERCIA ALA INF', "J\"=bn·d'³/12+bn·d'·x'²"],
  ['N', 'MOMENTO INERCIA PERFIL I', 'm⁴'], ['O', 'PIEZAS SUPERFICIE EN PLANTA', 'm²'], ['P', 'ALTURA TOTAL DE LA PIEZA', 'm'], ['Q', 'W RESISTENTE', 'm³'], ['R', 'S MOMENTO ESTÁTICO', 'm³'],
  ['S', 'DIÁMETRO EXTERNO', 'D (m)'], ['T', 'DIÁMETRO INTERNO', 'd (m)'], ['U', 'MOMENTO DE INERC. TUBO', 'J=(D⁴−d⁴)·π/64 (m⁴)'], ['V', 'W resistente tubo circular', 'm³'],
  ['W', 'ANCHO ALA SUPERIOR', 'b1 (m)'], ['X', 'ALTO DEL ALA SUPERIOR', 'h1 (m)'], ['Y', 'MOMENTO DE INERCIA ALA SUP', 'm⁴'], ['Z', 'ANCHO DEL ALMA IZQUIERDA', 'b2 (m)'], ['AB', 'ALTURA DEL ALMA IZQ (largo)', 'h2 (m)'], ['AC', 'MOMENTO DE INERC. ALMA', 'm⁴'],
  ['AE', 'ANCHO DEL ALMA DER', 'b3 (m)'], ['AF', 'ALTURA DEL ALMA DER (largo)', 'h3 (m)'], ['AG', 'MOMENTO DE INERC. ALMA', 'm⁴'], ['AH', 'ANCHO DEL ALA INFERIOR', 'b4 (m)'], ['AI', 'ALTO DEL ALA INFERIOR', 'h4 (m)'], ['AJ', 'MOMENTO DE INERCIA ALA INFER.', 'm⁴'],
  ['AK', 'DISTANCIA AL EJE NEUTRO', 'X'], ['AL', 'DISTANCIA AL EJE NEUTRO', 'Y'], ['AM', 'MOMENTO DE INERCIA PIEZA ASIM', 'm⁴'], ['AN', 'W resistente asimétricas', 'm³'],
  ['AO', 'ANCHO PIE PORTICO SUPERIOR', 'Bm (m)'], ['AP', 'ALTO PIE PORTICO SUPERIOR', 'Dm (m)'], ['AQ', 'ALTURA TOTAL PORTICO', 'H'], ['AR', 'DIS. AL EJE DE INERCIA', 'x'], ['AS', 'MOMENTO DE INERCIA PIE SUP', 'm⁴'],
  ['AT', 'ANCHO PIE PORTICO INFERIOR', 'Bn (m)'], ['AU', 'ALTO PIE PORTICO INFERIOR', 'Dn (m)'], ['AV', 'DIS. AL EJE DE INERCIA', 'x'], ['AW', 'MOMENTO DE INERCIA PIE INF', 'm⁴'], ['AX', 'MOMENTO DE INERCIA TOTAL PÓRTICO', 'm⁴'],
  ['AY', 'MOMENTO DE INERCIA TOTAL PIEZA', 'm⁴'], ['AZ', 'W RESIST PORTICO', 'm³'], ['BA', 'S MOMENTO ESTÁTICO', 'm³'], ['BB', 'PÓRTICO SUPERFICIE EN PLANTA', 'm²'], ['BC', 'ALTURA TOTAL DE LA PIEZA', 'm'], ['BD', 'W RESIST TOTAL', 'm⁴'],
];
const cN = (c: string) => [...c].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
// columnas nuevas (después de BD)
const NUEVAS = ['Pieza (en la app)', 'Arco: R del eje (m)', 'Arco: espesor t (m)', 'Arco: ángulo que abarca 2α (°)', 'Arco: bisectriz con el viento θ (°)', 'Arco: A (m²)', 'Arco: ȳ desde el centro (m)', 'Arco: Iu (m⁴)', 'Arco: Iv (m⁴)', 'Arco: Iu,G (m⁴)', 'Arco: J en el viento (m⁴)',
  'J acoplado: calados con dintel (m⁴)', 'J calculado (m⁴)', 'Ajuste a la sección real de la app (m⁴)', 'J DE LA PIEZA (m⁴)'];
const C0 = cN('BE');                      // primera columna nueva
const CN = (t: string) => C0 + NUEVAS.indexOf(t);

export interface HojasJ {
  /** celda (con hoja) del J de cada pieza: «A|T1» */
  J: Map<string, string>;
}

/**
 * Escribe las dos hojas J. «piezas»: las piezas de la app con su molde y su acople; «rects»: los rectángulos de «Datos»
 * (para el ajuste a la sección real).
 */
export function escribirHojasJ(L: LibroK, p: Proyecto, piezasDir: (dir: 'A' | 'B') => { nombre: string }[], piezas: PiezaEquivalente[], rects: RectG[], alt: { h: number; H: number }): HojasJ {
  const J = new Map<string, string>();
  for (const dir of ['A', 'B'] as const) {
    const nombreHoja = HOJA_J[dir];
    const ho = L.hoja(nombreHoja, [6, ...Array(C0 - 2).fill(8), 10, ...Array(NUEVAS.length - 1).fill(11)]);
    ho.encabezado(`MOMENTOS DE INERCIA DE TABIQUES Y PERFILES ${dir === 'A' ? 'PARALELOS AL VIENTO A' : 'PARALELOS AL VIENTO B (ortogonales)'} (m⁴)`,
      'Las columnas A a BD son las de la planilla de la cátedra (molde de cada pieza: alma y alas, tubo, asimétrica, pórtico). Después: el bloque de arco (tabique en arco de círculo de espesor constante), el J acoplado de la tabla de calados con dintel (abajo) y el ajuste a la sección real que calcula la app (superposiciones en las esquinas; vacío si la pieza se carga a mano). La última columna es el J de la pieza: lo usan «3 Secciones» y la rototraslación.', 20);
    const rCab = 4, r0 = 6;
    CAB1.forEach(([c, t, u]) => { ho.put(cN(c), rCab, t, { papel: 'cab', centrar: true, ajustar: true }); if (u) ho.put(cN(c), rCab + 1, u, { papel: 'unidad', centrar: true }); });
    NUEVAS.forEach((t, i) => ho.put(C0 + i, rCab, t, { papel: 'cab', centrar: true, ajustar: true }));
    ho.altos.set(rCab, 60);
    ho.fijar = { fila: r0, col: 2 };
    const ps = piezasDir(dir);
    const filaDe = new Map<string, number>();
    ps.forEach((pz0, i) => {
      const r = r0 + i, pz = piezas.find(x => x.dir === dir && x.nombre === pz0.nombre);
      filaDe.set(pz0.nombre, r);
      const x = (c: string) => rc(cN(c), r);
      ho.put(1, r, i + 1, num('0'));
      ho.put(C0, r, pz0.nombre, { papel: 'textoB' });
      const arco = pz ? arcoDePieza(p, pz) : null;
      const molde: Partial<Record<ColM, number>> = !pz || pz.acople || arco ? {} : (pz.fila as FilaJ as Partial<Record<ColM, number>>);
      DATOS_MOLDE.forEach(c => { const v = molde[c]; if (v != null && v !== 0) ho.put(cN(c), r, v, dato('0.000')); });
      // fórmulas de la cátedra (sin los rellenos de 1E-8: los cocientes van con SI)
      const f = (c: string, form: string, fmt: '0.000' | '0.0000' = '0.0000') => ho.f(cN(c), r, form, num(fmt));
      f('D', `${x('B')}*${x('C')}^3/12`);
      f('H', `${x('C')}/2+${x('G')}/2`, '0.000');
      f('I', `${x('F')}*${x('G')}^3/12+${x('F')}*${x('G')}*${x('H')}^2`);
      f('L', `${x('C')}/2+${x('K')}/2`, '0.000');
      f('M', `${x('J')}*${x('K')}^3/12+${x('J')}*${x('K')}*${x('L')}^2`);
      f('N', `${x('D')}+${x('I')}+${x('M')}`);
      f('O', `${x('B')}*${x('C')}+${x('F')}*${x('G')}+${x('J')}*${x('K')}+PI()*(${x('S')}/2)^2-PI()*(${x('T')}/2)^2+${x('W')}*${x('X')}+${x('Z')}*${x('AB')}+${x('AE')}*${x('AF')}+${x('AH')}*${x('AI')}`);
      f('P', `${x('C')}+${x('G')}+${x('K')}`, '0.000');
      f('Q', `IF(${x('P')}>0,${x('N')}/(${x('P')}/2),0)`);
      f('R', `${x('B')}*${x('C')}/2*(${x('C')}/4)+${x('F')}*${x('G')}*(${x('C')}/2+${x('G')}/2)`);
      f('U', `PI()*(${x('S')}^4-${x('T')}^4)/64`);
      f('V', `IF(${x('S')}>0,${x('U')}/(${x('S')}/2),0)`);
      const area = `(${x('W')}*${x('X')}+${x('Z')}*${x('AB')}+${x('AE')}*${x('AF')}+${x('AH')}*${x('AI')})`;
      f('AK', `IF(${area}>0,(${x('W')}*${x('X')}*${x('X')}/2+${x('Z')}*${x('AB')}*(${x('X')}+${x('AB')}/2)+${x('AE')}*${x('AF')}*(${x('X')}+${x('AF')}/2)+${x('AH')}*${x('AI')}*(${x('X')}+${x('AB')}+${x('AI')}/2))/${area},0)`, '0.000');
      f('AL', `IF(${area}>0,(${x('W')}*${x('X')}*${x('W')}/2+${x('Z')}*${x('AB')}*${x('Z')}/2+${x('AE')}*${x('AF')}*(${x('W')}-${x('AE')}/2)+${x('AH')}*${x('AI')}*${x('AH')}/2)/${area},0)`, '0.000');
      f('Y', `${x('W')}*${x('X')}^3/12+${x('W')}*${x('X')}*(${x('AK')}-${x('X')}/2)^2`);
      f('AC', `${x('Z')}*${x('AB')}^3/12+${x('Z')}*${x('AB')}*(${x('AB')}/2+${x('X')}-${x('AK')})^2`);
      f('AG', `${x('AE')}*${x('AF')}^3/12+${x('AE')}*${x('AF')}*(${x('AF')}/2+${x('X')}-${x('AK')})^2`);
      f('AJ', `${x('AH')}*${x('AI')}^3/12+${x('AH')}*${x('AI')}*(${x('X')}+${x('AB')}+${x('AI')}/2-${x('AK')})^2`);
      f('AM', `${x('Y')}+${x('AC')}+${x('AG')}+${x('AJ')}`);
      f('AN', `IF(${x('X')}+${x('AB')}+${x('AI')}>0,${x('AM')}/((${x('X')}+${x('AB')}+${x('AI')})/2),0)`);
      f('AR', `${x('AQ')}/2-${x('AP')}/2`, '0.000');
      f('AS', `${x('AO')}*${x('AP')}^3/12+${x('AO')}*${x('AP')}*${x('AR')}^2`);
      f('AV', `${x('AQ')}/2-${x('AU')}/2`, '0.000');
      f('AW', `${x('AT')}*${x('AU')}^3/12+${x('AT')}*${x('AU')}*${x('AV')}^2`);
      f('AX', `${x('AS')}+${x('AW')}`);
      ho.f(cN('AY'), r, `${x('N')}+${x('U')}+${x('AM')}+${x('AX')}`, res('0.0000'));
      f('AZ', `IF(${x('AQ')}>0,${x('AX')}*2/${x('AQ')},0)`);
      f('BA', `${x('AO')}*${x('AP')}*${x('AR')}`);
      f('BB', `${x('AO')}*${x('AP')}+${x('AT')}*${x('AU')}`);
      f('BC', `${x('P')}+${x('S')}+${x('X')}+${x('AB')}+${x('AI')}+${x('AQ')}`, '0.000');
      f('BD', `${x('Q')}+${x('V')}+${x('AN')}+${x('AZ')}`);
      // arco
      const k = (t: string) => rc(CN(t), r);
      if (arco) {
        ho.put(CN('Arco: R del eje (m)'), r, arco.R, dato('0.000')); ho.put(CN('Arco: espesor t (m)'), r, arco.t, dato('0.000'));
        ho.put(CN('Arco: ángulo que abarca 2α (°)'), r, arco.ang, dato('0.00')); ho.put(CN('Arco: bisectriz con el viento θ (°)'), r, arco.theta, dato('0.00'));
      }
      const R = k('Arco: R del eje (m)'), t = k('Arco: espesor t (m)'), al = `(RADIANS(${k('Arco: ángulo que abarca 2α (°)')})/2)`;
      const hay = `AND(${R}>0,${t}>0,${al}>0)`, k4 = `((${R}+${t}/2)^4-(${R}-${t}/2)^4)/8`;
      ho.f(CN('Arco: A (m²)'), r, `IF(${hay},2*${al}*${R}*${t},0)`, num('0.0000'));
      ho.f(CN('Arco: ȳ desde el centro (m)'), r, `IF(${hay},(${R}+${t}^2/(12*${R}))*SIN(${al})/${al},0)`, num('0.000'));
      ho.f(CN('Arco: Iu (m⁴)'), r, `IF(${hay},${k4}*(2*${al}+SIN(2*${al})),0)`, num('0.0000'));
      ho.f(CN('Arco: Iv (m⁴)'), r, `IF(${hay},${k4}*(2*${al}-SIN(2*${al})),0)`, num('0.0000'));
      ho.f(CN('Arco: Iu,G (m⁴)'), r, `${k('Arco: Iu (m⁴)')}-${k('Arco: A (m²)')}*${k('Arco: ȳ desde el centro (m)')}^2`, num('0.0000'));
      ho.f(CN('Arco: J en el viento (m⁴)'), r, `(${k('Arco: Iu,G (m⁴)')}+${k('Arco: Iv (m⁴)')})/2+(${k('Arco: Iu,G (m⁴)')}-${k('Arco: Iv (m⁴)')})/2*COS(RADIANS(2*${k('Arco: bisectriz con el viento θ (°)')}))`, res('0.0000'));
    });
    // tabla de calados con dintel (muros acoplados)
    const conAc = ps.map(x => piezas.find(z => z.dir === dir && z.nombre === x.nombre)).filter((z): z is PiezaEquivalente => !!z?.acople);
    const rT = r0 + Math.max(ps.length, 1) + 2;
    ho.seccion(rT, 'Calados con dintel: muros acoplados (método continuo)', 20);
    ho.put(1, rT + 1, 'Cada lado de la pieza (los tramos que separan las aberturas) y cada fila de dinteles. h = altura de piso, H = altura de la torre sobre PB. α² = Σ 12·Ic·l²/(b³·h·I), k² = 1 + I/S, s = k·α·H; J acoplado = I / [1 − (1 − F(s))/k²], entre el de los lados sueltos (I) y el de la sección neta (I + S). Ic = Ib/(1 + 2,88 (d/b)²) por la deformación por corte del dintel.', { papel: 'nota', ajustar: true });
    ho.combinar(1, rT + 1, 20, rT + 1); ho.altos.set(rT + 1, 30);
    const rh = rT + 2;
    ho.put(1, rh, 'h (m)', 'textoB'); const hRef = ho.f(2, rh, 'IF(SUMPRODUCT((niv_cota>zPB+1E-6)*niv_pisos)>0,(zTop-zPB)/SUMPRODUCT((niv_cota>zPB+1E-6)*niv_pisos),3)', num('0.000'));
    ho.put(3, rh, 'H (m)', 'textoB'); const HRef = ho.f(4, rh, 'zTop-zPB', num('0.00'));
    const hA = `${'$'}B$${rh}`, HA = `${'$'}D$${rh}`; void hRef; void HRef;
    // lados
    const rL = rh + 2;
    ho.cabecera(rL, 1, ['Pieza', 'Lado', 'A (m²)', 'J propio (m⁴)', 's: posición (m)']);
    const lados = conAc.flatMap(pz => pz.acople!.lados.map((l, i) => ({ pz: pz.nombre, i: i + 1, ...l })));
    lados.forEach((l, i) => { const r = rL + 1 + i; ho.put(1, r, l.pz, dato()); ho.put(2, r, l.i, dato('0')); ho.put(3, r, l.A, dato('0.0000')); ho.put(4, r, l.I, dato('0.0000')); ho.put(5, r, l.s, dato('0.000')); });
    const fL0 = rL + 1, fL1 = rL + Math.max(lados.length, 1);
    const rgL = (c: number) => `$${String.fromCharCode(64 + c)}$${fL0}:$${String.fromCharCode(64 + c)}$${fL1}`;
    // dinteles
    const rD = fL1 + 2;
    ho.cabecera(rD, 1, ['Pieza', 'Entre el lado', 'y el lado', 'b: luz (m)', 'd: altura (m)', 't: espesor (m)', 'l: entre los lados (m)', 'Ib (m⁴)', 'Ic (m⁴)', '12·Ic·l²/b³ (m³)']);
    const dints = conAc.flatMap(pz => pz.acople!.dinteles.map(d => ({ pz: pz.nombre, ...d })));
    dints.forEach((d, i) => {
      const r = rD + 1 + i;
      ho.put(1, r, d.pz, dato()); ho.put(2, r, d.entre[0] + 1, dato('0')); ho.put(3, r, d.entre[1] + 1, dato('0'));
      ho.put(4, r, d.b, dato('0.000')); ho.put(5, r, d.d, dato('0.000')); ho.put(6, r, d.t, dato('0.000'));
      ho.f(7, r, `ABS(SUMPRODUCT((${rgL(1)}=A${r})*(${rgL(2)}=C${r})*${rgL(5)})-SUMPRODUCT((${rgL(1)}=A${r})*(${rgL(2)}=B${r})*${rgL(5)}))`, num('0.000'));
      ho.f(8, r, `F${r}*E${r}^3/12`, num('0.00000'));
      ho.f(9, r, `IF(D${r}>0,H${r}/(1+2.88*(E${r}/D${r})^2),0)`, num('0.00000'));
      ho.f(10, r, `IF(D${r}>0,12*I${r}*G${r}^2/D${r}^3,0)`, num('0.0000'));
    });
    const fD0 = rD + 1, fD1 = rD + Math.max(dints.length, 1);
    const rgD = (c: number) => `$${String.fromCharCode(64 + c)}$${fD0}:$${String.fromCharCode(64 + c)}$${fD1}`;
    // resumen por pieza
    const rS = fD1 + 2;
    ho.cabecera(rS, 1, ['Pieza', 'I = Σ J propios (m⁴)', 'A (m²)', 's̄ (m)', 'S = Σ A·(s − s̄)² (m⁴)', 'α (1/m)', 'k', 's = k·α·H', 'F(s)', 'G(s)', 'J sueltos (m⁴)', 'J sección neta (m⁴)', 'J acoplado (m⁴)', 'κ', 'Par / vuelco']);
    const acRef = new Map<string, string>();
    conAc.forEach((pz, i) => {
      const r = rS + 1 + i, s = `H${r}`;
      ho.put(1, r, pz.nombre, { papel: 'textoB' });
      ho.f(2, r, `SUMPRODUCT((${rgL(1)}=A${r})*${rgL(4)})`, num('0.0000'));
      ho.f(3, r, `SUMPRODUCT((${rgL(1)}=A${r})*${rgL(3)})`, num('0.0000'));
      ho.f(4, r, `SUMPRODUCT((${rgL(1)}=A${r})*${rgL(3)}*${rgL(5)})/C${r}`, num('0.000'));
      ho.f(5, r, `SUMPRODUCT((${rgL(1)}=A${r})*${rgL(3)}*(${rgL(5)}-D${r})^2)`, num('0.0000'));
      ho.f(6, r, `SQRT(SUMPRODUCT((${rgD(1)}=A${r})*${rgD(10)})/(${hA}*B${r}))`, num('0.00000'));
      ho.f(7, r, `SQRT(1+B${r}/E${r})`, num('0.0000'));
      ho.f(8, r, `G${r}*F${r}*${HA}`, num('0.000'));
      ho.f(9, r, `IF(${s}<0.05,1-7/18*${s}^2+113/720*${s}^4,IF(${s}>30,8/${s}^4*(1+${s}^2/2-${s}),8/${s}^4*(1+${s}^2/2-(1+${s}*SINH(${s}))/COSH(${s}))))`, num('0.00000'));
      ho.f(10, r, `IF(${s}<0.001,${s}^2/4,1+2*(1-1/COSH(${s}))/${s}^2-2*TANH(${s})/${s})`, num('0.00000'));
      ho.f(11, r, `B${r}`, num('0.0000'));
      ho.f(12, r, `B${r}+E${r}`, num('0.0000'));
      ho.f(13, r, `B${r}/(1-(1-I${r})/G${r}^2)`, res('0.0000'));
      ho.f(14, r, `(M${r}-K${r})/(L${r}-K${r})`, num('0.000'));
      ho.f(15, r, `J${r}/G${r}^2`, num('0.000'));
      acRef.set(pz.nombre, `$M$${r}`);
    });
    if (!conAc.length) ho.put(1, rS + 1, 'Ninguna pieza de este viento tiene calados con dintel que la partan.', 'nota');
    // J acoplado, calculado, ajuste y J de la pieza
    ps.forEach(pz0 => {
      const r = filaDe.get(pz0.nombre)!, pz = piezas.find(x => x.dir === dir && x.nombre === pz0.nombre);
      const k = (t: string) => rc(CN(t), r);
      const refAc = acRef.get(pz0.nombre);
      if (refAc) ho.f(CN('J acoplado: calados con dintel (m⁴)'), r, refAc, num('0.0000'));
      ho.f(CN('J calculado (m⁴)'), r, `IF(${k('J acoplado: calados con dintel (m⁴)')}<>"",${k('J acoplado: calados con dintel (m⁴)')},${rc(cN('AY'), r)}+${k('Arco: J en el viento (m⁴)')})`, num('0.0000'));
      // ajuste: lo que le falta al J calculado acá para dar el de la app (el de sus rectángulos, con Steiner)
      if (pz) {
        const arco = arcoDePieza(p, pz);
        const calc = pz.acople ? jAcoplado(pz, alt.h, alt.H) : (pz.acople || arco ? 0 : jMolde(pz.fila as Partial<Record<ColM, number>>)) + (arco ? jArco(arco) : 0);
        const aj = jPorRectangulos(rects, pz.nombre, dir) - calc;
        if (Math.abs(aj) > 1e-12) ho.put(CN('Ajuste a la sección real de la app (m⁴)'), r, aj, dato('0.000000'));
      }
      const fin = ho.f(CN('J DE LA PIEZA (m⁴)'), r, `${k('J calculado (m⁴)')}+${k('Ajuste a la sección real de la app (m⁴)')}`, res('0.0000'));
      J.set(`${dir}|${pz0.nombre}`, `${hojaRef(nombreHoja)}${fin}`);
    });
    const rSum = r0 + Math.max(ps.length, 1);
    ho.put(C0 + NUEVAS.length - 2, rSum, 'Σ J', 'textoB');
    ho.f(C0 + NUEVAS.length - 1, rSum, `SUM(${rc(C0 + NUEVAS.length - 1, r0)}:${rc(C0 + NUEVAS.length - 1, rSum - 1)})`, res('0.000'));
  }
  return { J };
}

/** para las pruebas: lo que escribe la hoja en cada pieza (J de la app y el de las fórmulas) */
export const _jAcoplado = jAcoplado;
export const _Gpar = Gpar;
