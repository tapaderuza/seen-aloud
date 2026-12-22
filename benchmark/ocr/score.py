"""Words and figures read, against the text of the deck itself. Usage: python3 benchmark/ocr/score.py <folder> <engine...>
found: printed words that were read, letter by letter. misread: read on top of printed text with another spelling.
sure: the same, counting only what the engine gives as certain (85 or more), which nobody would be asked to check."""
import json, re, sys, unicodedata, statistics as st
from collections import Counter, defaultdict
folder, engines = sys.argv[1], sys.argv[2:]
truth = json.load(open(f'{folder}/truth.json'))
def norm(t):
    t = unicodedata.normalize('NFKC', t).replace('−', '-').replace('–', '-').replace('’', "'")
    return re.sub(r'^[^\w]+|[^\w%€$)]+$', '', t).strip('()')
def tokens(t): return [n for n in (norm(x) for x in re.split(r'\s+', t)) if n]
fig = lambda t: any(c.isdigit() for c in t)
for e in engines:
    read = json.load(open(f'{folder}/{e}.json')); C = Counter(); decks = defaultdict(Counter)
    for s in truth:
        want = [(norm(w['text']), w['box']) for w in s['words']]; want = [w for w in want if w[0]]
        have = Counter(t for p in read[s['id']]['phrases'] for t in tokens(p['text']))
        left = Counter(have); d = decks[s['deck']]
        for t, _ in want:
            ok = left[t] > 0; left[t] -= ok
            d['words'] += 1; d['found'] += ok; d['bare'] += ok or bool([1 for h in left if h.lower() == t.lower() and left[h] > 0])
            if fig(t): d['figures'] += 1; d['figures found'] += ok
        for p in read[s['id']]['phrases']:
            b = p['box']; near = [t for t, w in want if min(b['x1'], w[2] + 6) > max(b['x0'], w[0] - 6) and min(b['y1'], w[3] + 6) > max(b['y0'], w[1] - 6)]
            if not near: continue
            bag = Counter(near)
            for t in tokens(p['text']):
                if bag[t] > 0: bag[t] -= 1
                else:
                    d['misread'] += 1; d['misread figures'] += fig(t)
                    if p['conf'] >= 85: d['misread sure'] += 1; d['misread figures sure'] += fig(t)
    for d in decks.values(): C.update(d)
    ms = [r['ms'] for r in read.values() if 'ms' in r]
    print(f"{e:12} words {C['found']}/{C['words']} ({100*C['found']/C['words']:.1f} %)  figures {C['figures found']}/{C['figures']} ({100*C['figures found']/C['figures']:.1f} %)  misread {C['misread']} (sure {C['misread sure']})  figures misread {C['misread figures']} (sure {C['misread figures sure']})" + (f"  median {st.median(ms):.0f} ms" if ms else ''))
    print('   by deck:', ' '.join(f"{100*d['found']/d['words']:.0f}" for d in decks.values()))
