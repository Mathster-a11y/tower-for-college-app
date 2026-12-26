/**
 * Entrepiso en la planta (Diseño): losas, vigas, ábacos y capiteles (estructura secundaria; engine/entrepiso.ts y
 * engine/losasTipo.ts).
 *
 * Un grupo de la barra, «Entrepiso», con cuatro herramientas y su carta:
 *  - Tipo de losa: la losa por tramos de altura (maciza, sin vigas, nervurada, casetonada, viguetas pretensadas o
 *    colaborante) y las vigas de borde de la losa del nivel (rectas o en arco, como su contorno).
 *  - Viga: dos toques (recta) o tres (en arco: las dos puntas y por dónde pasa), con el imán de siempre (caras y nudos
 *    de muros, columnas, ejes y guías). La línea dibujada es el eje o una cara (justificación: J la cambia).
 *  - Ábaco y Capitel: tocar una columna los pone o, si ya tiene, los elige; «En todas las columnas» los pone de una vez.
 *  - Tocar una viga, un ábaco o un capitel ya hecho lo elige desde cualquiera de las cuatro (y desde «Elegir»): sus
 *    medidas y sus niveles se cambian en la carta; las puntas y el medio de la viga elegida se arrastran (el medio la
 *    curva); Supr la borra.
 *
 * El dibujo sigue la convención de los planos: vigas descolgadas e invertidas con línea llena, plana y ábaco con trazos
 * (quedan dentro o debajo de la losa), capitel con el contorno de su borde de arriba.
 *
 * planta.ts solo engancha este módulo: el modo, los toques, el dibujo y las teclas.
 */
import { estado } from './estado';
import { esColumna, formaColumna } from '../engine/renumerar';
import { muroEn, presenteEn, rectangulos, type Muro } from '../engine/modelo';
import { espesorLosaEn, nombreLosa, tramoLosaEn } from '../engine/losasTipo';
import { plantaDeNivel } from '../engine/silueta';
import { cuerpoLosas } from './paneles';
import { columnasConPunzonado, predimensionado, type Espesor, type Predimensionado, type Punzonado } from '../engine/predimEntrepiso';
import {
  ABACO_POR_DEFECTO, CAPITEL_POR_DEFECTO, NOMBRE_JUSTIF, NOMBRE_TIPO_VIGA, VIGA_POR_DEFECTO, abacosDe, agrandar, avisosEntrepiso, capitelesDe, centroColumna,
  columnaLlegaA, enLaColumna, vigaDesdeNivel, vigasEn, contornoForma, contornoViga, distanciaViga, enCota, flechaViga, formaAbaco, idNuevo, largoViga, medioViga, nombresEntrepiso, vigasDe,
  vigasDeBorde, type Abaco, type Capitel, type Entrepiso, type JustifViga, type Punto, type TipoViga, type Viga, acotarEntrepiso, enLimite } from '../engine/entrepiso';

export interface CtxEntrepiso {
  el: <K extends keyof SVGElementTagNameMap>(tag: K, attrs?: Record<string, string | number>, txt?: string) => SVGElementTagNameMap[K];
  X: (x: number) => number; Y: (y: number) => number;
  aMundo: (ev: PointerEvent) => Punto;
  /** el punto con el imán de la planta */
  pegar: (ev: PointerEvent) => Punto;
  /** cota del nivel que se ve */
  zNivel: () => number;
  mensaje: (t: string) => void;
  redibujar: () => void;
  /** la carta cambió de herramienta: la planta pone su indicación */
  alArmar?: (que: Que) => void;
}
export type Que = 'losa' | 'viga' | 'abaco' | 'capitel';

const f2 = (x: number) => x.toFixed(2).replace('.', ',');
const mk = <K extends keyof HTMLElementTagNameMap>(t: K, txt = '', cls = '') => { const e = document.createElement(t); if (txt) e.textContent = txt; if (cls) e.className = cls; return e; };
const boton = (txt: string, tit: string, f: () => void) => { const b = mk('button', txt); b.type = 'button'; b.title = tit; b.addEventListener('click', f); return b; };
/** un grupo de botones de los que se elige uno */
function segmentos<T extends string>(nombre: string, ops: [T, string, string?][], actual: T, f: (v: T) => void) {
  const g = mk('div', '', 'seg seg-chico'); g.setAttribute('role', 'group'); g.setAttribute('aria-label', nombre);
  ops.forEach(([v, txt, tit]) => { const b = boton(txt, tit ?? '', () => f(v)); b.setAttribute('aria-pressed', String(v === actual)); g.append(b); });
  return g;
}
const dentroPol = (q: Punto, v: Punto[]) => { let d = false; for (let i = 0, j = v.length - 1; i < v.length; j = i++) if ((v[i].y > q.y) !== (v[j].y > q.y) && q.x < ((v[j].x - v[i].x) * (q.y - v[i].y)) / (v[j].y - v[i].y) + v[i].x) d = !d; return d; };
const JUSTIFS: [JustifViga, string, string][] = [
  ['eje', 'Eje', 'La línea dibujada es el eje de la viga'],
  ['izq', 'Cara ◂', 'La línea dibujada es una cara: la viga queda a la izquierda, yendo de la primera punta a la segunda'],
  ['der', 'Cara ▸', 'La línea dibujada es una cara: la viga queda a la derecha, yendo de la primera punta a la segunda'],
];

