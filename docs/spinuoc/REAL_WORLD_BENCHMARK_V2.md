# Resultados, versión 2

**Hay una versión posterior:** [V3_BENCHMARK](V3_BENCHMARK.md). Este documento se conserva sin cambios.

22/12/2026. **Dónde:** contenedor Linux, 4 núcleos a 2,1 GHz, sin GPU, Chromium 159. No se ha medido en el equipo de referencia (Windows 11, 16 GB).

**Quién juzga:** el programa, cuando la verdad es conocida (sintético, capa de texto del PDF); **el asistente que escribió el código**, cuando hay que mirar la imagen. Ninguna persona independiente ha evaluado nada. No hay referencia humana.

## En resumen

- **Con diapositivas sintéticas nuevas**, 87 de 89 frases sin aviso son ciertas.
- **Con clases reales**, 42 de 55 están bien: 6 dicen algo falso y 7 están incompletas o desordenadas. Es la cifra que importa.
- En clases reales la app resuelve sola 42 de 180 momentos. El resto espera a una persona.
- Las cifras alteradas se detectan casi siempre: 1268 de 1270.
- Nada sale del ordenador.

## Objetivos

| Objetivo | Resultado | ¿Se cumple? |
| --- | --- | --- |
| 95 % de precisión sin avisos | Sintético: 98 % (92–99). **Real: 76 %** (64–86) | Solo en sintético |
| 70 % de cobertura en material real | **23 %** de los momentos salen bien solos | **No** |
| Detectar 95 % de valores cambiados de sitio | 576/576, en sintético | Sí |
| Ninguna exportación sin aprobar | 0, en las pruebas de navegador | Sí |
| Ninguna transferencia sin permiso | 0 peticiones a otros servidores | Sí |
| Mitad de tiempo docente | **Sin medir**: hacen falta docentes | – |
| Menos de 25 % de tiempo añadido | 17 de 25 clases reales; mediana 15 % | En parte |
| 16 GB de RAM | Hasta 1,8 GB en el navegador | Sí, aquí |

Entre paréntesis, intervalo del 95 %.

## 1. Examen sintético, a ciegas

132 momentos dibujados después de congelar el código (`65cbf91`), con temas y palabras que no estaban en los conjuntos anteriores. Cada versión se ejecutó una vez.

| | Nueva | Nueva con Tesseract | Anterior (`3f9f8b4`) |
| --- | ---: | ---: | ---: |
| Bien, sin ayuda | **84** | 33 | 25 |
| Incompletas | 3 | 6 | 8 |
| **Falsas sin aviso** | **2** | 6 | 12 |
| Para revisar | 35 | 83 | 80 |
| Calladas sin motivo | 2 | 1 | 2 |
| Datos en frases sin aviso | 329/448 (69–77 %) | 134/448 (26–34 %) | 115/448 (22–30 %) |
| Datos tras revisar, al menos | 426/448 | 309/448 | 258/448 |
| Frases sin aviso ciertas | 87/89 (92–99 %) | 39/45 (74–94 %) | 35/47 (60–85 %) |

Las dos falsas: tablas de 4 filas en las que se dijo "5 filas". La versión del hackathon necesita Gemini y no se ha podido comparar.

Datos por tipo en la versión nueva:

| Contenido | Sin aviso | Tras revisar |
| --- | ---: | ---: |
| Diagramas | 30/30 | 30/30 |
| Listas | 33/33 | 33/33 |
| Cambios en un programa | 13/13 | 13/13 |
| Consola | 16/17 | 16/17 |
| Sectores | 30/34 | 33/34 |
| Código | 19/24 | 21/24 |
| Barras | 35/46 | 42/46 |
| Tablas | 98/130 | 130/130 |
| Barras horizontales | 14/22 | 21/22 |
| Barras agrupadas | 30/60 | 60/60 |
| Líneas | 11/29 | 21/29 |
| **Fórmulas** | **0/10** | 6/10 |
| Gráficos sin cifras | No se inventa nada en 6 de 6 | – |

**Con los fallos ya corregidos** (no es a ciegas): 87 bien, 0 falsas, 333/448 datos.

## 2. Clases reales, a ciegas

Fotogramas de clases universitarias en inglés, de AD4Edu. Cada muestra tiene 60 momentos nuevos y se ejecutó una vez. **Las clases son las mismas 17 de la primera muestra; los momentos, no.**

