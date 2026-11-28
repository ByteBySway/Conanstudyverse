import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { globalRouter, DEFAULT_CONFIG } from './aiRouter.ts';

interface FirebaseAppletConfig {
  projectId: string;
}

function loadFirebaseConfig(): FirebaseAppletConfig {
  const raw = fs.readFileSync(new URL('../firebase-applet-config.json', import.meta.url), 'utf8');
  return JSON.parse(raw) as FirebaseAppletConfig;
}

const firebaseConfig = loadFirebaseConfig();
const adminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId: firebaseConfig.projectId });
const adminAuth = getAuth(adminApp);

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

export interface ConanModelDefinition {
  id: 'gemini-4-hydrogen' | 'gemini-3.1-flash-lite';
  label: string;
  tagline: string;
}

const AVAILABLE_MODELS: ConanModelDefinition[] = [
  {
    id: 'gemini-4-hydrogen',
    label: 'Conan Core',
    tagline: 'Balanced reasoning for step-by-step Maths, Science & NCERT clarity',
  },
  {
    id: 'gemini-3.1-flash-lite',
    label: 'Conan Swift',
    tagline: 'Low-latency answers for quick doubts and rapid revision',
  },
];

const ALLOWED_MODEL_IDS = new Set<string>([
  'gemini-4-hydrogen',
  'gemini-3.1-flash-lite',
  'gemini-4-carbon',
  'gemini-4-neon',
]);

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

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.authUid = decoded.uid;
    next();
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code: unknown }).code)
        : 'auth/unknown';
    console.warn(`[CONAN AI Auth] verifyIdToken rejected (${code})`);
    res.status(401).json({
      ok: false,
      error: 'Your session expired. Please sign in again.',
    });
  }
}

function buildStudentSystemInstruction(selectedClass: string, board: string): string {
  return [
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
  ].join('\n');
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

function mapRouterErrorMessage(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (/API_KEY_INVALID|PERMISSION_DENIED|403|401|not configured/i.test(raw)) {
    return {
      status: 502,
      message:
        'CONAN AI could not authenticate with the AI service. Please verify GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (/RESOURCE_EXHAUSTED|429|limit|quota/i.test(raw)) {
    return {
      status: 429,
      message: raw.includes('daily') || raw.includes('Settings > Secrets')
        ? raw
        : 'Gemini API quota exceeded for the current key. Please wait a moment or check Settings > Secrets.',
    };
  }
  if (/NOT_FOUND|404/i.test(raw)) {
    return {
      status: 400,
      message: 'The selected AI model is currently unavailable. Please choose Conan Core.',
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
    const defaultModel = ALLOWED_MODEL_IDS.has(defaultFromEnv)
      ? defaultFromEnv
      : DEFAULT_CONFIG.defaultModel;
    res.json({
      ok: true,
      defaultModel,
      models: AVAILABLE_MODELS,
      activeProvider: DEFAULT_CONFIG.activeProvider,
    });
  });

  router.post(
    '/conan/chat',
    requireFirebaseAuth,
    chatRateLimiter,
    async (req: AuthenticatedRequest, res: Response) => {
      const body = req.body as {
        messages?: unknown;
        selectedClass?: unknown;
        board?: unknown;
        model?: unknown;
        attachment?: unknown;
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

      const trimmedHistory = body.messages.slice(-24);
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
        if (typeof m.content !== 'string' || !m.content.trim() || m.content.length > DEFAULT_CONFIG.maxInputChars) {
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

      const latestPrompt = validMessages[validMessages.length - 1].content;

      // Build multi-turn contents array for router
      const contents = validMessages.map((msg, idx) => {
        const isLast = idx === validMessages.length - 1;
        const parts: Array<
          { text: string } | { inlineData: { mimeType: string; data: string } }
        > = [];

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

      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();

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
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      };

      try {
        const routingResult = await globalRouter.routeAndGenerate({
          userId: req.authUid || 'anonymous',
          prompt: latestPrompt,
          selectedClass,
          board,
          requestedModel: chosenModel,
          contents,
          systemInstruction: buildStudentSystemInstruction(selectedClass, board),
          signal: upstreamAbort.signal,
          onDelta: (delta) => {
            sendEvent({ delta });
          },
        });

        if (!clientClosed && !res.writableEnded) {
          sendEvent({ done: true, model: routingResult.modelUsed, task: routingResult.taskCategory });
          res.end();
        }
      } catch (err) {
        const mapped = mapRouterErrorMessage(err);
        if (!clientClosed && !res.writableEnded) {
          sendEvent({ error: mapped.message });
          res.end();
        }
      }
    },
  );

  return router;
}
