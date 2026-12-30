/**
 * CONAN AI — Server-Side Callable Tools & Verification Utilities
 *
 * Provides deterministic, zero-fabrication tools that Gemini can call via
 * Interactions API function calling:
 *   1. calculate_expression — Safe recursive-descent math evaluator (no eval/Function)
 *   2. lookup_curriculum    — Grounded NCERT/CBSE/ICSE curriculum retrieval
 *
 * Also extracts safe http(s) URLs for URL-context grounding and produces
 * concise, non-hidden reasoning summaries for UI transparency.
 */

import { retrieveCurriculumContext } from '../curriculumKnowledgeBase.js';

const MATH_CONSTANTS = {
  pi: Math.PI,
  e: Math.E,
};

const MATH_UNARY_FUNCTIONS = {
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
  log: (v) => Math.log10(v),
  log10: (v) => Math.log10(v),
  log2: (v) => Math.log2(v),
  exp: Math.exp,
  floor: Math.floor,
  ceil: Math.ceil,
  round: Math.round,
};

function sanitizeMathExpression(raw) {
  return String(raw || '')
    .trim()
    .replace(/^(?:y|f\s*\(\s*x\s*\))\s*=\s*/i, '')
    .replace(/−/g, '-')
    .replace(/×/g, '*')
    .replace(/·/g, '*')
    .replace(/÷/g, '/')
    .replace(/π/g, 'pi')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3')
    .slice(0, 180);
}

