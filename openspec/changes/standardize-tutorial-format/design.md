# Design

## Context

Ver `proposal.md` para la motivación. Lo que condiciona el diseño:

- **El cuerpo del post es HTML guardado.** `renderMarkdown` (`src/features/posts/markdown.ts`) convierte el markdown al publicar y el resultado queda en la columna `content_html`. Cambiar el procesador obliga a volver a renderizar todos los posts.
- **El HTML del markdown no se sanea.** El post de Muse ya usa `<figure>`, `<svg>` e `<iframe>` escritos a mano y se publican tal cual.
- **El cuerpo no sabe su categoría.** `PostLayout.astro` lo envuelve en `<div class="post-content">` sin ningún dato de categoría, aunque `data.category.slug` está disponible en el layout.
- **El sistema de diseño es monocromático.** Los tokens son la escala `--ink-*` (canales RGB), que se invierte con `html.light`. No se usan variantes `dark:`: cada ajuste del modo claro es una regla `html.light …`.
- **El único color es el de categoría.** `.cat-tutorial` usa `#00e5ff` en oscuro y `#0097a7` en claro, escritos como valores fijos y no como variables.
- **No hay manejo de `prefers-reduced-motion`** en ningún lugar del sitio.
- **Las pruebas** corren con `node:test` y `tsx` desde `tests/features.test.ts`. Ninguna cubre `renderMarkdown`.

## Goals / Non-Goals

**Goals:**

- Que la presentación de tutorial se resuelva solo con CSS, sin tocar el procesador de markdown ni el HTML ya guardado.
- Que los colores nuevos salgan de los que el sitio ya usa, expresados como variables.
- Que escribir un bloque destacado o un diagrama no requiera herramientas nuevas.
- Que el estándar editorial se pueda comprobar con una prueba.

**Non-Goals:**

- Índice automático de secciones. Se puede construir después a partir de los `id` que ya tienen los títulos.
- Tema claro para los bloques de código (hoy hay un solo tema de Shiki, oscuro).
- Cambiar la presentación de las otras categorías, aunque los estilos de figura les servirían.
- Adaptar el contenido de los 20 tutoriales que viven solo en la base de datos, ni revisarlos con la prueba. Queda para un cambio posterior.

## Decisions

### 1. La categoría se expone como atributo del contenedor

`PostLayout.astro` agrega `data-category={data.category.slug}` al `<div class="post-content">`. Todos los estilos nuevos cuelgan de `.post-content[data-category="tutorial"]`.

- **Por qué:** es un cambio de una línea, se aplica en el build y no toca la base de datos. El mismo atributo sirve si otra categoría necesita presentación propia.
- **Alternativa descartada:** una clase generada al renderizar el markdown. Obligaría a volver a renderizar los posts y mezclaría presentación con contenido.

### 2. El color de categoría pasa a ser una variable

Se definen dos variables con canales RGB, igual que `--ink-*`, en `:root` y en `html.light`:

| Variable | Modo oscuro | Modo claro | Uso |
|---|---|---|---|
| `--tutorial-accent` | `0 229 255` (`#00e5ff`) | `0 105 120` (`#006978`) | Enlaces, fondo de títulos, bloque de consejo |
| `--tutorial-warn` | `255 145 0` (`#ff9100`) | `191 54 12` (`#bf360c`) | Bloque de advertencia |

- **Por qué un tono más oscuro en modo claro:** medí el contraste de los colores actuales sobre blanco. `#0097a7` da 3.51:1 y `#e65100` da 3.79:1, por debajo del 4.5:1 que exige la spec para texto. `#006978` da 6.38:1 y `#bf360c` da 5.60:1. En oscuro, `#00e5ff` sobre `#0a0a0b` da 12.86:1.
- **Qué no cambia:** las clases `.cat-*` de las etiquetas de categoría quedan como están. El comentario de `global.css` que les atribuye contraste ≥ 4.5:1 no se cumple para `tutorial`, pero corregirlo es otro cambio.
- **Alternativa descartada:** agregar los colores a `tailwind.config.mjs`. Los estilos viven en CSS plano dentro de `global.css`, así que las variables bastan.

### 3. Fondo de marcado en los títulos

