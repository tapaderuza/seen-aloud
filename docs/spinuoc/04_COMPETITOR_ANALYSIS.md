# Competencia

Consulta: 22/12/2026. "No consta" significa que no lo encontramos, no que no exista. No se ha probado ningún producto.

| Solución | Qué ofrece | Precio encontrado | Frente a una clase grabada |
| --- | --- | --- | --- |
| **YuJa** Enhanced Audio Description | Plataforma de vídeo universitaria; descripciones por IA que paran el vídeo, con editor [1] | No publicado; créditos por institución | **El competidor más directo.** No consta que trate gráficos o tablas aparte |
| **3Play Media** | IA y servicio humano, descripción normal y extendida; oferta para educación [2] | IA, de 0,90 a 1,50 $/min; estándar, 7,25 $/min, según páginas de universidades (cifras que no coinciden entre sí) | Marca, escala y revisión humana. El vídeo se envía |
| **Panopto** | Pista de audiodescripción aparte en su reproductor [3] | No consta | Distribuye; la descripción hay que traerla |
| **ViddyScribe** | IA | 100 $/mes por 50 min; 900 $/mes por 500 min [4] | Generalista |
| **Audible Sight** | IA con editor | 99 $/mes, 1.000 min al año [5] | Generalista |
| **Verbit** | Audiodescripción por IA para universidades, sin límite dentro de su suscripción de campus, en 24–48 h [11] | Bajo presupuesto | **Competidor directo.** El vídeo se envía |
| **Kaltura**, **Echo360** | Audiodescripción normal o extendida dentro de la plataforma de vídeo [11] | No consta | Ya están instaladas en universidades |
| **SeeHere** | Prototipo de hackathon (14–15/11/2026): encuentra lo mostrado y no dicho, lo describe en las pausas, enlaza cada frase con su prueba y retiene lo dudoso para el docente [12] | – | **La misma idea que la nuestra.** Usa Gemini en un servidor |
| **Amberscript** | Transcripción y subtítulos; precio de audiodescripción no encontrado | Transcripción humana desde 1,85 €/min, según un competidor [6] | – |
| **ElevenLabs** | Voz sintética | Unos 0,15 $/min de locución | Solo la voz |
| **Google / YouTube** | Gemini para transcribir y subtitular [7]; se puede pedir una descripción a Gemini | Según uso | No consta audiodescripción automática en YouTube. Es el sustituto más barato |
| **Microsoft** | Video Indexer: subtítulos, traducción, análisis | Según uso | No consta audiodescripción |
| **SeenAloud.com** | Servicio comercial de audiodescripción **con nuestro mismo nombre** | No encontrado | Conflicto de nombre |
| **Annalysis AD** | No se ha encontrado información pública | – | Sin evaluar |

## Investigación: la idea de base no es nuestra

- **Say It All** (CHI 2021) avisa al ponente de lo que no ha descrito: 72 % de 610 elementos visuales [8].
- **Slidecho** (ASSETS 2021) detecta en vídeos de presentaciones los elementos que el ponente no describe y deja explorarlos [9]. Es el antecedente más cercano a nuestra función principal.
- **LectureAssistant** (KIT, ASSETS 2025): clases grabadas con asistente de IA alojado en local, 12 entrevistas y 7 participantes ciegos o con baja visión [10]. Ellos tienen usuarios; nosotros todavía no.
- **AD4Edu** (Universidad de Zúrich, octubre de 2026): norma de 45 reglas, 400 comparaciones hechas por 4 personas ciegas o con baja visión, modelos visuales ajustados y un reproductor de clases que funciona **sin conexión en Mac** y con VoiceOver [13]. Va por delante en modelo y en usuarios.
- **Rescribe** (UIST 2020) y **DescribePro** (2025) ayudan a redactar y encajar descripciones.

## Qué queda sin resolver y qué aportamos

