#!/usr/bin/env python3
"""
What is really on each slide, written down by running the same drawing calls with a recorder instead of
a brush. No reading, no app code: this is the answer key the relational judge uses.
Usage: python3 benchmark/edu/truth.py   -> truth.json
"""
import json, os
from clips import CLIPS
from holdout import HOLDOUT

class Recorder:
    """Takes the place of draw.Slide. Drawing methods note their data; anything else is ignored."""
    def __init__(s): s.out = []
    def bars(s, cats, vals, unit='', **k):
        shown = k.get('value_text')
        labels = k.get('labels', True)
        s.out.append(dict(type='chart', printed=bool(labels), rows=[dict(label=str(c), series=None, value=v, unit=unit.strip(), written=(shown[i] if shown else f'{v}{unit}')) for i, (c, v) in enumerate(zip(cats, vals))]))
    def pie(s, cats, vals):
        s.out.append(dict(type='chart', printed=True, rows=[dict(label=str(c), series=None, value=v, unit='%', written=f'{v} %') for c, v in zip(cats, vals)]))
    def line(s, cats, series, *a, **k):
        s.out.append(dict(type='line', printed=False, rows=[dict(label=str(c), series=str(n), value=v, unit='') for n, vs in enumerate(series) for c, v in zip(cats, vs)]))
    def table(s, head, rows, **k):
        s.out.append(dict(type='table', printed=True, head=head, rows=[dict(label=r[0], series=head[j], written=r[j]) for r in rows for j in range(1, len(r))]))
    def __getattr__(s, name):
        return lambda *a, **k: None

out = {}
for c in CLIPS + HOLDOUT:
    slides = []
    for draw, _ in c['blocks']:
        r = Recorder(); draw(r); slides.append(r.out)
    if any(slides): out[c['id']] = slides
json.dump(out, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'truth.json'), 'w'), ensure_ascii=False, indent=1)
print(len(out), 'clips with charts or tables')
