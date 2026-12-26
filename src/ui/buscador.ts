/**
 * Buscador (Ctrl + K; pedido del usuario, 26/12): una herramienta («Hacer»), un resultado («Ver») o qué quiere decir algo
 * («Entender»). Cada renglón dice en qué etapa o paso vive, así además enseña dónde está. Enter lleva ahí.
 */
import { h } from './comp';
import { estado } from './estado';
import { etapaPorId, todas } from './etapas';
import { juegoActual, todasLasHerramientas } from './herramientas';
import { nombrePaso, PASOS_DISENO } from './pasosDiseno';

type Grupo = 'Hacer' | 'Ver' | 'Entender';
export interface Entrada { grupo: Grupo; texto: string; donde: string; claves?: string; que?: string; ir: () => void }
const GRUPOS: Grupo[] = ['Hacer', 'Ver', 'Entender'];
export const llano = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/** resultados que se buscan con otras palabras que las de la pantalla: [qué, etapa, viento, claves] */
const VER: [string, string, string][] = [
  ['La presión del viento en cada piso', 'viento', 'cuanto empuja succion barlovento sotavento fuerza kn'],
  ['El corte y el momento en la base', 'fuerzas', 'esfuerzos m n q diagrama fuerza total'],
  ['Si la torre vuelca', 'estabilidad', 'vuelco estabilidad volcar me mv coeficiente'],
  ['La tensión en el suelo', 'estabilidad', 'platea fundacion terreno sigma suelo'],
  ['Cuánto se mueve la azotea', 'rigidez', 'flecha deformada desplazamiento deriva corrimiento h/500'],
  ['La suma de los J contra el mínimo', 'rigidez', 'inercia rigidez sj'],
  ['Cuánto viento toma cada tabique', 'rototrasl', 'reparto porcentaje nucleo pieza'],
  ['Cuánto viento toma el núcleo', 'rototrasl', 'reparto porcentaje'],
  ['Si la torre gira con el viento', 'rototrasl', 'excentricidad torsion rotacion centro de rigidez'],
  ['Qué tabiques necesitan armadura', 'flexion', 'hierro acero traccion as cuantia'],
  ['La compresión en el hormigón', 'flexion', 'tension kg/cm2 h30'],
  ['Cuánto toma el exoesqueleto', 'exo', 'exo acero diagonales barras'],
  ['Los controles que no verifican', 'resumen', 'errores avisos atencion revisar resultado'],
  ['La torre en 3D', 'vista3d', 'axonometria render perspectiva recorrer interior'],
  ['La carta de la torre', 'carta', 'lamina ficha m n q'],
];
/** palabras de la materia, con la etapa donde se usan */
const ENTENDER: [string, string, string, string][] = [
  ['Momento de inercia (J)', 'rigidez', 'inercia rigidez m4', 'Cuánto le cuesta doblarse a una pieza. Crece con el cubo del largo: un muro el doble de largo es 8 veces más rígido.'],
  ['Barlovento y sotavento', 'viento', 'cara presion succion', 'Barlovento es la cara que recibe el viento: la empuja. Sotavento es la de atrás: la succiona.'],
  ['Presión dinámica (qz)', 'viento', 'velocidad qz', 'La presión del viento según su velocidad a esa altura. Crece hacia arriba porque el aire va más rápido.'],
  ['Coeficiente de ráfaga (G)', 'viento', 'gf rafaga frecuencia flexible', 'Tiene en cuenta que el viento viene a golpes. En una torre flexible (menos de 1 Hz) sube.'],
  ['Corte (Q)', 'fuerzas', 'cortante', 'En cada nivel, la suma de las fuerzas del viento que hay arriba.'],
  ['Momento flector (M)', 'fuerzas', 'momento', 'Lo que dobla a la torre: cada fuerza del viento por la altura que tiene por encima de ese nivel.'],
  ['Altura de la resultante (hw)', 'fuerzas', 'hw resultante', 'La altura donde se puede poner toda la fuerza del viento junta y dar el mismo momento en la base.'],
  ['Vuelco (Me / Mv)', 'estabilidad', 'volcar', 'Cuántas veces el momento del peso supera al del viento. La cátedra pide 1,5 o más.'],
  ['Tercio medio', 'estabilidad', 'nucleo central excentricidad', 'La franja del medio de la base. Si la resultante cae ahí, todo el suelo queda comprimido y ningún borde se levanta.'],
  ['Flecha (h/500)', 'rigidez', 'deformacion desplazamiento limite', 'Cuánto se corre la azotea con el viento. El límite es la altura de la torre dividida por 500.'],
  ['Alma y ala', 'diseno', 'pieza muro color', 'En cada viento, el alma es el muro paralelo al viento: toma el corte. El ala es el muro perpendicular pegado al alma: hace par y sube mucho la J.'],
  ['Pieza', 'diseno', 'unir grupo l t c', 'Muros que trabajan juntos como uno solo, en L, T, C o cajón. Unidos tienen mucha más J que sueltos.'],
  ['Esbeltez', 'diseno', 'h/l alta', 'La altura dividida por el lado de la planta. De 5 para arriba, el viento manda.'],
  ['Centro de rigidez', 'rototrasl', 'eje de inercia varignon', 'El punto donde se equilibran las J de los tabiques. Si el viento no pasa por ahí, la torre además gira.'],
  ['Rototraslación', 'rototrasl', 'giro torsion reparto', 'La planta se corre (traslación) y, si es excéntrica, también gira (rotación). Las dos cosas reparten el viento entre los tabiques.'],
  ['Excentricidad (e)', 'rototrasl', 'mt giro', 'La distancia entre el viento y el centro de rigidez. Por la fuerza del viento, da el momento que hace girar la planta.'],
  ['Flexocompresión', 'flexion', 'm n tension', 'El tabique está comprimido por el peso y doblado por el viento a la vez. Un borde se comprime más y el otro puede traccionarse.'],
  ['Exoesqueleto', 'exo', 'diagrid tubo', 'Una estructura de acero en el perímetro que toma parte del viento. Es optativo.'],
];

