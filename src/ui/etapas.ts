/**
 * Las etapas del cálculo, en el orden de la guía: 01 Diseño · 02 Viento · 03 Fuerzas · 04 Estabilidad · 05 Rigidez ·
 * 06 Rototraslación · 07 Flexión, más Resumen y Ayuda. Cada etapa tiene su color de rol, su panel (datos, indicadores,
 * fórmulas con los números y la celda de la planilla) y su dibujo grande en el centro.
 */
import { centroAgrandado } from './divisores';
import { etapaDeGrupo, irAEtapa } from './hilo';
import { faltanMuros } from './sinMuros';
import type { DatosRespuesta } from './respuesta';
import { centroTunel, panelTunel } from './tunel2d';

import { describirConfig } from '../engine/metodos/tipos';
import { armarTabique, ERRATAS_GUIA, textoBarras } from '../engine/metodos/guia';
import { estado, fmt } from './estado';
import { textoDiferencia } from '../engine/desglose';
import { h, seccion, kpi, chip, colorEstado, formula, v, n, r, op, esc, type H, type EstadoChip } from './comp';
import { panelAvisos, panelAyuda, panelMuros, panelNiveles, panelPiezas, panelProyecto, panelResultados, seccionViento, cantidadAvisos } from './paneles';
import { graficoAltura, graficoRigidez, graficoTensiones, tablaValores, type Tam } from './diagramas';
import { dibujoGuia, dibujoPresiones, dibujoPoligono } from './funicular';
import { dibujoRototraslacion, type DatosRotoPlano, type ElementoPlano, type Paso, type RotulosRoto } from './rototraslacion';
import { rototraslacionAnimada } from './rotoAnimada';
import { centroCorte } from './corte';
import { centroPerfil, panelPerfil } from './perfilEditor';
import { NOMBRES_PASOS, pasoDiseno, vistaPaso } from './pasosDiseno';
import { centroEcuaciones, panelEcuaciones, METODOS_ECUACIONES } from './ecuaciones/vista';
import { esPerfilVariable } from '../engine/perfilTorre';
import { protocoloDelCalculo } from '../engine/perfilVariable';
import { datosAltura, deformada, moduloHormigon, rigidez, rigidezPorNivel, rototraslacion3D, torsionPorNivel, type PuntoAltura, type Rototraslacion3D } from '../engine/diagramas';
import { montar3D } from './montar3d';
import { centroVisor, panelVisor } from './visor3d';
import { exageracionAuto, giroExtraAuto } from './deformadaAuto';
import { carta, type DatosCarta, type NivelCarta, type Variante } from './carta';
import { calcFunicular, poligonoFunicular } from '../engine/funicular';
import { verificarDireccion, Q_CARGADO, Q_DESCARGADO, PE_HORMIGON, SIGMA_E, alturaYLosas, datosAlturaDe } from '../engine/flexocompresion';
import { TENSION_ADM, type Control } from '../engine/verificaciones';
import { alturaDesde, fibrasDireccion } from '../engine/fibras';
import { muroEn } from '../engine/modelo';
import type { PlanillaRes } from '../engine/planilla';
import { panelExo, centroExo, estadoExo, momentoTabiques, exoEnElCalculo, datosExo } from './exo';
import { centroCirsoc102, panelCirsoc102 } from './cirsoc102';
import { centroFlexCirsoc, panelFlexCirsoc } from './cirsoc201';
import { centroRigidezFem, panelRigidezFem, seccionPesoFem, seccionRepartoFem } from './fem';
import { graficoAlaEfectiva, graficoRigidezPlanta, seccionMargen } from './graficosMas';
import { graficoBredt, graficoDinteles, graficoSuelo, sueloDelMetodo } from './graficosCalculo';
import { cuadroRigidez } from '../engine/rigidezRelativa';
import type { Proyecto } from '../engine/modelo';
import type { Asignacion } from '../engine/mapping';
import { centroCombinado, panelCombinado } from './combinado';

/** los métodos que verifican el hormigón con el CIRSOC 201 (CIRSOC y FEM) */
const usaCirsoc201 = () => estado.config.metodo === 'cirsoc' || estado.config.metodo === 'fem';

export interface Etapa {
  id: string; nro: string; nombre: string; rol: string; icono: string;
  sub?: string[];
  dependeDir?: boolean;
  /** usa el selector de valores (planilla / guía) */
  conFuente?: boolean;
  panel(c: H, sub: string): void;
  /** «planta»: el editor de la planta; si no, el dibujo de la etapa */
  centro: 'planta' | ((c: H, tam: Tam) => void);
  nombreCentro(): string;
  estado(): EstadoChip;
  globo: string;
}

/** la deformada con el J de los tabiques no tiene sentido si casi no hay tabiques (una torre que toma el viento con el exo,
 * como el Gherkin): la azotea se correría más que la altura de la torre */
const deformadaAbsurda = (def: { dTop: number; puntos: { z: number }[] }) =>
  !isFinite(def.dTop) || Math.abs(def.dTop) > Math.max(1, ...def.puntos.map(q => q.z));
const textoSinRigidez = (exo: boolean) => exo
  ? 'Los tabiques casi no tienen rigidez en esta dirección (ΣJ ≈ 0): el viento lo toma el exoesqueleto. La deformada de la torre, con el exo, está en la etapa 08.'
  : 'Los tabiques casi no tienen rigidez en esta dirección (ΣJ ≈ 0): con ellos solos la deformada no tiene sentido. Sumá o alargá tabiques en este sentido.';

// ------------------------------------------------------------------ datos comunes
function datos() {
  const { asig, res, corr, controles } = estado.calculo;
  const p = estado.proyecto;
  const dir = estado.dir;
  const iPB = p.niveles.reduce((k, x, i) => (x.cota >= 0 ? i : k), -1);
  const filaPB = asig.filaNivel[iPB] ?? 50;
  const R: PlanillaRes = estado.calculo.valores;
  const alt = datosAltura(p, R.viento, R.mnyq, asig.filaNivel, dir);
  const W = dir === 'A' ? R.mnyq.H61 : alt.reduce((s, x) => s + x.F, 0);
  const Mv = dir === 'A' ? R.mnyq.J61 : R.mnyq.O61;
  return { p, asig, res, corr, controles, dir, iPB, filaPB, R, alt, W, Mv, hw: W > 0 ? Mv / W : NaN };
}
/**
 * Las respuestas de «Predecí antes de ver» (predecir.ts), con los mismos números que dibujan las etapas: el momento en
 * la base (Fuerzas), cuánto se corre la azotea (Rigidez) y qué parte del corte toma cada pieza (Rototraslación).
 */
export function respuestasPredecir(): { dir: 'A' | 'B'; W: number; hw: number; Mv: number; dTop: number; limite: number; sinRigidez: boolean; piezas: { nombre: string; pct: number }[] } | null {
  try {
    const d = datos();
    const rg = rigidez(d.R, d.p.hormigon || 'H30').find(x => x.dir === d.dir)!;
    const E = moduloHormigon(d.p.hormigon || 'H30'), Jniv = rigidezPorNivel(d.p, d.asig.piezas, d.dir, rg.J);
    const def = deformada(d.alt, d.W, E, rg.J, z => Jniv.find(q => Math.abs(q.z - z) < 1e-6)?.J || rg.J);
    const dp = datosRotoPlano(d);
    const piezas = dp.paralelos.map(e => ({ nombre: e.nombre, pct: dp.Q > 0 ? (e.total / dp.Q) * 100 : 0 }));
    return { dir: d.dir, W: d.W, hw: d.hw, Mv: d.Mv, dTop: def.dTop, limite: def.limite, sinRigidez: deformadaAbsurda(def), piezas };
  } catch { return null; }
}
/** los números de la tarjeta «primero la respuesta» (respuesta.ts): los mismos que muestra cada etapa. null si no se pueden calcular */
export function datosRespuesta(): DatosRespuesta | null {
  if (faltanMuros() || !estado.calculo.controles) return null;
  try {
    const d = datos(), sobre = d.alt.filter(x => x.z > 0), az = sobre.reduce((m, x) => (x.z > m.z ? x : m), sobre[0]), r = respuestasPredecir(), rg = rigidez(d.R, d.p.hormigon || 'H30').find(x => x.dir === d.dir)!;
    const dp = datosRotoPlano(d), hayExo = !!d.p.exo;
    let pct = NaN; if (hayExo) { try { pct = (datosExo(d.dir)?.r.fraccionExo ?? NaN) * 100; } catch { /* el exo no se pudo calcular: lo dice su etapa */ } }
    let tensiones: DatosRespuesta['tensiones'] = null; if (!usaCirsoc201()) { try { tensiones = verifs().map(x => ({ nombre: x.nombre, traccion: x.traccion, compresion: x.compresion, verifica: x.verifica })); } catch { tensiones = []; } }
    return { dir: d.dir, metodo: estado.config.metodo, controles: estado.calculo.controles, W: d.W, Mv: d.Mv, hw: d.hw, pBarlo: az?.pBarlo ?? NaN, pSota: az?.pSota ?? NaN,
      dTop: r?.dTop ?? NaN, limite: r?.limite ?? NaN, absurda: r?.sinRigidez ?? true, SJ: rg.J, Jmin: rg.minimos.h500, e: Math.abs(dp.Xr), Mt: Math.abs(dp.Mt), Tpeso: Math.max(0, ...(estado.calculo.fem?.peso?.T ?? []).map(t => Math.abs(t.D + t.L))), piezas: r?.piezas ?? [],
      tensiones, adm: TENSION_ADM(d.p.hormigon || 'H30'), exo: hayExo ? { pct } : null };
  } catch { return null; }
}
/**
 * J de la planta completa, siempre a la vista en Diseño: ΣJ de cada viento (el de la hoja y el de la sección real)
 * contra el J mínimo de la flecha h/500, y cuánto cambió con la última modificación de la planta.
 */
let jAnterior: { A: number; B: number } | null = null, jCambio: { A: number; B: number } = { A: 0, B: 0 }, claveJ = '';
/** «con el exo»: suma al ΣJ de las piezas el J equivalente del exoesqueleto (apagado por defecto; se recuerda) */
let jConExo = (() => { try { return localStorage.getItem('torre3d.jConExo') === '1'; } catch { return false; } })();
function recuadroJ(c: HTMLElement) {
  const { asig, corr } = estado.calculo;
  if (!asig?.piezas.length || !corr) return;
  const rg = rigidez(corr.guia, estado.proyecto.hormigon || 'H30');
  // J equivalente del exo en cada viento: el de sus caras (como en el diagrama de J y en la rototraslación)
  const hayExo = !!estado.proyecto.exo, conExo = hayExo && jConExo;
  const Jexo = (d: 'A' | 'B') => { if (!conExo) return 0; try { return datosExo(d)?.r.caras.reduce((s2, x) => s2 + (x.Jeq || 0), 0) ?? 0; } catch { return 0; } };
  const real = (d: 'A' | 'B') => asig.piezas.filter(z => z.dir === d && z.filaHoja !== null).reduce((s2, z) => s2 + (z.Jreal ?? z.Jhoja ?? 0), 0);
  const ahora = { A: rg.find(x => x.dir === 'A')!.J, B: rg.find(x => x.dir === 'B')!.J };
  const clave = estado.proyecto.muros.map(m => `${m.id}${m.x}${m.y}${m.largo}${m.espesor}${m.dir}${m.piezaA}${m.rolA ?? ''}${m.rolB ?? ''}`).join('|');
  if (clave !== claveJ) { if (jAnterior && claveJ) jCambio = { A: ahora.A - jAnterior.A, B: ahora.B - jAnterior.B }; jAnterior = ahora; claveJ = clave; }
  const fila = (d: 'A' | 'B') => {
    const g = rg.find(x => x.dir === d)!, min = g.minimos.h500, Je = Jexo(d), J = g.J + Je, ok = J >= min, Jr = real(d), dif = Jr > 0 ? (g.J - Jr) / Jr : 0;
    const cambio = Math.abs(jCambio[d]) > 1e-6 ? h('span', { class: `j-cambio ${jCambio[d] > 0 ? 'sube' : 'baja'}` }, `${jCambio[d] > 0 ? '+' : '−'}${fmt(Math.abs(jCambio[d]), 2)} m⁴ con el último cambio`) : null;
    const barra = h('div', { class: 'j-barra', title: `ΣJ / J mín = ${fmt(J / min, 2)}` }, h('i', { style: `width:${Math.min(100, (J / (2 * min)) * 100).toFixed(1)}%` }), h('b', { style: 'left:50%' }));
    return h('div', { class: `j-fila ${ok ? 'ok' : 'mal'}` },
      h('div', { class: 'j-tit' }, `Viento ${d} ${d === 'A' ? '(↑)' : '(→)'}`, chip(ok ? 'verifica' : 'no verifica')),
      h('div', { class: 'j-val' }, h('b', {}, `ΣJ = ${fmt(J, 2)} m⁴`), h('span', {}, `J mín = ${fmt(min, 2)} m⁴ (h/500, ${g.hormigon})`)),
      ...(conExo ? [h('div', { class: 'j-nota' }, `piezas ${fmt(g.J, 2)} m⁴ + exoesqueleto ${fmt(Je, 2)} m⁴`)] : []),
      barra,
      h('div', { class: 'j-nota' }, `sección real ${fmt(Jr, 2)} m⁴${Math.abs(dif) > 0.05 ? ` · la hoja ${dif > 0 ? '+' : '−'}${fmt(Math.abs(dif) * 100, 0)} %` : ''} · ${asig.piezas.filter(z => z.dir === d && z.filaHoja !== null).length} piezas`),
      ...(cambio ? [cambio] : []));
  };
  // arriba: solo las piezas (lo de la planilla) o también el exo
  const opciones: H[] = [];
  if (hayExo) {
    const seg = h('div', { class: 'seg chico j-exo', role: 'group', 'aria-label': 'Qué suma el ΣJ' });
    ([[false, 'Solo las piezas', 'ΣJ de las piezas de la planilla (hoja J)'], [true, 'Con el exoesqueleto', 'Suma el J equivalente del exoesqueleto en cada viento (el de la rototraslación)']] as const).forEach(([v, t, ti]) => {
      const b = h('button', { type: 'button', 'aria-pressed': String(jConExo === v), title: ti }, t);
      b.addEventListener('click', () => { jConExo = v; try { localStorage.setItem('torre3d.jConExo', v ? '1' : '0'); } catch { /* sin almacenamiento */ } estado.avisarPanel(); });
      seg.append(b);
    });
    opciones.push(seg);
  }
  const notaExo = conExo ? ` Con el exoesqueleto se suma su J equivalente (el de sus caras, como en la rototraslación)${exoEnElCalculo() ? '' : '; con el método de la cátedra el exo no entra en el cálculo: es para comparar'}.` : '';
  const caja = seccion('J de la planta', ...opciones, fila('A'), fila('B'), h('p', { class: 'nota chica' }, `ΣJ de las piezas que toman cada viento (hoja J de la planilla) contra el mínimo para que la azotea se corra menos de h/500. La barra llega a la marca cuando ΣJ = J mín.${notaExo}`));
  caja.el.classList.add('recuadro-j');
  c.append(caja.el);
}

const fuenteTxt = () => (estado.fuente === 'guia' ? 'Método «Guía»: Kz constante por debajo de 5 m, sin viento en PB ni en los subsuelos.' : 'Valores de la planilla original, tal como los calcula.');
const peor = (cs: Control[]): EstadoChip => (cs.some(c => c.estado === 'no verifica') ? 'no verifica' : cs.some(c => c.estado === 'atención') ? 'revisar' : cs.length ? 'verifica' : 'pendiente');
const grupoControles = (pre: string[]) => estado.calculo.controles?.filter(c => pre.some(g => c.grupo.startsWith(g))) ?? [];

