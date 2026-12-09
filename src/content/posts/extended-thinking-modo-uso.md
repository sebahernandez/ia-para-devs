---
title: 'Guía práctica de Extended Thinking: patrones de uso y antipatrones'
description: >-
  Después de implementar Extended Thinking en varios proyectos, compilamos los
  patrones que funcionan y los errores que más se cometen al integrarlo en
  aplicaciones de producción.
pubDate: '2026-03-08'
category: tutorial
tags:
  - extended-thinking
  - claude
  - tutorial
  - producción
author: slagosdev
---

Extended Thinking en Claude 3.7 Sonnet es una herramienta poderosa que es fácil usar mal. Después de implementarlo en aplicaciones reales, estos son los patrones que producen buenos resultados y los antipatrones que cuestan dinero sin mejorar la calidad.

## Resumen en 30 segundos

- **Presupuesto adaptativo:** no uses el mismo presupuesto de tokens para todas las queries; define niveles según la complejidad.
- **UX:** Extended Thinking añade latencia, así que usa streaming para mostrar la respuesta mientras se genera.
- **Coste:** cachea las respuestas de queries repetidas, porque Extended Thinking es caro.
- **Antipatrones:** no lo actives para todo, no subas el presupuesto por defecto, no muestres el razonamiento sin filtrar y mide si ayuda.

## Qué necesitas

- Python y el SDK de Anthropic. Los ejemplos usan un `client` ya creado y funciones `async`.
- Una API key de Anthropic. Si es tu primera vez, empieza por [primeros pasos con la API de Anthropic](/blog/primeros-pasos-anthropic-api/).
- Un modelo pequeño y rápido (Haiku) para clasificar la complejidad de las queries.
- Redis, si llevas la caché del Paso 3 a producción.

Los patrones 1, 2 y 4 encajan en un mismo flujo. El patrón 3 (caché) se añade delante cuando las queries se repiten.

<figure>
<svg viewBox="0 0 480 420" width="100%" role="img" aria-labelledby="et-title et-desc" style="max-width:480px;font-family:inherit">
<title id="et-title">Flujo de los patrones de Extended Thinking</title>
<desc id="et-desc">Flujo de cinco pasos de arriba abajo. La query del usuario se clasifica con un modelo pequeño y rápido. Según la complejidad se elige el presupuesto de thinking: disabled, 2000, 8000 o 16000 tokens. Se llama a Claude con streaming. Al final se separan el bloque de razonamiento y el bloque de respuesta.</desc>
<defs><marker id="et-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="currentColor"/></marker></defs>
<rect x="60" y="10" width="360" height="56" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.5"/>
<text x="240" y="33" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">1. Query del usuario</text>
<text x="240" y="53" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">llega a tu aplicación</text>
<line x1="240" y1="66" x2="240" y2="93" stroke="currentColor" stroke-width="1.5" marker-end="url(#et-arrow)"/>
<rect x="60" y="96" width="360" height="56" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.5"/>
<text x="240" y="119" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">2. Clasificar complejidad</text>
<text x="240" y="139" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">modelo pequeño y rápido</text>
<line x1="240" y1="152" x2="240" y2="179" stroke="currentColor" stroke-width="1.5" marker-end="url(#et-arrow)"/>
<rect x="60" y="182" width="360" height="56" rx="8" style="fill:rgb(var(--tutorial-accent, 0 151 167) / 0.14);stroke:rgb(var(--tutorial-accent, 0 151 167))"/>
<text x="240" y="205" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">3. Elegir presupuesto</text>
<text x="240" y="225" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">disabled, 2000, 8000 o 16000</text>
<line x1="240" y1="238" x2="240" y2="265" stroke="currentColor" stroke-width="1.5" marker-end="url(#et-arrow)"/>
<rect x="60" y="268" width="360" height="56" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.5"/>
<text x="240" y="291" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">4. Llamar a Claude</text>
<text x="240" y="311" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">con streaming</text>
<line x1="240" y1="324" x2="240" y2="351" stroke="currentColor" stroke-width="1.5" marker-end="url(#et-arrow)"/>
<rect x="60" y="354" width="360" height="56" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.5"/>
<text x="240" y="377" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">5. Separar bloques</text>
<text x="240" y="397" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">thinking y text</text>
</svg>
<figcaption><small>Cómo encajan los patrones 1, 2 y 4. Elaboración propia.</small></figcaption>
</figure>

