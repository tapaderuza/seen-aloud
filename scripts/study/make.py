#!/usr/bin/env python3
"""
Builds two short example lectures (public/demo) and the three lectures of the evaluation (public/study):
A and B have the same five kinds of moment, in the same order, and seven questions each. Everything is synthetic. CC0.
Usage: python3 scripts/study/make.py   (needs pillow, ffmpeg and pico2wave)
"""
import json, os, sys
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..')
sys.path.insert(0, os.path.join(ROOT, 'benchmark/edu'))
from make_clips import build

P = 'pause'
STYLE = dict(size=(1280, 720), theme='light', font='inter')

def maths(slide, tex):
    import io
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    from PIL import Image
    plt.rcParams['mathtext.fontset'] = 'cm'
    fig = plt.figure(figsize=(12.8, 4), dpi=100, facecolor='#ffffff')
    fig.text(.5, .5, f'${tex}$', size=50, color='#1c2430', ha='center', va='center')
    data = io.BytesIO()
    fig.savefig(data, facecolor='#ffffff')
    plt.close(fig)
    slide.im.paste(Image.open(data).convert('RGB'), (0, 190))

ROOTS = r'x = \frac{-b \pm \sqrt{b^2 - 4ac}}{2a}'

def loop(n):
    return ['total = 0', 'i = 0', f'while i < {n}:', '    total = total + i', '    i = i + 1', 'print(total)']

EXAMPLES = {
 'code-es': [(lambda s: s.code(loop(5), px=26, y=.2), ['Este programa suma números hasta llegar al límite.', (P, 1.2)]),
             (lambda s: s.code(loop(8), px=26, y=.2), ['Y ahora, si cambiamos esto, el resultado es otro.', (P, 2.5)])],
 'code-en': [(lambda s: s.code(loop(5), px=26, y=.2), ['This program adds numbers until it reaches the limit.', (P, 1.2)]),
             (lambda s: s.code(loop(8), px=26, y=.2), ['And now, if we change this, the result is another one.', (P, 2.5)])],
 'formula-es': [(lambda s: (s.title('Ecuación de segundo grado'), maths(s, ROOTS)), ['Las soluciones de la ecuación se obtienen con esta fórmula.', (P, 1.5), 'Fijaos en lo que queda dentro de la raíz.', (P, 2)])],
 'formula-en': [(lambda s: (s.title('Quadratic equation'), maths(s, ROOTS)), ['The solutions of the equation come from this formula.', (P, 1.5), 'Look at what is left inside the root.', (P, 2)])],
}

