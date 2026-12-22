# Comparación de modelos

22/12/2026. **Dónde se ha medido:** contenedor Linux, 4 núcleos, 15 GB de RAM, sin GPU. **No** se ha medido en el equipo de referencia (Windows 11, 16 GB, GTX 1050 de 4 GB). Los tiempos son de aquí y no se pueden trasladar. WebGPU no se ha podido probar.

## Decisión

| Tarea | Elegido | Por qué |
| --- | --- | --- |
| Leer texto y cifras | **PP-OCRv6 small** en el navegador (Apache-2.0) | 97 % de las cifras en diapositivas reales, frente al 74 % de Tesseract |
| Si falla la carga | Tesseract.js, que ya estaba | La app sigue funcionando |
| Relacionar etiqueta y valor | Medición de píxeles y reglas propias | Se puede comprobar; un modelo pequeño se equivoca sin avisar |
| Segunda lectura, opcional | Qwen3.5-0.8B en un servicio local (Apache-2.0) | Lee fracciones y gráficos que la app deja sin leer. Su texto es un borrador que se verifica y aprueba una persona |
| Saber si algo ya se ha dicho | Reglas | Los modelos de similitud confunden «sube» con «baja» |

## Lectores de texto

143 diapositivas reales en español (12 presentaciones, conjunto de desarrollo). La referencia es la capa de texto del PDF.

| | Palabras | Cifras | Cifras mal leídas | De ellas, sin duda | Mediana por imagen | Descarga |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Tesseract.js 7 | 4676/5097 (91,7 %) | 118/160 (73,8 %) | 23 | 6 | 0,9 s | unos 15 MB |
| PP-OCRv6 small | 4832/5097 (94,8 %) | 155/160 (96,9 %) | 8 | 1 | 3,4–4,4 s | unos 46 MB (31 de redes y 15 de motor) |

En 8 presentaciones que no se habían usado: 7254/7487 palabras (96,9 %) y 289/296 cifras (97,6 %).

PP-OCRv6 es más lento porque trabaja con un solo hilo. Los hilos de WASM exigen cabeceras que chocan con reCAPTCHA, así que no se han activado.

## Modelos multimodales

Se eligieron tres por licencia, tamaño y formato ONNX. Las imágenes son del conjunto de desarrollo.

| | Qwen3.5-0.8B (q4) | GLM-OCR (q4) | granite-docling-258M (q8) |
| --- | --- | --- | --- |
| Licencia | Apache-2.0 | MIT | Apache-2.0 |
| Descarga | 716 MB | 735 MB | unos 260 MB |
| Memoria | 4,5 GB | 4,8 GB | 6,0 GB |
| Tiempo por imagen | 17–49 s | 33–56 s | 36–43 s |
| Imágenes probadas | 10 | 2 gráficos | 2 gráficos |
| Resultado | 8 bien; 1 sin los nombres de grupo; **1 con los cuatro valores en la etiqueta que no es** | Lista los textos sin unir etiqueta y cifra | No lee el gráfico, o lo lee a medias |
| Decisión | Segunda lectura opcional | Descartado para gráficos; sin probar en fórmulas y tablas | Descartado; el español no está entre sus idiomas |

El error de Qwen es el más peligroso para quien no ve: en un gráfico circular con los años 2021 a 2024 leyó bien las cuatro cifras y **las corrió todas una etiqueta**. La respuesta parece correcta y no trae ninguna duda. La comprobación de la app compara esas frases con lo que hay en pantalla y las detiene (ver `benchmark/v2/tamper.mjs`).

Diez imágenes no dan un porcentaje fiable. Sirven para decidir que ese modelo no puede publicar por su cuenta.

## El segundo lector, de principio a fin

Las 24 escenas de gráfico, tabla o fórmula que la app dejó detenidas en los exámenes de desarrollo y validación, leídas otra vez por Qwen en `local-service` (28–147 s cada una, con otros procesos en marcha):

