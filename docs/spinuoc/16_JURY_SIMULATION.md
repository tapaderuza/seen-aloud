# Auditoría final: por qué este proyecto no debería ganar

22/12/2026. Lecturas escritas por el mismo equipo que hizo el proyecto, para encontrar fallos. **No son opiniones de personas reales.**

## Siete miradas en contra

| Quién | Lo que diría |
| --- | --- |
| Investigación que conoce AD4Edu | "Ellos tienen norma, modelo y evaluadores ciegos. Vosotros, reglas y un lector ajeno. ¿Dónde está la comparación?" |
| Accesibilidad universitaria | "De cada cuatro frases sin aviso, una está mal en clases reales. Tengo que revisarlo todo igual." |
| Estudiante ciego exigente | "Leer la diapositiva entera no es describir. Las fotos y las fórmulas siguen sin existir para mí." |
| Docente sin tiempo | "Dos de cada tres momentos me piden trabajo. Y no me decís cuánto tardaré." |
| Inversión | "Una persona, ningún cliente, código abierto y un nombre ocupado." |
| Ingeniería que busca trampas | "El que programa dibuja el examen y lo corrige. Las muestras reales repiten clases." |
| Jurado con cien candidaturas | "La demostración se entiende. ¿A quién ha ayudado ya?" |

## Los diez argumentos más fuertes

| | Argumento | ¿Tiene solución técnica? | Qué se ha hecho |
| --- | --- | --- | --- |
| 1 | Ninguna persona ciega lo ha usado | No | Protocolo listo |
| 2 | Una sola persona | No | Plan de equipo |
| 3 | Ningún cliente ni carta de interés | No | Guías de entrevista |
| 4 | En clases reales, 13 de 55 frases sin aviso están mal | En parte | Era 5 de 8. Nada sale sin aprobar |
| 5 | Resuelve solo 23 % de los momentos reales | En parte | Era 6 % en las mismas clases. Falta un modelo visual mejor |
| 6 | No se sabe si ahorra tiempo | No sin docentes | La app mide el tiempo; estudio preparado |
| 7 | Sin subtítulos no sabía qué faltaba | **Sí** | Transcripción opcional en el mismo ordenador |
| 8 | Alarga la clase sin avisar | **Sí** | La revisión dice cuánto se alarga |
| 9 | El autor se examina a sí mismo | En parte | Código congelado, una sola ejecución, fallos publicados. Falta alguien ajeno |
| 10 | SeeHere y AD4Edu hacen parte | No | [Ventaja](COMPETITIVE_ADVANTAGE.md) sin decir "los primeros" |

## Antes y después

| Métrica | Antes | Ahora | Diferencia | Cómo se midió | Prueba | Límite |
| --- | ---: | ---: | ---: | --- | --- | --- |
| Datos en frases sin aviso | 26 % | 73 % | +47 puntos | 132 momentos, a ciegas, mismo examen | Automática | Sintético |
| Frases sin aviso ciertas | 74 % | 98 % | +24 | Ídem | Automática | Sintético |
| Momentos reales bien sin ayuda | 6 % (3/48) | 23 % (42/180) | +17 | AD4Edu, mismas 17 clases | Asistente que mira | Momentos distintos |
| Frases reales sin aviso, mal | 5 de 8 | 13 de 55 | −39 | Ídem | Asistente que mira | Pocas frases |
| Cifras leídas en diapositivas | 74 % | 97 % | +23 | 143 diapositivas de la UOC | Automática | Desarrollo; a ciegas, 93 % en otras 400 |
| Valores cambiados de sitio detectados | Pasaban sin aviso | 576/576 | – | Frases alteradas | Automática | Sintético |
| Moodle | Sin probar | 9 de 9 pasos | – | Moodle 5.1 local | Automática | No es un campus |
| Pruebas unitarias / de navegador | 196 / 13 | 305 / 15 | +109 / +2 | – | Automática | – |
| Tiempo docente | Sin medir | **Sin medir** | – | – | – | Hacen falta docentes |
| Personas ciegas | 0 | **0** | 0 | – | – | – |

"Antes" es la versión `3f9f8b4`, salvo en las clases reales, donde es la primera muestra (`8fa48a6`).

## Nota

Escala oficial, de 1 a 4. Una prueba automática no da puntos de validación humana, ni un asistente da puntos de equipo.

| Criterio | Antes | Ahora | Por qué |
| --- | ---: | ---: | --- |
| A. Alineamiento con la UOC | 3 | 3 | El 4 exige un vínculo real con la UOC |
| B. Innovación | 3 | 3 | Más sólida: menos riesgo de bajar a 2. No sube |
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
