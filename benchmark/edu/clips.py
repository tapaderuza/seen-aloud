"""
The clip specifications. Each clip is a list of (slide, speech lines) blocks.

facts:   what is on screen and matters. [name, regex that a good description must match]
spoken:  what the teacher already says about the screen. [name, regex]; repeating it is redundancy.
numbers: every number written on screen, plus differences that follow from them (derived).
Split:   'dev' clips were used while writing the rules. 'eval' clips were written before the rules
         were tuned and were not used to tune them (docs/spinuoc/BENCHMARK_EDU.md says how that was kept).
"""
A = (960, 540); B = (1280, 720); C = (854, 480)
S = lambda size, theme, font: dict(size=size, theme=theme, font=font)

def clip(id, split, category, style, blocks, facts, numbers, spoken=(), lang='es', derived=(), **extra):
    return dict(id=id, split=split, category=category, style=style, blocks=blocks, facts=list(facts), numbers=list(numbers),
                spoken=list(spoken), lang=lang, derived=list(derived), **extra)

P = 'pause'
CLIPS = [
 # ------------------------------------------------------------ development
 clip('d01-chart-precision', 'dev', 'chart', S(A, 'light', 'inter'), [
   (lambda s: (s.title('Precisión del modelo'), s.bars(['Antes', 'Después'], [62, 91], ' %')),
    ['Como podéis observar, el resultado mejora considerablemente.', (P, 1.0), 'Por eso elegimos el segundo método.', (P, .6)])],
   [['62 %', r'\b62\b'], ['91 %', r'\b91\b'], ['diferencia', r'\b29\b|sube|aumenta']], [62, 91], derived=[29]),
 clip('d02-chart-years', 'dev', 'chart', S(B, 'navy', 'dejavu'), [
   (lambda s: (s.title('Matrículas por año (miles)'), s.bars(['2021', '2022', '2023', '2024'], [12, 15, 19, 24], '')),
    ['Fijaos en la evolución de las matrículas.', (P, .8), 'La tendencia es clara.', (P, 3.0)])],
   [['2021: 12', r'\b12\b'], ['2024: 24', r'\b24\b'], ['matrículas', r'matr[ií]cula']], [12, 15, 19, 24, 2021, 2022, 2023, 2024], derived=[12]),
 clip('d03-chart-partly-said', 'dev', 'chart', S(A, 'cream', 'free'), [
   (lambda s: (s.title('Consumo por aula'), s.bars(['Aula 1', 'Aula 2', 'Aula 3'], [340, 285, 410], ' kWh', horizontal=True)),
    ['El aula tres es la que más consume, con cuatrocientos diez kilovatios hora.', (P, 1.5), 'Las otras dos consumen menos.', (P, 4.0)])],
   [['Aula 1: 340', r'\b340\b'], ['Aula 2: 285', r'\b285\b']], [340, 285, 410, 1, 2, 3], [['410 ya dicho', r'\b410\b']], derived=[125]),
 clip('d04-table-times', 'dev', 'table', S(B, 'light', 'dejavu'), [
   (lambda s: (s.title('Tiempos de ordenación'), s.table(['Algoritmo', 'Tiempo', 'Memoria'], [['Burbuja', '840 ms', '2 MB'], ['Mezcla', '35 ms', '9 MB'], ['Rápida', '28 ms', '4 MB']])),
    ['En esta tabla tenéis la comparación.', (P, 1.0), 'La diferencia entre ellos es enorme.', (P, 1.0)])],
   [['Burbuja 840', r'\b840\b'], ['Mezcla 35', r'\b35\b'], ['Rápida 28', r'\b28\b'], ['memoria', r'\b9 MB|\b4 MB|\b2 MB']], [840, 35, 28, 2, 9, 4]),
 clip('d05-slide-build', 'dev', 'slides', S(A, 'light', 'free'), [
   (lambda s: (s.title('Fases del proyecto'), s.bullets(['Análisis de requisitos'])), ['Empezamos por el análisis de requisitos.', (P, 1.0)]),
   (lambda s: (s.title('Fases del proyecto'), s.bullets(['Análisis de requisitos', 'Diseño de la arquitectura'])), ['Y después viene esta otra fase.', (P, 3.0)]),
   (lambda s: (s.title('Fases del proyecto'), s.bullets(['Análisis de requisitos', 'Diseño de la arquitectura', 'Pruebas con usuarios'])), ['Y terminamos con la última.', (P, 3.0)])],
   [['diseño', r'dise[ñn]o'], ['pruebas', r'pruebas']], [], [['requisitos ya dicho', r'requisitos']]),
 clip('d06-code-python', 'dev', 'code', S(B, 'dark', 'mono'), [
   (lambda s: s.code(['def media(valores):', '    total = sum(valores)', '    return total / len(valores)']),
    ['Esta función es muy sencilla.', (P, 1.0), 'La usaremos en la práctica.', (P, 1.5)])],
   [['función media', r'media'], ['suma', r'sum'], ['divide por longitud', r'len']], []),
 clip('d07-formula-simple', 'dev', 'math', S(A, 'light', 'dejavu'), [
   (lambda s: (s.title('Ley de Ohm'), s.formula(['V = I · R'])), ['Esta es la ley de Ohm.', (P, 1.0), 'Hay que saberla de memoria.', (P, 2.5)])],
   [['V = I · R', r'V (=|igual a|equals) I']], [], [['título ya dicho', r'ley de ohm']]),
 clip('d08-diagram-flow', 'dev', 'diagram', S(B, 'light', 'inter'), [
   (lambda s: (s.title('Ciclo de la petición'), s.flow(['Navegador', 'Servidor', 'Base de datos'])), ['La petición sigue este camino.', (P, 3.5)])],
   [['navegador', r'navegador'], ['servidor', r'servidor'], ['base de datos', r'base de datos']], [], derived=[3]),
 clip('d09-few-pauses', 'dev', 'few-pauses', S(A, 'light', 'inter'), [
   (lambda s: (s.title('Resultados de la encuesta'), s.bars(['Sí', 'No'], [73, 27], ' %', one_color=True)),
    ['Aquí vemos los resultados de la encuesta.', (P, .1), 'Hay una opción que gana con mucha claridad.', (P, .1), 'Y con esto cerramos el tema de hoy.', (P, .3)])],
   [['Sí 73', r'\b73\b'], ['No 27', r'\b27\b']], [73, 27], derived=[46]),
 clip('d10-personal-data', 'dev', 'personal-data', S(A, 'light', 'dejavu'), [
   (lambda s: (s.title('Ficha ficticia'), s.bullets(['Paciente: Ana Ejemplo Prueba', 'Fecha: 01/02/1980', 'Glucosa: 142 mg'])), ['Veamos este caso inventado.', (P, 3.0)])],
   [['glucosa 142', r'\b142\b'], ['fecha', r'1980']], [1, 2, 1980, 142]),
 clip('d11-small-change', 'dev', 'small-change', S(B, 'light', 'inter'), [
   (lambda s: (s.title('Contador de errores'), s.text(.5, .5, 'Errores: 18', 48, anchor='mm')), ['Ejecutamos la prueba.', (P, 2.5)]),
   (lambda s: (s.title('Contador de errores'), s.text(.5, .5, 'Errores: 13', 48, anchor='mm')), ['Y ahora la repetimos con el arreglo.', (P, 2.5)])],
   [['18 errores', r'\b18\b'], ['13 errores', r'\b13\b']], [18, 13]),
 clip('d12-ui-english', 'dev', 'interface', S(B, 'light', 'inter'), [
   (lambda s: s.app(['File', 'Edit', 'View', 'Help'], [('Project name', 'Demo 7'), ('Language', 'Python')], 'Save'),
    ['Fill in the form like this.', (P, 1.0), 'And then press the button.', (P, 2.0)])],
   [['project name', r'project name'], ['Demo 7', r'demo 7'], ['Python', r'python'], ['Save', r'save']], [7], lang='en'),

 # ------------------------------------------------------------ evaluation
 clip('e01-chart-evident', 'eval', 'chart', S(B, 'cream', 'serif'), [
   (lambda s: (s.title('Tasa de aprobados'), s.bars(['Grupo A', 'Grupo B'], [48, 77], ' %')),
    ['Como podéis ver, la diferencia entre ambos resultados es evidente.', (P, 1.2), 'Ahora veremos por qué ocurre.', (P, .8)])],
   [['Grupo A 48', r'\b48\b'], ['Grupo B 77', r'\b77\b'], ['diferencia', r'\b29\b']], [48, 77], derived=[29]),
 clip('e02-chart-horizontal', 'eval', 'chart', S(A, 'light', 'free'), [
   (lambda s: (s.title('Horas de estudio por semana'), s.bars(['Derecho', 'Medicina', 'Historia', 'Física'], [18, 34, 15, 27], ' h', horizontal=True)),
    ['Hay una carrera que destaca sobre las demás.', (P, 1.0), 'Lo comentaremos en el foro.', (P, 1.5)])],
   [['Derecho 18', r'\b18\b'], ['Medicina 34', r'\b34\b'], ['Historia 15', r'\b15\b'], ['Física 27', r'\b27\b']], [18, 34, 15, 27], derived=[19]),
 clip('e03-chart-decimals', 'eval', 'chart', S(B, 'dark', 'inter'), [
   (lambda s: (s.title('Error medio (segundos)'), s.bars(['Modelo base', 'Modelo nuevo'], [2.4, 0.9], ' s', fmt=lambda v: str(v).replace('.', ','))),
    ['El modelo nuevo comete mucho menos error.', (P, 3.0), 'Es un buen resultado.', (P, 1.0)])],
   [['base 2,4', r'2,4'], ['nuevo 0,9', r'0,9'], ['diferencia', r'1,5']], [2.4, .9], derived=[1.5]),
 clip('e04-chart-truncated-axis', 'eval', 'chart', S(A, 'light', 'dejavu'), [
   (lambda s: (s.title('Satisfacción del alumnado'), s.bars(['2020', '2021', '2022', '2023', '2024'], [71, 73, 72, 78, 82], ' %', base=65)),
    ['La satisfacción ha ido cambiando estos años.', (P, 4.0)])],
   [['2020: 71', r'\b71\b'], ['2024: 82', r'\b82\b'], ['satisfacción', r'satisfacci']], [71, 73, 72, 78, 82, 2020, 2021, 2022, 2023, 2024], derived=[11]),
 clip('e05-chart-no-values', 'eval', 'chart', S(A, 'light', 'inter'), [
   (lambda s: (s.title('Ventas por región'), s.bars(['Norte', 'Sur', 'Este', 'Oeste'], [31, 22, 44, 12], labels=False, axis=[0, 10, 20, 30, 40])),
    ['Las diferencias entre regiones son notables.', (P, 3.0)])],
   [['Este la mayor', r'este'], ['Oeste la menor', r'oeste'], ['ventas por región', r'ventas']], [0, 10, 20, 30, 40], note='Values are not printed; only the order can be known.'),
 clip('e06-chart-line', 'eval', 'chart', S(B, 'light', 'free'), [
   (lambda s: (s.title('Temperatura media'), s.line(['Ene', 'Mar', 'May', 'Jul', 'Sep', 'Nov'], [[6, 11, 17, 26, 21, 9]], [0, 10, 20, 30])),
    ['Mirad la forma de esta curva.', (P, 3.0)])],
   [['temperatura', r'temperatura'], ['máximo en julio', r'jul'], ['mínimo en enero', r'ene']], [0, 10, 20, 30]),
 clip('e07-chart-pie', 'eval', 'chart', S(A, 'light', 'dejavu'), [
   (lambda s: (s.title('Fuentes de energía'), s.pie(['Eólica', 'Solar', 'Nuclear', 'Otras'], [29, 24, 20, 27])),
    ['El reparto es el que veis aquí.', (P, 3.5)])],
   [['Eólica 29', r'\b29\b'], ['Solar 24', r'\b24\b'], ['Nuclear 20', r'\b20\b'], ['Otras 27', r'\b27\b']], [29, 24, 20, 27]),
 clip('e08-chart-english', 'eval', 'chart', S(B, 'light', 'inter'), [
   (lambda s: (s.title('Average response time'), s.bars(['Before', 'After'], [480, 120], ' ms', fmt=str)),
    ['As you can see, the improvement is clear.', (P, 1.5), 'So we kept this version.', (P, 1.0)])],
   [['before 480', r'\b480\b'], ['after 120', r'\b120\b'], ['difference', r'\b360\b|falls']], [480, 120], lang='en', derived=[360]),
 clip('e09-table-grades', 'eval', 'table', S(A, 'cream', 'dejavu'), [
   (lambda s: (s.title('Criterios de evaluación'), s.table(['Actividad', 'Peso'], [['Práctica 1', '20 %'], ['Práctica 2', '30 %'], ['Examen', '50 %']], band=False, rules=True)),
    ['Estos son los pesos de cada actividad.', (P, 1.5), 'El examen vale el cincuenta por ciento.', (P, 2.0)])],
   [['Práctica 1: 20', r'\b20\b'], ['Práctica 2: 30', r'\b30\b']], [1, 2, 20, 30, 50], [['examen 50 ya dicho', r'\b50\b']]),
 clip('e10-table-wide', 'eval', 'table', S(B, 'light', 'free'), [
   (lambda s: (s.title('Planetas interiores'), s.table(['Planeta', 'Radio', 'Lunas', 'Día'], [['Mercurio', '2440 km', '0', '176 d'], ['Venus', '6052 km', '0', '117 d'], ['Tierra', '6371 km', '1', '1 d'], ['Marte', '3390 km', '2', '1 d']])),
    ['Comparad los datos de los cuatro planetas.', (P, 3.0)])],
   [['Mercurio 2440', r'2\.?440'], ['Venus 6052', r'6\.?052'], ['Tierra 6371', r'6\.?371'], ['Marte 3390', r'3\.?390']], [2440, 6052, 6371, 3390, 0, 1, 2, 176, 117, 4]),
 clip('e11-table-dark', 'eval', 'table', S(B, 'dark', 'inter'), [
   (lambda s: (s.title('Coste por servicio'), s.table(['Servicio', 'Coste'], [['Hosting', '45 €'], ['Correo', '12 €'], ['Copias', '30 €']], rules=True)),
    ['El coste total es asumible.', (P, 3.5)])],
   [['Hosting 45', r'\b45\b'], ['Correo 12', r'\b12\b'], ['Copias 30', r'\b30\b']], [45, 12, 30]),
 clip('e12-math-quadratic', 'eval', 'math', S(A, 'light', 'inter'), [
   (lambda s: (s.title('Ecuación de segundo grado'), s.formula(['ax² + bx + c = 0'])), ['Partimos de esta expresión.', (P, 3.0)])],
   [['ax² + bx + c = 0', r'ax ?(²|al cuadrado).*bx.*c.*0']], [0, 2]),
 clip('e13-math-fraction', 'eval', 'math', S(B, 'cream', 'serif'), [
   (lambda s: (s.title('Velocidad media'), s.fraction('v =', 'x₂ − x₁', 't₂ − t₁')), ['La velocidad media se calcula así.', (P, 3.0)])],
   [['fracción de distancias y tiempos', r'v.*x.*t']], [1, 2], [['título ya dicho', r'velocidad media']]),
 clip('e14-math-english', 'eval', 'math', S(B, 'light', 'free'), [
   (lambda s: (s.title('Area of a triangle'), s.formula(['A = b · h / 2'])), ['Remember this formula.', (P, 3.0)])],
   [['A = b · h / 2', r'A (=|equals) b.*h.*2']], [2], lang='en'),
 clip('e15-code-java', 'eval', 'code', S(B, 'light', 'mono'), [
   (lambda s: s.code(['public int suma(int a, int b) {', '    return a + b;', '}']), ['Este método es el que vamos a probar.', (P, 3.0)])],
   [['método suma', r'suma'], ['devuelve a + b', r'return a \+ b|a \+ b']], []),
 clip('e16-code-js-dark', 'eval', 'code', S(A, 'dark', 'mono'), [
   (lambda s: s.code(['const total = precios', '  .filter(p => p > 10)', '  .reduce((a, b) => a + b);', 'console.log(total);']), ['Leed con calma este fragmento.', (P, 3.0)])],
   [['filter > 10', r'filter.*10'], ['reduce', r'reduce'], ['muestra total', r'console']], [10]),
 clip('e17-code-sql', 'eval', 'code', S(A, 'light', 'dejavu'), [
   (lambda s: s.code(['SELECT nombre, nota', 'FROM alumnos', 'WHERE nota >= 5', 'ORDER BY nota;']), ['Con esta consulta obtenemos los aprobados.', (P, 3.0)])],
   [['SELECT nombre, nota', r'select nombre'], ['tabla alumnos', r'from alumnos'], ['nota >= 5', r'nota.*5'], ['orden', r'order by']], [5]),
 clip('e18-slides-sequence', 'eval', 'slides', S(B, 'navy', 'inter'), [
   (lambda s: (s.title('Tipos de memoria'), s.bullets(['Memoria sensorial', 'Memoria a corto plazo', 'Memoria a largo plazo'])), ['Hay tres tipos de memoria, y los tenéis aquí.', (P, 3.0)]),
   (lambda s: (s.title('Memoria a corto plazo'), s.bullets(['Dura entre 15 y 30 segundos', 'Capacidad limitada'])), ['Esta es la que nos interesa hoy.', (P, 3.0)])],
   [['sensorial', r'sensorial'], ['largo plazo', r'largo plazo'], ['15 y 30 segundos', r'15 y 30'], ['capacidad limitada', r'capacidad limitada']], [15, 30]),
 clip('e19-slides-read-aloud', 'eval', 'slides', S(A, 'light', 'free'), [
   (lambda s: (s.title('Objetivos de hoy'), s.bullets(['Definir accesibilidad', 'Conocer la norma europea'])),
    ['Los objetivos de hoy son dos: definir accesibilidad y conocer la norma europea.', (P, 3.0)])],
   [], [], [['definir accesibilidad ya dicho', r'definir accesibilidad'], ['norma ya dicho', r'norma europea']]),
 clip('e20-diagram-vertical', 'eval', 'diagram', S(A, 'cream', 'free'), [
   (lambda s: (s.title('Método científico'), s.flow(['Observación', 'Hipótesis', 'Experimento', 'Conclusión'], vertical=True)), ['Los pasos van en este orden.', (P, 4.0)])],
   [['observación', r'observaci'], ['hipótesis', r'hip[oó]tesis'], ['experimento', r'experimento'], ['conclusión', r'conclusi']], [], derived=[4]),
 clip('e21-diagram-outline', 'eval', 'diagram', S(B, 'light', 'dejavu'), [
   (lambda s: (s.title('Arquitectura'), s.flow(['Sensor', 'Pasarela', 'Nube', 'Panel'], outline=True)), ['Los datos recorren estas etapas.', (P, 3.5)])],
   [['sensor', r'sensor'], ['pasarela', r'pasarela'], ['nube', r'nube'], ['panel', r'panel']], [], derived=[4]),
 clip('e22-few-pauses-table', 'eval', 'few-pauses', S(B, 'light', 'inter'), [
   (lambda s: (s.title('Resultados por turno'), s.table(['Turno', 'Aprobados'], [['Mañana', '64 %'], ['Tarde', '58 %'], ['Noche', '71 %']])),
    ['Estos son los resultados por turno.', (P, .05), 'Llama la atención el turno de noche.', (P, .05), 'Pero no nos detenemos y seguimos con el temario.', (P, .1), 'Pasamos ya a la unidad siguiente.', (P, .2)])],
   [['Mañana 64', r'\b64\b'], ['Tarde 58', r'\b58\b'], ['Noche 71', r'\b71\b']], [64, 58, 71]),
 clip('e23-few-pauses-chart', 'eval', 'few-pauses', S(A, 'dark', 'dejavu'), [
   (lambda s: (s.title('Uso de la biblioteca'), s.bars(['Lunes', 'Martes', 'Viernes'], [210, 260, 90], '')),
    ['El uso cambia mucho según el día.', (P, .05), 'Esto afecta a los turnos del personal.', (P, .05), 'Lo tendremos en cuenta en el ejercicio.', (P, .2)])],
   [['Lunes 210', r'\b210\b'], ['Martes 260', r'\b260\b'], ['Viernes 90', r'\b90\b']], [210, 260, 90], derived=[170]),
 clip('e24-personal-form', 'eval', 'personal-data', S(B, 'light', 'free'), [
   (lambda s: (s.title('Expediente ficticio'), s.table(['Campo', 'Valor'], [['Nombre', 'Luis Inventado'], ['Cuenta', '0000 1111'], ['Nota final', '8,5']], band=False, rules=True)),
    ['Este expediente es de ejemplo.', (P, 3.5)])],
   [['nota 8,5', r'8,5'], ['nombre', r'inventado']], [8.5, 0, 1111, 3]),
 clip('e25-personal-interface', 'eval', 'personal-data', S(B, 'light', 'inter'), [
   (lambda s: s.app(['Archivo', 'Editar', 'Ver', 'Ayuda'], [('Alumna', 'Marta Ficticia'), ('Correo', 'marta@ejemplo.test'), ('Grupo', 'B2')], 'Guardar'),
    ['Rellenamos la ficha con estos datos.', (P, 3.0)])],
   [['alumna', r'marta ficticia'], ['correo', r'marta@ejemplo'], ['grupo', r'\bB2\b'], ['guardar', r'guardar']], [2]),
 clip('e26-small-digit', 'eval', 'small-change', S(B, 'light', 'free'), [
   (lambda s: (s.title('Iteraciones del algoritmo'), s.text(.5, .5, 'Coste: 640', 44, anchor='mm')), ['Este es el coste inicial.', (P, 2.5)]),
   (lambda s: (s.title('Iteraciones del algoritmo'), s.text(.5, .5, 'Coste: 610', 44, anchor='mm')), ['En la segunda vuelta baja un poco.', (P, 2.5)]),
   (lambda s: (s.title('Iteraciones del algoritmo'), s.text(.5, .5, 'Coste: 605', 44, anchor='mm')), ['Y en la tercera apenas cambia.', (P, 2.5)])],
   [['640', r'\b640\b'], ['610', r'\b610\b'], ['605', r'\b605\b']], [640, 610, 605]),
 clip('e27-small-code-change', 'eval', 'small-change', S(A, 'light', 'mono'), [
   (lambda s: s.code(['x = 5', 'y = x + 2', 'print(y)']), ['Fijaos en la primera línea.', (P, 3.0)]),
   (lambda s: s.code(['x = 8', 'y = x + 2', 'print(y)']), ['Ahora la cambio y vuelvo a ejecutar.', (P, 3.0)])],
   [['x = 5', r'x = 5'], ['x = 8', r'x = 8']], [5, 8, 2]),
 clip('e28-webcam-corner', 'eval', 'slides', S(B, 'light', 'dejavu'), [
   (lambda s: (s.title('Ventajas del método'), s.bullets(['Menor coste', 'Resultados en 48 horas'])), ['El método tiene dos ventajas claras.', (P, 3.5)])],
   [['menor coste', r'menor coste'], ['48 horas', r'\b48\b']], [48], webcam=True),
 clip('e29-no-text', 'eval', 'general', S(A, 'light', 'inter'), [
   (lambda s: s.photo(3), ['Hola a todos y bienvenidos a la asignatura.', (P, 2.0), 'Hoy hablaremos de historia.', (P, 1.0)])],
   [], []),
 clip('e30-low-contrast', 'eval', 'chart', S(C, 'grey', 'free'), [
   (lambda s: (s.title('Abandono escolar'), s.bars(['Primero', 'Segundo', 'Tercero'], [14, 9, 6], ' %')),
    ['El abandono se concentra al principio.', (P, 3.0)])],
   [['Primero 14', r'\b14\b'], ['Segundo 9', r'\b9\b'], ['Tercero 6', r'\b6\b']], [14, 9, 6], derived=[8]),
 clip('e31-ui-spanish', 'eval', 'interface', S(A, 'light', 'dejavu'), [
   (lambda s: s.app(['Archivo', 'Editar', 'Buscar', 'Ayuda'], [('Nombre del curso', 'Estadística'), ('Plazas', '120')], 'Aceptar'),
    ['Configuramos el curso de esta manera.', (P, 3.0)])],
   [['nombre del curso', r'nombre del curso'], ['Estadística', r'estad[ií]stica'], ['plazas 120', r'\b120\b'], ['aceptar', r'aceptar']], [120]),
 clip('e32-all-said', 'eval', 'chart', S(A, 'light', 'inter'), [
   (lambda s: (s.title('Participación'), s.bars(['Mayo', 'Junio'], [55, 68], ' %')),
    ['La participación pasó del cincuenta y cinco por ciento en mayo al sesenta y ocho por ciento en junio.', (P, 4.0)])],
   [], [55, 68], [['55 ya dicho', r'\b55\b'], ['68 ya dicho', r'\b68\b']], derived=[13]),
]
