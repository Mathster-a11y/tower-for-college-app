/**
 * Los datos de los dibujos de dinteles y de Bredt son los mismos que usan los controles y la verificación: los
 * cálculos se sacaron a funciones (dintelesGuia, dintelesCirsoc, torsoresNucleos) y los controles se arman desde ahí.
 */
import { describe, expect, it } from 'vitest';
import { ejemploGuia, type Muro, type Proyecto } from './modelo';
import { ejemploPlanta34 } from './ejemplo34';
import { calcularProyecto } from './calculoProyecto';
import { dintelesGuia } from './verificaciones';
import { anchoPB, dintelesCirsoc, torsoresNucleos } from './metodos/cirsoc';
import { cortePorTorsion } from './torsionNucleos';

const con = (p: Proyecto, metodo: string): Proyecto => ({ ...p, calculo: { ...(p.calculo ?? {}), metodo } } as Proyecto);
/** el ejemplo de la guía con una puerta en cada tabique de 4,5 m que trabaja con el viento A */
function conPuertas(): Proyecto {
  const p = ejemploGuia();
  p.muros.filter(m => m.dir === 'Y' && Math.abs(m.largo - 4.5) < 1e-9).forEach(m => { m.aberturas = [{ s: 0.6, ancho: 1, desde: 0, alto: 2.1 }] as Muro['aberturas']; });
  return p;
}

describe('dinteles: los datos del dibujo son los de los controles', () => {
  it('guía: τ de cada dintel igual al del control «Corte en dinteles»', () => {
    const p = con(conPuertas(), 'guia'), c = calcularProyecto(p);
    const ds = dintelesGuia(p, c.asig.piezas, c.asig.filaNivel, c.corr, p.hormigon || 'H30');
    const ctl = c.controles.filter(x => x.grupo.startsWith('Corte en dinteles'));
    expect(ds.length).toBeGreaterThan(0);
    expect(ds.length).toBe(ctl.length);
    for (const d of ds) {
      const x = ctl.find(k => k.grupo.endsWith(d.dir) && k.nombre.startsWith(d.m.id));
      expect(x?.guia).toBeCloseTo(d.cd.tau, 9);
      expect(x?.estado).toBe(d.cd.verifica ? 'verifica' : 'no verifica');
    }
  });
  it('CIRSOC: Vu / φVn,máx de cada dintel igual al del control del 201', () => {
    const p = con(conPuertas(), 'cirsoc'), c = calcularProyecto(p);
    const ds = dintelesCirsoc(p, c.cirsoc!.verif);
    const ctl = c.controles.filter(x => /^CIRSOC 201/.test(x.grupo) && /dintel/.test(x.nombre));
    expect(ds.length).toBeGreaterThan(0);
    expect(ds.length).toBe(ctl.length);
    for (const d of ds) {
      const x = ctl.find(k => k.grupo.endsWith(d.v.dir) && k.nombre.startsWith(d.m.id));
      expect(x?.guia).toBeCloseTo(d.cd.Vu / d.cd.phiVnMax, 9);
      expect(d.hd).toBeCloseTo(d.hPiso - 2.1, 9);
    }
  });
});

describe('Bredt: el torsor del dibujo es el que suma corte en la verificación', () => {
  it('torre de 34: cada núcleo toma su parte de Mt · Jeq / ΣJ·a² en el caso 1', () => {
    const p = con(ejemploPlanta34(), 'cirsoc'), c = calcularProyecto(p);
    for (const dir of ['A', 'B'] as const) {
      const rg = c.cirsoc!.corr[dir === 'A' ? 'rotoA' : 'rotoB']!, w = c.cirsoc!.viento, otro = dir === 'A' ? 'B' : 'A';
      const ts = torsoresNucleos(rg, anchoPB(p, dir), w[dir].QPB, 0.15 * w[otro].B * w[otro].QPB);
      expect(ts.length).toBe(rg.nucleos!.length);
      for (const { n, T } of ts) {
        expect(T).toHaveLength(4);
        expect(T[0]).toBeCloseTo(w[dir].QPB * Math.abs(rg.e) * (n.Jeq / rg.SJa2), 9);
        // el corte que suma a una pared que trabaja con este viento es q · largo
        const pared = n.paredes.find(x => x.dir === (dir === 'A' ? 'Y' : 'X'))!;
        expect(cortePorTorsion(n, pared.id, dir, T[0])).toBeCloseTo((Math.abs(T[0]) / (2 * n.Am)) * pared.largo, 9);
      }
    }
  });
});
