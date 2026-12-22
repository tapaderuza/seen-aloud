"""Draws formulas of first university courses as a slide would show them, and keeps their LaTeX as the truth.

Usage: python3 benchmark/formulas/make.py dev|test <folder>     (needs matplotlib and pillow)
The two sets share no formula. `test` was written before any reader was tried on it.
"""
import json, os, random, sys
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt

DEV = [r'x = \frac{-b \pm \sqrt{b^2 - 4ac}}{2a}', r'\sigma^2 = \frac{1}{n} \sum_{i=1}^{n} (x_i - \mu)^2', r'f(x) = \frac{1}{1 + e^{-x}}', r'\int_0^1 x^2 dx = \frac{1}{3}', r'P(A|B) = \frac{P(B|A) P(A)}{P(B)}',
  r'a_{n+1} = 2a_n + 3', r'\lim_{x \to 0} \frac{\sin x}{x} = 1', r'\nabla f = 0', r'T(n) = 2T(n/2) + n', r'\hat{y} = w x + b', r'F = G \frac{m_1 m_2}{r^2}', r'\cos^2 x + \sin^2 x = 1',
  r'\log_2 8 = 3', r'A \cup B = B \cup A', r'v(t) = v_0 + a t', r'\| x \| = \sqrt{x_1^2 + x_2^2}', r'\frac{dy}{dx} = 3x^2', r'n! = n (n-1)!', r'E = \frac{1}{2} m v^2', r'x \in A \cap B']
TEST = [r'\mu = \frac{1}{n} \sum_{i=1}^{n} x_i', r'\frac{\partial f}{\partial x} = 2xy', r'\int_a^b f(x) dx = F(b) - F(a)', r'P(X = k) = \lambda^k \frac{e^{-\lambda}}{k!}', r'z = \frac{x - \mu}{\sigma}', r'V = \frac{4}{3} \pi r^3',
  r'c^2 = a^2 + b^2 - 2ab \cos \gamma', r'\sum_{k=1}^{n} k = \frac{n(n+1)}{2}', r'y = a e^{-kt}', r'x_{n+1} = x_n - \frac{f(x_n)}{f^{\prime}(x_n)}', r'J(\theta) = \frac{1}{2m} \sum_{i=1}^{m} (h_i - y_i)^2', r'\alpha + \beta = \pi',
  r'H = -\sum_i p_i \log p_i', r'O(n \log n)', r'A^{-1} A = I', r'\overline{x} = 12.5', r'p \leq 0.05', r'f \neq g', r'\sqrt{n} \geq 3', r'R = \rho \frac{L}{A}', r'Q = m c \Delta T', r'\lim_{n \to \infty} \frac{1}{n} = 0',
  r'x \notin A', r'\emptyset \subset A', r'u \cdot v = 0', r'\frac{a}{b} = \frac{c}{d}', r'S = \frac{a}{1 - r}', r'e^{i \pi} + 1 = 0', r'\int e^x dx = e^x + C', r'g(x) = |x - 2|',
  r'k = \frac{y}{x}', r't = \frac{\overline{x} - \mu}{s / \sqrt{n}}', r'\omega = 2 \pi f', r'\forall x \in A', r'F_{n} = F_{n-1} + F_{n-2}', r'D = b^2 - 4ac', r'\Delta E = h f', r'P = \frac{V^2}{R}', r'N(t) = N_0 2^{t/T}', r'x^2 - 3x + 2 = 0']

which, out = sys.argv[1:3]
rnd = random.Random({'dev': 5, 'test': 61}[which])
os.makedirs(out, exist_ok=True)
items = []
for i, tex in enumerate({'dev': DEV, 'test': TEST}[which]):
    font = ['cm', 'stix', 'dejavusans', 'stixsans'][i % 4]
    ink, page = rnd.choice([('#111', '#fff'), ('#1b2a5a', '#f7f7f2'), ('#fff', '#20303f'), ('#333', '#fff')])
    size = rnd.choice([26, 32, 40])
    plt.rcParams['mathtext.fontset'] = font
    fig = plt.figure(figsize=(12.8, 7.2), dpi=100, facecolor=page)
    fig.text(0.07, 0.88, rnd.choice(['Definición', 'Resultado', 'Ejemplo', 'Propiedad']), size=30, color=ink, family='DejaVu Sans')
    fig.text(rnd.choice([0.12, 0.3]), rnd.choice([0.45, 0.55]), f'${tex}$', size=size, color=ink)
    name = f'{which}-{i:02}.png'
    fig.savefig(os.path.join(out, name), facecolor=page)
    plt.close(fig)
    items.append(dict(id=name[:-4], image=name, tex=tex, font=font))
json.dump(items, open(os.path.join(out, 'formulas.json'), 'w'), indent=1)
