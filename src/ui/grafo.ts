/**
 * Esquemas de ecuaciones: cada cuenta es una tarjeta con su ecuación y los datos son píldoras afuera de las tarjetas;
 * un cable lleva cada resultado (o dato) a la entrada de la tarjeta que lo usa. Los cables se deducen de las marcas
 * [id] de cada ecuación. Lo dibuja el motor propio de `src/esquemas/` (copia del repositorio motor-esquemas): pieles
 * Circuito (por defecto) y Plano técnico, disposición horizontal o vertical, división apilada o en línea, y cada
 * tarjeta se cambia aparte con clic derecho.
 *
 * Además, para la cátedra: los datos se pueden arrastrar (o mover con el deslizador del panel) y toda la cadena se
 * recalcula con el motor de la app; las ecuaciones que dependen del dato muestran el número en lugar del símbolo
 * mientras se arrastra. Los controles dicen si verifican y, si no, qué hacer (y señalan los datos que conviene tocar).
 *
 * Colores: ni rojo ni azul para las variables (en la app son tracción y compresión); las tensiones de tracción y de
 * compresión sí llevan su rojo y su azul.
 */
import { fmt } from './estado';
import { esc, h, mat, v, type H } from './comp';
import { claseColor, colorear, crearEsquema, dibujar as dibujarEc, leer, type Ajuste, type DefDato, type DefTarjeta, type Division, type Esquema, type Modo, type Piel } from '../esquemas';
import '../esquemas/esquema.css';

// ---------------------------------------------------------------------------------------------- tipos
export interface ParamGrafo<D> {
  id: string;
  /** símbolo: «V», «σ_adm» (lo que sigue al «_» va de subíndice) */
  sim: string;
  nombre: string;
  unidad?: string; dec?: number;
  get(d: D): number;
  set(d: D, x: number): void;
  min: number; max: number; paso: number;
  /** de dónde sale en la app */
  fuente?: string;
  /** sale de la geometría o de otra parte: se muestra pero no se arrastra */
  fijo?: boolean;
}
export interface SiNo { texto: string; mueve?: string[] }
export interface NodoGrafo<R> {
  id: string;
  titulo: string;
  sim: string;
  /** lado derecho de la ecuación: texto con [id] donde se usa otro resultado o un dato */
  ec: string;
  valor(r: R): number | null | undefined;
  unidad?: string; dec?: number;
  /** la misma cuenta, con los valores de lo que usa: las pruebas comprueban que la ecuación dibujada es la del motor */
  f?: (x: Record<string, number>) => number;
  nota?: string;
  ref?: string;
  /** momento del procedimiento al que pertenece (un polígono de color agrupa las cuentas de cada uno) */
  sector?: string;
  /** fila mínima en el tablero (0 = arriba), para acomodar una cuenta junto a las de su tema */
  fila?: number;
  /** viene de otro capítulo (o de la geometría): no tiene ecuación acá, solo el valor */
  externo?: string;
  /** tensiones: el color de la tarjeta (rojo tracción, azul compresión) */
  tension?: 'traccion' | 'compresion';
  control?: {
    /** la condición, con [id]: «≤ [fAdm]» */
    cond: string;
    ok(r: R): boolean | null;
    /** qué hacer si no verifica (y qué datos o cuentas tocar) */
    siNo: SiNo[];
  };
}
export interface CapituloGrafo<D, R> {
  id: string;
  titulo: string;
  intro: string;
  params: ParamGrafo<D>[];
  nodos: NodoGrafo<R>[];
  /** los momentos del procedimiento, en orden (cada cuenta dice el suyo en «sector») */
  sectores?: string[];
  /** detalle de una cuenta (por ejemplo, la tabla nivel por nivel) */
  detalle?: (id: string, r: R) => H | null;
}
export interface Grafo<D, R> {
  datos(): D;
  calcular(d: D): R;
  capitulos: CapituloGrafo<D, R>[];
}

// ---------------------------------------------------------------------------------------------- texto
/** símbolo con subíndice: «σ_adm» → σ con «adm» abajo; sin «_», como mat (qh, Kz, Mv…) */
export function simbolo(s: string): string {
  const i = s.indexOf('_');
  if (i < 0) return mat(s);
  const base = s.slice(0, i), sub = s.slice(i + 1);
  return base.length === 1 ? v(base, sub) : `${mat(base)}<sub>${esc(sub)}</sub>`;
}
/** texto de una ecuación: como mat, y además «p_PB», «h_s» con su subíndice */
export function textoMat(t: string): string {
  return t.split(/([A-Za-zα-ωΑ-Ω]+_[A-Za-z0-9áéíóú⊥]+)/).map((x, i) => (i % 2 ? simbolo(x) : mat(x))).join('');
}
export const referencias = (ec: string) => [...ec.matchAll(/\[([A-Za-z][A-Za-z0-9_]*)\]/g)].map(m => m[1]);

