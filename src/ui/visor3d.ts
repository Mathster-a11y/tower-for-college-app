/**
 * Etapa «Vista 3D» (al final del riel, debajo de Exoesqueleto): la torre en grande con estilos de dibujo (sombreado,
 * transparente, alambre, texturado, render y render parcial), color por dato, cámaras (perspectiva o paralela;
 * isométrica, dimétrica, trimétrica, planta, frente, contrafrente y laterales) con un cubo de orientación (caras A, A′, B, B′, arriba, abajo y esquinas), cortes en
 * planta y en alzado con el relleno de lo cortado, pisos separados, aislar y rayos X, elegir un muro tocándolo (y verlo
 * en la planta), vistas guardadas en el proyecto y la imagen para guardar. No cambia el cálculo.
 */
import * as THREE from 'three';
import { estado, fmt } from './estado';
import { h, hacerPlegable, type H } from './comp';
import { GRUPOS_REF, valeEn } from './referencias3d';
import { letraLienzo } from './tipografia';
import { completarPresentacion, datosColor, desplazamientoPiso, RAMPA_CSS, type ColorPor, type Estilo3D, type Presentacion3D, type Vista3D } from './presentacion3d';

const CLAVE = 'torre3d.visor3d';
const cfg: Presentacion3D = (() => {
  try { const g = JSON.parse(localStorage.getItem(CLAVE) ?? 'null'); if (g) return completarPresentacion(g); } catch { /* sin almacenamiento */ }
  return completarPresentacion(null);
})();
const guardar = () => { try { localStorage.setItem(CLAVE, JSON.stringify(cfg)); } catch { /* sin almacenamiento */ } };

type Api = {
  construir: () => void; encuadrar: () => void;
  elegirEn: (x: number, y: number) => { muro?: string; nivel?: number; punto: THREE.Vector3 } | null;
  camaraAhora: () => { pos: [number, number, number]; obj: [number, number, number]; zoom: number };
  ponerCamara: (c: { pos: [number, number, number]; obj: [number, number, number]; zoom: number }) => void;
  animarDesde: (c0: { pos: [number, number, number]; obj: [number, number, number]; zoom: number }) => void;
  orientacion: () => THREE.Quaternion;
  alCambiarCamara: (f: () => void) => void;
  recorrer: (i: number | null) => void;
  caminar: (adelante: number, costado: number, giro?: number, cabeceo?: number) => void;
  caminando: () => boolean;
};
/** el piso por el que se camina (índice del nivel), o null afuera */
let pisoRecorrido: number | null = null;
let mandos: H | null = null;
/** entra a un piso, cambia de piso o sale (null) */
function recorrer(i: number | null) {
  pisoRecorrido = i;
  api?.recorrer(i);
  if (mandos) mandos.hidden = i === null;
  estado.avisarPanel();
}
let caja: H | null = null;
let api: Api | null = null;
/** el nivel que se tocó en el 3D (para «Ver en la planta») */
let nivelTocado: number | null = null;
/** se aplica lo elegido: se rearma el 3D (y el panel, para que los botones digan lo que está puesto) */
// (avisarPanel ya rearma el 3D: la vista está suscripta al estado; antes se rearmaba dos veces por cambio)
function cambio(rearmarPanel = true) { guardar(); if (rearmarPanel) estado.avisarPanel(); else api?.construir(); }

const ESTILOS: [Estilo3D, string, string][] = [
  ['sombreado', 'Sombreado', 'Caras opacas con luz y las aristas; el vidrio de la fachada, transparente'],
  ['transparente', 'Transparente', 'Todo traslúcido con las aristas: se ve la estructura de adentro'],
  ['alambre', 'Alambre', 'Solo las aristas (sin caras)'],
  ['texturado', 'Texturado', 'Hormigón con encofrado en muros y losas; vidrio en la fachada'],
  ['render', 'Render', 'Texturas, sombras del sol sobre un suelo y luz más fotográfica (más lento)'],
];
const VISTAS: [Vista3D, string, string][] = [
  ['libre', 'Libre', 'La que dejes girando con el mouse'],
  ['iso', 'Isométrica', 'Los tres ejes con el mismo ángulo (35,26° desde el suelo)'],
  ['dimetrica', 'Dimétrica', 'Dos ejes iguales (a 45° en planta, 20,7° desde el suelo)'],
  ['trimetrica', 'Trimétrica', 'Los tres ejes distintos (a 30° en planta, 25° desde el suelo)'],
  ['planta', 'Planta', 'Desde arriba (la planta)'],
  ['frente', 'A', 'Cara A: desde el −y de la planta (la cara que recibe el viento A)'],
  ['contrafrente', 'A′', 'Cara A′: desde el +y de la planta (la de atrás del viento A)'],
  ['izquierda', 'B', 'Cara B: desde el −x de la planta (la cara que recibe el viento B)'],
  ['derecha', 'B′', 'Cara B′: desde el +x de la planta (la de atrás del viento B)'],
];

/** sección del panel, abierta de entrada (los controles se usan todo el tiempo); se recuerda si se pliega */
function seccion(titulo: string): { el: H; cuerpo: H } {
  const cuerpo = h('div', { class: 'cuerpo' });
  const cab = h('div', { class: 'cab' }, h('h3', {}, titulo), h('span', { class: 'plegar', 'aria-hidden': 'true' }, '▾'));
  const el = h('section', { class: 'seccion' }, cab, cuerpo);
  hacerPlegable(el, cab, `Vista 3D · ${titulo}`, false);
  return { el, cuerpo };
}

function seg<T extends string>(opciones: [T, string, string][], valor: T, elegir: (v: T) => void, clase = 'seg'): H {
  const s = h('div', { class: clase, role: 'group' });
  opciones.forEach(([v, t, ayuda]) => {
    const b = h('button', { type: 'button', 'aria-pressed': String(v === valor), title: ayuda }, t);
    b.addEventListener('click', () => elegir(v));
    s.append(b);
  });
  return s;
}

