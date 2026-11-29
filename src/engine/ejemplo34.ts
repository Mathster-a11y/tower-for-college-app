/**
 * Torre de 34 pisos (el ejemplo de la planilla): el proyecto que armaron Justo y Augusto sobre la planta del PDF,
 * guardado tal cual en ejemplo34.json (28/11, pedido del usuario: reemplaza a la planta que se armaba acá con las
 * medidas leídas del PDF). 34 pisos de 3,60 m más tres subsuelos, planta de unos 40 × 18,5 m con las esquinas
 * redondeadas, carpintería plana a 0,30 m de la losa y un loft de PB a la azotea.
 *
 * Es el único ejemplo que no tiene que cumplir CIRSOC (ver CLAUDE.md): abre con el método Planilla.
 */
import datos from './ejemplo34.json';
import type { Proyecto } from './modelo';

export function ejemploPlanta34(): Proyecto {
  // una copia nueva cada vez: el que lo abre lo puede editar sin tocar el ejemplo
  return structuredClone(datos) as unknown as Proyecto;
}
