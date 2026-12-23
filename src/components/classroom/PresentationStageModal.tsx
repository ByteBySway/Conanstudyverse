import { useEffect, useMemo, useState } from 'react';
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
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  FileText,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Volume2,
  X,
} from 'lucide-react';
import { evaluateStepTimeline } from '../../lib/classroom/animationTimeline';
import type { SceneValidationResult } from '../../lib/classroom/sceneValidator';
import type { BoardElement, DiagramElement } from '../../lib/classroom/types';
import {
  formatTimestamp,
  sceneProgressToGlobalSec,
  type LessonTimelineMap,
} from '../../lib/engines/TimelineSynchronizationEngine';
import {
  BiologyStructureView,
  GeographyMapView,
  HandwritingBoardView,
  PhysicsSimulationView,
} from './RichVisualElements';

interface PresentationStageModalProps {
  open: boolean;
  validation: SceneValidationResult | null;
  timelineMap: LessonTimelineMap | null;
  activeStepIndex: number;
  spokenProgress: number;
  isPlaying: boolean;
  hasStartedPlayback: boolean;
  engineLabel: string;
  voiceSpeed: number;
  onChangeVoiceSpeed: (speed: number) => void;
  onPlayToggle: () => void;
  onStepSelect: (index: number) => void;
  onSeekTo: (stepIndex: number, progressRatio: number) => void;
  onRewind10s: () => void;
  onForward10s: () => void;
  onReplayScene: () => void;
  onReplay: () => void;
  onClose: () => void;
}

const SPEED_OPTIONS = [0.85, 1, 1.15, 1.3];

