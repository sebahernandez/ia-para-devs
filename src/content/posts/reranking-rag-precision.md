---
title: 'Reranking: el paso barato que arregla la mitad de los RAG malos'
description: >-
  Tu retriever trae documentos aproximadamente relevantes. Un reranker los
  reordena por relevancia real antes de pasarlos al modelo. Cómo y por qué
  añadirlo.
pubDate: '2026-07-20'
category: tutorial
tags:
  - rag
  - reranking
  - embeddings
  - tutorial
author: slagosdev
---

La queja más común sobre los RAG es "recupera cosas relevantes pero no las mejores". Casi siempre la causa es la misma: la búsqueda vectorial optimiza para velocidad, no para precisión fina. El reranking es el eslabón que falta, y es sorprendentemente barato de añadir.

En este tutorial lo vas a ver funcionar: recuperas candidatos con embeddings, los reordenas con un cross-encoder y armas el contexto que le pasarías al LLM. Todo corre en tu máquina, sin API key ni base de datos.

## Resumen en 30 segundos

- **Qué haces:** recuperas ancho con embeddings, reordenas fino con un cross-encoder y entregas estrecho al LLM.
- **Con qué:** Python y `sentence-transformers`, con dos modelos multilingües pequeños que se ejecutan en local.
- **Qué ves:** un documento que la búsqueda vectorial deja en el puesto 6 y el reranker sube al puesto 1.
- **Qué no necesitas:** API key, base de datos ni llamar a un LLM.
- **Cuándo no lo uses:** si tu corpus es pequeño y homogéneo, el retriever solo ya acierta.

## Qué necesitas

- Python 3.12 (con esta versión se probó el código).
- La librería `sentence-transformers`, que instalas con `pip install sentence-transformers`.
- Conexión a internet la primera vez, para descargar los dos modelos desde Hugging Face. En la prueba ocuparon unos 0,9 GB en total en disco.

El código se probó con Python 3.12.16 y `sentence-transformers` 6.3.0. Los modelos son `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2` para recuperar y `cross-encoder/mmarco-mMiniLMv2-L12-H384-v1` para reordenar. Ambos incluyen el español (`es`) entre los idiomas de los metadatos de su ficha en Hugging Face.

## Por qué el retriever solo no basta

Los embeddings comprimen cada documento en un vector y buscas por similitud coseno. Es rapidísimo sobre millones de documentos, pero esa compresión pierde matiz: dos textos pueden quedar cerca en el espacio vectorial sin que uno responda mejor que otro a tu pregunta concreta.

## Qué hace un reranker

Un modelo cross-encoder mira **la pregunta y el documento juntos** y emite un score de relevancia real. Es más caro por par, así que no lo corres sobre toda la base: lo corres sobre los candidatos que ya trajo el retriever.

```text
1. Retriever vectorial  -> top 50 candidatos (rápido, aproximado)
2. Reranker cross-encoder -> reordena esos 50 (lento, preciso)
3. Pasas los top 5 al LLM
```

Recuperas ancho, reordenas fino, entregas estrecho. Lo mejor de los dos mundos.

