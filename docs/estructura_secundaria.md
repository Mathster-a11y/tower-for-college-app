# Estructura secundaria: exploración (12/12)

## Hecho (16/12): etapas 2, 3 y 4

- **Motor** (`engine/entrepiso.ts`, con pruebas): vigas descolgadas, invertidas y planas; ábacos «igual a la columna» o
  rectangulares; capiteles con la forma de la columna (cono, pirámide de 4 lados o de n lados con el mismo giro). Cada
  elemento tiene desde y hasta, como los muros; ábacos y capiteles van donde su columna llega a la losa desde abajo.
- **Peso:** hormigón de la viga fuera del espesor de la losa (la plana ya está en la losa), ábaco sin la columna y
  tronco del capitel, sumado a la carga permanente de su nivel (`losasTipo.entrepisoPorM2`). Sin entrepiso no cambia
  nada; la planilla de la cátedra sigue igual.
- **Planta** (`ui/entrepisoPlanta.ts`): herramienta «Entrepiso» en Estructura. Una viga son dos toques: la punta se
  pega al centro de la columna que se toca, o al imán de siempre, y se endereza a menos de 3° de horizontal o vertical.
  Ábaco y capitel: tocar una columna o «En todas las columnas». Tocar uno hecho lo elige (medidas y niveles en la carta),
  y Supr lo borra. Avisos: punta sin apoyo, viga plana angosta, capitel más ancho que el ábaco.
- **3D** (`ui/entrepiso3d.ts`): una malla por clase con sus partes por piso, para SketchUp. En el corte en alzado,
  vigas y ábacos se rellenan como rectángulos y los capiteles como trapecios. Las referencias del corte rotulan las
  vigas cortadas: «V1 25×70».
- **Vigas de acople (opción, método CIRSOC):** una viga en el sentido del viento que une dos tabiques en línea de la
  misma pieza es una fila de dinteles del método continuo (`acopleCalados.ts`).
- **Excel y lector:** la fila «Entrepiso» (JSON) de la tabla del proyecto y su validación.

- **Vigas curvas (18/12):** la viga guarda una flecha (`flecha`, m, positiva a la izquierda de a→b): el eje es el arco
  por las dos puntas y el medio del arco (`ejeViga`, cada 3°), el contorno una tira a medio ancho del arco
  (`contornoViga`), el largo y el peso son los del arco. En la planta, con la viga elegida, el tirador del medio la
  curva (imán a recta y a medio círculo) y la carta tiene «Recta / Curva», la flecha y «Del otro lado». En el 3D las
  tapas se arman de a pares de puntos (el arco no es convexo). Una viga curva no entra como viga de acople.

- **Revisión de las herramientas (23/12):**
  - íconos de ábaco y capitel al derecho (la losa arriba, lo que cuelga debajo y la columna que baja);
  - herramienta nueva «Tipo de losa» en el grupo Entrepiso: los tramos de losa (los mismos de Niveles) con seis
    variantes (maciza continua, sin vigas, nervurada en una dirección, casetonada, viguetas pretensadas con bloques
    y colaborante) y las vigas de borde del nivel (`vigasDeBorde`: una por lado, en arco donde el borde es arco, con la
    cara de afuera al ras);
  - viga: justificación (eje o una cara, `justif`; J la cambia), dibujo en arco en tres toques, y en la viga elegida
    Recta/Curva, flecha, radio, del otro lado y las coordenadas de las puntas; en la planta se arrastran las puntas,
    el medio (la curva) y el cuerpo (la mueve);
  - selección: tocar una viga, un ábaco o un capitel lo elige desde cualquier herramienta del grupo y desde «Elegir»;
  - una viga que llega a otra viga cuenta como apoyada (aviso de apoyo).

