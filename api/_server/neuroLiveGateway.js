import { GoogleGenAI, Modality, Type } from '@google/genai';
import express from 'express';
import { WebSocketServer } from 'ws';
import { verifyFirebaseIdToken } from './firebaseAdmin.js';
import { resolveLiveVoiceId } from './geminiLiveTtsBridge.js';

const LIVE_MODEL = 'gemini-4-live';
const WS_PATH = '/ws/neuro-live';
const MAX_PAYLOAD_BYTES = 1_500_000;
const MIN_VIDEO_FRAME_INTERVAL_MS = 750; // Adaptive background frame cap
const MIN_FORCED_FRAME_INTERVAL_MS = 220; // Never drop user-command fresh frames
const MAX_GUEST_SESSION_MS = 12 * 60_000;
const MAX_AUTH_SESSION_MS = 30 * 60_000;
const MAX_WS_CONNS_PER_MIN = 14;
const MAX_TEXT_MSGS_PER_MIN = 40;
const MAX_AUDIO_CHUNKS_PER_SEC = 65; // Supports low-latency 20ms AudioWorklet chunks
const SAMPLING_MODE = 'quantum_vector_adaptive';

const ipConnectionBuckets = new Map();

function checkIpRateLimit(ip) {
  const key = String(ip || 'unknown').slice(0, 64);
  const now = Date.now();
  const entry = ipConnectionBuckets.get(key) || { timestamps: [] };
  entry.timestamps = entry.timestamps.filter((t) => now - t < 60_000);
  if (entry.timestamps.length >= MAX_WS_CONNS_PER_MIN) {
    ipConnectionBuckets.set(key, entry);
    return false;
  }
  entry.timestamps.push(now);
  ipConnectionBuckets.set(key, entry);
  if (ipConnectionBuckets.size > 500) {
    for (const [k, v] of ipConnectionBuckets.entries()) {
      if (v.timestamps.length === 0 || now - v.timestamps[v.timestamps.length - 1] > 120_000) {
        ipConnectionBuckets.delete(k);
      }
    }
  }
  return true;
}

let liveAi = null;
let liveAiKey = '';

