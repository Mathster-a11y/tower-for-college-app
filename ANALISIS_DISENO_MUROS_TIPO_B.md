# Análisis: «Diseño de Muro Tipo B» (red de ejes con uniones limpias y extensiones)

*29/11/2026 · rama `claude/ejemplos-cirsoc` · documento previo a programar: no se cambió código de la app para esto.*

*Las figuras están en `docs/analisis_muros_tipo_b/`. Las de «hoy» (2, 3 izquierda y 9) salen del motor y de la app reales; las del Tipo B (3 derecha, 4 a 7) son un prototipo geométrico del solucionador propuesto, hecho solo para dibujarlas (`tools/figuras_muros_tipo_b.ts`; se regeneran con `npx vite-node tools/figuras_muros_tipo_b.ts`). Al final hay una lista de figuras con su origen.*

---

## 0. Resumen en diez líneas

1. **La app no es nativa de Android.** Es una app web (Vite + TypeScript, PWA con `public/manifest.webmanifest`) que en
   Android corre en el navegador o instalada como PWA. Kotlin, Java, el NDK y Clipper2 en C++ no aplican tal cual: el
   equivalente es una biblioteca JS/TS o WebAssembly. Si existe (o se planea) otra app nativa, hay que decirlo (pregunta P1).
2. **Buena parte del Tipo B ya existe** en el Tipo A actual (`src/engine/juntas.ts`, `seccionPieza.ts`, `poligonos.ts`):
   ejes y líneas de referencia «a la ArchiCAD» (`refLado`), juntas L/T/X detectadas solas, prioridad de quién pasa
   (la del molde de la hoja J: pasa el ala y se corta el alma; si no, el más grueso), cortes oblicuos con cualquier ángulo,
   y unión booleana 2D (biblioteca `polygon-clipping`, MIT) para no contar dos veces lo que se pisa.
3. **Lo que de verdad falta** es poco y concreto: (a) **nudos de tres o más muros** (hoy las juntas son de a pares);
   (b) **topología persistente** (hoy dos muros están unidos solo si sus puntas coinciden a menos de 2 cm: mover uno
   rompe la unión); (c) **extensiones con nombre** (`ext_inicio`, `ext_fin`) que alarguen sin perder el nudo;
   (d) un **límite de inglete** para ángulos agudos.
4. **Recomendación:** el Tipo B como **capa de autor** (un grafo de nudos y aristas guardado en el proyecto) que **se
   compila a los muros de siempre**. El motor de cálculo, la hoja J, el Excel, el FEM y las exportaciones no cambian de
   entrada: siguen leyendo `Muro[]`. Lo nuevo es un *solucionador de nudos* que da la huella limpia de cada arista.
5. **No conviene** un tipo de muro nuevo dentro del motor: hay 72 usos de `m.dir === 'X'/'Y'` en 19 archivos y
   `rectangulos()` se usa en 23. Reescribir todo eso es el riesgo más grande del proyecto y no mejora el cálculo.
6. Para el cálculo, la topología del grafo **no entra a ninguna matriz de rigidez**: nuestro FEM es pseudo-3D (cada pieza
   es una ménsula con su A, J, Jt y baricentro; las losas son diafragmas rígidos). Lo que importa es que la **sección de
   cada pieza** sea la del polígono limpio. Las extensiones cambian J (mucho: crece con L³) y corren el baricentro.
7. Clipper2 hace *offset* con un solo ancho por llamada: con espesores distintos por arista no alcanza solo. Hace falta el
   algoritmo de nudo clásico (aristas ordenadas por ángulo, cara izquierda de una contra cara derecha de la siguiente) y
   dejar la unión booleana para el final: área, J y cómputo sin dobles.
8. **Rendimiento:** unos pocos cientos de muros por planta es trivial (milisegundos), *si* se resuelve una vez por planta
   distinta y se guarda. Esta semana un recálculo de losas en cada cambio congelaba la torre de 34 pisos (2,6 s): el
   solucionador tiene que ir con memoria por firma de planta y, si crece, al worker de cálculo (`calculoFondo.ts`).
9. **App y Excel tienen que dar lo mismo:** la hoja J de la cátedra solo recibe moldes de rectángulos (alma y alas). Un
   muro extendido o un nudo de tres muros se tiene que traducir a ese molde igual que hoy, o ir como «elemento especial».
10. Antes de programar necesito las respuestas de la sección 8 (las marcadas ★ son las que cambian el camino).

---

## 1. Qué hay hoy (el «Tipo A», leído del código)

