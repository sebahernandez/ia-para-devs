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

Extended Thinking es una herramienta poderosa que es fácil usar mal. En los modelos actuales, como `claude-sonnet-5-5`, funciona como thinking adaptativo: el modelo decide cuándo y cuánto razonar, y tú marcas la intensidad con `output_config.effort`. El presupuesto manual `budget_tokens` ya no se acepta y devuelve un error 400.

Después de implementarlo en aplicaciones reales, estos son los patrones que producen buenos resultados y los antipatrones que cuestan dinero sin mejorar la calidad.

## Resumen en 30 segundos

- **Esfuerzo adaptativo:** no uses el mismo nivel de `effort` para todas las queries; define niveles según la complejidad.
- **UX:** el razonamiento añade latencia, así que usa streaming para mostrar la respuesta mientras se genera.
- **Coste:** cachea las respuestas de queries repetidas, porque razonar a fondo es caro.
- **Antipatrones:** no subas el esfuerzo para todo, no uses `xhigh` o `max` por defecto, no muestres el razonamiento sin filtrar y mide si ayuda.

## Qué necesitas

- Python y el SDK de Anthropic (`pip install anthropic`). Los ejemplos usan el cliente asíncrono `anthropic.AsyncAnthropic()` del Paso 1 y funciones `async`.
- Una API key de Anthropic. Si es tu primera vez, empieza por [primeros pasos con la API de Anthropic](/blog/primeros-pasos-anthropic-api/).
- Un modelo pequeño y rápido (`claude-haiku-5-5`) para clasificar la complejidad de las queries.
- Redis, si llevas la caché del Paso 3 a producción.

Los patrones 1, 2 y 4 encajan en un mismo flujo. El patrón 3 (caché) se añade delante cuando las queries se repiten.

<figure>
<svg viewBox="0 0 480 420" width="100%" role="img" aria-labelledby="et-title et-desc" style="max-width:480px;font-family:inherit">
<title id="et-title">Flujo de los patrones de Extended Thinking</title>
<desc id="et-desc">Flujo de cinco pasos de arriba abajo. La query del usuario se clasifica con un modelo pequeño y rápido. Según la complejidad se elige el nivel de esfuerzo: low, medium, high o xhigh. Se llama a Claude con streaming. Al final se separan el bloque de razonamiento y el bloque de respuesta.</desc>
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
<text x="240" y="205" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">3. Elegir esfuerzo</text>
<text x="240" y="225" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">effort: low, medium, high o xhigh</text>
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

## Paso 1: Ajustar el esfuerzo según la complejidad

No uses el mismo nivel de esfuerzo para todas las queries. Define niveles según la complejidad esperada. Un modelo pequeño clasifica la query y `get_effort` devuelve el `output_config` que le corresponde:

```python
import anthropic

client = anthropic.AsyncAnthropic()

MODELO = "claude-sonnet-5-5"
MODELO_CLASIFICADOR = "claude-haiku-5-5"
NIVELES = ("simple", "medium", "complex", "critical")

def get_effort(query_type: str) -> dict:
    efforts = {
        "simple": {"effort": "low"},
        "medium": {"effort": "medium"},
        "complex": {"effort": "high"},
        "critical": {"effort": "xhigh"},
    }
    return efforts.get(query_type, efforts["simple"])

# Clasificar queries antes de llamar al modelo
async def classify_complexity(query: str) -> str:
    response = await client.messages.create(
        model=MODELO_CLASIFICADOR,
        max_tokens=1024,  # espacio para el pensamiento y la palabra de respuesta
        output_config={"effort": "low"},
        system=(
            "Clasifica la complejidad de la consulta del usuario. "
            "Responde solo con una palabra: simple, medium, complex o critical."
        ),
        messages=[{"role": "user", "content": query}],
    )
    texto = "".join(b.text for b in response.content if b.type == "text")
    texto = texto.strip().lower()
    return texto if texto in NIVELES else "simple"

async def classify_and_respond(query: str):
    complexity = await classify_complexity(query)
    return await client.messages.create(
        model=MODELO,
        max_tokens=16000,
        output_config=get_effort(complexity),
        messages=[{"role": "user", "content": query}],
    )
```

`get_effort` devuelve el parámetro `output_config` de cada nivel. Si el nivel no existe, usa `simple`, es decir, esfuerzo `low`. `classify_complexity` llama a `claude-haiku-5-5`, lee solo los bloques de texto y, si la respuesta no es uno de los cuatro niveles, también cae en `simple`.

En `claude-sonnet-5-5` el thinking no se puede apagar con `{"type": "disabled"}`, que devuelve 400. Por eso el nivel `simple` usa `low`: según la documentación, a ese nivel el modelo se salta el razonamiento en la mayoría de las peticiones simples. Elige un nivel por ruta y mantenlo: cambiar `effort` entre llamadas invalida la caché de prompts de los mensajes.

