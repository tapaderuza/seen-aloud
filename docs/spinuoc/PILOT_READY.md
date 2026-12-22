# ¿Está listo para enseñarlo y probarlo?

| Para | Listo | Falta |
| --- | :-: | --- |
| Enseñarlo mañana a un docente, en tu portátil | **Sí** | `npm run demo` y abrir la dirección que sale |
| Mandar un enlace | **Casi** | Publicar el canal de vista previa: lo decide el fundador |
| Prueba de uso con 2 personas ciegas | **La herramienta, sí** | Respuesta de la UOC sobre la ética; una pasada tuya con NVDA |
| Estudio de comprensión | No | Comité de ética, vídeos con permiso, 10–20 personas |
| Uso real sin acompañamiento | **No** | Con clases reales hay que revisarlo casi todo |

## Enseñarlo

```
npm ci
npm run demo                      # abre http://localhost:4180
npm run demo -- --channel piloto  # solo comprueba y escribe la orden de publicar
```

La página de inicio tiene cuatro entradas: ver ejemplos, analizar un vídeo, evaluar y saber cómo funciona.

| Quién | Qué enseñar | Tiempo |
| --- | --- | ---: |
| Docente | Un ejemplo, primero sin descripción; después, «probar la corrección» | 5 min |
| Persona ciega | Mandarle el enlace y callar | 15 min |
| Jurado o institución | El ejemplo del gráfico y sus pruebas | 2 min |

Comprobado en este entorno: Chromium, Firefox 162 y el motor de Safari en Linux (WebKitGTK), que no es Safari. Ver los ejemplos descarga menos de 1 MB. Analizar el primer vídeo, 46 MB, y otros 41 MB si hay fórmulas.

**Canal de vista previa:** la orden de publicación solo se ejecuta con `--publish --project <id>` y se niega a tocar la dirección actual. Antes de compartir el enlace con mucha gente, mirar en la consola de Firebase el límite diario de descarga del plan: con 46 MB por persona se agota pronto. Para ver ejemplos y hacer la evaluación no hace falta esa descarga.

## Modo de evaluación con participantes

`#/evaluar`. Lo que hace:

- Dos vídeos sintéticos de dificultad parecida, uno con descripción y otro sin ella. Quien dirige elige en el enlace una de las cuatro combinaciones; si no la pone, sale al azar.
- Consentimiento, práctica, preguntas sobre lo que se vio y sobre lo que se dijo, esfuerzo, utilidad y comentarios libres.
- Código al azar. No pide nombre, edad, diagnóstico ni centro.
- Guarda en el navegador. La persona descarga su CSV o JSON y decide si lo manda. Puede borrarlo todo en cualquier momento.
- Si el enlace no lleva responsable, contacto y fecha en que se revisó el consentimiento, la sesión queda marcada como **ensayo**.

Los datos **no** son anónimos en sentido estricto: un comentario libre puede identificar a quien lo escribe. Leerlos antes de compartirlos.

## Modo de tiempo docente

`#/evaluar`, opción de docentes. Compara describir desde cero con revisar la propuesta. Mide tiempo total y activo, cambios y errores encontrados, y pregunta por la calidad, la satisfacción y si lo volvería a usar. El informe separa **tiempo, calidad y facilidad**: ir más rápido no cuenta como éxito si quedan errores.

## Ética y datos

| | |
| --- | --- |
| Quién decide | [Comité de Ética de la Investigación de la UOC](https://www.uoc.edu/es/investigacion/apoyo/comite-etica), comite_etica@uoc.edu. Evalúa la investigación con personas y datos personales, también en trabajos finales |
| Plazo | Entre 1 y 3 meses; primera respuesta en menos de uno; se reúne cada mes |
| Qué pide | Protocolo ético y de protección de datos, cuestionario, hoja de información y consentimiento en su plantilla |
| Quién lo presenta | El formulario está en la intranet del personal: hace falta alguien de la UOC |
| Una prueba de uso para mejorar el producto, sin datos personales ni publicación | **No sabemos si la exige.** Está preguntado en el borrador a Hubbik. Hasta tener respuesta, no se recluta |

**No se empieza si** falta cualquiera de estas: respuesta escrita sobre la ética; responsable y contacto reales en la hoja; pasada con NVDA del fundador; plan para borrar los correos de quien se apunte; alguien disponible durante la sesión.

**Se para si** la persona lo pide, si una descripción falsa la confunde en algo que importa, o si no puede manejar la página sin ayuda.

**Retirarse:** en la pantalla, el botón borra todo. Si ya envió su fichero, basta con que diga su código: se borra y se le confirma.
