/**
 * Corte de fachada con detalle constructivo (escala 1:20 o 1:25): el borde de la torre cortado en vertical por la
 * fachada sur, en tres tramos unidos con líneas de corte, como se dibuja en arquitectura:
 *   1 · arranque: la platea, el terreno (y el muro de contención si hay subsuelos) y la planta baja;
 *   2 · piso tipo: la losa del piso y la de arriba con la carpintería entre las dos;
 *   3 · coronamiento: la azotea con la cubierta y el parapeto.
 * Lo que sale del modelo: los niveles y sus alturas, el espesor y el tipo de cada losa (maciza, nervurada con su
 * relleno, viguetas, colaborante), las vigas de borde, la carpintería (por losa o muro cortina, el retiro, el perfil
 * de los marcos, el antepecho y el dintel opacos, los travesaños intermedios), las barandas (su material y alto) y la
 * platea (su vuelo). Lo que el modelo no guarda va con medidas habituales, dichas en la tabla de referencias:
 * terminaciones del piso (12 cm), cielorraso suspendido (plenos de 35 cm), cubierta, vereda y el espesor de la
 * platea (a definir por cálculo).
 */
import type { Proyecto } from '../engine/modelo';
import { plantaDeNivel, puntosSilueta } from '../engine/silueta';
import { tramoLosaEn, espesorLosaEn, NOMBRE_RELLENO } from '../engine/losasTipo';
import { MARCO_POR_DEFECTO, tramoEn, type MarcoCarpinteria } from '../engine/carpinteria';
import { ladoMasCercano, ladosValidos, ALTO_BARANDA, ESPESOR_ANTEPECHO, NOMBRE_BARANDA } from '../engine/barandas';
import { vigasDe, enCota, ejeViga } from '../engine/entrepiso';
import { gruposDePlantas } from './generar';
import { fm, nombreCorto, type Dibujo, type Entidad, type NombreCapa, type P, type Relleno } from './dibujo';
import { interseccion } from '../engine/poligonos';

/** las medidas habituales de lo que el modelo no guarda (m) */
export const DETALLE = {
  piso: 0.02, carpeta: 0.03, contrapiso: 0.07,     // = 0,12 de terminaciones sobre la losa
  plenoCielorraso: 0.35, placaYeso: 0.0125,
  dvh: { ext: 0.006, camara: 0.012, int: 0.006 },  // doble vidriado hermético 6 + 12 + 6
  separacionMuroCortina: 0.05,                      // del canto de la losa a la cara interior del montante
  platea: 1.0, limpieza: 0.05, vereda: 0.1, contrapisoVereda: 0.1,
  muroContencion: 0.25, parapeto: 1.0,
};
/** una medida en centímetros, redondeada (12, 7,5) */
const cm = (m: number) => (Math.round(m * 1000) / 10).toString().replace('.', ',');
const TERM = DETALLE.piso + DETALLE.carpeta + DETALLE.contrapiso;

interface Ref { s: string; p: P }

/** el punto de la fachada sur por donde pasa el corte (para ubicar una viga de borde en una prueba) */
export function puntoDelCorte(p: Proyecto, i: number): P {
  const ps = puntosSilueta(plantaDeNivel(p, i).silueta, 3);
  let q: P | null = null;
  ps.forEach((a, k) => { const b = ps[(k + 1) % ps.length]; if ((a.x <= 0) !== (b.x <= 0)) { const t = a.x / (a.x - b.x), y = a.y + (b.y - a.y) * t; if (!q || y < q.y) q = { x: 0, y }; } });
  return q ?? ps.reduce((m, x) => (x.y < m.y ? x : m), ps[0]);
}

/** los detalles ampliados del corte de fachada (1:5): el pie de la carpintería, su dintel y el parapeto de la azotea */
export type Ampliado = 'umbral' | 'dintel' | 'parapeto';
const NOMBRE_AMPLIADO: Record<Ampliado, string> = { umbral: 'Detalle 1 · Umbral', dintel: 'Detalle 2 · Dintel', parapeto: 'Detalle 3 · Parapeto' };