| Pieza del sistema | Dónde | Qué hace |
|---|---|---|
| Muro | `src/engine/modelo.ts` (`Muro`) | Rectángulo con **centro** (x, y), `largo`, `espesor` y `dir` `'X'`/`'Y'`. Oblicuos y curvos: `tipo: 'perfil'` (contorno con rectas, arcos y Bézier). También hay tubos rectangulares y circulares. Espesor por tramos de altura (`espesores`), `zDesde`/`zHasta` |
| Línea de referencia | `refLado` en `Muro`, `ejeDeMuro()` y `conEspesor()` en `juntas.ts` | El muro se dibuja por su eje o por una cara; si cambia el espesor, esa cara queda quieta (como ArchiCAD) |
| Juntas | `detectarJuntas()` en `juntas.ts` | Encuentra L (puntas que coinciden), T (punta sobre el eje del otro) y X (ejes que se cruzan), **de a pares**, con 2 cm de tolerancia. Entre muros paralelos no hay junta |
| Quién pasa | `quienPasa()` | Prioridad fija del molde de la hoja J: pasa el muro perpendicular al viento (ala) y se corta el paralelo (alma); en otro ángulo, el más grueso. Se puede elegir a mano por junta (`p.juntas`: inglete, pasa A o pasa B) |
| Huella limpia | `huellasLimpias()` | Recorta cada muro contra la cara del otro (corte oblicuo); la X parte en dos al que no pasa |
| Sección real | `seccionPieza.ts` + `poligonos.ts` (`polygon-clipping`) | Unión booleana de las huellas de la pieza: área, baricentro, Jx y Jy sin contar dos veces lo superpuesto |
| Herramientas | `src/ui/colocar.ts` | Camino (rectas, arcos, Bézier → muro curvo con justificación), Alargar/recortar, Esquina, Partir, Unir, Desfase |
| Cálculo | `mapping.ts` (hoja J), `calculoProyecto.ts`, FEM pseudo-3D (`fem*.ts`), rototraslación, CIRSOC 201 | Todos leen `Muro[]` y, para el J, `Jreal()` (sección limpia) o el molde de la hoja J |


![Captura de la app: núcleo T1 de la torre de 34 pisos](docs/analisis_muros_tipo_b/fig9_app_nucleo_T1.png)

*Figura 9 · Captura de la app (Diseño → planta, torre de 34 pisos, núcleo T1). Las alas en x (verde y verde azulado: ala superior e inferior) pasan de punta a punta y las almas en y (amarillo) se cortan contra sus caras: es la regla de la hoja J que la app ya aplica en cada unión.*

![Uniones L, T y X resueltas por juntas.ts](docs/analisis_muros_tipo_b/fig2_uniones_hoy.png)

*Figura 2 · Las tres uniones que `juntas.ts` resuelve hoy, dibujadas con el motor real (`detectarJuntas` + `huellasLimpias`). Ejes en línea de trazos.*

**Conclusión:** el Tipo A ya es un sistema de líneas de referencia con prioridades, como ArchiCAD, salvo en tres cosas:
la topología es implícita (por coincidencia geométrica), las juntas son de a dos y el largo es un solo número (alargar
mueve la punta).

### Cómo se comporta hoy una «extensión»

Alargar con la herramienta Alargar el alma de una L un metro más allá del ala corre la punta: deja de coincidir con la
punta del ala, `detectarJuntas` ve ahora que la punta del ala cae sobre el eje del alma y arma una **T**, y el ala se corta
contra la cara del alma. **La geometría resultante es la del contrafuerte que pide el Tipo B.** Lo que se pierde:

- el **nudo como tal**: la junta pasó de L a T y una elección hecha a mano para esa L (`p.juntas`) se pierde;
- el **ancho de la junta en el dato**: queda `largo` + nuevo centro, no «6 m de eje + 1 m de extensión»;
- si el ala estaba pegada por su punta y el usuario después mueve el alma, la unión se rompe en silencio.

![Tres maneras de alargar un muro en una esquina](docs/analisis_muros_tipo_b/fig5_extension.png)

*Figura 5 · Izquierda: la L de partida. Centro: lo que propone el Tipo B, `ext_inicio = 1 m` (el nudo no se mueve y el otro muro se corta contra la cara del que sigue; hoy se llega a la misma geometría con «Alargar», pero la L pasa a ser una T y se pierde el nudo). Derecha: lo que hay que evitar, estirar la punta compartida como en Revit, que arrastra al vecino.*

---

## 2. Investigación: cómo lo resuelve la industria

### Revit (Location Line + Wall Joins)
- El muro es una curva de ubicación con un espesor; las uniones se resuelven solas (a tope, inglete, a escuadra) y se
  editan con *Allow/Disallow Join*.
