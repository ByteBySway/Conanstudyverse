import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  FileText,
  Layers,
  Mic,
  MicOff,
  Minus,
  Monitor,
  Play,
  RotateCcw,
  Send,
  Smartphone,
  Square,
  Trash2,
  X,
} from 'lucide-react';

type DeviceMode = 'windows' | 'android';
type ScenarioId = 'youtube' | 'pdf' | 'rewrite';

interface ScenarioConfig {
  id: ScenarioId;
  shortLabel: string;
  sourceLabel: string;
  prompt: string;
  responseText: string;
  documentTitle: string;
  documentBody: string;
  replacementText?: string;
}

const SCENARIOS: ScenarioConfig[] = [
  {
    id: 'youtube',
    shortLabel: 'YouTube Concept (Hinglish)',
    sourceLabel: 'Lecture video · Electromagnetic Induction',
    prompt: 'Explain this part in simple Hinglish.',
    documentTitle: 'Faraday’s Law — Visual Pause Frame',
    documentBody:
      'Induced EMF in a closed loop is directly proportional to the rate of change of magnetic flux through the loop: ε = −dΦ/dt.',
    responseText:
      'Simple Hinglish mein: jab bhi kisi coil ke through magnetic field lines badalti hain (flux change hota hai), coil mein electricity (induced EMF) paida hoti hai. Minus sign Lenz’s Law dikhata hai — matlab induced current us change ka oppose karta hai jisne usse banaya.',
  },
  {
    id: 'pdf',
    shortLabel: 'PDF Page Summary',
    sourceLabel: 'Physics PDF · Chapter 6, Page 4',
    prompt: 'Summarise this page.',
    documentTitle: 'Active PDF Region · Selected Page',
    documentBody:
      'Section 6.4 discusses motional electromotive force generated when a straight conductor of length l moves perpendicular to a uniform magnetic field B with velocity v.',
    responseText:
      'Key points from this page: (1) A conductor moving perpendicular to magnetic field B develops motional EMF equal to B·l·v. (2) Maximum EMF occurs when motion is at 90° to the field. (3) Energy comes from the mechanical work needed to move the conductor against the opposing magnetic force.',
  },
  {
    id: 'rewrite',
    shortLabel: 'Text Replacement',
    sourceLabel: 'Draft document · Highlighted paragraph',
    prompt: 'Replace this paragraph with a more professional version.',
    documentTitle: 'Editable Draft Paragraph',
    documentBody:
      'Hi sir, I want to tell you that our team did the science project testing yesterday and most things worked fine except one sensor gave weird readings so we are checking it again today.',
    replacementText:
      'Dear Sir, our team completed preliminary testing for the science project yesterday. Most subsystems performed as expected; however, one sensor returned inconsistent readings, which we are recalibrating and verifying today.',
    responseText:
      'Prepared a clearer, professional revision below. Nothing in your document has been changed yet — review the preview and confirm before applying.',
  },
];

interface NeuroInterfacePreviewProps {
  reducedMotion?: boolean;
  onOpenLearn?: () => void;
}

