/**
 * CONAN AI — Unified 7-Variant Model Registry & Routing Policy
 *
 * Single source of truth for all CONAN AI intelligence variants.
 * Free-first defaults use canonical included Gemini models + optional
 * self-hosted CONAN NEURO open-weight inference. Paid reasoning models
 * (gemini-4-neon, gemini-4-carbon) are never enabled unless explicitly
 * configured and approved via environment flag.
 */

export const CONAN_VARIANT_IDS = [
  'conan-flash',
  'conan-smart',
  'conan-pro',
  'conan-research',
  'conan-vision',
  'conan-neuro',
  'conan-creative',
];

export const MODEL_CAPABILITIES = {
  'gemini-3.5-flash-lite': {
    id: 'gemini-3.5-flash-lite',
    supportedThinkingLevels: ['minimal', 'low', 'medium', 'high'],
    supportsSearch: true,
    supportsUrlContext: true,
    supportsPdf: true,
    supportsImages: true,
    supportsFunctionTools: true,
    isPaidOnly: false,
  },
  'gemini-helium': {
    id: 'gemini-helium',
    supportedThinkingLevels: ['low', 'medium', 'high'],
    supportsSearch: true,
    supportsUrlContext: true,
    supportsPdf: true,
    supportsImages: true,
    supportsFunctionTools: true,
    isPaidOnly: false,
  },
  'gemini-4-hydrogen': {
    id: 'gemini-4-hydrogen',
    supportedThinkingLevels: ['low', 'medium', 'high'],
    supportsSearch: true,
    supportsUrlContext: true,
    supportsPdf: true,
    supportsImages: true,
    supportsFunctionTools: true,
    isPaidOnly: false,
  },
};

