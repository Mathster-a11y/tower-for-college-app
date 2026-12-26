# Torre 3D: contexto para seguir el proyecto (para un LLM o una persona nueva)

Este archivo junta lo que hace falta para retomar el proyecto sin haber estado en las sesiones anteriores. Escrito el
**4/12/2026** sobre `main` en `e72a28a`, con todas las pruebas en verde (`npx tsc --noEmit` sin errores; `npx vitest run`:
1433 pruebas pasan y 16 se saltan a propósito). Si leés esto mucho después, primero corré
`git fetch origin && git log --oneline HEAD..origin/main | head -50` y mirá «Quién hace qué» en `PENDIENTES.md`: la
app cambia rápido (en tres semanas entraron 449 commits a `main`).

**Orden de lectura recomendado:** este archivo → `CLAUDE.md` (convenciones, obligatorias) → `PENDIENTES.md` (secciones
«Quién hace qué», «Lo que falta», «En curso» y «Esperando a la cátedra») → según la tarea, `docs/motor-fem/CONTEXTO.md`
(motores FEM), `docs/plan_metodos.html` (los cuatro métodos) o `README.md`.

---

## 1. Qué es

- **Torre 3D**: app web (TypeScript + Vite, sin framework de UI) que acompaña la planilla de Excel «Edificios en torre»
  de la materia Electiva Edificios en Torre (FAUD-UNMDP, Mar del Plata, Argentina). El alumno dibuja la planta (muros,
  piezas, niveles) y la app calcula viento, vuelco, rigidez, rototraslación, flexocompresión, fundaciones, etc.
- Autor y dueño: **Augusto Andrés Marsella** (el usuario). Licencia propia no comercial por un año (11/11/2026 a
  11/11/2027), ver `LICENSE`. Las planillas, guías y reglamentos CIRSOC son de la cátedra o de sus fuentes, no del autor.
- Se publica como página (GitHub Pages) y como **un solo HTML sin internet** (`npm run build:unico`, CI lo publica
  como `torre3d.html`).
- Idioma: **interfaz, documentos, commits y respuestas al usuario en español rioplatense (voseo)**. El README está en
  inglés.
- Repo: `Mathster-a11y/tower-for-college-app`. Otro repo del usuario que sirve de referencia: `Mathster-a11y/STRUCTURAL-SOLVER-`
  (app de estereoestructuras, Python; su solver de reticulados se usó como verificador independiente en
  `tools/comparar_solver/`).

## 2. Reglas que no se rompen

1. **Las planillas originales de la cátedra no se tocan** (`src/assets/planilla_virgen.xlsx` = «anterior»,
   `src/assets/planilla_catedra_2025.xlsx` = «2025»). La app las replica tal cual, **con sus errores** (método
   «Planilla»), y aparte muestra cálculos propios. Al exportar solo escribe celdas de datos (y en casos documentados,
   un vínculo), más hojas propias «T3D …» y «G · …». Hay copias **corregidas** aparte (`src/xlsx/planillaCorregida.ts`).
2. **App y Excel dan lo mismo**: cada cambio en un cálculo que también está en un libro se verifica con LibreOffice
   (`tools/verificar_motor_nuevo.ts` + `tools/comparar_motor_nuevo.py`, `tools/comparar_libreoffice.py`, etc.).
3. **Rojo = tracción, azul = compresión en toda la app** (variables `--traccion` y `--compresion` de `src/estilo.css`).
   Nada más va en rojo o azul (excepción: opción «arcoíris» de velocidad del viento, apagada por defecto).
4. Los ejemplos cumplen **CIRSOC**, no las reglas de la planilla; la excepción es la torre de 34 pisos
   (`src/engine/ejemplo34.ts` / `ejemplo34.json`, la torre de Justo y Augusto), que es el ejemplo de la planilla.
5. Todo dato de un edificio real lleva su **fuente** o la marca **supuesto**.
6. Copyright: no copiar código de programas comerciales ni de licencias incompatibles (GPL/AGPL: Frame3DD, Stabileo).
   De Pynite (MIT) se pueden portar ideas con atribución. **OpenSees no se distribuye** con la app (solo pruebas en
   `tools/`). Terceros: `LICENCIAS-TERCEROS.md`.
