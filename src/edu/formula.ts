import type { DescriptionLanguage } from '../core/types';

/**
 * A formula has two dimensions and a line of text has one. A small network reads the picture and writes LaTeX;
 * this file turns that LaTeX into words a listener can write down again, and compares it with what the text
 * reader saw in the same place. The two programs share neither code nor training, so the same letters and
 * figures from both is evidence, and any difference sends the formula to a person.
 */
export type Node =
  | { t: 'sym'; v: string }
  | { t: 'num'; v: string }
  | { t: 'fn'; v: string }
  | { t: 'words'; v: string }
  | { t: 'row'; of: Node[] }
  | { t: 'frac'; up: Node; down: Node }
  | { t: 'root'; of: Node; index?: Node }
  | { t: 'over'; mark: string; of: Node }
  | { t: 'fence'; open: string; close: string; of: Node }
  | { t: 'script'; base: Node; sub?: Node; sup?: Node };

const FUNCTIONS = ['sin', 'cos', 'tan', 'cot', 'sec', 'csc', 'arcsin', 'arccos', 'arctan', 'sinh', 'cosh', 'tanh', 'log', 'ln', 'exp', 'lim', 'max', 'min', 'det', 'dim', 'gcd', 'mod', 'sup', 'inf', 'arg', 'Pr'];
const MARKS: Record<string, string> = { overline: 'bar', bar: 'bar', hat: 'hat', widehat: 'hat', tilde: 'tilde', widetilde: 'tilde', vec: 'vec', overrightarrow: 'vec', dot: 'dot', ddot: 'ddot' };
const FONTS = new Set(['mathrm', 'mathbf', 'mathit', 'mathsf', 'mathcal', 'mathbb', 'mathfrak', 'mathscr', 'boldsymbol', 'pmb', 'bm', 'rm', 'bf', 'it', 'sf', 'cal', 'displaystyle', 'textstyle', 'scriptstyle', 'scriptscriptstyle', 'left', 'right', 'big', 'Big', 'bigg', 'Bigg', 'bigl', 'bigr', 'Bigl', 'Bigr', 'limits', 'nolimits', 'quad', 'qquad', 'normalsize', 'small', 'large', 'scriptsize', 'tiny', 'middle', 'boldmath', 'mathop', 'mathrel', 'mathbin', 'mathord', 'mathopen', 'mathclose']);

