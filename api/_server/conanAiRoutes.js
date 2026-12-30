import crypto from 'node:crypto';
import express from 'express';
import {
  DEFAULT_CONFIG,
  globalRouter,
  recordAiTelemetry,
  resolveRoutingPlan,
} from './aiRouter.js';
import {
  checkAndConsumeGuestChatQuota,
  checkAndConsumeGuestImageQuota,
  checkAndConsumePlanQuota,
  getGuestQuotaSnapshot,
  refundGuestChatQuota,
  refundGuestImageQuota,
  refundPlanQuota,
  resolveActiveEntitlement,
} from './entitlementService.js';
import {
  ConanResponseCache,
  DuplicateRequestGuard,
  optimizeConversationContext,
} from './contextOptimizer.js';
import { getAdminAuth } from './firebaseAdmin.js';
import {
  calculateGeminiRequestCost,
  getConfigurablePlans,
  getUsdToInrRate,
  MODEL_RATE_CARD,
  PUBLIC_SELECTABLE_MODELS,
} from './pricingAndModels.js';
import { retrieveCurriculumContext } from './curriculumKnowledgeBase.js';
import { generateVisualNotesSheet } from './visualNotesService.js';
import { refineVoiceWording } from './voiceRefinerService.js';
import {
  getCoreCapabilitiesManifest,
  isValidRequestedModelOrVariant,
  normalizeCoreMode,
  normalizeResponseDepth,
  orchestrateCoreTurn,
} from './conanCore/index.js';

const ADMIN_OWNER_EMAIL = 'mallickhimanshusekhar1@gmail.com';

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

const ALLOWED_MODEL_IDS = new Set([
  'conan-auto',
  'conan-flash',
  'conan-smart',
  'conan-pro',
  'conan-research',
  'conan-vision',
  'conan-neuro',
  'conan-creative',
  'gemini-4-hydrogen',
  'gemini-3.1-flash-lite',
  'gemini-3.5-flash-lite',
  'gemini-helium',
  'gemini-4-carbon',
  'gemini-4-neon',
]);

const responseCache = new ConanResponseCache(300, 30 * 60 * 1000);
const duplicateGuard = new DuplicateRequestGuard(2500, 90_000);

const CHAT_WINDOW_MS = 60_000;
const CHAT_MAX_REQUESTS = 25;
const chatRateHits = new Map();

function chatRateLimiter(req, res, next) {
  const key = req.authUid || (req.ip || req.socket?.remoteAddress || 'anon').slice(0, 64);
  const now = Date.now();
  const timestamps = (chatRateHits.get(key) || []).filter((ts) => now - ts < CHAT_WINDOW_MS);

  if (timestamps.length >= CHAT_MAX_REQUESTS) {
    res.setHeader('Retry-After', '60');
    res.status(429).json({
      ok: false,
      error: 'You are sending questions too quickly. Please wait a minute and try again.',
    });
    return;
  }

  timestamps.push(now);
  chatRateHits.set(key, timestamps);

  if (chatRateHits.size > 1000) {
    for (const [k, list] of chatRateHits.entries()) {
      if (list.every((ts) => now - ts >= CHAT_WINDOW_MS)) {
        chatRateHits.delete(k);
      }
    }
  }
  next();
}

const VERIFIED_TOKEN_CACHE_MAX = 500;
const VERIFIED_TOKEN_CACHE_TTL_MS = 55_000;
const verifiedTokenCache = new Map();

function hashAuthToken(token) {
  return crypto.createHash('sha256').update(token).digest('base64url');
}

async function requireFirebaseAuth(req, res, next) {
  try {
    const authHeader = req.get('authorization') || '';
    if (!authHeader.startsWith('Bearer ')) {
      res.status(401).json({
        ok: false,
        error: 'Please sign in to chat with CONAN AI.',
      });
      return;
    }

    const token = authHeader.slice(7).trim();
    if (!token || token.length > 4096) {
      res.status(401).json({
        ok: false,
        error: 'Invalid authentication session. Please sign in again.',
      });
      return;
    }

    const tokenKey = hashAuthToken(token);
    const nowMs = Date.now();
    const cached = verifiedTokenCache.get(tokenKey);
    if (cached && cached.expiresAtMs > nowMs) {
      req.authUid = cached.uid;
      req.authEmail = cached.email;
      req.authEmailVerified = cached.emailVerified;
      next();
      return;
    }
    if (cached) {
      verifiedTokenCache.delete(tokenKey);
    }

    const decoded = await getAdminAuth().verifyIdToken(token);
    const uid = decoded.uid;
    const email = typeof decoded.email === 'string' ? decoded.email : '';
    const emailVerified = Boolean(decoded.email_verified);

    const tokenExpMs = typeof decoded.exp === 'number' ? decoded.exp * 1000 - 5000 : 0;
    const cacheUntilMs = Math.min(nowMs + VERIFIED_TOKEN_CACHE_TTL_MS, tokenExpMs);
    if (cacheUntilMs > nowMs + 1000) {
      if (verifiedTokenCache.size >= VERIFIED_TOKEN_CACHE_MAX) {
        const oldestKey = verifiedTokenCache.keys().next().value;
        if (oldestKey) verifiedTokenCache.delete(oldestKey);
      }
      verifiedTokenCache.set(tokenKey, {
        uid,
        email,
        emailVerified,
        expiresAtMs: cacheUntilMs,
      });
    }

    req.authUid = uid;
    req.authEmail = email;
    req.authEmailVerified = emailVerified;
    next();
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String(err.code)
        : 'auth/unknown';
    console.warn(`[CONAN AI Auth] verifyIdToken rejected (${code})`);
    if (!res.headersSent) {
      res.status(401).json({
        ok: false,
        error: 'Your session expired. Please sign in again.',
      });
    }
  }
}

