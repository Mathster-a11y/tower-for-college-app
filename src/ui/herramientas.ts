/**
 * Las herramientas de Diseño, con su nombre, su ícono y lo que hacen, agrupadas por paso. Es una sola lista para las tres
 * distribuciones de la planta (distribucion.ts) y para el buscador: cada distribución solo cambia dónde y cómo se ven.
 * Lo que hace cada una lo pone la planta (planta.ts) en `Acciones`.
 */
import type { NombreIcono } from './iconosHerr';
import type { IdPaso, VistaPaso } from './pasosDiseno';
import type { TipoPieza } from '../engine/piezasTipo';

export interface Herramienta {
  id: string; nombre: string; /** nombre para los botones chicos */ corto?: string; ayuda: string; icono: NombreIcono;
  hacer: () => void; activa?: () => boolean; variantes?: Herramienta[]; /** tocarla abre sus variantes (no tiene una acción propia) */ menu?: boolean;
  peligro?: boolean; /** hace falta algo elegido */ conEleccion?: boolean;
}
export interface GrupoHerr { rotulo: string; hs: Herramienta[] }

export interface Acciones {
  modo: () => string;
  ponerModo: (m: 'mover' | 'lazo' | 'dibujar') => void;
  /** la planta a la vista (en Pisos y en Forma en altura el centro puede ser el corte o los alzados) */
  ver: (v: VistaPaso) => void;
  /** la carta de la losa o de la carpintería, abierta en la parte que dice «texto» */
  carta: (q: 'losa' | 'carpinteria', pest?: 'forma' | 'altura' | 'cad', texto?: string) => void;
  cartaActiva: (q: 'losa' | 'carpinteria') => boolean;
  losaAMano: () => void; trazando: () => boolean;
  curva: (q: 'losa' | 'carpinteria' | 'muro') => void; curvaActiva: (q?: string) => boolean;
  balcon: () => void; conBalcon: () => boolean; baranda: () => void; conBaranda: () => boolean; enderezar: () => void;
  hueco: (t: 'hueco' | 'ascensor' | 'pleno') => void; conHueco: (t: string) => boolean;
  insertar: (t: TipoPieza) => void; insertando: () => string | null;
  vano: (t: 'puerta' | 'ventana' | 'hueco') => void; calando: () => string | null;
  corregir: (h: 'desfase' | 'partir' | 'alargar' | 'esquina' | 'unir' | 'camino' | 'cota' | 'medir') => void;
  transformar: (h: 'mover' | 'copiar' | 'girar-libre' | 'espejar' | 'escalar' | 'g90' | 'g270' | 'ex' | 'ey') => void;
  colocar: (seccion: string) => void; herrColocar: () => string | null;
  unirPieza: () => void; separar: () => void; borrar: () => void;
  entrepiso: (q: 'losa' | 'viga' | 'abaco' | 'capitel', texto?: string) => void; conEntrepiso: (q: string) => boolean;
  corte: () => void; niveles: () => void;
  elegir: () => void; eligiendo: () => boolean;
  guias: () => void; fondo: () => void; tangentes: (q: 'recta' | 'circulo' | 'libre' | 'conica' | 'contorno' | 'suavizar') => void; conTangentes: () => boolean;
  /** botones de prender y apagar lo que se muestra en la planta */
  mostrar: Record<'areas' | 'zona' | 'seccion' | 'escuadra' | 'distCentro', HTMLElement>;
  avisos: () => void;
  /** la carta «Girar con la losa» (torre retorcida) */
  girar: () => void; conGirar: () => boolean;
}
export interface Juego { elegir: Herramienta[]; transformar: Herramienta[]; pasos: Record<IdPaso, GrupoHerr[]>; trazar: Herramienta[]; medir: Herramienta[] }

