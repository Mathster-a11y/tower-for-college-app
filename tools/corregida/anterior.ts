// Planilla anterior (CIRSOC 102-2005) corregida: archivo, registro y planillas llenas para verificar con LibreOffice.
// Uso: npx vite-node tools/corregida/anterior.ts <salida.xlsx> [<carpeta de planillas llenas>]
// Las llenas: los ejemplos escritos en la anterior corregida (datos de la app) y en la 2025 corregida, para comparar.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { corregirPlanillaAnterior, corregirPlanilla2025 } from '../../src/xlsx/planillaCorregida';
import { ejemploGuia, ejemploAsimetrico } from '../../src/engine/modelo';
import { aPlanilla } from '../../src/engine/mapping';
import { calcularPlanilla } from '../../src/engine/planilla';
import { escribirPlanilla } from '../../src/xlsx/planilla';
import { config, type Motor } from '../../src/engine/config';

const [salida, dir] = process.argv.slice(2);
const { bytes, cambios } = await corregirPlanillaAnterior(readFileSync('src/assets/planilla_virgen.xlsx'));
writeFileSync(salida, bytes);
writeFileSync(salida.replace(/\.xlsx$/, '.json'), JSON.stringify(cambios, null, 1));
console.log('celdas', cambios.length);
if (dir) {
  mkdirSync(dir, { recursive: true });
  const c25 = (await corregirPlanilla2025(readFileSync('src/assets/planilla_catedra_2025.xlsx'))).bytes;
  for (const [k, p0] of [['guia', ejemploGuia()], ['asim', ejemploAsimetrico()]] as const) {
    const p = { ...p0, calculo: { ...(p0.calculo ?? {}), metodo: 'planilla' as const } };
    // la anterior: los datos que escribe la app con el motor anterior, sobre la plantilla ya corregida
    const virgen = readFileSync('src/assets/planilla_virgen.xlsx');
    // anterior_corr / 2025_corr: para comparar; original / corregida: para las capturas (tools/corregida/capturas.py 2005)
    for (const [motor, plantilla, nombre] of [['actual', bytes, 'anterior_corr'], ['nuevo', c25, '2025_corr'], ['actual', virgen, 'original'], ['actual', bytes, 'corregida']] as [Motor, Uint8Array, string][]) {
      const antes = config.motor; config.motor = motor;
      try {
        const a = aPlanilla(p), r = calcularPlanilla(a.datos, { motor });
        writeFileSync(`${dir}/${k}_${nombre}.xlsx`, await escribirPlanilla(plantilla, a.datos, r, p, undefined, undefined, { motor, virgen: true, asig: a }));
        writeFileSync(`${dir}/${k}_${nombre}.json`, JSON.stringify(a.piezas.map(z => ({ nombre: z.nombre, dir: z.dir, fila: z.filaHoja })), null, 0));
      } finally { config.motor = antes; }
    }
  }
}
