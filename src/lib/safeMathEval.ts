/**
 * Safe recursive-descent mathematical expression evaluator for CONAN LEARN interactive graphs.
 * Zero eval() or Function() usage — strictly parses arithmetic, powers, variables (x), constants (pi, e),
 * and standard elementary functions (sin, cos, tan, asin, acos, atan, sqrt, cbrt, abs, ln, log, exp, floor, ceil).
 */

type TokenType = 'number' | 'ident' | 'op' | 'lparen' | 'rparen' | 'comma';

interface Token {
  type: TokenType;
  value: string;
}

const CONSTANTS: Record<string, number> = {
  pi: Math.PI,
  e: Math.E,
};

const UNARY_FUNCTIONS: Record<string, (v: number) => number> = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  asin: Math.asin,
  acos: Math.acos,
  atan: Math.atan,
  sinh: Math.sinh,
  cosh: Math.cosh,
  tanh: Math.tanh,
  sqrt: Math.sqrt,
  cbrt: Math.cbrt,
  abs: Math.abs,
  ln: Math.log,
  log: (v: number) => Math.log10(v),
  log10: (v: number) => Math.log10(v),
  log2: (v: number) => Math.log2(v),
  exp: Math.exp,
  floor: Math.floor,
  ceil: Math.ceil,
  round: Math.round,
};

function sanitizeExpression(raw: string): string {
  let expr = raw.trim();
  // Strip leading "y =" or "f(x) ="
  expr = expr.replace(/^(?:y|f\s*\(\s*x\s*\))\s*=\s*/i, '');
  // Normalize unicode minus, multiplication, pi, superscripts
  expr = expr
    .replace(/−/g, '-')
    .replace(/×/g, '*')
    .replace(/·/g, '*')
    .replace(/÷/g, '/')
    .replace(/π/g, 'pi')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3');
  return expr.slice(0, 140);
}

function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const s = input.trim();

  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }

    if ((ch >= '0' && ch <= '9') || (ch === '.' && s[i + 1] >= '0' && s[i + 1] <= '9')) {
      let num = '';
      let hasDot = false;
      while (i < s.length && ((s[i] >= '0' && s[i] <= '9') || (s[i] === '.' && !hasDot))) {
        if (s[i] === '.') hasDot = true;
        num += s[i];
        i += 1;
      }
      tokens.push({ type: 'number', value: num });
      continue;
    }

    if (/[a-zA-Z_]/.test(ch)) {
      let ident = '';
      while (i < s.length && /[a-zA-Z0-9_]/.test(s[i])) {
        ident += s[i];
        i += 1;
      }
      tokens.push({ type: 'ident', value: ident.toLowerCase() });
      continue;
    }

    if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '^') {
      tokens.push({ type: 'op', value: ch });
      i += 1;
      continue;
    }

    if (ch === '(') {
      tokens.push({ type: 'lparen', value: '(' });
      i += 1;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'rparen', value: ')' });
      i += 1;
      continue;
    }
    if (ch === ',') {
      tokens.push({ type: 'comma', value: ',' });
      i += 1;
      continue;
    }

    throw new Error(`Unsupported symbol in math expression: ${ch}`);
  }

  // Insert implicit multiplication (e.g. 2x -> 2*x, 2(x+1) -> 2*(x+1), xsin(x) -> x*sin(x), (x)(x+1))
  const withImplicit: Token[] = [];
  for (let idx = 0; idx < tokens.length; idx += 1) {
    const curr = tokens[idx];
    const prev = withImplicit[withImplicit.length - 1];
    if (prev) {
      const prevIsValue =
        prev.type === 'number' ||
        prev.type === 'rparen' ||
        (prev.type === 'ident' && !(prev.value in UNARY_FUNCTIONS) && prev.value !== 'pow');
      const currStartsValue =
        curr.type === 'ident' || curr.type === 'lparen' || curr.type === 'number';
      if (prevIsValue && currStartsValue) {
        withImplicit.push({ type: 'op', value: '*' });
      }
    }
    withImplicit.push(curr);
  }

  return withImplicit;
}

type AstNode =
  | { kind: 'num'; value: number }
  | { kind: 'var'; name: string }
  | { kind: 'unary'; op: '+' | '-'; arg: AstNode }
  | { kind: 'binary'; op: '+' | '-' | '*' | '/' | '^'; left: AstNode; right: AstNode }
  | { kind: 'call'; fn: string; args: AstNode[] };

class Parser {
  private pos = 0;
  constructor(private readonly tokens: Token[]) {}

  private peek(): Token | undefined {
    return this.tokens[this.pos];
  }

  private consume(): Token {
    const tok = this.tokens[this.pos];
    this.pos += 1;
    return tok;
  }

