---
title: 'Structured outputs avanzado: más allá del JSON básico'
description: >-
  JSON mode y structured outputs son solo el principio. Patrones avanzados para
  extraer datos complejos, manejar casos edge, y construir pipelines de
  extracción robustos en producción.
pubDate: '2026-05-11'
category: tutorial
tags:
  - structured-outputs
  - json
  - tutorial
  - producción
author: slagosdev
---

Structured outputs (JSON mode) resolvió el problema obvio: hacer que el LLM devuelva JSON válido en lugar de texto libre con JSON mezclado. Pero en producción, los casos de uso son más complejos: schemas anidados, arrays de longitud variable, campos opcionales, validación de dominio, y extracción de múltiples entidades de un mismo texto.

En esta guía vas a cubrir esos casos con cinco patrones en Python: validación de dominio, múltiples entidades, reintentos ante JSON roto, modo estricto de OpenAI y procesamiento por lotes.

## Resumen en 30 segundos

- **Validación:** un modelo Pydantic con `field_validator` comprueba el dominio, no solo la forma del JSON.
- **Entidades múltiples:** una lista de modelos anidados extrae varios productos de un mismo pedido.
- **Robustez:** si el JSON viene roto, se extrae con una expresión regular y se reintenta con un prompt de corrección.
- **Escala:** un semáforo de `asyncio` limita las peticiones concurrentes al procesar miles de documentos.

## Qué necesitas

- Python con los paquetes `pydantic[email]` (el extra `email` instala `email-validator`, que necesita `EmailStr`), `anthropic` y `openai`. El modo estricto del Paso 4 usa `openai`.
- Una API key de Anthropic y otra de OpenAI, configuradas para sus clientes. Mantenlas fuera del repositorio.
- Conocer Pydantic, `async/await` y expresiones regulares básicas.
- Un conjunto de textos propio (emails, pedidos, reseñas) sobre el que extraer datos.

<figure>
<svg viewBox="0 0 480 372" width="100%" role="img" aria-labelledby="sa-title sa-desc" style="max-width:480px;font-family:inherit">
<title id="sa-title">Extracción con reintento</title>
<desc id="sa-desc">Flujo de arriba abajo. El texto de entrada va al LLM, que devuelve JSON. Se extrae el JSON y se valida con Pydantic. Si es válido, se obtiene el objeto del schema. Si falla, se corrige con el LLM y se vuelve a validar, hasta max_retries; después el resultado es None.</desc>
<defs><marker id="sa-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="currentColor"/></marker></defs>
<rect x="60" y="10" width="360" height="56" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.5"/>
<text x="240" y="33" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">Texto de entrada</text>
<text x="240" y="53" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">email, pedido, reseña</text>
<line x1="240" y1="66" x2="240" y2="93" stroke="currentColor" stroke-width="1.5" marker-end="url(#sa-arrow)"/>
<rect x="60" y="96" width="360" height="56" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.5"/>
<text x="240" y="119" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">El LLM devuelve JSON</text>
<text x="240" y="139" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">a veces con texto extra</text>
<line x1="240" y1="152" x2="240" y2="179" stroke="currentColor" stroke-width="1.5" marker-end="url(#sa-arrow)"/>
<rect x="60" y="182" width="360" height="56" rx="8" style="fill:rgb(var(--tutorial-accent, 0 151 167) / 0.14);stroke:rgb(var(--tutorial-accent, 0 151 167))"/>
<text x="240" y="205" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">Extraes y validas el JSON</text>
<text x="240" y="225" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">regex + json.loads + Pydantic</text>
<line x1="240" y1="238" x2="125" y2="275" stroke="currentColor" stroke-width="1.5" marker-end="url(#sa-arrow)"/>
<line x1="240" y1="238" x2="345" y2="275" stroke="currentColor" stroke-width="1.5" marker-end="url(#sa-arrow)"/>
<rect x="20" y="278" width="210" height="76" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.5"/>
<text x="125" y="304" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">Es válido</text>
<text x="125" y="326" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">objeto del schema</text>
<rect x="250" y="278" width="210" height="76" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.5"/>
<text x="355" y="298" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">Falla</text>
<text x="355" y="320" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">corrige con el LLM</text>
<text x="355" y="340" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">tras max_retries: None</text>
<path d="M460 316 H472 V210 H422" fill="none" stroke="currentColor" stroke-width="1.5" marker-end="url(#sa-arrow)"/>
</svg>
<figcaption><small>Extracción con validación y reintento de corrección. Elaboración propia.</small></figcaption>
</figure>

## Paso 1: Extraer con Pydantic y validación de dominio

