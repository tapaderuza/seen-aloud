# Resultados, versión 3

23/12/2026. **Dónde:** contenedor Linux, 4 núcleos a 2,1 GHz, sin GPU, Chromium 159. No se ha medido en el equipo de referencia (Windows 11, 16 GB, GTX 1050).

**Quién juzga:** un programa, cuando la respuesta se conoce de antemano (diapositivas dibujadas); **un asistente de IA, el mismo que escribió el código**, cuando hay que mirar la imagen. Ninguna persona ha evaluado nada.

## En resumen

- **Clases reales reservadas, primera pasada: 9 de 35 frases sin aviso se podían publicar tal cual.** Solo una decía algo falso. Las demás estaban incompletas, desordenadas o sobraban.
- **La app resolvió sola 9 de 63 momentos con contenido (14 %).** El objetivo era más de la mitad. No se cumple.
- En diapositivas dibujadas por nosotros los resultados mejoran, sobre todo en fórmulas. **Eso no se ha trasladado a clases reales.**
- El examen deja una conclusión: la app sirve para diapositivas limpias. No sirve para grabaciones de programas en uso.

## Objetivos del encargo

| Objetivo | Resultado | ¿Se cumple? |
| --- | --- | --- |
| Más del 90 % de precisión en material real, sin avisos | Sin nada falso: 34 de 35 (97 %, 85–99). **Correctas y completas: 9 de 35 (26 %, 14–42)** | **No** en lo que importa |
| Más del 50 % de momentos reales útiles sin corregir | 9 de 63 (14 %, 8–25) | **No** |
| Más del 98 % de valores cambiados de sitio, detectados | 576 de 576, sintético | Sí, en sintético |
| Fórmulas claramente mejor que 0 de 10 | 9 de 10, sintético, **ya no a ciegas**; en un conjunto nuevo de 40, 30 bien a la primera | Sí, en fórmulas impresas |
| Menos avisos innecesarios | Sintético: de 239 a 189 de 690. Reales: 3 de 27 frases detenidas ya estaban bien | En parte |
| Menos tiempo añadido | Sin comparación válida en los mismos vídeos | **Sin medir** |

Entre paréntesis, porcentaje e intervalo del 95 %.

## 1. Clases reales reservadas, a ciegas

**Qué es.** 15 vídeos de la UOC elegidos por identificador antes de abrirlos. El código se congeló (`1bcd3f8`), se ejecutó una vez y se sortearon 77 momentos. Primero se escribió qué debía decirse, mirando solo la imagen; su huella se publicó antes de leer lo que decía la app. [Protocolo](../../benchmark/real/exam/PROTOCOL.md) · [Veredictos](../../benchmark/real/exam/verdicts.json).

**Qué hizo la app en 14 vídeos** (92 minutos, 476 momentos): 129 frases sin aviso, 274 detenidas y 73 silencios.

| Las 35 frases sin aviso | |
| --- | ---: |
| Bien (una, con un detalle menor) | **9** |
| Incompletas | 6 |
| Desordenadas: título partido, autor en medio | 8 |
| No aportan nada: el logotipo, restos de texto | 11 |
| **Falsas:** un rótulo contado como diagrama | **1** |

| Las otras 42 | |
| --- | ---: |
| Detenidas que necesitaban a una persona | 24 |
| Detenidas que ya estaban bien | 3 |
| Silencios correctos | 13 |
| Silencio con algo que contar: una imagen | 1 |
| Excluido: mostraba datos personales | 1 |

No fallan todos por igual. En ningún vídeo salieron bien más de dos de las tres frases juzgadas, y en seis no salió bien ninguna.

**Por qué va peor que la muestra anterior.** En AD4Edu, la versión 2 acertó 42 de 180 momentos (23 %) y 42 de 55 frases. No se pueden restar: son otras clases, en otro idioma, y aquí se cuenta como fallo repetir el logotipo o cambiar el orden. Además, buena parte de estos vídeos graba un programa en uso.

**El vídeo que falta.** El decimoquinto, de 19 minutos y con unas 275 pantallas de un programa, no había acabado a la hora y 50 minutos y se paró. No entra en las cuentas. Con el código actual, un trozo de 100 segundos de ese vídeo se analiza en unos 2 minutos; antes no acababa en 280 segundos. **El vídeo entero no se ha llegado a completar**, así que este tipo de clase sigue desaconsejado.

**Límites de este examen**
- El juez es quien escribió el código. Hace falta una persona ajena.
- Al preparar el recuento se vieron palabras sueltas de frases detenidas. Las 35 frases sin aviso no se vieron antes de fijar la clave.

## 2. Lo que se corrigió después

**A partir de aquí estos vídeos ya no son un examen.** No hay cifra nueva a ciegas.