<aside class="callout" data-type="tip">

**Consejo:** usa un modelo pequeño (Haiku) para clasificar la complejidad. Así no pagas el coste completo del razonamiento profundo en queries sencillas.

</aside>

## Paso 2: Usar streaming para mejorar la UX

El razonamiento añade latencia. Si el usuario espera la respuesta completa, los segundos de razonamiento se sienten eternos. Usa streaming para mostrar la respuesta mientras se genera:

```python
async def stream_with_thinking(query: str):
    async with client.messages.stream(
        model=MODELO,
        max_tokens=16000,
        thinking={"type": "adaptive", "display": "summarized"},
        output_config={"effort": "medium"},
        messages=[{"role": "user", "content": query}],
    ) as stream:
        async for event in stream:
            if event.type == "content_block_start":
                if event.content_block.type == "thinking":
                    yield {"type": "status", "text": "Analizando..."}
                elif event.content_block.type == "text":
                    yield {"type": "status", "text": "Preparando respuesta..."}
            elif event.type == "content_block_delta":
                if event.delta.type == "text_delta":
                    yield {"type": "text", "content": event.delta.text}
```

El generador emite un estado "Analizando..." cuando empieza un bloque de pensamiento y "Preparando respuesta..." cuando empieza el bloque de texto. A partir de ahí emite el texto en fragmentos. Con `display: "summarized"` el bloque de pensamiento llega con un resumen; por defecto su texto se omite.

Con thinking adaptativo el modelo puede saltarse el razonamiento en una query sencilla, así que no asumas que siempre llega un bloque de pensamiento. Muestra un indicador de "pensando..." cuando aparezca, y empieza a mostrar la respuesta en streaming cuando comienza la parte de texto.

## Paso 3: Cachear las respuestas de queries similares

Razonar a fondo es caro. Si las queries se repiten (o son variaciones de lo mismo), cachea los resultados:

```python
import hashlib

def query_key(query: str, effort: str) -> str:
    huella = f"{MODELO}|{effort}|{query}"
    return hashlib.sha256(huella.encode()).hexdigest()[:16]

# Usa Redis en producción
response_cache = {}

async def cached_thinking_response(query: str, effort: str = "medium"):
    key = query_key(query, effort)
    if key in response_cache:
        return response_cache[key]

    response = await client.messages.create(
        model=MODELO,
        max_tokens=16000,
        output_config={"effort": effort},
        messages=[{"role": "user", "content": query}],
    )

    response_cache[key] = response
    return response
```

La clave de caché es un hash del modelo, el nivel de esfuerzo y la query: si cambias el nivel, la respuesta guardada ya no sirve. El diccionario `response_cache` vive en la memoria del proceso; el propio código recomienda Redis en producción.

## Paso 4: Separar el razonamiento de la respuesta

A veces quieres el razonamiento para auditarlo o mostrárselo al usuario. Por defecto el texto del pensamiento se omite y el campo `thinking` llega vacío. Pide `display: "summarized"` y recibirás un resumen del razonamiento, no el razonamiento completo:

```python
import asyncio

def extract_thinking_and_response(response) -> tuple[str, str]:
    thinking = ""
    answer = ""

    for block in response.content:
        if block.type == "thinking":
            thinking += block.thinking
        elif block.type == "text":
            answer += block.text

    return thinking, answer

async def responder_con_razonamiento(query: str):
    response = await client.messages.create(
        model=MODELO,
        max_tokens=16000,
        thinking={"type": "adaptive", "display": "summarized"},
        output_config={"effort": "high"},
        messages=[{"role": "user", "content": query}],
    )

    # Uso para debugging o transparencia
    thinking, answer = extract_thinking_and_response(response)
    print(f"El modelo razonó así:\n{thinking[:500]}...")
    print(f"\nRespuesta final:\n{answer}")

asyncio.run(responder_con_razonamiento("¿Cuántos días hay entre el 3 de marzo y el 19 de agosto?"))
```

La función recorre `response.content` y acumula por separado los bloques `thinking` y `text`, porque una respuesta puede traer varios de cada tipo. Si piensas mostrar el razonamiento al usuario, lee antes el Antipatrón 3.

## Antipatrones que debes evitar

Estos errores cuestan dinero sin mejorar la calidad.

### Antipatrón 1: Usar un esfuerzo alto para todo

El error más común y caro. Un esfuerzo alto no mejora la generación de contenido, la clasificación simple, la extracción de datos estructurados ni los resúmenes de texto. En `claude-sonnet-5-5`, a partir de `medium` el modelo razona brevemente antes de casi cualquier respuesta, incluso un saludo, y pedirle en el prompt que piense menos casi no tiene efecto.

**No hagas esto:**

