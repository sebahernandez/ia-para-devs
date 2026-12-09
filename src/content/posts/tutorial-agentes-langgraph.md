---
title: 'Tutorial: construye un agente de investigación con LangGraph'
description: >-
  LangGraph es el framework más maduro para agentes con estado. Construimos un
  agente que busca información, la evalúa, y decide si necesita más
  investigación antes de responder.
pubDate: '2026-04-13'
category: tutorial
tags:
  - langgraph
  - agentes
  - tutorial
  - python
author: slagosdev
---

LangGraph modela los agentes como grafos donde los nodos son funciones y las aristas son transiciones (incluyendo condicionales). Esto lo hace más explícito y debuggeable que los agentes de "caja negra" donde el modelo decide todo internamente.

En este tutorial construimos un agente de investigación que: busca información, evalúa si es suficiente, y decide si buscar más o responder.

## Resumen en 30 segundos

- **Idea central:** LangGraph modela el agente como un grafo de nodos (funciones) y aristas (transiciones, incluso condicionales).
- **Qué construyes:** un agente que busca información, evalúa si es suficiente y decide si busca más o responde.
- **Cómo:** defines el estado, escribes tres nodos (`search`, `evaluate`, `answer`), una función de decisión y compilas el grafo.
- **Control:** el flujo es tuyo, no del modelo, y un límite de iteraciones evita los bucles infinitos.
- **Extra:** puedes visualizar el grafo y persistir el estado con checkpointing.

## Qué necesitas

- Python y un entorno donde instalar paquetes con `pip`.
- Los paquetes `langgraph`, `langchain-anthropic`, `langchain-community` y `ddgs`, que se instalan en el primer paso. El código está probado con langgraph 1.3.0 y langchain-anthropic 1.9.0.
- Una API key de Anthropic disponible para que `ChatAnthropic` pueda llamar al modelo `claude-sonnet-5-5` que usa el código. Mantenla fuera del repositorio.
- Conocer funciones, diccionarios y `TypedDict` en Python.
- Opcional: un notebook Jupyter para el paso de visualización.

## Cómo fluye el agente

El grafo tiene tres nodos. Primero se busca, luego se evalúa. Si la información es insuficiente, el flujo vuelve a la búsqueda; si es suficiente, o si ya se hicieron 3 iteraciones, pasa a responder.

<figure>
<svg viewBox="0 0 480 280" width="100%" role="img" aria-labelledby="lg-title lg-desc" style="max-width:480px;font-family:inherit">
<title id="lg-title">Grafo del agente de investigación</title>
<desc id="lg-desc">Tres nodos de arriba abajo: search, evaluate y answer. De search se pasa a evaluate. Desde evaluate, si la evaluación es INSUFICIENTE una flecha vuelve a search; si es SUFICIENTE se pasa a answer. Tras 3 iteraciones se pasa a answer en cualquier caso.</desc>
<defs><marker id="lg-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="currentColor"/></marker></defs>
<rect x="40" y="10" width="200" height="56" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.5"/>
<text x="140" y="33" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">search</text>
<text x="140" y="53" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">busca información</text>
<line x1="140" y1="66" x2="140" y2="93" stroke="currentColor" stroke-width="1.5" marker-end="url(#lg-arrow)"/>
<rect x="40" y="96" width="200" height="56" rx="8" style="fill:rgb(var(--tutorial-accent, 0 151 167) / 0.14);stroke:rgb(var(--tutorial-accent, 0 151 167))"/>
<text x="140" y="119" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">evaluate</text>
<text x="140" y="139" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">evalúa lo recopilado</text>
<line x1="140" y1="152" x2="140" y2="189" stroke="currentColor" stroke-width="1.5" marker-end="url(#lg-arrow)"/>
<text x="150" y="176" font-size="14" fill="currentColor">SUFICIENTE</text>
<rect x="40" y="192" width="200" height="56" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.5"/>
<text x="140" y="215" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">answer</text>
<text x="140" y="235" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">respuesta final</text>
<path d="M240 124 H290 V38 H243" fill="none" stroke="currentColor" stroke-width="1.5" marker-end="url(#lg-arrow)"/>
<text x="300" y="86" font-size="14" fill="currentColor">INSUFICIENTE</text>
<text x="300" y="106" font-size="14" fill="currentColor" opacity="0.8">(máx. 3 iteraciones)</text>
</svg>
<figcaption><small>El agente busca, evalúa y vuelve a buscar hasta tener suficiente información. Elaboración propia.</small></figcaption>
</figure>

## Paso 1: Instalar las dependencias