function tokenizeMath(input) {
  const tokens = [];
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
    if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '^' || ch === '%') {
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
    throw new Error(`Unsupported symbol: ${ch}`);
  }

  const withImplicit = [];
  for (let idx = 0; idx < tokens.length; idx += 1) {
    const curr = tokens[idx];
    const prev = withImplicit[withImplicit.length - 1];
    if (prev) {
      const prevIsValue =
        prev.type === 'number' ||
        prev.type === 'rparen' ||
        (prev.type === 'ident' && !(prev.value in MATH_UNARY_FUNCTIONS) && prev.value !== 'pow');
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

class SafeMathParser {
  constructor(tokens) {
    this.tokens = tokens;
    this.pos = 0;
  }
  peek() {
    return this.tokens[this.pos];
  }
  consume() {
    const tok = this.tokens[this.pos];
    this.pos += 1;
    return tok;
  }
  parse() {
    if (this.tokens.length === 0) throw new Error('Empty expression');
    const expr = this.parseAddSub();
    if (this.pos < this.tokens.length) throw new Error('Unexpected trailing token');
    return expr;
  }
  parseAddSub() {
    let left = this.parseMulDiv();
    while (this.peek()?.type === 'op' && (this.peek().value === '+' || this.peek().value === '-')) {
      const op = this.consume().value;
      const right = this.parseMulDiv();
      left = { kind: 'binary', op, left, right };
    }
    return left;
  }
  parseMulDiv() {
    let left = this.parseUnary();
    while (
      this.peek()?.type === 'op' &&
      (this.peek().value === '*' || this.peek().value === '/' || this.peek().value === '%')
    ) {
      const op = this.consume().value;
      const right = this.parseUnary();
      left = { kind: 'binary', op, left, right };
    }
    return left;
  }
  parseUnary() {
    if (this.peek()?.type === 'op' && (this.peek().value === '+' || this.peek().value === '-')) {
      const op = this.consume().value;
      return { kind: 'unary', op, arg: this.parseUnary() };
    }
    return this.parsePower();
  }
  parsePower() {
    const base = this.parsePrimary();
    if (this.peek()?.type === 'op' && this.peek().value === '^') {
      this.consume();
      return { kind: 'binary', op: '^', left: base, right: this.parseUnary() };
    }
    return base;
  }
  parsePrimary() {
    const tok = this.peek();
    if (!tok) throw new Error('Unexpected end of expression');
    if (tok.type === 'number') {
      this.consume();
      const value = Number(tok.value);
      if (!Number.isFinite(value)) throw new Error('Invalid number');
      return { kind: 'num', value };
    }
    if (tok.type === 'ident') {
      this.consume();
      const name = tok.value;
      if (this.peek()?.type === 'lparen') {
        this.consume();
        const args = [];
        if (this.peek()?.type !== 'rparen') {
          args.push(this.parseAddSub());
          while (this.peek()?.type === 'comma') {
            this.consume();
            args.push(this.parseAddSub());
          }
        }
        if (this.peek()?.type !== 'rparen') throw new Error('Missing closing parenthesis');
        this.consume();
        if (name !== 'pow' && !Object.prototype.hasOwnProperty.call(MATH_UNARY_FUNCTIONS, name)) {
          throw new Error(`Unsupported function: ${name}`);
        }
        return { kind: 'call', fn: name, args };
      }
      if (Object.prototype.hasOwnProperty.call(MATH_CONSTANTS, name)) {
        return { kind: 'num', value: MATH_CONSTANTS[name] };
      }
      return { kind: 'var', name };
    }
    if (tok.type === 'lparen') {
      this.consume();
      const inner = this.parseAddSub();
      if (this.peek()?.type !== 'rparen') throw new Error('Missing closing parenthesis');
      this.consume();
      return inner;
    }
    throw new Error(`Unexpected token: ${tok.value}`);
  }
}

function evalMathAst(node, vars) {
  switch (node.kind) {
    case 'num':
      return node.value;
    case 'var':
      if (Object.prototype.hasOwnProperty.call(vars, node.name)) {
        return Number(vars[node.name]);
      }
      throw new Error(`Unbound variable: ${node.name}`);
    case 'unary': {
      const v = evalMathAst(node.arg, vars);
      return node.op === '-' ? -v : v;
    }
    case 'binary': {
      const l = evalMathAst(node.left, vars);
      const r = evalMathAst(node.right, vars);
      if (node.op === '+') return l + r;
      if (node.op === '-') return l - r;
      if (node.op === '*') return l * r;
      if (node.op === '/') return r === 0 ? NaN : l / r;
      if (node.op === '%') return r === 0 ? NaN : l % r;
      if (node.op === '^') return Math.pow(l, r);
      return NaN;
    }
    case 'call': {
      if (node.fn === 'pow' && node.args.length === 2) {
        return Math.pow(evalMathAst(node.args[0], vars), evalMathAst(node.args[1], vars));
      }
      if (
        !Object.prototype.hasOwnProperty.call(MATH_UNARY_FUNCTIONS, node.fn) ||
        node.args.length !== 1
      ) {
        return NaN;
      }
      return MATH_UNARY_FUNCTIONS[node.fn](evalMathAst(node.args[0], vars));
    }
    default:
      return NaN;
  }
}

export function calculateSafeExpression(rawExpression, variables = {}) {
  try {
    const cleaned = sanitizeMathExpression(rawExpression);
    if (!cleaned) {
      return { ok: false, error: 'Empty math expression.' };
    }
    const safeVars = {};
    if (variables && typeof variables === 'object') {
      for (const [k, v] of Object.entries(variables)) {
        const num = Number(v);
        if (/^[a-zA-Z_][a-zA-Z0-9_]{0,16}$/.test(k) && Number.isFinite(num)) {
          safeVars[k.toLowerCase()] = num;
        }
      }
    }
    const tokens = tokenizeMath(cleaned);
    const ast = new SafeMathParser(tokens).parse();
    const val = evalMathAst(ast, safeVars);
    if (!Number.isFinite(val)) {
      return { ok: false, expression: cleaned, error: 'Result is undefined or infinite.' };
    }
    const rounded = Math.abs(val) < 1e-12 ? 0 : Number(val.toPrecision(12));
    return {
      ok: true,
      expression: cleaned,
      value: rounded,
      formatted: String(rounded),
    };
  } catch (err) {
    return {
      ok: false,
      expression: String(rawExpression || '').slice(0, 120),
      error: err instanceof Error ? err.message : 'Invalid expression.',
    };
  }
}

function isBlockedHost(hostname) {
  const host = String(hostname || '').toLowerCase();
  return (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === '169.254.169.254' ||
    host.endsWith('.internal') ||
    host.endsWith('.local') ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host)
  );
}

export function extractSafeUrlsFromPrompt(prompt) {
  const matches = String(prompt || '').match(/https?:\/\/[^\s<>)"'\]}]+/gi) || [];
  const valid = [];
  const seen = new Set();
  for (const raw of matches) {
    try {
      const cleaned = raw.replace(/[.,;:!?]+$/, '');
      const u = new URL(cleaned);
      if ((u.protocol === 'https:' || u.protocol === 'http:') && !isBlockedHost(u.hostname)) {
        if (!seen.has(u.href)) {
          seen.add(u.href);
          valid.push(u.href);
        }
      }
    } catch {
      // ignore malformed URL
    }
    if (valid.length >= 4) break;
  }
  return valid;
}

export const CONAN_FUNCTION_TOOL_DEFS = {
  calculate_expression: {
    type: 'function',
    name: 'calculate_expression',
    description:
      'Safely evaluates arithmetic, algebraic, trigonometric (radians), logarithmic, and power expressions to verify exact numerical calculations before answering.',
    parameters: {
      type: 'object',
      properties: {
        expression: {
          type: 'string',
          description: 'Math expression to evaluate, e.g. "(12^2 + 5^2)^0.5" or "sin(pi/6) * 20".',
        },
        variables: {
          type: 'object',
          description: 'Optional numeric variable bindings, e.g. {"x": 3}.',
        },
      },
      required: ['expression'],
    },
  },
  lookup_curriculum: {
    type: 'function',
    name: 'lookup_curriculum',
    description:
      'Looks up verified NCERT/CBSE/ICSE syllabus definitions, formulas, and chapter context for the active student class and board.',
    parameters: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'Topic, formula, or chapter name to retrieve.',
        },
      },
      required: ['query'],
    },
  },
};

