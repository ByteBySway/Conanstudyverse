import crypto from 'node:crypto';
import { getSharedGenAiClient, isTransientOverloadError } from './aiRouter.js';
import {
  DELETED_NCERT_TOPICS_GUARD,
  getChaptersForClassSubject,
  getSubjectsForClass,
  NCERT_NEW_SYLLABUS_TAG,
} from './ncertSyllabusCatalog.js';
import {
  QUIZ_CATEGORIES,
  QUIZ_CLASS_LEVELS,
  QUIZ_DIFFICULTIES,
} from './quizCatalogData.js';
import { validateAdminQuizInput } from './quizService.js';

const CLASS_SET = new Set(QUIZ_CLASS_LEVELS);
const CATEGORY_SET = new Set(QUIZ_CATEGORIES);
const DIFFICULTY_SET = new Set(QUIZ_DIFFICULTIES);
const BOARD_CLASSES = new Set(['Class 10', 'Class 12']);

const QUESTION_STYLE_INSTRUCTIONS = Object.freeze({
  conceptual:
    'Question Pattern: Standard NCERT Conceptual MCQs testing core textbook concepts, laws, definitions, reactions, and formulas directly. Tag appropriate questions with "[NCERT Concept]" or "[NCERT Activity]" at the start of the prompt when helpful.',
  assertion_reason:
    'Question Pattern: CBSE Board Assertion–Reason MCQs. Format EVERY question prompt clearly as "Assertion (A): <statement> | Reason (R): <statement>" and use these EXACT 4 options for every question: ["Both A and R are true, and R is the correct explanation of A.", "Both A and R are true, but R is not the correct explanation of A.", "A is true, but R is false.", "A is false, but R is true."]. Verify the logical truth of both A and R rigorously.',
  case_based:
    'Question Pattern: NEP 2020 / CBSE Competency & Case-Based Application MCQs. Frame concise real-world Indian classroom, lab, or everyday scenarios requiring students to apply the selected NCERT chapter concepts rather than rote recall. Prefix prompts with "[Case-Based]".',
  board_pyq:
    'Question Pattern: High-Weightage CBSE Board Exam PYQ-Pattern & Numericals MCQs. Focus heavily on recurring Board exam concepts, balanced equations, circuit/optics/trigonometry/calculus numericals, and classic Board-level distractors. Prefix PYQ-style questions with "[Board PYQ Pattern]". Do NOT invent fake specific question paper serial numbers or unverified exact years.',
});

const FRESH_VARIATION_ANGLES = Object.freeze([
  'Prioritize fresh numerical twists, new data values, and inverse-problem framing.',
  'Focus on subtle conceptual edge cases and the most common student exam mistakes.',
  'Blend diagram/experiment/activity observations with direct conceptual reasoning.',
  'Emphasize multi-step deduction connecting two ideas inside the same chapter.',
  'Include compare-and-contrast scenarios that distinguish easily confused textbook terms.',
  'Frame questions around real-life Indian classroom, household, or nature applications.',
  'Test formula/law conditions, exceptions, SI units, and limiting cases.',
  'Approach core definitions from reverse-clue ("which condition causes X?") reasoning.',
  'Include competency-based analytical choices where elimination of wrong distractors teaches the concept.',
  'Highlight high-scoring textbook examples, in-text questions, and back-exercise concepts.',
]);

// Fast, free-first Gemini models aligned with modelRegistry.js
const MODEL_CANDIDATES = ['gemini-3.5-flash-lite', 'gemini-helium', 'gemini-4-hydrogen'];

const STUDENT_DAILY_AI_QUIZ_LIMIT = 15;
const ADMIN_DAILY_AI_QUIZ_LIMIT = 40;
const BURST_WINDOW_MS = 60_000;
const BURST_MAX_REQUESTS = 5;

/** @type {Map<string, { dayKey: string, count: number, recentMs: number[] }>} */
const aiQuizRateLimitStore = new Map();

/**
 * Tracks recently generated question prompts per user+topic in memory so every
 * regeneration produces brand-new questions even if the client reloads or omits avoidQuestions.
 * @type {Map<string, string[]>}
 */
const recentTopicPromptsStore = new Map();
const MAX_RECENT_PROMPTS_PER_TOPIC = 24;
const MAX_TOPIC_CACHE_KEYS = 2500;

