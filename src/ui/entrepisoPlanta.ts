/**
 * Entrepiso en la planta (Diseño): vigas, ábacos y capiteles (estructura secundaria; engine/entrepiso.ts).
 *
 * Una herramienta de la barra, «Entrepiso», con su carta:
 *  - Viga: dos toques con el imán de siempre (caras y nudos de muros, columnas, ejes y guías); tipo, ancho y alto.
 *  - Ábaco y Capitel: tocar una columna los pone o, si ya tiene, los elige; «En todas las columnas» los pone de una vez.
 *  - Tocar una viga, un ábaco o un capitel ya hecho lo elige: sus medidas y sus niveles se cambian en la carta; Supr lo borra.
 *  - Viga curva: con la viga elegida, el tirador del medio se arrastra y la curva (un arco por las dos puntas); en la
 *    carta, «Recta / Curva», la flecha y «Del otro lado».
 *
 * El dibujo sigue la convención de los planos: vigas descolgadas e invertidas con línea llena, plana y ábaco con trazos
 * (quedan dentro o debajo de la losa), capitel con el contorno de su borde de arriba.
 *
 * planta.ts solo engancha este módulo: el modo, los toques, el dibujo y las teclas.
 */
import { estado } from './estado';
import { esColumna, formaColumna } from '../engine/renumerar';
import { presenteEn, rectangulos, type Muro } from '../engine/modelo';
import { espesorLosaEn } from '../engine/losasTipo';
import {
  ABACO_POR_DEFECTO, CAPITEL_POR_DEFECTO, NOMBRE_TIPO_VIGA, VIGA_POR_DEFECTO, abacosDe, agrandar, avisosEntrepiso, capitelesDe, centroColumna,
  columnaLlegaA, contornoForma, contornoViga, distanciaViga, enCota, flechaViga, formaAbaco, idNuevo, largoViga, medioViga, nombresEntrepiso, vigasDe,
  type Abaco, type Capitel, type Entrepiso, type Punto, type TipoViga, type Viga,
} from '../engine/entrepiso';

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
}
export type Que = 'viga' | 'abaco' | 'capitel';

const f2 = (x: number) => x.toFixed(2).replace('.', ',');
const mk = <K extends keyof HTMLElementTagNameMap>(t: K, txt = '', cls = '') => { const e = document.createElement(t); if (txt) e.textContent = txt; if (cls) e.className = cls; return e; };

