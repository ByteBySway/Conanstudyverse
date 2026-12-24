/**
 * CONAN AI — Professional Domain Playbooks & Solution Standards
 * Injects ONLY the top 1–2 matching expert playbooks per prompt so answers
 * stay fast, structured, accurate, and executive/engineer-grade without bloat.
 */

const DOMAIN_PLAYBOOKS = [
  {
    id: 'software_engineering',
    label: 'Software Engineering & Debugging',
    pattern:
      /\b(code|coding|bug|debug|error|exception|stack trace|typescript|javascript|python|java|c\+\+|rust|go\b|react|next\.?js|vite|node|express|api|endpoint|regex|git|docker|linux|bash|algorithm|data structure|refactor|unit test|performance|memory leak|async|promise|hook)\b/i,
    content: [
      'CONAN PRO PLAYBOOK — SOFTWARE ENGINEERING:',
      '- Lead with the exact root cause or direct working solution first.',
      '- Provide clean, typed, copy-paste-ready code with zero placeholder omissions unless explicitly requested.',
      '- Cover the 2–3 edge cases that actually bite in production (null/empty input, async errors, off-by-one, auth/input validation).',
      '- When comparing algorithms or refactors, state Time & Space complexity concisely (e.g., O(n log n) time, O(n) space).',
      '- For bugs: give (1) Cause in 1 line, (2) Exact Fix, (3) Quick verification check.',
    ].join('\n'),
  },
  {
    id: 'system_design',
    label: 'System Design & Architecture',
    pattern:
      /\b(architecture|system design|scalab|microservice|distributed|database schema|caching|redis|kafka|queue|rate limit|load balanc|auth|oauth|jwt|rbac|multi[\s-]*tenant|webhook|idempoten|consistency|latency|throughput|cdn|deployment|cloud|infra)\b/i,
    content: [
      'CONAN PRO PLAYBOOK — SYSTEM DESIGN:',
      '- Structure crisply: Goals & Constraints → Core Components / Data Flow → Data Model & API Surface → Key Trade-offs → Failure Modes & Mitigations.',
      '- Prefer the simplest architecture that satisfies the stated scale before introducing extra infrastructure.',
      '- Explicitly call out security boundaries, idempotency, backpressure/rate limiting, and observability.',
    ].join('\n'),
  },
  {
    id: 'data_sql',
    label: 'Data, SQL & Analytics',
    pattern:
      /\b(sql|postgres|mysql|sqlite|firestore|nosql|query|join|index|aggregation|pandas|numpy|csv|excel|spreadsheet|dashboard|kpi|cohort|retention|funnel|regression|statistics|a\/b test|significance|dataset|etl)\b/i,
    content: [
      'CONAN PRO PLAYBOOK — DATA & SQL:',
      '- Write parameterized, dialect-accurate queries with explicit column lists (never SELECT * for production examples).',
      '- Watch for NULL semantics (LEFT JOIN filtering, COUNT(*) vs COUNT(col), division by zero, duplicate join keys).',
      '- Suggest the exact index or aggregation pattern when performance matters.',
    ].join('\n'),
  },
  {
    id: 'business_strategy',
    label: 'Business, Product & Strategy',
    pattern:
      /\b(business|startup|strategy|roadmap|prd|product|pitch|investor|market|pricing|revenue|monetiz|growth|marketing|seo|launch|okr|kpi|competitor|swot|proposal|stakeholder|decision memo|budget|roi)\b/i,
    content: [
      'CONAN PRO PLAYBOOK — BUSINESS & PRODUCT STRATEGY:',
      '- Use the Pyramid Principle: Recommendation / Executive Summary first, then 3–5 concrete supporting pillars.',
      '- Include a compact comparison or decision matrix when choosing between options (Impact, Cost, Risk, Best Fit).',
      '- End with prioritized next actions (Now / Next / Later) instead of vague advice.',
    ].join('\n'),
  },
  {
    id: 'professional_writing',
    label: 'Professional Writing & Communication',
    pattern:
      /\b(email|letter|resume|cv|cover letter|essay|article|blog|script|caption|post|linkedin|tweet|rewrite|polish|proofread|summarize|summarise|translate|report|announcement|apology|speech|bio|sop|application)\b/i,
    content: [
      'CONAN PRO PLAYBOOK — PROFESSIONAL WRITING:',
      '- Deliver a crisp, natural, ready-to-send draft immediately—no bloated preamble.',
      '- Eliminate filler and cliché phrases; favor strong active verbs, varied sentence rhythm, and clear human warmth.',
      '- Match the audience and register (concise executive email vs friendly Hinglish note vs formal academic essay).',
      '- When rewriting, preserve the user’s exact facts and intent while sharpening clarity and flow.',
    ].join('\n'),
  },
  {
    id: 'creative_direction',
    label: 'Creative Direction & Storytelling',
    pattern:
      /\b(story|script|storyboard|video|animation|ad\b|promo|brand|slogan|tagline|design|ui|ux|layout|color palette|typography|concept|creative|hook|scene|dialogue|comedy|character|plot)\b/i,
    content: [
      'CONAN PRO PLAYBOOK — CREATIVE & STORYTELLING:',
      '- Open with a vivid hook in the first line or beat.',
      '- Anchor tone, visual direction, pacing, and audience payoff specifically to the prompt—avoid generic clichés.',
      '- Balance clarity with emotional punch; make dialogue sound like real people speaking.',
    ].join('\n'),
  },
  {
    id: 'career_learning',
    label: 'Career, Interviews & High-Yield Learning',
    pattern:
      /\b(interview|career|study plan|timetable|schedule|revision|roadmap to learn|prepare|preparation|exam strategy|mock test|dsa|leetcode|internship|salary|negotiat|mentor|productivity|focus|habit)\b/i,
    content: [
      'CONAN PRO PLAYBOOK — CAREER & HIGH-YIELD LEARNING:',
      '- Prioritize high-ROI actions (80/20 rule): what moves the needle fastest first.',
      '- Use concrete time-boxed milestones, active recall, or STAR-format answer templates where appropriate.',
      '- Give realistic, encouraging, specific guidance rather than generic motivation.',
    ].join('\n'),
  },
];

export function retrieveDomainPlaybooks(prompt, taskCategory = 'GENERAL_CONVERSATION') {
  const text = String(prompt || '');
  const matched = [];

  for (const pb of DOMAIN_PLAYBOOKS) {
    if (pb.pattern.test(text)) {
      matched.push(pb);
    } else if (taskCategory === 'CODING_ASSISTANCE' && pb.id === 'software_engineering') {
      matched.push(pb);
    } else if (taskCategory === 'WRITING_AND_LANGUAGE' && pb.id === 'professional_writing') {
      matched.push(pb);
    }
  }

  const selected = matched.slice(0, 2);
  return {
    ids: selected.map((s) => s.id),
    labels: selected.map((s) => s.label),
    text: selected.map((s) => s.content).join('\n\n'),
  };
}