## Paso 1: Ajustar el presupuesto según la complejidad

No uses el mismo presupuesto de tokens para todas las queries. Define niveles según la complejidad esperada:

```python
def get_thinking_budget(query_type: str) -> dict:
    budgets = {
        "simple": {"type": "disabled"},
        "medium": {"type": "enabled", "budget_tokens": 2000},
        "complex": {"type": "enabled", "budget_tokens": 8000},
        "critical": {"type": "enabled", "budget_tokens": 16000},
    }
    return budgets.get(query_type, budgets["simple"])

# Clasificar queries antes de llamar al modelo
async def classify_and_respond(query: str):
    complexity = await classify_complexity(query)  # modelo pequeño y rápido
    thinking = get_thinking_budget(complexity)
    return await claude.messages.create(
        model="claude-sonnet-4-5",
        thinking=thinking,
        messages=[{"role": "user", "content": query}]
    )
```

`get_thinking_budget` devuelve el parámetro `thinking` de cada nivel. Si el nivel no existe, usa `simple`, es decir, thinking desactivado. `classify_complexity` no se define en el ejemplo: es la llamada al modelo pequeño que tú implementas.

<aside class="callout" data-type="tip">

**Consejo:** usa un modelo pequeño (Haiku) para clasificar la complejidad. Así no pagas el coste completo de Extended Thinking en queries sencillas.

</aside>

## Paso 2: Usar streaming para mejorar la UX

Extended Thinking añade latencia. Si el usuario espera la respuesta completa, 10-15 segundos se sienten eternos. Usa streaming para mostrar la respuesta mientras se genera:

```python
async def stream_with_thinking(query: str):
    with client.messages.stream(
        model="claude-sonnet-4-5",
        max_tokens=8000,
        thinking={"type": "enabled", "budget_tokens": 5000},
        messages=[{"role": "user", "content": query}]
    ) as stream:
        thinking_done = False
        for event in stream:
            if hasattr(event, 'type'):
                if event.type == 'content_block_start':
                    if event.content_block.type == 'thinking':
                        yield {"type": "status", "text": "Analizando..."}
                    elif event.content_block.type == 'text':
                        thinking_done = True
                        yield {"type": "status", "text": "Preparando respuesta..."}
                elif event.type == 'content_block_delta':
                    if thinking_done and hasattr(event.delta, 'text'):
                        yield {"type": "text", "content": event.delta.text}
```

El generador emite un estado "Analizando..." cuando empieza el bloque de pensamiento y "Preparando respuesta..." cuando empieza el bloque de texto. A partir de ahí emite el texto en fragmentos.

Muestra un indicador de "pensando..." mientras el modelo razona, y empieza a mostrar la respuesta en streaming cuando comienza la parte de texto.

## Paso 3: Cachear las respuestas de queries similares

Extended Thinking es caro. Si las queries se repiten (o son variaciones de lo mismo), cachea los resultados:

```python
import hashlib
import json
from functools import lru_cache

def query_key(query: str) -> str:
    return hashlib.sha256(query.encode()).hexdigest()[:16]

# Usa Redis en producción
response_cache = {}

async def cached_thinking_response(query: str, budget: int = 5000):
    key = query_key(query)
    if key in response_cache:
        return response_cache[key]
    
    response = await client.messages.create(
        model="claude-sonnet-4-5",
        thinking={"type": "enabled", "budget_tokens": budget},
        messages=[{"role": "user", "content": query}]
    )
    
    response_cache[key] = response
    return response
```

