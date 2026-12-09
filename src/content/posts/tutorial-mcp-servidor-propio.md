---
title: 'Tutorial: construye tu propio servidor MCP en menos de 100 líneas'
description: >-
  El Model Context Protocol de Anthropic permite a los LLMs conectarse con
  herramientas externas. Construimos un servidor MCP funcional paso a paso con
  TypeScript.
pubDate: '2026-01-03'
category: tutorial
tags:
  - mcp
  - tutorial
  - typescript
  - herramientas
author: slagosdev
---

MCP (Model Context Protocol) es el estándar que Anthropic propuso para que los LLMs se conecten con herramientas externas de forma estandarizada. En lugar de cada proveedor implementar su propio formato, MCP define un protocolo común que cualquier cliente (Claude, Cursor, y otros) puede usar.

En este tutorial construimos un servidor MCP que expone una herramienta para consultar el clima y otra para buscar en una base de datos local. Menos de 100 líneas, TypeScript.

## Resumen en 30 segundos

- **Qué es MCP:** un protocolo común para que clientes como Claude o Cursor usen herramientas externas.
- **Qué construyes:** un servidor con dos herramientas, `obtener_clima` y `buscar_producto`, en menos de 100 líneas de TypeScript.
- **Partes del servidor:** definición de herramientas, handler que las ejecuta y transporte que lo comunica con el cliente.
- **Conexión:** lo registras en la configuración de Claude Desktop y reinicias la aplicación.
- **Detalle clave:** los logs van a stderr, nunca a stdout, porque stdout lo usa el protocolo.

## Qué necesitas

- Node.js con `npm`, para instalar `@modelcontextprotocol/sdk`, `zod`, `typescript`, `@types/node` y `tsx`. El código está probado con la versión 1.32.2 del SDK.
- Conocimientos básicos de TypeScript y de `async/await`.
- Claude Desktop, si quieres probar el servidor tal como lo hace el tutorial.
- No necesitas ninguna API key: el clima y la base de datos de productos se simulan en el código.

## Cómo encajan las piezas

Un servidor MCP tiene tres partes: la definición de herramientas (qué puede hacer), el handler (cómo las ejecuta) y el transporte (cómo se comunica con el cliente). En este tutorial el transporte es stdio.

<figure>
<svg viewBox="0 0 480 290" width="100%" role="img" aria-labelledby="mc-title mc-desc" style="max-width:480px;font-family:inherit">
<title id="mc-title">Cliente y servidor MCP</title>
<desc id="mc-desc">Arriba, el cliente Claude Desktop. Una flecha en los dos sentidos, etiquetada transporte stdio, lo conecta con el servidor MCP. El servidor contiene dos partes: la definición de herramientas, con obtener_clima y buscar_producto, y los handlers que las ejecutan.</desc>
<defs><marker id="mc-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="currentColor"/></marker></defs>
<rect x="90" y="10" width="300" height="56" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.5"/>
<text x="240" y="33" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">Cliente</text>
<text x="240" y="53" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">Claude Desktop</text>
<line x1="240" y1="68" x2="240" y2="108" stroke="currentColor" stroke-width="1.5" marker-start="url(#mc-arrow)" marker-end="url(#mc-arrow)"/>
<text x="254" y="93" font-size="14" fill="currentColor">transporte stdio</text>
<rect x="20" y="112" width="440" height="168" rx="8" style="fill:rgb(var(--tutorial-accent, 0 151 167) / 0.14);stroke:rgb(var(--tutorial-accent, 0 151 167))"/>
<text x="240" y="138" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">Servidor MCP</text>
<rect x="36" y="154" width="200" height="110" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.5"/>
<text x="136" y="180" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">Definición</text>
<text x="136" y="204" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">obtener_clima</text>
<text x="136" y="226" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">buscar_producto</text>
<rect x="244" y="154" width="200" height="110" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.5"/>
<text x="344" y="180" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">Handlers</text>
<text x="344" y="204" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">ejecutan cada</text>
<text x="344" y="226" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">herramienta</text>
</svg>
<figcaption><small>Las partes de un servidor MCP y su conexión con el cliente. Elaboración propia.</small></figcaption>
</figure>

## Paso 1: Instalar las dependencias

Crea el proyecto e instala el SDK de MCP, `zod` para validar argumentos y las herramientas de desarrollo de TypeScript.

```bash
npm init -y
npm install @modelcontextprotocol/sdk zod
npm install -D typescript @types/node tsx
```

## Paso 2: Crear la estructura básica

Crea `src/server.ts` con los imports y la instancia de `Server`. Le das un nombre y una versión, y declaras que el servidor ofrece herramientas (`tools`). `Server` es la clase de bajo nivel del SDK: sigue funcionando, pero la documentación actual enseña `McpServer`, más corta. La tienes en [servidores MCP propios](/blog/mcp-servidores-propios-tutorial/).

