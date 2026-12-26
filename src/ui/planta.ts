/** Editor de la planta de PB en SVG: grilla, contorno, ejes, muros coloreados por su papel; arrastrar para mover. */
import { CARP_MUROS_DEF } from '../engine/cortePiel';
import { ejeDe, enEje, sobreEje, tramoDeMuro } from '../engine/muroCamino';
import { combinarFormas, ubicarForma, type OpForma } from '../engine/formas';
import { movidosONuevos, traerAdentro, zonaComun } from '../engine/zonaComun';
import { problemaAbertura, ubicarAbertura, type Abertura } from '../engine/aberturas';
import { claveJunta, conEspesor, detectarJuntas, ejeDeMuro, huellasLimpias, lineaReferencia, quienPasa } from '../engine/juntas';
import { conExtension, nudos as nudosMuro } from '../engine/extensiones';
import { seguirUniones } from '../engine/seguirUniones';
import { ACABADOS, ALTO_BARANDA, alternarLado, barandaEnTodo, copiarBarandasARango, ESPESOR_ANTEPECHO, ladoMasCercano, largoBarandas, NOMBRE_ACABADO, NOMBRE_BARANDA, NOMBRE_ESQUINA, puntosDeLado, TIPOS_BARANDA, tramosBaranda, type AcabadoMetal, type EsquinaAntepecho, type TipoBaranda } from '../engine/barandas';
import { medir } from './medidor';
import { copiarLosaARango, fijarCarpinteria, igualarLosas, losaDeCarpinteria } from '../engine/igualarLosas';
import { alinear90, enderezarSilueta } from '../engine/ortogonal';
import { tangenteEntreArcos } from '../engine/tangente';
import { AnilloUnion, GIRO_ANILLO, ESPERA_ANILLO, llegaEnOrto } from '../engine/anilloUnion';
import { avisar, confirmar, pedirTexto, pedirTextoLargo } from './tarjeta';
import { jMuros, nombresLibres, piezaPropia, sacarDePieza, separarPieza, separarPiezasDe, unirEnPieza } from '../engine/piezasGrupos';
import { aportes, datosSeccion, type DatosSeccion } from '../engine/datosPieza';
import { seccionTecho } from './techoCarta';
import { estado, COLORES } from './estado';
import { areaMuro, cajaMuro, dInterior, huecoEn, huella, muroEn, presenteEn as presenteEnTorre, rectangulos, tipoDe, type HuecoLosa, type Muro, type Nivel, type Proyecto } from '../engine/modelo';
import { calarMuro, cerrarVano, fijarPasoGrilla, imanarNodo, inferir, muroDesdeTramo, nodosMuro, seTocan, tuboEnTabiques, type GuiaInferencia, type Punto } from '../engine/dibujo';
import { crearEntrepisoPlanta } from './entrepisoPlanta';
import { LADO_MIN_ASCENSOR, NOMBRE_ARTEFACTO, cajaHueco, ladoMinimo, nuevoArtefacto, rectanguloMinimo, tipoArtefacto, type TipoArtefacto } from '../engine/artefactos';
import { esCirc, esPolig, LADOS_POR_DEFECTO, partes, PARTES, piezaTipo, problemaMedidas, rehacerPieza, TIPOS, type MedidasPieza, type TipoPieza } from '../engine/piezasTipo';
import { aMetros, contornoDesdeCAD, factorUnidad, imanCAD, leerDXFCompleto, murosDesdeCAD, nodosCAD, type Entidad } from '../engine/cad';
import { carpinteriaDeNivel } from '../engine/silueta';
import { esquinasEnNiveles, psiRedondeo } from '../engine/esquinas';
import { MARCO_POR_DEFECTO, NOMBRE_COLOR_MARCO, NOMBRE_SISTEMA, NOMBRE_VIDRIO, type ColorMarco, type SistemaMarco, type TonoVidrio, bandasFachada, calcularPaneleria, moduloFacetas, NOMBRE_MODO, tramoEn, tramosCarpinteria, type ModoCarpinteria, type TramoCarpinteria } from '../engine/carpinteria';
import { aplicarPerfil, nivelBase, PERFILES, tablaDesdePerfil, valorPerfil, type PerfilTorre } from '../engine/perfil_torre';
import { pedirTablaPerfil } from './tablaPerfil';
import { contornoAlViento as contornoViento, medidasAlViento, type CriterioAncho } from '../engine/silueta';
import { adivinarModelo, aplicarModelo, leerOBJ, leerSTL, normalizarModelo } from '../engine/importar3d';
import { montarCorte } from './corteTorre';
import { abrirDesplegado } from './desplegado';
import { conSeccion, envolventeDesdeLosas, seccionesEnvolvente } from '../engine/envolvente';
import { adentro, avisosDiseno, claveSeparadas, rangoNiveles, type AvisoDiseno } from '../engine/avisos';
import { antihorario, FORMAS_LOSA, formaLosa, ladosLosa, salienteEnLado, seCruza, type FormaLosa, type MedidasLosa } from '../engine/losas';
import { prepararSecciones } from '../engine/loft';
import { loftDeNivel, nivelesDeLoft, nuevoIdLoft, problemaLoft, type Loft } from '../engine/loft';
import { tratarEsquinas, type TipoEsquina } from '../engine/contorno';
import { Jreal } from '../engine/mapping';
import { distanciaAlCentro } from '../engine/distanciaCentro';
import { extenderHasta } from '../engine/extender';
import { seccionReal, unionHuellas } from '../engine/seccionPieza';
import { aEscuadra, aTope, criterioDelProyecto, esColumna, rectsEscuadra } from '../engine/escuadra';
import { diferencia } from '../engine/poligonos';
import { ID_EXO, areasInfluencia, cuatroColores, vecindades, type AreasInfluencia } from '../engine/areas';
import { montarColocar, type ApiPlanta } from './colocar';
import { aplicar as aplicarOp, cajaSel, copiarCon, girarLibre, resolver as resolverSel, vacia as vaciaSel, type Seleccion } from '../engine/colocar';
import { enPlanta, ponerPerfil, principales, propiedades as propsPerfil } from '../engine/perfil';
import { datosArco, muroDesdeReceta, recetaArco, recetaEnPlanta, type DatosArco, type Receta } from '../engine/muroCamino';
import { imanDeGuias, montarGuias, opGuias } from './guias';
import { montarTangentes } from './tangentes';
import { buscarIman, ganaIman, marcaIman, rotuloIman, type ImanTangente } from './imanTangente';
import { estirarPunta } from '../engine/editar';
import { esquinasFoto, montarFondo, type FotoArchivo } from './fondo';
import { montarCurva } from './curva';
import { crucesSobre } from '../engine/guias';
import { montarEditorContorno } from './editorContorno';
import { montarCartas } from './cartas';
import { imanes, imanPrendido, NOMBRE_IMAN, ponerImanes, type Iman } from './imanes';
import { distribucion, montarDistribucion, type CampoOrden, type Orden } from './distribucion';
import { herramientasDiseno, registrarJuego, todasLasHerramientas, type Acciones } from './herramientas';
import { irPaso, pasoDiseno, ponerVistaPaso, type IdPaso } from './pasosDiseno';
import { montarManijas } from './manijas';
import { montarFicha } from './fichaHerr';
import { montarElegido } from './elegido';
import { motivoSinGiro } from '../engine/giraLosa';
import { tramoGiro } from '../engine/giroMuro';
import { cambiarGiro, montarGiro } from './giraLosaUi';
import { dibujoAreas, type DibujoAreas } from './areasContorno';
import { hacerMovible, hacerRedimensionable } from './flotantes';
import { borrarGrupo, copiarNodo, espejarNodo, girarNodo, hacerComponente, hacerUnico } from '../engine/grupos';
import { abrirMenuContextual, type EntradaMenu } from './menuContextual';
import { NOMBRE_CLASE, type ClasePieza } from '../engine/modelo';
import { agruparNodos, ancestros, borrarMuros, grupoCerrado, motivoNoEditable, muroFijo, desagruparVarios, hijosGrupo, subgrupos, dentroDe, grupoPorId, muroBloqueado, muroOculto, murosDe, nodoAlTocar } from '../engine/grupos';
import { ajustarContorno, areaSilueta, cajaSilueta, caminoSilueta, copiarVertice, leerDXF, plantaDeNivel, puntosSilueta, type Vertice } from '../engine/silueta';

/** «rótulo <b>valor</b> unidad» con nodos de texto */
function datoPieza(rotulo: string, valor: string, unidad: string): HTMLSpanElement {
  const s = document.createElement('span'), b = document.createElement('b');
  b.textContent = valor; s.append(rotulo, b, unidad);
  return s;
}

const NS = 'http://www.w3.org/2000/svg';
/** en la planta de un nivel, lo que gira con la losa no está donde se dibujó: lo dibuja aparte giraLosaUi.ts, en su lugar */
const presenteEn = (m: Muro, z: number, zFund: number, zTop: number) => presenteEnTorre(m, z, zFund, zTop) && !(m.gira && tramoGiro(m, z));
const el = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}, txt?: string) => {
  const e = document.createElementNS(NS, tag);
  Object.entries(attrs).forEach(([k, v]) => e.setAttribute(k, String(v)));
  if (txt !== undefined) e.textContent = txt;
  return e;
};

export function montarPlanta(cont: HTMLElement) {
  const svg = el('svg', { class: 'planta', role: 'img', 'aria-label': 'Planta con los muros del contraviento' });
  cont.appendChild(svg);
  // elección del nivel cuya planta se muestra
  const rotulo = cont.querySelector('.rotulo') as HTMLElement | null;
  const selNivel = document.createElement('select');
  selNivel.className = 'sel-nivel';
  selNivel.setAttribute('aria-label', 'Planta del nivel');
  selNivel.title = 'Planta del nivel: los muros que no están en ese nivel se ven en gris claro';
  selNivel.addEventListener('change', () => { estado.nivelPlanta = selNivel.value === '' ? null : Number(selNivel.value); dibujar(); estado.avisarSeleccion(); });
  cont.appendChild(selNivel);
  // leyenda de colores (los de la planilla)
  const ley = document.createElement('div');
  ley.className = 'leyenda leyenda-planta';
  // solo lo que hay dibujado, y qué quieren decir las palabras (pedido del usuario, 26/12)
  const quePapel = ([['alma', 'alma'], ['alma der.', 'alma derecha'], ['ala sup.', 'ala superior'], ['ala inf.', 'ala inferior'], ['tubo', 'tubo'], ['perfil', 'perfil'], ['columna', 'columna'], ['fuera del cálculo', 'fuera del cálculo'], ['gira con la losa', 'gira con la losa']] as const).map(([k, t]) => {
    const sp = document.createElement('span'); const i = document.createElement('i'); i.className = 'caja'; i.style.background = COLORES[k]; sp.append(i, t); ley.append(sp); return { k, sp };
  });
  const papelesVistos = new Set<string>();
  const bAlma = document.createElement('button'); bAlma.type = 'button'; bAlma.className = 'enlace ley-que'; bAlma.textContent = '¿Alma y ala?'; bAlma.setAttribute('aria-expanded', 'false');
  const alma = document.createElement('p'); alma.className = 'ley-explica'; alma.hidden = true;
  alma.textContent = 'El alma es el muro paralelo al viento: toma el corte. El ala es el muro perpendicular pegado al alma: hace par y sube mucho la J. Con el otro viento se cambian los papeles.';
  bAlma.addEventListener('click', () => { alma.hidden = !alma.hidden; bAlma.setAttribute('aria-expanded', String(!alma.hidden)); });
  ley.append(bAlma, alma);
  const pintarLeyenda = () => { quePapel.forEach(({ k, sp }) => { sp.hidden = !papelesVistos.has(k); }); bAlma.hidden = ![...papelesVistos].some(k => /^ala|^alma/.test(k)); if (bAlma.hidden) alma.hidden = true; ley.hidden = !papelesVistos.size; };
  cont.appendChild(ley);
  // barra del grupo que se está editando
  const barraCtx = document.createElement('div'); barraCtx.className = 'barra-ctx'; barraCtx.hidden = true;
  const salirCtx = document.createElement('button'); salirCtx.type = 'button'; salirCtx.textContent = 'Salir del grupo'; salirCtx.title = 'Volver al nivel de arriba (también: Esc)';
  salirCtx.addEventListener('click', () => salirDeGrupo());
  const desagCtx = document.createElement('button'); desagCtx.type = 'button'; desagCtx.textContent = 'Desagrupar este'; desagCtx.title = 'Deshace el grupo que se está editando: su contenido queda suelto y elegido';
  desagCtx.addEventListener('click', () => { if (estado.contexto) desagruparElegidos([estado.contexto]); });
  cont.appendChild(barraCtx);
  // barra de lo elegido (lazo o Mayúsculas + clic)
  const barraSel = document.createElement('div'); barraSel.className = 'barra-sel'; barraSel.hidden = true;
  const cuentaSel = document.createElement('span');
  const bSel = (t: string, titulo: string, f: () => void, cls = '') => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.title = titulo; if (cls) b.className = cls; b.addEventListener('click', f); return b; };
  /** lo que ya está entre las herramientas de la planta no se repite en la barra de lo elegido */
  const yaEsta = (c: 'ya' | 'ya-est', b: HTMLButtonElement) => { b.classList.add(c); return b; };
  // lista de lo elegido: cada uno con ✕ para sacarlo del conjunto (sin teclado: lápiz o dedo)
  const listaSel = document.createElement('div'); listaSel.className = 'lista-sel'; listaSel.hidden = true;
  const bLista = document.createElement('button'); bLista.type = 'button'; bLista.className = 'b-lista-sel'; bLista.title = 'Ver lo elegido y sacar uno (también: Mayúsculas + clic sobre el muro)'; bLista.textContent = '▾';
  bLista.addEventListener('click', () => { listaSel.hidden = !listaSel.hidden; armarListaSel(); });
  const armarListaSel = () => {
    listaSel.textContent = '';
    if (listaSel.hidden) return;
    const p = estado.proyecto;
    const item = (txt: string, sacar: () => void) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'chip-sel'; b.title = `Sacar ${txt} de la selección`; b.textContent = `${txt} ✕`; b.addEventListener('click', () => { sacar(); mensaje(`${txt} fuera de la selección.`); estado.avisarPanel(); }); return b; };
    estado.multi.g.forEach(g => listaSel.append(item(`«${grupoPorId(p, g)?.nombre ?? g}»`, () => { estado.multi.g = estado.multi.g.filter(x => x !== g); })));
    estado.multi.m.forEach(id => listaSel.append(item(id, () => { estado.multi.m = estado.multi.m.filter(x => x !== id); if (estado.seleccion === id) estado.seleccion = estado.multi.m[0] ?? null; })));
  };
  /** deshace los grupos y deja elegido lo que tenían adentro (para seguir editándolo); «todo» suelta también los de adentro */
  const desagruparElegidos = (gids: string[], todo = false) => {
    const p0 = estado.proyecto;
    gids = gids.filter(id => grupoPorId(p0, id));
    if (!gids.length) { mensaje('Elegí un grupo para desagrupar.'); return; }
    const sueltos = { m: [] as string[], g: [] as string[] };
    gids.forEach(id => {
      if (todo) sueltos.m.push(...murosDe(p0, id).map(m => m.id));
      else { sueltos.m.push(...p0.muros.filter(m => m.gd === id).map(m => m.id)); sueltos.g.push(...hijosGrupo(p0, id).map(h => h.id)); }
    });
    const nombres = gids.map(id => `«${grupoPorId(p0, id)?.nombre}»`).join(', ');
    let r = { hechos: 0, error: null as string | null };
    estado.cambiar(pp => { r = desagruparVarios(pp, gids, todo); });
    if (r.hechos) {
      const p = estado.proyecto;
      estado.multi = { m: sueltos.m.filter(id => p.muros.some(x => x.id === id)), g: sueltos.g.filter(id => grupoPorId(p, id)) };
      if (gids.includes(estado.contexto ?? '')) estado.contexto = null;
      estado.grupoSel = null;
    }
    mensaje(r.hechos ? `${r.hechos > 1 ? 'Grupos deshechos' : 'Grupo deshecho'}: ${nombres}. Lo que tenían queda elegido. Ctrl+Z deshace.${r.error ? ` (${r.error})` : ''}` : r.error ?? 'No se pudo desagrupar.');
    estado.avisarPanel();
  };
  const bDesagSel = bSel('Desagrupar', 'Deshace los grupos elegidos; sus muros quedan sueltos y elegidos (Ctrl+Mayús+G)', () => desagruparElegidos(estado.multi.g));
  // sacar del cálculo (o volver): las piezas de lo elegido dejan de ir a la hoja J en los dos vientos (clasesPieza.enJ)
  const piezasElegidas = (deGrupo: boolean) => {
    const p = estado.proyecto, ids = new Set<string>();
    if (deGrupo) { if (estado.grupoSel) murosDe(p, estado.grupoSel).forEach(m => ids.add(m.id)); }
    else { estado.multi.m.forEach(id => ids.add(id)); estado.multi.g.forEach(g => murosDe(p, g).forEach(m => ids.add(m.id))); }
    const s = new Set<string>();
    ids.forEach(id => { const m = p.muros.find(x => x.id === id); if (m?.piezaA) s.add(m.piezaA); if (m?.piezaB) s.add(m.piezaB); });
    return [...s];
  };
  const alternarCalculo = (deGrupo: boolean) => {
    const nombres = piezasElegidas(deGrupo);
    if (!nombres.length) { mensaje('Lo elegido no tiene pieza en ningún viento (Diseño → Muros): no entra al cálculo.'); return; }
    const cs = estado.proyecto.clasesPieza ?? {}, adentro = nombres.every(n => cs[n]?.enJ !== false);
    estado.cambiar(pp => {
      const t = (pp.clasesPieza ??= {});
      nombres.forEach(n => { const c0 = { ...(t[n] ?? {}) }; c0.enJ = adentro ? false : null; if ((!c0.clase || c0.clase === 'auto') && c0.enJ !== false) delete t[n]; else t[n] = c0; });
      if (!Object.keys(t).length) delete pp.clasesPieza;
    });
    mensaje(`${nombres.join(', ')}: ${adentro ? 'fuera del cálculo (no van a la hoja J en ningún viento; quedan en gris). Ctrl+Z deshace.' : 'vuelven al cálculo.'}`);
    estado.avisarPanel();
  };
  const tituloFuera = 'Saca del cálculo las piezas de lo elegido: no van a la hoja J en ningún viento y quedan en gris en la planta. Tocá de nuevo para que vuelvan.';
  const bFueraSel = bSel('Sacar del cálculo', tituloFuera, () => alternarCalculo(false));
  const bFueraGrupo = bSel('Sacar del cálculo', tituloFuera, () => alternarCalculo(true));
  const ponerBotonFuera = (b: HTMLButtonElement, deGrupo: boolean) => {
    const ns = piezasElegidas(deGrupo), cs = estado.proyecto.clasesPieza ?? {};
    b.disabled = !ns.length;
    b.textContent = ns.length && ns.every(n => cs[n]?.enJ === false) ? 'Volver al cálculo' : 'Sacar del cálculo';
  };
  barraSel.append(cuentaSel, bLista, bFueraSel,
    yaEsta('ya', bSel('Borrar', 'Borra lo elegido (Supr). Ctrl+Z deshace.', () => borrarElegidos(), 'peligro')),
    bSel('Agrupar', 'Junta lo elegido en un grupo del dibujo (Ctrl+G): no cambia el cálculo', () => agruparElegidos()),
    bDesagSel,
    yaEsta('ya-est', bSel('Unir pieza', 'Une los muros elegidos en una pieza del cálculo (trabajan juntos en los dos vientos; Ctrl+J)', () => unirElegidosEnPieza())),
    yaEsta('ya-est', bSel('Separar piezas', 'Las piezas de los muros elegidos se separan: cada muro pasa a ser una pieza propia en el cálculo (Ctrl+Mayús+J)', () => { void separarElegidas(); })),
    bSel('Soltar', 'Vacía la selección (Esc)', () => { estado.multi = { m: [], g: [] }; estado.avisarPanel(); }));
  barraSel.append(listaSel);
  cont.appendChild(barraSel);
  // barra del grupo elegido: el grupo es un elemento cerrado; se copia, gira y espeja entero
  const barraGrupo = document.createElement('div'); barraGrupo.className = 'barra-sel barra-grupo'; barraGrupo.hidden = true;
  const nombreGrupo = document.createElement('span');
  const conGrupo = (f: (p: import('../engine/modelo').Proyecto, id: string) => string | null | void, ok: string) => {
    const id = estado.grupoSel; if (!id) return;
    let err: string | null | void = null;
    estado.cambiar(pp => { err = f(pp, id); }); estado.limpiarGrupos();
    mensaje(err || estado.avisoGrupos || ok); estado.avisarPanel();
  };
  const duplicarGrupo = (vinculada: boolean) => {
    const id = estado.grupoSel; if (!id) return;
    const ms = murosDe(estado.proyecto, id), x0 = Math.min(...ms.map(m => cajaMuro(m).x0)), x1 = Math.max(...ms.map(m => cajaMuro(m).x1));
    const r: { v: { id: string } | { error: string } | null } = { v: null };
    estado.cambiar(pp => { r.v = copiarNodo(pp, id, +(x1 - x0 + 1).toFixed(2), 0, vinculada); });
    if (r.v && 'id' in r.v) { estado.grupoSel = r.v.id; mensaje(`${vinculada ? 'Copia vinculada' : 'Copia'} de «${grupoPorId(estado.proyecto, id)?.nombre}» a la derecha: arrastrala a su lugar.`); } else if (r.v) mensaje(r.v.error);
    estado.avisarPanel();
  };
  // separar la pieza (cálculo): cada muro pasa a ser una pieza propia; «Desagrupar» solo suelta el dibujo
  const separarLaPieza = async () => {
    const id = estado.grupoSel; if (!id) return;
    const p = estado.proyecto, ms = murosDe(p, id), nombres = [...new Set(ms.map(m => m.piezaA).filter(Boolean))];
    if (nombres.length !== 1) { mensaje(nombres.length ? `El grupo tiene muros de ${nombres.length} piezas (${nombres.join(', ')}): entrá y separá cada una.` : 'Los muros del grupo no son una pieza del cálculo.'); return; }
    const nombre = nombres[0], todos = p.muros.filter(m => m.piezaA === nombre), llegan = todos.filter(m => m.llega);
    const antes = jMuros(todos, 'A'), despues = llegan.reduce((s2, m) => s2 + jMuros([m], 'A'), 0);
    const f2 = (v: number) => v.toFixed(2).replace('.', ',');
    if (!(await confirmar(`Separar la pieza ${nombre}`, `Cada uno de sus ${llegan.length} muros que llegan pasa a ser una pieza propia en el cálculo${todos.length > llegan.length ? ` (los ${todos.length - llegan.length} que no llegan quedan sin pieza)` : ''}: ya no trabajan juntos. J viento A: ${f2(antes)} m⁴ como pieza, ${f2(despues)} m⁴ sumando los muros sueltos (${antes > 0 ? Math.round((1 - despues / antes) * 100) : 0} % menos). Para soltar solo el dibujo, sin tocar el cálculo, usá «Desagrupar». Se puede deshacer.`, 'Separar'))) return;
    const r: { v: { texto: string } | { error: string } } = { v: { error: '' } };
    estado.cambiar(pp => { r.v = separarPieza(pp, nombre); });
    if ('texto' in r.v) { estado.grupoSel = null; estado.seleccion = null; }
    mensaje('texto' in r.v ? r.v.texto : r.v.error); estado.avisarPanel();
  };
  const bDesagTodo = bSel('Desagrupar todo', 'Deshace el grupo y los grupos que tiene adentro: todos sus muros quedan sueltos', () => { if (estado.grupoSel) desagruparElegidos([estado.grupoSel], true); });
  barraGrupo.append(nombreGrupo,
    bSel('Entrar', 'Editar sus elementos (doble clic)', () => { const id = estado.grupoSel; if (!id) return; estado.contexto = id; estado.grupoSel = null; mensaje(`Editando «${grupoPorId(estado.proyecto, id)?.nombre}»: Esc para salir.`); estado.avisarPanel(); }),
    bSel('Desagrupar', 'Deshace el grupo del dibujo: lo que tiene queda suelto y elegido, y la pieza sigue igual en el cálculo (Ctrl+Mayús+G)', () => { if (estado.grupoSel) desagruparElegidos([estado.grupoSel]); }),
    bDesagTodo,
    yaEsta('ya-est', bSel('Unir pieza', 'Todos los muros del grupo pasan a ser una pieza del cálculo (Ctrl+J)', () => { if (estado.grupoSel) unirElegidosEnPieza(murosDe(estado.proyecto, estado.grupoSel).map(m => m.id)); })),
    yaEsta('ya-est', bSel('Separar la pieza', 'Cada muro pasa a ser una pieza propia en el cálculo (ya no trabajan juntos); avisa cuánto J se pierde', () => { void separarLaPieza(); })),
    bSel('Duplicar', 'Copia independiente del grupo entero', () => duplicarGrupo(false)),
    bSel('Copia vinculada', 'Otra copia del mismo componente: si se edita una, cambian todas', () => duplicarGrupo(true)),
    yaEsta('ya', bSel('↺ 90°', 'Girar el grupo 90° (antihorario) alrededor del centro de su caja', () => conGrupo((pp, id) => { girarNodo(pp, id); }, 'Grupo girado 90°.'))),
    yaEsta('ya', bSel('⇋', 'Espejar con un eje vertical por el centro de su caja', () => conGrupo((pp, id) => { espejarNodo(pp, id, 'x'); }, 'Grupo espejado.'))),
    yaEsta('ya', bSel('⇵', 'Espejar con un eje horizontal por el centro de su caja', () => conGrupo((pp, id) => { espejarNodo(pp, id, 'y'); }, 'Grupo espejado.'))),
    bFueraGrupo,
    yaEsta('ya', bSel('Borrar', 'Borra el grupo con todo lo que tiene (Supr)', () => { conGrupo((pp, id) => borrarGrupo(pp, id), 'Grupo borrado. Ctrl+Z deshace.'); estado.grupoSel = null; estado.avisarPanel(); }, 'peligro')));
  cont.appendChild(barraGrupo);
  // opciones del lazo
  /** dibujo de muros: ortogonal (lo normal) o en cualquier ángulo (F8 o el botón «Orto»); los diagonales son perfiles */
  let orto = true;
  /** línea de referencia del muro que se dibuja: el muro a la izquierda de la línea, centrado o a la derecha */
  let refDib: 'izq' | 'eje' | 'der' = (() => { try { const v = localStorage.getItem('torre3d.refDib'); return v === 'izq' || v === 'der' ? v : 'eje'; } catch { return 'eje'; } })();
  /** corrimiento del centro del muro respecto de la línea dibujada a→b (el cuerpo queda del lado elegido) */
  const corrimientoRef = (a: Punto, b: Punto, e: number): Punto => {
    if (refDib === 'eje') return { x: 0, y: 0 };
    const L = Math.hypot(b.x - a.x, b.y - a.y) || 1, nx = -(b.y - a.y) / L, ny = (b.x - a.x) / L, k = (refDib === 'izq' ? 1 : -1) * e / 2;
    return { x: nx * k, y: ny * k };
  };
  /** lado de la referencia de un muro ya armado (para guardarla): de qué lado de su eje quedó la línea dibujada */
  const ladoRef = (m: Muro, linea: [Punto, Punto]): 1 | -1 | null => {
    if (refDib === 'eje') return null;
    const E = ejeDeMuro(m); if (!E) return null;
    const mx = (linea[0].x + linea[1].x) / 2 - (E.a.x + E.b.x) / 2, my = (linea[0].y + linea[1].y) / 2 - (E.a.y + E.b.y) / 2;
    const d = mx * E.n.x + my * E.n.y;
    return Math.abs(d) < 1e-6 ? null : d > 0 ? 1 : -1;
  };
  const opLazo = { forma: 'libre' as 'libre' | 'rect', criterio: 'auto' as 'auto' | 'centro' | 'entero' | 'tocando' };
  const barraLazo = document.createElement('div'); barraLazo.className = 'barra-lazo'; barraLazo.hidden = true;
  const segL = (etq: string, ops: [string, string, string][], get: () => string, set: (v: string) => void) => {
    const w = document.createElement('span'); w.className = 'seg chico'; w.setAttribute('role', 'group'); w.setAttribute('aria-label', etq);
    const pintar = () => w.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === get())));
    ops.forEach(([v, t, tit]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.title = tit; b.dataset.v = v; b.addEventListener('click', () => { set(v); pintar(); }); w.append(b); });
    pintar(); return w;
  };
  barraLazo.append(
    segL('Forma', [['libre', 'Libre', 'Dibujá la forma a mano'], ['rect', 'Rectángulo', 'Arrastrá en diagonal']], () => opLazo.forma, v => { opLazo.forma = v as 'libre' | 'rect'; }),
    segL('Elige', [['auto', 'Auto', 'Libre: centro adentro · Rectángulo: de izquierda a derecha, entero adentro; de derecha a izquierda, tocando'], ['centro', 'Centro', 'Entra el muro con el centro adentro'], ['entero', 'Entero', 'Entra solo el muro entero adentro'], ['tocando', 'Tocando', 'Entra todo lo que toca el lazo']], () => opLazo.criterio, v => { opLazo.criterio = v as typeof opLazo.criterio; }));
  cont.appendChild(barraLazo);
  // opciones de «Dibujar»: espesor y ortogonal
  const barraDib = document.createElement('div'); barraDib.className = 'barra-lazo barra-dib'; barraDib.hidden = true;
  const bOrto = document.createElement('button'); bOrto.type = 'button'; bOrto.title = 'Ortogonal (F8): los muros salen en x o en y. Apagado, en cualquier ángulo (de a 15° con la grilla): quedan como perfiles en diagonal.';
  const pintarOrto = () => { bOrto.textContent = orto ? '⟂ Orto' : '∠ Libre'; bOrto.setAttribute('aria-pressed', String(orto)); };
  bOrto.addEventListener('click', () => { orto = !orto; pintarOrto(); pedirDibujo(); });
  pintarOrto();
  const lEsp = document.createElement('label'); lEsp.className = 'col-campo'; lEsp.append('espesor ');
  const iEsp = document.createElement('input'); iEsp.type = 'text'; iEsp.inputMode = 'decimal'; iEsp.style.width = '48px';
  iEsp.addEventListener('change', () => { const v = Number(iEsp.value.replace(',', '.')); if (v > 0 && v < 5) ultimoEspesor = v; iEsp.value = String(ultimoEspesor).replace('.', ','); });
  lEsp.append(iEsp, ' m');
  const sOrto = document.createElement('span'); sOrto.className = 'seg chico'; sOrto.append(bOrto);
  // línea de referencia (como ArchiCAD): la línea que se dibuja es una cara o el eje del muro; R la cambia
  const segRef = segL('Línea de referencia', [
    ['izq', '◧ cara', 'La línea que dibujás es la cara derecha del muro: el muro queda a la izquierda (mirando hacia donde dibujás). Así se dibuja una planta por su borde exterior.'],
    ['eje', '▭ eje', 'La línea que dibujás es el eje del muro (centrado).'],
    ['der', 'cara ◨', 'La línea que dibujás es la cara izquierda del muro: el muro queda a la derecha.'],
  ], () => refDib, v => { refDib = v as typeof refDib; try { localStorage.setItem('torre3d.refDib', refDib); } catch { /* sin almacenamiento */ } pedirDibujo(); });
  segRef.title = 'Línea de referencia (R): cara, eje o la otra cara. Los muros se enganchan por esa línea y, si cambiás el espesor, esa cara queda quieta.';
  const lAn = document.createElement('label'); lAn.className = 'chico'; lAn.title = 'Al dejar el mouse quieto sobre el nodo de otro muro, un anillo se cierra y ese punto queda tomado: el muro termina exacto ahí. No hace falta esperar: si tocás antes, también se pega.';
  const cAn = document.createElement('input'); cAn.type = 'checkbox'; cAn.checked = estado.anilloUnion;
  cAn.addEventListener('change', () => { estado.anilloUnion = cAn.checked; try { localStorage.setItem('torre3d.anilloUnion', cAn.checked ? '1' : '0'); } catch { /* sin almacenamiento */ } pedirDibujo(); });
  lAn.append(cAn, ' anillo al unir');
  barraDib.append(sOrto, segRef, lEsp, lAn);
  cont.appendChild(barraDib);
  document.addEventListener('keydown', ev => { if ((ev.key === 'r' || ev.key === 'R') && modo === 'dibujar' && !ev.ctrlKey && !ev.metaKey && !(ev.target as HTMLElement).closest?.('input, textarea, select, [contenteditable]')) { ev.preventDefault(); refDib = refDib === 'izq' ? 'eje' : refDib === 'eje' ? 'der' : 'izq'; segRef.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === refDib))); mensaje(refDib === 'eje' ? 'Línea de referencia: el eje del muro.' : `Línea de referencia: una cara; el muro queda a la ${refDib === 'izq' ? 'izquierda' : 'derecha'} de la línea que dibujás.`); pedirDibujo(); } });
  document.addEventListener('keydown', ev => { if (ev.key === 'F8' && modo === 'dibujar') { ev.preventDefault(); orto = !orto; pintarOrto(); mensaje(orto ? 'Ortogonal: los muros salen en x o en y.' : 'Libre: los muros pueden ir en diagonal (de a 15° con la grilla); quedan como perfiles.'); pedirDibujo(); } });
  /** elige los muros iguales al elegido (mismo tipo, largo y espesor), sueltos en el grupo que se edita */
  const elegirIguales = () => {
    const p = estado.proyecto;
    const ref = p.muros.find(x => x.id === (estado.multi.m[0] ?? estado.seleccion));
    if (!ref) { mensaje('Elegí un muro y apretá «Iguales»: se eligen todos los que tienen el mismo tipo, largo y espesor.'); return; }
    // los perfiles se comparan por su sección (área y las dos inercias principales: vale girados o espejados)
    const firma = (m: Muro) => { if (!m.perfil) return null; const pr = propsPerfil(m.perfil), j = principales(pr); return [pr.A, Math.max(j.J1, j.J2), Math.min(j.J1, j.J2)]; };
    const fRef = firma(ref);
    const cerca = (a: number, b: number) => Math.abs(a - b) <= 0.005 * Math.max(1e-6, Math.abs(b));
    const igual = (m: Muro) => tipoDe(m) === tipoDe(ref) && (fRef ? !!firma(m)?.every((v, k) => cerca(v, fRef[k]))
      : Math.abs(m.largo - ref.largo) < 0.005 && Math.abs(m.espesor - ref.espesor) < 0.005 && Math.abs((m.ladoY ?? 0) - (ref.ladoY ?? 0)) < 0.005);
    const ms = p.muros.filter(m => igual(m) && !muroOculto(p, m) && !muroBloqueado(p, m) && nodoAlTocar(p, m, estado.contexto)?.t === 'm').map(m => m.id);
    estado.multi = { m: ms, g: [] }; estado.grupoSel = null;
    mensaje(`${ms.length} muros iguales a ${ref.id} (${fRef ? `perfil de ${fmtN(fRef[0])} m², misma sección` : `${tipoDe(ref)} ${fmtN(ref.largo)} × ${fmtN(ref.espesor)} m`}).`);
    estado.avisarPanel();
  };
  const fmtN = (v: number) => v.toFixed(2).replace('.', ',');
  document.addEventListener('torre:elegir-iguales', elegirIguales);
  barraSel.insertBefore(bSel('Iguales', 'Elige todos los muros con el mismo tipo, largo y espesor (los perfiles, con la misma sección)', elegirIguales), barraSel.lastChild);
  /** junta lo elegido (o el elemento elegido) en un grupo nuevo, dentro del grupo que se está editando */
  function agruparElegidos() {
    const p = estado.proyecto;
    const ms = [...estado.multi.m], gs = [...estado.multi.g];
    if (!ms.length && !gs.length) { const m = p.muros.find(x => x.id === estado.seleccion); const n = m && nodoAlTocar(p, m, estado.contexto); if (n) (n.t === 'g' ? gs : ms).push(n.id); else if (estado.grupoSel) gs.push(estado.grupoSel); }
    const res: { r: { id: string } | { error: string } } = { r: { error: 'Elegí muros o grupos (Mayúsculas + clic o el lazo) para agrupar.' } };
    if (ms.length || gs.length) estado.cambiar(pp => { res.r = agruparNodos(pp, ms, gs, estado.contexto); });
    const r = res.r;
    if ('error' in r) mensaje(r.error); else { estado.grupoSel = r.id; estado.multi = { m: [], g: [] }; mensaje(`Grupo nuevo: «${grupoPorId(estado.proyecto, r.id)?.nombre}». Doble clic para entrar a editarlo.`); estado.avisarPanel(); }
  }
  /** los muros de lo elegido: la selección múltiple (con los muros de sus grupos), el grupo elegido o el muro elegido */
  const murosElegidos = (): string[] => {
    const p = estado.proyecto, ids = new Set<string>(estado.multi.m);
    estado.multi.g.forEach(g => murosDe(p, g).forEach(m => ids.add(m.id)));
    if (!ids.size && estado.grupoSel) murosDe(p, estado.grupoSel).forEach(m => ids.add(m.id));
    if (!ids.size && estado.seleccion) ids.add(estado.seleccion);
    return [...ids];
  };
  /** une en una pieza del cálculo los muros elegidos (pedido del usuario, 04/12: las piezas se arman solo a mano) */
  function unirElegidosEnPieza(ids = murosElegidos()) {
    if (ids.length < 2) { mensaje('Elegí los muros que trabajan juntos (lazo, o Mayús + clic) y tocá «Unir pieza».'); return; }
    const r: { v: { texto: string } | { error: string } } = { v: { error: '' } };
    estado.cambiar(pp => { r.v = unirEnPieza(pp, ids); });
    mensaje('texto' in r.v ? r.v.texto : r.v.error); estado.avisarPanel();
  }
  /** separa las piezas de los muros elegidos (lo contrario de «Unir pieza») */
  async function separarElegidas(ids = murosElegidos()) {
    const p = estado.proyecto, nombres = [...new Set(ids.map(id => p.muros.find(m => m.id === id)?.piezaA).filter((n): n is string => !!n))].filter(n => p.muros.filter(m => m.piezaA === n).length > 1);
    if (!nombres.length) { mensaje('Lo elegido ya son piezas de un solo muro: no hay nada que separar.'); return; }
    if (!(await confirmar(`Separar ${nombres.length === 1 ? `la pieza ${nombres[0]}` : `las piezas ${nombres.join(', ')}`}`, 'Cada muro pasa a ser una pieza propia en el cálculo: ya no trabajan juntos (el J baja). Para soltar solo el dibujo, sin tocar el cálculo, usá «Desagrupar». Se puede deshacer.', 'Separar'))) return;
    const r: { v: { texto: string } | { error: string } } = { v: { error: '' } };
    estado.cambiar(pp => { r.v = separarPiezasDe(pp, ids); });
    mensaje('texto' in r.v ? r.v.texto : r.v.error); estado.avisarPanel();
  }
  document.addEventListener('keydown', ev => {
    if (!(ev.ctrlKey || ev.metaKey) || ev.key.toLowerCase() !== 'j' || (ev.target as HTMLElement).closest?.('input, textarea, select, [contenteditable]') || !cont.isConnected || cont.closest('[hidden]')) return;
    ev.preventDefault();
    if (ev.shiftKey) void separarElegidas(); else unirElegidosEnPieza();
  });
  /** lo copiado con Ctrl+C (o «Copiar» del menú): qué y desde qué punto (el centro de su caja) */
  let portapapeles: { sel: Seleccion; ref: { x: number; y: number }; contexto: string | null } | null = null;
  /** dónde está el puntero en la planta (para pegar ahí) */
  let ultimoPunto: { x: number; y: number } | null = null;
  const copiarAlPortapapeles = (): boolean => {
    const s0 = apiPlanta.seleccion();
    if (vaciaSel(s0)) return false;
    const ids = resolverSel(estado.proyecto, s0).ids, ms = estado.proyecto.muros.filter(m => ids.has(m.id));
    if (!ms.length) return false;
    const k = cajaSel(estado.proyecto, s0);
    portapapeles = { sel: s0, ref: { x: (k.x0 + k.x1) / 2, y: (k.y0 + k.y1) / 2 }, contexto: estado.contexto };
    mensaje(`Copiado: ${ms.length} muro${ms.length > 1 ? 's' : ''}. Ctrl+V lo pega donde está el puntero (clic derecho → «Pegar acá» también).`);
    return true;
  };
  const pegarEn = (q: { x: number; y: number } | null) => {
    const c = portapapeles; if (!c) return;
    if ((c.contexto ?? null) !== (estado.contexto ?? null)) { mensaje('Lo copiado es de otro grupo: salí o entrá al mismo grupo para pegarlo.'); return; }
    const dest = q ?? { x: c.ref.x + 1, y: c.ref.y - 1 };
    let err: string | null = null, copia: Seleccion | null = null;
    estado.cambiar(pp => { const r = copiarCon(pp, c.sel, estado.contexto, { t: 'mover', dx: aj(dest.x - c.ref.x), dy: aj(dest.y - c.ref.y) }, false); if ('error' in r) err = r.error; else copia = r.copia; });
    if (err) { mensaje(err); return; }
    if (copia) { estado.multi = copia; estado.grupoSel = null; estado.seleccion = null; }
    mensaje('Pegado. Ctrl+V pega otra; Ctrl+Z deshace.'); estado.avisarPanel();
  };
  const salirDeGrupo = () => { const g = grupoPorId(estado.proyecto, estado.contexto); estado.grupoSel = g?.id ?? null; estado.contexto = g?.padre ?? null; mensaje(estado.contexto ? `Editando «${grupoPorId(estado.proyecto, estado.contexto)?.nombre}».` : 'De vuelta en la planta.'); estado.avisarPanel(); };
  document.addEventListener('keydown', ev => {
    if ((modo !== 'mover' && modo !== 'lazo') || (ev.target as HTMLElement).closest?.('input, textarea, select, [contenteditable], .grilla-caja')) return;
    if (ev.key === 'Delete' || ev.key === 'Backspace') { ev.preventDefault(); borrarElegidos(); return; }
    // Ctrl+C / Ctrl+V: copiar lo elegido y pegarlo donde está el puntero (sin armar grupos), como en CAD (solo con la planta a la vista)
    const plantaVisible = svg.isConnected && svg.getClientRects().length > 0;
    if (plantaVisible && (ev.ctrlKey || ev.metaKey) && (ev.key === 'c' || ev.key === 'C') && !String(window.getSelection?.() ?? '')) { if (copiarAlPortapapeles()) ev.preventDefault(); return; }
    if (plantaVisible && (ev.ctrlKey || ev.metaKey) && (ev.key === 'v' || ev.key === 'V') && portapapeles) { ev.preventDefault(); pegarEn(ultimoPunto); return; }
    if ((ev.ctrlKey || ev.metaKey) && (ev.key === 'a' || ev.key === 'A')) {
      ev.preventDefault();
      const p = estado.proyecto, zN = nivelActualZ(), ms = new Set<string>(), gs = new Set<string>();
      p.muros.forEach(m => { if (muroOculto(p, m) || muroBloqueado(p, m) || !zN(m)) return; const n = nodoAlTocar(p, m, estado.contexto); if (n) (n.t === 'm' ? ms : gs).add(n.id); });
      estado.multi = { m: [...ms], g: [...gs] }; estado.grupoSel = null;
      mensaje(`Todo elegido: ${ms.size + gs.size} elementos.`); estado.avisarPanel(); return;
    }
    if (ev.key === 'Escape') {
      if (lazo) { lazo = null; dibujar(); return; }
      if (estado.multi.m.length || estado.multi.g.length) { estado.multi = { m: [], g: [] }; estado.seleccion = null; estado.avisarPanel(); return; }
      if (estado.contexto) { salirDeGrupo(); return; }
      if (estado.grupoSel || estado.seleccion) { estado.grupoSel = null; estado.seleccion = null; estado.avisarPanel(); dibujar(); }
      return;
    }
    if ((ev.ctrlKey || ev.metaKey) && (ev.key === 'g' || ev.key === 'G')) {
      ev.preventDefault();
      const p = estado.proyecto;
      if (ev.shiftKey) {
        // lo elegido: los grupos de la selección, el grupo elegido, el del muro tocado o, adentro de uno, el que se edita
        const m = p.muros.find(x => x.id === estado.seleccion), n = m && nodoAlTocar(p, m, estado.contexto);
        const gs = estado.multi.g.length ? estado.multi.g : estado.grupoSel ? [estado.grupoSel] : n?.t === 'g' ? [n.id] : estado.contexto ? [estado.contexto] : [];
        desagruparElegidos(gs); return;
      }
      void p; agruparElegidos();
    }
  });
  // herramientas: mover (arrastrar muros) o dibujar (dos clics por muro, encadenados; Esc termina)
  let modo: 'mover' | 'dibujar' | 'calibrar' | 'silueta' | 'insertar' | 'calar' | 'lazo' | 'colocar' | 'entrepiso' = 'mover';
  // vigas, ábacos y capiteles (entrepisoPlanta.ts); se arma con la barra de herramientas
  let entP: ReturnType<typeof crearEntrepisoPlanta> | null = null;
  // pieza tipo a insertar (biblioteca)
  let insTipo: TipoPieza = 'C';
  const insMed: MedidasPieza = { h: 4, b: 2, e: 0.2, giro: 0 };
  /** las últimas medidas usadas de cada tipo: volver a un tipo no las pisa con las de fábrica */
  const medPorTipo = new Map<string, MedidasPieza>();
  let iNivel = 0;
  let arrastreV: number | null = null;
  /** herramienta «recta tangente entre arcos»: el próximo toque en un tramo recto de la losa (o la carpintería) lo acomoda */
  let modoTangente = false;
  /** herramienta «barandas»: cada toque en un borde de la losa le pone o le saca la baranda a ese lado */
  let modoBaranda = false;
  /** herramienta «Balcón o retiro»: cada toque en un lado de la losa saca (o mete) un rectángulo de esa profundidad */
  let modoBalcon = false;
  const bal = { sale: 1.2, ancho: null as number | null, todos: false };
  /** las herramientas alrededor de la planta (distribucion.ts); se completa cuando están todas */
  let dist = null as ReturnType<typeof montarDistribucion> | null;
  let man = null as ReturnType<typeof montarManijas> | null;
  let cuadroAcomodar = 0;
  /** vértice del contorno elegido (para escribir sus coordenadas o borrarlo desde el panel) */
  let vSel: number | null = null;
  /** en el modo «Silueta»: se edita el contorno de la losa (false) o el de la carpintería (true) */
  let editaCarp = false;
  /** lo elegido en «Esquinas de la torre» (vive mientras la página está abierta) */
  /** loft de losas en armado: la otra losa (cota), las intermedias que también mandan, tipo, giro y si escribe B y L */
  /** losa desde cero: forma y medidas elegidas, lado para salientes, y el contorno que se dibuja a mano (null: no se dibuja) */
  const dc = { abierto: null as boolean | null, forma: 'rect' as FormaLosa, med: { ...FORMAS_LOSA.rect.def } as MedidasLosa, bl: true, lado: 0, ancho: 4, prof: 1.5, centro: null as number | null, orto: true,
    /** qué se muestra en fantasma sobre la planta antes de aplicarlo (null: nada) */
    previa: null as 'forma' | 'sacar' | 'meter' | null };
  let trazo: Punto[] | null = null, trazoCursor: Punto | null = null;
  /** sumar o restar una forma a la losa: la forma va con el cursor hasta que se toca dónde queda */
  const fs = { abierto: false, op: 'sumar' as OpForma, forma: 'circulo' as FormaLosa, med: { ...FORMAS_LOSA.circulo.def, B: 6, L: 6 } as MedidasLosa, giro: 0, todos: false, activa: false, c: null as Punto | null, aMano: false };
  /** perfil de la torre: la sección abierta y el punto elegido */
  const pfLosas = { abierto: false, sel: null as number | null }, pfEnv = { abierto: true, sel: null as number | null };
  const techoAb = { abierto: false };
  const lft = { abierto: false, otra: null as number | null, medias: [] as number[], tipo: 'recto' as 'recto' | 'suave', giro: 0, bl: true };
  const esq = { abierto: false, tipo: 'redondeada' as TipoEsquina, a: 2, b: 2, que: 'losa' as 'ambas' | 'losa' | 'carpinteria', queCarp: 'carpinteria' as 'ambas' | 'losa' | 'carpinteria', todos: true };
  let calib: Punto[] = [];
  let inicio: Punto | null = null, cursor: Punto | null = null, iman = '';
  /**
   * indicación de la herramienta activa: qué hacer ahora, en una línea sobre la leyenda (en una tablet no hay globos de
   * ayuda al pasar el mouse). Se puede ocultar (✕) y volver a prender con «?» en la barra.
   */
  const indic = document.createElement('div'); indic.className = 'indicacion-planta'; indic.setAttribute('role', 'status');
  const indicTxt = document.createElement('span'), indicX = document.createElement('button');
  indicX.type = 'button'; indicX.textContent = '✕'; indicX.title = 'Ocultar las indicaciones (se vuelven a prender con «?», abajo a la izquierda)'; indicX.setAttribute('aria-label', 'Ocultar las indicaciones');
  indic.append(indicTxt, indicX);
  let conIndic = (() => { try { return localStorage.getItem('torre3d.indicaciones') !== '0'; } catch { return true; } })();
  const INDIC: Record<'mover' | 'dibujar' | 'calibrar' | 'silueta' | 'insertar' | 'calar' | 'lazo' | 'colocar' | 'entrepiso', string> = {
    entrepiso: 'Entrepiso: viga recta en dos toques o en arco en tres (J cambia la justificación); ábaco y capitel en la columna que tocás; «Tipo de losa» para la losa y las vigas de borde. Tocá uno hecho para elegirlo y arrastrá sus puntas o su medio · Supr lo borra · Esc sale.',
    mover: 'Elegir: tocá un muro y arrastralo (flechas: 5 cm). El fondo corre la vista; Mayúsculas + arrastrar elige varios.',
    lazo: 'Lazo: dibujá un lazo alrededor de lo que querés elegir (entra todo muro con el centro adentro). Mayúsculas suma, Alt saca, Supr borra lo elegido.',
    dibujar: 'Dibujar muros: tocá el inicio y el fin; sale horizontal o vertical y se pega a otros muros. Sigue encadenado: doble clic (o Esc) termina. También podés escribir el largo y Enter.',
    calibrar: 'Calibrar el calco: tocá dos puntos de la imagen y escribí la distancia real entre ellos.',
    silueta: 'Losa: arrastrá los vértices (□) de la losa o de la carpintería. En la carta: formas (con vista previa), dibujarla a mano, balcones, loft y herramientas de CAD. Esc sale.',
    insertar: 'Insertar: elegí la pieza y sus medidas en la carta y tocá la planta donde va (el centro de la pieza). Cada toque inserta otra con las mismas medidas; Esc sale.',
    calar: 'Calar: tocá el muro donde va el vano (puerta, ventana o hueco). Tocá un vano hecho para moverlo o sacarlo. Esc sale.',
    colocar: 'Colocar: elegí un muro, un grupo o varios con el lazo y usá la carta (mover, copiar, girar, espejar, matriz).',
  };
  /** qué hacer, paso por paso, con cada herramienta de transformar o acotar (la carta chica dice solo el paso que sigue) */
  const INDIC_COLOCAR: Partial<Record<string, string>> = {
    mover: 'Mover con punto base: 1) tocá un punto de lo elegido (una esquina, un medio o el centro); 2) tocá adónde va ese punto. Los dos se pegan a esquinas, medios y centros.',
    copiar: 'Copiar con punto base: 1) tocá un punto de lo elegido (una esquina, un medio o el centro); 2) tocá adónde va ese punto. Cada toque más pone otra copia; «Cancelar» termina.',
    'girar-libre': 'Girar: escribí el ángulo en la carta y tocá el centro del giro.',
    espejar: 'Simetría: tocá dos puntos del eje. Con «dejar el original» queda una copia del otro lado; sin eso, lo elegido pasa al otro lado.',
    escalar: 'Escalar: escribí el factor en la carta (2 = el doble) y tocá el punto que queda quieto.',
    cota: 'Cotas: tocá el primer punto, el segundo y dónde va la línea de cota (se pegan a esquinas, medios y centros de los muros). La cota sigue al muro si se mueve.',
    medir: 'Medir: tocá dos puntos y se ve la distancia. No queda nada dibujado.',
    camino: 'Trazá tocando los puntos: tramos rectos; con «arco», un punto de paso y el final; con «Bézier», dos puntos de control y el final. «Terminar» (o Enter) lo deja hecho.',
  };
  const INDIC_ENT: Record<'losa' | 'viga' | 'abaco' | 'capitel', string> = {
    losa: 'Tipo de losa: elegí en la carta el tipo y el espesor por tramos de niveles, y las vigas de borde.',
    viga: 'Viga: tocá una punta y después la otra (se pegan a muros, columnas, ejes y guías). Una ya hecha: tocala y arrastrala entera o de una punta; se borra desde la carta.',
    abaco: 'Ábaco: tocá la columna que lo lleva; queda en todos sus niveles. Uno ya hecho: tocalo para cambiarlo o borrarlo desde la carta.',
    capitel: 'Capitel: tocá la columna que lo lleva; queda en todos sus niveles. Uno ya hecho: tocalo para cambiarlo o borrarlo desde la carta.',
  };
  const INDIC_HUECO = 'Hueco en la losa: tocá dos esquinas opuestas. Uno ya hecho: tocalo y arrastralo para moverlo, o de una esquina para cambiar su tamaño; se borra desde la carta.';
  const INDIC_TRAZO = 'Dibujar la losa: tocá los vértices uno por uno (se pegan a la grilla; con «a 90°», un lado casi horizontal o vertical queda exacto; con Mayúsculas, siempre). Tocá el primero o Enter para cerrar · Retroceso borra el último · Esc cancela.';
  const indicar = (t: string) => { indicTxt.textContent = t; indic.hidden = !conIndic || !t; bIndic.hidden = conIndic; dist?.pedir(); };
  indicX.addEventListener('click', () => { conIndic = false; try { localStorage.setItem('torre3d.indicaciones', '0'); } catch { /* sin almacenamiento */ } indic.hidden = true; bIndic.hidden = false; bIndic.setAttribute('aria-pressed', 'false'); });
  const bIndic = document.createElement('button'); bIndic.type = 'button'; bIndic.textContent = '?'; bIndic.className = 'b-indic';
  bIndic.title = 'Indicaciones: qué hacer con la herramienta elegida (una línea sobre la planta)'; bIndic.setAttribute('aria-label', 'Indicaciones de las herramientas');
  bIndic.addEventListener('click', () => { conIndic = true; try { localStorage.setItem('torre3d.indicaciones', conIndic ? '1' : '0'); } catch { /* sin almacenamiento */ } bIndic.setAttribute('aria-pressed', String(conIndic)); indicar(INDIC[modo]); });
  /**
   * avisos de diseño (tabique fuera de la losa, carpintería afuera, B × L distinto de la losa…): se recalculan cuando
   * cambia el proyecto (no en cada cuadro de un arrastre); botón con la cantidad y una carta con la lista
   */
  let avisos: AvisoDiseno[] = [], revAvisos = -1;
  const bAvisos = document.createElement('button'); bAvisos.type = 'button'; bAvisos.className = 'b-avisos';
  bAvisos.title = 'Avisos de diseño: lo que conviene revisar (tocá uno para ir al nivel y al muro)';
  const panelAv = document.createElement('div'); panelAv.className = 'calco-panel avisos-panel'; panelAv.hidden = true;
  let avAbierto = false;
  bAvisos.addEventListener('click', () => { avAbierto = !avAbierto; armarAvisos(); });
  // los avisos se calculan un momento después de dibujar (tardan, y antes demoraban cada cambio: copiar, mover…); al
  // llegar se actualizan el chip y la marca de los muros, sin volver a dibujar la planta
  let relojAvisos = 0;
  const marcaAvisos = (lista: AvisoDiseno[]) => {
    const z = estado.proyecto.niveles[iNivel]?.cota ?? 0;
    return new Set(lista.filter(a => a.muros && (a.tipo === 'sin-pieza' || a.cotas.some(c => Math.abs(c - z) < 1e-6))).flatMap(a => a.muros!));
  };
  function recalcularAvisosLuego() {
    if ((estado.revision ?? 0) === revAvisos) return;
    clearTimeout(relojAvisos);
    relojAvisos = window.setTimeout(() => {
      recalcularAvisos();
      const con = marcaAvisos(avisos);
      svg.querySelectorAll<SVGGElement>('g[data-muro]').forEach(g => g.classList.toggle('con-aviso', con.has(g.dataset.muro ?? '')));
    }, 180);
  }
  function recalcularAvisos() {
    const rev = estado.revision ?? 0;
    if (rev === revAvisos) return;
    revAvisos = rev;
    try { avisos = avisosDiseno(estado.proyecto, estado.calculo?.asig?.papeles as Record<string, { A?: string; B?: string }> | undefined); } catch { avisos = []; }
    bAvisos.textContent = avisos.length ? `⚠ ${avisos.length}` : '✓';
    bAvisos.classList.toggle('hay', avisos.length > 0);
    bAvisos.setAttribute('aria-label', avisos.length ? `${avisos.length} avisos de diseño` : 'Sin avisos de diseño');
    if (avAbierto) armarAvisos();
    dist?.pedir();
  }
  function armarAvisos() {
    panelAv.hidden = !avAbierto; bAvisos.setAttribute('aria-pressed', String(avAbierto));
    pedirAcomodar();
    if (!avAbierto) return;
    panelAv.replaceChildren();
    const t = document.createElement('b'); t.textContent = avisos.length ? `Avisos de diseño (${avisos.length})` : 'Avisos de diseño'; panelAv.append(t);
    if (!avisos.length) { const p0 = document.createElement('p'); p0.className = 'nota-losa'; p0.textContent = 'Nada para revisar: los tabiques apoyan en la losa, la carpintería está adentro y la planilla usa las medidas de la losa.'; panelAv.append(p0); }
    avisos.forEach(a => {
      const d = document.createElement('div'); d.className = 'aviso-item';
      const tx = document.createElement('span'); tx.textContent = a.texto;
      const ar = document.createElement('span'); ar.className = 'nota-losa'; ar.textContent = a.arreglo;
      d.append(tx, ar);
      if (a.muro || a.cotas.length) {
        const ver = document.createElement('button'); ver.type = 'button'; ver.textContent = 'Ver';
        ver.title = a.cotas.length ? `Ir ${rangoNiveles(estado.proyecto, a.cotas.slice(0, 1))}${a.muro ? ` y elegir ${a.muro}` : ''}` : `Elegir ${a.muro}`;
        ver.addEventListener('click', () => {
          if (a.cotas.length) { const z = [...a.cotas].sort((x, y) => y - x)[0]; const iPB = estado.proyecto.niveles.reduce((k, x, i) => (x.cota >= 0 ? i : k), -1); estado.nivelPlanta = Math.abs((estado.proyecto.niveles[iPB]?.cota ?? 0) - z) < 1e-6 ? null : z; }
          if (a.muro) { estado.grupoSel = null; estado.seleccion = a.muro; estado.avisarPanel(); }
          dibujar();
        });
        d.append(ver);
      }
      if (a.tipo === 'fuera-losa' && a.muros?.length) {
        const ad = document.createElement('button'); ad.type = 'button'; ad.textContent = 'Llevar adentro';
        ad.title = 'Corre lo mínimo cada muro para que quede sobre la losa de todos los pisos por donde pasa'; ad.addEventListener('click', () => traer(a.muros!, true));
        d.append(ad);
      }
      // muros que se tocan en piezas distintas: unirlos (a mano, con este botón) o dejarlos separados a propósito
      if (a.tipo === 'se-tocan' && a.muros && a.muros.length > 1) {
        const u = document.createElement('button'); u.type = 'button'; u.textContent = 'Unir pieza';
        u.title = `Une ${a.muros.join(', ')} en una pieza del cálculo (trabajan juntos en los dos vientos). «Separar piezas» lo deshace.`;
        u.addEventListener('click', () => unirElegidosEnPieza(a.muros!));
        const sep = document.createElement('button'); sep.type = 'button'; sep.textContent = 'Dejar separadas';
        sep.title = 'Van separados a propósito (con junta, o así los calcula la cátedra): queda anotado en el proyecto y deja de avisar. Ctrl+Z deshace.';
        sep.addEventListener('click', () => estado.cambiar(pp => {
          const ms = a.muros!.map(id => pp.muros.find(x => x.id === id)).filter((m): m is Muro => !!m);
          const s = new Set(pp.separadasAdrede ?? []);
          ms.forEach((x, i) => ms.slice(i + 1).forEach(y => { if (x.piezaA !== y.piezaA && seTocan(x, y)) s.add(claveSeparadas(x.id, y.id)); }));
          pp.separadasAdrede = [...s].sort();
        }));
        d.append(u, sep);
      }
      // un muro que no toma viento a propósito (un núcleo solo de gravedad): se marca y deja de avisar
      if (a.tipo === 'sin-pieza' && a.muro) {
        const g = document.createElement('button'); g.type = 'button'; g.textContent = 'Es solo de gravedad';
        g.title = `${a.muro} no toma viento a propósito (lleva solo peso): deja de avisar. Se desmarca en la columna «Solo gravedad» de la hoja T3D Muros`;
        g.addEventListener('click', () => estado.cambiar(pp => { const m = pp.muros.find(x => x.id === a.muro); if (m) m.soloGravedad = true; }));
        d.append(g);
      }
      panelAv.append(d);
    });
  }
  const ponerModo = (m: typeof modo) => { if (m !== 'silueta') { modoTangente = false; modoBaranda = false; modoBalcon = false; dc.previa = null; } if (m !== 'mover' && m !== 'lazo' && m !== 'colocar') { col.cerrar(); gui.cerrar(); tan.cerrar(); if (edc.activo()) edc.cerrar(); cur.cerrar(false); fon.cerrar(); fonTrabaja = false; } modo = m; lazo = null; bLazo.setAttribute('aria-pressed', String(m === 'lazo')); svg.classList.toggle('con-lazo', m === 'lazo'); inicio = null; calib = []; pintarLosaCarp(m); svg.classList.toggle('dibujando', m === 'dibujar' || m === 'calibrar'); svg.classList.toggle('editando-silueta', m === 'silueta'); panelSil.hidden = m !== 'silueta'; bIns.setAttribute('aria-pressed', String(m === 'insertar')); panelIns.hidden = m !== 'insertar'; svg.classList.toggle('dibujando', m === 'dibujar' || m === 'calibrar' || m === 'insertar'); if (m === 'insertar') armarPanelIns(); bCalar.setAttribute('aria-pressed', String(m === 'calar')); if (m !== 'calar') bArt?.setAttribute('aria-pressed', 'false'); panelCal.hidden = m !== 'calar'; svg.classList.toggle('calando', m === 'calar'); previaCalar = null; abSel = null; vanoSel = null; arrAb = null; arrHueco = null; if (m === 'calar') armarPanelCal(); if (m === 'entrepiso') entP?.activar(); else if (entP?.activo) entP.desactivar(); svg.classList.toggle('dibujando', svg.classList.contains('dibujando') || m === 'entrepiso'); dibujar(); indicar(m === 'calar' && calQue === 'losa' ? INDIC_HUECO : m === 'entrepiso' && entP ? INDIC_ENT[entP.que] : INDIC[m]); requestAnimationFrame(() => acomodar()); dist?.pedir(); };
  // calcar un plano: imagen de fondo con escala (dos clics y la medida real), posición y transparencia
  const bCalco = document.createElement('label');
  bCalco.className = 'boton';
  bCalco.textContent = 'Importar…';
  bCalco.title = 'Plano de fondo para ubicar los elementos: DXF de AutoCAD (con capas e imán a los nodos), PDF o imagen (PNG, JPG).';
  const inCalco = document.createElement('input');
  inCalco.type = 'file'; inCalco.accept = '.dxf,.pdf,image/png,image/jpeg,image/*'; inCalco.hidden = true;
  bCalco.append(inCalco);
  inCalco.addEventListener('change', async () => {
    const f = inCalco.files?.[0]; if (!f) return;
    const ext = f.name.toLowerCase().split('.').pop();
    if (ext === 'dxf') { inCalco.value = ''; cargarDXF(f.name, await f.text()); return; }
    if (ext === 'pdf') { inCalco.value = ''; await cargarPDF(f); return; }
    try { await fon.cargar(f, f.name); mensaje(`${f.name}: de fondo. «Escala con dos puntos» le da su medida real.`); } catch { mensaje(`${f.name}: el navegador no pudo leer esa imagen (probá con JPG o PNG).`); }
    inCalco.value = '';
  });
  // ---- DXF de fondo: capas, uso de cada capa e imán a sus nodos
  const dock = document.createElement('div');
  dock.className = 'dock-planta';
  cont.appendChild(dock);
  // clic en el título de un panel: se pliega o se despliega
// (en todas las cartas, también las sueltas: un toque en el título las pliega y deja libre la planta)
  // (lo hace cartas.ts: montarCartas, más abajo)
  const panelCad = document.createElement('div');
  panelCad.className = 'calco-panel cad-panel';
  panelCad.hidden = true;
  dock.appendChild(panelCad);
  const COLOR_USO: Record<string, string> = { referencia: 'var(--dim)', muros: 'var(--ink)', losa: 'var(--ink2)', 'carpintería': 'var(--carpinteria)' };
  function cargarDXF(nombre: string, texto: string) {
    const d = leerDXFCompleto(texto);
    if (!d.entidades.length) { mensaje(`${nombre}: no tiene líneas, polilíneas ni círculos en la sección de entidades.`); return; }
    const { factor, unidad } = factorUnidad(d);
    const ents = aMetros(d.entidades, factor);
    const adivinar = (c: string) => (/muro|tabiq|wall|column|pilar|estruct/i.test(c) ? 'muros' : /carp|cerram|facha|vidri|ventan/i.test(c) ? 'carpintería' : /losa|slab|forjado|borde/i.test(c) ? 'losa' : 'referencia') as 'referencia' | 'muros' | 'losa' | 'carpintería';
    const capas = Object.fromEntries(d.capas.map(c => [c, { ver: true, uso: adivinar(c) }]));
    estado.cad = { archivo: nombre, unidad, omitidas: d.omitidas, ents, capas, nodos: [] };
    recalcularNodos();
    armarPanelCad(); dibujar();
    mensaje(`${nombre}: ${ents.length} entidades en ${d.capas.length} capas, en ${unidad}${d.unidad === 'desconocida' ? ' (unidad estimada por el tamaño)' : ''}.`);
  }
  function recalcularNodos() {
    const c = estado.cad; if (!c) return;
    c.nodos = Object.keys(c.capas).filter(k => c.capas[k].ver).flatMap(k => nodosCAD(c.ents.filter(e => e.capa === k)).map(n => ({ ...n, capa: k })));
  }
  const mensaje = (t: string) => { const e = document.getElementById('mensaje'); if (!e) return; e.textContent = t; e.classList.remove('nuevo'); void e.offsetWidth; e.classList.add('nuevo'); };
  /** muros que se mueven junto con «m»: el grupo de dibujo elegido, o si no, su pieza agrupada */
  const enMultiM = (m: Muro) => estado.multi.m.includes(m.id) || estado.multi.g.some(g => dentroDe(estado.proyecto, m, g));
  const compas = (m: Muro): string[] => {
    const p = estado.proyecto;
    let ids: string[];
    // lo elegido (lazo, Mayúsculas + clic) se mueve todo junto
    if (enMultiM(m)) ids = [...new Set([...estado.multi.m, ...estado.multi.g.flatMap(g => murosDe(p, g).map(o => o.id))])];
    else if (estado.grupoSel && estado.grupoSel !== estado.contexto && dentroDe(p, m, estado.grupoSel)) ids = murosDe(p, estado.grupoSel).map(o => o.id);
    else if (grupoCerrado(p, m, estado.contexto)) ids = murosDe(p, grupoCerrado(p, m, estado.contexto)!.id).map(o => o.id);   // un grupo cerrado se mueve entero
    else ids = m.grupo ? p.muros.filter(o => o.grupo === m.grupo).map(o => o.id) : [m.id];
    // los tramos de un muro calado van juntos (los dos lados del vano)
    const set = new Set(ids);
    for (let cambio = true; cambio;) {
      cambio = false;
      p.muros.forEach(o => {
        const par = o.vano?.con;
        if (!par) return;
        if (set.has(o.id) && !set.has(par)) { set.add(par); cambio = true; }
        if (set.has(par) && !set.has(o.id)) { set.add(o.id); cambio = true; }
      });
    }
    return [...set].filter(id => { const o = p.muros.find(x => x.id === id); return o && !muroBloqueado(p, o); });
  };
  /** forma y criterio del lazo: libre o rectángulo; centro adentro, entero adentro o tocando (automático: rectángulo de izquierda a derecha = entero, de derecha a izquierda = tocando) */
  const esquinasMuro = (m: Muro): Punto[] => { const k = cajaMuro(m); return [{ x: k.x0, y: k.y0 }, { x: k.x1, y: k.y0 }, { x: k.x1, y: k.y1 }, { x: k.x0, y: k.y1 }]; };
  const cruzan = (a: Punto, b: Punto, c: Punto, d: Punto) => { const o = (p: Punto, q: Punto, r: Punto) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x)); return o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b); };
  const tocaPol = (m: Muro, pol: Punto[]) => {
    const e = esquinasMuro(m);
    if (e.some(q => dentroPol(q, pol)) || pol.some(q => dentroPol(q, e))) return true;
    for (let i = 0; i < pol.length; i++) for (let j = 0; j < 4; j++) if (cruzan(pol[i], pol[(i + 1) % pol.length], e[j], e[(j + 1) % 4])) return true;
    return false;
  };
  /** el muro está en la planta del nivel a la vista */
  const nivelActualZ = () => { const p = estado.proyecto; const z = p.niveles[iNivel]?.cota ?? 0, zF = p.niveles.at(-1)?.cota ?? 0, zT = p.niveles[0]?.cota ?? 0; return (m: Muro) => presenteEn(m, z, zF, zT); };
  /** lazo en curso (puntos en metros) y si suma, saca o reemplaza la selección */
  let lazo: { pts: Punto[]; op: 'nuevo' | 'suma' | 'saca' } | null = null;
  const rectPol = (a: Punto, b: Punto): Punto[] => [{ x: a.x, y: a.y }, { x: b.x, y: a.y }, { x: b.x, y: b.y }, { x: a.x, y: b.y }];
  const dentroPol = (q: Punto, pol: Punto[]) => { let c = false; for (let i = 0, j = pol.length - 1; i < pol.length; j = i++) { const a = pol[i], b = pol[j]; if ((a.y > q.y) !== (b.y > q.y) && q.x < ((b.x - a.x) * (q.y - a.y)) / (b.y - a.y) + a.x) c = !c; } return c; };
  /** lo que queda adentro del lazo: muros con el centro adentro; un grupo, si todos sus muros visibles quedan adentro */
  const elegirConLazo = (pol: Punto[], op: 'nuevo' | 'suma' | 'saca', criterio: 'centro' | 'entero' | 'tocando' = 'centro') => {
    const p = estado.proyecto, zN = nivelActualZ();
    const visible = (m: Muro) => !muroOculto(p, m) && dentroDe(p, m, estado.contexto) && zN(m);
    const cumple = (m: Muro) => criterio === 'centro' ? dentroPol(m, pol) : criterio === 'entero' ? esquinasMuro(m).every(q => dentroPol(q, pol)) : tocaPol(m, pol);
    const adentro = new Set(p.muros.filter(m => visible(m) && cumple(m)).map(m => m.id));
    const ms = new Set<string>(), gs = new Set<string>();
    let bloqueados = 0;
    p.muros.forEach(m => {
      if (!adentro.has(m.id)) return;
      const n = nodoAlTocar(p, m, estado.contexto);
      if (!n) return;
      if (muroBloqueado(p, m)) { bloqueados++; return; }
      if (n.t === 'm') ms.add(n.id);
      else if (criterio === 'tocando' || murosDe(p, n.id).filter(visible).every(o => adentro.has(o.id))) gs.add(n.id);
    });
    if (op === 'nuevo') estado.multi = { m: [...ms], g: [...gs] };
    else if (op === 'suma') estado.multi = { m: [...new Set([...estado.multi.m, ...ms])], g: [...new Set([...estado.multi.g, ...gs])] };
    else estado.multi = { m: estado.multi.m.filter(id => !ms.has(id)), g: estado.multi.g.filter(id => !gs.has(id)) };
    estado.grupoSel = null;
    const n = estado.multi.m.length + estado.multi.g.length;
    mensaje(n ? `${n} elegidos${bloqueados ? ` (${bloqueados} bloqueados quedaron afuera)` : ''}: Supr para borrar · Ctrl+G para agrupar · Esc para soltar.` : bloqueados ? `Los ${bloqueados} muros del lazo están bloqueados.` : criterio === 'centro' ? 'El lazo no encerró ningún muro: tiene que quedar adentro el centro de cada uno.' : criterio === 'entero' ? 'Ningún muro quedó entero adentro del rectángulo.' : 'El rectángulo no tocó ningún muro.');
    estado.avisarPanel();
  };
  /** borra lo elegido: la selección múltiple, o si no, el grupo o el muro elegido */
  const borrarElegidos = () => {
    const p = estado.proyecto;
    let ids: string[] = [...estado.multi.m];
    estado.multi.g.forEach(g => ids.push(...murosDe(p, g).map(m => m.id)));
    if (!ids.length && estado.grupoSel) ids = murosDe(p, estado.grupoSel).map(m => m.id);
    if (!ids.length && estado.seleccion) { const m = p.muros.find(x => x.id === estado.seleccion); const g = m && grupoCerrado(p, m, estado.contexto); ids = g ? murosDe(p, g.id).map(x => x.id) : [estado.seleccion]; }
    if (!ids.length) { mensaje('No hay nada elegido para borrar.'); return; }
    const r = { b: 0, s: 0 };
    estado.cambiar(pp => { const x = borrarMuros(pp, ids); r.b = x.borrados; r.s = x.bloqueados; });
    estado.multi = { m: [], g: [] }; estado.grupoSel = null; estado.seleccion = null; estado.limpiarGrupos();
    mensaje(r.b === 0 && r.s ? 'Está bloqueado 🔒: desbloquealo en el Esquema para borrarlo.' : `${r.b === 1 ? 'Se borró un muro' : `Se borraron ${r.b} muros`}${r.s ? ` (${r.s} bloqueados no se tocaron)` : ''}. Ctrl+Z para deshacer.`);
    estado.avisarPanel();
  };
  /** elige los muros que no entran al cálculo: no llegan a la fundación o quedan fuera del molde en los dos vientos */
  const elegirFueraDelCalculo = () => {
    const p = estado.proyecto, pap = estado.calculo.asig?.papeles ?? {};
    const ms = p.muros.filter(m => !m.gira?.tramos.length && !muroOculto(p, m) && !muroBloqueado(p, m) && dentroDe(p, m, estado.contexto) && (!m.llega || ((pap[m.id]?.A ?? 'fuera del cálculo') === 'fuera del cálculo' && (pap[m.id]?.B ?? 'fuera del cálculo') === 'fuera del cálculo')));
    estado.multi = { m: ms.map(m => m.id), g: [] }; estado.grupoSel = null;
    mensaje(ms.length ? `${ms.length} muros fuera del cálculo elegidos: Supr para borrarlos.` : 'No hay muros fuera del cálculo.');
    estado.avisarPanel();
  };
  document.addEventListener('torre:borrar-elegidos', borrarElegidos);
  document.addEventListener('torre:elegir-fuera', elegirFueraDelCalculo);
  /** toca un muro con Mayúsculas o Ctrl (o con «Elegir varios»): suma o saca su grupo o el muro de la selección múltiple */
  const alternarMulti = (m: Muro) => {
    const nodo = nodoAlTocar(estado.proyecto, m, estado.contexto);
    if (!nodo) return;
    const lista = nodo.t === 'g' ? estado.multi.g : estado.multi.m;
    const i = lista.indexOf(nodo.id);
    // si había un muro elegido con un clic (sin estar en el conjunto), entra primero al conjunto
    const s0 = estado.seleccion && estado.seleccion !== m.id ? estado.proyecto.muros.find(x => x.id === estado.seleccion) : undefined;
    const n0 = s0 && nodoAlTocar(estado.proyecto, s0, estado.contexto);
    if (n0 && !estado.multi.m.length && !estado.multi.g.length) (n0.t === 'g' ? estado.multi.g : estado.multi.m).push(n0.id);
    const saca = i >= 0;
    if (saca) lista.splice(i, 1); else lista.push(nodo.id);
    if (saca && estado.seleccion === m.id) estado.seleccion = estado.multi.m[0] ?? null;
    const n = estado.multi.g.length + estado.multi.m.length;
    mensaje(n ? `${saca ? 'Sacado' : 'Sumado'} ${nodo.t === 'g' ? `«${grupoPorId(estado.proyecto, nodo.id)?.nombre}»` : nodo.id}: ${n} elegido${n > 1 ? 's' : ''}. Mayús + clic suma o saca; Esc suelta todo.` : 'Selección vacía.');
    estado.avisarPanel();
  };
  async function cargarPDF(f: File) {
    try {
      const { pdfAImagen } = await import('./pdf');
      const { url } = await pdfAImagen(f);
      await fon.cargar(await (await fetch(url)).blob(), f.name); URL.revokeObjectURL(url);
      mensaje(`${f.name}: primera página como imagen de fondo. Ajustá la escala con «Escala con dos puntos».`);
    } catch (e) { mensaje(`No se pudo leer el PDF: ${String(e)}`); }
  }
  function armarPanelCad() {
    const c = estado.cad;
    panelCad.hidden = !c;
    panelCad.replaceChildren();
    if (!c) return;
    const tit = document.createElement('b'); tit.textContent = `Plano: ${c.archivo}`;
    const info = document.createElement('span'); info.className = 'nota chica'; info.textContent = `${c.ents.length} entidades · ${c.unidad}${c.omitidas ? ` · ${c.omitidas} bloques o textos sin leer` : ''}`;
    const lista = document.createElement('div'); lista.className = 'capas-cad';
    Object.entries(c.capas).forEach(([nombre, cfg]) => {
      const fila = document.createElement('div'); fila.className = 'capa-cad';
      const ver = document.createElement('input'); ver.type = 'checkbox'; ver.checked = cfg.ver; ver.title = 'Mostrar la capa (y usar sus nodos para el imán)';
      ver.addEventListener('change', () => { cfg.ver = ver.checked; recalcularNodos(); dibujar(); });
      const n = document.createElement('span'); n.textContent = nombre; n.title = `${c.ents.filter(e => e.capa === nombre).length} entidades`;
      const sel = document.createElement('select'); sel.title = 'Para qué se usa la capa';
      ['referencia', 'muros', 'losa', 'carpintería'].forEach(u => { const o = document.createElement('option'); o.value = u; o.textContent = u === 'muros' ? 'muros y columnas' : u; sel.append(o); });
      sel.value = cfg.uso; sel.style.borderLeft = `4px solid ${COLOR_USO[cfg.uso]}`;
      sel.addEventListener('change', () => { cfg.uso = sel.value as typeof cfg.uso; armarPanelCad(); dibujar(); });
      fila.append(ver, n, sel);
      lista.append(fila);
    });
    const deUso = (u: string) => c.ents.filter(e => c.capas[e.capa]?.uso === u && c.capas[e.capa]?.ver);
    const boton = (t: string, titulo: string, f: () => void) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.title = titulo; b.addEventListener('click', f); return b; };
    const bMuros = boton('Crear muros y columnas', 'Los pares de líneas paralelas (8 a 60 cm) y los rectángulos cerrados de las capas «muros» pasan a ser tabiques; los círculos, columnas. Después se arman las piezas.', () => {
      const nuevos = murosDesdeCAD(deUso('muros'), new Set(estado.proyecto.muros.map(m => m.id)));
      if (!nuevos.length) { mensaje('No encontré muros en las capas marcadas como «muros» (pares de líneas paralelas, rectángulos o círculos).'); return; }
      // cada muro importado es una pieza propia: las piezas que trabajan juntas las une el usuario
      estado.cambiar(() => { const libre = nombresLibres(estado.proyecto); nuevos.forEach(m => piezaPropia(estado.proyecto, m, libre)); estado.proyecto.muros = [...estado.proyecto.muros, ...nuevos]; });
      mensaje(`Se crearon ${nuevos.length} elementos, cada uno como una pieza propia. Para los que trabajan juntos (una T, un núcleo), elegilos y tocá «Unir pieza».`);
    });
    const contorno = (u: 'losa' | 'carpintería') => boton(u === 'losa' ? 'Usar como losa' : 'Usar como carpintería', u === 'losa' ? 'El contorno cerrado más grande de las capas «losa» pasa a ser la silueta de este nivel.' : 'El contorno cerrado más grande de las capas «carpintería» pasa a ser la carpintería de este nivel: su caja da a máx y b máx.', () => {
      const v = contornoDesdeCAD(deUso(u));
      if (!v) { mensaje(`No hay un contorno cerrado (polilínea cerrada) en las capas marcadas como «${u}».`); return; }
      estado.cambiar(() => { const n = estado.proyecto.niveles[iNivel]; if (u === 'losa') n.silueta = v.map(q => ({ ...q })); else { soltarCarp(n); n.carpinteria = v.map(q => ({ ...q })); } });
    });
    const quitar = boton('Quitar plano', 'Saca el dibujo de fondo (lo creado con él queda)', () => { estado.cad = null; armarPanelCad(); dibujar(); });
    const acciones = document.createElement('div'); acciones.className = 'acciones-cad';
    acciones.append(bMuros, contorno('losa'), contorno('carpintería'), quitar);
    panelCad.append(tit, info, lista, acciones);
  }
  // silueta del piso: mover vértices, doble clic en un borde agrega uno, clic derecho en un vértice lo borra
  const bSil = document.createElement('button');
  bSil.type = 'button'; bSil.textContent = 'Losa';
  bSil.title = 'Losa y carpintería de este piso: formas de arranque, dibujarla a mano, balcones, loft y herramientas de CAD. Se edita el contorno de la losa o de la carpintería de este piso: arrastrar los vértices, doble clic en un borde para agregar uno, clic derecho en un vértice para borrarlo. También se importa de AutoCAD (DXF).';
  bSil.addEventListener('click', () => { if (modo === 'silueta' && !editaCarp) { ponerModo('mover'); return; } editaCarp = false; vSel = null; if (modo === 'silueta') { pintarLosaCarp(modo); armarPanelSil(); dibujar(); } else ponerModo('silueta'); });
  // la carpintería, con botón propio: la misma carta, del lado «Carpintería» (tramos, por piso o envolvente, panelería)
  const bCarp = document.createElement('button');
  bCarp.type = 'button'; bCarp.textContent = 'Carpintería';
  bCarp.title = 'Carpintería (el contorno al que le pega el viento): por tramos (sin, por piso o envolvente), plana o curva, panelería; o a mano, piso por piso';
  bCarp.addEventListener('click', () => { if (modo === 'silueta' && editaCarp) { ponerModo('mover'); return; } editaCarp = true; vSel = null; if (modo === 'silueta') { pintarLosaCarp(modo); armarPanelSil(); dibujar(); } else ponerModo('silueta'); });
  function pintarLosaCarp(m: string) { bSil.setAttribute('aria-pressed', String(m === 'silueta' && !editaCarp)); bCarp.setAttribute('aria-pressed', String(m === 'silueta' && editaCarp)); }
  /** pestaña de la carta de la losa (se recuerda en este navegador) */
  let pestLosa: 'forma' | 'altura' | 'cad' = (() => { try { const v = localStorage.getItem('torre3d.pestLosa'); return v === 'altura' || v === 'cad' ? v : 'forma'; } catch { return 'forma'; } })();
  const panelSil = document.createElement('div');
  panelSil.className = 'calco-panel silueta-panel';
  panelSil.hidden = true;
  dock.appendChild(panelSil);
  /** editar a mano la carpintería de un piso que calcula un tramo la suelta (los tramos dejan de recalcularla) */
  const soltarCarp = (n: Nivel) => { const t = tramoEn(estado.proyecto, n.cota); if (t && t.modo !== 'sin' && !n.carpManual && !estado.proyecto.carpinteriaFija) { n.carpManual = true; delete n.carpinteriaPartida; mensaje(`Carpintería de ${n.nombre} editada a mano: el tramo ya no la recalcula. Para volver, «Volver a atar» en la carta.`); } };
  /** la silueta del nivel a la vista, como propia (si heredaba, se copia al editarla) */
  /** ver en la planta el nivel k (como el selector de planta) */
  const irANivel = (k: number) => { const p = estado.proyecto, iPB = p.niveles.reduce((j, x, i) => (x.cota >= 0 ? i : j), -1); estado.nivelPlanta = k === iPB ? null : p.niveles[k].cota; dibujar(); estado.avisarSeleccion(); };
  /** la sección de la envolvente en el nivel i (si la piel va por secciones y este piso es una): se edita en la planta */
  const seccionEnv = (i: number) => {
    const p = estado.proyecto, n = p.niveles[i], env = p.envolvente;
    if (!n || !env || !seccionesEnvolvente(env) || n.carpManual || p.carpinteriaFija || tramoEn(p, n.cota)?.modo !== 'continua') return null;
    return env.secciones!.find(x => Math.abs(x.cota - n.cota) < 1e-6) ?? null;
  };
  const siluetaPropia = (): Vertice[] => {
    const n = estado.proyecto.niveles[iNivel];
    if (editaCarp) {
      const sec = seccionEnv(iNivel);
      if (sec) return sec.v;                                   // editar la sección de la envolvente (no suelta el piso)
      soltarCarp(n);
      if (!n.carpinteria || n.carpinteria.length < 3) n.carpinteria = (carpinteriaDeNivel(estado.proyecto, iNivel)?.v ?? plantaDeNivel(estado.proyecto, iNivel).silueta).map(v => ({ ...v }));
      return n.carpinteria;
    }
    if (!n.silueta || n.silueta.length < 3) n.silueta = plantaDeNivel(estado.proyecto, iNivel).silueta.map(v => ({ ...v }));
    return n.silueta;
  };
  /** los vértices que se están editando (losa o carpintería), propios o heredados */
  const verticesEd = (): Vertice[] => (editaCarp ? seccionEnv(iNivel)?.v ?? carpinteriaDeNivel(estado.proyecto, iNivel)?.v ?? plantaDeNivel(estado.proyecto, iNivel).silueta : plantaDeNivel(estado.proyecto, iNivel).silueta);
  /** la relación losa ↔ carpintería, a la vista: si la carpintería sigue a las losas (tramos) se puede fijar */
  function estadoCarpLosas(): HTMLElement[] {
    const p = estado.proyecto, tramos = tramosCarpinteria(p).length > 0;
    const l = (t: string) => { const x = document.createElement('span'); x.className = 'estado-carp'; x.textContent = t; return x; };
    const bt = (t: string, ti: string, f: () => void) => { const x = document.createElement('button'); x.type = 'button'; x.textContent = t; x.title = ti; x.addEventListener('click', f); return x; };
    const fila = (...xs: HTMLElement[]) => { const d = document.createElement('div'); d.className = 'fila-acciones'; d.append(...xs); return d; };
    if (tramos && !p.carpinteriaFija) return [l('carpintería: sigue a las losas (por tramos); si cambiás una losa, se recalcula'),
      fila(bt('Fijar la carpintería', 'La carpintería queda como está ahora: las losas se editan (a mano, perfil, loft, planos de corte) sin tocarla. Los avisos dicen si queda fuera de una losa o sobre un vacío.', () => estado.cambiar(pp => { pp.carpinteriaFija = true; })))];
    if (tramos) return [l('carpintería: fija; las losas se editan sin tocarla'),
      fila(bt('Que siga a las losas', 'Los tramos vuelven a calcular la carpintería con las losas de ahora (se pierde la carpintería fija)', () => estado.cambiar(pp => { delete pp.carpinteriaFija; })))];
    const hay = p.niveles.some(n => n.carpinteria && n.carpinteria.length >= 3);
    return [l(hay ? 'carpintería: dibujada a mano, independiente de las losas' : 'sin carpintería: el viento toma el borde de la losa')];
  }
  /**
   * importar un 3D (STL u OBJ) y cortarlo por piso: la planta de cada nivel sale del corte del modelo a su cota. Se
   * confirman la unidad y el eje vertical (adivinados), los niveles (los de ahora o nuevos cada tantos metros), a dónde
   * va la forma (losa y carpintería o solo carpintería) y B y L
   */
  function importar3D(): HTMLElement {
    const l = document.createElement('label'); l.className = 'boton'; l.textContent = 'Importar un 3D (STL/OBJ)…';
    l.title = 'Un modelo 3D de la torre (Rhino, SketchUp, Revit, Blender: STL u OBJ). Se corta a la altura de cada nivel y cada corte es la planta de ese piso.';
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.stl,.obj'; inp.hidden = true; l.append(inp);
    inp.addEventListener('change', async () => {
      const f = inp.files?.[0]; inp.value = ''; if (!f) return;
      let tris: Float32Array;
      try { tris = /\.obj$/i.test(f.name) ? leerOBJ(await f.text()) : leerSTL(await f.arrayBuffer()); }
      catch (e) { await avisar('error', 'No se pudo leer el 3D', e instanceof Error ? e.message : String(e)); return; }
      const g = adivinarModelo(tris);
      const d = document.createElement('dialog'); d.className = 'tarjeta';
      const ins = document.createElement('span'); ins.className = 'insignia pregunta'; ins.textContent = '?'; ins.setAttribute('aria-hidden', 'true');
      const cuerpo = document.createElement('div'); cuerpo.className = 'tarjeta-cuerpo'; d.append(ins, cuerpo);
      const h2t = document.createElement('h2'); h2t.textContent = 'Cortar el 3D por piso';
      const info = document.createElement('p');
      const sel = (rot: string, ops: [string, string][], val: string) => { const s2 = document.createElement('select'); ops.forEach(([v, t]) => s2.append(new Option(t, v, false, v === val))); const lb = document.createElement('label'); lb.className = 'campo-linea importar-3d-campo'; lb.append(`${rot} `, s2); return { lb, s2 }; };
      const un = sel('Unidad del archivo', [['m', 'metros'], ['cm', 'centímetros'], ['mm', 'milímetros']], g.unidad);
      const ej = sel('Eje vertical', [['z', 'z (Rhino, la mayoría de los STL)'], ['y', 'y (SketchUp, Blender, muchos OBJ)']], g.eje);
      const nv = sel('Niveles', [['actuales', 'cortar en los niveles de ahora'], ['nuevos', 'niveles nuevos desde PB, cada…']], estado.proyecto.niveles.filter(x => x.cota > 0).length > 1 ? 'actuales' : 'nuevos');
      const hp = document.createElement('input'); hp.type = 'text'; hp.inputMode = 'decimal'; hp.value = '3,5'; hp.style.width = '64px'; hp.setAttribute('aria-label', 'Altura de cada piso (m)');
      const cada = document.createElement('span'); cada.append(hp, ' m'); nv.lb.append(cada);
      const verCada = () => { cada.hidden = nv.s2.value !== 'nuevos'; };
      nv.s2.addEventListener('change', verCada); verCada();
      const de = sel('La forma va a', [['ambas', 'la losa y la carpintería'], ['carpinteria', 'solo la carpintería (el vidrio)']], 'ambas');
      const bl = sel('B y L de cada nivel', [['caja', 'su caja (el ancho)'], ['area', 'igual área (plantas curvas)'], ['', 'no tocarlos']], 'caja');
      const medir = () => { const m = normalizarModelo(tris, un.s2.value as 'm', ej.s2.value as 'z'); info.textContent = `${f.name}: ${(tris.length / 9).toLocaleString('es-AR')} triángulos · ${m.ancho.toFixed(1).replace('.', ',')} × ${m.largo.toFixed(1).replace('.', ',')} m en planta y ${m.alto.toFixed(1).replace('.', ',')} m de alto. Si las medidas no dan, cambiá la unidad o el eje.`; return m; };
      un.s2.addEventListener('change', medir); ej.s2.addEventListener('change', medir); medir();
      const fila = document.createElement('div'); fila.className = 'tarjeta-botones';
      const ok = document.createElement('button'); ok.type = 'button'; ok.className = 'primario'; ok.textContent = 'Cortar e importar';
      const no = document.createElement('button'); no.type = 'button'; no.textContent = 'Cancelar';
      fila.append(ok, no);
      const nota = document.createElement('p'); nota.className = 'nota-losa'; nota.textContent = 'El modelo se centra en planta (el centro de su caja va al centro de la planta) y su base va a PB. Cada nivel toma el corte del modelo apenas arriba de su piso. Se puede deshacer.';
      cuerpo.append(h2t, info, un.lb, ej.lb, nv.lb, de.lb, bl.lb, nota, fila);
      document.body.append(d); d.showModal();
      no.addEventListener('click', () => { d.close(); d.remove(); });
      d.addEventListener('cancel', () => d.remove());
      ok.addEventListener('click', () => {
        const m = medir();
        const alt = parseFloat(hp.value.replace(',', '.'));
        let inf: ReturnType<typeof aplicarModelo> | null = null;
        estado.cambiar(pp => { inf = aplicarModelo(pp, m, { niveles: nv.s2.value as 'actuales' | 'nuevos', alturaPiso: Number.isFinite(alt) ? alt : 3.5, destino: de.s2.value as 'ambas' | 'carpinteria', bl: (bl.s2.value || null) as CriterioAncho | null }); });
        d.close(); d.remove();
        const r = inf as ReturnType<typeof aplicarModelo> | null;
        if (r) mensaje(`3D cortado en ${r.cortados} niveles (${m.alto.toFixed(1).replace('.', ',')} m de alto)${r.sinCorte.length ? `; sin corte (arriba del modelo): ${r.sinCorte.slice(0, 4).join(', ')}${r.sinCorte.length > 4 ? '…' : ''}` : ''}${r.varias.length ? `; con varias piezas se tomó la más grande en ${r.varias.length} ${r.varias.length === 1 ? 'nivel' : 'niveles'}` : ''}${r.conHuecos.length ? `; los patios o huecos del corte no se pasan (${r.conHuecos.length} ${r.conHuecos.length === 1 ? 'nivel' : 'niveles'}): agregalos como huecos de losa` : ''}.`);
      });
    });
    return l;
  }
  /** los lados casi a 90° de la losa a la vista, exactos */
  const enderezarLosa = () => {
    let k = 0; const nom = estado.proyecto.niveles[iNivel].nombre;
    estado.cambiar(pp => { const nv = pp.niveles[iNivel]; if (!nv.silueta || nv.silueta.length < 3) nv.silueta = plantaDeNivel(pp, iNivel).silueta.map(q => ({ ...q })); k = enderezarSilueta(nv.silueta as never); });
    mensaje(k ? `${k} ${k === 1 ? 'lado quedó' : 'lados quedaron'} a 90° en la losa de ${nom} (los casi horizontales o verticales, hasta 10°; los arcos no se tocan).` : `La losa de ${nom} no tiene lados casi ortogonales para enderezar.`);
  };
  function armarPanelSil() {
    const p = estado.proyecto, n = p.niveles[iNivel];
    if (!n) return;
    const pl = plantaDeNivel(p, iNivel);
    const caja = cajaSilueta(pl.silueta);
    panelSil.replaceChildren();
    const b = (t: string) => { const x = document.createElement('b'); x.textContent = t; return x; };
    const linea = (t: string) => { const x = document.createElement('span'); x.textContent = t; return x; };
    const boton = (t: string, f: () => void, titulo = '') => { const x = document.createElement('button'); x.type = 'button'; x.textContent = t; x.title = titulo; x.addEventListener('click', f); return x; };
    const dxf = document.createElement('label'); dxf.className = 'boton'; dxf.textContent = 'Importar DXF…';
    dxf.title = 'Polilínea cerrada de AutoCAD (LWPOLYLINE), con arcos. Se pide la unidad del dibujo y se centra en la planta.';
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.dxf'; inp.hidden = true; dxf.append(inp);
    inp.addEventListener('change', async () => {
      const f = inp.files?.[0]; inp.value = ''; if (!f) return;
      const cs = leerDXF(await f.text());
      if (!cs.length) { await avisar('error', 'El DXF no tiene contornos', 'No hay polilíneas cerradas (LWPOLYLINE). En AutoCAD: PEDIT → Juntar → Cerrar.'); return; }
      const mayor = cs.map(c => ({ c, a: areaSilueta(c) })).sort((x, y) => y.a - x.a)[0].c;   // el contorno más grande
      const ext = cajaSilueta(mayor);
      const guess = Math.max(ext.B, ext.L) > 2000 ? 'mm' : Math.max(ext.B, ext.L) > 200 ? 'cm' : 'm';
      const u = ((await pedirTexto('Unidad del dibujo', `Escribí m, cm o mm. El contorno mide ${ext.B.toFixed(1)} × ${ext.L.toFixed(1)} en el DXF.`, guess, 'Importar')) ?? '').trim().toLowerCase();
      const factor = u === 'mm' ? 0.001 : u === 'cm' ? 0.01 : u === 'm' ? 1 : NaN;
      if (!isFinite(factor)) return;
      estado.cambiar(() => { const nv = estado.proyecto.niveles[iNivel]; const c = ajustarContorno(mayor, factor, true); const sec = editaCarp ? seccionEnv(iNivel) : null; if (sec) sec.v = c; else if (editaCarp) { soltarCarp(nv); nv.carpinteria = c; } else nv.silueta = c; });
    });
    const que = document.createElement('div'); que.className = 'seg seg-chico'; que.setAttribute('role', 'group'); que.setAttribute('aria-label', 'Contorno a editar');
    ([['Losa', false], ['Carpintería', true]] as const).forEach(([t, v]) => { const x = boton(t, () => { editaCarp = v; vSel = null; pintarLosaCarp(modo); armarPanelSil(); dibujar(); }, v ? 'Contorno de la carpintería (cerramiento): su caja da a máx y b máx' : 'Contorno de la losa (silueta del piso)'); x.setAttribute('aria-pressed', String(editaCarp === v)); que.append(x); });
    // vértices: agregar, borrar y escribir coordenadas (en una tablet, el doble clic y el clic derecho no andan bien)
    const vs = verticesEd();
    if (vSel !== null && vSel >= vs.length) vSel = null;
    const filaV = document.createElement('div'); filaV.className = 'fila-vertices';
    const agregar = boton('+ vértice', () => estado.cambiar(() => {
      const s2 = siluetaPropia();
      let k = 0, lmax = -1;
      s2.forEach((a, j) => { const c = s2[(j + 1) % s2.length], l = Math.hypot(c.x - a.x, c.y - a.y); if (l > lmax) { lmax = l; k = j; } });
      const a2 = s2[k], c2 = s2[(k + 1) % s2.length];
      if (a2.c1 && a2.c2) {
        // Bézier: se parte en dos Bézier en la mitad (de Casteljau), sin cambiar la curva
        const m = (p: Punto, q: Punto) => ({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 });
        const p01 = m(a2, a2.c1), p12 = m(a2.c1, a2.c2), p23 = m(a2.c2, c2), p012 = m(p01, p12), p123 = m(p12, p23), mid = m(p012, p123);
        s2[k] = { x: a2.x, y: a2.y, c1: p01, c2: p012 };
        s2.splice(k + 1, 0, { x: +mid.x.toFixed(4), y: +mid.y.toFixed(4), c1: p123, c2: p23 });
      } else {
        s2[k] = { ...a2, b: 0 };
        s2.splice(k + 1, 0, { x: +((a2.x + c2.x) / 2).toFixed(2), y: +((a2.y + c2.y) / 2).toFixed(2) });
      }
      vSel = k + 1;
    }), 'Agrega un vértice en el medio del tramo más largo; después se arrastra adonde va.');
    const borrar = boton('− vértice', () => { if (vSel === null || vs.length <= 3) return; const k = vSel; vSel = null; estado.cambiar(() => { siluetaPropia().splice(k, 1); }); }, 'Borra el vértice elegido (tocalo primero). Quedan al menos 3.');
    borrar.disabled = vSel === null || vs.length <= 3;
    // las herramientas de CAD del contorno (arcos, empalmes, chaflanes, desfase, formas): el mismo editor que el de los
    // muros, sobre la losa o la carpintería de este nivel
    const cad = boton('Herramientas CAD…', () => {
      const nivel = iNivel, carp = editaCarp, nombre = estado.proyecto.niveles[nivel]?.nombre ?? '';
      const v0 = verticesEd().map(q => ({ ...q }));
      ponerModo('mover');
      edc.abrirContorno({
        titulo: `${carp ? 'Carpintería' : 'Losa'} del nivel ${nombre}`, v: v0,
        guardar: v => { estado.cambiar(() => { const nv = estado.proyecto.niveles[nivel], sec = carp ? seccionEnv(nivel) : null; if (sec) sec.v = v; else if (carp) { soltarCarp(nv); nv.carpinteria = v; } else nv.silueta = v; }); editaCarp = carp; ponerModo('silueta'); },
      });
    }, 'Arcos (por tres puntos o por radio), empalmes, chaflanes, dividir lados, largo y ángulo exactos, desfasar, simetría, girar, escalar y formas (círculo, polígono, elipse). El mismo editor que el contorno de los muros.');
    const porPuntos = boton('Corregir la curva', () => { const q = editaCarp ? 'carpinteria' : 'losa'; ponerModo('mover'); cur.editarContorno(q); }, 'Con puntos por los que pasa la línea: un toque en un punto lo cambia entre curva y vértice, un toque en la línea agrega uno, y las manijas Bézier la afinan.');
    filaV.append(agregar, borrar, ...(editaCarp ? [porPuntos] : []), cad);
    if (vSel !== null) {
      const k = vSel, v0 = vs[k];
      const campo = (eje: 'x' | 'y') => {
        const inp = document.createElement('input'); inp.type = 'number'; inp.step = '0.05'; inp.value = String(v0[eje]); inp.className = 'campo-vertice'; inp.setAttribute('aria-label', `${eje} del vértice ${k + 1} (m)`);
        inp.addEventListener('change', () => { const val = parseFloat(inp.value.replace(',', '.')); if (!isFinite(val)) return; estado.cambiar(() => { const s2 = siluetaPropia(); if (!s2[k]) return; const d = +val.toFixed(2) - s2[k][eje], ant = s2[(k + s2.length - 1) % s2.length]; s2[k] = { ...s2[k], [eje]: +val.toFixed(2) }; /* los puntos de control de la Bézier acompañan */ const c1 = s2[k].c1; if (c1) s2[k].c1 = { ...c1, [eje]: c1[eje] + d }; if (ant.c2) ant.c2 = { ...ant.c2, [eje]: ant.c2[eje] + d }; }); });
        const l = document.createElement('label'); l.append(`${eje} `, inp, ' m'); return l;
      };
      filaV.append(b(`vértice ${k + 1}:`), campo('x'), campo('y'));
    }
    if (editaCarp) {
      const car = carpinteriaDeNivel(p, iNivel);
      const f2 = (x: number) => x.toFixed(2).replace('.', ',');
      // carpintería por tramos de altura: sin, por losa (de losa a losa, entre las dos) o continua; se recalcula sola
      const tramos = tramosCarpinteria(p);
      const segue = document.createElement('div'); segue.className = 'sigue-losa';
      const ponerTramos = (f: (ts: TramoCarpinteria[]) => void) => estado.cambiar(pp => { const ts = tramosCarpinteria(pp).map(t => ({ ...t })); f(ts); delete pp.carpinteriaRetiro; if (ts.length) pp.carpinteriaTramos = ts.sort((x, y) => x.desde - y.desde); else delete pp.carpinteriaTramos; });
      const nivelesFach = p.niveles.filter(x => x.cota >= -1e-6).sort((x, y) => x.cota - y.cota);
      if (!tramos.length) {
        // el método para toda la torre (un tramo desde el nivel más bajo); los tramos quedan para después, con «+ tramo»
        const metodo = (modo: 'losa' | 'continua') => () => ponerTramos(ts => { ts.push({ desde: nivelesFach[0]?.cota ?? 0, modo, retiro: 0.3, forma: 'plana' }); });
        const bPiso = boton('Por piso (recomendado)', metodo('losa'), 'Vertical, de la losa de abajo a la de arriba, en lo común a las dos (nunca sobre un vacío); plana, metida 0,30 m. Sigue sola a las losas.');
        bPiso.className = 'primario';
        segue.append(Object.assign(document.createElement('div'), { className: 'sec-sub', textContent: '¿Cómo es la carpintería de la torre?' }),
          h2(bPiso, boton('Envolvente', metodo('continua'), 'Una piel que pasa por el borde de cada losa y sigue la superficie de la torre; plana, metida 0,30 m.')),
          Object.assign(document.createElement('p'), { className: 'nota-losa', textContent: 'Las dos siguen solas a las losas (se pueden fijar después). Para mezclar, por ejemplo una base abierta y una corona envolvente, después agregá tramos con «+ tramo». O dibujala a mano, piso por piso, arrastrando los vértices.' }));
      } else {
        segue.append(Object.assign(document.createElement('div'), { className: 'sec-sub', textContent: 'Carpintería por tramos' }));
        tramos.forEach((t, k) => {
          const fila = document.createElement('div'); fila.className = 'tramo-carp';
          const sd = document.createElement('select'); sd.setAttribute('aria-label', 'Desde qué nivel');
          if (!nivelesFach.some(x => Math.abs(x.cota - t.desde) < 1e-6)) sd.append(new Option(`a ${String(+t.desde.toFixed(2)).replace('.', ',')} m`, String(t.desde), false, true));
          nivelesFach.forEach(x => sd.append(new Option(x.nombre, String(x.cota), false, Math.abs(x.cota - t.desde) < 1e-6)));
          sd.addEventListener('change', () => ponerTramos(ts => { ts[k].desde = +sd.value; }));
          // el modo, a la vista: un control segmentado como el resto de la app
          const sm = document.createElement('div'); sm.className = 'seg chico modo-tramo'; sm.setAttribute('role', 'group'); sm.setAttribute('aria-label', 'Modo del tramo');
          const AYUDA_MODO: Record<ModoCarpinteria, string> = { sin: 'Sin carpintería: la base abierta', losa: 'Vertical, de la losa de abajo a la de arriba (siempre entre las dos)', continua: 'Sigue la superficie de borde a borde de las losas' };
          const CORTO: Record<ModoCarpinteria, string> = { sin: 'Sin', losa: 'Por piso', continua: 'Envolvente' };
          (Object.keys(NOMBRE_MODO) as ModoCarpinteria[]).forEach(m => { const x = boton(CORTO[m], () => { if (m !== t.modo) ponerTramos(ts => { ts[k].modo = m; }); }, AYUDA_MODO[m]); x.setAttribute('aria-pressed', String(m === t.modo)); sm.append(x); });
          const rt = document.createElement('input'); rt.type = 'text'; rt.inputMode = 'decimal'; rt.className = 'campo-vertice'; rt.value = String(t.retiro ?? 0).replace('.', ','); rt.setAttribute('aria-label', 'Retiro desde el borde de la losa');
          rt.addEventListener('change', () => { const x = parseFloat(rt.value.replace(',', '.')); if (isFinite(x) && x >= 0) ponerTramos(ts => { ts[k].retiro = x; }); });
          const lab = (t2: string, ...h: (string | Node)[]) => { const l = document.createElement('label'); l.className = 'campo-esq'; l.append(t2, ...h); return l; };
          const quitar = boton('✕', () => ponerTramos(ts => { ts.splice(k, 1); }), 'Sacar este tramo'); quitar.className = 'quitar-tramo'; quitar.setAttribute('aria-label', 'Sacar este tramo');
          const arriba = document.createElement('div'); arriba.className = 'tramo-cab'; arriba.append(lab('desde ', sd), ...(t.modo === 'sin' ? [] : [lab('metida ', rt, ' m')]), quitar);
          // la forma: plana (facetas rectas, un paño plano por faceta) o curva (sigue los arcos de la losa)
          const sf = document.createElement('div'); sf.className = 'seg chico forma-tramo'; sf.setAttribute('role', 'group'); sf.setAttribute('aria-label', 'Forma de los paños');
          const forma = t.forma === 'plana' ? 'plana' : 'curva';
          ([['plana', 'Plana', `Paños planos: los lados curvos de la losa pasan a facetas rectas de hasta ${String(moduloFacetas(p)).replace('.', ',')} m (el módulo de la panelería)`], ['curva', 'Curva', 'Sigue los arcos y las curvas de la losa (vidrio curvo)']] as const).forEach(([f2, nom, ti]) => {
            const x = boton(nom, () => { if (f2 !== forma) ponerTramos(ts => { ts[k].forma = f2; }); }, ti); x.setAttribute('aria-pressed', String(f2 === forma)); sf.append(x);
          });
          // por el borde exterior: la piel cierra los entrantes angostos (pozos, balcones, terrazas) en vez de seguirlos
          const en = document.createElement('input'); en.type = 'text'; en.inputMode = 'decimal'; en.className = 'campo-vertice'; en.value = t.entrantes ? String(t.entrantes).replace('.', ',') : '';
          en.placeholder = '—'; en.setAttribute('aria-label', 'Cerrar entrantes de hasta estos metros de boca');
          en.addEventListener('change', () => { const x = parseFloat(en.value.replace(',', '.')); ponerTramos(ts => { if (isFinite(x) && x > 0) ts[k].entrantes = x; else delete ts[k].entrantes; }); });
          const lEn = lab('por fuera: cierra entrantes de hasta ', en, ' m');
          lEn.title = 'Borde exterior: la piel no entra en los pozos, balcones ni terrazas cuya boca mide hasta estos metros (los cierra con un paño recto); los más anchos, como el brazo de una planta en L o en U, los sigue. Vacío: sigue todo el borde de la losa.';
          // en los retiros (escalones de la torre): vidrio vertical en el borde de la losa chica o inclinado de losa a losa
          const sr = document.createElement('div'); sr.className = 'seg chico forma-tramo'; sr.setAttribute('role', 'group'); sr.setAttribute('aria-label', 'En los retiros');
          const enR = t.enRetiros === 'inclinada' ? 'inclinada' : 'vertical';
          ([['vertical', 'Retiro vertical', 'En un escalón de la torre el vidrio va a plomo, en el borde de la losa más chica'], ['inclinada', 'Retiro inclinado', 'En un escalón de la torre el vidrio va inclinado de una losa a la otra']] as const).forEach(([v, nom, ti]) => {
            const x = boton(nom, () => { if (v !== enR) ponerTramos(ts => { if (v === 'inclinada') ts[k].enRetiros = 'inclinada'; else delete ts[k].enRetiros; }); }, ti); x.setAttribute('aria-pressed', String(v === enR)); sr.append(x);
          });
          fila.append(arriba, sm, ...(t.modo === 'sin' ? [] : t.modo === 'continua' ? [sf, sr, lEn] : [sf, lEn]));
          segue.append(fila);
        });
        const ult = tramos[tramos.length - 1], sig = nivelesFach.find(x => x.cota > ult.desde + 1e-6);
        segue.append(h2(...(sig ? [boton('+ tramo', () => ponerTramos(ts => { ts.push({ desde: sig.cota, modo: 'continua', retiro: ult.retiro ?? 0.3, forma: ult.forma ?? 'plana' }); }), `Otro tramo desde ${sig.nombre}`)] : []),
          boton('Volver a la carpintería a mano', () => ponerTramos(ts => { ts.length = 0; }), 'Las carpinterías quedan como están ahora y se editan nivel por nivel')),
          Object.assign(document.createElement('p'), { className: 'nota-losa', textContent: 'Por piso: vertical, de la losa de abajo a la de arriba, con el contorno de lo común a las dos (nunca queda en el aire). Envolvente: pasa por el borde de cada losa y sigue la superficie. Sin: la base abierta (como el Citicorp debajo del cajón). Plana: los lados curvos pasan a facetas rectas, cada una un paño plano; Curva: vidrio que sigue la curva.' }));
        // envolvente: la piel diseñada aparte de las losas (su planta base, su forma en altura y sus planos de corte)
        const tEnv = tramos.find(x => x.modo === 'continua');
        if (tEnv) {
          const nota = (t: string) => Object.assign(document.createElement('p'), { className: 'nota-losa', textContent: t });
          segue.append(Object.assign(document.createElement('div'), { className: 'sec-sub', textContent: 'Envolvente' }));
          if (!p.envolvente) {
            const bEnv = boton('Diseñar la envolvente aparte', () => estado.cambiar(pp => { pp.envolvente = envolventeDesdeLosas(pp, tEnv.retiro ?? 0); }), 'Arranca igual que hoy (la losa base metida el retiro, con el perfil y los planos de las losas) y desde ahí la piel se diseña sola: las losas se editan sin tocarla');
            bEnv.className = 'primario';
            segue.append(nota('Hoy la envolvente sigue el borde de las losas. Diseñala aparte para darle forma propia (perfil, giro, planos de corte) y editar las losas sin tocarla; si una losa sale de la piel, hay un aviso.'), h2(bEnv));
          } else {
            const bp = boton('Recortar con un plano…', () => { ponerModo('mover'); corte.abrir('envolvente'); }, 'En el corte de la torre: dos puntos y el plano recorta la envolvente (las losas no se tocan)');
            const nPl = p.envolvente.planos?.length ?? 0;
            // la forma: por perfil o por secciones (pisos clave que se editan en la planta; los de en medio pasan de una a otra)
            const secs = seccionesEnvolvente(p.envolvente);
            const forma: HTMLElement[] = [];
            if (secs) {
              const lista = document.createElement('div'); lista.className = 'secciones-env';
              secs.forEach(sx => {
                const nv = p.niveles.find(x => Math.abs(x.cota - sx.cota) < 1e-6);
                const it = document.createElement('span'); it.className = 'seccion-item';
                const ir = boton(nv?.nombre ?? `${String(sx.cota).replace('.', ',')} m`, () => { const k = p.niveles.findIndex(x => Math.abs(x.cota - sx.cota) < 1e-6); if (k >= 0) irANivel(k); }, 'Ir a este piso para editar la sección');
                const x = boton('✕', () => estado.cambiar(pp => { if (!pp.envolvente) return; const xs = (pp.envolvente.secciones ?? []).filter(q => Math.abs(q.cota - sx.cota) > 1e-6); pp.envolvente = { ...pp.envolvente, secciones: xs.length ? xs : null }; }), 'Quitar esta sección'); x.className = 'quitar-tramo';
                it.append(ir, x); lista.append(it);
              });
              const sg = document.createElement('div'); sg.className = 'seg chico'; sg.setAttribute('role', 'group'); sg.setAttribute('aria-label', 'Paso entre secciones');
              ([[false, 'Recto', 'De una sección a la otra en línea recta (aristas en las secciones)'], [true, 'Suave', 'Curva suave que pasa por todas las secciones']] as const).forEach(([v, t, ti]) => { const bx = boton(t, () => estado.cambiar(pp => { if (pp.envolvente) pp.envolvente = { ...pp.envolvente, suave: v || null }; }), ti); bx.setAttribute('aria-pressed', String(!!p.envolvente!.suave === v)); sg.append(bx); });
              forma.push(Object.assign(document.createElement('div'), { className: 'sec-sub', textContent: `Forma por secciones (${secs.length})` }), lista, sg,
                nota('Cada sección se edita en su piso, en la planta, arrastrando los vértices. Para otra: andá a un piso y «Hacer sección en este piso».'),
                h2(boton('Volver al perfil', () => estado.cambiar(pp => { if (pp.envolvente) pp.envolvente = { ...pp.envolvente, secciones: null }; }), 'Se quitan las secciones: la piel vuelve a la planta base con su perfil')));
            } else forma.push(seccionPerfil('envolvente'),
              nota('Para darle forma piso por piso (como un loft): andá a un piso y «Hacer sección en este piso»; se editan sus vértices en la planta.'));
            segue.append(nota(`Diseñada aparte: las losas se editan sin tocarla. En la planta se ve su sombra en cada piso.${nPl ? ` ${nPl} ${nPl === 1 ? 'plano la recorta' : 'planos la recortan'}.` : ''}`),
              ...forma,
              h2(bp,
                boton('Planta base = la losa', () => estado.cambiar(pp => { if (!pp.envolvente) return; const e2 = envolventeDesdeLosas(pp, tEnv.retiro ?? 0); pp.envolvente = { ...pp.envolvente, planta: e2.planta }; }), 'La planta base de la piel vuelve a ser la losa base metida el retiro (la forma en altura y los planos quedan)'),
                boton('Que siga a las losas', () => estado.cambiar(pp => { delete pp.envolvente; }), 'Se quita la envolvente: la piel vuelve a pasar por el borde de cada losa')));
          }
        }
        // panelería: montantes cada «módulo» m (en las esquinas siempre), antepecho opaco y travesaños intermedios
        const pn = p.paneleria;
        const pan = document.createElement('div'); pan.className = 'paneleria';
        const cpn = (rot: string, val: number, f: (x: number) => void, unidad: string, ti: string) => { const i = document.createElement('input'); i.type = 'text'; i.inputMode = 'decimal'; i.className = 'campo-vertice'; i.value = String(val).replace('.', ','); i.addEventListener('change', () => { const x = parseFloat(i.value.replace(',', '.')); if (isFinite(x) && x >= 0) f(x); }); const l = document.createElement('label'); l.className = 'campo-esq'; l.title = ti; l.append(rot + ' ', i, unidad ? ` ${unidad}` : ''); return l; };
        const ponerPn = (f: (q: NonNullable<typeof pn>) => void) => estado.cambiar(pp => { const q = { ...(pp.paneleria ?? { modulo: 1.5, antepecho: 0.9, intermedios: 0 }) }; f(q); pp.paneleria = q; });
        if (!pn) pan.append(boton('Panelería: montantes y antepechos', () => ponerPn(() => { /* los valores de siempre */ }), 'Montantes cada 1,5 m (y en las esquinas), travesaño en cada losa y un antepecho opaco de 0,90 m'));
        else {
          const r = calcularPaneleria(bandasFachada(p, prepararSecciones), pn);
          const f1 = (x: number) => x.toFixed(1).replace('.', ',');
          pan.append(Object.assign(document.createElement('div'), { className: 'sec-sub', textContent: 'Panelería' }),
            cpn(pn.regla === 'fijo' ? 'módulo' : 'montantes cada (máx.)', pn.modulo, x => ponerPn(q => { q.modulo = Math.max(0.3, x); }), 'm', pn.regla === 'fijo' ? 'ancho exacto de cada paño; el sobrante queda en los bordes de la cara' : 'ancho máximo de los paños: cada cara se reparte en partes iguales (siempre hay un montante en cada esquina)'),
            ...(() => {
              // reglas de la grilla: parejo (sin pasar del módulo) o módulo fijo, desde dónde arranca y un desfase
              const seg = (rot: string, ops: [string, string, string][], val: string, f: (v: string) => void) => {
                const w = document.createElement('div'); w.className = 'campo-esq regla-grilla';
                const sg = document.createElement('div'); sg.className = 'seg chico'; sg.setAttribute('role', 'group'); sg.setAttribute('aria-label', rot);
                ops.forEach(([v, t, ti]) => { const x = boton(t, () => { if (v !== val) f(v); }, ti); x.setAttribute('aria-pressed', String(v === val)); sg.append(x); });
                w.append(rot + ' ', sg); return w;
              };
              const out: HTMLElement[] = [seg('reparto', [['maximo', 'Parejo', 'Partes iguales en cada cara, sin pasar del módulo'], ['fijo', 'Módulo fijo', 'Cada módulo exacto; el sobrante queda en los bordes']], pn.regla === 'fijo' ? 'fijo' : 'maximo', v => ponerPn(q => { if (v === 'fijo') q.regla = 'fijo'; else { delete q.regla; delete q.origen; delete q.desfase; } }))];
              if (pn.regla === 'fijo') out.push(
                seg('desde', [['inicio', 'Inicio', 'La modulación arranca en el comienzo de cada cara'], ['centro', 'Centro', 'Centrada: el sobrante se reparte igual en los dos bordes'], ['fin', 'Fin', 'La modulación arranca en el final de cada cara']], pn.origen ?? 'centro', v => ponerPn(q => { q.origen = v as 'inicio' | 'centro' | 'fin'; })),
                cpn('desfase', pn.desfase ?? 0, x => ponerPn(q => { if (x) q.desfase = x; else delete q.desfase; }), 'm', 'corre la modulación desde el origen (por ejemplo, para que un montante caiga sobre el eje de un tabique)'));
              return out;
            })(),
            cpn('antepecho opaco', pn.antepecho ?? 0, x => ponerPn(q => { q.antepecho = x; }), 'm', 'banda opaca sobre cada losa (0 = todo vidrio)'),
            (() => {
              // tolerancia de alabeo: hasta cuánto puede salirse del plano un paño antes de partirlo o avisar
              const w = document.createElement('div'); w.className = 'campo-esq regla-grilla';
              const sg = document.createElement('div'); sg.className = 'seg chico'; sg.setAttribute('role', 'group'); sg.setAttribute('aria-label', 'Tolerancia de alabeo');
              const act = pn.alabeoMax === -1 ? 'libre' : (pn.alabeoMax ?? 0.005) > 0.0075 ? 'frio' : 'plano';
              ([['plano', 'Plano', 'Plano · 5 mm: cada paño plano, hasta 5 mm fuera del plano', 0.005], ['frio', 'En frío', 'Curvado en frío · 15 mm: vidrio plano curvado en obra sobre el marco, hasta 15 mm', 0.015], ['libre', 'Libre', 'Sin límite (vidrio curvo de fábrica)', -1]] as const).forEach(([k, t, ti, v]) => {
                const x = boton(t, () => ponerPn(q => { if (v === 0.005) delete q.alabeoMax; else q.alabeoMax = v; }), ti); x.setAttribute('aria-pressed', String(act === k)); sg.append(x);
              });
              w.append('alabeo ', sg); return w;
            })(),
            cpn('travesaños intermedios', pn.intermedios ?? 0, x => ponerPn(q => { q.intermedios = Math.round(x); }), '', 'travesaños de más en el vidrio de cada piso'),
            cpn('dintel opaco', pn.dintel ?? 0, x => ponerPn(q => { if (x > 0) q.dintel = x; else delete q.dintel; }), 'm', 'franja ciega arriba de cada piso, que tapa la viga y el canto de la losa de arriba (0 = sin dintel)'),
            cpn('parteluces por paño', pn.parteluces ?? 0, x => ponerPn(q => { const k = Math.min(8, Math.round(x)); if (k > 0) q.parteluces = k; else delete q.parteluces; }), '', 'divisiones verticales secundarias dentro de cada paño de vidrio (más finas que los montantes)'),
            (() => {
              // marcos: los montantes, travesaños y parteluces con su perfil (en el 3D y en SketchUp)
              const w = document.createElement('div'); w.className = 'campo-esq regla-grilla';
              const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = !!pn.marco;
              cb.addEventListener('change', () => ponerPn(q => { if (cb.checked) q.marco = { ...MARCO_POR_DEFECTO }; else delete q.marco; }));
              const l = document.createElement('label'); l.title = 'Los montantes, travesaños y parteluces con su perfil de aluminio (en el 3D y en SketchUp); sin marcos se dibujan como líneas';
              l.append(cb, ' marcos con perfil');
              w.append(l);
              if (pn.marco) w.append(
                cpn('cara', +(pn.marco.cara * 1000).toFixed(0), x => ponerPn(q => { if (q.marco && x >= 10 && x <= 600) q.marco = { ...q.marco, cara: x / 1000 }; }), 'mm', 'ancho del perfil visto desde afuera (los parteluces llevan el 60 %)'),
                cpn('profundidad', +(pn.marco.prof * 1000).toFixed(0), x => ponerPn(q => { if (q.marco && x >= 10 && x <= 1000) q.marco = { ...q.marco, prof: x / 1000 }; }), 'mm', 'cuánto entra el perfil hacia adentro desde el vidrio'),
                cpn('cara travesaños', +((pn.marco.caraT ?? pn.marco.cara) * 1000).toFixed(0), x => ponerPn(q => { if (q.marco && x >= 10 && x <= 600) q.marco = { ...q.marco, caraT: Math.abs(x / 1000 - q.marco.cara) < 1e-6 ? null : x / 1000 }; }), 'mm', 'el alto de los travesaños, si es distinto del de los montantes (una fachada con bandas horizontales marcadas)'));
              return w;
            })(),
            ...(pn.marco ? (() => {
              // diseño de los marcos: qué perfiles se ven, su color y los remates contra las losas
              const mc = pn.marco!;
              const seg = (rot: string, ops: [string, string, string][], val: string, f: (v: string) => void) => {
                const w = document.createElement('div'); w.className = 'campo-esq regla-grilla';
                const sg = document.createElement('div'); sg.className = 'seg chico'; sg.setAttribute('role', 'group'); sg.setAttribute('aria-label', rot);
                ops.forEach(([v, t, ti]) => { const x = boton(t, () => { if (v !== val) f(v); }, ti); x.setAttribute('aria-pressed', String(v === val)); sg.append(x); });
                w.append(rot + ' ', sg); return w;
              };
              const sis = seg('se ven', [['visto', 'Todo', NOMBRE_SISTEMA.visto + ': montantes y travesaños'], ['verticales', 'Montantes', NOMBRE_SISTEMA.verticales + ' (juntas horizontales con silicona)'], ['horizontales', 'Travesaños', NOMBRE_SISTEMA.horizontales + ' (la fachada en bandas)'], ['estructural', 'Ninguno', NOMBRE_SISTEMA.estructural + ': vidrio pegado, sin perfiles vistos (quedan los remates)']],
                mc.sistema ?? 'visto', v => ponerPn(q => { if (q.marco) q.marco = { ...q.marco, sistema: v === 'visto' ? null : v as SistemaMarco }; }));
              const col = document.createElement('label'); col.className = 'campo-esq';
              const sc = document.createElement('select'); sc.setAttribute('aria-label', 'Color de los marcos');
              (Object.keys(NOMBRE_COLOR_MARCO) as ColorMarco[]).forEach(c => sc.append(new Option(NOMBRE_COLOR_MARCO[c], c, false, (mc.color ?? 'grafito') === c)));
              sc.addEventListener('change', () => ponerPn(q => { if (q.marco) q.marco = { ...q.marco, color: sc.value === 'grafito' ? null : sc.value as ColorMarco }; }));
              col.append('color de los marcos ', sc);
              const rl = document.createElement('label'); rl.className = 'campo-esq'; rl.title = 'Un perfil horizontal arriba y abajo de cada losa, donde el vidrio la encuentra';
              const rc = document.createElement('input'); rc.type = 'checkbox'; rc.checked = mc.remate !== false;
              rc.addEventListener('change', () => ponerPn(q => { if (q.marco) q.marco = { ...q.marco, remate: rc.checked ? null : false }; }));
              rl.append(rc, ' remates contra las losas');
              return [sis, col, rl];
            })() : []),
            (() => {
              const l = document.createElement('label'); l.className = 'campo-esq';
              const sv = document.createElement('select'); sv.setAttribute('aria-label', 'Tono del vidrio');
              (Object.keys(NOMBRE_VIDRIO) as TonoVidrio[]).forEach(c => sv.append(new Option(NOMBRE_VIDRIO[c], c, false, (pn.vidrio ?? 'claro') === c)));
              sv.addEventListener('change', () => ponerPn(q => { if (sv.value === 'claro') delete q.vidrio; else q.vidrio = sv.value as TonoVidrio; }));
              l.append('vidrio ', sv); return l;
            })(),
            Object.assign(document.createElement('p'), { className: 'nota-losa', textContent: `${r.caras ? `${r.caras} caras planas, cada una con su grilla a plomo · ` : ''}${r.vidrio.n} paneles de vidrio (${f1(r.vidrio.area)} m²) · ${r.opacos.n} antepechos (${f1(r.opacos.area)} m²) · montantes ${f1(r.largoMontantes)} m · travesaños ${f1(r.largoTravesanos)} m${r.largoSecundarios ? ` · parteluces ${f1(r.largoSecundarios)} m` : ''}. ${r.curvados ? ` · ${r.curvados} paños curvados en frío (dentro de la tolerancia).` : ''}${r.alabeados ? ` · ${r.alabeados} paños pasan la tolerancia de alabeo${r.caras ? ' (en las caras planas se parten en dos triángulos)' : ''}: para que sean planos, usá «Plana» y losas de los mismos lados en el tramo, o «Por piso».` : r.curvados ? '' : ' · todos los paños son planos.'} En el 3D: capa «Fachada».` }),
            h2(boton('Alzado desplegado…', () => abrirDesplegado(), 'Las caras de la fachada una al lado de la otra, en verdadera magnitud, con la lista de paños; tocá una cara para hacerla opaca o abierta o darle su propio módulo'), boton('Sin panelería', () => estado.cambiar(pp => { delete pp.paneleria; }), '')));
        }
        segue.append(pan);
        {
          // muros y columnas sobre la fachada: tapan la carpintería (en el dibujo) y donde tienen un vano se ve el vidrio
          const w = document.createElement('div'); w.className = 'campo-esq regla-grilla';
          const i = document.createElement('input'); i.type = 'text'; i.inputMode = 'decimal'; i.className = 'campo-vertice'; i.value = String(p.carpinteriaMuros ?? CARP_MUROS_DEF).replace('.', ',');
          i.setAttribute('aria-label', 'Distancia a la que un muro tapa la carpintería (m)');
          i.addEventListener('change', () => { const x = parseFloat(i.value.replace(',', '.')); if (isFinite(x) && x >= 0 && x <= 3) estado.cambiar(pp => { pp.carpinteriaMuros = Math.abs(x - CARP_MUROS_DEF) < 1e-9 ? null : x; }); });
          w.title = 'Un tabique o una columna sobre la línea de la carpintería, o a menos de esta distancia, la tapa con su ancho: ahí se ve el muro, no el vidrio; en sus puertas y ventanas vuelve a verse la carpintería. Por defecto 0,05 m: solo lo que la toca (una columna detrás del vidrio se ve a través). 0 = la carpintería pasa siempre por delante.';
          w.append('muros a menos de ', i, ' m tapan la carpintería');
          segue.append(w);
        }
        if (!(p.paneleria && p.paneleria.modulo > 0)) {
          // sin panelería propia, el perfil de los marcos del dibujo (montantes y travesaños): 50 × 50 mm por defecto
          const mv = { ...MARCO_POR_DEFECTO, ...(p.marcoVista ?? {}) };
          const poner = (f: (m: { cara: number; prof: number; caraT?: number | null }) => void) => estado.cambiar(pp => {
            const m = { ...MARCO_POR_DEFECTO, ...(pp.marcoVista ?? {}) }; f(m);
            pp.marcoVista = Math.abs(m.cara - MARCO_POR_DEFECTO.cara) < 1e-9 && Math.abs(m.prof - MARCO_POR_DEFECTO.prof) < 1e-9 && m.caraT == null ? null : m;
          });
          const campo = (rot: string, val: number, f: (x: number) => void, ti: string) => {
            const i = document.createElement('input'); i.type = 'text'; i.inputMode = 'decimal'; i.className = 'campo-vertice'; i.value = String(Math.round(val * 1000));
            i.setAttribute('aria-label', `${rot} (mm)`);
            i.addEventListener('change', () => { const x = parseFloat(i.value.replace(',', '.')); if (isFinite(x) && x >= 10 && x <= 600) f(x / 1000); else i.value = String(Math.round(val * 1000)); });
            const l = document.createElement('label'); l.className = 'campo-esq'; l.title = ti; l.append(rot + ' ', i, ' mm'); return l;
          };
          const w = document.createElement('div'); w.className = 'campo-esq regla-grilla';
          w.title = 'El perfil de aluminio de la carpintería en el 3D (sin panelería propia, con una modulación de vista de 1,5 m). Con panelería, se edita en la panelería';
          w.append('marcos: ',
            campo('montantes', mv.cara, x => poner(m => { m.cara = x; }), 'Ancho de los montantes (los perfiles verticales) visto desde afuera'),
            campo('×', mv.prof, x => poner(m => { m.prof = x; }), 'Profundidad del perfil: la mitad va por fuera del vidrio y la mitad por dentro'),
            campo('travesaños', mv.caraT ?? mv.cara, x => poner(m => { m.caraT = Math.abs(x - m.cara) < 1e-9 ? null : x; }), 'Alto de los travesaños (los perfiles horizontales), si es distinto del de los montantes'));
          segue.append(w);
        }
        const tn = tramoEn(p, n.cota);
        // este piso: lo calcula el tramo, o se soltó para editarlo a mano (con control de que no pase sobre un vacío)
        const piso: HTMLElement[] = [];
        if (tn && tn.modo !== 'sin' && !p.carpinteriaFija) {
          const pt = n.carpinteriaPartida;
          if (!n.carpManual) {
            const sec = seccionEnv(iNivel);
            if (tn.modo === 'continua' && p.envolvente && sec) piso.push(linea('este piso es una sección de la envolvente: arrastrá sus vértices (o «Herramientas CAD…»); los pisos de en medio pasan de una sección a la otra'), filaV,
              h2(boton('Quitar esta sección', () => estado.cambiar(pp => { if (!pp.envolvente) return; const xs = (pp.envolvente.secciones ?? []).filter(x => Math.abs(x.cota - n.cota) > 1e-6); pp.envolvente = { ...pp.envolvente, secciones: xs.length ? xs : null }; }), 'Este piso vuelve a ser uno de en medio (con dos o más secciones; si queda una sola, la piel vuelve al perfil)')));
            else if (tn.modo === 'continua' && p.envolvente) piso.push(linea('la genera la envolvente: en la planta se ve su sombra; se diseña en «Envolvente», más abajo, o haciendo una sección en este piso'),
              h2(boton('Hacer sección en este piso', () => estado.cambiar(pp => { if (!pp.envolvente) return; pp.envolvente = { ...pp.envolvente, secciones: conSeccion(pp, n.cota) }; }), 'La forma de la piel en este piso pasa a editarse acá, con sus vértices; los pisos de en medio pasan suave o recto de una sección a otra (como un loft)'),
                boton('Soltar este piso', () => estado.cambiar(pp => { pp.niveles[iNivel].carpManual = true; }), 'Este piso deja de seguir a la envolvente y se edita a mano (un balcón o un retiro puntual). Los avisos controlan que no quede sobre un vacío.')));
            else piso.push(linea(pt ? `lo común a esta losa y la de arriba son ${pt.piezas} piezas separadas: la carpintería va por la más grande y ${String(pt.area).replace('.', ',')} m² quedan sin carpintería (ver avisos)` : 'la calcula el tramo: se recalcula sola si cambian las losas'),
              h2(boton('Soltar este piso (editar a mano)', () => estado.cambiar(pp => { const nv = pp.niveles[iNivel]; nv.carpManual = true; delete nv.carpinteriaPartida; }), 'Queda con la forma de ahora y el tramo deja de recalcularla. Si pasa sobre un vacío, aparece un aviso.')));
          } else {
            const vol = document.createElement('label'); vol.className = 'campo-esq'; vol.title = 'Un vidrio en voladizo o un atrio hecho a propósito: no se avisa aunque salga de lo común a las dos losas';
            const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = !!n.carpVoladizo;
            cb.addEventListener('change', () => estado.cambiar(pp => { if (cb.checked) pp.niveles[iNivel].carpVoladizo = true; else delete pp.niveles[iNivel].carpVoladizo; }));
            vol.append(cb, ' voladizo a propósito (no avisar)');
            piso.push(linea('editada a mano: el tramo no la recalcula'), filaV,
              h2(boton('Volver a atar al tramo', () => estado.cambiar(pp => { const nv = pp.niveles[iNivel]; delete nv.carpManual; delete nv.carpVoladizo; }), 'Se pierde lo editado a mano en este piso: vuelve a ser lo común a su losa y la de arriba')), vol);
          }
        }
        // la carpintería de este nivel para toda la torre: con tramos, además se fija (si no, el tramo la recalcularía)
        const igualar = car ? [h2(boton('Igualar toda la torre a esta carpintería', async () => {
          if (!(await confirmar('Igualar la carpintería', `La carpintería de ${n.nombre} pasa a ser la de todos los niveles de PB para arriba (se reemplazan las que ya tengan) y queda fija: ya no sigue a las losas. Se puede deshacer.`, 'Igualar'))) return;
          estado.cambiar(pp => { pp.carpinteriaFija = true; pp.niveles.filter(nv => nv.cota >= -1e-6).forEach(nv => { nv.carpinteria = car.v.map(q => JSON.parse(JSON.stringify(q))); delete nv.carpManual; delete nv.carpinteriaPartida; }); });
          mensaje(`Carpintería de ${n.nombre} en los ${estado.proyecto.niveles.filter(nv => nv.cota >= -1e-6).length} niveles de PB para arriba, fija (desenganchada de las losas): el viento (túneles y presiones) la usa en toda la torre. Ctrl+Z deshace.`);
        }, 'La misma carpintería en todos los pisos, desenganchada de las losas: lo que usan el túnel 2D, el túnel 3D y las presiones en cada piso'))] : [];
        panelSil.append(b(`Carpintería de ${n.nombre}`), que, ...estadoCarpLosas(), linea(tn ? `en este nivel: ${NOMBRE_MODO[tn.modo].toLowerCase()}${car ? ` · a máx ${f2(car.a)} × b máx ${f2(car.b)} m` : ''}` : 'este nivel queda debajo del primer tramo (a mano)'), ...piso, ...igualar, segue);
        return;
      }
      panelSil.append(b(`Carpintería de ${n.nombre}`), que, segue,
        linea(!car ? 'sin carpintería: arrastrá un vértice y se copia la silueta de la losa' : car.propia ? 'propia de este nivel' : 'heredada de otro nivel (de arriba o, si arriba no hay, de abajo; se copia al editarla)'),
        ...(car ? [linea(`a máx ${f2(car.a)} × b máx ${f2(car.b)} m · área ${areaSilueta(car.v).toFixed(1).replace('.', ',')} m²`)] : []),
        linea(`la planilla usa B × L = ${pl.B} × ${pl.L} m${car && (Math.abs(car.a - pl.B) > 0.01 || Math.abs(car.b - pl.L) > 0.01) ? ' (distinto de la caja)' : ''}`),
        filaV, dxf,
        h2(boton('Copiar de la losa', () => estado.cambiar(() => { estado.proyecto.niveles[iNivel].carpinteria = pl.silueta.map(v => ({ ...v })); }), 'La carpintería arranca igual que la silueta de la losa; después se mueven los vértices hacia adentro.'),
        ...(car ? [boton('Usar a máx y b máx como B y L', () => estado.cambiar(() => { const nv = estado.proyecto.niveles[iNivel]; nv.B = +car.a.toFixed(2); nv.L = +car.b.toFixed(2); }), 'Escribe en este nivel B = a máx y L = b máx (es lo que lee la planilla para el viento). No se hace solo: queda a tu criterio.')] : []),
        ...(car ? [boton('Copiar a todos los niveles', async () => {
          if (!(await confirmar('Copiar la carpintería', `La carpintería de ${n.nombre} pasa a ser la de todos los niveles de PB para arriba (se reemplazan las que ya tengan). Se puede deshacer.`, 'Copiar'))) return;
          estado.cambiar(() => { estado.proyecto.niveles.filter(nv => nv.cota >= -1e-6).forEach(nv => { nv.carpinteria = car.v.map(q => JSON.parse(JSON.stringify(q))); }); });
          mensaje(`Carpintería de ${n.nombre} copiada a los ${estado.proyecto.niveles.filter(nv => nv.cota >= -1e-6).length} niveles de PB para arriba (los subsuelos no llevan): el viento (túneles y presiones) la usa en toda la torre.`);
        }, 'La misma carpintería en todos los pisos: lo que usan el túnel 2D, el túnel 3D y las presiones en cada piso.')] : []),
        boton('Quitar carpintería', () => estado.cambiar(() => { estado.proyecto.niveles[iNivel].carpinteria = null; }), 'Vuelve a la del nivel de arriba (o a ninguna).')),
        seccionEsquinas(Math.min(car?.a ?? pl.B, car?.b ?? pl.L), true));
      return;
    }
    /**
     * B y L que lee la planilla para el viento: la caja del contorno que ve el viento (la carpintería o la losa) o, en una
     * planta curva, el rectángulo de igual área; en este nivel o en todos
     */
    const seccionAnchoViento = (): HTMLElement[] => {
      const cont = contornoViento(p, iNivel).v, cj = medidasAlViento(cont, 'caja'), ar = medidasAlViento(cont, 'area');
      const curva = cont.some(q => q.b || (q as { c1?: unknown }).c1) || cont.length >= 12;
      const poner = (crit: CriterioAncho, todos: boolean) => estado.cambiar(pp => {
        const idx = todos ? pp.niveles.map((_, i) => i).filter(i => pp.niveles[i].cota >= -1e-6) : [iNivel];
        idx.forEach(i => { const m = medidasAlViento(contornoViento(pp, i).v, crit); pp.niveles[i].B = +m.B.toFixed(2); pp.niveles[i].L = +m.L.toFixed(2); });
      });
      const f2b = (x: number) => x.toFixed(2).replace('.', ',');
      const out: HTMLElement[] = [h2(
        boton('Usar la caja como B y L', () => poner('caja', false), `Pone en este nivel B × L = ${f2b(cj.B)} × ${f2b(cj.L)} m: la caja del contorno que ve el viento (el ancho que enfrenta el viento; en una planta redonda, el diámetro).`),
        boton('Igual área como B y L', () => poner('area', false), `Pone en este nivel B × L = ${f2b(ar.B)} × ${f2b(ar.L)} m: un rectángulo con las proporciones de la caja y la misma área que la planta (en un círculo, un cuadrado de 0,886 D).`))];
      out.push(h2(
        boton('Caja en todos los niveles', () => poner('caja', true), 'B y L de cada nivel, de su caja (la de la carpintería si la tiene)'),
        boton('Igual área en todos', () => poner('area', true), 'B y L de cada nivel, del rectángulo de igual área de su contorno')));
      if (curva) out.push(Object.assign(document.createElement('p'), { className: 'nota-losa', textContent:
        `Planta curva: la planilla calcula el viento como en una planta rectangular (Cp de barlovento y sotavento sobre el ancho B). Con la caja (${f2b(cj.B)} m), el ancho es el que de verdad enfrenta el viento y queda del lado seguro; con igual área (${f2b(ar.B)} m), se conserva el área de la losa y el viento baja un ${Math.round((1 - ar.B / cj.B) * 100)} %. Como referencia, el CIRSOC 102 da para secciones circulares coeficientes de fuerza mucho menores que para secciones cuadradas (del orden de 0,5 a 0,9 contra 1,3 a 2,0, según la esbeltez y la rugosidad): la forma redonda ayuda. Elegí uno y consultalo con la cátedra.` }));
      return out;
    };
    const delLoft = loftDeNivel(p, iNivel);
    const delPerfil = !delLoft && !!p.perfilTorre && iNivel < nivelBase(p, p.perfilTorre) && !n.manual;
    // piso por piso: una losa generada se suelta para editarla a mano; una suelta se vuelve a atar
    const generable = !!p.perfilTorre && iNivel < nivelBase(p, p.perfilTorre) || (p.lofts ?? []).some(l => nivelesDeLoft(p, l).intermedios.includes(iNivel));
    const bSoltar = (delLoft || delPerfil) ? [boton('Soltar esta losa (editarla a mano)', () => estado.cambiar(pp => { pp.niveles[iNivel].manual = true; }), 'Queda con la forma que tiene ahora y deja de recalcularse: la editás como cualquier losa. Los demás pisos siguen con el perfil o el loft.')]
      : n.manual && generable ? [boton('Volver a atar (que la genere el perfil o el loft)', () => estado.cambiar(pp => { delete pp.niveles[iNivel].manual; }), 'Se pierde lo editado a mano en este piso')] : [];
    const avisoPerfil = delPerfil ? [Object.assign(document.createElement('p'), { className: 'nota aviso-loft', textContent: 'Esta losa la genera el perfil de la torre (abajo, en «Perfil de la torre»): se recalcula sola. Cambiá la losa base o el perfil, o quitalo.' })] : [];
    const avisoLoft = delLoft ? [(() => { const x = document.createElement('p'); x.className = 'nota aviso-loft'; const { secciones } = nivelesDeLoft(p, delLoft); x.textContent = `Esta losa la genera el loft ${delLoft.id} (de ${p.niveles[secciones[secciones.length - 1]]?.nombre} a ${p.niveles[secciones[0]]?.nombre}): se recalcula sola con cada cambio, así que lo que edites acá se pierde. Cambiá las losas sección o quitá el loft.`; return x; })()] : [];
    // nivel sin losa (cúpula, corona, remate): solo carpintería; no se dibuja la losa ni suma peso de losa
    const lSin = document.createElement('label'); lSin.className = 'campo-linea';
    const cSin = document.createElement('input'); cSin.type = 'checkbox'; cSin.checked = !!n.sinLosa;
    cSin.addEventListener('change', () => estado.cambiar(pp => { if (cSin.checked) pp.niveles[iNivel].sinLosa = true; else delete pp.niveles[iNivel].sinLosa; }));
    lSin.title = 'Una cúpula, una corona o un remate: el nivel tiene carpintería (el viento la ve) pero no losa. No se dibuja la losa y no suma su peso en CIRSOC, FEM, la Guía y los libros (la planilla de la cátedra no cambia).';
    lSin.append(cSin, ' Este nivel no tiene losa (solo carpintería: cúpula, corona, remate)');
    // formas por tramos del perfil: la losa de este piso pasa a ser la forma desde acá (o solo en este piso)
    const usarForma: HTMLElement[] = [];
    if (p.perfilTorre && iNivel < nivelBase(p, p.perfilTorre) && !delLoft) {
      const tomar = (soloEste: boolean) => estado.cambiar(pp => {
        const pf2 = pp.perfilTorre!, nv = pp.niveles[iNivel], arriba = soloEste && iNivel > 0 ? pp.niveles[iNivel - 1] : null;
        // la de arriba, con la forma que tiene ahora (para que la excepción sea de un solo piso)
        const silArriba = arriba ? plantaDeNivel(pp, iNivel - 1).silueta.map(q => ({ ...q })) : null;
        const sil = plantaDeNivel(pp, iNivel).silueta.map(q => ({ ...q }));
        const fs = (pf2.formas ?? []).filter(x => Math.abs(x.desde - nv.cota) > 1e-6 && (!arriba || Math.abs(x.desde - arriba.cota) > 1e-6 || !soloEste));
        fs.push({ desde: nv.cota, silueta: sil });
        if (arriba && silArriba && !(pf2.formas ?? []).some(x => Math.abs(x.desde - arriba.cota) < 1e-6)) fs.push({ desde: arriba.cota, silueta: silArriba });
        pp.perfilTorre = { ...pf2, formas: fs.sort((a, b2) => a.desde - b2.desde) }; delete pp.perfil;
        delete nv.manual;
      });
      usarForma.push(h2(boton('Usar esta losa desde este piso', () => tomar(false), 'Desde este piso hacia arriba, el perfil escala, gira y corre esta planta en vez de la losa base (por ejemplo, el círculo sin pozos de un piso para arriba)'),
        boton('Solo en este piso', () => tomar(true), 'Esta planta en este piso y, desde el de arriba, la que había: una excepción de un solo piso (por ejemplo, un piso entero entre pisos con pozos)')));
    }
    // la carta en pestañas (crecía hacia abajo y «Herramientas CAD…» quedaba escondido): arriba, siempre, qué se edita,
    // de dónde sale esta losa y las herramientas CAD; abajo, la pestaña elegida
    const bCad = cad; bCad.classList.add('primario');
    const origen = linea(delLoft ? `generada por el loft ${delLoft.id}` : delPerfil ? 'generada por el perfil de la torre' : n.manual ? 'suelta: editada a mano (el perfil y los lofts no la tocan)' : pl.propia ? 'propia de este nivel' : 'heredada (se copia al editarla)');
    const pests = document.createElement('div'); pests.className = 'seg seg-chico pestanas-losa'; pests.setAttribute('role', 'tablist'); pests.setAttribute('aria-label', 'Partes de la carta de la losa');
    ([['forma', 'Forma', 'La forma de esta losa: desde cero, esquinas, B y L para el viento, copiar a los demás niveles'],
      ['altura', 'Altura', 'La torre en altura: el perfil (escala, giro, corrimiento), los lofts entre dos losas y las formas por tramos'],
      ['cad', 'CAD', 'Vértices con coordenadas, importar un DXF o un modelo 3D']] as const).forEach(([k, t, ayuda]) => {
      const x = boton(t, () => { pestLosa = k; try { localStorage.setItem('torre3d.pestLosa', k); } catch { /* sin almacenamiento */ } armarPanelSil(); }, ayuda);
      x.setAttribute('role', 'tab'); x.setAttribute('aria-selected', String(pestLosa === k)); x.setAttribute('aria-pressed', String(pestLosa === k));
      pests.append(x);
    });
    const sub = (t: string) => Object.assign(document.createElement('div'), { className: 'sec-sub', textContent: t });
    // ortogonalidad: arrastrar a 90° (Mayúsculas lo apaga en el momento) y enderezar los lados casi ortogonales
    const cbOrto = document.createElement('input'); cbOrto.type = 'checkbox'; cbOrto.checked = dc.orto;
    cbOrto.addEventListener('change', () => { dc.orto = cbOrto.checked; armarPanelSil(); });
    const lOrto = document.createElement('label'); lOrto.className = 'campo-linea'; lOrto.title = 'Al dibujar a mano y al arrastrar un vértice: si un lado queda casi horizontal o vertical (menos de 8°), queda exacto. Con Mayúsculas apretada se apaga en el momento';
    lOrto.append(cbOrto, ' A 90° al dibujar y al arrastrar vértices');
    const contenido: HTMLElement[] = pestLosa === 'forma' ? [
      // 1 · la forma de esta losa
      sub(`1 · La forma de la losa de ${n.nombre}`),
      seccionDesdeCero(),
      seccionFormas(),
      seccionEsquinas(Math.min(caja.B, caja.L)),
      // 2 · ortogonalidad
      sub('2 · Ortogonalidad y tangencia'),
      lOrto,
      h2(Object.assign(boton(modoTangente ? 'Terminar la tangente' : 'Recta tangente entre arcos', () => {
        modoTangente = !modoTangente; if (modoTangente) modoBaranda = modoBalcon = false;
        mensaje(modoTangente ? 'Tocá en la planta la recta que está entre los dos arcos: queda tangente a los dos (los arcos mantienen su círculo y cambian cuánto abarcan).' : 'Listo.');
        armarPanelSil();
      }, 'Elegí un tramo recto que está entre dos arcos y queda como la tangente común a los dos, sin quiebres'), { ariaPressed: String(modoTangente) })),
      h2(boton('Enderezar a 90°', () => enderezarLosa(), 'Los lados rectos de esta losa que están a menos de 10° de la horizontal o la vertical quedan exactos (los arcos no se tocan)')),
      // 3 · la carpintería
      sub('3 · La carpintería'),
      ...estadoCarpLosas(),
      h2(
        boton(`Losa = carpintería de ${n.nombre}`, () => {
          let ok = false; estado.cambiar(pp => { ok = losaDeCarpinteria(pp, iNivel); });
          mensaje(ok ? `La losa de ${n.nombre} tomó la forma de su carpintería (con su B y L). Es una copia: si cambiás la carpintería, volvé a tocar acá.` : `${n.nombre} no tiene carpintería.`);
        }, 'La losa de este nivel pasa a tener el contorno de su carpintería (sus arcos incluidos)'),
        boton('En todos los niveles', async () => {
          if (!(await confirmar('La losa sigue a la carpintería', 'La losa de cada nivel con carpintería pasa a tener el contorno de su carpintería (con su B y L). Los niveles sin carpintería (subsuelos) no cambian. Se puede deshacer.', 'Aplicar'))) return;
          let k = 0; estado.cambiar(pp => { fijarCarpinteria(pp); pp.niveles.forEach((_, i) => { if (losaDeCarpinteria(pp, i)) k++; }); });
          mensaje(`${k} losas tomaron la forma de su carpintería.`);
        }, 'Cada losa con el contorno de la carpintería de su nivel')),
      // 4 · los demás niveles
      sub('4 · Los demás niveles'),
      h2(
      boton('Copiar a todos los niveles', async () => {
        const nl = p.lofts?.length ?? 0;
        if (!(await confirmar('Copiar la silueta', `La losa de ${n.nombre} pasa a ser la de todos los niveles (se reemplazan las que ya tengan), con su B y L para el viento. La carpintería de cada piso no cambia (queda fija como está).${nl ? ` ${nl === 1 ? 'El loft se quita' : `Los ${nl} lofts se quitan`}: si no, volverían a generar sus losas.` : ''} Se puede deshacer.`, 'Copiar'))) return;
        let q = 0;
        estado.cambiar(pp => { q = igualarLosas(pp, pl.silueta).lofts; });
        mensaje(`Losa de ${n.nombre} copiada a los ${estado.proyecto.niveles.length} niveles; las carpinterías quedaron como estaban${q ? ` (${q === 1 ? 'se quitó el loft' : `se quitaron ${q} lofts`})` : ''}.`);
      }, 'La misma losa en todos los pisos (con su B y L para el viento); la carpintería no cambia'),
      boton('Quitar silueta', () => estado.cambiar(() => { estado.proyecto.niveles[iNivel].silueta = null; }), 'Vuelve a la del nivel de arriba o al rectángulo B × L.')),
      filaRango(),
      // 5 · B y L para el viento: la caja (el ancho que enfrenta el viento) o, en una planta curva, el rectángulo de igual área
      sub('5 · B y L para el viento'),
      ...seccionAnchoViento(),
      lSin,
      sub('6 · Barandas'),
      ...seccionBarandas(),
    ] : pestLosa === 'altura' ? [
      ...usarForma,
      seccionPerfil(),
      seccionLoft(),
      seccionTecho(techoAb),
    ] : [
      Object.assign(document.createElement('div'), { className: 'sec-sub', textContent: 'Vértices' }),
      filaV,
      Object.assign(document.createElement('p'), { className: 'nota-losa', textContent: 'Arrastrá los vértices en la planta; tocá uno para escribir sus coordenadas. Arcos, empalmes, chaflanes, desfase y formas: «Herramientas CAD…», arriba.' }),
      // el loft vive en «Altura» (es de la torre en altura), pero se busca acá: un atajo
      h2(boton('Loft de losas…', () => { pestLosa = 'altura'; lft.abierto = true; try { localStorage.setItem('torre3d.pestLosa', 'altura'); } catch { /* sin almacenamiento */ } armarPanelSil(); }, 'El loft (como el de Rhino) está en la pestaña «Altura»: elegís dos losas y las del medio pasan de una forma a la otra')),
      Object.assign(document.createElement('div'), { className: 'sec-sub', textContent: 'Importar' }),
      dxf, importar3D(),
    ];
    panelSil.append(b(`Losa de ${n.nombre}`), que, origen,
      linea(`área ${areaSilueta(pl.silueta).toFixed(1).replace('.', ',')} m² · caja ${caja.B.toFixed(2).replace('.', ',')} × ${caja.L.toFixed(2).replace('.', ',')} m · la planilla usa B × L = ${pl.B} × ${pl.L} m`),
      // los avisos de una losa generada van siempre arriba: lo que se edite a mano se pierde
      ...avisoLoft, ...avisoPerfil, ...(bSoltar.length ? [h2(...bSoltar)] : []),
      h2(porPuntos, bCad), pests, ...contenido);
  }
  /** dos listas con los niveles (desde y hasta) y un botón, para copiar algo del nivel a un rango de pisos */
  function filaDeRango(txt: string, ayuda: string, hacer: (z0: number, z1: number, a: string, b: string) => void): HTMLElement {
    const p0 = estado.proyecto;
    const fila = document.createElement('div');
    fila.className = 'fila-rango';
    fila.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:4px 0';
    const lista = (sel: number) => {
      const s2 = document.createElement('select');
      p0.niveles.forEach((nv, i) => s2.append(Object.assign(document.createElement('option'), { value: String(i), textContent: `${nv.nombre} (${nv.cota.toFixed(2).replace('.', ',')} m)`, selected: i === sel })));
      return s2;
    };
    const desde = lista(iNivel), hasta = lista(iNivel);
    desde.setAttribute('aria-label', 'Desde el nivel'); hasta.setAttribute('aria-label', 'Hasta el nivel');
    const bt = document.createElement('button'); bt.type = 'button'; bt.textContent = txt; bt.title = ayuda;
    bt.addEventListener('click', () => { const a = p0.niveles[+desde.value], c = p0.niveles[+hasta.value]; if (a && c) hacer(a.cota, c.cota, a.nombre, c.nombre); });
    fila.append(Object.assign(document.createElement('span'), { textContent: 'De' }), desde, Object.assign(document.createElement('span'), { textContent: 'a' }), hasta, bt);
    return fila;
  }
  /** barandas en los lados elegidos del borde de la losa de este nivel (solo dibujo) */
  function seccionBarandas(): HTMLElement[] {
    const p0 = estado.proyecto, n0 = p0.niveles[iNivel];
    const b = n0.barandas, nLados = b?.todo ? plantaDeNivel(p0, iNivel).silueta.length : b?.lados.length ?? 0, f2 = (x: number) => x.toFixed(2).replace('.', ',');
    const bt = (t: string, ti: string, f: () => void, pres?: boolean) => { const x = document.createElement('button'); x.type = 'button'; x.textContent = t; x.title = ti; if (pres !== undefined) x.setAttribute('aria-pressed', String(pres)); x.addEventListener('click', f); return x; };
    const elegir = bt(modoBaranda ? 'Terminar' : 'Elegir bordes en la planta', 'Cada toque en un borde de la losa le pone o le saca la baranda a ese lado (una recta o un arco entero)', () => {
      modoBaranda = !modoBaranda; if (modoBaranda) modoTangente = modoBalcon = false;
      mensaje(modoBaranda ? 'Tocá en la planta los bordes de la losa que llevan baranda (punteados, los que no tienen); otro toque la saca.' : 'Listo.');
      armarPanelSil(); dibujar();
    }, modoBaranda);
    const todo = bt('Todo el contorno', 'Baranda en todos los lados de la losa de este nivel', () => estado.cambiar(pp => barandaEnTodo(pp, iNivel, true)));
    const nada = bt('Sacar todas', 'Este nivel queda sin barandas', () => estado.cambiar(pp => barandaEnTodo(pp, iNivel, false)));
    if (!nLados) nada.disabled = true;
    const filas: HTMLElement[] = [h2(elegir, todo, nada)];
    const estado1 = document.createElement('p'); estado1.className = 'nota-losa';
    estado1.textContent = nLados ? `${n0.nombre}: baranda en ${nLados} ${nLados === 1 ? 'lado' : 'lados'} (${f2(largoBarandas(p0, iNivel))} m). Solo dibujo: no entra al cálculo.` : `${n0.nombre} no tiene barandas. Son solo dibujo (planta, 3D y SketchUp): no entran al cálculo.`;
    filas.push(estado1);
    if (nLados) {
      // el material, con su diseño (cada uno arma la baranda distinto en el 3D)
      const mat = document.createElement('div'); mat.className = 'galeria-techos galeria-barandas'; mat.setAttribute('role', 'group'); mat.setAttribute('aria-label', 'Material de la baranda');
      const ICB: Record<TipoBaranda, string> = {
        vidrio: 'M4 4 H36 M6 5 V18 H34 V5', metalica: 'M4 4 H36 M6 4 V18 M20 4 V18 M34 4 V18 M6 11 H34 M6 16 H34',
        barrotes: 'M4 4 H36 M6 4 V18 M10 4 V18 M14 4 V18 M18 4 V18 M22 4 V18 M26 4 V18 M30 4 V18 M34 4 V18', hormigon: 'M5 4 H35 V18 H5 Z M5 7 H35',
        perforada: 'M4 4 H36 M6 5 V18 H34 V5 M10 8 h1 M16 8 h1 M22 8 h1 M28 8 h1 M13 12 h1 M19 12 h1 M25 12 h1 M10 16 h1 M16 16 h1 M22 16 h1 M28 16 h1', cables: 'M4 4 H36 M6 4 V18 M34 4 V18 M6 7 H34 M6 10 H34 M6 13 H34 M6 16 H34',
      };
      TIPOS_BARANDA.forEach(tb => {
        const x = document.createElement('button'); x.type = 'button'; x.title = NOMBRE_BARANDA[tb]; x.setAttribute('aria-pressed', String((b?.tipo ?? 'vidrio') === tb));
        { const NS = 'http://www.w3.org/2000/svg', sv = document.createElementNS(NS, 'svg'), pa = document.createElementNS(NS, 'path');
          sv.setAttribute('viewBox', '0 0 40 20'); sv.setAttribute('width', '40'); sv.setAttribute('height', '20'); sv.setAttribute('aria-hidden', 'true');
          pa.setAttribute('d', ICB[tb]); pa.setAttribute('fill', 'none'); pa.setAttribute('stroke', 'currentColor'); pa.setAttribute('stroke-width', '1.5'); sv.append(pa); x.append(sv); }
        x.append(Object.assign(document.createElement('span'), { textContent: NOMBRE_BARANDA[tb] }));
        x.addEventListener('click', () => estado.cambiar(pp => { const bb = pp.niveles[iNivel].barandas; if (bb) bb.tipo = tb; }));
        mat.append(x);
      });
      filas.push(mat);
      const alto = Object.assign(document.createElement('input'), { type: 'number', min: '0.5', max: '3', step: '0.05', value: String(b?.alto ?? ALTO_BARANDA) });
      alto.setAttribute('aria-label', 'Alto de la baranda (m)'); alto.style.width = '5em';
      alto.addEventListener('change', () => { const v = +alto.value; if (v > 0 && v <= 3) estado.cambiar(pp => { const bb = pp.niveles[iNivel].barandas; if (bb) bb.alto = v; }); });
      const fila = document.createElement('div'); fila.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:4px 0';
      fila.append(Object.assign(document.createElement('span'), { textContent: 'alto' }), alto, Object.assign(document.createElement('span'), { textContent: 'm' }));
      if ((b?.tipo ?? 'vidrio') === 'hormigon') {
        const esp = Object.assign(document.createElement('input'), { type: 'number', min: '0.05', max: '0.6', step: '0.01', value: String(b?.espesor ?? ESPESOR_ANTEPECHO) });
        esp.setAttribute('aria-label', 'Espesor del antepecho (m)'); esp.style.width = '5em';
        esp.addEventListener('change', () => { const v = +esp.value; if (v > 0 && v <= 0.6) estado.cambiar(pp => { const bb = pp.niveles[iNivel].barandas; if (bb) bb.espesor = v; }); });
        fila.append(Object.assign(document.createElement('span'), { textContent: 'espesor' }), esp, Object.assign(document.createElement('span'), { textContent: 'm' }));
        const eq = document.createElement('select'); eq.setAttribute('aria-label', 'Esquinas del antepecho');
        (Object.keys(NOMBRE_ESQUINA) as EsquinaAntepecho[]).forEach(q => eq.append(new Option(NOMBRE_ESQUINA[q], q, false, (b?.esquina ?? 'redonda') === q)));
        eq.title = 'Cómo se remata la esquina de afuera del antepecho: redonda (radio = espesor), en chanfle (a 45°, cortada al espesor) o viva';
        eq.addEventListener('change', () => estado.cambiar(pp => { const bb = pp.niveles[iNivel].barandas; if (bb) bb.esquina = eq.value === 'redonda' ? null : eq.value as EsquinaAntepecho; }));
        fila.append(Object.assign(document.createElement('span'), { textContent: 'esquinas' }), eq);
      } else {
        const ac = document.createElement('select'); ac.setAttribute('aria-label', 'Terminación del metal');
        ACABADOS.forEach(a => ac.append(new Option(NOMBRE_ACABADO[a], a, false, (b?.acabado ?? 'bronce') === a)));
        ac.addEventListener('change', () => estado.cambiar(pp => { const bb = pp.niveles[iNivel].barandas; if (bb) bb.acabado = ac.value as AcabadoMetal; }));
        fila.append(Object.assign(document.createElement('span'), { textContent: 'metal' }), ac);
      }
      filas.push(fila);
      filas.push(filaDeRango('Copiar las barandas', 'Las mismas barandas (lados, tipo y alto) en los pisos del rango; los que ya tenían se reemplazan', (z0, z1, a, c) => {
        let k = 0; estado.cambiar(pp => { k = copiarBarandasARango(pp, iNivel, z0, z1); });
        mensaje(`Barandas de ${n0.nombre} copiadas a ${k} ${k === 1 ? 'nivel' : 'niveles'} (de ${a} a ${c}).`);
      }));
    }
    return filas;
  }
  /** copiar la losa del nivel a un rango de pisos (del 5º al 12º, por ejemplo): dos listas con los niveles y un botón */
  function filaRango(): HTMLElement {
    const p0 = estado.proyecto, n0 = p0.niveles[iNivel], sil0 = n0.silueta;
    const fila = document.createElement('div');
    fila.className = 'fila-rango';
    fila.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:4px 0';
    const lista = (sel: number) => {
      const s = document.createElement('select');
      p0.niveles.forEach((nv, i) => s.append(Object.assign(document.createElement('option'), { value: String(i), textContent: `${nv.nombre} (${nv.cota.toFixed(2).replace('.', ',')} m)`, selected: i === sel })));
      return s;
    };
    const desde = lista(iNivel), hasta = lista(iNivel);
    desde.setAttribute('aria-label', 'Desde el nivel'); hasta.setAttribute('aria-label', 'Hasta el nivel');
    const bt = document.createElement('button'); bt.type = 'button'; bt.textContent = 'Copiar al rango';
    bt.title = 'La misma losa en los pisos del rango (incluidos los dos extremos), con su B y L para el viento; la carpintería no cambia y los lofts siguen en los demás pisos';
    bt.addEventListener('click', () => {
      if (!sil0) return;
      const a = p0.niveles[+desde.value], c = p0.niveles[+hasta.value];
      if (!a || !c) return;
      let hechos: number[] = [], sueltos = 0;
      estado.cambiar(pp => {
        const conLoft = new Set<number>();
        pp.niveles.forEach((_, i) => { if (loftDeNivel(pp, i)) conLoft.add(i); });
        hechos = copiarLosaARango(pp, sil0, a.cota, c.cota);
        sueltos = hechos.filter(i => conLoft.has(i)).length;
      });
      mensaje(`Losa de ${n0.nombre} copiada a ${hechos.length} ${hechos.length === 1 ? 'nivel' : 'niveles'} (de ${a.nombre} a ${c.nombre}), con su B y L; las carpinterías quedaron como estaban${sueltos ? `; ${sueltos === 1 ? 'un piso que generaba un loft quedó suelto' : `${sueltos} pisos que generaban un loft quedaron sueltos`}` : ''}.`);
    });
    if (!sil0) bt.setAttribute('disabled', '');
    fila.append(Object.assign(document.createElement('span'), { textContent: 'Copiar de' }), desde, Object.assign(document.createElement('span'), { textContent: 'a' }), hasta, bt);
    return fila;
  }
  /**
   * perfil de la torre (alzado): la planta de la losa base se escala, se gira y se corre con la altura. Un alzado chico
   * con los puntos de la curva: se arrastran (a los costados cambia el ancho, arriba y abajo la altura), un toque en
   * el alzado agrega un punto; el punto elegido se ajusta con números.
   */
  function seccionPerfil(objetivo: 'losas' | 'envolvente' = 'losas'): HTMLElement {
    const f2 = (x: number) => x.toFixed(2).replace('.', ',');
    const env = objetivo === 'envolvente';
    // el mismo editor para el perfil de las losas y para la forma de la envolvente: cambia de dónde lee y dónde escribe
    const leer = (pp: Proyecto): PerfilTorre | null => (env ? pp.envolvente?.perfil ?? null : pp.perfilTorre ?? null);
    // (el perfil de la torre es el mismo del editor de Diseño → Perfil: sus alzados dibujados dejan de valer y se vuelven a leer de los niveles)
    const escribir = (pp: Proyecto, q: PerfilTorre) => { if (env) { if (pp.envolvente) pp.envolvente = { ...pp.envolvente, perfil: q }; } else { pp.perfilTorre = q; delete pp.perfil; } };
    const ab = env ? pfEnv : pfLosas;
    const p = estado.proyecto, pf = leer(p);
    const det = document.createElement('details'); det.className = 'esquinas-torre perfil-torre-carta'; det.open = ab.abierto;
    det.addEventListener('toggle', () => { ab.abierto = det.open; });
    const sum = document.createElement('summary'); sum.textContent = env ? 'Forma de la envolvente' : `Perfil de la torre${pf ? ' · activo' : ''}`; det.append(sum);
    let pfSel = ab.sel;
    const nota = (t: string) => Object.assign(document.createElement('p'), { className: 'nota-losa', textContent: t });
    const boton = (t: string, ti: string, f: () => void, prim = false) => { const x = document.createElement('button'); x.type = 'button'; x.textContent = t; x.title = ti; if (prim) x.className = 'primario'; x.addEventListener('click', f); return x; };
    const poner = (f: (q: PerfilTorre) => void) => estado.cambiar(pp => { const q: PerfilTorre = structuredClone(leer(pp) ?? { puntos: [{ h: 0, fx: 1 }, { h: 1, fx: 1 }] }); f(q); q.puntos.sort((a, b) => a.h - b.h); escribir(pp, q); });
    det.append(nota(env ? 'La piel toma su planta base y la cambia con la altura, sin tocar las losas: más angosta o más ancha, girada o inclinada. Elegí un perfil y ajustalo arrastrando los puntos del alzado.' : 'El edificio entero toma la forma de la losa base y la cambia con la altura: más angosto o más ancho, girado o inclinado. Elegí un perfil y ajustalo arrastrando los puntos del alzado.'));
    // plantillas
    const pls = document.createElement('div'); pls.className = 'galeria-perfiles';
    PERFILES.forEach(x => pls.append(boton(x.nombre, x.texto, () => { pfSel = ab.sel = null; poner(q => { q.puntos = structuredClone(x.p.puntos); q.suave = x.p.suave ?? false; q.giro = x.p.giro ?? 0; }); mensaje(`Perfil «${x.nombre}»: ajustalo arrastrando los puntos del alzado.`); })));
    det.append(pls);
    // la forma desde una tabla de alturas (cota y ancho o diámetro), pegada de Excel o medida sobre un corte
    // la forma desde una tabla de alturas (cota y ancho o diámetro), pegada de Excel o medida sobre un corte; y al revés,
    // el perfil como tabla para llevarlo a Excel, revisarlo y volver a pegarlo
    const zonaTabla = () => { const pp = estado.proyecto, q = leer(pp) ?? { puntos: [] }, ib = nivelBase(pp, q); return { pp, q, ib, z0: pp.niveles[ib]?.cota ?? 0, z1: pp.niveles[0]?.cota ?? 0 }; };
    const bTabla = boton('Pegar una tabla de alturas…', 'Cota y ancho (o diámetro) a cada altura, pegadas de Excel: se ve el alzado antes de usarla', async () => {
      const { pp, ib, z0, z1 } = zonaTabla();
      const r = await pedirTablaPerfil({ zBase: z0, zTop: z1, anchoBase: (env && pp.envolvente ? cajaSilueta(pp.envolvente.planta).B : cajaSilueta(plantaDeNivel(pp, ib).silueta).B) || 20 });
      if (!r) return;
      pfSel = ab.sel = null;
      poner(q => { q.puntos = r.puntos; q.suave = r.suave; });
      mensaje(`Forma tomada de la tabla: ${r.puntos.length} puntos, con ${r.suave ? 'una curva suave' : 'tramos rectos'} entre ellos.`);
    });
    const bCopiar = boton('Copiar como tabla', 'El perfil como tabla (cota, ancho en x y en y, corrimiento) de cada losa, para pegar en Excel', async () => {
      const { pp, q } = zonaTabla();
      if (!leer(pp)) { mensaje('Todavía no hay un perfil: elegí uno o pegá una tabla.'); return; }
      const tabla = tablaDesdePerfil(pp, q);
      try { await navigator.clipboard.writeText(tabla); mensaje('Perfil copiado como tabla: pegalo en Excel (una fila por losa).'); }
      catch { await pedirTextoLargo('El perfil como tabla', 'No se pudo copiar solo: seleccioná el texto y copialo (Ctrl+C).', tabla, 'Listo'); }
    });
    // la tabla inversa sale de las losas (la envolvente tiene su propia planta base)
    det.append(h2(bTabla, ...(pf && !env ? [bCopiar] : [])));
    if (!pf) return det;
    // alzado: eje vertical = altura (0 abajo, 1 arriba), a los costados el ancho (factor 1 = la base)
    const W = 260, H = 230, mx = W / 2, y0 = H - 16, y1 = 14, K = 62;
    const iB = nivelBase(p, pf), zb = p.niveles[iB].cota, zt = p.niveles[0].cota;
    const baseB = (env && p.envolvente ? cajaSilueta(p.envolvente.planta).B : plantaDeNivel(p, iB).B) || 20, kd = K / (baseB / 2);
    const Yh = (h: number) => y0 - h * (y0 - y1), Xf = (f: number, dx: number) => mx + f * K + dx * kd;
    const sv = el('svg', { viewBox: `0 0 ${W} ${H}`, class: 'alzado-perfil', role: 'img', 'aria-label': env ? 'Alzado de la envolvente' : 'Alzado del perfil de la torre' }) as SVGSVGElement;
    const dibujarAlzado = (q: PerfilTorre) => {
      sv.replaceChildren();
      // niveles
      p.niveles.forEach((nv, i) => { if (i > iB) return; const h = (nv.cota - zb) / (zt - zb || 1); sv.append(el('line', { x1: 8, x2: W - 8, y1: Yh(h), y2: Yh(h), class: 'nivel' })); });
      // la torre: borde derecho (fx) y el izquierdo en espejo, corridos por dx; en trazos, la cara en y (fy) si es distinta
      const hs = Array.from({ length: 61 }, (_, k) => k / 60), vs = hs.map(h => valorPerfil(q, h));
      const der = hs.map((h, k) => `${Xf(vs[k].fx, vs[k].dx).toFixed(1)},${Yh(h).toFixed(1)}`), izq = hs.map((h, k) => `${Xf(-vs[k].fx, vs[k].dx).toFixed(1)},${Yh(h).toFixed(1)}`).reverse();
      sv.append(el('polygon', { points: [...der, ...izq].join(' '), class: 'torre' }));
      if (q.puntos.some(x => x.fy !== null && x.fy !== undefined && Math.abs(x.fy - x.fx) > 1e-6)) sv.append(el('polyline', { points: hs.map((h, k) => `${Xf(vs[k].fy, vs[k].dy).toFixed(1)},${Yh(h).toFixed(1)}`).join(' '), class: 'cara-y' }));
      sv.append(el('line', { x1: mx, x2: mx, y1: y0 + 6, y2: y1 - 6, class: 'eje' }));
      q.puntos.forEach((x, i) => {
        const c = el('circle', { cx: Xf(x.fx, x.dx ?? 0), cy: Yh(x.h), r: pfSel === i ? 8 : 6, class: 'punto' + (pfSel === i ? ' sel' : ''), 'data-i': i });
        sv.append(c);
      });
      const t = el('text', { x: 8, y: H - 2, class: 'rot' }); t.textContent = `base: ${p.niveles[iB].nombre}`; sv.append(t);
      const t2 = el('text', { x: 8, y: 11, class: 'rot' }); t2.textContent = p.niveles[0].nombre; sv.append(t2);
    };
    let q = structuredClone(pf);
    dibujarAlzado(q);
    // arrastrar un punto: a los costados el ancho, arriba y abajo la altura (el primero y el último quedan en la base y la azotea)
    const aLocal = (ev: PointerEvent) => { const r = sv.getBoundingClientRect(); return { x: ((ev.clientX - r.left) / r.width) * W, y: ((ev.clientY - r.top) / r.height) * H }; };
    let arr: { i: number; id: number; movio: boolean } | null = null;
    sv.addEventListener('pointerdown', ev => {
      if (ev.button !== 0) return;
      ev.preventDefault();
      const t = (ev.target as Element).closest?.('[data-i]');
      const l = aLocal(ev);
      if (t) { arr = { i: +t.getAttribute('data-i')!, id: ev.pointerId, movio: false }; pfSel = ab.sel = arr.i; }
      else {
        // un toque en el alzado agrega un punto a esa altura, con el ancho que marca el toque
        const h = Math.max(0.01, Math.min(0.99, (y0 - l.y) / (y0 - y1))), v = valorPerfil(q, h);
        q.puntos.push({ h: +h.toFixed(3), fx: +Math.max(0.05, Math.abs(l.x - mx - v.dx * kd) / K).toFixed(3) });
        q.puntos.sort((a, b) => a.h - b.h); pfSel = ab.sel = q.puntos.findIndex(x => Math.abs(x.h - h) < 1e-3);
        arr = { i: pfSel, id: ev.pointerId, movio: true };
      }
      try { sv.setPointerCapture(ev.pointerId); } catch { /* sintético */ }
      dibujarAlzado(q);
    });
    sv.addEventListener('pointermove', ev => {
      if (!arr || ev.pointerId !== arr.id) return;
      const l = aLocal(ev), x = q.puntos[arr.i], n = q.puntos.length;
      x.fx = +Math.max(0.05, Math.min(3, (l.x - mx - (x.dx ?? 0) * kd) / K)).toFixed(3);
      if (arr.i > 0 && arr.i < n - 1) x.h = +Math.max(q.puntos[arr.i - 1].h + 0.005, Math.min(q.puntos[arr.i + 1].h - 0.005, (y0 - l.y) / (y0 - y1))).toFixed(3);
      arr.movio = true; dibujarAlzado(q);
    });
    const soltarP = () => { if (!arr) return; const m = arr.movio; arr = null; if (m) estado.cambiar(pp => { escribir(pp, structuredClone(q)); }); else armarPanelSil(); };
    sv.addEventListener('pointerup', soltarP); sv.addEventListener('pointercancel', soltarP);
    det.append(sv);
    // forma de la curva, giro, base
    const seg = document.createElement('div'); seg.className = 'seg seg-chico'; seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'Curva del perfil');
    ([[false, 'Tramos rectos'], [true, 'Curva suave']] as const).forEach(([v, t]) => { const x = boton(t, v ? 'Curva suave que pasa por todos los puntos (sin pasarse de ellos)' : 'Rectas entre los puntos: aristas y escalones', () => poner(z => { z.suave = v; })); x.setAttribute('aria-pressed', String(!!pf.suave === v)); seg.append(x); });
    const num = (rot: string, val: number, f: (x: number) => void, unidad: string, ti = '') => { const i = document.createElement('input'); i.type = 'text'; i.inputMode = 'decimal'; i.className = 'campo-vertice'; i.value = String(val).replace('.', ','); i.addEventListener('change', () => { const x = parseFloat(i.value.replace(',', '.')); if (isFinite(x)) f(x); }); const l = document.createElement('label'); l.className = 'campo-esq'; l.title = ti; l.append(rot + ' ', i, ` ${unidad}`); return l; };
    const sb = document.createElement('select'); sb.setAttribute('aria-label', 'Losa base');
    p.niveles.forEach((nv, i) => { if (nv.cota >= -1e-6 && i > 0) sb.append(new Option(nv.nombre, String(nv.cota), false, i === iB)); });
    sb.addEventListener('change', () => poner(z => { z.base = +sb.value; }));
    const lb = document.createElement('label'); lb.className = 'campo-esq'; lb.append('losa base ', sb);
    det.append(seg, lb, num('giro total', pf.giro ?? 0, x => poner(z => { z.giro = x; }), '°', 'de la base a la azotea, antihorario'));
    if (!env) {
      // con qué escribe el perfil B y L de cada losa (lo que lee la planilla para el viento)
      const sc = document.createElement('select'); sc.setAttribute('aria-label', 'B y L de cada losa');
      ([['caja', 'su caja (el ancho)'], ['area', 'igual área (plantas curvas)']] as const).forEach(([v, t]) => sc.append(new Option(t, v, false, (pf.blCriterio ?? 'caja') === v)));
      sc.addEventListener('change', () => poner(z => { z.blCriterio = sc.value === 'area' ? 'area' : null; }));
      const lc = document.createElement('label'); lc.className = 'campo-esq'; lc.title = 'Lo que lee la planilla para el viento en cada losa que genera el perfil'; lc.append('B y L de cada losa: ', sc);
      det.append(lc);
    }
    // el punto elegido
    if (pfSel !== null && pf.puntos[pfSel]) {
      const i = pfSel, x = pf.puntos[i], alt = zb + x.h * (zt - zb);
      const caja = document.createElement('div'); caja.className = 'punto-perfil';
      caja.append(Object.assign(document.createElement('b'), { textContent: `Punto ${i + 1} · a ${alt.toFixed(1).replace('.', ',')} m` }),
        num('ancho en x', +(x.fx * 100).toFixed(1), v => poner(z => { z.puntos[i].fx = v / 100; }), '%', 'respecto de la losa base'),
        num('ancho en y', +((x.fy ?? x.fx) * 100).toFixed(1), v => poner(z => { z.puntos[i].fy = Math.abs(v / 100 - z.puntos[i].fx) < 1e-9 ? null : v / 100; }), '%', 'igual que en x si no se cambia'),
        num('corrimiento x', x.dx ?? 0, v => poner(z => { z.puntos[i].dx = v; }), 'm', 'torre inclinada'),
        num('corrimiento y', x.dy ?? 0, v => poner(z => { z.puntos[i].dy = v; }), 'm'));
      if (i > 0 && i < pf.puntos.length - 1) caja.append(boton('Sacar este punto', '', () => { pfSel = ab.sel = null; poner(z => { z.puntos.splice(i, 1); }); }));
      det.append(caja);
    } else det.append(nota('Tocá un punto del alzado para ajustarlo con números; tocá en otro lado del alzado para agregar uno.'));
    const lofts = env ? 0 : (p.lofts ?? []).length;
    if (lofts) det.append(nota(`Hay ${lofts} ${lofts === 1 ? 'loft' : 'lofts'}: mandan sobre los niveles que generan.`));
    // formas por tramos: desde un piso, el perfil sigue con otra planta
    if (!env) {
      const fs = [...(pf.formas ?? [])].sort((a, b) => a.desde - b.desde);
      det.append(nota(fs.length ? 'Formas por tramos: desde cada cota, el perfil sigue escalando otra planta (la que se tomó de ese piso).' : 'Para cambiar la planta desde un piso (sin pozos arriba, otra forma en la corona), dibujá la losa de ese piso y tocá «Usar esta losa desde este piso» en la carta de la losa.'));
      if (fs.length) {
        const lista = document.createElement('div'); lista.className = 'fila-acciones';
        fs.forEach(fo => { const nm = p.niveles.find(nv => Math.abs(nv.cota - fo.desde) < 1e-6)?.nombre ?? `${f2(fo.desde)} m`; lista.append(boton(`✕ desde ${nm}`, 'Sacar esta forma: desde ahí sigue la forma de abajo', () => poner(z => { z.formas = (z.formas ?? []).filter(x => Math.abs(x.desde - fo.desde) > 1e-6); }))); });
        det.append(lista);
      }
    }
    // a qué se aplica (el mismo perfil del editor de Diseño → Perfil, que lo dibuja en los dos alzados)
    if (!env && pf) {
      const sg = document.createElement('div'); sg.className = 'seg chico'; sg.setAttribute('role', 'group'); sg.setAttribute('aria-label', 'A qué se aplica el perfil');
      ([['losas', 'Losas y planilla', 'Escala y gira la losa de cada nivel y escribe B, L y el corrimiento'], ['medidas', 'Solo la planilla', 'Escribe B, L y el corrimiento de cada nivel; las losas quedan como están']] as const).forEach(([v, t, ti]) => {
        const x = document.createElement('button'); x.type = 'button'; x.textContent = t; x.title = ti; x.setAttribute('aria-pressed', String((pf.aplica ?? 'losas') === v));
        x.addEventListener('click', () => poner(q => { q.aplica = v === 'losas' ? null : v; }));
        sg.append(x);
      });
      det.append(h2(nota('Se aplica a:')), sg, nota('Es el mismo perfil que se dibuja en los dos alzados de Diseño → Perfil. La inclinación corre el nivel entero (losa y muros).'));
    }
    if (!env) det.append(h2(boton('Quitar el perfil', 'Las losas quedan como están ahora (como siluetas propias)', () => { pfSel = ab.sel = null; ab.sel = null; estado.cambiar(pp => { delete pp.perfilTorre; delete pp.perfil; }); })));
    void aplicarPerfil;
    return det;
  }
  /**
   * losa desde cero: formas de arranque con sus medidas, dibujarla a mano vértice por vértice, y salientes (balcones,
   * voladizos) o entrantes (retiros) en un lado. Abierta de entrada si el nivel todavía no tiene silueta propia.
   */
  function seccionDesdeCero(): HTMLElement {
    const p = estado.proyecto, n = p.niveles[iNivel], pl = plantaDeNivel(p, iNivel);
    const det = document.createElement('details'); det.className = 'esquinas-torre losa-cero';
    det.open = dc.abierto ?? (!pl.propia || !p.muros.length);
    // (un details nuevo ya abierto también avisa «toggle»: solo cuenta si cambió, si no la carta se rearma sin fin)
    det.addEventListener('toggle', () => { if (dc.abierto === det.open) return; dc.abierto = det.open; if (!det.open && dc.previa) { dc.previa = null; pedirDibujo(); } });
    const sum = document.createElement('summary'); sum.textContent = 'Losa desde cero'; det.append(sum);
    const nota = (t: string) => { const x = document.createElement('p'); x.className = 'nota-losa'; x.textContent = t; return x; };
    const boton = (t: string, ti: string, f: () => void, prim = false) => { const x = document.createElement('button'); x.type = 'button'; x.textContent = t; x.title = ti; if (prim) x.className = 'primario'; x.addEventListener('click', f); return x; };
    // galería de formas con su dibujito
    const gal = document.createElement('div'); gal.className = 'galeria-formas'; gal.setAttribute('role', 'group'); gal.setAttribute('aria-label', 'Forma de la losa');
    (Object.keys(FORMAS_LOSA) as FormaLosa[]).forEach(f => {
      const v = formaLosa(f, FORMAS_LOSA[f].def), x = document.createElement('button'); x.type = 'button'; x.title = `${FORMAS_LOSA[f].nombre}: ${FORMAS_LOSA[f].texto}`; x.setAttribute('aria-pressed', String(dc.forma === f));
      if (!('error' in v)) {
        const ps = puntosSilueta(v, 10), xs = ps.map(q => q.x), ys = ps.map(q => q.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), k = 26 / Math.max(x1 - x0, y1 - y0);
        const sv = el('svg', { viewBox: '0 0 30 30', width: 30, height: 30, 'aria-hidden': 'true' });
        sv.append(el('polygon', { points: ps.map(q => `${(15 + (q.x - (x0 + x1) / 2) * k).toFixed(1)},${(15 - (q.y - (y0 + y1) / 2) * k).toFixed(1)}`).join(' ') }));
        x.append(sv);
      }
      const t = document.createElement('span'); t.textContent = FORMAS_LOSA[f].nombre; x.append(t);
      x.addEventListener('click', () => { dc.forma = f; dc.med = { ...FORMAS_LOSA[f].def }; dc.previa = 'forma'; armarPanelSil(); dibujar(); });
      gal.append(x);
    });
    det.append(nota('1 · Elegí una forma y escribí sus medidas (en metros). Queda centrada en la planta.'), gal);
    const ROT: Record<keyof MedidasLosa, string> = { B: 'B (ancho en x)', L: 'L (largo en y)', a: 'a (ancho de las alas)', r: 'r (radio de las esquinas)', n: 'lados', Bs: 'ancho de arriba' };
    const campos = document.createElement('div'); campos.className = 'campos-forma';
    FORMAS_LOSA[dc.forma].medidas.forEach(k => {
      const i = document.createElement('input'); i.type = 'text'; i.inputMode = 'decimal'; i.className = 'campo-vertice'; i.value = String(dc.med[k] ?? '').replace('.', ',');
      i.addEventListener('input', () => { const x = parseFloat(i.value.replace(',', '.')); if (isFinite(x)) dc.med[k] = x; dc.previa = 'forma'; avisoForma(); pedirDibujo(); });
      const l = document.createElement('label'); l.className = 'campo-esq'; l.append(ROT[k] + ' ', i, k === 'n' ? '' : ' m'); campos.append(l);
    });
    // lo que está mal en las medidas se dice acá mismo, mientras se escribe (y la vista previa no se dibuja)
    const errF = document.createElement('p'); errF.className = 'error-losa'; errF.setAttribute('role', 'status');
    const avisoForma = () => { const v = formaLosa(dc.forma, dc.med); errF.textContent = 'error' in v ? v.error : dc.previa === 'forma' ? `Vista previa en la planta (línea de trazos). «Usar» la aplica.` : ''; errF.classList.toggle('mal', 'error' in v); };
    avisoForma();
    const blc = document.createElement('input'); blc.type = 'checkbox'; blc.checked = dc.bl; blc.addEventListener('change', () => { dc.bl = blc.checked; });
    const lbl = document.createElement('label'); lbl.className = 'campo-linea'; lbl.title = 'La planilla toma de cada nivel B y L (para el viento): con esto quedan iguales a la caja de la forma'; lbl.append(blc, ' B y L de la planilla = la caja de la forma');
    const usar = (todos: boolean) => {
      const v = formaLosa(dc.forma, dc.med);
      if ('error' in v) { void avisar('error', 'No se puede armar la forma', v.error); return; }
      estado.cambiar(pp => {
        const c = cajaSilueta(v);
        // (en todos: también se quitan los lofts, que si no volverían a generar sus losas; ver igualarLosas.ts)
        if (todos) { igualarLosas(pp, v, dc.bl); return; }
        [iNivel].forEach(k => { pp.niveles[k].silueta = v.map(q => JSON.parse(JSON.stringify(q))); if (dc.bl) { pp.niveles[k].B = +c.B.toFixed(2); pp.niveles[k].L = +c.L.toFixed(2); } });
      });
      dc.previa = null;
      mensaje(`${FORMAS_LOSA[dc.forma].nombre} en ${todos ? 'todos los niveles' : n.nombre}. Ajustala arrastrando los vértices o con «Herramientas CAD…».`);
    };
    det.append(campos, errF, lbl, h2(boton(`Usar en ${n.nombre}`, 'La losa de este nivel pasa a tener esta forma', () => usar(false), true), boton('Usar en todos los niveles', 'Todas las losas con esta forma (después se cambian de a una o con un loft)', async () => { if (await confirmar('Forma en todos los niveles', `Las losas de los ${p.niveles.length} niveles pasan a ser «${FORMAS_LOSA[dc.forma].nombre}» (se reemplazan las que tengan)${p.lofts?.length ? '; los lofts se quitan (si no, volverían a generar sus losas)' : ''}. Se puede deshacer.`, 'Usar')) usar(true); })));
    // a mano
    det.append(nota('2 · O dibujala a mano: tocá los vértices en la planta, uno por uno, y cerrala tocando el primero.'));
    const ort = document.createElement('input'); ort.type = 'checkbox'; ort.checked = dc.orto; ort.addEventListener('change', () => { dc.orto = ort.checked; });
    const lo = document.createElement('label'); lo.className = 'campo-linea'; lo.append(ort, ' a 90° (horizontal o vertical)');
    det.append(h2(trazo ? boton('Cancelar el dibujo', 'Esc', () => { trazo = null; trazoCursor = null; fs.aMano = false; armarPanelSil(); dibujar(); indicar(INDIC.silueta); })
      : boton('Dibujar la losa a mano', 'Tocá los vértices en la planta; se pegan a la grilla. Enter o tocar el primero: cierra. Retroceso: borra el último. Esc: cancela.', () => { trazo = []; trazoCursor = null; armarPanelSil(); dibujar(); indicar(INDIC_TRAZO); }, true), ...(trazo ? [] : [boton('Con curvas, por puntos', 'La línea pasa suave por los puntos que toques (sobre la foto de un plano o libre); cada punto puede ser de curva o vértice', () => { ponerModo('mover'); cur.nueva('losa'); })]), lo));
    // salientes y entrantes
    const lados = ladosLosa(pl.silueta);
    if (dc.lado >= lados.length) dc.lado = 0;
    det.append(nota('3 · Balcones, voladizos y retiros: un rectángulo que sale (o entra) de un lado recto.'));
    const sl = document.createElement('select'); sl.setAttribute('aria-label', 'Lado');
    lados.forEach(l => sl.append(new Option(`Lado ${l.i + 1} · mira ${l.mira} · ${l.largo.toFixed(2).replace('.', ',')} m${l.recto ? '' : ' (curvo)'}`, String(l.i), false, l.i === dc.lado)));
    sl.addEventListener('change', () => { dc.lado = +sl.value; if (dc.previa !== 'meter') dc.previa = 'sacar'; avisoSal(); dibujar(); });
    const num = (rot: string, val: number | null, f: (x: number | null) => void, ti = '') => { const i = document.createElement('input'); i.type = 'text'; i.inputMode = 'decimal'; i.className = 'campo-vertice'; i.value = val === null ? '' : String(val).replace('.', ','); i.placeholder = val === null ? 'medio' : ''; i.addEventListener('input', () => { const x = parseFloat(i.value.replace(',', '.')); f(isFinite(x) ? x : null); if (dc.previa !== 'meter') dc.previa = 'sacar'; avisoSal(); pedirDibujo(); }); const l = document.createElement('label'); l.className = 'campo-esq'; l.title = ti; l.append(rot + ' ', i, ' m'); return l; };
    const errS = document.createElement('p'); errS.className = 'error-losa'; errS.setAttribute('role', 'status');
    const avisoSal = () => {
      if (!dc.previa || dc.previa === 'forma') { errS.textContent = ''; return; }
      const r = salienteEnLado(pl.silueta, dc.lado, dc.ancho, (dc.previa === 'meter' ? -1 : 1) * Math.abs(dc.prof), dc.centro);
      errS.textContent = 'error' in r ? r.error : `Vista previa del ${dc.previa === 'meter' ? 'retiro' : 'balcón'} en la planta.`;
      errS.classList.toggle('mal', 'error' in r);
    };
    const bSacar = boton('Sacar (balcón)', 'Agrega un rectángulo hacia afuera del lado elegido (resaltado en la planta)', () => aplicar(1), true), bMeter = boton('Meter (retiro)', 'Saca un rectángulo hacia adentro del lado elegido', () => aplicar(-1));
    // al pasar por encima (o tocar el campo) cada botón muestra lo que haría
    ([[bSacar, 'sacar'], [bMeter, 'meter']] as const).forEach(([b, q]) => { b.addEventListener('pointermove', () => { if (dc.previa !== q) { dc.previa = q; avisoSal(); pedirDibujo(); } }); b.addEventListener('focus', () => { dc.previa = q; avisoSal(); pedirDibujo(); }); });
    const botonesSal = h2(bSacar, bMeter);
    avisoSal();
    const aplicar = (signo: 1 | -1) => {
      const r = salienteEnLado(pl.silueta, dc.lado, dc.ancho, signo * Math.abs(dc.prof), dc.centro);
      if ('error' in r) { void avisar('error', signo > 0 ? 'No se puede agregar el saliente' : 'No se puede hacer el entrante', r.error); return; }
      dc.previa = null;
      estado.cambiar(pp => { const nv = pp.niveles[iNivel]; nv.silueta = r; if (dc.bl) { const c = cajaSilueta(r); nv.B = +c.B.toFixed(2); nv.L = +c.L.toFixed(2); } });
      mensaje(signo > 0 ? `Saliente de ${dc.ancho} × ${dc.prof} m en el lado ${dc.lado + 1}.` : `Entrante de ${dc.ancho} × ${dc.prof} m en el lado ${dc.lado + 1}.`);
    };
    det.append(sl,
      num('ancho', dc.ancho, x => { if (x && x > 0) dc.ancho = x; }), num('profundidad', dc.prof, x => { if (x && x > 0) dc.prof = x; }),
      num('centro a', dc.centro, x => { dc.centro = x; }, 'distancia del centro del saliente al primer vértice del lado (vacío: en el medio del lado)'),
      errS, botonesSal);
    return det;
  }
  const OPF: Record<OpForma, [string, string]> = { sumar: ['Sumar', 'Agrega la forma a la losa (tienen que pisarse o tocarse)'], restar: ['Restar', 'Le saca la forma a la losa; si cae en el medio, queda un hueco de losa'], comun: ['Lo común', 'Deja solo lo que está en la losa y en la forma'] };
  /** sumar, restar o dejar lo común entre la losa y una forma que se pone con el mouse (o se dibuja a mano) */
  function seccionFormas(): HTMLElement {
    const det = document.createElement('details'); det.className = 'esquinas-torre losa-cero'; det.open = fs.abierto;
    det.addEventListener('toggle', () => { if (fs.abierto === det.open) return; fs.abierto = det.open; if (!det.open && fs.activa) { fs.activa = false; fs.c = null; pedirDibujo(); } });
    const sum = document.createElement('summary'); sum.textContent = 'Sumar o restar una forma'; det.append(sum);
    const boton = (t: string, ti: string, f: () => void, prim = false) => { const x = document.createElement('button'); x.type = 'button'; x.textContent = t; x.title = ti; if (prim) x.className = 'primario'; x.addEventListener('click', f); return x; };
    const seg = document.createElement('div'); seg.className = 'seg seg-chico'; seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'Qué hacer con la forma');
    (Object.keys(OPF) as OpForma[]).forEach(k => { const x = boton(OPF[k][0], OPF[k][1], () => { fs.op = k; armarPanelSil(); pedirDibujo(); if (fs.activa) indicar(indicForma()); }); x.setAttribute('aria-pressed', String(fs.op === k)); seg.append(x); });
    const sf = document.createElement('select'); sf.setAttribute('aria-label', 'Forma'); (Object.keys(FORMAS_LOSA) as FormaLosa[]).forEach(f => sf.append(new Option(FORMAS_LOSA[f].nombre, f, false, f === fs.forma)));
    sf.addEventListener('change', () => { fs.forma = sf.value as FormaLosa; fs.med = { ...FORMAS_LOSA[fs.forma].def }; const k = 6 / Math.max(fs.med.B, fs.med.L); (['B', 'L', 'a', 'r', 'Bs'] as const).forEach(q => { if (fs.med[q] !== undefined) fs.med[q] = +(fs.med[q]! * k).toFixed(2); }); armarPanelSil(); pedirDibujo(); });
    const err = document.createElement('p'); err.className = 'error-losa'; err.setAttribute('role', 'status');
    const revisar = () => { const v = formaLosa(fs.forma, fs.med); err.textContent = 'error' in v ? v.error : ''; err.classList.toggle('mal', 'error' in v); };
    const campo = (rot: string, val: number, f: (x: number) => void, un = ' m') => { const i = document.createElement('input'); i.type = 'text'; i.inputMode = 'decimal'; i.className = 'campo-vertice'; i.value = String(val).replace('.', ','); i.addEventListener('input', () => { const x = parseFloat(i.value.replace(',', '.')); if (isFinite(x)) f(x); revisar(); pedirDibujo(); }); const l = document.createElement('label'); l.className = 'campo-esq'; l.append(`${rot} `, i, un); return l; };
    const ROT: Record<keyof MedidasLosa, string> = { B: 'ancho', L: 'largo', a: 'ancho de las alas', r: 'radio de las esquinas', n: 'lados', Bs: 'ancho de arriba' };
    const campos = document.createElement('div'); campos.className = 'campos-forma';
    FORMAS_LOSA[fs.forma].medidas.forEach(k => campos.append(campo(k === 'B' && fs.forma === 'circulo' ? 'diámetro' : ROT[k], fs.med[k] ?? 0, x => { fs.med[k] = x; }, k === 'n' ? '' : ' m')));
    if (fs.forma !== 'circulo') campos.append(campo('girada', fs.giro, x => { fs.giro = x; }, ' °'));
    const ct = document.createElement('input'); ct.type = 'checkbox'; ct.checked = fs.todos; ct.addEventListener('change', () => { fs.todos = ct.checked; }); const lt = document.createElement('label'); lt.className = 'campo-linea'; lt.append(ct, ' en las losas de todos los niveles');
    const n = document.createElement('p'); n.className = 'nota-losa'; n.textContent = fs.activa ? 'Movela sobre la planta y tocá dónde va. Se pueden poner varias; Esc termina.' : 'Elegí la forma y ponela con el mouse, o dibujala vértice por vértice.';
    revisar();
    det.append(seg, sf, campos, err, lt, n, h2(
      fs.activa ? boton('Terminar', 'Esc', () => soltarForma()) : boton('Poner en la planta', 'La forma va con el cursor: tocá dónde queda', () => { trazo = null; dc.previa = null; fs.activa = true; fs.c = null; armarPanelSil(); dibujar(); indicar(indicForma()); }, true),
      boton('Dibujarla a mano', 'Tocá los vértices; al cerrarla se suma o se resta', () => { fs.activa = false; fs.c = null; fs.aMano = true; dc.previa = null; trazo = []; trazoCursor = null; armarPanelSil(); dibujar(); indicar(`Dibujá la forma: tocá los vértices uno por uno y cerrala tocando el primero (o con Enter). ${OPF[fs.op][1]}.`); })));
    return det;
  }
  const indicForma = () => `${fs.op === 'comun' ? 'Dejar lo común con' : OPF[fs.op][0]} una forma: movela sobre la losa y tocá dónde va (el centro se pega a los nodos y a los ejes). Esc termina.`;
  function soltarForma() { fs.activa = false; fs.c = null; armarPanelSil(); dibujar(); indicar(INDIC.silueta); }
  /** suma o resta la forma en este nivel (o en todos) y avisa qué pasó */
  function aplicarForma(forma: Vertice[]) {
    const generada = (k: number) => !!loftDeNivel(estado.proyecto, k) || (!!estado.proyecto.perfilTorre && k < nivelBase(estado.proyecto, estado.proyecto.perfilTorre) && !estado.proyecto.niveles[k].manual);
    const suelta = !fs.todos && generada(iNivel);   // la arma el perfil o un loft: se suelta, si no la pisaría
    const p0 = estado.proyecto, ks = fs.todos ? p0.niveles.map((_, k) => k).filter(k => (k === 0 || plantaDeNivel(p0, k).propia) && !generada(k)) : [iNivel], f1 = (x: number) => x.toFixed(1).replace('.', ',');
    // (una losa sin forma propia usa la del nivel de arriba: en «todos» alcanza con cambiar las propias)
    const rs = ks.map(k => ({ k, r: combinarFormas(plantaDeNivel(p0, k).silueta, forma, fs.op) })), bien = rs.filter((x): x is { k: number; r: Exclude<typeof x.r, { error: string }> } => !('error' in x.r));
    if (!bien.length) { mensaje((rs[0].r as { error: string }).error); return false; }
    // restar otra vez donde ya hay un hueco no agrega otro encima
    const z = p0.niveles[iNivel].cota, hn = bien[0].r.huecos;
    if (hn.length && hn.every(h => (p0.huecosLosa ?? []).some(x => huecoEn(x, z) && h.every(q => adentro(q, x.v, 0.05))))) { mensaje('Ahí ya hay un hueco de losa.'); return false; }
    estado.cambiar(pp => {
      bien.forEach(({ k, r }) => { const nv = pp.niveles[k]; nv.silueta = r.v; if (suelta) nv.manual = true; if (dc.bl) { const c = cajaSilueta(r.v); nv.B = +c.B.toFixed(2); nv.L = +c.L.toFixed(2); } });
      const h = bien[0].r.huecos;
      h.forEach(v => { const hs = (pp.huecosLosa ??= []); let k = 1; while (hs.some(x => x.id === `H${k}`)) k++; hs.push({ id: `H${k}`, nombre: `Hueco ${k}`, v: v.map(q => ({ x: +q.x.toFixed(4), y: +q.y.toFixed(4) })), ...(fs.todos ? {} : { zDesde: pp.niveles[iNivel].cota, zHasta: pp.niveles[iNivel].cota }) }); });
    });
    const b = bien[0].r, falt = rs.length - bien.length;
    mensaje(`${b.huecos.length ? 'Quedó un hueco en el medio de la losa. ' : ''}${fs.todos ? `Losas de todos los niveles${falt ? `, menos ${falt} que la forma no toca` : ''}${bien.length > 1 ? ' (las medidas, de la de arriba)' : ''}` : `Losa de ${pp0Nombre()}`}: de ${f1(b.antes)} a ${f1(b.despues)} m².${suelta ? ' Quedó suelta del perfil (o del loft) que la armaba.' : ''} Ctrl+Z deshace.`);
    return true;
  }
  const pp0Nombre = () => estado.proyecto.niveles[iNivel]?.nombre ?? '';
  /** fila de botones */
  function h2(...xs: HTMLElement[]) { const d = document.createElement('div'); d.className = 'fila-acciones'; d.append(...xs); return d; }
  /**
   * loft de losas (como el de Rhino): la losa que se está viendo es la primera; se elige la otra (y, si se quiere,
   * losas del medio que también mandan) y las siluetas de todas las losas entre ellas salen de interpolarlas
   */
  function seccionLoft(): HTMLElement {
    const p = estado.proyecto, n = p.niveles[iNivel];
    const det = document.createElement('details'); det.className = 'esquinas-torre loft-losas'; det.open = lft.abierto;
    det.addEventListener('toggle', () => { lft.abierto = det.open; });
    const sum = document.createElement('summary'); sum.textContent = `Loft de losas${p.lofts?.length ? ` (${p.lofts.length})` : ''}`; det.append(sum);
    const nota = (t: string) => { const x = document.createElement('p'); x.className = 'nota'; x.textContent = t; return x; };
    const fila = (rot: string, ...hijos: (HTMLElement | string)[]) => { const l = document.createElement('label'); l.className = 'campo-esq'; l.append(rot, ...hijos); return l; };
    const nombreDe = (z: number) => p.niveles.find(x => Math.abs(x.cota - z) < 1e-6)?.nombre ?? `${z} m`;
    const fz = (z: number) => z.toFixed(2).replace('.', ',');
    det.append(nota('Como el Loft de Rhino: elegís dos losas y la silueta de todas las que quedan entre ellas sale de pasar de una forma a la otra. Las losas sección se siguen editando; las del medio se recalculan solas.'));
    // la otra losa
    if (lft.otra !== null && (Math.abs(lft.otra - n.cota) < 1e-6 || !p.niveles.some(x => Math.abs(x.cota - lft.otra!) < 1e-6))) lft.otra = null;
    lft.medias = lft.medias.filter(z => p.niveles.some(x => Math.abs(x.cota - z) < 1e-6) && Math.abs(z - n.cota) > 1e-6 && (lft.otra === null || Math.abs(z - lft.otra) > 1e-6));
    const sOtra = document.createElement('select');
    sOtra.append(new Option('— elegí la otra losa —', ''));
    p.niveles.forEach(x => { if (Math.abs(x.cota - n.cota) > 1e-6) sOtra.append(new Option(`${x.nombre} (${fz(x.cota)} m)`, String(x.cota), false, lft.otra !== null && Math.abs(x.cota - lft.otra) < 1e-6)); });
    sOtra.addEventListener('change', () => { lft.otra = sOtra.value === '' ? null : Number(sOtra.value); armarPanelSil(); });
    det.append(fila('Losa 1 ', Object.assign(document.createElement('b'), { textContent: `${n.nombre} (la que estás viendo)` })), fila('Losa 2 ', sOtra));
    if (lft.otra !== null) {
      const z0 = Math.min(n.cota, lft.otra), z1 = Math.max(n.cota, lft.otra);
      const entre = p.niveles.filter(x => x.cota > z0 + 1e-6 && x.cota < z1 - 1e-6);
      // losas del medio que también mandan (loft por varias secciones)
      const sMed = document.createElement('select');
      sMed.append(new Option('+ losa del medio que también manda…', ''));
      entre.filter(x => !lft.medias.some(z => Math.abs(z - x.cota) < 1e-6)).forEach(x => sMed.append(new Option(`${x.nombre} (${fz(x.cota)} m)`, String(x.cota))));
      sMed.addEventListener('change', () => { if (sMed.value !== '') lft.medias.push(Number(sMed.value)); armarPanelSil(); });
      if (entre.length > 1) det.append(fila('Secciones ', sMed));
      lft.medias.forEach(z => { const q = document.createElement('button'); q.type = 'button'; q.textContent = `✕ ${nombreDe(z)}`; q.title = 'Sacar esta losa de las secciones'; q.addEventListener('click', () => { lft.medias = lft.medias.filter(w => Math.abs(w - z) > 1e-6); armarPanelSil(); }); det.append(q); });
      const seg = document.createElement('div'); seg.className = 'seg seg-chico'; seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'Tipo de loft');
      ([['recto', 'Recto'], ['suave', 'Suave']] as const).forEach(([v, t]) => { const x = document.createElement('button'); x.type = 'button'; x.textContent = t; x.setAttribute('aria-pressed', String(lft.tipo === v)); x.title = v === 'recto' ? 'Tramos rectos entre secciones («Straight sections» de Rhino): las caras son planas o regladas.' : 'Curva suave en altura («Normal» de Rhino): pasa por todas las secciones y llega vertical a las de los extremos.'; x.addEventListener('click', () => { lft.tipo = v; armarPanelSil(); }); seg.append(x); });
      const giro = document.createElement('input'); giro.type = 'text'; giro.inputMode = 'decimal'; giro.className = 'campo-vertice'; giro.value = String(lft.giro).replace('.', ',');
      giro.addEventListener('change', () => { const g = parseFloat(giro.value.replace(',', '.')); lft.giro = isFinite(g) ? g : 0; });
      const bl = document.createElement('input'); bl.type = 'checkbox'; bl.checked = lft.bl; bl.addEventListener('change', () => { lft.bl = bl.checked; });
      const generadas = entre.filter(x => !lft.medias.some(z => Math.abs(z - x.cota) < 1e-6)).length;
      det.append(fila('Forma ', seg), fila('Giro total ', giro, ' °'),
        fila('B y L de la caja ', bl),
        nota(`Genera ${generadas} ${generadas === 1 ? 'losa' : 'losas'} entre ${nombreDe(z0)} y ${nombreDe(z1)}. El giro (antihorario, de la losa más baja a la más alta) se reparte con la altura. Con «B y L de la caja», cada losa generada le pasa a la planilla su ancho y su largo; si no, siguen los B y L que tenga.`));
      const hacer = document.createElement('button'); hacer.type = 'button'; hacer.className = 'primario'; hacer.textContent = 'Hacer el loft';
      hacer.addEventListener('click', async () => {
        const p2 = estado.proyecto;
        const l: Loft = { id: nuevoIdLoft(p2), cotas: [n.cota, lft.otra!, ...lft.medias].sort((a, b) => a - b), ...(lft.tipo === 'suave' ? { tipo: 'suave' as const } : {}), ...(lft.giro ? { giro: lft.giro } : {}), ...(lft.bl ? {} : { bl: false }) };
        const pr = problemaLoft(p2, l);
        if (pr) { await avisar('error', 'No se puede hacer el loft', pr); return; }
        // dos lofts no pueden generar la misma losa ni pisarse: cada losa la manda uno solo
        const choca = (p2.lofts ?? []).find(o => { const a = [...o.cotas].sort((x, y) => x - y); return a[0] < z1 - 1e-6 && a[a.length - 1] > z0 + 1e-6; });
        if (choca) { const a = [...choca.cotas].sort((x, y) => x - y); await avisar('error', 'Se pisa con otro loft', `El loft ${choca.id} ya va de ${nombreDe(a[0])} a ${nombreDe(a[a.length - 1])}. Dos lofts pueden compartir una losa extrema, pero no superponerse: quitá ese loft o elegí otras losas.`); return; }
        estado.cambiar(pp => { pp.lofts = [...(pp.lofts ?? []), l]; });
        lft.otra = null; lft.medias = [];
        mensaje(`Loft ${l.id}: ${generadas} ${generadas === 1 ? 'losa generada' : 'losas generadas'} entre ${nombreDe(z0)} y ${nombreDe(z1)}. Miralas en el 3D.`);
        armarPanelSil();
      });
      det.append(hacer);
    }
    // lofts hechos
    (p.lofts ?? []).forEach(l => {
      const a = [...l.cotas].sort((x, y) => x - y), pr = problemaLoft(p, l), { intermedios } = nivelesDeLoft(p, l);
      const caja = document.createElement('div'); caja.className = 'loft-item';
      const t = document.createElement('span');
      t.textContent = `${l.id} · ${a.map(nombreDe).join(' → ')} · ${l.tipo === 'suave' ? 'suave' : 'recto'}${l.giro ? ` · giro ${String(l.giro).replace('.', ',')}°` : ''} · ${intermedios.length} losas${pr ? ` · ⚠ ${pr}` : ''}`;
      const ir = document.createElement('button'); ir.type = 'button'; ir.textContent = 'Ver'; ir.title = 'Ir a la losa más baja del loft';
      ir.addEventListener('click', () => { estado.nivelPlanta = a[0]; dibujar(); });
      const quitar = document.createElement('button'); quitar.type = 'button'; quitar.textContent = 'Quitar';
      quitar.title = 'Saca el loft: las losas que generó quedan con la forma que tienen ahora (como siluetas propias).';
      quitar.addEventListener('click', () => { estado.cambiar(pp => { pp.lofts = (pp.lofts ?? []).filter(o => o.id !== l.id); if (!pp.lofts.length) delete pp.lofts; }); mensaje(`Loft ${l.id} quitado: las losas quedan como estaban.`); armarPanelSil(); });
      const borrar = document.createElement('button'); borrar.type = 'button'; borrar.textContent = 'Quitar y borrar losas';
      borrar.title = 'Saca el loft y borra la silueta, B y L de las losas que generó: vuelven a heredar las de arriba.';
      borrar.addEventListener('click', async () => {
        if (!(await confirmar('Quitar el loft', `Se saca el loft ${l.id} y ${intermedios.length} losas vuelven a heredar la silueta, B y L del nivel de arriba. Se puede deshacer.`, 'Quitar'))) return;
        estado.cambiar(pp => { intermedios.forEach(i => { const nv = pp.niveles[i]; nv.silueta = null; nv.B = null; nv.L = null; }); pp.lofts = (pp.lofts ?? []).filter(o => o.id !== l.id); if (!pp.lofts.length) delete pp.lofts; });
        armarPanelSil();
      });
      caja.append(t, ir, quitar, borrar);
      det.append(caja);
    });
    return det;
  }
  /**
   * esquinas de la torre de una vez: redondeadas, en chaflán o sustraídas, en la losa y/o la carpintería de este nivel
   * o de todos. Cambia la forma que recibe el viento (presiones 3D y túneles), no B y L de la planilla.
   */
  /** @param enCarp desde la carta de la carpintería: por defecto cambia solo la carpintería (desde la losa, solo la losa) */
  function seccionEsquinas(ancho: number, enCarp = false): HTMLElement {
    const queAhora = () => (enCarp ? esq.queCarp : esq.que);
    const det = document.createElement('details'); det.className = 'esquinas-torre'; det.open = esq.abierto;
    det.addEventListener('toggle', () => { esq.abierto = det.open; });
    const sum = document.createElement('summary'); sum.textContent = 'Esquinas (viento)'; det.append(sum);
    const elegir = <T extends string>(rot: string, ops: [T, string][], val: T, al: (x: T) => void) => {
      const s2 = document.createElement('select');
      ops.forEach(([v, t]) => s2.append(new Option(t, v, false, v === val)));
      s2.addEventListener('change', () => { al(s2.value as T); armarPanelSil(); });
      const l = document.createElement('label'); l.className = 'campo-esq'; l.append(rot, s2); return l;
    };
    const medida = (rot: string, v: number, al: (x: number) => void) => {
      const i = document.createElement('input'); i.type = 'text'; i.inputMode = 'decimal'; i.value = String(v).replace('.', ','); i.className = 'campo-vertice';
      i.addEventListener('change', () => { const x = parseFloat(i.value.replace(',', '.')); if (isFinite(x) && x > 0) al(x); armarPanelSil(); });
      const l = document.createElement('label'); l.className = 'campo-esq'; l.append(rot, i, ' m'); return l;
    };
    const pct = (x: number) => `${((100 * x) / (ancho || 1)).toFixed(0)} % del ancho`;
    det.append(
      elegir<TipoEsquina>('Forma', [['redondeada', 'redondeadas (arco)'], ['chaflan', 'en chaflán (ochava)'], ['sustraida', 'sustraídas (retranqueo)']], esq.tipo, x => { esq.tipo = x; }),
      medida(esq.tipo === 'redondeada' ? 'radio r ' : esq.tipo === 'chaflan' ? 'corte d ' : 'a ', esq.a, x => { esq.a = x; }),
      ...(esq.tipo === 'sustraida' ? [medida('b ', esq.b, x => { esq.b = x; })] : []),
      elegir('Contorno', [['ambas', 'losa y carpintería'], ['losa', 'solo la losa'], ['carpinteria', 'solo la carpintería']], queAhora(), x => { if (enCarp) esq.queCarp = x; else esq.que = x; }),
      elegir('Niveles', [['todos', 'todos los niveles'], ['este', 'solo este nivel']], esq.todos ? 'todos' : 'este', x => { esq.todos = x === 'todos'; }),
    );
    const nota = document.createElement('p'); nota.className = 'nota';
    nota.textContent = esq.tipo === 'redondeada'
      ? `r = ${pct(esq.a)}. Como referencia, el Eurocódigo (EN 1991-1-4) baja el arrastre de un prisma cuadrado con el factor ψr = 1 − 2,5·r/b ≥ 0,5: acá ψr ≈ ${psiRedondeo(esq.a, ancho).toFixed(2).replace('.', ',')}.`
      : esq.tipo === 'chaflan'
        ? `d = ${pct(esq.a)}. Ochavas de 5 a 10 % del ancho ya achican el despegue del aire en las esquinas, el arrastre y, sobre todo, la sacudida lateral por los remolinos.`
        : `a × b = ${esq.a} × ${esq.b} m (${pct(esq.a)}). El retranqueo rompe el despegue en dos aristas más chicas y desordena los remolinos: baja la sacudida lateral.`;
    const aplicar = document.createElement('button'); aplicar.type = 'button'; aplicar.className = 'primario'; aplicar.textContent = 'Aplicar a las esquinas salientes';
    aplicar.addEventListener('click', async () => {
      const p2 = estado.proyecto;
      const niveles = esq.todos ? p2.niveles.map((_, k) => k) : [iNivel];
      const r = esquinasEnNiveles(p2, { tipo: esq.tipo, a: esq.a, b: esq.b, que: queAhora(), niveles });
      if (!r.cambios.length) { await avisar('error', 'No se cambió ninguna esquina', r.avisos.join(' ') || 'No hay esquinas salientes entre lados rectos.'); return; }
      // con envolvente diseñada aparte, la carpintería de sus pisos no se toca piso por piso: se tratan las esquinas de
      // la piel (las secciones de esos pisos, o la planta base si va por perfil) y los pisos la siguen
      let enPiel = 0, saltados = 0, base = false;
      estado.cambiar(() => {
        const pp = estado.proyecto, env = pp.envolvente;
        r.cambios.forEach(c => {
          const nv = pp.niveles[c.i];
          if (c.que === 'losa') { nv.silueta = c.v; return; }
          const genEnv = !!env && tramoEn(pp, nv.cota)?.modo === 'continua' && !nv.carpManual && !pp.carpinteriaFija;
          if (!genEnv) { soltarCarp(nv); nv.carpinteria = c.v; return; }
          const sec = seccionEnv(c.i);
          if (sec) { const t = tratarEsquinas(sec.v, esq.tipo, esq.a, esq.b ?? esq.a); if (!('error' in t)) { sec.v = t.map(copiarVertice); enPiel++; } return; }
          if (!seccionesEnvolvente(env) && !base) { const t = tratarEsquinas(env!.planta, esq.tipo, esq.a, esq.b ?? esq.a); if (!('error' in t)) { env!.planta = t.map(copiarVertice); base = true; enPiel++; } return; }
          if (!seccionesEnvolvente(env)) return;
          saltados++;
        });
      });
      const msj = [...r.avisos];
      if (base) msj.push('En la envolvente se trataron las esquinas de su planta base: todos sus pisos las siguen.');
      else if (enPiel) msj.push(`En la envolvente se trataron ${enPiel} ${enPiel === 1 ? 'sección' : 'secciones'}.`);
      if (saltados) msj.push(`${saltados} ${saltados === 1 ? 'piso' : 'pisos'} de la envolvente que no son sección pasan de una sección a otra: para tratarlos, hacé una sección en ese piso.`);
      if (msj.length) await avisar('info', 'Esquinas tratadas', msj.join(' '));
    });
    const pie = document.createElement('p'); pie.className = 'nota';
    pie.textContent = 'Se tratan las esquinas salientes entre lados rectos (las entrantes y las curvas quedan). Se puede deshacer. Cambia la forma que recibe el viento en las presiones 3D y en los túneles 2D y 3D (ahí se comparan el arrastre, la fuerza lateral y la velocidad crítica); la planilla y el CIRSOC 102 siguen con B, L y los Cp de la norma, que no premian la forma de las esquinas (eso pide un ensayo en túnel de viento).';
    det.append(nota, aplicar, pie);
    return det;
  }
  // biblioteca de piezas tipo: se eligen forma y medidas, se ve su J y se ubica con un clic en la planta
  const bIns = document.createElement('button');
  bIns.type = 'button'; bIns.textContent = 'Insertar…';
  bIns.title = 'Piezas tipo (tabique, L, T, C, U, doble T, núcleo, columna) con sus medidas y su J; se ubican con un clic y quedan agrupadas.';
  bIns.addEventListener('click', () => ponerModo(modo === 'insertar' ? 'mover' : 'insertar'));
  const panelIns = document.createElement('div');
  panelIns.className = 'calco-panel piezas-panel';
  panelIns.hidden = true;
  dock.appendChild(panelIns);   // en la columna de cartas, como las demás herramientas (antes flotaba a la derecha)
  // calar: vanos en tabiques y núcleos (puertas con dintel o huecos de toda la altura)
  const bCalar = document.createElement('button');
  bCalar.type = 'button'; bCalar.textContent = 'Calar';
  bCalar.title = 'Abrir un vano en un tabique o en una cara de un núcleo: tocá el muro donde va el vano. Puerta con dintel (los dos tramos siguen trabajando juntos) o hueco de toda la altura.';
  // (desde «Artefactos», Calar vuelve a calar muros; si ya se estaba calando, sale)
  bCalar.addEventListener('click', () => { if (modo === 'calar' && calQue === 'losa' && huecoTipo !== 'hueco') { calQue = 'muro'; huecoTipo = 'hueco'; losaIni = null; armarPanelCal(); dibujar(); return; } ponerModo(modo === 'calar' ? 'mover' : 'calar'); });
  // artefactos (ascensores y plenos): la misma herramienta de calar la losa, con el tipo elegido
  const bArt = document.createElement('button');
  bArt.type = 'button'; bArt.textContent = 'Artefactos';
  bArt.title = `Ascensores (lado mínimo ${LADO_MIN_ASCENSOR.toFixed(2).replace('.', ',')} m) y plenos: dos esquinas en la planta; atraviesan las losas de toda la torre o de un nivel a otro`;
  bArt.addEventListener('click', () => { if (modo === 'calar' && calQue === 'losa' && huecoTipo !== 'hueco') { ponerModo('mover'); return; } calQue = 'losa'; huecoTipo = 'ascensor'; losaIni = null; huecoSel = null; ponerModo('calar'); bArt.setAttribute('aria-pressed', 'true'); });
  const bLazo = document.createElement('button');
  bLazo.type = 'button'; bLazo.textContent = 'Lazo';
  bLazo.title = 'Elegir varios dibujando un lazo alrededor (entra todo muro con el centro adentro; un grupo, si entra entero). Mayúsculas: suma a lo elegido · Alt: saca. También: Mayúsculas + arrastrar el fondo en «Mover». Supr borra lo elegido.';
  bLazo.addEventListener('click', () => ponerModo(modo === 'lazo' ? 'mover' : 'lazo'));
  const panelCal = document.createElement('div');
  panelCal.className = 'calco-panel piezas-panel calar-panel';
  panelCal.hidden = true;
  dock.appendChild(panelCal);   // ídem (Calar y Artefactos)
  let calAncho = 0.9, calTipo: 'puerta' | 'ventana' | 'hueco' = 'puerta', calAlto = 2.1, calAntepecho = 0.9;
  /** entrepiso más chico donde está el elemento (para que la abertura deje dintel en todos los pisos) */
  const entrepisoMin = (m: Muro) => {
    const p = estado.proyecto, zF = p.niveles.at(-1)?.cota ?? 0, zT = p.niveles[0]?.cota ?? 0;
    const zs = p.niveles.map(n => n.cota).filter(z => z >= Math.max(0, m.zDesde ?? zF) - 1e-6 && z <= (m.zHasta ?? zT) + 1e-6).sort((a, b) => a - b);
    let h = Infinity; for (let i = 0; i + 1 < zs.length; i++) h = Math.min(h, zs[i + 1] - zs[i]);
    return isFinite(h) ? h : 3;
  };
  /** polígono de la abertura en planta (el hueco en el espesor del elemento), para marcarla */
  const marcasAbertura = (m: Muro, a: Abertura): Punto[][] => {
    const t = tipoDe(m);
    if (t === 'tubo-circ') {
      const R = m.largo / 2, r = dInterior(m) / 2, rm = (R + r) / 2 || R / 2, c = (a.s * Math.PI) / 180, w = a.ancho / rm;
      const n = 10, ext = Array.from({ length: n + 1 }, (_, i) => { const th = c - w / 2 + (w * i) / n; return { x: m.x + R * Math.cos(th), y: m.y + R * Math.sin(th) }; });
      const int = Array.from({ length: n + 1 }, (_, i) => { const th = c + w / 2 - (w * i) / n; return { x: m.x + r * Math.cos(th), y: m.y + r * Math.sin(th) }; });
      return [[...ext, ...int]];
    }
    if (t === 'perfil') { const pg = tramoDeMuro(m, a.s - a.ancho / 2, a.s + a.ancho / 2); return pg.length ? [pg] : []; }
    const e = t === 'tubo-rect' ? Math.min(m.espesor, m.largo / 2, (m.ladoY ?? m.largo) / 2) : m.espesor;
    const caja = (cx: number, cy: number, ax: number, ay: number) => [{ x: cx - ax / 2, y: cy - ay / 2 }, { x: cx + ax / 2, y: cy - ay / 2 }, { x: cx + ax / 2, y: cy + ay / 2 }, { x: cx - ax / 2, y: cy + ay / 2 }];
    if (t === 'tabique') return [m.dir === 'X' ? caja(m.x + a.s, m.y, a.ancho, e) : caja(m.x, m.y + a.s, e, a.ancho)];
    if (t === 'tubo-rect') {
      const B = m.largo, H = m.ladoY ?? m.largo;
      switch (a.cara ?? 'y-') {
        case 'y+': return [caja(m.x + a.s, m.y + H / 2 - e / 2, a.ancho, e)];
        case 'y-': return [caja(m.x + a.s, m.y - H / 2 + e / 2, a.ancho, e)];
        case 'x+': return [caja(m.x + B / 2 - e / 2, m.y + a.s, e, a.ancho)];
        case 'x-': return [caja(m.x - B / 2 + e / 2, m.y + a.s, e, a.ancho)];
      }
    }
    return [];
  };
  /** la abertura que se pondría tocando el elemento en q (null si el elemento no se puede calar así) */
  const aberturaEn = (m: Muro, q: Punto): Abertura | null => {
    const u = ubicarAbertura(m, q); if (!u) return null;
    const a: Abertura = { s: +u.s.toFixed(3), ancho: calAncho, desde: calTipo === 'ventana' ? calAntepecho : 0, alto: calAlto, ...(u.cara ? { cara: u.cara } : {}) };
    const k = caraAbertura(m, a); if (k) a.s = +aGuia(k, a.s, a.ancho).toFixed(3);
    return a;
  };
  /** abertura elegida en «Calar» (se mueve, cambia o quita), vano calado elegido (se cierra) y arrastre de la abertura */
  let abSel: { id: string; i: number } | null = null, vanoSel: string | null = null;
  /** hueco de losa que se arrastra: entero, o una esquina (contra la opuesta, que queda quieta) */
  let arrHueco: { id: string; q0: Punto; v0: Punto[]; fija: Punto | null; movio: boolean } | null = null;
  let arrAb: { id: string; i: number; s0: number; q0: number; movio: boolean } | null = null;
  type Cara = { o: Punto; u: Punto; n: Punto; L: number; e: number };
  /** la cara recta donde está la abertura: centro, dirección a lo largo, normal hacia afuera, largo y espesor (null en el tubo circular) */
  const caraAbertura = (m: Muro, a: Abertura): Cara | null => {
    const t = tipoDe(m);
    if (t === 'tabique') return { o: { x: m.x, y: m.y }, u: m.dir === 'X' ? { x: 1, y: 0 } : { x: 0, y: 1 }, n: m.dir === 'X' ? { x: 0, y: 1 } : { x: -1, y: 0 }, L: m.largo, e: m.espesor };
    if (t === 'tubo-rect') {
      const B = m.largo, H = m.ladoY ?? m.largo, e = Math.min(m.espesor, B / 2, H / 2);
      switch (a.cara ?? 'y-') {
        case 'y+': return { o: { x: m.x, y: m.y + H / 2 - e / 2 }, u: { x: 1, y: 0 }, n: { x: 0, y: 1 }, L: B, e };
        case 'y-': return { o: { x: m.x, y: m.y - H / 2 + e / 2 }, u: { x: 1, y: 0 }, n: { x: 0, y: -1 }, L: B, e };
        case 'x+': return { o: { x: m.x + B / 2 - e / 2, y: m.y }, u: { x: 0, y: 1 }, n: { x: 1, y: 0 }, L: H - 2 * e, e };
        case 'x-': return { o: { x: m.x - B / 2 + e / 2, y: m.y }, u: { x: 0, y: 1 }, n: { x: -1, y: 0 }, L: H - 2 * e, e };
      }
    }
    return null;
  };
  const sobreCara = (k: Cara, q: Punto) => (q.x - k.o.x) * k.u.x + (q.y - k.o.y) * k.u.y;
  const fm = (v: number) => v.toFixed(2).replace('.', ',');
  /**
   * referencias para acotar una abertura sobre su cara: las guías que la cruzan (botón «Cotas e imán a las guías») y
   * los bordes de las otras aberturas de la misma cara. La cota de cada lado va a la más cercana (o al borde del muro).
   */
  type Ref = { s: number; nombre: string; tipo: 'guia' | 'calado' };
  let calGuias = (() => { try { return localStorage.getItem('torre3d.calarGuias') !== 'no'; } catch { return true; } })();
  const refsGuia = (k: Cara): Ref[] => (calGuias && opGuias.ver ? crucesSobre(estado.proyecto.guias ?? [], k.o, k.u, -k.L / 2 + 1e-6, k.L / 2 - 1e-6).map(x => ({ ...x, tipo: 'guia' as const })) : []);
  const refsCalados = (m: Muro, cara: string | undefined, sin?: number): Ref[] => (m.aberturas ?? []).flatMap((b, j) => (j === sin || (b.cara ?? 'y-') !== (cara ?? 'y-') ? [] :
    [{ s: b.s - b.ancho / 2, nombre: 'abertura', tipo: 'calado' as const }, { s: b.s + b.ancho / 2, nombre: 'abertura', tipo: 'calado' as const }]));
  /** la referencia más cercana de cada lado de la abertura [c0, c1] (sin contar las que coinciden con el borde) */
  const vecinas = (refs: Ref[], c0: number, c1: number) => ({
    izq: refs.filter(r => r.s <= c0 - 0.005).sort((a, b) => b.s - a.s)[0] as Ref | undefined,
    der: refs.filter(r => r.s >= c1 + 0.005).sort((a, b) => a.s - b.s)[0] as Ref | undefined,
  });
  const nombreRef = (r: Ref) => (r.nombre === 'abertura' ? 'la otra abertura' : r.nombre === 'guía' ? 'la guía' : `el ${r.nombre}`);
  /** imán de las guías: un borde o el centro de la abertura (ancho w, centro s) cae sobre la guía más cercana */
  const aGuia = (k: Cara, s0: number, w: number): number => {
    let mejor = s0, d = tolPx() / escala;
    refsGuia(k).forEach(r => [r.s + w / 2, r.s - w / 2, r.s].forEach(c => { if (Math.abs(c - s0) < d) { d = Math.abs(c - s0); mejor = c; } }));
    return mejor;
  };
  /** el hueco de toda la altura que se calaría tocando w en q: la cara (en un núcleo, la más cercana), su centro y si entra */
  const huecoPrevio = (w: Muro, q: Punto) => {
    const caras = tipoDe(w) === 'tubo-rect' ? tuboEnTabiques(w, (() => { let k = 0; return () => `__${k++}`; })()) : [w];
    const dist = (c: Muro) => (c.dir === 'X' ? Math.abs(q.y - c.y) + Math.max(0, Math.abs(q.x - c.x) - c.largo / 2) : Math.abs(q.x - c.x) + Math.max(0, Math.abs(q.y - c.y) - c.largo / 2));
    const c = [...caras].sort((a2, b2) => dist(a2) - dist(b2))[0];
    const sc = c.dir === 'X' ? c.x : c.y, s0 = sc - c.largo / 2;
    const kc: Cara = { o: { x: c.x, y: c.y }, u: c.dir === 'X' ? { x: 1, y: 0 } : { x: 0, y: 1 }, n: c.dir === 'X' ? { x: 0, y: 1 } : { x: -1, y: 0 }, L: c.largo, e: c.espesor };
    const sq = aGuia(kc, (c.dir === 'X' ? q.x : q.y) - sc, calAncho) + sc;
    const cen = Math.min(s0 + c.largo - 0.1 - calAncho / 2, Math.max(s0 + 0.1 + calAncho / 2, sq));
    return { c, kc, sc, cen, ok: calAncho <= c.largo - 0.2, refs: [...refsGuia(kc), ...(tipoDe(w) === 'tabique' ? refsCalados(w, undefined) : [])] };
  };
  /** cotas de una abertura sobre su cara: del borde del elemento a la abertura, el ancho y de la abertura al otro borde */
  const dibCotasCara = (X: (x: number) => number, Y: (y: number) => number, escala: number, k: Cara, c0: number, c1: number, cls: string, refs: Ref[] = []) => {
    const g = el('g', { class: `cota cotas-vano ${cls}` });
    const P = (s2: number, d: number) => ({ x: k.o.x + k.u.x * s2 + k.n.x * d, y: k.o.y + k.u.y * s2 + k.n.y * d });
    const d0 = k.e / 2 + 2 / escala, d1 = k.e / 2 + 20 / escala, vert = !k.u.x;
    const ln = (a: Punto, b: Punto, c: string) => g.appendChild(el('line', { x1: X(a.x), y1: Y(a.y), x2: X(b.x), y2: Y(b.y), class: c }));
    // de cada lado, hasta la guía o la otra abertura más cercana; si no hay, hasta el borde del muro
    const { izq, der } = vecinas(refs, c0, c1);
    const marcas = [izq ? izq.s : -k.L / 2, c0, c1, der ? der.s : k.L / 2];
    const refDe = [izq, undefined, undefined, der];
    marcas.forEach((s2, j) => ln(P(s2, d0), P(s2, d1 + 4 / escala), 'cota-ext' + (refDe[j] ? ` ${refDe[j]!.tipo}` : '')));
    // un borde (o el centro) justo sobre una guía: se nombra del otro lado del muro
    refs.filter(r => r.tipo === 'guia').forEach(r => {
      const sobre = Math.abs(r.s - c0) < 0.005 ? 'borde' : Math.abs(r.s - c1) < 0.005 ? 'borde' : Math.abs(r.s - (c0 + c1) / 2) < 0.005 ? 'centro' : '';
      if (!sobre) return;
      const t = P(r.s, -(k.e / 2 + 12 / escala)), tx = X(t.x), ty = Y(t.y);
      g.appendChild(el('text', { x: tx, y: ty, class: 'cota-txt en-guia', 'text-anchor': 'middle', 'dominant-baseline': 'central', ...(vert ? { transform: `rotate(-90 ${tx} ${ty})` } : {}) }, `${sobre} en ${r.nombre}`));
    });
    for (let i = 0; i < 3; i++) {
      const v = marcas[i + 1] - marcas[i]; if (v < 0.005) continue;
      ln(P(marcas[i], d1), P(marcas[i + 1], d1), 'cota-lin');
      [marcas[i], marcas[i + 1]].forEach(s2 => { const q = P(s2, d1); g.appendChild(el('line', { x1: X(q.x) - 3.5, y1: Y(q.y) + 3.5, x2: X(q.x) + 3.5, y2: Y(q.y) - 3.5, class: 'cota-marca' })); });
      // tramo corto: el número va afuera (antes del primero, después del último) o una fila más afuera (el ancho)
      const corto = v * escala < 36, med = (marcas[i] + marcas[i + 1]) / 2;
      const t = !corto ? P(med, d1 + 9 / escala) : i === 0 ? P(marcas[0] - 6 / escala, d1) : i === 2 ? P(marcas[3] + 6 / escala, d1) : P(med, d1 + 24 / escala), tx = X(t.x), ty = Y(t.y);
      const ref = i === 0 ? izq : i === 2 ? der : undefined;
      g.appendChild(el('text', { x: tx, y: ty, class: 'cota-txt' + (i === 1 ? ' cota-ancho' : '') + (ref ? ` ${ref.tipo}` : ''), 'text-anchor': !corto || i === 1 ? 'middle' : i === 0 ? 'end' : 'start', 'dominant-baseline': 'central', ...(vert ? { transform: `rotate(-90 ${tx} ${ty})` } : {}) }, ref ? `${fm(v)} · ${ref.nombre}` : fm(v)));
    }
    return g;
  };
  /** en un muro curvo, las medidas de la abertura se leen sobre la curva: hasta cada punta y el ancho */
  const dibCotasCurva = (X: (x: number) => number, Y: (y: number) => number, w: Muro, a: Abertura) => {
    const g = el('g', { class: 'cota cotas-vano' }), L = ejeDe(w)?.L ?? 0; if (!L) return g;
    const poner = (s: number, t: string, cls = '') => { const c = enEje(w, s); if (!c) return; const e = (w.receta?.e ?? w.espesor) + 13 / escala; g.appendChild(el('text', { x: X(c.p.x + c.u.y * e), y: Y(c.p.y - c.u.x * e), class: 'cota-txt' + cls, 'text-anchor': 'middle', 'dominant-baseline': 'central' }, t)); };
    poner(a.s, fm(a.ancho), ' cota-ancho');
    if (!w.receta?.cerrado) { const i = a.s - a.ancho / 2, f = L - a.s - a.ancho / 2; if (i > 0.3) poner(i / 2, fm(i)); if (f > 0.3) poner(L - f / 2, fm(f)); }
    return g;
  };
  /** la abertura bajo el punto (en el piso que se ve) */
  const aberturaBajo = (q: Punto, zN: number): { id: string; i: number } | null => {
    const p = estado.proyecto, zF = p.niveles.at(-1)?.cota ?? 0, zT = p.niveles[0]?.cota ?? 0;
    // de lejos un muro mide 3 o 4 px de ancho: se toma la abertura más cercana a menos de 6 px (sin esto, tocar la puerta
    // recién puesta decía «se pisa con otra abertura»)
    let cerca: { id: string; i: number } | null = null, dMin = 6 / escala;
    for (const m of p.muros) {
      if (!m.aberturas?.length || !presenteEn(m, zN, zF, zT) || muroOculto(p, m)) continue;
      for (let i = 0; i < m.aberturas.length; i++) for (const pg of marcasAbertura(m, m.aberturas[i])) {
        if (dentroPol(q, pg)) return { id: m.id, i };
        pg.forEach((a, k) => { const b = pg[(k + 1) % pg.length], dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / (dx * dx + dy * dy || 1))), d = Math.hypot(a.x + t * dx - q.x, a.y + t * dy - q.y); if (d < dMin) { dMin = d; cerca = { id: m.id, i }; } });
      }
    }
    return cerca;
  };
  /** el vano calado (hueco entre dos tramos) bajo el punto: devuelve el tramo que guarda el vano */
  const vanoBajo = (q: Punto): string | null => {
    const p = estado.proyecto;
    for (const m of p.muros) {
      const o = m.vano && p.muros.find(x => x.id === m.vano!.con); if (!o) continue;
      const a = (m.dir === 'X' ? m.x : m.y) + m.largo / 2, b = (o.dir === 'X' ? o.x : o.y) - o.largo / 2;
      const s2 = m.dir === 'X' ? q.x : q.y, d = m.dir === 'X' ? q.y - m.y : q.x - m.x;
      if (s2 >= Math.min(a, b) - 0.05 && s2 <= Math.max(a, b) + 0.05 && Math.abs(d) <= m.espesor / 2 + 0.1) return m.id;
    }
    return null;
  };
  /** quita la abertura elegida o cierra el vano elegido */
  const quitarCalado = () => {
    if (abSel) {
      const { id, i } = abSel; abSel = null;
      estado.cambiar(pp => { const w = pp.muros.find(o => o.id === id); if (w) { w.aberturas = (w.aberturas ?? []).filter((_, k) => k !== i); if (!w.aberturas.length) delete w.aberturas; } });
      mensaje(`${id}: abertura quitada. Ctrl+Z deshace.`); armarPanelCal(); return true;
    }
    if (vanoSel) {
      const r = cerrarVano(estado.proyecto.muros, vanoSel); vanoSel = null;
      if ('error' in r) mensaje(`No se pudo cerrar el vano: ${r.error}.`);
      else { estado.cambiar(() => { estado.proyecto.muros = r.muros; }); mensaje(`Vano cerrado: ${r.id} vuelve a ser un solo muro. Ctrl+Z deshace.`); }
      armarPanelCal(); return true;
    }
    return false;
  };
  /** calar un muro o la losa (huecos de ascensor, escalera); hueco de losa en dibujo y elegido */
  let calQue: 'muro' | 'losa' = 'muro', losaIni: Punto | null = null, cursorLosa: Punto | null = null, huecoSel: string | null = null;
  /** qué se cala en la losa: un hueco común, un ascensor (lado mínimo 1,80 m) o un pleno */
  let huecoTipo: TipoArtefacto = 'hueco';
  const rectHueco = (a: Punto, b: Punto) => [{ x: a.x, y: a.y }, { x: b.x, y: a.y }, { x: b.x, y: b.y }, { x: a.x, y: b.y }].map(q => ({ x: +q.x.toFixed(3), y: +q.y.toFixed(3) }));
  let previaCalar: { id: string; q: Punto } | null = null;
  function armarPanelCal() {
    panelCal.replaceChildren();
    if (modo === 'calar') indicar(calQue === 'losa' ? INDIC_HUECO : INDIC.calar);
    // uno solo apretado: Artefactos con un ascensor o un pleno, Calar con lo demás
    const art = modo === 'calar' && calQue === 'losa' && huecoTipo !== 'hueco';
    bArt.setAttribute('aria-pressed', String(art)); bCalar.setAttribute('aria-pressed', String(modo === 'calar' && !art));
    const que = document.createElement('div'); que.className = 'seg seg-chico'; que.setAttribute('role', 'group');
    ([['muro', 'Muro (vano)'], ['losa', 'Losa (hueco)']] as const).forEach(([k, t]) => {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.setAttribute('aria-pressed', String(calQue === k));
      b.addEventListener('click', () => { calQue = k; losaIni = null; huecoSel = null; abSel = null; vanoSel = null; previaCalar = null; armarPanelCal(); dibujar(); }); que.append(b);
    });
    if (calQue === 'losa') { armarPanelHueco(que); return; }
    const tit = document.createElement('b'); tit.textContent = 'Calar un vano';
    const seg = document.createElement('div'); seg.className = 'seg seg-chico'; seg.setAttribute('role', 'group');
    ([['puerta', 'Puerta', ''], ['ventana', 'Ventana', ''], ['hueco', 'Toda la altura', 'Hueco a toda la altura (sin dintel)']] as const).forEach(([k, t, tt]) => {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = t; if (tt) b.title = tt; b.setAttribute('aria-pressed', String(calTipo === k));
      b.addEventListener('click', () => { if (k !== calTipo) calAlto = k === 'ventana' ? 1.2 : 2.1; calTipo = k; armarPanelCal(); dibujar(); }); seg.append(b);
    });
    const campoC = (etq: string, v: number, f: (x: number) => void) => {
      const l = document.createElement('label'); l.className = 'fila-vertices';
      // con coma, como el resto de la app (el campo numérico del navegador muestra punto)
      const i = document.createElement('input'); i.type = 'text'; i.inputMode = 'decimal'; i.value = fm(v); i.className = 'campo-vertice';
      i.addEventListener('change', () => { const x = parseFloat(i.value.replace(',', '.')); if (x >= 0) { f(+x.toFixed(2)); dibujar(); } else i.value = fm(v); });
      l.append(etq, ' ', i, ' m'); return l;
    };
    const filas: HTMLElement[] = [campoC('ancho', calAncho, x => { if (x > 0) calAncho = x; })];
    if (calTipo !== 'hueco') filas.push(campoC('alto', calAlto, x => { if (x > 0) calAlto = x; }));
    if (calTipo === 'ventana') filas.push(campoC('antepecho', calAntepecho, x => { calAntepecho = x; }));
    const ayuda = document.createElement('span');
    ayuda.textContent = calTipo === 'puerta'
      ? 'Puerta en cada piso, desde el piso hasta el alto elegido. El elemento sigue entero (se ve completo en la planta) y arriba queda el dintel; el cálculo usa el J de la sección más débil, el corte por la puerta.'
      : calTipo === 'ventana'
        ? 'Ventana en cada piso, con antepecho abajo y dintel arriba. El elemento sigue entero; el cálculo usa el J del corte por la ventana.'
        : 'Abertura de toda la altura (sin dintel): en un tabique suelto, cada tramo pasa a ser una pieza que trabaja sola; en un núcleo, la sección queda abierta (C).';
    const como = document.createElement('span'); como.textContent = calTipo === 'hueco'
      ? 'Tocá el muro donde va el vano. Un núcleo se pasa a sus cuatro tabiques y se cala la cara tocada. Deshacer: Ctrl+Z.'
      : 'Tocá el tabique, la cara del núcleo o el tubo circular donde va la abertura. Para moverla o sacarla: tocala. Deshacer: Ctrl+Z.';
    // cotas e imán a las guías (y siempre, la distancia a la abertura más cercana del mismo muro)
    const nG = (estado.proyecto.guias ?? []).length;
    const bG = document.createElement('button'); bG.type = 'button'; bG.textContent = 'Cotas e imán a las guías'; bG.setAttribute('aria-pressed', String(calGuias));
    bG.title = 'Las cotas de la abertura van hasta la guía más cercana que cruza el muro (si no, hasta el borde), y al ponerla o arrastrarla un borde o el centro se pega a las guías. La distancia a la otra abertura del mismo muro se acota siempre.';
    bG.addEventListener('click', () => { calGuias = !calGuias; try { localStorage.setItem('torre3d.calarGuias', calGuias ? 'si' : 'no'); } catch { /* sin almacenamiento */ } armarPanelCal(); dibujar(); });
    const filaG = document.createElement('div'); filaG.className = 'fila-vertices'; filaG.append(bG);
    if (calGuias && !nG) { const sp = document.createElement('span'); sp.className = 'nota-chica'; sp.textContent = 'no hay guías: armalas en «Guías»'; filaG.append(sp); }
    else if (calGuias && !opGuias.ver) { const sp = document.createElement('span'); sp.className = 'nota-chica'; sp.textContent = 'las guías están ocultas («Guías» → ver guías)'; filaG.append(sp); }
    // la ayuda larga, plegada: el cuadro tapaba media planta (justo donde va el vano)
    const det = document.createElement('details'); det.className = 'calar-ayuda';
    const sum = document.createElement('summary'); sum.textContent = '¿Cómo se usa?';
    det.append(sum, ayuda, como);
    const corto = document.createElement('span'); corto.textContent = calTipo === 'hueco' ? 'Tocá el muro donde va el vano.' : 'Tocá el muro donde va la abertura; tocá una hecha para moverla o sacarla.';
    panelCal.append(tit, que, seg, ...filas, filaG, corto, det);
    // lo elegido: la abertura (mover, medidas, quitar) o el vano de toda la altura (cerrar)
    const p = estado.proyecto;
    const mkE = <K extends keyof HTMLElementTagNameMap>(t: K, txt = '', cls = '') => { const e = document.createElement(t); if (txt) e.textContent = txt; if (cls) e.className = cls; return e; };
    const w = abSel && p.muros.find(x => x.id === abSel!.id), a = w && w.aberturas?.[abSel!.i];
    if (abSel && !a) abSel = null;
    if (w && a) {
      const k = caraAbertura(w, a), i = abSel!.i;
      const caja = mkE('div', '', 'calar-elegido');
      // quitar y soltar van arriba: al pie, había que bajar por la carta para encontrarlos
      const bq = mkE('button', 'Quitar la abertura', 'peligro'); bq.type = 'button'; bq.title = 'También: Supr'; bq.addEventListener('click', () => quitarCalado());
      const bs = mkE('button', 'Soltar'); bs.type = 'button'; bs.title = 'Dejarla como está y seguir calando'; bs.addEventListener('click', () => { abSel = null; armarPanelCal(); dibujar(); });
      const fq = mkE('div', '', 'fila-vertices'); fq.append(bq, bs);
      caja.append(mkE('b', `${a.desde > 1e-6 ? 'Ventana' : 'Puerta'} en ${w.id}${a.cara ? ` (cara ${a.cara})` : ''}`), fq);
      const cambiarAb = (f: (o: Abertura) => void, inp: HTMLInputElement, v: number) => {
        const nueva = { ...a }; f(nueva);
        const err = problemaAbertura({ ...w, aberturas: [...(w.aberturas ?? []).filter((_, q) => q !== i), nueva] }, nueva, entrepisoMin(w));
        if (err) { mensaje(`${w.id}: ${err}.`); inp.value = fm(v); return; }
        estado.cambiar(pp => { const x = pp.muros.find(o => o.id === w.id); if (x?.aberturas) x.aberturas[i] = nueva; }); armarPanelCal();
      };
      const campo = (etq: string, v: number, f: (o: Abertura, x: number) => void, tit2 = '') => {
        const l = mkE('label', '', 'fila-vertices'); if (tit2) l.title = tit2; const inp = mkE('input'); inp.type = 'text'; inp.inputMode = 'decimal'; inp.className = 'campo-vertice'; inp.value = fm(v);
        inp.addEventListener('change', () => { const x = Number(inp.value.replace(',', '.')); if (!isFinite(x) || x < 0) { inp.value = fm(v); return; } cambiarAb(o => f(o, +x.toFixed(3)), inp, v); });
        l.append(etq, ' ', inp, ' m'); return l;
      };
      if (k) {
        const ini = a.s - a.ancho / 2 + k.L / 2, fin = k.L / 2 - a.s - a.ancho / 2;
        caja.append(campo(k.u.x ? 'desde el borde izq.' : 'desde el borde de abajo', ini, (o, x) => { o.s = +(x + o.ancho / 2 - k.L / 2).toFixed(3); }, 'Distancia del borde del elemento al borde de la abertura'),
          campo(k.u.x ? 'hasta el borde der.' : 'hasta el borde de arriba', fin, (o, x) => { o.s = +(k.L / 2 - x - o.ancho / 2).toFixed(3); }));
        // y a la guía o la otra abertura más cercana de cada lado
        const { izq, der } = vecinas([...refsGuia(k), ...refsCalados(w, a.cara, i)], a.s - a.ancho / 2, a.s + a.ancho / 2);
        if (izq) caja.append(campo(`desde ${nombreRef(izq)} (${k.u.x ? 'izq.' : 'abajo'})`, a.s - a.ancho / 2 - izq.s, (o, x) => { o.s = +(izq.s + x + o.ancho / 2).toFixed(3); }));
        if (der) caja.append(campo(`hasta ${nombreRef(der)} (${k.u.x ? 'der.' : 'arriba'})`, der.s - a.s - a.ancho / 2, (o, x) => { o.s = +(der.s - x - o.ancho / 2).toFixed(3); }));
      }
      caja.append(campo('ancho', a.ancho, (o, x) => { o.ancho = x; }), campo('alto', a.alto, (o, x) => { o.alto = x; }));
      if (a.desde > 1e-6) caja.append(campo('antepecho', a.desde, (o, x) => { o.desde = x; }));
      caja.append(mkE('span', 'Arrastrala para moverla a lo largo del muro: las cotas muestran dónde queda.', 'nota-chica'));
      seg.after(caja);
      // las medidas de la próxima abertura se esconden: repetidas debajo de las de la elegida, no se sabía cuál era cuál
      filas.forEach(x => x.remove()); corto.remove();
    }
    const vm = vanoSel && p.muros.find(x => x.id === vanoSel), vo = vm && vm.vano && p.muros.find(x => x.id === vm.vano!.con);
    if (vanoSel && !vo) vanoSel = null;
    if (vm && vo) {
      const caja = mkE('div', '', 'calar-elegido');
      const bq = mkE('button', 'Cerrar el vano (unir los tramos)', 'peligro'); bq.type = 'button'; bq.title = 'Los dos tramos vuelven a ser un solo muro. También: Supr'; bq.addEventListener('click', () => quitarCalado());
      const bs = mkE('button', 'Soltar'); bs.type = 'button'; bs.addEventListener('click', () => { vanoSel = null; armarPanelCal(); dibujar(); });
      caja.append(mkE('b', `Vano de ${fm(vm.vano!.ancho)} m entre ${vm.id} y ${vo.id}`), bq, bs);
      panelCal.append(caja);
    }
  }
  /** panel de los huecos de la losa: cómo se dibujan y las medidas del elegido */
  function armarPanelHueco(que: HTMLElement) {
    const p = estado.proyecto;
    const mk = <K extends keyof HTMLElementTagNameMap>(t: K, txt = '', cls = '') => { const e = document.createElement(t); if (txt) e.textContent = txt; if (cls) e.className = cls; return e; };
    const tit = mk('b', 'Calar la losa');
    // qué se cala: hueco común (escalera, vacío), ascensor o pleno
    const tipos = mk('div', '', 'seg seg-chico'); tipos.setAttribute('role', 'group'); tipos.setAttribute('aria-label', 'Qué se cala');
    (['hueco', 'ascensor', 'pleno'] as const).forEach(k => {
      const b = mk('button', NOMBRE_ARTEFACTO[k]); b.type = 'button'; b.setAttribute('aria-pressed', String(huecoTipo === k));
      b.title = k === 'ascensor' ? `Pasadizo del ascensor, con su cabina: lado mínimo ${LADO_MIN_ASCENSOR.toFixed(2).replace('.', ',')} m` : k === 'pleno' ? 'Pleno de instalaciones: atraviesa las losas de un nivel a otro' : 'Hueco común: escalera, doble altura, vacío';
      b.addEventListener('click', () => { huecoTipo = k; losaIni = null; armarPanelCal(); dibujar(); }); tipos.append(b);
    });
    const ayudaTipo = huecoTipo === 'ascensor' ? `Tocá dos esquinas del pasadizo (rectángulo; cada lado de al menos ${LADO_MIN_ASCENSOR.toFixed(2).replace('.', ',')} m: si es más chico, crece hasta el mínimo).` : huecoTipo === 'pleno' ? 'Tocá dos esquinas del pleno. Va de la fundación a la azotea; en el panel se elige de qué nivel a qué nivel.' : 'Tocá dos esquinas del hueco.';
    const hayH = !losaIni && (p.huecosLosa ?? []).some(x => x.id === huecoSel);
    panelCal.append(tit, que, tipos); if (!hayH) panelCal.append(mk('span', losaIni ? 'Tocá la esquina opuesta.' : `${ayudaTipo} Ahí no hay losa: no carga a los muros vecinos. Tocá uno ya hecho para elegirlo: se arrastra, y de las esquinas cambia de tamaño.`));
    const h = (p.huecosLosa ?? []).find(x => x.id === huecoSel);
    if (h) {
      const xs = h.v.map(q => q.x), ys = h.v.map(q => q.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      const cambiar = (f: (x: HuecoLosa) => void) => { estado.cambiar(pp => { const x = (pp.huecosLosa ?? []).find(y => y.id === h.id); if (x) f(x); }); armarPanelCal(); };
      const campo = (etq: string, v: number, f: (x: number) => void) => { const l = mk('label', '', 'fila-vertices'); const i = mk('input'); i.type = 'text'; i.inputMode = 'decimal'; i.className = 'campo-vertice'; i.value = v.toFixed(2).replace('.', ','); i.addEventListener('change', () => { const x = Number(i.value.replace(',', '.')); if (isFinite(x)) f(x); }); l.append(etq, ' ', i, ' m'); return l; };
      const nom = mk('input'); nom.type = 'text'; nom.value = h.nombre; nom.addEventListener('change', () => cambiar(x => { x.nombre = nom.value.trim() || x.nombre; }));
      const ln = mk('label', '', 'fila-vertices'); ln.append('nombre ', nom);
      const tH = tipoArtefacto(h), minH = ladoMinimo(tH);
      const ponerCaja = (a: number, b: number, c: number, d: number) => cambiar(x => { x.v = rectHueco({ x: a, y: c }, { x: b, y: d }); });
      const tipoH = mk('div', '', 'seg seg-chico'); tipoH.setAttribute('role', 'group'); tipoH.setAttribute('aria-label', 'Tipo');
      (['hueco', 'ascensor', 'pleno'] as const).forEach(k => {
        const b = mk('button', NOMBRE_ARTEFACTO[k]); b.type = 'button'; b.setAttribute('aria-pressed', String(tH === k));
        b.addEventListener('click', () => cambiar(x => {
          if (k === 'hueco') delete x.tipo; else x.tipo = k;
          // un ascensor más chico que el mínimo crece desde su esquina
          if (k === 'ascensor') { const c = cajaHueco(x); if (c.x1 - c.x0 < LADO_MIN_ASCENSOR || c.y1 - c.y0 < LADO_MIN_ASCENSOR) x.v = rectanguloMinimo({ x: c.x0, y: c.y0 }, { x: c.x1, y: c.y1 }, LADO_MIN_ASCENSOR); }
        }));
        tipoH.append(b);
      });
      const niv = (etq: string, val: number | null | undefined, vacio: string, f: (z: number | null) => void) => {
        const l = mk('label', '', 'fila-vertices'), sl = mk('select'); sl.append(new Option(vacio, ''), ...p.niveles.map(n => new Option(n.nombre, String(n.cota))));
        sl.value = val === null || val === undefined ? '' : String(val); sl.addEventListener('change', () => f(sl.value === '' ? null : Number(sl.value))); l.append(etq, ' ', sl); return l;
      };
      const borrar = mk('button', `Borrar ${tH === 'hueco' ? 'el hueco' : tH === 'ascensor' ? 'el ascensor' : 'el pleno'}`); borrar.type = 'button'; borrar.title = 'También: Supr';
      borrar.addEventListener('click', () => { estado.cambiar(pp => { pp.huecosLosa = (pp.huecosLosa ?? []).filter(x => x.id !== h.id); }); huecoSel = null; armarPanelCal(); mensaje('Hueco de losa borrado.'); });
      const chico = (v: number) => { if (v >= minH - 1e-9) return false; mensaje(`${NOMBRE_ARTEFACTO[tH]}: el lado mínimo es ${minH.toFixed(2).replace('.', ',')} m.`); armarPanelCal(); return true; };
      const fb = mk('div', '', 'fila-vertices'), sol = mk('button', 'Soltar'); sol.type = 'button'; sol.title = 'Dejarlo como está y poner otro'; sol.addEventListener('click', () => { huecoSel = null; armarPanelCal(); dibujar(); });
      borrar.className = 'peligro'; fb.append(borrar, sol);
      panelCal.append(mk('b', `${NOMBRE_ARTEFACTO[tH]} «${h.nombre}»`), fb, tipoH, ln,
        campo('ancho (x)', x1 - x0, v => { if (!chico(v)) ponerCaja((x0 + x1) / 2 - v / 2, (x0 + x1) / 2 + v / 2, y0, y1); }),
        campo('alto (y)', y1 - y0, v => { if (!chico(v)) ponerCaja(x0, x1, (y0 + y1) / 2 - v / 2, (y0 + y1) / 2 + v / 2); }),
        campo('centro x', (x0 + x1) / 2, v => ponerCaja(v - (x1 - x0) / 2, v + (x1 - x0) / 2, y0, y1)),
        campo('centro y', (y0 + y1) / 2, v => ponerCaja(x0, x1, v - (y1 - y0) / 2, v + (y1 - y0) / 2)),
        niv('desde', h.zDesde, 'la fundación', z => cambiar(x => { x.zDesde = z; })), niv('hasta', h.zHasta, 'la azotea', z => cambiar(x => { x.zHasta = z; })));
    }
    const n = p.huecosLosa?.length ?? 0;
    if (n) panelCal.append(mk('span', `${n} hueco${n > 1 ? 's' : ''} en la losa. Para que las áreas de los muros sigan los huecos: «Áreas» → «al día».`, 'nota-chica'));
  }
  const NS2 = 'http://www.w3.org/2000/svg';
  /** dibujito de la pieza (en su marco: el viento A sube) */
  const miniatura = (t: TipoPieza, med: MedidasPieza, tam: number) => {
    const s2 = document.createElementNS(NS2, 'svg');
    s2.setAttribute('viewBox', `0 0 ${tam} ${tam}`); s2.setAttribute('width', String(tam)); s2.setAttribute('height', String(tam));
    const ms = piezaTipo(t, med, 0, 0, new Set());
    const rs = ms.flatMap(m => (tipoDe(m) === 'tubo-circ' || tipoDe(m) === 'perfil' ? [] : rectangulos(m)));
    const ext = Math.max(0.5, ...rs.map(r => Math.max(Math.abs(r.x) + r.ax / 2, Math.abs(r.y) + r.ay / 2)), ...ms.filter(m => tipoDe(m) === 'tubo-circ' || tipoDe(m) === 'perfil').map(m => Math.max(m.largo, m.espesor) / 2));
    const k = (tam / 2 - 4) / ext;
    rs.forEach(r => { const q = document.createElementNS(NS2, 'rect'); q.setAttribute('x', String(tam / 2 + (r.x - r.ax / 2) * k)); q.setAttribute('y', String(tam / 2 - (r.y + r.ay / 2) * k)); q.setAttribute('width', String(Math.max(1.5, r.ax * k))); q.setAttribute('height', String(Math.max(1.5, r.ay * k))); s2.append(q); });
    ms.filter(m => tipoDe(m) === 'tubo-circ').forEach(m => { const q = document.createElementNS(NS2, 'circle'); q.setAttribute('cx', String(tam / 2)); q.setAttribute('cy', String(tam / 2)); q.setAttribute('r', String((m.largo / 2) * k)); s2.append(q);
      // el tubo se ve hueco: igual a la columna circular no se distinguían
      if (t === 'tubo circ.') { q.setAttribute('class', 'corona'); q.setAttribute('r', String((m.largo / 2) * k * 0.86)); q.setAttribute('stroke-width', String((m.largo / 2) * k * 0.28)); } });
    // columna poligonal (un perfil): su contorno
    ms.filter(m => tipoDe(m) === 'perfil' && m.perfil).forEach(m => { const q = document.createElementNS(NS2, 'polygon'); q.setAttribute('points', m.perfil!.v.map(v => `${tam / 2 + (m.x + v.x) * k},${tam / 2 - (m.y + v.y) * k}`).join(' ')); s2.append(q); });
    return s2;
  };
  /** cambia la pieza que se inserta: cada tipo recuerda sus medidas */
  function ponerTipoIns(t: TipoPieza) { const antes = insTipo; medPorTipo.set(antes, { ...insMed }); insTipo = t; const ya = medPorTipo.get(t); if (ya) Object.assign(insMed, ya); else if (t === 'columna') { insMed.h = 0.6; insMed.e = 0.3; } else if (t === 'columna rect.') { insMed.h = 0.5; insMed.e = 0.5; } else if (t === 'columna polig.') { insMed.h = 0.6; insMed.e = 0.3; insMed.n = LADOS_POR_DEFECTO; } else if (t === 'tubo circ.') { insMed.h = 3; insMed.e = 0.25; } else if (t === 'pórtico') { insMed.h = 6; insMed.b = 0.6; insMed.e = 0.4; } else if (insMed.h < 1 || antes === 'pórtico') { insMed.h = 4; insMed.b = 2; insMed.e = 0.2; } }
  function armarPanelIns() {
    panelIns.replaceChildren();
    const tit = document.createElement('b'); tit.textContent = 'Insertar pieza';
    const formas = document.createElement('div'); formas.className = 'formas';
    TIPOS.forEach(t => {
      const b = document.createElement('button'); b.type = 'button'; b.title = `${t.nombre}: ${t.ayuda}`;
      b.setAttribute('aria-pressed', String(t.tipo === insTipo));
      b.append(miniatura(t.tipo, { ...insMed, giro: 0, h: 4, b: t.tipo === 'núcleo' ? 3 : t.tipo === 'pórtico' ? 0.7 : 2, e: t.tipo === 'columna' ? 2 : t.tipo === 'columna rect.' ? 4 : t.tipo === 'tubo circ.' ? 0.6 : t.tipo === 'pórtico' ? 0.7 : 0.3, n: LADOS_POR_DEFECTO }, 30));
      const sp = document.createElement('span'); sp.textContent = t.nombre; b.append(sp);
      b.addEventListener('click', () => { ponerTipoIns(t.tipo); armarPanelIns(); dibujar(); });
      formas.append(b);
    });
    const info = TIPOS.find(t => t.tipo === insTipo)!;
    const campo = (t: string, k: 'h' | 'b' | 'e' | 'n', ayuda: string) => {
      const l = document.createElement('label'); l.title = ayuda;
      const i = document.createElement('input'); i.type = 'text'; i.inputMode = 'decimal'; i.value = String(insMed[k] ?? LADOS_POR_DEFECTO).replace('.', ',');
      i.addEventListener('input', () => { const v = Number(i.value.replace(',', '.')); if (k === 'n' ? Number.isInteger(v) && v >= 3 && v <= 24 : v > 0) { insMed[k] = v; actualizar(); dibujar(); } });
      l.append(t, i); return l;
    };
    const giro = document.createElement('label'); giro.append('giro');
    const sg = document.createElement('select');
    [0, 90, 180, 270].forEach(g => { const o = document.createElement('option'); o.value = String(g); o.textContent = `${g}°`; sg.append(o); });
    sg.value = String(insMed.giro);
    sg.addEventListener('change', () => { insMed.giro = Number(sg.value) as MedidasPieza['giro']; actualizar(); dibujar(); });
    giro.append(sg);
    const vista = document.createElement('div'); vista.className = 'vista-pieza';
    const datos = document.createElement('div'); datos.className = 'datos-pieza';
    const ayuda = document.createElement('p'); ayuda.className = 'nota chica'; ayuda.textContent = `${info.ayuda} Hacé clic en la planta para ubicarla (el centro de la pieza va donde hacés clic). Después, doble clic en la pieza para cambiar sus medidas (alma y cada ala por separado). Esc: salir.`;
    const actualizar = () => {
      vista.replaceChildren(miniatura(insTipo, insMed, 96));
      const ms = piezaTipo(insTipo, insMed, 0, 0, new Set());
      const f = (x: number) => x.toLocaleString('es-AR', { maximumFractionDigits: 3 });
      datos.replaceChildren(datoPieza('J viento A (↑) ', f(Jreal(ms, 'A')), ' m⁴'), datoPieza('J viento B (→) ', f(Jreal(ms, 'B')), ' m⁴'),
        datoPieza('área ', f(ms.reduce((q, m) => q + (tipoDe(m) === 'tubo-circ' ? Math.PI / 4 * (m.largo ** 2 - Math.max(0, m.largo - 2 * m.espesor) ** 2) : rectangulos(m).reduce((z, r) => z + r.ax * r.ay, 0)), 0)), ' m²'));
    };
    const filaMed = document.createElement('div'); filaMed.className = 'medidas';
    filaMed.append(campo(esCirc(insTipo) || esPolig(insTipo) ? 'D' : 'h', 'h', esCirc(insTipo) ? 'diámetro exterior (m)' : esPolig(insTipo) ? 'diámetro del círculo que pasa por los vértices (m)' : insTipo === 'columna rect.' ? 'lado paralelo al viento A (m)' : insTipo === 'pórtico' ? 'largo total del pórtico, de cara exterior a cara exterior (m)' : 'largo del alma, medida total (m)'));
    if (info.usaB) filaMed.append(campo('b', 'b', insTipo === 'pórtico' ? 'lado de cada columna en el plano del pórtico (m)' : 'ancho de las alas (m)'));
    if (esPolig(insTipo)) filaMed.append(campo('lados', 'n', 'cantidad de lados del polígono (3 a 24; 6 = hexagonal)'), giro);
    else filaMed.append(campo('e', 'e', esCirc(insTipo) ? 'espesor de pared (la mitad de D: maciza)' : insTipo === 'columna rect.' ? 'el otro lado (m); igual a h: cuadrada' : insTipo === 'pórtico' ? 'el otro lado de la columna (m)' : 'espesor (m)'), giro);
    actualizar();
    panelIns.append(tit, formas, filaMed, vista, datos, ayuda);
  }
  // medidas de una pieza tipo ya ubicada: doble clic en la pieza; sigue en su categoría y se ve su J
  let medGrupo: string | null = null;
  const panelMed = document.createElement('div');
  panelMed.className = 'calco-panel piezas-panel med-panel';
  panelMed.hidden = true;
  cont.appendChild(panelMed);
  const NOMBRE_PARTE: Record<'eA' | 'bS' | 'eS' | 'bI' | 'eI', [string, string]> = {
    eA: ['e alma', 'espesor del alma (m)'], bS: ['b ala sup.', 'ancho del ala superior (m), medida total'], eS: ['e ala sup.', 'espesor del ala superior (m)'],
    bI: ['b ala inf.', 'ancho del ala inferior (m), medida total'], eI: ['e ala inf.', 'espesor del ala inferior (m)'],
  };
  function armarPanelMed() {
    const p = estado.proyecto, ms = medGrupo ? p.muros.filter(m => m.grupo === medGrupo) : [];
    const info = ms[0]?.pieza;
    if (!medGrupo || !info || modo !== 'mover') { panelMed.hidden = true; medGrupo = null; return; }
    panelMed.hidden = false; panelPrec.hidden = true;
    const med = info.med, tipo = info.tipo, t = TIPOS.find(x => x.tipo === tipo)!;
    // rearmar la carta no la lleva arriba: queda donde estaba
    const st = panelMed.scrollTop; if (st) requestAnimationFrame(() => { panelMed.scrollTop = st; });
    panelMed.replaceChildren();
    const tit = document.createElement('b'); tit.textContent = `Pieza ${medGrupo} · ${t.nombre}`;
    const cambiar = (k: keyof MedidasPieza, v: number | null) => {
      const actual = estado.proyecto.muros.find(m => m.grupo === medGrupo)?.pieza?.med ?? med;
      const nm: MedidasPieza = { ...actual };
      if (v === null) delete (nm as unknown as Record<string, unknown>)[k]; else (nm as unknown as Record<string, number>)[k] = v;
      const mal = problemaMedidas(tipo, nm);
      if (mal) { mensaje(`Pieza ${medGrupo}: ${mal}. No se cambió.`); armarPanelMed(); return; }
      estado.cambiar(() => { estado.proyecto.muros = rehacerPieza(estado.proyecto.muros, medGrupo!, nm); });
      // se rehace el panel (J, dibujo) y el foco sigue en el campo donde está ahora (Enter: el mismo; Tab: el siguiente)
      setTimeout(() => { const kf = (document.activeElement as HTMLElement | null)?.dataset?.k; armarPanelMed(); if (kf) (panelMed.querySelector(`input[data-k="${kf}"]`) as HTMLInputElement | null)?.focus(); }, 0);
    };
    const campo = (k: 'h' | 'b' | 'e' | 'n' | 'eA' | 'bS' | 'eS' | 'bI' | 'eI', etq: string, ayuda: string, opcional: boolean, efectivo: number) => {
      const l = document.createElement('label'); l.title = ayuda;
      const i = document.createElement('input'); i.type = 'number'; i.step = k === 'n' ? '1' : k.startsWith('e') ? '0.05' : '0.1'; i.min = k === 'n' ? '3' : '0.05'; i.dataset.k = k;
      const propio = (med as unknown as Record<string, number | undefined>)[k];
      i.value = opcional ? (propio == null ? '' : String(propio)) : String(efectivo); i.placeholder = String(efectivo);
      i.addEventListener('change', () => { const tx = i.value.trim(); if (!tx && opcional) { cambiar(k, null); return; } const v = Number(tx); if (v > 0) cambiar(k, v); else i.value = String(efectivo); });
      l.append(etq, i); return l;
    };
    const ef = partes(med);
    const gen = document.createElement('div'); gen.className = 'medidas';
    if (tipo === 'pórtico') {
      // la luz (de eje a eje de las columnas) es lo que se piensa al proyectar; h = luz + b
      const l = document.createElement('label'); l.title = 'distancia entre los ejes de las dos columnas (m)';
      const i = document.createElement('input'); i.type = 'number'; i.step = '0.05'; i.min = '0.1'; i.dataset.k = 'luz';
      i.value = String(+(med.h - med.b).toFixed(3));
      i.addEventListener('change', () => { const v = Number(i.value); if (v > 0) cambiar('h', +(v + med.b).toFixed(3)); else i.value = String(+(med.h - med.b).toFixed(3)); });
      l.append('luz entre columnas', i);
      gen.append(l);
    }
    gen.append(campo('h', esCirc(tipo) || esPolig(tipo) ? 'D' : 'h', esCirc(tipo) ? 'diámetro exterior (m)' : esPolig(tipo) ? 'diámetro del círculo que pasa por los vértices (m)' : tipo === 'columna rect.' ? 'lado paralelo al viento A (m)' : tipo === 'pórtico' ? 'largo total del pórtico, de cara exterior a cara exterior (m)' : 'largo del alma, medida total (m)', false, med.h));
    if (t.usaB) gen.append(campo('b', 'b', tipo === 'pórtico' ? 'lado de cada columna en el plano del pórtico (m)' : 'ancho de las alas (m), si no se da uno por ala', false, med.b));
    if (esPolig(tipo)) gen.append(campo('n', 'lados', 'cantidad de lados (3 a 24; 6 = hexagonal)', false, med.n ?? LADOS_POR_DEFECTO));
    else gen.append(campo('e', 'e', tipo === 'columna rect.' ? 'el otro lado (m); igual a h: cuadrada' : 'espesor general (m), si no se da uno por parte', false, med.e));
    const porParte = document.createElement('div'); porParte.className = 'medidas por-parte';
    PARTES[tipo].forEach(k => porParte.append(campo(k, NOMBRE_PARTE[k][0], `${NOMBRE_PARTE[k][1]}; vacío = la general`, true, ef[k])));
    const vista = document.createElement('div'); vista.className = 'vista-pieza';
    vista.append(miniatura(tipo, med, 96));
    const datos = document.createElement('div'); datos.className = 'datos-pieza';
    const f = (x: number) => x.toLocaleString('es-AR', { maximumFractionDigits: 3 });
    // los nombres de los muros vienen del proyecto: van como texto, nunca como HTML
    const lista = document.createElement('span'); lista.textContent = `${ms.length} muro${ms.length > 1 ? 's' : ''}: ${ms.map(m => m.id).join(', ')}`;
    datos.replaceChildren(datoPieza('J viento A (↑) ', f(Jreal(ms, 'A')), ' m⁴'), datoPieza('J viento B (→) ', f(Jreal(ms, 'B')), ' m⁴'), lista);
    const nota = document.createElement('p'); nota.className = 'nota chica';
    nota.textContent = `${t.ayuda} Las partes se nombran en la posición de la pieza sin girar (alma vertical, ala superior arriba). Los cambios se aplican al salir del campo o con Enter; el centro de la pieza queda donde está.`;
    const listo = document.createElement('button'); listo.type = 'button'; listo.textContent = 'Listo';
    listo.addEventListener('click', () => { medGrupo = null; armarPanelMed(); dibujar(); });
    panelMed.append(tit, gen, ...(PARTES[tipo].length ? [porParte] : []), vista, datos, nota, listo);
  }
  let ultimoToque: { id: string; t: number } | null = null;
  /** doble clic en un elemento: las medidas de su pieza tipo, o si no, el editor de su contorno */
  function abrirMedidas(m: Muro) {
    if (m.grupo && m.pieza) { medGrupo = m.grupo; armarPanelMed(); return; }
    if (m.receta && cur.editarMuro(m.id)) return;
    edc.abrir(m);
  }
  // áreas de influencia de la losa (cada punto descarga en el elemento más cercano)
  let verAreas = false, areasCache: { clave: string; a: AreasInfluencia } | null = null;
  let dibAreasCache: { a: AreasInfluencia; firma: string; d: DibujoAreas } | null = null;
  const bAreas = document.createElement('button');
  bAreas.type = 'button'; bAreas.textContent = 'Áreas';
  bAreas.title = 'Áreas de influencia de la losa de este nivel: cada punto descarga en el muro o columna más cercano (mitad de la luz). Se pueden copiar a la columna «Área inf.» de los muros.';
  bAreas.setAttribute('aria-pressed', 'false');
  bAreas.addEventListener('click', () => { verAreas = !verAreas; bAreas.setAttribute('aria-pressed', String(verAreas)); dibujar(); });
  const panelAreas = document.createElement('div');
  panelAreas.className = 'calco-panel areas-panel';
  panelAreas.hidden = true;
  dock.appendChild(panelAreas);
  // «Extender o recortar hasta»: el muro que se va a llevar hasta otro (null = no se está eligiendo)
  let extHasta: string | null = null;
  // «Muros a escuadra (D)» (Ayudas): la planta dibuja los muros como entran al cálculo con el criterio D (cada uno un
  // rectángulo a escuadra que no toca a ningún otro elemento) y el espacio muerto rayado. Por defecto, los encuentros
  // a tope (A) o a inglete (B)
  let verD = false;
  // «Zona común»: lo que está en la losa de todos los pisos, pintado; lo que se ponga o se mueva queda ahí adentro
  let verZona = false;
  const bZona = document.createElement('button');
  bZona.type = 'button'; bZona.textContent = 'Zona común a los pisos'; bZona.setAttribute('aria-pressed', 'false');
  bZona.title = 'Pinta lo que está en la losa de todos los pisos (en una torre que gira o se achica es más chico que cada losa). Prendida, los muros que ponés o movés quedan ahí adentro, así apoyan en losa en toda su altura.';
  bZona.addEventListener('click', () => ponerZona(!verZona));
  const ponerZona = (v: boolean) => {
    verZona = v; bZona.setAttribute('aria-pressed', String(v));
    // solo lo que se pone o se mueve; las posiciones de antes no se tocan
    estado.retoque = v ? (previo, p) => {
      if (previo.nombre !== p.nombre) return;
      const ids = movidosONuevos(previo, p).filter(id => !p.muros.find(m => m.id === id)?.gira); if (!ids.length || ids.length > 60) return;
      const r = traerAdentro(p, ids); if (!r) return;
      const t = 'error' in r ? r.error : `${r.ids.length > 1 ? `${r.ids.length} muros corridos` : `${r.ids[0]} corrido`} ${fm(Math.hypot(r.dx, r.dy))} m para quedar en la zona común a todos sus pisos. Con Ctrl+Z vuelve; para dejarlo afuera, apagala en «Ayudas».`;
      setTimeout(() => mensaje(t), 0);
    } : null;
    dibujar();
    mensaje(v ? (zonaComun(estado.proyecto).length ? 'Zona común a la vista: lo que pongas o muevas queda adentro. Se apaga en «Ayudas».' : 'Las losas no tienen ninguna zona en común: ningún muro puede ir derecho de abajo hasta arriba.') : 'Zona común apagada.');
  };
  /** corre un muro (o varios juntos) adentro de la zona común a sus pisos */
  const traer = (ids: string[], deAUno = false) => {
    let e = '', n = 0;
    estado.cambiar(p => (deAUno ? ids.map(i => [i]) : [ids]).forEach(g => { const r = traerAdentro(p, g); if (r && 'error' in r) e = r.error; else if (r) n += r.ids.length; }));
    mensaje(e || (n ? `${n > 1 ? `${n} muros llevados` : `${ids[0]} llevado`} adentro de la losa de todos sus pisos. Ctrl+Z deshace.` : 'Ya está adentro de la losa de todos sus pisos.'));
  };
  // «Girar con la losa» (torre retorcida): la carta, lo que gira en cada piso y el paso a planta baja para moverlo (giraLosaUi.ts)
  const gir = montarGiro({
    dock, el: (t, a, txt) => el(t as 'g', a, txt),
    elegidos: () => { const s = apiPlanta.seleccion(); return s.m.length || s.g.length ? [...resolverSel(estado.proyecto, s).ids] : []; },
    irPB: () => { estado.nivelPlanta = null; dibujar(); }, abrirPerfil: () => { irPaso('forma'); abrirCarta('losa', 'altura', 'Perfil de la torre'); }, redibujar: () => dibujar(),
    puedeElegir: () => modo === 'mover' && !col.activo(),
    elegir: (m, suma) => { if (suma || estado.eligeVarios) { alternarMulti(m); return; } estado.grupoSel = null; estado.multi = { m: [m.id], g: [] }; estado.seleccion = m.id; estado.avisarPanel(); dibujar(); },
  });
  const nivelZ = () => estado.proyecto.niveles[iNivel]?.cota ?? 0;
  /** lo elegido gira y se mira un piso de arriba: a planta baja, que es donde se mueve */
  const bajarSiGira = () => { const s = apiPlanta.seleccion(); return gir.aPlantaBaja([...resolverSel(estado.proyecto, s).ids], nivelZ()); };
  const bVerD = document.createElement('button');
  bVerD.type = 'button'; bVerD.textContent = 'Muros a escuadra (D)';
  bVerD.title = 'Ver los muros como rectángulos a escuadra que no se tocan (criterio D), con el espacio muerto rayado. Apagado: los encuentros a tope (A) o a inglete (B), como se diseñan.';
  bVerD.setAttribute('aria-pressed', 'false');
  bVerD.addEventListener('click', () => { verD = !verD; bVerD.setAttribute('aria-pressed', String(verD)); mensaje(verD ? 'Vista de muros a escuadra (D): lo rayado es espacio muerto, que no se calcula con ese criterio.' : 'Vista de los encuentros como se diseñan (A o B).'); dibujar(); });
  // «Sección de cálculo» (Ayudas): lo que entra al cálculo de la pieza del muro elegido (en el viento elegido): cada
  // muro con sus medidas reales, la sección sin superposiciones (su contorno) y las partes que se pisan, con el área, el
  // baricentro y el J que usa el cálculo y lo que va a la hoja J
  let verSec = false;
  const bSec = document.createElement('button');
  bSec.type = 'button'; bSec.textContent = 'Sección de cálculo';
  bSec.title = 'Elegí un muro: muestra la sección de su pieza tal como entra al cálculo (medidas de cada muro, área, baricentro y J, y lo que va a la hoja J), y marca los muros que se pisan';
  bSec.setAttribute('aria-pressed', 'false');
  bSec.addEventListener('click', () => {
    verSec = !verSec; bSec.setAttribute('aria-pressed', String(verSec));
    if (verSec && !estado.seleccion) mensaje('Sección de cálculo: tocá un muro de la pieza que querés revisar.');
    dibujar();
  });
  const panelSec = document.createElement('div');
  panelSec.className = 'calco-panel sec-panel';
  panelSec.hidden = true;
  dock.appendChild(panelSec);
  // «Distancia al centro» (Ayudas): la pieza del muro elegido (en el viento elegido), su baricentro G, el centro O de la
  // losa del nivel, las componentes Δx y Δy y la distancia polar r con el ángulo θ (desde +x, antihorario)
  let verDist = false;
  // «Distancia al centro»: hasta dónde (ejes de simetría, como la planilla, o baricentro de la losa) y qué (la pieza o el muro)
  const opDist: { centro: 'simetria' | 'losa'; alcance: 'pieza' | 'muro' } = { centro: 'simetria', alcance: 'pieza' };
  try { const g = JSON.parse(localStorage.getItem('torre3d.distCentro') ?? '{}'); if (g.centro === 'losa') opDist.centro = 'losa'; if (g.alcance === 'muro') opDist.alcance = 'muro'; } catch { /* sin almacenamiento */ }
  const bDist = document.createElement('button');
  bDist.type = 'button'; bDist.textContent = 'Distancia al centro';
  bDist.title = 'Elegí un muro: mide la distancia del baricentro de su pieza (la del viento elegido) o del muro solo a los ejes de simetría de la planta (o al baricentro de la losa), con Δx, Δy, r y el ángulo θ';
  bDist.setAttribute('aria-pressed', 'false');
  bDist.addEventListener('click', () => {
    verDist = !verDist; bDist.setAttribute('aria-pressed', String(verDist));
    if (verDist && !estado.seleccion) mensaje('Distancia al centro: tocá un muro de la pieza que querés medir.');
    dibujar();
  });
  const panelDist = document.createElement('div');
  panelDist.className = 'calco-panel dist-panel';
  panelDist.hidden = true;
  dock.appendChild(panelDist);
  const areasDe = (i: number): AreasInfluencia => {
    const p = estado.proyecto, clave = JSON.stringify([i, p.niveles, p.muros.map(m => [m.id, m.x, m.y, m.dir, m.largo, m.espesor, m.ladoY, m.tipo, m.zDesde, m.zHasta]), p.exo?.losas, p.exo?.circular, p.exo?.cortes]);
    if (!areasCache || areasCache.clave !== clave) areasCache = { clave, a: areasInfluencia(p, i) };
    return areasCache.a;
  };
  /** color de cada área: el del grupo de más arriba, o el de la pieza agrupada, o el del muro solo */
  /** cuatro colores (teorema de los cuatro colores: dos áreas vecinas nunca comparten color) y un rayado por color,
   *  para que también se distingan impresos en blanco y negro; el quinto es de reserva */
  const PALETA_AREAS = ['#4e79a7', '#f28e2b', '#59a14f', '#e15759', '#b07aa1'];
  const RAYADOS = ['d45', 'h', 'd135', 'v', 'd45'] as const;
  const claveArea = (m: Muro | undefined, id?: string): { k: string; nombre: string } => {
    if (id === ID_EXO) { const f = estado.proyecto.exo?.losas?.franja ?? 0; return { k: 'exo', nombre: `exoesqueleto (franja de ${String(f).replace('.', ',')} m)` }; }
    if (!m) return { k: '?', nombre: '?' };
    const cad = ancestros(estado.proyecto, m.gd);
    if (cad.length) { const g = cad[cad.length - 1]; return { k: `g:${g.id}`, nombre: g.nombre }; }
    if (m.grupo) return { k: `p:${m.grupo}`, nombre: `pieza ${m.grupo}` };
    return { k: `m:${m.id}`, nombre: m.id };
  };
  const estiloArea = (_k: string, c: number) => ({ color: PALETA_AREAS[c % PALETA_AREAS.length], rayado: RAYADOS[c % RAYADOS.length] });
  /** color de cada región (grupo, pieza o muro): mapa coloreado con cuatro colores, sin dos vecinas iguales */
  let coloresCache: { a: AreasInfluencia; firma: string; col: Map<string, number> } | null = null;
  const ordenClaves = (a: AreasInfluencia) => {
    const porId = new Map(estado.proyecto.muros.map(m => [m.id, m]));
    const claves = a.ids.map(id => claveArea(porId.get(id), id).k), firma = claves.join('|');
    if (coloresCache && coloresCache.a === a && coloresCache.firma === firma) return coloresCache.col;
    const col = cuatroColores(vecindades(a, o => claves[o]));
    coloresCache = { a, firma, col };
    return col;
  };
  // (no se rearma si no cambió nada: la planta se redibuja en cada movimiento del cursor al copiar o mover, y rearmar
  //  la carta obligaba a reacomodar todas las cartas)
  let ultPanelAreas: { a: AreasInfluencia; i: number; rev: number; sel: string | null } | null = null;
  function armarPanelAreas(i: number, a: AreasInfluencia) {
    panelAreas.hidden = !verAreas;
    if (!verAreas) { ultPanelAreas = null; return; }
    const u = ultPanelAreas, rev = estado.revision ?? 0;
    if (u && u.a === a && u.i === i && u.rev === rev && u.sel === estado.seleccion && panelAreas.childElementCount) return;
    ultPanelAreas = { a, i, rev, sel: estado.seleccion };
    const p = estado.proyecto, f1 = (v: number) => v.toFixed(1).replace('.', ',');
    const mk = <K extends keyof HTMLElementTagNameMap>(t: K, txt = '', cls = '') => { const e = document.createElement(t); if (txt) e.textContent = txt; if (cls) e.className = cls; return e; };
    panelAreas.replaceChildren(mk('b', `Áreas de influencia · ${p.niveles[i]?.nombre ?? ''}`));
    const suma = a.ids.reduce((q, id) => q + a.area[id], 0);
    panelAreas.append(mk('span', `losa ${f1(a.total)} m²${a.huecos ? ` (sin ${f1(a.huecos)} m² de huecos)` : ''} · ${a.ids.length} elementos${a.ids.includes(ID_EXO) ? `, con el exo: ${f1(a.area[ID_EXO])} m² (${Math.round((100 * a.area[ID_EXO]) / (a.total || 1))} %)` : ''}`, 'nota-chica'));
    // leyenda por grupo: color, área y peso de losa por piso
    const orden = ordenClaves(a), porClave = new Map<string, { nombre: string; area: number; n: number }>();
    a.ids.forEach(id => { const c = claveArea(p.muros.find(o => o.id === id), id); const e = porClave.get(c.k) ?? { nombre: c.nombre, area: 0, n: 0 }; e.area += a.area[id]; e.n++; porClave.set(c.k, e); });
    const ley = mk('div', '', 'areas-leyenda');
    [...porClave.entries()].sort((x, y) => (orden.get(x[0]) ?? 0) - (orden.get(y[0]) ?? 0)).forEach(([k, e]) => {
      const st = estiloArea(k, orden.get(k) ?? 0), sw = mk('i', '', `muestra r-${st.rayado}`); sw.style.setProperty('--c', st.color);
      // el exo, con el peso y la sobrecarga de sus losas (los de su cálculo); los muros, con 0,9 t/m² (el «cargado» de la planilla)
      const qL = k === 'exo' ? (p.exo?.losas?.qD ?? 0.45) + (p.exo?.losas?.qL ?? 0.25) : 0.9;
      const fila2 = mk('div', '', 'areas-ley-fila'); fila2.append(sw, mk('span', `${e.nombre}${e.n > 1 ? ` (${e.n})` : ''}`), mk('span', `${f1(e.area)} m² · ${(e.area * qL).toFixed(1).replace('.', ',')} t/piso`, 'n'));
      ley.append(fila2);
    });
    panelAreas.append(ley);
    const zN = p.niveles[i]?.cota ?? 0;
    const lAuto = mk('label', '', 'col-campo'), cAuto = mk('input'); cAuto.type = 'checkbox'; cAuto.checked = p.areasAuto !== undefined && p.areasAuto !== null && Math.abs(p.areasAuto - zN) < 1e-6;
    cAuto.addEventListener('change', () => { estado.cambiar(pp => { pp.areasAuto = cAuto.checked ? zN : null; }); mensaje(cAuto.checked ? `Áreas al día: cada cambio en la planta (muros, huecos) copia las áreas de ${p.niveles[i]?.nombre} a «Área inf.».` : 'Áreas a mano: se copian con el botón.'); });
    lAuto.append(cAuto, `al día: copiar solas las áreas de ${p.niveles[i]?.nombre ?? 'este nivel'} al cambiar la planta`);
    lAuto.title = 'Cada vez que movés un muro o un hueco, las áreas de influencia de este nivel se copian a la columna «Área inf.» (la carga de las losas en la flexocompresión). Cambia los valores que tenías cargados a mano.';
    panelAreas.append(lAuto);
    const tabla = mk('table', '', 'areas-tabla');
    const fila = (c: string[], th = false) => { const tr = mk('tr'); c.forEach(t => tr.append(mk(th ? 'th' : 'td', t))); return tr; };
    tabla.append(fila(['Muro', 'Calculada', 'Cargada'], true));
    [...a.ids].sort((x, y) => a.area[y] - a.area[x]).forEach(id => { const m = p.muros.find(o => o.id === id); tabla.append(fila([id === ID_EXO ? 'Exo' : id, `${f1(a.area[id])} m²`, m ? `${f1(m.areaInf)} m²` : id === ID_EXO ? 'etapa 08' : '—'])); });
    panelAreas.append(tabla);
    if (a.ids.includes(ID_EXO)) panelAreas.append(mk('span', `Las losas apoyan en el exoesqueleto: la franja de ${String(p.exo?.losas?.franja ?? 0).replace('.', ',')} m junto a la fachada baja por el exo (es la carga de losas de su cálculo, en la etapa 08); el resto de la losa, por los muros. La franja se cambia en Exoesqueleto › losas.`, 'nota-chica'));
    if (Math.abs(suma - a.total) > 0.05) panelAreas.append(mk('span', `suma ${f1(suma)} m²`, 'nota-chica'));
    const copiar = mk('button', 'Copiar a «Área inf.» de los muros') as HTMLButtonElement; copiar.type = 'button';
    copiar.title = 'Escribe estas áreas en la columna «Área inf.» de cada muro (la usa la flexocompresión, por cada losa que el muro tiene arriba). Los muros que no están en esta planta no cambian.';
    copiar.addEventListener('click', () => { estado.cambiar(() => { estado.proyecto.muros.forEach(m => { if (m.id in a.area) m.areaInf = a.area[m.id]; }); }); mensaje(`Áreas de influencia de ${p.niveles[i]?.nombre}: copiadas a ${a.ids.filter(id => id !== ID_EXO).length} muros${a.ids.includes(ID_EXO) ? ' (la franja del exo queda en su cálculo)' : ''}.`); });
    panelAreas.append(copiar, mk('span', 'Criterio: cada punto de la losa va al elemento más cercano (el borde queda a mitad de camino). Elegí la planta tipo arriba antes de copiar.', 'nota-chica'));
  }
  // grilla de discretización de 0,05 m: se ve y los puntos se ajustan a ella; apagada, el ajuste es de 0,01 m
  const bGrilla = document.createElement('button');
  bGrilla.type = 'button'; bGrilla.textContent = 'Grilla'; bGrilla.className = 'b-grilla';
  bGrilla.title = 'Grilla de discretización de 0,05 × 0,05 m: los muros, vértices y piezas se ajustan a ella (tecla G). Apagada, el ajuste es de 5 cm de lejos y de 1 cm al acercar la vista.';
  const ponerGrilla = (on: boolean) => {
    estado.grillaFina = on; fijarPasoGrilla(on ? 0.05 : 0.01); bGrilla.setAttribute('aria-pressed', String(on));
    try { localStorage.setItem('torre3d.grilla', on ? '1' : '0'); } catch { /* sin almacenamiento */ }
    dibujar();
  };
  bGrilla.addEventListener('click', () => ponerGrilla(!estado.grillaFina));
  document.addEventListener('keydown', ev => { if ((ev.key === 'g' || ev.key === 'G') && !ev.ctrlKey && !ev.metaKey && !(ev.target as HTMLElement).closest?.('input, textarea, select, [contenteditable]')) ponerGrilla(!estado.grillaFina); });
  try { estado.grillaFina = localStorage.getItem('torre3d.grilla') === '1'; } catch { /* sin almacenamiento */ }
  fijarPasoGrilla(estado.grillaFina ? 0.05 : 0.01); bGrilla.setAttribute('aria-pressed', String(estado.grillaFina));
  const apiPlanta: ApiPlanta = {
    svg, dock, el, lugarCompacto: () => dist?.lugarCarta() ?? cont,
    aMundo: ev => aMundo(ev),
    pegar: (ev, desde, caras) => {
      ultimoIdIman = undefined; const q = pegarNodo(ev, new Set());
      const w = aMundo(ev), nodo = !/^(grilla|cara|sobre|$)/.test(ultimoIman), tg = desde ? ganaIman(buscarIman(iNivel, murosALaVista, desde, w, (tolPx() + 2) / escala, caras), nodo ? q : null, w, ultimoIman) : null;
      return tg ? { p: tg.p, tg } : { p: q, id: ultimoIdIman };
    },
    dibujar: () => dibujar(), pedirDibujo: () => pedirDibujo(), mensaje: t => mensaje(t),
    seleccion: () => {
      const p = estado.proyecto;
      if (estado.multi.m.length || estado.multi.g.length) return { m: [...estado.multi.m], g: [...estado.multi.g] };
      if (estado.grupoSel && estado.grupoSel !== estado.contexto) return { m: [], g: [estado.grupoSel] };
      const m = p.muros.find(x => x.id === estado.seleccion);
      if (!m) return { m: [], g: [] };
      const nodo = nodoAlTocar(p, m, estado.contexto);
      return !nodo ? { m: [], g: [] } : nodo.t === 'g' ? { m: [], g: [nodo.id] } : { m: compas(m).filter(id => { const o = p.muros.find(x => x.id === id); return o && (o.gd ?? null) === (estado.contexto ?? null); }), g: [] };
    },
    activar: on => { if (on) { if (modo !== 'colocar') ponerModo('colocar'); } else if (modo !== 'mover' && modo !== 'lazo') ponerModo('mover'); },
    centrarEn: (x, y) => {
      // solo si el punto queda tapado por los paneles de la izquierda o fuera de la vista
      const w = svg.clientWidth || 600, h = svg.clientHeight || 500, px = ox + x * escala, py = oy - y * escala;
      if (px > 290 && px < w - 290 && py > 60 && py < h - 60) return;
      centroVista = { x, y }; dibujar();
    },
  };
  const col = montarColocar(apiPlanta);
  // los cuadros de la derecha (medidas, mover con precisión) se pliegan tocando el título; con pantalla táctil arrancan plegados
  const tactilPlegar = matchMedia('(pointer: coarse)').matches;
  // (el título los pliega: cartas.ts, que también recuerda cómo quedaron)
  const plegarInicial = (pan: HTMLElement, k: string) => { let v: string | null = null; try { v = localStorage.getItem('torre3d.plegar.' + k); } catch { /* */ } if (v === '1' || (v === null && (tactilPlegar || k === 'prec'))) pan.classList.add('plegado'); };
  plegarInicial(panelMed, 'med');
  const gui = montarGuias(apiPlanta);
  // tangentes: rectas y círculos tangentes a cualquier curva de la planta
  const tan = montarTangentes({
    ...apiPlanta, nivel: () => iNivel,
    muros: () => murosALaVista(), anotarPuntero: ev => { punteros.set(ev.pointerId, local(ev)); },
    contorno: q => (q === 'carpinteria' ? seccionEnv(iNivel)?.v ?? carpinteriaDeNivel(estado.proyecto, iNivel)?.v : undefined) ?? plantaDeNivel(estado.proyecto, iNivel).silueta,
    ponerContorno: (q, v) => { if (q === 'losa') { ponerLosaNueva(v); return; } estado.cambiar(() => { const nv = estado.proyecto.niveles[iNivel], sec = seccionEnv(iNivel); if (sec) sec.v = v; else { soltarCarp(nv); nv.carpinteria = v; } }); },
  });
  const edc = montarEditorContorno(apiPlanta);
  // curva por puntos (sobre la foto de un plano o libre): losa, carpintería, muro, vacío o camino
  const cur = montarCurva({
    ...apiPlanta,
    nivel: () => estado.proyecto.niveles[iNivel]?.nombre ?? '',
    otrasLosas: () => !primeraLosa(), indicaciones: () => conIndic,
    contornoDe: q => (q === 'carpinteria' ? seccionEnv(iNivel)?.v ?? carpinteriaDeNivel(estado.proyecto, iNivel)?.v : undefined) ?? plantaDeNivel(estado.proyecto, iNivel).silueta,
    ponerLosa: (v, todos) => ponerLosaNueva(v, todos),
    ponerCarpinteria: v => estado.cambiar(() => { const nv = estado.proyecto.niveles[iNivel], sec = seccionEnv(iNivel); if (sec) sec.v = v; else { soltarCarp(nv); nv.carpinteria = v; } }),
  });
  cur.boton.addEventListener('click', () => { if (cur.activo()) { cur.cerrar(); return; } const q = modo === 'silueta' ? (editaCarp ? 'carpinteria' : 'losa') : primeraLosa() ? 'losa' : cur.que(); if (edc.activo()) edc.cerrar(); col.cerrar(); gui.cerrar(); tan.cerrar(); cur.nueva(q); });
  estado.suscribir(() => { col.refrescar(); gui.refrescar(); tan.refrescar(); gir.armar(); dist?.pedir(); });
  // comandos de teclado como en CAD: se escribe el alias (L, M, CO, RO, MI, ES, O, AL, PA, UN, F…) y Enter o Espacio
  const COMANDOS: Record<string, [string, () => void]> = {};
  const cmd = (alias: string[], nombre: string, f: () => void) => alias.forEach(a => { COMANDOS[a] = [nombre, f]; });
  cmd(['L', 'MU'], 'dibujar muros', () => ponerModo('dibujar'));
  cmd(['LA', 'SE'], 'lazo', () => ponerModo('lazo'));
  cmd(['M', 'MO'], 'mover', () => col.iniciar('mover'));
  cmd(['CO', 'CP'], 'copiar', () => col.iniciar('copiar'));
  cmd(['RO'], 'girar', () => col.iniciar('girar'));
  cmd(['RL'], 'girar libre', () => col.iniciar('girar-libre'));
  cmd(['MI', 'SI'], 'simetría', () => col.iniciar('espejar'));
  cmd(['SC', 'ESC'], 'escalar', () => col.iniciar('escalar'));
  cmd(['O', 'DE'], 'desfase', () => col.iniciar('desfase'));
  cmd(['AL', 'EX', 'TR'], 'alargar o recortar', () => col.iniciar('alargar'));
  cmd(['PA', 'BR'], 'partir', () => col.iniciar('partir'));
  cmd(['UN', 'J'], 'unir', () => col.iniciar('unir'));
  cmd(['F', 'ESQ'], 'esquina', () => col.iniciar('esquina'));
  cmd(['AR', 'MA'], 'matrices', () => col.iniciar(null));
  cmd(['CAM'], 'dibujar camino', () => col.iniciar('camino'));
  cmd(['D', 'DIM', 'COT'], 'cotas', () => col.iniciar('cota'));
  cmd(['ME', 'DI'], 'medir', () => col.iniciar('medir'));
  cmd(['CA'], 'calar', () => ponerModo('calar'));
  cmd(['IN', 'I'], 'insertar pieza', () => ponerModo('insertar'));
  cmd(['EJ'], 'guías', () => gui.boton.click());
  cmd(['TAN'], 'recta tangente', () => tan.abrir('recta'));
  cmd(['TCL'], 'curva libre tangente', () => tan.abrir('libre'));
  cmd(['CNI', 'CAT'], 'cónica o catenaria', () => tan.abrir('conica'));
  cmd(['COR', 'CTG'], 'contorno: correa, por tangentes, inscripto', () => tan.abrir('contorno'));
  cmd(['SUA'], 'suavizar una curva', () => tan.abrir('suavizar'));
  cmd(['TTR', 'TTT'], 'círculo tangente', () => tan.abrir('circulo'));
  cmd(['CON'], 'contornos', () => ponerModo('silueta'));
  let comando = '';
  document.addEventListener('keydown', ev => {
    if ((modo !== 'mover' && modo !== 'lazo') || ev.ctrlKey || ev.metaKey || ev.altKey || (ev.target as HTMLElement).closest?.('input, textarea, select, [contenteditable]')) return;
    if (!svg.isConnected || !svg.getClientRects().length) return;
    // solo con el foco en la planta (o en ningún lado): las letras tipeadas en la tabla o los paneles no son comandos
    { const t = ev.target; if (t instanceof Element && t !== document.body && !cont.contains(t)) return; }
    if (/^[a-zA-ZñÑ]$/.test(ev.key) && !(ev.key.toLowerCase() === 'g' && !comando)) {
      comando += ev.key.toUpperCase(); ev.preventDefault(); ev.stopPropagation();
      const posibles = Object.keys(COMANDOS).filter(k => k.startsWith(comando));
      mensaje(`Comando: ${comando}▌${posibles.length ? ` → ${[...new Set(posibles.map(k => COMANDOS[k][0]))].slice(0, 4).join(', ')} · Enter o Espacio` : ' (no existe; Esc borra)'}`);
      return;
    }
    if (comando && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); const c = COMANDOS[comando]; const t = comando; comando = ''; if (c) { mensaje(`${t}: ${c[0]}.`); c[1](); } else mensaje(`No hay un comando «${t}». La lista está en Ayuda → Atajos.`); return; }
    if (comando && ev.key === 'Backspace') { ev.preventDefault(); ev.stopImmediatePropagation(); comando = comando.slice(0, -1); mensaje(comando ? `Comando: ${comando}▌` : ''); return; }
    if (comando && ev.key === 'Escape') { ev.stopImmediatePropagation(); comando = ''; mensaje(''); }
  }, true);
  estado.suscribirSeleccion(() => { col.refrescar(); gir.armar(); dist?.pedir(); });
  const bJuntas = document.createElement('button'); bJuntas.type = 'button';
  const pintarJuntas = () => { bJuntas.textContent = estado.juntasLimpias ? 'Juntas: unidas ✓' : 'Juntas: muros separados'; bJuntas.setAttribute('aria-pressed', String(estado.juntasLimpias)); };
  bJuntas.title = 'Unidas: los muros que se encuentran (L, T, X, también en ángulo) se dibujan como una sola pieza, sin la línea de la junta y sin superposición. Separados: cada muro con su rectángulo.';
  bJuntas.addEventListener('click', () => { estado.juntasLimpias = !estado.juntasLimpias; try { localStorage.setItem('torre3d.juntas', estado.juntasLimpias ? '1' : '0'); } catch { /* */ } pintarJuntas(); dibujar(); });
  pintarJuntas();
  // corte de la torre: la silueta se ajusta en un corte vertical, con el plano del proyecto calcado debajo
  const corte = montarCorte(cont, mensaje);
  const bCorte = document.createElement('button'); bCorte.type = 'button'; bCorte.textContent = 'Corte';
  bCorte.title = 'Corte vertical de la torre: arrastrá el borde de las losas para darle la silueta de los planos (alzado o corte calcado debajo)';
  bCorte.addEventListener('click', () => { ponerModo('mover'); corte.abrir(); });
  // entrepiso: vigas, ábacos y capiteles (estructura secundaria)
  entP = crearEntrepisoPlanta({
    el, X: x => ox + x * escala, Y: y => oy - y * escala, aMundo: ev => aMundo(ev), pegar: ev => pegarNodo(ev, new Set()),
    zNivel: () => estado.proyecto.niveles[iNivel]?.cota ?? 0, mensaje, redibujar: () => dibujar(), alArmar: q => { if (modo === 'entrepiso') indicar(INDIC_ENT[q]); },
  });
  const ent = entP;
  (['losa', 'viga', 'abaco', 'capitel'] as const).forEach(q => ent.botones[q].addEventListener('click', () => {
    if (modo === 'entrepiso' && ent.que === q) { ponerModo('mover'); return; }
    if (modo === 'entrepiso') ent.activar(q); else { ent.activar(q); ponerModo('entrepiso'); }
  }));
  dock.appendChild(entP.panel);
  // ---------------------------------------------------------------- pasos de Diseño: qué está hecho
  // los siete pasos son las pestañas de la planta (distribucion.ts); está hecho lo que ya tiene el proyecto, o lo que es
  // optativo y ya se vio
  const vistos = new Set<IdPaso>();
  const HECHO: Record<IdPaso, () => boolean> = {
    pisos: () => estado.proyecto.niveles.length >= 3,
    losa: () => estado.proyecto.niveles.some(n => n.silueta && n.silueta.length >= 3) || vistos.has('losa'),
    forma: () => { const p = estado.proyecto; return !!p.perfilTorre || !!p.lofts?.length || !!p.planosCorte?.length || !!p.envolvente || vistos.has('forma'); },
    carp: () => { const p = estado.proyecto; return tramosCarpinteria(p).length > 0 || p.niveles.some(n => n.carpinteria && n.carpinteria.length >= 3); },
    estructura: () => estado.proyecto.muros.length > 0,
    entrepiso: () => { const p = estado.proyecto; return !!p.losaTramos?.length || !!p.entrepiso?.vigas?.length || !!p.entrepiso?.abacos?.length || !!p.entrepiso?.capiteles?.length || vistos.has('entrepiso'); },
    verificar: () => estado.proyecto.muros.length > 0 && avisos.length === 0,
  };
  // «?» (prende las indicaciones cuando están ocultas) abajo, donde va la indicación; los avisos, un chip arriba a la
  // derecha debajo del selector de planta
  bIndic.className = 'b-indic-flotante'; bAvisos.className = 'chip-avisos';
  cont.append(bIndic, bAvisos); bIndic.setAttribute('aria-pressed', String(conIndic)); bIndic.hidden = conIndic;
  cont.appendChild(panelAv);
  cont.appendChild(indic); indicar(INDIC[modo]);
  // foto o plano de fondo: mover, girar, nivelar, enderezar y guardar con el proyecto
  let fonTrabaja = false, fijaFoto = '';
  const fon = montarFondo({
    svg, dock, el, aMundo: ev => aMundo(ev), pegar: ev => apiPlanta.pegar(ev), dibujar: () => dibujar(), pedirDibujo: () => pedirDibujo(), mensaje: t => mensaje(t),
    seleccion: () => apiPlanta.seleccion(), activar: on => { if (!on) fonTrabaja = false; apiPlanta.activar(on); }, escalar: () => ponerModo('calibrar'), trabajar: () => { fonTrabaja = true; },
  });
  document.addEventListener('torre:foto-archivo', ev => fon.deArchivo((ev as CustomEvent<FotoArchivo>).detail));
  // ---------------------------------------------------------------- las herramientas alrededor de la planta
  // (qué hay en cada paso: herramientas.ts; dónde va: distribucion.ts, tres opciones que se eligen en «Ver»)
  let copiaManija = false;
  man = montarManijas({
    svg, el, aMundo: ev => aMundo(ev), ajustar: v => aj(v), seleccion: () => apiPlanta.seleccion(), copiar: () => copiaManija,
    mostrar: () => distribucion() === 'C' && modo === 'mover' && !estado.proyecto.muros.some(m => m.gira && tramoGiro(m, nivelZ()) && (estado.seleccion === m.id || enMultiM(m))) && !arrastre && !arrastreNodo && !arrPunta && !col.activo() && !edc.activo() && !cur.activo() && !tan.activo() && !fon.activo(),
    pedirDibujo: () => pedirDibujo(), dibujar: () => dibujar(), mensaje: t => mensaje(t), seguir: (f, m, s) => seguirAlArrastrar(f, m, s),
  });
  const abrirCarta: Acciones['carta'] = (q, pest, texto) => {
    editaCarp = q === 'carpinteria'; vSel = null; modoBalcon = modoBaranda = modoTangente = false; dc.previa = null; if (pest) pestLosa = pest;
    if (modo !== 'silueta') ponerModo('silueta'); else { pintarLosaCarp(modo); armarPanelSil(); dibujar(); }
    panelSil.classList.remove('plegado');
    if (!texto) return;
    const buscar = () => [...panelSil.querySelectorAll<HTMLElement>('summary, .sec-sub, b, button')].find(e => (e.textContent ?? '').trim().startsWith(texto));
    // abre los desplegables que lo contienen (la carta se rearma al abrir uno: se vuelve a buscar)
    for (let i = 0; i < 3; i++) { const e = buscar(); if (!e) return; const c = [...function* () { for (let d = e.closest('details'); d; d = d.parentElement?.closest('details') ?? null) yield d; }()].filter(d => !d.open); if (!c.length) break; c.forEach(d => { d.open = true; }); }
    requestAnimationFrame(() => { const e = buscar(); if (!e) return; const d = e.tagName === 'SUMMARY' ? e.parentElement! : e; d.scrollIntoView({ block: e.tagName === 'SUMMARY' ? 'start' : 'nearest' }); e.classList.add('destello'); setTimeout(() => e.classList.remove('destello'), 1200); });
  };
  const enLosa = (f: () => void) => { editaCarp = false; vSel = null; if (modo !== 'silueta') ponerModo('silueta'); modoBalcon = modoBaranda = modoTangente = false; dc.previa = null; trazo = null; trazoCursor = null; f(); pintarLosaCarp(modo); armarPanelSil(); dibujar(); dist?.pedir(); };
  const salirDeTodo = () => { col.cerrar(); gui.cerrar(); tan.cerrar(); if (edc.activo()) edc.cerrar(); cur.cerrar(false); fon.cerrar(); };
  const acciones: Acciones = {
    modo: () => modo, ponerModo: m => { salirDeTodo(); ponerModo(m); },
    // en Losa y en Carpintería lo que se elige y se arrastra son los vértices del borde; en los demás pasos, los muros
    elegir: () => { const q = pasoDiseno(); if (q === 'losa' || q === 'carp') alPaso(q); else { salirDeTodo(); ponerModo('mover'); } },
    eligiendo: () => { const q = pasoDiseno(); return q === 'losa' || q === 'carp' ? modo === 'silueta' && !trazo && !modoBalcon && !modoBaranda && !cur.activo() && !col.herramientaActiva() : modo === 'mover' && !col.herramientaActiva() && !cur.activo() && !tan.activo(); },
    ver: ponerVistaPaso,
    carta: abrirCarta, cartaActiva: q => modo === 'silueta' && editaCarp === (q === 'carpinteria'),
    losaAMano: () => { if (trazo) { enLosa(() => { indicar(INDIC.silueta); }); return; } enLosa(() => { trazo = []; indicar(INDIC_TRAZO); }); }, trazando: () => !!trazo && !fs.aMano,
    curva: q => { if (cur.activo() && cur.que() === q) { cur.cerrar(); return; } salirDeTodo(); if (modo !== 'mover') ponerModo('mover'); cur.nueva(q); },
    curvaActiva: q => cur.activo() && (!q || cur.que() === q),
    balcon: () => { const v = !modoBalcon; enLosa(() => { modoBalcon = v; }); }, conBalcon: () => modoBalcon,
    baranda: () => { const v = !modoBaranda; enLosa(() => { modoBaranda = v; }); }, conBaranda: () => modoBaranda,
    enderezar: enderezarLosa,
    hueco: t => { const ya = modo === 'calar' && calQue === 'losa' && huecoTipo === t; if (ya) { ponerModo('mover'); return; } calQue = 'losa'; huecoTipo = t; losaIni = null; huecoSel = null; if (modo === 'calar') { armarPanelCal(); dibujar(); } else ponerModo('calar'); },
    conHueco: t => modo === 'calar' && calQue === 'losa' && huecoTipo === t,
    insertar: t => { if (modo === 'insertar' && insTipo === t) { ponerModo('mover'); return; } if (insTipo !== t) ponerTipoIns(t); if (modo === 'insertar') { armarPanelIns(); dibujar(); } else ponerModo('insertar'); }, insertando: () => (modo === 'insertar' ? insTipo : null),
    vano: t => { if (modo === 'calar' && calQue === 'muro' && calTipo === t) { ponerModo('mover'); return; } if (t !== calTipo) { calAlto = t === 'ventana' ? 1.2 : 2.1; calTipo = t; } calQue = 'muro'; huecoTipo = 'hueco'; losaIni = null; if (modo === 'calar') { armarPanelCal(); dibujar(); } else ponerModo('calar'); },
    calando: () => (modo === 'calar' && calQue === 'muro' ? calTipo : null),
    corregir: h => { if (col.herramientaActiva() === h) { col.cerrar(); ponerModo('mover'); return; } if (modo !== 'mover' && modo !== 'lazo' && modo !== 'colocar') ponerModo('mover'); gui.cerrar(); tan.cerrar(); cur.cerrar(false); col.iniciar(h); },
    transformar: h => { bajarSiGira(); if (h === 'g90' || h === 'g270' || h === 'ex' || h === 'ey') col.transformar(h); else col.herramienta(h); dist?.pedir(); },
    colocar: texto => { bajarSiGira(); col.iniciar(null); const p = dock.querySelector<HTMLElement>('.colocar-panel:not([hidden]):not(.guias-panel):not(.tangentes-panel)'), e = p && [...p.querySelectorAll<HTMLElement>('*')].find(x => !x.children.length && (x.textContent ?? '').startsWith(texto)); if (e) { e.scrollIntoView({ block: 'start' }); e.classList.add('destello'); setTimeout(() => e.classList.remove('destello'), 1200); } },
    herrColocar: () => col.herramientaActiva(),
    unirPieza: () => unirElegidosEnPieza(), separar: () => { void separarElegidas(); }, borrar: () => borrarElegidos(),
    entrepiso: (q, texto) => {
      if (modo === 'entrepiso' && ent.que === q && q !== 'losa') { ponerModo('mover'); return; }
      ent.activar(q); if (modo !== 'entrepiso') ponerModo('entrepiso');
      if (texto) { const e = [...ent.panel.querySelectorAll<HTMLElement>('summary, .sec-sub, b, h4, span, p')].find(x => (x.textContent ?? '').trim().startsWith(texto)); if (e) { const d = e.closest('details'); if (d) d.open = true; requestAnimationFrame(() => { e.scrollIntoView({ block: 'start' }); e.classList.add('destello'); setTimeout(() => e.classList.remove('destello'), 1200); }); } }
    },
    conEntrepiso: q => modo === 'entrepiso' && ent.que === q,
    corte: () => { ponerVistaPaso('planta'); bCorte.click(); }, niveles: () => { irPaso('pisos'); ponerVistaPaso('corte'); },
    guias: () => gui.boton.click(), fondo: () => inCalco.click(), tangentes: q => { if (modo !== 'mover') ponerModo('mover'); tan.abrir(q); }, conTangentes: () => tan.activo(),
    mostrar: { areas: bAreas, zona: bZona, seccion: bSec, escuadra: bVerD, distCentro: bDist },
    avisos: () => bAvisos.click(),
    girar: () => { if (modo !== 'mover' && modo !== 'lazo') ponerModo('mover'); gir.abrir(); }, conGirar: () => gir.abierta(),
  };
  const juego = registrarJuego(herramientasDiseno(acciones));
  const numero = (t: string) => { const v = Number(t.trim().replace(',', '.')); return t.trim() && isFinite(v) ? v : NaN; };
  const campoN = (id: string, rotulo: string, v: number, unidad: string, poner: (x: number) => void, ayuda = '', dec = 2): CampoOrden => ({ id, rotulo, valor: v.toFixed(dec).replace('.', ','), tipo: 'num', unidad, ayuda, poner: t => { const x = numero(t); if (isFinite(x)) poner(x); else mensaje(`${rotulo}: escribí un número.`); dist?.pedir(); } });
  const campoS = (id: string, rotulo: string, v: boolean, poner: (x: boolean) => void, ayuda = ''): CampoOrden => ({ id, rotulo, valor: v ? 'sí' : 'no', tipo: 'sino', ayuda, poner: t => poner(t === 'sí') });
  /** la frase de una herramienta, sin repetir su nombre adelante ni el punto del final */
  const corta = (t: string) => { const x = t.replace(/^[^:.(]{3,34}: /, '').replace(/\.$/, ''); return x; };
  const NOMBRE_HERR: Record<string, string> = { mover: 'Mover', copiar: 'Copiar', girar: 'Girar', 'girar-libre': 'Girar', espejar: 'Simetría', escalar: 'Escalar', cota: 'Cota', medir: 'Medir', camino: 'Camino', desfase: 'Paralelo', partir: 'Partir', alargar: 'Alargar', esquina: 'Esquina', unir: 'Unir tramos', forma: 'Forma', cad: 'Del CAD', 'centro-polar': 'Matriz polar' };
  const nombreElegido = () => {
    const p = estado.proyecto, n = estado.multi.m.length + estado.multi.g.length;
    if (n > 1) return `${n} elegidos`;
    const g = estado.multi.g[0] ?? (n ? null : estado.grupoSel); if (g) return grupoPorId(p, g)?.nombre ?? 'Grupo';
    const m = p.muros.find(x => x.id === (estado.multi.m[0] ?? estado.seleccion));
    return m ? `${esColumna(m) ? 'Columna' : 'Muro'} ${m.id}` : '';
  };
  /** qué espera la herramienta en uso, con lo que se le puede escribir */
  const orden = (): Orden => {
    const h = col.herramientaActiva(), p = estado.proyecto;
    if (tan.activo()) return { titulo: 'Tangentes', texto: corta(tan.instr()), campos: [] };
    if (cur.activo()) return { titulo: 'Curva por puntos', texto: corta(cur.instr()), campos: [] };
    if (fon.activo()) return { titulo: 'Plano de fondo', texto: corta(fon.instr()), campos: [] };
    if (edc.activo()) return { titulo: 'Contorno', texto: 'arrastrá los vértices · Enter lo deja, Esc lo cancela', campos: [] };
    if (h) return { titulo: NOMBRE_HERR[h] ?? 'Colocar', texto: corta(col.instruccion()), campos: [] };
    if (modo === 'dibujar') {
      const vivo = inicio && cursor ? (orto ? Math.max(Math.abs(cursor.x - inicio.x), Math.abs(cursor.y - inicio.y)) : Math.hypot(cursor.x - inicio.x, cursor.y - inicio.y)) : 0;
      const largo: CampoOrden = { id: 'largo', rotulo: 'Largo', tipo: 'num', unidad: 'm', valor: largoTipeado || vivo.toFixed(2).replace('.', ','), ayuda: 'Escribilo y apretá Enter: el muro sale hacia donde apunta el puntero', poner: () => { /* con Enter */ }, enter: t => { if (!(numero(t) > 0)) { mensaje('Largo: escribí un número mayor que cero.'); return; } largoTipeado = t.trim().replace('.', ','); aplicarLargo(); } };
      return { titulo: 'Muro', texto: inicio ? 'marcá dónde termina' : 'marcá dónde empieza', campos: [...(inicio ? [largo] : []),
        campoN('esp', 'Espesor', ultimoEspesor, 'm', v => { if (v > 0 && v < 5) ultimoEspesor = v; pedirDibujo(); }, 'Espesor del muro que se dibuja'),
        campoS('orto', 'A 90°', orto, v => { orto = v; pintarOrto(); pedirDibujo(); }, 'Los muros salen horizontales o verticales (F8)'),
        { id: 'ref', rotulo: 'La línea es', tipo: 'lista', valor: refDib, ops: [['izq', 'su cara derecha'], ['eje', 'su eje'], ['der', 'su cara izquierda']], ayuda: 'Qué parte del muro es la línea que dibujás (R)', poner: v => { refDib = v as typeof refDib; try { localStorage.setItem('torre3d.refDib', refDib); } catch { /* sin almacenamiento */ } pedirDibujo(); } }] };
    }
    if (modo === 'insertar') {
      const pon = (k: 'h' | 'b' | 'e' | 'n') => (v: number) => { if (k === 'n' ? Number.isInteger(v) && v >= 3 && v <= 24 : v > 0) { insMed[k] = v; armarPanelIns(); dibujar(); } else mensaje('Esa medida no sirve.'); };
      const usaB = TIPOS.find(t => t.tipo === insTipo)!.usaB;
      return { titulo: TIPOS.find(t => t.tipo === insTipo)!.nombre.replace(/^./, c => c.toUpperCase()), texto: 'tocá dónde va su centro', campos: [
        campoN('h', esCirc(insTipo) || esPolig(insTipo) ? 'Diámetro' : insTipo === 'columna rect.' ? 'Lado y' : 'Alto', insMed.h, 'm', pon('h')), ...(usaB ? [campoN('b', 'Ancho', insMed.b, 'm', pon('b'))] : []),
        esPolig(insTipo) ? campoN('n', 'Lados', insMed.n ?? LADOS_POR_DEFECTO, '', pon('n'), '', 0) : campoN('e', insTipo === 'columna rect.' ? 'Lado x' : 'Espesor', insMed.e, 'm', pon('e')),
        ...(esCirc(insTipo) ? [] : [{ id: 'giro', rotulo: 'Giro', tipo: 'lista' as const, valor: String(insMed.giro), ops: [['0', '0°'], ['90', '90°'], ['180', '180°'], ['270', '270°']] as [string, string][], poner: (v: string) => { insMed.giro = Number(v) as MedidasPieza['giro']; armarPanelIns(); dibujar(); } }])] };
    }
    if (modo === 'calar' && calQue === 'muro') return { titulo: calTipo === 'puerta' ? 'Puerta' : calTipo === 'ventana' ? 'Ventana' : 'Hueco', texto: 'tocá el muro donde va', campos: [
      campoN('ancho', 'Ancho', calAncho, 'm', v => { if (v > 0) { calAncho = v; armarPanelCal(); dibujar(); } }), ...(calTipo !== 'hueco' ? [campoN('alto', 'Alto', calAlto, 'm', v => { if (v > 0) { calAlto = v; armarPanelCal(); } })] : []), ...(calTipo === 'ventana' ? [campoN('ant', 'Antepecho', calAntepecho, 'm', v => { if (v >= 0) { calAntepecho = v; armarPanelCal(); } })] : [])] };
    if (modo === 'calar') return { titulo: huecoTipo === 'hueco' ? 'Hueco en la losa' : NOMBRE_ARTEFACTO[huecoTipo], texto: losaIni ? 'tocá la esquina opuesta' : huecoSel ? 'arrastralo, o de una esquina para cambiarlo' : 'tocá dos esquinas opuestas', campos: [] };
    if (modo === 'entrepiso') return { titulo: { losa: 'Tipo de losa', viga: 'Viga', abaco: 'Ábaco', capitel: 'Capitel' }[ent.que], texto: { losa: 'elegí el tipo y el espesor en la carta de la izquierda', viga: 'tocá una punta y después la otra', abaco: 'tocá la columna que lo lleva', capitel: 'tocá la columna que lo lleva' }[ent.que], campos: [] };
    if (modo === 'calibrar') return { titulo: 'Escala del plano', texto: 'tocá dos puntos y escribí cuánto miden', campos: [] };
    if (modo === 'lazo') return { titulo: 'Lazo', texto: 'dibujá un lazo alrededor de lo que querés elegir', campos: [], quieto: true };
    if (modo === 'silueta') {
      const nv = p.niveles[iNivel]?.nombre ?? '';
      if (trazo) return { titulo: 'Losa a mano', texto: trazo.length < 3 ? 'tocá los vértices, uno por uno' : 'tocá el primero para cerrarla', campos: [campoS('orto', 'A 90°', dc.orto, v => { dc.orto = v; pedirDibujo(); })] };
      if (modoBalcon) return { titulo: 'Balcón o retiro', texto: 'tocá un lado de la losa', campos: [
        campoN('sale', 'Sale', bal.sale, 'm', v => { if (Math.abs(v) > 0.01) bal.sale = v; dc.previa = null; pedirDibujo(); }, 'Cuánto sale de la losa; con un número negativo, entra (retiro)'),
        { id: 'ancho', rotulo: 'Ancho', tipo: 'num', valor: bal.ancho === null ? 'todo' : bal.ancho.toFixed(2).replace('.', ','), ayuda: 'Ancho del balcón, centrado en el lado; vacío o «todo»: el lado entero', poner: t => { const v = numero(t); bal.ancho = v > 0 ? v : null; dc.previa = null; pedirDibujo(); } },
        { id: 'pisos', rotulo: 'En', tipo: 'lista', valor: bal.todos ? 't' : 'e', ops: [['e', nv], ['t', 'todos los pisos']], poner: v => { bal.todos = v === 't'; } }] };
      if (modoBaranda) return { titulo: 'Baranda', texto: 'tocá los bordes que la llevan; otro toque la saca', campos: [] };
      if (modoTangente) return { titulo: 'Recta tangente', texto: 'tocá un tramo recto entre dos arcos', campos: [] };
      return editaCarp ? { titulo: 'Carpintería', texto: `arrastrá los vértices de ${nv}, o usá la carta de la izquierda`, campos: [], quieto: true } : { titulo: 'Losa', texto: `arrastrá los vértices de ${nv}, o usá la carta de la izquierda`, campos: [], quieto: true };
    }
    if (!col.hayEleccion()) return { titulo: 'Elegir', texto: p.muros.length ? 'tocá un muro, o arrastrá el fondo para correr la vista' : 'todavía no hay muros', campos: [], quieto: true };
    const m = !estado.multi.m.length && !estado.multi.g.length && !estado.grupoSel ? p.muros.find(x => x.id === estado.seleccion) : p.muros.find(x => estado.multi.m.length === 1 && !estado.multi.g.length && x.id === estado.multi.m[0]);
    const cambiar = (rot: string, f: (w: Muro) => string | null) => (v: number) => { if (!m || !(v > 0)) { mensaje('La medida tiene que ser mayor que cero.'); return; } let e: string | null = null; estado.cambiar(pp => { const w = pp.muros.find(o => o.id === m.id); if (w) e = f(w); }); mensaje(e ?? `${m.id}: ${rot} ${fmtN(v)} m.`); };
    const tab = m && tipoDe(m) === 'tabique' && !muroBloqueado(p, m);
    return { titulo: `${nombreElegido()} · elegido${estado.multi.m.length + estado.multi.g.length > 1 ? 's' : ''}`.replace(/ elegidos · elegidos/, ' elegidos'), texto: '', quieto: true, campos: [
      ...(tab ? [campoN('largo', 'Largo', m.largo, 'm', v => cambiar('largo', w => { w.largo = +v.toFixed(3); return null; })(v), 'Crece desde su centro'), campoN('esp', 'Espesor', m.espesor, 'm', v => cambiar('espesor', w => { if (v > w.largo) return 'El espesor no puede pasar el largo.'; const k = conEspesor(w, v); w.x = k.x; w.y = k.y; w.espesor = v; return null; })(v))] : []),
      { id: 'girar', rotulo: 'Girar', tipo: 'num', valor: '', unidad: '°', ayuda: 'Escribí el ángulo y Enter: gira alrededor de su centro (positivo, a la izquierda)', poner: () => { /* con Enter */ }, enter: t => { const v = numero(t); if (!isFinite(v) || !v) return; const s = apiPlanta.seleccion(), k = cajaSel(p, s), c = { x: k.cx, y: k.cy }; let e: string | null = null; estado.cambiar(pp => { if (v % 90 === 0) e = aplicarOp(pp, s, { t: 'girar', c, q: ((((v / 90) % 4) + 4) % 4) as 1 | 2 | 3 }); else { const g = girarLibre(pp, s, c, v); if ('error' in g) e = g.error; } }); mensaje(e ?? `Girado ${t.trim()}°. Ctrl+Z deshace.`); estado.avisarPanel(); } },
      campoS('copia', 'Copiar', copiaManija, v => { copiaManija = v; }, 'Con «sí», las flechas y el arco dejan el original y mueven una copia')] };
  };
  const llano = (t: string) => t.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  /** una herramienta por su nombre (o el comienzo), primero entre las del paso a la vista */
  const usarPorNombre = (t: string): string | null => {
    const b = llano(t), act = pasoDiseno(), ts = todasLasHerramientas(juego).sort((x, y) => Number((y.paso ?? act) === act) - Number((x.paso ?? act) === act));
    const x = ts.find(o => llano(o.h.nombre) === b || llano(o.h.corto ?? '') === b) ?? ts.find(o => llano(o.h.nombre).startsWith(b)) ?? (b.length > 3 ? ts.find(o => llano(o.h.nombre).includes(b)) : undefined);
    if (!x) return `No hay una herramienta «${t.trim()}».`;
    if (x.h.conEleccion && !col.hayEleccion()) return `${x.h.nombre}: primero elegí un muro (o varios con el lazo).`;
    if (x.h.menu) return `${x.h.nombre}: tocá su botón y elegí cuál.`;
    if (x.paso && x.paso !== act) irPaso(x.paso);
    x.h.hacer(); return null;
  };
  dist = montarDistribucion({
    cont, juego, paso: pasoDiseno, irPaso: id => { if (id === pasoDiseno()) alPaso(id); else irPaso(id); }, hecho: id => HECHO[id](), hayEleccion: () => col.hayEleccion(), nombreElegido, orden,
    escribir: t => {
      if (modo === 'dibujar' && inicio && numero(t) > 0) { largoTipeado = t.trim().replace('.', ','); aplicarLargo(); return null; }
      const c = COMANDOS[t.trim().toUpperCase()]; if (c && t.trim().length <= 3) { mensaje(`${c[0]}.`); c[1](); return null; }
      return usarPorNombre(t);
    },
    imanes: [...(Object.keys(NOMBRE_IMAN) as Iman[]).map(k => ({ id: k, nombre: NOMBRE_IMAN[k][0], ayuda: NOMBRE_IMAN[k][1], on: () => imanes[k], poner: (v: boolean) => ponerImanes(k, v) })),
      { id: 'grilla', nombre: 'Grilla', ayuda: 'Todo se ajusta a la grilla de 5 cm (G)', on: () => estado.grillaFina, poner: ponerGrilla },
      { id: 'orto', nombre: 'A 90°', ayuda: 'Los muros y los lados de la losa salen horizontales o verticales (F8)', on: () => orto, poner: v => { orto = v; dc.orto = v; pintarOrto(); pedirDibujo(); } }],
    mensaje, acomodar: () => { firmaReservas = ''; pedirAcomodar(); },
  });
  // al entrar a un paso, su herramienta de arranque: la carta de la losa, la de la carpintería o la del entrepiso
  const alPaso = (id: IdPaso) => {
    salirDeTodo(); if (id !== 'estructura') gir.abrir(false);
    if (id === 'losa' || id === 'carp') abrirCarta(id === 'losa' ? 'losa' : 'carpinteria', id === 'losa' ? 'forma' : undefined);
    else if (id === 'entrepiso') { ent.activar('losa'); ponerModo('entrepiso'); }
    else ponerModo('mover');
  };
  let pasoAntes = pasoDiseno();
  estado.suscribir(() => { const q = pasoDiseno(); if (q === pasoAntes) return; if (pasoAntes === 'losa' || pasoAntes === 'forma' || pasoAntes === 'entrepiso') vistos.add(pasoAntes); pasoAntes = q; alPaso(q); });
  document.addEventListener('torre:herramienta', ev => { const e = usarPorNombre(String((ev as CustomEvent).detail)); if (e) mensaje(e); });
  const nuevoId = () => { let k = 1; while (estado.proyecto.muros.some(m => m.id === `M${k}`)) k++; return `M${k}`; };
  /** al arrastrar: los muros que llegaban en L o en T a los que se mueven los siguen (seguirUniones.ts); con Alt, no */
  const seguirAlArrastrar = (foto: Muro[], movidos: Set<string>, soltar: boolean) => {
    const f = new Map(foto.map(w => [w.id, w]));
    estado.proyecto.muros.forEach(w => { const f0 = f.get(w.id); if (f0 && !movidos.has(w.id)) { w.x = f0.x; w.y = f0.y; w.largo = f0.largo; if (f0.aberturas) w.aberturas = f0.aberturas.map(o => ({ ...o })); } });
    if (soltar) return;
    const n = seguirUniones(foto, estado.proyecto.muros, movidos);
    if (n.length) mensaje(`${n.join(', ')} ${n.length > 1 ? 'siguen' : 'sigue'} la unión (se ${n.length > 1 ? 'estiran o acortan' : 'estira o acorta'} sobre su eje). Con Alt se suelta${n.length > 1 ? 'n' : ''}.`);
  };
  let arrastre: { id: string; x0: number; y0: number; mx: number; my: number; otros: { id: string; x: number; y: number }[]; foto?: Muro[] } | null = null;
  // arrastre desde un nodo del elemento elegido: el nodo se pega a los nodos del CAD o de otros muros
  let arrastreNodo: { p: { x: number; y: number }; orig: { id: string; x: number; y: number }[]; foto?: Muro[] } | null = null;
  /** estirar un muro desde una punta: cómo estaba al empezar y qué punta (0 = la de menor coordenada) */
  let arrPunta: { id: string; k: 0 | 1; m0: Muro; q0: Punto; movio: boolean } | null = null;
  const puntaDe = (m: Muro, k: 0 | 1): Punto => { const d = (k ? 1 : -1) * m.largo / 2; return m.dir === 'X' ? { x: m.x + d, y: m.y } : { x: m.x, y: m.y + d }; };
  /** las puntas de las que se puede estirar: tabiques sueltos (o adentro de su grupo abierto), que no sean columnas ni terminen en un vano */
  const puntasDe = (m: Muro): (0 | 1)[] => {
    if (tipoDe(m) !== 'tabique' || m.largo < 2.5 * m.espesor || m.largo * escala < 44 || grupoCerrado(estado.proyecto, m, estado.contexto) || (enMultiM(m) && estado.multi.m.length + estado.multi.g.length > 1)) return [];
    return ([0, 1] as const).filter(k => (k ? !m.vano : !estado.proyecto.muros.some(o => o.vano?.con === m.id)));
  };
  /** nodos del elemento: esquinas, medios de los lados y centro (en las columnas circulares, centro y cuadrantes) */
  const nodosDe = (m: Muro) => nodosMuro(m);
  /** elemento con el mouse encima (modo mover): se ven sus nodos para agarrarlo desde una esquina sin elegirlo antes */
  let hoverId: string | null = null;
  const NOMBRE_NODO = ['esquina inf. izq.', 'esquina inf. der.', 'esquina sup. der.', 'esquina sup. izq.', 'medio de abajo', 'medio derecho', 'medio de arriba', 'medio izquierdo', 'centro'];
  const NOMBRE_NODO_CIRC = ['centro', 'borde derecho', 'borde izquierdo', 'borde de arriba', 'borde de abajo'];
  // mover con precisión: se elige un nodo del elemento (o del grupo) y se lo lleva a unas coordenadas o se lo corre dx, dy
  let refNodo = -1;   // −1 = el centro
  const valPrec = { x: '', y: '', dx: '', dy: '' };
  const panelPrec = document.createElement('div');
  panelPrec.className = 'calco-panel prec-panel';
  panelPrec.hidden = true;
  cont.appendChild(panelPrec);
  plegarInicial(panelPrec, 'prec');
  let clavePrec = '';
  function armarPanelPrec() {
    // con varios elegidos (o un grupo) la carta de uno solo confunde y tapa a los demás
    const varios = estado.multi.m.length + estado.multi.g.length > 1;
    const p = estado.proyecto, m = modo === 'mover' && !varios ? p.muros.find(x => x.id === estado.seleccion) : undefined;
    panelPrec.hidden = !m;
    if (!m) { clavePrec = ''; return; }
    const nodos = nodosDe(m), circ = tipoDe(m) === 'tubo-circ';
    const iRef = refNodo >= 0 && refNodo < nodos.length ? refNodo : nodos.findIndex(n => n.t === 'centro');
    const ref = nodos[iRef];
    const f2 = (v: number) => v.toFixed(3).replace(/\.?0+$/, '').replace('.', ',');
    const clave = `${m.id}|${iRef}|${ref.x}|${ref.y}`;
    if (clave === clavePrec && panelPrec.contains(document.activeElement)) return;
    clavePrec = clave;
    const ids = compas(m);
    const correr = (dx: number, dy: number, texto: string) => {
      if (!isFinite(dx) || !isFinite(dy) || (dx === 0 && dy === 0)) return;
      estado.cambiar(() => { estado.proyecto.muros.forEach(w => { if (ids.includes(w.id)) { w.x = +(w.x + dx).toFixed(3); w.y = +(w.y + dy).toFixed(3); } }); });
      mensaje(texto);
    };
    const num = (t: string) => { const v = parseFloat(t.replace(',', '.')); return isFinite(v) ? v : NaN; };
    const mk = <K extends keyof HTMLElementTagNameMap>(t: K, txt = '', cls = '') => { const e = document.createElement(t); if (txt) e.textContent = txt; if (cls) e.className = cls; return e; };
    const campo = (k: keyof typeof valPrec, etq: string, ph: string) => {
      const i = mk('input'); i.type = 'text'; i.inputMode = 'decimal'; i.placeholder = ph; i.value = valPrec[k]; i.setAttribute('aria-label', etq);
      i.addEventListener('input', () => { valPrec[k] = i.value; });
      const l = mk('label', '', 'prec-campo'); l.append(mk('span', etq), i); return { l, i };
    };
    panelPrec.replaceChildren();
    panelPrec.append(mk('b', `${m.id} · ${tipoDe(m) === 'tubo-circ' ? `Ø ${f2(m.largo)}` : `${f2(m.largo)} × ${f2(m.espesor)}`} m${grupoCerrado(p, m, estado.contexto) ? ` · grupo «${grupoCerrado(p, m, estado.contexto)!.nombre}»` : m.grupo ? ` · pieza ${m.grupo}` : ''}`));
    // medidas del elemento (como en las piezas insertables): largo, espesor y dirección, sin ir a la tabla
    {
      // las medidas se cambian también en un muro de una pieza agrupada (el grupo cerrado es para mover con el mouse);
      // solo los bloqueados 🔒 no se tocan
      const t = tipoDe(m), mot = muroBloqueado(p, m) ? `${m.id} está bloqueado 🔒: desbloquealo en el Esquema.` : null;
      const med = mk('div', '', 'prec-medidas');
      if (mot) med.append(mk('span', mot, 'prec-nota'));
      else if (t === 'perfil' && m.receta) {
        // muro sobre un camino (pedido del usuario, 04/12): se edita por su receta; el contorno se rehace (arcos exactos)
        const arco = datosArco(m), r0 = recetaEnPlanta(m)!;
        const rehacer = (nueva: Receta | { error: string }, txt: string) => {
          if ('error' in nueva) { mensaje(nueva.error); clavePrec = ''; armarPanelPrec(); return; }
          let err: string | null = null;
          estado.cambiar(pp => { const i = pp.muros.findIndex(o => o.id === m.id); if (i < 0) return; const n = muroDesdeReceta(pp.muros[i], nueva); if ('error' in n) err = n.error; else pp.muros[i] = n; });
          clavePrec = ''; mensaje(err ?? `${m.id}: ${txt}.`);
        };
        const numCampo = (etq: string, v: number, unidad: string, ayuda: string, poner: (x: number) => void, positivo = true) => {
          const l = mk('label', '', 'prec-campo'); l.title = ayuda; l.append(etq);
          const i = mk('input'); i.type = 'text'; i.inputMode = 'decimal'; i.value = f2(v);
          i.addEventListener('change', () => { const x = Number(i.value.replace(',', '.')); if (!isFinite(x) || (positivo && !(x > 0))) { i.value = f2(v); mensaje(`${etq}: ${positivo ? 'tiene que ser mayor que cero' : 'no es un número'}.`); return; } poner(+x.toFixed(4)); });
          l.append(i, unidad); return l;
        };
        med.append(mk('span', arco ? 'Muro en arco: se edita por sus números (el contorno se rehace solo; girarlo o escalarlo no cambia el espesor).' : 'Muro sobre un camino: espesor y lado se cambian acá; el contorno se rehace solo.', 'prec-nota'));
        if (arco) {
          const conArco = (cambio: Partial<DatosArco>, txt: string) => rehacer(recetaArco({ ...arco, ...cambio }), txt);
          med.append(
            numCampo('centro x', arco.cx, 'm', 'Centro del círculo (x)', x => conArco({ cx: x }, `centro en x = ${f2(x)} m`), false),
            numCampo('centro y', arco.cy, 'm', 'Centro del círculo (y)', x => conArco({ cy: x }, `centro en y = ${f2(x)} m`), false),
            numCampo('radio', arco.R, 'm', 'Radio de la línea dibujada (el camino): según el lado, es la cara de adentro, el eje o la cara de afuera', x => conArco({ R: x }, `radio ${f2(x)} m`)),
            numCampo('desde', arco.desde, '°', 'Ángulo donde empieza el muro, medido desde +x en sentido antihorario', x => conArco({ desde: x }, `empieza a ${f2(x)}°`), false),
            numCampo('abarca', arco.abarca, '°', 'Ángulo que abarca (+ antihorario, − horario; menos de 360°)', x => conArco({ abarca: x }, `abarca ${f2(x)}°`), false),
            numCampo('espesor', arco.e, 'm', 'Espesor del muro (al girar o escalar queda igual)', x => conArco({ e: x }, `espesor ${f2(x)} m`)),
          );
          const sl = mk('select'); sl.title = 'Dónde queda el muro respecto de la línea dibujada';
          ([['adentro', 'hacia el centro'], ['eje', 'centrado (eje)'], ['afuera', 'hacia afuera']] as const).forEach(([v, tx]) => { const o = mk('option', tx); o.value = v; o.selected = arco.lado === v; sl.append(o); });
          sl.addEventListener('change', () => conArco({ lado: sl.value as DatosArco['lado'] }, `muro ${sl.selectedOptions[0].textContent}`));
          const ll = mk('label', '', 'prec-campo'); ll.append('lado', sl); med.append(ll);
        } else {
          med.append(numCampo('espesor', r0.e, 'm', 'Espesor del muro (al girar o escalar queda igual)', x => rehacer({ ...r0, e: x }, `espesor ${f2(x)} m`)));
          const sl = mk('select'); sl.title = 'El camino es la cara izquierda, el eje o la cara derecha (según el sentido en que se dibujó)';
          ([['izq', 'muro a la izquierda'], ['eje', 'el camino es el eje'], ['der', 'muro a la derecha']] as const).forEach(([v, tx]) => { const o = mk('option', tx); o.value = v; o.selected = r0.just === v; sl.append(o); });
          sl.addEventListener('change', () => rehacer({ ...r0, just: sl.value as Receta['just'] }, sl.selectedOptions[0].textContent ?? ''));
          const ll = mk('label', '', 'prec-campo'); ll.append('lado', sl); med.append(ll);
        }
        const bp = mk('button', 'Editar la curva'); bp.type = 'button'; bp.title = 'Arrastrar los puntos por los que pasa el muro, agregar otros o hacerlos vértice (también: doble clic). El espesor queda igual.'; bp.addEventListener('click', () => cur.editarMuro(m.id)); med.append(bp);
        const be = mk('button', 'Contorno a mano…'); be.type = 'button'; be.title = 'Editar el contorno vértice por vértice: el muro deja de recordar su camino (ya no se edita por sus números)'; be.addEventListener('click', () => edc.abrir(m)); med.append(be);
      }
      else if (t === 'perfil') { const be = mk('button', 'Editar el contorno'); be.type = 'button'; be.title = 'También: doble clic en el perfil'; be.addEventListener('click', () => edc.abrir(m)); med.append(mk('span', 'Perfil irregular: su forma se edita con el contorno.', 'prec-nota'), be); }
      else {
        const campoM = (etq: string, v: number, ayuda: string, poner: (w: import('../engine/modelo').Muro, x: number) => string | null) => {
          const l = mk('label', '', 'prec-campo'); l.title = ayuda; l.append(etq);
          const i = mk('input'); i.type = 'text'; i.inputMode = 'decimal'; i.value = f2(v);
          i.addEventListener('change', () => {
            const x = Number(i.value.replace(',', '.'));
            if (!(x > 0)) { i.value = f2(v); mensaje('La medida tiene que ser mayor que cero.'); return; }
            let err: string | null = null;
            estado.cambiar(pp => { const w = pp.muros.find(o => o.id === m.id); if (w) err = poner(w, +x.toFixed(3)); });
            mensaje(err ?? `${m.id}: ${etq} = ${f2(x)} m.${estado.avisoGrupos ? ` ${estado.avisoGrupos}` : ''}`);   // (si cambió también sus copias vinculadas, que se sepa)
          });
          l.append(i, 'm'); return l;
        };
        if (t === 'tabique') {
          med.append(campoM('largo', m.largo, 'Largo del tabique (crece desde su centro)', (w, x) => { w.largo = x; return null; }),
            campoM('espesor', m.espesor, m.refLado ? 'Espesor del tabique (la cara de referencia queda quieta)' : 'Espesor del tabique', (w, x) => { if (x > w.largo) return 'El espesor no puede pasar el largo (girá el tabique si es eso lo que querés).'; const k = conEspesor(w, x); w.x = k.x; w.y = k.y; w.espesor = x; return null; }));
          // extensiones: el muro sigue de largo más allá de su nudo (el nudo no se mueve; solo valores ≥ 0)
          const campoExt = (punta: 'ini' | 'fin') => {
            const etq = punta === 'ini' ? `ext. ${m.dir === 'Y' ? 'abajo' : 'izq.'}` : `ext. ${m.dir === 'Y' ? 'arriba' : 'der.'}`;
            const l = mk('label', '', 'prec-campo'); l.title = `Cuánto sigue el muro más allá de su nudo ${punta === 'ini' ? (m.dir === 'Y' ? 'de abajo' : 'de la izquierda') : (m.dir === 'Y' ? 'de arriba' : 'de la derecha')}, sin moverlo: el muro que llegaba ahí se corta contra su cara (contrafuerte). 0 = sin extensión. Entra a todo el cálculo (J, peso, Excel, SKP)`;
            l.append(etq);
            const v = (punta === 'ini' ? m.extIni : m.extFin) ?? 0;
            const i = mk('input'); i.type = 'text'; i.inputMode = 'decimal'; i.value = f2(v);
            i.addEventListener('change', () => {
              const x = Number(i.value.replace(',', '.'));
              if (!(x >= 0)) { i.value = f2(v); mensaje('La extensión tiene que ser 0 o más: un muro no se recorta sin mover su nudo.'); return; }
              let ok = false;
              estado.cambiar(pp => { const w = pp.muros.find(o => o.id === m.id); const r = w ? conExtension(w, punta, +x.toFixed(3)) : null; if (w && r) { Object.assign(w, r); if (!r.extIni) delete w.extIni; if (!r.extFin) delete w.extFin; ok = true; } });
              mensaje(ok ? `${m.id}: extensión ${f2(x)} m; el nudo queda donde estaba y el largo total es ${f2(estado.proyecto.muros.find(o => o.id === m.id)?.largo ?? 0)} m.` : 'No se pudo extender el muro.');
            });
            l.append(i, 'm'); return l;
          };
          med.append(campoExt('ini'), campoExt('fin'));
          const gir = mk('button', m.dir === 'Y' ? '↻ a X' : '↻ a Y'); gir.type = 'button'; gir.title = `Girar el tabique 90° sobre su centro (pasa a dirección ${m.dir === 'Y' ? 'X' : 'Y'})`;
          gir.addEventListener('click', () => { estado.cambiar(pp => { const w = pp.muros.find(o => o.id === m.id); if (w) { w.dir = w.dir === 'Y' ? 'X' : 'Y'; w.rolA = ''; w.rolB = ''; } }); });
          med.append(gir);
        } else if (t === 'tubo-rect') {
          med.append(campoM('lado x', m.largo, 'Lado en x (exterior)', (w, x) => { if (2 * w.espesor >= x) return 'La pared ocupa todo el lado.'; w.largo = x; return null; }),
            campoM('lado y', m.ladoY ?? m.largo, 'Lado en y (exterior)', (w, x) => { if (2 * w.espesor >= x) return 'La pared ocupa todo el lado.'; w.ladoY = x; return null; }),
            campoM('pared', m.espesor, 'Espesor de la pared', (w, x) => { w.espesor = Math.min(x, Math.min(w.largo, w.ladoY ?? w.largo) / 2); return null; }));
        } else if (t === 'tubo-circ') {
          med.append(campoM('D', m.largo, 'Diámetro exterior (si es maciza, sigue maciza)', (w, x) => { const maciza = w.espesor >= w.largo / 2 - 1e-9; w.largo = x; w.espesor = maciza ? x / 2 : Math.min(w.espesor, x / 2); return null; }),
            campoM('pared', m.espesor, 'Espesor de pared (la mitad de D: maciza)', (w, x) => { w.espesor = Math.min(x, w.largo / 2); return null; }));
        }
        if (t !== 'tubo-circ') { const be = mk('button', 'Contorno…'); be.type = 'button'; be.title = 'Editar la polilínea del contorno (también: doble clic)'; be.addEventListener('click', () => edc.abrir(m)); med.append(be); }
      }
      panelPrec.append(med);
      // espesor que cambia con la altura (tabiques y tubos rectangulares), por tramos: «desde el nivel …, espesor …»
      if (!mot && (t === 'tabique' || t === 'tubo-rect')) {
        const caja = mk('div', '', 'prec-espesores');
        const tramos = [...(m.espesores ?? [])].sort((a, b) => a.desde - b.desde);
        const sobrePB = p.niveles.filter(n => n.cota > 0).sort((a, b) => a.cota - b.cota);
        const guardar = (nuevos: { desde: number; e: number }[], txt: string) => {
          clavePrec = ''; (document.activeElement as HTMLElement | null)?.blur?.();   // que el cuadro se vuelva a armar con los tramos nuevos
          estado.cambiar(pp => { const w = pp.muros.find(o => o.id === m.id); if (!w) return; const v = nuevos.filter(x => x.e > 0).sort((a, b) => a.desde - b.desde); if (v.length) w.espesores = v; else delete w.espesores; });
          mensaje(txt);
        };
        caja.append(mk('span', `Espesor en altura · en PB ${f2(m.espesor)} m`, 'prec-sub'));
        tramos.forEach((tr, k) => {
          const fila = mk('div', '', 'prec-fila prec-tramo');
          const sel = mk('select'); sobrePB.forEach(n => { const o = mk('option', `desde ${n.nombre}`); o.value = String(n.cota); sel.append(o); }); sel.value = String(tr.desde);
          sel.addEventListener('change', () => guardar(tramos.map((x, j) => (j === k ? { ...x, desde: Number(sel.value) } : x)), `${m.id}: el tramo empieza en ${sel.selectedOptions[0]?.textContent?.replace('desde ', '')}.`));
          const i = mk('input'); i.type = 'text'; i.inputMode = 'decimal'; i.value = f2(tr.e); i.setAttribute('aria-label', 'espesor del tramo');
          i.addEventListener('change', () => { const x = Number(i.value.replace(',', '.')); if (!(x > 0)) { i.value = f2(tr.e); return; } guardar(tramos.map((y, j) => (j === k ? { ...y, e: +x.toFixed(3) } : y)), `${m.id}: ${f2(x)} m desde ese nivel.`); });
          const quitar = mk('button', '✕'); quitar.type = 'button'; quitar.title = 'Sacar este tramo';
          quitar.addEventListener('click', () => guardar(tramos.filter((_, j) => j !== k), `${m.id}: tramo sacado.`));
          fila.append(sel, i, mk('span', 'm'), quitar); caja.append(fila);
        });
        const mas = mk('button', '+ tramo'); mas.type = 'button'; mas.title = 'El muro cambia de espesor desde un nivel hacia arriba (por ejemplo, se afina en los pisos altos)';
        mas.addEventListener('click', () => {
          const ult = tramos[tramos.length - 1], prox = sobrePB.find(n => n.cota > (ult?.desde ?? sobrePB[Math.floor(sobrePB.length / 2) - 1]?.cota ?? 0)) ?? sobrePB[0];
          if (!prox) return;
          guardar([...tramos, { desde: prox.cota, e: +((ult?.e ?? m.espesor) * 0.75).toFixed(3) }], `${m.id}: nuevo tramo desde ${prox.nombre}. La hoja J de la planilla usa el espesor de PB; la app calcula J, peso y deformada con cada tramo.`);
        });
        caja.append(mas);
        panelPrec.append(caja);
      }
      // aberturas (puertas y ventanas): medidas y quitar; el elemento sigue entero
      if (!mot && m.aberturas?.length) {
        const ca = mk('div', '', 'prec-espesores');
        ca.append(mk('span', `Aberturas (${m.aberturas.length}) · en todos los pisos`, 'prec-sub'));
        m.aberturas.forEach((a, i) => {
          const fila = mk('div', '', 'prec-fila');
          const num = (etq: string, v: number, poner: (o: Abertura, x: number) => void) => {
            const l = mk('label', '', 'prec-campo'); l.append(etq); const inp = mk('input'); inp.type = 'text'; inp.inputMode = 'decimal'; inp.value = f2(v); inp.style.width = '44px';
            inp.addEventListener('change', () => {
              const x = Number(inp.value.replace(',', '.')); if (!(x >= 0)) { inp.value = f2(v); return; }
              const nueva = { ...a }; poner(nueva, +x.toFixed(3));
              const resto = (m.aberturas ?? []).filter((_, k) => k !== i);
              const err = problemaAbertura({ ...m, aberturas: [...resto, nueva] }, nueva, entrepisoMin(m));
              if (err) { mensaje(`${m.id}: ${err}.`); inp.value = f2(v); return; }
              clavePrec = ''; estado.cambiar(pp => { const w = pp.muros.find(o => o.id === m.id); if (w?.aberturas) w.aberturas[i] = nueva; });
            });
            l.append(inp); return l;
          };
          const quitar = mk('button', '✕'); quitar.type = 'button'; quitar.title = 'Quitar esta abertura';
          quitar.addEventListener('click', () => { clavePrec = ''; estado.cambiar(pp => { const w = pp.muros.find(o => o.id === m.id); if (w) { w.aberturas = (w.aberturas ?? []).filter((_, k) => k !== i); if (!w.aberturas.length) delete w.aberturas; } }); mensaje(`${m.id}: abertura quitada.`); });
          fila.append(mk('span', `${a.desde > 1e-6 ? 'ventana' : 'puerta'}${a.cara ? ` ${a.cara}` : ''}`), num('ancho', a.ancho, (o, x) => { o.ancho = x; }), num('alto', a.alto, (o, x) => { o.alto = x; }), num('desde', a.desde, (o, x) => { o.desde = x; }), quitar);
          ca.append(fila);
        });
        ca.append(mk('span', 'El cálculo usa la sección más débil: el corte por las aberturas (J de los pedazos que quedan, con su Steiner).', 'prec-nota'));
        panelPrec.append(ca);
      }
      // extender o recortar hasta otro muro (como en AutoCAD): la punta más cercana al encuentro va al eje del otro
      if (ejeDeMuro(m) && !muroBloqueado(p, m)) {
        const bx = mk('button', extHasta === m.id ? 'Tocá el muro destino… (Esc cancela)' : 'Extender o recortar hasta…', 'b-extender') as HTMLButtonElement;
        bx.type = 'button';
        bx.title = 'Lleva la punta de este muro más cercana al encuentro hasta el eje de otro muro (lo alarga o lo acorta): quedan en T. Si el cruce cae fuera del otro, alarga los dos y cierra la esquina (L).';
        bx.setAttribute('aria-pressed', String(extHasta === m.id));
        bx.addEventListener('click', () => { extHasta = extHasta === m.id ? null : m.id; clavePrec = ''; mensaje(extHasta ? `Extender o recortar ${m.id}: tocá el muro hasta el que llega (Esc cancela).` : ''); armarPanelPrec(); dibujar(); });
        panelPrec.append(bx);
      }
      // sacar este muro de su pieza (pasa a ser una pieza propia en el cálculo)
      if (m.piezaA && p.muros.filter(o => o.piezaA === m.piezaA).length > 1 && !muroBloqueado(p, m)) {
        const bs = mk('button', `Sacar ${m.id} de la pieza ${m.piezaA}`, 'b-sacar-pieza') as HTMLButtonElement;
        bs.type = 'button';
        bs.title = 'El muro deja de trabajar con los otros de su pieza: pasa a ser una pieza propia en el cálculo y sale del grupo';
        bs.addEventListener('click', () => {
          const r: { v: { texto: string } | { error: string } } = { v: { error: '' } };
          estado.cambiar(pp => { r.v = sacarDePieza(pp, m.id); });
          mensaje('texto' in r.v ? r.v.texto : r.v.error); clavePrec = ''; estado.avisarPanel();
        });
        panelPrec.append(bs);
      }
      // juntas de este muro con los otros: qué pasa en cada una (L: inglete o pasa uno; X: pasa uno; T: el que llega se corta)
      const js = detectarJuntas(p.muros.filter(o => !muroOculto(p, o))).filter(j => j.a === m.id || j.b === m.id);
      if (js.length) {
        const cj = mk('div', '', 'prec-juntas');
        cj.append(mk('span', 'Encuentros con otros muros', 'prec-sub'));
        js.forEach(j => {
          const otro = j.a === m.id ? j.b : j.a, clave = claveJunta(j.a, j.b), [primero] = clave.split('|');
          // un renglón por encuentro: qué es, con quién y en qué ángulo, en palabras; abajo, quién pasa (a lo ancho)
          const fila = mk('div', '', 'prec-junta');
          const ang = Math.abs(j.angulo - 90) > 0.5 ? `, a ${j.angulo.toFixed(0)}°` : ' (a escuadra)';
          const que = j.tipo === 'L' ? 'Esquina (L)' : j.tipo === 'X' ? 'Cruce (X)' : 'Encuentro en T';
          fila.append(mk('span', `${que} con ${otro}${ang}`, 'prec-junta-tit'));
          if (j.tipo === 'T') { fila.append(mk('span', j.a === m.id ? `${m.id} llega y se corta contra la cara de ${otro}.` : `${m.id} pasa entero; ${otro} llega y se corta contra su cara.`, 'prec-nota')); cj.append(fila); return; }
          const sel = mk('select');
          // por defecto, como las hojas J: pasa el ala (perpendicular al viento elegido); en otro ángulo, el más grueso
          const ea = ejeDeMuro(m), eb = ejeDeMuro(p.muros.find(o => o.id === otro)!);
          const auto = ea && eb ? quienPasa(ea, eb, estado.dir, j.tipo === 'L') : null;
          sel.title = `Automático: como en las hojas J del viento ${estado.dir} (pasa el muro perpendicular al viento; en otro ángulo, el más grueso)`;
          const ops: [string, string][] = [['', `${auto ? `Pasa ${auto.id}` : 'Inglete'} (automático)`], ...(j.tipo === 'L' ? [['inglete', 'Inglete'] as [string, string]] : []), [m.id === primero ? 'pasaA' : 'pasaB', `Pasa ${m.id}`], [m.id === primero ? 'pasaB' : 'pasaA', `Pasa ${otro}`]];
          ops.forEach(([v, t]) => { const o = mk('option', t); o.value = v; sel.append(o); });
          sel.value = p.juntas?.[clave] ?? '';
          sel.addEventListener('change', () => { clavePrec = ''; estado.cambiar(pp => { pp.juntas = { ...(pp.juntas ?? {}) }; if (sel.value) pp.juntas[clave] = sel.value as 'inglete' | 'pasaA' | 'pasaB'; else delete pp.juntas[clave]; if (!Object.keys(pp.juntas).length) delete pp.juntas; }); mensaje(`Junta ${m.id}–${otro}: ${sel.selectedOptions[0]?.textContent}.`); });
          fila.append(sel); cj.append(fila);
        });
        panelPrec.append(cj);
      }
      panelPrec.append(mk('span', 'Mover con precisión', 'prec-sub'));
    }
    if (m.pieza) {
      const bm = mk('button', m.pieza.tipo === 'pórtico' ? 'Medidas del pórtico (luz entre columnas)…' : 'Medidas de la pieza…', 'b-medidas');
      (bm as HTMLButtonElement).type = 'button';
      bm.addEventListener('click', () => abrirMedidas(m));
      panelPrec.append(bm);
    }
    const sel = mk('select'); sel.setAttribute('aria-label', 'Nodo de referencia');
    nodos.forEach((n, i) => { const o = mk('option', (circ ? NOMBRE_NODO_CIRC : NOMBRE_NODO)[i] ?? n.t); o.value = String(i); sel.append(o); });
    sel.value = String(iRef);
    sel.addEventListener('change', () => { refNodo = +sel.value; clavePrec = ''; armarPanelPrec(); dibujar(); });
    const fr = mk('div', '', 'prec-fila'); fr.append(mk('span', 'Tomar desde'), sel); panelPrec.append(fr);
    panelPrec.append(mk('span', `está en x ${f2(ref.x)} · y ${f2(ref.y)} m (clic en un nodo para elegirlo)`, 'prec-nota'));
    const cx = campo('x', 'x', f2(ref.x)), cy = campo('y', 'y', f2(ref.y));
    const llevar = mk('button', 'Llevar'); (llevar as HTMLButtonElement).type = 'button';
    llevar.title = 'Lleva el nodo elegido a esas coordenadas (m, desde el centro de la planta); un campo vacío deja esa coordenada igual';
    llevar.addEventListener('click', () => { const x = cx.i.value.trim() ? num(cx.i.value) : ref.x, y = cy.i.value.trim() ? num(cy.i.value) : ref.y; valPrec.x = valPrec.y = ''; correr(x - ref.x, y - ref.y, `${m.id}: ${(circ ? NOMBRE_NODO_CIRC : NOMBRE_NODO)[iRef]} llevado a x ${f2(x)} · y ${f2(y)} m.`); });
    const f1 = mk('div', '', 'prec-fila'); f1.append(mk('span', 'Llevar a'), cx.l, cy.l, llevar); panelPrec.append(f1);
    const cdx = campo('dx', 'dx', '0'), cdy = campo('dy', 'dy', '0');
    const mover = mk('button', 'Mover'); (mover as HTMLButtonElement).type = 'button';
    mover.title = 'Corre el elemento (o su grupo) esas distancias en m';
    mover.addEventListener('click', () => { const dx = cdx.i.value.trim() ? num(cdx.i.value) : 0, dy = cdy.i.value.trim() ? num(cdy.i.value) : 0; valPrec.dx = valPrec.dy = ''; correr(dx, dy, `${m.id}: movido dx ${f2(dx)} · dy ${f2(dy)} m.`); });
    const f3 = mk('div', '', 'prec-fila'); f3.append(mk('span', 'Correr'), cdx.l, cdy.l, mover); panelPrec.append(f3);
    [cx.i, cy.i].forEach(i => i.addEventListener('keydown', e => { if (e.key === 'Enter') llevar.click(); }));
    [cdx.i, cdy.i].forEach(i => i.addEventListener('keydown', e => { if (e.key === 'Enter') mover.click(); }));
  }
  let escala = 20, ox = 0, oy = 0;
  // vista: acercar (rueda, pellizco, botones) y desplazar (arrastrar el fondo); zoom 1 = toda la planta
  let zoom = 1, centroVista = { x: 0, y: 0 };
  /** ancho útil de la última vista (sin el cuadro flotante de la derecha): el centro del zoom se mide sobre él */
  let wUtilVista = 0, firmaReservas = '0|0';
  /** altura en pantalla del centro de la vista (arriba de la leyenda): la usan el zoom y el pellizco */
  let cyVista = 0;
  /** el tamaño del dibujo con el que se encuadró, y para qué proyecto, planta y ancho de vista se midió */
  let extFija = 30, claveExtFija = '';
  /** lo que tapan los costados y el pie de la planta (px): lo dibujado se encuadra en lo que queda libre */
  type Encuadre = { w: number; h: number; izq: number; der: number; arriba: number; abajo: number };
  let encuadreCurva: Encuadre | null = null, encuadreAntes: Encuadre | null = null;
  /** cuánto tapan abajo la leyenda y el cartel de la herramienta (a lo sumo el 25 % del alto) */
  function reservaAbajo(h: number): number {
    const R = svg.getBoundingClientRect();
    if (!R.height) return 0;
    let arriba = R.bottom;
    [ley, indic].forEach(e => {
      if (e.hidden || e.parentElement !== cont) return;
      const r = e.getBoundingClientRect();
      if (r.width < 4 || r.height < 4 || r.bottom < R.top + R.height / 2) return;
      arriba = Math.min(arriba, r.top - 6);
    });
    return Math.min(Math.max(0, R.bottom - arriba), h * 0.25);
  }
  /**
   * cuánto tapan las cartas abiertas a cada costado de la planta (px): las del dock y las sueltas que no se movieron a
   * mano. Las que aparecen solas al elegir algo (medidas del muro, precisión) no cuentan: si no, la planta saltaría al
   * tocar un muro y el muro se iría de abajo del cursor. Las de la izquierda corren el encuadre a la derecha y al revés; cada costado, a lo sumo el 40 % del ancho.
   */
  function reservasCartas(w: number): { izq: number; der: number } {
    const R = svg.getBoundingClientRect();
    if (!R.width) return { izq: 0, der: 0 };
    const cartas = [...cont.querySelectorAll<HTMLElement>(':scope > .calco-panel, :scope > .contorno-panel, :scope > .dock-planta')]
      .filter(e => !e.hidden && !e.classList.contains('movido') && !e.classList.contains('med-panel') && !e.classList.contains('prec-panel') && !e.classList.contains('compacto') && !e.classList.contains('avisos-panel') && getComputedStyle(e).position === 'absolute' && (!e.classList.contains('dock-planta') || !!e.querySelector(':scope > .calco-panel:not([hidden])')));
    let izq = 0, der = 0;
    cartas.forEach(e => {
      const r = e.getBoundingClientRect();
      if (r.width < 4 || r.height < 4 || r.bottom < R.top + 60) return;
      if ((r.left + r.right) / 2 < R.left + R.width / 2) izq = Math.max(izq, r.right - R.left + 12);
      else der = Math.max(der, R.right - r.left + 12);
    });
    return { izq: Math.min(izq, w * 0.4), der: Math.min(der, w * 0.4) };
  }
  const ZMIN = 0.5, ZMAX = 16;

  const aMundo = (ev: PointerEvent) => {
    const r = svg.getBoundingClientRect();
    return { x: (ev.clientX - r.left - ox) / escala, y: -(ev.clientY - r.top - oy) / escala };
  };
  // un muro o una columna chicos en pantalla (una columna de Ø 0,40 m son 4 px con la torre entera a la vista) casi no
  // se podían tocar: un clic en el fondo a menos de 9 px de uno se le pasa al más cercano (no se agrandan las figuras,
  // así los tabiques que se tocan en una esquina no se roban el clic)
  const CERCA_PX = 9;
  // «Elegir»: tocar una viga, un ábaco o un capitel (fuera de los muros) lo elige y abre la herramienta del entrepiso
  svg.addEventListener('pointerdown', ev => {
    if (modo !== 'mover' || ev.button > 0 || col.herramientaActiva() || ev.shiftKey) return;
    if ((ev.target as Element).closest?.('[data-muro], [data-gira], .nodos, .dock-planta')) return;
    if (!entP?.tocarDesdeElegir(ev)) return;
    ev.preventDefault(); ev.stopImmediatePropagation();
    ponerModo('entrepiso');
  }, true);
  svg.addEventListener('pointerdown', ev => {
    if (modo !== 'mover' || ev.button > 0 || !ev.isTrusted || col.herramientaActiva()) return;
    if ((ev.target as Element).closest?.('[data-muro], [data-gira], .nodos, .carpinteria.editando, .dock-planta')) return;
    const q = aMundo(ev), lim = CERCA_PX / escala;
    let mejor: { id: string; d: number } | null = null;
    svg.querySelectorAll<SVGGElement>('[data-muro]:not(.ausente), [data-gira]').forEach(g => {
      const m0 = estado.proyecto.muros.find(x => x.id === (g.dataset.muro ?? g.dataset.gira)); if (!m0) return;
      const m = g.dataset.gira ? muroEn(m0, nivelZ()) : m0;
      const d = tipoDe(m) === 'tubo-circ' ? Math.max(0, Math.hypot(q.x - m.x, q.y - m.y) - m.largo / 2)
        : Math.min(...rectangulos(m).map(r => Math.hypot(Math.max(0, Math.abs(q.x - r.x) - r.ax / 2), Math.max(0, Math.abs(q.y - r.y) - r.ay / 2))));
      if (d <= lim && (!mejor || d < mejor.d)) mejor = { id: m.id, d };
    });
    const elegido = mejor as { id: string; d: number } | null;
    if (!elegido) return;
    const destino = svg.querySelector(`[data-muro="${CSS.escape(elegido.id)}"]:not(.ausente), [data-gira="${CSS.escape(elegido.id)}"]`); if (!destino) return;
    ev.stopImmediatePropagation(); ev.preventDefault();
    destino.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, clientX: ev.clientX, clientY: ev.clientY, pointerId: ev.pointerId, pointerType: ev.pointerType, button: ev.button, buttons: ev.buttons, shiftKey: ev.shiftKey, ctrlKey: ev.ctrlKey, metaKey: ev.metaKey, isPrimary: ev.isPrimary }));
  }, true);

  /** ajuste: con la grilla de discretización encendida, a 0,05 m; apagada, a 0,01 m */
  /** paso del ajuste: 5 cm con la grilla, o cuando un píxel vale más de 2,5 cm (de lejos, con el mouse no se puede acertar al centímetro y quedaban medidas como 3,59); acercando la vista, 1 cm */
  const pasoAj = () => (estado.grillaFina || escala < 40 ? 0.05 : 0.01);
  const aj = (v: number) => { const pa = pasoAj(); return +(Math.round(v / pa) * pa).toFixed(2); };
  /** un solo dibujo por cuadro de pantalla: el lápiz y el mouse mandan muchos movimientos por cuadro */
  let cuadroPedido = 0;
  // «recta tangente entre arcos»: con la herramienta activa, un toque en la planta toma el tramo de la losa (o de la
  // carpintería) más cercano, aunque arriba pase un eje u otra línea, y lo acomoda como tangente a sus dos arcos
  svg.addEventListener('click', ev => {
    if (!modoTangente || modo !== 'silueta') return;
    const q = aMundo(ev as unknown as PointerEvent), v = verticesEd();
    if (!v || v.length < 3) return;
    let mejor = -1, dMin = Infinity;
    v.forEach((a, i) => { const b2 = v[(i + 1) % v.length], dx = b2.x - a.x, dy = b2.y - a.y, t = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / (dx * dx + dy * dy || 1))), d = Math.hypot(a.x + t * dx - q.x, a.y + t * dy - q.y); if (d < dMin) { dMin = d; mejor = i; } });
    if (mejor < 0 || dMin * escala > 14) return;
    ev.stopPropagation(); ev.preventDefault();
    const prueba = v.map(x => ({ ...x }));
    const err = tangenteEntreArcos(prueba, mejor);
    if (err) { mensaje(`Recta tangente: ${err}`); return; }
    estado.cambiar(() => { const s2 = siluetaPropia(); s2.splice(0, s2.length, ...prueba); });
    mensaje('La recta quedó tangente a los dos arcos (los arcos mantienen su círculo). Tocá otra recta o «Terminar la tangente».');
  }, true);
  // «Balcón o retiro»: el lado bajo el puntero muestra cómo quedaría; un toque lo hace
  const ladoBalcon = (q: Punto) => {
    const w = antihorario(plantaDeNivel(estado.proyecto, iNivel).silueta), { k, d } = ladoMasCercano(w, q);
    if (k < 0 || d * escala > (tipoPuntero === 'mouse' ? 26 : 40)) return null;
    const b = w[(k + 1) % w.length], largo = Math.hypot(b.x - w[k].x, b.y - w[k].y);
    return { k, w, ancho: Math.min(bal.ancho ?? largo, largo) };
  };
  svg.addEventListener('pointermove', ev => {
    if (!modoBalcon || modo !== 'silueta' || arrastreV !== null) return;
    const l = ladoBalcon(aMundo(ev)), q = l ? (bal.sale < 0 ? 'meter' : 'sacar') : null;
    if (l) { if (dc.lado === l.k && dc.previa === q && dc.ancho === l.ancho) return; dc.lado = l.k; dc.ancho = l.ancho; dc.prof = Math.abs(bal.sale); dc.centro = null; } else if (!dc.previa) return;
    dc.previa = q; pedirDibujo();
  });
  svg.addEventListener('click', ev => {
    if (!modoBalcon || modo !== 'silueta' || editaCarp) return;
    const l = ladoBalcon(aMundo(ev as unknown as PointerEvent));
    if (!l) { mensaje('Tocá más cerca de un lado de la losa.'); return; }
    ev.stopPropagation(); ev.preventDefault();
    const p = estado.proyecto, m0 = l.w[l.k], m1 = l.w[(l.k + 1) % l.w.length], medio = { x: (m0.x + m1.x) / 2, y: (m0.y + m1.y) / 2 };
    // en todos los pisos: en cada losa propia, el lado que está en el mismo lugar
    const ks = bal.todos ? p.niveles.map((_, k) => k).filter(k => k === 0 || plantaDeNivel(p, k).propia) : [iNivel];
    const hechos = ks.map(k => { const w = antihorario(plantaDeNivel(p, k).silueta), c = k === iNivel ? { k: l.k, d: 0 } : ladoMasCercano(w, medio); if (c.k < 0 || c.d > 0.6) return null; const b = w[(c.k + 1) % w.length], L = Math.hypot(b.x - w[c.k].x, b.y - w[c.k].y), v = salienteEnLado(w, c.k, Math.min(bal.ancho ?? L, L), bal.sale); return 'error' in v ? { k, error: v.error } : { k, v }; }).filter((x): x is NonNullable<typeof x> => !!x);
    const bien = hechos.filter((x): x is { k: number; v: Vertice[] } => 'v' in x);
    if (!bien.length) { mensaje((hechos[0] as { error?: string } | undefined)?.error ?? 'Ese lado no admite un balcón.'); return; }
    dc.previa = null;
    estado.cambiar(pp => bien.forEach(({ k, v }) => { const nv = pp.niveles[k]; nv.silueta = v; if (loftDeNivel(pp, k) || (pp.perfilTorre && k < nivelBase(pp, pp.perfilTorre))) nv.manual = true; if (dc.bl) { const c = cajaSilueta(v); nv.B = +c.B.toFixed(2); nv.L = +c.L.toFixed(2); } }));
    mensaje(`${bal.sale > 0 ? 'Balcón' : 'Retiro'} de ${fmtN(Math.abs(bal.sale))} m en ${bien.length > 1 ? `${bien.length} pisos` : pp0Nombre()}. Tocá otro lado, o Esc para terminar.`);
  }, true);
  // «barandas»: con la herramienta activa, un toque cerca de un borde de la losa le pone o le saca la baranda a ese lado
  svg.addEventListener('click', ev => {
    if (!modoBaranda || modo !== 'silueta' || editaCarp) return;
    const q = aMundo(ev as unknown as PointerEvent), v = plantaDeNivel(estado.proyecto, iNivel).silueta;
    const { k, d } = ladoMasCercano(v, q);
    if (k < 0 || d * escala > 14) return;
    ev.stopPropagation(); ev.preventDefault();
    let puesta = false;
    estado.cambiar(pp => { puesta = alternarLado(pp.niveles[iNivel], k, v.length); });
    mensaje(`${puesta ? 'Baranda puesta' : 'Baranda sacada'} en el lado ${k + 1} de ${estado.proyecto.niveles[iNivel].nombre}. Tocá otros bordes o «Terminar».`);
  }, true);
  const pedirDibujo = () => { if (!cuadroPedido) cuadroPedido = requestAnimationFrame(() => { cuadroPedido = 0; dibujar(); }); };
  /** tipo de puntero del último toque (mouse, pen o touch): agranda imanes y zonas de agarre para el dedo y el lápiz */
  let tipoPuntero = 'mouse';
  const tolPx = () => (tipoPuntero === 'touch' ? 18 : tipoPuntero === 'pen' ? 12 : 8);
  /** el arrastre recién empieza cuando el puntero se movió unos píxeles: tocar para elegir no corre la pieza */
  let umbral: { x: number; y: number } | null = null;
  const pasoUmbral = (ev: PointerEvent) => {
    if (!umbral) return true;
    if (Math.hypot(ev.clientX - umbral.x, ev.clientY - umbral.y) < (ev.pointerType === 'mouse' ? 3 : 7)) return false;
    umbral = null; return true;
  };
  /** manijas de los vértices del contorno: se agregan al final para quedar arriba de los muros */
  let manijasSil: SVGElement[] = [];
  function dibujar() { papelesVistos.clear(); medir('dibujar la planta', dibujarSinMedir, () => `${svg.childElementCount} elementos`); pintarLeyenda(); }
  function dibujarSinMedir() {
    if (cuadroPedido) { cancelAnimationFrame(cuadroPedido); cuadroPedido = 0; }
    manijasSil = [];
    const p = estado.proyecto;
    const iPB = p.niveles.reduce((k, n, i) => (n.cota >= 0 ? i : k), -1);
    // nivel elegido (por defecto PB)
    let iN = estado.nivelPlanta === null ? iPB : p.niveles.findIndex(n => Math.abs(n.cota - estado.nivelPlanta!) < 1e-6);
    if (iN < 0) { iN = iPB; estado.nivelPlanta = null; }
    const nivel = p.niveles[iN];
    selNivel.replaceChildren(...p.niveles.map((n, i) => { const o = document.createElement('option'); o.value = i === iPB ? '' : String(n.cota); o.textContent = `Planta: ${n.nombre}`; return o; }));
    selNivel.value = iN === iPB ? '' : String(nivel?.cota ?? '');
    if (rotulo) rotulo.textContent = '';
    iNivel = iN;
    const pl = plantaDeNivel(p, iN);
    recalcularAvisosLuego();
    const conAviso = marcaAvisos(avisos);
    const B = pl.B, L = pl.L;
    if (modo === 'silueta') armarPanelSil();
    const zFund = p.niveles[p.niveles.length - 1]?.cota ?? 0, zTop = p.niveles[0]?.cota ?? 0;
    const zN = nivel?.cota ?? 0;
    const w = svg.clientWidth || 600, h = svg.clientHeight || 500;
    const extJusta = Math.max(B, L, ...p.muros.map(m => 2 * (Math.abs(m.x) + huella(m).ax / 2)), ...p.muros.map(m => 2 * (Math.abs(m.y) + huella(m).ay / 2)),
      // con un plano de fondo entra entero: al darle la escala quedaba media planta fuera de la vista
      ...(estado.calco && !estado.calco.oculto ? [...esquinasFoto(estado.calco).flatMap(q => [2 * Math.abs(q.x) - 5, 2 * Math.abs(q.y) - 5])] : [])) + (w < 520 ? 12 : 6);   // en pantallas chicas, más margen para los rótulos
    // la vista no salta mientras se trabaja: el tamaño se vuelve a medir al abrir un proyecto, al cambiar de planta, de
    // tamaño de la vista o con «encuadrar» (⤢). Antes, cada columna puesta cerca del borde cambiaba la escala y el toque
    // siguiente caía en otro lado (y tocar el último punto de un encadenado hacía otro muro)
    const claveExt = `${estado.aperturas}|${iN}|${B}|${L}|${w}|${fon.activo() ? fijaFoto : fijaFoto = `${estado.calco?.ancho ?? ''} ${estado.calco?.url ?? ''}`}`;
    if (claveExt !== claveExtFija) { claveExtFija = claveExt; extFija = extJusta; }
    const ext = extFija;
    // con un cuadro flotante abierto a la derecha (calar, insertar, silueta) la planta se encuadra en lo que queda
    // libre a su izquierda: si no, el cuadro tapaba justo los muros de ese lado
    // las cartas abiertas que el usuario no movió se reservan su costado (izquierdo o derecho, según dónde estén)
    // (con «Curva», desde el primer toque el encuadre queda fijo: si la carta o el cartel cambian de alto, la planta se
    // corría unos píxeles y el punto siguiente caía al lado de la línea de la foto)
    const quieta = cur.trabajando() || (fonTrabaja && fon.activo());
    if (!quieta) encuadreCurva = null; else encuadreCurva ??= encuadreAntes;
    const enc = encuadreCurva && encuadreCurva.w === w && encuadreCurva.h === h ? encuadreCurva : { w, h, ...(w > 640 ? reservasCartas(w) : { izq: 0, der: 0 }), arriba: 0, abajo: reservaAbajo(h) };
    if (quieta) encuadreCurva = enc; else encuadreAntes = enc;
    const { izq: reservaI, der: reservaD } = enc, wUtil = w - reservaI - reservaD;
    const reservaA = enc.arriba, hUtil = h - reservaA - enc.abajo;
    escala = (Math.min(wUtil, hUtil) / ext) * zoom; fijarPasoGrilla(pasoAj());
    cyVista = reservaA + hUtil / 2;
    ox = reservaI + wUtil / 2 - centroVista.x * escala; oy = cyVista + centroVista.y * escala;
    // (el centro de la vista en pantalla queda en wUtilVista / 2: lo usan el zoom y el pellizco)
    wUtilVista = 2 * reservaI + wUtil;
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`); svg.classList.toggle('chica', escala < 14);   // muros de pocos píxeles: contorno fino, que no tape el color
    svg.replaceChildren();
    const X = (x: number) => ox + x * escala, Y = (y: number) => oy - y * escala;
    // grilla de 1 m
    const g = el('g', { class: 'grilla' });
    const n = Math.ceil(ext / 2);
    // la grilla cubre lo que se ve (con zoom y desplazamiento)
    const gx0 = Math.floor(-ox / escala) - 1, gx1 = Math.ceil((w - ox) / escala) + 1, gy0 = Math.floor((oy - h) / escala) - 1, gy1 = Math.ceil(oy / escala) + 1;
    for (let i = gx0; i <= gx1; i++) g.appendChild(el('line', { x1: X(i), y1: Y(gy0), x2: X(i), y2: Y(gy1), class: i % 5 ? 'g1' : 'g5' }));
    for (let i = gy0; i <= gy1; i++) g.appendChild(el('line', { x1: X(gx0), y1: Y(i), x2: X(gx1), y2: Y(i), class: i % 5 ? 'g1' : 'g5' }));
    svg.appendChild(g);
    // grilla de discretización de 0,05 m (se prende con el botón «Grilla 5 cm»): un solo trazo para que sea liviana;
    // si las líneas de 5 cm quedan a menos de 4 px, se dibujan las de 10 cm o 25 cm (el ajuste sigue a 5 cm)
    if (estado.grillaFina) {
      const paso = [0.05, 0.1, 0.25].find(q => q * escala >= 4);
      if (paso) {
        let d = '';
        const k0 = Math.floor(gx0 / paso), k1 = Math.ceil(gx1 / paso), j0 = Math.floor(gy0 / paso), j1 = Math.ceil(gy1 / paso);
        for (let k = k0; k <= k1; k++) { if (Math.abs(k * paso - Math.round(k * paso)) < 1e-9) continue; const x = X(k * paso).toFixed(1); d += `M${x} ${Y(gy0).toFixed(1)}V${Y(gy1).toFixed(1)}`; }
        for (let j = j0; j <= j1; j++) { if (Math.abs(j * paso - Math.round(j * paso)) < 1e-9) continue; const y = Y(j * paso).toFixed(1); d += `M${X(gx0).toFixed(1)} ${y}H${X(gx1).toFixed(1)}`; }
        svg.insertBefore(el('path', { d, class: 'grilla-fina' }), g);
      }
    }
    fon.imagen({ X, Y, escala });
    // dibujo de CAD (capas visibles), color según el uso de la capa
    const cad = estado.cad;
    if (cad) {
      const gc = el('g', { class: 'cad' });
      cad.ents.forEach((e: Entidad) => {
        const cfg = cad.capas[e.capa]; if (!cfg?.ver) return;
        const cl = `cad-${cfg.uso === 'carpintería' ? 'carpinteria' : cfg.uso}`;
        if (e.t === 'linea') gc.appendChild(el('line', { x1: X(e.a.x), y1: Y(e.a.y), x2: X(e.b.x), y2: Y(e.b.y), class: cl }));
        else if (e.t === 'poli') { const pp = puntosSilueta(e.v, 8); gc.appendChild(el(e.cerrada ? 'polygon' : 'polyline', { points: pp.map(q => `${X(q.x).toFixed(1)},${Y(q.y).toFixed(1)}`).join(' '), class: cl })); }
        else if (e.t === 'circulo') gc.appendChild(el('circle', { cx: X(e.c.x), cy: Y(e.c.y), r: e.r * escala, class: cl }));
        else { const a0 = (e.a0 * Math.PI) / 180, a1 = (e.a1 * Math.PI) / 180, d = ((e.a1 - e.a0 + 360) % 360); gc.appendChild(el('path', { d: `M${X(e.c.x + e.r * Math.cos(a0))},${Y(e.c.y + e.r * Math.sin(a0))} A${e.r * escala},${e.r * escala} 0 ${d > 180 ? 1 : 0} 0 ${X(e.c.x + e.r * Math.cos(a1))},${Y(e.c.y + e.r * Math.sin(a1))}`, class: cl })); }
      });
      svg.appendChild(gc);
    }
    // carpintería del nivel: contorno y su caja (a máx × b máx), que es lo que se carga a mano como B y L
    const car = carpinteriaDeNivel(p, iN);
    // la carpintería que calcula un tramo (no soltada ni fija) no se edita acá; la de la envolvente se ve como su sombra
    const tCar = p.niveles[iN] ? tramoEn(p, p.niveles[iN].cota) : null;
    const carGenerada = !!tCar && tCar.modo !== 'sin' && !p.niveles[iN]?.carpManual && !p.carpinteriaFija;
    const esSecc = !!seccionEnv(iN);
    const carSombra = carGenerada && tCar!.modo === 'continua' && !!p.envolvente && !esSecc;
    if (car) {
      const pc = puntosSilueta(car.v);
      svg.appendChild(el('path', { d: caminoSilueta(car.v, X, Y), class: 'carpinteria' + (carSombra ? ' sombra-env' : '') }));
      const xs = pc.map(q => q.x), ys = pc.map(q => q.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      svg.appendChild(el('rect', { x: X(x0), y: Y(y1), width: (x1 - x0) * escala, height: (y1 - y0) * escala, class: 'caja-carpinteria' }));
      const tx = el('text', { x: X(x0) + 4, y: Y(y1) - 6, class: 'etiqueta caja-txt' }, `carpintería: a máx ${car.a.toFixed(2).replace('.', ',')} × b máx ${car.b.toFixed(2).replace('.', ',')} m (B y L se cargan en Niveles)`);
      svg.appendChild(tx);
    }
    // con arcos y Béziers de verdad: la losa curva se ve suave a cualquier zoom (antes, tramos de 10°)
    svg.classList.toggle('con-areas', verAreas);   // (con las áreas a la vista, la losa se apaga para no competir)
    const pathC = el('path', { d: caminoSilueta(pl.silueta, X, Y), class: 'contorno' + (modo === 'silueta' && !editaCarp ? ' editando' : '') });
    svg.appendChild(pathC);
    // barandas del nivel (y, con la herramienta activa, los lados sin baranda punteados: se tocan para ponerla)
    {
      const camino = (ps: { x: number; y: number }[], cerrado: boolean) => ps.map((q, j) => `${j ? 'L' : 'M'}${X(q.x).toFixed(1)},${Y(q.y).toFixed(1)}`).join('') + (cerrado ? 'Z' : '');
      if (modoBaranda && modo === 'silueta' && !editaCarp) {
        const con = new Set(nivel?.barandas?.todo ? pl.silueta.map((_, k) => k) : nivel?.barandas?.lados ?? []);
        pl.silueta.forEach((_, k) => { if (!con.has(k)) svg.appendChild(el('path', { d: camino(puntosDeLado(pl.silueta, k), false), class: 'baranda-libre' })); });
      }
      tramosBaranda(pl.silueta, nivel?.barandas).forEach(t => svg.appendChild(el('path', { d: camino(t.puntos, t.cerrado), class: 'baranda' + (nivel?.barandas?.tipo && nivel.barandas.tipo !== 'vidrio' ? ' ' + nivel.barandas.tipo : '') })));
    }
    if (modo === 'silueta') {
      const vEd = verticesEd();
      const objetivo = editaCarp ? el('path', { d: caminoSilueta(vEd, X, Y), class: 'carpinteria editando' + (carSombra ? ' sombra-env' : '') }) : pathC;
      if (editaCarp) svg.appendChild(objetivo);
      // doble clic en un borde: vértice nuevo en el tramo más cercano
      objetivo.addEventListener('dblclick', ev => {
        const q = aMundo(ev as unknown as PointerEvent);
        const v = vEd;
        let mejor = 0, dMin = Infinity;
        v.forEach((a, i) => { const b2 = v[(i + 1) % v.length]; const dx = b2.x - a.x, dy = b2.y - a.y; const t = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / (dx * dx + dy * dy || 1))); const d = Math.hypot(a.x + t * dx - q.x, a.y + t * dy - q.y); if (d < dMin) { dMin = d; mejor = i; } });
        estado.cambiar(() => { const s2 = siluetaPropia(); s2[mejor] = { ...s2[mejor], b: 0 }; s2.splice(mejor + 1, 0, { x: aj(q.x), y: aj(q.y) }); });
      });
      const tactil = matchMedia('(pointer: coarse)').matches;
      // las losas que genera un loft no se editan a mano (se recalculan solas): sin manijas
      (!editaCarp && (loftDeNivel(estado.proyecto, iNivel) || (estado.proyecto.perfilTorre && iNivel < nivelBase(estado.proyecto, estado.proyecto.perfilTorre) && !estado.proyecto.niveles[iNivel]?.manual)) || (editaCarp && carGenerada && !esSecc) ? [] : vEd).forEach((v, i) => {
        // manija: un círculo visible y otro invisible más grande para agarrarlo (con el dedo, más grande todavía)
        const hnd = el('g', { class: 'manija-vertice', tabindex: 0 });
        hnd.appendChild(el('circle', { cx: X(v.x), cy: Y(v.y), r: tactil ? 16 : 9, class: 'vertice-zona' }));
        hnd.appendChild(el('circle', { cx: X(v.x), cy: Y(v.y), r: tactil ? 6 : 4, class: 'vertice' + (editaCarp ? ' vertice-carp' : '') }));
        hnd.appendChild(el('title', {}, `vértice ${i + 1}: x ${v.x.toFixed(2)} · y ${v.y.toFixed(2)}${v.b ? ` · arco (bulge ${v.b.toFixed(3)})` : ''} · arrastrar para mover, clic derecho para borrar`));
        hnd.addEventListener('pointerdown', ev => { ev.preventDefault(); ev.stopPropagation(); siluetaPropia(); arrastreV = i; vSel = i; umbral = { x: ev.clientX, y: ev.clientY }; try { svg.setPointerCapture(ev.pointerId); } catch { /* sintético */ } });
        hnd.addEventListener('contextmenu', ev => { ev.preventDefault(); if (vEd.length > 3) estado.cambiar(() => { siluetaPropia().splice(i, 1); }); });
        manijasSil.push(hnd);
      });
    }
    if (verAreas) {
      const a = areasDe(iN);
      const ga = el('g', { class: 'areas-inf' });
      // relleno por grupo (color y rayado); una tira por fila y por grupo, para que sea liviano
      const orden = ordenClaves(a), porId = new Map(p.muros.map(m => [m.id, m]));
      const claveDe = a.ids.map(id => claveArea(porId.get(id), id).k);
      const defsA = el('defs');
      const usados = new Set<string>();
      const patron = (k: string) => {
        const st = estiloArea(k, orden.get(k) ?? 0), id = `ar-${st.rayado}-${st.color.slice(1)}`;
        if (!usados.has(id)) {
          usados.add(id);
          const pt = el('pattern', { id, patternUnits: 'userSpaceOnUse', width: 8, height: 8, patternTransform: `scale(${1 / escala},${-1 / escala})${st.rayado === 'd45' ? ' rotate(45)' : st.rayado === 'd135' ? ' rotate(-45)' : st.rayado === 'v' ? ' rotate(90)' : ''}` });   // (en metros: se deshace la escala para que el rayado mida 8 px)
          pt.appendChild(el('rect', { width: 8, height: 8, fill: st.color, 'fill-opacity': 0.22 }));
          pt.appendChild(el('line', { x1: 0, y1: 0, x2: 0, y2: 8, stroke: st.color, 'stroke-width': 1.4, 'stroke-opacity': 0.55 }));
          defsA.appendChild(pt);
        }
        return `url(#${id})`;
      };
      // relleno liso por grupo (color y rayado): un camino por región que sigue los bordes entre áreas, recortado con
      // el contorno de la losa (areasContorno.ts)
      // (se arma en metros una sola vez por planta y se ubica con una transformación: el zoom no lo recalcula)
      const firmaDib = claveDe.join('|');
      if (!dibAreasCache || dibAreasCache.a !== a || dibAreasCache.firma !== firmaDib) dibAreasCache = { a, firma: firmaDib, d: dibujoAreas(a, claveDe) };
      const dib = dibAreasCache.d;
      const idRec = `rec-areas-${iN}`;
      const enMetros = el('g', { transform: `matrix(${escala},0,0,${-escala},${ox},${oy})` });
      if (dib.recorte) { const cp = el('clipPath', { id: idRec }); cp.appendChild(el('path', { d: dib.recorte, 'clip-rule': 'evenodd' })); defsA.appendChild(cp); }
      const relleno = el('g', { class: 'areas-relleno', ...(dib.recorte ? { 'clip-path': `url(#${idRec})` } : {}) });
      dib.regiones.forEach((d2, c) => relleno.appendChild(el('path', { d: d2, fill: patron(c) })));
      ga.appendChild(defsA);
      enMetros.appendChild(relleno);
      enMetros.appendChild(el('path', { d: dib.bordes, class: 'areas-borde', 'vector-effect': 'non-scaling-stroke', ...(dib.recorte ? { 'clip-path': `url(#${idRec})` } : {}) }));
      ga.appendChild(enMetros);
      a.ids.forEach(id => {
        const v = a.area[id];
        if (!v) return;
        // el rótulo va en el centro del área; si ahí pisa otro texto o un muro, se prueban lugares alrededor (al final)
        const c = a.centro[id];
        const mu0 = p.muros.find(o => o.id === id), mu = mu0?.gira ? muroEn(mu0, zN) : mu0;
        const cands: [number, number][] = [[c.x, c.y]];
        if (mu) {
          const { ax, ay } = huella(mu);
          for (const dd of [1.2, 2, 3]) cands.push([c.x, c.y + dd], [c.x, c.y - dd], [mu.x + ax / 2 + dd, mu.y], [mu.x - ax / 2 - dd, mu.y], [mu.x, mu.y + ay / 2 + dd * 0.7], [mu.x, mu.y - ay / 2 - dd * 0.7]);
        }
        const t = el('text', { x: X(c.x), y: Y(c.y) + 4, class: 'etiqueta areas-txt', 'text-anchor': 'middle' }, `${v.toFixed(1).replace('.', ',')} m²`);
        t.appendChild(el('title', {}, `${id === ID_EXO ? 'exoesqueleto' : id}: ${v.toFixed(2).replace('.', ',')} m² de losa`));
        t.dataset.cands = JSON.stringify(cands.map(([x, y]) => [X(x), Y(y) + 4]));
        ga.appendChild(t);
      });
      svg.appendChild(ga);
      armarPanelAreas(iN, a);
    } else panelAreas.hidden = true;
    svg.appendChild(el('line', { x1: X(0), y1: Y(-n), x2: X(0), y2: Y(n), class: 'eje' }));
    svg.appendChild(el('line', { x1: X(-n), y1: Y(0), x2: X(n), y2: Y(0), class: 'eje' }));
    // ejes de inercia y centro de rigidez (con los valores elegidos: planilla o guía/CIRSOC)
    const c0 = estado.calculo;
    const r = c0.valores;
    const xA = r?.rotA.J7, yB = r?.rotB.J7;
    // (con su nombre al tocarla o pasar el mouse: sola, una raya naranja sin rótulo no se entendía)
    const ejeCR = (l: SVGElement, d: 'A' | 'B', v: number) => { l.appendChild(el('title', {}, `Eje del centro de rigidez para el viento ${d} (${d === 'A' ? 'x' : 'y'} = ${v.toFixed(2).replace('.', ',')} m): la línea por la que pasa la resultante de la rigidez de las piezas. Si el viento no pasa por ella, la planta rota (rototraslación).`)); svg.appendChild(l); };
    if (xA !== undefined && isFinite(xA) && estado.dir === 'A') ejeCR(el('line', { x1: X(xA), y1: Y(-n), x2: X(xA), y2: Y(n), class: 'inercia' }), 'A', xA);
    if (yB !== undefined && isFinite(yB) && estado.dir === 'B') ejeCR(el('line', { x1: X(-n), y1: Y(yB), x2: X(n), y2: Y(yB), class: 'inercia' }), 'B', yB);
    if (xA !== undefined && yB !== undefined && isFinite(xA) && isFinite(yB)) {
      const cr = el('circle', { cx: X(xA), cy: Y(yB), r: 5, class: 'cr' });
      cr.appendChild(el('title', {}, `Centro de rigidez: x = ${xA.toFixed(2)} m, y = ${yB.toFixed(2)} m (cruce de los ejes de inercia)`));
      svg.appendChild(cr);
      svg.appendChild(el('text', { x: X(xA) + 7, y: Y(yB) - 7, class: 'etiqueta' }, 'CR'));
    }
    // viento
    const fl = el('g', { class: 'viento' });
    if (estado.dir === 'A') { fl.appendChild(el('line', { x1: X(0), y1: Y(-L / 2 - 4.5), x2: X(0), y2: Y(-L / 2 - 1.2), 'marker-end': 'url(#punta)' })); fl.appendChild(el('text', { x: X(0.6), y: Y(-L / 2 - 3.5) }, 'viento A')); }
    else { fl.appendChild(el('line', { x1: X(-B / 2 - 4.5), y1: Y(0), x2: X(-B / 2 - 1.2), y2: Y(0), 'marker-end': 'url(#punta)' })); fl.appendChild(el('text', { x: X(-B / 2 - 4.5), y: Y(2.4) }, 'viento B')); }   // arriba de la flecha, lejos de los rótulos de los muros
    const defs = el('defs');
    const mk = el('marker', { id: 'punta', viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto-start-reverse' });
    mk.appendChild(el('path', { d: 'M0,0 L10,5 L0,10 z', class: 'punta' }));
    defs.appendChild(mk);
    svg.appendChild(defs);
    svg.appendChild(fl);
    // vigas de los pórticos: una línea entre las dos columnas de cada grupo (va debajo de los muros)
    const porGrupo = new Map<string, typeof p.muros>();
    p.muros.filter(m => m.portico).forEach(m => { const k = m.grupo || m.piezaA || m.id; porGrupo.set(k, [...(porGrupo.get(k) ?? []), m]); });
    porGrupo.forEach(cs => { if (cs.length === 2) svg.appendChild(el('line', { x1: X(cs[0].x), y1: Y(cs[0].y), x2: X(cs[1].x), y2: Y(cs[1].y), class: 'viga-portico' })); });
    // huecos de la losa de este nivel (ascensores, escaleras): rayados con la cruz de un pleno
    (p.huecosLosa ?? []).forEach(hh => {
      if (!huecoEn(hh, zN) || hh.v.length < 3) return;
      const pts = hh.v.map(q => `${X(q.x)},${Y(q.y)}`).join(' ');
      const tA = tipoArtefacto(hh);
      const g = el('g', { class: `hueco-losa art-${tA}` + (hh.id === huecoSel ? ' sel' : '') });
      g.appendChild(el('polygon', { points: pts }));
      const cj = cajaHueco(hh), cx = hh.v.reduce((a, q) => a + q.x, 0) / hh.v.length, cy = hh.v.reduce((a, q) => a + q.y, 0) / hh.v.length;
      if (tA === 'ascensor') {
        // la cabina (metida 15 cm del pasadizo) con su cruz y la puerta, como en un plano
        const m = 0.15, c = { x0: cj.x0 + m, x1: cj.x1 - m, y0: cj.y0 + m, y1: cj.y1 - m };
        g.appendChild(el('rect', { x: X(c.x0), y: Y(c.y1), width: X(c.x1) - X(c.x0), height: Y(c.y0) - Y(c.y1), class: 'cabina' }));
        g.appendChild(el('line', { x1: X(c.x0), y1: Y(c.y0), x2: X(c.x1), y2: Y(c.y1) })); g.appendChild(el('line', { x1: X(c.x0), y1: Y(c.y1), x2: X(c.x1), y2: Y(c.y0) }));
      } else if (tA === 'pleno') {
        // rayado a 45°
        const L = Math.max(cj.x1 - cj.x0, cj.y1 - cj.y0), paso = Math.max(0.15, L / 8), cp = el('clipPath', { id: `cp-${hh.id}` }); cp.appendChild(el('polygon', { points: pts })); g.appendChild(cp);
        const rr = el('g', { 'clip-path': `url(#cp-${hh.id})` });
        for (let t = cj.x0 - (cj.y1 - cj.y0); t < cj.x1; t += paso) rr.appendChild(el('line', { x1: X(t), y1: Y(cj.y0), x2: X(t + (cj.y1 - cj.y0)), y2: Y(cj.y1) }));
        g.appendChild(rr);
      } else if (hh.v.length === 4) { g.appendChild(el('line', { x1: X(hh.v[0].x), y1: Y(hh.v[0].y), x2: X(hh.v[2].x), y2: Y(hh.v[2].y) })); g.appendChild(el('line', { x1: X(hh.v[1].x), y1: Y(hh.v[1].y), x2: X(hh.v[3].x), y2: Y(hh.v[3].y) })); }
      g.appendChild(el('text', { x: X(cx), y: Y(cy) - 6, class: 'etiqueta hueco-txt', 'text-anchor': 'middle' }, hh.nombre));
      if (hh.id === huecoSel && modo === 'calar' && hh.v.length === 4) hh.v.forEach(c => g.appendChild(el('rect', { x: X(c.x) - 4, y: Y(c.y) - 4, width: 8, height: 8, class: 'tirador-hueco' })));
      g.appendChild(el('title', {}, `${hh.nombre}: ${tA === 'ascensor' ? 'pasadizo del ascensor' : tA === 'pleno' ? 'pleno de instalaciones' : 'hueco de la losa'} (no hay losa: no carga a los muros)`));
      svg.appendChild(g);
    });
    entP?.dibujar(svg);
    if (modo === 'calar' && calQue === 'losa' && losaIni && cursorLosa) svg.appendChild(el('polygon', { points: rectanguloMinimo(losaIni, cursorLosa, ladoMinimo(huecoTipo)).map(q => `${X(q.x)},${Y(q.y)}`).join(' '), class: 'hueco-previa' }));
    // juntas entre los muros de este nivel: se dibujan unidos (debajo, el contorno de todos; arriba, el relleno sin borde)
    const msNivel = p.muros.filter(m => !muroOculto(p, m) && presenteEn(m, zN, zFund, zTop));
    // (las columnas no forman encuentros: pasan enteras y los muros terminan contra su cara)
    const juntasN = estado.juntasLimpias ? detectarJuntas(msNivel.filter(m => !esColumna(m))) : [];
    // quién pasa: el de las hojas J para el viento elegido (el ala, perpendicular al viento), salvo que se elija otro
    const limpias = estado.juntasLimpias ? huellasLimpias(msNivel, juntasN, p.juntas ?? {}, estado.dir) : new Map<string, { x: number; y: number }[][]>();
    // lo que todavía se pisa (puntas corridas, muros que atraviesan columnas): resuelto como en el cálculo (A): las
    // columnas enteras y cada muro contra la cara del que pasa; se dibujan así los muros que cambian
    if (verD) {
      // vista D: cada muro a escuadra; el espacio muerto (lo que el diseño ocupa y D no) rayado, debajo de los muros
      const res = aTope(msNivel, p.juntas ?? {}, estado.dir), esc = aEscuadra(msNivel);
      const gm = el('g', { class: 'sec-calculo vista-d' });
      if (!svg.querySelector('#sec-muerto')) {
        const defs = el('defs'), pt = el('pattern', { id: 'sec-muerto', patternUnits: 'userSpaceOnUse', width: 7, height: 7, patternTransform: 'rotate(45)' });
        pt.appendChild(el('rect', { width: 7, height: 7, class: 'sec-muerto-fondo' })); pt.appendChild(el('line', { x1: 0, y1: 0, x2: 0, y2: 7, class: 'sec-muerto-linea' }));
        defs.appendChild(pt); svg.appendChild(defs);
      }
      const an = (pg: { x: number; y: number }[]) => [pg.map(q => [q.x, q.y] as [number, number])];
      msNivel.forEach(m => {
        if (esColumna(m)) return;
        const d = esc.rects.get(m.id) ?? [];
        limpias.set(m.id, d);
        const disenio = (res.rects.get(m.id) ?? []).map(an);
        const muerto = disenio.length ? (d.length ? diferencia(disenio, ...d.map(an)) ?? [] : disenio) : [];
        muerto.forEach(pg => gm.appendChild(el('path', { d: pg.map(r => 'M' + r.map(([x, y]) => `${X(x).toFixed(1)},${Y(y).toFixed(1)}`).join('L') + 'Z').join(''), class: 'sec-muerto', 'fill-rule': 'evenodd' })));
      });
      svg.appendChild(gm);
    } else if (estado.juntasLimpias) {
      const res = aTope(msNivel, p.juntas ?? {}, estado.dir);
      msNivel.forEach(m => {
        const r = res.rects.get(m.id);
        if (!r || esColumna(m)) return;
        const a = r.reduce((q, pg) => q + Math.abs(pg.reduce((s2, u, i) => { const v = pg[(i + 1) % pg.length]; return s2 + u.x * v.y - v.x * u.y; }, 0)) / 2, 0);
        if (limpias.has(m.id) || Math.abs(a - areaMuro(m)) > 1e-5) limpias.set(m.id, r);
      });
    }
    const ptsPg = (pg: { x: number; y: number }[]) => pg.map(q => `${X(q.x).toFixed(1)},${Y(q.y).toFixed(1)}`).join(' ');
    if (limpias.size) {
      const gc = el('g', { class: 'juntas-contorno' });
      limpias.forEach(pgs => pgs.forEach(pg => gc.appendChild(el('polygon', { points: ptsPg(pg) }))));
      svg.appendChild(gc);
    }
    // piezas de varios muros (pedido del usuario, 04/12): un halo de color por pieza del viento elegido, debajo de los
    // muros, para distinguirlas de los grupos del dibujo (esos llevan recuadro). Colores que no son rojo ni azul.
    {
      const k = estado.dir === 'A' ? 'piezaA' : 'piezaB';
      const porPieza = new Map<string, Muro[]>();
      p.muros.forEach(m => { if (m[k] && !muroOculto(p, m) && presenteEn(m, zN, zFund, zTop)) porPieza.set(m[k], [...(porPieza.get(m[k]) ?? []), m]); });
      const gh = el('g', { class: 'halo-piezas' });
      const pad = Math.max(5, Math.min(12, escala * 0.25));
      porPieza.forEach((ms, nombre) => {
        if (ms.length < 2) return;
        let hsh = 0; for (const ch of nombre) hsh = (hsh * 31 + ch.charCodeAt(0)) >>> 0;
        const g1 = el('g', { class: `halo-pieza hp${hsh % 6}`, 'data-pieza': nombre });
        ms.forEach(m => rectangulos(m).forEach(r => g1.appendChild(el('rect', { x: X(r.x - r.ax / 2) - pad, y: Y(r.y + r.ay / 2) - pad, width: r.ax * escala + 2 * pad, height: r.ay * escala + 2 * pad, rx: pad }))));
        gh.appendChild(g1);
      });
      if (gh.childNodes.length) svg.appendChild(gh);
    }
    // muros
    const papeles = estado.calculo.asig?.papeles ?? {};
    const yaRotuladas = new Set<string>();
    const enMulti = (m: Muro) => estado.multi.m.includes(m.id) || estado.multi.g.some(g => dentroDe(p, m, g));
    // lo que no está en este nivel (atenuado) va debajo de lo que sí está, para no velarlo
    [...p.muros].sort((a, b) => Number(presenteEn(a, zN, zFund, zTop)) - Number(presenteEn(b, zN, zFund, zTop))).forEach(m => {
      if (muroOculto(p, m)) return;
      const papel = m.gira?.tramos.length ? 'gira con la losa' : papeles[m.id]?.[estado.dir] ?? 'sin pieza';
      const { ax: dx, ay: dy } = huella(m);
      const t = tipoDe(m);
      const esta = presenteEn(m, zN, zFund, zTop);
      const grupoSel = (!!m.grupo && p.muros.find(x => x.id === estado.seleccion)?.grupo === m.grupo) || (!!estado.grupoSel && estado.grupoSel !== estado.contexto && dentroDe(p, m, estado.grupoSel));
      const fueraCtx = !dentroDe(p, m, estado.contexto), bloq = muroBloqueado(p, m);
      const grupo = el('g', { 'data-muro': m.id, class: 'muro' + (estado.seleccion === m.id && !estado.grupoSel ? ' sel' : grupoSel || estado.seleccion === m.id ? ' sel-grupo' : '') + (m.llega ? '' : ' fuera') + (esta ? '' : ' ausente') + (fueraCtx ? ' fuera-ctx' : '') + (bloq ? ' bloqueado' : '') + (enMulti(m) ? ' multi' : '') + (conAviso.has(m.id) ? ' con-aviso' : ''), 'data-id': m.id, tabindex: 0 });
      const forma = el('g');
      papelesVistos.add(papel);
      if (limpias.has(m.id)) limpias.get(m.id)!.forEach(pg => forma.appendChild(el('polygon', { points: ptsPg(pg), fill: COLORES[papel], class: 'limpio' })));
      else if (t === 'perfil') {
        // arcos y Bézier exactos (curvas de SVG), no un polígono: el muro curvo se ve liso con cualquier zoom
        const pp = enPlanta(m), anillo = (vs: typeof pp.v) => caminoSilueta(vs, X, Y);
        forma.appendChild(el('path', { d: [pp.v, ...(pp.huecos ?? [])].map(anillo).join(' '), fill: COLORES[papel], 'fill-rule': 'evenodd', class: 'perfil' }));
      } else if (t === 'tubo-circ') {
        forma.appendChild(el('circle', { cx: X(m.x), cy: Y(m.y), r: (m.largo / 2) * escala, fill: COLORES[papel] }));
        if (dInterior(m) > 0) forma.appendChild(el('circle', { cx: X(m.x), cy: Y(m.y), r: (dInterior(m) / 2) * escala, class: 'hueco' }));
      } else rectangulos(m).forEach(r => forma.appendChild(el('rect', { x: X(r.x - r.ax / 2), y: Y(r.y + r.ay / 2), width: Math.max(2, r.ax * escala), height: Math.max(2, r.ay * escala), fill: COLORES[papel] })));
      grupo.appendChild(forma);
      // muro extendido: una raya de trazos donde está su nudo (lo que sigue de largo es la extensión)
      if ((m.extIni || m.extFin) && t === 'tabique') nudosMuro(m).forEach((q, k) => {
        if (!(k === 0 ? m.extIni : m.extFin)) return;
        const h = m.espesor / 2 + 0.05, [a, b] = m.dir === 'X' ? [{ x: q.x, y: q.y - h }, { x: q.x, y: q.y + h }] : [{ x: q.x - h, y: q.y }, { x: q.x + h, y: q.y }];
        grupo.appendChild(el('line', { x1: X(a.x), y1: Y(a.y), x2: X(b.x), y2: Y(b.y), class: 'nudo-ext' }));
      });
      const pieza = estado.dir === 'A' ? m.piezaA : m.piezaB;
      // etiqueta del lado de afuera (lejos del centro de la planta), para no tapar los muros del núcleo
      const izq = m.x < 0, abajo = m.y < 0;
      const vertical = t !== 'tabique' || m.dir === 'Y';
      const lx = vertical ? (izq ? X(m.x - dx / 2) - 4 : X(m.x + dx / 2) + 4) : X(m.x);
      const ly = vertical ? Y(m.y) + 4 : abajo ? Y(m.y - dy / 2) + 13 : Y(m.y + dy / 2) - 5;
      const ancla = vertical ? (izq ? 'end' : 'start') : 'middle';
      // con muchos muros, un solo rótulo por pieza (el del primer muro) para que la planta se pueda leer
      const muchos = p.muros.length > 24;
      const rot = !muchos ? `${m.id}${pieza ? ' · ' + pieza : ''}` : pieza && !yaRotuladas.has(pieza) ? pieza : '';
      if (pieza) yaRotuladas.add(pieza);
      if (rot && esta) grupo.appendChild(el('text', { x: lx, y: ly, class: 'etiqueta', 'text-anchor': ancla }, rot));
      grupo.appendChild(el('title', {}, `${m.id}${pieza ? ' · pieza ' + pieza : ''} · ${papel}${esta ? '' : ' · no está en este nivel'}`));
      grupo.addEventListener('pointerdown', ev => {
        if (modo !== 'mover' && !(modo === 'lazo' && enMultiM(m))) return;
        ev.preventDefault();
        const nodo = nodoAlTocar(estado.proyecto, m, estado.contexto);
        if (!nodo) { mensaje('Ese muro está fuera del grupo que estás editando: Esc o «Salir» para volver a la planta.'); return; }
        if (ev.shiftKey || ev.ctrlKey || ev.metaKey || estado.eligeVarios) { ev.stopPropagation(); alternarMulti(m); return; }
        if (!enMultiM(m) && (estado.multi.m.length || estado.multi.g.length)) estado.multi = { m: [], g: [] };   // tocar otra cosa suelta la selección (como en CAD)
        if (muroBloqueado(estado.proyecto, m)) { const g = ancestros(estado.proyecto, m.gd).find(x => x.bloq); mensaje(`${m.id} está en «${g?.nombre ?? 'un grupo'}», que está bloqueado 🔒: desbloquealo en el Esquema para moverlo o editarlo.`); estado.grupoSel = g?.id ?? null; estado.avisarPanel(); return; }
        ultimoEspesor = m.espesor;
        const fijoG = muroFijo(estado.proyecto, m);
        const ahoraG = performance.now();
        if (nodo.t === 'g' && ultimoToque && ultimoToque.id === m.id && ahoraG - ultimoToque.t < 450) {
          // doble clic en un grupo: se entra a editarlo
          ultimoToque = null; estado.contexto = nodo.id; estado.grupoSel = null; estado.seleccion = m.id;
          mensaje(`Editando «${grupoPorId(estado.proyecto, nodo.id)?.nombre}»: el resto queda atenuado. Esc o «Salir» para volver.`);
          estado.avisarPanel(); return;
        }
        estado.grupoSel = nodo.t === 'g' ? nodo.id : null;
        // doble clic propio (la planta se redibuja entre los dos clics y el navegador no lo cuenta): abre las medidas de la pieza
        const ahora = performance.now();
        if (ultimoToque && ultimoToque.id === m.id && ahora - ultimoToque.t < 450) { ultimoToque = null; abrirMedidas(m); return; }
        ultimoToque = { id: m.id, t: ahora };
        estado.seleccion = m.id;
        // un clic elige (como en ArchiCAD): el muro queda en el conjunto de selección («1 elegido»); Mayús + clic suma o saca
        if (nodo.t === 'm' && !enMultiM(m)) estado.multi = { m: [m.id], g: [] };
        const q = aMundo(ev);
        // cerca de una esquina (o de otro nodo) del elemento: se agarra desde ese nodo, con imán a los nodos de los demás
        const nd = nodosDe(m).map(n => ({ n, d: Math.hypot(n.x - q.x, n.y - q.y) * escala })).sort((a, b) => a.d - b.d || (a.n.t === 'esquina' ? -1 : 1))[0];
        if (nd && nd.d <= 10 && nd.n.t !== 'centro' && !fijoG) {
          const ids = compas(m);
          umbral = { x: ev.clientX, y: ev.clientY };
          arrastreNodo = { p: { x: nd.n.x, y: nd.n.y }, orig: estado.proyecto.muros.filter(o => ids.includes(o.id)).map(o => ({ id: o.id, x: o.x, y: o.y })) };
          refNodo = nodosDe(m).findIndex(o => o.x === nd.n.x && o.y === nd.n.y); clavePrec = '';
          try { svg.setPointerCapture(ev.pointerId); } catch { /* sintético */ }
          estado.cambiar();
          return;
        }
        // fijo en su lugar 📌: se elige (y se entra con doble clic) pero no se arrastra
        if (fijoG) { mensaje(`${m.id} está en «${fijoG.nombre}», fijo en su lugar 📌: no se mueve. Soltalo en el Esquema para moverlo.`); estado.avisarSeleccion(); return; }
        umbral = { x: ev.clientX, y: ev.clientY };
        const compasSel = compas(m);
        arrastre = { id: m.id, x0: m.x, y0: m.y, mx: q.x, my: q.y, otros: estado.proyecto.muros.filter(o => o.id !== m.id && compasSel.includes(o.id)).map(o => ({ id: o.id, x: o.x, y: o.y })) };
        try { svg.setPointerCapture(ev.pointerId); } catch { /* puntero sintético: se arrastra igual */ }
        estado.cambiar();
      });
      svg.appendChild(grupo);
    });
    gir.dibujar(svg, zN, X, Y);
    // caja del grupo elegido y de los elegidos para agrupar
    const caja = (ms: Muro[], cls: string, rot: string) => {
      if (!ms.length) return;
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      ms.forEach(w => { const k = cajaMuro(w); x0 = Math.min(x0, k.x0); x1 = Math.max(x1, k.x1); y0 = Math.min(y0, k.y0); y1 = Math.max(y1, k.y1); });
      const pad = 6;
      svg.appendChild(el('rect', { x: X(x0) - pad, y: Y(y1) - pad, width: (x1 - x0) * escala + 2 * pad, height: (y1 - y0) * escala + 2 * pad, class: cls }));
      if (rot) svg.appendChild(el('text', { x: X(x0) - pad, y: Y(y1) - pad - 4, class: `${cls}-rot` }, rot));
    };
    if (verZona) {
      const zs = zonaComun(p), g = el('g', { class: 'zona-comun' });
      zs.forEach(z => g.append(el('polygon', { points: z.map(q => `${X(q.x).toFixed(1)},${Y(q.y).toFixed(1)}`).join(' ') })));
      const z0 = zs[0]; if (z0) { const k = z0.reduce((a, q) => (q.y < a.y ? q : a), z0[0]); g.append(el('text', { x: X(k.x), y: Y(k.y) + 15, 'text-anchor': 'middle' }, 'zona común a todos los pisos')); }
      svg.insertBefore(g, svg.querySelector('g.muro') ?? null);
    }
    if (estado.contexto) { const g = grupoPorId(p, estado.contexto); caja(murosDe(p, estado.contexto), 'caja-ctx', ''); void g; }
    if (estado.grupoSel && estado.grupoSel !== estado.contexto) {
      const g = grupoPorId(p, estado.grupoSel);
      if (g) caja(murosDe(p, g.id).filter(w => !muroOculto(p, w)), 'caja-grupo' + (g.comp ? ' comp' : '') + (g.bloq ? ' bloq' : ''), `${g.bloq ? '🔒 ' : ''}${g.nombre}${g.comp ? ' · componente' : ''}`);
    }
    estado.multi.g.forEach(id => caja(murosDe(p, id), 'caja-multi', ''));
    gui.capa({ X, Y, escala }); tan.capa({ X, Y, escala });
    col.capa({ X, Y, escala });
    edc.capa({ X, Y, escala });
    cur.capa({ X, Y, escala }); fon.capa({ X, Y, escala });
    if (modo === 'silueta' && !editaCarp) {
      // lado elegido para un saliente (resaltado) y el contorno que se dibuja a mano
      const lados = ladosLosa(pl.silueta), w = antihorario(pl.silueta);
      // vista previa (fantasma): la forma elegida o el contorno con el balcón o el retiro, antes de aplicarlos
      if (!trazo && dc.previa) {
        const v = dc.previa === 'forma' ? formaLosa(dc.forma, dc.med) : salienteEnLado(pl.silueta, dc.lado, dc.ancho, (dc.previa === 'meter' ? -1 : 1) * Math.abs(dc.prof), dc.centro);
        if (!('error' in v)) {
          const ps = puntosSilueta(v, 6), c = cajaSilueta(v);
          const g = el('g', { class: 'previa-losa' });
          g.append(el('polygon', { points: ps.map(q => `${X(q.x).toFixed(1)},${Y(q.y).toFixed(1)}`).join(' ') }));
          const t = el('text', { x: X(c.cx), y: Y(c.cy + c.L / 2) - 8, 'text-anchor': 'middle' });
          t.textContent = `vista previa · ${c.B.toFixed(2).replace('.', ',')} × ${c.L.toFixed(2).replace('.', ',')} m · ${areaSilueta(v).toFixed(1).replace('.', ',')} m²`;
          g.append(t);
          svg.append(g);
        }
      }
      if (!trazo && lados[dc.lado] && (dc.abierto ?? true)) {
        const a = w[dc.lado], b2 = w[(dc.lado + 1) % w.length];
        // (un lado curvo se marca por su arco, no por la cuerda: si no, cruza la losa en diagonal)
        const pl = puntosSilueta([a, { x: b2.x, y: b2.y }], 4);
        svg.append(el('polyline', { points: pl.map(q => `${X(q.x).toFixed(1)},${Y(q.y).toFixed(1)}`).join(' '), class: 'lado-saliente' }));
      }
      if (fs.activa && fs.c) {
        const v0 = formaLosa(fs.forma, fs.med);
        if (!('error' in v0)) {
          const v = ubicarForma(v0, fs.c, fs.giro), r = combinarFormas(pl.silueta, v, fs.op), g = el('g', { class: 'previa-losa forma-op ' + fs.op });
          const pts = (q: Punto[]) => q.map(z => `${X(z.x).toFixed(1)},${Y(z.y).toFixed(1)}`).join(' ');
          if (!('error' in r)) g.append(el('polygon', { points: pts(puntosSilueta(r.v, 6)), class: 'resultado' }));
          g.append(el('polygon', { points: pts(puntosSilueta(v, 6)), class: 'error' in r ? 'no-va' : '' }));
          const c = cajaSilueta(v); g.append(el('text', { x: X(c.cx), y: Y(c.cy + c.L / 2) - 8, 'text-anchor': 'middle' }, 'error' in r ? 'acá no cambia nada' : `quedan ${r.despues.toFixed(1).replace('.', ',')} m² (${r.despues > r.antes ? '+' : '−'}${Math.abs(r.despues - r.antes).toFixed(1).replace('.', ',')})`));
          svg.append(g);
        }
      }
      if (trazo) {
        const g = el('g', { class: 'trazo-losa' });
        const pts = [...trazo, ...(trazoCursor ? [trazoCursor] : [])];
        if (pts.length >= 2) g.append(el('polyline', { points: pts.map(q => `${X(q.x).toFixed(1)},${Y(q.y).toFixed(1)}`).join(' ') }));
        if (trazo.length >= 3 && trazoCursor) g.append(el('line', { x1: X(trazoCursor.x), y1: Y(trazoCursor.y), x2: X(trazo[0].x), y2: Y(trazo[0].y), class: 'cierre' }));
        trazo.forEach((q, k) => g.append(el('circle', { cx: X(q.x), cy: Y(q.y), r: k === 0 ? 7 : 4, class: k === 0 ? 'primero' : '' })));
        if (trazoCursor && trazo.length) { const u = trazo[trazo.length - 1], t = el('text', { x: X(trazoCursor.x) + 10, y: Y(trazoCursor.y) - 10, class: 'medida-trazo' }); t.textContent = `${Math.hypot(trazoCursor.x - u.x, trazoCursor.y - u.y).toFixed(2).replace('.', ',')} m${ultimoIman ? ` · ${ultimoIman}` : ''}`; g.append(t); }
        else if (trazoCursor && ultimoIman) { const t = el('text', { x: X(trazoCursor.x) + 10, y: Y(trazoCursor.y) - 10, class: 'medida-trazo' }); t.textContent = ultimoIman; g.append(t); }
        if (trazoCursor && imanTg && trazo.length) g.append(marcaIman(el, imanTg, trazo[trazo.length - 1], { X, Y }));
        if (trazoCursor) guiasIman.forEach(gi => { g.append(el('line', { x1: X(gi.de.x), y1: Y(gi.de.y), x2: X(gi.a.x), y2: Y(gi.a.y), class: 'guia-inferencia' }), el('circle', { cx: X(gi.de.x), cy: Y(gi.de.y), r: 3, class: 'guia-inferencia-punto' })); });
        svg.append(g);
      }
    }
    if (lazo && lazo.pts.length > 1) {
      const pol = opLazo.forma === 'rect' ? rectPol(lazo.pts[0], lazo.pts[1]) : lazo.pts;
      const crit = opLazo.forma === 'rect' && opLazo.criterio === 'auto' ? (lazo.pts[1].x >= lazo.pts[0].x ? 'entero' : 'tocando') : opLazo.criterio;
      svg.appendChild(el('polygon', { points: pol.map(q => `${X(q.x)},${Y(q.y)}`).join(' '), class: `lazo-traza ${lazo.op} crit-${crit}` }));
    }
    barraLazo.hidden = modo !== 'lazo';
    barraDib.hidden = modo !== 'dibujar' || distribucion() === 'C';
    if (modo === 'dibujar' && document.activeElement !== iEsp) iEsp.value = String(ultimoEspesor).replace('.', ',');
    const nSel = estado.multi.m.length + estado.multi.g.length;
    barraSel.hidden = !nSel;
    const gB = !nSel && estado.grupoSel && estado.grupoSel !== estado.contexto ? grupoPorId(p, estado.grupoSel) : undefined;
    barraGrupo.hidden = !gB || modo !== 'mover';
    bDesagSel.hidden = !estado.multi.g.length;
    bDesagTodo.hidden = !gB || subgrupos(p, gB.id).length < 2;
    if (gB) { nombreGrupo.textContent = `${gB.bloq ? '🔒 ' : ''}${gB.nombre}${gB.comp ? ' ◆' : ''}`; barraGrupo.querySelectorAll('button').forEach(b => { (b as HTMLButtonElement).disabled = !!gB.bloq && b.textContent !== 'Duplicar' && b.textContent !== 'Copia vinculada'; }); }
    if (nSel) ponerBotonFuera(bFueraSel, false);
    if (gB) ponerBotonFuera(bFueraGrupo, true);
    if (nSel) { const g = estado.multi.g.length; cuentaSel.textContent = `${nSel} elegido${nSel > 1 ? 's' : ''}${g ? ` (${g} grupo${g > 1 ? 's' : ''})` : ''}`; armarListaSel(); } else listaSel.hidden = true;
    barraCtx.hidden = !estado.contexto;
    if (estado.contexto) {
      const cad = ancestros(p, estado.contexto).reverse();
      barraCtx.replaceChildren(...[document.createTextNode('Editando: '), ...cad.flatMap((g, i) => { const b = document.createElement('b'); b.textContent = g.nombre; return i ? [document.createTextNode(' › '), b] : [b]; }), desagCtx, salirCtx]);
    }
    calib.forEach(q => svg.appendChild(el('circle', { cx: X(q.x), cy: Y(q.y), r: 4, class: 'iman extremo' })));
    // nodos del elemento elegido (modo mover): se arrastran para ubicarlo con precisión
    // nodos del elegido y del que tiene el mouse encima: se arrastran desde ahí (esquinas, medios, centro)
    const elegidoSel = modo === 'mover' ? p.muros.find(m => m.id === estado.seleccion && !muroBloqueado(p, m) && !muroOculto(p, m) && dentroDe(p, m, estado.contexto)) : undefined;
    const enHover = modo === 'mover' && !arrastre && !arrastreNodo && !arrPunta && hoverId && hoverId !== estado.seleccion ? p.muros.find(m => m.id === hoverId && !muroBloqueado(p, m) && !muroOculto(p, m) && dentroDe(p, m, estado.contexto)) : undefined;
    [elegidoSel, enHover].forEach((elegido, k) => {
      if (!elegido || !presenteEn(elegido, zN, zFund, zTop)) return;
      const gg = el('g', { class: 'nodos' + (k ? ' nodos-hover' : '') });
      const lista = nodosDe(elegido);
      // en muros finos las esquinas y los medios de los lados cortos quedan pegados: se dibuja uno solo
      // (primero el centro, después las esquinas, después los medios)
      const puestos: [number, number][] = [];
      const prio = { centro: 0, esquina: 1, medio: 2 } as const;
      const visibles = new Set(lista.map((nd, i) => ({ nd, i })).sort((u, v) => prio[u.nd.t] - prio[v.nd.t]).filter(({ nd }) => {
        const x = X(nd.x), y = Y(nd.y), esRef = !k && refNodo >= 0 ? nd === lista[refNodo] : false;
        if (!esRef && puestos.some(([a, b]) => Math.hypot(a - x, b - y) < 5)) return false;
        puestos.push([x, y]); return true;
      }).map(o => o.nd));
      lista.forEach(ndDibujado => {
        if (!visibles.has(ndDibujado)) return;
        const nd = ndDibujado;
        const x = X(nd.x), y = Y(nd.y);
        const esRef = !k && (refNodo >= 0 ? nd === lista[refNodo] : nd.t === 'centro');
        // marca chica (no tapa el muro) y un círculo invisible más grande para agarrarla fácil
        const forma = el('g', { class: `nodo nodo-${nd.t}` });
        forma.appendChild(el('circle', { cx: x, cy: y, r: tolPx() + 2, class: 'hit' }));
        forma.appendChild(nd.t === 'esquina' ? el('rect', { x: x - 1.8, y: y - 1.8, width: 3.6, height: 3.6 })
          : nd.t === 'medio' ? el('polygon', { points: `${x},${y - 2.5} ${x - 2.2},${y + 1.8} ${x + 2.2},${y + 1.8}` })
            : el('polygon', { points: `${x},${y - 3} ${x + 3},${y} ${x},${y + 3} ${x - 3},${y}`, class: 'centro' }));
        forma.appendChild(el('title', {}, `Arrastrar desde ${nd.t === 'esquina' ? 'esta esquina' : nd.t === 'medio' ? 'el medio de este lado' : 'el centro'}: se pega a los nodos del plano o de otros muros${elegido.grupo ? ' (mueve el grupo entero)' : ''}`));
        forma.addEventListener('pointerdown', e0 => {
          const ev = e0 as PointerEvent;
          ev.preventDefault(); ev.stopPropagation();
          // Mayús + clic sobre los nodos del elegido también suma o saca de la selección (como sobre el muro)
          if (ev.shiftKey || ev.ctrlKey || ev.metaKey || estado.eligeVarios) { alternarMulti(elegido); return; }
          // en muros finos los círculos de agarre se superponen: vale el nodo visible más cercano al puntero
          const qq = aMundo(ev);
          const nd = [...visibles].sort((u, v) => Math.hypot(u.x - qq.x, u.y - qq.y) - Math.hypot(v.x - qq.x, v.y - qq.y))[0] ?? ndDibujado;
          // el segundo clic de un doble clic suele caer en un nodo del elemento recién elegido
          const ahora = performance.now();
          if (ultimoToque && ultimoToque.id === elegido.id && ahora - ultimoToque.t < 450) {
            ultimoToque = null;
            const nodo = nodoAlTocar(estado.proyecto, elegido, estado.contexto);
            if (nodo?.t === 'g') { estado.contexto = nodo.id; estado.grupoSel = null; mensaje(`Editando «${grupoPorId(estado.proyecto, nodo.id)?.nombre}»: el resto queda atenuado. Esc o «Salir» para volver.`); estado.avisarPanel(); return; }
            abrirMedidas(elegido); return;
          }
          ultimoToque = { id: elegido.id, t: ahora };
          if (k) { estado.seleccion = elegido.id; hoverId = null; }
          refNodo = nodosDe(elegido).findIndex(o => o.x === nd.x && o.y === nd.y); clavePrec = '';
          if (muroBloqueado(p, elegido)) return;
          const ids = compas(elegido);
          umbral = { x: ev.clientX, y: ev.clientY };
          arrastreNodo = { p: { x: nd.x, y: nd.y }, orig: p.muros.filter(o => ids.includes(o.id)).map(o => ({ id: o.id, x: o.x, y: o.y })) };
          try { svg.setPointerCapture(ev.pointerId); } catch { /* sintético */ }
        });
        if (esRef) forma.classList.add('ref');
        gg.appendChild(forma);
      });
      // las puntas de un muro: se estira o se acorta desde ahí (el resto de los nodos lo mueven)
      puntasDe(elegido).forEach(k2 => {
        const q = puntaDe(elegido, k2), v = elegido.dir === 'Y', x = X(q.x), y = Y(q.y), g2 = el('g', { class: `nodo punta-muro${v ? ' vert' : ''}`, 'data-punta': k2 });
        g2.appendChild(el('circle', { cx: x, cy: y, r: tolPx() + 1, class: 'hit' }));
        g2.appendChild(el('rect', v ? { x: x - 6, y: y - 3, width: 12, height: 6, rx: 3 } : { x: x - 3, y: y - 6, width: 6, height: 12, rx: 3 }));
        g2.appendChild(el('title', {}, 'Arrastrar: estira o acorta el muro desde esta punta (la otra queda en su lugar; con Mayúsculas, las dos por igual)'));
        g2.addEventListener('pointerdown', e0 => {
          const ev = e0 as PointerEvent; if (ev.button !== 0) return;
          if (ev.shiftKey || ev.ctrlKey || ev.metaKey || estado.eligeVarios) return;
          const ahora = performance.now();
          if (ultimoToque && ultimoToque.id === elegido.id && ahora - ultimoToque.t < 450) return;   // el segundo toque de un doble clic: lo atiende el muro
          ev.preventDefault(); ev.stopPropagation(); ultimoToque = { id: elegido.id, t: ahora };
          if (k) { estado.seleccion = elegido.id; estado.grupoSel = null; hoverId = null; estado.avisarPanel(); }
          umbral = { x: ev.clientX, y: ev.clientY };
          arrPunta = { id: elegido.id, k: k2, m0: structuredClone(elegido), q0: q, movio: false };
          try { svg.setPointerCapture(ev.pointerId); } catch { /* sintético */ }
        });
        gg.appendChild(g2);
      });
      svg.appendChild(gg);
    });
    if (arrPunta?.movio) {
      const w = p.muros.find(x => x.id === arrPunta!.id);
      if (w) { const q = puntaDe(w, arrPunta.k), v = w.dir === 'Y', d = w.largo - arrPunta.m0.largo; svg.appendChild(el('text', { x: X(q.x) + 14, y: Y(q.y) + (v ? (arrPunta.k ? -14 : 22) : -14), class: 'etiqueta largo-punta' }, `${fm(w.largo)} m (${d >= 0 ? '+' : '−'}${fm(Math.abs(d))})`)); }
    }
    man?.capa({ X, Y, escala });
    armarPanelPrec();
    dist?.pedir();
    if (medGrupo) { panelPrec.hidden = true; if (!panelMed.contains(document.activeElement)) armarPanelMed(); }
    // aberturas (puertas y ventanas) de los elementos enteros: el hueco marcado sobre el elemento, que se sigue viendo completo
    p.muros.forEach(m => {
      if (!m.aberturas?.length || !presenteEn(m, zN, zFund, zTop) || muroOculto(p, m)) return;
      m.aberturas.forEach(a => marcasAbertura(m, a).forEach(pg => {
        svg.appendChild(el('polygon', { points: pg.map(q => `${X(q.x)},${Y(q.y)}`).join(' '), class: `abertura ${a.desde > 1e-6 ? 'ventana' : 'puerta'}` }));
      }));
    });
    // en «Calar»: la abertura elegida, con sus cotas, y el vano elegido
    if (modo === 'calar') {
      const w = abSel && p.muros.find(x => x.id === abSel!.id), a = w && w.aberturas?.[abSel!.i];
      if (w && a) {
        marcasAbertura(w, a).forEach(pg => svg.appendChild(el('polygon', { points: pg.map(q => `${X(q.x)},${Y(q.y)}`).join(' '), class: 'abertura-sel' })));
        const k = caraAbertura(w, a); if (!k && tipoDe(w) === 'perfil') svg.appendChild(dibCotasCurva(X, Y, w, a)); if (k) svg.appendChild(dibCotasCara(X, Y, escala, k, a.s - a.ancho / 2, a.s + a.ancho / 2, 'sel', [...refsGuia(k), ...refsCalados(w, a.cara, abSel!.i)]));
      }
      const vm = vanoSel && p.muros.find(x => x.id === vanoSel), vo = vm && vm.vano && p.muros.find(x => x.id === vm.vano!.con);
      if (vm && vo) {
        const s0 = (vm.dir === 'X' ? vm.x : vm.y) - vm.largo / 2, s1 = (vo.dir === 'X' ? vo.x : vo.y) + vo.largo / 2, c = (s0 + s1) / 2;
        const k: Cara = { o: vm.dir === 'X' ? { x: c, y: vm.y } : { x: vm.x, y: c }, u: vm.dir === 'X' ? { x: 1, y: 0 } : { x: 0, y: 1 }, n: vm.dir === 'X' ? { x: 0, y: 1 } : { x: -1, y: 0 }, L: s1 - s0, e: vm.espesor };
        const g0 = vm.largo - (s1 - s0) / 2, g1 = g0 + vm.vano!.ancho;
        const P = (t: number, d: number) => ({ x: k.o.x + k.u.x * t + k.n.x * d, y: k.o.y + k.u.y * t + k.n.y * d });
        const pg = [P(g0, -k.e / 2 - 0.05), P(g1, -k.e / 2 - 0.05), P(g1, k.e / 2 + 0.05), P(g0, k.e / 2 + 0.05)];
        svg.appendChild(el('polygon', { points: pg.map(q => `${X(q.x)},${Y(q.y)}`).join(' '), class: 'abertura-sel' }));
        svg.appendChild(dibCotasCara(X, Y, escala, k, g0, g1, 'sel', refsGuia(k)));
      }
    }
    // vanos calados: el dintel (puertas) en trazos entre los dos tramos
    p.muros.forEach(m => {
      if (!m.vano || !presenteEn(m, zN, zFund, zTop)) return;
      const o = p.muros.find(x => x.id === m.vano!.con);
      if (!o) return;
      const fin = (w: Muro, lado: 1 | -1) => (w.dir === 'X' ? { x: w.x + lado * w.largo / 2, y: w.y } : { x: w.x, y: w.y + lado * w.largo / 2 });
      const a = fin(m, 1), b = fin(o, -1);
      const cl = m.vano.tipo === 'dintel' ? 'dintel' : 'hueco-vano';
      svg.appendChild(el('line', { x1: X(a.x), y1: Y(a.y), x2: X(b.x), y2: Y(b.y), class: cl }));
    });
    if (modo === 'calar' && previaCalar && calTipo !== 'hueco') {
      const w = p.muros.find(x => x.id === previaCalar!.id);
      const ab = w ? aberturaEn(w, previaCalar.q) : null;
      if (w && ab) {
        const ok = !problemaAbertura({ ...w, aberturas: [...(w.aberturas ?? []), ab] }, ab, entrepisoMin(w));
        marcasAbertura(w, ab).forEach(pg => svg.appendChild(el('polygon', { points: pg.map(q => `${X(q.x)},${Y(q.y)}`).join(' '), class: `previa-vano${ok ? '' : ' no-entra'}` })));
        const k = caraAbertura(w, ab); if (!k && tipoDe(w) === 'perfil') svg.appendChild(dibCotasCurva(X, Y, w, ab)); if (k) svg.appendChild(dibCotasCara(X, Y, escala, k, ab.s - ab.ancho / 2, ab.s + ab.ancho / 2, 'previa', [...refsGuia(k), ...refsCalados(w, ab.cara)]));
      }
    } else if (modo === 'calar' && previaCalar) {
      const w = p.muros.find(x => x.id === previaCalar!.id);
      if (w && tipoDe(w) !== 'tubo-circ' && tipoDe(w) !== 'perfil') {
        // dónde quedaría el vano (en un núcleo, sobre la cara más cercana), con el imán de las guías
        const { c, kc, sc, cen, ok, refs } = huecoPrevio(w, previaCalar.q);
        const ax = c.dir === 'X' ? calAncho : c.espesor + 0.1, ay = c.dir === 'X' ? c.espesor + 0.1 : calAncho;
        const cx = c.dir === 'X' ? cen : c.x, cy = c.dir === 'Y' ? cen : c.y;
        svg.appendChild(el('rect', { x: X(cx - ax / 2), y: Y(cy + ay / 2), width: Math.max(2, ax * escala), height: Math.max(2, ay * escala), class: `previa-vano${ok ? '' : ' no-entra'}` }));
        if (ok) svg.appendChild(dibCotasCara(X, Y, escala, kc, cen - sc - calAncho / 2, cen - sc + calAncho / 2, 'previa', refs));
      }
    }
    // pieza tipo: vista previa donde se va a insertar
    if (modo === 'insertar' && cursor) {
      const pr = el('g', { class: 'previa' });
      piezaTipo(insTipo, insMed, cursor.x, cursor.y, new Set()).forEach(m => {
        // (el tubo es una corona, no un disco; la columna poligonal, su contorno)
        if (tipoDe(m) === 'tubo-circ') {
          const cir = (d: number) => { const q = (d / 2) * escala; return q > 0 ? `M${X(m.x) - q},${Y(m.y)}a${q},${q} 0 1,0 ${2 * q},0a${q},${q} 0 1,0 ${-2 * q},0Z` : ''; };
          pr.appendChild(el('path', { d: cir(m.largo) + cir(dInterior(m)), 'fill-rule': 'evenodd', class: 'cuerpo' }));
        } else if (tipoDe(m) === 'perfil' && m.perfil) pr.appendChild(el('polygon', { points: m.perfil.v.map(v => `${X(m.x + v.x)},${Y(m.y + v.y)}`).join(' '), class: 'cuerpo' }));
        else rectangulos(m).forEach(r => pr.appendChild(el('rect', { x: X(r.x - r.ax / 2), y: Y(r.y + r.ay / 2), width: Math.max(2, r.ax * escala), height: Math.max(2, r.ay * escala) })));
      });
      svg.appendChild(pr);
    }
    // muro en dibujo: vista previa con su largo y el imán
    if (modo === 'dibujar' && cursor) {
      const pr = el('g', { class: 'previa' });
      if (inicio && !orto && esDiagonal(inicio, finLibre(inicio, cursor))) {
        const fb = finLibre(inicio, cursor), off = corrimientoRef(inicio, fb, ultimoEspesor), pol = rectLibre(inicio, fb, ultimoEspesor).map(q => ({ x: q.x + off.x, y: q.y + off.y }));
        pr.appendChild(el('polygon', { points: pol.map(q => `${X(q.x)},${Y(q.y)}`).join(' ') }));
        pr.appendChild(el('line', { x1: X(inicio.x), y1: Y(inicio.y), x2: X(fb.x), y2: Y(fb.y), class: 'linea-ref' }));
        const L = Math.hypot(fb.x - inicio.x, fb.y - inicio.y), ang = ((Math.atan2(fb.y - inicio.y, fb.x - inicio.x) * 180) / Math.PI + 360) % 360;
        pr.appendChild(el('text', { x: X((inicio.x + fb.x) / 2) + 10, y: Y((inicio.y + fb.y) / 2) - 8, class: 'etiqueta' }, largoTipeado ? `${largoTipeado}▌ m` : `${L.toFixed(2).replace('.', ',')} m · ${ang.toFixed(0)}°`));
        pr.appendChild(el('circle', { cx: X(inicio.x), cy: Y(inicio.y), r: 4, class: 'iman' }));
      } else if (inicio) {
        const t = muroDesdeTramo(inicio, cursor, ultimoEspesor);
        if (t) {
          const ax = t.dir === 'X' ? t.largo : t.espesor, ay = t.dir === 'X' ? t.espesor : t.largo;
          const fin0 = t.dir === 'X' ? { x: t.x + (cursor.x >= inicio.x ? 1 : -1) * t.largo / 2, y: t.y } : { x: t.x, y: t.y + (cursor.y >= inicio.y ? 1 : -1) * t.largo / 2 };
          const off = corrimientoRef(inicio, fin0, ultimoEspesor);
          pr.appendChild(el('rect', { x: X(t.x + off.x - ax / 2), y: Y(t.y + off.y + ay / 2), width: Math.max(2, ax * escala), height: Math.max(2, ay * escala) }));
          pr.appendChild(el('line', { x1: X(inicio.x), y1: Y(t.dir === 'X' ? t.y : inicio.y), x2: X(t.dir === 'X' ? fin0.x : t.x), y2: Y(fin0.y), class: 'linea-ref' }));
          pr.appendChild(el('text', { x: X(t.x) + (t.dir === 'Y' ? 8 : 0), y: Y(t.y) + (t.dir === 'X' ? -8 : 4), class: 'etiqueta', 'text-anchor': t.dir === 'X' ? 'middle' : 'start' }, largoTipeado ? `${largoTipeado}▌ m` : `${t.largo.toFixed(2).replace('.', ',')} m`));
        }
        pr.appendChild(el('circle', { cx: X(inicio.x), cy: Y(inicio.y), r: 4, class: 'iman' }));
      }
      pr.appendChild(el('circle', { cx: X(cursor.x), cy: Y(cursor.y), r: iman === 'grilla' ? 2 : 3.5, class: `iman ${iman}` }));
      if (anillo.nodo) dibujarAnillo(pr, X(anillo.nodo.p.x), Y(anillo.nodo.p.y));
      guiasIman.forEach(g => { pr.appendChild(el('line', { x1: X(g.de.x), y1: Y(g.de.y), x2: X(g.a.x), y2: Y(g.a.y), class: 'guia-inferencia' })); pr.appendChild(el('circle', { cx: X(g.de.x), cy: Y(g.de.y), r: 3, class: 'guia-inferencia-punto' })); });
      if (imanTg && inicio) pr.appendChild(marcaIman(el, imanTg, inicio, { X, Y }));
      // el rótulo, del lado del cursor donde entra (cerca del borde derecho, a la izquierda)
      if (ultimoIman && ultimoIman !== 'grilla') { const izq = X(cursor.x) + 10 + ultimoIman.length * 6.6 > (svg.clientWidth || 600) - 8; pr.appendChild(el('text', { x: X(cursor.x) + (izq ? -10 : 10), y: Y(cursor.y) - 10, class: 'etiqueta iman-txt', 'text-anchor': izq ? 'end' : 'start' }, ultimoIman)); }
      svg.appendChild(pr);
    }
    // línea de referencia de los muros elegidos que se dibujaron por una cara (como ArchiCAD: se ve al elegirlos)
    {
      const ids = new Set([estado.seleccion, ...estado.multi.m].filter(Boolean) as string[]);
      p.muros.filter(m => ids.has(m.id) && m.refLado).forEach(m => {
        const lr = lineaReferencia(m); if (!lr) return;
        const [a, b] = lr;
        svg.appendChild(el('line', { x1: X(a.x), y1: Y(a.y), x2: X(b.x), y2: Y(b.y), class: 'linea-ref' }));
        [a, b].forEach(q => svg.appendChild(el('circle', { cx: X(q.x), cy: Y(q.y), r: 3, class: 'linea-ref-punta' })));
      });
    }
    // «¿Qué pasa si…?»: el muro con el cambio que se está probando, en trazos (el proyecto todavía no cambió)
    if (estado.fantasma && document.querySelector('.que-pasa')) {
      const fm = estado.fantasma;
      (tipoDe(fm) === 'tubo-circ' ? [{ x: fm.x, y: fm.y, ax: fm.largo, ay: fm.largo }] : rectangulos(fm)).forEach(r => svg.appendChild(el('rect', { x: X(r.x - r.ax / 2), y: Y(r.y + r.ay / 2), width: r.ax * escala, height: r.ay * escala, class: 'fantasma' })));
    }
    dibujarSeccion(X, Y);
    dibujarDistancia(X, Y, iN);
    if (verAreas) acomodarAreas();
    manijasSil.forEach(m => svg.appendChild(m));
    if ((arrastreNodo || arrPunta?.movio) && destinoIman && cursor) {
      svg.appendChild(el('circle', { cx: ox + destinoIman.x * escala, cy: oy - destinoIman.y * escala, r: 6, class: 'iman-destino' }));
      svg.appendChild(el('text', { x: ox + cursor.x * escala + 10, y: oy - cursor.y * escala - 10, class: 'etiqueta iman-txt' }, ultimoIman));
    }
  }
  /** «Sección de cálculo»: la sección real de la pieza sobre la planta y la carta con las medidas */
  function dibujarSeccion(X: (x: number) => number, Y: (y: number) => number) {
    panelSec.hidden = !verSec;
    if (!verSec) return;
    const p = estado.proyecto, dir = estado.dir, sel = estado.seleccion;
    const mk = <K extends keyof HTMLElementTagNameMap>(t: K, txt = '', cls = '') => { const e = document.createElement(t); if (txt) e.textContent = txt; if (cls) e.className = cls; return e; };
    const f2 = (v: number) => v.toFixed(2).replace('.', ','), f3 = (v: number) => v.toFixed(3).replace('.', ',');
    const cerrar = mk('button', 'Cerrar'); (cerrar as HTMLButtonElement).type = 'button';
    cerrar.addEventListener('click', () => { verSec = false; bSec.setAttribute('aria-pressed', 'false'); dibujar(); });
    const m0 = p.muros.find(m => m.id === sel);
    const pz = m0 ? estado.calculo.asig?.piezas.find(q => q.dir === dir && q.muros.includes(m0.id)) : undefined;
    if (!m0 || !pz) {
      panelSec.replaceChildren(mk('b', 'Sección de cálculo'), mk('span', m0 ? `${m0.id} no forma pieza en el viento ${dir}: no entra al cálculo del J.` : 'Tocá un muro: se muestra la sección de su pieza en el viento elegido.', 'nota-chica'), cerrar);
      return;
    }
    const ms = pz.muros.map(id => p.muros.find(m => m.id === id)!).filter(Boolean);
    criterioDelProyecto(p);
    const sr = seccionReal(ms), suma = ms.reduce((q, m) => q + areaMuro(m), 0), D = p.encuentrosCalculo === 'escuadra';
    // criterio de los encuentros en el cálculo (del proyecto): el diseño (A o B) o muros a escuadra (D)
    const criterio = mk('label', '', 'sec-criterio'), selC = mk('select');
    ([['', 'Encuentros como en el dibujo (A o B)'], ['escuadra', 'Muros a escuadra, sin tocarse (D)']] as const).forEach(([v, t]) => { const o = mk('option', t); o.value = v; selC.append(o); });
    selC.value = D ? 'escuadra' : '';
    selC.title = 'Cómo entran al cálculo los encuentros entre muros. A o B: la sección del dibujo (el que llega termina contra la cara del que pasa, o a inglete), sin contar dos veces lo que se pisa. D: cada muro como un rectángulo a escuadra que no toca a ningún otro elemento (las columnas pasan enteras); la cuña que queda es espacio muerto. D es más conservador.';
    selC.addEventListener('change', () => { estado.cambiar(pp => { pp.encuentrosCalculo = selC.value === 'escuadra' ? 'escuadra' : null; }); mensaje(selC.value ? 'Cálculo con muros a escuadra (D): ningún elemento toca a otro; lo que queda entre ellos es espacio muerto.' : 'Cálculo con los encuentros del dibujo (A o B).'); });
    criterio.append(mk('span', 'En el cálculo:'), selC);
    // medidas reales de cada muro: un muro recto (también en diagonal) con su largo de punta a punta y su espesor
    const tabla = mk('table', '', 'sec-tabla');
    const cab = mk('tr'); ['muro', 'largo', 'espesor', 'área'].forEach(t => cab.append(mk('th', t))); tabla.append(cab);
    ms.forEach(m => {
      const E = ejeDeMuro(m), t = tipoDe(m), tr = mk('tr');
      const [L, e] = E ? [f2(E.L), f2(E.e)] : t === 'tubo-circ' ? [`Ø ${f2(m.largo)}`, f2(Math.min(m.espesor, m.largo / 2))] : [f2(m.largo), f2(m.espesor)];
      tr.append(mk('td', m.id), mk('td', L, 'n'), mk('td', e, 'n'), mk('td', f3(areaMuro(m)), 'n'));
      tabla.append(tr);
    });
    const fila = (a: string, b: string, cls = '') => { const r = mk('div', '', 'sec-fila' + (cls ? ` ${cls}` : '')); r.append(mk('span', a), mk('span', b, 'n')); return r; };
    const Jreal = pz.Jreal ?? 0;
    const hoja = pz.fila && typeof pz.fila.B === 'number' && typeof pz.fila.C === 'number' && (pz.molde === 'simétrico') && Object.keys(pz.fila).length === 2
      ? `rectángulo equivalente ${f3(pz.fila.B as number)} × ${f3(pz.fila.C as number)} m` : `molde ${pz.molde}`;
    panelSec.replaceChildren(
      mk('b', `Sección de cálculo · ${pz.nombre} (viento ${dir})`),
      mk('span', `${ms.length} ${ms.length === 1 ? 'muro' : 'muros'}: las medidas con que entra cada uno`, 'nota-chica'),
      tabla,
      fila('suma de los muros', `${f3(suma)} m²`),
      ...(sr ? [fila(D ? 'queda fuera (espacio muerto y columnas)' : 'se pisan (no se cuenta dos veces)', `− ${f3(sr.superpuesta)} m²`, 'aviso')] : []),
      fila('área que entra al cálculo', `${f3(pz.area)} m²`, 'total'),
      fila(`baricentro (${dir === 'A' ? 'x' : 'y'})`, `${f3(pz.posicion)} m`),
      fila(`J real, viento ${dir}`, `${f3(Jreal)} m⁴`, 'total'),
      ...(pz.Jhoja !== undefined ? [fila('J de la hoja J', `${f3(pz.Jhoja)} m⁴`)] : []),
      mk('span', `En la hoja J va con ${hoja}.${D ? ' Con muros a escuadra (D), lo gris rayado es espacio muerto: se dibuja pero no se calcula.' : sr && sr.superposiciones.length ? ' Lo rayado en naranja es donde los muros se pisan: se cuenta una sola vez.' : ''}`, 'nota-chica'),
      criterio, cerrar);
    // dibujo: el contorno de la sección real y, rayado, lo que se pisa
    const g = el('g', { class: 'sec-calculo' });
    const d = (pols: [number, number][][][]) => pols.map(pg => pg.map(r => 'M' + r.map(([x, y]) => `${X(x).toFixed(1)},${Y(y).toFixed(1)}`).join('L') + 'Z').join('')).join('');
    if (!svg.querySelector('#sec-muerto')) {
      const defs = el('defs'), pt = el('pattern', { id: 'sec-muerto', patternUnits: 'userSpaceOnUse', width: 7, height: 7, patternTransform: 'rotate(45)' });
      pt.appendChild(el('rect', { width: 7, height: 7, class: 'sec-muerto-fondo' })); pt.appendChild(el('line', { x1: 0, y1: 0, x2: 0, y2: 7, class: 'sec-muerto-linea' }));
      defs.appendChild(pt); svg.appendChild(defs);
    }
    if (!svg.querySelector('#sec-rayado')) {
      const defs = el('defs'), pt = el('pattern', { id: 'sec-rayado', patternUnits: 'userSpaceOnUse', width: 6, height: 6, patternTransform: 'rotate(45)' });
      pt.appendChild(el('rect', { width: 6, height: 6, class: 'sec-rayado-fondo' })); pt.appendChild(el('line', { x1: 0, y1: 0, x2: 0, y2: 6, class: 'sec-rayado-linea' }));
      defs.appendChild(pt); svg.appendChild(defs);
    }
    if (D) {
      // muros a escuadra: el espacio muerto (lo dibujado que no entra) gris rayado y cada rectángulo de cálculo
      const rect = (pg: { x: number; y: number }[]) => [pg.map(q => [q.x, q.y] as [number, number])];
      const calc = ms.flatMap(m => (rectsEscuadra(m) ?? []).map(rect));
      const todo = unionHuellas(ms);
      const muerto = calc.length ? diferencia(todo, ...calc) ?? [] : todo;
      g.appendChild(el('path', { d: d(muerto), class: 'sec-muerto', 'fill-rule': 'evenodd' }));
      calc.forEach(c => g.appendChild(el('path', { d: d([c]), class: 'sec-rect' })));
    } else {
      g.appendChild(el('path', { d: d(unionHuellas(ms)), class: 'sec-contorno', 'fill-rule': 'evenodd' }));
      if (sr) g.appendChild(el('path', { d: d(sr.superposiciones), class: 'sec-superpuesta' }));
    }
    svg.appendChild(g);
  }
  /** «Distancia al centro»: el dibujo sobre la planta y la carta con los números */
  function dibujarDistancia(X: (x: number) => number, Y: (y: number) => number, iN: number) {
    const d = verDist && estado.seleccion ? distanciaAlCentro(estado.proyecto, estado.seleccion, estado.dir, iN, opDist) : null;
    panelDist.hidden = !verDist;
    if (!verDist) return;
    const f2 = (v: number) => v.toFixed(2).replace('.', ','), con = (v: number) => (v > 0 ? '+' : v < 0 ? '−' : '') + f2(Math.abs(v));
    const mk = <K extends keyof HTMLElementTagNameMap>(t: K, txt = '', cls = '') => { const e = document.createElement(t); if (txt) e.textContent = txt; if (cls) e.className = cls; return e; };
    const cerrar = mk('button', 'Cerrar'); (cerrar as HTMLButtonElement).type = 'button';
    // las dos opciones, como botones de dos posiciones (se recuerdan en este navegador)
    const opcion = <K extends keyof typeof opDist>(k: K, titulo: string, vals: [typeof opDist[K], string, string][]) => {
      const fila = mk('div', '', 'dist-op'), et = mk('span', titulo, 'nota-chica'), seg = mk('div', '', 'seg');
      seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', titulo);
      vals.forEach(([v, txt, ayuda]) => {
        const b = mk('button', txt) as HTMLButtonElement; b.type = 'button'; b.title = ayuda; b.setAttribute('aria-pressed', String(opDist[k] === v));
        b.addEventListener('click', () => { opDist[k] = v; try { localStorage.setItem('torre3d.distCentro', JSON.stringify(opDist)); } catch { /* sin almacenamiento */ } dibujar(); });
        seg.append(b);
      });
      fila.append(et, seg); return fila;
    };
    const opciones = mk('div', '', 'dist-ops');
    opciones.append(
      opcion('alcance', 'Medir', [['pieza', 'la pieza', 'El baricentro de toda la pieza del muro tocado, en el viento elegido'], ['muro', 'el muro solo', 'El baricentro del muro tocado, solo']]),
      opcion('centro', 'Hasta', [['simetria', 'ejes de simetría', 'Los ejes de simetría de la planta (las líneas de trazo y punto): desde ahí mide la planilla la posición de cada pieza'], ['losa', 'baricentro de la losa', 'El baricentro de la losa del nivel (con sus arcos); en una planta que no es simétrica no cae sobre los ejes']]));
    cerrar.addEventListener('click', () => { verDist = false; bDist.setAttribute('aria-pressed', 'false'); dibujar(); });
    if (!d) { panelDist.replaceChildren(mk('b', 'Distancia al centro'), opciones, mk('span', opDist.alcance === 'muro' ? 'Tocá un muro: se mide ese muro solo.' : 'Tocá un muro: se mide su pieza en el viento elegido.', 'nota-chica'), cerrar); return; }
    const fila = (cls: string, txt: string) => { const r = mk('div', '', 'dist-fila'); r.append(mk('i', '', `dist-muestra ${cls}`), mk('span', txt)); return r; };
    panelDist.replaceChildren(
      mk('b', opDist.alcance === 'muro' ? `Distancia al centro · muro ${d.pieza}` : `Distancia al centro · ${d.pieza} (viento ${estado.dir})`),
      opciones,
      mk('span', `${opDist.alcance === 'muro' ? 'el muro solo' : d.sinPieza ? 'muro sin pieza en este viento' : `pieza de ${d.muros.length} ${d.muros.length === 1 ? 'muro' : 'muros'}`}`, 'nota-chica'),
      mk('span', `Baricentro G: x = ${con(d.G.x)} · y = ${con(d.G.y)} m`),
      mk('span', opDist.centro === 'simetria' ? 'Centro O: el cruce de los ejes de simetría (x = 0 · y = 0)' : `Centro O (baricentro de la losa): x = ${con(d.O.x)} · y = ${con(d.O.y)} m`),
      fila('dx', `Δx = ${con(d.dx)} m`), fila('dy', `Δy = ${con(d.dy)} m`), fila('r', `r = ${f2(d.r)} m · θ = ${d.theta.toFixed(1).replace('.', ',')}°`),
      mk('span', `θ desde el eje +x, antihorario. Tocá otro muro para medir ${opDist.alcance === 'muro' ? 'ese muro' : 'su pieza'}.`, 'nota-chica'), cerrar);
    const g = el('g', { class: 'dist-centro' }), { G, O } = d;
    const lin = (x1: number, y1: number, x2: number, y2: number, cls: string) => g.appendChild(el('line', { x1: X(x1), y1: Y(y1), x2: X(x2), y2: Y(y2), class: cls }));
    // la pieza resaltada
    const ids = new Set(d.muros);
    svg.querySelectorAll<SVGGElement>('g.muro').forEach(m => { if (ids.has(m.dataset.muro ?? '')) m.classList.add('dist-pieza'); });
    // Δx (horizontal, de G a la vertical de O), Δy (vertical, hasta O) y r (de O a G) con el arco de θ
    lin(G.x, G.y, O.x, G.y, 'dist-dx'); lin(O.x, G.y, O.x, O.y, 'dist-dy');
    const ra = Math.min(2.4, Math.max(0.6, d.r * 0.3));
    lin(O.x, O.y, O.x + ra * 1.4, O.y, 'dist-base');
    lin(O.x, O.y, G.x, G.y, 'dist-r');
    if (d.r > 1e-6) {
      const t = (d.theta * Math.PI) / 180, R = ra * escala, x0 = X(O.x + ra), y0 = Y(O.y), x1 = X(O.x + ra * Math.cos(t)), y1 = Y(O.y + ra * Math.sin(t));
      g.appendChild(el('path', { d: `M${x0},${y0} A${R},${R} 0 ${d.theta > 180 ? 1 : 0} 0 ${x1},${y1}`, class: 'dist-arco' }));
    }
    // con el baricentro de la losa, O no está sobre los ejes de simetría: una cruz corta lo marca como otro centro
    if (opDist.centro === 'losa') { const c = 14; g.appendChild(el('path', { d: `M${X(O.x) - c},${Y(O.y)}h${2 * c}M${X(O.x)},${Y(O.y) - c}v${2 * c}`, class: 'dist-base' })); }
    g.appendChild(el('circle', { cx: X(O.x), cy: Y(O.y), r: 4.5, class: 'dist-o' }));
    g.appendChild(el('circle', { cx: X(G.x), cy: Y(G.y), r: 6, class: 'dist-g' }));
    g.appendChild(el('path', { d: `M${X(G.x) - 6},${Y(G.y)}h12M${X(G.x)},${Y(G.y) - 6}v12`, class: 'dist-g-cruz' }));
    const txt = (x: number, y: number, s_: string, cls: string, anchor = 'middle') => g.appendChild(el('text', { x, y, class: `dist-txt ${cls}`, 'text-anchor': anchor }, s_));
    const arriba = G.y >= O.y ? -8 : 16, derecha = G.x <= O.x, pxDy = Math.abs(d.dy) * escala;
    if (Math.abs(d.dx) > 1e-3) txt((X(G.x) + X(O.x)) / 2, Y(G.y) + arriba, `Δx = ${con(d.dx)} m`, 'dx');
    // Δy junto a su línea, del lado de G (adentro del triángulo: una carta del costado no lo tapa); si la línea es corta,
    // del otro lado de la esquina, para no pisar a Δx
    if (Math.abs(d.dy) > 1e-3) {
      if (pxDy >= 40) txt(X(O.x) + (derecha ? -8 : 8), (Y(G.y) + Y(O.y)) / 2 + (G.y >= O.y ? -14 : 14), `Δy = ${con(d.dy)} m`, 'dy', derecha ? 'end' : 'start');
      else txt(X(O.x) + (derecha ? 8 : -8), Y(G.y) + (G.y >= O.y ? -8 : 16), `Δy = ${con(d.dy)} m`, 'dy', derecha ? 'start' : 'end');
    }
    // r, al costado de su línea, del lado contrario a la esquina de Δx y Δy
    {
      const sx = X(G.x) - X(O.x), sy = Y(G.y) - Y(O.y), L = Math.hypot(sx, sy) || 1;
      let nx = -sy / L, ny = sx / L;
      const cx = X(O.x) - (X(O.x) + X(G.x)) / 2, cy = Y(G.y) - (Y(O.y) + Y(G.y)) / 2;
      if (nx * cx + ny * cy > 0) { nx = -nx; ny = -ny; }
      txt((X(G.x) + X(O.x)) / 2 + nx * 16, (Y(G.y) + Y(O.y)) / 2 + ny * 16 + 4, `r = ${f2(d.r)} m`, 'r', nx < -0.3 ? 'end' : nx > 0.3 ? 'start' : 'middle');
    }
    // θ afuera del arco, en la mitad del ángulo
    if (d.r > 1e-6) { const tm = (d.theta * Math.PI) / 360, c = Math.cos(tm); txt(X(O.x + ra * 1.3 * c), Y(O.y + ra * 1.3 * Math.sin(tm)), `θ = ${d.theta.toFixed(1).replace('.', ',')}°`, 'r', c < -0.2 ? 'end' : c > 0.2 ? 'start' : 'middle'); }
    txt(X(G.x) + (derecha ? -10 : 10), Y(G.y) - 10, `G ${d.pieza}`, 'g', derecha ? 'end' : 'start');
    txt(X(O.x) - 8, Y(O.y) + 16, 'O', 'r', 'end');
    svg.appendChild(g);
  }
  /** rótulos de las áreas: el primer lugar libre (sin pisar textos ni muros) entre los candidatos */
  // dónde quedó cada rótulo: mientras no cambien el proyecto, el nivel ni la vista (por ejemplo, al mover el cursor
  // con «Copiar» o «Mover», que redibuja la planta en cada movimiento) se reponen sin medir nada (medir es lo que tarda)
  let rotulosAreas: { clave: string; pos: [string, string][] } | null = null;
  function acomodarAreas() {
    const ts = [...svg.querySelectorAll<SVGTextElement>('text.areas-txt')];
    const clave = JSON.stringify([estado.revision, iNivel, escala, ox, oy, ts.map(t => t.textContent)]);
    if (rotulosAreas?.clave === clave && rotulosAreas.pos.length === ts.length) {
      ts.forEach((t, i) => { t.setAttribute('x', rotulosAreas!.pos[i][0]); t.setAttribute('y', rotulosAreas!.pos[i][1]); });
      return;
    }
    acomodarAreasMidiendo(ts);
    rotulosAreas = { clave, pos: ts.map(t => [t.getAttribute('x') ?? '0', t.getAttribute('y') ?? '0']) };
  }
  function acomodarAreasMidiendo(ts: SVGTextElement[]) {
    const otros = [...svg.querySelectorAll<SVGGraphicsElement>('text:not(.areas-txt), .muro rect, .muro circle')].map(e => { try { return e.getBBox(); } catch { return null; } }).filter((b): b is DOMRect => !!b && b.width > 0);
    const puestos: DOMRect[] = [];
    const choca = (b: DOMRect) => [...otros, ...puestos].some(o => b.x < o.x + o.width + 2 && o.x < b.x + b.width + 2 && b.y < o.y + o.height + 1 && o.y < b.y + b.height + 1);
    ts.forEach(t => {
      const cands: [number, number][] = JSON.parse(t.dataset.cands ?? '[]');
      for (const [x, y] of cands) {
        t.setAttribute('x', String(x)); t.setAttribute('y', String(y));
        const b = t.getBBox();
        if (!choca(b)) { puestos.push(b); return; }
      }
      t.setAttribute('x', String(cands[0][0])); t.setAttribute('y', String(cands[0][1]));
      puestos.push(t.getBBox());
    });
  }
  let ultimoEspesor = 0.2;
  // --- anillo de unión: quieto sobre el nodo de otro muro, un anillo se cierra y el punto queda tomado ---
  const anillo = new AnilloUnion();
  let relojAnillo = 0;
  /** el punto adonde se pegó el cursor al dibujar un muro: si es un nodo al que el muro llega, empieza (o sigue) el anillo */
  const apuntarAnillo = (p: Punto, rot: string, esDedo: boolean) => {
    const id = /^(?:extremo|medio|centro) de (.+)$/.exec(rot)?.[1];
    const ok = !!id && !esDedo && estado.anilloUnion && !(inicio && (Math.hypot(p.x - inicio.x, p.y - inicio.y) < 0.1 || (orto && !llegaEnOrto(inicio, p))));
    if (!anillo.apuntar(ok ? { p, id: id!, rotulo: rot } : null, performance.now())) return;
    window.clearTimeout(relojAnillo);
    if (ok) relojAnillo = window.setTimeout(() => { if (modo === 'dibujar' && anillo.avance(performance.now()) >= 1) { mensaje(`Tomado: ${rot}. Tocá y el muro queda unido ahí.`); pedirDibujo(); } }, ESPERA_ANILLO + GIRO_ANILLO + 20);
  };
  /** el anillo: una circunferencia que se cierra en sentido horario desde arriba; tomado, queda llena y con un punto */
  const dibujarAnillo = (g: SVGElement, x: number, y: number) => {
    const t = performance.now(), listo = anillo.avance(t) >= 1, R = 13;
    if (listo) { g.appendChild(el('circle', { cx: x, cy: y, r: R, class: 'anillo-union listo' })); g.appendChild(el('circle', { cx: x, cy: y, r: 4.5, class: 'anillo-union-nodo' })); return; }
    // (la animación sigue donde iba aunque la planta se redibuje: arranca con la demora corrida lo que ya pasó)
    const a = el('path', { d: `M${x},${y - R}a${R},${R} 0 1,1 0,${2 * R}a${R},${R} 0 1,1 0,${-2 * R}`, pathLength: 1, class: 'anillo-union' }) as SVGElement;
    a.style.animationDuration = `${GIRO_ANILLO}ms`; a.style.animationDelay = `${-anillo.transcurrido(t)}ms`;
    g.appendChild(a);
  };
  const pegar = (ev: PointerEvent, excluir?: Set<string>) => {
    const q0 = aMundo(ev), t0 = modo === 'dibujar' ? anillo.tomado(q0, tolPx() / escala + 0.05, performance.now()) : null;
    if (t0) { iman = 'extremo'; ultimoIman = t0.rotulo; guiasIman = []; return t0.p; }
    const p = pegarSuelto(ev, excluir);
    if (modo === 'dibujar') apuntarAnillo(p, ultimoIman, ev.pointerType === 'touch');
    return p;
  };
  /** los muros que se ven en el nivel */
  const murosALaVista = () => { const p = estado.proyecto, z = p.niveles[iNivel]?.cota ?? 0, zF = p.niveles.at(-1)?.cota ?? 0, zT = p.niveles[0]?.cota ?? 0; return p.muros.filter(m => presenteEn(m, z, zF, zT) && !muroOculto(p, m)); };
  /** imán tangente o perpendicular del tramo recto que se dibuja (muro en cualquier ángulo, losa a mano) */
  let imanTg: ImanTangente | null = null;
  const pegarSuelto = (ev: PointerEvent, excluir?: Set<string>) => {
    const p = pegarBase(ev, excluir);
    const w = aMundo(ev); imanTg = modo === 'dibujar' && inicio && !orto ? ganaIman(buscarIman(iNivel, murosALaVista, inicio, w, tolPx() / escala + 0.05), iman === 'extremo' ? p : null, w, ultimoIman) : null;
    if (!imanTg) return p;
    iman = 'extremo'; ultimoIman = rotuloIman(imanTg); guiasIman = []; return imanTg.p;
  };
  const pegarBase = (ev: PointerEvent, excluir?: Set<string>) => {
    const q = aMundo(ev), tol = tolPx() / escala + 0.05;
    const nc = estado.cad ? imanCAD(q, estado.cad.nodos.filter(n => imanPrendido(n.t)), tol) : null;
    if (nc) { iman = nc.t === 'intersección' || nc.t === 'centro' ? 'extremo' : 'eje'; ultimoIman = nc.t; return { x: +nc.p.x.toFixed(3), y: +nc.p.y.toFixed(3) }; }
    // inferencias: extremos y medios de los muros de este nivel, su eje, alineaciones con esos puntos (y con el
    // arranque del tramo), y si no, la grilla; las guías del plano tienen prioridad si están más cerca
    const zN = estado.proyecto.niveles[iNivel]?.cota ?? 0, zF = estado.proyecto.niveles.at(-1)?.cota ?? 0, zT = estado.proyecto.niveles[0]?.cota ?? 0;
    const ms = estado.proyecto.muros.filter(m => (!excluir || !excluir.has(m.id)) && presenteEn(m, zN, zF, zT));
    const r = inferir(q, ms, tol, cadenaDibujo.map((p0, k) => ({ p: p0, rotulo: k === 0 ? 'el arranque' : `el vértice ${k + 1}` })), undefined, imanPrendido);
    const gm = imanDeGuias(q, tol);
    guiasIman = [];
    if (gm && (r.a === 'grilla' || r.a === 'alineado' || (gm.punto && (r.a === 'eje' || Math.hypot(gm.p.x - q.x, gm.p.y - q.y) < Math.hypot(r.p.x - q.x, r.p.y - q.y))))) { iman = gm.punto ? 'extremo' : 'eje'; ultimoIman = gm.t; return gm.p; }
    iman = r.a === 'extremo' || r.a === 'medio' ? 'extremo' : r.a === 'grilla' ? 'grilla' : 'eje'; ultimoIman = r.rotulo || 'grilla'; guiasIman = r.guias; return r.p;
  };
  /** guías de la última inferencia (líneas de puntos de alineación) y los puntos del muro encadenado que se dibuja */
  let guiasIman: GuiaInferencia[] = [];
  let cadenaDibujo: Punto[] = [];
  let ultimoIman = '';
  /** imán al arrastrar desde un nodo: nodos del plano CAD, nodos y caras de los otros elementos, grilla */
  const pegarNodo = (ev: PointerEvent, excluir: Set<string>) => {
    const q = aMundo(ev), tol = (tolPx() + 2) / escala;
    const nc = estado.cad ? imanCAD(q, estado.cad.nodos.filter(n => imanPrendido(n.t)), tol) : null;
    if (nc) { ultimoIman = nc.t; destinoIman = { x: nc.p.x, y: nc.p.y }; return { x: +nc.p.x.toFixed(3), y: +nc.p.y.toFixed(3) }; }
    const zN = estado.proyecto.niveles[iNivel]?.cota ?? 0, zF = estado.proyecto.niveles.at(-1)?.cota ?? 0, zT = estado.proyecto.niveles[0]?.cota ?? 0;
    const r = imanarNodo(q, estado.proyecto.muros.filter(m => !excluir.has(m.id) && presenteEn(m, zN, zF, zT)), tol, t => (t === 'medio' ? imanes.medio : t === 'centro' ? imanes.centro : imanes.extremo));
    const gm = imanDeGuias(q, tol);
    if (gm && (r.a === 'grilla' || (gm.punto && (r.a === 'cara' || Math.hypot(gm.p.x - q.x, gm.p.y - q.y) < Math.hypot(r.p.x - q.x, r.p.y - q.y))))) { ultimoIman = gm.t; ultimoIdIman = undefined; destinoIman = gm.p; return gm.p; }
    ultimoIman = r.a === 'grilla' ? 'grilla' : `${r.a}${r.id ? ` de ${r.id}` : ''}`;
    ultimoIdIman = r.a === 'grilla' ? undefined : r.id;
    destinoIman = r.a === 'grilla' ? null : r.p;
    return r.p;
  };
  let destinoIman: { x: number; y: number } | null = null;
  let ultimoIdIman: string | undefined;
  // --- acercar y desplazar ---
  const acercarEn = (f: number, sx: number, sy: number) => {
    // con un cuadro flotante abierto, la planta ocupa solo el ancho útil: el centro de la vista es el de ese ancho
    const w = wUtilVista || svg.clientWidth || 600, h = svg.clientHeight || 500;
    const q = { x: (sx - ox) / escala, y: -(sy - oy) / escala };      // punto del mundo bajo el cursor
    const z2 = Math.max(ZMIN, Math.min(ZMAX, zoom * f));
    const s2 = escala * (z2 / zoom);
    zoom = z2;
    centroVista = { x: q.x - (sx - w / 2) / s2, y: q.y + (sy - (cyVista || h / 2)) / s2 };
    dibujar();
  };
  const encuadrar = () => { zoom = 1; claveExtFija = ''; centroVista = { x: 0, y: 0 }; dibujar(); };
  svg.addEventListener('wheel', ev => {
    ev.preventDefault();
    const r = svg.getBoundingClientRect();
    acercarEn(Math.exp(-ev.deltaY * (ev.ctrlKey ? 0.01 : 0.0015)), ev.clientX - r.left, ev.clientY - r.top);
  }, { passive: false });
  const punteros = new Map<number, { x: number; y: number }>();
  let pan: { sx: number; sy: number; c: { x: number; y: number }; toque?: boolean } | null = null;
  let pellizco: { d: number; z: number; mx: number; my: number; c: { x: number; y: number } } | null = null;
  const local = (ev: PointerEvent) => { const r = svg.getBoundingClientRect(); return { x: ev.clientX - r.left, y: ev.clientY - r.top }; };
  const esFondo = (t: EventTarget | null) => !(t as Element | null)?.closest?.('.muro, .giro-muro, .nodos, .vertice, .manija-vertice, .editando, .areas-inf text');
  // Lápiz: mientras el lápiz está apoyado o cerca de la pantalla (hasta 0,8 s después), los toques de la mano se ignoran
  let lapizAbajo = false, lapizVisto = 0;
  const ignorados = new Set<number>();
  const esPalma = (ev: PointerEvent) => ev.pointerType === 'touch' && (lapizAbajo || performance.now() - lapizVisto < 800);
  for (const tipo of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel'] as const) {
    svg.addEventListener(tipo, ev => {
      if (ev.pointerType === 'pen') { lapizVisto = performance.now(); if (tipo === 'pointerdown') lapizAbajo = true; if (tipo === 'pointerup' || tipo === 'pointercancel') lapizAbajo = false; }
      if (tipo === 'pointerdown' && esPalma(ev)) ignorados.add(ev.pointerId);
      if (ignorados.has(ev.pointerId)) { ev.stopImmediatePropagation(); ev.preventDefault(); if (tipo === 'pointerup' || tipo === 'pointercancel') ignorados.delete(ev.pointerId); return; }
      if (tipo === 'pointerdown') tipoPuntero = ev.pointerType || 'mouse';
    }, true);
  }
  // lazo: en el modo «Lazo», o con Mayúsculas arrastrando el fondo en «Mover»
  // dibujar la losa a mano: cada toque agrega un vértice; tocar el primero (o Enter) la cierra
  const puntoTrazo = (ev: PointerEvent): Punto => {
    // inferencias también al dibujar la losa: los vértices ya puestos (el primero, para cerrar a escuadra), las
    // esquinas de la losa del nivel y los extremos y medios de los muros
    // (sobre un plano de fondo el punto queda donde se toca: las alineaciones lo corrían hasta 0,6 m de la línea de la foto)
    const q = aMundo(ev), u = trazo?.[trazo.length - 1], tol = estado.calco ? 2 / escala : tolPx() / escala + 0.05;
    const extra = [...(trazo ?? []).map((p0, k) => ({ p: p0, rotulo: k === 0 ? 'el primer vértice' : `el vértice ${k + 1}` })), // (con un plano de fondo se sigue la imagen: la losa provisoria que se va a reemplazar no atrae los puntos)
      ...(estado.calco ? [] : plantaDeNivel(estado.proyecto, iNivel).silueta.map((v, k) => ({ p: { x: v.x, y: v.y }, rotulo: `la esquina ${k + 1} de la losa` })))];
    const zN = estado.proyecto.niveles[iNivel]?.cota ?? 0, zF = estado.proyecto.niveles.at(-1)?.cota ?? 0, zT = estado.proyecto.niveles[0]?.cota ?? 0;
    const ms = estado.proyecto.muros.filter(m => presenteEn(m, zN, zF, zT));
    let r;
    // «a 90°» es un imán (menos de 8° y de 12 px): antes forzaba todos los lados y no se podía dibujar una diagonal ni
    // seguir una curva sobre la foto de una planta. Con Mayúsculas, siempre horizontal o vertical
    const casi90 = u && dc.orto && !ev.shiftKey ? alinear90(q, u, null, 8, (estado.calco ? 3 : 12) / escala) : null;
    if (u && (ev.shiftKey || casi90?.h || casi90?.v)) {
      // a 90°: el tramo manda en una coordenada y la inferencia ajusta la otra
      const horiz = casi90 ? casi90.h : Math.abs(q.x - u.x) >= Math.abs(q.y - u.y);
      r = inferir(horiz ? { x: q.x, y: u.y } : { x: u.x, y: q.y }, ms, tol, extra, horiz ? 'x' : 'y', imanPrendido);
      r.p = horiz ? { x: r.a === 'grilla' ? aj(q.x) : r.p.x, y: u.y } : { x: u.x, y: r.a === 'grilla' ? aj(q.y) : r.p.y };
    } else { r = inferir(q, ms, tol, extra, undefined, imanPrendido); if (r.a === 'grilla') r.p = { x: aj(q.x), y: aj(q.y) }; }
    guiasIman = r.guias; ultimoIman = r.rotulo;
    imanTg = u && !ev.shiftKey && !estado.calco ? ganaIman(buscarIman(iNivel, murosALaVista, u, q, tol), r.a === 'extremo' || r.a === 'medio' ? r.p : null, q, r.rotulo) : null;
    if (imanTg) { guiasIman = []; ultimoIman = rotuloIman(imanTg); return imanTg.p; }
    return r.p;
  };
  const primeraLosa = () => { const p0 = estado.proyecto; return !p0.perfilTorre && !p0.lofts?.length && !p0.niveles.some((n, k) => k !== iNivel && n.silueta && n.silueta.length >= 3); };
  /** la losa dibujada (a mano o con «Curva») en este nivel; en todos si es la primera o si se pide */
  const ponerLosaNueva = (v: Vertice[], todos = false) => estado.cambiar(pp => {
    if (todos || primeraLosa()) { igualarLosas(pp, v, dc.bl); return; }
    const nv = pp.niveles[iNivel]; nv.silueta = v; if (dc.bl) { const c = cajaSilueta(v); nv.B = +c.B.toFixed(2); nv.L = +c.L.toFixed(2); }
  });
  const cerrarTrazo = async () => {
    if (!trazo || trazo.length < 3) { mensaje('Hacen falta al menos tres vértices.'); return; }
    const v = antihorario(trazo.map(q => ({ x: q.x, y: q.y })));
    if (seCruza(v)) { await avisar('error', 'El contorno se cruza', 'Dos lados de la losa se cruzan. Borrá los últimos vértices (Retroceso) y seguí por otro lado.'); return; }
    trazo = null; trazoCursor = null;
    if (fs.aMano) { fs.aMano = false; aplicarForma(v); armarPanelSil(); dibujar(); indicar(INDIC.silueta); return; }
    // la primera losa del proyecto (ningún otro nivel tiene la suya ni hay perfil o loft) la usan todos los niveles: si
    // no, en un proyecto en blanco los pisos de arriba seguían con el rectángulo B × L y la torre no tomaba la forma
    const primera = primeraLosa();
    ponerLosaNueva(v);
    indicar(INDIC.silueta);
    mensaje(`Losa dibujada: ${v.length} vértices, ${areaSilueta(v).toFixed(1).replace('.', ',')} m²${primera ? '; es la primera, así que la usan todos los niveles (después se cambia cada una, o con un perfil o un loft)' : ''}. Ajustala arrastrando los vértices o con «Herramientas CAD…».`);
  };
  svg.addEventListener('pointerdown', ev => {
    if (modo !== 'silueta' || !trazo || ev.button !== 0) return;
    ev.stopImmediatePropagation(); ev.preventDefault();
    const q = puntoTrazo(ev);
    if (trazo.length >= 3) { const a = trazo[0], d = Math.hypot((q.x - a.x) * escala, (q.y - a.y) * escala); if (d < (ev.pointerType === 'touch' ? 22 : 12)) { void cerrarTrazo(); return; } }
    const u = trazo[trazo.length - 1];
    if (u && Math.hypot(u.x - q.x, u.y - q.y) < 1e-6) return;
    trazo.push(q); pedirDibujo();
  }, true);
  svg.addEventListener('pointerdown', ev => {
    if (modo !== 'silueta' || !fs.activa || trazo || ev.button !== 0) return;
    ev.stopImmediatePropagation(); ev.preventDefault();
    const v0 = formaLosa(fs.forma, fs.med); if ('error' in v0) { mensaje(v0.error); return; }
    fs.c = puntoTrazo(ev); if (aplicarForma(ubicarForma(v0, fs.c, fs.giro))) fs.c = null; /* (el fantasma vuelve al mover) */ armarPanelSil(); pedirDibujo();
  }, true);
  document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && modo === 'silueta' && fs.activa && !trazo) { ev.preventDefault(); ev.stopImmediatePropagation(); soltarForma(); } }, true);
  svg.addEventListener('pointermove', ev => { if (modo === 'silueta' && fs.activa && !trazo) { fs.c = puntoTrazo(ev); pedirDibujo(); } });
  svg.addEventListener('pointermove', ev => { if (modo === 'silueta' && trazo) { trazoCursor = puntoTrazo(ev); pedirDibujo(); } });
  // «Extender o recortar hasta»: el próximo toque sobre un muro es el destino; afuera de un muro, se cancela
  svg.addEventListener('pointerdown', ev => {
    if (!extHasta || ev.button > 0) return;
    ev.stopImmediatePropagation(); ev.preventDefault();
    const id = document.elementsFromPoint(ev.clientX, ev.clientY).map(e => e.closest?.('[data-muro]')).find(Boolean)?.getAttribute('data-muro') ?? '';
    const origen = extHasta; extHasta = null; clavePrec = '';
    if (!id || id === origen) { mensaje('Extender o recortar: cancelado.'); armarPanelPrec(); dibujar(); return; }
    const res: { r: ReturnType<typeof extenderHasta> } = { r: { error: '' } };
    estado.cambiar(pp => { res.r = extenderHasta(pp, origen, id); });
    mensaje('error' in res.r ? res.r.error : res.r.texto);
    armarPanelPrec(); dibujar();
  }, true);
  document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && extHasta) { extHasta = null; clavePrec = ''; mensaje('Extender o recortar: cancelado.'); armarPanelPrec(); dibujar(); } });
  // burbuja: con el mouse quieto 3 s sobre un muro, el área, el J y el W en cuatro direcciones del viento, con la
  // sección con que entra al cálculo. Pestañas «Pieza | Muro»: la pieza entera (y lo que aporta cada muro) o el muro
  // solo (sus J y W propios y su aporte a la pieza). Abre en el muro si ese muro es el elegido; si no, en la pieza.
  // Alt o un clic en la pestaña cambian de vista.
  {
    const burbuja = document.createElement('div'); burbuja.className = 'burbuja-j'; burbuja.hidden = true; burbuja.setAttribute('role', 'tooltip');
    cont.appendChild(burbuja);
    let reloj = 0, sobre = '', ultimo = { x: 0, y: 0 }, vista: 'pieza' | 'muro' = 'pieza', mostrado = '';
    const ocultar = () => { clearTimeout(reloj); reloj = 0; burbuja.hidden = true; mostrado = ''; };
    const f3 = (v: number) => v.toFixed(3).replace('.', ','), f2 = (v: number) => v.toFixed(2).replace('.', ',');
    // J y W con las cifras que hagan falta (una columna de 30 × 30 tiene J = 0,000675 m⁴)
    const fj = (v: number) => v.toFixed(Math.abs(v) >= 1 ? 2 : Math.abs(v) >= 0.01 ? 4 : 6).replace('.', ',');
    const fila = (a: string, ...vs: string[]) => { const r = document.createElement('div'); r.className = 'fila'; const l = document.createElement('span'); l.textContent = a; r.append(l, ...vs.map(v => { const x = document.createElement('span'); x.className = 'n'; x.textContent = v; return x; })); return r; };
    const nota = (t: string) => { const x = document.createElement('span'); x.className = 'nota'; x.textContent = t; return x; };
    const tablaDirs = (d: DatosSeccion, propio = false) => {
      const cab = fila('', propio ? 'J propio' : 'J', propio ? 'W propio' : 'W'); cab.classList.add('cab');
      return [cab, ...d.filas.map(r => fila(r.nombre, `${fj(r.J)} m⁴`, `${fj(r.W)} m³`))];
    };
    const mostrar = (id: string) => {
      const p = estado.proyecto, m = p.muros.find(x => x.id === id);
      if (!m) return;
      criterioDelProyecto(p);
      const nombre = estado.dir === 'A' ? m.piezaA : m.piezaB;
      const todos = nombre ? p.muros.filter(x => (estado.dir === 'A' ? x.piezaA : x.piezaB) === nombre) : [m];
      const ms = todos.filter(x => x.llega);
      const compuesta = ms.length > 1 || (todos.length > 1 && !m.llega);
      if (mostrado !== id) vista = compuesta && estado.seleccion === id ? 'muro' : 'pieza';
      mostrado = id;
      if (!compuesta) vista = 'pieza';
      const ang = estado.dir === 'A' ? Math.PI / 2 : 0;
      burbuja.replaceChildren();
      if (compuesta) {
        const ps = document.createElement('div'); ps.className = 'pestanas';
        (['pieza', 'muro'] as const).forEach(v => {
          const b = document.createElement('button'); b.type = 'button'; b.textContent = v === 'pieza' ? `Pieza ${nombre}` : `Muro ${m.id}`;
          b.setAttribute('aria-pressed', String(vista === v));
          b.addEventListener('click', ev => { ev.stopPropagation(); vista = v; mostrar(id); });
          ps.append(b);
        });
        burbuja.append(ps);
      }
      const d = ms.some(x => rectsEscuadra(x)) ? ' · muros a escuadra (D)' : '';
      if (vista === 'pieza') {
        const s = datosSeccion(ms.length ? ms : [m]);
        if (!s) return;
        const t = document.createElement('b');
        const fuera = todos.length - ms.length;
        t.textContent = nombre ? `Pieza ${nombre} (viento ${estado.dir}) · ${ms.length} ${ms.length === 1 ? 'muro' : 'muros'}${fuera ? ` (${fuera} no ${fuera === 1 ? 'llega' : 'llegan'})` : ''}` : `${m.id} (sin pieza en el viento ${estado.dir})`;
        burbuja.append(t, fila('área', `${f3(s.A)} m²`), ...tablaDirs(s));
        if (ms.length > 1) {
          const sub = document.createElement('span'); sub.className = 'sub'; sub.textContent = `Aporte de cada muro al J viento ${estado.dir}`;
          burbuja.append(sub, ...aportes(ms, ang).sort((a, b) => b.J - a.J).map(a => { const r = fila(a.id, `${f2(a.J)} m⁴`, `${Math.round(a.parte * 100)} %`); if (a.id === m.id) r.classList.add('este'); return r; }));
        }
        burbuja.append(nota(`W: J sobre la distancia a la fibra más alejada (el borde que manda). La sección con que entra al cálculo${d}.`));
      } else {
        const s = datosSeccion([m]);
        if (!s) return;
        const t = document.createElement('b');
        const med = tipoDe(m) === 'tabique' ? ` · ${f2(m.largo)} × ${f2(m.espesor)} m` : '';
        t.textContent = `${m.id}${med} · de la pieza ${nombre}`;
        burbuja.append(t, fila('área', `${f3(s.A)} m²`), ...tablaDirs(s, true));
        if (m.llega) {
          const a = aportes(ms, ang).find(x => x.id === m.id), sp = datosSeccion(ms);
          if (a && sp) {
            const sub = document.createElement('span'); sub.className = 'sub'; sub.textContent = `Aporte a ${nombre} en el viento ${estado.dir} (Steiner)`;
            burbuja.append(sub, fila(`${f3(a.Jpropio)} + ${f3(a.A)} · ${f2(Math.abs(a.d))}²`, `${f2(a.J)} m⁴`, `${Math.round(a.parte * 100)} %`),
              fila(`pieza ${nombre}`, `${f2(sp.filas[estado.dir === 'A' ? 0 : 1].J)} m⁴`, ''));
          }
        } else burbuja.append(nota('Este muro no llega a la fundación: no suma al J de la pieza.'));
        burbuja.append(nota(`J y W propios: el muro solo, respecto de su propio centro. Alt cambia de vista.`));
      }
      burbuja.hidden = false;
      const R = cont.getBoundingClientRect(), w = burbuja.offsetWidth, h = burbuja.offsetHeight;
      burbuja.style.left = `${Math.min(R.width - w - 6, Math.max(6, ultimo.x - R.left + 14))}px`;
      burbuja.style.top = `${Math.min(R.height - h - 6, Math.max(6, ultimo.y - R.top + 14))}px`;
    };
    svg.addEventListener('pointermove', ev => {
      if (ev.pointerType === 'touch') return;
      // el muro bajo el cursor (por la posición: un resaltado dibujado encima no lo tapa)
      const id = document.elementsFromPoint(ev.clientX, ev.clientY).map(e => e.closest?.('[data-muro]')).find(Boolean)?.getAttribute('data-muro') ?? '';
      const lejos = Math.hypot(ev.clientX - ultimo.x, ev.clientY - ultimo.y);
      // con la burbuja abierta sigue mientras el mouse va hacia ella (para tocar una pestaña): se cierra al pasar a
      // otro muro o al alejarse
      if (!burbuja.hidden && !((id && id !== sobre) || lejos > 220)) return;
      // un movimiento chico sobre el mismo muro no reinicia la espera
      if (burbuja.hidden && id === sobre && reloj && lejos < 4) return;
      ultimo = { x: ev.clientX, y: ev.clientY };
      ocultar(); sobre = id;
      if (id && !ev.buttons) reloj = window.setTimeout(() => mostrar(id), 3000);
    });
    // después de un clic, con el mouse quieto, la espera arranca de nuevo
    svg.addEventListener('pointerup', ev => { if (ev.pointerType !== 'touch' && sobre && !reloj && burbuja.hidden) { const id = sobre; reloj = window.setTimeout(() => mostrar(id), 3000); } });
    // al pasar a la burbuja (para tocar una pestaña) no se cierra
    svg.addEventListener('pointerleave', ev => { if (ev.relatedTarget instanceof Node && burbuja.contains(ev.relatedTarget)) return; ocultar(); sobre = ''; });
    burbuja.addEventListener('pointerleave', ev => { if (ev.relatedTarget instanceof Node && svg.contains(ev.relatedTarget)) return; ocultar(); sobre = ''; });
    document.addEventListener('keydown', ev => {
      if (ev.key !== 'Alt' || burbuja.hidden || !mostrado || !burbuja.querySelector('.pestanas')) return;
      ev.preventDefault(); vista = vista === 'pieza' ? 'muro' : 'pieza'; mostrar(mostrado);
    });
    svg.addEventListener('pointerdown', ocultar);
    svg.addEventListener('wheel', ocultar, { passive: true });
  }

  document.addEventListener('keydown', ev => {
    if (modo !== 'silueta' || !trazo || (ev.target as HTMLElement).closest?.('input, textarea, select')) return;
    if (ev.key === 'Enter') { ev.preventDefault(); ev.stopImmediatePropagation(); void cerrarTrazo(); }
    else if (ev.key === 'Escape') { ev.preventDefault(); ev.stopImmediatePropagation(); trazo = null; trazoCursor = null; fs.aMano = false; armarPanelSil(); dibujar(); indicar(INDIC.silueta); }
    else if (ev.key === 'Backspace' || ev.key === 'Delete') { ev.preventDefault(); ev.stopImmediatePropagation(); trazo.pop(); pedirDibujo(); }
  }, true);
  svg.addEventListener('pointerdown', ev => {
    if (lazo) { lazo = null; pedirDibujo(); return; }          // segundo dedo: se suelta el lazo y se pellizca
    if (ev.button !== 0) return;
    if (!(modo === 'lazo' || (modo === 'mover' && ev.shiftKey && esFondo(ev.target)))) return;
    if (modo === 'lazo' && (ev.target as Element | null)?.closest?.('.nodos')) return;
    // tocar algo ya elegido lo arrastra (antes empezaba otro lazo y se perdía la selección)
    if (modo === 'lazo' && !ev.shiftKey && !ev.ctrlKey && !ev.metaKey && !ev.altKey) { const id = (ev.target as Element | null)?.closest?.<SVGGElement>('[data-muro]')?.dataset.muro, m = id && estado.proyecto.muros.find(x => x.id === id); if (m && enMultiM(m)) return; }
    ev.stopImmediatePropagation(); ev.preventDefault();
    lazo = { pts: [aMundo(ev)], op: ev.altKey ? 'saca' : ev.shiftKey || ev.ctrlKey || ev.metaKey ? 'suma' : 'nuevo' };
    try { svg.setPointerCapture(ev.pointerId); } catch { /* sintético */ }
  }, true);
  svg.addEventListener('pointermove', ev => {
    if (!lazo) return;
    ev.stopImmediatePropagation();
    const q = aMundo(ev), u = lazo.pts[lazo.pts.length - 1];
    if (opLazo.forma === 'rect') { lazo.pts = [lazo.pts[0], q]; pedirDibujo(); return; }
    if (Math.hypot(q.x - u.x, q.y - u.y) * escala >= 3) { lazo.pts.push(q); pedirDibujo(); }
  }, true);
  const finLazo = (ev: PointerEvent) => {
    if (!lazo) return;
    ev.stopImmediatePropagation();
    const l = lazo; lazo = null;
    if (opLazo.forma === 'rect' && l.pts.length === 2 && Math.abs(l.pts[1].x - l.pts[0].x) * escala > 4 && Math.abs(l.pts[1].y - l.pts[0].y) * escala > 4) {
      const [a, b] = l.pts, crit = opLazo.criterio === 'auto' ? (b.x >= a.x ? 'entero' : 'tocando') : opLazo.criterio;
      elegirConLazo(rectPol(a, b), l.op, crit);
      return;
    }
    if (l.pts.length < 3 || opLazo.forma === 'rect' || ev.type === 'pointercancel') {
      // toque sin arrastrar: en el modo lazo, un toque en el vacío suelta la selección
      if (l.op === 'nuevo' && ev.type !== 'pointercancel') { estado.multi = { m: [], g: [] }; estado.avisarPanel(); } else dibujar();
      return;
    }
    elegirConLazo(l.pts, l.op, opLazo.criterio === 'auto' ? 'centro' : opLazo.criterio);
  };
  svg.addEventListener('pointerup', finLazo, true);
  svg.addEventListener('pointercancel', finLazo, true);
  /** corta un arrastre a la mitad y deja todo como estaba antes de empezarlo; devuelve si había uno */
  const cancelarArrastre = (): boolean => {
    if (!(arrastre || arrastreNodo || arrPunta || arrastreV !== null || arrHueco || arrAb)) return false;
    arrastre = null; arrastreNodo = null; arrPunta = null; arrastreV = null; arrHueco = null; arrAb = null;
    umbral = null; cursor = null; destinoIman = null;
    if (JSON.stringify(estado.proyecto) !== estado.guardadoActual) estado.descartar(); else pedirDibujo();
    return true;
  };
  // Esc con el botón apretado: se arrepintió
  document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && cancelarArrastre()) { ev.preventDefault(); ev.stopImmediatePropagation(); mensaje('Se canceló el arrastre: quedó como estaba.'); } }, true);
  svg.addEventListener('pointerdown', ev => {
    punteros.set(ev.pointerId, local(ev));
    if (punteros.size === 2) {
      // dos dedos: se suelta lo que se estaba arrastrando y se pellizca
      ev.stopImmediatePropagation(); ev.preventDefault();
      cancelarArrastre(); pan = null;
      const [a, b] = [...punteros.values()];
      pellizco = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, z: zoom, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, c: { ...centroVista } };
      try { svg.setPointerCapture(ev.pointerId); } catch { /* sintético */ }
      return;
    }
    if (ev.button === 1 || (ev.button === 0 && modo === 'mover' && esFondo(ev.target))) {
      ev.preventDefault();
      pan = { sx: ev.clientX, sy: ev.clientY, c: { ...centroVista }, toque: ev.button === 0 && !ev.shiftKey };
      try { svg.setPointerCapture(ev.pointerId); } catch { /* sintético */ }
      if (ev.button === 1) ev.stopImmediatePropagation();
    }
  }, true);
  svg.addEventListener('pointermove', ev => {
    if (punteros.has(ev.pointerId)) punteros.set(ev.pointerId, local(ev));
    if (pellizco && punteros.size >= 2) {
      ev.stopImmediatePropagation();
      const [a, b] = [...punteros.values()];
      const w = wUtilVista || svg.clientWidth || 600, h = svg.clientHeight || 500;
      const base = escala / zoom;                                     // escala con zoom 1
      const z2 = Math.max(ZMIN, Math.min(ZMAX, pellizco.z * Math.hypot(a.x - b.x, a.y - b.y) / pellizco.d));
      const s0 = base * pellizco.z, s2 = base * z2;
      const q = { x: pellizco.c.x + (pellizco.mx - w / 2) / s0, y: pellizco.c.y - (pellizco.my - (cyVista || h / 2)) / s0 };   // punto bajo el centro del pellizco
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      zoom = z2; centroVista = { x: q.x - (mx - w / 2) / s2, y: q.y + (my - (cyVista || h / 2)) / s2 };
      pedirDibujo();
      return;
    }
    if (pan) {
      ev.stopImmediatePropagation();
      centroVista = { x: pan.c.x - (ev.clientX - pan.sx) / escala, y: pan.c.y + (ev.clientY - pan.sy) / escala };
      pedirDibujo();
    }
  }, true);
  const finPuntero = (ev: PointerEvent) => {
    // un toque en el fondo (sin arrastrar) suelta lo elegido: con el lápiz o el dedo no hay tecla Esc
    if (pan?.toque && ev.type === 'pointerup' && punteros.size === 1 && modo === 'mover' && Math.hypot(ev.clientX - pan.sx, ev.clientY - pan.sy) < (ev.pointerType === 'mouse' ? 3 : 8)
      && (estado.seleccion || estado.grupoSel || estado.multi.m.length || estado.multi.g.length)) {
      estado.multi = { m: [], g: [] }; estado.grupoSel = null; estado.seleccion = null; estado.avisarPanel(); pedirDibujo();
    } else if (pan?.toque && ev.type === 'pointerup' && punteros.size === 1 && modo === 'mover' && !col.herramientaActiva() && Math.hypot(ev.clientX - pan.sx, ev.clientY - pan.sy) < (ev.pointerType === 'mouse' ? 3 : 8)) {
      // un toque en un hueco de losa (ascensor, pleno) lo elige y abre su carta, como las vigas y los ábacos
      const w = aMundo(ev), z = estado.proyecto.niveles[iNivel]?.cota ?? 0, h = (estado.proyecto.huecosLosa ?? []).find(x => huecoEn(x, z) && dentroPol(w, x.v));
      if (h) { calQue = 'losa'; huecoTipo = tipoArtefacto(h); losaIni = null; huecoSel = h.id; ponerModo('calar'); }
    }
    punteros.delete(ev.pointerId); if (punteros.size < 2) pellizco = null; if (!punteros.size) pan = null;
  };
  svg.addEventListener('pointerup', finPuntero, true);
  svg.addEventListener('pointercancel', finPuntero, true);
  // botones de la vista
  const zoomBar = document.createElement('div'); zoomBar.className = 'zoom-planta';
  ([['+', 'Acercar', () => acercarEn(1.4, (wUtilVista || svg.clientWidth || 600) / 2, cyVista || (svg.clientHeight || 500) / 2)], ['−', 'Alejar', () => acercarEn(1 / 1.4, (wUtilVista || svg.clientWidth || 600) / 2, cyVista || (svg.clientHeight || 500) / 2)], ['⤢', 'Encuadrar: toda la planta', encuadrar]] as const).forEach(([t, a, f]) => {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.title = `${a} (también: rueda del mouse o pellizcar; arrastrar el fondo para desplazar)`; b.setAttribute('aria-label', a); b.addEventListener('click', f); zoomBar.append(b);
  });
  cont.appendChild(zoomBar);

  // ---- que nada se pise en la planta: las barras de abajo se apilan, el zoom queda arriba de la leyenda, el cuadro de
  // precisión debajo del selector de planta y los rótulos de los muros se corren si se tocan
  const solapan = (a: DOMRect, b: DOMRect, m = 1) => a.left < b.right - m && a.right > b.left + m && a.top < b.bottom - m && a.bottom > b.top + m;
  const visible = (e: Element | null): e is HTMLElement => !!e && !(e as HTMLElement).hidden && getComputedStyle(e).display !== 'none' && (e as HTMLElement).getBoundingClientRect().width > 2;
  function separarRotulos() {
    const puestos: DOMRect[] = [];
    svg.querySelectorAll<SVGTextElement>('text.etiqueta').forEach(t => {
      if (t.closest('[transform]') || !t.textContent?.trim()) return;
      // posición original (si ya se corrió en un dibujo anterior del mismo elemento)
      if (t.dataset.y0 === undefined) t.dataset.y0 = t.getAttribute('y') ?? '0';
      const y0 = +t.dataset.y0;
      t.setAttribute('y', String(y0));
      let r = t.getBoundingClientRect();
      if (!r.width) return;
      const h = r.height + 1;
      for (const k of [1, -1, 2, -2, 3, -3]) {
        if (!puestos.some(p => solapan(r, p))) break;
        t.setAttribute('y', String(y0 + k * h));
        r = t.getBoundingClientRect();
      }
      puestos.push(r);
    });
  }
  function acomodar() {
    const R = cont.getBoundingClientRect();
    if (!R.width) return;
    {
      const sn = selNivel.getBoundingClientRect(); bAvisos.style.top = `${Math.round(sn.bottom - R.top + 6)}px`;
      // la carta de «Curva» y la del contorno, debajo del selector de planta (lo tapaban: no se podía ver ni cambiar el piso)
      cont.querySelectorAll<HTMLElement>(':scope > .contorno-panel:not([hidden]):not(.movido)').forEach(e => { e.style.removeProperty('top'); if (e.getBoundingClientRect().right > sn.left) e.style.setProperty('top', `${Math.round(sn.bottom - R.top + 6)}px`, 'important'); });
    }
    // si cambió lo que tapan las cartas (se abrió, se cerró, se plegó o se agrandó una), la planta se vuelve a encuadrar
    const w0 = svg.clientWidth || 600, rs = w0 > 640 ? reservasCartas(w0) : { izq: 0, der: 0 }, firma = `${Math.round(rs.izq)}|${Math.round(rs.der)}|${Math.round(reservaAbajo(svg.clientHeight || 500))}`;
    if (firma !== firmaReservas) { firmaReservas = firma; pedirDibujo(); }
    // con la herramienta «Mover», la indicación es la de la carta abierta del costado (colocar, cotas o guías)
    if (modo === 'mover' || modo === 'lazo' || modo === 'colocar') {
      const enUso = col.herramientaActiva(), pasos = enUso ? INDIC_COLOCAR[enUso] : undefined;
      const gu = [...dock.querySelectorAll<HTMLElement>(':scope > .guias-panel')].find(visible), co = [...dock.querySelectorAll<HTMLElement>(':scope > .colocar-panel:not(.guias-panel, .tangentes-panel)')].find(visible);
      const tit = (co?.querySelector(':scope > b')?.textContent ?? '').toLowerCase();
      const t = pasos ? pasos : tan.activo() ? tan.instr() : cur.activo() ? cur.instr() : fon.activo() ? fon.instr() : edc.activo() ? 'Editar el contorno: arrastrá los vértices (□); tocá el medio de un lado (○) para elegirlo (recto, arco o Bézier); en un arco, arrastrá su centro (✛) sin mover los extremos. Enter: listo · Esc: cancelar.'
        : gu ? 'Guías: armá la grilla de ejes o elegí una herramienta de líneas o círculos en la carta y tocá la planta. Con el imán prendido, los muros se pegan a las guías.'
        : co ? (tit.startsWith('cota') ? INDIC_COLOCAR.cota! : INDIC.colocar)
        : !estado.proyecto.muros.length && modo === 'mover' && estado.proyecto.niveles.some(n => n.silueta && n.silueta.length >= 3) ? 'La losa está. Ahora los muros: en el paso Estructura están Muro, Núcleo y Columna. Para cambiarla, volvé al paso Losa.'
        : !estado.proyecto.muros.length && modo === 'mover' ? 'Planta vacía: empezá por el paso Losa (una forma, o dibujada a mano) y después, en Estructura, poné los muros, el núcleo y las columnas.'
        : INDIC[modo];
      if (indicTxt.textContent !== t) indicar(t);
    }
    // abajo, de abajo hacia arriba: leyenda, herramientas, barras de selección y de grupo, barra del grupo que se edita
    const pila = [ley, ...cont.querySelectorAll<HTMLElement>(':scope > .bandeja-cartas:has(> .calco-panel:not([hidden]))'), indic, bIndic, ...(dist ? [dist.mini] : []), ...cont.querySelectorAll<HTMLElement>(':scope > .colocar-panel.compacto'), ...cont.querySelectorAll<HTMLElement>(':scope > .barra-sel, :scope > .barra-lazo'), barraCtx];
    const puestos: DOMRect[] = [];
    pila.forEach(e => {
      if (!visible(e)) return;
      e.style.bottom = '';
      if (e.classList.contains('movido')) return;             // lo movió el usuario: queda donde lo dejó
      let r = e.getBoundingClientRect();
      for (let i = 0; i < 8; i++) {
        const choca = puestos.find(p => solapan(r, p));
        if (!choca) break;
        e.style.bottom = `${Math.ceil(R.bottom - choca.top + 6)}px`;
        r = e.getBoundingClientRect();
      }
      puestos.push(r);
    });
    // botones de zoom (a la derecha): arriba de lo que tengan abajo
    if (visible(zoomBar)) {
      zoomBar.style.bottom = '';
      let r = zoomBar.getBoundingClientRect();
      for (let i = 0; i < 8; i++) { const choca = puestos.find(p => solapan(r, p)); if (!choca) break; zoomBar.style.bottom = `${Math.ceil(R.bottom - choca.top + 6)}px`; r = zoomBar.getBoundingClientRect(); }
      puestos.push(r);
    }
    // cuadro de precisión (arriba a la derecha): debajo del selector de planta y sin llegar a los botones de zoom
    if (visible(panelPrec) && getComputedStyle(panelPrec).position === 'absolute') {
      panelPrec.style.top = ''; panelPrec.style.maxHeight = '';
      let r = panelPrec.getBoundingClientRect();
      if (visible(selNivel)) { const s = selNivel.getBoundingClientRect(); if (solapan(r, s)) { panelPrec.style.top = `${Math.ceil(s.bottom - R.top + 6)}px`; r = panelPrec.getBoundingClientRect(); } }
      const abajo = puestos.filter(p => p.left < r.right && p.right > r.left && p.top > r.top).reduce((m, p) => Math.min(m, p.top), R.bottom);
      if (r.bottom > abajo - 6) { panelPrec.style.maxHeight = `${Math.max(80, Math.floor(abajo - 6 - r.top))}px`; panelPrec.style.overflowY = 'auto'; }
    }
    // cuadros altos de los costados (paneles apilados, insertar, calar, medidas, contorno): no bajan hasta las barras de
    // abajo; si no entran, se desplazan por dentro
    [...(dock.parentElement === cont ? [dock] : []), panelMed, panelAv, ...cont.querySelectorAll<HTMLElement>(':scope > .contorno-panel')].forEach(e => {
      if (!e) return;
      e.style.maxHeight = '';
      if (!visible(e)) return;
      const r = e.getBoundingClientRect();
      // (el que movió el usuario queda donde lo dejó, pero sin pasar del borde de abajo de la planta: si no, su tirador
      //  y lo de abajo quedan afuera)
      if (e.classList.contains('movido')) { if (r.bottom > R.bottom - 4) { e.style.maxHeight = `${Math.max(120, Math.floor(R.bottom - 4 - r.top))}px`; e.style.overflowY = 'auto'; } return; }
      const abajo = puestos.filter(p => p.left < r.right && p.right > r.left && p.top > r.top + 60).reduce((m, p) => Math.min(m, p.top), R.bottom);
      if (r.bottom > abajo - 6) { e.style.maxHeight = `${Math.max(120, Math.floor(abajo - 6 - r.top))}px`; e.style.overflowY = 'auto'; }
    });
    separarRotulos();
  }
  // todo lo que flota sobre la planta se puede mover con su asa (⠿) adonde no moleste; doble clic vuelve a su lugar
  hacerMovible(dock, cont, 'paneles');
  ([[panelMed, 'medidas'], [panelPrec, 'precision']] as const).forEach(([e, k]) => hacerMovible(e, cont, k));
  const pc = cont.querySelector<HTMLElement>(':scope > .contorno-panel'); if (pc) hacerMovible(pc, cont, 'contorno');
  const pq = cont.querySelector<HTMLElement>(':scope > .curva-panel'); if (pq) hacerMovible(pq, cont, 'curva');
  // todas las cartas (sueltas y las del costado) cambian de tamaño con el tirador ◢; las sueltas que falten, también se mueven
  const claveCarta = (e: HTMLElement, i: number) => [...e.classList].find(c => c.endsWith('-panel') && c !== 'calco-panel' && c !== 'colocar-panel' && c !== 'piezas-panel') ?? (e.classList.contains('colocar-panel') ? 'colocar' : `carta${i}`);
  const prepararCartas = () => [...cont.querySelectorAll<HTMLElement>(':scope > .calco-panel, :scope > .contorno-panel'), ...dock.querySelectorAll<HTMLElement>(':scope > .calco-panel')].forEach((e, i) => {
    const k = claveCarta(e, i);
    if (e.parentElement === cont) hacerMovible(e, cont, k);
    hacerRedimensionable(e, cont, k);
  });
  prepararCartas();
  new MutationObserver(prepararCartas).observe(cont, { childList: true });
  new MutationObserver(prepararCartas).observe(dock, { childList: true });
  montarCartas(cont, dock);
  montarFicha(cont, dock, () => { firmaReservas = ''; pedirAcomodar(); });
  // las medidas de lo elegido, en el panel derecho (elegido.ts)
  montarElegido({ cont, cartas: [panelMed, panelPrec], nombre: nombreElegido, alMudar: () => { firmaReservas = ''; pedirAcomodar(); }, muros: () => {
    const p = estado.proyecto, ids = new Set(estado.multi.m); if (!ids.size && !estado.multi.g.length) { if (estado.grupoSel) murosDe(p, estado.grupoSel).forEach(m => ids.add(m.id)); else if (estado.seleccion) ids.add(estado.seleccion); }
    estado.multi.g.forEach(g => murosDe(p, g).forEach(m => ids.add(m.id)));
    return p.muros.filter(m => ids.has(m.id));
  } });
  cont.addEventListener('carta-cambiada', () => { firmaReservas = ''; pedirAcomodar(); });
  ([[barraSel, 'barra-eleccion'], [barraGrupo, 'barra-grupo'], [barraLazo, 'barra-lazo'], [barraDib, 'barra-dibujo'], [barraCtx, 'barra-contexto']] as const).forEach(([e, k]) => hacerMovible(e, cont, k, { enLinea: true }));
  function pedirAcomodar() { if (!cuadroAcomodar) cuadroAcomodar = requestAnimationFrame(() => { cuadroAcomodar = 0; acomodar(); }); }
  new ResizeObserver(pedirAcomodar).observe(cont);
  // abrir un desplegable agranda su carta: se vuelve a medir (si no, se salía de la pantalla). «toggle» no sube: se captura
  cont.addEventListener('toggle', pedirAcomodar, true);
  // (si lo que cambió es solo el dibujo de la planta, que se rearma entero en cada movimiento del cursor al copiar o
  //  mover, las cartas no se movieron: alcanza con separar los rótulos del dibujo, sin medir todas las cartas)
  let cuadroRotulos = 0;
  // (un atributo puesto con el mismo valor, o una lista rearmada con los mismos textos, no mueve nada)
  const sinCambio = (m: MutationRecord) => (m.type === 'attributes' ? (m.target as Element).getAttribute(m.attributeName!) === m.oldValue
    : m.type === 'childList' && m.target !== svg && !svg.contains(m.target) && [...m.removedNodes].map(x => x.textContent).join('') === [...m.addedNodes].map(x => x.textContent).join(''));
  new MutationObserver(ms => {
    const fuera = ms.filter(m => !sinCambio(m));
    if (!fuera.length) return;
    if (fuera.every(m => m.target === svg || svg.contains(m.target))) { if (!cuadroRotulos && !cuadroAcomodar) cuadroRotulos = requestAnimationFrame(() => { cuadroRotulos = 0; separarRotulos(); }); return; }
    pedirAcomodar();
  }).observe(cont, { childList: true, subtree: true, attributes: true, attributeOldValue: true, attributeFilter: ['hidden', 'class'] });
  let ultimaIns: { t: number; x: number; y: number } | null = null;
  svg.addEventListener('pointerdown', ev => {
    if (modo === 'insertar' && ev.button === 0) {
      ev.preventDefault();
      const q = aMundo(ev), g5 = aj;
      // el segundo clic de un doble clic no pone otra pieza encima de la recién puesta
      const tI = performance.now();
      if (ultimaIns && tI - ultimaIns.t < 450 && Math.hypot(ev.clientX - ultimaIns.x, ev.clientY - ultimaIns.y) < 14) { ultimaIns.t = tI; return; }
      const mal = problemaMedidas(insTipo, insMed);
      if (mal) { mensaje(`No se puede insertar: ${mal}.`); return; }
      estado.cambiar(() => {
        const p = estado.proyecto;
        const nuevos = piezaTipo(insTipo, insMed, g5(q.x), g5(q.y), new Set(p.muros.map(m => m.id)));
        if (estado.contexto) nuevos.forEach(m => { m.gd = estado.contexto!; });     // insertada dentro del grupo que se edita
        // cada muro es una pieza propia (pedido del usuario, 04/12: ni insertar arma piezas; si trabajan juntos, «Unir
        // pieza»), y no se arma un grupo del Esquema (los grupos los arma el usuario)
        const libre = nombresLibres(p);
        nuevos.forEach(m => piezaPropia(p, m, libre));
        p.muros = [...p.muros, ...nuevos];
        estado.seleccion = nuevos[0].id;
      });
      ultimaIns = { t: tI, x: ev.clientX, y: ev.clientY };
      // se sigue insertando, con las mismas medidas, hasta Esc o hasta elegir otra herramienta
      mensaje(`Insertada (${insTipo}): cada muro es una pieza propia; si trabajan juntos, elegilos y «Unir pieza». Tocá otro lugar para insertar otra igual · Esc termina.`);
      return;
    }
    if (modo === 'entrepiso' && entP?.pointerdown(ev)) return;
    if (modo === 'calar' && ev.button === 0 && calQue === 'losa') {
      ev.preventDefault();
      const q = pegarNodo(ev, new Set()), p = estado.proyecto, w = aMundo(ev);
      const zN = p.niveles[iNivel]?.cota ?? 0;
      // el elegido se agarra también de sus esquinas; si dos se superponen, manda el elegido
      const elegido = (p.huecosLosa ?? []).find(h => h.id === huecoSel && huecoEn(h, zN));
      const esq = !losaIni && elegido?.v.length === 4 ? elegido.v.findIndex(c => Math.hypot(c.x - w.x, c.y - w.y) * escala <= 10) : -1;
      const tocado = losaIni ? undefined : esq >= 0 || (elegido && dentroPol(w, elegido.v)) ? elegido : (p.huecosLosa ?? []).find(h => huecoEn(h, zN) && dentroPol(w, h.v));
      if (tocado) {
        huecoSel = tocado.id; umbral = { x: ev.clientX, y: ev.clientY };
        arrHueco = { id: tocado.id, q0: w, v0: tocado.v.map(c => ({ x: c.x, y: c.y })), fija: esq >= 0 ? { ...tocado.v[(esq + 2) % 4] } : null, movio: false };
        try { svg.setPointerCapture(ev.pointerId); } catch { /* sintético */ }
        mensaje(`${tocado.nombre}: arrastralo para moverlo, o una esquina para cambiar su tamaño. «Borrar» está en la carta.`);
        armarPanelCal(); dibujar(); return;
      }
      if (!losaIni) { losaIni = q; huecoSel = null; armarPanelCal(); dibujar(); return; }
      if (huecoTipo !== 'ascensor' && (Math.abs(q.x - losaIni.x) < 0.1 || Math.abs(q.y - losaIni.y) < 0.1)) { mensaje('El hueco es muy chico: tocá la esquina opuesta más lejos.'); return; }
      const a = losaIni; losaIni = null;
      const v = rectanguloMinimo(a, q, ladoMinimo(huecoTipo)), cj = cajaHueco({ id: '', nombre: '', v });
      let id = '', nombre = '';
      estado.cambiar(pp => { const hs = (pp.huecosLosa ??= []); const n = nuevoArtefacto(hs, huecoTipo, v); id = n.id; nombre = n.nombre; hs.push(n); });
      huecoSel = id; armarPanelCal();
      const ax = cj.x1 - cj.x0, ay = cj.y1 - cj.y0, f2 = (x: number) => x.toFixed(2).replace('.', ',');
      mensaje(`${nombre}: ${f2(ax)} × ${f2(ay)} m (${f2(ax * ay)} m²) en todos los pisos${huecoTipo === 'ascensor' && (Math.abs(q.x - a.x) < LADO_MIN_ASCENSOR || Math.abs(q.y - a.y) < LADO_MIN_ASCENSOR) ? `, agrandado al lado mínimo de ${f2(LADO_MIN_ASCENSOR)} m` : ''}. Los niveles y las medidas, en el panel.`);
      return;
    }
    if (modo === 'calar' && ev.button === 0) {
      ev.preventDefault();
      // tocar una abertura o un vano ya hecho lo elige (y la abertura se arrastra a lo largo del muro)
      { const q = aMundo(ev), zV = estado.proyecto.niveles[iNivel]?.cota ?? 0, bajo = aberturaBajo(q, zV);
        if (bajo) {
          const w = estado.proyecto.muros.find(x => x.id === bajo.id)!, a = w.aberturas![bajo.i], mot = motivoNoEditable(estado.proyecto, w, estado.contexto);
          abSel = bajo; vanoSel = null; previaCalar = null;
          if (mot) mensaje(mot); else { const k = caraAbertura(w, a); const s1 = k ? sobreCara(k, q) : tipoDe(w) === 'perfil' ? sobreEje(w, q) : null; if (s1 !== null) arrAb = { ...bajo, s0: a.s, q0: s1, movio: false }; mensaje(`${w.id}: abertura elegida. Arrastrala para moverla; Supr la quita.`); }
          armarPanelCal(); dibujar(); return;
        }
        const vb = vanoBajo(q);
        if (vb) { vanoSel = vb; abSel = null; previaCalar = null; mensaje('Vano elegido: «Cerrar el vano» (o Supr) une los dos tramos.'); armarPanelCal(); dibujar(); return; }
        if (abSel || vanoSel) { abSel = null; vanoSel = null; armarPanelCal(); }
      }
      const idM = ((ev.target as Element).closest?.('g.muro') as SVGGElement | null)?.dataset.id;
      if (!idM) { mensaje('Calar: tocá un tabique o un núcleo, en el lugar del vano.'); dibujar(); return; }
      { const mm = estado.proyecto.muros.find(x => x.id === idM), mot = mm && motivoNoEditable(estado.proyecto, mm, estado.contexto); if (mot) { mensaje(mot); return; } }
      if (calTipo !== 'hueco') {
        // puerta o ventana: el elemento no se parte; se le agrega la abertura (en todos sus pisos)
        const mm = estado.proyecto.muros.find(x => x.id === idM)!;
        const ab = aberturaEn(mm, aMundo(ev));
        if (!ab) { mensaje(`${idM}: este elemento no se cala con puertas o ventanas (un perfil de contorno libre se edita con su contorno; un muro hecho con «Curva» sí lleva puertas).`); return; }
        const err = problemaAbertura({ ...mm, aberturas: [...(mm.aberturas ?? []), ab] }, ab, entrepisoMin(mm));
        if (err) { mensaje(`No se puede calar ${idM}: ${err}.`); return; }
        estado.cambiar(pp => { const w = pp.muros.find(x => x.id === idM); if (w) w.aberturas = [...(w.aberturas ?? []), ab]; });
        previaCalar = null;
        mensaje(`${calTipo === 'puerta' ? 'Puerta' : 'Ventana'} de ${String(calAncho).replace('.', ',')} × ${String(calAlto).replace('.', ',')} m en ${idM}${ab.cara ? ` (cara ${ab.cara})` : ''}, en todos sus pisos. El elemento sigue entero; el cálculo usa la sección más débil.`);
        return;
      }
      const mmH = estado.proyecto.muros.find(x => x.id === idM)!, hp = tipoDe(mmH) === 'tubo-circ' || tipoDe(mmH) === 'perfil' ? null : huecoPrevio(mmH, aMundo(ev));
      const r = calarMuro(estado.proyecto.muros, idM, hp ? (hp.c.dir === 'X' ? { x: hp.cen, y: hp.c.y } : { x: hp.c.x, y: hp.cen }) : aMundo(ev), calAncho, 'hueco');
      if ('error' in r) { mensaje(`No se puede calar ${idM}: ${r.error}.`); return; }
      estado.cambiar(() => { estado.proyecto.muros = r.muros; });
      previaCalar = null;
      mensaje(`Hueco de ${String(calAncho).replace('.', ',')} m a toda altura en ${idM}.`);
      return;
    }
    if (modo === 'calibrar' && ev.button === 0 && estado.calco) {
      ev.preventDefault();
      calib.push(aMundo(ev));
      dibujar();
      if (calib.length === 2) {
        const medida = Math.hypot(calib[1].x - calib[0].x, calib[1].y - calib[0].y);
        const p0 = calib[0], c = estado.calco;
        ponerModo('mover');
        pedirTexto('Distancia real', `Distancia real entre los dos puntos, en metros. En el dibujo mide ${medida.toFixed(2).replace('.', ',')} m.`, '', 'Escalar').then(txt => {
          const real = Number(String(txt ?? '').replace(',', '.'));
          if (!(real > 0 && medida > 1e-6) || estado.calco !== c) return;
          const f = real / medida;
          // escala alrededor del primer punto: ese punto queda en su lugar
          c.x = +(p0.x + (c.x - p0.x) * f).toFixed(3); c.y = +(p0.y + (c.y - p0.y) * f).toFixed(3); c.ancho = +(c.ancho * f).toFixed(3);
          fon.armar(); fon.guardar(); dibujar();
        });
      }
      return;
    }
    if (modo !== 'dibujar' || ev.button !== 0) return;
    ev.preventDefault();
    const ahora = performance.now();
    if (ev.pointerType !== 'mouse' && toqueDibujo && ahora - toqueDibujo.t < 380 && Math.hypot(ev.clientX - toqueDibujo.x, ev.clientY - toqueDibujo.y) < 24) {
      toqueDibujo = null; inicio = null; dibujar(); return;                // doble toque: termina el muro encadenado
    }
    toqueDibujo = { t: ahora, x: ev.clientX, y: ev.clientY };
    // con el lápiz o el dedo, volver a tocar el último punto (a menos de 12 px) termina el encadenado: no hace un muro
    // de pocos centímetros por el pulso
    if (ev.pointerType !== 'mouse' && inicio) { const l = local(ev); if (Math.hypot(l.x - (ox + inicio.x * escala), l.y - (oy - inicio.y * escala)) < (ev.pointerType === 'touch' ? 20 : 12)) { inicio = null; dibujar(); mensaje('Muro terminado.'); return; } }
    const q = pegar(ev), nodo = nodoDelIman();
    if (!inicio) { inicioNodo = !!nodo; inicio = q; cursor = q; largoTipeado = ''; cadenaDibujo = [q]; dibujar(); if (nodo) mensaje(`El muro arranca unido al ${nodo}.`); return; }
    const n0 = estado.proyecto.muros.length;
    muroHasta(q);
    // (se dice «unido» solo si el muro terminó de verdad en el nodo)
    if (nodo && estado.proyecto.muros.length > n0 && inicio && Math.hypot((inicio as Punto).x - q.x, (inicio as Punto).y - q.y) < 0.002) mensaje(`${estado.proyecto.muros.at(-1)!.id} quedó unido al ${nodo}.`);
    anillo.apuntar(null, performance.now()); window.clearTimeout(relojAnillo);
    if (inicio) cadenaDibujo = [...cadenaDibujo, inicio as Punto].slice(-12);
  });
  /** el nodo de otro muro donde cayó el punto que se acaba de pegar («extremo de M3»), si es un nodo */
  let inicioNodo = false;
  const nodoDelIman = () => (/^(?:extremo|medio|centro) de /.test(ultimoIman) ? ultimoIman : null);
  /** largo tipeado mientras se dibuja un muro (Enter lo aplica en la dirección del cursor) */
  let largoTipeado = '';
  /** crea el muro desde «inicio» hasta q (horizontal o vertical) y encadena el próximo */
  /** punto final en dibujo libre: la dirección va de a 15° cuando el cursor no está pegado a un punto */
  const finLibre = (a: Punto, q: Punto): Punto => {
    if (ultimoIman !== 'grilla' && ultimoIman !== '') return q;
    const L = Math.hypot(q.x - a.x, q.y - a.y), ang = Math.round(Math.atan2(q.y - a.y, q.x - a.x) / (Math.PI / 12)) * (Math.PI / 12);
    return { x: +(a.x + L * Math.cos(ang)).toFixed(3), y: +(a.y + L * Math.sin(ang)).toFixed(3) };
  };
  /** contorno de un muro diagonal de a a b con espesor e */
  const rectLibre = (a: Punto, b: Punto, e: number) => { const L = Math.hypot(b.x - a.x, b.y - a.y) || 1, nx = -(b.y - a.y) / L * e / 2, ny = (b.x - a.x) / L * e / 2; return [{ x: a.x + nx, y: a.y + ny }, { x: a.x - nx, y: a.y - ny }, { x: b.x - nx, y: b.y - ny }, { x: b.x + nx, y: b.y + ny }].map(q => ({ x: +q.x.toFixed(4), y: +q.y.toFixed(4) })); };
  const esDiagonal = (a: Punto, b: Punto) => Math.abs(b.x - a.x) > 1e-3 && Math.abs(b.y - a.y) > 1e-3;
  const muroHasta = (q0: Punto) => {
    if (!inicio) return;
    const q = orto ? q0 : finLibre(inicio, q0);
    if (!orto && esDiagonal(inicio, q)) {
      if (Math.hypot(q.x - inicio.x, q.y - inicio.y) < 0.05) return;
      const a0 = inicio;
      estado.cambiar(() => {
        const id = nuevoId(), t = nombresLibres(estado.proyecto)();     // un nombre libre: «T» + el número del muro podía ser el de otra pieza y unirla
        const base: Muro = { id, dir: 'Y', x: 0, y: 0, largo: 1, espesor: ultimoEspesor, llega: true, areaInf: 10, piezaA: t, pegadoA: '', piezaB: `${t}B`, pegadoB: '', ...(estado.contexto ? { gd: estado.contexto } : {}) };
        const off = corrimientoRef(a0, q, ultimoEspesor);
        const nuevo = ponerPerfil(base, { v: rectLibre(a0, q, ultimoEspesor).map(v => ({ x: +(v.x + off.x).toFixed(4), y: +(v.y + off.y).toFixed(4) })) });
        const lr = ladoRef(nuevo, [a0, q]); if (lr) nuevo.refLado = lr;
        estado.proyecto.muros = [...estado.proyecto.muros, nuevo];
        estado.seleccion = id;
      });
      inicio = { x: +q.x.toFixed(3), y: +q.y.toFixed(3) };
      largoTipeado = '';
      return;
    }
    const t = muroDesdeTramo(inicio, q, ultimoEspesor, inicioNodo || !!nodoDelIman());
    if (!t) return;
    const fin = t.dir === 'X' ? { x: t.x + (q.x >= inicio.x ? 1 : -1) * t.largo / 2, y: t.y } : { x: t.x, y: t.y + (q.y >= inicio.y ? 1 : -1) * t.largo / 2 };
    estado.cambiar(() => {
      const id = nuevoId();
      // dibujado mientras se edita un grupo: queda adentro de ese grupo
      const a0 = inicio!, off = corrimientoRef(a0, fin, ultimoEspesor);
      const m: Muro = { id, ...t, x: +(t.x + off.x).toFixed(4), y: +(t.y + off.y).toFixed(4), llega: true, areaInf: 10, piezaA: '', pegadoA: '', piezaB: '', pegadoB: '', ...(estado.contexto ? { gd: estado.contexto } : {}) };
      const lr = ladoRef(m, [a0, fin]); if (lr) m.refLado = lr;
      // una pieza propia: no se junta sola con los muros que toca (las piezas se unen a mano, «Unir pieza»)
      piezaPropia(estado.proyecto, m);
      estado.proyecto.muros = [...estado.proyecto.muros, m];
      estado.seleccion = id;
    });
    inicio = { x: +fin.x.toFixed(3), y: +fin.y.toFixed(3) };      // encadenado: el próximo arranca donde terminó este
    largoTipeado = '';
  };
  /** dibuja el muro con el largo escrito, hacia donde apunta el cursor */
  function aplicarLargo() {
    if (!inicio) return;
    const L = Number(largoTipeado.replace(',', '.')), c = cursor ?? { x: inicio.x + 1, y: inicio.y };
    if (!(L > 0)) { largoTipeado = ''; return; }
    const dx = c.x - inicio.x, dy = c.y - inicio.y, txt = largoTipeado;
    if (!orto) { const d = finLibre(inicio, c), Ld = Math.hypot(d.x - inicio.x, d.y - inicio.y) || 1; muroHasta({ x: inicio.x + ((d.x - inicio.x) / Ld) * L, y: inicio.y + ((d.y - inicio.y) / Ld) * L }); mensaje(`Muro de ${txt} m.`); dibujar(); return; }
    muroHasta(Math.abs(dx) >= Math.abs(dy) ? { x: inicio.x + Math.sign(dx || 1) * L, y: inicio.y } : { x: inicio.x, y: inicio.y + Math.sign(dy || 1) * L });
    mensaje(`Muro de ${txt} m. Seguí tipeando el próximo largo o tocá.`); dibujar();
  }
  document.addEventListener('keydown', ev => {
    if (modo !== 'dibujar' || !inicio || (ev.target as HTMLElement).closest?.('input, textarea, select, [contenteditable]')) return;
    if (/^[0-9.,]$/.test(ev.key)) { ev.preventDefault(); largoTipeado += ev.key === '.' ? ',' : ev.key; mensaje(`Largo: ${largoTipeado} m · Enter lo dibuja hacia donde apunta el cursor.`); pedirDibujo(); return; }
    if (ev.key === 'Backspace' && largoTipeado) { ev.preventDefault(); largoTipeado = largoTipeado.slice(0, -1); pedirDibujo(); return; }
    if (ev.key === 'Enter' && largoTipeado && cursor) { ev.preventDefault(); aplicarLargo(); }
  });
  let toqueDibujo: { t: number; x: number; y: number } | null = null;
  svg.addEventListener('dblclick', () => { if (modo === 'dibujar') { inicio = null; dibujar(); } });
  // clic derecho: como Esc (termina o cancela lo que se está haciendo), como en los programas de CAD
  svg.addEventListener('contextmenu', ev => {
    if (modo === 'dibujar') { ev.preventDefault(); if (inicio) { inicio = null; dibujar(); } else ponerModo('mover'); return; }
    if (modo !== 'mover') { ev.preventDefault(); svg.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return; }
    // «Mover»: sobre un muro o un grupo, el menú de herramientas; en el fondo vacío, como Esc
    // el muro bajo el puntero (el destino del evento puede ser el svg si el arrastre capturó el puntero)
    const bajo = document.elementsFromPoint(ev.clientX, ev.clientY).map(e => (e.closest?.('g.muro') as SVGGElement | null)?.dataset.id ?? (e.closest?.('g.giro-muro') as SVGGElement | null)?.dataset.gira).find(Boolean);
    const idM = ((ev.target as Element).closest?.('g.muro') as SVGGElement | null)?.dataset.id ?? bajo;
    if (idM) { ev.preventDefault(); menuDe(idM, ev.clientX, ev.clientY); return; }
    if (estado.multi.m.length || estado.multi.g.length || estado.contexto) { ev.preventDefault(); svg.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return; }
    // en el fondo vacío, sin nada elegido: lo que se empieza desde ahí, sin ir a la barra
    ev.preventDefault();
    const q = aMundo(ev as PointerEvent);
    abrirMenuContextual(ev.clientX, ev.clientY, [{ titulo: 'Planta' },
      { texto: 'Pegar acá', atajo: 'Ctrl+V', no: portapapeles ? false : 'Primero copiá algo (Ctrl+C o clic derecho → Copiar)', accion: () => pegarEn(q) },
      '—',
      { texto: 'Dibujar muros', atajo: 'L', accion: () => ponerModo('dibujar') },
      { texto: 'Insertar pieza…', atajo: 'IN', ayuda: 'Columnas, tabiques, L, T, C, núcleos… varias seguidas', accion: () => ponerModo('insertar') },
      { texto: 'Elegir con el lazo', atajo: 'LA', accion: () => ponerModo('lazo') },
      { texto: 'Elegir todo', atajo: 'Ctrl+A', accion: () => svg.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', ctrlKey: true, bubbles: true })) },
    ]);
  });
  svg.addEventListener('pointermove', ev => { ultimoPunto = aMundo(ev); }, { passive: true });
  /** clase de pieza y «entra al J» para las piezas de unos muros (en los dos vientos) */
  const piezasDe = (ids: string[]) => { const p = estado.proyecto, s = new Set<string>(); ids.forEach(id => { const m = p.muros.find(x => x.id === id); if (m?.piezaA) s.add(m.piezaA); if (m?.piezaB) s.add(m.piezaB); }); return [...s]; };
  const menuClase = (ids: string[]): EntradaMenu[] => {
    const nombres = piezasDe(ids), cs = estado.proyecto.clasesPieza ?? {};
    if (!nombres.length) return [{ texto: 'Clase de la pieza', no: 'Estos muros no tienen pieza en ningún viento (Diseño → Muros).' }];
    const actual = new Set(nombres.map(n => cs[n]?.clase ?? 'auto')), enJ = nombres.every(n => cs[n]?.enJ !== false);
    const poner = (f: (c: { clase?: ClasePieza | null; enJ?: boolean | null }) => void, txt: string) => {
      estado.cambiar(pp => {
        const t = (pp.clasesPieza ??= {});
        nombres.forEach(n => { const c0 = { ...(t[n] ?? {}) }; f(c0); if ((!c0.clase || c0.clase === 'auto') && c0.enJ !== false) delete t[n]; else t[n] = c0; });
        if (!Object.keys(t).length) delete pp.clasesPieza;
      });
      mensaje(`${nombres.join(', ')}: ${txt}.`); estado.avisarPanel();
    };
    return [
      { texto: `Clase de la pieza (${nombres.join(', ')})`, sub: (Object.keys(NOMBRE_CLASE) as ClasePieza[]).map(k => ({ texto: NOMBRE_CLASE[k], marcado: actual.size === 1 && actual.has(k), accion: () => poner(c => { c.clase = k === 'auto' ? null : k; }, `clase «${NOMBRE_CLASE[k]}»`) })) },
      { texto: 'Entra al cálculo del J', marcado: enJ, ayuda: 'Sin tildar: la pieza no va a la hoja J (en los dos vientos)', accion: () => poner(c => { c.enJ = enJ ? false : null; }, enJ ? 'fuera del cálculo del J' : 'vuelve al cálculo del J') },
    ];
  };
  /** el menú de clic derecho sobre el muro idM: el grupo cerrado que lo contiene, lo elegido o el muro solo */
  function menuDe(idM: string, x: number, y: number) {
    const p = estado.proyecto, m = p.muros.find(w => w.id === idM);
    if (!m) return;
    const enMulti = estado.multi.m.includes(idM) || estado.multi.g.some(g => dentroDe(p, m, g));
    const nodo = nodoAlTocar(p, m, estado.contexto);
    if (!enMulti) {
      // como un clic: queda elegido lo que se tocó (el grupo cerrado o el muro)
      estado.multi = { m: [], g: [] };
      if (nodo?.t === 'g') { estado.grupoSel = nodo.id; estado.seleccion = null; } else { estado.grupoSel = null; estado.seleccion = idM; }
      estado.avisarPanel();
    }
    const nSel = estado.multi.m.length + estado.multi.g.length;
    if (enMulti && nSel > 1) {
      const ids = [...estado.multi.m, ...estado.multi.g.flatMap(g => murosDe(p, g).map(w => w.id))];
      abrirMenuContextual(x, y, [{ titulo: `${nSel} elegidos` },
        { texto: 'Agrupar', atajo: 'Ctrl+G', accion: () => agruparElegidos() },
        { texto: 'Desagrupar', atajo: 'Ctrl+Mayús+G', no: estado.multi.g.length ? false : 'No hay grupos entre lo elegido', accion: () => desagruparElegidos(estado.multi.g) },
        { texto: 'Desagrupar todo (explotar)', no: estado.multi.g.length ? false : 'No hay grupos entre lo elegido', ayuda: 'Deshace los grupos y los de adentro: todos los muros quedan sueltos', accion: () => desagruparElegidos(estado.multi.g, true) },
        '—', { texto: 'Mover…', atajo: 'M', ayuda: 'Punto base → destino', accion: () => col.iniciar('mover') },
        { texto: 'Copiar…', atajo: 'CO', ayuda: 'Punto base y un destino por copia, seguidas; Esc termina', accion: () => col.iniciar('copiar') },
        { texto: 'Copiar al portapapeles', atajo: 'Ctrl+C', ayuda: 'Después Ctrl+V lo pega donde está el puntero', accion: () => { copiarAlPortapapeles(); } },
        '—', ...menuClase(ids), '—',
        { texto: 'Soltar la selección', atajo: 'Esc', accion: () => { estado.multi = { m: [], g: [] }; estado.avisarPanel(); } },
        { texto: 'Borrar', atajo: 'Supr', peligro: true, accion: () => borrarElegidos() }]);
      return;
    }
    if (nodo?.t === 'g') {
      const g = grupoPorId(p, nodo.id)!, id = g.id;
      const bloq = ancestros(p, id).some(a => a.bloq), fijo = ancestros(p, id).some(a => a.fijo);
      const ids = murosDe(p, id).map(w => w.id);
      const toggle = (k: 'bloq' | 'fijo' | 'oculto', si: string, no: string) => { estado.cambiar(pp => { const gg = grupoPorId(pp, id); if (!gg) return; if (gg[k]) delete gg[k]; else gg[k] = true; }); mensaje(grupoPorId(estado.proyecto, id)?.[k] ? si : no); estado.avisarPanel(); };
      const motivo = bloq ? 'Está bloqueado 🔒: desbloquealo primero' : false;
      abrirMenuContextual(x, y, [
        { titulo: `${g.bloq ? '🔒 ' : ''}${g.fijo ? '📌 ' : ''}${g.nombre} · ${g.comp ? `componente ${g.comp}` : 'grupo'}` },
        { texto: 'Entrar a editar', atajo: 'doble clic', no: motivo, accion: () => { estado.contexto = id; estado.grupoSel = null; mensaje(`Editando «${g.nombre}»: Esc para salir.`); estado.avisarPanel(); } },
        { texto: 'Desagrupar', atajo: 'Ctrl+Mayús+G', no: motivo, ayuda: g.comp ? 'Deshace el grupo; esta copia deja de estar vinculada al componente' : 'Deshace el grupo; su contenido queda suelto y elegido', accion: () => desagruparElegidos([id]) },
        { texto: 'Desagrupar todo (explotar)', no: motivo || (subgrupos(p, id).length < 2 ? 'No tiene grupos adentro' : false), ayuda: 'Deshace el grupo y los grupos de adentro: todos sus muros quedan sueltos', accion: () => desagruparElegidos([id], true) },
        '—',
        g.comp
          ? { texto: 'Hacer único', no: motivo, ayuda: 'Separa esta copia del componente: deja de cambiar con las demás', accion: () => conGrupo(pp => { hacerUnico(pp, id); }, 'La copia ya no está vinculada: es un grupo común.') }
          : { texto: 'Hacer componente', no: motivo, ayuda: 'Un componente es un grupo con copias vinculadas: si editás una, cambian todas', accion: () => conGrupo(pp => hacerComponente(pp, id), 'Ahora es un componente: «Copia vinculada» para repetirlo.') },
        { texto: 'Mover…', atajo: 'M', no: motivo || (fijo ? 'Está fijo en su lugar 📌' : false), ayuda: 'Punto base → destino', accion: () => col.iniciar('mover') },
        { texto: 'Copiar…', atajo: 'CO', ayuda: 'Punto base y un destino por copia, seguidas; Esc termina', accion: () => col.iniciar('copiar') },
        { texto: 'Copiar al portapapeles', atajo: 'Ctrl+C', accion: () => { copiarAlPortapapeles(); } },
        { texto: 'Duplicar', ayuda: 'Copia independiente a la derecha', accion: () => duplicarGrupo(false) },
        { texto: 'Copia vinculada', ayuda: 'Otra copia del mismo componente: si se edita una, cambian todas (si no era componente, pasa a serlo)', accion: () => duplicarGrupo(true) },
        '—',
        { texto: 'Girar 90°', no: motivo || (fijo ? 'Está fijo en su lugar 📌' : false), accion: () => conGrupo(pp => { girarNodo(pp, id); }, 'Grupo girado 90°.') },
        { texto: 'Espejar ↔', no: motivo || (fijo ? 'Está fijo en su lugar 📌' : false), accion: () => conGrupo(pp => { espejarNodo(pp, id, 'x'); }, 'Grupo espejado.') },
        { texto: 'Espejar ↕', no: motivo || (fijo ? 'Está fijo en su lugar 📌' : false), accion: () => conGrupo(pp => { espejarNodo(pp, id, 'y'); }, 'Grupo espejado.') },
        '—',
        { texto: 'Bloquear', marcado: !!g.bloq, ayuda: 'No se mueve ni se edita; se sigue calculando', accion: () => toggle('bloq', `«${g.nombre}» bloqueado 🔒.`, `«${g.nombre}» desbloqueado.`) },
        { texto: 'Fijo en su lugar', marcado: !!g.fijo, ayuda: 'No se mueve, gira ni espeja; se puede entrar a cambiar medidas', accion: () => toggle('fijo', `«${g.nombre}» fijo en su lugar 📌.`, `«${g.nombre}» suelto.`) },
        { texto: 'Ocultar en la planta', marcado: !!g.oculto, ayuda: 'Se sigue calculando', accion: () => toggle('oculto', `«${g.nombre}» oculto: se sigue calculando.`, `«${g.nombre}» visible.`) },
        '—', ...menuClase(ids), '—',
        { texto: 'Borrar el grupo', atajo: 'Supr', peligro: true, no: motivo, accion: () => { conGrupo(pp => borrarGrupo(pp, id), 'Grupo borrado. Ctrl+Z deshace.'); estado.grupoSel = null; estado.avisarPanel(); } },
      ]);
      return;
    }
    const mot = motivoNoEditable(p, m, estado.contexto);
    abrirMenuContextual(x, y, [{ titulo: `${m.id} · ${m.largo.toFixed(2).replace('.', ',')} × ${m.espesor.toFixed(2).replace('.', ',')} m` },
      ...(estado.contexto ? [{ texto: 'Salir del grupo', atajo: 'Esc', accion: () => salirDeGrupo() } as EntradaMenu] : []),
      { texto: 'Mover…', atajo: 'M', no: mot || false, ayuda: 'Punto base → destino', accion: () => col.iniciar('mover') },
      { texto: 'Copiar…', atajo: 'CO', ayuda: 'Punto base y un destino por copia, seguidas; Esc termina', accion: () => col.iniciar('copiar') },
      { texto: 'Copiar al portapapeles', atajo: 'Ctrl+C', accion: () => { copiarAlPortapapeles(); } },
      ...(m.receta ? [{ texto: 'Editar la curva…', atajo: 'doble clic', no: mot || false, ayuda: 'Los puntos por los que pasa el muro: mover, agregar, sacar', accion: () => { cur.editarMuro(idM); } } as EntradaMenu] : []),
      { texto: 'Llevar a la zona común', no: mot || false, ayuda: 'Lo corre lo mínimo para que apoye en la losa de todos sus pisos', accion: () => traer([idM]) },
      ...(m.gira || !motivoSinGiro(p) ? [{ texto: 'Girar con la losa', marcado: !!m.gira, no: muroBloqueado(p, m) ? 'Está bloqueado 🔒' : false, ayuda: 'En cada piso queda en el mismo lugar de la losa; lleva solo peso', accion: () => cambiarGiro([idM], !m.gira) } as EntradaMenu] : []),
      '—',
      ...menuClase([idM]), '—',
      { texto: 'Borrar', atajo: 'Supr', peligro: true, no: mot || false, accion: () => borrarElegidos() }]);
  }
  document.addEventListener('keydown', ev => {
    if (modo !== 'calar' || calQue !== 'muro' || (ev.target as HTMLElement).closest?.('input, select, textarea')) return;
    if ((ev.key === 'Delete' || ev.key === 'Backspace') && (abSel || vanoSel)) { ev.preventDefault(); quitarCalado(); }
    else if (ev.key === 'Escape' && (abSel || vanoSel)) { ev.stopImmediatePropagation(); abSel = null; vanoSel = null; armarPanelCal(); dibujar(); }
  });
  document.addEventListener('keydown', ev => { if (modo === 'entrepiso') { if (entP?.tecla(ev)) return; if (ev.key === 'Escape' && !(ev.target as HTMLElement).closest?.('input, select, textarea')) { ponerModo('mover'); return; } } if (modo === 'calar' && calQue === 'losa' && huecoSel && (ev.key === 'Delete' || ev.key === 'Backspace') && !(ev.target as HTMLElement).closest?.('input, select, textarea')) { ev.preventDefault(); const id = huecoSel; huecoSel = null; estado.cambiar(pp => { pp.huecosLosa = (pp.huecosLosa ?? []).filter(x => x.id !== id); }); armarPanelCal(); mensaje('Hueco de losa borrado.'); return; } if (modo === 'calar' && calQue === 'losa' && losaIni && ev.key === 'Escape') { losaIni = null; armarPanelCal(); dibujar(); return; } if ((modo === 'calibrar' || modo === 'insertar' || modo === 'calar' || (modo === 'silueta' && !(ev.target as HTMLElement).closest?.('input, select, textarea'))) && ev.key === 'Escape') { ponerModo('mover'); return; } if (modo === 'dibujar' && ev.key === 'Escape') { if (inicio) inicio = null; else ponerModo('mover'); dibujar(); } });

  svg.addEventListener('pointermove', ev => {
    const co = document.getElementById('coords');
    if (co) { const q = aMundo(ev); co.textContent = `x ${q.x.toFixed(2).replace('.', ',').replace('-', '−')} · y ${q.y.toFixed(2).replace('.', ',').replace('-', '−')} m · ajuste ${pasoAj() === 0.05 ? '5' : '1'} cm`; }
    if (modo === 'dibujar') { cursor = pegar(ev); pedirDibujo(); return; }
    if (modo === 'mover' && !arrastre && !arrastreNodo && !arrPunta && !pan) {
      const t = ev.target as Element;
      const enNodo = t.closest?.('.nodos-hover');
      const id = enNodo ? hoverId : ((t.closest?.('g.muro') as SVGGElement | null)?.dataset.id ?? null);
      if (id !== hoverId && ev.pointerType !== 'touch') { hoverId = id; pedirDibujo(); }
    }
    if (modo === 'insertar') { const q = aMundo(ev); cursor = { x: aj(q.x), y: aj(q.y) }; pedirDibujo(); return; }
    if (modo === 'calar' && arrAb) {
      const ar = arrAb, w = estado.proyecto.muros.find(x => x.id === ar.id), a = w?.aberturas?.[ar.i], k = w && a && caraAbertura(w, a);
      if (w && a && tipoDe(w) === 'perfil') {
        // muro curvo: la abertura corre sobre la curva
        const L = ejeDe(w)?.L ?? 0, cerr = !!w.receta?.cerrado, s1 = sobreEje(w, aMundo(ev)); if (s1 === null || !L) return;
        let sN = aj(ar.s0 + s1 - ar.q0); if (cerr) sN = ((sN % L) + L) % L; else sN = Math.max(0.1 + a.ancho / 2, Math.min(L - 0.1 - a.ancho / 2, sN));
        const nueva = { ...a, s: +sN.toFixed(3) };
        if (Math.abs(nueva.s - a.s) > 1e-6 && !problemaAbertura({ ...w, aberturas: [...w.aberturas!.filter((_, q) => q !== ar.i), nueva] }, nueva, entrepisoMin(w))) { a.s = nueva.s; ar.movio = true; pedirDibujo(); }
        return;
      }
      if (!w || !a || !k) return;
      const lim = k.L / 2 - 0.1 - a.ancho / 2;
      const sN = Math.max(-lim, Math.min(lim, aGuia(k, aj(ar.s0 + sobreCara(k, aMundo(ev)) - ar.q0), a.ancho)));
      if (Math.abs(sN - a.s) < 1e-6) return;
      const nueva = { ...a, s: +sN.toFixed(3) };
      if (!problemaAbertura({ ...w, aberturas: [...w.aberturas!.filter((_, q) => q !== ar.i), nueva] }, nueva, entrepisoMin(w))) { a.s = nueva.s; ar.movio = true; pedirDibujo(); }
      return;
    }
    if (modo === 'calar' && arrHueco) {
      const ar = arrHueco, h = estado.proyecto.huecosLosa?.find(x => x.id === ar.id);
      if (!h || !pasoUmbral(ev)) return;
      if (ar.fija) { const q = pegarNodo(ev, new Set()), min = ladoMinimo(tipoArtefacto(h)); if (min > 0 || (Math.abs(q.x - ar.fija.x) >= 0.1 && Math.abs(q.y - ar.fija.y) >= 0.1)) h.v = rectanguloMinimo(ar.fija, q, min); }
      else { const q = aMundo(ev), dx = aj(q.x - ar.q0.x), dy = aj(q.y - ar.q0.y); h.v = ar.v0.map(c => ({ ...c, x: +(c.x + dx).toFixed(3), y: +(c.y + dy).toFixed(3) })); }
      ar.movio = true; pedirDibujo(); return;
    }
    if (modo === 'calar' && calQue === 'losa') { cursorLosa = pegarNodo(ev, new Set()); if (losaIni) pedirDibujo(); return; }
    if (modo === 'entrepiso' && entP?.pointermove(ev)) return;
    if (modo === 'calar') { const q = aMundo(ev), idM = ((ev.target as Element).closest?.('g.muro') as SVGGElement | null)?.dataset.id; const sobre = aberturaBajo(q, estado.proyecto.niveles[iNivel]?.cota ?? 0) || vanoBajo(q); svg.classList.toggle('sobre-calado', !!sobre); previaCalar = idM && !sobre ? { id: idM, q } : null; pedirDibujo(); return; }
    if (modo === 'calibrar') return;
    if (arrPunta) {
      if (!pasoUmbral(ev)) return;
      const ar = arrPunta, q = pegarNodo(ev, new Set([ar.id])), i = estado.proyecto.muros.findIndex(x => x.id === ar.id);
      if (i < 0) return;
      // el imán vale si el punto está cerca del cursor a lo largo del muro; de costado, el muro no se corre
      estado.proyecto.muros[i] = estirarPunta(ar.m0, ar.k, ar.m0.dir === 'X' ? q.x : q.y, ev.shiftKey);
      ar.movio = true; cursor = q; pedirDibujo(); return;
    }
    if (arrastreNodo) {
      if (!pasoUmbral(ev)) return;
      const excl = new Set(arrastreNodo.orig.map(o => o.id));
      const q = pegarNodo(ev, excl);
      const dx = q.x - arrastreNodo.p.x, dy = q.y - arrastreNodo.p.y;
      if (!arrastreNodo.foto) arrastreNodo.foto = structuredClone(estado.proyecto.muros);
      arrastreNodo.orig.forEach(o => { const w = estado.proyecto.muros.find(x => x.id === o.id); if (w) { w.x = +(o.x + dx).toFixed(3); w.y = +(o.y + dy).toFixed(3); } });
      seguirAlArrastrar(arrastreNodo.foto, new Set(arrastreNodo.orig.map(o => o.id)), ev.altKey);
      cursor = q; pedirDibujo();
      return;
    }
    if (modo === 'silueta') {
      if (arrastreV === null || !pasoUmbral(ev)) return;
      const q = aMundo(ev), nv = estado.proyecto.niveles[iNivel], v = editaCarp ? (seccionEnv(iNivel)?.v ?? nv.carpinteria) : nv.silueta;
      if (v && v[arrastreV]) {
        // los puntos de control de las Bézier que llegan y salen de este vértice se mueven con él
        const k = arrastreV, a = v[k], dx = aj(q.x) - a.x, dy = aj(q.y) - a.y, pr = v[(k - 1 + v.length) % v.length];
        if (a.c1) a.c1 = { x: a.c1.x + dx, y: a.c1.y + dy };
        if (pr.c2) pr.c2 = { x: pr.c2.x + dx, y: pr.c2.y + dy };
        a.x = aj(q.x); a.y = aj(q.y);
        // a 90°: si el lado hacia un vecino queda casi horizontal o vertical, exacto (Mayúsculas lo apaga en el momento)
        if (dc.orto !== ev.shiftKey) {
          const sig = v[(k + 1) % v.length], o = alinear90(a, pr.b || pr.c2 ? null : pr, a.b || a.c1 ? null : sig, 8, 8 / escala);
          if (o.h || o.v) { const ddx = o.p.x - a.x, ddy = o.p.y - a.y; if (a.c1) a.c1 = { x: a.c1.x + ddx, y: a.c1.y + ddy }; if (pr.c2) pr.c2 = { x: pr.c2.x + ddx, y: pr.c2.y + ddy }; a.x = o.p.x; a.y = o.p.y; }
        }
        pedirDibujo();
      }
      return;
    }
    if (!arrastre || !pasoUmbral(ev)) return;
    const q = aMundo(ev);
    const snap = (v: number) => aj(v);
    const m = estado.proyecto.muros.find(x => x.id === arrastre!.id);
    if (!m) return;
    // (cómo estaba todo al empezar: los muros que llegaban al que se mueve lo siguen, ver seguirUniones.ts)
    if (!arrastre.foto) arrastre.foto = structuredClone(estado.proyecto.muros);
    // sin la grilla se ajusta lo que se corre, no el lugar: arrastrando derecho, la otra coordenada queda igual
    m.x = estado.grillaFina ? +snap(arrastre.x0 + q.x - arrastre.mx).toFixed(2) : +(arrastre.x0 + snap(q.x - arrastre.mx)).toFixed(3);
    m.y = estado.grillaFina ? +snap(arrastre.y0 + q.y - arrastre.my).toFixed(2) : +(arrastre.y0 + snap(q.y - arrastre.my)).toFixed(3);
    // el grupo se mueve entero
    const dx = m.x - arrastre.x0, dy = m.y - arrastre.y0;
    arrastre.otros.forEach(o => { const w = estado.proyecto.muros.find(x => x.id === o.id); if (w) { w.x = +(o.x + dx).toFixed(3); w.y = +(o.y + dy).toFixed(3); } });
    // las uniones se mantienen: los que llegaban en L o en T se estiran o se acortan (con Alt se sueltan)
    seguirAlArrastrar(arrastre.foto, new Set([arrastre.id, ...arrastre.otros.map(o => o.id)]), ev.altKey);
    pedirDibujo();
  });
  const soltar = () => { umbral = null; if (arrHueco) { const mv = arrHueco.movio; arrHueco = null; destinoIman = null; if (mv) estado.cambiar(); armarPanelCal(); return; } if (arrAb) { const mv = arrAb.movio; arrAb = null; if (mv) estado.cambiar(); armarPanelCal(); return; } if (arrPunta) { const ar = arrPunta, w = estado.proyecto.muros.find(x => x.id === ar.id); arrPunta = null; cursor = null; destinoIman = null; if (ar.movio && w) { clavePrec = ''; estado.cambiar(); mensaje(`${ar.id}: ${fm(w.largo)} m de largo (antes ${fm(ar.m0.largo)}). Ctrl+Z deshace.`); } return; } if (arrastreNodo) { arrastreNodo = null; cursor = null; destinoIman = null; estado.cambiar(); return; } if (arrastre) { arrastre = null; estado.cambiar(); } if (arrastreV !== null) { arrastreV = null; estado.cambiar(); if (modo === 'silueta') armarPanelSil(); } };
  svg.addEventListener('pointerup', soltar);
  svg.addEventListener('pointercancel', soltar);
  svg.addEventListener('keydown', ev => {
    const paso = ev.shiftKey ? 1 : 0.05;
    const mov: Record<string, [number, number]> = { ArrowLeft: [-paso, 0], ArrowRight: [paso, 0], ArrowUp: [0, paso], ArrowDown: [0, -paso] };
    if (!mov[ev.key]) return;
    if (bajarSiGira()) { ev.preventDefault(); return; }
    const p = estado.proyecto;
    // varios elegidos o un grupo: se mueve todo junto (con sus cotas)
    const sel = !vaciaSel(estado.multi) ? estado.multi : estado.grupoSel ? { m: [], g: [estado.grupoSel] } : null;
    if (sel) {
      ev.preventDefault();
      const { ids } = resolverSel(p, sel);
      const fijo = p.muros.find(w => ids.has(w.id) && muroFijo(p, w));
      if (fijo) { mensaje(`${fijo.id} está en un grupo fijo en su lugar 📌.`); return; }
      let err: string | null = null;
      estado.cambiar(() => { err = aplicarOp(estado.proyecto, sel, { t: 'mover', dx: mov[ev.key][0], dy: mov[ev.key][1] }); });
      if (err) mensaje(err);
      return;
    }
    const m = p.muros.find((x: Muro) => x.id === estado.seleccion);
    if (!m) return;
    ev.preventDefault();
    if (muroBloqueado(p, m)) { mensaje(`${m.id} está bloqueado 🔒.`); return; }
    if (muroFijo(p, m)) { mensaje(`${m.id} está en un grupo fijo en su lugar 📌.`); return; }
    estado.cambiar(() => { aplicarOp(estado.proyecto, { m: compas(m), g: [] }, { t: 'mover', dx: mov[ev.key][0], dy: mov[ev.key][1] }); });
  });
  new ResizeObserver(dibujar).observe(svg);
  estado.suscribir(dibujar);
  estado.suscribirSeleccion(() => { refNodo = -1; clavePrec = ''; const m = estado.proyecto.muros.find(x => x.id === estado.seleccion); if (medGrupo && m?.grupo !== medGrupo) { medGrupo = null; panelMed.hidden = true; } dibujar(); });
  ponerModo('mover');
}
