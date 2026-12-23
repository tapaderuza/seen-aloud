# Accesibilidad, versión 2

22/12/2026. Meta: WCAG 2.2 AA. **No se declara conformidad.** Ninguna persona ciega o con baja visión ha usado la app.

| Tipo de prueba | Hecha | Qué demuestra |
| --- | --- | --- |
| **Inspección automática** | Sí: axe-core 4.14.1 en 29 estados (versión 3), 0 infracciones | Que no hay los fallos que una regla puede ver |
| **Simulación técnica** | Sí: teclado, zoom y el lector Orca 46.1 manejado por un programa | Qué texto recibe un lector de pantalla y en qué orden |
| **Prueba manual con lector** | **No** | – |
| **Evaluación con personas ciegas** | **No** | – |

## Lista

| Punto | Resultado | Tipo |
| --- | --- | --- |
| Teclado | Los tres recorridos se completan sin ratón | Simulación |
| Orden de lectura | Corregido: la respuesta de la demo se leía después de un aviso ajeno | Simulación |
| Foco tras un proceso | Va a los resultados, al campo que falta o al título nuevo | Simulación |
| Errores | Se anuncian una vez y enteros. Antes, a trozos y al revés | Simulación |
| Progreso | Se anuncia por fases, sin repetir | Simulación |
| Lector y narración a la vez | En modo texto, el lector recibe la descripción y la voz de la app calla | Simulación |
| Interrupciones | "Pausar" y "Repetir" funcionan. **Cuánto espera el vídeo es una estimación** | Simulación |
| Velocidad, volumen, pausa | Con nombre y valor | Simulación |
| Contraste | Sin infracciones en claro y oscuro | Automática |
| Zoom 400 % y espaciado de texto | Sin desplazamiento lateral | Automática |
| Movimiento reducido | Solo hay cambios suaves de color, y se quitan con esa preferencia | Inspección del código |
| Móvil | A 320 px cabe. **Sin probar en un teléfono ni con TalkBack o VoiceOver** | Automática |

## Fallos encontrados con Orca y corregidos

1. Un aviso que no venía a cuento se leía antes que la respuesta.
2. Las advertencias se leían en desorden, partidas y dos veces.
3. Al cambiar de página no se anunciaba el título.
4. Las teclas K y D no llegan a la app en modo navegación del lector. No es un error, pero la ayuda no lo decía. Ahora lo dice.

## Limitaciones conocidas

- Orca es de Linux. La mayoría usa NVDA, JAWS o VoiceOver, que se comportan de otra forma.
- Nadie ha **oído** esas sesiones: se registró el texto enviado a la voz.
- El reproductor no muestra los subtítulos del vídeo sobre la imagen.
- El vídeo exportado no se ha probado con un reproductor de campus distinto del de Moodle.

## Repetir

```
npm run build && npm run test:e2e
bash e2e/orca/run.sh <ruta de chrome>
```

Registro de Orca: [orca.txt](../../e2e/results/orca.txt). Protocolo para personas: [ACCESSIBILITY](../ACCESSIBILITY.md) y [08](08_VALIDATION_PROTOCOL.md).