7. Unidades del motor: **m, t, t·m, t/m², m⁴** (y kg/cm² donde lo usa la planilla). Masas en t·s²/m, g = 9,80665.
8. **Git:** se trabaja en la rama que indique la sesión. **Nada se une a `main` sin pedido explícito del usuario.**
   No hacer pull requests sin pedido. Commits en español, con el detalle de qué y por qué.

## 3. Dos sesiones en paralelo (leer `CLAUDE.md` § «Varias sesiones a la vez»)

Hay dos sesiones de Claude trabajando a la vez, cada una en su rama:

| Rama | Área |
|---|---|
| `alternativa` | diseño de la torre (planta, losas, perfil, carpintería, envolvente, fachada, panelería), **exoesqueleto**, ejemplos con forma (Citicorp, Gherkin, Leeza SOHO…) |
| `claude/ejemplos-cirsoc` (o la que la reemplace) | viento y túneles (2D, 3D, contexto urbano), **métodos de cálculo (Planilla, Guía, CIRSOC, FEM)**, salidas de entrega (informes, PDF, PowerPoint, Excel), tablet, estética |

- Archivos compartidos (solo cambios chicos y localizados): `src/engine/exo.ts`, `src/ui/estado.ts`, `src/app.ts`,
  `src/ui/vista3d.ts`, `src/ui/planta.ts`, `src/estilo.css`, `src/xlsx/proyectoTablas.ts`, `src/sync/`, `docs/sheets/Codigo.gs`.
- Al empezar y al terminar algo, **anotarlo en «Quién hace qué» de `PENDIENTES.md`** (rama y fecha) en el mismo commit.
- Antes de unir con `main`: traer `main`, resolver conflictos conservando los arreglos de las dos ramas, y correr
  `npx tsc --noEmit`, `npx vitest run`, `node tools/revision_punteros.cjs` (mouse, pen y touch, con la app en el puerto
  5191) y `npm run build`.

Otras ramas: `motor-fem` y `nuevo-motor` (16/11, históricas, ya incorporadas a `main`), `claude/dazzling-ritchie-36ebib`
(25/11, incorporada), `claude/nice-ptolemy-xvgp8n` (la sesión que escribió este archivo; arrancó la evaluación FEM y
está unida con `main` al 4/12).

## 4. Cómo correrlo

```bash
npm ci
npm run dev            # servidor local (Vite)
npx tsc --noEmit       # tipos
npx vitest run         # todas las pruebas (~85 s, 1449)
npm run build          # build estático en dist/
npm run build:unico    # HTML único en dist-unico/
```

Verificadores externos del FEM (Python; OpenSees y Pynite **no** son dependencias de la app):

```bash
python3 -m venv /tmp/venv && /tmp/venv/bin/pip install openseespy PyniteFEA matplotlib
npx vite-node tools/motor_fem/exportar.ts          # escribe test/fixtures/motor_fem/<caso>.entrada.json
/tmp/venv/bin/python tools/motor_fem/verificar.py  # resuelve, guarda <caso>.resultados.json y src/engine/contraste_resumen.json
/tmp/venv/bin/python tools/motor_fem/grafico.py    # docs/motor-fem/comparacion_motores.png
```

Después de regenerar, `npx vitest run test/motorFem.test.ts` tiene que dar verde. **Cada vez que cambia un ejemplo o el
armado de piezas, hay que regenerar los casos del FEM** (la prueba «la entrada guardada es la que arma hoy la app» lo
detecta).

## 5. Mapa del código

