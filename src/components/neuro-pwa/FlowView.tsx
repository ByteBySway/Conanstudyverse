import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  BookOpen,
  Calendar,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  Copy,
  FileText,
  ListPlus,
  Loader2,
  Mail,
  MessageCircle,
  Mic,
  MicOff,
  Plus,
  RefreshCw,
  Sparkles,
  Square,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import { NeuroOrb } from './NeuroOrb';
import { streamConanChatReply } from '../../lib/conanChatClient';
import {
  buildFlowRewritePrompt,
  buildMailtoDraftUrl,
  extractEmailParts,
  FLOW_MODES,
  type FlowModeId,
} from '../../lib/neuro/flowModes';
import {
  buildGoogleCalendarReminderUrl,
  buildWhatsAppDraftUrl,
} from '../../lib/neuro/dailyActions';
import { createBrowserSttEngine, type SttEngine } from '../../lib/neuro/voiceEngines';
import type { SavedFlowEntry } from '../../lib/neuro/dailyStore';
import type {
  NeuroLanguage,
  NeuroOrbState,
  NeuroPreferences,
} from '../../lib/neuro/types';

interface FlowViewProps {
  prefs: NeuroPreferences;
  isGuest: boolean;
  flowHistory: SavedFlowEntry[];
  dictionary: string[];
  reuseEntry?: SavedFlowEntry | null;
  onConsumeReuseEntry?: () => void;
  onUpdatePrefs: (patch: Partial<NeuroPreferences>) => void;
  onSaveFlowEntry: (entry: Omit<SavedFlowEntry, 'id' | 'createdAt'>) => void;
  onAddDictionaryTerm: (term: string) => void;
  onRemoveDictionaryTerm: (term: string) => void;
  onAddTasksFromFlow: (texts: string[]) => number;
  onOpenJarvis: () => void;
  onQuickAction: (action: 'photo' | 'pdf' | 'youtube') => void;
  onOpenTasksHub: () => void;
}

const LANG_OPTIONS: Array<{ id: NeuroLanguage; label: string }> = [
  { id: 'hinglish', label: 'Hinglish' },
  { id: 'en-IN', label: 'EN' },
  { id: 'hi-IN', label: 'हिन्दी' },
];

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function parseBulletLines(text: string): string[] {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.replace(/^[-*•]\s*(\[[ xX]\]\s*)?/, '').replace(/^\d+[.)]\s*/, '').trim())
    .filter((line) => line.length >= 2);
  if (lines.length > 0) return lines.slice(0, 12);
  return text.trim() ? [text.trim().slice(0, 200)] : [];
}

