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
- Los paquetes `ai`, `@ai-sdk/react` y `@ai-sdk/openai` (Vercel AI SDK) solo para el Paso 3. La versión 7 del SDK requiere Node.js 22 o superior.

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

Este Route Handler usa la Responses API de OpenAI, la que recomienda la documentación para proyectos nuevos. Recorre el stream y envía cada `response.output_text.delta` como un evento. Al terminar, envía `data: [DONE]` y cierra el stream.

```typescript
// app/api/chat/route.ts
import OpenAI from 'openai';

const openai = new OpenAI();

export async function POST(req: Request) {
  const { messages } = await req.json();

  const stream = await openai.responses.create({
    model: 'gpt-6.2-astra',
    input: messages,
    stream: true,
  });

  // Convertir el stream de OpenAI a un ReadableStream web
  const readableStream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder();
      
      for await (const event of stream) {
        if (event.type === 'response.output_text.delta') {
          // Formato SSE: "data: {json}\n\n"
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify({ text: event.delta })}\n\n`)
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
    model: 'claude-sonnet-5-5',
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

La función `sendMessage` hace un POST a `/api/chat` y lee el cuerpo con `getReader()`. Un evento SSE puede llegar partido entre dos trozos, así que acumula lo decodificado en un `buffer` y procesa solo los eventos completos, separados por una línea en blanco. Por cada evento `data: ` que no sea `[DONE]`, añade `data.text` al estado con `setResponse`. Mientras no llega texto, la interfaz muestra "Conectando...".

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
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      // Acumula: un evento puede llegar partido entre dos trozos
      buffer += decoder.decode(value, { stream: true });
      const events = buffer.split('\n\n');
      buffer = events.pop() ?? '';

      for (const event of events) {
        if (event.startsWith('data: ') && event !== 'data: [DONE]') {
          const data = JSON.parse(event.slice(6));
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

Si no quieres manejar el stream a mano, el hook `useChat` (del paquete `@ai-sdk/react`) entrega la lista de mensajes, `sendMessage` y el `status`. Tú gestionas el texto del input. `useChat` espera el protocolo de stream del SDK, no el SSE casero de los pasos anteriores, así que el endpoint pasa a ser este, que sustituye al del Paso 1.

```typescript
// app/api/chat/route.ts (reemplaza al del Paso 1)
import { openai } from '@ai-sdk/openai';
import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  streamText,
  toUIMessageStream,
  type UIMessage,
} from 'ai';

export async function POST(req: Request) {
  const { messages }: { messages: UIMessage[] } = await req.json();

  const result = streamText({
    model: openai('gpt-6.2-astra'),
    messages: await convertToModelMessages(messages),
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({ stream: result.stream }),
  });
}
```

El cliente usa `useChat` con `DefaultChatTransport` apuntando a `/api/chat`. Cada mensaje trae sus `parts`, y el texto está en las de tipo `text`.

```typescript
// components/Chat.tsx, con useChat del Vercel AI SDK
'use client';

import { useChat } from '@ai-sdk/react';
import { DefaultChatTransport } from 'ai';
import { useState } from 'react';

export function Chat() {
  const [input, setInput] = useState('');
  const { messages, sendMessage, status } = useChat({
    transport: new DefaultChatTransport({ api: '/api/chat' }),
  });

  return (
    <div>
      {messages.map(m => (
        <div key={m.id}>
          {m.parts.map((part, i) =>
            part.type === 'text' ? <span key={i}>{part.text}</span> : null,
          )}
        </div>
      ))}
      <form
        onSubmit={e => {
          e.preventDefault();
          sendMessage({ text: input });
          setInput('');
        }}
      >
        <input value={input} onChange={e => setInput(e.target.value)} />
        <button type="submit" disabled={status !== 'ready'}>Enviar</button>
      </form>
    </div>
  );
}
```

El Vercel AI SDK maneja el protocolo del stream y el estado de los mensajes por ti.

## Qué sigue

- Revisa el SDK con más detalle en [Vercel AI SDK con Next.js](/blog/ai-sdk-vercel-nextjs/).
- Combina el streaming con [Extended Thinking](/blog/extended-thinking-modo-uso/) para mostrar la respuesta mientras el modelo razona.
- Repasa la llamada básica al proveedor en [primeros pasos con la API de Anthropic](/blog/primeros-pasos-anthropic-api/).

## Fuentes

- [Documentación de OpenAI Streaming](https://developers.openai.com/api/docs/guides/streaming-responses).
- [Migrar a la Responses API](https://developers.openai.com/api/docs/guides/migrate-to-responses).
- [Anthropic Streaming](https://platform.claude.com/docs/en/build-with-claude/streaming).
- [Vercel AI SDK: Next.js App Router](https://ai-sdk.dev/docs/getting-started/nextjs-app-router).
- [Guía de migración a AI SDK 7](https://ai-sdk.dev/docs/migration-guides/migration-guide-7-0).
- [MDN Web Docs sobre Server-Sent Events](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events).
