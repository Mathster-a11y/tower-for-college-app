/**
 * Anillo de unión (pedido del usuario, 25/12): al dibujar un muro, si el cursor queda quieto sobre un nodo de otro muro,
 * un anillo se completa alrededor del nodo en sentido horario. Completo, el punto queda tomado: el cursor puede
 * temblar un poco sin soltarlo y el muro termina exacto en ese nodo. No obliga a esperar: tocar antes también se pega.
 *
 * Acá está solo el estado (sin dibujo ni relojes propios): el tiempo entra como dato, en milisegundos.
 */
type P = { x: number; y: number };
export interface NodoUnion { p: P; /** muro del nodo */ id: string; /** «extremo de M3» */ rotulo: string }

/** quieto este tiempo sobre el nodo antes de que aparezca el anillo (pasar de largo no lo prende) */
export const ESPERA_ANILLO = 180;
/** lo que tarda en cerrarse */
export const GIRO_ANILLO = 620;
/** cuánto más lejos que el imán hay que irse para soltar un nodo tomado */
export const RETENER = 2;

export class AnilloUnion {
  nodo: NodoUnion | null = null;
  private desde = 0;
  /** el cursor apunta a este nodo (o a ninguno); devuelve si cambió */
  apuntar(n: NodoUnion | null, t: number): boolean {
    if (n && this.nodo && n.id === this.nodo.id && Math.hypot(n.p.x - this.nodo.p.x, n.p.y - this.nodo.p.y) < 1e-6) return false;
    if (!n && !this.nodo) return false;
    this.nodo = n; this.desde = t;
    return true;
  }
  /** 0: todavía no se ve · entre 0 y 1: cerrándose · 1: tomado */
  avance(t: number): number { return this.nodo ? Math.max(0, Math.min(1, (t - this.desde - ESPERA_ANILLO) / GIRO_ANILLO)) : 0; }
  /** milisegundos desde que empezó a verse (negativo: todavía espera) */
  transcurrido(t: number): number { return t - this.desde - ESPERA_ANILLO; }
  /** el nodo tomado, si el cursor sigue cerca (con más margen que el imán, para que no se suelte por el pulso) */
  tomado(q: P, tol: number, t: number): NodoUnion | null {
    return this.nodo && this.avance(t) >= 1 && Math.hypot(q.x - this.nodo.p.x, q.y - this.nodo.p.y) <= tol * RETENER ? this.nodo : null;
  }
}

/** ¿un muro ortogonal desde «a» llega de verdad al nodo «n»? (si no está alineado, termina enfrente, no en el nodo) */
export const llegaEnOrto = (a: P, n: P, tol = 0.005): boolean => Math.min(Math.abs(n.x - a.x), Math.abs(n.y - a.y)) <= tol;
