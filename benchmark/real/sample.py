"""Builds the sample of real lecture moments outside the repository. Usage: python3 sample.py <work folder> <parquet file> <seed> <how many> [--lectures|--stills sample.json]: leave out the lectures, or only the stills, of an earlier sample"""
import json, random, subprocess, sys, urllib.request
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import pyarrow.parquet as pq

work, source, seed, many = Path(sys.argv[1]), sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
earlier = json.loads(Path(sys.argv[6]).read_text()) if len(sys.argv) > 6 else []
seen_before = {m['lecture'] for m in earlier} if '--lectures' in sys.argv else set()
(work / "clips").mkdir(parents=True, exist_ok=True); (work / 'stills').mkdir(exist_ok=True)
moments = {}
for r in pq.read_table(source).to_pylist():
    m = moments.setdefault(r['moment_id'], {'id': r['moment_id'].replace('#', '-'), 'lecture': r['lecture'], 'type': r['type'], 'still': r['images'][-1] if r['images'] else None, 'prompt': r['prompt'], 'references': []})
    m['references'].append(json.loads(r['messages'][-1]['content']).get('ad_text'))
rng = random.Random(seed)
by = defaultdict(list)
for m in sorted(moments.values(), key=lambda m: m['id']):
    if m['still'] and m['lecture'] not in seen_before: by[m['lecture']].append(m)
for v in by.values(): rng.shuffle(v)
sample, seen = [], {m['still'] for m in earlier}
while len(sample) < many and any(by.values()):
    for lecture in sorted(by):
        while by[lecture]:
            m = by[lecture].pop()
            if m['still'] not in seen:
                seen.add(m['still']); sample.append(m); break
        if len(sample) == many: break

def build(m):
    still = work / 'stills' / f"{m['id']}.jpg"
    url = 'https://huggingface.co/datasets/Hermeneia/AD4Edu-keyframes/resolve/main/' + m['still'].removeprefix('keyframes/')
    if not still.exists(): still.write_bytes(urllib.request.urlopen(url, timeout=60).read())
    said = m['prompt'].split('Lecturer said (+/-8s):', 1)[-1].split('\nOn-screen text', 1)[0].strip()
    (work / 'clips' / f"{m['id']}.vtt").write_text(f'WEBVTT\n\n00:00:00.500 --> 00:00:10.500\n{said}\n' if said else 'WEBVTT\n')
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-loop', '1', '-i', still, '-f', 'lavfi', '-i', 'anullsrc=r=16000:cl=mono', '-t', '12', '-r', '5', '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', '-c:v', 'libx264', '-crf', '16', '-pix_fmt', 'yuv420p', '-c:a', 'aac', work / 'clips' / f"{m['id']}.mp4"], check=True)

with ThreadPoolExecutor(4) as pool: list(pool.map(build, sample))
(work / 'sample.json').write_text(json.dumps(sample, indent=1, ensure_ascii=False))
types = defaultdict(int)
for m in sample: types[m['type']] += 1
print(len(moments), 'moments in the split;', len(by), 'lectures;', len(sample), 'sampled;', dict(types))
