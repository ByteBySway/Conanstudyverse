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

const QUESTION_STYLE_INSTRUCTIONS = Object.freeze({
  conceptual:
    'Question Pattern: Standard NCERT Conceptual MCQs testing core textbook concepts, laws, definitions, reactions, and formulas directly.',
  assertion_reason:
    'Question Pattern: CBSE Board Assertion–Reason MCQs. Format EVERY question prompt clearly as "Assertion (A): <statement> | Reason (R): <statement>" and use these EXACT 4 options for every question: ["Both A and R are true, and R is the correct explanation of A.", "Both A and R are true, but R is not the correct explanation of A.", "A is true, but R is false.", "A is false, but R is true."]. Verify the logical truth of both A and R rigorously.',
  case_based:
    'Question Pattern: NEP 2020 / CBSE Competency & Case-Based Application MCQs. Frame concise real-world Indian classroom, lab, or everyday scenarios requiring students to apply the selected NCERT chapter concepts rather than rote recall.',
  board_pyq:
    'Question Pattern: High-Weightage CBSE Board Exam & Numericals MCQs. Focus on frequently tested board concepts, balanced equations, circuit/optics/trigonometry numericals, and tricky board-level distractors.',
});

const PRIMARY_QUIZ_MODEL = 'gemini-4-hydrogen';
const FALLBACK_QUIZ_MODEL = 'gemini-3.1-flash-lite';

const STUDENT_DAILY_AI_QUIZ_LIMIT = 8;
const ADMIN_DAILY_AI_QUIZ_LIMIT = 30;
const BURST_WINDOW_MS = 60_000;
const BURST_MAX_REQUESTS = 3;

/** @type {Map<string, { dayKey: string, count: number, recentMs: number[] }>} */
const aiQuizRateLimitStore = new Map();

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
        description: 'Concise, engaging NCERT quiz title (12 to 90 characters).',
      },
      description: {
        type: Type.STRING,
        description: 'Clear 1-2 sentence overview of the NCERT concepts tested (25 to 220 characters).',
      },
      chapter: {
        type: Type.STRING,
        description: 'Official rationalised NCERT chapter name (e.g., Ch 4: Quadratic Equations).',
      },
      topic: {
        type: Type.STRING,
        description: 'Specific NCERT sub-topics covered in this quiz.',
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
              description: 'Unambiguous, factually verified NCERT question statement.',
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
  avoidTitles = [],
}) {
  const officialChapters = getChaptersForClassSubject(classLevel, subject);
  const deletedGuard = DELETED_NCERT_TOPICS_GUARD[classLevel] || '';
  const isHindiSubject = subject.toLowerCase() === 'hindi';
  const styleDirective =
    QUESTION_STYLE_INSTRUCTIONS[questionStyle] || QUESTION_STYLE_INSTRUCTIONS.conceptual;

  const systemInstruction = [
    'You are a Senior NCERT & CBSE Academic Assessment Specialist (2025–2026 Rationalised New Syllabus / NEP 2020 & NCF-SE 2023).',
    'Your job is to create 100% factually accurate, exam-grade, NCERT-aligned multiple-choice quizzes for Indian school students (Classes 6–12).',
    'STRICT ACCURACY RULES:',
    '1. ONLY use chapters and topics from the CURRENT rationalised NCERT New Syllabus (2025–26). Never test deleted/dropped chapters.',
    deletedGuard ? `2. ${deletedGuard}` : '2. Follow the latest NCF-SE 2023 / rationalised NCERT textbooks (such as Ganita Prakash, Curiosity, Exploring Society, Poorvi, Malhar for Class 6).',
    '3. Every single question must have EXACTLY 4 distinct, non-overlapping options and ONLY ONE indisputable correct answer.',
    '4. Double-check every calculation, formula, chemical equation, historical year, grammar rule, and biology term before setting correctIndex (0–3).',
    '5. Never write "All of the above" or "None of the above" unless strictly necessary; prefer conceptual distractors that diagnose common student misconceptions.',
    '6. Keep every explanation concise, crystal clear, and grounded in NCERT textbook reasoning.',
    isHindiSubject
      ? '7. Write the Hindi subject quiz title, description, questions, options, and explanations in clean, accurate Devanagari Hindi.'
      : '7. Write the quiz in clear, student-friendly Indian academic English.',
  ].join('\n');

  const userLines = [
    `Generate a ${questionCount}-question NCERT New Syllabus quiz with these exact specifications:`,
    `- Class: ${classLevel}`,
    `- Subject: ${subject}`,
    `- Target Difficulty: ${difficulty}`,
    `- Quiz Style / Category: ${category}`,
    `- ${styleDirective}`,
    chapter
      ? `- Specific Chapter: ${chapter} (ALL ${questionCount} questions must stay strictly within this chapter!)`
      : `- Official Rationalised NCERT Chapters for ${classLevel} ${subject}: ${officialChapters.join(' | ') || 'Current NCERT Syllabus'}`,
  ];

  if (customFocus) {
    userLines.push(`- Student Focus / Weak Area Requested: ${customFocus}`);
  }
  if (avoidTitles.length > 0) {
    userLines.push(`- Create fresh questions and a fresh title distinct from these existing quizzes: ${avoidTitles.slice(0, 8).join('; ')}`);
  }

  userLines.push(
    'Return ONLY valid JSON matching the requested schema. Verify every option and correctIndex carefully.',
  );

  return {
    systemInstruction,
    userPrompt: userLines.join('\n'),
  };
}

