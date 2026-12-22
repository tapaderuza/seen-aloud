# Técnica, versión 2

22/12/2026. Rama `feature/spinuoc-2027`. Resultados: [REAL_WORLD_BENCHMARK_V2](REAL_WORLD_BENCHMARK_V2.md). Modelos: [MODEL_COMPARISON](MODEL_COMPARISON.md). Verificación: [FACT_VERIFICATION](FACT_VERIFICATION.md).

## Idea

Un modelo no decide qué es verdad. La app **lee y mide** la pantalla, saca datos con su origen, los compara con lo que dice la voz y redacta con plantillas. Lo dudoso se detiene. Una persona aprueba antes de exportar.

## Recorrido

| Paso | Código (`src/edu/`) | Qué hace |
| --- | --- | --- |
| 1. Escenas | `changes.ts` | Corta cuando cambia la pantalla. Distingue diapositiva, plano de cámara y profesor junto a la diapositiva por cuánto se mueve la imagen |
| 2. Lectura | `reader.ts`, `engines/` | PP-OCRv6 small en un hilo aparte; si no carga, Tesseract |
| 3. Dibujo | `pixels.ts`, `series.ts`, `fractions.ts` | Mide barras, sectores, puntos, cajas, flechas y rayas de fracción |
| 4. Limpieza | `room.ts`, `furniture.ts`, `settle.ts`, `spelling.ts` | Quita logotipos, relojes y objetos de la sala; une escenas repetidas; corrige tildes imposibles |
| 5. Datos | `extract.ts` | Decide el tipo de contenido y saca datos con su posición y sus dudas |
| 6. Lo que falta | `gap.ts` | Compara con los subtítulos. **Sin subtítulos no dice que algo falte** |
| 6 bis. Voz, opcional | `speech.ts`, `local-service/` | Escribe lo que se dice cuando no hay subtítulos |
| 7. Frase | `compose.ts` | Tres niveles de detalle, con plantillas |
| 8. Comprobación | `claims.ts`, `order.ts`, `verify.ts` | Cada frase, también la que escribe el docente, contra los datos |
| 9. Revisión | `ui/review.ts` | Aprobar, editar, descartar, deshacer |
| 10. Salida | `export/` | Vídeo, audio, WebVTT, guion, SCORM 1.2 y proyecto |

Cada paso recibe y devuelve datos sencillos, así que se puede cambiar un motor sin tocar los demás.

## Qué motor se usa para cada contenido

| Contenido | Motor | ¿Puede salir sin aviso? |
| --- | --- | --- |
| Texto y listas | PP-OCRv6 | Sí |
| Barras, líneas y sectores con cifras escritas | PP-OCRv6 y medición de píxeles | Sí, si la cifra concuerda con el tamaño |
| Gráfico sin cifras | Ninguno | No. Dice que no se pueden leer y el docente las escribe |
| Tablas | PP-OCRv6 y cuadrícula | Sí, si no hay celdas sin leer |
| Código y consola | PP-OCRv6 y reglas | Sí; el cambio entre dos versiones se cuenta solo |
| Diagramas con flechas rectas | Medición | Sí, en el orden de las flechas |
| Fórmulas | PP-OCRv6 y rayas de fracción | **Nunca** |
| Fotografías | Se detectan, no se describen | No |
| Segunda lectura, opcional | Qwen3.5-0.8B en `local-service/` | **Nunca** |

## Programa opcional en el mismo ordenador

`local-service/` es un programa de Node aparte. Escucha solo en `127.0.0.1`, exige una clave, comprueba la página que llama y no guarda nada. La app funciona igual sin él. Instrucciones: [local-service/README.md](../../local-service/README.md).

| Función | Modelo | Descarga | Memoria | Probado con |
| --- | --- | ---: | ---: | --- |
| Escribir lo que se dice | Whisper small (Apache-2.0) | 252 MB | 1,5 GB | La demostración y una clase real de 12 minutos |
| Segunda lectura de una imagen | Qwen3.5-0.8B (Apache-2.0) | 716 MB | 4,5 GB | 24 escenas |

La transcripción sirve para comparar y se puede descargar como borrador de subtítulos. Las pausas se miden siempre en el sonido, no en la transcripción. Los tramos en silencio no se envían al modelo, porque ahí inventa palabras.

## Decisiones que se tomaron probando

| Se probó | Resultado | Decisión |
| --- | --- | --- |
| Corregir toda «í» dudosa | Estropeaba 486 de 2232 palabras correctas con í | Solo terminaciones imposibles: 0 estropeadas |
| Medir el movimiento en todo el vídeo | Tapaba zonas donde luego salía texto | Se mide alrededor de cada momento |
| Reconocer la cámara por la textura | Confundía diapositivas con fotos | Por movimiento: cámara ≥ 15 %, diapositiva ≤ 1 % (233 momentos) |
| Modelos de similitud de frases | «Suben» contaba como «bajan» | No se integran |
| Preguntar al modelo por gráficos sin cifras | Se inventó los valores en 5 de 5 | No se pregunta |

El primer vídeo real de validación pasó de 127 escenas a 24 con esos cambios.

## Límites

- Un gráfico sin cifras escritas no se convierte en datos.
- Las grabaciones de programas en uso dan demasiados avisos (53 en 17 minutos; 67 en 5). La app lo dice.
- En clases reales, 6 de 55 frases sin aviso resultaron falsas y 7 más, incompletas o desordenadas.
- No describe fotografías ni a personas.
- No lee bien la escritura a mano.
- Sin subtítulos ni el programa opcional no puede saber qué falta. La transcripción se equivoca en nombres y cifras: si oye mal un dato, la app lo repite; si oye por error el dato que falta, lo callaría.
- Un solo hilo: en este contenedor, analizar una clase tarda entre 0,1 y 1,5 veces su duración, según las escenas y lo ocupada que esté la máquina.

## Versiones

Chromium 159, Node 22.24, TypeScript 7, Vite 8, Vitest 5, onnxruntime-web 1.31.1 (MIT), PP-OCRv6 small (Apache-2.0), Tesseract.js 7 (Apache-2.0), Firebase 13.5.1, axe-core y Playwright 1.63. Licencias: [NOTICE](../../NOTICE.md).
