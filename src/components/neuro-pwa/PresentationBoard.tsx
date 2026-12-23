import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  BarChart3,
  BookOpen,
  Eye,
  GitBranch,
  Loader2,
  Mic,
  MicOff,
  Play,
  RotateCcw,
  Send,
  Sigma,
  Sparkles,
  Square,
  Table2,
} from 'lucide-react';
import type {
  NeuroBoardPayload,
  NeuroMemoryItem,
  NeuroMessage,
  NeuroPreferences,
} from '../../lib/neuro/types';
import { SAMPLE_NEURO_BOARDS } from '../../lib/neuro/boardSamples';
import { sendNeuroChatStream } from '../../lib/neuro/neuroApi';
import {
  createBrowserSttEngine,
  createHybridTtsEngine,
  type SttEngine,
  type TtsEngine,
} from '../../lib/neuro/voiceEngines';
import { VoicePresetPicker } from './VoicePresetPicker';

interface PresentationBoardProps {
  activeBoard: NeuroBoardPayload;
  prefs?: NeuroPreferences;
  memories?: NeuroMemoryItem[];
  messages?: NeuroMessage[];
  isGuest?: boolean;
  compact?: boolean;
  autoPresentTrigger?: number;
  onSelectBoard: (board: NeuroBoardPayload) => void;
  onUpdatePrefs?: (patch: Partial<NeuroPreferences>) => void;
}

type BoardSectionTab = 'all' | 'diagram' | 'chart' | 'formulas' | 'table';

function SafeMermaidDiagram({ code }: { code: string }) {
  const reactId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');

    const renderDiagram = async () => {
      try {
        const mermaidMod = await import('mermaid');
        const mermaid = mermaidMod.default;
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: 'strict',
          theme: 'dark',
          fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif',
          themeVariables: {
            darkMode: true,
            background: '#0B1021',
            primaryColor: '#132042',
            primaryTextColor: '#F5F7FF',
            primaryBorderColor: '#2E7DFF',
            lineColor: '#60A5FA',
            secondaryColor: '#1E163B',
            tertiaryColor: '#0B1021',
          },
        });

        const uniqueId = `neuro_mmd_${reactId}_${Date.now().toString(36)}`;
        const { svg } = await mermaid.render(uniqueId, code);
        if (!active || !hostRef.current) return;

        const parser = new DOMParser();
        const doc = parser.parseFromString(svg, 'image/svg+xml');
        const svgEl = doc.querySelector('svg');
        if (!svgEl || doc.querySelector('parsererror')) {
          throw new Error('Could not parse diagram markup.');
        }
        svgEl.querySelectorAll('script, foreignObject').forEach((node) => node.remove());
        svgEl.querySelectorAll('*').forEach((el) => {
          Array.from(el.attributes).forEach((attr) => {
            if (attr.name.toLowerCase().startsWith('on')) {
              el.removeAttribute(attr.name);
            }
          });
        });
        svgEl.style.maxWidth = '100%';
        svgEl.style.height = 'auto';

        hostRef.current.replaceChildren(document.importNode(svgEl, true));
        setLoading(false);
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : 'Unable to render this flowchart syntax.',
        );
        setLoading(false);
      }
    };

    void renderDiagram();
    return () => {
      active = false;
    };
  }, [code, reactId]);

  if (error) {
    return (
      <div className="rounded-xl border border-amber-400/25 bg-amber-500/8 p-3 text-xs text-amber-200">
        <p className="font-medium">Diagram preview fallback</p>
        <pre className="mt-2 overflow-x-auto whitespace-pre-wrap font-mono text-[11px] text-slate-300">
          {code}
        </pre>
      </div>
    );
  }

  return (
    <div className="relative flex min-h-[160px] items-center justify-center overflow-x-auto rounded-xl border border-white/10 bg-[#05070E]/70 p-4">
      {loading && (
        <div className="absolute inset-0 flex items-center justify-center text-xs text-slate-400">
          Drawing diagram…
        </div>
      )}
      <div ref={hostRef} className="w-full max-w-full [&_svg]:mx-auto" />
    </div>
  );
}

