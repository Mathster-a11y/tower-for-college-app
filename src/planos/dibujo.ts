/**
 * Planos de arquitectura: el modelo de un dibujo en 2D, en metros (x a la derecha, y hacia arriba), con capas que
 * siguen el dibujo técnico de la IRAM (4502: tipos y espesores de línea; 4504: formatos; 4508: rótulo; 4509 y 4513:
 * escalas y cotas). Cada capa tiene su espesor en el papel (mm), su tipo de línea y el color con el que viaja al DXF
 * (en los estudios, el color es el grosor de ploteo: una tabla de ploteo por colores).
 *
 * Un dibujo no sabe de hojas ni de escalas: la lámina lo pone a escala y el PDF y el DXF lo escriben.
 */
export interface P { x: number; y: number }

/** tipos de línea de la IRAM 4502: continua, de trazos (oculta), de trazo y punto (ejes y planos de corte) */
export type TipoLinea = 'continua' | 'trazos' | 'trazo-punto';
export interface Capa {
  nombre: string;
  /** espesor en el papel (mm), de la serie 0,13 · 0,18 · 0,25 · 0,35 · 0,5 · 0,7 · 1 */
  grosor: number;
  tipo: TipoLinea;
  /** color de AutoCAD (ACI) para el DXF: cada grosor su color, como en una tabla de ploteo */
  aci: number;
  /** gris del trazo en el PDF (0 negro · 1 blanco) */
  gris: number;
  descripcion: string;
}

export const CAPAS = {
  corte: { nombre: 'A-CORTE', grosor: 0.7, tipo: 'continua', aci: 1, gris: 0, descripcion: 'Lo cortado por el plano (muros, columnas, losas): línea gruesa' },
  contorno: { nombre: 'A-CONTORNO', grosor: 0.5, tipo: 'continua', aci: 2, gris: 0, descripcion: 'Contornos visibles cercanos (bordes de losa, carpintería cortada)' },
  vista: { nombre: 'A-VISTA', grosor: 0.25, tipo: 'continua', aci: 3, gris: 0.1, descripcion: 'Lo que se ve más allá del plano de corte' },
  lejos: { nombre: 'A-VISTA-LEJANA', grosor: 0.13, tipo: 'continua', aci: 8, gris: 0.35, descripcion: 'Lo que se ve lejos (paneles, montantes del fondo)' },
  carpinteria: { nombre: 'A-CARPINTERIA', grosor: 0.25, tipo: 'continua', aci: 4, gris: 0.05, descripcion: 'Carpintería: marcos, paños, vidrios' },
  oculto: { nombre: 'A-OCULTO', grosor: 0.18, tipo: 'trazos', aci: 6, gris: 0.15, descripcion: 'Lo que está arriba del plano de corte u oculto (vigas, voladizos)' },
  ejes: { nombre: 'A-EJES', grosor: 0.18, tipo: 'trazo-punto', aci: 5, gris: 0.2, descripcion: 'Ejes y planos de corte' },
  cotas: { nombre: 'A-COTAS', grosor: 0.18, tipo: 'continua', aci: 7, gris: 0, descripcion: 'Cotas y líneas de nivel' },
  textos: { nombre: 'A-TEXTOS', grosor: 0.25, tipo: 'continua', aci: 7, gris: 0, descripcion: 'Textos, títulos y referencias' },
  rayado: { nombre: 'A-RAYADO', grosor: 0.13, tipo: 'continua', aci: 9, gris: 0.25, descripcion: 'Rayados y rellenos de lo cortado' },
  terreno: { nombre: 'A-TERRENO', grosor: 1, tipo: 'continua', aci: 1, gris: 0, descripcion: 'Línea del terreno natural' },
} satisfies Record<string, Capa>;
export type NombreCapa = keyof typeof CAPAS;

/**
 * relleno de un área: «macizo» (el poché de lo cortado a escala chica, gris oscuro), «hormigon» (rayado a 45° de la
 * IRAM para el hormigón, a escala grande), «tierra» (rayado del terreno), «vidrio» (gris muy claro) o nada
 */
export type Relleno = 'macizo' | 'hormigon' | 'estructura' | 'tierra' | 'vidrio' | 'claro' | 'sombra' | 'mortero' | 'aislacion' | 'ceramico' | 'metal' | 'yeso' | null;
/**
 * cómo se pinta cada relleno (rayados de materiales en corte, como en la IRAM 4507): un gris de fondo y rayas a un
 * ángulo cada «paso» mm de papel. Hormigón a 45°; tierra a 45°, fino; mortero y contrapiso a 135°; aislación
 * cuadriculada fina; cerámico a 45° muy junto; metal casi negro; yeso y vidrio en gris claro.
 */
