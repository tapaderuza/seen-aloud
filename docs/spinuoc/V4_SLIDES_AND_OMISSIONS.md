# Diapositivas en PDF e información que el docente no dice

23/12/2026. **Quién juzga:** el mismo asistente de IA que escribió el código. Ninguna persona ciega ni ningún docente ha evaluado nada. **Dónde:** contenedor Linux, 4 núcleos, sin GPU; no es el equipo de referencia.

## En resumen

- **El docente puede añadir el PDF de sus diapositivas (opcional, en pruebas).** La app lo usa para escribir bien lo que el vídeo ya muestra. No cuenta notas ni puntos que no hayan aparecido.
- **Examen a ciegas, 15 vídeos nuevos, primera pasada.** Frases sin aviso que se podían publicar tal cual: 18 de 24 sin el PDF y 21 de 26 con él. **La diferencia es pequeña y la muestra no basta para darla por segura.**
- **Lo que el docente no dice:** de 140 datos que faltaban en la voz, la app dio por dicho 1. De 73 que sí se dijeron, reconoció 32; los otros 41 se repetirían.
- Estos vídeos son presentaciones de trabajos con diapositivas limpias. **No se pueden comparar con el 9 de 35 del [examen anterior](V3_BENCHMARK.md)**, que tenía muchas grabaciones de programas.

## 1. Cómo se usa el PDF

La imagen manda. Todo ocurre en el ordenador; el lector es PDF.js, servido por la propia app.

| Situación | Qué hace la app |
| --- | --- |
| La línea del vídeo y la del PDF son la misma, con una letra mal leída | Corrige la letra |
| Difieren en una cifra, un signo o una sílaba | Pregunta al docente |
| El PDF tiene una línea donde el lector no vio nada | Mira otra vez ese sitio del vídeo. Si está, la añade; si no, calla |
| El PDF tiene notas o puntos que aún no han salido | No los cuenta |
| El vídeo no muestra esas diapositivas | El PDF no cambia nada |
| PDF hecho de imágenes, con contraseña o dañado | Lo dice y sigue sin él |

Código: `src/edu/deck.ts`, `src/edu/deckfile.ts`. Pruebas: `tests/deck.test.ts` y una de navegador.

## 2. Examen: ¿mejora el PDF las frases?

15 trabajos de la UOC con vídeo y PDF que el proyecto no había usado, elegidos por sorteo. Los siete primeros minutos de cada uno. El código se congeló (`1a9339e`); cada vídeo se leyó una vez y con esa lectura se escribieron las dos versiones. Primero se fijó qué debía decirse mirando solo la imagen; después se juzgaron los textos sin saber cuál era cuál. [Protocolo](../../benchmark/deck/PROTOCOL.md) · [Veredictos](../../benchmark/deck/verdicts.json).

| 51 momentos por sorteo | Sin PDF | Con PDF |
| --- | ---: | ---: |
| Frases sin aviso | 24 | 26 |
| **Se podían publicar tal cual** | **18 (75 %, 55–88)** | **21 (81 %, 62–91)** |
| – de ellas, sin ningún detalle que tocar | 11 | 13 |
| Incompletas o desordenadas | 4 | 3 |
| No aportaban nada | 2 | 2 |
| Decían algo falso | 0 | 0 |
| Detenidas para una persona | 21 | 20 |
| Silencio con algo que contar | 3 | 3 |

Entre paréntesis, porcentaje e intervalo del 95 %. Se añadieron 18 momentos en los que las dos versiones diferían, para ver qué cambia el PDF:

- **Mejor con PDF: 12.** Palabras rotas o pegadas, líneas que faltaban, orden.
- **Peor con PDF: 3.** En un mismo vídeo repetía la lista entera al salir cada punto. Corregido después.
- En otros 3 el cambio no era ni mejor ni peor: una versión callaba lo que la otra ya había dicho antes.

**En los 15 vídeos:** se reconoció la página en 120 de 260 momentos; en cinco vídeos, en ninguno o en uno. De las líneas reconocidas, 904 ya estaban bien leídas, 144 se corrigieron y 16 se dejaron para el docente. En un vídeo el PDF era solo imágenes y no sirvió.

