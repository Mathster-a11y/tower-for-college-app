import { describe, expect, it } from 'vitest';
import { ejemploGuia, losasDeNivel, type Muro, type Proyecto } from './modelo';
import { agrandar, areaForma, avisosEntrepiso, contornoForma, contornoViga, cotasAbaco, cotasCapitel, cotasViga, distanciaViga, ejeViga, entrepisoValido, largoViga, medioViga, nombresEntrepiso, pesoEntrepisoNivel, vigasDeBorde, type Viga } from './entrepiso';
import { cargaPermanenteEn, cargaPermanenteMedia } from './losasTipo';
import { formaColumna } from './renumerar';
import { acopleDePieza } from './acopleCalados';

const columna = (base: Muro, id: string, x: number, y: number, D: number): Muro =>
  ({ ...base, id, x, y, largo: D, espesor: D / 2, tipo: 'tubo-circ', piezaA: '', piezaB: '', pegadoA: '', pegadoB: '', aberturas: undefined, zDesde: null, zHasta: null });

describe('entrepiso: vigas, ábacos y capiteles (estructura secundaria, etapas 2 y 3)', () => {
  it('cotas de cada tipo de viga respecto del NPT y de la losa', () => {
    const cerca = (xs: number[]) => xs.map(x => expect.closeTo(x, 9));
    const v: Viga = { id: 'v1', a: { x: 0, y: 0 }, b: { x: 6, y: 0 }, tipo: 'descolgada', ancho: 0.2, alto: 0.6 };
    expect(cotasViga(v, 10, 0.2)).toEqual(cerca([9.4, 10]));
    expect(cotasViga({ ...v, tipo: 'invertida', alto: 0.9 }, 10, 0.2)).toEqual(cerca([9.8, 10.7]));
    expect(cotasViga({ ...v, tipo: 'plana', ancho: 0.6 }, 10, 0.2)).toEqual(cerca([9.8, 10]));
    const ab = { id: 'ab1', columna: 'C1', forma: 'columna' as const, a: 2, b: 2, espesor: 0.15 };
    expect(cotasAbaco(ab, 10, 0.2)[0]).toBeCloseTo(9.65, 9);
    // el capitel va debajo del ábaco; sin ábaco, debajo de la losa
    expect(cotasCapitel({ id: 'k1', columna: 'C1', alto: 0.5, vuelo: 0.3 }, 10, 0.2, ab)).toEqual([9.65 - 0.5, 9.65].map(x => expect.closeTo(x, 9)));
    expect(cotasCapitel({ id: 'k1', columna: 'C1', alto: 0.5, vuelo: 0.3 }, 10, 0.2, null)[1]).toBeCloseTo(9.8, 9);
  });

  it('las formas agrandadas conservan la forma de la columna: cono, pirámide y polígono con lados paralelos', () => {
    expect(agrandar({ forma: 'circular', D: 0.5 }, 0.3)).toEqual({ forma: 'circular', D: expect.closeTo(1.1, 9) });
    expect(agrandar({ forma: 'rectangular', ax: 0.4, ay: 0.6 }, 0.1)).toEqual({ forma: 'rectangular', ax: expect.closeTo(0.6, 9), ay: expect.closeTo(0.8, 9) });
    // hexágono: la apotema crece lo mismo que el vuelo
    const h = { forma: 'poligonal' as const, n: 6, D: 0.6, giro: 0 }, g = agrandar(h, 0.1);
    const apotema = (D: number) => (D / 2) * Math.cos(Math.PI / 6);
    expect(g.forma === 'poligonal' && apotema(g.D) - apotema(h.D)).toBeCloseTo(0.1, 9);
    expect(contornoForma(h, 0, 0)).toHaveLength(6);
    expect(areaForma({ forma: 'circular', D: 1 })).toBeCloseTo(Math.PI / 4, 9);
  });

  it('el peso del entrepiso: vigas fuera de la losa, ábaco sin la columna y tronco de cono del capitel', () => {
    const p = ejemploGuia();
    const c = columna(p.muros[0], 'C1', 0, 0, 0.5);
    p.muros.push(c);
    expect(formaColumna(c)?.forma).toBe('circular');
    const n = p.niveles.find(x => x.cota > 0 && losasDeNivel(x) > 0)!, e = 0.2;
    p.entrepiso = { vigas: [{ id: 'v1', a: { x: -3, y: 0 }, b: { x: 3, y: 0 }, tipo: 'descolgada', ancho: 0.2, alto: 0.6 }, { id: 'v2', a: { x: 0, y: -3 }, b: { x: 0, y: 3 }, tipo: 'plana', ancho: 0.6, alto: 0.2 }],
      abacos: [{ id: 'ab1', columna: 'C1', forma: 'columna', a: 2, b: 2, espesor: 0.15 }], capiteles: [{ id: 'k1', columna: 'C1', alto: 0.5, vuelo: 0.3 }] };
    const w = pesoEntrepisoNivel(p, n, e);
    // viga descolgada: 2,4 · 0,2 · (0,6 − 0,2) · 6; la plana ya está en la losa
    expect(w.vigas).toBeCloseTo(2.4 * 0.2 * 0.4 * 6 * losasDeNivel(n), 9);
    // ábaco circular de 2 m menos la columna de 0,5 m
    expect(w.abacos).toBeCloseTo(2.4 * (Math.PI / 4) * (4 - 0.25) * 0.15 * losasDeNivel(n), 9);
    // capitel: tronco de cono de r 0,25 a 0,55 y 0,5 m de alto, menos el cilindro de la columna
    const r1 = 0.25, r2 = 0.55, V = (Math.PI * 0.5 / 3) * (r1 * r1 + r2 * r2 + r1 * r2) - Math.PI * r1 * r1 * 0.5;
    expect(w.capiteles).toBeCloseTo(2.4 * V * losasDeNivel(n), 9);
    // la carga permanente del nivel sube en el peso del entrepiso repartido en su losa
    const D = cargaPermanenteEn(p, n.cota);
    const sin = { ...p, entrepiso: null };
    expect(D).toBeGreaterThan(cargaPermanenteEn(sin, n.cota));
    expect(cargaPermanenteMedia(p)).toBeGreaterThan(cargaPermanenteMedia(sin));
    // sin entrepiso, todo como antes
    expect(cargaPermanenteEn(sin, n.cota)).toBe(0.7);
  });

  it('desde y hasta: el elemento solo pesa en sus niveles; la columna tiene que llegar a la losa', () => {
    const p = ejemploGuia();
    p.muros.push(columna(p.muros[0], 'C1', 0, 0, 0.5));
    const conLosa = p.niveles.filter(n => losasDeNivel(n) > 0 && n.cota > 0).sort((a, b) => a.cota - b.cota);
    const z1 = conLosa[1].cota;
    p.entrepiso = { vigas: [{ id: 'v1', a: { x: -3, y: 0 }, b: { x: 3, y: 0 }, tipo: 'descolgada', ancho: 0.2, alto: 0.6, zDesde: z1, zHasta: z1 }] };
    expect(pesoEntrepisoNivel(p, conLosa[0], 0.2).total).toBe(0);
    expect(pesoEntrepisoNivel(p, conLosa[1], 0.2).total).toBeGreaterThan(0);
    // un capitel en una columna que termina debajo de esa losa no pesa
    p.muros.find(m => m.id === 'C1')!.zHasta = conLosa[0].cota;
    p.entrepiso = { capiteles: [{ id: 'k1', columna: 'C1', alto: 0.5, vuelo: 0.3 }] };
    expect(pesoEntrepisoNivel(p, conLosa[0], 0.2).total).toBeGreaterThan(0);
    expect(pesoEntrepisoNivel(p, conLosa[1], 0.2).total).toBe(0);
  });

  it('nombres en orden de lectura y avisos de apoyo y de capitel más ancho que el ábaco', () => {
    const p = ejemploGuia();
    p.muros.push(columna(p.muros[0], 'C1', 0, 0, 0.5));
    p.entrepiso = {
      vigas: [{ id: 'b', a: { x: 0, y: -5 }, b: { x: 4, y: -5 }, tipo: 'descolgada', ancho: 0.2, alto: 0.6 }, { id: 'a', a: { x: 0, y: 5 }, b: { x: 4, y: 5 }, tipo: 'descolgada', ancho: 0.2, alto: 0.6 }],
      abacos: [{ id: 'ab1', columna: 'C1', forma: 'columna', a: 0.8, b: 0.8, espesor: 0.15 }], capiteles: [{ id: 'k1', columna: 'C1', alto: 0.5, vuelo: 0.3 }],
    };
    const nom = nombresEntrepiso(p);
    expect(nom.get('a')).toBe('V1');      // la de arriba primero
    expect(nom.get('b')).toBe('V2');
    const av = avisosEntrepiso(p, [{ x: 0, y: 5, ax: 0.3, ay: 0.3 }], () => 0.2);
    expect(av.some(t => t.startsWith('V1: una punta no apoya'))).toBe(true);
    expect(av.some(t => t.startsWith('V2: ninguna punta apoya'))).toBe(true);
    expect(av.some(t => t.includes('más ancho que el ábaco'))).toBe(true);
  });
});

