import { useMemo, useState, type FormEvent } from 'react';
import {
  Brain,
  Check,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  clearAllConanMemories,
  createConanMemory,
  deleteConanMemory,
  updateConanMemory,
} from '../lib/conanMemory';
import type { ConanMemoryCategory, ConanMemoryItem } from '../types/conan';

const CATEGORY_OPTIONS: Array<{ id: ConanMemoryCategory; label: string }> = [
  { id: 'preference', label: 'Preference' },
  { id: 'goal', label: 'Goal' },
  { id: 'project', label: 'Project' },
  { id: 'fact', label: 'Fact' },
  { id: 'style', label: 'Style' },
];

interface ConanMemoryModalProps {
  open: boolean;
  uid: string;
  memories: ConanMemoryItem[];
  memoryEnabled: boolean;
  onToggleMemoryEnabled: (enabled: boolean) => void;
  onClose: () => void;
}

export function ConanMemoryModal({
  open,
  uid,
  memories,
  memoryEnabled,
  onToggleMemoryEnabled,
  onClose,
}: ConanMemoryModalProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState<'all' | ConanMemoryCategory>('all');
  const [newCategory, setNewCategory] = useState<ConanMemoryCategory>('preference');
  const [newContent, setNewContent] = useState('');
  const [newPinned, setNewPinned] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingCategory, setEditingCategory] = useState<ConanMemoryCategory>('preference');
  const [editingContent, setEditingContent] = useState('');
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const filteredMemories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return memories.filter((item) => {
      if (filterCategory !== 'all' && item.category !== filterCategory) return false;
      if (!q) return true;
      return item.content.toLowerCase().includes(q) || item.category.toLowerCase().includes(q);
    });
  }, [memories, searchQuery, filterCategory]);

  if (!open) return null;

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const clean = newContent.trim();
    if (clean.length < 3) {
      setError('Write at least 3 characters for a memory note.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      await createConanMemory({
        uid,
        category: newCategory,
        content: clean,
        pinned: newPinned,
        source: 'manual',
      });
      setNewContent('');
      setNewPinned(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save memory right now.');
    } finally {
      setSaving(false);
    }
  };

  const handleStartEdit = (item: ConanMemoryItem) => {
    setEditingId(item.id);
    setEditingCategory(item.category);
    setEditingContent(item.content);
    setError('');
  };

  const handleSaveEdit = async (item: ConanMemoryItem) => {
    if (saving) return;
    const clean = editingContent.trim();
    if (clean.length < 3) {
      setError('Write at least 3 characters for a memory note.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      await updateConanMemory({
        uid,
        memoryId: item.id,
        category: editingCategory,
        content: clean,
        pinned: item.pinned,
        enabled: item.enabled,
      });
      setEditingId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update memory.');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePin = async (item: ConanMemoryItem) => {
    setError('');
    try {
      await updateConanMemory({
        uid,
        memoryId: item.id,
        category: item.category,
        content: item.content,
        pinned: !item.pinned,
        enabled: item.enabled,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update memory.');
    }
  };

  const handleToggleItemEnabled = async (item: ConanMemoryItem) => {
    setError('');
    try {
      await updateConanMemory({
        uid,
        memoryId: item.id,
        category: item.category,
        content: item.content,
        pinned: item.pinned,
        enabled: !item.enabled,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update memory.');
    }
  };

  const handleDelete = async (memoryId: string) => {
    setError('');
    try {
      await deleteConanMemory(memoryId);
      if (editingId === memoryId) setEditingId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete memory.');
    }
  };

  const handleConfirmClearAll = async () => {
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      await clearAllConanMemories(memories);
      setConfirmClearAll(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to clear memories.');
    } finally {
      setSaving(false);
    }
  };

  const activeCount = memories.filter((m) => m.enabled).length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="CONAN Memory Manager"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-3 backdrop-blur-sm sm:p-6 dark:bg-black/80"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white text-slate-900 shadow-2xl dark:border-white/12 dark:bg-[#0d0f14] dark:text-white"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-white/10">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-blue-500/25 bg-blue-50 text-blue-600 dark:border-blue-400/30 dark:bg-blue-500/15 dark:text-blue-300">
              <Brain className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-base font-semibold text-slate-900 sm:text-lg dark:text-white">
                CONAN Memory
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Save preferences, goals, and project context across chats ({activeCount} active).
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Memory manager"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Global Enable Switch */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/80 px-5 py-3 dark:border-white/8 dark:bg-white/[0.02]">
          <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-slate-700 sm:text-sm dark:text-slate-200">
            <input
              type="checkbox"
              checked={memoryEnabled}
              onChange={(e) => onToggleMemoryEnabled(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 bg-white text-blue-600 focus:ring-blue-500 dark:border-white/20 dark:bg-slate-900 dark:text-blue-500 dark:focus:ring-blue-400"
            />
            <span>Use saved memories & earlier chat context in replies</span>
          </label>

          {memories.length > 0 && !confirmClearAll && (
            <button
              type="button"
              onClick={() => setConfirmClearAll(true)}
              className="text-xs font-medium text-rose-600 transition-colors hover:text-rose-500 dark:text-rose-300 dark:hover:text-rose-200"
            >
              Clear all
            </button>
          )}
          {confirmClearAll && (
            <div className="flex items-center gap-2">
              <span className="text-xs text-rose-700 dark:text-rose-200">Delete all {memories.length}?</span>
              <button
                type="button"
                onClick={() => void handleConfirmClearAll()}
                disabled={saving}
                className="rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50 dark:bg-rose-500 dark:hover:bg-rose-400"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => setConfirmClearAll(false)}
                className="rounded-lg border border-slate-300 px-2 py-1 text-xs text-slate-700 hover:bg-slate-100 dark:border-white/15 dark:text-slate-300 dark:hover:bg-white/10"
              >
                Cancel
              </button>
            </div>
          )}
        </div>

        {/* Add Memory Form */}
        <form onSubmit={(e) => void handleAdd(e)} className="border-b border-slate-200 px-5 py-4 dark:border-white/8">
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <select
              aria-label="Memory category"
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value as ConanMemoryCategory)}
              className="min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-800 focus:border-blue-500 focus:outline-none sm:w-32 dark:border-white/12 dark:bg-[#12151c] dark:text-slate-100 dark:focus:border-blue-400/60"
            >
              {CATEGORY_OPTIONS.map((c) => (
                <option key={c.id} value={c.id} className="bg-white text-slate-900 dark:bg-[#0d0f14] dark:text-white">
                  {c.label}
                </option>
              ))}
            </select>

            <input
              type="text"
              maxLength={300}
              value={newContent}
              onChange={(e) => setNewContent(e.target.value)}
              placeholder="e.g. Explain physics derivations in Hinglish with exam traps..."
              className="min-h-[40px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none dark:border-white/12 dark:bg-[#12151c] dark:text-white dark:placeholder:text-slate-500 dark:focus:border-blue-400/60"
            />

            <button
              type="button"
              onClick={() => setNewPinned((p) => !p)}
              title={newPinned ? 'Pinned to every reply' : 'Pin this memory'}
              aria-label={newPinned ? 'Unpin new memory' : 'Pin new memory'}
              className={`inline-flex min-h-[40px] items-center justify-center rounded-xl border px-3 transition-colors ${
                newPinned
                  ? 'border-amber-500/45 bg-amber-50 text-amber-700 dark:border-amber-300/45 dark:bg-amber-400/15 dark:text-amber-200'
                  : 'border-slate-200 bg-slate-50 text-slate-500 hover:text-slate-900 dark:border-white/12 dark:bg-white/[0.03] dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              <Pin className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="submit"
              disabled={saving || newContent.trim().length < 3}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 text-xs font-semibold text-white transition-colors hover:bg-blue-600 disabled:opacity-40 dark:bg-white dark:text-slate-950 dark:hover:bg-blue-100"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Save</span>
            </button>
          </div>

          {error && (
            <p role="alert" className="mt-2 text-xs text-rose-600 dark:text-rose-300">
              {error}
            </p>
          )}
        </form>

        {/* Search & Filter */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-5 py-3 dark:border-white/8">
          <div className="relative min-w-[180px] flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400 dark:text-slate-500"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search saved memories..."
              className="min-h-[34px] w-full rounded-xl border border-slate-200 bg-slate-50 pr-3 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none dark:border-white/10 dark:bg-[#12151c] dark:text-white dark:placeholder:text-slate-500 dark:focus:border-blue-400/50"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(['all', ...CATEGORY_OPTIONS.map((c) => c.id)] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setFilterCategory(cat)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-medium capitalize transition-colors ${
                  filterCategory === cat
                    ? 'bg-blue-50 text-blue-700 dark:bg-blue-500/20 dark:text-blue-200'
                    : 'bg-slate-100 text-slate-600 hover:text-slate-900 dark:bg-white/[0.04] dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* Memory List */}
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {filteredMemories.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                {memories.length === 0 ? 'No memories saved yet' : 'No matching memories'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Add your study goals, preferred language style, or ongoing projects above.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredMemories.map((item) => {
                const isEditing = editingId === item.id;
                return (
                  <div
                    key={item.id}
                    className={`rounded-2xl border p-3.5 transition-colors ${
                      item.enabled
                        ? 'border-slate-200 bg-slate-50/70 dark:border-white/10 dark:bg-[#12151c]'
                        : 'border-slate-200/70 bg-slate-50/40 opacity-60 dark:border-white/6 dark:bg-white/[0.01]'
                    }`}
                  >
                    {isEditing ? (
                      <div className="flex flex-col gap-2">
                        <div className="flex gap-2">
                          <select
                            aria-label="Edit category"
                            value={editingCategory}
                            onChange={(e) =>
                              setEditingCategory(e.target.value as ConanMemoryCategory)
                            }
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-white/12 dark:bg-[#0d0f14] dark:text-white"
                          >
                            {CATEGORY_OPTIONS.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.label}
                              </option>
                            ))}
                          </select>
                          <input
                            type="text"
                            maxLength={300}
                            value={editingContent}
                            onChange={(e) => setEditingContent(e.target.value)}
                            className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-white/15 dark:bg-black/30 dark:text-white dark:focus:border-blue-400/60"
                          />
                        </div>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-100 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/10"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleSaveEdit(item)}
                            disabled={saving}
                            className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
                          >
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            Save
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="mb-1 flex flex-wrap items-center gap-2">
                            <span className="text-[11px] font-semibold tracking-wide text-blue-600 uppercase dark:text-blue-300">
                              {item.category}
                            </span>
                            {item.pinned && (
                              <span className="text-[11px] font-medium text-amber-600 dark:text-amber-300">
                                · Pinned
                              </span>
                            )}
                            {!item.enabled && (
                              <span className="text-[11px] text-slate-500">· Paused</span>
                            )}
                          </div>
                          <p className="break-words text-sm leading-relaxed text-slate-800 dark:text-slate-100">
                            {item.content}
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          <input
                            type="checkbox"
                            checked={item.enabled}
                            onChange={() => void handleToggleItemEnabled(item)}
                            aria-label={`Use memory: ${item.content.slice(0, 30)}`}
                            title={item.enabled ? 'Pause this memory' : 'Enable this memory'}
                            className="mr-1 h-3.5 w-3.5 cursor-pointer rounded border-slate-300 bg-white text-blue-600 dark:border-white/20 dark:bg-slate-900 dark:text-blue-500"
                          />
                          <button
                            type="button"
                            onClick={() => void handleTogglePin(item)}
                            aria-label={item.pinned ? 'Unpin memory' : 'Pin memory'}
                            className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-amber-600 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-amber-300"
                          >
                            {item.pinned ? (
                              <PinOff className="h-3.5 w-3.5 text-amber-600 dark:text-amber-300" aria-hidden="true" />
                            ) : (
                              <Pin className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleStartEdit(item)}
                            aria-label="Edit memory"
                            className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(item.id)}
                            aria-label="Delete memory"
                            className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-rose-100 hover:text-rose-700 dark:text-slate-400 dark:hover:bg-rose-500/20 dark:hover:text-rose-200"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
