/**
 * Exportar → «Planos de arquitectura»: qué dibujos, la hoja (A1 o A3), la escala (la que entra o una fija) y el
 * formato: PDF (láminas IRAM con rótulo) o DXF (para seguir en AutoCAD, en metros, con capas por grosor).
 */
import { estado } from './estado';
import { juegoAEscala, gruposDePlantas, murosCortados, type PedidoPlanos } from '../planos/generar';
import type { Dibujo } from '../planos/dibujo';
import type { Cuadrante } from '../planos/lineas3d';
import { escalaEnHoja, lamina, type Formato } from '../planos/lamina';
import { pdfDeHojas } from '../planos/pdf';
import { dxfDeDibujos } from '../planos/dxf';
import { ESCALAS } from '../planos/dibujo';

const CLAVE = 'torre3d.planos';
type Pref = PedidoPlanos & { formato: Formato; autor: string; axo?: boolean; aerea?: boolean; peaton?: boolean; plantaPersp?: boolean; cuadrante?: Cuadrante; nivelPersp?: number };
const leer = (): Pref => { try { const x = JSON.parse(localStorage.getItem(CLAVE) ?? 'null'); if (x) return x; } catch { /* sin almacenamiento */ } return { plantas: true, cortes: true, vistas: true, quinta: true, cimientos: true, formato: 'A3', escala: null, autor: '' }; };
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
    tilde('fachada', 'Corte de fachada con detalle constructivo', 'arranque, piso tipo y coronamiento a 1:20 o 1:25, con referencias numeradas'));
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
  fila.append(lab('hoja', hoja), lab('escala', esc));
  const autor = document.createElement('input'); autor.type = 'text'; autor.value = pref.autor || p.alumno || ''; autor.setAttribute('aria-label', 'Dibujó');
  autor.addEventListener('input', () => { pref.autor = autor.value; });
  const estadoTxt = nota('');
  const armar = async (): Promise<{ dibujo: Dibujo; escala: number }[] | null> => {
    guardar(pref);
    const js = juegoAEscala(p, pref, dd => escalaEnHoja(dd, pref.formato));
    if (pref.axo || pref.aerea || pref.peaton || pref.plantaPersp) {
      estadoTxt.textContent = 'Dibujando las vistas 3D en líneas…';
      await new Promise(r => setTimeout(r, 30));
      const [{ modelo3DVisible }, L, THREE] = await Promise.all([import('./vista3d'), import('../planos/lineas3d'), import('three')]);
      const raiz = modelo3DVisible();
      if (!raiz) estadoTxt.textContent = 'Para las vistas 3D hace falta la axonometría de la derecha abierta.';
      else {
        const caja = L.cajaEdificio(raiz), c = pref.cuadrante ?? 'SO', nomC = { SO: 'sudoeste', SE: 'sudeste', NE: 'noreste', NO: 'noroeste' }[c];
        if (pref.axo) { const d = L.dibujoLineas(raiz, { camara: L.camaraAxonometrica(caja, c), titulo: 'Axonometría', sub: `Isométrica desde el ${nomC}` }); js.push({ dibujo: d, escala: escalaEnHoja(d, pref.formato) }); }
        if (pref.aerea) js.push({ dibujo: L.dibujoLineas(raiz, { camara: L.camaraAerea(caja, c), titulo: 'Perspectiva aérea', sub: `Desde el ${nomC}` }), escala: 0 });
        if (pref.peaton) js.push({ dibujo: L.dibujoLineas(raiz, { camara: L.camaraPeaton(caja, c), titulo: 'Perspectiva de planta baja', sub: 'Desde la vereda, con el ojo a 1,60 m' }), escala: 0 });
        if (pref.plantaPersp) {
          const iN = pref.nivelPersp ?? p.niveles.findIndex(x => Math.abs(x.cota) < 1e-6), n = p.niveles[iN] ?? p.niveles[0], zc = n.cota + 1.2;
          // lo de arriba del corte y lo de abajo de la losa de ese piso no se dibujan: queda la planta sola
          const cortes = [new THREE.Plane(new THREE.Vector3(0, -1, 0), zc), new THREE.Plane(new THREE.Vector3(0, 1, 0), -(n.cota - 0.6))];
          const poche = murosCortados(p, zc).map(pol => pol.map(q => new THREE.Vector3(q.x, zc, -q.y)));
          js.push({ dibujo: L.dibujoLineas(raiz, { camara: L.camaraPlantaPerspectivada(caja, zc), cortes, poche, titulo: `Corte perspectivado · ${n.nombre}`, sub: 'La torre cortada a 1,20 m del piso: lo cortado en negro' }), escala: 0 });
        }
      }
    }
    if (!js.length) { estadoTxt.textContent = 'Elegí al menos un dibujo.'; return null; }
    return js;
  };
  const fecha = new Date().toLocaleDateString('es-AR');
  const bPdf = document.createElement('button'); bPdf.type = 'button'; bPdf.className = 'primario'; bPdf.textContent = 'Bajar PDF';
  bPdf.addEventListener('click', async () => {
    const js = await armar(); if (!js) return;
    const hojas = js.map((x, k) => lamina(x.dibujo, { formato: pref.formato, escala: x.escala || null }, { obra: p.nombre, autor: pref.autor || p.alumno || '', fecha, n: k + 1, de: js.length }));
    bajar(`${nombreArchivo(p.nombre)}_planos_${pref.formato}.pdf`, pdfDeHojas(hojas, `${p.nombre} · planos`), 'application/pdf');
    estadoTxt.textContent = `PDF con ${hojas.length} láminas ${pref.formato}. Imprimilo a «tamaño real» (sin ajustar a la hoja) para que la escala sea exacta.`;
  });
  const bDxf = document.createElement('button'); bDxf.type = 'button'; bDxf.textContent = 'Bajar DXF';
  bDxf.addEventListener('click', async () => {
    const js = await armar(); if (!js) return;
    bajar(`${nombreArchivo(p.nombre)}_planos.dxf`, dxfDeDibujos(js.map(x => x.dibujo), js.find(x => x.escala > 0)?.escala ?? 100), 'application/dxf');
    estadoTxt.textContent = `DXF con ${js.length} dibujos uno al lado del otro, en metros (capas A-CORTE, A-VISTA, A-EJES, A-COTAS…).`;
  });
  const cerrar = document.createElement('button'); cerrar.type = 'button'; cerrar.textContent = 'Cerrar';
  cerrar.addEventListener('click', () => { d.close(); d.remove(); });
  const bot = document.createElement('div'); bot.className = 'tarjeta-botones'; bot.append(bPdf, bDxf, cerrar);
  cuerpo.append(fs, fs3, fila, lab('dibujó', autor), bot, estadoTxt);
  d.append(cuerpo);
  d.addEventListener('cancel', ev => { ev.preventDefault(); d.close(); d.remove(); });
  document.body.append(d); d.showModal();
}