function getIstDayKey(nowMs = Date.now()) {
  const ist = new Date(nowMs + 5.5 * 60 * 60 * 1000);
  const y = ist.getUTCFullYear();
  const m = String(ist.getUTCMonth() + 1).padStart(2, '0');
  const d = String(ist.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function sanitizeText(value, maxLen) {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

function topicHistoryKey(uid, classLevel, subject, chapter) {
  return [
    sanitizeText(uid, 64),
    sanitizeText(classLevel, 16).toLowerCase(),
    sanitizeText(subject, 40).toLowerCase(),
    sanitizeText(chapter || '__mixed__', 80).toLowerCase(),
  ].join('::');
}

function getRecentTopicPrompts(key) {
  return recentTopicPromptsStore.get(key) || [];
}

function recordRecentTopicPrompts(key, prompts) {
  if (!key || !Array.isArray(prompts) || prompts.length === 0) return;
  if (recentTopicPromptsStore.size > MAX_TOPIC_CACHE_KEYS) {
    const firstKey = recentTopicPromptsStore.keys().next().value;
    if (firstKey) recentTopicPromptsStore.delete(firstKey);
  }
  const existing = recentTopicPromptsStore.get(key) || [];
  const merged = [...existing];
  const seen = new Set(existing.map((p) => p.toLowerCase()));
  for (const raw of prompts) {
    const cleaned = sanitizeText(raw, 110);
    if (cleaned.length < 12) continue;
    const norm = cleaned.toLowerCase();
    if (seen.has(norm)) continue;
    seen.add(norm);
    merged.push(cleaned);
  }
  recentTopicPromptsStore.set(key, merged.slice(-MAX_RECENT_PROMPTS_PER_TOPIC));
}

function getSubjectAnalysisDirective(subject, classLevel) {
  const s = subject.toLowerCase();
  const isBoard = BOARD_CLASSES.has(classLevel);
  if (s.includes('math')) {
    return isBoard
      ? 'Subject Analysis (Mathematics - Board): Analyze key theorems, formulas, and high-weightage numerical patterns. Use fresh numbers in every question, double-check arithmetic step-by-step, and include realistic sign/unit/formula-trap distractors.'
      : 'Subject Analysis (Mathematics - NCERT): Build conceptual clarity and calculation confidence using textbook theorems, fresh numbers, mental-math shortcuts, and step-by-step NCERT explanations.';
  }
  if (s.includes('physics')) {
    return 'Subject Analysis (Physics): Emphasize physical laws, SI units, vector/sign conventions, circuit/optics/motion formulas, ray/graph interpretation, and numerical verification before finalizing correctIndex.';
  }
  if (s.includes('chem')) {
    return 'Subject Analysis (Chemistry): Verify balanced chemical equations, oxidation states, IUPAC names, periodic trends, reaction conditions, reagents, and NCERT lab observations carefully.';
  }
  if (s.includes('bio')) {
    return 'Subject Analysis (Biology): Ground every question in exact NCERT terminology, diagrams/structures, physiological pathways, genetics/ecological relationships, and textbook activity conclusions.';
  }
  if (s.includes('science') && !s.includes('social') && !s.includes('computer')) {
    return isBoard
      ? 'Subject Analysis (Science - Board): Balance Physics numericals/SI units, Chemistry balanced reactions/observations, and Biology NCERT processes/activities strictly matching the selected chapter.'
      : 'Subject Analysis (Science - NCERT): Focus on hands-on NCERT activities, curiosity-driven "why does this happen?" reasoning, everyday Indian observations, and crisp scientific definitions.';
  }
  if (s.includes('social') || s.includes('history') || s.includes('geo') || s.includes('pol')) {
    return 'Subject Analysis (Social Science): Test cause-and-effect relationships, chronological milestones, constitutional principles, economic concepts, and geographic features directly from current NCERT textbooks.';
  }
  if (s.includes('econ') || s.includes('account')) {
    return 'Subject Analysis (Commerce / Economics / Accountancy): Verify accounting equations, journal entries, ratio formulas, demand/supply shifts, and numerical calculations before selecting correctIndex.';
  }
  if (s.includes('computer') || s.includes('ai')) {
    return 'Subject Analysis (Computer Science / AI): Include dry-run code/output tracing, Boolean/logic checks, data/SQL reasoning, and practical AI/ethical literacy aligned with CBSE syllabus.';
  }
  if (s.includes('hindi')) {
    return 'Subject Analysis (Hindi): Test NCERT prose/poetry comprehension, vyakaran rules, muhavare, and precise usage in natural, error-free Devanagari Hindi.';
  }
  if (s.includes('english')) {
    return 'Subject Analysis (English): Analyze literary devices, character motivation, themes from prescribed NCERT chapters, and grammar rules tested through fresh contextual sentences.';
  }
  return 'Subject Analysis: Deeply analyze the core learning outcomes, key definitions, and common misconceptions of this NCERT chapter to craft meaningful diagnostic MCQs.';
}

export function getAiQuizQuotaStatus(uid, isAdmin = false, nowMs = Date.now()) {
  const dailyLimit = isAdmin ? ADMIN_DAILY_AI_QUIZ_LIMIT : STUDENT_DAILY_AI_QUIZ_LIMIT;
  const dayKey = getIstDayKey(nowMs);
  const rec = aiQuizRateLimitStore.get(uid);
  const usedToday = rec && rec.dayKey === dayKey ? rec.count : 0;
  return {
    dailyLimit,
    usedToday,
    remainingDailyGenerations: Math.max(0, dailyLimit - usedToday),
  };
}

function checkAndReserveRateLimit(uid, isAdmin = false, nowMs = Date.now()) {
  const dailyLimit = isAdmin ? ADMIN_DAILY_AI_QUIZ_LIMIT : STUDENT_DAILY_AI_QUIZ_LIMIT;
  const dayKey = getIstDayKey(nowMs);
  const existing = aiQuizRateLimitStore.get(uid);
  const record =
    existing && existing.dayKey === dayKey
      ? existing
      : { dayKey, count: 0, recentMs: [] };

  record.recentMs = record.recentMs.filter((ts) => nowMs - ts < BURST_WINDOW_MS);

  if (record.recentMs.length >= BURST_MAX_REQUESTS) {
    return {
      ok: false,
      statusCode: 429,
      error: 'You are generating quizzes too quickly. Please wait a minute and try again.',
      dailyLimit,
      remainingDailyGenerations: Math.max(0, dailyLimit - record.count),
    };
  }

  if (record.count >= dailyLimit) {
    return {
      ok: false,
      statusCode: 429,
      error: `Daily AI quiz limit reached (${dailyLimit}/${dailyLimit} today). Practice your existing quizzes or come back tomorrow!`,
      dailyLimit,
      remainingDailyGenerations: 0,
    };
  }

  record.recentMs.push(nowMs);
  if (aiQuizRateLimitStore.size > 10_000) {
    aiQuizRateLimitStore.clear();
  }
  aiQuizRateLimitStore.set(uid, record);

  return {
    ok: true,
    record,
    dailyLimit,
  };
}

function commitRateLimitUsage(uid, nowMs = Date.now()) {
  const dayKey = getIstDayKey(nowMs);
  const record = aiQuizRateLimitStore.get(uid);
  if (record && record.dayKey === dayKey) {
    record.count += 1;
  }
}

function resolveGeminiApiKey() {
  return (
    process.env.GEMINI_API_KEY ||
    process.env.GOOGLE_API_KEY ||
    process.env.CONAN_GEMINI_API_KEY ||
    ''
  ).trim();
}

function buildQuizJsonSchema(Type, questionCount) {
  return {
    type: Type.OBJECT,
    required: ['title', 'description', 'chapter', 'topic', 'questions'],
    properties: {
      title: {
        type: Type.STRING,
        description: 'Concise, fresh, engaging NCERT quiz title (12 to 90 characters).',
      },
      description: {
        type: Type.STRING,
        description: 'Clear 1-2 sentence overview of the chapter concepts & PYQ/NCERT focus tested (25 to 220 characters).',
      },
      chapter: {
        type: Type.STRING,
        description: 'Official rationalised NCERT chapter name (e.g., Ch 4: Quadratic Equations).',
      },
      topic: {
        type: Type.STRING,
        description: 'Specific NCERT sub-topics covered in this fresh set.',
      },
      questions: {
        type: Type.ARRAY,
        minItems: questionCount,
        maxItems: questionCount,
        items: {
          type: Type.OBJECT,
          required: ['prompt', 'options', 'correctIndex', 'explanation'],
          properties: {
            prompt: {
              type: Type.STRING,
              description: 'Brand-new, unambiguous, factually verified NCERT/PYQ-pattern question statement. Optional leading tag such as "[Board PYQ Pattern]", "[NCERT Concept]", "[NCERT Activity]", or "[Case-Based]".',
            },
            options: {
              type: Type.ARRAY,
              minItems: 4,
              maxItems: 4,
              items: { type: Type.STRING },
              description: 'Exactly 4 distinct, plausible answer options.',
            },
            correctIndex: {
              type: Type.INTEGER,
              description: 'Zero-based index (0, 1, 2, or 3) of the single mathematically/factually correct option.',
            },
            explanation: {
              type: Type.STRING,
              description: 'Crisp, verified NCERT explanation showing why the correct option is right (and step-by-step calculation for Maths/Physics/Chemistry).',
            },
          },
        },
      },
    },
  };
}

function buildNcertPrompt({
  classLevel,
  subject,
  chapter,
  difficulty,
  category,
  questionStyle = 'conceptual',
  questionCount,
  customFocus,
  includePyq,
  avoidTitles = [],
  avoidQuestions = [],
  freshSeed = '',
}) {
  const officialChapters = getChaptersForClassSubject(classLevel, subject);
  const deletedGuard = DELETED_NCERT_TOPICS_GUARD[classLevel] || '';
  const isHindiSubject = subject.toLowerCase() === 'hindi';
  const isBoardClass = BOARD_CLASSES.has(classLevel);
  const usePyqBlend = questionStyle === 'board_pyq' || (isBoardClass && includePyq !== false);

  const styleDirective =
    QUESTION_STYLE_INSTRUCTIONS[questionStyle] || QUESTION_STYLE_INSTRUCTIONS.conceptual;
  const subjectAnalysis = getSubjectAnalysisDirective(subject, classLevel);

  const seedHash = crypto
    .createHash('sha256')
    .update(`${freshSeed}:${Date.now()}:${Math.random()}`)
    .digest();
  const angleA = FRESH_VARIATION_ANGLES[seedHash[0] % FRESH_VARIATION_ANGLES.length];
  const angleB = FRESH_VARIATION_ANGLES[seedHash[1] % FRESH_VARIATION_ANGLES.length];

  const systemInstruction = [
    'You are a Senior NCERT & CBSE Academic Assessment Specialist (2025–2026 Rationalised New Syllabus / NEP 2020 & NCF-SE 2023).',
    'Your job is to create 100% factually accurate, FRESH, non-repeating exam-grade multiple-choice quizzes for Indian school students (Classes 6–12).',
    'STRICT ACCURACY & ORIGINALITY RULES:',
    '1. ONLY use chapters and topics from the CURRENT rationalised NCERT New Syllabus (2025–26). Never test deleted/dropped chapters.',
    deletedGuard
      ? `2. ${deletedGuard}`
      : '2. Follow the latest NCF-SE 2023 / rationalised NCERT textbooks (such as Ganita Prakash, Curiosity, Exploring Society, Poorvi, Malhar for Class 6).',
    '3. Every single question MUST be freshly crafted and genuinely distinct in wording, values, scenario, or sub-concept from any previously asked questions listed below.',
    '4. Every question must have EXACTLY 4 distinct, non-overlapping options and ONLY ONE indisputable correct answer.',
    '5. Double-check every calculation, formula, chemical equation, historical year, grammar rule, and biology term before setting correctIndex (0–3).',
    '6. Avoid lazy "All of the above" or "None of the above" options; prefer conceptual distractors that diagnose common student misconceptions.',
    '7. Keep explanations concise, crystal clear, and grounded in NCERT textbook reasoning (with steps for numericals).',
    '8. NEVER fabricate fake CBSE paper serial numbers, set codes, or unverified exact exam years — use "[Board PYQ Pattern]" for recurring high-weightage Board concepts.',
    isHindiSubject
      ? '9. Write the Hindi subject quiz title, description, questions, options, and explanations in clean, accurate Devanagari Hindi.'
      : '9. Write the quiz in clear, student-friendly Indian academic English.',
  ].join('\n');

  const userLines = [
    `Generate a BRAND-NEW ${questionCount}-question quiz with these exact specifications:`,
    `- Freshness Session ID: ${freshSeed || crypto.randomBytes(4).toString('hex')}`,
    `- Class: ${classLevel}${isBoardClass ? ' (CBSE BOARD EXAM CLASS)' : ' (NCERT School Curriculum)'}`,
    `- Subject: ${subject}`,
    `- Target Difficulty: ${difficulty}`,
    `- Quiz Style / Category: ${category}`,
    `- ${styleDirective}`,
    `- ${subjectAnalysis}`,
    `- Freshness Angles for THIS Set: ${angleA} ${angleB !== angleA ? angleB : ''}`.trim(),
    chapter
      ? `- Specific Chapter: ${chapter} (ALL ${questionCount} questions must stay strictly within this chapter!)`
      : `- Official Rationalised NCERT Chapters for ${classLevel} ${subject}: ${officialChapters.join(' | ') || 'Current NCERT Syllabus'}`,
  ];

  if (usePyqBlend) {
    if (questionStyle === 'board_pyq') {
      userLines.push(
        '- PYQ FOCUS: Make every question mirror recurring high-weightage CBSE Board exam patterns (prefix prompts with "[Board PYQ Pattern]" when appropriate, keeping each prompt crisp).',
      );
    } else if (questionStyle === 'assertion_reason') {
      userLines.push(
        '- PYQ FOCUS: Model the Assertion–Reason pairs on frequently tested CBSE Board exam traps and conceptual links.',
      );
    } else {
      userLines.push(
        `- PYQ BLEND (Board Student Mode): Include at least ${Math.max(2, Math.floor(questionCount * 0.5))} high-weightage recurring CBSE Board PYQ-pattern questions prefixed with "[Board PYQ Pattern]", and fill the remaining questions with crisp NCERT concept/activity questions prefixed with "[NCERT Concept]" or "[NCERT Activity]".`,
      );
    }
  } else {
    userLines.push(
      `- NCERT CHAPTER ANALYSIS MODE: Deeply analyze this chapter & subject to balance core concept checks, textbook activity/application reasoning, and smart misconception traps. You may prefix prompts with "[NCERT Concept]", "[NCERT Activity]", or "[Case-Based]".`,
    );
  }

  if (customFocus) {
    userLines.push(`- Student Focus / Weak Area Requested: ${customFocus}`);
  }
  if (avoidTitles.length > 0) {
    userLines.push(
      `- Create a fresh quiz title distinct from these previous titles: ${avoidTitles.slice(0, 10).join('; ')}`,
    );
  }
  if (avoidQuestions.length > 0) {
    userLines.push(
      '- STRICT NO-REPEAT LIST — DO NOT repeat or trivially paraphrase ANY of these previously asked questions on this topic:',
    );
    for (const qText of avoidQuestions.slice(0, 20)) {
      userLines.push(`  * ${qText}`);
    }
  }

  userLines.push(
    'Return ONLY valid JSON matching the requested schema. Verify every option and correctIndex carefully.',
  );

  return {
    systemInstruction,
    userPrompt: userLines.join('\n'),
    usePyqBlend,
  };
}

function normalizePromptForDupCheck(raw) {
  return sanitizeText(raw, 280)
    .replace(/^\[(board pyq pattern|pyq pattern|ncert concept|ncert activity|case-based|assertion[–-]reason)\]\s*/i, '')
    .toLowerCase();
}

function validateGeneratedQuestionsNoDuplicates(questions) {
  const seenPrompts = new Set();
  for (let i = 0; i < questions.length; i += 1) {
    const q = questions[i];
    const normPrompt = normalizePromptForDupCheck(q.prompt);
    if (seenPrompts.has(normPrompt)) {
      return `Duplicate question generated at position ${i + 1}.`;
    }
    seenPrompts.add(normPrompt);

    const normOpts = new Set(q.options.map((o) => sanitizeText(o, 180).toLowerCase()));
    if (normOpts.size < 4) {
      return `Question ${i + 1} contained duplicate answer options.`;
    }
  }
  return '';
}

function ensureUniqueQuizTitle(title, existingTitles) {
  const cleanTitle = sanitizeText(title, 105);
  if (!existingTitles || existingTitles.length === 0) return cleanTitle;
  const lowerSet = new Set(existingTitles.map((t) => sanitizeText(t, 120).toLowerCase()));
  if (!lowerSet.has(cleanTitle.toLowerCase())) return cleanTitle;
  const tag = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `${cleanTitle.slice(0, 92)} · Set ${tag}`;
}

/**
 * Generates a brand-new, verified, NCERT New Syllabus / Board PYQ quiz via fast server-side Gemini.
 * Guarantees fresh questions on the same topic on every generation using variation angles,
 * elevated diversity temperature, and a per-user/topic no-repeat prompt buffer.
 */
export async function generateNcertQuizWithAi({
  uid,
  isAdmin = false,
  mode = 'student', // 'student' | 'admin_draft'
  classLevel = 'Class 10',
  subject,
  chapter = '',
  difficulty = 'Medium',
  category = 'Chapter-wise Quiz',
  questionStyle = 'conceptual',
  questionCount = 5,
  customFocus = '',
  includePyq,
  avoidTitles = [],
  avoidQuestions = [],
  freshSeed = '',
}) {
  const cleanClass = sanitizeText(classLevel || 'Class 10', 20);
  if (!CLASS_SET.has(cleanClass)) {
    return {
      ok: false,
      statusCode: 400,
      error: 'Please choose a valid class between Class 6 and Class 12.',
    };
  }

  const allowedSubjects = getSubjectsForClass(cleanClass);
  const rawSubject = sanitizeText(subject, 48);
  const matchedSubject =
    allowedSubjects.find((s) => s.toLowerCase() === rawSubject.toLowerCase()) ||
    (rawSubject.length >= 2 ? rawSubject : allowedSubjects[0] || 'Science');

  const cleanDifficulty = DIFFICULTY_SET.has(sanitizeText(difficulty, 16))
    ? sanitizeText(difficulty, 16)
    : 'Medium';
  const cleanCategory = CATEGORY_SET.has(sanitizeText(category, 32))
    ? sanitizeText(category, 32)
    : 'Chapter-wise Quiz';
  const rawStyle = sanitizeText(questionStyle, 32).toLowerCase();
  const cleanStyle = Object.prototype.hasOwnProperty.call(QUESTION_STYLE_INSTRUCTIONS, rawStyle)
    ? rawStyle
    : 'conceptual';
  const cleanChapter = sanitizeText(chapter, 120);
  const cleanFocus = sanitizeText(customFocus, 140);
  const safeCount = Math.max(5, Math.min(10, Math.floor(Number(questionCount) || 5)));
  const isBoardClass = BOARD_CLASSES.has(cleanClass);
  const resolvedIncludePyq =
    typeof includePyq === 'boolean' ? includePyq : isBoardClass;

  const rateCheck = checkAndReserveRateLimit(uid, isAdmin);
  if (!rateCheck.ok) {
    return rateCheck;
  }

  const apiKey = resolveGeminiApiKey();
  if (!apiKey) {
    return {
      ok: false,
      statusCode: 503,
      error:
        'AI Quiz Generator is temporarily unavailable because the Gemini API key is not configured on the server.',
    };
  }

  const { sdk, ai } = await getSharedGenAiClient(apiKey);
  if (!sdk || !ai) {
    return {
      ok: false,
      statusCode: 503,
      error: 'AI Quiz Generator SDK could not be initialized. Please try again shortly.',
    };
  }

  const historyKey = topicHistoryKey(uid, cleanClass, matchedSubject, cleanChapter);
  const serverRecentPrompts = getRecentTopicPrompts(historyKey);
  const clientAvoidQuestions = Array.isArray(avoidQuestions)
    ? avoidQuestions.map((q) => sanitizeText(q, 110)).filter((q) => q.length >= 10)
    : [];
  const mergedAvoidSet = new Set();
  const mergedAvoidQuestions = [];
  for (const item of [...clientAvoidQuestions, ...serverRecentPrompts]) {
    const norm = item.toLowerCase();
    if (mergedAvoidSet.has(norm)) continue;
    mergedAvoidSet.add(norm);
    mergedAvoidQuestions.push(item);
    if (mergedAvoidQuestions.length >= 20) break;
  }

  const cleanAvoidTitles = Array.isArray(avoidTitles)
    ? avoidTitles.map((t) => sanitizeText(t, 80)).filter(Boolean)
    : [];
  const resolvedSeed =
    sanitizeText(freshSeed, 40) || crypto.randomBytes(6).toString('hex');

  const { Type, ThinkingLevel } = sdk;
  const schema = buildQuizJsonSchema(Type, safeCount);
  const { systemInstruction, userPrompt, usePyqBlend } = buildNcertPrompt({
    classLevel: cleanClass,
    subject: matchedSubject,
    chapter: cleanChapter,
    difficulty: cleanDifficulty,
    category: cleanCategory,
    questionStyle: cleanStyle,
    questionCount: safeCount,
    customFocus: cleanFocus,
    includePyq: resolvedIncludePyq,
    avoidTitles: cleanAvoidTitles,
    avoidQuestions: mergedAvoidQuestions,
    freshSeed: resolvedSeed,
  });

  let parsedPayload = null;
  let modelUsed = MODEL_CANDIDATES[0];
  let lastError = null;

  for (const modelId of MODEL_CANDIDATES) {
    try {
      const config = {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: schema,
        temperature: 0.88,
      };
      if (ThinkingLevel?.LOW) {
        config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
      }

      const response = await ai.models.generateContent({
        model: modelId,
        contents: userPrompt,
        config,
      });

      const rawText = typeof response?.text === 'string' ? response.text.trim() : '';
      if (!rawText) {
        throw new Error('Model returned an empty quiz response.');
      }

      const candidate = JSON.parse(rawText);
      if (!candidate || !Array.isArray(candidate.questions) || candidate.questions.length < 3) {
        throw new Error('Model response did not include enough valid questions.');
      }

      const dupError = validateGeneratedQuestionsNoDuplicates(candidate.questions);
      if (dupError) {
        throw new Error(dupError);
      }

      parsedPayload = candidate;
      modelUsed = modelId;
      break;
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`[QUIZ AI] Model ${modelId} failed:`, msg);
      if (!isTransientOverloadError(msg) && modelId === MODEL_CANDIDATES[MODEL_CANDIDATES.length - 1]) {
        break;
      }
    }
  }

  if (!parsedPayload) {
    return {
      ok: false,
      statusCode: 502,
      error:
        lastError instanceof Error && lastError.message
          ? `Could not generate NCERT quiz right now: ${lastError.message}`
          : 'Could not generate NCERT quiz right now. Please try again in a moment.',
    };
  }

  const classSlug = cleanClass.toLowerCase().replace(/\s+/g, '');
  const isStudentMode = mode !== 'admin_draft';
  const quizId = isStudentMode
    ? `ai_${classSlug}_${crypto.randomBytes(5).toString('hex')}`
    : `qz_${classSlug}_${crypto.randomBytes(5).toString('hex')}`;

  const timeLimitSec =
    cleanCategory === 'Speed Test'
      ? Math.max(180, safeCount * 45)
      : Math.max(300, safeCount * 60);

  const uniqueTitle = ensureUniqueQuizTitle(parsedPayload.title, cleanAvoidTitles);
  const finalQuestions = parsedPayload.questions.slice(0, safeCount).map((q, idx) => ({
    id: `q${idx + 1}`,
    prompt: q.prompt,
    options: q.options,
    correctIndex: q.correctIndex,
    explanation: q.explanation,
  }));

  const normalized = validateAdminQuizInput(
    {
      id: quizId,
      title: uniqueTitle,
      description: parsedPayload.description,
      classLevel: cleanClass,
      subject: matchedSubject,
      chapter: parsedPayload.chapter || cleanChapter || `${matchedSubject} NCERT Practice`,
      topic: parsedPayload.topic || cleanFocus || parsedPayload.chapter || matchedSubject,
      difficulty: cleanDifficulty,
      category: cleanCategory,
      isFreeStarter: false,
      starterOrder: null,
      timeLimitSec,
      maxAttempts: 3,
      status: 'published',
      questions: finalQuestions,
    },
    {
      adminUid: uid,
      source: isStudentMode ? 'ai' : 'firestore',
      ownerUid: isStudentMode ? uid : '',
      syllabusTag: NCERT_NEW_SYLLABUS_TAG,
    },
  );

  if (!normalized.ok) {
    return {
      ok: false,
      statusCode: 502,
      error: `Generated quiz did not pass NCERT quality checks (${normalized.error}). Please try generating again.`,
    };
  }

  // Save prompts into the in-memory no-repeat buffer for this user+topic
  recordRecentTopicPrompts(
    historyKey,
    finalQuestions.map((q) => q.prompt),
  );

  commitRateLimitUsage(uid);
  const quota = getAiQuizQuotaStatus(uid, isAdmin);

  return {
    ok: true,
    quiz: normalized.quiz,
    modelUsed,
    modeTag: usePyqBlend ? 'board_pyq_blend' : 'ncert_chapter_analysis',
    ...quota,
  };
}
