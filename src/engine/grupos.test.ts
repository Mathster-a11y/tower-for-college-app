import { describe, expect, it } from 'vitest';
import { ejemploGuia, type Proyecto } from './modelo';
import { agruparNodos, borrarMuros, aLocal, aPlanta, copiarNodo, desagruparNodo, espejarNodo, girarNodo, grupoPorId, hacerComponente, hacerUnico, moverNodo, murosDe, nodoAlTocar, protegerBloqueados, sincronizarComponentes, usoDeGrupo, borrarGrupo } from './grupos';
import { aPlanilla } from './mapping';
import { calcularPlanilla } from './planilla';

const clon = (p: Proyecto) => JSON.parse(JSON.stringify(p)) as Proyecto;
const ok = <T,>(r: T | { error: string }) => { if (r && typeof r === 'object' && 'error' in r) throw new Error((r as { error: string }).error); return r as T; };
const J = (p: Proyecto) => { const r = calcularPlanilla(aPlanilla(p).datos); return JSON.stringify(r).length + ':' + JSON.stringify(aPlanilla(p).piezas.map(x => [x.dir, x.Jhoja])); };

describe('grupos de dibujo', () => {
  it('jerarquía: agrupar, anidar, elegir al tocar y desagrupar', () => {
    const p = ejemploGuia();
    const a = ok(agruparNodos(p, ['M5', 'M6', 'M7'], [], null)).id;
    const b = ok(agruparNodos(p, ['M8', 'M9', 'M10'], [], null)).id;
    const top = ok(agruparNodos(p, [], [a, b], null, 'Núcleos')).id;
    expect(murosDe(p, top).map(m => m.id).sort()).toEqual(['M10', 'M5', 'M6', 'M7', 'M8', 'M9']);
    const m6 = p.muros.find(m => m.id === 'M6')!;
    expect(nodoAlTocar(p, m6, null)).toEqual({ t: 'g', id: top });
    expect(nodoAlTocar(p, m6, top)).toEqual({ t: 'g', id: a });
    expect(nodoAlTocar(p, m6, a)).toEqual({ t: 'm', id: 'M6' });
    expect(nodoAlTocar(p, m6, b)).toBeNull();
    // no se puede agrupar algo que está en otro nivel
    expect('error' in agruparNodos(p, ['M6'], [], null)).toBe(true);
    expect(desagruparNodo(p, top)).toBeNull();
    expect(grupoPorId(p, a)!.padre).toBeUndefined();
  });

  it('agrupar, mover y desagrupar no cambia el cálculo (los grupos no son piezas)', () => {
    const p = ejemploGuia(), antes = J(p);
    const g = ok(agruparNodos(p, p.muros.map(m => m.id), [], null)).id;
    expect(J(p)).toBe(antes);
    moverNodo(p, g, 0, 0);
    desagruparNodo(p, g);
    expect(J(p)).toBe(antes);
  });

  it('ubicaciones: aLocal es la inversa de aPlanta con giros y espejos', () => {
    const m = ejemploGuia().muros.find(x => x.id === 'M6')!;
    for (const g of [0, 1, 2, 3] as const) for (const e of [false, true]) {
      const T = { x: 3.2, y: -1.5, g, e };
      const v = aLocal(aPlanta(m, T), T);
      expect([v.x, v.y, v.dir, v.largo]).toEqual([m.x, m.y, m.dir, m.largo]);
    }
  });
});

