# Leeza SOHO (Zaha Hadid Architects, Pekín, 2019): relevamiento

Base para armar el ejemplo de la Leeza SOHO en la app, con el mismo procedimiento que el núcleo del Gherkin
(`docs/gherkin-nucleo/`). **Etapa 1: todavía no se tocó la app.** Primero se junta, se mide y se revisa con el usuario.

## Fuentes

- **Láminas de ZHA** (publicadas con el proyecto, pasadas por el usuario el 28/11): cortes A-A y B-B con la tabla de
  niveles y escala gráfica; planta de sitio y de PB con escala; plantas de detalle de PB, del 2º (+4,10) y del 10º
  (+37,70); diagramas de masa, losas, columnas, estructura y fachada explotada. **No se suben al repositorio** (son de
  ZHA): acá quedan solo las medidas y los dibujos propios hechos con ellas.
- **Públicas:** [Wikipedia](https://en.wikipedia.org/wiki/Leeza_SOHO), [Bollinger + Grohmann](https://www.bollinger-grohmann.com/en.projects.leeza-soho.html)
  (ingeniería estructural, con la Academia China de Investigación de la Construcción), [Architectural Record](https://www.architecturalrecord.com/articles/14408-leeza-soho-tower-by-zaha-hadid-architects),
  [Dezeen](https://www.dezeen.com/2019/11/20/leeza-soho-zaha-hadid-architects-skyscraper-beijing/),
  [constructsteel](https://constructsteel.org/steel-projects/case-study-leeza-soho/), [World Construction Network](https://www.worldconstructionnetwork.com/projects/leeza-soho-mixed-use-tower-beijing/),
  y en chino: [土木在线 (sismo)](https://bbs.co188.com/thread-9281976-1-1.html), [建筑技艺 (consultor estructural)](http://www.atd.com.cn/Print.aspx?id=7016),
  [双圆监理 (supervisión de obra)](http://www.syjl.com/news/312?cid=9), [知乎](https://zhuanlan.zhihu.com/p/94161469).
  Ninguna fuente pública da medidas de la planta, diámetros de columnas ni espesores: salen de las láminas.

## Lo que dicen las fuentes

- **Altura:** piel hasta +199,97 / +199,99 m, techo del 46º (sala de máquinas) +190,50 m, helipuerto +207,00 m. Altura
  estructural 191,5 m (fuente china). 45 pisos sobre PB y 4 subsuelos (B4 a −19,30 m).
- **Partido:** un cilindro elíptico partido al medio por un atrio de unos 194 m (el más alto del mundo). El corte sigue
  el túnel de servicio del subte que cruza el terreno, y el atrio **gira unos 45°** de abajo arriba para alinear los pisos
  altos con la calle Lize.
- **Estructura:** dos medias torres antisimétricas; cada una es un **núcleo de hormigón armado** («dos ojos» o
  «dos carozos») más un **pórtico curvo de un solo lado** con **columnas de tubo de acero relleno de hormigón,
  inclinadas** (siguen la panza de la torre). Una sola media torre no es estable (vuelco y torsión por el voladizo):
  trabajan juntas gracias a **4 anillos-cinturón de acero** (腰桁架) y puentes de 9 a 38 m de luz sobre el atrio, en los
  pisos de refugio e instalaciones **13, 24, 35 y 45**. Losas compuestas (chapa colaborante y hormigón). La torre supera
  los 150 m que el código chino admite para pórtico de tubos rellenos + núcleo: se aprobó como «superalta» con revisión
  especial. Acero estructural: 18 000 a 24 000 t según la fuente.
- **Columnas:** según la supervisión de obra, el pórtico exterior tiene **34 columnas de B2 al 14º**; hay además
  «columnas del atrio» con curvatura 3D (diagrama de columnas de ZHA).

## Cómo se midió

1. **Cortes:** cada triángulo de nivel de la tabla se detectó y se ajustó con su cota: 5,92 px/m, los 52 niveles con
   menos de 0,4 px de error (≈ 7 cm). En cada piso se midió el ancho exterior de la piel a 1,5 m sobre la losa.
2. **Plantas:** la de sitio tiene escala (6,889 px/m). La de detalle de PB se registró sobre ella por coincidencia de
   dibujo (49 puntos, giro 0,08°): 9,36 px/m. Las del 2º y del 10º se registraron sobre la de PB **usando solo los muros
   negros de los núcleos**: calzan enteros, así que los núcleos son iguales y verticales al menos hasta el 10º.
3. **Columnas:** círculos grises llenos, detectados y llevados al mismo marco (metros, origen en el eje de la torre); a
   cada anillo se le ajustó una elipse descartando lo que no cae en ella.

## Lo medido (etapa 1)

![anillos y perfil](progreso_1_anillos_y_perfil.png)

**Perfil (la «panza»):** ancho exterior de la piel. El largo/corto se mantiene en 1,24–1,30.

| z (m) | eje largo (B-B) | eje corto (A-A) |
|---|---|---|
| 17,2 | 75,3 | 58,1 |
| 41,8 | 80,4 | 63,9 |
| 67,4 | 83,6 | 67,1 |
| 92,0 a 105,9 | **84,8** (el más ancho) | **68,5** |
| 130,5 | 83,1 | 66,9 |
| 156,1 | 79,7 | 63,6 |
| 180,7 | 74,0 | 58,7 |
| 195,0 | 70,1 | 54,8 |

Debajo del 4º la piel se mete hacia adentro (la base angosta: la exigencia del acceso de bomberos, según ZHA); los
cortes ahí se mezclan con el basamento y no se midieron.

**Anillo de columnas:**

| Planta | columnas en el anillo | elipse (ejes) | diámetro dibujado |
|---|---|---|---|
| PB (+0,00) | 32 | 48,9 × 61,2 m | 1,48 m |
| 2º (+4,10) | 26 | 48,2 × 64,5 m | 1,43 m |
| 10º (+37,70) | 26 (+ 8 fuera del anillo = **34**) | 57,5 × 72,7 m | 1,25 m |

- De PB al 2º el anillo casi no cambia; del 2º al 10º se abre unos 9 m en cada eje: **las columnas se inclinan hacia
  afuera** siguiendo la panza (unos 3 m adentro de la piel en el 10º).
- En el 10º hay 34 columnas, como dice la supervisión de obra (26 en la elipse y 8 en las puntas del atrio).
- Orientación del eje largo en la lámina: unos 38,5° (igual en el 2º y el 10º). El eje largo de la planta es el del
  corte B-B.
- PB tiene detecciones de más (círculos que no son columnas): el anillo de PB es el menos seguro.

**Núcleos:** dos «ojos» iguales de **29,5 × 15,75 m**, con muros de **~0,55 m** (medido en el 10º), con **simetría
central**: centros en ±(9,66; 17,09) m, a 19,6 m del eje. Iguales en PB, 2º y 10º.

Datos: `relevamiento.json` (niveles, perfil piso por piso, cada columna de cada anillo, centros de los núcleos).

## Decidido con el usuario (28/11)

- **Altura del ejemplo:** 191 m (la estructural; la piel sigue hasta 199,99 m y el helipuerto a 207 m, sin cálculo).
- **Núcleos:** muros de 0,55 m de PB al techo, verticales.
- **Cinturones:** en los pisos dobles de refugio e instalaciones 13–14, 24–25, 35–36 y 45–46.
- **Láminas:** no se suben al repositorio.
- **Atrio:** por ahora no hay plantas de más arriba; se mide cuando aparezcan.

## Orientación: las dos opciones

![orientación](progreso_2_orientacion.png)

- **Opción A, como en la lámina:** el eje largo queda girado 51,5° respecto de x (medido en PB, 2º y 10º, con ±1°). Los
  dos vientos de la app le pegan en diagonal, como al edificio real si el viento viene de los ejes de la lámina.
- **Opción B, alineada con la app:** el eje largo sobre x. El viento A ve el lado largo (84,8 m en la panza) y el B el
  corto (68,5 m): son los dos casos extremos y se leen directo en las planillas (B = 84,8, L = 68,5).
- Es la misma torre girada; para decidir conviene verlas las dos armadas. Con la opción A el ancho que ve cada viento
  sale de la proyección de la elipse: en la panza, 75,2 m para el viento A (el ancho en x) y 78,9 m para el B (en y), casi lo mismo para los dos.

## Columnas del pórtico: tamaño recomendado

El diámetro dibujado (1,48 m en PB, 1,25 m en el 10º) incluye el revestimiento contra fuego y la terminación; el tubo de
acero es más chico. Estimación por gravedad (cada columna lleva su parte de los 45 pisos):

- Área de losas ≈ 156 000 m² (elipse de cada piso menos 15 % de atrio y huecos), D = 0,60 t/m² (losa compuesta,
  contrapiso, cielorraso, instalaciones, vigas y fachada), L = 0,25 t/m² (oficinas, CIRSOC 101), la mitad al pórtico y
  34 columnas: **≈ 1 950 t de servicio y ≈ 2 570 t mayoradas (1,2 D + 1,6 L) por columna en la base**.
- Capacidad de un tubo relleno (CIRSOC 301 cap. I: Pno = Fy·As + 0,95·f'c·Ac, φ = 0,75; acero de 345 MPa y hormigón de
  50 MPa, 4,1 m entre losas): Ø 800 × 25 da 1,2 veces esa carga, **Ø 900 × 30 da 1,6**, Ø 1000 × 30 da 1,9 y
  Ø 1200 × 35 da 2,7.
- **Recomendado:** Ø 900 × 30 mm de B2 al 13º (deja margen para el viento, el sismo y la inclinación), Ø 800 × 25 del 14º
  al 24º, Ø 700 × 20 del 25º al 35º y Ø 600 × 20 arriba (la carga baja con los pisos que quedan encima). Coincide con lo
  dibujado si el revestimiento es de unos 25 cm por lado.

## Las 8 columnas fuera del anillo (en el 10º)

En la figura de arriba van en verde y numeradas (en la opción A, igual que en la lámina):

- **1, 2, 7 y 8:** poligonales (no redondas), en la punta del anillo, justo donde la piel se dobla hacia el atrio.
- **3 y 6:** en el borde del atrio, en la curva de la «S», cerca del centro.
- **4 y 5:** redondas y sueltas dentro del piso, entre el anillo y el atrio.

**Confirmado (28/11):** 1, 2, 3, 6, 7 y 8 son las **columnas del atrio** del diagrama de ZHA (curvatura 3D, siguen el
giro del atrio); 4 y 5 son columnas secundarias del piso.

Del 2º al 10º, las columnas del atrio de las puntas se separan (el arco que dejan pasa de unos 26° a 42°) y las dos del
centro se alejan del eje de 4,6 a 12,6 m: **la grieta se abre hacia arriba**, como se ve en el corte B-B. No es un giro
rígido; para medir el giro de 45° del atrio hacen falta plantas de más arriba.

## Núcleos: primer trazado de los muros

![núcleo](progreso_3_nucleo.png)

Sobre la planta del 10º, en los ejes del núcleo (u a lo largo, t a lo ancho; el centro en (9,65; 17,09) m y el eje u a
163° de x en la lámina; el otro núcleo es el mismo girado 180°). Primera pasada automática: esqueleto de los muros negros
y tramos rectos (los arcos quedan como poligonales). Espesores medios por grupo:

| Grupo | Qué es | Espesor |
|---|---|---|
| A1 | arco exterior del banco de ascensores (machones entre aberturas) | 0,65 m |
| A2 | arco interior del banco (el pasillo) | 0,44 m |
| A3 | tabiques radiales del banco | 0,54 m |
| C | arco inferior (abierto en el medio: la entrada al núcleo) | 0,62 m |
| D | muro transversal (t ≈ −3,8 m) | 0,49 m |
| E | muros interiores de escaleras y plenos | 0,35 m |
| P | puntas | 0,44 m |

Los «0,55 m» de antes eran el promedio: los muros exteriores andan en 0,6–0,65 m y los interiores en 0,35–0,5 m.
Algunos tramos quedaron en el grupo equivocado (los del arco inferior cerca de las puntas salieron como «D», y un machón
de arriba a la derecha como «A2»): se corrigen al revisarlo. Datos: `relevamiento.json` → `nucleo_trazado`.

## Núcleo cerrado (corrección del usuario, 28/11)

Sin caladuras: todos los muros cerrados, como en el dibujo del usuario sobre el trazado (el arco exterior del banco
corrido, el arco inferior entero, el muro transversal de punta a punta y un muro corto más en u = 1,9 m). Cada «ojo» va
a la app como **una pieza especial** (un perfil: el contorno exterior de los muros y sus 11 celdas como huecos), con los
espesores de cada grupo: 82 m² de muro por núcleo. Ejes y contorno en `nucleo_cerrado.json`.

## Primer modelo en la app (para ver el 3D; todavía no está en el menú de ejemplos)

`src/engine/ejemploLeeza.ts` (`ejemploLeeza('lamina')` u `ejemploLeeza('alineada')`), con los datos de
`src/engine/datosLeeza.ts`:

- 46 niveles sobre PB (F1 a F46, techo a +190,50) y 4 subsuelos, con la piel medida (por debajo de 17 m la base se mete:
  supuesto).
- Cada losa es la elipse 0,3 m adentro de la piel, menos el atrio, que la parte en **dos mitades separadas** (de piel a
  piel). El vacío del piso es una **franja recta**: en el 10º, las dos líneas de vidrio pegadas a los núcleos son
  paralelas y están a 18,2 m (medido en la planta), y por ellas pasan las columnas del atrio (1-3-7 de un lado y 2-6-8
  del otro, a ±9,5 m de la línea del centro). Las «alas» curvas rayadas de la planta son el vidrio del atrio que gira
  (de otros pisos, visto desde arriba): no son losa de este piso. Ancho: 10 m en el 2º y 19 m en el 10º (medidos), 19 m
  hasta los 150 m y 13 m arriba (supuesto). Dirección: 131,7° en el 2º y 136,6° en el 10º (medidas) y de ahí gira hasta
  45° en el techo (supuesto). **En todos los pisos la losa conserva un pasillo de 3,0 m alrededor de cada núcleo**
  (observación del usuario; medido en el 10º sobre la línea que marcó: mediana 2,96 m, de 2,6 a 3,3 m): la losa es la
  elipse menos la franja, más el pasillo de cada núcleo, recortada a la piel. Así, donde el atrio gira y pasaría junto
  al núcleo, el borde del vacío se dobla alrededor del pasillo. Para que la losa sea un solo contorno, las dos mitades
  se unen con una costura de ancho cero en una punta, sobre la piel (no agrega área ni se ve: la tapa la fachada).
- **Lóbulos del atrio** (curvas que marcó el usuario en el 10º): en cada mitad, entre sus dos columnas del atrio (2 → 6
  de un lado y 3 → 7 del otro, simétricas respecto del centro), el borde de la losa se mete en curva más allá de la
  franja: de 8,6 a 24,6 m a lo largo del atrio y hasta 4,3 m hacia adentro (medido sobre las curvas). En los otros pisos
  se toman en proporción (a lo largo, respecto de dónde llega la franja a la piel; hacia adentro, respecto del ancho de
  la franja) y giran con el atrio: en la planta del 10º, el abanico rayado son esos bordes de los pisos de abajo.
  **La curva se pronuncia más a medida que baja la torre** (observación del usuario; medido sobre las cinco líneas de
  colores que marcó en la planta del 10º, una por cada piso de abajo que se ve por el vacío, 28/11):

  | Línea | medio ancho de la franja | punta del lóbulo | lóbulo (punta − borde) |
  |---|---|---|---|
  | cian | 7,41 m | 12,8 m | 5,4 m |
  | azul claro | 6,74 m | 12,4 m | 5,6 m |
  | azul | 6,10 m | 12,0 m | 5,9 m |
  | violeta | 5,42 m | 11,6 m | 6,2 m |
  | amarillo | 4,76 m | 11,3 m | 6,6 m |

  (La roja contornea todo el abanico: no es un piso.) La franja se angosta unos 0,66 m por piso hacia abajo, lo mismo
  que dan las columnas del atrio entre el 2º y el 10º (0,61 por piso): el ancho de la franja ya estaba bien. Lo que
  cambia es el lóbulo: su punta casi no se mueve, así que se mete unos 0,3 m más por piso hacia abajo. **Ley:** debajo
  del 10º, lóbulo = 4,3 m + 0,073 m por metro que se baja (6,7 m en el 2º); arriba del 10º, en proporción al ancho de la
  franja (supuesto). Comparado sobre la planta, los lóbulos del modelo para el 3º al 9º quedan anidados como las líneas
  del usuario (con el quiebre de arriba y el encuentro en la columna 6); las dos líneas más adentro (amarilla y roja)
  van un poco más allá que el 3º del modelo.
- **Qué tapa el 10º.** Desde el 10º, de cada piso de abajo se ve solo lo que asoma por el vacío: los lóbulos y los bordes
  rectos de la franja (unos 130 a 150 m de borde por piso); el anillo junto a la piel y el pasillo de los núcleos quedan
  debajo de la losa del 10º (170 a 220 m). Las líneas de colores solo informan sobre la parte que asoma.
- **Borde de los pisos 2º a 10º, trazado píxel por píxel (28/11).** Cada color es un piso entero: naranja 2º, amarilla
  3º, violeta 4º, azul 5º, celeste 6º, cian 7º; la roja de afuera es el borde del 10º (la de adentro, que acompaña a la
  naranja, cierra el contorno y no es un piso). La asignación sale del medio ancho de la franja (4,27 · 4,77 · 5,40 ·
  6,07 · 6,83 · 7,53 m, escalones de unos 0,66 m hasta los 9,5 m del 10º); el 8º y el 9º no están marcados y van
  interpolados entre el 7º y el 10º. Cómo se midió:
  - El dibujo calza sobre la planta del 10º con un error de 0,1 px (registro afinado por correlación).
  - Cada trazo se adelgazó a su eje (1 px) y se siguió como polilínea ordenada (en las puntas hay quiebres en V que
    vuelven sobre el mismo ángulo, así que una medida en polar no alcanza).
  - Las dos mitades del dibujo son simétricas respecto de un punto corrido unos 0,3 m del centro de la torre, parejo en
    todos los colores: es el pulso (el trazo cae siempre un poco hacia el mismo lado de la línea impresa). Se corrige
    y se promedian las dos mitades giradas 180°; la diferencia que queda entre ellas es de unos 0,45 m (rms).
  - **Suavizado (29/11).** Entre pisos, cada punto del borde (a igual fracción de su largo; el lóbulo, a cada lado del
    quiebre en V, que en todos los pisos cae a unos 5,6 m de la punta) sigue un polinomio de 2º grado en el número de
    piso, con más peso en el 10º. Los escalones quedan parejos y el 8º y el 9º salen del mismo ajuste. Desvío respecto
    de los trazos: 0,11 a 0,38 m rms por piso (el de 1er grado daba hasta 0,68; el de 3er grado ya copia el temblor).
    A lo largo de cada borde se compararon tres aproximaciones con 10 cm de tolerancia:

    | curva | desvío máx | tramos por borde | mayor salto de curvatura |
    |---|---|---|---|
    | arcos de círculo | 0,09 m | 4,6 | 1,27 1/m |
    | Bézier cúbicas encadenadas | 0,09 m | 5,1 | 0,17 1/m |
    | spline cúbica suavizada | 0,25 m | 2,5 | 0,035 1/m |

    Los arcos dejan saltos de curvatura en cada empalme (se ven como quiebres); las Bézier, menos; la spline es la más
    pareja. Quedó la spline con 6 cm (desvío medio 0,12 m, máximo 0,20 m; salto de curvatura máximo 0,09 1/m), con el
    quiebre en V como esquina, simplificada a 1 cm.

    ![arcos, Bézier y spline sobre el lóbulo del 5º, con el peine de curvatura](progreso_11_curvas.png)
  - Lo que no se ve: el cian, junto al pasillo del núcleo, queda tapado por los trazos vecinos (las seis líneas se
    juntan en menos de 1 m) en 14,8 m; va con la forma del celeste, corrida para empalmar. En la roja se sacan los
    lazos con que se marcaron las columnas de la punta.
  - Cada piso de abajo sobresale del de arriba: su vacío se recorta al del piso de arriba; así el empalme entre el fin
    del lóbulo y el borde recto (junto a las columnas del centro) queda debajo del borde del 10º, como en la planta.
  - Datos: `ATRIO_BORDES` en `src/engine/datosLeeza.ts`. El 1º se toma como el 2º.
- **Las puntas.** En la planta, entre las dos columnas de cada punta hay un abanico de líneas paralelas a la piel,
  separadas unos 0,6 m: es lo que crece la piel de un piso al otro (la panza), o sea, el borde de cada piso de abajo
  contra su propia fachada. El vacío llega a la piel en todos los pisos. En la punta del borde recto las líneas
  convergen hacia la punta del 10º: los bordes rectos de abajo se prolongan hacia ella; en la punta del lóbulo, después
  del quiebre en V, siguen derechos hasta su piel.
- **Del 11º para arriba** (no hay plantas): el borde del 10º girado con el atrio y estirado con el ancho de la franja y la
  piel, así no hay salto entre el 10º y el 11º.
- **Columnas del anillo.** El anillo real no es una elipse justa: comparado con la planta, el modelo tenía columnas hasta
  0,64 m corridas en el 10º (más afuera cerca del eje corto). Se cargó la corrección radial de cada columna medida en el
  2º y en el 10º (`AJUSTE_COLUMNAS`), interpolada en altura: ahora quedan a menos de 0,1 m de la planta. Los núcleos ya
  coincidían con la planta.
- **Columnas del atrio (29/11).** Las 8 de fuera del anillo, medidas en el 2º y en el 10º (simétricas respecto del
  centro con 1 cm de diferencia): A1, A2, A7 y A8 en las puntas, A3 y A6 junto al centro (donde terminan los lóbulos),
  A4 y A5 secundarias. Hasta el 2º, verticales; del 2º al 10º, inclinadas en línea recta entre las dos medidas (las del
  centro se alejan del eje de 4,6 a 12,6 m: la grieta se abre); del 10º para arriba giran y se estiran con el atrio,
  igual que su borde (supuesto: no hay plantas). Un tramo vertical por piso, como las del anillo; Ø como las del anillo,
  solo peso. En todos los pisos caen sobre la losa, a 0,1–1,5 m del borde del atrio (prueba en `ejemploLeeza.test.ts`).
  Las secundarias, si siguieran solo la panza, quedaban en el vacío desde el 19º porque el atrio gira: por eso también
  giran con él. En los dos tramos de más arriba (172,5–180,7 m) el atrio gira hasta el anillo y A1/A8 alcanzan a las
  columnas 7 y 20 del anillo: ahí esas dos del anillo no van y la carga la toma la del atrio.

  ![pisos de abajo en el 3D](progreso_10_pisos_bajos_3d.png)

- Los dos núcleos cerrados, del fondo al techo, una pieza por viento cada uno.
- Las 26 columnas del pórtico como tubos rellenos (Ø 900 a 600 mm), un tramo vertical por piso sobre la elipse del anillo
  (siguen la panza en escalones de un piso); las que caen en el atrio de un piso no van en ese piso. Solo peso.
- **Faltan:** los cuatro anillos-cinturón y los puentes, y el viento de Pekín (supuesto V = 38 m/s).
- Con el método CIRSOC se calcula sin errores y nada queda en «no verifica» (pruebas en `ejemploLeeza.test.ts`).

**Orientación elegida: la de la lámina (opción A).** Primera versión (con la tira de 0,3 m, descartada):

![3D opción A, primera versión](progreso_4_3d_opcion_A.png)

Segunda versión, con las dos mitades separadas (transparente, desde arriba, corte en el 10º visto desde arriba, de los
dos lados donde abre la grieta y render):

![3D atrio v2](progreso_6_3d_atrio_v2.png)

Cortes en planta vistos desde arriba en el 10º, el 25º y el 42º: el atrio gira, y en el 25º y el 42º su borde se dobla
alrededor del pasillo de cada núcleo.

![cortes en altura](progreso_7_cortes_en_altura.png)

Con los lóbulos (transparente, cortes en el 10º, 25º y 42º, de costado y render):

![3D con lóbulos](progreso_8_3d_lobulos.png)

Con la curva que se pronuncia al bajar (en el corte del 10º se ven por el vacío los lóbulos de los pisos de abajo):

![lóbulos por piso](progreso_9_lobulos_por_piso.png)

## Para revisar con el usuario

1. ~~Elegir la orientación~~: la de la lámina (28/11).
2. Revisar el trazado del núcleo: tramos que falten o sobren, grupos mal asignados y qué aberturas son reales (las del
   arco exterior del banco y la entrada del arco inferior).
3. Si aparecen plantas de más arriba, medir el giro del atrio piso por piso.
