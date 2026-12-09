---
title: 'Cómo implementar tool use con Claude: guía práctica de function calling'
description: >-
  Tool use permite que Claude invoque funciones definidas por ti para obtener
  información externa o ejecutar acciones. Implementación completa con
  TypeScript, manejo del ciclo de herramientas y patrones de error.
pubDate: '2025-11-05'
category: tutorial
tags:
  - anthropic
  - tool-use
  - agentes
  - tutorial
author: slagosdev
---

Tool use (también llamado function calling) permite que Claude solicite la ejecución de funciones definidas por ti cuando necesita información que no tiene o cuando debe tomar una acción externa. Es la base para construir agentes de IA que interactúan con sistemas reales.

En esta guía vas a definir dos herramientas, implementar el ciclo completo en TypeScript y controlar cuándo se usan.

## Resumen en 30 segundos

- **Qué es:** Claude pide ejecutar funciones que defines tú, y tú le devuelves los resultados.
- **Ciclo:** envías mensaje y herramientas, Claude responde con `stop_reason: "tool_use"`, ejecutas, devuelves los resultados y Claude da la respuesta final.
- **Qué haces:** defines las herramientas, escribes el bucle que las ejecuta y controlas su uso con `tool_choice: auto`, una instrucción clara y `strict: true`.
- **Errores comunes:** no manejar el ciclo completo, olvidar el `tool_use_id` y no limitar las iteraciones.

## Qué necesitas

- TypeScript con el paquete `@anthropic-ai/sdk` y una API key de Anthropic disponible para el cliente. Si no la tienes, empieza por [primeros pasos con la API de Anthropic](/blog/primeros-pasos-anthropic-api/).
- Conocer `async/await` y los bucles.
- Más adelante, un servicio real para cada herramienta. En esta guía se simulan con datos fijos.

## El ciclo de tool use

El flujo tiene varios pasos:

1. Envías el mensaje del usuario junto con las definiciones de herramientas disponibles
2. Claude responde con `stop_reason: "tool_use"` y una lista de herramientas que quiere invocar
3. Tú ejecutas las herramientas y recopilas los resultados
4. Envías los resultados de vuelta a Claude
5. Claude responde con el mensaje final

<figure>
<svg viewBox="0 0 480 420" width="100%" role="img" aria-labelledby="tu-title tu-desc" style="max-width:480px;font-family:inherit">
<title id="tu-title">El ciclo de tool use</title>
<desc id="tu-desc">Flujo de cinco pasos de arriba abajo. Envías el mensaje del usuario junto con las definiciones de herramientas. Claude responde con stop_reason tool_use y las herramientas que quiere invocar. Tú ejecutas las herramientas y recopilas los resultados. Envías los resultados de vuelta a Claude. Claude responde con el mensaje final.</desc>
<defs><marker id="tu-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="currentColor"/></marker></defs>
<rect x="60" y="10" width="360" height="56" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.5"/>
<text x="240" y="33" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">1. Envías mensaje y tools</text>
<text x="240" y="53" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">mensaje del usuario + definiciones</text>
<line x1="240" y1="66" x2="240" y2="93" stroke="currentColor" stroke-width="1.5" marker-end="url(#tu-arrow)"/>
<rect x="60" y="96" width="360" height="56" rx="8" style="fill:rgb(var(--tutorial-accent, 0 151 167) / 0.14);stroke:rgb(var(--tutorial-accent, 0 151 167))"/>
<text x="240" y="119" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">2. Claude pide herramientas</text>
<text x="240" y="139" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">stop_reason: "tool_use"</text>
<line x1="240" y1="152" x2="240" y2="179" stroke="currentColor" stroke-width="1.5" marker-end="url(#tu-arrow)"/>
<rect x="60" y="182" width="360" height="56" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.5"/>
<text x="240" y="205" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">3. Tú las ejecutas</text>
<text x="240" y="225" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">recopilas los resultados</text>
<line x1="240" y1="238" x2="240" y2="265" stroke="currentColor" stroke-width="1.5" marker-end="url(#tu-arrow)"/>
<rect x="60" y="268" width="360" height="56" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.5"/>
<text x="240" y="291" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">4. Envías los resultados</text>
<text x="240" y="311" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">tool_result con tool_use_id</text>
<line x1="240" y1="324" x2="240" y2="351" stroke="currentColor" stroke-width="1.5" marker-end="url(#tu-arrow)"/>
<rect x="60" y="354" width="360" height="56" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.5"/>
<text x="240" y="377" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">5. Respuesta final</text>
<text x="240" y="397" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">mensaje de Claude</text>
</svg>
<figcaption><small>El ciclo de tool use en cinco pasos. Elaboración propia.</small></figcaption>
</figure>