| Escenas | Borrador de la app, bien | Borrador del modelo, bien | Nota |
| --- | ---: | ---: | --- |
| Fórmulas | 7/9 | 8/9 | El fallo era de formato y se corrigió |
| Gráficos con cifras | 8/10 | 7/10 | Corrige una; falla en tres: pierde las series en dos y en otra repite un nombre (formato, ya corregido) |
| Gráficos **sin** cifras | 5/5 dicen que no se pueden leer | **0/5: inventó valores en todos** | La app marcó los cinco |

La comprobación detuvo los 24 borradores: ninguno se puede publicar sin una persona. Decisión: se ofrece en fórmulas, tablas y gráficos con cifras. Donde no hay cifras escritas, ni se pregunta.

## Transcripción

Para clases sin subtítulos. Whisper en Node, ONNX de 8 bits, sobre una clase real de la UOC en español. Solo se ha leído el texto; nadie lo ha comparado con el audio y **no se ha medido la tasa de error**.

| | base | **small** |
| --- | ---: | ---: |
| Descarga | 80 MB | 252 MB |
| Memoria | 0,8 GB | 1,5 GB |
| Tiempo para 300 s | 50 s | 99 s |
| "Ley 59/2003" | "en el 2019-2003" | "ley 59.2003" |

Se integra **small**: las cifras son lo que se compara, y base las estropea. Licencia Apache-2.0. Dentro del navegador no se ha probado.

## Estudiados y no ejecutados

| Modelo | Motivo |
| --- | --- |
| PaddleOCR-VL 1.6 (Apache-2.0, 1,9 GB) | Sin versión ONNX pública; el servidor de PyTorch no está permitido en este entorno |
| PP-FormulaNet_plus-S (Apache-2.0, 257 MB) | Sin ONNX público |
| dots.ocr, DeepSeek-OCR (MIT, unos 3.000 M de parámetros) | No caben en 4 GB de vídeo |
| Qwen3-VL-2B, Qwen3.5-2B, gemma-4-E2B (Apache-2.0) | Más lentos que el de 0,8B, que ya tarda 17–49 s aquí |
| nougat-base | CC-BY-NC: no permite uso comercial |
| Modelos ajustados de AD4Edu | Licencia de los adaptadores sin confirmar |
| Florence-2-base, SmolVLM, moondream2 | Solo inglés, según sus fichas |
| DePlot, MatCha | De 2023; solo gráficos y en inglés |

## Similitud de frases

Pregunta: ¿puede un modelo saber que el profesor ya ha dicho, con otras palabras, lo que pone en pantalla? 48 pares escritos a mano (`benchmark/v2/spoken.json`). El umbral se elige con 24 y se mide con los otros 24.

| | Reconoce lo ya dicho | Da por dicho algo que falta |
| --- | ---: | ---: |
| Regla actual | 0/12 | **0/12** |
| multilingual-e5-small, umbral estricto | 2/12 | 1/12 |
| multilingual-e5-small, mejor umbral | 10/12 | 7/12 (las 4 frases contrarias) |
| paraphrase-multilingual-MiniLM, umbral estricto | 2/12 | 4/12 |

Pesan 118 MB y toman «las ventas suben» por «las ventas bajan». Callar un dato que falta es peor que repetirlo, así que **no se integran**. La regla repite cosas ya dichas con otras palabras: es una limitación conocida, y el docente puede quitar esas frases.

La prueba también encontró un fallo propio: la regla daba por dichas 3 de 24 frases que faltaban, dos de ellas contrarias. Se corrigió después de verlo, así que el 0/12 no es una medición a ciegas.

## Repetir

```
node benchmark/v2/spoken.mjs
MODULES=<carpeta con @huggingface/transformers> node benchmark/v2/spoken.mjs Xenova/multilingual-e5-small
ENGINE=tesseract node benchmark/v2/run.mjs <momentos> <salida.json>
```
