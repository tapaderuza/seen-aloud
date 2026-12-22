# Clases reales: resultados

22/12/2026. Material: AD4Edu, fotogramas de clases universitarias grabadas en inglés [1]. Método y límites, escritos antes de ejecutar: [PROTOCOL.md](PROTOCOL.md). Recuentos e identificadores: [summary.json](summary.json). Los fotogramas y sus textos no se guardan aquí: son de terceros y solo para investigación.

| Muestra | Clases | Momentos | Sin avisos | De esas, mal | Para revisar | En silencio |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 1. Código anterior | 17 | 48 | 8 | **5** | 38 | 2 |
| 2. Tras los primeros arreglos | Otras 49 | 60 | 15 | **7** | 44 | 1 |
| 3. Tras los segundos arreglos | Las de la 2, otros momentos | 60 | 12 | **2** | 46 | 2 |

| 4. Versión 2, `65cbf91` | Las de la 1, otros momentos | 60 | 15 | **2** (1 falsa) | 45 | 0 |
| 5. Versión 2, `1c1f0ab` | Las de la 1, otros momentos | 60 | 23 | **6** (2 falsas) | 36 | 1 |
| 6. Versión 2, `faf6c00` | Las de la 1, otros momentos | 60 | 17 | **5** (3 falsas) | 43 | 0 |

Cada muestra se ejecutó una vez con el código ya guardado. De la 3 a la 6 son pruebas más débiles: repiten clases. La muestra 3 se repitió con la versión 2 sin ser a ciegas: 23 frases sin avisos, 1 desordenada.

"Mal" incluye las frases incompletas o desordenadas; entre paréntesis, las que dicen algo falso. **De la 4 a la 6: 13 de 55 mal, 6 de ellas falsas.** Resumen de la versión 2: [REAL_WORLD_BENCHMARK_V2](../../docs/spinuoc/REAL_WORLD_BENCHMARK_V2.md).

## Qué significa

- **Con diapositivas reales, la aplicación resuelve poco sola.** Con la versión 2, 55 de 180 momentos dan una frase sin avisos y 42 están bien. El resto queda para una persona, casi siempre con una lectura a medias. Los resultados sintéticos no se trasladan.
- **"Sin avisos" no quiere decir "correcto".** El lector de texto se equivoca con puntuaciones de 91 a 95 sobre 100. Ningún umbral lo arregla.
- Por eso, desde hoy, **nada se publica sin que una persona lo apruebe**. Antes, las frases sin avisos salían solas.
- Lo que más falta es describir figuras, fórmulas y fotos: hace falta un modelo visual, con esta comprobación detrás.

## Qué se corrigió

La cámara y las franjas negras se tomaban por parte de la diapositiva (12 gráficos inexistentes en la muestra 1); palabras descartadas en silencio ("Class" por "Class I"); renglones unidos; columnas mezcladas; tablas con filas perdidas; tinta sin leer sobre fondos degradados. En los clips sintéticos el resultado no cambió.

## Límites

- La comprobación la hizo el asistente que escribió el código, mirando cada imagen. **No es independiente.** Una frase cuenta como mala si cambia una palabra o cifra de la que alguien se fiaría, o si mezcla o desordena textos. Una omisión sin efecto en el sentido (un "so" perdido en la muestra 2) no se ha contado. Al releer las frases dadas por buenas apareció un fallo más, el séptimo de la muestra 2.
- Son fotogramas quietos: la aplicación no pudo usar el movimiento para tapar la cámara, como haría con el vídeo.
- Todo en inglés. Las presentaciones y clases de la UOC en español se miden aparte.
- "Correcta" no es "útil": varias frases correctas son solo un título.

[1] Psychias y Gao, *AD4Edu*, 2026: https://arxiv.org/abs/2610.17042