- Problema que menciona el pedido, y que es real: al estirar un muro unido se arrastra el extremo compartido y con él
  los vecinos, salvo que se bloquee la unión. **Lección:** separar «dónde está el nudo» de «hasta dónde llega el
  hormigón». Eso es exactamente `ext_inicio`/`ext_fin`.

### Archicad (Reference Line + prioridad de intersección)
- La línea de referencia está separada del cuerpo (eje, cara exterior, cara interior o «centro del núcleo»).
- Las uniones salen de la **prioridad de intersección del material** (el más prioritario corta al otro) y, con
  prioridades iguales, del *Junction Order* del muro; si nada decide, manda el que se dibujó primero.
- **Lección:** necesitamos una regla de prioridad explícita y estable. La nuestra ya existe y es mejor para el cálculo
  que la de material: la del molde de la hoja J (el ala pasa, el alma se corta), con elección a mano por junta.

### IFC (`IfcRelConnectsPathElements`) y FreeCAD/IfcOpenShell
- IFC separa la conexión de la geometría: cada relación dice en qué lugar de cada muro se conecta
  (`ATSTART`, `ATEND`, `ATPATH`); una L es «AtStart/AtEnd con AtStart» y una T es «AtPath con AtStart». Tiene listas de
  prioridad por capa.
- **Lección:** nuestro grafo se puede exportar a IFC más adelante sin perder información si guardamos la conexión
  como dato (nudo y extremo), no solo como coincidencia de puntas.

### Bibliotecas de polígonos para la web
| Biblioteca | Licencia | Booleanas | Offset | Notas |
|---|---|---|---|---|
| `polygon-clipping` (la que ya usamos) | MIT | sí | no | Probada en la app (sección real); en JS puro |
| `clipper2-ts` | BSL-1.0 | sí | sí (`inflatePaths`, uniones miter/round/square, límite de inglete) | Port TypeScript de Clipper2 |
| `clipper2-wasm` | BSL-1.0 | sí | sí | WebAssembly: más rápido, carga un `.wasm` aparte |
| `clipper2-js` | BSL-1.0 | sí | sí | Port de la versión C#, poco usado |

**Límite importante del offset:** Clipper2 desplaza un camino con **un solo ancho** por llamada. Con espesores distintos
por arista habría que desplazar cada arista por su cuenta y unir, y eso tiene dos problemas: en una L con extremos «a
tope» queda una muesca en la esquina de afuera (hay que prolongar e/2 cada punta), y la unión pierde **a qué muro
pertenece cada pedazo**, que la hoja J necesita (alma o ala). Por eso el offset no puede ser el núcleo del Tipo B.

![Unión de offsets frente al solucionador de nudos](docs/analisis_muros_tipo_b/fig6_offset.png)

*Figura 6 · Izquierda: cada eje desplazado «a tope» con su propio espesor y unido. Queda una muesca en la esquina de afuera y un pedazo común sin dueño. Derecha: el solucionador de nudos cierra la esquina y asigna cada pedazo a un muro.*

### El algoritmo de nudo (el que recomiendo)
Es el que usan los editores de planta basados en grafos:

1. En cada nudo se ordenan las aristas que llegan por el ángulo de salida.
2. Para cada par de aristas consecutivas (i, i+1) se cortan la **cara izquierda de i** con la **cara derecha de i+1**,
   cada una a su espesor (y corridas si la línea de referencia es una cara). Ese punto es la esquina limpia entre las dos.
3. La punta de cada arista en el nudo es el segmento entre su esquina izquierda y su esquina derecha. Con aristas de
   espesores distintos, el más delgado llega solo hasta las caras del más grueso: es el «cierre limpio» que pide el pedido.
4. **Polígono del nudo:** las esquinas forman un polígono central. Se le asigna a la arista de mayor prioridad (la que
   «pasa»), así no se cuenta dos veces y la hoja J sabe a quién sumarlo.
5. **Límite de inglete:** si el ángulo entre dos aristas es muy agudo (≲ 15–20°), el corte de caras se va lejos. Si la
   esquina queda a más de k·e del nudo (k ≈ 2, como el *miter limit* de Clipper), se corta en bisel.
6. Una arista sola en un nudo (punta libre) termina en corte recto.
7. **Extensión:** con `ext > 0` en un extremo, esa arista se trata como si **pasara** el nudo: su cuerpo sigue derecho
   `ext` metros más allá del nudo y las otras aristas se cortan contra sus caras (como una T). El nudo no se mueve.
