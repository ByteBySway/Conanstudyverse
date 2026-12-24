import { buildMemoryBlock, sanitizeMemories, sanitizePriorContext } from './memoryContext.js';
import {
  buildReasoningProtocol,
  resolveReasoningDepth,
  shouldUseReasonEngine,
} from './reasonEngine.js';
import { buildResearchDirective, hasUrlInPrompt, shouldRunResearch } from './researchEngine.js';

const ALLOWED_MODES = new Set(['auto', 'reason', 'research', 'vision']);
const ALLOWED_DEPTHS = new Set(['concise', 'balanced', 'deep']);

const DEVANAGARI_RE = /[\u0900-\u097F]/;
const HINGLISH_RE =
  /\b(hai|hain|kya|kaise|kyu|kyun|nahi|nahin|bhai|yaar|samjhao|batao|karo|mein|aur|wala|wali|bhi|bohot|bahut|thik|theek|accha|matlab|padhai|sawal)\b/i;

export function normalizeCoreMode(rawMode) {
  return ALLOWED_MODES.has(rawMode) ? rawMode : 'auto';
}

export function normalizeResponseDepth(rawDepth) {
  return ALLOWED_DEPTHS.has(rawDepth) ? rawDepth : 'balanced';
}

export function detectUserLanguage(prompt) {
  const text = String(prompt || '');
  if (DEVANAGARI_RE.test(text)) return 'hindi';
  const hinglishMatches = text.match(new RegExp(HINGLISH_RE.source, 'gi')) || [];
  if (hinglishMatches.length >= 2) return 'hinglish';
  return 'english';
}

export function classifyCoreIntent({
  mode,
  taskCategory,
  hasAttachment,
  attachmentKind,
  useResearch,
  useReason,
}) {
  if (mode === 'vision' || (hasAttachment && attachmentKind === 'image')) return 'vision';
  if (hasAttachment && attachmentKind === 'text') return 'document';
  if (mode === 'research' || useResearch) return 'research';
  if (mode === 'reason') return 'reason';
  if (taskCategory === 'MATH_PROBLEM') return 'math';
  if (taskCategory === 'CODING_ASSISTANCE') return 'code';
  if (taskCategory === 'EXAM_PREPARATION') return 'exam';
  if (taskCategory === 'WRITING_AND_LANGUAGE') return 'writing';
  if (useReason) return 'reason';
  return 'chat';
}

/**
 * Central CONAN CORE orchestration step.
 * Determines intent, active subsystems, response depth, language profile,
 * safe memory/prior-context injection, and modular system directive.
 */
