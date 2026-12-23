"""Question 2: draws up to four facts of each sampled slide with what is said meanwhile, without the app's decision.
Usage: python3 benchmark/deck/omitted.py <replay with transcripts> <judging folder>   (writes facts.json, which holds words of the lessons: keep it out of the repository)"""
import json, os, random, sys
src, d = sys.argv[1:3]
rng = random.Random(2041)
closed = json.load(open(d + '/closed.json'))
out, seen = [], set()
for m, k in closed.items():
    f = f"{src}/{k['video']}.json"
    if not os.path.exists(f): continue
    r = json.load(open(f)); r = r['paged'] if 'scenes' in r['paged'] else r['plain']
    s = min(r['scenes'], key=lambda s: abs(s['keyframeTime'] - k['at']))
    if (k['video'], s['id']) in seen or not s['gap']['said'].strip(): continue
    seen.add((k['video'], s['id']))
    facts = [x for x in s['facts'] if x['kind'] != 'structure' and len(x['label']) > 3]
    for x in rng.sample(facts, min(4, len(facts))):
        out.append(dict(n=len(out) + 1, moment=m, video=k['video'], fact=x['id'], kind=x['kind'], label=x['label'], quantities=x['quantities'], said=s['gap']['said'], app=s['gap']['status'][x['id']]))
json.dump(out, open(d + '/facts.json', 'w'), ensure_ascii=False, indent=0)
last = None
for x in out:
    if x['moment'] != last: print('\n##', x['moment'], x['video'], '| SAID:', x['said']); last = x['moment']
    print('  ', x['n'], x['kind'], '|', x['label'])
