/**
 * Figuras de ANALISIS_DISENO_MUROS_TIPO_B.md (docs/analisis_muros_tipo_b/*.svg). Las de «hoy» salen del motor real de
 * la app (detectarJuntas + huellasLimpias + polygon-clipping); las del Tipo B son un prototipo geométrico del
 * solucionador de nudos propuesto, solo para dibujar (no es código de la app).
 * Uso: npx vite-node tools/figuras_muros_tipo_b.ts
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { detectarJuntas, huellasLimpias, areaPoligono } from '../src/engine/juntas';
import type { Muro } from '../src/engine/modelo';
import { union, interseccion } from '../src/engine/poligonos';

const DIR = 'docs/analisis_muros_tipo_b';
mkdirSync(DIR, { recursive: true });
type P = { x: number; y: number };
const C = { ink: '#1f2933', ink2: '#5b6670', muro: '#cfd7de', borde: '#3d4b57', eje: '#6b7280', nudo: '#3a9d5d', doble: '#e8890c', ext: '#7b4fa0', fondo: '#ffffff', guia: '#9aa5b1' };
const F = 'font-family="IBM Plex Sans, Helvetica, Arial, sans-serif"';
const f2 = (v: number) => v.toFixed(2);
const coma = (v: number, d = 2) => v.toFixed(d).replace('.', ',');

let nPanel = 0;
/** un panel: caja en metros → px, con y hacia arriba */
function panel(ox: number, oy: number, w: number, h: number, caja: { x0: number; x1: number; y0: number; y1: number }) {
  const k = Math.min(w / (caja.x1 - caja.x0), h / (caja.y1 - caja.y0));
  const dx = ox + (w - k * (caja.x1 - caja.x0)) / 2, dy = oy + (h - k * (caja.y1 - caja.y0)) / 2;
  const X = (x: number) => dx + (x - caja.x0) * k, Y = (y: number) => dy + (caja.y1 - y) * k;
  const id = ++nPanel;
  const out: string[] = [`<clipPath id="r${id}"><rect x="${ox}" y="${oy}" width="${w}" height="${h}"/></clipPath><g clip-path="url(#r${id})">`];
  const pts = (q: P[]) => q.map(p => `${f2(X(p.x))},${f2(Y(p.y))}`).join(' ');
  return {
    out, X, Y, k, fin: () => [...out, '</g>'],
    poly: (q: P[], fill: string, stroke = C.borde, extra = '') => out.push(`<polygon points="${pts(q)}" fill="${fill}" stroke="${stroke}" stroke-width="1.4" stroke-linejoin="round" ${extra}/>`),
    line: (a: P, b: P, stroke: string, w = 1.2, dash = '') => out.push(`<line x1="${f2(X(a.x))}" y1="${f2(Y(a.y))}" x2="${f2(X(b.x))}" y2="${f2(Y(b.y))}" stroke="${stroke}" stroke-width="${w}" ${dash ? `stroke-dasharray="${dash}"` : ''} stroke-linecap="round"/>`),
    punto: (p: P, fill: string, r = 4) => out.push(`<circle cx="${f2(X(p.x))}" cy="${f2(Y(p.y))}" r="${r}" fill="${fill}" stroke="#fff" stroke-width="1.5"/>`),
    texto: (p: P, t: string, o: { dx?: number; dy?: number; size?: number; anchor?: string; color?: string; peso?: number } = {}) =>
      out.push(`<text x="${f2(X(p.x) + (o.dx ?? 0))}" y="${f2(Y(p.y) + (o.dy ?? 0))}" ${F} font-size="${o.size ?? 13}" fill="${o.color ?? C.ink}" text-anchor="${o.anchor ?? 'start'}" font-weight="${o.peso ?? 400}">${t}</text>`),
  };
}
const titulo = (x: number, y: number, t: string, size = 15) => `<text x="${x}" y="${y}" ${F} font-size="${size}" font-weight="600" fill="${C.ink}">${t}</text>`;
const nota = (x: number, y: number, t: string, size = 12.5, color = C.ink2, anchor = 'start') => `<text x="${x}" y="${y}" ${F} font-size="${size}" fill="${color}" text-anchor="${anchor}">${t}</text>`;
const svg = (w: number, h: number, cuerpo: string[]) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
<defs><pattern id="rayado" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="7" height="7" fill="${C.doble}" fill-opacity="0.35"/><line x1="0" y1="0" x2="0" y2="7" stroke="${C.doble}" stroke-width="2.4"/></pattern>
<marker id="flecha" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="${C.ink2}"/></marker></defs>
<rect width="${w}" height="${h}" fill="${C.fondo}"/>
${cuerpo.join('\n')}
</svg>`;
const guardar = (n: string, s: string) => { writeFileSync(`${DIR}/${n}.svg`, s); console.log('ok', n); };

// ------------------------------------------------------------------ geometría
const add = (a: P, b: P): P => ({ x: a.x + b.x, y: a.y + b.y }), sub = (a: P, b: P): P => ({ x: a.x - b.x, y: a.y - b.y }), mul = (a: P, k: number): P => ({ x: a.x * k, y: a.y * k });
const dot2 = (a: P, b: P) => a.x * b.x + a.y * b.y;
const cruz = (a: P, b: P) => a.x * b.y - a.y * b.x, dist = (a: P, b: P) => Math.hypot(a.x - b.x, a.y - b.y);
const dirAng = (g: number): P => ({ x: Math.cos((g * Math.PI) / 180), y: Math.sin((g * Math.PI) / 180) });
const nor = (u: P): P => ({ x: -u.y, y: u.x });
function corte(p: P, d: P, q: P, f: P): P | null { const den = cruz(d, f); if (Math.abs(den) < 1e-12) return null; return add(p, mul(d, cruz(sub(q, p), f) / den)); }
const mk = (id: string, dir: 'X' | 'Y', x: number, y: number, largo: number, e: number): Muro => ({ id, dir, x, y, largo, espesor: e, llega: true, areaInf: 0, piezaA: '', pegadoA: '', piezaB: '', pegadoB: '' });
const aGeom = (q: P[]) => [q.map(p => [p.x, p.y] as [number, number])];
const areaGeom = (mp: [number, number][][][]) => mp.reduce((s, pg) => s + pg.reduce((t, r, i) => t + (i ? -1 : 1) * Math.abs(areaPoligono(r.map(([x, y]) => ({ x, y })))), 0), 0);
const aP = (r: [number, number][]) => r.map(([x, y]) => ({ x, y }));

/**
 * Prototipo del solucionador de nudos (solo para las figuras): un nudo en O con aristas de dirección u, espesor e y
 * largo L. Devuelve la huella de cada arista y el polígono del nudo. ext > 0 en una arista: pasa el nudo y sigue ext m.
 */
function resolverNudo(O: P, ar: { u: P; e: number; L: number; ext?: number }[], limite = Infinity) {
  const pasante = ar.findIndex(a => (a.ext ?? 0) > 0);
  const orden = ar.map((a, i) => ({ ...a, i, ang: Math.atan2(a.u.y, a.u.x) })).sort((p, q) => p.ang - q.ang);
  const n = orden.length;
  const esq: P[] = [];   // esquina entre orden[k] (cara izquierda) y orden[k+1] (cara derecha)
  for (let k = 0; k < n; k++) {
    const a = orden[k], b = orden[(k + 1) % n];
    const pa = add(O, mul(nor(a.u), a.e / 2)), pb = add(O, mul(nor(b.u), -b.e / 2));
    let c = corte(pa, a.u, pb, b.u) ?? add(O, mul(add(nor(a.u), mul(nor(b.u), -1)), 0.5 * Math.max(a.e, b.e) / 2));
    if (dist(c, O) > limite * Math.max(a.e, b.e)) c = add(O, mul(sub(c, O), (limite * Math.max(a.e, b.e)) / dist(c, O)));
    esq.push(c);
  }
  const huellas: P[][] = new Array(ar.length);
  if (pasante < 0) {
    orden.forEach((a, k) => {
      const izq = esq[k], der = esq[(k - 1 + n) % n];
      const fin = add(O, mul(a.u, a.L));
      // cada esquina proyectada sobre su cara (la punta del muro en el nudo)
      huellas[a.i] = n === 1 ? [add(O, mul(nor(a.u), -a.e / 2)), add(fin, mul(nor(a.u), -a.e / 2)), add(fin, mul(nor(a.u), a.e / 2)), add(O, mul(nor(a.u), a.e / 2))]
        : [der, add(fin, mul(nor(a.u), -a.e / 2)), add(fin, mul(nor(a.u), a.e / 2)), izq];
    });
    return { huellas, nudo: n >= 3 ? esq : [], esq };
  }
  // una arista pasa el nudo (extensión): las otras se cortan contra sus caras
  const P0 = ar[pasante], np = nor(P0.u);
  const a0 = add(O, mul(P0.u, -(P0.ext ?? 0))), a1 = add(O, mul(P0.u, P0.L));
  huellas[pasante] = [add(a0, mul(np, -P0.e / 2)), add(a1, mul(np, -P0.e / 2)), add(a1, mul(np, P0.e / 2)), add(a0, mul(np, P0.e / 2))];
  ar.forEach((a, i) => {
    if (i === pasante) return;
    const s = Math.sign(cruz(P0.u, a.u)) || 1, cara = add(O, mul(np, (s * P0.e) / 2));
    const na = nor(a.u), fin = add(O, mul(a.u, a.L));
    const d = corte(add(O, mul(na, -a.e / 2)), a.u, cara, P0.u)!, iz = corte(add(O, mul(na, a.e / 2)), a.u, cara, P0.u)!;
    huellas[i] = [d, add(fin, mul(na, -a.e / 2)), add(fin, mul(na, a.e / 2)), iz];
  });
  return { huellas, nudo: [], esq };
}

// ------------------------------------------------------------------ F1: las tres capas
{
  const W = 980, H = 430, o: string[] = [];
  const caja = (x: number, y: number, w: number, h: number, t: string, sub: string[], color: string) => {
    o.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="${color}" fill-opacity="0.12" stroke="${color}" stroke-width="1.6"/>`);
    o.push(titulo(x + 14, y + 26, t, 14.5));
    sub.forEach((s, i) => o.push(nota(x + 14, y + 48 + i * 18, s, 12.5, C.ink)));
  };
  const flecha = (x1: number, y1: number, x2: number, y2: number) => o.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${C.ink2}" stroke-width="1.8" marker-end="url(#flecha)"/>`);
  o.push(titulo(24, 32, 'Figura 1 · Arquitectura recomendada: la red se compila a los muros de siempre', 16));
  caja(24, 60, 280, 150, 'Capa 1 · Grafo', ['nudos {id, x, y}', 'aristas {id, a, b}', 'la verdad de lo dibujado', 'en modo Tipo B'], C.ext);
  // un grafo chico
  const g = [[200, 150], [250, 110], [290, 165], [250, 190]] as const;
  [[0, 1], [1, 2], [1, 3]].forEach(([a, b]) => o.push(`<line x1="${g[a][0] + 0}" y1="${g[a][1]}" x2="${g[b][0]}" y2="${g[b][1]}" stroke="${C.ext}" stroke-width="2"/>`));
  g.forEach(([x, y]) => o.push(`<circle cx="${x}" cy="${y}" r="5" fill="${C.ext}"/>`));
  caja(24, 230, 280, 150, 'Capa 2 · Parámetros por arista', ['espesor (y tramos en altura)', 'línea de referencia (eje / cara)', 'ext_inicio, ext_fin', 'prioridad · pieza · rol · área inf.'], C.ext);
  caja(350, 140, 290, 160, 'Capa 3 · Solucionador de nudos', ['aristas ordenadas por ángulo', 'cara izq. de una × cara der. de la otra', 'límite de inglete · extensiones', 'polígono del nudo → un solo dueño', 'memoria por firma de planta'], C.nudo);
  caja(690, 60, 266, 130, 'Muros derivados (Muro[])', ['tabique u oblicuo, con su huella', 'limpia, id = id de la arista', 'solo lectura en lo geométrico'], C.borde);
  caja(690, 230, 266, 150, 'Motor de siempre (sin cambios)', ['hoja J y Excel de la cátedra', 'CIRSOC 201 · rototraslación', 'FEM pseudo-3D · peso y cómputo', '3D · SKP · DAE · STL'], C.borde);
  flecha(304, 135, 350, 190); flecha(304, 305, 350, 255); flecha(640, 200, 690, 130); flecha(823, 190, 823, 230);
  o.push(nota(24, 410, 'Una sola dirección: red → muros derivados → cálculo. El cálculo nunca escribe en la red. Un proyecto sin red es Tipo A puro.', 13, C.ink2));
  guardar('fig1_capas', svg(W, H, o));
}