const formato = (x: number | null | undefined, dec = 2) => (x === null || x === undefined || !isFinite(x) ? '—' : fmt(x, dec));

// ---------------------------------------------------------------------------------------------- disposición
/** fila de cada cuenta: los datos arriba (0) y cada cuenta una fila debajo de la más profunda que usa */
export function filas(ids: string[], usos: Record<string, string[]>, minimo: Record<string, number> = {}): Record<string, number> {
  const fila: Record<string, number> = {};
  const enCurso = new Set<string>();
  const de = (id: string): number => {
    if (fila[id] !== undefined) return fila[id];
    if (enCurso.has(id)) throw new Error(`la cuenta ${id} se usa a sí misma`);
    enCurso.add(id);
    const u = usos[id] ?? [];
    fila[id] = Math.max(minimo[id] ?? 0, u.length ? 1 + Math.max(...u.map(de)) : 0);
    enCurso.delete(id);
    return fila[id];
  };
  ids.forEach(de);
  return fila;
}

// ---------------------------------------------------------------------------------------------- dibujo
export interface VistaGrafo {
  el: H;
  /** recalcular con los datos cambiados y actualizar números, ecuaciones y cables */
  actualizar(r: unknown, revelar: Set<string>): void;
  elegir(id: string | null): void;
  redibujar(): void;
  /** el esquema del motor (para la barra general) */
  esquema: Esquema;
}
/** cómo se ve el esquema: lo general y lo de cada tarjeta */
export interface PreferenciasEsquema { piel: Piel; modo: Modo; division: Division; porTarjeta?: Record<string, Ajuste> }

/**
 * Arma el esquema de un capítulo. «al» avisa cuando se elige una tarjeta, se arrastra un dato o se cambia una tarjeta.
 */
