import { describe, expect, it } from 'vitest';
import { ejemploPlanta34 } from './ejemplo34';
import { aPlanilla } from './mapping';
import { controlAlaEfectiva, vuelosDeAla } from './alaEfectiva';
import { conExtension } from './extensiones';
import { calcularProyecto } from './calculoProyecto';

describe('ancho de ala efectivo (CIRSOC)', () => {
  it('torre de 34: las alas de los núcleos cuentan enteras (H ≈ 120 m)', () => {
    const p = ejemploPlanta34();
    const c = controlAlaEfectiva(p, aPlanilla(p))!;
    expect(c.estado).toBe('verifica');
    expect(c.guia!).toBeLessThan(0.2);
  });
  it('un ala que vuela más que 0,25·H se avisa (muro corto en altura con una extensión larga)', () => {
    const p = ejemploPlanta34();
    const a = aPlanilla(p);
    const pz = a.piezas.find(x => x.dir === 'A' && x.filaHoja !== null && x.muros.some(id => /^ala/.test(a.papeles[id]?.A ?? '')))!;
    const idAla = pz.muros.find(id => /^ala/.test(a.papeles[id]?.A ?? ''))!;
    const m = p.muros.find(x => x.id === idAla)!;
    Object.assign(m, conExtension(m, 'fin', 3)!);
    m.zHasta = p.niveles.find(n => n.cota > 6 && n.cota < 12)?.cota ?? 9;        // un muro de pocos pisos
    const v = vuelosDeAla(p, aPlanilla(p));
    expect(v.excedidos.some(x => x.muro === idAla)).toBe(true);
    expect(controlAlaEfectiva(p, aPlanilla(p))!.estado).toBe('atención');
  });
  it('solo entra al método CIRSOC', () => {
    const p = ejemploPlanta34();
    expect(calcularProyecto(p).controles.some(c => c.nombre.startsWith('Ancho de ala efectivo'))).toBe(false);
    p.calculo = { ...p.calculo!, metodo: 'cirsoc' };
    expect(calcularProyecto(p).controles.some(c => c.nombre.startsWith('Ancho de ala efectivo'))).toBe(true);
  });
});
