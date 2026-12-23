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
  ArrowUp,
  Atom,
  BookOpen,
  Calculator,
  Check,
  Copy,
  FileText,
  Layers,
  Loader2,
  Menu,
  Mic,
  MicOff,
  Monitor,
  Moon,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Search,
  Settings,
  Square,
  Sun,
  Trash2,
  Volume2,
  WifiOff,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { streamConanChatReply } from '../../lib/conanChatClient';
import {
  clearClassroomSessions,
  createSessionId,
  deriveSessionTitle,
  loadClassroomPrefs,
  loadClassroomSessions,
  saveClassroomPrefs,
  saveClassroomSessions,
} from '../../lib/classroom/sessionStore';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import {
  createSyncPlaybackController,
  type SyncPlaybackController,
  type SyncResumeSnapshot,
} from '../../lib/classroom/syncPlaybackEngine';
import { createVadMonitor, type VadMonitor } from '../../lib/classroom/vadMonitor';
import {
  LessonHistoryManager,
  type SavedNeuroLessonRecord,
} from '../../lib/engines/LessonHistoryManager';
import { NeuroLessonPlanner } from '../../lib/engines/NeuroLessonPlanner';
import { TimelineSynchronizationEngine } from '../../lib/engines/TimelineSynchronizationEngine';
import { VoiceEngine, type SttEngine } from '../../lib/engines/VoiceEngine';
import { VoicePresetPicker } from '../neuro-pwa/VoicePresetPicker';
import {
  GeminiLiveOrbCanvas,
  GeminiVoiceOverlay,
  type GeminiVoiceState,
} from './GeminiVoiceOverlay';
import { resolveVoicePreset } from '../../lib/neuro/voicePresets';
import { PresentationStageModal } from './PresentationStageModal';
import type { DocumentSelectionPayload } from './SmartDocumentPanel';
import type {
  ClassroomLanguage,
  ClassroomLesson,
  ClassroomMessage,
  ClassroomMode,
  ClassroomPrefs,
  ClassroomSession,
} from '../../lib/classroom/types';
import type { PublicPageView } from '../../lib/seo';

const InteractiveTeachingBoard = lazy(() => import('./InteractiveTeachingBoard'));
const SmartDocumentPanel = lazy(() =>
  import('./SmartDocumentPanel').then((m) => ({ default: m.SmartDocumentPanel })),
);
const LiveDesktopStudio = lazy(() =>
  import('../multimodal/LiveDesktopStudio').then((m) => ({ default: m.LiveDesktopStudio })),
);

interface ConanNeuroClassroomProps {
  authUser: User | null;
  onNavigatePage: (view: PublicPageView) => void;
  onOpenChat?: () => void;
}

const LEARNING_MODES: Array<{
  id: ClassroomMode;
  label: string;
  icon: typeof BookOpen;
}> = [
  { id: 'explain', label: 'Explain', icon: BookOpen },
  { id: 'board', label: 'Board', icon: Layers },
  { id: 'voice', label: 'Voice Tutor', icon: Mic },
  { id: 'live', label: 'Live Screen', icon: Monitor },
  { id: 'document', label: 'Document', icon: FileText },
  { id: 'math', label: 'Math', icon: Calculator },
  { id: 'science', label: 'Science', icon: Atom },
];

const LANG_OPTIONS: Array<{ id: ClassroomLanguage; label: string }> = [
  { id: 'hinglish', label: 'Hinglish' },
  { id: 'en-IN', label: 'English' },
  { id: 'hi-IN', label: 'हिन्दी' },
];

const SPEED_OPTIONS = [0.85, 1, 1.15, 1.3];

const CLASSES = ['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10', 'Class 11', 'Class 12', 'College'];

