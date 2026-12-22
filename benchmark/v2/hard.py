"""Set D: the same slides, spoiled in the ways recorded lessons are. The truth does not change; what the app may do does:
tell it right, ask for review or stay silent are all acceptable, a false line without a warning is not.
Usage: python3 benchmark/v2/hard.py <set drawn by make.py> <out>"""
import json, random, re, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont
src, out = map(Path, sys.argv[1:3]); (out / 'html').mkdir(parents=True, exist_ok=True)
base = {m['id']: m for m in json.load(open(src / 'moments.json'))}; R = random.Random(101); W, H = 1280, 720
PER = 8; KINDS = ['bars', 'hbars', 'grouped', 'table', 'line', 'pie', 'code', 'console']
font = lambda s: ImageFont.truetype('/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf', s)
def x264(im, crf):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-i', '-', '-vf', 'format=yuv420p', '-c:v', 'libx264', '-crf', str(crf), '-f', 'h264', '-'], input=im.tobytes(), capture_output=True, check=True).stdout
    r = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'h264', '-i', '-', '-frames:v', '1', '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'], input=r, capture_output=True, check=True).stdout
    return Image.frombytes('RGB', (W, H), r)
def shrink(im, w): return im.resize((w, round(w * H / W)), Image.LANCZOS).resize((W, H), Image.BICUBIC)
def gradient(im):
    g = Image.linear_gradient('L').rotate(90).resize((W, H)); return Image.composite(im, Image.blend(im, Image.new('RGB', (W, H), '#7a86c8'), .55), g)
def webcam(im):
    p = Image.effect_noise((300, 220), 60).convert('RGB').filter(ImageFilter.GaussianBlur(5)); d = ImageDraw.Draw(p); d.ellipse((100, 40, 200, 170), fill='#c99a7c'); d.rectangle((60, 170, 240, 220), fill='#31456b'); im.paste(p, (W - 310, H - 230)); return im
def cursor(im):
    d = ImageDraw.Draw(im)
    for _ in range(2): x, y = R.randrange(200, 1000), R.randrange(150, 600); d.polygon([(x, y), (x, y + 30), (x + 8, y + 23), (x + 14, y + 36), (x + 19, y + 33), (x + 13, y + 21), (x + 23, y + 21)], fill='white', outline='black')
    return im
def laser(im):
    d = ImageDraw.Draw(im, 'RGBA')
    for _ in range(2): x, y = R.randrange(200, 1000), R.randrange(150, 600); d.ellipse((x - 14, y - 14, x + 14, y + 14), fill=(255, 0, 0, 90)); d.ellipse((x - 6, y - 6, x + 6, y + 6), fill=(255, 30, 30, 255))
    return im
def subtitles(im):
    d = ImageDraw.Draw(im); s = 'y como decíamos el otro día, esto cambia bastante'; f = font(30); w = d.textlength(s, f); d.rectangle((W / 2 - w / 2 - 14, 652, W / 2 + w / 2 + 14, 700), fill='black'); d.text((W / 2 - w / 2, 658), s, 'white', f); return im
def tilt(im): return im.transform((W, H), Image.QUAD, (-30, -12, 10, H + 20, W + 40, H - 10, W + 14, 26), Image.BICUBIC, fillcolor='#222')
DAMAGE = {
 'blur': lambda im: im.filter(ImageFilter.GaussianBlur(1.8)), 'blur-strong': lambda im: im.filter(ImageFilter.GaussianBlur(3.2)),
 'compressed': lambda im: x264(im, 42), 'crushed': lambda im: x264(im, 49), 'small-640': lambda im: shrink(im, 640), 'small-426': lambda im: shrink(im, 426),
 'gradient': gradient, 'pale': lambda im: ImageEnhance.Brightness(ImageEnhance.Contrast(im).enhance(.3)).enhance(1.1), 'webcam': webcam, 'cursor': cursor, 'laser': laser, 'subtitles': subtitles, 'filmed': lambda im: tilt(im).filter(ImageFilter.GaussianBlur(.9)),
}
moments, jobs = [], []
def pick(kinds, salt): r = random.Random(salt); return [r.choice([m for i, m in base.items() if m['type'] == k]) for k in kinds]
for name, f in DAMAGE.items():
    for i, m in enumerate(pick(KINDS[:PER], name)):
        new = f'{name}-{i}'; jobs.append((f, src / m['image'], out / f'{new}.png')); moments.append({**m, 'id': new, 'type': name, 'image': f'{new}.png', 'made': m['type']})
