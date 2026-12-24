/**
 * Exportar → «Planos de arquitectura»: el editor de láminas. A la izquierda, en secciones que se abren y se cierran:
 *  1 · Dibujos: plantas por nivel, cimientos, quinta fachada, cortes (dirección y posición, se agregan y se sacan),
 *      vistas (qué lados), corte de fachada con sus detalles y el análisis del exoesqueleto;
 *  2 · Vistas 3D: axonometría, perspectivas y corte perspectivado, en líneas, sombreado o color;
 *  3 · Cómo se dibuja: la estructura cortada (rayado o relleno), los pisos tipo interrumpidos, la escala;
 *  4 · Hoja y rótulo: A1 o A3, el rótulo abajo o en columna, carátula, quién dibujó, materia y revisión;
 *  5 · Cada dibujo: sacarlo, cambiarle el título o la escala (aparece después de ver las láminas).
 * A la derecha, la vista previa de las láminas (lo mismo que sale en el PDF). Abajo, bajar el PDF o el DXF.
 */
import { estado } from './estado';
import { juegoAEscala, gruposDePlantas, murosCortados, corteArq, cortesConLetra, datosObra, ejesDe, type PedidoPlanos, type Lado, type AjusteDibujo } from '../planos/generar';
import type { Dibujo } from '../planos/dibujo';
import { NOMBRE_SISTEMA3D, COLOR_SISTEMA, type Cuadrante, type ModoRelleno3D } from '../planos/lineas3d';
import { escalaEnHoja, escalaEnHojaAuto, girada, armarLaminas, type Formato, type Pieza, type ModoRotulo, type Hoja, type Orientacion } from '../planos/lamina';
import { plantaExo, alzadoExo, corteExo, nudoYTabla, type BarraExo } from '../planos/exoPlano';
import { pdfDeHojas } from '../planos/pdf';
import { dxfDeDibujos, dxfDeHojas } from '../planos/dxf';
import { dibujarHoja } from '../planos/vistaPrevia';
import { ESCALAS } from '../planos/dibujo';
import { interseccion as interPol } from '../engine/poligonos';

const CLAVE = 'torre3d.planos';
type Pref = PedidoPlanos & {
  formato: Formato; rotulo?: ModoRotulo; orientacion?: Orientacion; tipoJuego?: string; autor: string; curso?: string; revision?: string; caratula?: boolean; exoLaminas?: boolean;
  axo?: boolean; aerea?: boolean; peaton?: boolean; plantaPersp?: boolean; sistemas?: boolean; sombras?: boolean; proyeccion?: 'iso' | 'dimetrica'; cuadrante?: Cuadrante; nivelPersp?: number; cortesPersp?: { nivel: number; tipo: 'planta' | 'piso' }[]; modo3D?: ModoRelleno3D;
};
const PREF_INICIAL: Pref = { orientacion: 'auto', implantacion: true, ampliaciones: true, plantas: true, cortes: true, vistas: true, quinta: true, cimientos: true, fachada: false, formato: 'A3', escala: null, autor: '', caratula: true, exoLaminas: true, interrumpir: false, modo3D: 'lineas', rotulo: 'abajo' };
const leer = (): Pref => { try { const x = JSON.parse(localStorage.getItem(CLAVE) ?? 'null'); if (x) return { ...PREF_INICIAL, ...x }; } catch { /* sin almacenamiento */ } return { ...PREF_INICIAL }; };
const guardar = (p: Pref) => { try { localStorage.setItem(CLAVE, JSON.stringify(p)); } catch { /* sin almacenamiento */ } };

