// Planillas llenas (original 2025 y corregida) de los tres ejemplos, para las capturas del reporte de errores.
// Uso: npx vite-node tools/corregida/planillas.ts <carpeta>   · después: python3 tools/corregida/capturas.py <carpeta>
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { ejemploGuia, ejemploAsimetrico } from '../../src/engine/modelo';
import { ejemploPlanta34 } from '../../src/engine/ejemplo34';
import { aPlanilla } from '../../src/engine/mapping';
import { calcularPlanilla } from '../../src/engine/planilla';
import { escribirPlanilla } from '../../src/xlsx/planilla';
import { config } from '../../src/engine/config';

const dir = process.argv[2]; mkdirSync(dir, { recursive: true });
const plantilla = readFileSync('src/assets/planilla_catedra_2025.xlsx');
const ejemplos = [['guia', ejemploGuia()], ['asim', ejemploAsimetrico()], ['p34', ejemploPlanta34()]] as const;
for (const motor of ['nuevo', 'corregida'] as const) for (const [k, p0] of ejemplos) {
  const p = { ...p0, calculo: { ...(p0.calculo ?? {}), metodo: 'planilla' as const } };
  const antes = config.motor; config.motor = motor;
  try {
    const a = aPlanilla(p), r = calcularPlanilla(a.datos, { motor });
    const bytes = await escribirPlanilla(plantilla, a.datos, r, p, undefined, undefined, { motor, virgen: true, asig: a });
    writeFileSync(`${dir}/${k}_${motor === 'nuevo' ? 'original' : 'corregida'}.xlsx`, bytes);
    writeFileSync(`${dir}/${k}.json`, JSON.stringify(a.piezas.map(z => ({ nombre: z.nombre, dir: z.dir, fila: z.filaHoja })), null, 1));
  } finally { config.motor = antes; }
}