## Paso 1: Definir las herramientas

Cada herramienta tiene un `name`, una `description` y un `input_schema` con sus parámetros. Aquí defines dos: `obtener_clima`, con `ciudad` obligatoria y `unidades` opcional (celsius o fahrenheit), y `buscar_vuelos`, con `origen`, `destino` y `fecha` obligatorios. Cada esquema termina con `additionalProperties: false`, requisito para usar `strict: true` en el Paso 3.

```typescript
import Anthropic from '@anthropic-ai/sdk';

const client = new Anthropic();

const tools: Anthropic.Tool[] = [
  {
    name: 'obtener_clima',
    description: 'Obtiene el clima actual para una ciudad específica',
    input_schema: {
      type: 'object',
      properties: {
        ciudad: {
          type: 'string',
          description: 'Nombre de la ciudad, ej: "Madrid"'
        },
        unidades: {
          type: 'string',
          enum: ['celsius', 'fahrenheit'],
          description: 'Unidades de temperatura'
        }
      },
      required: ['ciudad'],
      additionalProperties: false
    }
  },
  {
    name: 'buscar_vuelos',
    description: 'Busca vuelos disponibles entre dos ciudades',
    input_schema: {
      type: 'object',
      properties: {
        origen: { type: 'string' },
        destino: { type: 'string' },
        fecha: { type: 'string', description: 'Formato YYYY-MM-DD' }
      },
      required: ['origen', 'destino', 'fecha'],
      additionalProperties: false
    }
  }
];
```

<aside class="callout" data-type="tip">

**Consejo:** las descripciones de `ciudad` y `fecha` incluyen un ejemplo ("Madrid") y un formato (YYYY-MM-DD). Haz lo mismo en tus herramientas para dejar claro qué valor esperas.

</aside>

## Paso 2: Implementar el ciclo completo

La función `runWithTools` guarda el historial en `messages` y repite la llamada mientras Claude responda con `tool_use`. Cuando recibe `tool_use`, añade la respuesta del asistente al historial, completa y sin tocar sus bloques, y ejecuta cada bloque `tool_use` con `executeToolCall`. Después devuelve los resultados como mensaje de usuario con bloques `tool_result`. Con cualquier otro `stop_reason` devuelve el texto.

```typescript
async function runWithTools(userMessage: string) {
  const messages: Anthropic.MessageParam[] = [
    { role: 'user', content: userMessage }
  ];

  while (true) {
    const response = await client.messages.create({
      model: 'claude-sonnet-5-5',
      max_tokens: 4096,
      tools,
      messages
    });

    // Si no hay tool use (end_turn, max_tokens, refusal...), tenemos la respuesta final
    if (response.stop_reason !== 'tool_use') {
      const textBlock = response.content.find(b => b.type === 'text');
      return textBlock?.text ?? '';
    }

    // Añadir la respuesta del asistente al historial, bloques incluidos
    messages.push({ role: 'assistant', content: response.content });

    // Ejecutar cada herramienta solicitada
    const toolResults: Anthropic.ToolResultBlockParam[] = [];

    for (const block of response.content) {
      if (block.type === 'tool_use') {
        const result = await executeToolCall(block.name, block.input);
        toolResults.push({
          type: 'tool_result',
          tool_use_id: block.id,
          content: JSON.stringify(result)
        });
      }
    }

    // Añadir resultados al historial
    messages.push({ role: 'user', content: toolResults });
  }
}

// Simulación de ejecución de herramientas
async function executeToolCall(name: string, input: unknown) {
  switch (name) {
    case 'obtener_clima':
      return { temperatura: 22, condicion: 'soleado', ciudad: (input as any).ciudad };
    case 'buscar_vuelos':
      return { vuelos: [{ hora: '10:30', precio: 150, aerolinea: 'Iberia' }] };
    default:
      throw new Error(`Herramienta desconocida: ${name}`);
  }
}

// Uso
const resultado = await runWithTools(
  '¿Qué clima hace en Madrid hoy y hay vuelos desde Barcelona para mañana?'
);
console.log(resultado);
```

