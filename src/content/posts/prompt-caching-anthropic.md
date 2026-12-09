---
title: 'Prompt caching en Anthropic: cómo ahorrar 90% en costes con contexto estático'
description: >-
  El caching de Anthropic permite reutilizar contexto largo entre llamadas. Guía
  de implementación con TypeScript para system prompts, documentos de referencia
  y herramientas definidas.
pubDate: '2025-08-28'
category: tutorial
tags:
  - anthropic
  - optimización
  - costes
  - tutorial
author: slagosdev
---

El prompt caching de Anthropic resuelve un problema concreto: si tienes un system prompt largo o un documento de referencia que envías en cada llamada, estás pagando por tokenizar ese contexto en cada request. Con caching, lo tokenizas una vez y las llamadas posteriores cuestan 90% menos para esa parte.

En esta guía vas a cachear un system prompt, un documento de referencia y las definiciones de herramientas, y a comprobar que la caché funcionó.

## Resumen en 30 segundos

- **Qué resuelve:** dejas de pagar por tokenizar el mismo contexto largo en cada llamada.
- **Cómo:** marcas un fragmento con `cache_control: { type: "ephemeral" }`. Se guarda durante 5 minutos (renovable).
- **Precio:** las lecturas de caché cuestan $0.30 por millón de tokens en lugar de $3. La primera llamada cuesta $3.75.
- **Cuándo:** system prompts de más de 1.000 tokens que se usan con frecuencia.

## Qué necesitas

- TypeScript con el paquete `@anthropic-ai/sdk` y una API key de Anthropic. Si es tu primera vez, empieza por [primeros pasos con la API de Anthropic](/blog/primeros-pasos-anthropic-api/).
- Un contexto largo y estable: un system prompt, un documento de referencia o definiciones de herramientas.
- Para el Paso 2, un archivo `especificacion.md` y `fs` importado en tu código.

## Cómo funciona

Marcas un fragmento del prompt con `cache_control: { type: "ephemeral" }`. En la primera llamada, Anthropic tokeniza ese fragmento y lo guarda en caché durante 5 minutos (renovable). En las llamadas siguientes dentro de esa ventana, cobran $0.30 por millón de tokens en lugar de $3.

La primera llamada (cache miss) cuesta $3.75 por millón de tokens de entrada, un poco más que el precio estándar. Pero si haces varias llamadas en 5 minutos con el mismo contexto, el ahorro es inmediato.

<figure>
<svg viewBox="0 0 480 334" width="100%" role="img" aria-labelledby="pc-title pc-desc" style="max-width:480px;font-family:inherit">
<title id="pc-title">Cómo funciona el prompt caching</title>
<desc id="pc-desc">Flujo de cuatro pasos de arriba abajo. Marcas un fragmento del prompt con cache_control de tipo ephemeral. En la primera llamada, un cache miss, Anthropic lo tokeniza y lo guarda por 5 minutos renovables a 3,75 dólares por millón de tokens de entrada. En las llamadas siguientes de esa ventana se cobran 0,30 dólares por millón en lugar de 3.</desc>
<defs><marker id="pc-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="currentColor"/></marker></defs>
<rect x="60" y="10" width="360" height="56" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.5"/>
<text x="240" y="33" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">1. Marcas el fragmento</text>
<text x="240" y="53" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">cache_control: ephemeral</text>
<line x1="240" y1="66" x2="240" y2="93" stroke="currentColor" stroke-width="1.5" marker-end="url(#pc-arrow)"/>
<rect x="60" y="96" width="360" height="56" rx="8" style="fill:rgb(var(--tutorial-accent, 0 151 167) / 0.14);stroke:rgb(var(--tutorial-accent, 0 151 167))"/>
<text x="240" y="119" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">2. Primera llamada</text>
<text x="240" y="139" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">cache miss: $3.75 por millón</text>
<line x1="240" y1="152" x2="240" y2="179" stroke="currentColor" stroke-width="1.5" marker-end="url(#pc-arrow)"/>
<rect x="60" y="182" width="360" height="56" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.5"/>
<text x="240" y="205" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">3. Caché activa</text>
<text x="240" y="225" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">5 minutos, renovable</text>
<line x1="240" y1="238" x2="240" y2="265" stroke="currentColor" stroke-width="1.5" marker-end="url(#pc-arrow)"/>
<rect x="60" y="268" width="360" height="56" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.5"/>
<text x="240" y="291" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">4. Llamadas siguientes</text>
<text x="240" y="311" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">$0.30 por millón en lugar de $3</text>
</svg>
<figcaption><small>Qué ocurre con el fragmento marcado en cada llamada. Elaboración propia.</small></figcaption>
</figure>