/** Symbol, how it is said in Spanish and in English, and how it is shown in a line of text. */
const SYMBOLS: Record<string, [string, string, string]> = {
  '=': ['igual a', 'equals', '='], '+': ['más', 'plus', '+'], '-': ['menos', 'minus', '−'], pm: ['más menos', 'plus or minus', '±'], mp: ['menos más', 'minus or plus', '∓'],
  times: ['por', 'times', '×'], cdot: ['por', 'times', '·'], ast: ['por', 'times', '*'], '*': ['por', 'times', '*'], div: ['dividido entre', 'divided by', '÷'], '/': ['entre', 'over', '/'],
  '<': ['menor que', 'less than', '<'], '>': ['mayor que', 'greater than', '>'], leq: ['menor o igual que', 'less than or equal to', '≤'], geq: ['mayor o igual que', 'greater than or equal to', '≥'],
  ll: ['mucho menor que', 'much less than', '≪'], gg: ['mucho mayor que', 'much greater than', '≫'],
  neq: ['distinto de', 'not equal to', '≠'], approx: ['aproximadamente igual a', 'approximately equal to', '≈'], simeq: ['aproximadamente igual a', 'approximately equal to', '≃'], equiv: ['equivalente a', 'equivalent to', '≡'], sim: ['se distribuye como', 'is distributed as', '~'], propto: ['proporcional a', 'proportional to', '∝'],
  to: ['tiende a', 'tends to', '→'], Rightarrow: ['implica', 'implies', '⇒'], Leftrightarrow: ['si y solo si', 'if and only if', '⇔'],
  in: ['pertenece a', 'belongs to', '∈'], notin: ['no pertenece a', 'does not belong to', '∉'], emptyset: ['el conjunto vacío', 'the empty set', '∅'], cup: ['unión', 'union', '∪'], cap: ['intersección', 'intersection', '∩'],
  subset: ['está contenido en', 'is contained in', '⊂'], subseteq: ['está contenido o es igual a', 'is contained in or equal to', '⊆'], forall: ['para todo', 'for all', '∀'], exists: ['existe', 'there exists', '∃'], neg: ['no', 'not', '¬'], wedge: ['y', 'and', '∧'], vee: ['o', 'or', '∨'],
  nabla: ['nabla', 'nabla', '∇'], partial: ['parcial', 'partial', '∂'], infty: ['infinito', 'infinity', '∞'], sum: ['suma', 'sum', '∑'], prod: ['producto', 'product', '∏'], int: ['integral', 'integral', '∫'], bigcup: ['unión', 'union', '⋃'], bigcap: ['intersección', 'intersection', '⋂'],
  '!': ['factorial', 'factorial', '!'], '%': ['por ciento', 'percent', '%'], ',': [',', ',', ','], ';': [',', ',', ';'], ':': ['tal que', 'such that', ':'], '.': ['.', '.', '.'], '|': ['barra', 'bar', '|'], prime: ['prima', 'prime', '′'], ldots: ['etcétera', 'and so on', '…'], circ: ['compuesto con', 'composed with', '∘'], perp: ['perpendicular a', 'perpendicular to', '⊥'],
  alpha: ['alfa', 'alpha', 'α'], beta: ['beta', 'beta', 'β'], gamma: ['gamma', 'gamma', 'γ'], delta: ['delta', 'delta', 'δ'], epsilon: ['épsilon', 'epsilon', 'ε'], zeta: ['zeta griega', 'zeta', 'ζ'], eta: ['eta', 'eta', 'η'], theta: ['zeta', 'theta', 'θ'], iota: ['iota', 'iota', 'ι'], kappa: ['kappa', 'kappa', 'κ'], lambda: ['lambda', 'lambda', 'λ'], mu: ['mu', 'mu', 'μ'], nu: ['nu', 'nu', 'ν'], xi: ['xi', 'xi', 'ξ'], pi: ['pi', 'pi', 'π'], rho: ['ro', 'rho', 'ρ'], sigma: ['sigma', 'sigma', 'σ'], tau: ['tau', 'tau', 'τ'], phi: ['fi', 'phi', 'φ'], chi: ['ji', 'chi', 'χ'], psi: ['psi', 'psi', 'ψ'], omega: ['omega', 'omega', 'ω'],
  Gamma: ['gamma mayúscula', 'capital gamma', 'Γ'], Delta: ['delta mayúscula', 'capital delta', 'Δ'], Theta: ['zeta mayúscula', 'capital theta', 'Θ'], Lambda: ['lambda mayúscula', 'capital lambda', 'Λ'], Pi: ['pi mayúscula', 'capital pi', 'Π'], Sigma: ['sigma mayúscula', 'capital sigma', 'Σ'], Phi: ['fi mayúscula', 'capital phi', 'Φ'], Psi: ['psi mayúscula', 'capital psi', 'Ψ'], Omega: ['omega mayúscula', 'capital omega', 'Ω'], hbar: ['hache barra', 'h bar', 'ħ'], ell: ['ele', 'l', 'ℓ'],
};
SYMBOLS.theta[0] = 'theta';
SYMBOLS.Theta[0] = 'theta mayúscula';
SYMBOLS.zeta[0] = 'zeta';
const ALIASES: Record<string, string> = { le: 'leq', ge: 'geq', leqslant: 'leq', geqslant: 'geq', ne: 'neq', rightarrow: 'to', longrightarrow: 'to', implies: 'Rightarrow', Longrightarrow: 'Rightarrow', iff: 'Leftrightarrow', Longleftrightarrow: 'Leftrightarrow', varnothing: 'emptyset', O: 'emptyset', o: 'emptyset', upmu: 'mu', triangle: 'Delta', bigtriangleup: 'Delta', mid: '|', vert: '|', lvert: '|', rvert: '|', varepsilon: 'epsilon', varphi: 'phi', vartheta: 'theta', dots: 'ldots', cdots: 'ldots', land: 'wedge', lor: 'vee', colon: ':', "'": 'prime', bullet: 'cdot', Vert: '‖', '\\|': '‖', '|': '|', '−': '-', '–': '-' };
const RELATIONS = new Set(['=', '<', '>', 'leq', 'geq', 'neq', 'approx', 'simeq', 'equiv', 'sim', 'propto', 'to', 'Rightarrow', 'Leftrightarrow', 'in', 'notin', 'subset', 'subseteq', 'll', 'gg']);
const OPERATORS = new Set([...RELATIONS, '+', '-', 'pm', 'mp', 'times', 'cdot', 'ast', '*', 'div', '/', 'cup', 'cap', 'wedge', 'vee', ',', ';', ':', '|']);
const BIG = new Set(['sum', 'prod', 'int', 'bigcup', 'bigcap']);