/**
 * Controles: una tarjeta por control (la tabla de cinco columnas no entraba en el panel): el nombre y su estado, el
 * criterio con su fuente, los valores de la planilla y del método con la diferencia, y la nota.
 */
export function tablaControles(cs: Control[]): H {
  const met = ({ cirsoc: 'CIRSOC', fem: 'FEM' } as Record<string, string>)[estado.config.metodo] ?? 'Guía';
  const lista = h('div', { class: 'lista-controles', role: 'list' });
  cs.forEach(k => {
    // diferencia de la planilla respecto de la Guía/CIRSOC, con semáforo (verde < 0,5 %, amarillo hasta 5 %, rojo más)
    const df = k.planilla !== null && k.guia !== null ? textoDiferencia(k.guia, k.planilla, k.unidad, 2) : null;
    const u = k.unidad ? ` ${k.unidad}` : '';
    const valores = h('div', { class: 'ctrl-valores' },
      ...(k.planilla !== null ? [h('span', {}, h('b', {}, 'Planilla'), ` ${fmt(k.planilla)}${u}`)] : []),
      ...(k.guia !== null ? [h('span', {}, h('b', {}, met), ` ${fmt(k.guia)}${u}`)] : []),
      ...(df && df.nivel ? [h('span', { class: `sem ${df.nivel}`, title: df.texto }, df.nivel === 'verde' ? '✓ coinciden' : `Δ ${df.corto}`)] : []));
    lista.append(h('div', { class: 'ctrl-item', role: 'listitem' },
      h('div', { class: 'ctrl-cab' }, h('span', { class: 'ctrl-nombre' }, k.nombre), chip(k.estado === 'atención' ? 'revisar' : k.estado)),
      h('div', { class: 'ctrl-criterio' }, `${k.criterio} · ${k.fuente}`),
      valores,
      ...(k.nota ? [h('p', { class: 'ctrl-nota' }, k.nota)] : [])));
  });
  return lista;
}
/** Tabla de controles (para el informe impreso, con el ancho de la hoja): planilla, guía y estado. */
export function tablaControlesImpresa(cs: Control[]): H {
  const t = h('table', { class: 'tabla' });
  t.append(h('thead', {}, h('tr', {}, ...['Control', 'Planilla', ({ cirsoc: 'CIRSOC', fem: 'FEM' } as Record<string, string>)[estado.config.metodo] ?? 'Guía', 'Diferencia', ''].map(x => h('th', {}, x)))));
  const tb = h('tbody');
  cs.forEach(k => {
    // diferencia de la planilla respecto de la Guía/CIRSOC, con semáforo (verde < 0,5 %, amarillo hasta 5 %, rojo más)
    const df = k.planilla !== null && k.guia !== null ? textoDiferencia(k.guia, k.planilla, k.unidad, 2) : null;
    const celdaDif = df && df.nivel ? h('span', { class: `sem ${df.nivel}`, title: df.texto }, df.nivel === 'verde' ? '✓' : df.corto) : h('span', {}, '—');
    tb.append(h('tr', {}, h('td', {}, k.nombre, h('small', {}, `${k.criterio} · ${k.fuente}`)), h('td', { class: 'n' }, fmt(k.planilla)), h('td', { class: 'n' }, fmt(k.guia)), h('td', { class: 'n' }, celdaDif), h('td', {}, chip(k.estado === 'atención' ? 'revisar' : k.estado))));
    if (k.nota) tb.append(h('tr', { class: 'nota-fila' }, h('td', { colspan: '5' }, k.nota)));
  });
  t.append(tb);
  return h('div', { class: 'scroll' }, t);
}

/** dos dibujos lado a lado si entran; si no, uno debajo del otro */
/**
 * Ancho de cada dibujo de una fila: dos por fila si cada uno queda de 255 px o más; si no, uno debajo del otro.
 * El dibujo se arma con el ancho real de su columna, así el texto queda en su tamaño (no se achica al escalar).
 */
let columnasFila = 1;
function anchos(tam: Tam, n2 = 2) {
  const a = tam.ancho ?? 600;
  // los gráficos en altura son angostos y altos: lado a lado desde 255 px cada uno (así la etapa entra en una pantalla
  // de notebook con el panel del 3D abierto, sin desplazarse para ver el segundo)
  columnasFila = a >= n2 * 255 + 16 * (n2 - 1) ? n2 : 1;
  return columnasFila > 1 ? { ancho: Math.floor((a - 16 * (n2 - 1)) / n2), alto: Math.max(320, Math.min(560, (tam.alto ?? 520) - 70)) } : { ancho: a, alto: 380 };
}
/**
 * lo secundario de una etapa, plegado (plan de entrega, inciso 2): un desplegable «Más detalle» que recuerda si se lo
 * abrió (por título, en este navegador)
 */
function masDetalle(titulo: string, ...hijos: Node[]): HTMLElement {
  const clave = `torre3d.masDetalle.${titulo}`;
  let abierto = false; try { abierto = localStorage.getItem(clave) === '1'; } catch { /* sin almacenamiento */ }
  const d = h('details', { class: 'mas-detalle', ...(abierto ? { open: '' } : {}) }, h('summary', {}, `Más detalle: ${titulo}`), ...hijos) as HTMLDetailsElement;
  d.addEventListener('toggle', () => { try { localStorage.setItem(clave, d.open ? '1' : '0'); } catch { /* sin almacenamiento */ } });
  return d;
}
function fila(...hijos: Node[]) { const f = h('div', { class: 'fila-dibujos' }, ...hijos); f.style.gridTemplateColumns = `repeat(${columnasFila}, minmax(0, 1fr))`; return f; }
function nivelElegido(alt: PuntoAltura[], clave: string): PuntoAltura | undefined {
  const sobre = alt.filter(x => x.z > 0);
  const nom = estado.sub[clave];
  return sobre.find(x => x.nivel === nom) ?? sobre[0];
}
function selectorNivel(alt: PuntoAltura[], clave: string): H {
  const sobre = alt.filter(x => x.z > 0);
  const s = h('select', { 'aria-label': 'Nivel' });
  sobre.forEach(x => s.append(h('option', { value: x.nivel }, `${x.nivel} · z = ${fmt(x.z, 2)} m`)));
  s.value = nivelElegido(alt, clave)?.nivel ?? '';
  s.addEventListener('change', () => { estado.sub[clave] = s.value; estado.avisarPanel(); });
  return h('div', { class: 'fila-acciones' }, h('span', { class: 'nota' }, 'Nivel'), s);
}

// ------------------------------------------------------------------ 01 Diseño
const diseno: Etapa = {
  id: 'diseno', nro: '01', nombre: 'Diseño', rol: '--r-diseno', sub: NOMBRES_PASOS,
  icono: '<rect x="4" y="4" width="18" height="16" rx="2"/><path d="M4 12h9M13 4v16"/>',
  globo: 'Diseño|Los datos de la torre: niveles, muros y piezas. Cada muro va en una pieza por dirección; la app arma con ellas los perfiles de las hojas J.',
  // siete pasos, los mismos que las pestañas de la planta (pasosDiseno.ts); lo que cada herramienta pregunta va en su
  // ficha, arriba del panel. La J de la planta, primero donde se la está mirando (muros) y al final en los demás
  panel(c) {
    const paso = pasoDiseno(), jArriba = paso === 'estructura' || paso === 'verificar';
    if (jArriba) recuadroJ(c);
    if (paso === 'pisos') { panelProyecto(c); panelNiveles(c); }
    else if (paso === 'forma') panelPerfil(c);
    else if (paso === 'estructura') { panelMuros(c); panelPiezas(c); }
    else if (paso === 'verificar') panelAvisos(c);
    if (!jArriba) recuadroJ(c);
  },
  // en «Pisos», el corte: desde dónde hasta dónde llega cada muro (se edita arrastrando); en «Forma en altura», los alzados
  get centro() { const v = vistaPaso(); return v === 'corte' ? (c: H, tam: Tam) => centroCorte(c, tam) : v === 'alzados' ? (c: H, tam: Tam) => centroPerfil(c, tam) : 'planta' as const; },
  nombreCentro: () => ({ planta: 'Planta', corte: 'Corte · altura de cada muro', alzados: 'Perfil de la torre · los dos alzados' })[vistaPaso()],
  estado() {
    const { asig, error } = estado.calculo;
    if (error) return 'no verifica';
    if (!estado.proyecto.muros.length || !asig?.piezas.length) return 'pendiente';
    return cantidadAvisos() ? 'revisar' : 'completa';
  },
};

// ------------------------------------------------------------------ 02 Viento
const viento: Etapa = {
  id: 'viento', nro: '02', nombre: 'Viento', rol: '--r-viento', dependeDir: true, conFuente: true,
  icono: '<path d="M3 8h12a3 3 0 1 0-3-3M3 13h17a3 3 0 1 1-3 3M3 18h8"/>',
  globo: 'Viento|La presión del viento según el CIRSOC 102, método analítico: crece con la altura en la cara de barlovento y es constante (con qh) en sotavento.',
  sub: ['Planilla y guía (102-2005)', 'CIRSOC 102-25', 'Túnel 2D', 'Túnel 3D'],
  panel(c, sub) {
    if (sub === 'CIRSOC 102-25') { panelCirsoc102(c); return; }
    if (sub === 'Túnel 2D') { panelTunel(c); return; }
    if (sub === 'Túnel 3D') { void import('./tunel3d').then(m => m.panelTunel3d(c)); return; }
    const d = datos();
    const R = d.R, s = d.p.sitio;
    c.append(seccionViento());
    const pn = nivelElegido(d.alt, 'nivelViento');
    const cuerpo = seccion('Fórmulas, nivel por nivel').cuerpo;
    c.append(cuerpo.parentElement!);
    cuerpo.append(selectorNivel(d.alt, 'nivelViento'));
    if (pn) {
      const k = d.asig.filaNivel[d.p.niveles.findIndex(x => x.nombre === pn.nivel)];
      const fila = 5 + k;
      const zc = estado.fuente === 'guia' ? Math.max(pn.z, 5) : pn.z;
      cuerpo.append(
        formula('Coeficiente de exposición (CIRSOC 102, Tabla 5)', `${v('K', 'z')}${op('=')}2,01 · (${n(zc)} / ${n(s.zg, 0)})<sup>2/${String(+s.alfa).replace(".", ",")}</sup>${op('=')}${r(R.viento.Kz[k], 3)}`, `viento!H${fila}${estado.fuente === 'guia' && pn.z < 5 ? ' · la planilla usa z real; el CIRSOC, z ≥ 5 m' : ''}`),
        formula('Presión dinámica', `${v('q', 'z')}${op('=')}0,613 · ${n(s.Kzt)} · ${n(s.Kd)} · ${n(s.V, 0)}² · ${n(s.I)} · ${n(R.viento.Kz[k], 3)}${op('=')}${r(R.viento.qz[k], 1, 'N/m²')}`, `viento!M${fila}`),
        formula('Barlovento', `${v('p')}${op('=')}${v('q', 'z')} · ${v('G')} · ${v('C', 'p')}${op('=')}${n(R.viento.qz[k], 1)} · ${n(s.G)} · ${n(s.Cpb)}${op('=')}${r(R.viento.P[k], 1, 'N/m²')}`, `viento!P${fila}`),
        formula('Sotavento (con qh, la de la azotea)', `${v('p')}${op('=')}${v('q', 'h')} · ${v('G')} · ${v('C', 'p')}${op('=')}${n(R.viento.qh, 1)} · ${n(s.G)} · (${n(s.Cps)})${op('=')}${r(R.viento.Q[k], 1, 'N/m²')}`, `viento!Q${fila} · qh = viento!N4`),
        formula('Presión neta (barlovento − sotavento)', `${v('p', 'neta')}${op('=')}${n(R.viento.P[k], 1)} − (${n(R.viento.Q[k], 1)})${op('=')}${r(R.viento.R[k], 1, 'N/m²')}${op('=')}${r(R.viento.S[k], 4, 't/m²')}`, `viento!R${fila} · viento!S${fila}`),
      );
    }
    c.append(h('p', { class: 'nota' }, fuenteTxt()));
  },
  centro(c, tam) {
    if (estado.sub.viento === 'CIRSOC 102-25') { centroCirsoc102(c, tam, anchos, fila); return; }
    if (estado.sub.viento === 'Túnel 2D') { centroTunel(c, tam); return; }
    if (estado.sub.viento === 'Túnel 3D') { void import('./tunel3d').then(m => m.centroTunel3d(c, tam)); return; }
    const d = datos();
    const sobre = d.alt.filter(x => x.z > 0);
    const a = anchos(tam);
    c.append(fila(
      graficoAltura({ titulo: `Presión del viento en altura · p = q·G·Cp`, eje: 'presión', unidad: 'kN/m²', decimales: 2, series: [
        // la presión que empuja la cara la comprime (azul) y la succión la tracciona (rojo), como en toda la app
        { nombre: 'barlovento, empuja (qz·G·Cp)', color: 'compresion', tipo: 'linea', puntos: sobre.map(x => ({ z: x.z, x: x.pBarlo, nivel: x.nivel })) },
        { nombre: 'sotavento, succiona (qh·G·Cp)', color: 'traccion', punteada: true, tipo: 'linea', puntos: sobre.map(x => ({ z: x.z, x: x.pSota, nivel: x.nivel })) },
      ] }, a),
      graficoAltura({ titulo: `Fuerza del viento en cada nivel · W = ${fmt(d.W, 1)} t`, eje: 'fuerza Wi', unidad: 't', decimales: 2,
        series: [{ nombre: 'fuerza', color: 'carga', tipo: 'barras', puntos: d.alt.map(x => ({ z: x.z, x: x.F, nivel: x.nivel })) }],
        alturas: isFinite(d.hw) ? [{ z: d.alt[d.alt.length - 1].z + d.hw, texto: `W a hw = ${fmt(d.hw)} m de la base` }] : [] }, a),
    ));
    c.append(h('p', { class: 'nota' }, `Viento ${d.dir}: ${d.dir === 'A' ? 'sobre la cara mayor (ancho B, M,NyQ columna E)' : 'sobre la cara menor (ancho L, M,NyQ columna F)'}. Cada fuerza es la presión neta por el ancho de la cara y la altura de influencia del nivel: Wi = D · E · p (M,NyQ columna H). ${fuenteTxt()}`));
    c.append(tablaValores(['Nivel', 'Cota (m)', 'Barlovento (kN/m²)', 'Sotavento (kN/m²)', 'Wi (t)'], d.alt.map(x => [x.nivel, x.z, x.pBarlo, x.pSota, x.F]), [0, 2, 3, 3, 2]));
  },
  nombreCentro: () => (estado.sub.viento === 'Túnel 2D' ? `Túnel de viento 2D · viento ${estado.dir}` : estado.sub.viento === 'Túnel 3D' ? `Túnel de viento 3D · viento ${estado.dir}` : `Alzado · viento ${estado.dir}`),
  estado: () => (estado.calculo.res?.mnyq.H61 > 0 ? 'completa' : 'pendiente'),
};

