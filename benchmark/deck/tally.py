"""Joins the blind verdicts with the version each text came from. Usage: tally.py <judging folder> [out.json]
The output holds identifiers and verdicts only: no text of the lessons."""
import collections, json, math, sys
d = sys.argv[1]
closed, verdict = json.load(open(d + '/closed.json')), json.load(open(d + '/verdicts_blind.json'))
rows = []
for m, k in closed.items():
    r = dict(id=m, video=k['video'], at=k['at'], drawn=k['drawn'], page=k['page'])
    for side in 'AB': r[k[side]] = dict(status=k[k[side]]['status'], issues=k[k[side]]['issues'], verdict=verdict[m][side])
    rows.append(r)
def wilson(a, n):
    if not n: return '-'
    z, p = 1.96, a / n
    m, h = (p + z*z/2/n) / (1 + z*z/n), z * math.sqrt(p*(1-p)/n + z*z/4/n/n) / (1 + z*z/n)
    return f'{a}/{n} ({p:.0%}, {m-h:.0%}-{m+h:.0%})'
rank = dict(severe=0, noise=1, disorder=1, partial=1, minor=2, right=3)
rank.update({'s-ok': 3, 's-miss': 1, 's-?': 1})
def report(rows, name):
    print('##', name, len(rows))
    for v in ('plain', 'paged'):
        free = [r for r in rows if r[v]['status'] == 'supported']
        held = [r for r in rows if r[v]['status'] == 'review']
        print(v, 'usable as is', wilson(sum(r[v]['verdict'] in ('right', 'minor') for r in free), len(free)), '| right', sum(r[v]['verdict'] == 'right' for r in free), '|', dict(collections.Counter(r[v]['verdict'] for r in free)))
        print('   held', len(held), 'already fine', sum(r[v]['verdict'] in ('right', 'minor') for r in held), dict(collections.Counter(r[v]['verdict'] for r in held)), '| silent', dict(collections.Counter(r[v]['verdict'] for r in rows if r[v]['status'] == 'silent')))
report([r for r in rows if r['drawn']], 'drawn at random')
report([r for r in rows if r['drawn'] and r['page']], 'drawn at random, page of the PDF found')
report(rows, 'all, differing ones included')
diff = [(r, rank[r['paged']['verdict']] - rank[r['plain']['verdict']]) for r in rows if (r['plain']['verdict'], r['plain']['status']) != (r['paged']['verdict'], r['paged']['status'])]
for r, x in diff: print(r['id'], r['video'], 'better' if x > 0 else 'worse' if x < 0 else 'same', r['plain'], '->', r['paged'], 'drawn' if r['drawn'] else '')
if len(sys.argv) > 2: json.dump(rows, open(sys.argv[2], 'w'), indent=0)
