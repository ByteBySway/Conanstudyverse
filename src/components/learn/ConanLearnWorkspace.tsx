import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowUp,
  CheckCircle2,
  Columns2,
  FileText,
  LayoutGrid,
  Loader2,
  MessageSquare,
  Mic,
  Play,
  RotateCcw,
  Square,
  Trash2,
  Volume2,
  XCircle,
} from 'lucide-react';
import { useLearnSpeech } from '../../hooks/useLearnSpeech';
import { useVoiceToText } from '../../hooks/useVoiceToText';
import { trackEvent, trackFirstAnswerOnce } from '../../lib/analytics';
import {
  ConanLearnApiError,
  fetchLearnQuota,
  requestConanLearnTeach,
} from '../../lib/conanLearnClient';
import {
  deleteLessonVoiceBlob,
  getLessonVoiceBlob,
  saveLessonVoiceBlob,
} from '../../lib/customVoiceStore';
import { classifyMediaError } from '../../lib/multimodal/PermissionManager';
import type { ConanBoard, ConanClassLevel } from '../../types/conan';
import type {
  CapturedDocumentSelection,
  LearnBoardVisual,
  LearnConversationTurn,
  LearnLanguage,
  LearnQuickQuiz,
  LearnQuotaInfo,
  LearnTeachingMode,
  LearnUnderstandingAction,
} from '../../types/learn';
import { ConanLogoMark } from '../ConanLogoMark';
import { ConanModeSelector } from '../ConanModeSelector';
import { ConanMarkdownRenderer } from '../ConanMarkdownRenderer';
import { LearnDocumentViewer } from './LearnDocumentViewer';
import { LearnTeachingBoard } from './LearnTeachingBoard';
import { LearnVoiceControls } from './LearnVoiceControls';
import { MyVoiceModal } from './MyVoiceModal';

const TEACHING_MODES: ReadonlyArray<{
  id: LearnTeachingMode;
  label: string;
  desc: string;
}> = [
  { id: 'friend', label: 'Friend', desc: 'Simple conversational explanations & analogies' },
  { id: 'topper', label: 'Topper', desc: 'NCERT keywords & exam-focused clarity' },
  { id: 'deep', label: 'Deep', desc: 'First-principles reasoning & detailed intuition' },
];

const LANGUAGE_OPTIONS: ReadonlyArray<{ id: LearnLanguage; label: string }> = [
  { id: 'hinglish', label: 'Hinglish' },
  { id: 'english', label: 'English' },
  { id: 'hindi', label: 'हिन्दी' },
];

const CLASS_OPTIONS: ReadonlyArray<ConanClassLevel> = [
  'Class 6',
  'Class 7',
  'Class 8',
  'Class 9',
  'Class 10',
  'Class 11',
  'Class 12',
  'Competitive Exams',
];

const UNDERSTANDING_ACTIONS: ReadonlyArray<{
  id: LearnUnderstandingAction;
  label: string;
}> = [
  { id: 'explain_again', label: 'Explain again' },
  { id: 'make_simpler', label: 'Make it simpler' },
  { id: 'give_example', label: 'Give an example' },
  { id: 'show_diagram', label: 'Mind Map / Flowchart' },
  { id: 'ask_question', label: 'Ask me a question' },
];

function QuickQuizCard({ quiz }: { quiz: LearnQuickQuiz }) {
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const answered = selectedIdx !== null;
  const isCorrect = selectedIdx === quiz.correctIndex;

  return (
    <div className="mt-3 rounded-xl border border-white/12 bg-[#0b0e16] p-3.5">
      <p className="text-xs font-semibold text-white">{quiz.question}</p>
      <div className="mt-2.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
        {quiz.options.map((opt, idx) => {
          const picked = selectedIdx === idx;
          const right = idx === quiz.correctIndex;
          let stateClasses = 'border-white/10 bg-white/[0.03] text-slate-200 hover:border-blue-400/45';
          if (answered) {
            if (right) {
              stateClasses = 'border-emerald-400/50 bg-emerald-500/12 text-emerald-100';
            } else if (picked) {
              stateClasses = 'border-rose-400/50 bg-rose-500/12 text-rose-100';
            } else {
              stateClasses = 'border-white/8 bg-white/[0.02] text-slate-500';
            }
          }
          return (
            <button
              key={idx}
              type="button"
              disabled={answered}
              onClick={() => setSelectedIdx(idx)}
              className={`min-h-[38px] rounded-lg border px-3 py-1.5 text-left text-xs transition-colors ${stateClasses}`}
            >
              <span className="mr-1.5 font-mono text-[11px] opacity-75">
                {String.fromCharCode(65 + idx)}.
              </span>
              {opt}
            </button>
          );
        })}
      </div>
      {answered && (
        <div className="mt-2.5 flex items-start gap-2 text-xs">
          {isCorrect ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
          ) : (
            <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
          )}
          <p className="leading-relaxed text-slate-300">{quiz.explanation}</p>
        </div>
      )}
    </div>
  );
}

