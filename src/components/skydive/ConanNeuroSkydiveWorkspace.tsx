import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import ReactMarkdown from 'react-markdown';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Bookmark,
  Camera,
  Check,
  Copy,
  FileText,
  Layers,
  Loader2,
  Menu,
  Mic,
  MicOff,
  Paperclip,
  PanelLeftClose,
  Plus,
  Search,
  Settings,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  X,
  Youtube,
  Zap,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { CommandPalette } from './CommandPalette';
import { SkydivePrefsModal } from './SkydivePrefsModal';
import { streamConanChatReply } from '../../lib/conanChatClient';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import {
  buildSkydivePrompt,
  deriveContextualFollowUps,
  extractBoardData,
  extractYouTubeUrl,
  stripHiddenBlocks,
} from '../../lib/skydive/promptEngine';
import {
  clearSkydiveStorage,
  createDiveId,
  deriveDiveTitle,
  loadSkydiveNotes,
  loadSkydivePrefs,
  loadSkydiveThreads,
  saveSkydiveNotes,
  saveSkydivePrefs,
  saveSkydiveThreads,
} from '../../lib/skydive/storage';
import {
  createBrowserSttEngine,
  createHybridTtsEngine,
  type SttEngine,
  type TtsEngine,
} from '../../lib/neuro/voiceEngines';
import type {
  SkydiveAttachment,
  SkydiveBoardData,
  SkydiveMessage,
  SkydiveMode,
  SkydivePrefs,
  SkydiveSavedNote,
  SkydiveThread,
} from '../../lib/skydive/types';
import type { PublicPageView } from '../../lib/seo';

const SkydiveBoardPanel = lazy(() => import('./SkydiveBoardPanel'));

interface ConanNeuroSkydiveWorkspaceProps {
  authUser: User | null;
  onNavigatePage: (view: PublicPageView) => void;
}

const MODE_OPTIONS: Array<{ id: SkydiveMode; label: string }> = [
  { id: 'study', label: 'Study' },
  { id: 'daily', label: 'Daily' },
  { id: 'skydive', label: 'Skydive' },
];

function getGreeting(): string {
  const hr = new Date().getHours();
  if (hr < 12) return 'Good morning';
  if (hr < 17) return 'Good afternoon';
  return 'Good evening';
}

function readFileAsBase64(file: File): Promise<{ dataUrl: string; base64: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : '';
      resolve({ dataUrl, base64 });
    };
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}

