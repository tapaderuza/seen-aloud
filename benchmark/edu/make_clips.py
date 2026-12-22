#!/usr/bin/env python3
"""
Builds the lecture clips: slides drawn with Pillow, speech from SVOX Pico, video with ffmpeg.
Needs: pillow, ffmpeg, pico2wave (apt: libttspico-utils), and the fonts listed in draw.py.
Usage: python3 benchmark/edu/make_clips.py [id-prefix ...]
"""
import json, os, subprocess, sys, tempfile, wave
from concurrent.futures import ThreadPoolExecutor
from clips import CLIPS as FIXED
from holdout import HOLDOUT

CLIPS = FIXED + HOLDOUT
from draw import Slide

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'clips')
RATE = 16000

def ts(t):
    return '%02d:%02d:%06.3f' % (t // 3600, t % 3600 // 60, t % 60)

def speak(text, lang, path):
    subprocess.run(['pico2wave', '-l', 'es-ES' if lang == 'es' else 'en-GB', '-w', path, text], check=True)
    with wave.open(path) as w:
        data = w.readframes(w.getnframes())
    # Pico pads each line with silence; keep the speech so the timeline is exact.
    import array
    a = array.array('h', data)
    loud = [i for i in range(0, len(a), 80) if abs(a[i]) > 200]
    a = a[max(0, loud[0] - 400): loud[-1] + 800]
    return a

def build(c, OUT=OUT, pitch=None):
    import array
    with tempfile.TemporaryDirectory() as tmp:
        pcm = array.array('h', [0] * int(.4 * RATE))
        cues, slides = [], []
        for k, (draw, lines) in enumerate(c['blocks']):
            start = 0 if k == 0 else len(pcm) / RATE
            s = Slide(c['style']['size'], c['style']['theme'], c['style']['font'])
            draw(s)
            s.im.save(f'{tmp}/{k}.png')
            slides.append(start)
            for n, line in enumerate(lines):
                if isinstance(line, tuple):
                    pcm.extend([0] * int(line[1] * RATE)); continue
                a = speak(line, c['lang'], f'{tmp}/s.wav')
                t0 = len(pcm) / RATE
                pcm.extend(a)
                cues.append((t0, len(pcm) / RATE, line))
        duration = len(pcm) / RATE
        with wave.open(f'{tmp}/a.wav', 'wb') as w:
            w.setnchannels(1); w.setsampwidth(2); w.setframerate(RATE); w.writeframes(pcm.tobytes())
        with open(f'{tmp}/list.txt', 'w') as f:
            for k, st in enumerate(slides):
                end = slides[k + 1] if k + 1 < len(slides) else duration
                f.write(f"file '{tmp}/{k}.png'\nduration {end - st:.3f}\n")
            f.write(f"file '{tmp}/{len(slides) - 1}.png'\n")
        cmd = ['ffmpeg', '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', f'{tmp}/list.txt', '-i', f'{tmp}/a.wav']
        W, H = c['style']['size']
        if c.get('webcam'):
            cmd += ['-f', 'lavfi', '-i', f'testsrc2=s={W // 6}x{H // 6}:r=10', '-filter_complex', f'[0:v]fps=10[b];[b][2:v]overlay=W-w-20:H-h-60,format=yuv420p[v]', '-map', '[v]', '-map', '1:a']
        else:
            cmd += ['-vf', 'fps=10,format=yuv420p']
        if pitch:
            cmd += ['-af', f'asetrate={round(RATE * pitch)},aresample=44100,atempo={1 / pitch:.4f},alimiter=limit=0.9']
        cmd += ['-t', f'{duration:.3f}', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '28', '-c:a', 'aac', '-b:a', '48k', '-movflags', '+faststart', f"{OUT}/{c['id']}.mp4"]
        subprocess.run(cmd, check=True)
        with open(f"{OUT}/{c['id']}.vtt", 'w', encoding='utf-8') as f:
            f.write('WEBVTT\n\n' + '\n'.join(f'{ts(a)} --> {ts(b)}\n{t}\n' for a, b, t in cues))
        return dict(id=c['id'], split=c['split'], category=c['category'], lang=c['lang'], style=c['style'], duration=round(duration, 3),
                    slides=[round(x, 3) for x in slides], speech=[[round(a, 3), round(b, 3)] for a, b, _ in cues],
                    transcript=' '.join(t for _, _, t in cues), facts=c['facts'], spoken=c['spoken'], numbers=c['numbers'], derived=c['derived'],
                    **({'note': c['note']} if 'note' in c else {}))

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    want = sys.argv[1:]
    with ThreadPoolExecutor(4) as pool:
        done = list(pool.map(build, [c for c in CLIPS if not want or any(c['id'].startswith(w) for w in want)]))
    if not want:
        json.dump(dict(license='CC0-1.0', note='Synthetic lecture clips. Every name and figure is invented.', clips=done),
                  open(os.path.join(HERE, 'clips.json'), 'w'), ensure_ascii=False, indent=1)
    print(len(done), 'clips,', round(sum(d['duration'] for d in done)), 'seconds')
