/** Paneles de datos de la etapa «Diseño» (proyecto, viento, materiales, niveles, muros, piezas), resultados, avisos y ayuda. */
import { renombrarMuroTangencias } from '../engine/seguirTangencias';
import { seccionQuePasaSi } from './quePasaSi';
import { filaExcelJ } from '../engine/planilla';
import { conEspesor } from '../engine/juntas';
import { dibujoPerfil } from './perfil';
import { AUTOR, ANIO, HASTA, LICENCIA_NOMBRE, LICENCIA_URL, vigente } from '../autoria';
import { estado, fmt, COLORES } from './estado';
import { irPaso, ponerVistaPaso } from './pasosDiseno';
import { confirmar, tarjeta } from './tarjeta';
import { aplicarRenumerar, planRenumerar, textoPlan } from '../engine/renumerar';
import { NOMBRE_CLASE, tipoDe, type ClasePieza, type Muro, type Nivel, type RolMolde, type TipoElemento } from '../engine/modelo';
import { desagrupar, espejarGrupo, girarGrupo } from '../engine/dibujo';
import { TENSION_ADM } from '../engine/verificaciones';
import { datosAlturaDe, pesoMuro } from '../engine/flexocompresion';
import { cotasDesdeCorte, factorUnidad, leerDXFCompleto, nombrarNiveles } from '../engine/cad';
import { grilla, filasElegidas, elegirFila, aNumero, type Columna } from './grilla';
import { h, seccion, type H } from './comp';
import { seccionEsquema } from './esquema';
import { borrarMuros, copiarNodo, grupoCerrado, grupoPorId, motivoNoEditable, motivoNoTransformable, muroBloqueado, murosDe } from '../engine/grupos';
import { piezaPropia, separarPieza, separarPiezasDe, unirEnPieza } from '../engine/piezasGrupos';
import { cajaMuro } from '../engine/modelo';
import { ESPESOR_POR_DEFECTO, NERVURADA_POR_DEFECTO, NOMBRE_RELLENO, VIGUETAS_POR_DEFECTO, cargaPermanenteMedia, dAdicional, pesoPropioLosa, tramosLosa, type Nervurada, type RellenoNervurada, type TramoLosa } from '../engine/losasTipo';
import { datos101De } from '../engine/cargas/cirsoc101';

const num = (v: string) => { const x = aNumero(v); return x === null || Number.isNaN(x) ? null : x; };

export interface OpcionesCampo {
  tipo?: string; ayuda?: string; lista?: string[]; unidad?: string; globo?: string;
  /** números: el menor y el mayor que valen (se incluyen); afuera, el campo no cambia el dato y dice por qué */
  min?: number; max?: number;
  /** números: tiene que ser mayor que 0 */
  positivo?: boolean;
  /** números: se puede dejar vacío (toma el valor por defecto) */
  vacio?: boolean;
  /** números: lo habitual; afuera se acepta, con un aviso debajo del campo para revisar la unidad o la coma */
  habitual?: [number, number];
}
const nro = (x: number) => String(x).replace('.', ',').replace('-', '−');
/** separa la unidad que se haya escrito detrás del número («48 m/s») */
const sinUnidad = (texto: string): [string, string] => { const m = texto.trim().match(/^([-+−–]?[\d.,\s]*\d)\s*([^\d\s.,eE+−–-].*)$/); return m ? [m[1], m[2].trim()] : [texto, '']; };
/** por qué no vale lo escrito en un campo de número (null si vale) */
export function motivoNumero(texto: string, o: OpcionesCampo): string | null {
  // la unidad del campo se puede escribir; otra (cm en un campo en m) no se convierte sola: se avisa
  const [n, un] = sinUnidad(texto), llana = (t: string) => t.toLowerCase().replace(/[²]/g, '2').replace(/[³]/g, '3').replace(/\s/g, '');
  if (un && o.unidad && llana(un) !== llana(o.unidad) && !Number.isNaN(aNumero(n))) return `va en ${o.unidad}, no en ${un.slice(0, 12)}`;
  const x = aNumero(un && o.unidad ? n : texto), u = o.unidad ? ` ${o.unidad}` : '';
  if (x === null) return o.vacio ? null : 'no puede quedar vacío';
  if (Number.isNaN(x)) return `«${texto.trim().slice(0, 20)}» no es un número`;
  if (o.positivo && x <= 0) return 'tiene que ser mayor que 0';
  if (o.min !== undefined && o.max !== undefined && (x < o.min || x > o.max)) return `tiene que estar entre ${nro(o.min)} y ${nro(o.max)}${u}`;
  if (o.min !== undefined && x < o.min) return `no puede ser menor que ${nro(o.min)}${u}`;
  if (o.max !== undefined && x > o.max) return `no puede ser mayor que ${nro(o.max)}${u}`;
  return null;
}

/**
 * Fila de formulario: rótulo · campo · unidad, y la ayuda debajo (sistema de ventanas). Un número que no vale no toca el
 * dato: el campo vuelve al valor de antes y debajo dice por qué. Uno raro (fuera de lo habitual) entra, con un aviso.
 */
export function campo(cont: H, etq: string, id: string, valor: string | number, onChange: (v: string) => void, opts: OpcionesCampo = {}) {
  const lab = h('label', { for: id }, etq);
  if (opts.globo) lab.setAttribute('data-globo', opts.globo);
  let inp: HTMLInputElement | HTMLSelectElement;
  const numero = opts.tipo === 'number' && !opts.lista;
  const puesto = typeof valor === 'number' ? String(valor).replace('.', ',') : valor;
  if (opts.lista) {
    inp = h('select', { id });
    opts.lista.forEach(o => inp.append(h('option', { value: o }, o)));
    inp.value = String(valor);
  } else {
    inp = h('input', { id, type: 'text', value: puesto, inputmode: numero ? 'decimal' : 'text' });
    if (numero) inp.className = 'n';
  }
  const nota = h('span', { class: 'campo-nota', role: 'status', id: `${id}-nota` });
  const avisar = (texto: string, mal: boolean) => {
    nota.textContent = texto; nota.classList.toggle('mal', mal && !!texto); nota.hidden = !texto;
    if (mal && texto) inp.setAttribute('aria-invalid', 'true'); else inp.removeAttribute('aria-invalid');
    if (texto) inp.setAttribute('aria-describedby', nota.id); else inp.removeAttribute('aria-describedby');
  };
  inp.addEventListener('change', () => {
    if (!numero) { onChange(inp.value); return; }
    const o = { ...opts, vacio: opts.vacio || valor === '' }, mal = motivoNumero(inp.value, o);
    if (mal) { inp.value = puesto; avisar(`${etq}: ${mal}. ${puesto ? `Quedó en ${puesto}.` : 'Quedó vacío.'}`, true); return; }
    avisar('', false);
    const x = aNumero(opts.unidad ? sinUnidad(inp.value)[0] : inp.value);
    onChange(x === null ? '' : String(x));
  });
  cont.append(lab, inp, h('span', { class: 'unidad' }, opts.unidad ?? ''));
  if (numero) {
    const x = typeof valor === 'number' ? valor : aNumero(valor);
    const raro = opts.habitual && x !== null && !Number.isNaN(x) && (x < opts.habitual[0] || x > opts.habitual[1]);
    avisar(raro ? `Fuera de lo habitual (${nro(opts.habitual![0])} a ${nro(opts.habitual![1])}${opts.unidad ? ` ${opts.unidad}` : ''}): revisá el dato.` : '', false);
    cont.append(nota);
  }
  if (opts.ayuda) cont.append(h('span', { class: 'ayuda' }, opts.ayuda));
}

// ------------------------------------------------------------------ Proyecto, viento, materiales
export const EXPO: Record<string, [number, number]> = { A: [457, 5], B: [366, 7], C: [274, 9.5], D: [213, 11.5] };
const set = (f: () => void) => estado.cambiar(f);

export function seccionProyecto(): H {
  const p = estado.proyecto;
  const fo = h('div', { class: 'formulario' });
  campo(fo, 'Nombre', 's-nombre', p.nombre, v => set(() => (p.nombre = v)));
  campo(fo, 'Alumno', 's-alumno', p.alumno, v => set(() => (p.alumno = v)));
  return seccion('Proyecto', fo).el;
}

export function seccionViento(): H {
  const s = estado.proyecto.sitio;
  const expo = Object.entries(EXPO).find(([, v]) => v[0] === s.zg && v[1] === s.alfa)?.[0] ?? '';
  const fo = h('div', { class: 'formulario' });
  const nu = (k: Exclude<keyof typeof s, 'parapeto'>) => (v: string) => set(() => { s[k] = num(v) ?? s[k]; });
  campo(fo, 'V', 's-V', s.V, nu('V'), { tipo: 'number', min: 1, max: 150, habitual: [30, 80], unidad: 'm/s', ayuda: 'velocidad básica · CIRSOC 102, Fig. 1A o 1B · viento!C4', globo: 'Velocidad básica|Ráfaga de 3 s a 10 m de altura en terreno abierto, con 50 años de recurrencia. Sale del mapa de la Fig. 1 del CIRSOC 102.' });
  campo(fo, 'Kd', 's-Kd', s.Kd, nu('Kd'), { tipo: 'number', positivo: true, max: 1, habitual: [0.8, 1], ayuda: 'factor de direccionalidad · Tabla 6 · viento!D4' });
  campo(fo, 'I', 's-I', s.I, nu('I'), { tipo: 'number', positivo: true, max: 2, habitual: [0.7, 1.4], ayuda: 'factor de importancia · Tabla 1 · viento!E4' });
  campo(fo, 'Exposición', 's-expo', expo, v => set(() => { if (EXPO[v]) [s.zg, s.alfa] = EXPO[v]; }), { lista: ['', 'A', 'B', 'C', 'D'], ayuda: 'art. 5.6: completa zg y α (Tabla 4)' });
  campo(fo, 'zg', 's-zg', s.zg, nu('zg'), { tipo: 'number', positivo: true, max: 2000, habitual: [150, 1000], unidad: 'm', ayuda: 'viento!F4' });
  campo(fo, 'α', 's-alfa', s.alfa, nu('alfa'), { tipo: 'number', positivo: true, max: 30, habitual: [4, 14], ayuda: 'viento!G4' });
  campo(fo, 'Kzt', 's-Kzt', s.Kzt, nu('Kzt'), { tipo: 'number', positivo: true, max: 5, habitual: [1, 3], ayuda: 'factor topográfico · Fig. 2; 1 en llano · viento!I4' });
  campo(fo, 'G', 's-G', s.G, nu('G'), { tipo: 'number', positivo: true, max: 4, habitual: [0.8, 2], ayuda: 'factor de ráfaga · 0,85 si F ≥ 1 Hz · viento!J4' });
  campo(fo, 'Cp barlovento', 's-Cpb', s.Cpb, nu('Cpb'), { tipo: 'number', min: 0, max: 2, habitual: [0.7, 1], ayuda: 'Fig. 3 · viento!K4' });
  campo(fo, 'Cp sotavento', 's-Cps', s.Cps, nu('Cps'), { tipo: 'number', min: -2, max: 0, habitual: [-0.7, -0.2], ayuda: 'Fig. 3, según L/B · viento!L4' });
  campo(fo, 'GCpi', 's-GCpi', s.GCpi, nu('GCpi'), { tipo: 'number', min: -1, max: 1, ayuda: 'Tabla 7 · viento!O4 · no entra en el cálculo (se anula en el edificio)' });
  campo(fo, 'Parapeto', 's-parapeto', s.parapeto ?? '', v => set(() => { const x = num(v); if (x && x > 0) s.parapeto = x; else delete s.parapeto; }), { tipo: 'number', vacio: true, min: 0, max: 20, habitual: [0, 5], unidad: 'm', ayuda: 'sobre la última losa · se suma al medio entrepiso de la azotea (M,NyQ, columna D)', globo: 'Parapeto|Altura del parapeto o la baranda por encima de la última losa. El viento de la azotea se toma sobre medio entrepiso más el parapeto: es la corrección que pide la planilla en la primera fila («corregir primer valor según corresponda»). Vacío = sin parapeto.' });
  return seccion('Datos del viento · CIRSOC 102', fo).el;
}

