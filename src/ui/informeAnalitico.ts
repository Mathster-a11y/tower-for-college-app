/**
 * Informe analítico del método CIRSOC para imprimir o guardar como PDF (Exportar → «Informe analítico CIRSOC»).
 * Todas las cuentas sustitución por sustitución (engine/informeAnalitico.ts), cada una comparada con la app, y el
 * margen de capacidad (engine/capacidad.ts): cuánto más viento soporta la torre tal como está.
 */
import { estado } from './estado';
import { esc } from './comp';
import { AVISO } from '../autoria';
import { informeAnalitico, nA, coincide, type InformeAnalitico, type PasoA, type TablaA } from '../engine/informeAnalitico';
import { margenCapacidad, type Capacidad } from '../engine/capacidad';

/** las fórmulas solo llevan sub, sup y b: todo lo demás se escapa (los nombres vienen del proyecto) */
function fragmento(s: string): DocumentFragment {
  const t = document.createElement('template');
  t.innerHTML = esc(s).replace(/&lt;(\/?)(sub|sup|b)&gt;/g, '<$1$2>');
  return t.content;
}
function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', ...hijos: (Node | string)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  hijos.forEach(x => e.append(typeof x === 'string' ? fragmento(x) : x));
  return e;
}
const num = (x: number | string, d: number) => (typeof x === 'number' ? nA(x, d) : x);

function vistaPaso(x: PasoA): HTMLElement {
  const comp = x.app === null ? el('span', 'ian-sin', 'solo el informe')
    : coincide(x.resultado, x.app) ? el('span', 'ian-ok', '✓ = app')
    : el('span', 'ian-mal', `✗ app: ${nA(x.app, x.dec)}`);
  return el('div', 'ian-paso',
    el('div', 'ian-tit', x.titulo, x.ref ? el('small', '', ` · ${x.ref}`) : ''),
    el('div', 'ian-f', x.formula),
    el('div', 'ian-s', '= ', x.sustitucion),
    el('div', 'ian-r', '= ', el('b', '', x.texto ?? `${nA(x.resultado, x.dec)}${x.unidad ? ` ${x.unidad}` : ''}`), ' ', comp),
    x.nota ? el('div', 'ian-nota', x.nota) : '');
}
function vistaTabla(t: TablaA): HTMLElement {
  const tab = el('table', 'ian-tabla');
  const tr = el('tr');
  t.cab.forEach(c => tr.append(el('th', '', c)));
  tab.append(el('thead', '', tr));
  const tb = el('tbody');
  t.filas.forEach(f => { const r = el('tr'); f.forEach((v, i) => r.append(el('td', typeof v === 'number' ? 'n' : '', num(v, t.dec[i] ?? 2)))); tb.append(r); });
  tab.append(tb);
  return el('div', 'ian-bt', el('p', 'ian-tt', t.titulo), tab, t.nota ? el('p', 'ian-nota', t.nota) : '');
}