/** los niveles sobre el suelo, de abajo arriba (para los cortes y el render parcial) */
const nivelesOrden = () => [...estado.proyecto.niveles].sort((a, b) => a.cota - b.cota);
function selectorNivel(valor: number, alCambiar: (z: number) => void, etiqueta: string, desplaz = 0): H {
  const s = h('select', { 'aria-label': etiqueta });
  nivelesOrden().forEach(n => s.append(h('option', { value: String(n.cota) }, `${n.nombre} · ${fmt(n.cota, 2)} m`)));
  const cotas = nivelesOrden().map(n => n.cota);
  const cerca = cotas.reduce((a, c) => (Math.abs(c + desplaz - valor) < Math.abs(a + desplaz - valor) ? c : a), cotas[0] ?? 0);
  s.value = String(cerca);
  s.addEventListener('change', () => alCambiar(Number(s.value) + desplaz));
  return h('label', { class: 'fila-acciones' }, h('span', { class: 'nota' }, etiqueta), s);
}

export function panelVisor(c: H) {
  const p = estado.proyecto;
  const top = p.niveles[0]?.cota ?? 0, fondo = p.niveles[p.niveles.length - 1]?.cota ?? 0;
  const B = Math.max(1, ...p.niveles.map(n => n.B ?? 0)), L = Math.max(1, ...p.niveles.map(n => n.L ?? 0));
  c.append(h('p', { class: 'nota' }, 'La torre en grande para mirarla y presentarla: estilos de dibujo, cámaras, cortes en planta y en alzado. No cambia el proyecto ni el cálculo. Arrastrar gira, la rueda acerca y el doble clic encuadra.'));

  const estilo = seccion('Estilo');
  estilo.cuerpo.append(seg(ESTILOS, cfg.estilo, v => { cfg.estilo = v; cambio(); }));
  // color por dato: cada muro con el tono de un número de la app (una rampa de un solo tono)
  estilo.cuerpo.append(h('p', { class: 'nota' }, 'Color de los muros'),
    seg(COLORES, cfg.colorPor, v => { cfg.colorPor = v; cambio(); }, 'seg vistas-visor dos-col'));
  const dc = datosColor(cfg.colorPor);
  if (typeof dc === 'string') estilo.cuerpo.append(h('p', { class: 'nota aviso-loft' }, dc));
  else if (dc) {
    const barra = h('div', { class: 'escala-dato', 'aria-hidden': 'true' });
    barra.style.background = RAMPA_CSS;
    estilo.cuerpo.append(h('div', { class: 'leyenda-dato' }, h('b', {}, dc.titulo), barra,
      h('div', { class: 'extremos' }, h('span', {}, dc.min), h('span', {}, dc.max)), ...(dc.nota ? [h('small', {}, dc.nota)] : [])));
  }
  const parcial = h('input', { type: 'checkbox' }) as HTMLInputElement;
  parcial.checked = cfg.parcial.activo;
  parcial.addEventListener('change', () => {
    cfg.parcial.activo = parcial.checked;
    if (parcial.checked && cfg.parcial.z1 <= cfg.parcial.z0) { cfg.parcial.z0 = fondo; cfg.parcial.z1 = Math.min(top, fondo + 20); }
    cambio();
  });
  estilo.cuerpo.append(h('label', { class: 'fila-acciones', title: 'Solo una franja de la torre con el estilo elegido; el resto, transparente (para mostrar un tramo: la base, el cajón, la corona…)' }, parcial, h('span', {}, 'Render parcial: solo una franja de alturas')));
  if (cfg.parcial.activo) {
    estilo.cuerpo.append(
      selectorNivel(cfg.parcial.z0, z => { cfg.parcial.z0 = z; cambio(false); }, 'desde'),
      selectorNivel(cfg.parcial.z1, z => { cfg.parcial.z1 = z; cambio(false); }, 'hasta'));
  }

  // qué se ve: las mismas capas que los botones de abajo de la axonometría (losas, entrepiso, fachada, marcos…)
  const ve = seccion('Qué se ve');
  {
    const pp = estado.proyecto, conCarp = !!pp.paneleria || pp.niveles.some(n => n.carpinteria && n.carpinteria.length >= 3);
    const conEnt = !!(pp.entrepiso?.vigas?.length || pp.entrepiso?.abacos?.length || pp.entrepiso?.capiteles?.length);
    type Capa = 'losas' | 'entrepiso' | 'fachada' | 'marcos' | 'fuera' | 'exo' | 'viento';
    const lista: [Capa, string, string][] = [['losas', 'Losas', 'Las losas (con su espesor) y los ascensores y plenos'],
      ...(conEnt ? [['entrepiso', 'Entrepiso', 'Vigas, ábacos y capiteles'] as [Capa, string, string]] : []),
      ['fachada', 'Fachada', 'La piel de la torre con su panelería (apagada: la carpintería en vidrio liviano)'],
      ...(conCarp ? [['marcos', 'Marcos', 'Los perfiles de la carpintería: montantes, travesaños y parteluces (sin panelería, cada 1,5 m)'] as [Capa, string, string]] : []),
      ['fuera', 'Fuera del cálculo', 'Los muros que no entran al cálculo'], ...(pp.exo ? [['exo', 'Exoesqueleto', 'Las barras del exo'] as [Capa, string, string]] : []), ['viento', 'Viento', 'La flecha del viento']];
    const fila = h('div', { class: 'seg vistas-visor dos-col', role: 'group', 'aria-label': 'Capas del 3D' });
    lista.forEach(([k, t, tit]) => {
      const b = h('button', { type: 'button', title: tit, 'aria-pressed': String(!!estado.capas[k]) }, t) as HTMLButtonElement;
      b.addEventListener('click', () => { estado.capas[k] = !estado.capas[k]; b.setAttribute('aria-pressed', String(estado.capas[k])); document.dispatchEvent(new CustomEvent('torre:capas')); estado.avisarSeleccion(); });
      fila.append(b);
    });
    ve.cuerpo.append(fila);
  }
  const camara = seccion('Cámara');
  camara.cuerpo.append(
    seg([['perspectiva', 'Perspectiva', 'Como la ve el ojo: lo lejano, más chico'], ['paralela', 'Paralela', 'Sin fuga: las medidas paralelas se ven iguales (axonometría, planta y alzados)']] as ['perspectiva' | 'paralela', string, string][],
      cfg.proyeccion, v => { cfg.proyeccion = v; cambio(); }),
    h('p', { class: 'nota' }, 'Punto de vista'),
    seg(VISTAS, cfg.vista, v => irVista(v), 'seg vistas-visor'));
  const bEnc = h('button', { type: 'button', title: 'Vuelve al punto de vista elegido, con la torre entera' }, 'Encuadrar');
  bEnc.addEventListener('click', () => api?.encuadrar());
  camara.cuerpo.append(h('div', { class: 'fila-acciones' }, bEnc));

  const corte = seccion('Corte');
  corte.cuerpo.append(seg([['no', 'Sin corte', 'La torre entera'], ['planta', 'En planta', 'Un plano horizontal: se ve lo de abajo, con los muros cortados rellenos'], ['alzado', 'En alzado', 'Un plano vertical: la torre cortada de arriba abajo, con muros y losas cortados rellenos']] as ['no' | 'planta' | 'alzado', string, string][],
    cfg.corte.tipo, v => {
      cfg.corte.tipo = v;
      if (v === 'planta' && cfg.vista === 'libre') cfg.vista = 'libre';
      cambio();
    }));
  if (cfg.corte.tipo === 'planta') {
    corte.cuerpo.append(selectorNivel(cfg.corte.z, z => { cfg.corte.z = z; cambio(false); }, 'piso (corta a 1,20 m)', 1.2));
    const r = h('input', { type: 'range', min: String(fondo), max: String(top + 1), step: '0.05', value: String(cfg.corte.z), 'aria-label': 'Altura del corte' }) as HTMLInputElement;
    const et = h('span', { class: 'n' }, `z = ${fmt(cfg.corte.z, 2)} m`);
    r.addEventListener('input', () => { cfg.corte.z = Number(r.value); et.textContent = `z = ${fmt(cfg.corte.z, 2)} m`; guardar(); api?.construir(); });
    corte.cuerpo.append(h('label', { class: 'fila-acciones' }, h('span', { class: 'nota' }, 'altura'), r, et));
  }
  if (cfg.corte.tipo === 'alzado') {
    corte.cuerpo.append(seg([['y', 'Longitudinal', 'Un plano paralelo a x (corta la torre a lo largo de B)'], ['x', 'Transversal', 'Un plano paralelo a y (corta la torre a lo ancho, L)']] as ['x' | 'y', string, string][],
      cfg.corte.eje, v => { cfg.corte.eje = v; cfg.corte.pos = 0; cambio(); }));
    const ext = (cfg.corte.eje === 'x' ? B : L) / 2 + 1;
    const r = h('input', { type: 'range', min: String(-ext), max: String(ext), step: '0.05', value: String(cfg.corte.pos), 'aria-label': 'Posición del corte' }) as HTMLInputElement;
    const et = h('span', { class: 'n' }, `${cfg.corte.eje} = ${fmt(cfg.corte.pos, 2)} m`);
    r.addEventListener('input', () => { cfg.corte.pos = Number(r.value); et.textContent = `${cfg.corte.eje} = ${fmt(cfg.corte.pos, 2)} m`; guardar(); api?.construir(); });
    const bLado = h('button', { type: 'button', title: 'Muestra la otra mitad de la torre' }, '⇄ La otra mitad');
    bLado.addEventListener('click', () => { cfg.corte.lado = cfg.corte.lado === 1 ? -1 : 1; cambio(false); });
    corte.cuerpo.append(h('label', { class: 'fila-acciones' }, h('span', { class: 'nota' }, 'posición'), r, et), h('div', { class: 'fila-acciones' }, bLado));
  }
  // referencias del corte: botones por grupo (nombres, cotas, materiales, detalles); salen en la imagen
  if (cfg.corte.tipo !== 'no') {
    const tipo = cfg.corte.tipo, refs = cfg.refs;
    const ref = h('div', { class: 'refs-corte' });
    GRUPOS_REF.forEach(({ grupo, items }) => {
      const s = h('div', { class: 'seg vistas-visor', role: 'group', 'aria-label': grupo });
      items.forEach(([k, t, ayuda, donde]) => {
        const vale = valeEn(donde, tipo);
        const b = h('button', { type: 'button', 'aria-pressed': String(vale && !!refs[k]), title: vale ? ayuda : `${ayuda} (solo en el corte ${donde === 'planta' ? 'en planta' : 'en alzado'})` }, t) as HTMLButtonElement;
        b.disabled = !vale;
        b.addEventListener('click', () => { refs[k] = !refs[k]; cambio(); });
        s.append(b);
      });
      ref.append(h('p', { class: 'nota' }, grupo), s);
    });
    const todas = (v: boolean) => { GRUPOS_REF.forEach(g => g.items.forEach(([k, , , d]) => { if (valeEn(d, tipo)) cfg.refs[k] = v; })); cambio(); };
    const bT = h('button', { type: 'button', title: 'Prende todas las referencias de este corte' }, 'Todas'), bN = h('button', { type: 'button', title: 'Apaga todas: el corte limpio' }, 'Ninguna');
    bT.addEventListener('click', () => todas(true)); bN.addEventListener('click', () => todas(false));
    ref.append(h('div', { class: 'fila-acciones' }, bT, bN),
      h('p', { class: 'nota' }, cfg.separar > 0 ? 'Con los pisos separados no se dibujan: juntá los pisos para verlas.' : 'Se dibujan sobre el plano del corte y salen en «⤓ Guardar imagen» tal como se ven: prendé solo las que quieras en la imagen. No van al modelo de SketchUp ni al OBJ (son anotaciones del dibujo). Se guardan con cada vista.'));
    corte.cuerpo.append(h('h4', { class: 'sub-visor' }, 'Referencias del corte'), ref);
  }
  corte.cuerpo.append(h('p', { class: 'nota' }, 'Para ver el corte de frente: «En planta» con el punto de vista «Planta»; «En alzado» longitudinal con «Frente» y transversal con «Lateral izq.» (o «⇄ La otra mitad» y el lateral de enfrente).'));

  // pisos separados
  const pisos = seccion('Pisos separados');
  const rs = h('input', { type: 'range', min: '0', max: '12', step: '0.5', value: String(cfg.separar), 'aria-label': 'Separación entre pisos' }) as HTMLInputElement;
  const ets = h('span', { class: 'n' }, cfg.separar > 0 ? `${fmt(cfg.separar, 1)} m` : 'juntos');
  rs.addEventListener('input', () => { ets.textContent = Number(rs.value) > 0 ? `${fmt(Number(rs.value), 1)} m` : 'juntos'; });
  rs.addEventListener('change', () => { cfg.separar = Number(rs.value); cambio(false); });
  const bJuntar = h('button', { type: 'button', title: 'La torre como es' }, 'Juntar');
  bJuntar.addEventListener('click', () => { cfg.separar = 0; cambio(); });
  pisos.cuerpo.append(h('label', { class: 'fila-acciones' }, h('span', { class: 'nota' }, 'separación'), rs, ets), h('div', { class: 'fila-acciones' }, bJuntar),
    h('p', { class: 'nota' }, 'Cada nivel se abre del de abajo (la losa va con los muros de arriba): se ve qué muros llegan a cada nivel y dónde cambia la planta. Las barras del exo se estiran para seguir unidas.'));

  // elegir un muro (tocándolo en el 3D o en la planta), aislarlo y verlo en la planta
  const muro = seccion('Muro elegido');
  infoMuro = h('div', { class: 'info-muro-visor' });
  muro.cuerpo.append(h('p', { class: 'nota' }, 'Tocá un muro en el 3D para elegirlo (lo elegido en la planta también vale).'), infoMuro);
  pintarInfoMuro();

  // vistas guardadas en el proyecto
  const vistas = seccion('Vistas guardadas');
  const lista = estado.proyecto.vistas3d ?? [];
  const nombre = h('input', { type: 'text', id: 'visor-nombre-vista', placeholder: `Vista ${lista.length + 1}`, 'aria-label': 'Nombre de la vista', maxlength: '60' }) as HTMLInputElement;
  const bGuardar = h('button', { type: 'button', title: 'Guarda en el proyecto lo que se ve: estilo, color, cortes, pisos, lo aislado y la cámara' }, 'Guardar esta vista');
  bGuardar.addEventListener('click', () => {
    if (!api) return;
    const n = nombre.value.trim() || `Vista ${lista.length + 1}`;
    const v = { nombre: n, pr: JSON.parse(JSON.stringify(cfg)) as Record<string, unknown>, camara: api.camaraAhora() };
    estado.cambiar(p => { p.vistas3d = [...(p.vistas3d ?? []).filter(x => x.nombre !== n), v]; });
  });
  vistas.cuerpo.append(h('div', { class: 'fila-acciones' }, nombre, bGuardar));
  if (!lista.length) vistas.cuerpo.append(h('p', { class: 'nota' }, 'Todavía no hay vistas guardadas. Se guardan en el proyecto (viajan con el archivo) y no cambian el cálculo.'));
  lista.forEach((v, i) => {
    const bIr = h('button', { type: 'button', title: 'Vuelve a esta vista' }, v.nombre);
    bIr.addEventListener('click', () => irAVista(i));
    const bX = h('button', { type: 'button', class: 'quitar', title: `Borra la vista «${v.nombre}»`, 'aria-label': `Borrar ${v.nombre}` }, '✕');
    bX.addEventListener('click', () => estado.cambiar(p => { p.vistas3d = (p.vistas3d ?? []).filter((_, k) => k !== i); }));
    vistas.cuerpo.append(h('div', { class: 'fila-acciones vista-guardada' }, bIr, bX));
  });

  const imagen = seccion('Imagen');
  const bImg = h('button', { type: 'button', title: 'Guarda lo que se ve como PNG (para el informe o las láminas)' }, '⤓ Guardar imagen (PNG)');
  bImg.addEventListener('click', () => {
    const cv = caja?.querySelector('canvas');
    if (!cv) return;
    const a = document.createElement('a');
    a.href = cv.toDataURL('image/png');
    a.download = `${(estado.proyecto.nombre || 'torre').replace(/[^\w-]+/g, '_')}_3d_${cfg.estilo}_${cfg.vista}.png`;
    a.click();
  });
  imagen.cuerpo.append(h('div', { class: 'fila-acciones' }, bImg));

  // recorrido por dentro: un piso a la altura de los ojos
  const rec = seccion('Recorrido por dentro');
  {
    const ns = p.niveles.map((n, i) => ({ n, i })).filter(x => !x.n.sinLosa).sort((a, b) => a.n.cota - b.n.cota);
    const sel = h('select', { 'aria-label': 'Piso por recorrer' }) as HTMLSelectElement;
    ns.forEach(x => sel.append(new Option(`${x.n.nombre} (${fmt(x.n.cota, 2)} m)`, String(x.i))));
    const iPB = ns.find(x => x.n.cota >= -1e-6)?.i ?? ns[0]?.i ?? 0;
    sel.value = String(pisoRecorrido ?? iPB);
    sel.addEventListener('change', () => { if (pisoRecorrido !== null) recorrer(Number(sel.value)); });
    const bEntrar = h('button', { type: 'button', class: pisoRecorrido === null ? 'primario' : '' }, pisoRecorrido === null ? 'Entrar al piso' : 'Salir') as HTMLButtonElement;
    bEntrar.addEventListener('click', () => recorrer(pisoRecorrido === null ? Number(sel.value) : null));
    const cambiarPiso = (d: number) => { const k = ns.findIndex(x => x.i === (pisoRecorrido ?? Number(sel.value))), x = ns[Math.max(0, Math.min(ns.length - 1, k + d))]; if (x) { sel.value = String(x.i); recorrer(x.i); } };
    const bSub = h('button', { type: 'button', title: 'El piso de arriba' }, '↑ Subir'), bBaj = h('button', { type: 'button', title: 'El piso de abajo' }, '↓ Bajar');
    bSub.addEventListener('click', () => cambiarPiso(1)); bBaj.addEventListener('click', () => cambiarPiso(-1));
    rec.cuerpo.append(h('label', { class: 'fila-acciones' }, h('span', { class: 'nota' }, 'piso'), sel), h('div', { class: 'fila-acciones' }, bEntrar, ...(pisoRecorrido === null ? [] : [bSub, bBaj])),
      h('p', { class: 'nota' }, 'A 1,60 m del piso, como lo ve quien usa la torre. Arrastrá para mirar; W/S o ↑/↓ caminan, A/D de costado, ←/→ (o Q/E) giran, Mayús corre y la rueda avanza o retrocede. En tablet, los botones sobre el 3D. No se atraviesan muros ni columnas ni se cae por los huecos.'));
  }

  c.append(estilo.el, ve.el, camara.el, corte.el, rec.el, pisos.el, muro.el, vistas.el, imagen.el);
}

