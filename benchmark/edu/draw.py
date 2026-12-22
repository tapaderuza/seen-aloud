"""Drawing helpers for the synthetic lecture clips. Everything here is original and CC0."""
import math, random
from PIL import Image, ImageDraw, ImageFont

FONTS = {
    'inter': ('/usr/share/fonts/opentype/inter/Inter-Regular.otf', '/usr/share/fonts/opentype/inter/Inter-Bold.otf'),
    'dejavu': ('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'),
    'serif': ('/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf'),
    'free': ('/usr/share/fonts/truetype/freefont/FreeSans.ttf', '/usr/share/fonts/truetype/freefont/FreeSansBold.ttf'),
    'mono': ('/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf'),
}
THEMES = {
    'light': dict(bg='#ffffff', ink='#1c2430', soft='#6b7480', bars=['#2f6db5', '#e08a1e', '#3c9a5f', '#b8475a', '#7a5bb0', '#4aa3a8']),
    'cream': dict(bg='#faf5e9', ink='#33291c', soft='#85765f', bars=['#8c3b2e', '#c98b2b', '#4f6b3a', '#355c7d', '#7d5a7a', '#a0522d']),
    'dark': dict(bg='#161b24', ink='#f2f4f7', soft='#9aa4b2', bars=['#5aa9f0', '#f3b04c', '#6fcf97', '#ef7b8a', '#b49af0', '#5fd0d3']),
    'navy': dict(bg='#0d2846', ink='#ffffff', soft='#b5c5d8', bars=['#ffcc4d', '#5cc8ff', '#ff8a65', '#9be08f', '#d0b3ff', '#ffffff']),
    'grey': dict(bg='#e9ecef', ink='#212529', soft='#8a929a', bars=['#495057', '#868e96', '#343a40', '#adb5bd', '#5c636a', '#6c757d']),
}