8. Al final, una **unión booleana** por pieza (`polygon-clipping`, como hoy) para área, baricentro y J sin dobles, y como
   control: si la suma de las huellas difiere de la unión en más de una tolerancia, el nudo quedó mal resuelto y se avisa.

![Solucionador de nudos con tres muros](docs/analisis_muros_tipo_b/fig4_algoritmo.png)

*Figura 4 · Pasos 1 a 4 con tres muros de 0,50, 0,20 y 0,30 m. Izquierda: caras prolongadas (punteadas) y esquinas c1 a c3. Derecha: el resultado, con el triángulo del nudo (verde) asignado a un solo muro.*

![Límite de inglete en un ángulo agudo](docs/analisis_muros_tipo_b/fig7_agudo.png)

*Figura 7 · Paso 5, ángulo agudo de 15° entre dos muros de 0,40 m. Sin límite, las caras de afuera se cortan a 1,53 m detrás del nudo. Con límite, se corta en bisel a un espesor del nudo y se avisa.*

---

## 3. Impacto en el cálculo estructural

### 3.1 Qué del grafo entra al cálculo y qué no
Nuestro modelo analítico **no es** un modelo de barras ni de cáscaras sobre los ejes: es el de la cátedra y el CIRSOC con
**piezas** (conjuntos de muros que trabajan juntos) como ménsulas, con losas que son diafragmas rígidos. Para cada pieza
entran el área, J en cada viento, el baricentro, Jt (Bredt, si es un núcleo cerrado) y el área de corte. Por eso:

- **El grafo no se arma como matriz de rigidez.** No hace falta que la topología sea inmutable para el cálculo; sí hace
  falta para *agrupar* las piezas (qué muros trabajan juntos) y para que la geometría no se rompa al editar.
- La **sección de la pieza es la unión de los polígonos limpios**. Ya es así hoy con `Jreal()` y `seccionReal()`.
- Si en el futuro se agrega un FEM de pórticos equivalentes (*wide column*) o de cáscaras, el grafo es justamente la
  malla de ejes que hace falta; ahí sí las extensiones agregan nudos fuera del grafo (puntas libres del contrafuerte).

### 3.2 El solapamiento en los nudos
Si cada muro se tomara como rectángulo entero de eje a eje, el cuadrado del nudo (e₁ × e₂) entraría dos veces.
Ejemplo: una L de dos muros de 6 m × 0,30 m: la superposición es 0,09 m² sobre 3,6 m² (2,5 % de área de más; el J del
conjunto también sale de más, poco en muros largos y mucho en piezas cortas). En una planta con muchos nudos y columnas
cortas el error se acumula en el **peso propio** y en el **cómputo de hormigón**. La app ya lo evita para el J;
el Tipo B tiene que garantizarlo también para el peso y el cómputo de materiales (polígono del nudo asignado a uno solo).

Con nudos de más de dos muros, la app de hoy ya cuenta cosas dos veces en la huella de cada muro, aunque la sección de la pieza (unión booleana) salga bien:

![Nudo de cuatro muros: hoy y con el Tipo B](docs/analisis_muros_tipo_b/fig3_nudo4.png)

*Figura 3 · Nudo de cuatro muros (A 0,50, B 0,20, C 0,30, D 0,20 m). Izquierda, con `juntas.ts` real: como las juntas son de a pares, A y C pasan los dos el nudo y B y D se cortan en la cara de C y no en la de A. La suma de huellas da 4,820 m² y la unión 4,720 m²: 0,100 m² (rayado) están contados dos veces en el peso y el cómputo por muro. Derecha, el solucionador de nudos: 4,720 m², sin dobles ni huecos.*

### 3.3 Las extensiones
- **J propio:** crece con el cubo del largo. Alargar 0,50 m un tabique de 6 m sube su J propio
  (6,5/6)³ − 1 ≈ **+27 %**. Es justamente por qué se pide.

![Crecimiento del J propio con la extensión](docs/analisis_muros_tipo_b/fig8_J.png)

*Figura 8 · J propio de un tabique de 6 m según la extensión: +27 % con 0,50 m, +59 % con 1 m y +137 % con 2 m (J = e·L³/12).*
- **Baricentro de la pieza:** se corre hacia la extensión (A_ext·d / A_total): cambia el centro de rigidez, la
  excentricidad y la rototraslación.
- **Ancho de ala efectivo (ojo):** si la extensión es un ala que sobresale del alma, el CIRSOC 201 (como el ACI 318,
  muros estructurales con alas) limita el ancho de ala que cuenta a la menor de la mitad de la distancia al alma
  siguiente y una fracción de la altura total del muro (25 % en el ACI). Hoy la app no lo aplica en ningún caso; con
  extensiones largas se vuelve importante. Hay que confirmar el artículo y la versión del CIRSOC 201 que se usa (P9).
