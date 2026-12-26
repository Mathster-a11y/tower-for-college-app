/**
 * La ficha de la herramienta en uso: las cartas de la planta (losa, insertar, calar, colocar, tangentes…) van en el panel
 * de la izquierda, arriba de los datos del paso, y la planta queda libre. Con ese panel plegado, o en el teléfono, vuelven
 * a la planta.
 */
export function montarFicha(cont: HTMLElement, dock: HTMLElement, alMudar: () => void) {
  const ficha = document.getElementById('ficha-herr'), lateral = document.getElementById('lateral');
  if (!ficha || !lateral) return;
  const hayLugar = () => innerWidth > 760 && lateral.clientWidth > 200 && !document.querySelector('main.app')?.classList.contains('sin-lat');
  const ubicar = () => {
    const a = hayLugar() ? ficha : cont;
    if (dock.parentElement === a) return;
    dock.style.removeProperty('top'); a.append(dock); alMudar();
  };
  new ResizeObserver(ubicar).observe(lateral);
  window.addEventListener('resize', ubicar);
  ubicar();
}
