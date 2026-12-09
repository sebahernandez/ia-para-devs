# Tasks

## 1. Base de la presentación

- [x] 1.1 Agregar `data-category={data.category.slug}` al `<div class="post-content">` de `src/layouts/PostLayout.astro`. Verificar con `npm run build` que el HTML generado de `/blog/muse-meta-agente-personal-tutorial/` contiene `data-category="tutorial"` y que el de un post de `modelos` contiene `data-category="modelos"`.
- [x] 1.2 Definir `--tutorial-accent` y `--tutorial-warn` en `:root` y en `html.light` dentro de `src/styles/global.css`, con los valores de la decisión 2 de `design.md`. Verificar con el cálculo de contraste WCAG que cada color da al menos 4.5:1 contra el fondo de su modo, y dejar las cifras en un comentario junto a las variables.
- [x] 1.3 Confirmar en la documentación actual (MDN o caniuse) qué navegadores admiten `animation-timeline: view()`. Verificar dejando el resultado en un comentario junto a las reglas de animación; si el soporte resulta menor al esperado, avisar al usuario antes de seguir con el grupo 3.

## 2. Estilos de tutorial

- [x] 2.1 Agregar a `global.css`, bajo `.post-content[data-category="tutorial"]`, el fondo de marcado de `h2` y el subrayado tipo marcador de `h3` (decisión 3). Verificar en `npm run dev`, en modo claro y oscuro, que los títulos del tutorial de Muse muestran el fondo y que el texto del título mantiene un contraste de al menos 4.5:1 contra él.
- [x] 2.2 Agregar el color de enlace con `--tutorial-accent`, conservando el subrayado y la transición existente. Verificar en ambos modos que los enlaces del cuerpo del tutorial de Muse se ven en el color de acento y subrayados.
- [x] 2.3 Agregar los estilos de `.callout` para `data-type` `tip`, `warning` y `example` (decisión 4), con su variante `html.light`. Verificar con una página de prueba local que los tres tipos se distinguen entre sí y que negritas, enlaces y código dentro del bloque conservan su formato.
- [x] 2.4 Agregar los estilos de `figure`, `figcaption`, `svg` e `iframe` dentro de un tutorial (decisión 6). Verificar a 375 px de ancho que las cinco figuras del tutorial de Muse se ajustan a la pantalla y que la página no se desplaza horizontalmente.
- [x] 2.5 Agregar a `tests/features.test.ts` una prueba de `renderMarkdown` que confirme que un `<aside class="callout" data-type="tip">` con líneas en blanco produce un `<aside>` con su contenido convertido a `<p>`, `<strong>`, `<code>` y `<a>`. Verificar que `npm test` pasa.
- [x] 2.6 Verificar que un post de otra categoría no cambió: comparar en `npm run dev` el post de GPT-6.2 antes y después de los estilos y confirmar que títulos, enlaces y figuras se ven igual.

## 3. Animaciones

- [x] 3.1 Agregar las animaciones de `h2`, `figure` y `.callout` dentro de `@supports (animation-timeline: view())` y de `@media (prefers-reduced-motion: no-preference)` (decisión 5). Verificar en un navegador compatible que los tres elementos se animan al recorrer el tutorial de Muse.
- [x] 3.2 Verificar el movimiento reducido: con la preferencia activada en el sistema o emulada en las herramientas de desarrollo, confirmar que el contenido aparece sin animaciones.
- [x] 3.3 Verificar que nada depende de la animación: confirmar que fuera de los bloques `@supports` y `@media` no hay ninguna regla que oculte contenido, y que con JavaScript desactivado todo el tutorial es visible.

## 4. Verificación de estructura

- [x] 4.1 Crear una función que reciba el markdown de un tutorial y devuelva la lista de reglas incumplidas, según la tabla de la decisión 7 de `design.md`. Verificar con pruebas unitarias que cubran un tutorial válido y un caso de fallo por cada regla.
- [x] 4.2 Agregar una prueba que recorra `src/content/posts/*.md`, filtre los de `category: tutorial` y falle indicando el archivo y la regla incumplida. Verificar que `npm test` falla ahora nombrando los tutoriales que todavía no cumplen.

## 5. Adaptación de los tutoriales existentes

- [x] 5.1 Adaptar `muse-meta-agente-personal-tutorial.md`: agregar la sección "Qué necesitas", convertir consejos y advertencias en bloques destacados y dividir los párrafos largos. Verificar que la prueba de estructura pasa para este archivo.
- [x] 5.2 Adaptar `mcp-servidores-propios-tutorial.md`: agregar resumen, requisitos, cierre, al menos un diagrama SVG con leyenda, `<title>` y `<desc>`, y bloques destacados. Verificar que la prueba de estructura pasa y que cada paso conserva su ejemplo de código.
- [x] 5.3 Adaptar `vector-search-pgvector.md` con los mismos elementos que 5.2. Verificar que la prueba de estructura pasa y que cada paso conserva su ejemplo de código.
- [x] 5.4 Adaptar `reranking-rag-precision.md` a pasos numerados con ejemplo, resumen, requisitos, cierre, diagrama y bloques destacados. Si el contenido no admite tres pasos reales, detenerse y consultar al usuario si se cambia su categoría. Verificar que la prueba de estructura pasa o que la decisión quedó registrada.
- [x] 5.5 Revisar los cuatro tutoriales contra las specs `post-content`: español neutral, datos sin cambios respecto de sus fuentes y un ejemplo concreto en cada paso. Verificar renderizando cada diagrama nuevo en modo claro y oscuro y confirmando que no hay textos cortados ni ilegibles.
- [x] 5.6 Verificar la integración local: `npm test` y `npm run build` terminan sin errores con los cuatro tutoriales adaptados.

## 6. Legibilidad del código

- [x] 6.1 Hacer que el texto de los bloques de código herede el color de su bloque, en todos los posts. Verificar en modo claro que un bloque sin resaltado (`text`) tiene un contraste de al menos 4.5:1 contra su fondo, y que en modo oscuro se ve igual que antes.
- [x] 6.2 Desactivar las ligaduras tipográficas en el código de los posts. Verificar que `<=>`, `<->` y `->` se muestran con sus caracteres, en línea y en bloque.

## 7. Publicación

- [x] 7.1 Pedir la aprobación explícita del usuario para desplegar. Con ella, hacer commit y push a GitHub. Verificar que el commit está en el remoto antes de continuar.
- [x] 7.2 Republicar los cuatro tutoriales con `npx tsx scripts/update-post.ts <slug>`, después del push. Verificar que cada ejecución informa el post actualizado y el rebuild disparado.
- [x] 7.3 Verificar en producción: los cuatro tutoriales muestran títulos con fondo, enlaces con color, bloques destacados y diagramas en modo claro y oscuro; una muestra de tres de los 20 tutoriales que viven solo en la base de datos se ve correcta; y un post de otra categoría se ve igual que antes.

## Workflow follow-up

- Archivar el cambio cuando la verificación en producción esté completa.
- Proponer un cambio posterior para exportar a archivos fuente y adaptar al estándar los 20 tutoriales que viven solo en la base de datos.
