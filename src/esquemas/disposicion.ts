/**
 * Disposición del esquema, sin DOM: en qué capa va cada nodo, en qué orden dentro de su capa y a qué distancia.
 *
 * Las capas siguen el sentido del cálculo (columnas de izquierda a derecha en el modo horizontal, filas de arriba
 * hacia abajo en el vertical). Métodos clásicos del dibujo de grafos por capas, escritos para este motor:
 *  - capa: el camino más largo desde los datos y después cada nodo baja hasta justo antes del primero que lo usa;
 *  - nodos de paso: una arista que salta capas pasa por un nodo invisible en cada capa intermedia (reserva su lugar);
 *  - orden: la mediana de los vecinos de la capa anterior (o de la siguiente, en la vuelta), y después intercambios
 *    entre vecinos mientras bajen los cruces;
 *  - posición transversal: cada nodo busca alinear sus puertos con los de sus vecinos, y se empaqueta sin pisarse.
 */

/** id de los nodos de paso: «›3» */
export const esPaso = (id: string) => id.startsWith('›');

/**
 * capa de cada nodo. `entradas` dice qué usa cada nodo (los datos no usan nada). `minimo` pone una capa mínima.
 * Lanza un error si hay un ciclo.
 */
export function asignarCapas(ids: string[], entradas: Map<string, string[]>, minimo: Map<string, number> = new Map()): Map<string, number> {
  const capa = new Map<string, number>(), visitando = new Set<string>();
  const profundidad = (id: string): number => {
    const ya = capa.get(id);
    if (ya !== undefined) return ya;
    if (visitando.has(id)) throw new Error(`ciclo: «${id}» depende de sí mismo`);
    visitando.add(id);
    const usa = (entradas.get(id) ?? []).filter(x => entradas.has(x));
    const k = Math.max(minimo.get(id) ?? 0, usa.length ? 1 + Math.max(...usa.map(profundidad)) : 0);
    visitando.delete(id);
    capa.set(id, k);
    return k;
  };
  ids.forEach(profundidad);
  // quién usa a quién
  const usadoPor = new Map<string, string[]>();
  ids.forEach(id => (entradas.get(id) ?? []).forEach(x => usadoPor.set(x, [...(usadoPor.get(x) ?? []), id])));
  // de la capa más honda hacia arriba: cada nodo baja hasta justo antes del primero que lo usa
  [...ids].sort((a, b) => capa.get(b)! - capa.get(a)!).forEach(id => {
    const u = (usadoPor.get(id) ?? []).filter(x => capa.has(x));
    if (!u.length) return;
    const tope = Math.min(...u.map(x => capa.get(x)!)) - 1;
    if (tope > capa.get(id)!) capa.set(id, tope);
  });
  return capa;
}

export interface Capas {
  /** los ids de cada capa, en orden (con los nodos de paso) */
  orden: string[][];
  /** el recorrido de cada arista «de→a»: [de, paso…, a] */
  rutas: Map<string, string[]>;
  /** la capa de cada id (también los de paso) */
  capa: Map<string, number>;
}
export const claveArista = (de: string, a: string) => `${de}→${a}`;

/** cuántos cruces hay entre dos capas vecinas, dadas las aristas entre ellas (por inversiones) */
export function cruces(arriba: string[], abajo: string[], aristas: [string, string][]): number {
  const ia = new Map(arriba.map((id, i) => [id, i])), ib = new Map(abajo.map((id, i) => [id, i]));
  const pares = aristas.filter(([a, b]) => ia.has(a) && ib.has(b)).map(([a, b]) => [ia.get(a)!, ib.get(b)!] as const)
    .sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  // una inversión de la segunda coordenada (con la primera distinta) es un cruce
  let n = 0;
  for (let i = 0; i < pares.length; i++) for (let j = i + 1; j < pares.length; j++) if (pares[j][0] > pares[i][0] && pares[j][1] < pares[i][1]) n++;
  return n;
}