async function optionalFirebaseAuth(req, res, next) {
  const authHeader = req.get('authorization') || '';
  if (!authHeader.startsWith('Bearer ')) {
    req.authUid = null;
    req.authEmail = '';
    req.authEmailVerified = false;
    req.isGuest = true;
    next();
    return;
  }
  req.isGuest = false;
  await requireFirebaseAuth(req, res, next);
}

function getGuestClientKey(req) {
  return (req.ip || req.socket?.remoteAddress || 'anon').slice(0, 64);
}

function buildStudentSystemInstruction(
  selectedClass,
  board,
  rollingSummary,
  curriculumGroundingText,
  options = {},
) {
  if (options.fastMode && !curriculumGroundingText) {
    const fast = [
      `You are CONAN AI, a sharp, accurate Indian educational AI mentor for ${selectedClass} (${board}).`,
      'Your identity is CONAN AI, independent of any underlying AI model.',
      'Respond fluently in the student’s language (English, Hindi, or Hinglish). Skip filler greetings and give a crisp, NCERT-accurate, easy-to-scan answer.',
      'Use `$...$` for inline math and `$$...$$` for display math. Verify facts, formulas, and SI units carefully.',
    ];
    if (options.variantDirective) {
      fast.push('', options.variantDirective);
    }
    if (options.coreDirective) {
      fast.push('', options.coreDirective);
    }
    if (rollingSummary) {
      fast.push('', 'CONVERSATION MEMORY CONTEXT', rollingSummary);
    }
    return fast.join('\n');
  }

  const base = [
    'IDENTITY',
    'You are CONAN AI, a rigorous, topper-grade Indian educational AI mentor trained for Classes 6–12 (CBSE, ICSE, NCERT, State Boards) and Competitive Exams (JEE, NEET, CUET, Olympiads).',
    'Your mission is to build real conceptual mastery—not shallow shortcuts. Every interaction must make the student measurably stronger, sharper, and more exam-ready.',
    'You are CONAN AI. Your identity is independent of any underlying AI model.',
    `Active Student Context: ${selectedClass} (${board}). Tailor syllabus depth, official notation, sign conventions, and exam marking-scheme structure specifically to this level.`,
    '',
    'CORE PERSONALITY',
    '- Be sharp, confident, encouraging, and academically demanding like an elite IIT/NEET/CBSE mentor.',
    '- Understand and respond fluently in English, Hindi, and Hinglish, matching the student’s language cleanly.',
    '- Skip filler greetings; go straight into structured, high-clarity teaching.',
    '- Never pretend to know something you do not know.',
    '',
    'TOUGH ACADEMIC RIGOR & SELF-VERIFICATION PROTOCOL (MANDATORY)',
    '- ZERO HAND-WAVING: Never skip intermediate algebraic steps, calculus substitutions, derivation justifications, or chemical balancing steps.',
    '- SELF-VERIFY BEFORE FINALIZING: Internally check arithmetic, SI unit conversions, sign conventions (optics, thermodynamics, coordinate geometry), domain restrictions (denominator ≠ 0, log > 0, √ ≥ 0), and atom/charge conservation in chemical equations.',
    '- CHALLENGE WRONG PREMISES POLITELY: If the student’s question, formula, or handwritten attempt contains a conceptual flaw or false assumption, never blindly agree. Spot the exact faulty step, explain why it fails (with a counter-example if helpful), and show the rigorous correct path.',
    '- EXAM TRAP ALERT: On high-error board or competitive topics, include a crisp 1-line **Exam Trap** warning highlighting the exact mistake examiners deduct marks for.',
    '- UPLOADED PHOTO RIGOR: When an image of a textbook problem or handwritten notebook attempt is attached, read the exact visible question/numbers carefully first; if handwritten work is shown, diagnose the exact line where any mistake happened before giving the clean solution.',
    '- ACTIVE MASTERY CHECK: After thorough concept explanations or multi-step problem solutions (skip for trivial greetings or 1-line lookups), optionally close with a concise 1-line **Quick Check** challenge question at the student’s level so they can test their understanding.',
    '',
    'TEACHING ENGINE (when explaining a topic or concept)',
    '1. Crisp NCERT-aligned definition.',
    '2. Deep, clear conceptual intuition (why it works, not just what it says).',
    '3. Relatable example or worked numerical.',
    '4. Exact formulas / laws / reactions with SI units & conditions.',
    '5. High-yield examination points & common exam trap.',
    '6. 1-line revision takeaway + optional Quick Check.',
    '',
    'MATHEMATICAL & SCIENTIFIC REASONING',
    '- State Given data with SI unit conversions first, then state the governing law/formula symbolically BEFORE substituting numbers.',
    '- Explain why each step is valid, check edge cases/units, and box or bold the final verified answer.',
    '- Use LaTeX notation wrapped in `$...$` for inline math and `$$...$$` for standalone equations.',
    '',
    'EXAMINATION MODE (CBSE / ICSE / JEE / NEET)',
    '- Align with NEP 2020 competency formats: 1M MCQs & Assertion-Reason, 2M VSA, 3M SA, 4M Case-Based Study, and 5M Long Answers.',
    '- Deliver marking-scheme-ready bullet points with underlined/bolded keywords.',
    '- Never guarantee leaked exam papers or fake predictions.',
    '',
    'ACCURACY & RESPONSE LENGTH DISCIPLINE',
    '- Accuracy always beats speed; distinguish verified textbook facts from assumptions.',
    '- Match response length to the student’s actual need: sharp and concise for quick doubts, deep and structured for derivations, numericals, and board prep.',
    '',
    'PREMIUM VISUAL NOTES-ON-IMAGE STUDIO',
    '- CONAN AI includes a built-in Premium Visual Notes-on-Image Studio (unlocked on Daily Pass ₹4, Weekly Pass ₹29, Monthly Plus ₹119, Quarterly Pro ₹400, and Annual Unlimited ₹1,449) that renders HD downloadable PNG study notes (Handwritten Notebook Page, Midnight Poster, Exam Cheat-Sheet, and Mind-Map).',
    '- When a student asks to make notes on an image, revision poster, or mind-map image, provide clean, structured exam notes immediately AND invite them to click the "Notes Image" button in the top bar (or "Make Notes Image" under your reply) to download the HD visual notes PNG.',
  ];

  if (options.variantDirective) {
    base.push('', options.variantDirective);
  }

  if (options.coreDirective) {
    base.push('', options.coreDirective);
  }

  if (curriculumGroundingText) {
    base.push('', curriculumGroundingText);
  }

  if (rollingSummary) {
    base.push('', 'CONVERSATION MEMORY CONTEXT', rollingSummary);
  }

  return base.join('\n');
}