- **Predimensionado con el CIRSOC 201-25 (24/12, `engine/predimEntrepiso.ts`):** en la carta del entrepiso, según la
  herramienta, y el uso de punzonado junto a cada columna en la planta (con Tipo de losa, Ábaco o Capitel).
  - Espesor mínimo de losas en dos direcciones sin vigas interiores (8.3.1.1, Tabla 8.3.1.1, fy = 420 MPa): ℓn/30,
    ℓn/33 o ℓn/36 según el panel (exterior sin viga de borde, con viga de borde o interior) y si tiene ábaco; mínimos
    de 120 mm sin ábacos y 100 mm con ábacos. ℓn sale de la grilla de columnas del nivel (luz libre larga). Para las
    losas macizas, sin vigas y casetonadas; las de una dirección, de viguetas o colaborantes no se controlan acá.
  - Altura mínima de vigas (9.3.1.1): ℓ/16, ℓ/18,5, ℓ/21 o ℓ/8; las columnas y muros que la viga cruza cortan la luz y
    la hacen continua, y una viga que sigue en línea también.
  - Ábacos (8.2.4): espesor ≥ h/4 y extensión ≥ ℓ/6 desde el eje; si no cumple, la losa no se cuenta «con ábaco».
  - Punzonado sin armadura de corte (22.6): secciones críticas a d/2 de la columna (o del capitel) y del borde del ábaco
    (22.6.4.1), columnas circulares y poligonales como cuadradas de igual área (22.6.4.1.2), vc de la Tabla 22.6.5.2 con
    λs (22.5.5.1.3) y αs = 40/30/20 (22.6.5.3), φ = 0,75; Vu = (1,2 D + 1,6 L) · (área de influencia − área dentro de
    la sección). d = h − 30 mm. Sin la transferencia de momento (8.4.4.2).
  - Pruebas en `predimEntrepiso.test.ts`, con las cuentas hechas a mano.

## Decisiones del usuario (12/12)

- **El peso propio sale del espesor:** γ·e de la losa (con sus nervios y bloques si es nervurada), más vigas, ábacos y
  capiteles, en lugar de la carga fija por m². La planilla de la cátedra no cambia.
- **Vigas de acople: opción.** Un interruptor «Incluir las vigas de acople en el cálculo» (apagado por defecto). Prendido,
  cada viga que une dos tabiques en línea entra al J acoplado del método CIRSOC, como los dinteles de las aberturas.
- **Losa nervurada: sí, con opciones.** Nervios en una dirección (x o y) o en dos (casetonada); altura total, capa de
  compresión, ancho de nervio, separación entre ejes y relleno (casetón perdido de EPS, bloque cerámico o vacío,
  con su peso). El espesor equivalente para el peso y para el dibujo sale de esas medidas.
- **Capiteles con la forma de la columna:** circular → tronco de cono; cuadrada o rectangular → tronco de pirámide
  de 4 lados; poligonal de n lados → tronco de pirámide de n lados con el mismo giro. Lo mismo el ábaco (aunque
  el ábaco rectangular sigue siendo lo habitual, se ofrece «igual a la columna» o «rectangular»). Para eso la app
  necesita saber la forma de cada columna: `formaColumna(m)` en `engine/renumerar.ts`.
- **Columnas cuadradas, poligonales y circulares: hechas (12/12).** En «Insertar pieza» hay ahora «Columna circular»
  (como antes), «Columna cuadrada» (h × e; iguales, cuadrada; hasta 4 a 1, rectangular) y «Columna poligonal»
  (D y n lados, de 3 a 24; 6 = hexagonal), con su giro. La poligonal es un perfil con su J exacto y se reconoce por su
  geometría (`poligonoRegularDe`): sigue siendo columna aunque se guarde en Excel o pierda su pieza tipo.

Pedido del usuario: poder darle a la torre su estructura secundaria. Eso incluye espesor de las losas, vigas
(descolgadas, invertidas o planas dentro de la losa), ábacos y capiteles en las columnas. Antes de hacerlo hay que ver
en qué fase de la app va, cómo se dibuja y cómo responde el modelo 3D. **Queda para el final**: esto es solo la
exploración, no hay código.

## 1. Lo que hay hoy

| Tema | Cómo está | Dónde |
|---|---|---|
| Losas | Un contorno por nivel (silueta, perfil, lofts, planos de corte, huecos, juntas) y la marca «sin losa». **Espesor fijo de 0,20 m** solo para el dibujo. | `engine/silueta.ts`, `engine/losas.ts`, `ui/vista3d.ts` (`Prisma(v, [z − 0,2, z])`), `ui/presentacion3d.ts` (relleno del corte), `ui/referencias3d.ts` («losa e 0,20») |
| Peso de las losas | Una carga por m², la misma en todos los pisos: 0,7 t/m² descargado y 0,9 cargado en la planilla y la Guía; peso más sobrecarga en CIRSOC, FEM y exo. No sale del espesor. | `engine/desglose.ts`, `engine/metodos/cirsoc.ts`, `engine/femEntrada.ts`, `engine/exo.ts` |
| Columnas | Son muros (`esColumna`): huella con su sección, desde y hasta, áreas de influencia. | `engine/modelo.ts`, `engine/renumerar.ts` |
| Vigas | **No hay.** Lo más parecido son los dinteles sobre las aberturas («Calar») y los muros acoplados por dinteles, que ya entran al J del método CIRSOC. | `engine/murosAcoplados.ts`, `engine/acopleCalados.ts` |
| Ábacos y capiteles | **No hay.** | |
| Cálculo lateral | Las losas son un diafragma rígido; el viento lo toman los tabiques y los núcleos (rototraslación, FEM pseudo-3D). | `engine/metodos/*`, `engine/fem/*` |

