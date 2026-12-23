"""Draws the moments to judge and hides which version each text comes from. Everything stays in the work folder.
Usage: python3 benchmark/deck/sample.py <output of run.mjs> <folder of the videos> <judging folder>"""
import json, os, random, subprocess, sys
src, videos, out = sys.argv[1:4]
os.makedirs(out + '/pictures', exist_ok=True)
rng = random.Random(2041)
items, closed = [], {}
for f in sorted(x for x in os.listdir(src) if x.endswith('.json') and x.count('.') == 1):
    d = json.load(open(f'{src}/{f}'))
    # A PDF made of pictures cannot be used, and the app says so: with it and without it are the same.
    if 'scenes' not in d['paged']: d['paged'] = d['plain']
    p, q = d['plain'], d['paged']
    # The two versions can join neighbours in another way, so they are paired by the picture they describe.
    at = {s['keyframeTime']: i for i, s in enumerate(p['scenes'])}
    pairs = [(at[s['keyframeTime']], j) for j, s in enumerate(q['scenes']) if s['keyframeTime'] in at]
    slide = [x for x in pairs if not p['scenes'][x[0]]['reading'].get('camera') and p['scenes'][x[0]]['reading']['flatness'] > 0.3 and len(p['scenes'][x[0]]['reading']['phrases']) >= 2]
    said = lambda c: (c['status'], c['text'])
    drawn = rng.sample(slide, min(4, len(slide)))
    differ = [x for x in slide if said(p['cues'][x[0]]) != said(q['cues'][x[1]]) and x not in drawn]
    for i, j in sorted(drawn + rng.sample(differ, min(2, len(differ)))):
        n = f'm{len(items) + 1:02d}'
        t = p['scenes'][i]['keyframeTime']
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', str(t), '-i', f"{videos}/{d['id']}.mp4", '-frames:v', '1', '-vf', 'scale=900:-2', f'{out}/pictures/{n}.jpg'], stdin=subprocess.DEVNULL)
        both = [('plain', p['cues'][i]), ('paged', q['cues'][j])]
        rng.shuffle(both)
        items.append(dict(id=n, A=both[0][1]['text'], B=both[1][1]['text']))
        closed[n] = dict(video=d['id'], at=t, A=both[0][0], B=both[1][0], drawn=(i, j) in drawn, plain=dict(status=p['cues'][i]['status'], issues=[x['code'] for x in p['cues'][i]['issues']]), paged=dict(status=q['cues'][j]['status'], issues=[x['code'] for x in q['cues'][j]['issues']]), page=(q['scenes'][j]['reading'].get('deck') or {}).get('page'), scenes=[i, j])
json.dump(items, open(out + '/items.json', 'w'), ensure_ascii=False, indent=1)
json.dump(closed, open(out + '/closed.json', 'w'), ensure_ascii=False, indent=1)
print(len(items), 'moments')