- **`h2`:** bloque con fondo `rgb(var(--tutorial-accent) / 0.12)`, borde izquierdo sólido del color de acento, relleno interior y esquinas redondeadas. El texto conserva el color actual (`ink`), así que el contraste casi no cambia.
- **`h3`:** sin bloque. Lleva un subrayado grueso tipo marcador, hecho con un `linear-gradient` de fondo, para mantener la jerarquía.
- **Por qué no el mismo bloque en `h3`:** dos niveles con el mismo tratamiento aplanan la jerarquía, que es justo lo que se quiere ordenar.

### 4. Los bloques destacados se escriben como `<aside>` en el markdown

```html
<aside class="callout" data-type="tip">

**Consejo:** el texto del bloque, con el formato normal de markdown.

</aside>
```

- **Tipos:** `tip` (etiqueta "Consejo:"), `warning` ("Cuidado:") y `example` ("Ejemplo:").
- **Colores:** `tip` usa `--tutorial-accent`, `warning` usa `--tutorial-warn` y `example` usa la escala `ink`.
- **Las líneas en blanco son obligatorias.** Con ellas, el contenido se procesa como markdown. Lo comprobé con `renderMarkdown`: el ejemplo de arriba produce `<aside class="callout" data-type="tip"><p><strong>Consejo:</strong> …</p></aside>`, con `<code>` y `<a>` correctos.
- **La etiqueta va escrita en el contenido**, no generada con CSS. Así la leen los lectores de pantalla y el tipo no depende solo del color.
- **Alternativa descartada:** la sintaxis `> [!TIP]` de GitHub. Requiere un plugin nuevo y volver a renderizar todos los posts.
- **Alternativa descartada:** dar estilo a los `blockquote`. No permite distinguir tipos y cambiaría las citas reales.

### 5. Animaciones solo con CSS y como mejora progresiva

- **Qué se anima:** el fondo de los `h2` se "pinta" de izquierda a derecha, y las figuras y los bloques destacados aparecen con un desvanecido y un desplazamiento corto.
- **Cómo:** animaciones ligadas al scroll (`animation-timeline: view()`), declaradas dentro de `@supports (animation-timeline: view())` y de `@media (prefers-reduced-motion: no-preference)`.
- **El estado base es el contenido visible.** Fuera de esos dos bloques no hay ninguna regla que oculte nada. Un navegador sin soporte, o con movimiento reducido, muestra el contenido final sin animación.
- **Por qué sin JavaScript:** la alternativa habitual es un `IntersectionObserver` que agrega una clase. Funciona en todos los navegadores, pero necesita ocultar el contenido antes de revelarlo, y si el script falla el contenido queda invisible. Además habría que reinstalarlo en cada navegación de View Transitions.
- **Costo aceptado:** los navegadores sin soporte de animaciones ligadas al scroll no verán la animación. Queda como tarea confirmar el soporte actual antes de implementar.

### 6. Figuras

`figure` se centra y se separa del texto, su `svg` e `iframe` no superan el ancho disponible y `figcaption` usa texto pequeño en `ink-300`, centrado. Con esto, los diagramas nuevos ya no necesitan `style="max-width:640px"` en línea, aunque los existentes siguen funcionando.

Los diagramas se siguen escribiendo como SVG en línea con `currentColor`, `role="img"`, `<title>` y `<desc>`, como en el post de Muse. Así heredan el color del tema sin duplicar archivos.

### 7. La estructura se comprueba con una prueba sobre los archivos fuente

Una prueba nueva recorre `src/content/posts/*.md`, filtra los que tienen `category: tutorial` y falla si alguno incumple una regla comprobable:

| Regla | Cómo se comprueba |
|---|---|
| Sección de resumen | El primer `h2` empieza con "Resumen" |
| Sección de requisitos | Existe un `h2` que empieza con "Qué necesitas" |
| Pasos numerados | Los `h2` "Paso N:" son al menos 3 y consecutivos desde 1 |
| Cierre | Existe un `h2` que empieza con "Qué sigue" o "Veredicto" |
| Diagrama | Hay al menos un `<figure>` con `<svg>` que tiene `<title>` y `<desc>` |
| Bloque destacado | Hay al menos un `<aside class="callout"` con `data-type` válido |
| Párrafos cortos | Ningún párrafo de prosa supera las 80 palabras |