export function seccionMateriales(): H {
  const p = estado.proyecto;
  const fo = h('div', { class: 'formulario' });
  // la lista lleva también el hormigón del proyecto si no es uno de los comunes (la Shanghai usa H70)
  const hormigones = ['H20', 'H25', 'H30', 'H35', 'H40', 'H45', 'H50', 'H60', 'H70', 'H80'];
  if (p.hormigon && !hormigones.includes(p.hormigon)) hormigones.push(p.hormigon);
  campo(fo, 'Hormigón', 's-horm', p.hormigon || 'H30', v => set(() => (p.hormigon = v)), { lista: hormigones, ayuda: `resistencia característica σbk = ${TENSION_ADM(p.hormigon || 'H30')} kg/cm² (${p.hormigon || 'H30'} → ${(p.hormigon || 'H30').replace(/\D/g, '')} MPa); es el límite de compresión que usa la guía` });
  campo(fo, 'b1', 's-b1', p.fundacion.b1, v => set(() => (p.fundacion.b1 = num(v) ?? p.fundacion.b1)), { tipo: 'number', positivo: true, max: 500, unidad: 'm', ayuda: 'lado de la fundación paralelo al viento A · M,NyQ!N80' });
  campo(fo, 'a1', 's-a1', p.fundacion.a1, v => set(() => (p.fundacion.a1 = num(v) ?? p.fundacion.a1)), { tipo: 'number', positivo: true, max: 500, unidad: 'm', ayuda: 'lado perpendicular al viento A · M,NyQ!N81' });
  campo(fo, 'σt adm', 's-sadm', p.fundacion.sigmaAdm ?? '', v => set(() => { const x = num(v); p.fundacion.sigmaAdm = x && x > 0 ? x : null; }), { tipo: 'number', vacio: true, positivo: true, max: 1000, habitual: [0.3, 50], unidad: 'kg/cm²', ayuda: 'tensión admisible del suelo, del estudio geotécnico (CIRSOC 401); vacío = 2,5 como la guía' });
  {
    // platea por defecto: la planta del último subsuelo (sección D del plan)
    let B = 0, L = 0; p.niveles.forEach(n => { B = n.B ?? B; L = n.L ?? L; });
    if (B > 0 && L > 0 && (Math.abs(p.fundacion.b1 - L) > 1e-6 || Math.abs(p.fundacion.a1 - B) > 1e-6)) {
      const bt = h('button', { type: 'button', class: 'mini a-lo-ancho' }, `Platea = planta del último subsuelo (${fmt(L, 2)} × ${fmt(B, 2)} m)`) as HTMLButtonElement;
      bt.addEventListener('click', () => set(() => { p.fundacion.b1 = L; p.fundacion.a1 = B; }));
      fo.append(bt);
    }
  }
  return seccion('Materiales y fundación', fo).el;
}

export function panelProyecto(c: H) { c.append(seccionProyecto(), seccionMateriales()); }

// ------------------------------------------------------------------ Losas por tramos (estructura secundaria, etapa 1)
/** la variante de losa que se elige en la lista (el motor guarda tipo + nervios) */
type VarianteLosa = 'maciza' | 'sinVigas' | 'nerv1' | 'casetonada' | 'viguetas' | 'colaborante';
const VARIANTES_LOSA: [VarianteLosa, string][] = [['maciza', 'Maciza (continua)'], ['sinVigas', 'Sin vigas (sobre columnas)'], ['nerv1', 'Nervurada en una dirección'], ['casetonada', 'Casetonada (en dos direcciones)'], ['viguetas', 'Viguetas pretensadas'], ['colaborante', 'Colaborante (sobre chapa)']];
const varianteDe = (t: TramoLosa): VarianteLosa => (t.tipo !== 'nervurada' ? t.tipo : t.nervurada?.sistema === 'viguetas' ? 'viguetas' : t.nervurada?.direccion === 'dos' || !t.nervurada ? 'casetonada' : 'nerv1');
/** pone la variante en un tramo, con valores de partida razonables */
function ponerVariante(t: TramoLosa, v: VarianteLosa) {
  const antes = t.nervurada ? { ...NERVURADA_POR_DEFECTO, ...t.nervurada } : null;
  if (v === 'maciza' || v === 'sinVigas' || v === 'colaborante') { t.tipo = v; if (v === 'sinVigas' && t.espesor < 0.2) t.espesor = 0.22; return; }
  t.tipo = 'nervurada';
  if (v === 'viguetas') { t.nervurada = { ...VIGUETAS_POR_DEFECTO, direccion: antes && antes.direccion !== 'dos' ? antes.direccion : 'A' }; if (t.espesor < 0.15 || t.espesor > 0.3) t.espesor = 0.17; return; }
  const base = antes && antes.sistema !== 'viguetas' ? antes : { ...NERVURADA_POR_DEFECTO };
  t.nervurada = { ...base, sistema: null, direccion: v === 'casetonada' ? 'dos' : base.direccion === 'dos' ? 'A' : base.direccion };
  if (t.espesor < 0.2) t.espesor = 0.3;
}

/**
 * tipo y espesor de las losas por tramos de altura; con tramos, el peso propio sale del espesor (losasTipo.ts).
 * Lo usan el panel de Niveles y la herramienta «Losa» del entrepiso (alCambiar rehace su carta).
 */
export function cuerpoLosas(alCambiar?: () => void): H {
  const p = estado.proyecto, ts = tramosLosa(p);
  const cuerpo = h('div', { class: 'losas-tramos' });
  const cambiar = (f: (t: TramoLosa[]) => void) => { estado.cambiar(pp => { const xs = tramosLosa(pp).map(t => ({ ...t, ...(t.nervurada ? { nervurada: { ...t.nervurada } } : {}) })); f(xs); if (xs.length) pp.losaTramos = xs.sort((a, b) => a.desde - b.desde); else delete pp.losaTramos; }); alCambiar?.(); };
  const niveles = [...p.niveles].sort((a, b) => a.cota - b.cota);
  const f3 = (x: number) => x.toFixed(3).replace('.', ',');
  const numero = (etq: string, val: number, ayuda: string, al: (x: number) => void, min = 0.01) => {
    const l = h('label', { title: ayuda }, `${etq} `);
    const i = h('input', { type: 'text', inputmode: 'decimal', class: 'n', value: String(val).replace('.', ',') }) as HTMLInputElement;
    i.addEventListener('change', () => { const x = num(i.value); if (x !== null && x >= min && x <= 2.9) al(x); else i.value = String(val).replace('.', ','); });
    l.append(i); return l;
  };
  const lista = <T extends string>(val: T, ops: [T, string][], ayuda: string, al: (x: T) => void) => {
    const sl = h('select', { title: ayuda }) as HTMLSelectElement;
    ops.forEach(([v, t]) => sl.append(new Option(t, v)));
    sl.value = val; sl.addEventListener('change', () => al(sl.value as T)); return sl;
  };
  if (!ts.length) cuerpo.append(h('p', { class: 'nota' }, `Sin tramos: las losas se dibujan de ${f3(ESPESOR_POR_DEFECTO).replace(/0$/, '')} m y pesan la carga permanente D del CIRSOC 101-25 (Viento → CIRSOC 102-25: ${fmt(datos101De(p).D, 2)} t/m²).`));
  ts.forEach((t, k) => {
    const pp = pesoPropioLosa(t), D = pp.peso + dAdicional(p);
    const fila = h('div', { class: 'tramo-losa' });
    const desde = lista(String(t.desde), niveles.map(n => [String(n.cota), `desde ${n.nombre} (${fmt(n.cota, 2)} m)`] as [string, string]), 'el nivel desde el que rige este tramo (hacia arriba)', v => cambiar(xs => { xs[k].desde = Number(v); }));
    const variante = varianteDe(t);
    const tipo = lista(variante, VARIANTES_LOSA, 'maciza continua; sin vigas (losa plana sobre columnas, con ábacos o capiteles); nervurada en una dirección; casetonada (nervios en las dos direcciones); viguetas pretensadas con bloques; colaborante (sobre chapa)', v => cambiar(xs => ponerVariante(xs[k], v)));
    const borrar = h('button', { type: 'button', class: 'quitar', title: 'Quitar este tramo', 'aria-label': 'Quitar este tramo' }, '✕');
    borrar.addEventListener('click', () => cambiar(xs => { xs.splice(k, 1); }));
    fila.append(h('div', { class: 'fila-acciones' }, desde, tipo, borrar),
      h('div', { class: 'fila-acciones' }, numero(t.tipo === 'nervurada' ? 'altura total' : t.tipo === 'colaborante' ? 'espesor sobre la chapa' : 'espesor', t.espesor, 'espesor total de la losa (m)', x => cambiar(xs => { xs[k].espesor = x; }), 0.05), h('span', { class: 'nota' }, 'm')));
    if (t.tipo === 'nervurada') {
      const n = { ...NERVURADA_POR_DEFECTO, ...(t.nervurada ?? {}) }, vig = variante === 'viguetas';
      const setN = (f: (x: Nervurada) => void) => cambiar(xs => { const x = { ...NERVURADA_POR_DEFECTO, ...(xs[k].nervurada ?? {}) }; f(x); xs[k].nervurada = x; });
      const dirs: [Nervurada['direccion'], string][] = [['A', `${vig ? 'viguetas' : 'nervios'} paralelos al viento A`], ['B', `${vig ? 'viguetas' : 'nervios'} paralelos al viento B`]];
      fila.append(h('div', { class: 'fila-acciones' },
        ...(variante === 'casetonada' ? [] : [lista(n.direccion === 'dos' ? 'A' : n.direccion, dirs, 'la dirección en que corren', v => setN(x => { x.direccion = v; }))]),
        lista(n.relleno, (Object.keys(NOMBRE_RELLENO) as RellenoNervurada[]).map(x => [x, NOMBRE_RELLENO[x]] as [RellenoNervurada, string]), vig ? 'el bloque entre viguetas (su peso suma a la losa)' : 'qué llena los huecos entre nervios (su peso suma a la losa)', v => setN(x => { x.relleno = v; }))),
        h('div', { class: 'fila-acciones' },
          numero('capa', n.capa, 'capa de compresión (m)', x => setN(y => { y.capa = x; })), numero(vig ? 'vigueta' : 'nervio', n.b, vig ? 'ancho de hormigón de cada vigueta con su llenado (m)' : 'ancho de los nervios (m)', x => setN(y => { y.b = x; })), numero('separación', n.s, 'separación entre ejes (m)', x => setN(y => { y.s = x; }), 0.1)));
    }
    fila.append(h('p', { class: 'nota chica' }, `hormigón ${f3(pp.equivalente)} m³/m² → peso propio ${fmt(pp.peso, 3)} t/m²${pp.relleno > 0 ? ` (relleno ${fmt(pp.relleno, 3)})` : ''} + adicionales ${fmt(dAdicional(p), 2)} = D ${fmt(D, 3)} t/m²`));
    cuerpo.append(fila);
  });
  const agregar = h('button', { type: 'button' }, ts.length ? 'Agregar tramo' : 'Usar losas por tramos');
  agregar.addEventListener('click', () => cambiar(xs => {
    const pb = niveles.find(n => n.cota >= -1e-6)?.cota ?? 0;
    const ult = xs[xs.length - 1], arriba = ult ? niveles.find(n => n.cota > ult.desde + 1e-6) : null;
    xs.push(ult ? { ...ult, desde: arriba?.cota ?? ult.desde } : { desde: niveles[0]?.cota ?? pb, tipo: 'maciza', espesor: 0.2 });
  }));
  cuerpo.append(h('div', { class: 'fila-acciones' }, agregar));
  if (ts.length) {
    const ad = numero('cargas permanentes adicionales', dAdicional(p), 'contrapiso, solado, cielorraso y tabiquería, además del peso propio de la losa (t/m²)', x => estado.cambiar(pp => { pp.cirsoc101 = { ...(pp.cirsoc101 ?? {}), Dadicional: x }; }), 0);
    cuerpo.append(h('div', { class: 'fila-acciones' }, ad, h('span', { class: 'nota' }, 't/m²')),
      h('p', { class: 'nota' }, `Con tramos, el peso propio de cada losa sale de su espesor (2,4 t/m³ por el hormigón por m², más el relleno) y se suman las adicionales: entra así en los métodos CIRSOC y FEM (cargas de los muros, masas y modos, vuelco, suelo, frecuencia del 102-25). D media de la torre: ${fmt(cargaPermanenteMedia(p), 3)} t/m². La planilla de la cátedra y la Guía siguen con su 0,7 / 0,9 t/m². El espesor se ve en el 3D y en los cortes.`));
  }
  return cuerpo;
}
function seccionLosas(): H { return seccion('Losas: tipo y espesor', cuerpoLosas()).el; }

