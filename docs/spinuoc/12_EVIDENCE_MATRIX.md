# Matriz de criterios y pruebas

Criterios y escalas de las **bases oficiales de SpinUOC 2027** (2/11/2026), leídas el 22/12/2026. Las puntuaciones son una estimación nuestra, a propósito severa.

## A. Selección: anexo I, puntos 4 y 7 (de 1 a 4; la nota es la media)

| Criterio | Versión del hackathon | **Hoy** | Prueba | Qué falta | Prueba que haría falta | Posible el 7/02 |
| --- | ---: | ---: | --- | --- | --- | ---: |
| **A. Alineamiento con la UOC** y uso responsable | 3 | **3** | Educación, inclusión, privacidad comprobada, abstención | El 4 exige vínculo con la I+i de la UOC | TFG inscrito o grupo de investigación que lo confirme | 3–4 |
| **B. Carácter innovador** | 2 | **3** | [06](06_TECHNICAL_INNOVATION.md), [benchmark](BENCHMARK_EDU.md), [clases reales](../../benchmark/real/RESULTS.md) | SeeHere y AD4Edu ya tienen parte, y en clases reales resuelve poco sola. **Puede bajar a 2** | Mejorar en clases reales; comparación con Gemini | 3–4 |
| **C. Viabilidad y transferibilidad** | 1 | **2** | Estudio de mercado, plan, prototipo que exporta | **Ningún usuario ni cliente** | 10 conversaciones documentadas; una carta de interés | 3 |
| **D. Equipo promotor** | 1 | **1** | – | **Una sola persona** | Socio de negocio con horas reales | 1–3 |
| **Media** | **1,75** | **2,25** | | | | **2,5–3,5** |

Se eligen 10 proyectos y, de ellos, hasta 6 finalistas. No se publica la nota de corte, así que no sabemos si 2,25 (2,00 si B baja) basta. Con una de cada cuatro notas en el mínimo, lo prudente es pensar que no.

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
| Recupera 342 de 448 datos en frases sin aviso; 436 tras revisar | [evidence/v3](evidence/v3/) | Sintético, no a ciegas (a ciegas, 329); autor propio |
| Lee fórmulas impresas: 9 de 10 | [V3_BENCHMARK](V3_BENCHMARK.md) | Sintético, no a ciegas; a ciegas, 30 de 40 en otro conjunto |
| Detecta 1268 de 1270 datos alterados | `benchmark/v2/tamper.mjs` | Frases de plantilla, sintético |
| Detecta frases que cambian el sentido sin tocar cifras: 54 de 54 (antes 4) | [V5](V5_AUDIT.md), conjunto sellado antes del arreglo | Escrito por quien hizo el arreglo; avisa de más al parafrasear, 10 de 26 |
| Con clases reales de la UOC, 9 de 35 frases sin aviso listas para publicar; 1 falsa; 9 de 63 momentos resueltos | [Examen](../../benchmark/real/exam/RESULTS.md), a ciegas | Juzgado por quien escribió el código |
| Con presentaciones de diapositivas limpias, 18 de 24 frases sin aviso listas para publicar; con el PDF, 21 de 26 | [V4](V4_SLIDES_AND_OMISSIONS.md), a ciegas | Ídem; material más fácil; la diferencia puede ser casualidad |
| De 140 datos que el docente no dijo, la app da por dicho 1 | Ídem | Ídem; repite 41 de 73 que sí dijo |
| Con clases en inglés, 42 de 180 momentos bien sin ayuda | `benchmark/real/summary.json`, a ciegas | Ídem; fotogramas sueltos, versión 2 |
| Una aprobación no sobrevive a un cambio en su prueba | `tests/`, `e2e/run.mjs` | – |
| Nada se publica sin una persona | `tests/real-slides.test.ts`, `e2e/run.mjs` | Aprobar sin leer sigue siendo posible |
| La clase no sale del ordenador en modo privado | `e2e/run.mjs` | Medido en Chromium; sin auditoría |
| Funciona sin Gemini Nano, y si desaparece | `tests/analyze.test.ts`, `e2e/run.mjs` | Con un sustituto de Nano, no el real |
| Se entiende la demostración en 30 segundos | – | **Sin probar con personas** |
| Accesible | axe sin infracciones en 31 estados; Orca manejado por un programa | **Ninguna persona lo ha probado** |
| Exporta para el campus virtual | [Nueve pasos en Moodle 5.1](MOODLE_VALIDATION.md) | Instalación propia, no un campus |
| Resuelve un problema real | CHI 2021; encuesta UOC 2025 | La encuesta no pregunta por la audiodescripción |
| Las universidades pagarían 9.000 € | – | **Hipótesis** |
| Mejora la comprensión | – | **Sin medir** |

## E. Ediciones anteriores: qué ganó

| Proyecto | Reconocimiento | Lo que tenía y nosotros no |
| --- | --- | --- |
| **All-Voiced** (2025) | Público y Ramon Molinas | Más de 600 usuarios en 30 países |
| **Melvin** (2025) | Finalista | Equipo de varias personas; origen en investigación sobre accesibilidad en entornos virtuales |
| **Kloosiv** (2026) | Mejor proyecto (10.000 €) y Premio Rural | Tres personas; dos son titulados en Informática de la UOC |
| **Plastikóre** (2026) | Ramon Molinas y público | Producto físico y equipo, según las notas publicadas |
| **Observa** (2026) | Finalista | Vídeos de clase con IA para docentes; la lleva un investigador de la UOC. **Posible aliado** |
| **Authory.tech** (2026) | Finalista | También de un estudiante de Informática: el perfil no es obstáculo |

Patrón: gana quien enseña **usuarios y equipo**. La IA aplicada a la educación ya es habitual entre los finalistas: destacar exige impacto y usuarios, no solo tecnología. Melvin demuestra que la UOC valora este terreno, y que ya lo ha visto: hay que explicar en qué se diferencia (él adapta la comprensión de textos; nosotros, lo que solo está en la imagen).

Fuentes: uoc.edu (SpinUOC 2024, 2025 y 2026), https://molinasfoundation.org/all-voiced-recibe-el-premio-ramon-molinas-al-mejor-proyecto-de-impacto-social/, https://www.uoc.edu/en/news/2025/ai-to-make-digital-life-more-accessible.
