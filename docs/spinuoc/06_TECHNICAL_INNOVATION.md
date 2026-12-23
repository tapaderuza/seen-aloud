# Innovación técnica

## La idea

Un modelo generativo que mira una diapositiva devuelve una frase fluida, y no dice si se ha inventado una cifra. Un estudiante ciego no puede comprobarlo. Aquí **el modelo generativo no es la fuente de verdad**: lo son los datos leídos y medidos en la imagen.

```
vídeo ─► fotogramas exactos ─► cambios de pantalla
                                   │
             lectura de texto + medida de formas (en el ordenador)
                                   │
                        hechos con su prueba ◄── subtítulos: ¿se ha dicho ya?
                                   │
                    frase por reglas ─► verificación ─► sin avisos ─┐
                                            └─────► con avisos ─┴─► una persona aprueba ─► publicar
```

## ¿Dónde está la IA?

Es una pregunta legítima en una convocatoria que exige que la IA sea "esencial y diferencial" y excluye su uso auxiliar (anexo I, punto 2), así que la respondemos sin adornos:

- **Red neuronal local** para leer la pantalla (PP-OCRv6 en WebAssembly; Tesseract de reserva). Es ajena.
- **Segunda red local, para fórmulas** (Pix2Text-MFR), que se descarga solo si hace falta. También es ajena.
- **Visión por computador propia** para barras, sectores, cajas y tinta sin leer.
- **Razonamiento por reglas, propio**: qué tipo de pantalla es, qué hechos hay, cuáles se han dicho, si las cuentas salen. Es IA simbólica, no aprendizaje.
- **Modelo generativo, opcional**: Gemini Nano en el dispositivo, o Gemini en la nube con permiso, para lo que no es texto ni datos. Su frase espera siempre a una persona.

**Por qué es esencial:** sin la lectura neuronal y la visión no hay ningún hecho que comparar y el producto no existe. **Punto débil:** la red de lectura es de terceros y no hemos entrenado ningún modelo. El siguiente paso es un **modelo visual local que proponga** y esta comprobación detrás ([13_ROADMAP.md](13_ROADMAP.md)). Es también lo que más reforzaría la candidatura en este punto.

## Qué hay de propio y dónde está

| Pieza | Qué hace | Código |
| --- | --- | --- |
| Hueco entre lo visto y lo dicho | Compara cada hecho con los subtítulos, también con números dichos con letras ("sesenta y dos por ciento") | `src/edu/gap.ts`, `numbers.ts` |
| Prueba por afirmación | Cada cifra enlaza con su recuadro en la imagen o con la operación que la produce | `src/edu/extract.ts`, `src/ui/evidence.ts` |
| Doble medida | La altura de la barra debe concordar con la cifra leída sobre ella | `src/edu/extract.ts`, `verify.ts` |
| Tinta sin leer | Detecta marcas que nadie ha interpretado y no da la escena por completa | `src/edu/pixels.ts` |
| Segunda lectura | Relee de cerca lo dudoso; si salen dos respuestas, pregunta | `src/edu/reader.ts` |
| Colocación | La descripción va justo después de "como podéis ver"; si no cabe, para la imagen | `src/edu/build.ts` |
| Fotogramas exactos | Decodifica el fichero en vez de fiarse del salto del navegador, que a veces devuelve el fotograma anterior | `src/edu/frames.ts` |
| Vigilancia entre dos lectores | En las fórmulas, el signo que solo ve uno de los dos se señala | `src/edu/formula.ts` |
| Aprobación ligada a la prueba | Si cambia la frase, la imagen o el vídeo, la aprobación se pierde | `src/edu/fingerprint.ts`, `review.ts` |
| Voz y montaje | Voz incluida, mezcla y vídeo final sin servidor | `src/voice/`, `src/export/` |

## Abstenerse en vez de dar un porcentaje

No se enseña "93 % de confianza". Se enseña el motivo: "esta cifra no aparece en la imagen", "la barra no concuerda con el número", "hay algo dibujado que no se ha leído". La claridad de lectura que da el lector se muestra con ese nombre y se aclara que no es la probabilidad de acierto.

## Resultados

| | Clases reales, a ciegas | Diapositivas dibujadas, no a ciegas |
| --- | ---: | ---: |
| Frases sin aviso sin nada falso | 34 de 35 | 99 de 99 |
| Frases sin aviso, listas para publicar | **9 de 35** | 96 de 99 |
| Datos alterados que se detectan | – | 1.268 de 1.270 |

La distancia entre las dos columnas es el problema técnico del proyecto. Las comprobaciones evitan casi todo lo falso; no arreglan una lectura incompleta. Por eso aprueba siempre una persona. [Cifras y límites](V3_BENCHMARK.md).

## Antecedentes

Detectar lo que el ponente no describe ya se hizo en Say It All (2021) y Slidecho (2021). En noviembre de 2026, SeeHere juntó esa detección con pruebas y retención de lo dudoso, usando Gemini; AD4Edu (octubre de 2026) publicó modelos ajustados y un reproductor sin conexión para Mac ([04](04_COMPETITOR_ANALYSIS.md)). Lo que no hemos encontrado en otro es la doble medida de los gráficos y el proceso completo en el navegador, sin instalar, hasta el vídeo exportado. **No es una búsqueda de patentes.**

## Madurez

Prototipo completo probado en laboratorio, con datos sintéticos y fotogramas de clases reales: **TRL 4** a nuestro juicio. El piloto con clases y personas reales es lo que permitiría hablar de TRL 5.

## No resuelto

Grabaciones de programas en uso, gráficos de líneas, flechas curvas o cruzadas, pizarra y letra a mano, fotografías, y vídeo en movimiento. Tampoco otros idiomas: no hay catalán, porque falta una voz local y alguien que revise las reglas. En una candidatura a la UOC es una carencia visible.
