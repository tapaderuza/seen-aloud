"""What the app would say about real slides, word by word against the text of the deck.
Usage: python3 benchmark/ocr/lines.py <folder> <engine> [-v]
A line is false here when it holds a figure that the slide does not have, or a word that nobody wrote.
Text inside pictures is not in the PDF, so a flagged word can still be right: `-v` lists them to be looked at."""
import json, re, sys, unicodedata
from collections import Counter
folder, engine = sys.argv[1:3]; V = '-v' in sys.argv
truth = {s['id']: s for s in json.load(open(f'{folder}/truth.json'))}; read = json.load(open(f'{folder}/{engine}.json'))
flat = lambda t: ''.join(c for c in unicodedata.normalize('NFD', t.lower().replace('−', '-')) if not unicodedata.combining(c))
words = lambda t: re.findall(r'\d+(?:[.,:]\d+)*|[^\W\d_]+', flat(t))
OWN = set(words('gráfico de barras línea sectores con ejes eje horizontal desde hasta no se han podido leer los valores están escritos la barra más larga es corta valor alto bajo diferencia puntos porcentuales porcentual sube baja del al menos más tabla filas columnas código python java javascript sql consola líneas define fórmula en pantalla igual a por entre todo diagrama elementos también cuadrado cubo menor mayor que aproximadamente raíz mitad tercera cuarta quinta décima parte doble triple multiplicado'))
C = Counter(); kinds = Counter()
for i, r in read.items():
    bag = Counter(words(' '.join(w['text'] for w in truth[i]['words']))); joined = ''.join(words(' '.join(w['text'] for w in truth[i]['words'])))
    odd = [w for w in words(r['text']) if not bag[w] and w not in OWN and w not in joined]
    counted = re.findall(r'(\d+) (?:filas|líneas|elementos)', r['text']); odd = [w for w in odd if w not in counted]
    st = r['status']; kinds[(r['kind'], st)] += 1; C[st] += 1; C['words told ' + st] += len(words(r['text']))
    n = [w for w in odd if w[0].isdigit()]; C['odd words ' + st] += len(odd); C['odd figures ' + st] += len(n); C['lines with odd ' + st] += bool(odd); C['lines with odd figure ' + st] += bool(n)
    if V and odd and st == 'supported': print(i, r['kind'], odd, '|', r['text'][:160])
print(engine, dict(C)); print({f'{k} {s}': v for (k, s), v in sorted(kinds.items())})
print('issues', Counter(x.split(':')[0] for r in read.values() if r['status'] == 'review' for x in set(y.split(':')[0] for y in r['issues'])).most_common(8))
