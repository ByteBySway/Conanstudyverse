import express from 'express';
import { verifyFirebaseIdToken } from './firebaseAdmin.js';
import { globalDuelRealtimeHub } from './duelRealtimeHub.js';
import {
  globalDuelService,
  issueGuestSessionToken,
  sanitizeDisplayHandle,
  verifyGuestSessionToken,
} from './duelService.js';

function extractBearerToken(req) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return '';
  return header.slice(7).trim();
}

function extractGuestToken(req) {
  const header = req.headers['x-conan-guest-token'];
  if (typeof header === 'string' && header.trim()) return header.trim();
  return '';
}

async function resolveOptionalActor(req) {
  const bearer = extractBearerToken(req);
  if (bearer) {
    try {
      const decoded = await verifyFirebaseIdToken(bearer);
      const rawName =
        (typeof decoded.name === 'string' && decoded.name.trim()) ||
        (typeof req.headers['x-conan-display-name'] === 'string' &&
          req.headers['x-conan-display-name'].trim()) ||
        'Student';
      return {
        actorKey: `uid:${decoded.uid}`,
        uid: decoded.uid,
        displayName: sanitizeDisplayHandle(rawName, 'Student'),
        isGuest: false,
      };
    } catch {
      // fall through to check guest token
    }
  }
  const guestToken = extractGuestToken(req);
  if (guestToken) {
    return verifyGuestSessionToken(guestToken);
  }
  return null;
}

async function requireActor(req, res) {
  const actor = await resolveOptionalActor(req);
  if (!actor) {
    res.status(401).json({
      ok: false,
      error: 'Please sign in or start a quick guest session to play CONAN DUEL.',
    });
    return null;
  }
  return actor;
}

function createLimiter({ maxPerWindow, windowMs = 60_000, errorMessage }) {
  const hits = new Map();
  return (req, res, next) => {
    const ip = (req.ip || req.socket?.remoteAddress || 'unknown').slice(0, 64);
    const key = req.headers.authorization
      ? `auth:${req.headers.authorization.slice(-20)}:${ip}`
      : `ip:${ip}`;
    const now = Date.now();
    const recent = (hits.get(key) || []).filter((ts) => now - ts < windowMs);
    if (recent.length >= maxPerWindow) {
      res.setHeader('Retry-After', String(Math.ceil(windowMs / 1000)));
      res.status(429).json({ ok: false, code: 'RATE_LIMITED', error: errorMessage });
      return;
    }
    recent.push(now);
    hits.set(key, recent);
    if (hits.size > 4000) {
      for (const [k, list] of hits.entries()) {
        if (list.every((ts) => now - ts >= windowMs)) hits.delete(k);
      }
    }
    next();
  };
}

