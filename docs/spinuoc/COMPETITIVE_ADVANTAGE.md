# Ventaja frente a otras soluciones

22/12/2026. Fuentes y tabla completa: [04](04_COMPETITOR_ANALYSIS.md). **No se ha probado ningún producto ajeno**: lo que se dice de ellos sale de sus páginas y artículos.

| | Qué es | Lo más importante para nosotros |
| --- | --- | --- |
| **AD4Edu** (Zúrich, 2026) | Investigación | Modelo visual propio, norma de 45 reglas y 4 evaluadores ciegos o con baja visión |
| **SeeHere** (2026) | Prototipo de hackathon | La misma idea, con Gemini en un servidor |
| **Slidecho**, **Say It All** (2021) | Investigación | Publicaron antes la idea de detectar lo que el ponente no cuenta |
| **YuJa**, **Verbit**, **3Play Media** | Productos | Clientes, integración, soporte y revisión humana |
| **SeenAloud.com** | Producto | Audiodescripción con nuestro mismo nombre |

## ¿Qué pueden hacer ellos que nosotros no?

- Describir fotografías, personas y acción.
- Leer gráficos sin cifras, curvas y letra a mano, o seguir un programa en uso. AD4Edu y SeeHere lo intentan con modelos visuales; no conocemos su tasa de error en eso.
- Demostrar que personas ciegas lo prefieren (AD4Edu) o que clientes pagan por ello (los tres productos).
- Ofrecer una persona que responde de la calidad (3Play).

## ¿Qué hacemos nosotros mejor?

Solo lo que hemos medido:

- **Detectar un dato cambiado.** 564 de 564 cifras alteradas y 576 de 576 valores cambiados de sitio, con datos sintéticos.
- **No enviar nada.** 0 peticiones a otros servidores en todas las ejecuciones.
- **Decir de dónde sale cada dato**, con el recorte de la pantalla.
- **Coste variable cero** por minuto.

Que ellos lo hagan peor es una suposición: no los hemos medido.

## ¿Qué se copia con facilidad?

La interfaz, la detección de lo no dicho, el enlace a la prueba y los formatos de salida. Un equipo con un buen modelo visual lo haría en meses.

## ¿Qué tiene valor propio?

1. **La comprobación** (`src/edu/verify.ts`, `claims.ts`, `order.ts`, `geometry`): contrasta cualquier frase, también la de un modelo o la de una persona, con lo medido en la imagen. Sirve detrás de cualquier modelo, incluidos los de la competencia.
2. **Los conjuntos de prueba**: 248 momentos sintéticos, 127 difíciles y siete muestras de clases reales, con los fallos publicados.

No hay nada patentado. Ambas cosas son una ventaja de meses.

## ¿Qué demostraría que somos mejores?

- Las mismas clases en Seen Aloud, SeeHere, YuJa y Verbit, con errores contados por alguien ajeno.
- Personas ciegas que contestan preguntas de la clase con cada versión.
- Minutos de trabajo docente con cada herramienta ([estudio preparado](TEACHER_TIME_STUDY.md)).

Nada de eso está hecho.

## ¿Qué deberíamos dejar de desarrollar?

- **Un modelo visual propio.** AD4Edu va por delante. Mejor usar uno abierto y poner detrás nuestra comprobación.
- **Alojar vídeo y competir con el campus.** Basta con exportar.
- **Voz propia.** Hay voces mejores.
- **Describir programas en uso.** Hoy da demasiados avisos.

## La diferencia, en una frase

> Una herramienta de audiodescripción educativa que funciona en el ordenador del docente, señala lo que se ve y no se dice, comprueba cada dato contra la imagen y no publica nada sin aprobación.

Se sostiene. **"Los primeros" no**: Slidecho es de 2021 y SeeHere tiene casi las mismas piezas. Lo que no hemos encontrado junto es la comprobación geométrica de cifras, el navegador sin instalar y el español.
