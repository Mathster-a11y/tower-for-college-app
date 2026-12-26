/**
 * Herramientas de colocación de la planta (panel «Colocar») y cotas de medición («Cotas»).
 *
 * Colocar: mover y copiar con punto base, girar de a 90°, simetría, escalar, matrices rectangular, polar y sobre un
 * camino, alinear y distribuir, y caminos (dibujar con rectas y arcos, unir tramos, tomar del CAD).
 * Cotas: horizontales, verticales o alineadas, pegadas a los nodos de los muros (siguen al muro), y las medidas del
 * elemento elegido.
 */
import { diagridCircular, radioEn } from '../engine/diagridCircular';
import { geometriaExo } from './exo';
import { separacionEje } from '../engine/exo';
import { marcaIman, type ImanTangente } from './imanTangente';
import { estado, fmt } from './estado';
import { agregarVecino } from '../viento/contexto';
import { medidasNiveles } from '../engine/perfilTorre';
import { confirmar } from './tarjeta';
import type { Camino, Cota } from '../engine/modelo';
import type { Justificacion } from '../engine/colocar';
import { circulo, elipse, poligonoRegular, rectangulo } from '../engine/contorno';
import { caminoSilueta, type Punto } from '../engine/silueta';
import {
  alinear, aplicar, bulgeTresPuntos, caja, cajaSel, caminoDesdeCAD, copiarCon, distribuir, invertirCamino, largoCamino, matrizCamino, matrizPolar,
  matrizRect, muroSobreCamino, tangenteFinal, bulgeTangente, perfilDesdeCamino, perfilSobreCamino, girarLibre, puntosCamino, resolver, unirCaminos, vacia, type Alineacion, type EjeSimetria, type Operacion, type Seleccion,
} from '../engine/colocar';
import { centroRadial } from './guias';
import { cotaDesdeCursor, geometria, idCota, puntoCota } from '../engine/cotas';
import { alargar, desfasar, esquina, partir, unir } from '../engine/editar';
import { ancestros, grupoPorId, motivoNoEditable } from '../engine/grupos';

export interface Vista { X: (x: number) => number; Y: (y: number) => number; escala: number }
export interface ApiPlanta {
  svg: SVGSVGElement;
  dock: HTMLElement;
  el: <K extends keyof SVGElementTagNameMap>(tag: K, attrs?: Record<string, string | number>, txt?: string) => SVGElementTagNameMap[K];
  aMundo: (ev: PointerEvent) => Punto;
  /** «desde»: el punto fijo del tramo recto que se dibuja (con él se ofrecen los contactos tangentes y perpendiculares) */
  pegar: (ev: PointerEvent, desde?: Punto, caras?: boolean) => { p: Punto; id?: string; tg?: ImanTangente | null };
  dibujar: () => void;
  pedirDibujo: () => void;
  mensaje: (t: string) => void;
  /** lo elegido en la planta (selección múltiple, grupo o muro con su pieza) */
  seleccion: () => Seleccion;
  /** la planta deja de reaccionar a los toques (true) o vuelve a «Mover» (false) */
  activar: (on: boolean) => void;
  /** dónde va la carta chica de la herramienta en uso (el renglón de órdenes, o la planta) */
  lugarCompacto?: () => HTMLElement;
  /** lleva la vista para que el punto quede en el centro, si está tapado o fuera de la pantalla */
  centrarEn?: (x: number, y: number) => void;
}

type Herr = null | 'cota' | 'mover' | 'copiar' | 'girar' | 'espejar' | 'escalar' | 'centro-polar' | 'camino' | 'cad' | 'desfase' | 'alargar' | 'partir' | 'unir' | 'esquina' | 'girar-libre' | 'medir' | 'forma';
const num = (t: string) => { const v = parseFloat(t.replace(',', '.')); return isFinite(v) ? v : NaN; };
const r3 = (v: number) => Math.round(v * 1000) / 1000;

