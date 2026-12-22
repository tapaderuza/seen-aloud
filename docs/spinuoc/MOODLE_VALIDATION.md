# El paquete en un Moodle de verdad

**Resultado: los nueve pasos funcionan en Moodle 5.1.10+ (compilación 20261215), el 22 de diciembre de 2026.** Moodle instalado en local y aislado, con cuentas inventadas. No se ha usado el campus de ninguna universidad.

Es una prueba automática con un navegador real. No la ha hecho una persona ciega ni un lector de pantalla.

| Paso | Resultado |
| --- | --- |
| 1. La aplicación describe la clase de ejemplo | 3 escenas |
| 2. Intentar exportar sin aprobar | Se niega y lo explica. No sale ningún archivo |
| 3. Revisar y aprobar | 3 de 3 |
| 4. Exportar «Paquete para el campus virtual» | SCORM 1.2, 790 KB |
| 5. El docente lo sube como actividad | Moodle lo acepta sin errores |
| 6. El estudiante lo abre y el vídeo suena | Sí, con las 3 descripciones también en texto |
| 7. Activar el texto en directo | Muestra la descripción que suena en ese momento |
| 8. Todo con el teclado | Tabulador, Espacio y Entrar bastan |
| 9. Revisión automática dentro de Moodle | axe: 0 incumplimientos en 19 reglas. «video-caption» queda para revisión manual |

Moodle anota el intento del estudiante y, al acabar el vídeo, lo marca como completado (`cmi.core.lesson_status = completed`, comprobado en su base de datos). Capturas y tiempos en [`evidence/moodle/`](evidence/moodle/).

![El paquete abierto por un estudiante, con el texto en directo activado](evidence/moodle/3-live-text.jpg)

## Qué se ha añadido al paquete

Una casilla, apagada al principio, que muestra cada descripción en texto mientras suena. Está pensada para quien usa línea braille o no oye bien. La voz integrada no se puede apagar: el vídeo se exporta ya mezclado, así que quien no quiera audiodescripción necesita también el vídeo original.

## Límites

- Una sola versión de Moodle y un solo navegador (Chromium 159 en Linux).
- El vídeo de prueba dura menos de un minuto. Un vídeo de una hora puede superar el tamaño máximo de subida de cada campus.
- El paquete no lleva los subtítulos de la clase. Hay que añadirlos aparte.
- No se ha certificado con la herramienta oficial de SCORM.
- **Canvas y Blackboard admiten SCORM 1.2, pero no se han probado.** H5P es otro formato y no se genera. La pista WebVTT sirve en reproductores que lean descripciones, que son pocos.

## Repetir la prueba

Entorno: Ubuntu 24.04, PHP 8.3.6, MariaDB 10.11.14, rama `MOODLE_501_STABLE` de `github.com/moodle/moodle`.

1. Instalar Moodle con `admin/cli/install_database.php` y servirlo con `php -S 127.0.0.1:8099 -t public`.
2. Crear un curso, un usuario `profe` (docente) y otro `estudiante`, con la misma contraseña.
3. `npm run build && MOODLE_PASSWORD=… node e2e/moodle.mjs http://127.0.0.1:8099 <id del curso> <carpeta de capturas>`
