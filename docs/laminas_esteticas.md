# Láminas estéticas: criterios y fuentes

Las láminas técnicas dicen cómo construir la torre; las estéticas la muestran a quien no lee planos (un cliente, un
jurado, un vecino). Salen del mismo modelo: Exportar → Planos de arquitectura → «Estéticas» o «Las dos». El código está
en `src/planos/estetica.ts`.

**Alcance de la investigación.** Se relevó con buscadores en diciembre de 2026. Las páginas que se intentaron abrir quedaron
fuera de la red permitida del entorno, así que lo que sigue se apoya en los extractos que devolvió la búsqueda y no en la lectura
completa de cada fuente. Casi todas son guías de estudio, blogs y apuntes de cátedra: son reglas prácticas, no normas.

## Qué se recomienda y cómo quedó en la app

| Criterio | De dónde sale | En la app |
| --- | --- | --- |
| Una imagen que manda por lámina (una guía habla del 40 al 60 % del tablero) y pocas de apoyo; llenar de más es el error más nombrado | [1], [2], [3], [4] | Un campo de color a sangre con un solo tema; el texto en una franja aparte |
| La misma grilla, márgenes, orientación y lugar del título en todo el juego | [1], [5], [6] | Título, párrafo y cifras siempre en el mismo lugar; toda la serie vertical u horizontal |
| Una o dos tipografías, tres tamaños, renglones de hasta unos 70 caracteres, sin justificar | [7], [8] | Helvetica en dos pesos; título, cifra, cuerpo y epígrafe |
| Dos o tres tonos y un acento; el color para informar | [1], [4], [9] | Cuatro paletas; el acento, solo en cifras, el contorno de la torre y el piso marcado |
| Vistas con sol a 45° desde la izquierda, línea de tierra fuerte, contexto en silueta, poca gente y pocos árboles | [10], [11], [12] | Los paños claros miran a la luz; vecinos apagados; árboles y personas contados |
| Cortes: lleno solo lo cortado, un tono claro para lo de atrás, y habitados | [13], [14] | Lo cortado en un tono oscuro; pisos iluminados con gente |
| Plantas para no especialistas: sin símbolos de obra, con muebles que den la escala; mantener norte y escala gráfica | [15], [16] | Sin ejes ni cotas; muebles de referencia que se pueden apagar |
| Implantación con sombras que dejan leer las alturas, y verdes y grises apagados | [12], [17] | Medio metro de sombra por metro de altura, con tope |
| Despiece en 4 a 6 capas, con el nombre de la capa y no de cada pieza | [18], [19] | «Cómo está hecha»: una axonometría por sistema, con lo que hace |
| Dibujo plano de color («posdigital») como alternativa al render realista | [20], [21] | Colores planos, sin degradados ni texturas |

## Decisiones propias

- **Ni rojo ni azul**: en la app son tracción y compresión. Las paletas usan verdes, ocres, grises y mostaza, y una prueba lo controla.
- **Contraste** de los textos: 4,5 a 1 o más sobre el papel y sobre el campo de color (también con prueba).
- **La escala** va como escala gráfica, no como «1:n»: el dibujo llena la lámina y no usa una escala normalizada. Para medir están
  las técnicas.
- **Lo que no está en el modelo** (calle, árboles, gente y muebles) es de referencia; «El lugar» y «Las plantas» lo aclaran en su texto.
- **«Noche»** gasta mucha tinta: conviene para proyectar.

## Fuentes

1. <https://illustrarch.com/articles/architectural-presentation/14026-successful-architectural-presentation-boards-2.html>
2. <https://archeyes.com/how-to-present-an-architecture-project/>
3. <https://datadrivenaec.com/insights/architecture-competition-board-strategy>
4. <https://cedreo.com/blog/architecture-presentation-board/>
5. <https://projectbuddyy.in/architecture-sheet-composition>
6. <https://learnarchitecture.online/blogs/architecture-design/presentation-board-layout-grids>
7. <https://knightadrc.wustl.edu/professionals-clinicians/poster-printing/fonts-posters/>
8. <https://twut.nd.edu/PDF/visualdesign.pdf>
9. <https://architizer.com/blog/?p=69999>
10. <https://en.wikipedia.org/wiki/Sciography>
11. <https://archademia.tools/blog/section-elevation-presentation-drawings-line-weights-shadows-entourage>
12. <https://archicadtutorials.com/archicad-design-views-2-rendered-elevations-site-plans/>
13. <https://cadscene.com/architectural-section-rendering-styles>
14. <https://learnarchitecture.net/articles/34243-architectural-sections-photoshop.html>
15. <https://visualista.ch/en/blog/why-floor-plans-are-essential-for-buyers/>
16. <https://www.studiomatrx.org/students/architectural-graphics-2/rendering-tone-light-and-context>
17. <https://archtene.com/landscape-plan-rendering-styles/>
18. <https://findgreatarchitecture.com/studio/guides/how-to-draw-an-exploded-axonometric/>
19. <https://illustrarch.com/articles/architectural-diagrams/27043-what-is-architectural-axonometric-diagram.html>
20. <https://drawingmatter.org/wp-content/uploads/2026/03/Post-Digital38.pdf>
21. <https://www.archdaily.com/869084/the-website-behind-the-post-digital-drawing-revolution>