  parse(): AstNode {
    if (this.tokens.length === 0) {
      throw new Error('Empty expression');
    }
    const expr = this.parseAddSub();
    if (this.pos < this.tokens.length) {
      throw new Error('Unexpected trailing token');
    }
    return expr;
  }

  private parseAddSub(): AstNode {
    let left = this.parseMulDiv();
    while (this.peek()?.type === 'op' && (this.peek()?.value === '+' || this.peek()?.value === '-')) {
      const op = this.consume().value as '+' | '-';
      const right = this.parseMulDiv();
      left = { kind: 'binary', op, left, right };
    }
    return left;
  }

  private parseMulDiv(): AstNode {
    let left = this.parseUnary();
    while (this.peek()?.type === 'op' && (this.peek()?.value === '*' || this.peek()?.value === '/')) {
      const op = this.consume().value as '*' | '/';
      const right = this.parseUnary();
      left = { kind: 'binary', op, left, right };
    }
    return left;
  }

  private parseUnary(): AstNode {
    if (this.peek()?.type === 'op' && (this.peek()?.value === '+' || this.peek()?.value === '-')) {
      const op = this.consume().value as '+' | '-';
      const arg = this.parseUnary();
      return { kind: 'unary', op, arg };
    }
    return this.parsePower();
  }

  private parsePower(): AstNode {
    const base = this.parsePrimary();
    if (this.peek()?.type === 'op' && this.peek()?.value === '^') {
      this.consume();
      const exponent = this.parseUnary();
      return { kind: 'binary', op: '^', left: base, right: exponent };
    }
    return base;
  }

  private parsePrimary(): AstNode {
    const tok = this.peek();
    if (!tok) throw new Error('Unexpected end of expression');

    if (tok.type === 'number') {
      this.consume();
      const val = Number(tok.value);
      if (!Number.isFinite(val)) throw new Error('Invalid number');
      return { kind: 'num', value: val };
    }

    if (tok.type === 'ident') {
      this.consume();
      const name = tok.value;
      if (this.peek()?.type === 'lparen') {
        this.consume();
        const args: AstNode[] = [];
        if (this.peek()?.type !== 'rparen') {
          args.push(this.parseAddSub());
          while (this.peek()?.type === 'comma') {
            this.consume();
            args.push(this.parseAddSub());
          }
        }
        if (this.peek()?.type !== 'rparen') {
          throw new Error('Missing closing parenthesis');
        }
        this.consume();
        if (name !== 'pow' && !Object.prototype.hasOwnProperty.call(UNARY_FUNCTIONS, name)) {
          throw new Error(`Unsupported function: ${name}`);
        }
        return { kind: 'call', fn: name, args };
      }
      if (Object.prototype.hasOwnProperty.call(CONSTANTS, name)) {
        return { kind: 'num', value: CONSTANTS[name] };
      }
      if (name !== 'x' && name !== 't') {
        throw new Error(`Unsupported variable: ${name}`);
      }
      return { kind: 'var', name };
    }

    if (tok.type === 'lparen') {
      this.consume();
      const inner = this.parseAddSub();
      if (this.peek()?.type !== 'rparen') {
        throw new Error('Missing closing parenthesis');
      }
      this.consume();
      return inner;
    }

    throw new Error(`Unexpected token: ${tok.value}`);
  }
}

function evalAst(node: AstNode, x: number): number {
  switch (node.kind) {
    case 'num':
      return node.value;
    case 'var':
      if (node.name === 'x' || node.name === 't') return x;
      return NaN;
    case 'unary': {
      const v = evalAst(node.arg, x);
      return node.op === '-' ? -v : v;
    }
    case 'binary': {
      const l = evalAst(node.left, x);
      const r = evalAst(node.right, x);
      switch (node.op) {
        case '+':
          return l + r;
        case '-':
          return l - r;
        case '*':
          return l * r;
        case '/':
          return r === 0 ? NaN : l / r;
        case '^':
          return Math.pow(l, r);
      }
    }
    case 'call': {
      if (node.fn === 'pow' && node.args.length === 2) {
        return Math.pow(evalAst(node.args[0], x), evalAst(node.args[1], x));
      }
      if (!Object.prototype.hasOwnProperty.call(UNARY_FUNCTIONS, node.fn) || node.args.length !== 1) {
        return NaN;
      }
      return UNARY_FUNCTIONS[node.fn](evalAst(node.args[0], x));
    }
  }
}

export function compileMathExpression(rawExpression: string): ((x: number) => number) | null {
  try {
    const cleaned = sanitizeExpression(rawExpression);
    if (!cleaned) return null;
    const tokens = tokenize(cleaned);
    const ast = new Parser(tokens).parse();
    // Smoke-test evaluation
    evalAst(ast, 1);
    return (x: number) => {
      const val = evalAst(ast, x);
      return Number.isFinite(val) ? val : NaN;
    };
  } catch {
    return null;
  }
}
