import { describe, expect, it } from 'vitest';
import { aPlanilla } from '../src/engine/mapping';
import { areaMuro, cambiosDeEspesor, ejemploGuia, entraEnCalculo, muroEn, tipoDe, type Muro, type Proyecto } from '../src/engine/modelo';
import { actualizarGiro, apoyoEntre, motivoSinGiro, piezasEnteras, ponerGiro, resumenGiro, saltosDe } from '../src/engine/giraLosa';
import { aplicarPerfil } from '../src/engine/perfil_torre';
import { avisosDiseno, adentro } from '../src/engine/avisos';
import { areasInfluencia } from '../src/engine/areas';
import { enPlanta } from '../src/engine/perfil';
import { plantaDeNivel, puntosSilueta, rectangulo } from '../src/engine/silueta';
import { leerProyecto } from '../src/engine/lector';
import { vigaDesdeNivel, vigasEn } from '../src/engine/entrepiso';
import { Q_CARGADO, PE_HORMIGON } from '../src/engine/flexocompresion';
import { proyectoDesdeTablas, tablasProyecto } from '../src/xlsx/proyectoTablas';

const base = (id: string, o: Partial<Muro>): Muro => ({ id, dir: 'X', x: 0, y: 0, largo: 0.8, espesor: 0.8, llega: true, areaInf: 60, piezaA: id, pegadoA: '', piezaB: `${id}B`, pegadoB: '', ...o });
/** 30 pisos de 3,5 m, losa de 24 × 24 que gira 36° (1,2° por piso), núcleo redondo en el centro y columnas en las esquinas y los medios */
export function torreGira(giro = 36): Proyecto {
  const p = ejemploGuia(), n = 30;
  p.niveles = Array.from({ length: n + 1 }, (_, k) => ({ nombre: k === n ? 'PB' : `${n - k}º`, cota: 3.5 * (n - k), B: 24, L: 24 }));
  p.niveles[n].silueta = rectangulo(24, 24);
  p.niveles.push({ nombre: 'SS', cota: -3.5, B: 24, L: 24 });
  p.huecosLosa = []; p.guias = []; delete p.areasAuto;
  p.perfilTorre = { puntos: [{ h: 0, fx: 1 }, { h: 1, fx: 1 }], giro };
  p.muros = [base('N1', { tipo: 'tubo-circ', largo: 10, espesor: 0.4, areaInf: 250 }),
    ...([[10, 10], [-10, 10], [-10, -10], [10, -10]] as const).map(([x, y], i) => base(`C${i + 1}`, { x, y })),
    base('R1', { x: 0, y: -11, largo: 1.2, espesor: 0.4 }), base('O1', { x: 11, y: 0, tipo: 'tubo-circ', largo: 0.8, espesor: 0.4 })];
  aplicarPerfil(p); return p;
}
const COLS = ['C1', 'C2', 'C3', 'C4', 'R1', 'O1'];
const giran = (p: Proyecto) => { const r = ponerGiro(p, COLS, true); if ('error' in r) throw new Error(r.error); return r; };
const m = (p: Proyecto, id: string) => p.muros.find(x => x.id === id)!;