export function crearEntrepisoPlanta(ctx: CtxEntrepiso) {
  let activo = false, que: Que = 'viga';
  let tipoViga: TipoViga = 'descolgada', justif: JustifViga = 'eje', formaNueva: 'recta' | 'arco' = 'recta';
  const medidas = { viga: { ...VIGA_POR_DEFECTO.descolgada }, abaco: { forma: 'columna' as Abaco['forma'], vuelo: ABACO_POR_DEFECTO.vuelo, espesor: ABACO_POR_DEFECTO.espesor }, capitel: { ...CAPITEL_POR_DEFECTO } };
  /** la viga que se dibuja: primera punta, segunda (en arco, falta por dónde pasa) y el cursor */
  let ini: Punto | null = null, fin: Punto | null = null, cursor: Punto | null = null, sel: string | null = null;

  const panel = mk('div', '', 'calco-panel piezas-panel entrepiso-panel');
  panel.hidden = true;
  // un botón por herramienta, en el grupo «Entrepiso» de la barra (planta.ts decide qué hace el clic)
  const botones: Record<Que, HTMLButtonElement> = {
    losa: Object.assign(mk('button', 'Tipo losa'), { type: 'button', title: 'Tipo de losa: el tipo de losa por tramos de altura (maciza, sin vigas, nervurada, casetonada, viguetas pretensadas, colaborante) y las vigas de borde' }),
    viga: Object.assign(mk('button', 'Viga'), { type: 'button', title: 'Viga: dos toques, o tres en arco (descolgada, invertida o plana; al eje o a una cara). Pesa en la carga permanente y puede acoplar tabiques.' }),
    abaco: Object.assign(mk('button', 'Ábaco'), { type: 'button', title: 'Ábaco: tocá una columna (igual a la columna o rectangular)' }),
    capitel: Object.assign(mk('button', 'Capitel'), { type: 'button', title: 'Capitel: tocá una columna (cono, pirámide o polígono, según la columna)' }),
  };
  const marcarBotones = () => (Object.keys(botones) as Que[]).forEach(k => botones[k].setAttribute('aria-pressed', String(activo && que === k)));

  const ent = (): Entrepiso => estado.proyecto.entrepiso ?? {};
  const cambiar = (f: (e: Entrepiso) => void) => { let fuera = false; estado.cambiar(p => { const e = (p.entrepiso ??= {}); f(e); fuera = acotarEntrepiso(e); }); if (fuera) ctx.mensaje('Esa medida no sirve para el entrepiso: quedó en la más cercana que se puede.'); };
  const zFT = () => { const p = estado.proyecto; return { zF: p.niveles.at(-1)?.cota ?? 0, zT: p.niveles[0]?.cota ?? 0 }; };
  /** las columnas que se ven en el nivel (las que siguen arriba o las que llegan desde abajo) */
  const columnasNivel = (): Muro[] => { const z = ctx.zNivel(), { zF, zT } = zFT(); return estado.proyecto.muros.filter(m => esColumna(m) && (presenteEn(m, z, zF, zT) || columnaLlegaA(m, z))); };
  // (en su lugar en este nivel, si gira con la losa: la que sigue arriba o la que llega de abajo)
  const columnaBajo = (q: Punto, tol = 0.1) => { const z = ctx.zNivel(); return columnasNivel().find(m => (m.gira ? [muroEn(m, z), muroEn(m, z - 0.01)] : [m]).some(c => rectangulos(c).some(r => Math.abs(q.x - r.x) <= r.ax / 2 + tol && Math.abs(q.y - r.y) <= r.ay / 2 + tol))) ?? null; };
  /**
   * la punta de una viga: el centro de la columna si se toca una (o se pasa cerca), si no el imán de la planta; la
   * segunda punta, además, se endereza si la viga queda a menos de 3° de horizontal o vertical
   */
  const puntaViga = (ev: PointerEvent, desde: Punto | null): Punto => {
    const w = ctx.aMundo(ev), m = columnaBajo(w, 0.35);
    let q = m ? centroColumna(muroEn(m, ctx.zNivel())) : ctx.pegar(ev);
    if (desde && !m) {
      const ang = Math.abs(Math.atan2(q.y - desde.y, q.x - desde.x) * 180 / Math.PI);       // 0 a 180
      if (ang < 3 || ang > 177) q = { x: q.x, y: desde.y };
      else if (Math.abs(ang - 90) < 3) q = { x: desde.x, y: q.y };
    }
    return { x: +q.x.toFixed(3), y: +q.y.toFixed(3) };
  };
  /** la flecha que da un punto: su distancia a la cuerda (con signo), con un imán a recta y a medio círculo */
  const flechaDesde = (a: Punto, b: Punto, q: Punto) => {
    const dx = b.x - a.x, dy = b.y - a.y, c = Math.hypot(dx, dy) || 1;
    let f = ((q.x - a.x - dx / 2) * -dy + (q.y - a.y - dy / 2) * dx) / c;
    if (Math.abs(f) < 0.08) f = 0;
    if (Math.abs(Math.abs(f) - c / 2) < 0.08) f = Math.sign(f) * c / 2;
    return +Math.max(-c / 2, Math.min(c / 2, f)).toFixed(3);
  };

  // ------------------------------------------------------------------ qué hay bajo el puntero
  const vigaBajo = (q: Punto) => vigasEn(estado.proyecto, ctx.zNivel()).find(v => {
    // tocar el cuerpo de la viga (también con justificación a una cara) o cerca de su línea
    return dentroPol(q, contornoViga(v)) || distanciaViga(q, v) <= v.ancho / 2 + Math.max(0.15, ini ? 0 : 6 / Math.abs(ctx.X(1) - ctx.X(0)));   // de lejos una viga son 3 px
  }) ?? null;
  const cols = () => new Map(estado.proyecto.muros.filter(esColumna).map(m => [m.id, m]));
  const abacoBajo = (q: Punto) => { const z = ctx.zNivel(), c = cols(); return abacosDe(estado.proyecto).find(ab => { const m = c.get(ab.columna); if (!m || !enCota(ab, z)) return false; const k = centroColumna(m); return dentroPol(q, enLaColumna(m, z, contornoForma(formaAbaco(ab, formaColumna(m)), k.x, k.y))); }) ?? null; };
  const capitelBajo = (q: Punto) => { const z = ctx.zNivel(), c = cols(); return capitelesDe(estado.proyecto).find(cp => { const m = c.get(cp.columna), fc = m ? formaColumna(m) : null; if (!m || !fc || !enCota(cp, z)) return false; const k = centroColumna(m); return dentroPol(q, enLaColumna(m, z, contornoForma(agrandar(fc, cp.vuelo), k.x, k.y))); }) ?? null; };
  /** el elemento del entrepiso bajo un punto, de lo más chico a lo más grande: viga, capitel, ábaco */
  const elementoBajo = (q: Punto): { id: string; que: Que } | null => {
    const v = vigaBajo(q); if (v) return { id: v.id, que: 'viga' };
    const k = capitelBajo(q); if (k) return { id: k.id, que: 'capitel' };
    const a = abacoBajo(q); if (a) return { id: a.id, que: 'abaco' };
    return null;
  };
  const elegirElemento = (e: { id: string; que: Que }) => { sel = e.id; que = e.que; ini = fin = null; armar(); ctx.redibujar(); };
  const vigaElegida = () => (sel ? vigasDe(estado.proyecto).find(v => v.id === sel) ?? null : null);
  /** predimensionado (CIRSOC 201-25), una vez por cambio del proyecto */
  let predim: { rev: number; r: Predimensionado } | null = null;
  const pre = () => { if (!predim || predim.rev !== estado.revision) predim = { rev: estado.revision, r: predimensionado(estado.proyecto) }; return predim.r; };
  const preNivel = () => pre().niveles.find(n => Math.abs(n.z - ctx.zNivel()) < 1e-6);
  const pct = (x: number) => (isFinite(x) ? `${Math.round(x * 100)} %` : '—');
  const chip = (ok: boolean, txt?: string) => mk('span', txt ?? (ok ? 'verifica' : 'no verifica'), `chip-estado ${ok ? 'verifica' : 'no-verifica'}`);
  const filaEspesor = (e: Espesor) => { const d = mk('div', '', 'ep-control'); d.append(chip(e.ok), ` ${e.nombre}: ${f2(e.h)} m ${e.ok ? '≥' : '<'} ${f2(e.hMin)} m`); d.title = e.regla; d.append(mk('span', e.regla, 'ep-regla')); return d; };
  const filaPunz = (x: Punzonado, detalle: boolean) => {
    const d = mk('div', '', 'ep-control'); d.append(chip(x.ok, pct(x.uso)), ` ${x.columna} (${x.ubicacion}), ${x.seccion}: Vu ${f2(x.Vu)} t / φVc ${f2(x.phiVc)} t`);
    if (detalle) d.append(mk('span', `d ${f2(x.d)} m · bo ${f2(x.bo)} m · β ${f2(x.beta)} · αs ${x.alfaS} · λs ${f2(x.lambdaS)} · vc ${f2(x.vc)} MPa · área ${f2(x.area)} m²${x.areaEstimada ? ' (de la grilla)' : ''}`, 'ep-regla'));
    return d;
  };
  /** la verificación de predimensionado (CIRSOC 201-25) que corresponde a lo que se ve en la carta */
  function bloquePredim(cual: 'losa' | 'columnas' | 'vigas' | Viga) {
    const r = pre(), n = preNivel(), caja = mk('details', '', 'ep-predim');
    const sum = mk('summary', 'Predimensionado (CIRSOC 201-25)');
    caja.append(sum);
    const cuerpo = mk('div');
    if (cual === 'losa') {
      if (n?.losa) cuerpo.append(filaEspesor(n.losa)); else cuerpo.append(mk('span', 'Espesor mínimo (8.3.1.1): solo para losas en dos direcciones que apoyan en columnas; este nivel no tiene columnas con su forma (Muros → Insertar pieza).', 'nota-chica'));
      if (n?.abacos.length) n.abacos.forEach(a => cuerpo.append(filaEspesor(a)));
      const peor = n?.punzonado.reduce<Punzonado | null>((m, x) => (!m || x.uso > m.uso ? x : m), null);
      if (peor) cuerpo.append(mk('span', `Punzonado: la columna más cargada es ${peor.columna} (${pct(peor.uso)}); el detalle, con Ábaco o Capitel.`, 'nota-chica'));
      const malas = r.vigas.filter(v => !v.ok).length;
      const nv = r.vigas.length;
      if (nv) cuerpo.append(mk('span', `Vigas (9.3.1.1): ${malas ? `${malas} de ${nv} no ${malas === 1 ? 'llega' : 'llegan'} a la altura mínima` : nv === 1 ? 'la viga llega a la altura mínima' : `las ${nv} llegan a la altura mínima`}.`, 'nota-chica'));
    } else if (cual === 'columnas') {
      if (!n?.punzonado.length) cuerpo.append(mk('span', 'Sin columnas en este nivel: el punzonado se controla en las columnas (Muros → Insertar pieza).', 'nota-chica'));
      // el detalle de las cuentas, en la más cargada y en las que no verifican (las demás, en una línea)
      [...(n?.punzonado ?? [])].sort((a, b) => b.uso - a.uso).forEach((x, i) => cuerpo.append(filaPunz(x, i === 0 || !x.ok)));
      n?.abacos.forEach(a => cuerpo.append(filaEspesor(a)));
    } else if (cual === 'vigas') {
      if (!r.vigas.length) cuerpo.append(mk('span', 'Todavía no hay vigas.', 'nota-chica'));
      r.vigas.forEach(v => cuerpo.append(filaEspesor(v)));
    } else {
      const v = r.vigas.find(x => x.nombre === (nombresEntrepiso(estado.proyecto).get(cual.id) ?? cual.id));
      if (v) cuerpo.append(filaEspesor(v));
    }
    n?.notas.forEach(t => cuerpo.append(mk('span', t, 'nota-chica')));
    cuerpo.append(mk('span', 'Controles de predimensionado: no reemplazan el cálculo de flechas ni el de la transferencia de momento. d = h − 30 mm; qu = 1,2 D + 1,6 L.', 'nota-chica'));
    caja.append(cuerpo);
    const hayMal = cual === 'losa' ? !!(n?.losa && !n.losa.ok) || !!n?.abacos.some(a => !a.ok) : cual === 'columnas' ? !!n?.punzonado.some(x => !x.ok) : cual === 'vigas' ? r.vigas.some(v => !v.ok) : false;
    if (hayMal) sum.append(' ', chip(false, 'revisar'));
    caja.open = true;
    return caja;
  }

  /** arrastre de la viga elegida: una punta, el medio (la flecha) o toda; mientras dura, la viga que se ve */
  let arrastre: { id: string; cual: 'a' | 'b' | 'flecha' | 'toda'; previa: Viga; desde: Punto; orig: Viga; movio: boolean } | null = null;
  const conPrevia = (v: Viga): Viga => (arrastre && arrastre.id === v.id ? arrastre.previa : v);

  function activar(q?: Que) { if (q && q !== que) { que = q; sel = null; } activo = true; panel.hidden = false; ini = fin = null; armar(); ctx.redibujar(); }
  function desactivar() { activo = false; panel.hidden = true; ini = fin = null; cursor = null; sel = null; marcarBotones(); ctx.redibujar(); }

  // ------------------------------------------------------------------ carta
  function armar() {
    marcarBotones(); ctx.alArmar?.(que);
    panel.replaceChildren();
    const p = estado.proyecto, nom = nombresEntrepiso(p);
    panel.append(mk('b', 'Entrepiso'), segmentos<Que>('Qué se pone', [['losa', 'Tipo de losa'], ['viga', 'Viga'], ['abaco', 'Ábaco'], ['capitel', 'Capitel']], que, k => { que = k; ini = fin = null; sel = null; armar(); ctx.redibujar(); }));
    const elegido = sel ? (vigasDe(p).find(v => v.id === sel) ?? abacosDe(p).find(a => a.id === sel) ?? capitelesDe(p).find(k => k.id === sel)) : null;
    if (elegido) armarElegido(elegido, nom.get(elegido.id) ?? elegido.id);
    else if (que === 'losa') armarLosa();
    else if (que === 'viga') armarNuevaViga();
    else armarNuevoEnColumna();
    panel.append(bloquePredim(elegido && 'a' in elegido && typeof elegido.a === 'object' ? elegido as Viga : que === 'losa' ? 'losa' : que === 'viga' ? 'vigas' : 'columnas'));
    if (que !== 'losa' || elegido) {
      // la opción de acople y los avisos
      const ac = mk('label', '', 'ep-acople');
      const cb = mk('input'); cb.type = 'checkbox'; cb.checked = !!ent().acoplarVigas;
      cb.addEventListener('change', () => { cambiar(e => { e.acoplarVigas = cb.checked || null; }); ctx.mensaje(cb.checked ? 'Vigas de acople: con el método CIRSOC, la viga que une dos tabiques en línea de la misma pieza entra como dintel al J acoplado.' : 'Vigas de acople apagadas: las vigas solo pesan.'); });
      ac.append(cb, ' Vigas de acople en el cálculo (CIRSOC)');
      ac.title = 'Una viga recta en el sentido del viento que une dos tabiques en línea de la misma pieza se cuenta como dintel (muros acoplados, método continuo). Apagado, las vigas solo pesan.';
      panel.append(ac);
    }
    const rects = estado.proyecto.muros.flatMap(m => rectangulos(m));
    const av = avisosEntrepiso(p, rects, z => espesorLosaEn(p, z));
    if (av.length) { const ul = mk('ul', '', 'entrepiso-avisos'); av.slice(0, 6).forEach(t => ul.append(mk('li', t))); if (av.length > 6) ul.append(mk('li', `y ${av.length - 6} más…`)); panel.append(ul); }
    const n = vigasDe(p).length + abacosDe(p).length + capitelesDe(p).length;
    if (n) panel.append(mk('span', `${vigasDe(p).length} vigas · ${abacosDe(p).length} ábacos · ${capitelesDe(p).length} capiteles. Pesan en la carga permanente de su nivel (CIRSOC y FEM); la planilla de la cátedra no cambia.`, 'nota-chica'));
  }
  const campo = (etq: string, v: number, f: (x: number) => void, unidad = 'm', tit = '', negativo = false) => {
    const l = mk('label', '', 'fila-vertices'); if (tit) l.title = tit;
    const i = mk('input'); i.type = 'text'; i.inputMode = 'decimal'; i.className = 'campo-vertice'; i.value = f2(v);
    i.addEventListener('change', () => { const x = Number(i.value.replace(',', '.')); if (isFinite(x) && (negativo || x >= 0)) f(x); else i.value = f2(v); });
    l.append(etq, ' ', i, unidad ? ` ${unidad}` : ''); return l;
  };
  const niveles = (e: { zDesde?: number | null; zHasta?: number | null }, f: (k: 'zDesde' | 'zHasta', z: number | null) => void) => {
    const p = estado.proyecto;
    const uno = (etq: string, k: 'zDesde' | 'zHasta', vacio: string) => {
      const l = mk('label', '', 'fila-vertices'), sl = mk('select'); sl.append(new Option(vacio, ''), ...p.niveles.map(n => new Option(n.nombre, String(n.cota))));
      const v = e[k]; sl.value = v === null || v === undefined ? '' : String(v); sl.addEventListener('change', () => f(k, sl.value === '' ? null : Number(sl.value)));
      l.append(etq, ' ', sl); return l;
    };
    return [uno('desde', 'zDesde', 'el primer nivel'), uno('hasta', 'zHasta', 'la azotea')];
  };
  const subtitulo = (t: string) => mk('span', t, 'ep-sub');
  /** tipo, ancho y alto de la viga que se va a poner (los comparten «Viga» y las vigas de borde) */
  const seccionNueva = () => [
    segmentos<TipoViga>('Tipo de viga', (['descolgada', 'invertida', 'plana'] as const).map(k => [k, NOMBRE_TIPO_VIGA[k]] as [TipoViga, string]), tipoViga,
      k => { tipoViga = k; medidas.viga = { ...VIGA_POR_DEFECTO[k] }; if (k === 'plana') medidas.viga.alto = espesorLosaEn(estado.proyecto, ctx.zNivel()); armar(); }),
    campo('ancho', medidas.viga.ancho, x => { medidas.viga.ancho = enLimite('ancho', x); armar(); }),
    ...(tipoViga === 'plana' ? [] : [campo('alto total', medidas.viga.alto, x => { medidas.viga.alto = enLimite('alto', x); armar(); }, 'm', 'Con la losa incluida')]),
  ];
  function armarNuevaViga() {
    panel.append(...seccionNueva(),
      subtitulo('Forma'), segmentos<'recta' | 'arco'>('Forma', [['recta', 'Recta', 'Dos toques: una punta y la otra'], ['arco', 'En arco', 'Tres toques: las dos puntas y por dónde pasa el arco']], formaNueva, k => { formaNueva = k; fin = null; armar(); ctx.redibujar(); }),
      subtitulo('Justificación (J)'), segmentos<JustifViga>('Justificación', JUSTIFS, justif, k => { justif = k; armar(); ctx.redibujar(); }),
      mk('span', !ini ? `Tocá una punta${formaNueva === 'arco' ? ', la otra y por dónde pasa el arco' : ' y después la otra'}: se pegan a muros, columnas, ejes y guías. Va en todos los niveles; los niveles se cambian después en la carta.`
        : !fin ? 'Tocá la otra punta (Esc deja de dibujarla).' : 'Tocá por dónde pasa el arco (cerca de la cuerda queda recta).', 'nota-chica'));
  }
  function armarNuevoEnColumna() {
    if (que === 'abaco') {
      panel.append(segmentos<Abaco['forma']>('Forma del ábaco', [['columna', 'Igual a la columna'], ['rectangular', 'Rectangular']], medidas.abaco.forma, k => { medidas.abaco.forma = k; armar(); }),
        campo('vuelo desde la cara', medidas.abaco.vuelo, x => { medidas.abaco.vuelo = enLimite('vuelo', x); armar(); }, 'm', 'Cuánto sale de cada cara de la columna'),
        campo('espesor bajo la losa', medidas.abaco.espesor, x => { medidas.abaco.espesor = enLimite('espesor', x); armar(); }));
    } else {
      panel.append(campo('alto', medidas.capitel.alto, x => { medidas.capitel.alto = enLimite('alto', x); armar(); }), campo('vuelo', medidas.capitel.vuelo, x => { medidas.capitel.vuelo = enLimite('vuelo', x); armar(); }, 'm', 'Cuánto crece la sección arriba en cada lado'),
        mk('span', 'La forma la da la columna: circular, cono; cuadrada o rectangular, pirámide; poligonal, pirámide de n lados con el mismo giro.', 'nota-chica'));
    }
    const nCols = columnasNivel().length;
    const todas = boton('En todas las columnas', 'Pone uno en cada columna de este nivel que todavía no tiene', () => {
      const cs = columnasNivel().filter(m => formaColumna(m) && !(que === 'abaco' ? abacosDe(estado.proyecto) : capitelesDe(estado.proyecto)).some(e => e.columna === m.id));
      if (!cs.length) { ctx.mensaje('No hay columnas sin ' + (que === 'abaco' ? 'ábaco' : 'capitel') + ' en este nivel.'); return; }
      cambiar(e => cs.forEach(m => poner(e, m)));
      ctx.mensaje(`${cs.length} ${que === 'abaco' ? 'ábacos' : 'capiteles'} puestos, en todos los niveles de cada columna.`); armar();
    });
    todas.disabled = !nCols;
    panel.append(mk('span', nCols ? `Tocá una columna para ponerle ${que === 'abaco' ? 'un ábaco' : 'un capitel'} (o elegir el que tiene).` : 'Este nivel no tiene columnas: se insertan con Muros → Insertar pieza (cuadradas, poligonales o circulares).', 'nota-chica'), todas);
  }
  /** la carta de «Tipo de losa»: los tramos de losa y las vigas de borde del nivel */
  function armarLosa() {
    const p = estado.proyecto, z = ctx.zNivel(), t = tramoLosaEn(p, z);
    panel.append(mk('span', `En este nivel: ${t ? `${nombreLosa(t).toLowerCase()} de ${f2(t.espesor)} m` : `losa de ${f2(espesorLosaEn(p, z))} m (sin tramos)`}.`, 'nota-chica'),
      subtitulo('Tipo de losa por tramos de altura'), cuerpoLosas(() => { armar(); ctx.redibujar(); }),
      subtitulo('Vigas de borde (zuncho)'), mk('span', 'Una viga por lado del contorno de la losa de este nivel, recta o en arco como el borde, con la cara de afuera al ras.', 'nota-chica'),
      ...seccionNueva(),
      boton('Poner vigas de borde en este nivel', 'Solo en el nivel que se ve; después se elige cada una y se cambian sus niveles', () => {
        const pp = estado.proyecto, i = pp.niveles.findIndex(n => Math.abs(n.cota - z) < 1e-6);
        if (i < 0) return;
        const vs = vigasDeBorde(plantaDeNivel(pp, i).silueta, medidas.viga.ancho, tipoViga === 'plana' ? espesorLosaEn(pp, z) : medidas.viga.alto, tipoViga);
        if (!vs.length) { ctx.mensaje('La losa de este nivel no tiene contorno.'); return; }
        cambiar(e => vs.forEach(v => { const id = idNuevo({ ...pp, entrepiso: e }, 'v'); (e.vigas ??= []).push({ id, ...v, zDesde: z, zHasta: z }); }));
        ctx.mensaje(`${vs.length} vigas de borde en ${pp.niveles[i].nombre} (${vs.filter(v => v.flecha).length} en arco). Tocá una para cambiarla o llevarla a otros niveles.`);
        armar(); ctx.redibujar();
      }));
  }
  /** pone un ábaco o un capitel en la columna, con las medidas de la carta */
  function poner(e: Entrepiso, m: Muro): string {
    const fc = formaColumna(m);
    if (que === 'abaco') {
      const id = idNuevo({ ...estado.proyecto, entrepiso: e }, 'ab'), v = medidas.abaco.vuelo;
      const ancho = fc ? (fc.forma === 'rectangular' ? Math.max(fc.ax, fc.ay) : fc.D) : 0.5;
      const ax = fc?.forma === 'rectangular' ? fc.ax : ancho, ay = fc?.forma === 'rectangular' ? fc.ay : ancho;
      (e.abacos ??= []).push({ id, columna: m.id, forma: medidas.abaco.forma, a: +(medidas.abaco.forma === 'columna' ? ancho + 2 * v : ax + 2 * v).toFixed(3), b: +(ay + 2 * v).toFixed(3), espesor: medidas.abaco.espesor });
      return id;
    }
    const id = idNuevo({ ...estado.proyecto, entrepiso: e }, 'k');
    (e.capiteles ??= []).push({ id, columna: m.id, alto: medidas.capitel.alto, vuelo: medidas.capitel.vuelo });
    return id;
  }
  function armarElegido(x: Viga | Abaco | Capitel, nombre: string) {
    const id = x.id;
    const mod = <T extends Viga | Abaco | Capitel>(f: (o: T) => void) => { cambiar(e => { const o = [...(e.vigas ?? []), ...(e.abacos ?? []), ...(e.capiteles ?? [])].find(y => y.id === id); if (o) f(o as T); }); armar(); ctx.redibujar(); };
    const fila = mk('div', '', 'fila-acciones');
    fila.append(boton('Listo', 'Deja de editarlo y vuelve a poner', () => { sel = null; armar(); ctx.redibujar(); }), boton('Borrar', 'También: Supr', () => borrarElegido()));
    if ('a' in x && typeof x.a === 'object') {
      const v = x as Viga, fl = flechaViga(v), cuerda = Math.hypot(v.b.x - v.a.x, v.b.y - v.a.y), h = cuerda / 2;
      const radio = fl ? (h * h + fl * fl) / (2 * Math.abs(fl)) : 0;
      panel.append(mk('b', `Viga ${nombre} · ${f2(largoViga(v))} m${fl ? ' de arco' : ''}`),
        segmentos<TipoViga>('Tipo de viga', (['descolgada', 'invertida', 'plana'] as const).map(k => [k, NOMBRE_TIPO_VIGA[k]] as [TipoViga, string]), v.tipo,
          k => mod<Viga>(o => { o.tipo = k; if (k === 'plana') { o.alto = espesorLosaEn(estado.proyecto, ctx.zNivel()); if (o.ancho < 0.4) o.ancho = VIGA_POR_DEFECTO.plana.ancho; } })),
        campo('ancho', v.ancho, a => mod<Viga>(o => { o.ancho = Math.max(0.05, a); })),
        ...(v.tipo === 'plana' ? [] : [campo('alto total', v.alto, a => mod<Viga>(o => { o.alto = Math.max(0.05, a); }))]),
        subtitulo('Forma'),
        segmentos<'recta' | 'curva'>('Recta o curva', [['recta', 'Recta'], ['curva', 'Curva', 'Un arco por las dos puntas; también se arrastra el tirador del medio']], fl ? 'curva' : 'recta',
          k => mod<Viga>(o => { o.flecha = k === 'recta' ? null : +(fl || cuerda / 8).toFixed(3); })),
        ...(fl ? [
          campo('flecha', Math.abs(fl), y => mod<Viga>(o => { o.flecha = Math.min(y, h) * (Math.sign(fl) || 1) || null; }), 'm', `Del medio de la cuerda al medio del arco (hasta ${f2(h)} m: medio círculo)`),
          campo('radio', radio, r => mod<Viga>(o => { const rr = Math.max(r, h); o.flecha = +((rr - Math.sqrt(rr * rr - h * h)) * (Math.sign(fl) || 1)).toFixed(4) || null; }), 'm', `Radio del arco (como mínimo media cuerda, ${f2(h)} m)`),
          boton('Del otro lado', 'El arco hacia el otro lado de la cuerda', () => mod<Viga>(o => { o.flecha = -fl; })),
        ] : []),
        subtitulo('Justificación'),
        segmentos<JustifViga>('Justificación', JUSTIFS, v.justif ?? 'eje', k => mod<Viga>(o => { o.justif = k === 'eje' ? null : k; })),
        subtitulo('Puntas'),
        mk('div', '', 'ep-puntas'),
        ...niveles(v, (k, z) => mod<Viga>(o => { o[k] = z; })));
      const pu = panel.querySelector('.ep-puntas')!;
      (['a', 'b'] as const).forEach((k, i) => pu.append(
        campo(`${i + 1} x`, v[k].x, n => mod<Viga>(o => { o[k] = { ...o[k], x: n }; }), '', 'Coordenada x de la punta (m)', true),
        campo('y', v[k].y, n => mod<Viga>(o => { o[k] = { ...o[k], y: n }; }), 'm', 'Coordenada y de la punta (m)', true)));
      panel.append(mk('span', 'En la planta: arrastrá las puntas, el medio (la curva) o el cuerpo (la mueve entera). J cambia la justificación.', 'nota-chica'));
    } else if ('forma' in x) {
      const ab = x as Abaco, m = estado.proyecto.muros.find(w => w.id === ab.columna);
      panel.append(mk('b', `Ábaco ${nombre} en ${m?.id ?? ab.columna}`),
        segmentos<Abaco['forma']>('Forma del ábaco', [['columna', 'Igual a la columna'], ['rectangular', 'Rectangular']], ab.forma, k => mod<Abaco>(o => { o.forma = k; })),
        campo(ab.forma === 'rectangular' ? 'a (en x)' : 'ancho total', ab.a, a => mod<Abaco>(o => { o.a = Math.max(0.1, a); })),
        ...(ab.forma === 'rectangular' ? [campo('b (en y)', ab.b, b => mod<Abaco>(o => { o.b = Math.max(0.1, b); }))] : []),
        campo('espesor bajo la losa', ab.espesor, e => mod<Abaco>(o => { o.espesor = Math.max(0.02, e); })),
        ...niveles(ab, (k, z) => mod<Abaco>(o => { o[k] = z; })));
    } else {
      const k = x as Capitel, m = estado.proyecto.muros.find(w => w.id === k.columna);
      panel.append(mk('b', `Capitel ${nombre} en ${m?.id ?? k.columna}`), campo('alto', k.alto, a => mod<Capitel>(o => { o.alto = Math.max(0.05, a); })),
        campo('vuelo', k.vuelo, v => mod<Capitel>(o => { o.vuelo = v; })), ...niveles(k, (kk, z) => mod<Capitel>(o => { o[kk] = z; })));
    }
    panel.append(fila);
  }
  function borrarElegido() {
    if (!sel) return false;
    const id = sel, nombre = nombresEntrepiso(estado.proyecto).get(id) ?? id;
    cambiar(e => { e.vigas = (e.vigas ?? []).filter(v => v.id !== id); e.abacos = (e.abacos ?? []).filter(a => a.id !== id); e.capiteles = (e.capiteles ?? []).filter(k => k.id !== id); });
    sel = null; armar(); ctx.mensaje(`${nombre} borrado.`);
    return true;
  }
  /** pone la viga que se terminó de dibujar */
  function ponerViga(a: Punto, b: Punto, flecha: number | null) {
    const p = estado.proyecto, z = ctx.zNivel();
    let id = '';
    const alto = tipoViga === 'plana' ? espesorLosaEn(p, z) : medidas.viga.alto;
    cambiar(e => { id = idNuevo({ ...p, entrepiso: e }, 'v'); (e.vigas ??= []).push(vigaDesdeNivel<Viga>(p, { id, a, b, tipo: tipoViga, ancho: medidas.viga.ancho, alto, ...(flecha ? { flecha } : {}), ...(justif !== 'eje' ? { justif } : {}) }, z)); });
    const v = vigasDe(estado.proyecto).find(x => x.id === id)!, nombre = nombresEntrepiso(estado.proyecto).get(id) ?? id;
    ctx.mensaje(`Viga ${nombre} ${NOMBRE_TIPO_VIGA[tipoViga].toLowerCase()}${flecha ? ' en arco' : ''} de ${f2(largoViga(v))} m (${f2(medidas.viga.ancho)} × ${f2(alto)}, ${NOMBRE_JUSTIF[justif].toLowerCase()}) en todos los niveles. Seguí con otra o tocala para cambiarla.`);
  }

  // ------------------------------------------------------------------ toques
  /** desde «Elegir»: si se toca un elemento del entrepiso, lo elige (planta.ts abre la herramienta) */
  function tocarDesdeElegir(ev: PointerEvent): boolean {
    const e = elementoBajo(ctx.aMundo(ev));
    if (!e) return false;
    sel = e.id; que = e.que; ini = fin = null;
    return true;
  }
  /** empieza a arrastrar algo de la viga elegida si el toque cae en su tirador (o en su cuerpo) */
  function empezarArrastre(w: Punto): boolean {
    const z = ctx.zNivel(), v = sel ? vigasEn(estado.proyecto, z).find(x => x.id === sel) : null;   // donde está en este nivel
    if (!v) return false;
    const cerca = (q: Punto) => Math.hypot(ctx.X(w.x) - ctx.X(q.x), ctx.Y(w.y) - ctx.Y(q.y)) <= 14;
    const cual = cerca(v.a) ? 'a' : cerca(v.b) ? 'b' : cerca(medioViga(v)) ? 'flecha' : vigaBajo(w)?.id === v.id ? 'toda' : null;
    if (!cual) return false;
    arrastre = { id: v.id, cual, previa: { ...v }, desde: w, orig: { ...v, a: { ...v.a }, b: { ...v.b } }, movio: false };
    const soltar = () => {
      removeEventListener('pointerup', soltar); removeEventListener('pointercancel', soltar);
      const ar = arrastre; arrastre = null;
      if (!ar || !ar.movio) { ctx.redibujar(); return; }
      const nv = ar.previa, g = vigaDesdeNivel(estado.proyecto, nv, ctx.zNivel());
      cambiar(e => { const o = (e.vigas ?? []).find(x => x.id === ar.id); if (o) { o.a = g.a; o.b = g.b; o.flecha = g.flecha || null; } });
      ctx.mensaje(ar.cual === 'flecha' ? (nv.flecha ? `Viga curva: flecha ${f2(Math.abs(nv.flecha))} m, ${f2(largoViga(nv))} m de arco.` : 'Viga recta.') : `Viga de ${f2(largoViga(nv))} m.`);
      armar(); ctx.redibujar();
    };
    addEventListener('pointerup', soltar); addEventListener('pointercancel', soltar);
    ctx.redibujar();
    return true;
  }
  function pointerdown(ev: PointerEvent): boolean {
    if (!activo || ev.button !== 0) return false;
    ev.preventDefault();
    const w = ctx.aMundo(ev), p = estado.proyecto;
    // con algo elegido: sus tiradores; sin una viga a medio dibujar, tocar algo hecho lo elige (desde cualquier herramienta)
    if (!ini && empezarArrastre(w)) return true;
    if (!ini) {
      const enCol = que === 'abaco' || que === 'capitel' ? columnaBajo(w, 0.1) : null;
      const e = enCol ? null : elementoBajo(w);
      if (e && !(que === 'viga' && e.que !== 'viga')) { elegirElemento(e); return true; }
    }
    if (que === 'losa') { if (sel) { sel = null; armar(); ctx.redibujar(); } else ctx.mensaje('Con «Tipo de losa» se elige la losa en la carta; para poner vigas, ábacos o capiteles, elegí su herramienta.'); return true; }
    if (que === 'viga') {
      if (!ini) { ini = puntaViga(ev, null); fin = null; sel = null; armar(); ctx.redibujar(); return true; }
      if (!fin) {
        const q = puntaViga(ev, ini);
        if (Math.hypot(q.x - ini.x, q.y - ini.y) < 0.3) { ctx.mensaje('La viga es muy corta: tocá la otra punta más lejos.'); return true; }
        if (formaNueva === 'arco') { fin = q; armar(); ctx.redibujar(); return true; }
        const a = ini; ini = null;
        ponerViga(a, q, null); armar(); return true;
      }
      // tercer toque del arco: por dónde pasa
      const a = ini, b = fin; ini = fin = null;
      ponerViga(a, b, flechaDesde(a, b, w) || null); armar(); return true;
    }
    const m = columnaBajo(w, 0.35);
    if (!m) { ctx.mensaje(sel ? 'Tocá una columna (o Esc para soltar lo elegido).' : 'Tocá una columna.'); return true; }
    const ya = (que === 'abaco' ? abacosDe(p) : capitelesDe(p)).find(e => e.columna === m.id);
    if (ya) { sel = ya.id; armar(); ctx.redibujar(); return true; }
    if (!formaColumna(m)) { ctx.mensaje(`${m.id} es columna de pórtico: no lleva ${que === 'abaco' ? 'ábaco' : 'capitel'}.`); return true; }
    let id = ''; cambiar(e => { id = poner(e, m); });
    sel = id; armar();
    ctx.mensaje(`${que === 'abaco' ? 'Ábaco' : 'Capitel'} ${nombresEntrepiso(estado.proyecto).get(id)} en ${m.id}, en todos los niveles de la columna.`);
    return true;
  }
  function pointermove(ev: PointerEvent): boolean {
    if (activo && arrastre) {
      const ar = arrastre, w = ctx.aMundo(ev), o = ar.orig;
      if (ar.cual === 'a') ar.previa = { ...o, a: puntaViga(ev, o.b) };
      else if (ar.cual === 'b') ar.previa = { ...o, b: puntaViga(ev, o.a) };
      else if (ar.cual === 'flecha') ar.previa = { ...o, flecha: flechaDesde(o.a, o.b, w) || null };
      else { const q = ctx.pegar(ev), d = { x: +(q.x - ar.desde.x).toFixed(3), y: +(q.y - ar.desde.y).toFixed(3) }; ar.previa = { ...o, a: { x: o.a.x + d.x, y: o.a.y + d.y }, b: { x: o.b.x + d.x, y: o.b.y + d.y } }; }
      ar.movio = ar.movio || Math.hypot(ctx.X(w.x) - ctx.X(ar.desde.x), ctx.Y(w.y) - ctx.Y(ar.desde.y)) > 3;
      ctx.redibujar(); return true;
    }
    if (!activo || que !== 'viga' || !ini) return false;
    cursor = fin ? ctx.aMundo(ev) : puntaViga(ev, ini); ctx.redibujar(); return true;
  }
  function tecla(ev: KeyboardEvent): boolean {
    if (!activo || (ev.target as HTMLElement).closest?.('input, select, textarea')) return false;
    if (ev.key === 'Escape') { if (ini) { ini = fin = null; cursor = null; armar(); ctx.redibujar(); } else if (sel) { sel = null; armar(); ctx.redibujar(); } else return false; return true; }
    if ((ev.key === 'Delete' || ev.key === 'Backspace') && sel) { ev.preventDefault(); return borrarElegido(); }
    // J: la justificación (de la viga elegida o de la que se dibuja)
    if ((ev.key === 'j' || ev.key === 'J') && !ev.ctrlKey && !ev.metaKey) {
      const orden: JustifViga[] = ['eje', 'izq', 'der'], v = vigaElegida();
      if (v) { const n = orden[(orden.indexOf(v.justif ?? 'eje') + 1) % 3]; cambiar(e => { const o = (e.vigas ?? []).find(x => x.id === v.id); if (o) o.justif = n === 'eje' ? null : n; }); ctx.mensaje(`Justificación: ${NOMBRE_JUSTIF[n].toLowerCase()}.`); }
      else if (que === 'viga') { justif = orden[(orden.indexOf(justif) + 1) % 3]; ctx.mensaje(`Justificación: ${NOMBRE_JUSTIF[justif].toLowerCase()}.`); }
      else return false;
      armar(); ctx.redibujar(); return true;
    }
    return false;
  }

  // ------------------------------------------------------------------ dibujo
  function dibujar(svg: SVGSVGElement) {
    const p = estado.proyecto, z = ctx.zNivel(), { X, Y, el } = ctx;
    if (!p.entrepiso && !(activo && ini)) return;
    const g = el('g', { class: `entrepiso-planta${activo ? ' activo' : ''}` });
    const pts = (v: Punto[]) => v.map(q => `${X(q.x).toFixed(1)},${Y(q.y).toFixed(1)}`).join(' ');
    const nom = nombresEntrepiso(p), cs = cols();
    abacosDe(p).forEach(ab => {
      const m = cs.get(ab.columna); if (!m || !enCota(ab, z)) return;
      const c = centroColumna(m), f = formaAbaco(ab, formaColumna(m)), k = enLaColumna(m, z, [c])[0];
      g.append(el('polygon', { points: pts(enLaColumna(m, z, contornoForma(f, c.x, c.y))), class: `ep-abaco${sel === ab.id ? ' elegido' : ''}` }));
      g.append(el('text', { x: X(k.x), y: Y(k.y) + (Y(c.y - (f.forma === 'rectangular' ? f.ay : f.D) / 2) - Y(c.y)) - 3, class: 'etiqueta ep-txt', 'text-anchor': 'middle' }, nom.get(ab.id) ?? ''));
    });
    capitelesDe(p).forEach(k => {
      const m = cs.get(k.columna), fc = m ? formaColumna(m) : null; if (!m || !fc || !enCota(k, z)) return;
      const c = centroColumna(m);
      g.append(el('polygon', { points: pts(enLaColumna(m, z, contornoForma(agrandar(fc, k.vuelo), c.x, c.y))), class: `ep-capitel${sel === k.id ? ' elegido' : ''}` }));
    });
    vigasEn(p, z).forEach(v0 => {
      const v = conPrevia(v0), elegida = activo && sel === v.id;
      g.append(el('polygon', { points: pts(contornoViga(v)), class: `ep-viga ${v.tipo}${sel === v.id ? ' elegido' : ''}` }));
      const { x: mx, y: my } = medioViga(v);
      const t = el('text', { x: X(mx), y: Y(my) - (elegida ? 12 : 4), class: 'etiqueta ep-txt', 'text-anchor': 'middle' }, `${nom.get(v.id) ?? ''} ${v.tipo === 'plana' ? 'pl.' : `${Math.round(v.ancho * 100)}×${Math.round(v.alto * 100)}`}`);
      t.append(el('title', {}, `Viga ${nom.get(v.id)} ${NOMBRE_TIPO_VIGA[v.tipo].toLowerCase()} de ${f2(v.ancho)} × ${f2(v.alto)} m, ${f2(largoViga(v))} m de largo`));
      g.append(t);
      // la viga elegida: la línea dibujada (si es una cara o curva), las puntas y el tirador del medio
      if (elegida) {
        if (flechaViga(v)) g.append(el('line', { x1: X(v.a.x), y1: Y(v.a.y), x2: X(v.b.x), y2: Y(v.b.y), class: 'ep-cuerda' }));
        ([[v.a, 'Arrastrar para mover esta punta (se pega a columnas, muros y guías)'], [v.b, 'Arrastrar para mover esta punta (se pega a columnas, muros y guías)']] as const).forEach(([q, tit]) => {
          const c = el('rect', { x: X(q.x) - 5, y: Y(q.y) - 5, width: 10, height: 10, class: 'ep-punta-tir' }); c.append(el('title', {}, tit)); g.append(c);
        });
        const tir = el('circle', { cx: X(mx), cy: Y(my), r: 6, class: 'ep-tirador' });
        tir.append(el('title', {}, 'Arrastrar para curvar la viga (un arco por las dos puntas); de vuelta a la cuerda, queda recta'));
        g.append(tir);
        if (arrastre?.id === v.id && arrastre.movio) g.append(el('text', { x: X(mx) + 10, y: Y(my) - 10, class: 'etiqueta ep-txt' }, arrastre.cual === 'flecha' ? (v.flecha ? `flecha ${f2(Math.abs(v.flecha))} m · ${f2(largoViga(v))} m` : 'recta') : `${f2(largoViga(v))} m`));
      }
    });
    // con Ábaco, Capitel o Tipo de losa: el uso de punzonado de cada columna (22.6), junto a ella
    if (activo && !ini && que !== 'viga') {
      const usos = columnasConPunzonado(preNivel());
      usos.forEach((x, id) => {
        const m = cs.get(id); if (!m) return;
        const c = enLaColumna(m, z, [m])[0], t = el('text', { x: X(c.x) + 9, y: Y(c.y) + 14, class: `etiqueta ep-uso ${x.ok ? 'ok' : 'mal'}` }, pct(x.uso));
        t.append(el('title', {}, `Punzonado de ${id} (${x.ubicacion}, ${x.seccion}): Vu ${f2(x.Vu)} t, φVc ${f2(x.phiVc)} t`));
        g.append(t);
      });
    }
    if (activo && ini && cursor) {
      const b = fin ?? cursor, flecha = fin ? flechaDesde(ini, fin, cursor) || null : null;
      const vp: Viga = { id: '', a: ini, b, tipo: tipoViga, ancho: medidas.viga.ancho, alto: medidas.viga.alto, flecha, justif };
      g.append(el('polygon', { points: pts(contornoViga(vp)), class: 'ep-viga previa' }));
      g.append(el('line', { x1: X(ini.x), y1: Y(ini.y), x2: X(b.x), y2: Y(b.y), class: 'ep-cuerda' }));
      g.append(el('text', { x: X(cursor.x) + 10, y: Y(cursor.y) - 10, class: 'etiqueta ep-txt' }, `${f2(largoViga(vp))} m${flecha ? ` · flecha ${f2(Math.abs(flecha))}` : ''}`));
    } else if (activo && ini) g.append(el('circle', { cx: X(ini.x), cy: Y(ini.y), r: 4, class: 'ep-punta' }));
    svg.appendChild(g);
  }

  return {
    panel, botones, get activo() { return activo; }, get que() { return que; }, activar, desactivar, armar,
    dibujar, pointerdown, pointermove, tecla, tocarDesdeElegir,
  };
}