/** Null when anything in it is not understood: half a formula read with confidence is worse than none. */
export function parseTex(tex: string): Node | null {
  const tokens = tex.replace(/\\begin\{(?:aligned|align\*?|equation\*?|split)\}|\\end\{(?:aligned|align\*?|equation\*?|split)\}|\$|\\[()[\]]|~|\\[,;:! ]/gu, ' ').match(/\\[A-Za-z]+\*?|\\.|[^\s]/gu) ?? [];
  let at = 0;
  let ok = tokens.length > 0;
  const stop = (): Node => ((ok = false), { t: 'sym', v: '' });
  const letters = (n: Node): string => (n.t === 'row' ? n.of.map(letters).join('') : n.t === 'sym' || n.t === 'num' || n.t === 'words' || n.t === 'fn' ? n.v : '\0');

  const group = (): Node => {
    if (tokens[at] !== '{') return atom();
    at++;
    const inside = row((x) => x === '}');
    if (tokens[at++] !== '}') return stop();
    return inside;
  };
  const row = (end: (token: string) => boolean): Node => {
    const of: Node[] = [];
    while (ok && at < tokens.length && !end(tokens[at])) {
      const token = tokens[at];
      if (FONTS.has(token.slice(1)) && token[0] === '\\') {
        at++;
        if (tokens[at] === '.') at++;
        continue;
      }
      if (token === '^' || token === '_') {
        at++;
        const value = group();
        const last = of.pop();
        const base: Node = last ?? { t: 'row', of: [] };
        const key = token === '^' ? 'sup' : 'sub';
        if (base.t === 'script' && !base[key]) of.push({ ...base, [key]: value });
        else of.push({ t: 'script', base, [key]: value });
        continue;
      }
      if (token === "'") {
        at++;
        const base = of.pop();
        of.push(base ? { t: 'script', base, sup: { t: 'sym', v: 'prime' } } : { t: 'sym', v: 'prime' });
        continue;
      }
      of.push(atom());
    }
    return of.length === 1 ? of[0] : { t: 'row', of };
  };
  const atom = (): Node => {
    const token = tokens[at++];
    if (token === undefined || token === '}' || token === '&' || token === '\\\\') return stop();
    if (token === '{') return (at--, group());
    if (/^\d$/u.test(token)) {
      let v = token;
      while (at < tokens.length && (/^\d$/u.test(tokens[at]) || (/^[.,]$/u.test(tokens[at]) && /^\d$/u.test(tokens[at + 1] ?? '')))) v += tokens[at++];
      return { t: 'num', v };
    }
    if (/^\p{L}$/u.test(token)) return { t: 'sym', v: token };
    if (token === '(' || token === '[' || token === '\\{') {
      const pair = { '(': ')', '[': ']', '\\{': '\\}' }[token];
      const from = at;
      const of = row((x) => x === pair || x === '}');
      if (tokens[at] !== pair) return ((at = from), stop());
      at++;
      return { t: 'fence', open: token.at(-1)!, close: pair.at(-1)!, of };
    }
    const name = token.length > 1 ? token.slice(1).replace(/\*$/u, '') : token;
    if (token === '\\|' || name === 'Vert' || token === '‖' || token === '|' || name === 'vert' || name === 'mid' || name === 'lvert') {
      const same = (x: string) => (token === '\\|' || name === 'Vert' || token === '‖' ? x === '\\|' || x === '\\Vert' || x === '‖' : x === '|' || x === '\\vert' || x === '\\mid' || x === '\\rvert');
      // An opening bar has its closing one; "A | B" does not.
      const from = at;
      const kept = ok;
      const of = name === 'mid' ? null : row((x) => same(x) || x === '}' || x === ')');
      if (of && ok && at < tokens.length && same(tokens[at])) return (at++, { t: 'fence', open: same('|') ? '|' : '‖', close: '', of });
      at = from;
      ok = kept;
      return same('|') ? { t: 'sym', v: '|' } : stop();
    }
    if (token === "'") return { t: 'sym', v: 'prime' };
    if (token[0] !== '\\') return SYMBOLS[token] || ALIASES[token] ? { t: 'sym', v: ALIASES[token] ?? token } : stop();
    if (['frac', 'dfrac', 'tfrac', 'cfrac'].includes(name)) return { t: 'frac', up: group(), down: group() };
    if (name === 'underset' || name === 'overset' || name === 'stackrel') {
      const mark = group();
      const base = group();
      const heads = (n: Node): boolean => (n.t === 'sym' && BIG.has(n.v)) || (n.t === 'fn' && ['lim', 'max', 'min', 'sup', 'inf', 'arg'].includes(n.v)) || (n.t === 'script' && heads(n.base));
      if (!heads(base)) return stop();
      const side = name === 'underset' ? { sub: mark } : { sup: mark };
      return base.t === 'script' ? { ...base, ...side } : { t: 'script', base, ...side };
    }
    if (name === 'sqrt') {
      let index: Node | undefined;
      if (tokens[at] === '[') {
        at++;
        index = row((x) => x === ']');
        at++;
      }
      return { t: 'root', of: group(), ...(index && { index }) };
    }
    if (MARKS[name]) return { t: 'over', mark: MARKS[name], of: group() };
    if (FONTS.has(name)) return atom();
    if (name === 'not') {
      const next = atom();
      const against: Record<string, string> = { '=': 'neq', in: 'notin' };
      return next.t === 'sym' && against[next.v] ? { t: 'sym', v: against[next.v] } : stop();
    }
    if (name === 'operatorname' || name === 'text' || name === 'textrm' || name === 'mbox') {
      const said = letters(group());
      if (said.includes('\0')) return stop();
      if (/^(?:lim|max|min|arg)(?:lim|max|min)$/u.test(said)) return stop();
      return FUNCTIONS.includes(said) ? { t: 'fn', v: said } : { t: 'words', v: said };
    }
    if (FUNCTIONS.includes(name)) return { t: 'fn', v: name };
    const known = ALIASES[name] ?? name;
    return SYMBOLS[known] ? { t: 'sym', v: known } : stop();
  };

  const all = row(() => false);
  return ok && at >= tokens.length && letters(all) !== '' ? all : null;
}