- **Corte:** la extensión aporta al área de corte solo si es paralela al viento (alma).

### 3.4 Masas, centro de masa y cómputo
- El peso propio de los muros sale de área × altura × γ de cada polígono limpio, por **tramo de altura**: los muros tienen
  espesores distintos por tramo, así que el nudo se resuelve por cada combinación de espesores (pocas por torre).
- El centro de masa sale sobre todo de las losas; el aporte de los muros cambia poco, pero el cómputo de hormigón por
  muro tiene que sumar exactamente el total (es lo que se entrega).

### 3.5 La hoja J de la cátedra (App = Excel)
- La planilla original **no se toca** y solo recibe moldes: alma (h × b) y alas (bm, bn, b1…) como rectángulos.
- Hoy `mapping.ts` arma el molde con las huellas de cada muro y la regla de quién pasa. El Tipo B **tiene que entregar
  los mismos rectángulos que entregaría el Tipo A para la misma geometría**: si no, la app y el Excel dejan de coincidir.
- Una pieza con un nudo de tres muros con ángulos, o con extensiones que no entran en el molde, va como **elemento
  especial** (rectángulo equivalente con el J real), como ya se hace con los perfiles.

---

## 4. Opciones de arquitectura

### Opción 1 — «Tipo A+»: extensiones y nudos sobre el modelo actual (la más barata)
- Se agrega a `Muro` `extIni`/`extFin` y un id de nudo por punta (`nudoA`, `nudoB`), sin crear un grafo aparte.
- Mover un nudo mueve las puntas de los muros que lo comparten. Alargar cambia la extensión, no la punta.
- `detectarJuntas` usa primero los nudos guardados y después la coincidencia geométrica (compatibilidad con proyectos viejos).
- Se generaliza `huellasLimpias` a nudos de 3 o más muros con el algoritmo de la sección 2.

**A favor:** un solo modelo, nada que sincronizar, todo el cálculo sigue igual, proyectos viejos abren igual.
**En contra:** no hay «modo» separado; el centro + largo sigue siendo la verdad y la red es derivada.

### Opción 2 — Tipo B como capa de autor que se compila a muros (recomendada)
Tres capas, como propone el pedido, pero adaptadas a este código:

![Arquitectura en tres capas](docs/analisis_muros_tipo_b/fig1_capas.png)

*Figura 1 · Arquitectura recomendada: el grafo y sus parámetros pasan por el solucionador de nudos y salen como muros de siempre, que el motor de cálculo usa sin cambios.*

1. **Capa 1, grafo:** en el proyecto, `redes: { nudos: {id, x, y}[]; aristas: {id, a, b, ...}[] }[]` por planta (o con
   `zDesde`/`zHasta` como hoy los muros).
2. **Capa 2, parámetros por arista:** espesor (y tramos por altura), línea de referencia, `extIni`, `extFin`, prioridad
   (automática por la regla de la hoja J o elegida a mano), pieza A/B, `llega`, área de influencia, roles, calados.
3. **Capa 3, solucionador de nudos (TypeScript puro):** da la huella limpia de cada arista, el polígono de cada nudo y a
   quién pertenece; con memoria por firma (geometría + espesores) y, si pesa, en el worker de cálculo.
4. **Compilación:** cada arista genera un `Muro` derivado (tabique si es ortogonal; perfil rectangular si es oblicua),
   marcado `red: '<id de arista>'` y con su huella limpia adjunta (para que `huellasLimpias` no la recalcule). El motor
   no se entera de que viene de una red.
5. **Edición:** en un muro derivado, las herramientas de siempre editan la arista (mover = mover nudos; alargar =
   extensión; espesor = espesor de la arista). Las que no tienen sentido en una red (partir a mano, espejar uno solo)
   avisan o «sueltan» el muro de la red (pasa a Tipo A).

**A favor:** el modo se elige y conviven los dos; la red es la verdad para lo que se dibujó con ella; el cálculo y el
Excel no cambian; se puede exportar a IFC con `IfcRelConnectsPathElements` más adelante.
**En contra:** dos fuentes de verdad que sincronizar (derivados de solo lectura); más trabajo en la planta para editar
nudos; hay que decidir qué pasa al mezclar muros A y B en una misma pieza.