// ------------------------------------------------------------------ 03 Fuerzas
const fuerzas: Etapa = {
  id: 'fuerzas', nro: '03', nombre: 'Fuerzas', rol: '--r-fuerzas', dependeDir: true, conFuente: true,
  icono: '<path d="M19 3v18M4 6h10M11 3l3 3-3 3M4 12h10M11 9l3 3-3 3M4 18h10M11 15l3 3-3 3"/>',
  globo: 'Fuerzas|La torre trabaja como una ménsula empotrada: en cada nivel, el corte es la suma de las fuerzas de arriba y el momento flector, su momento.',
  panel(c) {
    const d = datos();
    const m = d.R.mnyq, A = d.dir === 'A';
    c.append(h('div', { class: 'kpis' }, kpi('W, viento total', `${fmt(d.W, 1)} t`, A ? 'M,NyQ!H61' : 'suma de la cara menor', undefined, '← Viento'), kpi('hw', `${fmt(d.hw)} m`, 'altura de la resultante sobre la base'), kpi('Mv', `${fmt(d.Mv, 0)} tm`, A ? 'momento volcador · M,NyQ!J61' : 'M,NyQ!O61')));
    const cu = seccion('Fórmulas').cuerpo; c.append(cu.parentElement!);
    cu.append(
      formula('Fuerza en cada nivel', `${v('W', 'i')}${op('=')}${v('D')} · ${A ? v('E') : v('F')} · ${v('p', 'neta')}`, `M,NyQ!H${5}…  (D = altura de influencia; ${A ? 'E = ancho B' : 'F = ancho L'})`),
      formula('Viento total', `${v('W')}${op('=')}Σ ${v('W', 'i')}${op('=')}${r(d.W, 1, 't')}`, A ? 'M,NyQ!H61' : 'M,NyQ columna N'),
      formula('Corte y momento, de arriba hacia abajo', `${v('Q', 'i')}${op('=')}${v('Q', 'i−1')} + ${v('W', 'i−1')}<br>${v('M', 'i')}${op('=')}${v('M', 'i−1')} + ${v('Q', 'i')} · ${v('h', 'piso')}`, A ? 'M,NyQ columnas I y J' : 'M,NyQ columnas N y O'),
      formula('Altura de la resultante', `${v('h', 'w')}${op('=')}${v('M', 'v')} / ${v('W')}${op('=')}${n(d.Mv, 1)} / ${n(d.W, 1)}${op('=')}${r(d.hw, 2, 'm')}`, A ? 'M,NyQ!G66' : '—'),
    );
    const t = tablaValores(['Nivel', 'Cota (m)', 'Wi (t)', 'Q (t)', 'M (tm)'], d.alt.map(x => [x.nivel, x.z, x.F, x.V, x.M]), [0, 2, 2, 1, 0]);
    t.setAttribute('open', '');
    c.append(seccion('Nivel por nivel', t).el, h('p', { class: 'nota' }, fuenteTxt()));
    void m;
  },
  centro(c, tam) {
    const d = datos();
    const a = anchos(tam);
    c.append(fila(
      graficoAltura({ titulo: `Corte Q en altura · en la base ${fmt(d.alt[d.alt.length - 1]?.V ?? 0, 1)} t`, eje: 'corte Q', unidad: 't', decimales: 1, series: [{ nombre: 'corte', color: 'corte', tipo: 'linea', puntos: d.alt.map(x => ({ z: x.z, x: x.V, nivel: x.nivel })) }] }, a),
      graficoAltura({ titulo: `Momento flector M en altura · Mv = ${fmt(d.Mv, 0)} tm`, eje: 'momento M', unidad: 'tm', decimales: 0, series: [{ nombre: 'momento', color: 'carga', tipo: 'linea', puntos: d.alt.map(x => ({ z: x.z, x: x.M, nivel: x.nivel })) }] }, a),
    ));
    c.append(h('p', { class: 'nota' }, 'El corte crece en escalones (una fuerza por piso) y el momento crece cada vez más rápido hacia abajo: por eso los tabiques se verifican en PB, donde las solicitaciones son máximas.'));
  },
  nombreCentro: () => `Esfuerzos · viento ${estado.dir}`,
  estado: () => (estado.calculo.res?.mnyq.J61 > 0 ? 'completa' : 'pendiente'),
};

// ------------------------------------------------------------------ 04 Estabilidad
/** Estabilidad con una torre de perfil variable (Diseño → Perfil): los pasos 2, 4, 5 y 7 del protocolo */
function panelPerfilVariable(c: HTMLElement, d: ReturnType<typeof datos>) {
  const pr = protocoloDelCalculo(d.p, d.R, d.asig.piezas, d.asig.filaNivel, d.p.hormigon || 'H30', d.dir, estado.calculo.cirsoc?.exo?.[d.dir]);
  const conExo = !!estado.calculo.cirsoc?.exo?.[d.dir];
  const s = seccion(`Perfil variable · viento ${d.dir}`);
  const inclinadas = pr.niveles.some(x => Math.abs(x.beta) > 1e-4);
  const okT = pr.theta <= 0.1, malT = pr.theta >= 0.25;
  s.cuerpo.append(
    h('p', { class: 'nota' }, 'La torre no es un prisma: los niveles cambian de medida o se corren. La planilla ya usa el B, el peso y el J de cada nivel; esto suma lo que le falta: la fachada inclinada, el peso corrido, el viento excéntrico y el efecto P-Δ (el peso de la torre empujando cuando el viento la corre).'),
    h('div', { class: 'kpis' },
      kpi('Índice θ (P-Δ)', fmt(pr.theta, 3), okT ? '≤ 0,10 · se desprecia' : malT ? '≥ 0,25 · demasiado flexible' : 'entre 0,10 y 0,25 · se suma', colorEstado(okT ? true : malT ? false : null)),
      kpi('Momento total en PB', `${fmt(pr.Mtotal, 0)} tm`, `${pr.aumento >= 0 ? '+' : ''}${fmt(pr.aumento * 100, 0)} % sobre el Mv en PB = ${fmt(pr.Mv, 0)} tm`, colorEstado(pr.aumento < 0.1 ? true : null))),
  );
  s.cuerpo.append(
    ...(inclinadas ? [formula('2 · Fachada inclinada: el viento empuja normal a la fachada', `${v('W', 'h')}${op('=')}Σ ${v('W')} · cos ${v('β')}${op('=')}${r(pr.Wh, 1, 't')}  ·  ${v('W', 'v')}${op('=')}Σ ${v('W')} · sen ${v('β')}${op('=')}${r(pr.Wv, 1, 't')}`, `de W = ${fmt(pr.W, 1)} t; Wv > 0 empuja hacia abajo (alivia el vuelco), Wv < 0 levanta`)] : []),
    formula('4 · Peso corrido: cada nivel pesa donde está', `${v('M', 'G')}${op('=')}Σ ${v('P', 'i')} · ${v('e', 'i')}${op('=')}${r(pr.MG, 0, 'tm')}`, 'P = 0,7 t/m² · B · L · pisos; e = corrimiento del nivel en el sentido del viento'),
    formula('5 · Viento excéntrico: torsor que se suma', `${v('M', 't')}${op('=')}Σ ${v('W', 'i')} · ${v('c', 'i')}${op('=')}${r(pr.MtExtra, 1, 'tm')}`, 'c = corrimiento del nivel a lo ancho (la planilla ya suma Q · e)'),
    formula('7 · P-Δ: el peso sobre la torre deformada', `${v('θ')}${op('=')}Σ ${v('P', 'i')} · ${v('δ', 'i')} / ${v('M', 'v')}${op('=')}${n(pr.MPD1, 1)} / ${n(pr.Mv, 0)}${op('=')}${r(pr.theta, 3)}  ·  ${v('M', 'PΔ')}${op('=')}${n(pr.MPD1, 1)} / (1 − ${n(pr.theta, 3)})${op('=')}${r(pr.MPD, 1, 'tm')}`, conExo ? 'δ = el corrimiento de la torre con el exoesqueleto (etapa 08), llevado al viento de esta etapa' : 'δ = la deformada de la etapa Rigidez (con el J de cada nivel)', okT ? 'verifica' : malT ? 'no verifica' : undefined),
    // con exoesqueleto y el método Planilla o Guía, el P-Δ no lo cuenta: se dice por qué (y cómo verlo con el exo)
    ...(estado.proyecto.exo && !exoEnElCalculo() ? [h('p', { class: 'nota aviso' }, `La torre tiene exoesqueleto, pero con el método ${({ guia: 'Guía', combinado: 'Combinado' } as Record<string, string>)[estado.config.metodo] ?? 'Planilla'} el P-Δ usa la deformada de los tabiques solos: la planilla y la guía de la cátedra no cuentan el exo, y la app tampoco en esos métodos (pedido del curso). Por eso θ sale más alto que en la torre real. Con el método CIRSOC o FEM, δ es el corrimiento de la torre con el exo (etapa 08) y θ baja.`)] : []),
  );
  const t = tablaValores(['Nivel', 'z (m)', 'ancho (m)', 'e (m)', 'c (m)', 'β (°)', 'P (t)', 'W (t)', 'δ (mm)'],
    [...pr.niveles].reverse().map(x => [x.nivel, x.z, x.ancho, x.e, x.c, (x.beta * 180) / Math.PI, x.P, x.W, x.delta * 1000]), [0, 1, 2, 2, 2, 1, 0, 2, 1]);
  s.cuerpo.append(t);
  c.append(s.el);
}
const estabilidad: Etapa = {
  id: 'estabilidad', nro: '04', nombre: 'Estabilidad', rol: '--r-estabilidad', dependeDir: true, conFuente: true,
  icono: '<path d="M10 3h7v14h-7zM4 21h19M13.5 17l-4 4M13.5 17l4 4"/>',
  globo: 'Estabilidad|La torre no vuelca si el momento estabilizante del peso es al menos 1,5 veces el del viento y si la resultante de W y G cae en el tercio medio de la base.',
  panel(c) {
    const d = datos();
    const m = d.R.mnyq, b1 = d.p.fundacion.b1, a1 = d.p.fundacion.a1;
    const fg = calcFunicular(d.p, m, d.asig.filaNivel, d.dir);
    const vuelco = m.L99, okV = vuelco >= 1.5, okE = fg.verifica;
    c.append(h('div', { class: 'kpis' },
      kpi('Vuelco Me / Mv', fmt(vuelco, 2), okV ? '≥ 1,5 · verifica' : '< 1,5 · no verifica', colorEstado(okV)),
      kpi(`e, viento ${d.dir}`, `${fmt(fg.e, 2)} m`, `${okE ? '≤' : '>'} b/6 = ${fmt(fg.tercio, 2)} m`, colorEstado(okE)),
      ((sc = sueloDelMetodo()) => { const pe = sc?.su.dirs.find(x => x.dir === d.dir)?.peor;
        return sc && pe ? kpi('Suelo, σ máx.', pe.vuelca ? 'sale' : `${fmt(pe.sMax, 2)} kg/cm²`, `${pe.nombre} · σt adm = ${fmt(sc.su.sigmaAdm, 2)} kg/cm² (CIRSOC)`, colorEstado(!pe.vuelca && pe.sMax <= sc.su.sigmaAdm))
          : kpi('Suelo, σ máx.', `${fmt(Math.abs(m.N89), 2)} kg/cm²`, 'compresión, contra la del estudio de suelos'); })(),
    ));
    const cu = seccion('Fórmulas').cuerpo; c.append(cu.parentElement!);
    cu.append(
      formula('Peso sin sobrecarga (0,7 t/m² por planta)', `${v('P')}${op('=')}Σ 0,7 · ${v('E')} · ${v('F')}${op('=')}${r(m.M61, 0, 't')}`, 'M,NyQ!M61'),
      formula('Momento estabilizante', `${v('M', 'e')}${op('=')}${v('P')} · ${v('b')}<sub>1</sub> / 2${op('=')}${n(m.M61, 0)} · ${n(b1, 2)} / 2${op('=')}${r(m.K99, 0, 'tm')}`, 'M,NyQ!K99'),
      formula('Vuelco', `${v('M', 'e')} / ${v('M', 'v')}${op('=')}${n(m.K99, 0)} / ${n(m.J61, 0)}${op('=')}${r(vuelco, 2)}${op(okV ? '≥' : '<')}1,5`, 'M,NyQ!L99', okV ? 'verifica' : 'no verifica'),
      formula(`Excentricidad, viento ${d.dir}`, `${v('e')}${op('=')}${v('M', 'v')} / ${v('P')}${op('=')}${n(fg.Mv, 0)} / ${n(fg.G, 0)}${op('=')}${r(fg.e, 2, 'm')}${op(okE ? '≤' : '>')}${v('b')}/6${op('=')}${r(fg.tercio, 2, 'm')}`, d.dir === 'A' ? 'M,NyQ!M99 y N99' : `con a1 = ${fmt(a1, 2)} m (la planilla no verifica el viento B)`, okE ? 'verifica' : 'no verifica'),
      formula('Tensión en el suelo (con sobrecarga, 0,9 t/m²)', `${v('σ')}${op('=')}−${v('N')}/${v('F')} ± ${v('M', 'v')}/${v('W')}${op('=')}${n(m.N86, 2)} ∓ ${n(Math.abs(m.N87), 2)}${op('=')}${r(m.N89, 2, 'kg/cm²')}`, 'M,NyQ!N89 (máx.) · N90 (mín., sin sobrecarga)'),
    );
    if (esPerfilVariable(d.p) && d.asig.piezas.length) panelPerfilVariable(c, d);
    c.append(seccion('Controles', tablaControles(grupoControles(['Estabilidad', 'Funicular']))).el, h('p', { class: 'nota' }, fuenteTxt()));
  },
  centro(c, tam) {
    const d = datos();
    const m = d.R.mnyq;
    const fg = calcFunicular(d.p, m, d.asig.filaNivel, d.dir);
    const perfil = d.p.niveles.map((x, j) => ({ z: x.cota, lado: d.dir === 'A' ? m.F[d.asig.filaNivel[j]] : m.E[d.asig.filaNivel[j]] })).filter(x => isFinite(x.lado));
    const cons = poligonoFunicular(d.alt.map(x => ({ z: x.z, F: x.F, nivel: x.nivel })));
    const a = anchos(tam);
    const f1 = h('figure', { class: 'diagrama' }, h('figcaption', {}, '1 · Polígono funicular del viento: dónde actúa W'), dibujoPoligono(cons, fg.zBase, { ancho: a.ancho, alto: Math.min(a.alto + 60, 560) }),
      h('p', { class: 'nota' }, `Las fuerzas de cada piso se ponen una tras otra en el polígono de fuerzas; con un polo O se trazan los rayos y, en el alzado, un lado paralelo a cada rayo entre dos fuerzas seguidas. Los lados extremos se cortan sobre la resultante: hw = ${fmt(cons.zR - fg.zBase)} m (planilla G66: ${fmt(fg.hw)} m).`));
    const f2 = h('figure', { class: 'diagrama' }, h('figcaption', {}, '2 · Suma de W y G: la resultante corta la base'), dibujoGuia(fg, perfil, { ancho: a.ancho, alto: Math.min(a.alto + 60, 560) }),
      h('p', { class: `nota estado ${fg.verifica ? 'verifica' : 'no-verifica'}` }, fg.verifica ? `Verifica: corta la base a ${fmt(fg.e)} m del eje, dentro del tercio medio (±${fmt(fg.tercio)} m).` : `No verifica: corta la base a ${fmt(fg.e)} m del eje, fuera del tercio medio (±${fmt(fg.tercio)} m).`));
    c.append(fila(f1, f2));
    { const sc = sueloDelMetodo(); if (sc) c.append(graficoSuelo(sc.su, d.dir, sc.b, { ancho: Math.min(tam.ancho ?? 700, 900) })); }
    const fuera = fg.puntos.filter(x => !x.dentro);
    c.append(masDetalle('la línea de presiones piso a piso', h('figure', { class: 'diagrama' }, h('figcaption', {}, '3 · Línea de presiones piso a piso'), dibujoPresiones(fg, { ancho: Math.min(tam.ancho ?? 600, 760), alto: 360 }),
      h('p', { class: 'nota' }, `En cada nivel, la resultante de todo lo que está arriba corta el nivel a e = M / N del eje. La banda verde es el núcleo central de la planta (lado / 6): es una referencia, porque la planta no es maciza. ${fuera.length ? `Fuera: ${fuera.map(x => x.nivel).join(', ')}.` : 'Todos los niveles quedan dentro.'}`))));
  },
  nombreCentro: () => `Funicular · viento ${estado.dir}`,
  estado: () => peor(grupoControles(['Estabilidad', 'Funicular']).filter(c => c.estado !== 'informativo')),
};