export function corteFachada(p: Proyecto, o: { escala?: number; ampliado?: Ampliado } = {}): Dibujo {
  const esc = o.escala ?? 20, mm = esc / 1000;          // 1 mm del papel, en metros
  const E: Entidad[] = [], refs: Ref[] = [];
  // dónde está cada encuentro en el dibujo (para recortar los detalles ampliados)
  const anclas: Partial<Record<Ampliado, number>> = {};
  const XI = -2.1;                                      // hasta dónde se dibuja el interior
  const ord = p.niveles.map((n, i) => ({ n, i })).sort((a, b) => a.n.cota - b.n.cota);
  const sobre = ord.filter(x => x.n.cota >= -1e-6);
  const zFondo = ord[0].n.cota, hayS = zFondo < -0.5;
  const iPB = (sobre[0] ?? ord[0]).i, zPB = p.niveles[iPB].cota;
  const arriba = (i: number) => { const k = ord.findIndex(x => x.i === i); return ord[k + 1]?.i ?? null; };
  const iTope = ord[ord.length - 1].i, zTope = p.niveles[iTope].cota;
  // el piso tipo: el primero del grupo más repetido sobre PB (o el de arriba de PB)
  const gs = gruposDePlantas(p).filter(g => p.niveles[g.i].cota > 0.5 && g.i !== iTope).sort((a, b) => b.niveles.length - a.niveles.length);
  const iTipo = gs[0]?.i ?? arriba(iPB) ?? iPB, iTipoArr = arriba(iTipo) ?? iTope;

  // ---- el borde de la fachada sur en cada nivel (donde la recta x = 0 corta la silueta más abajo)
  const bordeSur = (i: number) => {
    const sil = plantaDeNivel(p, i).silueta, ps = puntosSilueta(sil, 3);
    let q: P | null = null;
    ps.forEach((a, k) => { const b = ps[(k + 1) % ps.length]; if ((a.x <= 0) !== (b.x <= 0)) { const t = a.x / (a.x - b.x), y = a.y + (b.y - a.y) * t; if (!q || y < q.y) q = { x: 0, y }; } });
    q ??= ps.reduce((m, x) => (x.y < m.y ? x : m), ps[0]);
    return { q: q as P, sil };
  };
  const baranda = (i: number) => {
    const n = p.niveles[i], b = n.barandas; if (!b) return null;
    const { q, sil } = bordeSur(i), { k } = ladoMasCercano(sil, q);
    return ladosValidos(b, sil.length).includes(k) ? b : null;
  };
  const vigaBorde = (i: number) => {
    const z = p.niveles[i].cota, { q } = bordeSur(i);
    return vigasDe(p).filter(v => enCota(v, z)).find(v => {
      const ps = ejeViga(v);
      for (let j = 0; j + 1 < ps.length; j++) {
        const a = ps[j], b = ps[j + 1], dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
        if (Math.hypot(a.x + t * dx - q.x, a.y + t * dy - q.y) <= v.ancho / 2 + 0.35) return true;
      }
      return false;
    }) ?? null;
  };
  const marco: MarcoCarpinteria = { ...MARCO_POR_DEFECTO, ...(p.marcoVista ?? {}), ...(p.paneleria?.marco ?? {}) };
  const caraT = marco.caraT ?? marco.cara, prof = Math.max(0.05, marco.prof);

  // ---- un tramo: las cotas reales z se llevan al dibujo con Y(z) = y0 + z − z0, y lo de fuera del tramo se recorta
  let y0 = 0, z0 = 0, zLo = 0, zHi = 0;
  const Y = (z: number) => y0 + z - z0;
  const recorte = (za: number, zb: number): [number, number] | null => { const a = Math.max(za, zLo), b = Math.min(zb, zHi); return b - a > 1e-6 ? [a, b] : null; };
  const area = (pts: P[], relleno: Relleno, capa: NombreCapa = 'corte') => E.push({ t: 'area', pts, relleno, capa });
  /** un rectángulo en x y en cotas z (recortado al tramo) */
  const R = (x0: number, za: number, x1: number, zb: number, relleno: Relleno, capa: NombreCapa = 'corte') => {
    const r = recorte(Math.min(za, zb), Math.max(za, zb)); if (!r) return false;
    area([{ x: x0, y: Y(r[0]) }, { x: x1, y: Y(r[0]) }, { x: x1, y: Y(r[1]) }, { x: x0, y: Y(r[1]) }], relleno, capa); return true;
  };
  const Lz = (x0: number, za: number, x1: number, zb: number, capa: NombreCapa) => {
    if (Math.abs(za - zb) < 1e-9) { if (za >= zLo - 1e-9 && za <= zHi + 1e-9) E.push({ t: 'linea', a: { x: x0, y: Y(za) }, b: { x: x1, y: Y(zb) }, capa }); return; }
    const r = recorte(Math.min(za, zb), Math.max(za, zb)); if (!r) return;
    const f = (z: number) => x0 + ((x1 - x0) * (z - za)) / (zb - za);
    E.push({ t: 'linea', a: { x: f(r[0]), y: Y(r[0]) }, b: { x: f(r[1]), y: Y(r[1]) }, capa });
  };
  const ref = (s: string, x: number, z: number) => { if (z >= zLo - 1e-6 && z <= zHi + 1e-6) refs.push({ s, p: { x, y: Y(z) } }); };
  /** línea de corte (interrupción) horizontal de x0 a x1 a la cota z, con el quiebre en el medio */
  const quiebreH = (z: number, x0: number, x1: number) => {
    const y = Y(z), xm = (x0 + x1) / 2, a = 4 * mm;
    E.push({ t: 'poli', pts: [{ x: x0, y }, { x: xm - a, y }, { x: xm - a / 2, y: y + a }, { x: xm + a / 2, y: y - a }, { x: xm + a, y }, { x: x1, y }], cerrada: false, capa: 'vista' });
  };
  const quiebreV = (x: number, za: number, zb: number) => {
    const r = recorte(za, zb); if (!r) return;
    const ya = Y(r[0]) - 3 * mm, yb = Y(r[1]) + 3 * mm, ym = (ya + yb) / 2, a = 3 * mm;
    E.push({ t: 'poli', pts: [{ x, y: ya }, { x, y: ym - a }, { x: x - a, y: ym - a / 2 }, { x: x + a, y: ym + a / 2 }, { x, y: ym + a }, { x, y: yb }], cerrada: false, capa: 'vista' });
  };
  const nivel = (z: number, nombre: string, x = XI + 0.12) => { if (z >= zLo - 1e-6 && z <= zHi + 1e-6) E.push({ t: 'nivel', p: { x, y: Y(z) }, valor: z, capa: 'cotas', lado: 'der', nombre }); };
  const cotaV = (za: number, zb: number, x: number) => { const r = recorte(za, zb); if (r && r[1] - r[0] > 0.015) E.push({ t: 'cota', a: { x, y: Y(r[0]) }, b: { x, y: Y(r[1]) }, d: 0, capa: 'cotas', texto: fm(r[1] - r[0]) }); };

  // ---- la losa de un nivel (con sus terminaciones o la cubierta) y el cielorraso de abajo
  /** dónde termina el piso terminado hacia afuera (contra el marco de la carpintería o el borde) */
  const losa = (i: number, opc: { cubierta?: boolean; finPiso: number; cielorraso?: boolean; z?: number }) => {
    const z = opc.z ?? p.niveles[i].cota, e = espesorLosaEn(p, z), t = tramoLosaEn(p, z), zs = z - TERM, zi = zs - e;
    // el piso terminado (o la cubierta de la azotea)
    if (opc.cubierta) {
      // de abajo hacia arriba: barrera de vapor, aislación térmica, contrapiso con pendiente, carpeta, membrana, baldosas
      const capas: [number, Relleno, string][] = [[0.04, 'aislacion', 'Aislación térmica: poliestireno expandido 4 cm sobre barrera de vapor (film de polietileno 200 µm)'],
        [0.045, 'mortero', 'Contrapiso de hormigón alivianado con pendiente mínima 1,5 % hacia los embudos'], [0.01, 'mortero', 'Carpeta de nivelación 1 cm'],
        [0.005, 'metal', 'Membrana asfáltica 4 mm con aluminio, solapes de 10 cm; sube 20 cm por el parapeto'], [0.02, 'claro', 'Baldosas cerámicas de azotea 2 cm sobre mortero']];
      let zz = zs;
      capas.forEach(([h, r, s], k) => { R(XI, zz, opc.finPiso, zz + h, r, 'contorno'); ref(s, XI + 0.5 + k * 0.28, zz + h / 2); zz += h; });
      Lz(XI, zs + 0.002, opc.finPiso, zs + 0.002, 'contorno');
    } else {
      R(XI, zs, opc.finPiso, zs + DETALLE.contrapiso, 'mortero', 'contorno'); ref('Contrapiso de hormigón alivianado 7 cm', XI + 0.6, zs + DETALLE.contrapiso / 2);
      R(XI, zs + DETALLE.contrapiso, opc.finPiso, zs + DETALLE.contrapiso + DETALLE.carpeta, 'mortero', 'contorno'); ref('Carpeta de cemento 3 cm', XI + 0.95, zs + DETALLE.contrapiso + DETALLE.carpeta / 2);
      R(XI, z - DETALLE.piso, opc.finPiso, z, 'claro', 'contorno'); ref('Piso: porcelanato 2 cm pegado con adhesivo', XI + 1.3, z - DETALLE.piso / 2);
    }
    // una viga de borde descolgada corta el cielorraso y la chapa colaborante en su cara
    const vB = vigaBorde(i), xViga = vB && vB.tipo === 'descolgada' ? -vB.ancho : 0;
    // la losa: maciza, nervurada (nervios con su relleno), viguetas o colaborante
    const tipo = t?.tipo ?? 'maciza', nom = t ? (tipo === 'maciza' ? 'maciza' : tipo === 'sinVigas' ? 'sin vigas' : tipo) : 'maciza';
    if (tipo === 'nervurada' && t?.nervurada) {
      const nv = t.nervurada, capa = Math.min(nv.capa, e), s = Math.max(nv.b + 0.05, nv.s), relleno: Relleno = nv.relleno === 'eps' ? 'aislacion' : nv.relleno === 'ceramico' ? 'ceramico' : null;
      R(XI, zs - capa, 0, zs, 'hormigon');
      // macizado de borde de 30 cm y nervios cada s hacia adentro
      const xm = -0.3; R(xm, zi, 0, zs - capa, 'hormigon');
      for (let x = xm - s; x > XI; x -= s) { R(Math.max(XI, x - nv.b / 2), zi, x + nv.b / 2, zs - capa, 'hormigon'); if (relleno) R(Math.max(XI, x + nv.b / 2), zi, Math.min(xm, x + s - nv.b / 2), zs - capa, relleno, 'vista'); }
      ref(`Losa ${nv.sistema === 'viguetas' ? 'de viguetas pretensadas' : 'nervurada'} ${cm(e)} cm: capa de compresión ${cm(capa)} cm, nervios de ${cm(nv.b)} cm cada ${cm(s)} cm${relleno ? `, ${NOMBRE_RELLENO[nv.relleno]}` : ''}; macizado de borde`, xm - s / 2, zi + (e - capa) / 2);
    } else if (tipo === 'colaborante') {
      R(XI, zi + 0.06, 0, zs, 'hormigon');
      // la chapa trapezoidal (nervios de 6 cm cada 30 cm)
      const pts: P[] = []; for (let x = 0; x > XI; x -= 0.3) pts.push({ x, y: Y(zi) }, { x: x - 0.06, y: Y(zi) }, { x: x - 0.09, y: Y(zi + 0.06) }, { x: x - 0.24, y: Y(zi + 0.06) }, { x: x - 0.27, y: Y(zi) });
      if (zi >= zLo && zi <= zHi) E.push({ t: 'poli', pts: pts.filter(q => q.x >= XI && q.x <= xViga - 0.01), cerrada: false, capa: 'corte' });
      ref(`Losa colaborante ${cm(e)} cm: chapa trapezoidal galvanizada y hormigón con malla`, -0.9, zi + 0.03);
    } else { R(XI, zi, 0, zs, 'hormigon'); ref(`Losa de hormigón armado ${nom} ${cm(e)} cm (H-30)`, -1.6, zi + e / 2); }
    // goterón en el canto de abajo de la losa (corta el agua que corre por el frente)
    if (!opc.cubierta) { Lz(-0.05, zi, -0.03, zi, 'contorno'); }
    // la viga de borde, colgada de la losa
    const v = vB;
    let zFondoTecho = zi;
    if (v && v.tipo !== 'plana') {
      const h = Math.max(e, v.alto);
      if (v.tipo === 'invertida') R(-v.ancho, zs, 0, zi + h, 'hormigon');
      else { R(-v.ancho, zi + e - h, 0, zi, 'hormigon'); zFondoTecho = zi + e - h; }
      ref(`Viga de borde ${v.tipo} ${cm(v.ancho)} × ${cm(v.alto)} cm`, -v.ancho / 2, v.tipo === 'invertida' ? zs + 0.05 : zFondoTecho + 0.1);
    }
    // el cielorraso suspendido de abajo (placas de roca de yeso con su estructura y velas)
    if (opc.cielorraso !== false) {
      const zc = zi - DETALLE.plenoCielorraso;
      const xc = Math.min(opc.finPiso, xViga);
      R(XI, zc - DETALLE.placaYeso, xc, zc, 'yeso', 'contorno');
      for (let x = XI + 0.3; x < xc - 0.1; x += 0.6) Lz(x, zc, x, zi, 'vista');
      ref('Cielorraso suspendido: placa de roca de yeso 12,5 mm, estructura de chapa galvanizada y velas cada 60 cm; pleno para instalaciones', XI + 1.6, zc - DETALLE.placaYeso / 2);
    }
    return { zs, zi, e, zFondoTecho };
  };

  // ---- la carpintería entre el piso z y la losa de arriba, según el tramo (por losa o muro cortina)
  const carpinteria = (i: number, zTecho: number) => {
    const z = p.niveles[i].cota, tr = tramoEn(p, z), modo = tr?.modo ?? (p.niveles[i].carpinteria || p.carpinteriaRetiro != null ? 'losa' : 'losa');
    if (modo === 'sin') return { xFin: 0 };
    const pan = p.paneleria, ant = Math.max(0, pan?.antepecho ?? 0), dint = Math.max(0, pan?.dintel ?? 0), interm = Math.max(0, Math.round(pan?.intermedios ?? 0));
    const dv = DETALLE.dvh, gr = dv.ext + dv.camara + dv.int;
    const vidrio = (xg: number, za: number, zb: number) => {
      // el DVH: dos hojas y la cámara
      R(xg - dv.ext, za, xg, zb, 'vidrio', 'carpinteria'); R(xg - gr, za, xg - gr + dv.int, zb, 'vidrio', 'carpinteria');
      Lz(xg - dv.ext, za, xg - dv.ext, zb, 'lejos'); Lz(xg - gr + dv.int, za, xg - gr + dv.int, zb, 'lejos');
    };
    const opaco = (xg: number, za: number, zb: number, s: string) => {
      R(xg - dv.ext, za, xg, zb, 'vidrio', 'carpinteria');
      R(xg - gr - 0.05, za, xg - gr, zb, 'aislacion', 'carpinteria'); R(xg - gr - 0.0525, za, xg - gr - 0.05, zb, 'metal', 'carpinteria');
      ref(s, xg - gr - 0.025, (za + zb) / 2);
    };
    const travesano = (xg: number, zc: number, s?: string) => { R(xg - prof, zc - caraT / 2, xg - gr + 0.004, zc + caraT / 2, 'metal', 'carpinteria'); if (s) ref(s, xg - prof / 2, zc); };
    const nombreMarco = `Carpintería de aluminio ${marco.color ? '' : ''}con ruptura de puente térmico: perfil de ${cm(marco.cara)} cm de cara × ${cm(prof)} cm`;
    const reparto = (za: number, zb: number, xg: number) => {
      // de abajo hacia arriba: antepecho opaco, la visión (con los travesaños intermedios) y el dintel opaco
      let a = za;
      if (ant > 0 && zb - za - ant - dint > 0.3) { opaco(xg, a, a + ant, `Antepecho opaco ${cm(ant)} cm: vidrio templado esmaltado y panel de lana mineral 5 cm con chapa`); a += ant; travesano(xg, a); }
      const b = dint > 0 && zb - a - dint > 0.3 ? zb - dint : zb;
      vidrio(xg, a, b);
      ref(`Doble vidriado hermético ${dv.ext * 1000}+${dv.camara * 1000}+${dv.int * 1000} mm${pan?.vidrio ? ` (${pan.vidrio})` : ''}`, xg - gr / 2, Math.min((a + b) / 2, a + 0.45));
      for (let k = 1; k <= interm; k++) travesano(xg, a + ((b - a) * k) / (interm + 1));
      if (b < zb) { travesano(xg, b); opaco(xg, b, zb, `Dintel opaco ${cm(dint)} cm (tapa la viga y el canto de la losa)`); }
    };
    if (modo === 'continua') {
      // muro cortina por delante de las losas: montantes continuos (se ven), travesaño a la altura de cada losa
      const xg = DETALLE.separacionMuroCortina + prof + gr;
      Lz(xg - gr - prof, zLo, xg - gr - prof, zHi, 'vista'); Lz(xg - gr - 0.004, zLo, xg - gr - 0.004, zHi, 'vista');
      ref(`Muro cortina: montante de aluminio ${cm(marco.cara)} × ${cm(prof)} cm (se ve detrás del plano de corte)`, xg - gr - prof / 2, z + 0.7);
      const e = espesorLosaEn(p, z), zsl = z - TERM - e;
      vidrio(xg, Math.max(zLo, z + 0.05), zTecho - TERM - espesorLosaEn(p, zTecho) - 0.35);
      ref(`Doble vidriado hermético ${dv.ext * 1000}+${dv.camara * 1000}+${dv.int * 1000} mm con silicona estructural`, xg - gr / 2, z + 0.5);
      // el paño ciego (spandrel) frente a la losa de arriba y a la de este piso
      [[zsl - 0.35, z + 0.05], [zTecho - TERM - espesorLosaEn(p, zTecho) - 0.35, zTecho + 0.05]].forEach(([a, b]) => { opaco(xg, a, b, 'Paño ciego (spandrel) frente a la losa: vidrio esmaltado, lana mineral 5 cm y chapa galvanizada'); travesano(xg, b); travesano(xg, a); });
      // anclaje y sello cortafuego en el canto de cada losa
      [z, zTecho].forEach(zz => {
        const ee = espesorLosaEn(p, zz), zsup = zz - TERM, zinf = zsup - ee;
        R(0, zinf, DETALLE.separacionMuroCortina, zsup, 'aislacion', 'contorno');
        ref('Sello cortafuego: lana mineral comprimida con chapa galvanizada y sellador intumescente', DETALLE.separacionMuroCortina / 2, (zinf + zsup) / 2);
        R(-0.25, zsup, DETALLE.separacionMuroCortina + 0.02, zsup + 0.008, 'metal', 'carpinteria'); R(DETALLE.separacionMuroCortina + 0.012, zsup, DETALLE.separacionMuroCortina + 0.02, zsup + 0.12, 'metal', 'carpinteria');
        ref('Anclaje regulable de acero galvanizado: ménsula abulonada a la losa (anclajes químicos)', -0.12, zsup + 0.004);
      });
      return { xFin: 0 };
    }
    // por losa: entre el piso terminado y el fondo de la losa de arriba, retirada del borde
    const ret = Math.max(0, tr?.retiro ?? p.carpinteriaRetiro ?? 0.1), xg = -ret;
    // del piso terminado al fondo de la losa de arriba (o de su viga de borde descolgada)
    const iT = p.niveles.findIndex(n => Math.abs(n.cota - zTecho) < 1e-6), vT = iT >= 0 ? vigaBorde(iT) : null, eT = espesorLosaEn(p, zTecho);
    const zA = z, zB = zTecho - TERM - eT - (vT && vT.tipo === 'descolgada' ? Math.max(0, vT.alto - eT) : 0);
    travesano(xg, zA + caraT / 2, `${nombreMarco}; travesaño inferior sobre umbral con sellador`);
    travesano(xg, zB - caraT / 2, 'Travesaño superior fijado al fondo de la losa con tacos y sellador elástico (junta de dilatación)');
    reparto(zA + caraT, zB - caraT, xg);
    // la babeta del umbral: chapa plegada con pendiente hacia afuera y goterón
    if (zA >= zLo && zA <= zHi) E.push({ t: 'poli', pts: [{ x: xg - prof * 0.4, y: Y(zA + 0.004) }, { x: xg, y: Y(zA + 0.004) }, { x: 0.025, y: Y(zA - 0.012) }, { x: 0.025, y: Y(zA - 0.05) }], cerrada: false, capa: 'corte' });
    ref('Babeta de chapa de aluminio plegada, pendiente 5 % hacia afuera y goterón', 0.0, zA - 0.006);
    // cordones de sellador (silicona neutra sobre fondo de junta)
    [zA, zB].forEach(zz => { if (zz >= zLo && zz <= zHi) E.push({ t: 'circulo', c: { x: xg + 0.004, y: Y(zz) + (zz === zA ? 0.006 : -0.006) }, r: 0.005, capa: 'carpinteria', relleno: 'macizo' }); });
    ref('Sellador de silicona neutra sobre cordón de respaldo', xg + 0.004, zB - 0.006);
    return { xFin: xg - prof };
  };

  // ---- la baranda en el borde de la losa, según su material
  const barandaEn = (i: number) => {
    const b = baranda(i); if (!b) return;
    const z = p.niveles[i].cota, alto = b.alto ?? ALTO_BARANDA, tipo = b.tipo ?? 'vidrio';
    if (tipo === 'hormigon') {
      const esp = b.espesor ?? ESPESOR_ANTEPECHO;
      R(-esp, z - TERM, 0, z + alto, 'hormigon');
      if (z + alto <= zHi) E.push({ t: 'poli', pts: [{ x: -esp - 0.02, y: Y(z + alto - 0.03) }, { x: -esp - 0.02, y: Y(z + alto + 0.005) }, { x: 0.02, y: Y(z + alto + 0.015) }, { x: 0.02, y: Y(z + alto - 0.03) }], cerrada: false, capa: 'corte' });
      ref(`Baranda: antepecho de hormigón armado ${cm(esp)} cm, alto ${fm(alto)} m, con cupertina de chapa con pendiente hacia adentro`, -esp / 2, z + 0.5);
    } else if (tipo === 'vidrio') {
      // el perfil U va en el canto de la losa (por fuera de la carpintería)
      R(-0.07, z - 0.1, 0, z + 0.02, 'metal', 'carpinteria');
      R(-0.045, z - 0.08, -0.025, z + alto, 'vidrio', 'carpinteria');
      ref(`Baranda: vidrio laminado templado 10+10 mm, alto ${fm(alto)} m, empotrado en perfil U de aluminio anclado a la losa`, -0.035, z + 0.5);
    } else {
      R(-0.05, z - 0.005, -0.01, z + alto - 0.04, 'claro', 'vista');
      R(-0.07, z, 0.0, z + 0.008, 'metal', 'carpinteria');
      if (z + alto <= zHi) { E.push({ t: 'circulo', c: { x: -0.03, y: Y(z + alto - 0.02) }, r: 0.025, capa: 'corte', relleno: 'metal' }); E.push({ t: 'circulo', c: { x: -0.03, y: Y(z + alto - 0.02) }, r: 0.02, capa: 'carpinteria', relleno: 'claro' }); }
      ref(`Baranda ${NOMBRE_BARANDA[tipo].toLowerCase()}, alto ${fm(alto)} m: parantes con planchuela anclada a la losa y pasamanos de caño Ø 50 mm`, -0.03, z + 0.5);
    }
  };

  // ================================================================== los tres tramos
  const G = 10 * mm;                       // el hueco entre tramos
  const tramos: { nombre: string }[] = [];
  let yTipo: [number, number] = [0, 0];
  const empezar = (za: number, zb: number) => { zLo = za; zHi = zb; z0 = za; };
  const terminar = () => { const top = Y(zHi); y0 = top + G; };
  const extremosH = () => { quiebreH(zLo, XI - 0.05, 1.0); quiebreH(zHi, XI - 0.05, 1.0); };

  // 1 · arranque
  const ePB = espesorLosaEn(p, zPB), vueloReal = Math.max(0.3, (p.fundacion?.b1 ?? 0) / 2 + bordeSur(iPB).q.y), vuelo = Math.min(1.0, vueloReal);
  const zPl = zFondo - TERM, zPlInf = zPl - DETALLE.platea;
  const iSobrePB = arriba(iPB) ?? iPB, zTechoPB = p.niveles[iSobrePB].cota;
  const vereda = (zv: number) => {
    R(0.0, zv - DETALLE.vereda, 1.0, zv, 'hormigon', 'contorno');
    R(0.0, zv - DETALLE.vereda - DETALLE.contrapisoVereda, 1.0, zv - DETALLE.vereda, 'mortero', 'contorno');
    ref('Vereda de hormigón 10 cm con juntas, sobre contrapiso de cascote 10 cm y suelo compactado', 0.6, zv - DETALLE.vereda / 2);
  };
  if (!hayS) {
    empezar(zPlInf - DETALLE.limpieza - 0.15, zPB + 1.5); y0 = 0;
    R(XI, zPlInf, vuelo, zPl, 'hormigon'); ref(`Platea de fundación de hormigón armado (espesor y armadura s/cálculo; se dibuja ${fm(DETALLE.platea)} m), vuelo ${fm(vueloReal)} m${vueloReal > vuelo + 0.01 ? ' (dibujado interrumpido)' : ''}`, -1.0, zPl - DETALLE.platea / 2);
    R(XI, zPlInf - DETALLE.limpieza, vuelo, zPlInf, 'mortero', 'contorno'); ref('Hormigón de limpieza 5 cm sobre suelo compactado', vuelo - 0.4, zPlInf - DETALLE.limpieza / 2);
    R(XI, zLo, vuelo + 0.4, zPlInf - DETALLE.limpieza, 'tierra', 'terreno');
    R(vuelo, zPlInf - DETALLE.limpieza, 0.4 + vuelo, zPB - 0.12 - DETALLE.vereda - DETALLE.contrapisoVereda, 'tierra', 'vista');
    R(0, zPl, vuelo, zPB - 0.12 - DETALLE.vereda - DETALLE.contrapisoVereda, 'tierra', 'vista');
    // el piso de PB sobre la platea: film, contrapiso, carpeta y piso
    R(XI, zPl, 0, zPl + 0.004, 'metal', 'contorno'); ref('Film de polietileno 200 µm (barrera de humedad) sobre la platea', -2.0, zPl + 0.002);
    R(XI, zPl, -0.15, zPB - DETALLE.piso - DETALLE.carpeta, 'mortero', 'contorno');
    R(XI, zPB - DETALLE.piso - DETALLE.carpeta, -0.15, zPB - DETALLE.piso, 'mortero', 'contorno'); R(XI, zPB - DETALLE.piso, -0.15, zPB, 'claro', 'contorno');
    ref('Piso de PB: porcelanato 2 cm, carpeta 3 cm y contrapiso sobre la platea', -1.5, zPB - 0.06);
    vereda(zPB - 0.12);
    nivel(zPB - 0.12, 'Vereda', 0.8);
  } else {
    // con subsuelos: platea y muro de contención (abajo), un corte, y la losa de PB sobre el muro (arriba)
    empezar(zPlInf - DETALLE.limpieza - 0.15, zFondo + 0.8); y0 = 0;
    R(XI, zPlInf, vuelo, zPl, 'hormigon'); ref(`Platea de fundación de hormigón armado (espesor y armadura s/cálculo; se dibuja ${fm(DETALLE.platea)} m)`, -1.0, zPl - DETALLE.platea / 2);
    R(XI, zPlInf - DETALLE.limpieza, vuelo, zPlInf, 'mortero', 'contorno'); ref('Hormigón de limpieza 5 cm sobre suelo compactado', vuelo - 0.4, zPlInf - DETALLE.limpieza / 2);
    R(XI, zLo, vuelo + 0.4, zPlInf - DETALLE.limpieza, 'tierra', 'terreno');
    R(vuelo, zPlInf - DETALLE.limpieza, vuelo + 0.4, zHi, 'tierra', 'vista'); R(DETALLE.muroContencion + 0.01, zPl, vuelo, zHi, 'tierra', 'vista');
    R(0, zPl, DETALLE.muroContencion, zHi, 'hormigon'); ref(`Muro de contención de hormigón armado ${cm(DETALLE.muroContencion)} cm (s/cálculo)`, DETALLE.muroContencion / 2, zFondo + 0.6);
    R(DETALLE.muroContencion, zPl, DETALLE.muroContencion + 0.008, zHi, 'metal', 'contorno'); ref('Impermeabilización exterior: membrana asfáltica con lámina drenante y caño de drenaje al pie', DETALLE.muroContencion + 0.004, zFondo + 0.3);
    R(XI, zPl, 0, zFondo - DETALLE.piso, 'mortero', 'contorno'); R(XI, zFondo - DETALLE.piso, 0, zFondo, 'claro', 'contorno');
    ref('Piso del subsuelo: hormigón alisado 2 cm sobre contrapiso armado', -1.2, zFondo - 0.05);
    nivel(zFondo, nombreCorto(p.niveles[ord[0].i].nombre, 14));
    extremosH(); terminar(); tramos.push({ nombre: 'arranque' });
    empezar(zPB - TERM - ePB - 0.45, zPB + 1.1);
    R(0, zLo, DETALLE.muroContencion, zPB - TERM, 'hormigon'); R(DETALLE.muroContencion, zLo, DETALLE.muroContencion + 0.008, zPB - 0.12 - 0.2, 'metal', 'contorno');
    R(DETALLE.muroContencion + 0.01, zLo, 1.0, zPB - 0.12 - DETALLE.vereda - DETALLE.contrapisoVereda, 'tierra', 'vista');
    losa(iPB, { finPiso: -0.12, cielorraso: true });
    vereda(zPB - 0.12); nivel(zPB - 0.12, 'Vereda', 0.8);
  }
  carpinteria(iPB, zTechoPB);
  barandaEn(iPB);
  nivel(zPB, `NPT ${nombreCorto(p.niveles[iPB].nombre, 10)}`);
  cotaV(zPB - DETALLE.piso - DETALLE.carpeta - DETALLE.contrapiso, zPB, XI + 0.08);
  extremosH(); quiebreV(XI, zLo, zHi); terminar(); tramos.push({ nombre: 'arranque' });

  // 2 · piso tipo
  {
    // un nivel que junta varios pisos: se dibuja un piso de verdad (la altura del nivel dividida por sus pisos)
    const z = p.niveles[iTipo].cota, nP = Math.max(1, p.niveles[iTipo].pisos ?? 1), zt = nP > 1 ? z + (p.niveles[iTipoArr].cota - z) / nP : p.niveles[iTipoArr].cota;
    const eT = espesorLosaEn(p, z), zsT = zt - TERM, ziT = zsT - espesorLosaEn(p, zt), zcT = ziT - DETALLE.plenoCielorraso - DETALLE.placaYeso;
    const todo = () => {
      const c = carpinteria(iTipo, zt);
      losa(iTipo, { finPiso: c.xFin, cielorraso: true });
      losa(iTipoArr, { finPiso: c.xFin, cielorraso: true, z: zt });
      barandaEn(iTipo); if (nP === 1) barandaEn(iTipoArr);
      nivel(z, `NPT ${nombreCorto(p.niveles[iTipo].nombre, 10)}`); nivel(zt, nP > 1 ? 'NPT piso siguiente' : `NPT ${nombreCorto(p.niveles[iTipoArr].nombre, 10)}`);
      [[zcT, ziT], [ziT, zsT]].forEach(([a, b]) => cotaV(a, b, XI - 0.2));
      if (z >= zLo && z <= zHi) anclas.umbral = Y(z);
      if (ziT >= zLo && ziT <= zHi) anclas.dintel = Y(ziT);
    };
    const libre = zcT - z, zA0 = z - TERM - eT - DETALLE.plenoCielorraso - 0.15, zB1 = zt + 0.18;
    // si el piso es alto, la carpintería se interrumpe a media altura (se dibujan el pie y el dintel)
    const partir = libre > 1.8, corteA = z + 0.7, corteB = zcT - 0.45;
    let yPie = 0;
    if (partir) {
      empezar(zA0, corteA); const yz = Y(z); todo(); yTipo = [Y(zLo), 0]; extremosH(); quiebreV(XI, zLo, zHi); yPie = yz;
      y0 = Y(zHi) + G * 0.6;
      empezar(corteB, zB1); todo(); yTipo[1] = Y(zHi);
    } else { empezar(zA0, zB1); yPie = Y(z); todo(); yTipo = [Y(zLo), Y(zHi)]; }
    // cotas con su medida real (aunque el tramo esté interrumpido): de piso a piso y la altura libre
    E.push({ t: 'cota', a: { x: XI - 0.45, y: yPie }, b: { x: XI - 0.45, y: Y(zt) }, d: 0, capa: 'cotas', texto: fm(zt - z) });
    E.push({ t: 'cota', a: { x: XI - 0.2, y: yPie }, b: { x: XI - 0.2, y: Y(zcT) }, d: 0, capa: 'cotas', texto: fm(libre) });
    E.push({ t: 'texto', p: { x: XI + 0.3, y: partir ? Y(corteB) + 0.15 : Y((z + zcT) / 2) }, s: `altura libre ${fm(libre)} m`, alto: 2.5, capa: 'textos' });
    extremosH(); quiebreV(XI, zLo, zHi); terminar(); tramos.push({ nombre: 'tipo' });
  }

  // 3 · coronamiento
  {
    const zA = zTope, eA = espesorLosaEn(p, zA), iDebajo = ord[ord.length - 2]?.i ?? iPB;
    empezar(zA - TERM - eA - DETALLE.plenoCielorraso - 0.35, zA + DETALLE.parapeto + 0.15);
    const c = carpinteria(iDebajo, zA);
    const r = losa(iTope, { cubierta: true, finPiso: -0.15, cielorraso: true }); void c;
    anclas.parapeto = Y(zA);
    const b = baranda(iTope), alto = b?.alto ?? DETALLE.parapeto, esp = b?.tipo === 'hormigon' ? b.espesor ?? ESPESOR_ANTEPECHO : 0.15;
    if (!b || b.tipo === 'hormigon') {
      R(-esp, r.zi, 0, zA + alto, 'hormigon');
      ref(`Parapeto de hormigón armado ${cm(esp)} cm, alto ${fm(alto)} m sobre la cubierta`, -esp / 2, zA + alto * 0.6);
      // la membrana sube por el parapeto con su babeta; arriba, la cupertina con goterón a los dos lados
      if (zA + 0.25 <= zHi) E.push({ t: 'poli', pts: [{ x: -0.3, y: Y(zA - 0.02) }, { x: -esp - 0.003, y: Y(zA - 0.02) }, { x: -esp - 0.003, y: Y(zA + 0.22) }, { x: -esp - 0.03, y: Y(zA + 0.2) }], cerrada: false, capa: 'corte' });
      ref('Babeta de chapa galvanizada sobre la membrana, sellada en la canaleta del parapeto', -esp - 0.015, zA + 0.21);
      if (zA + alto + 0.02 <= zHi) E.push({ t: 'poli', pts: [{ x: -esp - 0.025, y: Y(zA + alto - 0.04) }, { x: -esp - 0.025, y: Y(zA + alto + 0.01) }, { x: 0.025, y: Y(zA + alto + 0.02) }, { x: 0.025, y: Y(zA + alto - 0.04) }], cerrada: false, capa: 'corte' });
      ref('Cupertina de chapa de aluminio plegada con pendiente hacia la azotea y goterones', -esp / 2, zA + alto + 0.012);
    } else barandaEn(iTope);
    nivel(zA, `NPT ${nombreCorto(p.niveles[iTope].nombre, 10)}`);
    if (p.techo) E.push({ t: 'texto', p: { x: XI + 0.3, y: Y(zA + 0.6) }, s: 'Techo de remate: ver cortes generales', alto: 2.5, capa: 'textos' });
    extremosH(); quiebreV(XI, zLo, zHi); terminar(); tramos.push({ nombre: 'coronamiento' });
  }

  // ================================================================== los detalles ampliados (1:5)
  if (o.ampliado) {
    const y = anclas[o.ampliado] ?? 0, ven = o.ampliado === 'umbral' ? { x0: -0.75, x1: 0.35, y0: y - 0.5, y1: y + 0.3 }
      : o.ampliado === 'dintel' ? { x0: -0.75, x1: 0.35, y0: y - 0.5, y1: y + 0.55 } : { x0: -0.55, x1: 0.3, y0: y - 0.55, y1: y + 1.4 };
    return ampliar(E, refs, ven, NOMBRE_AMPLIADO[o.ampliado], esc);
  }

  // ================================================================== referencias numeradas con su tabla
  // iguales textos, un mismo número; las burbujas en una columna a la derecha, separadas, con su línea de referencia
  const textos: string[] = [], nro = (s: string) => { let k = textos.indexOf(s); if (k < 0) { textos.push(s); k = textos.length - 1; } return k + 1; };
  const rb = 2.6 * mm, xB = 1.0 + 0.1 + 8 * mm;
  // (los números van en el orden en que se leen: de arriba hacia abajo)
  refs.sort((a, b) => b.p.y - a.p.y);
  const ordenadas = refs.map(r => ({ ...r, n: nro(r.s) })).sort((a, b) => a.p.y - b.p.y);
  // una sola burbuja por número y por tramo (la más cercana): las demás repetidas no se dibujan
  // una burbuja por referencia: la del piso tipo si la hay (es el tramo que se lee primero), si no la primera
  const vistas = new Set<number>(), finales: typeof ordenadas = [];
  const prioridad = (r: typeof ordenadas[0]) => (r.p.y >= yTipo[0] && r.p.y <= yTipo[1] ? 0 : 1);
  [...ordenadas].sort((a, b) => prioridad(a) - prioridad(b) || a.p.y - b.p.y).forEach(r => { if (!vistas.has(r.n)) { vistas.add(r.n); finales.push(r); } });
  finales.sort((a, b) => a.p.y - b.p.y);
  // dos columnas de burbujas: lo del interior (pisos, cielorrasos, losas) a la izquierda, afuera de las cotas; lo de
  // la fachada a la derecha. Así las líneas de referencia no se cruzan en abanico.
  const xBi = XI - 0.45 - 12 * mm;
  (['izq', 'der'] as const).forEach(lado => {
    let yUlt = -Infinity;
    finales.filter(r => (lado === 'izq') === (r.p.x < -0.9)).forEach(r => {
      const xb = lado === 'der' ? xB : xBi, s2 = lado === 'der' ? -1 : 1;
      const yb = Math.max(r.p.y, yUlt + 2 * rb + 1.2 * mm); yUlt = yb;
      E.push({ t: 'circulo', c: { x: r.p.x, y: r.p.y }, r: 0.6 * mm, capa: 'textos', relleno: 'macizo' });
      E.push({ t: 'poli', pts: [r.p, { x: xb + s2 * (rb + 6 * mm), y: yb }, { x: xb + s2 * rb, y: yb }], cerrada: false, capa: 'cotas' });
      E.push({ t: 'circulo', c: { x: xb, y: yb }, r: rb, capa: 'textos' });
      E.push({ t: 'texto', p: { x: xb, y: yb - 1.1 * mm }, s: String(r.n), alto: 2.5, capa: 'textos', ancla: 'medio' });
    });
  });
  // la tabla de referencias, a la derecha de las burbujas, arriba
  const yTop = y0 - G, xT = xB + rb + 6 * mm, paso = 3.4 * mm;
  E.push({ t: 'texto', p: { x: xT, y: yTop - 4 * mm }, s: 'REFERENCIAS', alto: 3.5, capa: 'textos', negrita: true });
  let renglon = 0;
  textos.forEach((s, k) => {
    // los textos largos se parten en renglones de ~72 caracteres
    const ren: string[] = []; let lin = '';
    s.split(' ').forEach(w => { if ((lin + ' ' + w).trim().length > 48) { ren.push(lin.trim()); lin = w; } else lin += ' ' + w; }); if (lin.trim()) ren.push(lin.trim());
    const yk = yTop - 10 * mm - renglon * paso;
    E.push({ t: 'texto', p: { x: xT + 4 * mm, y: yk }, s: `${k + 1}`, alto: 2.5, capa: 'textos', ancla: 'fin', negrita: true });
    ren.forEach((t, j) => E.push({ t: 'texto', p: { x: xT + 6 * mm, y: yk - j * paso }, s: t, alto: 2, capa: 'textos' }));
    renglon += ren.length + 0.3;
  });
  ['Medidas en metros. Lo que el modelo no define', '(terminaciones, cubierta, cielorraso, platea)', 'va con medidas habituales.', 'Tramos de abajo hacia arriba: arranque,', 'piso tipo y coronamiento.']
    .forEach((t, k) => E.push({ t: 'texto', p: { x: xT, y: yTop - 12 * mm - (renglon + 1 + k * 0.9) * paso }, s: t, alto: 2, capa: 'textos' }));
  // rótulos de cada tramo
  void tramos;
  return { titulo: 'Corte de fachada', sub: `Detalle constructivo por la fachada sur (CF en la planta tipo y en el corte por x = 0) · piso tipo: ${nombreCorto(p.niveles[iTipo].nombre, 14)}`, entidades: E, escala: esc, norte: null, clase: 'detalle' };
}