describe('componentes (copias vinculadas)', () => {
  /** núcleo izquierdo de la guía como componente; la copia vinculada espejada reemplaza al de la derecha */
  const armar = () => {
    const p = ejemploGuia();
    p.muros = p.muros.filter(m => !['M8', 'M9', 'M10'].includes(m.id));
    const a = ok(agruparNodos(p, ['M5', 'M6', 'M7'], [], null, 'Núcleo')).id;
    expect(hacerComponente(p, a)).toBeNull();
    const b = ok(copiarNodo(p, a, 0, 0, true)).id;
    espejarNodo(p, b, 'x');
    moverNodo(p, b, 8, 0);
    return { p, a, b };
  };

  it('la copia vinculada espejada queda donde estaba el núcleo derecho de la guía, con piezas propias', () => {
    const { p, b } = armar();
    const ms = murosDe(p, b);
    const xs = ms.map(m => [m.dir, m.x, m.y]).sort();
    expect(xs).toEqual([['X', 4, -1.9], ['X', 4, 1.9], ['Y', 6.4, 0]]);
    const piezas = new Set(ms.map(m => m.piezaA));
    expect(piezas.size).toBe(1);
    expect(p.muros.filter(m => !ms.includes(m)).some(m => piezas.has(m.piezaA))).toBe(false);
    // el ala de la copia está pegada al alma de la copia (no a la del original)
    const alma = ms.find(m => m.dir === 'Y')!;
    ms.filter(m => m.dir === 'X').forEach(m => expect(m.pegadoA).toBe(alma.id));
    // el cálculo da lo mismo que la guía original (mismos J por pieza)
    const jg = aPlanilla(ejemploGuia()).piezas.filter(x => x.dir === 'A').map(x => x.Jhoja).sort();
    const jc = aPlanilla(p).piezas.filter(x => x.dir === 'A').map(x => x.Jhoja).sort();
    expect(jc).toEqual(jg);
  });

  it('editar un muro de una copia cambia el de la otra, en espejo', () => {
    const { p, a, b } = armar();
    const previo = clon(p);
    const m6 = p.muros.find(m => m.id === 'M6')!;   // ala de arriba del original: x = −4, largo 5
    m6.largo = 4; m6.x = -4.5;                      // se acorta desde el lado del alma
    m6.espesor = 0.25;
    expect(sincronizarComponentes(previo, p)).toEqual(['Núcleo']);
    const par = murosDe(p, b).find(m => m.dir === 'X' && m.y === 1.9)!;
    expect([par.largo, par.espesor, par.x]).toEqual([4, 0.25, 4.5]);
    expect(murosDe(p, a).length).toBe(3);
  });

  it('agregar y borrar muros en una copia pasa a la otra', () => {
    const { p, b } = armar();
    let previo = clon(p);
    const g = p.grupos!.find(x => x.nombre === 'Núcleo')!;
    p.muros.push({ id: 'M99', dir: 'X', x: -5, y: 0, largo: 1, espesor: 0.2, llega: true, areaInf: 3, piezaA: 'T9', pegadoA: '', piezaB: 'T9B', pegadoB: '', gd: g.id });
    sincronizarComponentes(previo, p);
    const nuevo = murosDe(p, b).find(m => m.y === 0 && m.dir === 'X');
    expect(nuevo?.x).toBe(5);
    expect(nuevo?.piezaA).not.toBe('T9');
    previo = clon(p);
    p.muros = p.muros.filter(m => m.id !== 'M99');
    sincronizarComponentes(previo, p);
    expect(murosDe(p, b).length).toBe(3);
  });

  it('los parámetros de uso son de cada copia (como un tabique)', () => {
    const { p, a, b } = armar();
    const previo = clon(p);
    usoDeGrupo(p, b, { zHasta: 31, llega: false });
    expect(sincronizarComponentes(previo, p)).toEqual([]);
    expect(murosDe(p, a).every(m => m.llega && m.zHasta === undefined)).toBe(true);
    expect(murosDe(p, b).every(m => !m.llega && m.zHasta === 31)).toBe(true);
  });

  it('mover una copia arrastrando sus muros no mueve las otras', () => {
    const { p, a, b } = armar();
    const previo = clon(p);
    murosDe(p, b).forEach(m => { m.x += 1; });
    expect(sincronizarComponentes(previo, p)).toEqual([]);
    expect(murosDe(p, a).map(m => m.x).sort()).toEqual(murosDe(previo, a).map(m => m.x).sort());
    // y después una edición sigue llegando bien a la copia movida
    const p2 = clon(p);
    p.muros.find(m => m.id === 'M5')!.largo = 3;
    sincronizarComponentes(p2, p);
    expect(murosDe(p, b).find(m => m.dir === 'Y')!.largo).toBe(3);
    expect(murosDe(p, b).find(m => m.dir === 'Y')!.x).toBe(7.4);
  });

  it('girar una copia y editar el original: la copia gira el cambio', () => {
    const { p, a, b } = armar();
    girarNodo(p, b);
    const previo = clon(p);
    p.muros.find(m => m.id === 'M5')!.espesor = 0.3;
    sincronizarComponentes(previo, p);
    const alma = murosDe(p, b).find(m => m.espesor === 0.3);
    expect(alma?.dir).toBe('X');
    void a;
  });

  it('hacer único la separa', () => {
    const { p, b } = armar();
    hacerUnico(p, b);
    const previo = clon(p);
    p.muros.find(m => m.id === 'M5')!.largo = 2;
    expect(sincronizarComponentes(previo, p)).toEqual([]);
    expect(murosDe(p, b).find(m => m.dir === 'Y')!.largo).toBe(3.6);
  });
});

