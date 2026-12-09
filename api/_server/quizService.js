import crypto from 'node:crypto';
import {
  BUILTIN_QUIZ_CATALOG,
  BUILTIN_QUIZ_MAP,
  DEFAULT_MAX_ATTEMPTS,
  FIRST_COMPLETION_STARS,
  PERFECT_SCORE_BONUS_STARS,
  QUIZ_CATEGORIES,
  QUIZ_CLASS_LEVELS,
  QUIZ_DIFFICULTIES,
  QUIZ_STATUSES,
  sanitizeQuizForStudent,
} from './quizCatalogData.js';
import {
  deriveSubscriptionBadge,
  globalStudentHubStore,
} from './studentHubService.js';

export const ADMIN_EMAIL = 'mallickhimanshusekhar1@gmail.com';

const CLASS_SET = new Set(QUIZ_CLASS_LEVELS);
const CATEGORY_SET = new Set(QUIZ_CATEGORIES);
const DIFFICULTY_SET = new Set(QUIZ_DIFFICULTIES);
const STATUS_SET = new Set(QUIZ_STATUSES);

const ephemeralQuizSecret = crypto.randomBytes(32).toString('hex');

function getQuizSigningSecret() {
  const configured = (
    process.env.CONAN_QUIZ_SIGNING_SECRET ||
    process.env.CONAN_HUB_SIGNING_SECRET ||
    process.env.CONAN_ENTITLEMENT_SECRET ||
    ''
  ).trim();
  if (configured.length >= 16) return configured;
  return ephemeralQuizSecret;
}

function hmacSign(payloadString) {
  return crypto
    .createHmac('sha256', getQuizSigningSecret())
    .update(payloadString)
    .digest('base64url');
}

