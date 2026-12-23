#!/usr/bin/env python3
"""
Builds the three versions of one short lecture for the 90-second demonstration (public/demo/voice-*): the same chart
with two series, told as it is, told with two figures crossed, and told with one figure missing. All of them last the
same, so that only the voice changes. Slides, figures and voice are synthetic. CC0.
Usage: python3 scripts/voice/make.py   (needs pillow, ffmpeg and pico2wave), then npm run build:bench and
node scripts/demo/analyze.mjs voice
"""
import os, sys, tempfile
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..')
sys.path.insert(0, os.path.join(ROOT, 'benchmark/edu'))
from make_clips import build, speak, RATE

BLUE, ORANGE = '#1f5fa8', '#c9630a'
TEXT = {
 'es': dict(title='Acierto de dos modelos', models=['Árbol', 'Red'], series=['Entrenamiento', 'Prueba'],
   intro='Vamos a comparar dos modelos.',
   told=['El árbol acierta un 96 por ciento en entrenamiento y un 71 por ciento en prueba.', 'La red acierta un 93 por ciento en entrenamiento y un 84 por ciento en prueba.'],
   crossed='La red acierta un 84 por ciento en entrenamiento y un 93 por ciento en prueba.',
   missing='La red acierta un 93 por ciento en entrenamiento.'),
 'en': dict(title='Accuracy of two models', models=['Tree', 'Network'], series=['Training', 'Test'],
   intro='Let us compare two models.',
   told=['The tree gets 96 percent in training and 71 percent in test.', 'The network gets 93 percent in training and 84 percent in test.'],
   crossed='The network gets 84 percent in training and 93 percent in test.',
   missing='The network gets 93 percent in training.'),
}
VALUES = [[96, 71], [93, 84]]

def draw(t):
    def slide(s):
        s.title(t['title'])
        W, H = s.W, s.H
        base, top = .78 * H, .30 * H
        for g, name in enumerate(t['models']):
            cx = (.30 + .40 * g) * W
            for k, v in enumerate(VALUES[g]):
                x = cx + (k * 116 - 108)
                y = base - (base - top) * v / 100
                s.d.rectangle([x, y, x + 100, base], fill=[BLUE, ORANGE][k])
                s.text((x + 50) / W, y / H - .012, f'{v} %', 24, bold=True, anchor='mb')
            s.text(cx / W, base / H + .02, name, 24, anchor='mt')
        s.d.line([.12 * W, base, .88 * W, base], fill=s.t['ink'], width=2)
        for k, name in enumerate(t['series']):
            x = (.32 + .22 * k) * W
            s.d.rectangle([x, .895 * H, x + 22, .895 * H + 22], fill=[BLUE, ORANGE][k])
            s.text((x + 46) / W, .895 + 11 / H, name, 22, anchor='lm')
    return slide

with tempfile.TemporaryDirectory() as tmp:
    for lang, t in TEXT.items():
        versions = [[t['intro'], *t['told']], [t['intro'], t['told'][0], t['crossed']], [t['intro'], t['told'][0], t['missing']]]
        length = [sum(len(speak(x, lang, f'{tmp}/s.wav')) for x in v) / RATE for v in versions]
        for n, (lines, spoken) in enumerate(zip(versions, length), 1):
            rest = 6 + max(length) - spoken  # the same end for the three
            blocks = [(draw(t), [lines[0], ('pause', .5), lines[1], ('pause', .5), lines[2], ('pause', round(rest, 3))])]
            r = build(dict(id=f'voice-{lang}-{n}', split='demo', category='demo', style=dict(size=(1280, 720), theme='light', font='inter'), lang=lang, facts=[], spoken=[], numbers=[], derived=[], blocks=blocks), OUT=os.path.join(ROOT, 'public/demo'), pitch=.8)
            print(lang, n, r['duration'])