| | Generalistas con IA | Slidecho / LectureAssistant | SeeHere | AD4Edu | Seen Aloud |
| --- | --- | --- | --- | --- | --- |
| Compara lo mostrado con lo dicho | No consta | Sí (Slidecho) | Sí | Usa lo dicho como contexto | Sí |
| Convierte gráficos y tablas en frases con cifras | No consta | Texto e imágenes | Con Gemini | Con un modelo propio | Sí: barras, sectores, tablas |
| Contrasta la cifra con la altura medida de la barra | No consta | No consta | No consta | No consta | **Sí** |
| Enseña de dónde sale cada dato y retiene lo dudoso | No consta | No consta | **Sí** | No consta | **Sí** |
| Funciona sin enviar nada | No (servicio en la nube) | Alojado en la universidad | No | Sí, en Mac con Apple Silicon | **Sí, en el navegador y sin instalar** |
| Exporta vídeo descrito y paquete para el campus | Varía | No consta | No consta | No | Sí (probado en un Moodle de prueba) |
| Fotos, personas, acción | Sí | – | Sí | Sí | **No** en modo privado |
| Usuarios ciegos en las pruebas | Varía | **Sí** | No consta | **Sí** | **No todavía** |

**Ninguna pieza es ya exclusiva.** SeeHere enlaza pruebas y retiene lo dudoso; AD4Edu funciona en local. Lo que no hemos visto junto es: en cualquier navegador y sin instalar, con doble comprobación de cifras, en español, con revisión del docente y salida lista para el campus. Es una ventaja de meses, no una barrera. Lo que protege de verdad es tener usuarios, clases en español anotadas y una universidad que lo use.

En España no hemos encontrado ninguna empresa con audiodescripción automática para universidades. DubbiOvi (Universidad de Oviedo) es una plataforma gratuita para traducir y doblar.

## Nombre

"Seen Aloud" choca con SeenAloud.com, que presta el mismo servicio. **Hay que cambiarlo antes de vender.** La investigación actual, con 32 nombres, está en [BRANDING_RESEARCH](BRANDING_RESEARCH.md) y recomienda **Narraula**. La tabla de abajo es la primera búsqueda y se conserva como registro.

| Alternativa | A favor | En contra | Coincidencias en búsqueda web |
| --- | --- | --- | --- |
| Veravoz (descartada: .com registrado) | "Voz verdadera": dice lo que nos diferencia. Se lee igual en español, catalán y portugués | Hay marcas parecidas en voz (Vozy, Zerovoz) | Ninguna exacta |
| HearFrame | Claro en inglés | Difícil de decir en español; cerca de HearApp y HeardThat | Ninguna exacta |
| Dictavista | Une dictar y vista | Sugiere dictado | Ninguna exacta |
| Pizarra Sonora | Se entiende al instante | Solo español, muy descriptiva | Ninguna exacta |
| AudiAula | Dice qué es | "Audi-" invita a la oposición de una marca muy conocida | Ninguna exacta |

**Esto no es una búsqueda de marca.** Antes de elegir: TMview/EUIPO y OEPM (clases 9, 41 y 42), y dominios.

## Fuentes

[1] https://www.yuja.com/video-cms/enhanced-audio-description/ · [2] https://3playmedia.com/wp-content/uploads/2025/03/The-3Play-Way-AI-AD-for-EDU.pdf · https://www.3playmedia.com/services/audio-description · [3] https://lthelp.yorku.ca/panopto-accessibility · [4] https://viddyscribe.com/pricing · [5] https://audiblesight.ai/general-7 · [6] https://sonix.ai/resources/amberscript-pricing/ · [7] blog.google, Gemini Transcribe 1 · [8] https://sayitall.github.io/pdf/CHI21_Say_It_All.pdf · [9] https://sayitall.github.io/slidecho · [10] https://publikationen.bibliothek.kit.edu/1000188434 · [11] verbit.ai, Kaltura y Echo360, **solo en resúmenes de búsqueda** · [12] dev.to, Priyansh Narang, HackGlobal 2026 · [13] https://arxiv.org/abs/2610.17042 · Precios de audiodescripción: https://synchrogen.app/audio-description-vendors
