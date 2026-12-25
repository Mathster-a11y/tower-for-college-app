import { describe, expect, it } from 'vitest';
import { atar, mantenerTangencias, renombrarMuroTangencias, soltar, sigueA, tangenciasRotas, textoSeguidas, type CondTangencia, type PiezaTangente } from './seguirTangencias';
import { caminoDe, curvasDePlanta, direccionTramo, masCercano, resolver, tramosDeContorno, type Condicion, type Solucion } from './tangencias';
import { curvaEntre, partir, mover, verticesDe } from './curvaLibre';
import { muroSobreCamino } from './colocar';
import { rectaPorDosPuntos } from './guias';
import { circulo } from './contorno';
import { ejemploGuia, type Proyecto } from './modelo';
import type { Punto, Vertice } from './silueta';

const copia = (p: Proyecto) => structuredClone(p);
const curva = (p: Proyecto, id: string) => curvasDePlanta(p, 0).find(c => c.id.startsWith(id))!;
/** dos círculos guía lejos de todo: L1 (40; 0) r 3 y L2 (52; 4) r 2 */
const base = () => { const p = ejemploGuia(); p.guias = [{ id: 'L1', t: 'circulo', c: { x: 40, y: 0 }, r: 3 }, { id: 'L2', t: 'circulo', c: { x: 52, y: 4 }, r: 2 }]; return p; };
const ponerCamino = (p: Proyecto, id: string, s: Solucion, cs: CondTangencia[], que: 'recta' | 'circulo', entero = false) => { const f = caminoDe(s, entero ? 'entero' : 'entre')!; (p.caminos ??= []).push({ id, nombre: id, ...f }); return atar(p, 0, { t: 'camino', id }, que, cs, s.fuera); };
const guia = (p: Proyecto, id: string) => p.guias!.find(g => g.id === id) as Extract<NonNullable<Proyecto['guias']>[number], { t: 'circulo' }>;
/** distancia con signo del centro a la recta por los dos puntos */
const lado = (v: { x: number; y: number }[], c: Punto) => { const dx = v[1].x - v[0].x, dy = v[1].y - v[0].y; return (dx * (c.y - v[0].y) - dy * (c.x - v[0].x)) / Math.hypot(dx, dy); };
const rectaEntre = (p: Proyecto, a: Punto, b: Punto) => {
  const c1 = curva(p, 'g:L1'), c2 = curva(p, 'g:L2'), cond: Condicion[] = [{ k: 'tangente', curva: c1, cerca: a }, { k: 'tangente', curva: c2, cerca: b }], s = resolver('recta', cond)[0];
  return { s, cs: s.toques.map((t): CondTangencia => ({ k: 'tangente', a: t.curva!.id, en: t.p })) };
};

