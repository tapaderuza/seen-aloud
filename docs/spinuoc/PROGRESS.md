# Progreso

Última actualización: 22/12/2026. Rama `feature/spinuoc-2027`. Versión del hackathon: etiqueta `hackathon-firebase-2026`. **Nada desplegado, enviado ni contactado.**

## Versión 2: estado

| Trabajo | Estado | Dónde |
| --- | --- | --- |
| Dos errores de la auditoría externa | Corregidos y con pruebas | [FACT_VERIFICATION](FACT_VERIFICATION.md) |
| Modelos y lector nuevo | Hecho | [MODEL_COMPARISON](MODEL_COMPARISON.md) |
| Arquitectura, transcripción y segunda lectura | Hecho; lo segundo, opcional | [TECHNICAL_V2](TECHNICAL_V2.md) |
| Evaluación sintética, real y adversarial | Hecha; **sin referencia humana** | [REAL_WORLD_BENCHMARK_V2](REAL_WORLD_BENCHMARK_V2.md) |
| Moodle | 9 de 9 pasos en local | [MOODLE_VALIDATION](MOODLE_VALIDATION.md) |
| Accesibilidad | Automática y simulada; **manual pendiente** | [ACCESSIBILITY_V2](ACCESSIBILITY_V2.md) |
| Trabajo docente | Herramienta y estudio listos; **sin docentes** | [TEACHER_TIME_STUDY](TEACHER_TIME_STUDY.md) |
| Competencia y demostración | Hecho | [COMPETITIVE_ADVANTAGE](COMPETITIVE_ADVANTAGE.md), [DEMO_V2](DEMO_V2.md) |
| Auditoría final | **GO CONDICIONADO** | [16](16_JURY_SIMULATION.md) |

## Pruebas

| | Hackathon | Primera ronda | Versión 2 |
| --- | ---: | ---: | ---: |
| Unitarias y de integración | 144 | 196 | 305 |
| De navegador | 0 | 13 | 15, con axe en 17 estados |

No ejecutado: equipo de referencia con Windows, WebGPU, NVDA, JAWS, VoiceOver, teléfonos, Gemini real, otros campus (Canvas), versión del hackathon en el examen.

Commits: examen a ciegas `65cbf91`; muestras reales 5 y 6, `1c1f0ab` y `faf6c00`. Gasto: 0 €.

## Pendiente, solo lo puede hacer el fundador

| Fecha | Acción |
| --- | --- |
| Ya | Decidir el nombre y mirar TMview, OEPM y dominios |
| Ya | Escribir a hubbik@uoc.edu: ¿cumple el requisito de IA esencial? ¿Hace falta aprobación ética para las entrevistas? |
| Antes del 17/01 | Buscar socio de negocio; decidir horas; **inscribirse** |
| Antes del 17/01 | Pasar el protocolo con NVDA, JAWS y VoiceOver, y con dos personas ciegas |
| 18/01–07/02 | 10 conversaciones; grabar el vídeo de 90 s; entregar canvas y resumen en las plantillas de la UOC |
| Febrero | Conseguir dos clases reales con permiso; valorar el TFG |
| Cuando decida | Autorizar la publicación de la versión nueva |

## Decisiones

- La cifra buena es la primera ejecución a ciegas, no la posterior a los arreglos.
- Nada se publica sin que una persona lo apruebe: con clases reales, frases sin avisos resultaron falsas.
- Sin catalán hasta que alguien que lo hable revise reglas y voz.
- Sin porcentajes de confianza.
- El modelo generativo nunca publica solo.

## Para continuar en otra sesión

1. Leer este fichero, [TECHNICAL_V2](TECHNICAL_V2.md) y la [auditoría](16_JURY_SIMULATION.md).
2. `npm ci && npm test && npm run build && npm run test:e2e`.
3. Siguiente trabajo técnico, por orden:
   1. Un examen nuevo con clases que nadie haya visto, juzgado por una persona ajena. Quedan 15 vídeos reservados de la UOC sin abrir (se eligieron por identificador; ver [PROTOCOL](../../benchmark/real/PROTOCOL.md)).
   2. Diagramas mezclados con fotos y símbolos matemáticos perdidos (muestra 6).
   3. Medir la tasa de error de la transcripción.
   4. Descripción de fotografías con un modelo local, siempre como borrador.
