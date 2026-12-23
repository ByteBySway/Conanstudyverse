import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Camera,
  Layers,
  MessageSquare,
  Mic,
  Plus,
  Search,
  Settings,
  X,
} from 'lucide-react';
import type { SkydiveMode, SkydiveSavedNote, SkydiveThread } from '../../lib/skydive/types';

interface PaletteItem {
  id: string;
  label: string;
  subtitle?: string;
  group: 'Actions' | 'Modes' | 'Recent Dives' | 'Saved Notes';
  icon: typeof Plus;
  onSelect: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  threads: SkydiveThread[];
  savedNotes: SkydiveSavedNote[];
  onClose: () => void;
  onNewDive: () => void;
  onChangeMode: (mode: SkydiveMode) => void;
  onToggleBoard: () => void;
  onTriggerPhoto: () => void;
  onTriggerVoice: () => void;
  onOpenPrefs: () => void;
  onSelectThread: (threadId: string) => void;
  onSelectNote: (note: SkydiveSavedNote) => void;
}

export function CommandPalette({
  open,
  threads,
  savedNotes,
  onClose,
  onNewDive,
  onChangeMode,
  onToggleBoard,
  onTriggerPhoto,
  onTriggerVoice,
  onOpenPrefs,
  onSelectThread,
  onSelectNote,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveIndex(0);
    window.setTimeout(() => inputRef.current?.focus(), 20);
  }, [open]);

  const items = useMemo<PaletteItem[]>(() => {
    const base: PaletteItem[] = [
      {
        id: 'new_dive',
        label: 'New Dive',
        subtitle: 'Start a clean conversation',
        group: 'Actions',
        icon: Plus,
        onSelect: () => {
          onNewDive();
          onClose();
        },
      },
      {
        id: 'toggle_board',
        label: 'Toggle Interactive Board',
        subtitle: 'Mindmap, formulas, tables & quiz',
        group: 'Actions',
        icon: Layers,
        onSelect: () => {
          onToggleBoard();
          onClose();
        },
      },
      {
        id: 'photo_doubt',
        label: 'Solve Doubt (Photo)',
        subtitle: 'Upload a textbook or notes photo',
        group: 'Actions',
        icon: Camera,
        onSelect: () => {
          onTriggerPhoto();
          onClose();
        },
      },
      {
        id: 'voice_input',
        label: 'Start Voice Input',
        subtitle: 'Speak Hinglish, Hindi, or English',
        group: 'Actions',
        icon: Mic,
        onSelect: () => {
          onTriggerVoice();
          onClose();
        },
      },
      {
        id: 'prefs',
        label: 'Preferences & Voice',
        subtitle: 'Class, Board, Language, Human Voice',
        group: 'Actions',
        icon: Settings,
        onSelect: () => {
          onOpenPrefs();
          onClose();
        },
      },
      {
        id: 'mode_study',
        label: 'Switch to Study Mode',
        subtitle: 'NCERT focused, step-by-step clarity',
        group: 'Modes',
        icon: MessageSquare,
        onSelect: () => {
          onChangeMode('study');
          onClose();
        },
      },
      {
        id: 'mode_daily',
        label: 'Switch to Daily Mode',
        subtitle: 'Messages, tasks, writing & quick help',
        group: 'Modes',
        icon: MessageSquare,
        onSelect: () => {
          onChangeMode('daily');
          onClose();
        },
      },
      {
        id: 'mode_skydive',
        label: 'Switch to Skydive (Deep) Mode',
        subtitle: 'Auto-builds full Interactive Board',
        group: 'Modes',
        icon: Layers,
        onSelect: () => {
          onChangeMode('skydive');
          onClose();
        },
      },
    ];

    const recent: PaletteItem[] = threads.slice(0, 8).map((t) => ({
      id: `t_${t.id}`,
      label: t.title,
      subtitle: t.subjectTag || `${t.messages.length} messages`,
      group: 'Recent Dives',
      icon: MessageSquare,
      onSelect: () => {
        onSelectThread(t.id);
        onClose();
      },
    }));

    const notes: PaletteItem[] = savedNotes.slice(0, 6).map((n) => ({
      id: `n_${n.id}`,
      label: n.title,
      subtitle: n.content.replace(/\s+/g, ' ').slice(0, 56),
      group: 'Saved Notes',
      icon: Bookmark,
      onSelect: () => {
        onSelectNote(n);
        onClose();
      },
    }));

    return [...base, ...recent, ...notes];
  }, [
    onChangeMode,
    onClose,
    onNewDive,
    onOpenPrefs,
    onSelectNote,
    onSelectThread,
    onToggleBoard,
    onTriggerPhoto,
    onTriggerVoice,
    savedNotes,
    threads,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.subtitle?.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q),
    );
  }, [items, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (filtered.length ? (prev + 1) % filtered.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) =>
          filtered.length ? (prev - 1 + filtered.length) % filtered.length : 0,
        );
      } else if (e.key === 'Enter' && filtered[activeIndex]) {
        e.preventDefault();
        filtered[activeIndex].onSelect();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeIndex, filtered, onClose, open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/75 px-4 pt-[12vh]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-xl border border-[#222222] bg-[#121212] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 border-b border-[#222222] px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-[#71717A]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to a dive, switch mode, or run an action…"
            className="min-w-0 flex-1 bg-transparent text-sm text-[#F4F4F5] placeholder-[#71717A] outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="rounded-md p-1 text-[#71717A] hover:bg-[#1C1C1C] hover:text-[#F4F4F5]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[360px] overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <p className="px-3 py-8 text-center text-xs text-[#71717A]">
              No matching commands or dives.
            </p>
          ) : (
            filtered.map((item, idx) => {
              const Icon = item.icon;
              const selected = idx === activeIndex;
              const prevGroup = idx > 0 ? filtered[idx - 1].group : null;
              const showGroup = item.group !== prevGroup;

              return (
                <div key={item.id}>
                  {showGroup && (
                    <p className="px-3 pb-1 pt-2.5 text-[11px] font-medium text-[#71717A]">
                      {item.group}
                    </p>
                  )}
                  <button
                    type="button"
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={item.onSelect}
                    className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors duration-100 ${
                      selected ? 'bg-[#1D1D1D] text-[#F4F4F5]' : 'text-[#D4D4D8] hover:bg-[#181818]'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        selected ? 'text-[#10B981]' : 'text-[#71717A]'
                      }`}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{item.label}</p>
                      {item.subtitle && (
                        <p className="truncate text-xs text-[#71717A]">{item.subtitle}</p>
                      )}
                    </div>
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
