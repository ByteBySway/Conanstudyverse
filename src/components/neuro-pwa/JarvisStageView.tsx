import { useCallback, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import ReactMarkdown from 'react-markdown';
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
  ArrowRight,
  BarChart3,
  Loader2,
  Mic,
  MicOff,
  Play,
  Send,
  Sigma,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { NeuroOrb } from './NeuroOrb';
import { VoicePresetPicker } from './VoicePresetPicker';
import { streamConanChatReply } from '../../lib/conanChatClient';
import {
  buildJarvisPrompt,
  createJarvisStreamParser,
  INSTANT_JARVIS_DEMOS,
  type JarvisElement,
  type JarvisScene,
} from '../../lib/neuro/jarvisStream';
import {
  createLiveSpeechQueue,
  type JarvisVoiceSpeedMode,
} from '../../lib/neuro/liveSpeechQueue';
import { createBrowserSttEngine, type SttEngine } from '../../lib/neuro/voiceEngines';
import type {
  NeuroLanguage,
  NeuroOrbState,
  NeuroPreferences,
} from '../../lib/neuro/types';

interface JarvisStageViewProps {
  prefs: NeuroPreferences;
  isGuest: boolean;
  onUpdatePrefs: (patch: Partial<NeuroPreferences>) => void;
  onSaveToHistory?: (question: string, summary: string) => void;
}

const LANG_OPTIONS: Array<{ id: NeuroLanguage; label: string }> = [
  { id: 'hinglish', label: 'Hinglish' },
  { id: 'en-IN', label: 'EN' },
  { id: 'hi-IN', label: 'हिन्दी' },
];

function InstantFlowNodes({ nodes }: { nodes: string[] }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {nodes.map((node, idx) => (
        <div key={`${node}_${idx}`} className="flex items-center gap-2">
          <motion.div
            initial={{ opacity: 0, scale: 0.88, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.28, delay: idx * 0.14, ease: [0.16, 1, 0.3, 1] }}
            className="rounded-xl border border-[#2E7DFF]/45 bg-gradient-to-br from-[#101C3D] to-[#0B1021] px-3.5 py-2 text-xs font-semibold text-[#F5F7FF] shadow-[0_0_20px_rgba(46,125,255,0.2)] sm:text-sm"
          >
            {node}
          </motion.div>
          {idx < nodes.length - 1 && (
            <motion.span
              initial={{ opacity: 0, x: -4 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.2, delay: idx * 0.14 + 0.08 }}
              className="text-[#60A5FA]"
              aria-hidden="true"
            >
              <ArrowRight className="h-4 w-4 shrink-0" />
            </motion.span>
          )}
        </div>
      ))}
    </div>
  );
}

function LiveWaveIndicator({ active }: { active: boolean }) {
  const bars = [0.35, 0.85, 0.5, 1, 0.45, 0.9, 0.6];
  return (
    <div aria-hidden="true" className="flex h-4 items-center gap-[2.5px]">
      {bars.map((h, i) => (
        <motion.span
          key={i}
          animate={active ? { scaleY: [0.25, h, 0.3, 0.25] } : { scaleY: 0.25 }}
          transition={
            active
              ? { duration: 0.62 + i * 0.07, repeat: Infinity, ease: 'easeInOut' }
              : { duration: 0.15 }
          }
          className="h-full w-[2.5px] origin-center rounded-full bg-gradient-to-t from-[#2E7DFF] to-[#A78BFA]"
        />
      ))}
    </div>
  );
}

