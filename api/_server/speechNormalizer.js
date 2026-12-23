/**
 * Shared math, chemistry, markdown, and formatting speech normalizer (server ESM).
 * Converts equations, LaTeX, subscripts, symbols, URLs, and markdown into natural
 * spoken words so the neural voice never reads raw symbols aloud.
 */

const CHEMICAL_FORMULAS = [
  [/(?<![A-Za-z])C_?\{?6\}?H_?\{?12\}?O_?\{?6\}?(?![A-Za-z0-9])/g, ' glucose '],
  [/(?<![A-Za-z])CO_?\{?2\}?(?![A-Za-z0-9])/g, ' carbon dioxide '],
  [/(?<![A-Za-z])H_?\{?2\}?SO_?\{?4\}?(?![A-Za-z0-9])/g, ' sulfuric acid '],
  [/(?<![A-Za-z])H_?\{?2\}?O(?![A-Za-z0-9])/g, ' water '],
  [/(?<![A-Za-z])HCl(?![A-Za-z0-9])/g, ' hydrochloric acid '],
  [/(?<![A-Za-z])NaCl(?![A-Za-z0-9])/g, ' sodium chloride '],
  [/(?<![A-Za-z])NaOH(?![A-Za-z0-9])/g, ' sodium hydroxide '],
  [/(?<![A-Za-z])O_?\{?2\}?(?![A-Za-z0-9])/g, ' oxygen '],
  [/(?<![A-Za-z])N_?\{?2\}?(?![A-Za-z0-9])/g, ' nitrogen '],
  [/(?<![A-Za-z])H_?\{?2\}?(?![A-Za-z0-9])/g, ' hydrogen '],
  [/\bATP\b/g, 'A T P'],
  [/\bADP\b/g, 'A D P'],
  [/\bDNA\b/g, 'D N A'],
  [/\bRNA\b/g, 'R N A'],
  [/\bNADPH\b/g, 'N A D P H'],
];

function replaceBalancedFractions(expr) {
  let out = String(expr || '');
  let guard = 0;
  while (guard < 8) {
    guard += 1;
    const match = out.match(/\\d?frac\s*\{/);
    if (!match || match.index === undefined) break;
    const start = match.index;
    let i = start + match[0].length;
    let depth = 1;
    while (i < out.length && depth > 0) {
      if (out[i] === '{') depth += 1;
      else if (out[i] === '}') depth -= 1;
      i += 1;
    }
    if (depth !== 0) break;
    const num = out.slice(start + match[0].length, i - 1);
    while (i < out.length && /\s/.test(out[i])) i += 1;
    if (out[i] !== '{') break;
    const denStart = i + 1;
    i += 1;
    depth = 1;
    while (i < out.length && depth > 0) {
      if (out[i] === '{') depth += 1;
      else if (out[i] === '}') depth -= 1;
      i += 1;
    }
    if (depth !== 0) break;
    const den = out.slice(denStart, i - 1);
    out = `${out.slice(0, start)}${num} divided by ${den}${out.slice(i)}`;
  }
  return out;
}

function normalizeLatexExpression(expr) {
  let out = replaceBalancedFractions(expr);
  out = out
    .replace(/\\text\{([^}]*)\}/g, '$1')
    .replace(/\\mathrm\{([^}]*)\}/g, '$1')
    .replace(/\\mathbf\{([^}]*)\}/g, '$1')
    .replace(/\\rightarrow|\\longrightarrow|\\to\b/g, ' gives ')
    .replace(/\\Rightarrow|\\implies/g, ' implies ')
    .replace(/\\leftrightarrow/g, ' is in equilibrium with ')
    .replace(/\\left|\\right/g, '')
    .replace(/\\sqrt\[([^\]]+)\]\{([^}]+)\}/g, '$1 root of $2')
    .replace(/\\sqrt\{([^}]+)\}/g, 'square root of $1')
    .replace(/\\pm/g, ' plus or minus ')
    .replace(/\\mp/g, ' minus or plus ')
    .replace(/\\times|\\cdot/g, ' times ')
    .replace(/\\div/g, ' divided by ')
    .replace(/\\neq|\\ne/g, ' is not equal to ')
    .replace(/\\approx/g, ' is approximately ')
    .replace(/\\leq|\\le/g, ' less than or equal to ')
    .replace(/\\geq|\\ge/g, ' greater than or equal to ')
    .replace(/\\infty/g, ' infinity ')
    .replace(/\\pi/g, ' pi ')
    .replace(/\\theta/g, ' theta ')
    .replace(/\\alpha/g, ' alpha ')
    .replace(/\\beta/g, ' beta ')
    .replace(/\\gamma/g, ' gamma ')
    .replace(/\\delta|\\Delta/g, ' delta ')
    .replace(/\\lambda/g, ' lambda ')
    .replace(/\\omega/g, ' omega ')
    .replace(/\\Omega/g, ' ohms ')
    .replace(/\\mu/g, ' mu ')
    .replace(/\\sum/g, ' sum of ')
    .replace(/\\int/g, ' integral of ')
    .replace(/\\degree|\^\\circ/g, ' degrees ')
    .replace(/\\sin/g, ' sine ')
    .replace(/\\cos/g, ' cosine ')
    .replace(/\\tan/g, ' tangent ')
    .replace(/\\log/g, ' log ')
    .replace(/\\ln/g, ' natural log ')
    .replace(/\^\{?2\}?/g, ' squared ')
    .replace(/\^\{?3\}?/g, ' cubed ')
    .replace(/\^\{([^}]+)\}/g, ' to the power $1 ')
    .replace(/\^([a-zA-Z0-9+-]+)/g, ' to the power $1 ')
    .replace(/_\{([^}]+)\}/g, ' $1 ')
    .replace(/_([a-zA-Z0-9]+)/g, ' $1 ')
    .replace(/[{}]/g, ' ')
    .replace(/\\/g, ' ')
    .replace(/=/g, ' equals ')
    .replace(/\+/g, ' plus ')
    .replace(/\s-\s/g, ' minus ');
  return out;
}

