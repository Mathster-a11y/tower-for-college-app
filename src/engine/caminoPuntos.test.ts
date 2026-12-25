import { describe, expect, it } from 'vitest';
import { agregarEn, cerrarEnEspejo, ladoCercano, ladosEnPuntos, puntosDesde, moverManija, moverPunto, sacarPunto, soltarLados, trazarPuntos, type PuntoCamino } from './caminoPuntos';
import { circulo, elipse, suavizarAnillo } from './contorno';
import { puntosSilueta, areaSilueta, type Vertice } from './silueta';

type P = { x: number; y: number };
const seg = (q: P, a: P, b: P) => { const dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / L)) : 0; return Math.hypot(q.x - a.x - t * dx, q.y - a.y - t * dy); };
const lejos = (A: P[], B: P[]) => Math.max(...A.map(q => Math.min(...B.map((b, i) => seg(q, b, B[(i + 1) % B.length])))));
const desvio = (a: Vertice[], b: Vertice[]) => { const A = a.map((_, i) => ladosEnPuntos(a, true)[i]).flat(), B = ladosEnPuntos(b, true).flat(); return Math.max(lejos(A, B), lejos(B, A)); };
// la planta de prueba del informe: base recta con dos vértices y borde ondulado
const PLANTA: Vertice[] = [{ x: -11, y: -6 }, { x: 11, y: -6, c1: { x: 14.5, y: -1 }, c2: { x: 12, y: 6.5 } }, { x: 6.5, y: 6.2, c1: { x: 2.5, y: 6 }, c2: { x: 1.5, y: 2.6 } }, { x: -2, y: 3.2, c1: { x: -5, y: 3.7 }, c2: { x: -6, y: 8.2 } }, { x: -9.5, y: 6.8, c1: { x: -13.5, y: 5.2 }, c2: { x: -13, y: -1.5 } }];
const MARCAS: PuntoCamino[] = [{ x: -11, y: -6, v: true }, { x: 11, y: -6, v: true }, { x: 12.6, y: -0.27 }, { x: 10.35, y: 4.84 }, { x: 6.5, y: 6.2 }, { x: 2.06, y: 4.4 }, { x: -2, y: 3.2 }, { x: -5.56, y: 5.71 }, { x: -9.5, y: 6.8 }, { x: -12.44, y: 2.21 }];