// ------------------------------------------------------------------ F2: las uniones de hoy (motor real de la app)
{
  const W = 980, H = 380, o: string[] = [titulo(24, 32, 'Figura 2 · Las uniones que la app ya resuelve hoy (dibujadas con juntas.ts, el motor real)', 16)];
  const casos: { t: string; s: string; ms: Muro[] }[] = [
    { t: 'L con espesores distintos', s: 'pasa el ala (perpendicular al viento A)', ms: [mk('A', 'X', 1.5, 0, 3, 0.5), mk('B', 'Y', 0, 1.5, 3, 0.2)] },
    { t: 'T', s: 'el que llega se corta contra la cara', ms: [mk('A', 'X', 0, 0, 4, 0.4), mk('B', 'Y', 0, 1.5, 3, 0.2)] },
    { t: 'X', s: 'el que no pasa queda en dos', ms: [mk('A', 'X', 0, 0, 4, 0.4), mk('B', 'Y', 0, 0, 4, 0.25)] },
  ];
  casos.forEach((c, i) => {
    const pn = panel(24 + i * 320, 60, 300, 260, { x0: -2.4, x1: 3.4, y0: -2.3, y1: 3.4 });
    const h = huellasLimpias(c.ms, detectarJuntas(c.ms));
    // (los que no se recortan no vienen en el mapa: se dibujan enteros, como en la app)
    c.ms.forEach(m => { const hs = h.get(m.id); if (hs) hs.forEach(q => pn.poly(q, C.muro)); else { const L = m.largo / 2, e = m.espesor / 2; const [ax, ay] = m.dir === 'X' ? [L, e] : [e, L]; pn.poly([{ x: m.x - ax, y: m.y - ay }, { x: m.x + ax, y: m.y - ay }, { x: m.x + ax, y: m.y + ay }, { x: m.x - ax, y: m.y + ay }], C.muro); } });
    c.ms.forEach(m => { const L = m.largo / 2; const [a, b] = m.dir === 'X' ? [{ x: m.x - L, y: m.y }, { x: m.x + L, y: m.y }] : [{ x: m.x, y: m.y - L }, { x: m.x, y: m.y + L }]; pn.line(a, b, C.eje, 1, '6 4'); });
    o.push(...pn.fin(), titulo(24 + i * 320 + 10, 340, c.t, 14), nota(24 + i * 320 + 10, 360, c.s));
  });
  guardar('fig2_uniones_hoy', svg(W, H, o));
}

