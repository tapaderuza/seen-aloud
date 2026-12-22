#!/usr/bin/env python3
"""Builds the two demo lectures (public/demo). Slides, figures and the teacher's voice are synthetic. CC0."""
import os, sys
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..')
sys.path.insert(0, os.path.join(ROOT, 'benchmark/edu'))
from make_clips import build

P = 'pause'
STYLE = dict(size=(1280, 720), theme='light', font='inter')
T = {
 'es': dict(t1='Precisión del modelo', c=['Antes', 'Después'], t2='Tiempo por imagen', h=['Modelo', 'Tiempo', 'Memoria'],
   rows=[['Base', '48 ms', '310 MB'], ['Ajustado', '52 ms', '325 MB'], ['Reducido', '19 ms', '120 MB']], code=['modelo = cargar("ajustado")', 'nota = modelo.evaluar(datos)', 'print(nota)'],
   say=[['Hemos entrenado el modelo una segunda vez.', (P, .6), 'Como podéis ver, la diferencia entre ambos resultados es evidente.', (P, 1.2), 'Así que nos quedamos con la segunda versión.', (P, .8)],
        ['¿Y cuánto cuesta esa mejora? Aquí lo tenéis.', (P, 1.6), 'Vosotros elegís cuál os conviene.', (P, .8)],
        ['Para repetirlo en casa bastan estas líneas.', (P, 2.4)]]),
 'en': dict(t1='Model accuracy', c=['Before', 'After'], t2='Time per image', h=['Model', 'Time', 'Memory'],
   rows=[['Base', '48 ms', '310 MB'], ['Tuned', '52 ms', '325 MB'], ['Small', '19 ms', '120 MB']], code=['model = load("tuned")', 'score = model.evaluate(data)', 'print(score)'],
   say=[['We trained the model a second time.', (P, .6), 'As you can see, the difference between the two results is obvious.', (P, 1.2), 'So we are keeping the second version.', (P, .8)],
        ['And what does that improvement cost? Here it is.', (P, 1.6), 'You choose the one that suits you.', (P, .8)],
        ['To repeat it at home, these lines are enough.', (P, 2.4)]]),
}
for lang, t in T.items():
    clip = dict(id=f'lecture-{lang}', split='demo', category='demo', style=STYLE, lang=lang, facts=[], spoken=[], numbers=[], derived=[], blocks=[
        (lambda s, t=t: (s.title(t['t1']), s.bars(t['c'], [62, 91], ' %')), t['say'][0]),
        (lambda s, t=t: (s.title(t['t2']), s.table(t['h'], t['rows'], px=24)), t['say'][1]),
        (lambda s, t=t: s.code(t['code'], px=28, y=.32), t['say'][2])])
    d = build(clip, OUT=os.path.join(ROOT, 'public/demo'), pitch=.8)
    print(lang, d['duration'], d['slides'])
