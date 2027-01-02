/**
 * CONAN AI — Explainer Studio · Module C: Scriptwriting Engine
 * Writes crisp, natural, non-robotic English or Hinglish explainer scripts
 * strictly budgeted for a <= 30 second video, with automatic duration estimation
 * and trimming before narration synthesis.
 */

import { getSharedGenAiClient } from '../aiRouter.js';
import { sanitizeExplainerText } from './requestUnderstandingEngine.js';
import { extractJsonSafe } from './researchFactCheckEngine.js';

const SCRIPT_MODEL = 'gemini-helium';
const SCRIPT_TIMEOUT_MS = 28_000;

// Calibrated to Gemini neural TTS speaking pace (natural breath pauses included)
const WORDS_PER_SEC_ENGLISH = 2.45;
const WORDS_PER_SEC_HINGLISH = 2.25;
const SCENE_BREATH_PAD_SEC = 0.55;
const HARD_MAX_SCRIPT_SEC = 28.0; // leave headroom for final fade & transitions <= 30s

function getGeminiKey() {
  return String(process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim();
}

export function countSpokenWords(text) {
  return String(text || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

export function estimateSpeechSeconds(text, language = 'english') {
  const words = countSpokenWords(text);
  if (words === 0) return 0;
  const wps = language === 'hinglish' ? WORDS_PER_SEC_HINGLISH : WORDS_PER_SEC_ENGLISH;
  // Add small natural pause penalty for punctuation
  const pauses = (String(text).match(/[.!?…—]/g) || []).length * 0.16;
  return Math.round((words / wps + pauses) * 100) / 100;
}

function trimSentenceToWordBudget(text, maxWords) {
  const clean = sanitizeExplainerText(text, 280);
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length <= maxWords) return clean;
  // Prefer stopping at a sentence boundary inside the budget
  const joined = words.slice(0, maxWords).join(' ');
  const lastPeriod = Math.max(joined.lastIndexOf('.'), joined.lastIndexOf('?'), joined.lastIndexOf('!'));
  if (lastPeriod >= Math.floor(joined.length * 0.6)) {
    return joined.slice(0, lastPeriod + 1).trim();
  }
  return `${joined.replace(/[,;:\s]+$/, '')}.`;
}

/**
 * Guarantees total estimated script duration fits inside HARD_MAX_SCRIPT_SEC.
 */
export function enforceScriptDurationBudget(segments, language) {
  const estimateTotal = (list) =>
    list.reduce((sum, s) => sum + estimateSpeechSeconds(s.narration, language) + SCENE_BREATH_PAD_SEC, 0);

  let next = segments.map((s) => ({
    ...s,
    estimatedDurationSec: Math.round((estimateSpeechSeconds(s.narration, language) + SCENE_BREATH_PAD_SEC) * 10) / 10,
  }));

  let total = estimateTotal(next);
  let pass = 0;
  while (total > HARD_MAX_SCRIPT_SEC && pass < 3) {
    const ratio = (HARD_MAX_SCRIPT_SEC - 1.2) / Math.max(total, 1);
    next = next.map((seg) => {
      const currentWords = countSpokenWords(seg.narration);
      const targetWords = Math.max(7, Math.floor(currentWords * ratio));
      const trimmed = trimSentenceToWordBudget(seg.narration, targetWords);
      return {
        ...seg,
        narration: trimmed,
        caption: trimmed.length <= 92 ? trimmed : trimSentenceToWordBudget(seg.caption || trimmed, 14),
        estimatedDurationSec:
          Math.round((estimateSpeechSeconds(trimmed, language) + SCENE_BREATH_PAD_SEC) * 10) / 10,
      };
    });
    total = estimateTotal(next);
    pass += 1;
  }

  return {
    segments: next,
    totalEstimatedSec: Math.round(total * 10) / 10,
    totalWords: next.reduce((sum, s) => sum + countSpokenWords(s.narration), 0),
    wasTrimmed: pass > 0,
  };
}

export async function generateExplainerScript(intent, research) {
  const apiKey = getGeminiKey();
  if (!apiKey) {
    const err = new Error('GEMINI_API_KEY is not configured on the server.');
    err.statusCode = 503;
    throw err;
  }
  const { ai } = await getSharedGenAiClient(apiKey);
  if (!ai) {
    const err = new Error('Gemini client could not be initialized.');
    err.statusCode = 503;
    throw err;
  }

  const languageRules =
    intent.language === 'hinglish'
      ? `LANGUAGE: Natural conversational Hinglish (Roman Hindi + English code-switching).
- Keep scientific, technical, and mathematical English words natural — DO NOT force clunky Hindi translations!
- Style example: "Imagine karo, agar Earth suddenly rotate karna band kar de... toh kya hoga? Let's see this visually."
- Sound like a smart, friendly Indian educator talking naturally.`
      : `LANGUAGE: Clear, natural Indian English with human conversational rhythm.
- Short punchy sentences. Zero robotic phrasing, zero filler intros like "Welcome back to another video".`;

  const maxTotalWords = intent.language === 'hinglish' ? 54 : 60;

  const directorRules =
    intent.domain === 'saas'
      ? `FORMAT: Apple / Linear / Stripe-grade SaaS product launch film.
- Beat 1 (hook): Sharp pain-point or bold category-defining claim (zero fluff!).
- Beat 2 (setup): Name the solution & show the core interface immediately.
- Beat 3 (demonstration): Concrete workflow/speed advantage or visual proof.
- Beat 4 (takeaway): Quantified outcome, trust metric, or transformation.
- Beat 5 (outro): Crisp memorable call-to-action.`
      : intent.domain === 'cinematic'
        ? `FORMAT: Higgsfield-grade cinematic teaser / animated short film.
- Write evocative, sensory, film-director narration with rhythmic cadence and dramatic visual pauses.
- Every headline reads like a theatrical title card (2 to 4 bold words).`
        : `FORMAT: Award-winning visual explainer (3Blue1Brown × Kurzgesagt × Veritasium clarity).
- Open with a genuine curiosity gap, build one mental model at a time, and close with an unforgettable takeaway.`;

  const prompt = [
    `TITLE: "${research.title}"`,
    `TOPIC: "${intent.topic}"`,
    `DOMAIN: ${intent.domain}`,
    `AUDIENCE: ${intent.audience}`,
    `NARRATION STYLE: ${intent.narrationStyleLabel} (${intent.toneCue})`,
    languageRules,
    '',
    directorRules,
    '',
    `VERIFIED FACTS:\n- ${research.keyFacts.join('\n- ')}`,
    research.formulaOrKeyTerm ? `KEY FORMULA / TERM: ${research.formulaOrKeyTerm}` : '',
    research.timelineOrSteps.length
      ? `STEPS/TIMELINE: ${research.timelineOrSteps.map((x) => `${x.label}: ${x.detail}`).join(' | ')}`
      : '',
    '',
    `HARD SCRIPT BUDGET: Strictly 4 to 5 segments totaling AT MOST ${maxTotalWords} spoken words (~23–26 seconds total when spoken).`,
    'Structure:',
    '1. "hook" (attention-grabbing opening question or visual curiosity gap)',
    '2. "setup" (clear concept framing)',
    '3. "demonstration" (step-by-step visual core explanation)',
    '4. "takeaway" (most important insight or formula)',
    '5. "outro" (crisp natural closing thought — NO cheesy motivational slogans!)',
    '',
    'For each segment provide:',
    '- role ("hook" | "setup" | "demonstration" | "takeaway" | "outro")',
    '- headline (2 to 5 crisp visual title words)',
    '- narration (natural spoken line, 8–14 words)',
    '- caption (short readable subtitle <= 85 chars)',
    '- emotion ("warm" | "curious" | "excited" | "mysterious" | "serious" | "inspiring")',
  ]
    .filter(Boolean)
    .join('\n');

  const schema = {
    type: 'object',
    properties: {
      title: { type: 'string' },
      summaryLine: { type: 'string' },
      segments: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            role: { type: 'string', enum: ['hook', 'setup', 'demonstration', 'takeaway', 'outro'] },
            headline: { type: 'string' },
            narration: { type: 'string' },
            caption: { type: 'string' },
            emotion: {
              type: 'string',
              enum: ['warm', 'curious', 'excited', 'mysterious', 'serious', 'inspiring'],
            },
          },
          required: ['role', 'headline', 'narration', 'caption', 'emotion'],
        },
      },
    },
    required: ['title', 'summaryLine', 'segments'],
  };

  let timer;
  try {
    const interaction = await Promise.race([
      ai.interactions.create({
        model: SCRIPT_MODEL,
        input: prompt,
        system_instruction:
          'You are an elite film director, Apple/Linear launch copywriter, and master educational scriptwriter. Every single word must earn its second with razor-sharp pacing, clarity, and visual imagination. Never write robotic transitions, filler greetings, or generic slogans. Return valid JSON matching the schema.',
        generation_config: { thinking_level: 'medium' },
        response_format: { type: 'text', mime_type: 'application/json', schema },
        store: false,
      }),
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          const e = new Error('Script generation timed out.');
          e.statusCode = 504;
          reject(e);
        }, SCRIPT_TIMEOUT_MS);
      }),
    ]);

    const parsed = extractJsonSafe(interaction?.output_text || '{}');
    const rawSegments = Array.isArray(parsed.segments) ? parsed.segments.slice(0, 5) : [];
    if (rawSegments.length < 3) {
      throw new Error('Scriptwriter returned too few segments.');
    }

    const sanitizedSegments = rawSegments.map((seg, idx) => {
      const narration = sanitizeExplainerText(seg?.narration, 200);
      return {
        index: idx,
        role: ['hook', 'setup', 'demonstration', 'takeaway', 'outro'].includes(seg?.role)
          ? seg.role
          : idx === 0
            ? 'hook'
            : idx === rawSegments.length - 1
              ? 'outro'
              : 'demonstration',
        headline: sanitizeExplainerText(seg?.headline || `Step ${idx + 1}`, 44),
        narration: narration || research.keyFacts[idx % research.keyFacts.length],
        caption: sanitizeExplainerText(seg?.caption || narration, 92),
        emotion: ['warm', 'curious', 'excited', 'mysterious', 'serious', 'inspiring'].includes(
          seg?.emotion,
        )
          ? seg.emotion
          : intent.defaultEmotion,
      };
    });

    const budgeted = enforceScriptDurationBudget(sanitizedSegments, intent.language);

    return {
      title: sanitizeExplainerText(parsed.title || research.title, 68),
      summaryLine: sanitizeExplainerText(parsed.summaryLine || research.coreConcept, 140),
      language: intent.language,
      narrationStyle: intent.narrationStyle,
      narrationStyleLabel: intent.narrationStyleLabel,
      ...budgeted,
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}
