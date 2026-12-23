# Verificación de datos

La app no publica una frase porque suene bien. Compara lo que dice con lo que se ha leído en la pantalla, y una persona la aprueba. Código: `src/edu/claims.ts`, `src/edu/order.ts`, `src/edu/verify.ts`, `src/edu/gap.ts`.

**Desde la versión 5 también se comprueban las palabras**, no solo las cifras: [V5_AUDIT](V5_AUDIT.md).

## Los dos errores de la auditoría

| Error | Antes | Ahora |
| --- | --- | --- |
| **Valores cambiados de sitio.** En pantalla «Antes 62 %, Después 91 %»; la frase dice «Antes 91 %, Después 62 %» | Pasaba: las dos cifras existen | «Antes: 91 %» no es lo que hay en pantalla: ahí pone 62 % |
| **Cifra ambigua.** 1.234 puede ser mil doscientos treinta y cuatro o uno coma dos | Se elegía una lectura | Se avisa y decide una persona |

## Qué se comprueba

| Comprobación | Ejemplo de frase que se detiene |
| --- | --- |
| La cifra existe o sale de un cálculo exacto | «Llega al 95 %», si pone 91 % |
| Es de esa etiqueta, serie y columna | «Norte vende 296 por internet», si 296 son las de tienda |
| La unidad | «62 kg», si pone 62 % |
| Sube, baja, el mayor, el menor, la diferencia | «Baja del 62 al 91» |
| El signo | «12 grados», si pone −12 |
| La condición de un programa | «i mayor que 8», si pone `i < 8` |
| El antes y el después de un cambio | «Pasa de 8 a 5», si pasó de 5 a 8 |
| El orden de los pasos de un diagrama con flechas leídas | «Primero condensación, luego evaporación» |
| Lo que el profesor ya ha dicho, y si dijo lo contrario | «Las ventas suben» no cuenta como «las ventas bajan» |

Las cuentas las hace el código, nunca un modelo. La app da motivos, no un porcentaje de confianza.

## Medición

`benchmark/v2/tamper.mjs` toma cada gráfico, tabla, diagrama y programa del examen, escribe frases verdaderas y falsas con cuatro redacciones distintas y anota cuáles avisan. Son frases de plantilla sobre imágenes sintéticas, no de docentes reales.

| Frases | Desarrollo | Validación |
| --- | ---: | ---: |
| Valores cambiados de sitio, o pasos cambiados | 256/256 | 238/238 |
| Un dígito o un signo cambiado | 251/251 | 233/234 |
| Comparación, cambio o pasos al revés | 61/61 | 52/52 |
| **Falsas detectadas** | **568/568** | **523/524** |
| Verdaderas que avisan sin necesidad | 20/309 (6 %) | 45/284 (16 %) |

- La que se escapó decía que una condición cambiaba y repetía la misma. Se corrigió después de medir.
- Las falsas alarmas vienen de escenas que ya estaban detenidas porque no se leyó algún valor.
- **Examen final, a ciegas** (132 momentos, código `65cbf91`): 1268 de 1270 falsas detectadas (564/564 dígitos, 576/576 cambios de sitio, 128/130 comparaciones al revés) y 32/32 órdenes de pasos. Avisa sin necesidad en 239 de 690 verdaderas (31–38 %). Es más que en desarrollo.
- En el conjunto difícil (imágenes borrosas, tapadas, engañosas), con una versión anterior de la regla: 778/788 cambios de sitio, 788/788 dígitos y 155/171 comparaciones al revés.

## Lo que no puede hacer

- **Si la lectura es errónea, la verificación se apoya en un error.** Por eso las lecturas dudosas también se detienen.
- De una frase sin datos solo sabe si sus palabras están en pantalla y si dicen lo mismo. No razona.
- No entiende cualquier redacción. Si no sabe de qué es una cifra, lo dice y pide aclararlo.
- El orden de los pasos solo se comprueba cuando las flechas son rectas y forman un único camino.
- Una persona puede aprobar una frase con avisos. Queda anotado.

## Repetir

```
npm run build:bench
python3 benchmark/v2/make.py validation /tmp/v2
node benchmark/v2/run.mjs /tmp/v2 /tmp/v2.json
node benchmark/v2/tamper.mjs /tmp/v2 /tmp/v2.json
```
