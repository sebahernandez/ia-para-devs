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

Al terminar habrás hecho tu primera llamada y sabrás añadir un system prompt, recibir la respuesta en streaming y manejar errores.

## Resumen en 30 segundos

- **Qué es:** la API de Anthropic da acceso a Claude desde tu código, sin usar Claude.ai.
- **Qué haces:** obtienes una API key, instalas el SDK y haces tu primera llamada. Después añades un system prompt, streaming y manejo de errores.
- **Clave:** va en la variable de entorno `ANTHROPIC_API_KEY`, nunca directamente en el código.
- **Modelo:** para la mayoría de casos de uso, Sonnet es el punto de partida correcto.

## Qué necesitas

- Una cuenta en la consola de Anthropic para generar una API key (Paso 1).
- `npm` para TypeScript/JavaScript o `pip` para Python (Paso 2).
- Una terminal y conocimientos básicos de TypeScript o Python. Los ejemplos usan `await`.

<figure>
<svg viewBox="0 0 480 334" width="100%" role="img" aria-labelledby="pa-title pa-desc" style="max-width:480px;font-family:inherit">
<title id="pa-title">De la API key a la respuesta de Claude</title>
<desc id="pa-desc">Flujo de cuatro pasos de arriba abajo. Primero guardas la API key en la variable de entorno ANTHROPIC_API_KEY. Después instalas el SDK con npm o pip. Luego llamas a client.messages.create con el modelo, max_tokens y los mensajes. Por último lees la respuesta en message.content[0].text.</desc>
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
<text x="240" y="311" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">message.content[0].text</text>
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

Crea un cliente y llama a `messages.create` con el modelo, `max_tokens` y la lista de mensajes. El cliente se crea sin pasarle la clave, así que depende de la variable de entorno del Paso 1. El texto de la respuesta está en `message.content[0].text`.

**TypeScript:**

```typescript
import Anthropic from '@anthropic-ai/sdk';

const client = new Anthropic();

const message = await client.messages.create({
  model: 'claude-3-5-sonnet-20241022',
  max_tokens: 1024,
  messages: [
    {
      role: 'user',
      content: '¿Cuál es la diferencia entre async/await y Promises en JavaScript?'
    }
  ]
});

console.log(message.content[0].text);
```

**Python:**

```python
import anthropic

client = anthropic.Anthropic()

message = client.messages.create(
    model="claude-3-5-sonnet-20241022",
    max_tokens=1024,
    messages=[
        {"role": "user", "content": "¿Cuál es la diferencia entre async/await y Promises?"}
    ]
)

print(message.content[0].text)
```

## Paso 4: Dar contexto con un system prompt

El campo `system` le indica al modelo cómo debe comportarse. En este ejemplo le pide que actúe como experto en TypeScript y que responda siempre con ejemplos de código. El resto de la llamada es igual que en el paso anterior.

```typescript
const message = await client.messages.create({
  model: 'claude-3-5-sonnet-20241022',
  max_tokens: 1024,
  system: 'Eres un experto en TypeScript que responde siempre con ejemplos de código.',
  messages: [{ role: 'user', content: '¿Cómo funciona el tipo ReturnType?' }]
});
```

## Paso 5: Recibir la respuesta en streaming

Con `client.messages.stream` recibes la respuesta en tiempo real, sin esperar a que termine. El bucle escribe en la salida estándar el texto de cada evento `content_block_delta` en cuanto llega.

```typescript
const stream = client.messages.stream({
  model: 'claude-3-5-sonnet-20241022',
  max_tokens: 1024,
  messages: [{ role: 'user', content: 'Explica los hooks de React' }]
});

for await (const chunk of stream) {
  if (chunk.type === 'content_block_delta') {
    process.stdout.write(chunk.delta.text);
  }
}
```

## Paso 6: Manejar los errores

Envuelve la llamada en un `try/catch` y comprueba si el error es un `APIError`. Los comentarios del código indican tres códigos que conviene reconocer: 401 (API key inválida), 429 (rate limit) y 529 (sobrecarga del servicio). El `{ ... }` del ejemplo representa los mismos parámetros de la primera llamada.

```typescript
import { APIError } from '@anthropic-ai/sdk';

try {
  const message = await client.messages.create({ ... });
} catch (error) {
  if (error instanceof APIError) {
    console.error(`Error ${error.status}: ${error.message}`);
    // 401: API key inválida
    // 429: Rate limit
    // 529: Sobrecarga del servicio
  }
}
```

<aside class="callout" data-type="tip">

**Consejo:** lee el mensaje de error antes de reintentar. `error.status` y `error.message` ya te dicen si el problema es la clave, el límite de uso o el servicio.

</aside>

## Los modelos disponibles

Los ejemplos de esta guía usan `claude-3-5-sonnet-20241022`. Estos son los modelos disponibles:

- `claude-3-5-sonnet-20241022`: el más capaz, precio medio
- `claude-3-5-haiku-20241022`: el más rápido y barato
- `claude-3-opus-20240229`: máxima capacidad, mayor coste

Para la mayoría de casos de uso, Sonnet es el punto de partida correcto.

<aside class="callout" data-type="warning">

**Cuidado:** los modelos y precios se actualizan con frecuencia. Revisa la documentación oficial antes de elegir uno.

</aside>

## Qué sigue

- Dale funciones a Claude con [tool use](/blog/llamar-herramientas-claude/).
- Lleva el streaming a una aplicación web con [SSE y React](/blog/streaming-respuestas-llm/).
- Reutiliza contexto largo entre llamadas con [prompt caching](/blog/prompt-caching-anthropic/).
- Aprende cuándo conviene [Extended Thinking](/blog/extended-thinking-modo-uso/).

## Fuentes

- Documentación oficial: docs.anthropic.com.