// ------------------------------------------------------------------ Niveles
export function panelNiveles(c: H) {
  const p = estado.proyecto;
  c.append(h('p', { class: 'nota' }, 'De la azotea al último subsuelo. B y L van en la primera fila y donde la planta cambia; vacío = igual al de arriba. Hasta 50 pisos sobre PB y 3 subsuelos.'));
  const gen = h('div', { class: 'fila-acciones' });
  const nP = h('input', { type: 'number', value: '20', min: '1', max: '50', 'aria-label': 'Pisos sobre PB', id: 'gen-n' });
  const hT = h('input', { type: 'number', value: '3', step: 'any', 'aria-label': 'Altura del piso tipo', id: 'gen-h' });
  const hPB = h('input', { type: 'number', value: '4', step: 'any', 'aria-label': 'Altura de PB', id: 'gen-pb' });
  const nS = h('input', { type: 'number', value: '2', min: '0', max: '3', 'aria-label': 'Subsuelos', id: 'gen-s' });
  const bGen = h('button', { type: 'button' }, 'Generar');
  bGen.addEventListener('click', () => estado.cambiar(() => {
    const n = Math.min(50, Math.max(1, num(nP.value) ?? 20)), ht = num(hT.value) ?? 3, hp = num(hPB.value) ?? 4, ns = Math.min(3, Math.max(0, num(nS.value) ?? 0));
    const B0 = p.niveles[0]?.B ?? 20, L0 = p.niveles[0]?.L ?? 16;
    const nv: Nivel[] = [{ nombre: 'Azotea', cota: +(hp + ht * (n - 1)).toFixed(2), B: B0, L: L0 }];
    for (let k = n - 1; k >= 1; k--) nv.push({ nombre: `${k}º`, cota: +(hp + ht * (k - 1)).toFixed(2) });
    nv.push({ nombre: 'PB', cota: 0 });
    for (let k = 1; k <= ns; k++) nv.push({ nombre: `${k}º SS`, cota: -3 * k });
    p.niveles = nv;
  }));
  gen.append(h('span', {}, 'Generar:'), nP, h('span', {}, 'pisos de'), hT, h('span', {}, 'm, PB de'), hPB, h('span', {}, 'm y'), nS, h('span', {}, 'subsuelos'), bGen);
  c.append(gen);
  c.append(h('p', { class: 'nota' }, 'Como en Excel: elegí celdas con el mouse o Mayús + flechas, escribí encima, arrastrá el cuadradito de la esquina para copiar o seguir la serie (cotas: elegí dos y arrastrá), Ctrl+C / Ctrl+V para copiar y pegar desde Excel, Supr para borrar. «Pisos»: en torres de más de 49 pisos, cuántos pisos reales junta el nivel (cada uno suma su losa al peso).'));
  const numCol = (titulo: string, clave: 'cota' | 'B' | 'L', opcional: boolean): Columna<Nivel> => ({
    titulo, clave, tipo: 'numero',
    leer: n => n[clave] ?? null,
    escribir: (n, v) => { const x = aNumero(v); if (x === null) { if (!opcional) return false; delete n[clave]; return; } if (Number.isNaN(x)) return false; n[clave] = x; },
  });
  c.append(grilla<Nivel>([
    { titulo: 'Nivel', clave: 'nombre', leer: n => n.nombre, escribir: (n, v) => { n.nombre = v.trim(); } },
    numCol('Cota (m)', 'cota', false), numCol('B (m)', 'B', true), numCol('L (m)', 'L', true),
    { titulo: 'Pisos', clave: 'pisos', tipo: 'numero', leer: n => (n.pisos && n.pisos > 1 ? n.pisos : null),
      escribir: (n, v) => { const x = aNumero(v); if (x === null || x <= 1) { delete n.pisos; return; } if (Number.isNaN(x)) return false; n.pisos = Math.round(x); } },
  ], { id: 'niveles', filas: () => estado.proyecto.niveles, nueva: () => { const u = estado.proyecto.niveles.at(-1); return { nombre: '', cota: +((u?.cota ?? 0) - 3).toFixed(2) }; } }));
  const acc = h('div', { class: 'fila-acciones' });
  const ins = h('button', { type: 'button' }, 'Insertar fila');
  ins.addEventListener('click', () => estado.cambiar(() => { const r = filasElegidas('niveles')?.[0] ?? p.niveles.length; p.niveles.splice(r, 0, { nombre: '', cota: p.niveles[r]?.cota ?? 0 }); }));
  const borr = h('button', { type: 'button' }, 'Borrar filas elegidas');
  borr.addEventListener('click', () => estado.cambiar(() => { const s = filasElegidas('niveles'); if (s) p.niveles.splice(s[0], s[1] - s[0] + 1); }));
  const add = h('button', { type: 'button' }, 'Agregar nivel abajo');
  add.addEventListener('click', () => estado.cambiar(() => { const u = p.niveles[p.niveles.length - 1]; p.niveles.push({ nombre: 'nuevo', cota: (u?.cota ?? 0) - 3 }); }));
  acc.append(ins, borr, add);
  c.append(acc);
  const imp = h('button', { type: 'button' }, 'Importar desde Excel…');
  imp.addEventListener('click', () => document.dispatchEvent(new CustomEvent('torre:importar')));
  const tab = h('button', { type: 'button' }, 'Descargar tabla (.xlsx)');
  tab.title = 'Niveles y muros del proyecto en un Excel: sirve de plantilla para llenar y volver a importar';
  tab.addEventListener('click', () => document.dispatchEvent(new CustomEvent('torre:tabla')));
  c.append(h('div', { class: 'fila-acciones' }, imp, tab));
  c.append(importarCorte());
  c.append(seccionLosas());
}

/** «Importar corte (DXF)»: las losas del corte (líneas horizontales largas) dan las cotas; el usuario elige PB y confirma. */
function importarCorte(): H {
  const caja = h('div', { class: 'corte-imp' });
  const archivo = h('input', { type: 'file', accept: '.dxf', hidden: '' }) as HTMLInputElement;
  const bot = h('button', { type: 'button' }, 'Importar corte (DXF)…');
  bot.title = 'Lee las losas de un corte dibujado en CAD y propone los niveles con sus cotas';
  bot.addEventListener('click', () => archivo.click());
  const panel = h('div', { class: 'corte-panel', hidden: '' });
  caja.append(h('div', { class: 'fila-acciones' }, bot), archivo, panel);
  archivo.addEventListener('change', async () => {
    const f = archivo.files?.[0]; archivo.value = '';
    if (!f) return;
    const d = leerDXFCompleto(await f.text());
    if (!d.entidades.length) { avisoPanel(`${f.name}: no tiene líneas ni polilíneas.`); return; }
    const { factor, unidad } = factorUnidad(d);
    let capa = '', iPB = 0, cotas: number[] = [];
    const armar = () => {
      cotas = cotasDesdeCorte(capa ? d.entidades.filter(e => e.capa === capa) : d.entidades, factor);
      // PB: la cota más cercana a 0 si el dibujo tiene el 0 en PB; si no, la más baja
      const cero = cotas.findIndex(z => Math.abs(z) < 0.05);
      iPB = cero >= 0 ? cero : Math.max(0, cotas.length - 1);
      dibujarPanel();
    };
    const dibujarPanel = () => {
      panel.replaceChildren();
      panel.hidden = false;
      const selCapa = h('select', { 'aria-label': 'Capa de las losas' }) as HTMLSelectElement;
      selCapa.append(h('option', { value: '' }, 'todas las capas'), ...d.capas.map(k => h('option', { value: k }, k)));
      selCapa.value = capa;
      selCapa.addEventListener('change', () => { capa = selCapa.value; armar(); });
      panel.append(h('p', {}, h('b', {}, f.name), ` · en ${unidad}. Capa de las losas: `), selCapa);
      if (!cotas.length) { panel.append(h('p', { class: 'nota' }, 'No encontré líneas horizontales largas (losas) en esa capa.')); return; }
      const nom = nombrarNiveles(cotas, iPB);
      const tabla = h('table', { class: 'corte-tabla' });
      tabla.append(h('tr', {}, h('th', {}, 'PB'), h('th', {}, 'Nivel'), h('th', {}, 'Cota (m)'), h('th', {}, 'Altura de piso (m)')));
      nom.forEach((n, i) => {
        const r = h('input', { type: 'radio', name: 'corte-pb', 'aria-label': `PB en ${n.cota} m` }) as HTMLInputElement;
        r.checked = i === iPB;
        r.addEventListener('change', () => { iPB = i; dibujarPanel(); });
        const hp = i < nom.length - 1 ? fmt(n.cota - nom[i + 1].cota, 2) : '—';
        tabla.append(h('tr', {}, h('td', {}, r), h('td', {}, n.nombre), h('td', {}, fmt(n.cota, 2)), h('td', {}, hp)));
      });
      panel.append(tabla);
      const usar = h('button', { type: 'button', class: 'primario' }, `Usar estos ${nom.length} niveles`);
      usar.addEventListener('click', () => estado.cambiar(() => {
        const p = estado.proyecto, viejos = p.niveles;
        p.niveles = nom.map((n, i) => {
          const igual = viejos.find(v => v.nombre === n.nombre);
          const nv: Nivel = { ...(igual ?? {}), nombre: n.nombre, cota: n.cota };
          if (i === 0) { nv.B ??= viejos[0]?.B ?? 20; nv.L ??= viejos[0]?.L ?? 16; }
          return nv;
        });
        panel.hidden = true;
        avisoPanel(`Niveles tomados del corte ${f.name}: ${nom.length} niveles, de ${fmt(nom.at(-1)!.cota, 2)} a ${fmt(nom[0].cota, 2)} m.`);
      }));
      const cancelar = h('button', { type: 'button' }, 'Cancelar');
      cancelar.addEventListener('click', () => { panel.hidden = true; });
      panel.append(h('p', { class: 'nota' }, 'Se toma la cara de arriba de cada losa (NPT aproximado). Revisá los nombres y las cotas en la tabla de niveles después; B, L, siluetas y carpinterías de los niveles con el mismo nombre se conservan.'), h('div', { class: 'fila-acciones' }, usar, cancelar));
    };
    armar();
  });
  return caja;
}