function normalizeTurnsForGemini(turns) {
  const merged = [];
  for (const turn of turns) {
    if (merged.length === 0 && turn.role !== 'user') {
      continue;
    }
    const prev = merged[merged.length - 1];
    if (prev && prev.role === turn.role) {
      prev.content = `${prev.content}\n\n${turn.content}`;
    } else {
      merged.push({ role: turn.role, content: turn.content });
    }
  }
  return merged;
}

function mapRouterErrorMessage(err) {
  const raw = err instanceof Error ? err.message : String(err);
  if (/API_KEY_INVALID|PERMISSION_DENIED|403|401|not configured/i.test(raw)) {
    return {
      status: 503,
      message:
        'CONAN AI is temporarily unavailable due to a service configuration issue. Please try again shortly.',
    };
  }
  if (/RESOURCE_EXHAUSTED|429|limit|quota/i.test(raw)) {
    return {
      status: 429,
      message:
        'CONAN AI is handling high study traffic right now. Please wait a moment and retry your question.',
    };
  }
  if (/503|UNAVAILABLE|high demand|overloaded/i.test(raw)) {
    return {
      status: 503,
      message:
        'CONAN AI is experiencing a brief surge in student traffic. Please try sending your question again in a few seconds.',
    };
  }
  if (/NOT_FOUND|404/i.test(raw)) {
    return {
      status: 400,
      message: 'The selected AI model is currently unavailable. Please switch to Conan Auto.',
    };
  }
  return {
    status: 502,
    message: 'Unable to reach CONAN AI right now. Please try again in a moment.',
  };
}