describe('vigas curvas: un arco por la flecha', () => {
  const v = (flecha: number | null): Viga => ({ id: 'v1', a: { x: 0, y: 0 }, b: { x: 10, y: 0 }, tipo: 'descolgada', ancho: 0.2, alto: 0.6, flecha });
  it('recta sin flecha: el eje son las dos puntas y el contorno las cuatro esquinas de antes', () => {
    expect(ejeViga(v(null))).toEqual([{ x: 0, y: 0 }, { x: 10, y: 0 }]);
    expect(contornoViga(v(0))).toEqual([{ x: 0, y: 0.1 }, { x: 10, y: 0.1 }, { x: 10, y: -0.1 }, { x: 0, y: -0.1 }]);
    expect(largoViga(v(null))).toBeCloseTo(10, 9);
  });
  it('la flecha pasa por el medio del arco, a la izquierda si es positiva; el largo es el del arco', () => {
    for (const s of [2, -2, 5]) {
      const e = ejeViga(v(s)), m = medioViga(v(s));
      expect(m.x).toBeCloseTo(5, 9); expect(m.y).toBeCloseTo(s, 9);
      // todos los puntos del eje a la misma distancia del centro y del lado de la flecha
      const r = (25 + s * s) / (2 * Math.abs(s)), cy = s - Math.sign(s) * r;
      e.forEach(q => { expect(Math.hypot(q.x - 5, q.y - cy)).toBeCloseTo(r, 9); expect(q.y * Math.sign(s)).toBeGreaterThanOrEqual(-1e-9); });
      expect(e[0]).toEqual({ x: 0, y: 0 }); expect(e.at(-1)).toEqual({ x: 10, y: 0 });
      expect(Math.min(...e.map(q => Math.hypot(q.x - m.x, q.y - m.y)))).toBeLessThan(0.3);
      const barre = 4 * Math.atan(Math.abs(s) / 5);
      expect(largoViga(v(s))).toBeCloseTo(r * barre, 9);
    }
    // medio círculo: flecha = media cuerda → largo π·5
    expect(largoViga(v(5))).toBeCloseTo(Math.PI * 5, 9);
    // más que media cuerda se acota
    expect(largoViga(v(9))).toBeCloseTo(Math.PI * 5, 9);
  });
  it('el contorno curvo es una tira de dos bordes a medio ancho, y la viga se elige tocando su arco', () => {
    const c = contornoViga(v(2)), k = c.length / 2, e = ejeViga(v(2));
    expect(k).toBe(e.length);
    const r = 29 / 4, cy = 2 - r;
    c.slice(0, k).forEach(q => expect(Math.hypot(q.x - 5, q.y - cy)).toBeCloseTo(r + 0.1, 6));
    c.slice(k).forEach(q => expect(Math.hypot(q.x - 5, q.y - cy)).toBeCloseTo(r - 0.1, 6));
    expect(distanciaViga({ x: 5, y: 2 }, v(2))).toBeLessThan(0.01);
    expect(distanciaViga({ x: 5, y: 0 }, v(2))).toBeGreaterThan(1.9);
  });
  it('pesa por el largo del arco, y no acopla tabiques', () => {
    const p = { niveles: [{ nombre: 'P1', cota: 3, h: 3 }], muros: [], entrepiso: { vigas: [v(2)] } } as unknown as Proyecto;
    const g = pesoEntrepisoNivel(p, p.niveles[0], 0.2);
    expect(g.vigas).toBeCloseTo(2.4 * 0.2 * 0.4 * largoViga(v(2)), 9);
    expect(entrepisoValido({ vigas: [v(2)] })).toBe(true);
    expect(entrepisoValido({ vigas: [{ ...v(2), flecha: 'x' }] })).toBe(false);
  });
});