export function vistaGrafo<D, R>(cap: CapituloGrafo<D, R>, r0: R, al: {
  elegir(id: string | null): void;
  arrastrar(id: string, x: number, fin: boolean): void;
  valorParam(id: string): number;
  elegido: string | null;
  /** modo «mover burbujas»: los datos no cambian de valor y cada tarjeta se arrastra a cualquier lugar */
  mover?: boolean;
  /** posiciones elegidas a mano (esquina de arriba a la izquierda de cada tarjeta, en px del esquema) */
  posiciones?: Record<string, { x: number; y: number }>;
  /** avisa las posiciones a mano cuando se suelta una tarjeta */
  alMover?(pos: Record<string, { x: number; y: number }>): void;
  /** piel, disposición y división (por defecto: Circuito, horizontal, apilada) */
  preferencias?: PreferenciasEsquema;
  /** cambió el modo o la división de una tarjeta (clic derecho) */
  alAjustar?(id: string, a: Ajuste): void;
}): VistaGrafo {
  const porId = new Map<string, NodoGrafo<R> | ParamGrafo<D>>();
  cap.params.forEach(p => porId.set(p.id, p));
  cap.nodos.forEach(n => porId.set(n.id, n));
  const esNodo = (x: NodoGrafo<R> | ParamGrafo<D> | undefined): x is NodoGrafo<R> => !!x && 'ec' in x;
  // lo que usa cada cuenta, en el orden de la ecuación (y después la condición del control)
  const usos = new Map<string, string[]>();
  cap.nodos.forEach(n => usos.set(n.id, [...new Set([...referencias(n.ec), ...(n.control ? referencias(n.control.cond) : [])])].filter(x => porId.has(x) && x !== n.id)));
  const usados = new Set([...usos.values()].flat());
  // las cuentas son tarjetas; los datos y lo que viene de otro capítulo, píldoras (afuera de las tarjetas)
  const cuentas = cap.nodos.filter(n => !n.externo);
  const pildoras: (ParamGrafo<D> | NodoGrafo<R>)[] = [...cap.params.filter(p => usados.has(p.id)), ...cap.nodos.filter(n => n.externo)];
  const color = colorear(cuentas.map(n => ({ id: n.id, entradas: usos.get(n.id)! })));
  const valores = new Map<string, HTMLElement[]>();
  const conValor = (id: string, e: HTMLElement) => { valores.set(id, [...(valores.get(id) ?? []), e]); return e; };
  let r = r0;

  /** un uso dentro de una ecuación: el símbolo con el color de su variable (se ilumina con sus otros usos) */
  const uso = (id: string) => {
    const x = porId.get(id);
    const s = h('span', { class: `gr-uso me-sim ${claseColor(color.get(id))}`, 'data-uso': id });
    s.innerHTML = x ? simbolo(x.sim) : esc(id);
    return s;
  };
  const ecuacion = (txt: string) => { const e = h('span', { class: 'gr-rhs' }); e.append(dibujarEc(leer(txt), { texto: textoMat, uso })); return e; };

  // ---- píldoras
  const datos: DefDato[] = pildoras.map(x => {
    const externo = esNodo(x);
    const p = h(externo ? 'span' : 'button', { class: `gr-param${externo || (x as ParamGrafo<D>).fijo ? ' fijo' : ''}${externo ? ' externo' : ''}`, 'data-id': x.id, ...(externo ? {} : { type: 'button' }) });
    p.title = externo ? `${(x as NodoGrafo<R>).titulo} · viene ${/^(de|del)\b/.test((x as NodoGrafo<R>).externo!) ? (x as NodoGrafo<R>).externo : `de: ${(x as NodoGrafo<R>).externo}`}`
      : `${(x as ParamGrafo<D>).nombre}${(x as ParamGrafo<D>).fuente ? ` · ${(x as ParamGrafo<D>).fuente}` : ''}${(x as ParamGrafo<D>).fijo ? '' : '. Arrastrá de costado para cambiarlo (o con las flechas del teclado).'}`;
    const s = h('span', { class: `me-sim gr-sal ${claseColor(color.get(x.id))}` }); s.innerHTML = simbolo(x.sim);
    p.append(s, h('span', { class: 'gr-igual' }, ' = '), conValor(x.id, h('span', { class: 'gr-num' })));
    if (externo || (x as ParamGrafo<D>).fijo) p.addEventListener('click', () => al.elegir(al.elegido === x.id ? null : x.id));
    else arrastrable(p, x as ParamGrafo<D>);
    return { id: x.id, el: p, color: color.get(x.id) ?? null };
  });

  // ---- tarjetas
  const salidas = new Map<string, HTMLElement>();
  const estados = new Map<string, HTMLElement>();
  const tarjetas: DefTarjeta[] = cuentas.map((n, i) => {
    const sal = h('span', { class: `me-sim gr-sal ${claseColor(color.get(n.id))}` }); sal.innerHTML = simbolo(n.sim); salidas.set(n.id, sal);
    const ec = h('span', { class: 'gr-ec' }, sal, h('span', { class: 'gr-igual' }, ' = '), ecuacion(n.ec));
    const simRes = h('span', { class: `me-sim ${claseColor(color.get(n.id))}` }); simRes.innerHTML = simbolo(n.sim);
    const res = h('span', { class: 'gr-valor' }, simRes, h('span', { class: 'gr-igual' }, ' = '), conValor(n.id, h('span', { class: 'gr-num' })));
    if (n.control) {
      // «≤ fadm» va pegado al valor; una condición completa («|σc| ≤ σbk»), después de un punto
      const c = n.control.cond.trim(), cond = h('span', { class: 'gr-cond' });
      if (!/^[≤≥<>=]/.test(c)) cond.append(h('span', {}, ' · '));
      cond.append(ecuacion(` ${c}`));
      const est = h('span', { class: 'me-estado' });
      estados.set(n.id, est);
      res.append(cond, est);
    }
    const clases = [...(n.tension ? [`gr-${n.tension}`] : []), ...(n.control ? ['gr-control'] : [])];
    return {
      id: n.id, titulo: n.titulo, codigo: `C-${String(i + 1).padStart(2, '0')}`,
      entradas: usos.get(n.id)!.map(id => ({ id, html: simbolo(porId.get(id)!.sim) })),
      ecuacion: ec, resultado: res, salida: simbolo(n.sim), color: color.get(n.id) ?? null, grupo: n.sector, clases, capaMinima: n.fila,
    };
  });
  // los datos van con quien los usa: el motor lo resuelve (un dato que usan cuentas de grupos distintos queda afuera)
  const pref = al.preferencias;
  const esq = crearEsquema(datos, tarjetas, {
    clase: 'gr-tablero', piel: pref?.piel ?? 'circuito', modo: pref?.modo ?? 'h', division: pref?.division ?? 'barra', porTarjeta: pref?.porTarjeta,
    grupos: cap.sectores, posiciones: al.posiciones, mover: al.mover, alMover: al.alMover, alAjustar: al.alAjustar,
  });
  const raiz = esq.el;

  // elegir: tocar una tarjeta (o Intro)
  cuentas.forEach(n => {
    const t = esq.nodo(n.id)!;
    t.setAttribute('role', 'button');
    t.addEventListener('click', () => al.elegir(al.elegido === n.id ? null : n.id));
    t.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); al.elegir(al.elegido === n.id ? null : n.id); } });
  });
  // un dato o un resultado: todos los lugares donde se usa se iluminan
  raiz.addEventListener('mouseover', e => {
    const u = (e.target as HTMLElement).closest<HTMLElement>('[data-uso], .gr-param');
    const id = u?.dataset.uso ?? u?.dataset.id ?? null;
    raiz.querySelectorAll('[data-uso]').forEach(x => x.classList.toggle('ligado', !!id && (x as HTMLElement).dataset.uso === id));
  });

  // ---- arrastrar un dato (mouse o dedo): 6 px por paso
  function arrastrable(chip: H, p: ParamGrafo<D>) {
    let x0 = 0, v0 = 0, movio = false, id = -1;
    chip.addEventListener('pointerdown', e => { id = e.pointerId; x0 = e.clientX; v0 = al.valorParam(p.id); movio = false; chip.setPointerCapture(id); chip.classList.add('arrastrando'); });
    chip.addEventListener('pointermove', e => {
      if (e.pointerId !== id) return;
      const pasos = Math.round((e.clientX - x0) / 6);
      if (!pasos && !movio) return;
      movio = true;
      al.arrastrar(p.id, Math.min(p.max, Math.max(p.min, +(v0 + pasos * p.paso).toFixed(6))), false);
    });
    const fin = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      id = -1; chip.classList.remove('arrastrando');
      if (movio) al.arrastrar(p.id, al.valorParam(p.id), true);
      else al.elegir(al.elegido === p.id ? null : p.id);
    };
    chip.addEventListener('pointerup', fin);
    chip.addEventListener('pointercancel', fin);
    chip.addEventListener('keydown', e => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      al.arrastrar(p.id, Math.min(p.max, Math.max(p.min, +(al.valorParam(p.id) + (e.key === 'ArrowRight' ? 1 : -1) * p.paso).toFixed(6))), true);
    });
  }

  // ---- números (y los valores en lugar de los símbolos mientras se arrastra)
  const textoValor = (id: string): string => {
    const x = porId.get(id);
    if (!x) return '—';
    if (esNodo(x)) return formato(x.valor(r), x.dec);
    return formato(al.valorParam(id), (x as ParamGrafo<D>).dec);
  };
  let revelados = new Set<string>();
  const pintar = () => {
    valores.forEach((els, id) => {
      const x = porId.get(id)!;
      els.forEach(el => el.replaceChildren(textoValor(id), x.unidad ? h('span', { class: 'u' }, ` ${x.unidad}`) : ''));
    });
    cuentas.forEach(n => {
      if (!n.control) return;
      const ok = n.control.ok(r), t = esq.nodo(n.id)!, est = estados.get(n.id)!;
      t.classList.toggle('verifica', ok === true); t.classList.toggle('no-verifica', ok === false);
      est.className = `me-estado${ok === false ? ' me-no' : ok === null ? ' me-nada' : ''}`;
      est.textContent = ok === null ? '—' : ok ? 'verifica' : 'no verifica';
    });
    raiz.querySelectorAll<HTMLElement>('[data-uso]').forEach(s => {
      const id = s.dataset.uso!, x = porId.get(id);
      if (revelados.has(id)) { s.textContent = textoValor(id); s.classList.add('revelado'); }
      else if (s.classList.contains('revelado')) { s.innerHTML = x ? simbolo(x.sim) : esc(id); s.classList.remove('revelado'); }
    });
    salidas.forEach((s, id) => {
      const x = porId.get(id)!;
      if (revelados.has(id)) { s.textContent = textoValor(id); s.classList.add('revelado'); }
      else if (s.classList.contains('revelado')) { s.innerHTML = simbolo(x.sim); s.classList.remove('revelado'); }
    });
  };
  const elegir = (id: string | null) => esq.elegir(id);
  pintar();
  elegir(al.elegido);
  return {
    el: raiz,
    actualizar(nr, rev) { r = nr as R; revelados = rev; pintar(); esq.redibujar(); },
    elegir,
    redibujar: () => esq.redibujar(),
    esquema: esq,
  };
}

/** reparte las cuentas de un capítulo en sus momentos del procedimiento (los datos van con quien los usa) */
export function sectorizar<D, R>(cap: CapituloGrafo<D, R>, mapa: Record<string, string[]>): CapituloGrafo<D, R> {
  cap.sectores = Object.keys(mapa);
  for (const [nombre, ids] of Object.entries(mapa)) ids.forEach(id => { const n = cap.nodos.find(x => x.id === id); if (n) n.sector = nombre; });
  return cap;
}

/** cuentas que dependen (directa o indirectamente) de un dato */
export function dependientes<D, R>(cap: CapituloGrafo<D, R>, id: string): Set<string> {
  const usos = new Map(cap.nodos.map(n => [n.id, new Set([...referencias(n.ec), ...(n.control ? referencias(n.control.cond) : [])])]));
  const s = new Set<string>();
  let crece = true;
  while (crece) {
    crece = false;
    usos.forEach((u, n) => { if (!s.has(n) && (u.has(id) || [...u].some(x => s.has(x)))) { s.add(n); crece = true; } });
  }
  return s;
}
