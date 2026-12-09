---
title: 'Fine-tuning de GPT-4o Mini: cuándo hacerlo y cómo preparar los datos'
description: >-
  OpenAI permite hacer fine-tuning de GPT-4o Mini con tus propios datos. Guía
  completa: preparación del dataset, formato JSONL, llamada a la API y
  evaluación del resultado.
pubDate: '2025-09-15'
category: tutorial
tags:
  - fine-tuning
  - openai
  - gpt-4o-mini
  - tutorial
author: slagosdev
---

El fine-tuning permite adaptar GPT-4o Mini a un estilo, dominio o conjunto de tareas específico. Es útil cuando el prompt engineering ya no es suficiente para conseguir el comportamiento que necesitas de forma consistente.

En esta guía vas a decidir si te conviene, preparar un dataset en formato JSONL, lanzar el trabajo con Python y usar el modelo resultante.

## Resumen en 30 segundos

- **Cuándo:** el fine-tuning no es lo primero que hay que intentar. Prueba antes un system prompt detallado y few-shot.
- **Datos:** OpenAI requiere un archivo JSONL con una conversación completa por línea. La calidad importa más que la cantidad.
- **Cómo:** subes el archivo, creas el trabajo sobre `gpt-4o-mini-2024-07-18`, esperas a que termine y usas el modelo `ft:` resultante.
- **Coste:** $0.30 por millón de tokens de training. La inferencia cuesta el doble que el modelo base.

## Qué necesitas

- Python con el paquete `openai` y una API key de OpenAI configurada para el cliente. Mantenla fuera del repositorio.
- Un archivo `training_data.jsonl` con tus conversaciones de ejemplo.
- Acceso al modelo `gpt-4o-mini-2024-07-18` y presupuesto para el entrenamiento (ver la sección de costes).
- Un caso en el que el prompt engineering no baste. La sección siguiente te ayuda a decidirlo.

## Cuándo tiene sentido hacer fine-tuning

El fine-tuning **no** es lo primero que hay que intentar. Antes de llegar ahí:

1. ¿Has probado con un system prompt detallado? Muchos comportamientos se controlan sin fine-tuning.
2. ¿Has probado few-shot con ejemplos en el prompt? Si 10-20 ejemplos en el prompt ya dan buen resultado, el fine-tuning puede mejorar pero la ganancia es menor.
3. ¿El problema es conocimiento fáctico que no está en el modelo? RAG es mejor que fine-tuning para añadir conocimiento.

<figure>
<svg viewBox="0 0 480 340" width="100%" role="img" aria-labelledby="ft-title ft-desc" style="max-width:480px;font-family:inherit">
<title id="ft-title">Qué probar antes del fine-tuning</title>
<desc id="ft-desc">Flujo de cuatro pasos de arriba abajo. Primero un system prompt detallado, que controla muchos comportamientos. Después few-shot en el prompt, que puede bastar con 10 a 20 ejemplos. Si falta conocimiento fáctico, la opción es RAG. Si nada de lo anterior basta, el fine-tuning.</desc>
<defs><marker id="ft-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="currentColor"/></marker></defs>
<rect x="60" y="10" width="360" height="56" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.5"/>
<text x="240" y="33" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">1. System prompt detallado</text>
<text x="240" y="53" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">controla muchos comportamientos</text>
<line x1="240" y1="66" x2="240" y2="93" stroke="currentColor" stroke-width="1.5" marker-end="url(#ft-arrow)"/>
<rect x="60" y="96" width="360" height="56" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.5"/>
<text x="240" y="119" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">2. Few-shot en el prompt</text>
<text x="240" y="139" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">si 10-20 ejemplos ya funcionan</text>
<line x1="240" y1="152" x2="240" y2="179" stroke="currentColor" stroke-width="1.5" marker-end="url(#ft-arrow)"/>
<rect x="60" y="182" width="360" height="56" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.5"/>
<text x="240" y="205" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">3. ¿Falta conocimiento?</text>
<text x="240" y="225" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">si es fáctico, mejor RAG</text>
<line x1="240" y1="238" x2="240" y2="265" stroke="currentColor" stroke-width="1.5" marker-end="url(#ft-arrow)"/>
<rect x="60" y="268" width="360" height="56" rx="8" style="fill:rgb(var(--tutorial-accent, 0 151 167) / 0.14);stroke:rgb(var(--tutorial-accent, 0 151 167))"/>
<text x="240" y="291" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">4. Fine-tuning</text>
<text x="240" y="311" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">estilo, formato, comportamiento</text>
</svg>
<figcaption><small>Orden en el que conviene probar las opciones. Elaboración propia.</small></figcaption>
</figure>

