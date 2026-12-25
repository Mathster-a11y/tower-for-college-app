/**
 * Tarjeta «Torre nueva»: pisos, alturas y planta de arranque, cada uno en su campo y con su control (antes era un solo
 * renglón, «10 × 3», y lo que no se entendía se tomaba como 10 pisos sin avisar). Abajo, lo que va a salir.
 */
import { h } from './comp';
import { aNumero } from './grilla';
import { motivoNumero, type OpcionesCampo } from './paneles';

export interface TorreNueva { pisos: number; alto: number; altoPB: number; B: number; L: number }
type Clave = keyof TorreNueva;
const CAMPOS: [Clave, string, string, OpcionesCampo][] = [
  ['pisos', 'Pisos sobre PB', '10', { min: 1, max: 200, unidad: 'pisos' }],
  ['alto', 'Altura de cada piso', '3', { min: 2, max: 10, unidad: 'm' }],
  ['altoPB', 'Altura de PB', '4', { min: 2, max: 20, unidad: 'm' }],
  ['B', 'Planta: lado B (horizontal en el dibujo)', '20', { min: 3, max: 200, unidad: 'm' }],
  ['L', 'Planta: lado L (vertical en el dibujo)', '16', { min: 3, max: 200, unidad: 'm' }],
];
const f = (x: number) => String(+x.toFixed(2)).replace('.', ',');

/** los niveles de una torre nueva, de la azotea a PB (B y L van en la azotea, como en la tabla) */
export const nivelesNuevos = (t: TorreNueva) => Array.from({ length: t.pisos + 1 }, (_, k) => {
  const piso = t.pisos - k, cota = piso ? +(t.altoPB + (piso - 1) * t.alto).toFixed(2) : 0;
  return piso === t.pisos ? { nombre: 'Azotea', cota, B: t.B, L: t.L } : piso ? { nombre: `${piso}º`, cota } : { nombre: 'PB', cota };
});

export function pedirTorreNueva(): Promise<TorreNueva | null> {
  return new Promise(resolver => {
    const d = document.createElement('dialog'); d.className = 'tarjeta torre-nueva';
    const form = h('div', { class: 'formulario' }), sale = h('p', { class: 'tn-sale', role: 'status' });
    const crear = h('button', { type: 'button', class: 'primario' }, 'Crear la torre'), cancelar = h('button', { type: 'button' }, 'Cancelar');
    const entradas = CAMPOS.map(([k, etq, valor, o]) => {
      const inp = h('input', { id: `tn-${k}`, type: 'text', class: 'n', inputmode: 'decimal', value: valor, 'aria-describedby': `tn-${k}-nota` }) as HTMLInputElement;
      const nota = h('span', { class: 'campo-nota mal', id: `tn-${k}-nota` });
      form.append(h('label', { for: `tn-${k}` }, etq), inp, h('span', { class: 'unidad' }, o.unidad ?? ''), nota);
      inp.addEventListener('input', () => revisar());
      return { k, inp, nota, o };
    });
    const leer = (): TorreNueva | null => {
      const t = {} as TorreNueva; let bien = true;
      for (const { k, inp, nota, o } of entradas) {
        const x = aNumero(inp.value);
        const mal = motivoNumero(inp.value, o) ?? (k === 'pisos' && !Number.isInteger(x) ? 'tiene que ser un número entero' : null);
        nota.textContent = mal ? `${mal[0].toUpperCase()}${mal.slice(1)}` : ''; nota.hidden = !mal;
        if (mal) { bien = false; inp.setAttribute('aria-invalid', 'true'); } else { inp.removeAttribute('aria-invalid'); t[k] = x!; }
      }
      return bien ? t : null;
    };
    const revisar = () => {
      const t = leer(); (crear as HTMLButtonElement).disabled = !t;
      if (!t) { sale.textContent = 'Corregí lo marcado para crear la torre.'; return; }
      const H = t.altoPB + (t.pisos - 1) * t.alto;
      sale.textContent = `Sale una torre de ${f(t.B)} × ${f(t.L)} m con la azotea a ${f(H)} m: ${f(H / Math.min(t.B, t.L))} veces su lado menor.${t.pisos > 50 ? ' La planilla de la cátedra admite hasta 50 pisos sobre PB.' : ''}`;
    };
    let hecho = false;
    const fin = (t: TorreNueva | null) => { if (hecho) return; hecho = true; d.close(); d.remove(); resolver(t); };
    crear.addEventListener('click', () => { const t = leer(); if (t) fin(t); });
    cancelar.addEventListener('click', () => fin(null));
    d.addEventListener('cancel', ev => { ev.preventDefault(); fin(null); });
    d.addEventListener('keydown', ev => { if (ev.key === 'Enter' && !(ev.target instanceof HTMLButtonElement)) { ev.preventDefault(); const t = leer(); if (t) fin(t); } });
    const ins = h('span', { class: 'insignia pregunta', 'aria-hidden': 'true' }, '+');
    d.append(ins, h('div', { class: 'tarjeta-cuerpo' }, h('h2', { id: 'tn-titulo' }, 'Torre nueva, en blanco'),
      h('p', {}, 'La torre abierta queda guardada en «Mis proyectos». Todo esto se puede cambiar después; la forma de la losa y los muros se dibujan en la planta.'),
      form, sale, h('div', { class: 'tarjeta-botones' }, crear, cancelar)));
    d.setAttribute('aria-labelledby', 'tn-titulo');
    document.body.append(d); d.showModal(); revisar();
    entradas[0].inp.focus(); entradas[0].inp.select();
  });
}
