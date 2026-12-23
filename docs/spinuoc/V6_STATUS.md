# V6: la voz y la pantalla no coinciden

23/12/2026 · rama `feature/spinuoc-2027` · parte de `27fe561` · solo commits locales · 0 €.

**Veredicto: piloto supervisado.** El fallo de entrada está corregido en los casos probados. Queda por saber si sirve a una persona: ningún docente ni ninguna persona ciega lo ha usado. **La medición de eficacia sigue suspendida**: la puntuación automática del estudio aún puede equivocarse.

## Antes y después

Programa de auditoría externo, sin tocar ([copia](../../benchmark/voice/audit_seen_aloud_v6.mjs), sha256 `a488b4df…`), con Node 24.24.0. Salidas: [antes](../../benchmark/voice/before.json) y [después](../../benchmark/voice/after.json).

| Caso (dos clips) | `27fe561` | Ahora |
| --- | ---: | ---: |
| Código de salida | 1 | **0** |
| 46 intercambios de dos cifras que se callan sin avisar | 46 | **0** |
| 1.104 frases falsas de la matriz sin aviso | 1.104 | **0** |
| Datos falsos dados por dichos en esa matriz | en las 1.104 | **0** |
| 48 frases fieles: silencio y ningún aviso | 48 | 48 |
| Unidad que no corresponde o cifras de otra cosa, asociadas | sí | **0** |
| Estudio: todo borrado, errores «corregidos» | 2 de 2 | **0 de 2** |
| Estudio: 99 en vez del dato, y el orden bien | 2 de 2 | **1 de 2** |
| Estudio: dos pasos al revés, momentos completos | 5 de 5 | **4 de 5** |

Las 1.104 frases salen de **dos gráficos nuestros**. No son 1.104 clases, y no se extrapola a clases reales.

## Primera pasada, a ciegas

Casos escritos antes de probar el código, por el mismo autor. Se corrigió después, así que ya no son ciegos.

| Conjunto | `27fe561` | Primera pasada | Ahora |
| --- | ---: | ---: | ---: |
| Voz, 1.ª tanda, casos claros | 15 de 35 | **34 de 35** | 35 de 35 |
| Voz, 1.ª tanda, para una persona | 3 de 9 | **9 de 9** | 9 de 9 |
| Voz, 2.ª tanda, casos claros | – | **25 de 26** | 25 de 26 |
| Voz, 2.ª tanda, para una persona | – | **4 de 5** (un aviso de más) | 5 de 5 |
| Respuestas del estudio, 1.ª tanda | – | **24 de 32**; 3 contadas al revés | 29 de 32; 0 al revés |
| Respuestas del estudio, 2.ª tanda | – | **26 de 32**; 1 contada al revés | 29 de 32; 0 al revés |

Detalle: [voz](../../benchmark/voice/FIRST_PASS.txt) y [estudio](../../benchmark/study/FIRST_PASS.txt).

En voz real, de 140 datos que el docente no dice, ninguno se da por dicho. **De 73 que sí dice, reconoce 32**: el resto se repetiría. En 401 escenas grabadas no aparece ningún aviso nuevo. Eso indica pocas falsas alarmas; no demuestra que detecte un error real, porque no hay ninguno conocido.

## Qué cambia

- **Cada cifra de la voz se une a su nombre, su serie y su unidad.** Resultado posible: coincide, no lo dice, dice otra cosa, no queda claro o no se sabe. Sin transcripción, siempre «no se sabe».
- **El aviso da las dos lecturas y el segundo**: «En pantalla, Ducha 30 L. En la transcripción, Ducha 45 L». Hay uno por escena y un botón para ir a ese momento.
- **Una diferencia pendiente impide exportar** vídeo, paquete para el campus, voz, pista y guion. El proyecto editable sí se guarda. Vaciar el texto no quita el aviso.
- **Si cambia la voz, caducan solo las aprobaciones afectadas.** Los proyectos antiguos se vuelven a comprobar al abrirlos.
- **Estudio, puntuación 2.** Solo cuenta como corregido lo que da el dato bueno. Conservado, mal cambiado, omitido, pendiente y dudoso van aparte. Cobertura, corrección y tiempo, en tablas distintas. Las sesiones antiguas se leen, pero sus cifras van en columnas `v1_`. Los ensayos no cuentan y se descargan aparte.
- **Un fallo nuevo, visto al hacer la demostración:** el borde del cuadrito de color de una leyenda se leía como una letra («I Test») y la app no reconocía la serie. Corregido.

## Demostración de 90 segundos

`npm run demo` y abrir `http://localhost:4180/#/voz`. Todo se maneja con teclado.

| Segundo (orientativo) | Qué se hace | Qué se ve |
| ---: | --- | --- |
| 0 | Clase 1, reproducir unos segundos | «La voz ya lo dice todo»: no se añade nada |
| 20 | Clase 2, «Cambia de sitio dos cifras» | Aviso con los dos datos |
| 30 | «Ir a la revisión», «Ir al 0:09» | Imagen, cita y momento exacto |
| 45 | Pedir la pista WebVTT | No deja: falta decidir |
| 50 | Corregir el texto y aprobar | Ya se puede exportar |
| 60 | Clase 3, «Se deja una cifra» | La aprobación anterior ya no vale |
| 65 | Aprobar y escuchar | Se oye «Red: Prueba 84 %» |
| 85 | «Guardar, cerrar y volver a abrir» | La decisión sigue |

**Preparado antes:** vídeos y lectura de la imagen. **Calculado en directo:** comparación, avisos, aprobación y ficheros. Nada sale del ordenador. Se rehace con `scripts/voice/make.py` y `scripts/demo/analyze.mjs voice`.

## Comprobaciones

| Orden | Resultado |
| --- | --- |
| `npm ci` | Correcto; el fichero de versiones no cambia |
| `npm run typecheck`, `npm run build` | Correctos |
| `npm test` | 671 de 671 |
| `npm run test:e2e` (Chromium) | 24 de 24; axe, sin infracciones en 35 estados |
| `node e2e/browsers.mjs …` | Firefox 162, 5 de 5; WebKitGTK 2.52, 5 de 5 |
| `/opt/node24/bin/node --experimental-transform-types benchmark/voice/audit_seen_aloud_v6.mjs` | Código 0 |
| `node benchmark/voice/run.mjs [second.json]` | Tabla de arriba |
| `node benchmark/study/run.mjs [answers2.json]` | Tabla de arriba |

El programa de auditoría necesita Node 24. El proyecto se ha probado con Node 22.24; admite desde el 20, que no se ha vuelto a probar.

**Auditoría de salida de V5, aparte** (`node benchmark/audit/run.mjs benchmark/audit/<conjunto>.json`): 54 de 54 frases falsas detectadas y **10 de 26 paráfrasis ciertas con aviso innecesario**. Igual que antes, línea a línea. Las 132 diapositivas sintéticas tampoco cambian: 96 bien, 3 incompletas, 0 falsas, 26 retenidas.

## Límites y fallos que quedan

- Compara con la **transcripción**. Si está mal, el aviso puede ser falso; si omite la frase, no hay aviso.
- No lee barras bajo cero, y por eso falla el caso `s10`.
- «Con 45 litros, el inodoro es el que más gasta» queda como dudoso en el estudio: lo tiene que mirar una persona.
- Un gráfico de líneas o una tabla mal leídos no se pueden comparar con la voz.
- axe y Orca automático no sustituyen a nadie. **Sin probar por una persona con NVDA, JAWS ni VoiceOver.** Orca y Moodle no se han repetido en esta versión.