describe('bloqueo', () => {
  it('un muro bloqueado no se mueve ni se borra; desbloquear lo libera', () => {
    const p = ejemploGuia();
    const g = ok(agruparNodos(p, ['M1'], [], null)).id;
    grupoPorId(p, g)!.bloq = true;
    let previo = clon(p);
    p.muros.find(m => m.id === 'M1')!.x = 0;
    p.muros = p.muros.filter(m => m.id !== 'M1' || true);
    expect(protegerBloqueados(previo, p)).toBe(1);
    expect(p.muros.find(m => m.id === 'M1')!.x).toBe(-9.9);
    previo = clon(p);
    p.muros = p.muros.filter(m => m.id !== 'M1');
    protegerBloqueados(previo, p);
    expect(p.muros.some(m => m.id === 'M1')).toBe(true);
    expect(borrarGrupo(p, g)).toMatch(/bloqueado/);
    expect('error' in agruparNodos(p, [], [g], null)).toBe(true);
    // desbloquear y mover en el mismo cambio: vale
    previo = clon(p);
    grupoPorId(p, g)!.bloq = false;
    p.muros.find(m => m.id === 'M1')!.x = -9;
    expect(protegerBloqueados(previo, p)).toBe(0);
    expect(p.muros.find(m => m.id === 'M1')!.x).toBe(-9);
  });
});

describe('borrar muros', () => {
  it('borra, limpia los «pegado a» y los grupos vacíos; no toca los bloqueados', () => {
    const p = ejemploGuia();
    const g = ok(agruparNodos(p, ['M6', 'M7'], [], null)).id;
    const r = borrarMuros(p, ['M5', 'M6', 'M7']);
    expect(r).toEqual({ borrados: 3, bloqueados: 0 });
    expect(p.grupos).toEqual([]);
    void g;
    const q = ejemploGuia();
    const h = ok(agruparNodos(q, ['M1'], [], null)).id;
    grupoPorId(q, h)!.bloq = true;
    expect(borrarMuros(q, ['M1', 'M2'])).toEqual({ borrados: 1, bloqueados: 1 });
    expect(q.muros.some(m => m.id === 'M1')).toBe(true);
    // el ala que quedaba pegada a un alma borrada queda sin «pegado a»
    const s = ejemploGuia();
    borrarMuros(s, ['M5']);
    expect(s.muros.find(m => m.id === 'M6')!.pegadoA).toBe('');
  });
});

describe('grupos cerrados', () => {
  it('desde afuera los muros de un grupo no se editan sueltos; adentro sí', async () => {
    const { motivoNoEditable, grupoCerrado } = await import('./grupos');
    const p = ejemploGuia();
    const g = ok(agruparNodos(p, ['M5', 'M6', 'M7'], [], null)).id;
    const m6 = p.muros.find(m => m.id === 'M6')!;
    expect(grupoCerrado(p, m6, null)?.id).toBe(g);
    expect(motivoNoEditable(p, m6, null)).toMatch(/doble clic/);
    expect(motivoNoEditable(p, m6, g)).toBeNull();
    expect(motivoNoEditable(p, p.muros.find(m => m.id === 'M1')!, g)).toMatch(/fuera del grupo/);
    expect(motivoNoEditable(p, p.muros.find(m => m.id === 'M1')!, null)).toBeNull();
  });
});

describe('copias vinculadas: girar o espejar una copia entera', () => {
  it('no cambia el original ni avisa que hay que actualizar las copias', async () => {
    const { aplicar, cajaSel } = await import('./colocar');
    const p = ejemploGuia();
    const g = agruparNodos(p, ['M8', 'M9', 'M10'], [], null, 'G') as { id: string };
    const c = copiarNodo(p, g.id, 10, 0, true) as { id: string };
    for (const op of [{ t: 'girar', q: 1 }, { t: 'espejar', eje: 'x' }, { t: 'girar', q: 3 }] as const) {
      const prev = clon(p), k = cajaSel(p, { m: [], g: [c.id] }), ctr = { x: k.cx, y: k.cy };
      aplicar(p, { m: [], g: [c.id] }, op.t === 'girar' ? { t: 'girar', c: ctr, q: op.q } : { t: 'espejar', eje: op.eje, c: ctr });
      expect(sincronizarComponentes(prev, p)).toEqual([]);
    }
    const orig = ejemploGuia().muros.filter(m => ['M8', 'M9', 'M10'].includes(m.id)).map(m => [m.id, m.dir, m.x, m.y]);
    expect(murosDe(p, g.id).map(m => [m.id, m.dir, m.x, m.y])).toEqual(orig);
  });
});