// ------------------------------------------------------------------ F3: nudo de 4 muros, hoy vs. Tipo B
{
  const W = 980, H = 490, o: string[] = [titulo(24, 32, 'Figura 3 · Nudo de cuatro muros: hoy las juntas son de a pares y hay partes contadas dos veces', 16)];
  const ms = [mk('A', 'X', 2, 0, 4, 0.5), mk('B', 'Y', 0, 2, 4, 0.2), mk('C', 'X', -2, 0, 4, 0.3), mk('D', 'Y', 0, -2, 4, 0.2)];
  const h = huellasLimpias(ms, detectarJuntas(ms));
  const pols = ms.flatMap(m => h.get(m.id) ?? []);
  const caja = { x0: -1.1, x1: 1.1, y0: -1.1, y1: 1.1 };
  // superposiciones: cada par de huellas
  const dobles: P[][] = [];
  for (let i = 0; i < pols.length; i++) for (let j = i + 1; j < pols.length; j++) {
    const r = interseccion(aGeom(pols[i]), aGeom(pols[j])) as unknown as [number, number][][][];
    r.forEach(pg => dobles.push(aP(pg[0])));
  }
  const suma = pols.reduce((s, q) => s + Math.abs(areaPoligono(q)), 0);
  const uni = areaGeom(union(...(pols.map(aGeom) as [ReturnType<typeof aGeom>])) as unknown as [number, number][][][]);
  const p1 = panel(24, 60, 440, 330, caja);
  pols.forEach(q => p1.poly(q, C.muro, C.borde, 'fill-opacity="0.85"'));
  dobles.forEach(q => p1.poly(q, 'url(#rayado)', C.doble));
  ms.forEach(m => { const L = m.largo / 2; const [a, b] = m.dir === 'X' ? [{ x: m.x - L, y: m.y }, { x: m.x + L, y: m.y }] : [{ x: m.x, y: m.y - L }, { x: m.x, y: m.y + L }]; p1.line(a, b, C.eje, 1, '6 4'); });
  [['A · 0,50', { x: 0.75, y: 0.32 }], ['B · 0,20', { x: 0.14, y: 0.85 }], ['C · 0,30', { x: -1.0, y: 0.22 }], ['D · 0,20', { x: 0.14, y: -0.9 }]].forEach(([t, p]) => p1.texto(p as P, t as string, { size: 12.5 }));
  o.push(...p1.fin(), titulo(34, 412, 'Hoy (juntas.ts real)', 14),
    nota(34, 432, `suma de huellas ${coma(suma, 3)} m² · unión ${coma(uni, 3)} m²`),
    nota(34, 450, `${coma(suma - uni, 3)} m² contados dos veces (rayado)`),
    nota(34, 468, 'A y C pasan los dos; B y D se cortan en la cara de C, no en la de A'));
  // Tipo B
  const r = resolverNudo({ x: 0, y: 0 }, [{ u: dirAng(0), e: 0.5, L: 4 }, { u: dirAng(90), e: 0.2, L: 4 }, { u: dirAng(180), e: 0.3, L: 4 }, { u: dirAng(270), e: 0.2, L: 4 }]);
  const p2 = panel(510, 60, 440, 330, caja);
  r.huellas.forEach(q => p2.poly(q, C.muro));
  p2.poly(r.nudo, C.nudo, C.nudo, 'fill-opacity="0.55"');
  [[0, 0], [90, 0], [180, 0], [270, 0]].forEach(([g]) => p2.line({ x: 0, y: 0 }, mul(dirAng(g), 2), C.eje, 1, '6 4'));
  p2.punto({ x: 0, y: 0 }, C.ext, 4.5);
  const sumaB = r.huellas.reduce((s, q) => s + Math.abs(areaPoligono(q)), 0) + Math.abs(areaPoligono(r.nudo));
  o.push(...p2.fin(), titulo(520, 412, 'Tipo B (solucionador de nudos)', 14),
    nota(520, 432, `huellas + nudo = ${coma(sumaB, 3)} m²: sin dobles ni huecos`), nota(520, 450, 'el nudo (verde) tiene un solo dueño: A, el que pasa'));
  console.log('F3 suma', suma, 'union', uni, 'tipoB', sumaB);
  guardar('fig3_nudo4', svg(W, H, o));
}

