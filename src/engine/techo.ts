/**
 * Techo de remate: una cubierta que no es plana arriba de la azotea (a dos aguas, a un agua, invertida o mariposa, a
 * cuatro aguas, piramidal, bóveda, cúpula o en diente de sierra). Es de diseño: se ve en el 3D y en las vistas, pero
 * no entra en el cálculo (el viento sigue tomando la torre hasta la azotea).
 *
 * La geometría sale de la planta de la azotea (cualquier forma, con curvas ya pasadas a puntos):
 *  - las cubiertas de planos (un agua, dos aguas, mariposa, cuatro aguas) son el mínimo o el máximo de unos planos;
 *    cada triángulo de la planta se recorta por las rectas donde un plano deja de mandar (recorte de convexos, exacto),
 *    así cada cara es plana y las cumbreras y limatesas quedan justas;
 *  - la bóveda y el diente de sierra van por fajas paralelas a la cumbrera;
 *  - la pirámide y la cúpula, en abanico desde el centro de la planta (para plantas que se ven enteras desde el centro).
 * Donde el borde de la cubierta queda en el aire (los hastiales de un dos aguas, el lado alto de un agua) se cierra con
 * paños verticales hasta la azotea: «cierres».
 */
import type { Punto } from './silueta';
import { limpiar, triangular } from './interseccion';

export type TipoTecho = 'plano' | 'una-agua' | 'dos-aguas' | 'mariposa' | 'cuatro-aguas' | 'piramidal' | 'boveda' | 'cupula' | 'sierra';

export interface Techo {
  tipo: TipoTecho;
  /** altura de la cubierta sobre la azotea (m): la cumbrera, el lado alto o la clave */
  altura: number;
  /** dirección de la cumbrera (grados, antihorario desde x): 0 = la cumbrera paralela a x */
  giro?: number | null;
  /** diente de sierra: cuántos dientes */
  dientes?: number | null;
  /** los cierres verticales (hastiales): vidrio, como la carpintería, u opacos */
  cierre?: 'vidrio' | 'opaco' | null;
}

export const NOMBRE_TECHO: Record<TipoTecho, string> = {
  plano: 'Plano (sin techo)', 'una-agua': 'A un agua', 'dos-aguas': 'A dos aguas', mariposa: 'Invertido (mariposa)',
  'cuatro-aguas': 'A cuatro aguas', piramidal: 'Piramidal', boveda: 'Bóveda', cupula: 'Cúpula', sierra: 'Diente de sierra',
};
export const TEXTO_TECHO: Record<TipoTecho, string> = {
  plano: 'La azotea queda plana.',
  'una-agua': 'Un solo plano inclinado: sube de un lado al otro (cierre vertical en el lado alto).',
  'dos-aguas': 'Dos planos que se encuentran en la cumbrera, al medio; los hastiales se cierran.',
  mariposa: 'Dos planos que bajan hacia el medio (limahoya): la inclinación invertida.',
  'cuatro-aguas': 'Cuatro planos con la misma pendiente: cumbrera en el sentido largo y limatesas en las esquinas.',
  piramidal: 'Todos los lados suben hasta un punto, en el centro de la planta.',
  boveda: 'Medio cilindro (cañón corrido) a lo largo de la cumbrera; los testeros se cierran.',
  cupula: 'Una cúpula sobre la planta, con la clave en el centro.',
  sierra: 'Dientes a un agua, uno al lado del otro (como un shed industrial), con el lado vertical vidriado.',
};
export const TECHO_POR_DEFECTO: Techo = { tipo: 'dos-aguas', altura: 6, giro: 0, dientes: 4, cierre: 'vidrio' };

const TIPOS = Object.keys(NOMBRE_TECHO) as TipoTecho[];
/** ¿es un techo de remate bien formado? (al leer un proyecto o el Excel) */
export function techoValido(x: unknown): x is Techo {
  if (!x || typeof x !== 'object') return false;
  const t = x as Record<string, unknown>, num = (v: unknown) => v === undefined || v === null || (typeof v === 'number' && isFinite(v));
  return TIPOS.includes(t.tipo as TipoTecho) && typeof t.altura === 'number' && isFinite(t.altura) && t.altura >= 0 && num(t.giro) && num(t.dientes)
    && (t.cierre === undefined || t.cierre === null || t.cierre === 'vidrio' || t.cierre === 'opaco');
}

export interface P3 { x: number; y: number; z: number }
export interface GeometriaTecho {
  /** triángulos de la cubierta (z desde la azotea) */
  caras: P3[][];
  /** paños verticales de cierre (cuadriláteros), desde la azotea hasta la cubierta */
  cierres: P3[][];
  altura: number;
}

const EPS = 1e-7;
type Plano = { a: number; b: number; c: number };                           // z = a·x + b·y + c
const enPlano = (f: Plano, q: Punto) => f.a * q.x + f.b * q.y + f.c;
const area2 = (q: Punto[]) => q.reduce((s, a, i) => { const b = q[(i + 1) % q.length]; return s + a.x * b.y - b.x * a.y; }, 0);

