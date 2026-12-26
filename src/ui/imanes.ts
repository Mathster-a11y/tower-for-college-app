/**
 * Los imanes de la planta, uno por uno (pedido del usuario, 26/12): a qué se pega el puntero al dibujar y al mover. Todos
 * prendidos es lo de siempre. Se recuerdan en este navegador. La grilla y «A 90°» viven en la planta (acá, solo la lista).
 */
export type Iman = 'extremo' | 'medio' | 'cruce' | 'perpendicular' | 'tangente' | 'centro';
export const NOMBRE_IMAN: Record<Iman, [string, string]> = {
  extremo: ['Extremo', 'Las puntas y las esquinas de los muros y de la losa'],
  medio: ['Medio', 'La mitad de un muro o de un lado'],
  cruce: ['Cruce', 'Donde se cruzan dos guías, dos ejes o dos líneas del plano de fondo'],
  perpendicular: ['Perpendicular', 'Donde el tramo que dibujás llega a 90° a otra línea'],
  tangente: ['Tangente', 'Donde el tramo que dibujás toca una curva sin cortarla'],
  centro: ['Centro', 'El centro de un arco, un círculo o una columna'],
};
const CLAVE = 'torre3d.imanes';
export const imanes: Record<Iman, boolean> = { extremo: true, medio: true, cruce: true, perpendicular: true, tangente: true, centro: true };
try { Object.assign(imanes, JSON.parse(localStorage.getItem(CLAVE) ?? '{}')); } catch { /* sin almacenamiento */ }
export const ponerImanes = (k: Iman, on: boolean) => { imanes[k] = on; try { localStorage.setItem(CLAVE, JSON.stringify(imanes)); } catch { /* sin almacenamiento */ } };

/** ¿se ofrece este punto? según cómo se llama («extremo de M2», «medio», «centro», «intersección», «el vértice 3»…) */
export function imanPrendido(rotulo: string): boolean {
  if (/^medio/.test(rotulo)) return imanes.medio;
  if (/^(centro|cuadrante)/.test(rotulo)) return imanes.centro;
  if (/^(cruce|intersecci)/.test(rotulo)) return imanes.cruce;
  return imanes.extremo;
}