**Un fallo que importa.** En un vídeo la app eligió la página de «memoria» para la diapositiva de «CPU»: dos gráficos con la misma plantilla. No escribió nada falso, porque preguntó en cada línea distinta. Ya elige la página correcta.

## 3. Examen: ¿sabe qué no ha dicho el docente?

Transcripción automática (whisper-small, en el ordenador, con sus errores). 222 datos sorteados de las diapositivas de once vídeos, siete en castellano y cuatro en catalán; nueve eran restos ilegibles. De los otros cuatro vídeos no se hizo: apenas muestran diapositivas. Se marcó a mano si quien escucha ya lo sabía, **sin ver qué había decidido la app**. Marcas: [castellano](../../benchmark/deck/omitted.json), [catalán](../../benchmark/deck/omitted-ca.json).

| | Regla anterior | En el examen | Ahora (ya no a ciegas) |
| --- | ---: | ---: | ---: |
| **No se dijo y la app cree que sí** (hueco para quien escucha) | 0 de 140 | **1 de 140** | 0 de 140 |
| Se dijo y la app lo reconoce | 26 de 73 | **32 de 73** | 31 de 73 |

- El hueco era un título, «Introducción»: el docente dijo «introducir nuestra edad».
- **La app repite de más.** Lo hace a propósito cuando duda: repetir cuesta segundos y callar esconde contenido. Casi todos los casos vienen de nombres o siglas mal transcritos.
- Con subtítulos corregidos por el docente debería reconocer más. **No se ha medido.**
- En catalán funciona parecido (10 de 25, sin huecos), aunque las reglas están hechas para castellano. La app sigue sin ofrecer catalán.

## 4. Qué se corrigió después del examen

Son fallos vistos en esos vídeos, así que **ya no sirven de examen** y no hay cifra nueva a ciegas.

| Fallo | Arreglo |
| --- | --- |
| Lista repetida entera al salir cada punto | Se cuenta solo el punto nuevo |
| El número de una lista, leído en mitad de su frase | El número va delante de su párrafo |
| Al llegar a una sección anunciada en el índice, no se decía su título | Se dice, una vez |
| Una palabra añadida sobre una cita ya leída pasaba en silencio | Se cuenta |
| El título de una diapositiva larga se tomaba por un logotipo y se borraba | Se cuentan diapositivas, no fotogramas |
| El logotipo se leía en la portada | Se quita también allí |
| Página equivocada entre dos con la misma plantilla | Se elige la que tiene esas mismas palabras |

## 5. Comprobaciones con el código final

| | Resultado |
| --- | --- |
| Pruebas unitarias y de integración | 455 de 455 |
| De principio a fin, en Chromium | 21 de 21; axe, sin infracciones en 31 estados |
| Firefox y WebKitGTK | 5 de 5 en cada uno. WebKitGTK falló una vez el primer paso con los dos navegadores a la vez; solo, dos veces bien |
| 132 momentos dibujados | 96 bien, 3 incompletos, 0 falsos; 342 de 448 datos. Igual que en la versión 3 |
| Datos cambiados a propósito | 1.268 de 1.270 detectados; avisos en 189 de 690 frases ciertas. Igual que antes |
| Peticiones a otros servidores | 0 |

## Límites

- El juez escribió el código. Hace falta una persona ajena.
- Son presentaciones de trabajos finales, no clases, y solo siete minutos de cada una.
- Las diferencias entre las dos versiones son de pocos casos.
- Las imágenes, los gráficos sin cifras y la letra manuscrita siguen necesitando a una persona, con PDF o sin él.
- Nadie ha comprobado que esto ayude a aprender.

## Repetirlo

Los vídeos y los PDF son de sus autores y no se redistribuyen: hay que descargarlos del repositorio de la UOC.

```sh
npm run build:bench
node benchmark/deck/run.mjs <carpeta con ID.mp4 e ID.pdf> <salida> 3
python3 benchmark/deck/sample.py <salida> <carpeta> <carpeta de juicio>
python3 benchmark/deck/tally.py <carpeta de juicio>
```