class Slide:
    def __init__(s, size, theme, font):
        s.W, s.H = size
        s.t = THEMES[theme]
        s.f = FONTS[font]
        s.im = Image.new('RGB', size, s.t['bg'])
        s.d = ImageDraw.Draw(s.im)
        s.u = s.H / 540

    def font(s, px, bold=False, face=None):
        return ImageFont.truetype((FONTS[face] if face else s.f)[1 if bold else 0], round(px * s.u))

    def text(s, x, y, txt, px, fill=None, bold=False, anchor='la', face=None):
        s.d.text((x * s.W, y * s.H), txt, font=s.font(px, bold, face), fill=fill or s.t['ink'], anchor=anchor)

    def title(s, txt, footer=None):
        s.text(.06, .07, txt, 34, bold=True)
        if footer:
            s.text(.06, .955, footer, 13, fill=s.t['soft'], anchor='lm')

    def bullets(s, items, y=.27, px=24, step=.125):
        for i, it in enumerate(items):
            cy = y + i * step
            r = 4 * s.u
            s.d.ellipse([.07 * s.W - r, cy * s.H - r, .07 * s.W + r, cy * s.H + r], fill=s.t['bars'][0])
            s.text(.095, cy, it, px, anchor='lm')

    def bars(s, cats, vals, unit='', horizontal=False, base=0, labels=True, fmt=str, one_color=False, axis=None, value_text=None):
        top = max(vals)
        n = len(vals)
        x0, x1, y0, y1 = .12, .92, .26, .82
        label = lambda i: (value_text[i] if value_text else fmt(vals[i]) + unit)
        color = lambda i: s.t['bars'][0 if one_color else i % 6]
        if horizontal:
            x0 = .30
            step = (y1 - y0) / n
            for i, (c, v) in enumerate(zip(cats, vals)):
                a = y0 + step * (i + .2); b = y0 + step * (i + .8)
                L = (v - base) / (top - base) * (x1 - x0 - .12)
                s.d.rectangle([x0 * s.W, a * s.H, (x0 + L) * s.W, b * s.H], fill=color(i))
                s.text(x0 - .02, (a + b) / 2, c, 20, anchor='rm')
                if labels: s.text(x0 + L + .012, (a + b) / 2, label(i), 20, bold=True, anchor='lm')
            return
        step = (x1 - x0) / n
        width = min(.62, .18 / step)
        if axis:
            for v in axis:
                yy = y1 - (v - base) / (top - base) * (y1 - y0 - .06)
                s.d.line([x0 * s.W, yy * s.H, x1 * s.W, yy * s.H], fill=s.t['soft'], width=1)
                s.text(x0 - .012, yy, fmt(v), 14, fill=s.t['soft'], anchor='rm')
        for i, (c, v) in enumerate(zip(cats, vals)):
            cx = x0 + step * (i + .5)
            L = (v - base) / (top - base) * (y1 - y0 - .06)
            s.d.rectangle([(cx - step * width / 2) * s.W, (y1 - L) * s.H, (cx + step * width / 2) * s.W, y1 * s.H], fill=color(i))
            if labels: s.text(cx, y1 - L - .012, label(i), 22, bold=True, anchor='mb')
            s.text(cx, y1 + .02, c, 19, anchor='mt')
        s.d.line([x0 * s.W, y1 * s.H, x1 * s.W, y1 * s.H], fill=s.t['ink'], width=2)

    def line(s, cats, series, ticks, fmt=str):
        x0, x1, y0, y1 = .12, .92, .26, .82
        lo, hi = ticks[0], ticks[-1]
        Y = lambda v: (y1 - (v - lo) / (hi - lo) * (y1 - y0)) * s.H
        X = lambda i: (x0 + (x1 - x0) * (i + .5) / len(cats)) * s.W
        for v in ticks:
            s.d.line([x0 * s.W, Y(v), x1 * s.W, Y(v)], fill=s.t['soft'], width=1)
            s.text(x0 - .012, Y(v) / s.H, fmt(v), 16, anchor='rm')
        for i, c in enumerate(cats): s.text(X(i) / s.W, y1 + .02, c, 17, anchor='mt')
        for k, vals in enumerate(series):
            s.d.line([(X(i), Y(v)) for i, v in enumerate(vals)], fill=s.t['bars'][k], width=round(4 * s.u))

    def pie(s, cats, vals):
        a = -90; box = [.08 * s.W, .28 * s.H, .08 * s.W + .55 * s.H, .83 * s.H]
        for i, v in enumerate(vals):
            b = a + 360 * v / sum(vals)
            s.d.pieslice(box, a, b, fill=s.t['bars'][i]); a = b
            y = .34 + i * .11
            s.d.rectangle([.55 * s.W, (y - .02) * s.H, .575 * s.W, (y + .02) * s.H], fill=s.t['bars'][i])
            s.text(.59, y, f'{cats[i]}: {v} %', 22, anchor='lm')

    def table(s, header, rows, band=True, rules=False, px=20):
        n = len(header); x0, x1, y0 = .07, .93, .26; h = min(.1, .6 / (len(rows) + 1))
        xs = [x0 + (x1 - x0) * (0 if i == 0 else .28 + .72 * (i - 1) / max(1, n - 1)) + .015 for i in range(n)]
        if band: s.d.rectangle([x0 * s.W, y0 * s.H, x1 * s.W, (y0 + h) * s.H], fill=s.t['bars'][0])
        for r, row in enumerate([header] + rows):
            cy = y0 + h * (r + .5)
            for x, c in zip(xs, row):
                s.text(x, cy, c, px, bold=r == 0, fill=(s.t['bg'] if r == 0 and band else None), anchor='lm')
            if rules: s.d.line([x0 * s.W, (y0 + h * (r + 1)) * s.H, x1 * s.W, (y0 + h * (r + 1)) * s.H], fill=s.t['soft'], width=1)

    def formula(s, lines, px=46):
        for i, l in enumerate(lines): s.text(.5, .42 + i * .18, l, px, anchor='mm', face='serif')

    def fraction(s, left, num, den, px=40):
        s.text(.42, .5, left, px, anchor='rm', face='serif')
        s.text(.56, .43, num, px, anchor='mm', face='serif'); s.text(.56, .58, den, px, anchor='mm', face='serif')
        s.d.line([.45 * s.W, .505 * s.H, .67 * s.W, .505 * s.H], fill=s.t['ink'], width=3)

    def code(s, lines, px=21, y=.24):
        for i, l in enumerate(lines): s.text(.08, y + i * .078, l, px, face='mono')

    def flow(s, boxes, vertical=False, outline=False):
        n = len(boxes)
        for i, b in enumerate(boxes):
            if vertical: x, y, w, h = .36, .25 + i * .17, .28, .115
            else: x, y, w, h = .05 + i * (.9 / n), .43, .9 / n - .055, .17
            r = [x * s.W, y * s.H, (x + w) * s.W, (y + h) * s.H]
            s.d.rectangle(r, fill=None if outline else s.t['bars'][0], outline=s.t['ink'] if outline else None, width=3)
            s.text(x + w / 2, y + h / 2, b, 19, bold=True, fill=s.t['ink'] if outline else s.t['bg'], anchor='mm')
            if i < n - 1:
                if vertical: p = [((x + w / 2) * s.W, (y + h) * s.H), ((x + w / 2) * s.W, (y + .17) * s.H)]
                else: p = [((x + w) * s.W, (y + h / 2) * s.H), ((x + .9 / n) * s.W, (y + h / 2) * s.H)]
                s.d.line(p, fill=s.t['ink'], width=3)
                ex, ey = p[1]
                s.d.polygon([(ex, ey), (ex - 9, ey - 6), (ex - 9, ey + 6)] if not vertical else [(ex, ey), (ex - 6, ey - 9), (ex + 6, ey - 9)], fill=s.t['ink'])

    def app(s, menu, fields, button):
        s.d.rectangle([0, 0, s.W, .08 * s.H], fill=s.t['bars'][0])
        for i, m in enumerate(menu): s.text(.03 + i * .13, .04, m, 18, fill='#ffffff', anchor='lm')
        for i, (k, v) in enumerate(fields):
            y = .25 + i * .14
            s.text(.1, y, k, 20, anchor='lm')
            s.d.rectangle([.38 * s.W, (y - .045) * s.H, .85 * s.W, (y + .045) * s.H], outline=s.t['soft'], width=2)
            s.text(.4, y, v, 20, anchor='lm')
        s.d.rectangle([.66 * s.W, .82 * s.H, .85 * s.W, .92 * s.H], fill=s.t['bars'][2])
        s.text(.755, .87, button, 20, fill='#ffffff', bold=True, anchor='mm')

    def photo(s, seed=1):
        """A camera-like picture with no text: smooth colour noise."""
        rnd = random.Random(seed)
        small = Image.new('RGB', (24, 14))
        small.putdata([(rnd.randint(40, 200), rnd.randint(40, 180), rnd.randint(30, 160)) for _ in range(24 * 14)])
        s.im.paste(small.resize((s.W, s.H), Image.BICUBIC), (0, 0))
        s.d = ImageDraw.Draw(s.im)