export function orchestrateCoreTurn(params) {
  const prompt = String(params.prompt || '').trim();
  const requestedMode = normalizeCoreMode(params.mode);
  const requestedDepth = normalizeResponseDepth(params.depth);
  const hasAttachment = Boolean(params.hasAttachment);
  const attachmentKind = params.attachmentKind || null;
  const attachmentMime = params.attachmentMime || '';
  const taskCategory = params.taskCategory || 'GENERAL_CONVERSATION';
  const complexity = params.complexity || 'low';
  const voiceMode = Boolean(params.voiceMode);
  const isGuest = Boolean(params.isGuest);

  const memories = isGuest ? [] : sanitizeMemories(params.memories);
  const priorContext = isGuest ? [] : sanitizePriorContext(params.priorContext);
  const useMemory = memories.length > 0 || priorContext.length > 0;

  const useResearch = shouldRunResearch(prompt, requestedMode);
  const hasUrl = hasUrlInPrompt(prompt);
  const useReason = shouldUseReasonEngine({
    prompt,
    mode: requestedMode,
    taskCategory,
    complexity,
  });
  const effectiveDepth = resolveReasoningDepth({
    mode: requestedMode,
    depth: requestedDepth,
    active: useReason,
  });
  const useVision = hasAttachment;
  const language = detectUserLanguage(prompt);
  const intent = classifyCoreIntent({
    mode: requestedMode,
    taskCategory,
    hasAttachment,
    attachmentKind,
    useResearch,
    useReason,
  });

  const capabilitiesUsed = [];
  if (useReason) capabilitiesUsed.push('reason');
  if (useResearch) capabilitiesUsed.push('research');
  if (useVision) capabilitiesUsed.push('vision');
  if (useMemory) capabilitiesUsed.push('memory');
  if (voiceMode) capabilitiesUsed.push('voice');

  const sections = [];

  // CONAN Response Intelligence directive
  const responseIntel = [
    'CONAN CORE 1.0 — RESPONSE INTELLIGENCE',
    '- Maintain continuity with the conversation and avoid repeating explanations you already gave.',
    `- Language alignment: Detected "${language}". Respond seamlessly in the user's exact language (Hindi in Devanagari, natural Hinglish, or clear English).`,
    effectiveDepth === 'concise'
      ? '- Depth: CONCISE — lead immediately with the direct answer and essential takeaway without filler.'
      : effectiveDepth === 'deep'
        ? '- Depth: DEEP — provide thorough intuition, derivations/examples, edge cases, and clear structured headings.'
        : '- Depth: BALANCED — clear, well-paced explanation tailored to the question complexity.',
  ];
  if (voiceMode) {
    responseIntel.push(
      '- Voice-friendly mode: use crisp, speakable sentences and avoid heavy ASCII tables or dense symbol walls.',
    );
  }
  sections.push(responseIntel.join('\n'));

  // CONAN Vision directive
  if (useVision) {
    const isPdf = attachmentMime === 'application/pdf';
    sections.push(
      [
        'CONAN VISION & DOCUMENT PROTOCOL',
        attachmentKind === 'image'
          ? '- Carefully inspect all visible text, diagrams, labels, formulas, charts, and handwritten work in the image/screenshot before answering.'
          : isPdf
            ? '- Analyze the extracted PDF content faithfully. Cite exact sections, definitions, or figures from the document, and flag if a chart/diagram could not be extracted.'
            : '- Analyze the attached document faithfully, answering strictly from its contents plus standard domain knowledge when asked to explain.',
        '- Never guess unreadable characters; explicitly ask for a clearer crop or confirmation if something is blurry.',
      ].join('\n'),
    );
  }

  // CONAN Reason directive
  const reasonBlock = buildReasoningProtocol({
    active: useReason,
    explicitMode: requestedMode === 'reason',
    depth: effectiveDepth,
  });
  if (reasonBlock) sections.push(reasonBlock);

  // CONAN Research directive
  const researchBlock = buildResearchDirective({
    active: useResearch,
    hasUrl,
  });
  if (researchBlock) sections.push(researchBlock);

  // CONAN Memory directive
  const memoryBlock = buildMemoryBlock({ memories, priorContext });
  if (memoryBlock) sections.push(memoryBlock);

  return {
    intent,
    requestedMode,
    effectiveDepth,
    language,
    useReason,
    useResearch,
    useVision,
    useMemory,
    voiceMode,
    memoryUsedCount: memories.length + priorContext.length,
    capabilitiesUsed,
    directiveText: sections.join('\n\n'),
  };
}

/**
 * Public non-secret capability manifest for UI controls and future CONAN NEURO integration.
 */
export function getCoreCapabilitiesManifest({ isConfigured }) {
  return {
    version: '1.0.0',
    configured: Boolean(isConfigured),
    systems: {
      core: {
        name: 'CONAN CORE',
        status: 'active',
        modes: ['auto', 'reason', 'research', 'vision'],
        depths: ['concise', 'balanced', 'deep'],
        languages: ['english', 'hindi', 'hinglish'],
      },
      reason: {
        name: 'CONAN REASON',
        status: 'active',
        features: [
          'task_decomposition',
          'approach_evaluation',
          'step_by_step_verification',
          'uncertainty_flagging',
          'self_correction',
        ],
      },
      memory: {
        name: 'CONAN MEMORY',
        status: 'active',
        storage: 'firestore_owner_scoped',
        categories: ['preference', 'goal', 'project', 'fact', 'style'],
        supportsPriorConversationRetrieval: true,
        maxItemsPerRequest: 15,
      },
      vision: {
        name: 'CONAN VISION',
        status: 'active',
        supportedInputs: ['image/png', 'image/jpeg', 'image/webp', 'application/pdf', 'text/plain'],
        features: ['screenshot_qa', 'handwriting_check', 'pdf_text_analysis'],
      },
      research: {
        name: 'CONAN RESEARCH',
        status: 'active',
        engine: 'google_search_grounding',
        verifiedCitationsOnly: true,
        gracefulFallback: true,
      },
      voice: {
        name: 'CONAN VOICE',
        status: 'active',
        features: ['speech_to_text', 'transcript_refinement', 'tts_adapter', 'interruption_abort'],
      },
    },
    routing: {
      strategy: 'complexity_latency_capability',
      tiers: [
        { id: 'conan-auto', label: 'Conan Auto', role: 'adaptive_routing' },
        { id: 'gemini-3.1-flash-lite', label: 'Conan Swift', role: 'low_latency' },
        { id: 'gemini-4-hydrogen', label: 'Conan Core', role: 'deep_reasoning_multimodal' },
      ],
    },
    neuroIntegrationContract: {
      ready: true,
      sharedPipeline: '/api/conan/chat',
      supportsStructuredIntelligenceMeta: true,
    },
  };
}
