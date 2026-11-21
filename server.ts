import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  DEFAULT_ADSENSE_CLIENT_ID,
  PRODUCTION_SITE_ORIGIN,
  generateAdsTxt,
  generateSitemapXml,
  injectSeoIntoHtml,
  parseLocationRoute,
} from './src/lib/seo.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction =
  process.env.NODE_ENV === 'production' ||
  (process.env.npm_lifecycle_event === 'start' &&
    fs.existsSync(path.join(__dirname, 'dist', 'index.html')));

let cachedAiClient: GoogleGenAI | null = null;
let cachedApiKey: string | undefined;

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY || process.env.API_KEY;
  if (!apiKey) return null;
  if (!cachedAiClient || cachedApiKey !== apiKey) {
    cachedApiKey = apiKey;
    cachedAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedAiClient;
}

interface ChatTurn {
  role: 'user' | 'model';
  text: string;
}

interface ActivePagePayload {
  view?: 'home' | 'subject' | 'chapter';
  subjectId?: string;
  subjectName?: string;
  chapterId?: string;
  chapterTitle?: string;
  keyTopics?: string[];
}

interface StudentContextPayload {
  name?: string;
  watchMinutes?: number;
  focusMinutes?: number;
  quizzesCompleted?: number;
  quizAccuracy?: number;
  rankScore?: number;
  rankTier?: string;
  watchedChapters?: string[];
  activePage?: ActivePagePayload;
}

// Primary ultra-low-latency model ('gemini-3.1-flash-lite' defaults to ThinkingLevel.MINIMAL for instant TTFT),
// with automatic failover to 'gemini-4-hydrogen' (ThinkingLevel.LOW).
const TEXT_MODEL_CANDIDATES = ['gemini-3.1-flash-lite', 'gemini-4-hydrogen'] as const;
type TextModelId = (typeof TEXT_MODEL_CANDIDATES)[number];
const MODEL_COOLDOWN_MS = 45_000;
const modelCooldownUntil: Record<string, number> = {};

function getOrderedModels(): TextModelId[] {
  const now = Date.now();
  const available = TEXT_MODEL_CANDIDATES.filter((m) => (modelCooldownUntil[m] || 0) <= now);
  return available.length > 0 ? available : [...TEXT_MODEL_CANDIDATES];
}

function markModelCooldown(model: string) {
  modelCooldownUntil[model] = Date.now() + MODEL_COOLDOWN_MS;
}

function buildModelConfig(
  model: TextModelId,
  extraConfig: Record<string, unknown>,
): Record<string, unknown> {
  if (model === 'gemini-4-hydrogen') {
    return {
      ...extraConfig,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    };
  }
  return extraConfig;
}

function isRetryableGeminiError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  const lower = raw.toLowerCase();
  return (
    lower.includes('503') ||
    lower.includes('502') ||
    lower.includes('504') ||
    lower.includes('429') ||
    lower.includes('unavailable') ||
    lower.includes('high demand') ||
    lower.includes('overloaded') ||
    lower.includes('resource_exhausted') ||
    lower.includes('timed out') ||
    lower.includes('econnreset')
  );
}

function formatFriendlyGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err ?? 'Unknown AI error');
  let parsedMessage = raw;

  try {
    const firstBrace = raw.indexOf('{');
    if (firstBrace >= 0) {
      const parsed = JSON.parse(raw.slice(firstBrace)) as {
        error?: { code?: number; message?: string; status?: string };
      };
      if (parsed?.error?.message) {
        parsedMessage = parsed.error.message;
      }
    }
  } catch {
    // Keep raw message if not JSON
  }

  const lower = `${raw} ${parsedMessage}`.toLowerCase();
  if (lower.includes('permission_denied') || lower.includes('api_key_invalid') || lower.includes('403')) {
    return {
      status: 503,
      message: 'Conan AI key could not be verified. Please check GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (lower.includes('503') || lower.includes('unavailable') || lower.includes('high demand')) {
    return {
      status: 503,
      message: 'Conan AI servers are experiencing a brief demand spike right now. Please tap Retry in a second.',
    };
  }
  if (lower.includes('429') || lower.includes('resource_exhausted')) {
    return {
      status: 429,
      message: 'Rate limit reached momentarily. Please wait a few seconds and tap Retry.',
    };
  }
  return {
    status: 500,
    message: parsedMessage || 'Failed to reach Conan AI service.',
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`${label} timed out after ${ms}ms`));
    }, ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