export function ConanNeuroClassroom({
  authUser,
  onNavigatePage,
  onOpenChat,
}: ConanNeuroClassroomProps) {
  const [prefs, setPrefs] = useState<ClassroomPrefs>(() => loadClassroomPrefs());
  const [sessions, setSessions] = useState<ClassroomSession[]>(() => loadClassroomSessions());
  const [savedLessons, setSavedLessons] = useState<SavedNeuroLessonRecord[]>([]);
  const [historyQuery, setHistoryQuery] = useState('');
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [mode, setMode] = useState<ClassroomMode>('explain');
  const [rightPanel, setRightPanel] = useState<'none' | 'board' | 'document'>('none');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  const isOnline = useOnlineStatus();

  // Voice & playback state
  const [isListening, setIsListening] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [isVadSpeaking, setIsVadSpeaking] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [isPlayingSync, setIsPlayingSync] = useState(false);
  const [hasStartedPlayback, setHasStartedPlayback] = useState(false);
  const [activeStepIndex, setActiveStepIndex] = useState(0);
  const [spokenProgress, setSpokenProgress] = useState(0);
  const [engineLabel, setEngineLabel] = useState('');
  const [resumeSnapshot, setResumeSnapshot] = useState<SyncResumeSnapshot | null>(null);
  const [voiceOverlayOpen, setVoiceOverlayOpen] = useState(false);
  const [presentationOpen, setPresentationOpen] = useState(false);

  // Chat composer state
  const [input, setInput] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const sttRef = useRef<SttEngine | null>(null);
  const vadRef = useRef<VadMonitor | null>(null);
  const syncRef = useRef<SyncPlaybackController | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const voiceOverlayOpenRef = useRef(false);

  useEffect(() => {
    voiceOverlayOpenRef.current = voiceOverlayOpen;
  }, [voiceOverlayOpen]);

  // Apply Tailwind v4 class-based dark theme cleanly on root wrapper + html while mounted
  useEffect(() => {
    const html = document.documentElement;
    const prevHadDark = html.classList.contains('dark');
    if (prefs.theme === 'dark') html.classList.add('dark');
    else html.classList.remove('dark');
    return () => {
      if (prevHadDark) html.classList.add('dark');
      else html.classList.remove('dark');
    };
  }, [prefs.theme]);

  useEffect(() => {
    saveClassroomPrefs(prefs);
  }, [prefs]);

  useEffect(() => {
    saveClassroomSessions(sessions);
  }, [sessions]);

  useEffect(() => {
    sttRef.current = VoiceEngine.createStt();
    vadRef.current = createVadMonitor();
    syncRef.current = createSyncPlaybackController();
    return () => {
      sttRef.current?.abort();
      vadRef.current?.stop();
      syncRef.current?.interrupt();
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    let active = true;
    void LessonHistoryManager.listLessons(authUser?.uid || null).then((list) => {
      if (active) setSavedLessons(list);
    });
    return () => {
      active = false;
    };
  }, [authUser?.uid]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 132)}px`;
  }, [input]);

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeSessionId) || null,
    [activeSessionId, sessions],
  );
  const activeLesson = activeSession?.lesson || null;
  const lessonValidation = useMemo(
    () => (activeLesson ? TimelineSynchronizationEngine.validateLesson(activeLesson) : null),
    [activeLesson],
  );
  const timelineMap = useMemo(
    () =>
      lessonValidation?.lesson
        ? TimelineSynchronizationEngine.buildMap(lessonValidation.lesson, prefs.voiceSpeed || 1)
        : null,
    [lessonValidation?.lesson, prefs.voiceSpeed],
  );
  const filteredSavedLessons = useMemo(
    () => LessonHistoryManager.searchLessons(savedLessons, historyQuery),
    [historyQuery, savedLessons],
  );
  const featuredSession = sessions[0] || null;

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [activeSession?.messages.length, isStreaming]);

  const flashNotice = useCallback((msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice((c) => (c === msg ? null : c)), 2800);
  }, []);

  const updatePrefs = useCallback((patch: Partial<ClassroomPrefs>) => {
    if (typeof patch.voiceSpeed === 'number') {
      syncRef.current?.setPlaybackRate(patch.voiceSpeed);
    }
    setPrefs((prev) => ({ ...prev, ...patch }));
  }, []);

  const stopVad = useCallback(() => {
    vadRef.current?.stop();
    setMicLevel(0);
    setIsVadSpeaking(false);
  }, []);

  const persistLessonNow = useCallback(
    (
      lesson: ClassroomLesson,
      resume: { stepIndex: number; progressRatio: number; globalTimeSec: number },
      completed = false,
    ) => {
      void LessonHistoryManager.saveLesson(authUser?.uid || null, lesson, resume, completed).then(
        (saved) => {
          setSavedLessons((prev) => [saved, ...prev.filter((item) => item.id !== saved.id)]);
        },
      );
    },
    [authUser?.uid],
  );

  const scheduleResumePersist = useCallback(
    (lesson: ClassroomLesson, stepIndex: number, progressRatio: number, completed = false) => {
      const map = TimelineSynchronizationEngine.buildMap(lesson, prefs.voiceSpeed || 1);
      const globalTimeSec = TimelineSynchronizationEngine.sceneToGlobalSec(
        map,
        stepIndex,
        progressRatio,
      );
      LessonHistoryManager.scheduleResumeUpdate(
        authUser?.uid || null,
        lesson,
        { stepIndex, progressRatio, globalTimeSec },
        completed,
      );
      setSavedLessons((prev) =>
        prev.map((item) =>
          item.id === lesson.id
            ? {
                ...item,
                resumeStepIndex: stepIndex,
                resumeProgressRatio: progressRatio,
                resumeGlobalSec: globalTimeSec,
                completed: completed || item.completed,
                updatedAtIso: new Date().toISOString(),
              }
            : item,
        ),
      );
    },
    [authUser?.uid, prefs.voiceSpeed],
  );

  const interruptVoice = useCallback(
    (preserveResume = true) => {
      const snap = syncRef.current?.interrupt() || null;
      setIsPlayingSync(false);
      if (preserveResume && snap && activeLesson) {
        setResumeSnapshot(snap);
        scheduleResumePersist(activeLesson, snap.stepIndex, snap.progressRatio ?? 0, false);
      } else if (!preserveResume) {
        syncRef.current?.clearResume();
        setResumeSnapshot(null);
      }
    },
    [activeLesson, scheduleResumePersist],
  );

  const startSyncPlayback = useCallback(
    (lesson: ClassroomLesson, startIndex = 0, startProgressRatio = 0) => {
      if (!syncRef.current) return;
      const checked = TimelineSynchronizationEngine.validateLesson(lesson);
      if (!checked.ok) {
        const firstErr = checked.issues.find((i) => i.severity === 'error')?.message;
        flashNotice(firstErr || 'Lesson paused: missing required visual scene assets.');
        setIsPlayingSync(false);
        return;
      }
      if (!checked.lesson.steps.length) return;

      const safeStart = Math.max(0, Math.min(checked.lesson.steps.length - 1, startIndex));
      const safeRatio = Math.max(0, Math.min(0.98, startProgressRatio));
      sttRef.current?.abort();
      stopVad();
      setIsListening(false);
      setResumeSnapshot(null);
      setRightPanel('board');
      setHasStartedPlayback(true);
      setActiveStepIndex(safeStart);
      setSpokenProgress(safeRatio);

      syncRef.current.playFrom(
        checked.lesson.steps,
        safeStart,
        {
          language: prefs.language,
          presetId: prefs.voicePresetId,
          preferNeural: prefs.useNeuralVoice,
          playbackRate: prefs.voiceSpeed || 1,
          startProgressRatio: safeRatio,
        },
        {
          onStepChange: (idx, _step, prog) => {
            setActiveStepIndex(idx);
            setSpokenProgress(prog);
          },
          onEngineLabel: setEngineLabel,
          onStateChange: setIsPlayingSync,
          onComplete: () => {
            setSpokenProgress(1);
            setResumeSnapshot(null);
            const lastIdx = Math.max(0, checked.lesson.steps.length - 1);
            scheduleResumePersist(checked.lesson, lastIdx, 1, true);
          },
        },
      );
    },
    [
      flashNotice,
      prefs.language,
      prefs.useNeuralVoice,
      prefs.voicePresetId,
      prefs.voiceSpeed,
      scheduleResumePersist,
      stopVad,
    ],
  );

  const handlePlayToggle = useCallback(() => {
    if (!activeLesson) return;
    if (isPlayingSync) {
      interruptVoice(true);
      return;
    }
    const nextIdx =
      hasStartedPlayback && activeStepIndex < activeLesson.steps.length
        ? activeStepIndex
        : 0;
    const nextRatio =
      hasStartedPlayback && spokenProgress > 0 && spokenProgress < 0.98
        ? spokenProgress
        : 0;
    startSyncPlayback(activeLesson, nextIdx, nextRatio);
  }, [
    activeLesson,
    activeStepIndex,
    hasStartedPlayback,
    interruptVoice,
    isPlayingSync,
    spokenProgress,
    startSyncPlayback,
  ]);

  const handleSeekTo = useCallback(
    (stepIndex: number, progressRatio: number) => {
      if (!activeLesson) return;
      const safeIdx = Math.max(0, Math.min(activeLesson.steps.length - 1, stepIndex));
      const safeRatio = Math.max(0, Math.min(0.98, progressRatio));
      setHasStartedPlayback(true);
      setActiveStepIndex(safeIdx);
      setSpokenProgress(safeRatio);
      const step = activeLesson.steps[safeIdx];
      if (isPlayingSync) {
        startSyncPlayback(activeLesson, safeIdx, safeRatio);
      } else if (step) {
        setResumeSnapshot({ stepIndex: safeIdx, heading: step.heading, progressRatio: safeRatio });
        scheduleResumePersist(activeLesson, safeIdx, safeRatio, false);
      }
    },
    [activeLesson, isPlayingSync, scheduleResumePersist, startSyncPlayback],
  );

  const handleRewind10s = useCallback(() => {
    if (!activeLesson || !timelineMap) return;
    const cursor = TimelineSynchronizationEngine.offsetCursor(
      timelineMap,
      activeStepIndex,
      hasStartedPlayback ? spokenProgress : 0,
      -10,
    );
    handleSeekTo(cursor.stepIndex, cursor.progressRatio);
  }, [activeLesson, activeStepIndex, handleSeekTo, hasStartedPlayback, spokenProgress, timelineMap]);

  const handleForward10s = useCallback(() => {
    if (!activeLesson || !timelineMap) return;
    const cursor = TimelineSynchronizationEngine.offsetCursor(
      timelineMap,
      activeStepIndex,
      hasStartedPlayback ? spokenProgress : 0,
      10,
    );
    handleSeekTo(cursor.stepIndex, cursor.progressRatio);
  }, [activeLesson, activeStepIndex, handleSeekTo, hasStartedPlayback, spokenProgress, timelineMap]);

  const handleReplayScene = useCallback(() => {
    if (!activeLesson) return;
    startSyncPlayback(activeLesson, activeStepIndex, 0);
  }, [activeLesson, activeStepIndex, startSyncPlayback]);

  const handleResetBoard = useCallback(() => {
    interruptVoice(false);
    setHasStartedPlayback(false);
    setActiveStepIndex(0);
    setSpokenProgress(0);
  }, [interruptVoice]);

  const handleStepSelect = useCallback(
    (idx: number) => {
      handleSeekTo(idx, 0);
    },
    [handleSeekTo],
  );

  const stopStreaming = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsStreaming(false);
  }, []);

  const sendMessage = useCallback(
    async (
      rawText: string,
      opts?: {
        modeOverride?: ClassroomMode;
        forceLesson?: boolean;
        documentContext?: string;
        imageAttachment?: { base64: string; mimeType: string; name: string };
        selectionPreview?: string;
      },
    ) => {
      const promptText = rawText.trim();
      if (!promptText) return;

      interruptVoice();
      stopStreaming();

      const runMode = opts?.modeOverride || mode;
      const now = new Date().toISOString();
      let sid = activeSessionId;
      let history: ClassroomMessage[] = [];

      if (!sid || !sessions.some((s) => s.id === sid)) {
        sid = createSessionId();
        const created: ClassroomSession = {
          id: sid,
          title: deriveSessionTitle(promptText),
          mode: runMode,
          createdAt: now,
          updatedAt: now,
          messages: [],
          lesson: null,
        };
        setSessions((prev) => [created, ...prev]);
        setActiveSessionId(sid);
      } else {
        history = sessions.find((s) => s.id === sid)?.messages || [];
      }

      const userMsg: ClassroomMessage = {
        id: `u_${Date.now().toString(36)}`,
        role: 'user',
        content: promptText,
        mode: runMode,
        createdAt: now,
        selectionPreview: opts?.selectionPreview,
      };
      const assistantId = `a_${(Date.now() + 1).toString(36)}`;
      const assistantMsg: ClassroomMessage = {
        id: assistantId,
        role: 'assistant',
        content: '',
        mode: runMode,
        createdAt: now,
      };

      const targetId = sid;
      setSessions((prev) =>
        prev.map((s) =>
          s.id === targetId
            ? {
                ...s,
                mode: runMode,
                title: s.messages.length === 0 ? deriveSessionTitle(promptText) : s.title,
                updatedAt: now,
                messages: [...s.messages, userMsg, assistantMsg],
              }
            : s,
        ),
      );
      setInput('');
      setInterimTranscript('');

      const controller = new AbortController();
      abortRef.current = controller;
      setIsStreaming(true);

      const apiAttachment =
        authUser && opts?.imageAttachment
          ? {
              kind: 'image' as const,
              name: opts.imageAttachment.name,
              mimeType: opts.imageAttachment.mimeType,
              data: opts.imageAttachment.base64,
            }
          : null;

      if (!authUser && opts?.imageAttachment && !opts?.documentContext) {
        flashNotice('Sign in on CONAN AI to run image vision on cropped photos.');
      }

      try {
        const systemPrompt = NeuroLessonPlanner.buildPrompt({
          userText: promptText,
          mode: runMode,
          language: prefs.language,
          selectedClass: prefs.selectedClass,
          educationBoard: prefs.educationBoard,
          forceLesson: opts?.forceLesson,
          documentContext: opts?.documentContext,
        });

        const result = await streamConanChatReply({
          messages: [
            ...history.slice(-6).map((m) => ({ role: m.role, content: m.content.slice(0, 900) })),
            { role: 'user', content: systemPrompt },
          ],
          selectedClass: prefs.selectedClass,
          board: prefs.educationBoard,
          model: 'gemini-3.1-flash-lite',
          isGuest: !authUser,
          attachment: apiAttachment,
          signal: controller.signal,
          onDelta: (_delta, accumulated) => {
            if (controller.signal.aborted) return;
            const visible = NeuroLessonPlanner.stripFence(accumulated);
            setSessions((prev) =>
              prev.map((s) =>
                s.id === targetId
                  ? {
                      ...s,
                      messages: s.messages.map((m) =>
                        m.id === assistantId ? { ...m, content: visible } : m,
                      ),
                    }
                  : s,
              ),
            );
          },
        });

        if (controller.signal.aborted) return;
        const fullRaw = result.text || '';
        const planned = NeuroLessonPlanner.parseAndValidate(fullRaw, runMode);
        const visibleText =
          planned.visibleText || 'I could not complete that explanation. Please retry.';
        const lesson = planned.lesson;
        const followUps = planned.followUps;

        setSessions((prev) =>
          prev.map((s) =>
            s.id === targetId
              ? {
                  ...s,
                  updatedAt: new Date().toISOString(),
                  lesson: lesson || s.lesson,
                  messages: s.messages.map((m) =>
                    m.id === assistantId
                      ? { ...m, content: visibleText, followUps, lessonId: lesson?.id }
                      : m,
                  ),
                }
              : s,
          ),
        );

        if (lesson) {
          setActiveStepIndex(0);
          setSpokenProgress(0);
          setHasStartedPlayback(false);
          setRightPanel('board');
          persistLessonNow(lesson, { stepIndex: 0, progressRatio: 0, globalTimeSec: 0 }, false);
          if (prefs.autoPlaySyncedVoice || runMode === 'voice') {
            startSyncPlayback(lesson, 0, 0);
          }
        } else if (runMode === 'voice') {
          // Speak short voice tutor reply immediately
          const quickStep = {
            id: 'voice_reply',
            heading: 'Voice Tutor',
            spokenText: visibleText,
            elementIds: [],
          };
          syncRef.current?.playFrom(
            [quickStep],
            0,
            {
              language: prefs.language,
              presetId: prefs.voicePresetId,
              preferNeural: prefs.useNeuralVoice,
              playbackRate: prefs.voiceSpeed || 1,
            },
            {
              onStepChange: () => undefined,
              onEngineLabel: setEngineLabel,
              onStateChange: setIsPlayingSync,
              onComplete: () => undefined,
            },
          );
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        const msg = err instanceof Error ? err.message : 'Connection error. Please try again.';
        setSessions((prev) =>
          prev.map((s) =>
            s.id === targetId
              ? {
                  ...s,
                  messages: s.messages.map((m) =>
                    m.id === assistantId ? { ...m, content: msg, error: true } : m,
                  ),
                }
              : s,
          ),
        );
      } finally {
        if (abortRef.current === controller) abortRef.current = null;
        setIsStreaming(false);
      }
    },
    [
      activeSessionId,
      authUser,
      flashNotice,
      interruptVoice,
      mode,
      persistLessonNow,
      prefs.autoPlaySyncedVoice,
      prefs.educationBoard,
      prefs.language,
      prefs.selectedClass,
      prefs.useNeuralVoice,
      prefs.voicePresetId,
      prefs.voiceSpeed,
      sessions,
      startSyncPlayback,
      stopStreaming,
    ],
  );

  // Voice Activation with Gemini Live Overlay, Barge-In Interrupt, VAD & Auto Language Detection
  const handleMicToggle = useCallback(() => {
    const engine = sttRef.current;
    if (!engine || !engine.supported) {
      flashNotice('Live speech recognition works best in Chrome, Edge, or Android Chrome.');
      return;
    }

    // Open the Gemini-style live voice animation interface whenever mic is chosen
    setVoiceOverlayOpen(true);

    // Barge-in: speaking/tapping mic immediately interrupts AI speech
    if (isPlayingSync) {
      interruptVoice(true);
    }

    if (isListening) {
      engine.stop();
      stopVad();
      setIsListening(false);
      return;
    }

    setInterimTranscript('');
    setIsListening(true);
    void vadRef.current?.start((level, speaking) => {
      setMicLevel(level);
      setIsVadSpeaking(speaking);
    });

    engine.start(prefs.language, {
      onInterim: (text) => {
        setInterimTranscript(text);
        setInput(text);
      },
      onFinal: (text) => {
        setInterimTranscript('');
        const cleaned = text.trim();
        if (cleaned) {
          const detected = VoiceEngine.detectLanguage(cleaned, prefs.language);
          if (detected !== prefs.language) {
            updatePrefs({ language: detected });
          }
          setInput(cleaned);
          // Auto-send immediately when speaking inside Gemini Voice Overlay or Voice Tutor mode
          if (mode === 'voice' || voiceOverlayOpenRef.current) {
            void sendMessage(cleaned, { modeOverride: 'voice' });
          }
        }
      },
      onError: (msg) => {
        flashNotice(msg);
        stopVad();
        setIsListening(false);
        setInterimTranscript('');
      },
      onEnd: () => {
        stopVad();
        setIsListening(false);
      },
    });
  }, [
    flashNotice,
    interruptVoice,
    isListening,
    isPlayingSync,
    mode,
    prefs.language,
    sendMessage,
    stopVad,
    updatePrefs,
  ]);

  const handleCloseVoiceOverlay = useCallback(() => {
    if (isListening) {
      sttRef.current?.abort();
      stopVad();
      setIsListening(false);
      setInterimTranscript('');
    }
    setVoiceOverlayOpen(false);
  }, [isListening, stopVad]);

  const voiceOrbState: GeminiVoiceState = isListening
    ? 'listening'
    : isStreaming
      ? 'thinking'
      : isPlayingSync
        ? 'speaking'
        : 'idle';

  const voiceCaption = useMemo(() => {
    if (isListening) return interimTranscript || (isVadSpeaking ? 'Hearing your voice…' : '');
    if (isStreaming) {
      const msgs = activeSession?.messages || [];
      const lastAssistant = [...msgs].reverse().find((m) => m.role === 'assistant');
      return lastAssistant?.content ? lastAssistant.content.slice(0, 140) : '';
    }
    if (isPlayingSync) {
      if (activeLesson?.steps[activeStepIndex]?.spokenText) {
        return activeLesson.steps[activeStepIndex].spokenText.slice(0, 150);
      }
      const msgs = activeSession?.messages || [];
      const lastAssistant = [...msgs].reverse().find((m) => m.role === 'assistant');
      return lastAssistant?.content ? lastAssistant.content.slice(0, 150) : '';
    }
    return '';
  }, [activeLesson, activeSession?.messages, activeStepIndex, interimTranscript, isListening, isPlayingSync, isStreaming, isVadSpeaking]);

  const handleModeChange = useCallback(
    (nextMode: ClassroomMode) => {
      setMode(nextMode);
      if (nextMode === 'live') {
        setRightPanel('none');
      } else if (nextMode === 'document') {
        setRightPanel('document');
      } else if (nextMode === 'board' || nextMode === 'science' || nextMode === 'math') {
        setRightPanel('board');
      }
    },
    [],
  );

  const handleDocumentExplain = useCallback(
    (payload: DocumentSelectionPayload) => {
      const heading = payload.pageNumber
        ? `Explain this selected section from ${payload.fileName} (page ${payload.pageNumber})`
        : `Explain this selected section from ${payload.fileName}`;
      void sendMessage(heading, {
        modeOverride: 'document',
        forceLesson: true,
        documentContext: [
          payload.selectedText,
          payload.surroundingContext ? `Surrounding context: ${payload.surroundingContext}` : '',
        ]
          .filter(Boolean)
          .join('\n\n'),
        imageAttachment: payload.imageBase64
          ? {
              base64: payload.imageBase64,
              mimeType: payload.imageMimeType || 'image/jpeg',
              name: payload.fileName,
            }
          : undefined,
        selectionPreview: payload.imageDataUrl,
      });
    },
    [sendMessage],
  );

  const handleUpdateLesson = useCallback(
    (nextLesson: ClassroomLesson) => {
      if (!activeSessionId) return;
      setSessions((prev) =>
        prev.map((s) =>
          s.id === activeSessionId ? { ...s, lesson: nextLesson, updatedAt: new Date().toISOString() } : s,
        ),
      );
    },
    [activeSessionId],
  );

  const handleFollowUp = useCallback(
    (chip: string) => {
      if (chip === 'Play Sync Lesson' && activeLesson) {
        startSyncPlayback(activeLesson, 0);
        return;
      }
      if (chip === 'Draw on Board' || chip === 'Draw this on Board' || chip === 'Show Steps on Board') {
        void sendMessage('Present this explanation clearly on the Interactive Board with synchronized voice steps.', {
          forceLesson: true,
          modeOverride: 'board',
        });
        return;
      }
      void sendMessage(chip);
    },
    [activeLesson, sendMessage, startSyncPlayback],
  );

  const handleNewSession = () => {
    interruptVoice(false);
    stopStreaming();
    stopVad();
    setActiveSessionId(null);
    setHasStartedPlayback(false);
    setActiveStepIndex(0);
    setSpokenProgress(0);
    setRightPanel('none');
    setSidebarOpen(false);
  };

  const handleOpenSession = (session: ClassroomSession) => {
    interruptVoice(false);
    stopStreaming();
    stopVad();
    setActiveSessionId(session.id);
    setMode(session.mode);
    setHasStartedPlayback(false);
    setActiveStepIndex(0);
    setSpokenProgress(0);
    setRightPanel(session.lesson ? 'board' : 'none');
    setSidebarOpen(false);
  };

  const handleOpenSavedLesson = (record: SavedNeuroLessonRecord) => {
    interruptVoice(false);
    stopStreaming();
    stopVad();
    const existing = sessions.find((s) => s.lesson?.id === record.id);
    const sessionId = existing?.id || `hist_${record.id}`;
    if (!existing) {
      const synthetic: ClassroomSession = {
        id: sessionId,
        title: record.title,
        mode: record.mode,
        createdAt: record.createdAtIso,
        updatedAt: record.updatedAtIso,
        messages: [
          {
            id: `u_${record.id}`,
            role: 'user',
            content: record.title,
            mode: record.mode,
            createdAt: record.createdAtIso,
          },
          {
            id: `a_${record.id}`,
            role: 'assistant',
            content: record.subtitle || `Loaded saved presentation (${record.sceneCount} scenes). Press Play to resume synchronized narration.`,
            mode: record.mode,
            createdAt: record.updatedAtIso,
            lessonId: record.id,
          },
        ],
        lesson: record.lesson,
      };
      setSessions((prev) => [synthetic, ...prev.filter((s) => s.id !== sessionId)]);
    }
    const maxStep = Math.max(0, record.lesson.steps.length - 1);
    const resumeIdx = record.completed ? 0 : Math.max(0, Math.min(maxStep, record.resumeStepIndex));
    const resumeRatio = record.completed ? 0 : Math.max(0, Math.min(0.98, record.resumeProgressRatio));
    const step = record.lesson.steps[resumeIdx];

    setActiveSessionId(sessionId);
    setMode(record.mode);
    setHasStartedPlayback(resumeIdx > 0 || resumeRatio > 0);
    setActiveStepIndex(resumeIdx);
    setSpokenProgress(resumeRatio);
    setRightPanel('board');
    setSidebarOpen(false);
    if (!record.completed && step && (resumeIdx > 0 || resumeRatio > 0)) {
      setResumeSnapshot({ stepIndex: resumeIdx, heading: step.heading, progressRatio: resumeRatio });
    }
  };

  return (
    <div className={prefs.theme === 'dark' ? 'dark' : ''}>
      <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-zinc-50 text-zinc-900 transition-colors duration-200 dark:bg-[#09090B] dark:text-zinc-100">
        {/* Clean 3-Zone Top Bar */}
        <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-zinc-200 bg-white px-4 dark:border-zinc-800/90 dark:bg-[#09090B] sm:px-6">
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open sessions drawer"
              className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-100"
            >
              <Menu className="h-4.5 w-4.5" />
            </button>
            <button
              type="button"
              onClick={() => onNavigatePage('home')}
              className="text-sm font-semibold tracking-[0.14em] text-zinc-900 whitespace-nowrap dark:text-zinc-100"
            >
              CONAN NEURO
            </button>
          </div>

          {/* Center Learning Mode Tabs (Desktop) */}
          <nav
            aria-label="Learning modes"
            className="hidden items-center gap-1 md:flex"
          >
            {LEARNING_MODES.map(({ id, label }) => {
              const active = mode === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleModeChange(id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-emerald-600/12 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400'
                      : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-100'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </nav>

          {/* Right Action Controls */}
          <div className="flex shrink-0 items-center gap-1.5">
            {onOpenChat && (
              <button
                type="button"
                onClick={onOpenChat}
                className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs font-medium text-zinc-700 whitespace-nowrap hover:bg-zinc-100 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                title="Switch to CONAN AI General Chat"
              >
                <span className="hidden sm:inline">CONAN AI</span>
                <span className="sm:hidden">Chat</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => updatePrefs({ theme: prefs.theme === 'dark' ? 'light' : 'dark' })}
              aria-label="Toggle dark and light theme"
              className="rounded-lg p-2 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-100"
            >
              {prefs.theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label="Open classroom settings"
              className="rounded-lg p-2 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-100"
            >
              <Settings className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() =>
                setRightPanel((prev) => (prev === 'board' ? 'none' : 'board'))
              }
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                rightPanel === 'board'
                  ? 'border-emerald-500/50 bg-emerald-600 text-white'
                  : 'border-zinc-200 bg-white text-zinc-800 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800'
              }`}
            >
              Board
            </button>
          </div>
        </header>

        {/* Mobile Learning Mode Bar */}
        <div className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-zinc-200 bg-white px-3 py-1.5 md:hidden dark:border-zinc-800 dark:bg-[#09090B]">
          {LEARNING_MODES.map(({ id, label }) => {
            const active = mode === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleModeChange(id)}
                className={`shrink-0 rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                  active
                    ? 'bg-emerald-600/15 text-emerald-700 dark:text-emerald-400'
                    : 'text-zinc-500 dark:text-zinc-400'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        {/* Main Classroom Split View OR Real-Time Multimodal Live Desktop Studio */}
        {mode === 'live' ? (
          <div className="relative flex min-h-0 flex-1 overflow-hidden">
            <Suspense
              fallback={
                <div className="flex flex-1 items-center justify-center text-xs text-zinc-500">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin text-emerald-500" />
                  Loading Live Screen studio…
                </div>
              }
            >
              <LiveDesktopStudio
                authUser={authUser}
                language={prefs.language}
                voiceId={resolveVoicePreset(prefs.voicePresetId, false).liveVoiceId || 'en-in-assistant-10'}
                isDark={prefs.theme === 'dark'}
                onLanguageChange={(nextLang) => updatePrefs({ language: nextLang })}
              />
            </Suspense>
          </div>
        ) : (
        <div className="relative flex min-h-0 flex-1 overflow-hidden">
          {/* Primary Interaction Canvas */}
          <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
            <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-8">
              {mode === 'voice' && !activeSession ? (
                /* Central Voice-First Tutor Interface */
                <div className="mx-auto flex min-h-full max-w-xl flex-col items-center justify-center gap-6 py-8 text-center">
                  <div>
                    <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 sm:text-3xl dark:text-zinc-100">
                      Voice Tutor
                    </h1>
                    <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
                      Speak naturally in Hindi, English, or Hinglish. Interrupt me anytime while speaking.
                    </p>
                  </div>

                  {/* Gemini Live Fluid Animated Voice Orb */}
                  <button
                    type="button"
                    onClick={handleMicToggle}
                    aria-label={isListening ? 'Stop listening' : isPlayingSync ? 'Interrupt and speak' : 'Start speaking'}
                    className="group relative flex items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/70"
                  >
                    <GeminiLiveOrbCanvas
                      state={voiceOrbState}
                      audioLevel={micLevel}
                      isDark={prefs.theme === 'dark'}
                      size={240}
                      className="transition-transform duration-200 group-hover:scale-[1.04]"
                    />
                  </button>

                  <p className="min-h-[24px] max-w-md text-sm text-zinc-600 dark:text-zinc-300">
                    {isListening
                      ? interimTranscript || (isVadSpeaking ? 'Hearing voice…' : 'Listening live…')
                      : isPlayingSync
                        ? 'Speaking… tap orb to interrupt'
                        : 'Tap orb to launch live voice mode'}
                  </p>

                  {/* Language Selector */}
                  <div className="flex items-center gap-1 rounded-lg border border-zinc-200 bg-white p-1 dark:border-zinc-800 dark:bg-zinc-900">
                    {LANG_OPTIONS.map((l) => (
                      <button
                        key={l.id}
                        type="button"
                        onClick={() => updatePrefs({ language: l.id })}
                        className={`rounded-md px-3 py-1 text-xs font-medium ${
                          prefs.language === l.id
                            ? 'bg-emerald-600 text-white'
                            : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                        }`}
                      >
                        {l.label}
                      </button>
                    ))}
                  </div>
                </div>
              ) : !activeSession ? (
                /* Clean Spacious Empty Home Canvas */
                <div className="mx-auto flex min-h-full max-w-2xl flex-col justify-center gap-7 py-6">
                  <div>
                    <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                      {prefs.selectedClass} · {prefs.educationBoard} ·{' '}
                      {prefs.language === 'hi-IN' ? 'Hindi' : prefs.language === 'en-IN' ? 'English' : 'Hinglish'}
                    </p>
                    <h1 className="mt-2 text-3xl font-semibold tracking-tight text-zinc-900 sm:text-4xl dark:text-zinc-100 [text-wrap:balance]">
                      What would you like to understand today?
                    </h1>
                  </div>

                  {/* Pre-Seeded Synchronized Lesson Card */}
                  {featuredSession && (
                    <button
                      type="button"
                      onClick={() => {
                        handleOpenSession(featuredSession);
                        if (featuredSession.lesson) {
                          startSyncPlayback(featuredSession.lesson, 0);
                        }
                      }}
                      className="flex items-center justify-between gap-4 rounded-xl border border-zinc-200 bg-white p-4 text-left transition-colors hover:border-emerald-500/60 dark:border-zinc-800 dark:bg-zinc-900/70"
                    >
                      <div className="min-w-0">
                        <p className="text-xs text-emerald-600 dark:text-emerald-400">
                          Synchronized Voice &amp; Board Demo
                        </p>
                        <p className="mt-1 truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                          {featuredSession.title}
                        </p>
                        <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                          Diagram, rate graph, equation &amp; Hinglish voice sync
                        </p>
                      </div>
                      <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-white">
                        <Play className="h-4 w-4" />
                      </span>
                    </button>
                  )}

                  {/* Quick Mode Launchers */}
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => handleModeChange('live')}
                      className="flex items-center gap-2.5 rounded-xl border border-emerald-500/35 bg-emerald-500/6 px-4 py-3 text-left text-xs font-medium text-zinc-900 hover:border-emerald-500/70 dark:bg-emerald-500/10 dark:text-zinc-100"
                    >
                      <Monitor className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                      <span>Live Screen Vision &amp; Annotations</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setMode('voice');
                        handleMicToggle();
                      }}
                      className="flex items-center gap-2.5 rounded-xl border border-zinc-200 bg-white px-4 py-3 text-left text-xs font-medium text-zinc-800 hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-200 dark:hover:border-zinc-700"
                    >
                      <Mic className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                      <span>Ask by Voice</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setMode('document');
                        setRightPanel('document');
                      }}
                      className="flex items-center gap-2.5 rounded-xl border border-zinc-200 bg-white px-4 py-3 text-left text-xs font-medium text-zinc-800 hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-200 dark:hover:border-zinc-700"
                    >
                      <FileText className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                      <span>Upload PDF / Notes</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setMode('math');
                        void sendMessage(
                          'Explain solving quadratic equations with derivation, discriminant table, and 1 quick quiz question on the board.',
                          { modeOverride: 'math', forceLesson: true },
                        );
                      }}
                      className="flex items-center gap-2.5 rounded-xl border border-zinc-200 bg-white px-4 py-3 text-left text-xs font-medium text-zinc-800 hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-200 dark:hover:border-zinc-700"
                    >
                      <Calculator className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                      <span>Math Step Board</span>
                    </button>
                  </div>
                </div>
              ) : (
                /* Conversation Stream */
                <div className="mx-auto flex max-w-2xl flex-col gap-6 pb-4">
                  {activeSession.messages.map((msg, idx) => {
                    const isUser = msg.role === 'user';
                    const isLast = idx === activeSession.messages.length - 1;

                    if (isUser) {
                      return (
                        <div key={msg.id} className="flex flex-col items-end gap-2">
                          {msg.selectionPreview && (
                            <img
                              src={msg.selectionPreview}
                              alt="Selected document excerpt"
                              className="max-h-36 rounded-lg border border-zinc-200 object-contain dark:border-zinc-800"
                            />
                          )}
                          <div className="max-w-[85%] rounded-2xl border border-zinc-200 bg-white px-4 py-2.5 text-sm leading-relaxed text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100">
                            {msg.content}
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div key={msg.id} className="flex flex-col gap-3">
                        <div
                          className={`text-[15px] leading-7 ${
                            msg.error
                              ? 'rounded-xl border border-rose-500/35 bg-rose-500/10 p-3.5 text-rose-700 dark:text-rose-200'
                              : 'text-zinc-800 dark:text-zinc-200'
                          }`}
                        >
                          {msg.content ? (
                            <div className="prose prose-sm max-w-none dark:prose-invert prose-p:my-2 prose-li:my-1">
                              <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>
                                {msg.content}
                              </ReactMarkdown>
                            </div>
                          ) : (
                            <span className="inline-flex items-center gap-2 text-xs text-zinc-500">
                              <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-500" />
                              Preparing explanation…
                            </span>
                          )}
                        </div>

                        {msg.error && (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                const prevUser = [...activeSession.messages]
                                  .slice(0, idx)
                                  .reverse()
                                  .find((m) => m.role === 'user');
                                if (prevUser) {
                                  void sendMessage(prevUser.content, { modeOverride: prevUser.mode });
                                }
                              }}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 px-2.5 py-1 text-xs font-medium text-rose-600 hover:bg-rose-500/10 dark:text-rose-300"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              <span>Retry</span>
                            </button>
                          </div>
                        )}

                        {msg.content && !msg.error && !(isLast && isStreaming) && (
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                void navigator.clipboard.writeText(msg.content);
                                setCopiedId(msg.id);
                                window.setTimeout(() => setCopiedId(null), 1500);
                              }}
                              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                            >
                              {copiedId === msg.id ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                              <span>{copiedId === msg.id ? 'Copied' : 'Copy'}</span>
                            </button>

                            {activeLesson && (
                              <button
                                type="button"
                                onClick={() =>
                                  isPlayingSync ? interruptVoice() : startSyncPlayback(activeLesson, 0)
                                }
                                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-emerald-600 hover:bg-emerald-500/10 dark:text-emerald-400"
                              >
                                {isPlayingSync ? <Pause className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                                <span>{isPlayingSync ? 'Interrupt' : 'Play Sync Lesson'}</span>
                              </button>
                            )}

                            {msg.followUps && (
                              <div className="flex flex-wrap gap-1.5 pt-1">
                                {msg.followUps.map((chip) => (
                                  <button
                                    key={`${msg.id}_${chip}`}
                                    type="button"
                                    onClick={() => handleFollowUp(chip)}
                                    className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 hover:border-emerald-500/60 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:text-zinc-100"
                                  >
                                    {chip}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                  <div ref={scrollEndRef} />
                </div>
              )}
            </div>

            {/* Floating Contextual Bottom Command Bar */}
            <div className="shrink-0 bg-zinc-50 px-3 pb-[max(12px,env(safe-area-inset-bottom))] pt-2 dark:bg-[#09090B] sm:px-6">
              <div className="mx-auto max-w-2xl">
                {!isOnline && (
                  <div className="mb-2 flex items-center justify-center gap-2 rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-800 dark:text-amber-200">
                    <WifiOff className="h-3.5 w-3.5 shrink-0" />
                    <span>You are offline. Saved boards stay viewable; reconnect to ask new questions.</span>
                  </div>
                )}

                {notice && (
                  <p className="mb-2 text-center text-xs text-emerald-600 dark:text-emerald-400">
                    {notice}
                  </p>
                )}

                {isPlayingSync ? (
                  <div className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs text-emerald-800 dark:text-emerald-200">
                    <span>Teaching aloud — step {activeStepIndex + 1} synchronized with board</span>
                    <button
                      type="button"
                      onClick={() => interruptVoice(true)}
                      className="font-semibold underline underline-offset-2"
                    >
                      Interrupt
                    </button>
                  </div>
                ) : (
                  resumeSnapshot &&
                  activeLesson && (
                    <div className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200">
                      <span className="truncate">
                        Paused at Step {resumeSnapshot.stepIndex + 1}: {resumeSnapshot.heading}
                      </span>
                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            startSyncPlayback(
                              activeLesson,
                              resumeSnapshot.stepIndex,
                              resumeSnapshot.progressRatio ?? 0,
                            )
                          }
                          className="font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
                        >
                          Resume Step {resumeSnapshot.stepIndex + 1}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            syncRef.current?.clearResume();
                            setResumeSnapshot(null);
                          }}
                          aria-label="Dismiss resume prompt"
                          className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  )
                )}

                <div className="flex items-end gap-2 rounded-2xl border border-zinc-200 bg-white p-2 shadow-sm focus-within:border-emerald-500 dark:border-zinc-800 dark:bg-zinc-900">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('document');
                      setRightPanel('document');
                    }}
                    title="Upload PDF, image, or text document"
                    aria-label="Open document understanding"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                  >
                    <FileText className="h-4 w-4" />
                  </button>

                  <textarea
                    ref={textareaRef}
                    rows={1}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        void sendMessage(input);
                      }
                    }}
                    placeholder={
                      isListening
                        ? 'Listening… speak naturally'
                        : 'Ask anything, or switch to Board / Voice Tutor / Document…'
                    }
                    className="max-h-32 min-h-[36px] flex-1 resize-none bg-transparent py-1.5 text-sm text-zinc-900 placeholder-zinc-400 outline-none dark:text-zinc-100 dark:placeholder-zinc-500"
                  />

                  <button
                    type="button"
                    onClick={handleMicToggle}
                    aria-label={isListening ? 'Stop voice input' : 'Start voice input'}
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors ${
                      isListening
                        ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                        : 'text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100'
                    }`}
                  >
                    {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                  </button>

                  {isStreaming ? (
                    <button
                      type="button"
                      onClick={stopStreaming}
                      aria-label="Stop generating"
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-zinc-200 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100"
                    >
                      <Square className="h-3.5 w-3.5 fill-current" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void sendMessage(input)}
                      disabled={!input.trim()}
                      aria-label="Send message"
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white hover:bg-emerald-500 disabled:bg-zinc-200 disabled:text-zinc-400 dark:disabled:bg-zinc-800 dark:disabled:text-zinc-600"
                    >
                      <ArrowUp className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </main>

          {/* Right Split Panel: Interactive Board OR Smart Document Understanding */}
          {rightPanel !== 'none' && (
            <>
              <aside className="hidden w-[46%] max-w-[600px] min-w-[360px] shrink-0 border-l border-zinc-200 lg:block dark:border-zinc-800">
                <Suspense
                  fallback={
                    <div className="flex h-full items-center justify-center text-xs text-zinc-500">
                      <Loader2 className="mr-2 h-4 w-4 animate-spin text-emerald-500" />
                      Loading workspace…
                    </div>
                  }
                >
                  {rightPanel === 'board' ? (
                    <InteractiveTeachingBoard
                      lesson={activeLesson}
                      activeStepIndex={activeStepIndex}
                      spokenProgress={spokenProgress}
                      isPlaying={isPlayingSync}
                      hasStartedPlayback={hasStartedPlayback}
                      engineLabel={engineLabel}
                      voiceSpeed={prefs.voiceSpeed || 1}
                      onChangeVoiceSpeed={(speed) => updatePrefs({ voiceSpeed: speed })}
                      onPlayToggle={handlePlayToggle}
                      onStepSelect={handleStepSelect}
                      onReplay={() => activeLesson && startSyncPlayback(activeLesson, 0, 0)}
                      onResetBoard={handleResetBoard}
                      onUpdateLesson={handleUpdateLesson}
                      onClose={() => setRightPanel('none')}
                      onOpenPresentation={
                        activeLesson ? () => setPresentationOpen(true) : undefined
                      }
                      timelineMap={timelineMap}
                      onRewind10s={handleRewind10s}
                      onForward10s={handleForward10s}
                      onReplayScene={handleReplayScene}
                      validationIssues={lessonValidation?.issues}
                      onAskBoardAction={(prompt) =>
                        void sendMessage(prompt, { modeOverride: 'board', forceLesson: true })
                      }
                    />
                  ) : (
                    <SmartDocumentPanel
                      onExplainSelection={handleDocumentExplain}
                      onClose={() => setRightPanel('none')}
                    />
                  )}
                </Suspense>
              </aside>

              {/* Mobile Sheet Drawer */}
              <div className="fixed inset-0 z-40 flex flex-col justify-end bg-black/60 lg:hidden">
                <div className="h-[82dvh] w-full overflow-hidden rounded-t-2xl border-t border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
                  <Suspense
                    fallback={
                      <div className="flex h-full items-center justify-center text-xs text-zinc-500">
                        <Loader2 className="mr-2 h-4 w-4 animate-spin text-emerald-500" />
                        Loading…
                      </div>
                    }
                  >
                    {rightPanel === 'board' ? (
                      <InteractiveTeachingBoard
                        lesson={activeLesson}
                        activeStepIndex={activeStepIndex}
                        spokenProgress={spokenProgress}
                        isPlaying={isPlayingSync}
                        hasStartedPlayback={hasStartedPlayback}
                        engineLabel={engineLabel}
                        voiceSpeed={prefs.voiceSpeed || 1}
                        onChangeVoiceSpeed={(speed) => updatePrefs({ voiceSpeed: speed })}
                        onPlayToggle={handlePlayToggle}
                        onStepSelect={handleStepSelect}
                        onReplay={() => activeLesson && startSyncPlayback(activeLesson, 0, 0)}
                        onResetBoard={handleResetBoard}
                        onUpdateLesson={handleUpdateLesson}
                        onClose={() => setRightPanel('none')}
                        onOpenPresentation={
                          activeLesson ? () => setPresentationOpen(true) : undefined
                        }
                        timelineMap={timelineMap}
                        onRewind10s={handleRewind10s}
                        onForward10s={handleForward10s}
                        onReplayScene={handleReplayScene}
                        validationIssues={lessonValidation?.issues}
                        onAskBoardAction={(prompt) =>
                          void sendMessage(prompt, { modeOverride: 'board', forceLesson: true })
                        }
                      />
                    ) : (
                      <SmartDocumentPanel
                        onExplainSelection={(payload) => {
                          setRightPanel('none');
                          handleDocumentExplain(payload);
                        }}
                        onClose={() => setRightPanel('none')}
                      />
                    )}
                  </Suspense>
                </div>
              </div>
            </>
          )}
        </div>
        )}

        {/* Sessions Slide-Over Drawer */}
        {sidebarOpen && (
          <div className="fixed inset-0 z-50 flex bg-black/55" onClick={() => setSidebarOpen(false)}>
            <aside
              onClick={(e) => e.stopPropagation()}
              className="flex h-full w-72 max-w-[85vw] flex-col border-r border-zinc-200 bg-white dark:border-zinc-800 dark:bg-[#0D0D0F]"
            >
              <div className="flex h-14 items-center justify-between border-b border-zinc-200 px-4 dark:border-zinc-800">
                <span className="text-xs font-semibold tracking-[0.14em]">SESSIONS</span>
                <button
                  type="button"
                  onClick={() => setSidebarOpen(false)}
                  aria-label="Close drawer"
                  className="rounded p-1 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-2.5 p-3">
                <button
                  type="button"
                  onClick={handleNewSession}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-medium text-white hover:bg-emerald-500"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>New Session</span>
                </button>
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
                  <input
                    type="search"
                    value={historyQuery}
                    onChange={(e) => setHistoryQuery(e.target.value)}
                    placeholder="Search lessons or transcript…"
                    className="w-full rounded-lg border border-zinc-200 bg-zinc-50 py-1.5 pr-2.5 pl-8 text-xs text-zinc-900 placeholder-zinc-400 outline-none focus:border-emerald-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
                  />
                </div>
              </div>

              <div className="flex flex-1 flex-col gap-3 overflow-y-auto px-3 pb-4">
                {filteredSavedLessons.length > 0 && (
                  <div>
                    <p className="mb-1.5 px-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
                      Saved Lessons ({filteredSavedLessons.length})
                    </p>
                    <div className="flex flex-col gap-1">
                      {filteredSavedLessons.map((rec) => {
                        const isActive = activeLesson?.id === rec.id;
                        return (
                          <div
                            key={rec.id}
                            className={`group flex items-start justify-between gap-1 rounded-lg px-2.5 py-2 ${
                              isActive
                                ? 'bg-emerald-500/12 text-zinc-900 dark:text-zinc-100'
                                : 'text-zinc-600 hover:bg-zinc-100/70 dark:text-zinc-400 dark:hover:bg-zinc-900'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => handleOpenSavedLesson(rec)}
                              className="min-w-0 flex-1 text-left"
                            >
                              <p className="truncate text-xs font-medium text-zinc-900 dark:text-zinc-100">
                                {rec.title}
                              </p>
                              <p className="mt-0.5 truncate text-[10px] text-zinc-500 dark:text-zinc-400">
                                {rec.completed
                                  ? `Completed · ${rec.sceneCount} scenes`
                                  : rec.resumeStepIndex > 0 || rec.resumeProgressRatio > 0
                                    ? `Resume Scene ${rec.resumeStepIndex + 1} · ${TimelineSynchronizationEngine.formatTimestamp(rec.resumeGlobalSec)}`
                                    : `${rec.sceneCount} scenes · ${TimelineSynchronizationEngine.formatTimestamp(rec.totalDurationSec)}`}
                                {rec.source === 'cloud' ? ' · Synced' : ''}
                              </p>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                void LessonHistoryManager.deleteLesson(authUser?.uid || null, rec.id);
                                setSavedLessons((prev) => prev.filter((item) => item.id !== rec.id));
                              }}
                              aria-label={`Delete saved lesson ${rec.title}`}
                              className="rounded p-1 text-zinc-400 hover:text-rose-500"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div>
                  <p className="mb-1.5 px-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
                    Recent Sessions
                  </p>
                  <div className="flex flex-col gap-1">
                    {sessions.map((s) => (
                      <div
                        key={s.id}
                        className={`group flex items-center justify-between gap-1 rounded-lg px-2.5 py-2 ${
                          s.id === activeSessionId
                            ? 'bg-zinc-100 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100'
                            : 'text-zinc-600 hover:bg-zinc-100/70 dark:text-zinc-400 dark:hover:bg-zinc-900'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleOpenSession(s)}
                          className="min-w-0 flex-1 truncate text-left text-xs font-medium"
                        >
                          {s.title}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSessions((prev) => prev.filter((item) => item.id !== s.id));
                            if (activeSessionId === s.id) handleNewSession();
                          }}
                          aria-label={`Delete ${s.title}`}
                          className="rounded p-1 text-zinc-400 hover:text-rose-500"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-zinc-200 px-4 py-3 text-xs dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => (onOpenChat ? onOpenChat() : onNavigatePage('home'))}
                  className="inline-flex items-center gap-1.5 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  CONAN AI
                </button>
                <span className="truncate text-[11px] text-zinc-400">
                  {authUser?.email ? authUser.email.split('@')[0] : 'Guest'}
                </span>
              </div>
            </aside>
          </div>
        )}

        {/* Settings & Voice Drawer */}
        {settingsOpen && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
            onClick={() => setSettingsOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-xl border border-zinc-200 bg-white shadow-xl dark:border-zinc-800 dark:bg-zinc-950"
            >
              <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-3.5 dark:border-zinc-800">
                <h2 className="text-sm font-semibold">Classroom Settings</h2>
                <button
                  type="button"
                  onClick={() => setSettingsOpen(false)}
                  aria-label="Close settings"
                  className="rounded p-1 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex max-h-[75vh] flex-col gap-4 overflow-y-auto px-5 py-4 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1">
                    <span className="text-zinc-500">Class</span>
                    <select
                      value={prefs.selectedClass}
                      onChange={(e) => updatePrefs({ selectedClass: e.target.value })}
                      className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-2 dark:border-zinc-800 dark:bg-zinc-900"
                    >
                      {CLASSES.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="text-zinc-500">Language</span>
                    <select
                      value={prefs.language}
                      onChange={(e) => updatePrefs({ language: e.target.value as ClassroomLanguage })}
                      className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-2 dark:border-zinc-800 dark:bg-zinc-900"
                    >
                      {LANG_OPTIONS.map((l) => (
                        <option key={l.id} value={l.id}>{l.label}</option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <span className="text-zinc-700 dark:text-zinc-300">Voice Speed</span>
                  <div className="flex items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 dark:border-zinc-800 dark:bg-zinc-900">
                    {SPEED_OPTIONS.map((spd) => {
                      const active = Math.abs((prefs.voiceSpeed || 1) - spd) < 0.01;
                      return (
                        <button
                          key={spd}
                          type="button"
                          onClick={() => updatePrefs({ voiceSpeed: spd })}
                          className={`rounded-md px-2 py-1 text-[11px] font-medium tabular-nums transition-colors ${
                            active
                              ? 'bg-emerald-600 text-white'
                              : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                          }`}
                        >
                          {spd}x
                        </button>
                      );
                    })}
                  </div>
                </div>

                <label className="flex cursor-pointer items-center justify-between gap-3">
                  <span>Auto-play synchronized voice on new boards</span>
                  <input
                    type="checkbox"
                    checked={prefs.autoPlaySyncedVoice}
                    onChange={(e) => updatePrefs({ autoPlaySyncedVoice: e.target.checked })}
                    className="h-4 w-4 accent-emerald-600"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between gap-3">
                  <span>Use Human Neural Voice (ElevenLabs / Gemini)</span>
                  <input
                    type="checkbox"
                    checked={prefs.useNeuralVoice}
                    onChange={(e) => updatePrefs({ useNeuralVoice: e.target.checked })}
                    className="h-4 w-4 accent-emerald-600"
                  />
                </label>

                <div className="border-t border-zinc-200 pt-3 dark:border-zinc-800">
                  <VoicePresetPicker
                    selectedPresetId={prefs.voicePresetId}
                    language={prefs.language}
                    preferNeural={prefs.useNeuralVoice}
                    onSelect={(id) => updatePrefs({ voicePresetId: id })}
                    compact
                  />
                </div>

                <div className="flex justify-end border-t border-zinc-200 pt-3 dark:border-zinc-800">
                  {confirmClear ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmClear(false)}
                        className="px-2.5 py-1.5 text-zinc-500"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          clearClassroomSessions();
                          setSessions([]);
                          handleNewSession();
                          setConfirmClear(false);
                          setSettingsOpen(false);
                        }}
                        className="rounded-lg bg-rose-600 px-3 py-1.5 font-medium text-white"
                      >
                        Confirm Clear
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmClear(true)}
                      className="rounded-lg border border-rose-500/35 px-3 py-1.5 text-rose-500 hover:bg-rose-500/10"
                    >
                      Clear Local Sessions
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Fullscreen Gemini Live–style Animated Voice Interface */}
        <GeminiVoiceOverlay
          open={voiceOverlayOpen}
          state={voiceOrbState}
          audioLevel={micLevel}
          isDark={prefs.theme === 'dark'}
          caption={voiceCaption}
          engineLabel={engineLabel}
          language={prefs.language}
          hasLesson={Boolean(activeLesson)}
          onChangeLanguage={(lang) => updatePrefs({ language: lang })}
          onPrimaryAction={handleMicToggle}
          onInterrupt={() => interruptVoice(true)}
          onOpenBoard={() => setRightPanel('board')}
          onClose={handleCloseVoiceOverlay}
        />

        {/* Dedicated Full-Screen Digital Classroom Presentation Engine */}
        <PresentationStageModal
          open={presentationOpen}
          validation={lessonValidation}
          timelineMap={timelineMap}
          activeStepIndex={activeStepIndex}
          spokenProgress={spokenProgress}
          isPlaying={isPlayingSync}
          hasStartedPlayback={hasStartedPlayback}
          engineLabel={engineLabel}
          voiceSpeed={prefs.voiceSpeed || 1}
          onChangeVoiceSpeed={(speed) => updatePrefs({ voiceSpeed: speed })}
          onPlayToggle={handlePlayToggle}
          onStepSelect={handleStepSelect}
          onSeekTo={handleSeekTo}
          onRewind10s={handleRewind10s}
          onForward10s={handleForward10s}
          onReplayScene={handleReplayScene}
          onReplay={() => activeLesson && startSyncPlayback(activeLesson, 0, 0)}
          onClose={() => setPresentationOpen(false)}
        />
      </div>
    </div>
  );
}
