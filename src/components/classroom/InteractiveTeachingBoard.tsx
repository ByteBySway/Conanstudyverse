import { useMemo, useRef, useState } from 'react';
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
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Maximize2,
  Minimize2,
  Pause,
  Pencil,
  Play,
  Plus,
  Presentation,
  Printer,
  RotateCcw,
  RotateCw,
  Trash2,
  Volume2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { evaluateStepTimeline } from '../../lib/classroom/animationTimeline';
import type { SceneValidationIssue } from '../../lib/classroom/sceneValidator';
import {
  formatTimestamp,
  sceneProgressToGlobalSec,
  type LessonTimelineMap,
} from '../../lib/engines/TimelineSynchronizationEngine';
import type {
  BoardElement,
  ClassroomLesson,
  DiagramElement,
  DiagramNode,
  MindmapNodeItem,
} from '../../lib/classroom/types';
import {
  BiologyStructureView,
  GeographyMapView,
  HandwritingBoardView,
  PhysicsSimulationView,
} from './RichVisualElements';

interface InteractiveTeachingBoardProps {
  lesson: ClassroomLesson | null;
  activeStepIndex: number;
  spokenProgress: number; // 0..1 driven by live audio clock
  isPlaying: boolean;
  hasStartedPlayback: boolean;
  engineLabel: string;
  voiceSpeed: number;
  onChangeVoiceSpeed: (speed: number) => void;
  onPlayToggle: () => void;
  onStepSelect: (index: number) => void;
  onReplay: () => void;
  onResetBoard: () => void;
  onUpdateLesson: (next: ClassroomLesson) => void;
  onClose?: () => void;
  onOpenPresentation?: () => void;
  timelineMap?: LessonTimelineMap | null;
  onRewind10s?: () => void;
  onForward10s?: () => void;
  onReplayScene?: () => void;
  validationIssues?: SceneValidationIssue[];
  onAskBoardAction: (prompt: string) => void;
}

const SPEED_OPTIONS = [0.85, 1, 1.15, 1.3];

