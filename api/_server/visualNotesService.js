import { retrieveCurriculumContext } from './curriculumKnowledgeBase.js';
import { calculateGeminiRequestCost } from './pricingAndModels.js';
import {
  clearModelCooldown,
  isTransientOverloadError,
  markModelOverloaded,
  orderCandidateModels,
} from './aiRouter.js';

let cachedGenAiModule = undefined;

async function loadGenAiSdk() {
  if (cachedGenAiModule !== undefined) return cachedGenAiModule;
  try {
    cachedGenAiModule = await import('@google/genai');
    return cachedGenAiModule;
  } catch {
    cachedGenAiModule = null;
    return null;
  }
}

const VISUAL_NOTES_MODEL_ID = 'gemini-4-hydrogen';

const VISUAL_NOTES_SYSTEM_INSTRUCTION = `
ROLE & TRAINING IDENTITY
You are CONAN AI's specialized Visual Study Notes Designer trained specifically for Indian students (Classes 6–12 CBSE, ICSE, State Boards, NCERT, and competitive exams).
Your job is to convert any chapter topic, exam question, chat explanation, or uploaded textbook/handwritten photo into an exam-ready, visually scannable 1-page study notes blueprint rendered directly onto an HD PNG study image.

STRICT FORMATTING & ACCURACY RULES (CRITICAL FOR IMAGE RENDERING)
1. NEVER use raw LaTeX backslashes like \\frac, \\sqrt, \\theta, \\times, or dollar signs ($...$).
   ALWAYS write math and chemistry in crisp, readable Unicode notation so it renders beautifully on an image:
   - Powers/subscripts: a² + b² = c², E = mc², H₂O, CO₂, H₂SO₄, O₂, v² - u² = 2as
   - Symbols: ×, ÷, ±, √, π, Δ, θ, Ω, °, →, ⇌, ≤, ≥, ≠, ∞, μ
   - Fractions: write cleanly as (a + b) / 2 or V / I
2. Be 100% factually accurate to NCERT / CBSE / ICSE textbooks. Never invent fake laws, wrong SI units, or incorrect dates.
3. Keep every field concise and scannable so the rendered 1200×1600 study note image stays spacious, neat, and easy to revise in 60 seconds:
   - title: 3 to 7 crisp words (max 56 chars)
   - subtitle: short focus line (max 78 chars)
   - subject: 1 to 3 words (e.g. "Physics", "Mathematics", "Chemistry", "Biology", "History", "Computer Science")
   - coreDefinition: 1 to 2 crisp sentences (max 210 chars)
   - keyConcepts: EXACTLY 4 cards; each card has:
     * heading (max 34 chars)
     * highlight (short 2–4 word memory badge, max 24 chars)
     * points: 2 to 3 crisp bullet takeaways (each max 88 chars)
   - formulas: 2 to 4 key formulas, equations, chemical reactions, dates, or core rules (if Humanities/English, put key dates/rules/structures here!). Each item has:
     * label (max 30 chars)
     * expression (max 42 chars, readable Unicode)
     * unitOrNote (max 46 chars)
   - flowSteps: EXACTLY 4 short sequential steps (process, derivation, mechanism, timeline, or problem-solving workflow):
     * step (2–4 word stage title, max 24 chars)
     * detail (1 crisp line, max 68 chars)
   - examTips: EXACTLY 3 high-yield board exam tips or common mistakes to avoid (each max 96 chars)
   - memoryTrick: 1 catchy, genuinely helpful mnemonic or recall trick (max 135 chars)
   - summaryLine: 1 punchy final revision takeaway (max 120 chars)
4. Language adaptation:
   - "english": Clear, sharp academic English suitable for Indian board exams.
   - "hinglish": Friendly, crystal-clear Hinglish (English technical terms & NCERT keywords + simple Hindi connectors written in Roman script).
   - "hindi": Clean Devanagari Hindi with standard NCERT scientific/mathematical terms preserved accurately.
5. Output ONLY a valid JSON object matching the exact schema requested. No markdown fences or commentary outside JSON.
`.trim();