function ElementCard({ element }: { element: JarvisElement }) {
  if (element.kind === 'flow' && element.flowNodes) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 14, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
        className="rounded-2xl border border-[#2E7DFF]/35 bg-[#0B1021]/90 p-4 shadow-[0_0_30px_rgba(46,125,255,0.12)] sm:col-span-2"
      >
        <p className="mb-3 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#60A5FA]">
          Live Flow Map
        </p>
        <InstantFlowNodes nodes={element.flowNodes} />
      </motion.div>
    );
  }

  if (element.kind === 'formula' && element.text) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 14, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
        className="rounded-2xl border border-[#7C3AED]/45 bg-gradient-to-br from-[#120E28] to-[#0B1021] p-4 shadow-[0_0_28px_rgba(124,58,237,0.18)]"
      >
        <div className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#A78BFA]">
          <Sigma className="h-3.5 w-3.5" />
          <span>Formula</span>
        </div>
        <div className="overflow-x-auto text-center text-base text-white [&_.katex-display]:my-1">
          <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>
            {`$$${element.text}$$`}
          </ReactMarkdown>
        </div>
      </motion.div>
    );
  }

  if (element.kind === 'graph' && element.chart) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 14, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        className="rounded-2xl border border-[#2E7DFF]/30 bg-[#0B1021]/90 p-4 sm:col-span-2"
      >
        <div className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#60A5FA]">
          <BarChart3 className="h-3.5 w-3.5" />
          <span>{element.chart.title}</span>
        </div>
        <div className="h-[190px] w-full rounded-xl border border-white/10 bg-[#05070E]/75 p-2">
          <ResponsiveContainer width="100%" height="100%">
            {element.chart.type === 'bar' ? (
              <BarChart data={element.chart.data} margin={{ top: 8, right: 12, left: -14, bottom: 0 }}>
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
                <Bar dataKey="value" fill="#2E7DFF" radius={[6, 6, 0, 0]} />
              </BarChart>
            ) : (
              <LineChart data={element.chart.data} margin={{ top: 8, right: 12, left: -14, bottom: 0 }}>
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
                  stroke="#38BDF8"
                  strokeWidth={2.5}
                  dot={{ r: 3.5, fill: '#2E7DFF' }}
                  isAnimationActive={true}
                  animationDuration={550}
                />
              </LineChart>
            )}
          </ResponsiveContainer>
        </div>
      </motion.div>
    );
  }

  if (element.kind === 'takeaway' && element.text) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
        className="rounded-2xl border border-amber-400/35 bg-gradient-to-r from-amber-500/12 to-[#0B1021] p-4 sm:col-span-2"
      >
        <p className="mb-1 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-amber-300">
          <Zap className="h-3 w-3" />
          <span>Key Takeaway</span>
        </p>
        <p className="text-sm font-medium text-amber-50">{element.text}</p>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, x: -10 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
      className="flex items-start gap-2.5 rounded-2xl border border-white/10 bg-[#0B1021]/85 p-3.5"
    >
      <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#38BDF8] shadow-[0_0_8px_#38BDF8]" />
      <p className="text-sm leading-relaxed text-slate-200">{element.text}</p>
    </motion.div>
  );
}

