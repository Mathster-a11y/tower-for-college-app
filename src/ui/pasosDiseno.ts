/**
 * Los siete pasos de Diseño, en el orden de la cátedra (pedido del usuario, 26/12): una sola secuencia para el panel y para
 * las pestañas de la planta. Los datos del proyecto y la tabla de niveles van en «Pisos», el perfil en «Forma en altura»,
 * los muros y las piezas en «Estructura».
 */
import { estado } from './estado';

export type IdPaso = 'pisos' | 'losa' | 'forma' | 'carp' | 'estructura' | 'entrepiso' | 'verificar';
export const PASOS_DISENO: { id: IdPaso; nombre: string; que: string }[] = [
  { id: 'pisos', nombre: 'Pisos', que: 'Los datos del sitio, cuántos pisos tiene la torre y qué altura tiene cada uno.' },
  { id: 'losa', nombre: 'Losa', que: 'Dibujá el borde de la planta. Después le podés sumar balcones, retiros, huecos y barandas.' },
  { id: 'forma', nombre: 'Forma en altura', que: '¿La torre cambia al subir? Si es recta, seguí de largo; si no, dibujá su perfil o un loft entre dos losas.' },
  { id: 'carp', nombre: 'Carpintería', que: 'El contorno al que le pega el viento: por piso, como una envolvente o dibujado a mano.' },
  { id: 'estructura', nombre: 'Estructura', que: 'Poné los tabiques, los núcleos y las columnas. Los que trabajan juntos se eligen y se unen en una pieza.' },
  { id: 'entrepiso', nombre: 'Entrepiso', que: 'Lo que sostiene cada losa: su tipo y su espesor, las vigas, los ábacos y los capiteles. Si no lleva, seguí de largo.' },
  { id: 'verificar', nombre: 'Verificar', que: 'Los avisos de diseño y la J de la planta, antes de pasar al viento.' },
];
export const NOMBRES_PASOS = PASOS_DISENO.map(p => p.nombre);
/** los cinco subpasos de antes (enlaces viejos y lo guardado en el navegador) */
const VIEJOS: Record<string, IdPaso> = { Proyecto: 'pisos', Niveles: 'pisos', Perfil: 'forma', Muros: 'estructura', Piezas: 'estructura' };

/** el paso a la vista; sin ninguno elegido, el que corresponde al proyecto: con muros, Estructura; en blanco, Pisos */
export function pasoDiseno(): IdPaso {
  const s = estado.sub.diseno ?? '';
  return PASOS_DISENO.find(p => p.nombre === s)?.id ?? VIEJOS[s] ?? (estado.proyecto.muros.length ? 'estructura' : estado.proyecto.niveles.length >= 3 ? 'losa' : 'pisos');
}
export const nombrePaso = (id: IdPaso) => PASOS_DISENO.find(p => p.id === id)!.nombre;

/** qué se ve en el centro en los pasos que tienen dos dibujos: la planta, o el corte (Pisos) y los alzados (Forma en altura) */
export type VistaPaso = 'planta' | 'corte' | 'alzados';
const elegida: Partial<Record<IdPaso, VistaPaso>> = {};
export const otraVista = (id: IdPaso): VistaPaso | null => (id === 'pisos' ? 'corte' : id === 'forma' ? 'alzados' : null);
export const vistaPaso = (id = pasoDiseno()): VistaPaso => elegida[id] ?? otraVista(id) ?? 'planta';
export function ponerVistaPaso(v: VistaPaso, id = pasoDiseno()) { if (vistaPaso(id) === v) return; elegida[id] = v; estado.avisarPanel(); }
export function irPaso(id: IdPaso) { estado.sub.diseno = nombrePaso(id); estado.avisarPanel(); }
