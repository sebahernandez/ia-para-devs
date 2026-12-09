# post-content Specification

## Purpose
Define los estándares editoriales que debe cumplir el contenido de los posts del blog para garantizar una voz consistente. Cubre el idioma, la exactitud de los datos, el crédito de videos de terceros, los metadatos obligatorios y la estructura estándar de los tutoriales.

## Requirements

### Requirement: Los posts deben escribirse en español neutral

Todo post del blog SHALL estar escrito en español neutral, entendible en toda Hispanoamérica y España, sin adoptar el acento, dialecto ni los regionalismos de un país en particular. La regla aplica al título, la descripción y el cuerpo (`content_md`) del post.

En la práctica, español neutral significa:
- Usar la segunda persona con "tú" (SHALL NOT usar voseo, p. ej. "vos tenés").
- Evitar modismos o jerga locales cuando exista una alternativa neutra equivalente.
- Preferir vocabulario comprensible en cualquier país hispanohablante.
- Los términos técnicos en inglés (p. ej. nombres de productos, APIs) se mantienen en inglés; la regla aplica a la prosa en español que los rodea.

#### Scenario: Post redactado en español neutral

- **WHEN** se redacta o genera un post nuevo
- **THEN** su título, descripción y cuerpo usan español neutral con "tú" y sin regionalismos de un país específico

#### Scenario: Post con regionalismos o voseo

- **WHEN** un post usa voseo, modismos locales o el acento de un país en particular (p. ej. "vos tenés que fijarte en el laburo")
- **THEN** no cumple el estándar y debe reescribirse en español neutral antes de publicarse

#### Scenario: Términos técnicos en inglés

- **WHEN** un post menciona nombres de productos, tecnologías o términos técnicos que no tienen traducción establecida (p. ej. "endpoint", "GPT-6")
- **THEN** esos términos se mantienen en inglés y la prosa que los rodea sigue en español neutral

### Requirement: Los datos de un post se verifican contra sus fuentes

Todo dato fáctico de un post (fechas, precios, cifras, benchmarks, disponibilidad) SHALL coincidir con una fuente consultada al redactarlo. Un dato que no pueda confirmarse SHALL omitirse o declararse como no conocido; SHALL NOT aproximarse ni inventarse.

#### Scenario: Dato confirmado

- **WHEN** el post afirma una fecha, un precio o una cifra
- **THEN** ese dato coincide con la fuente consultada para el post

#### Scenario: Dato no publicado o no confirmable

- **WHEN** un dato relevante no ha sido publicado o no puede confirmarse en las fuentes
- **THEN** el post lo omite o dice que aún no se conoce

#### Scenario: Cifras reportadas por el fabricante

- **WHEN** el post muestra benchmarks o cifras publicadas por la propia empresa que lanza el producto
- **THEN** el post atribuye esas cifras a esa empresa en lugar de presentarlas como mediciones independientes

### Requirement: Los videos de terceros llevan crédito y nota de autorización

Cuando un post incrusta un video de otra persona, SHALL mostrar justo debajo una nota en texto más pequeño que el cuerpo con el nombre de su creador, un enlace a su canal y la indicación de que se comparte con su autorización.

#### Scenario: Video incrustado con crédito

- **WHEN** se abre un post que incrusta un video de un tercero
- **THEN** debajo del video aparece la nota con el nombre del creador, el enlace a su canal y la mención de autorización

#### Scenario: Video sin autorización

- **WHEN** no se cuenta con la autorización del creador
- **THEN** el video no se incrusta en el post

### Requirement: Todo post lleva sus metadatos completos

Todo post SHALL tener título, descripción para SEO y redes, fecha de publicación, una categoría existente del blog y al menos un tag.

#### Scenario: Metadatos completos

- **WHEN** se prepara un post para publicar
- **THEN** tiene título, descripción, fecha de publicación, una categoría existente y al menos un tag

#### Scenario: Categoría que no existe

- **WHEN** el post indica una categoría que el blog no tiene
- **THEN** no cumple el estándar y debe corregirse antes de publicarse

### Requirement: Los tutoriales siguen una estructura estándar

Todo post de la categoría `tutorial` SHALL organizarse en este orden: una introducción breve que diga qué va a lograr el lector, una sección de resumen, una sección de requisitos, los pasos, una sección de cierre y, cuando el tutorial usa fuentes externas, una sección de fuentes al final.

#### Scenario: Tutorial con la estructura completa

