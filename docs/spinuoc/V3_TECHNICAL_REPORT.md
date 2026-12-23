# Informe técnico, versión 3

23/12/2026. Rama `feature/spinuoc-2027`. Punto de partida: `90c037d`. Código congelado para el examen: `1bcd3f8`. Cifras: [V3_BENCHMARK](V3_BENCHMARK.md). Arquitectura general: [TECHNICAL_V2](TECHNICAL_V2.md).

## Qué ha cambiado

| | Antes | Ahora | Código |
| --- | --- | --- | --- |
| **Aprobaciones** | Al cambiar la frase, la imagen o los hechos, la aprobación seguía puesta | Cada aprobación guarda una huella de la frase, los hechos, la imagen y el vídeo. Si algo de eso cambia, **vuelve a pendiente** y dice por qué | `src/edu/review.ts`, `fingerprint.ts` |
| **Evidencia de otro vídeo** | Se podía abrir un proyecto guardado sobre otro vídeo y conservar lo aprobado | El fichero no coincide: se avisa y **todo vuelve a pendiente** | `fingerprint.ts` |
| **Fórmulas** | Todas esperaban a una persona | Un lector propio de fórmulas, local, que da la estructura; se dicen con palabras y sin ambigüedad («fin de la raíz») | `src/edu/formula.ts`, `engines/` |
| **Símbolos perdidos** | Una fórmula a la que le faltaba un signo podía parecer correcta | Dos lecturas que se vigilan: el signo que solo ve una se señala | `unseenSigns`, `sameMarks` |
| **Fotograma elegido** | El último antes del cambio, a veces a medio fundido | El último con la imagen **quieta**, comprobado con varios fotogramas seguidos | `src/edu/changes.ts` |
| **Animaciones y cámara** | Cada paso o plano, una escena | Se separan solo los cambios que se quedan; las diapositivas breves no se pierden | `changes.ts`, `continuity.ts` |
| **Avisos innecesarios** | Un aviso detenía la frase aunque no afectara a lo que dice | Tres casos informan sin detener: foto sin describir, zona pequeña sin leer, flechas sin leer | `verify.ts`, `build.ts` |
| **Tarjeta final** | Se leían en voz alta las cuentas de redes | Silencio, con el motivo a la vista | `isFarewell` |
| **Plantillas vacías y restos** | Se leía el logotipo, o un trozo de algo ya dicho | Silencio | `isPlate`, `src/edu/build.ts` |
| **Títulos en dos líneas** | Partidos, con el autor en medio | Unidos y delante | `findTitle`, `src/edu/extract.ts` |
| **Rótulos sobre vídeo** | Podían contarse como un diagrama | No se buscan diagramas sobre imagen filmada | `src/edu/extract.ts` |
| **Vídeos con mucho texto** | Se releía entera cada pantalla, con un solo lector | Solo se lee lo que ha cambiado, y a partir de 40 líneas se reparte entre tres | `src/edu/engines/remember.ts`, `paddle.ts` |
| **Ordenadores sin sonido** | El reproductor se quedaba parado esperando la voz | Detecta que no avanza y sigue con el texto | `src/ui/` |

## Cómo se decide que una aprobación ya no vale

La huella se calcula sobre la frase, los hechos que la sostienen (con su lugar en la imagen), la imagen y el identificador del vídeo. Mover un proyecto de ordenador no la cambia. Sí la cambian: editar la frase, volver a leer la imagen y obtener otra cosa, cambiar el momento elegido o abrir otro vídeo. La exportación solo incluye frases cuya huella coincide. Pruebas en `tests/`, y de principio a fin en `e2e/run.mjs`.

## Por apartados del encargo

| | Estado | Qué queda |
| --- | --- | --- |
| A. Diapositivas complejas | En parte | Lectura en columnas y texto pequeño: es el primer motivo por el que se detiene una frase |
| B. Regiones de la imagen | En parte | Se distinguen texto, gráfico, tabla, fórmula y fotografía por medidas, no con una red de segmentación |
| C. Fotos con diagramas | Se avisa | La fotografía no se describe |
| D. Fórmulas | **Hecho** en fórmulas impresas | Pizarra, letra manuscrita, matrices |
| E. Símbolos omitidos | **Hecho** donde hay dos lecturas | Si las dos lo pierden, nadie lo ve |
| F. Diagramas y relaciones | En parte | Flechas rectas entre cajas, sí. Curvas, cruces y grafos, se avisa |
| G. Programas en uso | **Sin resolver** | Tarda menos, pero lee trozos sueltos. Se desaconseja este tipo de vídeo |
| H. Menos interrupciones | Mejor en material de prueba; **no en los vídeos reales de desarrollo** | Ver V3_BENCHMARK |
| I. Cambios y animaciones | **Hecho**, medido en vídeos comprimidos | Movimiento continuo |
| J. Redundancia | En parte | Reconoce lo ya dicho si coinciden palabras o cifras; no si se dijo de otra manera |

## Lo que dijo el examen

14 vídeos reservados de la UOC, una pasada: **9 de 35 frases sin aviso listas para publicar, 1 falsa, y 9 de 63 momentos resueltos sin ayuda.** Los cuatro arreglos de «plantillas», «títulos», «rótulos» y «mucho texto» son posteriores, así que no están medidos a ciegas.

Lo que enseña:

1. **Evitar lo falso no basta.** Las comprobaciones miran si un dato es cierto, no si la frase está completa o merece decirse.
2. **El orden importa tanto como la lectura.** Ocho fallos eran textos bien leídos y mal ordenados.
3. **Las diapositivas dibujadas por nosotros ya no enseñan nada nuevo.** Hace falta material ajeno.

## Lo que se probó y se quitó

- **Unir planos de cámara en una sola escena.** Reducía escenas y **perdía rótulos de verdad**. Fuera.
- **Pix2Text-MFR 1.5.** No conseguimos una salida válida: no evaluado.
- **Un segundo modelo que diera el visto bueno.** Los dos modelos comparten fallos ([por qué](MODEL_COMPARISON.md)).

## Demostración y evaluación

- Inicio con cuatro entradas; tres ejemplos que se abren sin registro ni descarga grande ([DEMO_V2](DEMO_V2.md)).
- Modos de evaluación con participantes y con docentes ([PILOT_READY](PILOT_READY.md)).
- `npm run demo` sirve la aplicación en local. La publicación en un canal de prueba está preparada y **no se ha hecho**.
- `main` y la versión original de Firebase no se han tocado.

## Recursos

| | Descarga | Cuándo |
| --- | ---: | --- |
| Ver un ejemplo | Menos de 1 MB | Al abrirlo |
| Analizar un vídeo | 46 MB | La primera vez |
| Leer fórmulas | 41 MB más | Solo si aparece una |

Probado en un contenedor Linux de 4 núcleos y sin tarjeta gráfica. **Sin probar en el equipo de referencia** (Windows 11, GTX 1050).

## Deuda conocida

1. Gráficos de líneas, fotografías, pizarras y grabaciones de programas.
2. La transcripción no tiene medida su tasa de error.
3. No hay catalán.
4. Cada lector de texto trabaja con un solo hilo; con varios iría más rápido, pero las cabeceras que hacen falta chocan con reCAPTCHA.
