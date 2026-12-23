import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Command,
  Compass,
  Eye,
  EyeOff,
  GripVertical,
  Hand,
  Loader2,
  Mic,
  MicOff,
  Monitor,
  Pause,
  PictureInPicture2,
  Play,
  Radio,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react';
import type { NeuroPerformanceProfile } from '../../lib/multimodal/RealtimeVoiceEngine';
import type { LiveSessionSnapshot } from '../../lib/multimodal/SessionStateManager';
import type {
  CompletedExplanationRecord,
  LivePlanExecution,
  NeuroAgentState,
  NeuroOperationMode,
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

export type NotchTab = 'live' | 'preview' | 'visuals' | 'system';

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
  onModeChange: (mode: NeuroOperationMode) => void;
  onPerformanceProfileChange: (profile: NeuroPerformanceProfile) => void;
  onOpenPalette: () => void;
  transportMode?: 'ws' | 'http';
  onReconnect?: () => void;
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
  onApprovePlan: () => void;
  onCancelPlan: () => void;
  onReplayRecord: (record: CompletedExplanationRecord) => void;
  onOpenSavedSession: (session: SavedNeuroLiveSession) => void;
  onStepSavedSession: (delta: number) => void;
  onDeleteSavedSession: (id: string) => void;
  onClearAllSavedSessions: () => void;
  onUpdatePrivacy: (patch: Partial<NeuroPrivacyPreferences>) => void;
}

const QUICK_COMMANDS: Array<{ label: string; command: string }> = [
  { label: 'Explain', command: 'Explain this' },
  { label: 'Solve', command: 'Solve this question' },
  { label: 'Summarize', command: 'Summarize this page' },
  { label: 'Highlight', command: 'Highlight the important section' },
  { label: 'Diagram', command: 'Create a diagram' },
  { label: 'Repeat', command: 'Repeat that' },
];