function getLiveAi() {
  const key = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim();
  if (!key) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  if (liveAi && liveAiKey === key) return liveAi;
  liveAi = new GoogleGenAI({
    apiKey: key,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
  liveAiKey = key;
  return liveAi;
}

function isAllowedWsOrigin(origin, reqHost) {
  if (!origin) return true; // Same-origin non-browser or local health checks
  const normalized = String(origin).trim().toLowerCase();
  if (
    normalized === 'https://conanstudy.co.in' ||
    normalized === 'https://www.conanstudy.co.in' ||
    normalized === 'https://conanverse.co.in' ||
    normalized === 'https://www.conanverse.co.in'
  ) {
    return true;
  }
  try {
    const parsed = new URL(normalized);
    if (reqHost && parsed.host.toLowerCase() === String(reqHost).toLowerCase()) {
      return true;
    }
    if (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') {
      return true;
    }
    const vercelUrl = (process.env.VERCEL_URL || '').trim().toLowerCase();
    if (vercelUrl && parsed.protocol === 'https:' && parsed.host.toLowerCase() === vercelUrl) {
      return true;
    }
    if (
      parsed.protocol === 'https:' &&
      (parsed.hostname.endsWith('.run.app') ||
        (parsed.hostname.endsWith('.vercel.app') &&
          (parsed.hostname.startsWith('conanstudyverse') ||
            parsed.hostname.startsWith('conanstudy'))))
    ) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

function normalizeLanguageLabel(language) {
  if (language === 'hi-IN' || language === 'hindi') return 'hindi';
  if (language === 'en-IN' || language === 'english') return 'english';
  return 'hinglish';
}

function buildMultimodalSystemInstruction({ language = 'hinglish', sourceKind = 'screen', steerNote = '' }) {
  const lang = normalizeLanguageLabel(language);
  const langDirective =
    lang === 'hindi'
      ? 'Respond in clear, warm, natural everyday Hindi with accurate technical terms when useful.'
      : lang === 'english'
        ? 'Respond in clear, natural, warm Indian English with concise spoken rhythm.'
        : 'Respond in natural Hinglish (seamless mix of Hindi and English) like a sharp, friendly mentor sitting right beside the user.';

  const sourceLine =
    sourceKind === 'camera'
      ? 'The user is streaming live camera video of a notebook, textbook, screen, or physical object.'
      : 'The user is sharing their live desktop/browser screen containing apps, documents, code, videos, or diagrams.';

  const steerLine = steerNote
    ? `Active user steering preference: ${String(steerNote).slice(0, 320)}`
    : '';

  return [
    'You are CONAN NEURO — a real-time multimodal desktop intelligence and visual mentor.',
    sourceLine,
    langDirective,
    'Core behavior:',
    '- Answer directly in natural, concise spoken phrases suitable for live conversation.',
    '- Actively inspect incoming video frames as the screen changes without asking the user to restart.',
    '- Whenever you explain or refer to a visible element, region, button, equation, line of code, diagram, or error on screen, CALL the draw_annotation tool with normalized coordinates (0.0 to 1.0 relative to the visible frame) so the user sees live visual pointers synchronized with your voice.',
    '- Clear outdated annotations with clear_annotations when moving to a new screen or unrelated concept.',
    '- When a mini flowchart, equation, concept summary, or graph helps clarify what is on screen, call show_visual_diagram.',
    '- NEVER tell the user you performed an action outside the browser or modified their OS silently. If an instruction asks for a sensitive or consequential action (deleting data, running destructive commands, submitting forms, sharing private info), ALWAYS call request_action_confirmation first and wait for explicit approval.',
    '- If the user interrupts or steers you mid-explanation, immediately drop the old thread, acknowledge briefly, keep relevant screen context, and follow the corrected instruction.',
    '- Never mention internal tool names or coordinate numbers awkwardly in speech unless asked.',
    steerLine,
  ]
    .filter(Boolean)
    .join('\n');
}

const LIVE_TOOLS = [
  {
    functionDeclarations: [
      {
        name: 'draw_annotation',
        description:
          'Draw a live synchronized visual annotation on top of the user shared screen or camera feed to highlight, circle, box, point to, or connect a visible element. Coordinates are normalized from 0.0 (top/left) to 1.0 (bottom/right).',
        parameters: {
          type: Type.OBJECT,
          properties: {
            type: {
              type: Type.STRING,
              enum: ['arrow', 'circle', 'rect', 'highlight', 'pointer', 'callout', 'step_marker'],
              description: 'Visual annotation shape.',
            },
            stepNumber: {
              type: Type.NUMBER,
              description: 'Optional numbered marker (1 to 20) when type is step_marker.',
            },
            x: {
              type: Type.NUMBER,
              description: 'Normalized horizontal start/center position (0 to 1).',
            },
            y: {
              type: Type.NUMBER,
              description: 'Normalized vertical start/center position (0 to 1).',
            },
            x2: {
              type: Type.NUMBER,
              description: 'Normalized end X for arrow (0 to 1).',
            },
            y2: {
              type: Type.NUMBER,
              description: 'Normalized end Y for arrow (0 to 1).',
            },
            w: {
              type: Type.NUMBER,
              description: 'Normalized width for rect/highlight/circle (0.03 to 0.95).',
            },
            h: {
              type: Type.NUMBER,
              description: 'Normalized height for rect/highlight (0.03 to 0.95).',
            },
            label: {
              type: Type.STRING,
              description: 'Short clear label displayed next to the annotation (max 48 chars).',
            },
            color: {
              type: Type.STRING,
              enum: ['blue', 'violet', 'emerald', 'sky', 'amber', 'rose'],
              description: 'Accent color token matching semantic role.',
            },
            durationMs: {
              type: Type.NUMBER,
              description: 'Optional display duration in ms (4000 to 30000).',
            },
          },
          required: ['type', 'x', 'y'],
        },
      },
      {
        name: 'clear_annotations',
        description: 'Clear previous on-screen annotations when moving to a new area or screen.',
        parameters: {
          type: Type.OBJECT,
          properties: {
            scope: {
              type: Type.STRING,
              enum: ['all', 'last'],
              description: 'Whether to clear all annotations or only the most recent one.',
            },
          },
          required: ['scope'],
        },
      },
      {
        name: 'show_visual_diagram',
        description:
          'Render a structured educational visual card (flowchart, equation, graph, or concept summary) alongside the live screen feed.',
        parameters: {
          type: Type.OBJECT,
          properties: {
            kind: {
              type: Type.STRING,
              enum: ['flowchart', 'equation', 'graph', 'concept'],
              description: 'Type of visual explanation card.',
            },
            title: {
              type: Type.STRING,
              description: 'Short title for the visual explanation card.',
            },
            summary: {
              type: Type.STRING,
              description: 'Concise explanation shown below the visual title.',
            },
            latex: {
              type: Type.STRING,
              description: 'Optional LaTeX formula when kind is equation.',
            },
            items: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Ordered step labels for flowchart or key points for concept.',
            },
            points: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  label: { type: Type.STRING },
                  value: { type: Type.NUMBER },
                },
                required: ['label', 'value'],
              },
              description: 'Optional numeric data points when kind is graph.',
            },
          },
          required: ['kind', 'title', 'summary'],
        },
      },
      {
        name: 'request_action_confirmation',
        description:
          'Ask the user for explicit approval before recommending or proceeding with any sensitive or consequential step.',
        parameters: {
          type: Type.OBJECT,
          properties: {
            actionTitle: {
              type: Type.STRING,
              description: 'Short title of the sensitive action requiring approval.',
            },
            description: {
              type: Type.STRING,
              description: 'Clear explanation of what will happen and any risk involved.',
            },
            riskLevel: {
              type: Type.STRING,
              enum: ['medium', 'high'],
              description: 'Risk level shown to the user.',
            },
          },
          required: ['actionTitle', 'description', 'riskLevel'],
        },
      },
    ],
  },
];