// ------------------------------------------------------------------ 05 Rigidez
/** cuadro «Rigidez relativa en planta» (como el 4.4 de la guía): núcleos y tubos arriba, con su alma y sus alas */
function tablaRigidezRelativa(p: Proyecto, asig: Asignacion, dir: 'A' | 'B', Jde: (x: Asignacion['piezas'][number]) => number): HTMLElement {
  const q = cuadroRigidez(p, asig, dir, Jde);
  const t = h('table', { class: 'tabla rigidez-relativa' });
  t.append(h('thead', {}, h('tr', {}, h('th', {}, 'Elemento'), h('th', { colspan: '2' }, 'Jxx (m⁴)'), h('th', {}, 'Rigidez relativa'), h('th', {}, 'Rigidez relativa (%)'))));
  const tb = h('tbody'), num = (x: number, dd: number) => h('td', { class: 'n' }, fmt(x, dd));
  q.filas.forEach(x => {
    if (x.alma !== undefined && x.alas !== undefined) {
      tb.append(h('tr', { class: 'nucleo' }, h('th', { rowspan: '2', scope: 'row' }, x.nombre), h('td', { class: 'sub' }, 'Alma'), num(x.alma, 2), h('td', { class: 'n', rowspan: '2' }, fmt(x.rel, 2)), h('td', { class: 'n', rowspan: '2' }, `${fmt(x.rel * 100, 1)} %`)),
        h('tr', { class: 'nucleo' }, h('td', { class: 'sub' }, 'Alas'), num(x.alas, 2)));
    } else tb.append(h('tr', { class: x.nucleo ? 'nucleo' : '' }, h('th', { scope: 'row' }, x.nombre), h('td', { class: 'n', colspan: '2' }, fmt(x.J, 2)), num(x.rel, 2), h('td', { class: 'n' }, `${fmt(x.rel * 100, 1)} %`)));
  });
  tb.append(h('tr', { class: 'suma' }, h('th', { scope: 'row' }, 'Σ'), h('td', { class: 'n', colspan: '2' }, fmt(q.SJ, 2)), num(q.SJ > 0 ? 1 : 0, 2), h('td', { class: 'n' }, q.SJ > 0 ? '100 %' : '—')));
  t.append(tb);
  const nota = h('p', { class: 'nota' }, `Viento ${dir}. Arriba, los núcleos y tubos (Jxx partido en lo que pone el alma, paralela al viento, y lo que ponen las alas, con Steiner al baricentro de la pieza). No entran las piezas fuera del cálculo${q.chicas.n ? ` ni ${q.chicas.n === 1 ? 'una pieza' : `${q.chicas.n} piezas`} con J < 1 m⁴ (${q.chicas.n === 1 ? 'suma' : 'suman'} ${fmt(q.chicas.J, 2)} m⁴, el ${fmt((100 * q.chicas.J) / (q.SJtodas || 1), 1)} % del ΣJ del cálculo, ${fmt(q.SJtodas, 2)} m⁴): la rigidez relativa es sobre las del cuadro` : ''}.`);
  return h('div', {}, h('div', { class: 'scroll' }, t), nota);
}
const rigidezE: Etapa = {
  id: 'rigidez', nro: '05', nombre: 'Rigidez', rol: '--r-rigidez', dependeDir: true, conFuente: true,
  icono: '<path d="M6 4h14M6 20h14M13 4v16"/>',
  globo: 'Rigidez|La suma de los J de las piezas tiene que alcanzar para que la azotea no se corra más de h/500 con el viento.',
  panel(c) {
    if (estado.config.metodo === 'fem' && estado.calculo.fem) panelRigidezFem(c);
    const d = datos();
    const rs = rigidez(d.R, d.p.hormigon || 'H30');
    const rg = rs.find(x => x.dir === d.dir)!;
    const E = moduloHormigon(d.p.hormigon || 'H30');
    const Jniv = rigidezPorNivel(d.p, d.asig.piezas, d.dir, rg.J);
    const def = deformada(d.alt, d.W, E, rg.J, z => Jniv.find(q => Math.abs(q.z - z) < 1e-6)?.J || rg.J);
    c.append(h('div', { class: 'kpis' },
      ...rs.map(x => kpi(`ΣJ viento ${x.dir}`, `${fmt(x.J, 1)} / ${fmt(x.minimos.h500, 1)}`, `m⁴ · ${x.J >= x.minimos.h500 ? 'verifica' : 'no verifica'}`, colorEstado(x.J >= x.minimos.h500))),
      deformadaAbsurda(def) ? kpi('Azotea', '—', 'ΣJ ≈ 0: sin tabiques en este sentido', colorEstado(false))
        : kpi('Azotea', `${fmt(def.dTop * 1000, 1)} mm`, `límite h/500 = ${fmt(def.limite * 1000, 1)} mm`, colorEstado(def.dTop <= def.limite)),
    ));
    const cu = seccion('Fórmulas').cuerpo; c.append(cu.parentElement!);
    cu.append(
      formula(`J mínimo (fila ${rg.hormigon}, h/500)`, `${v('J', 'mín')}${op('=')}${v('W')} · ${v('h')}² / (${v('E')}/${v('k')})${op('=')}${n(rg.W, 1)} · ${n(rg.h, 2)}² / ${n((rg.W * rg.h * rg.h) / rg.minimos.h500, 0)}${op('=')}${r(rg.minimos.h500, 2, 'm⁴')}`, `J ${d.dir === 'A' ? 'paralelos' : 'ortogonales'}, tabla de J mínimo (M37)`),
      formula(`ΣJ, viento ${d.dir}`, `Σ ${v('J', 'j')}${op('=')}${r(rg.J, 3, 'm⁴')}${op(rg.J >= rg.minimos.h500 ? '≥' : '<')}${n(rg.minimos.h500, 2)}`, `J ${d.dir === 'A' ? 'paralelos' : 'ortogonales'}!AY24`, rg.J >= rg.minimos.h500 ? 'verifica' : 'no verifica'),
      formula('Desplazamiento de la azotea (ménsula, momento real de cada nivel)', `${v('δ')}${op('=')}∬ ${v('M')}/(${v('E')}·${v('J')}) d${v('z')}${op('=')}${r(def.dTop * 1000, 1, 'mm')}${op(def.dTop <= def.limite ? '≤' : '>')}${v('h')}/500${op('=')}${r(def.limite * 1000, 1, 'mm')}`, `E = ${fmt(E / 10, 0)} kg/cm² (el de la planilla) · con carga uniforme: δ = W·h³/8EJ = ${fmt(def.dUniforme * 1000, 1)} mm`, def.dTop <= def.limite ? 'verifica' : 'no verifica'),
    );
    // método Guía: la flecha como la calcula la guía (4.2), ménsula con la carga uniforme promedio
    const fl = estado.calculo.controles.find(x => x.nombre === `Flecha de la ménsula, viento ${d.dir}`);
    if (fl && estado.fuente === 'guia') cu.append(formula('Flecha de la ménsula (guía 4.2)', `${v('f')}${op('=')}${v('q', 'v')} · ${v('h')}⁴ / (8 · ${v('E')} · ${v('J')})${op('=')}${r(fl.guia ?? NaN, 3, 'm')}${op(fl.estado === 'verifica' ? '≤' : '>')}${v('h')}/500`, fl.nota ?? '', fl.estado === 'verifica' ? 'verifica' : 'no verifica'));
    const piezasDir = d.asig.piezas.filter(x => x.dir === d.dir && x.filaHoja !== null);
    const Jp = (i: number) => (d.dir === 'A' ? d.R.jpar : d.R.jort).filas[i].AY;
    const tot = piezasDir.reduce((s, x) => s + Jp(x.filaHoja!), 0);
    c.append(seccion('Rigidez relativa en planta', tablaRigidezRelativa(d.p, d.asig, d.dir, x => (x.filaHoja !== null ? Jp(x.filaHoja) : 0))).el);
    const t = tablaValores(['Pieza', 'Molde', 'J (m⁴)', '% de ΣJ'], piezasDir.map(x => [x.nombre, x.molde, Jp(x.filaHoja!), (Jp(x.filaHoja!) / tot) * 100]), [0, 0, 3, 1]);
    t.setAttribute('open', '');
    c.append(seccion('J de cada pieza', t).el);
  },
  centro(c, tam) {
    if (estado.config.metodo === 'fem' && estado.calculo.fem) {
      centroRigidezFem(c, tam);
      const d = datos(), fr = graficoRigidezPlanta(d.p, d.asig, d.dir, undefined, { ancho: Math.min(tam.ancho ?? 640, 760) }); if (fr) c.append(fr);
      return;
    }
    const d = datos();
    const rs = rigidez(d.R, d.p.hormigon || 'H30');
    const rg = rs.find(x => x.dir === d.dir)!;
    const E = moduloHormigon(d.p.hormigon || 'H30');
    const Jniv = rigidezPorNivel(d.p, d.asig.piezas, d.dir, rg.J);
    const varia = Jniv.some(x => Math.abs(x.J - rg.J) > 1e-6 * rg.J);
    const def = deformada(d.alt, d.W, E, rg.J, z => Jniv.find(q => Math.abs(q.z - z) < 1e-6)?.J || rg.J);
    const a = anchos(tam);
    // la fila de abajo, con la altura que deja el gráfico de ΣJ (que mide unos 210 px): la etapa entra en la pantalla
    if (columnasFila > 1) a.alto = Math.max(300, Math.min(a.alto, (tam.alto ?? 520) - 290));
    c.append(graficoRigidez(rs, { ancho: Math.min(tam.ancho ?? 600, 900) }));
    const piezasDir = d.asig.piezas.filter(x => x.dir === d.dir && x.filaHoja !== null);
    const Jp = (i: number) => (d.dir === 'A' ? d.R.jpar : d.R.jort).filas[i].AY;
    c.append(fila(
      deformadaAbsurda(def) ? h('p', { class: 'nota aviso' }, textoSinRigidez(!!d.p.exo))
        : graficoAltura({ titulo: `Deformada · la azotea se corre ${fmt(def.dTop * 1000, 1)} mm (h/500 = ${fmt(def.limite * 1000, 1)} mm)`, eje: 'desplazamiento', unidad: 'mm', decimales: 1,
        series: [{ nombre: 'deformada', color: 'deformada', tipo: 'linea', puntos: def.puntos.map(x => ({ z: x.z, x: x.d * 1000, nivel: x.nivel })) }], referencias: [{ x: def.limite * 1000, texto: 'h/500' }] }, a),
      varia
        ? graficoAltura({ titulo: 'ΣJ en cada nivel (la planta cambia en altura)', eje: 'ΣJ', unidad: 'm⁴', decimales: 2, series: [{ nombre: 'ΣJ', color: 'acento', tipo: 'barras', puntos: Jniv.map(x => ({ z: x.z, x: x.J, nivel: x.nivel })) }] }, a)
        : graficoAltura({ titulo: 'Cómo se reparte ΣJ entre las piezas', eje: 'J', unidad: 'm⁴', decimales: 3, categorias: true,
          series: [{ nombre: 'J', color: 'acento', tipo: 'barras', puntos: [...piezasDir].sort((x, y) => Jp(x.filaHoja!) - Jp(y.filaHoja!)).map((x, i) => ({ z: i, x: Jp(x.filaHoja!), nivel: x.nombre })) }] }, a),
    ));
    { const fr = graficoRigidezPlanta(d.p, d.asig, d.dir, x => (x.filaHoja !== null ? Jp(x.filaHoja) : 0), { ancho: Math.min(tam.ancho ?? 640, 760) }); if (fr) c.append(fr); }
    { const fa = graficoAlaEfectiva(d.p, d.asig, d.dir, { ancho: Math.min(tam.ancho ?? 680, 760) }); if (fa) c.append(fa); }
  },
  nombreCentro: () => `Rigidez · viento ${estado.dir}`,
  estado: () => (faltanMuros() ? 'pendiente' : peor(grupoControles(['Rigidez']))),
};

