import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { encuentros } from './lineas3d';

/** los 12 triángulos de una caja */
function caja(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): THREE.Vector3[][] {
  const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).toNonIndexed(); g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  const p = g.getAttribute('position'), out: THREE.Vector3[][] = [];
  for (let i = 0; i < p.count; i += 3) out.push([0, 1, 2].map(k => new THREE.Vector3().fromBufferAttribute(p, i + k)));
  return out;
}
describe('líneas de encuentro entre piezas', () => {
  it('una losa atravesada por un muro da las cuatro líneas donde el muro sale de la losa (arriba y abajo, a los dos lados)', () => {
    const losa = caja(-5, 0, -5, 5, 0.2, 5), muro = caja(-0.15, -3, -2, 0.15, 3, 2);
    const ts = [...losa, ...muro];
    const ls = encuentros(ts, [{ ini: 0, fin: losa.length, capa: 'Losas' }, { ini: losa.length, fin: ts.length, capa: 'Muros' }]);
    // cada línea, de largo 4 (el ancho del muro), en y = 0 o y = 0,2, en x = ±0,15
    const largas = ls.filter(l => l.a.distanceTo(l.b) > 0.5);
    const claves = new Set(largas.map(l => `${(l.a.y + 0).toFixed(1).replace("-0.0", "0.0")}|${l.a.x.toFixed(2)}`));
    expect(claves).toEqual(new Set(['0.0|-0.15', '0.0|0.15', '0.2|-0.15', '0.2|0.15']));
    // cada una de las cuatro cubre los 4 m del muro (z de −2 a 2), sin huecos
    for (const k of claves) {
      const iv = ls.filter(l => `${(l.a.y + 0).toFixed(1).replace('-0.0', '0.0')}|${l.a.x.toFixed(2)}` === k).map(l => [Math.min(l.a.z, l.b.z), Math.max(l.a.z, l.b.z)]).sort((a, b) => a[0] - b[0]);
      let fin = -2; for (const [a, b] of iv) { expect(a).toBeLessThanOrEqual(fin + 1e-6); fin = Math.max(fin, b); }
      expect(fin).toBeCloseTo(2, 5);
    }
  });
  it('dos piezas que no se tocan no dan líneas; la fachada no cuenta', () => {
    const a = caja(0, 0, 0, 1, 1, 1), b = caja(3, 0, 0, 4, 1, 1);
    expect(encuentros([...a, ...b], [{ ini: 0, fin: 12, capa: 'Muros' }, { ini: 12, fin: 24, capa: 'Muros' }])).toHaveLength(0);
    const c = caja(0.5, 0.5, 0.5, 2, 2, 2);
    expect(encuentros([...a, ...c], [{ ini: 0, fin: 12, capa: 'Muros' }, { ini: 12, fin: 24, capa: 'Fachada' }])).toHaveLength(0);
  });
});