const mediana = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/**
 * Ordena las capas. `grupo` mantiene juntos los nodos del mismo grupo dentro de cada capa (los momentos de un
 * procedimiento, por ejemplo).
 */
export function ordenarCapas(
  ids: string[], capa: Map<string, number>, aristas: [string, string][], grupos: Map<string, string> = new Map(),
  /** en qué lugar entra cada arista a su destino, de 0 a 1 (el orden de las entradas de la tarjeta) */
  lugarEntrada: (de: string, a: string) => number = () => 0.5,
): Capas {
  const c = new Map(capa), grupo = new Map(grupos);
  const n = Math.max(0, ...ids.map(id => c.get(id)!)) + 1;
  const orden: string[][] = Array.from({ length: n }, () => []);
  ids.forEach(id => orden[c.get(id)!].push(id));
  // nodos de paso
  const rutas = new Map<string, string[]>(), seg: [string, string][] = [];
  let k = 0;
  for (const [de, a] of aristas) {
    const r = [de];
    for (let j = c.get(de)! + 1; j < c.get(a)!; j++) { const p = `›${k++}`; c.set(p, j); orden[j].push(p); grupo.has(a) && grupo.set(p, grupo.get(a)!); r.push(p); }
    r.push(a);
    rutas.set(claveArista(de, a), r);
    for (let i = 0; i + 1 < r.length; i++) seg.push([r[i], r[i + 1]]);
  }
  const ant = new Map<string, string[]>(), sig = new Map<string, string[]>();
  seg.forEach(([a, b]) => { sig.set(a, [...(sig.get(a) ?? []), b]); ant.set(b, [...(ant.get(b) ?? []), a]); });
  // el lugar de entrada de cada tramo que llega a un nodo real (los de paso, al medio)
  const origen = new Map<string, string>();
  rutas.forEach(r => r.slice(1).forEach(x => esPaso(x) && origen.set(x, r[0])));
  const fr = (x: string, y: string) => (esPaso(y) ? 0.5 : lugarEntrada(esPaso(x) ? origen.get(x)! : x, y));
  const lugar = () => { const m = new Map<string, number>(); orden.forEach(o => o.forEach((id, i) => m.set(id, i))); return m; };
  const juntarGrupos = (o: string[], clave: Map<string, number>) => {
    if (!grupo.size) return o;
    const g = new Map<string, string[]>();
    o.forEach(id => { const x = grupo.get(id) ?? `·${id}`; g.set(x, [...(g.get(x) ?? []), id]); });
    const media = (l: string[]) => l.reduce((s, id) => s + clave.get(id)!, 0) / l.length;
    return [...g.values()].sort((p, q) => media(p) - media(q)).flat();
  };
  // ida y vuelta por medianas
  for (let vuelta = 0; vuelta < 8; vuelta++) {
    const ida = vuelta % 2 === 0;
    const capas = ida ? orden.map((_, i) => i).slice(1) : orden.map((_, i) => i).slice(0, -1).reverse();
    for (const j of capas) {
      const pos = lugar(), clave = new Map<string, number>();
      // a la vuelta cuenta también por qué entrada llega a su destino (así las entradas de una tarjeta no se cruzan)
      orden[j].forEach((id, i) => { const m = mediana(ida ? (ant.get(id) ?? []).map(x => pos.get(x)!) : (sig.get(id) ?? []).map(y => pos.get(y)! - 0.5 + fr(id, y))); clave.set(id, m ?? i); });
      orden[j] = juntarGrupos([...orden[j]].sort((p, q) => clave.get(p)! - clave.get(q)!), clave);
    }
  }
  // intercambios entre vecinos mientras bajen los cruces (sin separar grupos)
  const costo = (j: number, o: string[]) => (j > 0 ? cruces(orden[j - 1], o, seg) : 0) + (j + 1 < n ? cruces(o, orden[j + 1], seg) : 0);
  for (let vuelta = 0, mejoro = true; mejoro && vuelta < 12; vuelta++) {
    mejoro = false;
    for (let j = 0; j < n; j++) for (let i = 0; i + 1 < orden[j].length; i++) {
      const o = orden[j], a = o[i], b = o[i + 1];
      if ((grupo.get(a) ?? a) !== (grupo.get(b) ?? b) && grupo.size) continue;
      const otro = [...o]; otro[i] = b; otro[i + 1] = a;
      if (costo(j, otro) < costo(j, o)) { orden[j] = otro; mejoro = true; }
    }
  }
  return { orden, rutas, capa: c };
}

