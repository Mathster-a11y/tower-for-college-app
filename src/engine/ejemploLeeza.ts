/**
 * Leeza SOHO (Zaha Hadid Architects, Pekín, 2019) · modelo aproximado, para ver en el 3D antes de sumarlo a los ejemplos.
 * Relevamiento y decisiones en docs/leeza-soho/ (los números salen de datosLeeza.ts).
 *
 *  - Piel: cilindro elíptico con panza (cortes B-B y A-A, de 75 × 58 m a 17 m de altura a 84,8 × 68,5 m entre los 92 y
 *    los 106 m). Debajo de los 17 m la base se mete hasta el anillo de columnas de PB más 3 m (supuesto).
 *  - Atrio: una franja recta por el centro que parte cada losa en dos mitades separadas, más un «lóbulo» curvo en cada
 *    mitad entre sus columnas del atrio (medido en el 10º); la losa llega siempre a un pasillo de 3 m alrededor de cada
 *    núcleo (medido en el 10º). Ancho de 10 m en el 2º y 19 m en el 10º (columnas del
 *    atrio), 19 m hasta los 150 m y 13 m arriba (supuesto); dirección medida en el 2º y el 10º, y de ahí gira hasta 45°
 *    en el techo (supuesto).
 *  - Núcleos: dos «ojos» cerrados (sin caladuras, corrección del usuario), cada uno una pieza especial (perfil con sus
 *    celdas como huecos), de la fundación al techo del 46º.
 *  - Columnas del pórtico: 26 tubos rellenos en la elipse del anillo, a 3,5 y 2,75 m de la piel en cada eje (medido en el
 *    10º), que se abren con la panza: un tramo vertical por piso (Ø 900 a Ø 600 mm, docs/leeza-soho). Llevan solo peso.
 *    Las que en un piso caen en el atrio no se dibujan en ese piso. Las columnas del atrio y los cuatro anillos-cinturón
 *    todavía no están.
 *
 * Orientación: «lamina» como en las láminas (el eje largo a 51,5° de x) o «alineada» (el eje largo sobre x).
 */
import type { Muro, Nivel, Proyecto, VerticeContorno } from './modelo';
import { ponerPerfil, type VerticePerfil } from './perfil';
import { ATRIO_BAJO, FI_COLUMNAS, NUCLEO_CENTRO, NUCLEO_CONTORNO, NUCLEO_EJE, NUCLEO_HUECOS, NUCLEO_PASILLO, PERFIL_LEEZA } from './datosLeeza';
import { diferencia, interseccion, union } from './poligonos';

const r2 = (x: number) => Math.round(x * 100) / 100;
const r3 = (x: number) => Math.round(x * 1000) / 1000;
const rad = (g: number) => (g * Math.PI) / 180;
type P = { x: number; y: number };
const rot = (p: P, g: number): P => { const c = Math.cos(rad(g)), s = Math.sin(rad(g)); return { x: p.x * c - p.y * s, y: p.x * s + p.y * c }; };

