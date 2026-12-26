/**
 * «Primero la respuesta» (pedido del usuario, 26/12): arriba de cada etapa del cálculo, la pregunta que contesta, la
 * respuesta en una frase y su valor contra el límite; después, por qué y la cuenta. Los números son los mismos de la
 * etapa (etapas.ts, datosRespuesta): acá solo se elige qué decir. Sirve para los cinco métodos, porque mira los controles
 * que haya y no uno en particular.
 */
import type { Control } from '../engine/verificaciones';
import { consejo, vientoDe } from './avisosCalculo';
import { h } from './comp';
import { fmt } from './estado';

export type Tono = 'ok' | 'mal' | 'revisar' | 'info';
export interface Barra { valor: number; limite: number; /** el valor tiene que ser al menos el límite, o como mucho */ sentido: 'min' | 'max'; unidad: string; decimales: number }
export interface Respuesta { pregunta: string; respuesta: string; texto: string; tono: Tono; barra?: Barra; porque?: string; /** lleva a otra etapa */ ir?: { etapa: string; texto: string }; sinCuenta?: boolean }
export interface DatosRespuesta {
  dir: 'A' | 'B'; metodo: string; controles: Control[];
  W: number; Mv: number; hw: number; pBarlo: number; pSota: number;
  dTop: number; limite: number; absurda: boolean; SJ: number; Jmin: number;
  /** método FEM con columnas en hélice: lo que el peso tuerce lo que queda fijo (t·m) */
  Tpeso?: number;
  e: number; Mt: number; piezas: { nombre: string; pct: number }[];
  /** tracción y compresión de cada pieza (métodos de tensiones admisibles) */ tensiones: { nombre: string; traccion: number; compresion: number; verifica: boolean }[] | null; adm: number;
  exo: { pct: number } | null;
}

/** T1, T2, T3, T7 → «T1 a T3 y T7»; muchas, cuántas son */
export function nombrar(ns: string[]): string {
  if (ns.length > 8) return `${ns.length} piezas`;
  const g: string[] = [];
  for (let i = 0; i < ns.length;) {
    const m = /^(\D*)(\d+)$/.exec(ns[i]);
    let j = i;
    while (m && j + 1 < ns.length && ns[j + 1] === `${m[1]}${Number(m[2]) + (j + 1 - i)}`) j++;
    if (j - i >= 2) { g.push(`${ns[i]} a ${ns[j]}`); i = j + 1; } else { g.push(ns[i]); i++; }
  }
  return g.length < 2 ? g.join('') : `${g.slice(0, -1).join(', ')} y ${g[g.length - 1]}`;
}

const tn = (x: number) => fmt(x, x >= 1000 ? 0 : 1);

