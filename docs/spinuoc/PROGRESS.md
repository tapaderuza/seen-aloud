# Progreso

Última actualización: 23/12/2026. Rama `feature/spinuoc-2027`. Versión del hackathon: etiqueta `hackathon-firebase-2026`. **Nada desplegado, enviado, contactado ni inscrito.**

## Dónde estamos

- **Versión 3 terminada.** Qué se hizo y qué quedó bloqueado: [V3_PROGRESS](V3_PROGRESS.md). Cifras: [V3_BENCHMARK](V3_BENCHMARK.md).
- **Nuevo: se compara cada cifra de la voz con la suya en pantalla.** De los 46 intercambios de la auditoría externa se callaba en los 46; ahora avisa en todos. También cambia la puntuación del estudio docente. [V6](V6_STATUS.md).
- **Se comprueban las palabras de cada frase, no solo sus cifras.** De 54 frases falsas selladas detecta 54; antes, 4. [V5](V5_AUDIT.md).
- **PDF de las diapositivas (opcional, en pruebas) y datos que el docente no dice.** Examen a ciegas y cifras: [V4](V4_SLIDES_AND_OMISSIONS.md).
- **En clases reales reservadas, solo 9 de 35 frases sin aviso se podían publicar tal cual.** Es la cifra que cuenta.
- **Ninguna persona ciega ni ningún docente lo ha probado.**
- Veredicto: **GO CONDICIONADO** ([16](16_JURY_SIMULATION.md)).

## Pruebas

| | Hackathon | Primera ronda | Versión 2 | Versión 3 | Versión 4 | Versión 5 | Versión 6 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Unitarias y de integración | 144 | 196 | 305 | 409 | 455 | 470 | 671 |
| De navegador | 0 | 13 | 15 | 20 | 21 | 21 | 24 |
| Estados revisados con axe | 0 | – | 17 | 29 | 31 | 31 | 35 |

No ejecutado: equipo de referencia con Windows, WebGPU, NVDA, JAWS, VoiceOver, teléfonos, Gemini real, otros campus (Canvas). Moodle se probó en la versión 2 y no se ha repetido.

Gasto: 0 €.

## Pendiente, solo lo puede hacer el fundador

| Fecha | Acción |
| --- | --- |
| Ya | Escribir a la posible persona de negocio y a Hubbik |
| Ya | Mirar Narraula en TMview, OEPM y dominios.es |
| 8 de enero | Primeros correos a docentes |
| **15 de enero** | **Inscribirse** (cierra el 17) |
| Antes del 31 de enero | Dos sesiones con personas ciegas, si la UOC aclara los pasos; una prueba docente |
| 18/01–07/02 | Grabar el vídeo; pasar canvas y resumen a las plantillas |
| Cuando decida | Autorizar la vista previa en internet |

Semana a semana: [ACTION_PLAN](ACTION_PLAN.md).

## Decisiones

- La cifra buena es la primera ejecución a ciegas, no la posterior a los arreglos.
- Nada se publica sin que una persona lo apruebe, y la aprobación caduca si cambia su prueba.
- No se recomienda para grabaciones de programas en uso.
- Sin catalán hasta que alguien que lo hable revise reglas y voz.
- Sin porcentajes de confianza. El modelo generativo nunca publica solo.
- Los borradores de correo y el seguimiento están fuera del repositorio.

## Para continuar en otra sesión

1. Leer este fichero, [V6](V6_STATUS.md), [V5](V5_AUDIT.md), [V4](V4_SLIDES_AND_OMISSIONS.md), [V3_PROGRESS](V3_PROGRESS.md) y [V3_BENCHMARK](V3_BENCHMARK.md).
2. `npm ci && npm test && npm run build && npm run test:e2e`.
3. Son dos comprobaciones distintas, y pasar una no demuestra la otra:
   - **Entrada:** ¿se pierde un dato al comparar la voz con la pantalla? Aquí están los 46 casos externos, que entran como subtítulos y recorren `buildScenes`, `compareWithSpeech` y `buildCues`. `node --experimental-transform-types benchmark/voice/audit_seen_aloud_v6.mjs`, con Node 24.
   - **Salida:** ¿es cierta la frase ya escrita? `node benchmark/audit/run.mjs benchmark/audit/sealed.json`. Los 46 no van aquí: que salga 54 de 54 no dice nada de ellos.
4. Seguir por «Siguiente trabajo técnico» de V3_PROGRESS.