function formatShortTime(iso: string): string {
  const diffMin = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 60000));
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export function FlowView({
  prefs,
  isGuest,
  flowHistory,
  dictionary,
  reuseEntry,
  onConsumeReuseEntry,
  onUpdatePrefs,
  onSaveFlowEntry,
  onAddDictionaryTerm,
  onRemoveDictionaryTerm,
  onAddTasksFromFlow,
  onOpenJarvis,
  onQuickAction,
  onOpenTasksHub,
}: FlowViewProps) {
  const [selectedMode, setSelectedMode] = useState<FlowModeId>('clean');
  const [rawText, setRawText] = useState('');
  const [interimText, setInterimText] = useState('');
  const [polishedText, setPolishedText] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [isPolishing, setIsPolishing] = useState(false);
  const [autoPolish, setAutoPolish] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [dictOpen, setDictOpen] = useState(false);
  const [newTerm, setNewTerm] = useState('');

  const sttRef = useRef<SttEngine | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const rawTextRef = useRef(rawText);
  const modeRef = useRef(selectedMode);
  const prefsRef = useRef(prefs);
  const dictRef = useRef(dictionary);
  const autoPolishRef = useRef(autoPolish);
  const finalChunkRef = useRef('');

  rawTextRef.current = rawText;
  modeRef.current = selectedMode;
  prefsRef.current = prefs;
  dictRef.current = dictionary;
  autoPolishRef.current = autoPolish;

  const showNotice = useCallback((msg: string) => {
    setStatusNote(msg);
    window.setTimeout(() => {
      setStatusNote((curr) => (curr === msg ? null : curr));
    }, 2400);
  }, []);

  const flashCopied = useCallback((key: string) => {
    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey((curr) => (curr === key ? null : curr));
    }, 1800);
  }, []);

  const stopPolishStream = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setIsPolishing(false);
  }, []);

  const runPolish = useCallback(
    async (textInput?: string, overrideMode?: FlowModeId) => {
      const source = (textInput ?? rawTextRef.current).trim();
      if (!source) {
        setErrorMsg('Speak or paste something first to polish.');
        return;
      }

      stopPolishStream();
      const activeMode = overrideMode || modeRef.current;
      const controller = new AbortController();
      abortRef.current = controller;

      setErrorMsg(null);
      setIsPolishing(true);
      setPolishedText('');

      try {
        const prompt = buildFlowRewritePrompt({
          rawText: source,
          mode: activeMode,
          language: prefsRef.current.language,
          dictionaryTerms: dictRef.current,
        });

        const result = await streamConanChatReply({
          messages: [{ role: 'user', content: prompt }],
          selectedClass: prefsRef.current.selectedClass || 'General',
          board: prefsRef.current.board || 'General',
          model: 'gemini-3.1-flash-lite',
          isGuest,
          signal: controller.signal,
          onDelta: (_delta, accumulated) => {
            if (!controller.signal.aborted) {
              setPolishedText(accumulated.trimStart());
            }
          },
        });

        if (controller.signal.aborted) return;
        const finalClean = (result.text || '').trim();
        if (finalClean) {
          setPolishedText(finalClean);
          onSaveFlowEntry({
            mode: activeMode,
            rawText: source,
            polishedText: finalClean,
          });
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Could not polish text right now. Please try again.',
        );
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
        setIsPolishing(false);
      }
    },
    [isGuest, onSaveFlowEntry, stopPolishStream],
  );

  // Clean up STT and active streams on unmount
  useEffect(() => {
    sttRef.current = createBrowserSttEngine();
    return () => {
      sttRef.current?.abort();
      abortRef.current?.abort();
    };
  }, []);

  // Load entry pushed from DailyHubView ("Reuse in Flow")
  useEffect(() => {
    if (!reuseEntry) return;
    setSelectedMode(reuseEntry.mode);
    setRawText(reuseEntry.rawText);
    setPolishedText(reuseEntry.polishedText);
    setErrorMsg(null);
    onConsumeReuseEntry?.();
  }, [onConsumeReuseEntry, reuseEntry]);

  const stopListening = useCallback(() => {
    sttRef.current?.stop();
    setIsListening(false);
  }, []);

  const startListening = useCallback(() => {
    const engine = sttRef.current;
    if (!engine || !engine.supported) {
      setErrorMsg(
        'Live voice capture is not available in this browser. Type or paste below, or try Chrome / Edge.',
      );
      return;
    }

    stopPolishStream();
    setErrorMsg(null);
    setInterimText('');
    finalChunkRef.current = '';
    setIsListening(true);

    engine.start(prefsRef.current.language, {
      onInterim: (text) => {
        setInterimText(text);
      },
      onFinal: (text) => {
        finalChunkRef.current = text;
        const merged = rawTextRef.current.trim()
          ? `${rawTextRef.current.trim()} ${text.trim()}`
          : text.trim();
        setRawText(merged);
        setInterimText('');
        if (autoPolishRef.current && merged.length >= 4) {
          void runPolish(merged, modeRef.current);
        }
      },
      onError: (msg) => {
        setErrorMsg(msg);
        setIsListening(false);
        setInterimText('');
      },
      onEnd: () => {
        setIsListening(false);
        setInterimText('');
      },
    });
  }, [runPolish, stopPolishStream]);

  const toggleListening = useCallback(() => {
    if (isListening) {
      stopListening();
    } else {
      startListening();
    }
  }, [isListening, startListening, stopListening]);

  // Global desktop shortcut: Ctrl/Cmd + Shift + M to start/stop dictation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'm') {
        e.preventDefault();
        toggleListening();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [toggleListening]);

  const handleModeSelect = useCallback(
    (modeId: FlowModeId) => {
      setSelectedMode(modeId);
      if (rawText.trim() && !isListening) {
        void runPolish(rawText, modeId);
      }
    },
    [isListening, rawText, runPolish],
  );

  const handleCopy = useCallback(
    async (text: string, key: string) => {
      if (!text.trim()) return;
      try {
        await navigator.clipboard.writeText(text);
        flashCopied(key);
      } catch {
        showNotice('Press Ctrl+C to copy manually');
      }
    },
    [flashCopied, showNotice],
  );

  const handlePaste = useCallback(async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (clip.trim()) {
        setRawText(clip.trim());
        setErrorMsg(null);
        showNotice('Pasted from clipboard');
      }
    } catch {
      showNotice('Paste directly inside the box (Ctrl+V)');
    }
  }, [showNotice]);

  const handleAddTasks = useCallback(() => {
    const source = polishedText.trim() || rawText.trim();
    if (!source) return;
    const items = selectedMode === 'bullets' ? parseBulletLines(source) : [source.slice(0, 200)];
    const added = onAddTasksFromFlow(items);
    if (added > 0) {
      showNotice(added === 1 ? 'Added 1 task' : `Added ${added} tasks`);
    }
  }, [onAddTasksFromFlow, polishedText, rawText, selectedMode, showNotice]);

  const handleDictionarySubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const cleaned = newTerm.trim();
      if (!cleaned) return;
      onAddDictionaryTerm(cleaned);
      setNewTerm('');
      showNotice(`Saved "${cleaned}"`);
    },
    [newTerm, onAddDictionaryTerm, showNotice],
  );

  const activeModeObj = useMemo(
    () => FLOW_MODES.find((m) => m.id === selectedMode) || FLOW_MODES[0],
    [selectedMode],
  );

  const orbState: NeuroOrbState = isListening
    ? 'listening'
    : isPolishing
      ? 'thinking'
      : 'idle';

  const outputText = polishedText.trim();
  const emailDraft = useMemo(() => extractEmailParts(outputText), [outputText]);
  const whatsappUrl = useMemo(
    () => buildWhatsAppDraftUrl(outputText || rawText),
    [outputText, rawText],
  );
  const calendarUrl = useMemo(
    () =>
      buildGoogleCalendarReminderUrl({
        title: (outputText || rawText).split(/\r?\n/)[0].slice(0, 80) || 'CONAN NEURO Reminder',
        details: outputText || rawText,
        durationMinutes: 30,
      }),
    [outputText, rawText],
  );
  const mailtoUrl = useMemo(
    () => buildMailtoDraftUrl(emailDraft.subject, emailDraft.body),
    [emailDraft],
  );

  const recentFlow = flowHistory.slice(0, 3);

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-5 px-4 pb-10 pt-5 sm:px-6">
      {/* Greeting + Fast Everyday Shortcuts */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.18em] text-[#60A5FA]">
            Whisper Flow Studio
          </p>
          <h1 className="font-display mt-1 text-2xl font-semibold tracking-tight text-[#F5F7FF] sm:text-3xl">
            {getGreeting()}, {prefs.displayName || 'Friend'}
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Speak messy Hinglish, Hindi, or English — get clean messages, emails, and tasks in one tap.
          </p>
        </div>

        {/* Language Pills */}
        <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-[#0B1021] p-1 self-start sm:self-auto">
          {LANG_OPTIONS.map((opt) => {
            const active = prefs.language === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdatePrefs({ language: opt.id })}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                  active
                    ? 'bg-[#2E7DFF] text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Mode Selector Strip */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {FLOW_MODES.map((mode) => {
          const active = mode.id === selectedMode;
          return (
            <button
              key={mode.id}
              type="button"
              onClick={() => handleModeSelect(mode.id)}
              title={mode.shortDesc}
              className={`group flex flex-col items-start rounded-xl border px-3 py-2.5 text-left transition ${
                active
                  ? 'border-[#2E7DFF]/60 bg-gradient-to-br from-[#2E7DFF]/20 to-[#7C3AED]/15 text-white shadow-[0_0_24px_rgba(46,125,255,0.16)]'
                  : 'border-white/10 bg-[#0B1021]/80 text-slate-300 hover:border-white/25 hover:bg-[#111830]'
              }`}
            >
              <span className="flex w-full items-center justify-between gap-1.5">
                <span className="truncate text-xs font-semibold">{mode.label}</span>
                <span
                  className="h-1.5 w-1.5 shrink-0 rounded-full"
                  style={{ backgroundColor: mode.accentHex }}
                />
              </span>
              <span className="mt-1 line-clamp-1 text-[10px] text-slate-400 group-hover:text-slate-300">
                {mode.shortDesc}
              </span>
            </button>
          );
        })}
      </div>

      {/* Hero Dictation Card */}
      <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#0B1021]/90 p-4 shadow-xl sm:p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          {/* Interactive Mic Orb */}
          <div className="flex shrink-0 flex-col items-center gap-2">
            <NeuroOrb
              state={orbState}
              size="md"
              onClick={toggleListening}
              ariaLabel={isListening ? 'Stop voice dictation' : 'Start voice dictation'}
            />
            <button
              type="button"
              onClick={toggleListening}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                isListening
                  ? 'bg-rose-500/20 text-rose-200 border border-rose-500/40 hover:bg-rose-500/30'
                  : 'bg-[#2E7DFF] text-white hover:bg-[#3B8BFF]'
              }`}
            >
              {isListening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
              <span>{isListening ? 'Stop' : 'Speak'}</span>
            </button>
            <span className="hidden text-[10px] text-slate-500 sm:block">
              Ctrl+Shift+M
            </span>
          </div>

          {/* Raw Transcript Box */}
          <div className="flex min-w-0 flex-1 flex-col gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-200">
                  {isListening ? 'Listening live…' : 'Your raw speech or note'}
                </span>
                {isListening && (
                  <span className="inline-flex h-2 w-2 animate-pulse rounded-full bg-rose-400" />
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handlePaste()}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#05070E] px-2.5 py-1 text-[11px] font-medium text-slate-300 transition hover:border-white/25 hover:text-white"
                >
                  <ClipboardPaste className="h-3 w-3" />
                  <span>Paste</span>
                </button>
                {(rawText || polishedText) && (
                  <button
                    type="button"
                    onClick={() => {
                      stopPolishStream();
                      setRawText('');
                      setPolishedText('');
                      setInterimText('');
                      setErrorMsg(null);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#05070E] px-2.5 py-1 text-[11px] font-medium text-slate-400 transition hover:border-rose-500/40 hover:text-rose-200"
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>Clear</span>
                  </button>
                )}
              </div>
            </div>

            <textarea
              value={isListening && interimText ? `${rawText ? `${rawText} ` : ''}${interimText}` : rawText}
              onChange={(e) => {
                if (!isListening) setRawText(e.target.value);
              }}
              placeholder={activeModeObj.placeholder}
              rows={4}
              className="w-full resize-none rounded-xl border border-white/10 bg-[#05070E]/90 px-3.5 py-3 text-sm leading-relaxed text-[#F5F7FF] placeholder-slate-500 outline-none transition focus:border-[#2E7DFF]/60"
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-400 select-none">
                <input
                  type="checkbox"
                  checked={autoPolish}
                  onChange={(e) => setAutoPolish(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-white/20 bg-[#05070E] accent-[#2E7DFF]"
                />
                <span>Auto-polish when I pause</span>
              </label>

              <div className="flex items-center gap-2">
                {isPolishing ? (
                  <button
                    type="button"
                    onClick={stopPolishStream}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-slate-100 transition hover:bg-white/10"
                  >
                    <Square className="h-3.5 w-3.5 fill-current" />
                    <span>Stop</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void runPolish()}
                    disabled={!rawText.trim()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#2E7DFF] to-[#7C3AED] px-4 py-2 text-xs font-semibold text-white shadow-[0_0_20px_rgba(46,125,255,0.3)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <Wand2 className="h-3.5 w-3.5" />
                    <span>Polish as {activeModeObj.label}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Inline Feedback / Error Banner */}
        <AnimatePresence>
          {(errorMsg || statusNote) && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 4 }}
              className={`mt-3 flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
                errorMsg
                  ? 'border-rose-500/35 bg-rose-500/10 text-rose-200'
                  : 'border-[#2E7DFF]/35 bg-[#2E7DFF]/10 text-[#93C5FD]'
              }`}
            >
              <span>{errorMsg || statusNote}</span>
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setStatusNote(null);
                }}
                className="shrink-0 opacity-75 hover:opacity-100"
                aria-label="Dismiss notice"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Polished Output Studio Card */}
      <AnimatePresence mode="wait">
        {(polishedText || isPolishing) && (
          <motion.div
            key="polished-card"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.22 }}
            className="rounded-2xl border border-[#2E7DFF]/35 bg-gradient-to-br from-[#0B1021] via-[#0D1329] to-[#13112B] p-4 shadow-[0_0_40px_rgba(46,125,255,0.12)] sm:p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {isPolishing ? (
                  <Loader2 className="h-4 w-4 animate-spin text-[#60A5FA]" />
                ) : (
                  <Sparkles className="h-4 w-4 text-[#60A5FA]" />
                )}
                <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[#93C5FD]">
                  {isPolishing ? 'Polishing live…' : `${activeModeObj.label} Ready`}
                </span>
              </div>

              <button
                type="button"
                onClick={() => void runPolish()}
                disabled={isPolishing || !rawText.trim()}
                className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#05070E]/80 px-2.5 py-1 text-[11px] font-medium text-slate-300 transition hover:border-white/25 hover:text-white disabled:opacity-40"
              >
                <RefreshCw className="h-3 w-3" />
                <span>Retry</span>
              </button>
            </div>

            <div className="mt-3 whitespace-pre-wrap rounded-xl border border-white/10 bg-[#05070E]/75 p-4 text-sm leading-relaxed text-[#F5F7FF] sm:text-[15px]">
              {polishedText || 'Thinking…'}
            </div>

            {/* 1-Tap Everyday Action Bar */}
            <div className="mt-3.5 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopy(outputText, 'main')}
                disabled={!outputText}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#2E7DFF] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#3B8BFF] disabled:opacity-40"
              >
                {copiedKey === 'main' ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>{copiedKey === 'main' ? 'Copied' : 'Copy Text'}</span>
              </button>

              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/12 px-3 py-2 text-xs font-medium text-emerald-200 transition hover:bg-emerald-500/20"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                <span>WhatsApp</span>
              </a>

              <a
                href={mailtoUrl}
                className="inline-flex items-center gap-1.5 rounded-xl border border-violet-500/35 bg-violet-500/12 px-3 py-2 text-xs font-medium text-violet-200 transition hover:bg-violet-500/20"
              >
                <Mail className="h-3.5 w-3.5" />
                <span>Email Draft</span>
              </a>

              <button
                type="button"
                onClick={handleAddTasks}
                disabled={!outputText}
                className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/35 bg-sky-500/12 px-3 py-2 text-xs font-medium text-sky-200 transition hover:bg-sky-500/20 disabled:opacity-40"
              >
                <ListPlus className="h-3.5 w-3.5" />
                <span>{selectedMode === 'bullets' ? 'Save as Tasks' : 'Add to Tasks'}</span>
              </button>

              <a
                href={calendarUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-medium text-slate-200 transition hover:bg-white/10"
              >
                <Calendar className="h-3.5 w-3.5" />
                <span>Calendar</span>
              </a>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Quick Power Tools Row */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <button
          type="button"
          onClick={onOpenJarvis}
          className="flex items-center gap-3 rounded-2xl border border-white/10 bg-[#0B1021]/80 p-3.5 text-left transition hover:border-[#2E7DFF]/45 hover:bg-[#101830]"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#2E7DFF]/25 to-[#7C3AED]/25 text-[#93C5FD]">
            <Sparkles className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[#F5F7FF]">Jarvis Live Stage</p>
            <p className="truncate text-xs text-slate-400">Human voice + live visual board</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onQuickAction('photo')}
          className="flex items-center gap-3 rounded-2xl border border-white/10 bg-[#0B1021]/80 p-3.5 text-left transition hover:border-[#2E7DFF]/45 hover:bg-[#101830]"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-300">
            <Camera className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[#F5F7FF]">Photo Doubt</p>
            <p className="truncate text-xs text-slate-400">Snap notes or textbook pages</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onQuickAction('pdf')}
          className="flex items-center gap-3 rounded-2xl border border-white/10 bg-[#0B1021]/80 p-3.5 text-left transition hover:border-[#2E7DFF]/45 hover:bg-[#101830]"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-500/15 text-violet-300">
            <FileText className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[#F5F7FF]">PDF Explain</p>
            <p className="truncate text-xs text-slate-400">Summarize chapters fast</p>
          </div>
        </button>
      </div>

      {/* Collapsible Personal Dictionary */}
      <div className="rounded-2xl border border-white/10 bg-[#0B1021]/75">
        <button
          type="button"
          onClick={() => setDictOpen((v) => !v)}
          className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left"
        >
          <div className="flex items-center gap-2.5">
            <BookOpen className="h-4 w-4 text-[#60A5FA]" />
            <span className="text-sm font-medium text-[#F5F7FF]">Personal Dictionary</span>
            <span className="rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] font-medium text-slate-300">
              {dictionary.length}
            </span>
          </div>
          {dictOpen ? (
            <ChevronUp className="h-4 w-4 text-slate-400" />
          ) : (
            <ChevronDown className="h-4 w-4 text-slate-400" />
          )}
        </button>

        <AnimatePresence initial={false}>
          {dictOpen && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="overflow-hidden"
            >
              <div className="border-t border-white/10 px-4 pb-4 pt-3">
                <p className="text-xs text-slate-400">
                  Add names, slang, or technical words so Flow always keeps their exact spelling.
                </p>

                <form onSubmit={handleDictionarySubmit} className="mt-2.5 flex gap-2">
                  <input
                    type="text"
                    value={newTerm}
                    onChange={(e) => setNewTerm(e.target.value)}
                    placeholder="e.g., Bhaiya, Himanshu, CONAN, JEE..."
                    maxLength={40}
                    className="min-w-0 flex-1 rounded-xl border border-white/10 bg-[#05070E] px-3 py-2 text-xs text-[#F5F7FF] placeholder-slate-500 outline-none focus:border-[#2E7DFF]/60"
                  />
                  <button
                    type="submit"
                    className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-[#2E7DFF] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#3B8BFF]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add</span>
                  </button>
                </form>

                {dictionary.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {dictionary.map((term) => (
                      <span
                        key={term}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#05070E] px-2.5 py-1 text-xs text-slate-200"
                      >
                        <span>{term}</span>
                        <button
                          type="button"
                          onClick={() => onRemoveDictionaryTerm(term)}
                          className="text-slate-500 transition hover:text-rose-300"
                          aria-label={`Remove ${term}`}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Recent Dictations Preview */}
      {recentFlow.length > 0 && (
        <section className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">
              Recent Flow Dictations
            </h2>
            <button
              type="button"
              onClick={onOpenTasksHub}
              className="text-xs font-medium text-[#60A5FA] transition hover:text-[#93C5FD]"
            >
              View all ({flowHistory.length}) →
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {recentFlow.map((entry) => {
              const modeInfo = FLOW_MODES.find((m) => m.id === entry.mode) || FLOW_MODES[0];
              return (
                <div
                  key={entry.id}
                  className="flex flex-col justify-between gap-2 rounded-2xl border border-white/10 bg-[#0B1021]/80 p-3.5"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="text-[10px] font-semibold uppercase tracking-wider"
                        style={{ color: modeInfo.accentHex }}
                      >
                        {modeInfo.label}
                      </span>
                      <span className="text-[10px] text-slate-500">
                        {formatShortTime(entry.createdAt)}
                      </span>
                    </div>
                    <p className="mt-1.5 line-clamp-3 text-xs leading-relaxed text-slate-200">
                      {entry.polishedText}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => void handleCopy(entry.polishedText, entry.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#05070E] px-2 py-1 text-[11px] font-medium text-slate-300 transition hover:border-white/25 hover:text-white"
                    >
                      {copiedKey === entry.id ? (
                        <Check className="h-3 w-3 text-emerald-400" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      <span>{copiedKey === entry.id ? 'Copied' : 'Copy'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedMode(entry.mode);
                        setRawText(entry.rawText);
                        setPolishedText(entry.polishedText);
                      }}
                      className="rounded-lg border border-white/10 bg-[#05070E] px-2 py-1 text-[11px] font-medium text-slate-300 transition hover:border-[#2E7DFF]/50 hover:text-white"
                    >
                      Reuse
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