## Paso 1: Cachear el system prompt

El system prompt se pasa como una lista de bloques de texto. Añade `cache_control` al bloque que quieres reutilizar. El mensaje del usuario es lo único que cambia entre llamadas.

```typescript
import Anthropic from '@anthropic-ai/sdk';

const client = new Anthropic();

const SYSTEM_PROMPT = `
  Eres un asistente técnico especializado en React y TypeScript.
  
  Sigue estas guías de estilo:
  - Usa componentes funcionales, nunca clases
  - Los hooks personalizados empiezan con 'use'
  - Tipar siempre con TypeScript estricto
  - Documenta los props con JSDoc
  
  [...documento de guías de estilo muy largo...]
`;

const response = await client.messages.create({
  model: 'claude-3-5-sonnet-20241022',
  max_tokens: 1024,
  system: [
    {
      type: 'text',
      text: SYSTEM_PROMPT,
      cache_control: { type: 'ephemeral' }  // Cachea este bloque
    }
  ],
  messages: [
    { role: 'user', content: '¿Cómo creo un hook para fetch de datos?' }
  ]
});
```

<aside class="callout" data-type="tip">

**Consejo:** el texto `[...documento de guías de estilo muy largo...]` del ejemplo es un marcador. El caching solo compensa si ese contenido es largo y se repite entre llamadas.

</aside>

## Paso 2: Cachear documentos de referencia en el prompt de usuario

Aquí el documento se lee de un archivo y se incluye en el mensaje del usuario como un bloque `text` con `cache_control`. La pregunta va en un segundo bloque, sin `cache_control`, de modo que solo se cachea el documento. El fragmento supone que `fs` ya está importado.

```typescript
const documentoEspecificacion = await fs.readFile('especificacion.md', 'utf-8');

const response = await client.messages.create({
  model: 'claude-3-5-sonnet-20241022',
  max_tokens: 2048,
  messages: [
    {
      role: 'user',
      content: [
        {
          type: 'text',
          text: `Aquí está la especificación del proyecto:\n\n${documentoEspecificacion}`,
          cache_control: { type: 'ephemeral' }
        },
        {
          type: 'text',
          text: '¿Cuáles son los endpoints de autenticación definidos?'
        }
      ]
    }
  ]
});
```

## Paso 3: Cachear definiciones de herramientas

Si usas muchas herramientas con definiciones largas, marca solo la última con `cache_control`. Según el comentario del código, eso cachea todo el bloque. El `map` añade la marca únicamente cuando `i` es el último índice.

```typescript
const tools = [
  {
    name: 'consultar_base_datos',
    description: 'Ejecuta consultas SQL...',
    input_schema: { /* schema largo */ },
  },
  // ... más herramientas
];

const response = await client.messages.create({
  model: 'claude-3-5-sonnet-20241022',
  max_tokens: 1024,
  tools: tools.map((tool, i) => ({
    ...tool,
    // Marcar el último tool para cachear todo el bloque
    ...(i === tools.length - 1 ? { cache_control: { type: 'ephemeral' } } : {})
  })),
  messages: [{ role: 'user', content: 'Lista los usuarios activos' }]
});
```

## Paso 4: Verificar si el cache funcionó

El objeto `usage` de la respuesta incluye tokens de entrada, de creación de caché y de lectura de caché. Imprímelos tras cada llamada. El `{ ... }` del ejemplo representa los parámetros de una llamada como las anteriores.

```typescript
const response = await client.messages.create({ ... });

console.log({
  input_tokens: response.usage.input_tokens,
  cache_creation_tokens: response.usage.cache_creation_input_tokens,
  cache_read_tokens: response.usage.cache_read_input_tokens,
});

// Si cache_read_tokens > 0, el cache funcionó
```

Si `cache_read_tokens` es mayor que 0, el cache funcionó.

## Cuándo vale la pena implementarlo

- System prompts de más de 1.000 tokens que se usan frecuentemente
- Documentos de referencia que se incluyen en múltiples llamadas
- Conversaciones con contexto fijo largo que se reutiliza
- Definiciones de herramientas extensas

<aside class="callout" data-type="warning">

**Cuidado:** con menos de 1.000 tokens el ahorro es mínimo. Para llamadas únicas también.

</aside>

## Qué sigue

- Combina el caching con [tool use](/blog/llamar-herramientas-claude/) cuando tus definiciones de herramientas sean largas.
- Muestra la respuesta mientras se genera con [streaming](/blog/streaming-respuestas-llm/).
- Mide el ahorro real comparando `cache_creation_tokens` y `cache_read_tokens` en tus propias llamadas.

## Fuentes

- Documentación oficial de Prompt Caching de Anthropic.
- Guía de optimización de costes.
