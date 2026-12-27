import express from 'express';
import { DuplicateRequestGuard } from './contextOptimizer.js';
import { getAdminAuth } from './firebaseAdmin.js';
import { generateConanLearnLesson } from './conanLearnService.js';
import {
  analyzeUserVoiceSample,
  getLearnVoiceCapabilities,
  streamLearnSpeech,
  synthesizeLearnSpeech,
} from './conanLearnVoiceService.js';

const ALLOWED_MODES = new Set(['friend', 'topper', 'deep']);
const ALLOWED_LANGUAGES = new Set(['hinglish', 'english', 'hindi']);
const ALLOWED_VOICE_SOURCES = new Set(['owner_clone', 'my_match', 'studio_ai']);
const ALLOWED_PREBUILT_VOICES = new Set([
  'Puck',
  'Charon',
  'Kore',
  'Fenrir',
  'Zephyr',
  'Orus',
  'Aoede',
  'Sadachbia',
]);
const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/ogg',
  'audio/wav',
  'audio/x-wav',
  'audio/mpeg',
  'audio/mp3',
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
  'audio/aac',
]);
const MAX_AUDIO_BASE64_CHARS = 5_500_000; // ~4 MB decoded
const VOICE_RATE_MAX_PER_MIN = 24;
const voiceRateHits = new Map();
const ALLOWED_ACTIONS = new Set([
  'teach_selection',
  'follow_up',
  'explain_again',
  'make_simpler',
  'give_example',
  'show_diagram',
  'ask_question',
]);
const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_CLASSES = new Set([
  'Class 6',
  'Class 7',
  'Class 8',
  'Class 9',
  'Class 10',
  'Class 11',
  'Class 12',
  'Competitive Exams',
]);
const ALLOWED_BOARDS = new Set(['CBSE', 'ICSE', 'State Board', 'Competitive']);

const MAX_IMAGE_BASE64_CHARS = 4_800_000; // ~3.5 MB decoded
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_PER_MIN = 18;
const DAILY_GUEST_MAX = 5;
const DAILY_SIGNED_IN_MAX = 140;

const learnRateHits = new Map();
const learnDailyCounts = new Map();
const learnDupGuard = new DuplicateRequestGuard(2200, 35_000);

function getClientKey(req) {
  if (req.authUid) return `uid:${req.authUid}`;
  const ip = (req.ip || req.socket?.remoteAddress || 'anon').slice(0, 64);
  return `ip:${ip}`;
}

function getTodayUtcKey() {
  return new Date().toISOString().slice(0, 10);
}

async function optionalFirebaseAuth(req, _res, next) {
  const authHeader = req.get('authorization') || '';
  if (!authHeader.startsWith('Bearer ')) {
    req.authUid = null;
    next();
    return;
  }
  const token = authHeader.slice(7).trim();
  if (!token || token.length > 4096) {
    req.authUid = null;
    next();
    return;
  }
  try {
    const decoded = await getAdminAuth().verifyIdToken(token);
    req.authUid = decoded.uid || null;
  } catch {
    // CONAN LEARN is free for now; gracefully fall back to guest rate-limited tier if token expired
    req.authUid = null;
  }
  next();
}

function refundLearnDailyTurn(req) {
  const quota = req?.learnQuotaState;
  if (!quota || quota.refunded) return;
  quota.refunded = true;
  const rec = learnDailyCounts.get(quota.key);
  if (rec && rec.date === quota.today && rec.count > 0) {
    learnDailyCounts.set(quota.key, { date: quota.today, count: rec.count - 1 });
  }
}

function readLearnQuotaSnapshot(req) {
  const key = getClientKey(req);
  const today = getTodayUtcKey();
  const dailyRec = learnDailyCounts.get(key);
  const usedToday = dailyRec && dailyRec.date === today ? dailyRec.count : 0;
  const maxDaily = req.authUid ? DAILY_SIGNED_IN_MAX : DAILY_GUEST_MAX;
  return {
    isGuest: !req.authUid,
    dailyUsed: usedToday,
    dailyLimit: maxDaily,
    dailyRemaining: Math.max(0, maxDaily - usedToday),
  };
}