const COLORES: [ColorPor, string, string][] = [
  ['no', 'Por papel', 'Los colores de siempre (alma, ala, tubo…)'],
  ['espesor', 'Espesor', 'Del más delgado (claro) al más grueso (oscuro)'],
  ['parte', 'Parte del viento', 'J / ΣJ de la pieza de cada muro, en el viento elegido'],
  ['cuantia', 'Cuantía', 'Cuantía vertical necesaria del CIRSOC 201 (con CIRSOC o FEM)'],
];

/** vuelve a una vista guardada: lo que se ve y la cámara */
function irAVista(i: number) {
  const v = estado.proyecto.vistas3d?.[i];
  if (!v) return;
  Object.assign(cfg, completarPresentacion(v.pr as Partial<Presentacion3D>));
  guardar();
  api?.construir();
  api?.ponerCamara(v.camara);
  estado.avisarPanel();
}

// ------------------------------------------------------------------------------------------------ muro elegido
let infoMuro: H | null = null;
const nombreNivel = (z: number) => {
  const n = [...estado.proyecto.niveles].sort((a, b) => a.cota - b.cota).filter(x => x.cota <= z + 1e-6).pop();
  return n ? n.nombre : '—';
};
/** los muros de la pieza del muro en el viento elegido (o solo el muro, si no está en una pieza) */
function murosDePieza(id: string): { muros: string[]; nombre: string } {
  const p = estado.proyecto, m = p.muros.find(x => x.id === id);
  const pz = m ? (estado.dir === 'A' ? m.piezaA : m.piezaB) : '';
  if (!m || !pz) return { muros: m ? [m.id] : [], nombre: m ? `muro ${m.id}` : '' };
  return { muros: p.muros.filter(x => (estado.dir === 'A' ? x.piezaA : x.piezaB) === pz).map(x => x.id), nombre: `pieza ${pz} (viento ${estado.dir})` };
}
function pintarInfoMuro() {
  const el = infoMuro;
  if (!el) return;
  el.replaceChildren();
  const p = estado.proyecto, id = estado.seleccion, m = id ? p.muros.find(x => x.id === id) : undefined;
  const botones: H[] = [];
  const b = (t: string, ayuda: string, f: () => void) => { const x = h('button', { type: 'button', title: ayuda }, t); x.addEventListener('click', f); botones.push(x); };
  if (m) {
    const zTop = p.niveles[0]?.cota ?? 0, zFund = p.niveles[p.niveles.length - 1]?.cota ?? 0;
    const pz = estado.dir === 'A' ? m.piezaA : m.piezaB;
    el.append(h('p', {}, h('b', {}, `Muro ${m.id}`), ` · ${pz ? `pieza ${pz} en el viento ${estado.dir}` : `sin pieza en el viento ${estado.dir}`}`),
      h('p', { class: 'nota' }, `De ${nombreNivel(m.zDesde ?? zFund)} a ${nombreNivel(Math.min(m.zHasta ?? zTop, zTop))} · ${fmt(m.largo, 2)} × ${fmt(m.espesor, 2)} m${nivelTocado !== null ? ` · tocado en ${nombreNivel(nivelTocado)}` : ''}`));
    const aislarCon = (modo: 'aislar' | 'rayosx', q: { muros: string[]; nombre: string }) => { cfg.aislar = { modo, muros: q.muros, nombre: q.nombre }; cambio(); };
    b('Aislar el muro', 'Solo este muro; lo demás se oculta', () => aislarCon('aislar', { muros: [m.id], nombre: `muro ${m.id}` }));
    if (pz) b('Aislar la pieza', `Solo los muros de la pieza ${pz}`, () => aislarCon('aislar', murosDePieza(m.id)));
    b('Rayos X', 'La pieza (o el muro) opaca dentro de la torre casi transparente', () => aislarCon('rayosx', murosDePieza(m.id)));
    b('Ver en la planta', 'Va a Diseño con este muro elegido, en el nivel que tocaste', () => {
      if (nivelTocado !== null) {
        const iPB = p.niveles.reduce((k, x, i) => (x.cota >= 0 ? i : k), -1);
        const n = [...p.niveles].sort((a2, b2) => a2.cota - b2.cota).filter(x => x.cota <= nivelTocado! + 1e-6).pop();
        estado.nivelPlanta = !n || Math.abs(n.cota - (p.niveles[iPB]?.cota ?? 0)) < 1e-6 ? null : n.cota;
      }
      document.dispatchEvent(new CustomEvent('torre:ir-etapa', { detail: 'diseno' }));
    });
  } else el.append(h('p', { class: 'nota' }, 'No hay ningún muro elegido.'));
  if (cfg.aislar.modo !== 'no' && cfg.aislar.muros.length) {
    el.append(h('p', { class: 'nota' }, `${cfg.aislar.modo === 'aislar' ? 'Aislado' : 'En rayos X'}: ${cfg.aislar.nombre}.`));
    b('Mostrar todo', 'Vuelve a mostrar toda la torre', () => { cfg.aislar = { modo: 'no', muros: [], nombre: '' }; cambio(); });
  }
  if (estado.nivelPlanta !== null) {
    el.append(h('p', { class: 'nota' }, `El nivel que se ve en la planta (${nombreNivel(estado.nivelPlanta)}) está marcado en el 3D.`));
    b('Quitar la marca del nivel', 'Saca la marca del nivel de la planta en el 3D', () => { estado.nivelPlanta = null; estado.avisarSeleccion(); });
  }
  if (botones.length) el.append(h('div', { class: 'fila-acciones' }, ...botones));
}
let oyendoSeleccion = false;