// ------------------------------------------------------------------ 06 Rototraslación
const rototrasl: Etapa = {
  id: 'rototrasl', nro: '06', nombre: 'Rototrasl.', rol: '--r-rototrasl', dependeDir: true, conFuente: true,
  icono: '<rect x="4" y="5" width="18" height="14" rx="2"/><circle cx="13" cy="12" r="3.5"/>',
  globo: 'Rototraslación|Cada pieza toma viento según su J (traslación). Si el centro de rigidez no coincide con la resultante, el momento Mt = Q·e hace girar la planta y se reparte según J·a (rotación).',
  panel(c) {
    const d = datos();
    const dp = datosRotoPlano(d);
    const hoja = d.dir === 'A' ? 'Rototrasl. cara mayor' : 'Rototrasl. cara menor';
    const guia = dp.metodo === 'guia';
    const e = Math.abs(dp.Xr);
    c.append(h('div', { class: 'kpis' }, kpi('ΣJ paralelos', `${fmt(dp.SJ, 2)} m⁴`, `${hoja}!B25`, undefined, '← Rigidez'), kpi('Excentricidad e', `${fmt(e, 2)} m`, 'eje de simetría → eje de inercia'), kpi('Mt = W·e', `${fmt(Math.abs(dp.Mt), 0)} tm`, 'momento que hace girar la planta')));
    const cu = seccion('Fórmulas').cuerpo; c.append(cu.parentElement!);
    cu.append(
      formula('Eje de inercia (Varignon): resultante de los J', `${v('X', 'r')}${op('=')}Σ ${v('J', 'j')}·${v('x', 'j')} / Σ ${v('J', 'j')}${op('=')}${r(d.dir === 'A' ? dp.Xr : -dp.Xr, 2, 'm')}`, `${hoja}!J7 · el viento actúa en el eje de simetría, así que e = Xr`),
      formula('Momento de rotación', `${v('M', 't')}${op('=')}${v('W')} · ${v('e')}${op('=')}${n(dp.Q, 1)} · ${n(e, 2)}${op('=')}${r(Math.abs(dp.Mt), 1, 'tm')}`, `${hoja}!J15 (W en el nivel −1º, como la planilla)`),
      formula('Rigidez a la rotación', `Σ ${v('J', 'jt')} · ${v('a', 'j')}²${op('=')}${r(dp.SJa2, 1, 'm⁶')}`, guia ? 'paralelos (a al eje de inercia) + cada muro perpendicular con su J propio (a al eje de inercia de la otra dirección), como la guía' : `${hoja}!M51: paralelos y piezas perpendiculares (filas 31 a 50), por pieza`),
      formula('Lo que toma el tabique j (clase 5 y guía)', `${v('W', 'j')}${op('=')}${v('W')} · ${v('J', 'j')} / Σ${v('J', 'j')}${op('±')}${v('W')} · ${v('e')} · ${v('J', 'j')} · ${v('a', 'j')} / Σ${v('J', 'jt')} · ${v('a', 'j')}²`, '(+) del lado del viento: la rotación se suma · (−) del otro lado: se resta'),
    );
    // CIRSOC y FEM: los núcleos cerrados frenan el giro por sí mismos (Bredt); la Planilla y la Guía no los cuentan
    const rc = estado.calculo.cirsoc?.corr[d.dir === 'A' ? 'rotoA' : 'rotoB'];
    if (rc?.nucleos?.length) {
      const uno = rc.nucleos.length === 1, pct = (100 * (rc.SJa2Nucleos ?? 0)) / (rc.SJa2 || 1);
      cu.append(h('p', { class: 'nota' }, `Estos valores no cuentan ${uno ? 'el núcleo cerrado' : 'los núcleos cerrados'} (como la cátedra). Con ${estado.calculo.fem ? 'FEM' : 'CIRSOC'}, ${rc.nucleos.map(x => `${x.nombre} (Jt = ${fmt(x.Jt, 1)} m⁴)`).join(', ')} también ${uno ? 'frena' : 'frenan'} el giro con el corte que da vuelta por sus paredes (Bredt: Jt = 4·Am²/∮ds/t). Como G·Jt·h²/(4·E), ${uno ? 'suma' : 'suman'} ${fmt(rc.SJa2Nucleos ?? 0, 0)} m⁶: con ${estado.calculo.fem ? 'FEM' : 'CIRSOC'}, Σ J·a² = ${fmt(rc.SJa2, 0)} m⁶, ${pct >= 99.5 && pct < 100 ? 'más del 99' : fmt(pct, 0)} % por ${uno ? 'el núcleo' : 'los núcleos'}. El torsor que ${uno ? 'toma' : 'toman'} se suma al corte de sus paredes en la verificación.`));
    }
    const tabla = (filas: ElementoPlano[], perp: boolean) => {
      const t = h('table', { class: 'tabla' });
      t.append(h('thead', {}, h('tr', {}, ...(perp ? ['Muro', 'J (m⁴)', 'a (m)', 'rotación'] : ['Pieza', 'J (m⁴)', '%', 'a (m)', 'tras.', 'rot.', 'total']).map(x => h('th', {}, x)))));
      const tb = h('tbody');
      filas.forEach(x => tb.append(h('tr', {}, h('td', {}, x.nombre), ...(perp ? [[x.J, 3], [x.a, 2], [x.rot, 2]] : [[x.J, 3], [x.frac * 100, 1], [x.a, 2], [x.tras, 2], [x.rot, 2], [x.total, 2]]).map(([val, dd]) => h('td', { class: 'n' }, fmt(val, dd))))));
      t.append(tb);
      return h('div', { class: 'scroll' }, t);
    };
    c.append(seccion('Tabiques paralelos al viento (t)', tabla(dp.paralelos, false)).el);
    if (dp.perpendiculares.some(x => Math.abs(x.rot) > 1e-9) || dp.perpendiculares.length) c.append(seccion(guia ? 'Muros perpendiculares: solo rotación (t)' : 'Piezas perpendiculares: solo rotación (t)', tabla(dp.perpendiculares, true)).el);
    if (!guia) c.append(seccionParPerp(d));
    const rf = seccionRepartoFem(); if (rf) c.append(rf);
    const pf = seccionPesoFem(); if (pf) c.append(pf);
    const aviso = avisoCRCaraMenor(d);
    if (aviso) c.append(h('p', { class: 'aviso-linea' }, aviso));
    c.append(h('p', { class: 'nota' }, guia
      ? 'Valores «Guía»: cada muro perpendicular entra a la rotación con su propio J, como en el Anexo de la guía (por ejemplo, las alas de T6, que hacen un par contra el giro). Se usa este reparto para el momento de cada pieza en Flexión.'
      : (d.dir === 'A' ? d.asig.datos.rotA : d.asig.datos.rotB).par
        ? 'Valores de la planilla: las dos piezas perpendiculares elegidas entran a la rotación en las filas 28–29, con los brazos desde su punto medio; las demás no cuentan (filas 31 a 50 en 0).'
        : 'Valores de la planilla: las piezas perpendiculares entran a la rotación enteras, en su baricentro (filas 31 a 50).'));
  },
  centro(c, tam) {
    const d = datos();
    const dp = datosRotoPlano(d);
    const pasoN = Number(estado.sub.pasoRoto) || 1;
    const paso = Math.min(4, pasoN) as Paso;
    const seg = h('div', { class: 'seg chico pasos', role: 'group', 'aria-label': 'Paso' });
    (['1 · Eje de inercia', '2 · Traslación', '3 · Rotación', '4 · Rototraslación', '5 · Animada', '6 · En 3D'] as const).forEach((t, i) => {
      const b2 = h('button', { type: 'button', 'aria-pressed': String(pasoN === i + 1) }, t);
      b2.addEventListener('click', () => { estado.sub.pasoRoto = String(i + 1); estado.avisarPanel(); });
      seg.append(b2);
    });
    // rótulos de las piezas: nombre y valor, solo el valor o ninguno (se recuerda en este navegador; sirve para presentar)
    const rotulos: RotulosRoto = (() => { try { const v = localStorage.getItem('torre3d.rotulosRoto'); return v === 'valores' || v === 'ninguno' ? v : 'todos'; } catch { return 'todos'; } })();
    const segRot = h('div', { class: 'seg chico', role: 'group', 'aria-label': 'Rótulos de las piezas', 'data-globo': 'Rótulos de las piezas|Nombre y valor de cada pieza, solo el valor, o ningún rótulo (el dibujo limpio, para presentar). Pasando el mouse por una flecha se ve todo igual.' });
    ([['todos', 'Nombre y valor'], ['valores', 'Solo valor'], ['ninguno', 'Sin rótulos']] as const).forEach(([v, t]) => {
      const b2 = h('button', { type: 'button', 'aria-pressed': String(rotulos === v) }, t);
      b2.addEventListener('click', () => { try { localStorage.setItem('torre3d.rotulosRoto', v); } catch { /* sin almacenamiento */ } estado.avisarPanel(); });
      segRot.append(b2);
    });
    const textos: Record<Paso, string> = {
      1: 'Eje de inercia por el polígono funicular, como en la clase 5, con la notación de Bow. El J de cada tabique es un vector sobre el tabique (más grueso y más largo cuanto mayor es J). Los espacios entre las rectas de acción llevan letras a, b, c…, y cada J se nombra por los dos espacios que separa (ab, bc…). A la derecha, los J se ponen uno a continuación del otro (polígono de los J) y desde el polo O salen los rayos Oa, Ob, Oc… Debajo de la planta, el lado c del funicular es paralelo al rayo Oc y queda en el espacio c: tienen la misma letra y el mismo color. El primer y el último lado (punteados) se prolongan hasta cortarse en R; por R pasa la resultante ΣJ, que sube por el eje de inercia hasta el centro de rigidez CR.',
      2: 'Traslación: el viento W actúa en el eje de simetría y cada tabique toma una parte proporcional a su J: Wj = W · Jj / ΣJ. La flecha está sobre la recta de acción del tabique; su grosor es su J y su largo, la fuerza.',
      3: 'Rotación: como el eje de inercia no coincide con el eje de simetría, el viento gira la planta con Mt = W · e alrededor del CR. Cada tabique toma ± W · e · Jj · aj / ΣJt·aj² (aj: distancia al eje de inercia). Del lado del viento se suma (+) y del otro se resta (−). Los perpendiculares no toman traslación pero colaboran en la rotación.',
      4: 'Rototraslación = traslación ± rotación. En verde la parte de traslación; en violeta la de rotación, que se suma (+) o se resta (−).',
    };
    if (pasoN === 6) { centro3D(c, seg, dp); return; }
    if (pasoN === 5) {
      c.append(h('div', { class: 'fila-acciones' }, seg, segRot), h('p', { class: 'nota' }, 'La losa es rígida: se corre (traslación) y gira alrededor del CR (rotación). Cada tabique toma una fuerza proporcional a su J por lo que se movió. Los movimientos están exagerados, pero la relación entre corrimiento y giro es la del cálculo.'));
      c.append(rototraslacionAnimada(dp, { ancho: Math.min(tam.ancho ?? 640, 1000), alto: Math.max(460, Math.min(700, (tam.alto ?? 560) - 110)) }, rotulos).el);
      return;
    }
    c.append(h('div', { class: 'fila-acciones' }, seg, segRot), h('p', { class: 'nota' }, textos[paso]));
    // paso a paso de la funicular de los J: cada clic agrega un rayo y su lado (con la misma letra y color)
    const nPares = new Set(dp.paralelos.map(x => x.pos.toFixed(2))).size + 1;
    const hasta = estado.sub.funiHasta ? Math.min(nPares, Math.max(1, Number(estado.sub.funiHasta))) : undefined;
    if (paso === 1) {
      const ir = (k: number | undefined) => { estado.sub.funiHasta = k === undefined ? '' : String(k); estado.avisarPanel(); };
      const bt = (t: string, titulo: string, f: () => void, des = false) => { const b = h('button', { type: 'button', class: 'mini', title: titulo }, t) as HTMLButtonElement; b.disabled = des; b.addEventListener('click', f); return b; };
      const L = (i: number) => 'abcdefghijklmnopqrstuvwxyz'[i] ?? '?';
      c.append(h('div', { class: 'fila-acciones controles3d' },
        h('span', { class: 'nota' }, 'Construcción:'),
        bt('◀', 'Quitar el último rayo y su lado', () => ir(Math.max(1, (hasta ?? nPares) - 1)), hasta === 1),
        bt('▶ Paso a paso', 'Agregar el próximo rayo y su lado paralelo', () => ir(hasta === undefined ? 1 : Math.min(nPares, hasta + 1)), hasta === nPares),
        bt('Todo', 'Ver la construcción completa', () => ir(undefined), hasta === undefined),
        h('span', { class: 'nota' }, hasta === undefined ? 'Pasá el mouse (o tocá) un rayo o un lado: se resaltan los dos.' : `Rayo O${L(hasta - 1)} y lado ${L(hasta - 1)} (${hasta} de ${nPares})${hasta === nPares ? ': el primer y el último lado se cortan en R' : ''}`)));
    }
    const svg = dibujoRototraslacion(dp, paso, { ancho: Math.min(tam.ancho ?? 640, 1000), alto: Math.max(460, Math.min(700, (tam.alto ?? 560) - 70)) }, { hasta: paso === 1 ? hasta : undefined, rotulos });
    c.append(svg);
    const ley = h('div', { class: 'leyenda' });
    const mu = (col: string, t: string) => { const sp = h('span', {}); const i = h('i', {}); i.style.setProperty('--c', col); sp.append(i, t); return sp; };
    // los muros: oscuros los que toman este viento (almas, tubos, columnas), claros las alas y los perpendiculares
    const caja = (clase: string, t: string, globo: string) => { const sp = h('span', { 'data-globo': globo }); sp.append(h('i', { class: `caja ${clase}` }), t); return sp; };
    ley.append(caja('rt-ley-alma', `muro que toma el viento ${estado.dir} (alma)`, `Muro oscuro|Trabaja como alma en el viento ${estado.dir}: está paralelo al viento y su J entra en el reparto (traslación y rotación). También los tubos y las columnas.`),
      caja('rt-ley-ala', 'ala o muro perpendicular', `Muro claro|Ala de una pieza o muro perpendicular al viento ${estado.dir}: no toma traslación en este viento (en el otro viento puede ser alma). Los perpendiculares sí toman la parte de la rotación (paso 3).`),
      mu('var(--deformada)', paso === 1 ? 'J de cada tabique' : 'traslación'), mu('var(--corte)', 'rotación'), mu('var(--elegido)', paso === 1 ? 'eje de inercia y R' : 'eje de inercia y funicular'), mu('var(--carga)', 'viento W'));
    c.append(ley);
    if (paso >= 3) { const fb = graficoBredt(estado.dir, tam); if (fb) c.append(fb); }
  },
  nombreCentro: () => (estado.sub.pasoRoto === '6' ? `Torre 3D · rototraslación exagerada, viento ${estado.dir}` : `Planta · rototraslación, viento ${estado.dir}`),
  estado: () => (estado.calculo.asig?.piezas.length ? (grupoControles(['Reparto']).some(c => c.estado === 'no verifica') ? 'revisar' : 'completa') : 'pendiente'),
};

/**
 * Rototraslación en altura para el 3D: la deformada de la etapa Rigidez (δ en cada nivel, con el J de cada piso)
 * y el giro θ = −δ·e·ΣJ/ΣJt·a² alrededor del CR, con los mismos valores que la planta (fuente elegida).
 */
export function datosRoto3D(): Rototraslacion3D | null {
  try {
    const d = datos();
    if (!d.asig?.piezas.length) return null;
    const dp = datosRotoPlano(d);
    const rg = rigidez(d.R, d.p.hormigon || 'H30').find(x => x.dir === d.dir)!;
    const E = moduloHormigon(d.p.hormigon || 'H30');
    const Jniv = rigidezPorNivel(d.p, d.asig.piezas, d.dir, rg.J);
    const def = deformada(d.alt, d.W, E, rg.J, z => Jniv.find(q => Math.abs(q.z - z) < 1e-6)?.J || rg.J);
    // CR y giro de cada nivel: si un muro no llega arriba, los pisos de arriba giran sin él
    const k0 = dp.SJa2 > 1e-12 ? (dp.Xr * dp.SJ) / dp.SJa2 : 0;
    const cr0 = d.dir === 'A' ? { x: dp.Xr, y: dp.Yr } : { x: dp.Yr, y: -dp.Xr };
    if (deformadaAbsurda(def)) return null;
    const r = rototraslacion3D(def, d.dir, dp.Xr, dp.Yr, dp.SJ, dp.SJa2, torsionPorNivel(d.p, d.asig.piezas, d.dir, { cr: cr0, k: k0 }));
    return r.niveles.length && isFinite(r.dTop) ? r : null;
  } catch { return null; }
}

/** visor 3D grande del paso 5 de la rototraslación: se crea una vez y se vuelve a poner en el centro */
let visorRoto: HTMLElement | null = null;
function visor3DRoto(): HTMLElement {
  if (!visorRoto) {
    visorRoto = h('div', { class: 'vista3d grande' });
    const v = visorRoto;
    requestAnimationFrame(() => montar3D(v, { deformada: () => true, roto: datosRoto3D, rotulo: true, etiquetas: true }));
  }
  return visorRoto;
}