// ------------------------------------------------------------------ F4: el algoritmo de nudo paso a paso
{
  const W = 980, H = 470, o: string[] = [titulo(24, 32, 'Figura 4 · El solucionador de nudos con tres muros de espesores distintos', 16)];
  const ar = [{ u: dirAng(-10), e: 0.5, L: 2.4 }, { u: dirAng(105), e: 0.2, L: 2.4 }, { u: dirAng(215), e: 0.3, L: 2.4 }];
  const r = resolverNudo({ x: 0, y: 0 }, ar);
  const caja = { x0: -1.6, x1: 1.9, y0: -1.3, y1: 1.6 };
  const p1 = panel(24, 60, 440, 330, caja);
  // caras prolongadas
  ar.forEach(a => [-1, 1].forEach(s => { const q = add({ x: 0, y: 0 }, mul(nor(a.u), (s * a.e) / 2)); p1.line(add(q, mul(a.u, -1.4)), add(q, mul(a.u, 2.4)), C.guia, 1, '3 4'); }));
  ar.forEach(a => p1.line({ x: 0, y: 0 }, mul(a.u, 2.4), C.eje, 1.2, '6 4'));
  r.esq.forEach((c, i) => { const l = Math.hypot(c.x, c.y) || 1; p1.punto(c, C.nudo, 5); p1.texto(c, `c${i + 1}`, { dx: (c.x / l) * 18 - 6, dy: (-c.y / l) * 18 + 5, size: 13, peso: 600, color: C.nudo }); });
  p1.punto({ x: 0, y: 0 }, C.ext, 4.5); p1.texto({ x: 0, y: 0 }, 'nudo', { dx: -8, dy: 18, size: 12, anchor: 'end', color: C.ext });
  [['M1 · 0,50', ar[0]], ['M2 · 0,20', ar[1]], ['M3 · 0,30', ar[2]]].forEach(([t, a]) => p1.texto(mul((a as typeof ar[0]).u, 1.15), t as string, { dx: 8, dy: -10, size: 12.5 }));
  o.push(...p1.fin(), titulo(34, 412, '1 · Caras y esquinas', 14), nota(34, 432, 'se ordenan los muros por ángulo; cada esquina c es el corte de la cara izquierda'), nota(34, 450, 'de un muro con la cara derecha del siguiente (líneas punteadas)'));
  const p2 = panel(510, 60, 440, 330, caja);
  r.huellas.forEach(q => p2.poly(q, C.muro));
  p2.poly(r.nudo, C.nudo, C.nudo, 'fill-opacity="0.55"');
  ar.forEach(a => p2.line({ x: 0, y: 0 }, mul(a.u, 2.4), C.eje, 1, '6 4'));
  o.push(...p2.fin(), titulo(520, 412, '2 · Resultado limpio', 14), nota(520, 432, 'cada muro termina entre sus dos esquinas; el más delgado llega a las caras'), nota(520, 450, 'del más grueso; el triángulo del nudo (verde) va a un solo muro'));
  guardar('fig4_algoritmo', svg(W, H, o));
}