// ------------------------------------------------------------------------------------------------ cubo de orientación
/**
 * Cubo de orientación (pedido del usuario, 30/11, con su dibujo y su geometría): un cubo de lado a cortado por una esfera
 * del mismo centro de radio r = √((a/2)² + (a/2)²) = a/√2. Cada cara del cubo queda como un disco plano de radio a/2
 * (A, A′, B, B′, Arriba y Abajo) y los discos de dos caras vecinas se tocan en el medio de su arista; las esquinas
 * quedan redondeadas por la esfera (el verde). Se dibuja trazando un rayo por cada punto contra ese sólido, con luz.
 * Tocar una cara lleva a esa vista; tocar una esquina, a la isométrica desde esa esquina. La cámara gira hasta la vista
 * nueva (no salta). Colores sin rojo ni azul (en la app son tracción y compresión).
 */
type Polo = { vista: Vista3D; txt: string; d: [number, number, number]; cls: string; t: string };
const POLOS: Polo[] = [
  { vista: 'planta', txt: 'Planta', d: [0, 1, 0], cls: 'up', t: 'Planta: desde arriba' },
  { vista: 'abajo', txt: 'Abajo', d: [0, -1, 0], cls: 'up', t: 'Desde abajo' },
  { vista: 'frente', txt: 'A', d: [0, 0, 1], cls: 'a', t: 'Cara A (recibe el viento A)' },
  { vista: 'contrafrente', txt: 'A′', d: [0, 0, -1], cls: 'a2', t: 'Cara A′ (atrás del viento A)' },
  { vista: 'izquierda', txt: 'B', d: [-1, 0, 0], cls: 'b', t: 'Cara B (recibe el viento B)' },
  { vista: 'derecha', txt: 'B′', d: [1, 0, 0], cls: 'b2', t: 'Cara B′ (atrás del viento B)' },
];
/** el «arriba» del rótulo de cada cara (las laterales: el cielo; la planta: hacia A′, como la vista Planta; abajo: hacia A) */
const ARRIBA_CARA: Partial<Record<Vista3D, THREE.Vector3>> = { planta: new THREE.Vector3(0, 0, -1), abajo: new THREE.Vector3(0, 0, 1) };
/** la esfera tiene radio 1; el medio lado del cubo es a/2 = r/√2 */
const MEDIO_LADO = Math.SQRT1_2;
function nombreEsquina(sx: number, sy: number, sz: number) {
  return `Isométrica desde la esquina ${sz > 0 ? 'A' : 'A′'}–${sx < 0 ? 'B' : 'B′'}, ${sy > 0 ? 'desde arriba' : 'desde abajo'}`;
}
/**
 * el rayo de la cámara (paralelo) que pasa por (x, y) de la pantalla, con la esfera de radio 1 en el centro: dónde
 * entra al sólido (cubo ∩ esfera), por qué superficie (el índice de la cara en POLOS, o −1 si entra por la esfera) y la
 * normal ahí, en el mundo; null si no lo toca
 */
