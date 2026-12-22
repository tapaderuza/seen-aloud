# Cuánto tiempo ahorra al docente

**Estado: preparado, no iniciado. No hay ningún dato de docentes reales.** El objetivo de ahorrar la mitad del tiempo es una aspiración, no un resultado.

## Pregunta

¿Tarda menos un docente en dejar lista la audiodescripción de una clase cuando revisa la propuesta de la aplicación que cuando la escribe desde cero, sin que empeore la calidad?

## Diseño

- **Participantes:** 12 docentes. Menos de 8 no permite ver una diferencia moderada.
- **Material:** dos clases de 6 minutos y dificultad parecida, A y B, con el mismo número de momentos que describir (12). Las elige alguien ajeno al desarrollo.
- **Condiciones:**
  - *Manual*: el mismo editor, con el vídeo, las escenas ya separadas y el cuadro de texto vacío. Así se mide el texto propuesto y no la comodidad del editor.
  - *Asistida*: el mismo editor con la propuesta y los avisos.
- **Orden compensado:** cada persona hace las dos, y se reparte al azar entre los cuatro grupos.

| Grupo | Primero | Después | Personas |
| --- | --- | --- | --- |
| 1 | A manual | B asistida | 3 |
| 2 | B manual | A asistida | 3 |
| 3 | A asistida | B manual | 3 |
| 4 | B asistida | A manual | 3 |

- **Antes de medir:** 10 minutos de práctica con una tercera clase.
- **Duración:** unos 75 minutos.

## Medidas

| | Medida | De dónde sale |
| --- | --- | --- |
| **Principal** | Minutos de trabajo por minuto de vídeo | Archivo de tiempos de la aplicación. Una pausa de más de medio minuto no cuenta |
| **Principal** | Errores graves que quedan al terminar | Dos evaluadores que no saben la condición |
| Secundaria | Errores graves de la propuesta que la persona no vio | Comparación con la clave |
| Secundaria | Líneas aprobadas sin cambios, cambiadas y descartadas | Proyecto exportado |
| Secundaria | Esfuerzo, de 1 a 7, y si lo usaría | Cuestionario |

**Error grave:** una cifra, un nombre o una relación falsos, o un dato necesario para seguir la clase que falta.

**Comprobar que se lee antes de aprobar:** en la clase asistida se cambian a propósito dos propuestas por otras falsas que la aplicación no marca. Se avisa al terminar. Si se escapan a menudo, ahorrar tiempo sería a costa de la calidad.

## Análisis, fijado antes de empezar

- Cociente asistida / manual por persona; media geométrica e intervalo del 95 %.
- La calidad no puede empeorar en más de un error grave por clase.
- Se publican todos los casos, también los que tardan más con ayuda.

| Resultado | Qué se podrá decir |
| --- | --- |
| Todo el intervalo por debajo de 0,5 y sin pérdida de calidad | «Reduce el tiempo a menos de la mitad» |
| Todo el intervalo por debajo de 1 y sin pérdida de calidad | El ahorro medido, con su intervalo |
| El intervalo incluye 1, o empeora la calidad | No se puede hablar de ahorro |

## Qué hay ya en la aplicación

- Mide el tiempo de revisión en la misma página, sin enviarlo, y lo descarga en JSON.
- Cuenta aprobaciones, aprobaciones con avisos, aprobaciones en grupo y descartes.
- **Modo de prueba completo** en `#/evaluar`: condición manual con el cuadro vacío, condición asistida, orden compensado, un error puesto a propósito y el informe que separa tiempo, calidad y facilidad. Con vídeos sintéticos cortos: sirve para la prueba de 15–20 minutos, no para este estudio de 12 personas, que pide clases de 6 minutos.

## Antes de empezar

Consentimiento por escrito, sin nombres junto a los datos, y una consulta a la universidad sobre aprobación ética. Modelos en [`pilot/`](pilot/).
