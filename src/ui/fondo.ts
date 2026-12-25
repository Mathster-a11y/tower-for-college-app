/**
 * Foto o plano de fondo de la planta: moverla, girarla y agrandarla con el mouse, nivelarla con dos puntos, enderezarla
 * (una foto sacada en perspectiva: se marcan las esquinas de algo rectangular y queda como un plano) y guardarla con el
 * proyecto: en este navegador (IndexedDB, por nombre de proyecto) y adentro del archivo .json que se descarga.
 */
import { estado } from './estado';
import type { ApiPlanta } from './colocar';
import type { Punto } from '../engine/silueta';
import { aplicarH, componerH, cuadrilateroSano, cuadroEnderezado, homografia, ordenarCuatro, remuestrear } from '../engine/homografia';

type Calco = NonNullable<typeof estado.calco>;
type Vista = { X: (x: number) => number; Y: (y: number) => number; escala: number };
const RAD = Math.PI / 180, LADO_MAX = 3000;
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const num = (t: string) => { const v = parseFloat(t.replace(',', '.')); return isFinite(v) ? v : NaN; };
const fmt = (v: number, d = 2) => String(+v.toFixed(d)).replace('.', ',');

// ---------------------------------------------------------------- guardado en el navegador
interface Ficha { nombre: string; fecha: number; blob: Blob; original?: Blob; datos: Omit<Calco, 'url' | 'blob' | 'original'> }
const abrirBase = () => new Promise<IDBDatabase>((ok, mal) => {
  const r = indexedDB.open('torre3d', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('fotos', { keyPath: 'nombre' }); };
  r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error);
});
async function enBase<T>(modo: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const b = await abrirBase();
  try { return await new Promise<T>((ok, mal) => { const t = b.transaction('fotos', modo), r = f(t.objectStore('fotos')); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => mal(t.error); }); } finally { b.close(); }
}
const clave = () => estado.proyecto.nombre || 'Proyecto';

// ---------------------------------------------------------------- foto ↔ archivo del proyecto
const aDataURL = (b: Blob) => new Promise<string>((ok, mal) => { const f = new FileReader(); f.onload = () => ok(String(f.result)); f.onerror = () => mal(f.error); f.readAsDataURL(b); });
const aBlob = (d: string) => { const [cab, cuerpo] = d.split(','), t = atob(cuerpo), a = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) a[i] = t.charCodeAt(i); return new Blob([a], { type: /^data:(image\/(?:jpeg|png|webp))/.exec(cab)?.[1] ?? 'image/jpeg' }); };
export type FotoArchivo = Ficha['datos'] & { imagen: string };
/** la foto de la planta para escribirla en el .json (null si no hay) */
export async function fotoParaArchivo(): Promise<FotoArchivo | null> {
  const c = estado.calco; if (!c?.blob) return null;
  return { ...datosDe(c), imagen: await aDataURL(c.blob) };
}
/** saca del texto de un .json la foto que trae, sin tocar el resto: { texto sin la foto, foto } */
export function separarFoto(texto: string): { proyecto: unknown; foto: FotoArchivo | null } {
  let p: Record<string, unknown>;
  try { p = JSON.parse(texto) as Record<string, unknown>; } catch { return { proyecto: texto, foto: null }; }
  if (!p || typeof p !== 'object' || !('fotoPlanta' in p)) return { proyecto: texto, foto: null };
  const { fotoPlanta: f, ...resto } = p, q = f as FotoArchivo;
  const sana = !!q && typeof q.imagen === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(q.imagen) && [q.aspecto, q.ancho, q.x, q.y, q.opacidad].every(v => typeof v === 'number' && isFinite(v)) && q.ancho > 0 && q.aspecto > 0;
  return { proyecto: resto, foto: sana ? q : null };
}
const datosDe = (c: Calco): Ficha['datos'] => ({ aspecto: c.aspecto, ancho: c.ancho, x: c.x, y: c.y, opacidad: c.opacidad, ...(c.giro ? { giro: c.giro } : {}), ...(c.oculto ? { oculto: true } : {}), ...(c.nombre ? { nombre: c.nombre } : {}) });
const ponerFicha = (datos: Ficha['datos'], blob: Blob, original?: Blob): Calco => ({ ...datos, blob, ...(original ? { original } : {}), url: URL.createObjectURL(blob) });

