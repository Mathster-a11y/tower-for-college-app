/**
 * Exportar → «Planos de arquitectura»: qué dibujos, la hoja (A1 o A3), la escala (la que entra o una fija) y el
 * formato: PDF (láminas IRAM con rótulo) o DXF (para seguir en AutoCAD, en metros, con capas por grosor).
 */
import { estado } from './estado';
import { juegoAEscala, gruposDePlantas, murosCortados, type PedidoPlanos } from '../planos/generar';
import type { Dibujo } from '../planos/dibujo';
import type { Cuadrante } from '../planos/lineas3d';
import { escalaEnHoja, armarLaminas, type Formato, type Pieza } from '../planos/lamina';
import { plantaExo, alzadoExo, corteExo, nudoYTabla, type BarraExo } from '../planos/exoPlano';
import { pdfDeHojas } from '../planos/pdf';
import { dxfDeDibujos } from '../planos/dxf';
import { ESCALAS } from '../planos/dibujo';

const CLAVE = 'torre3d.planos';
type Pref = PedidoPlanos & { formato: Formato; autor: string; curso?: string; revision?: string; caratula?: boolean; exoLaminas?: boolean; axo?: boolean; aerea?: boolean; peaton?: boolean; plantaPersp?: boolean; cuadrante?: Cuadrante; nivelPersp?: number };
const leer = (): Pref => { try { const x = JSON.parse(localStorage.getItem(CLAVE) ?? 'null'); if (x) return x; } catch { /* sin almacenamiento */ } return { plantas: true, cortes: true, vistas: true, quinta: true, cimientos: true, formato: 'A3', escala: null, autor: '', caratula: true, exoLaminas: true }; };
const guardar = (p: Pref) => { try { localStorage.setItem(CLAVE, JSON.stringify(p)); } catch { /* sin almacenamiento */ } };

function bajar(nombre: string, datos: BlobPart, tipo: string) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([datos], { type: tipo })); a.download = nombre;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
const nombreArchivo = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w-]+/g, '_').replace(/^_+|_+$/g, '') || 'planos';

const lab0 = (t: string, x: HTMLElement) => { const l = document.createElement('label'); l.className = 'campo-esq'; l.append(t + ' ', x); return l; };

