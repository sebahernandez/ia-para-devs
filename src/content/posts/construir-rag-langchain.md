---
title: 'Construir un sistema RAG con LangChain en Python: de cero a producción'
description: >-
  Tutorial completo para construir recuperación aumentada generativa. Cargamos
  documentos, generamos embeddings, indexamos en Chroma y construimos la cadena
  de QA. Con variantes para escalar a producción.
pubDate: '2025-07-28'
category: tutorial
tags:
  - langchain
  - rag
  - python
  - tutorial
author: slagosdev
---

RAG (Retrieval-Augmented Generation) es el patrón más usado para dar acceso a un LLM a información que no está en sus datos de entrenamiento. Este tutorial cubre la implementación completa desde cero.

En esta guía vas a cargar PDFs, generar embeddings, indexarlos en Chroma y construir la cadena de preguntas y respuestas, con variantes para escalar a producción.

## Resumen en 30 segundos

- **Qué construyes:** un sistema RAG con LangChain en Python, desde la carga de documentos hasta la cadena de QA.
- **Cómo:** cargas los PDFs y los divides en chunks, generas embeddings, los indexas en Chroma y recuperas con un retriever.
- **Resultado:** la cadena devuelve la respuesta y los documentos fuente que usó.
- **Escala:** el índice persiste en disco y puedes reemplazar Chroma por Qdrant para producción.

## Qué necesitas

- Python y un directorio `./documentos` con PDFs.
- Una API key de OpenAI, porque el código usa `OpenAIEmbeddings` y `ChatOpenAI`. Guárdala fuera del repositorio.
- Los paquetes del comando de instalación de abajo.
- Para la variante de producción, un Qdrant accesible en `http://localhost:6333`.

Instala los paquetes con un solo comando. `langchain-classic` contiene `RetrievalQA`, que ya no vive en `langchain`:

```bash
pip install langchain-openai langchain-community langchain-chroma langchain-text-splitters langchain-classic pypdf
```

<figure>
<svg viewBox="0 0 480 318" width="100%" role="img" aria-labelledby="lc-title lc-desc" style="max-width:480px;font-family:inherit">
<title id="lc-title">Flujo de un sistema RAG con LangChain</title>
<desc id="lc-desc">Flujo de cinco cajas de arriba abajo. Los PDFs se cargan y se dividen en chunks. Los chunks se convierten en embeddings y se indexan en Chroma. Un retriever recupera los documentos más relevantes. Esos documentos pasan como contexto al LLM, que genera la respuesta con sus fuentes.</desc>
<defs><marker id="lc-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="currentColor"/></marker></defs>
<rect x="40" y="10" width="400" height="46" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.5"/>
<text x="240" y="39" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">PDFs divididos en chunks</text>
<line x1="240" y1="56" x2="240" y2="73" stroke="currentColor" stroke-width="1.5" marker-end="url(#lc-arrow)"/>
<rect x="40" y="76" width="400" height="46" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.5"/>
<text x="240" y="105" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">Embeddings indexados en Chroma</text>
<line x1="240" y1="122" x2="240" y2="139" stroke="currentColor" stroke-width="1.5" marker-end="url(#lc-arrow)"/>
<rect x="40" y="142" width="400" height="46" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.5"/>
<text x="240" y="171" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">Retriever (MMR, k=5)</text>
<line x1="240" y1="188" x2="240" y2="205" stroke="currentColor" stroke-width="1.5" marker-end="url(#lc-arrow)"/>
<rect x="40" y="208" width="400" height="46" rx="8" style="fill:rgb(var(--tutorial-accent, 0 151 167) / 0.14);stroke:rgb(var(--tutorial-accent, 0 151 167))"/>
<text x="240" y="237" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">Prompt con contexto + LLM</text>
<line x1="240" y1="254" x2="240" y2="271" stroke="currentColor" stroke-width="1.5" marker-end="url(#lc-arrow)"/>
<rect x="40" y="274" width="400" height="34" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.5"/>
<text x="240" y="297" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">Respuesta y fuentes</text>
</svg>
<figcaption><small>Recorrido de una pregunta en el sistema RAG que construyes. Elaboración propia.</small></figcaption>
</figure>

## Paso 1: Cargar y dividir los documentos

El código carga todos los PDFs de `./documentos` con `DirectoryLoader` y `PyPDFLoader`. Después los divide en chunks de `chunk_size=1000` con `chunk_overlap=200`. El splitter prueba primero los saltos de párrafo, luego los de línea, los puntos y los espacios.

```python
from langchain_community.document_loaders import PyPDFLoader, DirectoryLoader
from langchain_text_splitters import RecursiveCharacterTextSplitter

# Cargar PDFs de un directorio
loader = DirectoryLoader('./documentos', glob="**/*.pdf", loader_cls=PyPDFLoader)
documents = loader.load()

print(f"Cargados {len(documents)} documentos")

# Dividir en chunks
text_splitter = RecursiveCharacterTextSplitter(
    chunk_size=1000,
    chunk_overlap=200,
    separators=["\n\n", "\n", ".", " "]
)

chunks = text_splitter.split_documents(documents)
print(f"Generados {len(chunks)} chunks")
```

<aside class="callout" data-type="tip">

**Consejo:** empieza con pocos PDFs. Los dos `print` te dicen cuántos documentos y cuántos chunks se generaron, y así compruebas la carga antes de pasar al siguiente paso.

</aside>

## Paso 2: Generar embeddings e indexar

Cada chunk se convierte en un embedding con `text-embedding-3-small` y se guarda en Chroma. Con `persist_directory` el índice queda en disco, en `./chroma_db`.