// ------------------------------------------------------------------ F5: extensiones
{
  const W = 980, H = 480, o: string[] = [titulo(24, 32, 'Figura 5 · Extensión de un muro: tres maneras de alargar el muro grueso 1 m más allá de la esquina', 16)];
  const caja = { x0: -1.7, x1: 3.2, y0: -0.9, y1: 3.2 };
  const O = { x: 0, y: 0 };
  // a) Tipo B con ext
  const ext = resolverNudo(O, [{ u: dirAng(90), e: 0.5, L: 3, ext: 1 }, { u: dirAng(0), e: 0.2, L: 3 }]);
  const base = resolverNudo(O, [{ u: dirAng(90), e: 0.5, L: 3 }, { u: dirAng(0), e: 0.2, L: 3 }]);
  const pa = panel(24, 60, 300, 330, caja);
  base.huellas.forEach(q => pa.poly(q, C.muro));
  pa.line(O, { x: 0, y: 3 }, C.eje, 1, '6 4'); pa.line(O, { x: 3, y: 0 }, C.eje, 1, '6 4'); pa.punto(O, C.ext, 4.5);
  o.push(...pa.fin(), titulo(34, 412, 'Antes: una L', 14), nota(34, 432, 'nudo en (0, 0)'));
  const pb = panel(344, 60, 300, 330, caja);
  ext.huellas.forEach((q, i) => pb.poly(q, i === 0 ? C.muro : C.muro));
  pb.poly([{ x: -0.25, y: -1 }, { x: 0.25, y: -1 }, { x: 0.25, y: -0.1 }, { x: -0.25, y: -0.1 }], C.ext, C.ext, 'fill-opacity="0.35"');
  pb.line({ x: 0, y: -1 }, { x: 0, y: 3 }, C.eje, 1, '6 4'); pb.line(O, { x: 3, y: 0 }, C.eje, 1, '6 4'); pb.punto(O, C.ext, 4.5);
  pb.texto({ x: 0.3, y: -0.6 }, 'ext = 1,00 m', { size: 12.5, color: C.ext, peso: 600 });
  o.push(...pb.fin(), titulo(354, 412, 'Tipo B: ext_inicio = 1 m', 14), nota(354, 432, 'el nudo no se mueve; el muro sigue de largo'), nota(354, 450, 'y el otro se corta contra su cara (contrafuerte)'));
  // c) Revit: estirar arrastra el nudo y deforma al vecino
  const pc = panel(664, 60, 300, 330, caja);
  const N2 = { x: 0, y: -1 };
  const vec = [{ x: 3, y: 0.1 }, { x: 3, y: -0.1 }];
  const u = sub(vec[0], N2); const L = Math.hypot(u.x, u.y);
  const un = mul(u, 1 / L), nn = nor(un);
  pc.poly([add(N2, mul(nn, -0.1)), add({ x: 3, y: 0 }, mul(nn, -0.1)), add({ x: 3, y: 0 }, mul(nn, 0.1)), add(N2, mul(nn, 0.1))], C.muro, C.borde, 'fill-opacity="0.9"');
  pc.poly([{ x: -0.25, y: -1.1 }, { x: 0.25, y: -1.1 }, { x: 0.25, y: 3 }, { x: -0.25, y: 3 }], C.muro);
  pc.poly([{ x: 0.0, y: -0.1 }, { x: 3, y: -0.1 }, { x: 3, y: 0.1 }, { x: 0, y: 0.1 }], 'none', C.guia, 'stroke-dasharray="4 4"');
  pc.punto(N2, C.doble, 5); pc.punto(O, C.guia, 3.5);
  pc.texto({ x: 0.35, y: -1.05 }, 'el nudo se movió', { size: 12.5, color: C.doble, peso: 600 });
  pc.texto({ x: 1.1, y: 0.45 }, 'el vecino se inclina', { size: 12.5, color: C.ink2 });
  o.push(...pc.fin(), titulo(674, 412, 'Lo que hay que evitar (Revit)', 14), nota(674, 432, 'estirar arrastra la punta compartida'), nota(674, 450, 'y deforma al vecino (o rompe la unión)'));
  guardar('fig5_extension', svg(W, H, o));
}

