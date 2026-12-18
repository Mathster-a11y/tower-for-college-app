/**
 * Colores de las variables: cada una lleva el suyo en todas las tarjetas, y dentro de una misma ecuación no se
 * repiten. Es colorear un grafo: dos variables «chocan» si aparecen juntas en una tarjeta (como entradas o como
 * entrada y salida). Se colorea de a una, primero las que más chocan, con el primer color libre.
 *
 * Solo llevan color las variables que van por un cable (las que alguna tarjeta usa); el resto queda gris.
 */
export const N_COLORES = 8;

export function colorear(tarjetas: { id: string; entradas: string[] }[], n = N_COLORES): Map<string, number> {
  const usadas = new Set(tarjetas.flatMap(t => t.entradas));
  const choca = new Map<string, Set<string>>();
  const unir = (a: string, b: string) => { if (a === b) return; (choca.get(a) ?? choca.set(a, new Set()).get(a)!).add(b); (choca.get(b) ?? choca.set(b, new Set()).get(b)!).add(a); };
  tarjetas.forEach(t => {
    const vs = [...new Set(t.entradas.filter(x => usadas.has(x)))];
    if (usadas.has(t.id)) vs.push(t.id);
    vs.forEach(a => vs.forEach(b => unir(a, b)));
  });
  const ids = [...usadas].sort((a, b) => (choca.get(b)?.size ?? 0) - (choca.get(a)?.size ?? 0) || a.localeCompare(b));
  const color = new Map<string, number>();
  ids.forEach(id => {
    const vecinos = [...(choca.get(id) ?? [])].map(x => color.get(x)).filter((c): c is number => c !== undefined);
    const cuenta = new Array(n).fill(0);
    vecinos.forEach(c => cuenta[c]++);
    const libre = cuenta.findIndex(c => c === 0);
    color.set(id, libre >= 0 ? libre : cuenta.indexOf(Math.min(...cuenta)));
  });
  return color;
}