/** interpolación lineal en una tabla [x, y…] */
function interp(t: number[][], x: number, k: number): number {
  if (x <= t[0][0]) return t[0][k];
  for (let i = 1; i < t.length; i++) if (x <= t[i][0]) { const a = t[i - 1], b = t[i]; return a[k] + ((b[k] - a[k]) * (x - a[0])) / (b[0] - a[0]); }
  return t[t.length - 1][k];
}
/** el eje largo en la lámina (medido en PB, 2º y 10º) */
const GIRO_LAMINA = 51.5;
/** anillo de columnas en el 2º (medido) y distancia de la piel a las columnas (medida en el 10º) */
const ANILLO_2 = { largo: 64.5, corto: 48.2 }, RETIRO = { largo: 3.5, corto: 2.75 };
/** piel (anchos en los dos ejes) a la altura z sobre PB; debajo de 17,2 m baja lineal hasta el anillo de PB más el retiro */
export function pielLeeza(z: number): { largo: number; corto: number } {
  if (z >= PERFIL_LEEZA[0][0]) return { largo: interp(PERFIL_LEEZA, z, 1), corto: interp(PERFIL_LEEZA, z, 2) };
  const base = { largo: ANILLO_2.largo + 2 * RETIRO.largo, corto: ANILLO_2.corto + 2 * RETIRO.corto }, t = Math.max(0, z) / PERFIL_LEEZA[0][0];
  return { largo: base.largo + t * (PERFIL_LEEZA[0][1] - base.largo), corto: base.corto + t * (PERFIL_LEEZA[0][2] - base.corto) };
}
/** anillo de columnas: la piel menos el retiro (y abajo de 17,2 m, del anillo del 2º a ese) */
function anilloLeeza(z: number): { largo: number; corto: number } {
  const z0 = 4.1, z1 = PERFIL_LEEZA[0][0];
  const de = (zz: number) => { const p = pielLeeza(zz); return { largo: p.largo - 2 * RETIRO.largo, corto: p.corto - 2 * RETIRO.corto }; };
  if (z >= z1) return de(z);
  if (z <= z0) return ANILLO_2;
  const t = (z - z0) / (z1 - z0), a = de(z1);
  return { largo: ANILLO_2.largo + t * (a.largo - ANILLO_2.largo), corto: ANILLO_2.corto + t * (a.corto - ANILLO_2.corto) };
}
/** atrio: ancho (m) y dirección (grados, en la lámina) a la altura z. Abajo, el ancho medido sobre las líneas del usuario
 * (2º: 8,5 m; 7º: 15,1 m; sigue la recta hasta los 19 m del 10º); el 1º como el 2º */
const ANCHO_ATRIO = [[0, 8.5], [4.1, 8.5], [37.7, 19], [150, 19], [190.5, 13]];
/** dirección del atrio: medida en el 2º (131,7°) y el 10º (136,6°); de ahí lineal hasta girar 45° en el techo (supuesto) */
const DIR_ATRIO = [[0, 131.1], [4.1, 131.7], [37.7, 136.6], [190.5, 176.1]];
export const atrioLeeza = (z: number) => ({ ancho: interp(ANCHO_ATRIO, z, 1), dir: interp(DIR_ATRIO, z, 1) });

/** elipse (contorno antihorario) con el eje largo girado «giro» grados */
function elipse(largo: number, corto: number, giro: number, n = 96): P[] {
  return Array.from({ length: n }, (_, k) => { const t = (2 * Math.PI * k) / n; return rot({ x: (largo / 2) * Math.cos(t), y: (corto / 2) * Math.sin(t) }, giro); });
}
/** un núcleo (o su pasillo) en los ejes de la lámina: el de arriba (sg = 1) o el de abajo, girado 180° (sg = −1) */
function enLamina(pts: [number, number][], sg: number): P[] {
  const e1 = { x: NUCLEO_EJE[0], y: NUCLEO_EJE[1] }, e2 = { x: -e1.y, y: e1.x };
  return pts.map(([u, t]) => ({ x: sg * (NUCLEO_CENTRO[0] + u * e1.x + t * e2.x), y: sg * (NUCLEO_CENTRO[1] + u * e1.y + t * e2.y) }));
}
const anillo = (v: P[]): [number, number][] => v.map(p => [p.x, p.y]);
const areaP = (v: P[]) => v.reduce((s, a, i) => { const b = v[(i + 1) % v.length]; return s + a.x * b.y - b.x * a.y; }, 0) / 2;

/**
 * losa de un piso, en los ejes de la lámina: la elipse menos la franja del atrio (|s| < h, s = distancia a la línea del
 * atrio), más el pasillo de 3 m alrededor de cada núcleo (la losa llega siempre hasta ahí), recortado a la elipse. Quedan
 * dos mitades separadas; para que la losa sea un solo contorno se unen con una costura de ancho cero entre sus dos
 * vértices de la piel más cercanos (una punta del atrio, tapada por la fachada) (el contorno va y vuelve por la misma línea, como hace la triangulación con los huecos).
 */
