import { describe, expect, it } from 'vitest';
import { parseTex, sameMarks, sayTex, showTex, unseenSigns } from '../src/edu/formula';

const es = (tex: string) => sayTex(parseTex(tex)!, 'es');
const en = (tex: string) => sayTex(parseTex(tex)!, 'en');

describe('a formula said aloud', () => {
  it.each([
    ['x = { \\frac { x - 5 } { 2 } }', 'x igual a x menos 5, todo entre 2'],
    ['v = \\frac { d } { t }', 'v igual a d entre t'],
    ['\\sigma ^ { 2 } = \\frac { 1 } { n } \\sum _ { i = 1 } ^ { n } ( x _ { i } - \\mu ) ^ { 2 }', 'sigma al cuadrado igual a 1 entre n, suma desde i igual a 1 hasta n, de abre paréntesis, x sub i menos mu, cierra paréntesis, al cuadrado'],
    ['f ( x ) = 3 x ^ { 2 } + 2', 'f de x igual a 3 x al cuadrado más 2'],
    ['P ( A | B ) = 0 . 3', 'P de A dado B igual a 0.3'],
    ['a _ { n + 1 } = 2 a _ { n }', 'a sub n más 1, fin del subíndice, igual a 2 a sub n'],
    ['\\operatorname { s i n } ^ { 2 } x', 'seno al cuadrado de x'],
    ['\\operatorname* { l i m } _ { x \\to 0 } x = 0', 'límite cuando x tiende a 0, de x igual a 0'],
    ['\\operatorname { l o g } _ { 2 } 8 = 3', 'logaritmo en base 2 de 8 igual a 3'],
    ['\\emptyset \\subset A', 'el conjunto vacío está contenido en A'],
    ['x \\notin A', 'x no pertenece a A'],
    ['c = \\sqrt { a ^ { 2 } + b ^ { 2 } }', 'c igual a raíz de a al cuadrado más b al cuadrado, fin de la raíz'],
    ['e ^ { - k t }', 'e elevado a menos k t, fin del exponente'],
    ['A ^ { - 1 }', 'A elevado a menos 1'],
    ['\\frac { \\partial f } { \\partial x } = 2', 'parcial f entre parcial x igual a 2'],
    ['| x - 2 |', 'valor absoluto de x menos 2, fin del valor absoluto'],
    ["f ' ( x ) = 0", 'f prima de x igual a 0'],
    ['\\overline { x } = 1 2 . 5', 'x barra igual a 12.5'],
  ])('%s', (tex, said) => expect(es(tex)).toBe(said));

  it('speaks English too', () => {
    expect(en('x \\in A \\cap B')).toBe('x belongs to A intersection B');
    expect(en('n ! = n ( n - 1 ) !')).toBe('n factorial equals n open parenthesis, n minus 1, close parenthesis, factorial');
  });

  it('two different formulas never sound the same', () => {
    const pairs = [['\\frac{a+b}{c}', 'a+\\frac{b}{c}'], ['x^{n+1}', 'x^n+1'], ['\\sqrt{a+b}', '\\sqrt{a}+b'], ['a_{n+1}', 'a_n+1'], ['\\frac{1}{x+y}', '\\frac{1}{x}+y'], ['a+\\frac{x-5}{2}', '\\frac{a+x-5}{2}'], ['2(x+1)', '2x+1'], ['|x|-2', '|x-2|'], ['x\\in A', 'x\\notin A'], ['\\frac{a}{b}c', '\\frac{a}{bc}'], ['\\frac{a}{b}+c', '\\frac{a}{b+c}']];
    for (const [a, b] of pairs) for (const f of [es, en]) expect(f(a)).not.toBe(f(b));
  });

  it('gives up on what it does not know', () => {
    for (const tex of ['', '\\begin{matrix} a & b \\\\ c & d \\end{matrix}', '\\foo x', 'x = \\frac{1}{', '( x + 1', '\\overset{a}{b}']) expect(parseTex(tex)).toBeNull();
  });
});

describe('two programs that agree', () => {
  const same = (tex: string, read: string) => sameMarks(parseTex(tex)!, read);
  it('accepts the same letters and figures', () => {
    expect(same('v = \\frac{d}{t}', 'v = d / t')).toBe(true);
    expect(same('\\mu = 3', 'u = 3')).toBe(true);
    expect(same('x \\in A', 'X ∈ A')).toBe(true);
  });
  it('refuses any difference', () => {
    expect(same('x = 15', 'x = 16')).toBe(false);
    expect(same('x = 15', 'x = 1')).toBe(false);
    expect(same('a_n = a_1', 'an = al')).toBe(false);
    expect(same('x^2 + y', 'x + y')).toBe(false);
    expect(same('A \\cup B', 'A ∩ B')).toBe(false);
    expect(unseenSigns(parseTex('A \\cup B')!, 'A B')).toEqual(['∪']);
  });
  it('shows the formula on one line', () => {
    expect(showTex(parseTex('E = \\frac{1}{2} m v^2')!)).toBe('E = 1 / 2m v²'.replace('m v', 'mv'));
  });
});
describe('half a formula', () => {
  it('is never sure', () => {
    expect(sameMarks(parseTex('E =')!, 'E =')).toBe(false);
    expect(sameMarks(parseTex('= m c')!, '= mc')).toBe(false);
    expect(sameMarks(parseTex('- x + 1')!, '−x + 1')).toBe(true);
  });
});
