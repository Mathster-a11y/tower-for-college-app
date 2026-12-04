// Efecto de las correcciones de la planilla 2025 (motor «nuevo» contra «corregida») en los ejemplos, para el reporte.
// Uso: npx vite-node tools/efectos_corregida.ts <salida.json> [<corregida.xlsx>]
import { readFileSync, writeFileSync } from 'node:fs';
import { ejemploGuia, ejemploAsimetrico } from '../src/engine/modelo';
import { ejemploPlanta34 } from '../src/engine/ejemplo34';
import { aPlanilla } from '../src/engine/mapping';
import { calcularPlanilla } from '../src/engine/planilla';
import { usarConfig, type Motor } from '../src/engine/config';
import { corregirPlanilla2025 } from '../src/xlsx/planillaCorregida';

const out: Record<string, unknown> = {};
for (const f of [ejemploGuia, ejemploAsimetrico, ejemploPlanta34]) {
  const p = f(), res: Record<string, unknown> = {};
  for (const motor of ['nuevo', 'corregida'] as Motor[]) {
    const a = usarConfig({ motor }, () => aPlanilla(p)), r = calcularPlanilla(a.datos, { motor });
    const filas = a.piezas.filter(z => z.dir === 'A' && z.filaHoja !== null).sort((x, y) => x.filaHoja! - y.filaHoja!)
      .map(z => { const i = z.filaHoja!; return { pieza: z.nombre, fila: i, M: r.rotA.O[i], area: r.flex.B[i], W: r.flex.W[i], comp: r.flex.O[i], trac: r.flex.P[i] }; });
    res[motor] = { filas, CpsA: a.datos.viento.Cps, CpsB: r.viento.CpsB ?? null, pPB_B: r.viento.SB ?? null, jminA: r.jminA, jminB: r.jminB };
  }
  out[p.nombre] = res;
}
writeFileSync(process.argv[2], JSON.stringify(out, null, 1));
if (process.argv[3]) corregirPlanilla2025(readFileSync('src/assets/planilla_catedra_2025.xlsx')).then(({ bytes, cambios }) => {
  writeFileSync(process.argv[3], bytes); writeFileSync(process.argv[3].replace(/\.xlsx$/, '.json'), JSON.stringify(cambios, null, 1));
});
