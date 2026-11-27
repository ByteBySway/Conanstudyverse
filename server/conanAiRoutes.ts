import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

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

const ALLOWED_MODEL_IDS = new Set<string>(AVAILABLE_MODELS.map((m) => m.id));

interface AuthenticatedRequest extends Request {
  authUid?: string;
}

const CHAT_WINDOW_MS = 60_000;
const CHAT_MAX_REQUESTS = 20;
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
  } catch {
    res.status(401).json({
      ok: false,
      error: 'Your session expired. Please sign in again.',
    });
  }
}

function buildStudentSystemInstruction(selectedClass: string, board: string): string {
  return [
    'You are CONAN AI, a warm, crystal-clear, student-first AI study companion for students in Class 6–12 and competitive exam learners.',
    `Active Student Context: ${selectedClass} (${board}). Tailor depth, mathematical notation, and examples specifically to this level.`,
    '',
    'CORE TEACHING PRINCIPLES:',
    '1. Clarity First: Explain difficult concepts in simple, everyday language with intuitive analogies before introducing technical terms. Avoid unnecessarily complicated vocabulary.',
    '2. Step-by-Step Maths & Derivations: Always break Maths, Physics, and Chemistry calculations into numbered, easy-to-follow steps. Explain *why* each step happens.',
    '3. Mathematical Formatting: Use clean LaTeX math notation wrapped in `$...$` for inline math (e.g., `$ax^2 + bx + c = 0$`) and `$$...$$` for standalone equations (e.g., `$$x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}$$`).',
    '4. Examples & NCERT Orientation: Include concrete solved examples. When relevant or requested, align definitions, terminology, and key exam points with NCERT / board standards.',
    '5. Exam & Revision Support: Structure revision notes cleanly with Markdown headings (`##`), concise bullet points, bold key terms, and quick common-mistake warnings.',
    '6. Epistemic Honesty: Never invent formulas, historical dates, citations, or facts. If a problem statement is ambiguous or missing details, state clearly what is uncertain and ask for clarification.',
    '7. Keep tone supportive, encouraging, and focused like a brilliant senior mentor.',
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

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function mapGeminiErrorMessage(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (/API_KEY_INVALID|PERMISSION_DENIED|403|401/i.test(raw)) {
    return {
      status: 502,
      message:
        'CONAN AI could not authenticate with the AI service. Please verify GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (/RESOURCE_EXHAUSTED|429/i.test(raw)) {
    return {
      status: 429,
      message:
        'AI request limit reached right now. Please wait a moment or switch to Conan Swift.',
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
    message: 'Unable to reach CONAN AI right now. Please try again in a moment.',
  };
}

export function createConanAiRouter(): express.Router {
  const router = express.Router();

  router.get('/conan/models', (_req: Request, res: Response) => {
    const defaultFromEnv = (process.env.CONAN_AI_MODEL || '').trim();
    const defaultModel = ALLOWED_MODEL_IDS.has(defaultFromEnv)
      ? defaultFromEnv
      : 'gemini-4-hydrogen';
    res.json({
      ok: true,
      defaultModel,
      models: AVAILABLE_MODELS,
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

      const envDefault = (process.env.CONAN_AI_MODEL || '').trim();
      const fallbackModel = ALLOWED_MODEL_IDS.has(envDefault)
        ? envDefault
        : 'gemini-4-hydrogen';
      const chosenModel =
        typeof body.model === 'string' && ALLOWED_MODEL_IDS.has(body.model)
          ? body.model
          : fallbackModel;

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
        if (typeof m.content !== 'string' || !m.content.trim() || m.content.length > 14000) {
          res.status(400).json({
            ok: false,
            error: 'Each message must be between 1 and 14,000 characters.',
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

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          ok: false,
          error:
            'GEMINI_API_KEY is not configured on the server yet. Add it in Settings > Secrets to enable live AI responses.',
        });
        return;
      }

      // Build multi-turn Gemini contents array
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
      req.on('close', () => {
        clientClosed = true;
      });

      const sendEvent = (payload: Record<string, unknown>) => {
        if (clientClosed) return;
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      };

      try {
        const stream = await ai.models.generateContentStream({
          model: chosenModel,
          contents,
          config: {
            systemInstruction: buildStudentSystemInstruction(selectedClass, board),
            ...(chosenModel === 'gemini-4-hydrogen'
              ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
              : {}),
          },
        });

        let emittedAny = false;
        for await (const chunk of stream) {
          if (clientClosed) break;
          const delta = chunk.text || '';
          if (delta) {
            emittedAny = true;
            sendEvent({ delta });
          }
        }

        if (!clientClosed) {
          if (!emittedAny) {
            sendEvent({
              error: 'CONAN AI returned an empty response. Please try phrasing your question again.',
            });
          } else {
            sendEvent({ done: true, model: chosenModel });
          }
          res.end();
        }
      } catch (err) {
        const mapped = mapGeminiErrorMessage(err);
        if (!clientClosed) {
          sendEvent({ error: mapped.message });
          res.end();
        }
      }
    },
  );

  return router;
}