function DiagramView({
  el,
  active,
  pulsingEdges,
  progress,
  zoom,
  onSelectNode,
}: {
  el: DiagramElement;
  active: boolean;
  pulsingEdges: Set<string>;
  progress: number;
  zoom: number;
  onSelectNode: (node: DiagramNode) => void;
}) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const nodeById = new Map(el.nodes.map((n) => [n.id, n]));

  const toneClass = (tone?: string) => {
    if (tone === 'amber') {
      return 'fill-amber-500/15 stroke-amber-500';
    }
    if (tone === 'sky') {
      return 'fill-sky-500/15 stroke-sky-500';
    }
    if (tone === 'neutral') {
      return 'fill-zinc-500/10 stroke-zinc-400';
    }
    return 'fill-emerald-500/15 stroke-emerald-500';
  };

  const handleExportSvg = () => {
    if (!svgRef.current) return;
    const serializer = new XMLSerializer();
    const rawSvg = serializer.serializeToString(svgRef.current);
    const blob = new Blob([rawSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${el.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div>
      <div className="relative overflow-auto rounded-xl border border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950">
        <div
          className="origin-top-left transition-transform duration-150"
          style={{ width: `${Math.round(100 * zoom)}%` }}
        >
          <svg
            ref={svgRef}
            viewBox="0 0 100 100"
            className="h-56 w-full sm:h-64"
            role="img"
            aria-label={el.title}
          >
            <defs>
              <marker
                id={`arr_${el.id}`}
                markerWidth="4"
                markerHeight="4"
                refX="3.2"
                refY="2"
                orient="auto"
              >
                <path d="M0,0 L4,2 L0,4 Z" className="fill-emerald-500" />
              </marker>
            </defs>

            <pattern id={`grid_${el.id}`} width="10" height="10" patternUnits="userSpaceOnUse">
              <path
                d="M 10 0 L 0 0 0 10"
                fill="none"
                className="stroke-zinc-200/70 dark:stroke-zinc-800/60"
                strokeWidth="0.25"
              />
            </pattern>
            <rect width="100" height="100" fill={`url(#grid_${el.id})`} />

            {/* Connectors driven by structured AnimationEvent pulse_edge targets */}
            {el.edges.map((edge, idx) => {
              const from = nodeById.get(edge.from);
              const to = nodeById.get(edge.to);
              if (!from || !to) return null;
              const edgeKey = `${edge.from}->${edge.to}`;
              const edgeActive = pulsingEdges.has(edgeKey) || (active && pulsingEdges.size === 0);
              const mx = (from.x + to.x) / 2;
              const my = (from.y + to.y) / 2 - 3;
              const t = edgeActive ? (progress * 2.2 + idx * 0.2) % 1 : 0;
              const px = from.x + (to.x - from.x) * t;
              const py = from.y + (to.y - from.y) * t;

              return (
                <g key={`${edgeKey}_${idx}`}>
                  <line
                    x1={from.x}
                    y1={from.y}
                    x2={to.x}
                    y2={to.y}
                    className={
                      edgeActive ? 'stroke-emerald-500' : 'stroke-zinc-400 dark:stroke-zinc-600'
                    }
                    strokeWidth={edgeActive ? 1.05 : 0.6}
                    markerEnd={`url(#arr_${el.id})`}
                  />
                  {edgeActive && (
                    <circle cx={px} cy={py} r="1.9" className="fill-emerald-400" />
                  )}
                  {edge.label && (
                    <text
                      x={mx}
                      y={my}
                      textAnchor="middle"
                      className={
                        edgeActive
                          ? 'fill-emerald-700 text-[3px] font-semibold dark:fill-emerald-300'
                          : 'fill-zinc-600 text-[2.8px] font-medium dark:fill-zinc-300'
                      }
                    >
                      {edge.label}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Clickable interactive nodes */}
            {el.nodes.map((node) => {
              const nodePulsed = Array.from(pulsingEdges).some(
                (key) => key.startsWith(`${node.id}->`) || key.endsWith(`->${node.id}`),
              );
              return (
                <g
                  key={node.id}
                  transform={`translate(${node.x}, ${node.y})`}
                  onClick={() => onSelectNode(node)}
                  className="cursor-pointer"
                >
                  <title>{`Click to ask about ${node.label}`}</title>
                  <rect
                    x="-11.5"
                    y="-6.5"
                    width="23"
                    height="13"
                    rx="2.6"
                    strokeWidth={nodePulsed || active ? 0.95 : 0.55}
                    className={toneClass(node.tone)}
                  />
                  <text
                    y={node.sublabel ? -0.5 : 1}
                    textAnchor="middle"
                    className="fill-zinc-900 text-[3.2px] font-semibold dark:fill-zinc-100"
                  >
                    {node.label.slice(0, 14)}
                  </text>
                  {node.sublabel && (
                    <text
                      y="3.6"
                      textAnchor="middle"
                      className="fill-zinc-600 text-[2.3px] dark:fill-zinc-400"
                    >
                      {node.sublabel.slice(0, 16)}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      <div className="mt-2 flex items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
        <span className="truncate">{el.caption || 'Tap any node to ask about it'}</span>
        <button
          type="button"
          onClick={handleExportSvg}
          className="inline-flex shrink-0 items-center gap-1 rounded px-2 py-0.5 text-[11px] hover:bg-zinc-200/70 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
        >
          <Download className="h-3 w-3" />
          <span>SVG</span>
        </button>
      </div>
    </div>
  );
}

function MindmapBranchView({ item, depth = 0 }: { item: MindmapNodeItem; depth?: number }) {
  const [open, setOpen] = useState(true);
  const hasKids = Boolean(item.children?.length);

  return (
    <div className={depth > 0 ? 'ml-4 border-l border-zinc-200 pl-3 dark:border-zinc-800' : ''}>
      <button
        type="button"
        onClick={() => hasKids && setOpen((v) => !v)}
        className="flex w-full items-start gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-left transition-colors hover:border-emerald-500/50 dark:border-zinc-800 dark:bg-zinc-950"
      >
        {hasKids ? (
          open ? (
            <ChevronDown className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
          ) : (
            <ChevronRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-400" />
          )
        ) : (
          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
        )}
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">{item.label}</p>
          {item.detail && (
            <p className="mt-0.5 text-[11px] text-zinc-600 dark:text-zinc-400">{item.detail}</p>
          )}
        </div>
      </button>
      {hasKids && open && (
        <div className="mt-1.5 flex flex-col gap-1.5">
          {item.children!.map((child) => (
            <MindmapBranchView key={child.id} item={child} depth={depth + 1} />
          ))}
        </div>
      )}
    </div>
  );
}

export default function InteractiveTeachingBoard({
  lesson,
  activeStepIndex,
  spokenProgress,
  isPlaying,
  hasStartedPlayback,
  engineLabel,
  voiceSpeed,
  onChangeVoiceSpeed,
  onPlayToggle,
  onStepSelect,
  onReplay,
  onResetBoard,
  onUpdateLesson,
  onClose,
  onOpenPresentation,
  timelineMap,
  onRewind10s,
  onForward10s,
  onReplayScene,
  validationIssues,
  onAskBoardAction,
}: InteractiveTeachingBoardProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [selectedNodeInfo, setSelectedNodeInfo] = useState<{ label: string; detail?: string } | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftBody, setDraftBody] = useState('');
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const [addingNote, setAddingNote] = useState(false);
  const [newNoteTitle, setNewNoteTitle] = useState('');
  const [newNoteBody, setNewNoteBody] = useState('');

  const timeline = useMemo(() => {
    if (!lesson || !hasStartedPlayback) {
      return {
        highlightedElementIds: new Set<string>(),
        revealedTargetIds: new Set<string>(lesson?.elements.map((e) => e.id) || []),
        pulsingEdges: new Set<string>(),
        pointerTargetId: null,
        activeCueLabel: null,
        spokenWordIndex: -1,
        spokenWords: [] as string[],
      };
    }
    return evaluateStepTimeline(
      lesson.steps[activeStepIndex],
      spokenProgress,
      lesson.steps.slice(0, activeStepIndex),
    );
  }, [activeStepIndex, hasStartedPlayback, lesson, spokenProgress]);

  const toggleFullscreen = async () => {
    const el = containerRef.current;
    if (!el) return;
    try {
      if (!document.fullscreenElement) {
        await el.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      setIsFullscreen((v) => !v);
    }
  };

  if (!lesson) {
    return (
      <div className="flex h-full flex-col bg-zinc-50 dark:bg-zinc-950">
        <div className="flex h-13 shrink-0 items-center justify-between border-b border-zinc-200 px-4 dark:border-zinc-800">
          <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Interactive Board
          </span>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close board"
              className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-200/70 dark:text-zinc-400 dark:hover:bg-zinc-800"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
          <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Ready to draw &amp; explain
          </p>
          <p className="max-w-xs text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
            Ask any Maths, Science, or concept question in Board, Math, or Science mode to generate synchronized diagrams, equations, graphs, and voice steps.
          </p>
          <button
            type="button"
            onClick={() =>
              onAskBoardAction(
                'Draw a synchronized visual lesson explaining Ohm’s Law with diagram, formula, graph, and 1 quick quiz.',
              )
            }
            className="mt-1 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-emerald-500"
          >
            Generate Sample Board
          </button>
        </div>
      </div>
    );
  }

  const activeStep = lesson.steps[activeStepIndex] || lesson.steps[0];

  const startEdit = (el: BoardElement) => {
    setEditingId(el.id);
    setDraftTitle(el.title);
    if (el.kind === 'concept') setDraftBody(el.body);
    else if (el.kind === 'equation') setDraftBody(el.latex);
    else setDraftBody('');
  };

  const commitEdit = (el: BoardElement) => {
    const updated = lesson.elements.map((item) => {
      if (item.id !== el.id) return item;
      if (item.kind === 'concept') {
        return { ...item, title: draftTitle.trim() || item.title, body: draftBody.trim() || item.body };
      }
      if (item.kind === 'equation') {
        return { ...item, title: draftTitle.trim() || item.title, latex: draftBody.trim() || item.latex };
      }
      return { ...item, title: draftTitle.trim() || item.title };
    });
    onUpdateLesson({ ...lesson, elements: updated, updatedAt: new Date().toISOString() });
    setEditingId(null);
  };

  const removeElement = (id: string) => {
    onUpdateLesson({
      ...lesson,
      elements: lesson.elements.filter((e) => e.id !== id),
      steps: lesson.steps
        .map((s) => ({ ...s, elementIds: s.elementIds.filter((eid) => eid !== id) }))
        .filter((s) => s.elementIds.length > 0),
      updatedAt: new Date().toISOString(),
    });
  };

  const handleAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNoteTitle.trim() && !newNoteBody.trim()) return;
    const newEl: BoardElement = {
      id: `note_${Date.now().toString(36)}`,
      kind: 'concept',
      title: newNoteTitle.trim() || 'Student Note',
      body: newNoteBody.trim() || 'Key takeaway noted during class.',
    };
    onUpdateLesson({
      ...lesson,
      elements: [...lesson.elements, newEl],
      updatedAt: new Date().toISOString(),
    });
    setNewNoteTitle('');
    setNewNoteBody('');
    setAddingNote(false);
  };

  return (
    <div
      ref={containerRef}
      className="flex h-full flex-col bg-zinc-50 dark:bg-zinc-950"
    >
      {/* Header + Pro Controls Toolbar */}
      <div className="flex shrink-0 flex-col gap-2 border-b border-zinc-200 px-4 py-2.5 dark:border-zinc-800">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              {lesson.title}
            </h2>
            {lesson.subtitle && (
              <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                {lesson.subtitle}
              </p>
            )}
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close board"
              className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-200/70 dark:text-zinc-400 dark:hover:bg-zinc-800"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Clean Single-Row Board Toolbar */}
        <div className="flex items-center justify-between gap-1 overflow-x-auto">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setAddingNote((v) => !v)}
              title="Add custom note card"
              className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
            >
              <Plus className="h-3 w-3" />
              <span>Note</span>
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.85, Number((z - 0.15).toFixed(2))))}
              aria-label="Zoom out"
              title="Zoom out"
              className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-200/70 dark:text-zinc-400 dark:hover:bg-zinc-800"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <span className="font-mono-tabular text-[11px] text-zinc-500">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(1.6, Number((z + 0.15).toFixed(2))))}
              aria-label="Zoom in"
              title="Zoom in"
              className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-200/70 dark:text-zinc-400 dark:hover:bg-zinc-800"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-1">
            {onOpenPresentation && (
              <button
                type="button"
                onClick={onOpenPresentation}
                title="Open full-screen Presentation Mode"
                className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-medium text-white transition-colors hover:bg-emerald-500"
              >
                <Presentation className="h-3 w-3" />
                <span>Present</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setZoom(1);
                setSelectedNodeInfo(null);
                onResetBoard();
              }}
              title="Reset board playback"
              className="rounded-md px-2 py-1 text-[11px] text-zinc-500 hover:bg-zinc-200/70 dark:text-zinc-400 dark:hover:bg-zinc-800"
            >
              Reset
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              title="Print / Save as PDF"
              aria-label="Export as PDF"
              className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-200/70 dark:text-zinc-400 dark:hover:bg-zinc-800"
            >
              <Printer className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              title="Toggle fullscreen"
              aria-label="Toggle fullscreen"
              className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-200/70 dark:text-zinc-400 dark:hover:bg-zinc-800"
            >
              {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
        {validationIssues && validationIssues.some((i) => i.severity === 'error') && (
          <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-800 dark:text-amber-200">
            {validationIssues.find((i) => i.severity === 'error')?.message}
          </div>
        )}
      </div>

      {/* Selected Diagram Element Inspector Strip */}
      {selectedNodeInfo && (
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-xs">
          <div className="min-w-0">
            <span className="font-semibold text-emerald-800 dark:text-emerald-200">
              {selectedNodeInfo.label}
            </span>
            {selectedNodeInfo.detail && (
              <span className="ml-1.5 text-zinc-600 dark:text-zinc-300">
                — {selectedNodeInfo.detail}
              </span>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                onAskBoardAction(
                  `Explain "${selectedNodeInfo.label}" (${selectedNodeInfo.detail || lesson.title}) specifically in simple Hinglish with one quick example.`,
                );
                setSelectedNodeInfo(null);
              }}
              className="rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-emerald-500"
            >
              Ask about this
            </button>
            <button
              type="button"
              onClick={() => setSelectedNodeInfo(null)}
              aria-label="Close inspector"
              className="p-0.5 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Add Inline Structured Note Form */}
      {addingNote && (
        <form
          onSubmit={handleAddNote}
          className="shrink-0 border-b border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900"
        >
          <input
            type="text"
            value={newNoteTitle}
            onChange={(e) => setNewNoteTitle(e.target.value)}
            placeholder="Note heading…"
            className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs text-zinc-900 outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          />
          <textarea
            rows={2}
            value={newNoteBody}
            onChange={(e) => setNewNoteBody(e.target.value)}
            placeholder="Write a key formula, reminder, or insight…"
            className="mt-2 w-full resize-none rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs text-zinc-900 outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          />
          <div className="mt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setAddingNote(false)}
              className="rounded-lg px-2.5 py-1 text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-medium text-white hover:bg-emerald-500"
            >
              Add to Board
            </button>
          </div>
        </form>
      )}

      {/* Board Elements */}
      <div className="flex flex-1 flex-col gap-3.5 overflow-y-auto p-4">
        {lesson.elements.map((el) => {
          const isHighlighted = hasStartedPlayback && timeline.highlightedElementIds.has(el.id);
          const isRevealed = !hasStartedPlayback || timeline.revealedTargetIds.has(el.id);
          const isEditing = editingId === el.id;

          return (
            <article
              key={el.id}
              className={`rounded-xl border p-4 transition-all duration-200 ${
                isHighlighted
                  ? 'border-emerald-500 bg-white shadow-sm dark:bg-zinc-900'
                  : isRevealed
                    ? 'border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900/80'
                    : 'border-zinc-200/60 bg-white/40 opacity-45 dark:border-zinc-800/60 dark:bg-zinc-900/30'
              }`}
            >
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <h3 className="truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    {el.title}
                  </h3>
                  {isHighlighted && (
                    <span className="truncate text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                      · {timeline.activeCueLabel || 'Explaining now'}
                    </span>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      onAskBoardAction(`Explain "${el.title}" from ${lesson.title} in simpler words with an example.`)
                    }
                    title={`Ask about ${el.title}`}
                    className="rounded px-1.5 py-0.5 text-[10px] text-zinc-500 hover:bg-emerald-500/10 hover:text-emerald-600 dark:hover:text-emerald-400"
                  >
                    Ask
                  </button>
                  {(el.kind === 'concept' || el.kind === 'equation') && (
                    <button
                      type="button"
                      onClick={() => (isEditing ? setEditingId(null) : startEdit(el))}
                      aria-label={`Edit ${el.title}`}
                      className="rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                    >
                      <Pencil className="h-3 w-3" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => removeElement(el.id)}
                    aria-label={`Remove ${el.title}`}
                    className="rounded p-1 text-zinc-400 hover:bg-rose-500/10 hover:text-rose-500"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>

              {isEditing ? (
                <div className="flex flex-col gap-2">
                  <input
                    type="text"
                    value={draftTitle}
                    onChange={(e) => setDraftTitle(e.target.value)}
                    className="rounded-lg border border-zinc-300 bg-zinc-50 px-2.5 py-1.5 text-xs text-zinc-900 outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  />
                  <textarea
                    rows={3}
                    value={draftBody}
                    onChange={(e) => setDraftBody(e.target.value)}
                    className="rounded-lg border border-zinc-300 bg-zinc-50 px-2.5 py-1.5 font-mono-tabular text-xs text-zinc-900 outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="text-xs text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => commitEdit(el)}
                      className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-500"
                    >
                      <Check className="h-3 w-3" />
                      Save
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {el.kind === 'concept' && (
                    <div>
                      <p className="text-xs leading-relaxed text-zinc-700 dark:text-zinc-300">
                        {el.body}
                      </p>
                      {el.highlights && el.highlights.length > 0 && (
                        <ul className="mt-2 space-y-1 text-xs text-zinc-600 dark:text-zinc-400">
                          {el.highlights.map((h, hi) => (
                            <li key={`${el.id}_h${hi}`} className="flex gap-2">
                              <span className="text-emerald-500">·</span>
                              <span>{h}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}

                  {el.kind === 'equation' && (
                    <div>
                      <div className="overflow-x-auto rounded-lg bg-zinc-100 px-3 py-2.5 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
                        <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>
                          {`$$${el.latex}$$`}
                        </ReactMarkdown>
                      </div>
                      {el.derivation && el.derivation.length > 0 && (
                        <ol className="mt-2.5 space-y-1 text-xs text-zinc-600 dark:text-zinc-300">
                          {el.derivation.map((step, si) => {
                            const activeLine =
                              isHighlighted &&
                              Math.floor(spokenProgress * el.derivation!.length) === si;
                            return (
                              <li
                                key={`${el.id}_d${si}`}
                                className={`rounded px-1.5 py-0.5 transition-colors ${
                                  activeLine
                                    ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-200'
                                    : ''
                                }`}
                              >
                                <span className="mr-1.5 font-mono-tabular text-emerald-600 dark:text-emerald-400">
                                  {si + 1}.
                                </span>
                                {step}
                              </li>
                            );
                          })}
                        </ol>
                      )}
                      {el.note && (
                        <p className="mt-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                          {el.note}
                        </p>
                      )}
                    </div>
                  )}

                  {el.kind === 'diagram' && (
                    <DiagramView
                      el={el}
                      active={isHighlighted}
                      pulsingEdges={timeline.pulsingEdges}
                      progress={spokenProgress}
                      zoom={zoom}
                      onSelectNode={(node) =>
                        setSelectedNodeInfo({ label: node.label, detail: node.sublabel })
                      }
                    />
                  )}

                  {el.kind === 'mindmap' && (
                    <div className="flex flex-col gap-2">
                      {el.root.map((node) => (
                        <MindmapBranchView key={node.id} item={node} />
                      ))}
                    </div>
                  )}

                  {el.kind === 'flowchart' && (
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-stretch">
                      {el.steps.map((step, si) => {
                        const activeFlow =
                          isHighlighted && Math.floor(spokenProgress * el.steps.length) === si;
                        return (
                          <div key={step.id} className="flex flex-1 items-center gap-2">
                            <div
                              className={`flex-1 rounded-lg border px-3 py-2 transition-colors ${
                                activeFlow
                                  ? 'border-emerald-500 bg-emerald-500/10'
                                  : 'border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950'
                              }`}
                            >
                              <p className="font-mono-tabular text-[10px] text-emerald-600 dark:text-emerald-400">
                                0{si + 1}
                              </p>
                              <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                                {step.title}
                              </p>
                              {step.detail && (
                                <p className="mt-0.5 text-[11px] text-zinc-600 dark:text-zinc-400">
                                  {step.detail}
                                </p>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {el.kind === 'table' && (
                    <div className="overflow-x-auto rounded-lg border border-zinc-200 dark:border-zinc-800">
                      <table className="w-full min-w-[280px] border-collapse text-left text-xs">
                        <thead>
                          <tr className="border-b border-zinc-200 bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950">
                            {el.headers.map((h) => (
                              <th
                                key={h}
                                className="px-3 py-2 font-semibold text-zinc-900 whitespace-nowrap dark:text-zinc-100"
                              >
                                {h}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                          {el.rows.map((row, ri) => (
                            <tr key={`${el.id}_r${ri}`}>
                              {row.map((cell, ci) => (
                                <td
                                  key={`${el.id}_c${ri}_${ci}`}
                                  className={`px-3 py-2 ${
                                    ci === 0
                                      ? 'font-medium text-zinc-900 dark:text-zinc-100'
                                      : 'font-mono-tabular text-zinc-600 dark:text-zinc-400'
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
                    <div className="h-52 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        {el.type === 'bar' ? (
                          <BarChart data={el.data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#52525b" strokeOpacity={0.2} />
                            <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#71717a' }} />
                            <YAxis tick={{ fontSize: 11, fill: '#71717a' }} />
                            <Tooltip
                              contentStyle={{
                                backgroundColor: '#18181b',
                                border: '1px solid #27272a',
                                borderRadius: 8,
                                fontSize: 12,
                                color: '#f4f4f5',
                              }}
                            />
                            <Bar dataKey="value" name={el.primaryLabel} fill="#059669" radius={[4, 4, 0, 0]} />
                            {el.secondaryLabel && (
                              <Bar dataKey="secondary" name={el.secondaryLabel} fill="#0ea5e9" radius={[4, 4, 0, 0]} />
                            )}
                          </BarChart>
                        ) : (
                          <LineChart data={el.data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#52525b" strokeOpacity={0.2} />
                            <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#71717a' }} />
                            <YAxis tick={{ fontSize: 11, fill: '#71717a' }} />
                            <Tooltip
                              contentStyle={{
                                backgroundColor: '#18181b',
                                border: '1px solid #27272a',
                                borderRadius: 8,
                                fontSize: 12,
                                color: '#f4f4f5',
                              }}
                            />
                            <Line
                              type="monotone"
                              dataKey="value"
                              name={el.primaryLabel}
                              stroke="#10b981"
                              strokeWidth={2.2}
                              dot={{ r: 3 }}
                            />
                            {el.secondaryLabel && (
                              <Line
                                type="monotone"
                                dataKey="secondary"
                                name={el.secondaryLabel}
                                stroke="#0ea5e9"
                                strokeWidth={2}
                                dot={{ r: 3 }}
                              />
                            )}
                          </LineChart>
                        )}
                      </ResponsiveContainer>
                    </div>
                  )}

                  {el.kind === 'quiz' && (
                    <div>
                      <p className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
                        {el.question}
                      </p>
                      <div className="mt-2.5 flex flex-col gap-1.5">
                        {el.options.map((opt, oi) => {
                          const picked = quizAnswers[el.id];
                          const answered = picked !== undefined;
                          const isCorrect = oi === el.correctIndex;
                          const isPicked = oi === picked;
                          let cls =
                            'border-zinc-200 bg-zinc-50 text-zinc-800 hover:border-emerald-500/60 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-200';
                          if (answered && isCorrect) {
                            cls =
                              'border-emerald-500 bg-emerald-500/15 text-emerald-900 dark:text-emerald-200';
                          } else if (answered && isPicked && !isCorrect) {
                            cls = 'border-rose-500/70 bg-rose-500/10 text-rose-700 dark:text-rose-200';
                          }
                          return (
                            <button
                              key={`${el.id}_o${oi}`}
                              type="button"
                              onClick={() => setQuizAnswers((prev) => ({ ...prev, [el.id]: oi }))}
                              className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs transition-colors ${cls}`}
                            >
                              <span>
                                <span className="mr-2 font-mono-tabular opacity-60">
                                  {String.fromCharCode(65 + oi)}.
                                </span>
                                {opt}
                              </span>
                              {answered && isCorrect && (
                                <span className="text-[11px] font-medium">Correct</span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                      {quizAnswers[el.id] !== undefined && (
                        <p className="mt-2.5 rounded-lg bg-zinc-100 px-3 py-2 text-xs text-zinc-700 dark:bg-zinc-950 dark:text-zinc-300">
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
                      onSelectPart={(part) =>
                        setSelectedNodeInfo({ label: part.label, detail: part.detail })
                      }
                    />
                  )}

                  {el.kind === 'geo_map' && (
                    <GeographyMapView
                      el={el}
                      active={hasStartedPlayback}
                      pointerTargetId={timeline.pointerTargetId}
                      pulsingEdges={timeline.pulsingEdges}
                      onSelectMarker={(marker) =>
                        setSelectedNodeInfo({ label: marker.label, detail: marker.detail })
                      }
                    />
                  )}
                </>
              )}
            </article>
          );
        })}
      </div>

      {/* Synchronized Timeline Playback Bar */}
      {lesson.steps.length > 0 && (
        <div className="shrink-0 border-t border-zinc-200 bg-white px-4 py-3 dark:border-zinc-800 dark:bg-zinc-900">
          {activeStep && (
            <div className="mb-2 flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                  Step {activeStepIndex + 1} of {lesson.steps.length} · {activeStep.heading}
                </p>
                <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
                  {hasStartedPlayback && timeline.spokenWords.length > 0
                    ? timeline.spokenWords.map((word, wi) => (
                        <span
                          key={`${activeStep.id}_w_${wi}`}
                          className={
                            wi === timeline.spokenWordIndex
                              ? 'rounded bg-emerald-500/20 px-0.5 font-medium text-emerald-800 dark:text-emerald-200'
                              : wi < timeline.spokenWordIndex
                                ? 'text-zinc-900 dark:text-zinc-100'
                                : 'text-zinc-400 dark:text-zinc-500'
                          }
                        >
                          {word}{' '}
                        </span>
                      ))
                    : activeStep.spokenText}
                </p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-0.5 text-[10px] text-zinc-500 dark:text-zinc-400">
                {timelineMap && (
                  <span className="font-mono-tabular">
                    {formatTimestamp(
                      sceneProgressToGlobalSec(
                        timelineMap,
                        activeStepIndex,
                        hasStartedPlayback ? spokenProgress : 0,
                      ),
                    )}{' '}
                    / {formatTimestamp(timelineMap.totalDurationSec)}
                  </span>
                )}
                {engineLabel && (
                  <span className="inline-flex items-center gap-1">
                    <Volume2 className="h-3 w-3" />
                    {engineLabel}
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Timeline Scrubber */}
          <div className="mb-2.5 flex gap-1">
            {lesson.steps.map((step, si) => {
              const filled =
                si < activeStepIndex
                  ? 100
                  : si === activeStepIndex
                    ? Math.round((hasStartedPlayback ? spokenProgress : 0) * 100)
                    : 0;
              return (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => onStepSelect(si)}
                  title={`Step ${si + 1}: ${step.heading}`}
                  aria-label={`Jump to step ${si + 1}`}
                  className="h-1.5 flex-1 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800"
                >
                  <span
                    className="block h-full bg-emerald-500 transition-[width] duration-150"
                    style={{ width: `${filled}%` }}
                  />
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onStepSelect(Math.max(0, activeStepIndex - 1))}
                disabled={activeStepIndex <= 0}
                aria-label="Previous step"
                className="rounded-lg border border-zinc-200 p-1.5 text-zinc-700 hover:bg-zinc-100 disabled:opacity-35 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              {onRewind10s && (
                <button
                  type="button"
                  onClick={onRewind10s}
                  aria-label="Rewind 10 seconds"
                  title="Rewind 10s"
                  className="inline-flex items-center gap-0.5 rounded-lg border border-zinc-200 px-2 py-1.5 font-mono-tabular text-[11px] text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>10s</span>
                </button>
              )}

              <button
                type="button"
                onClick={onPlayToggle}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-emerald-500"
              >
                {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                <span>{isPlaying ? 'Pause' : hasStartedPlayback ? 'Resume' : 'Play Sync'}</span>
              </button>

              {onForward10s && (
                <button
                  type="button"
                  onClick={onForward10s}
                  aria-label="Forward 10 seconds"
                  title="Forward 10s"
                  className="inline-flex items-center gap-0.5 rounded-lg border border-zinc-200 px-2 py-1.5 font-mono-tabular text-[11px] text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  <span>10s</span>
                  <RotateCw className="h-3 w-3" />
                </button>
              )}

              <button
                type="button"
                onClick={() => onStepSelect(Math.min(lesson.steps.length - 1, activeStepIndex + 1))}
                disabled={activeStepIndex >= lesson.steps.length - 1}
                aria-label="Next step"
                className="rounded-lg border border-zinc-200 p-1.5 text-zinc-700 hover:bg-zinc-100 disabled:opacity-35 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const idx = SPEED_OPTIONS.indexOf(voiceSpeed);
                  const next = SPEED_OPTIONS[(idx + 1) % SPEED_OPTIONS.length];
                  onChangeVoiceSpeed(next);
                }}
                title="Change voice speed"
                className="rounded-md border border-zinc-200 px-2 py-1 font-mono-tabular text-[11px] text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                {voiceSpeed}x
              </button>

              {onReplayScene && (
                <button
                  type="button"
                  onClick={onReplayScene}
                  title="Replay current scene"
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span className="hidden sm:inline">Scene</span>
                </button>
              )}

              <button
                type="button"
                onClick={onReplay}
                title="Replay full lesson"
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
              >
                <RotateCcw className="h-3.5 w-3.5 text-emerald-500" />
                <span className="hidden sm:inline">Replay</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