export const CONAN_VARIANTS = {
  'conan-flash': {
    id: 'conan-flash',
    label: 'CONAN Flash',
    shortLabel: 'Flash',
    tagline: 'Instant, crisp answers for quick doubts, flashcards & fast revision',
    primaryModel: 'gemini-3.5-flash-lite',
    fallbackModels: ['gemini-helium', 'gemini-4-hydrogen'],
    thinkingLevel: 'minimal',
    maxOutputTokens: 2048,
    maxContextTurns: 8,
    temperature: 0.3,
    tools: ['calculate_expression'],
    enableSearchByDefault: false,
    enableUrlContext: false,
    quotaTier: 'swift',
    legacyQuotaModel: 'gemini-3.1-flash-lite',
    preferNeuro: false,
    directive:
      'VARIANT: CONAN FLASH — Prioritize instant clarity and brevity. Lead directly with the verified answer in 1–2 crisp sentences, followed by minimal structured steps only when needed.',
  },
  'conan-smart': {
    id: 'conan-smart',
    label: 'CONAN Smart',
    shortLabel: 'Smart',
    tagline: 'Balanced everyday reasoning, homework help & NCERT/board explanations',
    primaryModel: 'gemini-helium',
    fallbackModels: ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'],
    thinkingLevel: 'medium',
    maxOutputTokens: 4096,
    maxContextTurns: 14,
    temperature: 0.4,
    tools: ['calculate_expression', 'lookup_curriculum'],
    enableSearchByDefault: false,
    enableUrlContext: false,
    quotaTier: 'swift',
    legacyQuotaModel: 'gemini-3.1-flash-lite',
    preferNeuro: false,
    directive:
      'VARIANT: CONAN SMART — Deliver balanced, crystal-clear everyday reasoning with clean step-by-step logic, exact formulas, and relatable examples. Use tools when verifying numbers or syllabus terms.',
  },
  'conan-pro': {
    id: 'conan-pro',
    label: 'CONAN Pro',
    shortLabel: 'Pro',
    tagline: 'Deep multi-step reasoning for hard Maths, Physics, coding & proofs',
    primaryModel: 'gemini-4-hydrogen',
    fallbackModels: ['gemini-helium', 'gemini-3.5-flash-lite'],
    thinkingLevel: 'high',
    maxOutputTokens: 8192,
    maxContextTurns: 24,
    temperature: 0.25,
    tools: ['calculate_expression', 'lookup_curriculum'],
    enableSearchByDefault: false,
    enableUrlContext: false,
    quotaTier: 'core',
    legacyQuotaModel: 'gemini-4-hydrogen',
    preferNeuro: false,
    directive:
      'VARIANT: CONAN PRO — Apply rigorous first-principles reasoning. State givens, verify edge cases/units/domains, call calculate_expression for numeric verification, flag common exam traps, and present a verified final answer.',
  },
  'conan-research': {
    id: 'conan-research',
    label: 'CONAN Research',
    shortLabel: 'Research',
    tagline: 'Live web research & fact verification with strict grounded citations',
    primaryModel: 'gemini-4-hydrogen',
    fallbackModels: ['gemini-helium'],
    thinkingLevel: 'medium',
    maxOutputTokens: 6144,
    maxContextTurns: 16,
    temperature: 0.2,
    tools: ['lookup_curriculum', 'calculate_expression'],
    enableSearchByDefault: true,
    enableUrlContext: true,
    quotaTier: 'core',
    legacyQuotaModel: 'gemini-4-hydrogen',
    preferNeuro: false,
    directive:
      'VARIANT: CONAN RESEARCH — Prioritize factual verification using live search/URL grounding. Clearly distinguish verified facts from uncertainty. NEVER fabricate URLs, dates, statistics, or citations not returned by tools.',
  },
  'conan-vision': {
    id: 'conan-vision',
    label: 'CONAN Vision',
    shortLabel: 'Vision',
    tagline: 'Textbook photos, handwritten solutions, diagrams & full PDF analysis',
    primaryModel: 'gemini-4-hydrogen',
    fallbackModels: ['gemini-helium'],
    thinkingLevel: 'medium',
    maxOutputTokens: 6144,
    maxContextTurns: 14,
    temperature: 0.2,
    tools: ['calculate_expression', 'lookup_curriculum'],
    enableSearchByDefault: false,
    enableUrlContext: false,
    quotaTier: 'core',
    legacyQuotaModel: 'gemini-4-hydrogen',
    preferNeuro: false,
    directive:
      'VARIANT: CONAN VISION — Carefully transcribe visible text, equations, tables, and diagram labels from the attached image or PDF before solving. If handwritten work contains an error, pinpoint the exact faulty line first.',
  },
  'conan-neuro': {
    id: 'conan-neuro',
    label: 'CONAN Neuro',
    shortLabel: 'Neuro',
    tagline: 'Interactive Socratic teaching tutor (open-weight engine when configured)',
    primaryModel: 'gemini-helium',
    fallbackModels: ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'],
    thinkingLevel: 'medium',
    maxOutputTokens: 4096,
    maxContextTurns: 18,
    temperature: 0.45,
    tools: ['lookup_curriculum', 'calculate_expression'],
    enableSearchByDefault: false,
    enableUrlContext: false,
    quotaTier: 'swift',
    legacyQuotaModel: 'gemini-3.1-flash-lite',
    preferNeuro: true,
    directive:
      'VARIANT: CONAN NEURO — Act as an interactive Socratic teacher. Break concepts into bite-sized milestones, use intuition + analogy first, verify mastery with one focused follow-up check question, and adapt to Hinglish/Hindi/English seamlessly.',
  },
  'conan-creative': {
    id: 'conan-creative',
    label: 'CONAN Creative',
    shortLabel: 'Creative',
    tagline: 'Video scripts, educational reels, story hooks, essays & analogies',
    primaryModel: 'gemini-helium',
    fallbackModels: ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'],
    thinkingLevel: 'low',
    maxOutputTokens: 6144,
    maxContextTurns: 14,
    temperature: 0.75,
    tools: ['lookup_curriculum'],
    enableSearchByDefault: false,
    enableUrlContext: false,
    quotaTier: 'swift',
    legacyQuotaModel: 'gemini-3.1-flash-lite',
    preferNeuro: false,
    directive:
      'VARIANT: CONAN CREATIVE — Produce vivid, memorable educational scripts, stories, analogies, and essays with strong pacing, hooks, visual cues, and factual accuracy anchored to the student syllabus.',
  },
};

const LEGACY_TO_VARIANT = {
  'gemini-3.1-flash-lite': 'conan-flash',
  'gemini-3.5-flash-lite': 'conan-flash',
  'gemini-helium': 'conan-smart',
  'gemini-4-hydrogen': 'conan-pro',
  'gemini-4-neon': 'conan-pro',
  'gemini-4-carbon': 'conan-pro',
};