- **WHEN** se prepara un tutorial para publicar
- **THEN** tiene, en este orden, introducción, resumen, requisitos, pasos y cierre

#### Scenario: Tutorial sin resumen o sin requisitos

- **WHEN** a un tutorial le falta la sección de resumen o la de requisitos
- **THEN** no cumple el estándar y debe corregirse antes de publicarse

#### Scenario: Tutorial basado en fuentes externas

- **WHEN** un tutorial toma datos de fuentes externas
- **THEN** termina con una sección de fuentes que las enlaza

### Requirement: Los pasos de un tutorial van numerados y en orden

Cada paso de un tutorial SHALL tener su propio título de sección con el formato "Paso N: acción", donde N empieza en 1 y avanza de uno en uno según el orden de lectura. Un tutorial SHALL tener al menos tres pasos. Entre los pasos pueden intercalarse otras secciones.

#### Scenario: Pasos numerados de forma consecutiva

- **WHEN** se revisan los títulos de sección de un tutorial
- **THEN** los pasos aparecen como "Paso 1", "Paso 2", "Paso 3" y así sucesivamente, sin saltos ni repeticiones

#### Scenario: Numeración con saltos

- **WHEN** un tutorial pasa de "Paso 2" a "Paso 4"
- **THEN** no cumple el estándar y la numeración debe corregirse

#### Scenario: Secciones intercaladas entre pasos

- **WHEN** un tutorial incluye una sección que no es un paso entre dos pasos
- **THEN** la numeración de los pasos continúa donde quedó

### Requirement: Los párrafos de un tutorial son cortos

Ningún párrafo de prosa de un tutorial SHALL superar las 80 palabras. Una idea que necesite más espacio SHALL dividirse en varios párrafos, en una lista o en un bloque destacado.

#### Scenario: Párrafo dentro del límite

- **WHEN** un párrafo de un tutorial tiene 80 palabras o menos
- **THEN** cumple el estándar

#### Scenario: Párrafo demasiado largo

- **WHEN** un párrafo de un tutorial supera las 80 palabras
- **THEN** no cumple el estándar y debe dividirse antes de publicarse

### Requirement: Cada paso incluye un ejemplo concreto

Cada paso de un tutorial SHALL incluir al menos un ejemplo concreto de lo que explica: un bloque de código, un comando, un prompt, una ruta de menú o un caso real con su resultado.

#### Scenario: Paso con ejemplo

- **WHEN** se lee un paso de un tutorial
- **THEN** el paso muestra al menos un ejemplo concreto que el lector puede reproducir

#### Scenario: Paso solo con explicación

- **WHEN** un paso explica qué hacer pero no muestra ningún ejemplo
- **THEN** no cumple el estándar y debe completarse antes de publicarse

### Requirement: Todo tutorial incluye al menos un diagrama

Todo tutorial SHALL incluir al menos un diagrama original que explique un concepto o un flujo. Cada diagrama SHALL llevar una leyenda visible y una descripción en texto para lectores de pantalla, y SHALL leerse correctamente en modo claro y en modo oscuro.

#### Scenario: Tutorial con diagrama

- **WHEN** se prepara un tutorial para publicar
- **THEN** contiene al menos un diagrama con leyenda y con descripción en texto

#### Scenario: Diagrama en ambos modos

- **WHEN** se abre el tutorial en modo claro y luego en modo oscuro
- **THEN** todos los textos y líneas del diagrama se distinguen del fondo en los dos modos

#### Scenario: Tutorial sin diagrama

- **WHEN** un tutorial no contiene ningún diagrama
- **THEN** no cumple el estándar y debe agregarse uno antes de publicarse

### Requirement: Los tutoriales usan bloques destacados para consejos y advertencias

Todo tutorial SHALL incluir al menos un bloque destacado. Los consejos, las advertencias y los ejemplos que interrumpen el hilo de un paso SHALL escribirse como bloque destacado del tipo correspondiente y no como texto corrido. Cada bloque SHALL empezar con una etiqueta de texto que diga su tipo.

#### Scenario: Advertencia dentro de un paso

- **WHEN** un paso necesita avisar de un riesgo o de un error frecuente
- **THEN** el aviso se escribe como bloque de advertencia que empieza con su etiqueta

#### Scenario: Tutorial sin bloques destacados

- **WHEN** un tutorial no contiene ningún bloque destacado
- **THEN** no cumple el estándar y debe agregarse al menos uno antes de publicarse
