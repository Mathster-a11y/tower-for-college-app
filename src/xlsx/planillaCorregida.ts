/**
 * Planilla de la cátedra 2025 corregida (pedido del usuario del 03/12, opciones B y C del reporte de errores).
 *
 * La original (src/assets/planilla_catedra_2025.xlsx) no se toca: la corregida se arma a partir de ella cambiando solo
 * las fórmulas de la lista de abajo, sin marcar las celdas. El motor «corregida» de la app (src/engine/planilla.ts)
 * replica esta copia celda por celda, como el motor «nuevo» replica la original.
 *
 * Cada corrección lleva el número del error del reporte (docs/dudas_planilla y PDFS/errores_planilla_2025.pdf):
 *   1  Rototrasl.: el momento de cada pieza suma la fuerza de la rotación sin pasarla a momento.
 *   2  Flex comp: la compresión usa la carga menor y la tracción la mayor (cruzadas).
 *   3  Flex comp 2025: desde la fila 10 lee el área y el W de una pieza y el momento de otra.
 *   4  Flex comp: el tipo de fila elige el W (Q, AN o V) y da #DIV/0! con otra pieza.
 *   5  Flex comp: los pórticos no tienen área ni W.
 *   7  Flex comp: ocho filas con volumen 0,01 fijo (sin peso propio).
 *   9  J paralelos: el área de las asimétricas sin el ala inferior; W con la mitad de la altura.
 *   10 J ortogonales: el J del tubo de la fila 23 se suma dos veces.
 *   13 Un solo Cp de sotavento para los dos vientos (el viento B también tiene que usar el suyo, según L/B).
 *   14 Kz debajo de 5 m con la altura real (CIRSOC 102, Tabla 5: Kz constante con z = 5 m).
 *   15 J mínimo: la altura de la torre sale de M,NyQ!B4:B43 (con 10 niveles o menos, h = 0).
 */
import JSZip from 'jszip';
import { escribirCelda, desescaparXml, expandirTodas } from './xml';

export const HC = {
  viento: 'viento', mnyq: 'M,NyQ', jpar: 'J Tabiques paralelos', jort: 'J Tabiques ortogonales',
  rotA: 'Rototrasl. cara mayor', rotB: 'Rototrasl. cara menor', flex: 'Flex comp PB paralelos',
} as const;

/** estiloDe: celda de la original cuyo formato copia (para las celdas nuevas, que si no quedan sin formato) */
export interface Correccion { error: number; hoja: string; celda: string; formula?: string; texto?: string; estiloDe?: string }

const q = (h: string) => `'${h}'`;
/** fila de «J Tabiques paralelos» de la pieza i (la que lee «Rototrasl.»): 4 a 11 y 15 a 26 */
export const FILA_J_PIEZA = (i: number) => (i < 8 ? 4 + i : 7 + i);
/** Cp de sotavento (Fig. 3) con L/B = x, como fórmula de Excel */
const cpFormula = (x: string) => `IF(${x}<=1,-0.5,IF(${x}<=2,-0.5+(${x}-1)*0.2,IF(${x}<=4,-0.3+(${x}-2)/2*0.1,-0.2)))`;

