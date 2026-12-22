# Clases reales: resultados

22/12/2026. Material: AD4Edu, fotogramas de clases universitarias grabadas en inglés [1]. Método y límites, escritos antes de ejecutar: [PROTOCOL.md](PROTOCOL.md). Recuentos e identificadores: [summary.json](summary.json). Los fotogramas y sus textos no se guardan aquí: son de terceros y solo para investigación.

| Muestra | Clases | Momentos | Sin avisos | De esas, mal | Para revisar | En silencio |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 1. Código anterior | 17 | 48 | 8 | **5** | 38 | 2 |
| 2. Tras los primeros arreglos | Otras 49 | 60 | 15 | **7** | 44 | 1 |
| 3. Tras los segundos arreglos | Las de la 2, otros momentos | 60 | 12 | **2** | 46 | 2 |

Cada muestra se ejecutó una vez con el código ya guardado. La tercera es una prueba más débil: repite clases.

## Qué significa

- **Con diapositivas reales, la aplicación resuelve poco sola.** Con el código actual, 12 de 60 momentos dan una frase sin avisos y 10 están bien. El resto queda para una persona, casi siempre con una lectura a medias. Los resultados sintéticos (84 de 98) no se trasladan.
- **"Sin avisos" no quiere decir "correcto".** El lector de texto se equivoca con puntuaciones de 91 a 95 sobre 100. Ningún umbral lo arregla.
- Por eso, desde hoy, **nada se publica sin que una persona lo apruebe**. Antes, las frases sin avisos salían solas.
- Lo que más falta es describir figuras, fórmulas y fotos: hace falta un modelo visual, con esta comprobación detrás.

## Qué se corrigió

La cámara y las franjas negras se tomaban por parte de la diapositiva (12 gráficos inexistentes en la muestra 1); palabras descartadas en silencio ("Class" por "Class I"); renglones unidos; columnas mezcladas; tablas con filas perdidas; tinta sin leer sobre fondos degradados. En los clips sintéticos el resultado no cambió.

## Límites

- La comprobación la hizo el asistente que escribió el código, mirando cada imagen. **No es independiente.** Una frase cuenta como mala si cambia una palabra o cifra de la que alguien se fiaría, o si mezcla o desordena textos. Una omisión sin efecto en el sentido (un "so" perdido en la muestra 2) no se ha contado. Al releer las frases dadas por buenas apareció un fallo más, el séptimo de la muestra 2.
- Son fotogramas quietos: la aplicación no pudo usar el movimiento para tapar la cámara, como haría con el vídeo.
- Todo en inglés. No hay clases en español ni de la UOC.
- "Correcta" no es "útil": varias frases correctas son solo un título.

[1] Psychias y Gao, *AD4Edu*, 2026: https://arxiv.org/abs/2610.17042
