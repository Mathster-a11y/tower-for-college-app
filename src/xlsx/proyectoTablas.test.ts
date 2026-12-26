import { describe, expect, it } from 'vitest';
import { ejemploAsimetrico, ejemploGuia, type Proyecto } from '../engine/modelo';
import { ejemploPlanta34 } from '../engine/ejemplo34';
import { torresPrueba, torreQueGira } from '../engine/torresPrueba';
import { agruparNodos, copiarNodo, hacerComponente } from '../engine/grupos';
import { piezaTipo } from '../engine/piezasTipo';
import { ponerPerfil } from '../engine/perfil';
import { proyectoDesdeTablas, tablasProyecto } from './proyectoTablas';
import { escribirLibro, leerLibro } from './tablas';
import { leerProyecto } from '../engine/lector';

/** el proyecto sin claves vacías (undefined, null) ni marcas falsas opcionales, para comparar */
const canon = (p: Proyecto) => JSON.parse(JSON.stringify(p, (k, v) => (v === null || v === undefined || (v === false && ['bloq', 'oculto', 'portico', 'espejo'].includes(k)) ? undefined : v)));

async function idaYVuelta(p: Proyecto) {
  const tablas = tablasProyecto(p);
  const hojas = await leerLibro(await escribirLibro(tablas));
  // la base es otro proyecto: todo tiene que salir de las tablas
  const r = proyectoDesdeTablas(hojas, { ...ejemploAsimetrico(), calculo: null });
  expect(r).not.toBeNull();
  expect(r!.avisos).toEqual([]);
  // lo que sale de las tablas pasa el lector único sin errores ni reparaciones
  const l = leerProyecto(r!.proyecto);
  expect(l.ok ? l.avisos.filter(a => !/ningún piso/.test(a)) : l.errores).toEqual([]);   // el proyecto «completo» tiene a propósito un muro que no está en ningún piso
  return r!.proyecto;
}

