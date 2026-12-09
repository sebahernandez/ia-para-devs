---
title: 'Tutorial: cómo hacer que tu pipeline RAG sea evaluable desde el día uno'
description: >-
  Montar un RAG es fácil. Saber si funciona es lo difícil. Un tutorial práctico
  para instrumentar la evaluación antes de que el sistema esté en producción.
pubDate: '2026-06-23'
category: tutorial
tags:
  - rag
  - evaluacion
  - tutorial
  - produccion
author: slagosdev
---

La mayoría de tutoriales de RAG terminan cuando el sistema devuelve una respuesta. El problema es que "devuelve una respuesta" y "devuelve una buena respuesta" son cosas muy distintas, y sin evaluación no puedes distinguirlas. Este tutorial va sobre lo segundo.

En esta guía vas a montar un dataset de evaluación, hacer que tu pipeline devuelva metadata evaluable y medir cada cambio contra ese dataset.

## Resumen en 30 segundos

- **Qué resuelve:** sin evaluación no distingues una respuesta cualquiera de una buena respuesta.
- **Qué mides:** tres métricas separadas: context recall, faithfulness y answer relevance.
- **Con qué:** un dataset de 30-50 pares pregunta/respuesta de tu dominio, guardado en un JSON simple.
- **Cómo se usa:** cada cambio se ejecuta contra el dataset y da tres números. Corre la evaluación en CI.

## Qué necesitas

- Un pipeline RAG con un retriever y un LLM, como el que envuelve `rag_query` en el Paso 2.
- Python para el código de los ejemplos.
- De 30 a 50 pares pregunta/respuesta representativos de tu dominio.
- Un LLM que haga de juez para faithfulness y answer relevance.
- Un CI donde ejecutar la evaluación.

## El error de empezar sin métricas

El flujo típico es: montar el retriever, conectar el LLM, probar tres preguntas a mano, ver que "funciona" y desplegar. Un mes después alguien reporta respuestas malas y no tienes forma de saber si el problema es el retrieval, el prompt o el modelo.

La solución no es compleja: define métricas antes de escribir la lógica de generación.

## Las tres métricas mínimas

Para un RAG necesitas medir tres cosas separadas, porque fallan por motivos distintos:

1. **Context recall**: ¿el retriever trajo los documentos que contienen la respuesta? Si esto falla, ningún LLM te salva.
2. **Faithfulness**: ¿la respuesta se apoya en el contexto recuperado o el modelo se lo inventó?
3. **Answer relevance**: ¿la respuesta contesta realmente la pregunta?

<figure>
<svg viewBox="0 0 480 360" width="100%" role="img" aria-labelledby="ev-title ev-desc" style="max-width:480px;font-family:inherit">
<title id="ev-title">Cómo se evalúa un pipeline RAG</title>
<desc id="ev-desc">El dataset de evaluación alimenta la función rag_query, que devuelve la respuesta, los ids recuperados y el contexto. Con esa metadata se calculan tres métricas: context recall con los ids recuperados, y faithfulness y answer relevance con un LLM como juez. Las tres métricas se ejecutan en CI con un umbral mínimo que bloquea el merge.</desc>
<defs><marker id="ev-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="currentColor"/></marker></defs>
<rect x="40" y="10" width="400" height="56" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.5"/>
<text x="240" y="33" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">Dataset de evaluación</text>
<text x="240" y="53" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">pregunta, ground_truth, relevant_docs</text>
<line x1="240" y1="66" x2="240" y2="93" stroke="currentColor" stroke-width="1.5" marker-end="url(#ev-arrow)"/>
<rect x="40" y="96" width="400" height="56" rx="8" style="fill:rgb(var(--tutorial-accent, 0 151 167) / 0.14);stroke:rgb(var(--tutorial-accent, 0 151 167))"/>
<text x="240" y="119" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">rag_query(question)</text>
<text x="240" y="139" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">answer, retrieved_ids, context</text>
<line x1="80" y1="152" x2="80" y2="189" stroke="currentColor" stroke-width="1.5" marker-end="url(#ev-arrow)"/>
<line x1="240" y1="152" x2="240" y2="189" stroke="currentColor" stroke-width="1.5" marker-end="url(#ev-arrow)"/>
<line x1="400" y1="152" x2="400" y2="189" stroke="currentColor" stroke-width="1.5" marker-end="url(#ev-arrow)"/>
<rect x="4" y="192" width="152" height="64" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.5"/>
<text x="80" y="219" text-anchor="middle" font-size="14" font-weight="700" fill="currentColor">Context recall</text>
<text x="80" y="239" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">retrieved_ids</text>
<rect x="164" y="192" width="152" height="64" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.5"/>
<text x="240" y="219" text-anchor="middle" font-size="14" font-weight="700" fill="currentColor">Faithfulness</text>
<text x="240" y="239" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">LLM juez</text>
<rect x="324" y="192" width="152" height="64" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.5"/>
<text x="400" y="219" text-anchor="middle" font-size="14" font-weight="700" fill="currentColor">Answer relevance</text>
<text x="400" y="239" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">LLM juez</text>
<line x1="80" y1="256" x2="80" y2="276" stroke="currentColor" stroke-width="1.5"/>
<line x1="240" y1="256" x2="240" y2="289" stroke="currentColor" stroke-width="1.5" marker-end="url(#ev-arrow)"/>
<line x1="400" y1="256" x2="400" y2="276" stroke="currentColor" stroke-width="1.5"/>
<line x1="80" y1="276" x2="400" y2="276" stroke="currentColor" stroke-width="1.5"/>
<rect x="40" y="292" width="400" height="56" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.5"/>
<text x="240" y="315" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">CI con umbral mínimo</text>
<text x="240" y="335" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">si baja el recall, no hay merge</text>
</svg>
<figcaption><small>De las preguntas del dataset a las tres métricas y al CI. Elaboración propia.</small></figcaption>
</figure>

