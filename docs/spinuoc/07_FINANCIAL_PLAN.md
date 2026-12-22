# Plan financiero

**No hay ingresos.** Todo lo que sigue es una simulación. Los supuestos están en [`financial/model.mjs`](financial/model.mjs) y el detalle por concepto en [`financial/projection.csv`](financial/projection.csv). Para cambiar un supuesto: editar el fichero y ejecutar `node docs/spinuoc/financial/model.mjs`.

## Qué es dato y qué es hipótesis

| Supuesto | Valor | Tipo |
| --- | --- | --- |
| Seguridad Social a cargo de la empresa, 2026 | 30,65 % + 1,5 % por accidentes | Dato [1]; el 1,5 % es una estimación |
| Umbral general del contrato menor de servicios | 15.000 € sin IVA | Dato [2] |
| Licencia de universidad / en servidor propio / centro / docente | 9.000 / 16.000 / 900 / 96 € al año | Hipótesis |
| Minuto con revisión profesional | se cobra a 9 €, se paga a 6 € | Hipótesis; hay que pedir tarifas en España |
| Clientes, bajas (20, 12 y 8 % al año) y sueldos (26.000 a 30.000 € brutos) | por escenario | Hipótesis |
| Alojamiento | 400 a 2.400 € al año | Hipótesis; el análisis corre en el equipo del cliente |

Los clientes nuevos cuentan medio año. No se incluyen premios, ayudas, impuestos ni retrasos de cobro.

## Tres escenarios

**conservador** (caja mínima acumulada: -47.388 €)

| | Año 1 | Año 2 | Año 3 |
| --- | ---: | ---: | ---: |
| Instituciones clientes al cierre | 0 | 2 | 5 |
| Ingresos | 480 € | 16.254 € | 54.356 € |
| Costes | 16.090 € | 35.780 € | 66.609 € |
| Resultado | -15.610 € | -19.525 € | -12.253 € |
| Caja acumulada | -15.610 € | -35.135 € | -47.388 € |
| Precio por institución que cubriría los costes | no aplica | 14.263 € | 9.091 € |

**base** (caja mínima acumulada: -40.145 €)

| | Año 1 | Año 2 | Año 3 |
| --- | ---: | ---: | ---: |
| Instituciones clientes al cierre | 1 | 6 | 14 |
| Ingresos | 8.640 € | 63.969 € | 194.816 € |
| Costes | 28.051 € | 84.703 € | 157.005 € |
| Resultado | -19.411 € | -20.734 € | 37.811 € |
| Caja acumulada | -19.411 € | -40.145 € | -2.334 € |
| Precio por institución que cubriría los costes | 23.911 € | 9.199 € | 4.466 € |

**optimista** (caja mínima acumulada: -44.100 €)

| | Año 1 | Año 2 | Año 3 |
| --- | ---: | ---: | ---: |
| Instituciones clientes al cierre | 2 | 13 | 31 |
| Ingresos | 18.630 € | 164.200 € | 512.804 € |
| Costes | 51.845 € | 175.085 € | 343.175 € |
| Resultado | -33.215 € | -10.885 € | 169.629 € |
| Caja acumulada | -33.215 € | -44.100 € | 125.529 € |
| Precio por institución que cubriría los costes | 21.108 € | 6.782 € | 1.866 € |


## Cuánto debe pagar una universidad

Equipo mínimo estable, 1,5 personas más gastos: **70.603 € al año**. Si solo hubiera licencias, y contando 850 € de venta e implantación por institución:

| Instituciones | Precio anual que cubre los costes |
| ---: | ---: |
| 5 | 14.971 € |
| 8 | 9.675 € |
| 10 | 7.910 € |
| 15 | 5.557 € |
| 20 | 4.380 € |

**A 9.000 €, hacen falta 9 universidades.** Es una de cada diez de España.

## Lectura crítica

- En los tres escenarios faltan **entre 40.000 y 50.000 €** antes de llegar al equilibrio. El premio de la categoría (5.000 €) no lo cubre; con el Ramon Molinas (10.000 €) serían 15.000 €. Son importes brutos, sujetos a retención de IRPF. Hace falta una ayuda, o que el fundador trabaje a tiempo parcial con otro ingreso, que es lo que suponen el conservador y el base el primer año.
- El conservador **no llega al equilibrio en tres años**. Si al final del segundo año hay menos de 3 instituciones que paguen, hay que parar o convertirlo en un proyecto sin ánimo de lucro.
- La venta a universidades públicas es lenta y va por presupuestos anuales.
- El optimista exige 5 personas contratadas en el tercer año; es un límite, no un objetivo.

## Uso de los primeros 15.000 €, si se ganaran los dos premios

| Destino | Euros |
| --- | ---: |
| Pruebas pagadas con 20 personas ciegas o con baja visión | 3.000 |
| Audiodescriptor profesional: referencia y revisión | 3.000 |
| Auditoría de accesibilidad externa | 3.000 |
| Marca, constitución y gestoría | 2.500 |
| Tiempo del fundador para el piloto | 3.500 |

## Fuentes

[1] Orden PJC/297/2026, resumida en https://www.sage.com/es-es/blog/las-cotizaciones-a-la-seguridad-social-conceptos-bases-y-porcentajes/ · [2] LCSP, art. 118.1, citado en https://www.uma.es/media/files/Glosario_preguntas_frecuentes_Ley_9_2017_VY5eown.pdf
