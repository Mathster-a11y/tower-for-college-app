/**
 * Pantalla de inicio (pedido del usuario, 26/12): qué querés hacer, con la última torre y cuatro ejemplos con su imagen.
 * Aparece al abrir la app (se puede apagar) y con el nombre TORRE de la barra de arriba. En las pruebas automáticas no se abre sola.
 */
import { h } from './comp';
import { estado } from './estado';
import imgGuia from '../assets/inicio/guia.webp';
import img34 from '../assets/inicio/torre34.webp';
import imgCiticorp from '../assets/inicio/citicorp.webp';
import imgGherkin from '../assets/inicio/gherkin.webp';

const CLAVE = 'torre3d.inicio';
const alAbrir = () => { try { const v = localStorage.getItem(CLAVE); return v === 'si' || (v !== 'no' && !navigator.webdriver); } catch { return false; } };
const EJEMPLOS: { id: string; img: string; nombre: string; que: string }[] = [
  { id: 'b-ejemplo', img: imgGuia, nombre: 'Guía 2024', que: '20 pisos, el de la cátedra' },
  { id: 'b-ejemplo-34', img: img34, nombre: 'Torre de 34 pisos', que: 'Dos núcleos y columnas' },
  { id: 'b-ejemplo-citicorp-fachada', img: imgCiticorp, nombre: 'Citicorp Center', que: 'Nueva York, 1977' },
  { id: 'b-ejemplo-gherkin', img: imgGherkin, nombre: 'The Gherkin', que: 'Londres, 2004' },
];

export interface AccionesInicio { etapa: () => string; hacer: (idBoton: string) => void; alCerrar: () => void }
let abierta: (() => void) | null = null;

export function abrirInicio(a: AccionesInicio) {
  abierta?.();
  const antes = document.activeElement as HTMLElement | null;
  const p = estado.proyecto, pisos = p.niveles.filter(n => n.cota > 1e-6).length, vacia = !p.muros.length;
  const cerrar = () => { capa.remove(); document.removeEventListener('keydown', teclas, true); abierta = null; antes?.focus?.(); a.alCerrar(); };
  const teclas = (ev: KeyboardEvent) => {
    if (document.querySelector('dialog[open]')) return;
    if (ev.key === 'Escape') { ev.preventDefault(); ev.stopImmediatePropagation(); cerrar(); return; }
    if (ev.key === 'Tab') {   // el foco no sale a la app, que está tapada
      const xs = [...capa.querySelectorAll<HTMLElement>('button, input')], i = xs.indexOf(document.activeElement as HTMLElement);
      if (ev.shiftKey ? i <= 0 : i === xs.length - 1) { ev.preventDefault(); xs[ev.shiftKey ? xs.length - 1 : 0].focus(); }
    }
    ev.stopPropagation();   // los atajos de la app no andan con esta pantalla abierta
  };
  const ir = (id: string) => () => { cerrar(); a.hacer(id); };
  const boton = (txt: string, clase: string, f: () => void) => { const b = h('button', { type: 'button', class: clase }, txt); b.addEventListener('click', f); return b; };
  const seguir = boton(vacia ? 'Empezar a dibujar' : 'Continuar', 'primario', cerrar);
  const ver = h('input', { type: 'checkbox' }) as HTMLInputElement; ver.checked = alAbrir();
  ver.addEventListener('change', () => { try { localStorage.setItem(CLAVE, ver.checked ? 'si' : 'no'); } catch { /* sin almacenamiento */ } });
  const capa = h('div', { class: 'inicio', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'inicio-tit' }, h('div', { class: 'inicio-caja' },
    h('h1', { id: 'inicio-tit' }, '¿Qué querés hacer?'),
    h('p', { class: 'inicio-sub' }, 'Diseñá una torre y mirá cómo resiste el viento, en el mismo orden que la guía de la cátedra.'),
    h('div', { class: 'inicio-tres' },
      h('div', { class: 'inicio-op' }, h('h2', {}, 'Seguir con la última torre'), h('p', {}, h('b', {}, p.nombre || 'Sin nombre'), h('br'), `${pisos > 1 ? `PB y ${pisos - 1} ${pisos === 2 ? 'piso' : 'pisos'}` : 'Un piso'}. Quedó en ${a.etapa()}.`), seguir),
      h('div', { class: 'inicio-op' }, h('h2', {}, 'Empezar una torre'), h('p', {}, 'Decís cuántos pisos tiene y cuánto miden. La losa y los muros los dibujás vos.'), boton('Torre nueva', '', ir('b-nuevo'))),
      h('div', { class: 'inicio-op' }, h('h2', {}, 'Abrir un archivo'), h('p', {}, 'Un proyecto guardado, la planilla del curso o las líneas de AutoCAD.'), boton('Abrir…', '', ir('b-abrir')))),
    h('h2', { class: 'inicio-ej' }, 'Mirar un ejemplo resuelto'),
    h('div', { class: 'inicio-ejemplos' }, ...EJEMPLOS.map(x => { const b = h('button', { type: 'button' }, h('img', { src: x.img, alt: '', loading: 'lazy' }), h('b', {}, x.nombre), h('span', {}, x.que)); b.addEventListener('click', ir(x.id)); return b; })),
    h('div', { class: 'inicio-pie' }, h('label', {}, ver, ' Mostrar esta pantalla al abrir'), boton('Ver todos los ejemplos', 'enlace', () => { cerrar(); setTimeout(() => a.hacer('b-ejemplos')); }))));
  document.addEventListener('keydown', teclas, true);
  document.body.append(capa);
  abierta = () => { capa.remove(); document.removeEventListener('keydown', teclas, true); };
  seguir.focus();
}
/** al arrancar: la pantalla de inicio si está prendida; si no, directo a la app */
export function inicioAlArrancar(a: AccionesInicio) { if (alAbrir()) abrirInicio(a); else a.alCerrar(); }