### Opción 3 — Tipo de muro nativo «red» dentro del motor (no recomendada)
El motor leería aristas y polígonos en lugar de `Muro`. Implica tocar los 19 archivos con `dir === 'X'/'Y'`, los 23 con
`rectangulos()`, la hoja J, el Excel, el FEM, el 3D, el SKP y las pruebas contra OpenSees/Pynite. Es el mayor riesgo
para la regla «App = Excel» y no mejora el cálculo.

### Comparación
| | Opción 1 (A+) | Opción 2 (capa de autor) | Opción 3 (nativo) |
|---|---|---|---|
| Esfuerzo estimado | 1–2 semanas | 3–5 semanas | 2–3 meses |
| Riesgo para App = Excel | bajo | bajo (compila a lo mismo) | alto |
| Nudos de 3+ muros | sí | sí | sí |
| Extensiones sin mover el nudo | sí | sí | sí |
| Modo elegible A / B | no (un solo modo mejorado) | **sí** | sí |
| Mover un nudo arrastra sus muros | sí | sí | sí |
| Proyectos viejos | abren igual | abren igual (todo Tipo A) | migración |
| Archivos compartidos con `alternativa` | `juntas.ts`, `modelo.ts`, `planta.ts` | además `estado.ts` y el lector | casi todos |

---

## 5. Arquitectura recomendada (Opción 2, construida sobre la Opción 1)

El orden importa: primero se hace el **solucionador de nudos** y las **extensiones** sobre el modelo actual (Opción 1),
porque los dos modos los necesitan; después la red como capa de autor.

```
Proyecto
 ├─ muros: Muro[]            ← Tipo A (como hoy) + derivados de la red (red: idArista, solo lectura)
 └─ redes: Red[]             ← Tipo B: la verdad de lo que se dibujó como red
       ├─ nudos   {id, x, y}
       └─ aristas {id, a, b, e, espesores?, refLado?, extIni, extFin, prioridad?, piezaA, piezaB, ...}

compilarRedes(p) ──► Muro[] derivados (+ huella limpia y polígono de nudo asignado)
                         │
        el motor de siempre (mapping, CIRSOC, FEM, rototraslación, Excel, 3D, SKP)
```

### Módulos nuevos (todos en `src/engine/`, sin tocar el motor)
- `nudos.ts` — solucionador: aristas por ángulo, cortes de caras, límite de inglete, extensiones, polígono del nudo y
  dueño. Puro y con pruebas.
- `red.ts` — modelo de la red, validación (nudos duplicados, aristas de largo cero, cruces sin nudo) y `compilarRedes()`.
- Pruebas: L, T, X, Y de 3 muros, estrella de 4, ángulos agudos, espesores distintos, extensiones en un nudo con 1, 2 y
  3 vecinos, y **«la red compilada da el mismo J, área y molde de la hoja J que los mismos muros dibujados en Tipo A»**.

### Cambios chicos en lo existente
- `juntas.ts`: `huellasLimpias` usa la huella del solucionador si el muro la trae.
- `modelo.ts` / lector: campos nuevos opcionales (`redes`, `red` en `Muro`, `extIni`/`extFin`).
- `planta.ts` / `colocar.ts`: herramienta «Red de muros» (dibujar ejes, enganchar a nudos existentes, mover nudos,
  extensiones con un tirador en cada punta y un campo numérico) y un selector de modo «Tipo A / Tipo B» en la barra.
- Peso propio y cómputo de hormigón: con los polígonos limpios (nudo asignado a uno solo).

### Rendimiento en tablets
- El solucionador es O(Σ grado² por nudo) por planta: cientos de muros = milisegundos.
- Se resuelve **una vez por firma de planta** (como `comunLosas` desde esta semana) y no en cada repintado.
- Si la torre cambia de planta en muchos niveles, va al worker de `calculoFondo.ts` y la planta dibuja lo último que tenga.
- Sin WebAssembly en la primera versión: `polygon-clipping` ya está y alcanza; `clipper2-wasm` queda como plan B si el
  perfil del navegador lo pide (tiene un `.wasm` aparte, que complica el `build:unico` en un solo HTML).

---

## 6. Sincronización entre la geometría limpia y el modelo de cálculo

1. **Una sola dirección:** red → muros derivados → cálculo. El cálculo nunca escribe en la red.
2. **Los derivados son de solo lectura** en lo geométrico: tocar uno edita su arista y se recompila. Lo que no es
   geométrico (pieza, rol en el molde, área de influencia, `llega`, calados) se guarda **en la arista** y se copia al
   derivado al compilar, para que no se pierda al recompilar.
3. **Ids estables:** el `Muro` derivado conserva el id de la arista (M12 sigue siendo M12 aunque se mueva un nudo), así
   no se rompen las referencias que ya usa la app (juntas elegidas, cotas pegadas, clases de pieza, renumerar).