export function respuestaDe(etapa: string, d: DatosRespuesta): Respuesta | null {
  const valor = (c: Control) => (d.metodo === 'planilla' ? c.planilla ?? c.guia : c.guia ?? c.planilla) ?? NaN;
  const grupo = (...gs: string[]) => d.controles.filter(c => gs.some(g => c.grupo.startsWith(g)) && (vientoDe(c) ?? d.dir) === d.dir);
  const malos = (cs: Control[]) => cs.filter(c => c.estado === 'no verifica');

  if (etapa === 'viento') {
    const m = malos(grupo('Viento'))[0];
    if (!(d.W > 0)) return { pregunta: '¿Con cuánta fuerza empuja el viento?', respuesta: 'Todavía no se sabe', texto: 'Faltan los pisos o los datos del sitio: con la altura y el ancho de la torre sale la fuerza.', tono: 'info', ir: { etapa: 'diseno', texto: 'Ir a Diseño' }, sinCuenta: true };
    return { pregunta: '¿Con cuánta fuerza empuja el viento?',
      respuesta: `En la azotea empuja ${fmt(Math.abs(d.pBarlo), 2)} y succiona ${fmt(Math.abs(d.pSota), 2)} kN/m²`,
      texto: m ? consejo(m).texto : `Crece con la altura. Las dos caras juntas suman ${tn(d.W)} t en toda la torre.`, tono: m ? 'mal' : 'info',
      porque: 'El aire pega de frente en una cara (barlovento) y la empuja. En la de atrás (sotavento) la succiona. Las dos fuerzas van para el mismo lado, por eso se suman. Cerca del suelo el viento es más lento por las casas y los árboles; arriba va más rápido.' };
  }
  if (etapa === 'fuerzas') {
    if (!(d.W > 0)) return null;
    return { pregunta: '¿Qué le hace el viento a la base?', respuesta: `${tn(d.W)} t de corte y ${fmt(d.Mv, 0)} tm de momento`,
      texto: `Es como si todo el viento empujara junto a ${fmt(d.hw, 2)} m de la base.`, tono: 'info',
      porque: 'La torre trabaja como una ménsula clavada en el suelo. El corte de la base es la suma de todas las fuerzas del viento. El momento es cada fuerza por su altura: por eso los pisos de arriba son los que más doblan la torre.' };
  }
  if (etapa === 'estabilidad') {
    const cs = grupo('Estabilidad', 'Funicular'), v = cs.find(c => /Vuelco/.test(c.nombre));
    if (!v || !isFinite(valor(v))) return null;
    const lim = /1,11/.test(v.criterio) ? 1.11 : 1.5, x = valor(v), porque = 'El viento quiere girar la torre sobre el borde de la platea. El peso la sostiene, con un brazo de media platea. Además, la resultante de los dos tiene que caer cerca del medio de la base: así ningún borde se levanta y el suelo no recibe de más.';
    const barra: Barra = { valor: x, limite: lim, sentido: 'min', unidad: 'veces', decimales: 2 }, pregunta = '¿El viento puede volcar la torre?';
    const cuanto = `El peso la sostiene con ${fmt(x, 2)} veces el momento del viento. Hace falta ${fmt(lim, lim === 1.5 ? 1 : 2)}.`;
    if (v.estado === 'no verifica') return { pregunta, respuesta: 'Sí: el peso no alcanza', texto: `${cuanto} ${consejo(v).texto.replace(/^El peso no alcanza a equilibrar el vuelco: p/, 'P')}`, tono: 'mal', barra, porque };
    const otro = malos(cs)[0];
    if (otro) {
      const que = /Tensión máxima|Presión en el suelo/.test(otro.nombre) ? 'el suelo recibe de más' : /Tensión mínima/.test(otro.nombre) ? 'un borde se levanta' : /P-Δ/.test(otro.nombre) ? 'es demasiado flexible' : /Excentricidad|tercio|presiones/i.test(otro.nombre) ? 'el empuje cae muy al borde' : 'hay algo que no verifica';
      return { pregunta, respuesta: `No se vuelca, pero ${que}`, texto: `${cuanto} ${consejo(otro).texto}`, tono: 'mal', barra, porque };
    }
    return { pregunta, respuesta: 'No se vuelca', texto: cuanto, tono: 'ok', barra, porque };
  }
  if (etapa === 'rigidez') {
    const pregunta = '¿La azotea se mueve de más?';
    const porque = 'Con el viento la torre se dobla como una caña. Cuánto, depende de la suma de las J. La J crece con el cubo del largo del muro: alargarlo rinde mucho más que hacerlo más grueso.';
    const deriva = d.controles.find(c => c.nombre === `Deriva de servicio, viento ${d.dir}`), flecha = d.controles.find(c => c.nombre === `Flecha de la ménsula, viento ${d.dir}`), cs = grupo('Rigidez');
    if (d.absurda && !deriva) return { pregunta, respuesta: d.exo ? 'Los tabiques solos no alcanzan' : 'Sí: casi no hay tabiques en este sentido',
      texto: d.exo ? 'En esta dirección el viento lo toma el exoesqueleto. La cuenta con el exo está en la etapa 08.' : `Con el viento ${d.dir} la suma de las J da casi cero. Poné o alargá muros paralelos a este viento.`, tono: d.exo ? 'revisar' : 'mal', ir: d.exo ? { etapa: 'exo', texto: 'Ir a Exoesqueleto' } : { etapa: 'diseno', texto: 'Ir a Diseño' }, porque };
    let top = d.dTop * 1000, lim = d.limite * 1000, frase = '', titulo = 'h/500';
    if (deriva) {
      top = valor(deriva) * 1000;
      const l = /límite ([\d.]+(?:,\d+)?) mm/.exec(deriva.nota ?? ''), q = /h\/(\d+)/.exec(deriva.criterio); if (l) lim = Number(l[1].replace(/\./g, '').replace(',', '.')); if (q) titulo = `h/${q[1]}`;
      const piso = /peor piso ([^:]+): (1\/\d+)/.exec(deriva.nota ?? ''); if (piso) frase = ` El piso que más se deforma es ${piso[1]} (${piso[2]}).`;
    } else if (d.metodo === 'guia' && flecha) { top = valor(flecha) * 1000; const l = /= ([\d.,]+) m/.exec(flecha.criterio); if (l) lim = Number(l[1].replace(',', '.')) * 1000; }
    const barra: Barra = { valor: top, limite: lim, sentido: 'max', unidad: 'mm', decimales: 1 };
    const conJ = deriva ? frase : ` La suma de las J da ${fmt(d.SJ, 1)} m⁴ y hacen falta ${fmt(d.Jmin, 1)}.`;
    const pasa = top > lim, m = malos(cs)[0];
    const base = `Puede correrse hasta ${fmt(lim, 0)} mm (${titulo}).${conJ}`;
    if (pasa) return { pregunta, respuesta: `Sí: se corre ${fmt(top, 1)} mm`, texto: `${base} Alargá los muros paralelos a este viento o uní muros en una pieza.`, tono: 'mal', barra, porque };
    if (m) return { pregunta, respuesta: deriva && m === deriva ? 'La azotea no, pero un piso sí' : `Se corre ${fmt(top, 1)} mm, pero falta rigidez`, texto: `${base} ${consejo(m).texto}`, tono: 'mal', barra, porque };
    return { pregunta, respuesta: `No: se corre ${fmt(top, 1)} mm`, texto: base, tono: 'ok', barra, porque };
  }
  if (etapa === 'rototrasl') {
    if (!d.piezas.length) return null;
    const pregunta = '¿La torre gira, además de correrse?', mas = d.piezas.reduce((m, x) => (x.pct > m.pct ? x : m), d.piezas[0]);
    const iguales = d.piezas.filter(x => Math.abs(x.pct - mas.pct) < 0.5).map(x => x.nombre);
    const quien = iguales.length > 1 ? `${nombrar(iguales)} toman el ${fmt(mas.pct, 0)} % del viento cada uno.` : `${mas.nombre} es el que más viento toma: el ${fmt(mas.pct, 0)} %.`;
    const peso = d.Tpeso && d.Tpeso >= 1 ? ` Pero su propio peso la tuerce con ${fmt(d.Tpeso, 0)} t·m, porque las columnas bajan inclinadas (abajo, «El peso tuerce la torre»).` : '';
    if (d.e < 0.005) return { pregunta, respuesta: `Con el viento ${d.dir} no gira`, texto: `El centro de rigidez cae justo en el eje de la planta. ${quien}${d.metodo === 'cirsoc' || d.metodo === 'fem' ? ' El CIRSOC igual pide probar con el viento corrido, que la hace girar (caso 2).' : ''}${peso}`, tono: peso ? 'revisar' : 'ok',
      porque: 'Los tabiques están repartidos parejo a los dos lados. El viento pasa por su centro de rigidez, así que la planta solo se corre, y cada tabique toma viento según su J.' };
    return { pregunta, respuesta: `Sí: el centro de rigidez está corrido ${fmt(d.e, 2)} m`, texto: `Eso hace girar la planta con ${fmt(d.Mt, 0)} tm. ${quien}${peso.replace(' Pero su', ' Además, su')}`, tono: 'revisar',
      porque: 'El viento pasa por el medio de la planta, pero los tabiques lo sostienen en su centro de rigidez, que está corrido. Esa distancia hace girar la planta: los tabiques de un lado toman más y los del otro, menos. Para que gire poco, repartí los muros parejo o cerrá un núcleo.' };
  }
  if (etapa === 'flexion') {
    const porque = 'El viento dobla cada tabique: un borde se comprime y el otro se estira. El peso lo comprime entero y descuenta. Si igual queda tracción, el hormigón no la toma: la toma el acero.';
    const c201 = grupo('CIRSOC 201').filter(c => /flexocompresión/.test(c.nombre));
    const nom = (cs: Control[]) => nombrar([...new Set(cs.map(c => c.nombre.split(':')[0]))]);
    if (c201.length && !d.tensiones) {
      const pregunta = '¿Los tabiques aguantan?', todos = grupo('CIRSOC 201'), mal = malos(todos), at = c201.filter(c => c.estado === 'atención'), usos = c201.map(valor), uso = usos.every(isFinite) ? Math.max(...usos) : NaN;
      const barra: Barra | undefined = isFinite(uso) ? { valor: uso, limite: 1, sentido: 'max', unidad: 'veces', decimales: 2 } : undefined;
      if (mal.length) return { pregunta, respuesta: `No: ${nom(mal)} no ${new Set(mal.map(c => c.nombre.split(':')[0])).size > 1 ? 'alcanzan' : 'alcanza'}`, texto: 'La sección es chica para el momento o el corte que toma. Hacé el muro más largo, más grueso o de un hormigón mejor.', tono: 'mal', barra, porque };
      if (at.length) return { pregunta, respuesta: `Sí, con más armadura que la mínima en ${nom(at)}`, texto: isFinite(uso) && uso > 0 ? `El más exigido toma ${fmt(uso, 2)} veces lo que aguanta con la mínima.` : 'Al más exigido la mínima no le alcanza.', tono: 'revisar', barra, porque };
      return { pregunta, respuesta: 'Sí, con la armadura mínima', texto: `El más exigido usa el ${fmt(uso * 100, 0)} % de lo que aguanta con ella.`, tono: 'ok', barra, porque };
    }
    const ts = d.tensiones ?? []; if (!ts.length) return null;
    const pregunta = '¿Qué tabiques necesitan armadura?', mal = ts.filter(t => !t.verifica), tr = ts.filter(t => t.traccion > 0), peor = ts.reduce((m, t) => (Math.abs(t.compresion) > Math.abs(m.compresion) ? t : m), ts[0]);
    const barra: Barra = { valor: Math.abs(peor.compresion), limite: d.adm, sentido: 'max', unidad: 'kg/cm² de compresión', decimales: 0 };
    const comp = `La compresión más alta es de ${fmt(Math.abs(peor.compresion), 0)} kg/cm² en ${peor.nombre}; el hormigón puede hasta ${fmt(d.adm, 0)}.`;
    if (mal.length) return { pregunta, respuesta: `El hormigón no alcanza en ${nombrar(mal.map(t => t.nombre))}`, texto: `${comp} Hacé el muro más largo o más grueso, o usá un hormigón mejor.`, tono: 'mal', barra, porque };
    if (tr.length) return { pregunta, respuesta: `${nombrar(tr.map(t => t.nombre))} ${tr.length > 1 ? 'necesitan' : 'necesita'} armadura`, texto: `Un borde llega a ${fmt(Math.max(...tr.map(t => t.traccion)), 1)} kg/cm² de tracción. ${comp}`, tono: 'revisar', barra, porque };
    return { pregunta, respuesta: 'Ninguno: alcanza la mínima', texto: `Con el peso, todos los bordes quedan comprimidos. ${comp}`, tono: 'ok', barra, porque };
  }
  if (etapa === 'exo') {
    const pregunta = '¿Ayuda una estructura por fuera?';
    if (!d.exo) return { pregunta, respuesta: 'Esta torre no tiene exoesqueleto', texto: 'Es optativo: una estructura de acero en el perímetro que toma parte del viento. Si la torre ya verifica, seguí de largo.', tono: 'info', sinCuenta: true };
    if (!isFinite(d.exo.pct)) return null;
    const cs = grupo('Exoesqueleto'), m = malos(cs)[0], pct = `Toma el ${fmt(d.exo.pct, 0)} % del momento del viento ${d.dir}`;
    return m ? { pregunta, respuesta: `${pct}, pero ${/Desplazamiento/.test(m.nombre) ? 'se mueve de más' : 'alguna barra no alcanza'}`, texto: consejo(m).texto, tono: 'mal', sinCuenta: true } : { pregunta, respuesta: pct, texto: 'El resto lo toman los tabiques. Los controles de sus barras verifican.', tono: 'ok', sinCuenta: true };
  }
  if (etapa === 'resumen') {
    const cs = d.controles.filter(c => c.estado !== 'informativo'), m = malos(cs), at = cs.filter(c => c.estado === 'atención');
    if (!cs.length) return null;
    const pregunta = '¿La torre verifica?';
    if (m.length) return { pregunta, respuesta: `No: ${m.length === 1 ? 'un control no verifica' : `${m.length} controles no verifican`}`, texto: `${m.length === 1 ? 'Es' : 'El primero'}: ${m[0].nombre}. ${consejo(m[0]).texto}`, tono: 'mal' };
    return { pregunta, respuesta: at.length ? 'Sí, y hay cosas para mirar' : 'Sí, verifica todo', texto: at.length ? `Verifican los ${cs.length} controles; ${at.length} ${at.length === 1 ? 'pide' : 'piden'} atención.` : `Verifican los ${cs.length} controles.`, tono: at.length ? 'revisar' : 'ok' };
  }
  return null;
}