export function createDuelRouter() {
  const router = express.Router();

  const readLimiter = createLimiter({
    maxPerWindow: 90,
    errorMessage: 'Too many requests. Please wait a moment and try again.',
  });
  const writeLimiter = createLimiter({
    maxPerWindow: 40,
    errorMessage: 'You are submitting too quickly. Please wait a moment.',
  });
  const guestLimiter = createLimiter({
    maxPerWindow: 20,
    errorMessage: 'Too many guest sessions requested. Please wait a minute.',
  });
  const reportLimiter = createLimiter({
    maxPerWindow: 10,
    windowMs: 5 * 60_000,
    errorMessage: 'Please wait a few minutes before sending another report.',
  });

  // Catalog metadata (class-appropriate subjects & chapters)
  router.get('/duel/catalog', readLimiter, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const classLevel = typeof req.query.classLevel === 'string' ? req.query.classLevel.trim() : 'Class 10';
    res.json({
      ok: true,
      ...globalDuelService.getCatalogMeta(classLevel),
    });
  });

  // Limited guest session issuance (for friends opening /duel/:id without an account)
  router.post('/duel/guest-session', guestLimiter, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const rawName = typeof req.body?.displayName === 'string' ? req.body.displayName : 'Guest Player';
    const issued = issueGuestSessionToken(rawName);
    res.json({
      ok: true,
      ...issued,
    });
  });

  // Public safe challenge preview (used by /duel/:id invitation screen & SSR OG previews)
  router.get('/duel/:duelId/preview', readLimiter, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const out = globalDuelService.getDuelPreview(req.params.duelId);
    res.status(out.ok ? 200 : out.statusCode || 400).json(out);
  });

  // List signed-in or guest actor's own recent duels
  router.get('/duel/mine', readLimiter, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const actor = await requireActor(req, res);
    if (!actor) return;
    res.json({
      ok: true,
      duels: globalDuelService.listMyDuels(actor),
    });
  });

  // Create a new 5-question duel challenge
  router.post('/duel/create', writeLimiter, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const actor = await requireActor(req, res);
    if (!actor) return;
    const requestedName =
      typeof req.body?.displayName === 'string' ? req.body.displayName : actor.displayName;
    const safeActor = {
      ...actor,
      displayName: sanitizeDisplayHandle(requestedName, actor.displayName),
    };
    const out = await globalDuelService.createDuel({
      actor: safeActor,
      classLevel: req.body?.classLevel,
      subject: req.body?.subject,
      chapter: req.body?.chapter || '',
      difficulty: req.body?.difficulty || 'Medium',
      allowAiFallback: Boolean(req.body?.allowAiFallback) && !safeActor.isGuest,
    });
    res.status(out.ok ? 201 : out.statusCode || 400).json(out);
  });

  // Get duel state for participant (never leaks answer keys before completion)
  router.get('/duel/:duelId', readLimiter, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const actor = await resolveOptionalActor(req);
    const out = globalDuelService.getDuelStateForActor({
      duelId: req.params.duelId,
      actor: actor || { actorKey: '' },
    });
    res.status(out.ok ? 200 : out.statusCode || 400).json(out);
  });

  // Join an existing duel via secure challenge ID
  router.post('/duel/:duelId/join', writeLimiter, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const actor = await requireActor(req, res);
    if (!actor) return;
    const requestedName =
      typeof req.body?.displayName === 'string' ? req.body.displayName : actor.displayName;
    const safeActor = {
      ...actor,
      displayName: sanitizeDisplayHandle(requestedName, actor.displayName),
    };
    const out = globalDuelService.joinDuel({
      duelId: req.params.duelId,
      actor: safeActor,
      refCode: typeof req.body?.refCode === 'string' ? req.body.refCode : '',
    });
    if (out.ok && !out.alreadyJoined) {
      globalDuelRealtimeHub.broadcast(req.params.duelId, 'duel_updated', {
        reason: 'participant_joined',
      });
    }
    res.status(out.ok ? 200 : out.statusCode || 400).json(out);
  });

  // Submit a single answer (server-authoritative scoring + duplicate prevention)
  router.post('/duel/:duelId/answer', writeLimiter, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const actor = await requireActor(req, res);
    if (!actor) return;
    const out = globalDuelService.submitAnswer({
      duelId: req.params.duelId,
      actor,
      questionIndex: req.body?.questionIndex,
      selectedIndex: req.body?.selectedIndex,
      clientElapsedMs: req.body?.clientElapsedMs ?? null,
    });
    if (out.ok) {
      globalDuelRealtimeHub.broadcast(req.params.duelId, 'duel_updated', {
        reason: out.duelCompleted ? 'duel_completed' : 'progress_updated',
      });
    }
    res.status(out.ok ? 200 : out.statusCode || 400).json(out);
  });

  // Daily Drop — public read (with personal completion status if signed in or guest token)
  router.get('/daily-drop', readLimiter, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const actor = await resolveOptionalActor(req);
    const drop = globalDuelService.getDailyDrop(actor);
    const { _internal, ...safeDrop } = drop;
    res.json({ ok: true, dailyDrop: safeDrop });
  });

  // Daily Drop — submit answers & prevent duplicate reward claims
  router.post('/daily-drop/submit', writeLimiter, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const actor = await requireActor(req, res);
    if (!actor) return;
    const out = globalDuelService.submitDailyDrop({
      actor,
      quizAnswerIndex: req.body?.quizAnswerIndex,
      teaserAnswerIndex: req.body?.teaserAnswerIndex,
      miniActivityDone: Boolean(req.body?.miniActivityDone),
    });
    res.status(out.ok ? 200 : out.statusCode || 400).json(out);
  });

  // Student achievements, XP & recent activity
  router.get('/achievements/me', readLimiter, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const actor = await requireActor(req, res);
    if (!actor) return;
    res.json({
      ok: true,
      profile: globalDuelService.getProfileSnapshot(actor),
    });
  });

  // Public real growth summary (zero fake metrics or fake online counts)
  router.get('/growth/summary', readLimiter, (_req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=15');
    res.json({
      ok: true,
      summary: globalDuelService.getPublicGrowthSummary(),
    });
  });

  // Record real privacy-safe growth events (e.g., duel_invited, referral_converted)
  router.post('/growth/event', writeLimiter, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const actor = await resolveOptionalActor(req);
    const eventName = typeof req.body?.event === 'string' ? req.body.event.trim() : '';
    const refCode = typeof req.body?.refCode === 'string' ? req.body.refCode.trim() : '';
    if (refCode) {
      globalDuelService.recordReferral({
        refCode,
        actor,
        source: typeof req.body?.channel === 'string' ? req.body.channel : 'link',
        duelId: typeof req.body?.duelId === 'string' ? req.body.duelId : '',
      });
    } else if (eventName === 'duel_invited') {
      globalDuelService.recordAnalyticsEvent(
        'duel_invited',
        {
          classLevel: req.body?.classLevel || '',
          subject: req.body?.subject || '',
          channel: req.body?.channel || 'share',
        },
        actor,
      );
    }
    res.json({ ok: true });
  });

  // Safety & moderation content report endpoint
  router.post('/safety/report', reportLimiter, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const actor = await resolveOptionalActor(req);
    const out = globalDuelService.submitContentReport({
      actor,
      targetType: req.body?.targetType,
      targetId: req.body?.targetId,
      reason: req.body?.reason,
      details: req.body?.details,
    });
    res.status(out.ok ? 201 : out.statusCode || 400).json(out);
  });

  return router;
}