`ContactInfo` declara casi todos los campos como opcionales y su validador `validate_phone` descarta los teléfonos con menos de 9 dígitos. `EmailAnalysis` anida `ContactInfo` como remitente. `analyze_email` pide el JSON en el prompt, lo carga con `json.loads` y lo valida construyendo `EmailAnalysis`. `texto_de` devuelve el bloque de texto de la respuesta: Claude Haiku 5.5 puede abrirla con bloques `thinking`, así que no se lee `content[0]` por posición. Los pasos 2, 3 y 5 reutilizan estas definiciones.

```python
from pydantic import BaseModel, field_validator, EmailStr
from anthropic import Anthropic
import json

client = Anthropic()

def texto_de(response) -> str:
    # La respuesta puede empezar por bloques "thinking": busca el de texto
    return next(b.text for b in response.content if b.type == "text")

class ContactInfo(BaseModel):
    nombre: str
    email: EmailStr | None = None
    telefono: str | None = None
    empresa: str | None = None
    
    @field_validator("telefono")
    @classmethod
    def validate_phone(cls, v):
        if v is not None:
            # Normalizar formato de teléfono
            digits = "".join(filter(str.isdigit, v))
            if len(digits) < 9:
                return None  # teléfono inválido, lo descartamos
        return v

class EmailAnalysis(BaseModel):
    remitente: ContactInfo
    asunto: str
    tipo: str  # "soporte", "ventas", "queja", "informacion"
    urgencia: int  # 1-5
    puntos_clave: list[str]
    accion_requerida: bool
    
def analyze_email(email_text: str) -> EmailAnalysis:
    response = client.messages.create(
        model="claude-haiku-5-5",
        max_tokens=1024,
        output_config={"effort": "low"},
        messages=[{
            "role": "user",
            "content": f"""Analiza este email y extrae la información en JSON.

Email:
{email_text}

Devuelve SOLO JSON válido con esta estructura:
{{
  "remitente": {{
    "nombre": "...",
    "email": "...",
    "telefono": "...",
    "empresa": "..."
  }},
  "asunto": "...",
  "tipo": "soporte|ventas|queja|informacion",
  "urgencia": 1-5,
  "puntos_clave": ["...", "..."],
  "accion_requerida": true/false
}}

Usa null para campos que no están disponibles."""
        }]
    )
    
    # Parsear y validar con Pydantic
    data = json.loads(texto_de(response))
    return EmailAnalysis(**data)
```

<aside class="callout" data-type="warning">

**Cuidado:** Claude Haiku 5.5 razona por defecto, y ese razonamiento cuenta para `max_tokens`. Por eso las llamadas llevan `output_config={"effort": "low"}`: deja más margen para el JSON.

</aside>

<aside class="callout" data-type="tip">

**Consejo:** el prompt pide `null` para los campos que no están disponibles. Es lo que permite que los campos opcionales del modelo no fallen cuando el texto no trae ese dato.

</aside>

## Paso 2: Extraer múltiples entidades

Para textos que contienen múltiples entidades del mismo tipo, `PedidoExtraido` declara `productos` como una lista de `Producto`. `extract_order` sigue el mismo patrón del paso anterior, con un prompt que muestra la estructura esperada y `max_tokens` más alto.

```python
class Producto(BaseModel):
    nombre: str
    precio: float | None
    cantidad: int | None
    sku: str | None

class PedidoExtraido(BaseModel):
    numero_pedido: str | None
    fecha: str | None
    cliente: str | None
    productos: list[Producto]
    total: float | None

def extract_order(text: str) -> PedidoExtraido:
    response = client.messages.create(
        model="claude-haiku-5-5",
        max_tokens=2048,
        output_config={"effort": "low"},
        messages=[{
            "role": "user",
            "content": f"""Extrae todos los datos del pedido de este texto.

{text}

JSON con estructura:
{{
  "numero_pedido": "...",
  "fecha": "YYYY-MM-DD o null",
  "cliente": "...",
  "productos": [
    {{"nombre": "...", "precio": 0.0, "cantidad": 0, "sku": "..."}},
    ...
  ],
  "total": 0.0
}}"""
        }]
    )
    
    data = json.loads(texto_de(response))
    return PedidoExtraido(**data)
```

## Paso 3: Manejar errores de parsing con reintentos

`safe_extract` busca un objeto JSON dentro del texto con una expresión regular, porque a veces el modelo añade texto extra. Si falla, `fix_json_with_llm` pide al modelo que corrija el JSON y se vuelve a intentar hasta `max_retries`. Si no hay forma, devuelve `None`.