| Fallo visto | Arreglo | Efecto en los 14 vídeos |
| --- | --- | --- |
| Se leía la plantilla vacía con el nombre de la universidad | Silencio, con su motivo | 129 frases sin aviso pasan a 120 y 73 silencios a 85, con todos los arreglos juntos |
| Título en dos líneas leído como dos cosas | Se une si está alineado y es del mismo tamaño, o si acaba en «con», «de»… | Los ocho títulos desordenados de la muestra cambian; siete quedan en su orden |
| Restos de una frase ya dicha | No se repiten | Incluido arriba |
| Rótulos sobre imagen filmada tomados por diagramas | No se buscan diagramas ahí | Desaparece la frase falsa |
| **Horas para analizar un programa en uso** | Lo que no ha cambiado no se vuelve a leer; a partir de 40 líneas se reparte entre tres lectores (unos 2 GB de memoria en total). Se avisa pronto si la espera será larga | Una pasada sin cambios baja de unos 6 s a menos de 1 |

Los conjuntos sintéticos dan exactamente lo mismo antes y después de estos arreglos.

## 3. Diapositivas dibujadas

Respuesta conocida, corrección automática. **Ya no son a ciegas:** se han corregido fallos vistos en ellas. Código `334b4ab`; [salidas](evidence/v3/). Repetido con `ad22964`, con los mismos totales en los 132 momentos y en los 127 difíciles.

| 132 momentos | Versión 2, a ciegas | Versión 2, corregida | **Ahora** |
| --- | ---: | ---: | ---: |
| Bien, sin ayuda | 84 | 87 | **96** |
| Incompletas | 3 | 3 | 3 |
| **Falsas sin aviso** | 2 | 0 | **0** |
| Detenidas | 35 | – | 26 (19 ya estaban bien) |
| Datos en frases sin aviso | 329/448 | 333/448 | **342/448** |
| Datos tras revisar, al menos | 426/448 | – | 436/448 |
| Fórmulas bien, sin ayuda | 0/10 | 0/10 | **9/10** |

| Otros conjuntos, código actual | Bien | Incompletas | Falsas | Detenidas |
| --- | ---: | ---: | ---: | ---: |
| Validación, 54 | 41 (antes 38) | 0 | 0 | 12 |
| Difíciles, 127: borrosas, tapadas, comprimidas | 55 | 3 | 1 | 65 |
| Desarrollo, 62 | 52 | 0 | 0 | 9 |

## 4. Fórmulas

40 fórmulas dibujadas, nuevas. **Primera pasada: 30 bien.** De las 20 que salieron sin aviso, a 2 les faltaba algo. Después de corregirlo (no a ciegas): 37 de 40, y las 20 sin aviso, bien. Unos 2 s más por diapositiva. Son impresas: ni pizarra ni letra a mano.

## 5. Datos cambiados a propósito

Frases del examen sintético con un error introducido.

| | Detectado |
| --- | ---: |
| Valores cambiados de sitio | 576/576 |
| Una cifra alterada | 564/564 |
| Comparación, cambio o pasos al revés | 128/130 |
| **Total** | **1.268/1.270** |
| Avisos en frases que eran ciertas | 189/690 (antes 239) |

Vale para frases sobre datos que la app ha leído bien. No dice nada de una clase real mal leída.

## 6. Cambios de pantalla

Vídeos comprimidos con fundidos, de desarrollo: se ven 50 de 54 diapositivas (antes 46) y se leen a medio fundido 3 (antes 13). En 12 clases reales de validación **no bajan las interrupciones**: 71 frases sin aviso frente a 69, y 65 para revisar frente a 53.

## 7. Programa y navegadores

| | Resultado |
| --- | --- |
| Pruebas unitarias y de integración | 409 de 409 |
| De principio a fin, en Chromium | 20 de 20; axe, sin infracciones en 29 estados |
| Firefox 162 y WebKitGTK 2.52 | 5 de 5 en cada uno. WebKitGTK no es Safari |
| Orca, manejado por un programa | Lee lo previsto. Ninguna persona lo ha usado |
| Moodle 5.1 local | 9 de 9 pasos en la versión 2. **No repetido** |
| Peticiones a otros servidores | 0 |

## Sin medir

Comprensión de estudiantes, tiempo docente, error de la transcripción, otros productos con los mismos vídeos, el equipo de referencia y teléfonos.

## Repetirlo

```sh
npm ci && npm test && npm run build && npm run test:e2e
npm run build:bench
python3 benchmark/v2/make.py final /tmp/final
node benchmark/v2/run.mjs /tmp/final /tmp/final.json && node benchmark/v2/score.mjs /tmp/final /tmp/final.json
node benchmark/v2/tamper.mjs /tmp/final /tmp/final.json
PROGRESS=1 node benchmark/ocr/videos.mjs <carpeta de vídeos> <salida> 1
```

Los vídeos de la UOC no se redistribuyen. Resultados anteriores: [REAL_WORLD_BENCHMARK_V2](REAL_WORLD_BENCHMARK_V2.md).