/** el valor contra el límite, con las dos cantidades escritas */
function dibujoBarra(b: Barra, tono: Tono): HTMLElement {
  const tope = Math.max(b.valor, b.limite) * 1.12, pc = (x: number) => Math.max(0, Math.min(100, (x / tope) * 100));
  const lim = fmt(b.limite, b.limite % 1 && b.limite < 10 ? 2 : 0).replace(/,(\d)0$/, ',$1');
  const v = h('i', {}); v.style.width = `${pc(b.valor)}%`;
  const l = h('b', {}); l.style.left = `${pc(b.limite)}%`;
  return h('div', { class: `resp-barra ${tono}`, role: 'img', 'aria-label': `${fmt(b.valor, b.decimales)} ${b.unidad}; ${b.sentido === 'min' ? 'mínimo' : 'máximo'} ${lim}` },
    h('div', { class: 'carril' }, v, l), h('div', { class: 'cifras' }, h('span', {}, `${fmt(b.valor, b.decimales)} ${b.unidad}`), h('span', {}, `${b.sentido === 'min' ? 'mínimo' : 'máximo'} ${lim}`)));
}
const porqueAbierto = new Set<string>();
/** la tarjeta; «panel» es donde está la cuenta que abre «Ver la cuenta» */
export function tarjetaRespuesta(etapa: string, r: Respuesta, panel: HTMLElement, ir: (etapa: string) => void, verMalos: () => void): HTMLElement {
  const botones: HTMLElement[] = [];
  const boton = (t: string, f: (b: HTMLButtonElement) => void, at: Record<string, string> = {}) => { const b = h('button', { type: 'button', class: 'chico', ...at }, t); b.addEventListener('click', () => f(b)); botones.push(b); return b; };
  const pq = h('p', { class: 'resp-porque' }, r.porque ?? ''); pq.hidden = !porqueAbierto.has(etapa);
  if (r.ir) boton(r.ir.texto, () => ir(r.ir!.etapa));
  if (r.porque) boton('¿Por qué?', b => { pq.hidden = !pq.hidden; b.setAttribute('aria-expanded', String(!pq.hidden)); if (pq.hidden) porqueAbierto.delete(etapa); else porqueAbierto.add(etapa); }, { 'aria-expanded': String(!pq.hidden) });
  if (etapa === 'resumen') { if (r.tono !== 'ok') boton('Ver cuáles', verMalos); }
  else if (!r.sinCuenta) {
    const secs = [...panel.querySelectorAll<HTMLElement>('section.seccion')], s = secs.find(x => /fórmulas|cuentas/i.test(x.querySelector('.cab')?.textContent ?? '')) ?? secs[0];
    if (s) boton('Ver la cuenta', () => { if (s.classList.contains('plegada')) s.querySelector<HTMLElement>(':scope > .cab')?.click(); s.scrollIntoView({ block: 'start', behavior: 'smooth' }); s.classList.remove('destello'); void s.offsetWidth; s.classList.add('destello'); });
  }
  return h('section', { class: `respuesta ${r.tono}`, 'aria-label': 'La respuesta de esta etapa' }, h('p', { class: 'resp-q' }, r.pregunta), h('h3', {}, `${r.tono === 'ok' ? '✓ ' : r.tono === 'mal' ? '✕ ' : ''}${r.respuesta}`), h('p', { class: 'resp-tx' }, r.texto),
    ...(r.barra && isFinite(r.barra.valor) ? [dibujoBarra(r.barra, r.tono)] : []), ...(botones.length ? [h('div', { class: 'resp-botones' }, ...botones)] : []), pq);
}