<figure>
<svg viewBox="0 0 640 125" width="100%" role="img" aria-labelledby="rr-title rr-desc" style="max-width:640px;font-family:inherit">
<title id="rr-title">Pipeline de recuperación con reranking</title>
<desc id="rr-desc">Un corpus de 12 textos pasa por el retriever, un bi-encoder que usa embeddings y devuelve 8 candidatos. El reranker, un cross-encoder, reordena esos 8 candidatos y se queda con los 3 mejores. Esos 3 textos forman el contexto del prompt que recibe el LLM.</desc>
<defs><marker id="rr-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="currentColor"/></marker></defs>
<rect x="10" y="20" width="90" height="46" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.4"/>
<text x="55" y="40" text-anchor="middle" font-size="13" font-weight="700" fill="currentColor">Corpus</text>
<text x="55" y="56" text-anchor="middle" font-size="11" fill="currentColor" opacity="0.75">12 textos</text>
<rect x="186" y="20" width="90" height="46" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.4"/>
<text x="231" y="40" text-anchor="middle" font-size="13" font-weight="700" fill="currentColor">Retriever</text>
<text x="231" y="56" text-anchor="middle" font-size="11" fill="currentColor" opacity="0.75">bi-encoder</text>
<rect x="362" y="20" width="90" height="46" rx="8" style="fill:rgb(var(--tutorial-accent, 0 151 167) / 0.14);stroke:rgb(var(--tutorial-accent, 0 151 167))"/>
<text x="407" y="40" text-anchor="middle" font-size="13" font-weight="700" fill="currentColor">Reranker</text>
<text x="407" y="56" text-anchor="middle" font-size="11" fill="currentColor" opacity="0.75">cross-encoder</text>
<rect x="538" y="20" width="90" height="46" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.4"/>
<text x="583" y="40" text-anchor="middle" font-size="13" font-weight="700" fill="currentColor">LLM</text>
<text x="583" y="56" text-anchor="middle" font-size="11" fill="currentColor" opacity="0.75">prompt</text>
<line x1="100" y1="43" x2="184" y2="43" stroke="currentColor" stroke-width="1.5" marker-end="url(#rr-arrow)"/>
<line x1="276" y1="43" x2="360" y2="43" stroke="currentColor" stroke-width="1.5" marker-end="url(#rr-arrow)"/>
<line x1="452" y1="43" x2="536" y2="43" stroke="currentColor" stroke-width="1.5" marker-end="url(#rr-arrow)"/>
<text x="143" y="36" text-anchor="middle" font-size="11" fill="currentColor" opacity="0.75">embeddings</text>
<text x="319" y="36" text-anchor="middle" font-size="11" fill="currentColor" opacity="0.75">8 candidatos</text>
<text x="495" y="36" text-anchor="middle" font-size="11" fill="currentColor" opacity="0.75">top 3</text>
<text x="231" y="95" text-anchor="middle" font-size="12" font-weight="700" fill="currentColor" opacity="0.7">ancho</text>
<text x="407" y="95" text-anchor="middle" font-size="12" font-weight="700" fill="currentColor" opacity="0.7">fino</text>
<text x="583" y="95" text-anchor="middle" font-size="12" font-weight="700" fill="currentColor" opacity="0.7">estrecho</text>
</svg>
<figcaption><small>El pipeline de este tutorial: el retriever trae 8 candidatos de 12 textos, el reranker los reordena y solo 3 llegan al LLM. Elaboración propia.</small></figcaption>
</figure>

Si guardas tus embeddings en PostgreSQL, en la [guía de pgvector para búsqueda vectorial](/blog/vector-search-pgvector/) ves cómo traer esos candidatos con un índice HNSW.

## Paso 1: recuperar candidatos con embeddings

Primero necesitas un corpus y una pregunta. El corpus son 12 fragmentos cortos de una documentación sobre PostgreSQL. Está escrito a propósito para que varios textos se parezcan a la pregunta sin responderla.

```python
from sentence_transformers import CrossEncoder, SentenceTransformer, util

# Corpus de ejemplo: 12 fragmentos de una documentación interna sobre PostgreSQL.
DOCUMENTOS = [
    "El comando DROP TABLE elimina una tabla y todos sus datos de la base de datos.",
    "Con DROP INDEX eliminas un índice sin borrar los datos de la tabla.",
    "Con TRUNCATE vacías una tabla de forma rápida; a diferencia de DROP TABLE, la tabla sigue existiendo.",
    "Con DROP DATABASE eliminas una base de datos completa; no puedes ejecutarlo si hay conexiones abiertas.",
    "Una copia de seguridad guarda los datos de tu base de datos para poder usarlos si algo falla.",
    "Con pg_dump creas una copia de seguridad lógica de una base de datos PostgreSQL en un archivo.",
    "El comando VACUUM libera el espacio que ocupan las filas muertas de una tabla.",
    "Con EXPLAIN ANALYZE ves el plan de ejecución real de una consulta.",
    "Una tabla eliminada sin querer se recupera restaurando el último respaldo con pg_restore.",
    "Crea un usuario de solo lectura con CREATE ROLE y concédele SELECT.",
    "La replicación en streaming mantiene una copia de la base de datos en otro servidor.",
    "Un índice HNSW acelera la búsqueda de vectores parecidos con pgvector.",
]

CONSULTA = "¿Cómo deshago un DROP TABLE que ejecuté sin querer?"
N_CANDIDATOS = 8
K_FINAL = 3
```

