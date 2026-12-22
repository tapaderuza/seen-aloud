# Matriz de criterios y pruebas

Criterios y escalas de las **bases oficiales de SpinUOC 2027** (2/11/2026), leídas el 22/12/2026. Las puntuaciones son una estimación nuestra, a propósito severa.

## A. Selección: anexo I, puntos 4 y 7 (de 1 a 4; la nota es la media)

| Criterio | Versión del hackathon | **Hoy** | Prueba | Qué falta | Prueba que haría falta | Posible el 7/02 |
| --- | ---: | ---: | --- | --- | --- | ---: |
| **A. Alineamiento con la UOC** y uso responsable | 3 | **3** | Educación, inclusión, privacidad comprobada, abstención | El 4 exige vínculo con la I+i de la UOC | TFG inscrito o grupo de investigación que lo confirme | 3–4 |
| **B. Carácter innovador** | 2 | **3** | [06](06_TECHNICAL_INNOVATION.md), [benchmark](BENCHMARK_EDU.md) | Modelo propio, clases reales; hay antecedentes de 2021 | Resultado con clases reales, comparación con Gemini | 3–4 |
| **C. Viabilidad y transferibilidad** | 1 | **2** | Estudio de mercado, plan, prototipo que exporta | **Ningún usuario ni cliente** | 10 conversaciones documentadas; una carta de interés | 3 |
| **D. Equipo promotor** | 1 | **1** | – | **Una sola persona** | Socio de negocio con horas reales | 1–3 |
| **Media** | **1,75** | **2,25** | | | | **2,5–3,5** |

Se eligen 10 proyectos y, de ellos, hasta 6 finalistas. No se publica la nota de corte, así que no sabemos si 2,25 basta. Con una de cada cuatro notas en el mínimo, lo prudente es pensar que no.

**El trabajo técnico ha subido la media medio punto. Lo que puede subir el resto no es código.**

## B. Premio Ramon Molinas: anexo A, punto 6 (hasta 5 cada uno; 30 en total)

Solo para finalistas. "Mejoras **demostrables**" es la definición de impacto de las bases.

| Criterio | Hoy | Por qué | Qué lo subiría |
| --- | ---: | --- | --- |
| A. Magnitud | 3 | Derecho a la educación; sin efecto medido | Resultado del piloto |
| B. Personas beneficiarias | 2 | Pocas, y se dice | Datos de la UOC y de otras universidades |
| C. Profundidad | 2 | Podría cambiar cómo se publican las clases; no está probado | Que una facultad lo adopte |
| D. Sostenibilidad | 3 | Coste marginal casi nulo y código abierto; sin ingresos | Primera licencia |
| E. Innovación social | 4 | Verificación y abstención para quien no puede comprobar | Que usuarios lo confirmen |
| F. Crecimiento y replicabilidad | 4 | Web, sin servidor, dos idiomas | Catalán y otro centro |
| **Total** | **18/30** | | Con un piloto positivo, 22–24 |

## C. Admisión

| Requisito | Estado |
| --- | --- |
| IA "esencial y diferencial", no auxiliar (anexo I, 1 y 2) | Lo cumple a nuestro juicio; **es discutible** porque la red de lectura es de terceros. Consultar a hubbik@uoc.edu |
| Mayor de 18 años; un proyecto en una sola convocatoria | A confirmar por el fundador |
| No basado en resultados de otra universidad (7.C) | Cumple |
| No vulnera derechos de terceros (8.B.c) | **Riesgo: el nombre** |

## D. Afirmación y prueba

| Afirmación | Prueba | Límite |
| --- | --- | --- |
| Recupera 84 de 98 datos sin revisión | `benchmark/edu/results/holdout-first-run/` | Sintético; autor propio |
| 0 cifras falsas de 101 | Ídem | Cota del 95 %: 3 % en esa prueba |
| La clase no sale del ordenador en modo privado | `e2e/run.mjs` | Chromium; sin auditoría |
| Funciona sin Gemini Nano, y si desaparece | `tests/analyze.test.ts`, `e2e/run.mjs` | Con un sustituto de Nano, no el real |
| Se entiende la demostración en 30 segundos | – | **Sin probar con personas** |
| Accesible | axe sin infracciones en 13 estados | **Sin lector de pantalla ni usuarios** |
| Exporta para el campus virtual | ZIP y manifiesto comprobados | **Sin probar en Moodle** |
| Resuelve un problema real | CHI 2021; encuesta UOC 2025 | La encuesta no pregunta por la audiodescripción |
| Las universidades pagarían 9.000 € | – | **Hipótesis** |
| Mejora la comprensión | – | **Sin medir** |

## E. Ediciones anteriores: qué ganó

| Proyecto | Reconocimiento | Lo que tenía y nosotros no |
| --- | --- | --- |
| **All-Voiced** (2025) | Público y Ramon Molinas | Más de 600 usuarios en 30 países |
| **Melvin** (2025) | Finalista | Equipo de varias personas; origen en investigación sobre accesibilidad en entornos virtuales |
| **Plastikóre** (2026) | Ramon Molinas y público | Producto físico y equipo, según las notas publicadas |

Patrón: gana quien enseña **usuarios y equipo**. Melvin demuestra que la UOC valora este terreno, y que ya lo ha visto: hay que explicar en qué se diferencia (él adapta la comprensión de textos; nosotros, lo que solo está en la imagen).

Fuentes: uoc.edu (SpinUOC 2024, 2025 y 2026), https://molinasfoundation.org/all-voiced-recibe-el-premio-ramon-molinas-al-mejor-proyecto-de-impacto-social/, https://www.uoc.edu/en/news/2025/ai-to-make-digital-life-more-accessible.
