/**
 * La carta del techo de remate (Diseño → Losa → Altura, y el atajo de «Forma en altura»): el tipo de cubierta con su
 * dibujo en alzado, la altura, hacia dónde va la cumbrera, los dientes de un shed y si los cierres son de vidrio.
 */
import { estado } from './estado';
import { areaCubierta, geometriaTecho, NOMBRE_TECHO, TECHO_POR_DEFECTO, TEXTO_TECHO, type Techo, type TipoTecho } from '../engine/techo';
import { carpinteriaDeNivel, plantaDeNivel, puntosSilueta } from '../engine/silueta';

const NS = 'http://www.w3.org/2000/svg';
/** el alzado de cada cubierta, de 40 × 20 (la base en y = 18) */
const ICONO: Record<TipoTecho, string> = {
  plano: 'M4 18 H36',
  'una-agua': 'M4 18 V8 L36 14 V18',
  'dos-aguas': 'M4 18 V13 L20 4 L36 13 V18',
  mariposa: 'M4 18 V5 L20 12 L36 5 V18',
  'cuatro-aguas': 'M4 18 L12 8 H28 L36 18',
  piramidal: 'M4 18 L20 3 L36 18',
  boveda: 'M4 18 V14 Q20 -4 36 14 V18',
  cupula: 'M4 18 Q4 3 20 3 Q36 3 36 18',
  sierra: 'M4 18 V8 L14 14 V8 L25 14 V8 L36 14 V18',
};
const icono = (t: TipoTecho) => {
  const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 40 20'); s.setAttribute('width', '40'); s.setAttribute('height', '20'); s.setAttribute('aria-hidden', 'true');
  const pth = document.createElementNS(NS, 'path'); pth.setAttribute('d', ICONO[t]); pth.setAttribute('fill', 'none'); pth.setAttribute('stroke', 'currentColor'); pth.setAttribute('stroke-width', '1.6'); pth.setAttribute('stroke-linejoin', 'round');
  s.append(pth); return s;
};

/** la planta de la azotea donde apoya el techo (la carpintería si la hay, si no la losa) */
export function baseTecho(): { x: number; y: number }[] {
  const p = estado.proyecto, i = p.niveles.reduce((m, n, k) => (n.cota > p.niveles[m].cota ? k : m), 0);
  return puntosSilueta(carpinteriaDeNivel(p, i)?.v ?? plantaDeNivel(p, i).silueta, 2);
}

export function seccionTecho(ab: { abierto: boolean }): HTMLElement {
  const p = estado.proyecto, t = p.techo ?? null;
  const det = document.createElement('details'); det.className = 'esquinas-torre techo-carta'; det.open = ab.abierto;
  det.addEventListener('toggle', () => { ab.abierto = det.open; });
  const sum = document.createElement('summary'); sum.textContent = `Techo de remate${t && t.tipo !== 'plano' ? ` · ${NOMBRE_TECHO[t.tipo].toLowerCase()}` : ''}`; det.append(sum);
  const nota = (x: string) => Object.assign(document.createElement('p'), { className: 'nota-losa', textContent: x });
  det.append(nota('Una cubierta arriba de la azotea, para las torres que no terminan planas. Es de diseño: se ve en el 3D, pero el cálculo sigue tomando la torre hasta la azotea.'));
  const poner = (f: (q: Techo) => void) => estado.cambiar(pp => { const q: Techo = { ...(pp.techo ?? TECHO_POR_DEFECTO) }; f(q); pp.techo = q.tipo === 'plano' ? null : q; });
  // los tipos, con su alzado
  const gal = document.createElement('div'); gal.className = 'galeria-techos'; gal.setAttribute('role', 'group'); gal.setAttribute('aria-label', 'Tipo de cubierta');
  (Object.keys(NOMBRE_TECHO) as TipoTecho[]).forEach(k => {
    const b = document.createElement('button'); b.type = 'button'; b.title = `${NOMBRE_TECHO[k]}: ${TEXTO_TECHO[k]}`;
    b.setAttribute('aria-pressed', String((t?.tipo ?? 'plano') === k));
    b.append(icono(k), Object.assign(document.createElement('span'), { textContent: NOMBRE_TECHO[k].replace(' (sin techo)', '') }));
    b.addEventListener('click', () => poner(q => { q.tipo = k; }));
    gal.append(b);
  });
  det.append(gal);
  if (!t || t.tipo === 'plano') return det;
  det.append(nota(TEXTO_TECHO[t.tipo]));
  const campo = (rot: string, val: number, paso: number, min: number, f: (x: number, q: Techo) => void, unidad = 'm') => {
    const l = document.createElement('label'); l.className = 'campo-esq';
    const i = document.createElement('input'); i.type = 'number'; i.step = String(paso); i.min = String(min); i.value = String(val); i.style.width = '6em';
    i.addEventListener('change', () => { const x = parseFloat(i.value.replace(',', '.')); if (isFinite(x) && x >= min) poner(q => f(x, q)); });
    const d = document.createElement('span'); d.append(i, ` ${unidad}`);
    l.append(rot, d); return l;
  };
  det.append(campo('altura de la cubierta', t.altura, 0.5, 0, (x, q) => { q.altura = x; }));
  if (t.tipo !== 'piramidal' && t.tipo !== 'cupula') {
    det.append(campo(t.tipo === 'una-agua' ? 'sube hacia (giro de la cumbrera)' : 'giro de la cumbrera', t.giro ?? 0, 15, -360, (x, q) => { q.giro = x; }, '°'));
    const gs = document.createElement('div'); gs.className = 'galeria-perfiles';
    ([[0, 'Cumbrera en x'], [90, 'Cumbrera en y']] as const).forEach(([g, txt]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = txt; b.setAttribute('aria-pressed', String(Math.abs((t.giro ?? 0) - g) < 1e-9)); b.addEventListener('click', () => poner(q => { q.giro = g; })); gs.append(b); });
    det.append(gs);
  }
  if (t.tipo === 'sierra') det.append(campo('dientes', t.dientes ?? 4, 1, 1, (x, q) => { q.dientes = Math.round(x); }, ''));
  const g = geometriaTecho(baseTecho(), t);
  if (g.cierres.length) {
    const l = document.createElement('div'); l.className = 'galeria-perfiles';
    ([['vidrio', 'Cierres de vidrio'], ['opaco', 'Cierres ciegos']] as const).forEach(([c, txt]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = txt; b.setAttribute('aria-pressed', String((t.cierre ?? 'vidrio') === c)); b.addEventListener('click', () => poner(q => { q.cierre = c; })); l.append(b); });
    det.append(l);
  }
  const f = (x: number) => x.toFixed(1).replace('.', ',');
  det.append(nota(g.caras.length ? `Cubierta de ${f(areaCubierta(g))} m², hasta ${f(g.altura)} m sobre la azotea.` : 'Con esta altura no hay cubierta.'));
  const quitar = document.createElement('button'); quitar.type = 'button'; quitar.textContent = 'Quitar el techo'; quitar.addEventListener('click', () => estado.cambiar(pp => { pp.techo = null; }));
  det.append(quitar);
  return det;
}