export function normalizeTextForNaturalSpeech(raw, maxLen = 1400) {
  let text = String(raw || '');
  if (!text.trim()) return '';

  // Remove structured board code blocks and raw code snippets
  text = text
    .replace(/```neuro-board[\s\S]*?```/gi, '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1');

  // Remove markdown links, images, and raw URLs
  text = text
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/https?:\/\/\S+/g, ' ');

  // Handle common standalone & inline chemical formulas before stripping LaTeX subscripts
  for (const [pattern, spoken] of CHEMICAL_FORMULAS) {
    text = text.replace(pattern, spoken);
  }

  // Normalize display & inline LaTeX before stripping symbols
  text = text
    .replace(/\$\$([\s\S]*?)\$\$/g, (_m, inner) => ` ${normalizeLatexExpression(inner)} `)
    .replace(/\$([^$]+)\$/g, (_m, inner) => ` ${normalizeLatexExpression(inner)} `)
    .replace(/\\\[([\s\S]*?)\\\]/g, (_m, inner) => ` ${normalizeLatexExpression(inner)} `)
    .replace(/\\\(([\s\S]*?)\\\)/g, (_m, inner) => ` ${normalizeLatexExpression(inner)} `);

  // Handle common Unicode scientific/math symbols
  text = text
    .replace(/±/g, ' plus or minus ')
    .replace(/×/g, ' times ')
    .replace(/÷/g, ' divided by ')
    .replace(/≈/g, ' approximately ')
    .replace(/≠/g, ' not equal to ')
    .replace(/≤/g, ' less than or equal to ')
    .replace(/≥/g, ' greater than or equal to ')
    .replace(/→|⟶|➔/g, ' gives ')
    .replace(/⇒/g, ' implies ')
    .replace(/⇌|↔/g, ' is in equilibrium with ')
    .replace(/√/g, ' square root of ')
    .replace(/π/g, ' pi ')
    .replace(/θ/g, ' theta ')
    .replace(/Δ/g, ' delta ')
    .replace(/Ω/g, ' ohms ')
    .replace(/°\s*C/g, ' degrees Celsius ')
    .replace(/°\s*F/g, ' degrees Fahrenheit ')
    .replace(/°/g, ' degrees ')
    .replace(/²/g, ' squared ')
    .replace(/³/g, ' cubed ')
    .replace(/∞/g, ' infinity ')
    .replace(/½/g, ' one half ')
    .replace(/¼/g, ' one quarter ')
    .replace(/¾/g, ' three quarters ')
    .replace(/%/g, ' percent ')
    .replace(/&/g, ' and ')
    .replace(/(\d+)\s*=\s*/g, '$1 equals ')
    .replace(/([a-zA-Z])\^2\b/g, '$1 squared')
    .replace(/([a-zA-Z])\^3\b/g, '$1 cubed')
    .replace(/(\d+)\s*\/\s*(\d+)/g, '$1 over $2');

  // Strip markdown formatting characters & bullets cleanly while preserving natural pauses
  text = text
    .replace(/^\s*[-*•]\s+/gm, '')
    .replace(/^\s*#{1,6}\s+/gm, '')
    .replace(/[*_~#>|\\]+/g, ' ')
    // Strip emoji symbols so voice never reads emoji names aloud
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '')
    // Normalize repeated punctuation & whitespace while keeping natural rhythm pauses
    .replace(/\s*—\s*|\s*–\s*/g, ', ')
    .replace(/([,;:.!?]){2,}/g, '$1')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();

  return text.slice(0, maxLen);
}
