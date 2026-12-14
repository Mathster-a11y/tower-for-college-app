import { describe, expect, it } from 'vitest';
import { cargaPermanenteEn, cargaPermanenteMedia, espesorLosaEn, pesoPropioLosa, tramoLosaEn } from './losasTipo';
import { ejemploGuia } from './modelo';
import { calcularProyecto } from './calculoProyecto';
import { viento102 } from './cargas/cirsoc102';
import { sueloCirsoc } from './fundaciones';
import { vuelco102 } from './metodos/cirsoc';

describe('losas por tramos: tipo, espesor y peso propio (estructura secundaria, etapa 1)', () => {
  it('el peso propio sale del espesor: maciza, nervurada en una y en dos direcciones, colaborante', () => {
    expect(pesoPropioLosa({ desde: 0, tipo: 'maciza', espesor: 0.2 }).peso).toBeCloseTo(0.48, 9);
    // nervurada en una dirección: 0,07 + (0,30 − 0,07)·0,12/0,60 = 0,116 m³/m²; con EPS (0,02 t/m³ del hueco)
    const n1 = pesoPropioLosa({ desde: 0, tipo: 'nervurada', espesor: 0.3, nervurada: { direccion: 'A', capa: 0.07, b: 0.12, s: 0.6, relleno: 'eps' } });
    expect(n1.equivalente).toBeCloseTo(0.116, 9);
    expect(n1.peso).toBeCloseTo(2.4 * 0.116 + 0.02 * (0.3 - 0.116), 9);
    // casetonada: 0,07 + 0,23·(1 − 0,8²) = 0,1528; con bloque cerámico (0,8 t/m³) pesa más
    const n2 = pesoPropioLosa({ desde: 0, tipo: 'nervurada', espesor: 0.3, nervurada: { direccion: 'dos', capa: 0.07, b: 0.12, s: 0.6, relleno: 'ceramico' } });
    expect(n2.equivalente).toBeCloseTo(0.1528, 9);
    expect(n2.peso).toBeCloseTo(2.4 * 0.1528 + 0.8 * (0.3 - 0.1528), 9);
    // la nervurada pesa menos que una maciza del mismo alto
    expect(n1.peso).toBeLessThan(pesoPropioLosa({ desde: 0, tipo: 'maciza', espesor: 0.3 }).peso);
    expect(pesoPropioLosa({ desde: 0, tipo: 'colaborante', espesor: 0.12 }).peso).toBeCloseTo(2.4 * 0.095 + 0.012, 9);
  });
  it('sin tramos nada cambia; con tramos, cada piso pesa lo de su losa y entra en vuelco, suelo y FEM', () => {
    const p = ejemploGuia();
    p.calculo = { ...(p.calculo ?? {}), metodo: 'cirsoc' } as typeof p.calculo;
    const w = viento102(p), G0 = sueloCirsoc(p, w).G, V0 = vuelco102(p, w).G;
    expect(G0).toBeCloseTo(V0, 6);
    expect(espesorLosaEn(p, 10)).toBe(0.2);
    expect(cargaPermanenteEn(p, 10)).toBe(0.7);
    // desde PB, maciza de 0,25 (0,6 + 0,22 = 0,82 t/m², más pesada que 0,7); los últimos pisos, nervurada liviana
    const cotas = p.niveles.map(n => n.cota).sort((a, b) => a - b), z5 = cotas[cotas.length - 5];
    p.losaTramos = [{ desde: cotas[0], tipo: 'maciza', espesor: 0.25 }, { desde: z5, tipo: 'nervurada', espesor: 0.3, nervurada: { direccion: 'dos', capa: 0.07, b: 0.12, s: 0.6, relleno: 'eps' } }];
    expect(tramoLosaEn(p, z5 + 0.1)?.tipo).toBe('nervurada');
    expect(espesorLosaEn(p, 0)).toBe(0.25);
    expect(cargaPermanenteEn(p, 0)).toBeCloseTo(0.6 + 0.22, 9);
    const Dm = cargaPermanenteMedia(p);
    expect(Dm).toBeGreaterThan(0.7); expect(Dm).toBeLessThan(0.82);
    const despues = calcularProyecto(p);
    expect(despues.error ?? null).toBeNull();
    // el peso de las losas, piso por piso con su D, en el suelo y en el vuelco (los dos iguales)
    let B = 0, L = 0, esperado = 0;
    p.niveles.forEach(n => { B = n.B ?? B; L = n.L ?? L; esperado += cargaPermanenteEn(p, n.cota) * B * L; });
    expect(sueloCirsoc(p, w).G).toBeCloseTo(esperado, 6);
    expect(vuelco102(p, w).G).toBeCloseTo(esperado, 6);
    expect(esperado).toBeGreaterThan(G0);
  });
});
