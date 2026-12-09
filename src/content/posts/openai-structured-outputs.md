---
title: 'Structured Outputs de OpenAI: JSON garantizado sin parsear texto libre'
description: >-
  Con Structured Outputs, los modelos de OpenAI pueden garantizar que su salida
  se ajuste exactamente a un schema JSON. Cómo implementarlo, cuándo usarlo y qué
  diferencia hay con el modo JSON anterior.
pubDate: '2025-07-28'
category: tutorial
tags:
  - openai
  - structured-outputs
  - json
  - tutorial
author: slagosdev
---

Extraer información estructurada de texto con LLMs siempre tuvo el mismo problema: el modelo genera JSON casi correcto casi siempre, pero el "casi" es suficiente para que tu aplicación falle en producción. Structured Outputs de OpenAI, lanzado en agosto de 2024, resuelve esto con una garantía fuerte.

En esta guía vas a comparar los dos modos, definir un schema en Python y en TypeScript, y obtener un objeto ya tipado a partir de texto libre.

## Resumen en 30 segundos

- **Qué resuelve:** el modo JSON garantiza JSON válido, pero no tu schema. Structured Outputs garantiza campos existentes, tipos correctos y ningún campo extra.
- **Cómo se usa:** pasas una clase Pydantic (Python, `text_format`) o un schema Zod (TypeScript, `zodTextFormat`) a `responses.parse`.
- **Requisito:** un modelo reciente. La guía oficial usa `gpt-6.2-astra` en sus ejemplos y lo recomienda para proyectos nuevos.
- **Para qué sirve:** extracción de documentos, clasificación con metadatos, transformación de formatos y validación con razonamiento.

## Qué necesitas

- Python con los paquetes `openai` y `pydantic`, o TypeScript con `openai` y `zod`.
- Una API key de OpenAI configurada para el cliente `OpenAI()`. Mantenla fuera del repositorio.
- Acceso a `gpt-6.2-astra` o a otro modelo reciente que admita Structured Outputs.
- Nociones básicas de clases Pydantic o de schemas Zod.

<figure>
<svg viewBox="0 0 480 340" width="100%" role="img" aria-labelledby="so-title so-desc" style="max-width:480px;font-family:inherit">
<title id="so-title">Del schema al objeto tipado</title>
<desc id="so-desc">Flujo de cuatro pasos de arriba abajo. Defines el schema con Pydantic o Zod. Llamas a responses.parse con ese schema como formato de texto. El modelo responde con los campos y tipos del schema. Lees el objeto ya tipado en output_parsed.</desc>
<defs><marker id="so-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="currentColor"/></marker></defs>
<rect x="60" y="10" width="360" height="56" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.5"/>
<text x="240" y="33" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">1. Defines el schema</text>
<text x="240" y="53" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">clase Pydantic o schema Zod</text>
<line x1="240" y1="66" x2="240" y2="93" stroke="currentColor" stroke-width="1.5" marker-end="url(#so-arrow)"/>
<rect x="60" y="96" width="360" height="56" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.5"/>
<text x="240" y="119" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">2. Llamas a parse</text>
<text x="240" y="139" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">text_format con tu schema</text>
<line x1="240" y1="152" x2="240" y2="179" stroke="currentColor" stroke-width="1.5" marker-end="url(#so-arrow)"/>
<rect x="60" y="182" width="360" height="56" rx="8" style="fill:rgb(var(--tutorial-accent, 0 151 167) / 0.14);stroke:rgb(var(--tutorial-accent, 0 151 167))"/>
<text x="240" y="205" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">3. El modelo responde</text>
<text x="240" y="225" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">campos y tipos del schema</text>
<line x1="240" y1="238" x2="240" y2="265" stroke="currentColor" stroke-width="1.5" marker-end="url(#so-arrow)"/>
<rect x="60" y="268" width="360" height="56" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.5"/>
<text x="240" y="291" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">4. Lees el resultado</text>
<text x="240" y="311" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">objeto tipado en output_parsed</text>
</svg>
<figcaption><small>De definir el schema a leer el objeto tipado. Elaboración propia.</small></figcaption>
</figure>

## Paso 1: Comparar el modo JSON con Structured Outputs

El modo JSON de OpenAI (disponible desde 2023) garantiza que la respuesta es JSON válido. No garantiza que se ajuste a tu schema específico.

Para un mismo schema con `nombre` y `edad`, estas son las salidas posibles:

```text
Modo JSON:           {"nombre": "Ana", "edad": "25"}
Modo JSON:           {"name": "Ana", "years": 25}
Structured Outputs:  {"nombre": "Ana", "edad": 25}
```

**Modo JSON**: el modelo puede devolver la edad como texto o inventar nombres de campos.

**Structured Outputs**: la salida es exactamente la de tu schema. Los campos existen, los tipos son correctos, no hay campos extra.

## Paso 2: Implementar con el SDK de Python

Defines `DatosPersona` como clase Pydantic y la pasas como `text_format` a `client.responses.parse`, la Responses API que usa hoy la guía oficial. El resultado ya validado queda en `output_parsed`.

```python
from pydantic import BaseModel
from openai import OpenAI

client = OpenAI()

class DatosPersona(BaseModel):
    nombre: str
    edad: int
    email: str
    experiencia_años: float

response = client.responses.parse(
    model="gpt-6.2-astra",
    input=[
        {
            "role": "user",
            "content": "Extrae los datos del siguiente CV: Ana García, 28 años, ana@example.com, 4.5 años en desarrollo backend."
        }
    ],
    text_format=DatosPersona,
)

persona = response.output_parsed
print(persona.nombre)  # "Ana García"
print(persona.edad)    # 28
```

<aside class="callout" data-type="warning">

**Cuidado:** el ejemplo usa `gpt-6.2-astra`, el modelo de los ejemplos de la guía oficial. Structured Outputs no está disponible en todos los modelos: comprueba en la guía que el tuyo lo admite.

</aside>

## Paso 3: Implementar con TypeScript y Zod

Aquí el schema es un objeto Zod. `zodTextFormat` lo convierte en el formato de texto de la llamada (`text.format`) y recibe como segundo argumento el nombre `'datos_persona'`.

```typescript
import OpenAI from 'openai';
import { zodTextFormat } from 'openai/helpers/zod';
import { z } from 'zod';

const client = new OpenAI();

const DatosPersona = z.object({
  nombre: z.string(),
  edad: z.number().int(),
  email: z.email(),
  experiencia_años: z.number(),
});

const response = await client.responses.parse({
  model: 'gpt-6.2-astra',
  input: [
    {
      role: 'user',
      content: 'Extrae los datos: Ana García, 28 años, ana@example.com, 4.5 años backend.'
    }
  ],
  text: { format: zodTextFormat(DatosPersona, 'datos_persona') },
});

const persona = response.output_parsed;
// persona está tipado como { nombre: string, edad: number, email: string, ... } | null
```

<aside class="callout" data-type="tip">

**Consejo:** empieza con un schema pequeño y pruébalo con un texto corto antes de añadir campos. La guía oficial fija un máximo de 5000 propiedades de objeto y 10 niveles de anidación.

</aside>

## Casos de uso más comunes

**Extracción de información de documentos**: facturas, contratos, CVs, tickets de soporte.

**Clasificación con metadatos**: no solo la etiqueta, sino confianza, razonamiento y campos adicionales.

**Transformación de formatos**: convertir texto no estructurado a objetos para guardar en base de datos.

**Validación con razonamiento**: pedir al modelo que evalúe y justifique.

## Limitaciones

- No disponible en todos los modelos: la guía oficial lo ofrece en los modelos recientes y recomienda `gpt-6.2-astra` para proyectos nuevos
- Un schema admite como máximo 5000 propiedades de objeto y 10 niveles de anidación
- El modelo puede devolver `null` en campos opcionales aunque haya información disponible
- Para casos con mucha ambigüedad, el modelo puede elegir interpretar el schema de formas inesperadas

## Qué sigue

- Lleva el patrón a casos más complejos con [structured outputs avanzado](/blog/structured-outputs-avanzado/).
- Revisa qué garantiza el schema y dónde sigue fallando en [structured outputs y JSON Schema](/blog/structured-outputs-json-schema/).
- Prueba el mismo schema con textos distintos para ver cómo se comporta con casos ambiguos.

## Fuentes

- [Documentación oficial de Structured Outputs de OpenAI](https://developers.openai.com/api/docs/guides/structured-outputs).
- [Migrar a la Responses API](https://developers.openai.com/api/docs/guides/migrate-to-responses).
- [Documentación de Zod](https://zod.dev/api).
- Blog de lanzamiento de agosto 2024.