export const PATRONES: Record<Exclude<Relleno, null>, { gris?: number; rayas?: { ang: number; paso: number }[] }> = {
  macizo: { gris: 0.32 }, vidrio: { gris: 0.93 }, claro: { gris: 0.86 }, yeso: { gris: 0.9 }, metal: { gris: 0.12 },
  hormigon: { rayas: [{ ang: 45, paso: 2 }] },
  // la estructura de hormigón cortada en plantas y cortes: gris medio con el rayado del hormigón (se lee a 1:50 y a 1:500)
  estructura: { gris: 0.62, rayas: [{ ang: 45, paso: 1.1 }] }, sombra: { gris: 0.8 }, tierra: { rayas: [{ ang: 45, paso: 1.2 }] },
  mortero: { rayas: [{ ang: 135, paso: 1.6 }] }, aislacion: { rayas: [{ ang: 45, paso: 1.1 }, { ang: 135, paso: 1.1 }] },
  ceramico: { rayas: [{ ang: 45, paso: 0.8 }] },
};

/** un color (#rrggbb) para lo que no es blanco y negro: los esfuerzos del exo (rojo tracción, azul compresión) */
export type Color = string;
export type Entidad =
  | { t: 'linea'; a: P; b: P; capa: NombreCapa; color?: Color }
  | { t: 'poli'; pts: P[]; cerrada: boolean; capa: NombreCapa; color?: Color }
  | { t: 'area'; pts: P[]; huecos?: P[][]; relleno: Relleno; capa: NombreCapa; borde?: boolean; color?: Color }
  | { t: 'circulo'; c: P; r: number; capa: NombreCapa; relleno?: Relleno; color?: Color }
  /** texto: alto en el papel (mm), así se lee igual a cualquier escala */
  | { t: 'texto'; p: P; s: string; alto: number; capa: NombreCapa; ancla?: 'inicio' | 'medio' | 'fin'; rot?: number; negrita?: boolean; /** fondo blanco detrás (se lee sobre rayados) */ fondo?: boolean }
  /** cota alineada de a a b, corrida «d» (m) hacia su izquierda; el texto es la medida en metros */
  | { t: 'cota'; a: P; b: P; d: number; capa: NombreCapa; texto?: string }
  /** una imagen (el 3D sombreado o en color, debajo de las líneas): JPEG en base64, ocupa el rectángulo de p0 a p1 */
  /** «alfa»: el canal de transparencia (zlib, base64), para que la imagen no tenga fondo; «png»: la misma con transparencia, para la pantalla */
  | { t: 'imagen'; p0: P; p1: P; jpeg: string; ancho: number; alto: number; capa: NombreCapa; alfa?: string; png?: string }
  /** nivel: el triángulo con la cota (+3,50) en el punto p */
  | { t: 'nivel'; p: P; valor: number; capa: NombreCapa; lado?: 'izq' | 'der'; nombre?: string };

export type ClaseDibujo = 'planta' | 'corte' | 'vista' | 'techos' | 'cimientos' | 'detalle' | 'imagen' | 'exo' | 'implantacion' | 'ampliacion' | 'estructura';
export interface Dibujo {
  titulo: string;
  clase?: ClaseDibujo;
  /** subtítulo chico debajo (qué es, a qué altura se corta) */
  sub?: string;
  entidades: Entidad[];
  /** escala sugerida (1:n) */
  escala?: number;
  /** una perspectiva: no tiene escala (la lámina la hace entrar y dice «sin escala») */
  sinEscala?: boolean;
  /** flecha de norte (ángulo en grados, 90 = arriba) */
  norte?: number | null;
  /** la cota y (m) que se alinea con la de los demás dibujos de la fila de una lámina (el terreno de las vistas) */
  ref?: number;
  /** notas a poner con flecha (las anclas ya en coordenadas del dibujo): ver ponerNotas en lineas3d.ts */
  notas?: { p: P; titulo: string; sub?: string }[];
}