/** el capítulo del margen de capacidad */
function vistaCapacidad(c: Capacidad, n: number): HTMLElement {
  const s = el('section', 'ian-sec');
  s.append(el('h2', '', `${n}. Margen de capacidad`));
  s.append(el('p', 'ian-intro', 'Cuánto más viento soporta la torre tal como está (piezas, espesores, exoesqueleto): se multiplica el viento del CIRSOC 102-25 por un factor λ (todas las presiones, y con ellas las fuerzas, los momentos, los casos de carga y el viento de servicio; la ráfaga no cambia) y se vuelve a calcular todo, con los mismos controles. Las cargas gravitatorias quedan como están. La relación no es lineal (el peso propio no crece con el viento), por eso se recalcula en lugar de dividir por el uso.'));
  const pct = (c.lambdaMax - 1) * 100;
  const tope = c.lambdaMax >= c.tope - 1e-9;
  const frase = c.lambdaMax >= 1
    ? (tope ? `Cumple lo pedido y soporta al menos ${nA(c.tope, 0)} veces el viento del reglamento (el tope de la búsqueda).` : `Cumple lo pedido y soporta un ${nA(pct, 0)} % más de viento (λ máx = ${nA(c.lambdaMax, 2)}).`)
    : `No cumple con el viento del reglamento: lo que depende del viento verifica hasta el ${nA(c.lambdaMax * 100, 0)} % de él (λ máx = ${nA(c.lambdaMax, 2)}).`;
  s.append(el('div', `ian-cap ${c.lambdaMax >= 1 ? 'si' : 'no'}`, el('span', 'ian-lam', `λ máx = ${nA(c.lambdaMax, 2)}`), el('p', '', frase),
    c.limitante ? el('p', '', `Manda: ${c.limitante.grupo} · ${c.limitante.nombre} (${c.limitante.fuente}).`) : ''));
  if (c.sinViento.length) s.append(el('p', 'ian-nota', `No verifican ni con el viento más chico y no dependen de él (no cuentan para λ máx): ${c.sinViento.join('; ')}.`));
  // barras de λ por control
  const tab = el('table', 'ian-tabla ian-lams');
  tab.append(el('thead', '', el('tr', '', el('th', '', 'Control'), el('th', '', 'con λ = 1'), el('th', '', 'λ con el que deja de verificar'), el('th', '', ''))));
  const tb = el('tbody'), maxL = Math.max(2, ...c.controles.filter(x => isFinite(x.lambda)).map(x => x.lambda));
  c.controles.filter(x => x.estado1 !== 'informativo').forEach(x => {
    const v = isFinite(x.lambda) ? x.lambda : maxL;
    const barra = el('span', `ian-barra ${x.lambda >= 1 ? 'si' : 'no'}`); barra.style.width = `${Math.min(100, (v / maxL) * 100)}%`;
    const marca = el('span', 'ian-uno'); marca.style.left = `${(1 / maxL) * 100}%`;
    tb.append(el('tr', '', el('td', '', `${x.grupo} · ${x.nombre}`), el('td', '', x.estado1),
      el('td', 'n', !isFinite(x.lambda) ? `> ${nA(c.tope, 2)}` : x.lambda === 0 ? 'nunca verifica' : `${nA(x.lambda, 2)}${x.acotado ? '' : '+'} (${x.lambda >= 1 ? '+' : ''}${nA((x.lambda - 1) * 100, 0)} %)`),
      el('td', 'ian-celda-barra', el('span', 'ian-pista', barra, marca))));
  });
  tab.append(tb);
  s.append(el('div', 'ian-bt', el('p', 'ian-tt', 'Cada control: el mayor λ del barrido con el que todavía verifica (la raya marca λ = 1, el viento del reglamento)'), tab,
    el('p', 'ian-nota', `Barrido de λ cada 0,05 entre 0,5 y 2, cada 0,1 hasta 3 y cada 0,25 hasta ${nA(c.tope, 0)}; λ máx global afinado por bisección. ${c.evaluaciones} cálculos completos de la torre.`)));
  return s;
}

export function armarInformeAnalitico(inf: InformeAnalitico): HTMLElement {
  const doc = el('div', 'informe ian');
  const st = document.createElement('style'); st.textContent = CSS; doc.append(st);
  doc.append(el('header', 'ian-portada',
    el('p', 'ian-marca', 'TORRE 3D · INFORME ANALÍTICO · MÉTODO CIRSOC'),
    el('h1', '', inf.proyecto),
    el('p', '', `CIRSOC 102-25 (viento), 101-25 (cargas y combinaciones), 201-2005 (hormigón)${inf.secciones.some(s => s.id === 'exo') ? ', 301/302 (acero del exoesqueleto)' : ''} · ${inf.fecha}`),
    el('p', 'ian-intro', 'Todas las cuentas del cálculo de la torre, paso por paso: la fórmula con su artículo, la fórmula con los números puestos y el resultado. Cada resultado se vuelve a calcular en el informe con esos mismos números, aparte del motor de la app, y se compara con el valor que usa la app: ✓ si coinciden. Así se puede seguir la matemática y verificarla.'),
    el('div', `ian-verif ${inf.coinciden === inf.comparados ? 'si' : 'no'}`, `${inf.coinciden} de ${inf.comparados} cuentas coinciden con la app`,
      inf.difieren.length ? el('small', '', ` · difieren: ${inf.difieren.slice(0, 6).map(d => d.paso.replace(/<[^>]+>/g, '')).join('; ')}${inf.difieren.length > 6 ? '…' : ''}`) : '')));
  // índice
  const ind = el('ol', 'ian-indice');
  inf.secciones.forEach(s => ind.append(el('li', '', s.titulo.replace(/^\d+\.\s*/, ''))));
  ind.append(el('li', '', 'Resumen de los controles'));
  if (inf.capacidad) ind.append(el('li', '', 'Margen de capacidad'));
  doc.append(el('div', 'ian-bt', el('p', 'ian-tt', 'Contenido'), ind));
  for (const s of inf.secciones) {
    const sec = el('section', 'ian-sec');
    sec.append(el('h2', '', s.titulo));
    if (s.intro) sec.append(el('p', 'ian-intro', s.intro));
    for (const b of s.bloques) {
      if (b.titulo) sec.append(el('h3', '', b.titulo));
      if (b.texto) sec.append(el('p', 'ian-nota', b.texto));
      if (b.pasos.length) { const ps = el('div', 'ian-pasos'); b.pasos.forEach(x => ps.append(vistaPaso(x))); sec.append(ps); }
      b.tablas.forEach(t => sec.append(vistaTabla(t)));
    }
    doc.append(sec);
  }
  // resumen de controles
  const n = inf.secciones.length + 1;
  const rs = el('section', 'ian-sec');
  rs.append(el('h2', '', `${n}. Resumen de los controles`));
  rs.append(vistaTabla({ titulo: 'Todos los controles del método CIRSOC', cab: ['Grupo', 'Control', 'Criterio', 'Valor', 'Estado', 'Fuente'],
    filas: inf.controles.map(c => [c.grupo, c.nombre, c.criterio, c.guia === null ? '—' : `${nA(c.guia, 3)} ${c.unidad}`, c.estado, c.fuente]), dec: [0, 0, 0, 0, 0, 0] }));
  doc.append(rs);
  if (inf.capacidad) doc.append(vistaCapacidad(inf.capacidad, n + 1));
  doc.append(el('p', 'ian-pie', `Informe generado con Torre 3D (${AVISO}).`));
  return doc;
}

