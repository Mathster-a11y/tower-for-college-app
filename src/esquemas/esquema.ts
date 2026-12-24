/**
 * El esquema en la página: datos (píldoras afuera de las tarjetas), tarjetas, puertos y cables.
 *
 * Tarjeta de cinco piezas: título, entradas, ecuación, resultado y salida.
 *  - Horizontal: entradas a la izquierda (una fila por entrada, su puerto en el borde izquierdo), título arriba,
 *    ecuación al centro, resultado abajo y la salida a la derecha (el símbolo y su punto en el borde derecho).
 *  - Vertical: el nombre de costado en un lomo, entradas arriba (puertos en el borde de arriba), salida abajo.
 * El modo general (la disposición de todo el esquema) y el de cada tarjeta se cambian por separado.
 *
 * Pieles: «circuito» (R3: redondeada, cables curvos, título en L con la salida) y «plano» (R2: rótulo de plano,
 * cables a 45°, puertos en rombo). Los puertos van del punto (sale) al aro (llega), centrados sobre el borde.
 *
 * Para enseñar con el esquema:
 *  - un dato con `valor` se arrastra de costado (o con las flechas del teclado) y quien usa el motor recalcula;
 *  - mientras tanto, `revelar` muestra los números en lugar de los símbolos en lo que depende de ese dato;
 *  - al pasar el mouse por un símbolo (marcado con `data-uso`) se iluminan todos sus usos;
 *  - `ponerEstado` marca una tarjeta que verifica o no verifica (y escribe su chip `.me-estado`).
 */
import { asignarCapas, claveArista, esPaso, ordenarCapas, posicionTransversal } from './disposicion';
import { cableCurvo, cablePlano, type Punto, type Puerto } from './cables';

export type Piel = 'circuito' | 'plano';
export type Modo = 'h' | 'v';
export type Division = 'barra' | 'linea';
export const PIELES: { id: Piel; nombre: string }[] = [{ id: 'circuito', nombre: 'Circuito' }, { id: 'plano', nombre: 'Plano técnico' }];

export interface DefDato {
  id: string;
  /** el contenido de la píldora (lo arma quien usa el motor: símbolo = valor) */
  el: HTMLElement;
  /** color de la variable (0 a 7), o nada: gris */
  color?: number | null;
  grupo?: string;
  /** viene de otro lado (otro capítulo, otra hoja): se ve punteada y no se arrastra */
  externo?: boolean;
  /** texto de ayuda (qué es y de dónde sale) */
  ayuda?: string;
  /** un dato que se puede cambiar arrastrándolo de costado: 6 px por paso */
  valor?: ValorDato;
}
export interface ValorDato {
  leer(): number;
  min: number; max: number; paso: number;
  /** cambió el valor (fin: se soltó o fue un paso con el teclado) */
  alCambiar(x: number, fin: boolean): void;
}
export type Estado = 'verifica' | 'no-verifica' | null;
export interface DefTarjeta {
  id: string;
  titulo: string;
  /** lo que usa, en el orden en que aparece en la ecuación: el id y su símbolo (HTML) */
  entradas: { id: string; html: string }[];
  ecuacion: Node;
  /** la fila de abajo: símbolo = valor, unidad, verifica… */
  resultado: Node;
  /** el símbolo de la salida (HTML) */
  salida: string;
  color?: number | null;
  grupo?: string;
  clases?: string[];
  /** código del rótulo (piel plano), por ejemplo «EC-02» */
  codigo?: string;
  /**
   * el cálculo desplegado: la ecuación con los números puestos y el resultado (ver `lineaDesarrollo`). Se arma cada
   * vez que se muestra o que cambian los números (`redibujar`).
   */
  desarrollo?: () => Node | null;
  /** capa mínima (0 = la primera) */
  capaMinima?: number;
}
export interface Ajuste { modo?: Modo; division?: Division; desplegado?: boolean }
export interface OpcionesEsquema {
  piel?: Piel; modo?: Modo; division?: Division;
  /** todas las tarjetas con el cálculo desplegado */
  desplegar?: boolean;
  /** ajustes de cada tarjeta (lo que difiere del general) */
  porTarjeta?: Record<string, Ajuste>;
  /** los grupos en orden (su color de fondo y su nombre) */
  grupos?: string[];
  /** posiciones a mano: esquina de arriba a la izquierda, en px del esquema */
  posiciones?: Record<string, Punto>;
  /** cada nodo se arrastra a cualquier lugar */
  mover?: boolean;
  alMover?(pos: Record<string, Punto>): void;
  /** clases propias de quien usa el motor, para el lienzo */
  clase?: string;
  /** se tocó un nodo (una tarjeta, o un dato sin arrastrarlo); no se avisa mientras se mueve a mano */
  alTocar?(id: string): void;
  /** cambió el modo o la división de una tarjeta desde su menú */
  alAjustar?(id: string, a: Ajuste): void;
}
export interface Esquema {
  el: HTMLElement;
  nodo(id: string): HTMLElement | undefined;
  readonly piel: Piel; readonly modo: Modo; readonly division: Division; readonly desplegado: boolean;
  ponerPiel(p: Piel): void;
  /** despliega (o pliega) el cálculo de todas las tarjetas que lo tienen */
  ponerDesplegado(b: boolean): void;
  ponerModo(m: Modo): void;
  ponerDivision(d: Division): void;
  ajustarTarjeta(id: string, a: Ajuste | null): void;
  enfocar(id: string | null): void;
  elegir(id: string | null): void;
  /** vuelve a dibujar los cables (cambió un número) */
  redibujar(): void;
  /** vuelve a acomodar todo (cambió el tamaño de las tarjetas) */
  reacomodar(): void;
  /** lo que depende (directa o indirectamente) de un nodo */
  dependientes(id: string): Set<string>;
  /** muestra los números (texto(id)) en lugar de los símbolos marcados con data-uso de esos ids; vacío: todos vuelven */
  revelar(ids: Set<string>, texto: (id: string) => string): void;
  /** marca una tarjeta que verifica o no verifica y escribe su chip `.me-estado` (si tiene uno) */
  ponerEstado(id: string, e: Estado, textos?: { si: string; no: string; nada: string }): void;
}