export function correcciones2025(): Correccion[] {
  const c: Correccion[] = [];
  const f = (error: number, hoja: string, celda: string, formula: string) => c.push({ error, hoja, celda, formula });
  // 14 · Kz con z ≥ 5 m (las filas sin cota siguen en 0)
  for (let r = 5; r <= 55; r++) f(14, HC.viento, `H${r}`, `2.01*POWER(IF(B${r}>0,MAX(B${r},5),0)/F${r},2/G${r})`);
  // 13 · Cp de sotavento del viento B y la presión neta del viento B
  // las dos columnas nuevas llevan el formato de sus pares del viento A: U como Q (sotavento) y V como S (acción conjunta)
  const t = (celda: string, texto: string, estiloDe: string) => c.push({ error: 13, hoja: HC.viento, celda, texto, estiloDe });
  t('U2', 'carga del viento de diseño (p) sotavento viento B (ext+int)', 'Q2');
  t('V2', 'carga del viento de diseño (p) acción conjunta viento B', 'S2');
  t('U3', 'CP succion B', 'Q3');
  t('V3', 'p conj B', 'S3');
  t('V4', 'ton/m2', 'S4');
  const lb = `${q(HC.mnyq)}!E54/${q(HC.mnyq)}!F54`;
  c.push({ error: 13, hoja: HC.viento, celda: 'U4', formula: `IF(${q(HC.mnyq)}!F54>0,${cpFormula(lb)},L4)`, estiloDe: 'L4' });
  for (let r = 5; r <= 55; r++) {
    c.push({ error: 13, hoja: HC.viento, celda: `U${r}`, formula: `N${r}*J${r}*$U$4`, estiloDe: `Q${r}` });
    c.push({ error: 13, hoja: HC.viento, celda: `V${r}`, formula: `(P${r}-U${r})/10000`, estiloDe: `S${r}` });
  }
  for (let r = 5; r <= 57; r++) f(13, HC.mnyq, `N${r}`, `D${r - 1}*F${r - 1}*viento!V${r}+N${r - 1}`);
  // 9 · área con el ala inferior y W con la fibra más alejada · 4 y 5 · un W por pieza (también pórticos)
  for (let r = 4; r <= 31; r++) {
    f(9, HC.jpar, `O${r}`, `B${r}*C${r}+F${r}*G${r}+J${r}*K${r}+PI()*POWER(S${r}/2,2)-PI()*POWER(T${r}/2,2)+W${r}*X${r}+Z${r}*AB${r}+AE${r}*AF${r}+AH${r}*AI${r}`);
    f(9, HC.jpar, `AN${r}`, `AM${r}/MAX(AK${r},X${r}+AB${r}+AI${r}-AK${r})`);
    f(4, HC.jpar, `BD${r}`, `IFERROR(Q${r},0)+IFERROR(V${r},0)+IFERROR(AN${r},0)+IFERROR(AZ${r},0)`);
  }
  // 9 · lo mismo en «J Tabiques ortogonales» (planilla de 49 columnas: AB→AA, AE→AC, AF→AD, AH→AF, AI→AG, AK→AI, AM→AK, AN→AL)
  for (let r = 4; r <= 23; r++) {
    f(9, HC.jort, `O${r}`, `B${r}*C${r}+F${r}*G${r}+J${r}*K${r}+PI()*POWER(S${r}/2,2)-PI()*POWER(T${r}/2,2)+W${r}*X${r}+Z${r}*AA${r}+AC${r}*AD${r}+AF${r}*AG${r}`);
    f(9, HC.jort, `AL${r}`, `AK${r}/MAX(AI${r},X${r}+AA${r}+AG${r}-AI${r})`);
  }
  // 15 · altura de la torre para el J mínimo: toda la columna de cotas
  f(15, HC.jpar, 'J45', `MAX(${q(HC.mnyq)}!B4:B57)`);
  // 10 · el tubo de la fila 23 ya está en el total (AW23 = N23 + U23 + …)
  f(10, HC.jort, 'N23', 'D23+I23+M23');
  // 1 · el momento de cada pieza: la fuerza de la rotación por el brazo de la resultante (Mv / Q)
  for (const h of [HC.rotA, HC.rotB]) for (let r = 5; r <= 24; r++) f(1, h, `O${r}`, `G${r}+N${r}*$F$5/$D$5`);
  // flexocompresión, fila por fila
  for (let i = 0; i < 20; i++) {
    const r = 4 + i, jr = FILA_J_PIEZA(i), J = q(HC.jpar);
    f(3, HC.flex, `B${r}`, `${J}!O${jr}+${J}!BB${jr}`);                                   // 3 y 5
    if (r >= 13 && r <= 20) f(7, HC.flex, `D${r}`, `B${r}*C${r}`);
    f(4, HC.flex, `M${r}`, `${J}!BD${jr}/B${r}`);                                          // 3, 4 y 5
    f(2, HC.flex, `O${r}`, `(-I${r}/B${r}-J${r}/${J}!BD${jr})*0.1`);                       // 2, 3 y 4
    f(2, HC.flex, `P${r}`, `(-H${r}/B${r}+J${r}/${J}!BD${jr})*0.1`);
  }
  return c;
}