// ------------------------------------------------------------------ F6: por qué el offset solo no alcanza
{
  const W = 980, H = 450, o: string[] = [titulo(24, 32, 'Figura 6 · Por qué la unión de offsets (Clipper2) sola no alcanza con espesores distintos', 16)];
  const caja = { x0: -0.9, x1: 2.6, y0: -0.9, y1: 2.6 };
  const pa = panel(24, 60, 440, 320, caja);
  const A = [{ x: 0, y: -0.25 }, { x: 2.4, y: -0.25 }, { x: 2.4, y: 0.25 }, { x: 0, y: 0.25 }];   // a tope, e = 0,50 en x
  const B = [{ x: -0.1, y: 0 }, { x: 0.1, y: 0 }, { x: 0.1, y: 2.4 }, { x: -0.1, y: 2.4 }];       // a tope, e = 0,20 en y
  pa.poly(A, C.muro); pa.poly(B, C.muro);
  pa.poly([{ x: 0, y: 0 }, { x: 0.1, y: 0 }, { x: 0.1, y: 0.25 }, { x: 0, y: 0.25 }], 'url(#rayado)', C.doble);
  pa.poly([{ x: -0.1, y: -0.25 }, { x: 0, y: -0.25 }, { x: 0, y: 0 }, { x: -0.1, y: 0 }], '#fff', C.doble, 'stroke-dasharray="3 3" stroke-width="2"');
  pa.line({ x: 0, y: 0 }, { x: 2.4, y: 0 }, C.eje, 1, '6 4'); pa.line({ x: 0, y: 0 }, { x: 0, y: 2.4 }, C.eje, 1, '6 4');
  pa.texto({ x: -0.15, y: -0.5 }, 'muesca en la esquina', { size: 12.5, color: C.doble, peso: 600, anchor: 'end' });
  pa.texto({ x: 0.25, y: 0.6 }, 'superposición', { size: 12.5, color: C.doble, peso: 600 });
  o.push(...pa.fin(), titulo(34, 404, 'Offset de cada eje «a tope» y unión', 14), nota(34, 424, 'falta la esquina de afuera y el pedazo común no tiene dueño:'), nota(34, 442, 'la hoja J necesita saber qué es alma y qué es ala'));
  const r = resolverNudo({ x: 0, y: 0 }, [{ u: dirAng(0), e: 0.5, L: 2.4 }, { u: dirAng(90), e: 0.2, L: 2.4 }]);
  const pb = panel(510, 60, 440, 320, caja);
  r.huellas.forEach(q => pb.poly(q, C.muro));
  pb.line({ x: 0, y: 0 }, { x: 2.4, y: 0 }, C.eje, 1, '6 4'); pb.line({ x: 0, y: 0 }, { x: 0, y: 2.4 }, C.eje, 1, '6 4');
  o.push(...pb.fin(), titulo(520, 404, 'Solucionador de nudos', 14), nota(520, 424, 'esquina cerrada (inglete entre caras de distinto espesor);'), nota(520, 442, 'cada pedazo pertenece a un muro. La unión booleana queda para el final'));
  guardar('fig6_offset', svg(W, H, o));
}