```python
# Cada request con el esfuerzo máximo aunque no lo necesite
async def resumir_mal(email: str):
    return await client.messages.create(
        model=MODELO,
        max_tokens=16000,
        output_config={"effort": "max"},  # ❌
        messages=[{"role": "user", "content": f"Resume este email en 3 puntos:\n{email}"}],
    )
```

**Haz esto:**

```python
async def resumir_bien(email: str):
    return await client.messages.create(
        model=MODELO,
        max_tokens=16000,
        output_config={"effort": "low"},  # ✓ para tareas simples
        messages=[{"role": "user", "content": f"Resume este email en 3 puntos:\n{email}"}],
    )
```

Para razonar menos, baja el nivel de `effort`: es el control que recomienda la documentación. Si una ruta debe quedar sin razonamiento previo, `claude-sonnet-5-5` acepta `thinking: {"type": "between_tools"}` con esfuerzo `high` o inferior.

### Antipatrón 2: Esfuerzo demasiado alto por defecto

`xhigh` y `max` no siempre producen mejor resultado que `medium`, y gastan muchos más tokens. La documentación recomienda reservarlos para el trabajo en el que hayas medido una mejora de calidad.

<aside class="callout" data-type="tip">

**Consejo:** para chat y trabajo sensible a la latencia, empieza con `medium` o `low`, y sube solo si tus evals mejoran. Con niveles altos, deja un `max_tokens` amplio: el razonamiento cuenta dentro de ese límite.

</aside>

### Antipatrón 3: Mostrar el razonamiento sin filtrar

Si expones el bloque de pensamiento al usuario, puede contener razonamiento que parece incorrecto aunque la conclusión final sea correcta. El proceso de razonamiento interno puede explorar hipótesis falsas antes de descartarlas. Y lo que recibes con `display: "summarized"` es un resumen, no el texto íntegro.

<aside class="callout" data-type="warning">

**Cuidado:** no asumas que el pensamiento es siempre "limpio". Filtra o revisa el razonamiento antes de mostrarlo. Tampoco pidas en el prompt que el modelo escriba su razonamiento en la respuesta: puede provocar un rechazo de tipo `reasoning_extraction`. Para verlo, usa los bloques `thinking`.

</aside>

### Antipatrón 4: No medir si ayuda

Implementa métricas para saber si un esfuerzo más alto mejora la calidad en tu caso de uso específico. En algunos dominios, la diferencia es marginal y no justifica el coste. Como no puedes comparar "con y sin thinking" en `claude-sonnet-5-5`, compara dos niveles de esfuerzo:

```python
async def evaluate_model(casos: list[tuple[str, str]], effort: str) -> dict:
    aciertos = 0
    tokens_salida = 0
    for pregunta, esperado in casos:
        response = await client.messages.create(
            model=MODELO,
            max_tokens=16000,
            output_config={"effort": effort},
            messages=[{"role": "user", "content": pregunta}],
        )
        texto = "".join(b.text for b in response.content if b.type == "text")
        aciertos += esperado.lower() in texto.lower()
        tokens_salida += response.usage.output_tokens
    return {"accuracy": aciertos / len(casos), "output_tokens": tokens_salida}

# Evalúa dos niveles en tu dataset de test: lista de (pregunta, texto esperado)
async def comparar_esfuerzos(casos: list[tuple[str, str]]):
    alto = await evaluate_model(casos, "high")
    bajo = await evaluate_model(casos, "low")

    improvement = alto["accuracy"] - bajo["accuracy"]
    cost_ratio = alto["output_tokens"] / bajo["output_tokens"]

    print(f"Mejora de calidad: {improvement:.1%}")
    print(f"Factor de coste: {cost_ratio:.1f}x")
    # Decide si vale la pena
```

`evaluate_model` es una evaluación mínima: cuenta un acierto si el texto esperado aparece en la respuesta y suma los tokens de salida, que incluyen el razonamiento. Sustitúyela por la métrica de tu caso de uso. Compara la mejora de calidad con el factor de coste y decide si vale la pena.

## Qué sigue

- Muestra el razonamiento y la respuesta en una interfaz con [streaming en una aplicación web](/blog/streaming-respuestas-llm/).
- Reduce el coste del contexto repetido con [prompt caching](/blog/prompt-caching-anthropic/).
- Repite la evaluación del Antipatrón 4 con tu propio dataset de test antes de subir el esfuerzo.

## Fuentes

- [Steering thinking](https://platform.claude.com/docs/en/build-with-claude/thinking-steering-and-cost) (consultada en diciembre de 2026).
- [Parámetro effort](https://platform.claude.com/docs/en/build-with-claude/effort).
- [Rechazos y fallback](https://platform.claude.com/docs/en/build-with-claude/refusals-and-fallback).

*Patrones derivados de implementaciones en producción durante Q1 2026, adaptados en diciembre de 2026 al thinking adaptativo.*