```python
import re
from typing import TypeVar, Type

T = TypeVar("T", bound=BaseModel)

def safe_extract(text: str, schema: Type[T], max_retries: int = 2) -> T | None:
    for attempt in range(max_retries + 1):
        try:
            # Intentar extraer JSON del texto (a veces el modelo añade texto extra)
            json_match = re.search(r'\{.*\}', text, re.DOTALL)
            if not json_match:
                raise ValueError("No JSON encontrado en la respuesta")
            
            data = json.loads(json_match.group())
            return schema(**data)
        
        except (json.JSONDecodeError, ValueError) as e:
            if attempt < max_retries:
                # Reintentar con un prompt de corrección
                text = fix_json_with_llm(text, str(e))
            else:
                return None

def fix_json_with_llm(broken_text: str, error: str) -> str:
    response = client.messages.create(
        model="claude-haiku-5-5",
        max_tokens=512,
        output_config={"effort": "low"},
        messages=[{
            "role": "user",
            "content": f"""El siguiente texto contiene JSON inválido. Error: {error}

Texto:
{broken_text}

Devuelve SOLO el JSON corregido y válido, sin explicaciones."""
        }]
    )
    return texto_de(response)
```

<aside class="callout" data-type="warning">

**Cuidado:** `safe_extract` puede devolver `None`. Quien la llame debe comprobarlo antes de usar el resultado, como hace el filtro de `exitosos` en el Paso 5.

</aside>

## Paso 4: Usar el modo estricto de OpenAI

OpenAI ofrece structured outputs en modo estricto que garantiza que el output coincide con el schema. Aquí `classify_review` pasa la clase Pydantic como `text_format` a `client.responses.parse`, la API que usa la guía oficial, y lee el resultado ya validado en `output_parsed`.

```python
from openai import OpenAI
from pydantic import BaseModel

openai_client = OpenAI()

class CalificacionResena(BaseModel):
    sentimiento: str  # "positivo", "negativo", "neutro"
    puntuacion: int   # 1-5
    aspectos_positivos: list[str]
    aspectos_negativos: list[str]
    resumen: str

def classify_review(review: str) -> CalificacionResena:
    response = openai_client.responses.parse(
        model="gpt-6-luna",
        input=[
            {"role": "system", "content": "Analiza reseñas de productos y extrae información estructurada."},
            {"role": "user", "content": review}
        ],
        text_format=CalificacionResena,
    )
    return response.output_parsed
```

El modo estricto de OpenAI garantiza JSON válido que cumple el schema. El tradeoff: el schema debe ser más simple (no todos los tipos de Pydantic están soportados).

## Paso 5: Procesar documentos a escala

Para procesar miles de documentos, `extract_batch` lanza las extracciones con `asyncio.gather` y un semáforo que permite un máximo de 10 requests concurrentes. Cada texto pasa por `safe_extract`.

```python
import asyncio
from anthropic import AsyncAnthropic

async_client = AsyncAnthropic()

async def extract_batch(texts: list[str], schema: Type[T]) -> list[T | None]:
    semaphore = asyncio.Semaphore(10)  # máximo 10 requests concurrentes
    
    async def extract_one(text: str) -> T | None:
        async with semaphore:
            response = await async_client.messages.create(
                model="claude-haiku-5-5",
                max_tokens=1024,
                output_config={"effort": "low"},
                messages=[{"role": "user", "content": f"Extrae en JSON: {text}"}]
            )
            return safe_extract(texto_de(response), schema)
    
    return await asyncio.gather(*[extract_one(text) for text in texts])

# Uso: aquí `documentos` y `MiSchema` son de ejemplo; sustitúyelos por los tuyos
documentos = [
    "Pedido A1: 2 teclados a 45,50 EUR cada uno. Total: 91 EUR.",
    "Pedido A2: 1 ratón a 20 EUR. Total: 20 EUR.",
]
MiSchema = PedidoExtraido

results = asyncio.run(extract_batch(documentos, MiSchema))
exitosos = [r for r in results if r is not None]
print(f"Extraídos: {len(exitosos)}/{len(documentos)}")
```

Este bloque reutiliza `BaseModel`, `Type`, `T`, `safe_extract` y `texto_de` de los pasos anteriores. En el uso final, `documentos` es tu lista de textos y `MiSchema` es uno de tus modelos Pydantic (aquí `PedidoExtraido`, del Paso 2). Prueba primero con pocos textos antes de lanzar el lote completo.

*Patrones validados en pipelines de extracción de datos en producción procesando miles de documentos diarios.*

## Qué sigue

- Repasa lo básico del modo estricto en [Structured Outputs de OpenAI](/blog/openai-structured-outputs/).
- Entiende qué garantiza un schema y dónde sigue fallando en [structured outputs y JSON Schema](/blog/structured-outputs-json-schema/).
- Combina la extracción con [tool use en Claude](/blog/llamar-herramientas-claude/) para que el modelo llame funciones tuyas.

## Fuentes

- [Structured Outputs de OpenAI](https://developers.openai.com/api/docs/guides/structured-outputs).
- [Migrar a la Responses API](https://developers.openai.com/api/docs/guides/migrate-to-responses).
- [Thinking en la API de Claude](https://platform.claude.com/docs/en/build-with-claude/thinking).
- [Modelos de Claude](https://platform.claude.com/docs/en/about-claude/models/overview).