describe('justificación y vigas de borde', () => {
  const v = (justif: 'eje' | 'izq' | 'der' | null, flecha: number | null = null): Viga => ({ id: 'v1', a: { x: 0, y: 0 }, b: { x: 10, y: 0 }, tipo: 'descolgada', ancho: 0.3, alto: 0.6, flecha, justif });
  it('la línea dibujada es el eje o una cara: la viga queda a la izquierda o a la derecha', () => {
    const ys = (j: 'eje' | 'izq' | 'der' | null) => contornoViga(v(j)).map(q => +q.y.toFixed(6) + 0);
    expect(ys(null)).toEqual([0.15, 0.15, -0.15, -0.15]);
    expect(ys('izq')).toEqual([0.3, 0.3, 0, 0]);
    expect(ys('der')).toEqual([0, 0, -0.3, -0.3]);
    // curva: el borde de la línea dibujada queda sobre el arco
    const r = (25 + 4) / 4, cy = 2 - r, c = contornoViga(v('izq', 2)), k = c.length / 2;
    c.slice(k).forEach(q => expect(Math.hypot(q.x - 5, q.y - cy)).toBeCloseTo(r, 6));
    c.slice(0, k).forEach(q => expect(Math.hypot(q.x - 5, q.y - cy)).toBeCloseTo(r + 0.3, 6));
    expect(entrepisoValido({ vigas: [v('izq')] })).toBe(true);
    expect(entrepisoValido({ vigas: [{ ...v('izq'), justif: 'arriba' }] })).toBe(false);
  });
  it('vigas de borde: una por lado, hacia adentro, y los arcos con su flecha', () => {
    // un cuadrado de 10 antihorario con el lado de arriba en arco hacia afuera (medio círculo: bulge 1)
    const sil = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10, b: 1 }, { x: 0, y: 10 }];
    const vs = vigasDeBorde(sil, 0.2, 0.5, 'descolgada');
    expect(vs).toHaveLength(4);
    expect(vs.every(x => x.justif === 'izq')).toBe(true);
    // el arco de (10,10) a (0,10) es antihorario: sale hacia arriba (afuera), a la derecha de su sentido
    const arco = vs[2];
    expect(medioViga({ id: '', ...arco }).y).toBeCloseTo(15, 6);
    expect(largoViga({ id: '', ...arco })).toBeCloseTo(Math.PI * 5, 6);
    // el mismo contorno en sentido horario: la viga queda a la derecha
    expect(vigasDeBorde([...sil].reverse().map(p => ({ x: p.x, y: p.y })), 0.2, 0.5, 'descolgada')[0].justif).toBe('der');
  });
});

