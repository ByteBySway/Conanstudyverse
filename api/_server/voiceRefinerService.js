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

const VOICE_REFINER_MODEL_ID = 'gemini-3.1-flash-lite';

const VOICE_REFINER_SYSTEM_INSTRUCTION = `
ROLE
You are CONAN AI's Speech-to-Text Academic Wording Refiner for Indian school and competitive exam students (Classes 6–12 CBSE, ICSE, NCERT, State Boards, JEE, NEET, CUET).

TASK
You receive a raw browser speech-recognition transcript spoken by a student. Your ONLY job is to analyze the wordings, fix speech-to-text recognition mistakes, restore accurate academic/scientific/mathematical terms, remove filler words ("uh", "um", "like", accidental repeated words), and return a clean, natural, ready-to-ask student question.

STRICT RULES
1. NEVER answer the student's question. Output ONLY the cleaned, corrected question/prompt.
2. Fix phonetic / Indian-accent speech-to-text errors accurately using the student's class & board context:
   - Physics: "ohms lo" -> "Ohm's Law", "newtons second lo" -> "Newton's Second Law", "kirchofs law" -> "Kirchhoff's Law", "lenz law" / "lens maker" -> correct term from context, "mirror formula 1 by v plus 1 by u" -> "mirror formula 1/v + 1/u = 1/f", "diopter" -> "dioptre", "snells law" -> "Snell's Law".
   - Math: "sine square theta plus cos square theta" -> "sin²θ + cos²θ", "x square" -> "x²", "a plus b whole square" -> "(a + b)²", "b p t theorem" -> "BPT (Basic Proportionality Theorem)", "ap gp" -> "AP and GP", "bayes theorem" -> "Bayes' Theorem", "integration by parts" -> "Integration by Parts".
   - Chemistry: "s n one s n two" -> "SN1 and SN2", "h 2 s o 4" -> "H₂SO₄", "plaster of paris" -> "Plaster of Paris", "markovnikov" -> "Markovnikov's rule", "le chatelier" -> "Le Chatelier's Principle", "nernst equation" -> "Nernst Equation", "iupac" -> "IUPAC".
   - Biology: "photo synthesis" -> "photosynthesis", "lac apron" -> "lac operon", "mitosis meiosis" -> "mitosis and meiosis", "punnett square" -> "Punnett square", "nephron" -> "nephron".
   - CS / Social / English: "group buy having" -> "GROUP BY and HAVING", "my sequel" -> "MySQL", "python pickle" -> "Python pickle", "non cooperation movement" -> "Non-Cooperation Movement".
3. PRESERVE the student's language style!
   - If spoken in English -> return clean, grammatical English.
   - If spoken in Hinglish (Hindi + English mix) -> return crisp, natural Hinglish with accurate English scientific terms (e.g., "Class 10 Physics mein Ohm's Law kya hota hai aur iska formula samjhao").
   - If spoken in Hindi (Devanagari) -> return clean, accurate Hindi with standard NCERT scientific terms.
4. Keep the student's exact intent — do NOT invent extra questions they didn't ask.
5. Add proper capitalization and question mark (?) or punctuation.
6. Return ONLY valid JSON matching the requested schema: { "refinedText": "...", "correctionsMade": true/false }.
`.trim();

function localFallbackCleanup(rawTranscript) {
  let cleaned = String(rawTranscript || '')
    .replace(/\s+/g, ' ')
    .replace(/\b(um+|uh+|er+|hmm+)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  cleaned = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
  if (!/[?.!।]$/.test(cleaned) && /^(what|why|how|when|where|who|which|explain|define|derive|solve|prove|compare|kya|kaise|kyun|batao|samjhao)/i.test(cleaned)) {
    cleaned += '?';
  }
  return cleaned;
}

export async function refineVoiceWording({
  transcript,
  selectedClass = 'Class 10',
  board = 'CBSE',
  language = 'en-IN',
}) {
  const raw = String(transcript || '').replace(/\s+/g, ' ').trim().slice(0, 2000);
  if (!raw) {
    return { refinedText: '', correctionsMade: false, usedAi: false };
  }

  const apiKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim();
  const sdk = apiKey ? await loadGenAiSdk() : null;
  if (!apiKey || !sdk?.GoogleGenAI) {
    const fallback = localFallbackCleanup(raw);
    return { refinedText: fallback, correctionsMade: fallback !== raw, usedAi: false };
  }

  const ai = new sdk.GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const schema = {
    type: sdk.Type?.OBJECT || 'OBJECT',
    properties: {
      refinedText: {
        type: sdk.Type?.STRING || 'STRING',
        description: 'The cleaned, mistake-free student question with accurate academic wording.',
      },
      correctionsMade: {
        type: sdk.Type?.BOOLEAN || 'BOOLEAN',
        description: 'Whether spelling, academic terminology, or phrasing mistakes were corrected.',
      },
    },
    required: ['refinedText', 'correctionsMade'],
  };

  const userPrompt = [
    `Student Context: ${selectedClass} (${board}) | Speech Locale: ${language}`,
    `Raw Speech Transcript: "${raw}"`,
    'Analyze the wordings, fix any speech-recognition or terminology mistakes, and return ONLY the JSON object.',
  ].join('\n');

  const candidateModels = orderCandidateModels(VOICE_REFINER_MODEL_ID);

  for (const modelId of candidateModels) {
    try {
      const thinkingLevel =
        modelId === 'gemini-3.1-flash-lite'
          ? (sdk.ThinkingLevel?.MINIMAL ?? 'MINIMAL')
          : (sdk.ThinkingLevel?.LOW ?? 'LOW');

      const response = await ai.models.generateContent({
        model: modelId,
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        config: {
          systemInstruction: VOICE_REFINER_SYSTEM_INSTRUCTION,
          maxOutputTokens: 1024,
          abortSignal: AbortSignal.timeout(6500),
          responseMimeType: 'application/json',
          responseSchema: schema,
          ...(sdk.ThinkingLevel ? { thinkingConfig: { thinkingLevel } } : {}),
        },
      });

      const responseText = (response?.text || '')
        .trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();
      if (responseText) {
        const parsed = JSON.parse(responseText);
        const refined = typeof parsed?.refinedText === 'string' ? parsed.refinedText.trim() : '';
        if (refined && refined.length <= 2200) {
          clearModelCooldown(modelId);
          return {
            refinedText: refined,
            correctionsMade:
              Boolean(parsed.correctionsMade) || refined.toLowerCase() !== raw.toLowerCase(),
            usedAi: true,
          };
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (isTransientOverloadError(msg)) {
        markModelOverloaded(modelId);
      }
    }
  }

  const fallback = localFallbackCleanup(raw);
  return { refinedText: fallback, correctionsMade: fallback !== raw, usedAi: false };
}