/** la caja que ocupa un dibujo (m), con las cotas y textos aproximados */
export function cajaDibujo(d: Dibujo): { x0: number; y0: number; x1: number; y1: number } {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const pt = (q: P) => { x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x); y1 = Math.max(y1, q.y); };
  d.entidades.forEach(e => {
    if (e.t === 'linea') { pt(e.a); pt(e.b); }
    else if (e.t === 'poli' || e.t === 'area') e.pts.forEach(pt);
    else if (e.t === 'circulo') { pt({ x: e.c.x - e.r, y: e.c.y - e.r }); pt({ x: e.c.x + e.r, y: e.c.y + e.r }); }
    else if (e.t === 'texto') {
      // el texto ocupa su ancho en el papel: en metros, a la escala del dibujo
      const w = anchoTextoMm(e.s, e.alto, !!e.negrita) * (d.escala ?? 100) / 1000, h = e.alto * (d.escala ?? 100) / 1000;
      const rot = Math.abs(e.rot ?? 0) > 45;
      const x0t = e.ancla === 'medio' ? -w / 2 : e.ancla === 'fin' ? -w : 0;
      if (rot) { pt({ x: e.p.x - h, y: e.p.y + x0t }); pt({ x: e.p.x + h, y: e.p.y + x0t + w }); }
      else { pt({ x: e.p.x + x0t, y: e.p.y }); pt({ x: e.p.x + x0t + w, y: e.p.y + h }); }
    }
    else if (e.t === 'imagen') { pt(e.p0); pt(e.p1); }
    else if (e.t === 'nivel') { const k = (d.escala ?? 100) / 1000; pt(e.p); pt({ x: e.p.x + (e.lado === 'izq' ? -1 : 1) * (e.nombre ? 26 : 18) * k, y: e.p.y + 3.5 * k }); }
    else if (e.t === 'cota') { const L = Math.hypot(e.b.x - e.a.x, e.b.y - e.a.y) || 1, nx = -(e.b.y - e.a.y) / L, ny = (e.b.x - e.a.x) / L; pt(e.a); pt(e.b); pt({ x: e.a.x + nx * e.d, y: e.a.y + ny * e.d }); pt({ x: e.b.x + nx * e.d, y: e.b.y + ny * e.d }); }
  });
  if (!isFinite(x0)) return { x0: 0, y0: 0, x1: 1, y1: 1 };
  return { x0, y0, x1, y1 };
}

/** escalas normalizadas (IRAM 4509) para arquitectura */
/** las escalas normalizadas (IRAM 4505); las intermedias (1:75, 1:125, 1:150) solo para llenar una lámina ya armada */
export const ESCALAS = [5, 10, 20, 25, 50, 75, 100, 125, 150, 200, 250, 500, 1000, 2000, 2500];
/** la serie con la que se elige la escala de cada dibujo (después la lámina la agranda con las intermedias si entran) */
export const ESCALAS_BASE = ESCALAS.filter(e => e !== 75 && e !== 125 && e !== 150);
/** la escala más grande de la serie con la que el dibujo entra en el lugar (ancho × alto, mm) */
export function escalaQueEntra(d: Dibujo, ancho: number, alto: number): number {
  const c = cajaDibujo(d), w = (c.x1 - c.x0) * 1000, h = (c.y1 - c.y0) * 1000;
  for (const n of ESCALAS) if (w / n <= ancho && h / n <= alto) return n;
  return ESCALAS[ESCALAS.length - 1];
}

/** cota en metros como se escribe en un plano: 3,50 · 12,05 (dos decimales, coma) */
export const fm = (x: number) => x.toFixed(2).replace('.', ',').replace('-', '−');
/** nivel con signo: +3,50 · −2,80 · ±0,00 */
export const fNivel = (z: number) => (Math.abs(z) < 0.005 ? '±0,00' : `${z > 0 ? '+' : '−'}${Math.abs(z).toFixed(2).replace('.', ',')}`);

/** ancho aproximado de un texto en Helvetica, en «em» (multiplicar por el cuerpo) */
export function anchoTexto(s: string, negrita = false): number {
  let w = 0;
  for (const ch of s) w += /[il.,:;'|!]/.test(ch) ? 0.28 : /[mwMW]/.test(ch) ? 0.85 : /[A-ZÁÉÍÓÚÑ]/.test(ch) ? 0.68 : /[0-9]/.test(ch) ? 0.556 : ch === ' ' ? 0.28 : 0.53;
  return w * (negrita ? 1.05 : 1);
}
/** ancho en mm de un texto de «alto» mm de mayúscula (el cuerpo es 1,35 veces el alto) */
export const anchoTextoMm = (s: string, alto: number, negrita = false) => anchoTexto(s, negrita) * alto * 1.35;
/** el nombre de un nivel para un plano: lo de antes del primer paréntesis o dos puntos (los nombres largos se cortan) */
export function nombreCorto(n: string, max = 22): string {
  const s = n.split(/\s*[(:]/)[0].trim() || n;
  return s.length > max ? s.slice(0, max - 1) + '…' : s;
}