describe('camino por puntos', () => {
  it('pasa por todos los puntos, con la base recta y los dos vértices', () => {
    const { v } = trazarPuntos(MARCAS, { cerrado: true });
    MARCAS.forEach((q, i) => { expect(v[i].x).toBeCloseTo(q.x, 3); expect(v[i].y).toBeCloseTo(q.y, 3); });
    expect(v[0].c1).toBeUndefined(); expect(v[0].b).toBeUndefined();
    expect(v.slice(1).every(q => q.c1)).toBe(true);
  });
  it('se acerca a la planta más que «Suavizar» y mejora agregando puntos donde más se aparta', () => {
    const d0 = desvio(trazarPuntos(MARCAS, { cerrado: true }).v, PLANTA);
    expect(d0).toBeLessThan(0.55);
    expect(d0).toBeLessThan(0.6 * desvio(suavizarAnillo(MARCAS), PLANTA));
    let ps = MARCAS, d = d0;
    const real = ladosEnPuntos(PLANTA, true).flat();
    for (let k = 0; k < 6; k++) {
      const v = trazarPuntos(ps, { cerrado: true }).v, pol = ladosEnPuntos(v, true).flat();
      const peor = real.map(q => ({ q, e: Math.min(...pol.map((b, i) => seg(q, b, pol[(i + 1) % pol.length]))) })).sort((a, b) => b.e - a.e)[0].q;
      ps = agregarEn(ps, ladoCercano(v, true, peor)!.i, { x: peor.x, y: peor.y });
    }
    d = desvio(trazarPuntos(ps, { cerrado: true }).v, PLANTA);
    expect(d).toBeLessThan(0.15);
  });
  it('mover un punto no cambia los lados lejanos', () => {
    const a = trazarPuntos(MARCAS, { cerrado: true }).v, ps = MARCAS.map(q => ({ ...q })); ps[6].y -= 1;
    const b = trazarPuntos(ps, { cerrado: true }).v;
    expect(b[1]).toEqual(a[1]); expect(b[9]).toEqual(a[9]); expect(b[2]).toEqual(a[2]); expect(b[6]).not.toEqual(a[6]);
  });
  it('un punto entre dos vértices da el arco exacto que pasa por los tres', () => {
    const { v, arcos } = trazarPuntos([{ x: -5, y: 0, v: true }, { x: 0, y: 5 }, { x: 5, y: 0, v: true }], { cerrado: true });
    expect(arcos).toHaveLength(1); expect(arcos[0].R).toBeCloseTo(5, 6);
    expect(Math.abs(v[0].b!)).toBeCloseTo(Math.tan(Math.PI / 8), 5);
    expect(areaSilueta(v)).toBeCloseTo((Math.PI * 25) / 2, 0);
    puntosSilueta(v, 2).filter(q => q.y > 0.01).forEach(q => expect(Math.hypot(q.x, q.y)).toBeCloseTo(5, 2));
  });
  it('seis puntos marcados a pulso sobre un círculo dan el círculo; sin «arcos», Bézier', () => {
    const ruido = [0.02, -0.03, 0.01, 0.03, -0.02, 0];
    const ps = ruido.map((e, k) => ({ x: (8 + e) * Math.cos((k * Math.PI) / 3), y: (8 + e) * Math.sin((k * Math.PI) / 3) }));
    const r = trazarPuntos(ps, { cerrado: true });
    expect(r.arcos[0].R).toBeCloseTo(8, 1); expect(r.v.every(q => q.b)).toBe(true);
    expect(trazarPuntos(ps, { cerrado: true, arcos: false }).v.every(q => q.c1)).toBe(true);
    // en el otro sentido también
    expect(trazarPuntos([...ps].reverse(), { cerrado: true }).v.every(q => q.b! < 0)).toBe(true);
  });
  it('un lado recto entra tangente a la curva (estadio)', () => {
    const ps: PuntoCamino[] = [{ x: -5, y: -3, recto: true }, { x: 5, y: -3 }, { x: 8, y: 0 }, { x: 5, y: 3, recto: true }, { x: -5, y: 3 }, { x: -8, y: 0 }];
    const { v } = trazarPuntos(ps, { cerrado: true });
    expect(v[0].c1).toBeUndefined(); expect(v[1].c1!.y).toBeCloseTo(-3, 6); expect(v[1].c1!.x).toBeGreaterThan(5); expect(v[2].c2!.y).toBeCloseTo(3, 6);
  });
  it('abrir un contorno hecho y trazarlo de nuevo no lo cambia', () => {
    for (const v of [PLANTA, circulo(1, 2, 6), elipse(0, 0, 9, 5), suavizarAnillo([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 8, y: 7 }, { x: 1, y: 5 }]), [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 6, b: 0.4 }, { x: 0, y: 6 }] as Vertice[]]) {
      const ps = puntosDesde(v, true);
      expect(desvio(trazarPuntos(ps, { cerrado: true }).v, v)).toBeLessThan(0.02);
    }
    expect(puntosDesde(PLANTA, true).map(q => !!q.v)).toEqual([true, true, false, false, false]);
    expect(puntosDesde(circulo(0, 0, 5), true).some(q => q.v || q.f)).toBe(false);
  });
  it('soltar un punto de un contorno traído solo rehace sus dos lados', () => {
    const ps = puntosDesde(PLANTA, true), a = trazarPuntos(ps, { cerrado: true }).v;
    ps[3].y -= 0.5; soltarLados(ps, 3, true);
    const b = trazarPuntos(ps, { cerrado: true }).v;
    expect(b[1]).toEqual(a[1]); expect(b[4]).toEqual(a[4]); expect(b[3].y).toBeCloseTo(2.7, 6);
  });
  it('una manija gira con la otra en un punto de curva y queda al mover el punto', () => {
    const a = trazarPuntos(MARCAS, { cerrado: true }).v, q = { x: a[6].c1!.x, y: a[6].c1!.y - 1 };
    const ps = moverManija(MARCAS, 6, 'c1', q, true), v = trazarPuntos(ps, { cerrado: true }).v, P0 = v[6], c2 = v[5].c2!;
    expect(v[6].c1).toMatchObject({ x: +q.x.toFixed(4), y: +q.y.toFixed(4) });
    expect((P0.x - c2.x) * (q.y - P0.y) - (P0.y - c2.y) * (q.x - P0.x)).toBeCloseTo(0, 2);
    expect(v[8]).toEqual(a[8]);
    const w = trazarPuntos(moverPunto(ps, 6, { x: P0.x + 1, y: P0.y }, true), { cerrado: true }).v;
    expect(w[6].c1!.x - w[6].x).toBeCloseTo(v[6].c1!.x - v[6].x, 3);
    // en un vértice la otra no se mueve
    const e = trazarPuntos(moverManija(MARCAS, 0, 'c2', { x: -12, y: -8 }, true), { cerrado: true }).v;
    expect(e[9].c2).toMatchObject({ x: -12, y: -8 }); expect(e[0].c1).toBeUndefined();
  });
  it('sacar un punto y cerrar en espejo', () => {
    expect(sacarPunto(MARCAS, 3, true)).toHaveLength(9);
    const media: PuntoCamino[] = [{ x: 0, y: -4, v: true }, { x: 6, y: -4, v: true }, { x: 7, y: 1 }, { x: 0, y: 5 }];
    const e = cerrarEnEspejo(media) as PuntoCamino[];
    expect(e).toHaveLength(6); expect(e[4]).toMatchObject({ x: -7, y: 1 }); expect(e[5]).toMatchObject({ x: -6, y: -4, v: true });
    const { v } = trazarPuntos(e, { cerrado: true });
    expect(areaSilueta(v)).toBeGreaterThan(80);
    expect(v[3].c1!.y).toBeCloseTo(v[2].c2!.y, 6);          // arriba, suave y simétrico
    expect(cerrarEnEspejo(media.slice(0, 2))).toHaveProperty('error');
  });
  it('un camino abierto y los casos mínimos', () => {
    expect(trazarPuntos([{ x: 0, y: 0 }], { cerrado: true }).v).toHaveLength(1);
    const r = trazarPuntos([{ x: 0, y: 0 }, { x: 4, y: 0 }], { cerrado: true }); expect(r.v).toEqual([{ x: 0, y: 0 }, { x: 4, y: 0 }]);
    const o = trazarPuntos([{ x: 0, y: 0 }, { x: 3, y: 2 }, { x: 6, y: -2 }, { x: 9, y: 0 }], { cerrado: false }).v;
    expect(o.slice(0, 3).every(q => q.c1)).toBe(true); expect(o[3].c1).toBeUndefined();
  });
});
