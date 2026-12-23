import { NeuroDecisionEngine } from './NeuroDecisionEngine';

export type VoiceCommandIntent =
  | 'explain'
  | 'solve'
  | 'summarize'
  | 'highlight'
  | 'diagram'
  | 'stop_speech'
  | 'stop_session'
  | 'repeat'
  | 'mode_guide'
  | 'mode_dry_run'
  | 'mode_live'
  | 'clear_annotations'
  | 'pause_session'
  | 'resume_session'
  | 'mute_mic'
  | 'unmute_mic'
  | 'show_preview'
  | 'hide_preview'
  | 'general';

export interface ParsedVoiceCommand {
  rawTranscript: string;
  cleanedCommand: string;
  wakeWordDetected: boolean;
  intent: VoiceCommandIntent;
  actionLabel: string;
  shouldCaptureFreshFrame: boolean;
  enrichedPrompt: string;
  ts: number;
}

const WAKE_WORD_PREFIX_RE = /^(?:hey\s+|ok\s+|okay\s+|hi\s+|sun\s+|suno\s+)?conan(?:\s+neuro)?[,:\s-]*/i;
const MODE_DRY_RUN_RE = /\b(dry[\s-]?run(?:\s+mode)?|preview\s+mode|safe\s+mode|plan\s+only)\b/i;
const MODE_GUIDE_RE = /\b(guide\s+mode|teacher\s+mode|explain\s+only)\b/i;
const MODE_LIVE_RE = /\b(live\s+mode|duplex\s+mode|switch\s+to\s+live)\b/i;
const CLEAR_MARKS_RE = /\b(clear\s+(?:screen|marks?|annotations?|highlights?)|saaf\s+karo|hatao)\b/i;
const PAUSE_SESSION_RE = /\b(pause\s+sharing|pause\s+screen|pause\s+vision)\b/i;
const RESUME_SESSION_RE = /\b(resume\s+sharing|resume\s+screen|resume\s+vision|continue\s+watching)\b/i;
const MUTE_MIC_RE = /\b(mute\s+mic(?:rophone)?|mute\s+yourself|mic\s+off)\b/i;
const UNMUTE_MIC_RE = /\b(unmute\s+mic(?:rophone)?|mic\s+on)\b/i;
const SHOW_PREVIEW_RE = /\b(show\s+preview|open\s+preview|screen\s+preview)\b/i;
const HIDE_PREVIEW_RE = /\b(hide\s+preview|close\s+preview|collapse\s+notch)\b/i;
const STOP_SESSION_RE = /\b(stop session|end session|stop sharing|turn off|band karo|session band)\b/i;
const STOP_SPEECH_RE = /^(?:stop|wait|pause|hold on|quiet|silence|ruk|ruko|chup)(?:\s+now|\s+please|\s+talking)?[.!?]*$/i;
const REPEAT_RE = /\b(repeat|say that again|again please|dobara|phir se|fir se|repeat that)\b/i;
const DIAGRAM_RE = /\b(create a diagram|draw a diagram|make a diagram|diagram|flowchart|mind ?map|graph|chart|visual)\b/i;
const HIGHLIGHT_RE = /\b(highlight|point|circle|arrow|box|mark|important section|show me where|kahan|kidhar)\b/i;
const SUMMARIZE_RE = /\b(summarize|summarise|summary|tldr|tl;dr|key points|overview|saar)\b/i;
const SOLVE_RE = /\b(solve|calculate|answer|find the value|solution|prove|derive|evaluate|hal karo)\b/i;
const EXPLAIN_RE = /\b(explain|teach|what is this|what does this mean|how does|samjhao|samjha|batao)\b/i;

/**
 * Pure parser converting a real SpeechRecognition transcript (or typed command)
 * into a structured intent + screen-grounded prompt directive.
 * Never returns simulated/canned answers — all real replies come from Gemini Live.
 */