// ------------------------------------------------------------------ Muros
let contador = 1;
const avisoPanel = (t: string) => { const e = document.getElementById('mensaje'); if (e) e.textContent = t; };
const ROLES_ALMA: RolMolde[] = ['alma', 'alma der.', 'fuera'], ROLES_ALA: RolMolde[] = ['ala sup.', 'ala inf.', 'fuera'];

/**
 * Grupos: cada pieza armada como un elemento, con sus muros. Cada muro muestra el color de su columna en la hoja J
 * (como los dibujos debajo de las tablas de tabiques) y un selector de papel por viento: «auto» deja el que propone
 * la app. Abajo, el J del molde contra el J de la sección real.
 */
function seccionGrupos(c: H) {
  const p = estado.proyecto, asig = estado.calculo.asig;
  const nombres = [...new Set(p.muros.map(m => m.grupo).filter(Boolean) as string[])];
  if (!nombres.length) {
    c.append(h('p', { class: 'nota chica' }, 'Piezas de varios muros: ninguna todavía (cada muro es una pieza propia). Elegí los que trabajan juntos y tocá «Unir en una pieza»: acá vas a poder girarla, espejarla, elegir el papel de cada muro en la hoja J o separarla.'));
    return;
  }
  const selGrupo = p.muros.find(m => m.id === estado.seleccion)?.grupo;
  const sec = seccion('Piezas agrupadas (papel de cada muro en la hoja J)');
  nombres.forEach(g => {
    const ms = p.muros.filter(m => m.grupo === g);
    const pz = (d: 'A' | 'B') => asig?.piezas.find(x => x.dir === d && x.muros.includes(ms[0].id));
    const resumen = (d: 'A' | 'B') => { const x = pz(d); if (!x) return `${d}: —`; const dif = x.Jreal ? (100 * ((x.Jhoja ?? 0) - x.Jreal)) / x.Jreal : 0; return `${d}: ${x.molde} · J ${fmt(x.Jhoja ?? NaN, 3)} (real ${fmt(x.Jreal ?? NaN, 3)}${Math.abs(dif) > 0.5 ? `, ${dif > 0 ? '+' : '−'}${fmt(Math.abs(dif), 0)} %` : ''})`; };
    const det = h('details', { class: 'grupo-muros' + (selGrupo === g ? ' sel' : '') });
    if (selGrupo === g) det.setAttribute('open', '');
    det.append(h('summary', {}, h('b', {}, g), ` · ${ms.length} muros · ${resumen('A')} · ${resumen('B')}`));
    const t = h('table', { class: 'tabla compacta' });
    t.append(h('thead', {}, h('tr', {}, ...['Muro', 'largo × esp.', 'papel en la hoja J'].map(x => h('th', {}, x)))));
    const tb = h('tbody');
    ms.forEach(m => {
      const selector = (d: 'A' | 'B') => {
        const paralelo = (d === 'A') === (m.dir === 'Y');
        const actual = (d === 'A' ? m.rolA : m.rolB) || '';
        const auto = asig?.papeles[m.id]?.[d] ?? '';
        const sel = h('select', { 'aria-label': `Papel de ${m.id} en el viento ${d}` }) as HTMLSelectElement;
        sel.append(h('option', { value: '' }, `auto (${auto})`), ...(paralelo ? ROLES_ALMA : ROLES_ALA).map(r => h('option', { value: r }, r)));
        sel.value = actual;
        sel.style.setProperty('--c', COLORES[auto] ?? 'transparent');
        sel.addEventListener('change', () => estado.cambiar(() => { const v = sel.value as RolMolde | ''; if (d === 'A') m.rolA = v; else m.rolB = v; }));
        return h('div', { class: 'papel-dir' }, h('span', { class: 'dir' }, d), h('span', { class: 'caja-papel', style: `background:${COLORES[auto] ?? '#fff'}` }), sel);
      };
      const tr = h('tr', { class: estado.seleccion === m.id ? 'sel' : '' }, h('td', {}, m.id), h('td', { class: 'n' }, `${fmt(m.largo)} × ${fmt(m.espesor)}`), h('td', {}, selector('A'), selector('B')));
      tr.addEventListener('click', ev => { if ((ev.target as HTMLElement).tagName !== 'SELECT') estado.elegir(m.id); });
      tb.append(tr);
    });
    t.append(tb);
    const acc = h('div', { class: 'fila-acciones' });
    // girar o espejar la pieza entera se puede desde afuera de su grupo; solo frenan el bloqueo o estar fuera del grupo que se edita
    const cerrado = ms.map(m => motivoNoTransformable(p, m, estado.contexto)).find(Boolean);
    const b = (txt: string, titulo: string, f: () => void) => { const x = h('button', { type: 'button', class: 'mini', title: titulo }, txt); x.addEventListener('click', () => { if (cerrado) { avisoPanel(cerrado); return; } estado.cambiar(f); }); return x; };
    acc.append(
      b('Girar 90°', 'Gira el grupo alrededor de su baricentro (los papeles elegidos a mano se borran: un alma pasa a ser ala)', () => { p.muros = girarGrupo(p.muros, g); }),
      b('Espejar ↔', 'Espeja el grupo respecto de un eje vertical por su baricentro', () => { p.muros = espejarGrupo(p.muros, g, 'x'); }),
      b('Espejar ↕', 'Espeja el grupo respecto de un eje horizontal por su baricentro', () => { p.muros = espejarGrupo(p.muros, g, 'y'); }),
      b('Papeles automáticos', 'Vuelve a los papeles que propone la app en los dos vientos', () => { p.muros.forEach(m => { if (m.grupo === g) { m.rolA = ''; m.rolB = ''; } }); }),
      // lo contrario de «Unir en una pieza»: cada muro vuelve a ser una pieza propia (antes, «Desagrupar» dejaba la pieza
      // unida en el cálculo y la sacaba de esta lista: no había cómo deshacerla desde acá)
      b('Separar la pieza', 'Cada muro pasa a ser una pieza propia en el cálculo (ya no trabajan juntos). Ctrl+Z deshace.', () => { const n = ms[0].piezaA; const r = n ? separarPieza(p, n) : { error: 'Sin pieza.' }; if ('error' in r) { p.muros = desagrupar(p.muros, g); } avisoPanel('texto' in r ? r.texto : `Grupo ${g} deshecho.`); }),
    );
    const avisosG = [...(pz('A')?.avisos ?? []).map(a => `A: ${a}`), ...(pz('B')?.avisos ?? []).map(a => `B: ${a}`)].filter(a => !a.includes('Nota: el alma'));
    det.append(h('div', { class: 'scroll' }, t), acc, ...avisosG.map(a => h('p', { class: a.includes('Nota:') ? 'nota chica' : 'aviso-linea' }, a)));
    sec.cuerpo.append(det);
  });
  c.append(sec.el);
}
function nuevoMuro(): Muro {
  const p = estado.proyecto;
  while (p.muros.some(m => m.id === `M${contador}`)) contador++;
  return { id: `M${contador}`, dir: 'Y', x: 0, y: 0, largo: 3, espesor: 0.2, llega: true, areaInf: 10, piezaA: '', pegadoA: '', piezaB: '', pegadoB: '' };
}
export function panelMuros(c: H) {
  const p = estado.proyecto;
  // la altura de cada muro también se edita en el corte (Diseño → Niveles), arrastrando sus puntas
  const irCorte = h('button', { type: 'button', class: 'mini enlace-corte' }, 'Ver el corte');
  irCorte.title = 'Diseño → Pisos: cada muro como una barra entre los niveles; se arrastran sus puntas';
  irCorte.addEventListener('click', () => { irPaso('pisos'); ponerVistaPaso('corte'); });
  c.append(h('p', { class: 'nota chica' }, '«Desde» y «Hasta» de cada muro también se ven y se cambian en el corte. ', irCorte));
  const acc = h('div', { class: 'fila-acciones' });
  const nuevo = h('button', { type: 'button' }, 'Nuevo muro');
  nuevo.addEventListener('click', () => estado.cambiar(() => { const m = piezaPropia(p, nuevoMuro()); p.muros.push(m); estado.seleccion = m.id; }));
  const dup = h('button', { type: 'button' }, 'Duplicar');
  dup.title = 'Duplica el elemento elegido (si está en un grupo cerrado, duplica el grupo entero)';
  dup.addEventListener('click', () => {
    const s = p.muros.find(m => m.id === estado.seleccion);
    const gsel = estado.grupoSel && estado.grupoSel !== estado.contexto ? estado.grupoSel : s ? grupoCerrado(p, s, estado.contexto)?.id : undefined;
    if (gsel) {
      // grupo cerrado: se duplica entero, corrido a la derecha de su caja
      const ms = murosDe(p, gsel), x1 = Math.max(...ms.map(m => cajaMuro(m).x1)), x0 = Math.min(...ms.map(m => cajaMuro(m).x0));
      const r: { v: { id: string } | { error: string } | null } = { v: null };
      estado.cambiar(() => { r.v = copiarNodo(estado.proyecto, gsel, +(x1 - x0 + 1).toFixed(2), 0, false); });
      if (r.v && 'id' in r.v) { estado.grupoSel = r.v.id; avisoPanel(`Grupo duplicado: «${grupoPorId(estado.proyecto, r.v.id)?.nombre}». Arrastralo a su lugar.`); estado.avisarPanel(); }
      else if (r.v) avisoPanel(r.v.error);
      return;
    }
    if (!s) { avisoPanel('Elegí un muro o un grupo para duplicar.'); return; }
    if (muroBloqueado(p, s)) { avisoPanel(`${s.id} está bloqueado 🔒.`); return; }
    estado.cambiar(() => {
      // copia suelta: su propia pieza, sin «pegado a», sin vano y sin la referencia del componente
      const id = nuevoMuro().id;
      const { cref: _c, vano: _v, grupo: _g, pieza: _pz, ...resto } = s; void _c; void _v; void _g; void _pz;
      const m: Muro = piezaPropia(p, { ...resto, id, x: +(s.x + 1).toFixed(2) } as Muro);
      p.muros.push(m); estado.seleccion = id;
    });
  });
  const borrar = h('button', { type: 'button' }, 'Borrar filas elegidas');
  borrar.addEventListener('click', () => {
    const s = filasElegidas('muros');
    const ids = s ? p.muros.slice(s[0], s[1] + 1).map(m => m.id) : estado.seleccion ? [estado.seleccion] : [];
    // los muros de grupos cerrados (o bloqueados) no se borran sueltos
    const no = ids.map(id => p.muros.find(m => m.id === id)).filter(m => m && motivoNoEditable(p, m, estado.contexto)) as Muro[];
    const si = ids.filter(id => !no.some(m => m.id === id));
    if (si.length) estado.cambiar(() => { borrarMuros(estado.proyecto, si); estado.seleccion = null; });
    if (no.length) avisoPanel(`${no.length === 1 ? motivoNoEditable(p, no[0], estado.contexto) : `${no.length} muros están en grupos cerrados o bloqueados y no se borraron: entrá al grupo (doble clic) o borrá el grupo entero.`}`);
  });
  const imp = h('button', { type: 'button' }, 'Importar desde Excel…');
  imp.addEventListener('click', () => document.dispatchEvent(new CustomEvent('torre:importar')));
  const tab = h('button', { type: 'button' }, 'Descargar tabla (.xlsx)');
  tab.title = 'Niveles y muros del proyecto en un Excel: sirve de plantilla para llenar y volver a importar';
  tab.addEventListener('click', () => document.dispatchEvent(new CustomEvent('torre:tabla')));
  // unir en una pieza del cálculo los muros elegidos (filas o planta): solo a mano, nunca por contacto (pedido del usuario, 04/12)
  const bAgr = h('button', { type: 'button', title: 'Une en una pieza del cálculo los muros elegidos (filas de la tabla, o lazo / Mayús + clic en la planta): trabajan juntos en los dos vientos. «Separar la pieza» lo deshace.' }, 'Unir en una pieza');
  bAgr.addEventListener('click', () => {
    const f = filasElegidas('muros');
    const ids = f && f[1] > f[0] ? p.muros.slice(f[0], f[1] + 1).map(m => m.id) : [...new Set([...estado.multi.m, ...estado.multi.g.flatMap(g => murosDe(p, g).map(m => m.id))])];
    if (ids.length < 2) { avisoPanel('Elegí dos o más muros (varias filas de la tabla, o en la planta con el lazo o Mayús + clic) y tocá «Unir en una pieza».'); return; }
    const r: { v: { texto: string } | { error: string } } = { v: { error: '' } };
    estado.cambiar(pp => { r.v = unirEnPieza(pp, ids); });
    avisoPanel('texto' in r.v ? r.v.texto : r.v.error);
  });
  // todas las piezas individuales de una vez (cada muro que llega, una pieza propia): lo contrario de unir, para todo el proyecto
  const bInd = h('button', { type: 'button', title: 'Separa todas las piezas de varios muros: cada muro que llega pasa a ser una pieza propia en el cálculo. Ctrl+Z deshace.' }, 'Todas individuales');
  bInd.addEventListener('click', async () => {
    const varias = [...new Set(p.muros.map(m => m.piezaA).filter(Boolean))].filter(n => p.muros.filter(m => m.piezaA === n).length > 1);
    if (!varias.length) { avisoPanel('Todas las piezas ya son de un solo muro.'); return; }
    if (!(await confirmar('Todas las piezas individuales', `Se separan ${varias.length} piezas (${varias.slice(0, 8).join(', ')}${varias.length > 8 ? '…' : ''}): cada muro pasa a trabajar solo y el J de cada pieza baja. Ctrl+Z deshace.`, 'Separar todas'))) return;
    const r: { v: { texto: string } | { error: string } } = { v: { error: '' } };
    estado.cambiar(pp => { r.v = separarPiezasDe(pp, pp.muros.map(m => m.id)); });
    avisoPanel('texto' in r.v ? `${varias.length} piezas separadas: cada muro es una pieza propia. Ctrl+Z deshace.` : r.v.error);
  });
  acc.append(nuevo, dup, borrar, bAgr, bInd, imp, tab);
  c.append(seccionEsquema(), acc, seccionQuePasaSi());
  c.append(h('p', { class: 'nota' }, 'Una fila por elemento. Tipo: tabique (o columna rectangular), tubo rectangular (largo = lado en x, «Lado y», espesor de pared) o tubo circular (largo = diámetro, espesor de pared; macizo si el espesor es la mitad del diámetro). Dirección Y: paralelo al viento A; X: paralelo al viento B. Un ala dice en «Pegado a» el alma a la que se une. «Desde» y «Hasta»: niveles donde arranca y termina (vacío = de la fundación a la azotea); en el cálculo de PB entran los que llegan a la fundación. Se puede pegar una tabla copiada de Excel con las columnas en este orden.'));
  const numM = (titulo: string, clave: 'x' | 'y' | 'largo' | 'espesor' | 'areaInf', min = -Infinity): Columna<Muro> => ({
    titulo, clave, tipo: 'numero', leer: m => m[clave],
    escribir: (m, v) => { const x = aNumero(v); if (x === null || Number.isNaN(x) || x < min) return false; if (tipoDe(m) === 'perfil' && (clave === 'largo' || clave === 'espesor')) { avisoPanel(`${m.id} es un perfil irregular: su forma se edita con doble clic en la planta.`); return false; }
      // dibujado por una cara: al cambiar el espesor la cara de referencia queda quieta
      if (clave === 'espesor' && m.refLado) { const k = conEspesor(m, x); m.x = k.x; m.y = k.y; } m[clave] = x; },
  });
  const txt = (titulo: string, clave: 'piezaA' | 'pegadoA' | 'piezaB' | 'pegadoB'): Columna<Muro> => ({ titulo, clave, leer: m => m[clave], escribir: (m, v) => { m[clave] = v.trim(); } });
  const alt = datosAlturaDe(p);
  const iSel = p.muros.findIndex(m => m.id === estado.seleccion);
  if (iSel >= 0) elegirFila('muros', iSel);
  c.append(grilla<Muro>([
    { titulo: 'Muro', clave: 'id', leer: m => m.id, escribir: (m, v) => {
      const nuevoId = v.trim(); if (!nuevoId || (nuevoId !== m.id && p.muros.some(o => o.id === nuevoId))) return false;
      const viejo = m.id; m.id = nuevoId;
      p.muros.forEach(o => { if (o.pegadoA === viejo) o.pegadoA = nuevoId; if (o.pegadoB === viejo) o.pegadoB = nuevoId; });
      renombrarMuroTangencias(p, id => (id === viejo ? nuevoId : id));
      if (estado.seleccion === viejo) estado.seleccion = nuevoId;
    } },
    { titulo: 'Dir.', clave: 'dir', tipo: 'lista', opciones: ['Y', 'X'], leer: m => m.dir, escribir: (m, v) => { const d = v.trim().toUpperCase(); if (d !== 'X' && d !== 'Y') return false; m.dir = d; } },
    numM('x (m)', 'x'), numM('y (m)', 'y'), { ...numM('Largo', 'largo', 0.01), ayuda: 'tabique: largo · tubo rect.: lado en x · tubo circ.: diámetro exterior' },
    { ...numM('Esp.', 'espesor', 0.01), ayuda: 'tabique: espesor · tubos: espesor de pared (≥ la mitad del lado o del diámetro = macizo)' },
    ...(['A', 'B'] as const).map((d): Columna<Muro> => ({
      titulo: `J pieza ${d} (m⁴)`, clave: `J${d}`, tipo: 'numero', ayuda: `J de la pieza del muro en el viento ${d}: el del molde que va a la hoja J (se calcula, no se escribe)`,
      leer: m => { const pz = estado.calculo.asig?.piezas.find(x => x.dir === d && x.muros.includes(m.id)); return pz?.Jhoja === undefined ? null : +pz.Jhoja.toFixed(3); },
      escribir: m => { avisoPanel(`El J de la pieza de ${m.id} se calcula: cambiá las medidas de sus muros.`); return false; },
    })),
    { titulo: 'Llega', clave: 'llega', tipo: 'lista', opciones: ['sí', 'no'], ayuda: '¿Llega a la fundación?', leer: m => (m.llega ? 'sí' : 'no'),
      escribir: (m, v) => { const t = v.trim().toLowerCase(); if (['sí', 'si', 's', '1', 'true', 'x', ''].includes(t)) m.llega = true; else if (['no', 'n', '0', 'false'].includes(t)) m.llega = false; else return false; } },
    numM('Área inf. (m²)', 'areaInf', 0),
    { titulo: 'Peso (t)', clave: 'peso', tipo: 'numero', ayuda: 'Peso que baja por el muro en PB (t): peso propio de su altura (2,4 t/m³) + las losas que carga (0,9 t/m² × área inf. × losas sobre PB). Se calcula, no se escribe.',
      leer: m => { const w = pesoMuro(estado.proyecto, m, alt); return +w.N.toFixed(1); },
      escribir: m => { avisoPanel(`El peso de ${m.id} se calcula: cambiá su área de influencia o su altura.`); return false; } },
    txt('Pieza A', 'piezaA'), txt('Pegado a (A)', 'pegadoA'), txt('Pieza B', 'piezaB'), txt('Pegado a (B)', 'pegadoB'),
    { titulo: 'Tipo', clave: 'tipo', tipo: 'lista', opciones: ['tabique', 'tubo rect.', 'tubo circ.'], ayuda: 'tabique (o columna rectangular) · tubo rectangular · tubo circular · perfil (forma libre: se edita con doble clic en la planta)',
      leer: m => ({ tabique: 'tabique', 'tubo-rect': 'tubo rect.', 'tubo-circ': 'tubo circ.', perfil: 'perfil' } as Record<TipoElemento, string>)[tipoDe(m)],
      escribir: (m, v) => {
        const t = v.trim().toLowerCase();
        if (tipoDe(m) === 'perfil') { if (t.startsWith('perf')) return; avisoPanel(`${m.id} es un perfil irregular: para volverlo un tabique, editá su contorno (doble clic) hasta que sea un rectángulo.`); return false; }
        const nuevo: TipoElemento | null = !t || t.startsWith('tab') || t.startsWith('col') ? 'tabique' : t.includes('rect') ? 'tubo-rect' : t.includes('circ') ? 'tubo-circ' : null;
        if (!nuevo) return false;
        if (nuevo === 'tubo-rect' && !m.ladoY) m.ladoY = m.largo;
        m.tipo = nuevo; delete m.circular;
      } },
    { titulo: 'Lado y', clave: 'ladoY', tipo: 'numero', ayuda: 'Solo tubo rectangular: lado en y', leer: m => (tipoDe(m) === 'tubo-rect' ? m.ladoY ?? m.largo : null),
      escribir: (m, v) => { const x = aNumero(v); if (x === null) { m.ladoY = null; return; } if (Number.isNaN(x) || x <= 0) return false; m.ladoY = x; } },
    { titulo: 'Desde', clave: 'zDesde', tipo: 'lista', opciones: ['', ...p.niveles.map(n => n.nombre)], ayuda: 'Nivel donde arranca (vacío = en la fundación)',
      leer: m => (m.zDesde == null ? '' : p.niveles.find(n => Math.abs(n.cota - m.zDesde!) < 1e-6)?.nombre ?? `${m.zDesde} m`),
      escribir: (m, v) => { const t = v.trim(); if (!t) { m.zDesde = null; return; } const n = p.niveles.find(x => x.nombre === t); const z = n ? n.cota : aNumero(t); if (z === null || Number.isNaN(z)) return false; m.zDesde = z; } },
    { titulo: 'Hasta', clave: 'zHasta', tipo: 'lista', opciones: ['', ...p.niveles.map(n => n.nombre)], ayuda: 'Nivel donde termina (vacío = en la azotea)',
      leer: m => (m.zHasta == null ? '' : p.niveles.find(n => Math.abs(n.cota - m.zHasta!) < 1e-6)?.nombre ?? `${m.zHasta} m`),
      escribir: (m, v) => { const t = v.trim(); if (!t) { m.zHasta = null; return; } const n = p.niveles.find(x => x.nombre === t); const z = n ? n.cota : aNumero(t); if (z === null || Number.isNaN(z)) return false; m.zHasta = z; } },
  // la tabla edita cualquier muro, también los de una pieza agrupada (el grupo cerrado es para el mouse en la planta);
  // solo quedan fuera los bloqueados 🔒
  ], { id: 'muros', filas: () => estado.proyecto.muros, nueva: nuevoMuro, clave: m => m.id,
    // un clic en la tabla elige solo esa fila (deja de editar el conjunto elegido en la planta)
    alElegirFila: m => {
      // dentro del conjunto elegido en la planta: se sigue editando el conjunto; afuera: se elige solo esa fila
      const p2 = estado.proyecto, conj = new Set<string>([...estado.multi.m, ...(estado.grupoSel ? murosDe(p2, estado.grupoSel).map(x => x.id) : []), ...estado.multi.g.flatMap(g => murosDe(p2, g).map(x => x.id))]);
      if (m && conj.size > 1 && conj.has(m.id)) return;
      estado.grupoSel = null; estado.multi = { m: [], g: [] }; estado.seleccion = m?.id ?? null; estado.avisarSeleccion();
    },
    bloqueo: m => (muroBloqueado(estado.proyecto, m) ? `${m.id} está bloqueado 🔒: desbloquealo en el Esquema.` : null) }));
  // aviso de edición en conjunto, arriba de la tabla
  { const tabla = c.lastElementChild; const nota = h('p', { class: 'nota nota-conjunto', id: 'nota-conjunto' }); if (tabla) c.insertBefore(nota, tabla); else c.append(nota); }
  // las piezas agrupadas van debajo de la tabla (la tabla es lo principal)
  seccionGrupos(c);
  const pap = estado.calculo.asig?.papeles[estado.seleccion ?? ''];
  if (pap) c.append(h('p', { class: 'nota' }, `Muro ${estado.seleccion}: viento A «${pap.A}», viento B «${pap.B}». En la planta: arrastrar o flechas para moverlo (Mayús: de a 1 m).`));
}

