"""Draws the V2 sets with two engines that the earlier benchmark did not use: HTML/SVG in Chromium and matplotlib.
Usage: python3 benchmark/v2/make.py <dev|validation|final> <out>
Every moment has a picture, what the lecturer says, and the exact answer, taken from the drawing data."""
import html, json, random, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from content import SETS
import matplotlib; matplotlib.use('Agg'); matplotlib.rcParams['text.usetex'] = False
import matplotlib.pyplot as plt

name, out = sys.argv[1], Path(sys.argv[2]); out.mkdir(parents=True, exist_ok=True)
S = SETS[name]; R = random.Random(S['seed'])
THEMES = {  # background, ink, accents, font, monospaced, title size, title align
 'dev': [('#ffffff', '#1b1b1f', ['#2f6fde', '#e07b39', '#3a9d5d', '#9b59b6', '#c0392b'], 'Carlito', 'DejaVu Sans Mono', 46, 'left'), ('#10243e', '#f4f7fb', ['#ffb000', '#6fd3ff', '#a8e05f', '#ff8fa3', '#d0b3ff'], 'Liberation Sans', 'Liberation Mono', 42, 'left')],
 'validation': [('#fbf7ef', '#33272a', ['#8c1c13', '#bf4342', '#e7d7c1', '#735751', '#a78a7f'], 'Caladea', 'Liberation Mono', 44, 'center'), ('#e8eef4', '#14213d', ['#14213d', '#fca311', '#457b9d', '#2a9d8f', '#e63946'], 'Inter', 'JetBrains Mono', 40, 'left')],
 'final': [('#ffffff', '#222222', ['#00788a', '#d95f02', '#7570b3', '#1b9e77', '#666666'], 'FreeSans', 'FreeMono', 44, 'center'), ('#20232a', '#e6e6e6', ['#61dafb', '#ffd166', '#ef476f', '#06d6a0', '#b388ff'], 'Inter', 'JetBrains Mono', 40, 'left'), ('#f3f0ff', '#2b2147', ['#6c4ab6', '#e07a5f', '#3d9970', '#d4a017', '#0074d9'], 'FreeSerif', 'DejaVu Sans Mono', 48, 'left')],
}[name]
E = html.escape

def written(v, unit):
    t = f'{v:.1f}'.replace('.', ',') if isinstance(v, float) else (f'{v:,}'.replace(',', '.') if v >= 10000 else str(v))
    return f'{t} {unit}'.strip()
def draw_values(n, unit, simple=False):
    if simple and n == 2: k = R.choice([2, 3, 4, 5]); b = R.randrange(20, 90, 5); return [b * k, b]
    if unit in ('%',): vs = R.sample(range(8, 97), n)
    elif unit in ('', 'M€', '€'): vs = R.sample(range(110, 980), n)
    elif unit in ('h', '°C', 't/ha', 's', 'g/cm³', 'g/mL'): vs = [x / 10 for x in R.sample(range(21, 290), n)]
    else: vs = R.sample(range(12, 640), n)
    return vs
def page(theme, title, body, css=''):
    bg, ink, _, font, mono, size, align = theme
    return f"""<!doctype html><meta charset=utf-8><style>*{{box-sizing:border-box}}body{{margin:0;width:1280px;height:720px;background:{bg};color:{ink};font:28px '{font}';padding:44px 64px;overflow:hidden}}
h1{{font-size:{size}px;margin:0 0 26px;text-align:{align};font-weight:600}}pre{{font:30px/1.5 '{mono}';margin:0}}table{{border-collapse:collapse;font-size:32px;margin:30px auto}}td,th{{border-bottom:2px solid {ink}55;padding:14px 46px;text-align:left}}li{{font-size:36px;margin:26px 0}}{css}</style><h1>{E(title)}</h1>{body}"""
def text(x, y, s, size=26, fill='', anchor='middle'): return f'<text x="{x:.0f}" y="{y:.0f}" font-size="{size}" text-anchor="{anchor}" fill="{fill}">{E(s)}</text>'
def svg(body): return f'<svg width="1150" height="560" style="font-family:inherit">{body}</svg>'

