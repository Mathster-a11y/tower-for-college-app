/** Torre de prueba de las columnas en hélice: la usan test/helice.test.ts y tools/motor_fem/helice.ts (contraste con OpenSees y Pynite). */
import { modeloDeProyecto } from '../metodos/fem';
import { torreQueGira } from '../torresPrueba';
import type { ModeloTorre } from './pseudo3d';

const E = 3.4e6, G = E / 2.4;
/** núcleo de 10 m en el eje y columnas en un anillo de radio R que giran «paso» grados por piso, inclinadas */
export function modeloHelice(n = 10, paso = 1.2, R = 14, nc = 8, largo = 0.8, ancho = 0.8): ModeloTorre {
  const h = 3.5, z = Array.from({ length: n }, (_, i) => (i + 1) * h), pza = (nombre: string, dir: 'A' | 'B') => ({ nombre, dir, pos: 0, J: 139, Av: 6, zHasta: n * h });
  const A = largo * ancho, I1 = (ancho * largo ** 3) / 12, I2 = (largo * ancho ** 3) / 12, It = A ** 4 / (40 * (I1 + I2));
  const helices = Array.from({ length: nc }, (_, q) => ({ nombre: `C${q + 1}`, PD: Array<number>(n).fill(45), PL: Array<number>(n).fill(12),
    nudos: [0, ...z].map((zz, i) => { const a = (((360 / nc) * q + i * paso) * Math.PI) / 180; return { k: i - 1, z: zz, x: R * Math.cos(a), y: R * Math.sin(a) }; }),
    tramos: z.map((_, i) => ({ A, I1, I2, It, ang: (((360 / nc) * q + (i + 0.5) * paso) * Math.PI) / 180 })) }));
  return { z, E, G, timo: false, piezas: [pza('N', 'A'), pza('NB', 'B')], torsores: [{ nombre: 'N', GJt: G * 278, zHasta: n * h }], helices };
}
/** los casos del contraste: la torre simétrica, una sola columna larga y fina (nada se compensa), un giro fuerte y la torre P11 armada desde la app */
export const CASOS_HELICE: Record<string, ModeloTorre> = { anillo: modeloHelice(), una: modeloHelice(8, 2, 12, 1, 1.6, 0.4), fuerte: modeloHelice(12, 4, 11, 5, 1.2, 0.6), torre: modeloDeProyecto(torreQueGira(true), 'euler') };
