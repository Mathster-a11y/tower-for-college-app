import { describe, expect, it } from 'vitest';
import { torresPrueba } from './torresPrueba';
import { bandasFachada, tramosCarpinteria } from './carpinteria';

describe('carpintería en los retiros', () => {
  it('P5 escalonada: en el piso del retiro el vidrio va vertical, en el borde de la losa más chica', () => {
    const p = torresPrueba()[4];
    const b = bandasFachada(p).find(x => x.z0 > 30 && x.z0 < 33)!;
    expect(b.a.length).toBe(b.b.length);
    b.a.forEach((q, i) => { expect(q.x).toBeCloseTo(b.b[i].x, 6); expect(q.y).toBeCloseTo(b.b[i].y, 6); });
    // la de la losa de arriba (más chica): x hasta ±12 y no ±14
    expect(Math.max(...b.a.map(q => Math.abs(q.x)))).toBeLessThan(13.5);
  });
  it('con «inclinada» el vidrio vuelve a ir de una losa a la otra', () => {
    const p = torresPrueba()[4];
    p.carpinteriaTramos = tramosCarpinteria(p).map(t => ({ ...t, enRetiros: 'inclinada' as const }));
    if (!p.carpinteriaTramos.length) p.carpinteriaTramos = [{ desde: -100, modo: 'continua', enRetiros: 'inclinada' }];
    const b = bandasFachada(p).find(x => x.z0 > 30 && x.z0 < 33)!;
    const dx = Math.max(...b.a.map((q, i) => Math.hypot(q.x - b.b[i].x, q.y - b.b[i].y)));
    expect(dx).toBeGreaterThan(1);
  });
});