function entradas(irA: (e: string) => void): Entrada[] {
  const out: Entrada[] = [];
  const lugar = (id: string) => { const e = etapaPorId(id); return /^\d/.test(e.nro) ? `${e.nro} ${e.nombre}` : e.nombre; };
  const j = juegoActual();
  if (j) todasLasHerramientas(j).forEach(({ h: t, paso }) => out.push({ grupo: 'Hacer', texto: t.nombre, claves: t.ayuda, que: t.ayuda, donde: `01 Diseño${paso ? `, paso ${nombrePaso(paso)}` : ''}`,
    ir: () => { irA('diseno'); document.dispatchEvent(new CustomEvent('torre:herramienta', { detail: t.nombre })); } }));
  // lo de los menús de arriba, con su mismo texto
  ([['m-torre', 'Menú de la torre'], ['m-ejemplos', 'Ejemplos'], ['m-mostrar', 'Menú Ver'], ['m-exportar', 'Menú Exportar']] as const).forEach(([m, donde]) =>
    document.querySelectorAll<HTMLElement>(`#${m} :is(button, label)[role^="menuitem"]`).forEach(b => {
      const pista = b.querySelector('.pista')?.textContent ?? '', texto = (b.textContent ?? '').replace(pista, '').replace(/[↗✓]/g, '').trim();
      if (texto) out.push({ grupo: 'Hacer', texto, claves: pista, que: pista, donde, ir: () => setTimeout(() => b.click()) });
    }));
  PASOS_DISENO.forEach(p => out.push({ grupo: 'Ver', texto: `Diseño: ${p.nombre}`, claves: p.que, que: p.que, donde: '01 Diseño', ir: () => { estado.sub.diseno = p.nombre; irA('diseno'); } }));
  todas().forEach(e => {
    const [tit, que] = e.globo.split('|');
    out.push({ grupo: 'Ver', texto: tit, claves: `${e.nombre} ${que}`, que, donde: lugar(e.id), ir: () => irA(e.id) });
    if (e.id !== 'diseno') (e.sub ?? []).forEach((s, i) => { if (i) out.push({ grupo: 'Ver', texto: `${tit}: ${s}`, claves: '', donde: lugar(e.id), ir: () => { estado.sub[e.id] = s; irA(e.id); } }); });
  });
  VER.forEach(([texto, id, claves]) => out.push({ grupo: 'Ver', texto, claves, donde: lugar(id), ir: () => irA(id) }));
  ENTENDER.forEach(([texto, id, claves, que]) => out.push({ grupo: 'Entender', texto, claves, que, donde: `Se usa en ${lugar(id)}`, ir: () => irA(id) }));
  return out;
}
/** puntaje: todas las palabras tienen que estar; vale más al principio del nombre que en la explicación */
export function puntaje(e: Pick<Entrada, 'texto' | 'claves' | 'donde'>, palabras: string[]): number {
  const t = llano(e.texto), c = llano(`${e.claves ?? ''} ${e.donde}`);
  let s = 0;
  for (const w of palabras) {
    if (t.startsWith(w)) s += 12; else if (new RegExp(`(^|[^a-z0-9])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(t)) s += 9; else if (t.includes(w)) s += 5; else if (c.includes(w)) s += 2; else return 0;
  }
  return s - t.length / 100;
}
const VACIAS = new Set(['un', 'una', 'el', 'la', 'los', 'las', 'de', 'del', 'que', 'es', 'como', 'en', 'poner', 'ver']);

let cerrarActual: (() => void) | null = null;
export function abrirBuscador(irA: (e: string) => void) {
  if (cerrarActual) { cerrarActual(); return; }
  const lista = entradas(irA), antes = document.activeElement as HTMLElement | null;
  const input = h('input', { type: 'text', role: 'combobox', 'aria-expanded': 'true', 'aria-controls': 'busc-lista', 'aria-label': 'Buscar', placeholder: 'Una herramienta, un resultado o una palabra de la materia', autocomplete: 'off', spellcheck: 'false' }) as HTMLInputElement;
  const cont = h('div', { class: 'busc-lista', id: 'busc-lista', role: 'listbox' });
  const capa = h('div', { class: 'buscador' }, h('div', { class: 'busc-caja', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Buscar en la app' }, input, cont,
    h('p', { class: 'busc-pie' }, h('kbd', {}, '↑'), h('kbd', {}, '↓'), ' elegir  ', h('kbd', {}, 'Enter'), ' ir  ', h('kbd', {}, 'Esc'), ' cerrar')));
  let act = 0, filas: { el: HTMLElement; e: Entrada }[] = [];
  const cerrar = () => { capa.remove(); document.removeEventListener('keydown', teclas, true); cerrarActual = null; antes?.focus?.(); };
  const usar = (e: Entrada) => { cerrar(); e.ir(); };
  const marcar = (i: number) => { act = Math.max(0, Math.min(filas.length - 1, i)); filas.forEach((f, k) => f.el.setAttribute('aria-selected', String(k === act))); const f = filas[act]; if (f) { input.setAttribute('aria-activedescendant', f.el.id); f.el.scrollIntoView({ block: 'nearest' }); } };
  function pintar() {
    const q = llano(input.value).split(/[^a-z0-9/]+/).filter(Boolean), fuertes = q.filter(w => !VACIAS.has(w)), ps = fuertes.length ? fuertes : q;
    cont.replaceChildren(); filas = [];
    const grupos = GRUPOS.map(g => {
      const xs = ps.length ? lista.filter(e => e.grupo === g).map(e => ({ e, s: puntaje(e, ps) })).filter(x => x.s > 0).sort((a, b) => b.s - a.s) : lista.filter(e => e.grupo === g && SUGERIDAS.includes(e.texto)).map(e => ({ e, s: 0 }));
      return { g, xs: xs.slice(0, g === 'Hacer' ? 7 : 5), max: xs[0]?.s ?? 0 };
    }).filter(x => x.xs.length);
    if (!grupos.length) { cont.append(h('p', { class: 'busc-nada' }, `No hay nada con «${input.value.trim()}». Probá con otra palabra: muro, viento, armadura, plano.`)); return; }
    grupos.forEach(({ g, xs }) => {
      cont.append(h('div', { class: 'busc-grupo' }, g));
      xs.forEach(({ e }) => {
        const el = h('div', { class: 'busc-fila', role: 'option', id: `busc-${filas.length}` }, h('span', { class: 'busc-tx' }, e.texto, ...(e.que && (g === 'Entender' || e.que !== e.texto) ? [h('small', {}, e.que)] : [])), h('span', { class: 'busc-donde' }, e.donde));
        el.addEventListener('click', () => usar(e));
        const k = filas.length; el.addEventListener('pointermove', () => { if (act !== k) marcar(k); });
        filas.push({ el, e }); cont.append(el);
      });
    });
    // arranca en el mejor de todos los grupos
    const mejor = grupos.reduce((m, x) => (x.max > m.max ? x : m), grupos[0]);
    marcar(ps.length ? filas.findIndex(f => f.e === mejor.xs[0].e) : 0);
    cont.scrollTop = 0;
  }
  const teclas = (ev: KeyboardEvent) => {
    if (ev.key === 'Escape') { ev.preventDefault(); ev.stopImmediatePropagation(); cerrar(); }
    else if (ev.key === 'ArrowDown') { ev.preventDefault(); ev.stopPropagation(); marcar(act + 1); }
    else if (ev.key === 'ArrowUp') { ev.preventDefault(); ev.stopPropagation(); marcar(act - 1); }
    else if (ev.key === 'Enter') { ev.preventDefault(); ev.stopPropagation(); const f = filas[act]; if (f) usar(f.e); }
    else if (ev.key === 'Tab') ev.preventDefault();
    else if (!(ev.ctrlKey || ev.metaKey)) ev.stopPropagation();
  };
  input.addEventListener('input', pintar);
  capa.addEventListener('pointerdown', ev => { if (ev.target === capa) cerrar(); });
  document.addEventListener('keydown', teclas, true);
  document.body.append(capa); cerrarActual = cerrar;
  pintar(); input.focus();
}
/** lo que se ofrece antes de escribir */
const SUGERIDAS = ['Núcleo', 'Tabique', 'Escribir la planilla', 'Planos…', 'Cuánto se mueve la azotea', 'Cuánto viento toma cada tabique', 'Los controles que no verifican', 'Momento de inercia (J)', 'Alma y ala'];
export function montarBuscador(boton: HTMLElement, irA: (e: string) => void) {
  boton.addEventListener('click', () => abrirBuscador(irA));
  document.addEventListener('keydown', ev => {
    if ((ev.ctrlKey || ev.metaKey) && !ev.shiftKey && !ev.altKey && ev.key.toLowerCase() === 'k') { if (document.querySelector('dialog[open], .inicio')) return; ev.preventDefault(); ev.stopPropagation(); abrirBuscador(irA); }
  }, true);
}