export function abrirPlanos() {
  const pref = leer(), p = estado.proyecto;
  const d = document.createElement('dialog'); d.className = 'tarjeta planos-dialogo';
  const cuerpo = document.createElement('div'); cuerpo.className = 'tarjeta-cuerpo';
  const h = document.createElement('h2'); h.textContent = 'Planos de arquitectura';
  const nota = (t: string) => Object.assign(document.createElement('p'), { className: 'nota-chica', textContent: t });
  cuerpo.append(h, nota('Láminas IRAM (recuadro, rótulo 4508, grosores 4502, cotas 4513) a escala, en PDF para imprimir a tamaño real, o en DXF para seguir en AutoCAD (en metros, una capa por tipo de línea; el color es el grosor de ploteo).'));
  const tilde = (k: keyof PedidoPlanos, t: string, det: string) => {
    const l = document.createElement('label'); l.className = 'campo-linea'; const i = document.createElement('input'); i.type = 'checkbox'; i.checked = !!pref[k];
    i.addEventListener('change', () => { (pref as unknown as Record<string, unknown>)[k] = i.checked; });
    l.append(i, ` ${t}`, Object.assign(document.createElement('span'), { className: 'nota-chica', textContent: ` · ${det}` })); return l;
  };
  const nPl = gruposDePlantas(p).length;
  const fs = document.createElement('fieldset'); fs.className = 'planos-que';
  fs.append(Object.assign(document.createElement('legend'), { textContent: 'Dibujos' }),
    tilde('plantas', 'Plantas por nivel', `${nPl} (los niveles iguales van juntos como planta tipo), cortadas a 1,20 m`),
    tilde('cimientos', 'Planta de cimientos', 'la platea con el arranque de muros y columnas'),
    tilde('cortes', 'Cortes A-A y B-B', 'por los ejes x = 0 e y = 0, con niveles y cotas'),
    tilde('vistas', 'Vistas', 'las cuatro fachadas con la carpintería'),
    tilde('quinta', 'Quinta fachada', 'la planta de techos'),
    tilde('fachada', 'Corte de fachada con detalle constructivo', 'arranque, piso tipo y coronamiento a 1:20 o 1:25, y los detalles de umbral, dintel y parapeto a 1:5'));
  const tildeX = (k: 'caratula' | 'exoLaminas', t: string, det: string) => {
    const l = document.createElement('label'); l.className = 'campo-linea'; const i = document.createElement('input'); i.type = 'checkbox'; i.checked = pref[k] !== false;
    i.addEventListener('change', () => { pref[k] = i.checked; });
    l.append(i, ` ${t}`, Object.assign(document.createElement('span'), { className: 'nota-chica', textContent: ` · ${det}` })); return l;
  };
  fs.append(tildeX('caratula', 'Carátula con el índice de láminas', 'con la axonometría si se pide'));
  if (p.exo) fs.append(tildeX('exoLaminas', 'Exoesqueleto: análisis completo', 'planta, cuatro alzados, esfuerzos (rojo tracción, azul compresión), corte, axonometría y nudo con la tabla de barras'));
  const tilde3 = (k: 'axo' | 'aerea' | 'peaton' | 'plantaPersp', t: string, det: string) => {
    const l = document.createElement('label'); l.className = 'campo-linea'; const i = document.createElement('input'); i.type = 'checkbox'; i.checked = !!pref[k];
    i.addEventListener('change', () => { pref[k] = i.checked; });
    l.append(i, ` ${t}`, Object.assign(document.createElement('span'), { className: 'nota-chica', textContent: ` · ${det}` })); return l;
  };
  const fs3 = document.createElement('fieldset'); fs3.className = 'planos-que';
  const cu = document.createElement('select'); cu.setAttribute('aria-label', 'Desde dónde');
  ([['SO', 'sudoeste'], ['SE', 'sudeste'], ['NE', 'noreste'], ['NO', 'noroeste']] as const).forEach(([v, t]) => cu.append(new Option(`desde el ${t}`, v, false, (pref.cuadrante ?? 'SO') === v)));
  cu.addEventListener('change', () => { pref.cuadrante = cu.value as Cuadrante; });
  const nv = document.createElement('select'); nv.setAttribute('aria-label', 'Planta del corte perspectivado');
  [...p.niveles].map((n, i) => ({ n, i })).filter(x => x.n.cota >= -1e-6).sort((a, b) => a.n.cota - b.n.cota).forEach(({ n, i }) => nv.append(new Option(n.nombre, String(i), false, (pref.nivelPersp ?? p.niveles.findIndex(x => Math.abs(x.cota) < 1e-6)) === i)));
  nv.addEventListener('change', () => { pref.nivelPersp = +nv.value; });
  const fila3 = document.createElement('div'); fila3.className = 'planos-fila';
  fila3.append(lab0('vistas 3D', cu), lab0('planta del corte perspectivado', nv));
  fs3.append(Object.assign(document.createElement('legend'), { textContent: 'Dibujos 3D en líneas (sin líneas ocultas)' }),
    tilde3('axo', 'Axonometría', 'isométrica, a escala'), tilde3('aerea', 'Perspectiva aérea', 'la torre entera'),
    tilde3('peaton', 'Perspectiva de planta baja', 'desde la vereda, a la altura de los ojos'),
    tilde3('plantaPersp', 'Corte perspectivado de una planta', 'la torre cortada a 1,20 m de la planta elegida, con lo cortado en negro'), fila3,
    nota('Salen de la axonometría de la derecha, con las capas que estén prendidas (por ejemplo, la fachada).'));
  const fila = document.createElement('div'); fila.className = 'planos-fila';
  const hoja = document.createElement('select'); hoja.setAttribute('aria-label', 'Hoja');
  (['A1', 'A3'] as Formato[]).forEach(f => hoja.append(new Option(f === 'A1' ? 'A1 (841 × 594): para entregar' : 'A3 (420 × 297): para revisar', f, false, pref.formato === f)));
  hoja.addEventListener('change', () => { pref.formato = hoja.value as Formato; });
  const esc = document.createElement('select'); esc.setAttribute('aria-label', 'Escala');
  esc.append(new Option('La que entra (la misma para cada tipo)', '', false, !pref.escala));
  ESCALAS.filter(e => e >= 50).forEach(e => esc.append(new Option(`1:${e}`, String(e), false, pref.escala === e)));
  esc.addEventListener('change', () => { pref.escala = esc.value ? +esc.value : null; });
  const lab = (t: string, x: HTMLElement) => lab0(t, x);
  const rell = document.createElement('select'); rell.setAttribute('aria-label', 'Estructura cortada');
  rell.append(new Option('rayado de hormigón', 'rayado', false, pref.relleno !== 'macizo'), new Option('relleno oscuro (poché)', 'macizo', false, pref.relleno === 'macizo'));
  rell.addEventListener('change', () => { pref.relleno = rell.value as 'rayado' | 'macizo'; });
  fila.append(lab('hoja', hoja), lab('escala', esc), lab('estructura cortada', rell));
  const autor = document.createElement('input'); autor.type = 'text'; autor.value = pref.autor || p.alumno || ''; autor.setAttribute('aria-label', 'Dibujó');
  autor.addEventListener('input', () => { pref.autor = autor.value; });
  const curso = document.createElement('input'); curso.type = 'text'; curso.value = pref.curso ?? ''; curso.setAttribute('aria-label', 'Materia o cátedra'); curso.placeholder = 'materia, cátedra, año';
  curso.addEventListener('input', () => { pref.curso = curso.value; });
  const rev = document.createElement('input'); rev.type = 'text'; rev.value = pref.revision ?? '0'; rev.setAttribute('aria-label', 'Revisión'); rev.style.width = '4em';
  rev.addEventListener('input', () => { pref.revision = rev.value; });
  const estadoTxt = nota('');
  /** la primera escala de la serie a la que el dibujo, armado a esa escala, entra en la hoja */
  const aEscala = (hacer: (e: number) => Dibujo, serie = ESCALAS.filter(e => e >= 50)): Pieza => {
    const e = serie.find(e => escalaEnHoja(hacer(e), pref.formato) <= e) ?? serie[serie.length - 1];
    return { dibujo: hacer(e), escala: e };
  };
  const armar = async (): Promise<{ piezas: Pieza[]; portada: Pieza | null } | null> => {
    guardar(pref);
    estadoTxt.textContent = 'Armando los planos…';
    await new Promise(r => setTimeout(r, 30));
    const [{ modelo3DVisible }, L, THREE] = await Promise.all([import('./vista3d'), import('../planos/lineas3d'), import('three')]);
    const raiz = modelo3DVisible();
    // el exo sale del 3D que se está viendo (con la capa del exo prendida)
    const exo: BarraExo[] | null = p.exo && raiz ? L.barrasDel3D(raiz) : null;
    const js: Pieza[] = juegoAEscala(p, pref, dd => escalaEnHoja(dd, pref.formato), exo);
    let portada: Pieza | null = null;
    const pide3D = pref.axo || pref.aerea || pref.peaton || pref.plantaPersp || (p.exo && pref.exoLaminas !== false);
    if (pide3D && !raiz) estadoTxt.textContent = 'Para las vistas 3D y el exo hace falta la axonometría de la derecha abierta.';
    if (raiz) {
      const caja = L.cajaEdificio(raiz), c = pref.cuadrante ?? 'SO', nomC = { SO: 'sudoeste', SE: 'sudeste', NE: 'noreste', NO: 'noroeste' }[c];
      if (pref.axo) { const d = L.dibujoLineas(raiz, { camara: L.camaraAxonometrica(caja, c), titulo: 'Axonometría', sub: `Isométrica desde el ${nomC}` }); const pz = { dibujo: d, escala: escalaEnHoja(d, pref.formato) }; js.push(pz); portada = pz; }
      if (pref.aerea) js.push({ dibujo: L.dibujoLineas(raiz, { camara: L.camaraAerea(caja, c), titulo: 'Perspectiva aérea', sub: `Desde el ${nomC}`, extras: L.veredaPara(caja, 6), recuadro: true }), escala: 0 });
      if (pref.peaton) js.push({ dibujo: L.dibujoLineas(raiz, { camara: L.camaraPeaton(caja, c), titulo: 'Perspectiva de planta baja', sub: 'Desde la vereda, con el ojo a 1,60 m', extras: L.veredaPara(caja), recuadro: true }), escala: 0 });
      if (pref.plantaPersp) {
        const iN = pref.nivelPersp ?? p.niveles.findIndex(x => Math.abs(x.cota) < 1e-6), n = p.niveles[iN] ?? p.niveles[0], zc = n.cota + 1.2;
        // lo de arriba del corte y lo de abajo de la losa de ese piso no se dibujan: queda la planta sola
        const cortes = [new THREE.Plane(new THREE.Vector3(0, -1, 0), zc), new THREE.Plane(new THREE.Vector3(0, 1, 0), -(n.cota - 0.6))];
        const poche = murosCortados(p, zc).map(pol => pol.map(q => new THREE.Vector3(q.x, zc, -q.y)));
        js.push({ dibujo: L.dibujoLineas(raiz, { camara: L.camaraPlantaPerspectivada(caja, zc), cortes, poche, titulo: `Corte perspectivado · ${n.nombre}`, sub: 'La torre cortada a 1,20 m del piso: lo cortado en negro', recuadro: true }), escala: 0 });
      }
      // el análisis del exo: planta, alzados, esfuerzos, corte, axonometría del exo solo y el nudo con la tabla de barras
      if (p.exo && pref.exoLaminas !== false && exo?.length) {
        js.push(aEscala(e => plantaExo(p, exo, { escala: e })));
        (['sur', 'este', 'norte', 'oeste'] as const).forEach(l => js.push(aEscala(e => alzadoExo(p, exo, l, { escala: e }), ESCALAS.filter(x => x >= 100))));
        (['sur', 'este'] as const).forEach(l => js.push(aEscala(e => alzadoExo(p, exo, l, { escala: e, esfuerzos: true }), ESCALAS.filter(x => x >= 100))));
        js.push(aEscala(e => corteExo(p, exo, { escala: e }), ESCALAS.filter(x => x >= 100)));
        const ax = L.dibujoLineas(raiz, { camara: L.camaraAxonometrica(caja, c), titulo: 'Axonometría del exoesqueleto', sub: `El exo y las losas, isométrica desde el ${nomC}`, capas: new Set(['Exoesqueleto', 'Losas']) });
        js.push({ dibujo: { ...ax, clase: 'exo' }, escala: escalaEnHoja(ax, pref.formato) });
        js.push(aEscala(e => nudoYTabla(p, exo, { escala: e }), [20, 25, 50]));
      } else if (p.exo && pref.exoLaminas !== false && raiz) estadoTxt.textContent = 'Para las láminas del exo prendé la capa del exoesqueleto en la Vista 3D.';
    }
    if (!js.length) { estadoTxt.textContent = 'Elegí al menos un dibujo.'; return null; }
    return { piezas: js, portada };
  };
  const fecha = new Date().toLocaleDateString('es-AR');
  const bPdf = document.createElement('button'); bPdf.type = 'button'; bPdf.className = 'primario'; bPdf.textContent = 'Bajar PDF';
  bPdf.addEventListener('click', async () => {
    const r = await armar(); if (!r) return;
    const hojas = armarLaminas(r.piezas, pref.formato, { obra: p.nombre, autor: pref.autor || p.alumno || '', fecha, curso: pref.curso || undefined, revision: pref.revision || '0' }, { caratula: pref.caratula !== false, portada: r.portada });
    bajar(`${nombreArchivo(p.nombre)}_planos_${pref.formato}.pdf`, pdfDeHojas(hojas, `${p.nombre} · planos`), 'application/pdf');
    estadoTxt.textContent = `PDF con ${hojas.length} láminas ${pref.formato}. Imprimilo a «tamaño real» (sin ajustar a la hoja) para que la escala sea exacta.`;
  });
  const bDxf = document.createElement('button'); bDxf.type = 'button'; bDxf.textContent = 'Bajar DXF';
  bDxf.addEventListener('click', async () => {
    const r = await armar(); if (!r) return; const js = r.piezas;
    bajar(`${nombreArchivo(p.nombre)}_planos.dxf`, dxfDeDibujos(js.map(x => x.dibujo), js.find(x => x.escala > 0)?.escala ?? 100), 'application/dxf');
    estadoTxt.textContent = `DXF con ${js.length} dibujos uno al lado del otro, en metros (capas A-CORTE, A-VISTA, A-EJES, A-COTAS…).`;
  });
  const cerrar = document.createElement('button'); cerrar.type = 'button'; cerrar.textContent = 'Cerrar';
  cerrar.addEventListener('click', () => { d.close(); d.remove(); });
  const bot = document.createElement('div'); bot.className = 'tarjeta-botones'; bot.append(bPdf, bDxf, cerrar);
  const fila2 = document.createElement('div'); fila2.className = 'planos-fila'; fila2.append(lab('dibujó', autor), lab('materia', curso), lab('rev.', rev));
  cuerpo.append(fs, fs3, fila, fila2, bot, estadoTxt);
  d.append(cuerpo);
  d.addEventListener('cancel', ev => { ev.preventDefault(); d.close(); d.remove(); });
  document.body.append(d); d.showModal();
}