```python
from langchain_openai import OpenAIEmbeddings
from langchain_chroma import Chroma

embeddings = OpenAIEmbeddings(model="text-embedding-3-small")

# Crear el índice vectorial (persiste en disco)
vectorstore = Chroma.from_documents(
    documents=chunks,
    embedding=embeddings,
    persist_directory="./chroma_db"
)

print("Indexación completada")
```

<aside class="callout" data-type="warning">

**Cuidado:** no escribas la API key de OpenAI en el código ni la subas al repositorio. Tampoco subas la carpeta `chroma_db`, que se genera al indexar.

</aside>

## Paso 3: Construir el retriever

El retriever usa `search_type="mmr"` (Maximal Marginal Relevance), que diversifica los resultados. Evalúa 20 candidatos (`fetch_k`) y se queda con 5 (`k`).

```python
retriever = vectorstore.as_retriever(
    search_type="mmr",  # Maximal Marginal Relevance: diversifica los resultados
    search_kwargs={
        "k": 5,           # Número de documentos a recuperar
        "fetch_k": 20,    # Candidatos a evaluar antes de seleccionar k
    }
)
```

## Paso 4: Armar la cadena RAG completa

La cadena une el LLM, el retriever y un prompt propio. El prompt pide responder con el contexto y decir explícitamente que no hay información si la respuesta no aparece en él. El modelo es `gpt-6-luna`, el reemplazo que OpenAI recomienda para `gpt-4o`. Con `return_source_documents=True` la cadena devuelve los documentos usados.

```python
from langchain_openai import ChatOpenAI
from langchain_classic.chains import RetrievalQA
from langchain_core.prompts import PromptTemplate

llm = ChatOpenAI(model="gpt-6-luna")

prompt_template = """Usa el siguiente contexto para responder la pregunta. 
Si no encuentras la respuesta en el contexto, di explícitamente que no tienes esa información.

Contexto:
{context}

Pregunta: {question}

Respuesta:"""

PROMPT = PromptTemplate(
    template=prompt_template,
    input_variables=["context", "question"]
)

qa_chain = RetrievalQA.from_chain_type(
    llm=llm,
    chain_type="stuff",
    retriever=retriever,
    return_source_documents=True,
    chain_type_kwargs={"prompt": PROMPT}
)

# Hacer una consulta
result = qa_chain.invoke({"query": "¿Cuál es la política de devoluciones?"})

print("Respuesta:", result["result"])
print("\nFuentes:")
for doc in result["source_documents"]:
    print(f"  - {doc.metadata.get('source', 'desconocido')}, página {doc.metadata.get('page', '?')}")
```

El último bucle imprime el archivo y la página de cada fuente, o `desconocido` y `?` si faltan en los metadatos.

## Versión con LangChain Expression Language (LCEL)

Es la misma cadena escrita con LCEL. `format_docs` une el texto de los documentos recuperados, la pregunta pasa tal cual con `RunnablePassthrough`, y todo avanza por el prompt, el LLM y el parser. Reutiliza `retriever`, `PROMPT` y `llm` del Paso 4.

```python
from langchain_core.runnables import RunnablePassthrough
from langchain_core.output_parsers import StrOutputParser

def format_docs(docs):
    return "\n\n".join(doc.page_content for doc in docs)

rag_chain = (
    {"context": retriever | format_docs, "question": RunnablePassthrough()}
    | PROMPT
    | llm
    | StrOutputParser()
)

respuesta = rag_chain.invoke("¿Qué garantías ofrecéis?")
print(respuesta)
```

## Cargar el índice existente (sin re-indexar)

Los Pasos 1 y 2 solo hacen falta la primera vez. En el siguiente arranque abre el índice guardado en disco y evita recalcular los embeddings.

```python
# En el próximo arranque, carga sin recalcular embeddings
vectorstore = Chroma(
    persist_directory="./chroma_db",
    embedding_function=embeddings
)
```

## Para producción: pasar a Qdrant

Para producción cambia Chroma por Qdrant. Instala `langchain-qdrant` e indexa los mismos `chunks` y los mismos `embeddings` en una colección de un servidor Qdrant.

```python
from langchain_qdrant import QdrantVectorStore

# Reemplazar Chroma por Qdrant sin cambiar nada más
vectorstore = QdrantVectorStore.from_documents(
    documents=chunks,
    embedding=embeddings,
    url="http://localhost:6333",
    collection_name="mi_coleccion"
)
```

<aside class="callout" data-type="tip">

**Consejo:** el resto del código no cambia. Solo reemplazas el constructor del `vectorstore`, y el retriever y la cadena siguen igual.

</aside>

## Qué sigue

- Mejora la precisión de lo recuperado con [reranking con ColBERT](/blog/rag-colbert-reranking/) o con [reranking en RAG](/blog/reranking-rag-precision/).
- Mide si tu sistema funciona con un [pipeline RAG evaluable](/blog/rag-evaluable-tutorial/).
- Compara opciones de almacenamiento en [bases de datos vectoriales](/blog/vector-db-comparativa/) o prueba [pgvector](/blog/vector-search-pgvector/).

## Fuentes

- [Guía de migración a LangChain v1](https://docs.langchain.com/oss/python/migrate/langchain-v1), sobre `langchain-classic`.
- [Integración de Chroma en LangChain](https://docs.langchain.com/oss/python/integrations/vectorstores/chroma) y [de Qdrant](https://docs.langchain.com/oss/python/integrations/vectorstores/qdrant).
- [Modelos de OpenAI](https://developers.openai.com/api/docs/models) y [modelos retirados](https://developers.openai.com/api/docs/deprecations).
