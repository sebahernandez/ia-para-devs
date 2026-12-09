---
title: 'Streaming de LLMs en aplicaciones web: implementación completa con SSE y React'
description: >-
  Los streams transforman la experiencia de usuario al mostrar texto mientras se
  genera. Guía de implementación en el backend (Node.js) y frontend (React)
  usando Server-Sent Events con OpenAI y Anthropic.
pubDate: '2025-11-22'
category: tutorial
tags:
  - streaming
  - react
  - sse
  - tutorial
author: slagosdev
---

Esperar 5-10 segundos para ver la respuesta completa de un LLM es mala experiencia de usuario. El streaming (mostrar tokens conforme se generan) hace que la aplicación se sienta instantánea. Implementarlo correctamente tiene varios detalles que vale la pena conocer.

En esta guía vas a crear el endpoint en el backend con Node.js, consumirlo desde React y ver la alternativa más simple con el Vercel AI SDK.

## Resumen en 30 segundos

- **Qué es:** el servidor envía cada token (o pequeño grupo de tokens) a medida que el modelo los produce.
- **Protocolo:** Server-Sent Events (SSE). La conexión HTTP permanece abierta y el servidor envía eventos de texto plano.
- **Backend:** un Route Handler de Next.js que devuelve un `ReadableStream` con `Content-Type: text/event-stream`, con OpenAI o con Anthropic.
- **Frontend:** un componente React que lee el stream con `fetch` y `ReadableStream`, o `useChat` del Vercel AI SDK.

## Qué necesitas

- Un proyecto Next.js con App Router, porque el backend es un Route Handler en `app/api/chat/route.ts`.
- El paquete `openai` o `@anthropic-ai/sdk`, según el proveedor, y su API key en el entorno del servidor. Para Anthropic, consulta [primeros pasos con la API de Anthropic](/blog/primeros-pasos-anthropic-api/).
- React para el componente del cliente.
- El paquete `ai` (Vercel AI SDK) solo para el Paso 3.

## Cómo funciona el streaming de LLMs

Los LLMs generan texto token por token. En lugar de esperar a que el modelo termine, la API puede enviar cada token (o pequeño grupo de tokens) a medida que los produce.

El protocolo estándar para esto en aplicaciones web es Server-Sent Events (SSE): la conexión HTTP permanece abierta y el servidor envía eventos de texto plano. El cliente JavaScript los recibe con la API `EventSource` o con `fetch` y `ReadableStream`.

<figure>
<svg viewBox="0 0 480 334" width="100%" role="img" aria-labelledby="st-title st-desc" style="max-width:480px;font-family:inherit">
<title id="st-title">Streaming de un LLM hasta React</title>
<desc id="st-desc">Flujo de cuatro pasos de arriba abajo. El modelo, de OpenAI o Anthropic, genera el texto token por token. El Route Handler de Next.js reenvía cada fragmento. La respuesta viaja como Server-Sent Events con eventos data. El componente React lee el stream con fetch y getReader y actualiza el estado con cada fragmento.</desc>
<defs><marker id="st-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="currentColor"/></marker></defs>
<rect x="60" y="10" width="360" height="56" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.5"/>
<text x="240" y="33" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">1. Modelo</text>
<text x="240" y="53" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">OpenAI o Anthropic, token por token</text>
<line x1="240" y1="66" x2="240" y2="93" stroke="currentColor" stroke-width="1.5" marker-end="url(#st-arrow)"/>
<rect x="60" y="96" width="360" height="56" rx="8" style="fill:rgb(var(--tutorial-accent, 0 151 167) / 0.14);stroke:rgb(var(--tutorial-accent, 0 151 167))"/>
<text x="240" y="119" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">2. Route Handler</text>
<text x="240" y="139" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">Next.js reenvía cada fragmento</text>
<line x1="240" y1="152" x2="240" y2="179" stroke="currentColor" stroke-width="1.5" marker-end="url(#st-arrow)"/>
<rect x="60" y="182" width="360" height="56" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.5"/>
<text x="240" y="205" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">3. Server-Sent Events</text>
<text x="240" y="225" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">eventos de texto plano: data</text>
<line x1="240" y1="238" x2="240" y2="265" stroke="currentColor" stroke-width="1.5" marker-end="url(#st-arrow)"/>
<rect x="60" y="268" width="360" height="56" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.5"/>
<text x="240" y="291" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">4. Componente React</text>
<text x="240" y="311" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">fetch + getReader, setResponse</text>
</svg>
<figcaption><small>Del modelo a la pantalla, fragmento a fragmento. Elaboración propia.</small></figcaption>
</figure>

## Paso 1: Crear el endpoint en el backend

El endpoint recibe los `messages` por POST, pide la respuesta al modelo en modo stream y la reenvía al cliente como eventos SSE con el formato `data: {json}`. Elige la versión de tu proveedor.

<aside class="callout" data-type="warning">

**Cuidado:** las dos versiones escriben el mismo archivo, `app/api/chat/route.ts`. Usa solo una. Mantén la API key en el servidor: el navegador llama a `/api/chat`, nunca al proveedor.