/** recorte de un convexo por el semiplano g(q) ≤ 0 (g afín) */
function recortar(q: Punto[], g: (p: Punto) => number): Punto[] {
  const out: Punto[] = [];
  for (let i = 0; i < q.length; i++) {
    const a = q[i], b = q[(i + 1) % q.length], ga = g(a), gb = g(b);
    if (ga <= EPS) out.push(a);
    if ((ga < -EPS && gb > EPS) || (ga > EPS && gb < -EPS)) { const t = ga / (ga - gb); out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }); }
  }
  return out.length >= 3 && Math.abs(area2(out)) > 1e-9 ? out : [];
}
const abanico = (q: Punto[], z: (p: Punto) => number): P3[][] => {
  const t: P3[][] = [];
  for (let i = 1; i + 1 < q.length; i++) t.push([q[0], q[i], q[i + 1]].map(p => ({ x: p.x, y: p.y, z: z(p) })));
  return t;
};

/** el centro de la planta (baricentro del área) */
export function centroPlanta(q: Punto[]): Punto {
  let A = 0, cx = 0, cy = 0;
  q.forEach((a, i) => { const b = q[(i + 1) % q.length], k = a.x * b.y - b.x * a.y; A += k; cx += (a.x + b.x) * k; cy += (a.y + b.y) * k; });
  return Math.abs(A) < 1e-12 ? { x: q.reduce((s, p) => s + p.x, 0) / q.length, y: q.reduce((s, p) => s + p.y, 0) / q.length } : { x: cx / (3 * A), y: cy / (3 * A) };
}

/**
 * La cubierta sobre la planta «base» (antihoraria o no; las curvas ya en puntos). z = 0 es la azotea.
 * Una planta degenerada o el techo plano devuelven todo vacío.
 */