function learnRateLimiter(req, res, next) {
  const key = getClientKey(req);
  const now = Date.now();

  const recent = (learnRateHits.get(key) || []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (recent.length >= RATE_MAX_PER_MIN) {
    res.setHeader('Retry-After', '60');
    res.status(429).json({
      ok: false,
      code: 'RATE_LIMIT',
      error: 'You are sending CONAN LEARN requests too quickly. Please wait a minute and try again.',
    });
    return;
  }
  recent.push(now);
  learnRateHits.set(key, recent);

  const today = getTodayUtcKey();
  const dailyRec = learnDailyCounts.get(key);
  const usedToday = dailyRec && dailyRec.date === today ? dailyRec.count : 0;
  const maxDaily = req.authUid ? DAILY_SIGNED_IN_MAX : DAILY_GUEST_MAX;
  if (usedToday >= maxDaily) {
    res.status(429).json({
      ok: false,
      code: req.authUid ? 'LEARN_DAILY_LIMIT' : 'GUEST_LEARN_LIMIT',
      quota: {
        isGuest: !req.authUid,
        dailyUsed: usedToday,
        dailyLimit: maxDaily,
        dailyRemaining: 0,
      },
      error: req.authUid
        ? `You reached today’s CONAN LEARN fair-use limit (${maxDaily} lessons/day). Please resume tomorrow.`
        : `Guest mode includes ${DAILY_GUEST_MAX} CONAN LEARN lessons per day. Sign in free to unlock ${DAILY_SIGNED_IN_MAX} daily lessons.`,
    });
    return;
  }
  learnDailyCounts.set(key, { date: today, count: usedToday + 1 });
  req.learnQuotaState = { key, today, maxDaily, refunded: false };

  if (learnRateHits.size > 1200) {
    for (const [k, list] of learnRateHits.entries()) {
      if (list.every((ts) => now - ts >= RATE_WINDOW_MS)) {
        learnRateHits.delete(k);
      }
    }
  }
  next();
}

function classifyLearnError(err) {
  const msg = String(err?.message || err || '');
  const status = Number(err?.status || err?.code || 0);
  if (status === 429 || /RESOURCE_EXHAUSTED|quota|rate limit/i.test(msg)) {
    return {
      status: 429,
      reasonCode: 'QUOTA',
      error: 'CONAN LEARN AI quota is temporarily busy. Please wait a few seconds and tap Teach Me again.',
    };
  }
  if (/too long to respond|timeout|ETIMEDOUT|ABORT_ERR|TimeoutError/i.test(msg)) {
    return {
      status: 504,
      reasonCode: 'TIMEOUT',
      error: 'CONAN LEARN timed out analyzing that region. Try selecting a slightly tighter portion and retry.',
    };
  }
  if (status === 401 || status === 403 || /GEMINI_API_KEY|API_KEY_INVALID|PERMISSION_DENIED/i.test(msg)) {
    return {
      status: 503,
      reasonCode: 'AUTH',
      error: 'CONAN LEARN AI service is currently unavailable. Please try again shortly.',
    };
  }
  if (status === 404 || /NOT_FOUND|is not found/i.test(msg)) {
    return {
      status: 502,
      reasonCode: 'MODEL_NOT_FOUND',
      error: 'CONAN LEARN teaching model is temporarily unavailable. Please retry in a moment.',
    };
  }
  if (status === 400 || /INVALID_ARGUMENT/i.test(msg)) {
    return {
      status: 502,
      reasonCode: 'INVALID_ARG',
      error: 'CONAN LEARN could not process this selection format. Please try selecting a slightly different region.',
    };
  }
  if (/could not be parsed|JSON|Unexpected token/i.test(msg)) {
    return {
      status: 502,
      reasonCode: 'PARSE_ERROR',
      error: 'CONAN LEARN formatted an incomplete board response. Please tap Teach Me again.',
    };
  }
  if (status === 503 || /503|UNAVAILABLE|high demand|overloaded/i.test(msg)) {
    return {
      status: 503,
      reasonCode: 'HIGH_DEMAND',
      error: 'AI servers are briefly busy right now — tap Teach Me again in a few seconds.',
    };
  }
  if (/fetch failed|ENOTFOUND|ECONNREFUSED|ECONNRESET|network/i.test(msg)) {
    return {
      status: 502,
      reasonCode: 'NETWORK',
      error: 'CONAN LEARN could not reach the AI engine. Please retry in a moment.',
    };
  }
  return {
    status: 502,
    reasonCode: 'UPSTREAM',
    error: 'CONAN LEARN could not finish explaining this selection. Please retry in a moment.',
  };
}

export function createConanLearnRouter() {
  const router = express.Router();

  router.get('/conan/learn/quota', optionalFirebaseAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({
      ok: true,
      quota: readLearnQuotaSnapshot(req),
    });
  });

  router.post('/conan/learn/teach', optionalFirebaseAuth, learnRateLimiter, async (req, res) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {};

    const mode = ALLOWED_MODES.has(body.mode) ? body.mode : 'friend';
    const language = ALLOWED_LANGUAGES.has(body.language) ? body.language : 'hinglish';
    const action = ALLOWED_ACTIONS.has(body.action) ? body.action : 'teach_selection';
    const selectedClass = ALLOWED_CLASSES.has(body.selectedClass) ? body.selectedClass : 'Class 10';
    const board = ALLOWED_BOARDS.has(body.board) ? body.board : 'CBSE';

    const extractedText =
      typeof body.extractedText === 'string' ? body.extractedText.trim().slice(0, 4500) : '';
    const surroundingContext =
      typeof body.surroundingContext === 'string'
        ? body.surroundingContext.trim().slice(0, 3000)
        : '';
    const studentQuestion =
      typeof body.studentQuestion === 'string' ? body.studentQuestion.trim().slice(0, 1500) : '';
    const documentName =
      typeof body.documentName === 'string' ? body.documentName.trim().slice(0, 140) : '';
    const pageNumber = Number.isInteger(body.pageNumber) && body.pageNumber > 0 ? body.pageNumber : 1;
    const totalPages = Number.isInteger(body.totalPages) && body.totalPages > 0 ? body.totalPages : 1;

    let imageBase64 = '';
    let imageMimeType = '';
    if (body.selectionImage && typeof body.selectionImage === 'object') {
      const mime = String(body.selectionImage.mimeType || '').toLowerCase();
      const rawData =
        typeof body.selectionImage.data === 'string' ? body.selectionImage.data.trim() : '';
      if (rawData) {
        if (!ALLOWED_IMAGE_MIMES.has(mime)) {
          refundLearnDailyTurn(req);
          res.status(400).json({
            ok: false,
            error: 'Unsupported image format. Please use JPG, PNG, or WebP.',
          });
          return;
        }
        if (rawData.length > MAX_IMAGE_BASE64_CHARS) {
          refundLearnDailyTurn(req);
          res.status(413).json({
            ok: false,
            error: 'Selected image region is too large. Please crop a tighter region or zoom out slightly.',
          });
          return;
        }
        if (!/^[A-Za-z0-9+/=\s]+$/.test(rawData.slice(0, 256))) {
          refundLearnDailyTurn(req);
          res.status(400).json({
            ok: false,
            error: 'Invalid image payload. Please re-select the region and try again.',
          });
          return;
        }
        imageBase64 = rawData.replace(/\s+/g, '');
        imageMimeType = mime;
      }
    }

    const history = Array.isArray(body.history)
      ? body.history
          .slice(-8)
          .map((item) => ({
            role: item?.role === 'student' ? 'student' : 'conan',
            text: typeof item?.text === 'string' ? item.text.trim().slice(0, 1500) : '',
          }))
          .filter((item) => item.text.length > 0)
      : [];

    if (!imageBase64 && !extractedText && !studentQuestion && history.length === 0) {
      refundLearnDailyTurn(req);
      res.status(400).json({
        ok: false,
        error: 'Please upload a document, select a region, or ask a question first.',
      });
      return;
    }

    const guardPrompt = JSON.stringify({
      mode,
      language,
      action,
      studentQuestion,
      extractedText: extractedText.slice(0, 400),
      imgHead: imageBase64.slice(0, 160),
      imgLen: imageBase64.length,
    });

    const guardResult = learnDupGuard.acquire(
      getClientKey(req),
      guardPrompt,
      Boolean(imageBase64),
      action !== 'teach_selection',
    );
    if (!guardResult.allowed) {
      refundLearnDailyTurn(req);
      res.status(409).json({
        ok: false,
        error: guardResult.message || 'CONAN LEARN is already explaining this selection. Please wait a second.',
      });
      return;
    }

    let succeeded = false;
    try {
      const lesson = await generateConanLearnLesson({
        imageBase64,
        imageMimeType,
        extractedText,
        surroundingContext,
        documentName,
        pageNumber,
        totalPages,
        studentQuestion,
        mode,
        language,
        selectedClass,
        board,
        action,
        history,
      });
      succeeded = true;
      res.setHeader('Cache-Control', 'no-store');
      res.status(200).json({
        ...lesson,
        quota: readLearnQuotaSnapshot(req),
      });
    } catch (err) {
      refundLearnDailyTurn(req);
      const rawMsg = String(err?.message || err || '');
      const safeHint = rawMsg.replace(/AIza[0-9A-Za-z_-]+/g, '[REDACTED]').slice(0, 200);
      console.error('[CONAN LEARN ERROR]', safeHint);
      const mapped = classifyLearnError(err);
      res.status(mapped.status).json({
        ok: false,
        error: mapped.error,
        code: mapped.reasonCode,
        quota: readLearnQuotaSnapshot(req),
      });
    } finally {
      learnDupGuard.release(guardResult.lockKey, succeeded);
    }
  });

  function voiceRateLimiter(req, res, next) {
    const key = getClientKey(req);
    const now = Date.now();
    const recent = (voiceRateHits.get(key) || []).filter((ts) => now - ts < RATE_WINDOW_MS);
    if (recent.length >= VOICE_RATE_MAX_PER_MIN) {
      res.setHeader('Retry-After', '60');
      res.status(429).json({
        ok: false,
        error: 'Too many voice requests right now. Please wait a minute and try again.',
      });
      return;
    }
    recent.push(now);
    voiceRateHits.set(key, recent);
    if (voiceRateHits.size > 1200) {
      for (const [k, list] of voiceRateHits.entries()) {
        if (list.every((ts) => now - ts >= RATE_WINDOW_MS)) {
          voiceRateHits.delete(k);
        }
      }
    }
    next();
  }

  router.get('/conan/learn/voice-status', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({
      ok: true,
      ...getLearnVoiceCapabilities(),
    });
  });

  router.post('/conan/learn/voice-profile', optionalFirebaseAuth, voiceRateLimiter, async (req, res) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const rawMime = String(body.mimeType || '')
      .split(';')[0]
      .trim()
      .toLowerCase();
    const rawData = typeof body.audioBase64 === 'string' ? body.audioBase64.trim() : '';
    const label = typeof body.label === 'string' ? body.label.trim().slice(0, 36) : 'My Voice';

    if (!rawData) {
      res.status(400).json({
        ok: false,
        error: 'Please record or upload a short voice sample first.',
      });
      return;
    }
    if (!ALLOWED_AUDIO_MIMES.has(rawMime)) {
      res.status(400).json({
        ok: false,
        error: 'Unsupported audio format. Please record via mic or upload MP3, WAV, M4A, OGG, or WebM.',
      });
      return;
    }
    if (rawData.length > MAX_AUDIO_BASE64_CHARS) {
      res.status(413).json({
        ok: false,
        error: 'Voice sample is too large. Please keep your sample under 25 seconds (max 4 MB).',
      });
      return;
    }
    if (!/^[A-Za-z0-9+/=\s]+$/.test(rawData.slice(0, 256))) {
      res.status(400).json({
        ok: false,
        error: 'Invalid audio sample payload. Please record or upload again.',
      });
      return;
    }

    const normalizedMime =
      rawMime === 'audio/mp3'
        ? 'audio/mpeg'
        : rawMime === 'audio/x-wav'
          ? 'audio/wav'
          : rawMime === 'audio/m4a' || rawMime === 'audio/x-m4a'
            ? 'audio/mp4'
            : rawMime;

    try {
      const result = await analyzeUserVoiceSample({
        audioBase64: rawData.replace(/\s+/g, ''),
        audioMimeType: normalizedMime,
        label,
      });
      res.setHeader('Cache-Control', 'no-store');
      res.status(200).json(result);
    } catch (err) {
      const safeHint = String(err?.message || err || '')
        .replace(/AIza[0-9A-Za-z_-]+/g, '[REDACTED]')
        .slice(0, 200);
      console.error('[CONAN LEARN VOICE PROFILE ERROR]', safeHint);
      const mapped = classifyLearnError(err);
      res.status(mapped.status).json({
        ok: false,
        error: mapped.error,
        code: mapped.reasonCode,
      });
    }
  });

  router.post('/conan/learn/tts-stream', optionalFirebaseAuth, voiceRateLimiter, async (req, res) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const text = typeof body.text === 'string' ? body.text.trim().slice(0, 1800) : '';
    const language = ALLOWED_LANGUAGES.has(body.language) ? body.language : 'hinglish';
    const voiceName = ALLOWED_PREBUILT_VOICES.has(body.voiceName) ? body.voiceName : 'Charon';
    const liveVoiceId =
      typeof body.liveVoiceId === 'string' ? body.liveVoiceId.trim().slice(0, 64) : undefined;
    const stylePrompt =
      typeof body.stylePrompt === 'string' ? body.stylePrompt.trim().slice(0, 220) : '';

    if (!text) {
      res.status(400).json({ ok: false, error: 'Please provide text to speak.' });
      return;
    }

    const abortController = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) {
        abortController.abort();
      }
    });

    res.status(200);
    res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    if (typeof res.flushHeaders === 'function') res.flushHeaders();

    const writeEvent = (payload) => {
      if (res.writableEnded || res.destroyed) return;
      res.write(`${JSON.stringify(payload)}\n`);
    };

    try {
      const result = await streamLearnSpeech({
        text,
        language,
        voiceName,
        liveVoiceId,
        stylePrompt,
        signal: abortController.signal,
        onMeta: (meta) => writeEvent({ type: 'meta', ...meta }),
        onAudioChunk: (pcm) => writeEvent({ type: 'audio', pcm }),
        onTranscript: (delta) => writeEvent({ type: 'transcript', text: delta }),
      });
      if (!abortController.signal.aborted) {
        writeEvent({ type: 'done', bytes: result.bytes, sampleRate: result.sampleRate });
      }
      if (!res.writableEnded) res.end();
    } catch (err) {
      const safeHint = String(err?.message || err || '')
        .replace(/AIza[0-9A-Za-z_-]+/g, '[REDACTED]')
        .slice(0, 200);
      console.error('[CONAN LEARN TTS STREAM ERROR]', safeHint);
      const mapped = classifyLearnError(err);
      writeEvent({ type: 'error', error: mapped.error, code: mapped.reasonCode });
      if (!res.writableEnded) res.end();
    }
  });

  router.post('/conan/learn/tts', optionalFirebaseAuth, voiceRateLimiter, async (req, res) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const text = typeof body.text === 'string' ? body.text.trim().slice(0, 1800) : '';
    const language = ALLOWED_LANGUAGES.has(body.language) ? body.language : undefined;
    const voiceSource = ALLOWED_VOICE_SOURCES.has(body.voiceSource)
      ? body.voiceSource
      : 'studio_ai';
    const voiceName = ALLOWED_PREBUILT_VOICES.has(body.voiceName) ? body.voiceName : 'Charon';
    const voicePersonaId =
      typeof body.voicePersonaId === 'string'
        ? body.voicePersonaId.trim().slice(0, 40)
        : undefined;
    const stylePresetId =
      typeof body.stylePresetId === 'string'
        ? body.stylePresetId.trim().slice(0, 40)
        : undefined;
    const qualityMode =
      typeof body.qualityMode === 'string'
        ? body.qualityMode.trim().slice(0, 40)
        : undefined;
    const liveVoiceId =
      typeof body.liveVoiceId === 'string' ? body.liveVoiceId.trim().slice(0, 64) : undefined;
    const stylePrompt =
      typeof body.stylePrompt === 'string' ? body.stylePrompt.trim().slice(0, 220) : '';
    const elevenLabsVoiceId =
      typeof body.elevenLabsVoiceId === 'string'
        ? body.elevenLabsVoiceId.trim().slice(0, 64)
        : undefined;
    const fastMode = body.fastMode === true;

    if (!text) {
      res.status(400).json({
        ok: false,
        error: 'Please provide text to speak.',
      });
      return;
    }

    try {
      const audio = await synthesizeLearnSpeech({
        text,
        language,
        voiceSource,
        voiceName,
        voicePersonaId,
        stylePresetId,
        qualityMode,
        liveVoiceId,
        stylePrompt,
        elevenLabsVoiceId,
        fastMode,
      });
      res.setHeader('Cache-Control', 'no-store');
      res.status(200).json(audio);
    } catch (err) {
      const safeHint = String(err?.message || err || '')
        .replace(/AIza[0-9A-Za-z_-]+/g, '[REDACTED]')
        .slice(0, 200);
      console.error('[CONAN LEARN TTS ERROR]', safeHint);
      const mapped = classifyLearnError(err);
      res.status(mapped.status).json({
        ok: false,
        error: mapped.error,
        code: mapped.reasonCode,
      });
    }
  });

  return router;
}
