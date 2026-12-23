import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Calendar,
  Check,
  CheckCircle2,
  Circle,
  Copy,
  MessageCircle,
  Mic,
  MicOff,
  Plus,
  Search,
  Trash2,
  Wand2,
} from 'lucide-react';
import {
  buildGoogleCalendarReminderUrl,
  buildWhatsAppDraftUrl,
  getQuickDailyActions,
} from '../../lib/neuro/dailyActions';
import { FLOW_MODES, type FlowModeId } from '../../lib/neuro/flowModes';
import { createBrowserSttEngine, type SttEngine } from '../../lib/neuro/voiceEngines';
import type { NeuroDailyTask, SavedFlowEntry } from '../../lib/neuro/dailyStore';
import type { NeuroLanguage } from '../../lib/neuro/types';

interface DailyHubViewProps {
  language: NeuroLanguage;
  selectedClass: string;
  tasks: NeuroDailyTask[];
  flowHistory: SavedFlowEntry[];
  onAddTask: (text: string, dueLabel?: string) => void;
  onToggleTask: (id: string) => void;
  onDeleteTask: (id: string) => void;
  onDeleteFlowEntry: (id: string) => void;
  onReuseFlowEntry: (entry: SavedFlowEntry) => void;
}

const DUE_OPTIONS = ['Today', 'Tonight', 'Tomorrow', 'This Week'];