## Paso 1: Montar el dataset de evaluación

No necesitas miles de ejemplos. Empieza con 30-50 pares pregunta/respuesta representativos de tu dominio. Guárdalos en un JSON simple. Cada entrada lleva la pregunta, la respuesta esperada (`ground_truth`) y los documentos que deberían recuperarse (`relevant_docs`).

```json
[
  {
    "question": "¿Cuál es la política de reembolso?",
    "ground_truth": "30 días desde la compra con recibo.",
    "relevant_docs": ["politica-reembolsos.md"]
  }
]
```

Este archivo es tu contrato. Cada cambio en el pipeline se valida contra él.

<aside class="callout" data-type="tip">

**Consejo:** elige preguntas que reflejen lo que preguntarán tus usuarios de verdad. Es mejor un dataset pequeño y representativo que uno grande y genérico.

</aside>

## Paso 2: Instrumentar el pipeline

La idea clave es que cada componente devuelva metadata evaluable. El retriever no solo devuelve texto: devuelve qué documentos usó. La generación no solo devuelve la respuesta: registra qué contexto recibió.

En `rag_query`, `retrieved_ids` sirve para context recall y `context` sirve para faithfulness. `retriever` y `llm` son marcadores de tus propios objetos: cualquier retriever cuyos documentos tengan `id` y `text`, y cualquier LLM con un método de generación.

```python
def rag_query(question):
    docs = retriever.search(question, k=5)
    answer = llm.generate(question, context=docs)
    return {
        "answer": answer,
        "retrieved_ids": [d.id for d in docs],  # para context recall
        "context": [d.text for d in docs],       # para faithfulness
    }
```

## Paso 3: Medir con el dataset

Con esa metadata, calcular context recall es comparar `retrieved_ids` con `relevant_docs`. Faithfulness y relevance se pueden medir con un LLM como juez sobre `context` y `answer`.

Este ejemplo recorre el dataset, ejecuta `rag_query` con cada pregunta y calcula el context recall de cada una. Supone que el `id` de cada documento coincide con el nombre que pusiste en `relevant_docs`, y que guardaste el JSON del Paso 1 como `dataset.json`.

```python
import json

with open("dataset.json", encoding="utf-8") as f:
    dataset = json.load(f)

for ejemplo in dataset:
    resultado = rag_query(ejemplo["question"])
    relevantes = set(ejemplo["relevant_docs"])
    recuperados = set(resultado["retrieved_ids"])
    recall = len(relevantes & recuperados) / len(relevantes)
    print(ejemplo["question"], recall)
```

<aside class="callout" data-type="warning">

**Cuidado:** si el recall es bajo, el problema está en el retriever, no en el LLM. Si esto falla, ningún LLM te salva.

</aside>

## El bucle que importa

Una vez tienes esto, cada cambio (subir `k`, cambiar el embedding, tocar el prompt) se ejecuta contra el dataset y te da tres números. Si el faithfulness baja al cambiar el modelo, lo sabes en minutos, no en un incidente de producción.

## La parte aburrida que nadie hace

Ejecuta esta evaluación en CI. No como algo manual que corres "cuando te acuerdas". Un umbral mínimo de context recall que bloquee el merge convierte la evaluación de intención en garantía.

Montar el RAG te lleva una tarde. Hacerlo evaluable te lleva otra tarde. Esa segunda tarde es la que separa un prototipo de un sistema en el que puedes confiar.

## Qué sigue

- Cuando cambies el retriever, mide el efecto con [reranking con ColBERT](/blog/rag-colbert-reranking/).
- Si aún no tienes el pipeline base, mira cómo [construir un sistema RAG con LangChain](/blog/construir-rag-langchain/).
- Añade trazas a tu sistema con [observabilidad de LLMs con OpenTelemetry](/blog/observabilidad-llms-opentelemetry/).
