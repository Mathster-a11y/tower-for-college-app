/**
 * Red de seguridad de los dibujos: un rótulo que se sale por un costado (nombres largos de pisos, números grandes, una
 * torre muy angosta) se corre hacia adentro lo justo para leerse entero; si es más ancho que el dibujo, se achica.
 */
export function meterTextos(svg: SVGSVGElement) {
  const v = svg.viewBox?.baseVal;
  if (!v?.width || !svg.getClientRects().length) return;
  for (const t of svg.querySelectorAll('text')) {
    // (los girados o adentro de un grupo movido no se tocan: su x no es la del dibujo)
    if (!t.textContent?.trim() || t.closest('[transform], defs, svg svg')) continue;
    let b = t.getBBox();
    if (!b.width || (b.x >= v.x && b.x + b.width <= v.x + v.width)) continue;
    const util = v.width - 4;
    if (b.width > util) {
      const cuerpo = parseFloat(getComputedStyle(t).fontSize) || 11;
      t.style.fontSize = `${Math.max(7, (cuerpo * util) / b.width)}px`;
      b = t.getBBox();
    }
    const dx = b.x < v.x ? v.x + 2 - b.x : v.x + v.width - 2 - (b.x + b.width);
    [t, ...t.querySelectorAll('tspan[x]')].forEach(q => q.setAttribute('x', String((parseFloat(q.getAttribute('x') ?? '0') || 0) + dx)));
  }
}