/** proyecto con todo lo que se puede dibujar: grupos, componentes, piezas tipo, perfil, vanos, contornos, cotas y guías */
function completo(): Proyecto {
  const p = ejemploGuia();
  const a = agruparNodos(p, ['M5', 'M6', 'M7'], [], null, 'Núcleo');
  if ('error' in a) throw new Error(a.error);
  hacerComponente(p, a.id);
  const c = copiarNodo(p, a.id, 0, 6, true);
  if ('error' in c) throw new Error(c.error);
  p.grupos!.find(g => g.id === a.id)!.bloq = true;
  p.muros.push(...piezaTipo('C', { h: 3, b: 1.5, e: 0.2, giro: 90, espejo: true, bS: 1.2 }, 5, -5, new Set(p.muros.map(m => m.id))));
  const base = { id: 'P1', dir: 'Y' as const, x: -6, y: 6, largo: 1, espesor: 1, llega: true, areaInf: 4, piezaA: 'P1', pegadoA: '', piezaB: 'P1B', pegadoB: '' };
  p.muros.push(ponerPerfil(base, { v: [{ x: 0, y: 0 }, { x: 2, y: 0, b: 0.4 }, { x: 2, y: 1, c1: { x: 2.5, y: 1.2 }, c2: { x: 1.5, y: 1.4 } }, { x: 0, y: 1.5 }], huecos: [[{ x: 0.5, y: 0.5 }, { x: 1, y: 0.5 }, { x: 1, y: 0.8 }]] }));
  p.muros[0].vano = { con: 'M2', ancho: 1.2, tipo: 'dintel' };
  p.muros[1].rolA = 'ala sup.'; p.muros[1].portico = true; p.muros[1].zDesde = p.niveles[2].cota; p.muros[1].zHasta = 17.3;
  p.muros[2].tipo = 'tubo-rect'; p.muros[2].ladoY = 2.5;
  p.muros[0].espesores = [{ desde: p.niveles[8].cota, e: 0.15 }, { desde: p.niveles[3].cota, e: 0.12 }];
  p.niveles[0].silueta = [{ x: -10, y: -6 }, { x: 10, y: -6, b: 0.2 }, { x: 10, y: 6 }, { x: -10, y: 6 }];
  p.niveles[1].carpinteria = [{ x: -9, y: -5 }, { x: 9, y: -5 }, { x: 9, y: 5 }, { x: -9, y: 5 }];
  p.huecosLosa = [{ id: 'H1', nombre: 'Ascensor', v: [{ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 2, y: 2 }, { x: 0, y: 2 }], zDesde: 0.2 }];
  p.caminos = [{ id: 'C1', nombre: 'Arco', cerrado: false, v: [{ x: 0, y: 0, b: 0.5 }, { x: 4, y: 0 }] }];
  p.cotas = [{ id: 'K1', tipo: 'h', d: 1.5, a: { x: -4, y: 2, ref: { id: 'M5', k: 1 } }, b: { x: 4, y: 2 } }];
  p.guias = [{ id: 'L1', t: 'recta', p: { x: 0, y: 0 }, ang: 90, eje: 'A', deEjes: true }, { id: 'L2', t: 'circulo', c: { x: 1, y: 1 }, r: 3 }];
  p.tangencias = [{ id: 't1', pieza: { t: 'camino', id: 'C1' }, que: 'circulo', cota: 0, nivel: 'PB', cs: [{ k: 'tangente', a: 'g:L2', en: { x: 4, y: 1 } }, { k: 'punto', p: { x: 0, y: 0 } }, { k: 'radio', r: 2.5 }], lados: [1] }];
  p.areasAuto = p.niveles[3].cota;
  p.lofts = [{ id: 'LF1', cotas: [p.niveles[6].cota, p.niveles[2].cota], tipo: 'suave', giro: 15 }, { id: 'LF2', cotas: [p.niveles[9].cota, p.niveles[8].cota, p.niveles[7].cota], bl: false }];
  p.juntas = { 'M5|M6': 'pasaA', 'M8|M9': 'inglete' };
  p.exo = { tipo: 'E', separacion: 1.5, modulo: 5, columna: { b: 0.6, e: 0.04 }, diagonal: { b: 0.35, e: 0.016 }, viga: { b: 0.45, e: 0.025 }, E: 2.1e7, sigmaAdm: 14000, limiteH: 1000,
    uniones: { columna: 'articulada', base: 'articulada' }, viento: 'fachada', pesoPropio: false, pisoInicio: 2, mastil: { b: 1.2, e: 0.05 }, barras: { C3: { relA: true, sec: { b: 0.3, e: 0.0125 } }, D2: { quitar: true } }, nuevas: [{ clase: 'diagonal', a: [-9, 6], b: [9, 12] }] };
  p.perfilTorre = { puntos: [{ h: 0, fx: 1 }, { h: 0.5, fx: 1.1, fy: 0.9, dx: 1 }, { h: 1, fx: 0.7 }], suave: true, giro: 30 };
  p.carpinteriaRetiro = 0.3;
  p.paneleria = { modulo: 1.5, antepecho: 0.9, intermedios: 1, regla: 'fijo', origen: 'inicio', desfase: 0.25, alabeoMax: 0.015, caras: [{ id: '270°·0°·8.0', tipo: 'opaca' }, { id: '0°·0°·10.0', modulo: 2 }], dintel: 0.45, parteluces: 2, marco: { cara: 0.06, prof: 0.15 } };
  p.niveles[2].carpManual = true; p.niveles[2].carpVoladizo = true;
  p.carpinteriaFija = true;
  p.envolvente = { planta: [{ x: -9, y: -7 }, { x: 9, y: -7, b: 0.3 }, { x: 9, y: 7 }, { x: -9, y: 7 }], perfil: { puntos: [{ h: 0, fx: 1 }, { h: 1, fx: 0.8 }] }, planos: [{ id: 'P1', eje: 'x', a: { w: -10, z: 30 }, b: { w: 10, z: 50 } }] };
  p.carpinteriaTramos = [{ desde: 0, modo: 'sin' }, { desde: 3, modo: 'losa', retiro: 0.3, forma: 'plana' }, { desde: 40, modo: 'continua', retiro: 0.25, forma: 'curva' }];
  p.exo!.zonas = [{ desde: 0, tipo: 'E' }, { desde: 30, tipo: 'A', modulo: 6, vanos: 2 }];
  p.nombre = 'Torre «completa» & cía'; p.alumno = 'Ana';
  return p;
}

