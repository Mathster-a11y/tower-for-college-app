/**
 * Configuración del cálculo que elige el usuario con los botones de la app (rama «nuevo-motor»).
 *
 *  - motor «actual»: replica la planilla virgen del repositorio (20 filas en «J Tabiques paralelos», qh máximo sin IF).
 *  - motor «nuevo»: replica la planilla de la cátedra 2025 (EDIFICIO_TORRE_1.xlsx): 28 filas en «J Tabiques
 *    paralelos» con los vínculos propios de Rototrasl. y Flex comp, qh = IF(qz = 0; 0; máx), W del tubo = J/(D/2),
 *    rangos completos en las sumas de Rototrasl.
 *  - motor «corregida»: la planilla 2025 con los errores de cuentas corregidos (src/xlsx/planillaCorregida.ts).
 *  - método «app»: armado de piezas de la app (alas que conservan el área, posición por área, etc.).
 *  - método «planilla»: método simplificado de la cátedra (especificación, sección 7).
 *
 * Es un estado global a propósito: así aPlanilla() y calcularPlanilla() lo usan por defecto en toda la app sin pasar
 * parámetros por cada función. Las pruebas existentes no lo tocan y siguen con el motor «actual» y el método «app».
 */
export type Motor = 'actual' | 'nuevo' | 'corregida';
/**
 * La planilla 2025 y su copia corregida tienen la misma distribución de filas y columnas: todo lo que depende de dónde
 * está cada cosa en el Excel (28 filas en «J Tabiques paralelos», 49 columnas en «ortogonales») vale para las dos.
 */
export const es2025 = (m: Motor) => m === 'nuevo' || m === 'corregida';
export type Metodo = 'app' | 'planilla';

/**
 * filasLibres: la tabla de los niveles («viento» y «M,NyQ») crece con la torre en lugar de las 50 filas fijas de la
 * planilla (PB baja a la fila que haga falta). Solo para los métodos CIRSOC y FEM, que no se escriben en la planilla:
 * con Planilla y Guía la app tiene que dar lo mismo que el Excel, que admite hasta 49 niveles sobre PB.
 */
/**
 * acoplar: método CIRSOC; los muros separados por aberturas con dinteles van a la hoja J como muros acoplados (método
 * continuo, acopleCalados.ts). Con los demás métodos siguen la regla de la cátedra (calado entero).
 */
export const config: { motor: Motor; metodo: Metodo; filasLibres: boolean; acoplar?: boolean } = { motor: 'actual', metodo: 'app', filasLibres: false, acoplar: false };

export function usarConfig<T>(c: Partial<typeof config>, f: () => T): T {
  const antes = { ...config };
  Object.assign(config, c);
  try { return f(); } finally { Object.assign(config, antes); }
}
