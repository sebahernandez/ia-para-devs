---
title: 'Desplegar un modelo con Ollama en un servidor Linux: guía de producción'
description: >-
  Ollama en tu laptop funciona bien para desarrollo. Para un servidor compartido
  con varios usuarios o para integrarlo en una aplicación, hay configuración
  extra necesaria. Esta guía cubre el setup completo.
pubDate: '2025-12-10'
category: tutorial
tags:
  - ollama
  - deployment
  - linux
  - self-hosted
author: slagosdev
---

Ollama en local es simple: instalas, ejecutas, listo. Desplegarlo en un servidor para que múltiples servicios o usuarios lo usen requiere configuración adicional: systemd, exposición de red, seguridad y monitorización.

Esta guía cubre el setup completo en un servidor Linux, desde la instalación hasta la monitorización.

## Resumen en 30 segundos

- **Instalación:** Ollama crea automáticamente un servicio systemd que se inicia con el sistema.
- **Red:** por defecto escucha solo en `localhost:11434`; para abrirlo a la red cambias `OLLAMA_HOST` en el servicio.
- **Seguridad:** abrir la API deja el acceso sin autenticación, así que pon un proxy inverso con nginx y autenticación básica delante.
- **Uso:** la API es compatible con el formato de OpenAI, por lo que puedes usar el cliente de `openai` apuntando a tu servidor.
- **Operación:** vigila los logs y la GPU, y ajusta cuánto tiempo se mantiene el modelo en memoria.

## Qué necesitas

- Un servidor Linux con systemd y acceso con `sudo`.
- `curl` para instalar Ollama y `apt` para instalar nginx, como en los comandos de la guía.
- Una GPU con `nvidia-smi` si quieres monitorizarla. Sin GPU, el modelo usa RAM de CPU (consulta la tabla de hardware al final).
- Un dominio y un certificado SSL con su clave, si vas a poner nginx por delante.
- Python con el paquete `openai` para el paso de uso desde la aplicación.

## Cómo queda el despliegue

Los servicios y usuarios no hablan directamente con Ollama. Entran por nginx, que cifra la conexión y pide usuario y contraseña, y nginx reenvía la petición a Ollama en `localhost:11434`.

<figure>
<svg viewBox="0 0 480 270" width="100%" role="img" aria-labelledby="ol-title ol-desc" style="max-width:480px;font-family:inherit">
<title id="ol-title">Despliegue de Ollama detrás de nginx</title>
<desc id="ol-desc">Tres cajas de arriba abajo. Las aplicaciones y usuarios llaman a nginx, que escucha en el puerto 443 con SSL y autenticación básica. Nginx reenvía las peticiones a Ollama, que escucha en localhost:11434.</desc>
<defs><marker id="ol-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="currentColor"/></marker></defs>
<rect x="60" y="10" width="360" height="56" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.5"/>
<text x="240" y="33" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">Aplicaciones y usuarios</text>
<text x="240" y="53" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">piden la API de Ollama</text>
<line x1="240" y1="66" x2="240" y2="93" stroke="currentColor" stroke-width="1.5" marker-end="url(#ol-arrow)"/>
<rect x="60" y="96" width="360" height="56" rx="8" style="fill:rgb(var(--tutorial-accent, 0 151 167) / 0.14);stroke:rgb(var(--tutorial-accent, 0 151 167))"/>
<text x="240" y="119" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">nginx</text>
<text x="240" y="139" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">puerto 443, SSL y auth básica</text>
<line x1="240" y1="152" x2="240" y2="179" stroke="currentColor" stroke-width="1.5" marker-end="url(#ol-arrow)"/>
<rect x="60" y="182" width="360" height="56" rx="8" fill="none" stroke="currentColor" stroke-opacity="0.5"/>
<text x="240" y="205" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">Ollama</text>
<text x="240" y="225" text-anchor="middle" font-size="14" fill="currentColor" opacity="0.8">localhost:11434</text>
</svg>
<figcaption><small>Nginx se pone delante de Ollama para cifrar y autenticar el acceso. Elaboración propia.</small></figcaption>
</figure>

## Paso 1: Instalar Ollama en el servidor

Ejecuta el script de instalación y comprueba que el servicio está corriendo. Ollama crea automáticamente un servicio systemd que se inicia con el sistema.

```bash
# Instalar Ollama
curl -fsSL https://ollama.com/install.sh | sh

# Verificar que el servicio está corriendo
systemctl status ollama
```

## Paso 2: Descargar modelos en el servidor

Descarga los modelos que vas a ofrecer. Llama 3.1 8B es la versión más popular para servidores. El tercer comando lista los modelos disponibles.

```bash
# Descargar Llama 3.1 8B (la versión más popular para servidores)
ollama pull llama3.1

# Descargar Mistral 7B
ollama pull mistral

# Listar modelos disponibles
ollama list
```