describe('la planilla alcanza sola para rearmar la torre', () => {
  it('proyecto con grupos, componentes, piezas tipo, perfil, vanos, contornos, cotas y guías', async () => {
    const p = completo();
    expect(p.grupos!.length).toBeGreaterThanOrEqual(2);
    expect(p.muros.some(m => m.perfil?.huecos?.length && m.pieza === undefined)).toBe(true);
    expect(p.muros.some(m => m.pieza?.med.espejo)).toBe(true);
    expect(canon(await idaYVuelta(p))).toEqual(canon(p));
  });
  it('ejemplos y torres de prueba', async () => {
    for (const p of [ejemploGuia(), ejemploAsimetrico(), ejemploPlanta34(), ...torresPrueba(), torreQueGira()]) expect(canon(await idaYVuelta(p))).toEqual(canon(p));
  });
  it('se puede editar a mano: cambiar un largo y el nombre del nivel en «Hasta»', async () => {
    const p = ejemploGuia();
    const tablas = tablasProyecto(p);
    const muros = tablas.find(t => t.nombre === 'T3D Muros')!;
    muros.filas[1][4] = 7.5;
    muros.filas[1][15] = p.niveles[2].nombre;
    const r = proyectoDesdeTablas(await leerLibro(await escribirLibro(tablas)), ejemploGuia())!;
    expect(r.proyecto.muros[0].largo).toBe(7.5);
    expect(r.proyecto.muros[0].zHasta).toBe(p.niveles[2].cota);
  });
});

describe('escribir la planilla del curso y volver a abrirla', () => {
  it('la torre sale igual de las hojas «T3D …» (sin usar el JSON)', async () => {
    const { readFileSync } = await import('node:fs');
    const { escribirPlanilla, leerPlanilla } = await import('./planilla');
    const { aPlanilla } = await import('../engine/mapping');
    const { calcularPlanilla } = await import('../engine/planilla');
    const JSZip = (await import('jszip')).default;
    const p = completo();
    const d = aPlanilla(p).datos;
    const libro = await escribirPlanilla(readFileSync('src/assets/planilla_virgen.xlsx'), d, calcularPlanilla(d), p);
    // se borra el JSON de respaldo: tiene que alcanzar con las tablas
    const zip = await JSZip.loadAsync(libro);
    const wb = await zip.file('xl/workbook.xml')!.async('string');
    expect(wb).toContain('T3D Contornos');
    const sinJson = await zip.generateAsync({ type: 'uint8array' });
    for (const f of Object.keys(zip.files)) {
      const s = f.endsWith('.xml') && f.includes('worksheets/sheet') ? await zip.file(f)!.async('string') : '';
      if (s.includes('T3D-JSON')) zip.file(f, s.replace(/<sheetData>[\s\S]*<\/sheetData>/, '<sheetData/>'));
    }
    const r = await leerPlanilla(await zip.generateAsync({ type: 'uint8array' }));
    expect(r.avisos).toEqual([]);
    expect(canon(r.proyecto!)).toEqual(canon(p));
    void sinJson;
  });
});

import { ejemploHancock } from '../engine/ejemplosExo';
describe('niveles agrupados', () => {
  it('los pisos reales de cada nivel van y vuelven por «T3D Niveles»', async () => {
    const p = ejemploHancock();
    const t = tablasProyecto(p).find(x => x.nombre === 'T3D Niveles')!;
    expect(t.filas[0]).toContain('Pisos reales');
    const r = proyectoDesdeTablas(await leerLibro(await escribirLibro(tablasProyecto(p))), ejemploGuia())!;
    expect(r.proyecto.niveles.map(n => n.pisos ?? 1)).toEqual(p.niveles.map(n => n.pisos ?? 1));
    expect(r.proyecto.niveles.filter(n => n.cota > 0).reduce((a, n) => a + (n.pisos ?? 1), 0)).toBe(99);
  });
});

describe('aberturas en T3D Muros', () => {
  it('puertas y ventanas van y vuelven (con la cara del núcleo)', async () => {
    const p = ejemploGuia();
    p.muros[0].aberturas = [{ s: 0.5, ancho: 0.9, desde: 0, alto: 2.1 }, { s: -1.2, ancho: 1.2, desde: 0.9, alto: 1.2 }];
    p.muros[1].refLado = -1;
    const r = proyectoDesdeTablas(await leerLibro(await escribirLibro(tablasProyecto(p))), ejemploGuia())!;
    expect(r.proyecto.muros[0].aberturas).toEqual(p.muros[0].aberturas);
    expect(r.proyecto.muros[1].refLado).toBe(-1);
  });
});

