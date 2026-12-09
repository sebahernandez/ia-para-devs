---
title: 'Sistemas multiagente en producción: patrones que funcionan y los que fallan'
description: >-
  Los sistemas con múltiples agentes de IA coordinándose son complejos de
  operar. Después de varios deployments, estos son los patrones arquitectónicos
  que sobreviven al contacto con producción.
pubDate: '2026-06-16'
category: tutorial
tags:
  - multiagente
  - arquitectura
  - producción
  - tutorial
author: slagosdev
---

Los sistemas multiagente son la siguiente frontera en aplicaciones de IA: múltiples agentes especializados que se coordinan para completar tareas complejas. La promesa es real, pero la arquitectura de un sistema multiagente que funciona en producción es más delicada que la de un agente único.

En esta guía aplicas, paso a paso, los patrones que sobreviven a producción y aprendes qué errores evitar.

## Resumen en 30 segundos

- **Base:** un orquestador que planifica y delega, y workers especializados que ejecutan.
- **Decisiones de alto impacto:** varios agentes opinan y se toma la decisión más frecuente.
- **Protecciones:** timeouts con fallback y un máximo explícito de iteraciones en todos los loops.
- **Visibilidad:** cada agente loguea inicio, fin, input, output y tiempo de ejecución.
- **Regla de oro:** empieza con dos agentes, no diez, y añade complejidad solo cuando haga falta.

## Qué necesitas

- Python con `asyncio` y los paquetes `anthropic` y `structlog`.
- Una API key de Anthropic disponible para el cliente. Mantenla fuera del repositorio.
- Tus propias clases `ResearchWorker`, `CodeWorker` y `WriterWorker`, cada una con un método `execute(task, context)` que devuelve texto, y una clase `Plan` con `Plan.from_json(texto)` y una lista `steps` de pasos con `id`, `worker_type`, `task` y `depends_on`. El paso 1 las usa, pero no las define.
- Una lista `agents` de objetos con un método asíncrono `decide(question)` que devuelve un `str`, para el paso de consenso.
- Para el paso 3, un agente con `name`, un método asíncrono `run(task)` y un método `fallback_response(task)`.
- Para el paso 4, un agente con `step(state)`, que devuelve un resultado con `is_complete`, y `generate_best_effort_response(state)`, además de tu `state`.
- Para el paso 5, una subclase de `ObservableAgent` que implemente `_run_internal`.
- Conocer clases, `async/await` y logging en Python.

## Cómo se coordinan los agentes

El orquestador recibe la tarea, la divide en pasos y asigna cada paso a un worker. Después reúne los resultados y los sintetiza en una sola respuesta.

<figure>
<svg viewBox="0 0 480 280" width="100%" role="img" aria-labelledby="ma-title ma-desc" style="max-width:480px;font-family:inherit">
<title id="ma-title">Patrón orquestador y workers</title>
<desc id="ma-desc">Arriba, el orquestador planifica y delega. De él salen flechas a tres workers en paralelo: research, code y writer. Las flechas de los tres workers convergen en una última caja que sintetiza el resultado final.</desc>
<defs><marker id="ma-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="currentColor"/></marker></defs>
<rect x="90" y="10" width="300" height="56" rx="8" style="fill:rgb(var(--tutorial-accent, 0 151 167) / 0.14);stroke:rgb(var(--tutorial-accent, 0 151 167))"/>
<text x="240" y="33" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">Orquestador</text>
<text x="240" y="53" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">planifica y delega</text>
<line x1="200" y1="66" x2="90" y2="105" stroke="currentColor" stroke-width="1.5" marker-end="url(#ma-arrow)"/>
<line x1="240" y1="66" x2="240" y2="105" stroke="currentColor" stroke-width="1.5" marker-end="url(#ma-arrow)"/>
<line x1="280" y1="66" x2="390" y2="105" stroke="currentColor" stroke-width="1.5" marker-end="url(#ma-arrow)"/>
<rect x="10" y="108" width="140" height="56" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.5"/>
<text x="80" y="131" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">research</text>
<text x="80" y="151" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">worker</text>
<rect x="170" y="108" width="140" height="56" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.5"/>
<text x="240" y="131" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">code</text>
<text x="240" y="151" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">worker</text>
<rect x="330" y="108" width="140" height="56" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.5"/>
<text x="400" y="131" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">writer</text>
<text x="400" y="151" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">worker</text>
<line x1="80" y1="164" x2="200" y2="205" stroke="currentColor" stroke-width="1.5" marker-end="url(#ma-arrow)"/>
<line x1="240" y1="164" x2="240" y2="205" stroke="currentColor" stroke-width="1.5" marker-end="url(#ma-arrow)"/>
<line x1="400" y1="164" x2="280" y2="205" stroke="currentColor" stroke-width="1.5" marker-end="url(#ma-arrow)"/>
<rect x="90" y="208" width="300" height="56" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.5"/>
<text x="240" y="231" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">Síntesis</text>
<text x="240" y="251" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">resultado final</text>
</svg>
<figcaption><small>El orquestador reparte los pasos del plan entre workers y sintetiza los resultados. Elaboración propia.</small></figcaption>
</figure>