describe('las tangencias se mantienen solas', () => {
  it('las cuatro rectas tangentes a dos círculos siguen siendo la misma cuando se mueven y crecen', () => {
    for (const [ya, yb] of [[3, 6], [-3, 2], [3, 2], [-3, 6]]) {
      let p = base(); const { s, cs } = rectaEntre(p, { x: 40, y: ya }, { x: 52, y: yb });
      expect(ponerCamino(p, 'c1', s, cs, 'recta')).toBeNull();
      const v0 = p.caminos![0].v, s1 = Math.sign(lado(v0, { x: 40, y: 0 })), s2 = Math.sign(lado(v0, { x: 52, y: 4 }));
      for (let k = 1; k <= 24; k++) {
        const previo = copia(p); p = copia(p);
        // L2 da una vuelta entera alrededor de L1 mientras L1 crece
        const w = (k * Math.PI) / 12 + 0.32; guia(p, 'L2').c = { x: 40 + 12.6 * Math.cos(w), y: 12.6 * Math.sin(w) }; guia(p, 'L1').r = 3 + k * 0.05;
        const r = mantenerTangencias(previo, p); expect(r.siguieron).toEqual(['c1']); expect(tangenciasRotas(p)).toEqual([]);
        const v = p.caminos![0].v; expect(lado(v, guia(p, 'L1').c) * s1).toBeCloseTo(guia(p, 'L1').r, 2); expect(lado(v, guia(p, 'L2').c) * s2).toBeCloseTo(2, 2);
        expect(Math.hypot(v[0].x - 40, v[0].y)).toBeCloseTo(guia(p, 'L1').r, 2);          // no se dio vuelta: arranca en L1
      }
    }
  });
  it('no hay recta posible: queda donde estaba, avisa y se acomoda cuando vuelve a poder', () => {
    let p = base(); const { s, cs } = rectaEntre(p, { x: 40, y: 3 }, { x: 52, y: 2 }); ponerCamino(p, 'c1', s, cs, 'recta');
    const v0 = JSON.stringify(p.caminos![0].v);
    let previo = copia(p); guia(p, 'L2').c = { x: 41, y: 1 };                          // un círculo dentro del otro
    let r = mantenerTangencias(previo, p); expect(r.no).toEqual(['c1']); expect(textoSeguidas(r)).toContain('ya no puede ser tangente'); expect(JSON.stringify(p.caminos![0].v)).toBe(v0); expect(tangenciasRotas(p).length).toBe(1);
    previo = copia(p); guia(p, 'L2').c = { x: 52, y: 4 };
    r = mantenerTangencias(previo, p); expect(r.no).toEqual([]); expect(tangenciasRotas(p)).toEqual([]);
    p.caminos![0].v.forEach((q, i) => expect(Math.hypot(q.x - JSON.parse(v0)[i].x, q.y - JSON.parse(v0)[i].y)).toBeLessThan(0.01));
  });
  it('un arco con radio y un círculo entero siguen; el radio no cambia y el arco es el mismo', () => {
    for (const entero of [false, true]) {
      let p = base(); const c1 = curva(p, 'g:L1'), c2 = curva(p, 'g:L2');
      const s = resolver('circulo', [{ k: 'tangente', curva: c1, cerca: { x: 41, y: 3 } }, { k: 'tangente', curva: c2, cerca: { x: 51, y: 6 } }, { k: 'radio', r: 9 }])[0];
      ponerCamino(p, 'c1', s, [...s.toques.map((t): CondTangencia => ({ k: 'tangente', a: t.curva!.id, en: t.p })), { k: 'radio', r: 9 }], 'circulo', entero);
      const b0 = p.caminos![0].v[0].b!;
      for (let k = 0; k < 10; k++) { const previo = copia(p); p = copia(p); guia(p, 'L2').c.y -= 0.3; guia(p, 'L2').c.x += 0.1; expect(mantenerTangencias(previo, p).siguieron).toEqual(['c1']); expect(tangenciasRotas(p)).toEqual([]); expect(Math.sign(p.caminos![0].v[0].b!)).toBe(Math.sign(b0)); expect(Math.abs(p.caminos![0].v[0].b! - b0)).toBeLessThan(0.5); }
    }
  });
  it('la curva libre sigue a la losa y a un muro, con sus puntos libres; un muro curvo guarda su espesor y sus puertas', () => {
    const p = ejemploGuia(); p.niveles[0].silueta = circulo(0, 0, 12) as Vertice[]; p.guias = [{ id: 'L1', t: 'circulo', c: { x: 24, y: 3 }, r: 3 }];
    const a = curva(p, 'losa'), b = curva(p, 'g:L1');
    let c = curvaEntre(masCercano(a, { x: 5, y: 11 }), masCercano(b, { x: 24, y: 6 }))!; c = mover(partir(c, 0, 0.5), 0, { x: 15, y: 12 });
    const r0 = muroSobreCamino(p, { id: '', nombre: '', v: verticesDe(c), cerrado: false }, 0.3); if ('error' in r0) throw new Error(r0.error);
    const z: PiezaTangente = { t: 'muro', id: r0.id }; expect(atar(p, 0, z, 'libre', [c.a, c.b].map(q => ({ k: 'tangente', a: q.c.curva.id, en: q.c.p })))).toBeNull();
    expect(tangenciasRotas(p)).toEqual([]); expect(sigueA(p, p.tangencias![0])).toBe('a la losa y a la guía L1');
    const previo = copia(p); p.niveles[0].silueta = circulo(-1, 0, 11) as Vertice[]; (p.guias![0] as { c: Punto }).c = { x: 26, y: 5 };
    expect(mantenerTangencias(previo, p).siguieron).toEqual([r0.id]); expect(tangenciasRotas(p)).toEqual([]);
    const m = p.muros.find(x => x.id === r0.id)!; expect(m.receta!.e).toBe(0.3); expect(m.receta!.v.length).toBe(3);
    // se mueve el muro con el mouse: las puntas vuelven a sus curvas
    const pr = copia(p); m.x += 0.4; m.y -= 0.3; expect(mantenerTangencias(pr, p).volvieron).toEqual([r0.id]); expect(tangenciasRotas(p)).toEqual([]);
  });
  it('si se mueve todo junto no toca nada; una guía que sigue a un camino que sigue a otro, en orden', () => {
    const p = base(); const { s, cs } = rectaEntre(p, { x: 40, y: 3 }, { x: 52, y: 6 }); ponerCamino(p, 'c1', s, cs, 'recta');
    let previo = copia(p); p.guias!.forEach(g => { if (g.t === 'circulo') { g.c.x += 5; g.c.y += 2; } }); p.caminos![0].v.forEach(q => { q.x += 5; q.y += 2; });
    const v = JSON.stringify(p.caminos![0].v), r = mantenerTangencias(previo, p); expect([r.siguieron, r.volvieron, r.no, r.sueltas]).toEqual([[], [], [], []]); expect(JSON.stringify(p.caminos![0].v)).toBe(v);
    // círculo guía tangente al camino y a L1, atado antes que el camino en la lista
    const k = curva(p, 'c:c1'), l1 = curva(p, 'g:L1'), g = resolver('circulo', [{ k: 'tangente', curva: k, cerca: { x: 50, y: 5 } }, { k: 'tangente', curva: l1, cerca: { x: 48, y: 1 } }, { k: 'radio', r: 1.5 }])[0]; if (g.t !== 'circulo') throw new Error();
    p.guias!.push({ id: 'L3', t: 'circulo', c: g.c, r: 1.5 }); expect(atar(p, 0, { t: 'guia', id: 'L3' }, 'circulo', [...g.toques.map((t): CondTangencia => ({ k: 'tangente', a: t.curva!.id, en: t.p })), { k: 'radio', r: 1.5 }], g.fuera)).toBeNull();
    p.tangencias!.reverse(); previo = copia(p); guia(p, 'L2').c.y += 1.5;
    expect(mantenerTangencias(previo, p).siguieron).toEqual(['c1', 'Guía L3']); expect(tangenciasRotas(p)).toEqual([]);
    // la vuelta completa no se permite
    expect(atar(p, 0, { t: 'camino', id: 'c1' }, 'recta', [{ k: 'tangente', a: 'g:L3', en: g.c }, { k: 'punto', p: { x: 0, y: 0 } }])).toContain('ya la sigue');
  });
  it('desde un punto fijo, paralela a otra recta, y se suelta al borrar el apoyo o a pedido', () => {
    const p = base(), u = rectaPorDosPuntos({ x: 30, y: -10 }, { x: 40, y: -5 }); p.guias!.push({ id: 'L4', t: 'recta', ...u });
    const c1 = curva(p, 'g:L1'), l4 = curva(p, 'g:L4'), q0 = { x: 30, y: 8 };
    const d = resolver('recta', [{ k: 'tangente', curva: c1, cerca: { x: 39, y: 3 } }, { k: 'direccion', ang: u.ang }])[0]; if (d.t !== 'recta') throw new Error();
    p.guias!.push({ id: 'L5', t: 'recta', ...rectaPorDosPuntos(d.toques[0].p, { x: d.toques[0].p.x + d.u.x, y: d.toques[0].p.y + d.u.y }) });
    atar(p, 0, { t: 'guia', id: 'L5' }, 'recta', [{ k: 'tangente', a: c1.id, en: d.toques[0].p }, { k: 'direccion', ang: u.ang, a: l4.id, en: { x: 35, y: -7.5 } }]);
    const s = resolver('recta', [{ k: 'tangente', curva: c1, cerca: { x: 40, y: 3 } }, { k: 'punto', p: q0 }])[0]; ponerCamino(p, 'c1', s, [{ k: 'tangente', a: c1.id, en: s.toques[0].p }, { k: 'punto', p: q0 }], 'recta');
    let previo = copia(p); (p.guias!.find(g => g.id === 'L4') as { ang: number }).ang += 20; guia(p, 'L1').c.x += 2;
    expect(mantenerTangencias(previo, p).siguieron.sort()).toEqual(['Guía L5', 'c1']); expect(tangenciasRotas(p)).toEqual([]);
    expect((p.guias!.find(g => g.id === 'L5') as { ang: number }).ang).toBeCloseTo(u.ang + 20, 3);
    expect(Math.min(...p.caminos![0].v.map(q => Math.hypot(q.x - q0.x, q.y - q0.y)))).toBeLessThan(1e-3);
    // se estira la punta que está en el punto fijo: el punto va con ella
    previo = copia(p); const i = p.caminos![0].v.findIndex(q => Math.hypot(q.x - q0.x, q.y - q0.y) < 0.01); p.caminos![0].v[i] = { x: 28, y: 11 };
    expect(mantenerTangencias(previo, p).volvieron).toEqual(['c1']); expect(p.caminos![0].v[i]).toMatchObject({ x: 28, y: 11 }); expect(tangenciasRotas(p)).toEqual([]);
    soltar(p, { t: 'guia', id: 'L5' }); expect(p.tangencias!.length).toBe(1);
    previo = copia(p); p.guias = p.guias!.filter(g => g.id !== 'L1'); const r = mantenerTangencias(previo, p); expect(r.sueltas).toEqual(['c1']); expect(p.tangencias).toBeUndefined();
  });
  it('un muro de apoyo que cambia de nombre se sigue igual', () => {
    const p = ejemploGuia(), z = p.muros[0].id; p.tangencias = [{ id: 't1', pieza: { t: 'muro', id: z }, que: 'recta', cota: 0, nivel: 'PB', cs: [{ k: 'tangente', a: `m:${z}:0:2`, en: { x: 0, y: 0 } }] }];
    renombrarMuroTangencias(p, id => (id === z ? 'Q9' : id)); expect(p.tangencias[0].pieza.id).toBe('Q9'); expect((p.tangencias[0].cs[0] as { a: string }).a).toBe('m:Q9:0:2');
  });
  it('en las puntas guardadas la dirección es la de la curva', () => {
    const p = base(), a = curva(p, 'g:L1'), b = curva(p, 'g:L2'), c = curvaEntre(masCercano(a, { x: 40, y: 3 }), masCercano(b, { x: 52, y: 6 }))!;
    p.caminos = [{ id: 'c1', nombre: 'c1', v: verticesDe(c), cerrado: false }]; atar(p, 0, { t: 'camino', id: 'c1' }, 'libre', [c.a, c.b].map(q => ({ k: 'tangente', a: q.c.curva.id, en: q.c.p })));
    for (let k = 0; k < 30; k++) { const previo = copia(p); guia(p, 'L1').c.x -= 0.4; guia(p, 'L2').r += 0.03; mantenerTangencias(previo, p); }
    expect(tangenciasRotas(p)).toEqual([]); const T = tramosDeContorno(p.caminos[0].v as Vertice[], false), u = direccionTramo(T[0], 0), q = p.caminos[0].v[0], g = guia(p, 'L1'); expect(Math.abs((u.x * (q.x - g.c.x) + u.y * (q.y - g.c.y)) / g.r)).toBeLessThan(1e-3);
    expect(p.caminos[0].v.length).toBe(2);
  });
});