STUDY = {
 'a': dict(title='El agua que usamos en casa', blocks=[
   (lambda s: (s.title('Litros por persona y día'), s.bars(['Ducha', 'Inodoro', 'Cocina', 'Lavadora'], [30, 45, 20, 15], ' L')),
    ['Hoy vamos a ver cuánta agua usamos en casa y en qué se va.', (P, .5), 'Como veis, hay un uso que destaca claramente sobre los demás.', (P, 1.5), 'Los datos salen de contadores instalados en noventa viviendas durante un año.', (P, 1)]),
   (lambda s: (s.title('Tres maneras de lavarse'), s.table(['Opción', 'Duración', 'Agua'], [['Ducha corta', '5 min', '50 L'], ['Ducha larga', '12 min', '120 L'], ['Baño', '20 min', '200 L']], px=24)),
    ['Vamos a comparar tres maneras de lavarse.', (P, 1.2), 'Con estas cifras delante, la conclusión es bastante clara.', (P, 1.5)]),
   (lambda s: (s.title('Consumo con un reductor en el grifo'), s.bars(['Antes', 'Después'], [128, 96], ' L')),
    ['¿Y si ponemos un reductor en el grifo? Cuesta unos seis euros y se enrosca a mano.', (P, .8), 'Este es el resultado. La mejora es evidente.', (P, 1.5)]),
   (lambda s: (s.title('Del embalse al grifo'), s.flow(['Embalse', 'Filtro', 'Cloro', 'Depósito'])),
    ['Antes de llegar a casa, el agua hace este recorrido.', (P, 1.2), 'Fijaos bien en el orden, porque es importante.', (P, 1.5)]),
   (lambda s: (s.title('Litros por persona según la estación'), s.bars(['Invierno', 'Primavera', 'Verano', 'Otoño'], [125, 110, 120, 160], ' L')),
    ['Para terminar, el gasto cambia a lo largo del año, como podéis observar.', (P, 1.5), 'Pensad en casa a qué se debe.', (P, 1)])],
  needs=[['Inodoro', '45'], ['50', '120', '200'], ['128', '96'], ['Embalse', 'Filtro', 'Cloro', 'Depósito'], ['Otoño', '160']],
  questions=[
   dict(id='v1', about='screen', ask='¿En qué uso se va más agua cada día?', options=['Ducha', 'Inodoro', 'Cocina', 'Lavadora'], right=1),
   dict(id='v2', about='screen', ask='¿Cuánta agua gasta una ducha larga?', options=['50 litros', '90 litros', '120 litros', '200 litros'], right=2),
   dict(id='v3', about='screen', ask='¿Cuánto baja el consumo al poner el reductor?', options=['12 litros', '32 litros', '60 litros', '96 litros'], right=1),
   dict(id='v4', about='screen', ask='¿Qué viene justo después del filtro?', options=['El depósito', 'El embalse', 'Una lámpara ultravioleta', 'El cloro'], right=3),
   dict(id='v5', about='screen', ask='¿En qué estación se gasta más agua?', options=['Invierno', 'Primavera', 'Verano', 'Otoño'], right=3),
   dict(id='h1', about='voice', ask='¿De dónde salen los datos?', options=['De una encuesta por teléfono', 'De contadores en viviendas', 'De las facturas', 'De un cálculo'], right=1),
   dict(id='h2', about='voice', ask='¿Cuánto cuesta el reductor?', options=['Unos dos euros', 'Unos seis euros', 'Unos quince euros', 'Es gratis'], right=1)]),
 'b': dict(title='Cómo vamos al trabajo', blocks=[
   (lambda s: (s.title('Minutos de viaje según el medio'), s.bars(['Coche', 'Autobús', 'Metro', 'Bicicleta'], [35, 27, 48, 22], ' min')),
    ['Hoy vamos a ver cómo va la gente al trabajo y cuánto tarda.', (P, .5), 'Como veis, hay un medio que se queda claramente por detrás de los demás.', (P, 1.5), 'Los datos salen de una encuesta a personas que viven a menos de diez kilómetros.', (P, 1)]),
   (lambda s: (s.title('Tres abonos de transporte'), s.table(['Abono', 'Duración', 'Precio'], [['Mensual', '30 días', '40 €'], ['Trimestral', '90 días', '105 €'], ['Anual', '365 días', '360 €']], px=24)),
    ['Vamos a comparar tres abonos.', (P, 1.2), 'Con estas cifras delante, la elección es bastante clara.', (P, 1.5)]),
   (lambda s: (s.title('Retraso del autobús con carril propio'), s.bars(['Antes', 'Después'], [14, 9], ' min')),
    ['¿Y si damos al autobús un carril propio? Se tardó unos siete meses en construirlo.', (P, .8), 'Este es el resultado. La mejora es evidente.', (P, 1.5)]),
   (lambda s: (s.title('Alquilar una bicicleta'), s.flow(['Registrarse', 'Escanear', 'Pedalear', 'Devolver'])),
    ['Para alquilar una bicicleta hay que seguir estos pasos.', (P, 1.2), 'Fijaos bien en el orden, porque es importante.', (P, 1.5)]),
   (lambda s: (s.title('Miles de viajes en bicicleta por estación'), s.bars(['Invierno', 'Primavera', 'Verano', 'Otoño'], [18, 41, 34, 29])),
    ['Para terminar, el uso de la bicicleta cambia a lo largo del año, como podéis observar.', (P, 1.5), 'Pensad en casa a qué se debe.', (P, 1)])],
  needs=[['Metro', '48'], ['40', '105', '360'], ['14', '9'], ['Registrarse', 'Escanear', 'Pedalear', 'Devolver'], ['Primavera', '41']],
  questions=[
   dict(id='v1', about='screen', ask='¿Con qué medio se tarda más?', options=['Coche', 'Autobús', 'Metro', 'Bicicleta'], right=2),
   dict(id='v2', about='screen', ask='¿Cuánto cuesta el abono trimestral?', options=['40 euros', '105 euros', '180 euros', '360 euros'], right=1),
   dict(id='v3', about='screen', ask='¿Cuánto baja el retraso con el carril propio?', options=['5 minutos', '9 minutos', '14 minutos', '20 minutos'], right=0),
   dict(id='v4', about='screen', ask='¿Qué hay que hacer justo después de registrarse?', options=['Pagar', 'Pedalear', 'Devolver la bicicleta', 'Escanear'], right=3),
   dict(id='v5', about='screen', ask='¿En qué estación hay más viajes en bicicleta?', options=['Invierno', 'Primavera', 'Verano', 'Otoño'], right=1),
   dict(id='h1', about='voice', ask='¿A quién se preguntó en la encuesta?', options=['A estudiantes', 'A quien vive a menos de diez kilómetros', 'A conductores de autobús', 'A turistas'], right=1),
   dict(id='h2', about='voice', ask='¿Cuánto se tardó en construir el carril?', options=['Unas dos semanas', 'Un año', 'Unos siete meses', 'Tres años'], right=2)]),
 'practice': dict(title='Clase de práctica', blocks=[
   (lambda s: (s.title('Horas de sol'), s.bars(['Lunes', 'Martes', 'Miércoles'], [6, 9, 4], ' h')), ['Estas son las horas de sol de tres días.', (P, 1.2), 'Se nota mucho la diferencia.', (P, 1.5)])],
  questions=[dict(id='p1', about='screen', ask='¿Qué día hubo más sol?', options=['Lunes', 'Martes', 'Miércoles'], right=1)]),
}

def clip(name, blocks, lang, folder):
    return build(dict(id=name, split='demo', category='demo', style=STYLE, lang=lang, facts=[], spoken=[], numbers=[], derived=[], blocks=blocks), OUT=os.path.join(ROOT, folder), pitch=.8)

for name, blocks in EXAMPLES.items():
    print(name, clip(name, blocks, name[-2:], 'public/demo')['duration'])
for name, s in STUDY.items():
    d = clip(name, s['blocks'], 'es', 'public/study')
    json.dump(dict(id=name, title=s['title'], seconds=d['duration'], moments=d['slides'], needs=s.get('needs', []), questions=s['questions']), open(os.path.join(ROOT, f'public/study/{name}.json'), 'w'), ensure_ascii=False, indent=1)
    print(name, d['duration'], d['slides'])