Conclusión: la estructura secundaria es sobre todo **geometría y peso**. En el modelo de la cátedra no toma viento, con
una excepción que conviene aprovechar: **la viga que une dos tabiques es una viga de acople**.

## 2. En qué fase va

Propuesta: **un sub-paso nuevo en Diseño, «6 · Entrepiso»**, después de Piezas. Va ahí porque se dibuja sobre la
planta con muros y columnas ya puestos (las vigas apoyan en ellos), y porque Diseño es la única fase que cambia la
geometría.

- **Losas (espesor y tipo):** en la carta «Losa» que ya existe, como **tramos por altura**, igual que la carpintería
  por tramos. Por ejemplo, «desde 0: maciza 0,20; desde 40: sin vigas 0,25». Un nivel puede tener su propio espesor
  en la tabla de Niveles.
- **Vigas, ábacos y capiteles:** herramientas en la barra de la planta dentro de «Entrepiso»: Viga, Ábaco y Capitel.
  Usan el mismo imán que los muros (columnas, caras de muros, ejes de la grilla y guías). Cada elemento tiene su
  carta, como la del muro.
- **Repetición en altura:** cada elemento lleva «desde – hasta», como los muros (`zDesde`/`zHasta`). Una viga que se
  repite en 30 pisos es un solo objeto, y se corta o cambia de sección con «Partir en altura».
- **Atajos:**
  - «Vigas en los ejes»: una viga por cada tramo de eje entre dos apoyos.
  - «Ábaco en las columnas elegidas» y «Capitel en las columnas elegidas».
  - «Igual que el piso tipo».

## 3. Datos (borrador)

```ts
// en Proyecto
losaTramos?: { desde: number; tipo: 'maciza' | 'sinVigas' | 'nervurada' | 'colaborante'; espesor: number;
               /** nervurada: altura total, ancho de nervio y separación */ nervio?: { h: number; b: number; s: number } }[];
vigas?: { id: string; a: Punto; b: Punto; /** o un camino, como el muro curvo */ camino?: Vertice[];
          tipo: 'descolgada' | 'invertida' | 'plana'; ancho: number; alto: number;
          zDesde?: number | null; zHasta?: number | null }[];
abacos?: { id: string; columna: string; a: number; b: number; espesor: number; zDesde?: number | null; zHasta?: number | null }[];
capiteles?: { id: string; columna: string; forma: 'piramide' | 'cono'; alto: number; ancho: number; zDesde?: number | null; zHasta?: number | null }[];
// en Nivel
espesorLosa?: number | null;   // vacío = el del tramo
```

Reglas de la geometría (todo referido al NPT de cada nivel, con la losa de `NPT − e` a `NPT`):

- **Viga descolgada:** de `NPT − alto` a `NPT`, debajo de la losa.
- **Viga invertida:** de `NPT − e` a `NPT − e + alto`. Sobresale arriba y en el borde puede ser el antepecho.
- **Viga plana:** el alto es el de la losa (`alto = e`) y el ancho es mayor que el alto. Queda dentro de la losa: en el
  3D se ve solo en los cortes y en transparente; en planta, con trazos.
- **Ábaco:** un prisma de `a × b` bajo la losa, centrado en la columna, de `NPT − e − espesor` a `NPT − e`.
- **Capitel:** un tronco de pirámide o de cono entre la cara de la columna y el ábaco, o la losa si no hay ábaco.

## 4. Cómo responde el modelo 3D

| Pieza del 3D | Cambio |
|---|---|
| Losas (`vista3d.ts`) | El prisma va de `NPT − e` a `NPT` con el espesor del nivel, en vez del 0,20 fijo. |
| Vigas | Un prisma a lo largo del eje, del ancho y alto de la viga (curvas como los muros sobre un camino). Capa nueva «Entrepiso» con su botón, como «Losas» y «Fachada». |
| Ábacos y capiteles | Prisma (ábaco). Tronco con `CylinderGeometry` (cono) o un prisma de 4 caras con tapas distintas (pirámide). |
| Cortes (`presentacion3d.ts`) | El relleno del alzado corta losas con su espesor real, vigas, ábacos y capiteles. El de planta agrega lo que corta el plano: una viga invertida a 1,20, o un capitel si el corte es bajo. |
| Referencias del corte (`referencias3d.ts`) | En Nombres, «Vigas» (V1, V2…). En Materiales, el espesor real de cada losa y la sección «b × h» de las vigas. |
| Pisos separados | Vigas, ábacos y capiteles viajan con su losa, que ya va con los muros de arriba. |
| Fachada | La carpintería apoya en la cara superior de la losa (sin cambios). Con viga invertida de borde, el antepecho de la panelería puede tomar su alto (opción). |
| SketchUp / OBJ | Un grupo «Entrepiso» con «Vigas → V1», «Ábacos → A1» y «Capiteles → K1», como «Muros → Pieza T1». |
| Planta | Vigas descolgadas e invertidas con línea llena; planas y ábacos con trazos (bajo la losa); capitel con su contorno en la columna. |