- `src/engine/` — cálculo, sin DOM.
  - Lo que gira con la losa (torre retorcida, escalonado): `Muro.gira` guarda el centro y los tramos; `estado.cambiar` los rehace
    con `actualizarGiro` (`giraLosa.ts`). El muro en una cota es siempre `muroEn(m, z)` (nunca `m.x`, `m.y` a secas) y las vigas,
    `vigasEn(p, z)`. Lo que gira no entra al cálculo del viento (`entraEnCalculo`). Interfaz en `src/ui/giraLosaUi.ts`.
    Con `gira.incl` la columna sube en hélice (recta entre losas): `muroEn` ya da el lugar a cualquier altura, y para dibujarla o
    cortarla están `contornoA` y `corteInclinado` (`helice.ts`). Solo el FEM la calcula, con su peso: `fem/columnasHelice.ts`
    (motor), `helicesProyecto.ts` (la torre) y `pesoDe` / `pesoFem` en `metodos/fem.ts`.
  - `modelo.ts`: tipos `Proyecto`, `Muro`, `Nivel`; ejemplos `ejemploGuia`, `ejemploAsimetrico` (anexo), `ejemploCiticorp`.
  - `planilla.ts`: **réplica de la planilla** fórmula por fórmula (`calcularPlanilla`, `calcRoto`, `calcMNyQ`, …), con
    los motores «actual», «nuevo» (2025) y «corregida».
  - `mapping.ts`: de los muros a las filas de las hojas J (`aPlanilla`, `perfilPlanilla`, `Jreal`, papeles alma/ala).
  - `correcciones.ts`, `verificaciones.ts`: valores Guía/CIRSOC y controles.
  - `metodos/`: `tipos.ts` (`IdMetodo` = planilla | guia | cirsoc | fem | combinado; `ConfigCalculo` se guarda **dentro
    del proyecto**), `guia.ts`, `guiaPasos.ts`, `cirsoc.ts`, `fem.ts`, `combinado.ts`.
  - `cargas/cirsoc101.ts`, `cargas/cirsoc102.ts` (102-25), `verificacion/cirsoc201.ts` (201-2005), `fundaciones.ts`,
    `exoReglamento.ts` (301/302), `torsionNucleos.ts` (Bredt).
  - `fem/pseudo3d.ts`: **motor FEM** (ver § 7). `femEntrada.ts`: entrada común de los motores FEM y de los verificadores.
    `contrasteFem.ts`: el motor de la app con una entrada de verificador.
  - `exo.ts`, `exoMalla.ts`, `exoDeCalculo.ts`: exoesqueleto (pórtico plano por cara con método directo de la rigidez,
    condensación estática `condensar`/`condensarCara`, `resolver` por Gauss; malla 3D sobre la fachada).
  - `lector.ts`: lector único que valida todo lo que entra (JSON, Excel T3D, Sheets, guardado del navegador).
  - `calculoProyecto.ts`, `calculo.worker.ts`, `calculoEnFondo.ts`: cálculo en un worker.
- `src/xlsx/` — lectura y escritura de xlsx con JSZip editando el XML (conserva estilos y gráficos). `kit/` arma libros
  desde cero; `libros/` tiene la planilla de la guía, la «renovada» (CIRSOC) y `reporteFem.ts`.
- `src/ui/` — planta SVG, 3D con three.js, etapas y paneles (`etapas.ts`, `fem.ts`, `ecuaciones/`, `exportarPynite*.ts`).
  - Interfaz (26/12): `pasosDiseno.ts` (los siete pasos), `herramientas.ts` (todas las herramientas de Diseño, por paso, con
    su ícono, ayuda y variantes: para sumar una, va ahí), `distribucion.ts` (dónde se ven: C, D o E), `imanes.ts`,
    `manijas.ts`, `fichaHerr.ts` (la carta de la herramienta en el panel izquierdo), `respuesta.ts` (la frase de cada
    etapa), `elegido.ts` (panel derecho), `inicio.ts`, `buscador.ts`. Estilos en `interfaz.css`.
- `src/viento/` — túneles de viento (Lattice Boltzmann 2D y 3D en CPU, WASM y WebGPU).
- `tools/` — verificadores con LibreOffice, `motor_fem/` (OpenSees y Pynite), `dudas/`, `figuras/`, revisión de punteros.
- `test/` — pruebas de Vitest (además de las `*.test.ts` junto al código). Fixtures en `test/fixtures/`.
- `docs/` — planes, guías por método en PDF (`guia_metodo_*.pdf`), `motor-fem/CONTEXTO.md`, `plan_metodos.html`,
  `ecuaciones_metodos.html`. `PDFS/` y `CIRSOC/` (reglamentos en PDF) están en la raíz.

## 6. Los métodos de cálculo

Elegidos con un solo selector «Método»; la configuración (`calculo`: método, versión de la planilla, armado, nivel de
verificación, teoría FEM, versión de las fórmulas `VERSION_FORMULAS`) va **dentro del proyecto**, así el mismo archivo
da lo mismo en cualquier computadora.