Instala LangGraph, el conector de Anthropic y las herramientas de la comunidad. Estas últimas aportan la búsqueda con DuckDuckGo que usa el nodo `search`, y `ddgs` es el paquete de DuckDuckGo del que depende.

```bash
pip install langgraph langchain-anthropic langchain-community ddgs
```

## Paso 2: Definir el estado del agente

En LangGraph, el estado es lo que se pasa entre nodos. Definimos explícitamente qué información lleva el agente: la pregunta, los mensajes, los resultados de búsqueda, el número de iteraciones y la respuesta final. `search_results` usa el reductor `operator.add`: cada búsqueda añade resultados a los anteriores en lugar de reemplazarlos.

```python
import operator
from typing import TypedDict, Annotated
from langgraph.graph.message import add_messages

class AgentState(TypedDict):
    question: str
    messages: Annotated[list, add_messages]
    search_results: Annotated[list[str], operator.add]
    iterations: int
    final_answer: str | None
```

## Paso 3: Escribir los nodos del grafo

Cada nodo es una función que recibe el estado y devuelve actualizaciones. Aquí hay tres:

- `search_node` pide al modelo dos queries a partir de la pregunta, ejecuta las búsquedas y suma una iteración. Si ya hay resultados, le pide buscar lo que falta.
- `evaluate_node` pregunta si la información basta y guarda la respuesta del modelo en los mensajes.
- `answer_node` redacta la respuesta final con la pregunta y todos los resultados reunidos.

Todos leen la pregunta de `state["question"]`, no del último mensaje: en la segunda vuelta el último mensaje ya es la evaluación.

```python
from langchain_anthropic import ChatAnthropic
from langchain_community.tools import DuckDuckGoSearchRun

llm = ChatAnthropic(model="claude-sonnet-5-5")
search = DuckDuckGoSearchRun()

def search_node(state: AgentState) -> dict:
    """Busca información relevante para la query del usuario."""
    query = state["question"]
    
    # Generar queries de búsqueda con el LLM
    search_prompt = (
        "Genera 2 queries de búsqueda concisas, una por línea y sin numerar, "
        f"para responder: {query}"
    )
    if state["search_results"]:
        known = "\n\n".join(state["search_results"])
        search_prompt += f"\n\nYa tienes esta información; busca lo que falta:\n{known}"
    queries_response = llm.invoke(search_prompt)
    
    # Ejecutar búsquedas
    results = []
    for line in queries_response.text.split('\n'):
        if line.strip():
            result = search.run(line.strip())
            results.append(result)
    
    # El reductor suma estos resultados a los anteriores
    return {
        "search_results": results,
        "iterations": state.get("iterations", 0) + 1
    }

def evaluate_node(state: AgentState) -> dict:
    """Evalúa si la información recopilada es suficiente."""
    query = state["question"]
    results = "\n\n".join(state["search_results"])
    
    eval_prompt = f"""Tienes esta información:
{results}

¿Es suficiente para responder la pregunta: "{query}"?
Responde SOLO con "SUFICIENTE" o "INSUFICIENTE"."""
    
    evaluation = llm.invoke(eval_prompt)
    return {"messages": [{"role": "assistant", "content": evaluation.text}]}

def answer_node(state: AgentState) -> dict:
    """Genera la respuesta final basada en la investigación."""
    query = state["question"]
    results = "\n\n".join(state["search_results"])
    
    answer_prompt = f"""Basándote en esta información:
{results}

Responde de forma completa y precisa: {query}"""
    
    answer = llm.invoke(answer_prompt)
    return {
        "messages": [{"role": "assistant", "content": answer.text}],
        "final_answer": answer.text
    }
```

<aside class="callout" data-type="tip">

**Consejo:** el nodo de evaluación obliga al modelo a responder SOLO con "SUFICIENTE" o "INSUFICIENTE". Una salida tan acotada es fácil de comprobar en la función de decisión del paso siguiente.

</aside>

## Paso 4: Escribir la lógica de decisión

El nodo condicional decide si seguir buscando o responder. Primero comprueba el límite de iteraciones y después mira si el último mensaje, que es la evaluación, empieza por "SUFICIENTE". No uses `"SUFICIENTE" in texto`: la palabra está dentro de "INSUFICIENTE" y el agente nunca volvería a buscar.

```python
def should_continue(state: AgentState) -> str:
    """Decide si buscar más o responder."""
    # Evitar loops infinitos
    if state.get("iterations", 0) >= 3:
        return "answer"
    
    # Revisar el último mensaje (evaluación)
    verdict = state["messages"][-1].text.strip().upper()
    if verdict.startswith("SUFICIENTE"):
        return "answer"
    else:
        return "search"
```