- **Qué no comprueba:** que cada paso tenga un ejemplo y que el diagrama se lea en ambos modos. Son revisiones de quien redacta, apoyadas en las specs.
- **Por qué títulos fijos:** permiten comprobar la estructura con expresiones simples y dan a todos los tutoriales el mismo vocabulario.
- **Por qué en `tests/` y no en el script de publicación:** `npm test` ya existe y no cambia el flujo de publicar. Si más adelante se quiere bloquear la publicación, la misma función se puede llamar desde `publish-post.ts`.

### 8. Legibilidad del código, para todos los posts

Se agregó durante la implementación, al verificar los tutoriales en modo claro.

- **Bloques sin resaltado.** Shiki pone el fondo oscuro y el color del texto en el `<pre>`, como estilo en línea. La regla `.post-content code` fija el color con `ink-100`, que en modo claro es un gris oscuro: el texto sin resaltado quedaba en `rgb(31, 41, 55)` sobre `rgb(13, 17, 23)`. La corrección es que `pre code` herede el color de su `<pre>`.
- **Ligaduras.** Inter y JetBrains Mono reemplazan secuencias como `<=>` y `->` por flechas. Se desactivan en `.post-content code` con `font-variant-ligatures: none`.
- **Por qué para todos los posts:** el defecto está en reglas compartidas y afecta igual a cualquier categoría. Limitarlo a los tutoriales dejaría el mismo error en el resto.
- **Qué no cubre:** un tema claro para los bloques de código. El fondo sigue oscuro en los dos modos.

## Risks / Trade-offs

- **[Los títulos fijos resultan rígidos para un tutorial conceptual]** → `reranking-rag-precision` es el caso más exigente y se adapta en este cambio. Si no admite tres pasos reales, se cambia su categoría en lugar de forzar la estructura; eso se decide al adaptarlo.
- **[Un tutorial se republica antes de que el CSS esté desplegado]** → los `<aside>` se verían sin estilo, aunque legibles. Mitigación: el plan de migración ordena primero el código y después el contenido.
- **[La animación del fondo de los `h2` distrae en tutoriales con muchas secciones]** → duración corta y un solo recorrido por título; se revisa a ojo en el tutorial de Muse, que tiene 13 secciones.
- **[El límite de 80 palabras marca falsos positivos]** → la prueba ignora bloques de código, tablas, listas, figuras y HTML en línea; solo cuenta párrafos de prosa.
- **[El fondo de los `h2` cambia el contraste del título]** → con una opacidad de 0.12 el cambio es mínimo, pero se mide en ambos modos como parte de las tareas.
- **[20 de los 24 tutoriales viven solo en la base de datos y no pasan por la prueba]** → reciben la presentación, pero siguen sin la estructura estándar. Mitigación: un cambio posterior los exporta a archivos fuente y los adapta por tandas, una vez visto el formato en producción.
- **[Los estilos nuevos se aplican a 20 tutoriales que no se revisaron uno por uno]** → las reglas solo tocan títulos, enlaces y figuras, y se comprobó uno de ellos (`construir-rag-langchain`). La verificación en producción incluye una muestra de los 20.

## Migration Plan

1. Implementar el atributo de categoría, los estilos y las pruebas. Verificar en local con `npm test` y `npm run build`.
2. Adaptar los cuatro tutoriales en `src/content/posts/` hasta que la prueba de estructura pase.
3. Con aprobación explícita del usuario: commit y push a GitHub (spec `deployment`).
4. Después del push, republicar cada tutorial con `scripts/update-post.ts <slug>`. Cada ejecución dispara el rebuild, que ya construye el commit nuevo.
5. Verificar en producción los cuatro tutoriales y un post de otra categoría.

**Rollback:** revertir el commit y hacer push. Los `<aside>` que queden en el contenido se muestran como párrafos normales, así que no hace falta restaurar la base de datos de inmediato.

## Open Questions

- ¿Conviene aplicar más adelante los estilos de figura a todas las categorías? El post de Gemini 4 también usa `<figure>`. No cambia este diseño: bastaría con quitar el filtro de categoría de esas reglas.