4. **Recompilar cuando cambia la red**, con memoria por firma; dentro de `estado.cambiar()`, como hoy se aplican el
   perfil, los lofts y la carpintería.
5. **Control de coherencia (prueba y aviso en la app):** para cada pieza, el área de la unión booleana tiene que ser la
   suma de las huellas limpias (sin dobles ni huecos), y el J tiene que coincidir con el que da `Jreal()`.
6. **Hoja J:** la pieza armada con red produce el mismo molde que en Tipo A; si no entra en un molde, elemento especial.
7. **Deshacer:** la red está dentro del proyecto, así que Ctrl+Z, el guardado y las copias vinculadas funcionan igual.

---

## 7. Riesgos

| Riesgo | Qué hacer |
|---|---|
| App ≠ Excel por un molde distinto | Prueba de equivalencia Tipo A vs B en los ejemplos; elemento especial si no hay molde |
| Recalcular en cada cambio congela la tablet | Memoria por firma; worker; medir con la torre de 34 y el Gherkin |
| Mezcla de muros A y B en una pieza | Permitida: el motor solo ve `Muro[]`. Las uniones A–B se resuelven con las juntas de hoy |
| Ángulos muy agudos | Límite de inglete con bisel y aviso |
| Muros curvos en la red | Primera versión: aristas rectas; las curvas siguen con «Camino» (Tipo A) |
| Pisar trabajo de la otra sesión | El diseño de la planta es área de `alternativa`: coordinar antes (ver P10) |
| Proyectos viejos | Todo campo nuevo opcional; un proyecto sin `redes` es Tipo A puro |

---

## 8. Preguntas y decisiones

★ = cambian el camino; conviene responderlas antes de empezar.

**Plataforma**
- **P1 ★** La app que tenemos es web (PWA) y en Android corre en el navegador o instalada. ¿Hablás de esta app o hay (o
  va a haber) una app nativa de Android aparte? Si es esta, Kotlin y el NDK quedan afuera y todo va en TypeScript.
- **P2** ¿Hay algún equipo de referencia (modelo de tablet o celular) donde tenga que andar fluido? ¿Un piso con cuántos
  muros como máximo?

**Alcance**
- **P3 ★** ¿Querés dos modos elegibles (Tipo A / Tipo B, Opción 2) o te alcanza con mejorar el modo actual con nudos
  persistentes y extensiones (Opción 1)? Lo que recomiendo: Opción 1 primero y Opción 2 encima.
- **P4 ★** En Tipo B, ¿las aristas son solo rectas o también arcos? (Los arcos complican el solucionador; propongo rectas
  en la primera versión.)
- **P5** ¿Una red por planta o una sola red con muros que arrancan y terminan a distintas alturas (como hoy `zDesde`/`zHasta`)?
- **P6** ¿Se puede pasar un muro de Tipo A a Tipo B y al revés? (Propongo «Convertir a red» detectando nudos por
  coincidencia y «Soltar de la red».)

**Comportamiento de los nudos**
- **P7 ★** En un nudo, ¿quién pasa? Hoy manda el molde de la hoja J (el ala perpendicular al viento pasa y el alma se
  corta; si no, el más grueso), con elección a mano por junta. ¿Seguimos con eso, o preferís una **prioridad numérica**
  por muro como ArchiCAD? (Ojo: la regla de la hoja J depende del viento; la prioridad numérica no.)
- **P8** Con dos muros del mismo espesor en una L: ¿inglete (como hoy) o que pase uno?
- **P9** ¿Qué hacemos con ángulos agudos (menos de ~20°)? ¿Bisel automático con aviso, o no se permiten?

**Extensiones y cálculo**
- **P10 ★** ¿La extensión cuenta entera para el J, o se limita con el ancho de ala efectivo del CIRSOC 201 (y del ACI 318)?
  ¿Qué versión del 201 usan en la cátedra? Si se limita, ¿solo para el método CIRSOC o también para la Planilla y la Guía?
- **P11** ¿La extensión puede ser negativa (recortar sin mover el nudo)?
- **P12** ¿El polígono del nudo (el cuadrado común) se le asigna al muro que pasa para el peso y el cómputo? ¿El cómputo
  de hormigón se entrega por muro o por pieza?
- **P13** ¿Una pieza puede mezclar muros de Tipo A y de Tipo B?