La clave de caché es un hash de la query. El diccionario `response_cache` vive en la memoria del proceso; el propio código recomienda Redis en producción.

## Paso 4: Separar el razonamiento de la respuesta

A veces quieres el razonamiento para auditarlo o mostrárselo al usuario:

```python
def extract_thinking_and_response(response) -> tuple[str, str]:
    thinking = ""
    answer = ""
    
    for block in response.content:
        if block.type == "thinking":
            thinking = block.thinking
        elif block.type == "text":
            answer = block.text
    
    return thinking, answer

# Uso para debugging o transparencia
thinking, answer = extract_thinking_and_response(response)
print(f"El modelo razonó así:\n{thinking[:500]}...")
print(f"\nRespuesta final:\n{answer}")
```

La función recorre `response.content` y guarda por separado el bloque `thinking` y el bloque `text`. Si piensas mostrar el razonamiento al usuario, lee antes el Antipatrón 3.

## Antipatrones que debes evitar

Estos errores cuestan dinero sin mejorar la calidad.

### Antipatrón 1: Activar Extended Thinking para todo

El error más común y caro. Extended Thinking no mejora la generación de contenido, clasificación simple, extracción de datos estructurados, o resúmenes de texto.

**No hagas esto:**

```python
# Cada request tiene Extended Thinking aunque no lo necesite
response = client.messages.create(
    thinking={"type": "enabled", "budget_tokens": 10000},  # ❌
    messages=[{"role": "user", "content": "Resume este email en 3 puntos"}]
)
```

**Haz esto:**

```python
response = client.messages.create(
    thinking={"type": "disabled"},  # ✓ para tareas simples
    messages=[{"role": "user", "content": "Resume este email en 3 puntos"}]
)
```

### Antipatrón 2: Budget demasiado alto por defecto

`budget_tokens=16000` no siempre produce mejor resultado que `budget_tokens=5000`. La calidad se aplana rápidamente.

<aside class="callout" data-type="tip">

**Consejo:** empieza con 2000-5000 y sube solo si los resultados no son suficientes.

</aside>

### Antipatrón 3: Mostrar el razonamiento sin filtrar

Si expones el bloque de pensamiento al usuario, puede contener razonamiento que parece incorrecto aunque la conclusión final sea correcta. El proceso de razonamiento interno puede explorar hipótesis falsas antes de descartarlas.

<aside class="callout" data-type="warning">

**Cuidado:** no asumas que el pensamiento es siempre "limpio". Filtra o revisa el razonamiento antes de mostrarlo.

</aside>

### Antipatrón 4: No medir si ayuda

Implementa métricas para saber si Extended Thinking mejora la calidad en tu caso de uso específico. En algunos dominios, la diferencia es marginal y no justifica el coste.

```python
# Evalúa con y sin thinking en tu dataset de test
results_with_thinking = evaluate_model(queries, thinking_enabled=True)
results_without_thinking = evaluate_model(queries, thinking_enabled=False)

improvement = results_with_thinking.accuracy - results_without_thinking.accuracy
cost_ratio = results_with_thinking.cost / results_without_thinking.cost

print(f"Mejora de calidad: {improvement:.1%}")
print(f"Factor de coste: {cost_ratio:.1f}x")
# Decide si vale la pena
```

El fragmento supone que `evaluate_model` ya existe. Compara la mejora de calidad con el factor de coste y decide si vale la pena.

## Qué sigue

- Muestra el razonamiento y la respuesta en una interfaz con [streaming en una aplicación web](/blog/streaming-respuestas-llm/).
- Reduce el coste del contexto repetido con [prompt caching](/blog/prompt-caching-anthropic/).
- Repite la evaluación del Antipatrón 4 con tu propio dataset de test antes de subir el presupuesto.

*Patrones derivados de implementaciones en producción durante Q1 2026.*