// ------------------------------------------------------------------ Piezas
/** cambia el nombre de una pieza en todos sus muros (viento A: «Pieza A»; viento B: «Pieza B») */
/** «Renumerar»: muestra qué cambia y, si se acepta, aplica (un solo paso de deshacer) */
async function renumerarPiezas() {
  const plan = planRenumerar(estado.proyecto);
  const n = plan.piezasA.length + plan.piezasB.length + plan.muros.length;
  if (!n) { await tarjeta({ tipo: 'info', titulo: 'Renumerar', texto: 'Los nombres ya están en orden: las piezas por J decreciente y los muros pieza por pieza.', botones: ['Entendido'] }); return; }
  const r = await tarjeta({ tipo: 'pregunta', titulo: 'Renumerar piezas y muros',
    texto: `Cambian ${plan.piezasA.length + plan.piezasB.length} nombres de pieza y ${plan.muros.length} de muro. Las piezas quedan por J decreciente (T1 la de más J; C las columnas) y cada pieza del viento B se llama como la del A con «B». Se actualizan las alas pegadas, las cotas, las juntas, las clases de pieza y los nombres de los grupos. Un Excel exportado antes queda con los nombres viejos. Se deshace con Ctrl+Z.`,
    detalle: textoPlan(plan), botones: ['Renumerar', 'Cancelar'] });
  if (r.boton !== 0) return;
  estado.elegir(null);
  estado.cambiar(p => aplicarRenumerar(p, plan));
  avisoPanel(`Renumerado: ${plan.piezasA.length + plan.piezasB.length} piezas y ${plan.muros.length} muros con nombre nuevo.`);
}
function renombrarPieza(dir: 'A' | 'B', viejo: string, nuevo0: string) {
  const nuevo = nuevo0.trim(), clave = dir === 'A' ? 'piezaA' : 'piezaB';
  if (!nuevo || nuevo === viejo) { estado.avisarPanel(); return; }
  if (estado.proyecto.muros.some(m => m[clave] === nuevo)) { avisoPanel(`Ya hay una pieza «${nuevo}» en el viento ${dir}: elegí otro nombre (si querés unir las dos piezas, cambiá «Pieza ${dir}» de sus muros en la tabla de Muros).`); estado.avisarPanel(); return; }
  estado.cambiar(p => { p.muros.forEach(m => { if (m[clave] === viejo) m[clave] = nuevo; }); });
  if (estado.sub.perfil === `${dir}:${viejo}`) { estado.sub.perfil = `${dir}:${nuevo}`; estado.avisarPanel(); }
}
/** tabla editable con las medidas y la posición de los muros de una pieza */
function medidasPieza(nombre: string, dir: 'A' | 'B', ids: string[]): HTMLElement {
  const caja = h('div', { class: 'medidas-pieza' });
  caja.append(h('h4', {}, `Medidas de ${nombre}`), h('p', { class: 'nota' }, 'Cambiá largo, espesor o posición de cada muro de la pieza: el J y el molde se recalculan. Los muros bloqueados 🔒 no se editan.'));
  const num = (titulo: string, clave: 'x' | 'y' | 'largo' | 'espesor', min = -Infinity): Columna<Muro> => ({
    titulo, clave, tipo: 'numero', leer: m => m[clave],
    escribir: (m, v) => {
      const x = aNumero(v); if (x === null || Number.isNaN(x) || x < min) return false;
      if (tipoDe(m) === 'perfil' && (clave === 'largo' || clave === 'espesor')) { avisoPanel(`${m.id} es un perfil irregular: su forma se edita con doble clic en la planta.`); return false; }
      if (clave === 'espesor' && m.refLado) { const k = conEspesor(m, x); m.x = k.x; m.y = k.y; }
      m[clave] = x;
    },
  });
  caja.append(grilla<Muro>([
    { titulo: 'Muro', clave: 'id', leer: m => m.id, escribir: () => { avisoPanel('El nombre del muro se cambia en la tabla de Muros (Diseño → Muros).'); return false; } },
    { titulo: 'Dir.', clave: 'dir', leer: m => m.dir, escribir: () => false },
    num('Largo', 'largo', 0.01), num('Esp.', 'espesor', 0.01), num('x (m)', 'x'), num('y (m)', 'y'),
    { titulo: 'Calado (J)', clave: 'caladoJ', ayuda: 'Solo muros con puertas o ventanas: «entero» (como la cátedra, las aberturas no cambian el J) o «corte» (la sección más débil)',
      leer: m => (m.aberturas?.length ? m.caladoJ ?? 'entero' : null),
      escribir: (m, v) => { const t = String(v ?? '').trim().toLowerCase(); if (!m.aberturas?.length) return false; if (t.startsWith('c')) m.caladoJ = 'corte'; else if (t.startsWith('e') || !t) delete m.caladoJ; else return false; } },
    { titulo: 'Lado y', clave: 'ladoY', tipo: 'numero', ayuda: 'Solo tubo rectangular', leer: m => (tipoDe(m) === 'tubo-rect' ? m.ladoY ?? m.largo : null),
      escribir: (m, v) => { const x = aNumero(v); if (tipoDe(m) !== 'tubo-rect') return false; if (x === null || Number.isNaN(x) || x <= 0) return false; m.ladoY = x; } },
  ], { id: `medidas-${dir}`, filas: () => estado.proyecto.muros.filter(m => ids.includes(m.id)), clave: m => m.id, alElegirFila: m => estado.elegir(m?.id ?? null),
    bloqueo: m => (muroBloqueado(estado.proyecto, m) ? `${m.id} está bloqueado 🔒: desbloquealo en el Esquema.` : null) }));
  return caja;
}
export function panelPiezas(c: H) {
  const { asig, res } = estado.calculo;
  if (!asig) return;
  // «Renumerar»: después de agregar o borrar elementos, los nombres vuelven a ser seguidos y siguen el orden de la hoja J
  const bRen = h('button', { type: 'button', title: 'Vuelve a nombrar las piezas por J decreciente (T tabiques y núcleos, C columnas; en el viento B, la misma pieza con «B») y los muros pieza por pieza. Muestra la lista antes de aplicar; se deshace con Ctrl+Z.' }, 'Renumerar');
  bRen.addEventListener('click', () => void renumerarPiezas());
  c.append(h('div', { class: 'fila-acciones' }, bRen));
  c.append(h('p', { class: 'nota' }, 'Cada pieza se escribe en la hoja J de su dirección. «Clase» la elegís vos: automática (la app decide: simétrica si el baricentro cae sobre el eje de la pieza o dentro del material, como una doble T o un cajón; asimétrica si se corre hacia un lado, como una C, U o L), tabique singular, compuesta simétrica o asimétrica, tubo circular, pórtico o elemento especial (oblicuos, curvos, calados: rectángulo equivalente con su geometría en la hoja «Elementos especiales»). Sin tildar «J», la pieza no entra al cálculo del J en ese viento. Los muros calados van enteros (como la cátedra) salvo que en sus medidas elijas «corte». «N.º» es el número de pieza en la hoja (entre paréntesis, la fila del Excel).'));
  for (const dir of ['A', 'B'] as const) {
    c.append(h('h3', {}, dir === 'A' ? 'Viento A · J Tabiques paralelos' : 'Viento B · J Tabiques ortogonales'));
    // una tarjeta por pieza (la tabla de 8 columnas no entraba en el panel): arriba lo que se elige (nombre, clase, si
    // entra al J), abajo sus datos y los avisos completos
    const lista = h('div', { class: 'lista-piezas', role: 'list' });
    asig.piezas.filter(pz => pz.dir === dir).forEach(pz => {
      const J = pz.filaHoja === null ? NaN : (dir === 'A' ? res.jpar : res.jort).filas[pz.filaHoja].AY;
      const clave = `${dir}:${pz.nombre}`;
      // el nombre de la pieza se edita acá: cambia «Pieza A» (o «Pieza B») de todos sus muros
      const nom = h('input', { type: 'text', value: pz.nombre, class: 'nombre-pieza', 'aria-label': `Nombre de la pieza ${pz.nombre}`, size: '8', title: 'Nombre de la pieza: se cambia en todos sus muros' }) as HTMLInputElement;
      nom.addEventListener('click', ev => ev.stopPropagation());
      nom.addEventListener('keydown', ev => { ev.stopPropagation(); if (ev.key === 'Enter') nom.blur(); if (ev.key === 'Escape') { nom.value = pz.nombre; nom.blur(); } });
      nom.addEventListener('change', () => renombrarPieza(dir, pz.nombre, nom.value));
      // clasificación elegida a mano (vacía = automática) y si entra al cálculo del J
      const cfg = estado.proyecto.clasesPieza?.[pz.nombre] ?? {};
      const clase = h('select', { 'aria-label': `Clase de ${pz.nombre}`, title: 'Cómo va la pieza a la hoja J. Automática: la app decide (simétrica si el baricentro cae sobre el eje de la pieza o dentro del material). Elemento especial: oblicuos, curvos, calados o cualquier sección, con el rectángulo equivalente y su geometría en la hoja «Elementos especiales».' }) as HTMLSelectElement;
      (Object.keys(NOMBRE_CLASE) as ClasePieza[]).forEach(k => clase.append(new Option(NOMBRE_CLASE[k], k)));
      clase.value = cfg.clase ?? 'auto';
      const enJ = h('input', { type: 'checkbox', 'aria-label': `${pz.nombre} entra al cálculo del J`, title: 'Entra al cálculo del J (sin tildar: no va a la hoja J de este viento)' }) as HTMLInputElement;
      enJ.checked = cfg.enJ !== false;
      const ponerCfg = (f: (c: { clase?: ClasePieza | null; enJ?: boolean | null }) => void) => estado.cambiar(p => {
        const cs = (p.clasesPieza ??= {}); const c0 = { ...(cs[pz.nombre] ?? {}) }; f(c0);
        if ((!c0.clase || c0.clase === 'auto') && c0.enJ !== false) delete cs[pz.nombre]; else cs[pz.nombre] = c0;
        if (!Object.keys(cs).length) delete p.clasesPieza;
      });
      clase.addEventListener('change', () => ponerCfg(c0 => { c0.clase = clase.value === 'auto' ? null : clase.value as ClasePieza; }));
      enJ.addEventListener('change', () => ponerCfg(c0 => { c0.enJ = enJ.checked ? null : false; }));
      [clase, enJ].forEach(x => x.addEventListener('click', ev => ev.stopPropagation()));
      const dato = (r: string, v: string) => h('span', {}, h('b', {}, r), ` ${v}`);
      const tr = h('div', { role: 'listitem', tabindex: '0', class: `pieza-item${estado.sub.perfil === clave ? ' sel' : ''}${cfg.enJ === false ? ' fuera' : ''}`, title: 'Ver su perfil equivalente y editar sus medidas', 'data-muros-pieza': pz.muros.join(' ') },
        h('div', { class: 'pieza-cab' }, nom, clase, h('label', { class: 'pieza-enj', title: 'Entra al cálculo del J (sin tildar: no va a la hoja J de este viento)' }, enJ, ' J')),
        h('div', { class: 'pieza-datos' },
          dato('muros', pz.muros.join(' ')), dato('molde', pz.molde),
          dato('hoja', pz.filaHoja === null ? 'no va' : `n.º ${pz.filaHoja + 1} (fila ${filaExcelJ(pz.dir, pz.filaHoja)})`),
          dato('J', `${fmt(J, 3)} m⁴`), dato('posición', `${fmt(pz.posicion)} m`)),
        ...pz.avisos.map(a => h('p', { class: 'pieza-aviso' }, a)));
      const elegir = () => { estado.sub.perfil = clave; estado.avisarPanel(); };
      tr.addEventListener('click', elegir);
      tr.addEventListener('keydown', ev => { if (ev.key === 'Enter' && ev.target === tr) elegir(); });
      lista.append(tr);
    });
    c.append(lista);
    c.append(h('p', { class: 'total' }, `ΣJ = ${fmt(dir === 'A' ? res.jpar.AY24 : res.jort.AY24, 3)} m⁴`));
    // medidas de los muros de la pieza elegida, editables (también dentro de una pieza agrupada)
    const elegida = asig.piezas.find(pz => pz.dir === dir && estado.sub.perfil === `${dir}:${pz.nombre}`);
    if (elegida) c.append(medidasPieza(elegida.nombre, dir, elegida.muros));
  }
  const ley = h('div', { class: 'leyenda' });
  Object.entries(COLORES).forEach(([k, v]) => ley.append(h('span', {}, h('i', { style: `background:${v}` }), k)));
  c.append(ley);
  // perfil equivalente de la pieza elegida (o la primera)
  const elegida = asig.piezas.find(pz => `${pz.dir}:${pz.nombre}` === estado.sub.perfil) ?? asig.piezas.find(pz => pz.filaHoja !== null);
  if (elegida && elegida.filaHoja !== null) {
    const fila = (elegida.dir === 'A' ? asig.datos.jpar : asig.datos.jort)[elegida.filaHoja];
    const fr = (elegida.dir === 'A' ? res.jpar : res.jort).filas[elegida.filaHoja];
    const muros = elegida.muros.map(id => estado.proyecto.muros.find(m => m.id === id)).filter((m): m is Muro => !!m);
    c.append(seccion(`Perfil equivalente · ${elegida.nombre}`, dibujoPerfil(elegida, fila, fr, muros, 400, asig.papeles), h('p', { class: 'nota chica' }, 'Elegí una fila de las tablas para ver otra pieza. A la izquierda, los muros como están en la planta; a la derecha, el perfil que la app escribe en la hoja J. Tienen que tener el mismo largo de alma y las alas del mismo lado.')).el);
  }
}