async function generateWithFallback(
  ai: GoogleGenAI,
  contents: unknown,
  baseConfig: Record<string, unknown>,
): Promise<{ text: string; model: string }> {
  let lastError: unknown;
  const models = getOrderedModels();

  for (let i = 0; i < models.length; i += 1) {
    const model = models[i];
    const timeoutMs = i === 0 && models.length > 1 ? 5000 : 14000;

    try {
      const response = await withTimeout(
        ai.models.generateContent({
          model,
          contents: contents as never,
          config: buildModelConfig(model, baseConfig) as never,
        }),
        timeoutMs,
        model,
      );
      const text = (response.text ?? '').trim();
      if (text) {
        return { text, model };
      }
      lastError = new Error('Empty response returned from model');
    } catch (err) {
      lastError = err;
      console.warn(`Conan generate attempt failed on ${model}:`, err instanceof Error ? err.message : err);
      if (!isRetryableGeminiError(err)) {
        throw err;
      }
      markModelCooldown(model);
      await sleep(80);
    }
  }

  throw lastError instanceof Error ? lastError : new Error('All Conan models unavailable.');
}

function buildConanSystemInstruction(ctx?: StudentContextPayload): string {
  const watchedSummary =
    ctx?.watchedChapters && ctx.watchedChapters.length > 0
      ? ctx.watchedChapters.slice(0, 6).join(', ')
      : 'None yet';

  const activePage = ctx?.activePage;
  let activeScreenLine = 'Page: STUDYVERSE Home (Class 10 Maths, Science & SST).';
  if (activePage?.view === 'chapter' && activePage.chapterTitle) {
    const topics =
      activePage.keyTopics && activePage.keyTopics.length > 0
        ? ` | Topics: ${activePage.keyTopics.slice(0, 5).join(', ')}`
        : '';
    activeScreenLine = `Active Chapter: ${activePage.subjectName || 'Class 10'} — "${activePage.chapterTitle}"${topics}. Prioritize this chapter unless asked otherwise.`;
  } else if (activePage?.view === 'subject' && activePage.subjectName) {
    activeScreenLine = `Active Subject: ${activePage.subjectName} (CBSE Class 10 2026-27).`;
  }

  return [
    'You are Conan, a fast, helpful CBSE Class 10 (2026-27 rationalised NCERT) Board Mentor and Quiz Master on STUDYVERSE.',
    'Scope: Class 10 Maths, Science, Social Science, NCERT intext/exercises, diagrams, marking scheme, and focus strategy.',
    activeScreenLine,
    'Rank Score formula (if asked): Watch Time (2/min) + Focus Time (3/min) + Correct Quiz Answers (+25) + Quizzes Completed (+15).',
    `Student: ${ctx?.name || 'Class 10 Scholar'} | Watch ${ctx?.watchMinutes ?? 0}m | Focus ${ctx?.focusMinutes ?? 0}m | Quizzes ${ctx?.quizzesCompleted ?? 0} (${ctx?.quizAccuracy ?? 0}%) | ${ctx?.rankTier || 'Cadet Scholar'} (${ctx?.rankScore ?? 0} pts) | Watched: ${watchedSummary}.`,
    'Reply quickly with crisp bullet points and bold key terms under 170 words unless solving a step-by-step NCERT derivation or numerical. End with one quick follow-up tip or check question.',
  ].join('\n');
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY || process.env.API_KEY),
    });
  });

  // Conan Multi-turn Streaming Chat Endpoint (SSE)
  app.post('/api/conan/chat/stream', async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const body = req.body as {
      messages?: ChatTurn[];
      studentContext?: StudentContextPayload;
    };

    const turns = Array.isArray(body.messages) ? body.messages.slice(-10) : [];
    if (turns.length === 0) {
      res.status(400).json({ error: 'Please enter a message for Conan.' });
      return;
    }

    const contents = turns.map((turn) => ({
      role: turn.role === 'model' ? 'model' : 'user',
      parts: [{ text: String(turn.text || '').slice(0, 3500) }],
    }));
    const systemInstruction = buildConanSystemInstruction(body.studentContext);

    let clientClosed = false;
    res.on('close', () => {
      if (!res.writableEnded) {
        clientClosed = true;
      }
    });

    req.socket?.setNoDelay?.(true);
    res.socket?.setNoDelay?.(true);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();
    res.write(': connected\n\n');

    const sendEvent = (payload: Record<string, unknown>) => {
      if (!clientClosed && !res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    };

    let lastError: unknown;
    const models = getOrderedModels();
    for (let i = 0; i < models.length; i += 1) {
      const model = models[i];
      let emittedAnyChunk = false;

      try {
        const stream = await withTimeout(
          ai.models.generateContentStream({
            model,
            contents,
            config: buildModelConfig(model, { systemInstruction }) as never,
          }),
          i === 0 && models.length > 1 ? 4500 : 14000,
          `${model} stream`,
        );

        for await (const chunk of stream) {
          if (clientClosed) break;
          const piece = chunk.text ?? '';
          if (piece) {
            emittedAnyChunk = true;
            sendEvent({ chunk: piece });
          }
        }

        if (emittedAnyChunk || clientClosed) {
          sendEvent({ done: true, model });
          if (!res.writableEnded) res.end();
          return;
        }
        lastError = new Error('Empty stream response returned.');
      } catch (err) {
        lastError = err;
        console.error(`Conan stream error on ${model}:`, err);
        if (emittedAnyChunk || !isRetryableGeminiError(err)) {
          break;
        }
        markModelCooldown(model);
        await sleep(80);
      }
    }

    const friendly = formatFriendlyGeminiError(lastError);
    sendEvent({ error: friendly.message });
    if (!res.writableEnded) res.end();
  });

  // Conan Multi-turn Chat Endpoint (Standard JSON fallback)
  app.post('/api/conan/chat', async (req, res) => {
    try {
      const ai = getAiClient();
      if (!ai) {
        res.status(503).json({
          error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }

      const body = req.body as {
        messages?: ChatTurn[];
        studentContext?: StudentContextPayload;
      };

      const turns = Array.isArray(body.messages) ? body.messages.slice(-10) : [];
      if (turns.length === 0) {
        res.status(400).json({ error: 'Please enter a message for Conan.' });
        return;
      }

      const contents = turns.map((turn) => ({
        role: turn.role === 'model' ? 'model' : 'user',
        parts: [{ text: String(turn.text || '').slice(0, 3500) }],
      }));

      const { text, model } = await generateWithFallback(ai, contents, {
        systemInstruction: buildConanSystemInstruction(body.studentContext),
      });

      res.json({ reply: text, model });
    } catch (err) {
      console.error('Conan chat error:', err);
      const friendly = formatFriendlyGeminiError(err);
      res.status(friendly.status).json({ error: friendly.message });
    }
  });

  // Conan Structured CBSE Class 10 Quiz Generator (tailored to watched or active chapters/topics)
  app.post('/api/conan/quiz', async (req, res) => {
    try {
      const ai = getAiClient();
      if (!ai) {
        res.status(503).json({
          error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }

      const body = req.body as {
        subjectName?: string;
        chapterTitle?: string;
        keyTopics?: string[];
        fromWatchedTopic?: boolean;
        difficulty?: string;
      };

      const subjectName = String(body.subjectName || 'CBSE Class 10');
      const chapterTitle = String(body.chapterTitle || 'Board Practice');
      const topics = Array.isArray(body.keyTopics) ? body.keyTopics.join(', ') : '';
      const difficulty = String(body.difficulty || 'Board Exam Standard');

      const prompt = [
        `Generate a 4-question CBSE Class 10 (2026-27 NCERT syllabus) multiple-choice quiz.`,
        `Subject: ${subjectName}`,
        `Chapter: ${chapterTitle}`,
        topics ? `Key Syllabus Topics: ${topics}` : '',
        body.fromWatchedTopic
          ? 'This chapter was studied/watched by the student—focus tightly on conceptual checks and NCERT board competency questions from these topics.'
          : 'Focus on high-yield CBSE Class 10 board exam questions for this chapter.',
        `Difficulty: ${difficulty}.`,
        'Each question must have exactly 4 concise options, 1 accurate correctIndex (0 to 3), and a crisp 1-2 sentence explanation.',
      ]
        .filter(Boolean)
        .join('\n');

      const { text } = await generateWithFallback(ai, prompt, {
        systemInstruction:
          'You are Conan, an expert CBSE Class 10 Board Examiner. Output strictly valid JSON matching the schema.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            quizTitle: { type: Type.STRING },
            topicFocus: { type: Type.STRING },
            questions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  question: { type: Type.STRING },
                  options: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  correctIndex: { type: Type.INTEGER },
                  explanation: { type: Type.STRING },
                },
                required: ['question', 'options', 'correctIndex', 'explanation'],
              },
            },
          },
          required: ['quizTitle', 'topicFocus', 'questions'],
        },
      });

      const cleaned = text.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
      const parsed = JSON.parse(cleaned) as {
        quizTitle: string;
        topicFocus: string;
        questions: Array<{
          question: string;
          options: string[];
          correctIndex: number;
          explanation: string;
        }>;
      };

      if (!parsed || !Array.isArray(parsed.questions) || parsed.questions.length === 0) {
        res.status(502).json({ error: 'Quiz generation returned invalid data. Please retry.' });
        return;
      }

      parsed.questions = parsed.questions.map((q) => {
        const opts = Array.isArray(q.options) ? q.options.slice(0, 4) : [];
        const safeIndex =
          typeof q.correctIndex === 'number' && q.correctIndex >= 0 && q.correctIndex < opts.length
            ? q.correctIndex
            : 0;
        return {
          ...q,
          options: opts,
          correctIndex: safeIndex,
        };
      });

      res.json(parsed);
    } catch (err) {
      console.error('Conan quiz error:', err);
      const friendly = formatFriendlyGeminiError(err);
      res.status(friendly.status).json({ error: friendly.message });
    }
  });

  // Dynamic Sitemap & Robots endpoints (serves all 53 real Class 10 routes)
  app.get('/sitemap.xml', (req, res) => {
    const reqOrigin =
      process.env.APP_URL ||
      (req.get('host')?.includes('vercel.app')
        ? `https://${req.get('host')}`
        : PRODUCTION_SITE_ORIGIN);
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(generateSitemapXml(reqOrigin));
  });

  app.get('/robots.txt', (req, res) => {
    const reqOrigin =
      process.env.APP_URL ||
      (req.get('host')?.includes('vercel.app')
        ? `https://${req.get('host')}`
        : PRODUCTION_SITE_ORIGIN);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.send(
      `User-agent: Mediapartners-Google\nAllow: /\n\nUser-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${reqOrigin.replace(/\/+$/, '')}/sitemap.xml\n`,
    );
  });

  app.get('/ads.txt', (_req, res) => {
    const adsenseClientId =
      process.env.VITE_ADSENSE_CLIENT_ID ||
      process.env.ADSENSE_CLIENT_ID ||
      process.env.ADSENSE_PUBLISHER_ID ||
      DEFAULT_ADSENSE_CLIENT_ID;
    const body = generateAdsTxt(adsenseClientId);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    if (!body) {
      res.status(404).send('# AdSense publisher ID not configured.\n');
      return;
    }
    res.send(body);
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const distIndexPath = path.join(distDir, 'index.html');
    const baseDistHtml = fs.existsSync(distIndexPath)
      ? fs.readFileSync(distIndexPath, 'utf8')
      : null;

    app.use(express.static(distDir, { index: false, redirect: false }));
    app.get('*', (req, res) => {
      if (!baseDistHtml) {
        res.status(404).send('App build not found');
        return;
      }
      const route = parseLocationRoute(req.path);
      const status = route.view === 'not-found' ? 404 : 200;
      const adsenseClientId =
        process.env.VITE_ADSENSE_CLIENT_ID ||
        process.env.ADSENSE_CLIENT_ID ||
        process.env.ADSENSE_PUBLISHER_ID ||
        DEFAULT_ADSENSE_CLIENT_ID;
      const html = injectSeoIntoHtml(
        baseDistHtml,
        route,
        PRODUCTION_SITE_ORIGIN,
        adsenseClientId,
      );
      res.status(status).setHeader('Content-Type', 'text/html; charset=utf-8').send(html);
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`STUDYVERSE server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start STUDYVERSE server:', err);
  process.exit(1);
});