/** Paso 5: la torre en 3D con la rototraslación exagerada, la torre sin deformar y el eje del CR. */
function centro3D(c: HTMLElement, seg: HTMLElement, dp: ReturnType<typeof datosRotoPlano>) {
  const r = datosRoto3D();
  const p = estado.proyecto;
  const B = p.niveles.reduce<number>((x, n) => n.B ?? x, 20), L = p.niveles.reduce<number>((x, n) => n.L ?? x, 16);
  const auto = r ? exageracionAuto(r, B, L) : 1;
  const f = estado.roto3d.exag ?? auto;
  const gira = !!r && Math.abs(r.thTop) > 1e-12;
  const texto = !r ? 'Todavía no hay piezas para deformar la torre.'
    : `Versión exagerada de cómo se mueve la torre con el viento ${dp.dir}. Cada piso se traslada δ(z) en el sentido del viento (la deformada de la etapa Rigidez) ` +
      (gira ? `y gira alrededor del CR (eje naranja) un ángulo θ(z) = δ(z) · e · ΣJ / ΣJt·a², en sentido ${r.thTop < 0 ? 'horario' : 'antihorario'} visto desde arriba. Así cada tabique se corre δ·(1 ± e·ΣJ·a/ΣJt·a²): los del lado del viento más (+) y los del otro lado menos (−), como en el reparto de la rototraslación.`
        : 'y no gira: el eje de inercia coincide con el eje de simetría, la planta solo se traslada.') +
      (r.niveles.some(n => Math.hypot(n.cr.x - r.cr.x, n.cr.y - r.cr.y) > 1e-3) ? ' Hay tabiques que no llegan a la azotea: arriba de donde terminan, el CR se corre (el eje naranja se quiebra) y el giro deja de crecer como abajo, porque esos pisos giran con los tabiques que tienen.' : '') +
      ' En trazos, la torre sin deformar. El giro se exagera aparte (× extra) para que se vea el revirado; el recuadro da los valores reales.';
  // controles: exageración de la traslación y extra del giro (escala logarítmica alrededor del valor automático)
  const deslizador = (nombre: string, actual: number, auto2: number, poner: (x: number | null) => void, globo: string) => {
    const inp = h('input', { type: 'range', min: '0', max: '1', step: '0.01', 'aria-label': nombre }) as HTMLInputElement;
    const desde = (x: number) => Number((auto2 * 10 ** (x * 2 - 1)).toPrecision(2));
    inp.value = String((Math.log10(actual / auto2) + 1) / 2);
    const val = h('span', { class: 'mono' }, `× ${fmt(actual, 0)}`);
    inp.addEventListener('input', () => { val.textContent = `× ${fmt(desde(Number(inp.value)), 0)}`; });
    inp.addEventListener('change', () => { poner(Math.max(1, desde(Number(inp.value)))); estado.avisarPanel(); });
    return h('label', { class: 'campo-linea', 'data-globo': globo }, `${nombre} `, inp, val);
  };
  const giroAuto = r ? giroExtraAuto(r, f) : 1;
  const kg = estado.roto3d.giro ?? giroAuto;
  const bAuto = h('button', { type: 'button', class: 'mini' }, 'automáticas');
  bAuto.addEventListener('click', () => { estado.roto3d.exag = null; estado.roto3d.giro = null; estado.avisarPanel(); });
  // tensiones de las fibras (la peor de cada piso de cada muro) pintadas sobre la torre deformada
  const chipTensiones = () => {
    const b = h('button', { type: 'button', class: 'chip-capa', 'aria-pressed': String(!!estado.capas.tensiones), title: 'Pinta cada piso de cada muro con la tensión de su peor fibra (compresión en azul, tracción en rojo) sobre la torre deformada' }, h('i', {}), 'Tensiones σ');
    (b.firstChild as HTMLElement).style.setProperty('--c', 'var(--compresion, #378add)');
    b.addEventListener('click', () => { estado.capas.tensiones = !estado.capas.tensiones; try { localStorage.setItem('torre3d.tensiones3d', estado.capas.tensiones ? '1' : '0'); } catch { /* sin almacenamiento */ } estado.avisarPanel(); });
    return b;
  };
  const chipT = (t: string, col: string, k: 'original' | 'animar' | 'rotulos', redibujar: boolean) => {
    const b = h('button', { type: 'button', class: 'chip-capa', 'aria-pressed': String(estado.roto3d[k]) }, h('i', {}), t);
    (b.firstChild as HTMLElement).style.setProperty('--c', col);
    b.addEventListener('click', () => { estado.roto3d[k] = !estado.roto3d[k]; b.setAttribute('aria-pressed', String(estado.roto3d[k])); if (redibujar) estado.avisarPanel(); });
    return b;
  };
  c.append(h('div', { class: 'fila-acciones' }, seg), h('p', { class: 'nota' }, texto),
    h('div', { class: 'fila-acciones controles3d' },
      deslizador('Traslación', f, auto, x => { estado.roto3d.exag = x; }, 'Exageración de la traslación|Multiplica el corrimiento δ de cada piso para que se vea. Los números del recuadro son los reales.'),
      ...(gira ? [deslizador('Giro extra', kg, giroAuto, x => { estado.roto3d.giro = x; }, 'Giro exagerado aparte|El giro es mucho más chico que la traslación; se multiplica además por este número para que el revirado se vea. El sentido y la forma son los reales.')] : []),
      bAuto, chipT('Rótulos y cotas', 'var(--ink)', 'rotulos', true), chipT('Torre sin deformar', 'var(--ink2)', 'original', true), chipT('Animar ráfaga', 'var(--carga)', 'animar', false), chipTensiones()));
  c.append(visor3DRoto());
  if (r) {
    const ley = h('div', { class: 'leyenda' });
    const mu = (col: string, t: string) => { const sp = h('span', {}); const i = h('i', {}); i.style.setProperty('--c', col); sp.append(i, t); return sp; };
    ley.append(mu('var(--elegido)', 'eje vertical por el CR (se traslada, no gira)'), mu('var(--corte)', 'giro de la azotea'), mu('var(--carga)', 'viento W'), mu('var(--ink2)', 'torre sin deformar'));
    c.append(ley);
  }
}

/** Datos de la rototraslación en planta (paralelos y perpendiculares) desde la hoja de rototraslación. */
export function datosRotoPlanoActual() { return datosRotoPlano(datos()); }
/**
 * «Dos tabiques perpendiculares» (filas 28–29 de la hoja del viento): cuando dos muros perpendiculares al viento están
 * cerca uno del otro trabajan juntos contra el giro. Se eligen las dos piezas del otro viento; la planilla mide sus
 * brazos desde el punto medio entre las dos (J28) y deja el bloque general (filas 31–50) en 0.
 */
const parAMedias: Partial<Record<'A' | 'B', [string, string]>> = {};
function seccionParPerp(d: ReturnType<typeof datos>): HTMLElement {
  const p = estado.proyecto, dir = d.dir as 'A' | 'B', otra = dir === 'A' ? 'B' : 'A';
  const hoja = dir === 'A' ? 'Rototrasl. cara mayor' : 'Rototrasl. cara menor';
  const cand = d.asig.piezas.filter(z => z.dir === otra && z.filaHoja !== null).map(z => z.nombre);
  const actual = p.parPerp?.[dir] ?? null;
  const usado = !!(dir === 'A' ? d.asig.datos.rotA : d.asig.datos.rotB).par;
  const cuerpo = h('div', { class: 'par-perp' });
  const sel = (k: 0 | 1) => {
    const s = h('select', { 'aria-label': `Tabique ${k + 1}` }) as HTMLSelectElement;
    s.append(new Option('—', ''), ...cand.map(n => new Option(n, n)));
    s.value = (actual ?? parAMedias[dir])?.[k] ?? '';
    s.addEventListener('change', () => {
      const otro = (cuerpo.querySelectorAll('select')[k ? 0 : 1] as HTMLSelectElement).value;
      const par = [k ? otro : s.value, k ? s.value : otro] as [string, string];
      // con uno solo elegido, se espera al otro sin cambiar el proyecto
      if (!(par[0] && par[1] && par[0] !== par[1])) { parAMedias[dir] = par; if (!actual) return; }
      else delete parAMedias[dir];
      estado.cambiar(pp => {
        pp.parPerp = { ...(pp.parPerp ?? {}) };
        if (par[0] && par[1] && par[0] !== par[1]) pp.parPerp[dir] = par; else delete pp.parPerp[dir];
        if (!pp.parPerp.A && !pp.parPerp.B) delete pp.parPerp;
      });
    });
    return s;
  };
  const quitar = h('button', { type: 'button', class: 'mini' }, 'Usar el bloque general');
  quitar.addEventListener('click', () => { delete parAMedias[dir]; }, true);
  quitar.addEventListener('click', () => estado.cambiar(pp => { if (pp.parPerp) { delete pp.parPerp[dir]; if (!pp.parPerp.A && !pp.parPerp.B) delete pp.parPerp; } }));
  cuerpo.append(h('div', { class: 'fila-acciones' }, sel(0), sel(1), ...(actual ? [quitar] : [])),
    h('p', { class: 'nota' }, usado
      ? `En uso: ${actual!.join(' y ')} van en las filas 28–29 de «${hoja}», con los brazos desde su punto medio (J28 = ${fmt(d.R[dir === 'A' ? 'rotA' : 'rotB'].J28, 2)} m). El bloque general (filas 31 a 50) queda en 0: al exportar, B31:B50 se escriben en 0 en esta hoja (son vínculos a la otra hoja J; es la única fórmula que se reemplaza).`
      : `Cuando dos muros perpendiculares al viento están cerca uno del otro trabajan juntos y se oponen mejor a la rotación: elegí las dos piezas y la planilla usa las filas 28–29 («USAR SOLAMENTE PARA DOS TABIQUES»), con los brazos desde su punto medio, en vez del bloque general (filas 31 a 50).`),
    ...(cand.length < 2 ? [h('p', { class: 'nota' }, `Hacen falta al menos dos piezas en el viento ${otra}.`)] : []));
  return seccion('Dos tabiques perpendiculares (filas 28–29)', cuerpo).el;
}
/**
 * Planilla anterior, viento B: B51 e I51 de «Rototrasl. cara menor» suman solo hasta la fila 38, así que las piezas 9
 * a 20 del viento A no cuentan para el CR. Devuelve el aviso (o null si no cambia nada o no corresponde).
 */
function avisoCRCaraMenor(d: ReturnType<typeof datos>): string | null {
  if (d.dir !== 'B' || estado.fuente === 'guia' || !d.R.rotBReal) return null;
  const pl = d.R.rotB, re = d.R.rotBReal;
  if (!(Math.abs(pl.J38 - re.J38) > 1e-3) && !(Math.abs(pl.M51 - re.M51) > 1e-6 * Math.max(1, re.M51))) return null;
  const fuera = d.asig.piezas.filter(z => z.dir === 'A' && z.filaHoja !== null && z.filaHoja >= 8 && z.filaHoja < 20 && Math.abs(pl.B[pl.oO + z.filaHoja]) > 1e-6).map(z => z.nombre);
  let txt = `La planilla anterior suma ΣJ y ΣJ·x de las piezas perpendiculares solo hasta la fila 38 («Rototrasl. cara menor»!B51 e I51)${fuera.length ? `: ${fuera.length === 1 ? 'queda afuera' : 'quedan afuera'} ${fuera.join(', ')}` : ''}. Su CR queda a ${fmt(pl.J38, 2)} m y el real a ${fmt(re.J38, 2)} m; el dibujo y el 3D usan el real.`;
  if (Math.abs(re.J15) > 1e-9) {
    // cuánto cambia la rotación de cada pieza (paralelas y perpendiculares)
    let peor = { dif: 0, nombre: '', pl: 0, re: 0 };
    d.asig.piezas.filter(z => z.filaHoja !== null && z.filaHoja < 20).forEach(z => {
      const i = (z.dir === 'B' ? 0 : pl.oO) + z.filaHoja!;
      const a = pl.N[i], b = re.N[i];
      if (isFinite(a) && isFinite(b) && Math.abs(a - b) > peor.dif) peor = { dif: Math.abs(a - b), nombre: z.nombre, pl: a, re: b };
    });
    if (peor.dif > 0.005) txt += ` Como la planta gira, la rotación cambia: la que más, ${peor.nombre}, ${fmt(peor.pl, 2)} t en la planilla contra ${fmt(peor.re, 2)} t con el CR real (ΣJt·a² ${fmt(pl.M51, 1)} contra ${fmt(re.M51, 1)}).`;
  } else txt += ' En este viento la planta no gira (e = 0), así que las fuerzas no cambian.';
  return txt + ' Con «Planilla 2025» o «Guía» sale bien.';
}
function datosRotoPlano(d: ReturnType<typeof datos>): DatosRotoPlano & { SJ: number; SJa2: number; metodo: 'guia' | 'planilla'; YrPlanilla?: number } {
  const A = d.dir === 'A';
  const porId = new Map(d.p.muros.map(m => [m.id, m]));
  const B = d.p.niveles.slice(0, d.iPB + 1).reduce<number | null>((x, y) => y.B ?? x, null) ?? 20;
  const L = d.p.niveles.slice(0, d.iPB + 1).reduce<number | null>((x, y) => y.L ?? x, null) ?? 16;
  // marco del viento: el viento sube; en el viento B la planta se gira 90° (transversal t = −y, sentido s = x)
  const t = (pos: number) => (A ? pos : -pos);
  const muros = (ids: string[]) => ids.map(id => porId.get(id)!).filter(Boolean);
  const base = { dir: d.dir, T: A ? B : L, S: A ? L : B, muros: d.p.muros.filter(m => m.llega && !m.gira?.tramos.length), papeles: d.asig.papeles };
  const rg = estado.fuente === 'guia' ? (A ? d.corr.rotoA : d.corr.rotoB) : undefined;
  if (rg) {
    return {
      ...base, metodo: 'guia', Xr: t(rg.Xr), Yr: rg.Sr, Q: rg.Q, Mt: rg.Mt, SJ: rg.SJ, SJa2: rg.SJa2,
      paralelos: rg.paralelos.map(x => ({ nombre: x.nombre, pos: t(x.pos), J: x.J, frac: x.frac, tras: x.tras, rot: x.rot, total: x.tras + x.rot, a: x.a, muros: muros(x.muros) })),
      perpendiculares: rg.perpendiculares.map(x => ({ nombre: x.nombre, pos: x.pos, tc: x.posT === undefined ? undefined : t(x.posT), J: x.J, frac: 0, tras: 0, rot: x.rot, total: x.rot, a: x.a, muros: muros(x.muros) })),
    };
  }
  // la planilla: piezas paralelas (filas 5 a 24) y perpendiculares (filas 31 a 50), por pieza
  const rot = A ? d.R.rotA : d.R.rotB;
  const H = A ? d.asig.datos.rotA.H : d.asig.datos.rotB.H;
  // con el par de dos tabiques (filas 28–29), las perpendiculares son solo esas dos, en las filas del atajo
  const dos = (A ? d.asig.datos.rotA : d.asig.datos.rotB).par ?? null, s0 = rot.nP + 3;
  const elem = (otra: boolean) => d.asig.piezas.filter(pz => (otra ? pz.dir !== d.dir : pz.dir === d.dir) && pz.filaHoja !== null && (!otra || !dos || dos.includes(pz.filaHoja!))).map(pz => {
    const i = otra ? (dos ? s0 + dos.indexOf(pz.filaHoja!) : rot.oO + pz.filaHoja!) : pz.filaHoja!;
    const rotF = isFinite(rot.N[i]) ? rot.N[i] : 0, tras = otra ? 0 : rot.E[i];
    return { nombre: pz.nombre, pos: otra ? (H[i] ?? 0) : t(H[i] ?? 0), J: rot.B[i], frac: otra ? 0 : rot.C[i], tras, rot: rotF, total: tras + rotF, a: rot.K[i], muros: muros(pz.muros) } as ElementoPlano;
  });
  // planilla anterior, viento B: su CR (J38) no cuenta las piezas 9 a 20 del viento A; el dibujo y el 3D usan el real
  const real = !A && d.R.rotBReal ? d.R.rotBReal : null;
  return { ...base, metodo: 'planilla', Xr: t(rot.J7), Yr: dos ? rot.J28 : (real ?? rot).J38 ?? 0, YrPlanilla: dos ? rot.J28 : rot.J38 ?? 0, Q: rot.D5, Mt: rot.J15, SJ: rot.B25, SJa2: rot.M51, paralelos: elem(false), perpendiculares: elem(true) };
}

