---
title: Construir un chatbot con Vercel AI SDK y Next.js App Router en 30 minutos
description: >-
  Tutorial completo: interfaz de chat con streaming, historial de mensajes,
  cambio de modelo y manejo de errores. Usando el Vercel AI SDK con Next.js
  App Router y TypeScript.
pubDate: '2025-10-18'
category: tutorial
tags:
  - vercel
  - next.js
  - chatbot
  - tutorial
author: slagosdev
---

El Vercel AI SDK simplifica construir interfaces de chat con LLMs. En este tutorial construimos un chatbot completo con streaming, historial de conversación, y soporte para múltiples modelos.

## Resumen en 30 segundos

- **Qué construyes:** un chatbot con streaming, historial de mensajes, selector de modelo y manejo básico de errores.
- **Backend:** un Route Handler en `app/api/chat/route.ts` que usa `streamText` y elige entre OpenAI y Anthropic.
- **Frontend:** un componente de cliente con el hook `useChat` y botones para cambiar de modelo.
- **Producción:** variables de entorno en `.env.local` y despliegue con la CLI de Vercel.

## Qué necesitas

- Node.js 22 o superior con `npm` (lo exige la versión 7 del AI SDK), y conocimientos básicos de React y TypeScript.
- Un proyecto Next.js con App Router, TypeScript y Tailwind, que crearás en el Paso 1.
- Una API key de OpenAI y otra de Anthropic. Las guardarás en `.env.local`, nunca en el repositorio.
- Una cuenta de Vercel para el despliegue final.

<figure>
<svg viewBox="0 0 480 380" width="100%" role="img" aria-labelledby="av-title av-desc" style="max-width:480px;font-family:inherit">
<title id="av-title">Flujo del chatbot</title>
<desc id="av-desc">El componente de chat con useChat envía los mensajes y el modelo elegido a la ruta POST api chat. La ruta elige el proveedor: si el modelo empieza por claude usa anthropic, en otro caso usa openai. Después streamText genera la respuesta y createUIMessageStreamResponse la devuelve en streaming al chat.</desc>
<defs><marker id="av-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="currentColor"/></marker></defs>
<rect x="60" y="10" width="360" height="56" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.5"/>
<text x="240" y="33" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">useChat en app/page.tsx</text>
<text x="240" y="53" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">envía messages y model</text>
<line x1="240" y1="66" x2="240" y2="93" stroke="currentColor" stroke-width="1.5" marker-end="url(#av-arrow)"/>
<rect x="60" y="96" width="360" height="56" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.5"/>
<text x="240" y="119" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">POST /api/chat</text>
<text x="240" y="139" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">elige el proveedor del modelo</text>
<line x1="240" y1="152" x2="125" y2="189" stroke="currentColor" stroke-width="1.5" marker-end="url(#av-arrow)"/>
<line x1="240" y1="152" x2="355" y2="189" stroke="currentColor" stroke-width="1.5" marker-end="url(#av-arrow)"/>
<rect x="20" y="192" width="210" height="56" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.5"/>
<text x="125" y="215" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">anthropic(model)</text>
<text x="125" y="235" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">si empieza por claude</text>
<rect x="250" y="192" width="210" height="56" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.5"/>
<text x="355" y="215" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">openai(model)</text>
<text x="355" y="235" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">en cualquier otro caso</text>
<line x1="125" y1="248" x2="225" y2="277" stroke="currentColor" stroke-width="1.5" marker-end="url(#av-arrow)"/>
<line x1="355" y1="248" x2="255" y2="277" stroke="currentColor" stroke-width="1.5" marker-end="url(#av-arrow)"/>
<rect x="60" y="280" width="360" height="56" rx="8" style="fill:rgb(var(--tutorial-accent, 0 151 167) / 0.14);stroke:rgb(var(--tutorial-accent, 0 151 167))"/>
<text x="240" y="303" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">streamText responde</text>
<text x="240" y="323" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">createUIMessageStreamResponse al chat</text>
</svg>
<figcaption><small>Recorrido de un mensaje desde el chat hasta el modelo y de vuelta. Elaboración propia.</small></figcaption>
</figure>