describe('la estructura que gira con la losa', () => {
  it('en cada piso la columna está en el mismo lugar de la losa, con su misma sección girada', () => {
    const p = torreGira(); giran(p);
    p.niveles.slice(0, 31).forEach((n, i) => {
      const a = ((36 * n.cota) / 105) * (Math.PI / 180), c1 = muroEn(m(p, 'C1'), n.cota + 1);
      expect(Math.hypot(c1.x - (10 * Math.cos(a) - 10 * Math.sin(a)), c1.y - (10 * Math.sin(a) + 10 * Math.cos(a)))).toBeLessThan(1e-4);
      expect(areaMuro(c1)).toBeCloseTo(0.64, 3);
      const pol = puntosSilueta(plantaDeNivel(p, i).silueta, 6);
      COLS.map(id => muroEn(m(p, id), n.cota)).forEach(q => (tipoDe(q) === 'perfil' ? enPlanta(q).v : [q]).forEach(v => expect(adentro(v, pol)).toBe(true)));
    });
    // en planta baja y en el subsuelo, donde se dibujó, y el mismo objeto
    expect(muroEn(m(p, 'C1'), 0)).toBe(m(p, 'C1')); expect(muroEn(m(p, 'C1'), -2)).toBe(m(p, 'C1'));
    expect(tipoDe(muroEn(m(p, 'O1'), 50))).toBe('tubo-circ'); expect(cambiosDeEspesor(m(p, 'C1'), 0, 105)).toHaveLength(29);
    expect(muroEn(muroEn(m(p, 'C1'), 50), 50).x).toBe(muroEn(m(p, 'C1'), 50).x);   // no gira dos veces
  });
  it('a 90° justos un tabique sigue siendo un tabique, en la otra dirección; con puertas, las conserva en diagonal', () => {
    const p = torreGira(90); m(p, 'R1').aberturas = [{ s: 0, ancho: 0.4, desde: 0, alto: 2 }]; giran(p);
    const c = muroEn({ ...m(p, 'R1'), aberturas: null }, 105); expect([tipoDe(c), c.dir, +c.x.toFixed(3), +c.y.toFixed(3)]).toEqual(['tabique', 'Y', 11, 0]);
    const d = muroEn(m(p, 'R1'), 52.5); expect(tipoDe(d)).toBe('perfil'); expect(d.aberturas).toHaveLength(1); expect(d.receta!.v).toHaveLength(2);
  });
  it('lo que gira sale del cálculo del viento y al dejarlo fijo vuelve idéntico', () => {
    const p = torreGira(), antes = JSON.stringify(p.muros), sj = (q: Proyecto) => JSON.stringify(aPlanilla(q).piezas.map(x => [x.nombre, x.dir, x.fila]));
    const j0 = sj(p); giran(p);
    const zs = [-3.5, 105] as const; expect(entraEnCalculo(m(p, 'C1'), ...zs)).toBe(false); expect(entraEnCalculo(m(p, 'N1'), ...zs)).toBe(true);
    expect([...new Set(aPlanilla(p).piezas.map(x => x.nombre))]).toEqual(['N1', 'N1B']);
    ponerGiro(p, COLS, false); expect(JSON.stringify(p.muros)).toBe(antes); expect(sj(p)).toBe(j0);
  });
  it('una pieza gira entera, y algo tiene que quedar fijo para el viento', () => {
    const p = torreGira(); m(p, 'C2').piezaA = 'C1';
    expect(piezasEnteras(p, ['C1'])).toEqual(['C1', 'C2']);
    const r = ponerGiro(p, ['C1'], true); expect('sumados' in r && r.sumados).toEqual(['C2']);
    const t = ponerGiro(torreGira(), [...COLS, 'N1'], true); expect('error' in t && t.error).toMatch(/nada fijo/);
  });
  it('sin giro en la torre lo dice, y si se saca el giro la columna vuelve a estar a plomo y en el cálculo', () => {
    const q = torreGira(0); expect(motivoSinGiro(q)).toMatch(/Retorcida/); expect('error' in ponerGiro(q, ['C1'], true)).toBe(true);
    const p = torreGira(); giran(p); p.perfilTorre!.giro = 0; actualizarGiro(p);
    expect(m(p, 'C1').gira).toBeTruthy(); expect(entraEnCalculo(m(p, 'C1'), -3.5, 105)).toBe(true); expect(muroEn(m(p, 'C1'), 50)).toBe(m(p, 'C1'));
    p.perfilTorre!.aplica = 'medidas'; p.perfilTorre!.giro = 30; expect(motivoSinGiro(p)).toMatch(/medidas de la planilla/);
  });
  it('el salto es la cuerda r·Δθ, y el apoyo baja cuando se acerca al ancho de la columna', () => {
    const p = torreGira(); giran(p);
    const s = saltosDe(p, m(p, 'C1')), dt = (1.2 * Math.PI) / 180; expect(s).toHaveLength(29);
    s.forEach(q => { expect(q.d).toBeCloseTo(2 * Math.hypot(10, 10) * Math.sin(dt / 2), 4); expect(q.apoyo).toBeGreaterThan(0.53); expect(q.apoyo).toBeLessThan(0.66); });
    const g = resumenGiro(p)!; expect(g.porPiso).toBeCloseTo(1.2, 3); expect(g.total).toBeCloseTo(36, 3); expect(g.muros).toHaveLength(6);
    const c = base('a', {}); expect(apoyoEntre(c, c)).toBeCloseTo(1, 6); expect(apoyoEntre(c, { ...c, x: 0.4 })).toBeCloseTo(0.5, 6); expect(apoyoEntre(c, { ...c, x: 2 })).toBe(0);
  });
  it('el empuje sobre el núcleo es Σ N·r²·Δθ/h, con N de la primera losa', () => {
    const p = torreGira(); giran(p);
    const dt = (1.2 * Math.PI) / 180, h = 3.5, N = (A: number) => Q_CARGADO * 60 * 29 + A * PE_HORMIGON * (105 - h);
    const esperado = 4 * N(0.64) * 200 * Math.sin(dt) / h + (N(0.48) + N((Math.PI * 0.64) / 4)) * 121 * Math.sin(dt) / h, g = resumenGiro(p)!;
    expect(g.T / esperado).toBeCloseTo(1, 2); expect(g.zT).toBeCloseTo(3.5, 6);
    // al revés, tuerce para el otro lado
    const q = torreGira(-36); giran(q); expect(resumenGiro(q)!.T).toBeCloseTo(-g.T, 3);
  });
  it('los avisos ya no dicen que sale de la losa, y las áreas de influencia la siguen', () => {
    const fuera = (p: Proyecto) => avisosDiseno(p).filter(a => a.tipo === 'fuera-losa').flatMap(a => a.muros ?? []);
    const p = torreGira(90); expect(fuera(p)).toContain('C1'); giran(p); expect(fuera(p)).not.toContain('C1');
    const a = areasInfluencia(p, 5).area, b = areasInfluencia(p, 29).area; expect(a.C1 / b.C1).toBeGreaterThan(0.9); expect(a.C1 / b.C1).toBeLessThan(1.1);
  });
  it('avisa cuando la columna de arriba casi no pisa la de abajo', () => {
    const av = (p: Proyecto) => avisosDiseno(p).filter(a => a.tipo === 'gira-sin-apoyo');
    const p = torreGira(); giran(p); expect(av(p)).toHaveLength(0);
    const q = torreGira(180); giran(q); const [a] = av(q); expect(a.texto).toMatch(/1,48 m por piso y la de arriba no pisa la de abajo/); expect(a.muros).toContain('C1');
  });
  it('una viga dibujada mirando un piso de arriba se guarda en su primer nivel, y vuelve a verse donde se dibujó', () => {
    const p = torreGira(); giran(p); const c1 = muroEn(m(p, 'C1'), 52.5), c4 = muroEn(m(p, 'C4'), 52.5);
    const v = vigaDesdeNivel(p, { id: 'v1', a: { x: c1.x, y: c1.y }, b: { x: c4.x, y: c4.y }, tipo: 'descolgada' as const, ancho: 0.2, alto: 0.6 }, 52.5);
    expect([v.a.x, v.a.y, v.b.x, v.b.y].map(q => +q.toFixed(3))).toEqual([10, 10, 10, -10]);
    p.entrepiso = { vigas: [v] }; const [w] = vigasEn(p, 52.5); expect(Math.hypot(w.a.x - c1.x, w.a.y - c1.y)).toBeLessThan(1e-4);
  });
  it('las vigas de borde y las que apoyan en columnas que giran siguen a la losa; la punta en el núcleo queda', () => {
    const p = torreGira(); giran(p);
    const v = (id: string, a: [number, number], b: [number, number]) => ({ id, a: { x: a[0], y: a[1] }, b: { x: b[0], y: b[1] }, tipo: 'descolgada' as const, ancho: 0.2, alto: 0.6, zDesde: 3.5 });
    p.entrepiso = { vigas: [v('v1', [12, 12], [-12, 12]), v('v2', [4.9, 0], [11, 0])] };
    // (la 1 está sobre el borde de la losa del 1º, apenas girada: 1,2°)
    const [a1] = vigasEn(p, 3.5), [b1, b2] = vigasEn(p, 52.5); expect(a1.a).toEqual({ x: 12, y: 12 });
    expect(Math.hypot(b1.a.x, b1.a.y)).toBeCloseTo(Math.hypot(12, 12), 3); expect(Math.atan2(b1.a.y, b1.a.x) * 180 / Math.PI).toBeCloseTo(45 + 18 - 1.2, 2);
    expect(b2.a).toEqual({ x: 4.9, y: 0 }); expect(Math.atan2(b2.b.y, b2.b.x) * 180 / Math.PI).toBeCloseTo(16.8, 2);
  });
  it('va y vuelve por el JSON y por las tablas del Excel', () => {
    const p = torreGira(); giran(p);
    const l = leerProyecto(JSON.stringify(p)); if (!l.ok) throw new Error(l.errores.join()); expect(m(l.proyecto, 'C1').gira).toEqual(m(p, 'C1').gira);
    const t = tablasProyecto(p).find(x => x.nombre === 'T3D Muros')!.filas, k = t[0].indexOf('Gira con la losa'); expect(k).toBe(34); expect(t.filter(f => f[k] === 'sí')).toHaveLength(6);
    const r = leerProyecto(proyectoDesdeTablas(tablasProyecto(p) as never, ejemploGuia())!.proyecto); if (!r.ok) throw new Error(r.errores.join());
    expect(m(r.proyecto, 'C1').gira).toEqual(m(p, 'C1').gira); expect(m(r.proyecto, 'N1').gira).toBeUndefined();
    const malo = JSON.parse(JSON.stringify(p)); malo.muros[1].gira = 'quizás'; expect(leerProyecto(malo).ok).toBe(false);
  });
});