def svg_bars(theme, names, cols, series, horizontal, print_values=True, unit=''):
    bg, ink, acc, *_ = theme; top = max(v for c in cols for v in c); n, k = len(names), len(cols); b = ''
    if horizontal:
        h = 440 / n
        for i, m in enumerate(names):
            y = 30 + i * h; w = 700 * cols[0][i] / top
            b += f'<rect x="250" y="{y:.0f}" width="{w:.0f}" height="{h*.62:.0f}" fill="{acc[0]}"/>' + text(236, y + h * .4, m, 26, ink, 'end') + (text(262 + w, y + h * .4, written(cols[0][i], unit), 26, ink, 'start') if print_values else '')
        return svg(b)
    slot = 1000 / n; bw = slot * .7 / k
    for i, m in enumerate(names):
        for j in range(k):
            h = 380 * cols[j][i] / top; x = 90 + i * slot + slot * .15 + j * bw
            b += f'<rect x="{x:.0f}" y="{450-h:.0f}" width="{bw-6:.0f}" height="{h:.0f}" fill="{acc[j]}"/>' + (text(x + bw / 2 - 3, 440 - h, written(cols[j][i], unit), 24, ink) if print_values else '')
        b += text(90 + i * slot + slot / 2, 488, m, 26, ink)
    b += f'<line x1="80" y1="451" x2="1100" y2="451" stroke="{ink}" stroke-width="2"/>'
    if series: b += ''.join(f'<rect x="{380+j*260}" y="516" width="24" height="24" fill="{acc[j]}"/>' + text(414 + j * 260, 537, s, 24, ink, 'start') for j, s in enumerate(series))
    return svg(b)
def svg_line(theme, names, vals, unit, print_values):
    _, ink, acc, *_ = theme; lo, hi = min(vals), max(vals); b = ''; pts = []
    for i, (m, v) in enumerate(zip(names, vals)):
        x = 140 + i * 900 / max(1, len(names) - 1); y = 420 - 330 * (v - lo * .6) / (hi - lo * .6); pts.append((x, y)); b += text(x, 490, m, 26, ink) + f'<circle cx="{x:.0f}" cy="{y:.0f}" r="8" fill="{acc[0]}"/>'
        if print_values: b += text(x, y - 20, written(v, unit), 26, ink)
    b += '<polyline fill="none" stroke-width="5" stroke="%s" points="%s"/>' % (acc[0], ' '.join(f'{x:.0f},{y:.0f}' for x, y in pts))
    return svg(b + f'<line x1="90" y1="450" x2="1100" y2="450" stroke="{ink}" stroke-width="2"/><line x1="90" y1="40" x2="90" y2="450" stroke="{ink}" stroke-width="2"/>' + ('' if print_values else ''.join(text(80, 450 - i * 100, str(i * 10), 22, ink, 'end') for i in range(5))))
def svg_pie(theme, names, vals):
    import math
    bg, ink, acc, *_ = theme; a = -math.pi / 2; b = ''
    for i, (m, v) in enumerate(zip(names, vals)):
        e = a + 2 * math.pi * v / 100; p = lambda t, r: (380 + r * math.cos(t), 270 + r * math.sin(t))
        (x0, y0), (x1, y1), (tx, ty) = p(a, 230), p(e, 230), p((a + e) / 2, 150)
        b += f'<path d="M380 270L{x0:.1f} {y0:.1f}A230 230 0 {int(v>50)} 1 {x1:.1f} {y1:.1f}Z" fill="{acc[i]}" stroke="{bg}" stroke-width="3"/>' + text(tx, ty + 9, f'{v} %', 26, '#fff' if sum(int(acc[i][k:k+2], 16) for k in (1, 3, 5)) < 460 else '#111') + f'<rect x="740" y="{140+i*62}" width="28" height="28" fill="{acc[i]}"/>' + text(784, 164 + i * 62, m, 28, ink, 'start'); a = e
    return svg(b)
