---
title: 'Cuantización de LLMs en la práctica: GGUF, GPTQ, AWQ y cuándo usar cada uno'
description: >-
  Ejecutar modelos grandes en hardware modesto requiere cuantización. Comparamos
  los formatos más usados con resultados concretos de calidad y velocidad.
pubDate: '2026-02-12'
category: tutorial
tags:
  - cuantización
  - gguf
  - gptq
  - llms-local
  - tutorial
author: slagosdev
---

Desplegar un modelo de 70B parámetros requiere unos 140GB de VRAM en FP16. Eso está fuera del alcance de cualquier hardware doméstico razonable. La cuantización reduce el tamaño reduciendo la precisión numérica de los pesos. El resultado: un modelo que cabe en hardware accesible con una pérdida de calidad controlada.

Hay tres formatos dominantes: GGUF, GPTQ y AWQ. Cada uno tiene sus ventajas. En esta guía vas a cargar un modelo en cada formato y a elegir el que encaja con tu hardware.

## Resumen en 30 segundos

- **Qué resuelve:** un modelo de 70B parámetros pide unos 140GB de VRAM en FP16. La cuantización lo reduce bajando la precisión de los pesos.
- **GGUF:** funciona en CPU y permite offloading mixto CPU+GPU. Es muy fácil de usar con Ollama.
- **GPTQ y AWQ:** se usan sobre todo en GPU. AWQ es la opción para servidores con vLLM.
- **Punto de partida:** GGUF Q4_K_M con Ollama si solo tienes CPU.

## Qué necesitas

- Ollama instalado, para el Paso 1.
- Python con `transformers`, `optimum` y `gptqmodel` para el Paso 2, y con `vllm` para el Paso 3.
- Una GPU con VRAM suficiente para los Pasos 2 y 3. En CPU, GGUF es la opción habitual.
- Una idea de cuánta VRAM o RAM tiene tu equipo, para elegir al final.

## Conceptos básicos

Los pesos de un LLM se almacenan como números de punto flotante. FP16 (16 bits por peso) es el estándar para entrenamiento. La cuantización los convierte a representaciones de menor precisión:

- **INT8** (8 bits): ~50% menos memoria, pérdida mínima de calidad
- **INT4** (4 bits): ~75% menos memoria, algo más de pérdida
- **Q2_K** (2-3 bits): ~85% menos memoria, pérdida notable

La magia está en hacer esta reducción de forma inteligente, preservando los pesos más importantes a mayor precisión.

## Paso 1: Ejecutar un modelo GGUF con Ollama

**Qué es**: formato desarrollado por llama.cpp, el proyecto de inferencia en CPU más popular.

**Ventajas**:
- Funciona en CPU (sin GPU)
- Offloading mixto CPU+GPU: parte del modelo en GPU, parte en CPU
- Muy fácil de usar con Ollama, LM Studio, Jan
- Muchos modelos disponibles en Hugging Face

**Variantes principales**:
- `Q4_K_M`: el equilibrio recomendado para uso general (calidad buena, tamaño razonable)
- `Q5_K_M`: mejor calidad, algo más grande
- `Q8_0`: casi sin pérdida de calidad, el doble de tamaño que Q4
- `Q2_K`: muy pequeño, calidad notablemente inferior

El primer comando descarga la variante `Q4_K_M` de Llama 3.1 8B Instruct y el segundo la ejecuta:

```bash
# Descargar y ejecutar con Ollama
ollama pull llama3.1:8b-instruct-q4_K_M
ollama run llama3.1:8b-instruct-q4_K_M
```

<aside class="callout" data-type="tip">

**Consejo:** empieza por `Q4_K_M`, el equilibrio recomendado para uso general. Usa `Q2_K` solo si necesitas el tamaño mínimo y aceptas una calidad notablemente inferior.

</aside>

**Cuándo usarlo**: tienes CPU decente o GPU con VRAM limitada, usas Ollama/LM Studio, o necesitas offloading mixto.

## Paso 2: Cargar un modelo GPTQ en GPU

**Qué es**: cuantización post-entrenamiento basada en el algoritmo Optimal Brain Quantization.