export const PUBLIC_VARIANT_OPTIONS = [
  {
    id: 'conan-auto',
    label: 'CONAN Auto',
    tagline: 'Smart router: picks Flash, Smart, Pro, Research, Vision, Neuro, or Creative automatically',
    quotaTier: 'auto',
  },
  ...CONAN_VARIANT_IDS.map((id) => {
    const v = CONAN_VARIANTS[id];
    return {
      id: v.id,
      label: v.label,
      tagline: v.tagline,
      quotaTier: v.quotaTier,
      primaryModel: v.primaryModel,
    };
  }),
];

export function resolveVariantId(rawId) {
  const clean = String(rawId || '').trim().toLowerCase();
  if (clean === 'conan-auto' || !clean) return 'conan-auto';
  if (Object.prototype.hasOwnProperty.call(CONAN_VARIANTS, clean)) {
    return clean;
  }
  if (Object.prototype.hasOwnProperty.call(LEGACY_TO_VARIANT, clean)) {
    return LEGACY_TO_VARIANT[clean];
  }
  return 'conan-auto';
}

export function getVariantSpec(variantId) {
  const resolved = resolveVariantId(variantId);
  if (resolved === 'conan-auto') {
    return CONAN_VARIANTS['conan-smart'];
  }
  return CONAN_VARIANTS[resolved];
}

export function coerceThinkingLevelLower(modelId, desired) {
  const caps = MODEL_CAPABILITIES[modelId] || MODEL_CAPABILITIES['gemini-4-hydrogen'];
  const norm = String(desired || 'low').trim().toLowerCase();
  if (caps.supportedThinkingLevels.includes(norm)) {
    return norm;
  }
  if (norm === 'minimal' && caps.supportedThinkingLevels.includes('low')) {
    return 'low';
  }
  if (norm === 'xhigh' && caps.supportedThinkingLevels.includes('high')) {
    return 'high';
  }
  return caps.supportedThinkingLevels[0] || 'low';
}

export function selectAutoVariant({
  prompt,
  hasAttachment,
  attachmentKind,
  coreMode,
  taskCategory,
  complexity,
  enableSearch,
  preferEconomy,
}) {
  const lower = String(prompt || '').toLowerCase();

  if (hasAttachment || attachmentKind === 'pdf' || attachmentKind === 'image' || coreMode === 'vision') {
    return 'conan-vision';
  }
  if (coreMode === 'research' || enableSearch || /https?:\/\/\S+/i.test(lower)) {
    return 'conan-research';
  }
  if (
    /\b(script|storyboard|video script|reel|hook|story|poem|dialogue|analogy|comic|creative|write an essay|speech|letter|drama|skit)\b/.test(
      lower,
    )
  ) {
    return 'conan-creative';
  }
  if (
    /\b(teach me|tutor me|quiz me|socratic|step by step guide|samjhao|samjha do|help me understand|conceptually|practice with me)\b/.test(
      lower,
    )
  ) {
    return 'conan-neuro';
  }
  if (
    coreMode === 'reason' ||
    complexity === 'high' ||
    taskCategory === 'MATH_PROBLEM' ||
    taskCategory === 'CODING_ASSISTANCE' ||
    taskCategory === 'COMPLEX_REASONING'
  ) {
    return preferEconomy && complexity === 'low' ? 'conan-smart' : 'conan-pro';
  }
  if (
    complexity === 'low' &&
    (taskCategory === 'SIMPLE_QUESTION' || taskCategory === 'GENERAL_CONVERSATION')
  ) {
    return 'conan-flash';
  }
  return preferEconomy ? 'conan-flash' : 'conan-smart';
}

export function getCandidateModelsForVariant(variantId) {
  const spec = getVariantSpec(variantId);
  return Array.from(new Set([spec.primaryModel, ...spec.fallbackModels]));
}

export function getAllVariantIds() {
  return [...CONAN_VARIANT_IDS];
}

export function isValidRequestedModelOrVariant(rawId) {
  const clean = String(rawId || '').trim().toLowerCase();
  return (
    clean === 'conan-auto' ||
    Object.prototype.hasOwnProperty.call(CONAN_VARIANTS, clean) ||
    Object.prototype.hasOwnProperty.call(LEGACY_TO_VARIANT, clean)
  );
}