/**
 * Arma el informe del proyecto abierto (con el margen de capacidad, que recalcula la torre varias veces y avisa el
 * avance), abre el diálogo de impresión y lo quita al terminar.
 */
export async function imprimirInformeAnalitico(avance: (t: string) => void = () => undefined): Promise<void> {
  const p = estado.proyecto;
  avance('Margen de capacidad: recalculando la torre con más y menos viento…');
  const capacidad = await margenCapacidad(p, { avance: async (k, t) => { if (k % 4 === 0 || k === t) { avance(`Margen de capacidad: ${k} de ~${t} cálculos…`); await new Promise(r => setTimeout(r, 0)); } } });
  avance('Armando el informe analítico…');
  await new Promise(r => setTimeout(r, 0));
  const inf = informeAnalitico(p, { capacidad });
  document.querySelector('.informe')?.remove();
  const raiz = document.documentElement, temaAntes = raiz.getAttribute('data-theme');
  raiz.setAttribute('data-theme', 'light');
  const doc = armarInformeAnalitico(inf);
  document.body.append(doc);
  document.body.classList.add('imprimiendo');
  const fin = () => {
    document.body.classList.remove('imprimiendo'); doc.remove(); window.removeEventListener('afterprint', fin);
    if (temaAntes === null) raiz.removeAttribute('data-theme'); else raiz.setAttribute('data-theme', temaAntes);
  };
  window.addEventListener('afterprint', fin);
  avance(`Informe analítico: ${inf.coinciden} de ${inf.comparados} cuentas coinciden con la app; λ máx = ${nA(capacidad.lambdaMax, 2)}.`);
  setTimeout(() => window.print(), 60);
}

