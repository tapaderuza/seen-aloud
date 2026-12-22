"""Automatic counts of an exam run. Usage: python3 count.py <results folder>  (prints numbers only, no text of the lessons)"""
import glob, json, os, sys
from collections import Counter
total, why, seconds, extra = Counter(), Counter(), 0, 0
print('video     s     scenes released held silent')
for path in sorted(glob.glob(os.path.join(sys.argv[1], '*.json'))):
    run = json.load(open(path)); cues = run['cues']
    c = Counter(q['status'] for q in cues); total += c; seconds += run['seconds']
    for q in cues:
        if q['status'] == 'review': why.update({i.split(':')[0] for i in q['issues']})
    print(f"{os.path.basename(path)[:8]} {run['seconds']:5.0f} {len(run['scenes']):6} {c['supported']:8} {c['review']:4} {c['silent']:6}")
print(dict(total), round(seconds), 's', why.most_common())