// ------------------------------------------------------------------ Resultados
export function panelResultados(c: H, completo = true) {
  const { res, corr, controles } = estado.calculo;
  if (!res) return;
  const m = res.mnyq, g = corr.guia.mnyq;
  c.append(h('p', { class: 'nota' }, 'Columna «Planilla»: lo que calcula la planilla de la cátedra, sin cambios. Columna «Guía»: el procedimiento de la guía (Kz constante por debajo de 5 m, sin viento en PB, J completo, rotación muro por muro y momento de rotación con las unidades bien). El método elegido arriba decide qué valores usan las etapas y los dibujos.'));
  const resumen = h('table', { class: 'tabla' });
  resumen.append(h('thead', {}, h('tr', {}, h('th', {}, ''), h('th', {}, 'Planilla'), h('th', {}, ({ cirsoc: 'CIRSOC', fem: 'FEM' } as Record<string, string>)[estado.config.metodo] ?? 'Guía'))));
  const tb = h('tbody');
  ([['W total (t)', m.H61, g.H61, 1], ['Mv en la fundación (tm)', m.J61, g.J61, 0], ['hW (m)', m.G66, g.G66, 2], ['P sin sobrecarga (t)', m.M61, g.M61, 0],
    ['Me / Mv', m.L99, g.L99, 2], ['e = Mv/P (m)', m.M99, g.M99, 2], ["b'/6 (m)", m.N99, g.N99, 2], ['σ máx. suelo (kg/cm²)', m.N89, g.N89, 2], ['σ mín. suelo (kg/cm²)', m.N90, g.N90, 2],
    ['ΣJ viento A (m⁴)', res.jpar.AY24, corr.guia.jpar.AY24, 3], ['d, eje de inercia A (m)', res.rotA.J7, corr.guia.rotA.J7, 3]] as [string, number, number, number][])
    .forEach(([k, a, b, d]) => tb.append(h('tr', {}, h('td', {}, k), h('td', { class: 'n' }, fmt(a, d)), h('td', { class: 'n' }, fmt(b, d)))));
  resumen.append(tb);
  c.append(seccion('Planilla y guía, lado a lado', h('div', { class: 'scroll' }, resumen)).el);
  if (!completo) return;
  c.append(h('h3', {}, 'Verificaciones'));
  const t = h('table', { class: 'tabla compacta' });
  t.append(h('thead', {}, h('tr', {}, ...['Control', 'Planilla', ({ cirsoc: 'CIRSOC', fem: 'FEM' } as Record<string, string>)[estado.config.metodo] ?? 'Guía', 'Estado'].map(x => h('th', {}, x)))));
  const tb2 = h('tbody');
  let grupo = '';
  controles.forEach(k => {
    if (k.grupo !== grupo) { grupo = k.grupo; tb2.append(h('tr', { class: 'grupo' }, h('td', { colspan: '4' }, grupo))); }
    const tr = h('tr', {}, h('td', { title: `${k.criterio} · ${k.fuente}` }, k.nombre, h('small', {}, `${k.criterio} · ${k.fuente}`)),
      h('td', { class: 'n' }, fmt(k.planilla)), h('td', { class: 'n' }, fmt(k.guia)), h('td', { class: `estado ${k.estado.replace(' ', '-')}` }, k.estado));
    tb2.append(tr);
    if (k.nota) tb2.append(h('tr', { class: 'nota-fila' }, h('td', { colspan: '4' }, k.nota)));
  });
  t.append(tb2);
  c.append(h('div', { class: 'scroll' }, t));
  // rototraslación
  for (const dir of ['A', 'B'] as const) {
    const r = dir === 'A' ? res.rotA : res.rotB, cr = dir === 'A' ? corr.rotA : corr.rotB;
    c.append(h('h3', {}, `Rototraslación, viento ${dir} (nivel −1º, como la planilla)`));
    const tr = h('table', { class: 'tabla compacta' });
    tr.append(h('thead', {}, h('tr', {}, ...['Pieza', '% tras.', 'Q rot (t)', 'M planilla G+N (tm)', 'M corregido (tm)'].map(x => h('th', {}, x)))));
    const b = h('tbody');
    r.B.slice(0, r.nP).forEach((J, i) => {
      if (!(J > 1e-6)) return;
      const nombre = estado.calculo.asig?.piezas.find(pz => pz.dir === dir && pz.filaHoja === i)?.nombre ?? `fila ${i + 1}`;
      b.append(h('tr', {}, h('td', {}, nombre), h('td', { class: 'n' }, fmt(r.C[i] * 100, 1)), h('td', { class: 'n' }, fmt(r.N[i])), h('td', { class: 'n' }, fmt(r.O[i], 1)), h('td', { class: 'n' }, fmt(cr[i].Mtot, 1))));
    });
    tr.append(b);
    c.append(h('div', { class: 'scroll' }, tr));
  }
}