**Ventajas**:
- Mejor calidad que GGUF a la misma tasa de bits
- Bien integrado con transformers de Hugging Face, que lo ejecuta con Optimum y GPT-QModel
- Hay muchos checkpoints ya cuantizados en el Hub

**Desventajas**:
- Pensado para GPU; en CPU lo habitual es GGUF
- El proceso de cuantización es lento (horas para modelos grandes)

Instala `optimum` (1.24.0 o posterior) y `gptqmodel` (1.4.3 o posterior). AutoGPTQ ya no se usa: su repositorio está archivado y transformers no lo admite.

```bash
pip install -U "optimum>=1.24.0"
pip install -U "gptqmodel>=1.4.3" --no-build-isolation
```

Este código carga un checkpoint ya cuantizado desde Hugging Face con `AutoModelForCausalLM.from_pretrained`. Transformers lee la configuración GPTQ del propio checkpoint, y `device_map="auto"` lo reparte por las GPU. Después carga su tokenizer:

```python
from transformers import AutoModelForCausalLM, AutoTokenizer

model_name = "hugging-quants/Meta-Llama-3.1-8B-Instruct-GPTQ-INT4"

model = AutoModelForCausalLM.from_pretrained(model_name, device_map="auto")

tokenizer = AutoTokenizer.from_pretrained(model_name)
```

<aside class="callout" data-type="warning">

**Cuidado:** cargar un modelo ya cuantizado es rápido, pero cuantizarlo tú mismo con GPTQ es lento: horas para modelos grandes. Busca primero si el modelo ya existe en el formato que necesitas.

</aside>

**Cuándo usarlo**: tienes GPU con VRAM suficiente y priorizas calidad sobre facilidad de uso.

## Paso 3: Cargar un modelo AWQ

**Qué es**: cuantización que preserva los pesos más importantes para la activación del modelo.

**Ventajas**:
- Mejor calidad que GPTQ a INT4 en muchos benchmarks
- Velocidad de inferencia muy buena en GPU modernas
- Bien soportado en vLLM para despliegue en servidor

La librería AutoAWQ está archivada y vLLM la marca como obsoleta, así que el ejemplo carga un checkpoint AWQ directamente con vLLM. Crea un `LLM` con `quantization="auto_awq"` y genera una respuesta:

```python
from vllm import LLM, SamplingParams

llm = LLM(
    model="hugging-quants/Meta-Llama-3.1-8B-Instruct-AWQ-INT4",
    quantization="auto_awq",
)
params = SamplingParams(temperature=0.8, top_p=0.95, max_tokens=128)

salidas = llm.generate(["Explica qué es la cuantización en una frase."], params)
print(salidas[0].outputs[0].text)
```

**Cuándo usarlo**: servidor de inferencia con GPU, priorizas calidad y velocidad de inferencia, usas vLLM.

## Comparativa de rendimiento

Para Llama 3.1 8B en una RTX 3090 (24GB VRAM):

| Formato | Tamaño | VRAM | Tokens/s | Calidad relativa |
|---------|--------|------|----------|-----------------|
| FP16 | 16GB | 18GB | 45 t/s | 100% (baseline) |
| GPTQ INT4 | 4.5GB | 6GB | 85 t/s | ~97% |
| AWQ INT4 | 4.5GB | 5.5GB | 95 t/s | ~98% |
| GGUF Q4_K_M | 4.8GB | 5GB | 50 t/s | ~95% |
| GGUF Q4_K_M (CPU) | 4.8GB | — | 8 t/s | ~95% |

AWQ gana en calidad+velocidad en GPU. GGUF gana si necesitas CPU o offloading.

<aside class="callout" data-type="warning">

**Cuidado:** estos benchmarks se midieron en enero 2026. Los resultados varían según modelo y hardware, así que mide con el tuyo antes de decidir.

</aside>

## Recomendación según hardware