def mpl(theme, title, kind, names, cols, series, unit, path, horizontal=False):
    bg, ink, acc, font, *_ = theme
    with plt.rc_context({'font.family': [font, 'DejaVu Sans'], 'text.color': ink, 'axes.labelcolor': ink, 'xtick.color': ink, 'ytick.color': ink, 'axes.edgecolor': ink, 'font.size': 17}):
        f, ax = plt.subplots(figsize=(12.8, 7.2), dpi=100, facecolor=bg); ax.set_facecolor(bg); ax.set_title(title, fontsize=27, pad=18)
        if kind == 'line': ax.plot(names, cols[0], marker='o', lw=3, color=acc[0]); [ax.annotate(written(v, unit), (i, v), textcoords='offset points', xytext=(0, 14), ha='center') for i, v in enumerate(cols[0])]; ax.margins(.12, .2)
        elif kind == 'blind': ax.plot(names, cols[0], marker='o', lw=3, color=acc[0]); ax.grid(alpha=.3)
        else:
            for j, c in enumerate(cols):
                xs = [i + (j - (len(cols) - 1) / 2) * .38 for i in range(len(names))]; w = .36 if len(cols) > 1 else .6
                bars = ax.barh(xs, c, w, color=acc[j]) if horizontal else ax.bar(xs, c, w, color=acc[j], label=series[j] if series else None); ax.bar_label(bars, [written(v, unit) for v in c], padding=4)
            (ax.set_yticks if horizontal else ax.set_xticks)(range(len(names)), names); ax.margins(.12 if horizontal else .05, .05 if horizontal else .12)
            if horizontal: ax.invert_yaxis()
            if series: ax.legend(facecolor=bg, edgecolor=ink)
        for s in ('top', 'right'): ax.spines[s].set_visible(False)
        f.savefig(path); plt.close(f)

def mathml(tex):
    """The few constructions the sets use, as MathML, with the reading a person would accept."""
    out, i = [], 0
    def group(s, i):
        if s[i] != '{': return s[i], i + 1
        d, j = 1, i + 1
        while d: d += {'{': 1, '}': -1}.get(s[j], 0); j += 1
        return s[i + 1:j - 1], j
    while i < len(tex):
        c = tex[i]
        if tex.startswith('\\frac', i): a, i = group(tex, i + 5); b, i = group(tex, i); out.append(f'<mfrac><mrow>{mathml(a)}</mrow><mrow>{mathml(b)}</mrow></mfrac>'); continue
        if tex.startswith('\\sqrt', i): a, i = group(tex, i + 5); out.append(f'<msqrt>{mathml(a)}</msqrt>'); continue
        if tex.startswith('\\pi', i): out.append('<mi>π</mi>'); i += 3; continue
        if c in '^_': a, i = group(tex, i + 1); out.append(f'<{"msup" if c == "^" else "msub"}>{out.pop()}<mrow>{mathml(a)}</mrow></{"msup" if c == "^" else "msub"}>'); continue
        if c.isdigit():
            j = i
            while j < len(tex) and tex[j].isdigit(): j += 1
            out.append(f'<mn>{tex[i:j]}</mn>'); i = j; continue
        if c.isalpha(): out.append(f'<mi>{c}</mi>')
        elif c != ' ': out.append(f'<mo>{"−" if c == "-" else c}</mo>')
        i += 1
    return ''.join(out)

moments, htmls = [], {}
def add(kind, i, theme, body, truth, title='', before=None, said=None):
    m = f'{name[0]}-{kind}-{i:02d}'
    if isinstance(body, str): htmls[m] = page(theme, title, body)
    if before: htmls[m + '-before'] = page(theme, title, before)
    moments.append(dict(id=m, type=kind, lang='es', image=f'{m}.png', **({'before': f'{m}-before.png'} if before else {}), title=title, said=said if said is not None else '', **truth))