`executeToolCall` es una simulación: devuelve datos fijos. En una aplicación real, sustitúyela por llamadas a tus servicios y conserva el `default` que lanza un error para herramientas desconocidas.

<aside class="callout" data-type="example">

**Ejemplo:** las herramientas simuladas devuelven siempre los mismos datos: temperatura 22, condición soleado y un vuelo a las 10:30 de Iberia por 150. Así puedes probar el ciclo sin servicios externos.

</aside>

## Paso 3: Controlar cuándo se usan las herramientas con tool_choice

Con `tool_choice` decides cómo se eligen las herramientas. `auto` (el valor por defecto) deja que Claude decida y `none` las desactiva. Los valores `any` y `{ type: 'tool', name }`, que obligaban a llamar a una herramienta, devuelven un error 400 en `claude-sonnet-5-5`.

Para empujar a Claude hacia una herramienta, deja `auto`, nómbrala en la instrucción y marca las herramientas con `strict: true`, que garantiza argumentos válidos según tu esquema. Como `auto` no garantiza la llamada, comprueba después que existe un bloque `tool_use`.

```typescript
const strictTools = tools.map((tool) => ({ ...tool, strict: true }));

const response = await client.messages.create({
  model: 'claude-sonnet-5-5',
  max_tokens: 4096,
  tools: strictTools,
  tool_choice: { type: 'auto' },
  messages: [
    {
      role: 'user',
      content: '¿Cómo está el tiempo en Madrid? Usa la herramienta obtener_clima.'
    }
  ]
});

const llamoALaHerramienta = response.content.some(
  (block) => block.type === 'tool_use' && block.name === 'obtener_clima'
);

if (!llamoALaHerramienta) {
  // auto no garantiza la llamada: reintenta con una instrucción más explícita
  console.warn('Claude no llamó a obtener_clima');
}
```

<aside class="callout" data-type="warning">

**Cuidado:** una llamada con `tool_choice: { type: 'tool', name: 'obtener_clima' }` falla con 400 en esta generación de modelos. Si tu código antiguo la usaba, cámbiala por `auto` más una instrucción y `strict: true`.

</aside>

## Errores comunes

- **No manejar el ciclo completo:** si hay múltiples herramientas o el modelo quiere varias iteraciones, necesitas el bucle `while`.
- **Tool results sin el `tool_use_id`:** cada resultado debe referenciar el ID de la herramienta que lo solicitó.

<aside class="callout" data-type="warning">

**Cuidado:** **No limitar las iteraciones.** Añade un contador máximo al bucle para evitar loops infinitos. El `while (true)` del Paso 2 no lo tiene.

</aside>

## Qué sigue

- Sustituye las herramientas simuladas por llamadas reales a tus servicios.
- Reduce el coste de definiciones largas con [prompt caching](/blog/prompt-caching-anthropic/).
- Muestra la respuesta mientras se genera con [streaming](/blog/streaming-respuestas-llm/).
- Lleva el mismo patrón a un [servidor MCP propio](/blog/tutorial-mcp-servidor-propio/) o a [sistemas multiagente](/blog/multiagent-systems-produccion/).

## Fuentes

- [Tool use con Claude](https://platform.claude.com/docs/en/agents-and-tools/tool-use/overview) (consultada en diciembre de 2026).
- [Definir herramientas y forzar su uso](https://platform.claude.com/docs/en/agents-and-tools/tool-use/define-tools).
- [Strict tool use](https://platform.claude.com/docs/en/agents-and-tools/tool-use/strict-tool-use).
