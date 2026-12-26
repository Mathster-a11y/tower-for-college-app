/**
 * El panel derecho en Diseño: «Elegido | Avance» (pedido del usuario, 26/12). «Elegido» junta las medidas de lo elegido (las
 * mismas cartas de precisión y de medidas de la planta), hasta qué piso sube, y qué cambió en la torre con el último cambio:
 * la suma de las J, cuánto se corre la azotea y la tracción. Con el panel derecho plegado, o debajo de la planta, las
 * cartas vuelven a la planta.
 */
import { h } from './comp';
import { estado, fmt } from './estado';
import { datosRespuesta } from './etapas';
import type { DatosRespuesta } from './respuesta';
import type { Muro } from '../engine/modelo';
import { renglonGiro } from './giraLosaUi';

interface Foto { clave: string; dir: string; metodo: string; muros: Map<string, Muro>; d: DatosRespuesta }
export interface Diferencia { rotulo: string; antes: string; ahora: string; bien: boolean | null }

/** qué se le hizo a los muros, para el título: «al alargarlo», «al sacarlo»… */
export function queSeHizo(a: Map<string, Pick<Muro, 'largo' | 'espesor' | 'x' | 'y' | 'zHasta' | 'zDesde' | 'dir'>>, b: Map<string, Pick<Muro, 'largo' | 'espesor' | 'x' | 'y' | 'zHasta' | 'zDesde' | 'dir'>>): string {
  const mas = [...b.keys()].filter(k => !a.has(k)).length, menos = [...a.keys()].filter(k => !b.has(k)).length;
  if (mas && !menos) return mas > 1 ? 'al agregarlos' : 'al agregarlo';
  if (menos && !mas) return menos > 1 ? 'al sacarlos' : 'al sacarlo';
  const dif = [...b].filter(([k, m]) => { const o = a.get(k); return o && (['largo', 'espesor', 'x', 'y', 'zHasta', 'zDesde', 'dir'] as const).some(c => (o[c] ?? null) !== (m[c] ?? null)); }).map(([k, m]) => ({ o: a.get(k)!, m }));
  if (!dif.length || (mas && menos)) return 'con el último cambio';
  const lo = dif.length > 1 ? 'los' : 'lo', todos = (f: (x: (typeof dif)[number]) => boolean) => dif.every(f);
  if (todos(x => x.m.largo > x.o.largo + 1e-6)) return `al alargar${lo}`;
  if (todos(x => x.m.largo < x.o.largo - 1e-6)) return `al acortar${lo}`;
  if (todos(x => x.m.espesor > x.o.espesor + 1e-6)) return `al engrosar${lo}`;
  if (todos(x => x.m.espesor < x.o.espesor - 1e-6)) return `al afinar${lo}`;
  if (todos(x => (x.m.zHasta ?? null) !== (x.o.zHasta ?? null) || (x.m.zDesde ?? null) !== (x.o.zDesde ?? null))) return 'al cambiar hasta dónde sube';
  if (todos(x => x.m.dir !== x.o.dir)) return `al girar${lo}`;
  if (todos(x => x.m.x !== x.o.x || x.m.y !== x.o.y)) return `al mover${lo}`;
  return 'con el último cambio';
}
/** lo que cambió entre dos cálculos del mismo viento; vacío si nada cambió */
export function diferencias(a: DatosRespuesta, b: DatosRespuesta): Diferencia[] {
  const out: Diferencia[] = [];
  const va = (rotulo: string, x: number, y: number, dec: number, u: string, mejorSube: boolean) => {
    const tx = fmt(x, dec), ty = fmt(y, dec); if (!isFinite(x) || !isFinite(y) || tx === ty) return;
    out.push({ rotulo, antes: tx, ahora: `${ty} ${u}`, bien: y > x === mejorSube });
  };
  va(`ΣJ, viento ${b.dir}`, a.SJ, b.SJ, 1, 'm⁴', true);
  if (!a.absurda && !b.absurda) va('Azotea', a.dTop * 1000, b.dTop * 1000, 1, 'mm', false);
  if (a.tensiones && b.tensiones) {
    // la pieza que más cambió, con su tracción (o, si nunca se estira, nada)
    const xs = b.tensiones.flatMap(t => { const o = a.tensiones!.find(q => q.nombre === t.nombre); return o && (o.traccion > 0 || t.traccion > 0) ? [{ n: t.nombre, x: o.traccion, y: t.traccion }] : []; }).sort((p, q) => Math.abs(q.y - q.x) - Math.abs(p.y - p.x));
    if (xs[0]) va(`Tracción en ${xs[0].n}`, Math.max(0, xs[0].x), Math.max(0, xs[0].y), 1, 'kg/cm²', false);
  }
  return out;
}