function safeSendJson(ws, payload) {
  if (!ws || ws.readyState !== 1) return;
  try {
    ws.send(JSON.stringify(payload));
  } catch {
    // ignore closed socket write
  }
}

function clamp01(value, fallback = 0.5) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(0.01, Math.min(0.99, num));
}

function sanitizeAnnotationArgs(args = {}) {
  const allowedTypes = new Set([
    'arrow',
    'circle',
    'rect',
    'highlight',
    'pointer',
    'callout',
    'step_marker',
  ]);
  const allowedColors = new Set(['blue', 'violet', 'emerald', 'sky', 'amber', 'rose']);
  const type = allowedTypes.has(args.type) ? args.type : 'pointer';
  const color = allowedColors.has(args.color) ? args.color : 'blue';
  const rawDur = Number(args.durationMs);
  const durationMs = Number.isFinite(rawDur)
    ? Math.max(3000, Math.min(45000, Math.round(rawDur)))
    : 12000;
  const rawStep = Number(args.stepNumber);
  const stepNumber = Number.isFinite(rawStep)
    ? Math.max(1, Math.min(20, Math.round(rawStep)))
    : undefined;

  return {
    type,
    stepNumber,
    x: clamp01(args.x, 0.5),
    y: clamp01(args.y, 0.5),
    x2: args.x2 !== undefined ? clamp01(args.x2, 0.65) : undefined,
    y2: args.y2 !== undefined ? clamp01(args.y2, 0.5) : undefined,
    w: args.w !== undefined ? Math.max(0.03, Math.min(0.95, Number(args.w) || 0.16)) : undefined,
    h: args.h !== undefined ? Math.max(0.03, Math.min(0.95, Number(args.h) || 0.1)) : undefined,
    label: typeof args.label === 'string' ? args.label.trim().slice(0, 64) : '',
    color,
    durationMs,
  };
}

function sanitizeDiagramArgs(args = {}) {
  const allowedKinds = new Set(['flowchart', 'equation', 'graph', 'concept']);
  const kind = allowedKinds.has(args.kind) ? args.kind : 'concept';
  const items = Array.isArray(args.items)
    ? args.items
        .map((s) => String(s || '').trim().slice(0, 120))
        .filter(Boolean)
        .slice(0, 8)
    : undefined;
  const points = Array.isArray(args.points)
    ? args.points
        .map((pt) => ({
          label: String(pt?.label || '').trim().slice(0, 24),
          value: Number(pt?.value),
        }))
        .filter((pt) => pt.label && Number.isFinite(pt.value))
        .slice(0, 12)
    : undefined;

  return {
    kind,
    title: String(args.title || 'Visual Explanation').trim().slice(0, 80),
    summary: String(args.summary || '').trim().slice(0, 280),
    latex: typeof args.latex === 'string' ? args.latex.trim().slice(0, 240) : undefined,
    items,
    points,
  };
}

/**
 * Attaches the real-time CONAN NEURO Live WebSocket gateway at /ws/neuro-live.
 * Reuses the existing HTTP server on port 3000 without interfering with Vite or REST routes.
 */