const parts = (n: Node): Node[] => (n.t === 'row' ? n.of : [n]);
const isOperator = (n: Node | undefined) => n?.t === 'sym' && OPERATORS.has(n.v);
/** Said in one breath, with no doubt about where it ends. */
const simple = (n: Node): boolean => {
  const p = parts(n);
  return p.length === 1 ? ['sym', 'num', 'words', 'fn'].includes(p[0].t) || (p[0].t === 'script' && simple(p[0].base) && (!p[0].sup || simple(p[0].sup)) && (!p[0].sub || simple(p[0].sub))) : p.length === 2 && p[0].t === 'sym' && p[0].v === '-' && simple(p[1]);
};
const product = (n: Node) => parts(n).every((x, i) => (simple(x) && !isOperator(x)) || (i === 0 && x.t === 'sym' && x.v === '-'));

export function sayTex(tree: Node, language: DescriptionLanguage): string {
  const es = language === 'es';
  const [one, , end] = es ? [0, 1, 'fin'] : [1, 0, 'end'];
  const functions: Record<string, string> = es
    ? { sin: 'seno', cos: 'coseno', tan: 'tangente', cot: 'cotangente', sec: 'secante', csc: 'cosecante', arcsin: 'arcoseno', arccos: 'arcocoseno', arctan: 'arcotangente', sinh: 'seno hiperbólico', cosh: 'coseno hiperbólico', tanh: 'tangente hiperbólica', log: 'logaritmo', ln: 'logaritmo neperiano', exp: 'exponencial', lim: 'límite', max: 'máximo', min: 'mínimo', det: 'determinante', dim: 'dimensión', gcd: 'máximo común divisor', mod: 'módulo', sup: 'supremo', inf: 'ínfimo', arg: 'argumento', Pr: 'probabilidad' }
    : { sin: 'sine', cos: 'cosine', tan: 'tangent', cot: 'cotangent', sec: 'secant', csc: 'cosecant', arcsin: 'arcsine', arccos: 'arccosine', arctan: 'arctangent', sinh: 'hyperbolic sine', cosh: 'hyperbolic cosine', tanh: 'hyperbolic tangent', log: 'logarithm', ln: 'natural logarithm', exp: 'exponential', lim: 'limit', max: 'maximum', min: 'minimum', det: 'determinant', dim: 'dimension', gcd: 'greatest common divisor', mod: 'modulo', sup: 'supremum', inf: 'infimum', arg: 'argument', Pr: 'probability' };
  const of = es ? 'de' : 'of';
  const power = (n: Node): string => {
    if (n.t === 'num' && n.v === '2') return es ? 'al cuadrado' : 'squared';
    if (n.t === 'num' && n.v === '3') return es ? 'al cubo' : 'cubed';
    if (n.t === 'sym' && n.v === 'prime') return es ? 'prima' : 'prime';
    if (n.t === 'row' && n.of.length > 1 && n.of.every((x) => x.t === 'sym' && x.v === 'prime')) return es ? 'segunda' : 'double prime';
    if (n.t === 'sym' && ['*', 'ast'].includes(n.v)) return es ? 'asterisco' : 'star';
    if (n.t === 'sym' && n.v === 'circ') return es ? 'grados' : 'degrees';
    return simple(n) ? `${es ? 'elevado a' : 'to the power'} ${say(n)}` : `${es ? 'elevado a' : 'to the power'} ${say(n)}, ${end} ${es ? 'del exponente' : 'of exponent'},`;
  };
  const under = (n: Node) => `sub ${say(n)}${simple(n) ? '' : es ? `, ${end} del subíndice,` : `, ${end} of subscript,`}`;

  const say = (n: Node, starts = false): string => {
    switch (n.t) {
      case 'sym':
        return SYMBOLS[n.v]?.[one] ?? n.v;
      case 'num':
        return n.v;
      case 'words':
        return ` ${n.v} `;
      case 'fn':
        return functions[n.v];
      case 'over': {
        const names: Record<string, [string, string]> = { bar: ['barra', 'bar'], hat: ['gorro', 'hat'], tilde: ['tilde', 'tilde'], vec: ['vector', 'vector'], dot: ['punto', 'dot'], ddot: ['dos puntos', 'double dot'] };
        return n.mark === 'vec' ? `vector ${say(n.of)}` : `${say(n.of)} ${names[n.mark][one]}`;
      }
      case 'root': {
        const which = n.index ? (n.index.t === 'num' && n.index.v === '3' ? (es ? 'raíz cúbica' : 'cube root') : es ? `raíz de índice ${say(n.index)}` : `root of index ${say(n.index)}`) : es ? 'raíz' : 'square root';
        return `${which} ${of} ${say(n.of)}${simple(n.of) ? '' : es ? `, ${end} de la raíz,` : `, ${end} of root,`}`;
      }
      case 'frac': {
        const partial = [n.up, n.down].every((x) => parts(x)[0]?.t === 'sym' && ['partial', 'd'].includes((parts(x)[0] as { v: string }).v));
        const over = es ? 'entre' : 'over';
        if (partial || (simple(n.up) && simple(n.down)) || (product(n.up) && product(n.down) && starts)) return `${say(n.up)} ${over} ${say(n.down)}`;
        if (starts && product(n.down)) return `${say(n.up, true)}, ${es ? 'todo entre' : 'all over'} ${say(n.down)}`;
        return `${es ? 'fracción, numerador' : 'fraction, numerator'} ${say(n.up, true)}, ${es ? 'denominador' : 'denominator'} ${say(n.down, true)}, ${end} ${es ? 'de la fracción' : 'of fraction'},`;
      }
      case 'fence': {
        if (n.open === '|') return `${es ? 'valor absoluto de' : 'absolute value of'} ${say(n.of)}${simple(n.of) ? '' : `, ${end} ${es ? 'del valor absoluto' : 'of absolute value'},`}`;
        if (n.open === '‖') return `${es ? 'norma de' : 'norm of'} ${say(n.of)}${simple(n.of) ? '' : `, ${end} ${es ? 'de la norma' : 'of norm'},`}`;
        const name = { '(': ['paréntesis', 'parenthesis'], '[': ['corchete', 'bracket'], '{': ['llave', 'brace'] }[n.open]![one];
        return es ? `abre ${name}, ${say(n.of)}, cierra ${name},` : `open ${name}, ${say(n.of)}, close ${name},`;
      }
      case 'script': {
        const base = parts(n.base);
        const b = base[0];
        if (b?.t === 'sym' && BIG.has(b.v)) {
          const name = say(b);
          const from = n.sub ? ` ${es ? 'desde' : 'from'} ${say(n.sub)}` : '';
          const to = n.sup ? ` ${es ? 'hasta' : 'to'} ${say(n.sup)}` : '';
          return n.sub && !n.sup ? `${name} ${es ? 'en' : 'over'} ${say(n.sub)}, ${of}` : `${name}${from}${to}, ${of}`;
        }
        if (b?.t === 'fn' && ['lim', 'max', 'min', 'sup', 'inf'].includes(b.v)) return `${say(b)}${n.sub ? ` ${es ? 'cuando' : 'as'} ${say(n.sub)},` : ''} ${of}`;
        if (b?.t === 'fn' && b.v === 'log' && n.sub) return `${say(b)} ${es ? 'en base' : 'base'} ${say(n.sub)}${n.sup ? ` ${power(n.sup)}` : ''} ${of}`;
        if (b?.t === 'fn') return `${say(b)}${n.sub ? ` ${under(n.sub)}` : ''}${n.sup ? ` ${n.sup.t === 'row' ? power(n.sup) : power(n.sup)}` : ''} ${of}`;
        return `${say(n.base)}${n.sub ? ` ${under(n.sub)}` : ''}${n.sup ? ` ${power(n.sup)}` : ''}`;
      }
      case 'row': {
        const out: string[] = [];
        n.of.forEach((x, i) => {
          const before = n.of[i - 1];
          if (x.t === 'fence' && x.open === '(' && before && callable(before)) {
            const given = parts(x.of).findIndex((y) => y.t === 'sym' && y.v === '|');
            const inside = given > 0 ? `${sayRow(parts(x.of).slice(0, given))} ${es ? 'dado' : 'given'} ${sayRow(parts(x.of).slice(given + 1))}` : say(x.of);
            const plain = simple(x.of) || (given > 0 && parts(x.of).length === 3);
            out.push(`${of} ${inside}${plain ? '' : `, ${end} ${es ? 'del paréntesis' : 'of parenthesis'},`}`);
            return;
          }
          if (x.t === 'fn') return void out.push(`${say(x)}${n.of[i + 1] && n.of[i + 1].t !== 'fence' && !isOperator(n.of[i + 1]) ? ` ${of}` : ''}`);
          if (x.t === 'sym' && BIG.has(x.v)) return void out.push(`${say(x)} ${of}`);
          const fresh = i === 0 || (before?.t === 'sym' && RELATIONS.has(before.v));
          const alone = i === n.of.length - 1 || (n.of[i + 1].t === 'sym' && RELATIONS.has((n.of[i + 1] as { v: string }).v));
          const said = say(x, fresh && alone);
          // "1 over 2, m v squared": the pause tells where the fraction ends.
          out.push(x.t === 'frac' && !said.endsWith(',') && n.of[i + 1] && !isOperator(n.of[i + 1]) ? `${said},` : said);
        });
        return out.join(' ');
      }
    }
  };
  const sayRow = (of: Node[]) => say(of.length === 1 ? of[0] : { t: 'row', of });
  /** "f(x)" is f of x; "2 (x + 1)" and "n (n − 1)" are products. */
  const callable = (n: Node): boolean => (n.t === 'sym' ? /^[fghFGHPTNLJOSvuy]$/u.test(n.v) : n.t === 'fn' || (n.t === 'script' && callable(n.base) && !(n.sup && n.sup.t === 'num')));
  return say(tree, true).replace(/\s+/gu, ' ').replace(/ ,/gu, ',').replace(/,(?:\s*,)+/gu, ',').replace(/, *$/u, '').replace(/^,\s*/u, '').trim();
}