const NS = 'http://www.w3.org/2000/svg';
const PASO = 10;

export function crearEsquema(datos: DefDato[], tarjetas: DefTarjeta[], op: OpcionesEsquema = {}): Esquema {
  let piel: Piel = op.piel ?? 'circuito', modo: Modo = op.modo ?? 'h', division: Division = op.division ?? 'barra', desplegar = !!op.desplegar;
  const ajustes = new Map<string, Ajuste>(Object.entries(op.porTarjeta ?? {}));
  const raiz = document.createElement('div');
  const svgGrupos = document.createElementNS(NS, 'svg'), svgCables = document.createElementNS(NS, 'svg');
  svgGrupos.setAttribute('class', 'me-grupos'); svgCables.setAttribute('class', 'me-cables');
  svgGrupos.setAttribute('aria-hidden', 'true'); svgCables.setAttribute('aria-hidden', 'true');
  const capaPuertos = document.createElement('div'); capaPuertos.className = 'me-puertos';
  raiz.append(svgGrupos, svgCables);

  // ---- nodos
  const nodos = new Map<string, HTMLElement>(), defT = new Map(tarjetas.map(t => [t.id, t])), defD = new Map(datos.map(d => [d.id, d]));
  const colorDe = (id: string) => defT.get(id)?.color ?? defD.get(id)?.color ?? null;
  const cl = (c: number | null | undefined) => (c === null || c === undefined ? 'me-gris' : `me-c${c}`);
  datos.forEach(d => {
    const e = document.createElement('div');
    e.className = `me-nodo me-dato ${cl(d.color)}${d.externo ? ' me-externo' : ''}${d.valor && !d.externo ? ' me-arrastrable' : ''}`; e.dataset.id = d.id;
    if (d.ayuda) e.title = d.ayuda;
    e.append(d.el);
    nodos.set(d.id, e); raiz.append(e);
    if (d.valor && !d.externo && !op.mover) arrastrable(e, d.id, d.valor);
    else e.addEventListener('click', () => { if (!op.mover) op.alTocar?.(d.id); });
  });
  const span = (c: string, html?: string) => { const e = document.createElement('span'); e.className = c; if (html !== undefined) e.innerHTML = html; return e; };
  tarjetas.forEach(t => {
    const e = document.createElement('div');
    e.className = ['me-nodo', 'me-tarjeta', cl(t.color), ...(t.clases ?? [])].join(' '); e.dataset.id = t.id;
    e.tabIndex = 0;
    const tit = document.createElement('div'); tit.className = 'me-tit'; tit.append(span('', ''));
    (tit.firstChild as HTMLElement).textContent = t.titulo;
    tit.dataset.cod = t.codigo ?? '';
    const ent = document.createElement('div'); ent.className = 'me-ent';
    t.entradas.forEach(x => { const s = span(`me-in ${cl(colorDe(x.id))}`, x.html); s.dataset.de = x.id; ent.append(s); });
    const ec = document.createElement('div'); ec.className = 'me-ec'; ec.append(t.ecuacion);
    const res = document.createElement('div'); res.className = 'me-res'; res.append(t.resultado);
    const sal = document.createElement('div'); sal.className = 'me-sal'; sal.append(span(`me-out ${cl(t.color)}`, t.salida));
    const des = document.createElement('div'); des.className = 'me-des';
    if (!t.entradas.length) ent.classList.add('me-vacia');
    e.append(tit, ent, ec, des, res, sal);
    nodos.set(t.id, e); raiz.append(e);
  });
  raiz.append(capaPuertos);
  // aristas: de lo que se usa a la tarjeta que lo usa (una vez cada par)
  const entradas = new Map<string, string[]>();
  datos.forEach(d => entradas.set(d.id, []));
  tarjetas.forEach(t => entradas.set(t.id, [...new Set(t.entradas.map(x => x.id).filter(x => x !== t.id && (defT.has(x) || defD.has(x))))]));
  const aristas: [string, string][] = [];
  entradas.forEach((u, id) => u.forEach(x => aristas.push([x, id])));
  const grupo = new Map<string, string>();
  [...datos, ...tarjetas].forEach(x => { if (x.grupo) grupo.set(x.id, x.grupo); });
  // un dato sin grupo va con quien lo usa, si todos los que lo usan son del mismo
  datos.forEach(d => {
    if (d.grupo) return;
    const g = new Set(aristas.filter(([a]) => a === d.id).map(([, b]) => grupo.get(b)));
    if (g.size === 1 && [...g][0]) grupo.set(d.id, [...g][0]!);
  });

  const modoDe = (id: string): Modo => (defT.has(id) ? ajustes.get(id)?.modo ?? modo : modo);
  const divDe = (id: string): Division => ajustes.get(id)?.division ?? division;
  const desDe = (id: string): boolean => !!defT.get(id)?.desarrollo && (ajustes.get(id)?.desplegado ?? desplegar);
  /** el cálculo desplegado de las tarjetas abiertas, con los números de ahora */
  const llenarDesarrollos = () => tarjetas.forEach(t => {
    const d = nodos.get(t.id)!.querySelector<HTMLElement>('.me-des')!;
    if (!desDe(t.id)) { if (d.firstChild) d.replaceChildren(); return; }
    const c = t.desarrollo!();
    if (c) d.replaceChildren(c); else d.replaceChildren();
  });
  const aplicarClases = () => {
    raiz.className = `${op.clase ? `${op.clase} ` : ''}me-esquema me-${piel} me-m${modo}${op.mover ? ' me-moviendo' : ''}`;
    tarjetas.forEach(t => { const e = nodos.get(t.id)!; e.dataset.modo = modoDe(t.id); e.classList.toggle('me-div-linea', divDe(t.id) === 'linea'); e.classList.toggle('me-desplegado', desDe(t.id)); });
    llenarDesarrollos();
  };
  aplicarClases();

  // ---- medidas (en px del esquema, aunque esté con zoom)
  const escala = () => { const b = raiz.getBoundingClientRect(); return b.width / (raiz.offsetWidth || 1) || 1; };
  const rel = (e: Element, z = escala()) => { const a = e.getBoundingClientRect(), b = raiz.getBoundingClientRect(); return { l: (a.left - b.left) / z, t: (a.top - b.top) / z, r: (a.right - b.left) / z, b: (a.bottom - b.top) / z }; };
  /** puerto de salida y de entrada de un nodo, relativos a su esquina, con su dirección hacia afuera */
  const salidaDe = (id: string, z: number): Puerto => {
    const n = nodos.get(id)!, bn = rel(n, z), w = bn.r - bn.l, h = bn.b - bn.t;
    if (!defT.has(id)) return modo === 'h' ? { x: w, y: h / 2, dx: 1, dy: 0 } : { x: w / 2, y: h, dx: 0, dy: 1 };
    if (modoDe(id) === 'h') { const s = rel(n.querySelector('.me-out')!, z); return { x: w, y: (s.t + s.b) / 2 - bn.t, dx: 1, dy: 0 }; }
    const s = rel(n.querySelector('.me-res .me-sim, .me-res [data-sim], .me-res')!, z);
    const x = n.querySelector('.me-res .me-sim, .me-res [data-sim]') ? (s.l + s.r) / 2 - bn.l : Math.min(w - 12, 28);
    return { x, y: h, dx: 0, dy: 1 };
  };
  const entradaDe = (id: string, de: string, z: number): Puerto => {
    const n = nodos.get(id)!, bn = rel(n, z), s = n.querySelector(`.me-in[data-de="${CSS.escape(de)}"]`);
    const bs = s ? rel(s, z) : bn;
    return modoDe(id) === 'h' ? { x: 0, y: (bs.t + bs.b) / 2 - bn.t, dx: -1, dy: 0 } : { x: (bs.l + bs.r) / 2 - bn.l, y: 0, dx: 0, dy: -1 };
  };

  // ---- acomodo
  const pos = new Map<string, Punto>(), centroPaso = new Map<string, Punto>();
  const movidas = new Map<string, Punto>(Object.entries(op.posiciones ?? {}).filter(([id]) => nodos.has(id)));
  let rutas = new Map<string, string[]>();
  let listo = false;
  const acomodar = () => {
    const z = escala();
    const ids = [...nodos.keys()];
    const tam = new Map(ids.map(id => { const b = rel(nodos.get(id)!, z); return [id, { w: b.r - b.l, h: b.b - b.t }]; }));
    const minimo = new Map(tarjetas.filter(t => t.capaMinima !== undefined).map(t => [t.id, t.capaMinima!]));
    const capa = asignarCapas(ids, entradas, minimo);
    const lugar = (de: string, a: string) => { const e = entradas.get(a) ?? []; return (e.indexOf(de) + 1) / (e.length + 1); };
    const cs = ordenarCapas(ids, capa, aristas, grupo, lugar);
    rutas = cs.rutas;
    const H = modo === 'h';
    const prin = (id: string) => (esPaso(id) ? PASO : H ? tam.get(id)!.w : tam.get(id)!.h);
    const trans = (id: string) => (esPaso(id) ? PASO : H ? tam.get(id)!.h : tam.get(id)!.w);
    // tramos entre capas vecinas con sus puertos (transversales)
    const tramos: { a: string; b: string; pa: number; pb: number }[] = [];
    let cruzan = cs.orden.map(() => 0);
    rutas.forEach(r => {
      const de = r[0], a = r[r.length - 1];
      for (let i = 0; i + 1 < r.length; i++) {
        const x = r[i], y = r[i + 1];
        const px = esPaso(x) ? PASO / 2 : (() => { const p = salidaDe(de, z); return H ? p.y : p.x; })();
        const py = esPaso(y) ? PASO / 2 : (() => { const p = entradaDe(a, de, z); return H ? p.y : p.x; })();
        tramos.push({ a: x, b: y, pa: px, pb: py });
        cruzan[cs.capa.get(x)!]++;
      }
    });
    const largo = new Map(cs.orden.flat().map(id => [id, trans(id)]));
    const t = posicionTransversal(cs.orden, largo, tramos, piel === 'plano' ? 22 : 20);
    // capas a lo largo del flujo: el hueco crece con los cables que lo cruzan
    let u = 24;
    cruzan = cruzan.map(n => Math.min(140, (H ? 60 : 54) + 5 * Math.max(0, n - 2)));
    cs.orden.forEach((o, k) => {
      const ancho = Math.max(PASO, ...o.map(prin));
      o.forEach(id => {
        // los datos, contra el final de su capa (cerca de quien los usa); las tarjetas, centradas
        const du = esPaso(id) ? (ancho - PASO) / 2 : defD.has(id) ? ancho - prin(id) : (ancho - prin(id)) / 2;
        const p = H ? { x: u + du, y: 24 + t.get(id)! } : { x: 24 + t.get(id)!, y: u + du };
        if (esPaso(id)) centroPaso.set(id, { x: p.x + PASO / 2, y: p.y + PASO / 2 }); else pos.set(id, p);
      });
      u += ancho + cruzan[k];
    });
    colocar();
    listo = true;
  };
  const colocar = () => {
    nodos.forEach((e, id) => { const p = movidas.get(id) ?? pos.get(id) ?? { x: 0, y: 0 }; e.style.left = `${p.x}px`; e.style.top = `${p.y}px`; });
    ajustarTamano();
  };
  const ajustarTamano = () => {
    let r = 0, b = 0;
    nodos.forEach(e => { r = Math.max(r, e.offsetLeft + e.offsetWidth); b = Math.max(b, e.offsetTop + e.offsetHeight); });
    raiz.style.width = `${r + 24}px`; raiz.style.height = `${b + 24}px`;
  };

  // ---- cables y puertos
  const dibujar = () => {
    if (!raiz.isConnected) return;
    if (!listo) acomodar();
    const z = escala();
    svgCables.setAttribute('width', String(raiz.offsetWidth)); svgCables.setAttribute('height', String(raiz.offsetHeight));
    svgCables.replaceChildren(); capaPuertos.replaceChildren();
    const esquina = (id: string) => { const b = rel(nodos.get(id)!, z); return { x: b.l, y: b.t }; };
    const mas = (p: Puerto, c: Punto): Puerto => ({ ...p, x: p.x + c.x, y: p.y + c.y });
    const puntos = new Map<string, { p: Puerto; c: string; sale: boolean }>();
    rutas.forEach((r, k) => {
      const de = r[0], a = r[r.length - 1];
      const o = mas(salidaDe(de, z), esquina(de)), l = mas(entradaDe(a, de, z), esquina(a));
      const libre = movidas.has(de) || movidas.has(a);
      const paso = libre ? [] : r.slice(1, -1).map(id => centroPaso.get(id)!).filter(Boolean);
      const d = piel === 'plano' ? cablePlano(o, l, paso, modo === 'h' ? 'x' : 'y') : cableCurvo(o, l, paso, modo === 'h' ? 'x' : 'y');
      const p = document.createElementNS(NS, 'path');
      p.setAttribute('d', d); p.setAttribute('class', `me-cable ${cl(colorDe(de))}`);
      p.dataset.de = de; p.dataset.a = a; p.dataset.k = k;
      svgCables.append(p);
      puntos.set(`s:${de}`, { p: o, c: cl(colorDe(de)), sale: true });
      puntos.set(`l:${a}:${de}`, { p: l, c: cl(colorDe(de)), sale: false });
    });
    puntos.forEach(({ p, c, sale }) => {
      const i = document.createElement('i');
      i.className = `me-pt ${c}${sale ? ' me-sale' : ''}`;
      i.style.left = `${p.x}px`; i.style.top = `${p.y}px`;
      capaPuertos.append(i);
    });
    dibujarGrupos();
    enfocar(elegido);
  };
  const dibujarGrupos = () => {
    svgGrupos.setAttribute('width', String(raiz.offsetWidth)); svgGrupos.setAttribute('height', String(raiz.offsetHeight));
    svgGrupos.replaceChildren();
    (op.grupos ?? []).forEach((g, gi) => {
      const ids = [...nodos.keys()].filter(id => grupo.get(id) === g);
      if (!ids.length) return;
      const gr = document.createElementNS(NS, 'g');
      gr.setAttribute('class', `me-grupo me-g${gi % 6}`);
      const P = 10;
      const cajas = ids.map(id => { const e = nodos.get(id)!; return { l: e.offsetLeft - P, t: e.offsetTop - P, r: e.offsetLeft + e.offsetWidth + P, b: e.offsetTop + e.offsetHeight + P }; });
      cajas.forEach(c => { const r = document.createElementNS(NS, 'rect'); r.setAttribute('x', String(c.l)); r.setAttribute('y', String(c.t)); r.setAttribute('width', String(c.r - c.l)); r.setAttribute('height', String(c.b - c.t)); r.setAttribute('rx', '10'); gr.append(r); });
      // el nombre, arriba de la primera caja (la de más arriba a la izquierda)
      const c0 = [...cajas].sort((a, b) => a.t + a.l * 0.2 - (b.t + b.l * 0.2))[0];
      const tx = document.createElementNS(NS, 'text');
      tx.setAttribute('x', String(c0.l + 8)); tx.setAttribute('y', String(c0.t - 4)); tx.setAttribute('class', `me-grupo-nombre me-g${gi % 6}`);
      tx.textContent = g;
      svgGrupos.append(gr, tx);
    });
  };

  // ---- foco: lo que está antes y después de un nodo
  const antes = (id: string, s = new Set<string>()) => { (entradas.get(id) ?? []).forEach(x => { if (!s.has(x)) { s.add(x); antes(x, s); } }); return s; };
  const despues = (id: string, s = new Set<string>()) => { aristas.forEach(([a, b]) => { if (a === id && !s.has(b)) { s.add(b); despues(b, s); } }); return s; };
  let elegido: string | null = null;
  const enfocar = (id: string | null) => {
    raiz.classList.toggle('me-enfocado', !!id && nodos.has(id));
    if (!id || !nodos.has(id)) { nodos.forEach(e => e.classList.remove('me-activo')); svgCables.querySelectorAll('.me-cable').forEach(p => p.classList.remove('me-activo')); return; }
    const a = antes(id), d = despues(id), s = new Set([id, ...a, ...d]);
    nodos.forEach((e, k) => e.classList.toggle('me-activo', s.has(k)));
    svgCables.querySelectorAll<SVGPathElement>('.me-cable').forEach(p => {
      const x = p.dataset.de!, y = p.dataset.a!;
      p.classList.toggle('me-activo', (y === id || a.has(y)) && (x === id || a.has(x)) || (x === id || d.has(x)) && (d.has(y)));
    });
  };
  nodos.forEach((e, id) => {
    e.addEventListener('mouseenter', () => enfocar(id));
    e.addEventListener('mouseleave', () => enfocar(elegido));
    e.addEventListener('focus', () => enfocar(id));
  });

  // ---- menú de cada tarjeta (clic derecho, tecla de menú o Mayús+F10)
  let menu: HTMLElement | null = null;
  const cerrarMenu = () => { menu?.remove(); menu = null; };
  const abrirMenu = (id: string, x: number, y: number) => {
    cerrarMenu();
    const m = modoDe(id), dv = divDe(id);
    menu = document.createElement('div'); menu.className = 'me-menu'; menu.setAttribute('role', 'menu');
    const item = (txt: string, f: () => void) => { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'menuitem'); b.textContent = txt; b.addEventListener('click', () => { cerrarMenu(); f(); }); menu!.append(b); };
    item(m === 'h' ? 'Pasar a vertical' : 'Pasar a horizontal', () => ajustar(id, { modo: m === 'h' ? 'v' : 'h' }));
    item(dv === 'barra' ? 'División en línea (a / b)' : 'División en barra', () => ajustar(id, { division: dv === 'barra' ? 'linea' : 'barra' }));
    if (defT.get(id)?.desarrollo) item(desDe(id) ? 'Plegar el cálculo' : 'Desplegar el cálculo', () => ajustar(id, { desplegado: !desDe(id) }));
    if (ajustes.has(id)) item('Como las demás', () => ajustar(id, null));
    document.body.append(menu);
    const w = menu.offsetWidth, h = menu.offsetHeight;
    menu.style.left = `${Math.max(8, Math.min(x, innerWidth - w - 8))}px`; menu.style.top = `${Math.max(8, Math.min(y, innerHeight - h - 8))}px`;
    (menu.querySelector('button') as HTMLButtonElement).focus();
  };
  const ajustar = (id: string, a: Ajuste | null) => {
    const prev = ajustes.get(id) ?? {};
    const nuevo = a ? { ...prev, ...a } : {};
    if (nuevo.modo === modo) delete nuevo.modo;
    if (nuevo.division === division) delete nuevo.division;
    if (nuevo.desplegado === desplegar) delete nuevo.desplegado;
    if (Object.keys(nuevo).length) ajustes.set(id, nuevo); else ajustes.delete(id);
    aplicarClases();
    op.alAjustar?.(id, ajustes.get(id) ?? {});
    reacomodar();
  };
  tarjetas.forEach(t => {
    const e = nodos.get(t.id)!;
    e.addEventListener('click', () => { if (!op.mover) op.alTocar?.(t.id); });
    e.addEventListener('keydown', ev => { if ((ev.key === 'Enter' || ev.key === ' ') && ev.target === e) { ev.preventDefault(); op.alTocar?.(t.id); } });
    e.addEventListener('contextmenu', ev => { ev.preventDefault(); abrirMenu(t.id, ev.clientX, ev.clientY); });
    e.addEventListener('keydown', ev => { if (ev.key === 'ContextMenu' || (ev.shiftKey && ev.key === 'F10')) { ev.preventDefault(); const b = e.getBoundingClientRect(); abrirMenu(t.id, b.left + 16, b.top + 16); } });
  });
  const fueraMenu = (ev: Event) => { if (menu && !menu.contains(ev.target as Node)) cerrarMenu(); };
  const escMenu = (ev: KeyboardEvent) => { if (ev.key === 'Escape') cerrarMenu(); };
  addEventListener('pointerdown', fueraMenu); addEventListener('keydown', escMenu);

  // ---- mover a mano: cada nodo se arrastra a cualquier lugar (de a 4 px)
  if (op.mover) {
    let arr: { id: string; dx: number; dy: number; pid: number; movio: boolean } | null = null, pend = 0;
    const enRaiz = (ev: PointerEvent) => { const b = raiz.getBoundingClientRect(), z = escala(); return { x: (ev.clientX - b.left) / z, y: (ev.clientY - b.top) / z }; };
    raiz.addEventListener('pointerdown', ev => {
      const e = (ev.target as HTMLElement).closest<HTMLElement>('.me-nodo');
      if (!e || e.parentElement !== raiz || ev.button !== 0) return;
      ev.preventDefault(); ev.stopPropagation();
      const q = enRaiz(ev);
      arr = { id: e.dataset.id!, dx: q.x - e.offsetLeft, dy: q.y - e.offsetTop, pid: ev.pointerId, movio: false };
      e.classList.add('me-arrastrando'); raiz.setPointerCapture(ev.pointerId);
    }, true);
    raiz.addEventListener('pointermove', ev => {
      if (!arr || ev.pointerId !== arr.pid) return;
      const q = enRaiz(ev), x = Math.max(0, Math.round((q.x - arr.dx) / 4) * 4), y = Math.max(0, Math.round((q.y - arr.dy) / 4) * 4);
      const e = nodos.get(arr.id)!; e.style.left = `${x}px`; e.style.top = `${y}px`; arr.movio = true;
      movidas.set(arr.id, { x, y });
      if (!pend) pend = requestAnimationFrame(() => { pend = 0; ajustarTamano(); dibujar(); });
    });
    const soltar = (ev: PointerEvent) => {
      if (!arr || ev.pointerId !== arr.pid) return;
      nodos.get(arr.id)!.classList.remove('me-arrastrando');
      const movio = arr.movio; arr = null;
      if (movio) { ajustarTamano(); dibujar(); op.alMover?.(Object.fromEntries(movidas)); }
    };
    raiz.addEventListener('pointerup', soltar); raiz.addEventListener('pointercancel', soltar);
    raiz.addEventListener('click', ev => { ev.stopPropagation(); ev.preventDefault(); }, true);
  }

  // ---- un dato que se arrastra de costado (mouse, lápiz o dedo) o con las flechas del teclado
  function arrastrable(e: HTMLElement, id: string, v: ValorDato) {
    e.tabIndex = 0;
    e.setAttribute('role', 'slider');
    e.setAttribute('aria-valuemin', String(v.min)); e.setAttribute('aria-valuemax', String(v.max));
    const marcar = () => e.setAttribute('aria-valuenow', String(v.leer()));
    marcar();
    const acotar = (x: number) => Math.min(v.max, Math.max(v.min, +x.toFixed(6)));
    let x0 = 0, v0 = 0, movio = false, pid = -1;
    e.addEventListener('pointerdown', ev => { if (ev.button !== 0) return; pid = ev.pointerId; x0 = ev.clientX; v0 = v.leer(); movio = false; e.setPointerCapture(pid); e.classList.add('me-arrastrando'); });
    e.addEventListener('pointermove', ev => {
      if (ev.pointerId !== pid) return;
      const pasos = Math.round((ev.clientX - x0) / 6);
      if (!pasos && !movio) return;
      movio = true;
      v.alCambiar(acotar(v0 + pasos * v.paso), false); marcar();
    });
    const fin = (ev: PointerEvent) => {
      if (ev.pointerId !== pid) return;
      pid = -1; e.classList.remove('me-arrastrando');
      if (movio) { v.alCambiar(v.leer(), true); marcar(); } else op.alTocar?.(id);
    };
    e.addEventListener('pointerup', fin); e.addEventListener('pointercancel', fin);
    e.addEventListener('keydown', ev => {
      if (ev.key !== 'ArrowLeft' && ev.key !== 'ArrowRight') return;
      ev.preventDefault();
      v.alCambiar(acotar(v.leer() + (ev.key === 'ArrowRight' ? 1 : -1) * v.paso), true); marcar();
    });
  }
  // ---- un símbolo: al pasar el mouse se iluminan todos sus usos (y la píldora de su dato)
  raiz.addEventListener('mouseover', ev => {
    const u = (ev.target as HTMLElement).closest<HTMLElement>('[data-uso], .me-dato');
    const id = u?.dataset.uso ?? u?.dataset.id ?? null;
    raiz.querySelectorAll<HTMLElement>('[data-uso]').forEach(x => x.classList.toggle('me-ligado', !!id && x.dataset.uso === id));
  });
  raiz.addEventListener('mouseleave', () => raiz.querySelectorAll('.me-ligado').forEach(x => x.classList.remove('me-ligado')));
  // ---- números en lugar de símbolos
  const original = new WeakMap<HTMLElement, string>();
  const revelar = (ids: Set<string>, texto: (id: string) => string) => {
    raiz.querySelectorAll<HTMLElement>('[data-uso]').forEach(s => {
      const id = s.dataset.uso!;
      if (ids.has(id)) { if (!original.has(s)) original.set(s, s.innerHTML); s.textContent = texto(id); s.classList.add('me-revelado'); }
      else if (original.has(s)) { s.innerHTML = original.get(s)!; original.delete(s); s.classList.remove('me-revelado'); }
    });
  };
  const ponerEstado = (id: string, est: Estado, t = { si: 'verifica', no: 'no verifica', nada: '—' }) => {
    const e = nodos.get(id);
    if (!e) return;
    e.classList.toggle('me-verifica', est === 'verifica'); e.classList.toggle('me-no-verifica', est === 'no-verifica');
    const chip = e.querySelector<HTMLElement>('.me-estado');
    if (chip) { chip.className = `me-estado${est === 'no-verifica' ? ' me-no' : est === null ? ' me-nada' : ''}`; chip.textContent = est === null ? t.nada : est === 'verifica' ? t.si : t.no; }
  };

  // ---- ciclo de vida
  const reacomodar = () => { listo = false; requestAnimationFrame(dibujar); };
  const ro = new ResizeObserver(() => requestAnimationFrame(dibujar));
  requestAnimationFrame(() => { if (raiz.isConnected) ro.observe(raiz); dibujar(); });
  if (document.fonts?.ready) document.fonts.ready.then(() => reacomodar());
  // al salir de la página, se sueltan los oyentes globales
  const vigilar = new MutationObserver(() => { if (!raiz.isConnected && listo) { removeEventListener('pointerdown', fueraMenu); removeEventListener('keydown', escMenu); cerrarMenu(); ro.disconnect(); vigilar.disconnect(); } });
  requestAnimationFrame(() => { if (raiz.parentNode) vigilar.observe(document.body, { childList: true, subtree: true }); });

  return {
    el: raiz,
    nodo: id => nodos.get(id),
    get piel() { return piel; }, get modo() { return modo; }, get division() { return division; }, get desplegado() { return desplegar; },
    ponerDesplegado(b) { desplegar = b; ajustes.forEach((a, id) => { if (a.desplegado === b) { delete a.desplegado; if (!Object.keys(a).length) ajustes.delete(id); } }); aplicarClases(); reacomodar(); },
    ponerPiel(p) { piel = p; aplicarClases(); reacomodar(); },
    ponerModo(m) { modo = m; ajustes.forEach((a, id) => { if (a.modo === m) { delete a.modo; if (!Object.keys(a).length) ajustes.delete(id); } }); aplicarClases(); reacomodar(); },
    ponerDivision(d) { division = d; ajustes.forEach((a, id) => { if (a.division === d) { delete a.division; if (!Object.keys(a).length) ajustes.delete(id); } }); aplicarClases(); reacomodar(); },
    ajustarTarjeta: (id, a) => ajustar(id, a),
    enfocar,
    elegir(id) { elegido = id; nodos.forEach((e, k) => e.classList.toggle('me-elegido', k === id)); enfocar(id); },
    redibujar: () => { llenarDesarrollos(); requestAnimationFrame(dibujar); },
    reacomodar,
    dependientes: id => despues(id),
    revelar,
    ponerEstado,
  };
}