function StageDiagram({
  el,
  active,
  pulsingEdges,
  pointerTargetId,
}: {
  el: DiagramElement;
  active: boolean;
  pulsingEdges: Set<string>;
  pointerTargetId: string | null;
}) {
  const nodeById = useMemo(() => new Map(el.nodes.map((n) => [n.id, n])), [el.nodes]);

  const toneColor = (tone?: string) => {
    if (tone === 'amber') return { fill: '#451a03', stroke: '#f59e0b' };
    if (tone === 'sky') return { fill: '#082f49', stroke: '#38bdf8' };
    if (tone === 'neutral') return { fill: '#27272a', stroke: '#a1a1aa' };
    return { fill: '#022c22', stroke: '#10b981' };
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950 p-3">
        <svg viewBox="0 0 100 58" className="h-auto w-full select-none">
          <defs>
            <marker id={`starr_${el.id}`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4.5" markerHeight="4.5" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill="#10b981" />
            </marker>
          </defs>
          {el.edges.map((edge) => {
            const from = nodeById.get(edge.from);
            const to = nodeById.get(edge.to);
            if (!from || !to) return null;
            const key = `${edge.from}->${edge.to}`;
            const isPulsing = active && pulsingEdges.has(key);
            const x1 = from.x;
            const y1 = (from.y / 100) * 58;
            const x2 = to.x;
            const y2 = (to.y / 100) * 58;
            return (
              <g key={key}>
                <line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={isPulsing ? '#34d399' : '#52525b'}
                  strokeWidth={isPulsing ? 1.5 : 0.7}
                  strokeDasharray={isPulsing ? '2.4 1.2' : undefined}
                  markerEnd={`url(#starr_${el.id})`}
                />
                {edge.label && (
                  <text
                    x={(x1 + x2) / 2}
                    y={(y1 + y2) / 2 - 2}
                    textAnchor="middle"
                    fill={isPulsing ? '#a7f3d0' : '#a1a1aa'}
                    fontSize="2.7"
                    fontWeight={isPulsing ? '700' : '500'}
                  >
                    {edge.label}
                  </text>
                )}
              </g>
            );
          })}
          {el.nodes.map((node) => {
            const cx = node.x;
            const cy = (node.y / 100) * 58;
            const colors = toneColor(node.tone);
            const isPointed = active && pointerTargetId === node.id;
            return (
              <g key={node.id}>
                {isPointed && (
                  <rect
                    x={cx - 11}
                    y={cy - 6.5}
                    width="22"
                    height="13"
                    rx="3.2"
                    fill="none"
                    stroke="#34d399"
                    strokeWidth="0.9"
                    strokeOpacity="0.8"
                  />
                )}
                <rect
                  x={cx - 9.2}
                  y={cy - 4.8}
                  width="18.4"
                  height="9.6"
                  rx="2.4"
                  fill={colors.fill}
                  stroke={colors.stroke}
                  strokeWidth={isPointed ? 1.1 : 0.7}
                />
                <text x={cx} y={cy - 0.6} textAnchor="middle" fill="#f4f4f5" fontSize="2.9" fontWeight="700">
                  {node.label}
                </text>
                {node.sublabel && (
                  <text x={cx} y={cy + 2.7} textAnchor="middle" fill="#a1a1aa" fontSize="2.1">
                    {node.sublabel}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
      {el.caption && (
        <p className="text-xs text-zinc-400">{el.caption}</p>
      )}
    </div>
  );
}

export function PresentationStageModal({
  open,
  validation,
  timelineMap,
  activeStepIndex,
  spokenProgress,
  isPlaying,
  hasStartedPlayback,
  engineLabel,
  voiceSpeed,
  onChangeVoiceSpeed,
  onPlayToggle,
  onStepSelect,
  onSeekTo,
  onRewind10s,
  onForward10s,
  onReplayScene,
  onReplay,
  onClose,
}: PresentationStageModalProps) {
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const [showTranscript, setShowTranscript] = useState(false);

  const lesson = validation?.lesson || null;
  const step = lesson?.steps[activeStepIndex] || lesson?.steps[0];

  useEffect(() => {
    if (!open || !lesson) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === ' ') {
        e.preventDefault();
        if (validation?.ok) onPlayToggle();
      } else if (e.key === 'ArrowRight') {
        onStepSelect(Math.min(lesson.steps.length - 1, activeStepIndex + 1));
      } else if (e.key === 'ArrowLeft') {
        onStepSelect(Math.max(0, activeStepIndex - 1));
      } else if (e.key.toLowerCase() === 'j') {
        onRewind10s();
      } else if (e.key.toLowerCase() === 'l') {
        onForward10s();
      } else if (e.key.toLowerCase() === 'r') {
        if (validation?.ok) onReplay();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeStepIndex, lesson, onClose, onForward10s, onPlayToggle, onReplay, onRewind10s, onStepSelect, open, validation?.ok]);

  const timeline = useMemo(() => {
    if (!step) {
      return {
        highlightedElementIds: new Set<string>(),
        revealedTargetIds: new Set<string>(),
        pulsingEdges: new Set<string>(),
        pointerTargetId: null,
        activeCueLabel: null,
        spokenWordIndex: -1,
        spokenWords: [] as string[],
      };
    }
    return evaluateStepTimeline(
      step,
      hasStartedPlayback ? spokenProgress : 0,
      [], // Focused single-scene theater: show ONLY current scene visuals
    );
  }, [hasStartedPlayback, spokenProgress, step]);

  if (!open || !lesson || !validation) return null;

  const sceneElements: BoardElement[] = step
    ? step.elementIds
        .map((id) => lesson.elements.find((e) => e.id === id))
        .filter((el): el is BoardElement => Boolean(el))
    : [];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Presentation Mode"
      className="fixed inset-0 z-50 flex flex-col bg-[#070A09] text-zinc-100"
    >
      {/* Top Presentation Header */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-zinc-800/90 px-4 sm:px-6">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            <h2 className="truncate text-sm font-semibold tracking-tight text-zinc-100 sm:text-base">
              {lesson.title}
            </h2>
          </div>
          {step && (
            <p className="truncate text-xs text-zinc-400">
              Scene {activeStepIndex + 1} of {lesson.steps.length} · {step.heading}
            </p>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {timeline.activeCueLabel && (
            <span className="hidden items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/12 px-3 py-1 text-xs font-medium text-emerald-300 sm:inline-flex">
              <Crosshair className="h-3.5 w-3.5" />
              {timeline.activeCueLabel}
            </span>
          )}
          <span className="hidden font-mono-tabular text-xs text-zinc-400 sm:inline">
            {timelineMap
              ? `${formatTimestamp(
                  sceneProgressToGlobalSec(
                    timelineMap,
                    activeStepIndex,
                    hasStartedPlayback ? spokenProgress : 0,
                  ),
                )} / ${formatTimestamp(timelineMap.totalDurationSec)}`
              : `~${validation.estimatedTotalSeconds}s`}
          </span>
          <button
            type="button"
            onClick={() => setShowTranscript((v) => !v)}
            aria-label="Toggle full transcript"
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              showTranscript
                ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-200'
                : 'border-zinc-800 bg-zinc-900 text-zinc-200 hover:bg-zinc-800'
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Transcript</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Exit presentation mode"
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
          >
            <X className="h-3.5 w-3.5" />
            <span>Exit</span>
          </button>
        </div>
      </header>

      {/* Pre-flight Validation Gate */}
      {!validation.ok && (
        <div className="shrink-0 border-b border-amber-500/35 bg-amber-500/12 px-4 py-3 sm:px-6">
          <div className="mx-auto flex max-w-5xl items-start gap-2.5 text-xs text-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <div className="space-y-1">
              <p className="font-semibold">Presentation paused — required scene assets need attention:</p>
              <ul className="list-disc pl-4 text-amber-100/90">
                {validation.issues
                  .filter((i) => i.severity === 'error')
                  .map((issue, idx) => (
                    <li key={`val_${idx}`}>{issue.message}</li>
                  ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* Main Digital Classroom Stage + Optional Clickable Full Transcript */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <main className="flex-1 overflow-y-auto px-4 py-6 sm:px-8">
          <div
            className={`mx-auto grid max-w-6xl gap-4 ${
              sceneElements.length === 1
                ? 'grid-cols-1 max-w-4xl'
                : sceneElements.length === 2
                ? 'grid-cols-1 lg:grid-cols-2'
                : 'grid-cols-1 md:grid-cols-2'
          }`}
        >
          {sceneElements.map((el) => {
            const isRevealed =
              !hasStartedPlayback || timeline.revealedTargetIds.has(el.id);
            const isHighlighted =
              hasStartedPlayback && timeline.highlightedElementIds.has(el.id);

            return (
              <section
                key={el.id}
                className={`rounded-2xl border p-5 transition-all duration-300 ${
                  !isRevealed
                    ? 'scale-[0.985] border-zinc-800/50 bg-zinc-900/20 opacity-20'
                    : isHighlighted
                      ? 'scale-100 border-emerald-500/80 bg-[#0d1412] shadow-[0_0_28px_rgba(16,185,129,0.12)]'
                      : 'border-zinc-800 bg-zinc-900/75 opacity-95'
                }`}
              >
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold tracking-tight text-zinc-100">
                    {el.title}
                  </h3>
                  {isHighlighted && (
                    <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_10px_#34d399]" />
                  )}
                </div>

                {el.kind === 'concept' && (
                  <div className="space-y-3">
                    <p className="text-sm leading-relaxed text-zinc-200">{el.body}</p>
                    {el.highlights && el.highlights.length > 0 && (
                      <ul className="space-y-1.5 text-sm text-zinc-300">
                        {el.highlights.map((h, hi) => (
                          <li key={`${el.id}_h${hi}`} className="flex gap-2">
                            <span className="text-emerald-400">▸</span>
                            <span>{h}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}

                {el.kind === 'equation' && (
                  <div className="space-y-3">
                    <div className="overflow-x-auto rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-4 text-base text-zinc-100">
                      <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>
                        {`$$${el.latex}$$`}
                      </ReactMarkdown>
                    </div>
                    {el.derivation && (
                      <ol className="space-y-1.5 text-sm text-zinc-300">
                        {el.derivation.map((line, li) => {
                          const activeLine =
                            isHighlighted &&
                            Math.floor(spokenProgress * el.derivation!.length) === li;
                          return (
                            <li
                              key={`${el.id}_d${li}`}
                              className={`rounded-lg px-2.5 py-1 transition-colors ${
                                activeLine ? 'bg-emerald-500/18 text-emerald-200' : ''
                              }`}
                            >
                              <span className="mr-2 font-mono-tabular text-emerald-400">
                                {li + 1}.
                              </span>
                              {line}
                            </li>
                          );
                        })}
                      </ol>
                    )}
                  </div>
                )}

                {el.kind === 'diagram' && (
                  <StageDiagram
                    el={el}
                    active={hasStartedPlayback}
                    pulsingEdges={timeline.pulsingEdges}
                    pointerTargetId={timeline.pointerTargetId}
                  />
                )}

                {el.kind === 'flowchart' && (
                  <div className="flex flex-col gap-2.5 sm:flex-row">
                    {el.steps.map((fs, fsi) => {
                      const activeFlow =
                        isHighlighted && Math.floor(spokenProgress * el.steps.length) === fsi;
                      return (
                        <div
                          key={fs.id}
                          className={`flex-1 rounded-xl border p-3 transition-colors ${
                            activeFlow
                              ? 'border-emerald-500 bg-emerald-500/15'
                              : 'border-zinc-800 bg-zinc-950'
                          }`}
                        >
                          <p className="font-mono-tabular text-[11px] text-emerald-400">0{fsi + 1}</p>
                          <p className="mt-0.5 text-sm font-semibold text-zinc-100">{fs.title}</p>
                          {fs.detail && <p className="mt-1 text-xs text-zinc-400">{fs.detail}</p>}
                        </div>
                      );
                    })}
                  </div>
                )}

                {el.kind === 'table' && (
                  <div className="overflow-x-auto rounded-xl border border-zinc-800">
                    <table className="w-full border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-zinc-800 bg-zinc-950">
                          {el.headers.map((h) => (
                            <th key={h} className="px-3.5 py-2.5 font-semibold text-zinc-100">
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-800/80">
                        {el.rows.map((row, ri) => (
                          <tr key={`${el.id}_r${ri}`}>
                            {row.map((cell, ci) => (
                              <td
                                key={`${el.id}_c${ri}_${ci}`}
                                className={`px-3.5 py-2.5 ${
                                  ci === 0 ? 'font-medium text-zinc-100' : 'text-zinc-300'
                                }`}
                              >
                                {cell}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {el.kind === 'graph' && (
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      {el.type === 'bar' ? (
                        <BarChart data={el.data} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#3f3f46" strokeOpacity={0.3} />
                          <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#a1a1aa' }} />
                          <YAxis tick={{ fontSize: 12, fill: '#a1a1aa' }} />
                          <Tooltip contentStyle={{ backgroundColor: '#09090b', border: '1px solid #27272a', borderRadius: 10, color: '#f4f4f5' }} />
                          <Bar dataKey="value" name={el.primaryLabel} fill="#10b981" radius={[5, 5, 0, 0]} />
                          {el.secondaryLabel && (
                            <Bar dataKey="secondary" name={el.secondaryLabel} fill="#38bdf8" radius={[5, 5, 0, 0]} />
                          )}
                        </BarChart>
                      ) : (
                        <LineChart data={el.data} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#3f3f46" strokeOpacity={0.3} />
                          <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#a1a1aa' }} />
                          <YAxis tick={{ fontSize: 12, fill: '#a1a1aa' }} />
                          <Tooltip contentStyle={{ backgroundColor: '#09090b', border: '1px solid #27272a', borderRadius: 10, color: '#f4f4f5' }} />
                          <Line type="monotone" dataKey="value" name={el.primaryLabel} stroke="#10b981" strokeWidth={2.8} dot={{ r: 4 }} />
                          {el.secondaryLabel && (
                            <Line type="monotone" dataKey="secondary" name={el.secondaryLabel} stroke="#38bdf8" strokeWidth={2.2} dot={{ r: 3.5 }} />
                          )}
                        </LineChart>
                      )}
                    </ResponsiveContainer>
                  </div>
                )}

                {el.kind === 'mindmap' && (
                  <div className="space-y-2 text-sm text-zinc-200">
                    {el.root.map((node) => (
                      <div key={node.id} className="rounded-xl border border-zinc-800 bg-zinc-950 p-3">
                        <p className="font-semibold text-emerald-300">{node.label}</p>
                        {node.detail && <p className="mt-0.5 text-xs text-zinc-400">{node.detail}</p>}
                      </div>
                    ))}
                  </div>
                )}

                {el.kind === 'quiz' && (
                  <div className="space-y-3">
                    <p className="text-base font-medium text-zinc-100">{el.question}</p>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {el.options.map((opt, oi) => {
                        const picked = quizAnswers[el.id];
                        const answered = picked !== undefined;
                        const isCorrect = oi === el.correctIndex;
                        const isPicked = oi === picked;
                        const cls =
                          answered && isCorrect
                            ? 'border-emerald-500 bg-emerald-500/18 text-emerald-200'
                            : answered && isPicked && !isCorrect
                              ? 'border-rose-500 bg-rose-500/15 text-rose-200'
                              : 'border-zinc-800 bg-zinc-950 text-zinc-200 hover:border-emerald-500/60';
                        return (
                          <button
                            key={`${el.id}_opt_${oi}`}
                            type="button"
                            onClick={() => setQuizAnswers((p) => ({ ...p, [el.id]: oi }))}
                            className={`rounded-xl border px-4 py-3 text-left text-sm transition-colors ${cls}`}
                          >
                            <span className="mr-2 font-mono-tabular opacity-60">
                              {String.fromCharCode(65 + oi)}.
                            </span>
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                    {quizAnswers[el.id] !== undefined && (
                      <p className="rounded-xl bg-zinc-950 px-4 py-2.5 text-xs text-zinc-300">
                        {el.explanation}
                      </p>
                    )}
                  </div>
                )}

                {el.kind === 'handwriting' && (
                  <HandwritingBoardView
                    el={el}
                    active={isHighlighted}
                    progress={hasStartedPlayback ? spokenProgress : 1}
                  />
                )}

                {el.kind === 'physics' && (
                  <PhysicsSimulationView
                    el={el}
                    active={hasStartedPlayback && isHighlighted}
                    progress={spokenProgress}
                  />
                )}

                {el.kind === 'bio_structure' && (
                  <BiologyStructureView
                    el={el}
                    active={hasStartedPlayback}
                    pointerTargetId={timeline.pointerTargetId}
                  />
                )}

                {el.kind === 'geo_map' && (
                  <GeographyMapView
                    el={el}
                    active={hasStartedPlayback}
                    pointerTargetId={timeline.pointerTargetId}
                    pulsingEdges={timeline.pulsingEdges}
                  />
                )}
              </section>
            );
          })}
          </div>
        </main>

        {showTranscript && (
          <aside className="fixed inset-y-14 right-0 z-20 flex w-80 max-w-[90vw] flex-col border-l border-zinc-800 bg-[#0b0f0d] shadow-2xl lg:static lg:inset-auto lg:shadow-none">
            <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-3">
              <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-zinc-300">
                Full Transcript
              </h3>
              <button
                type="button"
                onClick={() => setShowTranscript(false)}
                aria-label="Close transcript"
                className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-zinc-800/70">
              {lesson.steps.map((s, si) => {
                const win = timelineMap?.windows[si];
                const isCurrent = si === activeStepIndex;
                return (
                  <button
                    key={`tr_${s.id}`}
                    type="button"
                    onClick={() => onSeekTo(si, 0)}
                    className={`flex w-full flex-col gap-1 px-4 py-3 text-left transition-colors ${
                      isCurrent
                        ? 'bg-emerald-500/12 text-zinc-100'
                        : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className={isCurrent ? 'font-semibold text-emerald-300' : 'font-medium text-zinc-300'}>
                        {si + 1}. {s.heading}
                      </span>
                      {win && (
                        <span className="shrink-0 font-mono-tabular text-zinc-500">
                          {formatTimestamp(win.startSec)}
                        </span>
                      )}
                    </div>
                    <p className="text-xs leading-relaxed text-zinc-300/90">{s.spokenText}</p>
                  </button>
                );
              })}
            </div>
          </aside>
        )}
      </div>

      {/* Live Word-Synced Caption Bar & Transport Controls */}
      <footer className="shrink-0 border-t border-zinc-800/90 bg-[#0b100e] px-4 py-4 sm:px-8">
        <div className="mx-auto flex max-w-5xl flex-col gap-3">
          {/* Captions synchronized with narration */}
          {step && (
            <p className="min-h-[44px] text-center text-sm leading-relaxed text-zinc-300 sm:text-base">
              {timeline.spokenWords.length > 0 && hasStartedPlayback
                ? timeline.spokenWords.map((w, wi) => (
                    <span
                      key={`${step.id}_cap_${wi}`}
                      className={
                        wi === timeline.spokenWordIndex
                          ? 'rounded bg-emerald-500/25 px-1 font-semibold text-emerald-200'
                          : wi < timeline.spokenWordIndex
                            ? 'text-zinc-100'
                            : 'text-zinc-500'
                      }
                    >
                      {w}{' '}
                    </span>
                  ))
                : step.spokenText}
            </p>
          )}

          {/* Scene Timeline Scrubber with Event Tick Markers */}
          <div className="flex gap-1.5">
            {lesson.steps.map((s, si) => {
              const filled =
                si < activeStepIndex
                  ? 100
                  : si === activeStepIndex
                    ? Math.round((hasStartedPlayback ? spokenProgress : 0) * 100)
                    : 0;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onStepSelect(si)}
                  title={`Scene ${si + 1}: ${s.heading}`}
                  aria-label={`Jump to scene ${si + 1}`}
                  className="relative h-2 flex-1 overflow-hidden rounded-full bg-zinc-800"
                >
                  <span
                    className="block h-full bg-emerald-500 transition-[width] duration-150"
                    style={{ width: `${filled}%` }}
                  />
                  {si === activeStepIndex &&
                    s.events?.map((ev) => (
                      <span
                        key={ev.id}
                        className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-white/55"
                        style={{ left: `${Math.round(ev.startRatio * 100)}%` }}
                      />
                    ))}
                </button>
              );
            })}
          </div>

          {/* Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={() => onStepSelect(Math.max(0, activeStepIndex - 1))}
                disabled={activeStepIndex <= 0}
                aria-label="Previous scene"
                title="Previous scene"
                className="rounded-xl border border-zinc-800 bg-zinc-900 p-2 text-zinc-200 hover:bg-zinc-800 disabled:opacity-35"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              <button
                type="button"
                disabled={!validation.ok}
                onClick={onRewind10s}
                aria-label="Rewind 10 seconds"
                title="Rewind 10s (J)"
                className="inline-flex items-center gap-1 rounded-xl border border-zinc-800 bg-zinc-900 px-2.5 py-2 font-mono-tabular text-[11px] text-zinc-200 hover:bg-zinc-800 disabled:opacity-35"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>-10s</span>
              </button>

              <button
                type="button"
                disabled={!validation.ok}
                onClick={onPlayToggle}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-500 disabled:opacity-40 sm:px-5"
              >
                {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                <span>{isPlaying ? 'Pause' : hasStartedPlayback ? 'Resume' : 'Play'}</span>
              </button>

              <button
                type="button"
                disabled={!validation.ok}
                onClick={onForward10s}
                aria-label="Forward 10 seconds"
                title="Forward 10s (L)"
                className="inline-flex items-center gap-1 rounded-xl border border-zinc-800 bg-zinc-900 px-2.5 py-2 font-mono-tabular text-[11px] text-zinc-200 hover:bg-zinc-800 disabled:opacity-35"
              >
                <span>+10s</span>
                <RotateCw className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={() => onStepSelect(Math.min(lesson.steps.length - 1, activeStepIndex + 1))}
                disabled={activeStepIndex >= lesson.steps.length - 1}
                aria-label="Next scene"
                title="Next scene"
                className="rounded-xl border border-zinc-800 bg-zinc-900 p-2 text-zinc-200 hover:bg-zinc-800 disabled:opacity-35"
              >
                <ChevronRight className="h-4 w-4" />
              </button>

              <button
                type="button"
                disabled={!validation.ok}
                onClick={onReplayScene}
                title="Replay current scene"
                className="inline-flex items-center gap-1 rounded-xl border border-zinc-800 bg-zinc-900 px-2.5 py-2 text-xs text-zinc-300 hover:bg-zinc-800 disabled:opacity-35"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Scene</span>
              </button>

              <button
                type="button"
                disabled={!validation.ok}
                onClick={onReplay}
                title="Replay full lesson (R)"
                className="inline-flex items-center gap-1 rounded-xl border border-zinc-800 bg-zinc-900 px-2.5 py-2 text-xs text-zinc-300 hover:bg-zinc-800 disabled:opacity-35"
              >
                <RotateCcw className="h-3.5 w-3.5 text-emerald-400" />
                <span className="hidden sm:inline">Full Replay</span>
              </button>
            </div>

            <div className="flex items-center gap-2.5 text-xs text-zinc-400">
              {engineLabel && (
                <span className="hidden items-center gap-1 sm:inline-flex">
                  <Volume2 className="h-3.5 w-3.5 text-emerald-400" />
                  {engineLabel}
                </span>
              )}
              <button
                type="button"
                onClick={() => {
                  const idx = SPEED_OPTIONS.indexOf(voiceSpeed);
                  const next = SPEED_OPTIONS[(idx + 1) % SPEED_OPTIONS.length];
                  onChangeVoiceSpeed(next);
                }}
                className="rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 font-mono-tabular text-xs text-zinc-200 hover:bg-zinc-800"
              >
                {voiceSpeed}x
              </button>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