/**
 * Planilla anterior (2024, viento según CIRSOC 102-2005): los mismos errores que la 2025 salvo el 3 (sus hojas J, Rototrasl.
 * y Flex comp usan las mismas filas), más los que la 2025 ya trae corregidos, y las mismas fórmulas cuando la 2025 los corrigió:
 *   6  W del tubo J/D/2 y área 0 en O21:O23 (también en ortogonales) · 8 faltan Y11:Y12 y AC11:AC12
 *   11 G55:G57 leen otro libro · 12 B51 e I51 de «Rototrasl. cara menor» suman hasta la fila 38
 *   16 «viento»: la columna N (qh) da MAX de la fila para abajo (qz de la fila) y el sotavento Q usa $N$4 también en PB,
 *      donde qz = 0 (la 2025: N = IF(M=0,0,$N$4) y Q = N·J·L)
 *   17 «Rototrasl. cara mayor» L25 (control «SUMA = 0») suma hasta la fila 19
 * Acá la hoja ortogonales tiene las mismas letras que la de paralelos (51 columnas) y el J mínimo está en J37.
 */
export function correccionesAnterior(): Correccion[] {
  const c: Correccion[] = [];
  const f = (error: number, hoja: string, celda: string, formula: string) => c.push({ error, hoja, celda, formula });
  const M = q(HC.mnyq), J = q(HC.jpar);
  // viento
  for (let r = 5; r <= 55; r++) f(14, HC.viento, `H${r}`, `2.01*POWER(IF(B${r}>0,MAX(B${r},5),0)/F${r},2/G${r})`);
  for (let r = 5; r <= 55; r++) { f(16, HC.viento, `N${r}`, `IF(M${r}=0,0,$N$4)`); f(16, HC.viento, `Q${r}`, `N${r}*J${r}*L${r}`); }
  const t = (celda: string, texto: string, estiloDe: string) => c.push({ error: 13, hoja: HC.viento, celda, texto, estiloDe });
  t('U2', 'carga del viento de diseño (p) sotavento viento B (ext+int)', 'Q2');
  t('V2', 'carga del viento de diseño (p) acción conjunta viento B', 'S2');
  t('U3', 'CP succion B', 'Q3');
  t('V3', 'p conj B', 'S3');
  t('V4', 'ton/m2', 'S4');
  c.push({ error: 13, hoja: HC.viento, celda: 'U4', formula: `IF(${M}!F54>0,${cpFormula(`${M}!E54/${M}!F54`)},L4)`, estiloDe: 'L4' });
  for (let r = 5; r <= 55; r++) {
    c.push({ error: 13, hoja: HC.viento, celda: `U${r}`, formula: `N${r}*J${r}*$U$4`, estiloDe: `Q${r}` });
    c.push({ error: 13, hoja: HC.viento, celda: `V${r}`, formula: `(P${r}-U${r})/10000`, estiloDe: `S${r}` });
  }
  // M,NyQ
  for (let r = 55; r <= 57; r++) f(11, HC.mnyq, `G${r}`, `+viento!S${r + 1}`);
  for (let r = 5; r <= 57; r++) f(13, HC.mnyq, `N${r}`, `D${r - 1}*F${r - 1}*viento!V${r}+N${r - 1}`);
  // hojas J (las dos con las letras de paralelos)
  for (const h of [HC.jpar, HC.jort]) for (let r = 4; r <= 23; r++) {
    f(9, h, `O${r}`, `B${r}*C${r}+F${r}*G${r}+J${r}*K${r}+PI()*POWER(S${r}/2,2)-PI()*POWER(T${r}/2,2)+W${r}*X${r}+Z${r}*AB${r}+AE${r}*AF${r}+AH${r}*AI${r}`);
    f(6, h, `V${r}`, `U${r}/(S${r}/2)`);
    f(9, h, `AN${r}`, `AM${r}/MAX(AK${r},X${r}+AB${r}+AI${r}-AK${r})`);
  }
  for (const r of [11, 12]) {
    f(8, HC.jpar, `Y${r}`, `W${r}*POWER(X${r},3)/12+W${r}*X${r}*POWER(AK${r}-X${r}/2,2)`);
    f(8, HC.jpar, `AC${r}`, `Z${r}*POWER(AB${r},3)/12+Z${r}*AB${r}*POWER(AB${r}/2+X${r}-AK${r},2)`);
  }
  for (let r = 4; r <= 23; r++) f(4, HC.jpar, `BD${r}`, `IFERROR(Q${r},0)+IFERROR(V${r},0)+IFERROR(AN${r},0)+IFERROR(AZ${r},0)`);
  f(15, HC.jpar, 'J37', `MAX(${M}!B4:B57)`);
  f(10, HC.jort, 'N23', 'D23+I23+M23');
  // Rototrasl.
  for (const h of [HC.rotA, HC.rotB]) for (let r = 5; r <= 24; r++) f(1, h, `O${r}`, `G${r}+N${r}*$F$5/$D$5`);
  f(17, HC.rotA, 'L25', 'SUM(L5:L24)');
  f(12, HC.rotB, 'B51', 'SUM(B28:B50)');
  f(12, HC.rotB, 'I51', 'SUM(I28:I50)');
  // Flex comp: la fila r lee la fila r de la hoja J
  for (let r = 4; r <= 23; r++) {
    f(5, HC.flex, `B${r}`, `${J}!O${r}+${J}!BB${r}`);
    if (r >= 13 && r <= 20) f(7, HC.flex, `D${r}`, `B${r}*C${r}`);
    f(4, HC.flex, `M${r}`, `${J}!BD${r}/B${r}`);
    f(2, HC.flex, `O${r}`, `(-I${r}/B${r}-J${r}/${J}!BD${r})*0.1`);
    f(2, HC.flex, `P${r}`, `(-H${r}/B${r}+J${r}/${J}!BD${r})*0.1`);
  }
  return c;
}

