import express from 'express';
import { verifyFirebaseIdToken } from './firebaseAdmin.js';
import { aiGenerationRateLimiter, attachVerifiedUserIfPresent } from './securityMiddleware.js';
import { sharedAiResponseCache } from './sharedResponseCache.js';
import {
  NCERT_NEW_SYLLABUS_TAG,
  NCERT_SYLLABUS_BY_CLASS,
} from './ncertSyllabusCatalog.js';
import {
  generateNcertQuizWithAi,
  getAiQuizQuotaStatus,
} from './quizAiService.js';
import {
  QUIZ_CATEGORIES,
  QUIZ_CLASS_LEVELS,
  QUIZ_DIFFICULTIES,
} from './quizCatalogData.js';
import {
  globalQuizEngine,
  isVerifiedAdminUser,
  validateAdminQuizInput,
} from './quizService.js';

function extractBearerToken(req) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return '';
  return header.slice(7).trim();
}

async function requireAuthenticatedUser(req, res) {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({
      ok: false,
      error: 'Please sign in with your CONAN AI account to access quizzes and earn stars.',
    });
    return null;
  }
  try {
    return await verifyFirebaseIdToken(token);
  } catch (err) {
    console.warn('[QUIZ AUTH]', err instanceof Error ? err.message : err);
    res.status(401).json({
      ok: false,
      error: 'Your sign-in session expired. Please refresh or sign in again.',
    });
    return null;
  }
}

async function requireVerifiedAdmin(req, res) {
  const decoded = await requireAuthenticatedUser(req, res);
  if (!decoded) return null;
  if (!isVerifiedAdminUser(decoded)) {
    res.status(403).json({
      ok: false,
      error: 'Administrator privileges are required to manage the quiz catalog.',
    });
    return null;
  }
  return decoded;
}

function createQuizRateLimiter({ maxPerWindow, windowMs = 60_000, errorMessage }) {
  const hits = new Map();
  return (req, res, next) => {
    const ip = (req.ip || req.socket?.remoteAddress || 'unknown').slice(0, 64);
    const key = `ip:${ip}`;
    const now = Date.now();
    const recent = (hits.get(key) || []).filter((ts) => now - ts < windowMs);
    if (recent.length >= maxPerWindow) {
      res.setHeader('Retry-After', String(Math.ceil(windowMs / 1000)));
      res.status(429).json({ ok: false, code: 'RATE_LIMITED', error: errorMessage });
      return;
    }
    recent.push(now);
    hits.set(key, recent);
    if (hits.size > 3000) {
      for (const [k, list] of hits.entries()) {
        if (list.every((ts) => now - ts >= windowMs)) hits.delete(k);
      }
    }
    next();
  };
}