export interface ApiElegido { cont: HTMLElement; cartas: HTMLElement[]; nombre: () => string; muros: () => Muro[]; alMudar: () => void }
export function montarElegido(api: ApiElegido) {
  const der = document.querySelector<HTMLElement>('aside.derecha'), avance = document.getElementById('avance');
  if (!der || !avance) return;
  let pest: 'elegido' | 'avance' = 'avance', antes: Foto | null = null, cambio: { titulo: string; xs: Diferencia[] } | null = null, aca = false, habia = '';
  const tab = (k: typeof pest, t: string) => { const b = h('button', { type: 'button', role: 'tab', id: `tab-${k}`, 'data-tab': k }, t); b.addEventListener('click', () => { pest = k; pintar(); }); return b; };
  const tabs = h('div', { class: 'der-tabs', role: 'tablist', 'aria-label': 'Panel derecho' }, tab('elegido', 'Elegido'), tab('avance', 'Avance'));
  const tit = h('p', { class: 'eleg-nada' }), lugar = h('div', { class: 'eleg-cartas' }), sube = h('label', { class: 'eleg-sube' }), que = h('div', { class: 'eleg-cambio' }), giro = h('div', { class: 'eleg-giro' });
  const caja = h('section', { class: 'elegido', id: 'elegido', role: 'tabpanel', 'aria-labelledby': 'tab-elegido' }, tit, lugar, sube, giro, que);
  avance.before(tabs, caja);

  const hayLugar = () => { if (innerWidth <= 760 || document.querySelector('main.app')?.classList.contains('sin-der')) return false; const r = der.getBoundingClientRect(), c = api.cont.getBoundingClientRect(); return r.width > 200 && (c.width === 0 || r.left >= c.right - 30); };
  const ubicar = () => {
    const quiero = hayLugar(); if (quiero === aca) return;
    aca = quiero; der.classList.toggle('con-elegido', aca);
    api.cartas.forEach(c => { ['top', 'bottom', 'max-height', 'overflow-y'].forEach(k => c.style.removeProperty(k)); if (aca) c.classList.remove('plegado'); (aca ? lugar : api.cont).append(c); });
    api.alMudar(); pintar();
  };
  function pintar() {
    der!.dataset.tab = pest;
    tabs.querySelectorAll<HTMLElement>('button').forEach(b => { const on = b.dataset.tab === pest; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; });
    const n = api.nombre(), ms = api.muros();
    const conCarta = api.cartas.some(c => !c.hidden);
    tit.textContent = n ? n : 'Tocá un muro o una columna de la planta para ver y cambiar sus medidas.'; tit.classList.toggle('con-nombre', !!n); tit.hidden = !!n && conCarta;
    // la carta no se rearma mientras se escribe en ella: el título sí se pone al día
    const b = lugar.querySelector<HTMLElement>('.prec-panel:not([hidden]) > b');
    if (b && ms.length === 1) { const f = (v: number) => v.toFixed(3).replace(/\.?0+$/, '').replace('.', ','), t = b.textContent ?? '', u = t.replace(/[\d,]+ × [\d,]+/, `${f(ms[0].largo)} × ${f(ms[0].espesor)}`); if (u !== t && !b.children.length) b.textContent = u; }
    // hasta qué piso sube
    sube.hidden = !ms.length;
    if (ms.length && !sube.contains(document.activeElement)) {
      const zs = [...new Set(ms.map(m => m.zHasta ?? null))], s = h('select', {}) as HTMLSelectElement;
      const op = (v: string, t: string) => { const o = h('option', { value: v }, t) as HTMLOptionElement; s.append(o); return o; };
      if (zs.length > 1) op('varios', 'Distintos pisos');
      op('', 'La azotea'); [...estado.proyecto.niveles].sort((a, b) => b.cota - a.cota).slice(1).filter(x => x.cota > 0).forEach(x => op(String(x.cota), x.nombre));
      const z = zs[0]; if (zs.length === 1 && z !== null && ![...s.options].some(o => o.value === String(z))) op(String(z), `${fmt(z, 2)} m`);
      s.value = zs.length > 1 ? 'varios' : z === null ? '' : String(z);
      s.addEventListener('change', () => { if (s.value === 'varios') return; const ids = new Set(ms.map(m => m.id)), v = s.value === '' ? null : Number(s.value); s.blur(); estado.cambiar(p => p.muros.forEach(m => { if (ids.has(m.id)) m.zHasta = v; })); });
      sube.replaceChildren('Sube hasta', s);
    }
    const rg = renglonGiro(ms); giro.hidden = !rg; giro.replaceChildren(...(rg ?? []));
    que.replaceChildren(); que.hidden = !cambio;
    if (cambio) que.append(h('h4', {}, `Qué cambió ${cambio.titulo}`), ...(cambio.xs.length ? cambio.xs.map(x => h('div', { class: 'eleg-fila' }, h('span', {}, x.rotulo), h('span', { class: `eleg-va ${x.bien === null ? '' : x.bien ? 'bien' : 'mal'}` }, h('i', {}, x.antes), ' → ', h('b', {}, x.ahora)))) : [h('p', {}, `Nada en el viento ${estado.dir}.`)]));
  }
  /** al terminar cada cálculo: si cambiaron los muros, el antes y el después */
  const mirar = () => {
    if (document.body.dataset.etapa !== 'diseno' || !estado.vigente || estado.pendiente) return;
    const clave = JSON.stringify(estado.proyecto.muros.map(m => [m.id, m.largo, m.espesor, m.x, m.y, m.dir, m.zHasta, m.zDesde, m.piezaA, m.piezaB, m.ladoY, m.llega, !!m.gira]));
    if (antes && antes.clave === clave && antes.dir === estado.dir && antes.metodo === estado.config.metodo) return;
    const d = datosRespuesta(); if (!d) { antes = null; cambio = null; return; }
    const ahora: Foto = { clave, dir: estado.dir, metodo: estado.config.metodo, muros: new Map(estado.proyecto.muros.map(m => [m.id, { ...m }])), d };
    if (antes && antes.dir === ahora.dir && antes.metodo === ahora.metodo && antes.clave !== clave) {
      const comunes = [...ahora.muros.keys()].filter(k => antes!.muros.has(k)).length;
      // otro proyecto (casi ningún muro en común): no es un cambio
      cambio = comunes || !antes.muros.size ? { titulo: queSeHizo(antes.muros, ahora.muros), xs: diferencias(antes.d, d) } : null;
    } else if (antes?.dir !== ahora.dir) cambio = null;
    antes = ahora;
    if (cambio && pest === 'elegido') requestAnimationFrame(() => requestAnimationFrame(() => que.scrollIntoView({ block: 'nearest', behavior: 'smooth' })));
  };
  const alElegir = () => { const n = api.nombre(); if (n !== habia) { pest = n ? 'elegido' : 'avance'; habia = n; } pintar(); };
  estado.suscribir(() => { mirar(); requestAnimationFrame(() => { ubicar(); alElegir(); }); });
  estado.suscribirSeleccion(() => requestAnimationFrame(alElegir));
  tabs.addEventListener('keydown', ev => { if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') { pest = pest === 'elegido' ? 'avance' : 'elegido'; pintar(); tabs.querySelector<HTMLElement>('[aria-selected="true"]')?.focus(); } });
  new ResizeObserver(ubicar).observe(der); window.addEventListener('resize', ubicar);
  document.addEventListener('torre:etapa', () => requestAnimationFrame(() => { ubicar(); mirar(); pintar(); }));
  ubicar(); mirar(); pintar();
}
