/**
 * CONAN AI — Explainer Studio · Module A: Request Understanding Engine
 * Parses user topic/document requests and selects domain, audience, language,
 * narration style, aspect ratio, and core learning concepts.
 */

export const ALLOWED_DOMAINS = new Set(['math', 'science', 'history', 'technology', 'saas', 'cinematic', 'general']);
export const ALLOWED_LANGUAGES = new Set(['english', 'hinglish']);
export const ALLOWED_ASPECT_RATIOS = new Set(['16:9', '9:16']);
export const ALLOWED_NARRATION_STYLES = new Set([
  'educator',
  'friendly',
  'energetic',
  'documentary',
  'storyteller',
]);

// Map Explainer narration styles to existing voiceCatalog style presets
export const NARRATION_STYLE_MAP = Object.freeze({
  educator: {
    id: 'educator',
    label: 'Professional Educator',
    voiceStylePresetId: 'mentor',
    defaultEmotion: 'serious',
    defaultPersonaId: 'aria',
    toneCue: 'clear, structured, calm authority like a top university & YouTube educator',
  },
  friendly: {
    id: 'friendly',
    label: 'Friendly Teacher',
    voiceStylePresetId: 'friend',
    defaultEmotion: 'warm',
    defaultPersonaId: 'ananya',
    toneCue: 'approachable, warm, conversational teacher making hard ideas feel effortless',
  },
  energetic: {
    id: 'energetic',
    label: 'Energetic Explainer',
    voiceStylePresetId: 'revision',
    defaultEmotion: 'excited',
    defaultPersonaId: 'rohan',
    toneCue: 'punchy, fast-paced, curious creator energy with crisp visual hooks',
  },
  documentary: {
    id: 'documentary',
    label: 'Cinematic Documentary',
    voiceStylePresetId: 'calm',
    defaultEmotion: 'mysterious',
    defaultPersonaId: 'vikram',
    toneCue: 'cinematic, awe-inspiring, measured pauses like a science documentary',
  },
  storyteller: {
    id: 'storyteller',
    label: 'Conversational Storyteller',
    voiceStylePresetId: 'storyteller',
    defaultEmotion: 'curious',
    defaultPersonaId: 'kabir',
    toneCue: 'vivid everyday analogy, smooth natural rhythm, engaging narrative arc',
  },
});

const HINGLISH_REQUEST_RE =
  /\b(hinglish|hindi|samjha|samjhao|batao|kaise|kya|kyun|yaar|simple\s+mein|asaan|easy\s+hindi)\b/i;

const DOMAIN_PATTERNS = [
  {
    domain: 'saas',
    re: /\b(saas|startup|product launch|launch video|app promo|web app|dashboard|b2b|pricing|subscription|workflow|automation|crm|landing page|software demo|feature reveal|brand promo|ad video|marketing video|pitch deck|analytics)\b/i,
  },
  {
    domain: 'cinematic',
    re: /\b(cinematic|trailer|teaser|short film|animated story|imagine|dreamlike|neon city|cyberpunk|fantasy|sci-fi|higgsfield|camera orbit|dolly|slow motion|epic story|brand film|manifesto|documentary film|drama|anime film)\b/i,
  },
  {
    domain: 'math',
    re: /\b(equation|algebra|quadratic|calculus|derivative|integral|matrix|geometry|pythagoras|theorem|trigonometry|sine|cosine|probability|graph|parabola|logarithm|polynomial|fraction|ratio|prime|euler|formula|math|maths|mathematics)\b/i,
  },
  {
    domain: 'technology',
    re: /\b(ai|artificial intelligence|machine learning|neural network|llm|blockchain|crypto|bitcoin|algorithm|database|api|http|internet|encryption|quantum comput|cpu|gpu|compiler|python|javascript|code|software|cloud|server|cybersecurity|tcp|ip|docker|git|react)\b/i,
  },
  {
    domain: 'history',
    re: /\b(history|war|empire|revolution|independence|mughal|roman|gandhi|ancient|medieval|century|timeline|civilization|harappa|indus|ww2|world war|french revolution|industrial|dynasty|colonial|treaty|apollo|moon landing)\b/i,
  },
  {
    domain: 'science',
    re: /\b(photosynthesis|black hole|gravity|newton|physics|chemistry|biology|dna|rna|cell|mitochondria|atom|molecule|electron|proton|relativity|light|quantum|wave|electricity|circuit|voltage|heart|blood|lung|brain|evolution|climate|planet|orbit|solar|star|energy|entropy|enzyme|chemical|force|velocity|acceleration)\b/i,
  },
];