/** hasta dónde llega el borde de la franja (s = h) dentro de la elipse, del lado d > 0 (m) */
function finDeFranja(largo: number, corto: number, giro: number, dirAtrio: number, h: number): number {
  // la elipse en el marco de la franja: x = d·cos(φ) − s·sin(φ), y = d·sin(φ) + s·cos(φ) en los ejes de la elipse
  const f = rad(dirAtrio - giro), a = largo / 2, b = corto / 2, c = Math.cos(f), sn = Math.sin(f);
  // (d·c − h·sn)²/a² + (d·sn + h·c)²/b² = 1 → A·d² + B·d + C = 0
  const A = c * c / (a * a) + sn * sn / (b * b), B = 2 * h * (-c * sn / (a * a) + sn * c / (b * b)), C = (h * sn) ** 2 / (a * a) + (h * c) ** 2 / (b * b) - 1;
  const D = B * B - 4 * A * C;
  return D > 0 ? (-B + Math.sqrt(D)) / (2 * A) : 0;
}
/**
 * cuánto se mete el lóbulo más allá del borde de la franja, a la altura z (m), del 10º para arriba: 4,3 m en el 10º
 * (curvas del usuario) y en proporción al ancho de la franja (supuesto: no hay plantas). Del 9º para abajo el borde
 * viene medido piso por piso (ATRIO_BAJO)
 */
export function flechaLobulo(h: number): number {
  return LOBULO_10.flecha * (h / LOBULO_10.h);
}
/**
 * los dos «lóbulos» del atrio (medidos en el 10º sobre las curvas que marcó el usuario): en cada mitad, entre las dos
 * columnas del atrio de ese lado, el borde de la losa se mete en curva unos 4,3 m más allá del borde de la franja. En
 * el 10º, del lado s > 0 van de d = 8,6 a 24,6 m (el otro, simétrico respecto del centro). En los otros pisos se toman
 * en proporción: a lo largo, respecto de dónde llega la franja a la piel; hacia adentro, respecto del ancho de la franja
 */
const LOBULO_10 = { d0: 8.6, d1: 24.6, flecha: 4.3, h: 9.5, fin: 0 };
function lobulos(largo: number, corto: number, giro: number, dirAtrio: number, h: number, flecha?: number): P[][] {
  if (!LOBULO_10.fin) { const p = pielLeeza(37.7); LOBULO_10.fin = finDeFranja(p.largo - 0.6, p.corto - 0.6, GIRO_LAMINA, 136.6, LOBULO_10.h); }
  const k = finDeFranja(largo, corto, giro, dirAtrio, h) / LOBULO_10.fin;
  if (!(k > 0)) return [];
  const d0 = LOBULO_10.d0 * k, d1 = LOBULO_10.d1 * k, f = flecha ?? LOBULO_10.flecha * (h / LOBULO_10.h), dm = (d0 + d1) / 2, mw = (d1 - d0) / 2;
  const curva: P[] = [];
  for (let i = 0; i <= 24; i++) { const d = d0 + ((d1 - d0) * i) / 24; curva.push({ x: d, y: h + f * (1 - ((d - dm) / mw) ** 2) }); }
  const uno = [...curva, { x: d1, y: h - 0.5 }, { x: d0, y: h - 0.5 }];
  return [uno, uno.map(q => ({ x: -q.x, y: -q.y }))].map(v => v.map(q => rot(q, dirAtrio)));
}

