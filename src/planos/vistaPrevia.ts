/**
 * Vista previa de una lámina en un canvas: las mismas primitivas que el PDF (trazos con su grosor y tipo de línea,
 * rellenos, textos en Helvetica e imágenes), a la escala que entra en el lienzo. Lo que se ve es lo que se imprime.
 */
import type { Hoja } from './lamina';

const imagenes = new Map<string, HTMLImageElement>();
/** dibuja la hoja en el canvas (ancho en px del lienzo); las imágenes se cargan una vez y redibujan al llegar */
export function dibujarHoja(cv: HTMLCanvasElement, h: Hoja, anchoPx: number, alListo?: () => void): void {
  const k = anchoPx / h.ancho, dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = Math.round(h.ancho * k * dpr); cv.height = Math.round(h.alto * k * dpr);
  cv.style.width = `${Math.round(h.ancho * k)}px`; cv.style.height = `${Math.round(h.alto * k)}px`;
  const c = cv.getContext('2d'); if (!c) return;
  c.setTransform(dpr * k, 0, 0, -dpr * k, 0, cv.height);       // mm del papel, con y hacia arriba
  c.fillStyle = '#fff'; c.fillRect(0, 0, h.ancho, h.alto);
  const gris = (g: number) => { const v = Math.round(g * 255); return `rgb(${v},${v},${v})`; };
  h.prims.forEach(p => {
    if (p.t === 'imagen') {
      // (la clave es la imagen entera: dos del mismo largo no se confunden)
      let im = imagenes.get(p.jpeg);
      if (!im) { im = new Image(); im.src = p.png ? `data:image/png;base64,${p.png}` : `data:image/jpeg;base64,${p.jpeg}`; imagenes.set(p.jpeg, im); if (imagenes.size > 80) imagenes.delete(imagenes.keys().next().value!); }
      // cada lienzo que la espera se redibuja al llegar (la lámina grande y la miniatura comparten la imagen)
      if (!im.complete && alListo) im.addEventListener('load', () => alListo(), { once: true });
      if (im.complete && im.naturalWidth) { c.save(); c.translate(p.p0.x, p.p1.y); c.scale(1, -1); c.drawImage(im, 0, 0, p.p1.x - p.p0.x, p.p1.y - p.p0.y); c.restore(); }
      return;
    }
    if (p.t === 'relleno') {
      c.beginPath();
      [p.pts, ...(p.huecos ?? [])].forEach(r => r.forEach((q, i) => (i ? c.lineTo(q.x, q.y) : c.moveTo(q.x, q.y))));
      c.fillStyle = p.rgb ?? gris(p.gris); c.fill('evenodd'); return;
    }
    if (p.t === 'trazo') {
      c.beginPath(); p.pts.forEach((q, i) => (i ? c.lineTo(q.x, q.y) : c.moveTo(q.x, q.y))); if (p.cerrado) c.closePath();
      c.lineWidth = Math.max(p.grosor, 0.6 / k); c.strokeStyle = p.rgb ?? gris(p.gris); c.lineCap = 'round'; c.lineJoin = 'round';
      c.setLineDash(p.tipo === 'trazos' ? [3, 1.5] : p.tipo === 'trazo-punto' ? [8, 1.2, 0.6, 1.2] : []);
      c.stroke(); return;
    }
    // texto: se dibuja derecho (el lienzo tiene la y para arriba)
    c.save(); c.translate(p.p.x, p.p.y); c.scale(1, -1); c.rotate((-p.rot * Math.PI) / 180);
    c.font = `${p.negrita ? 'bold ' : ''}${p.alto * 1.35}px Helvetica, Arial, sans-serif`;
    c.textAlign = p.ancla === 'medio' ? 'center' : p.ancla === 'fin' ? 'right' : 'left'; c.textBaseline = 'alphabetic';
    c.fillStyle = p.rgb ?? gris(p.gris); c.fillText(p.s, 0, 0); c.restore();
  });
}