</aside>

### Con OpenAI

Este Route Handler recorre el stream de OpenAI y envía cada fragmento de texto como un evento. Al terminar, envía `data: [DONE]` y cierra el stream.

```typescript
// app/api/chat/route.ts
import OpenAI from 'openai';

const openai = new OpenAI();

export async function POST(req: Request) {
  const { messages } = await req.json();

  const stream = await openai.chat.completions.create({
    model: 'gpt-4o',
    messages,
    stream: true,
  });

  // Convertir el stream de OpenAI a un ReadableStream web
  const readableStream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder();
      
      for await (const chunk of stream) {
        const text = chunk.choices[0]?.delta?.content ?? '';
        if (text) {
          // Formato SSE: "data: {json}\n\n"
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify({ text })}\n\n`)
          );
        }
      }
      
      controller.enqueue(encoder.encode('data: [DONE]\n\n'));
      controller.close();
    },
  });

  return new Response(readableStream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
    },
  });
}
```

### Con Anthropic

Con Anthropic escuchas el evento `text` del stream y reenvías cada fragmento. Cuando `finalMessage()` termina, envías `data: [DONE]` y cierras. Esta versión no incluye la cabecera `Connection: keep-alive` de la anterior.

```typescript
// app/api/chat/route.ts
import Anthropic from '@anthropic-ai/sdk';

const anthropic = new Anthropic();

export async function POST(req: Request) {
  const { messages } = await req.json();

  const stream = anthropic.messages.stream({
    model: 'claude-3-5-sonnet-20241022',
    max_tokens: 2048,
    messages,
  });

  const readableStream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder();
      
      stream.on('text', (text) => {
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify({ text })}\n\n`)
        );
      });

      await stream.finalMessage();
      controller.enqueue(encoder.encode('data: [DONE]\n\n'));
      controller.close();
    },
  });

  return new Response(readableStream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
    },
  });
}
```

<aside class="callout" data-type="example">

**Ejemplo:** cada evento que envía el servidor tiene la forma `data: {"text":"Hola"}` seguida de una línea en blanco. El último es `data: [DONE]`.

</aside>

## Paso 2: Consumir el stream en React

La función `sendMessage` hace un POST a `/api/chat` y lee el cuerpo con `getReader()`. Decodifica cada trozo, lo separa por líneas y, por cada línea `data: ` que no sea `[DONE]`, añade `data.text` al estado con `setResponse`. Mientras no llega texto, la interfaz muestra "Conectando...".

```typescript
// components/Chat.tsx
import { useState } from 'react';

export function Chat() {
  const [response, setResponse] = useState('');
  const [loading, setLoading] = useState(false);

  async function sendMessage(userMessage: string) {
    setResponse('');
    setLoading(true);

    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: [{ role: 'user', content: userMessage }]
      }),
    });

    const reader = res.body!.getReader();
    const decoder = new TextDecoder();

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      const chunk = decoder.decode(value);
      const lines = chunk.split('\n');

      for (const line of lines) {
        if (line.startsWith('data: ') && line !== 'data: [DONE]') {
          const data = JSON.parse(line.slice(6));
          setResponse(prev => prev + data.text);
        }
      }
    }

    setLoading(false);
  }

  return (
    <div>
      <button onClick={() => sendMessage('Explica los closures en JavaScript')}>
        Enviar
      </button>
      <div>{loading && !response ? 'Conectando...' : response}</div>
    </div>
  );
}
```

## Paso 3: Simplificarlo con el Vercel AI SDK

Si no quieres manejar el stream a mano, el hook `useChat` entrega la lista de mensajes, el valor del input, los manejadores del formulario y `isLoading`. Solo le indicas el endpoint con `api: '/api/chat'`.

```typescript
// Con useChat del Vercel AI SDK
import { useChat } from 'ai/react';

export function Chat() {
  const { messages, input, handleInputChange, handleSubmit, isLoading } = useChat({
    api: '/api/chat',
  });

  return (
    <div>
      {messages.map(m => (
        <div key={m.id}>{m.content}</div>
      ))}
      <form onSubmit={handleSubmit}>
        <input value={input} onChange={handleInputChange} />
        <button type="submit" disabled={isLoading}>Enviar</button>
      </form>
    </div>
  );
}
```

El Vercel AI SDK maneja el protocolo SSE, el estado y los errores de reconexión automáticamente.

## Qué sigue

- Revisa el SDK con más detalle en [Vercel AI SDK con Next.js](/blog/ai-sdk-vercel-nextjs/).
- Combina el streaming con [Extended Thinking](/blog/extended-thinking-modo-uso/) para mostrar la respuesta mientras el modelo razona.
- Repasa la llamada básica al proveedor en [primeros pasos con la API de Anthropic](/blog/primeros-pasos-anthropic-api/).

## Fuentes

- Documentación de OpenAI Streaming.
- Anthropic Streaming.
- Vercel AI SDK.
- MDN Web Docs sobre Server-Sent Events.
