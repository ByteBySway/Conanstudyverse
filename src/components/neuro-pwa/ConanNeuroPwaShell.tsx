import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  AudioLines,
  CheckSquare,
  MessageSquare,
  Sparkles,
  User as UserIcon,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { OfflineIndicator } from './OfflineIndicator';
import { PWAInstallButton } from './PWAInstallButton';
import { FlowView } from './FlowView';
import { DailyHubView } from './DailyHubView';
import { JarvisStageView } from './JarvisStageView';
import { NeuroChatView } from './NeuroChatView';
import { PresentationBoard } from './PresentationBoard';
import { NeuroProfileView } from './NeuroProfileView';
import { SAMPLE_NEURO_BOARDS } from '../../lib/neuro/boardSamples';
import {
  clearDailyStore,
  loadDailyTasks,
  loadDictionary,
  loadFlowHistory,
  saveDailyTasks,
  saveDictionary,
  saveFlowHistory,
  type NeuroDailyTask,
  type SavedFlowEntry,
} from '../../lib/neuro/dailyStore';
import {
  clearAllNeuroData,
  createThreadId,
  DEFAULT_NEURO_PREFS,
  deriveThreadTitle,
  loadNeuroMemories,
  loadNeuroPrefs,
  loadNeuroThreads,
  saveNeuroMemories,
  saveNeuroPrefs,
  saveNeuroThreads,
} from '../../lib/neuro/storage';
import type {
  NeuroBoardPayload,
  NeuroChatThread,
  NeuroMemoryItem,
  NeuroMessage,
  NeuroPreferences,
  NeuroTab,
} from '../../lib/neuro/types';
import type { PublicPageView } from '../../lib/seo';

interface ConanNeuroPwaShellProps {
  authUser: User | null;
  onNavigatePage: (view: PublicPageView) => void;
  onOpenOverview: () => void;
}

const NAV_ITEMS: Array<{ id: NeuroTab; label: string; icon: typeof AudioLines }> = [
  { id: 'home', label: 'Flow', icon: AudioLines },
  { id: 'voice', label: 'Jarvis', icon: Sparkles },
  { id: 'chat', label: 'Chat', icon: MessageSquare },
  { id: 'tasks', label: 'Tasks', icon: CheckSquare },
  { id: 'profile', label: 'Profile', icon: UserIcon },
];

function resolveInitialTab(): NeuroTab {
  if (typeof window === 'undefined') return 'home';
  const param = new URLSearchParams(window.location.search).get('tab');
  if (param === 'board' || param === 'voice') return 'voice';
  if (param === 'chat' || param === 'tasks' || param === 'profile') return param;
  if (param === 'flow' || param === 'home') return 'home';
  return 'home';
}