export function NeuroInterfacePreview({
  reducedMotion = false,
  onOpenLearn,
}: NeuroInterfacePreviewProps) {
  const [device, setDevice] = useState<DeviceMode>('windows');
  const [scenarioId, setScenarioId] = useState<ScenarioId>('youtube');
  const [expanded, setExpanded] = useState(true);
  const [screenContextOn, setScreenContextOn] = useState(true);
  const [micOn, setMicOn] = useState(true);
  const [contextCleared, setContextCleared] = useState(false);
  const [rewriteApplied, setRewriteApplied] = useState(false);
  const [rewriteDismissed, setRewriteDismissed] = useState(false);

  const [streamIndex, setStreamIndex] = useState(0);
  const [isStreaming, setIsStreaming] = useState(false);
  const [customPrompt, setCustomPrompt] = useState('');
  const [submittedCustomPrompt, setSubmittedCustomPrompt] = useState<string | null>(null);

  const timerRef = useRef<number | null>(null);

  const scenario = useMemo(
    () => SCENARIOS.find((item) => item.id === scenarioId) ?? SCENARIOS[0],
    [scenarioId],
  );

  const activeResponse = useMemo(() => {
    if (submittedCustomPrompt) {
      return 'This is an interactive interface preview using local sample output. For real AI explanations, image/PDF analysis, and voice tutoring right now, open CONAN AI Chat or Tutor Display Mode.';
    }
    if (!screenContextOn) {
      return 'Screen context is turned off. CONAN NEURO only analyses your screen when you explicitly grant access for the active task.';
    }
    return scenario.responseText;
  }, [scenario.responseText, screenContextOn, submittedCustomPrompt]);

  const responseWords = useMemo(() => activeResponse.split(' '), [activeResponse]);

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => {
    clearTimer();
    if (reducedMotion) {
      setStreamIndex(responseWords.length);
      setIsStreaming(false);
      return;
    }

    setStreamIndex(0);
    setIsStreaming(true);

    let current = 0;
    const step = () => {
      current += 1;
      setStreamIndex(current);
      if (current < responseWords.length) {
        timerRef.current = window.setTimeout(step, 34);
      } else {
        setIsStreaming(false);
        timerRef.current = null;
      }
    };

    timerRef.current = window.setTimeout(step, 120);
    return clearTimer;
  }, [activeResponse, reducedMotion, responseWords.length]);

  const handleSelectScenario = (nextId: ScenarioId) => {
    setScenarioId(nextId);
    setSubmittedCustomPrompt(null);
    setContextCleared(false);
    setRewriteApplied(false);
    setRewriteDismissed(false);
    setExpanded(true);
  };

  const handleStopStreaming = () => {
    clearTimer();
    setIsStreaming(false);
  };

  const handleReplay = () => {
    clearTimer();
    if (reducedMotion) {
      setStreamIndex(responseWords.length);
      return;
    }
    setStreamIndex(0);
    setIsStreaming(true);
    let current = 0;
    const step = () => {
      current += 1;
      setStreamIndex(current);
      if (current < responseWords.length) {
        timerRef.current = window.setTimeout(step, 34);
      } else {
        setIsStreaming(false);
        timerRef.current = null;
      }
    };
    timerRef.current = window.setTimeout(step, 60);
  };

  const handleCustomSubmit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = customPrompt.trim();
    if (!trimmed) return;
    setSubmittedCustomPrompt(trimmed);
    setContextCleared(false);
    setCustomPrompt('');
    setExpanded(true);
  };

  const displayedResponse = responseWords.slice(0, streamIndex).join(' ');
  const activeDocumentText =
    scenario.id === 'rewrite' && rewriteApplied && scenario.replacementText
      ? scenario.replacementText
      : scenario.documentBody;

  const taskMemoryLabel = contextCleared
    ? 'Cleared'
    : submittedCustomPrompt
      ? 'Preview prompt only'
      : '1 active task';

  const handleOpenLiveLearn = () => {
    if (onOpenLearn) {
      onOpenLearn();
      return;
    }
    window.history.pushState(null, '', '/learn');
    window.dispatchEvent(new PopStateEvent('popstate'));
  };

  return (
    <div className="space-y-6">
      {/* Control Strip */}
      <div className="flex flex-col gap-4 border-b border-white/10 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-2">
          <p className="text-xs font-medium tracking-[0.18em] text-cyan-300/90 uppercase">
            Interactive interface preview
          </p>
          <p className="text-sm text-slate-400">
            Explore the planned floating overlay concept below. Native Windows and Android apps are
            currently in development.
          </p>
        </div>

        <div
          className="inline-flex shrink-0 border-b border-white/15"
          role="tablist"
          aria-label="Preview device form factor"
        >
          <button
            type="button"
            role="tab"
            aria-selected={device === 'windows'}
            onClick={() => {
              setDevice('windows');
              setExpanded(true);
            }}
            className={`inline-flex min-h-[40px] items-center gap-2 border-b-2 px-4 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
              device === 'windows'
                ? 'border-cyan-400 text-white'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Monitor className="h-4 w-4" aria-hidden="true" />
            <span>Windows Edge Notch</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={device === 'android'}
            onClick={() => {
              setDevice('android');
              setExpanded(true);
            }}
            className={`inline-flex min-h-[40px] items-center gap-2 border-b-2 px-4 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
              device === 'android'
                ? 'border-cyan-400 text-white'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Smartphone className="h-4 w-4" aria-hidden="true" />
            <span>Android Bubble</span>
          </button>
        </div>
      </div>

      {/* Scenario Selector */}
      <div
        className="flex flex-wrap items-center gap-x-6 gap-y-2"
        role="group"
        aria-label="Sample interaction scenarios"
      >
        <span className="text-xs tracking-[0.14em] text-slate-500 uppercase">Try a scenario:</span>
        {SCENARIOS.map((item) => {
          const isActive = item.id === scenarioId && !submittedCustomPrompt;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectScenario(item.id)}
              className={`min-h-[36px] border-b text-sm transition-colors whitespace-nowrap ${
                isActive
                  ? 'border-cyan-400 font-medium text-cyan-200'
                  : 'border-transparent text-slate-400 hover:border-white/25 hover:text-white'
              }`}
            >
              {item.shortLabel}
            </button>
          );
        })}
      </div>

      {/* Simulated Device Surface */}
      <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#050a14]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_70%_50%_at_78%_20%,rgba(34,211,238,0.09),transparent_65%)]"
        />

        {device === 'windows' ? (
          <div className="relative min-h-[470px] p-5 sm:p-8 lg:min-h-[500px]">
            {/* Minimalist Desktop Canvas Representation */}
            <div className="max-w-xl space-y-5 pt-4 pr-4 lg:pt-8">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <FileText className="h-3.5 w-3.5 text-cyan-400/70" aria-hidden="true" />
                <span>{scenario.sourceLabel}</span>
              </div>

              <div className="space-y-3 border-t border-white/8 pt-5">
                <h3 className="font-display text-lg font-medium text-slate-200 sm:text-xl">
                  {scenario.documentTitle}
                </h3>
                <p
                  className={`text-sm leading-7 transition-colors sm:text-base ${
                    screenContextOn ? 'text-slate-300' : 'text-slate-500'
                  }`}
                >
                  {activeDocumentText}
                </p>
                {scenario.id === 'rewrite' && rewriteApplied && (
                  <p className="inline-flex items-center gap-1.5 text-xs text-cyan-300">
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Replacement applied inside preview workspace</span>
                  </p>
                )}
              </div>

              <div className="space-y-1.5 border-t border-white/8 pt-4 text-xs text-slate-500">
                <p>Prototype view · Sample context shown for interface demonstration only</p>
                <button
                  type="button"
                  onClick={handleOpenLiveLearn}
                  className="text-cyan-300 underline decoration-cyan-400/40 underline-offset-4 transition-colors hover:text-cyan-200"
                >
                  Need live PDF and voice tutoring now? Open Tutor Display Mode
                </button>
              </div>
            </div>

            {/* Windows Floating Edge Notch / Expanded Panel */}
            <div className="mt-8 flex justify-end lg:mt-0 lg:absolute lg:top-1/2 lg:right-0 lg:-translate-y-1/2">
              <AnimatePresence mode="wait">
                {!expanded ? (
                  <motion.button
                    key="win-notch"
                    type="button"
                    initial={reducedMotion ? false : { opacity: 0, x: 16 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={reducedMotion ? undefined : { opacity: 0, x: 16 }}
                    transition={{ duration: 0.2 }}
                    onClick={() => setExpanded(true)}
                    aria-label="Expand CONAN NEURO edge notch"
                    className="group flex items-center gap-3 rounded-l-xl border border-r-0 border-cyan-400/30 bg-[#071020]/95 px-3.5 py-5 text-left backdrop-blur-xl transition-colors hover:border-cyan-300/60"
                  >
                    <span
                      aria-hidden="true"
                      className="h-12 w-[2px] bg-cyan-400 transition-transform group-hover:scale-y-110"
                    />
                    <span className="flex flex-col">
                      <span className="font-display text-xs font-semibold tracking-[0.2em] text-white">
                        NEURO
                      </span>
                      <span className="text-[11px] text-slate-400">Open notch</span>
                    </span>
                  </motion.button>
                ) : (
                  <motion.div
                    key="win-panel"
                    initial={reducedMotion ? false : { opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={reducedMotion ? undefined : { opacity: 0, x: 20 }}
                    transition={{ duration: 0.24, ease: [0.2, 0.8, 0.2, 1] }}
                    className="w-full max-w-[400px] overflow-hidden rounded-xl border border-cyan-400/22 bg-[#071020]/96 shadow-2xl shadow-black/60 backdrop-blur-xl lg:mr-5"
                  >
                    <PanelContent
                      deviceLabel="Windows · Edge Notch"
                      screenContextOn={screenContextOn}
                      micOn={micOn}
                      taskMemoryLabel={taskMemoryLabel}
                      prompt={submittedCustomPrompt ?? scenario.prompt}
                      displayedResponse={displayedResponse}
                      isStreaming={isStreaming}
                      showRewriteConfirm={
                        scenario.id === 'rewrite' &&
                        !submittedCustomPrompt &&
                        screenContextOn &&
                        !rewriteApplied &&
                        !rewriteDismissed &&
                        !isStreaming
                      }
                      originalText={scenario.documentBody}
                      replacementText={scenario.replacementText}
                      customPrompt={customPrompt}
                      onCustomPromptChange={setCustomPrompt}
                      onCustomSubmit={handleCustomSubmit}
                      onToggleScreen={() => setScreenContextOn((prev) => !prev)}
                      onToggleMic={() => setMicOn((prev) => !prev)}
                      onClearContext={() => {
                        setContextCleared(true);
                        setSubmittedCustomPrompt(null);
                      }}
                      onCollapse={() => setExpanded(false)}
                      onStopStreaming={handleStopStreaming}
                      onReplay={handleReplay}
                      onApplyRewrite={() => setRewriteApplied(true)}
                      onDismissRewrite={() => setRewriteDismissed(true)}
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        ) : (
          /* Android Phone Mock Canvas */
          <div className="relative flex min-h-[520px] flex-col items-center justify-center gap-8 px-5 py-8 sm:flex-row sm:items-start sm:justify-center sm:gap-12">
            <div className="relative flex h-[500px] w-full max-w-[310px] flex-col overflow-hidden rounded-[28px] border border-white/15 bg-[#03070f] p-4 shadow-2xl shadow-black/70">
              {/* Top Minimalist Bar */}
              <div className="flex items-center justify-between border-b border-white/8 pb-3 text-[11px] text-slate-500">
                <span>Android preview</span>
                <span>{screenContextOn ? 'Screen shared' : 'Screen off'}</span>
              </div>

              {/* Underlying App Screen */}
              <div className="mt-4 space-y-2.5 text-left">
                <p className="text-[11px] text-cyan-300/80">{scenario.sourceLabel}</p>
                <h3 className="font-display text-sm font-medium text-slate-200">
                  {scenario.documentTitle}
                </h3>
                <p className="line-clamp-4 text-xs leading-relaxed text-slate-400">
                  {activeDocumentText}
                </p>
              </div>

              {/* Floating Bubble or Expanded Bottom Panel */}
              <div className="mt-auto">
                <AnimatePresence mode="wait">
                  {!expanded ? (
                    <motion.div
                      key="android-bubble"
                      initial={reducedMotion ? false : { opacity: 0, scale: 0.88 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={reducedMotion ? undefined : { opacity: 0, scale: 0.88 }}
                      transition={{ duration: 0.18 }}
                      className="flex justify-end pb-2"
                    >
                      <button
                        type="button"
                        onClick={() => setExpanded(true)}
                        aria-label="Expand CONAN NEURO floating bubble"
                        className="flex h-14 w-14 flex-col items-center justify-center rounded-full border border-cyan-400/45 bg-[#071020] text-cyan-200 shadow-lg shadow-black/60 transition-transform hover:scale-105"
                      >
                        <span className="font-display text-[11px] font-semibold tracking-[0.12em]">
                          N
                        </span>
                      </button>
                    </motion.div>
                  ) : (
                    <motion.div
                      key="android-sheet"
                      initial={reducedMotion ? false : { opacity: 0, y: 18 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={reducedMotion ? undefined : { opacity: 0, y: 18 }}
                      transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}
                      className="overflow-hidden rounded-2xl border border-cyan-400/25 bg-[#071020]/98"
                    >
                      <PanelContent
                        compact
                        deviceLabel="Android · Overlay"
                        screenContextOn={screenContextOn}
                        micOn={micOn}
                        taskMemoryLabel={taskMemoryLabel}
                        prompt={submittedCustomPrompt ?? scenario.prompt}
                        displayedResponse={displayedResponse}
                        isStreaming={isStreaming}
                        showRewriteConfirm={
                          scenario.id === 'rewrite' &&
                          !submittedCustomPrompt &&
                          screenContextOn &&
                          !rewriteApplied &&
                          !rewriteDismissed &&
                          !isStreaming
                        }
                        originalText={scenario.documentBody}
                        replacementText={scenario.replacementText}
                        customPrompt={customPrompt}
                        onCustomPromptChange={setCustomPrompt}
                        onCustomSubmit={handleCustomSubmit}
                        onToggleScreen={() => setScreenContextOn((prev) => !prev)}
                        onToggleMic={() => setMicOn((prev) => !prev)}
                        onClearContext={() => {
                          setContextCleared(true);
                          setSubmittedCustomPrompt(null);
                        }}
                        onCollapse={() => setExpanded(false)}
                        onStopStreaming={handleStopStreaming}
                        onReplay={handleReplay}
                        onApplyRewrite={() => setRewriteApplied(true)}
                        onDismissRewrite={() => setRewriteDismissed(true)}
                      />
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>

            <div className="max-w-xs space-y-4 pt-2 text-left sm:pt-12">
              <h3 className="font-display text-lg font-medium text-white">
                Permission-first overlay behaviour
              </h3>
              <p className="text-sm leading-6 text-slate-400">
                On Android, the planned floating bubble only requests MediaProjection screen access
                when you activate context sharing, keeping the mic and overlay state transparent.
              </p>
              <button
                type="button"
                onClick={() => setExpanded((prev) => !prev)}
                className="inline-flex min-h-[40px] items-center border border-white/15 px-4 text-sm text-slate-200 transition-colors hover:border-cyan-400/50 hover:text-white"
              >
                {expanded ? 'Collapse to floating bubble' : 'Expand assistant overlay'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

interface PanelContentProps {
  compact?: boolean;
  deviceLabel: string;
  screenContextOn: boolean;
  micOn: boolean;
  taskMemoryLabel: string;
  prompt: string;
  displayedResponse: string;
  isStreaming: boolean;
  showRewriteConfirm: boolean;
  originalText?: string;
  replacementText?: string;
  customPrompt: string;
  onCustomPromptChange: (value: string) => void;
  onCustomSubmit: (event: FormEvent) => void;
  onToggleScreen: () => void;
  onToggleMic: () => void;
  onClearContext: () => void;
  onCollapse: () => void;
  onStopStreaming: () => void;
  onReplay: () => void;
  onApplyRewrite: () => void;
  onDismissRewrite: () => void;
}

function PanelContent({
  compact = false,
  deviceLabel,
  screenContextOn,
  micOn,
  taskMemoryLabel,
  prompt,
  displayedResponse,
  isStreaming,
  showRewriteConfirm,
  originalText,
  replacementText,
  customPrompt,
  onCustomPromptChange,
  onCustomSubmit,
  onToggleScreen,
  onToggleMic,
  onClearContext,
  onCollapse,
  onStopStreaming,
  onReplay,
  onApplyRewrite,
  onDismissRewrite,
}: PanelContentProps) {
  return (
    <div className={compact ? 'space-y-2.5 p-3' : 'space-y-4 p-4'}>
      {/* Panel Header */}
      <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
        <div className="min-w-0">
          <p className="font-display text-xs font-semibold tracking-[0.2em] text-white">
            CONAN NEURO
          </p>
          <p className="truncate text-[11px] text-slate-400">{deviceLabel}</p>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={onToggleScreen}
            aria-label={screenContextOn ? 'Turn off screen context' : 'Enable screen context'}
            title={screenContextOn ? 'Screen context enabled' : 'Screen context disabled'}
            className={`inline-flex h-8 w-8 items-center justify-center rounded-md transition-colors ${
              screenContextOn
                ? 'bg-cyan-400/15 text-cyan-200 hover:bg-cyan-400/25'
                : 'text-slate-500 hover:bg-white/8 hover:text-slate-300'
            }`}
          >
            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onToggleMic}
            aria-label={micOn ? 'Mute microphone preview' : 'Enable microphone preview'}
            title={micOn ? 'Mic ready' : 'Mic muted'}
            className={`inline-flex h-8 w-8 items-center justify-center rounded-md transition-colors ${
              micOn
                ? 'text-cyan-200 hover:bg-white/8'
                : 'text-slate-500 hover:bg-white/8 hover:text-slate-300'
            }`}
          >
            {micOn ? (
              <Mic className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <MicOff className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            onClick={onClearContext}
            aria-label="Clear active task context"
            title="Clear task context"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-white/8 hover:text-white"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onCollapse}
            aria-label="Minimise floating panel"
            title="Minimise"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-white/8 hover:text-white"
          >
            <Minus className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Unboxed State Metadata */}
      <p className="text-[11px] text-slate-400">
        Screen: {screenContextOn ? 'Authorised' : 'Off'} · Mic: {micOn ? 'Ready' : 'Muted'} ·
        Context: {taskMemoryLabel}
      </p>

      {/* Active Prompt */}
      <div className="border-l-2 border-white/15 pl-3 text-xs text-slate-300">{prompt}</div>

      {/* Streaming Response Output */}
      <div className="space-y-2">
        <p
          className={`leading-relaxed text-slate-100 ${
            compact ? 'max-h-[96px] overflow-y-auto text-[11px]' : 'text-xs sm:text-[13px]'
          }`}
          aria-live="polite"
        >
          {displayedResponse}
          {isStreaming && (
            <span
              aria-hidden="true"
              className="ml-0.5 inline-block h-3 w-[2px] translate-y-0.5 bg-cyan-400"
            />
          )}
        </p>

        {/* Interrupt / Replay Controls */}
        <div className="flex items-center gap-4 text-[11px]">
          {isStreaming ? (
            <button
              type="button"
              onClick={onStopStreaming}
              className="inline-flex items-center gap-1 text-slate-300 transition-colors hover:text-cyan-200"
            >
              <Square className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
              <span>Interrupt</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onReplay}
              className="inline-flex items-center gap-1 text-slate-400 transition-colors hover:text-cyan-200"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span>Replay stream</span>
            </button>
          )}
          <span className="inline-flex items-center gap-1 text-slate-500">
            <Play className="h-2.5 w-2.5" aria-hidden="true" />
            <span>Preview output</span>
          </span>
        </div>
      </div>

      {/* Rewrite Confirmation Diff */}
      {showRewriteConfirm && replacementText && originalText && (
        <div className="space-y-2.5 border-t border-cyan-400/20 pt-2.5">
          <p className="text-[11px] font-medium text-cyan-200">
            Confirm replacement before editing
          </p>
          {!compact && (
            <p className="line-clamp-2 text-[11px] text-slate-400 line-through">{originalText}</p>
          )}
          <p className="text-[11px] leading-relaxed text-slate-200">{replacementText}</p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onApplyRewrite}
              className="inline-flex min-h-[32px] items-center gap-1.5 rounded-md bg-cyan-400 px-3 text-xs font-semibold text-[#02060e] transition-colors hover:bg-cyan-300"
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Apply Edit</span>
            </button>
            <button
              type="button"
              onClick={onDismissRewrite}
              className="inline-flex min-h-[32px] items-center gap-1 rounded-md border border-white/15 px-3 text-xs text-slate-300 transition-colors hover:border-white/30 hover:text-white"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Cancel</span>
            </button>
          </div>
        </div>
      )}

      {/* Quick Text Input */}
      <form
        onSubmit={onCustomSubmit}
        className="flex items-center gap-2 border-t border-white/10 pt-2.5"
      >
        <input
          type="text"
          value={customPrompt}
          onChange={(e) => onCustomPromptChange(e.target.value)}
          placeholder="Test quick input..."
          aria-label="Test quick text input in NEURO preview"
          className="min-w-0 flex-1 bg-transparent text-xs text-white placeholder:text-slate-500 focus:outline-none"
        />
        <button
          type="submit"
          aria-label="Send preview message"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-cyan-300 transition-colors hover:bg-cyan-400/15 hover:text-white"
        >
          <Send className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </form>
    </div>
  );
}
