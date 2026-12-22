# Progreso

Última actualización: 22/12/2026. Rama `feature/spinuoc-2027`. Versión del hackathon: etiqueta `hackathon-firebase-2026`. **Nada desplegado, enviado ni contactado.**

## Fases

| Fase | Estado | Dónde |
| --- | --- | --- |
| 1. Auditoría | Hecha con las bases oficiales | [12](12_EVIDENCE_MATRIX.md) |
| 2. Competencia y nombre | Hecha por búsqueda web; sin probar productos ni registro de marcas | [04](04_COMPETITOR_ANALYSIS.md) |
| 3. Innovación | Hecha: hueco, pruebas, abstención, niveles, exportación | [06](06_TECHNICAL_INNOVATION.md), [EXPORT](../EXPORT.md) |
| 4. Privacidad | Hecha en local; Híbrido y Nube sin probar con el Gemini real | [PRIVACY](../PRIVACY.md) |
| 5. Interfaz | Demo, profesor y estudiante, en español e inglés | `src/ui/` |
| 6. Accesibilidad | Automática hecha; **manual pendiente de una persona** | [ACCESSIBILITY](../ACCESSIBILITY.md) |
| 7. Benchmark | 80 clips sintéticos y 168 momentos de clases reales en inglés; sin referencia humana | [BENCHMARK_EDU](BENCHMARK_EDU.md), [reales](../../benchmark/real/RESULTS.md) |
| 8. Piloto | Preparado, no iniciado | [08](08_VALIDATION_PROTOCOL.md), [pilot/](pilot/) |
| 9. Negocio | Hecho; precios y clientes son hipótesis | [02](02_BUSINESS_MODEL_CANVAS.md), [03](03_MARKET_RESEARCH.md), [07](07_FINANCIAL_PLAN.md) |
| 10. Candidatura | Hecha | [01](01_EXECUTIVE_SUMMARY.md) a [15](15_DEMO_SCRIPT.md) y [REGISTRATION](REGISTRATION.md) |
| 11. Demo | Hecha con una clase ficticia | [15](15_DEMO_SCRIPT.md) |
| 12. Calidad | Ver abajo | – |
| 13. Jurado | Simulado y reevaluado | [16](16_JURY_SIMULATION.md) |

## Pruebas

| | Antes | Ahora |
| --- | ---: | ---: |
| Unitarias y de integración | 144 | 196 |
| De navegador | 0 | 13, con axe en 13 estados |

## Pendiente, solo lo puede hacer el fundador

| Fecha | Acción |
| --- | --- |
| Ya | Decidir el nombre y mirar TMview, OEPM y dominios |
| Ya | Escribir a hubbik@uoc.edu: ¿cumple el requisito de IA esencial? ¿Hace falta aprobación ética para las entrevistas? |
| Antes del 17/01 | Buscar socio de negocio; decidir horas; **inscribirse** |
| Antes del 17/01 | Pasar el protocolo con NVDA, JAWS y VoiceOver |
| 18/01–07/02 | 10 conversaciones; grabar el vídeo de 90 s; entregar canvas y resumen en las plantillas de la UOC |
| Febrero | Conseguir dos clases reales con permiso; valorar el TFG |
| Cuando decida | Autorizar la publicación de la versión nueva |

## Decisiones

- La cifra buena es la primera ejecución a ciegas, no la posterior a los arreglos.
- Nada se publica sin que una persona lo apruebe: con clases reales, frases sin avisos resultaron falsas.
- Sin catalán hasta que alguien que lo hable revise reglas y voz.
- Sin porcentajes de confianza.
- El modelo generativo nunca publica solo.

## Para continuar en otra sesión

1. Leer este fichero y [12](12_EVIDENCE_MATRIX.md).
2. `npm ci && npm test && npm run build && npm run test:e2e`.
3. Siguiente trabajo técnico, por orden: modelo visual local con la comprobación detrás, clases reales en español, fórmulas, curvas, prueba en Moodle.