// ------------------------------------------------------------------ 07 Flexión
function verifsPB() {
  const d = datos();
  return verificarDireccion(d.p, d.asig.piezas, d.corr, d.asig.filaNivel, d.dir, TENSION_ADM(d.p.hormigon || 'H30'));
}
/** fibras piso a piso de todas las piezas del viento (las mismas cuentas de PB, en la base de cada piso) */
function fibras() {
  const d = datos();
  return fibrasDireccion(d.p, d.asig.piezas, d.corr, d.asig.filaNivel, d.dir, TENSION_ADM(d.p.hormigon || 'H30'), momentoTabiques(d.dir));
}
/** cota del nivel que se verifica (PB si no se eligió otro o si ya no existe) */
function zFlex(): number {
  const z = estado.nivelFlex, alt = datosAlturaDe(estado.proyecto);
  return z !== null && alt.cotasSobrePB.concat(alt.zPB).some(c => Math.abs(c - z) < 1e-6) && z < alt.zTop - 1e-6 ? z : alt.zPB;
}
/** verificación de cada pieza en el nivel elegido */
function verifs() {
  const z = zFlex();
  if (Math.abs(z - datosAlturaDe(estado.proyecto).zPB) < 1e-6 && !momentoTabiques(estado.dir)) return verifsPB();
  return fibras().map(f => f.niveles.find(nv => Math.abs(nv.z - z) < 1e-6)?.v).filter((x): x is NonNullable<typeof x> => !!x);
}
const flexion: Etapa = {
  id: 'flexion', nro: '07', nombre: 'Flexión', rol: '--r-flexion', dependeDir: true,
  icono: '<path d="M6 4v16M6 4l14 16H6"/>',
  globo: 'Flexocompresión|Cada muro se verifica en PB con σ = −N/F ± M/W: sin sobrecarga para ver si tracciona (y cuánta armadura lleva), con sobrecarga para la compresión máxima del hormigón.',
  panel(c) {
    if (usaCirsoc201()) { panelFlexCirsoc(c); return; }
    const d = datos();
    const adm = TENSION_ADM(d.p.hormigon || 'H30');
    const vs = verifs();
    if (!vs.length) { c.append(h('p', { class: 'nota' }, 'No hay piezas en este viento.')); return; }
    const elegida = vs.find(x => x.nombre === estado.piezaFlex) ?? vs[0];
    const z = zFlex(), altP = datosAlturaDe(d.p), enPB = Math.abs(z - altP.zPB) < 1e-6;
    const nomNivel = d.p.niveles.find(nv => Math.abs(nv.cota - z) < 1e-6)?.nombre ?? 'PB';
    // nivel que se verifica: PB (la guía) o la base de cualquier piso de arriba
    const sel = h('select', { 'aria-label': 'Nivel que se verifica' }) as HTMLSelectElement;
    [...d.p.niveles].filter(nv => nv.cota >= altP.zPB - 1e-6 && nv.cota < altP.zTop - 1e-6).sort((a, b) => a.cota - b.cota).forEach(nv => {
      const o = h('option', { value: String(nv.cota) }, `${nv.nombre} · ${fmt(nv.cota, 2)} m${Math.abs(nv.cota - altP.zPB) < 1e-6 ? ' (la guía)' : ''}`) as HTMLOptionElement;
      if (Math.abs(nv.cota - z) < 1e-6) o.selected = true;
      sel.append(o);
    });
    sel.addEventListener('change', () => { estado.nivelFlex = Number(sel.value); estado.avisarPanel(); });
    c.append(h('label', { class: 'campo-nivel-flex' }, 'Verificar en la base del piso sobre ', sel));
    if (d.p.exo && exoEnElCalculo()) {
      const cb = h('input', { type: 'checkbox' }) as HTMLInputElement; cb.checked = estado.flexConExo;
      cb.addEventListener('change', () => { estado.flexConExo = cb.checked; estado.avisarPanel(); });
      const Mx = momentoTabiques(d.dir);
      c.append(h('label', { class: 'campo-linea' }, cb, ' Con el exoesqueleto: los tabiques con el momento que les queda (etapa 08)'),
        h('p', { class: 'nota' }, Mx ? `Con exo, el momento de los tabiques en PB es ${fmt(Mx(altP.zPB), 1)} tm (sin exo, ${fmt(d.p.niveles.length ? (d.dir === 'A' ? d.corr.guia.mnyq.J : d.corr.guia.mnyq.O)[d.filaPB] : 0, 1)} tm). Cada pieza toma su fracción de la rototraslación. Sin la marca, las cuentas son las de la planilla del curso (sin exo).` : 'Sin la marca: las cuentas de la planilla del curso, sin el exoesqueleto.'));
    }
    if (!enPB) c.append(h('p', { class: 'nota' }, `Fibras en ${nomNivel}: el mismo σ = −N/F ± M/W de PB, con el momento de ${nomNivel} (M,NyQ, la misma fracción de la pieza), lo que pesa de ${nomNivel} para arriba y la sección del muro justo encima de la losa. Los controles de la etapa siguen siendo los de PB.`));
    c.append(h('p', { class: 'nota' }, `Como la guía (sección 5), ${enPB ? 'en PB y ' : ''}muro por muro. Valores «Guía» (momento de cada pieza en ${nomNivel}). Límite de compresión: σbk = ${adm} kg/cm² (${d.p.hormigon}), como la guía.`));
    const t = h('table', { class: 'tabla' });
    t.append(h('thead', {}, h('tr', {}, ...['Pieza', 'tracción', 'compresión', ''].map(x => h('th', {}, x)))));
    const tb = h('tbody');
    vs.forEach(x => {
      const e: EstadoChip = !x.verifica ? 'no verifica' : x.traccion > 0 ? 'revisar' : 'verifica';
      const tr = h('tr', { tabindex: '0', class: x === elegida ? 'sel' : '' }, h('td', {}, x.nombre), h('td', { class: 'n' }, fmt(x.traccion, 1)), h('td', { class: 'n' }, fmt(x.compresion, 1)), h('td', {}, chip(e, e === 'revisar' ? 'armadura' : e)));
      const elegir = () => { estado.piezaFlex = x.nombre; estado.avisarPanel(); };
      tr.addEventListener('click', elegir);
      tr.addEventListener('keydown', ev => { if (ev.key === 'Enter') elegir(); });
      tb.append(tr);
    });
    t.append(tb);
    c.append(seccion('Piezas (kg/cm²)', h('div', { class: 'scroll' }, t), h('p', { class: 'nota chica' }, 'Elegí una pieza para ver sus cuentas y su diagrama.')).el);
    // cuentas de la pieza elegida (en el nivel elegido)
    const alt = alturaDesde(datosAlturaDe(d.p), z);
    const cu = seccion(`${elegida.nombre}: cuentas`).cuerpo; c.append(cu.parentElement!);
    cu.append(formula(`Momento que toma la pieza en ${nomNivel}`, `${v('M')}${op('=')}${v('M', enPB ? 'PB' : nomNivel)} · ${v('Q', 'j')}/${v('Q')}${op('=')}${r(elegida.M, 1, 'tm')} · ${v('J')}${op('=')}${r(elegida.J, 3, 'm⁴')}`, 'rototraslación (traslación + rotación)'));
    elegida.muros.forEach(m => {
      const mu = muroEn(d.p.muros.find(x => x.id === m.id)!, z + 0.01);
      const { altura, losas } = alturaYLosas(mu, alt);
      cu.append(h('div', { class: 'subtit' }, `${m.id} · ${m.papel === 'ala' ? 'ala (hace par)' : m.papel}`));
      cu.append(
        formula('Carga sin sobrecarga', `${v('N', 'g')}${op('=')}${v('F')}·${v('h')}·${PE_HORMIGON.toString().replace('.', ',')} + ${String(Q_DESCARGADO).replace('.', ',')}·${v('a')}·${v('n')}${op('=')}${n(m.A, 3)}·${n(altura, 1)}·2,4 + 0,7·${n(m.losaDesc / Q_DESCARGADO / Math.max(losas, 1), 2)}·${losas}${op('=')}${r(m.Ndesc, 1, 't')}`),
        formula('Tracción (descargado)', `${v('σ')}${op('=')}−${v('N', 'g')}/${v('F')} + ${m.papel === 'ala' ? `${v('M')}·${v('d')}/${v('J')}` : `${v('M')}·${v('y')}/${v('J')}`}${op('=')}−${n(m.Ndesc / m.A, 1)} + ${n(m.sigM, 1)}${op('=')}${r(m.traccion, 2, 'kg/cm²')}`, m.traccion > 0 ? `tracciona en ${fmt(m.x * 100, 0)} cm: T = ${fmt(m.T, 2)} t · As = T/${SIGMA_E} = ${fmt(m.As, 2)} cm²; mínima 0,8 % = ${fmt(m.AsMin, 1)} cm² → ${fmt(Math.max(m.As, m.AsMin), 1)} cm²` : 'todo comprimido: armadura mínima', m.traccion > 0 ? 'revisar' : 'verifica'),
        formula('Compresión (cargado)', `${v('σ')}${op('=')}−${v('N', 'q')}/${v('F')} − ${n(m.sigM, 1)}${op('=')}−${n(m.Ncarg / m.A, 1)} − ${n(m.sigM, 1)}${op('=')}${r(m.compresion, 2, 'kg/cm²')}`, `|σ| ${m.verifica ? '≤' : '>'} ${adm} kg/cm² · Nq con ${String(Q_CARGADO).replace('.', ',')} t/m²`, m.verifica ? 'verifica' : 'no verifica'),
      );
      // armado como la guía (5): dos capas, vertical (la de cálculo o la mínima) y horizontal (1/5)
      const arm = armarTabique(m.As, m.AsMin, Math.max(m.b, m.h));
      cu.append(formula('Armado (guía 5)', `${v('A', 's')}${op('=')}${r(arm.AsTotal, 1, 'cm²')} (${esc(arm.manda)}) → ${n(arm.vertical.pedido, 2)} cm²/m por capa${op('→')}${esc(textoBarras(arm.vertical))}; horizontal ${n(arm.horizontal.pedido, 2)} cm²/m${op('→')}${esc(textoBarras(arm.horizontal))}`, 'Fe long en 2 capas · Fe hor = 1/5 · mín. Ø8 c/20 y Ø6 c/25'));
    });
  },
  centro(c, tam) {
    const dinteles = () => { const f = graficoDinteles(estado.dir, tam); if (f) c.append(f); };
    if (usaCirsoc201()) { centroFlexCirsoc(c, tam); dinteles(); return; }
    const vs = verifs();
    const d = datos();
    const adm = TENSION_ADM(d.p.hormigon || 'H30');
    const v0 = vs.find(x => x.nombre === estado.piezaFlex) ?? vs[0];
    if (!v0) { c.append(h('p', { class: 'nota' }, 'No hay piezas en este viento.')); return; }
    const z = zFlex(), nomNivel = d.p.niveles.find(nv => Math.abs(nv.cota - z) < 1e-6)?.nombre ?? 'PB';
    // con el centro agrandado (botón «⤢ Agrandar»), el diagrama usa todo el lugar
    const grande = centroAgrandado();
    const anchoT = grande ? (tam.ancho ?? 600) : Math.min(tam.ancho ?? 600, 980);
    const comoLeer = (...items: string[]) => h('details', { class: 'como-leer' }, h('summary', {}, 'Cómo leer este gráfico'), h('ul', {}, ...items.map(t => h('li', {}, t))));
    c.append(h('figure', { class: 'diagrama' }, h('figcaption', {}, `${v0.nombre}: tensiones de cada muro en ${nomNivel} · M = ${fmt(v0.M, 1)} tm`),
      comoLeer(
        `Es la pieza ${v0.nombre} cortada en ${nomNivel}, vista de costado. Abajo, la franja «pieza» la dibuja en corte: las barras son las almas (los muros paralelos al viento, a lo largo) y las marcas, las alas. El eje horizontal es la posición de cada fibra en el sentido del viento, medida desde el baricentro de la pieza (el círculo de la franja).`,
        'El eje vertical es la tensión σ en kg/cm². Arriba de 0 (franja rosada) la fibra está traccionada (rojo); abajo, comprimida (azul).',
        'Cada alma es una recta inclinada: σ = −N/F ± M·y/J crece con la distancia y al baricentro. Del lado de barlovento el momento tracciona y del otro lado comprime; la recta cruza el 0 en el eje neutro.',
        'Cada alma se dibuja dos veces: punteada con la losa descargada (0,7 t/m²: el peso ayuda menos y es el caso de la tracción) y llena con la losa cargada (0,9 t/m²: el caso de la compresión). Las alas trabajan casi solo a fuerza axial: un punto hueco (descargado) y uno lleno (cargado).',
        'Lo que manda: lo que queda en la franja rosada necesita armadura para la tracción (se calcula en «cuentas» a la izquierda); lo que baje de la línea σbk no verifica a compresión. El círculo grande «viento al revés» es la compresión de una fibra cuando el viento sopla del otro lado (la que hoy está traccionada pasa a comprimirse).',
      ),
      graficoTensiones(v0, adm, { ancho: anchoT, alto: Math.max(320, Math.min(grande ? 2000 : 500, (tam.alto ?? 520) - 140)) })));
    // fibras en altura: la peor tracción (descargado) y la peor compresión (cargado) de la pieza, piso a piso
    const f = fibras().find(x => x.nombre === v0.nombre);
    // lo secundario: la pieza en todos los pisos y la tabla muro por muro (plegados)
    const det = masDetalle('la pieza en todos los pisos y la tabla muro por muro');
    if (f && f.niveles.length > 1) {
      const pts = (k: 't' | 'c') => f.niveles.map(nv => ({ z: nv.z, nivel: nv.nivel, x: k === 't' ? Math.max(...nv.v.muros.map(m => m.traccion)) : Math.min(...nv.v.muros.map(m => m.compresion)) }));
      det.append(comoLeer(
        `Es la misma pieza ${v0.nombre} en todos los pisos: el eje vertical es la altura (cada punto es la base de un piso) y el horizontal, la tensión σ en kg/cm² (a la derecha del 0, tracción; a la izquierda, compresión).`,
        'Línea llena: la fibra más comprimida de cada piso, con la losa cargada. Línea punteada: la fibra más traccionada, con la losa descargada. El color sigue al signo: rojo donde tracciona, azul donde comprime.',
        'Abajo el momento del viento es máximo, por eso las dos líneas se abren en la base: ahí están la peor compresión y la peor tracción (los valores rotulados). Hacia arriba el momento baja más rápido que el peso y las líneas se cierran.',
        'Donde la punteada cruza el 0 deja de haber tracción: de ese piso para arriba alcanza con la armadura mínima. Si la llena pasa la línea σbk, ese piso no verifica a compresión.',
      ));
      det.append(graficoAltura({ titulo: `${v0.nombre}: fibras extremas en altura (base de cada piso) · peor tracción ${fmt(f.traccion.valor, 1)} kg/cm² (${f.traccion.nivel}, ${f.traccion.muro}) · peor compresión ${fmt(f.compresion.valor, 1)} kg/cm² (${f.compresion.nivel}, ${f.compresion.muro})`, eje: 'σ, + tracción', unidad: 'kg/cm²', decimales: 1,
        series: [
          { nombre: 'fibra más traccionada, descargado (0,7 t/m², punteada)', color: 'traccion', punteada: true, tipo: 'linea', puntos: pts('t'), porSigno: true },
          { nombre: 'fibra más comprimida, cargado (0,9 t/m², llena)', color: 'compresion', tipo: 'linea', puntos: pts('c'), porSigno: true },
        ],
        referencias: Math.min(...pts('c').map(p => p.x)) < -adm * 0.5 ? [{ x: -adm, texto: `σbk −${adm}` }] : [],
        alturas: Math.abs(z - (f.niveles[0]?.z ?? 0)) > 1e-6 ? [{ z, texto: `se ve: ${nomNivel}` }] : [],
      }, { ancho: anchoT, alto: Math.max(300, Math.min(520, (tam.alto ?? 520) - 120)) }));
      const filasF = f.niveles.slice().reverse().map(nv => [nv.nivel, nv.z, nv.v.M, Math.max(...nv.v.muros.map(m => m.traccion)), Math.min(...nv.v.muros.map(m => m.compresion)), nv.v.muros.reduce((s, m) => s + Math.max(m.As, m.AsMin), 0)]);
      det.append(tablaValores(['Nivel', 'z (m)', 'M pieza (tm)', 'tracción máx.', 'compresión máx.', 'ΣAs (cm²)'], filasF, [0, 2, 1, 1, 1, 1]));
    }
    const filas = v0.muros.map(m => [`${m.id} (${m.papel})`, m.A, m.Ndesc, m.Ncarg, m.sigM / 10, m.desc[0] / 10, m.desc[1] / 10, m.carg[0] / 10, m.carg[1] / 10, Math.max(m.As, m.AsMin)]);
    const t = tablaValores(['Muro', 'F (m²)', 'Ng (t)', 'Nq (t)', 'M·y/J', 'σ desc. ext.', 'σ desc. int.', 'σ carg. ext.', 'σ carg. int.', 'As (cm²)'], filas, [0, 3, 1, 1, 1, 1, 1, 1, 1, 1]);
    det.append(t);
    c.append(det, h('p', { class: 'nota' }, 'Arriba de cero, tracción (zona sombreada): la línea punteada es el edificio sin sobrecarga, que es el que más tracciona. La línea llena es con sobrecarga, que es el que más comprime. Tensiones en kg/cm².'));
    dinteles();
  },
  nombreCentro: () => `Flexocompresión · viento ${estado.dir}`,
  estado: () => peor(grupoControles(usaCirsoc201() ? ['CIRSOC 201'] : ['Flexocompresión'])),
};

