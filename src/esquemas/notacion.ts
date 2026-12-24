/**
 * Notación: un texto de ecuación se lee a un árbol y el árbol se dibuja con HTML.
 *
 * El texto es matemática escrita a mano, con tres marcas:
 *  - `[id]`: el uso de un dato o de un resultado (lo dibuja quien usa el motor: su símbolo con su color);
 *  - `^{…}`: exponente (puede tener usos adentro);
 *  - `/`: división. Por defecto, apilada (barra horizontal); con la tarjeta «en línea», a / b.
 *
 * El numerador es el producto que termina en la barra (desde el último +, −, =, comparación o separador); el
 * denominador es lo que sigue: un paréntesis (que se saca), un uso con su exponente, un número o una raíz con su
 * argumento. `a / b / c` es a sobre b·c. Lo que no se entiende queda como texto, en línea.
 */
export type Item =
  | { t: 'txt'; s: string }
  | { t: 'ref'; id: string }
  | { t: 'sup'; hijos: Item[] }
  | { t: 'par'; hijos: Item[] }
  | { t: 'frac'; num: Item[]; den: Item[]; parNum: boolean; parDen: boolean };

type Token = { k: 'ref'; id: string } | { k: 'sup' } | { k: 'cierra' } | { k: 'abre' } | { k: 'paren' } | { k: 'barra' } | { k: 'txt'; s: string };

export function tokens(texto: string): Token[] {
  const out: Token[] = [];
  const re = /\[([A-Za-z][A-Za-z0-9_]*)\]|\^\{|\}|\(|\)|\//g;
  let i = 0;
  for (let m = re.exec(texto); m; m = re.exec(texto)) {
    if (m.index > i) out.push({ k: 'txt', s: texto.slice(i, m.index) });
    if (m[1]) out.push({ k: 'ref', id: m[1] });
    else if (m[0] === '^{') out.push({ k: 'sup' });
    else if (m[0] === '}') out.push({ k: 'cierra' });
    else if (m[0] === '(') out.push({ k: 'abre' });
    else if (m[0] === ')') out.push({ k: 'paren' });
    else out.push({ k: 'barra' });
    i = m.index + m[0].length;
  }
  if (i < texto.length) out.push({ k: 'txt', s: texto.slice(i) });
  return out;
}

/** separa términos: lo que corta el numerador hacia atrás */
const SEPARA = /[+−=≥≤<>:;]|,\s|\s-\s/g;

/** lee el texto a un árbol (con las divisiones ya armadas fuera de los exponentes) */
export function leer(texto: string): Item[] {
  const tk = tokens(texto);
  let i = 0;
  const secuencia = (hasta: 'fin' | 'cierra' | 'paren'): Item[] => {
    const out: (Item | { t: 'barra' })[] = [];
    while (i < tk.length) {
      const x = tk[i++];
      if (x.k === 'cierra' && hasta === 'cierra') break;
      if (x.k === 'paren' && hasta === 'paren') break;
      if (x.k === 'ref') out.push({ t: 'ref', id: x.id });
      else if (x.k === 'txt') out.push({ t: 'txt', s: x.s });
      else if (x.k === 'sup') out.push({ t: 'sup', hijos: secuencia('cierra') });
      else if (x.k === 'abre') out.push({ t: 'par', hijos: secuencia('paren') });
      else if (x.k === 'barra') out.push({ t: 'barra' });
      else out.push({ t: 'txt', s: x.k === 'cierra' ? '}' : ')' });   // un cierre suelto queda como texto
    }
    return dividir(out, hasta === 'cierra');
  };
  return secuencia('fin');
}