// ------------------------------------------------------------------ F7: ángulo agudo y límite de inglete
{
  const W = 980, H = 420, o: string[] = [titulo(24, 32, 'Figura 7 · Ángulo agudo (15°): la esquina de afuera se dispara; con límite, se corta en bisel', 16)];
  const ar = [{ u: dirAng(0), e: 0.4, L: 3 }, { u: dirAng(15), e: 0.4, L: 3 }];
  const caja = { x0: -1.9, x1: 3.1, y0: -0.7, y1: 1.3 };
  const O = { x: 0, y: 0 };
  const libre = resolverNudo(O, ar);
  const bis = mul(add(ar[0].u, ar[1].u), -1 / Math.hypot(ar[0].u.x + ar[1].u.x, ar[0].u.y + ar[1].u.y));   // hacia atrás
  const afuera = libre.esq.reduce((m, c) => (dot2(c, bis) > dot2(m, bis) ? c : m));
  const pa = panel(24, 60, 440, 290, caja);
  libre.huellas.forEach(q => pa.poly(q, C.muro)); ar.forEach(a => pa.line(O, mul(a.u, 3), C.eje, 1, '6 4'));
  pa.punto(afuera, C.doble, 5); pa.texto(afuera, `esquina de afuera a ${coma(dist(afuera, O))} m detrás del nudo`, { dx: 2, dy: 24, size: 12.5, color: C.doble, peso: 600 });
  pa.punto(O, C.ext, 4);
  o.push(...pa.fin(), titulo(34, 378, 'Sin límite', 14), nota(34, 398, 'las caras de afuera se cortan lejísimos: hormigón que no existe'));
  // con límite: se recorta todo lo que pase de d = 1 espesor detrás del nudo (semiplano)
  const d = 1.0 * 0.4, per = nor(bis), c0 = mul(bis, d);
  const semi = [add(c0, mul(per, -50)), add(c0, mul(per, 50)), add(add(c0, mul(per, 50)), mul(bis, -100)), add(add(c0, mul(per, -50)), mul(bis, -100))];
  const pb = panel(510, 60, 440, 290, caja);
  libre.huellas.forEach(q => (interseccion(aGeom(q), aGeom(semi)) as unknown as [number, number][][][]).forEach(pg => pb.poly(aP(pg[0]), C.muro)));
  ar.forEach(a => pb.line(O, mul(a.u, 3), C.eje, 1, '6 4'));
  pb.line(add(c0, mul(per, -0.5)), add(c0, mul(per, 0.5)), C.doble, 1.6, '4 3'); pb.punto(O, C.ext, 4);
  pb.texto(add(c0, mul(per, 0.5)), 'bisel a 1 espesor del nudo', { dx: -60, dy: 22, size: 12.5, color: C.doble, peso: 600, anchor: 'start' });
  o.push(...pb.fin(), titulo(520, 378, 'Con límite (bisel a 1 × espesor)', 14), nota(520, 398, 'y aviso; es el «miter limit» de Clipper2 y de los programas de CAD'));
  guardar('fig7_agudo', svg(W, H, o));
}