// ------------------------------------------------------------------ Carta (la hoja M,NyQ dibujada)
/** Datos de la carta: cada nivel con las columnas de «M,NyQ» (cara a o cara b según el viento) y la planta. */
export function datosCarta(): DatosCarta | null {
  const d = datos();
  if (!d.asig) return null;
  const A = d.dir === 'A', m = d.R.mnyq, vi = d.R.viento;
  const niveles: NivelCarta[] = d.p.niveles.map((n, j) => {
    const k = d.asig.filaNivel[j];
    if (k === undefined) return null;
    return { nombre: n.nombre, z: n.cota, h: m.C[k] || 0, D: m.D[k] || 0, p: m.G[k] || 0, pB: (vi.P[k] ?? 0) / 1000, pS: (vi.Q[k] ?? 0) / 1000,
      Wi: (A ? m.H[k] : m.D[k] * m.F[k] * m.G[k]) || 0, Q: (A ? m.I[k] : m.N[k]) || 0, M: (A ? m.J[k] : m.O[k]) || 0, N: m.M[k] || 0 };
  }).filter((x): x is NivelCarta => x !== null);
  const plano = datosRotoPlano(d);
  // vuelco y suelo (M,NyQ filas 80 a 99): la planilla lo hace con la cara a; en el viento B, la misma cuenta con la cara b
  const fu = d.p.fundacion;
  const bB = A ? fu.b1 : fu.a1, aB = A ? fu.a1 : fu.b1, P = m.M61, G = (P / 7) * 9, Sb = fu.b1 * fu.a1;
  const Tp = -P / Sb / 10, Tg = -G / Sb / 10, Tv = (6 * d.Mv) / aB / bB ** 2 / 10;
  const vuelco = { bB, aB, Sb, Mv: d.Mv, P, G, Me: (P * bB) / 2, coef: (P * bB) / 2 / d.Mv, e: d.Mv / P, nucleo: bB / 6, Tp, Tg, Tv, Tmax: Tg - Tv, Tmin: Tp + Tv, enPlanilla: A };
  const PB = niveles.find(n => Math.abs(n.z) < 1e-6) ?? niveles.filter(n => n.z >= 0).pop() ?? null;
  const cs = (estado.calculo.controles ?? []).filter(c => c.estado !== 'informativo');
  return {
    dir: d.dir, proyecto: d.p.nombre || 'Proyecto', fuente: describirConfig(estado.config),
    niveles, T: plano.T, S: plano.S, zTop: d.p.niveles[0]?.cota ?? 0, zFondo: d.p.niveles[d.p.niveles.length - 1]?.cota ?? 0,
    W: d.W, Mv: d.Mv, hw: d.hw, PB, plano, roto: datosRoto3D(), vuelco,
    controles: cs.map(c => ({ nombre: c.nombre, valor: c.guia !== null ? `${fmt(c.guia, 1)} ${c.unidad}` : c.planilla !== null ? `${fmt(c.planilla, 1)} ${c.unidad}` : '', estado: c.estado })),
  };
}
const VARIANTES: [Variante, string, string][] = [
  // el orden de la entrega: C de portada, A como lámina principal, D la estabilidad y B el resumen
  ['C', 'C · Axonometría (portada)', 'La torre en axonometría con el viento de cada piso, la resultante, el diagrama de momentos al costado y las reacciones. Va en la portada del informe, de la Carta PDF y arriba en la lámina A3.'],
  ['A', 'A · Lámina M, N y Q (principal)', 'Alzado y, a la misma altura, Wi, Q, M y N de cada nivel, con la tabla de niveles de la hoja. Es la lámina principal: la que se corrige contra la planilla.'],
  ['D', 'D · Vuelco y suelo', 'El esquema de abajo de las tablas de «M,NyQ», a escala: viento de cada piso, W en hW, peso P, resultante, punto de giro, núcleo central b\'/6 y tensiones en el suelo, con las dos tablas de la hoja.'],
  ['B', 'B · Ficha de la torre', 'Planta con piezas, ejes, CR y e; alzado con W en hw y la deformada; los valores y controles principales.'],
];
const cartaE: Etapa = {
  id: 'carta', nro: '▤', nombre: 'Carta', rol: '--r-resumen', dependeDir: true, conFuente: true,
  icono: '<rect x="5" y="3" width="16" height="18" rx="1.5"/><path d="M9 7v10M9 17h8M9 9h5M9 12h7M9 15h3"/>',
  globo: 'Carta|La hoja «M,NyQ» dibujada: el edificio con sus cotas, el viento, el corte, el momento y el peso de cada nivel, y lo que marca la planilla.',
  panel(c) {
    const dc = datosCarta();
    if (!dc) return;
    c.append(h('p', { class: 'nota' }, 'Los valores de la hoja «M,NyQ», nivel por nivel (cara ' + (dc.dir === 'A' ? 'a: columnas H, I y J' : 'b: columnas N y O') + '; N en la columna M).'));
    c.append(seccion('M, N y Q por nivel', tablaValores(['Nivel', 'cota', 'h', 'D', 'Wi (t)', 'Q (t)', 'M (tm)', 'N (t)'],
      dc.niveles.map(n => [n.nombre, n.z, n.h, n.D, n.Wi, n.Q, n.M, n.N]), [0, 2, 2, 2, 2, 1, 0, 0])).el);
  },
  centro(c, tam) {
    const dc = datosCarta();
    if (!dc) { c.append(h('p', { class: 'nota' }, 'Faltan datos para la carta.')); return; }
    const vr = (estado.sub.carta as Variante) || 'A';
    const seg = h('div', { class: 'seg chico', role: 'group', 'aria-label': 'Propuesta' });
    VARIANTES.forEach(([k, t]) => {
      const b = h('button', { type: 'button', 'aria-pressed': String(vr === k) }, t);
      b.addEventListener('click', () => { estado.sub.carta = k; estado.avisarPanel(); });
      seg.append(b);
    });
    c.append(h('div', { class: 'fila-acciones' }, seg), h('p', { class: 'nota' }, VARIANTES.find(x => x[0] === vr)![2]));
    // la carta necesita 1000 px: nunca se achica a menos del 86 % (si no entra, el centro se desplaza de costado)
    const cv = carta(dc, vr, Math.max(1000, Math.min(1300, tam.ancho ?? 1100)));
    // en pantallas angostas no se achica de más (el centro se desplaza de costado); si entra, se ve entera
    if ((tam.ancho ?? 1100) < 640) cv.style.minWidth = '860px';
    c.append(cv);
  },
  nombreCentro: () => `Carta de la torre · viento ${estado.dir}`,
  estado: () => 'informativo',
};

// ------------------------------------------------------------------ Resumen y Ayuda
const resumen: Etapa = {
  id: 'resumen', nro: '✓', nombre: 'Resumen', rol: '--r-resumen', conFuente: false,
  icono: '<path d="M5 6l1.5 1.5L9 5M5 12l1.5 1.5L9 11M5 18l1.5 1.5L9 17M12 6h9M12 12h9M12 18h9"/>',
  globo: 'Resumen|Todos los controles juntos, con el valor de la planilla y el corregido, y los avisos del proyecto.',
  get sub() { return estado.config.metodo === 'combinado' ? ['Comparación', 'Controles', 'Avisos'] : ['Controles', 'Avisos']; },
  panel(c, sub) { if (sub === 'Avisos') panelAvisos(c); else if (sub === 'Comparación' && estado.config.metodo === 'combinado') panelCombinado(c); else { panelResultados(c, false); c.append(h('p', { class: 'nota' }, 'Todos los controles están en el centro, agrupados; cada etapa muestra además los suyos con sus fórmulas.')); } },
  centro(c) {
    if (estado.config.metodo === 'combinado' && (estado.sub.resumen ?? 'Comparación') === 'Comparación') { centroCombinado(c); return; }
    const cs = estado.calculo.controles ?? [];
    const grupos = [...new Set(cs.map(x => x.grupo))];
    // qué revisar: lo que no verifica o pide atención, agrupado, con el botón a la etapa donde se resuelve
    const malos = cs.filter(x => x.estado === 'no verifica' || x.estado === 'atención');
    if (malos.length) {
      const orden = (x: Control) => (x.estado === 'no verifica' ? 0 : 1);
      const filas = grupos.filter(g => malos.some(x => x.grupo === g)).map(g => {
        const xs = malos.filter(x => x.grupo === g).sort((a, b) => orden(a) - orden(b));
        const et = etapaDeGrupo(g);
        const ir = et ? h('button', { type: 'button', class: 'enlace' }, `Ir a ${et[1]} →`) : null;
        ir?.addEventListener('click', () => irAEtapa(et![0]));
        return h('li', {}, h('div', { class: 'qr-cab' }, h('b', {}, g), h('span', { class: 'nota chica' }, `${xs.length}`), ...(ir ? [ir] : [])),
          h('ul', {}, ...xs.slice(0, 4).map(x => h('li', {}, chip(x.estado as EstadoChip), ' ', x.nombre)), ...(xs.length > 4 ? [h('li', { class: 'nota chica' }, `y ${xs.length - 4} más (en la tabla de abajo)`)] : [])));
      });
      c.append(h('div', { class: 'que-revisar' }, h('h3', {}, 'Qué revisar'), h('p', { class: 'nota' }, '«No verifica»: resolverlo. «Atención»: mirar el valor.'), h('ul', { class: 'qr-lista' }, ...filas)));
    }
    c.append(h('div', { class: 'kpis' }, ...grupos.map(g => { const dg = cs.filter(x => x.grupo === g && x.estado !== 'informativo'), e = dg.length ? peor(dg) : 'informativo'; return kpi(g, e, `${cs.filter(x => x.grupo === g).length} controles`, e === 'verifica' ? 'var(--ok)' : e === 'no verifica' ? 'var(--mal)' : e === 'revisar' ? 'var(--revisar)' : 'var(--accent)'); })));
    // centro ancho: tabla; si queda angosto (tablet vertical), las mismas tarjetas que en los paneles
    const ancha = tablaControlesImpresa(cs), angosta = tablaControles(cs);
    ancha.classList.add('solo-ancho'); angosta.classList.add('solo-angosto');
    c.append(seccion('Todos los controles', h('div', { class: 'controles-adapt' }, ancha, angosta)).el);
    if (cs.length && estado.vigente) c.append(seccionMargen({ ancho: Math.min(c.clientWidth || 640, 760) }));
    // método Guía: dónde el texto de la guía no cierra con su propio procedimiento (la app sigue el procedimiento)
    if (estado.fuente === 'guia') {
      const t = h('table', { class: 'tabla compacta' }, h('thead', {}, h('tr', {}, h('th', {}, 'Dónde'), h('th', {}, 'Qué dice la guía'), h('th', {}, 'Qué calcula la app'))),
        h('tbody', {}, ...ERRATAS_GUIA.map(e => h('tr', {}, h('td', {}, e.donde), h('td', {}, e.texto), h('td', {}, e.calculado)))));
      c.append(seccion('Diferencias con el texto de la guía', h('p', { class: 'nota' }, 'Números del texto de la guía «Edificio en torre» 2024 que no cierran con su propio procedimiento. El método «Guía» sigue el procedimiento.'), h('div', { class: 'scroll' }, t)).el);
    }
  },
  nombreCentro: () => (estado.config.metodo === 'combinado' && (estado.sub.resumen ?? 'Comparación') === 'Comparación' ? 'Comparación de los cuatro métodos' : 'Resumen de controles'),
  estado: () => faltanMuros() ? 'pendiente' : peor((estado.calculo.controles ?? []).filter(c => c.estado !== 'informativo')),
};
const ayuda: Etapa = {
  id: 'ayuda', nro: '?', nombre: 'Ayuda', rol: '--r-ayuda',
  icono: '<circle cx="13" cy="12" r="9"/><path d="M10.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5v.7M13 17v.1"/>',
  globo: 'Ayuda|Cómo se usa la app, atajos y dónde quedan los datos.',
  panel(c) { panelAyuda(c); },
  centro: 'planta',
  nombreCentro: () => 'Planta',
  estado: () => 'informativo',
};

const ecuaciones: Etapa = {
  id: 'ecuaciones', nro: 'Σ', nombre: 'Ecuaciones', rol: '--r-ayuda', dependeDir: true,
  icono: '<rect x="3" y="3" width="8" height="5" rx="1"/><rect x="15" y="3" width="8" height="5" rx="1"/><rect x="9" y="17" width="8" height="5" rx="1"/><path d="M7 8v4h6v5M19 8v4h-6"/>',
  globo: 'Ecuaciones|La guía de cálculo como un mapa de cuentas: de dónde sale cada número, en qué ecuación se usa, cómo saber si verifica y qué hacer si no. Los datos se arrastran y toda la cadena se recalcula.',
  sub: [...METODOS_ECUACIONES],
  panel(c) { panelEcuaciones(c); },
  centro(c) { centroEcuaciones(c); },
  nombreCentro: () => `Ecuaciones · método ${estado.sub.ecuaciones ?? METODOS_ECUACIONES[0]} · viento ${estado.dir}`,
  estado: () => 'informativo',
};

const exoesqueleto: Etapa = {
  id: 'exo', nro: '08', nombre: 'Exoesqueleto', rol: '--r-rototrasl', dependeDir: true, conFuente: true,
  icono: '<path d="M5 21V3M19 21V3M5 3l14 6M19 3L5 9M5 9l14 6M19 9L5 15M5 15l14 6M19 15L5 21"/>',
  globo: 'Exoesqueleto|Una estructura de acero en el perímetro (por fuera de la fachada o detrás de la piel) que trabaja junto con los tabiques: cuánto viento toma, cuánto baja la flecha y los esfuerzos de cada barra.',
  panel(c) { panelExo(c); },
  centro(c, tam) { centroExo(c, tam); },
  nombreCentro: () => `Exoesqueleto · viento ${estado.dir}`,
  estado: () => estadoExo(),
};

const visor3d: Etapa = {
  id: 'visor', nro: '3D', nombre: 'Vista 3D', rol: '--r-diseno',
  icono: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5"/>',
  globo: 'Vista 3D|La torre en grande para mirarla y presentarla: sombreado, transparente, alambre, texturado y render; perspectiva o paralela (isométrica, dimétrica, trimétrica, planta, alzados) y cortes en planta y en alzado.',
  panel(c) { panelVisor(c); },
  centro(c) { centroVisor(c); },
  nombreCentro: () => 'Vista 3D',
  estado: () => 'informativo',
};

export const ETAPAS: Etapa[] = [diseno, viento, fuerzas, estabilidad, rigidezE, rototrasl, flexion, exoesqueleto, visor3d];
export const ETAPAS_FIN: Etapa[] = [cartaE, resumen, ecuaciones, ayuda];
export const todas = () => [...ETAPAS, ...ETAPAS_FIN];
export const etapaPorId = (id: string) => todas().find(e => e.id === id) ?? diseno;
export { esc };