## Paso 1: Montar un orquestador con workers

Este es el patrón más probado: un agente orquestador que planifica y delega, y agentes worker especializados que ejecutan tareas específicas. El orquestador pide el plan a Claude, ejecuta cada paso con su worker, pasa a cada uno el contexto de los pasos de los que depende y pide a Claude la síntesis final.

```python
from anthropic import Anthropic

client = Anthropic()
MODEL = "claude-sonnet-5-5"

def text_of(response) -> str:
    """Devuelve el primer bloque de texto de la respuesta."""
    return next(block.text for block in response.content if block.type == "text")

class OrchestratorAgent:
    def __init__(self):
        self.workers = {
            "research": ResearchWorker(),
            "code": CodeWorker(),
            "writer": WriterWorker(),
        }
    
    def run(self, task: str) -> str:
        # El orquestador planifica
        plan = self.plan_task(task)
        
        results = {}
        for step in plan.steps:
            worker = self.workers[step.worker_type]
            results[step.id] = worker.execute(
                task=step.task,
                context={k: results[k] for k in step.depends_on}
            )
        
        return self.synthesize(task, results)
    
    def synthesize(self, task: str, results: dict) -> str:
        response = client.messages.create(
            model=MODEL,
            max_tokens=16000,
            messages=[{
                "role": "user",
                "content": f"Tarea: {task}\n\nResultados de cada paso: {results}\n\n"
                           "Sintetiza una respuesta final."
            }]
        )
        return text_of(response)
    
    def plan_task(self, task: str) -> Plan:
        response = client.messages.create(
            model=MODEL,
            max_tokens=16000,
            messages=[{
                "role": "user",
                "content": f"""Planifica cómo completar esta tarea usando los workers disponibles: 
                research, code, writer.
                
                Tarea: {task}
                
                Devuelve un JSON con steps: [{{id, worker_type, task, depends_on: []}}]"""
            }]
        )
        return Plan.from_json(text_of(response))
```

La separación entre planificación y ejecución hace el sistema más debuggeable. Puedes auditar el plan antes de ejecutarlo y reemplazar workers individuales sin cambiar el orquestador.

En lugar de un orquestador genérico, también puedes definir roles muy específicos para cada agente:

- **Agente Crítico**: revisa el trabajo del agente generador y señala problemas
- **Agente Verificador**: ejecuta código y verifica que funciona
- **Agente Redactor**: da formato y limpia el output final

Este patrón funciona bien porque cada agente tiene un propósito muy claro y las interfaces entre agentes son simples.

## Paso 2: Pedir consenso en las decisiones importantes

Para decisiones de alto impacto, haz que múltiples agentes opinen y toma la decisión más frecuente. La función lanza las consultas en paralelo con `asyncio.gather` y devuelve la respuesta que más se repite.

```python
import asyncio

async def consensus_decision(question: str, n_agents: int = 3) -> str:
    responses = await asyncio.gather(*[
        agent.decide(question) for agent in agents[:n_agents]
    ])
    # Voting por mayoría
    return max(set(responses), key=responses.count)
```

## Paso 3: Poner timeouts y fallbacks explícitos

Los agentes pueden quedar bloqueados, entrar en bucles o esperar recursos que no llegan. Esta función envuelve la ejecución del agente en un timeout y, si se agota, registra un aviso y devuelve la respuesta de reserva del agente.

```python
import asyncio
import structlog

logger = structlog.get_logger()

async def run_agent_with_timeout(agent, task, timeout_seconds=60):
    try:
        return await asyncio.wait_for(agent.run(task), timeout=timeout_seconds)
    except asyncio.TimeoutError:
        logger.warning(f"Agent {agent.name} timed out on task: {task[:100]}")
        return agent.fallback_response(task)
```

