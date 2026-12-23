"""Usage: omitted_tally.py <judging folder> [out.json]   The output has identifiers and verdicts, no words."""
import collections, json, sys
d = sys.argv[1]
facts, mine = json.load(open(d + '/facts.json')), json.load(open(d + '/facts_blind.json'))
rows = [dict(n=x['n'], moment=x['moment'], video=x['video'], fact=x['fact'], judge=mine[str(x['n'])], app=x['app']) for x in facts if str(x['n']) in mine]
real = [r for r in rows if r['judge'] != 'scrap']
print(len(rows), 'facts,', len(rows) - len(real), 'scraps;', collections.Counter(r['judge'] for r in real), collections.Counter(r['app'] for r in real))
un, sa = [r for r in real if r['judge'] == 'unsaid'], [r for r in real if r['judge'] == 'said']
hole = [r for r in un if r['app'] == 'spoken']
print('unsaid and taken for said (hole):', len(hole), 'of', len(un), [(r['n'], r['moment']) for r in hole])
print('said and recognised:', sum(r['app'] == 'spoken' for r in sa), 'of', len(sa), '| missed:', [(r['n'], r['moment'], r['app']) for r in sa if r['app'] != 'spoken'])
if len(sys.argv) > 2: json.dump(rows, open(sys.argv[2], 'w'), indent=0)
