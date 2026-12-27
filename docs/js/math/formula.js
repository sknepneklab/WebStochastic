// Formulas such as "(R + r*cos(v))*cos(u)", their exact derivatives, and fast functions made from them.
//
// A formula becomes a tree. Equal parts of all trees are the same object, so each of them is calculated only once.
// Only the names, numbers and functions listed here can appear in the program that is generated in the end.

const { PI } = Math;
const FUNCTIONS = ['sin', 'cos', 'tan', 'sinh', 'cosh', 'tanh', 'asin', 'acos', 'atan', 'exp', 'log', 'sqrt', 'abs'];
const OTHER_NAMES = { ln: 'log', arcsin: 'asin', arccos: 'acos', arctan: 'atan' };
export const isFunction = (name) => FUNCTIONS.includes(OTHER_NAMES[name] ?? name);

// ------------------------------------------------------------------- reading

const SIGNS = { '−': '-', '–': '-', '·': '*', '×': '*', '²': '^2', '³': '^3', π: 'pi', '[': '(', ']': ')' };

/** The words of a formula: { kind: 'number' | 'name' | 'sign', text } */
export function words(text) {
  const clean = String(text).replace(/[−–·×²³π[\]]/g, (c) => SIGNS[c]).replaceAll('**', '^'), out = [], pattern = /\s*(?:(\d+\.?\d*(?:[eE][-+]?\d+)?|\.\d+(?:[eE][-+]?\d+)?)|([A-Za-z_]\w*)|([-+*/^()]))/y;
  while (pattern.lastIndex < clean.length) {
    const start = pattern.lastIndex, found = pattern.exec(clean);
    if (!found) {
      const rest = clean.slice(start).trim();
      if (!rest) break;
      throw new Error(`I do not understand “${rest[0]}” in “${text}”.`);
    }
    out.push(found[1] ? { kind: 'number', text: found[1] } : found[2] ? { kind: 'name', text: found[2] } : { kind: 'sign', text: found[3] });
  }
  return out;
}

/** A formula as HTML: names in italics, powers raised, and no signs for products */
export function pretty(text) {
  let list;
  try { list = words(text); } catch { return ''; }
  const power = (i) => list[i]?.kind === 'sign' && list[i].text === '^';
  let out = '';
  for (let i = 0; i < list.length; i++) {
    const { kind, text: t } = list[i], before = list[i - 1];
    if (power(i)) {                                        // one word, or everything in brackets
      let end = i + 1;
      if (list[end]?.text === '-') end++;
      if (list[end]?.text === '(') for (let depth = 0; end < list.length; end++) {
        if (list[end].text === '(') depth++;
        if (list[end].text === ')' && !--depth) break;
      }
      out += `<sup>${pretty(list.slice(i + 1, end + 1).map((w) => w.text).join(' '))}</sup>`;
      i = end;
    } else if (kind === 'sign') out += t === '*' ? ' ' : t === '-' ? (before && before.text !== '(' ? ' − ' : '−') : t === '+' ? ' + ' : t;
    else if (t === 'pi') out += 'π';
    else out += kind === 'number' || FUNCTIONS.includes(t) || OTHER_NAMES[t] ? t : `<i>${t}</i>`;
  }
  return out;
}

/** Trees for formulas in some names. Parts are { op, args, value or name, id }. */
export class Formulas {
  constructor(names) {
    this.names = new Set(names);
    this.parts = new Map();
    this.slopes = new Map();
  }