<aside class="callout" data-type="warning">

**Cuidado:** nunca un sistema multiagente sin timeouts.

</aside>

## Paso 4: Limitar las iteraciones de los loops

Un sistema donde los agentes se pasan trabajo entre sí sin una condición clara de terminación acaba en requests interminables y costes disparados. La solución es un máximo de iteraciones explícito en todos los loops. Sin excepción.

```python
import structlog

logger = structlog.get_logger()

MAX_ITERATIONS = 10

for i in range(MAX_ITERATIONS):
    result = agent.step(state)
    if result.is_complete:
        break
else:
    logger.error("Max iterations reached without completion")
    result = agent.generate_best_effort_response(state)
```

El `else` del `for` solo se ejecuta si el bucle llega al máximo sin hacer `break`. Ahí registras el error y generas la mejor respuesta posible con el estado actual.

## Paso 5: Hacer observable cada agente

En un sistema multiagente no sabes qué está pasando a menos que los agentes lo reporten explícitamente. El debugging sin logging de estado es casi imposible. En producción es obligatorio que cada agente loguee al inicio y al final de cada tarea, con el input, el output y el tiempo de ejecución.

```python
import time
import uuid

import structlog

logger = structlog.get_logger()

class ObservableAgent:
    def __init__(self, name: str):
        self.name = name
    
    async def _run_internal(self, task: str, context: dict | None) -> dict:
        raise NotImplementedError("Implementa esto en tu subclase")
    
    async def run(self, task: str, context: dict | None = None) -> dict:
        run_id = str(uuid.uuid4())[:8]
        start_time = time.perf_counter()
        
        logger.info("agent_start", 
                   agent=self.name, 
                   run_id=run_id,
                   task_preview=task[:100])
        
        try:
            result = await self._run_internal(task, context)
            
            logger.info("agent_complete",
                       agent=self.name,
                       run_id=run_id,
                       duration_ms=round((time.perf_counter() - start_time) * 1000),
                       tokens_used=result.get("tokens_used", 0))
            
            return result
        
        except Exception as e:
            logger.error("agent_error",
                        agent=self.name,
                        run_id=run_id,
                        error=str(e))
            raise
```

<aside class="callout" data-type="tip">

**Consejo:** el código registra un `run_id` corto en cada evento. Así puedes seguir una misma ejecución entre los logs de inicio, fin y error.

</aside>

## Los patrones que fallan

Además de los loops sin salida y de los agentes sin logging, que ya cubren los pasos 4 y 5, hay dos errores frecuentes.

### Comunicación sin estructura

Agentes que se "hablan" con texto libre sin un esquema definido son una fuente de errores inacabables. El agente A produce un output en formato ligeramente diferente de lo que el agente B espera, y el resultado es silencioso y corrupto.

**Solución**: define interfaces explícitas entre agentes con schemas (Pydantic, TypedDict, o similar). El agente A devuelve un objeto validado que el agente B recibe con tipos garantizados.

### Estado compartido mutable

Varios agentes que leen y escriben en el mismo estado sin coordinación. Condiciones de carrera, actualizaciones perdidas, estados inconsistentes.

**Solución**: cada agente recibe una copia inmutable del estado y devuelve un delta. El coordinador aplica los deltas en orden.

## La regla más importante

Los sistemas multiagente se vuelven más difíciles de depurar exponencialmente con el número de agentes. Empieza con dos agentes, no diez. Añade complejidad solo cuando hayas probado que el sistema más simple no puede resolver el problema.

Un sistema de dos agentes que funciona es más valioso que un sistema de diez que falla de formas que no entiendes.

## Qué sigue

- Prueba el orquestador con solo dos workers y añade más cuando lo necesites.
- Para construir un agente con control explícito del flujo, lee [el tutorial de agentes con LangGraph](/blog/tutorial-agentes-langgraph/).
- Para ver trazas y métricas de cada llamada, mira [observabilidad de LLMs con OpenTelemetry](/blog/observabilidad-llms-opentelemetry/).
- Para dar herramientas a cada agente, revisa [llamar herramientas con Claude](/blog/llamar-herramientas-claude/).

*Patrones derivados de múltiples deployments de sistemas multiagente en producción durante 2025-2026.*