/** The same formula on one line, for the page and for the checks. */
export function showTex(n: Node): string {
  const wrap = (x: Node) => (parts(x).some((y, i) => i > 0 && isOperator(y)) ? `(${showTex(x)})` : showTex(x));
  const small: Record<string, string> = { '2': '²', '3': '³' };
  switch (n.t) {
    case 'sym':
      return SYMBOLS[n.v]?.[2] ?? n.v;
    case 'num':
    case 'fn':
      return n.v;
    case 'words':
      return ` ${n.v} `;
    case 'over':
      return n.mark === 'bar' ? `${showTex(n.of)}̄` : n.mark === 'hat' ? `${showTex(n.of)}̂` : showTex(n.of);
    case 'root':
      return `√(${showTex(n.of)})`;
    case 'frac':
      return `${wrap(n.up)} / ${wrap(n.down)}`;
    case 'fence':
      return `${n.open}${showTex(n.of)}${n.close || n.open}`;
    case 'script': {
      const sup = n.sup && showTex(n.sup);
      return `${showTex(n.base)}${n.sub ? `_${simple(n.sub) ? showTex(n.sub) : `(${showTex(n.sub)})`}` : ''}${sup ? (small[sup] ?? (sup === '′' ? sup : `^${simple(n.sup!) ? sup : `(${sup})`}`)) : ''}`;
    }
    case 'row':
      return n.of.map((x, i) => (isOperator(x) && !(i === 0) && !(x.t === 'sym' && x.v === ',') ? ` ${showTex(x)} ` : `${n.of[i - 1]?.t === 'fn' && x.t !== 'fence' ? ' ' : ''}${showTex(x)}`)).join('').replace(/\s+/gu, ' ').trim();
  }
}