/** las rutas de las hojas dentro del .xlsx */
async function rutasHojas(zip: JSZip): Promise<Record<string, string>> {
  const wb = await zip.file('xl/workbook.xml')!.async('string');
  const rels = await zip.file('xl/_rels/workbook.xml.rels')!.async('string');
  const out: Record<string, string> = {};
  for (const m of wb.matchAll(/<sheet [^>]*name="([^"]+)"[^>]*r:id="([^"]+)"/g)) {
    const t = new RegExp(`<Relationship [^>]*Id="${m[2]}"[^>]*Target="([^"]+)"`).exec(rels) ?? new RegExp(`<Relationship [^>]*Target="([^"]+)"[^>]*Id="${m[2]}"`).exec(rels);
    if (t) out[desescaparXml(m[1])] = 'xl/' + t[1].replace(/^\/?xl\//, '');
  }
  return out;
}

/** fórmula (o texto) que tiene hoy una celda, para el registro */
function leerFormula(xml: string, celda: string, compartidas: Map<string, { f: string; ref: string }>): string {
  const m = new RegExp(`<c r="${celda}"(?=[\\s/>])[^>]*?(?:/>|>([\\s\\S]*?)</c>)`).exec(xml);
  if (!m || !m[1]) return '';
  const f = /<f[^>]*>([\s\S]*?)<\/f>/.exec(m[1]);
  if (f) return '=' + desescaparXml(f[1]);
  const si = /<f t="shared" si="(\d+)"\/>/.exec(m[1]);
  if (si) return `(${compartidas.get(si[1])?.f ? 'fórmula copiada' : ''})`;
  const v = /<v>([\s\S]*?)<\/v>/.exec(m[1]);
  return v ? desescaparXml(v[1]) : '';
}

export interface Cambio extends Correccion { antes: string; despues: string }

/**
 * Arma la planilla corregida a partir de la original 2025. Devuelve el archivo y el registro (celda, antes y después).
 * Borra los resultados guardados de las celdas cambiadas y pide recalcular al abrir.
 */
export function corregirPlanilla2025(original: ArrayBuffer | Uint8Array): Promise<{ bytes: Uint8Array; cambios: Cambio[] }> {
  return corregirPlanilla(original, correcciones2025());
}

/** La planilla anterior (CIRSOC 102-2005, src/assets/planilla_virgen.xlsx) corregida con correccionesAnterior(). */
export function corregirPlanillaAnterior(original: ArrayBuffer | Uint8Array): Promise<{ bytes: Uint8Array; cambios: Cambio[] }> {
  return corregirPlanilla(original, correccionesAnterior());
}

async function corregirPlanilla(original: ArrayBuffer | Uint8Array, correcciones: Correccion[]): Promise<{ bytes: Uint8Array; cambios: Cambio[] }> {
  const zip = await JSZip.loadAsync(original);
  const rutas = await rutasHojas(zip);
  const porHoja = new Map<string, Correccion[]>();
  for (const x of correcciones) { if (!porHoja.has(x.hoja)) porHoja.set(x.hoja, []); porHoja.get(x.hoja)!.push(x); }
  const cambios: Cambio[] = [];
  for (const [hoja, lista] of porHoja) {
    const ruta = rutas[hoja];
    if (!ruta) throw new Error(`falta la hoja «${hoja}»`);
    let xml = await zip.file(ruta)!.async('string');
    // las fórmulas compartidas se expanden al escribir; para el registro, la fórmula de antes se lee con su madre
    const xmlLeer = expandirTodas(xml);
    for (const x of lista) {
      const antes = leerFormula(xmlLeer, x.celda, new Map());
      const despues = x.formula !== undefined ? '=' + x.formula : x.texto ?? '';
      xml = escribirCelda(xml, x.celda, x.formula !== undefined ? { formula: x.formula } : { str: x.texto ?? '' });
      if (x.estiloDe) {
        const st = new RegExp(`<c r="${x.estiloDe}"(?=[\\s/>])([^>]*?)/?>`).exec(xmlLeer)?.[1].match(/\ss="(\d+)"/)?.[1];
        if (st) xml = xml.replace(new RegExp(`<c r="${x.celda}"(?=[\\s/>])([^>]*?)(/?)>`), (_m, a: string, cierre: string) => `<c r="${x.celda}"${a.replace(/\ss="\d+"/, '')} s="${st}"${cierre}>`);
      }
      cambios.push({ ...x, antes, despues });
    }
    zip.file(ruta, xml);
  }
  // recalcular al abrir (Excel y LibreOffice)
  const wbRuta = 'xl/workbook.xml';
  let wb = await zip.file(wbRuta)!.async('string');
  if (/<calcPr[^>]*\/>/.test(wb)) wb = wb.replace(/<calcPr([^>]*?)\/>/, (_s, a: string) => `<calcPr${a.replace(/\s*fullCalcOnLoad="[^"]*"/, '')} fullCalcOnLoad="1"/>`);
  else wb = wb.replace('</workbook>', '<calcPr fullCalcOnLoad="1"/></workbook>');
  zip.file(wbRuta, wb);
  // la cadena de cálculo guardada ya no corresponde
  if (zip.file('xl/calcChain.xml')) {
    zip.remove('xl/calcChain.xml');
    const ct = await zip.file('[Content_Types].xml')!.async('string');
    zip.file('[Content_Types].xml', ct.replace(/<Override [^>]*PartName="\/xl\/calcChain\.xml"[^>]*\/>/, ''));
    const rels = await zip.file('xl/_rels/workbook.xml.rels')!.async('string');
    zip.file('xl/_rels/workbook.xml.rels', rels.replace(/<Relationship [^>]*Target="calcChain\.xml"[^>]*\/>/, ''));
  }
  const bytes = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
  return { bytes, cambios };
}
