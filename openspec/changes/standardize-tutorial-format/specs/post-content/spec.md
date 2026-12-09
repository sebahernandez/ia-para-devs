# Spec Delta

## ADDED Requirements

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