<aside class="callout" data-type="warning">

**Cuidado:** el límite de 3 iteraciones evita los loops infinitos. Si tu agente puede volver sobre sí mismo, pon siempre un tope explícito.

</aside>

## Paso 5: Construir el grafo

Registra los nodos, fija el punto de entrada y conecta las aristas. La arista condicional sale de `evaluate` y usa `should_continue` para elegir entre volver a `search` o ir a `answer`.

```python
from langgraph.graph import StateGraph, END

# Crear el grafo
workflow = StateGraph(AgentState)

# Añadir nodos
workflow.add_node("search", search_node)
workflow.add_node("evaluate", evaluate_node)
workflow.add_node("answer", answer_node)

# Definir el flujo
workflow.set_entry_point("search")
workflow.add_edge("search", "evaluate")

# Arista condicional desde evaluate
workflow.add_conditional_edges(
    "evaluate",
    should_continue,
    {
        "search": "search",  # vuelve a buscar
        "answer": "answer",  # genera respuesta
    }
)

workflow.add_edge("answer", END)

# Compilar
agent = workflow.compile()
```

## Paso 6: Usar el agente

Para ejecutar el agente pasas el estado inicial completo con la pregunta del usuario. La función devuelve el campo `final_answer` del resultado.

```python
from langchain_core.messages import HumanMessage

def run_research_agent(question: str) -> str:
    result = agent.invoke({
        "question": question,
        "messages": [HumanMessage(content=question)],
        "search_results": [],
        "iterations": 0,
        "final_answer": None,
    })
    return result["final_answer"]

# Ejemplo
respuesta = run_research_agent(
    "¿Qué es el Model Context Protocol y qué transportes define?"
)
print(respuesta)
```

## Paso 7: Visualizar el grafo

Si trabajas en un notebook Jupyter, puedes dibujar el grafo compilado para comprobar que las aristas son las que esperas.

```python
from IPython.display import Image, display

# En un notebook Jupyter
display(Image(agent.get_graph().draw_mermaid_png()))
```

## Paso 8: Añadir persistencia

LangGraph soporta checkpointing para persistir el estado entre runs. Compila el mismo grafo con un `checkpointer` y usa un `thread_id` para tener sesiones independientes.

```python
from langgraph.checkpoint.memory import InMemorySaver

memory = InMemorySaver()
agent_with_memory = workflow.compile(checkpointer=memory)

# Estado inicial: el mismo que en el paso 6
initial_state = {
    "question": "¿Qué es el Model Context Protocol y qué transportes define?",
    "messages": [HumanMessage(content="¿Qué es el Model Context Protocol y qué transportes define?")],
    "search_results": [],
    "iterations": 0,
    "final_answer": None,
}

# Usar con thread_id para sesiones independientes
config = {"configurable": {"thread_id": "sesion-usuario-123"}}
result = agent_with_memory.invoke(initial_state, config=config)
```

<aside class="callout" data-type="example">

**Ejemplo:** usa un `thread_id` distinto para cada pregunta nueva. Con el mismo `thread_id` el estado guardado se conserva, y los `search_results` de la pregunta anterior se sumarían a los nuevos.

</aside>

## Por qué LangGraph sobre alternativas

La ventaja de LangGraph sobre agentes basados en tool_use directo del modelo: el flujo de control es tuyo, no del modelo. El modelo puede ser reemplazado sin cambiar la lógica del agente. El grafo es debuggeable y testeable.

La desventaja: más boilerplate que dejar que el modelo decida todo. Para agentes simples con 2-3 herramientas, puede ser excesivo.

## Qué sigue

- Cambia el límite de iteraciones o las queries de búsqueda y observa cómo cambia el comportamiento del agente.
- Si prefieres que el modelo decida qué herramienta usar, mira [cómo llamar herramientas con Claude](/blog/llamar-herramientas-claude/).
- Para llevar un agente a producción con varios agentes coordinados, lee [sistemas multiagente en producción](/blog/multiagent-systems-produccion/).
- Para saber qué hace tu agente cuando falla, revisa [observabilidad de LLMs con OpenTelemetry](/blog/observabilidad-llms-opentelemetry/).

## Fuentes

- [LangGraph: Graph API](https://docs.langchain.com/oss/python/langgraph/graph-api): reductores, aristas condicionales y límite de recursión.
- [LangGraph: persistencia con checkpointers](https://docs.langchain.com/oss/python/langgraph/checkpointers): `InMemorySaver` y `thread_id`.
