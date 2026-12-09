# Proposal

## Why

Los tutoriales del blog no comparten una estructura ni una presentación propia. Hay 24 publicados: cuatro tienen archivo fuente en el repositorio y los otros 20 viven solo en la base de datos. De los cuatro con archivo fuente, solo uno tiene resumen, diagramas y video; los otros tres son texto y código sin apoyo visual. Además, el sitio muestra un tutorial igual que cualquier otro post: títulos sin decoración, enlaces del mismo color que el texto y figuras sin estilo.

El resultado es que un tutorial largo se lee como un bloque continuo. Queremos que todos se vean profesionales y sean fáciles de recorrer, para que las personas se interesen en leerlos completos.

## What Changes

- **Estructura estándar de tutorial.** Todo post de la categoría `tutorial` sigue el mismo orden: introducción breve, resumen, requisitos, pasos numerados, cierre y fuentes.
- **Textos divididos.** Los párrafos de un tutorial son cortos y cada paso trae al menos un ejemplo concreto (código, prompt o caso real).
- **Diagramas.** Cada tutorial incluye al menos un diagrama original, legible en modo claro y oscuro.
- **Bloques destacados.** Se agregan tres bloques para separar del texto los consejos, las advertencias y los ejemplos.
- **Presentación propia en el sitio.** En los posts de la categoría `tutorial`:
  - Los títulos de sección llevan un fondo de marcado con el color de la categoría.
  - Los enlaces del cuerpo usan el color de la categoría.
  - Las figuras y sus leyendas tienen estilo propio.
  - Hay animaciones sutiles al recorrer la página, que se desactivan si la persona pidió reducir el movimiento.
- **Verificación automática.** Una prueba revisa que los tutoriales con archivo fuente cumplan la estructura.
- **Adaptación de los cuatro tutoriales con archivo fuente** al nuevo estándar, y su republicación.
- **Los otros 20 tutoriales** reciben la presentación nueva de inmediato, porque depende solo del sitio. Su contenido se adapta al estándar en un cambio posterior, por tandas.

- **Código legible.** Se corrigen dos defectos que ya existían y que afectan sobre todo a los tutoriales: los bloques de código sin resaltado se veían oscuros sobre fondo oscuro en modo claro, y la tipografía convertía operadores como `<=>` en flechas.

El cambio no agrega dependencias. Los posts de otras categorías conservan su presentación, salvo por la corrección del código, que aplica a todos.

## Capabilities

### New Capabilities

- `tutorial-presentation`: cómo muestra el sitio el cuerpo de un post de la categoría `tutorial` (títulos con fondo de marcado, enlaces con color, bloques destacados, figuras, animaciones y su comportamiento en modo claro, oscuro y con movimiento reducido).

### Modified Capabilities

- `post-content`: se agregan los requisitos editoriales de los tutoriales (estructura estándar, párrafos cortos, ejemplos por paso, al menos un diagrama y uso de bloques destacados). Los requisitos existentes no cambian.

## Impact

- **Código**
  - `src/layouts/PostLayout.astro`: el contenedor del cuerpo expone la categoría del post.
  - `src/styles/global.css`: estilos nuevos, limitados a los tutoriales.
  - `tests/`: pruebas nuevas para el renderizado de los bloques destacados y para la estructura de los tutoriales.
- **Contenido**
  - Los cuatro archivos de `src/content/posts/` con `category: tutorial` se reescriben parcialmente y se republican con `scripts/update-post.ts`.
- **Base de datos:** sin cambios de esquema. Solo se actualiza el contenido de los cuatro posts.
- **Dependencias:** ninguna nueva.
- **Deploy:** requiere aprobación explícita, con push a GitHub antes del rebuild (ver spec `deployment`).
- **Fuera de alcance**
  - Posts de otras categorías.
  - Índice automático de secciones.
  - Tema claro para los bloques de código.
  - Adaptar el contenido de los 20 tutoriales que viven solo en la base de datos. Reciben la presentación nueva, pero la prueba de estructura no los revisa porque no tienen archivo fuente. Hasta el cambio posterior, no cumplen los requisitos nuevos de `post-content`.