// ------------------------------------------------------------------ F8: cuánto sube J con la extensión
{
  const W = 980, H = 440, o: string[] = [titulo(24, 32, 'Figura 8 · J propio de un tabique de 6 m al alargarlo (J ∝ L³)', 16)];
  const x0 = 90, x1 = 930, y0 = 340, y1 = 70, emax = 2, rmax = 2.4;
  const X = (e: number) => x0 + (e / emax) * (x1 - x0), Y = (r: number) => y0 - ((r - 1) / (rmax - 1)) * (y0 - y1);
  for (let r = 1; r <= rmax + 1e-9; r += 0.2) { o.push(`<line x1="${x0}" y1="${Y(r)}" x2="${x1}" y2="${Y(r)}" stroke="#e3e7eb" stroke-width="1"/>`, nota(x0 - 10, Y(r) + 4, `+${Math.round((r - 1) * 100)} %`, 12, C.ink2, 'end')); }
  for (let e = 0; e <= emax + 1e-9; e += 0.25) o.push(nota(X(e), y0 + 20, `${e.toFixed(2).replace('.', ',')}`, 12, C.ink2, 'middle'));
  o.push(`<line x1="${x0}" y1="${y0}" x2="${x1}" y2="${y0}" stroke="${C.ink2}" stroke-width="1"/>`);
  o.push(nota((x0 + x1) / 2, y0 + 46, 'extensión (m)', 12.5, C.ink2, 'middle'));
  const pts: string[] = []; for (let e = 0; e <= emax + 1e-9; e += 0.02) pts.push(`${X(e).toFixed(1)},${Y((1 + e / 6) ** 3).toFixed(1)}`);
  o.push(`<polyline points="${pts.join(' ')}" fill="none" stroke="${C.ext}" stroke-width="2.2" stroke-linejoin="round"/>`);
  [[0.5, 'ext 0,50 m → +27 %'], [1, 'ext 1,00 m → +59 %'], [2, 'ext 2,00 m → +137 %']].forEach(([e, t]) => {
    const r = (1 + (e as number) / 6) ** 3;
    o.push(`<circle cx="${X(e as number)}" cy="${Y(r)}" r="5" fill="${C.ext}" stroke="#fff" stroke-width="2"/>`, nota(X(e as number) + ((e as number) > 1.5 ? -10 : 10), Y(r) - 10, t as string, 13, C.ink, (e as number) > 1.5 ? 'end' : 'start'));
  });
  o.push(nota(x0, 425, 'J propio del rectángulo = e·L³/12. Además, el baricentro de la pieza se corre hacia la extensión (cambia el centro de rigidez).', 12.5));
  guardar('fig8_J', svg(W, H, o));
}
