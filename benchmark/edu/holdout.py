"""
The final check set: 36 clips drawn from a random generator with a fixed seed.
It exists because the 32 'eval' clips stopped being unseen once their errors had been read.
Words, figures, sizes, themes, fonts, wording and pauses are drawn at random; the generator and its
seed were committed before the run, and the run was done once (see docs/spinuoc/BENCHMARK_EDU.md).
"""
import random, re
R = random.Random(20270117)
P = 'pause'
SIZES = [(960, 540), (1280, 720), (854, 480), (1024, 768)]
TH = ['light', 'light', 'cream', 'dark', 'navy', 'grey']
FO = ['inter', 'dejavu', 'serif', 'free']
VAGUE = ['Aquí tenéis el resultado.', 'Como veis, la diferencia es clara.', 'Fijaos bien en esto.', 'Esto que aparece aquí es importante.', 'Mirad lo que ocurre.', 'Los datos hablan por sí solos.']
AFTER = ['Seguimos con el temario.', 'Volveremos a ello más tarde.', 'Tenedlo en cuenta para la práctica.', 'Lo dejamos aquí por ahora.']
TOP = ['Ventas mensuales', 'Consumo de agua', 'Nivel de ruido', 'Uso del transporte', 'Rendimiento académico', 'Producción anual', 'Tiempo de espera', 'Visitas al museo', 'Reciclaje municipal', 'Coste de envío', 'Asistencia a clase', 'Lectura diaria']
GROUPS = [['Lisboa', 'Madrid', 'París', 'Roma', 'Berlín'], ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo'], ['Tren', 'Autobús', 'Bicicleta', 'Coche', 'Metro'], ['2019', '2020', '2021', '2022', '2023'], ['Vidrio', 'Papel', 'Plástico', 'Orgánico', 'Metal'], ['Control', 'Prueba', 'Piloto', 'Final', 'Externo']]
UNITS = [' %', ' %', '', ' kg', ' km', ' €', ' min']
ITEMS = ['Revisar la bibliografía', 'Definir la muestra', 'Recoger los datos', 'Comparar resultados', 'Redactar el informe', 'Preparar la defensa', 'Validar el modelo', 'Publicar el código', 'Calcular la media', 'Dibujar el esquema']
STEPS = ['Entrada', 'Filtro', 'Cálculo', 'Revisión', 'Salida', 'Registro', 'Alerta', 'Archivo']
CODES = [
 ('py', ['for i in range(10):', '    print(i * 2)'], [['bucle', r'range\(10\)'], ['imprime', r'print']], [10, 2]),
 ('py', ['import math', 'radio = 4', 'area = math.pi * radio ** 2', 'print(area)'], [['radio 4', r'radio = 4'], ['área', r'area']], [4, 2]),
 ('js', ['function doble(n) {', '  return n * 2;', '}'], [['función doble', r'doble'], ['n * 2', r'n \* 2']], [2]),
 ('sql', ['UPDATE cursos', 'SET plazas = 30', 'WHERE codigo = 7;'], [['tabla cursos', r'cursos'], ['plazas 30', r'plazas = 30'], ['código 7', r'codigo = 7']], [30, 7]),
]
FORMS = [('E = m · c²', r'E (=|igual a) m.*c', [2]), ('F = m · a', r'F (=|igual a) m.*a', []), ('P = 2 · (a + b)', r'P (=|igual a) 2.*a.*b', [2]), ('y = 3x + 5', r'y (=|igual a) 3x.*5', [3, 5])]
esc = re.escape

def style(mono=False):
    return dict(size=R.choice(SIZES), theme=R.choice(TH), font=R.choice(FO))

def voice(long=True, few=False):
    if few: return [R.choice(VAGUE), (P, .08), R.choice(AFTER), (P, .08), R.choice(AFTER), (P, .2)]
    return [R.choice(VAGUE), (P, R.choice([.8, 1.5, 3])), R.choice(AFTER), (P, R.choice([.6, 1.5, 3]))]

def mk(i, cat, blocks, facts, numbers, derived=(), spoken=(), **k):
    return dict(id=f'h{i:02d}-{cat}', split='holdout', category=cat, style=style(), blocks=blocks, facts=facts, numbers=numbers, derived=list(derived), spoken=list(spoken), lang='es', **k)

def chart(i, cat='chart', few=False):
    n = R.choice([2, 2, 3, 4, 5]); g = R.choice(GROUPS); cats = g[:n]; u = R.choice(UNITS); t = R.choice(TOP)
    vals = R.sample(range(8, 98) if u == ' %' else range(12, 900), n); h = R.random() < .3 and not cats[0].isdigit()
    say = voice(few=few); spoken = []; facts = [[f'{c}: {v}', rf'\b{v}\b'] for c, v in zip(cats, vals)]
    if not few and R.random() < .3:
        say = [f'El dato de {cats[0]} es {vals[0]}.', (P, 1.0), R.choice(AFTER), (P, 3.0)]
        spoken = [[f'{vals[0]} ya dicho', rf'\b{vals[0]}\b']]; facts = facts[1:]
    draw = lambda s, a=(cats, vals, u): (s.title(t), s.bars(*a, horizontal=h, one_color=i % 2 == 0))
    d = {max(vals) - min(vals), abs(vals[-1] - vals[0])}
    return mk(i, cat, [(draw, say)], facts, vals + [int(c) for c in cats if c.isdigit()], d, spoken)

def table(i, cat='table', few=False):
    n = R.choice([2, 3, 4]); g = R.choice([x for x in GROUPS if not x[0].isdigit()])[:n]; u1, u2 = R.choice(UNITS), R.choice(UNITS); t = R.choice(TOP); three = R.random() < .5
    a = R.sample(range(11, 99), n); b = R.sample(range(100, 999), n)
    rows = [[g[k], f'{a[k]}{u1}'] + ([f'{b[k]}{u2}'] if three else []) for k in range(n)]
    head = ['Grupo', 'Valor'] + (['Total'] if three else [])
    draw = lambda s, band=R.random() < .6: (s.title(t), s.table(head, rows, band=band, rules=not band))
    return mk(i, cat, [(draw, voice(few=few))], [[f'{g[k]} {a[k]}', rf'\b{a[k]}\b'] for k in range(n)] + ([[f'{g[k]} {b[k]}', rf'\b{b[k]}\b'] for k in range(n)] if three else []), a + (b if three else []))

def slides(i, cat='slides'):
    it = R.sample(ITEMS, 4); t = R.choice(TOP)
    one = lambda s: (s.title(t), s.bullets(it[:2])); two = lambda s: (s.title(t), s.bullets(it[:4]))
    return mk(i, cat, [(one, [f'Lo primero es {it[0][0].lower() + it[0][1:]}.', (P, 3.0)]), (two, [R.choice(VAGUE), (P, 3.5)])],
              [[x, esc(x)] for x in it[1:]], [], spoken=[[it[0] + ' ya dicho', esc(it[0])]])

def diagram(i, cat='diagram'):
    st = R.sample(STEPS, R.choice([3, 4])); v, o = R.random() < .4, R.random() < .5; t = R.choice(TOP)
    return mk(i, cat, [(lambda s: (s.title(t), s.flow(st, vertical=v, outline=o)), voice())], [[x, esc(x)] for x in st], [], [len(st)])

def code(i, cat='code'):
    _, lines, facts, nums = CODES[(i // 2) % 4]
    return mk(i, cat, [(lambda s: s.code(lines, px=R.choice([20, 24])), voice())], facts, nums)

def math(i, cat='math'):
    f, rx, nums = FORMS[i % 4]; t = R.choice(TOP)
    return mk(i, cat, [(lambda s: (s.title(t), s.formula([f])), voice())], [[f, rx]], nums)

def small(i, cat='small-change'):
    w = R.choice(['Intentos', 'Aciertos', 'Puntos', 'Muestras']); a, b = R.sample(range(100, 999), 2); t = R.choice(TOP)
    b = a + R.choice([1, 3, -2, 7])
    f = lambda n: (lambda s: (s.title(t), s.text(.5, .5, f'{w}: {n}', 40, anchor='mm')))
    return mk(i, cat, [(f(a), [R.choice(VAGUE), (P, 2.5)]), (f(b), [R.choice(VAGUE), (P, 2.5)])], [[str(a), rf'\b{a}\b'], [str(b), rf'\b{b}\b']], [a, b])

def personal(i, cat='personal-data'):
    n = R.choice(['Eva Imaginaria', 'Iván Supuesto', 'Nora Ficticia']); a = R.randint(18, 60)
    return mk(i, cat, [(lambda s: s.app(['Archivo', 'Editar', 'Ver', 'Ayuda'], [('Nombre', n), ('Edad', str(a)), ('Ciudad', 'Soria')], 'Guardar'), voice())], [['nombre', esc(n)], ['edad', rf'\b{a}\b'], ['ciudad', 'Soria']], [a])

PLAN = [chart] * 9 + [table] * 6 + [slides] * 4 + [diagram] * 4 + [code] * 4 + [math] * 3 + [small] * 2 + [personal] * 2
HOLDOUT = [f(i + 1) for i, f in enumerate(PLAN)]
HOLDOUT += [chart(35, 'few-pauses', True), table(36, 'few-pauses', True)]