function AudioWaveBars({ active }: { active: boolean }) {
  const heights = [0.35, 0.8, 0.55, 1, 0.45, 0.85, 0.6];
  return (
    <div aria-hidden="true" className="flex h-5 items-center gap-[3px]">
      {heights.map((h, i) => (
        <motion.span
          key={i}
          animate={
            active
              ? {
                  scaleY: [0.28, h, 0.35, Math.min(1, h + 0.12), 0.28],
                }
              : { scaleY: 0.28 }
          }
          transition={
            active
              ? {
                  duration: 0.75 + i * 0.08,
                  repeat: Infinity,
                  ease: 'easeInOut',
                }
              : { duration: 0.2 }
          }
          className="h-full w-[3px] origin-center rounded-full bg-gradient-to-t from-[#2E7DFF] to-[#A78BFA]"
        />
      ))}
    </div>
  );
}

function getStageLabel(progress: number, isPresenting: boolean, generating: boolean): string {
  if (generating) return 'Synthesizing live board…';
  if (!isPresenting && progress >= 1) return 'Complete · Ready to replay';
  if (progress < 0.08) return 'Initializing briefing…';
  if (progress < 0.28) return 'Explaining core concept…';
  if (progress < 0.5) return 'Drawing flowchart…';
  if (progress < 0.72) return 'Writing formulas…';
  if (progress < 0.88) return 'Plotting graph…';
  return 'Locking table & notes…';
}

