/**
 * Planilla CIRSOC 2025 (3d): las hojas J de la cátedra con las columnas nuevas dan lo mismo que la app. El «J calculado»
 * de las fórmulas (molde de la cátedra, arco, acople por dinteles) es el que calcula la app con las mismas fórmulas; el
 * ajuste a la sección real es chico; y el J de la pieza es el de la app.
 */
import { describe, expect, it } from 'vitest';
import { ejemploGuia, type Proyecto } from '../src/engine/modelo';
import { torresPrueba } from '../src/engine/torresPrueba';
import { ejemploPlanta34 } from '../src/engine/ejemplo34';
import { muroSobreCamino } from '../src/engine/colocar';
import { calcularProyecto } from '../src/ui/estado';
import { datosRenovada, libroRenovada } from '../src/xlsx/libros/libroRenovada';
import { HOJA_J, arcoDePieza, jArco, jMolde, jPorRectangulos, _jAcoplado } from '../src/xlsx/libros/hojaJ';
import { alturas } from '../src/engine/acopleCalados';
import { Evaluador } from '../src/xlsx/formulas';

function conArco(): Proyecto {
  const p = ejemploGuia();
  const r = muroSobreCamino(p, { id: 'CA', nombre: '', v: [{ x: 20, y: -6, b: 0.6 }, { x: 20, y: 6 }], cerrado: false }, 0.25, undefined, 'eje');
  if ('error' in r) throw new Error(r.error);
  return p;
}
function conCalados(): Proyecto {
  const p = ejemploGuia();
  p.muros.find(m => m.id === 'M1')!.aberturas = [{ s: 0, ancho: 0.9, desde: 0, alto: 2.1 }];
  p.muros.find(m => m.id === 'M2')!.aberturas = [{ s: -0.5, ancho: 0.8, desde: 0, alto: 2.1 }];
  return p;
}
const casos = [
  { nombre: 'guía', p: ejemploGuia() }, { nombre: 'torre de 34 pisos', p: ejemploPlanta34() },
  { nombre: 'con un tabique en arco', p: conArco() }, { nombre: 'con calados', p: conCalados() },
  ...torresPrueba().slice(0, 4).map(p => ({ nombre: p.nombre, p })),
];

describe.each(casos)('hojas J de la planilla CIRSOC 2025 · $nombre', ({ p: p0 }) => {
  const p: Proyecto = { ...p0, calculo: { metodo: 'cirsoc', verificacion: 'simple' } };
  const c = calcularProyecto(p);
  const R = datosRenovada(p, c.asig.piezas, c.cirsoc!.verif, 'simple');
  const { libro } = libroRenovada(R, p);
  const { libro: lb, nombres } = libro.aLibroEvaluable();
  const ev = new Evaluador(lb, nombres);
  const alt = alturas(p);
  /** fila de cada pieza en la hoja J: la columna BE tiene el nombre */
  const filas = (dir: 'A' | 'B') => { const m = new Map<string, number>(); for (const [ref, x] of lb.get(HOJA_J[dir]) ?? []) { const q = /^BE(\d+)$/.exec(ref); if (q && typeof x.v === 'string') m.set(x.v, +q[1]); } return m; };

  it('J calculado = el de la app con las mismas fórmulas; J de la pieza = el de los rectángulos de «Datos» (el que usa el cálculo)', () => {
    let vistos = 0;
    for (const dir of ['A', 'B'] as const) {
      const f = filas(dir);
      for (const pz of R.piezas!.filter(x => x.dir === dir)) {
        const r = f.get(pz.nombre); if (!r) continue;
        vistos++;
        const arco = arcoDePieza(p, pz);
        const esperado = pz.acople ? _jAcoplado(pz, alt.h, alt.H) : (arco ? jArco(arco) : jMolde(pz.fila as never));
        const calc = ev.celda(HOJA_J[dir], `BQ${r}`) as number, fin = ev.celda(HOJA_J[dir], `BS${r}`) as number;
        expect(Math.abs(calc - esperado), `${dir} ${pz.nombre} calculado ${calc} vs ${esperado}`).toBeLessThanOrEqual(1e-9 * Math.max(1, Math.abs(esperado)));
        const Jr = jPorRectangulos(R.geo.rects, pz.nombre, dir);
        expect(Math.abs(fin - Jr), `${dir} ${pz.nombre} J ${fin} vs app ${Jr}`).toBeLessThanOrEqual(1e-9 * Math.max(1, Jr));
        if (pz.acople) expect(Math.abs(calc - pz.acople.Jef)).toBeLessThanOrEqual(1e-9 * Math.max(1, pz.acople.Jef));
      }
    }
    expect(vistos).toBeGreaterThan(0);
    if (p0 === casos[3].p) expect(R.piezas!.some(x => x.acople), 'la torre con calados tiene piezas acopladas').toBe(true);
    if (p0 === casos[2].p) expect(R.piezas!.some(x => arcoDePieza(p, x)), 'la torre con arco tiene la pieza en arco').toBe(true);
  });
});

describe('el bloque de arco es la sección exacta', () => {
  it('J del arco = J del perfil de la app (con su giro)', () => {
    const p = { ...conArco(), calculo: { metodo: 'cirsoc' as const, verificacion: 'simple' as const } };
    const c = calcularProyecto(p);
    const m = p.muros.find(x => x.receta)!;
    for (const dir of ['A', 'B'] as const) {
      const pz = c.asig.piezas.find(x => x.dir === dir && x.muros.length === 1 && x.muros[0] === m.id);
      expect(pz, `pieza del arco en ${dir}`).toBeTruthy();
      const a = arcoDePieza(p, pz!)!;
      expect(a).toBeTruthy();
      const Jp = pz!.Jreal!;
      expect(Math.abs(jArco(a) - Jp) / Jp, `${dir}: arco ${jArco(a)} vs perfil ${Jp}`).toBeLessThan(0.01);
    }
  });
});
