/**
 * DXF (AutoCAD R12, texto) de los dibujos, en metros: las capas de dibujo.ts con su color (el grosor de ploteo, por
 * tabla de colores) y su tipo de línea, y cada dibujo al lado del anterior con su título. Las cotas van «explotadas»
 * (líneas y texto) y los rellenos de lo cortado como sólidos o como rayado de líneas, para que lo abra cualquier CAD.
 */
import { CAPAS, PATRONES, cajaDibujo, fm, fNivel, type Dibujo, type Entidad, type P } from './dibujo';
import { rayar } from './lamina';
import { triangular, limpiar } from '../engine/interseccion';

const f = (x: number) => (Math.round(x * 10000) / 10000).toString();

export function dxfDeDibujos(dibujos: Dibujo[], escala = 100): string {
  const L: string[] = [];
  const g = (codigo: number, valor: string | number) => { L.push(String(codigo), typeof valor === 'number' ? f(valor) : valor); };
  // encabezado
  g(0, 'SECTION'); g(2, 'HEADER'); g(9, '$ACADVER'); g(1, 'AC1009'); g(9, '$INSUNITS'); g(70, '6'); g(0, 'ENDSEC');
  // tablas: tipos de línea y capas
  g(0, 'SECTION'); g(2, 'TABLES');
  g(0, 'TABLE'); g(2, 'LTYPE'); g(70, '3');
  const ltype = (nombre: string, desc: string, pat: number[]) => { g(0, 'LTYPE'); g(2, nombre); g(70, '0'); g(3, desc); g(72, '65'); g(73, String(pat.length)); g(40, pat.reduce((s, x) => s + Math.abs(x), 0)); pat.forEach(x => g(49, x)); };
  ltype('CONTINUOUS', 'Continua', []); ltype('DASHED', 'Trazos __ __ __', [0.3, -0.15]); ltype('DASHDOT', 'Trazo y punto __ . __ .', [0.8, -0.12, 0, -0.12]);
  g(0, 'ENDTAB');
  g(0, 'TABLE'); g(2, 'LAYER'); g(70, String(Object.keys(CAPAS).length));
  Object.values(CAPAS).forEach(c => { g(0, 'LAYER'); g(2, c.nombre); g(70, '0'); g(62, String(c.aci)); g(6, c.tipo === 'trazos' ? 'DASHED' : c.tipo === 'trazo-punto' ? 'DASHDOT' : 'CONTINUOUS'); });
  g(0, 'ENDTAB'); g(0, 'ENDSEC');
  // entidades
  g(0, 'SECTION'); g(2, 'ENTITIES');
  const capa = (e: { capa: keyof typeof CAPAS }) => CAPAS[e.capa].nombre;
  const linea = (a: P, b: P, c: string) => { g(0, 'LINE'); g(8, c); g(10, a.x); g(20, a.y); g(30, 0); g(11, b.x); g(21, b.y); g(31, 0); };
  const poli = (pts: P[], cerrada: boolean, c: string) => { g(0, 'POLYLINE'); g(8, c); g(66, '1'); g(10, 0); g(20, 0); g(30, 0); g(70, cerrada ? '1' : '0'); pts.forEach(q => { g(0, 'VERTEX'); g(8, c); g(10, q.x); g(20, q.y); g(30, 0); }); g(0, 'SEQEND'); g(8, c); };
  const texto = (p: P, s: string, alto: number, c: string, ancla: 'inicio' | 'medio' | 'fin' = 'inicio', rot = 0) => {
    g(0, 'TEXT'); g(8, c); g(10, p.x); g(20, p.y); g(30, 0); g(40, alto); g(1, s.replace(/−/g, '-')); if (rot) g(50, rot);
    if (ancla !== 'inicio') { g(72, ancla === 'medio' ? '1' : '2'); g(11, p.x); g(21, p.y); g(31, 0); }
  };
  const k = escala / 1000;                                 // mm del papel → m del modelo
  let ox = 0;
  dibujos.forEach(d => {
    const c = cajaDibujo(d), dx = ox - c.x0, dy = -c.y0, T = (q: P): P => ({ x: q.x + dx, y: q.y + dy });
    const una = (e: Entidad) => {
      switch (e.t) {
        case 'linea': linea(T(e.a), T(e.b), capa(e)); break;
        case 'poli': poli(e.pts.map(T), e.cerrada, capa(e)); break;
        case 'circulo': g(0, 'CIRCLE'); g(8, capa(e)); g(10, T(e.c).x); g(20, T(e.c).y); g(30, 0); g(40, e.r); break;
        case 'area': {
          const pts = e.pts.map(T), hh = (e.huecos ?? []).map(h => h.map(T));
          const pat = e.relleno ? PATRONES[e.relleno] : null;
          if (pat?.gris !== undefined && pat.gris < 0.5 && !hh.length) {
            // relleno oscuro (poché, metal): triángulos SOLID (R12 no tiene HATCH)
            triangular(limpiar(pts)).forEach(([a, b, cc]) => { g(0, 'SOLID'); g(8, CAPAS.rayado.nombre); g(10, a.x); g(20, a.y); g(30, 0); g(11, b.x); g(21, b.y); g(31, 0); g(12, cc.x); g(22, cc.y); g(32, 0); g(13, cc.x); g(23, cc.y); g(33, 0); });
          } else if (pat?.gris !== undefined && pat.gris < 0.5) rayar(pts, hh, 45, 0.6 * k).forEach(([a, b]) => linea(a, b, CAPAS.rayado.nombre));
          // los rayados, con el paso del papel pasado a metros a la escala del plano
          pat?.rayas?.forEach(({ ang, paso }) => rayar(pts, hh, ang, paso * k).forEach(([a, b]) => linea(a, b, CAPAS.rayado.nombre)));
          if (e.borde !== false) { poli(pts, true, capa(e)); hh.forEach(h => poli(h, true, capa(e))); }
          break;
        }
        case 'texto': texto(T(e.p), e.s, e.alto * k, capa(e), e.ancla ?? 'inicio', e.rot ?? 0); break;
        case 'cota': {
          const A = T(e.a), B = T(e.b), Lg = Math.hypot(B.x - A.x, B.y - A.y); if (Lg < 1e-6) break;
          const ux = (B.x - A.x) / Lg, uy = (B.y - A.y) / Lg, nx = -uy, ny = ux, A2 = { x: A.x + nx * e.d, y: A.y + ny * e.d }, B2 = { x: B.x + nx * e.d, y: B.y + ny * e.d }, c2 = capa(e);
          linea(A, A2, c2); linea(B, B2, c2); linea(A2, B2, c2);
          const t = 1.1 * k; [A2, B2].forEach(q => linea({ x: q.x - (ux + nx) * t, y: q.y - (uy + ny) * t }, { x: q.x + (ux + nx) * t, y: q.y + (uy + ny) * t }, c2));
          let rot = (Math.atan2(uy, ux) * 180) / Math.PI; if (rot > 90.01 || rot < -89.99) rot += 180;
          texto({ x: (A2.x + B2.x) / 2 + nx * k, y: (A2.y + B2.y) / 2 + ny * k }, e.texto ?? fm(Lg), 2.2 * k, CAPAS.textos.nombre, 'medio', rot);
          break;
        }
        case 'nivel': {
          const q = T(e.p), s = e.lado === 'izq' ? -1 : 1, c2 = capa(e);
          poli([q, { x: q.x - 1.4 * k, y: q.y + 2.4 * k }, { x: q.x + 1.4 * k, y: q.y + 2.4 * k }], true, c2);
          linea({ x: q.x - s * 2 * k, y: q.y }, { x: q.x + s * 16 * k, y: q.y }, c2);
          texto({ x: q.x + s * 2.5 * k, y: q.y + k }, fNivel(e.valor), 2.5 * k, CAPAS.textos.nombre, s > 0 ? 'inicio' : 'fin');
          break;
        }
      }
    };
    d.entidades.forEach(una);
    texto({ x: ox, y: -12 * k }, `${d.titulo.toUpperCase()}  ESC. 1:${escala}`, 5 * k, CAPAS.textos.nombre);
    ox += c.x1 - c.x0 + 30 * k + 5;
  });
  g(0, 'ENDSEC'); g(0, 'EOF');
  return L.join('\r\n') + '\r\n';
}

