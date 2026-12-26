/**
 * Recorrido por dentro de un piso (etapa «Vista 3D»): la cámara a la altura de los ojos (1,60 m sobre la losa), para ver
 * la torre como la ve quien la usa. Se mira arrastrando (mouse, lápiz o dedo) y se camina con las flechas o WASD, la
 * rueda o los botones sobre el 3D. No se atraviesan los muros ni las columnas, no se sale de la losa ni se cae por un
 * hueco (ascensor, pleno, escalera).
 *
 * Coordenadas de three: x = x de la planta, y = altura, z = −y de la planta.
 */
import * as THREE from 'three';
import { muroEn, huecoEn, presenteEn, rectangulos, type Proyecto } from '../engine/modelo';
import { plantaDeNivel, puntosSilueta } from '../engine/silueta';

export const ALTURA_OJOS = 1.6;
const MARGEN = 0.3;             // distancia mínima a un muro o al borde de la losa (m)

const dentro = (q: { x: number; y: number }, pol: { x: number; y: number }[]) => {
  let d = false;
  for (let i = 0, j = pol.length - 1; i < pol.length; j = i++) {
    const a = pol[i], b = pol[j];
    if ((a.y > q.y) !== (b.y > q.y) && q.x < ((b.x - a.x) * (q.y - a.y)) / (b.y - a.y) + a.x) d = !d;
  }
  return d;
};
const distSeg = (q: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }) => {
  const dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy, t = L > 0 ? Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / L)) : 0;
  return Math.hypot(q.x - a.x - t * dx, q.y - a.y - t * dy);
};

/** lo que hace falta para caminar por el piso del nivel i: la losa, los muros y los huecos de esa altura */
export function pisoParaCaminar(p: Proyecto, i: number) {
  const n = p.niveles[i], z = n.cota, dx = n.dx ?? 0, dy = n.dy ?? 0;
  const zTop = p.niveles[0]?.cota ?? 0, zFund = p.niveles[p.niveles.length - 1]?.cota ?? 0;
  const losa = puntosSilueta(plantaDeNivel(p, i).silueta, 8).map(q => ({ x: q.x + dx, y: q.y + dy }));
  // los muros a la altura de los ojos (un muro que nace en este piso o sigue de abajo)
  const muros = p.muros.filter(m => presenteEn(m, z + ALTURA_OJOS, zFund, zTop) || presenteEn(m, z, zFund, zTop)).flatMap(m => rectangulos(muroEn(m, z + ALTURA_OJOS))).map(r => ({ ...r, x: r.x + dx, y: r.y + dy }));
  const huecos = (p.huecosLosa ?? []).filter(h => huecoEn(h, z) && h.v.length >= 3).map(h => h.v.map(q => ({ x: q.x + dx, y: q.y + dy })));
  /** distancia al obstáculo más cercano (muro, hueco o borde de la losa); negativa si el punto no es pisable */
  const libre = (q: { x: number; y: number }): number => {
    if (!dentro(q, losa) || huecos.some(h => dentro(q, h))) return -1;
    let d = Infinity;
    for (let k = 0; k < losa.length; k++) d = Math.min(d, distSeg(q, losa[k], losa[(k + 1) % losa.length]));
    for (const r of muros) {
      const ex = Math.max(Math.abs(q.x - r.x) - r.ax / 2, 0), ey = Math.max(Math.abs(q.y - r.y) - r.ay / 2, 0);
      if (Math.abs(q.x - r.x) <= r.ax / 2 && Math.abs(q.y - r.y) <= r.ay / 2) return -1;
      d = Math.min(d, Math.hypot(ex, ey));
    }
    for (const h of huecos) for (let k = 0; k < h.length; k++) d = Math.min(d, distSeg(q, h[k], h[(k + 1) % h.length]));
    return d;
  };
  /** el punto pisable más despejado (en una grilla de 1 m): de ahí se arranca */
  const inicio = (): { x: number; y: number } => {
    const xs = losa.map(q => q.x), ys = losa.map(q => q.y);
    let mejor = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 }, dm = -Infinity;
    const paso = Math.max(0.5, Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) / 60);
    for (let x = Math.min(...xs); x <= Math.max(...xs); x += paso) for (let y = Math.min(...ys); y <= Math.max(...ys); y += paso) {
      const d = libre({ x, y });
      // entre los despejados, cerca del centro (no en un rincón)
      const v = Math.min(d, 4) - 0.02 * Math.hypot(x - mejor.x, y - mejor.y);
      if (d > MARGEN && v > dm) { dm = v; mejor = { x, y }; }
    }
    return mejor;
  };
  return { z, losa, libre, inicio };
}

/** quien camina: dónde está y hacia dónde mira; mueve la cámara y no deja atravesar lo que no se puede */
export class Caminante {
  x = 0; y = 0; z = 0;
  /** hacia dónde mira: giro en planta (rad, 0 = +y de la planta, hacia el viento A) y cabeceo (rad, + arriba) */
  rumbo = 0; cabeceo = 0;
  private piso: ReturnType<typeof pisoParaCaminar> | null = null;
  private i = 0;
  entrar(p: Proyecto, i: number) {
    this.i = i;
    this.piso = pisoParaCaminar(p, i);
    const q = this.piso.inicio();
    this.x = q.x; this.y = q.y; this.z = this.piso.z; this.cabeceo = 0;
  }
  /** el proyecto cambió (se movió un muro, se agregó un ascensor): se rehace el piso; si donde estaba ya no se puede
   *  estar (quedó adentro de un muro), vuelve al punto de partida */
  refrescar(p: Proyecto) {
    if (this.i >= p.niveles.length) this.i = p.niveles.length - 1;
    this.piso = pisoParaCaminar(p, this.i);
    this.z = this.piso.z;
    if (!(this.piso.libre({ x: this.x, y: this.y }) > MARGEN)) { const q = this.piso.inicio(); this.x = q.x; this.y = q.y; }
  }
  /** avanza «adelante» m hacia donde mira y «costado» m a la derecha, si no choca (prueba también cada eje solo: se desliza por las paredes) */
  mover(adelante: number, costado: number) {
    if (!this.piso) return;
    const fx = Math.sin(this.rumbo), fy = Math.cos(this.rumbo), dx = fx * adelante + fy * costado, dy = fy * adelante - fx * costado;
    const ok = (x: number, y: number) => this.piso!.libre({ x, y }) > MARGEN;
    if (ok(this.x + dx, this.y + dy)) { this.x += dx; this.y += dy; }
    else if (ok(this.x + dx, this.y)) this.x += dx;
    else if (ok(this.x, this.y + dy)) this.y += dy;
  }
  girar(rumbo: number, cabeceo = 0) {
    this.rumbo += rumbo;
    this.cabeceo = Math.max(-1.3, Math.min(1.3, this.cabeceo + cabeceo));
  }
  /** pone la cámara en los ojos de quien camina (con el corrimiento del nivel en una torre inclinada) */
  aplicar(cam: THREE.PerspectiveCamera) {
    const ojo = new THREE.Vector3(this.x, this.z + ALTURA_OJOS, -this.y);
    const mira = new THREE.Vector3(Math.sin(this.rumbo) * Math.cos(this.cabeceo), Math.sin(this.cabeceo), -Math.cos(this.rumbo) * Math.cos(this.cabeceo));
    cam.position.copy(ojo); cam.up.set(0, 1, 0); cam.lookAt(ojo.clone().add(mira));
  }
}
