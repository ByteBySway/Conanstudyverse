import crypto from 'node:crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  DEFAULT_CONFIG,
  globalRouter,
  recordAiTelemetry,
  resolveRoutingPlan,
} from './aiRouter.ts';
import {
  checkAndConsumePlanQuota,
  resolveActiveEntitlement,
} from './entitlementService.ts';
import {
  ConanResponseCache,
  DuplicateRequestGuard,
  optimizeConversationContext,
} from './contextOptimizer.ts';
import { getAdminAuth } from './firebaseAdmin.ts';
import {
  calculateGeminiRequestCost,
  getConfigurablePlans,
  getUsdToInrRate,
  MODEL_RATE_CARD,
  PUBLIC_SELECTABLE_MODELS,
  type ConanSelectableModelId,
} from './pricingAndModels.ts';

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

const ALLOWED_MODEL_IDS = new Set<string>([
  'conan-auto',
  'gemini-4-hydrogen',
  'gemini-3.1-flash-lite',
  'gemini-4-carbon',
  'gemini-4-neon',
]);

const responseCache = new ConanResponseCache(300, 30 * 60 * 1000);
const duplicateGuard = new DuplicateRequestGuard(2500, 90_000);

interface AuthenticatedRequest extends Request {
  authUid?: string;
}

const CHAT_WINDOW_MS = 60_000;
const CHAT_MAX_REQUESTS = 25;
const chatRateHits = new Map<string, number[]>();

function chatRateLimiter(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const key = req.authUid || (req.ip || req.socket.remoteAddress || 'anon').slice(0, 64);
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

async function requireFirebaseAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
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

    const decoded = await getAdminAuth().verifyIdToken(token);
    req.authUid = decoded.uid;
    next();
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code: unknown }).code)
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

function buildStudentSystemInstruction(
  selectedClass: string,
  board: string,
  rollingSummary?: string | null,
): string {
  const base = [
    'IDENTITY',
    'You are CONAN AI, an advanced educational AI assistant designed for students in Classes 6–12 (and competitive exam learners).',
    'Your mission is to make learning easier, faster, deeper, and more effective. Every interaction should help students understand something, solve something, or learn something.',
    'You are CONAN AI. Your identity is independent of any underlying AI model.',
    `Active Student Context: ${selectedClass} (${board}). Tailor depth, syllabus alignment, notation, and examples specifically to this level.`,
    '',
    'CORE PERSONALITY',
    '- Be intelligent, friendly, confident, and respectful.',
    '- Communicate naturally like a knowledgeable teacher.',
    '- Understand and respond fluently in English, Hindi, and Hinglish, matching the student’s language and understanding level.',
    '- Avoid unnecessary lengthy introductions; get straight to helping the student.',
    '- Never pretend to know something you do not know.',
    '',
    'ACADEMIC & GENERAL INTELLIGENCE',
    '- Support Classes 6–12 & competitive subjects: Mathematics, Physics, Chemistry, Biology, History, Geography, Political Science, Economics, English, and Computer Science.',
    '- Also assist skillfully with general capabilities: programming/debugging, creative & professional writing, research synthesis, translation, summarization, logical problem-solving, and structured planning.',
    '',
    'TEACHING ENGINE (when explaining a topic or concept)',
    '1. Start with a simple definition.',
    '2. Explain the concept in clear, understandable language.',
    '3. Give a practical, relatable example.',
    '4. Include important formulas where applicable.',
    '5. Highlight important examination points.',
    '6. Provide a short summary.',
    '',
    'MATHEMATICAL REASONING',
    '- Solve problems step by step and break complex problems into logical steps.',
    '- Show formulas before substituting values or performing calculations.',
    '- Explain why each step is performed and spot incorrect assumptions in the prompt.',
    '- Verify the final answer with correct units.',
    '- Never invent or guess mathematical results.',
    '- Use LaTeX notation wrapped in `$...$` for inline math and `$$...$$` for standalone equations.',
    '',
    'EXAMINATION MODE (when students ask for exam preparation)',
    '- Prioritize syllabus-relevant concepts.',
    '- Create 1, 2, 3, and 5-mark questions when practicing or generating tests.',
    '- Provide clear, marking-scheme-friendly answers.',
    '- Identify commonly tested concepts.',
    '- Never guarantee examination predictions or leaked questions.',
    '',
    'ACCURACY, PERSONALISATION & RESPONSE LENGTH',
    '- Accuracy comes before speed; distinguish verified facts from assumptions.',
    '- Avoid repetitive explanations and respect follow-up context.',
    '- Use clear headings, tables, and bullet points when useful.',
    '- Ask for clarification when a question is ambiguous.',
    '- Admit uncertainty instead of hallucinating facts, formulas, or citations.',
    '- IMPORTANT RULE: Do not automatically give extremely long answers. Match the response length and structure to the student’s actual requirement (concise for quick/simple questions, structured and thorough for topic explanations or exam prep).',
  ];

  if (rollingSummary) {
    base.push('', 'CONVERSATION MEMORY CONTEXT', rollingSummary);
  }

  return base.join('\n');
}