export function parseVoiceCommand(
  rawTranscript: string,
  options?: { lastAssistantText?: string; decisionEngine?: NeuroDecisionEngine },
): ParsedVoiceCommand | null {
  const trimmed = rawTranscript.replace(/\s+/g, ' ').trim();
  if (!trimmed || trimmed.length < 2) return null;

  const wakeWordDetected = WAKE_WORD_PREFIX_RE.test(trimmed);
  const cleanedCommand = wakeWordDetected
    ? trimmed.replace(WAKE_WORD_PREFIX_RE, '').trim()
    : trimmed;

  if (!cleanedCommand) return null;

  const now = Date.now();

  if (STOP_SESSION_RE.test(cleanedCommand)) {
    return {
      rawTranscript: trimmed,
      cleanedCommand,
      wakeWordDetected,
      intent: 'stop_session',
      actionLabel: 'End Session',
      shouldCaptureFreshFrame: false,
      enrichedPrompt: cleanedCommand,
      ts: now,
    };
  }

  if (STOP_SPEECH_RE.test(cleanedCommand)) {
    return {
      rawTranscript: trimmed,
      cleanedCommand,
      wakeWordDetected,
      intent: 'stop_speech',
      actionLabel: 'Interrupt',
      shouldCaptureFreshFrame: false,
      enrichedPrompt: cleanedCommand,
      ts: now,
    };
  }

  if (MODE_DRY_RUN_RE.test(cleanedCommand)) {
    return {
      rawTranscript: trimmed,
      cleanedCommand,
      wakeWordDetected,
      intent: 'mode_dry_run',
      actionLabel: 'Dry-Run Mode',
      shouldCaptureFreshFrame: false,
      enrichedPrompt: cleanedCommand,
      ts: now,
    };
  }

  if (MODE_GUIDE_RE.test(cleanedCommand)) {
    return {
      rawTranscript: trimmed,
      cleanedCommand,
      wakeWordDetected,
      intent: 'mode_guide',
      actionLabel: 'Guide Mode',
      shouldCaptureFreshFrame: false,
      enrichedPrompt: cleanedCommand,
      ts: now,
    };
  }

  if (MODE_LIVE_RE.test(cleanedCommand)) {
    return {
      rawTranscript: trimmed,
      cleanedCommand,
      wakeWordDetected,
      intent: 'mode_live',
      actionLabel: 'Live Mode',
      shouldCaptureFreshFrame: false,
      enrichedPrompt: cleanedCommand,
      ts: now,
    };
  }

  if (CLEAR_MARKS_RE.test(cleanedCommand)) {
    return {
      rawTranscript: trimmed,
      cleanedCommand,
      wakeWordDetected,
      intent: 'clear_annotations',
      actionLabel: 'Clear Marks',
      shouldCaptureFreshFrame: false,
      enrichedPrompt: cleanedCommand,
      ts: now,
    };
  }

  if (PAUSE_SESSION_RE.test(cleanedCommand)) {
    return {
      rawTranscript: trimmed,
      cleanedCommand,
      wakeWordDetected,
      intent: 'pause_session',
      actionLabel: 'Pause Screen',
      shouldCaptureFreshFrame: false,
      enrichedPrompt: cleanedCommand,
      ts: now,
    };
  }

  if (RESUME_SESSION_RE.test(cleanedCommand)) {
    return {
      rawTranscript: trimmed,
      cleanedCommand,
      wakeWordDetected,
      intent: 'resume_session',
      actionLabel: 'Resume Screen',
      shouldCaptureFreshFrame: false,
      enrichedPrompt: cleanedCommand,
      ts: now,
    };
  }

  if (MUTE_MIC_RE.test(cleanedCommand)) {
    return {
      rawTranscript: trimmed,
      cleanedCommand,
      wakeWordDetected,
      intent: 'mute_mic',
      actionLabel: 'Mute Mic',
      shouldCaptureFreshFrame: false,
      enrichedPrompt: cleanedCommand,
      ts: now,
    };
  }

  if (UNMUTE_MIC_RE.test(cleanedCommand)) {
    return {
      rawTranscript: trimmed,
      cleanedCommand,
      wakeWordDetected,
      intent: 'unmute_mic',
      actionLabel: 'Unmute Mic',
      shouldCaptureFreshFrame: false,
      enrichedPrompt: cleanedCommand,
      ts: now,
    };
  }

  if (SHOW_PREVIEW_RE.test(cleanedCommand)) {
    return {
      rawTranscript: trimmed,
      cleanedCommand,
      wakeWordDetected,
      intent: 'show_preview',
      actionLabel: 'Show Preview',
      shouldCaptureFreshFrame: false,
      enrichedPrompt: cleanedCommand,
      ts: now,
    };
  }

  if (HIDE_PREVIEW_RE.test(cleanedCommand)) {
    return {
      rawTranscript: trimmed,
      cleanedCommand,
      wakeWordDetected,
      intent: 'hide_preview',
      actionLabel: 'Hide Preview',
      shouldCaptureFreshFrame: false,
      enrichedPrompt: cleanedCommand,
      ts: now,
    };
  }

  if (REPEAT_RE.test(cleanedCommand)) {
    const prev = options?.lastAssistantText?.trim();
    return {
      rawTranscript: trimmed,
      cleanedCommand,
      wakeWordDetected,
      intent: 'repeat',
      actionLabel: 'Repeat',
      shouldCaptureFreshFrame: false,
      enrichedPrompt: prev
        ? `Please repeat and clarify your previous explanation concisely in natural speech. Previous context: "${prev.slice(0, 420)}"`
        : 'Please repeat your last explanation clearly.',
      ts: now,
    };
  }

  if (DIAGRAM_RE.test(cleanedCommand)) {
    return {
      rawTranscript: trimmed,
      cleanedCommand,
      wakeWordDetected,
      intent: 'diagram',
      actionLabel: 'Diagram',
      shouldCaptureFreshFrame: true,
      enrichedPrompt: `${cleanedCommand}\n[Create a clear structured diagram/flowchart/equation visual synced with the current shared screen and explain it step by step.]`,
      ts: now,
    };
  }

  if (HIGHLIGHT_RE.test(cleanedCommand)) {
    return {
      rawTranscript: trimmed,
      cleanedCommand,
      wakeWordDetected,
      intent: 'highlight',
      actionLabel: 'Highlight',
      shouldCaptureFreshFrame: true,
      enrichedPrompt: `${cleanedCommand}\n[Inspect the current shared screen and draw precise highlight boxes, arrows, circles, or step markers on the most important visible region while briefly explaining why it matters.]`,
      ts: now,
    };
  }

  if (SUMMARIZE_RE.test(cleanedCommand)) {
    return {
      rawTranscript: trimmed,
      cleanedCommand,
      wakeWordDetected,
      intent: 'summarize',
      actionLabel: 'Summarize',
      shouldCaptureFreshFrame: true,
      enrichedPrompt: `${cleanedCommand}\n[Summarize the key ideas currently visible on the user's screen clearly and concisely, pointing to key sections if helpful.]`,
      ts: now,
    };
  }

  if (SOLVE_RE.test(cleanedCommand)) {
    return {
      rawTranscript: trimmed,
      cleanedCommand,
      wakeWordDetected,
      intent: 'solve',
      actionLabel: 'Solve',
      shouldCaptureFreshFrame: true,
      enrichedPrompt: `${cleanedCommand}\n[Solve the question visible on the user's shared screen step by step. Highlight the question or key step on screen and show an equation/concept card if helpful.]`,
      ts: now,
    };
  }

  if (EXPLAIN_RE.test(cleanedCommand)) {
    return {
      rawTranscript: trimmed,
      cleanedCommand,
      wakeWordDetected,
      intent: 'explain',
      actionLabel: 'Explain',
      shouldCaptureFreshFrame: true,
      enrichedPrompt: `${cleanedCommand}\n[Explain the content currently visible on the user's screen in clear, natural speech and highlight the key visual regions on screen.]`,
      ts: now,
    };
  }

  // Defer to NeuroDecisionEngine for mixed Hinglish/general screen queries
  const engine = options?.decisionEngine ?? new NeuroDecisionEngine();
  const decision = engine.classifyUtterance(cleanedCommand, true, false);
  return {
    rawTranscript: trimmed,
    cleanedCommand,
    wakeWordDetected,
    intent:
      decision.intent === 'annotate_region'
        ? 'highlight'
        : decision.intent === 'visual_explain'
          ? 'explain'
          : 'general',
    actionLabel:
      decision.intent === 'annotate_region'
        ? 'Highlight'
        : decision.intent === 'visual_explain'
          ? 'Explain'
          : 'Ask',
    shouldCaptureFreshFrame: decision.shouldForceScreenCapture,
    enrichedPrompt: cleanedCommand,
    ts: now,
  };
}