// estilos propios (solo para este informe; sin rojo ni azul, que son tracción y compresión)
const CSS = `
.informe.ian { --ian-ink: #1f2328; --ian-ink2: #5f6b76; --ian-rule: #c9d0d6; --ian-ac: #0f766e; --ian-mal: #b45309; --ian-fondo: #f4f6f7; }
@media print {
  body.imprimiendo .informe.ian { font: 9pt/1.4 var(--fuente); color: var(--ian-ink); }
  .informe.ian h1 { font: 700 20pt var(--fuente); margin: 1mm 0 2mm; }
  .informe.ian h2 { font: 700 13pt var(--fuente); color: var(--ian-ink); text-transform: none; letter-spacing: 0; border: 0; border-bottom: 1.2mm solid var(--ian-ac); padding: 0 0 1mm; margin: 6mm 0 2mm; break-after: avoid; }
  .informe.ian h3 { font: 700 10pt var(--fuente); color: var(--ian-ac); text-transform: none; letter-spacing: 0; margin: 3.5mm 0 1.5mm; break-after: avoid; }
  .informe.ian .ian-sec:first-of-type h2 { margin-top: 0; }
  .informe.ian .ian-marca { font: 600 8pt var(--mono); letter-spacing: .06em; color: var(--ian-ac); margin: 0; }
  .informe.ian .ian-portada { border-top: 3mm solid var(--ian-ac); padding-top: 3mm; margin-bottom: 4mm; }
  .informe.ian .ian-intro { background: var(--ian-fondo); border-left: 1mm solid var(--ian-ac); border-radius: 1.2mm; padding: 1.5mm 3mm; color: var(--ian-ink2); margin: 0 0 2.5mm; }
  .informe.ian .ian-verif { display: inline-block; font-weight: 700; border-radius: 1.2mm; padding: 1.2mm 3mm; }
  .informe.ian .ian-verif.si { background: #dff3ee; color: var(--ian-ac); } .informe.ian .ian-verif.no { background: #fdecd8; color: var(--ian-mal); }
  .informe.ian .ian-verif small { font-weight: 400; }
  .informe.ian .ian-indice { columns: 2; margin: 1mm 0 0; padding-left: 6mm; }
  .informe.ian .ian-pasos { columns: 2; column-gap: 6mm; }
  .informe.ian .ian-paso { display: grid; grid-template-columns: 1fr; border-left: .6mm solid var(--ian-rule); padding: .6mm 0 .8mm 2.5mm; margin: 0 0 1.4mm; break-inside: avoid; }
  .informe.ian .ian-tit { font-weight: 600; }
  .informe.ian .ian-tit small { font-weight: 400; color: var(--ian-ink2); }
  .informe.ian .ian-f { font-family: var(--math); font-size: 9.5pt; }
  .informe.ian .ian-s { font-family: var(--math); font-size: 9.5pt; color: #3d4852; }
  .informe.ian .ian-r { font-family: var(--math); font-size: 9.5pt; }
  .informe.ian .ian-r b { font-family: var(--fuente); }
  .informe.ian .ian-ok { font: 600 7.5pt var(--fuente); color: var(--ian-ac); margin-left: 2mm; }
  .informe.ian .ian-mal { font: 700 7.5pt var(--fuente); color: var(--ian-mal); margin-left: 2mm; }
  .informe.ian .ian-sin { font: 400 7.5pt var(--fuente); color: #9aa3ab; margin-left: 2mm; }
  .informe.ian .ian-nota { color: var(--ian-ink2); font-size: 8pt; margin: .5mm 0 1mm; }
  .informe.ian .ian-bt { margin: 1.5mm 0 3mm; }
  .informe.ian .ian-tt { font-weight: 600; margin: 0 0 1mm; break-after: avoid; }
  .informe.ian table.ian-tabla { border-collapse: collapse; width: 100%; font-size: 7.6pt; }
  .informe.ian table.ian-tabla th { background: #33414e !important; color: #fff !important; font-weight: 600; padding: .8mm 1.2mm; text-align: left; border: 0; }
  .informe.ian table.ian-tabla td { padding: .5mm 1.2mm; border-bottom: .3pt solid #dde2e6; }
  .informe.ian table.ian-tabla td.n { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .informe.ian table.ian-tabla tr { break-inside: avoid; }
  .informe.ian table.ian-tabla tr:nth-child(even) td { background: #f6f8f9; }
  .informe.ian .ian-cap { border-radius: 2mm; padding: 2.5mm 4mm; margin: 2mm 0 3mm; break-inside: avoid; }
  .informe.ian .ian-cap.si { background: #dff3ee; } .informe.ian .ian-cap.no { background: #fdecd8; }
  .informe.ian .ian-cap p { margin: 1mm 0; font-size: 10pt; }
  .informe.ian .ian-lam { font: 700 22pt var(--fuente); color: var(--ian-ink); }
  .informe.ian .ian-celda-barra { width: 32%; }
  .informe.ian .ian-pista { position: relative; display: block; height: 2.6mm; background: #eef1f3; border-radius: .6mm; }
  .informe.ian .ian-barra { position: absolute; left: 0; top: 0; bottom: 0; border-radius: .6mm; }
  .informe.ian .ian-barra.si { background: var(--ian-ac); } .informe.ian .ian-barra.no { background: var(--ian-mal); }
  .informe.ian .ian-uno { position: absolute; top: -.6mm; bottom: -.6mm; width: .5mm; background: var(--ian-ink); }
  .informe.ian .ian-pie { margin-top: 6mm; color: var(--ian-ink2); font-size: 8pt; }
}`;