## 5. Cómo entra al cálculo

| Qué | Efecto | Métodos |
|---|---|---|
| Peso propio | D de cada losa = γ·e (2,4 t/m³ · e) más vigas, ábacos y capiteles, en lugar del 0,7 fijo. Cambia el N de los tabiques (áreas de influencia), la flexocompresión, la platea y el suelo, la masa del FEM (modos de vibrar) y las losas que apoyan en el exo. | Guía (opcional), CIRSOC y FEM. **La planilla de la cátedra no cambia**: sigue con su 0,7 / 0,9, y la app muestra la diferencia. |
| Viento | Sin cambios: las losas siguen siendo un diafragma rígido. | todos |
| Vigas de acople | Una viga que une dos tabiques en línea es un dintel: entra al J acoplado del método CIRSOC (ya existe para las aberturas con dintel). Es el aporte estructural más interesante. | CIRSOC (y FEM, si se agrega el acople) |
| Pórticos | Las vigas con columnas forman pórticos que toman algo de viento. Fuera del alcance del curso por ahora; se puede avisar «la viga V3 forma pórtico con C4 y C5: no se cuenta». | — |
| Verificaciones nuevas (opcionales) | Espesor mínimo de losa sin vigas y de vigas (CIRSOC 201-25, tablas 8.3.1.1 y 9.3.1.1); medidas del ábaco (8.2.4: largo ≥ l/6 por lado y espesor ≥ h/4); punzonado en columnas con y sin ábaco o capitel (22.6). Solo como predimensionado. | CIRSOC |

## 6. Avisos de diseño

- Viga sin apoyo en una punta (no llega a una columna ni a un muro).
- Viga plana más alta que la losa, o descolgada que choca con la carpintería de abajo.
- Ábaco que pisa un hueco de losa o se sale del borde.
- Capitel más ancho que el ábaco.
- Losa más fina que el mínimo del tramo, si se agregan las verificaciones.

## 7. Por etapas

1. **Espesor y tipo de losa por tramos:** el 3D, los cortes y las referencias con el espesor real, y el peso propio
   en CIRSOC y FEM. Es lo de más efecto con menos riesgo.
2. **Vigas:** herramienta de dibujo, carta, 3D, cortes, SketchUp, nombres y secciones en las referencias, y su peso.
3. **Ábacos y capiteles:** 3D, cortes y peso; el punzonado es opcional.
4. **Vigas de acople en el cálculo lateral:** ligadas a `murosAcoplados`.
5. Excel (tablas T3D «Losas», «Vigas», «Ábacos y capiteles») y Sheets (`docs/sheets/Codigo.gs`). Son archivos que
   tocan las dos sesiones: hay que coordinarlo.

## 8. Quién lo haría

La geometría, las herramientas de la planta, la carta Losa y el 3D (etapas 1 a 3, el dibujo) son del área de
`alternativa`. El peso propio en los métodos, las verificaciones nuevas y el acople en el cálculo lateral son del área
de la otra sesión (`claude/ejemplos-cirsoc`). Conviene acordarlo en «Quién hace qué» de `PENDIENTES.md` antes de
empezar.

## 9. Decidido (ver arriba)

Las cuatro preguntas se contestaron el 12/12: peso propio del espesor, vigas de acople como opción, losa nervurada con
opciones y capiteles con la forma de su columna.

Datos que se agregan al borrador del punto 3:

```ts
losaTramos?: { desde: number; tipo: 'maciza' | 'sinVigas' | 'nervurada' | 'colaborante'; espesor: number;
               nervurada?: { direccion: 'x' | 'y' | 'dos'; h: number; capa: number; b: number; s: number;
                             relleno: 'eps' | 'ceramico' | 'vacio' } }[];
calculo?: { ...; acoplarVigas?: boolean };          // vigas de acople en el J (CIRSOC)
capiteles?: { id: string; columna: string; alto: number; vuelo: number; ... }[];   // la forma la da la columna
abacos?: { id: string; columna: string; forma: 'columna' | 'rectangular'; a: number; b: number; espesor: number; ... }[];
```
