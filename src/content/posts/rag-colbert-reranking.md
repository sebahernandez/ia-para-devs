---
title: >-
  Reranking con ColBERT: cómo mejorar la precisión de tu RAG sin cambiar los
  embeddings
description: >-
  El reranking es el paso más fácil de olvidar en un pipeline RAG y el que más
  mejora los resultados. ColBERT ofrece la mejor relación calidad-velocidad.
  Tutorial completo.
pubDate: '2026-01-23'
category: tutorial
tags:
  - rag
  - colbert
  - reranking
  - tutorial
author: slagosdev
---

La mayoría de implementaciones de RAG hacen búsqueda vectorial y usan directamente los N chunks más similares como contexto para el LLM. Hay un paso intermedio que mejora significativamente la calidad de los resultados y que muchos omiten: el reranking.

En esta guía vas a añadir reranking con ColBERT a tu pipeline de tres formas: con RAGatouille, sobre resultados que ya tienes y con Cohere Rerank. Después las unes en un pipeline completo.

## Resumen en 30 segundos

- **Qué resuelve:** la búsqueda vectorial por similitud de coseno es eficiente pero imprecisa. El reranking reordena los candidatos según su relevancia real para la query.
- **Cómo funciona ColBERT:** guarda embeddings por token y calcula la relevancia con MaxSim.
- **Resultado:** en las evaluaciones del post, vectorial más ColBERT sube NDCG@5 de 0.61 a 0.79.
- **Coste:** añade latencia. Con una GPU modesta, 50 candidatos tardan 50-200ms.

## Qué necesitas

- Python con `ragatouille`, que importan los Pasos 1 y 2, y con `cohere` para el Paso 3. RAGatouille no se actualiza desde mayo de 2025 y su última versión (0.0.9.post2) falla al importarse con LangChain 1.x. Instálalo así: `pip install ragatouille "langchain<1" psutil cohere`.
- Una API key de Cohere, solo para el Paso 3.
- Un pipeline con búsqueda vectorial. En los Pasos 2 y 4, `vector_search`, `bm25_search`, `reciprocal_rank_fusion`, `colbert_rerank` y `llm` son marcadores de tus propias funciones.
- Saber qué son los embeddings y la búsqueda vectorial. Si no, empieza por [búsqueda vectorial con pgvector](/blog/vector-search-pgvector/).

## Por qué el reranking importa

La búsqueda vectorial por similitud de coseno es eficiente pero imprecisa. Recupera chunks que son semánticamente "cerca" de la query, pero "cerca" en el espacio de embeddings no siempre significa "más relevante para responder esta pregunta".

El reranking añade un segundo modelo que, dado un conjunto de candidatos recuperados, los ordena de nuevo según relevancia real para la query. Este segundo modelo puede ser más lento y sofisticado porque solo opera sobre un subset pequeño (los top-K de la búsqueda inicial).

