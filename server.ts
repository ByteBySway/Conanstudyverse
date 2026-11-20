import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

function createAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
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

interface ChatTurn {
  role: 'user' | 'model';
  text: string;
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
}

function buildConanSystemInstruction(ctx?: StudentContextPayload): string {
  const watchedSummary =
    ctx?.watchedChapters && ctx.watchedChapters.length > 0
      ? ctx.watchedChapters.join(', ')
      : 'None marked yet';

  return [
    'You are Conan, the personal CBSE Class 10 (2026-27 rationalised NCERT syllabus) AI Board Exam Mentor, Doubt Solver, and Quiz Master on STUDYVERSE.',
    'Personality: Sharp, encouraging, concise, analytical, and strictly focused on CBSE Class 10 Mathematics, Science, and Social Science (History, Geography, Political Science, Economics), exam marking schemes, competency-based questions, case studies, NCERT key concepts, and study focus strategy.',
    'If a student asks about ranking or their standing, explain transparently how STUDYVERSE Conan Rank Score is computed from their real Watch Time, Focus Time, and Quiz Accuracy (no fake ranks).',
    `Current Student Snapshot -> Name: ${ctx?.name || 'Class 10 Scholar'} | Watch Time: ${ctx?.watchMinutes ?? 0} mins | Focus Time: ${ctx?.focusMinutes ?? 0} mins | Quizzes Completed: ${ctx?.quizzesCompleted ?? 0} | Accuracy: ${ctx?.quizAccuracy ?? 0}% | Rank Tier: ${ctx?.rankTier || 'Cadet Scholar'} (Score: ${ctx?.rankScore ?? 0}) | Watched Chapters: ${watchedSummary}.`,
    'Keep responses well-structured, exam-oriented, clear, and concise (under 240 words unless solving a multi-step NCERT derivation or numerical). Format formulas cleanly without noisy clutter.',
  ].join('\n');
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Conan Multi-turn Chat Endpoint
  app.post('/api/conan/chat', async (req, res) => {
    try {
      const ai = createAiClient();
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

      const turns = Array.isArray(body.messages) ? body.messages.slice(-14) : [];
      if (turns.length === 0) {
        res.status(400).json({ error: 'Please enter a message for Conan.' });
        return;
      }

      const contents = turns.map((turn) => ({
        role: turn.role === 'model' ? 'model' : 'user',
        parts: [{ text: String(turn.text || '').slice(0, 4000) }],
      }));

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents,
        config: {
          systemInstruction: buildConanSystemInstruction(body.studentContext),
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      const reply = (response.text ?? '').trim();
      if (!reply) {
        res.status(502).json({ error: 'Conan returned an empty response. Please try again.' });
        return;
      }

      res.json({ reply });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to reach Conan AI service.';
      console.error('Conan chat error:', err);
      res.status(500).json({ error: message });
    }
  });

  // Conan Structured CBSE Class 10 Quiz Generator (tailored to watched chapters/topics)
  app.post('/api/conan/quiz', async (req, res) => {
    try {
      const ai = createAiClient();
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
          ? 'This chapter was just watched by the student—focus tightly on conceptual checks and NCERT board competency questions from these topics.'
          : 'Focus on high-yield CBSE Class 10 board exam questions for this chapter.',
        `Difficulty: ${difficulty}.`,
        'Each question must have exactly 4 concise options, 1 accurate correctIndex (0 to 3), and a crisp 1-2 sentence explanation.',
      ]
        .filter(Boolean)
        .join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'You are Conan, an expert CBSE Class 10 Board Examiner. Output strictly valid JSON matching the schema.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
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
        },
      });

      const raw = (response.text ?? '').trim();
      const parsed = JSON.parse(raw) as {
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

      res.json(parsed);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to generate Conan quiz.';
      console.error('Conan quiz error:', err);
      res.status(500).json({ error: message });
    }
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
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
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