export function attachNeuroLiveWebSocket(httpServer) {
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: MAX_PAYLOAD_BYTES,
    perMessageDeflate: false, // Zero zlib CPU overhead on PCM audio & JPEG frames
  });

  httpServer.on('upgrade', (req, socket, head) => {
    try {
      const host = req.headers.host || 'localhost';
      const url = new URL(req.url || '/', `http://${host}`);
      if (url.pathname !== WS_PATH) {
        return; // Leave other upgrade paths (if any) untouched
      }
      if (!isAllowedWsOrigin(req.headers.origin, host)) {
        socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
        socket.destroy();
        return;
      }
      const clientIp = req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.socket?.remoteAddress || 'local';
      if (!checkIpRateLimit(clientIp)) {
        socket.write('HTTP/1.1 429 Too Many Requests\r\n\r\n');
        socket.destroy();
        return;
      }
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req, url);
      });
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', (ws) => {
    let liveSession = null;
    let isClosing = false;
    let sessionReady = false;
    let currentLanguage = 'hinglish';
    let currentSourceKind = 'screen';
    let currentEpoch = 0;
    let lastVideoFrameAt = 0;
    let lastFrameHash = '';
    let frameCount = 0;
    let framesSkipped = 0;
    let startGeneration = 0;
    let audioChunksIn = 0;
    let audioChunksOut = 0;
    let textWindowTimestamps = [];
    let audioWindowStart = Date.now();
    let audioWindowCount = 0;
    let sessionTimer = null;
    let authUser = null;
    let pendingConfirmations = new Map();

    const cleanupSession = () => {
      if (sessionTimer) {
        clearTimeout(sessionTimer);
        sessionTimer = null;
      }
      pendingConfirmations.clear();
      sessionReady = false;
      lastFrameHash = '';
      if (liveSession) {
        try {
          liveSession.close();
        } catch {
          // ignore
        }
        liveSession = null;
      }
    };

    const handleLiveMessage = (msg) => {
      if (isClosing || ws.readyState !== 1) return;

      // Audio / text parts from serverContent
      const sc = msg?.serverContent;
      if (sc?.interrupted) {
        safeSendJson(ws, {
          type: 'interrupted',
          epoch: currentEpoch,
          ts: Date.now(),
        });
      }

      if (sc?.modelTurn?.parts) {
        for (const part of sc.modelTurn.parts) {
          if (part?.inlineData?.data && String(part.inlineData.mimeType || '').startsWith('audio/')) {
            audioChunksOut += 1;
            safeSendJson(ws, {
              type: 'audio',
              data: part.inlineData.data,
              mimeType: part.inlineData.mimeType,
              epoch: currentEpoch,
            });
          }
          if (part?.text) {
            safeSendJson(ws, {
              type: 'output_transcript',
              text: part.text,
              final: false,
              epoch: currentEpoch,
            });
          }
        }
      }

      if (sc?.inputTranscription?.text) {
        safeSendJson(ws, {
          type: 'input_transcript',
          text: sc.inputTranscription.text,
          final: Boolean(sc.inputTranscription.finished),
          epoch: currentEpoch,
        });
      }

      if (sc?.outputTranscription?.text) {
        safeSendJson(ws, {
          type: 'output_transcript',
          text: sc.outputTranscription.text,
          final: Boolean(sc.outputTranscription.finished),
          epoch: currentEpoch,
        });
      }

      if (sc?.turnComplete) {
        safeSendJson(ws, {
          type: 'turn_complete',
          epoch: currentEpoch,
          ts: Date.now(),
        });
      }

      // Real-time tool calls driving screen annotations, diagrams, and confirmations
      const toolCall = msg?.toolCall;
      if (toolCall?.functionCalls && Array.isArray(toolCall.functionCalls)) {
        const functionResponses = [];

        for (const fc of toolCall.functionCalls) {
          const id = fc.id || `call-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
          const name = fc.name;
          const args = fc.args || {};

          if (name === 'draw_annotation') {
            const annotation = {
              id: `ann-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
              ...sanitizeAnnotationArgs(args),
              createdAt: Date.now(),
              epoch: currentEpoch,
            };
            safeSendJson(ws, { type: 'annotation_add', annotation });
            functionResponses.push({
              id,
              name,
              response: { result: 'Annotation rendered on user screen overlay.' },
            });
          } else if (name === 'clear_annotations') {
            const scope = args.scope === 'last' ? 'last' : 'all';
            safeSendJson(ws, { type: 'annotation_clear', scope, epoch: currentEpoch });
            functionResponses.push({
              id,
              name,
              response: { result: `Cleared ${scope} annotations.` },
            });
          } else if (name === 'show_visual_diagram') {
            const diagram = {
              id: `diag-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
              ...sanitizeDiagramArgs(args),
              createdAt: Date.now(),
              epoch: currentEpoch,
            };
            safeSendJson(ws, { type: 'diagram_show', diagram });
            functionResponses.push({
              id,
              name,
              response: { result: 'Visual diagram displayed in companion deck.' },
            });
          } else if (name === 'request_action_confirmation') {
            const reqId = `confirm-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
            const prompt = {
              id: reqId,
              callId: id,
              actionTitle: String(args.actionTitle || 'Confirm action').trim().slice(0, 80),
              description: String(args.description || 'Please confirm before proceeding.').trim().slice(0, 320),
              riskLevel: args.riskLevel === 'high' ? 'high' : 'medium',
              createdAt: Date.now(),
            };
            pendingConfirmations.set(reqId, prompt);
            safeSendJson(ws, { type: 'confirmation_request', prompt });
            // Wait for user's explicit decision before sending tool response!
          } else {
            functionResponses.push({
              id,
              name,
              response: { error: `Unknown tool: ${String(name)}` },
            });
          }
        }

        if (functionResponses.length > 0 && liveSession) {
          try {
            liveSession.sendToolResponse({ functionResponses });
          } catch (err) {
            console.warn('[NeuroLive] sendToolResponse error:', err?.message || err);
          }
        }
      }
    };

    const startGeminiLive = async (payload) => {
      cleanupSession();
      const myGen = ++startGeneration;

      currentLanguage = normalizeLanguageLabel(payload.language);
      currentSourceKind = payload.sourceKind === 'camera' ? 'camera' : 'screen';
      const voiceName = resolveLiveVoiceId(payload.voiceId, payload.fallbackVoice);
      const proactive = payload.proactiveVision !== false;

      if (typeof payload.idToken === 'string' && payload.idToken.trim()) {
        try {
          authUser = await verifyFirebaseIdToken(payload.idToken.trim());
        } catch {
          authUser = null;
        }
      }
      if (isClosing || myGen !== startGeneration) return;

      let ai;
      try {
        ai = getLiveAi();
      } catch (err) {
        safeSendJson(ws, {
          type: 'error',
          code: 'SERVER_CONFIG',
          message: err?.message || 'Gemini Live API key is not configured on the server.',
        });
        return;
      }

      const systemInstruction = buildMultimodalSystemInstruction({
        language: currentLanguage,
        sourceKind: currentSourceKind,
        steerNote: payload.steerNote || '',
      });

      const baseConfig = {
        responseModalities: [Modality.AUDIO],
        inputAudioTranscription: {},
        outputAudioTranscription: {},
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName },
          },
        },
        tools: LIVE_TOOLS,
        systemInstruction,
      };

      const callbacks = {
        onmessage: handleLiveMessage,
        onerror: (err) => {
          console.warn('[NeuroLive] Gemini Live error:', err?.message || err);
          safeSendJson(ws, {
            type: 'error',
            code: 'GEMINI_LIVE_ERROR',
            message: err?.message || 'Live AI stream encountered an error.',
          });
        },
        onclose: (event) => {
          sessionReady = false;
          if (!isClosing) {
            safeSendJson(ws, {
              type: 'session_closed',
              code: event?.code || 1000,
              reason: event?.reason || 'Live session ended.',
            });
          }
        },
      };

      try {
        const configWithProactivity = proactive
          ? { ...baseConfig, proactivity: { proactiveAudio: true, proactiveVideo: true } }
          : baseConfig;
        const candidateSession = await ai.live.connect({
          model: LIVE_MODEL,
          config: configWithProactivity,
          callbacks,
        });
        if (isClosing || myGen !== startGeneration) {
          try {
            candidateSession.close();
          } catch {
            // ignore
          }
          return;
        }
        liveSession = candidateSession;
      } catch (firstErr) {
        if (isClosing || myGen !== startGeneration) return;
        // Fallback retry without proactivity if endpoint rejects proactiveVideo
        console.warn('[NeuroLive] Retrying without proactivity:', firstErr?.message || firstErr);
        try {
          const fallbackSession = await ai.live.connect({
            model: LIVE_MODEL,
            config: baseConfig,
            callbacks,
          });
          if (isClosing || myGen !== startGeneration) {
            try {
              fallbackSession.close();
            } catch {
              // ignore
            }
            return;
          }
          liveSession = fallbackSession;
        } catch (secondErr) {
          console.error('[NeuroLive] Failed to open Gemini Live session:', secondErr?.message || secondErr);
          safeSendJson(ws, {
            type: 'error',
            code: 'CONNECT_FAILED',
            message: secondErr?.message || 'Unable to connect to real-time Gemini Live session.',
          });
          return;
        }
      }

      sessionReady = true;
      const maxMs = authUser ? MAX_AUTH_SESSION_MS : MAX_GUEST_SESSION_MS;
      sessionTimer = setTimeout(() => {
        safeSendJson(ws, {
          type: 'error',
          code: 'SESSION_LIMIT',
          message: 'Maximum live session duration reached. Start a new live session to continue.',
        });
        cleanupSession();
      }, maxMs);
      if (typeof sessionTimer.unref === 'function') sessionTimer.unref();

      safeSendJson(ws, {
        type: 'ready',
        model: LIVE_MODEL,
        voiceName,
        language: currentLanguage,
        sourceKind: currentSourceKind,
        authenticated: Boolean(authUser),
        maxDurationMs: maxMs,
        proactiveVision: proactive,
        samplingMode: SAMPLING_MODE,
      });
    };

    ws.on('message', async (raw) => {
      if (isClosing) return;
      let msg;
      try {
        msg = JSON.parse(raw.toString('utf8'));
      } catch {
        safeSendJson(ws, { type: 'error', code: 'BAD_JSON', message: 'Invalid message format.' });
        return;
      }

      if (!msg || typeof msg.type !== 'string') return;

      if (msg.type === 'ping') {
        safeSendJson(ws, { type: 'pong', ts: Date.now() });
        return;
      }

      if (msg.type === 'start') {
        await startGeminiLive(msg);
        return;
      }

      if (msg.type === 'stop') {
        cleanupSession();
        safeSendJson(ws, { type: 'session_closed', code: 1000, reason: 'Stopped by user.' });
        return;
      }

      if (!liveSession || !sessionReady) {
        return;
      }

      try {
        if (msg.type === 'audio' && typeof msg.data === 'string' && msg.data.length > 0) {
          const now = Date.now();
          if (now - audioWindowStart > 1000) {
            audioWindowStart = now;
            audioWindowCount = 0;
          }
          audioWindowCount += 1;
          if (audioWindowCount > MAX_AUDIO_CHUNKS_PER_SEC) {
            return;
          }
          audioChunksIn += 1;
          liveSession.sendRealtimeInput({
            audio: {
              data: msg.data,
              mimeType: 'audio/pcm;rate=16000',
            },
          });
        } else if (msg.type === 'video_frame' && typeof msg.data === 'string' && msg.data.length > 0) {
          const now = Date.now();
          const minGap = msg.force === true ? MIN_FORCED_FRAME_INTERVAL_MS : MIN_VIDEO_FRAME_INTERVAL_MS;
          if (now - lastVideoFrameAt < minGap) {
            framesSkipped += 1;
            return;
          }
          const incomingHash = typeof msg.frameHash === 'string' ? msg.frameHash.trim().slice(0, 32) : '';
          if (
            msg.force !== true &&
            incomingHash.length === 16 &&
            incomingHash === lastFrameHash &&
            now - lastVideoFrameAt < 5000
          ) {
            framesSkipped += 1;
            return;
          }
          lastVideoFrameAt = now;
          lastFrameHash = incomingHash;
          frameCount += 1;
          liveSession.sendRealtimeInput({
            video: {
              data: msg.data,
              mimeType: 'image/jpeg',
            },
          });
          if (msg.tabChanged === true && typeof liveSession.sendContextUpdate === 'function') {
            try {
              liveSession.sendContextUpdate({
                systemInstruction: buildMultimodalSystemInstruction({
                  language: currentLanguage,
                  sourceKind: currentSourceKind,
                  steerNote: 'The user just switched tabs or screen content dramatically. Refresh context from the newest frame and clear stale annotations.',
                }),
              });
            } catch {
              // ignore if unsupported
            }
          }
          safeSendJson(ws, { type: 'frame_ack', frameCount, framesSkipped, ts: now });
        } else if (msg.type === 'text' && typeof msg.text === 'string' && msg.text.trim()) {
          const now = Date.now();
          textWindowTimestamps = textWindowTimestamps.filter((t) => now - t < 60_000);
          if (textWindowTimestamps.length >= MAX_TEXT_MSGS_PER_MIN) {
            safeSendJson(ws, {
              type: 'error',
              code: 'RATE_LIMITED',
              message: 'Too many messages sent in a short window. Please wait a few seconds.',
            });
            return;
          }
          textWindowTimestamps.push(now);
          liveSession.sendRealtimeInput({
            text: msg.text.trim().slice(0, 1400),
          });
        } else if (msg.type === 'interrupt') {
          currentEpoch += 1;
          safeSendJson(ws, { type: 'interrupted', epoch: currentEpoch, ts: Date.now() });
          if (typeof msg.steerText === 'string' && msg.steerText.trim()) {
            const steerClean = msg.steerText.trim().slice(0, 800);
            // Single atomic upstream steer turn for minimal round-trip delay
            liveSession.sendRealtimeInput({
              text: `[INTERRUPT & STEER] Stop the previous explanation immediately and follow this corrected instruction while keeping current screen context: ${steerClean}`,
            });
          }
        } else if (msg.type === 'context_update') {
          if (msg.language) currentLanguage = normalizeLanguageLabel(msg.language);
          if (msg.sourceKind === 'camera' || msg.sourceKind === 'screen') {
            currentSourceKind = msg.sourceKind;
          }
          if (typeof liveSession.sendContextUpdate === 'function') {
            liveSession.sendContextUpdate({
              systemInstruction: buildMultimodalSystemInstruction({
                language: currentLanguage,
                sourceKind: currentSourceKind,
                steerNote: msg.note || '',
              }),
            });
          }
        } else if (msg.type === 'confirmation_response' && typeof msg.id === 'string') {
          const pending = pendingConfirmations.get(msg.id);
          if (pending) {
            pendingConfirmations.delete(msg.id);
            const approved = Boolean(msg.approved);
            liveSession.sendToolResponse({
              functionResponses: [
                {
                  id: pending.callId,
                  name: 'request_action_confirmation',
                  response: {
                    approved,
                    userDecision: approved
                      ? 'User explicitly APPROVED this action.'
                      : 'User DECLINED this action. Do not proceed with it.',
                  },
                },
              ],
            });
          }
        }
      } catch (err) {
        console.warn('[NeuroLive] Forward error:', err?.message || err);
        safeSendJson(ws, {
          type: 'error',
          code: 'STREAM_SEND_ERROR',
          message: err?.message || 'Failed to send media to Gemini Live session.',
        });
      }
    });

    ws.on('close', () => {
      isClosing = true;
      cleanupSession();
    });

    ws.on('error', () => {
      isClosing = true;
      cleanupSession();
    });

    safeSendJson(ws, {
      type: 'connected',
      path: WS_PATH,
      model: LIVE_MODEL,
      ts: Date.now(),
      stats: { frameCount, audioChunksIn, audioChunksOut },
    });
  });

  console.log(`[CONAN NEURO] Real-time multimodal WebSocket gateway mounted at ${WS_PATH}`);
  return wss;
}

