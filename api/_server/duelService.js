import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CURATED_GK_QUESTIONS,
  DAILY_DROP_FACTS,
  DAILY_DROP_MINI_ACTIVITIES,
  DAILY_DROP_TEASERS,
  DUEL_CLASSES,
  DUEL_CORRECT_POINTS,
  DUEL_DIFFICULTIES,
  DUEL_MAX_SCORE,
  DUEL_MAX_SPEED_BONUS,
  DUEL_QUESTION_COUNT,
  DUEL_TIME_PER_QUESTION_SEC,
  GENERAL_KNOWLEDGE_SUBJECT,
  getAllowedChaptersForClassSubject,
  getAllowedSubjectsForClass,
} from './duelCatalogData.js';
import { generateNcertQuizWithAi } from './quizAiService.js';
import { BUILTIN_QUIZ_CATALOG } from './quizCatalogData.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const STORE_PATH = path.resolve(__dirname, '.conan-duel-store.json');

const OPEN_DUEL_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours to join
const ACTIVE_RECONNECT_TTL_MS = 20 * 60 * 1000; // 20 min reconnect window after start
const MAX_STORED_DUELS = 2500;
const MAX_STORED_REPORTS = 500;
const MAX_STORED_EVENTS = 5000;

const ephemeralDuelSecret = crypto.randomBytes(32).toString('hex');

function getDuelSecret() {
  const configured = (
    process.env.CONAN_DUEL_SIGNING_SECRET ||
    process.env.CONAN_QUIZ_SIGNING_SECRET ||
    process.env.CONAN_HUB_SIGNING_SECRET ||
    ''
  ).trim();
  return configured.length >= 16 ? configured : ephemeralDuelSecret;
}

function hmacSign(value) {
  return crypto.createHmac('sha256', getDuelSecret()).update(value).digest('base64url');
}

function timingSafeEqualStr(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Returns YYYY-MM-DD in Asia/Kolkata (IST) for consistent daily drops & rewards.
 */
export function getIstDateKey(nowMs = Date.now()) {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(new Date(nowMs));
}

function getIstDayIndex(dateKey) {
  const [y, m, d] = String(dateKey).split('-').map((n) => Number(n) || 1);
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}

const BASIC_BLOCKLIST = [
  'fuck',
  'shit',
  'bitch',
  'bastard',
  'asshole',
  'dick',
  'pussy',
  'porn',
  'nude',
  'sex',
  'rape',
];

/**
 * Privacy-safe display handle sanitizer for minors (Classes 6–12).
 * Strips email addresses, phone numbers, URLs, control chars, and abusive words.
 */
export function sanitizeDisplayHandle(raw, fallback = 'Student') {
  if (typeof raw !== 'string') return fallback;
  let cleaned = raw
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '')
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/\bwww\.\S+/gi, '')
    .replace(/\+?\d[\d\s\-()]{6,}\d/g, '')
    .replace(/[^a-zA-Z0-9 _.-]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  const lower = cleaned.toLowerCase();
  for (const bad of BASIC_BLOCKLIST) {
    if (lower.includes(bad)) {
      return fallback;
    }
  }

  cleaned = cleaned.slice(0, 24).trim();
  if (cleaned.length < 2) return fallback;
  return cleaned;
}

