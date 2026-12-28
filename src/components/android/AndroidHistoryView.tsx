import {
  Check,
  LogIn,
  MessageSquare,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { ConanConversation } from '../../types/conan';
import { triggerHaptic } from '../../lib/capacitorBridge';

interface AndroidHistoryViewProps {
  isGuest: boolean;
  conversations: ConanConversation[];
  loading: boolean;
  activeConversationId: string | null;
  searchQuery: string;
  onChangeSearch: (q: string) => void;
  editingConvId: string | null;
  editingTitle: string;
  onStartRename: (conv: ConanConversation) => void;
  onChangeEditingTitle: (title: string) => void;
  onSaveRename: (convId: string) => void;
  onCancelRename: () => void;
  confirmDeleteConvId: string | null;
  onRequestDelete: (convId: string) => void;
  onConfirmDelete: (convId: string) => void;
  onCancelDelete: () => void;
  onSelectConversation: (convId: string) => void;
  onNewChat: () => void;
  onRequireAuth?: () => void;
}

export function AndroidHistoryView({
  isGuest,
  conversations,
  loading,
  activeConversationId,
  searchQuery,
  onChangeSearch,
  editingConvId,
  editingTitle,
  onStartRename,
  onChangeEditingTitle,
  onSaveRename,
  onCancelRename,
  confirmDeleteConvId,
  onRequestDelete,
  onConfirmDelete,
  onCancelDelete,
  onSelectConversation,
  onNewChat,
  onRequireAuth,
}: AndroidHistoryViewProps) {
  if (isGuest) {
    return (
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center px-6 text-center">
        <div className="w-full max-w-sm rounded-2xl border border-slate-900/8 bg-white p-6 dark:border-white/8 dark:bg-[#11141c]">
          <MessageSquare className="mx-auto h-7 w-7 text-blue-600 dark:text-blue-400" aria-hidden="true" />
          <h2 className="mt-3 font-display text-lg font-semibold text-slate-950 dark:text-white">
            Cloud chat history
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            Guest chats stay temporary for privacy. Sign in free to save and search all your conversations.
          </p>
          <button
            type="button"
            onClick={() => {
              triggerHaptic('light');
              onRequireAuth?.();
            }}
            className="conan-press mt-5 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 text-sm font-semibold text-white"
          >
            <LogIn className="h-4 w-4" aria-hidden="true" />
            <span>Sign In Free</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-y-contain px-4 pt-3 pb-6">
      <div className="mx-auto w-full max-w-lg space-y-3.5">
        <div className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onChangeSearch(e.target.value)}
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              placeholder="Search conversations…"
              aria-label="Search conversations"
              className="h-11 w-full rounded-xl border border-slate-900/10 bg-white pr-3.5 pl-10 text-sm text-slate-900 caret-[#10b981] placeholder:text-slate-400 focus:border-blue-500/60 focus:outline-none dark:border-white/10 dark:bg-[#11141c] dark:text-white dark:placeholder:text-slate-500"
            />
          </div>
          <button
            type="button"
            onClick={() => {
              triggerHaptic('light');
              onNewChat();
            }}
            aria-label="New conversation"
            className="conan-press flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 text-xs font-semibold text-white dark:bg-white dark:text-slate-950"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>New</span>
          </button>
        </div>

        {loading ? (
          <div className="space-y-2.5" aria-label="Loading conversations">
            {[0, 1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="conan-skeleton h-16 w-full rounded-2xl"
              />
            ))}
          </div>
        ) : conversations.length === 0 ? (
          <div className="rounded-2xl border border-slate-900/8 bg-white px-5 py-10 text-center dark:border-white/8 dark:bg-[#11141c]">
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
              {searchQuery ? 'No matching chats found.' : 'No saved conversations yet.'}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {searchQuery
                ? 'Try a different keyword.'
                : 'Start a new chat to build your study archive.'}
            </p>
          </div>
        ) : (
          <ul className="space-y-2">
            {conversations.map((conv) => {
              const isActive = conv.id === activeConversationId;
              const isEditing = editingConvId === conv.id;
              const isConfirmDelete = confirmDeleteConvId === conv.id;

              return (
                <li
                  key={conv.id}
                  className={`overflow-hidden rounded-2xl border transition-colors ${
                    isActive
                      ? 'border-blue-500/45 bg-blue-50/60 dark:border-blue-400/40 dark:bg-blue-500/[0.08]'
                      : 'border-slate-900/8 bg-white dark:border-white/8 dark:bg-[#11141c]'
                  }`}
                >
                  {isEditing ? (
                    <div className="flex min-h-[60px] items-center gap-2 px-3 py-2">
                      <input
                        type="text"
                        autoFocus
                        maxLength={120}
                        autoComplete="off"
                        autoCorrect="off"
                        spellCheck={false}
                        value={editingTitle}
                        onChange={(e) => onChangeEditingTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                          if (e.key === 'Enter') onSaveRename(conv.id);
                          if (e.key === 'Escape') onCancelRename();
                        }}
                        className="h-10 min-w-0 flex-1 rounded-lg border border-blue-500/50 bg-white px-3 text-sm text-slate-900 caret-[#10b981] focus:outline-none dark:bg-[#0b0d12] dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() => onSaveRename(conv.id)}
                        aria-label="Save name"
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white"
                      >
                        <Check className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={onCancelRename}
                        aria-label="Cancel rename"
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-900/12 text-slate-600 dark:border-white/12 dark:text-slate-300"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  ) : isConfirmDelete ? (
                    <div className="space-y-2.5 p-3.5">
                      <p className="text-xs font-medium text-rose-800 dark:text-rose-200">
                        Delete &ldquo;{conv.title}&rdquo;?
                      </p>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => onConfirmDelete(conv.id)}
                          className="h-10 flex-1 rounded-xl bg-rose-600 text-xs font-semibold text-white"
                        >
                          Delete
                        </button>
                        <button
                          type="button"
                          onClick={onCancelDelete}
                          className="h-10 flex-1 rounded-xl border border-slate-900/12 text-xs font-medium text-slate-700 dark:border-white/12 dark:text-slate-200"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex min-h-[60px] items-center gap-1 pr-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic('light');
                          onSelectConversation(conv.id);
                        }}
                        className="flex min-h-[60px] min-w-0 flex-1 items-center gap-3 px-3.5 py-2.5 text-left"
                      >
                        <MessageSquare
                          className={`h-4 w-4 shrink-0 ${
                            isActive
                              ? 'text-blue-600 dark:text-blue-400'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                          aria-hidden="true"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-slate-900 dark:text-white">
                            {conv.title}
                          </p>
                          {conv.lastMessagePreview && (
                            <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                              {conv.lastMessagePreview}
                            </p>
                          )}
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => onStartRename(conv)}
                        aria-label={`Rename ${conv.title}`}
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-400 active:bg-slate-100 active:text-slate-900 dark:active:bg-white/10 dark:active:text-white"
                      >
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRequestDelete(conv.id)}
                        aria-label={`Delete ${conv.title}`}
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-400 active:bg-rose-500/15 active:text-rose-600 dark:active:text-rose-300"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