function formatDateLabel(iso: string): string {
  const diffMin = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 60000));
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export function DailyHubView({
  language,
  selectedClass,
  tasks,
  flowHistory,
  onAddTask,
  onToggleTask,
  onDeleteTask,
  onDeleteFlowEntry,
  onReuseFlowEntry,
}: DailyHubViewProps) {
  const [taskText, setTaskText] = useState('');
  const [dueLabel, setDueLabel] = useState('Today');
  const [isListening, setIsListening] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [modeFilter, setModeFilter] = useState<'all' | FlowModeId>('all');
  const [showCompleted, setShowCompleted] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedRawId, setExpandedRawId] = useState<string | null>(null);
  const sttRef = useRef<SttEngine | null>(null);

  useEffect(() => {
    sttRef.current = createBrowserSttEngine();
    return () => {
      sttRef.current?.abort();
    };
  }, []);

  const handleVoiceTaskToggle = useCallback(() => {
    const engine = sttRef.current;
    if (!engine || !engine.supported) return;
    if (isListening) {
      engine.stop();
      setIsListening(false);
      return;
    }
    setIsListening(true);
    engine.start(language, {
      onInterim: (text) => setTaskText(text),
      onFinal: (text) => setTaskText(text),
      onError: () => setIsListening(false),
      onEnd: () => setIsListening(false),
    });
  }, [isListening, language]);

  const handleSubmitTask = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const clean = taskText.trim();
      if (!clean) return;
      onAddTask(clean, dueLabel);
      setTaskText('');
    },
    [dueLabel, onAddTask, taskText],
  );

  const handleCopy = useCallback(async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((curr) => (curr === id ? null : curr));
      }, 1700);
    } catch {
      // silent fallback
    }
  }, []);

  const activeTasks = useMemo(() => tasks.filter((t) => !t.done), [tasks]);
  const completedTasks = useMemo(() => tasks.filter((t) => t.done), [tasks]);

  const filteredFlow = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return flowHistory.filter((entry) => {
      if (modeFilter !== 'all' && entry.mode !== modeFilter) return false;
      if (!q) return true;
      return (
        entry.polishedText.toLowerCase().includes(q) ||
        entry.rawText.toLowerCase().includes(q)
      );
    });
  }, [flowHistory, modeFilter, searchQuery]);

  const quickHelpers = useMemo(
    () => getQuickDailyActions(selectedClass ? `${selectedClass} Revision` : 'Daily Revision'),
    [selectedClass],
  );

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 pb-10 pt-5 sm:px-6">
      {/* Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.18em] text-[#60A5FA]">
            Everyday Hub
          </p>
          <h1 className="font-display mt-1 text-2xl font-semibold tracking-tight text-[#F5F7FF] sm:text-3xl">
            Tasks & Saved Flow
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Capture voice tasks, set 1-tap calendar reminders, and search everything you dictated.
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs text-slate-300">
          <span className="rounded-lg border border-white/10 bg-[#0B1021] px-2.5 py-1.5">
            {activeTasks.length} open
          </span>
          <span className="rounded-lg border border-white/10 bg-[#0B1021] px-2.5 py-1.5">
            {flowHistory.length} saved
          </span>
        </div>
      </div>

      {/* Quick Add Task Bar */}
      <section className="rounded-2xl border border-white/10 bg-[#0B1021]/90 p-4">
        <form onSubmit={handleSubmitTask} className="flex flex-col gap-2.5 sm:flex-row">
          <div className="relative flex min-w-0 flex-1 items-center">
            <input
              type="text"
              value={taskText}
              onChange={(e) => setTaskText(e.target.value)}
              placeholder={isListening ? 'Listening… speak your task' : 'Add a task or reminder…'}
              maxLength={200}
              className="w-full rounded-xl border border-white/10 bg-[#05070E] py-2.5 pl-3.5 pr-10 text-sm text-[#F5F7FF] placeholder-slate-500 outline-none focus:border-[#2E7DFF]/60"
            />
            <button
              type="button"
              onClick={handleVoiceTaskToggle}
              aria-label={isListening ? 'Stop voice task capture' : 'Speak task'}
              className={`absolute right-2 flex h-7 w-7 items-center justify-center rounded-lg transition ${
                isListening
                  ? 'bg-rose-500/25 text-rose-200'
                  : 'text-slate-400 hover:bg-white/10 hover:text-white'
              }`}
            >
              {isListening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
            </button>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={dueLabel}
              onChange={(e) => setDueLabel(e.target.value)}
              aria-label="Task due time"
              className="rounded-xl border border-white/10 bg-[#05070E] px-3 py-2.5 text-xs font-medium text-slate-200 outline-none focus:border-[#2E7DFF]/60"
            >
              {DUE_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>

            <button
              type="submit"
              disabled={!taskText.trim()}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#2E7DFF] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#3B8BFF] disabled:opacity-40"
            >
              <Plus className="h-4 w-4" />
              <span>Add</span>
            </button>
          </div>
        </form>

        {/* Active Checklist */}
        <div className="mt-4 flex flex-col gap-2">
          {activeTasks.length === 0 ? (
            <p className="rounded-xl border border-dashed border-white/10 bg-[#05070E]/60 px-4 py-5 text-center text-xs text-slate-400">
              All clear! Speak a task above or tap <span className="text-[#93C5FD]">Save as Tasks</span> inside Flow.
            </p>
          ) : (
            activeTasks.map((task) => {
              const calHref = buildGoogleCalendarReminderUrl({
                title: task.text,
                details: 'Created with CONAN NEURO',
                durationMinutes: 30,
              });
              const waHref = buildWhatsAppDraftUrl(task.text);

              return (
                <div
                  key={task.id}
                  className="group flex items-start justify-between gap-3 rounded-xl border border-white/10 bg-[#05070E]/80 px-3.5 py-2.5 transition hover:border-white/20"
                >
                  <button
                    type="button"
                    onClick={() => onToggleTask(task.id)}
                    className="flex min-w-0 flex-1 items-start gap-2.5 text-left"
                  >
                    <Circle className="mt-0.5 h-4 w-4 shrink-0 text-slate-500 transition group-hover:text-[#60A5FA]" />
                    <div className="min-w-0">
                      <p className="text-sm text-[#F5F7FF] break-words">{task.text}</p>
                      {task.dueLabel && (
                        <p className="mt-0.5 text-[11px] text-slate-500">{task.dueLabel}</p>
                      )}
                    </div>
                  </button>

                  <div className="flex shrink-0 items-center gap-1">
                    <a
                      href={calHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Add to Google Calendar"
                      aria-label="Add to Google Calendar"
                      className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-sky-300"
                    >
                      <Calendar className="h-3.5 w-3.5" />
                    </a>
                    <a
                      href={waHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Share on WhatsApp"
                      aria-label="Share on WhatsApp"
                      className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-emerald-300"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                    </a>
                    <button
                      type="button"
                      onClick={() => onDeleteTask(task.id)}
                      title="Delete task"
                      aria-label="Delete task"
                      className="rounded-lg p-1.5 text-slate-500 transition hover:bg-rose-500/15 hover:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Completed Tasks Toggle */}
        {completedTasks.length > 0 && (
          <div className="mt-3">
            <button
              type="button"
              onClick={() => setShowCompleted((v) => !v)}
              className="text-xs font-medium text-slate-400 transition hover:text-slate-200"
            >
              {showCompleted ? 'Hide' : 'Show'} completed ({completedTasks.length})
            </button>
            {showCompleted && (
              <div className="mt-2 flex flex-col gap-1.5">
                {completedTasks.map((task) => (
                  <div
                    key={task.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-white/5 bg-[#05070E]/40 px-3 py-2"
                  >
                    <button
                      type="button"
                      onClick={() => onToggleTask(task.id)}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    >
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                      <span className="truncate text-xs text-slate-500 line-through">
                        {task.text}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteTask(task.id)}
                      aria-label="Delete completed task"
                      className="rounded p-1 text-slate-600 hover:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* 1-Tap Quick Helpers */}
      <section className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        {quickHelpers.map((item) => (
          <a
            key={item.id}
            href={item.href}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between gap-2 rounded-2xl border border-white/10 bg-[#0B1021]/75 px-4 py-3 transition hover:border-[#2E7DFF]/45 hover:bg-[#101830]"
          >
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-[#F5F7FF]">{item.title}</p>
              <p className="truncate text-[11px] text-slate-400">{item.subtitle}</p>
            </div>
            <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-400" />
          </a>
        ))}
      </section>

      {/* Searchable Saved Flow Dictations */}
      <section className="flex flex-col gap-3">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">
            Saved Flow Dictations
          </h2>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search dictations…"
              className="w-full rounded-xl border border-white/10 bg-[#0B1021] py-2 pl-8 pr-3 text-xs text-[#F5F7FF] placeholder-slate-500 outline-none focus:border-[#2E7DFF]/60"
            />
          </div>
        </div>

        {/* Mode Filters */}
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setModeFilter('all')}
            className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
              modeFilter === 'all'
                ? 'bg-[#2E7DFF] text-white'
                : 'border border-white/10 bg-[#0B1021] text-slate-400 hover:text-slate-100'
            }`}
          >
            All ({flowHistory.length})
          </button>
          {FLOW_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setModeFilter(m.id)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                modeFilter === m.id
                  ? 'bg-[#2E7DFF] text-white'
                  : 'border border-white/10 bg-[#0B1021] text-slate-400 hover:text-slate-100'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {filteredFlow.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/10 bg-[#0B1021]/50 px-4 py-8 text-center">
            <p className="text-sm text-slate-400">
              {flowHistory.length === 0
                ? 'No saved Flow dictations yet. Speak something in Flow to auto-save it here.'
                : 'No dictations match that filter.'}
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-2.5">
            {filteredFlow.map((entry) => {
              const modeInfo = FLOW_MODES.find((m) => m.id === entry.mode) || FLOW_MODES[0];
              const isExpanded = expandedRawId === entry.id;
              return (
                <article
                  key={entry.id}
                  className="rounded-2xl border border-white/10 bg-[#0B1021]/85 p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="text-[11px] font-semibold uppercase tracking-wider"
                      style={{ color: modeInfo.accentHex }}
                    >
                      {modeInfo.label}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      {formatDateLabel(entry.createdAt)}
                    </span>
                  </div>

                  <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-[#F5F7FF]">
                    {entry.polishedText}
                  </p>

                  {isExpanded && (
                    <p className="mt-2 rounded-lg border border-white/5 bg-[#05070E]/70 px-3 py-2 text-xs text-slate-400">
                      Raw: {entry.rawText}
                    </p>
                  )}

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopy(entry.polishedText, entry.id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1.5 text-[11px] font-medium text-white transition hover:bg-white/15"
                    >
                      {copiedId === entry.id ? (
                        <Check className="h-3 w-3 text-emerald-400" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      <span>{copiedId === entry.id ? 'Copied' : 'Copy'}</span>
                    </button>

                    <a
                      href={buildWhatsAppDraftUrl(entry.polishedText)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-medium text-emerald-200 transition hover:bg-emerald-500/20"
                    >
                      <MessageCircle className="h-3 w-3" />
                      <span>WhatsApp</span>
                    </a>

                    <button
                      type="button"
                      onClick={() => onReuseFlowEntry(entry)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#2E7DFF]/35 bg-[#2E7DFF]/10 px-2.5 py-1.5 text-[11px] font-medium text-[#93C5FD] transition hover:bg-[#2E7DFF]/20"
                    >
                      <Wand2 className="h-3 w-3" />
                      <span>Reuse in Flow</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setExpandedRawId(isExpanded ? null : entry.id)}
                      className="rounded-lg border border-white/10 px-2.5 py-1.5 text-[11px] text-slate-400 transition hover:text-slate-200"
                    >
                      {isExpanded ? 'Hide raw' : 'Show raw'}
                    </button>

                    <button
                      type="button"
                      onClick={() => onDeleteFlowEntry(entry.id)}
                      aria-label="Delete dictation"
                      className="ml-auto rounded-lg p-1.5 text-slate-500 transition hover:bg-rose-500/15 hover:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
