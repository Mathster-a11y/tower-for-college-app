/**
 * PDF vectorial de las láminas, escrito a mano (sin bibliotecas): una página por hoja, del tamaño real (A1 o A3), con
 * los trazos en su espesor (mm → puntos), las líneas de trazos y de trazo y punto de la IRAM 4502, los rellenos y los
 * textos en Helvetica (con acentos y eñes: codificación WinAnsi). Se imprime a escala 1:1 («tamaño real»).
 */
import type { Hoja, Prim } from './lamina';
import { anchoTexto } from './dibujo';

const PT = 72 / 25.4;                                  // puntos por milímetro
const n2 = (x: number) => (Math.round(x * 100) / 100).toString();

/** texto a bytes WinAnsi (Latin-1 casi entero, más las comillas y guiones tipográficos), escapado para un string PDF */
function winAnsi(s0: string): string {
  // (letras griegas y signos que la Helvetica WinAnsi no tiene, escritos con letras)
  const s = s0.replace(/σ/g, 's').replace(/γ/g, 'g').replace(/Δ/g, 'D').replace(/δ/g, 'd').replace(/≤/g, '<=').replace(/≥/g, '>=').replace(/□/g, '');
  const mapa: Record<string, number> = { '−': 0x2d, '–': 0x96, '—': 0x97, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '…': 0x85, '•': 0x95, '€': 0x80 };
  let out = '';
  for (const ch of s) {
    let c = mapa[ch] ?? ch.charCodeAt(0);
    if (c > 255) c = 0x3f;                              // lo que no entra en WinAnsi sale como «?»
    const t = String.fromCharCode(c);
    out += t === '(' || t === ')' || t === '\\' ? '\\' + t : t;
  }
  return out;
}

/** «#rrggbb» a «r g b» (0 a 1) */
const rgb = (h: string) => [1, 3, 5].map(i => n2(parseInt(h.slice(i, i + 2), 16) / 255)).join(' ');
function trazos(p: Prim, img = ''): string {
  if (p.t === 'imagen') return `q\n${n2((p.p1.x - p.p0.x) * PT)} 0 0 ${n2((p.p1.y - p.p0.y) * PT)} ${n2(p.p0.x * PT)} ${n2(p.p0.y * PT)} cm\n/${img} Do\nQ`;
  if (p.t === 'relleno') {
    const anillo = (q: { x: number; y: number }[]) => q.map((v, i) => `${n2(v.x * PT)} ${n2(v.y * PT)} ${i ? 'l' : 'm'}`).join('\n') + '\nh';
    return `${p.rgb ? rgb(p.rgb) + ' rg' : n2(p.gris) + ' g'}\n${[p.pts, ...(p.huecos ?? [])].map(anillo).join('\n')}\nf*`;
  }
  if (p.t === 'trazo') {
    const g = p.grosor * PT;
    const dash = p.tipo === 'trazos' ? `[${n2(3 * PT)} ${n2(1.5 * PT)}] 0 d` : p.tipo === 'trazo-punto' ? `[${n2(8 * PT)} ${n2(1.2 * PT)} ${n2(0.6 * PT)} ${n2(1.2 * PT)}] 0 d` : '[] 0 d';
    const cam = p.pts.map((v, i) => `${n2(v.x * PT)} ${n2(v.y * PT)} ${i ? 'l' : 'm'}`).join('\n');
    return `${n2(g)} w\n${dash}\n${p.rgb ? rgb(p.rgb) + ' RG' : n2(p.gris) + ' G'}\n${cam}${p.cerrado ? '\nh' : ''}\nS`;
  }
  const tam = p.alto * PT * 1.35;                        // el alto de la mayúscula es ~0,72 del cuerpo
  const w = anchoTexto(p.s, p.negrita) * tam, dx = p.ancla === 'medio' ? -w / 2 : p.ancla === 'fin' ? -w : 0;
  const a = (p.rot * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  const x = p.p.x * PT + c * dx, y = p.p.y * PT + s * dx;
  return `BT\n/${p.negrita ? 'F2' : 'F1'} ${n2(tam)} Tf\n${p.rgb ? rgb(p.rgb) + ' rg' : n2(p.gris) + ' g'}\n${n2(c)} ${n2(s)} ${n2(-s)} ${n2(c)} ${n2(x)} ${n2(y)} Tm\n(${winAnsi(p.s)}) Tj\nET`;
}

/** el PDF de varias hojas (bytes) */
export function pdfDeHojas(hojas: Hoja[], titulo = 'Planos'): Uint8Array {
  const objs: string[] = [];
  const nuevo = (s: string) => { objs.push(s); return objs.length; };
  const f1 = nuevo('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const f2 = nuevo('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  const idPaginas = nuevo('');                         // se completa al final
  const kids: number[] = [];
  hojas.forEach(h => {
    // las imágenes (JPEG tal cual: DCTDecode), una XObject por imagen
    const imgs: string[] = [];
    const cont = '1 J 1 j\n' + h.prims.map(p => {
      if (p.t !== 'imagen') return trazos(p);
      const bin = atob(p.jpeg), nom = `Im${imgs.length + 1}`;
      // la transparencia: una máscara en grises (SMask) con el canal alfa; así la imagen no tiene fondo
      let smask = '';
      if (p.alfa) { const ab = atob(p.alfa), idM = nuevo(`<< /Type /XObject /Subtype /Image /Width ${p.ancho} /Height ${p.alto} /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode /Length ${ab.length} >>\nstream\n${ab}\nendstream`); smask = ` /SMask ${idM} 0 R`; }
      const id = nuevo(`<< /Type /XObject /Subtype /Image /Width ${p.ancho} /Height ${p.alto} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode${smask} /Length ${bin.length} >>\nstream\n${bin}\nendstream`);
      imgs.push(`/${nom} ${id} 0 R`);
      return trazos(p, nom);
    }).join('\n');
    const idC = nuevo(`<< /Length ${cont.length} >>\nstream\n${cont}\nendstream`);
    kids.push(nuevo(`<< /Type /Page /Parent ${idPaginas} 0 R /MediaBox [0 0 ${n2(h.ancho * PT)} ${n2(h.alto * PT)}] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >>${imgs.length ? ` /XObject << ${imgs.join(' ')} >>` : ''} >> /Contents ${idC} 0 R >>`));
  });
  objs[idPaginas - 1] = `<< /Type /Pages /Kids [${kids.map(k => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`;
  const cat = nuevo(`<< /Type /Catalog /Pages ${idPaginas} 0 R /ViewerPreferences << /PrintScaling /None >> >>`);
  const info = nuevo(`<< /Title (${winAnsi(titulo)}) /Producer (Torre 3D) >>`);
  let txt = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n';
  const offs: number[] = [];
  objs.forEach((o, i) => { offs.push(txt.length); txt += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = txt.length;
  txt += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offs.map(o => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  txt += `trailer\n<< /Size ${objs.length + 1} /Root ${cat} 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  // cada carácter del texto ya es un byte (WinAnsi): se pasa tal cual
  const b = new Uint8Array(txt.length);
  for (let i = 0; i < txt.length; i++) b[i] = txt.charCodeAt(i) & 0xff;
  return b;
}