export const FREEFALL_MODES: Array<{
  id: NeuroOperationMode;
  label: string;
  shortDesc: string;
  icon: typeof Compass;
}> = [
  {
    id: 'guide',
    label: 'Guide',
    shortDesc: 'Points, highlights, and explains without rushing ahead.',
    icon: Compass,
  },
  {
    id: 'dry_run',
    label: 'Dry-Run',
    shortDesc: 'Builds and previews every step before running it live.',
    icon: Eye,
  },
  {
    id: 'live',
    label: 'Live',
    shortDesc: 'Full-duplex voice & continuous background screen vision.',
    icon: Radio,
  },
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

function MicLevelRibbon({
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
  const clamped = Math.max(0, Math.min(1, level));
  const weights = [0.42, 0.78, 1.0, 0.85, 0.56];
  return (
    <span className="inline-flex h-4 items-center gap-[2px]" aria-hidden="true">
      {weights.map((w, idx) => {
        const scale = speaking
          ? Math.max(0.26, Math.min(1, 0.34 + ((idx + 1) % 3) * 0.24))
          : active
            ? Math.max(0.18, Math.min(1, 0.16 + clamped * w * 1.2))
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

export function LivePlanFeedCard({
  plan,
  onApprove,
  onCancel,
}: {
  plan: LivePlanExecution;
  onApprove: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="space-y-2.5 rounded-xl border border-zinc-200 bg-zinc-50/80 p-3 dark:border-zinc-800 dark:bg-zinc-900/60">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
            {plan.intentLabel} · {Math.round(plan.confidence * 100)}% match ·{' '}
            {plan.awaitingApproval
              ? 'Dry-Run preview'
              : plan.completedAt
                ? 'Finished'
                : 'Executing'}
          </p>
          <p className="mt-0.5 truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">
            {plan.goal}
          </p>
        </div>
        {plan.awaitingApproval && (
          <button
            type="button"
            onClick={onCancel}
            aria-label="Discard planned steps"
            className="rounded-md p-1 text-zinc-400 transition-colors hover:bg-zinc-200/70 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <ol className="space-y-1.5">
        {plan.steps.map((step) => {
          const isDone = step.status === 'done';
          const isActive = step.status === 'active';
          const isCancelled = step.status === 'cancelled';
          return (
            <li
              key={step.stepNumber}
              className={`flex items-start gap-2 rounded-lg px-2 py-1.5 text-[11px] transition-colors ${
                isActive
                  ? 'bg-blue-500/10 text-zinc-900 dark:text-zinc-100'
                  : isCancelled
                    ? 'text-zinc-400 line-through'
                    : 'text-zinc-700 dark:text-zinc-300'
              }`}
            >
              <span
                className={`mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold tabular-nums ${
                  isDone
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                    : isActive
                      ? 'bg-blue-600 text-white'
                      : isCancelled
                        ? 'bg-zinc-200 text-zinc-500 dark:bg-zinc-800'
                        : 'bg-zinc-200/80 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400'
                }`}
              >
                {isDone ? <Check className="h-2.5 w-2.5" /> : step.stepNumber}
              </span>
              <span className="min-w-0 flex-1 leading-snug">{step.title}</span>
            </li>
          );
        })}
      </ol>

      {plan.awaitingApproval && (
        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-zinc-200 px-3 py-1.5 text-[11px] font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onApprove}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-blue-500"
          >
            <Play className="h-3 w-3 fill-current" />
            Run Plan
          </button>
        </div>
      )}
    </div>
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
  onModeChange,
  onPerformanceProfileChange,
  onOpenPalette,
  transportMode = 'ws',
  onReconnect,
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
  onApprovePlan,
  onCancelPlan,
  onReplayRecord,
  onOpenSavedSession,
  onStepSavedSession,
  onDeleteSavedSession,
  onClearAllSavedSessions,
  onUpdatePrivacy,
}: ConanFloatingNotchProps) {
  const [commandText, setCommandText] = useState('');
  const [previewSize, setPreviewSize] = useState({ width: 420, height: 236 });
  const previewBoxRef = useRef<HTMLDivElement | null>(null);
  const dragOriginRef = useRef<{
    pointerX: number;
    pointerY: number;
    startX: number;
    startY: number;
  } | null>(null);

  const meta = getAgentMeta(snapshot.agentState);
  const activeModeMeta =
    FREEFALL_MODES.find((m) => m.id === snapshot.operationMode) ?? FREEFALL_MODES[2];
  const isConnecting =
    snapshot.connectionState === 'connecting' || snapshot.connectionState === 'reconnecting';
  const isConnected = snapshot.connectionState === 'live' || snapshot.connectionState === 'paused';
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
    const nextX = Math.max(
      -maxOffsetX,
      Math.min(maxOffsetX, origin.startX + (e.clientX - origin.pointerX)),
    );
    const nextY = Math.max(
      -8,
      Math.min(maxOffsetY, origin.startY + (e.clientY - origin.pointerY)),
    );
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

  return (
    <div
      className="pointer-events-none fixed inset-x-0 top-3 z-40 flex flex-col items-center px-3"
      style={{
        transform: `translate3d(${position.x}px, ${position.y}px, 0)`,
      }}
    >
      {/* Freefall-Inspired Compact Companion Bar */}
      <div
        role="region"
        aria-label="CONAN NEURO floating companion bar"
        className={`pointer-events-auto flex h-12 max-w-full items-center gap-1.5 rounded-2xl border bg-white/95 px-2 shadow-[0_14px_40px_rgba(0,0,0,0.18)] backdrop-blur-md transition-[border-color,box-shadow] duration-200 dark:bg-[#0C0D12]/95 dark:shadow-[0_16px_46px_rgba(0,0,0,0.68)] ${
          snapshot.escArmCount === 1 ? 'border-amber-500/75' : meta.ringClass
        }`}
      >
        {/* Drag Handle + CONAN Logo */}
        <button
          type="button"
          onPointerDown={handleDragStart}
          onPointerMove={handleDragMove}
          onPointerUp={handleDragEnd}
          onPointerCancel={handleDragEnd}
          onDoubleClick={() => onPositionChange({ x: 0, y: 0 })}
          title="Drag to move · Double-click to center"
          aria-label="Drag CONAN companion bar"
          className="flex h-8 shrink-0 cursor-grab items-center gap-1 rounded-xl pr-1 active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          <GripVertical className="h-3.5 w-3.5 text-zinc-400" />
          <ConanLogoMark className="h-6.5 w-6.5" framed={false} />
        </button>

        {/* Authoritative Agent State OR Esc×2 Arm Prompt */}
        {snapshot.escArmCount === 1 ? (
          <div className="flex items-center gap-1.5 px-1.5 text-xs font-semibold whitespace-nowrap text-amber-600 dark:text-amber-400">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            Press Esc again to stop
          </div>
        ) : (
          <div className="flex min-w-0 items-center gap-2 px-1">
            <span className={`inline-flex shrink-0 items-center ${meta.textClass}`}>
              {snapshot.agentState === 'THINKING' || isConnecting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" />
              ) : snapshot.agentState === 'WORKING' ? (
                <Sparkles className="h-3.5 w-3.5" />
              ) : snapshot.agentState === 'ERROR' ? (
                <AlertCircle className="h-3.5 w-3.5" />
              ) : snapshot.agentState === 'INTERRUPTED' ? (
                <Hand className="h-3.5 w-3.5" />
              ) : (
                <MicLevelRibbon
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
            <button
              type="button"
              onClick={() => {
                onExpandedChange(true);
                onTabChange('live');
              }}
              title="Switch operation mode (Guide / Dry-Run / Live)"
              className="hidden whitespace-nowrap text-[11px] font-medium text-zinc-600 transition-colors hover:text-zinc-900 sm:inline dark:text-zinc-300 dark:hover:text-white"
            >
              {activeModeMeta.label}
              {!isConnected && !isConnecting
                ? ' (Offline)'
                : isConnected && transportMode === 'http'
                  ? ' · HTTP'
                  : ''}
            </button>
            {(!isConnected || transportMode === 'http') && !isConnecting && onReconnect && (
              <button
                type="button"
                onClick={onReconnect}
                title="Retry real-time WebSocket stream"
                aria-label="Reconnect live WebSocket"
                className="inline-flex h-7 items-center gap-1 rounded-lg border border-zinc-200 px-2 text-[10px] font-medium whitespace-nowrap text-zinc-600 transition-colors hover:border-blue-500/50 hover:text-blue-600 dark:border-zinc-700 dark:text-zinc-300 dark:hover:text-blue-400"
              >
                <RefreshCw className="h-3 w-3" />
                <span className="hidden sm:inline">Reconnect</span>
              </button>
            )}
          </div>
        )}

        {/* Single-line Controls */}
        <div className="flex shrink-0 items-center gap-1 border-l border-zinc-200 pl-1.5 dark:border-zinc-800">
          {!hasLiveMic && !micPermissionBlocked ? (
            <button
              type="button"
              onClick={onRequestMic}
              aria-label="Allow microphone"
              className="inline-flex h-8 shrink-0 items-center gap-1 rounded-xl bg-blue-600/12 px-2.5 text-[11px] font-semibold whitespace-nowrap text-blue-600 transition-colors hover:bg-blue-600/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-blue-400"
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
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                snapshot.isMuted
                  ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                  : 'text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800'
              }`}
            >
              {snapshot.isMuted ? (
                <MicOff className="h-3.5 w-3.5" />
              ) : (
                <Mic className="h-3.5 w-3.5" />
              )}
            </button>
          )}

          {canInterrupt && (
            <button
              type="button"
              onClick={onInterrupt}
              aria-label="Interrupt response"
              title="Interrupt (Esc)"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-700 transition-colors hover:bg-amber-500/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 dark:text-amber-300"
            >
              <Hand className="h-3.5 w-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={onOpenPalette}
            aria-label="Open command palette"
            title="Commands (Ctrl+K)"
            className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-xl text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 sm:flex dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white"
          >
            <Command className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => onExpandedChange(!expanded)}
            aria-expanded={expanded}
            aria-label={expanded ? 'Collapse command deck' : 'Expand command deck'}
            title={expanded ? 'Collapse' : 'Open command deck & preview'}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-zinc-700 transition-colors hover:bg-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={onStop}
            aria-label="Stop live session"
            title="Stop session (Esc twice)"
            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-xl bg-rose-600 px-2.5 text-[11px] font-semibold whitespace-nowrap text-white transition-colors hover:bg-rose-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
          >
            <Square className="h-2.5 w-2.5 fill-current" />
            <span className="hidden sm:inline">Stop</span>
          </button>
        </div>
      </div>

      {/* Live Interim Voice Caption when collapsed */}
      {!expanded && snapshot.interimVoiceText && (
        <div className="pointer-events-none mt-2 max-w-md rounded-xl border border-zinc-200/90 bg-white/95 px-3 py-1.5 text-center text-xs text-zinc-700 shadow-lg dark:border-zinc-800 dark:bg-[#0C0D12]/95 dark:text-zinc-200">
          “{snapshot.interimVoiceText}”
        </div>
      )}

      {/* Expanded Freefall Command Deck */}
      {expanded && (
        <div className="pointer-events-auto mt-2.5 w-full max-w-[490px] overflow-hidden rounded-2xl border border-zinc-200 bg-white/98 text-zinc-900 shadow-[0_24px_60px_rgba(0,0,0,0.24)] backdrop-blur-md dark:border-zinc-800 dark:bg-[#0C0D12]/98 dark:text-zinc-100 dark:shadow-[0_24px_64px_rgba(0,0,0,0.75)]">
          {/* Header: Tabs + Frame Count */}
          <div className="flex items-center justify-between gap-2 border-b border-zinc-200 px-3 py-2 dark:border-zinc-800">
            <div className="flex items-center gap-1 rounded-lg bg-zinc-100 p-0.5 dark:bg-zinc-900">
              {(
                [
                  { id: 'live', label: 'Live' },
                  { id: 'preview', label: 'Preview' },
                  { id: 'visuals', label: `Visuals (${snapshot.timeline.length})` },
                  { id: 'system', label: 'System' },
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

            <span className="hidden text-[11px] tabular-nums text-zinc-500 sm:inline dark:text-zinc-400">
              {snapshot.framesSent} frames
            </span>
          </div>

          {/* Segmented Operation Mode Switcher */}
          <div className="border-b border-zinc-200/80 px-3.5 py-2.5 dark:border-zinc-800/80">
            <div className="flex items-center gap-1 rounded-lg bg-zinc-100 p-0.5 dark:bg-zinc-900">
              {FREEFALL_MODES.map(({ id, label, icon: Icon }) => {
                const active = snapshot.operationMode === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onModeChange(id)}
                    className={`flex flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-[11px] font-medium whitespace-nowrap transition-colors ${
                      active
                        ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-white'
                        : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
                    }`}
                  >
                    <Icon className="h-3 w-3 shrink-0" />
                    {label}
                  </button>
                );
              })}
            </div>
            <p className="mt-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
              {activeModeMeta.shortDesc}
            </p>
          </div>

          {/* Body */}
          <div className="max-h-[340px] overflow-y-auto p-3.5">
            {activeTab === 'live' && (
              <div className="space-y-3">
                {/* Split-Core Live Plan Feed / Dry-Run Approval */}
                {snapshot.activePlan && (
                  <LivePlanFeedCard
                    plan={snapshot.activePlan}
                    onApprove={onApprovePlan}
                    onCancel={onCancelPlan}
                  />
                )}

                {/* Real Status Line + Actual Measured Response Speed */}
                <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                  <span className="truncate">
                    {commandListening
                      ? commandStatusDetail || 'Voice command listener active'
                      : snapshot.statusDetail}
                  </span>
                  <span className="flex shrink-0 items-center gap-2 tabular-nums">
                    {snapshot.lastLatencyMs !== null && (
                      <span className="text-emerald-600 dark:text-emerald-400">
                        {snapshot.lastLatencyMs} ms
                      </span>
                    )}
                    {snapshot.lastCommandLabel && (
                      <span className="font-medium text-blue-600 dark:text-blue-400">
                        {snapshot.lastCommandLabel}
                      </span>
                    )}
                  </span>
                </div>

                {/* Live Transcript */}
                <div className="space-y-2.5">
                  {recentTranscript.length === 0 ? (
                    <p className="py-3 text-center text-xs text-zinc-500 dark:text-zinc-400">
                      Say “CONAN, explain this” or pick an action below. Switch to Dry-Run to
                      preview plans before they execute.
                    </p>
                  ) : (
                    recentTranscript.map((item) => (
                      <div key={item.id} className="space-y-0.5">
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          {item.role === 'user'
                            ? 'You'
                            : item.role === 'system'
                              ? 'Status'
                              : 'CONAN'}{' '}
                          · <span className="tabular-nums">{formatClock(item.ts)}</span>
                        </p>
                        <p
                          className={`text-xs leading-relaxed ${
                            item.role === 'user'
                              ? 'rounded-lg bg-zinc-100 px-2.5 py-1.5 text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100'
                              : item.role === 'system'
                                ? 'text-amber-700 dark:text-amber-400'
                                : 'text-zinc-800 dark:text-zinc-200'
                          }`}
                        >
                          {item.text}
                        </p>
                      </div>
                    ))
                  )}
                </div>

                {/* Quick Actions */}
                <div className="flex flex-wrap gap-1.5 border-t border-zinc-200 pt-2.5 dark:border-zinc-800">
                  {QUICK_COMMANDS.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => submitCommand(item.command)}
                      className="rounded-lg border border-zinc-200 px-2.5 py-1 text-[11px] font-medium whitespace-nowrap text-zinc-700 transition-colors hover:border-blue-500/50 hover:text-blue-600 dark:border-zinc-800 dark:text-zinc-300 dark:hover:border-blue-500/50 dark:hover:text-blue-400"
                    >
                      {item.label}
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
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-[11px] font-medium whitespace-nowrap text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                  >
                    {snapshot.isPaused ? (
                      <Play className="h-3.5 w-3.5" />
                    ) : (
                      <Pause className="h-3.5 w-3.5" />
                    )}
                    {snapshot.isPaused ? 'Resume' : 'Pause'}
                  </button>
                  <button
                    type="button"
                    onClick={onToggleOverlayVisible}
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-[11px] font-medium whitespace-nowrap text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                  >
                    {overlayState.visible ? (
                      <Eye className="h-3.5 w-3.5" />
                    ) : (
                      <EyeOff className="h-3.5 w-3.5" />
                    )}
                    {overlayState.visible ? 'Hide Marks' : 'Show Marks'}
                  </button>
                  <button
                    type="button"
                    onClick={onClearAnnotations}
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-[11px] font-medium whitespace-nowrap text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Clear
                  </button>
                  {overlayState.pipSupported && (
                    <button
                      type="button"
                      onClick={onTogglePiP}
                      className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-[11px] font-medium whitespace-nowrap text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                    >
                      <PictureInPicture2 className="h-3.5 w-3.5" />
                      Mini Window
                    </button>
                  )}
                </div>

                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  <Monitor className="mr-1 inline h-3 w-3" />
                  Collapsing hides this preview while background screen vision stays active.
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
                          <span className="shrink-0 text-[11px] tabular-nums text-zinc-400">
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

            {activeTab === 'system' && (
              <div className="space-y-3">
                {/* Speed & Vision Profile Switcher */}
                <div className="space-y-2 rounded-xl border border-zinc-200 p-3 text-xs dark:border-zinc-800">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-zinc-900 dark:text-zinc-100">
                      Speed profile
                    </span>
                    <span className="text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
                      {snapshot.lastLatencyMs !== null
                        ? `${snapshot.lastLatencyMs} ms last turn`
                        : 'Awaiting first turn'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 rounded-lg bg-zinc-100 p-0.5 dark:bg-zinc-900">
                    {(
                      [
                        { id: 'turbo', label: 'Turbo' },
                        { id: 'balanced', label: 'Balanced' },
                        { id: 'detail', label: 'Detail' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onPerformanceProfileChange(opt.id)}
                        className={`flex-1 rounded-md px-2 py-1.5 text-[11px] font-medium whitespace-nowrap transition-colors ${
                          snapshot.performanceProfile === opt.id
                            ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-white'
                            : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    {snapshot.performanceProfile === 'turbo'
                      ? 'AudioWorklet 20ms chunks, silence gating, 768px background / 1280px command frames.'
                      : snapshot.performanceProfile === 'detail'
                        ? 'High-res 1280px background / 1440px command frames for tiny code & equations.'
                        : 'Balanced 896px background / 1280px command frames with silence gating.'}
                  </p>
                </div>

                {/* Active Split-Core Runtime Summary */}
                <div className="space-y-2 rounded-xl border border-zinc-200 p-3 text-xs dark:border-zinc-800">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-zinc-500 dark:text-zinc-400">Live Voice &amp; Vision</span>
                    <span className="font-medium text-zinc-900 dark:text-zinc-100">
                      {transportMode === 'http'
                        ? 'HTTP Live Bridge + TTS'
                        : 'Gemini Live (AudioWorklet)'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-zinc-500 dark:text-zinc-400">Instant local reflexes</span>
                    <span className="font-mono-tabular text-[11px] text-zinc-900 dark:text-zinc-100">
                      {snapshot.instantActionsCount}
                    </span>
                  </div>
                  {snapshot.vectorStats && (
                    <>
                      <div className="flex items-center justify-between gap-2 border-t border-zinc-200 pt-2 dark:border-zinc-800">
                        <span className="text-zinc-500 dark:text-zinc-400">Quantum Vector Gate</span>
                        <span className="font-mono-tabular text-[11px] text-emerald-600 dark:text-emerald-400">
                          {Math.round(snapshot.vectorStats.skipRatio * 100)}% skipped
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-zinc-500 dark:text-zinc-400">Vector speed · cadence</span>
                        <span className="font-mono-tabular text-[11px] text-zinc-900 dark:text-zinc-100">
                          {Math.round(snapshot.vectorStats.avgComputeUs)} µs ·{' '}
                          {snapshot.vectorStats.adaptiveIntervalMs} ms
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-zinc-500 dark:text-zinc-400">Cache hits · focus</span>
                        <span className="font-mono-tabular text-[11px] text-zinc-700 dark:text-zinc-300">
                          {snapshot.vectorStats.cacheHits} · {snapshot.vectorStats.lastActiveQuadrant}
                        </span>
                      </div>
                    </>
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-zinc-500 dark:text-zinc-400">Emergency Stop</span>
                    <span className="font-mono-tabular text-[11px] text-zinc-700 dark:text-zinc-300">
                      Esc × 2
                    </span>
                  </div>
                  <p className="border-t border-zinc-200 pt-2 text-[11px] leading-relaxed text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                    Browser build runs Guide, Dry-Run, and Live inside this window. Native OS
                    click/type control and multi-model local providers (Ollama, LM Studio, Claude,
                    OpenAI) are planned for the desktop companion app.
                  </p>
                </div>

                {/* Privacy & Retention */}
                <div className="space-y-2 rounded-xl border border-zinc-200 p-3 text-[11px] dark:border-zinc-800">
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
                  <p className="py-2 text-center text-xs text-zinc-500 dark:text-zinc-400">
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
                          <p className="text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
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

          {/* Command Composer Footer */}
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
                placeholder={
                  snapshot.operationMode === 'dry_run'
                    ? 'Draft a plan to preview before running…'
                    : 'Ask CONAN about your screen…'
                }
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
            <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
              <span>Esc interrupt · Esc×2 stop</span>
              <span>Ctrl+K commands</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