/** el color de AutoCAD (ACI) más parecido a un #rrggbb (rojo, amarillo, verde, cian, azul, magenta, blanco y grises) */
function aciDe(hex: string): number {
  const r = parseInt(hex.slice(1, 3), 16), gg = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
  const tabla: [number, number, number, number][] = [[1, 255, 0, 0], [2, 255, 255, 0], [3, 0, 255, 0], [4, 0, 255, 255], [5, 0, 0, 255], [6, 255, 0, 255], [7, 0, 0, 0], [8, 128, 128, 128], [9, 192, 192, 192], [30, 255, 127, 0], [150, 0, 127, 255], [12, 189, 0, 0]];
  return tabla.reduce((m, t) => ((t[1] - r) ** 2 + (t[2] - gg) ** 2 + (t[3] - b) ** 2 < (m[1] - r) ** 2 + (m[2] - gg) ** 2 + (m[3] - b) ** 2 ? t : m))[0];
}
/**
 * DXF de las láminas tal como salen en el PDF (en mm del papel, 1 unidad = 1 mm): cada lámina con su recuadro, rótulo
 * y dibujos en su lugar, una al lado de la otra. Una capa por grosor de línea (P-070 = 0,70 mm…, para la tabla de
 * ploteo), TEXT para los textos y SOLID para los rellenos oscuros y los de color (los esfuerzos del exo).
 */