export function geometriaTecho(base: Punto[], t: Techo): GeometriaTecho {
  const vacio: GeometriaTecho = { caras: [], cierres: [], altura: 0 };
  const H = Math.max(0, t.altura);
  if (t.tipo === 'plano' || H < 1e-6 || base.length < 3) return vacio;
  const q = limpiar(base);
  if (q.length < 3) return vacio;
  const tris = triangular(q);
  const c = centroPlanta(q);
  // marco de la cumbrera: u a lo largo, w de través
  const g = ((t.giro ?? 0) * Math.PI) / 180, ux = Math.cos(g), uy = Math.sin(g);
  const U = (p: Punto) => (p.x - c.x) * ux + (p.y - c.y) * uy, W = (p: Punto) => -(p.x - c.x) * uy + (p.y - c.y) * ux;
  const ws = q.map(W), us = q.map(U);
  const w0 = Math.min(...ws), w1 = Math.max(...ws), wm = (w0 + w1) / 2, hw = Math.max(1e-6, (w1 - w0) / 2);
  const u0 = Math.min(...us), u1 = Math.max(...us), hu = Math.max(1e-6, (u1 - u0) / 2);
  // un plano z = k·w + m en coordenadas de la planta
  const planoW = (k: number, m: number): Plano => ({ a: -k * uy, b: k * ux, c: m - k * (-c.x * uy + c.y * ux) });
  const planoU = (k: number, m: number): Plano => ({ a: k * ux, b: k * uy, c: m - k * (c.x * ux + c.y * uy) });
  const caras: P3[][] = [];
  let zEn: (p: Punto) => number;
  /** el mínimo (o el máximo) de los planos: cada triángulo se parte donde manda cada uno */
  const porPlanos = (planos: Plano[], max = false) => {
    const s = max ? -1 : 1;
    tris.forEach(tri => planos.forEach((fi, i) => {
      let pz = tri;
      for (let j = 0; j < planos.length && pz.length; j++) if (j !== i) { const fj = planos[j]; pz = recortar(pz, p => s * (enPlano(fi, p) - enPlano(fj, p))); }
      if (pz.length) caras.push(...abanico(pz, p => enPlano(fi, p)));
    }));
    zEn = p => { const v = planos.map(f => enPlano(f, p)); return Math.max(0, max ? Math.max(...v) : Math.min(...v)); };
  };
  /** fajas de w (para las curvas y los dientes): cada triángulo recortado entre dos rectas paralelas a la cumbrera */
  const fajas = (cortes: number[], z: (p: Punto, k: number) => number) => {
    tris.forEach(tri => { for (let k = 0; k + 1 < cortes.length; k++) {
      const pz = recortar(recortar(tri, p => cortes[k] - W(p)), p => W(p) - cortes[k + 1]);
      if (pz.length) caras.push(...abanico(pz, p => z(p, k)));
    } });
  };
  const cierres: P3[][] = [];
  switch (t.tipo) {
    case 'una-agua': porPlanos([planoW(H / (2 * hw), H / 2 - (H / (2 * hw)) * wm)]); break;
    case 'dos-aguas': porPlanos([planoW(H / hw, H - (H / hw) * wm), planoW(-H / hw, H + (H / hw) * wm)]); break;
    case 'mariposa': porPlanos([planoW(H / hw, -(H / hw) * wm), planoW(-H / hw, (H / hw) * wm)], true); break;
    case 'cuatro-aguas': {
      // la misma pendiente en los cuatro (la del lado corto: la cumbrera va por el sentido largo); si la cumbrera
      // quedara más alta que lo pedido, la cubierta se corta plana a esa altura (un plano más, horizontal)
      const k = H / Math.min(hw, hu);
      porPlanos([planoW(k, -k * w0), planoW(-k, k * w1), planoU(k, -k * u0), planoU(-k, k * u1), { a: 0, b: 0, c: H }]);
      break;
    }
    case 'boveda': {
      const n = 48, cortes = Array.from({ length: n + 1 }, (_, i) => w0 + ((w1 - w0) * i) / n);
      zEn = p => { const s = (W(p) - wm) / hw; return H * Math.sqrt(Math.max(0, 1 - s * s)); };
      fajas(cortes, p => zEn(p));
      break;
    }
    case 'sierra': {
      const n = Math.max(1, Math.round(t.dientes ?? 4)), paso = (w1 - w0) / n, cortes = Array.from({ length: n + 1 }, (_, i) => w0 + paso * i);
      const zk = (p: Punto, k: number) => (H * (W(p) - cortes[k])) / paso;
      zEn = p => { const k = Math.min(n - 1, Math.max(0, Math.floor((W(p) - w0) / paso - 1e-9))); return Math.max(0, zk(p, k)); };
      fajas(cortes, zk);
      // la cara vertical de cada diente (vidriada), donde la cubierta salta de H a 0
      for (let k = 1; k < n; k++) {
        const wk = cortes[k];
        tris.forEach(tri => {
          // la recta w = wk corta el triángulo en un segmento: sus puntos sobre la recta
          const enR = recortar(tri, p => W(p) - wk).filter(p => Math.abs(W(p) - wk) < 1e-6);
          if (enR.length >= 2) { const [a, b] = enR; if (Math.hypot(a.x - b.x, a.y - b.y) > 1e-6) cierres.push([{ ...a, z: 0 }, { ...b, z: 0 }, { ...b, z: H }, { ...a, z: H }]); }
        });
      }
      break;
    }
    case 'piramidal': case 'cupula': {
      // en abanico desde el centro: cada lado del borde con el centro (piramidal: planos; cúpula: anillos)
      const n = t.tipo === 'piramidal' ? 1 : 24;
      const zr = (r: number) => (t.tipo === 'piramidal' ? H * (1 - r) : H * Math.sqrt(Math.max(0, 1 - r * r)));
      const en = (p: Punto, r: number): P3 => ({ x: c.x + (p.x - c.x) * r, y: c.y + (p.y - c.y) * r, z: zr(r) });
      for (let i = 0; i < q.length; i++) {
        const a = q[i], b = q[(i + 1) % q.length];
        for (let k = 0; k < n; k++) {
          const r0 = 1 - k / n, r1 = 1 - (k + 1) / n;
          if (k === n - 1) caras.push([en(a, r0), en(b, r0), en(a, 0)]);
          else caras.push([en(a, r0), en(b, r0), en(b, r1)], [en(a, r0), en(b, r1), en(a, r1)]);
        }
      }
      zEn = () => 0;
      break;
    }
    default: return vacio;
  }
  // cierres: por el borde, donde la cubierta no apoya en la azotea (cada lado partido en tramos de hasta 0,5 m)
  for (let i = 0; i < q.length; i++) {
    const a = q[i], b = q[(i + 1) % q.length], L = Math.hypot(b.x - a.x, b.y - a.y), m = Math.max(1, Math.ceil(L / 0.5));
    for (let k = 0; k < m; k++) {
      const p0 = { x: a.x + ((b.x - a.x) * k) / m, y: a.y + ((b.y - a.y) * k) / m }, p1 = { x: a.x + ((b.x - a.x) * (k + 1)) / m, y: a.y + ((b.y - a.y) * (k + 1)) / m };
      const z0 = zEn!(p0), z1 = zEn!(p1);
      if (z0 < 1e-4 && z1 < 1e-4) continue;
      cierres.push([{ ...p0, z: 0 }, { ...p1, z: 0 }, { ...p1, z: z1 }, { ...p0, z: z0 }]);
    }
  }
  const altura = caras.reduce((m, tr) => Math.max(m, ...tr.map(v => v.z)), 0);
  return { caras, cierres, altura };
}

/** área de la cubierta (m², la superficie inclinada) */
export const areaCubierta = (g: GeometriaTecho) => g.caras.reduce((s, [a, b, c]) => {
  const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z, vx = c.x - a.x, vy = c.y - a.y, vz = c.z - a.z;
  return s + Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
}, 0);
/** área en planta que cubre (m²): la proyección de las caras */
export const areaProyectada = (g: GeometriaTecho) => g.caras.reduce((s, [a, b, c]) => s + Math.abs((b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y)) / 2, 0);