**Salidas**
- **P14** ¿Querés exportar la red a IFC (`IfcWall` + `IfcRelConnectsPathElements`) o alcanza con SKP/DAE/STL como hoy?
- **P15** ¿El Excel tiene que mostrar las extensiones como dato aparte (por ejemplo «eje 6,00 m + 0,50 m»), o alcanza con el
  largo total?

**Organización**
- **P16 ★** El diseño de la planta es tema de la rama `alternativa` (la otra sesión). ¿Lo hacemos acá, lo hace la otra
  sesión, o lo partimos (el solucionador y el cálculo acá, la herramienta de dibujo allá)?

---

## 9. Plan propuesto (una vez respondidas las ★)

1. **Solucionador de nudos** (`nudos.ts`) con pruebas, alimentando a `huellasLimpias` (sin cambiar la interfaz).
2. **Extensiones** `extIni`/`extFin` en `Muro` y en la herramienta Alargar (opción «sin mover el nudo»), con su efecto en
   J, baricentro, peso y cómputo, y la prueba App = Excel.
3. **Nudos persistentes** (mover un nudo mueve sus muros) y aviso de uniones rotas.
4. **Red como capa de autor** (`red.ts`, compilación, modo Tipo A / Tipo B en la planta, convertir y soltar).
5. Medición en tablet con la torre de 34 y el Gherkin; revisión de punteros (mouse, lápiz, toque).

---

## Lista de figuras

| Figura | Qué muestra | Origen |
|---|---|---|
| 1 | Arquitectura en tres capas | Esquema |
| 2 | Uniones L, T y X de hoy | Motor real: `detectarJuntas` y `huellasLimpias` (`src/engine/juntas.ts`) |
| 3 | Nudo de 4 muros: hoy y con el Tipo B | Izquierda: motor real + `polygon-clipping`; derecha: prototipo del solucionador |
| 4 | Solucionador de nudos con 3 muros | Prototipo del solucionador |
| 5 | Extensión de un muro: L, Tipo B y Revit | Prototipo del solucionador (centro); esquema (derecha) |
| 6 | Unión de offsets frente al solucionador | Esquema (izquierda); prototipo (derecha) |
| 7 | Ángulo agudo y límite de inglete | Prototipo + recorte con `polygon-clipping` |
| 8 | J propio según la extensión | Cálculo: (1 + ext/6)³ |
| 9 | Núcleo T1 de la torre de 34 pisos | Captura de la app (Diseño → planta) |

Archivos: `docs/analisis_muros_tipo_b/fig*.svg` (vectoriales) y `fig*.png` (las que muestra este documento).

## Fuentes

- Clipper2 para TypeScript: [clipper2-ts (GitHub)](https://gh.hhj520.top/countertype/clipper2-ts) ·
  [README en jsDelivr](https://cdn.jsdelivr.net/npm/clipper2-ts@2.0.1-17/README.md) ·
  [clipper2-js (npm)](https://npmjs.com/package/clipper2-js) ·
  [clipper2-wasm](https://classic.yarnpkg.com/en/package/clipper2-wasm) ·
  [js-angusj-clipper (Clipper 1)](https://www.npmjs.com/package/js-angusj-clipper)
- IFC: [IfcRelConnectsPathElements (IFC 4.3)](https://ifc43-docs.standards.buildingsmart.org/IFC/RELEASE/IFC4x3/HTML/lexical/IfcRelConnectsPathElements.htm) ·
  [IfcConnectionTypeEnum (IFC 4.3)](https://ifc43-docs.standards.buildingsmart.org/IFC/RELEASE/IFC4x3/HTML/lexical/IfcConnectionTypeEnum.htm) ·
  [IfcOpenShell](https://ifcopenshell.github.io/docs/rst_files/class_ifc4_1_1_ifc_rel_connects_path_elements.html)
- Archicad: [Basic Intersection Principles (AC 28)](https://help.graphisoft.com/AC/28/INT/_AC28_Help/040_ElementsVB/040_ElementsVB-271.htm) ·
  [Herramientas para las uniones de muros](https://helpcenter.graphisoft.com/knowledgebase/87136/) ·
  [Default Wall Intersection Priority (foro)](https://community.graphisoft.com/t5/Modeling/Default-Wall-Intersection-Priority/m-p/339001)
- Código de este proyecto: `src/engine/juntas.ts`, `src/engine/seccionPieza.ts`, `src/engine/poligonos.ts`,
  `src/engine/mapping.ts`, `src/engine/modelo.ts`, `src/ui/colocar.ts`.
- Pendiente de verificar en el texto de la norma: el ancho efectivo de alas en muros estructurales del CIRSOC 201 y su
  equivalente en el ACI 318 (sección 3.3 y pregunta P10).
