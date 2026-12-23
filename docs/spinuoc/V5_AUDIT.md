# Versión 5: frases falsas que no se detectaban

23/12/2026. Código: `src/edu/wording.ts` y `src/edu/whole.ts`. Pruebas y conjuntos: `benchmark/audit/`.

> **Esta no es la auditoría externa.** El encargo citaba 46 casos y un código que no llegaron a esta sesión. Los casos de aquí los escribió el mismo asistente que hizo el arreglo. Hay que repetir la medición con los 46 originales.

## El fallo

La app comprobaba las cifras de una frase, no sus palabras. Con «El cifrado MD5 no es seguro» en pantalla, «El cifrado MD5 es seguro» pasaba sin aviso. Tampoco entendía cifras escritas con letras.

## Resultados

Frases falsas detectadas:

| Conjunto | Motor anterior | Primera pasada | Ahora |
| --- | ---: | ---: | ---: |
| Desarrollo | 7 de 53 | – | 53 de 53 |
| **Sellado antes del arreglo** | 4 de 54 | **54 de 54** | 54 de 54 |
| **Segundo ataque, contra los puntos débiles** | 10 de 39 | **34 de 39** | 39 de 39 |
| Diapositivas reales de la UOC, alteradas por regla (7 vídeos reservados) | 0 de 60 | **59 de 60** | 59 de 60 |

Frases ciertas que avisan sin necesidad:

| Conjunto | Motor anterior | Primera pasada | Ahora |
| --- | ---: | ---: | ---: |
| Desarrollo | 4 de 47 | – | 0 de 47 |
| Sellado | 1 de 42 | 3 de 42 | 0 de 42 |
| Segundo ataque | 1 de 22 | 4 de 22 | 3 de 22 |
| Diapositivas reales, casi literales | 0 de 104 | 0 de 104 | 0 de 104 |
| **Dichas con otras palabras** (desarrollo) | 3 de 26 | – | **10 de 26** |

La cifra buena es la primera pasada; la columna «Ahora» incluye arreglos hechos tras ver los fallos. Detalle: [FIRST_RUN.txt](../../benchmark/audit/FIRST_RUN.txt).

## Qué se detecta ahora

| Cambio | En pantalla | Frase que se detiene |
| --- | --- | --- |
| Negación | MD5 no es seguro | MD5 es seguro |
| Contrario | La hipótesis se rechaza | La hipótesis se acepta |
| Quién hace qué | El cliente envía la petición al servidor | El servidor envía la petición al cliente |
| Causa y efecto | El calentamiento provoca el deshielo | El deshielo provoca el calentamiento |
| Definición de otro | RAM: volátil. ROM: permanente | La ROM es volátil |
| Cuántos y cuánto obliga | Todos; debe; como máximo | Algunos; puede; como mínimo |
| Orden | Ayunar antes de la prueba | Ayunar después de la prueba |
| Condición o excepción quitada | No mover al herido salvo peligro | No mover al herido |
| Cifra con letras | 240 personas | Trescientas cuarenta personas |
| Gráfico entero | Baja un año | Sube todos los años |
| Palabra que no está | En el servidor | En el navegador |

El aviso enseña lo que pone en pantalla. Si solo hay una palabra desconocida, no acusa: dice que no la ha leído.

## Lo que cuesta y lo que falta

- **Quien escriba con sus propias palabras verá más avisos**: 10 de 26 frases ciertas. Casi todos dicen «No se ha leído en pantalla: …». La persona puede aprobar igual.
- Los conjuntos los escribió quien hizo el arreglo. «Sellado» significa que no se cambió ni se ejecutó antes, no que otra persona lo hiciera.
- En las diapositivas reales, 49 de las 60 alteraciones son una palabra cambiada por otra ajena, el caso más fácil.
- No razona. Una frase falsa hecha solo con palabras de la misma línea puede pasar.
- Las reglas son para castellano e inglés. El caso real que se escapa está en catalán.
- Si la lectura es errónea, la verificación se apoya en un error.

## Otros dos fallos encontrados

- Al oír «quince por ciento», la app contaba también un 100 como dicho. Podía callar un 100 de la pantalla.
- El primer arreglo detenía 8 líneas correctas de la propia app (fórmulas y programas). Lo cazó la batería sintética. Una prueba vigila ahora que toda palabra que la app escribe sea conocida.

## Sin regresiones

| Prueba | Resultado |
| --- | --- |
| Unitarias | 470 de 470 |
| Navegador (Chromium) | 21 de 21; axe, sin infracciones en 31 estados |
| Firefox y WebKitGTK | 5 de 5 en cada uno |
| 132 momentos sintéticos | 96 bien, 3 incompletos, 0 falsos; 342 de 448 datos. Igual que antes |
| Datos alterados | 1.269 de 1.270 detectados (antes 1.268); avisos en 190 de 690 frases ciertas (antes 189) |
| 890 líneas de la app en 21 vídeos reales, en sus distintos niveles | Ninguna de las elegidas que no tenía aviso pasa a tenerlo |

No se han repetido Orca ni Moodle.

## Repetir

```
node benchmark/audit/run.mjs benchmark/audit/sealed.json -v
node benchmark/audit/run.mjs <los 46 casos>.json -v
```

El formato es el de `dev.json`: lo que hay en pantalla, frases ciertas (`t`) y falsas (`f`).