export function sanitizeExplainerText(raw, maxLen = 800) {
  return String(raw ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<\/?[^>]+>/g, '')
    .replace(/javascript:/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function detectDomainFromText(text) {
  const sample = String(text || '');
  for (const entry of DOMAIN_PATTERNS) {
    if (entry.re.test(sample)) return entry.domain;
  }
  return 'general';
}

export function detectLanguagePreference(prompt, explicitLanguage) {
  if (explicitLanguage === 'hinglish' || explicitLanguage === 'english') {
    return explicitLanguage;
  }
  return HINGLISH_REQUEST_RE.test(String(prompt || '')) ? 'hinglish' : 'english';
}

export function inferDefaultNarrationStyle(domain, prompt) {
  const p = String(prompt || '').toLowerCase();
  if (domain === 'saas') return 'energetic';
  if (domain === 'cinematic' || /cinematic|black hole|universe|space|mystery|dramatic|documentary/.test(p)) {
    return 'documentary';
  }
  if (/youtube|creator|energetic|hype|quick|fast|reel|short/.test(p)) {
    return 'energetic';
  }
  if (/story|imagine|history|empire|war|once/.test(p) || domain === 'history') {
    return 'storyteller';
  }
  if (/simple|easy|beginner|kid|class [6-9]|hinglish|friend/.test(p)) {
    return 'friendly';
  }
  return domain === 'math' || domain === 'technology' ? 'educator' : 'friendly';
}

export function inferAudience(prompt) {
  const p = String(prompt || '').toLowerCase();
  if (/kid|child|class [1-6]|elementary/.test(p)) return 'school beginners (ages 10–13)';
  if (/class (9|10)|cbse|ncert|board|high school/.test(p)) return 'high school students (Classes 9–10)';
  if (/class (11|12)|jee|neet|college|university|undergrad/.test(p)) return 'senior students & exam learners';
  if (/developer|engineer|programmer|senior|expert/.test(p)) return 'curious builders & developers';
  return 'general curious learners';
}

/**
 * Produces a structured production intent object without exposing internal reasoning.
 */
export function analyzeExplainerRequest({
  topic,
  documentText = '',
  language,
  aspectRatio = '16:9',
  narrationStyle = 'auto',
  voicePersonaId = 'auto',
}) {
  const cleanTopic = sanitizeExplainerText(topic, 500);
  const cleanDoc = sanitizeExplainerText(documentText, 3500);

  if (cleanTopic.length < 4 && cleanDoc.length < 20) {
    const err = new Error('Please describe the topic you want explained (at least a few words).');
    err.statusCode = 400;
    throw err;
  }

  const effectiveTopic =
    cleanTopic || `Explain the key concept from this study page: ${cleanDoc.slice(0, 120)}`;
  const combinedText = `${effectiveTopic} ${cleanDoc.slice(0, 600)}`;
  const domain = detectDomainFromText(combinedText);
  const resolvedLanguage = detectLanguagePreference(effectiveTopic, language);
  const resolvedAspectRatio = ALLOWED_ASPECT_RATIOS.has(aspectRatio) ? aspectRatio : '16:9';

  const resolvedStyle =
    narrationStyle && narrationStyle !== 'auto' && ALLOWED_NARRATION_STYLES.has(narrationStyle)
      ? narrationStyle
      : inferDefaultNarrationStyle(domain, effectiveTopic);

  const styleMeta = NARRATION_STYLE_MAP[resolvedStyle];
  const resolvedPersonaId =
    voicePersonaId && voicePersonaId !== 'auto' ? String(voicePersonaId).slice(0, 32) : styleMeta.defaultPersonaId;

  const isShortForm = resolvedAspectRatio === '9:16';
  const audience = inferAudience(effectiveTopic);

  const storytellingApproach =
    domain === 'saas'
      ? 'High-impact SaaS product launch film with glass UI mockups, animated cursor, live metrics & crisp CTA'
      : domain === 'cinematic'
        ? 'Cinema-grade Higgsfield-style directed sequence with dramatic camera rigs, letterbox depth & pro cuts'
        : domain === 'math'
          ? 'Visual derivation with animated equations and live curve plotting'
          : domain === 'science'
            ? 'Animated scientific diagram with labeled particle flow and cause-effect motion'
            : domain === 'history'
              ? 'Chronological animated timeline with milestone transitions and context cues'
              : domain === 'technology'
                ? 'Animated architecture flow diagram with pulsing data packets and crisp labels'
                : 'Editorial kinetic typography paired with animated visual metaphors';

  return {
    topic: effectiveTopic,
    documentExcerpt: cleanDoc.slice(0, 2200),
    hasDocumentContext: cleanDoc.length >= 20,
    domain,
    language: resolvedLanguage,
    aspectRatio: resolvedAspectRatio,
    isShortForm,
    maxDurationSec: 30,
    targetDurationSec: 26,
    narrationStyle: resolvedStyle,
    narrationStyleLabel: styleMeta.label,
    voiceStylePresetId: styleMeta.voiceStylePresetId,
    defaultEmotion: styleMeta.defaultEmotion,
    voicePersonaId: resolvedPersonaId,
    toneCue: styleMeta.toneCue,
    audience,
    storytellingApproach,
    requestedAtIso: new Date().toISOString(),
  };
}
