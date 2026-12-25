/**
 * La torre todavía no tiene muros: las etapas que reparten el viento entre las piezas dicen qué falta y llevan a dibujarlos
 * (antes había una página vacía o «no verifica», que en una torre recién creada parecía un error).
 */
import { estado } from './estado';
import { h } from './comp';
import { irAEtapa } from './hilo';

export const faltanMuros = () => !estado.proyecto.muros.length && !estado.proyecto.exo;
const QUE: Record<string, string> = {
  rigidez: 'Acá se suma la rigidez J de los tabiques y se compara con la que hace falta para que la azotea no se mueva de más.',
  rototrasl: 'Acá se ve cuánto viento toma cada tabique, según su rigidez y su lugar en la planta.',
  flexion: 'Acá se verifica cada tabique: su peso y su momento, contra lo que aguanta el hormigón y la armadura que pide.',
  resumen: 'Los controles de rigidez dan «no verifica» solo porque todavía no hay muros que tomen el viento.',
};
export function tarjetaSinMuros(etapa: string): HTMLElement | null {
  if (!faltanMuros() || !QUE[etapa]) return null;
  const ir = h('button', { type: 'button', class: 'primario' }, 'Ir a Diseño y dibujar los muros');
  ir.addEventListener('click', () => irAEtapa('diseno'));
  return h('section', { class: 'sin-muros', role: 'note' }, h('h3', {}, 'Primero, los muros'), h('p', {}, QUE[etapa]),
    h('p', { class: 'sm-como' }, 'En la planta: «Dibujar» para trazarlos, «Insertar…» para poner un núcleo o un tubo ya armado, «Colocar» para escribir sus medidas.'), ir);
}