export function createQuizRouter() {
  const router = express.Router();

  const quizCatalogLimiter = createQuizRateLimiter({
    maxPerWindow: 60,
    errorMessage: 'Too many quiz catalog requests. Please wait a minute and retry.',
  });
  const quizSubmitLimiter = createQuizRateLimiter({
    maxPerWindow: 20,
    errorMessage: 'Too many quiz submissions in a short time. Please slow down and try again.',
  });
  const quizAiBurstLimiter = aiGenerationRateLimiter;
  const quizAdminLimiter = createQuizRateLimiter({
    maxPerWindow: 30,
    errorMessage: 'Too many admin quiz requests. Please wait a minute and retry.',
  });

  /**
   * GET /api/quizzes/syllabus
   * Returns the official rationalised NCERT New Syllabus (2025–26) chapter directory
   * for Classes 6–12 so students & admins can select aligned chapters.
   */
  router.get('/quizzes/syllabus', quizCatalogLimiter, (_req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.json({
      ok: true,
      syllabusTag: NCERT_NEW_SYLLABUS_TAG,
      classLevels: QUIZ_CLASS_LEVELS,
      syllabusByClass: NCERT_SYLLABUS_BY_CLASS,
    });
  });

  /**
   * GET /api/quizzes/catalog
   * Serves the verified built-in NCERT quiz catalog.
   * Strips answer keys for students; includes answer keys ONLY for verified Admins when ?includeKeys=1.
   */
  router.get('/quizzes/catalog', quizCatalogLimiter, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const classLevel = typeof req.query.classLevel === 'string' ? req.query.classLevel.trim() : '';
    const wantsKeys = req.query.includeKeys === '1' || req.query.includeKeys === 'true';

    let includeAnswerKey = false;
    if (wantsKeys) {
      const token = extractBearerToken(req);
      if (token) {
        try {
          const decoded = await verifyFirebaseIdToken(token);
          if (isVerifiedAdminUser(decoded)) {
            includeAnswerKey = true;
          }
        } catch {
          includeAnswerKey = false;
        }
      }
    }

    const quizzes = globalQuizEngine.getCatalog({ classLevel, includeAnswerKey });
    res.json({
      ok: true,
      syllabusTag: NCERT_NEW_SYLLABUS_TAG,
      classLevels: QUIZ_CLASS_LEVELS,
      categories: QUIZ_CATEGORIES,
      difficulties: QUIZ_DIFFICULTIES,
      quizzes,
    });
  });

  /**
   * GET /api/quizzes/ai/quota
   * Returns the signed-in user's remaining daily AI NCERT quiz generations.
   */
  router.get('/quizzes/ai/quota', quizCatalogLimiter, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const decoded = await requireAuthenticatedUser(req, res);
    if (!decoded) return;

    const isAdmin = isVerifiedAdminUser(decoded);
    res.json({
      ok: true,
      ...getAiQuizQuotaStatus(decoded.uid, isAdmin),
    });
  });

  /**
   * POST /api/quizzes/ai/generate
   * Generates a personalized, NCERT New Syllabus-aligned quiz tailored to the user's
   * preferred class, subject, chapter, difficulty, and category via server-side Gemini.
   */
  router.post('/quizzes/ai/generate', attachVerifiedUserIfPresent, quizAiBurstLimiter, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const decoded = await requireAuthenticatedUser(req, res);
    if (!decoded) return;

    const isAdmin = isVerifiedAdminUser(decoded);
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const requestedMode = body.mode === 'admin_draft' && isAdmin ? 'admin_draft' : 'student';

    const cacheEligible = sharedAiResponseCache.isEligibleQuizQuery({
      customFocus: body.customFocus,
      avoidTitles: body.avoidTitles,
      mode: requestedMode,
    });
    const quizCacheKey = cacheEligible
      ? sharedAiResponseCache.buildKey('quiz', {
          classLevel: body.classLevel,
          subject: body.subject,
          chapter: body.chapter,
          difficulty: body.difficulty,
          category: body.category,
          questionStyle: body.questionStyle,
          questionCount: body.questionCount,
        })
      : null;

    if (quizCacheKey) {
      const cachedQuizResult = sharedAiResponseCache.get(quizCacheKey);
      if (cachedQuizResult?.quiz) {
        globalQuizEngine.registerDynamicQuiz(cachedQuizResult.quiz);
        res.setHeader('X-Conan-Cache', 'HIT');
        res.json({
          ...cachedQuizResult,
          cached: true,
          quota: getAiQuizQuotaStatus(decoded.uid, isAdmin),
        });
        return;
      }
    }

    const result = await generateNcertQuizWithAi({
      uid: decoded.uid,
      isAdmin,
      mode: requestedMode,
      classLevel: body.classLevel,
      subject: body.subject,
      chapter: body.chapter,
      difficulty: body.difficulty,
      category: body.category,
      questionStyle: body.questionStyle,
      questionCount: body.questionCount,
      customFocus: body.customFocus,
      avoidTitles: body.avoidTitles,
    });

    if (!result.ok) {
      res.status(result.statusCode || 400).json(result);
      return;
    }

    if (quizCacheKey && result.quiz) {
      sharedAiResponseCache.set(quizCacheKey, result, 'quiz');
    }
    res.setHeader('X-Conan-Cache', 'MISS');
    globalQuizEngine.registerDynamicQuiz(result.quiz);
    res.json({ ...result, cached: false });
  });

  /**
   * POST /api/quizzes/submit
   * Grades a student's quiz submission strictly on the backend, enforces max 3 attempts,
   * awards 15 stars only on first completion and 5 bonus stars only once on a perfect score,
   * and returns signed receipts for atomic Firestore persistence.
   */
  router.post('/quizzes/submit', quizSubmitLimiter, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const decoded = await requireAuthenticatedUser(req, res);
    if (!decoded) return;

    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const result = globalQuizEngine.submitAttempt({
      uid: decoded.uid,
      quizId: body.quizId,
      answers: body.answers,
      durationSec: body.durationSec,
      submissionKey: body.submissionKey,
      progressSnapshot: body.progressSnapshot,
      dynamicQuiz: body.dynamicQuiz,
      entitlementToken: typeof body.entitlementToken === 'string' ? body.entitlementToken : '',
      studentSeed: {
        displayName: body.displayName || decoded.name || 'Student',
        classLevel: body.studentClassLevel || 'Class 10',
        badgeSignature: typeof body.badgeSignature === 'string' ? body.badgeSignature : '',
      },
    });

    if (!result.ok) {
      res.status(result.statusCode || 400).json(result);
      return;
    }

    res.json(result);
  });

  /**
   * POST /api/quizzes/admin/prepare
   * Validates, sanitizes, and cryptographically signs an Admin-created or edited quiz
   * before saving to Firestore `conan_quizzes`.
   */
  router.post('/quizzes/admin/prepare', quizAdminLimiter, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const admin = await requireVerifiedAdmin(req, res);
    if (!admin) return;

    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const validation = validateAdminQuizInput(body.quiz || body, { adminUid: admin.uid });
    if (!validation.ok) {
      res.status(validation.statusCode || 400).json(validation);
      return;
    }

    globalQuizEngine.registerDynamicQuiz(validation.quiz);
    res.json({
      ok: true,
      quiz: validation.quiz,
    });
  });

  /**
   * POST /api/quizzes/admin/seed-pack
   * Returns all verified NCERT built-in quizzes with server-signed integrity hashes
   * so verified Admins can publish/seed the entire class-wise library into Firestore.
   */
  router.post('/quizzes/admin/seed-pack', quizAdminLimiter, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const admin = await requireVerifiedAdmin(req, res);
    if (!admin) return;

    const quizzes = globalQuizEngine.getSignedSeedPack();
    res.json({
      ok: true,
      count: quizzes.length,
      quizzes,
    });
  });

  return router;
}
