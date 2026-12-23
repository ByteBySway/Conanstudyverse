import {
  Compass,
  Eye,
  Hand,
  Mic,
  MicOff,
  Radio,
  Search,
  Sparkles,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { NeuroOperationMode } from '../../lib/multimodal/types';

interface PaletteAction {
  id: string;
  label: string;
  group: 'Mode' | 'Screen Actions' | 'Session';
  hint?: string;
  icon: typeof Sparkles;
  run: () => void;
}

interface NeuroLiveCommandPaletteProps {
  open: boolean;
  isSessionActive: boolean;
  isMuted: boolean;
  currentMode: NeuroOperationMode;
  onClose: () => void;
  onSelectMode: (mode: NeuroOperationMode) => void;
  onRunCommand: (command: string) => void;
  onTogglePreview: () => void;
  onToggleMute: () => void;
  onInterrupt: () => void;
  onClearMarks: () => void;
  onStopSession: () => void;
}

export function NeuroLiveCommandPalette({
  open,
  isSessionActive,
  isMuted,
  currentMode,
  onClose,
  onSelectMode,
  onRunCommand,
  onTogglePreview,
  onToggleMute,
  onInterrupt,
  onClearMarks,
  onStopSession,
}: NeuroLiveCommandPaletteProps) {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    const t = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(t);
  }, [open]);

  const actions = useMemo<PaletteAction[]>(() => {
    const list: PaletteAction[] = [
      {
        id: 'mode-guide',
        label: 'Switch to Guide Mode',
        group: 'Mode',
        hint: currentMode === 'guide' ? 'Active' : 'Point & explain',
        icon: Compass,
        run: () => onSelectMode('guide'),
      },
      {
        id: 'mode-dry-run',
        label: 'Switch to Dry-Run Mode',
        group: 'Mode',
        hint: currentMode === 'dry_run' ? 'Active' : 'Preview plans',
        icon: Eye,
        run: () => onSelectMode('dry_run'),
      },
      {
        id: 'mode-live',
        label: 'Switch to Live Mode',
        group: 'Mode',
        hint: currentMode === 'live' ? 'Active' : 'Full-duplex',
        icon: Radio,
        run: () => onSelectMode('live'),
      },
    ];

    if (isSessionActive) {
      list.push(
        {
          id: 'cmd-explain',
          label: 'Explain what is on my screen',
          group: 'Screen Actions',
          icon: Sparkles,
          run: () => onRunCommand('Explain this'),
        },
        {
          id: 'cmd-solve',
          label: 'Solve the visible question step by step',
          group: 'Screen Actions',
          icon: Sparkles,
          run: () => onRunCommand('Solve this question'),
        },
        {
          id: 'cmd-summarize',
          label: 'Summarize this page',
          group: 'Screen Actions',
          icon: Sparkles,
          run: () => onRunCommand('Summarize this page'),
        },
        {
          id: 'cmd-highlight',
          label: 'Highlight the important section',
          group: 'Screen Actions',
          icon: Eye,
          run: () => onRunCommand('Highlight the important section'),
        },
        {
          id: 'cmd-diagram',
          label: 'Create a diagram from this screen',
          group: 'Screen Actions',
          icon: Sparkles,
          run: () => onRunCommand('Create a diagram'),
        },
        {
          id: 'sess-preview',
          label: 'Open live screen preview',
          group: 'Session',
          icon: Eye,
          run: onTogglePreview,
        },
        {
          id: 'sess-mute',
          label: isMuted ? 'Unmute microphone' : 'Mute microphone',
          group: 'Session',
          icon: isMuted ? Mic : MicOff,
          run: onToggleMute,
        },
        {
          id: 'sess-interrupt',
          label: 'Interrupt current response',
          group: 'Session',
          hint: 'Esc',
          icon: Hand,
          run: onInterrupt,
        },
        {
          id: 'sess-clear',
          label: 'Clear all screen annotations',
          group: 'Session',
          icon: Trash2,
          run: onClearMarks,
        },
        {
          id: 'sess-stop',
          label: 'Stop live session',
          group: 'Session',
          hint: 'Esc × 2',
          icon: Square,
          run: onStopSession,
        },
      );
    }

    return list;
  }, [
    currentMode,
    isMuted,
    isSessionActive,
    onClearMarks,
    onInterrupt,
    onRunCommand,
    onSelectMode,
    onStopSession,
    onToggleMute,
    onTogglePreview,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter(
      (a) => a.label.toLowerCase().includes(q) || a.group.toLowerCase().includes(q),
    );
  }, [actions, query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 px-4 pt-20 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="CONAN NEURO command palette"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-zinc-200 bg-white text-zinc-900 shadow-2xl dark:border-zinc-800 dark:bg-[#0C0D12] dark:text-zinc-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 border-b border-zinc-200 px-3.5 py-2.5 dark:border-zinc-800">
          <Search className="h-4 w-4 shrink-0 text-zinc-400" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.stopPropagation();
                onClose();
              } else if (e.key === 'Enter' && filtered[0]) {
                e.preventDefault();
                filtered[0].run();
                onClose();
              }
            }}
            placeholder="Type a command or switch mode…"
            className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-zinc-400"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-72 overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <p className="py-6 text-center text-xs text-zinc-500 dark:text-zinc-400">
              No matching commands.
            </p>
          ) : (
            <div className="space-y-0.5">
              {filtered.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      item.run();
                      onClose();
                    }}
                    className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-xs transition-colors hover:bg-zinc-100 dark:hover:bg-zinc-800/80"
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <Icon className="h-3.5 w-3.5 shrink-0 text-zinc-500 dark:text-zinc-400" />
                      <span className="truncate font-medium">{item.label}</span>
                    </span>
                    <span className="shrink-0 text-[11px] text-zinc-400">
                      {item.hint || item.group}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
