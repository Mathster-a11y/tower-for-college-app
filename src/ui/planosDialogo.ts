/**
 * Exportar → «Planos de arquitectura»: qué dibujos, la hoja (A1 o A3), la escala (la que entra o una fija) y el
 * formato: PDF (láminas IRAM con rótulo) o DXF (para seguir en AutoCAD, en metros, con capas por grosor).
 */
import { estado } from './estado';
import { juegoAEscala, gruposDePlantas, type PedidoPlanos } from '../planos/generar';
import { escalaEnHoja, lamina, type Formato } from '../planos/lamina';
import { pdfDeHojas } from '../planos/pdf';
import { dxfDeDibujos } from '../planos/dxf';
import { ESCALAS } from '../planos/dibujo';

const CLAVE = 'torre3d.planos';
type Pref = PedidoPlanos & { formato: Formato; autor: string };
const leer = (): Pref => { try { const x = JSON.parse(localStorage.getItem(CLAVE) ?? 'null'); if (x) return x; } catch { /* sin almacenamiento */ } return { plantas: true, cortes: true, vistas: true, quinta: true, cimientos: true, formato: 'A3', escala: null, autor: '' }; };
const guardar = (p: Pref) => { try { localStorage.setItem(CLAVE, JSON.stringify(p)); } catch { /* sin almacenamiento */ } };

function bajar(nombre: string, datos: BlobPart, tipo: string) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([datos], { type: tipo })); a.download = nombre;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
const nombreArchivo = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w-]+/g, '_').replace(/^_+|_+$/g, '') || 'planos';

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
    tilde('quinta', 'Quinta fachada', 'la planta de techos'));
  const fila = document.createElement('div'); fila.className = 'planos-fila';
  const hoja = document.createElement('select'); hoja.setAttribute('aria-label', 'Hoja');
  (['A1', 'A3'] as Formato[]).forEach(f => hoja.append(new Option(f === 'A1' ? 'A1 (841 × 594): para entregar' : 'A3 (420 × 297): para revisar', f, false, pref.formato === f)));
  hoja.addEventListener('change', () => { pref.formato = hoja.value as Formato; });
  const esc = document.createElement('select'); esc.setAttribute('aria-label', 'Escala');
  esc.append(new Option('La que entra (la misma para cada tipo)', '', false, !pref.escala));
  ESCALAS.filter(e => e >= 50).forEach(e => esc.append(new Option(`1:${e}`, String(e), false, pref.escala === e)));
  esc.addEventListener('change', () => { pref.escala = esc.value ? +esc.value : null; });
  const lab = (t: string, x: HTMLElement) => { const l = document.createElement('label'); l.className = 'campo-esq'; l.append(t + ' ', x); return l; };
  fila.append(lab('hoja', hoja), lab('escala', esc));
  const autor = document.createElement('input'); autor.type = 'text'; autor.value = pref.autor || p.alumno || ''; autor.setAttribute('aria-label', 'Dibujó');
  autor.addEventListener('input', () => { pref.autor = autor.value; });
  const estadoTxt = nota('');
  const armar = () => {
    guardar(pref);
    const js = juegoAEscala(p, pref, dd => escalaEnHoja(dd, pref.formato));
    if (!js.length) { estadoTxt.textContent = 'Elegí al menos un dibujo.'; return null; }
    return js;
  };
  const fecha = new Date().toLocaleDateString('es-AR');
  const bPdf = document.createElement('button'); bPdf.type = 'button'; bPdf.className = 'primario'; bPdf.textContent = 'Bajar PDF';
  bPdf.addEventListener('click', () => {
    const js = armar(); if (!js) return;
    const hojas = js.map((x, k) => lamina(x.dibujo, { formato: pref.formato, escala: x.escala }, { obra: p.nombre, autor: pref.autor || p.alumno || '', fecha, n: k + 1, de: js.length }));
    bajar(`${nombreArchivo(p.nombre)}_planos_${pref.formato}.pdf`, pdfDeHojas(hojas, `${p.nombre} · planos`), 'application/pdf');
    estadoTxt.textContent = `PDF con ${hojas.length} láminas ${pref.formato}. Imprimilo a «tamaño real» (sin ajustar a la hoja) para que la escala sea exacta.`;
  });
  const bDxf = document.createElement('button'); bDxf.type = 'button'; bDxf.textContent = 'Bajar DXF';
  bDxf.addEventListener('click', () => {
    const js = armar(); if (!js) return;
    bajar(`${nombreArchivo(p.nombre)}_planos.dxf`, dxfDeDibujos(js.map(x => x.dibujo), js[0].escala), 'application/dxf');
    estadoTxt.textContent = `DXF con ${js.length} dibujos uno al lado del otro, en metros (capas A-CORTE, A-VISTA, A-EJES, A-COTAS…).`;
  });
  const cerrar = document.createElement('button'); cerrar.type = 'button'; cerrar.textContent = 'Cerrar';
  cerrar.addEventListener('click', () => { d.close(); d.remove(); });
  const bot = document.createElement('div'); bot.className = 'tarjeta-botones'; bot.append(bPdf, bDxf, cerrar);
  cuerpo.append(fs, fila, lab('dibujó', autor), bot, estadoTxt);
  d.append(cuerpo);
  d.addEventListener('cancel', ev => { ev.preventDefault(); d.close(); d.remove(); });
  document.body.append(d); d.showModal();
}
