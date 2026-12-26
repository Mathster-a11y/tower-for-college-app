/**
 * Avisos de diseño: lo que conviene revisar mientras se dibuja, dicho con las palabras del curso. No frenan el
 * cálculo; aparecen en la planta (chip «Avisos») y se pueden tocar para ir al nivel y al elemento.
 *
 *  - un tabique que sale de la losa, o que cae en un hueco de la losa;
 *  - un hueco, un ascensor o un pleno que sale de la losa;
 *  - la carpintería (la fachada) que sale de la losa;
 *  - la carpintería losa por losa editada a mano que pasa sobre un vacío (fuera de lo común a la losa de abajo y la de
 *    arriba), salvo que sea un voladizo a propósito;
 *  - la losa que no mide lo que la planilla usa para el viento (B × L);
 *  - un tabique que no forma pieza en ningún viento (no toma viento).
 *
 * Los niveles se agrupan: «del 3º al 12º» en vez de un aviso por piso.
 */
import { seccionReal } from './seccionPieza';
import { seTocan } from './dibujo';
import { nombrePieza, sigueA, tangenciasRotas } from './seguirTangencias';
import { esAbrazo } from './contornosTg';
import { huecoEn, presenteEn, rectangulos, tipoDe, type Muro, type Proyecto, muroEn } from './modelo';
import { comunLosas, tramoEn } from './carpinteria';
import { resumenGiro } from './giraLosa';
import { contornoEnvolventeEnZ } from './envolvente';
import { cajaSilueta, carpinteriaDeNivel, contornoAlViento, medidasAlViento, plantaDeNivel, puntosSilueta, type Punto } from './silueta';

export type TipoAviso = 'fuera-losa' | 'gira-sin-apoyo' | 'hueco-fuera' | 'sobre-hueco' | 'carpinteria-fuera' | 'losa-fuera-envolvente' | 'carpinteria-vacio' | 'carpinteria-partida' | 'bl-caja' | 'sin-pieza' | 'muros-superpuestos' | 'junta-abierta' | 'sin-pieza-un-viento' | 'se-tocan' | 'dintel-curvo' | 'tangencia';
export interface AvisoDiseno {
  tipo: TipoAviso;
  /** texto para el usuario */
  texto: string;
  /** qué hacer */
  arreglo: string;
  /** el muro, si es de un muro (el primero, si son varios) */
  muro?: string;
  /** todos los muros del aviso (los que tienen el mismo problema en los mismos niveles van juntos) */
  muros?: string[];
  /** cotas de los niveles donde pasa (de arriba hacia abajo) */
  cotas: number[];
}

const TOL = 0.05;
/** puntos cada 25 cm por todo el contorno (no alcanza con los vértices: un lado puede cruzar un vacío o salir de la piel) */
const densos = (v: Punto[]) => v.flatMap((a, j) => { const b = v[(j + 1) % v.length], m = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 0.25)); return Array.from({ length: m }, (_, t) => ({ x: a.x + (b.x - a.x) * t / m, y: a.y + (b.y - a.y) * t / m })); });                                     // 5 cm: lo que se dibuja a ojo no cuenta como error

/** ¿el punto está adentro del polígono? (o a menos de TOL del borde) */
export function adentro(q: Punto, pol: Punto[], tol = TOL): boolean {
  let dentro = false;
  for (let i = 0, j = pol.length - 1; i < pol.length; j = i++) {
    const a = pol[i], b = pol[j];
    if ((a.y > q.y) !== (b.y > q.y) && q.x < ((b.x - a.x) * (q.y - a.y)) / (b.y - a.y) + a.x) dentro = !dentro;
  }
  return dentro || distanciaBorde(q, pol) <= tol;
}
/** distancia del punto al borde del polígono */
export function distanciaBorde(q: Punto, pol: Punto[]): number {
  let d = Infinity;
  for (let i = 0; i < pol.length; i++) {
    const a = pol[i], b = pol[(i + 1) % pol.length], dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
    const t = l2 > 0 ? Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / l2)) : 0;
    d = Math.min(d, Math.hypot(q.x - a.x - t * dx, q.y - a.y - t * dy));
  }
  return d;
}
/** esquinas de los rectángulos que forman el muro en planta */
function esquinas(m: Muro): Punto[] {
  if (tipoDe(m) === 'tubo-circ') { const r = m.largo / 2; return Array.from({ length: 8 }, (_, k) => ({ x: m.x + r * Math.cos((k * Math.PI) / 4), y: m.y + r * Math.sin((k * Math.PI) / 4) })); }
  return rectangulos(m).flatMap(r => [{ x: r.x - r.ax / 2, y: r.y - r.ay / 2 }, { x: r.x + r.ax / 2, y: r.y - r.ay / 2 }, { x: r.x + r.ax / 2, y: r.y + r.ay / 2 }, { x: r.x - r.ax / 2, y: r.y + r.ay / 2 }]);
}

