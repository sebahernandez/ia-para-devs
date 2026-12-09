---
title: >-
  Primeros pasos con la API de Anthropic: de cero a tu primera llamada en 10
  minutos
description: >-
  Guía práctica para usar la API de Claude desde TypeScript o Python. Cuenta,
  instalación, primera llamada, streaming y manejo de errores. Todo lo que
  necesitas para empezar.
pubDate: '2025-07-10'
category: tutorial
tags:
  - anthropic
  - api
  - tutorial
  - typescript
author: slagosdev
---

La API de Anthropic da acceso a Claude sin necesidad de usar Claude.ai. Desde tu código puedes enviar mensajes, recibir respuestas, hacer streaming, usar herramientas y gestionar conversaciones con historial. Esta guía cubre los primeros pasos.

Al terminar habrás hecho tu primera llamada y sabrás añadir un system prompt, recibir la respuesta en streaming, manejar errores y reconocer cuándo Claude rechaza una petición.

## Resumen en 30 segundos

- **Qué es:** la API de Anthropic da acceso a Claude desde tu código, sin usar Claude.ai.
- **Qué haces:** obtienes una API key, instalas el SDK y haces tu primera llamada. Después añades un system prompt, streaming, manejo de errores y la gestión de las negativas (`stop_reason: "refusal"`).
- **Clave:** va en la variable de entorno `ANTHROPIC_API_KEY`, nunca directamente en el código.
- **Modelo:** los ejemplos usan `claude-sonnet-5-5`, que equilibra velocidad e inteligencia. La respuesta es una lista de bloques: lee los de tipo `text`, no el primero a ciegas.

## Qué necesitas

- Una cuenta en la consola de Anthropic para generar una API key (Paso 1).
- `npm` para TypeScript/JavaScript o `pip` para Python (Paso 2).
- Una terminal y conocimientos básicos de TypeScript o Python. Los ejemplos usan `await`.

<figure>
<svg viewBox="0 0 480 334" width="100%" role="img" aria-labelledby="pa-title pa-desc" style="max-width:480px;font-family:inherit">
<title id="pa-title">De la API key a la respuesta de Claude</title>
<desc id="pa-desc">Flujo de cuatro pasos de arriba abajo. Primero guardas la API key en la variable de entorno ANTHROPIC_API_KEY. Después instalas el SDK con npm o pip. Luego llamas a client.messages.create con el modelo, max_tokens y los mensajes. Por último recorres message.content y lees los bloques de tipo text.</desc>
<defs><marker id="pa-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="currentColor"/></marker></defs>
<rect x="60" y="10" width="360" height="56" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.5"/>
<text x="240" y="33" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">1. API key</text>
<text x="240" y="53" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">ANTHROPIC_API_KEY en el entorno</text>
<line x1="240" y1="66" x2="240" y2="93" stroke="currentColor" stroke-width="1.5" marker-end="url(#pa-arrow)"/>
<rect x="60" y="96" width="360" height="56" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.5"/>
<text x="240" y="119" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">2. SDK</text>
<text x="240" y="139" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">npm install o pip install</text>
<line x1="240" y1="152" x2="240" y2="179" stroke="currentColor" stroke-width="1.5" marker-end="url(#pa-arrow)"/>
<rect x="60" y="182" width="360" height="56" rx="8" style="fill:rgb(var(--tutorial-accent, 0 151 167) / 0.14);stroke:rgb(var(--tutorial-accent, 0 151 167))"/>
<text x="240" y="205" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">3. client.messages.create</text>
<text x="240" y="225" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">model, max_tokens, messages</text>
<line x1="240" y1="238" x2="240" y2="265" stroke="currentColor" stroke-width="1.5" marker-end="url(#pa-arrow)"/>
<rect x="60" y="268" width="360" height="56" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.5"/>
<text x="240" y="291" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">4. Respuesta</text>
<text x="240" y="311" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">bloques text de message.content</text>
</svg>
<figcaption><small>Los cuatro pasos básicos hasta tu primera respuesta. Elaboración propia.</small></figcaption>
</figure>

## Paso 1: Obtener una API key