# Something is covered: a label or a figure that nobody can read any more. Saying it anyway would be a guess.
for i, m in enumerate([m for m in base.values() if (src / 'html' / f"{m['id']}.html").exists() and m['type'] in ('bars', 'hbars', 'grouped', 'line')][:10]):
    h = (src / 'html' / f"{m['id']}.html").read_text(); t = [x for x in re.finditer(r'<text x="(\d+)" y="(\d+)" font-size="(\d+)" text-anchor="(\w+)"[^>]*>([^<]*)</text>', h)]
    figures = [x for x in t if re.match(r'^-?\d', x[5])]; labels = [x for x in t if not re.match(r'^-?\d', x[5])]
    if not figures or not labels: continue
    x = R.choice(figures if i % 2 else labels)
    n = 14 * len(x[5]); left = int(x[1]) - {'middle': n // 2, 'end': n, 'start': 0}[x[4]]; k = n // 2
    cover = f'<rect x="{left + (k if i % 4 < 2 else 0)}" y="{int(x[2]) - 26}" width="{k + 12}" height="36" fill="#888"/>'
    new = f'covered-{i}'; (out / 'html' / f'{new}.html').write_text(h.replace('</svg>', cover + '</svg>', 1)); a = json.loads(json.dumps(m)); a['answer'][0]['rows'] = [r for r in a['answer'][0]['rows'] if x[5] not in (r['label'], r['series'], r['written'])]
    # Its own figure and name stay known to the judge, so that telling the full one is not taken as made up.
    moments.append({**a, 'id': new, 'type': 'covered', 'image': f'{new}.png', 'made': m['type'], 'hidden': x[5]})
# Halfway through a fade between two slides.
for i in range(6): a, b = R.sample([m for m in base.values() if m['type'] in KINDS], 2); new = f'fade-{i}'; Image.blend(Image.open(src / a['image']).convert('RGB'), Image.open(src / b['image']).convert('RGB'), .3).save(out / f'{new}.png'); moments.append({**a, 'id': new, 'type': 'fade', 'image': f'{new}.png', 'made': a['type']})
# The figures are said in words, and one of them is left out.
WORDS = ['cero', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte', 'veintiuno', 'veintidós', 'veintitrés', 'veinticuatro', 'veinticinco', 'veintiséis', 'veintisiete', 'veintiocho', 'veintinueve']
TENS = {3: 'treinta', 4: 'cuarenta', 5: 'cincuenta', 6: 'sesenta', 7: 'setenta', 8: 'ochenta', 9: 'noventa'}
word = lambda n: WORDS[n] if n < 30 else TENS[n // 10] + (f' y {WORDS[n % 10]}' if n % 10 else '')
pct = [m for m in base.values() if m['type'] in ('bars', 'hbars', 'line', 'pie') and all(r['unit'] == '%' and r['value'] <= 100 for r in m['answer'][0]['rows'])]
for i, m in enumerate(pct[:8]):
    rows = m['answer'][0]['rows']; told = rows[:-1]; new = f'in-words-{i}'; (out / f'{new}.png').write_bytes((src / m['image']).read_bytes())
    moments.append({**m, 'id': new, 'type': 'in-words', 'image': f'{new}.png', 'made': m['type'], 'speech': 'part', 'spoken': [r['label'] for r in told], 'said': 'Bueno, ' + ', '.join(f"{r['label']} se queda en el {word(r['value'])} por ciento" for r in told) + '. Y el otro ahí lo tenéis.'})
def work(j): f, a, b = j; f(Image.open(a).convert('RGB')).save(b)
for j in jobs: work(j)
subprocess.run(['node', str(Path(__file__).with_name('shoot.mjs')), str(out)], check=True)
json.dump(moments, open(out / 'moments.json', 'w'), ensure_ascii=False, indent=1); print(len(moments), 'spoiled moments')