/** la clase del color de una variable (para pintar sus usos dentro de la ecuación igual que su cable) */
export const claseColor = (c: number | null | undefined) => (c === null || c === undefined ? 'me-gris' : `me-c${c}`);
export { claveArista };

/**
 * la barra general del esquema, para poner en el borde de su lienzo: piel, disposición y división.
 * `alCambiar` avisa lo elegido (para recordarlo).
 */
export function barraEsquema(esq: Esquema, alCambiar?: (q: { piel: Piel; modo: Modo; division: Division; desplegar: boolean }) => void): HTMLElement {
  const b = document.createElement('div');
  b.className = 'me-barra';
  const grupo = <T extends string>(nombre: string, ops: [T, string, string][], actual: () => T, poner: (v: T) => void) => {
    const g = document.createElement('div'); g.className = 'me-seg'; g.setAttribute('role', 'group'); g.setAttribute('aria-label', nombre);
    const marcar = () => g.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.v === actual())));
    ops.forEach(([v, txt, tit]) => {
      const x = document.createElement('button'); x.type = 'button'; x.dataset.v = v; x.textContent = txt; x.title = tit;
      x.addEventListener('click', () => { poner(v); marcar(); alCambiar?.({ piel: esq.piel, modo: esq.modo, division: esq.division, desplegar: esq.desplegado }); });
      g.append(x);
    });
    marcar();
    return g;
  };
  b.append(
    grupo<Piel>('Piel', [['circuito', 'Circuito', 'Tarjetas redondeadas y cables curvos'], ['plano', 'Plano técnico', 'Rótulo de plano, cables a 45° y puertos en rombo']], () => esq.piel, v => esq.ponerPiel(v)),
    grupo<Modo>('Disposición', [['h', 'Horizontal', 'El cálculo corre de izquierda a derecha; entradas a la izquierda de cada tarjeta'], ['v', 'Vertical', 'El cálculo corre de arriba hacia abajo; entradas arriba de cada tarjeta']], () => esq.modo, v => esq.ponerModo(v)),
    grupo<Division>('División', [['barra', 'a/b apilada', 'La división con barra horizontal'], ['linea', 'a / b', 'La división en línea']], () => esq.division, v => esq.ponerDivision(v)),
    grupo<'no' | 'si'>('Cálculo', [['no', 'Ecuación', 'Cada tarjeta muestra la ecuación y el resultado'], ['si', 'Con los números', 'Cada tarjeta despliega el cálculo: la ecuación con los números puestos y el resultado']], () => (esq.desplegado ? 'si' : 'no'), v => esq.ponerDesplegado(v === 'si')),
  );
  return b;
}