// ---------------------------------------------------------------- imágenes
const aLienzo = async (b: Blob, ladoMax: number) => {
  const im = await createImageBitmap(b), f = Math.min(1, ladoMax / Math.max(im.width, im.height));
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(im.width * f)); c.height = Math.max(1, Math.round(im.height * f));
  const x = c.getContext('2d', { willReadFrequently: true })!; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height); im.close();
  return c;
};
const aJPEG = (c: HTMLCanvasElement) => new Promise<Blob>((ok, mal) => c.toBlob(b => (b ? ok(b) : mal(new Error('no se pudo guardar la imagen'))), 'image/jpeg', 0.86));

/** esquinas de la foto en la planta: arriba izq., arriba der., abajo der., abajo izq. */
export function esquinasFoto(c: Pick<Calco, 'x' | 'y' | 'ancho' | 'aspecto' | 'giro'>): Punto[] {
  const a = c.ancho / 2, h = (c.ancho * c.aspecto) / 2, k = Math.cos((c.giro ?? 0) * RAD), s = Math.sin((c.giro ?? 0) * RAD);
  return [[-a, h], [a, h], [a, -h], [-a, -h]].map(([u, v]) => ({ x: c.x + u * k - v * s, y: c.y + u * s + v * k }));
}

export function montarFondo(api: ApiPlanta & { escalar: () => void; trabajar: () => void }) {
  const { svg, el } = api;
  let modo: null | 'mover' | 'enderezar' | 'nivelar' = null, vista: Vista = { X: x => x, Y: y => y, escala: 1 };
  /** cómo estaba al empezar (Esc vuelve ahí) */
  let antes: Partial<Calco> | null = null;
  let cuatro: Punto[] = [], real = { b: NaN, h: NaN }, recortar = false, dos: Punto[] = [], cursor: Punto | null = null;
  let arr: { t: 'foto' | 'girar' | 'escala' | 'punto'; i: number; q0: Punto; c0: Calco; sx: number; sy: number; movio: boolean } | null = null;

  // ---------------------------------------------------------------- cargar, guardar y quitar
  let aGuardar = 0;
  const guardar = () => { clearTimeout(aGuardar); aGuardar = window.setTimeout(guardarYa, 400); };
  async function guardarYa() {
    const c = estado.calco; if (!c?.blob) return;
    try {
      const f: Ficha = { nombre: clave(), fecha: Date.now(), blob: c.blob, ...(c.original ? { original: c.original } : {}), datos: datosDe(c) };
      await enBase('readwrite', s => s.put(f));
      const todas = await enBase<Ficha[]>('readonly', s => s.getAll());
      // quedan las 12 últimas (una por proyecto)
      for (const v of todas.sort((a, b) => b.fecha - a.fecha).slice(12)) await enBase('readwrite', s => s.delete(v.nombre));
    } catch { /* sin IndexedDB (modo privado): la foto queda solo en esta pestaña y en el .json */ }
  }
  /** la foto guardada para este proyecto (si hay) */
  async function traer() {
    const k = clave();
    let f: Ficha | undefined; try { f = await enBase<Ficha | undefined>('readonly', s => s.get(k)); } catch { return; }
    if (!f || estado.calco || clave() !== k) return;
    estado.calco = ponerFicha(f.datos, f.blob, f.original); armar(); api.dibujar();
  }
  function soltarURL(c: Calco | null) { if (c) URL.revokeObjectURL(c.url); }
  /** una foto nueva (de un archivo o de un PDF ya hecho imagen): se achica si es enorme y arranca centrada */
  async function cargar(b: Blob, nombre: string) {
    const c = await aLienzo(b, LADO_MAX), j = await aJPEG(c), B = estado.proyecto.niveles.find(n => n.B)?.B ?? 20;
    cerrar(); soltarURL(estado.calco);
    estado.calco = ponerFicha({ aspecto: c.height / c.width, ancho: B * 1.2, x: 0, y: 0, opacidad: 0.5, nombre }, j);
    armar(); api.dibujar(); guardar();
  }
  function quitar() {
    cerrar(); soltarURL(estado.calco); estado.calco = null; armar(); api.dibujar();
    void enBase('readwrite', s => s.delete(clave())).catch(() => { /* sin IndexedDB */ });
  }
  /** otro proyecto: su foto (la del archivo, la guardada con su nombre o ninguna) */
  function deArchivo(f: FotoArchivo) {
    cerrar(); soltarURL(estado.calco); const { imagen, ...d } = f;
    estado.calco = ponerFicha({ ...datosDe({ ...d, url: '' }) }, aBlob(imagen)); armar(); api.dibujar(); guardar();
  }
  let nAbiertos = estado.aperturas, nombreVisto = clave();
  estado.suscribir(() => {
    if (estado.aperturas !== nAbiertos) {
      nAbiertos = estado.aperturas; nombreVisto = clave();
      cerrar(); void guardadoAntes(); return;
    }
    if (clave() !== nombreVisto) { nombreVisto = clave(); guardar(); }   // cambió el nombre: se guarda también con el nuevo
  });
  async function guardadoAntes() {
    clearTimeout(aGuardar); soltarURL(estado.calco); estado.calco = null; armar(); api.dibujar();
    // (un proyecto en blanco arranca sin foto, aunque haya habido otro con el mismo nombre)
    if (estado.proyecto.muros.length || estado.proyecto.niveles.some(n => n.silueta)) await traer();
  }

  // ---------------------------------------------------------------- modos
  function abrir(m: NonNullable<typeof modo>) {
    const c = estado.calco; if (!c) return;
    api.activar(true); modo = m; arr = null; dos = []; cursor = null; delete c.oculto;
    antes = { x: c.x, y: c.y, ancho: c.ancho, giro: c.giro };
    if (m === 'enderezar') { const e = esquinasFoto(c), g = { x: c.x, y: c.y }; cuatro = e.map(p => ({ x: g.x + (p.x - g.x) * 0.55, y: g.y + (p.y - g.y) * 0.55 })); real = { b: NaN, h: NaN }; }
    panel.classList.remove('plegado'); svg.classList.add('moviendo-foto'); armar(); api.dibujar(); api.mensaje(instr());
  }
  function cerrar(activar = false) {
    if (!modo) return;
    modo = null; arr = null; antes = null; svg.classList.remove('moviendo-foto'); svg.style.cursor = '';
    if (activar) api.activar(false);
    armar(); api.dibujar();
  }
  const listo = () => { guardar(); cerrar(true); };
  function cancelar() { const c = estado.calco; if (c && antes) Object.assign(c, antes); cerrar(true); api.mensaje('La foto quedó como estaba.'); }
  const instr = () => modo === 'mover' ? 'Foto de fondo: arrastrala para moverla; desde una esquina (□) se agranda o se achica y desde el círculo gira (con Mayúsculas, de a 15°). Enter termina, Esc la deja como estaba.'
    : modo === 'enderezar' ? 'Enderezar la foto: llevá los cuatro puntos a las esquinas de algo que en la realidad sea rectangular (la losa, un ambiente, la hoja). Si sabés sus medidas, escribilas: la foto queda también a escala.'
      : modo === 'nivelar' ? (dos.length ? 'Tocá otro punto de la misma línea.' : 'Nivelar la foto: tocá dos puntos de una línea que en el plano sea horizontal o vertical (cuanto más lejos, mejor).') : '';

  /** la manija de girar, cerca del centro: en el borde de una foto grande quedaba debajo de las barras */
  const pieGiro = (c: Calco) => { const g = (c.giro ?? 0) * RAD, d = Math.min(90 / vista.escala, (c.ancho * c.aspecto) / 2 * 0.8); return { x: c.x - Math.sin(g) * d, y: c.y + Math.cos(g) * d }; };
  const cerca = (a: Punto, b: Punto, px: number) => Math.hypot(a.x - b.x, a.y - b.y) * vista.escala <= px;
  const tocado = (q: Punto, dedo: boolean): { t: 'foto' | 'girar' | 'escala' | 'punto'; i: number } | null => {
    const c = estado.calco, r = dedo ? 20 : 10; if (!c) return null;
    if (modo === 'enderezar') { let k = -1, d = r / vista.escala; cuatro.forEach((p, i) => { const e = Math.hypot(p.x - q.x, p.y - q.y); if (e < d) { d = e; k = i; } }); return k < 0 ? null : { t: 'punto', i: k }; }
    if (cerca(pieGiro(c), q, r)) return { t: 'girar', i: 0 };
    const e = esquinasFoto(c).findIndex(p => cerca(p, q, r)); if (e >= 0) return { t: 'escala', i: e };
    const g = -(c.giro ?? 0) * RAD, dx = q.x - c.x, dy = q.y - c.y, u = dx * Math.cos(g) - dy * Math.sin(g), v = dx * Math.sin(g) + dy * Math.cos(g);
    return Math.abs(u) <= c.ancho / 2 && Math.abs(v) <= (c.ancho * c.aspecto) / 2 ? { t: 'foto', i: 0 } : null;
  };
  svg.addEventListener('pointerdown', ev => {
    const c = estado.calco; if (!modo || !c || ev.button !== 0) return;
    const q = api.aMundo(ev);
    if (modo === 'nivelar') {
      ev.preventDefault(); ev.stopPropagation(); dos.push(q);
      if (dos.length === 2) nivelar();
      else { armar(); api.dibujar(); api.mensaje(instr()); }
      return;
    }
    const t = tocado(q, ev.pointerType === 'touch'); if (!t) return;   // afuera de la foto: se corre la vista, como siempre
    ev.preventDefault(); ev.stopPropagation(); api.trabajar();
    arr = { ...t, q0: q, c0: { ...c }, sx: ev.clientX, sy: ev.clientY, movio: false };
    try { svg.setPointerCapture(ev.pointerId); } catch { /* sintético */ }
  });
  svg.addEventListener('pointermove', ev => {
    const c = estado.calco; if (!modo || !c) return;
    const q = api.aMundo(ev);
    if (!arr) {
      if (modo === 'nivelar') { cursor = q; if (dos.length) api.pedirDibujo(); svg.style.cursor = 'crosshair'; return; }
      const t = tocado(q, false); svg.style.cursor = !t ? '' : t.t === 'girar' ? 'grab' : t.t === 'escala' ? 'nwse-resize' : 'move'; return;
    }
    if (!arr.movio && Math.hypot(ev.clientX - arr.sx, ev.clientY - arr.sy) < 3) return;
    arr.movio = true;
    const o = arr.c0, dx = q.x - arr.q0.x, dy = q.y - arr.q0.y;
    if (arr.t === 'punto') cuatro[arr.i] = q;
    else if (arr.t === 'foto') { c.x = r3(o.x + dx); c.y = r3(o.y + dy); }
    else if (arr.t === 'girar') { let g = Math.atan2(-(q.x - o.x), q.y - o.y) / RAD; if (ev.shiftKey) g = Math.round(g / 15) * 15; else if (Math.abs(g - Math.round(g / 90) * 90) < 0.8) g = Math.round(g / 90) * 90; c.giro = +g.toFixed(2); }
    else {
      // la esquina opuesta queda en su lugar
      const e = esquinasFoto(o), f0 = e[(arr.i + 2) % 4], p0 = e[arr.i], L = Math.hypot(p0.x - f0.x, p0.y - f0.y), s = ((q.x - f0.x) * (p0.x - f0.x) + (q.y - f0.y) * (p0.y - f0.y)) / (L * L);
      const k = Math.max(0.5 / o.ancho, s); c.ancho = r3(o.ancho * k); c.x = r3(f0.x + (o.x - f0.x) * k); c.y = r3(f0.y + (o.y - f0.y) * k);
    }
    api.pedirDibujo(); valores();
  });
  const soltar = () => { if (!modo || !arr) return; const m = arr.movio; arr = null; if (m) { if (modo === 'mover') guardar(); armar(); api.dibujar(); } };
  svg.addEventListener('pointerup', soltar); svg.addEventListener('pointercancel', soltar);
  svg.addEventListener('dblclick', ev => { if (modo) { ev.stopPropagation(); ev.preventDefault(); } }, true);
  document.addEventListener('keydown', ev => {
    if (!modo || (ev.target as HTMLElement).closest?.('input, textarea, select, button, [contenteditable]') && ev.key !== 'Escape') return;
    if (ev.key === 'Escape') { ev.preventDefault(); ev.stopImmediatePropagation(); cancelar(); }
    else if (ev.key === 'Enter') { ev.preventDefault(); ev.stopImmediatePropagation(); if (modo === 'enderezar') void enderezar(); else listo(); }
    else if (modo === 'mover' && /^Arrow/.test(ev.key) && estado.calco) { ev.preventDefault(); ev.stopImmediatePropagation(); const d = ev.shiftKey ? 0.5 : 0.05, c = estado.calco; c.x = r3(c.x + (ev.key === 'ArrowRight' ? d : ev.key === 'ArrowLeft' ? -d : 0)); c.y = r3(c.y + (ev.key === 'ArrowUp' ? d : ev.key === 'ArrowDown' ? -d : 0)); guardar(); valores(); api.dibujar(); }
    else if (ev.key === 'Delete' || ev.key === 'Backspace') { ev.preventDefault(); ev.stopImmediatePropagation(); api.mensaje('Para sacar la foto, «Quitar» en su carta.'); }
  }, true);

  function nivelar() {
    const c = estado.calco!, [a, b] = dos;
    if (Math.hypot(b.x - a.x, b.y - a.y) * vista.escala < 12) { dos = [a]; api.mensaje('Los dos puntos están muy juntos: tocá el segundo más lejos.'); return; }
    const ang = Math.atan2(b.y - a.y, b.x - a.x) / RAD, giro = Math.round(ang / 90) * 90 - ang;   // lo que falta para el eje más cercano
    const k = Math.cos(giro * RAD), s = Math.sin(giro * RAD), dx = c.x - a.x, dy = c.y - a.y;       // gira alrededor del primer punto
    c.x = r3(a.x + dx * k - dy * s); c.y = r3(a.y + dx * s + dy * k); c.giro = +((((c.giro ?? 0) + giro + 540) % 360) - 180).toFixed(3);
    listo(); api.mensaje(`Foto nivelada: giró ${fmt(giro, 1)}° y esa línea quedó ${Math.round(ang / 90) % 2 ? 'vertical' : 'horizontal'}.`);
  }
  async function enderezar() {
    const c = estado.calco; if (!c?.blob) return;
    const v = ordenarCuatro(cuatro);
    if (!cuadrilateroSano(v)) { api.mensaje('Los cuatro puntos tienen que formar una figura de cuatro lados sin cruces ni esquinas hundidas.'); return; }
    const lado = (a: Punto, b: Punto) => Math.hypot(a.x - b.x, a.y - b.y);
    const mB = (lado(v[0], v[1]) + lado(v[3], v[2])) / 2, mH = (lado(v[0], v[3]) + lado(v[1], v[2])) / 2;
    // con una sola medida, la otra guarda la proporción de la foto
    const B = real.b > 0 ? real.b : real.h > 0 ? (mB * real.h) / mH : mB, H = real.h > 0 ? real.h : real.b > 0 ? (mH * real.b) / mB : mH;
    const cv = await aLienzo(c.blob, LADO_MAX), w = cv.width, h = cv.height, g = -(c.giro ?? 0) * RAD;
    const aPx = (p: Punto) => { const dx = p.x - c.x, dy = p.y - c.y, u = dx * Math.cos(g) - dy * Math.sin(g), t = dx * Math.sin(g) + dy * Math.cos(g); return { x: (u / c.ancho + 0.5) * w, y: (0.5 - t / (c.ancho * c.aspecto)) * h }; };
    const px = v.map(aPx), U = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }], aU = homografia(px, U), deU = homografia(U, px);
    if (!aU || !deU) { api.mensaje('Con esos puntos no se puede enderezar: separalos más.'); return; }
    const q = recortar ? { x0: -0.02, y0: -0.02, x1: 1.02, y1: 1.02 } : cuadroEnderezado(aU, w, h), Lx = (q.x1 - q.x0) * B, Ly = (q.y1 - q.y0) * H;
    // la resolución de la foto en la zona marcada, sin pasar el tamaño máximo
    const ppm = Math.min(Math.max(lado(px[0], px[1]) / B, lado(px[0], px[3]) / H, lado(px[3], px[2]) / B, lado(px[1], px[2]) / H), LADO_MAX / Math.max(Lx, Ly));
    const sal = document.createElement('canvas'); sal.width = Math.max(1, Math.round(Lx * ppm)); sal.height = Math.max(1, Math.round(Ly * ppm));
    const cs = sal.getContext('2d')!, D = cs.createImageData(sal.width, sal.height);
    remuestrear(cv.getContext('2d')!.getImageData(0, 0, w, h), D, componerH(deU, [(q.x1 - q.x0) / sal.width, 0, q.x0, 0, (q.y1 - q.y0) / sal.height, q.y0, 0, 0, 1]));
    cs.putImageData(D, 0, 0);
    const j = await aJPEG(sal), m = { x: v.reduce((s, p) => s + p.x, 0) / 4, y: v.reduce((s, p) => s + p.y, 0) / 4 };
    if (estado.calco !== c) return;
    // el centro de lo marcado queda donde estaba
    const ctr = aplicarH(aU, px.reduce((s, p) => ({ x: s.x + p.x / 4, y: s.y + p.y / 4 }), { x: 0, y: 0 }));
    const n = ponerFicha({ ...datosDe(c), giro: 0, ancho: r3(Lx), aspecto: sal.height / sal.width, x: r3(m.x + ((q.x0 + q.x1) / 2 - ctr.x) * B), y: r3(m.y - ((q.y0 + q.y1) / 2 - ctr.y) * H) }, j, c.original ?? c.blob);
    soltarURL(c); estado.calco = n; listo();
    api.mensaje(`Foto enderezada${real.b > 0 || real.h > 0 ? ` y a escala: lo marcado mide ${fmt(B)} × ${fmt(H)} m` : '. Falta la escala: «Escala con dos puntos»'}.`);
  }
  async function original() {
    const c = estado.calco; if (!c?.original) return;
    const im = await createImageBitmap(c.original), aspecto = im.height / im.width; im.close();
    const n = ponerFicha({ ...datosDe(c), giro: 0, aspecto }, c.original); soltarURL(c); estado.calco = n; armar(); api.dibujar(); guardar(); api.mensaje('Volvió la foto sin enderezar.');
  }

  // ---------------------------------------------------------------- carta
  const panel = document.createElement('div'); panel.className = 'calco-panel fondo-panel'; panel.hidden = true; api.dock.appendChild(panel);
  const mk = <K extends keyof HTMLElementTagNameMap>(t: K, txt = '', cls = '') => { const e = document.createElement(t); if (txt) e.textContent = txt; if (cls) e.className = cls; return e; };
  const boton = (t: string, ay: string, f: () => void, cls = '') => { const b = mk('button', t, cls); b.type = 'button'; b.title = ay; b.addEventListener('click', f); return b; };
  const fila = (...h: HTMLElement[]) => { const d = mk('div', '', 'fila-foto'); d.append(...h); return d; };
  const entradas = new Map<string, HTMLInputElement>();
  const valores = () => { const c = estado.calco; if (c) entradas.forEach((i, k) => { if (document.activeElement !== i) i.value = k === 'opacidad' ? String(c.opacidad) : fmt((c[k as 'x'] as number | undefined) ?? 0, 2); }); };
  function armar() {
    const c = estado.calco; panel.hidden = !c; panel.replaceChildren(); entradas.clear();
    if (!c) return;
    const campo = (t: string, k: 'ancho' | 'x' | 'y' | 'giro', ay: string) => {
      const l = mk('label', t), i = mk('input'); i.type = 'text'; i.inputMode = 'decimal'; l.title = ay; entradas.set(k, i);
      i.addEventListener('change', () => { const v = num(i.value); if (isFinite(v) && (k !== 'ancho' || v > 0) && estado.calco) { estado.calco[k] = v; guardar(); api.dibujar(); } valores(); });
      l.append(i); return l;
    };
    const tit = mk('b', 'Plano de fondo'); if (c.nombre) tit.title = c.nombre;
    panel.append(tit);
    if (modo) {
      panel.append(mk('p', instr(), 'col-instr'));
      if (modo === 'enderezar') {
        const med = (t: string, k: 'b' | 'h') => { const l = mk('label', t), i = mk('input'); i.type = 'text'; i.inputMode = 'decimal'; i.placeholder = 'opcional'; if (real[k] > 0) i.value = fmt(real[k]); i.addEventListener('change', () => { real[k] = num(i.value); }); l.append(i); return l; };
        const lr = mk('label', '', 'campo-linea'), cr = mk('input'); cr.type = 'checkbox'; cr.checked = recortar; cr.addEventListener('change', () => { recortar = cr.checked; }); lr.append(cr, ' solo lo de adentro'); lr.title = 'Recorta la foto a lo marcado';
        panel.append(fila(med('ancho real (m)', 'b'), med('alto real (m)', 'h')), lr, fila(boton('Enderezar', 'Enter', () => void enderezar(), 'primario'), boton('Cancelar', 'Esc', cancelar)));
      } else if (modo === 'mover') panel.append(fila(campo('ancho (m)', 'ancho', 'Ancho de toda la foto en la realidad'), campo('giro (°)', 'giro', 'Antihorario')), fila(boton('Listo', 'Enter', listo, 'primario'), boton('Cancelar', 'Esc', cancelar)));
      else panel.append(fila(boton('Cancelar', 'Esc', cancelar)));
      valores(); return;
    }
    const lo = mk('label', 'opacidad'), io = mk('input'); io.type = 'range'; io.min = '0.05'; io.max = '1'; io.step = '0.05'; entradas.set('opacidad', io);
    io.addEventListener('input', () => { if (estado.calco) { estado.calco.opacidad = Number(io.value); guardar(); api.dibujar(); } }); lo.append(io);
    panel.append(
      fila(boton('Mover y girar', 'Con el mouse: arrastrar, agrandar desde una esquina y girar', () => abrir('mover')), boton('Enderezar…', 'Una foto sacada torcida o en perspectiva: marcás las cuatro esquinas de algo rectangular y queda como un plano', () => abrir('enderezar'))),
      fila(boton('Escala con dos puntos', 'Tocá dos puntos cuya distancia real conocés (los extremos de una cota) y escribila', api.escalar), boton('Nivelar', 'Tocá dos puntos de una línea que tenga que quedar horizontal o vertical', () => abrir('nivelar'))),
      fila(campo('ancho (m)', 'ancho', 'Ancho de toda la foto en la realidad'), campo('giro (°)', 'giro', 'Antihorario')), fila(campo('centro x', 'x', 'm'), campo('centro y', 'y', 'm')), lo,
      fila(boton(c.oculto ? 'Mostrar' : 'Ocultar', 'La foto se guarda; solo deja de verse', () => { const k = estado.calco!; if (k.oculto) delete k.oculto; else k.oculto = true; guardar(); armar(); api.dibujar(); }),
        ...(c.original ? [boton('Sin enderezar', 'Vuelve a la foto como vino', () => void original())] : []), boton('Quitar', 'Saca la foto del proyecto', quitar)),
      mk('p', 'Se guarda con el proyecto en este navegador y adentro del archivo .json.', 'nota-chica'));
    valores();
  }

  // ---------------------------------------------------------------- dibujo
  /** la foto (va abajo de todo) */
  function imagen(v: Vista) {
    vista = v; const c = estado.calco; if (!c || c.oculto) return;
    const alto = c.ancho * c.aspecto, { X, Y, escala } = v;
    svg.appendChild(el('image', { href: c.url, x: X(c.x - c.ancho / 2), y: Y(c.y + alto / 2), width: c.ancho * escala, height: alto * escala, opacity: c.opacidad, preserveAspectRatio: 'none', class: 'calco', ...(c.giro ? { transform: `rotate(${-c.giro} ${X(c.x)} ${Y(c.y)})` } : {}) }));
  }
  /** manijas y marcas (van arriba de todo) */
  function capa(v: Vista) {
    vista = v; const c = estado.calco; if (!modo || !c) return;
    const { X, Y } = v, g = el('g', { class: 'capa-foto' }), pol = (ps: Punto[], cls: string) => g.appendChild(el('polygon', { points: ps.map(p => `${X(p.x)},${Y(p.y)}`).join(' '), class: cls }));
    if (modo === 'mover') {
      const e = esquinasFoto(c), r = pieGiro(c), m = { x: c.x, y: c.y };
      pol(e, 'foto-borde');
      g.appendChild(el('line', { x1: X(m.x), y1: Y(m.y), x2: X(r.x), y2: Y(r.y), class: 'foto-borde' }));
      e.forEach(p => g.appendChild(el('rect', { x: X(p.x) - 5, y: Y(p.y) - 5, width: 10, height: 10, class: 'foto-manija' })));
      g.appendChild(el('circle', { cx: X(r.x), cy: Y(r.y), r: 7, class: 'foto-manija' }));
      g.appendChild(el('path', { d: `M${X(m.x) - 5} ${Y(m.y)}h10M${X(m.x)} ${Y(m.y) - 5}v10`, class: 'foto-cruz' }));
      if (arr?.t === 'girar') g.appendChild(el('text', { x: X(r.x) + 12, y: Y(r.y) + 4, class: 'foto-txt' }, `${fmt(c.giro ?? 0, 1)}°`));
      if (arr?.t === 'escala') g.appendChild(el('text', { x: X(e[1].x) + 10, y: Y(e[1].y), class: 'foto-txt' }, `${fmt(c.ancho)} m de ancho`));
    } else if (modo === 'enderezar') {
      const o = ordenarCuatro(cuatro); pol(o, `foto-cuatro${cuadrilateroSano(o) ? '' : ' mal'}`);
      cuatro.forEach(p => { g.appendChild(el('circle', { cx: X(p.x), cy: Y(p.y), r: 8, class: 'foto-manija hueca' })); g.appendChild(el('path', { d: `M${X(p.x) - 4} ${Y(p.y)}h8M${X(p.x)} ${Y(p.y) - 4}v8`, class: 'foto-cruz' })); });
    } else {
      const ps = [...dos, ...(cursor && dos.length === 1 ? [cursor] : [])];
      if (ps.length === 2) g.appendChild(el('line', { x1: X(ps[0].x), y1: Y(ps[0].y), x2: X(ps[1].x), y2: Y(ps[1].y), class: 'foto-borde' }));
      dos.forEach(p => g.appendChild(el('circle', { cx: X(p.x), cy: Y(p.y), r: 4, class: 'foto-manija' })));
    }
    svg.appendChild(g);
  }
  void traer();
  return { cargar, armar, guardar, imagen, capa, cerrar, deArchivo, activo: () => !!modo, instr };
}