export function losaConAtrio(largo: number, corto: number, giro: number, dirAtrio: number, ancho: number, flecha?: number): P[] {
  const el = elipse(largo, corto, giro, 144);
  const L = 400, h = ancho / 2, franja = [{ x: -L, y: -h }, { x: L, y: -h }, { x: L, y: h }, { x: -L, y: h }].map(p => rot(p, dirAtrio));
  return losaSinVacio(largo, corto, giro, el, [franja, ...lobulos(largo, corto, giro, dirAtrio, h, flecha)]);
}
/**
 * losa de los pisos 1º a 9º: la elipse menos el vacío del atrio medido piso por piso (ATRIO_BAJO: distancia del centro
 * al borde cada 1°; 0 = la punta, donde el vacío llega a la piel), más el pasillo de los núcleos
 */
export function losaDesdePerfil(largo: number, corto: number, giro: number, r: number[]): P[] {
  const el = elipse(largo, corto, giro, 144);
  // en la punta (r = 0) el borde sigue derecho hasta salir de la piel: se prolonga la dirección de los últimos grados
  const q = (k: number): P | null => { const rr = r[((k % 180) + 180) % 180], t = rad(k); return rr > 0 ? { x: rr * Math.cos(t), y: rr * Math.sin(t) } : null; };
  const lejos = (a: P, b: P): P => { const dx = b.x - a.x, dy = b.y - a.y, n = Math.hypot(dx, dy) || 1; return { x: b.x + (dx / n) * 80, y: b.y + (dy / n) * 80 }; };
  const vacio: P[] = [];
  for (let k = 0; k < 360; k++) {
    const p = q(k);
    if (p) { vacio.push(p); continue; }
    if (q(k - 1)) vacio.push(lejos(q(k - 4)!, q(k - 1)!));
    if (q(k + 1)) vacio.push(lejos(q(k + 4)!, q(k + 1)!));
  }
  return losaSinVacio(largo, corto, giro, el, [vacio]);
}
/** la elipse menos los vacíos, más el pasillo de los núcleos, recortada a la elipse y cosida en un solo contorno */
function losaSinVacio(largo: number, corto: number, giro: number, el: P[], vacios: P[][]): P[] {
  const mitades = diferencia([anillo(el)], ...vacios.map(v => [anillo(v)]));
  const conPasillo = mitades && union(mitades, [anillo(enLamina(NUCLEO_PASILLO, 1))], [anillo(enLamina(NUCLEO_PASILLO, -1))]);
  const losa = conPasillo && interseccion(conPasillo, [anillo(el)]);
  if (!losa || !losa.length) return el;
  // los anillos exteriores (sin huecos), antihorarios, de mayor a menor
  const partes = losa.map(pol => { const v = pol[0].slice(0, -1).map(([x, y]) => ({ x, y })); return areaP(v) < 0 ? v.reverse() : v; })
    .filter(v => v.length >= 3).sort((a, b) => areaP(b) - areaP(a));
  // la costura va por la piel (queda tapada por la fachada): entre los vértices que están sobre la elipse
  const enPiel = (q: P) => { const r = rot(q, -giro); return (r.x / (largo / 2)) ** 2 + (r.y / (corto / 2)) ** 2 > 0.97; };
  let out = partes[0];
  for (const v of partes.slice(1)) {
    // la costura: los dos vértices de la piel más cercanos entre lo armado y la parte nueva (si no hay, los más cercanos)
    let ia = 0, ib = 0, dm = Infinity;
    for (const soloPiel of [true, false]) {
      out.forEach((a, i) => v.forEach((b, j) => {
        if (soloPiel && !(enPiel(a) && enPiel(b))) return;
        const d = (a.x - b.x) ** 2 + (a.y - b.y) ** 2; if (d < dm) { dm = d; ia = i; ib = j; }
      }));
      if (dm < Infinity) break;
    }
    const A = [...out.slice(ia), ...out.slice(0, ia)], B = [...v.slice(ib), ...v.slice(0, ib)];
    out = [...A, A[0], ...B, B[0]];
  }
  return out;
}

