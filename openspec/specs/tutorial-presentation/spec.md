# tutorial-presentation Specification

## Purpose
Define cómo muestra el sitio el cuerpo de los posts de la categoría `tutorial`, para que se distingan del resto de los posts y sean fáciles de recorrer. Cubre títulos, enlaces, bloques destacados, figuras y animaciones.

## Requirements

### Requirement: La presentación de tutorial aplica solo a la categoría tutorial

El sitio SHALL aplicar la presentación descrita en esta spec únicamente al cuerpo de los posts cuya categoría es `tutorial`. Los posts de otras categorías SHALL conservar su presentación actual, con la única excepción de la legibilidad del código, que aplica a todos los posts.

#### Scenario: Post de la categoría tutorial

- **WHEN** se abre un post cuya categoría es `tutorial`
- **THEN** su cuerpo se muestra con la presentación de tutorial

#### Scenario: Post de otra categoría

- **WHEN** se abre un post de una categoría distinta de `tutorial`
- **THEN** sus títulos, enlaces y figuras se ven igual que antes de este cambio

### Requirement: Los títulos de sección llevan un fondo de marcado

En un tutorial, cada título de sección de segundo nivel SHALL mostrarse con un fondo de marcado en el color de la categoría `tutorial`. El texto del título SHALL mantener un contraste de al menos 4.5:1 contra ese fondo, en modo claro y en modo oscuro.

#### Scenario: Título de sección en modo oscuro

- **WHEN** se abre un tutorial en modo oscuro
- **THEN** cada título de sección aparece con el fondo de marcado y su texto se lee con contraste de al menos 4.5:1

#### Scenario: Título de sección en modo claro

- **WHEN** se abre un tutorial en modo claro
- **THEN** cada título de sección aparece con el fondo de marcado y su texto se lee con contraste de al menos 4.5:1

### Requirement: Los enlaces del cuerpo usan el color de la categoría

En un tutorial, los enlaces del cuerpo SHALL mostrarse en el color de la categoría `tutorial` y SHALL conservar el subrayado, de modo que no se distingan solo por el color. El color del enlace SHALL tener un contraste de al menos 4.5:1 contra el fondo de la página, en modo claro y en modo oscuro.

#### Scenario: Enlace en el cuerpo de un tutorial

- **WHEN** un tutorial contiene un enlace en su cuerpo
- **THEN** el enlace se muestra subrayado y en el color de la categoría

#### Scenario: Contraste del enlace en modo claro

- **WHEN** se abre un tutorial en modo claro
- **THEN** el color del enlace tiene un contraste de al menos 4.5:1 contra el fondo de la página

### Requirement: Los bloques destacados se distinguen del texto

El sitio SHALL mostrar tres tipos de bloque destacado dentro de un tutorial: consejo, advertencia y ejemplo. Cada bloque SHALL verse separado del texto que lo rodea y SHALL distinguirse de los otros tipos por algo más que el color (por ejemplo, su etiqueta de texto). El contenido del bloque SHALL admitir el mismo formato que el resto del cuerpo: negritas, enlaces, listas y código.

#### Scenario: Bloque de consejo

- **WHEN** un tutorial incluye un bloque de consejo
- **THEN** el bloque aparece separado del texto, con el estilo de consejo y su etiqueta visible

#### Scenario: Bloque de advertencia

- **WHEN** un tutorial incluye un bloque de advertencia
- **THEN** el bloque aparece con un estilo distinto al de consejo y su etiqueta visible

#### Scenario: Formato dentro de un bloque

- **WHEN** un bloque destacado contiene negritas, un enlace o código
- **THEN** ese contenido se muestra con el mismo formato que tendría en el cuerpo del tutorial

### Requirement: Las figuras y sus leyendas tienen estilo propio

En un tutorial, cada figura (diagrama, imagen o video) SHALL mostrarse centrada y separada del texto, y su leyenda SHALL verse en un tamaño menor que el cuerpo y en un tono más suave. La figura SHALL ajustarse al ancho de la pantalla sin provocar desplazamiento horizontal de la página.

#### Scenario: Diagrama con leyenda

- **WHEN** un tutorial incluye un diagrama con leyenda
- **THEN** el diagrama aparece centrado y la leyenda debajo, en texto más pequeño y más suave que el cuerpo

#### Scenario: Figura en pantalla de teléfono

- **WHEN** se abre un tutorial en una pantalla de 375 px de ancho
- **THEN** las figuras se ajustan al ancho disponible y la página no se desplaza horizontalmente

### Requirement: El código se lee en ambos modos y se muestra literal

El texto de un bloque de código SHALL tener un contraste de al menos 4.5:1 contra el fondo del bloque, en modo claro y en modo oscuro, tenga o no resaltado de sintaxis. El código, en línea o en bloque, SHALL mostrarse con los mismos caracteres con que fue escrito, sin que la tipografía los reemplace por otros símbolos.

#### Scenario: Bloque sin resaltado en modo claro

- **WHEN** se abre en modo claro un post con un bloque de código sin resaltado de sintaxis
- **THEN** el texto del bloque se lee con un contraste de al menos 4.5:1 contra su fondo

#### Scenario: Operador escrito en código

- **WHEN** un post escribe el operador `<=>` como código
- **THEN** se muestran los tres caracteres `<`, `=` y `>`, y no una flecha

### Requirement: Las animaciones son sutiles y respetan la preferencia de movimiento

El sitio SHALL animar de forma sutil la aparición de los títulos de sección, las figuras y los bloques destacados de un tutorial a medida que se recorre la página. Cuando la persona pidió reducir el movimiento en su sistema, el sitio SHALL NOT reproducir esas animaciones.

#### Scenario: Recorrido con animaciones

- **WHEN** una persona sin preferencia de movimiento reducido recorre un tutorial en un navegador compatible
- **THEN** los títulos de sección, las figuras y los bloques destacados aparecen con una animación breve

#### Scenario: Movimiento reducido

- **WHEN** la persona tiene activada la preferencia de reducir el movimiento
- **THEN** el contenido aparece sin animaciones

### Requirement: El contenido nunca depende de una animación para verse

Todo el contenido de un tutorial SHALL ser visible aunque las animaciones no se ejecuten, ya sea porque el navegador no las admite, porque JavaScript está desactivado o porque la persona pidió reducir el movimiento.

#### Scenario: Navegador sin soporte de animaciones

- **WHEN** se abre un tutorial en un navegador que no admite las animaciones usadas
- **THEN** todos los títulos, figuras y bloques destacados se ven completos y sin animación

#### Scenario: JavaScript desactivado

- **WHEN** se abre un tutorial con JavaScript desactivado
- **THEN** todo el contenido del tutorial es visible