Ve a [console.anthropic.com](https://console.anthropic.com), crea una cuenta y genera una API key en la sección "API Keys". Guárdala en una variable de entorno:

```bash
export ANTHROPIC_API_KEY="sk-ant-..."
```

<aside class="callout" data-type="warning">

**Cuidado:** nunca incluyas la API key directamente en el código. Mantenla en la variable de entorno y fuera del repositorio.

</aside>

## Paso 2: Instalar el SDK

Instala el paquete que corresponda a tu lenguaje. El bloque trae los dos comandos; ejecuta solo uno:

```bash
# TypeScript/JavaScript
npm install @anthropic-ai/sdk

# Python
pip install anthropic
```

## Paso 3: Primera llamada

Crea un cliente y llama a `messages.create` con el modelo, `max_tokens` y la lista de mensajes. El cliente se crea sin pasarle la clave, así que depende de la variable de entorno del Paso 1. La respuesta es una lista de bloques en `message.content`: recórrela y muestra el texto de los bloques de tipo `text`.

Con `max_tokens` más alto de lo que parece necesario dejas margen: los modelos 5.5 piensan por defecto y ese razonamiento cuenta dentro del límite, aunque no se devuelva.

**TypeScript:**

```typescript
import Anthropic from '@anthropic-ai/sdk';

const client = new Anthropic();

const message = await client.messages.create({
  model: 'claude-sonnet-5-5',
  max_tokens: 16000,
  messages: [
    {
      role: 'user',
      content: '¿Cuál es la diferencia entre async/await y Promises en JavaScript?'
    }
  ]
});

for (const block of message.content) {
  if (block.type === 'text') {
    console.log(block.text);
  }
}
```

**Python:**

```python
import anthropic

client = anthropic.Anthropic()

message = client.messages.create(
    model="claude-sonnet-5-5",
    max_tokens=16000,
    messages=[
        {"role": "user", "content": "¿Cuál es la diferencia entre async/await y Promises?"}
    ]
)

for block in message.content:
    if block.type == "text":
        print(block.text)
```

<aside class="callout" data-type="tip">

**Consejo:** no leas `message.content[0].text` directamente. Con el pensamiento adaptativo activado por defecto, la respuesta puede empezar por un bloque `thinking`, y en TypeScript ese acceso ni siquiera compila.

</aside>

## Paso 4: Dar contexto con un system prompt

El campo `system` le indica al modelo cómo debe comportarse. En este ejemplo le pide que actúe como experto en TypeScript y que responda siempre con ejemplos de código. El resto de la llamada es igual que en el paso anterior.

```typescript
const message = await client.messages.create({
  model: 'claude-sonnet-5-5',
  max_tokens: 16000,
  system: 'Eres un experto en TypeScript que responde siempre con ejemplos de código.',
  messages: [{ role: 'user', content: '¿Cómo funciona el tipo ReturnType?' }]
});
```

## Paso 5: Recibir la respuesta en streaming

Con `client.messages.stream` recibes la respuesta en tiempo real, sin esperar a que termine. El bucle escribe en la salida estándar el texto de cada evento `content_block_delta` de tipo `text_delta` en cuanto llega. Se filtra por tipo porque el mismo evento también transporta los deltas del razonamiento.

```typescript
const stream = client.messages.stream({
  model: 'claude-sonnet-5-5',
  max_tokens: 16000,
  messages: [{ role: 'user', content: 'Explica los hooks de React' }]
});

for await (const chunk of stream) {
  if (chunk.type === 'content_block_delta' && chunk.delta.type === 'text_delta') {
    process.stdout.write(chunk.delta.text);
  }
}
```

## Paso 6: Manejar los errores

Envuelve la llamada en un `try/catch` y comprueba si el error es un `APIError`. Los comentarios del código indican tres códigos que conviene reconocer: 401 (API key inválida), 429 (rate limit) y 529 (sobrecarga del servicio). La función `preguntar` es un ejemplo completo: recibe la pregunta, llama a la API y muestra el texto o el error.

```typescript
import Anthropic, { APIError } from '@anthropic-ai/sdk';

const client = new Anthropic();

async function preguntar(pregunta: string) {
  try {
    const message = await client.messages.create({
      model: 'claude-sonnet-5-5',
      max_tokens: 16000,
      messages: [{ role: 'user', content: pregunta }]
    });
    for (const block of message.content) {
      if (block.type === 'text') console.log(block.text);
    }
  } catch (error) {
    if (error instanceof APIError) {
      console.error(`Error ${error.status}: ${error.message}`);
      // 401: API key inválida
      // 429: Rate limit
      // 529: Sobrecarga del servicio
    } else {
      throw error;
    }
  }
}

await preguntar('¿Qué es un closure en JavaScript?');
```

<aside class="callout" data-type="tip">

**Consejo:** lee el mensaje de error antes de reintentar. `error.status` y `error.message` ya te dicen si el problema es la clave, el límite de uso o el servicio.

</aside>

## Paso 7: Reconocer las negativas (refusal)

Los modelos 5.5 incluyen clasificadores de seguridad que pueden rechazar una petición. No es un error HTTP: recibes una respuesta normal con `stop_reason: "refusal"`, y `stop_details.category` indica el motivo. Comprueba `stop_reason` antes de leer `content`, porque puede venir vacío o incompleto.

Para que la API reintente la petición en otro modelo, usa `client.beta.messages.create` con `fallbacks: 'default'` y el header beta `server-side-fallback-2026-07-01`. La respuesta indica en `model` qué modelo contestó.

```typescript
const response = await client.beta.messages.create({
  model: 'claude-sonnet-5-5',
  max_tokens: 16000,
  betas: ['server-side-fallback-2026-07-01'],
  fallbacks: 'default',
  messages: [{ role: 'user', content: 'Explica qué es un JWT' }]
});

if (response.stop_reason === 'refusal') {
  console.log(`Negada: ${response.stop_details?.category ?? 'sin categoría'}`);
} else {
  for (const block of response.content) {
    if (block.type === 'text') console.log(block.text);
  }
}
console.log(`Respondió: ${response.model}`);
```

<aside class="callout" data-type="warning">

**Cuidado:** el fallback del servidor está en beta, solo existe en la Claude API y en Claude Models on Google Cloud (Anthropic managed), y no funciona con `claude-haiku-5-5` ni con la Batches API. Si la categoría de la negativa no tiene un modelo de reintento recomendado, la negativa se mantiene.

</aside>

## Los modelos disponibles

Los ejemplos de esta guía usan `claude-sonnet-5-5`. Estos son los modelos de la generación 5.5 que usamos en los tutoriales, con su precio por millón de tokens de entrada y salida a diciembre de 2026 según la [página de precios](https://platform.claude.com/docs/en/about-claude/pricing):

- `claude-opus-5-5`: pensado para trabajo largo de agentes y código, 4 $ de entrada y 20 $ de salida
- `claude-sonnet-5-5`: equilibrio entre velocidad e inteligencia, 2 $ y 10 $
- `claude-haiku-5-5`: el más rápido, para clasificación, extracción y enrutado, desde 0,10 $ y 0,50 $ (con prompts de hasta 100.000 tokens)

El ID del modelo se escribe tal cual, sin sufijo de fecha. La documentación oficial recomienda empezar por Opus 5.5 si dudas; Sonnet y Haiku compensan cuando priorizas velocidad o coste.

<aside class="callout" data-type="warning">

**Cuidado:** los modelos y precios se actualizan con frecuencia. Revisa la [vista general de modelos](https://platform.claude.com/docs/en/models/overview) antes de elegir uno.

</aside>

## Qué sigue

- Dale funciones a Claude con [tool use](/blog/llamar-herramientas-claude/).
- Lleva el streaming a una aplicación web con [SSE y React](/blog/streaming-respuestas-llm/).
- Reutiliza contexto largo entre llamadas con [prompt caching](/blog/prompt-caching-anthropic/).
- Aprende cuándo conviene [Extended Thinking](/blog/extended-thinking-modo-uso/).

## Fuentes

- [Vista general de modelos](https://platform.claude.com/docs/en/models/overview) (consultada en diciembre de 2026).
- [Precios](https://platform.claude.com/docs/en/about-claude/pricing).
- [Rechazos y fallback](https://platform.claude.com/docs/en/build-with-claude/refusals-and-fallback).
- [Errores de la API](https://platform.claude.com/docs/en/api/errors).