def speech(names, vals, unit, i):
    """none: no transcript. points: names nothing. one: says one figure. all: says them all."""
    mode = ['points', 'none', 'one', 'points', 'all'][i % 5]; w = lambda v: str(v).replace('.', ',')
    u = {'%': ' por ciento', 'ms': ' milisegundos', '€': ' euros'}.get(unit, '')
    said = {'none': '', 'points': 'Como podéis ver, aquí tenemos los resultados, y la diferencia es evidente.', 'one': f'Fijaos en que {names[0]} tiene {w(vals[0])}{u}, y mirad los demás.', 'all': 'Vamos a leerlos. ' + '. '.join(f'{m}, {w(v)}{u}' for m, v in zip(names, vals)) + '.'}[mode]
    return mode, said, {'one': [names[0]], 'all': list(names)}.get(mode, [])
for kind, count in S['n'].items():
    for i in range(count):
        theme = THEMES[i % len(THEMES)]; use_mpl = (i // len(THEMES)) % 2 == 1; m = f'{name[0]}-{kind}-{i:02d}'
        if kind in ('bars', 'hbars', 'line', 'blind'):
            title, unit, names = S['bars'][(i + {'bars': 0, 'hbars': 1, 'line': 2, 'blind': 3}[kind]) % len(S['bars'])]
            if kind == 'bars' and i % 4 == 3: names = names[:2]
            vals = draw_values(len(names), unit, simple=True); mode, said, spoken = speech(names, vals, unit, i)
            truth = dict(speech=mode, spoken=spoken, answer=[dict(type='chart', printed=kind != 'blind', rows=[dict(label=n, series=None, value=v, unit=unit, written=written(v, unit)) for n, v in zip(names, vals)])])
            if kind == 'blind': truth |= dict(speech='points', spoken=[]); said = 'Como veis en la gráfica, la evolución es clara.'
            if use_mpl: mpl(theme, title, 'line' if kind == 'line' else 'blind' if kind == 'blind' else 'bars', names, [vals], None, unit, out / f'{m}.png', kind == 'hbars'); add(kind, i, theme, None, truth, title, said=said)
            else: add(kind, i, theme, svg_line(theme, names, vals, unit, kind == 'line') if kind in ('line', 'blind') else svg_bars(theme, names, [vals], None, kind == 'hbars', True, unit), truth, title, said=said)
        elif kind == 'grouped':
            title, unit, names, series = S['grouped'][i % len(S['grouped'])]; cols = [draw_values(len(names), unit) for _ in series]
            truth = dict(speech='points', spoken=[], answer=[dict(type='chart', printed=True, rows=[dict(label=n, series=s, value=cols[j][k], unit=unit, written=written(cols[j][k], unit)) for k, n in enumerate(names) for j, s in enumerate(series)])])
            if use_mpl: mpl(theme, title, 'bars', names, cols, series, unit, out / f'{m}.png'); add(kind, i, theme, None, truth, title, said='Aquí veis la comparación.')
            else: add(kind, i, theme, svg_bars(theme, names, cols, series, False, True, unit), truth, title, said='Aquí veis la comparación.')
        elif kind == 'pie':
            title, _, names = S['bars'][(i + 1) % len(S['bars'])]; names = names[:4]; cut = sorted(R.sample(range(12, 90, 7), len(names) - 1)); vals = [b - a for a, b in zip([0] + cut, cut + [100])]
            add(kind, i, theme, svg_pie(theme, names, vals), dict(speech='points', spoken=[], answer=[dict(type='chart', printed=True, rows=[dict(label=n, series=None, value=v, unit='%', written=f'{v} %') for n, v in zip(names, vals)])]), title, said='El reparto queda así.')
        elif kind == 'table':
            title, head, names, units = S['table'][i % len(S['table'])]; cols = [draw_values(len(names), u) for u in units]
            rows = ''.join(f'<tr><td>{E(n)}' + ''.join(f'<td>{E(written(c[k], u))}' for c, u in zip(cols, units)) for k, n in enumerate(names))
            css = ['', '<style>td,th{border:2px solid currentColor!important}</style>', '<style>td,th{border:0!important}th{border-bottom:3px solid!important}</style>'][i % 3]
            add(kind, i, theme, css + '<table><tr>' + ''.join(f'<th>{E(h)}' for h in head) + rows + '</table>', dict(speech='points', spoken=[], answer=[dict(type='table', printed=True, head=head, rows=[dict(label=n, series=h, unit=u, value=c[k], written=written(c[k], u)) for k, n in enumerate(names) for h, c, u in zip(head[1:], cols, units)])]), title, said='En esta tabla tenéis los datos.')
        elif kind == 'formula':
            t = S['formula'][i % len(S['formula'])]; add(kind, i, theme, f'<div style="font-size:{60 if i%2 else 80}px;text-align:center;margin-top:120px"><math>{mathml(t)}</math></div>', dict(speech='points', tex=t), ['Definición', 'Ecuación', 'Fórmula'][i % 3], said='La fórmula es la que veis aquí.')
        elif kind == 'edit':
            lang, lines, k, new = S['edit'][i % len(S['edit'])]; after = [new if q == k else l for q, l in enumerate(lines)]
            add(kind, i, theme, f'<pre>{E(chr(10).join(after))}</pre>', dict(speech='points', lines=after, change=[lines[k].strip(), new.strip()]), '', before=f'<pre>{E(chr(10).join(lines))}</pre>', said='Y ahora, si cambiamos esto, el resultado es otro.')
        elif kind == 'code': lang, lines = S['code'][i % len(S['code'])]; add(kind, i, theme, f'<pre>{E(chr(10).join(lines))}</pre>', dict(speech='points', lines=lines), '', said='Este es el código que vamos a usar.')
        elif kind == 'console': lines = S['console'][i % len(S['console'])]; add(kind, i, theme, f'<pre style="background:#000;color:#ddd;padding:30px;height:560px">{E(chr(10).join(lines))}</pre>', dict(speech='points', lines=lines), '', said='Lo ejecutamos y mirad lo que sale.')
        elif kind == 'diagram':
            title, nodes = S['diagram'][i % len(S['diagram'])]; w = 1100 / len(nodes); a = theme[2][0]; b = f'<defs><marker id="a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="{theme[1]}"/></marker></defs>'
            for k, n in enumerate(nodes):
                x = 20 + k * w; b += f'<rect x="{x:.0f}" y="180" width="{w-70:.0f}" height="120" rx="10" fill="none" stroke="{a}" stroke-width="4"/>' + text(x + (w - 70) / 2, 249, n, 25, theme[1]) + (f'<line x1="{x+w-66:.0f}" y1="240" x2="{x+w-4:.0f}" y2="240" stroke="{theme[1]}" stroke-width="4" marker-end="url(#a)"/>' if k < len(nodes) - 1 else '')
            add(kind, i, theme, svg(b), dict(speech='points', items=nodes), title, said='El proceso es este que tenéis en pantalla.')
        elif kind == 'bullets':
            title, items = S['bullets'][i % len(S['bullets'])]; mode = ['points', 'part'][i % 2]
            add(kind, i, theme, '<ul>' + ''.join(f'<li>{E(x)}' for x in items) + '</ul>', dict(speech=mode, items=items, spoken=[items[0]] if mode == 'part' else []), title, said='Aquí tenéis los puntos principales.' if mode == 'points' else f'El primero es {items[0][0].lower() + items[0][1:]}. Los otros los tenéis ahí.')
(out / 'html').mkdir(exist_ok=True)
for k, v in htmls.items(): (out / 'html' / f'{k}.html').write_text(v)
subprocess.run(['node', str(Path(__file__).with_name('shoot.mjs')), str(out)], check=True)
def compress(p):
    crf = {'dev': 28, 'validation': 30, 'final': 30}[name]
    v = subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-vf', 'format=yuv420p', '-c:v', 'libx264', '-crf', str(crf), '-f', 'h264', '-'], capture_output=True, check=True).stdout
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'h264', '-i', '-', '-frames:v', '1', p], input=v, check=True)
with ThreadPoolExecutor(4) as p: list(p.map(compress, sorted(out.glob('*.png'))))
json.dump(moments, open(out / 'moments.json', 'w'), ensure_ascii=False, indent=1); print(name, len(moments), 'moments')
