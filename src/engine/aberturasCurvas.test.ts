import { describe, expect, it } from 'vitest';
import { problemaAbertura, prismasCalados, propsPoligonos, seccionDebil, solidosEnAltura, ubicarAbertura } from './aberturas';
import { girarLibre, muroSobreCamino } from './colocar';
import { ejemploGuia, type Muro, type Proyecto } from './modelo';
import { ejeDe, enEje, muroDesdeReceta, recetaEnPlanta, sobreEje, tabiqueConReceta, transformarConReceta } from './muroCamino';
import { calcularProyecto } from '../ui/estado';
import { datosGuia } from './metodos/guiaPasos';

const nuevo = (v: { x: number; y: number; b?: number }[], cerrado = false, e = 0.3) => { const p = { muros: [], grupos: [] } as unknown as Proyecto; const r = muroSobreCamino(p, { id: '', nombre: '', v, cerrado }, e); if ('error' in r) throw new Error(r.error); return p.muros[0]; };
const area = (m: Muro, h: number) => propsPoligonos(solidosEnAltura(m, h)).A;
const puerta = (s: number, ancho = 0.9) => ({ s, ancho, desde: 0, alto: 2.1 });

describe('puertas y ventanas en muros curvos', () => {
  const semi = nuevo([{ x: 5, y: 0, b: 1 }, { x: -5, y: 0 }]), L = Math.PI * 5;
  it('el lugar se mide sobre la curva', () => {
    expect(ejeDe(semi)!.L).toBeCloseTo(L, 2);
    expect(sobreEje(semi, { x: 0, y: 5.1 })).toBeCloseTo(L / 2, 2);
    const q = enEje(semi, L / 2)!; expect(q.p.x).toBeCloseTo(0, 2); expect(q.p.y).toBeCloseTo(5, 2);
    expect(ubicarAbertura(semi, { x: 5, y: 1 })!.s).toBeGreaterThan(0.9);
  });
  it('la puerta saca su ancho de la sección, y arriba el muro queda entero', () => {
    const m = { ...semi, aberturas: [puerta(L / 2)] };
    expect(area(m, 1)).toBeCloseTo((L - 0.9) * 0.3, 2);
    expect(solidosEnAltura(m, 1)).toHaveLength(2);
    expect(area(m, 2.5)).toBeCloseTo(L * 0.3, 2);
    expect(prismasCalados(m, 0, 3)).toHaveLength(3);        // dos pedazos y el dintel entero arriba
    expect(propsPoligonos(seccionDebil(m)!).A).toBeCloseTo((L - 0.9) * 0.3, 2);
  });
  it('controla las puntas y que no se pisen', () => {
    expect(problemaAbertura(semi, puerta(0.4), 3)).toMatch(/no entra/);
    expect(problemaAbertura({ ...semi, aberturas: [puerta(3)] }, puerta(3.5), 3)).toMatch(/pisa/);
    expect(problemaAbertura(semi, puerta(1), 3)).toBeNull();
  });
  it('muro cerrado: una puerta que cruza el comienzo del camino', () => {
    const anillo = nuevo([{ x: 4, y: 0, b: 1 }, { x: -4, y: 0, b: 1 }], true), La = ejeDe(anillo)!.L;
    const m = { ...anillo, aberturas: [puerta(0.1, 1.2)] };
    expect(solidosEnAltura(m, 1)).toHaveLength(1); expect(area(m, 1)).toBeCloseTo((La - 1.2) * 0.3, 1);
    expect(problemaAbertura({ ...anillo, aberturas: [puerta(0.1, 1.2)] }, puerta(La - 0.4, 0.9), 3)).toMatch(/pisa/);
  });
  it('girar, escalar y corregir la curva conservan las puertas', () => {
    const m = { ...semi, aberturas: [puerta(4)] }, g = transformarConReceta(m, q => ({ x: -q.y, y: q.x }))!;
    expect(g.aberturas).toEqual([puerta(4)]);
    expect(transformarConReceta(m, q => ({ x: q.x * 2, y: q.y * 2 }))!.aberturas![0].s).toBeCloseTo(8, 2);
    const r = recetaEnPlanta(m)!, corto = muroDesdeReceta(m, { ...r, v: [{ x: 5, y: 0 }, { x: 5, y: 3 }] }) as Muro;
    expect(corto.aberturas).toBeUndefined();                 // la curva quedó más corta: la puerta ya no entra
  });
  it('un tabique con puerta gira a cualquier ángulo sin perderla', () => {
    const p = ejemploGuia(), m = p.muros.find(x => x.id === 'M1')!; m.aberturas = [{ s: 0.4, ancho: 0.6, desde: 0, alto: 2.1 }];
    const A = propsPoligonos(seccionDebil(m)!).A, L1 = m.largo;
    girarLibre(p, { m: ['M1'], g: [] }, { x: 0, y: 0 }, 30);
    const g = p.muros.find(x => x.id === 'M1')!; expect(g.aberturas![0].s).toBeCloseTo(L1 / 2 + 0.4); expect(propsPoligonos(seccionDebil(g)!).A).toBeCloseTo(A, 6);
  });
  it('el cálculo es el mismo que con un tabique recto igual, en la app y en los datos de las planillas', () => {
    for (const metodo of ['planilla', 'guia', 'cirsoc'] as const) for (const caladoJ of ['entero', 'corte'] as const) {
      const a = ejemploGuia(), b = ejemploGuia();
      [a, b].forEach(p => { const m = p.muros.find(x => x.id === 'M1')!; m.aberturas = [{ s: 0.4, ancho: 0.6, desde: 0, alto: 2.1 }]; m.caladoJ = caladoJ; p.calculo = { ...(p.calculo ?? {}), metodo } as never; });
      const i = b.muros.findIndex(x => x.id === 'M1'), id = a.muros[i].id; b.muros[i] = tabiqueConReceta(b.muros[i]);
      const ca = calcularProyecto(a), cb = calcularProyecto(b);
      ca.asig.piezas.forEach(pz => { const q = cb.asig.piezas.find(x => x.nombre === pz.nombre && x.dir === pz.dir)!; expect(q, `${metodo} ${pz.nombre}`).toBeTruthy(); if (!pz.Jreal || !pz.muros.includes(id)) return;
        // CIRSOC: el tabique recto suma sus dinteles (muros acoplados); el muro sobre un camino no: queda del lado seguro
        if (pz.acople) expect(q.Jhoja!).toBeCloseTo(q.Jreal!, 4);
        else { expect(q.Jreal! / pz.Jreal, `${metodo} ${caladoJ} ${pz.nombre}${pz.dir}`).toBeCloseTo(1, 4); if (metodo !== 'cirsoc') expect(q.Jhoja! / pz.Jhoja!, `${metodo} ${caladoJ} ${pz.nombre}${pz.dir} hoja`).toBeCloseTo(1, 3); } });
      const da = datosGuia(a, ca.asig.piezas), db = datosGuia(b, cb.asig.piezas), ra = da.rects.filter(r => r.muro === id)[0], rb = db.rects.filter(r => r.muro === id)[0];
      expect(rb.A! / ra.A!).toBeCloseTo(1, 4); expect(rb.JA! / ra.JA!).toBeCloseTo(1, 4); expect(rb.x).toBeCloseTo(ra.x, 4); expect(rb.y).toBeCloseTo(ra.y, 4);
    }
  });
});
