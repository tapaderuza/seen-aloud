# Auditoría final: por qué este proyecto no debería ganar

23/12/2026. Lecturas escritas por el mismo equipo que hizo el proyecto, para encontrar fallos. **No son opiniones de personas reales.**

## Siete miradas en contra

| Quién | Lo que diría |
| --- | --- |
| Investigación que conoce AD4Edu | "Ellos tienen norma, modelo y evaluadores ciegos. Vosotros, reglas y un lector ajeno. ¿Dónde está la comparación?" |
| Accesibilidad universitaria | "De cada cuatro frases sin aviso, solo una sirve sin tocarla en vuestras propias clases. Tengo que revisarlo todo igual." |
| Estudiante ciego exigente | "Leer la diapositiva entera no es describir. Las fotos y los programas siguen sin existir para mí." |
| Docente sin tiempo | "Dos de cada tres momentos me piden trabajo. Y no me decís cuánto tardaré." |
| Inversión | "Una persona, ningún cliente, código abierto y un nombre ocupado." |
| Ingeniería que busca trampas | "El que programa corrige el examen. Y cuando las clases son nuevas, la nota baja." |
| Jurado con cien candidaturas | "La demostración se entiende. ¿A quién ha ayudado ya?" |

## Los diez argumentos más fuertes

| | Argumento | ¿Tiene solución técnica? | Qué se ha hecho |
| --- | --- | --- | --- |
| 1 | Ninguna persona ciega lo ha usado | No | Protocolo listo |
| 2 | Una sola persona | No | Plan de equipo |
| 3 | Ningún cliente ni carta de interés | No | Guías de entrevista |
| 4 | En clases reales, 26 de 35 frases sin aviso necesitan retoque o sobran | En parte | Corregidos el orden de los títulos y las frases sobrantes; sin medida nueva a ciegas |
| 5 | Resuelve sola el 14 % de los momentos reales | En parte | Falta un modelo visual mejor |
| 6 | No se sabe si ahorra tiempo | No sin docentes | La app mide el tiempo; estudio preparado |
| 7 | Sin subtítulos no sabía qué faltaba | **Sí** | Transcripción opcional en el mismo ordenador |
| 8 | Alarga la clase sin avisar | **Sí** | La revisión dice cuánto se alarga |
| 9 | El autor se examina a sí mismo | En parte | Código congelado, una sola ejecución, fallos publicados. Falta alguien ajeno |
| 10 | SeeHere y AD4Edu hacen parte | No | [Ventaja](COMPETITIVE_ADVANTAGE.md) sin decir "los primeros" |

## Antes y después

| Métrica | Versión 2 | Versión 3 | Cómo se midió | Límite |
| --- | ---: | ---: | --- | --- |
| **Clases reales: frases sin aviso listas para publicar** | 42 de 55 | **9 de 35** | A ciegas, mira un asistente | Otras clases y criterio más duro: no se restan |
| Clases reales: frases sin aviso con algo falso | 6 de 55 | 1 de 35 | Ídem | Ídem |
| Fórmulas dibujadas, bien sin ayuda | 0 de 10 | 9 de 10 | Automática | No a ciegas |
| Datos dibujados en frases sin aviso | 329 de 448 | 342 de 448 | Automática | La segunda, no a ciegas |
| Datos alterados detectados | 1.268 de 1.270 | 1.268 de 1.270 | Automática | Sintético |
| Avisos en frases ciertas | 239 de 690 | 189 de 690 | Automática | Sintético |
| Aprobaciones que sobreviven a un cambio | Sí, error | No | Automática | – |
| Navegadores probados | 1 | 3 | Automática | Ningún Safari |
| Pruebas unitarias / de navegador | 305 / 15 | 409 / 20 | – | – |
| Tiempo docente | Sin medir | **Sin medir** | – | Hacen falta docentes |
| Personas ciegas | 0 | **0** | – | – |

Todo el detalle: [V3_BENCHMARK](V3_BENCHMARK.md).

## Nota

Escala oficial, de 1 a 4. Una prueba automática no da puntos de validación humana, ni un asistente da puntos de equipo.

| Criterio | Antes | Ahora | Por qué |
| --- | ---: | ---: | --- |
| A. Alineamiento con la UOC | 3 | 3 | El 4 exige un vínculo real con la UOC |
| B. Innovación | 3 | 3 | Fórmulas y aprobación ligada a la prueba suman; el resultado en clases reales resta. Puede quedar en 2 |
| C. Viabilidad | 2 | 2 | Moodle ayuda; sigue sin clientes ni usuarios |
| D. Equipo | 1 | 1 | Una persona |
| **Media** | **2,25** | **2,25** | |

| Si antes del 7 de febrero… | Media |
| --- | ---: |
| 10 conversaciones documentadas (C = 3) | 2,50 |
| Además, un socio con horas reales (D = 3) | 3,00 |
| Además, un TFG o grupo de la UOC (A = 4) | 3,25 |

## Veredicto: GO CONDICIONADO

Presentarse, **si antes del 7 de febrero hay al menos dos personas ciegas que lo hayan usado y un socio de negocio**. Sin eso, la tecnología no cambia la nota y lo probable es quedar fuera.