export function buildInteractionTools({
  allowedFunctionTools = [],
  enableSearch = false,
  enableUrlContext = false,
}) {
  const tools = [];
  for (const toolName of allowedFunctionTools) {
    const def = CONAN_FUNCTION_TOOL_DEFS[toolName];
    if (def) tools.push(def);
  }
  if (enableSearch) {
    tools.push({ type: 'google_search' });
  }
  if (enableUrlContext) {
    tools.push({ type: 'url_context' });
  }
  return tools;
}

export function executeConanFunctionTool(name, args = {}, context = {}) {
  if (name === 'calculate_expression') {
    return calculateSafeExpression(args?.expression, args?.variables);
  }
  if (name === 'lookup_curriculum') {
    const query = String(args?.query || '').trim().slice(0, 300);
    if (!query) {
      return { ok: false, error: 'Query is required.' };
    }
    const found = retrieveCurriculumContext({
      prompt: query,
      recentHistoryText: '',
      selectedClass: context.selectedClass || 'Class 10',
      board: context.board || 'CBSE',
      taskCategory: context.taskCategory || 'SCIENCE_EXPLANATION',
    });
    return {
      ok: true,
      matched: Boolean(found?.text),
      context: found?.text ? String(found.text).slice(0, 2200) : 'No exact local NCERT snippet matched; rely on verified syllabus knowledge.',
    };
  }
  return { ok: false, error: `Unknown tool: ${name}` };
}

export function buildConciseReasoningSummary({
  variantLabel,
  thinkingTier,
  toolsUsed = [],
  sourcesCount = 0,
  searchFallback = false,
  fallbackUsed = false,
  providerUsed = 'gemini',
}) {
  const parts = [];
  if (variantLabel) parts.push(variantLabel);
  if (thinkingTier) parts.push(`${String(thinkingTier).toLowerCase()} reasoning`);
  if (toolsUsed.includes('calculate_expression')) parts.push('verified math via calculator tool');
  if (toolsUsed.includes('lookup_curriculum')) parts.push('checked NCERT curriculum');
  if (sourcesCount > 0) parts.push(`grounded with ${sourcesCount} web source${sourcesCount > 1 ? 's' : ''}`);
  else if (searchFallback) parts.push('web search unavailable (no live sources cited)');
  if (fallbackUsed) parts.push(`fallback routed to ${providerUsed}`);
  return parts.join(' · ');
}

export function verifyAssistantResponse({ text, sources = [], expectedSearch = false }) {
  const warnings = [];
  const trimmed = String(text || '').trim();
  if (!trimmed) {
    warnings.push('empty_output');
  }
  // Check for fabricated URLs when web search was requested but zero grounded sources were returned
  const urlMatches = trimmed.match(/https?:\/\/[^\s<>)"'\]}]+/gi) || [];
  if (expectedSearch && sources.length === 0 && urlMatches.length > 0) {
    warnings.push('unverified_links_without_grounding');
  }
  return {
    passed: warnings.length === 0,
    warnings,
    sourceCount: Array.isArray(sources) ? sources.length : 0,
    charCount: trimmed.length,
  };
}