export function montarColocar(api: ApiPlanta) {
  const { svg, el } = api;
  let herr: Herr = null;
  let vista: Vista = { X: x => x, Y: y => y, escala: 1 };
  /** puntos tomados en la operación en curso y el cursor (con imán) */
  let pts: { p: Punto; id?: string }[] = [];
  let cursor: Punto | null = null;
  // opciones
  const op = { vinculada: false, copias: 1, giro: 1 as 1 | 2 | 3, conservar: true, factor: 2, espesor: false, alineada: false, verCotas: true, cotasElegido: true,
    matriz: 'rect' as 'rect' | 'polar' | 'camino', filas: 2, cols: 3, dx: 3.6, dy: 3.6, n: 6, total: 360, girarCopias: true, cx: 0, cy: 0, /** el centro lo eligió el usuario (si no, el de los ejes radiales) */ centroPropio: false,
    curva: false, dDesf: 0.6, angLibre: 30, espCam: 0.25, camino: '', porPaso: false, paso: 3.6, nCam: 5, d0: 0, d1: 0, tangente: false, arco: false, arcoTg: true,
    forma: 'rect' as 'rect' | 'circulo' | 'poligono' | 'elipse', lados: 6, formaQue: 'perfil' as 'perfil' | 'muro' | 'camino' | 'vecino', altVecino: 30, muroCurvo: false, justCam: ((): Justificacion => { try { const v = localStorage.getItem('torre3d.refDib'); return v === 'izq' || v === 'der' ? v : 'eje'; } catch { return 'eje'; } })() };
  let caminoNuevo: { v: Camino['v']; paso?: Punto; ctrl?: Punto[] } | null = null;
  const caminosSel = new Set<string>();
  let cotaSel: string | null = null;
  /** muros tocados en la edición en curso (desfase, alargar, unir, esquina) */
  let tocados: { id: string; q: Punto }[] = [];
  /** distancia tipeada (mover y copiar después del punto base) */
  let tipeo = '';
  const muroBajo = (ev: PointerEvent) => ((ev.target as Element).closest?.('g.muro') as SVGGElement | null)?.dataset.id;
  /** dirección del punto base al cursor, redondeada a 45° (como el rastreo polar de CAD) */
  const dir45 = (a: Punto, b: Punto) => { const ang = Math.round(Math.atan2(b.y - a.y, b.x - a.x) / (Math.PI / 4)) * (Math.PI / 4); return { x: Math.cos(ang), y: Math.sin(ang) }; };

  // ---------------------------------------------------------------- botones de la barra
  const bColocar = document.createElement('button'); bColocar.type = 'button'; bColocar.textContent = 'Colocar';
  bColocar.title = 'Mover y copiar con punto base, girar, simetría, escalar, matrices (rectangular, polar, sobre un camino), alinear y caminos';
  const bCotas = document.createElement('button'); bCotas.type = 'button'; bCotas.textContent = 'Cotas';
  bCotas.title = 'Cotas de medición: tocá dos puntos (se pegan a los nodos de los muros) y después dónde va la línea de cota';
  let panelAbierto: 'colocar' | 'cotas' | null = null;
  /** la herramienta se abrió desde la barra de transformaciones: al terminar se cierra todo (no queda el panel grande) */
  let desdeBarra = false;
  const abrir = (q: typeof panelAbierto) => {
    panelAbierto = panelAbierto === q ? null : q;
    if (panelAbierto) document.dispatchEvent(new CustomEvent('torre:panel-planta', { detail: 'colocar' }));
    panel.classList.remove('plegado');
    poner(panelAbierto === 'cotas' ? 'cota' : null);
    armar();
  };
  document.addEventListener('torre:panel-planta', ev => { if ((ev as CustomEvent).detail !== 'colocar' && (panelAbierto || herr)) { panelAbierto = null; herr = null; pts = []; caminoNuevo = null; svg.classList.remove('colocando'); armar(); } });
  bColocar.addEventListener('click', () => abrir('colocar'));
  bCotas.addEventListener('click', () => abrir('cotas'));

  const panel = document.createElement('div');
  panel.className = 'calco-panel colocar-panel';
  panel.hidden = true;
  api.dock.appendChild(panel);

  const poner = (h: Herr) => {
    if (!h && desdeBarra) { desdeBarra = false; if (panelAbierto === 'colocar') panelAbierto = null; }
    herr = h; pts = []; tocados = []; selCopia = null; tipeo = ''; cursor = null; caminoNuevo = h === 'camino' ? { v: [] } : null;
    api.activar(!!h);
    svg.classList.toggle('colocando', !!h);
    api.dibujar();
    armar();
  };
  const salir = () => { panelAbierto = null; poner(null); };

  const instruccion = (): string => {
    switch (herr) {
      case 'cota': return pts.length === 0 ? 'Cota: tocá el primer punto (se pega a esquinas, medios y centros).' : pts.length === 1 ? 'Tocá el segundo punto.' : 'Tocá dónde va la línea de cota.';
      case 'mover': case 'copiar': return pts.length === 0 ? `${herr === 'mover' ? 'Mover' : 'Copiar'}: tocá el punto base.` : tipeo ? `Distancia: ${tipeo} m · Enter aplica en la dirección del cursor (de a 45°).` : 'Tocá el destino (con imán) o escribí la distancia y Enter.';
      case 'desfase': return tocados.length ? `Tocá de qué lado va la copia (a ${fmt(op.dDesf)} m).` : `Desfase: tocá el muro (copia paralela a ${fmt(op.dDesf)} m).`;
      case 'alargar': return tocados.length ? 'Tocá hasta dónde llega (una guía, otro muro o un punto).' : 'Alargar o recortar: tocá el muro cerca de la punta que cambia.';
      case 'partir': return 'Partir: tocá el muro donde se corta.';
      case 'unir': return tocados.length ? 'Tocá el segundo tramo (alineado y del mismo espesor).' : 'Unir: tocá el primer tramo.';
      case 'esquina': return tocados.length ? 'Tocá el segundo muro (perpendicular).' : 'Esquina: tocá el muro que pasa de largo.';
      case 'girar': return 'Girar: tocá el centro del giro.';
      case 'girar-libre': return `Girar ${fmt(op.angLibre, 1)}°: tocá el centro del giro.`;
      case 'medir': return pts.length ? 'Tocá el segundo punto.' : 'Medir: tocá el primer punto.';
      case 'espejar': return pts.length === 0 ? 'Simetría: tocá el primer punto del eje.' : 'Tocá el segundo punto del eje (queda horizontal, vertical o a 45°).';
      case 'escalar': return 'Escalar: tocá el punto base.';
      case 'centro-polar': return 'Tocá el centro de la matriz polar.';
      case 'camino': return op.curva && caminoNuevo?.v.length ? `Bézier: tocá el ${['primer punto de control', 'segundo punto de control', 'final de la curva'][caminoNuevo.ctrl?.length ?? 0]}.` : op.arco ? (op.arcoTg && caminoNuevo && tangenteFinal(caminoNuevo.v) ? 'Arco tangente: tocá el final del arco · Enter termina.' : caminoNuevo?.paso ? 'Arco: tocá el final del arco.' : caminoNuevo?.v.length ? 'Arco: tocá un punto por donde pasa.' : 'Tocá el inicio del camino.') : caminoNuevo?.v.length ? 'Tocá el próximo punto · Enter o doble toque termina · Esc cancela.' : 'Tocá el inicio del camino.';
      case 'forma': return pts.length ? (op.forma === 'rect' ? 'Tocá la esquina opuesta.' : op.forma === 'elipse' ? 'Tocá una esquina de la caja de la elipse.' : op.forma === 'circulo' ? 'Tocá un punto del borde (el radio).' : 'Tocá un vértice (radio y giro del polígono).') : op.forma === 'rect' ? 'Rectángulo: tocá una esquina.' : 'Tocá el centro.';
      case 'cad': return 'Tocá una línea, arco o polilínea del dibujo de CAD para pasarla a camino.';
      default: return '';
    }
  };

  /** el paso que sigue, en el pie y en la carta (antes la carta se quedaba en el primero) */
  const decir = () => { const t = instruccion(); api.mensaje(t); const p = panel.querySelector('.col-instr'); if (p) p.textContent = t; };

  // ---------------------------------------------------------------- ejecutar
  const hacer = (f: () => string | null | void, ok: string) => {
    let err: string | null | void = null;
    estado.cambiar(() => { err = f(); });
    estado.limpiarGrupos();
    api.mensaje(err || estado.avisoGrupos || ok);
    estado.avisarPanel();
  };
  /** al copiar varias veces seguidas, el original de la primera copia (si quedó como grupo, la selección ya no sirve) */
  let selCopia: Seleccion | null = null;
  const sel = () => selCopia ?? api.seleccion();
  const conSel = (f: (s: Seleccion) => string | null | void, ok: string) => {
    const s = sel();
    if (vacia(s)) { api.mensaje('Primero elegí qué colocar: un muro, un grupo, o varios con el lazo.'); return; }
    hacer(() => f(s), ok);
  };
  const operar = (o: Operacion, copia: boolean) => conSel(s => {
    if (!copia) return aplicar(estado.proyecto, s, o);
    const n = o.t === 'mover' ? Math.max(1, Math.round(op.copias)) : 1;
    for (let k = 1; k <= n; k++) {
      const oo: Operacion = o.t === 'mover' ? { t: 'mover', dx: r3(o.dx * k), dy: r3(o.dy * k) } : o;
      const r = copiarCon(estado.proyecto, s, estado.contexto, oo, op.vinculada);
      if ('error' in r) return r.error;
      if (k === 1) { s = r.original; if (herr === 'copiar') selCopia = r.original; }
    }
    return null;
  }, copia ? `Copia${op.vinculada ? ' vinculada' : ''} lista.` : o.t === 'escalar' && esVinculada(sel()) ? 'Escalado. Era una copia vinculada: escalar cambia la forma, así que cambiaron todas sus copias (para escalar solo esta: Esquema → «Hacer único»).' : 'Listo.');
  /** ¿la selección está dentro de un componente con copias? (escalar cambia su forma en todas) */
  const esVinculada = (s: Seleccion) => {
    const p = estado.proyecto;
    const gs = [...s.g, ...s.m.map(id => p.muros.find(m => m.id === id)?.gd).filter(Boolean) as string[]];
    return gs.some(g => [grupoPorId(p, g), ...ancestros(p, g)].some(x => x?.comp && (p.grupos ?? []).filter(y => y.comp === x.comp).length > 1));
  };

  const ejeDesdePuntos = (a: Punto, b: Punto): { eje: EjeSimetria; c: Punto } => {
    const ang = ((Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI + 360) % 180;
    const cand: [number, EjeSimetria][] = [[0, 'y'], [90, 'x'], [45, 'd1'], [135, 'd2'], [180, 'y']];
    const eje = cand.sort((u, v) => Math.abs(u[0] - ang) - Math.abs(v[0] - ang))[0][1];
    return { eje, c: a };
  };

  /** la forma que se dibuja con dos toques: esquina y esquina, o centro y borde */
  const formaDe = (a: Punto, b: Punto): Camino['v'] | null => {
    const dx = b.x - a.x, dy = b.y - a.y, R = Math.hypot(dx, dy);
    if (op.forma === 'rect') return Math.abs(dx) > 1e-3 && Math.abs(dy) > 1e-3 ? rectangulo((a.x + b.x) / 2, (a.y + b.y) / 2, Math.abs(dx), Math.abs(dy)) : null;
    if (op.forma === 'elipse') return Math.abs(dx) > 1e-3 && Math.abs(dy) > 1e-3 ? elipse(a.x, a.y, Math.abs(dx), Math.abs(dy)) : null;
    if (R < 1e-3) return null;
    if (op.forma === 'circulo') return circulo(a.x, a.y, R);
    return poligonoRegular(a.x, a.y, R, op.lados, (Math.atan2(dy, dx) * 180) / Math.PI);
  };
  /** el imán, con el punto fijo si lo que se dibuja o se mide es un tramo recto */
  let tgCursor: ImanTangente | null = null;
  const fijo = (): Punto | undefined => (herr === 'camino' && caminoNuevo?.v.length && !op.curva && !op.arco ? caminoNuevo.v[caminoNuevo.v.length - 1] : (herr === 'cota' || herr === 'medir') && pts.length === 1 ? pts[0].p : undefined);
  const pegarT = (ev: PointerEvent) => api.pegar(ev, fijo(), herr !== 'camino');
  const alTocar = (ev: PointerEvent) => {
    if (!herr) return;
    if (ev.button !== 0) return;
    ev.preventDefault(); ev.stopPropagation();
    const t = pegarT(ev);
    const q = t.p;
    switch (herr) {
      case 'cota': {
        // tocar una cota existente la elige
        const tg = (ev.target as Element).closest?.('[data-cota]');
        if (tg && !pts.length) { cotaSel = tg.getAttribute('data-cota'); api.mensaje(`Cota elegida: Supr la borra.`); api.dibujar(); return; }
        if (pts.length < 2) { pts.push(t); decir(); api.dibujar(); return; }
        const a = pts[0], b = pts[1], cc = cotaDesdeCursor(a.p, b.p, api.aMundo(ev), op.alineada);
        if (Math.hypot(a.p.x - b.p.x, a.p.y - b.p.y) < 1e-4) { pts = []; api.mensaje('Los dos puntos son el mismo: empezá de nuevo.'); return; }
        const ct: Cota = { id: idCota(estado.proyecto), a: puntoCota(a.p, estado.proyecto.muros, a.id), b: puntoCota(b.p, estado.proyecto.muros, b.id), ...cc };
        estado.cambiar(p => { (p.cotas ??= []).push(ct); });
        pts = []; api.mensaje(`Cota de ${fmt(geometria(estado.proyecto, ct).valor)} m. Seguí con la próxima o Esc para terminar.`);
        api.dibujar(); return;
      }
      case 'mover': case 'copiar':
        if (!pts.length) { pts.push(t); decir(); return; }
        if (herr === 'copiar') {
          // copias seguidas: el punto base queda y cada toque pone otra copia; Esc termina
          const base = pts[0];
          operar({ t: 'mover', dx: r3(q.x - base.p.x), dy: r3(q.y - base.p.y) }, true);
          pts = [base];
          api.mensaje(`Copia${op.vinculada ? ' vinculada' : ''} lista. Tocá otro destino para otra copia · Esc termina.`);
          api.dibujar(); return;
        }
        operar({ t: 'mover', dx: r3(q.x - pts[0].p.x), dy: r3(q.y - pts[0].p.y) }, false);
        poner(null); return;
      case 'girar': operar({ t: 'girar', c: q, q: op.giro }, false); poner(null); return;
      case 'espejar':
        if (!pts.length) { pts.push(t); decir(); return; }
        { const e = ejeDesdePuntos(pts[0].p, q); operar({ t: 'espejar', eje: e.eje, c: e.c }, op.conservar); }
        poner(null); return;
      case 'girar-libre': {
        const s0 = sel(), n = resolver(estado.proyecto, s0).ids.size;
        if (!n) { api.mensaje('Primero elegí qué girar.'); poner(null); return; }
        const tabs = estado.proyecto.muros.filter(m => resolver(estado.proyecto, s0).ids.has(m.id) && m.tipo !== 'perfil' && m.tipo !== 'tubo-circ' && !m.perfil).length;
        const ang = op.angLibre, centro = q;
        poner(null);
        const seguir = () => hacer(() => { const r = girarLibre(estado.proyecto, s0, centro, ang); return 'error' in r ? r.error : null; }, `Girado ${fmt(ang, 1)}°${tabs ? `: ${tabs} muro${tabs > 1 ? 's pasaron' : ' pasó'} a perfil irregular (en diagonal)` : ''}.`);
        if (tabs && Math.abs(ang % 90) > 1e-9) void confirmar('Cambia de categoría', `Con ${fmt(ang, 1)}° los muros quedan en diagonal: ${tabs} tabique${tabs > 1 ? 's' : ''} o tubo${tabs > 1 ? 's' : ''} pasa${tabs > 1 ? 'n' : ''} a ser perfil irregular (en la hoja J entra con su rectángulo equivalente; aparece J xy). ¿Seguir?`, 'Girar y convertir').then(ok => { if (ok) seguir(); });
        else seguir();
        return;
      }
      case 'medir': {
        if (!pts.length) { pts.push(t); decir(); api.dibujar(); return; }
        const a = pts[0].p, dx = q.x - a.x, dy = q.y - a.y;
        api.mensaje(`Distancia ${fmt(Math.hypot(dx, dy), 3)} m · Δx ${fmt(dx, 3)} · Δy ${fmt(dy, 3)} · ángulo ${fmt(((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360, 1)}°`);
        pts = []; api.dibujar(); return;
      }
      case 'escalar': operar({ t: 'escalar', c: q, f: op.factor, espesor: op.espesor }, false); poner(null); return;
      case 'centro-polar': op.centroPropio = true; op.cx = r3(q.x); op.cy = r3(q.y); poner(null); api.mensaje(`Centro de la matriz polar en (${fmt(op.cx)}; ${fmt(op.cy)}).`); return;
      case 'forma': {
        if (!pts.length) { pts.push(t); decir(); api.dibujar(); return; }
        const anillo = formaDe(pts[0].p, q);
        if (!anillo) { api.mensaje('La forma no tiene tamaño: tocá otro punto.'); return; }
        pts = [];
        const c: Camino = { id: idCamino(), nombre: '', v: anillo, cerrado: true };
        if (op.formaQue === 'camino') { c.nombre = `Camino ${c.id.slice(1)}`; hacer(() => { (estado.proyecto.caminos ??= []).push(c); }, `«${c.nombre}» cerrado: se puede hacer perfil (▣) o muro (〰).`); }
        else if (op.formaQue === 'vecino') hacer(() => { const r = agregarVecino(estado.proyecto, anillo, op.altVecino); return typeof r === 'string' ? null : r.error; }, `Edificio vecino de ${fmt(op.altVecino)} m (contexto urbano): lo usan los túneles de viento; se edita en Viento → Túnel 2D → Contexto urbano.`);
        else if (op.formaQue === 'perfil') hacer(() => { const r = perfilDesdeCamino(estado.proyecto, c, estado.contexto ?? undefined); return 'error' in r ? r.error : null; }, 'Perfil con esa forma. Doble clic sobre él para editar el contorno.');
        else hacer(() => { const r = muroSobreCamino(estado.proyecto, c, op.espCam, estado.contexto ?? undefined, op.justCam); return 'error' in r ? r.error : null; }, `Muro de ${fmt(op.espCam)} m siguiendo la forma (${NOMBRE_JUST[op.justCam]}).`);
        armar(); api.dibujar(); return;
      }
      case 'camino': {
        const cn = caminoNuevo!;
        if (op.curva && cn.v.length) {
          // Bézier: dos puntos de control y el final
          cn.ctrl = [...(cn.ctrl ?? []), q];
          if (cn.ctrl.length < 3) { decir(); api.dibujar(); return; }
          const u = cn.v[cn.v.length - 1], [c1, c2, fin] = cn.ctrl;
          u.c1 = { x: r3(c1.x), y: r3(c1.y) }; u.c2 = { x: r3(c2.x), y: r3(c2.y) }; delete u.b;
          cn.ctrl = undefined;
          cn.v.push({ x: r3(fin.x), y: r3(fin.y) });
          decir(); api.dibujar(); return;
        }
        if (op.arco && cn.v.length) {
          const tg = op.arcoTg ? tangenteFinal(cn.v) : null;
          if (tg) { cn.v[cn.v.length - 1].b = bulgeTangente(tg, cn.v[cn.v.length - 1], { x: r3(q.x), y: r3(q.y) }); }
          else if (!cn.paso) { cn.paso = q; decir(); api.dibujar(); return; }
          else {
            const u = cn.v[cn.v.length - 1];
            u.b = bulgeTresPuntos(u, cn.paso, q);
            cn.paso = undefined;
          }
        }
        const u = cn.v[cn.v.length - 1];
        if (u && Math.hypot(u.x - q.x, u.y - q.y) < 1e-4) { terminarCamino(); return; }   // doble toque en el mismo punto: termina
        cn.v.push({ x: r3(q.x), y: r3(q.y) });
        decir(); api.dibujar(); return;
      }
      case 'desfase': case 'alargar': case 'unir': case 'esquina': case 'partir': {
        const id = muroBajo(ev);
        if (id && !(herr === 'alargar' && tocados.length)) { const mm = estado.proyecto.muros.find(x => x.id === id), mot = mm && motivoNoEditable(estado.proyecto, mm, estado.contexto); if (mot) { api.mensaje(mot); return; } }
        const w = api.aMundo(ev);
        if (herr === 'partir') {
          if (!id) { api.mensaje('Tocá sobre un muro.'); return; }
          hacer(() => { const r = partir(estado.proyecto, id, q); return 'error' in r ? r.error : null; }, `${id} partido en dos.`);
          return;
        }
        if (!tocados.length || (herr === 'unir' || herr === 'esquina') && tocados.length === 1 && id && id !== tocados[0].id) {
          if (herr === 'alargar' && tocados.length) { /* segundo toque: el borde */ }
          else {
            if (!id) { api.mensaje('Tocá sobre un muro.'); return; }
            tocados.push({ id, q: w });
            if (herr === 'unir' && tocados.length === 2) { const [a, c] = tocados; tocados = []; hacer(() => unir(estado.proyecto, a.id, c.id), `${c.id} unido a ${a.id}.`); return; }
            if (herr === 'esquina' && tocados.length === 2) { const [a, c] = tocados; tocados = []; hacer(() => esquina(estado.proyecto, a.id, c.id), `Esquina entre ${a.id} y ${c.id}.`); return; }
            decir(); armar(); api.dibujar(); return;
          }
        }
        const t0 = tocados[0];
        tocados = [];
        if (herr === 'desfase') hacer(() => { const r = desfasar(estado.proyecto, t0.id, op.dDesf, w); return 'error' in r ? r.error : null; }, `Copia de ${t0.id} a ${fmt(op.dDesf)} m. Tocá otro muro para seguir.`);
        else if (herr === 'alargar') hacer(() => alargar(estado.proyecto, t0.id, t0.q, q), `${t0.id} llega hasta el punto elegido.`);
        return;
      }
      case 'cad': {
        const cad = estado.cad;
        if (!cad) { api.mensaje('No hay un dibujo de CAD importado («Importar…»).'); return; }
        const w = api.aMundo(ev);
        let mejor: { d: number; i: number } | null = null;
        cad.ents.forEach((e, i) => {
          if (cad.capas[e.capa] && !cad.capas[e.capa].ver) return;
          const c = caminoDesdeCAD(e, '', '');
          const ps = puntosCamino(c, 3);
          for (let k = 1; k < ps.length; k++) { const d = distSeg(w, ps[k - 1], ps[k]); if (!mejor || d < mejor.d) mejor = { d, i }; }
        });
        const m = mejor as { d: number; i: number } | null;
        if (!m || m.d * vista.escala > 14) { api.mensaje('No hay una línea del CAD cerca: acercá el zoom y tocá sobre la línea.'); return; }
        const id = idCamino();
        estado.cambiar(p => { (p.caminos ??= []).push(caminoDesdeCAD(cad.ents[m.i], id, `Camino ${id.slice(1)}`)); });
        caminosSel.add(id);
        api.mensaje(`«Camino ${id.slice(1)}» tomado del CAD y elegido. Tocá otros tramos y después «Unir elegidos».`);
        armar(); api.dibujar(); return;
      }
    }
  };
  const distSeg = (q: Punto, a: Punto, b: Punto) => { const dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy; const t = L ? Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / L)) : 0; return Math.hypot(q.x - a.x - t * dx, q.y - a.y - t * dy); };
  const idCamino = () => { const u = new Set((estado.proyecto.caminos ?? []).map(c => c.id)); for (let k = 1; ; k++) if (!u.has(`R${k}`)) return `R${k}`; };
  const NOMBRE_JUST: Record<Justificacion, string> = { izq: 'muro a la izquierda del camino', eje: 'el camino es el eje', der: 'muro a la derecha del camino' };
  const terminarCamino = (cerrar = false) => {
    const cn = caminoNuevo;
    if (!cn || cn.v.length < 2) { api.mensaje('Un camino necesita al menos dos puntos.'); return; }
    const id = idCamino();
    const v = cn.v.map((q, i) => (i === cn.v.length - 1 && !cerrar ? { x: q.x, y: q.y } : q));
    if (op.muroCurvo) {
      // muro curvo: el camino no se guarda, se hace el muro que lo sigue
      // (queda elegido el muro nuevo: si no, «Mover» o «Borrar» seguían sobre lo que estaba elegido antes)
      hacer(() => { const r = muroSobreCamino(estado.proyecto, { id, nombre: '', v, cerrado: cerrar }, op.espCam, estado.contexto ?? undefined, op.justCam); if ('error' in r) return r.error; estado.multi = { m: [], g: [] }; estado.grupoSel = null; estado.seleccion = r.id; return null; },
        `Muro curvo de ${fmt(op.espCam)} m (${NOMBRE_JUST[op.justCam]}). Doble clic sobre él para editarlo como perfil.`);
      caminoNuevo = { v: [] };
      armar(); api.dibujar(); return;
    }
    estado.cambiar(p => { (p.caminos ??= []).push({ id, nombre: `Camino ${id.slice(1)}`, v, cerrado: cerrar }); });
    op.camino = id;
    const L = largoCamino({ id, nombre: '', v, cerrado: cerrar });
    api.mensaje(`«Camino ${id.slice(1)}» listo: ${fmt(L)} m. Se puede usar en «Matriz sobre un camino».`);
    caminoNuevo = { v: [] };
    armar(); api.dibujar();
  };

  svg.addEventListener('pointerdown', ev => { if (herr) alTocar(ev); });
  // mientras una herramienta sigue al cursor (mover, copiar, girar…) solo cambia la vista previa: el imán se calcula
  // una vez por cuadro de pantalla (con el último movimiento) y se redibuja solo esta capa, no la planta entera. Antes
  // cada movimiento redibujaba toda la planta (miles de elementos, con áreas, cotas y losas): en una computadora lenta
  // los movimientos se apilaban y la app se congelaba (pedido del usuario, 30/11)
  let ultimoMov: PointerEvent | null = null, cuadroMov = 0;
  svg.addEventListener('pointermove', ev => {
    if (!herr) return;
    ultimoMov = ev;
    if (cuadroMov) return;
    cuadroMov = requestAnimationFrame(() => {
      cuadroMov = 0;
      const e = ultimoMov; ultimoMov = null;
      if (!e || !herr) return;
      const t = herr === 'cota' && pts.length === 2 ? { p: api.aMundo(e), tg: null } : pegarT(e);
      cursor = t.p; tgCursor = t.tg ?? null;
      redibujarCapa();
    });
  });
  /** solo la capa de esta herramienta (la vista previa), con la última vista de la planta; si no está, la planta entera */
  function redibujarCapa() {
    const vieja = svg.querySelector(':scope > g.capa-colocar');
    if (!vista || !vieja) { api.pedirDibujo(); return; }
    vieja.remove();
    capa(vista);
  }
  document.addEventListener('keydown', ev => {
    if ((ev.target as HTMLElement).closest?.('input, textarea, select, [contenteditable]')) return;
    if (ev.key === 'Escape' && herr) {
      ev.stopImmediatePropagation();
      if (herr === 'camino' && caminoNuevo && caminoNuevo.v.length >= 2) { terminarCamino(); poner(null); return; }
      if (pts.length) { pts = []; decir(); api.dibujar(); return; }
      if (herr === 'cota') { salir(); return; }
      poner(null); return;
    }
    if ((herr === 'mover' || herr === 'copiar') && pts.length === 1) {
      if (/^[0-9.,]$/.test(ev.key)) { ev.preventDefault(); ev.stopImmediatePropagation(); tipeo += ev.key === '.' ? ',' : ev.key; decir(); armar(); api.pedirDibujo(); return; }
      if (ev.key === 'Backspace' && tipeo) { ev.preventDefault(); ev.stopImmediatePropagation(); tipeo = tipeo.slice(0, -1); decir(); armar(); return; }
      if (ev.key === 'Enter' && tipeo && cursor) {
        ev.preventDefault();
        const L = num(tipeo), d = dir45(pts[0].p, cursor);
        if (isFinite(L) && L > 0) { const h = herr; operar({ t: 'mover', dx: r3(d.x * L), dy: r3(d.y * L) }, h === 'copiar'); if (h === 'copiar') { tipeo = ''; api.mensaje('Copia lista. Tocá otro destino o escribí otra distancia · Esc termina.'); api.dibujar(); } else poner(null); }
        return;
      }
    }
    if (ev.key === 'Enter' && herr === 'camino') { ev.preventDefault(); terminarCamino(); poner(null); return; }
    if ((ev.key === 'Delete' || ev.key === 'Backspace') && cotaSel && herr === 'cota') {
      ev.preventDefault(); ev.stopImmediatePropagation();
      const id = cotaSel; cotaSel = null;
      estado.cambiar(p => { p.cotas = (p.cotas ?? []).filter(c => c.id !== id); });
      api.mensaje('Cota borrada.'); api.dibujar();
    }
  }, true);

  // ---------------------------------------------------------------- panel
  const mk = <K extends keyof HTMLElementTagNameMap>(t: K, txt = '', cls = '') => { const e = document.createElement(t); if (txt) e.textContent = txt; if (cls) e.className = cls; return e; };
  const boton = (t: string, titulo: string, f: () => void, activo = false) => { const b = mk('button', t); b.type = 'button'; b.title = titulo; if (activo) b.classList.add('activo'); b.addEventListener('click', f); return b; };
  const campoN = (etq: string, valor: number, f: (v: number) => void, ancho = 56, unidad = '') => {
    const l = mk('label', '', 'col-campo'); l.append(etq);
    const i = mk('input'); i.type = 'text'; i.inputMode = 'decimal'; i.value = String(valor).replace('.', ','); i.style.width = `${ancho}px`;
    i.addEventListener('change', () => { const v = num(i.value); if (isFinite(v)) f(v); else i.value = String(valor).replace('.', ','); });
    l.append(i); if (unidad) l.append(unidad); return l;
  };
  const tilde = (etq: string, v: boolean, f: (v: boolean) => void, titulo = '') => { const l = mk('label', '', 'col-campo'); const i = mk('input'); i.type = 'checkbox'; i.checked = v; i.addEventListener('change', () => { f(i.checked); armar(); api.dibujar(); }); l.append(i, etq); if (titulo) l.title = titulo; return l; };
  const fila = (...h: (Node | string)[]) => { const d = mk('div', '', 'col-fila'); d.append(...h); return d; };
  const sub = (t: string) => mk('div', t, 'col-sub');

  const selForma = () => { const selF = mk('select'); ([['rect', 'Rectángulo'], ['circulo', 'Círculo'], ['poligono', 'Polígono regular'], ['elipse', 'Elipse']] as const).forEach(([v, t]) => { const o = mk('option', t); o.value = v; o.selected = op.forma === v; selF.append(o); });
    selF.addEventListener('change', () => { op.forma = selF.value as typeof op.forma; pts = []; armar(); api.dibujar(); }); return selF; };
  const selQue = () => { const selQ = mk('select'); ([['perfil', 'perfil lleno'], ['muro', 'muro (anillo)'], ['camino', 'camino'], ['vecino', 'edificio vecino (contexto)']] as const).forEach(([v, t]) => { const o = mk('option', t); o.value = v; o.selected = op.formaQue === v; selQ.append(o); });
    selQ.addEventListener('change', () => { op.formaQue = selQ.value as typeof op.formaQue; armar(); api.dibujar(); });
    selQ.title = 'Perfil lleno: un elemento macizo con esa forma. Muro: un anillo del espesor y la justificación elegidos. Camino: queda como camino cerrado. Edificio vecino: un edificio de alrededor para los túneles de viento (no entra en ningún cálculo), con la altura elegida.'; return selQ; };
  const filaJust = () => {
    const just = mk('div', '', 'col-fila col-just'); just.append(mk('span', 'justificación'));
    ([['izq', 'muro a la izq.', 'El muro queda a la izquierda del camino (en el sentido en que lo dibujás)'], ['eje', 'eje', 'El camino es el eje del muro'], ['der', 'muro a la der.', 'El muro queda a la derecha del camino']] as [Justificacion, string, string][])
      .forEach(([k, t, ti]) => { const b = boton(t, ti, () => { op.justCam = k; armar(); api.pedirDibujo(); }, op.justCam === k); b.setAttribute('aria-pressed', String(op.justCam === k)); just.append(b); });
    return just;
  };
  function armar() {
    if (panelAbierto === null) { panel.hidden = true; bColocar.setAttribute('aria-pressed', 'false'); bCotas.setAttribute('aria-pressed', 'false'); return; }
    bColocar.setAttribute('aria-pressed', String(panelAbierto === 'colocar'));
    bCotas.setAttribute('aria-pressed', String(panelAbierto === 'cotas'));
    panel.hidden = false;
    panel.replaceChildren();
    const tit = mk('b', panelAbierto === 'cotas' ? 'Cotas' : 'Colocar');
    const cerrar = boton('✕', 'Cerrar', salir); cerrar.className = 'col-cerrar';
    tit.title = 'Tocá el título para plegar o desplegar el panel (deja ver la planta)';
    panel.append(tit, cerrar);
    if (herr) panel.append(mk('p', instruccion(), 'col-instr'));
    if (panelAbierto === 'cotas') { armarCotas(); return; }
    // con una herramienta en uso, el panel se achica a la instrucción (no tapa la planta)
    if (herr) {
      panel.classList.add('compacto');
      const planta = api.lugarCompacto?.() ?? api.dock.parentElement;
      if (planta && panel.parentElement !== planta) planta.appendChild(panel);
      const extra: HTMLElement[] = [];
      if (herr === 'camino') extra.push(tilde('arco', op.arco, v => { op.arco = v; if (v) op.curva = false; if (caminoNuevo) { caminoNuevo.paso = undefined; caminoNuevo.ctrl = undefined; } }), ...(op.arco ? [tilde('tangente', op.arcoTg, v => { op.arcoTg = v; if (caminoNuevo) caminoNuevo.paso = undefined; }, 'El arco sale tangente al tramo anterior: alcanza con tocar el final (el primer arco pide un punto de paso)')] : []), tilde('Bézier', op.curva, v => { op.curva = v; if (v) op.arco = false; if (caminoNuevo) { caminoNuevo.paso = undefined; caminoNuevo.ctrl = undefined; } }), boton('Terminar', 'Enter', () => { terminarCamino(); poner(null); }), boton('Cerrar', 'Cierra el camino', () => { terminarCamino(true); poner(null); }));
      if (herr === 'forma') extra.push(selForma(), ...(op.forma === 'poligono' ? [campoN('lados', op.lados, v => { op.lados = Math.max(3, Math.round(v)); }, 30)] : []), mk('span', '→'), selQue(), ...(op.formaQue === 'muro' ? [campoN('e', op.espCam, v => { op.espCam = v; api.pedirDibujo(); }, 40, 'm')] : []), ...(op.formaQue === 'vecino' ? [campoN('alto', op.altVecino, v => { op.altVecino = v; }, 40, 'm')] : []));
      if ((herr === 'camino' && op.muroCurvo) || (herr === 'forma' && op.formaQue === 'muro')) { panel.append(fila(...extra)); extra.length = 0; if (herr === 'camino') extra.push(campoN('espesor', op.espCam, v => { op.espCam = v; api.pedirDibujo(); }, 40, 'm')); panel.append(filaJust()); }
      if (herr === 'desfase') extra.push(campoN('a', op.dDesf, v => { op.dDesf = v; }, 44, 'm'));
      if (herr === 'girar-libre') extra.push(campoN('ángulo', op.angLibre, v => { op.angLibre = v; }, 44, '°'));
      if (herr === 'escalar') extra.push(campoN('factor', op.factor, v => { op.factor = v; }, 44));
      if (herr === 'espejar') extra.push(tilde('dejar el original (copia)', op.conservar, v => { op.conservar = v; }));
      if (herr === 'copiar') extra.push(campoN('copias', op.copias, v => { op.copias = Math.max(1, Math.round(v)); }, 36));
      panel.append(fila(...extra, boton('Cancelar', 'Esc', () => poner(null))));
      return;
    }
    panel.classList.remove('compacto');
    if (panel.parentElement !== api.dock) api.dock.appendChild(panel);
    const s = sel(), n = resolver(estado.proyecto, s).ids.size;
    panel.append(mk('p', n ? `Elegido: ${n} muro${n > 1 ? 's' : ''}${s.g.length ? ` en ${s.g.length} grupo${s.g.length > 1 ? 's' : ''}` : ''}.` : 'Elegí un muro, un grupo o varios con el lazo.', 'col-nota'));
    // transformar
    panel.append(sub('Transformar'));
    panel.append(fila(
      boton('Mover', 'Punto base → destino', () => poner(herr === 'mover' ? null : 'mover'), herr === 'mover'),
      boton('Copiar', 'Punto base → destino; deja el original', () => poner(herr === 'copiar' ? null : 'copiar'), herr === 'copiar'),
      campoN('copias', op.copias, v => { op.copias = Math.max(1, Math.round(v)); }, 36)));
    panel.append(fila(
      boton('Girar', 'Elegí el ángulo y tocá el centro', () => poner(herr === 'girar' ? null : 'girar'), herr === 'girar'),
      ...([1, 2, 3] as const).map(g => boton(`${g * 90}°`, `Girar ${g * 90}° antihorario`, () => { op.giro = g; armar(); }, op.giro === g))));
    panel.append(fila(
      boton('Girar libre', 'Cualquier ángulo (tocá el centro): los tabiques pasan a perfil irregular en diagonal', () => poner(herr === 'girar-libre' ? null : 'girar-libre'), herr === 'girar-libre'),
      campoN('ángulo', op.angLibre, v => { op.angLibre = v; }, 44, '°')));
    panel.append(fila(
      boton('Simetría', 'Tocá dos puntos del eje (horizontal, vertical o a 45°)', () => poner(herr === 'espejar' ? null : 'espejar'), herr === 'espejar'),
      boton('│ centro', 'Eje vertical por el centro de lo elegido', () => { const k = cajaSel(estado.proyecto, sel()); operar({ t: 'espejar', eje: 'x', c: { x: k.cx, y: k.cy } }, op.conservar); }),
      boton('─ centro', 'Eje horizontal por el centro de lo elegido', () => { const k = cajaSel(estado.proyecto, sel()); operar({ t: 'espejar', eje: 'y', c: { x: k.cx, y: k.cy } }, op.conservar); }),
      boton('x = 0', 'Eje vertical del edificio', () => operar({ t: 'espejar', eje: 'x', c: { x: 0, y: 0 } }, op.conservar)),
      boton('y = 0', 'Eje horizontal del edificio', () => operar({ t: 'espejar', eje: 'y', c: { x: 0, y: 0 } }, op.conservar))));
    panel.append(fila(tilde('conservar el original (copia)', op.conservar, v => { op.conservar = v; }, 'En la simetría: deja el original y agrega la copia espejada')));
    panel.append(fila(
      boton('Escalar', 'Tocá el punto base', () => poner(herr === 'escalar' ? null : 'escalar'), herr === 'escalar'),
      campoN('factor', op.factor, v => { op.factor = v; }, 44),
      tilde('espesores', op.espesor, v => { op.espesor = v; }, 'Si no se marca, el espesor de los muros no cambia')));
    panel.append(fila(tilde('copias vinculadas', op.vinculada, v => { op.vinculada = v; }, 'Las copias son del mismo componente: si se edita una, cambian todas')));
    // edición de muros
    panel.append(sub('Editar muros'));
    panel.append(fila(
      boton('Desfase', 'Copia paralela del muro a la distancia indicada', () => poner(herr === 'desfase' ? null : 'desfase'), herr === 'desfase'),
      campoN('a', op.dDesf, v => { op.dDesf = v; }, 44, 'm'),
      boton('Partir', 'Corta el muro en dos donde lo toques', () => poner(herr === 'partir' ? null : 'partir'), herr === 'partir')));
    panel.append(fila(
      boton('Alargar / recortar', 'Lleva la punta del muro hasta una guía, otro muro o un punto', () => poner(herr === 'alargar' ? null : 'alargar'), herr === 'alargar'),
      boton('Unir', 'Junta dos tramos alineados del mismo espesor', () => poner(herr === 'unir' ? null : 'unir'), herr === 'unir'),
      boton('Esquina', 'Arma la esquina entre dos muros perpendiculares', () => poner(herr === 'esquina' ? null : 'esquina'), herr === 'esquina')));
    // matrices
    panel.append(sub('Matriz'));
    const seg = mk('div', '', 'seg chico col-seg');
    ([['rect', 'Rectangular'], ['polar', 'Polar'], ['camino', 'Camino']] as const).forEach(([k, t]) => { const b = boton(t, k === 'camino' ? 'Matriz sobre un camino' : '', () => { op.matriz = k; armar(); }); b.setAttribute('aria-pressed', String(op.matriz === k)); seg.append(b); });
    panel.append(seg);
    if (op.matriz === 'rect') {
      panel.append(fila(campoN('filas', op.filas, v => { op.filas = v; }, 36), campoN('col.', op.cols, v => { op.cols = v; }, 36)));
      panel.append(fila(campoN('dx', op.dx, v => { op.dx = v; }, 50, 'm'), campoN('dy', op.dy, v => { op.dy = v; }, 50, 'm')));
      panel.append(fila(boton('Hacer la matriz', 'El original queda abajo a la izquierda', () => conSel(s => { const r = matrizRect(estado.proyecto, s, estado.contexto, op.filas, op.cols, op.dx, op.dy, op.vinculada); return 'error' in r ? r.error : null; }, `Matriz de ${op.filas} × ${op.cols} lista `))));
    } else if (op.matriz === 'polar') {
      const cr = op.centroPropio ? null : centroRadial(); if (cr) { op.cx = r3(cr.x); op.cy = r3(cr.y); }
      panel.append(fila(campoN('cantidad', op.n, v => { op.n = v; }, 36), campoN('ángulo', op.total, v => { op.total = v; }, 44, '°')));
      panel.append(fila(campoN('centro x', op.cx, v => { op.cx = v; op.centroPropio = true; }, 46), campoN('y', op.cy, v => { op.cy = v; op.centroPropio = true; }, 46), boton('Tocar', 'Elegir el centro en la planta', () => poner('centro-polar'), herr === 'centro-polar')));
      if (cr) panel.append(mk('p', 'El centro es el de los ejes radiales.', 'col-nota'));
      panel.append(fila(tilde('girar las copias', op.girarCopias, v => { op.girarCopias = v; }, 'Cada copia gira con su ángulo alrededor del centro. En diagonal, un tabique pasa a ser un muro sobre su eje: guarda largo, espesor y puertas')));
      panel.append(fila(boton('Hacer la matriz', '', () => conSel(s => { const r = matrizPolar(estado.proyecto, s, estado.contexto, { x: op.cx, y: op.cy }, op.n, op.total, op.girarCopias, op.vinculada); if ('error' in r) return r.error; if (r.aviso) setTimeout(() => api.mensaje(r.aviso!), 0); return null; }, `Matriz polar de ${op.n} lista `))));
    } else {
      const cs = estado.proyecto.caminos ?? [];
      if (!cs.length) panel.append(mk('p', 'Todavía no hay caminos: dibujá uno abajo, en «Caminos».', 'col-nota'));
      else {
        const s2 = mk('select'); cs.forEach(c => { const o = mk('option', `${c.nombre} · ${fmt(largoCamino(c))} m`); o.value = c.id; s2.append(o); });
        if (!cs.some(c => c.id === op.camino)) op.camino = cs[cs.length - 1].id;
        s2.value = op.camino; s2.addEventListener('change', () => { op.camino = s2.value; api.dibujar(); });
        panel.append(fila(s2));
        panel.append(fila(tilde('por paso', op.porPaso, v => { op.porPaso = v; }), op.porPaso ? campoN('paso', op.paso, v => { op.paso = v; }, 46, 'm') : campoN('cantidad', op.nCam, v => { op.nCam = v; }, 36)));
        panel.append(fila(campoN('desfase inicio', op.d0, v => { op.d0 = v; }, 40, 'm'), campoN('fin', op.d1, v => { op.d1 = v; }, 40, 'm')));
        panel.append(fila(tilde('girar con la tangente (de a 90°)', op.tangente, v => { op.tangente = v; })));
        panel.append(fila(boton('Hacer la matriz', 'El original va al inicio del camino', () => conSel(s => { const c = cs.find(x => x.id === op.camino); if (!c) return 'Elegí un camino.'; const r = matrizCamino(estado.proyecto, s, estado.contexto, c, { n: op.porPaso ? undefined : op.nCam, paso: op.porPaso ? op.paso : undefined, d0: op.d0, d1: op.d1, tangente: op.tangente, vinculada: op.vinculada }); return 'error' in r ? r.error : null; }, 'Matriz sobre el camino lista '))));
      }
    }
    // alinear
    panel.append(sub('Alinear y distribuir'));
    const al = (t: string, a: Alineacion, titulo: string) => boton(t, titulo, () => conSel(s => alinear(estado.proyecto, s, a), 'Alineados.'));
    panel.append(fila(al('⇤', 'izq', 'Alinear a la izquierda'), al('↔', 'cx', 'Centrar en x'), al('⇥', 'der', 'Alinear a la derecha'), al('⤒', 'arriba', 'Alinear arriba'), al('↕', 'cy', 'Centrar en y'), al('⤓', 'abajo', 'Alinear abajo')));
    panel.append(fila(boton('Repartir ↔', 'Misma separación en x (quedan fijos los de las puntas)', () => conSel(s => distribuir(estado.proyecto, s, 'h'), 'Repartidos.')), boton('Repartir ↕', 'Misma separación en y', () => conSel(s => distribuir(estado.proyecto, s, 'v'), 'Repartidos.'))));
    // caminos
    panel.append(sub('Caminos'));
    panel.append(fila(
      boton(herr === 'camino' && !op.muroCurvo ? 'Terminar' : 'Dibujar camino', 'Tocá los puntos; con «arco», cada tramo pide un punto de paso y el final', () => { if (herr === 'camino' && !op.muroCurvo) { terminarCamino(); poner(null); } else { op.muroCurvo = false; poner('camino'); } }, herr === 'camino' && !op.muroCurvo),
      boton(herr === 'camino' && op.muroCurvo ? 'Terminar muro' : 'Muro curvo', 'Trazá el camino (rectas, arcos o Bézier) y al terminar se hace un muro que lo sigue, con el espesor y la justificación de abajo', () => { if (herr === 'camino' && op.muroCurvo) { terminarCamino(); poner(null); } else { op.muroCurvo = true; poner('camino'); } }, herr === 'camino' && op.muroCurvo),
      tilde('arco', op.arco, v => { op.arco = v; if (v) op.curva = false; if (caminoNuevo) { caminoNuevo.paso = undefined; caminoNuevo.ctrl = undefined; } }), ...(op.arco ? [tilde('tangente', op.arcoTg, v => { op.arcoTg = v; if (caminoNuevo) caminoNuevo.paso = undefined; }, 'El arco sale tangente al tramo anterior: alcanza con tocar el final (el primer arco pide un punto de paso)')] : []), tilde('Bézier', op.curva, v => { op.curva = v; if (v) op.arco = false; if (caminoNuevo) { caminoNuevo.paso = undefined; caminoNuevo.ctrl = undefined; } }),
      ...(herr === 'camino' ? [boton('Cerrar', 'Cierra el camino volviendo al primer punto', () => { terminarCamino(true); poner(null); })] : [])));
    panel.append(fila(boton('Tomar del CAD', 'Tocá líneas, arcos o polilíneas del dibujo de CAD importado', () => poner(herr === 'cad' ? null : 'cad'), herr === 'cad'),
      boton(`Unir elegidos${caminosSel.size ? ` (${caminosSel.size})` : ''}`, 'Junta en un solo camino los tramos elegidos que se tocan (a menos de 1 cm)', () => {
        const cs = (estado.proyecto.caminos ?? []).filter(c => caminosSel.has(c.id));
        const r = unirCaminos(cs);
        if ('error' in r) { api.mensaje(r.error); return; }
        const id = idCamino();
        hacer(() => { const p = estado.proyecto; p.caminos = [...(p.caminos ?? []).filter(c => !caminosSel.has(c.id)), { id, nombre: `Camino ${id.slice(1)}`, ...r }]; }, `${cs.length} tramos unidos en «Camino ${id.slice(1)}»${r.cerrado ? ' (cerrado)' : ''}: ${fmt(largoCamino({ id, nombre: '', ...r }))} m.`);
        caminosSel.clear(); op.camino = id; armar();
      })));
    panel.append(fila(campoN('espesor del muro sobre un camino', op.espCam, v => { op.espCam = v; api.pedirDibujo(); }, 44, 'm')));
    const just = filaJust();
    panel.append(just);
    const selF = selForma(), selQ = selQue();
    panel.append(fila(boton('Forma', 'Dibujá una forma con dos toques (esquina y esquina, o centro y borde)', () => poner(herr === 'forma' ? null : 'forma'), herr === 'forma'), selF,
      ...(op.forma === 'poligono' ? [campoN('lados', op.lados, v => { op.lados = Math.max(3, Math.round(v)); }, 30)] : []), mk('span', '→'), selQ));
    const lista = mk('div', '', 'col-lista');
    (estado.proyecto.caminos ?? []).forEach(c => {
      const f = mk('div', '', 'col-camino' + (caminosSel.has(c.id) ? ' sel' : ''));
      const ch = mk('input'); ch.type = 'checkbox'; ch.checked = caminosSel.has(c.id); ch.title = 'Elegir para unir';
      ch.addEventListener('change', () => { if (ch.checked) caminosSel.add(c.id); else caminosSel.delete(c.id); armar(); api.dibujar(); });
      f.append(ch, mk('span', `${c.nombre} · ${fmt(largoCamino(c))} m${c.cerrado ? ' · cerrado' : ''}`),
        c.cerrado ? boton('▣', 'Perfil irregular con este contorno', () => hacer(() => { const r = perfilDesdeCamino(estado.proyecto, c, estado.contexto ?? undefined); return 'error' in r ? r.error : null; }, `Perfil irregular con el contorno de «${c.nombre}». Doble clic sobre él para editarlo.`))
          : mk('span', ''),
        boton('〰', `Muro de ${fmt(op.espCam)} m que sigue este camino (${NOMBRE_JUST[op.justCam]})${c.cerrado ? '; cerrado queda un anillo' : ''}`, () => hacer(() => { const r = muroSobreCamino(estado.proyecto, c, op.espCam, estado.contexto ?? undefined, op.justCam); return 'error' in r ? r.error : null; }, `Muro de ${fmt(op.espCam)} m sobre «${c.nombre}» (${NOMBRE_JUST[op.justCam]}). Doble clic sobre él para editarlo.`)),
        ...(c.cerrado ? [boton('⌂', `Edificio vecino con este contorno, de ${fmt(op.altVecino)} m (contexto urbano de los túneles de viento)`, () => hacer(() => { const r = agregarVecino(estado.proyecto, c.v, op.altVecino, c.nombre || 'Edificio (calcado)'); return typeof r === 'string' ? null : r.error; }, `Edificio vecino de ${fmt(op.altVecino)} m con el contorno de «${c.nombre}». Se edita en Viento → Túnel 2D → Contexto urbano.`))] : []),
        boton('⇄', 'Invertir el sentido', () => hacer(() => { const p = estado.proyecto; p.caminos = (p.caminos ?? []).map(x => (x.id === c.id ? invertirCamino(x) : x)); }, 'Sentido invertido.')),
        boton('✕', 'Borrar el camino', () => { caminosSel.delete(c.id); hacer(() => { const p = estado.proyecto; p.caminos = (p.caminos ?? []).filter(x => x.id !== c.id); }, 'Camino borrado.'); }));
      lista.append(f);
    });
    panel.append(lista);
  }
  function armarCotas() {
    panel.append(fila(tilde('alineada (en la dirección de los dos puntos)', op.alineada, v => { op.alineada = v; }, 'Si no: horizontal o vertical según dónde se toque el tercer punto')));
    panel.append(fila(boton('Medir', 'Distancia, Δx, Δy y ángulo entre dos puntos (no deja cota)', () => poner(herr === 'medir' ? 'cota' : 'medir'), herr === 'medir')));
    panel.append(fila(tilde('ver las cotas', op.verCotas, v => { op.verCotas = v; }), tilde('medidas del elegido', op.cotasElegido, v => { op.cotasElegido = v; })));
    const nc = estado.proyecto.cotas?.length ?? 0;
    panel.append(fila(boton(`Borrar todas (${nc})`, 'Borra todas las cotas de la planta', () => { if (!nc) return; hacer(() => { estado.proyecto.cotas = []; }, 'Cotas borradas.'); armar(); })));
    panel.append(mk('p', 'Las cotas se pegan a las esquinas, medios y centros de los muros y los siguen si se mueven. Tocar una cota la elige; Supr la borra.', 'col-nota'));
  }

  // ---------------------------------------------------------------- dibujo
  const dibCota = (g: SVGGElement, a: Punto, b: Punto, c1: Punto, c2: Punto, valor: number, ang: number, cls: string, id?: string) => {
    const { X, Y } = vista;
    const gg = el('g', { class: `cota ${cls}` + (id && id === cotaSel ? ' sel' : '') });
    if (id) gg.setAttribute('data-cota', id);
    // líneas de referencia (con un pequeño hueco junto al punto medido) y línea de cota con marcas oblicuas
    const ext = (p0: Punto, p1: Punto) => { const dx = X(p1.x) - X(p0.x), dy = Y(p1.y) - Y(p0.y), L = Math.hypot(dx, dy); if (L < 1) return; gg.append(el('line', { x1: X(p0.x) + (dx / L) * 3, y1: Y(p0.y) + (dy / L) * 3, x2: X(p1.x) + (dx / L) * 4, y2: Y(p1.y) + (dy / L) * 4, class: 'cota-ext' })); };
    ext(a, c1); ext(b, c2);
    gg.append(el('line', { x1: X(c1.x), y1: Y(c1.y), x2: X(c2.x), y2: Y(c2.y), class: 'cota-lin' }));
    [c1, c2].forEach(q => gg.append(el('line', { x1: X(q.x) - 3.5, y1: Y(q.y) + 3.5, x2: X(q.x) + 3.5, y2: Y(q.y) - 3.5, class: 'cota-marca' })));
    const tx = X((c1.x + c2.x) / 2), ty = Y((c1.y + c2.y) / 2);
    const t = el('text', { x: tx, y: ty - 4, class: 'cota-txt', 'text-anchor': 'middle', transform: `rotate(${-ang} ${tx} ${ty})` }, fmt(valor));
    gg.append(t);
    if (id) gg.append(el('title', {}, `Cota ${fmt(valor)} m · tocala con «Cotas» abierta para elegirla y borrarla`));
    g.append(gg);
  };
  /** capa de la planta: cotas, medidas del elegido, caminos y vistas previas */
  function capa(v: Vista) {
    vista = v;
    const { X, Y } = v;
    const p = estado.proyecto;
    const g = el('g', { class: 'capa-colocar' });
    // los edificios vecinos del contexto urbano (calcados o importados): gris, con su id y su altura
    (p.contexto?.edificios ?? []).forEach(e => {
      g.append(el('polygon', { points: e.v.map(q => `${X(q.x)},${Y(q.y)}`).join(' '), class: 'vecino-planta' }));
      const cx = e.v.reduce((a, q) => a + q.x, 0) / e.v.length, cy = e.v.reduce((a, q) => a + q.y, 0) / e.v.length;
      g.append(el('text', { x: X(cx), y: Y(cy), class: 'vecino-rot', 'text-anchor': 'middle' }, `${e.id} · ${fmt(Math.max(e.altura, ...(e.retiros ?? []).map(r => r.altura)), 0)} m`));
    });
    // el exoesqueleto (etapa 08): su contorno a la separación de la fachada, las columnas de esquina y las de las alas,
    // en el nivel a la vista (si la torre está corrida o las caras siguen la planta, como en ese nivel)
    const dcir = p.exo ? diagridCircular(p) : null;
    if (dcir) {
      // diagrid sobre la planta circular (30 St Mary Axe): la fachada y los nudos del anillo más cercano al nivel a la vista
      const z = estado.nivelPlanta ?? 0, R = radioEn(p, z);
      const an = dcir.anillos.reduce((m, a) => (Math.abs(a.z - z) < Math.abs(m.z - z) ? a : m), dcir.anillos[0]);
      const ge = el('g', { class: 'exo-planta' });
      ge.append(el('circle', { cx: X(0), cy: Y(0), r: X(R) - X(0), class: 'exo-contorno' }));
      const lado = Math.max(0.6, (p.exo!.diagonal?.b ?? 0.5) * 1.6);
      an.th.forEach(th => { const x = R * Math.cos(th), y = R * Math.sin(th); ge.append(el('rect', { x: X(x - lado / 2), y: Y(y + lado / 2), width: X(x + lado / 2) - X(x - lado / 2), height: Y(y - lado / 2) - Y(y + lado / 2), class: 'exo-columna', transform: `rotate(${(-th * 180) / Math.PI + 45} ${X(x)} ${Y(y)})` })); });
      ge.append(el('text', { x: X(0) - 12, y: Y(-R) + 16, class: 'exo-rot', 'text-anchor': 'end' }, `diagrid: ${dcir.n} nudos por anillo, anillo a ${fmt(an.z, 1)} m (cada anillo gira ${fmt(180 / dcir.n, 0)}°)`));
      g.append(ge);
    } else if (p.exo && (estado.nivelPlanta ?? 0) < -1e-6 && p.exo.tipo !== 'M') {
      // subsuelo: solo las columnas del exo que arrancan en PB y siguen hasta la platea (el viento se calcula empotrado en PB)
      const ge = el('g', { class: 'exo-planta' }), lado = Math.max(0.25, p.exo.columna.b), vistas = new Set<string>();
      (['A', 'B'] as const).forEach(dir => {
        const gm = geometriaExo(dir);
        if (!gm) return;
        const z0 = gm.zs[0];
        gm.cara.barras.forEach(b => {
          if (b.clase !== 'columna' || (b.fraccion ?? 1) !== 1) return;
          const pie = [gm.cara.nudos[b.a], gm.cara.nudos[b.b]].find(n => Math.abs(n.z - z0) < 1e-6);
          if (!pie) return;
          gm.tCaras.forEach(t => {
            const x = dir === 'A' ? t : pie.s, y = dir === 'A' ? pie.s : t, k = `${x.toFixed(2)},${y.toFixed(2)}`;
            if (vistas.has(k)) return;
            vistas.add(k);
            ge.append(el('rect', { x: X(x - lado / 2), y: Y(y + lado / 2), width: X(x + lado / 2) - X(x - lado / 2), height: Y(y - lado / 2) - Y(y + lado / 2), class: 'exo-columna' }));
          });
        });
      });
      if (vistas.size) {
        const xs = [...vistas].map(k => Number(k.split(',')[0])), ys = [...vistas].map(k => Number(k.split(',')[1]));
        ge.append(el('text', { x: X(Math.min(...xs)) + 4, y: Y(Math.max(...ys)) - 8, class: 'exo-rot' }, 'exoesqueleto · las columnas bajan de PB a la platea'));
        g.append(ge);
      }
    } else if (p.exo) {
      const ms = medidasNiveles(p), pb = ms.find(m => Math.abs(m.z) < 1e-6) ?? ms[ms.length - 1];
      const nv = (estado.nivelPlanta !== null ? ms.find(m => Math.abs(m.n.cota - estado.nivelPlanta!) < 1e-6) : undefined) ?? pb;
      if (pb && nv) {
        const ref = p.exo.anchoVariable ? nv : pb, sep = separacionEje(p.exo), hx = ref.B / 2 + sep, hy = ref.L / 2 + sep, cx = nv.dx, cy = nv.dy, lado = Math.max(0.25, p.exo.columna.b);
        const ge = el('g', { class: 'exo-planta' });
        ge.append(el('rect', { x: X(cx - hx), y: Y(cy + hy), width: X(cx + hx) - X(cx - hx), height: Y(cy - hy) - Y(cy + hy), class: 'exo-contorno' }));
        const columna = (x: number, y: number) => ge.append(el('rect', { x: X(x - lado / 2), y: Y(y + lado / 2), width: X(x + lado / 2) - X(x - lado / 2), height: Y(y - lado / 2) - Y(y + lado / 2), class: 'exo-columna' }));
        if (p.exo.tipo === 'F') {
          // núcleo con outriggers: brazos desde las caras del núcleo hasta las columnas del perímetro, en los dos vientos;
          // el contorno es el cinturón (si no hay, se borra)
          const c = Math.max(0.5, (p.exo.nucleo ?? Math.min(hx, hy) * 2 / 3) / 2);
          if (p.exo.cinturon === false) ge.firstChild?.remove();
          for (const sg of [-1, 1]) for (const t of [-c, c]) {
            ge.append(el('line', { x1: X(cx + sg * c), y1: Y(cy + t), x2: X(cx + sg * hx), y2: Y(cy + t), class: 'exo-brazo' }));
            ge.append(el('line', { x1: X(cx + t), y1: Y(cy + sg * c), x2: X(cx + t), y2: Y(cy + sg * hy), class: 'exo-brazo' }));
            columna(cx + sg * hx, cy + t); columna(cx + t, cy + sg * hy);
          }
          ge.append(el('text', { x: X(cx - hx) + 4, y: Y(cy + hy) - 5, class: 'exo-rot' }, `outriggers · brazos del núcleo a las columnas${p.exo.cinturon === false ? '' : ' · cinturón en el perímetro'}`));
          g.append(ge);
        } else {
        for (const sx of [-1, 1]) for (const sy of [-1, 1]) columna(cx + sx * hx, cy + sy * hy);
        const na = Math.max(0, Math.round(p.exo.alas ?? 0));
        for (let i = 1; i <= na; i++) { const t = -1 + (2 * i) / (na + 1); for (const s2 of [-1, 1]) { columna(cx + t * hx, cy + s2 * hy); columna(cx + s2 * hx, cy + t * hy); } }
        ge.append(el('text', { x: X(cx - hx) + 4, y: Y(cy + hy) - 5, class: 'exo-rot' }, `exoesqueleto · a ${fmt(sep, 2)} m de la fachada`));
        g.append(ge);
        }
      }
    }
    // caminos
    (p.caminos ?? []).forEach(c => {
      const ps = puntosCamino(c, 3);
      const elegido = caminosSel.has(c.id) || (panelAbierto === 'colocar' && op.matriz === 'camino' && op.camino === c.id);
      g.append(el('polyline', { points: ps.map(q => `${X(q.x)},${Y(q.y)}`).join(' '), class: 'camino' + (elegido ? ' sel' : '') }));
      if (ps.length > 1) { const a = ps[0], b = ps[1]; const ang = (Math.atan2(-(b.y - a.y), b.x - a.x) * 180) / Math.PI; g.append(el('path', { d: 'M0,-4 L8,0 L0,4 z', class: 'camino-ini', transform: `translate(${X(a.x)} ${Y(a.y)}) rotate(${ang})` })); }
      if (elegido || p.caminos!.length < 6) g.append(el('text', { x: X(ps[0].x) + 6, y: Y(ps[0].y) - 6, class: 'camino-rot' }, c.nombre));
    });
    // cotas
    if (op.verCotas) (p.cotas ?? []).forEach(c => { const k = geometria(p, c); dibCota(g, k.a, k.b, k.c1, k.c2, k.valor, k.ang, '', c.id); });
    // medidas del elegido: ancho y alto de su caja
    if (op.cotasElegido && panelAbierto) {
      const s = sel();
      if (!vacia(s)) {
        const k = caja(p.muros.filter(m => resolver(p, s).ids.has(m.id)));
        const off = 18 / v.escala;
        if (k.x1 > k.x0) dibCota(g, { x: k.x0, y: k.y1 }, { x: k.x1, y: k.y1 }, { x: k.x0, y: k.y1 + off }, { x: k.x1, y: k.y1 + off }, k.x1 - k.x0, 0, 'auto');
        if (k.y1 > k.y0) dibCota(g, { x: k.x1, y: k.y0 }, { x: k.x1, y: k.y1 }, { x: k.x1 + off, y: k.y0 }, { x: k.x1 + off, y: k.y1 }, k.y1 - k.y0, 90, 'auto');
      }
    }
    // vistas previas
    if (herr === 'medir' && pts.length && cursor) { g.append(el('line', { x1: X(pts[0].p.x), y1: Y(pts[0].p.y), x2: X(cursor.x), y2: Y(cursor.y), class: 'cota-previa' })); g.append(el('text', { x: X(cursor.x) + 10, y: Y(cursor.y) - 10, class: 'cota-txt' }, `${fmt(Math.hypot(cursor.x - pts[0].p.x, cursor.y - pts[0].p.y), 3)} m`)); }
    if (herr === 'cota' && pts.length && cursor) {
      if (pts.length === 1) g.append(el('line', { x1: X(pts[0].p.x), y1: Y(pts[0].p.y), x2: X(cursor.x), y2: Y(cursor.y), class: 'cota-previa' }));
      else { const cc = cotaDesdeCursor(pts[0].p, pts[1].p, cursor, op.alineada); const k = geometria(p, { id: '', a: { ...pts[0].p }, b: { ...pts[1].p }, ...cc }); dibCota(g, k.a, k.b, k.c1, k.c2, k.valor, k.ang, 'previa'); }
    }
    if ((herr === 'mover' || herr === 'copiar') && pts.length && cursor) {
      const dx = cursor.x - pts[0].p.x, dy = cursor.y - pts[0].p.y, s = sel(), ids = resolver(p, s).ids;
      g.append(el('line', { x1: X(pts[0].p.x), y1: Y(pts[0].p.y), x2: X(cursor.x), y2: Y(cursor.y), class: 'cota-previa' }));
      p.muros.filter(m => ids.has(m.id)).forEach(m => { const kk = caja([m]); g.append(el('rect', { x: X(kk.x0 + dx), y: Y(kk.y1 + dy), width: Math.max(2, (kk.x1 - kk.x0) * v.escala), height: Math.max(2, (kk.y1 - kk.y0) * v.escala), class: 'fantasma' })); });
      g.append(el('text', { x: X(cursor.x) + 10, y: Y(cursor.y) - 10, class: 'cota-txt' }, tipeo ? `${tipeo}▌ m` : `${fmt(Math.hypot(dx, dy))} m`));
    }
    if (herr === 'espejar' && pts.length && cursor) {
      const e = ejeDesdePuntos(pts[0].p, cursor), L = 200 / v.escala, d = e.eje === 'x' ? [0, 1] : e.eje === 'y' ? [1, 0] : e.eje === 'd1' ? [Math.SQRT1_2, Math.SQRT1_2] : [Math.SQRT1_2, -Math.SQRT1_2];
      g.append(el('line', { x1: X(pts[0].p.x - d[0] * L), y1: Y(pts[0].p.y - d[1] * L), x2: X(pts[0].p.x + d[0] * L), y2: Y(pts[0].p.y + d[1] * L), class: 'eje-simetria' }));
    }
    if (herr === 'forma' && pts.length && cursor) {
      const f = formaDe(pts[0].p, cursor);
      if (f) {
        const pf = op.formaQue === 'muro' ? perfilSobreCamino({ v: f, cerrado: true }, op.espCam, op.justCam) : { v: f };
        if (!('error' in pf)) g.append(el('path', { d: [pf.v, ...(pf.huecos ?? [])].map(r => caminoSilueta(r, X, Y)).join(' '), class: 'muro-curvo-previa', 'fill-rule': 'evenodd' }));
      }
    }
    if (herr === 'camino' && caminoNuevo && caminoNuevo.v.length) {
      const c: Camino = { id: '', nombre: '', v: caminoNuevo.v, cerrado: false };
      const ps = puntosCamino(c, 3);
      const fin = caminoNuevo.v[caminoNuevo.v.length - 1];
      if (cursor) {
        if (op.curva && caminoNuevo.ctrl?.length) {
          const cs = caminoNuevo.ctrl, c1 = cs[0], c2 = cs[1] ?? cursor, fin2 = cs.length >= 2 ? cursor : cursor;
          ps.push(...puntosCamino({ id: '', nombre: '', v: [{ ...fin, c1, c2 }, { ...fin2 }], cerrado: false }, 3).slice(1));
          cs.forEach(q => g.append(el('circle', { cx: X(q.x), cy: Y(q.y), r: 3, class: 'camino-paso' })));
          g.append(el('line', { x1: X(fin.x), y1: Y(fin.y), x2: X(c1.x), y2: Y(c1.y), class: 'cota-previa' }));
        } else if (op.arco && op.arcoTg && tangenteFinal(caminoNuevo.v)) { const b = bulgeTangente(tangenteFinal(caminoNuevo.v)!, fin, cursor); ps.push(...puntosCamino({ id: '', nombre: '', v: [{ ...fin, b }, { ...cursor }], cerrado: false }, 3).slice(1)); }
        else if (op.arco && caminoNuevo.paso) { const b = bulgeTresPuntos(fin, caminoNuevo.paso, cursor); ps.push(...puntosCamino({ id: '', nombre: '', v: [{ ...fin, b }, { ...cursor }], cerrado: false }, 3).slice(1)); }
        else ps.push(cursor);
      }
      if (op.muroCurvo) {
        // vista previa del muro: el camino con el tramo que sigue al cursor
        const vv: Camino['v'] = caminoNuevo.v.map(q => ({ ...q }));
        if (cursor) {
          const f = vv[vv.length - 1];
          if (op.curva && caminoNuevo.ctrl?.length) { f.c1 = caminoNuevo.ctrl[0]; f.c2 = caminoNuevo.ctrl[1] ?? cursor; }
          else if (op.arco && op.arcoTg && tangenteFinal(caminoNuevo.v)) f.b = bulgeTangente(tangenteFinal(caminoNuevo.v)!, f, cursor);
          else if (op.arco && caminoNuevo.paso) f.b = bulgeTresPuntos(f, caminoNuevo.paso, cursor);
          vv.push({ x: cursor.x, y: cursor.y });
        }
        const pf = vv.length >= 2 ? perfilSobreCamino({ v: vv, cerrado: false }, op.espCam, op.justCam) : null;
        if (pf && !('error' in pf)) g.append(el('path', { d: caminoSilueta(pf.v, X, Y), class: 'muro-curvo-previa' }));
      }
      g.append(el('polyline', { points: ps.map(q => `${X(q.x)},${Y(q.y)}`).join(' '), class: 'camino previa' }));
      caminoNuevo.v.forEach(q => g.append(el('circle', { cx: X(q.x), cy: Y(q.y), r: 3, class: 'camino-vert' })));
      if (caminoNuevo.paso) g.append(el('circle', { cx: X(caminoNuevo.paso.x), cy: Y(caminoNuevo.paso.y), r: 3, class: 'camino-paso' }));
    }
    tocados.forEach(t => { const m = p.muros.find(x => x.id === t.id); if (m) { const k = caja([m]); g.append(el('rect', { x: X(k.x0) - 3, y: Y(k.y1) - 3, width: (k.x1 - k.x0) * v.escala + 6, height: (k.y1 - k.y0) * v.escala + 6, class: 'tocado' })); } });
    if (herr && cursor && herr !== 'cad') g.append(el('circle', { cx: X(cursor.x), cy: Y(cursor.y), r: 4, class: 'cursor-colocar' }));
    { const u = fijo(); if (u && cursor && tgCursor) g.append(marcaIman(el, tgCursor, u, { X, Y }, true)); }
    if (panelAbierto === 'colocar' && op.matriz === 'polar') g.append(el('path', { d: `M${X(op.cx) - 6},${Y(op.cy)} h12 M${X(op.cx)},${Y(op.cy) - 6} v12`, class: 'centro-polar' }));
    svg.append(g);
  }

  return {
    /** abre el panel y empieza una herramienta (para los comandos de teclado) */
    iniciar: (h: 'mover' | 'copiar' | 'girar' | 'girar-libre' | 'espejar' | 'escalar' | 'desfase' | 'alargar' | 'partir' | 'unir' | 'esquina' | 'cota' | 'medir' | 'camino' | null) => {
      panelAbierto = h === 'cota' || h === 'medir' ? 'cotas' : 'colocar';
      document.dispatchEvent(new CustomEvent('torre:panel-planta', { detail: 'colocar' }));
      panel.classList.remove('plegado'); poner(h);
    },
    /** desde la barra de transformaciones: la herramienta con su instrucción abajo, sin el panel grande */
    herramienta: (h: 'mover' | 'copiar' | 'girar-libre' | 'espejar' | 'escalar') => {
      if (vacia(sel())) { api.mensaje('Primero elegí qué transformar: tocá un muro o un grupo, o varios con el lazo.'); return; }
      if (herr === h) { poner(null); return; }
      desdeBarra = true; panelAbierto = 'colocar'; poner(h);
    },
    /** giros y simetrías al instante, alrededor del centro de lo elegido */
    transformar: (t: 'g90' | 'g270' | 'ex' | 'ey') => {
      const k = cajaSel(estado.proyecto, sel()), c = { x: k.cx, y: k.cy };
      if (t === 'g90' || t === 'g270') operar({ t: 'girar', c, q: t === 'g90' ? 1 : 3 }, false);
      else operar({ t: 'espejar', eje: t === 'ex' ? 'x' : 'y', c }, false);
    },
    hayEleccion: () => !vacia(sel()),
    herramientaActiva: () => herr, instruccion,
    botones: [bColocar, bCotas],
    capa,
    /** la planta cambió de herramienta: se cierra lo de acá */
    cerrar: () => { if (panelAbierto || herr) { panelAbierto = null; herr = null; pts = []; caminoNuevo = null; svg.classList.remove('colocando'); armar(); } },
    activo: () => !!herr || panelAbierto !== null,
    refrescar: () => { if (panelAbierto && !panel.contains(document.activeElement)) armar(); },
  };
}