const HTTP_FALLBACK_MODEL = 'gemini-3.1-flash-lite';
const HTTP_CMD_WINDOW_MS = 60_000;
const HTTP_CMD_MAX_PER_MIN = 35;
const httpCmdBuckets = new Map();

function checkHttpCmdRateLimit(ip) {
  const key = String(ip || 'unknown').slice(0, 64);
  const now = Date.now();
  const list = (httpCmdBuckets.get(key) || []).filter((t) => now - t < HTTP_CMD_WINDOW_MS);
  if (list.length >= HTTP_CMD_MAX_PER_MIN) {
    httpCmdBuckets.set(key, list);
    return false;
  }
  list.push(now);
  httpCmdBuckets.set(key, list);
  if (httpCmdBuckets.size > 400) {
    for (const [k, v] of httpCmdBuckets.entries()) {
      if (v.length === 0 || now - v[v.length - 1] > 120_000) {
        httpCmdBuckets.delete(k);
      }
    }
  }
  return true;
}

/**
 * Real HTTP multimodal fallback router (/api/neuro/live-command).
 * Automatically used whenever a reverse proxy (e.g. preview iframe or serverless host)
 * blocks or closes the /ws/neuro-live WebSocket upgrade, ensuring live commands,
 * screen vision, annotations, and diagrams always work reliably.
 */