export function crearEntrepisoPlanta(ctx: CtxEntrepiso) {
  let activo = false, que: Que = 'viga';
  let tipoViga: TipoViga = 'descolgada';
  const medidas = { viga: { ...VIGA_POR_DEFECTO.descolgada }, abaco: { forma: 'columna' as Abaco['forma'], vuelo: ABACO_POR_DEFECTO.vuelo, espesor: ABACO_POR_DEFECTO.espesor }, capitel: { ...CAPITEL_POR_DEFECTO } };
  let ini: Punto | null = null, cursor: Punto | null = null, sel: string | null = null;

  const panel = mk('div', '', 'calco-panel piezas-panel entrepiso-panel');
  panel.hidden = true;
  // un botón por herramienta, en el grupo «Entrepiso» de la barra (planta.ts decide qué hace el clic)
  const botones: Record<Que, HTMLButtonElement> = {
    viga: Object.assign(mk('button', 'Viga'), { type: 'button', title: 'Viga: dos toques (descolgada, invertida o plana). Pesa en la carga permanente y puede acoplar tabiques.' }),
    abaco: Object.assign(mk('button', 'Ábaco'), { type: 'button', title: 'Ábaco: tocá una columna (igual a la columna o rectangular)' }),
    capitel: Object.assign(mk('button', 'Capitel'), { type: 'button', title: 'Capitel: tocá una columna (cono, pirámide o polígono, según la columna)' }),
  };
  const marcarBotones = () => (Object.keys(botones) as Que[]).forEach(k => botones[k].setAttribute('aria-pressed', String(activo && que === k)));

  const ent = (): Entrepiso => estado.proyecto.entrepiso ?? {};
  const cambiar = (f: (e: Entrepiso) => void) => estado.cambiar(p => { const e = (p.entrepiso ??= {}); f(e); });
  const zFT = () => { const p = estado.proyecto; return { zF: p.niveles.at(-1)?.cota ?? 0, zT: p.niveles[0]?.cota ?? 0 }; };
  /** las columnas que se ven en el nivel (las que siguen arriba o las que llegan desde abajo) */
  const columnasNivel = (): Muro[] => { const z = ctx.zNivel(), { zF, zT } = zFT(); return estado.proyecto.muros.filter(m => esColumna(m) && (presenteEn(m, z, zF, zT) || columnaLlegaA(m, z))); };
  const columnaBajo = (q: Punto, tol = 0.1) => columnasNivel().find(m => rectangulos(m).some(r => Math.abs(q.x - r.x) <= r.ax / 2 + tol && Math.abs(q.y - r.y) <= r.ay / 2 + tol)) ?? null;
  /**
   * la punta de una viga: el centro de la columna si se toca una (o se pasa cerca), si no el imán de la planta; la
   * segunda punta, además, se endereza si la viga queda a menos de 3° de horizontal o vertical
   */
  const puntaViga = (ev: PointerEvent, desde: Punto | null): Punto => {
    const w = ctx.aMundo(ev), m = columnaBajo(w, 0.35);
    let q = m ? centroColumna(m) : ctx.pegar(ev);
    if (desde) {
      const ang = Math.abs(Math.atan2(q.y - desde.y, q.x - desde.x) * 180 / Math.PI);       // 0 a 180
      if (ang < 3 || ang > 177) q = { x: q.x, y: desde.y };
      else if (Math.abs(ang - 90) < 3) q = { x: desde.x, y: q.y };
    }
    return { x: +q.x.toFixed(3), y: +q.y.toFixed(3) };
  };
  const vigaBajo = (q: Punto) => vigasDe(estado.proyecto).filter(v => enCota(v, ctx.zNivel())).find(v => distanciaViga(q, v) <= v.ancho / 2 + 0.15) ?? null;
  /** arrastre del tirador de la flecha de la viga elegida: la flecha que se ve mientras se arrastra (se guarda al soltar) */
  let flechaPrevia: { id: string; flecha: number } | null = null;
  const conPrevia = (v: Viga): Viga => (flechaPrevia && flechaPrevia.id === v.id ? { ...v, flecha: flechaPrevia.flecha } : v);
  /** la flecha que da el puntero: su distancia a la cuerda (con signo), con un imán a recta y a medio círculo */
  const flechaDesde = (v: Viga, q: Punto) => {
    const dx = v.b.x - v.a.x, dy = v.b.y - v.a.y, c = Math.hypot(dx, dy) || 1;
    let f = ((q.x - v.a.x - dx / 2) * -dy + (q.y - v.a.y - dy / 2) * dx) / c;
    if (Math.abs(f) < 0.08) f = 0;
    if (Math.abs(Math.abs(f) - c / 2) < 0.08) f = Math.sign(f) * c / 2;
    return +Math.max(-c / 2, Math.min(c / 2, f)).toFixed(3);
  };
  const vigaElegida = () => (sel ? vigasDe(estado.proyecto).find(v => v.id === sel) ?? null : null);

  function activar(q?: Que) { if (q && q !== que) { que = q; sel = null; } activo = true; panel.hidden = false; ini = null; armar(); ctx.redibujar(); }
  function desactivar() { activo = false; panel.hidden = true; ini = null; cursor = null; sel = null; marcarBotones(); ctx.redibujar(); }

  // ------------------------------------------------------------------ carta
  function armar() {
    marcarBotones();
    panel.replaceChildren();
    const p = estado.proyecto, nom = nombresEntrepiso(p);
    panel.append(mk('b', 'Entrepiso'));
    const seg = mk('div', '', 'seg seg-chico'); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'Qué se pone');
    ([['viga', 'Viga'], ['abaco', 'Ábaco'], ['capitel', 'Capitel']] as const).forEach(([k, t]) => {
      const b = mk('button', t); b.type = 'button'; b.setAttribute('aria-pressed', String(que === k));
      b.addEventListener('click', () => { que = k; ini = null; sel = null; armar(); ctx.redibujar(); }); seg.append(b);
    });
    panel.append(seg);
    const elegido = sel ? (vigasDe(p).find(v => v.id === sel) ?? abacosDe(p).find(a => a.id === sel) ?? capitelesDe(p).find(k => k.id === sel)) : null;
    if (elegido) armarElegido(elegido, nom.get(elegido.id) ?? elegido.id);
    else if (que === 'viga') armarNuevaViga();
    else armarNuevoEnColumna();
    // la opción de acople y los avisos
    const ac = mk('label', '', 'ep-acople');
    const cb = mk('input'); cb.type = 'checkbox'; cb.checked = !!ent().acoplarVigas;
    cb.addEventListener('change', () => { cambiar(e => { e.acoplarVigas = cb.checked || null; }); ctx.mensaje(cb.checked ? 'Vigas de acople: con el método CIRSOC, la viga que une dos tabiques en línea de la misma pieza entra como dintel al J acoplado.' : 'Vigas de acople apagadas: las vigas solo pesan.'); });
    ac.append(cb, ' Vigas de acople en el cálculo (CIRSOC)');
    ac.title = 'Una viga en el sentido del viento que une dos tabiques en línea de la misma pieza se cuenta como dintel (muros acoplados, método continuo). Apagado, las vigas solo pesan.';
    panel.append(ac);
    const rects = estado.proyecto.muros.flatMap(m => rectangulos(m));
    const av = avisosEntrepiso(p, rects, z => espesorLosaEn(p, z));
    if (av.length) { const ul = mk('ul', '', 'entrepiso-avisos'); av.slice(0, 6).forEach(t => ul.append(mk('li', t))); if (av.length > 6) ul.append(mk('li', `y ${av.length - 6} más…`)); panel.append(ul); }
    const n = vigasDe(p).length + abacosDe(p).length + capitelesDe(p).length;
    if (n) panel.append(mk('span', `${vigasDe(p).length} vigas · ${abacosDe(p).length} ábacos · ${capitelesDe(p).length} capiteles. Pesan en la carga permanente de su nivel (CIRSOC y FEM); la planilla de la cátedra no cambia.`, 'nota-chica'));
  }
  const campo = (etq: string, v: number, f: (x: number) => void, unidad = 'm', tit = '') => {
    const l = mk('label', '', 'fila-vertices'); if (tit) l.title = tit;
    const i = mk('input'); i.type = 'text'; i.inputMode = 'decimal'; i.className = 'campo-vertice'; i.value = f2(v);
    i.addEventListener('change', () => { const x = Number(i.value.replace(',', '.')); if (isFinite(x) && x >= 0) f(x); else i.value = f2(v); });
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
  function armarNuevaViga() {
    const t = mk('div', '', 'seg seg-chico'); t.setAttribute('role', 'group'); t.setAttribute('aria-label', 'Tipo de viga');
    (['descolgada', 'invertida', 'plana'] as const).forEach(k => {
      const b = mk('button', NOMBRE_TIPO_VIGA[k]); b.type = 'button'; b.setAttribute('aria-pressed', String(tipoViga === k));
      b.addEventListener('click', () => { tipoViga = k; medidas.viga = { ...VIGA_POR_DEFECTO[k] }; if (k === 'plana') medidas.viga.alto = espesorLosaEn(estado.proyecto, ctx.zNivel()); armar(); }); t.append(b);
    });
    panel.append(t,
      campo('ancho', medidas.viga.ancho, x => { medidas.viga.ancho = x; }),
      ...(tipoViga === 'plana' ? [] : [campo('alto total', medidas.viga.alto, x => { medidas.viga.alto = x; }, 'm', 'Con la losa incluida')]),
      mk('span', ini ? 'Tocá la otra punta (Esc deja de dibujarla).' : 'Tocá una punta y después la otra: se pegan a muros, columnas, ejes y guías. Va en todos los niveles; los niveles se cambian después en la carta.', 'nota-chica'));
  }
  function armarNuevoEnColumna() {
    if (que === 'abaco') {
      const t = mk('div', '', 'seg seg-chico'); t.setAttribute('role', 'group'); t.setAttribute('aria-label', 'Forma del ábaco');
      ([['columna', 'Igual a la columna'], ['rectangular', 'Rectangular']] as const).forEach(([k, txt]) => {
        const b = mk('button', txt); b.type = 'button'; b.setAttribute('aria-pressed', String(medidas.abaco.forma === k));
        b.addEventListener('click', () => { medidas.abaco.forma = k; armar(); }); t.append(b);
      });
      panel.append(t, campo('vuelo desde la cara', medidas.abaco.vuelo, x => { medidas.abaco.vuelo = x; }, 'm', 'Cuánto sale de cada cara de la columna'),
        campo('espesor bajo la losa', medidas.abaco.espesor, x => { medidas.abaco.espesor = x; }));
    } else {
      panel.append(campo('alto', medidas.capitel.alto, x => { medidas.capitel.alto = x; }), campo('vuelo', medidas.capitel.vuelo, x => { medidas.capitel.vuelo = x; }, 'm', 'Cuánto crece la sección arriba en cada lado'),
        mk('span', 'La forma la da la columna: circular, cono; cuadrada o rectangular, pirámide; poligonal, pirámide de n lados con el mismo giro.', 'nota-chica'));
    }
    const todas = mk('button', 'En todas las columnas'); todas.type = 'button';
    todas.addEventListener('click', () => {
      const cols = columnasNivel().filter(m => !(que === 'abaco' ? abacosDe(estado.proyecto) : capitelesDe(estado.proyecto)).some(e => e.columna === m.id));
      if (!cols.length) { ctx.mensaje('No hay columnas sin ' + (que === 'abaco' ? 'ábaco' : 'capitel') + ' en este nivel.'); return; }
      cambiar(e => cols.forEach(m => poner(e, m)));
      ctx.mensaje(`${cols.length} ${que === 'abaco' ? 'ábacos' : 'capiteles'} puestos, en todos los niveles de cada columna.`); armar();
    });
    panel.append(mk('span', `Tocá una columna para ponerle ${que === 'abaco' ? 'un ábaco' : 'un capitel'} (o elegir el que tiene).`, 'nota-chica'), todas);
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
    const mod = <T extends Viga | Abaco | Capitel>(f: (o: T) => void) => { cambiar(e => { const o = [...(e.vigas ?? []), ...(e.abacos ?? []), ...(e.capiteles ?? [])].find(y => y.id === id); if (o) f(o as T); }); armar(); };
    const borrar = mk('button', 'Borrar'); borrar.type = 'button'; borrar.title = 'También: Supr';
    borrar.addEventListener('click', () => borrarElegido());
    const listo = mk('button', 'Listo'); listo.type = 'button'; listo.title = 'Deja de editarlo y vuelve a poner';
    listo.addEventListener('click', () => { sel = null; armar(); ctx.redibujar(); });
    if ('a' in x && typeof x.a === 'object') {
      const v = x as Viga;
      const t = mk('div', '', 'seg seg-chico'); t.setAttribute('role', 'group'); t.setAttribute('aria-label', 'Tipo de viga');
      (['descolgada', 'invertida', 'plana'] as const).forEach(k => { const b = mk('button', NOMBRE_TIPO_VIGA[k]); b.type = 'button'; b.setAttribute('aria-pressed', String(v.tipo === k)); b.addEventListener('click', () => mod<Viga>(o => { o.tipo = k; if (k === 'plana') { o.alto = espesorLosaEn(estado.proyecto, ctx.zNivel()); if (o.ancho < 0.4) o.ancho = VIGA_POR_DEFECTO.plana.ancho; } })); t.append(b); });
      const fl = flechaViga(v), cuerda = Math.hypot(v.b.x - v.a.x, v.b.y - v.a.y);
      const forma = mk('div', '', 'seg seg-chico'); forma.setAttribute('role', 'group'); forma.setAttribute('aria-label', 'Recta o curva');
      ([['recta', 'Recta'], ['curva', 'Curva']] as const).forEach(([k, txt]) => {
        const b = mk('button', txt); b.type = 'button'; b.setAttribute('aria-pressed', String(k === 'curva' ? !!fl : !fl));
        b.addEventListener('click', () => mod<Viga>(o => { o.flecha = k === 'recta' ? null : +(fl || cuerda / 8).toFixed(3); })); forma.append(b);
      });
      const curva = fl ? [campo('flecha', Math.abs(fl), x => mod<Viga>(o => { o.flecha = Math.min(x, cuerda / 2) * (Math.sign(fl) || 1) || null; }), 'm', `Del medio de la cuerda al medio del arco (hasta ${f2(cuerda / 2)} m: medio círculo). También se arrastra el tirador del medio de la viga.`),
        Object.assign(mk('button', 'Del otro lado'), { type: 'button', onclick: () => mod<Viga>(o => { o.flecha = -fl; }) })] : [];
      panel.append(mk('b', `Viga ${nombre} · ${f2(largoViga(v))} m${fl ? ' de arco' : ''}`), t, forma, ...curva, campo('ancho', v.ancho, a => mod<Viga>(o => { o.ancho = Math.max(0.05, a); })),
        ...(v.tipo === 'plana' ? [] : [campo('alto total', v.alto, a => mod<Viga>(o => { o.alto = Math.max(0.05, a); }))]),
        ...niveles(v, (k, z) => mod<Viga>(o => { o[k] = z; })), mk('div', '', 'fila-acciones'));
    } else if ('forma' in x) {
      const ab = x as Abaco, m = estado.proyecto.muros.find(w => w.id === ab.columna);
      const t = mk('div', '', 'seg seg-chico'); t.setAttribute('role', 'group');
      ([['columna', 'Igual a la columna'], ['rectangular', 'Rectangular']] as const).forEach(([k, txt]) => { const b = mk('button', txt); b.type = 'button'; b.setAttribute('aria-pressed', String(ab.forma === k)); b.addEventListener('click', () => mod<Abaco>(o => { o.forma = k; })); t.append(b); });
      panel.append(mk('b', `Ábaco ${nombre} en ${m?.id ?? ab.columna}`), t,
        campo(ab.forma === 'rectangular' ? 'a (en x)' : 'ancho total', ab.a, a => mod<Abaco>(o => { o.a = Math.max(0.1, a); })),
        ...(ab.forma === 'rectangular' ? [campo('b (en y)', ab.b, b => mod<Abaco>(o => { o.b = Math.max(0.1, b); }))] : []),
        campo('espesor bajo la losa', ab.espesor, e => mod<Abaco>(o => { o.espesor = Math.max(0.02, e); })),
        ...niveles(ab, (k, z) => mod<Abaco>(o => { o[k] = z; })));
    } else {
      const k = x as Capitel, m = estado.proyecto.muros.find(w => w.id === k.columna);
      panel.append(mk('b', `Capitel ${nombre} en ${m?.id ?? k.columna}`), campo('alto', k.alto, a => mod<Capitel>(o => { o.alto = Math.max(0.05, a); })),
        campo('vuelo', k.vuelo, v => mod<Capitel>(o => { o.vuelo = v; })), ...niveles(k, (kk, z) => mod<Capitel>(o => { o[kk] = z; })));
    }
    const fila = mk('div', '', 'fila-acciones'); fila.append(listo, borrar); panel.append(fila);
  }
  function borrarElegido() {
    if (!sel) return false;
    const id = sel, nombre = nombresEntrepiso(estado.proyecto).get(id) ?? id;
    cambiar(e => { e.vigas = (e.vigas ?? []).filter(v => v.id !== id); e.abacos = (e.abacos ?? []).filter(a => a.id !== id); e.capiteles = (e.capiteles ?? []).filter(k => k.id !== id); });
    sel = null; armar(); ctx.mensaje(`${nombre} borrado.`);
    return true;
  }

  // ------------------------------------------------------------------ toques
  function pointerdown(ev: PointerEvent): boolean {
    if (!activo || ev.button !== 0) return false;
    ev.preventDefault();
    const w = ctx.aMundo(ev), p = estado.proyecto, z = ctx.zNivel();
    if (que === 'viga') {
      // el tirador de la flecha de la viga elegida
      const ve = vigaElegida();
      if (!ini && ve && enCota(ve, z)) {
        const m = medioViga(ve);
        if (Math.hypot(ctx.X(w.x) - ctx.X(m.x), ctx.Y(w.y) - ctx.Y(m.y)) <= 14) {
          flechaPrevia = { id: ve.id, flecha: flechaViga(ve) };
          const soltar = () => {
            removeEventListener('pointerup', soltar); removeEventListener('pointercancel', soltar);
            const fp = flechaPrevia; flechaPrevia = null;
            if (!fp) return;
            cambiar(e => { const o = (e.vigas ?? []).find(x => x.id === fp.id); if (o) o.flecha = fp.flecha || null; });
            const vv = vigasDe(estado.proyecto).find(x => x.id === fp.id);
            ctx.mensaje(fp.flecha ? `Viga curva: flecha ${f2(Math.abs(fp.flecha))} m, ${vv ? f2(largoViga(vv)) : ''} m de arco.` : 'Viga recta.');
            armar(); ctx.redibujar();
          };
          addEventListener('pointerup', soltar); addEventListener('pointercancel', soltar);
          ctx.redibujar(); return true;
        }
      }
      if (!ini) {
        // tocar una viga ya hecha la elige
        const vb = vigaBajo(w);
        if (vb) { sel = vb.id; armar(); ctx.redibujar(); return true; }
        ini = puntaViga(ev, null); sel = null; armar(); ctx.redibujar(); return true;
      }
      const q = puntaViga(ev, ini);
      if (Math.hypot(q.x - ini.x, q.y - ini.y) < 0.3) { ctx.mensaje('La viga es muy corta: tocá la otra punta más lejos.'); return true; }
      const a = ini; ini = null;
      let id = '';
      cambiar(e => { id = idNuevo({ ...p, entrepiso: e }, 'v'); (e.vigas ??= []).push({ id, a, b: q, tipo: tipoViga, ancho: medidas.viga.ancho, alto: tipoViga === 'plana' ? espesorLosaEn(p, z) : medidas.viga.alto }); });
      const nombre = nombresEntrepiso(estado.proyecto).get(id) ?? id;
      ctx.mensaje(`Viga ${nombre} ${NOMBRE_TIPO_VIGA[tipoViga].toLowerCase()} de ${f2(Math.hypot(q.x - a.x, q.y - a.y))} m (${f2(medidas.viga.ancho)} × ${f2(tipoViga === 'plana' ? espesorLosaEn(p, z) : medidas.viga.alto)}) en todos los niveles. Seguí con otra o tocala para cambiarla.`);
      armar(); return true;
    }
    const m = columnaBajo(w, 0.35);
    if (!m) { ctx.mensaje('Tocá una columna.'); return true; }
    const ya = (que === 'abaco' ? abacosDe(p) : capitelesDe(p)).find(e => e.columna === m.id);
    if (ya) { sel = ya.id; armar(); ctx.redibujar(); return true; }
    if (!formaColumna(m)) { ctx.mensaje(`${m.id} es columna de pórtico: no lleva ${que === 'abaco' ? 'ábaco' : 'capitel'}.`); return true; }
    let id = ''; cambiar(e => { id = poner(e, m); });
    sel = id; armar();
    ctx.mensaje(`${que === 'abaco' ? 'Ábaco' : 'Capitel'} ${nombresEntrepiso(estado.proyecto).get(id)} en ${m.id}, en todos los niveles de la columna.`);
    return true;
  }
  function pointermove(ev: PointerEvent): boolean {
    if (activo && flechaPrevia) {
      const v = vigasDe(estado.proyecto).find(x => x.id === flechaPrevia!.id);
      if (v) { flechaPrevia.flecha = flechaDesde(v, ctx.aMundo(ev)); ctx.redibujar(); }
      return true;
    }
    if (!activo || que !== 'viga' || !ini) return false;
    cursor = puntaViga(ev, ini); ctx.redibujar(); return true;
  }
  function tecla(ev: KeyboardEvent): boolean {
    if (!activo || (ev.target as HTMLElement).closest?.('input, select, textarea')) return false;
    if (ev.key === 'Escape') { if (ini) { ini = null; cursor = null; armar(); ctx.redibujar(); } else if (sel) { sel = null; armar(); ctx.redibujar(); } else return false; return true; }
    if ((ev.key === 'Delete' || ev.key === 'Backspace') && sel) { ev.preventDefault(); return borrarElegido(); }
    return false;
  }

  // ------------------------------------------------------------------ dibujo
  function dibujar(svg: SVGSVGElement) {
    const p = estado.proyecto, z = ctx.zNivel(), { X, Y, el } = ctx;
    if (!p.entrepiso && !(activo && ini)) return;
    const g = el('g', { class: `entrepiso-planta${activo ? ' activo' : ''}` });
    const pts = (v: Punto[]) => v.map(q => `${X(q.x).toFixed(1)},${Y(q.y).toFixed(1)}`).join(' ');
    const nom = nombresEntrepiso(p), cols = new Map(p.muros.filter(esColumna).map(m => [m.id, m]));
    abacosDe(p).forEach(ab => {
      const m = cols.get(ab.columna); if (!m || !enCota(ab, z)) return;
      const c = centroColumna(m), f = formaAbaco(ab, formaColumna(m));
      g.append(el('polygon', { points: pts(contornoForma(f, c.x, c.y)), class: `ep-abaco${sel === ab.id ? ' elegido' : ''}` }));
      g.append(el('text', { x: X(c.x), y: Y(c.y) + (Y(c.y - (f.forma === 'rectangular' ? f.ay : f.D) / 2) - Y(c.y)) - 3, class: 'etiqueta ep-txt', 'text-anchor': 'middle' }, nom.get(ab.id) ?? ''));
    });
    capitelesDe(p).forEach(k => {
      const m = cols.get(k.columna), fc = m ? formaColumna(m) : null; if (!m || !fc || !enCota(k, z)) return;
      const c = centroColumna(m);
      g.append(el('polygon', { points: pts(contornoForma(agrandar(fc, k.vuelo), c.x, c.y)), class: `ep-capitel${sel === k.id ? ' elegido' : ''}` }));
    });
    vigasDe(p).forEach(v0 => {
      if (!enCota(v0, z)) return;
      const v = conPrevia(v0);
      g.append(el('polygon', { points: pts(contornoViga(v)), class: `ep-viga ${v.tipo}${sel === v.id ? ' elegido' : ''}` }));
      const { x: mx, y: my } = medioViga(v);
      const t = el('text', { x: X(mx), y: Y(my) - (activo && sel === v.id ? 12 : 4), class: 'etiqueta ep-txt', 'text-anchor': 'middle' }, `${nom.get(v.id) ?? ''} ${v.tipo === 'plana' ? 'pl.' : `${Math.round(v.ancho * 100)}×${Math.round(v.alto * 100)}`}`);
      t.append(el('title', {}, `Viga ${nom.get(v.id)} ${NOMBRE_TIPO_VIGA[v.tipo].toLowerCase()} de ${f2(v.ancho)} × ${f2(v.alto)} m, ${f2(largoViga(v))} m de largo`));
      g.append(t);
      // la viga elegida: su cuerda (si es curva) y el tirador para curvarla
      if (activo && sel === v.id) {
        if (flechaViga(v)) g.append(el('line', { x1: X(v.a.x), y1: Y(v.a.y), x2: X(v.b.x), y2: Y(v.b.y), class: 'ep-cuerda' }));
        const tir = el('circle', { cx: X(mx), cy: Y(my), r: 6, class: 'ep-tirador' });
        tir.append(el('title', {}, 'Arrastrar para curvar la viga (un arco por las dos puntas); de vuelta a la cuerda, queda recta'));
        g.append(tir);
        if (flechaPrevia?.id === v.id) g.append(el('text', { x: X(mx) + 10, y: Y(my) - 10, class: 'etiqueta ep-txt' }, flechaPrevia.flecha ? `flecha ${f2(Math.abs(flechaPrevia.flecha))} m · ${f2(largoViga(v))} m` : 'recta'));
      }
    });
    if (activo && ini && cursor) {
      const vp: Viga = { id: '', a: ini, b: cursor, tipo: tipoViga, ancho: medidas.viga.ancho, alto: medidas.viga.alto };
      g.append(el('polygon', { points: pts(contornoViga(vp)), class: 'ep-viga previa' }));
      g.append(el('text', { x: X(cursor.x) + 10, y: Y(cursor.y) - 10, class: 'etiqueta ep-txt' }, `${f2(largoViga(vp))} m`));
    } else if (activo && ini) g.append(el('circle', { cx: X(ini.x), cy: Y(ini.y), r: 4, class: 'ep-punta' }));
    svg.appendChild(g);
  }

  return {
    panel, botones, get activo() { return activo; }, get que() { return que; }, activar, desactivar, armar,
    dibujar, pointerdown, pointermove, tecla,
  };
}