/** «PB», «el 12º» o «del 3º al 12º» */
export function rangoNiveles(p: Proyecto, cotas: number[]): string {
  const nom = (z: number) => p.niveles.find(n => Math.abs(n.cota - z) < 1e-6)?.nombre ?? `${z} m`;
  if (!cotas.length) return '';
  const s = [...cotas].sort((a, b) => a - b);
  return s.length === 1 ? `en ${nom(s[0])}` : `del ${nom(s[0])} al ${nom(s[s.length - 1])} (${s.length} niveles)`;
}

/**
 * @param papeles el papel de cada muro en cada viento (de aPlanilla); sin él no se revisa si forma pieza
 */
export function avisosDiseno(p: Proyecto, papeles?: Record<string, { A?: string; B?: string }>): AvisoDiseno[] {
  const out: AvisoDiseno[] = [];
  const zFund = p.niveles.length ? p.niveles[p.niveles.length - 1].cota : 0, zTop = p.niveles[0]?.cota ?? 0;
  // niveles de PB para arriba (las losas que se dibujan); de arriba hacia abajo como la lista de niveles
  const niveles = p.niveles.map((n, i) => ({ n, i })).filter(({ n }) => n.cota >= -1e-6);
  const fuera = new Map<string, { cotas: number[]; max: number }>(), enHueco = new Map<string, { cotas: number[]; hueco: string }>();
  const carp: { cotas: number[]; max: number } = { cotas: [], max: 0 };
  const fueraEnv: { cotas: number[]; max: number } = { cotas: [], max: 0 };
  const bl = new Map<string, number[]>();
  const huecoFuera = new Map<string, { nombre: string; cotas: number[]; max: number }>();
  niveles.forEach(({ n, i }) => {
    const pl = plantaDeNivel(p, i), pol = puntosSilueta(pl.silueta, 8);
    (p.huecosLosa ?? []).forEach(hh => {
      if (hh.v.length < 3 || !huecoEn(hh, n.cota)) return;
      const max = Math.max(...densos(hh.v).map(q => (adentro(q, pol) ? 0 : distanciaBorde(q, pol))));
      if (max > TOL) { const f = huecoFuera.get(hh.id) ?? { nombre: hh.nombre || hh.id, cotas: [], max: 0 }; f.cotas.push(n.cota); f.max = Math.max(f.max, max); huecoFuera.set(hh.id, f); }
    });
    p.muros.forEach(m0 => {
      if (!presenteEn(m0, n.cota, zFund, zTop)) return;
      const m = m0.gira?.tramos.length ? muroEn(m0, n.cota) : m0;   // (el que gira con la losa, donde está en este piso)
      const sale = esquinas(m).map(q => (adentro(q, pol) ? 0 : distanciaBorde(q, pol)));
      const max = Math.max(...sale);
      if (max > TOL) { const f = fuera.get(m.id) ?? { cotas: [], max: 0 }; f.cotas.push(n.cota); f.max = Math.max(f.max, max); fuera.set(m.id, f); }
      const h = (p.huecosLosa ?? []).find(hh => huecoEn(hh, n.cota) && hh.v.length >= 3 && adentro({ x: m.x, y: m.y }, hh.v, -TOL));
      if (h) { const f = enHueco.get(m.id) ?? { cotas: [], hueco: h.nombre || h.id }; f.cotas.push(n.cota); enHueco.set(m.id, f); }
    });
    // la carpintería (si la hay) no sale de la losa; con una envolvente diseñada aparte es al revés: la losa no sale
    // de la piel (lo de entre la losa y la piel es a propósito)
    const c = carpinteriaDeNivel(p, i);
    const conEnv = !!p.envolvente && tramoEn(p, n.cota)?.modo === 'continua' && !n.carpManual;
    if (c && conEnv) {
      // la losa que tapa el piso de abajo (el techo de un cajón, con su carpintería por piso) tampoco sale de la piel
      const pc = puntosSilueta(c.v, 8), abajo = p.niveles[i + 1] && p.niveles[i + 1].cota >= -1e-6 && tramoEn(p, p.niveles[i + 1].cota)?.modo === 'losa' ? carpinteriaDeNivel(p, i + 1) : null, pa = abajo ? puntosSilueta(abajo.v, 8) : null;
      const max = Math.max(0, ...densos(puntosSilueta(pl.silueta, 8)).map(q => (adentro(q, pc) || (pa && adentro(q, pa)) ? 0 : Math.min(distanciaBorde(q, pc), pa ? distanciaBorde(q, pa) : Infinity))));
      // el borde de la losa puede pasar la piel lo que mide el retiro del tramo (la nariz de la losa): eso no es salir
      const vuelo = Math.max(0, tramoEn(p, n.cota)?.retiro ?? 0);
      if (max > TOL + vuelo * Math.SQRT2) { fueraEnv.cotas.push(n.cota); fueraEnv.max = Math.max(fueraEnv.max, max); }   // en las esquinas, el retiro × √2
    } else if (c) {
      const max = Math.max(...puntosSilueta(c.v, 8).map(q => (adentro(q, pol) ? 0 : distanciaBorde(q, pol))));
      if (max > TOL) { carp.cotas.push(n.cota); carp.max = Math.max(carp.max, max); }
    }
    // la planilla toma el viento con B × L; si el contorno que ve el viento (la carpintería o la losa propia) es otro,
    // conviene igualarlos. Vale la caja (el ancho, el diámetro) o el rectángulo de igual área (plantas curvas), y entre
    // el contorno de este nivel y el del de arriba (la fachada puede cambiar de ancho dentro del piso)
    // (en un tramo «Envolvente» el viento ve la piel, no la losa: B × L tiene que ser la piel media del tramo del nivel,
    //  la de media altura entre su cota y la del nivel de abajo; así una corona recortada en pendiente lleva su medida media)
    const pielMedia = conEnv ? contornoEnvolventeEnZ(p, (n.cota + (p.niveles[i + 1] && p.niveles[i + 1].cota >= -1e-6 ? p.niveles[i + 1].cota : n.cota)) / 2) : null;
    if (pielMedia || pl.propia || c?.propia) {
      const k = cajaSilueta(pielMedia ?? (pl.propia || !c ? pl.silueta : c.v));
      const arriba = !pielMedia && i > 0 ? contornoAlViento(p, i - 1).v : null;
      // vale la losa o la carpintería propias de este nivel; en un contorno curvo (la fachada cambia de ancho dentro del
      // piso), también cualquier valor entre el suyo y el del contorno del nivel de arriba
      const curvo = (v: typeof pl.silueta) => v.some(q => q.b || (q as { c1?: unknown }).c1) || v.length >= 12;
      const contornos = pielMedia ? [pielMedia] : [...(pl.propia ? [pl.silueta] : []), ...(c?.propia ? [c.v] : [])];
      const dentroDe = (crit: 'caja' | 'area') => contornos.some(v => {
        const m = [medidasAlViento(v, crit), ...(curvo(v) && arriba && arriba.length >= 3 ? [medidasAlViento(arriba, crit)] : [])];
        const ok = (x: number, xs: number[]) => x >= Math.min(...xs) - Math.max(0.1, 0.02 * x) && x <= Math.max(...xs) + Math.max(0.1, 0.02 * x);
        return ok(pl.B, m.map(q => q.B)) && ok(pl.L, m.map(q => q.L));
      });
      if (!dentroDe('caja') && !dentroDe('area')) {
        const clave = `${pl.B}×${pl.L}|${k.B.toFixed(2)}×${k.L.toFixed(2)}`;
        bl.set(clave, [...(bl.get(clave) ?? []), n.cota]);
      }
    }
  });
  const f2 = (x: number) => x.toFixed(2).replace('.', ',');
  // los muros con el mismo problema en los mismos niveles van en un solo aviso
  const juntar = <T extends { cotas: number[] }>(m: Map<string, T>, extra: (f: T) => string) => {
    const g = new Map<string, { ids: string[]; f: T }>();
    m.forEach((f, id) => { const k = `${[...f.cotas].sort().join(',')}|${extra(f)}`; const x = g.get(k); if (x) x.ids.push(id); else g.set(k, { ids: [id], f }); });
    return [...g.values()];
  };
  const lista = (ids: string[]) => (ids.length === 1 ? ids[0] : `${ids.slice(0, -1).join(', ')} y ${ids[ids.length - 1]}`);
  juntar(fuera, () => '').forEach(({ ids, f }) => {
    const max = Math.max(...ids.map(id => fuera.get(id)!.max));
    out.push({ tipo: 'fuera-losa', muro: ids[0], muros: ids, cotas: f.cotas, texto: `${lista(ids)} ${ids.length > 1 ? 'salen' : 'sale'} de la losa ${rangoNiveles(p, f.cotas)} (hasta ${f2(max)} m).`, arreglo: `${ids.length > 1 ? 'Corrrelos' : 'Correlo'} hacia adentro o agrandá la losa de esos niveles (botón «Losa»). Un tabique tiene que apoyar en la losa en todos los pisos.`.replace('Corrrelos', 'Correlos') });
  });
  // el corte en el dintel se verifica en tabiques rectos (en x o en y): en los curvos o en diagonal hay que hacerlo aparte
  const dintel = p.muros.filter(m => m.receta && m.aberturas?.length).map(m => m.id);
  if (dintel.length) out.push({ tipo: 'dintel-curvo', muro: dintel[0], muros: dintel, cotas: [], texto: `${lista(dintel)}: las puertas y ventanas de un muro curvo o en diagonal cuentan en la sección, pero el corte en sus dinteles no se verifica.`, arreglo: 'Verificá esos dinteles aparte, o usá un tabique recto donde el dintel trabaje mucho.' });
  if (p.tangencias?.length) { const r = tangenciasRotas(p); r.forEach(t => out.push({ tipo: 'tangencia', cotas: [], ...(t.pieza.t === 'muro' ? { muro: t.pieza.id } : {}), texto: `${nombrePieza(p, t.pieza)} ya no ${esAbrazo(t.que) ? 'puede seguir' : 'llega tangente'} ${sigueA(p, t)}.`, arreglo: 'Corregí esas curvas hasta que pueda (se acomoda sola) o soltala en «Tangentes».' })); }
  huecoFuera.forEach(f => out.push({ tipo: 'hueco-fuera', cotas: f.cotas, texto: `«${f.nombre}» sale de la losa ${rangoNiveles(p, f.cotas)} (hasta ${f2(f.max)} m).`, arreglo: 'Correlo hacia adentro (se arrastra en la planta) o cambiá desde y hasta qué nivel va.' }));
  juntar(enHueco, f => f.hueco).forEach(({ ids, f }) => out.push({ tipo: 'sobre-hueco', muro: ids[0], muros: ids, cotas: f.cotas, texto: `${lista(ids)} ${ids.length > 1 ? 'caen' : 'cae'} en el hueco de losa «${f.hueco}» ${rangoNiveles(p, f.cotas)}.`, arreglo: 'Corré los muros o achicá el hueco (Calar → Losa): ahí no hay losa que los ate.' }));
  // carpintería por losa editada a mano: tiene que quedar en lo común a su losa y la de arriba (si no, pasa sobre un vacío)
  const vacio: number[] = []; let vacioMax = 0;
  const ordenZ = p.niveles.map((n, i) => ({ n, i })).filter(({ n }) => n.cota >= -1e-6).sort((a, b) => a.n.cota - b.n.cota);
  ordenZ.forEach(({ n, i }, k) => {
    if (!(n.carpManual || p.carpinteriaFija) || n.carpVoladizo || tramoEn(p, n.cota)?.modo !== 'losa' || !ordenZ[k + 1]) return;
    const com = comunLosas(plantaDeNivel(p, i).silueta, plantaDeNivel(p, ordenZ[k + 1].i).silueta).piezas.map(v => puntosSilueta(v, 8));
    const d = Math.max(0, ...(n.carpinteria && n.carpinteria.length >= 3 ? [n.carpinteria] : []).flatMap(v => densos(puntosSilueta(v, 8))).map(q => (com.some(c => adentro(q, c)) ? 0 : Math.min(...com.map(c => distanciaBorde(q, c))))));
    if (d > TOL) { vacio.push(n.cota); vacioMax = Math.max(vacioMax, d); }
  });
  // lo común partido en piezas: la carpintería es la más grande y el resto queda sin carpintería
  const partida = p.niveles.filter(n => n.carpinteriaPartida && !n.carpManual);
  if (partida.length) {
    const area = Math.max(...partida.map(n => n.carpinteriaPartida!.area));
    out.push({ tipo: 'carpinteria-partida', cotas: partida.map(n => n.cota), texto: `Lo común a la losa y la de arriba se parte en piezas separadas ${rangoNiveles(p, partida.map(n => n.cota))}: la carpintería va por la pieza más grande y lo demás queda sin carpintería (hasta ${f2(area)} m²).`, arreglo: 'Revisá las losas de esos pisos (que se superpongan en una sola pieza) o soltá la carpintería del piso y dibujala a mano.' });
  }
  if (vacio.length) out.push({ tipo: 'carpinteria-vacio', cotas: vacio, texto: `La carpintería ${p.carpinteriaFija ? 'fija' : 'editada a mano'} pasa sobre un vacío ${rangoNiveles(p, vacio)} (hasta ${f2(vacioMax)} m fuera de lo común a la losa de abajo y la de arriba).`, arreglo: p.carpinteriaFija ? 'Hacé que siga a las losas (Losa → «Que siga a las losas»), metela a mano o marcá el piso como voladizo a propósito.' : 'Volvé a atarla al tramo (Losa → Carpintería → «Volver a atar»), metela a mano, o marcala como voladizo a propósito.' });
  if (fueraEnv.cotas.length) out.push({ tipo: 'losa-fuera-envolvente', cotas: fueraEnv.cotas, texto: `La losa sale de la envolvente ${rangoNiveles(p, fueraEnv.cotas)} (hasta ${f2(fueraEnv.max)} m).`, arreglo: 'Achicá la losa en esos pisos o agrandá la envolvente (Carpintería → Envolvente); un balcón a propósito: soltá la carpintería del piso.' });
  if (carp.cotas.length) out.push({ tipo: 'carpinteria-fuera', cotas: carp.cotas, texto: `La carpintería sale de la losa ${rangoNiveles(p, carp.cotas)} (hasta ${f2(carp.max)} m).`, arreglo: 'Usá «Carpintería que sigue a la losa» (botón «Losa» → Carpintería) o metela a mano: la fachada apoya en el borde de la losa.' });
  bl.forEach((cotas, clave) => {
    const [plan, caja] = clave.split('|');
    out.push({ tipo: 'bl-caja', cotas, texto: `La losa mide ${caja.replace('×', ' × ').replace(/\./g, ',')} m ${rangoNiveles(p, cotas)}, pero la planilla calcula el viento con B × L = ${plan.replace('×', ' × ').replace(/\./g, ',')} m.`, arreglo: 'En la carta de la losa: «Usar la caja como B y L» (el ancho que enfrenta el viento) o, en una planta curva, «Igual área como B y L» (conserva el área de la planta). También se pueden aplicar a todos los niveles, o hacer que el perfil escriba B y L.' });
  });
  // muros de una misma pieza que se pisan sin estar unidos: el cálculo usa su unión (no cuenta dos veces lo que se
  // superpone), pero el dibujo queda confuso y el muro no tiene las medidas que parece: se avisa para unirlos
  {
    const porPieza = new Map<string, Muro[]>();
    p.muros.filter(m => m.llega && m.piezaA).forEach(m => porPieza.set(m.piezaA, [...(porPieza.get(m.piezaA) ?? []), m]));
    porPieza.forEach((ms, nombre) => {
      const sr = seccionReal(ms);
      if (!sr) return;
      const f2 = (v: number) => v.toFixed(2).replace('.', ',');
      out.push({ tipo: 'muros-superpuestos', muro: ms[0].id, muros: ms.map(m => m.id), cotas: [],
        texto: `En la pieza ${nombre}, ${sr.superposiciones.length === 1 ? 'dos muros se pisan' : `hay ${sr.superposiciones.length} lugares donde los muros se pisan`} (${f2(sr.superpuesta)} m² en total): el cálculo toma la sección sin repetir esa parte (${f2(sr.A)} m² en lugar de ${f2(sr.Asuma)} m²).`,
        arreglo: 'Ayudas → «Sección de cálculo» muestra dónde se pisan. Alargá o acortá cada muro hasta la cara del otro, así el dibujo coincide con lo que se calcula.' });
    });
  }
  // juntas abiertas: dos tabiques de la misma pieza (en algún viento) o del mismo grupo que casi se tocan (1 a 10 cm).
  // Para el armado no se tocan: en el viento donde no comparten nombre de pieza quedan separados (y un tabique suelto
  // perpendicular al viento, con el armado de la cátedra, no entra en esa hoja)
  {
    const tabs = p.muros.filter(m => m.llega && tipoDe(m) === 'tabique');
    const hueco = (a: Muro, b: Muro) => Math.min(...rectangulos(a).flatMap(r => rectangulos(b).map(q => Math.hypot(Math.max(0, Math.abs(r.x - q.x) - (r.ax + q.ax) / 2), Math.max(0, Math.abs(r.y - q.y) - (r.ay + q.ay) / 2)))));
    const juntos = (a: Muro, b: Muro) => (!!a.piezaA && a.piezaA === b.piezaA) || (!!a.piezaB && a.piezaB === b.piezaB) || (!!a.gd && a.gd === b.gd) || (!!a.grupo && a.grupo === b.grupo);
    const cm = (v: number) => (v * 100).toFixed(v < 0.1 ? 1 : 0).replace('.', ',').replace(',0', '');
    for (let i = 0; i < tabs.length; i++) for (let j = i + 1; j < tabs.length; j++) {
      const a = tabs[i], b = tabs[j];
      if (a.dir === b.dir || !juntos(a, b)) continue;
      const g = hueco(a, b);
      if (g > 0.01 && g <= 0.1) out.push({ tipo: 'junta-abierta', muro: a.id, muros: [a.id, b.id], cotas: [],
        texto: `${a.id} y ${b.id} no se tocan: quedan ${cm(g)} cm entre ellos. Para armar las piezas cuentan como separados.`,
        arreglo: `Alargá uno hasta la cara del otro (Planta → «Extender o recortar hasta…», o el largo en la carta del muro). Si van juntos en una pieza, elegilos y tocá «Unir pieza».` });
    }
  }
  // un tabique sin pieza en un viento (suelto y perpendicular: no entra en esa hoja) que en el otro viento forma pieza
  // con muros que en este sí tienen: casi siempre es parte de esa pieza y quedó con otro nombre
  if (papeles) {
    const nombres = (m: Muro) => ({ A: m.piezaA, B: m.piezaB });
    p.muros.forEach(m => {
      const pa = papeles[m.id];
      if (!pa || !m.llega || m.soloGravedad || m.gira?.tramos.length) return;
      for (const [d, o] of [['A', 'B'], ['B', 'A']] as const) {
        if ((pa[d] ?? 'sin pieza') !== 'sin pieza' || (pa[o] ?? 'sin pieza') === 'sin pieza' || (pa[o] ?? '') === 'fuera del cálculo') continue;
        const otro = nombres(m)[o];
        const comp = otro ? p.muros.filter(x => x.id !== m.id && nombres(x)[o] === otro && (papeles[x.id]?.[d] ?? 'sin pieza') !== 'sin pieza') : [];
        if (!comp.length) continue;
        const piezasD = [...new Set(comp.map(x => nombres(x)[d]).filter(Boolean))];
        out.push({ tipo: 'sin-pieza-un-viento', muro: m.id, muros: [m.id, ...comp.map(x => x.id)], cotas: [],
          texto: `${m.id} no entra en el viento ${d}: ahí quedó solo, perpendicular al viento. En el viento ${o} forma la pieza ${otro} con ${comp.map(x => x.id).join(', ')}, que en el viento ${d} ${piezasD.length === 1 ? `son la pieza ${piezasD[0]}` : `están en ${piezasD.join(', ')}`}.`,
          arreglo: `Si es parte de esa pieza, ponele en «Pieza ${d}» (Diseño → Muros) el mismo nombre que ${comp[0].id}${piezasD.length > 1 ? ' y juntá las demás' : ''}, o elegí esos muros y tocá «Unir pieza». Fijate también si se tocan (aviso de juntas abiertas).` });
      }
    });
  }
  // muros que se tocan y están en piezas distintas: cada uno trabaja solo. Las piezas se unen solo a mano (pedido del
  // usuario, 04/12): esto avisa y ofrece «Unir pieza» o «Dejar separadas» (que queda anotado en el proyecto)
  out.push(...avisosSeTocan(p));
  // lo que gira con la losa y en cada piso apoya en menos de la mitad de lo de abajo: la carga pasa por la losa
  const mal = resumenGiro(p)?.muros.filter(x => !x.incl && x.apoyo < 0.5) ?? [];
  if (mal.length) {
    const peor = mal.reduce((a, b) => (b.apoyo < a.apoyo ? b : a)), c = (v: number) => v.toFixed(2).replace('.', ','), ids = mal.map(x => x.id);
    out.push({ tipo: 'gira-sin-apoyo', muro: peor.id, muros: ids, cotas: [peor.z],
      texto: `${ids.length > 4 ? `${ids.slice(0, 3).join(', ')} y ${ids.length - 3} más` : ids.join(', ')}: al girar con la losa ${ids.length > 1 ? 'saltan' : 'salta'} hasta ${c(peor.d)} m por piso y la de arriba ${peor.apoyo < 0.005 ? 'no pisa' : `pisa solo el ${Math.round(peor.apoyo * 100)} % de`} la de abajo.`,
      arreglo: 'La carga de toda la torre pasaría por la losa en cada piso. Girá menos, agrandá la columna, acercala al centro, o dejala fija en la zona común a todos los pisos. En hélice (inclinada de losa a losa) no salta.' });
  }
  if (papeles) p.muros.forEach(m => {
    const pa = papeles[m.id];
    if (!pa || !m.llega || m.soloGravedad || m.gira?.tramos.length) return;
    if ((pa.A ?? 'sin pieza') === 'sin pieza' && (pa.B ?? 'sin pieza') === 'sin pieza') out.push({ tipo: 'sin-pieza', muro: m.id, muros: [m.id], cotas: [], texto: `${m.id} no forma pieza en ningún viento: no toma viento.`, arreglo: 'Elegilo con los muros con que trabaja y tocá «Unir pieza», o asignale una pieza en Diseño → Muros. Si lleva solo peso, marcalo «solo de gravedad».' });
  });
  return out;
}