## Paso 1: Crear el proyecto e instalar las dependencias

Crea el proyecto con `create-next-app` usando TypeScript, Tailwind y App Router. Después instala el paquete `ai`, los hooks de React (`@ai-sdk/react`) y los proveedores de OpenAI y Anthropic.

```bash
npx create-next-app@latest mi-chatbot --typescript --tailwind --app
cd mi-chatbot
npm install ai @ai-sdk/react @ai-sdk/openai @ai-sdk/anthropic
```

## Paso 2: Crear la API Route del chat

Este es el backend. `POST` recibe `messages` (en formato `UIMessage`) y `model` (por defecto `'gpt-6.2-astra'`). Si el nombre del modelo empieza por `claude` usa Anthropic y en otro caso OpenAI. Luego llama a `streamText` con `instructions` (el system prompt), los mensajes convertidos con `convertToModelMessages` y `maxOutputTokens: 2048`. Devuelve el stream con `createUIMessageStreamResponse`.

```typescript
// app/api/chat/route.ts
import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  streamText,
  toUIMessageStream,
  type UIMessage,
} from 'ai';
import { openai } from '@ai-sdk/openai';
import { anthropic } from '@ai-sdk/anthropic';

export const maxDuration = 30;

export async function POST(req: Request) {
  const { messages, model = 'gpt-6.2-astra' }: { messages: UIMessage[]; model?: string } =
    await req.json();

  // Seleccionar el modelo basado en el parámetro
  const selectedModel = model.startsWith('claude') 
    ? anthropic(model)
    : openai(model);

  const result = streamText({
    model: selectedModel,
    instructions: 'Eres un asistente técnico para desarrolladores. Responde siempre con ejemplos de código cuando sea relevante.',
    messages: await convertToModelMessages(messages),
    maxOutputTokens: 2048,
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({ stream: result.stream }),
  });
}
```

<aside class="callout" data-type="tip">

**Consejo:** el system prompt de este ejemplo pide responder con ejemplos de código cuando sea relevante. Cámbialo por el comportamiento que quieras para tu chatbot.

</aside>

## Paso 3: Construir el componente de chat

El componente usa `useChat` (de `@ai-sdk/react`) con `DefaultChatTransport` apuntando a `/api/chat`. El hook ya no gestiona el input: lo guardas tú en `input` y envías con `sendMessage`, pasando el modelo elegido en `body`. Los botones de `MODELOS` cambian el estado `modelo`. Debajo se pintan el historial (con las `parts` de cada mensaje), el indicador de carga, el error y el formulario de envío.

