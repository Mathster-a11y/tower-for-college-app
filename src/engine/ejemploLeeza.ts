/**
 * Leeza SOHO (Zaha Hadid Architects, Pekín, 2019) · modelo aproximado, para ver en el 3D antes de sumarlo a los ejemplos.
 * Relevamiento y decisiones en docs/leeza-soho/ (los números salen de datosLeeza.ts).
 *
 *  - Piel: cilindro elíptico con panza (cortes B-B y A-A, de 75 × 58 m a 17 m de altura a 84,8 × 68,5 m entre los 92 y
 *    los 106 m). Debajo de los 17 m la base se mete hasta el anillo de columnas de PB más 3 m (supuesto).
 *  - Atrio: una franja por el centro que corta cada losa en dos mitades (unidas por una tira de 0,3 m en una punta, para
 *    que cada losa sea un solo contorno). Ancho de 10 m en el 2º y 19 m en el 10º (columnas del atrio), 19 m hasta los
 *    150 m y 13 m arriba (supuesto); gira 45° antihorario de abajo arriba desde 131,5° (supuesto, a revisar).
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
import { FI_COLUMNAS, NUCLEO_CENTRO, NUCLEO_CONTORNO, NUCLEO_EJE, NUCLEO_HUECOS, PERFIL_LEEZA } from './datosLeeza';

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
/** atrio: ancho (m) y dirección (grados, en la lámina) a la altura z */
const ANCHO_ATRIO = [[0, 9], [4.1, 10], [37.7, 19], [150, 19], [190.5, 13]];
export const atrioLeeza = (z: number) => ({ ancho: interp(ANCHO_ATRIO, z, 1), dir: 131.5 + (45 * Math.min(Math.max(z, 0), 190.5)) / 190.5 });

/** elipse (contorno antihorario) con el eje largo girado «giro» grados */
function elipse(largo: number, corto: number, giro: number, n = 96): P[] {
  return Array.from({ length: n }, (_, k) => { const t = (2 * Math.PI * k) / n; return rot({ x: (largo / 2) * Math.cos(t), y: (corto / 2) * Math.sin(t) }, giro); });
}
/**
 * losa: la elipse menos la ranura del atrio (franja |s| < h, con s la distancia a la línea del atrio), abierta hacia una
 * punta y cerrada en la otra por una tira de 0,3 m (así la losa es un solo contorno)
 */
export function losaConAtrio(largo: number, corto: number, giro: number, dirAtrio: number, ancho: number): P[] {
  const h = ancho / 2, el = elipse(largo, corto, giro, 144);
  // marco de la franja: d a lo largo del atrio, s a través
  const aF = (p: P) => { const q = rot(p, -dirAtrio); return { d: q.x, s: q.y }; };
  const deF = (d: number, s: number) => rot({ x: d, y: s }, dirAtrio);
  const F = el.map(aF);
  // la tira queda en la punta d > 0: dTira = donde la piel cruza s = ±h de ese lado, menos 0,3 m
  const dCruce = (sg: number) => {
    let mejor = -Infinity;
    for (let i = 0; i < F.length; i++) {
      const a = F[i], b = F[(i + 1) % F.length];
      if ((a.s - sg * h) * (b.s - sg * h) <= 0 && a.s !== b.s) { const t = (sg * h - a.s) / (b.s - a.s), d = a.d + t * (b.d - a.d); if (d > mejor) mejor = d; }
    }
    return mejor;
  };
  const dTira = Math.min(dCruce(1), dCruce(-1)) - 0.3;
  if (!isFinite(dTira) || dTira <= 0) return el;        // el atrio no corta la planta: la elipse entera
  const enRanura = (q: { d: number; s: number }) => Math.abs(q.s) < h && q.d < dTira;
  // arranca en un vértice fuera de la ranura y recorre en sentido antihorario
  const i0 = F.findIndex(q => !enRanura(q));
  const out: P[] = [];
  for (let k = 0; k < F.length; k++) {
    const i = (i0 + k) % F.length, a = F[i], b = F[(i + 1) % F.length];
    if (!enRanura(a)) out.push(deF(a.d, a.s));
    if (!enRanura(a) && enRanura(b)) {
      // entra a la ranura por el lado s = +h (o −h): hasta la tira y vuelve por el otro lado
      const sg = Math.sign(a.s) || 1, t = (sg * h - a.s) / (b.s - a.s), d = a.d + t * (b.d - a.d);
      out.push(deF(d, sg * h), deF(dTira, sg * h), deF(dTira, -sg * h));
      // salida: el primer tramo que vuelve a quedar fuera
      for (let j = 1; j < F.length; j++) {
        const c = F[(i + j) % F.length], e = F[(i + j + 1) % F.length];
        if (enRanura(c) && !enRanura(e)) { const t2 = (-sg * h - c.s) / (e.s - c.s), d2 = c.d + t2 * (e.d - c.d); out.push(deF(d2, -sg * h)); k = k + j; break; }
      }
    }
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
    const losa = losaConAtrio(pZ.largo - 0.6, pZ.corto - 0.6, GIRO_LAMINA, at.dir, at.ancho);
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