interface ConanLearnWorkspaceProps {
  initialClass?: ConanClassLevel;
  initialBoard?: ConanBoard;
  isGuest?: boolean;
  onGoHome: () => void;
  onOpenChat: () => void;
  onOpenMotion?: () => void;
  onRequireAuth?: () => void;
}

export function ConanLearnWorkspace({
  initialClass = 'Class 10',
  initialBoard = 'CBSE',
  isGuest = false,
  onGoHome,
  onOpenChat,
  onOpenMotion,
  onRequireAuth,
}: ConanLearnWorkspaceProps) {
  const [mode, setMode] = useState<LearnTeachingMode>('friend');
  const [language, setLanguage] = useState<LearnLanguage>('hinglish');
  const [selectedClass, setSelectedClass] = useState<ConanClassLevel>(initialClass);
  const [board] = useState<ConanBoard>(initialBoard);

  const [mobileTab, setMobileTab] = useState<'document' | 'board' | 'tutor'>('document');
  const [rightPaneLayout, setRightPaneLayout] = useState<'split' | 'board' | 'tutor'>('split');

  const [lastCapture, setLastCapture] = useState<CapturedDocumentSelection | null>(null);
  const [turns, setTurns] = useState<LearnConversationTurn[]>([]);
  const [activeVisual, setActiveVisual] = useState<LearnBoardVisual>({ kind: 'none' });
  const [activeTopic, setActiveTopic] = useState('');
  const [followUpText, setFollowUpText] = useState('');
  const [isTeaching, setIsTeaching] = useState(false);
  const [learnError, setLearnError] = useState('');
  const [learnLimitReached, setLearnLimitReached] = useState(false);
  const [learnQuota, setLearnQuota] = useState<LearnQuotaInfo | null>(null);
  const [lastFailedRequest, setLastFailedRequest] = useState<{
    capture?: CapturedDocumentSelection | null;
    action: LearnUnderstandingAction;
    studentPromptText?: string;
    studentDisplayLabel: string;
  } | null>(null);

  const [isMyVoiceOpen, setIsMyVoiceOpen] = useState(false);
  const [recordingTurnId, setRecordingTurnId] = useState<string | null>(null);
  const [customRecordedTurns, setCustomRecordedTurns] = useState<Record<string, boolean>>({});
  const [expandedScriptTurnId, setExpandedScriptTurnId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void fetchLearnQuota().then((q) => {
      if (active && q) setLearnQuota(q);
    });
    return () => {
      active = false;
    };
  }, [isGuest]);

  const abortRef = useRef<AbortController | null>(null);
  const tutorScrollRef = useRef<HTMLDivElement>(null);
  const turnsRef = useRef(turns);
  turnsRef.current = turns;

  const turnRecorderRef = useRef<MediaRecorder | null>(null);
  const turnStreamRef = useRef<MediaStream | null>(null);
  const turnChunksRef = useRef<Blob[]>([]);

  const speech = useLearnSpeech(language);
  const voiceInput = useVoiceToText();

  const stopTurnVoiceRecorder = useCallback(() => {
    if (turnRecorderRef.current && turnRecorderRef.current.state !== 'inactive') {
      try {
        turnRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    if (turnStreamRef.current) {
      for (const track of turnStreamRef.current.getTracks()) {
        track.stop();
      }
      turnStreamRef.current = null;
    }
    setRecordingTurnId(null);
  }, []);

  const handleToggleTurnVoiceRecord = useCallback(
    async (turnId: string) => {
      if (recordingTurnId === turnId) {
        stopTurnVoiceRecorder();
        return;
      }
      stopTurnVoiceRecorder();
      speech.stop();
      setLearnError('');

      if (typeof window !== 'undefined' && !window.isSecureContext) {
        setLearnError('Microphone recording requires a secure connection (HTTPS or localhost).');
        return;
      }

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices?.getUserMedia ||
        typeof MediaRecorder === 'undefined'
      ) {
        setLearnError('Microphone recording is not supported in this browser.');
        return;
      }

      let stream: MediaStream | null = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true },
        });
        turnStreamRef.current = stream;
        const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
          ? 'audio/webm;codecs=opus'
          : MediaRecorder.isTypeSupported('audio/webm')
            ? 'audio/webm'
            : '';
        const recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
        turnRecorderRef.current = recorder;
        turnChunksRef.current = [];

        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) {
            turnChunksRef.current.push(ev.data);
          }
        };
        recorder.onstop = () => {
          const blob = new Blob(turnChunksRef.current, {
            type: recorder.mimeType || mime || 'audio/webm',
          });
          turnChunksRef.current = [];
          if (turnStreamRef.current) {
            for (const track of turnStreamRef.current.getTracks()) {
              track.stop();
            }
            turnStreamRef.current = null;
          }
          setRecordingTurnId(null);
          if (blob.size > 0) {
            void saveLessonVoiceBlob(turnId, blob)
              .then(() => {
                setCustomRecordedTurns((prev) => ({ ...prev, [turnId]: true }));
              })
              .catch(() => {
                setLearnError('Could not save your voice recording in this browser.');
              });
          }
        };

        recorder.start(250);
        setRecordingTurnId(turnId);
      } catch (err) {
        if (stream) {
          for (const track of stream.getTracks()) {
            track.stop();
          }
          turnStreamRef.current = null;
        }
        const classified = classifyMediaError(err, 'microphone');
        console.warn('[CONAN Learn mic record]', classified.errorName, classified.rawMessage);
        setLearnError(`${classified.userMessage} ${classified.hint}`);
      }
    },
    [recordingTurnId, speech, stopTurnVoiceRecorder],
  );

  const handlePlayTurnCustomVoice = useCallback(
    async (turnId: string) => {
      const blob = await getLessonVoiceBlob(turnId);
      if (blob) {
        speech.speakAudioBlob(blob, 'My recorded explanation');
      } else {
        setCustomRecordedTurns((prev) => {
          const next = { ...prev };
          delete next[turnId];
          return next;
        });
      }
    },
    [speech],
  );

  const handleDeleteTurnCustomVoice = useCallback(async (turnId: string) => {
    await deleteLessonVoiceBlob(turnId);
    setCustomRecordedTurns((prev) => {
      const next = { ...prev };
      delete next[turnId];
      return next;
    });
  }, []);

  // Keep speech-to-text recognition language aligned with selected learning language
  useEffect(() => {
    voiceInput.setLanguage(language === 'hindi' ? 'hi-IN' : 'en-IN');
  }, [language, voiceInput.setLanguage]);

  // Auto-scroll tutor conversation when new turns arrive
  useEffect(() => {
    const el = tutorScrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [turns.length, isTeaching]);

  // Abort active requests & stop voice/recorder on unmount
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      speech.stop();
      stopTurnVoiceRecorder();
    };
  }, [speech.stop, stopTurnVoiceRecorder]);

  const executeTeachRequest = useCallback(
    async (params: {
      capture?: CapturedDocumentSelection | null;
      action: LearnUnderstandingAction;
      studentPromptText?: string;
      studentDisplayLabel: string;
    }) => {
      if (isTeaching) return;
      speech.stop();
      setLearnError('');
      setLearnLimitReached(false);
      setLastFailedRequest(null);

      const activeCapture = params.capture !== undefined ? params.capture : lastCapture;
      if (params.capture) {
        setLastCapture(params.capture);
      }

      const studentTurn: LearnConversationTurn = {
        id: `stu_${Date.now().toString(36)}`,
        role: 'student',
        text: params.studentDisplayLabel,
        selectionPreviewUrl:
          params.action === 'teach_selection' ? activeCapture?.imageDataUrl : undefined,
        pageNumber: activeCapture?.pageNumber,
        createdAtIso: new Date().toISOString(),
      };

      const priorHistory = turnsRef.current.slice(-6).map((t) => ({
        role: t.role,
        text: t.text,
      }));

      setTurns((prev) => [...prev, studentTurn]);
      setIsTeaching(true);

      // On mobile, move smoothly to the tutor panel so the student sees CONAN teaching immediately
      if (typeof window !== 'undefined' && window.innerWidth < 1024) {
        setMobileTab('tutor');
      }

      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const res = await requestConanLearnTeach({
          selection: activeCapture,
          studentQuestion: params.studentPromptText,
          mode,
          language,
          selectedClass,
          board,
          action: params.action,
          history: priorHistory,
          signal: controller.signal,
        });

        if (res.quota) {
          setLearnQuota(res.quota);
        }

        const conanTurn: LearnConversationTurn = {
          id: `conan_${Date.now().toString(36)}`,
          role: 'conan',
          text: res.explanationMarkdown,
          spokenScript: res.spokenScript,
          mode,
          subject: res.detectedSubject,
          topic: res.detectedTopic,
          keyTakeaways: res.keyTakeaways,
          boardVisual: res.boardVisual,
          understandingPrompt: res.understandingPrompt,
          quickQuiz: res.quickQuiz ?? null,
          demandProfile: res.demandProfile,
          createdAtIso: new Date().toISOString(),
        };

        setTurns((prev) => [...prev, conanTurn]);
        setActiveTopic(res.detectedTopic);

        if (res.boardVisual && res.boardVisual.kind !== 'none') {
          setActiveVisual(res.boardVisual);
          if (params.action === 'show_diagram') {
            setRightPaneLayout((prev) => (prev === 'tutor' ? 'split' : prev));
            if (typeof window !== 'undefined' && window.innerWidth < 1024) {
              setMobileTab('board');
            }
          }
        } else if (params.action === 'teach_selection') {
          setActiveVisual({ kind: 'none' });
        }

        trackFirstAnswerOnce({ surface: 'learn', isGuest: Boolean(learnQuota?.isGuest) });
        if (speech.autoSpeak && res.spokenScript) {
          speech.speak(res.spokenScript, language);
        }
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          // Remove orphaned student bubble so retrying doesn't duplicate it
          setTurns((prev) => prev.filter((t) => t.id !== studentTurn.id));
          if (err instanceof ConanLearnApiError) {
            if (err.quota) setLearnQuota(err.quota);
            if (err.code === 'GUEST_LEARN_LIMIT' || err.code === 'LEARN_DAILY_LIMIT') {
              trackEvent('limit_reached', {
                surface: 'learn',
                is_guest: err.code === 'GUEST_LEARN_LIMIT',
              });
              setLearnLimitReached(true);
            } else {
              setLastFailedRequest(params);
            }
          } else {
            setLastFailedRequest(params);
          }
          setLearnError(
            err instanceof Error
              ? err.message
              : 'CONAN LEARN could not complete this explanation. Please retry.',
          );
        }
      } finally {
        setIsTeaching(false);
        abortRef.current = null;
      }
    },
    [board, isTeaching, language, lastCapture, learnQuota?.isGuest, mode, selectedClass, speech],
  );

  const handleTeachSelection = useCallback(
    (capture: CapturedDocumentSelection) => {
      const label =
        capture.selectionMethod === 'full-page'
          ? `Teach me Page ${capture.pageNumber} of ${capture.documentName}`
          : `Teach me this selected portion (Page ${capture.pageNumber})`;
      void executeTeachRequest({
        capture,
        action: 'teach_selection',
        studentDisplayLabel: label,
      });
    },
    [executeTeachRequest],
  );

  const handleFollowUpSubmit = (e: FormEvent) => {
    e.preventDefault();
    const clean = followUpText.trim();
    if (!clean || isTeaching) return;
    setFollowUpText('');
    void executeTeachRequest({
      action: 'follow_up',
      studentPromptText: clean,
      studentDisplayLabel: clean,
    });
  };

  const handleUnderstandingAction = (actionId: LearnUnderstandingAction, label: string) => {
    if (isTeaching) return;
    void executeTeachRequest({
      action: actionId,
      studentPromptText: label,
      studentDisplayLabel: label,
    });
  };

  const handleStartVoiceQuestion = useCallback(() => {
    if (isTeaching) return;
    // Reliable stop-and-ask: halt TTS immediately before capturing the student's question
    speech.stop();
    voiceInput.clearVoiceError();
    voiceInput.startListening();
  }, [isTeaching, speech, voiceInput]);

  const handleStopAndAskVoice = useCallback(async () => {
    const transcript = (await voiceInput.finishAndGetTranscript()).trim();
    if (!transcript) {
      setLearnError('No speech detected. Tap Ask by Voice, speak clearly, then press Stop & Ask.');
      return;
    }
    void executeTeachRequest({
      action: 'follow_up',
      studentPromptText: transcript,
      studentDisplayLabel: transcript,
    });
  }, [executeTeachRequest, voiceInput]);

  const handleResetSession = () => {
    abortRef.current?.abort();
    speech.stop();
    stopTurnVoiceRecorder();
    setTurns([]);
    setCustomRecordedTurns({});
    setActiveVisual({ kind: 'none' });
    setActiveTopic('');
    setLearnError('');
    setLastFailedRequest(null);
  };

  const handleDocumentChanged = useCallback(() => {
    setLastCapture(null);
    setLearnError('');
    setLastFailedRequest(null);
  }, []);

  const lastConanTurn = [...turns].reverse().find((t) => t.role === 'conan') || null;
  const hasBoardVisual = activeVisual.kind !== 'none';

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-[#06070b] text-[#f5f7ff]">
      {/* Compact Top Workspace Header */}
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#090b10] px-2.5 py-2 sm:px-5">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={onGoHome}
            aria-label="Return to CONAN AI home"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/12 text-slate-300 transition-colors hover:border-white/25 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          </button>

          <div className="flex min-w-0 items-center gap-2">
            <ConanLogoMark className="h-7 w-7 shrink-0" />
            <div className="flex min-w-0 items-baseline gap-2">
              <span className="truncate font-display text-sm font-semibold tracking-tight text-white whitespace-nowrap">
                Tutor Display Mode
              </span>
              {learnQuota ? (
                <span
                  className={`hidden rounded-md border px-2 py-0.5 font-mono text-[10px] font-medium tabular-nums sm:inline whitespace-nowrap ${
                    learnQuota.dailyRemaining === 0
                      ? 'border-rose-400/35 bg-rose-500/12 text-rose-200'
                      : learnQuota.isGuest
                        ? 'border-amber-400/30 bg-amber-500/10 text-amber-200'
                        : 'border-white/12 bg-white/[0.04] text-slate-300'
                  }`}
                >
                  {learnQuota.isGuest ? 'Guest · ' : ''}
                  {learnQuota.dailyRemaining}/{learnQuota.dailyLimit} left
                </span>
              ) : (
                <span className="hidden text-xs text-slate-400 md:inline whitespace-nowrap">
                  {isGuest ? 'Guest Mode · 5/day' : 'Interactive Tutor'}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Mode, Language, Class & Chat Switch */}
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          {/* Teaching Personality Segmented Control */}
          <div
            role="group"
            aria-label="Teaching mode"
            className="flex items-center rounded-lg border border-white/10 bg-[#06070b] p-0.5"
          >
            {TEACHING_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                title={m.desc}
                onClick={() => setMode(m.id)}
                className={`min-h-[30px] rounded-md px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap sm:min-h-[32px] sm:px-2.5 sm:text-xs ${
                  mode === m.id
                    ? 'bg-blue-500 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {/* Language Selector */}
          <select
            aria-label="Teaching language"
            value={language}
            onChange={(e) => setLanguage(e.target.value as LearnLanguage)}
            className="h-[34px] rounded-lg border border-white/12 bg-[#0d1017] px-2 text-xs font-medium text-slate-200 focus:border-blue-400 focus:outline-none sm:px-2.5"
          >
            {LANGUAGE_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id} className="bg-[#0b0e17] text-white">
                {opt.label}
              </option>
            ))}
          </select>

          {/* Class Selector */}
          <select
            aria-label="Student class level"
            value={selectedClass}
            onChange={(e) => setSelectedClass(e.target.value as ConanClassLevel)}
            className="hidden h-[34px] rounded-lg border border-white/12 bg-[#0d1017] px-2.5 text-xs font-medium text-slate-200 focus:border-blue-400 focus:outline-none sm:block"
          >
            {CLASS_OPTIONS.map((cls) => (
              <option key={cls} value={cls} className="bg-[#0b0e17] text-white">
                {cls}
              </option>
            ))}
          </select>

          {/* Unified Workspace Mode Selector: CHAT | TUTOR MODE | MOTION */}
          <ConanModeSelector
            activeMode="learn"
            onSelectChat={onOpenChat}
            onSelectMotion={onOpenMotion}
            compact
          />
        </div>
      </header>

      {/* Mobile Panel Switcher (compact, keeps sticky chrome well below 15% height) */}
      <div className="flex shrink-0 items-center border-b border-white/10 bg-[#0b0d13] p-1 lg:hidden">
        {(
          [
            { id: 'document', label: 'Document', icon: FileText },
            { id: 'board', label: hasBoardVisual ? 'Board · Ready' : 'Board', icon: LayoutGrid },
            { id: 'tutor', label: turns.length > 0 ? `Tutor (${turns.length})` : 'Tutor', icon: MessageSquare },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = mobileTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMobileTab(tab.id)}
              className={`flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                active ? 'bg-blue-500 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Main Responsive Learning Workspace */}
      <main className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[minmax(440px,1.08fr)_minmax(440px,1fr)]">
        {/* LEFT ZONE: Smart Document Viewer & Selection Canvas */}
        <div
          className={`min-h-0 border-white/10 lg:block lg:border-r ${
            mobileTab === 'document' ? 'flex flex-col' : 'hidden'
          }`}
        >
          <LearnDocumentViewer
            isTeaching={isTeaching}
            onTeachSelection={handleTeachSelection}
            onDocumentChanged={handleDocumentChanged}
          />
        </div>

        {/* RIGHT ZONE: Teaching Board + Conversational Tutor & Voice */}
        <div
          className={`min-h-0 flex-col bg-[#080a0f] lg:flex ${
            mobileTab === 'document' ? 'hidden' : 'flex'
          }`}
        >
          {/* Desktop Right-Pane Layout Toggle */}
          <div className="hidden items-center justify-between border-b border-white/10 bg-[#0b0d13] px-4 py-1.5 lg:flex">
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <span className="font-medium text-slate-200">
                {activeTopic || 'Personal Teacher & Teaching Board'}
              </span>
              {lastConanTurn?.subject && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="capitalize">{lastConanTurn.subject}</span>
                </>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <div className="flex items-center rounded-lg border border-white/10 bg-[#06070b] p-0.5">
                {(
                  [
                    { id: 'split', label: 'Split', icon: Columns2 },
                    { id: 'board', label: 'Board', icon: LayoutGrid },
                    { id: 'tutor', label: 'Tutor', icon: MessageSquare },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setRightPaneLayout(item.id)}
                      className={`inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-medium transition-colors ${
                        rightPaneLayout === item.id
                          ? 'bg-white/12 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <Icon className="h-3 w-3" aria-hidden="true" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>

              {turns.length > 0 && (
                <button
                  type="button"
                  onClick={handleResetSession}
                  title="Clear current lesson"
                  aria-label="Clear current lesson"
                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 text-slate-400 hover:bg-white/[0.06] hover:text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          {/* Interactive Teaching Board Pane */}
          <div
            className={`min-h-0 border-white/10 ${
              mobileTab === 'board'
                ? 'flex flex-1 flex-col lg:flex-none'
                : 'hidden lg:flex lg:flex-col'
            } ${
              rightPaneLayout === 'board'
                ? 'lg:flex-1'
                : rightPaneLayout === 'tutor'
                  ? 'lg:hidden'
                  : hasBoardVisual
                    ? activeVisual.kind === 'mindmap' || activeVisual.kind === 'flowchart'
                      ? 'lg:h-[52%] lg:border-b'
                      : 'lg:h-[46%] lg:border-b'
                    : 'lg:h-[26%] lg:border-b'
            }`}
          >
            <LearnTeachingBoard
              visual={activeVisual}
              topic={activeTopic}
              demandLabel={lastConanTurn?.demandProfile?.label}
              language={language}
              hasLesson={Boolean(lastConanTurn)}
              isTeaching={isTeaching}
              onRequestDiagram={() =>
                handleUnderstandingAction('show_diagram', 'Show a mind map or flowchart on the board')
              }
              onSpeakBoardText={(text) => speech.speak(text, language)}
            />
          </div>

          {/* Conversational Tutor & Voice Deck */}
          <div
            className={`min-h-0 flex-1 flex-col ${
              mobileTab === 'tutor' ? 'flex' : 'hidden lg:flex'
            } ${rightPaneLayout === 'board' ? 'lg:hidden' : ''}`}
          >
            {/* Scrollable Conversation Thread */}
            <div
              ref={tutorScrollRef}
              className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4"
            >
              {turns.length === 0 && !isTeaching ? (
                <div className="flex h-full flex-col items-center justify-center py-6 text-center">
                  <p className="text-base font-semibold text-white">
                    I&apos;m ready whenever you are
                  </p>
                  <p className="mt-2 max-w-sm text-sm leading-relaxed text-slate-300">
                    Open a page on the left and tap{' '}
                    <span className="font-semibold text-blue-300">Teach Me</span> — or just type or
                    speak any question below.
                  </p>
                </div>
              ) : (
                turns.map((turn, idx) => {
                  const isLastConan =
                    turn.role === 'conan' && idx === turns.length - 1 && !isTeaching;
                  if (turn.role === 'student') {
                    return (
                      <div key={turn.id} className="flex justify-end">
                        <div className="max-w-[88%] rounded-xl border border-white/12 bg-white/[0.06] px-3.5 py-2.5 text-xs text-slate-100">
                          {turn.selectionPreviewUrl && (
                            <img
                              src={turn.selectionPreviewUrl}
                              alt="Selected textbook region"
                              className="mb-2 max-h-32 w-auto rounded-lg border border-white/15 bg-white object-contain"
                            />
                          )}
                          <p className="leading-relaxed">{turn.text}</p>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div key={turn.id} className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-white">CONAN</span>
                          {turn.topic && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="truncate">{turn.topic}</span>
                            </>
                          )}
                          {turn.mode && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="capitalize">{turn.mode} mode</span>
                            </>
                          )}
                        </div>
                        <div className="flex items-center gap-1">
                          {customRecordedTurns[turn.id] ? (
                            <>
                              <button
                                type="button"
                                onClick={() => void handlePlayTurnCustomVoice(turn.id)}
                                className="inline-flex items-center gap-1 rounded-md border border-emerald-400/35 bg-emerald-500/12 px-2 py-0.5 text-[11px] font-medium text-emerald-200 hover:bg-emerald-500/20"
                              >
                                <Play className="h-3 w-3" aria-hidden="true" />
                                <span>Play My Voice</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteTurnCustomVoice(turn.id)}
                                aria-label="Remove my voice recording for this explanation"
                                title="Remove my voice recording"
                                className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-white/[0.06] hover:text-rose-300"
                              >
                                <Trash2 className="h-3 w-3" aria-hidden="true" />
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void handleToggleTurnVoiceRecord(turn.id)}
                              className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] transition-colors ${
                                recordingTurnId === turn.id
                                  ? 'bg-rose-500/20 font-medium text-rose-200'
                                  : 'text-slate-400 hover:bg-white/[0.06] hover:text-white'
                              }`}
                            >
                              {recordingTurnId === turn.id ? (
                                <>
                                  <Square className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                                  <span>Stop Rec</span>
                                </>
                              ) : (
                                <>
                                  <Mic className="h-3 w-3" aria-hidden="true" />
                                  <span>My Voice</span>
                                </>
                              )}
                            </button>
                          )}

                          {turn.spokenScript && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedScriptTurnId((cur) => (cur === turn.id ? null : turn.id))
                              }
                              className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] transition-colors ${
                                expandedScriptTurnId === turn.id
                                  ? 'bg-indigo-500/20 font-medium text-indigo-200'
                                  : 'text-slate-400 hover:bg-white/[0.06] hover:text-white'
                              }`}
                            >
                              <FileText className="h-3 w-3" aria-hidden="true" />
                              <span>Script</span>
                            </button>
                          )}

                          {turn.spokenScript && speech.isSupported && (
                            <button
                              type="button"
                              onClick={() => speech.speak(turn.spokenScript!, language)}
                              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] text-blue-300 hover:bg-blue-500/12"
                            >
                              <Volume2 className="h-3 w-3" aria-hidden="true" />
                              <span>Listen</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {expandedScriptTurnId === turn.id && turn.spokenScript && (
                        <div className="neuro-board-enter rounded-xl border border-indigo-400/25 bg-indigo-500/[0.07] px-3.5 py-2.5">
                          <div className="flex items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-wider text-indigo-300">
                            <span>Teaching Narration Script</span>
                            {speech.isSupported && (
                              <button
                                type="button"
                                onClick={() => speech.speak(turn.spokenScript!, language)}
                                className="inline-flex items-center gap-1 rounded-md bg-indigo-500/20 px-2 py-0.5 text-[10px] font-semibold normal-case tracking-normal text-indigo-100 hover:bg-indigo-500/35"
                              >
                                <Play className="h-2.5 w-2.5" aria-hidden="true" />
                                <span>Play Script</span>
                              </button>
                            )}
                          </div>
                          <p className="mt-1.5 text-xs leading-relaxed text-slate-200">
                            {turn.spokenScript}
                          </p>
                        </div>
                      )}

                      <div className="text-sm leading-relaxed text-slate-100">
                        <ConanMarkdownRenderer content={turn.text} />
                      </div>

                      {turn.keyTakeaways && turn.keyTakeaways.length > 0 && (
                        <ul className="space-y-1 border-t border-white/8 pt-2 text-xs text-slate-300">
                          {turn.keyTakeaways.map((point, pIdx) => (
                            <li key={pIdx} className="flex items-start gap-2">
                              <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-blue-400" />
                              <span>{point}</span>
                            </li>
                          ))}
                        </ul>
                      )}

                      {turn.quickQuiz && <QuickQuizCard quiz={turn.quickQuiz} />}

                      {/* Understanding Check ("Samajh aaya?") */}
                      {isLastConan && (
                        <div className="mt-3 rounded-xl border border-white/10 bg-[#0b0d13] p-3">
                          <p className="text-xs font-medium text-white">
                            {turn.understandingPrompt || 'Samajh aaya?'}
                          </p>
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {UNDERSTANDING_ACTIONS.map((act) => (
                              <button
                                key={act.id}
                                type="button"
                                disabled={isTeaching}
                                onClick={() => handleUnderstandingAction(act.id, act.label)}
                                className="min-h-[34px] rounded-lg border border-white/12 bg-white/[0.03] px-2.5 py-1 text-xs font-medium text-slate-200 transition-colors hover:border-blue-400/50 hover:bg-blue-500/12 hover:text-white disabled:opacity-40 whitespace-nowrap"
                              >
                                {act.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}

              {isTeaching && (
                <div className="neuro-board-enter flex items-center gap-2.5 rounded-xl border border-blue-400/20 bg-blue-500/[0.06] px-3.5 py-2.5 text-xs text-blue-100">
                  <Loader2 className="h-4 w-4 animate-spin text-blue-400" aria-hidden="true" />
                  <span>Writing tailored script &amp; animating your teaching board…</span>
                </div>
              )}

              {(learnError || voiceInput.voiceError) && (
                <div
                  role="alert"
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-400/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200"
                >
                  <span>{learnError || voiceInput.voiceError}</span>
                  <div className="flex items-center gap-2">
                    {learnLimitReached && isGuest && onRequireAuth && (
                      <button
                        type="button"
                        onClick={onRequireAuth}
                        className="shrink-0 rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-slate-950 transition-colors hover:bg-indigo-100"
                      >
                        Sign In Free
                      </button>
                    )}
                    {learnError && lastFailedRequest && !isTeaching && (
                      <button
                        type="button"
                        onClick={() => void executeTeachRequest(lastFailedRequest)}
                        className="shrink-0 rounded-lg border border-rose-300/40 bg-rose-500/20 px-2.5 py-1 text-xs font-semibold text-white transition-colors hover:bg-rose-500/35"
                      >
                        Retry
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Unified Voice Teaching Bar */}
            <LearnVoiceControls
              speech={speech}
              voiceInput={voiceInput}
              isTeaching={isTeaching}
              onStopAndAskVoice={() => void handleStopAndAskVoice()}
              onStartVoiceQuestion={handleStartVoiceQuestion}
              onOpenMyVoice={() => setIsMyVoiceOpen(true)}
            />

            {/* Conversational Follow-up Text Input */}
            <form
              onSubmit={handleFollowUpSubmit}
              className="flex items-center gap-2 border-t border-white/10 bg-[#090b10] px-3 py-3"
            >
              <input
                type="text"
                value={followUpText}
                onChange={(e) => setFollowUpText(e.target.value)}
                disabled={isTeaching}
                placeholder="Ask any question..."
                aria-label="Ask CONAN LEARN a follow-up question"
                className="min-h-[46px] flex-1 rounded-xl border border-white/14 bg-[#06070b] px-4 text-base text-white placeholder:text-slate-400 focus:border-blue-400/60 focus:outline-none sm:text-sm"
              />
              <button
                type="submit"
                disabled={isTeaching || !followUpText.trim()}
                aria-label="Send question"
                className="inline-flex min-h-[46px] shrink-0 items-center gap-1.5 rounded-xl bg-blue-500 px-4 text-sm font-semibold text-white transition-colors hover:bg-blue-400 disabled:bg-white/10 disabled:text-slate-500"
              >
                <span>Send</span>
                <ArrowUp className="h-4 w-4" aria-hidden="true" />
              </button>
            </form>
          </div>
        </div>
      </main>

      <MyVoiceModal
        open={isMyVoiceOpen}
        language={language}
        speech={speech}
        onClose={() => setIsMyVoiceOpen(false)}
      />
    </div>
  );
}
