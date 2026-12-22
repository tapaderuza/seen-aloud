# Protocolo de validación con estudiantes

**Estado: preparado, no iniciado. No se ha contactado con nadie.** Materiales en [`pilot/`](pilot/). Este es el **estudio formal**. La prueba de uso con dos personas, sin datos que identifiquen, está en [PILOT_READY](PILOT_READY.md) y [USER_RECRUITMENT](USER_RECRUITMENT.md).

## Pregunta

¿Entienden mejor una clase grabada las personas ciegas o con baja visión cuando la oyen con las descripciones de la aplicación, ya revisadas por un docente?

## Diseño

- **Participantes:** de 10 a 20 personas adultas, ciegas o con baja visión, que estudien o hayan estudiado después de secundaria y no usen la pantalla para seguir la clase.
- **Comparación con uno mismo:** cada persona sigue dos clases de 6 a 8 minutos y dificultad parecida, una con descripción y otra sin ella. Se reparte al azar qué clase lleva descripción y en qué orden (4 combinaciones).
- **Clases:** reales, de un docente que lo autorice, sobre temas que no exijan conocimientos previos. Si no hay a tiempo, sintéticas, y se dice.
- **Con baja visión:** no se tapa la pantalla. La aplicación solo pregunta si la imagen se ha visto o no, sin preguntar por qué, y se analiza aparte.
- **Duración:** unos 75 minutos, en remoto o presencial, con su propio lector de pantalla.
- **Compensación:** debería pagarse el tiempo, también si la persona lo deja a medias. **Hoy no hay presupuesto y no se promete:** depende de un premio o una ayuda.

## Medidas

| | Medida | Cómo |
| --- | --- | --- |
| **Principal** | Comprensión | 8 preguntas por clase: 5 sobre lo visual, 3 sobre lo dicho en voz alta (control) |
| Secundaria | Carga | Esfuerzo mental, de 1 a 7 |
| Secundaria | Autonomía | "¿Habrías necesitado ayuda de alguien?" |
| Secundaria | Preferencia y nivel de detalle elegido | Cuestionario |
| Seguridad | Descripciones que confundieron o eran falsas | Se anota cada una |
| Docente | Minutos de revisión por minuto de clase; líneas cambiadas | Cronómetro y proyecto exportado |

Las preguntas las escribe y las corrige alguien ajeno al desarrollo, sin saber qué clase llevaba descripción.

## Análisis, fijado antes de empezar

- Diferencia por persona en las 5 preguntas visuales; mediana, intervalo de confianza del 95 % por remuestreo y prueba de Wilcoxon.
- Con 10 a 20 personas es un estudio **exploratorio**: detecta efectos grandes, no demuestra eficacia general.
- Se publican todos los resultados, también si la descripción no ayuda o cansa.

## Criterios de decisión

| Resultado | Decisión |
| --- | --- |
| Mejora de 1,5 respuestas o más de 5 y ninguna descripción falsa grave | Seguir y preparar un estudio mayor |
| Mejora menor, o esfuerzo mental claramente mayor | Rediseñar niveles y colocación, y repetir |
| Sin mejora, o confusión frecuente | No vender como ayuda a la comprensión |

## Antes del 7 de febrero de 2027: validación rápida

La documentación de la fase 1 se entrega hasta ese día, y el criterio C no pasa de 2 sobre 4 sin validación con usuarios o clientes. El estudio de comprensión no cabe en ese plazo. Sí caben:

- **5 conversaciones con estudiantes ciegos o con baja visión** que prueben la demostración con su lector de pantalla, con la parte de estudiantes de la guía de entrevista.
- **3 conversaciones con docentes** que revisen una clase propia, y **2 con responsables** de accesibilidad de universidades.
- Se cuentan como lo que son: entrevistas y pruebas de uso, no eficacia. Voluntarias, sin grabar y sin guardar nombres ni datos de salud.
- Antes de la primera hace falta la respuesta por escrito de la UOC sobre la aprobación ética. La pregunta está redactada en [HUBBIK_EMAIL](HUBBIK_EMAIL.md), sin enviar.

## Calendario del estudio: 8 semanas

0. Aprobación del comité de ética: **entre 1 y 3 meses**, según [su página](https://www.uoc.edu/es/investigacion/apoyo/comite-etica). No cuenta en las ocho semanas.
1. Acuerdo con la universidad y vídeos con permiso (2–4 semanas).
2. Prueba previa con 2 personas para corregir el protocolo. No cuentan en el resultado.
3. Sesiones (2 semanas).
4. Corrección, análisis y devolución de resultados a los participantes (2 semanas).

## Ética y datos

- Hace falta el visto bueno de un comité de ética, como el de la UOC. **Sin él no se empieza.**
- La discapacidad visual es un dato de salud (artículo 9 del RGPD): la aplicación no la pregunta ni la guarda. Queda un código al azar, si la imagen se vio o no, y las respuestas. No se piden diagnóstico, porcentaje, edad ni número de afiliación. Aun así, haber participado en este estudio ya dice algo de la persona: por eso hacen falta consentimiento explícito y protocolo de datos.
- No se graba audio ni vídeo salvo permiso aparte. La lista que une nombre y código está separada y cifrada, y se borra al acabar.
- La hoja de consentimiento es un borrador: debe revisarla la persona delegada de protección de datos.

## Validación técnica, antes de las sesiones

El protocolo con NVDA, JAWS y VoiceOver de [../ACCESSIBILITY.md](../ACCESSIBILITY.md) debe estar pasado. No se hace perder el tiempo a nadie con una web que su lector no maneja.
