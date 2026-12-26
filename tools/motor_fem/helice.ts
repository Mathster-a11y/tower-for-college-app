// Escribe los modelos de las columnas en hélice para tools/motor_fem/helice.py (OpenSees y Pynite).
// Uso: npx vite-node tools/motor_fem/helice.ts && python tools/motor_fem/helice.py
import { writeFileSync } from 'node:fs';
import { CASOS_HELICE } from '../../src/engine/fem/helicePrueba';

writeFileSync(new URL('../../test/fixtures/motor_fem/helice.entrada.json', import.meta.url), JSON.stringify(CASOS_HELICE));