/** What each letter of the Greek alphabet or symbol looks like to a program that expects ordinary text. */
const LOOKS: Record<string, string> = { α: 'aα', β: 'Bβß', γ: 'yγY', δ: 'δ8', ε: 'eεE', θ: 'θ0Oe', λ: 'λA', μ: 'μuµ', ν: 'vν', ρ: 'pρ', σ: 'oσ0', τ: 'tτ', φ: 'φ0', χ: 'xχX', ω: 'wω', π: 'πn', η: 'nη', Δ: 'ΔA', Σ: 'ΣE', Ω: 'ΩQ' };

/** Signs that change what a formula says and that one program can take for another. */
const SIGNS = /[<>≤≥≠≈±∈∉∪∩⊂⊆∅∀∃→∞]/gu;

/** It states something: an equation, an inequality, a membership. */
export const isStatement = (tree: Node) => parts(tree).some((n) => n.t === 'sym' && RELATIONS.has(n.v));

/** "E =" is half a formula, and so is one with an empty place in it. */
export function isWhole(tree: Node): boolean {
  const p = parts(tree);
  const [a, b] = [p[0], p[p.length - 1]];
  const sign = (n: Node | undefined) => n?.t === 'sym' && OPERATORS.has(n.v);
  return p.length > 0 && !sign(b) && !(sign(a) && !(a.t === 'sym' && ['-', 'pm', 'mp'].includes(a.v)));
}