export function JarvisStageView({
  prefs,
  isGuest,
  onUpdatePrefs,
  onSaveToHistory,
}: JarvisStageViewProps) {
  const [scene, setScene] = useState<JarvisScene>(INSTANT_JARVIS_DEMOS[0]);
  const [input, setInput] = useState('');
  const [lastQuestion, setLastQuestion] = useState('');
  const [liveCaption, setLiveCaption] = useState('');
  const [engineLabel, setEngineLabel] = useState('');
  const [speedMode, setSpeedMode] = useState<JarvisVoiceSpeedMode>('studio');
  const [muted, setMuted] = useState(!prefs.autoSpeakVoiceReplies);
  const [streaming, setStreaming] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [listening, setListening] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [showVoices, setShowVoices] = useState(false);

  const sttRef = useRef<SttEngine | null>(null);
  const queueRef = useRef<ReturnType<typeof createLiveSpeechQueue> | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    sttRef.current = createBrowserSttEngine();
    queueRef.current = createLiveSpeechQueue({
      onCaption: (txt) => setLiveCaption(txt),
      onSpeakingChange: (val) => setSpeaking(val),
      onEngineLabel: (label) => setEngineLabel(label),
    });
    return () => {
      sttRef.current?.abort();
      queueRef.current?.stop();
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    queueRef.current?.configure({
      language: prefs.language,
      presetId: prefs.voicePresetId,
      speedMode,
      muted,
    });
  }, [muted, prefs.language, prefs.voicePresetId, speedMode]);

  const stopAll = useCallback(() => {
    sttRef.current?.abort();
    queueRef.current?.stop();
    abortRef.current?.abort();
    abortRef.current = null;
    setListening(false);
    setStreaming(false);
    setSpeaking(false);
  }, []);

  const playInstantDemo = useCallback((demo: JarvisScene) => {
    stopAll();
    setErrorMsg('');
    setLastQuestion(demo.title);
    setScene({
      title: demo.title,
      subtitle: demo.subtitle,
      spokenLines: [],
      elements: [],
    });
    setLiveCaption(demo.spokenLines[0] || '');

    // Immediately speak sentence 1 and progressively pop every visual element at 0ms start!
    demo.spokenLines.forEach((line) => queueRef.current?.enqueue(line));
    demo.elements.forEach((el, idx) => {
      globalThis.setTimeout(() => {
        setScene((prev) =>
          prev.title === demo.title && !prev.elements.some((x) => x.id === el.id)
            ? { ...prev, elements: [...prev.elements, el] }
            : prev,
        );
      }, idx * 750);
    });
  }, [stopAll]);

  const askJarvis = useCallback(
    async (rawQuestion: string) => {
      const q = rawQuestion.trim();
      if (!q) return;

      stopAll();
      setErrorMsg('');
      setInput('');
      setLastQuestion(q);
      setLiveCaption('Connecting live stage…');
      setStreaming(true);

      // Immediately clear stage so user sees instant reaction (<16ms!)
      setScene({
        title: q.slice(0, 48),
        subtitle: `${prefs.selectedClass} · Presenting Live`,
        spokenLines: [],
        elements: [],
      });

      const controller = new AbortController();
      abortRef.current = controller;

      const parser = createJarvisStreamParser({
        onSceneUpdate: (updated) => {
          setScene(updated);
          scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
        },
        onSpeakLine: (line) => {
          setLiveCaption(line);
          queueRef.current?.enqueue(line);
        },
      });

      try {
        // Always route live Jarvis requests through ultra-fast gemini-3.1-flash-lite for <1s TTFT
        const res = await streamConanChatReply({
          messages: [
            {
              role: 'user',
              content: buildJarvisPrompt(q, prefs.language, prefs.selectedClass),
            },
          ],
          selectedClass: prefs.selectedClass,
          board: prefs.board,
          model: 'gemini-3.1-flash-lite',
          isGuest,
          signal: controller.signal,
          onDelta: (_delta, accumulated) => {
            parser.pushAccumulated(accumulated);
          },
        });

        const finalScene = parser.finish(res.text);
        setScene(finalScene);
        onSaveToHistory?.(
          q,
          finalScene.spokenLines.join(' ') ||
            finalScene.elements.map((e) => e.text).filter(Boolean).join(' • '),
        );
      } catch (err) {
        if ((err as { name?: string })?.name !== 'AbortError') {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : 'Could not reach CONAN NEURO right now. Try again.',
          );
          setLiveCaption('');
        }
      } finally {
        abortRef.current = null;
        setStreaming(false);
      }
    },
    [isGuest, onSaveToHistory, prefs.board, prefs.language, prefs.selectedClass, stopAll],
  );

  const toggleMic = () => {
    if (listening) {
      sttRef.current?.stop();
      setListening(false);
      return;
    }
    // Instant barge-in: cut off current speech & listen immediately
    queueRef.current?.stop();
    abortRef.current?.abort();
    setStreaming(false);
    setErrorMsg('');

    if (!sttRef.current?.supported) {
      setErrorMsg('Voice input needs Chrome, Edge, or Android Chrome.');
      return;
    }

    setListening(true);
    setLiveCaption('Listening… speak now');
    let finalCaptured = '';

    sttRef.current.start(prefs.language, {
      onInterim: (txt) => {
        finalCaptured = txt;
        setInput(txt);
        setLiveCaption(txt);
      },
      onFinal: (txt) => {
        finalCaptured = txt;
      },
      onError: (msg) => {
        setErrorMsg(msg);
        setListening(false);
      },
      onEnd: () => {
        setListening(false);
        if (finalCaptured.trim()) {
          void askJarvis(finalCaptured);
        }
      },
    });
  };

  const orbState: NeuroOrbState = listening
    ? 'listening'
    : streaming && !speaking
      ? 'thinking'
      : speaking
        ? 'speaking'
        : 'idle';

  return (
    <div className="flex h-full min-h-0 w-full flex-col overflow-hidden bg-[radial-gradient(ellipse_at_top,rgba(46,125,255,0.12),transparent_52%),#05070E]">
      {/* Compact Top Control HUD */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#070B16]/85 px-3 py-2 backdrop-blur-md sm:px-5">
        <div className="flex items-center gap-2.5">
          <NeuroOrb state={orbState} size="sm" onClick={toggleMic} ariaLabel="Tap to speak to Jarvis" />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#60A5FA]">
                Jarvis Live
              </span>
              <LiveWaveIndicator active={speaking || listening || streaming} />
            </div>
            <p className="truncate text-[11px] text-slate-400">
              {listening
                ? 'Listening…'
                : streaming && !speaking
                  ? 'Building display…'
                  : speaking
                    ? engineLabel || 'Speaking live…'
                    : 'Ready · Zero-wait voice + board'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Voice Engine Switch */}
          <div className="inline-flex rounded-lg border border-white/10 bg-[#05070E] p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setSpeedMode('studio')}
              className={`rounded-md px-2 py-1 font-medium transition ${
                speedMode === 'studio'
                  ? 'bg-[#7C3AED]/30 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Human Voice
            </button>
            <button
              type="button"
              onClick={() => setSpeedMode('instant')}
              className={`rounded-md px-2 py-1 font-medium transition ${
                speedMode === 'instant'
                  ? 'bg-[#2E7DFF]/25 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Browser Fast
            </button>
          </div>

          {/* Language Pills */}
          <div className="hidden items-center gap-1 sm:flex">
            {LANG_OPTIONS.map((l) => (
              <button
                key={l.id}
                type="button"
                onClick={() => onUpdatePrefs({ language: l.id })}
                className={`rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                  prefs.language === l.id
                    ? 'border-[#2E7DFF]/60 bg-[#2E7DFF]/18 text-white'
                    : 'border-white/10 bg-[#05070E] text-slate-400 hover:text-white'
                }`}
              >
                {l.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowVoices((v) => !v)}
            className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
              showVoices
                ? 'border-[#7C3AED]/60 bg-[#7C3AED]/20 text-white'
                : 'border-white/10 bg-[#05070E] text-slate-300 hover:text-white'
            }`}
          >
            Voice
          </button>

          <button
            type="button"
            onClick={() => {
              const next = !muted;
              setMuted(next);
              if (next) queueRef.current?.stop();
              onUpdatePrefs({ autoSpeakVoiceReplies: !next });
            }}
            aria-label={muted ? 'Unmute Jarvis' : 'Mute Jarvis'}
            className={`flex h-7 w-7 items-center justify-center rounded-lg border transition ${
              muted
                ? 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                : 'border-white/10 bg-[#05070E] text-slate-200 hover:text-white'
            }`}
          >
            {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
          </button>

          {(speaking || streaming || listening) && (
            <button
              type="button"
              onClick={stopAll}
              aria-label="Stop presentation"
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-rose-400/40 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25"
            >
              <Square className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      {/* Expandable Voice Preset Drawer */}
      <AnimatePresence>
        {showVoices && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="shrink-0 overflow-hidden border-b border-white/10 bg-[#070B16]/95 px-3 py-2.5 sm:px-5"
          >
            <VoicePresetPicker
              selectedPresetId={prefs.voicePresetId}
              language={prefs.language}
              preferNeural={speedMode === 'studio' || prefs.useNeuralTtsWhenAvailable}
              compact
              onSelect={(id) => onUpdatePrefs({ voicePresetId: id })}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Live Holographic Display Stage */}
      <div className="flex-1 overflow-y-auto px-4 pb-6 pt-4 sm:px-6">
        <div className="mx-auto flex w-full max-w-4xl flex-col gap-4">
          {/* Instant Zero-Latency Demo Strip */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <span className="shrink-0 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">
              Instant Demo:
            </span>
            {INSTANT_JARVIS_DEMOS.map((demo) => (
              <button
                key={demo.title}
                type="button"
                onClick={() => playInstantDemo(demo)}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/12 bg-[#0B1021]/85 px-2.5 py-1 text-[11px] font-medium text-slate-200 transition hover:border-[#2E7DFF]/55 hover:text-white"
              >
                <Play className="h-2.5 w-2.5 text-[#60A5FA]" />
                <span>{demo.title}</span>
              </button>
            ))}
          </div>

          {/* Stage Title & Subtitle */}
          <div className="rounded-2xl border border-[#2E7DFF]/25 bg-gradient-to-br from-[#0B132B]/90 via-[#080D1F]/90 to-[#120D28]/90 px-5 py-4 shadow-[0_0_40px_rgba(46,125,255,0.12)]">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#60A5FA]">
              {scene.subtitle || 'CONAN NEURO · Live Visual Presentation'}
            </p>
            <h2 className="font-display mt-1 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
              {scene.title || 'Ask anything — I will speak & draw live'}
            </h2>
            {lastQuestion && lastQuestion !== scene.title && (
              <p className="mt-1 text-xs text-slate-400">Query: &ldquo;{lastQuestion}&rdquo;</p>
            )}

            {/* Real-Time Spoken Caption */}
            {liveCaption && (
              <motion.div
                key={liveCaption}
                initial={{ opacity: 0.45, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22 }}
                className="mt-3 flex items-start gap-2 rounded-xl border border-white/10 bg-[#05070E]/75 px-3.5 py-2.5 text-sm leading-relaxed text-slate-100"
              >
                <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#A78BFA]" />
                <span>{liveCaption}</span>
              </motion.div>
            )}
          </div>

          {errorMsg && (
            <p className="rounded-xl border border-amber-400/30 bg-amber-500/12 px-4 py-2.5 text-xs text-amber-200">
              {errorMsg}
            </p>
          )}

          {/* Live Materializing Visual Grid */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            {scene.elements.map((el) => (
              <ElementCard key={el.id} element={el} />
            ))}
          </div>

          {streaming && scene.elements.length === 0 && (
            <div className="flex items-center justify-center gap-2 py-8 text-sm text-slate-400">
              <Loader2 className="h-4 w-4 animate-spin text-[#60A5FA]" />
              <span>Building visual elements live…</span>
            </div>
          )}

          <div ref={scrollEndRef} />
        </div>
      </div>

      {/* Bottom Direct Voice + Question Bar */}
      <div className="shrink-0 border-t border-white/10 bg-[#070B16]/95 px-3 py-3 backdrop-blur-md sm:px-5">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void askJarvis(input);
          }}
          className="mx-auto flex w-full max-w-4xl items-center gap-2 rounded-2xl border border-[#2E7DFF]/35 bg-[#05070E] p-1.5 shadow-[0_0_24px_rgba(46,125,255,0.16)] focus-within:border-[#60A5FA]"
        >
          <button
            type="button"
            onClick={toggleMic}
            aria-label={listening ? 'Stop listening' : 'Speak to Jarvis'}
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white transition ${
              listening
                ? 'bg-rose-500 animate-pulse'
                : 'bg-gradient-to-br from-[#2E7DFF] to-[#7C3AED] hover:brightness-110'
            }`}
          >
            {listening ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
          </button>

          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Bol ya likh de: 'Explain photosynthesis', 'Gravitation formulas'…"
            className="min-w-0 flex-1 bg-transparent px-2 text-sm text-white placeholder:text-slate-500 focus:outline-none"
          />

          <button
            type="submit"
            disabled={!input.trim() && !streaming}
            onClick={(e) => {
              if (streaming && !input.trim()) {
                e.preventDefault();
                stopAll();
              }
            }}
            aria-label={streaming && !input.trim() ? 'Stop' : 'Present live'}
            className="flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-white px-4 text-xs font-bold text-[#05070E] transition hover:bg-indigo-100 disabled:opacity-40"
          >
            {streaming && !input.trim() ? (
              <Square className="h-3.5 w-3.5" />
            ) : (
              <>
                <span className="hidden sm:inline">Present</span>
                <Send className="h-3.5 w-3.5" />
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