<figure>
<svg viewBox="0 0 480 282" width="100%" role="img" aria-labelledby="qz-title qz-desc" style="max-width:480px;font-family:inherit">
<title id="qz-title">Formato recomendado según el hardware</title>
<desc id="qz-desc">Cuatro filas que relacionan el hardware con el formato. Solo CPU: GGUF Q4_K_M con Ollama. GPU con 8GB de VRAM: GGUF Q4_K_M o AWQ INT4. GPU con 16 a 24GB de VRAM: AWQ INT4 o GPTQ. Servidor multi-GPU: AWQ con vLLM.</desc>
<defs><marker id="qz-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="currentColor"/></marker></defs>
<rect x="10" y="10" width="200" height="56" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.5"/>
<text x="110" y="43" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">Solo CPU</text>
<line x1="210" y1="38" x2="266" y2="38" stroke="currentColor" stroke-width="1.5" marker-end="url(#qz-arrow)"/>
<rect x="270" y="10" width="200" height="56" rx="8" style="fill:rgb(var(--tutorial-accent, 0 151 167) / 0.14);stroke:rgb(var(--tutorial-accent, 0 151 167))"/>
<text x="370" y="34" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">GGUF Q4_K_M</text>
<text x="370" y="54" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">con Ollama</text>
<rect x="10" y="78" width="200" height="56" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.5"/>
<text x="110" y="111" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">GPU 8GB VRAM</text>
<line x1="210" y1="106" x2="266" y2="106" stroke="currentColor" stroke-width="1.5" marker-end="url(#qz-arrow)"/>
<rect x="270" y="78" width="200" height="56" rx="8" style="fill:rgb(var(--tutorial-accent, 0 151 167) / 0.14);stroke:rgb(var(--tutorial-accent, 0 151 167))"/>
<text x="370" y="102" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">GGUF Q4_K_M</text>
<text x="370" y="122" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">o AWQ INT4</text>
<rect x="10" y="146" width="200" height="56" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.5"/>
<text x="110" y="179" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">GPU 16-24GB VRAM</text>
<line x1="210" y1="174" x2="266" y2="174" stroke="currentColor" stroke-width="1.5" marker-end="url(#qz-arrow)"/>
<rect x="270" y="146" width="200" height="56" rx="8" style="fill:rgb(var(--tutorial-accent, 0 151 167) / 0.14);stroke:rgb(var(--tutorial-accent, 0 151 167))"/>
<text x="370" y="170" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">AWQ INT4</text>
<text x="370" y="190" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">o GPTQ</text>
<rect x="10" y="214" width="200" height="56" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.5"/>
<text x="110" y="247" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">Multi-GPU</text>
<line x1="210" y1="242" x2="266" y2="242" stroke="currentColor" stroke-width="1.5" marker-end="url(#qz-arrow)"/>
<rect x="270" y="214" width="200" height="56" rx="8" style="fill:rgb(var(--tutorial-accent, 0 151 167) / 0.14);stroke:rgb(var(--tutorial-accent, 0 151 167))"/>
<text x="370" y="238" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">AWQ</text>
<text x="370" y="258" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">con vLLM</text>
</svg>
<figcaption><small>Formato recomendado para cada tipo de hardware. Elaboración propia.</small></figcaption>
</figure>

- **Solo CPU (portátil o servidor sin GPU):** GGUF Q4_K_M con Ollama.
- **GPU con 8GB VRAM (RTX 3070, 4060 Ti):** GGUF Q4_K_M o AWQ INT4, modelos hasta 7-8B.
- **GPU con 16-24GB VRAM:** AWQ INT4 para modelos hasta 34B, o GPTQ si priorizas calidad. FP16 para modelos de 7-13B.
- **Servidor multi-GPU:** AWQ con vLLM para throughput máximo.

## Qué sigue

- Sirve tu modelo GGUF en local con [Ollama](/blog/desplegar-modelo-ollama/).
- Prueba otro modelo y compara la calidad con tu propio caso de uso antes de quedarte con un formato.

## Fuentes

- [GPTQ en Transformers](https://huggingface.co/docs/transformers/quantization/gptq) y [AWQ en Transformers](https://huggingface.co/docs/transformers/quantization/awq).
- [AutoAWQ en vLLM](https://docs.vllm.ai/en/latest/features/quantization/auto_awq.html) y [cuantización en vLLM](https://docs.vllm.ai/en/latest/features/quantization/).
- [Etiquetas de Llama 3.1 en Ollama](https://ollama.com/library/llama3.1/tags).
