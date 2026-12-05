/**
 * Registro de lentitud (pedido del usuario, 04/12: «la app se sigue trabando» al copiar un tabique, y en las pruebas no
 * se reproduce). Cada parte pesada de un cambio (aplicar el cambio, dibujar la planta, rearmar el 3D, recibir el
 * cálculo) se mide; las que tardan más de 40 ms quedan anotadas, con las tareas largas que vio el navegador. Exportar →
 * «Informe de lentitud» lo copia para pegarlo y ver qué es lo que traba en esa computadora.
 */
type Anotacion = { t: number; que: string; ms: number; extra?: string };
const anotaciones: Anotacion[] = [];
const MAX = 120;
const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
const anotar = (a: Anotacion) => { anotaciones.push(a); if (anotaciones.length > MAX) anotaciones.splice(0, anotaciones.length - MAX); };

/** mide f; si tarda más de 40 ms, lo anota con su nombre */
export function medir<T>(que: string, f: () => T, extra?: () => string): T {
  const a = performance.now();
  try { return f(); } finally {
    const ms = performance.now() - a;
    if (ms > 40) anotar({ t: a - t0, que, ms, extra: extra?.() });
  }
}

// las tareas largas que ve el navegador (las que traban la página más de 50 ms), aunque no se sepa de qué parte son
try {
  if (typeof PerformanceObserver !== 'undefined' && PerformanceObserver.supportedEntryTypes?.includes('longtask')) {
    new PerformanceObserver(l => l.getEntries().forEach(e => { if (e.duration > 200) anotar({ t: e.startTime - t0, que: 'tarea larga del navegador', ms: e.duration }); })).observe({ type: 'longtask', buffered: true });
  }
} catch { /* navegador sin tareas largas */ }

/** el informe para copiar: la computadora, el proyecto y lo que tardó */
export function informeLentitud(datos: Record<string, string | number>): string {
  const nav = typeof navigator !== 'undefined' ? navigator : null;
  const lineas = [
    'Informe de lentitud · Torre 3D',
    `Navegador: ${nav?.userAgent ?? '?'}`,
    `Núcleos: ${nav?.hardwareConcurrency ?? '?'} · memoria: ${(nav as unknown as { deviceMemory?: number })?.deviceMemory ?? '?'} GB · pantalla: ${typeof screen !== 'undefined' ? `${screen.width}×${screen.height} ×${devicePixelRatio}` : '?'}`,
    ...Object.entries(datos).map(([k, v]) => `${k}: ${v}`),
    '',
    anotaciones.length ? 'Lo que tardó más de 40 ms (segundos desde que se abrió la app · qué · cuánto):' : 'Nada tardó más de 40 ms.',
    ...anotaciones.map(a => `${(a.t / 1000).toFixed(1)} s · ${a.que} · ${Math.round(a.ms)} ms${a.extra ? ` · ${a.extra}` : ''}`),
  ];
  return lineas.join('\n');
}
