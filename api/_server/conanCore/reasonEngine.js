const DEEP_REASONING_RE =
  /\b(derive|derivation|prove|proof|prove that|show that|step by step|analyze|analyse|compare|evaluate|trade[\s-]*offs?|architecture|debug|why does|why is|how does|design|optimize|optimise|plan|strategy|multi[\s-]*step|calculate|solve|equation|differential|integration|integral|probability|matrix|algorithm|complexity|big[\s-]*o|kirchhoff|thermodynamics|quantum|jee|neet|olympiad|case[\s-]*based|verify|check my work|find the error|mistake)\b/i;

export function shouldUseReasonEngine({
  prompt,
  mode = 'auto',
  taskCategory = 'GENERAL_CONVERSATION',
  complexity = 'low',
}) {
  if (mode === 'reason') return true;
  if (
    taskCategory === 'MATH_PROBLEM' ||
    taskCategory === 'CODING_ASSISTANCE' ||
    complexity === 'high'
  ) {
    return true;
  }
  const text = String(prompt || '').trim();
  if (text.length > 260) return true;
  return DEEP_REASONING_RE.test(text);
}

export function resolveReasoningDepth({ mode = 'auto', depth = 'balanced', active = false }) {
  if (depth === 'concise' || depth === 'balanced' || depth === 'deep') {
    if (mode === 'reason' && depth === 'concise') return 'balanced';
    return depth;
  }
  if (mode === 'reason') return 'deep';
  return active ? 'balanced' : 'concise';
}

export function buildReasoningProtocol({ active, explicitMode = false, depth = 'balanced' }) {
  if (!active) return '';

  const lines = [
    'CONAN REASON WORKFLOW (MULTI-STEP VERIFICATION)',
    '1. Decompose the problem into clear, smaller sub-problems before solving.',
    '2. Evaluate candidate approaches or formulas when multiple methods exist, and pick the cleanest valid one.',
    '3. Execute each step explicitly, preserving exact symbols, assumptions, and units.',
    '4. Self-verify arithmetic, algebraic signs, edge cases, code logic, and factual consistency BEFORE presenting the final answer.',
    '5. Flag genuine uncertainty or missing inputs clearly — never bluff or present assumptions as proven facts.',
    '6. If you spot a mistake or contradiction during your work, explicitly correct it and state the verified result.',
  ];

  if (explicitMode || depth === 'deep') {
    lines.push(
      '- Present a crisp **Reasoning Summary** section (key plan & checks performed) followed by the clear, structured **Final Answer**.',
      '- Do not expose hidden chain-of-thought rambling; keep the reasoning summary tight, readable, and directly useful.',
    );
  }

  return lines.join('\n');
}