  #part(op, args, more) {
    const key = `${op}|${more ?? ''}|${args.map((a) => a.id).join()}`;
    if (!this.parts.has(key)) this.parts.set(key, { op, args, value: op === 'number' ? more : undefined, name: op === 'number' ? undefined : more, id: this.parts.size });
    return this.parts.get(key);
  }

  number(value) { return this.#part('number', [], Object.is(value, -0) ? 0 : value); }
  name(name) { return this.#part('name', [], name); }

  add(a, b) {
    if (a.op === 'number' && b.op === 'number') return this.number(a.value + b.value);
    if (a.value === 0) return b;
    if (b.value === 0) return a;
    if (a === b) return this.times(this.number(2), a);
    return a.id < b.id ? this.#part('+', [a, b]) : this.#part('+', [b, a]);
  }

  times(a, b) {
    if (a.op === 'number' && b.op === 'number') return this.number(a.value * b.value);
    if (b.op === 'number') [a, b] = [b, a];
    if (a.value === 0) return a;
    if (a.value === 1) return b;
    if (a.op === 'number' && b.op === '*' && b.args[0].op === 'number') return this.times(this.number(a.value * b.args[0].value), b.args[1]);
    if (b.op === '*' && b.args[0].op === 'number') return this.times(b.args[0], this.times(a, b.args[1]));       // numbers come first
    if (a.op === '*' && a.args[0].op === 'number') return this.times(a.args[0], this.times(a.args[1], b));
    if (a === b) return this.power(a, this.number(2));
    return a.op === 'number' || a.id < b.id ? this.#part('*', [a, b]) : this.#part('*', [b, a]);
  }

  minus(a, b) { return this.add(a, this.times(this.number(-1), b)); }

  over(a, b) {
    if (b.op === 'number') return this.times(this.number(1 / b.value), a);
    if (a.value === 0) return a;
    return a === b ? this.number(1) : this.#part('/', [a, b]);
  }

  power(a, b) {
    if (b.value === 0) return this.number(1);
    if (b.value === 1) return a;
    if (a.op === 'number' && b.op === 'number') return this.number(a.value ** b.value);
    return this.#part('^', [a, b]);
  }

  call(name, a) { return a.op === 'number' ? this.number(Math[name](a.value)) : this.#part('call', [a], name); }

  /** The tree of a formula */
  read(text) {
    const list = words(text), what = `“${text}”`;
    let i = 0;
    const next = () => list[i]?.text, is = (...signs) => list[i]?.kind === 'sign' && signs.includes(list[i].text);
    const fail = (why) => { throw new Error(`${why} in ${what}.`); };
    const close = () => { if (!is(')')) fail('A bracket is not closed');  i++; };
    const atom = () => {
      const word = list[i++];
      if (!word) return fail('Something is missing at the end');
      if (word.kind === 'number') return this.number(Number(word.text));
      if (word.kind === 'name') {
        const name = OTHER_NAMES[word.text] ?? word.text;
        if (FUNCTIONS.includes(name) && !this.names.has(name)) {
          if (!is('(')) fail(`Write brackets after “${word.text}”`);
          i++;
          const inside = sum();
          close();
          return this.call(name, inside);
        }
        if (this.names.has(word.text)) return this.name(word.text);
        if (word.text === 'pi') return this.number(PI);
        return fail(`I do not know the name “${word.text}”`);
      }
      if (word.text !== '(') return fail(`“${word.text}” is in the wrong place`);
      const inside = sum();
      close();
      return inside;
    };
    const factor = () => {
      if (is('-')) { i++;  return this.times(this.number(-1), factor()); }
      if (is('+')) { i++;  return factor(); }
      const base = atom();
      if (!is('^')) return base;
      i++;
      return this.power(base, factor());
    };
    const product = () => {
      let left = factor();
      while (i < list.length && !is('+', '-', ')')) {
        if (is('/')) { i++;  left = this.over(left, factor()); }
        else {                                           // the sign of a product may be left out
          if (is('*')) i++;
          left = this.times(left, factor());
        }
      }
      return left;
    };
    const sum = () => {
      let left = product();
      while (is('+', '-')) left = list[i++].text === '+' ? this.add(left, product()) : this.minus(left, product());
      return left;
    };
    if (!list.length) throw new Error('A formula is empty.');
    const tree = sum();
    if (i < list.length) fail(`“${next()}” is in the wrong place`);
    return tree;
  }

  /** The derivative of a tree with respect to a name */
  slope(a, x) {
    const key = `${a.id}|${x}`;
    if (!this.slopes.has(key)) this.slopes.set(key, this.#slope(a, x));
    return this.slopes.get(key);
  }

  #slope(a, x) {
    const n = (v) => this.number(v), [p, q] = a.args, d = (b) => this.slope(b, x), by = (f, g) => this.times(f, g);
    switch (a.op) {
      case 'number': return n(0);
      case 'name': return n(a.name === x ? 1 : 0);
      case '+': return this.add(d(p), d(q));
      case '*': return this.add(by(d(p), q), by(p, d(q)));
      case '/': return this.minus(this.over(d(p), q), this.over(by(p, d(q)), by(q, q)));
      case '^': {
        const first = by(by(q, this.power(p, this.minus(q, n(1)))), d(p));
        return d(q).value === 0 ? first : this.add(first, by(by(a, this.call('log', p)), d(q)));
      }
      default: {
        const f = (name) => this.call(name, p), one = n(1), square = by(p, p);
        const outer = {
          sin: () => f('cos'), cos: () => by(n(-1), f('sin')), tan: () => this.add(one, by(a, a)),
          sinh: () => f('cosh'), cosh: () => f('sinh'), tanh: () => this.minus(one, by(a, a)),
          asin: () => this.over(one, this.call('sqrt', this.minus(one, square))), acos: () => this.over(n(-1), this.call('sqrt', this.minus(one, square))), atan: () => this.over(one, this.add(one, square)),
          exp: () => a, log: () => this.over(one, p), sqrt: () => this.over(n(0.5), a), abs: () => this.over(p, a),
        }[a.name];
        return d(p).value === 0 ? n(0) : by(outer(), d(p));
      }
    }
  }

  /** A function (...variables, p, out) that writes the values of all trees into out. p: values of the parameters, in order */
  compile(trees, variables, parameters) {
    const done = new Map(), lines = [];
    const code = (a) => {
      if (a.op === 'number') return Number.isFinite(a.value) ? `(${a.value})` : 'NaN';
      if (done.has(a.id)) return done.get(a.id);
      if (a.op === 'name') return variables.includes(a.name) ? `x${variables.indexOf(a.name)}` : `p[${parameters.indexOf(a.name)}]`;
      const [p, q] = a.args.map(code), whole = a.op === '^' && [2, 3, 4].includes(a.args[1].value);
      const text = whole ? Array(a.args[1].value).fill(p).join(' * ') : a.op === '^' ? `Math.pow(${p}, ${q})` : a.op === 'call' ? `Math.${a.name}(${p})` : `${p} ${a.op} ${q}`;
      const name = `t${a.id}`;
      lines.push(`const ${name} = ${text};`);
      done.set(a.id, name);
      return name;
    };
    const ends = trees.map((tree, i) => `out[${i}] = ${code(tree)};`);
    return new Function(...variables.map((_, i) => `x${i}`), 'p', 'out', [...lines, ...ends].join('\n'));
  }
}

/** The value of a formula that has only parameters, such as "2*pi*n" */
export function valueOf(text, parameters = {}) {
  const names = Object.keys(parameters), all = new Formulas(names), out = [0];
  all.compile([all.read(String(text))], [], names)(names.map((name) => parameters[name]), out);
  if (!Number.isFinite(out[0])) throw new Error(`“${text}” is not a number.`);
  return out[0];
}

/** Functions for the coordinates x, y and z and their derivatives. order: how many times to differentiate.
 *  For one variable t, out holds r, r', r'', ...; for two, r, r_u, r_v, r_uu, r_uv, r_vv. */
export function compileMap({ x, y, z }, variables, parameters, order) {
  const all = new Formulas([...variables, ...parameters]), r = [x, y, z].map((text) => all.read(text)), d = (list, name) => list.map((a) => all.slope(a, name));
  const lists = [r];
  if (variables.length === 1) for (let k = 0; k < order; k++) lists.push(d(lists[k], variables[0]));
  else {
    const [u, v] = variables, ru = d(r, u), rv = d(r, v);
    lists.push(ru, rv, d(ru, u), d(ru, v), d(rv, v));
  }
  return all.compile(lists.flat(), variables, parameters);
}