export function ConanNeuroSkydiveWorkspace({
  authUser,
  onNavigatePage,
}: ConanNeuroSkydiveWorkspaceProps) {
  const isOnline = useOnlineStatus();
  const [threads, setThreads] = useState<SkydiveThread[]>(() => loadSkydiveThreads());
  const [savedNotes, setSavedNotes] = useState<SkydiveSavedNote[]>(() => loadSkydiveNotes());
  const [prefs, setPrefs] = useState<SkydivePrefs>(() => {
    const loaded = loadSkydivePrefs();
    if (authUser?.displayName && loaded.displayName === 'Student') {
      return { ...loaded, displayName: authUser.displayName.split(' ')[0] };
    }
    return loaded;
  });

  // Start cleanly on the empty state while keeping seeded sample ready via "Continue where you left off"
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [mode, setMode] = useState<SkydiveMode>('skydive');
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true,
  );
  const [boardOpen, setBoardOpen] = useState(false);
  const [activeBoard, setActiveBoard] = useState<SkydiveBoardData | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [activeNotePreview, setActiveNotePreview] = useState<SkydiveSavedNote | null>(null);

  // Composer state
  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<SkydiveAttachment[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savedMsgId, setSavedMsgId] = useState<string | null>(null);
  const [composerNotice, setComposerNotice] = useState<string | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const sttRef = useRef<SttEngine | null>(null);
  const ttsRef = useRef<TtsEngine | null>(null);

  // Persist locally for instant zero-spinner reload
  useEffect(() => {
    saveSkydiveThreads(threads);
  }, [threads]);

  useEffect(() => {
    saveSkydiveNotes(savedNotes);
  }, [savedNotes]);

  useEffect(() => {
    saveSkydivePrefs(prefs);
  }, [prefs]);

  useEffect(() => {
    sttRef.current = createBrowserSttEngine();
    ttsRef.current = createHybridTtsEngine();
    return () => {
      sttRef.current?.abort();
      ttsRef.current?.stop();
      abortRef.current?.abort();
    };
  }, []);

  // Global Ctrl+K / Cmd+K Command Palette trigger
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Auto-resize composer textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 144)}px`;
  }, [input]);

  const activeThread = useMemo(
    () => threads.find((t) => t.id === activeThreadId) || null,
    [activeThreadId, threads],
  );

  const mostRecentThread = threads[0] || null;
  const detectedYouTubeUrl = useMemo(() => extractYouTubeUrl(input), [input]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [activeThread?.messages.length, isStreaming]);

  const flashNotice = useCallback((msg: string) => {
    setComposerNotice(msg);
    window.setTimeout(() => {
      setComposerNotice((curr) => (curr === msg ? null : curr));
    }, 2600);
  }, []);

  const handleUpdatePrefs = useCallback((patch: Partial<SkydivePrefs>) => {
    setPrefs((prev) => ({ ...prev, ...patch }));
  }, []);

  const stopStreaming = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setIsStreaming(false);
  }, []);

  const handleNewDive = useCallback(() => {
    stopStreaming();
    ttsRef.current?.stop();
    setSpeakingMsgId(null);
    setActiveThreadId(null);
    setActiveBoard(null);
    setBoardOpen(false);
    setAttachments([]);
    setInput('');
    setActiveNotePreview(null);
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setSidebarOpen(false);
    }
    window.setTimeout(() => textareaRef.current?.focus(), 40);
  }, [stopStreaming]);

  const handleSelectThread = useCallback(
    (threadId: string) => {
      stopStreaming();
      ttsRef.current?.stop();
      setSpeakingMsgId(null);
      setActiveThreadId(threadId);
      setActiveNotePreview(null);
      const found = threads.find((t) => t.id === threadId);
      if (found) {
        setMode(found.mode);
        const latestBoard = [...found.messages].reverse().find((m) => m.board)?.board || null;
        setActiveBoard(latestBoard);
        // Keep UI clean by only keeping board ready unless user opens or Skydive sample clicked
        setBoardOpen(Boolean(latestBoard && found.mode === 'skydive'));
      }
      if (typeof window !== 'undefined' && window.innerWidth < 1024) {
        setSidebarOpen(false);
      }
    },
    [stopStreaming, threads],
  );

  const handleDeleteThread = useCallback(
    (threadId: string) => {
      setThreads((prev) => prev.filter((t) => t.id !== threadId));
      if (activeThreadId === threadId) {
        setActiveThreadId(null);
        setActiveBoard(null);
        setBoardOpen(false);
      }
    },
    [activeThreadId],
  );

  const handleSendMessage = useCallback(
    async (overrideText?: string, options?: { forceBoard?: boolean; modeOverride?: SkydiveMode }) => {
      const text = (overrideText ?? input).trim();
      const pendingAtts = overrideText ? [] : attachments;
      if (!text && pendingAtts.length === 0) return;

      stopStreaming();
      const runMode = options?.modeOverride || mode;
      const ytUrl = extractYouTubeUrl(text);
      const promptDisplay = text || `Analyze ${pendingAtts[0]?.name || 'this attachment'}`;
      const now = new Date().toISOString();

      let targetThreadId = activeThreadId;
      let existingHistory: SkydiveMessage[] = [];

      if (!targetThreadId || !threads.some((t) => t.id === targetThreadId)) {
        targetThreadId = createDiveId();
        const created: SkydiveThread = {
          id: targetThreadId,
          title: deriveDiveTitle(promptDisplay),
          mode: runMode,
          createdAt: now,
          updatedAt: now,
          messages: [],
          subjectTag: runMode === 'daily' ? 'Daily' : `${prefs.selectedClass} · ${prefs.educationBoard}`,
        };
        setThreads((prev) => [created, ...prev]);
        setActiveThreadId(targetThreadId);
      } else {
        existingHistory = threads.find((t) => t.id === targetThreadId)?.messages || [];
      }

      const userMsg: SkydiveMessage = {
        id: `u_${Date.now().toString(36)}`,
        role: 'user',
        content: promptDisplay,
        createdAt: now,
        mode: runMode,
        attachments: pendingAtts.length > 0 ? pendingAtts : undefined,
      };
      const assistantMsgId = `a_${(Date.now() + 1).toString(36)}`;
      const placeholderMsg: SkydiveMessage = {
        id: assistantMsgId,
        role: 'assistant',
        content: '',
        createdAt: now,
        mode: runMode,
      };

      const threadIdCaptured = targetThreadId;
      setThreads((prev) =>
        prev.map((t) =>
          t.id === threadIdCaptured
            ? {
                ...t,
                title: t.messages.length === 0 ? deriveDiveTitle(promptDisplay) : t.title,
                mode: runMode,
                updatedAt: now,
                messages: [...t.messages, userMsg, placeholderMsg],
              }
            : t,
        ),
      );

      if (!overrideText) {
        setInput('');
        setAttachments([]);
      }

      const controller = new AbortController();
      abortRef.current = controller;
      setIsStreaming(true);

      const firstImage = pendingAtts.find((a) => a.kind === 'image' && a.base64Data);
      const firstPdf = pendingAtts.find((a) => a.kind === 'pdf');
      const apiAttachment =
        authUser && firstImage
          ? {
              kind: 'image' as const,
              name: firstImage.name,
              mimeType: firstImage.mimeType || 'image/jpeg',
              data: firstImage.base64Data!,
            }
          : null;

      if (!authUser && firstImage) {
        flashNotice('Sign in on CONAN AI to analyze uploaded images with vision.');
      } else if (firstPdf) {
        flashNotice('Tip: paste key PDF lines or attach a screenshot for instant solving.');
      }

      try {
        const prompt = buildSkydivePrompt({
          userText: promptDisplay,
          mode: runMode,
          language: prefs.language,
          selectedClass: prefs.selectedClass,
          educationBoard: prefs.educationBoard,
          forceBoard: options?.forceBoard,
          youtubeUrl: ytUrl,
        });

        const apiMessages = [
          ...existingHistory.slice(-8).map((m) => ({
            role: m.role,
            content: m.content.slice(0, 1200),
          })),
          { role: 'user' as const, content: prompt },
        ];

        const result = await streamConanChatReply({
          messages: apiMessages,
          selectedClass: prefs.selectedClass,
          board: prefs.educationBoard,
          model: 'gemini-3.1-flash-lite',
          isGuest: !authUser,
          attachment: apiAttachment,
          signal: controller.signal,
          onDelta: (_delta, accumulated) => {
            if (controller.signal.aborted) return;
            const visible = stripHiddenBlocks(accumulated);
            setThreads((prev) =>
              prev.map((t) =>
                t.id === threadIdCaptured
                  ? {
                      ...t,
                      messages: t.messages.map((m) =>
                        m.id === assistantMsgId ? { ...m, content: visible } : m,
                      ),
                    }
                  : t,
              ),
            );
          },
        });

        if (controller.signal.aborted) return;
        const rawFull = result.text || '';
        const visibleFinal = stripHiddenBlocks(rawFull) || 'Could not generate a response. Please retry.';
        const extractedBoard = extractBoardData(rawFull);
        const followUps = deriveContextualFollowUps(Boolean(extractedBoard), runMode);

        setThreads((prev) =>
          prev.map((t) =>
            t.id === threadIdCaptured
              ? {
                  ...t,
                  updatedAt: new Date().toISOString(),
                  messages: t.messages.map((m) =>
                    m.id === assistantMsgId
                      ? {
                          ...m,
                          content: visibleFinal,
                          board: extractedBoard,
                          followUps,
                        }
                      : m,
                  ),
                }
              : t,
          ),
        );

        if (extractedBoard) {
          setActiveBoard(extractedBoard);
          if (options?.forceBoard || runMode === 'skydive') {
            setBoardOpen(true);
          }
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        const msg = err instanceof Error ? err.message : 'Something went wrong. Please retry.';
        setThreads((prev) =>
          prev.map((t) =>
            t.id === threadIdCaptured
              ? {
                  ...t,
                  messages: t.messages.map((m) =>
                    m.id === assistantMsgId
                      ? { ...m, content: msg, error: true }
                      : m,
                  ),
                }
              : t,
          ),
        );
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
        setIsStreaming(false);
      }
    },
    [
      activeThreadId,
      attachments,
      authUser,
      flashNotice,
      input,
      mode,
      prefs.educationBoard,
      prefs.language,
      prefs.selectedClass,
      stopStreaming,
      threads,
    ],
  );

  const handleFollowUpClick = useCallback(
    (chip: string, msg: SkydiveMessage) => {
      if (chip === 'Show Visual Board') {
        if (msg.board) {
          setActiveBoard(msg.board);
          setBoardOpen(true);
          return;
        }
        void handleSendMessage(
          'Create a crisp Interactive Board with mindmap, key formula cards, comparison table, and 1 quick quiz question for our last answer.',
          { forceBoard: true },
        );
        return;
      }
      if (chip === 'Explain in 10 Seconds') {
        void handleSendMessage('Explain your last answer in just 10 seconds — super punchy, 3 short lines max.');
        return;
      }
      if (chip === 'Quiz Me (1 Q)') {
        void handleSendMessage('Give me 1 tricky exam-style MCQ question on this topic inside the Interactive Board quiz.', {
          forceBoard: true,
        });
        return;
      }
      void handleSendMessage(chip);
    },
    [handleSendMessage],
  );

  const handleVoiceToggle = useCallback(() => {
    const engine = sttRef.current;
    if (!engine || !engine.supported) {
      flashNotice('Live speech recognition is supported on Chrome, Edge, and Android Chrome.');
      return;
    }
    if (isListening) {
      engine.stop();
      setIsListening(false);
      return;
    }
    setIsListening(true);
    engine.start(prefs.language, {
      onInterim: (text) => setInput(text),
      onFinal: (text) => setInput(text),
      onError: (err) => {
        flashNotice(err);
        setIsListening(false);
      },
      onEnd: () => setIsListening(false),
    });
  }, [flashNotice, isListening, prefs.language]);

  const handleSpeakToggle = useCallback(
    async (msg: SkydiveMessage) => {
      const tts = ttsRef.current;
      if (!tts) return;
      if (speakingMsgId === msg.id) {
        tts.stop();
        setSpeakingMsgId(null);
        return;
      }
      setSpeakingMsgId(msg.id);
      await tts.speak({
        text: msg.content,
        language: prefs.language,
        preferNeural: prefs.useNeuralVoice,
        presetId: prefs.voicePresetId,
        onEnd: () => setSpeakingMsgId(null),
        onError: () => setSpeakingMsgId(null),
      });
    },
    [prefs.language, prefs.useNeuralVoice, prefs.voicePresetId, speakingMsgId],
  );

  const handleCopy = useCallback(async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((c) => (c === id ? null : c)), 1600);
    } catch {
      flashNotice('Press Ctrl+C to copy');
    }
  }, [flashNotice]);

  const handleSaveMessageNote = useCallback(
    (msg: SkydiveMessage) => {
      const title = deriveDiveTitle(msg.content.replace(/[#*`]/g, '').slice(0, 60));
      const note: SkydiveSavedNote = {
        id: `note_${Date.now().toString(36)}`,
        title,
        content: msg.content,
        sourceThreadId: activeThreadId || undefined,
        createdAt: new Date().toISOString(),
        board: msg.board || null,
      };
      setSavedNotes((prev) => [note, ...prev]);
      setSavedMsgId(msg.id);
      window.setTimeout(() => setSavedMsgId((c) => (c === msg.id ? null : c)), 1800);
    },
    [activeThreadId],
  );

  const handleSaveBoardToNotes = useCallback(
    (board: SkydiveBoardData) => {
      const note: SkydiveSavedNote = {
        id: `note_${Date.now().toString(36)}`,
        title: board.title,
        content: board.subtitle || 'Saved Interactive Board with mindmap, formulas, and practice check.',
        sourceThreadId: activeThreadId || undefined,
        createdAt: new Date().toISOString(),
        board,
      };
      setSavedNotes((prev) => [note, ...prev]);
    },
    [activeThreadId],
  );

  const handleFileChange = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      if (file.size > 6 * 1024 * 1024) {
        flashNotice('Please pick an image or PDF under 6 MB.');
        return;
      }
      try {
        const { dataUrl, base64 } = await readFileAsBase64(file);
        const isImg = file.type.startsWith('image/');
        setAttachments((prev) => [
          ...prev.slice(0, 2),
          {
            kind: isImg ? 'image' : 'pdf',
            name: file.name,
            mimeType: file.type,
            previewUrl: isImg ? dataUrl : undefined,
            base64Data: base64,
          },
        ]);
      } catch {
        flashNotice('Could not attach that file.');
      }
    },
    [flashNotice],
  );

  const handleClearAll = useCallback(() => {
    clearSkydiveStorage();
    setThreads([]);
    setSavedNotes([]);
    setActiveThreadId(null);
    setActiveBoard(null);
    setBoardOpen(false);
    setActiveNotePreview(null);
  }, []);

  return (
    <div className="flex h-[100dvh] w-full overflow-hidden bg-[#0A0A0A] text-[#F4F4F5]">
      {/* Hidden File Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,.pdf"
        className="hidden"
        onChange={(e) => void handleFileChange(e)}
      />

      {/* Mobile Sidebar Scrim */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/65 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Collapsible Minimal Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 shrink-0 flex-col border-r border-[#222222] bg-[#0D0D0D] transition-transform duration-150 ease-out lg:static ${
          sidebarOpen
            ? 'translate-x-0 lg:w-64'
            : '-translate-x-full lg:hidden'
        }`}
        aria-label="Workspace navigation"
      >
        {/* Brand Header */}
        <div className="flex h-13 shrink-0 items-center justify-between border-b border-[#222222] px-4">
          <div className="flex items-center gap-2">
            <span
              className={`h-2 w-2 rounded-full ${isOnline ? 'bg-[#10B981]' : 'bg-[#71717A]'}`}
              title={isOnline ? 'Connected' : 'Offline'}
            />
            <span className="text-[13px] font-semibold tracking-[0.12em] text-[#F4F4F5] whitespace-nowrap">
              CONAN NEURO
            </span>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Collapse sidebar"
            className="rounded-md p-1.5 text-[#A1A1AA] transition-colors duration-150 hover:bg-[#171717] hover:text-[#F4F4F5]"
          >
            <PanelLeftClose className="h-4 w-4" />
          </button>
        </div>

        {/* New Dive + Command Palette Trigger */}
        <div className="flex flex-col gap-3 p-3">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleNewDive}
              className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-[#121212] border border-[#222222] px-3 py-2 text-xs font-medium text-[#F4F4F5] transition-colors duration-150 hover:border-[#303030] hover:bg-[#181818]"
            >
              <Plus className="h-3.5 w-3.5 text-[#10B981]" />
              <span>New Dive</span>
            </button>
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              title="Command Palette (Ctrl+K)"
              className="rounded-lg border border-[#222222] bg-[#121212] px-2.5 py-2 font-mono-tabular text-[11px] text-[#A1A1AA] transition-colors duration-150 hover:border-[#303030] hover:text-[#F4F4F5]"
            >
              ⌘K
            </button>
          </div>

          {/* Mode Switcher */}
          <div
            role="tablist"
            aria-label="Workspace mode"
            className="grid grid-cols-3 gap-0.5 rounded-lg border border-[#222222] bg-[#0A0A0A] p-0.5"
          >
            {MODE_OPTIONS.map((opt) => {
              const active = mode === opt.id;
              return (
                <button
                  key={opt.id}
                  role="tab"
                  aria-selected={active}
                  type="button"
                  onClick={() => setMode(opt.id)}
                  className={`rounded-md py-1.5 text-[11px] font-medium whitespace-nowrap transition-colors duration-150 ${
                    active
                      ? 'bg-[#059669]/20 text-[#10B981]'
                      : 'text-[#A1A1AA] hover:text-[#F4F4F5]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* History & Saved Notes */}
        <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-3 pb-4">
          <div className="flex flex-col gap-1">
            <p className="px-2 pb-1 text-[11px] font-medium text-[#71717A]">Recent</p>
            {threads.length === 0 ? (
              <p className="px-2 py-2 text-xs text-[#71717A]">No dives yet.</p>
            ) : (
              threads.map((t) => {
                const active = t.id === activeThreadId && !activeNotePreview;
                return (
                  <div
                    key={t.id}
                    className={`group flex items-center justify-between gap-1 rounded-lg px-2 py-1.5 transition-colors duration-150 ${
                      active ? 'bg-[#171717] text-[#F4F4F5]' : 'text-[#A1A1AA] hover:bg-[#141414] hover:text-[#F4F4F5]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectThread(t.id)}
                      className="min-w-0 flex-1 truncate text-left text-xs font-medium"
                    >
                      {t.title}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteThread(t.id)}
                      aria-label={`Delete ${t.title}`}
                      className="shrink-0 rounded p-1 text-[#71717A] opacity-0 transition-opacity hover:text-rose-400 group-hover:opacity-100 focus-visible:opacity-100"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                );
              })
            )}
          </div>

          <div className="flex flex-col gap-1">
            <p className="px-2 pb-1 text-[11px] font-medium text-[#71717A]">Saved Notes</p>
            {savedNotes.length === 0 ? (
              <p className="px-2 py-2 text-xs text-[#71717A]">Bookmark any reply to keep it here.</p>
            ) : (
              savedNotes.map((note) => {
                const active = activeNotePreview?.id === note.id;
                return (
                  <div
                    key={note.id}
                    className={`group flex items-center justify-between gap-1 rounded-lg px-2 py-1.5 transition-colors duration-150 ${
                      active ? 'bg-[#171717] text-[#F4F4F5]' : 'text-[#A1A1AA] hover:bg-[#141414] hover:text-[#F4F4F5]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setActiveNotePreview(note);
                        if (note.board) {
                          setActiveBoard(note.board);
                          setBoardOpen(true);
                        }
                        if (typeof window !== 'undefined' && window.innerWidth < 1024) {
                          setSidebarOpen(false);
                        }
                      }}
                      className="flex min-w-0 flex-1 items-center gap-2 truncate text-left text-xs font-medium"
                    >
                      <Bookmark className="h-3 w-3 shrink-0 text-[#059669]" />
                      <span className="truncate">{note.title}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSavedNotes((prev) => prev.filter((n) => n.id !== note.id));
                        if (activeNotePreview?.id === note.id) setActiveNotePreview(null);
                      }}
                      aria-label={`Delete note ${note.title}`}
                      className="shrink-0 rounded p-1 text-[#71717A] opacity-0 transition-opacity hover:text-rose-400 group-hover:opacity-100"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Minimal Footer */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-t border-[#222222] px-3 py-2.5">
          <button
            type="button"
            onClick={() => onNavigatePage('home')}
            className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs text-[#A1A1AA] transition-colors duration-150 hover:bg-[#171717] hover:text-[#F4F4F5]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>CONAN AI</span>
          </button>
          <button
            type="button"
            onClick={() => setPrefsOpen(true)}
            aria-label="Open preferences"
            className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs text-[#A1A1AA] transition-colors duration-150 hover:bg-[#171717] hover:text-[#F4F4F5]"
          >
            <Settings className="h-3.5 w-3.5" />
            <span>Settings</span>
          </button>
        </div>
      </aside>

      {/* Main Split Area (Center Canvas + Dynamic Right Board) */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Minimal Workspace Top Bar */}
        <header className="flex h-13 shrink-0 items-center justify-between gap-4 border-b border-[#222222] bg-[#0A0A0A] px-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            {!sidebarOpen && (
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open sidebar"
                className="rounded-lg p-1.5 text-[#A1A1AA] transition-colors duration-150 hover:bg-[#171717] hover:text-[#F4F4F5]"
              >
                <Menu className="h-4 w-4" />
              </button>
            )}
            <span className="truncate text-sm font-medium text-[#F4F4F5]">
              {activeNotePreview ? activeNotePreview.title : activeThread ? activeThread.title : 'New Dive'}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              aria-label="Open command palette"
              className="rounded-lg p-1.5 text-[#A1A1AA] transition-colors duration-150 hover:bg-[#171717] hover:text-[#F4F4F5]"
            >
              <Search className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setBoardOpen((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors duration-150 ${
                boardOpen
                  ? 'border-[#059669]/60 bg-[#059669]/15 text-[#10B981]'
                  : 'border-[#222222] bg-[#121212] text-[#A1A1AA] hover:border-[#303030] hover:text-[#F4F4F5]'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Board</span>
            </button>
          </div>
        </header>

        {/* Body Split */}
        <div className="relative flex min-h-0 flex-1 overflow-hidden">
          {/* Center Chat Canvas */}
          <main className="flex min-w-0 flex-1 flex-col overflow-hidden bg-[#0A0A0A]">
            <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
              {activeNotePreview ? (
                <div className="mx-auto flex w-full max-w-[720px] flex-col gap-4">
                  <div className="flex items-center justify-between gap-2 border-b border-[#222222] pb-3">
                    <div>
                      <p className="text-xs text-[#A1A1AA]">Saved Note</p>
                      <h1 className="mt-1 text-xl font-semibold text-[#F4F4F5]">
                        {activeNotePreview.title}
                      </h1>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveNotePreview(null)}
                      className="rounded-lg border border-[#222222] bg-[#121212] px-3 py-1.5 text-xs text-[#F4F4F5] hover:bg-[#171717]"
                    >
                      Back to Chat
                    </button>
                  </div>
                  <div className="prose prose-invert prose-sm max-w-none leading-relaxed text-[#E4E4E7]">
                    <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>
                      {activeNotePreview.content}
                    </ReactMarkdown>
                  </div>
                  {activeNotePreview.board && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveBoard(activeNotePreview.board!);
                        setBoardOpen(true);
                      }}
                      className="inline-flex w-fit items-center gap-2 rounded-lg border border-[#059669]/50 bg-[#059669]/15 px-3.5 py-2 text-xs font-medium text-[#10B981] hover:bg-[#059669]/25"
                    >
                      <Layers className="h-3.5 w-3.5" />
                      <span>Open Saved Visual Board</span>
                    </button>
                  )}
                </div>
              ) : !activeThread ? (
                /* Clean Empty State */
                <div className="mx-auto flex min-h-full w-full max-w-[680px] flex-col justify-center py-6">
                  <h1 className="text-3xl font-semibold tracking-tight text-[#F4F4F5] sm:text-4xl [text-wrap:balance]">
                    {getGreeting()}, {prefs.displayName || 'Student'}
                  </h1>
                  <p className="mt-2 text-sm text-[#A1A1AA]">
                    {prefs.selectedClass} · {prefs.educationBoard} ·{' '}
                    {prefs.language === 'hi-IN' ? 'Hindi' : prefs.language === 'en-IN' ? 'English' : 'Hinglish'}
                  </p>

                  {/* Continue where you left off */}
                  {mostRecentThread && (
                    <button
                      type="button"
                      onClick={() => handleSelectThread(mostRecentThread.id)}
                      className="group mt-7 flex w-full items-center justify-between gap-4 rounded-xl border border-[#222222] bg-[#121212] p-4 text-left transition-colors duration-150 hover:border-[#059669]/60 hover:bg-[#151515]"
                    >
                      <div className="min-w-0">
                        <p className="text-xs text-[#A1A1AA]">Continue where you left off</p>
                        <p className="mt-1 truncate text-sm font-medium text-[#F4F4F5]">
                          {mostRecentThread.title}
                        </p>
                        <p className="mt-0.5 text-xs text-[#71717A]">
                          {mostRecentThread.subjectTag || 'Recent Dive'} · Open with Interactive Board
                        </p>
                      </div>
                      <ArrowRight className="h-4 w-4 shrink-0 text-[#10B981] transition-transform duration-150 group-hover:translate-x-0.5" />
                    </button>
                  )}

                  {/* 3 One-Tap Starter Actions */}
                  <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="flex items-center gap-2.5 rounded-xl border border-[#222222] bg-[#121212] px-3.5 py-3 text-left text-xs font-medium text-[#F4F4F5] transition-colors duration-150 hover:border-[#303030] hover:bg-[#171717]"
                    >
                      <Camera className="h-4 w-4 shrink-0 text-[#10B981]" />
                      <span>Solve Doubt (Photo)</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setMode('skydive');
                        void handleSendMessage(
                          `Create a clean chapter mindmap with formulas and 1 quiz question for ${prefs.selectedClass} Light Reflection and Refraction.`,
                          { forceBoard: true, modeOverride: 'skydive' },
                        );
                      }}
                      className="flex items-center gap-2.5 rounded-xl border border-[#222222] bg-[#121212] px-3.5 py-3 text-left text-xs font-medium text-[#F4F4F5] transition-colors duration-150 hover:border-[#303030] hover:bg-[#171717]"
                    >
                      <Layers className="h-4 w-4 shrink-0 text-[#10B981]" />
                      <span>Chapter Mindmap</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setMode('study');
                        void handleSendMessage(
                          `Give me a super crisp 10-second revision of Newton's 3 Laws of Motion in Hinglish.`,
                          { modeOverride: 'study' },
                        );
                      }}
                      className="flex items-center gap-2.5 rounded-xl border border-[#222222] bg-[#121212] px-3.5 py-3 text-left text-xs font-medium text-[#F4F4F5] transition-colors duration-150 hover:border-[#303030] hover:bg-[#171717]"
                    >
                      <Zap className="h-4 w-4 shrink-0 text-[#10B981]" />
                      <span>10-Sec Revision</span>
                    </button>
                  </div>
                </div>
              ) : (
                /* Active Conversation Stream */
                <div className="mx-auto flex w-full max-w-[740px] flex-col gap-6 pb-4">
                  {activeThread.messages.map((msg, idx) => {
                    const isUser = msg.role === 'user';
                    const isLastAssistant = !isUser && idx === activeThread.messages.length - 1;
                    const showFollowUps = !isUser && msg.content && !(isLastAssistant && isStreaming);
                    const followUps = msg.followUps || deriveContextualFollowUps(Boolean(msg.board), msg.mode);

                    if (isUser) {
                      return (
                        <div key={msg.id} className="flex flex-col items-end gap-2">
                          {msg.attachments && msg.attachments.length > 0 && (
                            <div className="flex flex-wrap justify-end gap-2">
                              {msg.attachments.map((att, aIdx) => (
                                <div
                                  key={`${msg.id}_att_${aIdx}`}
                                  className="flex items-center gap-2 rounded-lg border border-[#222222] bg-[#121212] px-2.5 py-1.5 text-xs text-[#A1A1AA]"
                                >
                                  {att.previewUrl ? (
                                    <img
                                      src={att.previewUrl}
                                      alt={att.name}
                                      className="h-8 w-8 rounded object-cover"
                                    />
                                  ) : (
                                    <FileText className="h-3.5 w-3.5 text-[#10B981]" />
                                  )}
                                  <span className="max-w-[160px] truncate">{att.name}</span>
                                </div>
                              ))}
                            </div>
                          )}
                          <div className="max-w-[85%] rounded-2xl border border-[#222222] bg-[#161616] px-4 py-2.5 text-[15px] leading-relaxed text-[#F4F4F5]">
                            {msg.content}
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div key={msg.id} className="flex flex-col gap-3">
                        <div
                          className={`text-[15px] leading-7 ${
                            msg.error ? 'rounded-xl border border-rose-500/35 bg-rose-500/10 p-3.5 text-rose-200' : 'text-[#E4E4E7]'
                          }`}
                        >
                          {msg.content ? (
                            <div className="prose prose-invert max-w-none prose-p:my-2 prose-ul:my-2 prose-li:my-1 prose-strong:text-[#F4F4F5] prose-code:text-[#10B981]">
                              <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>
                                {msg.content}
                              </ReactMarkdown>
                            </div>
                          ) : (
                            <span className="inline-flex items-center gap-2 text-xs text-[#A1A1AA]">
                              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#10B981]" />
                              <span>Thinking…</span>
                            </span>
                          )}
                        </div>

                        {/* Subtle Actions Row */}
                        {msg.content && !msg.error && !(isLastAssistant && isStreaming) && (
                          <div className="flex flex-wrap items-center gap-1">
                            <button
                              type="button"
                              onClick={() => void handleCopy(msg.content, msg.id)}
                              className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-[#A1A1AA] transition-colors duration-150 hover:bg-[#171717] hover:text-[#F4F4F5]"
                            >
                              {copiedId === msg.id ? (
                                <Check className="h-3.5 w-3.5 text-[#10B981]" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                              <span>{copiedId === msg.id ? 'Copied' : 'Copy'}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => void handleSpeakToggle(msg)}
                              className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-[#A1A1AA] transition-colors duration-150 hover:bg-[#171717] hover:text-[#F4F4F5]"
                            >
                              {speakingMsgId === msg.id ? (
                                <VolumeX className="h-3.5 w-3.5 text-[#10B981]" />
                              ) : (
                                <Volume2 className="h-3.5 w-3.5" />
                              )}
                              <span>{speakingMsgId === msg.id ? 'Stop' : 'Speak'}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleSaveMessageNote(msg)}
                              className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-[#A1A1AA] transition-colors duration-150 hover:bg-[#171717] hover:text-[#F4F4F5]"
                            >
                              {savedMsgId === msg.id ? (
                                <Check className="h-3.5 w-3.5 text-[#10B981]" />
                              ) : (
                                <Bookmark className="h-3.5 w-3.5" />
                              )}
                              <span>{savedMsgId === msg.id ? 'Saved' : 'Save'}</span>
                            </button>

                            {msg.board && (
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveBoard(msg.board!);
                                  setBoardOpen(true);
                                }}
                                className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-[#10B981] transition-colors duration-150 hover:bg-[#059669]/15"
                              >
                                <Layers className="h-3.5 w-3.5" />
                                <span>Open Board</span>
                              </button>
                            )}
                          </div>
                        )}

                        {/* 3 Sticky Dive Deeper Follow-up Buttons */}
                        {showFollowUps && !msg.error && (
                          <div className="flex flex-wrap gap-2 pt-0.5">
                            {followUps.map((chip) => (
                              <button
                                key={`${msg.id}_${chip}`}
                                type="button"
                                onClick={() => handleFollowUpClick(chip, msg)}
                                className="rounded-lg border border-[#222222] bg-[#121212] px-3 py-1.5 text-xs font-medium text-[#D4D4D8] transition-colors duration-150 hover:border-[#059669]/60 hover:bg-[#161616] hover:text-[#F4F4F5]"
                              >
                                {chip}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                  <div ref={messagesEndRef} />
                </div>
              )}
            </div>

            {/* Floating Bottom Command Bar */}
            <div className="shrink-0 bg-[#0A0A0A] px-3 pb-[max(12px,env(safe-area-inset-bottom))] pt-2 sm:px-6">
              <div className="mx-auto w-full max-w-[740px]">
                {composerNotice && (
                  <p className="mb-2 text-center text-xs text-[#10B981]">{composerNotice}</p>
                )}

                <div className="rounded-2xl border border-[#222222] bg-[#121212] p-2 transition-colors duration-150 focus-within:border-[#059669]/70">
                  {/* Pending Attachments & YouTube Link Preview */}
                  {(attachments.length > 0 || detectedYouTubeUrl) && (
                    <div className="mb-2 flex flex-wrap gap-1.5 px-1.5">
                      {detectedYouTubeUrl && (
                        <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#222222] bg-[#0A0A0A] px-2.5 py-1 text-xs text-[#A1A1AA]">
                          <Youtube className="h-3.5 w-3.5 text-rose-400" />
                          <span>YouTube link detected</span>
                        </span>
                      )}
                      {attachments.map((att, idx) => (
                        <span
                          key={`${att.name}_${idx}`}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#222222] bg-[#0A0A0A] px-2 py-1 text-xs text-[#E4E4E7]"
                        >
                          {att.previewUrl ? (
                            <img
                              src={att.previewUrl}
                              alt={att.name}
                              className="h-5 w-5 rounded object-cover"
                            />
                          ) : (
                            <FileText className="h-3.5 w-3.5 text-[#10B981]" />
                          )}
                          <span className="max-w-[140px] truncate">{att.name}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setAttachments((prev) => prev.filter((_, i) => i !== idx))
                            }
                            aria-label={`Remove ${att.name}`}
                            className="text-[#71717A] hover:text-[#F4F4F5]"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="flex items-end gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      aria-label="Attach image or PDF"
                      title="Upload image or PDF"
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[#A1A1AA] transition-colors duration-150 hover:bg-[#1C1C1C] hover:text-[#F4F4F5]"
                    >
                      <Paperclip className="h-4 w-4" />
                    </button>

                    <textarea
                      ref={textareaRef}
                      rows={1}
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          void handleSendMessage();
                        }
                      }}
                      placeholder={
                        isListening
                          ? 'Listening… speak in Hinglish, Hindi, or English'
                          : mode === 'daily'
                            ? 'Write, summarize, plan, or paste a YouTube link…'
                            : 'Ask anything, paste a YouTube link, or upload a doubt…'
                      }
                      className="max-h-36 min-h-[36px] flex-1 resize-none bg-transparent py-1.5 text-sm leading-relaxed text-[#F4F4F5] placeholder-[#71717A] outline-none"
                    />

                    <button
                      type="button"
                      onClick={handleVoiceToggle}
                      aria-label={isListening ? 'Stop voice input' : 'Start voice input'}
                      title={isListening ? 'Stop listening' : 'Voice input'}
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors duration-150 ${
                        isListening
                          ? 'bg-rose-500/20 text-rose-300'
                          : 'text-[#A1A1AA] hover:bg-[#1C1C1C] hover:text-[#F4F4F5]'
                      }`}
                    >
                      {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                    </button>

                    {isStreaming ? (
                      <button
                        type="button"
                        onClick={stopStreaming}
                        aria-label="Stop generating"
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#222222] text-[#F4F4F5] transition-colors duration-150 hover:bg-[#303030]"
                      >
                        <Square className="h-3.5 w-3.5 fill-current" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleSendMessage()}
                        disabled={!input.trim() && attachments.length === 0}
                        aria-label="Send message"
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#059669] text-white transition-colors duration-150 hover:bg-[#10B981] disabled:cursor-not-allowed disabled:bg-[#1E1E1E] disabled:text-[#52525B]"
                      >
                        <ArrowUp className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </main>

          {/* Dynamic Split-Screen Interactive Board (Desktop Right Panel) */}
          {boardOpen && (
            <>
              <aside className="hidden w-[42%] max-w-[520px] min-w-[330px] shrink-0 border-l border-[#222222] bg-[#0D0D0D] lg:block">
                <Suspense
                  fallback={
                    <div className="flex h-full items-center justify-center text-xs text-[#A1A1AA]">
                      <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#10B981]" />
                      Loading Board…
                    </div>
                  }
                >
                  <SkydiveBoardPanel
                    board={activeBoard}
                    onClose={() => setBoardOpen(false)}
                    onSaveBoardToNotes={handleSaveBoardToNotes}
                    onAskBoardFollowUp={(prompt) => {
                      void handleSendMessage(prompt, { forceBoard: true });
                    }}
                  />
                </Suspense>
              </aside>

              {/* Mobile Bottom-Sheet Drawer */}
              <div className="fixed inset-0 z-50 flex flex-col justify-end bg-black/65 lg:hidden">
                <div className="h-[80dvh] w-full overflow-hidden rounded-t-2xl border-t border-[#222222] bg-[#0D0D0D] shadow-2xl">
                  <div className="flex justify-center pt-2 pb-1">
                    <span className="h-1 w-10 rounded-full bg-[#303030]" />
                  </div>
                  <div className="h-[calc(100%-16px)]">
                    <Suspense
                      fallback={
                        <div className="flex h-full items-center justify-center text-xs text-[#A1A1AA]">
                          <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#10B981]" />
                          Loading Board…
                        </div>
                      }
                    >
                      <SkydiveBoardPanel
                        board={activeBoard}
                        onClose={() => setBoardOpen(false)}
                        onSaveBoardToNotes={handleSaveBoardToNotes}
                        onAskBoardFollowUp={(prompt) => {
                          void handleSendMessage(prompt, { forceBoard: true });
                        }}
                      />
                    </Suspense>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Command Palette (Ctrl+K / Cmd+K) */}
      <CommandPalette
        open={paletteOpen}
        threads={threads}
        savedNotes={savedNotes}
        onClose={() => setPaletteOpen(false)}
        onNewDive={handleNewDive}
        onChangeMode={setMode}
        onToggleBoard={() => setBoardOpen((v) => !v)}
        onTriggerPhoto={() => fileInputRef.current?.click()}
        onTriggerVoice={handleVoiceToggle}
        onOpenPrefs={() => setPrefsOpen(true)}
        onSelectThread={handleSelectThread}
        onSelectNote={(note) => {
          setActiveNotePreview(note);
          if (note.board) {
            setActiveBoard(note.board);
            setBoardOpen(true);
          }
        }}
      />

      {/* Preferences & Human Voice Modal */}
      <SkydivePrefsModal
        open={prefsOpen}
        prefs={prefs}
        onClose={() => setPrefsOpen(false)}
        onUpdatePrefs={handleUpdatePrefs}
        onClearAll={handleClearAll}
      />
    </div>
  );
}