| Método | Qué hace |
|---|---|
| Planilla | la planilla tal cual (anterior, 2025 o 2025 corregida), con sus simplificaciones y errores |
| Guía | el procedimiento analítico de la guía «Edificio en torre» 2024 |
| CIRSOC | cargas 101-25 y 102-25 (frecuencia, G o Gf, cuatro casos de carga con torsión), reparto de la guía, hormigón 201-2005 (simple o completa con diagrama de interacción), dinteles, fundaciones, exo con 301/302 |
| FEM | las reglas del CIRSOC con el **reparto de un modelo de la torre** (pseudo-3D) y la frecuencia del análisis modal |
| Combinado | corre los cuatro y los compara por capa (cargas, estabilidad, rigidez, reparto, verificación) |

Las etapas 0 a 8 del plan de métodos (`docs/plan_metodos.html`) están hechas. Ver «En curso» en `PENDIENTES.md`.

## 7. FEM: historia, estado y próximos pasos

**Historia.** 16/11: rama `motor-fem` con la investigación (`docs/motor-fem/CONTEXTO.md`: herramientas, licencias,
prototipo OpenSees/Pynite). 16–17/11 (rama `claude/nice-ptolemy-xvgp8n`): el usuario respondió las preguntas abiertas
y se hizo el **paso 1**: `femEntrada.ts`, verificadores en `tools/motor_fem/`, casos guardados y la prueba de oro.
Después, en la rama de métodos, se hizo el **paso 2 (motor pseudo-3D) y el modal**, el método FEM en la app, el
reporte en Excel, el contraste con Pynite desde la app y cuatro torres de prueba más.

**Decisiones del usuario** (CONTEXTO.md § 11):
- primer motor: **pseudo-3D con diafragma rígido** (hecho);
- **Euler y Timoshenko** como opciones/columnas aparte (por defecto Timoshenko); **inercia fisurada** como opción con
  factor elegible (**todavía no está hecha**: al 4/12 no aparece en el código);
- las fuerzas por piso para comparar el reparto: **las de la planilla** (en el método FEM de la app, el viento es el
  del 102-25 con la frecuencia del modelo);
- acero primero: **pórticos rígidos, tubo y diagrid** (los arriostrados después);
- licencias comerciales: la facultad no tiene; **el usuario tiene Autodesk Robot**: armar casos para que los corra y
  comparar.

**Motor (`src/engine/fem/pseudo3d.ts`).** Cada pieza es una ménsula vertical empotrada en PB que flexiona en su
dirección (Euler o Timoshenko con el área de corte de sus almas), condensada a los desplazamientos de sus pisos; cada
losa es un diafragma rígido con ux, uy, θ. Respeta la cota hasta donde llega cada pieza (la planilla no la ve). Los
núcleos cerrados frenan el giro con un resorte G·Jt/Δz entre losas. Modal por QL (por defecto) o Jacobi. El método
(`metodos/fem.ts`) arma el modelo con las piezas de la planilla, masas de losas y tabiques, frecuencia → viento 102-25,
cuatro casos de carga resueltos con el modelo y deriva de servicio en el borde más desfavorable.

**Verificación (`test/motorFem.test.ts`, casos en `tools/motor_fem/casos.ts`):** guía, anexo, planta34 y las torres de
prueba P4 (asimétrica), P5 (muros que terminan antes de la azotea), P6 (redonda, núcleo cajón, columnas circulares) y
P8 (subsuelos), cada una con viento A y B.
- **Prueba de oro:** con Euler y piezas de altura completa, la rototraslación de la planilla es exacta: planilla =
  OpenSees con diferencia < 0,001 puntos de %. Excepción conocida: planta34 B, 0,025 puntos (ver hallazgos).
- Motor de la app = OpenSees (Euler 1e-5, Timoshenko 1e-3); equilibrio; Pynite con la misma flecha y reparto parecido.
- `src/engine/contraste_resumen.json` (lo escribe `verificar.py`) se muestra en la app («Contrastado con otros programas»).

**Hallazgos que conviene recordar:**
1. **Planilla anterior, hoja «Rototrasl. cara menor»:** B51 e I51 suman solo hasta la fila 38. Con más de 8
   perpendiculares el centro de las perpendiculares (J38) sale mal (planta34: 0 m en lugar de 1,74 m). La app lo
   replica; está en «Esperando a la cátedra». La 2025 suma bien.