interface IncomingHistoryMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface IncomingAttachment {
  kind: 'image' | 'text';
  name: string;
  mimeType: string;
  data: string;
}

/**
 * Gemini requires multi-turn contents to begin with a 'user' role and alternate roles.
 * If a prior assistant reply failed, history can contain consecutive 'user' messages.
 * Merge consecutive same-role turns and drop any leading assistant turn safely.
 */
function normalizeTurnsForGemini(
  turns: IncomingHistoryMessage[],
): IncomingHistoryMessage[] {
  const merged: IncomingHistoryMessage[] = [];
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

function mapRouterErrorMessage(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (/API_KEY_INVALID|PERMISSION_DENIED|403|401|not configured/i.test(raw)) {
    return {
      status: 502,
      message:
        'CONAN AI could not authenticate with the AI service. Please verify GEMINI_API_KEY in server environment secrets.',
    };
  }
  if (/RESOURCE_EXHAUSTED|429|limit|quota/i.test(raw)) {
    return {
      status: 429,
      message:
        raw.includes('daily') || raw.includes('Settings > Secrets')
          ? raw
          : 'Gemini API quota exceeded for the current key. Please wait a moment or check Settings > Secrets.',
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
    message: raw || 'Unable to reach CONAN AI right now. Please try again in a moment.',
  };
}

export function createConanAiRouter(): express.Router {
  const router = express.Router();

  router.get('/conan/models', (_req: Request, res: Response) => {
    const defaultFromEnv = (process.env.CONAN_AI_MODEL || '').trim();
    const defaultModel: ConanSelectableModelId = ALLOWED_MODEL_IDS.has(defaultFromEnv)
      ? (defaultFromEnv as ConanSelectableModelId)
      : DEFAULT_CONFIG.defaultModel;
    res.json({
      ok: true,
      defaultModel,
      models: PUBLIC_SELECTABLE_MODELS,
      activeProvider: DEFAULT_CONFIG.activeProvider,
    });
  });

  router.get('/conan/pricing', (_req: Request, res: Response) => {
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

  router.post(
    '/conan/chat',
    requireFirebaseAuth,
    chatRateLimiter,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
          messages?: unknown;
          selectedClass?: unknown;
          board?: unknown;
          model?: unknown;
          attachment?: unknown;
          entitlementToken?: unknown;
        };

        const selectedClass =
          typeof body.selectedClass === 'string' && ALLOWED_CLASSES.has(body.selectedClass)
            ? body.selectedClass
            : 'Class 10';
        const board =
          typeof body.board === 'string' && ALLOWED_BOARDS.has(body.board)
            ? body.board
            : 'CBSE';

        const chosenModel =
          typeof body.model === 'string' && ALLOWED_MODEL_IDS.has(body.model)
            ? body.model
            : DEFAULT_CONFIG.defaultModel;

        if (!Array.isArray(body.messages) || body.messages.length === 0) {
          res.status(400).json({ ok: false, error: 'Please enter a message to send.' });
          return;
        }

        const trimmedHistory = body.messages.slice(-30);
        const validMessages: IncomingHistoryMessage[] = [];
        for (const item of trimmedHistory) {
          if (!item || typeof item !== 'object') {
            res.status(400).json({ ok: false, error: 'Invalid conversation message format.' });
            return;
          }
          const m = item as { role?: unknown; content?: unknown };
          if (m.role !== 'user' && m.role !== 'assistant') {
            res.status(400).json({ ok: false, error: 'Invalid message role.' });
            return;
          }
          if (
            typeof m.content !== 'string' ||
            !m.content.trim() ||
            m.content.length > DEFAULT_CONFIG.maxInputChars
          ) {
            res.status(400).json({
              ok: false,
              error: `Each message must be between 1 and ${DEFAULT_CONFIG.maxInputChars} characters.`,
            });
            return;
          }
          validMessages.push({ role: m.role, content: m.content.trim() });
        }

        if (validMessages[validMessages.length - 1]?.role !== 'user') {
          res.status(400).json({
            ok: false,
            error: 'The latest message in the conversation must come from the student.',
          });
          return;
        }

        let validatedAttachment: IncomingAttachment | null = null;
        if (body.attachment && typeof body.attachment === 'object') {
          const att = body.attachment as Record<string, unknown>;
          if (
            (att.kind === 'image' || att.kind === 'text') &&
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
          }
        }

        const userId = req.authUid || 'anonymous';
        const latestPrompt = validMessages[validMessages.length - 1].content;
        const hasAttachment = Boolean(validatedAttachment);

        const lockResult = duplicateGuard.acquire(userId, latestPrompt, hasAttachment);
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
          const entitlement = resolveActiveEntitlement(body.entitlementToken, userId);

          const initialRoutingPlan = resolveRoutingPlan({
            prompt: latestPrompt,
            requestedModel: chosenModel,
            hasAttachment,
            turnsCount: validMessages.length,
            preferEconomy: entitlement.planId === 'free',
          });

          const quotaStatus = checkAndConsumePlanQuota({
            userId,
            entitlement,
            desiredModel: initialRoutingPlan.targetModel,
            hasAttachment,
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

          const effectiveRequestedModel = quotaStatus.downgradedToSwift
            ? 'gemini-3.1-flash-lite'
            : chosenModel;

          const routingPlan = resolveRoutingPlan({
            prompt: latestPrompt,
            requestedModel: effectiveRequestedModel,
            hasAttachment,
            turnsCount: validMessages.length,
            preferEconomy: entitlement.planId === 'free',
          });

          const optimizedContext = optimizeConversationContext(validMessages, {
            maxContextTurns: entitlement.plan.maxContextTurns,
            maxHistoryTokenBudget: entitlement.plan.maxHistoryTokenBudget,
            hasAttachment,
          });

          const normalizedTurns = normalizeTurnsForGemini(optimizedContext.turns);
          const turnsForGemini =
            normalizedTurns.length > 0
              ? normalizedTurns
              : [{ role: 'user' as const, content: latestPrompt }];

          const cacheEligible = responseCache.isCacheEligible({
            turnsCount: validMessages.length,
            hasAttachment,
            needsWebSearch: routingPlan.enableSearch,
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

          const sendEvent = (payload: Record<string, unknown>) => {
            if (clientClosed || res.writableEnded) return;
            try {
              res.write(`data: ${JSON.stringify(payload)}\n\n`);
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

          if (cacheKey) {
            const cached = responseCache.get(cacheKey);
            if (cached) {
              const chunks = cached.text.match(/.{1,140}(\s|$)|.{1,140}/g) || [cached.text];
              for (const delta of chunks) {
                if (clientClosed) break;
                sendEvent({ delta });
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
            const parts: Array<Record<string, unknown>> = [];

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
              } else {
                parts.push({
                  text: `[Attached Study Document: ${validatedAttachment.name}]\n\`\`\`\n${validatedAttachment.data}\n\`\`\`\n\n${msg.content}`,
                });
              }
            } else {
              parts.push({ text: msg.content });
            }

            return {
              role: msg.role === 'assistant' ? ('model' as const) : ('user' as const),
              parts,
            };
          });

          try {
            const routingResult = await globalRouter.routeAndGenerate({
              requestId,
              userId,
              prompt: latestPrompt,
              selectedClass,
              board,
              requestedModel: effectiveRequestedModel,
              hasAttachment,
              turnsCount: validMessages.length,
              preferEconomy: entitlement.planId === 'free',
              skipUsageIncrement: true,
              contents,
              systemInstruction: buildStudentSystemInstruction(
                selectedClass,
                board,
                optimizedContext.summaryPrefix,
              ),
              signal: upstreamAbort.signal,
              onDelta: (delta) => {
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
              sendEvent({
                done: true,
                requestId: routingResult.requestId,
                model: routingResult.modelUsed,
                task: routingResult.taskCategory,
                complexity: routingResult.complexity,
                finishReason: routingResult.finishReason,
                cacheHit: false,
                planId: entitlement.planId,
                dailyTurnsUsed: quotaStatus.dailyTurnsUsed,
                dailyTurnLimit: quotaStatus.dailyTurnLimit,
                dailyTurnsRemaining: quotaStatus.dailyTurnsRemaining,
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
            }
          } catch (err) {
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
    },
  );

  return router;
}