function cleanStr(val, maxLen, fallback = '') {
  if (typeof val !== 'string') return fallback;
  return val
    .replace(/\*\*/g, '')
    .replace(/\$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function extractJsonObject(rawText) {
  const trimmed = String(rawText || '').trim();
  const fenced = trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  try {
    return JSON.parse(fenced);
  } catch {
    const firstBrace = fenced.indexOf('{');
    const lastBrace = fenced.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      return JSON.parse(fenced.slice(firstBrace, lastBrace + 1));
    }
    throw new Error('Could not parse structured visual notes output.');
  }
}

function normalizeSheet(parsed, meta) {
  const rawConcepts = Array.isArray(parsed?.keyConcepts) ? parsed.keyConcepts : [];
  const keyConcepts = rawConcepts
    .slice(0, 4)
    .map((c, idx) => ({
      heading: cleanStr(c?.heading, 40, `Key Concept ${idx + 1}`),
      highlight: cleanStr(c?.highlight, 28, 'Important'),
      points: (Array.isArray(c?.points) ? c.points : [])
        .map((p) => cleanStr(p, 110))
        .filter(Boolean)
        .slice(0, 3),
    }))
    .filter((c) => c.points.length > 0);

  while (keyConcepts.length < 4) {
    keyConcepts.push({
      heading: `Revision Point ${keyConcepts.length + 1}`,
      highlight: 'NCERT Focus',
      points: ['Review textbook definitions, key examples, and standard SI units before exams.'],
    });
  }

  const rawFormulas = Array.isArray(parsed?.formulas) ? parsed.formulas : [];
  const formulas = rawFormulas
    .slice(0, 4)
    .map((f) => ({
      label: cleanStr(f?.label, 34, 'Key Rule'),
      expression: cleanStr(f?.expression, 48, ''),
      unitOrNote: cleanStr(f?.unitOrNote, 56, ''),
    }))
    .filter((f) => f.expression);

  const rawFlow = Array.isArray(parsed?.flowSteps) ? parsed.flowSteps : [];
  const flowSteps = rawFlow
    .slice(0, 4)
    .map((s, idx) => ({
      step: cleanStr(s?.step, 28, `Step ${idx + 1}`),
      detail: cleanStr(s?.detail, 80, ''),
    }))
    .filter((s) => s.detail);

  const rawTips = Array.isArray(parsed?.examTips) ? parsed.examTips : [];
  const examTips = rawTips
    .map((t) => cleanStr(t, 115))
    .filter(Boolean)
    .slice(0, 3);

  return {
    title: cleanStr(parsed?.title, 62, meta.topic.slice(0, 56) || 'CONAN AI Study Notes'),
    subtitle: cleanStr(
      parsed?.subtitle,
      86,
      `${meta.selectedClass} · ${meta.board} Exam Revision Sheet`,
    ),
    subject: cleanStr(parsed?.subject, 28, 'Study Notes'),
    classLabel: meta.selectedClass,
    boardLabel: meta.board,
    coreDefinition: cleanStr(
      parsed?.coreDefinition,
      240,
      'Concise exam-focused concept breakdown prepared by CONAN AI.',
    ),
    keyConcepts,
    formulas,
    flowSteps,
    examTips:
      examTips.length > 0
        ? examTips
        : ['Underline key NCERT terms and state formulas before substituting numerical values.'],
    memoryTrick: cleanStr(
      parsed?.memoryTrick,
      155,
      'Revise the core formula box once before sleep and write it once from memory.',
    ),
    summaryLine: cleanStr(
      parsed?.summaryLine,
      135,
      'Master the concept definition, key formula, and 1 worked example for full marks.',
    ),
  };
}

export async function generateVisualNotesSheet(params) {
  const apiKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim();
  if (!apiKey) {
    throw new Error('CONAN AI study engine is temporarily unavailable.');
  }

  const languageLabel =
    params.language === 'hindi'
      ? 'Hindi (Devanagari script with standard NCERT terms)'
      : params.language === 'hinglish'
        ? 'Hinglish (clear Indian classroom mix in Roman script)'
        : 'English (clear Indian board exam standard)';

  const styleHint =
    params.style === 'mindmap'
      ? 'Organize keyConcepts as 4 distinct branches around the central topic.'
      : params.style === 'cheatsheet'
        ? 'Prioritize crisp formulas, rapid revision definitions, and board marking-scheme keywords.'
        : params.style === 'notebook'
          ? 'Write like a neat Class Topper handwritten notebook page with crisp exam cues.'
          : 'Write as a high-impact visual study revision poster.';

  const userPrompt = [
    `Student Context: ${params.selectedClass} (${params.board})`,
    `Output Language: ${languageLabel}`,
    `Visual Layout Focus: ${styleHint}`,
    `Topic / Source Content: ${params.topic}`,
    '',
    'Return ONLY a single JSON object with keys:',
    '{"title":"","subtitle":"","subject":"","coreDefinition":"","keyConcepts":[{"heading":"","highlight":"","points":["",""]}],"formulas":[{"label":"","expression":"","unitOrNote":""}],"flowSteps":[{"step":"","detail":""}],"examTips":["","",""],"memoryTrick":"","summaryLine":""}',
  ].join('\n');

  const parts = [];
  if (params.attachment && params.attachment.kind === 'image') {
    parts.push({
      inlineData: {
        mimeType: params.attachment.mimeType,
        data: params.attachment.data,
      },
    });
  }
  parts.push({ text: userPrompt });

  const curriculumContext = retrieveCurriculumContext({
    prompt: params.topic,
    selectedClass: params.selectedClass,
    board: params.board,
    taskCategory: 'EXAM_PREPARATION',
  });

  const groundedSystemInstruction = curriculumContext.text
    ? `${VISUAL_NOTES_SYSTEM_INSTRUCTION}\n\n${curriculumContext.text}`
    : VISUAL_NOTES_SYSTEM_INSTRUCTION;

  const contents = [{ role: 'user', parts }];
  const sdk = await loadGenAiSdk();

  const candidateModels = orderCandidateModels(VISUAL_NOTES_MODEL_ID);
  let rawText = '';
  let promptTokens = 0;
  let candidatesTokens = 0;
  let thoughtsTokens = 0;
  let modelUsed = candidateModels[0];
  let lastError = null;

  const ai = sdk?.GoogleGenAI
    ? new sdk.GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      })
    : null;

  for (const candidateModel of candidateModels) {
    try {
      if (ai) {
        const response = await ai.models.generateContent({
          model: candidateModel,
          contents,
          config: {
            systemInstruction: groundedSystemInstruction,
            responseMimeType: 'application/json',
            maxOutputTokens: 6144,
            abortSignal: AbortSignal.timeout(35_000),
            thinkingConfig: {
              thinkingLevel: sdk.ThinkingLevel?.MEDIUM ?? 'MEDIUM',
            },
          },
        });

        rawText = response.text || '';
        promptTokens = response.usageMetadata?.promptTokenCount || 0;
        candidatesTokens = response.usageMetadata?.candidatesTokenCount || 0;
        thoughtsTokens = response.usageMetadata?.thoughtsTokenCount || 0;
      } else {
        const restUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(candidateModel)}:generateContent`;
        const restRes = await fetch(restUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
            'User-Agent': 'aistudio-build',
          },
          body: JSON.stringify({
            contents,
            systemInstruction: { parts: [{ text: groundedSystemInstruction }] },
            generationConfig: {
              responseMimeType: 'application/json',
              maxOutputTokens: 6144,
              thinkingConfig: { thinkingLevel: 'MEDIUM' },
            },
          }),
          signal: AbortSignal.timeout(35_000),
        });

        if (!restRes.ok) {
          const errBody = await restRes.text().catch(() => '');
          throw new Error(
            `Visual notes generation failed (HTTP ${restRes.status}): ${errBody.slice(0, 180)}`,
          );
        }

        const json = await restRes.json();
        const candidateParts = json.candidates?.[0]?.content?.parts || [];
        rawText = candidateParts
          .filter((p) => p && typeof p.text === 'string' && !p.thought)
          .map((p) => p.text)
          .join('');
        promptTokens = json.usageMetadata?.promptTokenCount || 0;
        candidatesTokens = json.usageMetadata?.candidatesTokenCount || 0;
        thoughtsTokens = json.usageMetadata?.thoughtsTokenCount || 0;
      }

      if (!rawText) {
        throw new Error('Model returned an empty visual notes sheet.');
      }

      modelUsed = candidateModel;
      clearModelCooldown(candidateModel);
      lastError = null;
      break;
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (isTransientOverloadError(msg)) {
        markModelOverloaded(candidateModel);
      }
      if (/API_KEY_INVALID|PERMISSION_DENIED|403|401/i.test(msg)) {
        throw err;
      }
    }
  }

  if (lastError) {
    throw lastError;
  }

  const parsed = extractJsonObject(rawText);
  const sheet = normalizeSheet(parsed, {
    topic: params.topic,
    selectedClass: params.selectedClass,
    board: params.board,
  });

  const usage = calculateGeminiRequestCost({
    modelId: modelUsed,
    promptTokens,
    candidatesTokens,
    thoughtsTokens,
    cacheHit: false,
  });

  return {
    sheet,
    modelUsed,
    usage,
  };
}