```typescript
// app/page.tsx
'use client';

import { useChat } from '@ai-sdk/react';
import { DefaultChatTransport } from 'ai';
import { useState } from 'react';

const MODELOS = [
  { id: 'gpt-6.2-astra', label: 'GPT-6.2 Astra' },
  { id: 'gpt-6-luna', label: 'GPT-6 Luna' },
  { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5' },
];

export default function Chat() {
  const [modelo, setModelo] = useState('gpt-6.2-astra');
  const [input, setInput] = useState('');

  const { messages, sendMessage, status, error } = useChat({
    transport: new DefaultChatTransport({ api: '/api/chat' }),
  });
  const isLoading = status === 'submitted' || status === 'streaming';

  return (
    <div className="flex flex-col h-screen max-w-2xl mx-auto p-4">
      {/* Selector de modelo */}
      <div className="mb-4 flex gap-2">
        {MODELOS.map(m => (
          <button
            key={m.id}
            onClick={() => setModelo(m.id)}
            className={`px-3 py-1 rounded text-sm ${
              modelo === m.id 
                ? 'bg-blue-600 text-white' 
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      {/* Historial de mensajes */}
      <div className="flex-1 overflow-y-auto space-y-4 mb-4">
        {messages.length === 0 && (
          <p className="text-gray-400 text-center mt-8">
            Escribe algo para empezar la conversación
          </p>
        )}
        
        {messages.map(m => (
          <div
            key={m.id}
            className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`max-w-[80%] rounded-lg p-3 text-sm ${
                m.role === 'user'
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-100 text-gray-800'
              }`}
            >
              <pre className="whitespace-pre-wrap font-sans">
                {m.parts.map(part => (part.type === 'text' ? part.text : '')).join('')}
              </pre>
            </div>
          </div>
        ))}
        
        {isLoading && (
          <div className="flex justify-start">
            <div className="bg-gray-100 rounded-lg p-3 text-sm text-gray-500">
              Generando respuesta...
            </div>
          </div>
        )}
        
        {error && (
          <div className="text-red-500 text-sm">
            Error: {error.message}
          </div>
        )}
      </div>

      {/* Input */}
      <form
        onSubmit={e => {
          e.preventDefault();
          if (!input.trim()) return;
          sendMessage({ text: input }, { body: { model: modelo } });
          setInput('');
        }}
        className="flex gap-2"
      >
        <input
          value={input}
          onChange={e => setInput(e.target.value)}
          placeholder="Escribe tu mensaje..."
          disabled={isLoading}
          className="flex-1 border rounded-lg px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        <button
          type="submit"
          disabled={isLoading || !input.trim()}
          className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm disabled:opacity-50 hover:bg-blue-700"
        >
          Enviar
        </button>
      </form>
    </div>
  );
}
```

## Paso 4: Configurar las variables de entorno

Guarda las dos API keys en `.env.local`, en la raíz del proyecto. Los proveedores las necesitan para llamar a OpenAI y a Anthropic.

```bash
# .env.local
OPENAI_API_KEY=sk-...
ANTHROPIC_API_KEY=sk-ant-...
```

<aside class="callout" data-type="warning">

**Cuidado:** no subas `.env.local` al repositorio. Las claves reales sustituyen a `sk-...` y `sk-ant-...` solo en tu entorno.

</aside>

## Paso 5: Desplegar en Vercel

Instala la CLI de Vercel, ejecuta `vercel` para desplegar y añade las mismas variables de entorno en el dashboard o con `vercel env add`.

```bash
# Instalar CLI de Vercel
npm i -g vercel

# Desplegar
vercel

# Configurar variables de entorno en el dashboard de Vercel
# o via CLI:
vercel env add OPENAI_API_KEY
vercel env add ANTHROPIC_API_KEY
```

Con esta estructura tienes un chatbot funcional en producción en menos de 30 minutos, con streaming real, soporte multi-modelo y manejo básico de errores.

## Qué sigue

- Entiende cómo funciona el streaming por dentro en [streaming de respuestas de LLM](/blog/streaming-respuestas-llm/).
- Añade herramientas a tu chatbot con [tool use en Claude](/blog/llamar-herramientas-claude/).
- Reduce el coste de system prompts largos con [prompt caching](/blog/prompt-caching-anthropic/).
- Añade más modelos a `MODELOS` y prueba cómo responde cada uno.

## Fuentes

- [Vercel AI SDK: Next.js App Router](https://ai-sdk.dev/docs/getting-started/nextjs-app-router).
- [Vercel AI SDK: chatbot con useChat](https://ai-sdk.dev/docs/ai-sdk-ui/chatbot).
- [Guía de migración a AI SDK 7](https://ai-sdk.dev/docs/migration-guides/migration-guide-7-0) y [a AI SDK 5](https://ai-sdk.dev/docs/migration-guides/migration-guide-5-0).
- [Documentación de Next.js App Router](https://nextjs.org/docs/app).
- [Modelos de Anthropic](https://platform.claude.com/docs/en/about-claude/models/overview).
- [Modelos de OpenAI](https://developers.openai.com/api/docs/models).
