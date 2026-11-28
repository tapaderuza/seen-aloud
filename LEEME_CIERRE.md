# Seen Aloud: cierre del hackathon (lunes 30, antes de las 23:00 de Madrid)

## Qué ha cambiado en el código (ya está en esta carpeta, sin commit)
1. `src/media/scenes.ts` y `src/app/pipeline.ts`: el fotograma clave de cada escena pasa al momento más novedoso de esa escena.
   Arregla la última línea vacía del vídeo de ejemplo: la escena 0:35–0:45 enseñaba el mismo dibujo que la anterior en el segundo 36
   y nunca se describía "System RAM ≠ GPU VRAM" (ahora el fotograma es el del segundo 42).
2. `tests/media.test.ts`: 4 tests nuevos para eso.
3. `index.html`: el botón de la ejecución grabada con Gemini Nano 4 pasa a ser principal: "No Gemini Nano here? Hear a real Gemini Nano 4 run (recorded)".

## Comandos (PowerShell, en D:\seen-aloud), unos 3 minutos
```
npm test
npm run build
firebase deploy --only hosting
git add -A src tests index.html
git commit -m "Key frame at the most novel moment of each scene; recorded Gemini Nano 4 run as a primary action"
git push
```
Si `npm test` falla, no despliegues: descarta los cambios con `git checkout -- src tests index.html` y la versión actual sigue valiendo.

## Devpost (Edit project) — cambios de texto, 5 minutos
- Primera línea de "What it does": pega el bloque de DEVPOST_ARRIBA.md.
- Cambia "138 automated tests" por el número que diga `npm test`.
- Testing instructions, primera línea: "No Gemini Nano in your Chrome? Press **No Gemini Nano here? Hear a real Gemini Nano 4 run (recorded)**, then try **Cloud** mode on the same sample for a live run."

## Vídeo
No da tiempo a rehacerlo con garantías. El actual cumple las reglas (2:17, público, inglés). Lo que el texto de Devpost corrige: el número de tests y que Hybrid ahora enmascara el texto de pantalla.