**El fine-tuning sí tiene sentido cuando:**
- Necesitas un estilo muy específico que el modelo no reproduce bien con instrucciones
- Tienes un formato de salida complejo y consistencia es crítica
- Quieres reducir la longitud del prompt (el modelo aprende el contexto, necesitas menos ejemplos)
- Necesitas comportamiento muy específico en dominio técnico especializado

## Paso 1: Preparar el dataset en formato JSONL

OpenAI requiere el dataset en formato JSONL, con cada línea siendo una conversación completa. Cada línea tiene una lista `messages` con los roles `system`, `user` y `assistant`. El ejemplo muestra dos líneas con el mismo system prompt.

```jsonl
{"messages": [{"role": "system", "content": "Eres un asistente de soporte técnico para la empresa Acme. Responde siempre en un tono profesional y conciso."}, {"role": "user", "content": "Mi factura del mes anterior no refleja el descuento prometido."}, {"role": "assistant", "content": "Entiendo la situación. Para revisar tu factura y aplicar el descuento correspondiente, necesito tu número de cuenta o el correo de registro. ¿Podrías proporcionarlo?"}]}
{"messages": [{"role": "system", "content": "Eres un asistente de soporte técnico para la empresa Acme. Responde siempre en un tono profesional y conciso."}, {"role": "user", "content": "¿Puedo cambiar mi plan mensual a anual en cualquier momento?"}, {"role": "assistant", "content": "Sí, el cambio de plan mensual a anual está disponible en cualquier momento desde el panel de configuración, sección 'Facturación'. El nuevo precio se aplica en el siguiente período."}]}
```

OpenAI recomienda al menos 10 ejemplos, con 50-100 siendo un punto de partida razonable. Para comportamiento muy específico, 500-1000 ejemplos dan resultados más consistentes.

<aside class="callout" data-type="tip">

**Consejo:** la calidad de los ejemplos importa más que la cantidad: 100 ejemplos perfectos superan a 1000 mediocres.

</aside>

## Paso 2: Crear el trabajo de fine-tuning con Python

El código sube `training_data.jsonl` con `purpose='fine-tune'`, crea el trabajo sobre `gpt-4o-mini-2024-07-18` con `n_epochs` en 3 y consulta su estado cada 60 segundos hasta que termina en `succeeded` o `failed`.

```python
from openai import OpenAI
import json

client = OpenAI()

# Subir el archivo de training
with open('training_data.jsonl', 'rb') as f:
    training_file = client.files.create(file=f, purpose='fine-tune')

print(f"Archivo subido: {training_file.id}")

# Crear el trabajo de fine-tuning
job = client.fine_tuning.jobs.create(
    training_file=training_file.id,
    model='gpt-4o-mini-2024-07-18',
    hyperparameters={
        'n_epochs': 3,  # 3 es el valor por defecto, suficiente para empezar
    }
)

print(f"Job iniciado: {job.id}")

# Monitorizar el progreso
import time
while True:
    job_status = client.fine_tuning.jobs.retrieve(job.id)
    print(f"Estado: {job_status.status}")
    
    if job_status.status in ['succeeded', 'failed']:
        break
    
    time.sleep(60)

print(f"Modelo fine-tuned: {job_status.fine_tuned_model}")
```

<aside class="callout" data-type="warning">

**Cuidado:** este trabajo se factura según los tokens de training. Revisa la sección de costes antes de lanzarlo con un dataset grande.

</aside>

## Paso 3: Usar el modelo fine-tuned

Cuando el trabajo termina, `job_status.fine_tuned_model` contiene el nombre del modelo. Lo pasas como `model` en una llamada normal a `chat.completions.create`.

```python
response = client.chat.completions.create(
    model=job_status.fine_tuned_model,  # "ft:gpt-4o-mini-2024-07-18:acme::XXXXX"
    messages=[
        {"role": "user", "content": "¿Puedo cancelar mi suscripción?"}
    ]
)
```

## Costes

El fine-tuning de GPT-4o Mini cuesta $0.30 por millón de tokens de training. Un dataset de 1.000 ejemplos de 500 tokens cada uno = 500.000 tokens = $0.15 por época de entrenamiento.

La inferencia en el modelo fine-tuned cuesta $0.30/$1.20 por millón de tokens (entrada/salida), el doble que el modelo base.

## Qué sigue

- Si tu problema es de conocimiento y no de estilo, construye un [RAG con LangChain](/blog/construir-rag-langchain/).
- Evalúa la calidad de lo que recupera tu sistema con un [RAG evaluable](/blog/rag-evaluable-tutorial/).
- Si necesitas un formato de salida estricto, revisa [Structured Outputs de OpenAI](/blog/openai-structured-outputs/).
- Prueba el modelo fine-tuned con preguntas que no estaban en el dataset.

## Fuentes

- Documentación oficial de Fine-tuning de OpenAI.
- Guías de mejores prácticas publicadas por el equipo de OpenAI.