import { envolverPiezas, motivoNoEditable as _mne } from './grupos';
import { piezaTipo as _pt } from './piezasTipo';
describe('piezas armadas como grupos cerrados', () => {
  it('una pieza insertada (m.grupo) queda en su grupo del Esquema: no se edita un muro suelto sin entrar', () => {
    const p = ejemploGuia();
    p.muros = [];
    const ms = _pt('C', { h: 4, b: 2, e: 0.2, giro: 0 }, 0, 0, new Set());
    ms.forEach(m => { m.grupo = 'P1'; });
    p.muros = ms;
    expect(_mne(p, p.muros[0], null)).toBeNull();          // antes: se podía editar suelto
    expect(envolverPiezas(p)).toBe(1);
    expect(_mne(p, p.muros[0], null)).toMatch(/entrá al grupo/);
    const g = p.muros[0].gd!;
    expect(_mne(p, p.muros[0], g)).toBeNull();             // adentro sí
    expect(envolverPiezas(p)).toBe(0);                      // no lo envuelve dos veces
  });
});

import { protegerFijos, muroFijo } from './grupos';
describe('grupo fijo en su lugar 📌', () => {
  it('no se mueve ni gira, pero sí cambia de medidas', () => {
    const p = ejemploGuia();
    const r = agruparNodos(p, ['M1', 'M2'], [], null, 'Fijo');
    if ('error' in r) throw new Error(r.error);
    grupoPorId(p, r.id)!.fijo = true;
    expect(muroFijo(p, p.muros.find(m => m.id === 'M1')!)).not.toBeNull();
    const previo = JSON.parse(JSON.stringify(p));
    moverNodo(p, r.id, 3, 0);
    expect(protegerFijos(previo, p)).toBe(2);
    expect(p.muros.find(m => m.id === 'M1')!.x).toBe(previo.muros.find((m: { id: string }) => m.id === 'M1').x);
    const prev2 = JSON.parse(JSON.stringify(p));
    p.muros.find(m => m.id === 'M1')!.espesor = 0.3;
    expect(protegerFijos(prev2, p)).toBe(0);
    expect(p.muros.find(m => m.id === 'M1')!.espesor).toBe(0.3);
  });
});

describe('desagrupar más fácil', async () => {
  const { desagruparTodo, desagruparVarios } = await import('./grupos');
  const { ejemploGuia } = await import('./modelo');
  it('«desagrupar todo» suelta también los grupos de adentro; «varios» deshace cada uno', () => {
    const p = ejemploGuia();
    const ids = p.muros.slice(0, 4).map(m => m.id);
    const a = agruparNodos(p, ids.slice(0, 2), [], null) as { id: string };
    const b = agruparNodos(p, ids.slice(2, 4), [], null) as { id: string };
    const top = agruparNodos(p, [], [a.id, b.id], null) as { id: string };
    expect(desagruparTodo(p, top.id)).toBeNull();
    expect(p.grupos ?? []).toHaveLength(0);
    expect(p.muros.some(m => m.gd)).toBe(false);
    const c = agruparNodos(p, ids.slice(0, 2), [], null) as { id: string };
    const d = agruparNodos(p, ids.slice(2, 4), [], null) as { id: string };
    expect(desagruparVarios(p, [c.id, d.id])).toEqual({ hechos: 2, error: null });
    expect(p.grupos ?? []).toHaveLength(0);
  });
});

describe('grupos en círculo (la app quedaba colgada al elegir o copiar)', () => {
  it('subgrupos termina aunque un grupo sea su propio padre o dos lo sean uno del otro, y el lector corta el círculo', async () => {
    const { ejemploPlanta34 } = await import('./ejemplo34');
    const { subgrupos, cortarCiclosGrupos } = await import('./grupos');
    const { leerProyecto } = await import('./lector');
    const p = ejemploPlanta34();
    const [a, b] = p.grupos!;
    a.padre = a.id;
    expect(subgrupos(p, a.id)).toEqual([a.id]);
    a.padre = b.id; b.padre = a.id;
    expect(new Set(subgrupos(p, a.id))).toEqual(new Set([a.id, b.id]));
    const r = leerProyecto(JSON.stringify(p));
    expect(r.ok).toBe(true);
    if (r.ok) expect(cortarCiclosGrupos(r.proyecto)).toBe(0);
  });
});