| Muestra | Código | Sin aviso | Falsas | Incompletas o desordenadas | Para revisar |
| --- | --- | ---: | ---: | ---: | ---: |
| 1 (48 momentos) | Primero | 8 | **5** | – | 38 |
| 4 | `65cbf91` | 15 | 1 | 1 | 45 |
| 5 | `1c1f0ab` | 23 | 2 | 4 | 36 |
| 6 | `faf6c00` | 17 | **3** | 2 | 43 |
| **4 a 6** | | **55 de 180** | **6** | **7** | 124 |

La regla escrita antes de empezar cuenta como malas también las frases desordenadas. Con ella, el fallo pasa de 5 de 8 en la muestra 1 a **13 de 55** en las tres últimas. Si solo se cuentan las que dicen algo falso, son 6 de 55.

La última no fue mejor que las anteriores: los arreglos resuelven lo que se ha visto, no lo que falta por ver.

Las tres falsas de la 6: un diagrama con texto de una foto mezclado, los nombres de un grafo contados como tabla y un símbolo (∅) perdido en una frase de matemáticas. Solo se ha corregido la segunda.

Detalle y muestras 2 y 3: [RESULTS](../../benchmark/real/RESULTS.md).

## 3. Presentaciones reales en español, a ciegas

21 presentaciones del repositorio de la UOC apartadas sin abrir. 400 diapositivas; la verdad es la capa de texto del PDF.

| | |
| --- | ---: |
| Palabras leídas | 18.589/19.444 (95,6 %) |
| Cifras leídas | 806/863 (92–95 %) |
| Diapositivas sin aviso | 197 |
| Para revisar | 203 |
| Cifras falsas encontradas en las frases sin aviso | 0 |
| Diapositivas contadas de forma ininteligible | 3 (tarjetas leídas como tabla; corregido) |
| Con alguna palabra mal escrita, en 48 miradas | 7 |

## 4. Clases grabadas

25 vídeos del repositorio de la UOC, 191 minutos: 20 de validación y 5 reservados (se tomaron los 6 primeros por identificador; uno, AVI, no se puede abrir en el navegador).

| | |
| --- | ---: |
| Escenas | 782 |
| Sin aviso / para revisar / calladas | 215 / 383 / 184 |
| Tiempo de análisis, de uno en uno | Entre 0,1 y 1,5 veces la duración |
| Tiempo añadido por las descripciones, como máximo | Mediana 15 % |

En los 5 reservados hubo 13 frases sin aviso. Ninguna falsa, pero **una es ininteligible** (una transición animada entre diapositivas) y varias tienen palabras pegadas.

**No sirve para grabaciones de programas en uso**: un tutorial de 5 minutos dio 67 avisos y descripciones que durarían cuatro veces más que el vídeo.

## 5. Sin subtítulos

Sin saber qué se dice, la app no puede decir qué falta. Un programa opcional en el mismo ordenador lo escribe (Whisper small, Apache-2.0).

| | Whisper base | **Whisper small** |
| --- | ---: | ---: |
| Descarga | 80 MB | 252 MB |
| Memoria | 0,8 GB | 1,5 GB |
| 5 minutos de clase | 50 s | 99 s |
| "Ley 59/2003" | "en el 2019-2003" | "ley 59.2003" |

Probado de principio a fin con la demostración y con una clase real de 12 minutos (224 s en total). En esa clase quitó de las descripciones lo que el profesor ya decía: "confidencialidad", "integridad", "Ley 11/2007". **No se ha medido la tasa de error.**

## 6. Casos difíciles

127 imágenes borrosas, comprimidas, tapadas, engañosas o a medio aparecer. **No es a ciegas.** 55 bien, 3 incompletas, 65 para revisar y **1 falsa** (un gráfico fotografiado mientras aparecía).

## 7. Coste

| | |
| --- | ---: |
| Descarga la primera vez (lector) | Unos 46 MB |
| Coste por minuto en modo privado | 0 € |
| Lectura por escena | 1,5 s de mediana en sintético; 4,4 s en diapositivas reales con cuatro a la vez |

## Límites

- Una sola persona o programa hizo el código y juzgó las imágenes.
- Las muestras 4 a 6 comparten clases con la 1.
- No hay clases en español con referencia hecha por personas.
- No se ha medido si una frase cierta es útil, ni la redundancia que nota un estudiante.

## Repetir

```
npm ci && npm run build:bench
python3 benchmark/v2/make.py final /tmp/final && node benchmark/v2/run.mjs /tmp/final /tmp/final.json && node benchmark/v2/score.mjs /tmp/final /tmp/final.json
node benchmark/v2/tamper.mjs /tmp/final /tmp/final.json
node benchmark/ocr/videos.mjs <vídeos> <salida> 1
```

Datos: [evidence/v2](evidence/v2/). AD4Edu y los vídeos de la UOC no se redistribuyen: solo recuentos e identificadores.