export function ConanNeuroPwaShell({
  authUser,
  onNavigatePage,
  onOpenOverview,
}: ConanNeuroPwaShellProps) {
  const [activeTab, setActiveTab] = useState<NeuroTab>(resolveInitialTab);
  useEffect(() => {
    setActiveTab(resolveInitialTab());
  }, []);
  const [threads, setThreads] = useState<NeuroChatThread[]>(() => loadNeuroThreads());
  const [activeThreadId, setActiveThreadId] = useState<string | null>(() => {
    const initial = loadNeuroThreads();
    return initial[0]?.id || null;
  });
  const [prefs, setPrefs] = useState<NeuroPreferences>(() => {
    const loaded = loadNeuroPrefs();
    if (authUser?.displayName && loaded.displayName === 'Student') {
      return { ...loaded, displayName: authUser.displayName.split(' ')[0] };
    }
    return loaded;
  });
  const [memories, setMemories] = useState<NeuroMemoryItem[]>(() => loadNeuroMemories());
  const [flowHistory, setFlowHistory] = useState<SavedFlowEntry[]>(() => loadFlowHistory());
  const [dictionary, setDictionary] = useState<string[]>(() => loadDictionary());
  const [tasks, setTasks] = useState<NeuroDailyTask[]>(() => loadDailyTasks());
  const [reuseFlowEntry, setReuseFlowEntry] = useState<SavedFlowEntry | null>(null);
  const [activeBoard, setActiveBoard] = useState<NeuroBoardPayload>(SAMPLE_NEURO_BOARDS[0]);
  const [showSplitBoard, setShowSplitBoard] = useState(true);
  const [boardPresentSeed, setBoardPresentSeed] = useState<number | undefined>(undefined);
  const [pendingChatAction, setPendingChatAction] = useState<'photo' | 'pdf' | 'youtube' | null>(null);

  useEffect(() => {
    saveNeuroThreads(threads);
  }, [threads]);

  useEffect(() => {
    saveNeuroPrefs(prefs);
  }, [prefs]);

  useEffect(() => {
    saveNeuroMemories(memories);
  }, [memories]);

  useEffect(() => {
    saveFlowHistory(flowHistory);
  }, [flowHistory]);

  useEffect(() => {
    saveDictionary(dictionary);
  }, [dictionary]);

  useEffect(() => {
    saveDailyTasks(tasks);
  }, [tasks]);

  const activeThread = useMemo(
    () => threads.find((t) => t.id === activeThreadId) || null,
    [activeThreadId, threads],
  );

  const handleUpdatePrefs = useCallback((patch: Partial<NeuroPreferences>) => {
    setPrefs((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleNewThread = useCallback(() => {
    const now = new Date().toISOString();
    const id = createThreadId();
    const fresh: NeuroChatThread = {
      id,
      title: 'New Study Session',
      createdAt: now,
      updatedAt: now,
      messages: [],
    };
    setThreads((prev) => [fresh, ...prev]);
    setActiveThreadId(id);
    setActiveTab('chat');
  }, []);

  const handleMessagesChange = useCallback(
    (nextMessages: NeuroMessage[], titleHint?: string) => {
      const now = new Date().toISOString();
      setThreads((prev) => {
        if (!activeThreadId || !prev.some((t) => t.id === activeThreadId)) {
          const id = activeThreadId || createThreadId();
          const created: NeuroChatThread = {
            id,
            title: deriveThreadTitle(titleHint || nextMessages[0]?.content || 'New Study Session'),
            createdAt: now,
            updatedAt: now,
            messages: nextMessages,
          };
          setActiveThreadId(id);
          return [created, ...prev];
        }
        return prev
          .map((t) =>
            t.id === activeThreadId
              ? {
                  ...t,
                  title:
                    t.title === 'New Study Session' && titleHint
                      ? deriveThreadTitle(titleHint)
                      : t.title,
                  updatedAt: now,
                  messages: nextMessages,
                }
              : t,
          )
          .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
      });
    },
    [activeThreadId],
  );

  const handleAppendVoiceTurn = useCallback(
    (userText: string, assistantText: string, board: NeuroBoardPayload | null) => {
      const now = new Date().toISOString();
      const pair: NeuroMessage[] = [
        {
          id: `vu_${Date.now().toString(36)}`,
          role: 'user',
          content: userText,
          createdAt: now,
          mode: 'voice',
        },
        {
          id: `va_${(Date.now() + 1).toString(36)}`,
          role: 'assistant',
          content: assistantText,
          createdAt: now,
          mode: 'voice',
          boardPayload: board,
        },
      ];
      handleMessagesChange([...(activeThread?.messages || []), ...pair], userText);
      if (board) {
        setActiveBoard(board);
        setBoardPresentSeed((n) => (n || 0) + 1);
      }
    },
    [activeThread?.messages, handleMessagesChange],
  );

  const handleRenameThread = useCallback((threadId: string, title: string) => {
    setThreads((prev) => prev.map((t) => (t.id === threadId ? { ...t, title } : t)));
  }, []);

  const handleDeleteThread = useCallback(
    (threadId: string) => {
      setThreads((prev) => {
        const next = prev.filter((t) => t.id !== threadId);
        if (activeThreadId === threadId) {
          setActiveThreadId(next[0]?.id || null);
        }
        return next;
      });
    },
    [activeThreadId],
  );

  const handleQuickAction = useCallback((action: 'photo' | 'pdf' | 'youtube') => {
    setPendingChatAction(action);
    setActiveTab('chat');
  }, []);

  const handleAddMemory = useCallback((text: string) => {
    setMemories((prev) => [
      { id: `mem_${Date.now().toString(36)}`, text: text.slice(0, 160), createdAt: new Date().toISOString() },
      ...prev,
    ]);
  }, []);

  const handleRemoveMemory = useCallback((id: string) => {
    setMemories((prev) => prev.filter((m) => m.id !== id));
  }, []);

  const handleSaveFlowEntry = useCallback(
    (entry: Omit<SavedFlowEntry, 'id' | 'createdAt'>) => {
      const saved: SavedFlowEntry = {
        ...entry,
        id: `flow_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        createdAt: new Date().toISOString(),
      };
      setFlowHistory((prev) => [saved, ...prev]);
    },
    [],
  );

  const handleDeleteFlowEntry = useCallback((id: string) => {
    setFlowHistory((prev) => prev.filter((e) => e.id !== id));
  }, []);

  const handleAddDictionaryTerm = useCallback((term: string) => {
    const clean = term.trim().slice(0, 40);
    if (!clean) return;
    setDictionary((prev) => {
      if (prev.some((w) => w.toLowerCase() === clean.toLowerCase())) return prev;
      return [clean, ...prev].slice(0, 40);
    });
  }, []);

  const handleRemoveDictionaryTerm = useCallback((term: string) => {
    setDictionary((prev) => prev.filter((w) => w !== term));
  }, []);

  const handleAddTask = useCallback((text: string, dueLabel?: string) => {
    const clean = text.trim().slice(0, 200);
    if (!clean) return;
    const item: NeuroDailyTask = {
      id: `task_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      text: clean,
      dueLabel,
      done: false,
      createdAt: new Date().toISOString(),
    };
    setTasks((prev) => [item, ...prev]);
  }, []);

  const handleAddTasksFromFlow = useCallback((texts: string[]): number => {
    const now = Date.now();
    const fresh: NeuroDailyTask[] = texts
      .map((t) => t.trim().slice(0, 200))
      .filter(Boolean)
      .map((text, idx) => ({
        id: `task_${(now + idx).toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        text,
        dueLabel: 'Today',
        done: false,
        createdAt: new Date().toISOString(),
      }));
    if (fresh.length === 0) return 0;
    setTasks((prev) => [...fresh, ...prev]);
    return fresh.length;
  }, []);

  const handleToggleTask = useCallback((id: string) => {
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, done: !t.done } : t)));
  }, []);

  const handleDeleteTask = useCallback((id: string) => {
    setTasks((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const handleClearAllData = useCallback(() => {
    clearAllNeuroData();
    clearDailyStore();
    setThreads([]);
    setActiveThreadId(null);
    setMemories([]);
    setFlowHistory([]);
    setDictionary([]);
    setTasks([]);
    setReuseFlowEntry(null);
    setPrefs(DEFAULT_NEURO_PREFS);
    setActiveBoard(SAMPLE_NEURO_BOARDS[0]);
  }, []);

  return (
    <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-[#05070E] text-[#F5F7FF]">
      <OfflineIndicator />

      {/* Clean Minimal Top Bar */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-[#05070E]/95 px-3 backdrop-blur-md sm:px-5">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigatePage('home')}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-[#0B1021] text-slate-300 transition hover:border-white/25 hover:text-white"
            aria-label="Back to CONAN AI home"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <img
            src="/neuro-icon.svg"
            alt="CONAN NEURO"
            width={28}
            height={28}
            className="h-7 w-7 shrink-0 rounded-lg"
          />
          <div className="min-w-0">
            <p className="font-display truncate text-sm font-semibold tracking-[0.14em] text-[#F5F7FF]">
              CONAN NEURO
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <PWAInstallButton compact />
          <button
            type="button"
            onClick={onOpenOverview}
            className="hidden whitespace-nowrap rounded-xl border border-white/10 bg-[#0B1021] px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-white/25 hover:text-white sm:inline-flex"
          >
            About
          </button>
        </div>
      </header>

      {/* Main Content Area (Desktop Sidebar + Content + Optional Split Board) */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Desktop Sidebar */}
        <nav
          aria-label="CONAN NEURO navigation"
          className="hidden w-52 shrink-0 flex-col gap-1 border-r border-white/10 bg-[#070B16] p-3 md:flex"
        >
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id || (id === 'chat' && activeTab === 'board');
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  active
                    ? 'bg-gradient-to-r from-[#2E7DFF]/22 to-[#7C3AED]/16 text-white border border-[#2E7DFF]/40'
                    : 'border border-transparent text-slate-400 hover:bg-white/5 hover:text-slate-100'
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-[#60A5FA]' : ''}`} />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        {/* Active View */}
        <main className="flex min-h-0 min-w-0 flex-1 overflow-hidden">
          {activeTab === 'home' && (
            <div className="h-full w-full overflow-y-auto">
              <FlowView
                prefs={prefs}
                isGuest={!authUser}
                flowHistory={flowHistory}
                dictionary={dictionary}
                reuseEntry={reuseFlowEntry}
                onConsumeReuseEntry={() => setReuseFlowEntry(null)}
                onUpdatePrefs={handleUpdatePrefs}
                onSaveFlowEntry={handleSaveFlowEntry}
                onAddDictionaryTerm={handleAddDictionaryTerm}
                onRemoveDictionaryTerm={handleRemoveDictionaryTerm}
                onAddTasksFromFlow={handleAddTasksFromFlow}
                onOpenJarvis={() => setActiveTab('voice')}
                onQuickAction={handleQuickAction}
                onOpenTasksHub={() => setActiveTab('tasks')}
              />
            </div>
          )}

          {activeTab === 'voice' && (
            <div className="flex h-full min-h-0 w-full flex-1 overflow-hidden">
              <JarvisStageView
                prefs={prefs}
                isGuest={!authUser}
                onUpdatePrefs={handleUpdatePrefs}
                onSaveToHistory={(question, summary) => {
                  handleAppendVoiceTurn(question, summary, null);
                }}
              />
            </div>
          )}

          {activeTab === 'chat' && (
            <div className="flex h-full min-h-0 w-full flex-1 overflow-hidden">
              <div className="min-w-0 flex-1">
                <NeuroChatView
                  threads={threads}
                  activeThread={activeThread}
                  prefs={prefs}
                  memories={memories}
                  isGuest={!authUser}
                  showSplitBoard={showSplitBoard}
                  initialAction={pendingChatAction}
                  onConsumeInitialAction={() => setPendingChatAction(null)}
                  onToggleSplitBoard={() => setShowSplitBoard((v) => !v)}
                  onSelectThread={setActiveThreadId}
                  onNewThread={handleNewThread}
                  onRenameThread={handleRenameThread}
                  onDeleteThread={handleDeleteThread}
                  onMessagesChange={handleMessagesChange}
                  onBoardUpdate={(board) => {
                    setActiveBoard(board);
                    setBoardPresentSeed((n) => (n || 0) + 1);
                  }}
                  onOpenBoardMobile={() => setActiveTab('board')}
                />
              </div>
              {showSplitBoard && (
                <aside className="hidden w-[44%] max-w-[600px] border-l border-white/10 bg-[#070B16]/75 lg:block">
                  <PresentationBoard
                    activeBoard={activeBoard}
                    prefs={prefs}
                    memories={memories}
                    messages={activeThread?.messages || []}
                    isGuest={!authUser}
                    compact
                    autoPresentTrigger={boardPresentSeed}
                    onSelectBoard={setActiveBoard}
                    onUpdatePrefs={handleUpdatePrefs}
                  />
                </aside>
              )}
            </div>
          )}

          {activeTab === 'board' && (
            <div className="h-full w-full overflow-hidden">
              <PresentationBoard
                activeBoard={activeBoard}
                prefs={prefs}
                memories={memories}
                messages={activeThread?.messages || []}
                isGuest={!authUser}
                autoPresentTrigger={boardPresentSeed}
                onSelectBoard={setActiveBoard}
                onUpdatePrefs={handleUpdatePrefs}
              />
            </div>
          )}

          {activeTab === 'tasks' && (
            <div className="h-full w-full overflow-y-auto">
              <DailyHubView
                language={prefs.language}
                selectedClass={prefs.selectedClass}
                tasks={tasks}
                flowHistory={flowHistory}
                onAddTask={handleAddTask}
                onToggleTask={handleToggleTask}
                onDeleteTask={handleDeleteTask}
                onDeleteFlowEntry={handleDeleteFlowEntry}
                onReuseFlowEntry={(entry) => {
                  setReuseFlowEntry(entry);
                  setActiveTab('home');
                }}
              />
            </div>
          )}

          {activeTab === 'profile' && (
            <div className="h-full w-full overflow-y-auto">
              <NeuroProfileView
                prefs={prefs}
                memories={memories}
                isSignedIn={Boolean(authUser)}
                userEmail={authUser?.email || undefined}
                onUpdatePrefs={handleUpdatePrefs}
                onAddMemory={handleAddMemory}
                onRemoveMemory={handleRemoveMemory}
                onClearAllData={handleClearAllData}
                onOpenOverview={onOpenOverview}
                onOpenPrivacyPolicy={() => onNavigatePage('privacy-policy')}
              />
            </div>
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="flex h-16 shrink-0 items-center justify-around border-t border-white/10 bg-[#070B16]/95 px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
      >
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const active = activeTab === id || (id === 'chat' && activeTab === 'board');
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`flex flex-1 flex-col items-center justify-center gap-1 rounded-xl py-1.5 text-[11px] font-medium transition ${
                active ? 'text-[#60A5FA]' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="h-4.5 w-4.5" />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