interface SpeechRecognitionAltLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  readonly isFinal: boolean;
  readonly length: number;
  [index: number]: SpeechRecognitionAltLike;
}

interface SpeechRecognitionEventLike extends Event {
  readonly resultIndex: number;
  readonly results: {
    readonly length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorLike extends Event {
  readonly error: string;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

export interface NeuroVoiceCommandRouterCallbacks {
  onInterim?: (text: string) => void;
  onCommand: (cmd: ParsedVoiceCommand) => void;
  onStatusChange?: (listening: boolean, detail?: string) => void;
  getLastAssistantText?: () => string;
  shouldIgnoreSelfEcho?: () => boolean;
}

/**
 * Genuine browser SpeechRecognition command listener running alongside the
 * permitted live mic stream. Detects "CONAN, ..." and direct voice commands,
 * parses real intents, and dispatches them to the active Gemini Live pipeline.
 * Never prompts automatically on mount — only started after explicit user activation.
 */
export class NeuroVoiceCommandRouter {
  private recognition: SpeechRecognitionLike | null = null;
  private running = false;
  private language = 'en-IN';
  private restartTimer: number | null = null;
  private lastDispatchedText = '';
  private lastDispatchedAt = 0;
  private readonly decisionEngine = new NeuroDecisionEngine();
  private readonly callbacks: NeuroVoiceCommandRouterCallbacks;

  constructor(callbacks: NeuroVoiceCommandRouterCallbacks) {
    this.callbacks = callbacks;
  }

  isSupported(): boolean {
    if (typeof window !== 'undefined' && !window.isSecureContext) return false;
    return getSpeechRecognitionCtor() !== null;
  }

  isRunning(): boolean {
    return this.running;
  }

  setLanguage(lang: 'hinglish' | 'en-IN' | 'hi-IN'): void {
    this.language = lang === 'hi-IN' ? 'hi-IN' : 'en-IN';
    if (this.running && this.recognition) {
      try {
        this.recognition.stop();
      } catch {
        // restarts cleanly with new lang in onend
      }
    }
  }

  start(lang: 'hinglish' | 'en-IN' | 'hi-IN'): boolean {
    this.language = lang === 'hi-IN' ? 'hi-IN' : 'en-IN';
    if (!this.isSupported()) {
      this.callbacks.onStatusChange?.(false, 'Voice command recognition unavailable in this browser');
      return false;
    }
    this.stop();
    this.running = true;
    this.launch();
    return true;
  }

  stop(): void {
    this.running = false;
    if (this.restartTimer !== null) {
      window.clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }
    if (this.recognition) {
      const rec = this.recognition;
      this.recognition = null;
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        rec.abort();
      } catch {
        // ignore
      }
    }
    this.callbacks.onInterim?.('');
    this.callbacks.onStatusChange?.(false);
  }

  private launch(): void {
    if (!this.running) return;
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;

    const rec = new Ctor();
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    rec.lang = this.language;

    rec.onresult = (event) => {
      if (!this.running) return;
      let interim = '';
      let finalChunk = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const res = event.results[i];
        const txt = res?.[0]?.transcript ?? '';
        if (!txt) continue;
        if (res.isFinal) {
          finalChunk += ` ${txt}`;
        } else {
          interim += ` ${txt}`;
        }
      }

      const cleanInterim = interim.replace(/\s+/g, ' ').trim();
      this.callbacks.onInterim?.(cleanInterim);

      const cleanFinal = finalChunk.replace(/\s+/g, ' ').trim();
      if (!cleanFinal) return;

      // Avoid echoing back AI's own voice unless user explicitly says wake word or stop
      const parsed = parseVoiceCommand(cleanFinal, {
        lastAssistantText: this.callbacks.getLastAssistantText?.() || '',
        decisionEngine: this.decisionEngine,
      });
      if (!parsed) return;

      if (
        this.callbacks.shouldIgnoreSelfEcho?.() &&
        !parsed.wakeWordDetected &&
        parsed.intent !== 'stop_speech' &&
        parsed.intent !== 'stop_session'
      ) {
        return;
      }

      // Dedupe rapid duplicate final emissions within 1.4s
      const now = Date.now();
      const norm = parsed.cleanedCommand.toLowerCase();
      if (norm === this.lastDispatchedText && now - this.lastDispatchedAt < 1400) {
        return;
      }
      this.lastDispatchedText = norm;
      this.lastDispatchedAt = now;

      this.callbacks.onInterim?.('');
      this.callbacks.onCommand(parsed);
    };

    rec.onerror = (event) => {
      if (event.error === 'no-speech' || event.error === 'aborted') {
        return;
      }
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        this.running = false;
        this.callbacks.onStatusChange?.(false, 'Microphone recognition blocked by browser');
      }
    };

    rec.onend = () => {
      if (this.recognition === rec) {
        this.recognition = null;
      }
      if (!this.running) return;
      this.restartTimer = window.setTimeout(() => {
        this.restartTimer = null;
        if (this.running) {
          this.launch();
        }
      }, 280);
    };

    this.recognition = rec;
    try {
      rec.start();
      this.callbacks.onStatusChange?.(true, 'Listening for commands');
    } catch {
      this.recognition = null;
      this.callbacks.onStatusChange?.(false, 'Voice command listener paused');
    }
  }
}
