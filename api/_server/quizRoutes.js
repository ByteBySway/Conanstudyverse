import express from 'express';
import { verifyFirebaseIdToken } from './firebaseAdmin.js';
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

export function createQuizRouter() {
  const router = express.Router();

  /**
   * GET /api/quizzes/catalog
   * Serves the verified built-in NCERT quiz catalog.
   * Strips answer keys for students; includes answer keys ONLY for verified Admins when ?includeKeys=1.
   */
  router.get('/quizzes/catalog', async (req, res) => {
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
      classLevels: QUIZ_CLASS_LEVELS,
      categories: QUIZ_CATEGORIES,
      difficulties: QUIZ_DIFFICULTIES,
      quizzes,
    });
  });

  /**
   * POST /api/quizzes/submit
   * Grades a student's quiz submission strictly on the backend, enforces max 3 attempts,
   * awards 15 stars only on first completion and 5 bonus stars only once on a perfect score,
   * and returns signed receipts for atomic Firestore persistence.
   */
  router.post('/quizzes/submit', async (req, res) => {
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
        lifetimeStars: body.lifetimeStars,
        weeklyStars: body.weeklyStars,
        currentWeekKey: body.currentWeekKey,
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
  router.post('/quizzes/admin/prepare', async (req, res) => {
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
  router.post('/quizzes/admin/seed-pack', async (req, res) => {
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