function trazarCubo(x: number, y: number, q: THREE.Quaternion, o: THREE.Vector3, d: THREE.Vector3): { cara: number; p: THREE.Vector3; n: THREE.Vector3 } | null {
  o.set(x, y, 3).applyQuaternion(q); d.set(0, 0, -1).applyQuaternion(q);
  // esfera: |o + t d|² = 1
  const bb = o.dot(d), c = o.lengthSq() - 1, disc = bb * bb - c;
  if (disc < 0) return null;
  const s = Math.sqrt(disc);
  let t0 = -bb - s, t1 = -bb + s, cara = -1;
  // las tres franjas del cubo |p_i| ≤ a/2
  const oa = [o.x, o.y, o.z], da = [d.x, d.y, d.z], h = MEDIO_LADO;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(da[i]) < 1e-12) { if (Math.abs(oa[i]) > h) return null; continue; }
    const ta = (-h - oa[i]) / da[i], tb = (h - oa[i]) / da[i], ent = Math.min(ta, tb), sal = Math.max(ta, tb);
    if (ent > t0) {
      t0 = ent;
      // entra por la cara −h si el rayo va hacia +, por la +h si va hacia −
      const signo = da[i] > 0 ? -1 : 1;
      cara = i === 0 ? (signo > 0 ? 5 : 4) : i === 1 ? (signo > 0 ? 0 : 1) : (signo > 0 ? 2 : 3);
    }
    t1 = Math.min(t1, sal);
  }
  if (t0 > t1) return null;
  const p = o.clone().addScaledVector(d, t0);
  const n = cara >= 0 ? new THREE.Vector3(...POLOS[cara].d) : p.clone().normalize();
  return { cara, p, n };
}
function esferaVistas(): { el: H; actualizar: () => void } {
  const T = 60;
  const cv = document.createElement('canvas');
  cv.className = 'esfera-svg'; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Cubo de orientación');
  const g = cv.getContext('2d')!;
  const el = h('div', { class: 'esfera-nav', role: 'group', 'aria-label': 'Cubo de orientación: tocá una cara o una esquina' });
  el.append(cv as unknown as H);
  // botones invisibles para el teclado y los lectores de pantalla
  const acc = h('div', { class: 'esfera-acc' });
  POLOS.forEach(p => { const b = h('button', { type: 'button', title: p.t }, p.txt); b.addEventListener('click', () => irVista(p.vista)); acc.append(b); });
  el.append(acc);
  let resaltado = '';
  const o = new THREE.Vector3(), dd = new THREE.Vector3();
  /** el radio de la esfera en px del elemento (el cubo entero entra en el lienzo) */
  const RT = T / 2 - 2;
  const queHay = (px: number, py: number): { vista: Vista3D; t: string } | null => {
    const r = trazarCubo((px - T / 2) / RT, -(py - T / 2) / RT, api?.orientacion() ?? new THREE.Quaternion(), o, dd);
    if (!r) return null;
    if (r.cara >= 0) return { vista: POLOS[r.cara].vista, t: POLOS[r.cara].t };
    const sx = r.p.x >= 0 ? 1 : -1, sy = r.p.y >= 0 ? 1 : -1, sz = r.p.z >= 0 ? 1 : -1;
    return { vista: `esq${sx > 0 ? '+' : '-'}${sy > 0 ? '+' : '-'}${sz > 0 ? '+' : '-'}` as Vista3D, t: nombreEsquina(sx, sy, sz) };
  };
  const coords = (e: MouseEvent): [number, number] => { const r = cv.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * T, ((e.clientY - r.top) / r.height) * T]; };
  cv.addEventListener('pointermove', e => {
    const q = queHay(...coords(e));
    cv.style.cursor = q ? 'pointer' : 'default';
    cv.title = q?.t ?? '';
    const k = q?.vista ?? '';
    if (k !== resaltado) { resaltado = k; actualizar(); }
  });
  cv.addEventListener('pointerleave', () => { if (resaltado) { resaltado = ''; actualizar(); } });
  cv.addEventListener('click', e => { const q = queHay(...coords(e)); if (q) irVista(q.vista); });
  /** un color de CSS como [r, g, b] */
  const rgb = (v: string, def: string): [number, number, number] => {
    g.fillStyle = def; g.fillStyle = getComputedStyle(el).getPropertyValue(v).trim() || def;
    const c = g.fillStyle as string;
    if (c.startsWith('#')) return [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)) as [number, number, number];
    const m = c.match(/[\d.]+/g) ?? ['0', '0', '0']; return [+m[0], +m[1], +m[2]];
  };
  const qInv = new THREE.Quaternion(), v = new THREE.Vector3(), L = new THREE.Vector3(-0.45, 0.55, 0.7).normalize(), vL = new THREE.Vector3();
  const actualizar = () => {
    if (!api) return;
    const dpr = Math.min(3, Math.max(1, Math.round(devicePixelRatio || 1))), N = T * dpr;
    if (cv.width !== N) { cv.width = cv.height = N; }
    const q = api.orientacion();
    qInv.copy(q).invert();
    // la luz viene de arriba a la izquierda de la pantalla: se pasa al mundo
    vL.copy(L).applyQuaternion(q);
    // los colores de la app (estilo.css, .esfera-nav): caras como los campos, esquinas como los encabezados
    const verde = rgb('--esf', '#e6eaee'), up = rgb('--esf-up', '#ffffff'), a = rgb('--esf-a', '#ffffff'), b = rgb('--esf-b', '#f7f8f9');
    const borde = rgb('--esf-borde', '#b3bcc5'), resalte = rgb('--esf-resalte', '#ef9f27');
    const tinta = getComputedStyle(el).getPropertyValue('--esf-tinta').trim() || '#1f2328';
    // la cara de atrás de cada par, un poco más oscura (A′ y B′; en el tema oscuro, un poco más clara)
    const claro = (up[0] + up[1] + up[2]) / 3 > 128;
    const osc = (c: [number, number, number]) => c.map(x => (claro ? x * 0.92 : Math.min(255, x * 1.12 + 6))) as [number, number, number];
    const col = [up, up, a, osc(a), b, osc(b)];
    const R = RT * dpr, img = g.createImageData(N, N), d = img.data;
    const iRes = POLOS.findIndex(p => p.vista === resaltado), esqRes = resaltado.startsWith('esq') ? resaltado : '';
    // primero qué superficie ve cada punto (con 2 × 2 muestras para suavizar los bordes) y después el color
    const clase = new Int8Array(N * N).fill(-9);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      let cr = 0, cg = 0, cb = 0, nOk = 0, k0 = -9;
      for (let sj = 0; sj < 2; sj++) for (let si = 0; si < 2; si++) {
        const x = (i + 0.25 + 0.5 * si - N / 2) / R, y = -(j + 0.25 + 0.5 * sj - N / 2) / R;
        const r = trazarCubo(x, y, q, o, dd);
        if (!r) continue;
        nOk++;
        if (k0 === -9) k0 = r.cara;
        let c: [number, number, number] = r.cara >= 0 ? col[r.cara] : verde;
        // luz suave y pareja (la app es plana): poco sombreado y un brillo apenas en las esquinas
        const lam = Math.max(0, r.n.dot(vL)), luz = claro ? 0.86 + 0.16 * lam : 0.9 + 0.3 * lam;
        const f = luz + (r.cara < 0 ? 0.08 * Math.pow(lam, 20) : 0);
        const esq = r.cara < 0 ? `esq${r.p.x >= 0 ? '+' : '-'}${r.p.y >= 0 ? '+' : '-'}${r.p.z >= 0 ? '+' : '-'}` : '';
        // lo que está bajo el mouse, con el color de lo elegido de la app
        if ((r.cara >= 0 && r.cara === iRes) || (esq && esq === esqRes)) c = c.map((x, k) => x * 0.45 + resalte[k] * 0.55) as [number, number, number];
        cr += Math.min(255, c[0] * f); cg += Math.min(255, c[1] * f); cb += Math.min(255, c[2] * f);
      }
      if (!nOk) continue;
      const o4 = (j * N + i) * 4;
      d[o4] = cr / nOk; d[o4 + 1] = cg / nOk; d[o4 + 2] = cb / nOk; d[o4 + 3] = (255 * nOk) / 4;
      clase[j * N + i] = k0;
    }
    // las aristas: donde cambia la superficie (disco ↔ esfera) y el contorno, con el color de borde de la app
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = clase[j * N + i]; if (k === -9) continue;
      const vec = [clase[j * N + i + 1], clase[(j + 1) * N + i], clase[j * N + i - 1], clase[(j - 1) * N + i]];
      if (i + 1 >= N || j + 1 >= N || i < 1 || j < 1 || vec.some(x => x !== k && x !== undefined)) {
        const o4 = (j * N + i) * 4, k2 = vec.some(x => x === -9) ? 0.95 : 0.8;
        for (let m = 0; m < 3; m++) d[o4 + m] = d[o4 + m] * (1 - k2) + borde[m] * k2;
        d[o4 + 3] = Math.max(d[o4 + 3], 200);
      }
    }
    g.putImageData(img, 0, 0);
    // los nombres de las caras, impresos sobre el plano de su disco: se acortan con la cara vista de costado y giran con
    // ella. Cada cara tiene su «arriba» (el cielo en las laterales; hacia A′ en la planta, como la vista Planta; hacia A
    // abajo) y su derecha = arriba × normal, así se leen derecho (nunca espejados) mirando desde afuera.
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = tinta;
    const sc = (R * MEDIO_LADO) / 100;                               // 100 unidades = el radio del disco
    POLOS.forEach(p => {
      const n = v.set(...p.d), arriba = ARRIBA_CARA[p.vista] ?? new THREE.Vector3(0, 1, 0);
      const der = arriba.clone().cross(n);
      const nc = n.clone().applyQuaternion(qInv);
      if (nc.z < 0.12) return;                                       // casi de canto: no se lee
      const dc = der.applyQuaternion(qInv), ac = arriba.clone().applyQuaternion(qInv);
      // texto: +x = derecha de la cara, +y (del lienzo) = abajo de la cara
      g.setTransform(sc * dc.x, -sc * dc.y, -sc * ac.x, sc * ac.y, N / 2 + R * MEDIO_LADO * nc.x, N / 2 - R * MEDIO_LADO * nc.y);
      g.globalAlpha = Math.min(1, (nc.z - 0.12) / 0.25);
      g.font = letraLienzo(p.txt.length > 2 ? 40 : 86, 600);
      g.fillText(p.txt, 0, 4);
    });
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1;
  };
  return { el, actualizar };
}
function irVista(v: Vista3D) {
  const c0 = api?.camaraAhora();
  cfg.vista = v;
  // las axonometrías, la planta y los alzados se dibujan en paralela (se puede volver a perspectiva)
  if (v !== 'libre') cfg.proyeccion = 'paralela';
  cambio();
  api?.encuadrar();
  if (c0) api?.animarDesde(c0);
}