/**
 * Posición transversal de cada nodo (y en el modo horizontal, x en el vertical): la esquina de arriba (o de la
 * izquierda). `largo` es el tamaño transversal de cada nodo; `puertos` dice, para cada tramo «a→b» entre capas
 * vecinas, a qué distancia de la esquina de cada uno está su puerto. Los nodos de paso miden «paso».
 */
export function posicionTransversal(
  orden: string[][], largo: Map<string, number>, tramos: { a: string; b: string; pa: number; pb: number }[],
  sep = 18, vueltas = 24,
): Map<string, number> {
  const t = new Map<string, number>();
  const L = (id: string) => largo.get(id) ?? 0;
  // arranque: cada capa apilada y centrada en 0
  orden.forEach(o => { let y = 0; o.forEach(id => { t.set(id, y); y += L(id) + sep; }); const m = (y - sep) / 2; o.forEach(id => t.set(id, t.get(id)! - m)); });
  const desdeAntes = new Map<string, { otro: string; mio: number; suyo: number }[]>(), desdeDespues = new Map<string, { otro: string; mio: number; suyo: number }[]>();
  tramos.forEach(({ a, b, pa, pb }) => {
    desdeDespues.set(a, [...(desdeDespues.get(a) ?? []), { otro: b, mio: pa, suyo: pb }]);
    desdeAntes.set(b, [...(desdeAntes.get(b) ?? []), { otro: a, mio: pb, suyo: pa }]);
  });
  // empaquetar una capa lo más cerca posible de lo deseado sin pisarse: se corre todo junto lo que se toca
  const empaquetar = (o: string[], quiere: Map<string, number>) => {
    // bloques: se juntan mientras se pisan; cada bloque va al promedio de lo que quieren sus nodos
    type Bloque = { ids: string[]; ini: number; alto: number; suma: number };
    const bl: Bloque[] = [];
    o.forEach(id => {
      let b: Bloque = { ids: [id], ini: quiere.get(id)!, alto: L(id), suma: quiere.get(id)! };
      while (bl.length) {
        const p = bl[bl.length - 1];
        if (p.ini + p.alto + sep <= b.ini) break;
        // juntar: cada nodo quiere su lugar menos lo que tiene antes dentro del bloque
        const ids = [...p.ids, ...b.ids], alto = p.alto + sep + b.alto;
        let acum = 0, suma = 0;
        ids.forEach(x => { suma += quiere.get(x)! - acum; acum += L(x) + sep; });
        bl.pop();
        b = { ids, ini: suma / ids.length, alto, suma };
      }
      bl.push(b);
    });
    bl.forEach(b => { let y = b.ini; b.ids.forEach(x => { t.set(x, y); y += L(x) + sep; }); });
  };
  for (let v = 0; v < vueltas; v++) {
    const ida = v % 2 === 0;
    const js = ida ? orden.map((_, i) => i) : orden.map((_, i) => i).reverse();
    for (const j of js) {
      const o = orden[j];
      if (!o.length) continue;
      const quiere = new Map<string, number>();
      o.forEach(id => {
        const l = (ida ? desdeAntes : desdeDespues).get(id) ?? [];
        const todos = l.length ? l : [...(desdeAntes.get(id) ?? []), ...(desdeDespues.get(id) ?? [])];
        quiere.set(id, todos.length ? todos.reduce((s, e) => s + t.get(e.otro)! + e.suyo - e.mio, 0) / todos.length : t.get(id)!);
      });
      empaquetar(o, quiere);
    }
  }
  const min = Math.min(...t.values());
  t.forEach((y, id) => t.set(id, y - min));
  return t;
}