export function dxfDeHojas(hojas: import('./lamina').Hoja[]): string {
  const L: string[] = [];
  const g = (codigo: number, valor: string | number) => { L.push(String(codigo), typeof valor === 'number' ? f(valor) : valor); };
  const capaG = (gr: number) => `P-${String(Math.round(gr * 100)).padStart(3, '0')}`;
  const grosores = [...new Set(hojas.flatMap(h => h.prims.filter(p => p.t === 'trazo').map(p => (p as { grosor: number }).grosor)))].sort((a, b) => a - b);
  const aciGrosor = (gr: number) => (gr >= 0.7 ? 1 : gr >= 0.5 ? 2 : gr >= 0.35 ? 4 : gr >= 0.25 ? 3 : gr >= 0.18 ? 6 : 8);
  g(0, 'SECTION'); g(2, 'HEADER'); g(9, '$ACADVER'); g(1, 'AC1009'); g(9, '$INSUNITS'); g(70, '4'); g(0, 'ENDSEC');
  g(0, 'SECTION'); g(2, 'TABLES');
  g(0, 'TABLE'); g(2, 'LTYPE'); g(70, '3');
  const ltype = (nombre: string, desc: string, pat: number[]) => { g(0, 'LTYPE'); g(2, nombre); g(70, '0'); g(3, desc); g(72, '65'); g(73, String(pat.length)); g(40, pat.reduce((s, x) => s + Math.abs(x), 0)); pat.forEach(x => g(49, x)); };
  ltype('CONTINUOUS', 'Continua', []); ltype('DASHED', 'Trazos', [3, -1.5]); ltype('DASHDOT', 'Trazo y punto', [8, -1.2, 0, -1.2]);
  g(0, 'ENDTAB');
  g(0, 'TABLE'); g(2, 'LAYER'); g(70, String(grosores.length + 2));
  grosores.forEach(gr => { g(0, 'LAYER'); g(2, capaG(gr)); g(70, '0'); g(62, String(aciGrosor(gr))); g(6, 'CONTINUOUS'); });
  [['TEXTOS', 7], ['RELLENOS', 8]].forEach(([n, c]) => { g(0, 'LAYER'); g(2, String(n)); g(70, '0'); g(62, String(c)); g(6, 'CONTINUOUS'); });
  g(0, 'ENDTAB'); g(0, 'ENDSEC');
  g(0, 'SECTION'); g(2, 'ENTITIES');
  let ox = 0;
  hojas.forEach(h => {
    const T = (q: P): P => ({ x: q.x + ox, y: q.y });
    h.prims.forEach(pr => {
      if (pr.t === 'trazo') {
        const c = capaG(pr.grosor), lt = pr.tipo === 'trazos' ? 'DASHED' : pr.tipo === 'trazo-punto' ? 'DASHDOT' : null;
        g(0, 'POLYLINE'); g(8, c); if (lt) g(6, lt); if (pr.rgb) g(62, String(aciDe(pr.rgb))); g(66, '1'); g(10, 0); g(20, 0); g(30, 0); g(70, pr.cerrado ? '1' : '0');
        pr.pts.forEach(q => { const t = T(q); g(0, 'VERTEX'); g(8, c); g(10, t.x); g(20, t.y); g(30, 0); });
        g(0, 'SEQEND'); g(8, c);
      } else if (pr.t === 'relleno') {
        if (!pr.rgb && pr.gris > 0.5) return;                // los grises claros (vidrio, fondos) no van: el CAD los rellena feo
        triangular(limpiar(pr.pts)).forEach(([a, b, cc]) => { const A = T(a), B = T(b), C = T(cc); g(0, 'SOLID'); g(8, 'RELLENOS'); g(62, String(pr.rgb ? aciDe(pr.rgb) : 250)); g(10, A.x); g(20, A.y); g(30, 0); g(11, B.x); g(21, B.y); g(31, 0); g(12, C.x); g(22, C.y); g(32, 0); g(13, C.x); g(23, C.y); g(33, 0); });
      } else if (pr.t === 'imagen') { /* las imágenes no van al DXF (las líneas sí) */ } else {
        const t = T(pr.p);
        g(0, 'TEXT'); g(8, 'TEXTOS'); g(10, t.x); g(20, t.y); g(30, 0); g(40, pr.alto); g(1, pr.s.replace(/−/g, '-')); if (pr.rot) g(50, pr.rot);
        if (pr.ancla !== 'inicio') { g(72, pr.ancla === 'medio' ? '1' : '2'); g(11, t.x); g(21, t.y); g(31, 0); }
      }
    });
    ox += h.ancho + 50;
  });
  g(0, 'ENDSEC'); g(0, 'EOF');
  return L.join('\n');
}