export function centroVisor(c: H) {
  if (!caja) {
    caja = h('div', { class: 'vista3d grande visor3d' });
    const v = caja;
    const cubo = esferaVistas();
    requestAnimationFrame(() => {
      void import('./vista3d').then(m => {
        api = (m.montar3D(v, { deformada: () => false, roto: () => null, etiquetas: false, presentacion: () => cfg }) as Api | undefined) ?? null;
        if (!api) return;
        v.append(cubo.el);
        api.alCambiarCamara(cubo.actualizar);
        cubo.actualizar();
      });
    });
    // mandos del recorrido (tablet): caminar y girar con botones; mantener apretado repite
    mandos = h('div', { class: 'mandos-recorrido', role: 'group', 'aria-label': 'Caminar' });
    mandos.hidden = pisoRecorrido === null;
    const boton = (t: string, ayuda: string, f: () => void) => {
      const b = h('button', { type: 'button', title: ayuda, 'aria-label': ayuda }, t);
      let rep = 0;
      const parar = () => { clearInterval(rep); rep = 0; };
      b.addEventListener('pointerdown', ev => { ev.preventDefault(); ev.stopPropagation(); f(); parar(); rep = window.setInterval(f, 60); });
      ['pointerup', 'pointerleave', 'pointercancel'].forEach(e => b.addEventListener(e, parar));
      return b;
    };
    mandos.append(
      boton('⟲', 'Girar a la izquierda', () => api?.caminar(0, 0, -0.06)), boton('▲', 'Adelante', () => api?.caminar(0.25, 0)), boton('⟳', 'Girar a la derecha', () => api?.caminar(0, 0, 0.06)),
      boton('◀', 'Paso a la izquierda', () => api?.caminar(0, -0.2)), boton('▼', 'Atrás', () => api?.caminar(-0.25, 0)), boton('▶', 'Paso a la derecha', () => api?.caminar(0, 0.2)));
    v.append(mandos);
    // tocar (sin arrastrar) elige el muro; tocar el fondo suelta la elección
    let ini: { x: number; y: number; id: number } | null = null;
    v.addEventListener('pointerdown', e => { ini = (e.target as Element).closest('.esfera-nav') || e.button !== 0 ? null : { x: e.clientX, y: e.clientY, id: e.pointerId }; });
    v.addEventListener('pointerup', e => {
      const a = ini; ini = null;
      if (!a || a.id !== e.pointerId || Math.hypot(e.clientX - a.x, e.clientY - a.y) > 6 || !api) return;
      const r = api.elegirEn(e.clientX, e.clientY);
      // con pisos separados, la altura tocada se lleva a la de la torre junta
      nivelTocado = r ? (r.nivel ?? alturaReal(r.punto.y)) : null;
      estado.elegir(r?.muro ?? null);
      pintarInfoMuro();
    });
    v.addEventListener('pointercancel', () => { ini = null; });
  }
  if (!oyendoSeleccion) { oyendoSeleccion = true; estado.suscribirSeleccion(() => pintarInfoMuro()); }
  c.append(caja);
}
/** la altura en la torre junta de un punto de la torre con los pisos separados */
function alturaReal(y: number): number {
  if (!(cfg.separar > 0)) return y;
  const cotas = [...new Set(estado.proyecto.niveles.map(n => n.cota))].sort((a, b) => a - b);
  let z = cotas[0] ?? y;
  for (const c of cotas) { const d = desplazamientoPiso(cotas, cfg.separar, c); if (c + d <= y + 1e-6) z = y - d; }
  return z;
}