function sanitizeText(raw, maxLen = 240) {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function sanitizeReferralCode(raw) {
  if (typeof raw !== 'string') return '';
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
  return cleaned.length >= 3 ? cleaned : '';
}

function isValidDuelId(id) {
  return typeof id === 'string' && /^duel_[A-Za-z0-9_-]{6,20}$/.test(id);
}

export function issueGuestSessionToken(rawHandle = 'Guest Player') {
  const guestId = `gst_${crypto.randomBytes(8).toString('base64url')}`;
  const displayName = sanitizeDisplayHandle(rawHandle, 'Guest Player');
  const expiresAtMs = Date.now() + 24 * 60 * 60 * 1000;
  const payloadB64 = Buffer.from(
    JSON.stringify({ gid: guestId, name: displayName, exp: expiresAtMs }),
    'utf8',
  ).toString('base64url');
  const sig = hmacSign(`guest:${payloadB64}`);
  return {
    guestId,
    displayName,
    expiresAtMs,
    token: `gt1.${payloadB64}.${sig}`,
  };
}

export function verifyGuestSessionToken(token) {
  if (typeof token !== 'string' || !token.startsWith('gt1.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, payloadB64, sig] = parts;
  const expected = hmacSign(`guest:${payloadB64}`);
  if (!timingSafeEqualStr(sig, expected)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (!parsed || typeof parsed.gid !== 'string' || typeof parsed.exp !== 'number') return null;
    if (Date.now() > parsed.exp) return null;
    return {
      actorKey: `guest:${parsed.gid}`,
      uid: '',
      guestId: parsed.gid,
      displayName: sanitizeDisplayHandle(parsed.name, 'Guest Player'),
      isGuest: true,
    };
  } catch {
    return null;
  }
}

export function signDuelResultReceipt(duel) {
  const summary = {
    duelId: duel.id,
    completedAtIso: duel.completedAtIso || new Date().toISOString(),
    winnerKey: duel.result?.winnerKey || null,
    isDraw: Boolean(duel.result?.isDraw),
    participants: (duel.participants || []).map((p) => ({
      role: p.role,
      displayName: p.displayName,
      score: p.score,
      correctCount: p.correctCount,
      totalTimeMs: p.totalTimeMs,
    })),
  };
  return `dr1.${hmacSign(JSON.stringify(summary))}`;
}

export const ACHIEVEMENT_DEFINITIONS = Object.freeze([
  {
    id: 'first_duel',
    title: 'First Duel',
    description: 'Complete your first CONAN DUEL challenge.',
    xpReward: 40,
    category: 'duel',
  },
  {
    id: 'first_victory',
    title: 'First Victory',
    description: 'Win a head-to-head CONAN DUEL match.',
    xpReward: 75,
    category: 'duel',
  },
  {
    id: 'five_duels',
    title: 'Five Duels Completed',
    description: 'Finish 5 full CONAN DUEL matches with friends.',
    xpReward: 120,
    category: 'duel',
  },
  {
    id: 'perfect_score',
    title: 'Perfect Score',
    description: 'Answer all 5 questions correctly in a single duel.',
    xpReward: 100,
    category: 'mastery',
  },
  {
    id: 'daily_drop_first',
    title: 'Daily Drop Completed',
    description: 'Complete today’s CONAN Daily Drop challenge.',
    xpReward: 30,
    category: 'daily',
  },
  {
    id: 'learning_milestone_3',
    title: 'Rising Scholar',
    description: 'Complete 3 Daily Drops or Duels combined.',
    xpReward: 60,
    category: 'milestone',
  },
  {
    id: 'learning_milestone_10',
    title: 'Study Universe Regular',
    description: 'Complete 10 Daily Drops or Duels combined.',
    xpReward: 150,
    category: 'milestone',
  },
]);

function shuffleArray(list) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(0, i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function isValidMcq(q) {
  if (!q || typeof q !== 'object') return false;
  if (typeof q.prompt !== 'string' || q.prompt.trim().length < 6) return false;
  if (!Array.isArray(q.options) || q.options.length !== 4) return false;
  const cleanedOpts = q.options.map((o) => String(o || '').trim().toLowerCase());
  if (cleanedOpts.some((o) => o.length === 0)) return false;
  if (new Set(cleanedOpts).size !== 4) return false;
  const idx = Number(q.correctIndex);
  if (!Number.isInteger(idx) || idx < 0 || idx > 3) return false;
  return true;
}

/**
 * Deterministic scoring helper exported for unit checks.
 * Correct = 100, Incorrect = 0, Speed bonus = 0..20 based on remaining time.
 */
export function calculateQuestionScore({
  isCorrect,
  elapsedMs,
  timeLimitSec = DUEL_TIME_PER_QUESTION_SEC,
}) {
  if (!isCorrect) {
    return { basePoints: 0, speedBonus: 0, totalPoints: 0 };
  }
  const limitMs = Math.max(5_000, timeLimitSec * 1000);
  const numericElapsed = Number(elapsedMs);
  const clampedElapsed = Math.max(
    0,
    Math.min(limitMs, Math.round(Number.isFinite(numericElapsed) ? numericElapsed : limitMs)),
  );
  const remainingRatio = (limitMs - clampedElapsed) / limitMs;
  const speedBonus = Math.max(
    0,
    Math.min(DUEL_MAX_SPEED_BONUS, Math.round(DUEL_MAX_SPEED_BONUS * remainingRatio)),
  );
  return {
    basePoints: DUEL_CORRECT_POINTS,
    speedBonus,
    totalPoints: DUEL_CORRECT_POINTS + speedBonus,
  };
}

/**
 * Deterministic winner resolver using exact tie-breakers:
 * 1) Higher total score
 * 2) More correct answers
 * 3) Lower total completion time (ms)
 * 4) Else draw
 */
export function determineDuelOutcome(participants) {
  if (!Array.isArray(participants) || participants.length < 2) {
    return {
      isDraw: false,
      winnerKey: null,
      winnerRole: null,
      winnerName: null,
      tieBreaker: 'awaiting_opponent',
    };
  }
  const [a, b] = participants;
  if (a.score !== b.score) {
    const winner = a.score > b.score ? a : b;
    return {
      isDraw: false,
      winnerKey: winner.actorKey,
      winnerRole: winner.role,
      winnerName: winner.displayName,
      tieBreaker: 'score',
    };
  }
  if (a.correctCount !== b.correctCount) {
    const winner = a.correctCount > b.correctCount ? a : b;
    return {
      isDraw: false,
      winnerKey: winner.actorKey,
      winnerRole: winner.role,
      winnerName: winner.displayName,
      tieBreaker: 'correct_answers',
    };
  }
  if (a.totalTimeMs !== b.totalTimeMs) {
    const winner = a.totalTimeMs < b.totalTimeMs ? a : b;
    return {
      isDraw: false,
      winnerKey: winner.actorKey,
      winnerRole: winner.role,
      winnerName: winner.displayName,
      tieBreaker: 'completion_time',
    };
  }
  return {
    isDraw: true,
    winnerKey: null,
    winnerRole: null,
    winnerName: null,
    tieBreaker: 'draw',
  };
}

function createEmptyStoreState() {
  return {
    version: 1,
    duels: {},
    profiles: {},
    dailyClaims: {},
    referrals: [],
    analyticsCounts: {
      duel_created: 0,
      duel_invited: 0,
      duel_joined: 0,
      duel_completed: 0,
      daily_drop_completed: 0,
      referral_converted: 0,
      returning_user: 0,
    },
    analyticsEvents: [],
    reports: [],
  };
}

export class DuelService {
  constructor(storePath = STORE_PATH) {
    this.storePath = storePath;
    this.state = this.loadState();
    this.flushTimer = null;
  }

  loadState() {
    try {
      if (this.storePath && fs.existsSync(this.storePath)) {
        const raw = fs.readFileSync(this.storePath, 'utf8');
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && parsed.duels) {
          return {
            ...createEmptyStoreState(),
            ...parsed,
            analyticsCounts: {
              ...createEmptyStoreState().analyticsCounts,
              ...(parsed.analyticsCounts || {}),
            },
          };
        }
      }
    } catch (err) {
      console.warn('[CONAN DUEL] Could not read persisted store, starting fresh:', err?.message);
    }
    return createEmptyStoreState();
  }

  persistSoon() {
    if (!this.storePath) return;
    if (this.flushTimer) return;
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      this.persistNow();
    }, 120);
    this.flushTimer.unref?.();
  }

  persistNow() {
    if (!this.storePath) return;
    try {
      // Bound store size before writing
      const duelIds = Object.keys(this.state.duels);
      if (duelIds.length > MAX_STORED_DUELS) {
        const sorted = duelIds.sort(
          (a, b) => (this.state.duels[a]?.createdAtMs || 0) - (this.state.duels[b]?.createdAtMs || 0),
        );
        const dropCount = duelIds.length - MAX_STORED_DUELS;
        for (let i = 0; i < dropCount; i += 1) {
          delete this.state.duels[sorted[i]];
        }
      }
      if (this.state.analyticsEvents.length > MAX_STORED_EVENTS) {
        this.state.analyticsEvents = this.state.analyticsEvents.slice(-MAX_STORED_EVENTS);
      }
      if (this.state.reports.length > MAX_STORED_REPORTS) {
        this.state.reports = this.state.reports.slice(-MAX_STORED_REPORTS);
      }
      const tmp = `${this.storePath}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.state), 'utf8');
      fs.renameSync(tmp, this.storePath);
    } catch (err) {
      console.warn('[CONAN DUEL] Failed to persist duel store:', err?.message);
    }
  }

  getOrCreateProfile(actor) {
    const key = actor.actorKey;
    if (!this.state.profiles[key]) {
      this.state.profiles[key] = {
        actorKey: key,
        isGuest: Boolean(actor.isGuest),
        displayName: sanitizeDisplayHandle(actor.displayName, actor.isGuest ? 'Guest Player' : 'Student'),
        classLevel: DUEL_CLASSES.includes(actor.classLevel) ? actor.classLevel : 'Class 10',
        xp: 0,
        duelsPlayed: 0,
        duelsWon: 0,
        duelsDrawn: 0,
        perfectDuels: 0,
        dailyDropsCompleted: 0,
        lastActiveDateKey: '',
        unlockedAchievements: [], // [{ id, unlockedAtIso, xpAwarded }]
        recentActivity: [], // [{ type, title, summary, atIso, refId }]
        referralCode: crypto.createHash('sha256').update(key).digest('base64url').slice(0, 8).toUpperCase(),
        updatedAtIso: new Date().toISOString(),
      };
    } else if (actor.displayName) {
      this.state.profiles[key].displayName = sanitizeDisplayHandle(
        actor.displayName,
        this.state.profiles[key].displayName,
      );
    }
    return this.state.profiles[key];
  }

  recordAnalyticsEvent(eventName, meta = {}, actor = null) {
    const allowed = new Set([
      'duel_created',
      'duel_invited',
      'duel_joined',
      'duel_completed',
      'daily_drop_completed',
      'referral_converted',
      'returning_user',
    ]);
    if (!allowed.has(eventName)) return;

    this.state.analyticsCounts[eventName] = (this.state.analyticsCounts[eventName] || 0) + 1;
    this.state.analyticsEvents.push({
      event: eventName,
      classLevel: DUEL_CLASSES.includes(meta.classLevel) ? meta.classLevel : '',
      subject: sanitizeText(meta.subject || '', 48),
      channel: sanitizeText(meta.channel || '', 24),
      dateKey: getIstDateKey(),
      isGuest: Boolean(actor?.isGuest),
      atIso: new Date().toISOString(),
    });

    if (actor) {
      const todayKey = getIstDateKey();
      const profile = this.getOrCreateProfile(actor);
      if (profile.lastActiveDateKey && profile.lastActiveDateKey !== todayKey) {
        this.state.analyticsCounts.returning_user = (this.state.analyticsCounts.returning_user || 0) + 1;
      }
      profile.lastActiveDateKey = todayKey;
    }
    this.persistSoon();
  }

  recordReferral({ refCode, actor, source = 'duel_link', duelId = '' }) {
    const cleanRef = sanitizeReferralCode(refCode);
    if (!cleanRef) return;
    const actorHash = crypto.createHash('sha256').update(actor?.actorKey || 'anon').digest('hex').slice(0, 12);
    const alreadyRecorded = this.state.referrals.some(
      (r) => r.refCode === cleanRef && r.actorHash === actorHash && r.duelId === duelId,
    );
    if (alreadyRecorded) return;
    this.state.referrals.push({
      refCode: cleanRef,
      actorHash,
      source: sanitizeText(source, 32),
      duelId: isValidDuelId(duelId) ? duelId : '',
      dateKey: getIstDateKey(),
      atIso: new Date().toISOString(),
    });
    if (this.state.referrals.length > 2000) {
      this.state.referrals = this.state.referrals.slice(-2000);
    }
    this.recordAnalyticsEvent('referral_converted', { channel: source }, actor);
    this.persistSoon();
  }

  awardAchievement(profile, achievementId, nowIso) {
    const def = ACHIEVEMENT_DEFINITIONS.find((a) => a.id === achievementId);
    if (!def) return null;
    if (profile.unlockedAchievements.some((a) => a.id === achievementId)) return null;
    const entry = {
      id: def.id,
      title: def.title,
      description: def.description,
      xpAwarded: def.xpReward,
      unlockedAtIso: nowIso,
    };
    profile.unlockedAchievements.push(entry);
    profile.xp += def.xpReward;
    return entry;
  }

  pushActivity(profile, item) {
    profile.recentActivity.unshift({
      type: sanitizeText(item.type, 24),
      title: sanitizeText(item.title, 80),
      summary: sanitizeText(item.summary, 140),
      refId: sanitizeText(item.refId || '', 64),
      atIso: item.atIso || new Date().toISOString(),
    });
    if (profile.recentActivity.length > 20) {
      profile.recentActivity = profile.recentActivity.slice(0, 20);
    }
  }

  getProfileSnapshot(actor) {
    const profile = this.getOrCreateProfile(actor);
    return {
      displayName: profile.displayName,
      classLevel: profile.classLevel,
      isGuest: profile.isGuest,
      xp: profile.xp,
      duelsPlayed: profile.duelsPlayed,
      duelsWon: profile.duelsWon,
      duelsDrawn: profile.duelsDrawn,
      perfectDuels: profile.perfectDuels,
      dailyDropsCompleted: profile.dailyDropsCompleted,
      referralCode: profile.referralCode,
      achievements: profile.unlockedAchievements,
      availableAchievements: ACHIEVEMENT_DEFINITIONS.map((def) => ({
        ...def,
        unlocked: profile.unlockedAchievements.some((a) => a.id === def.id),
      })),
      recentActivity: profile.recentActivity.slice(0, 8),
    };
  }

  async selectDuelQuestions({
    classLevel,
    subject,
    chapter,
    difficulty,
    allowAiFallback = false,
    authUid = '',
  }) {
    const cleanSubject = subject.trim().toLowerCase();
    const cleanChapter = (chapter || '').trim().toLowerCase();
    const pool = [];
    const seenPrompts = new Set();

    const pushUnique = (q, sourceLabel) => {
      if (!isValidMcq(q)) return;
      const normPrompt = q.prompt.trim().toLowerCase();
      if (seenPrompts.has(normPrompt)) return;
      seenPrompts.add(normPrompt);
      pool.push({
        id: q.id || `dq_${crypto.randomBytes(4).toString('hex')}`,
        prompt: sanitizeText(q.prompt, 420),
        options: q.options.map((o) => sanitizeText(String(o), 180)),
        correctIndex: Number(q.correctIndex),
        explanation: sanitizeText(
          q.explanation || 'Review the textbook definition for this concept.',
          480,
        ),
        source: sourceLabel,
      });
    };

    if (subject === GENERAL_KNOWLEDGE_SUBJECT) {
      const exact = CURATED_GK_QUESTIONS.filter(
        (q) =>
          q.classRange.includes(classLevel) &&
          q.difficulty === difficulty &&
          (!cleanChapter || q.topic.toLowerCase() === cleanChapter),
      );
      const classTopic = CURATED_GK_QUESTIONS.filter(
        (q) =>
          q.classRange.includes(classLevel) &&
          (!cleanChapter || q.topic.toLowerCase() === cleanChapter),
      );
      const classAll = CURATED_GK_QUESTIONS.filter((q) => q.classRange.includes(classLevel));
      for (const q of [...shuffleArray(exact), ...shuffleArray(classTopic), ...shuffleArray(classAll)]) {
        pushUnique(q, 'curated_gk');
      }
    } else {
      const matchesSubject = (quiz) =>
        quiz.status === 'published' &&
        quiz.classLevel === classLevel &&
        quiz.subject.toLowerCase() === cleanSubject;

      const tier1 = []; // exact chapter + difficulty
      const tier2 = []; // exact chapter
      const tier3 = []; // same class + subject + difficulty
      const tier4 = []; // same class + subject
      const tier5 = []; // same class any subject (only last resort)

      for (const quiz of BUILTIN_QUIZ_CATALOG) {
        if (quiz.status !== 'published') continue;
        if (matchesSubject(quiz)) {
          const chMatch =
            cleanChapter &&
            (quiz.chapter.toLowerCase().includes(cleanChapter) ||
              cleanChapter.includes(quiz.chapter.toLowerCase()));
          if (chMatch && quiz.difficulty === difficulty) tier1.push(...quiz.questions);
          else if (chMatch) tier2.push(...quiz.questions);
          else if (quiz.difficulty === difficulty) tier3.push(...quiz.questions);
          else tier4.push(...quiz.questions);
        } else if (quiz.classLevel === classLevel) {
          tier5.push(...quiz.questions);
        }
      }

      for (const group of [tier1, tier2, tier3, tier4]) {
        for (const q of shuffleArray(group)) {
          pushUnique(q, 'ncert_catalog');
        }
        if (pool.length >= DUEL_QUESTION_COUNT) break;
      }

      // Optional server-side Gemini fallback only if fewer than 5 catalog questions matched
      if (pool.length < DUEL_QUESTION_COUNT && allowAiFallback && authUid) {
        try {
          const aiRes = await generateNcertQuizWithAi({
            uid: authUid,
            classLevel,
            subject,
            chapter: chapter || 'Mixed Chapter Revision',
            difficulty,
            pattern: 'Conceptual',
            questionCount: DUEL_QUESTION_COUNT,
            isAdmin: false,
          });
          if (aiRes?.ok && Array.isArray(aiRes.draft?.questions)) {
            for (const q of aiRes.draft.questions) {
              pushUnique(q, 'ai_generated');
            }
          }
        } catch (err) {
          console.warn('[CONAN DUEL] AI fallback skipped:', err?.message);
        }
      }

      if (pool.length < DUEL_QUESTION_COUNT) {
        for (const q of shuffleArray(tier5)) {
          pushUnique(q, 'ncert_catalog');
          if (pool.length >= DUEL_QUESTION_COUNT) break;
        }
      }
      if (pool.length < DUEL_QUESTION_COUNT) {
        for (const q of shuffleArray(CURATED_GK_QUESTIONS.filter((g) => g.classRange.includes(classLevel)))) {
          pushUnique(q, 'curated_gk');
          if (pool.length >= DUEL_QUESTION_COUNT) break;
        }
      }
    }

    return pool.slice(0, DUEL_QUESTION_COUNT).map((q, idx) => ({
      ...q,
      id: `q${idx + 1}`,
      index: idx,
    }));
  }

  sanitizeParticipantForClient(p, revealBreakdown = false) {
    return {
      role: p.role,
      displayName: p.displayName,
      isGuest: Boolean(p.isGuest),
      status: p.status, // 'playing' | 'completed'
      answeredCount: p.answers.length,
      currentQuestionIndex: Math.min(DUEL_QUESTION_COUNT - 1, p.answers.length),
      score: revealBreakdown ? p.score : null,
      correctCount: revealBreakdown ? p.correctCount : null,
      totalTimeMs: revealBreakdown ? p.totalTimeMs : null,
      joinedAtIso: p.joinedAtIso,
      completedAtIso: p.completedAtIso || null,
    };
  }

  /**
   * Builds a strictly safe client view of a duel.
   * NEVER leaks correctIndex or explanation until the requesting participant completes the duel
   * (or the whole duel is completed).
   */
  serializeDuelForActor(duel, actorKey = '') {
    const me = duel.participants.find((p) => p.actorKey === actorKey) || null;
    const myDone = Boolean(me && me.status === 'completed');
    const duelDone = duel.status === 'completed';
    const revealAnswers = myDone || duelDone;
    const revealOpponentScore = duelDone;

    const nowMs = Date.now();
    const isExpired = duel.status !== 'completed' && nowMs > duel.expiresAtMs;
    const effectiveStatus = isExpired ? 'expired' : duel.status;

    const questions = duel.questions.map((q) => {
      const base = {
        id: q.id,
        index: q.index,
        prompt: q.prompt,
        options: [...q.options],
      };
      if (revealAnswers) {
        const myAns = me?.answers.find((a) => a.questionIndex === q.index) || null;
        return {
          ...base,
          correctIndex: q.correctIndex,
          explanation: q.explanation,
          mySelectedIndex: myAns ? myAns.selectedIndex : null,
          myIsCorrect: myAns ? myAns.isCorrect : false,
          myPoints: myAns ? myAns.totalPoints : 0,
          mySpeedBonus: myAns ? myAns.speedBonus : 0,
          myElapsedMs: myAns ? myAns.elapsedMs : 0,
        };
      }
      return base;
    });

    const participants = duel.participants.map((p) => {
      const isSelf = p.actorKey === actorKey;
      const revealStats = isSelf ? myDone : revealOpponentScore;
      return this.sanitizeParticipantForClient(p, revealStats);
    });

    return {
      id: duel.id,
      status: effectiveStatus, // 'waiting' | 'active' | 'completed' | 'expired'
      classLevel: duel.classLevel,
      subject: duel.subject,
      chapter: duel.chapter,
      difficulty: duel.difficulty,
      questionCount: duel.questions.length,
      timePerQuestionSec: duel.timePerQuestionSec,
      maxScore: DUEL_MAX_SCORE,
      createdByName: duel.createdByName,
      createdAtIso: duel.createdAtIso,
      expiresAtIso: duel.expiresAtIso,
      completedAtIso: duel.completedAtIso || null,
      participants,
      myRole: me?.role || null,
      myStatus: me?.status || null,
      myAnsweredCount: me?.answers.length || 0,
      myCurrentQuestionIndex: me ? me.answers.length : 0,
      myScore: myDone && me ? me.score : null,
      myCorrectCount: myDone && me ? me.correctCount : null,
      myTotalTimeMs: myDone && me ? me.totalTimeMs : null,
      myQuestionStartedAtMs: me?.currentQuestionStartedAtMs || null,
      result: duelDone
        ? {
            isDraw: Boolean(duel.result?.isDraw),
            winnerRole: duel.result?.winnerRole || null,
            winnerName: duel.result?.winnerName || null,
            tieBreaker: duel.result?.tieBreaker || 'score',
            didIWin: Boolean(duel.result?.winnerKey && duel.result.winnerKey === actorKey),
            receiptSignature: duel.resultSignature || '',
          }
        : null,
      // Only include questions if the actor is a participant (never leak to random previewers)
      questions: me ? questions : [],
      canJoin:
        !me &&
        duel.participants.length < 2 &&
        effectiveStatus !== 'expired' &&
        effectiveStatus !== 'completed',
      sourceNotice: duel.sourceNotice,
    };
  }

  getDuelPreview(duelId) {
    if (!isValidDuelId(duelId)) {
      return { ok: false, statusCode: 400, error: 'Invalid duel challenge link.' };
    }
    const duel = this.state.duels[duelId];
    if (!duel) {
      return { ok: false, statusCode: 404, error: 'This duel challenge could not be found.' };
    }
    const nowMs = Date.now();
    const isExpired = duel.status !== 'completed' && nowMs > duel.expiresAtMs;
    const effectiveStatus = isExpired ? 'expired' : duel.status;
    return {
      ok: true,
      preview: {
        id: duel.id,
        status: effectiveStatus,
        classLevel: duel.classLevel,
        subject: duel.subject,
        chapter: duel.chapter,
        difficulty: duel.difficulty,
        questionCount: duel.questions.length,
        timePerQuestionSec: duel.timePerQuestionSec,
        createdByName: duel.createdByName,
        participantCount: duel.participants.length,
        canJoin:
          duel.participants.length < 2 &&
          effectiveStatus !== 'expired' &&
          effectiveStatus !== 'completed',
        expiresAtIso: duel.expiresAtIso,
        createdAtIso: duel.createdAtIso,
        winnerName: effectiveStatus === 'completed' ? duel.result?.winnerName || null : null,
        isDraw: effectiveStatus === 'completed' ? Boolean(duel.result?.isDraw) : false,
      },
    };
  }

  async createDuel({ actor, classLevel, subject, chapter = '', difficulty = 'Medium', allowAiFallback = false }) {
    const cleanClass = DUEL_CLASSES.includes(classLevel) ? classLevel : '';
    if (!cleanClass) {
      return { ok: false, statusCode: 400, error: 'Please select a valid class (Class 6 to Class 12).' };
    }
    const allowedSubjects = getAllowedSubjectsForClass(cleanClass);
    const matchedSubject = allowedSubjects.find(
      (s) => s.toLowerCase() === String(subject || '').trim().toLowerCase(),
    );
    if (!matchedSubject) {
      return {
        ok: false,
        statusCode: 400,
        error: `Please select a valid subject for ${cleanClass}.`,
      };
    }
    const cleanDifficulty = DUEL_DIFFICULTIES.includes(difficulty) ? difficulty : 'Medium';
    const cleanChapter = sanitizeText(chapter, 100);

    const questions = await this.selectDuelQuestions({
      classLevel: cleanClass,
      subject: matchedSubject,
      chapter: cleanChapter,
      difficulty: cleanDifficulty,
      allowAiFallback,
      authUid: actor.uid || '',
    });

    if (questions.length < DUEL_QUESTION_COUNT) {
      return {
        ok: false,
        statusCode: 500,
        error: 'Could not prepare 5 verified questions for this topic. Please try another subject.',
      };
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const duelId = `duel_${crypto.randomBytes(6).toString('base64url')}`;
    const safeCreatorName = sanitizeDisplayHandle(actor.displayName, actor.isGuest ? 'Guest Player' : 'Student');
    const usesAi = questions.some((q) => q.source === 'ai_generated');
    const sourceNotice = usesAi
      ? 'Includes AI-assisted NCERT concept questions (verify key terms with your textbook).'
      : matchedSubject === GENERAL_KNOWLEDGE_SUBJECT
        ? 'Curated General Knowledge & Logic questions.'
        : 'NCERT-aligned curated practice questions.';

    const duel = {
      id: duelId,
      status: 'waiting',
      classLevel: cleanClass,
      subject: matchedSubject,
      chapter: cleanChapter || 'Mixed Chapters',
      difficulty: cleanDifficulty,
      timePerQuestionSec: DUEL_TIME_PER_QUESTION_SEC,
      questions,
      createdByKey: actor.actorKey,
      createdByName: safeCreatorName,
      createdAtMs: nowMs,
      createdAtIso: nowIso,
      expiresAtMs: nowMs + OPEN_DUEL_TTL_MS,
      expiresAtIso: new Date(nowMs + OPEN_DUEL_TTL_MS).toISOString(),
      completedAtIso: null,
      result: null,
      resultSignature: '',
      sourceNotice,
      participants: [
        {
          role: 'creator',
          actorKey: actor.actorKey,
          displayName: safeCreatorName,
          isGuest: Boolean(actor.isGuest),
          status: 'playing',
          answers: [],
          score: 0,
          correctCount: 0,
          totalTimeMs: 0,
          currentQuestionStartedAtMs: nowMs,
          joinedAtIso: nowIso,
          completedAtIso: null,
        },
      ],
    };

    this.state.duels[duelId] = duel;
    const profile = this.getOrCreateProfile(actor);
    profile.classLevel = cleanClass;
    this.recordAnalyticsEvent('duel_created', { classLevel: cleanClass, subject: matchedSubject }, actor);
    this.persistSoon();

    return {
      ok: true,
      duel: this.serializeDuelForActor(duel, actor.actorKey),
    };
  }

  joinDuel({ duelId, actor, refCode = '' }) {
    if (!isValidDuelId(duelId)) {
      return { ok: false, statusCode: 400, error: 'Invalid duel challenge link.' };
    }
    const duel = this.state.duels[duelId];
    if (!duel) {
      return { ok: false, statusCode: 404, error: 'This duel challenge does not exist.' };
    }
    const nowMs = Date.now();
    if (duel.status !== 'completed' && nowMs > duel.expiresAtMs) {
      duel.status = 'expired';
      this.persistSoon();
      return { ok: false, statusCode: 410, error: 'This duel challenge has expired.' };
    }

    const existing = duel.participants.find((p) => p.actorKey === actor.actorKey);
    if (existing) {
      return {
        ok: true,
        alreadyJoined: true,
        duel: this.serializeDuelForActor(duel, actor.actorKey),
      };
    }

    if (duel.status === 'completed') {
      return { ok: false, statusCode: 409, error: 'This duel has already been completed.' };
    }
    if (duel.participants.length >= 2) {
      return {
        ok: false,
        statusCode: 409,
        error: 'This duel already has both players.',
      };
    }

    const nowIso = new Date(nowMs).toISOString();
    const safeName = sanitizeDisplayHandle(actor.displayName, actor.isGuest ? 'Guest Player' : 'Challenger');
    duel.participants.push({
      role: 'challenger',
      actorKey: actor.actorKey,
      displayName: safeName,
      isGuest: Boolean(actor.isGuest),
      status: 'playing',
      answers: [],
      score: 0,
      correctCount: 0,
      totalTimeMs: 0,
      currentQuestionStartedAtMs: nowMs,
      joinedAtIso: nowIso,
      completedAtIso: null,
    });
    duel.status = 'active';
    duel.expiresAtMs = Math.max(duel.expiresAtMs, nowMs + ACTIVE_RECONNECT_TTL_MS);
    duel.expiresAtIso = new Date(duel.expiresAtMs).toISOString();

    this.recordAnalyticsEvent(
      'duel_joined',
      { classLevel: duel.classLevel, subject: duel.subject },
      actor,
    );
    if (refCode) {
      this.recordReferral({ refCode, actor, source: 'duel_invite', duelId });
    }
    this.persistSoon();

    return {
      ok: true,
      alreadyJoined: false,
      duel: this.serializeDuelForActor(duel, actor.actorKey),
    };
  }

  getDuelStateForActor({ duelId, actor }) {
    if (!isValidDuelId(duelId)) {
      return { ok: false, statusCode: 400, error: 'Invalid duel identifier.' };
    }
    const duel = this.state.duels[duelId];
    if (!duel) {
      return { ok: false, statusCode: 404, error: 'This duel challenge was not found.' };
    }
    const me = duel.participants.find((p) => p.actorKey === actor.actorKey);
    if (!me) {
      return {
        ok: true,
        duel: this.serializeDuelForActor(duel, ''),
      };
    }
    return {
      ok: true,
      duel: this.serializeDuelForActor(duel, actor.actorKey),
    };
  }

  submitAnswer({ duelId, actor, questionIndex, selectedIndex, clientElapsedMs = null }) {
    if (!isValidDuelId(duelId)) {
      return { ok: false, statusCode: 400, error: 'Invalid duel identifier.' };
    }
    const duel = this.state.duels[duelId];
    if (!duel) {
      return { ok: false, statusCode: 404, error: 'Duel not found.' };
    }
    const nowMs = Date.now();
    if (duel.status !== 'completed' && nowMs > duel.expiresAtMs) {
      duel.status = 'expired';
      this.persistSoon();
      return { ok: false, statusCode: 410, error: 'This duel challenge has expired.' };
    }

    const participant = duel.participants.find((p) => p.actorKey === actor.actorKey);
    if (!participant) {
      return { ok: false, statusCode: 403, error: 'Join this duel before submitting answers.' };
    }
    if (participant.status === 'completed') {
      return {
        ok: false,
        statusCode: 409,
        code: 'DUPLICATE_SUBMISSION',
        error: 'You have already finished this duel.',
      };
    }

    const qIdx = Number(questionIndex);
    if (!Number.isInteger(qIdx) || qIdx < 0 || qIdx >= duel.questions.length) {
      return { ok: false, statusCode: 400, error: 'Invalid question number.' };
    }
    if (participant.answers.some((a) => a.questionIndex === qIdx)) {
      return {
        ok: false,
        statusCode: 409,
        code: 'DUPLICATE_ANSWER',
        error: 'Answer for this question was already recorded.',
      };
    }
    if (qIdx !== participant.answers.length) {
      return {
        ok: false,
        statusCode: 409,
        code: 'OUT_OF_ORDER_ANSWER',
        error: 'Please answer the current question in sequence.',
      };
    }

    // Allow -1 strictly as a timeout skip (0 points)
    const choice = Number(selectedIndex);
    if (!Number.isInteger(choice) || choice < -1 || choice > 3) {
      return { ok: false, statusCode: 400, error: 'Please pick a valid answer option.' };
    }

    const question = duel.questions[qIdx];
    const limitMs = duel.timePerQuestionSec * 1000;
    const serverElapsedMs = Math.max(250, nowMs - (participant.currentQuestionStartedAtMs || nowMs));
    // Anti-cheat: never allow client to claim faster time than server observed minus tiny jitter
    const boundedClientElapsed =
      clientElapsedMs !== null && Number.isFinite(Number(clientElapsedMs))
        ? Math.max(0, Math.min(limitMs, Math.round(Number(clientElapsedMs))))
        : serverElapsedMs;
    const authoritativeElapsedMs = Math.min(
      limitMs,
      Math.max(serverElapsedMs - 1500, boundedClientElapsed),
    );
    const isTimeout = choice === -1;
    const isCorrect = !isTimeout && choice === question.correctIndex;
    const scored = calculateQuestionScore({
      isCorrect,
      elapsedMs: authoritativeElapsedMs,
      timeLimitSec: duel.timePerQuestionSec,
    });

    participant.answers.push({
      questionIndex: qIdx,
      selectedIndex: choice,
      isCorrect,
      elapsedMs: authoritativeElapsedMs,
      basePoints: scored.basePoints,
      speedBonus: scored.speedBonus,
      totalPoints: scored.totalPoints,
      submittedAtIso: new Date(nowMs).toISOString(),
    });
    participant.score += scored.totalPoints;
    if (isCorrect) participant.correctCount += 1;
    participant.totalTimeMs += authoritativeElapsedMs;
    participant.currentQuestionStartedAtMs = nowMs;

    const newlyUnlocked = [];
    let duelCompletedNow = false;

    if (participant.answers.length >= duel.questions.length) {
      participant.status = 'completed';
      participant.completedAtIso = new Date(nowMs).toISOString();

      const allDone =
        duel.participants.length === 2 &&
        duel.participants.every((p) => p.status === 'completed');

      if (allDone) {
        duel.status = 'completed';
        duel.completedAtIso = new Date(nowMs).toISOString();
        duel.result = determineDuelOutcome(duel.participants);
        duel.resultSignature = signDuelResultReceipt(duel);
        duelCompletedNow = true;

        // Credit legitimate XP & achievements for both participants once
        for (const p of duel.participants) {
          const prof = this.getOrCreateProfile({
            actorKey: p.actorKey,
            displayName: p.displayName,
            isGuest: p.isGuest,
          });
          prof.duelsPlayed += 1;
          if (p.correctCount === duel.questions.length) prof.perfectDuels += 1;
          const isWinner = Boolean(duel.result.winnerKey && duel.result.winnerKey === p.actorKey);
          if (isWinner) prof.duelsWon += 1;
          else if (duel.result.isDraw) prof.duelsDrawn += 1;

          // Honest activity XP
          const matchXp = isWinner ? 25 : duel.result.isDraw ? 15 : 10;
          prof.xp += matchXp;

          const unlockedForP = [];
          const maybeAward = (id) => {
            const u = this.awardAchievement(prof, id, duel.completedAtIso);
            if (u) unlockedForP.push(u);
          };
          if (prof.duelsPlayed >= 1) maybeAward('first_duel');
          if (prof.duelsWon >= 1) maybeAward('first_victory');
          if (prof.duelsPlayed >= 5) maybeAward('five_duels');
          if (p.correctCount === duel.questions.length) maybeAward('perfect_score');
          const totalActivities = prof.duelsPlayed + prof.dailyDropsCompleted;
          if (totalActivities >= 3) maybeAward('learning_milestone_3');
          if (totalActivities >= 10) maybeAward('learning_milestone_10');

          this.pushActivity(prof, {
            type: 'duel',
            title: `${duel.subject} Duel`,
            summary: isWinner
              ? `Won with ${p.score}/${DUEL_MAX_SCORE}`
              : duel.result.isDraw
                ? `Draw at ${p.score}/${DUEL_MAX_SCORE}`
                : `Finished with ${p.score}/${DUEL_MAX_SCORE}`,
            refId: duel.id,
            atIso: duel.completedAtIso,
          });

          if (p.actorKey === actor.actorKey) {
            newlyUnlocked.push(...unlockedForP);
          }
        }

        this.recordAnalyticsEvent(
          'duel_completed',
          { classLevel: duel.classLevel, subject: duel.subject },
          actor,
        );
      }
    }

    this.persistSoon();

    return {
      ok: true,
      accepted: true,
      questionIndex: qIdx,
      participantCompleted: participant.status === 'completed',
      duelCompleted: duelCompletedNow,
      newlyUnlockedAchievements: newlyUnlocked,
      duel: this.serializeDuelForActor(duel, actor.actorKey),
    };
  }

  getDailyDrop(actor = null, nowMs = Date.now()) {
    const dateKey = getIstDateKey(nowMs);
    const dayIdx = getIstDayIndex(dateKey);
    const fact = DAILY_DROP_FACTS[Math.abs(dayIdx) % DAILY_DROP_FACTS.length];
    const teaser = DAILY_DROP_TEASERS[Math.abs(dayIdx) % DAILY_DROP_TEASERS.length];
    const miniActivity =
      DAILY_DROP_MINI_ACTIVITIES[Math.abs(dayIdx) % DAILY_DROP_MINI_ACTIVITIES.length];

    // Pick a deterministic single NCERT question of the day
    const allQuestions = BUILTIN_QUIZ_CATALOG.filter((q) => q.status === 'published').flatMap(
      (quiz) =>
        quiz.questions
          .filter(isValidMcq)
          .map((q) => ({
            id: `${quiz.id}_${q.id || 'q'}`,
            classLevel: quiz.classLevel,
            subject: quiz.subject,
            chapter: quiz.chapter,
            prompt: q.prompt,
            options: [...q.options],
            correctIndex: q.correctIndex,
            explanation: q.explanation,
          })),
    );
    const chosenQuiz =
      allQuestions.length > 0
        ? allQuestions[Math.abs(dayIdx * 7 + 3) % allQuestions.length]
        : {
            ...CURATED_GK_QUESTIONS[Math.abs(dayIdx) % CURATED_GK_QUESTIONS.length],
            classLevel: 'Class 10',
            subject: GENERAL_KNOWLEDGE_SUBJECT,
            chapter: 'Science & Discovery',
          };

    const claimKey = actor ? `${actor.actorKey}::${dateKey}` : '';
    const existingClaim = claimKey ? this.state.dailyClaims[claimKey] : null;

    return {
      dateKey,
      quiz: {
        id: chosenQuiz.id,
        classLevel: chosenQuiz.classLevel,
        subject: chosenQuiz.subject,
        chapter: chosenQuiz.chapter,
        prompt: chosenQuiz.prompt,
        options: chosenQuiz.options,
        ...(existingClaim
          ? {
              correctIndex: chosenQuiz.correctIndex,
              explanation: chosenQuiz.explanation,
            }
          : {}),
      },
      teaser: {
        id: teaser.id,
        prompt: teaser.prompt,
        options: [...teaser.options],
        ...(existingClaim
          ? {
              correctIndex: teaser.correctIndex,
              explanation: teaser.explanation,
            }
          : {}),
      },
      fact,
      miniActivity,
      alreadyCompleted: Boolean(existingClaim),
      completedResult: existingClaim || null,
      _internal: {
        quizCorrectIndex: chosenQuiz.correctIndex,
        quizExplanation: chosenQuiz.explanation,
        teaserCorrectIndex: teaser.correctIndex,
        teaserExplanation: teaser.explanation,
      },
    };
  }

  submitDailyDrop({ actor, quizAnswerIndex, teaserAnswerIndex, miniActivityDone = false }) {
    const nowMs = Date.now();
    const drop = this.getDailyDrop(actor, nowMs);
    const claimKey = `${actor.actorKey}::${drop.dateKey}`;

    if (this.state.dailyClaims[claimKey]) {
      return {
        ok: false,
        statusCode: 409,
        code: 'ALREADY_COMPLETED',
        error: 'You have already claimed today’s Daily Drop reward. Come back tomorrow!',
        result: this.state.dailyClaims[claimKey],
      };
    }

    const qAns = Number(quizAnswerIndex);
    const tAns = Number(teaserAnswerIndex);
    if (!Number.isInteger(qAns) || qAns < 0 || qAns > 3) {
      return { ok: false, statusCode: 400, error: 'Please answer the Daily Quiz question.' };
    }
    if (!Number.isInteger(tAns) || tAns < 0 || tAns > 3) {
      return { ok: false, statusCode: 400, error: 'Please answer the Brain Teaser.' };
    }

    const quizCorrect = qAns === drop._internal.quizCorrectIndex;
    const teaserCorrect = tAns === drop._internal.teaserCorrectIndex;
    const xpEarned =
      15 + (quizCorrect ? 15 : 0) + (teaserCorrect ? 10 : 0) + (miniActivityDone ? 5 : 0);
    const nowIso = new Date(nowMs).toISOString();

    const record = {
      dateKey: drop.dateKey,
      quizSelectedIndex: qAns,
      quizCorrectIndex: drop._internal.quizCorrectIndex,
      quizCorrect,
      quizExplanation: drop._internal.quizExplanation,
      teaserSelectedIndex: tAns,
      teaserCorrectIndex: drop._internal.teaserCorrectIndex,
      teaserCorrect,
      teaserExplanation: drop._internal.teaserExplanation,
      miniActivityDone: Boolean(miniActivityDone),
      xpEarned,
      completedAtIso: nowIso,
    };

    this.state.dailyClaims[claimKey] = record;

    const profile = this.getOrCreateProfile(actor);
    profile.dailyDropsCompleted += 1;
    profile.xp += xpEarned;

    const newlyUnlocked = [];
    const u1 = this.awardAchievement(profile, 'daily_drop_first', nowIso);
    if (u1) newlyUnlocked.push(u1);
    const totalActivities = profile.duelsPlayed + profile.dailyDropsCompleted;
    if (totalActivities >= 3) {
      const u2 = this.awardAchievement(profile, 'learning_milestone_3', nowIso);
      if (u2) newlyUnlocked.push(u2);
    }
    if (totalActivities >= 10) {
      const u3 = this.awardAchievement(profile, 'learning_milestone_10', nowIso);
      if (u3) newlyUnlocked.push(u3);
    }

    this.pushActivity(profile, {
      type: 'daily_drop',
      title: `Daily Drop · ${drop.dateKey}`,
      summary: `${(quizCorrect ? 1 : 0) + (teaserCorrect ? 1 : 0)}/2 correct · +${xpEarned} XP`,
      refId: drop.dateKey,
      atIso: nowIso,
    });

    this.recordAnalyticsEvent('daily_drop_completed', { subject: drop.quiz.subject }, actor);
    this.persistSoon();

    return {
      ok: true,
      result: record,
      newlyUnlockedAchievements: newlyUnlocked,
      totalXp: profile.xp,
    };
  }

  submitContentReport({ actor, targetType, targetId, reason, details = '' }) {
    const allowedTypes = new Set(['duel', 'question', 'display_name', 'daily_drop', 'other']);
    const cleanType = allowedTypes.has(targetType) ? targetType : 'other';
    const cleanReason = sanitizeText(reason, 64);
    if (cleanReason.length < 3) {
      return { ok: false, statusCode: 400, error: 'Please select or enter a brief reason.' };
    }
    const report = {
      id: `rpt_${crypto.randomBytes(6).toString('hex')}`,
      targetType: cleanType,
      targetId: sanitizeText(targetId || '', 80),
      reason: cleanReason,
      details: sanitizeText(details, 320),
      reporterHash: crypto.createHash('sha256').update(actor?.actorKey || 'anon').digest('hex').slice(0, 12),
      createdAtIso: new Date().toISOString(),
    };
    this.state.reports.push(report);
    this.persistSoon();
    return {
      ok: true,
      reportId: report.id,
      message: 'Thanks for keeping CONAN AI safe. Our moderation team will review this report.',
    };
  }

  getPublicGrowthSummary() {
    const allDuels = Object.values(this.state.duels);
    const completedDuels = allDuels.filter((d) => d.status === 'completed');
    const recentHighlights = completedDuels
      .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0))
      .slice(0, 6)
      .map((d) => ({
        id: d.id,
        classLevel: d.classLevel,
        subject: d.subject,
        chapter: d.chapter,
        winnerName: d.result?.isDraw ? 'Draw Match' : d.result?.winnerName || 'Student',
        isDraw: Boolean(d.result?.isDraw),
        topScore: Math.max(...d.participants.map((p) => p.score || 0), 0),
        completedAtIso: d.completedAtIso || d.createdAtIso,
      }));

    return {
      totalDuelsCreated: this.state.analyticsCounts.duel_created || 0,
      totalDuelsCompleted: this.state.analyticsCounts.duel_completed || 0,
      totalDailyDropsCompleted: this.state.analyticsCounts.daily_drop_completed || 0,
      activeChallengeCount: allDuels.filter(
        (d) => (d.status === 'waiting' || d.status === 'active') && Date.now() <= d.expiresAtMs,
      ).length,
      recentHighlights,
    };
  }

  listMyDuels(actor) {
    return Object.values(this.state.duels)
      .filter((d) => d.participants.some((p) => p.actorKey === actor.actorKey))
      .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0))
      .slice(0, 12)
      .map((d) => {
        const me = d.participants.find((p) => p.actorKey === actor.actorKey);
        const nowMs = Date.now();
        const status = d.status !== 'completed' && nowMs > d.expiresAtMs ? 'expired' : d.status;
        return {
          id: d.id,
          status,
          classLevel: d.classLevel,
          subject: d.subject,
          chapter: d.chapter,
          difficulty: d.difficulty,
          participantCount: d.participants.length,
          myScore: me?.status === 'completed' ? me.score : null,
          myStatus: me?.status || 'playing',
          isWinner: Boolean(d.result?.winnerKey && d.result.winnerKey === actor.actorKey),
          isDraw: Boolean(d.result?.isDraw),
          createdAtIso: d.createdAtIso,
        };
      });
  }

  getCatalogMeta(classLevel) {
    const cleanClass = DUEL_CLASSES.includes(classLevel) ? classLevel : 'Class 10';
    return {
      classes: [...DUEL_CLASSES],
      difficulties: [...DUEL_DIFFICULTIES],
      questionCount: DUEL_QUESTION_COUNT,
      timePerQuestionSec: DUEL_TIME_PER_QUESTION_SEC,
      maxScore: DUEL_MAX_SCORE,
      subjects: getAllowedSubjectsForClass(cleanClass),
      chaptersBySubject: Object.fromEntries(
        getAllowedSubjectsForClass(cleanClass).map((s) => [
          s,
          getAllowedChaptersForClassSubject(cleanClass, s),
        ]),
      ),
    };
  }
}

export const globalDuelService = new DuelService();