/**
 * Un detalle ampliado: lo del corte de fachada que cae en la ventana, recortado, con un marco de detalle y las
 * referencias escritas al lado (línea de referencia y texto; a 1:5 no hacen falta números).
 */
function ampliar(E: Entidad[], refs: Ref[], v: { x0: number; x1: number; y0: number; y1: number }, titulo: string, esc: number): Dibujo {
  const mm = esc / 1000, out: Entidad[] = [], adentro = (q: P) => q.x >= v.x0 && q.x <= v.x1 && q.y >= v.y0 && q.y <= v.y1;
  const caja: P[] = [{ x: v.x0, y: v.y0 }, { x: v.x1, y: v.y0 }, { x: v.x1, y: v.y1 }, { x: v.x0, y: v.y1 }];
  /** recorte de un segmento a la ventana (Liang–Barsky) */
  const segmento = (a: P, b: P): [P, P] | null => {
    let t0 = 0, t1 = 1; const dx = b.x - a.x, dy = b.y - a.y;
    for (const [pp, q] of [[-dx, a.x - v.x0], [dx, v.x1 - a.x], [-dy, a.y - v.y0], [dy, v.y1 - a.y]] as [number, number][]) {
      if (Math.abs(pp) < 1e-12) { if (q < 0) return null; continue; }
      const r = q / pp; if (pp < 0) { if (r > t1) return null; if (r > t0) t0 = r; } else { if (r < t0) return null; if (r < t1) t1 = r; }
    }
    return [{ x: a.x + dx * t0, y: a.y + dy * t0 }, { x: a.x + dx * t1, y: a.y + dy * t1 }];
  };
  E.forEach(e => {
    if (e.t === 'linea') { const s = segmento(e.a, e.b); if (s) out.push({ ...e, a: s[0], b: s[1] }); }
    else if (e.t === 'poli') { for (let k = 0; k + 1 < e.pts.length + (e.cerrada ? 1 : 0); k++) { const s = segmento(e.pts[k], e.pts[(k + 1) % e.pts.length]); if (s) out.push({ t: 'linea', a: s[0], b: s[1], capa: e.capa }); } }
    else if (e.t === 'area') {
      const r = interseccion([e.pts.map(q => [q.x, q.y] as [number, number])], [caja.map(q => [q.x, q.y] as [number, number])]);
      (r ?? []).forEach(poly => out.push({ ...e, pts: poly[0].slice(0, -1).map(([x, y]) => ({ x, y })), huecos: undefined }));
    } else if (e.t === 'circulo') { if (adentro(e.c)) out.push(e); }
    else if (e.t === 'nivel') { if (adentro(e.p)) out.push(e); }
    else if (e.t === 'cota') { if (adentro(e.a) && adentro(e.b)) out.push(e); }
  });
  // el marco del detalle
  out.push({ t: 'poli', pts: caja, cerrada: true, capa: 'vista' });
  // las referencias que caen adentro, escritas a la derecha, de arriba hacia abajo y separadas
  const vistas = new Set<string>(), lista = refs.filter(r => adentro(r.p) && !vistas.has(r.s) && (vistas.add(r.s), true)).sort((a, b) => b.p.y - a.p.y);
  const xT = v.x1 + 8 * mm, paso = 3.6 * mm;
  let yUlt = Infinity;
  lista.forEach(r => {
    const ren: string[] = []; let lin = '';
    r.s.split(' ').forEach(w => { if ((lin + ' ' + w).trim().length > 48) { ren.push(lin.trim()); lin = w; } else lin += ' ' + w; }); if (lin.trim()) ren.push(lin.trim());
    const yb = Math.min(r.p.y, yUlt - paso * 1.4);
    yUlt = yb - (ren.length - 1) * paso;
    out.push({ t: 'circulo', c: r.p, r: 0.6 * mm, capa: 'textos', relleno: 'macizo' });
    out.push({ t: 'poli', pts: [r.p, { x: v.x1 + 2 * mm, y: yb }, { x: xT - 1 * mm, y: yb }], cerrada: false, capa: 'cotas' });
    ren.forEach((t, j) => out.push({ t: 'texto', p: { x: xT, y: yb - 0.9 * mm - j * paso }, s: t, alto: 2.2, capa: 'textos' }));
  });
  return { titulo, sub: 'Ampliación del corte de fachada', entidades: out, escala: esc, norte: null, clase: 'detalle' };
}