Ahora carga el bi-encoder y codifica el corpus y la pregunta. `util.semantic_search` compara la pregunta con todos los documentos por similitud coseno y devuelve, para cada pregunta, una lista de diccionarios con `corpus_id` y `score`, ordenada de mayor a menor.

```python
# Paso 1: recuperar ancho con embeddings (bi-encoder).
bi_encoder = SentenceTransformer("sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2")
emb_documentos = bi_encoder.encode(DOCUMENTOS, convert_to_tensor=True)
emb_consulta = bi_encoder.encode(CONSULTA, convert_to_tensor=True)

aciertos = util.semantic_search(emb_consulta, emb_documentos, top_k=N_CANDIDATOS)[0]
candidatos = [DOCUMENTOS[a["corpus_id"]] for a in aciertos]

print(f"Paso 1: top {N_CANDIDATOS} por similitud coseno")
for posicion, a in enumerate(aciertos, start=1):
    print(f"{posicion}. {a['score']:.3f}  {DOCUMENTOS[a['corpus_id']]}")
```

Salida de ejemplo:

```text
Paso 1: top 8 por similitud coseno
1. 0.757  El comando DROP TABLE elimina una tabla y todos sus datos de la base de datos.
2. 0.720  Con TRUNCATE vacías una tabla de forma rápida; a diferencia de DROP TABLE, la tabla sigue existiendo.
3. 0.679  Con DROP INDEX eliminas un índice sin borrar los datos de la tabla.
4. 0.489  Con DROP DATABASE eliminas una base de datos completa; no puedes ejecutarlo si hay conexiones abiertas.
5. 0.458  El comando VACUUM libera el espacio que ocupan las filas muertas de una tabla.
6. 0.380  Una tabla eliminada sin querer se recupera restaurando el último respaldo con pg_restore.
7. 0.233  Con pg_dump creas una copia de seguridad lógica de una base de datos PostgreSQL en un archivo.
8. 0.169  Una copia de seguridad guarda los datos de tu base de datos para poder usarlos si algo falla.
```

La respuesta correcta, la del `pg_restore`, quedó en el puesto 6. Delante tiene tres textos sobre `DROP TABLE`, `TRUNCATE` y `DROP INDEX`, que se parecen a la pregunta pero no explican cómo recuperar la tabla. Si pasaras solo el top 3 al LLM, la respuesta no estaría en el contexto.

<aside class="callout" data-type="example">

**Ejemplo:** este corpus está escrito a propósito para que el efecto se vea. No es un benchmark: con otros textos u otra pregunta, el retriever puede acertar solo.

</aside>

## Paso 2: reordenar los candidatos con un cross-encoder

El cross-encoder recibe la pregunta y cada candidato juntos. `CrossEncoder.rank` devuelve una lista de diccionarios con `corpus_id` y `score`, ordenada de mayor a menor. Aquí `corpus_id` es la posición dentro de la lista de candidatos que le pasaste, no dentro del corpus original.

```python
# Paso 2: reordenar fino con un cross-encoder.
cross_encoder = CrossEncoder("cross-encoder/mmarco-mMiniLMv2-L12-H384-v1")
ranking = cross_encoder.rank(CONSULTA, candidatos)

print(f"\nPaso 2: los mismos {N_CANDIDATOS} candidatos tras el reranker")
for posicion, r in enumerate(ranking, start=1):
    print(f"{posicion}. {r['score']:.3f}  {candidatos[r['corpus_id']]}")
```

Salida de ejemplo:

```text
Paso 2: los mismos 8 candidatos tras el reranker
1. 1.168  Una tabla eliminada sin querer se recupera restaurando el último respaldo con pg_restore.
2. -2.630  Con DROP DATABASE eliminas una base de datos completa; no puedes ejecutarlo si hay conexiones abiertas.
3. -2.950  El comando DROP TABLE elimina una tabla y todos sus datos de la base de datos.
4. -3.243  Con TRUNCATE vacías una tabla de forma rápida; a diferencia de DROP TABLE, la tabla sigue existiendo.
5. -4.070  Con DROP INDEX eliminas un índice sin borrar los datos de la tabla.
6. -5.336  El comando VACUUM libera el espacio que ocupan las filas muertas de una tabla.
7. -7.249  Una copia de seguridad guarda los datos de tu base de datos para poder usarlos si algo falla.
8. -7.363  Con pg_dump creas una copia de seguridad lógica de una base de datos PostgreSQL en un archivo.
```

La respuesta subió del puesto 6 al 1. Estos scores no son similitudes coseno: son valores sin acotar que solo sirven para ordenar entre sí los candidatos de una misma pregunta.

<aside class="callout" data-type="warning">

**Cuidado:** los scores son salida de ejemplo y pueden variar un poco según la versión de las librerías y del modelo. No compares scores de preguntas distintas ni los de este paso con los del anterior.

</aside>

## Paso 3: quedarte con los mejores y armar el prompt

Ahora entregas estrecho: te quedas con los `K_FINAL` primeros del ranking y los numeras dentro de un prompt. No se llama a ningún LLM: la última línea imprime el texto que le enviarías.

```python
# Paso 3: entregar estrecho, solo los mejores, al LLM.
mejores = [candidatos[r["corpus_id"]] for r in ranking[:K_FINAL]]
contexto = "\n".join(f"[{i}] {texto}" for i, texto in enumerate(mejores, start=1))
prompt = (
    "Responde usando solo el contexto.\n\n"
    f"Contexto:\n{contexto}\n\n"
    f"Pregunta: {CONSULTA}"
)

print("\nPaso 3: prompt para el LLM")
print(prompt)
```

Salida de ejemplo:

```text
Paso 3: prompt para el LLM
Responde usando solo el contexto.

Contexto:
[1] Una tabla eliminada sin querer se recupera restaurando el último respaldo con pg_restore.
[2] Con DROP DATABASE eliminas una base de datos completa; no puedes ejecutarlo si hay conexiones abiertas.
[3] El comando DROP TABLE elimina una tabla y todos sus datos de la base de datos.

Pregunta: ¿Cómo deshago un DROP TABLE que ejecuté sin querer?
```

El contexto ahora incluye la respuesta correcta en primer lugar. El LLM recibe 3 textos en vez de 8 y solo uno responde la pregunta.

<aside class="callout" data-type="tip">

**Consejo:** juega con `N_CANDIDATOS` y `K_FINAL`. El primero fija cuánto amplías la búsqueda; el segundo, cuánto contexto recibe el modelo.

</aside>

## El impacto real

En la práctica, subir de top-5 vectorial directo a top-5 tras rerankear sobre 50 candidatos mejora notablemente la faithfulness de las respuestas, porque el modelo ya no tiene que ignorar ruido. Y como el LLM recibe menos documentos y mejores, también bajas el coste de generación.

## Cuándo no lo necesitas

Si tu corpus es pequeño y homogéneo, o si tus consultas son muy directas, el retriever solo ya acierta y el reranker solo añade latencia. Añádelo cuando midas que el problema está en el orden de lo recuperado, no en otra parte. Instrumenta el context recall primero; si ya es alto y las respuestas siguen flojas, entonces sí, rerankea.

## Qué sigue

- Cambia el corpus y la pregunta por tus propios textos y mira si el reranker cambia el orden.
- Para hacer el Paso 1 sobre una colección grande, guarda los embeddings en PostgreSQL con la [guía de pgvector para búsqueda vectorial](/blog/vector-search-pgvector/).

## Fuentes

- [Ficha de `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2` en Hugging Face](https://huggingface.co/sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2)
- [Ficha de `cross-encoder/mmarco-mMiniLMv2-L12-H384-v1` en Hugging Face](https://huggingface.co/cross-encoder/mmarco-mMiniLMv2-L12-H384-v1)
- [Documentación de Sentence Transformers: `CrossEncoder`](https://www.sbert.net/docs/package_reference/cross_encoder/model.html)
- [Documentación de Sentence Transformers: `semantic_search`](https://www.sbert.net/docs/package_reference/util/retrieval.html)
