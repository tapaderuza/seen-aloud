# Guion de la demostración

Pantalla: **Demostración** (`#/demo`). Para enseñar solo un ejemplo, `#/ejemplos`. Para que lo pruebe otra persona, `#/evaluar`. No hace falta cuenta, clave ni instalación. La clase es ficticia; las descripciones guardadas son la salida real de la aplicación, sin corregir, y la página lo dice.

## Versión de 30 segundos

| s | Acción | Se dice |
| ---: | --- | --- |
| 0 | **Escuchar solo el sonido** | "¿Cuál es la diferencia entre los dos resultados?" |
| 12 | **No se puede saber** | "Exacto. Está en la pantalla y no se ha dicho." |
| 15 | **Escuchar con audiodescripción** | (silencio) |
| 28 | – | "Sesenta y dos, noventa y uno. Ahora sí." |

## Versión de 3 minutos

1. **Solo sonido.** El público contesta antes de ver nada: el gráfico no aparece hasta que se pulsa una respuesta.
2. **Con audiodescripción.** El vídeo se para mientras se dice la frase larga, y sigue.
3. **De dónde sale.** Lo que dice el profesor a un lado, lo que solo está en pantalla al otro. Señalar los recuadros sobre la imagen.
4. **Cambiar 91 por 95.** La línea queda retenida, con el motivo. Volver al original.
5. **Repetir el análisis ahora.** Unos 4 segundos, en ese ordenador, con el mismo resultado.
6. **Qué ha salido de este ordenador:** nada. Leer el panel.
7. **Profesor.** Abrir la clase en inglés (`public/demo/lecture-en.mp4` y `.vtt`). La tercera escena queda pendiente porque el lector no vio bien un código: se corrige y se exporta. Es el mejor momento para enseñar que sabe callarse.

## Antes de empezar

- [ ] Sin conexión fiable: `npm run demo` lo sirve todo desde el propio ordenador.
- [ ] Probar en el ordenador y la red de la sala; altavoz, no auriculares.
- [ ] Abrir la página una vez con conexión: el lector y la voz se descargan entonces.
- [ ] Zoom del navegador al 125 %, notificaciones apagadas.
- [ ] Vídeo de respaldo grabado.
- [ ] Describir en voz alta lo que se enseña. Decir "como podéis ver" en esta presentación sería imperdonable.

## Si algo falla

| Fallo | Qué hacer |
| --- | --- |
| No suena la voz | La frase aparece escrita bajo el vídeo: leerla |
| El análisis en vivo no acaba | Las descripciones guardadas siguen ahí. Decirlo |
| Piden un vídeo suyo | Aceptar solo una clase con diapositivas y avisar de que puede fallar |
