import {
  AlertCircle,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Eye,
  EyeOff,
  GripVertical,
  Hand,
  History,
  Layers,
  Loader2,
  Mic,
  MicOff,
  Monitor,
  Pause,
  PictureInPicture2,
  Play,
  Send,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react';
import type { LiveSessionSnapshot } from '../../lib/multimodal/SessionStateManager';
import type {
  CompletedExplanationRecord,
  NeuroAgentState,
  OverlayState,
} from '../../lib/multimodal/types';
import type {
  NeuroPrivacyPreferences,
  NotchPositionOffset,
  SavedNeuroLiveSession,
} from '../../lib/neuro-core';
import { ConanLogoMark } from '../ConanLogoMark';
import { AnnotationOverlayCanvas } from './AnnotationOverlayCanvas';
import { LiveDiagramCard } from './LiveDiagramCard';

type NotchTab = 'live' | 'preview' | 'visuals' | 'history';

interface ConanFloatingNotchProps {
  snapshot: LiveSessionSnapshot;
  overlayState: OverlayState;
  hasLiveMic: boolean;
  micPermissionBlocked: boolean;
  commandListening: boolean;
  commandStatusDetail: string;
  previewVideoRef: RefObject<HTMLVideoElement | null>;
  videoSize: { width: number; height: number };
  savedSessions: SavedNeuroLiveSession[];
  privacyPrefs: NeuroPrivacyPreferences;
  loadedSavedSession: SavedNeuroLiveSession | null;
  loadedStepIdx: number;
  expanded: boolean;
  activeTab: NotchTab;
  position: NotchPositionOffset;
  onExpandedChange: (expanded: boolean) => void;
  onTabChange: (tab: NotchTab) => void;
  onPositionChange: (pos: NotchPositionOffset) => void;
  onTogglePause: () => void;
  onToggleMute: () => void;
  onRequestMic: () => void;
  onInterrupt: () => void;
  onStop: () => void;
  onToggleOverlayVisible: () => void;
  onTogglePiP: () => void;
  onClearAnnotations: () => void;
  onDismissDiagram: () => void;
  onSendCommand: (text: string) => void;
  onReplayRecord: (record: CompletedExplanationRecord) => void;
  onOpenSavedSession: (session: SavedNeuroLiveSession) => void;
  onStepSavedSession: (delta: number) => void;
  onDeleteSavedSession: (id: string) => void;
  onClearAllSavedSessions: () => void;
  onUpdatePrivacy: (patch: Partial<NeuroPrivacyPreferences>) => void;
}

const QUICK_COMMANDS = [
  'Explain this',
  'Solve this question',
  'Summarize this page',
  'Highlight the important section',
  'Create a diagram',
  'Repeat that',
];

function getAgentMeta(state: NeuroAgentState): {
  label: string;
  textClass: string;
  ringClass: string;
  barClass: string;
} {
  switch (state) {
    case 'LISTENING':
      return {
        label: 'Listening',
        textClass: 'text-blue-600 dark:text-blue-400',
        ringClass: 'border-blue-500/45',
        barClass: 'bg-blue-500',
      };
    case 'THINKING':
      return {
        label: 'Thinking',
        textClass: 'text-violet-600 dark:text-violet-400',
        ringClass: 'border-violet-500/45',
        barClass: 'bg-violet-500',
      };
    case 'WORKING':
      return {
        label: 'Working',
        textClass: 'text-sky-600 dark:text-sky-400',
        ringClass: 'border-sky-500/45',
        barClass: 'bg-sky-500',
      };
    case 'SPEAKING':
      return {
        label: 'Speaking',
        textClass: 'text-emerald-600 dark:text-emerald-400',
        ringClass: 'border-emerald-500/45',
        barClass: 'bg-emerald-500',
      };
    case 'INTERRUPTED':
      return {
        label: 'Interrupted',
        textClass: 'text-amber-600 dark:text-amber-400',
        ringClass: 'border-amber-500/45',
        barClass: 'bg-amber-500',
      };
    case 'ERROR':
      return {
        label: 'Error',
        textClass: 'text-rose-600 dark:text-rose-400',
        ringClass: 'border-rose-500/50',
        barClass: 'bg-rose-500',
      };
    default:
      return {
        label: 'Idle',
        textClass: 'text-zinc-500 dark:text-zinc-400',
        ringClass: 'border-zinc-200 dark:border-zinc-800',
        barClass: 'bg-zinc-400 dark:bg-zinc-500',
      };
  }
}

function formatClock(ts: number): string {
  try {
    return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function MicLevelBars({
  level,
  active,
  barClass,
  speaking,
}: {
  level: number;
  active: boolean;
  barClass: string;
  speaking: boolean;
}) {
  // Strictly derived from real RMS mic level (or subtle static bar heights when speaking/idle)
  const clamped = Math.max(0, Math.min(1, level));
  const weights = [0.45, 0.9, 1.0, 0.72, 0.5];
  return (
    <span className="inline-flex h-4 items-center gap-[2px]" aria-hidden="true">
      {weights.map((w, idx) => {
        const scale = speaking
          ? Math.max(0.28, Math.min(1, 0.35 + ((idx + 1) % 3) * 0.25))
          : active
            ? Math.max(0.18, Math.min(1, 0.16 + clamped * w * 1.15))
            : 0.18;
        return (
          <span
            key={idx}
            className={`h-3.5 w-[2.5px] rounded-full transition-transform duration-100 motion-reduce:transition-none ${barClass} ${
              speaking ? 'animate-pulse motion-reduce:animate-none' : ''
            }`}
            style={{
              transform: `scaleY(${scale})`,
              animationDelay: speaking ? `${idx * 90}ms` : undefined,
            }}
          />
        );
      })}
    </span>
  );
}

export function ConanFloatingNotch({
  snapshot,
  overlayState,
  hasLiveMic,
  micPermissionBlocked,
  commandListening,
  commandStatusDetail,
  previewVideoRef,
  videoSize,
  savedSessions,
  privacyPrefs,
  loadedSavedSession,
  loadedStepIdx,
  expanded,
  activeTab,
  position,
  onExpandedChange,
  onTabChange,
  onPositionChange,
  onTogglePause,
  onToggleMute,
  onRequestMic,
  onInterrupt,
  onStop,
  onToggleOverlayVisible,
  onTogglePiP,
  onClearAnnotations,
  onDismissDiagram,
  onSendCommand,
  onReplayRecord,
  onOpenSavedSession,
  onStepSavedSession,
  onDeleteSavedSession,
  onClearAllSavedSessions,
  onUpdatePrivacy,
}: ConanFloatingNotchProps) {
  const [commandText, setCommandText] = useState('');
  const [previewSize, setPreviewSize] = useState({ width: 384, height: 216 });
  const previewBoxRef = useRef<HTMLDivElement | null>(null);
  const dragOriginRef = useRef<{
    pointerX: number;
    pointerY: number;
    startX: number;
    startY: number;
  } | null>(null);

  const meta = getAgentMeta(snapshot.agentState);
  const isConnected = snapshot.connectionState === 'live' || snapshot.connectionState === 'paused';
  const isConnecting =
    snapshot.connectionState === 'connecting' || snapshot.connectionState === 'reconnecting';
  const canInterrupt =
    snapshot.agentState === 'SPEAKING' ||
    snapshot.agentState === 'THINKING' ||
    snapshot.agentState === 'WORKING';

  useEffect(() => {
    if (!expanded || activeTab !== 'preview') return;
    const el = previewBoxRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setPreviewSize({ width: Math.round(rect.width), height: Math.round(rect.height) });
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [expanded, activeTab]);

  const handleDragStart = (e: ReactPointerEvent<HTMLButtonElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragOriginRef.current = {
      pointerX: e.clientX,
      pointerY: e.clientY,
      startX: position.x,
      startY: position.y,
    };
  };

  const handleDragMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const origin = dragOriginRef.current;
    if (!origin) return;
    const maxOffsetX = Math.max(120, Math.round(window.innerWidth * 0.36));
    const maxOffsetY = Math.max(120, Math.round(window.innerHeight * 0.55));
    const nextX = Math.max(-maxOffsetX, Math.min(maxOffsetX, origin.startX + (e.clientX - origin.pointerX)));
    const nextY = Math.max(-8, Math.min(maxOffsetY, origin.startY + (e.clientY - origin.pointerY)));
    onPositionChange({ x: Math.round(nextX), y: Math.round(nextY) });
  };

  const handleDragEnd = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragOriginRef.current = null;
  };

  const recentTranscript = useMemo(() => snapshot.transcript.slice(-14), [snapshot.transcript]);

  const submitCommand = (raw: string) => {
    const clean = raw.trim();
    if (!clean) return;
    setCommandText('');
    onSendCommand(clean);
  };

  const connectionLabel = isConnecting
    ? snapshot.connectionState === 'reconnecting'
      ? 'Reconnecting'
      : 'Connecting'
    : snapshot.connectionState === 'paused'
      ? 'Paused'
      : snapshot.connectionState === 'live'
        ? 'Connected'
        : snapshot.connectionState === 'error'
          ? 'Error'
          : 'Offline';

  return (
    <div
      className="pointer-events-none fixed inset-x-0 top-3 z-40 flex flex-col items-center px-3"
      style={{
        transform: `translate3d(${position.x}px, ${position.y}px, 0)`,
      }}
    >
      {/* Compact Pill-Shaped Floating Notch */}
      <div
        role="region"
        aria-label="CONAN NEURO floating assistant notch"
        className={`pointer-events-auto flex h-12 max-w-full items-center gap-2 rounded-full border bg-white/95 px-2.5 shadow-[0_14px_40px_rgba(0,0,0,0.22)] backdrop-blur-md transition-[border-color,box-shadow] duration-200 dark:bg-[#0B0D14]/95 dark:shadow-[0_16px_46px_rgba(0,0,0,0.62)] ${meta.ringClass}`}
      >
        {/* Drag Handle + CONAN AI Logo */}
        <button
          type="button"
          onPointerDown={handleDragStart}
          onPointerMove={handleDragMove}
          onPointerUp={handleDragEnd}
          onPointerCancel={handleDragEnd}
          onDoubleClick={() => onPositionChange({ x: 0, y: 0 })}
          title="Drag to reposition · Double-click to center"
          aria-label="Drag CONAN notch to reposition"
          className="flex h-8 shrink-0 cursor-grab items-center gap-1.5 rounded-full pr-1 active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          <GripVertical className="h-3.5 w-3.5 text-zinc-400" />
          <ConanLogoMark className="h-7 w-7" framed={false} />
        </button>

        {/* Live Backend Agent State Indicator */}
        <div className="flex min-w-0 items-center gap-2 px-1">
          <span className={`inline-flex shrink-0 items-center ${meta.textClass}`}>
            {snapshot.agentState === 'THINKING' || isConnecting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" />
            ) : snapshot.agentState === 'WORKING' ? (
              <Sparkles className="h-3.5 w-3.5 animate-pulse motion-reduce:animate-none" />
            ) : snapshot.agentState === 'ERROR' ? (
              <AlertCircle className="h-3.5 w-3.5" />
            ) : snapshot.agentState === 'INTERRUPTED' ? (
              <Hand className="h-3.5 w-3.5" />
            ) : (
              <MicLevelBars
                level={snapshot.micLevel}
                active={snapshot.agentState === 'LISTENING' && !snapshot.isMuted}
                speaking={snapshot.agentState === 'SPEAKING'}
                barClass={meta.barClass}
              />
            )}
          </span>
          <span className={`whitespace-nowrap text-xs font-semibold ${meta.textClass}`}>
            {meta.label}
          </span>
          <span className="hidden text-zinc-300 sm:inline dark:text-zinc-700" aria-hidden="true">
            ·
          </span>
          <span
            className="hidden items-center gap-1 whitespace-nowrap text-[11px] text-zinc-500 sm:inline-flex dark:text-zinc-400"
            title={snapshot.statusDetail}
          >
            {isConnected ? (
              <Wifi className="h-3 w-3 text-emerald-500" />
            ) : (
              <WifiOff className="h-3 w-3 text-zinc-400" />
            )}
            {connectionLabel}
          </span>
        </div>

        {/* Single-line primary controls */}
        <div className="flex shrink-0 items-center gap-1 border-l border-zinc-200 pl-1.5 dark:border-zinc-800">
          {!hasLiveMic && !micPermissionBlocked ? (
            <button
              type="button"
              onClick={onRequestMic}
              aria-label="Allow microphone"
              className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-blue-600/12 px-2.5 text-[11px] font-semibold whitespace-nowrap text-blue-600 transition-colors hover:bg-blue-600/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-blue-400"
            >
              <Mic className="h-3.5 w-3.5" />
              Mic
            </button>
          ) : (
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={snapshot.isMuted ? 'Unmute microphone' : 'Mute microphone'}
              title={snapshot.isMuted ? 'Unmute microphone' : 'Mute microphone'}
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                snapshot.isMuted
                  ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                  : 'text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800'
              }`}
            >
              {snapshot.isMuted ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
            </button>
          )}

          {canInterrupt && (
            <button
              type="button"
              onClick={onInterrupt}
              aria-label="Interrupt response"
              title="Interrupt current response"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-500/15 text-amber-700 transition-colors hover:bg-amber-500/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 dark:text-amber-300"
            >
              <Hand className="h-3.5 w-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={() => onExpandedChange(!expanded)}
            aria-expanded={expanded}
            aria-label={expanded ? 'Collapse assistant panel' : 'Expand assistant panel'}
            title={expanded ? 'Collapse panel' : 'Expand panel & screen preview'}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-zinc-700 transition-colors hover:bg-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={onStop}
            aria-label="Stop live session"
            title="Stop screen & voice session"
            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-rose-600 px-2.5 text-[11px] font-semibold whitespace-nowrap text-white transition-colors hover:bg-rose-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
          >
            <Square className="h-2.5 w-2.5 fill-current" />
            <span className="hidden sm:inline">Stop</span>
          </button>
        </div>
      </div>

      {/* Live interim voice transcript strip when actively hearing a command (collapsed mode) */}
      {!expanded && snapshot.interimVoiceText && (
        <div className="pointer-events-none mt-2 max-w-md rounded-xl border border-zinc-200/90 bg-white/95 px-3 py-1.5 text-center text-xs text-zinc-700 shadow-lg dark:border-zinc-800 dark:bg-[#0B0D14]/95 dark:text-zinc-200">
          “{snapshot.interimVoiceText}”
        </div>
      )}

      {/* Expanded Floating Panel (in-window only — never replaces entire screen) */}
      {expanded && (
        <div className="pointer-events-auto mt-2.5 w-full max-w-[440px] overflow-hidden rounded-2xl border border-zinc-200 bg-white/98 text-zinc-900 shadow-[0_24px_60px_rgba(0,0,0,0.28)] backdrop-blur-md dark:border-zinc-800 dark:bg-[#0B0D14]/98 dark:text-zinc-100 dark:shadow-[0_24px_64px_rgba(0,0,0,0.72)]">
          {/* Segmented Tabs */}
          <div className="flex items-center justify-between gap-2 border-b border-zinc-200 px-3 py-2 dark:border-zinc-800">
            <div className="flex items-center gap-1 rounded-lg bg-zinc-100 p-0.5 dark:bg-zinc-900">
              {(
                [
                  { id: 'live', label: 'Live' },
                  { id: 'preview', label: 'Preview' },
                  { id: 'visuals', label: `Visuals (${snapshot.timeline.length})` },
                  { id: 'history', label: `History (${savedSessions.length})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onTabChange(tab.id)}
                  className={`whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    activeTab === tab.id
                      ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-zinc-100'
                      : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <span className="hidden text-[10px] tabular-nums text-zinc-400 sm:inline">
              {snapshot.framesSent} frames
            </span>
          </div>

          {/* Body */}
          <div className="max-h-[340px] overflow-y-auto p-3.5">
            {activeTab === 'live' && (
              <div className="space-y-3">
                {/* Real Status Line */}
                <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                  <span className="truncate">
                    {commandListening
                      ? commandStatusDetail || 'Voice command listener active'
                      : snapshot.statusDetail}
                  </span>
                  {snapshot.lastCommandLabel && (
                    <span className="shrink-0 font-medium text-blue-600 dark:text-blue-400">
                      {snapshot.lastCommandLabel}
                    </span>
                  )}
                </div>

                {/* Live Transcript */}
                <div className="space-y-2.5">
                  {recentTranscript.length === 0 ? (
                    <p className="py-3 text-center text-xs text-zinc-500 dark:text-zinc-400">
                      Say “CONAN, explain this” or tap a command below. Your shared screen runs in
                      the background.
                    </p>
                  ) : (
                    recentTranscript.map((item) => (
                      <div key={item.id} className="space-y-0.5">
                        <p className="text-[10px] font-medium text-zinc-400">
                          {item.role === 'user'
                            ? 'You'
                            : item.role === 'system'
                              ? 'Status'
                              : 'CONAN NEURO'}{' '}
                          · <span className="tabular-nums">{formatClock(item.ts)}</span>
                        </p>
                        <p
                          className={`text-xs leading-relaxed ${
                            item.role === 'user'
                              ? 'rounded-lg bg-zinc-100 px-2.5 py-1.5 text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100'
                              : item.role === 'system'
                                ? 'italic text-amber-600 dark:text-amber-400'
                                : 'text-zinc-800 dark:text-zinc-200'
                          }`}
                        >
                          {item.text}
                        </p>
                      </div>
                    ))
                  )}
                </div>

                {/* Real Command Quick Triggers */}
                <div className="flex flex-wrap gap-1.5 border-t border-zinc-200 pt-2.5 dark:border-zinc-800">
                  {QUICK_COMMANDS.map((cmd) => (
                    <button
                      key={cmd}
                      type="button"
                      onClick={() => submitCommand(cmd)}
                      className="rounded-lg border border-zinc-200 px-2.5 py-1 text-[11px] font-medium text-zinc-700 transition-colors hover:border-blue-500/50 hover:text-blue-600 dark:border-zinc-800 dark:text-zinc-300 dark:hover:border-blue-500/50 dark:hover:text-blue-400"
                    >
                      {cmd}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'preview' && (
              <div className="space-y-3">
                <div
                  ref={previewBoxRef}
                  className="relative aspect-video w-full overflow-hidden rounded-xl border border-zinc-200 bg-zinc-950 dark:border-zinc-800"
                >
                  <video
                    ref={previewVideoRef}
                    autoPlay
                    muted
                    playsInline
                    className={`h-full w-full object-contain transition-opacity duration-200 ${
                      snapshot.isPaused ? 'opacity-35' : 'opacity-100'
                    }`}
                  />
                  <AnnotationOverlayCanvas
                    annotations={snapshot.activeAnnotations}
                    containerWidth={previewSize.width}
                    containerHeight={previewSize.height}
                    videoWidth={videoSize.width}
                    videoHeight={videoSize.height}
                    visible={overlayState.visible}
                    opacity={overlayState.opacity}
                    showLabels={overlayState.showLabels}
                  />
                  {snapshot.isPaused && (
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/45 text-xs font-medium text-amber-300">
                      Sharing paused
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onTogglePause}
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-[11px] font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                  >
                    {snapshot.isPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                    {snapshot.isPaused ? 'Resume' : 'Pause'}
                  </button>
                  <button
                    type="button"
                    onClick={onToggleOverlayVisible}
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-[11px] font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                  >
                    {overlayState.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                    {overlayState.visible ? 'Hide Marks' : 'Show Marks'}
                  </button>
                  <button
                    type="button"
                    onClick={onClearAnnotations}
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-[11px] font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Clear
                  </button>
                  {overlayState.pipSupported && (
                    <button
                      type="button"
                      onClick={onTogglePiP}
                      className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-[11px] font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                    >
                      <PictureInPicture2 className="h-3.5 w-3.5" />
                      Mini Window
                    </button>
                  )}
                </div>

                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  <Monitor className="mr-1 inline h-3 w-3" />
                  Collapsing this panel hides the preview while background screen capture continues.
                </p>
              </div>
            )}

            {activeTab === 'visuals' && (
              <div className="space-y-3">
                {snapshot.activeDiagram && (
                  <LiveDiagramCard
                    diagram={snapshot.activeDiagram}
                    onDismiss={onDismissDiagram}
                  />
                )}
                {snapshot.timeline.length === 0 ? (
                  <p className="py-4 text-center text-xs text-zinc-500 dark:text-zinc-400">
                    Diagrams, highlights, and step explanations appear here as CONAN responds.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {snapshot.timeline.map((rec) => (
                      <button
                        key={rec.id}
                        type="button"
                        onClick={() => onReplayRecord(rec)}
                        className="w-full rounded-xl border border-zinc-200 p-2.5 text-left transition-colors hover:border-blue-500/50 dark:border-zinc-800"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-xs font-semibold">{rec.title}</span>
                          <span className="shrink-0 text-[10px] tabular-nums text-zinc-400">
                            {formatClock(rec.endedAt)}
                          </span>
                        </div>
                        <p className="mt-1 line-clamp-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                          {rec.transcriptText || `${rec.annotations.length} visual annotations`}
                        </p>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'history' && (
              <div className="space-y-3">
                <div className="space-y-2 rounded-xl border border-zinc-200 p-2.5 text-[11px] dark:border-zinc-800">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <ShieldCheck className="h-3.5 w-3.5 text-blue-500" />
                      Save session replay
                    </span>
                    <input
                      type="checkbox"
                      checked={privacyPrefs.saveSessions}
                      onChange={(e) => onUpdatePrivacy({ saveSessions: e.target.checked })}
                      className="h-4 w-4 accent-blue-600"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <select
                      value={privacyPrefs.retention}
                      onChange={(e) =>
                        onUpdatePrivacy({
                          retention: e.target.value as NeuroPrivacyPreferences['retention'],
                        })
                      }
                      aria-label="Session retention policy"
                      className="rounded-md border border-zinc-200 bg-transparent px-2 py-1 text-[11px] outline-none dark:border-zinc-700"
                    >
                      <option value="session_only">Session only</option>
                      <option value="7d">Keep 7 days</option>
                      <option value="30d">Keep 30 days</option>
                    </select>
                    {savedSessions.length > 0 && (
                      <button
                        type="button"
                        onClick={onClearAllSavedSessions}
                        className="text-[11px] font-medium text-rose-600 hover:underline dark:text-rose-400"
                      >
                        Clear all
                      </button>
                    )}
                  </div>
                </div>

                {loadedSavedSession && loadedSavedSession.steps.length > 0 && (
                  <div className="rounded-xl border border-blue-500/35 p-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold tabular-nums">
                        Step {loadedStepIdx + 1} / {loadedSavedSession.steps.length}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={loadedStepIdx <= 0}
                          onClick={() => onStepSavedSession(-1)}
                          aria-label="Previous step"
                          className="rounded border border-zinc-200 p-1 disabled:opacity-40 dark:border-zinc-700"
                        >
                          <ChevronLeft className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={loadedStepIdx >= loadedSavedSession.steps.length - 1}
                          onClick={() => onStepSavedSession(1)}
                          aria-label="Next step"
                          className="rounded border border-zinc-200 p-1 disabled:opacity-40 dark:border-zinc-700"
                        >
                          <ChevronRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {savedSessions.length === 0 ? (
                  <p className="py-3 text-center text-xs text-zinc-500 dark:text-zinc-400">
                    No saved sessions yet.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {savedSessions.map((sess) => (
                      <div
                        key={sess.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-zinc-200 px-2.5 py-2 dark:border-zinc-800"
                      >
                        <button
                          type="button"
                          onClick={() => onOpenSavedSession(sess)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <p className="truncate text-xs font-medium">{sess.title}</p>
                          <p className="text-[10px] tabular-nums text-zinc-500 dark:text-zinc-400">
                            {sess.stepCount} steps · {sess.annotationCount} marks ·{' '}
                            {sess.source === 'cloud' ? 'Synced' : 'Local'}
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteSavedSession(sess.id)}
                          aria-label={`Delete ${sess.title}`}
                          className="rounded p-1 text-zinc-400 hover:text-rose-500"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Command Input Footer + Honest Browser Scope */}
          <div className="border-t border-zinc-200 px-3.5 py-2.5 dark:border-zinc-800">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                submitCommand(commandText);
              }}
              className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 py-1 focus-within:border-blue-500 dark:border-zinc-800 dark:bg-zinc-900"
            >
              <input
                type="text"
                value={commandText}
                onChange={(e) => setCommandText(e.target.value)}
                placeholder="Ask CONAN about your screen…"
                className="min-w-0 flex-1 bg-transparent py-1 text-xs outline-none placeholder:text-zinc-400"
              />
              <button
                type="submit"
                disabled={!commandText.trim()}
                aria-label="Send command"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white transition-colors hover:bg-blue-500 disabled:bg-zinc-300 disabled:text-zinc-500 dark:disabled:bg-zinc-800"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </form>
            <p className="mt-1.5 flex items-center gap-1 text-[10px] text-zinc-500 dark:text-zinc-400">
              <Layers className="h-3 w-3 shrink-0" />
              In-window floating notch (browser version) · System-wide overlay planned for native
              Windows app.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