function timingSafeEqualStr(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function isVerifiedAdminUser(decodedUser) {
  if (!decodedUser || typeof decodedUser !== 'object') return false;
  const email = typeof decodedUser.email === 'string' ? decodedUser.email.trim().toLowerCase() : '';
  return email === ADMIN_EMAIL && decodedUser.email_verified === true;
}

function sanitizeText(value, maxLen) {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

function sanitizeId(value, maxLen = 80) {
  if (typeof value !== 'string') return '';
  return value.trim().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, maxLen);
}

function canonicalQuizPayloadForHash(quiz) {
  return JSON.stringify({
    id: quiz.id,
    classLevel: quiz.classLevel,
    subject: quiz.subject,
    category: quiz.category,
    isFreeStarter: Boolean(quiz.isFreeStarter),
    maxAttempts: Number(quiz.maxAttempts) || DEFAULT_MAX_ATTEMPTS,
    starReward: Number(quiz.starReward) || FIRST_COMPLETION_STARS,
    perfectBonusStars: Number(quiz.perfectBonusStars) || PERFECT_SCORE_BONUS_STARS,
    questions: (quiz.questions || []).map((q, idx) => ({
      id: q.id || `q${idx + 1}`,
      prompt: q.prompt,
      options: q.options,
      correctIndex: q.correctIndex,
      explanation: q.explanation,
    })),
  });
}

export function signQuizIntegrityHash(quiz) {
  return `qz1.${hmacSign(canonicalQuizPayloadForHash(quiz))}`;
}

export function verifyQuizIntegrityHash(quiz) {
  if (!quiz || typeof quiz.integrityHash !== 'string' || !quiz.integrityHash.startsWith('qz1.')) {
    return false;
  }
  const expected = signQuizIntegrityHash(quiz);
  return timingSafeEqualStr(quiz.integrityHash, expected);
}

export function signQuizRewardReceipt(payload) {
  const canonical = JSON.stringify({
    uid: payload.uid,
    quizId: payload.quizId,
    attemptId: payload.attemptId,
    attemptNumber: payload.attemptNumber,
    score: payload.score,
    totalQuestions: payload.totalQuestions,
    completionStarsAwarded: payload.completionStarsAwarded,
    perfectBonusAwarded: payload.perfectBonusAwarded,
    totalStarsAwarded: payload.totalStarsAwarded,
    completedAtIso: payload.completedAtIso,
  });
  return `rw1.${hmacSign(canonical)}`;
}

export function buildProgressDocId(uid, quizId) {
  return `${sanitizeId(uid, 64)}__${sanitizeId(quizId, 56)}`.slice(0, 128);
}

export function buildCompletionLedgerId(uid, quizId) {
  return `${sanitizeId(uid, 56)}__${sanitizeId(quizId, 52)}__completion`.slice(0, 128);
}

export function buildPerfectLedgerId(uid, quizId) {
  return `${sanitizeId(uid, 56)}__${sanitizeId(quizId, 52)}__perfect`.slice(0, 128);
}

/**
 * Validates and normalizes an Admin quiz payload (create or edit).
 * Enforces NCERT/CBSE schema integrity: 4 options per question, valid correctIndex (0..3),
 * non-empty explanations, bounded attempts (max 3), and standard reward constants.
 */
export function validateAdminQuizInput(
  rawInput,
  { adminUid = '', source = 'firestore', ownerUid = '', syllabusTag = '' } = {},
) {
  if (!rawInput || typeof rawInput !== 'object') {
    return { ok: false, statusCode: 400, error: 'Quiz payload is required.' };
  }

  const title = sanitizeText(rawInput.title, 120);
  if (title.length < 4) {
    return { ok: false, statusCode: 400, error: 'Quiz title must be at least 4 characters long.' };
  }

  const description = sanitizeText(rawInput.description, 320);
  if (description.length < 10) {
    return { ok: false, statusCode: 400, error: 'Quiz description must be at least 10 characters long.' };
  }

  const classLevel = sanitizeText(rawInput.classLevel, 20);
  if (!CLASS_SET.has(classLevel)) {
    return { ok: false, statusCode: 400, error: 'Class level must be between Class 6 and Class 12.' };
  }

  const subject = sanitizeText(rawInput.subject, 48);
  if (subject.length < 2) {
    return { ok: false, statusCode: 400, error: 'Subject name is required.' };
  }

  const chapter = sanitizeText(rawInput.chapter, 120);
  if (chapter.length < 2) {
    return { ok: false, statusCode: 400, error: 'Chapter name is required.' };
  }

  const topic = sanitizeText(rawInput.topic || chapter, 120);

  const difficulty = sanitizeText(rawInput.difficulty, 16);
  if (!DIFFICULTY_SET.has(difficulty)) {
    return { ok: false, statusCode: 400, error: 'Difficulty must be Easy, Medium, or Hard.' };
  }

  const category = sanitizeText(rawInput.category, 32);
  if (!CATEGORY_SET.has(category)) {
    return { ok: false, statusCode: 400, error: 'Invalid quiz category selected.' };
  }

  const status = sanitizeText(rawInput.status || 'published', 20);
  if (!STATUS_SET.has(status)) {
    return { ok: false, statusCode: 400, error: 'Status must be published, draft, or unpublished.' };
  }

  const resolvedSource = source === 'ai' ? 'ai' : 'firestore';
  const isFreeStarter = resolvedSource === 'ai' ? false : Boolean(rawInput.isFreeStarter);
  let starterOrder = null;
  if (isFreeStarter) {
    const parsedOrder = Math.floor(Number(rawInput.starterOrder) || 1);
    starterOrder = Math.max(1, Math.min(5, parsedOrder));
  }

  let timeLimitSec = null;
  if (rawInput.timeLimitSec !== null && rawInput.timeLimitSec !== undefined && rawInput.timeLimitSec !== '') {
    const parsedTime = Math.floor(Number(rawInput.timeLimitSec));
    if (!Number.isFinite(parsedTime) || parsedTime < 30 || parsedTime > 3600) {
      return { ok: false, statusCode: 400, error: 'Optional time limit must be between 30 and 3600 seconds.' };
    }
    timeLimitSec = parsedTime;
  }

  const maxAttempts = Math.max(1, Math.min(3, Math.floor(Number(rawInput.maxAttempts) || DEFAULT_MAX_ATTEMPTS)));
  const starReward = FIRST_COMPLETION_STARS;
  const perfectBonusStars = PERFECT_SCORE_BONUS_STARS;

  if (!Array.isArray(rawInput.questions) || rawInput.questions.length < 3 || rawInput.questions.length > 25) {
    return {
      ok: false,
      statusCode: 400,
      error: 'A quiz must contain between 3 and 25 verified questions.',
    };
  }

  const normalizedQuestions = [];
  for (let i = 0; i < rawInput.questions.length; i += 1) {
    const q = rawInput.questions[i];
    if (!q || typeof q !== 'object') {
      return { ok: false, statusCode: 400, error: `Question ${i + 1} is invalid.` };
    }
    const prompt = sanitizeText(q.prompt, 420);
    if (prompt.length < 8) {
      return { ok: false, statusCode: 400, error: `Question ${i + 1} prompt is too short.` };
    }
    if (!Array.isArray(q.options) || q.options.length !== 4) {
      return { ok: false, statusCode: 400, error: `Question ${i + 1} must have exactly 4 answer options.` };
    }
    const options = q.options.map((opt) => sanitizeText(opt, 180));
    if (options.some((opt) => opt.length === 0)) {
      return { ok: false, statusCode: 400, error: `Question ${i + 1} cannot have blank options.` };
    }
    const correctIndex = Number(q.correctIndex);
    if (!Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex > 3) {
      return { ok: false, statusCode: 400, error: `Question ${i + 1} must select a valid correct option (1–4).` };
    }
    const explanation = sanitizeText(q.explanation, 500);
    if (explanation.length < 8) {
      return { ok: false, statusCode: 400, error: `Question ${i + 1} must include a clear explanation.` };
    }
    normalizedQuestions.push({
      id: sanitizeId(q.id || `q${i + 1}`, 24) || `q${i + 1}`,
      prompt,
      options,
      correctIndex,
      explanation,
    });
  }

  const nowIso = new Date().toISOString();
  const requestedId = sanitizeId(rawInput.id || '', 56);
  const classSlug = classLevel.toLowerCase().replace(/\s+/g, '');
  const id =
    requestedId.length >= 4
      ? requestedId
      : `qz_${classSlug}_${crypto.randomBytes(4).toString('hex')}`;

  const quiz = {
    id,
    ...(ownerUid ? { uid: sanitizeId(ownerUid, 64) } : {}),
    title,
    description,
    classLevel,
    subject,
    chapter,
    topic,
    difficulty,
    category,
    isFreeStarter,
    starterOrder,
    timeLimitSec,
    maxAttempts,
    starReward,
    perfectBonusStars,
    status,
    source: resolvedSource,
    ...(syllabusTag ? { syllabusTag: sanitizeText(syllabusTag, 80) } : {}),
    questionCount: normalizedQuestions.length,
    questions: normalizedQuestions,
    createdByUid: sanitizeId(adminUid || ownerUid, 128),
    createdAtIso: sanitizeText(rawInput.createdAtIso, 40) || nowIso,
    updatedAtIso: nowIso,
  };

  const integrityHash = signQuizIntegrityHash(quiz);
  return {
    ok: true,
    quiz: {
      ...quiz,
      integrityHash,
    },
  };
}

export class QuizRewardEngine {
  constructor() {
    /** @type {Map<string, any>} */
    this.dynamicQuizzes = new Map();
    /** @type {Map<string, any>} */
    this.progressStore = new Map();
    /** @type {Set<string>} */
    this.awardedLedgerIds = new Set();
    /** @type {Set<string>} */
    this.processedSubmissionKeys = new Set();
  }

  registerDynamicQuiz(quiz) {
    if (!quiz || !quiz.id) return;
    if (this.dynamicQuizzes.size >= 500) {
      const oldest = this.dynamicQuizzes.keys().next().value;
      if (oldest) this.dynamicQuizzes.delete(oldest);
    }
    this.dynamicQuizzes.set(quiz.id, quiz);
  }

  getCatalog({ classLevel = '', includeAnswerKey = false } = {}) {
    const filtered = BUILTIN_QUIZ_CATALOG.filter((quiz) => {
      if (classLevel && quiz.classLevel !== classLevel) return false;
      return true;
    });
    return filtered.map((q) => sanitizeQuizForStudent(q, includeAnswerKey));
  }

  getSignedSeedPack() {
    return BUILTIN_QUIZ_CATALOG.map((quiz) => {
      const plain = sanitizeQuizForStudent(quiz, true);
      delete plain.uid;
      const signed = {
        ...plain,
        source: 'firestore',
      };
      return {
        ...signed,
        integrityHash: signQuizIntegrityHash(signed),
      };
    });
  }

  resolveAuthoritativeQuiz(quizId, dynamicQuizPayload = null) {
    const cleanId = sanitizeId(quizId, 80);
    if (!cleanId) return null;

    // 1. Check dynamic admin cache first (allows admin overrides of built-ins in session)
    if (this.dynamicQuizzes.has(cleanId)) {
      return this.dynamicQuizzes.get(cleanId);
    }

    // 2. If dynamic Firestore quiz supplied with valid server HMAC integrityHash, trust & cache it
    if (dynamicQuizPayload && dynamicQuizPayload.id === cleanId) {
      if (verifyQuizIntegrityHash(dynamicQuizPayload)) {
        this.registerDynamicQuiz(dynamicQuizPayload);
        return dynamicQuizPayload;
      }
      // Fallback: if Firestore quiz matches a verified builtin quiz ID, use authoritative builtin
      if (BUILTIN_QUIZ_MAP.has(cleanId)) {
        return BUILTIN_QUIZ_MAP.get(cleanId);
      }
      // If a Firestore quiz was created before a server cold start (ephemeral secret rotation),
      // validate its strict structure so students are never broken across deployments, while
      // still enforcing starReward=15, perfectBonusStars=5, maxAttempts=3 strictly server-side.
      const revalidated = validateAdminQuizInput(dynamicQuizPayload, {
        adminUid: dynamicQuizPayload.createdByUid || '',
      });
      if (revalidated.ok) {
        return revalidated.quiz;
      }
      return null;
    }

    // 3. Built-in verified NCERT catalog
    if (BUILTIN_QUIZ_MAP.has(cleanId)) {
      return BUILTIN_QUIZ_MAP.get(cleanId);
    }

    return null;
  }

  /**
   * Authoritatively grades a quiz submission on the backend, enforces max 3 attempts,
   * guarantees 15 completion stars only once and 5 perfect-score bonus stars only once,
   * and returns signed receipts for atomic Firestore persistence.
   */
  submitAttempt({
    uid,
    quizId,
    answers,
    durationSec = 0,
    submissionKey = '',
    progressSnapshot = null,
    dynamicQuiz = null,
    entitlementToken = '',
    studentSeed = {},
    nowMs = Date.now(),
  }) {
    const cleanUid = sanitizeId(uid, 128);
    const cleanQuizId = sanitizeId(quizId, 80);
    if (!cleanUid || !cleanQuizId) {
      return { ok: false, statusCode: 400, error: 'Valid user and quiz identifier are required.' };
    }

    const quiz = this.resolveAuthoritativeQuiz(cleanQuizId, dynamicQuiz);
    if (!quiz) {
      return { ok: false, statusCode: 404, error: 'Quiz not found or no longer available.' };
    }
    if (quiz.status !== 'published') {
      return {
        ok: false,
        statusCode: 403,
        error: 'This quiz is currently unpublished and cannot accept submissions.',
      };
    }

    if (!Array.isArray(answers) || answers.length !== quiz.questions.length) {
      return {
        ok: false,
        statusCode: 400,
        error: `Please answer all ${quiz.questions.length} questions before submitting.`,
      };
    }

    const parsedAnswers = [];
    for (let i = 0; i < answers.length; i += 1) {
      const idx = Number(answers[i]);
      if (!Number.isInteger(idx) || idx < 0 || idx > 3) {
        return {
          ok: false,
          statusCode: 400,
          error: `Please select a valid answer option for Question ${i + 1}.`,
        };
      }
      parsedAnswers.push(idx);
    }

    const cleanSubmissionKey = sanitizeId(submissionKey, 96);
    if (cleanSubmissionKey) {
      const dedupeKey = `${cleanUid}:${cleanQuizId}:${cleanSubmissionKey}`;
      if (this.processedSubmissionKeys.has(dedupeKey)) {
        return {
          ok: false,
          statusCode: 409,
          code: 'DUPLICATE_SUBMISSION',
          error: 'This quiz attempt was already submitted.',
        };
      }
    }

    const maxAttempts = Math.max(1, Math.min(3, Math.floor(Number(quiz.maxAttempts) || DEFAULT_MAX_ATTEMPTS)));
    const progressKey = buildProgressDocId(cleanUid, cleanQuizId);
    const memProgress = this.progressStore.get(progressKey);

    // Reconcile persisted Firestore progress monotonically upward so a tampered client
    // cannot reset attemptsUsed or reward claim flags downward.
    const snapAttempts = Math.max(0, Math.min(maxAttempts, Math.floor(Number(progressSnapshot?.attemptsUsed) || 0)));
    const snapBestScore = Math.max(0, Math.min(quiz.questions.length, Math.floor(Number(progressSnapshot?.bestScore) || 0)));
    const snapCompleted = Boolean(progressSnapshot?.completed);
    const snapCompletionClaimed = Boolean(progressSnapshot?.completionRewardClaimed);
    const snapPerfectClaimed = Boolean(progressSnapshot?.perfectBonusClaimed);
    const snapStarsEarned = Math.max(0, Math.min(20, Math.floor(Number(progressSnapshot?.totalStarsEarnedOnQuiz) || 0)));

    const currentAttemptsUsed = Math.max(memProgress?.attemptsUsed || 0, snapAttempts);
    const currentBestScore = Math.max(memProgress?.bestScore || 0, snapBestScore);
    const wasCompleted = Boolean(memProgress?.completed || snapCompleted);
    const wasCompletionClaimed = Boolean(
      memProgress?.completionRewardClaimed ||
        snapCompletionClaimed ||
        this.awardedLedgerIds.has(buildCompletionLedgerId(cleanUid, cleanQuizId)),
    );
    const wasPerfectClaimed = Boolean(
      memProgress?.perfectBonusClaimed ||
        snapPerfectClaimed ||
        this.awardedLedgerIds.has(buildPerfectLedgerId(cleanUid, cleanQuizId)),
    );
    const previousStarsOnQuiz = Math.max(memProgress?.totalStarsEarnedOnQuiz || 0, snapStarsEarned);

    if (currentAttemptsUsed >= maxAttempts) {
      return {
        ok: false,
        statusCode: 403,
        code: 'MAX_ATTEMPTS_REACHED',
        error: `Maximum attempts reached (${maxAttempts}/${maxAttempts}). You can review your past score, but further attempts are locked for this quiz.`,
      };
    }

    // Authoritative server-side grading
    let score = 0;
    const reviews = quiz.questions.map((q, idx) => {
      const selectedIndex = parsedAnswers[idx];
      const isCorrect = selectedIndex === q.correctIndex;
      if (isCorrect) score += 1;
      return {
        questionId: q.id || `q${idx + 1}`,
        prompt: q.prompt,
        options: [...q.options],
        selectedIndex,
        correctIndex: q.correctIndex,
        isCorrect,
        explanation: q.explanation,
      };
    });

    const totalQuestions = quiz.questions.length;
    const accuracyPercent = Math.round((score / totalQuestions) * 100);
    const nextAttemptsUsed = currentAttemptsUsed + 1;
    const nextBestScore = Math.max(currentBestScore, score);
    const nextBestAccuracy = Math.round((nextBestScore / totalQuestions) * 100);
    const safeDurationSec = Math.max(1, Math.min(7200, Math.floor(Number(durationSec) || 1)));
    const completedAtIso = new Date(nowMs).toISOString();

    // Exact Star Reward Engine Rules:
    // - 15 stars ONLY on first completion of the quiz (never duplicated on retakes)
    // - 5 bonus stars ONLY ONCE if student achieves a perfect score (100%)
    const completionLedgerId = buildCompletionLedgerId(cleanUid, cleanQuizId);
    const perfectLedgerId = buildPerfectLedgerId(cleanUid, cleanQuizId);

    const completionStarsAwarded = !wasCompletionClaimed ? FIRST_COMPLETION_STARS : 0;
    const isPerfectScore = score === totalQuestions && totalQuestions > 0;
    const perfectBonusAwarded = isPerfectScore && !wasPerfectClaimed ? PERFECT_SCORE_BONUS_STARS : 0;
    const totalStarsAwarded = completionStarsAwarded + perfectBonusAwarded;

    const attemptId = `qa_${cleanQuizId.slice(0, 24)}_${nextAttemptsUsed}_${crypto.randomBytes(4).toString('hex')}`;
    const rewardSignature = signQuizRewardReceipt({
      uid: cleanUid,
      quizId: cleanQuizId,
      attemptId,
      attemptNumber: nextAttemptsUsed,
      score,
      totalQuestions,
      completionStarsAwarded,
      perfectBonusAwarded,
      totalStarsAwarded,
      completedAtIso,
    });

    // Lock idempotency & ledger keys in server memory
    if (cleanSubmissionKey) {
      this.processedSubmissionKeys.add(`${cleanUid}:${cleanQuizId}:${cleanSubmissionKey}`);
      if (this.processedSubmissionKeys.size > 30_000) {
        this.processedSubmissionKeys.clear();
      }
    }
    if (completionStarsAwarded > 0) {
      this.awardedLedgerIds.add(completionLedgerId);
    }
    if (perfectBonusAwarded > 0) {
      this.awardedLedgerIds.add(perfectLedgerId);
    }

    const ledgerEntries = [];
    if (completionStarsAwarded > 0) {
      ledgerEntries.push({
        id: completionLedgerId,
        uid: cleanUid,
        quizId: cleanQuizId,
        quizTitle: quiz.title,
        attemptId,
        classLevel: quiz.classLevel,
        subject: quiz.subject,
        rewardType: 'quiz_first_completion',
        starsDelta: FIRST_COMPLETION_STARS,
        rewardSignature,
        createdAtIso: completedAtIso,
      });
    }
    if (perfectBonusAwarded > 0) {
      ledgerEntries.push({
        id: perfectLedgerId,
        uid: cleanUid,
        quizId: cleanQuizId,
        quizTitle: quiz.title,
        attemptId,
        classLevel: quiz.classLevel,
        subject: quiz.subject,
        rewardType: 'quiz_perfect_bonus',
        starsDelta: PERFECT_SCORE_BONUS_STARS,
        rewardSignature,
        createdAtIso: completedAtIso,
      });
    }

    const nextProgress = {
      id: progressKey,
      uid: cleanUid,
      quizId: cleanQuizId,
      quizTitle: quiz.title,
      classLevel: quiz.classLevel,
      subject: quiz.subject,
      chapter: quiz.chapter,
      category: quiz.category,
      isFreeStarter: Boolean(quiz.isFreeStarter),
      attemptsUsed: nextAttemptsUsed,
      maxAttempts,
      bestScore: nextBestScore,
      latestScore: score,
      totalQuestions,
      bestAccuracy: nextBestAccuracy,
      completed: true,
      completionRewardClaimed: wasCompletionClaimed || completionStarsAwarded > 0,
      perfectBonusClaimed: wasPerfectClaimed || perfectBonusAwarded > 0,
      totalStarsEarnedOnQuiz: Math.min(20, previousStarsOnQuiz + totalStarsAwarded),
      lastAttemptAtIso: completedAtIso,
      updatedAtIso: completedAtIso,
    };

    if (this.progressStore.size >= 40_000) {
      this.progressStore.clear();
    }
    this.progressStore.set(progressKey, nextProgress);

    const attempt = {
      id: attemptId,
      uid: cleanUid,
      quizId: cleanQuizId,
      quizTitle: quiz.title,
      classLevel: quiz.classLevel,
      subject: quiz.subject,
      chapter: quiz.chapter,
      category: quiz.category,
      difficulty: quiz.difficulty,
      isFreeStarter: Boolean(quiz.isFreeStarter),
      attemptNumber: nextAttemptsUsed,
      score,
      totalQuestions,
      accuracyPercent,
      durationSec: safeDurationSec,
      starsAwarded: totalStarsAwarded,
      completionStarsAwarded,
      perfectBonusAwarded,
      answers: parsedAnswers,
      rewardSignature,
      completedAtIso,
    };

    // Keep globalStudentHubStore synced with weekly & lifetime stars
    const hubSync = globalStudentHubStore.creditVerifiedQuizStars({
      uid: cleanUid,
      actionId: attemptId,
      starsDelta: totalStarsAwarded,
      metadata: {
        subject: `${quiz.subject}: ${quiz.title}`.slice(0, 48),
        score,
        totalQuestions,
      },
      seed: studentSeed,
      nowMs,
    });

    const badge = deriveSubscriptionBadge(
      entitlementToken,
      cleanUid,
      nowMs,
      hubSync.lifetimeStars,
    );

    return {
      ok: true,
      attempt,
      progress: nextProgress,
      reviews,
      ledgerEntries,
      completionStarsAwarded,
      perfectBonusAwarded,
      totalStarsAwarded,
      remainingAttempts: Math.max(0, maxAttempts - nextAttemptsUsed),
      alreadyClaimedCompletion: wasCompletionClaimed && completionStarsAwarded === 0,
      alreadyClaimedPerfect: wasPerfectClaimed && isPerfectScore && perfectBonusAwarded === 0,
      wasAlreadyCompleted: wasCompleted,
      badge: {
        tier: badge.badgeTier,
        label: badge.badgeLabel,
        source: badge.badgeSource,
        signature: badge.badgeSignature,
      },
      hubTotals: {
        weeklyStars: hubSync.weeklyStars,
        lifetimeStars: hubSync.lifetimeStars,
        currentWeekKey: hubSync.currentWeekKey,
      },
    };
  }
}

export const globalQuizEngine = new QuizRewardEngine();