<figure>
<svg viewBox="0 0 480 334" width="100%" role="img" aria-labelledby="cb-title cb-desc" style="max-width:480px;font-family:inherit">
<title id="cb-title">Reranking sobre los candidatos de la búsqueda vectorial</title>
<desc id="cb-desc">Embudo de cuatro pasos de arriba abajo. La búsqueda vectorial rápida devuelve los 50 mejores candidatos. El reranking con ColBERT los reordena por relevancia real. Quedan los 5 finales. El LLM genera la respuesta con ese contexto de calidad.</desc>
<defs><marker id="cb-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="currentColor"/></marker></defs>
<rect x="40" y="10" width="400" height="56" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.5"/>
<text x="240" y="33" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">1. Búsqueda vectorial</text>
<text x="240" y="53" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">rápida: top-50 candidatos</text>
<line x1="240" y1="66" x2="240" y2="93" stroke="currentColor" stroke-width="1.5" marker-end="url(#cb-arrow)"/>
<rect x="70" y="96" width="340" height="56" rx="8" style="fill:rgb(var(--tutorial-accent, 0 151 167) / 0.14);stroke:rgb(var(--tutorial-accent, 0 151 167))"/>
<text x="240" y="119" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">2. Reranking con ColBERT</text>
<text x="240" y="139" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">reordena por relevancia real</text>
<line x1="240" y1="152" x2="240" y2="179" stroke="currentColor" stroke-width="1.5" marker-end="url(#cb-arrow)"/>
<rect x="110" y="182" width="260" height="56" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.5"/>
<text x="240" y="205" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">3. Top-5 finales</text>
<text x="240" y="225" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">los mejor ordenados</text>
<line x1="240" y1="238" x2="240" y2="265" stroke="currentColor" stroke-width="1.5" marker-end="url(#cb-arrow)"/>
<rect x="140" y="268" width="200" height="56" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.5"/>
<text x="240" y="291" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">4. LLM</text>
<text x="240" y="311" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">contexto de calidad</text>
</svg>
<figcaption><small>El reranking solo opera sobre el subset pequeño que devuelve la búsqueda inicial. Elaboración propia.</small></figcaption>
</figure>

## ColBERT: la mejor opción práctica

ColBERT (Contextualized Late Interaction over BERT) es el estándar de facto para reranking eficiente. Su característica clave: en lugar de comprimir todo el documento en un solo vector, mantiene embeddings individuales por token y calcula la relevancia mediante "MaxSim" (suma de las similitudes máximas entre tokens de query y documento).

Esto lo hace más preciso que embeddings de documento completo y más rápido que modelos cross-encoder completos.

## Paso 1: Indexar y buscar con RAGatouille

RAGatouille es la opción más fácil. Cargas el modelo preentrenado `colbert-ir/colbertv2.0`, indexas una lista de documentos y buscas con reranking incluido. Aquí los documentos son textos de ejemplo; usa los tuyos. Si lo ejecutas como script, ponlo dentro de `if __name__ == "__main__":`, como pide el README de RAGatouille.

```python
from ragatouille import RAGPretrainedModel

# Cargar modelo preentrenado
RAG = RAGPretrainedModel.from_pretrained("colbert-ir/colbertv2.0")

# Indexar documentos
RAG.index(
    collection=["documento 1...", "documento 2...", "documento 3..."],
    index_name="mi_indice",
    max_document_length=180,
    split_documents=True,
)

# Buscar con reranking incluido
resultados = RAG.search(query="¿Cómo funciona la atención multi-cabeza?", k=5)
```

<aside class="callout" data-type="tip">

**Consejo:** prueba primero con unos pocos documentos. Así compruebas que el índice y la búsqueda funcionan antes de indexar todo tu corpus.

</aside>

## Paso 2: Reordenar los resultados de tu búsqueda actual

Si ya tienes un pipeline de búsqueda vectorial, puedes añadir ColBERT solo para el reranking. La función `rerank_results` llama a `reranker.rerank`, que devuelve los `top_k` mejores candidatos como diccionarios con `content`, `score` y `rank`, ya ordenados de mayor a menor score. La función se queda con el texto de cada uno.

Debajo se ve el uso en el pipeline: una búsqueda vectorial rápida trae 50 candidatos, el reranking deja los 5 finales y el LLM responde con ese contexto.

```python
from ragatouille import RAGPretrainedModel

reranker = RAGPretrainedModel.from_pretrained("colbert-ir/colbertv2.0")

def rerank_results(query: str, candidates: list[str], top_k: int = 5) -> list[str]:
    # rerank devuelve los top_k ya ordenados: [{"content", "score", "rank"}, ...]
    results = reranker.rerank(query=query, documents=candidates, k=top_k)
    return [r["content"] for r in results]

# En tu pipeline:
# 1. Búsqueda vectorial rápida: top-50 candidatos
candidatos = vector_search(query, top_k=50)

# 2. Reranking preciso: top-5 finales
contexto_final = rerank_results(query, candidatos, top_k=5)

# 3. LLM con contexto de calidad
respuesta = llm.generate(query=query, context=contexto_final)
```

