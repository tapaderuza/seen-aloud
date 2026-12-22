# Benchmark de clases

Fecha: 22/12/2026. Todo se puede repetir con los scripts de `benchmark/edu/`. **Los vídeos son sintéticos y el mismo autor escribió los clips y las reglas.** Mide cuánta información visual llega a la descripción, no si una persona la entiende.

**Con diapositivas de clases reales el resultado es mucho peor:** ver [los resultados](../../benchmark/real/RESULTS.md). Por eso, desde el mismo 22/12/2026, nada se publica sin que una persona lo apruebe. Donde esta página dice «publicado sin revisión», léase «sin avisos».

## Resultado principal: una sola ejecución a ciegas

36 clips generados con semilla fija (`holdout.py`, 20270117), congelados junto con el código (commit `eeea9c0`) antes de ejecutarlos una única vez.

| | A. Solo audio | B′. Sistema anterior* | C. Publicado sin revisión | C + pendientes aprobadas |
| --- | ---: | ---: | ---: | ---: |
| Datos visuales que se oyen | 0/98 | 13/98 (13,3 %) | **84/98 (85,7 %)** | 93/98 (94,9 %) |
| Cifras dichas que no estaban en pantalla | 0 | 0 de 11 | **0 de 101** | 2 de 116 |
| Repite lo que ya dice el profesor | – | 1/8 | 0/8 | 0/8 |
| Solape con la voz | – | 0 s | 0 s | 0 s |
| Vídeo parado que se añade | – | 20,3 s | 150,5 s | 176,7 s |

Otros datos: 42 de 42 escenas encontradas; 5 de 42 líneas quedan para una persona; 280,7 s de vídeo analizados en 58,6 s (12,5 s por minuto, con 4 páginas en paralelo); 0 imágenes enviadas y 0 servidores externos contactados.

\* **B′ no es la versión del hackathon con Gemini.** Es su mismo proceso con el lector local en lugar del modelo, porque aquí no hay clave ni Gemini Nano. Aísla el efecto de la lógica nueva. Con Gemini, B habría dado otro resultado, que no se conoce.

La última columna supone que el revisor aprueba todo sin mirar. Es el techo de cobertura y también el peor caso de error: los 2 números erróneos («10.763» por «763», entre ellos) estaban retenidos para revisión y no se habrían publicado solos.

## Todas las ejecuciones, también las desfavorables

| Conjunto | Ejecución | C | C + pendientes | Cifras erróneas C | Líneas a revisar |
| --- | --- | ---: | ---: | ---: | ---: |
| Evaluación (32 clips) | **Primera, a ciegas** (`3ed5aa0`) | 51/85 (60,0 %) | 70/85 (82,4 %) | 0 de 66 | 11/38 |
| Evaluación | Código final, **no ciega** | 58/85 (68,2 %) | 78/85 (91,8 %) | 0 de 60 | 12/36 |
| Final (36 clips) | **Primera, a ciegas** (`eeea9c0`) | 84/98 (85,7 %) | 93/98 (94,9 %) | 0 de 101 | 5/42 |
| Final | Código final, **no ciega** | 86/98 (87,8 %) | 96/98 (98,0 %) | 0 de 101 | 6/42 |
| Desarrollo (12 clips) | Código final | 30/31 (96,8 %) | 30/31 | 0 de 39 | 1/15 |

El primer resultado a ciegas fue 60 %. Los fallos de esa ejecución guiaron los cambios; por eso hizo falta un tercer conjunto nuevo. Los clips de evaluación son más difíciles que los finales: hay gráficos de líneas, fórmulas, formularios y barras sin valores.

En las dos ejecuciones a ciegas hubo 0 cifras erróneas publicadas de 167. Con ese tamaño, la tasa real podría llegar a cerca del 1,8 % (regla de tres, 95 %), y solo para vídeos parecidos a estos.

## Por tipo de contenido (código final, evaluación + final)

| Tipo | C | C + pendientes | Lectura |
| --- | ---: | ---: | --- |
| Diagramas | 21/21 | 21/21 | Cajas y su orden. No se dice hacia dónde van las flechas; se avisa |
| Diapositivas | 18/18 | 18/18 | |
| Tablas | 23/30 | 29/30 | Con celdas dudosas se retiene la tabla entera |
| Gráficos | 42/52 | 50/52 | Los de líneas y los dudosos van a revisión |
| Pocas pausas | 11/14 | 14/14 | |
| Datos personales | 8/12 | 11/12 | |
| Código | 10/17 | 17/17 | Se retiene con facilidad: un símbolo mal leído cambia el programa |
| Cambios pequeños | 7/9 | 7/9 | Un «5» que pasa a «8» en el código no se describió |
| Interfaces de programas | 4/4 | 4/4 | Solo un clip |
| Fórmulas | **0/6** | **3/6** | **No resuelto** |

## Fallos que las métricas no ven

- **Etiqueta equivocada publicada sola** (h05): «Vic busto)» en vez de «Vidrio». La cifra era correcta, el nombre no. Corregido después; puede repetirse con otras palabras.
- **Cambio de diapositiva perdido** (h16): el navegador devolvía el fotograma anterior tras un salto. Se corrigió leyendo los fotogramas del propio fichero. El proceso del hackathon conserva ese riesgo.
- Los gráficos de líneas solo se anuncian: se dice qué ejes hay y que los valores no se han podido leer.
- Una foto o una escena sin texto no recibe descripción útil en modo local.

## Rendimiento

| Vídeo | Análisis | Escenas |
| --- | ---: | ---: |
| 26 s (demo) | 2,8 s | 3 |
| 10,3 min (clips encadenados) | 39,8 s | 95 |
| 51,5 min (clips encadenados, uno de cada dos segundos muestreado) | 188 s | 475 |

Intel Xeon 2,1 GHz, 4 núcleos, sin GPU, Chromium 159 sin ventana. En los dos vídeos largos solo se midió el tiempo, no la calidad. El de 51 minutos se analizó mientras corrían otras pruebas.

**Coste externo por minuto: 0 €** en modo privado, porque no se llama a ningún servicio. No se han medido la electricidad ni el tiempo de revisión.

## Lo que falta

1. Referencia escrita por un audiodescriptor profesional (sistema D): no hay ninguna.
2. Tiempo real de revisión de un docente.
3. Clases reales en español, con permiso, y anotadas por alguien ajeno al proyecto.
4. Comparación con Gemini, YuJa o 3Play sobre los mismos vídeos.
5. Comprensión de estudiantes ciegos o con baja visión: [08_VALIDATION_PROTOCOL.md](08_VALIDATION_PROTOCOL.md).

## Repetirlo

```bash
npm ci && npm run build:bench
node benchmark/edu/run.mjs holdout /tmp/resultado && node benchmark/edu/score.mjs holdout /tmp/resultado
```

`run.mjs` necesita Playwright con Chromium. Resultados en bruto, con fecha, commit y equipo: `benchmark/edu/results/*/runs.json`; puntuación: `summary.json` y `per-clip.csv`. Los clips se regeneran con `make_clips.py` (Python con Pillow, ffmpeg y pico2wave).