const COTAS = [0, 4.1, 9.0, 13.1, 17.2, 21.3, 25.4, 29.5, 33.6, 37.7, 41.8, 45.9, 50.0, 55.1, 59.2, 63.3, 67.4, 71.5, 75.6, 79.7, 83.8, 87.9, 92.0, 96.1,
  101.8, 105.9, 110.0, 114.1, 118.2, 122.3, 126.4, 130.5, 134.6, 138.7, 142.8, 147.9, 152.0, 156.1, 160.2, 164.3, 168.4, 172.5, 176.6, 180.7, 184.8, 190.5];
const SUBSUELOS: [string, number][] = [['B1', -6.9], ['B2', -11.9], ['B3', -15.6], ['B4', -19.3]];
const CINTURONES = new Set([13, 14, 24, 25, 35, 36, 45, 46]);
/** diámetro de las columnas del pórtico (docs/leeza-soho: recomendado con la carga por gravedad) */
const diametro = (z: number) => (z < 50 ? 0.9 : z < 96.1 ? 0.8 : z < 142.8 ? 0.7 : 0.6);

export type OrientacionLeeza = 'lamina' | 'alineada';

export function ejemploLeeza(orientacion: OrientacionLeeza = 'alineada'): Proyecto {
  // giro de todo el modelo respecto de la lámina: «alineada» lleva el eje largo sobre x
  const G = orientacion === 'lamina' ? 0 : -GIRO_LAMINA;
  const giroPiel = GIRO_LAMINA + G;
  const pt = (p: P): VerticeContorno => { const q = rot(p, G); return { x: r3(q.x), y: r3(q.y) }; };
  const ancho = (largo: number, corto: number) => {
    // B y L: la caja de la elipse girada (lo que ve cada viento)
    const t = rad(giroPiel), a = largo / 2, b = corto / 2;
    return { B: r2(2 * Math.sqrt((a * Math.cos(t)) ** 2 + (b * Math.sin(t)) ** 2)), L: r2(2 * Math.sqrt((a * Math.sin(t)) ** 2 + (b * Math.cos(t)) ** 2)) };
  };
  const niveles: Nivel[] = [];
  for (let k = COTAS.length - 1; k >= 0; k--) {
    const z = COTAS[k], zArriba = COTAS[k + 1] ?? z, pM = pielLeeza((z + zArriba) / 2), pZ = pielLeeza(z);
    const at = atrioLeeza(z), piso = k + 1;
    // la losa, 0,3 m adentro de la piel; también el techo del 46º deja el atrio abierto (lo cierra la cubierta de vidrio,
    // que es carpintería)
    // del 1º al 9º, el borde medido piso por piso sobre las líneas del usuario (el 1º como el 2º); del 10º para arriba,
    // la franja con sus lóbulos
    const losa = piso <= 9
      ? losaDesdePerfil(pZ.largo - 0.6, pZ.corto - 0.6, GIRO_LAMINA, ATRIO_BAJO[Math.max(2, piso)])
      : losaConAtrio(pZ.largo - 0.6, pZ.corto - 0.6, GIRO_LAMINA, at.dir, at.ancho, flechaLobulo(at.ancho / 2));
    const nombre = piso === 46 ? 'F46 techo y máquinas (+190,50)' : `F${piso}${piso === 1 ? ' PB, vestíbulo' : CINTURONES.has(piso) ? ' refugio e instalaciones' : ''} (+${z.toFixed(2).replace('.', ',')})`;
    niveles.push({ nombre, cota: z, ...ancho(pM.largo, pM.corto), silueta: losa.map(pt), carpinteria: elipse(pZ.largo, pZ.corto, GIRO_LAMINA, 72).map(pt) });
  }
  const pb = pielLeeza(0);
  for (const [n, z] of SUBSUELOS) niveles.push({ nombre: `${n} (${z.toFixed(1).replace('.', ',')})`, cota: z, ...ancho(pb.largo, pb.corto), silueta: elipse(pb.largo, pb.corto, GIRO_LAMINA, 72).map(pt) });

  const muros: Muro[] = [];
  const base = (id: string, extra: Partial<Muro>): Muro => ({ id, dir: 'Y', x: 0, y: 0, largo: 1, espesor: 1, llega: true, areaInf: 0, piezaA: '', pegadoA: '', piezaB: '', pegadoB: '', ...extra } as Muro);
  // núcleos: cada «ojo» una pieza especial (el contorno de los muros y sus celdas como huecos), del fondo al techo
  const e1 = { x: NUCLEO_EJE[0], y: NUCLEO_EJE[1] }, e2 = { x: -e1.y, y: e1.x };
  const aTorre = (u: number, t: number, sg: number): VerticePerfil => pt({ x: sg * (NUCLEO_CENTRO[0] + u * e1.x + t * e2.x), y: sg * (NUCLEO_CENTRO[1] + u * e1.y + t * e2.y) });
  const area = (v: P[]) => v.reduce((s, a, i) => { const b = v[(i + 1) % v.length]; return s + a.x * b.y - b.x * a.y; }, 0) / 2;
  const orientar = (v: VerticePerfil[], antihorario: boolean) => ((area(v) > 0) === antihorario ? v : [...v].reverse());
  for (const [nombre, sg] of [['N', 1], ['S', -1]] as const) {
    const v = orientar(NUCLEO_CONTORNO.map(([u, t]) => aTorre(u, t, sg)), true);
    const huecos = NUCLEO_HUECOS.map(h => orientar(h.map(([u, t]) => aTorre(u, t, sg)), false));
    // la mitad de la losa de cada piso baja por los núcleos: unos 865 m² por núcleo (supuesto)
    muros.push(ponerPerfil(base(`Núcleo ${nombre}`, { areaInf: 865, piezaA: `Núcleo ${nombre}`, piezaB: `Núcleo ${nombre} B`, zHasta: 190.5 }), { v, huecos }));
  }
  // columnas del pórtico: un tramo vertical por piso, en la elipse del anillo a la altura del medio del tramo
  const cotasCol = [-19.3, ...COTAS];
  FI_COLUMNAS.forEach((fi, j) => {
    for (let k = 0; k + 1 < cotasCol.length; k++) {
      const z0 = cotasCol[k], z1 = cotasCol[k + 1], zm = Math.max(0, (z0 + z1) / 2);
      const an = anilloLeeza(z0 < 0 ? 0 : zm), at = atrioLeeza(zm);
      const p = rot({ x: (an.largo / 2) * Math.cos(rad(fi)), y: (an.corto / 2) * Math.sin(rad(fi)) }, GIRO_LAMINA);
      // en el atrio de ese piso no hay columna del pórtico
      if (z0 >= 0 && Math.abs(rot(p, -at.dir).y) < at.ancho / 2 + 0.6) continue;
      const D = diametro(Math.max(z0, 0)), q = pt(p);
      muros.push(base(`C${j + 1}·${k}`, { tipo: 'tubo-circ', x: q.x, y: q.y, largo: D, espesor: D / 2, areaInf: 60, soloGravedad: true,
        ...(z0 < 0 ? { zHasta: z1 } : { llega: false, zDesde: z0, zHasta: z1 }) }));
    }
  });
  return {
    version: 1,
    nombre: `Leeza SOHO (Pekín, 2019) · modelo aproximado · ${orientacion === 'lamina' ? 'como en la lámina' : 'eje largo sobre x'}`,
    alumno: '',
    calculo: { metodo: 'cirsoc' },
    // Pekín: viento supuesto (el 102-25 no tiene la ciudad)
    sitio: { V: 38, Kd: 0.85, I: 1, zg: 457, alfa: 5, Kzt: 1, G: 0.85, Cpb: 0.8, Cps: -0.5, GCpi: 0.18 },
    niveles,
    // platea de los 4 subsuelos (supuesto: unos 100 × 100 m) y la tensión del suelo (supuesto)
    fundacion: { b1: 100, a1: 100, sigmaAdm: 4 },
    hormigon: 'H50',
    muros,
  } as Proyecto;
}