## Paso 3: Usar Cohere Rerank (hosted)

Si no quieres gestionar el modelo localmente, Cohere ofrece un servicio de reranking. Le pasas la query y los candidatos, y devuelve los `top_n` mejor ordenados. Con `r.index` recuperas el documento original de cada resultado.

```python
import cohere

co = cohere.ClientV2("TU_API_KEY")

response = co.rerank(
    query="tu query aquí",
    documents=candidatos,
    model="rerank-v5.0-pro",  # multilingüe, incluye español
    top_n=5,
)

resultados_reranked = [candidatos[r.index] for r in response.results]
```

<aside class="callout" data-type="warning">

**Cuidado:** reemplaza `TU_API_KEY` por tu clave, pero no la escribas en el código que subes al repositorio. El modelo `rerank-v5.0-pro` es multilingüe e incluye el español entre sus idiomas principales.

</aside>

## Paso 4: Montar el pipeline completo

Este es el pipeline recomendado. Busca con vectores y con BM25 en paralelo, fusiona los resultados con RRF, hace el reranking con ColBERT y genera la respuesta. `k_retrieve` y `k_final` fijan cuántos candidatos traes y cuántos te quedas.

```python
async def rag_pipeline(query: str, k_retrieve: int = 50, k_final: int = 5):
    # 1. Búsqueda vectorial + BM25 en paralelo
    vector_results = await vector_search(query, k=k_retrieve)
    bm25_results = await bm25_search(query, k=k_retrieve)
    
    # 2. Fusion de resultados (RRF)
    combined = reciprocal_rank_fusion(vector_results, bm25_results)[:k_retrieve]
    
    # 3. Reranking con ColBERT
    final_context = await colbert_rerank(query, combined, k=k_final)
    
    # 4. Generación
    return await llm.generate(query=query, context=final_context)
```

## Métricas: cuánto mejora

En nuestras evaluaciones sobre bases de conocimiento técnicas en español:

| Pipeline | NDCG@5 | MRR |
|----------|--------|-----|
| Solo vectorial | 0.61 | 0.54 |
| Vectorial + BM25 híbrido | 0.68 | 0.61 |
| Vectorial + ColBERT reranking | 0.79 | 0.73 |
| Vectorial + BM25 + ColBERT | 0.83 | 0.78 |

El reranking con ColBERT añade más valor que el híbrido vectorial+BM25 solo.

## Latencia

<aside class="callout" data-type="warning">

**Cuidado:** ColBERT añade latencia. En un servidor con una GPU modesta, reranking sobre 50 candidatos toma 50-200ms. En CPU, puede subir a 500ms-1s.

</aside>

Para aplicaciones interactivas donde la latencia importa, considera:

1. Reducir el pool de candidatos (top-20 en lugar de top-50)
2. Usar versiones destiladas de ColBERT (más rápidas, algo menos precisas)
3. Usar Cohere Rerank para evitar gestionar el modelo

## Qué sigue

- Profundiza en el reranking con [reranking en RAG](/blog/reranking-rag-precision/).
- Si aún no tienes la base del pipeline, mira cómo [construir un sistema RAG con LangChain](/blog/construir-rag-langchain/).
- Comprueba con tus propios datos cuánto mejora usando un [pipeline RAG evaluable](/blog/rag-evaluable-tutorial/).

## Fuentes

- ColBERT v2: "ColBERTv2: Effective and Efficient Retrieval via Lightweight Late Interaction" (Santhanam et al., 2022).
- [RAGatouille](https://github.com/AnswerDotAI/RAGatouille), repositorio y README.
- [Modelos de Cohere](https://docs.cohere.com/docs/models) y [guía de reranking](https://docs.cohere.com/docs/reranking-quickstart).