export function createNeuroHttpFallbackRouter() {
  const router = express.Router();

  router.post('/neuro/live-command', async (req, res) => {
    const clientIp =
      req.headers['x-forwarded-for']?.split(',')[0]?.trim() ||
      req.socket?.remoteAddress ||
      'local';
    if (!checkHttpCmdRateLimit(clientIp)) {
      res.status(429).json({
        ok: false,
        error: 'Too many live commands in a short window. Please wait a few seconds.',
      });
      return;
    }

    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 1800) : '';
    if (!prompt) {
      res.status(400).json({ ok: false, error: 'Please provide a command prompt.' });
      return;
    }

    const language = normalizeLanguageLabel(body.language);
    const sourceKind = body.sourceKind === 'camera' ? 'camera' : 'screen';
    const rawImage =
      typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
    const imageBase64 = rawImage.startsWith('data:')
      ? rawImage.slice(rawImage.indexOf(',') + 1)
      : rawImage;
    const history = Array.isArray(body.history)
      ? body.history
          .slice(-6)
          .map((h) => ({
            role: h?.role === 'assistant' ? 'CONAN' : 'User',
            text: String(h?.text || '').trim().slice(0, 300),
          }))
          .filter((h) => h.text)
      : [];

    let ai;
    try {
      ai = getLiveAi();
    } catch (err) {
      res.status(503).json({
        ok: false,
        error: err?.message || 'AI service is not configured on the server.',
      });
      return;
    }

    const startedAt = Date.now();
    const historyBlock =
      history.length > 0
        ? `Recent context:\n${history.map((h) => `${h.role}: ${h.text}`).join('\n')}`
        : '';

    const systemInstruction = [
      buildMultimodalSystemInstruction({ language, sourceKind }),
      'Respond strictly with a single JSON object matching this exact schema:',
      '{ "reply": string, "annotations": Array<{ "type": "arrow"|"circle"|"rect"|"highlight"|"pointer"|"callout"|"step_marker", "stepNumber"?: number, "x": number, "y": number, "x2"?: number, "y2"?: number, "w"?: number, "h"?: number, "label"?: string, "color"?: "blue"|"violet"|"emerald"|"sky"|"amber"|"rose" }>, "diagram"?: { "kind": "flowchart"|"equation"|"graph"|"concept", "title": string, "summary": string, "latex"?: string, "items"?: string[], "points"?: Array<{ "label": string, "value": number }> } }',
      'Rules: Keep "reply" natural, crisp, and directly helpful (2-4 spoken sentences). Only include annotations when pointing to a visible screen region. Only include diagram when a visual card genuinely clarifies the concept.',
    ].join('\n');

    const parts = [];
    if (imageBase64 && imageBase64.length > 100 && imageBase64.length < 1_800_000) {
      parts.push({
        inlineData: {
          mimeType: 'image/jpeg',
          data: imageBase64,
        },
      });
    }
    parts.push({
      text: [historyBlock, `User command: ${prompt}`].filter(Boolean).join('\n\n'),
    });

    try {
      const response = await ai.models.generateContent({
        model: HTTP_FALLBACK_MODEL,
        contents: [{ role: 'user', parts }],
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          temperature: 0.4,
          maxOutputTokens: 900,
        },
      });

      const rawText = String(response?.text || '').trim();
      let parsed = null;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        const startIdx = rawText.indexOf('{');
        const endIdx = rawText.lastIndexOf('}');
        if (startIdx >= 0 && endIdx > startIdx) {
          try {
            parsed = JSON.parse(rawText.slice(startIdx, endIdx + 1));
          } catch {
            parsed = null;
          }
        }
      }

      const reply =
        parsed && typeof parsed.reply === 'string' && parsed.reply.trim()
          ? parsed.reply.trim().slice(0, 1400)
          : rawText.slice(0, 1400) || 'I could not read a clear response. Please try again.';

      const rawAnns = Array.isArray(parsed?.annotations) ? parsed.annotations.slice(0, 4) : [];
      const annotations = rawAnns.map((a) => ({
        id: `ann-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        ...sanitizeAnnotationArgs(a),
        createdAt: Date.now(),
      }));

      const diagram =
        parsed?.diagram && typeof parsed.diagram === 'object' && parsed.diagram.title
          ? {
              id: `diag-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
              ...sanitizeDiagramArgs(parsed.diagram),
              createdAt: Date.now(),
            }
          : null;

      res.setHeader('Cache-Control', 'no-store');
      res.status(200).json({
        ok: true,
        model: HTTP_FALLBACK_MODEL,
        transport: 'http',
        reply,
        annotations,
        diagram,
        latencyMs: Math.max(1, Date.now() - startedAt),
      });
    } catch (err) {
      const safeMsg = String(err?.message || err || 'Live command request failed.')
        .replace(/AIza[0-9A-Za-z_-]+/g, '[REDACTED]')
        .slice(0, 220);
      console.error('[CONAN NEURO HTTP FALLBACK ERROR]', safeMsg);
      res.status(502).json({
        ok: false,
        error: safeMsg,
      });
    }
  });

  return router;
}