export function herramientasDiseno(k: Acciones): Juego {
  const t = (id: string, nombre: string, icono: NombreIcono, ayuda: string, hacer: () => void, mas: Partial<Herramienta> = {}): Herramienta => ({ id, nombre, icono, ayuda, hacer: () => { if (mas.menu !== true && id !== 'corte' && id !== 'perfil' && id !== 'niveles') k.ver('planta'); hacer(); }, ...mas });
  const col = (h: string) => () => k.herrColocar() === h;
  const ver = (id: keyof Acciones['mostrar'], nombre: string, icono: NombreIcono, ayuda: string) => t(id, nombre, icono, ayuda, () => k.mostrar[id].click(), { activa: () => k.mostrar[id].getAttribute('aria-pressed') === 'true' });
  const pieza = (tp: TipoPieza, nombre: string, icono: NombreIcono, ayuda: string, id = `ins-${tp}`): Herramienta => t(id, nombre, icono, ayuda, () => k.insertar(tp), { activa: () => k.insertando() === tp });

  const elegir = [
    t('elegir', 'Elegir', 'elegir', 'Tocá un muro para elegirlo y arrastralo para moverlo; en Losa y Carpintería, los vértices del borde. Arrastrando el fondo se corre la vista.', () => k.elegir(), { activa: () => k.eligiendo() }),
    t('lazo', 'Lazo', 'lazo', 'Elegí varios de una vez dibujando un lazo alrededor. Mayúsculas suma, Alt saca.', () => k.ponerModo(k.modo() === 'lazo' ? 'mover' : 'lazo'), { activa: () => k.modo() === 'lazo' }),
  ];
  const tr = (id: string, nombre: string, icono: NombreIcono, ayuda: string, h: Parameters<Acciones['transformar']>[0], mas: Partial<Herramienta> = {}) => t(id, nombre, icono, ayuda, () => k.transformar(h), { activa: col(h), conEleccion: true, ...mas });
  const transformar = [
    tr('mover', 'Mover', 'mover', 'Tocá un punto de lo elegido y después adónde va, o escribí la distancia.', 'mover'),
    tr('copiar', 'Copiar', 'copiar', 'Igual que Mover, pero deja el original. Cada toque más pone otra copia.', 'copiar'),
    tr('girar', 'Girar', 'girar', 'Escribí el ángulo y tocá el centro del giro.', 'girar-libre', { variantes: [
      tr('girar-90', '90° a la izquierda', 'girar', 'Gira 90° a la izquierda alrededor del centro de lo elegido.', 'g90', { activa: undefined }),
      tr('girar-270', '90° a la derecha', 'girar', 'Gira 90° a la derecha alrededor del centro de lo elegido.', 'g270', { activa: undefined }),
      tr('girar-ang', 'En cualquier ángulo', 'girar', 'Escribí el ángulo y tocá el centro del giro.', 'girar-libre')] }),
    tr('simetria', 'Simetría', 'simetria', 'Tocá dos puntos del eje: lo elegido pasa al otro lado.', 'espejar', { variantes: [
      tr('sim-eje', 'Por un eje, dos toques', 'simetria', 'Tocá dos puntos del eje.', 'espejar'),
      tr('sim-x', 'De izquierda a derecha', 'simetria', 'Con un eje vertical por el centro de lo elegido.', 'ex', { activa: undefined }),
      tr('sim-y', 'De arriba a abajo', 'simetria', 'Con un eje horizontal por el centro de lo elegido.', 'ey', { activa: undefined })] }),
    tr('escalar', 'Escalar', 'escalar', 'Escribí el factor (2 es el doble) y tocá el punto que queda quieto.', 'escalar'),
    t('repetir', 'Repetir', 'repetir', 'Copias en filas, en círculo o a lo largo de un camino.', () => k.colocar('Matriz'), { conEleccion: true }),
    t('alinear', 'Alinear', 'alinear', 'Alinea lo elegido con otro muro o con la losa, o reparte a distancias iguales.', () => k.colocar('Alinear'), { conEleccion: true }),
    t('borrar', 'Borrar', 'borrar', 'Borra lo elegido. Deshacer lo devuelve.', () => k.borrar(), { conEleccion: true, peligro: true }),
  ];
  const corte = t('corte', 'Corte de la torre', 'corte', 'El corte vertical, para arrastrar el borde de cada losa o recortar con un plano.', () => k.corte(), { corto: 'Corte' });

  const pasos: Record<IdPaso, GrupoHerr[]> = {
    pisos: [{ rotulo: 'Pisos', hs: [
      t('niveles', 'Alturas de los pisos', 'niveles', 'El corte con todos los niveles: arrastrá las puntas de cada muro. La tabla está en el panel.', () => k.niveles(), { corto: 'Alturas' }),
      t('copiarPlanta', 'Copiar la losa a otros pisos', 'copiarPlanta', 'Lleva la losa de este nivel a todos los demás.', () => k.carta('losa', 'forma', 'Copiar a todos los niveles'), { corto: 'Copiar losa' }), corte] }],
    losa: [
      { rotulo: 'Hacer', hs: [
        t('forma', 'Forma', 'forma', 'Una losa de arranque: rectángulo, círculo, en L, en U… con sus medidas.', () => k.carta('losa', 'forma', 'Losa desde cero')),
        t('aMano', 'A mano', 'aMano', 'Dibujá el borde tocando los vértices. Tocá el primero para cerrar.', () => k.losaAMano(), { activa: () => k.trazando() }),
        t('porPuntos', 'Curva por puntos', 'porPuntos', 'El borde pasa suave por los puntos que toques.', () => k.curva('losa'), { corto: 'Por puntos', activa: () => k.curvaActiva('losa') })] },
      { rotulo: 'Cambiar', hs: [
        t('sumar', 'Sumar o restar', 'sumar', 'Le suma o le saca una forma a la losa.', () => k.carta('losa', 'forma', 'Sumar o restar una forma'), { corto: 'Sumar' }),
        t('balcon', 'Balcón o retiro', 'balcon', 'Tocá un lado de la losa: sale (balcón) o entra (retiro) lo que escribas.', () => k.balcon(), { corto: 'Balcón', activa: () => k.conBalcon() }),
        t('esquinas', 'Esquinas', 'esquinas', 'Redondea, corta en ochava o escalona las esquinas (baja el viento).', () => k.carta('losa', 'forma', 'Esquinas')),
        t('enderezar', 'Enderezar', 'enderezar', 'Los lados casi horizontales o verticales quedan justo a 90°.', () => k.enderezar())] },
      { rotulo: 'Abrir y cerrar', hs: [
        t('hueco', 'Hueco', 'hueco', 'Un hueco en la losa: tocá dos esquinas opuestas.', () => k.hueco('hueco'), { activa: () => k.conHueco('hueco') }),
        t('ascensor', 'Ascensor o pleno', 'ascensor', 'Atraviesa las losas de toda la torre o de un nivel a otro: tocá dos esquinas.', () => k.hueco('ascensor'), { corto: 'Ascensor', activa: () => k.conHueco('ascensor') || k.conHueco('pleno'), variantes: [
          t('ascensor-a', 'Ascensor', 'ascensor', 'Lado mínimo, 1,80 m.', () => k.hueco('ascensor'), { activa: () => k.conHueco('ascensor') }), t('ascensor-p', 'Pleno', 'hueco', 'Para las cañerías y los conductos.', () => k.hueco('pleno'), { activa: () => k.conHueco('pleno') })] }),
        t('baranda', 'Baranda', 'baranda', 'Tocá los bordes de la losa que llevan baranda.', () => k.baranda(), { activa: () => k.conBaranda() }),
        t('copiarLosa', 'Copiar a otros pisos', 'copiarPlanta', 'Lleva esta losa a todos los niveles.', () => k.carta('losa', 'forma', 'Copiar a todos los niveles'), { corto: 'Copiar' })] }],
    forma: [
      { rotulo: 'Cambiar al subir', hs: [
        t('perfil', 'Perfil', 'perfil', 'Los dos alzados de la torre: ahusada, en barril, escalonada… Arrastrá los bordes.', () => k.ver('alzados')),
        t('perfilPlanta', 'Perfil con giro', 'girar', 'El perfil desde la planta: escala, corre o gira la losa con la altura.', () => k.carta('losa', 'altura', 'Perfil de la torre'), { corto: 'Con giro' }),
        t('loft', 'Loft entre dos losas', 'loft', 'Las losas de en medio pasan suave de una forma a la otra.', () => k.carta('losa', 'altura', 'Loft'), { corto: 'Loft' }),
        t('plano', 'Recortar con un plano', 'planoInclinado', 'Un plano inclinado que recorta las losas, en el corte de la torre.', () => k.corte(), { corto: 'Recortar' }),
        t('techo', 'Techo de remate', 'techo', 'Una cubierta arriba de la azotea: a dos aguas, invertida, cúpula…', () => k.carta('losa', 'altura', 'Techo'), { corto: 'Techo' }), corte] }],
    carp: [
      { rotulo: 'Hacer', hs: [
        t('porPiso', 'Por piso', 'porPiso', 'Vertical, de una losa a la otra. Es la recomendada.', () => k.carta('carpinteria', undefined, 'Por piso')),
        t('envolvente', 'Envolvente', 'envolvente', 'Una piel que sigue la superficie de la torre.', () => k.carta('carpinteria', undefined, 'Envolvente')),
        t('carpMano', 'A mano', 'carpMano', 'Arrastrá los vértices de la carpintería de este piso.', () => k.carta('carpinteria', undefined, 'Copiar de la losa')),
        t('carpPuntos', 'Curva por puntos', 'porPuntos', 'El contorno pasa suave por los puntos que toques.', () => k.curva('carpinteria'), { corto: 'Por puntos', activa: () => k.curvaActiva('carpinteria') })] },
      { rotulo: 'Detallar', hs: [
        t('tramos', 'Tramos de altura', 'tramos', 'Otra carpintería desde un nivel para arriba.', () => k.carta('carpinteria', undefined, '+ tramo'), { corto: 'Tramos' }),
        t('panos', 'Paños y montantes', 'panos', 'La panelería: montantes, travesaños, antepechos y vidrio.', () => k.carta('carpinteria', undefined, 'Panelería'), { corto: 'Paños' }),
        t('carpEsquinas', 'Esquinas', 'carpEsquinas', 'Las esquinas de la carpintería, que son las que ve el viento.', () => k.carta('carpinteria', undefined, 'Esquinas'))] }],
    estructura: [
      { rotulo: 'Poner', hs: [
        t('muro', 'Muro', 'muro', 'Tocá dónde empieza y dónde termina. Sigue encadenado; doble clic o Esc termina.', () => k.ponerModo(k.modo() === 'dibujar' ? 'mover' : 'dibujar'), { activa: () => k.modo() === 'dibujar' }),
        t('muroCurvo', 'Muro curvo', 'muroCurvo', 'El muro pasa suave por los puntos que toques.', () => k.curva('muro'), { activa: () => k.curvaActiva('muro') }),
        t('nucleo', 'Núcleo o pieza', 'nucleo', 'Una pieza hecha: tocá dónde va su centro.', () => k.insertar('núcleo'), { corto: 'Núcleo', activa: () => !!k.insertando() && !/^columna/.test(k.insertando()!), variantes: [
          pieza('núcleo', 'Núcleo rectangular', 'nucleo', 'Una caja de hormigón, para ascensores y escaleras.'), pieza('tubo circ.', 'Núcleo redondo', 'tgCirculo', 'Un tubo de hormigón.'), pieza('L', 'En L', 'esquina', 'Un alma y un ala en un extremo.'),
          pieza('T', 'En T', 'nucleo', 'Un alma y un ala centrada.'), pieza('C', 'En C', 'nucleo', 'Un alma y dos alas hacia el mismo lado.'), pieza('U', 'En U', 'nucleo', 'Dos almas unidas por un ala.'), pieza('doble T', 'Doble T', 'nucleo', 'Un alma y dos alas centradas.'), pieza('pórtico', 'Pórtico', 'viga', 'Dos columnas unidas por una viga.')] }),
        t('columna', 'Columna', 'columna', 'Una columna: tocá dónde va su centro.', () => k.insertar('columna rect.'), { activa: () => /^columna/.test(k.insertando() ?? ''), variantes: [
          pieza('columna rect.', 'Cuadrada o rectangular', 'columna', 'Dos lados.'), pieza('columna', 'Circular', 'tgCirculo', 'Diámetro.'), pieza('columna polig.', 'Poligonal', 'aMano', 'De 3 a 24 lados.')] }),
        t('vano', 'Puerta o vano', 'vano', 'Tocá el muro donde va el vano.', () => k.vano('puerta'), { corto: 'Vano', activa: () => !!k.calando(), variantes: [
          t('vano-p', 'Puerta', 'vano', 'Con dintel: los dos tramos siguen trabajando juntos.', () => k.vano('puerta'), { activa: () => k.calando() === 'puerta' }), t('vano-v', 'Ventana', 'panos', 'Con antepecho y dintel.', () => k.vano('ventana'), { activa: () => k.calando() === 'ventana' }), t('vano-h', 'Hueco de toda la altura', 'hueco', 'Parte el muro en dos.', () => k.vano('hueco'), { activa: () => k.calando() === 'hueco' })] })] },
      { rotulo: 'Corregir', hs: [
        t('paralelo', 'Paralelo', 'paralelo', 'Una copia del muro a la distancia que escribas.', () => k.corregir('desfase'), { activa: col('desfase') }),
        t('partir', 'Partir', 'partir', 'Tocá el muro donde se corta.', () => k.corregir('partir'), { activa: col('partir') }),
        t('alargar', 'Alargar o recortar', 'alargar', 'Tocá el muro cerca de la punta que cambia y después hasta dónde llega.', () => k.corregir('alargar'), { corto: 'Alargar', activa: col('alargar') }),
        t('esquina', 'Esquina', 'esquina', 'Dos muros que se encuentran justo a 90°.', () => k.corregir('esquina'), { activa: col('esquina') }),
        t('unirTramos', 'Unir tramos', 'unirTramos', 'Dos tramos alineados y del mismo espesor pasan a ser un solo muro.', () => k.corregir('unir'), { activa: col('unir') })] },
      { rotulo: 'Juntar', hs: [
        t('unirPieza', 'Unir pieza', 'unirPieza', 'Los muros elegidos trabajan juntos en el cálculo, en los dos vientos.', () => k.unirPieza(), { conEleccion: true }),
        t('separar', 'Separar', 'separar', 'Cada muro elegido vuelve a ser una pieza propia.', () => k.separar(), { conEleccion: true }),
        t('girarLosa', 'Girar con la losa', 'girarLosa', 'En una torre retorcida: las columnas que elijas giran con la losa de cada piso, a saltos o inclinadas en hélice, y llevan solo peso.', () => k.girar(), { corto: 'Con la losa', activa: () => k.conGirar() })] }],
    entrepiso: [
      { rotulo: 'Losa', hs: [
        t('tipoLosa', 'Tipo de losa', 'tipoLosa', 'Maciza, sin vigas, nervurada, casetonada… por tramos de altura.', () => k.entrepiso('losa'), { corto: 'Tipo', activa: () => k.conEntrepiso('losa') }),
        t('espesores', 'Espesores', 'espesores', 'El espesor mínimo que pide el CIRSOC 201 para estas luces.', () => k.entrepiso('losa', 'Predimensionado'))] },
      { rotulo: 'Vigas y columnas', hs: [
        t('viga', 'Viga', 'viga', 'Tocá una punta y después la otra. En arco, tres toques.', () => k.entrepiso('viga'), { activa: () => k.conEntrepiso('viga') }),
        t('vigasBorde', 'Vigas de borde', 'vigasBorde', 'Una viga en cada lado de la losa.', () => k.entrepiso('losa', 'Vigas de borde'), { corto: 'De borde' }),
        t('abaco', 'Ábaco', 'abaco', 'Tocá la columna que lo lleva.', () => k.entrepiso('abaco'), { activa: () => k.conEntrepiso('abaco') }),
        t('capitel', 'Capitel', 'capitel', 'Tocá la columna que lo lleva.', () => k.entrepiso('capitel'), { activa: () => k.conEntrepiso('capitel') })] }],
    verificar: [{ rotulo: 'Revisar', hs: [
      t('avisos', 'Avisos de diseño', 'enderezar', 'Lo que conviene revisar, con un botón para ir a cada muro.', () => k.avisos(), { corto: 'Avisos' }),
      ver('seccion', 'Sección de cálculo', 'seccion', 'La sección de la pieza elegida, tal como entra en la hoja J.'),
      ver('escuadra', 'Muros a escuadra', 'escuadra', 'Los muros como rectángulos que no se pisan.'),
      ver('distCentro', 'Distancia al centro', 'distCentro', 'Cuánto se aparta la pieza elegida de los ejes de la planta.')] }],
  };
  const tg = (id: 'recta' | 'circulo' | 'libre' | 'conica' | 'contorno' | 'suavizar', nombre: string, icono: NombreIcono, ayuda: string) => t(`tg-${id}`, nombre, icono, ayuda, () => k.tangentes(id));
  const trazar = [
    t('guias', 'Guías', 'guias', 'Ejes con nombre y líneas de ayuda: no son obra.', () => k.guias(), { variantes: [
      t('guias-ejes', 'Ejes y guías', 'ejes', 'La grilla de ejes y las líneas guía.', () => k.guias()), t('camino', 'Camino', 'camino', 'Una línea que no es obra: sirve para repartir copias o hacer un muro que la siga.', () => k.corregir('camino'), { activa: col('camino') }),
      t('fondo', 'Plano o foto de fondo', 'fondo', 'Un DXF, un PDF o una imagen para calcar.', () => k.fondo())] }),
    t('tangentes', 'Tangentes', 'tgCirculo', 'Rectas, círculos y curvas que tocan a otras sin cortarlas.', () => { /* abre sus variantes */ }, { menu: true, activa: () => k.conTangentes(), variantes: [
      tg('recta', 'Recta', 'tgRecta', 'Tangente a dos curvas, o desde un punto.'), tg('circulo', 'Círculo', 'tgCirculo', 'Tangente a dos o tres curvas, o con un radio.'), tg('libre', 'Curva libre', 'tgLibre', 'Sale y llega tangente a dos curvas.'),
      tg('conica', 'Cónica o catenaria', 'conica', 'Parábola, elipse, hipérbola o catenaria.'), tg('contorno', 'Contorno', 'tgContorno', 'Una correa, un borde por tangentes, inscripto o circunscripto.'), tg('suavizar', 'Suavizar', 'suavizar', 'Alisa una curva cerrada.')] }),
    t('cota', 'Cota', 'cota', 'Tocá dos puntos y dónde va la línea de cota.', () => k.corregir('cota'), { activa: () => k.herrColocar() === 'cota' || k.herrColocar() === 'medir', variantes: [
      t('cota-c', 'Cota', 'cota', 'Queda dibujada y sigue al muro.', () => k.corregir('cota'), { activa: col('cota') }), t('medir', 'Medir una distancia', 'distancia', 'Se ve la medida; no queda nada dibujado.', () => k.corregir('medir'), { activa: col('medir') })] }),
    { ...ver('areas', 'Áreas', 'areas', 'Cuánta losa carga cada muro.'), variantes: [ver('areas', 'Áreas de influencia', 'areas', 'Cuánta losa carga cada muro.'), ver('zona', 'Zona común a los pisos', 'zona', 'Lo que está en la losa de todos los pisos.'),
      ver('seccion', 'Sección de cálculo', 'seccion', 'La sección de la pieza elegida, tal como entra en la hoja J.'), ver('escuadra', 'Muros a escuadra', 'escuadra', 'Los muros como rectángulos que no se pisan.'), ver('distCentro', 'Distancia al centro', 'distCentro', 'Cuánto se aparta la pieza elegida de los ejes.')] },
  ];
  return { elegir, transformar, pasos, trazar, medir: [trazar[2], trazar[2].variantes![1], ...trazar[3].variantes!] };
}
/** todas, sin repetir (para el buscador y las órdenes escritas) */
/** las herramientas de la planta abierta, para el buscador */
let actual: Juego | null = null;
export const juegoActual = () => actual;
export function registrarJuego(j: Juego) { actual = j; return j; }

export function todasLasHerramientas(j: Juego): { h: Herramienta; paso: IdPaso | null; grupo: string }[] {
  const out: { h: Herramienta; paso: IdPaso | null; grupo: string }[] = [], ya = new Set<string>();
  const pon = (hs: Herramienta[], paso: IdPaso | null, grupo: string) => hs.forEach(h => { if (!ya.has(h.id)) { ya.add(h.id); out.push({ h, paso, grupo }); } if (h.variantes) pon(h.variantes, paso, h.nombre); });
  (Object.entries(j.pasos) as [IdPaso, GrupoHerr[]][]).forEach(([p, gs]) => gs.forEach(g => pon(g.hs, p, g.rotulo)));
  pon(j.elegir, null, 'Elegir'); pon(j.transformar, null, 'Transformar'); pon(j.trazar, null, 'Trazar');
  return out;
}