/** Signs of the formula that the text reader did not see there: for these there is one witness and not two. */
export function unseenSigns(tree: Node, read: string): string[] {
  const seen: string[] = [...(read.match(SIGNS) ?? [])];
  return [...(showTex(tree).match(SIGNS) ?? [])].filter((c) => {
    const i = seen.indexOf(c);
    if (i >= 0) seen.splice(i, 1);
    return i < 0;
  });
}

/** True when the text reader saw in that place the same letters and figures, each as many times, and no other sign. */
export function sameMarks(tree: Node, read: string): boolean {
  // These look the same as capitals, and sound the same.
  const marks = (s: string) => [...s.normalize('NFKC').replace(/×/gu, showTex(tree).includes('×') ? '×' : 'x').replace(/[CKOPSUVWXZ]/gu, (c) => c.toLowerCase())].filter((c) => /[\p{L}\p{N}]/u.test(c));
  const signs = [...(showTex(tree).match(SIGNS) ?? [])];
  for (const c of read.match(SIGNS) ?? []) {
    const i = signs.indexOf(c);
    if (i < 0) return false;
    signs.splice(i, 1);
  }
  const seen = marks(read.replace(/[∑∫∏√∂]/gu, ''));
  const said = marks(showTex(tree));
  if (!said.length || seen.length !== said.length || !isWhole(tree)) return false;
  const greek = said.filter((c) => LOOKS[c]);
  for (const c of said.filter((x) => !LOOKS[x])) {
    const i = seen.indexOf(c);
    if (i < 0) return false;
    seen.splice(i, 1);
  }
  for (const c of greek) {
    const i = seen.findIndex((s) => LOOKS[c].includes(s));
    if (i < 0) return false;
    seen.splice(i, 1);
  }
  return true;
}