export function PresentationBoard({
  activeBoard,
  prefs,
  memories = [],
  messages = [],
  isGuest = true,
  compact = false,
  autoPresentTrigger,
  onSelectBoard,
  onUpdatePrefs,
}: PresentationBoardProps) {
  const [section, setSection] = useState<BoardSectionTab>('all');
  const [isPresenting, setIsPresenting] = useState(false);
  const [progress, setProgress] = useState(1);
  const [spokenScript, setSpokenScript] = useState('');
  const [engineLabel, setEngineLabel] = useState('');
  const [generating, setGenerating] = useState(false);
  const [listening, setListening] = useState(false);
  const [promptInput, setPromptInput] = useState('');
  const [boardError, setBoardError] = useState('');
  const [showVoices, setShowVoices] = useState(false);

  const ttsRef = useRef<TtsEngine | null>(null);
  const sttRef = useRef<SttEngine | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const lastTriggerRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    ttsRef.current = createHybridTtsEngine();
    sttRef.current = createBrowserSttEngine();
    return () => {
      ttsRef.current?.stop();
      sttRef.current?.abort();
      abortRef.current?.abort();
    };
  }, []);

  const stopPresentation = useCallback(() => {
    ttsRef.current?.stop();
    setIsPresenting(false);
  }, []);

  const showAllNow = useCallback(() => {
    ttsRef.current?.stop();
    setIsPresenting(false);
    setProgress(1);
  }, []);

  const playBoardPresentation = useCallback(
    async (boardToPlay: NeuroBoardPayload) => {
      const script =
        boardToPlay.narrationScript?.trim() ||
        `${boardToPlay.title}. ${boardToPlay.summary || ''}`.trim();
      if (!script || !ttsRef.current) return;

      setBoardError('');
      setSection('all');
      setSpokenScript(script);
      setProgress(0.02);
      setIsPresenting(true);

      await ttsRef.current.speak({
        text: script,
        language: prefs?.language || 'hinglish',
        preferNeural: prefs?.useNeuralTtsWhenAvailable ?? true,
        presetId: prefs?.voicePresetId || 'jarvis-kabir',
        onEngineUsed: (_eng, label) => setEngineLabel(label),
        onProgress: (ratio) => setProgress(ratio),
        onEnd: () => {
          setProgress(1);
          setIsPresenting(false);
        },
        onError: (msg) => {
          setBoardError(msg);
          setProgress(1);
          setIsPresenting(false);
        },
      });
    },
    [prefs?.language, prefs?.useNeuralTtsWhenAvailable, prefs?.voicePresetId],
  );

  // Trigger live presentation automatically whenever a new board arrives from chat/generation
  useEffect(() => {
    if (
      autoPresentTrigger !== undefined &&
      autoPresentTrigger !== lastTriggerRef.current
    ) {
      lastTriggerRef.current = autoPresentTrigger;
      void playBoardPresentation(activeBoard);
    }
  }, [activeBoard, autoPresentTrigger, playBoardPresentation]);

  const handleGenerateOnBoard = useCallback(
    async (topic: string) => {
      const clean = topic.trim();
      if (!clean || generating) return;

      stopPresentation();
      setBoardError('');
      setGenerating(true);
      setPromptInput('');
      setProgress(0.06);

      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const reply = await sendNeuroChatStream({
          history: messages.slice(-4),
          prompt: `Create a crisp visual Jarvis-style lesson directly for the Live Board about: "${clean}". Always include a \`\`\`neuro-board JSON block with title, subject, summary, narrationScript (warm natural Hinglish/Hindi/English spoken walkthrough in 4-5 short sentences describing the flowchart, formula, and graph), mermaidCode (flowchart TD), chart (optional numerical bar/line chart if relevant), formulasMarkdown (KaTeX), tableMarkdown, and notesMarkdown.`,
          prefs: prefs || {
            displayName: 'Student',
            selectedClass: 'Class 10',
            board: 'CBSE',
            language: 'hinglish',
            voicePresetId: 'jarvis-kabir',
            autoSpeakVoiceReplies: true,
            continuousVoiceMode: false,
            useNeuralTtsWhenAvailable: true,
            consentMicProcessing: true,
            consentMemoryStorage: true,
          },
          memories,
          isGuest,
          voiceMode: false,
          includeBoard: true,
          signal: controller.signal,
          onDelta: () => undefined,
        });

        const nextBoard: NeuroBoardPayload = reply.board || {
          id: `live_${Date.now().toString(36)}`,
          title: clean.slice(0, 48),
          subject: `${prefs?.selectedClass || 'Class 10'} · Live Jarvis Lesson`,
          summary: reply.text.slice(0, 220),
          updatedAt: 'Live Now',
          notesMarkdown: reply.text,
          narrationScript: reply.text.slice(0, 620),
        };

        onSelectBoard(nextBoard);
        setGenerating(false);
        void playBoardPresentation(nextBoard);
      } catch (err) {
        setGenerating(false);
        setProgress(1);
        setBoardError(
          err instanceof Error
            ? err.message
            : 'Unable to build the live board right now. Please retry.',
        );
      } finally {
        abortRef.current = null;
      }
    },
    [generating, isGuest, memories, messages, onSelectBoard, playBoardPresentation, prefs, stopPresentation],
  );

  const toggleBoardMic = () => {
    if (listening) {
      sttRef.current?.stop();
      setListening(false);
      return;
    }
    if (!sttRef.current?.supported) {
      setBoardError('Voice input requires Chrome, Edge, or Android Chrome.');
      return;
    }
    stopPresentation();
    setBoardError('');
    setListening(true);
    let finalText = '';
    sttRef.current.start(prefs?.language || 'hinglish', {
      onInterim: (txt) => {
        finalText = txt;
        setPromptInput(txt);
      },
      onFinal: (txt) => {
        finalText = txt;
      },
      onError: (msg) => {
        setBoardError(msg);
        setListening(false);
      },
      onEnd: () => {
        setListening(false);
        if (finalText.trim()) {
          void handleGenerateOnBoard(finalText);
        }
      },
    });
  };

  // Progressive visibility thresholds synchronized with live narration progress (0..1)
  const showSummary = progress >= 0.04;
  const showDiagram = progress >= 0.2;
  const showFormulas = progress >= 0.42;
  const showChart = progress >= 0.62;
  const showTable = progress >= 0.78;

  // Kinetic caption word window synchronized to live speech progress
  const activeTranscriptSlice = useMemo(() => {
    const source = spokenScript || activeBoard.narrationScript || activeBoard.summary || '';
    if (!source) return '';
    if (!isPresenting && progress >= 1) return source;
    const words = source.split(/\s+/);
    const count = Math.max(1, Math.ceil(words.length * Math.max(0.05, progress)));
    return words.slice(0, count).join(' ');
  }, [activeBoard.narrationScript, activeBoard.summary, isPresenting, progress, spokenScript]);

  const tabs: Array<{ id: BoardSectionTab; label: string; show: boolean }> = [
    { id: 'all', label: 'All', show: true },
    { id: 'diagram', label: 'Flowchart', show: Boolean(activeBoard.mermaidCode) },
    { id: 'chart', label: 'Graph', show: Boolean(activeBoard.chart) },
    { id: 'formulas', label: 'Formulas', show: Boolean(activeBoard.formulasMarkdown) },
    { id: 'table', label: 'Table & Notes', show: Boolean(activeBoard.tableMarkdown || activeBoard.notesMarkdown) },
  ];

  const visibleTabs = tabs.filter((t) => t.show);

  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto px-4 pb-8 pt-4 sm:px-5">
      {/* Direct Jarvis On-Board Ask Bar */}
      <div className="rounded-2xl border border-[#2E7DFF]/25 bg-gradient-to-br from-[#0B1021] via-[#091229] to-[#120E28] p-3.5 shadow-[0_0_32px_rgba(46,125,255,0.12)]">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <AudioWaveBars active={isPresenting || listening || generating} />
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#60A5FA]">
                Jarvis Live Board
              </p>
              <p className="truncate text-[11px] text-slate-300">
                {getStageLabel(progress, isPresenting, generating)}
                {engineLabel ? ` · ${engineLabel}` : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {isPresenting ? (
              <>
                <button
                  type="button"
                  onClick={stopPresentation}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-400/35 bg-rose-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/25"
                >
                  <Square className="h-3 w-3" />
                  <span>Stop</span>
                </button>
                <button
                  type="button"
                  onClick={showAllNow}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-white/5 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-white/10"
                >
                  <Eye className="h-3 w-3" />
                  <span>Show All</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => void playBoardPresentation(activeBoard)}
                disabled={generating}
                className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#2E7DFF] to-[#7C3AED] px-3 py-1.5 text-[11px] font-semibold text-white transition hover:brightness-110 disabled:opacity-45"
              >
                {progress < 1 ? <RotateCcw className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                <span>Speak &amp; Draw Live</span>
              </button>
            )}
            {onUpdatePrefs && (
              <button
                type="button"
                onClick={() => setShowVoices((v) => !v)}
                className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition ${
                  showVoices
                    ? 'border-[#2E7DFF]/60 bg-[#2E7DFF]/18 text-white'
                    : 'border-white/12 bg-[#05070E]/70 text-slate-300 hover:border-white/25'
                }`}
              >
                Voice
              </button>
            )}
          </div>
        </div>

        {/* Live Progress Track */}
        <div className="mb-3 h-1 w-full overflow-hidden rounded-full bg-white/8">
          <motion.div
            animate={{ width: `${Math.round(progress * 100)}%` }}
            transition={{ duration: 0.14, ease: 'easeOut' }}
            className="h-full rounded-full bg-gradient-to-r from-[#2E7DFF] via-[#60A5FA] to-[#7C3AED]"
          />
        </div>

        {/* Direct Ask-the-Board Prompt Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleGenerateOnBoard(promptInput);
          }}
          className="flex items-center gap-2 rounded-xl border border-white/12 bg-[#05070E]/85 p-1.5 focus-within:border-[#2E7DFF]/65"
        >
          <button
            type="button"
            onClick={toggleBoardMic}
            aria-label={listening ? 'Stop voice prompt' : 'Speak topic to draw on board'}
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition ${
              listening
                ? 'bg-rose-500 text-white animate-pulse'
                : 'bg-[#2E7DFF]/15 text-[#60A5FA] hover:bg-[#2E7DFF]/25'
            }`}
          >
            {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </button>
          <input
            type="text"
            value={promptInput}
            onChange={(e) => setPromptInput(e.target.value)}
            placeholder="Bol ya likh de: e.g. 'Newton's 3rd Law live samjha'…"
            className="min-w-0 flex-1 bg-transparent px-1 text-xs text-white placeholder:text-slate-500 focus:outline-none sm:text-sm"
          />
          <button
            type="submit"
            disabled={!promptInput.trim() || generating}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-r from-[#2E7DFF] to-[#7C3AED] text-white transition hover:brightness-110 disabled:opacity-40"
            aria-label="Generate live board lesson"
          >
            {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
          </button>
        </form>

        {/* Expandable ElevenLabs-style Voice Preset Strip */}
        <AnimatePresence>
          {showVoices && onUpdatePrefs && prefs && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden pt-3"
            >
              <VoicePresetPicker
                selectedPresetId={prefs.voicePresetId}
                language={prefs.language}
                preferNeural={prefs.useNeuralTtsWhenAvailable}
                compact
                onSelect={(id) => onUpdatePrefs({ voicePresetId: id })}
              />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Kinetic Synced Narration Caption */}
        {activeTranscriptSlice && (
          <div className="mt-3 rounded-xl border border-white/10 bg-[#05070E]/70 px-3.5 py-2.5 text-xs leading-relaxed text-slate-200 sm:text-sm">
            <span className="mr-1.5 inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#A78BFA]">
              <Sparkles className="h-2.5 w-2.5" />
              Live Voice
            </span>
            <span>{activeTranscriptSlice}</span>
            {isPresenting && (
              <span className="ml-1 inline-block h-3.5 w-[2px] animate-pulse bg-[#60A5FA] align-middle" />
            )}
          </div>
        )}

        {boardError && (
          <p className="mt-2 rounded-lg border border-amber-400/25 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-200">
            {boardError}
          </p>
        )}
      </div>

      {/* Header & Topic Switcher */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#60A5FA]">
              {activeBoard.subject}
            </p>
            <h2 className="font-display mt-0.5 truncate text-lg font-semibold text-[#F5F7FF] sm:text-xl">
              {activeBoard.title}
            </h2>
          </div>
          <span className="rounded-lg border border-white/10 bg-[#0B1021] px-2.5 py-1 text-[11px] text-slate-300">
            {activeBoard.updatedAt}
          </span>
        </div>

        {showSummary && activeBoard.summary && (
          <motion.p
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="text-sm leading-relaxed text-slate-300"
          >
            {activeBoard.summary}
          </motion.p>
        )}

        {/* Quick Topic Presets */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {SAMPLE_NEURO_BOARDS.map((preset) => {
            const selected = activeBoard.id === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  stopPresentation();
                  onSelectBoard(preset);
                  setSection('all');
                  setProgress(1);
                }}
                className={`shrink-0 whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                  selected
                    ? 'border-[#2E7DFF]/70 bg-[#2E7DFF]/18 text-[#F5F7FF]'
                    : 'border-white/10 bg-[#0B1021]/75 text-slate-300 hover:border-white/25 hover:text-white'
                }`}
              >
                {preset.title}
              </button>
            );
          })}
        </div>

        {/* Section Filter */}
        <div className="flex items-center gap-1.5 overflow-x-auto border-b border-white/10 pb-2.5">
          {visibleTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSection(tab.id)}
              className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                section === tab.id
                  ? 'bg-white/12 text-white'
                  : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Synchronized Board Elements */}
      <div className={`grid gap-4 ${compact ? 'grid-cols-1' : 'grid-cols-1 xl:grid-cols-2'}`}>
        {(section === 'all' || section === 'diagram') && activeBoard.mermaidCode && (
          <motion.section
            initial={false}
            animate={
              showDiagram
                ? { opacity: 1, y: 0, scale: 1 }
                : { opacity: 0.16, y: 12, scale: 0.98 }
            }
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className={`rounded-2xl border bg-[#0B1021]/85 p-4 backdrop-blur-md transition-shadow ${
              isPresenting && showDiagram && !showFormulas
                ? 'border-[#2E7DFF]/70 shadow-[0_0_32px_rgba(46,125,255,0.28)]'
                : 'border-white/10'
            }`}
          >
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[#60A5FA]">
                <GitBranch className="h-3.5 w-3.5" />
                <span>Mindmap &amp; Flowchart</span>
              </div>
              {isPresenting && !showDiagram && (
                <span className="text-[10px] text-slate-400">Queued…</span>
              )}
            </div>
            <SafeMermaidDiagram code={activeBoard.mermaidCode} />
          </motion.section>
        )}

        {(section === 'all' || section === 'formulas') && activeBoard.formulasMarkdown && (
          <motion.section
            initial={false}
            animate={
              showFormulas
                ? { opacity: 1, y: 0, scale: 1 }
                : { opacity: 0.16, y: 12, scale: 0.98 }
            }
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className={`rounded-2xl border bg-[#0B1021]/85 p-4 backdrop-blur-md transition-shadow ${
              isPresenting && showFormulas && !showChart
                ? 'border-[#7C3AED]/70 shadow-[0_0_32px_rgba(124,58,237,0.28)]'
                : 'border-white/10'
            }`}
          >
            <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[#60A5FA]">
              <Sigma className="h-3.5 w-3.5" />
              <span>Key Formulas (KaTeX)</span>
            </div>
            <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#05070E]/70 px-4 py-3 text-sm text-[#F5F7FF] [&_.katex-display]:my-3 [&_.katex-display]:overflow-x-auto">
              <ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeKatex]}>
                {activeBoard.formulasMarkdown}
              </ReactMarkdown>
            </div>
          </motion.section>
        )}

        {(section === 'all' || section === 'chart') && activeBoard.chart && (
          <motion.section
            initial={false}
            animate={
              showChart
                ? { opacity: 1, y: 0, scale: 1 }
                : { opacity: 0.16, y: 12, scale: 0.98 }
            }
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className={`rounded-2xl border bg-[#0B1021]/85 p-4 backdrop-blur-md transition-shadow ${
              isPresenting && showChart && !showTable
                ? 'border-[#2E7DFF]/70 shadow-[0_0_32px_rgba(46,125,255,0.28)]'
                : 'border-white/10'
            }`}
          >
            <div className="mb-1 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[#A78BFA]">
              <BarChart3 className="h-3.5 w-3.5" />
              <span>Interactive Graph</span>
            </div>
            <h3 className="mb-3 text-sm font-medium text-slate-100">{activeBoard.chart.title}</h3>
            <div className="h-[220px] w-full rounded-xl border border-white/10 bg-[#05070E]/70 p-2">
              <ResponsiveContainer width="100%" height="100%">
                {activeBoard.chart.type === 'bar' ? (
                  <BarChart data={activeBoard.chart.data} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                    <XAxis dataKey="label" stroke="#94A3B8" fontSize={11} />
                    <YAxis stroke="#94A3B8" fontSize={11} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0B1021',
                        border: '1px solid rgba(255,255,255,0.14)',
                        borderRadius: '10px',
                        color: '#F5F7FF',
                        fontSize: '12px',
                      }}
                    />
                    <Bar
                      dataKey="value"
                      name={activeBoard.chart.primaryLabel}
                      fill="#2E7DFF"
                      radius={[6, 6, 0, 0]}
                    />
                  </BarChart>
                ) : (
                  <LineChart data={activeBoard.chart.data} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                    <XAxis dataKey="label" stroke="#94A3B8" fontSize={11} />
                    <YAxis stroke="#94A3B8" fontSize={11} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0B1021',
                        border: '1px solid rgba(255,255,255,0.14)',
                        borderRadius: '10px',
                        color: '#F5F7FF',
                        fontSize: '12px',
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="value"
                      name={activeBoard.chart.primaryLabel}
                      stroke="#2E7DFF"
                      strokeWidth={2.5}
                      dot={{ r: 3.5, fill: '#60A5FA' }}
                      activeDot={{ r: 5 }}
                    />
                    {activeBoard.chart.secondaryLabel && (
                      <Line
                        type="monotone"
                        dataKey="secondary"
                        name={activeBoard.chart.secondaryLabel}
                        stroke="#7C3AED"
                        strokeWidth={2}
                        strokeDasharray="4 4"
                        dot={{ r: 3, fill: '#A78BFA' }}
                      />
                    )}
                  </LineChart>
                )}
              </ResponsiveContainer>
            </div>
          </motion.section>
        )}

        {(section === 'all' || section === 'table') &&
          (activeBoard.tableMarkdown || activeBoard.notesMarkdown) && (
            <motion.section
              initial={false}
              animate={
                showTable
                  ? { opacity: 1, y: 0, scale: 1 }
                  : { opacity: 0.16, y: 12, scale: 0.98 }
              }
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              className={`rounded-2xl border bg-[#0B1021]/85 p-4 backdrop-blur-md transition-shadow ${
                isPresenting && showTable
                  ? 'border-[#7C3AED]/70 shadow-[0_0_32px_rgba(124,58,237,0.28)]'
                  : 'border-white/10'
              }`}
            >
              <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[#A78BFA]">
                {activeBoard.tableMarkdown ? (
                  <Table2 className="h-3.5 w-3.5" />
                ) : (
                  <BookOpen className="h-3.5 w-3.5" />
                )}
                <span>{activeBoard.tableMarkdown ? 'Table & Key Notes' : 'Key Notes'}</span>
              </div>
              <div className="space-y-4 text-sm text-slate-200">
                {activeBoard.tableMarkdown && (
                  <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#05070E]/70 [&_table]:w-full [&_table]:border-collapse [&_td]:border-t [&_td]:border-white/10 [&_td]:px-3 [&_td]:py-2 [&_td]:text-xs [&_th]:bg-white/5 [&_th]:px-3 [&_th]:py-2 [&_th]:text-left [&_th]:text-[11px] [&_th]:font-semibold [&_th]:uppercase [&_th]:tracking-wider [&_th]:text-slate-300">
                    <ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeKatex]}>
                      {activeBoard.tableMarkdown}
                    </ReactMarkdown>
                  </div>
                )}
                {activeBoard.notesMarkdown && (
                  <div className="space-y-1.5 text-sm leading-relaxed text-slate-200 [&_li]:ml-4 [&_li]:list-disc [&_strong]:text-white">
                    <ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeKatex]}>
                      {activeBoard.notesMarkdown}
                    </ReactMarkdown>
                  </div>
                )}
              </div>
            </motion.section>
          )}
      </div>
    </div>
  );
}