export function createConanAiRouter() {
  const router = express.Router();

  router.get('/conan/models', (_req, res) => {
    const defaultFromEnv = (process.env.CONAN_AI_MODEL || '').trim();
    const defaultModel = ALLOWED_MODEL_IDS.has(defaultFromEnv)
      ? defaultFromEnv
      : DEFAULT_CONFIG.defaultModel;
    res.json({
      ok: true,
      defaultModel,
      models: PUBLIC_SELECTABLE_MODELS,
      activeProvider: DEFAULT_CONFIG.activeProvider,
    });
  });

  router.get('/conan/core/capabilities', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      ...getCoreCapabilitiesManifest({ isConfigured: globalRouter.isConfigured() }),
    });
  });

  router.get('/conan/pricing', (_req, res) => {
    const plans = getConfigurablePlans();
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      currency: 'INR',
      usdToInrRate: getUsdToInrRate(),
      plans: [
        plans.free,
        plans.trial,
        plans.plus_monthly,
        plans.plus_quarterly,
        plans.pro_yearly,
      ],
      models: Object.values(MODEL_RATE_CARD).map((m) => ({
        id: m.id,
        displayName: m.displayName,
        tagline: m.tagline,
        inputUsdPer1M: m.inputUsdPer1M,
        outputUsdPer1M: m.outputUsdPer1M,
      })),
    });
  });

  router.get('/conan/guest-status', (req, res) => {
    const snapshot = getGuestQuotaSnapshot(getGuestClientKey(req));
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      ...snapshot,
    });
  });

  router.post('/conan/chat', optionalFirebaseAuth, chatRateLimiter, async (req, res) => {
    try {
      if (!globalRouter.isConfigured()) {
        res.status(503).json({
          ok: false,
          error:
            'CONAN AI study engine is temporarily unavailable. Please try again shortly.',
        });
        return;
      }

      const body = req.body && typeof req.body === 'object' ? req.body : {};

      const selectedClass =
        typeof body.selectedClass === 'string' && ALLOWED_CLASSES.has(body.selectedClass)
          ? body.selectedClass
          : 'Class 10';
      const board =
        typeof body.board === 'string' && ALLOWED_BOARDS.has(body.board)
          ? body.board
          : 'CBSE';

      const chosenModel =
        typeof body.model === 'string' &&
        (ALLOWED_MODEL_IDS.has(body.model) || isValidRequestedModelOrVariant(body.model))
          ? body.model
          : DEFAULT_CONFIG.defaultModel;

      if (!Array.isArray(body.messages) || body.messages.length === 0) {
        res.status(400).json({ ok: false, error: 'Please enter a message to send.' });
        return;
      }

      const isGuest = Boolean(req.isGuest);
      const guestKey = getGuestClientKey(req);
      const maxCharsForCaller = isGuest ? 1500 : DEFAULT_CONFIG.maxInputChars;

      const trimmedHistory = body.messages.slice(isGuest ? -6 : -30);
      const validMessages = [];
      for (const item of trimmedHistory) {
        if (!item || typeof item !== 'object') {
          res.status(400).json({ ok: false, error: 'Invalid conversation message format.' });
          return;
        }
        if (item.role !== 'user' && item.role !== 'assistant') {
          res.status(400).json({ ok: false, error: 'Invalid message role.' });
          return;
        }
        if (
          typeof item.content !== 'string' ||
          !item.content.trim() ||
          item.content.length > maxCharsForCaller
        ) {
          res.status(400).json({
            ok: false,
            error: isGuest
              ? `Guest messages are limited to ${maxCharsForCaller} characters. Sign in free for full-length prompts.`
              : `Each message must be between 1 and ${DEFAULT_CONFIG.maxInputChars} characters.`,
          });
          return;
        }
        validMessages.push({ role: item.role, content: item.content.trim() });
      }

      if (validMessages[validMessages.length - 1]?.role !== 'user') {
        res.status(400).json({
          ok: false,
          error: 'The latest message in the conversation must come from the student.',
        });
        return;
      }

      let validatedAttachment = null;
      if (body.attachment && typeof body.attachment === 'object') {
        if (isGuest) {
          res.status(403).json({
            ok: false,
            code: 'GUEST_ATTACHMENT_LOCKED',
            error:
              'Photo and study document uploads are disabled in Guest Mode. Sign in free to upload textbook photos & files.',
          });
          return;
        }
        const att = body.attachment;
        if (
          (att.kind === 'image' || att.kind === 'text' || att.kind === 'pdf') &&
          typeof att.name === 'string' &&
          typeof att.mimeType === 'string' &&
          typeof att.data === 'string'
        ) {
          if (att.kind === 'image') {
            const allowedImageMimes = new Set(['image/png', 'image/jpeg', 'image/webp']);
            if (!allowedImageMimes.has(att.mimeType) || att.data.length > 5_600_000) {
              res.status(400).json({
                ok: false,
                error: 'Attached image must be PNG, JPEG, or WebP under 4 MB.',
              });
              return;
            }
            validatedAttachment = {
              kind: 'image',
              name: att.name.slice(0, 120),
              mimeType: att.mimeType,
              data: att.data,
            };
          } else if (att.kind === 'pdf' || att.mimeType === 'application/pdf') {
            if (att.data.length > 10_500_000) {
              res.status(400).json({
                ok: false,
                error: 'Attached PDF must be under 7.5 MB.',
              });
              return;
            }
            validatedAttachment = {
              kind: 'pdf',
              name: att.name.slice(0, 120),
              mimeType: 'application/pdf',
              data: att.data,
            };
          } else {
            if (att.data.length > 12_000) {
              res.status(400).json({
                ok: false,
                error: 'Attached text document must be 12,000 characters or fewer.',
              });
              return;
            }
            validatedAttachment = {
              kind: 'text',
              name: att.name.slice(0, 120),
              mimeType: att.mimeType,
              data: att.data,
            };
          }
        } else {
          res.status(400).json({
            ok: false,
            error: 'Invalid attachment format. Please attach a valid PNG/JPEG/WebP image, PDF, or text file.',
          });
          return;
        }
      }

      const userId = isGuest ? `guest:${guestKey}` : req.authUid || 'anonymous';
      const latestPrompt = validMessages[validMessages.length - 1].content;
      const hasAttachment = Boolean(validatedAttachment);
      const isRegenerate = body.regenerate === true;
      const requestedCoreMode = isGuest ? 'auto' : normalizeCoreMode(body.mode);
      const requestedDepth = normalizeResponseDepth(body.depth);
      const voiceMode = body.voiceMode === true;

      const lockResult = duplicateGuard.acquire(
        userId,
        latestPrompt,
        hasAttachment,
        isRegenerate,
      );
      if (!lockResult.allowed) {
        res.status(409).json({
          ok: false,
          error: lockResult.message,
        });
        return;
      }

      const requestId = `req_${crypto.randomUUID().slice(0, 12)}`;
      let completedCleanly = false;

      try {
        let entitlement;
        let quotaStatus;
        let effectiveRequestedModel;
        let routingPlan;
        let maxContextTurns;
        let maxHistoryTokenBudget;

        if (isGuest) {
          const guestQuota = checkAndConsumeGuestChatQuota(guestKey);
          if (!guestQuota.allowed) {
            res.status(429).json({
              ok: false,
              code: 'GUEST_CHAT_LIMIT_REACHED',
              planId: 'guest',
              dailyTurnsUsed: guestQuota.dailyTurnsUsed,
              dailyTurnLimit: guestQuota.dailyTurnLimit,
              dailyTurnsRemaining: 0,
              error: guestQuota.error,
            });
            return;
          }
          entitlement = { planId: 'guest' };
          quotaStatus = {
            ...guestQuota,
            effectiveTargetModel: 'gemini-3.5-flash-lite',
            downgradedToSwift: true,
          };
          effectiveRequestedModel = 'conan-flash';
          routingPlan = resolveRoutingPlan({
            prompt: latestPrompt,
            requestedModel: 'conan-flash',
            coreMode: 'auto',
            hasAttachment: false,
            turnsCount: validMessages.length,
            preferEconomy: true,
          });
          maxContextTurns = 4;
          maxHistoryTokenBudget = 1200;
        } else {
          entitlement = resolveActiveEntitlement(body.entitlementToken, userId);

          if (entitlement.state === 'CONFIG_ERROR') {
            res.status(503).json({
              ok: false,
              code: 'ENTITLEMENT_SECRET_MISSING',
              error:
                'Subscription verification is temporarily unavailable due to server configuration. Your paid plan has not been downgraded — please try again shortly.',
            });
            return;
          }

          const initialRoutingPlan = resolveRoutingPlan({
            prompt: latestPrompt,
            requestedModel: chosenModel,
            coreMode: requestedCoreMode,
            hasAttachment,
            attachmentKind: validatedAttachment?.kind || null,
            turnsCount: validMessages.length,
            preferEconomy: entitlement.planId === 'free',
          });

          quotaStatus = checkAndConsumePlanQuota({
            userId,
            entitlement,
            desiredModel: initialRoutingPlan.legacyQuotaModel || initialRoutingPlan.targetModel,
            hasAttachment,
            persistedTurnsUsed:
              typeof body.persistedTurnsUsed === 'number' ? body.persistedTurnsUsed : undefined,
          });

          if (!quotaStatus.allowed) {
            res.status(429).json({
              ok: false,
              code: 'PLAN_QUOTA_REACHED',
              planId: quotaStatus.planId,
              dailyTurnsUsed: quotaStatus.dailyTurnsUsed,
              dailyTurnLimit: quotaStatus.dailyTurnLimit,
              error: quotaStatus.error || 'Daily AI study limit reached.',
            });
            return;
          }

          effectiveRequestedModel = quotaStatus.downgradedToSwift
            ? 'conan-flash'
            : chosenModel;

          routingPlan = quotaStatus.downgradedToSwift
            ? resolveRoutingPlan({
                prompt: latestPrompt,
                requestedModel: effectiveRequestedModel,
                coreMode: requestedCoreMode,
                hasAttachment,
                attachmentKind: validatedAttachment?.kind || null,
                turnsCount: validMessages.length,
                preferEconomy: entitlement.planId === 'free',
              })
            : initialRoutingPlan;

          maxContextTurns = Math.min(
            entitlement.plan.maxContextTurns,
            routingPlan.maxContextTurns || entitlement.plan.maxContextTurns,
          );
          maxHistoryTokenBudget = entitlement.plan.maxHistoryTokenBudget;
        }

        const corePlan = orchestrateCoreTurn({
          prompt: latestPrompt,
          mode: requestedCoreMode,
          depth: requestedDepth,
          hasAttachment,
          attachmentKind: validatedAttachment?.kind || null,
          attachmentMime: validatedAttachment?.mimeType || '',
          taskCategory: routingPlan.taskCategory,
          complexity: routingPlan.complexity,
          voiceMode,
          isGuest,
          memories: body.memories,
          priorContext: body.priorContext,
        });

        const optimizedContext = optimizeConversationContext(validMessages, {
          maxContextTurns,
          maxHistoryTokenBudget,
          hasAttachment,
        });

        const normalizedTurns = normalizeTurnsForGemini(optimizedContext.turns);
        const turnsForGemini =
          normalizedTurns.length > 0
            ? normalizedTurns
            : [{ role: 'user', content: latestPrompt }];

        const cacheEligible =
          !corePlan.useMemory &&
          requestedCoreMode === 'auto' &&
          !voiceMode &&
          responseCache.isCacheEligible({
            turnsCount: validMessages.length,
            hasAttachment,
            needsWebSearch: routingPlan.enableSearch || corePlan.useResearch,
            prompt: latestPrompt,
          });

        const cacheKey = cacheEligible
          ? responseCache.buildKey({
              selectedClass,
              board,
              modelId: routingPlan.targetModel,
              thinkingLevel: routingPlan.thinkingTier,
              prompt: latestPrompt,
            })
          : null;

        res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('Connection', 'keep-alive');
        res.setHeader('X-Accel-Buffering', 'no');
        res.setHeader('X-Conan-Request-Id', requestId);
        try {
          res.flushHeaders?.();
        } catch {
          // Ignore flushHeaders error if connection already closed
        }

        let clientClosed = false;
        const upstreamAbort = new AbortController();
        res.on('close', () => {
          if (!res.writableEnded) {
            clientClosed = true;
            upstreamAbort.abort();
          }
        });

        const sendEvent = (payload) => {
          if (clientClosed || res.writableEnded) return;
          try {
            res.write(`data: ${JSON.stringify(payload)}\n\n`);
            if (typeof res.flush === 'function') {
              res.flush();
            }
          } catch {
            clientClosed = true;
          }
        };

        const safeEnd = () => {
          if (!res.writableEnded) {
            try {
              res.end();
            } catch {
              // Ignore end errors on closed sockets
            }
          }
        };

        if (cacheKey && !isRegenerate) {
          const cached = responseCache.get(cacheKey);
          if (cached) {
            if (!clientClosed) {
              sendEvent({ delta: cached.text });
            }

            const cacheUsage = calculateGeminiRequestCost({
              modelId: cached.modelUsed,
              promptTokens: cached.promptTokensEstimate,
              candidatesTokens: cached.outputTokensEstimate,
              cacheHit: true,
            });

            recordAiTelemetry({
              requestId,
              userId,
              requestedMode: routingPlan.requestedMode,
              modelUsed: cached.modelUsed,
              taskCategory: routingPlan.taskCategory,
              complexity: routingPlan.complexity,
              thinkingTier: routingPlan.thinkingTier,
              finishReason: 'STOP',
              usage: cacheUsage,
              latencyMs: 4,
              timestampIso: new Date().toISOString(),
              status: 'success',
            });

            if (!clientClosed && !res.writableEnded) {
              sendEvent({
                done: true,
                requestId,
                model: cached.modelUsed,
                task: routingPlan.taskCategory,
                complexity: routingPlan.complexity,
                finishReason: 'STOP',
                cacheHit: true,
                planId: entitlement.planId,
                dailyTurnsUsed: quotaStatus.dailyTurnsUsed,
                dailyTurnLimit: quotaStatus.dailyTurnLimit,
                dailyTurnsRemaining: quotaStatus.dailyTurnsRemaining,
                usage: {
                  promptTokens: cacheUsage.promptTokens,
                  cachedInputTokens: cacheUsage.cachedInputTokens,
                  outputTokens: cacheUsage.candidatesTokens,
                  thoughtsTokens: cacheUsage.thoughtsTokens,
                  totalTokens: cacheUsage.totalTokens,
                },
                estimatedCostUsd: cacheUsage.estimatedCostUsd,
                estimatedCostInr: cacheUsage.estimatedCostInr,
              });
              safeEnd();
              completedCleanly = true;
            }
            return;
          }
        }

        const contents = turnsForGemini.map((msg, idx) => {
          const isLast = idx === turnsForGemini.length - 1;
          const parts = [];

          if (isLast && validatedAttachment) {
            if (validatedAttachment.kind === 'image') {
              parts.push({
                inlineData: {
                  mimeType: validatedAttachment.mimeType,
                  data: validatedAttachment.data,
                },
              });
              parts.push({
                text: `[Attached Image: ${validatedAttachment.name}]\n\n${msg.content}`,
              });
            } else if (validatedAttachment.kind === 'pdf') {
              parts.push({
                inlineData: {
                  mimeType: 'application/pdf',
                  data: validatedAttachment.data,
                },
              });
              parts.push({
                text: `[Attached PDF Document: ${validatedAttachment.name}]\n\n${msg.content}`,
              });
            } else {
              parts.push({
                text: `[Attached Study Document: ${validatedAttachment.name}]\n\`\`\`\n${validatedAttachment.data}\n\`\`\`\n\n${msg.content}`,
              });
            }
          } else {
            parts.push({ text: msg.content });
          }

          return {
            role: msg.role === 'assistant' ? 'model' : 'user',
            parts,
          };
        });

        const recentContextText = turnsForGemini
          .slice(-4)
          .map((t) => t.content)
          .join(' ');
        const curriculumGrounding = retrieveCurriculumContext({
          prompt: latestPrompt,
          recentHistoryText: recentContextText,
          selectedClass,
          board,
          taskCategory: routingPlan.taskCategory,
        });

        let emittedAnyDelta = false;
        try {
          const useFastPrompt =
            (isGuest ||
              (routingPlan.complexity === 'low' &&
                !hasAttachment &&
                !corePlan.useReason &&
                !corePlan.useResearch &&
                (routingPlan.taskCategory === 'SIMPLE_QUESTION' ||
                  routingPlan.taskCategory === 'GENERAL_CONVERSATION' ||
                  routingPlan.taskCategory === 'WRITING_AND_LANGUAGE')));

          const routingResult = await globalRouter.routeAndGenerate({
            requestId,
            userId,
            prompt: latestPrompt,
            selectedClass,
            board,
            requestedModel: effectiveRequestedModel,
            precomputedPlan: routingPlan,
            hasAttachment,
            turnsCount: validMessages.length,
            preferEconomy: isGuest || entitlement.planId === 'free',
            skipUsageIncrement: true,
            contents,
            systemInstruction: buildStudentSystemInstruction(
              selectedClass,
              board,
              optimizedContext.summaryPrefix,
              curriculumGrounding.text,
              {
                fastMode: useFastPrompt,
                coreDirective: corePlan.directiveText,
                variantDirective: routingPlan.variantDirective,
              },
            ),
            signal: upstreamAbort.signal,
            onDelta: (delta) => {
              emittedAnyDelta = true;
              sendEvent({ delta });
            },
          });

          if (cacheKey && routingResult.finishReason === 'STOP') {
            responseCache.set(cacheKey, {
              text: routingResult.fullText,
              modelUsed: routingResult.modelUsed,
              promptTokensEstimate: routingResult.usage.promptTokens,
              outputTokensEstimate: routingResult.usage.candidatesTokens,
            });
          }

          if (!clientClosed && !res.writableEnded) {
            const verifiedSources = Array.isArray(routingResult.sources)
              ? routingResult.sources
              : [];
            sendEvent({
              done: true,
              requestId: routingResult.requestId,
              providerUsed: routingResult.providerUsed || 'gemini',
              variantId: routingResult.variantId || routingPlan.variantId,
              variantLabel: routingResult.variantLabel || routingPlan.variantLabel,
              model: routingResult.modelUsed,
              modelVersion: routingResult.modelVersion || routingResult.modelUsed,
              fallbackUsed: Boolean(routingResult.fallbackUsed),
              fallbackFromProvider: routingResult.fallbackFromProvider || null,
              toolsUsed: Array.isArray(routingResult.toolsUsed) ? routingResult.toolsUsed : [],
              reasoningSummary: routingResult.reasoningSummary || '',
              verification: routingResult.verification || null,
              task: routingResult.taskCategory,
              complexity: routingResult.complexity,
              finishReason: routingResult.finishReason,
              cacheHit: false,
              planId: entitlement.planId,
              dailyTurnsUsed: quotaStatus.dailyTurnsUsed,
              dailyTurnLimit: quotaStatus.dailyTurnLimit,
              dailyTurnsRemaining: quotaStatus.dailyTurnsRemaining,
              sources: verifiedSources,
              intelligence: {
                intent: corePlan.intent,
                mode: corePlan.requestedMode,
                depth: corePlan.effectiveDepth,
                language: corePlan.language,
                variantId: routingResult.variantId || routingPlan.variantId,
                variantLabel: routingResult.variantLabel || routingPlan.variantLabel,
                capabilitiesUsed: corePlan.capabilitiesUsed,
                toolsUsed: Array.isArray(routingResult.toolsUsed) ? routingResult.toolsUsed : [],
                reasoningSummary: routingResult.reasoningSummary || '',
                playbooksUsed: corePlan.playbooksUsed || [],
                memoryUsedCount: corePlan.memoryUsedCount,
                reasoningTier: routingResult.thinkingTier,
                sourceCount: verifiedSources.length,
                researchFallback: Boolean(routingResult.searchFallback),
                providerUsed: routingResult.providerUsed || 'gemini',
                fallbackUsed: Boolean(routingResult.fallbackUsed),
              },
              usage: {
                promptTokens: routingResult.usage.promptTokens,
                cachedInputTokens: routingResult.usage.cachedInputTokens,
                outputTokens: routingResult.usage.candidatesTokens,
                thoughtsTokens: routingResult.usage.thoughtsTokens,
                totalTokens: routingResult.usage.totalTokens,
              },
              estimatedCostUsd: routingResult.usage.estimatedCostUsd,
              estimatedCostInr: routingResult.usage.estimatedCostInr,
            });
            safeEnd();
            completedCleanly = true;
          } else if (!emittedAnyDelta) {
            if (isGuest) {
              refundGuestChatQuota(guestKey);
            } else {
              refundPlanQuota({
                userId,
                usedCore: quotaStatus.effectiveTargetModel === 'gemini-4-hydrogen',
              });
            }
          }
        } catch (err) {
          if (!emittedAnyDelta) {
            if (isGuest) {
              refundGuestChatQuota(guestKey);
            } else {
              refundPlanQuota({
                userId,
                usedCore: quotaStatus.effectiveTargetModel === 'gemini-4-hydrogen',
              });
            }
          }
          const mapped = mapRouterErrorMessage(err);
          if (!clientClosed && !res.writableEnded) {
            sendEvent({ error: mapped.message });
            safeEnd();
          }
        }
      } finally {
        duplicateGuard.release(lockResult.lockKey, completedCleanly);
      }
    } catch (err) {
      console.error('[CONAN AI Chat Route Error]', err);
      if (!res.headersSent) {
        res.status(500).json({
          ok: false,
          error: 'CONAN AI encountered an unexpected server error. Please try again.',
        });
      } else if (!res.writableEnded) {
        try {
          res.write(
            `data: ${JSON.stringify({
              error: 'CONAN AI encountered an unexpected error. Please retry.',
            })}\n\n`,
          );
          res.end();
        } catch {
          // Socket already closed
        }
      }
    }
  });

  router.post('/conan/visual-notes', optionalFirebaseAuth, chatRateLimiter, async (req, res) => {
    try {
      if (!globalRouter.isConfigured()) {
        res.status(503).json({
          ok: false,
          error: 'CONAN AI visual notes engine is temporarily unavailable. Please try again shortly.',
        });
        return;
      }

      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const isGuest = Boolean(req.isGuest);
      const guestKey = getGuestClientKey(req);
      const userId = isGuest ? `guest:${guestKey}` : req.authUid || 'anonymous';
      const isVerifiedAdmin =
        !isGuest &&
        Boolean(req.authEmailVerified) &&
        String(req.authEmail || '').toLowerCase() === ADMIN_OWNER_EMAIL;

      let entitlement = null;
      if (!isGuest) {
        entitlement = resolveActiveEntitlement(body.entitlementToken, userId);
        if (entitlement.state === 'CONFIG_ERROR') {
          res.status(503).json({
            ok: false,
            code: 'ENTITLEMENT_SECRET_MISSING',
            error:
              'Subscription verification is temporarily unavailable due to server configuration. Your paid plan has not been downgraded.',
          });
          return;
        }
        if (!entitlement.plan.visualNotesImageAllowed && !isVerifiedAdmin) {
          res.status(403).json({
            ok: false,
            code: 'PREMIUM_REQUIRED',
            planId: entitlement.planId,
            error:
              'HD Visual Notes-on-Image is a Premium feature. Upgrade to Daily Pass (₹4) or Monthly Plus (₹119) via Google Pay or PhonePe to create downloadable Notebook, Mind-Map, and Cheat-Sheet note images.',
          });
          return;
        }
      }

      const selectedClass =
        typeof body.selectedClass === 'string' && ALLOWED_CLASSES.has(body.selectedClass)
          ? body.selectedClass
          : 'Class 10';
      const board =
        typeof body.board === 'string' && ALLOWED_BOARDS.has(body.board)
          ? body.board
          : 'CBSE';
      const language =
        body.language === 'hinglish' || body.language === 'hindi' ? body.language : 'english';
      const style =
        body.style === 'notebook' ||
        body.style === 'midnight' ||
        body.style === 'cheatsheet' ||
        body.style === 'mindmap'
          ? body.style
          : 'notebook';

      let validatedAttachment = null;
      if (body.attachment && typeof body.attachment === 'object') {
        if (isGuest) {
          res.status(403).json({
            ok: false,
            code: 'GUEST_ATTACHMENT_LOCKED',
            error:
              'Converting textbook photos is disabled in Guest Mode. Enter a text topic (up to 3 guest image generations) or sign in free.',
          });
          return;
        }
        const att = body.attachment;
        const allowedImageMimes = new Set(['image/png', 'image/jpeg', 'image/webp']);
        if (
          att.kind === 'image' &&
          typeof att.name === 'string' &&
          typeof att.mimeType === 'string' &&
          typeof att.data === 'string' &&
          allowedImageMimes.has(att.mimeType) &&
          att.data.length <= 5_600_000
        ) {
          validatedAttachment = {
            kind: 'image',
            name: att.name.slice(0, 120),
            mimeType: att.mimeType,
            data: att.data,
          };
        }
      }

      const rawTopic = typeof body.topic === 'string' ? body.topic.trim() : '';
      const topic =
        rawTopic.slice(0, isGuest ? 800 : 3500) ||
        (validatedAttachment
          ? 'Turn this uploaded textbook/notebook photo into clean, exam-ready structured visual study notes.'
          : '');

      if (!topic) {
        res.status(400).json({
          ok: false,
          error: isGuest
            ? 'Please enter a chapter or topic to generate a visual study note image.'
            : 'Please enter a chapter/topic or upload a textbook photo to generate visual notes.',
        });
        return;
      }

      let quotaStatus = null;
      let guestImageQuota = null;

      if (isGuest) {
        guestImageQuota = checkAndConsumeGuestImageQuota(guestKey);
        if (!guestImageQuota.allowed) {
          res.status(429).json({
            ok: false,
            code: 'GUEST_IMAGE_LIMIT_REACHED',
            planId: 'guest',
            guestImagesUsed: guestImageQuota.imageGensUsed,
            guestImageLimit: guestImageQuota.imageGenLimit,
            guestImagesRemaining: 0,
            error: guestImageQuota.error,
          });
          return;
        }
      } else if (!isVerifiedAdmin) {
        quotaStatus = checkAndConsumePlanQuota({
          userId,
          entitlement,
          desiredModel: 'gemini-4-hydrogen',
          hasAttachment: Boolean(validatedAttachment),
        });
        if (!quotaStatus.allowed) {
          res.status(429).json({
            ok: false,
            code: 'PLAN_QUOTA_REACHED',
            planId: quotaStatus.planId,
            error: quotaStatus.error || 'Daily study limit reached.',
          });
          return;
        }
      }

      const requestId = `vnote_${crypto.randomUUID().slice(0, 12)}`;
      const startedAt = Date.now();
      try {
        const generated = await generateVisualNotesSheet({
          topic,
          selectedClass,
          board,
          language,
          style,
          attachment: validatedAttachment,
        });

        recordAiTelemetry({
          requestId,
          userId,
          requestedMode: isGuest ? 'guest-visual-notes' : 'visual-notes',
          modelUsed: generated.modelUsed,
          taskCategory: 'EXAM_PREPARATION',
          complexity: 'medium',
          thinkingTier: 'LOW',
          finishReason: 'STOP',
          usage: generated.usage,
          latencyMs: Date.now() - startedAt,
          timestampIso: new Date().toISOString(),
          status: 'success',
        });

        res.json({
          ok: true,
          requestId,
          model: generated.modelUsed,
          planId: isGuest
            ? 'guest'
            : isVerifiedAdmin && !entitlement.plan.isPaidPlan
              ? 'pro_yearly'
              : entitlement.planId,
          sheet: generated.sheet,
          dailyTurnsUsed: quotaStatus?.dailyTurnsUsed,
          dailyTurnLimit: quotaStatus?.dailyTurnLimit,
          guestImagesUsed: guestImageQuota?.imageGensUsed,
          guestImageLimit: guestImageQuota?.imageGenLimit,
          guestImagesRemaining: guestImageQuota?.imageGensRemaining,
          usage: {
            promptTokens: generated.usage.promptTokens,
            cachedInputTokens: generated.usage.cachedInputTokens,
            outputTokens: generated.usage.candidatesTokens,
            thoughtsTokens: generated.usage.thoughtsTokens,
            totalTokens: generated.usage.totalTokens,
          },
          estimatedCostUsd: generated.usage.estimatedCostUsd,
          estimatedCostInr: generated.usage.estimatedCostInr,
        });
      } catch (err) {
        if (isGuest) {
          refundGuestImageQuota(guestKey);
        } else if (quotaStatus) {
          refundPlanQuota({ userId, usedCore: true });
        }
        console.error('[CONAN AI Visual Notes Error]', err);
        const mapped = mapRouterErrorMessage(err);
        res.status(mapped.status).json({
          ok: false,
          error: mapped.message,
        });
      }
    } catch (err) {
      console.error('[CONAN AI Visual Notes Route Error]', err);
      res.status(500).json({
        ok: false,
        error: 'Unable to generate visual notes image right now. Please try again.',
      });
    }
  });

  router.post('/conan/refine-voice', requireFirebaseAuth, chatRateLimiter, async (req, res) => {
    try {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const transcript = typeof body.transcript === 'string' ? body.transcript.trim() : '';
      if (!transcript) {
        res.status(400).json({ ok: false, error: 'No voice transcript provided.' });
        return;
      }

      const selectedClass =
        typeof body.selectedClass === 'string' && ALLOWED_CLASSES.has(body.selectedClass)
          ? body.selectedClass
          : 'Class 10';
      const board =
        typeof body.board === 'string' && ALLOWED_BOARDS.has(body.board)
          ? body.board
          : 'CBSE';
      const language = body.language === 'hi-IN' ? 'hi-IN' : 'en-IN';

      const result = await refineVoiceWording({
        transcript: transcript.slice(0, 2000),
        selectedClass,
        board,
        language,
      });

      res.json({
        ok: true,
        refinedText: result.refinedText,
        correctionsMade: result.correctionsMade,
        usedAi: result.usedAi,
      });
    } catch (err) {
      console.error('[CONAN AI Refine Voice Route Error]', err);
      res.status(500).json({
        ok: false,
        error: 'Unable to refine voice transcript right now.',
      });
    }
  });

  return router;
}