Los modelos se guardan en `/usr/share/ollama/.ollama/models/`.

## Paso 3: Exponer la API a la red local

Por defecto, Ollama escucha solo en `localhost:11434`. Para que otros servicios en la red puedan acceder, hay que cambiar la configuración del servicio systemd. Abre el editor del servicio:

```bash
# Editar la configuración del servicio systemd
sudo systemctl edit ollama
```

En el editor que abre, añade esta variable de entorno:

```ini
[Service]
Environment="OLLAMA_HOST=0.0.0.0"
```

Después recarga systemd y reinicia el servicio:

```bash
sudo systemctl daemon-reload
sudo systemctl restart ollama
```

<aside class="callout" data-type="warning">

**Cuidado:** esto expone la API sin autenticación. Solo hazlo si la red está protegida por firewall o si añades un proxy inverso con autenticación delante.

</aside>

## Paso 4: Proteger la API con nginx y autenticación básica

Instala nginx, crea un usuario con contraseña y abre el archivo de configuración del sitio.

```bash
# Instalar nginx
sudo apt install nginx apache2-utils

# Crear usuario con contraseña
sudo htpasswd -c /etc/nginx/.htpasswd ollama_user

# Configuración nginx
sudo nano /etc/nginx/sites-available/ollama
```

Usa esta configuración. Escucha en el puerto 443 con SSL, pide autenticación básica y reenvía todo a Ollama. Sustituye `tu-servidor.com` y las rutas del certificado por las tuyas.

```nginx
server {
    listen 443 ssl;
    server_name tu-servidor.com;

    ssl_certificate /etc/ssl/certs/tu-cert.pem;
    ssl_certificate_key /etc/ssl/private/tu-key.pem;

    location / {
        proxy_pass http://localhost:11434;
        proxy_set_header Host $host;
        
        auth_basic "Ollama API";
        auth_basic_user_file /etc/nginx/.htpasswd;
    }
}
```

## Paso 5: Usar la API desde tu aplicación

La API de Ollama es compatible con el formato de OpenAI. Basta con apuntar el cliente al servidor Ollama en lugar de a `api.openai.com`.

```python
from openai import OpenAI

# Apuntar al servidor Ollama en lugar de a api.openai.com
client = OpenAI(
    base_url="http://tu-servidor:11434/v1",
    api_key="ollama",  # Ollama no requiere key, pero el campo es obligatorio
)

response = client.chat.completions.create(
    model="llama3.1",
    messages=[
        {"role": "user", "content": "Explica qué es un deadlock en bases de datos"}
    ]
)

print(response.choices[0].message.content)
```

<aside class="callout" data-type="tip">

**Consejo:** Ollama no requiere key, pero el campo `api_key` del cliente es obligatorio. Por eso el ejemplo usa un valor de relleno.

</aside>

## Paso 6: Monitorizar el servicio

Tres comandos te dan la visión básica: los logs del servicio en tiempo real, el uso de la GPU y los modelos cargados en memoria.

```bash
# Ver logs en tiempo real
journalctl -u ollama -f

# Ver uso de GPU
watch -n 1 nvidia-smi

# Ver modelos cargados en memoria
ollama ps
```

## Paso 7: Gestionar la memoria de la GPU

Por defecto, Ollama carga el modelo en GPU cuando hay memoria disponible y lo descarga después de 5 minutos de inactividad. Puedes ajustar esto con `keep_alive`.

```bash
# Mantener el modelo en memoria indefinidamente
OLLAMA_KEEP_ALIVE=-1 ollama serve

# O por model al hacer la petición
curl http://localhost:11434/api/generate -d '{
  "model": "llama3.1",
  "keep_alive": -1,
  "prompt": "Hola"
}'
```

El primer comando mantiene el modelo en memoria indefinidamente. El segundo hace lo mismo solo para una petición concreta.

## Hardware mínimo recomendado para servidor

Usa esta tabla para dimensionar el servidor antes de descargar los modelos:

| Modelo | VRAM GPU | RAM CPU (si no hay GPU) |
|--------|----------|------------------------|
| Llama 3.1 8B Q4 | 6 GB | 8 GB |
| Mistral 7B Q4 | 5 GB | 7 GB |
| Llama 3.1 70B Q4 | 40 GB | 48 GB |

## Qué sigue

- Si quieres profundizar en la cuantización de modelos, lee [cuantización de LLMs en la práctica](/blog/quantizacion-llms-practica/).
- Para añadir trazas y métricas a tu servicio, mira [observabilidad de LLMs con OpenTelemetry](/blog/observabilidad-llms-opentelemetry/).
- Para construir sobre tu modelo propio, prueba [un RAG con LangChain](/blog/construir-rag-langchain/).

## Fuentes

*Documentación oficial de Ollama, repositorio GitHub de Ollama, guías de la comunidad en /r/LocalLLaMA.*