```typescript
// src/server.ts
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";

const server = new Server(
  { name: "mi-servidor-mcp", version: "1.0.0" },
  { capabilities: { tools: {} } }
);
```

## Paso 3: Definir las herramientas

El handler de `ListToolsRequestSchema` responde a la pregunta "¿qué herramientas tienes?". Cada una lleva nombre, descripción y un `inputSchema` con sus parámetros.

```typescript
server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: "obtener_clima",
      description: "Obtiene el clima actual de una ciudad",
      inputSchema: {
        type: "object",
        properties: {
          ciudad: {
            type: "string",
            description: "Nombre de la ciudad",
          },
        },
        required: ["ciudad"],
      },
    },
    {
      name: "buscar_producto",
      description: "Busca un producto en el catálogo local",
      inputSchema: {
        type: "object",
        properties: {
          query: {
            type: "string",
            description: "Término de búsqueda",
          },
        },
        required: ["query"],
      },
    },
  ],
}));
```

## Paso 4: Implementar los handlers

El handler de `CallToolRequestSchema` ejecuta la herramienta que pide el cliente. Valida los argumentos con `zod` y devuelve un bloque de texto. Si el nombre no existe, lanza un error.

```typescript
// Simulamos una base de datos local
const productos = [
  { id: 1, nombre: "Laptop Pro", precio: 1299 },
  { id: 2, nombre: "Teclado mecánico", precio: 149 },
  { id: 3, nombre: "Monitor 4K", precio: 499 },
];

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  if (name === "obtener_clima") {
    const { ciudad } = z.object({ ciudad: z.string() }).parse(args);
    // En producción aquí iría una llamada real a una API de clima
    return {
      content: [
        {
          type: "text",
          text: `Clima en ${ciudad}: 18°C, parcialmente nublado. Humedad: 65%.`,
        },
      ],
    };
  }

  if (name === "buscar_producto") {
    const { query } = z.object({ query: z.string() }).parse(args);
    const resultados = productos.filter((p) =>
      p.nombre.toLowerCase().includes(query.toLowerCase())
    );
    return {
      content: [
        {
          type: "text",
          text:
            resultados.length > 0
              ? JSON.stringify(resultados, null, 2)
              : "No se encontraron productos.",
        },
      ],
    };
  }

  throw new Error(`Herramienta desconocida: ${name}`);
});
```

<aside class="callout" data-type="warning">

**Cuidado:** la base de datos de productos y el clima están simulados. En producción, en lugar del texto fijo del clima iría una llamada real a una API de clima.

</aside>

## Paso 5: Iniciar el servidor

Crea el transporte stdio y conecta el servidor. El mensaje de arranque se escribe con `console.error` para no interferir con el protocolo.

```typescript
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("Servidor MCP iniciado"); // stderr para no interferir con el protocolo
}

main().catch(console.error);
```

<aside class="callout" data-type="tip">

**Consejo:** usa stderr para los logs, nunca stdout. Si escribes en stdout, interfieres con el protocolo.

</aside>

## Paso 6: Conectarlo con Claude Desktop

Añade esto a tu configuración de Claude Desktop (`~/Library/Application Support/Claude/claude_desktop_config.json` en Mac). Cambia `/ruta/a/tu/proyecto` por la ruta real de tu proyecto.

```json
{
  "mcpServers": {
    "mi-servidor": {
      "command": "npx",
      "args": ["tsx", "/ruta/a/tu/proyecto/src/server.ts"]
    }
  }
}
```

Reinicia Claude Desktop y las herramientas aparecerán disponibles automáticamente.

## Probarlo

Con el servidor conectado, puedes preguntarle a Claude cosas como:

- "¿Qué tiempo hace en Madrid?"
- "Busca laptops en el catálogo"

Claude detectará que tiene herramientas disponibles y las usará cuando corresponda.

## Qué sigue

El servidor que acabamos de construir es completamente funcional. Para producción, considera:

- **Autenticación**: si el servidor accede a datos sensibles, añade validación de que el cliente es quien dice ser.
- **Manejo de errores**: los errores deben devolver `isError: true` en la respuesta.
- **Logging**: usa stderr para logs, nunca stdout (interfiere con el protocolo).
- **Tipo de transporte**: para servidores remotos, Streamable HTTP en lugar de stdio. HTTP+SSE está deprecado y no se recomienda para servidores nuevos.

El código completo son unas 90 líneas. MCP está diseñado para ser simple.

Para ver otro enfoque del mismo tema, lee [servidores MCP propios](/blog/mcp-servidores-propios-tutorial/). Para otro uso de herramientas, mira [llamar herramientas con Claude](/blog/llamar-herramientas-claude/).

## Fuentes

- [Transportes del protocolo MCP](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports): stdio y Streamable HTTP.
- [Conectar servidores locales a Claude Desktop](https://modelcontextprotocol.io/docs/develop/connect-local-servers): ruta del archivo de configuración y reinicio.
- SDK en npm: `@modelcontextprotocol/sdk`.