function bajar(nombre: string, datos: BlobPart, tipo: string) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([datos], { type: tipo })); a.download = nombre;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
const nombreArchivo = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w-]+/g, '_').replace(/^_+|_+$/g, '') || 'planos';
function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...hijos: (Node | string)[]): HTMLElementTagNameMap[K] { const e = document.createElement(tag); Object.assign(e, props); e.append(...hijos); return e; }
const lab0 = (t: string, x: HTMLElement) => { const l = document.createElement('label'); l.className = 'campo-esq'; l.append(t + ' ', x); return l; };
const nota = (t: string) => el('p', { className: 'nota-chica', textContent: t });
/** un grupo de botones de opción (uno apretado) con su etiqueta */
function segmentado<T extends string>(etiqueta: string, ops: [T, string, string][], val: T, cambio: (v: T) => void): HTMLElement {
  const g = el('div', { className: 'seg chico' }); g.setAttribute('role', 'group'); g.setAttribute('aria-label', etiqueta);
  ops.forEach(([v, t, ayuda]) => {
    const b = el('button', { type: 'button', textContent: t, title: ayuda }); b.setAttribute('aria-pressed', String(v === val));
    b.addEventListener('click', () => { g.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', 'false')); b.setAttribute('aria-pressed', 'true'); cambio(v); });
    g.append(b);
  });
  const l = el('div', { className: 'campo-esq' }, el('span', { textContent: etiqueta + ' ' }), g);
  return l;
}

export function abrirPlanos() {
  const pref = leer(), p = estado.proyecto;
  if (!pref.cortesDef?.length) pref.cortesDef = [{ eje: 'x', c: 0 }, { eje: 'y', c: 0 }];
  pref.ajustes ??= {};
  const d = el('dialog', { className: 'tarjeta planos-dialogo planos-editor' });
  const cuerpo = el('div', { className: 'tarjeta-cuerpo' });
  cuerpo.append(el('h2', { textContent: 'Planos de arquitectura' }), nota('Elegí los dibujos y cómo se ven, mirá las láminas a la derecha y bajalas en PDF (para imprimir a tamaño real) o en DXF (para seguir en AutoCAD). Todo se puede cambiar y volver a ver.'));
  let sucio = true;
  const estadoTxt = nota('');
  const bVer = el('button', { type: 'button', textContent: 'Ver las láminas', className: 'primario' });
  const cambio = () => { sucio = true; guardar(pref); bVer.classList.add('primario'); estadoTxt.textContent = 'Hay cambios: tocá «Ver las láminas» para actualizarlas.'; };
  const tilde = (k: keyof Pref, t: string, det: string, porDefecto = false) => {
    const l = el('label', { className: 'campo-linea' }), i = el('input', { type: 'checkbox' }); i.checked = (pref[k] as boolean | undefined) ?? porDefecto;
    i.addEventListener('change', () => { (pref as unknown as Record<string, unknown>)[k] = i.checked; cambio(); });
    l.append(i, ` ${t}`, el('span', { className: 'nota-chica', textContent: ` · ${det}` })); return l;
  };
  const seccion = (titulo: string, abierta: boolean, ...hijos: Node[]) => { const s = el('details', { className: 'pe-seccion' }); s.open = abierta; s.append(el('summary', { textContent: titulo }), ...hijos); return s; };

  // ---- el tipo de juego: lo que se dibuja y cómo, según para qué es la documentación
  const JUEGOS: Record<string, { nombre: string; ayuda: string; p: Partial<Pref> }> = {
    presentacion: { nombre: 'Presentación', ayuda: 'Anteproyecto o entrega de taller: la idea completa en pocas láminas (implantación, plantas, cortes y dos vistas en poché, axonometría por sistemas con sombras, perspectivas)', p: { lados: ['sur', 'este'], estructura: true, implantacion: true, plantas: true, cimientos: false, quinta: true, cortes: true, vistas: true, ampliaciones: false, fachada: false, axo: true, aerea: true, peaton: true, plantaPersp: false, sistemas: true, modo3D: 'sistemas', sombras: true, relleno: 'macizo', interrumpir: false, escala: null, caratula: true } },
    proyecto: { nombre: 'Proyecto', ayuda: 'Documentación general: implantación, todas las plantas acotadas, cimientos, techos, cortes y vistas completos, ampliaciones del basamento y del coronamiento, axonometría en líneas', p: { lados: null, estructura: true, implantacion: true, plantas: true, cimientos: true, quinta: true, cortes: true, vistas: true, ampliaciones: true, fachada: false, axo: true, aerea: false, peaton: false, plantaPersp: false, sistemas: false, modo3D: 'lineas', sombras: false, relleno: 'rayado', interrumpir: true, escala: null, caratula: true } },
    ejecutivo: { nombre: 'Ejecutivo', ayuda: 'Documentación de obra: lo del proyecto más el corte de fachada con sus detalles a 1:5 y el análisis del exoesqueleto', p: { lados: null, estructura: true, implantacion: true, plantas: true, cimientos: true, quinta: true, cortes: true, vistas: true, ampliaciones: true, fachada: true, exoLaminas: true, axo: true, aerea: false, peaton: false, plantaPersp: true, sistemas: false, modo3D: 'lineas', sombras: false, relleno: 'rayado', interrumpir: true, escala: null, caratula: true } },
    municipal: { nombre: 'Municipal', ayuda: 'Permiso de obra: implantación, plantas, techos, cortes y fachadas a 1:100 con superficies (sin 3D ni detalles; verificá lo que pide tu municipio)', p: { lados: null, estructura: false, implantacion: true, plantas: true, cimientos: false, quinta: true, cortes: true, vistas: true, ampliaciones: false, fachada: false, exoLaminas: false, axo: false, aerea: false, peaton: false, plantaPersp: false, sistemas: false, modo3D: 'lineas', sombras: false, relleno: 'rayado', interrumpir: false, escala: 100, caratula: true } },
  };
  const juegoBox = el('div', { className: 'pe-juegos' });
  juegoBox.append(el('span', { className: 'nota-chica', textContent: 'Tipo de juego: ' }), segmentado<string>('tipo de juego', Object.entries(JUEGOS).map(([k, j]) => [k, j.nombre, j.ayuda] as [string, string, string]), pref.tipoJuego ?? '', k => {
    Object.assign(pref, JUEGOS[k].p, { tipoJuego: k }); guardar(pref); d.close(); d.remove(); abrirPlanos();
  }), nota('Cada tipo deja tildadas las piezas, las escalas y el estilo que corresponden; después se puede cambiar todo.'));
  cuerpo.append(juegoBox);

  // ---- 1 · dibujos
  const nPl = gruposDePlantas(p).length;
  const cortesBox = el('div', { className: 'pe-cortes' });
  const pintarCortes = () => {
    cortesBox.replaceChildren();
    const cs = cortesConLetra(p, pref.cortesDef!);
    cs.forEach((k, j) => {
      const dir = el('select'); dir.setAttribute('aria-label', `Dirección del corte ${k.letra}`);
      dir.append(new Option('a lo ancho (plano y = …, mira al norte)', 'x', false, k.eje === 'x'), new Option('a lo largo (plano x = …, mira al oeste)', 'y', false, k.eje === 'y'));
      dir.addEventListener('change', () => { pref.cortesDef![j].eje = dir.value as 'x' | 'y'; cambio(); pintarCortes(); });
      const pos = el('input', { type: 'text', value: String(k.c).replace('.', ','), className: 'campo-vertice' }); pos.inputMode = 'decimal'; pos.setAttribute('aria-label', `Posición del corte ${k.letra} (m)`);
      pos.addEventListener('change', () => { const v = parseFloat(pos.value.replace(',', '.')); if (isFinite(v)) { pref.cortesDef![j].c = v; cambio(); } });
      const quitar = el('button', { type: 'button', textContent: '✕', title: 'Sacar este corte', className: 'quitar-tramo' }); quitar.setAttribute('aria-label', `Sacar el corte ${k.letra}`);
      quitar.addEventListener('click', () => { pref.cortesDef!.splice(j, 1); cambio(); pintarCortes(); });
      cortesBox.append(el('div', { className: 'pe-fila' }, el('b', { textContent: `${k.letra}-${k.letra}` }), dir, lab0('en', pos), 'm', ...(pref.cortesDef!.length > 1 ? [quitar] : [])));
    });
    const mas = el('button', { type: 'button', textContent: '+ corte', title: 'Agregar otro corte general' });
    mas.addEventListener('click', () => { pref.cortesDef!.push({ eje: 'x', c: 0 }); cambio(); pintarCortes(); });
    cortesBox.append(mas, nota(`Las letras de los cortes siguen a las de los ejes (${ejesDe(p).filter(e => e.dir === 'y').map(e => e.nombre).join(', ') || '—'}), así no se repiten: los ejes llevan letras en un sentido y números en el otro.`));
  };
  pintarCortes();
  const ladosBox = el('div', { className: 'pe-fila pe-lados' });
  (['sur', 'norte', 'este', 'oeste'] as Lado[]).forEach(l => {
    const i = el('input', { type: 'checkbox' }); i.checked = !pref.lados?.length || pref.lados.includes(l); i.setAttribute('aria-label', `Vista ${l}`);
    i.addEventListener('change', () => { const todos = (['sur', 'norte', 'este', 'oeste'] as Lado[]).filter(x => (x === l ? i.checked : !pref.lados?.length || pref.lados.includes(x))); pref.lados = todos.length === 4 ? null : todos; cambio(); });
    ladosBox.append(el('label', { className: 'campo-esq' }, i, ` ${l}`));
  });
  const s1 = seccion('1 · Dibujos', true,
    tilde('implantacion', 'Implantación', 'la torre en su contexto (1:500): linderos con su altura, vereda, línea municipal y la sombra de invierno'),
    tilde('plantas', 'Plantas por nivel', `${nPl} (los niveles iguales van juntos como planta tipo), cortadas a 1,20 m, con superficie`),
    tilde('estructura', 'Plantas de estructura', 'la estructura principal en rojo (columnas, tabiques, núcleos y el exo), vigas y ábacos en trazos, cada elemento con su tipo y sección'),
    tilde('cimientos', 'Planta de cimientos', 'la platea con el arranque de muros y columnas'),
    tilde('quinta', 'Quinta fachada', 'la planta de techos, con pendientes, embudos y terrazas'),
    tilde('cortes', 'Cortes generales', 'los de la lista, con niveles y cotas'), cortesBox,
    tilde('vistas', 'Vistas', 'las fachadas con su carpintería, sombras y escala humana'), ladosBox,
    tilde('ampliaciones', 'Ampliaciones', 'vista y corte parciales del basamento y del coronamiento a 1:100 o 1:200, para leer los detalles de la torre'),
    tilde('fachada', 'Corte de fachada con detalle constructivo', 'arranque, piso tipo y coronamiento a 1:20 o 1:25, y los detalles de umbral, dintel y parapeto a 1:5'),
    ...(p.exo ? [tilde('exoLaminas', 'Exoesqueleto: análisis completo', 'planta, cuatro alzados, esfuerzos (rojo tracción, azul compresión), corte, axonometría y nudos con la tabla de barras', true)] : []));

  // ---- 2 · vistas 3D
  const cu = el('select'); cu.setAttribute('aria-label', 'Desde dónde');
  ([['SO', 'sudoeste'], ['SE', 'sudeste'], ['NE', 'noreste'], ['NO', 'noroeste']] as const).forEach(([v, t]) => cu.append(new Option(`desde el ${t}`, v, false, (pref.cuadrante ?? 'SO') === v)));
  cu.addEventListener('change', () => { pref.cuadrante = cu.value as Cuadrante; cambio(); });
  // los cortes perspectivados: tantos como se quiera, cada uno de un piso; «planta» (desde arriba) o «piso» (de frente)
  const iPB = Math.max(0, p.niveles.findIndex(x => Math.abs(x.cota) < 1e-6));
  if (!pref.cortesPersp?.length) pref.cortesPersp = [{ nivel: pref.nivelPersp ?? iPB, tipo: 'planta' }];
  const nivelesSobre = [...p.niveles].map((n, i) => ({ n, i })).filter(x => x.n.cota >= -1e-6).sort((a, b) => a.n.cota - b.n.cota);
  const perspBox = el('div', { className: 'pe-cortes' });
  const pintarPersp = () => {
    perspBox.replaceChildren();
    pref.cortesPersp!.forEach((k, j) => {
      const nv = el('select'); nv.setAttribute('aria-label', `Piso del corte perspectivado ${j + 1}`);
      nivelesSobre.forEach(({ n, i }) => nv.append(new Option(n.nombre, String(i), false, k.nivel === i)));
      nv.addEventListener('change', () => { pref.cortesPersp![j].nivel = +nv.value; cambio(); });
      const tp = el('select'); tp.setAttribute('aria-label', `Tipo del corte perspectivado ${j + 1}`);
      tp.append(new Option('planta, desde arriba', 'planta', false, k.tipo === 'planta'), new Option('piso en corte, de frente', 'piso', false, k.tipo === 'piso'));
      tp.addEventListener('change', () => { pref.cortesPersp![j].tipo = tp.value as 'planta' | 'piso'; cambio(); });
      const quitar = el('button', { type: 'button', textContent: '✕', title: 'Sacar este corte perspectivado', className: 'quitar-tramo' }); quitar.setAttribute('aria-label', `Sacar el corte perspectivado ${j + 1}`);
      quitar.addEventListener('click', () => { pref.cortesPersp!.splice(j, 1); cambio(); pintarPersp(); });
      perspBox.append(el('div', { className: 'pe-fila' }, el('b', { textContent: `${j + 1}` }), nv, tp, ...(pref.cortesPersp!.length > 1 ? [quitar] : [])));
    });
    const mas = el('button', { type: 'button', textContent: '+ corte perspectivado', title: 'Agregar otro corte perspectivado (de cualquier piso)' });
    mas.addEventListener('click', () => { const ult = pref.cortesPersp![pref.cortesPersp!.length - 1]; pref.cortesPersp!.push({ nivel: nivelesSobre[Math.min(nivelesSobre.length - 1, nivelesSobre.findIndex(x => x.i === ult?.nivel) + 5)]?.i ?? iPB, tipo: ult?.tipo ?? 'planta' }); cambio(); pintarPersp(); });
    perspBox.append(mas, nota('«Planta, desde arriba»: la torre cortada a 1,20 m del piso. «Piso en corte, de frente»: la torre cortada al medio y en altura, ese piso y el de arriba, para ver cómo se reparte la estructura.'));
  };
  pintarPersp();
  const s2 = seccion('2 · Vistas 3D', false,
    tilde('axo', 'Axonometría', 'isométrica, a escala (va también en la carátula)'), tilde('aerea', 'Perspectiva aérea', 'la torre entera'),
    tilde('peaton', 'Perspectiva de planta baja', 'desde la vereda, a la altura de los ojos'),
    tilde('plantaPersp', 'Cortes perspectivados', 'de los pisos que elijas: la planta desde arriba o el piso cortado de frente, con lo cortado en negro'), perspBox,
    tilde('sistemas', 'Despiece por sistemas', 'una axonometría por sistema (estructura, losas, fachada, exo) en la misma lámina, cada uno con su color'),
    el('div', { className: 'pe-fila' }, lab0('vistas', cu)),
    segmentado<ModoRelleno3D>('estilo', [['lineas', 'Líneas', 'Blanco y negro: solo las aristas, sin las ocultas'], ['sombreado', 'Sombreado', 'Grises con luz, como una maqueta blanca, con las líneas encima'], ['sistemas', 'Por sistemas', 'Pocos colores, uno por sistema (hormigón, losas, vidrio, exo), con la leyenda'], ['color', 'Color', 'Los colores y materiales del 3D (vidrio, hormigón, el exo con sus esfuerzos), con las líneas encima']], pref.modo3D ?? 'lineas', v => { pref.modo3D = v; cambio(); }),
    segmentado<'iso' | 'dimetrica'>('proyección', [['iso', 'Isométrica', 'Los tres ejes iguales (30°)'], ['dimetrica', 'Dimétrica', 'Mirada más baja: se ve más fachada y menos techo']], pref.proyeccion ?? 'iso', v => { pref.proyeccion = v; cambio(); }),
    tilde('sombras', 'Sombras proyectadas', 'con sombreado, sistemas o color: el sol desde el sudoeste, el mismo en todas las láminas'),
    nota('Salen de la axonometría de la derecha, con las capas que estén prendidas (por ejemplo, la fachada o el exo).'));

  // ---- 3 · cómo se dibuja
  const esc = el('select'); esc.setAttribute('aria-label', 'Escala');
  esc.append(new Option('La que entra (la misma para cada tipo)', '', false, !pref.escala));
  ESCALAS.filter(e => e >= 50).forEach(e => esc.append(new Option(`1:${e}`, String(e), false, pref.escala === e)));
  esc.addEventListener('change', () => { pref.escala = esc.value ? +esc.value : null; cambio(); });
  const s3 = seccion('3 · Cómo se dibuja', false,
    segmentado<'rayado' | 'macizo'>('estructura cortada', [['rayado', 'Rayado', 'Hormigón: gris con el rayado a 45°'], ['macizo', 'Relleno oscuro', 'Poché: relleno gris oscuro, como en un plano de anteproyecto']], pref.relleno === 'macizo' ? 'macizo' : 'rayado', v => { pref.relleno = v; cambio(); }),
    tilde('interrumpir', 'Interrumpir los pisos tipo en cortes y vistas', 'para las torres altas: se dibujan los dos primeros y los dos últimos y el medio va con líneas de quiebre'),
    lab0('escala', esc), nota('El corte de fachada y sus detalles van siempre a escala de detalle (1:20 a 1:50 y 1:5 o 1:10).'));

  // ---- 4 · hoja y rótulo
  const hoja = el('select'); hoja.setAttribute('aria-label', 'Hoja');
  (['A1', 'A3'] as Formato[]).forEach(f => hoja.append(new Option(f === 'A1' ? 'A1 (841 × 594): para entregar' : 'A3 (420 × 297): para revisar', f, false, pref.formato === f)));
  hoja.addEventListener('change', () => { pref.formato = hoja.value as Formato; cambio(); });
  const autor = el('input', { type: 'text', value: pref.autor || p.alumno || '' }); autor.setAttribute('aria-label', 'Dibujó');
  autor.addEventListener('input', () => { pref.autor = autor.value; cambio(); });
  const curso = el('input', { type: 'text', value: pref.curso ?? '', placeholder: 'materia, cátedra, año' }); curso.setAttribute('aria-label', 'Materia o cátedra');
  curso.addEventListener('input', () => { pref.curso = curso.value; cambio(); });
  const rev = el('input', { type: 'text', value: pref.revision ?? '0' }); rev.setAttribute('aria-label', 'Revisión'); rev.style.width = '4em';
  rev.addEventListener('input', () => { pref.revision = rev.value; cambio(); });
  const s4 = seccion('4 · Hoja y rótulo', false,
    el('div', { className: 'pe-fila' }, lab0('hoja', hoja)),
    segmentado<Orientacion>('orientación', [['auto', 'Automática', 'Cada grupo de láminas como le conviene: lo alto (cortes y vistas de una torre) en vertical, las plantas apaisadas'], ['horizontal', 'Apaisada', 'Todas las láminas apaisadas'], ['vertical', 'Vertical', 'Todas las láminas en vertical']], pref.orientacion ?? 'auto', v => { pref.orientacion = v; cambio(); }),
    segmentado<ModoRotulo>('rótulo', [['abajo', 'Abajo a la derecha', 'IRAM 4508: 185 × 50 mm en la esquina'], ['columna', 'En columna', 'Una franja a la derecha de toda la altura: deja libre la fila de abajo (conviene en A3)']], pref.rotulo ?? 'abajo', v => { pref.rotulo = v; cambio(); }),
    tilde('caratula', 'Carátula con el índice y los datos de la obra', 'con la axonometría si se pide', true),
    el('div', { className: 'pe-fila' }, lab0('dibujó', autor), lab0('materia', curso), lab0('rev.', rev)));

  // ---- 5 · cada dibujo (se llena al ver las láminas)
  const cadaBox = el('div', { className: 'pe-cada' }, nota('Tocá «Ver las láminas» y aparecen acá los dibujos: se puede sacar cada uno, cambiarle el título o la escala.'));
  const s5 = seccion('5 · Cada dibujo', false, cadaBox);
  const pintarCada = (piezas: (Pieza & { clave?: string })[]) => {
    cadaBox.replaceChildren();
    piezas.forEach(pz => {
      const clave = pz.clave ?? pz.dibujo.titulo, aj: AjusteDibujo = pref.ajustes![clave] ?? {};
      const inc = el('input', { type: 'checkbox' }); inc.checked = !aj.quitar; inc.setAttribute('aria-label', `Incluir ${clave}`);
      inc.addEventListener('change', () => { pref.ajustes![clave] = { ...(pref.ajustes![clave] ?? {}), quitar: !inc.checked }; cambio(); });
      const tit = el('input', { type: 'text', value: aj.titulo ?? pz.dibujo.titulo }); tit.setAttribute('aria-label', `Título de ${clave}`);
      tit.addEventListener('change', () => { pref.ajustes![clave] = { ...(pref.ajustes![clave] ?? {}), titulo: tit.value === clave ? undefined : tit.value }; cambio(); });
      const se = el('select'); se.setAttribute('aria-label', `Escala de ${clave}`);
      se.append(new Option('escala automática', '', false, !aj.escala));
      (pz.dibujo.sinEscala ? [] : ESCALAS).forEach(e => se.append(new Option(`1:${e}`, String(e), false, aj.escala === e)));
      se.disabled = !!pz.dibujo.sinEscala;
      se.addEventListener('change', () => { pref.ajustes![clave] = { ...(pref.ajustes![clave] ?? {}), escala: se.value ? +se.value : null }; cambio(); });
      cadaBox.append(el('div', { className: 'pe-fila pe-dibujo' }, inc, tit, se, el('span', { className: 'nota-chica', textContent: pz.dibujo.sinEscala ? 'S/E' : `hoy 1:${pz.escala}` })));
    });
    const quitadas = Object.entries(pref.ajustes ?? {}).filter(([, a]) => a.quitar);
    if (quitadas.length) {
      const volver = el('button', { type: 'button', textContent: `Volver a poner los ${quitadas.length} sacados` });
      volver.addEventListener('click', () => { quitadas.forEach(([k]) => { pref.ajustes![k] = { ...pref.ajustes![k], quitar: false }; }); cambio(); void ver(); });
      cadaBox.append(volver);
    }
  };

  // ---- vista previa
  const previa = el('div', { className: 'pe-previa' });
  const grande = el('canvas', { className: 'pe-grande' }); grande.setAttribute('role', 'img');
  const tira = el('div', { className: 'pe-tira' }); tira.setAttribute('role', 'listbox'); tira.setAttribute('aria-label', 'Láminas');
  const pie = el('div', { className: 'pe-pie nota-chica' });
  previa.append(grande, pie, tira);
  let hojas: Hoja[] = [], actual = 0, ultimas: { piezas: (Pieza & { clave?: string })[]; portada: Pieza | null } | null = null;
  const mostrar = (k: number) => {
    actual = Math.max(0, Math.min(hojas.length - 1, k)); const h = hojas[actual]; if (!h) return;
    const w = Math.max(200, previa.clientWidth - 8);
    dibujarHoja(grande, h, w, () => dibujarHoja(grande, h, w));
    grande.setAttribute('aria-label', `Lámina ${actual + 1} de ${hojas.length}: ${h.nombre}`);
    pie.textContent = `Lámina ${actual + 1} de ${hojas.length} · ${h.nombre}`;
    tira.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-selected', String(i === actual)));
  };

  // ---- armar el juego
  /** la escala que entra en la hoja (en la mejor orientación, si es automática) */
  const escalaHoja = (dd: Dibujo) => (pref.orientacion === 'auto' ? escalaEnHojaAuto(dd, pref.formato, pref.rotulo) : escalaEnHoja(dd, pref.orientacion === 'vertical' ? girada(pref.formato) : pref.formato, pref.rotulo));
  /** la primera escala de la serie a la que el dibujo, armado a esa escala, entra en la hoja */
  const aEscala = (hacer: (e: number) => Dibujo, serie = ESCALAS.filter(e => e >= 50)): Pieza => {
    const e = serie.find(e => escalaHoja(hacer(e)) <= e) ?? serie[serie.length - 1];
    return { dibujo: hacer(e), escala: e };
  };
  const armar = async (): Promise<{ piezas: (Pieza & { clave?: string })[]; portada: Pieza | null } | null> => {
    estadoTxt.textContent = 'Armando los planos…';
    await new Promise(r => setTimeout(r, 30));
    const [{ modelo3DVisible }, L, THREE] = await Promise.all([import('./vista3d'), import('../planos/lineas3d'), import('three')]);
    const raiz = modelo3DVisible();
    // el exo sale del 3D que se está viendo (con la capa del exo prendida)
    const exo: BarraExo[] | null = p.exo && raiz ? L.barrasDel3D(raiz) : null;
    const js: (Pieza & { clave?: string })[] = juegoAEscala(p, pref, dd => escalaHoja(dd), exo);
    let portada: Pieza | null = null;
    const pide3D = pref.axo || pref.aerea || pref.peaton || pref.plantaPersp || (p.exo && pref.exoLaminas !== false);
    const avisos: string[] = [];
    if (pide3D && !raiz) avisos.push('Para las vistas 3D y el exo hace falta la axonometría de la derecha abierta.');
    const sumar = (pz: Pieza & { clave?: string }) => {
      pz.clave = pz.dibujo.titulo;
      const a = pref.ajustes?.[pz.clave]; if (a?.quitar) return null;
      if (a?.titulo) pz.dibujo = { ...pz.dibujo, titulo: a.titulo };
      js.push(pz); return pz;
    };
    if (raiz) {
      const caja = L.cajaEdificio(raiz), c = pref.cuadrante ?? 'SO', nomC = { SO: 'sudoeste', SE: 'sudeste', NE: 'noreste', NO: 'noroeste' }[c], modo = pref.modo3D ?? 'lineas', sombras = !!pref.sombras, pr = pref.proyeccion ?? 'iso', nomPr = pr === 'iso' ? 'Isométrica' : 'Dimétrica';
      const leyenda = (capas: string[]) => (modo === 'sistemas' ? ` · ${capas.filter(k => NOMBRE_SISTEMA3D[k]).map(k => NOMBRE_SISTEMA3D[k]).join(', ')}` : '');
      if (pref.axo) { const dd = L.dibujoLineas(raiz, { camara: L.camaraAxonometrica(caja, c, pr), titulo: 'Axonometría', sub: `${nomPr} desde el ${nomC}${leyenda(Object.keys(NOMBRE_SISTEMA3D))}`, modo, sombras }); portada = sumar({ dibujo: dd, escala: escalaHoja(dd) }); }
      if (pref.aerea) sumar({ dibujo: L.dibujoLineas(raiz, { camara: L.camaraAerea(caja, c), titulo: 'Perspectiva aérea', sub: `Desde el ${nomC}`, extras: L.veredaPara(caja, 6), recuadro: true, modo, sombras }), escala: 0 });
      if (pref.peaton) sumar({ dibujo: L.dibujoLineas(raiz, { camara: L.camaraPeaton(caja, c), titulo: 'Perspectiva de planta baja', sub: 'Desde la vereda, con el ojo a 1,60 m', extras: L.veredaPara(caja), recuadro: true, modo, sombras }), escala: 0 });
      if (pref.plantaPersp) (pref.cortesPersp ?? []).forEach(k => {
        const n = p.niveles[k.nivel] ?? p.niveles[0];
        if (k.tipo === 'planta') {
          const zc = n.cota + 1.2;
          // lo de arriba del corte y lo de abajo de la losa de ese piso no se dibujan: queda la planta sola
          const cortes = [new THREE.Plane(new THREE.Vector3(0, -1, 0), zc), new THREE.Plane(new THREE.Vector3(0, 1, 0), -(n.cota - 0.6))];
          const poche = murosCortados(p, zc).map(pol => pol.map(q => new THREE.Vector3(q.x, zc, -q.y)));
          // los ejes sobre el piso, para ubicarse (en el 3D la planta y va a −z)
          const s0 = caja.getSize(new THREE.Vector3()), cc = caja.getCenter(new THREE.Vector3()), m = Math.max(s0.x, s0.z) * 0.62, y0 = n.cota + 0.02;
          const ejes = ejesDe(p).map(e => (e.dir === 'x' ? { a: new THREE.Vector3(e.v, y0, cc.z - m), b: new THREE.Vector3(e.v, y0, cc.z + m), nombre: e.nombre } : { a: new THREE.Vector3(cc.x - m, y0, -e.v), b: new THREE.Vector3(cc.x + m, y0, -e.v), nombre: e.nombre }));
          sumar({ dibujo: L.dibujoLineas(raiz, { camara: L.camaraPlantaPerspectivada(caja, zc), cortes, poche, ejes, titulo: `Corte perspectivado · ${n.nombre}`, sub: 'La torre cortada a 1,20 m del piso: lo cortado en negro, con los ejes', recuadro: true, modo }), escala: 0 });
        } else {
          // el piso cortado por el medio de la torre (plano y = centro, se mira al norte), con el horizonte a media altura
          const ord = nivelesSobre.map(x => x.n.cota), kk = ord.findIndex(z => Math.abs(z - n.cota) < 1e-6), hP = Math.max(2.6, (ord[kk + 1] ?? n.cota + 3.5) - n.cota);
          const cc = caja.getCenter(new THREE.Vector3()), cY = -cc.z, { camara, planos, dist, z0, z1 } = L.camaraPisoEnCorte(caja, 'x', cY, n.cota, hP);
          // lo cortado en negro: las piezas del corte general por ese plano, dentro de la banda
          const kd = corteArq(p, 'x', cY, '', { escala: 100 });
          const poche: { ext: InstanceType<typeof THREE.Vector3>[]; huecos: InstanceType<typeof THREE.Vector3>[][] }[] = [];
          const v3 = (r: [number, number][]) => r.slice(0, -1).map(([x, y]) => new THREE.Vector3(x, y, -cY + 0.01));
          kd.entidades.forEach(e => { if (e.t !== 'area' || e.capa !== 'corte') return; const r = interPol([e.pts.map(q => [q.x, q.y] as [number, number]), ...(e.huecos ?? []).map(h => h.map(q => [q.x, q.y] as [number, number]))], [[[-1e4, z0], [1e4, z0], [1e4, z1], [-1e4, z1]]]); (r ?? []).forEach(poly => poche.push({ ext: v3(poly[0]), huecos: poly.slice(1).map(v3) })); });
          const dd = L.dibujoLineas(raiz, { camara, cortes: planos, poche, distPlano: dist, titulo: `Piso en corte · ${n.nombre}`, sub: 'Corte perspectivado por el medio de la torre, de frente (se mira al norte); horizonte a media altura del piso; escala en el plano de corte', recuadro: true, modo: modo === 'lineas' ? 'sistemas' : modo });
          const e0 = escalaHoja(dd); sumar({ dibujo: { ...dd, clase: 'corte' }, escala: ESCALAS.find(x => x >= e0) ?? e0 });
        }
      });
      // el despiece por sistemas: una axonometría de cada uno, a la misma escala, en la misma lámina
      if (pref.sistemas) {
        const grupos: [string, string[]][] = [['Estructura de hormigón', ['Muros']], ['Losas y entrepiso', ['Losas', 'Entrepiso']], ['Fachada', ['Fachada', 'Barandas', 'Techo']], ...(p.exo ? [['Exoesqueleto', ['Exoesqueleto']] as [string, string[]]] : [])];
        const cam = L.camaraAxonometrica(caja, c, pr), ds = grupos.map(([t, cs]) => L.dibujoLineas(raiz, { camara: cam, titulo: `Sistema · ${t}`, sub: `${nomPr} desde el ${nomC}`, capas: new Set(cs), modo: modo === 'lineas' ? 'sistemas' : modo, sombras }));
        const e0 = Math.max(...ds.map(dd => escalaHoja(dd))), eS = ESCALAS.find(x => x >= e0 * 2) ?? e0;
        ds.forEach(dd => sumar({ dibujo: dd, escala: eS }));
        void COLOR_SISTEMA;
      }
      // el análisis del exo: planta, alzados, esfuerzos, corte, axonometría del exo solo y los nudos con la tabla de barras
      if (p.exo && pref.exoLaminas !== false && exo?.length) {
        const viento = estado.dir === 'B' ? 'B' : 'A', serie = ESCALAS.filter(x => x >= 100);
        sumar(aEscala(e => plantaExo(p, exo, { escala: e })));
        (['sur', 'este', 'norte', 'oeste'] as const).forEach(l => sumar(aEscala(e => alzadoExo(p, exo, l, { escala: e }), serie)));
        (['sur', 'este'] as const).forEach(l => sumar(aEscala(e => alzadoExo(p, exo, l, { escala: e, esfuerzos: true, viento }), serie)));
        sumar(aEscala(e => corteExo(p, exo, { escala: e }), serie));
        const ax = L.dibujoLineas(raiz, { camara: L.camaraAxonometrica(caja, c, pr), titulo: 'Axonometría del exoesqueleto', sub: `El exo y las losas, ${nomPr.toLowerCase()} desde el ${nomC}`, capas: new Set(['Exoesqueleto', 'Losas']), modo, sombras });
        sumar({ dibujo: { ...ax, clase: 'exo' }, escala: escalaEnHoja(ax, pref.formato, pref.rotulo) });
        sumar(aEscala(e => nudoYTabla(p, exo, { escala: e }), [20, 25, 50]));
      } else if (p.exo && pref.exoLaminas !== false && raiz) avisos.push('Para las láminas del exo prendé la capa del exoesqueleto en la Vista 3D.');
    }
    estadoTxt.textContent = avisos.join(' ');
    if (!js.length) { estadoTxt.textContent = 'No hay dibujos: elegí al menos uno.'; return null; }
    return { piezas: js, portada };
  };
  const fecha = new Date().toLocaleDateString('es-AR');
  const hojasDe = (r: { piezas: Pieza[]; portada: Pieza | null }) => armarLaminas(r.piezas, pref.formato, { obra: p.nombre, autor: pref.autor || p.alumno || '', fecha, curso: pref.curso || undefined, revision: pref.revision || '0' }, { caratula: pref.caratula !== false, portada: r.portada, rotulo: pref.rotulo, datosObra: datosObra(p), orientacion: pref.orientacion ?? 'auto' });
  const ver = async () => {
    const r = await armar(); if (!r) return;
    ultimas = r; hojas = hojasDe(r); sucio = false; bVer.classList.remove('primario');
    tira.replaceChildren();
    hojas.forEach((h, i) => {
      const cv = el('canvas'), b = el('button', { type: 'button', className: 'pe-mini', title: h.nombre }, cv, el('span', { textContent: String(i + 1) }));
      b.setAttribute('role', 'option'); b.setAttribute('aria-label', `Lámina ${i + 1}: ${h.nombre}`);
      b.addEventListener('click', () => mostrar(i));
      tira.append(b); dibujarHoja(cv, h, 110, () => dibujarHoja(cv, h, 110));
    });
    pintarCada(r.piezas); mostrar(Math.min(actual, hojas.length - 1));
    estadoTxt.textContent = `${hojas.length} láminas ${pref.formato}${estadoTxt.textContent ? ' · ' + estadoTxt.textContent : ''}`;
  };
  const listas = async () => { if (sucio || !ultimas) await ver(); return ultimas; };
  bVer.addEventListener('click', () => { void ver(); });
  const bPdf = el('button', { type: 'button', textContent: 'Bajar PDF', className: 'primario' });
  bPdf.addEventListener('click', async () => {
    const r = await listas(); if (!r) return;
    bajar(`${nombreArchivo(p.nombre)}_planos_${pref.formato}.pdf`, pdfDeHojas(hojas, `${p.nombre} · planos`), 'application/pdf');
    estadoTxt.textContent = `PDF con ${hojas.length} láminas ${pref.formato}. Imprimilo a «tamaño real» (sin ajustar a la hoja) para que la escala sea exacta.`;
  });
  const bDxfL = el('button', { type: 'button', textContent: 'Bajar DXF de las láminas', title: 'Las láminas como en el PDF, en milímetros (1 unidad = 1 mm), con recuadro y rótulo' });
  bDxfL.addEventListener('click', async () => {
    const r = await listas(); if (!r) return;
    bajar(`${nombreArchivo(p.nombre)}_laminas_${pref.formato}.dxf`, dxfDeHojas(hojas), 'application/dxf');
    estadoTxt.textContent = `DXF con ${hojas.length} láminas en milímetros, una al lado de la otra (una capa por grosor: P-070 = 0,70 mm…).`;
  });
  const bDxf = el('button', { type: 'button', textContent: 'Bajar DXF del modelo', title: 'Los dibujos en metros (1 unidad = 1 m), con capas por tipo de línea, para seguir dibujando' });
  bDxf.addEventListener('click', async () => {
    const r = await listas(); if (!r) return; const js = r.piezas;
    bajar(`${nombreArchivo(p.nombre)}_planos.dxf`, dxfDeDibujos(js.map(x => x.dibujo), js.find(x => x.escala > 0)?.escala ?? 100), 'application/dxf');
    estadoTxt.textContent = `DXF con ${js.length} dibujos uno al lado del otro, en metros (capas A-CORTE, A-VISTA, A-EJES, A-COTAS…).`;
  });
  const cerrar = el('button', { type: 'button', textContent: 'Cerrar' });
  cerrar.addEventListener('click', () => { d.close(); d.remove(); });
  const opciones = el('div', { className: 'pe-opciones' }, s1, s2, s3, s4, s5);
  const bot = el('div', { className: 'tarjeta-botones' }, bVer, bPdf, bDxfL, bDxf, cerrar);
  cuerpo.append(el('div', { className: 'pe-cuerpo' }, opciones, previa), bot, estadoTxt);
  d.append(cuerpo);
  d.addEventListener('cancel', ev => { ev.preventDefault(); d.close(); d.remove(); });
  d.addEventListener('keydown', ev => { if ((ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') && document.activeElement?.closest('.pe-tira')) { mostrar(actual + (ev.key === 'ArrowRight' ? 1 : -1)); (tira.children[actual] as HTMLElement)?.focus(); ev.preventDefault(); } });
  document.body.append(d); d.showModal();
  void ver();
}
