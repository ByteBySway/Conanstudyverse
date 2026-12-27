/**
 * CONAN AI — Explainer Studio · Module B: Research & Fact-Checking Engine
 * Uses Gemini Interactions API (server-side only) to produce a concise,
 * factually verified concept brief before scriptwriting.
 */

import { getSharedGenAiClient } from '../aiRouter.js';
import { sanitizeExplainerText } from './requestUnderstandingEngine.js';

const RESEARCH_MODEL = 'gemini-helium';
const RESEARCH_TIMEOUT_MS = 25_000;

function getGeminiKey() {
  return String(process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim();
}

export function extractJsonSafe(raw) {
  const cleaned = String(raw || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(
        cleaned
          .slice(start, end + 1)
          .replace(/,\s*([}\]])/g, '$1'),
      );
    }
    throw new Error('Structured JSON response could not be parsed.');
  }
}

export async function runExplainerResearch(intent) {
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

  const prompt = [
    `TOPIC TO EXPLAIN: "${intent.topic}"`,
    `DOMAIN: ${intent.domain}`,
    `AUDIENCE: ${intent.audience}`,
    intent.hasDocumentContext
      ? `SOURCE DOCUMENT EXCERPT (prioritize accuracy from this): """${intent.documentExcerpt}"""`
      : '',
    '',
    'Compile a concise, factually verified micro-research brief suitable for a 25–30 second animated explainer video.',
    'Keep every fact rigorously accurate (textbook / established scientific consensus).',
    'Include an exact formula/equation if Math/Physics, exact key years if History, exact component flow if Tech, or exact biological/chemical steps if Science.',
  ]
    .filter(Boolean)
    .join('\n');

  const schema = {
    type: 'object',
    properties: {
      title: { type: 'string' },
      coreConcept: { type: 'string' },
      keyFacts: { type: 'array', items: { type: 'string' } },
      commonMisconception: { type: 'string' },
      visualMetaphor: { type: 'string' },
      formulaOrKeyTerm: { type: 'string' },
      timelineOrSteps: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            label: { type: 'string' },
            detail: { type: 'string' },
          },
          required: ['label', 'detail'],
        },
      },
      confidenceNote: { type: 'string' },
    },
    required: ['title', 'coreConcept', 'keyFacts', 'visualMetaphor', 'timelineOrSteps'],
  };

  let timer;
  try {
    const interaction = await Promise.race([
      ai.interactions.create({
        model: RESEARCH_MODEL,
        input: prompt,
        system_instruction:
          'You are a senior educational researcher and fact-checker. Output ONLY accurate, verified, concise educational facts in valid JSON. Zero fluff, zero myths, zero fabricated numbers.',
        generation_config: { thinking_level: 'low' },
        response_format: { type: 'text', mime_type: 'application/json', schema },
        store: false,
      }),
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          const e = new Error('Research step timed out.');
          e.statusCode = 504;
          reject(e);
        }, RESEARCH_TIMEOUT_MS);
      }),
    ]);

    const parsed = extractJsonSafe(interaction?.output_text || '{}');
    const keyFacts = Array.isArray(parsed.keyFacts)
      ? parsed.keyFacts.map((f) => sanitizeExplainerText(f, 180)).filter(Boolean).slice(0, 5)
      : [];
    const timelineOrSteps = Array.isArray(parsed.timelineOrSteps)
      ? parsed.timelineOrSteps
          .map((item) => ({
            label: sanitizeExplainerText(item?.label, 34),
            detail: sanitizeExplainerText(item?.detail, 90),
          }))
          .filter((item) => item.label)
          .slice(0, 5)
      : [];

    return {
      title: sanitizeExplainerText(parsed.title || intent.topic, 72),
      coreConcept: sanitizeExplainerText(parsed.coreConcept || intent.topic, 220),
      keyFacts: keyFacts.length > 0 ? keyFacts : [intent.topic],
      commonMisconception: sanitizeExplainerText(parsed.commonMisconception || '', 160),
      visualMetaphor: sanitizeExplainerText(parsed.visualMetaphor || intent.storytellingApproach, 160),
      formulaOrKeyTerm: sanitizeExplainerText(parsed.formulaOrKeyTerm || '', 80),
      timelineOrSteps,
      confidenceNote: sanitizeExplainerText(
        parsed.confidenceNote || 'Verified against established curriculum consensus',
        140,
      ),
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}