/** la clave de un par de muros para «separadasAdrede» (ids en orden) */
export const claveSeparadas = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/**
 * Los grupos de muros que se tocan (en planta, llegan a la fundación y toman viento) y que están en dos o más piezas
 * del viento A, sin contar los pares marcados «separadas a propósito». Un aviso por grupo.
 */
export function avisosSeTocan(p: Proyecto): AvisoDiseno[] {
  const ms = p.muros.filter(m => m.llega && !m.soloGravedad && !m.gira?.tramos.length && m.piezaA);
  const adrede = new Set(p.separadasAdrede ?? []);
  const padre = ms.map((_, i) => i);
  const raiz = (i: number): number => (padre[i] === i ? i : (padre[i] = raiz(padre[i])));
  for (let i = 0; i < ms.length; i++) for (let j = i + 1; j < ms.length; j++) {
    const a = ms[i], b = ms[j];
    if (a.piezaA === b.piezaA || adrede.has(claveSeparadas(a.id, b.id))) continue;
    if (seTocan(a, b)) padre[raiz(i)] = raiz(j);
  }
  const grupos = new Map<number, Muro[]>();
  ms.forEach((m, i) => grupos.set(raiz(i), [...(grupos.get(raiz(i)) ?? []), m]));
  const out: AvisoDiseno[] = [];
  grupos.forEach(g => {
    const piezas = [...new Set(g.map(m => m.piezaA))];
    if (g.length < 2 || piezas.length < 2) return;
    const lista = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}` : xs[0]);
    out.push({ tipo: 'se-tocan', muro: g[0].id, muros: g.map(m => m.id), cotas: [],
      texto: `${lista(g.map(m => m.id))} se tocan y están en ${piezas.length} piezas distintas (${piezas.join(', ')}): cada una trabaja sola.`,
      arreglo: 'Si son un mismo muro hormigonado junto (una T, una L, un núcleo), «Unir pieza». Si van separados a propósito, «Dejar separadas» y este aviso no vuelve.' });
  });
  return out;
}