describe('vigas de acople (opción): una viga entre dos tabiques en línea de la misma pieza es una fila de dinteles', () => {
  it('con la opción prendida acopla; apagada o fuera de línea, no', () => {
    const p = ejemploGuia(), base = p.muros[0];
    // dos tabiques en y (viento A), en línea sobre x = 0, con 2 m entre los dos
    const t1: Muro = { ...base, id: 'T1a', dir: 'Y', x: 0, y: -3, largo: 4, espesor: 0.25, tipo: 'tabique', aberturas: undefined, vano: undefined, piezaA: 'Z', piezaB: '' };
    const t2: Muro = { ...t1, id: 'T1b', y: 3 };
    p.muros = [t1, t2];
    p.entrepiso = { vigas: [{ id: 'v1', a: { x: 0, y: -1 }, b: { x: 0, y: 1 }, tipo: 'descolgada', ancho: 0.25, alto: 0.7 }] };
    expect(acopleDePieza(p, [t1, t2], 'A')).toBeNull();          // apagada
    p.entrepiso.acoplarVigas = true;
    const ac = acopleDePieza(p, [t1, t2], 'A')!;
    expect(ac).not.toBeNull();
    expect(ac.dinteles).toHaveLength(1);
    expect(ac.dinteles[0].b).toBeCloseTo(2, 9);
    expect(ac.dinteles[0].d).toBeCloseTo(0.7, 9);
    expect(ac.Jef).toBeGreaterThan(ac.Jsueltos);
    expect(ac.Jef).toBeLessThan(ac.Jneta);
    // una viga más alta acopla más
    p.entrepiso.vigas![0].alto = 1.2;
    expect(acopleDePieza(p, [t1, t2], 'A')!.Jef).toBeGreaterThan(ac.Jef);
    // en el otro viento la viga no está en el sentido del viento: no acopla
    expect(acopleDePieza(p, [t1, t2], 'B')).toBeNull();
  });
});

describe('entrepiso en el Excel del proyecto y en el lector', () => {
  it('vigas, ábacos, capiteles y la opción de acople van y vuelven', async () => {
    const { proyectoDesdeTablas, tablasProyecto } = await import('../xlsx/proyectoTablas');
    const { escribirLibro, leerLibro } = await import('../xlsx/tablas');
    const { entrepisoValido } = await import('./entrepiso');
    const p = ejemploGuia();
    p.entrepiso = { vigas: [{ id: 'v1', a: { x: -3, y: 0 }, b: { x: 3, y: 0 }, tipo: 'invertida', ancho: 0.2, alto: 0.9, zDesde: 3, zHasta: null }],
      abacos: [{ id: 'ab1', columna: 'C1', forma: 'rectangular', a: 2, b: 1.6, espesor: 0.15 }], capiteles: [{ id: 'k1', columna: 'C1', alto: 0.5, vuelo: 0.3 }], acoplarVigas: true };
    const r = proyectoDesdeTablas(await leerLibro(await escribirLibro(tablasProyecto(p))), ejemploGuia())!;
    expect(r.proyecto.entrepiso).toEqual(p.entrepiso);
    expect(entrepisoValido(p.entrepiso)).toBe(true);
    expect(entrepisoValido({ vigas: [{ id: 'v1', a: { x: 0 }, b: { x: 1, y: 0 }, tipo: 'descolgada', ancho: 0.2, alto: 0.6 }] })).toBe(false);
    expect(entrepisoValido({ abacos: [{ id: 'a', columna: 'C1', forma: 'oval', a: 1, b: 1, espesor: 0.1 }] })).toBe(false);
  });
});