/** arma las divisiones de una secuencia; dentro de un exponente quedan en línea */
function dividir(l: (Item | { t: 'barra' })[], enLinea: boolean): Item[] {
  const sinBarra = (x: Item | { t: 'barra' }): Item => (x.t === 'barra' ? { t: 'txt', s: '/' } : x);
  if (enLinea || !l.some(x => x.t === 'barra')) return l.map(sinBarra);
  const out: (Item | { t: 'barra' })[] = [];
  for (let i = 0; i < l.length; i++) {
    const x = l[i];
    if (x.t !== 'barra') { out.push(x); continue; }
    // numerador: hacia atrás hasta un separador
    const num: Item[] = [];
    while (out.length) {
      const y = out[out.length - 1];
      if (y.t === 'barra') break;
      if (y.t === 'txt') {
        const cortes = [...y.s.matchAll(SEPARA)];
        if (cortes.length) {
          const c = cortes[cortes.length - 1], fin = c.index! + c[0].length;
          const resto = y.s.slice(fin);
          if (resto.trim()) { out[out.length - 1] = { t: 'txt', s: y.s.slice(0, fin) }; num.unshift({ t: 'txt', s: resto }); }
          break;
        }
      }
      num.unshift(out.pop() as Item);
    }
    // denominador: un operando (y si sigue otra barra, se multiplica: a / b / c = a / (b · c))
    const den: Item[] = [];
    let j = i + 1;
    const operando = () => {
      while (j < l.length && l[j].t === 'txt' && !(l[j] as { s: string }).s.trim()) j++;
      const y = l[j];
      if (!y || y.t === 'barra') return false;
      if (y.t === 'txt') {
        // un número o una palabra suelta; si el texto sigue, el resto vuelve a la secuencia
        const m = /^\s*(√?[0-9][0-9,.]*(?:[ \u2009\u202f][0-9]{3})*|√|[A-Za-zα-ωΑ-ΩΣπ_]+[²³]?)/.exec(y.s);
        if (!m) return false;
        den.push({ t: 'txt', s: m[0].trim() });
        const resto = y.s.slice(m[0].length);
        if (m[1] === '√' || m[1].endsWith('√')) { j++; const z = l[j]; if (z && z.t !== 'barra') { den.push(z); j++; } }
        else if (resto) { l[j] = { t: 'txt', s: resto }; return true; }
        else j++;
      } else { den.push(y); j++; }
      // exponente o ² pegado
      const z = l[j];
      if (z && z.t === 'sup') { den.push(z); j++; }
      else if (z && z.t === 'txt' && /^[²³]/.test(z.s)) { den.push({ t: 'txt', s: z.s[0] }); l[j] = { t: 'txt', s: z.s.slice(1) }; }
      return true;
    };
    if (!num.length || !operando()) { out.push(...num, { t: 'txt', s: '/' }); continue; }
    while (j < l.length) {
      let k = j;
      while (k < l.length && l[k].t === 'txt' && !(l[k] as { s: string }).s.trim()) k++;
      if (l[k]?.t !== 'barra') break;
      j = k + 1;
      den.push({ t: 'txt', s: ' · ' });
      if (!operando()) break;
    }
    i = j - 1;
    const sacar = (it: Item[]): [Item[], boolean] => {
      const lim = it.filter(y => !(y.t === 'txt' && !y.s.trim()));
      if (lim.length === 1 && lim[0].t === 'par') return [lim[0].hijos, true];
      return [lim, false];
    };
    const [nu, pn] = sacar(num), [de, pd] = sacar(den);
    const compuesto = (it: Item[]) => it.length > 1 || (it[0]?.t === 'txt' && /\s/.test(it[0].s.trim()));
    out.push({ t: 'frac', num: nu, den: de, parNum: pn || compuesto(nu), parDen: pd || compuesto(de) });
  }
  return out.map(sinBarra);
}

/** quién dibuja cada pieza: el texto (con su tipografía) y cada uso */
export interface Dibujo {
  texto(s: string): string;
  uso(id: string): HTMLElement;
}

/**
 * dibuja el árbol. La división en barra o en línea la decide la clase de un contenedor («me-div-linea»), con CSS:
 * el mismo dibujo sirve para las dos.
 */
export function dibujar(items: Item[], d: Dibujo, doc: Document = document): DocumentFragment {
  const f = doc.createDocumentFragment();
  const span = (cls: string) => { const e = doc.createElement('span'); e.className = cls; return e; };
  const poner = (dest: Node, l: Item[]) => l.forEach(x => {
    if (x.t === 'txt') { const e = span('me-t'); e.innerHTML = d.texto(x.s); dest.appendChild(e); }
    else if (x.t === 'ref') dest.appendChild(d.uso(x.id));
    else if (x.t === 'sup') { const e = doc.createElement('sup'); poner(e, x.hijos); dest.appendChild(e); }
    else if (x.t === 'par') { const e = span('me-par'); e.append('('); poner(e, x.hijos); e.append(')'); dest.appendChild(e); }
    else {
      const fr = span('me-fr'), n = span('me-num'), de = span('me-den');
      if (x.parNum) n.dataset.par = '1';
      if (x.parDen) de.dataset.par = '1';
      poner(n, x.num); poner(de, x.den);
      fr.append(n, de);
      dest.appendChild(fr);
    }
  });
  poner(f, items);
  return f;
}

/** los ids que usa un texto, en el orden en que aparecen */
export const usos = (texto: string) => [...new Set([...texto.matchAll(/\[([A-Za-z][A-Za-z0-9_]*)\]/g)].map(m => m[1]))];

/**
 * el cálculo desplegado de una ecuación: «= (la ecuación con los números puestos) = resultado». `numero` da el
 * número de cada uso, ya escrito (con su coma); un número negativo va entre paréntesis.
 */
export function lineaDesarrollo(texto: string, numero: (id: string) => string, resultado: string, d: { texto(s: string): string }, doc: Document = document): DocumentFragment {
  const f = doc.createDocumentFragment();
  const t = (s: string, c = 'me-t') => { const e = doc.createElement('span'); e.className = c; e.textContent = s; return e; };
  f.append(t(' = '));
  f.append(dibujar(leer(texto), {
    texto: d.texto,
    uso: id => { let n = numero(id); if (/^[-−]/.test(n)) n = `(${n})`; return t(n, 'me-numero'); },
  }, doc));
  f.append(t(' = '), t(resultado, 'me-resultado'));
  return f;
}
