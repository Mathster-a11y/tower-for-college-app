import { describe, expect, it } from 'vitest';
import type { Control } from '../src/engine/verificaciones';
import { nombrar, respuestaDe, type DatosRespuesta } from '../src/ui/respuesta';
import { diferencias, queSeHizo } from '../src/ui/elegido';
import { puntaje } from '../src/ui/buscador';
import { acotarEntrepiso, entrepisoValido } from '../src/engine/entrepiso';

const c = (x: Partial<Control>): Control => ({ grupo: 'Rigidez', nombre: '', criterio: '', fuente: '', planilla: null, guia: null, unidad: '', estado: 'verifica', ...x });
const base: DatosRespuesta = { dir: 'A', metodo: 'planilla', controles: [], W: 129.5, Mv: 5503, hw: 42.48, pBarlo: 0.75, pSota: -0.47, dTop: 0.0626, limite: 0.128, absurda: false, SJ: 22.1, Jmin: 9.8, e: 0, Mt: 0,
  piezas: [{ nombre: 'T5', pct: 36 }, { nombre: 'T6', pct: 36 }], tensiones: [{ nombre: 'T1', traccion: 13, compresion: -83, verifica: true }], adm: 300, exo: null };
const m = (x: object) => ({ largo: 4.5, espesor: 0.2, x: 0, y: 0, dir: 'Y' as const, ...x });

describe('primero la respuesta', () => {
  it('junta los nombres seguidos', () => { expect(nombrar(['T1', 'T2', 'T3', 'T7'])).toBe('T1 a T3 y T7'); expect(nombrar(['T1', 'T2'])).toBe('T1 y T2'); expect(nombrar(['Núcleo'])).toBe('Núcleo'); });
  it('rigidez: alcanza, se pasa o falta J', () => {
    expect(respuestaDe('rigidez', base)).toMatchObject({ respuesta: 'No: se corre 62,6 mm', tono: 'ok' });
    expect(respuestaDe('rigidez', { ...base, dTop: 0.2 })).toMatchObject({ respuesta: 'Sí: se corre 200,0 mm', tono: 'mal' });
    expect(respuestaDe('rigidez', { ...base, controles: [c({ nombre: 'ΣJ viento A ≥ J mínimo (h/500)', estado: 'no verifica' })] })!.tono).toBe('mal');
    // lo del otro viento no cambia la respuesta de este
    expect(respuestaDe('rigidez', { ...base, controles: [c({ nombre: 'ΣJ viento B ≥ J mínimo (h/500)', estado: 'no verifica' })] })!.tono).toBe('ok');
  });
  it('rigidez con CIRSOC: la deriva de servicio y su límite', () => {
    const d = c({ nombre: 'Deriva de servicio, viento A', criterio: 'azotea ≤ h/500 y cada piso ≤ entrepiso/500', guia: 0.0939, nota: 'Azotea 93,9 mm (límite 128,0 mm); peor piso 20º: 1/420.', estado: 'no verifica' });
    expect(respuestaDe('rigidez', { ...base, metodo: 'cirsoc', controles: [d] })).toMatchObject({ respuesta: 'La azotea no, pero un piso sí', tono: 'mal', barra: { limite: 128 } });
  });
  it('estabilidad: vuelca, o no vuelca pero el suelo recibe de más', () => {
    const v = c({ grupo: 'Estabilidad', nombre: 'Vuelco Me / Mv', criterio: '≥ 1,5', planilla: 8.97 });
    expect(respuestaDe('estabilidad', { ...base, controles: [v] })).toMatchObject({ respuesta: 'No se vuelca', tono: 'ok' });
    expect(respuestaDe('estabilidad', { ...base, controles: [{ ...v, planilla: 1.2, estado: 'no verifica' }] })).toMatchObject({ tono: 'mal', respuesta: 'Sí: el peso no alcanza' });
    expect(respuestaDe('estabilidad', { ...base, controles: [v, c({ grupo: 'Estabilidad', nombre: 'Tensión máxima en el suelo', estado: 'no verifica' })] })!.respuesta).toContain('el suelo recibe de más');
  });
  it('sin datos no inventa', () => { expect(respuestaDe('viento', { ...base, W: 0 })!.respuesta).toBe('Todavía no se sabe'); expect(respuestaDe('estabilidad', base)).toBeNull(); expect(respuestaDe('carta', base)).toBeNull(); });
});

describe('elegido: qué cambió', () => {
  it('dice qué se hizo', () => {
    const a = new Map([['M1', m({})], ['M2', m({ x: 3 })]]);
    expect(queSeHizo(a, new Map([['M1', m({ largo: 6 })], ['M2', m({ x: 3 })]]))).toBe('al alargarlo');
    expect(queSeHizo(a, new Map([['M1', m({})]]))).toBe('al sacarlo');
    expect(queSeHizo(a, new Map([['M1', m({ x: 1 })], ['M2', m({ x: 4 })]]))).toBe('al moverlos');
  });
  it('muestra solo lo que cambió, y si es para bien', () => {
    const ds = diferencias(base, { ...base, SJ: 24.2, dTop: 0.0572, tensiones: [{ nombre: 'T1', traccion: -2, compresion: -80, verifica: true }] });
    expect(ds.map(x => [x.antes, x.ahora, x.bien])).toEqual([['22,1', '24,2 m⁴', true], ['62,6', '57,2 mm', true], ['13,0', '0,0 kg/cm²', true]]);
    expect(diferencias(base, base)).toEqual([]);
  });
});

describe('buscador', () => {
  it('sin tildes, todas las palabras, y primero lo que empieza igual', () => {
    const n = { texto: 'Núcleo rectangular', claves: 'caja de hormigón', donde: 'paso Estructura' };
    expect(puntaje(n, ['nucleo'])).toBeGreaterThan(puntaje({ ...n, texto: 'Torre con núcleo' }, ['nucleo']));
    expect(puntaje(n, ['caja'])).toBeGreaterThan(0); expect(puntaje(n, ['nucleo', 'planilla'])).toBe(0);
  });
});

describe('entrepiso: lo que se escribe siempre se puede volver a abrir', () => {
  it('acota una viga de 12 m de ancho y un ábaco sin espesor', () => {
    const e = { vigas: [{ id: 'v1', a: { x: 0, y: 0 }, b: { x: 5, y: 0 }, tipo: 'descolgada' as const, ancho: 12, alto: 0.6 }], abacos: [{ id: 'ab1', columna: 'M1', forma: 'columna' as const, a: 1, b: 1, espesor: 0 }] };
    expect(entrepisoValido(e)).toBe(false); expect(acotarEntrepiso(e)).toBe(true); expect(entrepisoValido(e)).toBe(true); expect(acotarEntrepiso(e)).toBe(false);
  });
});
