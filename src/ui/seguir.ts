/** Mantener la tangencia (cuentas en engine/seguirTangencias.ts): la casilla al guardar y la lista de lo que sigue a otras curvas. */
import { estado } from './estado';
import { elementoDe, nombrePieza, sigueA, soltar, tangenciasRotas, type Tangencia } from '../engine/seguirTangencias';
import type { Curva } from '../engine/tangencias';

const CLAVE = 'torre3d-seguir-tangente';
/** lo próximo que se guarde ¿sigue a sus curvas? (queda como se dejó la última vez) */
export const opSeguir = { on: true };
try { opSeguir.on = localStorage.getItem(CLAVE) !== '0'; } catch { /* sin almacenamiento */ }
export const ponerSeguir = (on: boolean) => { opSeguir.on = on; try { localStorage.setItem(CLAVE, on ? '1' : '0'); } catch { /* sin almacenamiento */ } };

export function casillaSeguir(on: boolean, f: (on: boolean) => void): HTMLLabelElement {
  const l = document.createElement('label'), i = document.createElement('input'); l.className = 'col-campo tg-seguir'; i.type = 'checkbox'; i.checked = on;
  i.addEventListener('change', () => f(i.checked)); l.append(i, 'sigue tangente si las curvas cambian');
  l.title = 'Si después movés o corregís la losa, un muro, un camino o una guía que toca, se acomoda sola y sigue tangente. Se suelta en esta misma carta';
  return l;
}

let foco: string | null = null;
/** la elegida en la lista (para marcarla en la planta) */
export const enFoco = (): Tangencia | undefined => estado.proyecto.tangencias?.find(t => t.id === foco);
export const sacarFoco = () => { foco = null; };
/** ¿la curva es de la pieza, o de una de las que sigue? */
export const papel = (t: Tangencia, c: Curva): 'pieza' | 'apoyo' | null => {
  const e = elementoDe(c.id); if (e === `${{ camino: 'c', muro: 'm', guia: 'g' }[t.pieza.t]}:${t.pieza.id}`) return 'pieza';
  return t.cs.some(x => 'a' in x && x.a && elementoDe(x.a) === e) ? 'apoyo' : null;
};

const TOPE = 8;
export function listaSeguidas(redibujar: () => void, mensaje: (t: string) => void, armar: () => void): HTMLElement[] {
  const p = estado.proyecto, ts = p.tangencias ?? []; if (!ts.length) return [];
  let rotas = new Set<string>(); try { rotas = new Set(tangenciasRotas(p).map(t => t.id)); } catch { /* una curva a medio editar */ }
  const tit = document.createElement('div'), l = document.createElement('ul'); tit.className = 'col-sub'; tit.textContent = 'Siguen tangentes'; l.className = 'tg-lista tg-siguen';
  // las que no llegan, primero
  [...ts].sort((a, b) => +rotas.has(b.id) - +rotas.has(a.id)).slice(0, TOPE).forEach(t => {
    const li = document.createElement('li'), v = document.createElement('button'), s = document.createElement('button'), n = nombrePieza(p, t.pieza), mal = rotas.has(t.id);
    v.type = 'button'; v.className = 'tg-ver'; v.textContent = `${mal ? '⚠ ' : ''}${n}: ${sigueA(p, t)}`; v.setAttribute('aria-pressed', String(foco === t.id));
    v.title = mal ? 'Hoy no puede ser tangente: quedó donde estaba. Si las curvas vuelven a una posición posible, se acomoda sola' : 'La marca en la planta, con las curvas a las que sigue';
    v.addEventListener('click', () => { foco = foco === t.id ? null : t.id; armar(); redibujar(); });
    s.type = 'button'; s.className = 'tg-soltar'; s.textContent = 'Soltar'; s.title = 'Queda donde está y ya no sigue a sus curvas'; s.setAttribute('aria-label', `Soltar ${n}`);
    s.addEventListener('click', () => { estado.cambiar(q => soltar(q, t.pieza)); if (foco === t.id) foco = null; armar(); redibujar(); mensaje(`${n} ya no sigue a sus curvas: quedó donde estaba.`); });
    li.append(v, s); l.append(li);
  });
  const out: HTMLElement[] = [tit, l];
  if (ts.length > TOPE) { const m = document.createElement('p'); m.className = 'col-nota'; m.textContent = `Y ${ts.length - TOPE} más.`; out.push(m); }
  return out;
}