2. **Pynite** no tiene diafragma rígido: brazos rígidos del nudo central a cada muro, **articulados en el muro** (sin la
   articulación, la flecha sale ~235 veces menor). Además da resultados falsos (matriz singular o flecha cientos de veces
   menor) si dos columnas caen en el mismo punto de la planta o un brazo queda exactamente paralelo al eje y: por eso
   `pynite_torre.py` separa las coincidentes y corre el nudo central a (0,0731; 0,0517) con un momento compensador.
   Aun así, sus brazos no son infinitamente rígidos: difiere de OpenSees hasta ~1–2 puntos en piezas que toman mucho.
3. **Deformación por corte:** cambia mucho el reparto del corte en la base (en la guía las U pasan de 36 % a 24 %),
   casi no cambia la flecha (+2 %). Es lo más importante que la planilla no ve.
4. Área de corte de núcleos cajón y tubos: por tipo (`areaCorte` en `femEntrada.ts`); antes salía mal.
5. El corte total del modelo no incluye el viento de la franja de PB, que la planilla sí suma: comparar porcentajes.

**Lo que sigue (orden propuesto, confirmar con el usuario):**
1. **Casos para Robot:** exportar 2 o 3 torres (guía, anexo, una con núcleo) en un formato que el usuario cargue en
   Robot (tabla de nudos, barras, secciones, diafragma y cargas, o un script), y una plantilla para devolver los
   resultados y sumarlos como columna del contraste.
2. **Inercia fisurada** opcional (pedida, no hecha): factor sobre J (0,5–0,7·Ig en hormigón; CIRSOC 103 III da 0,40 para
   mampostería), aplicado igual al motor y a los verificadores.
3. **Motor C · pórtico 3D de barras** (columna ancha con brazos rígidos) para **pórticos rígidos, tubo y diagrid** y
   muros acoplados con dinteles; P-Δ. Reusar ideas de `exo.ts` (ya resuelve pórticos planos) y de Pynite (MIT, con
   atribución). Calibrar la columna ancha (errores conocidos en corte, Stafford Smith y Girgis 1986). Verificar con
   OpenSees y Pynite como en el paso 1, y con Robot.
4. Motor D (membranas o cáscaras para muros con aberturas), solo si hace falta.
5. Pendientes FEM anotados en `PENDIENTES.md`: Gherkin «Núcleo E» no verifica con FEM (decidir con el usuario);
   torsión del tubo del exo en la rototraslación; núcleos con puertas y dinteles (hoy abiertos); contraste con Pynite
   con los núcleos.

## 8. Pendientes generales y preguntas abiertas

- Lista viva: `PENDIENTES.md` → «Lo que falta», «Esperan una decisión tuya», «Esperan a la cátedra», «Próximos».
- Preguntas para la cátedra (no inventar respuestas; la app replica y avisa): flexocompresión de piezas asimétricas y del
  viento B, B51/I51 de la cara menor, fórmulas faltantes de las piezas 8 y 9, D13:D20 = 0,01, Gf en edificios flexibles,
  torsión de la Fig. 9, área de la pieza sin el ala inferior, criterio de áreas de influencia, amortiguamiento y
  frecuencia propia para la dinámica.
- Hancock: 20 barras del exo no verifican con CIRSOC y FEM (relación 1,05–1,07): redimensionar (área de `alternativa`).

## 9. Antes de cada commit

- `npx tsc --noEmit` y `npx vitest run` en verde. Si se tocó un cálculo que está en un libro: verificación con
  LibreOffice. Si se tocó la planta o la interacción: `node tools/revision_punteros.cjs`. Si cambió un ejemplo o el
  armado: regenerar los casos del FEM (§ 4).
- No subir `__pycache__`, `dist/`, `node_modules/` (están en `.gitignore`).
- Anotar en `PENDIENTES.md` (tachar con fecha lo hecho; «Quién hace qué»).
- Mensaje de commit en español, que diga qué cambia en los resultados (si cambia algún número que los alumnos ya
  conocen, decirlo y subir `VERSION_FORMULAS`).

## 10. Cómo trabajar con el usuario

- Escribe corto y en castellano rioplatense; responderle igual, con voseo, sin jerga innecesaria.
- Le importa que **cada número se pueda verificar** (contra la planilla, LibreOffice u otro programa) y que se le
  muestren las diferencias con su causa.
- Le gusta recibir capturas o gráficos de lo que cambió y documentos (PDF/HTML) para llevar a la cátedra.
- Pide confirmación antes de decisiones de diseño grandes; las pequeñas se toman con un criterio razonable y se dicen.