function validateGeneratedQuestionsNoDuplicates(questions) {
  const seenPrompts = new Set();
  for (let i = 0; i < questions.length; i += 1) {
    const q = questions[i];
    const normPrompt = sanitizeText(q.prompt, 300).toLowerCase();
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

/**
 * Generates a verified, NCERT New Syllabus-aligned quiz via Gemini (`gemini-4-hydrogen`),
 * validates every question & answer option, enforces standard CONAN AI quiz limits
 * (max 3 attempts, +15 first completion stars, +5 perfect bonus stars), and signs it.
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
  avoidTitles = [],
}) {
  const cleanClass = sanitizeText(classLevel || 'Class 10', 20);
  if (!CLASS_SET.has(cleanClass)) {
    return { ok: false, statusCode: 400, error: 'Please choose a valid class between Class 6 and Class 12.' };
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

  const rateCheck = checkAndReserveRateLimit(uid, isAdmin);
  if (!rateCheck.ok) {
    return rateCheck;
  }

  const apiKey = resolveGeminiApiKey();
  if (!apiKey) {
    return {
      ok: false,
      statusCode: 503,
      error: 'AI Quiz Generator is temporarily unavailable because the Gemini API key is not configured on the server.',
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

  const { Type, ThinkingLevel } = sdk;
  const schema = buildQuizJsonSchema(Type, safeCount);
  const { systemInstruction, userPrompt } = buildNcertPrompt({
    classLevel: cleanClass,
    subject: matchedSubject,
    chapter: cleanChapter,
    difficulty: cleanDifficulty,
    category: cleanCategory,
    questionStyle: cleanStyle,
    questionCount: safeCount,
    customFocus: cleanFocus,
    avoidTitles: Array.isArray(avoidTitles) ? avoidTitles.map((t) => sanitizeText(t, 80)).filter(Boolean) : [],
  });

  const modelsToTry = [PRIMARY_QUIZ_MODEL, FALLBACK_QUIZ_MODEL];
  let parsedPayload = null;
  let modelUsed = PRIMARY_QUIZ_MODEL;
  let lastError = null;

  for (const modelId of modelsToTry) {
    try {
      const config = {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: schema,
      };
      if (modelId === PRIMARY_QUIZ_MODEL && ThinkingLevel?.LOW) {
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
      // Only fall back on transient overload or parse/schema hiccup
      if (!isTransientOverloadError(msg) && modelId === FALLBACK_QUIZ_MODEL) {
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

  const normalized = validateAdminQuizInput(
    {
      id: quizId,
      title: parsedPayload.title,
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
      questions: parsedPayload.questions.slice(0, safeCount).map((q, idx) => ({
        id: `q${idx + 1}`,
        prompt: q.prompt,
        options: q.options,
        correctIndex: q.correctIndex,
        explanation: q.explanation,
      })),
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

  commitRateLimitUsage(uid);
  const quota = getAiQuizQuotaStatus(uid, isAdmin);

  return {
    ok: true,
    quiz: normalized.quiz,
    modelUsed,
    ...quota,
  };
}