// ------------------------------------------------------------------ Avisos
/** Observaciones sobre la planilla virgen: valen para cualquier proyecto. */
export const NOTAS_PLANILLA = [
  'A las filas de las piezas 8 y 9 de «J Tabiques paralelos» les faltan las fórmulas del ala superior y del alma izquierda (pregunta abierta para la cátedra). La app usa primero las filas 10 y 11 para las piezas asimétricas.',
  'En «Flex comp PB paralelos», D13:D20 tienen 0,01 fijo, así que las piezas 10 a 17 no suman su peso propio (pregunta abierta para la cátedra). La app pone ahí las de menos J y avisa en cada pieza.',
  'Planilla anterior: en «Rototrasl. cara menor», B51 e I51 suman solo hasta la fila 38, así que las piezas 9 a 20 del viento A no cuentan para el CR del viento B. La app pone en las filas 1 a 8 las de más J, dibuja el CR real y avisa cuánto cambia la rotación.',
  'En las dos hojas J, el área de la pieza (columna O) no suma el ala inferior del molde asimétrico (AH · AI); la flexocompresión de la planilla usa esa área. La columna «Guía» usa el área real (pregunta abierta para la cátedra).',
  'La planilla usa el peso descargado (Ng) para la compresión y el cargado (Nq) para la tracción. La columna «Guía» toma el caso más desfavorable de cada una: Ng para la tracción y Nq para la compresión.',
];
/** avisos que piden revisar algo (el de los subsuelos fijos de la planilla es solo informativo) */
export const esInformativo = (a: string) => a.startsWith('La planilla tiene 3 subsuelos fijos') || /(^|: )Nota: /.test(a);
export const avisosQueCuentan = () => (estado.calculo.asig?.avisos ?? []).filter(a => !esInformativo(a));
export const cantidadAvisos = () => avisosQueCuentan().length;

