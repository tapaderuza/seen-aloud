"""Slides with exact text, from PDF decks that carry their own text layer.
Usage: python3 benchmark/ocr/prepare.py <folder with pdf/> <out>
Each page is drawn 1280 wide, compressed as a lecture video would (x264, CRF 30) and read back as a frame."""
import html, json, re, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
src, out = Path(sys.argv[1]), Path(sys.argv[2]); out.mkdir(parents=True, exist_ok=True)
def deck(pdf):
    xml = subprocess.run(['pdftotext', '-bbox', pdf, '-'], capture_output=True, text=True).stdout
    pages = re.findall(r'<page width="([\d.]+)" height="([\d.]+)">(.*?)</page>', xml, re.S); r = []
    if not pages or float(pages[0][0]) <= float(pages[0][1]): return r
    subprocess.run(['pdftoppm', '-r', '110', '-png', pdf, out / f'{pdf.stem}-p'], check=True, capture_output=True)
    images = sorted(out.glob(f'{pdf.stem}-p-*.png'))
    for n, ((w, h, body), png) in enumerate(zip(pages, images), 1):
        k = 1280 / float(w); H = round(float(h) * k / 2) * 2; name = f'{pdf.stem}-{n:02d}'
        p = subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', png, '-vf', f'scale=1280:{H}:flags=area,format=yuv420p', '-c:v', 'libx264', '-crf', '30', '-f', 'h264', '-'], capture_output=True, check=True)
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'h264', '-i', '-', '-frames:v', '1', out / f'{name}.png'], input=p.stdout, check=True)
        png.unlink()
        words = [dict(text=html.unescape(t), box=[round(float(v) * k, 1) for v in b]) for *b, t in re.findall(r'<word xMin="([-\d.]+)" yMin="([-\d.]+)" xMax="([-\d.]+)" yMax="([-\d.]+)">(.*?)</word>', body)]
        words = [x for x in words if x['box'][3] - x['box'][1] < 400 and 0 <= x['box'][0] < 1280]
        if len(words) >= 4: r.append(dict(id=name, image=f'{name}.png', deck=pdf.stem, words=words))
        else: (out / f'{name}.png').unlink()
    return r
with ThreadPoolExecutor(4) as p: slides = [s for d in p.map(deck, sorted((src / 'pdf').glob('*.pdf'))) for s in d]
json.dump(slides, open(out / 'truth.json', 'w'), ensure_ascii=False)
print(len(slides), 'slides,', sum(len(s['words']) for s in slides), 'words')