describe('exoesqueleto y torre inclinada en las tablas', () => {
  it('los ejemplos reales del exo y una torre inclinada vuelven iguales (T3D Exo, corrimientos y perfil)', async () => {
    const { ejemploHearst, ejemploHancock } = await import('../engine/ejemplosExo');
    const { aplicarPerfil, formaPerfil, medidasNiveles } = await import('../engine/perfilTorre');
    for (const p of [ejemploHearst(), ejemploHancock()]) {
      const r = proyectoDesdeTablas(await leerLibro(await escribirLibro(tablasProyecto(p))), ejemploGuia())!;
      expect(r.proyecto.exo).toEqual(p.exo);
    }
    // las losas apoyadas en el exo (franja, peso y sobrecarga)
    const conLosas = ejemploHearst(); conLosas.exo!.losas = { franja: 6, qD: 0.45, qL: 0.25 };
    const rl = proyectoDesdeTablas(await leerLibro(await escribirLibro(tablasProyecto(conLosas))), ejemploGuia())!;
    expect(rl.proyecto.exo!.losas).toEqual({ franja: 6, qD: 0.45, qL: 0.25 });
    // ficha F: núcleo con outriggers
    const outr = ejemploGuia(); outr.exo = { ...ejemploHearst().exo!, tipo: 'F', nucleo: 9, outriggers: [20.5, 41], cinturon: false, columnasCara: 6, notas: undefined, cortes: undefined, pasoH: undefined };
    const ro = proyectoDesdeTablas(await leerLibro(await escribirLibro(tablasProyecto(outr))), ejemploGuia())!;
    expect(ro.proyecto.exo).toEqual(outr.exo);
    // columnas compuestas: el relleno de la columna y el de un tramo vuelven
    const comp = ejemploGuia(); comp.exo = { ...outr.exo!, columna: { b: 0.8, e: 0.03, relleno: 45 }, tramos: [{ clase: 'columna', desde: 30, sec: { b: 0.6, e: 0.025, relleno: 45 } }] };
    const rc = proyectoDesdeTablas(await leerLibro(await escribirLibro(tablasProyecto(comp))), ejemploGuia())!;
    expect(rc.proyecto.exo!.columna).toEqual({ b: 0.8, e: 0.03, relleno: 45 });
    expect(rc.proyecto.exo!.tramos).toEqual(comp.exo.tramos);
    // qué contorno sigue el exo (el del exo y el de la malla) vuelve
    const sig = ejemploGuia(); sig.exo = { ...outr.exo!, tipo: 'M', sigue: 'losas', malla: { patron: 'diagrid', nudos: 18, sigue: 'carpinteria' } };
    const rs = proyectoDesdeTablas(await leerLibro(await escribirLibro(tablasProyecto(sig))), ejemploGuia())!;
    expect(rs.proyecto.exo!.sigue).toBe('losas');
    const lad = ejemploGuia(); lad.exo = { ...sig.exo, lado: 'dentro' };
    expect(proyectoDesdeTablas(await leerLibro(await escribirLibro(tablasProyecto(lad))), ejemploGuia())!.proyecto.exo!.lado).toBe('dentro');
    expect(rs.proyecto.exo!.malla!.sigue).toBe('carpinteria');
    // ficha T: tubo en tubo, con su paso y la eficiencia de las alas
    const tt = ejemploGuia(); tt.exo = { ...outr.exo!, tipo: 'T', pasoCol: 2.5, alaTubo: 0.7 };
    const rt = proyectoDesdeTablas(await leerLibro(await escribirLibro(tablasProyecto(tt))), ejemploGuia())!;
    expect(rt.proyecto.exo).toEqual(tt.exo);
    const g = ejemploGuia(), ms = medidasNiveles(g), H = Math.max(...ms.map(m => m.z)), b = ms.find(m => m.z === 0)!;
    const pf = formaPerfil('inclinada', b.B, b.L, H), inc = { ...g, niveles: aplicarPerfil(g, pf).niveles, perfil: pf };
    const r = proyectoDesdeTablas(await leerLibro(await escribirLibro(tablasProyecto(inc))), ejemploGuia())!;
    expect(r.proyecto.niveles.map(n => n.dy ?? 0)).toEqual(inc.niveles.map(n => n.dy ?? 0));
    expect(r.proyecto.perfil).toEqual(pf);
  });
});