export function panelAvisos(c: H) {
  const { asig, error } = estado.calculo;
  if (error) c.append(h('p', { class: 'error' }, `Error en el cálculo: ${error}`));
  const todos = asig?.avisos ?? [];
  const lista = (xs: string[], clase = 'avisos') => { const ul = h('ul', { class: clase }); xs.forEach(a => ul.append(h('li', {}, a.replace(/(^|: )Nota: /, '$1')))); return ul; };
  const cuentan = todos.filter(a => !esInformativo(a)), info = todos.filter(esInformativo);
  c.append(seccion('Para revisar en tu proyecto', cuentan.length ? lista(cuentan) : h('p', { class: 'nota' }, 'Nada para revisar.')).el);
  if (info.length) c.append(seccion('Notas sobre cómo se escribe en la planilla', lista(info, 'avisos nota')).el);
  c.append(seccion('De la planilla virgen (valen para todos los proyectos)', lista(NOTAS_PLANILLA, 'avisos nota')).el);
}

// ------------------------------------------------------------------ Ayuda
/** lo de terceros que va dentro de la app: nombre, para qué, licencia y sitio */
const TERCEROS: [string, string, string, string][] = [
  ['three.js', 'la axonometría, el 3D y los túneles de viento 3D', 'MIT', 'https://threejs.org/'],
  ['pdf.js (Mozilla)', 'calcar planos en PDF', 'Apache 2.0', 'https://mozilla.github.io/pdf.js/'],
  ['PptxGenJS', 'las presentaciones en PowerPoint', 'MIT', 'https://gitbrent.github.io/PptxGenJS/'],
  ['JSZip', 'los Excel y los .zip', 'MIT (o GPL 3, a elección; se usa con la MIT)', 'https://stuk.github.io/jszip/'],
  ['OpenSKP', 'el archivo de SketchUp (.skp) del modelo 3D (no está hecho ni respaldado por Trimble ni SketchUp)', 'MIT', 'https://github.com/iamahsanmehmood/openskp'],
  ['polygon-clipping', 'la sección real de cada pieza (los muros que se pisan no se cuentan dos veces)', 'MIT', 'https://github.com/mfogel/polygon-clipping'],
  ['IBM Plex Sans e IBM Plex Math', 'la letra del texto y de las fórmulas', 'SIL Open Font License 1.1', 'https://github.com/IBM/plex'],
  ['JetBrains Mono', 'la letra de los números', 'SIL Open Font License 1.1', 'https://www.jetbrains.com/lp/mono/'],
];
export function panelAyuda(c: H) {
  const pasos: [string, string][] = [
    ['Sitio', 'Nombre, alumno y datos del viento (CIRSOC 102). La exposición completa zg y α. El hormigón fija la resistencia característica σbk (H30 → 30 MPa = 300 kg/cm²), que la app usa como límite de compresión, igual que la guía.'],
    ['Niveles', 'Con «Generar» armás la torre: pisos, altura del piso tipo, altura de PB y subsuelos. La tabla funciona como Excel: escribí encima, arrastrá el cuadradito de la esquina para copiar o seguir una serie, Ctrl+C / Ctrl+V desde Excel. B y L van en la azotea y donde la planta cambia.'],
    ['Muros', 'El origen (0, 0) es el centro de la planta de PB. Dirección Y: paralelo al viento A; X: paralelo al viento B. Arrastrá los muros en la planta o movelos con las flechas (Mayús: de a 1 m).'],
    ['Piezas', 'Cada muro va en una sola pieza por dirección (pieza A y pieza B). Los muros paralelos al viento son almas; un muro perpendicular es ala si escribís a qué alma está pegado. Revisá en «Piezas» el molde y la J de cada una.'],
    ['Importar', 'Con «Abrir / importar…» o «Importar desde Excel…»: la tabla de la app (bajala con «Descargar tabla»), líneas exportadas de AutoCAD (x1, y1, x2, y2) o la planilla del curso ya llena.'],
    ['Resultados', '«Planilla» es lo que da el Excel original; «Guía» son los valores corregidos. Cada control dice si verifica.'],
    ['Diagramas', 'Viento en altura, corte y momento, rototraslación en planta, flexocompresión muro por muro (como la guía, con la armadura por tracción), rigidez y deformada, y la verificación funicular (polígono de fuerzas, polo, rayos y funicular). Pasá el mouse (o tocá) el gráfico para ver los valores.'],
    ['Elementos', 'En «Muros», la columna «Tipo»: tabique (o columna rectangular), tubo rectangular o tubo circular. «Desde» y «Hasta» dicen en qué niveles está cada muro; arriba de la planta elegís qué piso ver.'],
    ['Escribir planilla', 'Descarga la planilla del curso con tus datos. Excel o LibreOffice la recalculan al abrirla. La hoja «T3D» guarda el proyecto: con «Abrir…» la volvés a cargar.'],
  ];
  c.append(h('h3', {}, 'Cómo se usa'));
  const ol = h('ol', { class: 'avisos' });
  pasos.forEach(([t, d]) => ol.append(h('li', {}, h('b', {}, t + ': '), d)));
  c.append(ol);
  c.append(h('h3', {}, 'Atajos'));
  const at = h('ul', { class: 'nota atajos' });
  [['Ctrl+Z · Ctrl+Y', 'deshacer · rehacer'], ['Clic · Mayús+clic', 'elegir · sumar o sacar de lo elegido'], ['Ctrl+A', 'elegir todo'], ['Lazo (o Mayús + arrastrar el fondo)', 'elegir varios; rectángulo de izquierda a derecha: entero adentro, de derecha a izquierda: tocando'],
   ['Supr', 'borrar lo elegido'], ['Flechas (Mayús: 1 m)', 'mover lo elegido 5 cm'], ['Ctrl+G · Ctrl+Mayús+G', 'agrupar · desagrupar'], ['Doble clic', 'en un grupo: entrar a editarlo · en un muro o perfil: editar su contorno'],
   ['Esc o clic derecho', 'cancelar, terminar o salir del grupo'], ['Enter', 'terminar (contorno, camino, largo tipeado)'], ['Números + Enter', 'largo del muro al dibujar · distancia al mover o copiar'], ['G', 'grilla de 5 cm'], ['Rueda · botón del medio', 'acercar · desplazar']]
    .forEach(([k, t]) => at.append(h('li', {}, h('b', {}, k), ` — ${t}`)));
  c.append(at);
  c.append(h('h3', {}, 'Comandos (como en CAD)'));
  c.append(h('p', { class: 'nota' }, 'En la planta, escribí el alias y apretá Enter o Espacio: L dibujar muros · LA lazo · M mover · CO copiar · RO girar 90° · RL girar libre · MI simetría · SC escalar · O desfase · AL (o TR) alargar o recortar · PA partir · UN unir · F esquina · AR matrices · CAM camino · D cota · ME medir · CA calar · IN insertar · EJ guías · CON contornos.'));
  c.append(h('h3', {}, 'Dónde quedan los datos'));
  c.append(h('p', { class: 'nota' }, 'El proyecto se guarda solo en este navegador. Para llevarlo a otra computadora usá «Guardar proyecto» (.json) o la planilla escrita (.xlsx). La app no manda datos a ningún servidor.'));
  c.append(h('h3', {}, 'Autoría y licencia'));
  const lic = h('a', { href: LICENCIA_URL, target: '_blank', rel: 'noopener license' }, LICENCIA_NOMBRE);
  c.append(h('p', { class: 'nota' }, `Torre 3D · © ${ANIO} ${AUTOR}. `, lic, vigente()
    ? `: hasta el ${HASTA} se puede usar, compartir y adaptar citando al autor, sin fines comerciales. Después de esa fecha queda con todos los derechos reservados, salvo que el autor la renueve.`
    : `: venció el ${HASTA}. La app queda con todos los derechos reservados; para seguir usándola, consultá al autor.`));
  // programas y letras de terceros que van dentro de la app (las licencias lo piden; también en LICENCIAS-TERCEROS.md)
  c.append(h('h3', {}, 'Programas y letras de terceros'));
  const terceros = h('ul', { class: 'nota terceros' });
  TERCEROS.forEach(([nom, para, lic, url]) => terceros.append(h('li', {}, h('a', { href: url, target: '_blank', rel: 'noopener' }, nom), ` — ${para}. Licencia ${lic}.`)));
  c.append(terceros, h('p', { class: 'nota chica' }, 'Para verificar el motor de cálculo (no van dentro de la app): OpenSees (Universidad de California, Berkeley; se usa solo para las pruebas) y Pynite (licencia MIT; el archivo «Contraste con Pynite» lo usa en tu computadora o en Google Colab).'));
  c.append(h('p', { class: 'nota chica' }, 'Material de la cátedra (Electiva Edificios en Torre, FAUD-UNMDP): la planilla del curso, las guías, las clases y el CIRSOC 102 que toma como referencia conservan los derechos de sus autores y no están incluidos en esta licencia.'));
}

