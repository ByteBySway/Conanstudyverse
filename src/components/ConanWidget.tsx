import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Award,
  BookOpenCheck,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Flame,
  Loader2,
  Maximize2,
  MessageSquare,
  Minimize2,
  Minus,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Trophy,
  UserCheck,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import { SUBJECTS } from '../data/curriculum';
import {
  fetchLeaderboard,
  incrementAiQueryCount,
  recordQuizResultToCloud,
} from '../lib/firebase';
import { trackQuizComplete, trackQuizStart } from '../lib/analytics';
import { computeConanRank } from '../lib/ranking';
import type {
  BillingConfig,
  GeneratedQuiz,
  LeaderboardEntry,
  SubjectId,
  UserCloudProgress,
  WatchedVideoMap,
} from '../types/studyverse';

export type ConanTab = 'chat' | 'quiz' | 'leaderboard';

export interface ActivePageContext {
  view: 'home' | 'subject' | 'chapter';
  subjectId?: SubjectId;
  subjectName?: string;
  chapterId?: string;
  chapterTitle?: string;
  keyTopics?: string[];
}

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  isStreaming?: boolean;
}

interface ConanWidgetProps {
  isOpen: boolean;
  activeTab: ConanTab;
  onToggleOpen: () => void;
  onChangeTab: (tab: ConanTab) => void;
  uid: string | null;
  userEmail: string | null;
  studentName: string;
  targetStream: string;
  watchedVideos: WatchedVideoMap;
  watchMinutes: number;
  focusMinutes: number;
  focusActive: boolean;
  onToggleFocus: () => void;
  cloudProgress: UserCloudProgress | null;
  billingConfig: BillingConfig | null;
  onBillingUpdated: (cfg: BillingConfig) => void;
  onCloudProgressPatch: (patch: Partial<UserCloudProgress>) => void;
  onSignInWithGoogle: () => Promise<void>;
  activePageContext?: ActivePageContext;
}

function renderInlineFormatting(text: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const tokenRegex = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyCounter = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong key={`b-${keyCounter++}`} className="font-semibold text-[#f8e7b0]">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code
          key={`c-${keyCounter++}`}
          className="rounded border border-white/10 bg-white/5 px-1 py-0.5 font-mono text-[11px] text-[#e5c158]"
        >
          {token.slice(1, -1)}
        </code>,
      );
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts;
}

function FormattedConanText({ text }: { text: string }) {
  const lines = text.split('\n');
  return (
    <div className="space-y-1.5 text-xs leading-relaxed text-slate-200">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trimEnd();
        if (!line.trim()) {
          return <div key={idx} className="h-1" />;
        }

        const headingMatch = line.match(/^#{1,3}\s+(.*)$/);
        if (headingMatch) {
          return (
            <p key={idx} className="pt-1 font-semibold text-[#e5c158]">
              {renderInlineFormatting(headingMatch[1])}
            </p>
          );
        }

        const bulletMatch = line.match(/^\s*[-*•]\s+(.*)$/);
        if (bulletMatch) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-0.5">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#e5c158]" />
              <span className="min-w-0 flex-1">{renderInlineFormatting(bulletMatch[1])}</span>
            </div>
          );
        }

        const numberedMatch = line.match(/^\s*(\d+\.)\s+(.*)$/);
        if (numberedMatch) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-0.5">
              <span className="shrink-0 font-mono text-[11px] font-semibold text-[#e5c158]">
                {numberedMatch[1]}
              </span>
              <span className="min-w-0 flex-1">{renderInlineFormatting(numberedMatch[2])}</span>
            </div>
          );
        }

        return <p key={idx}>{renderInlineFormatting(line)}</p>;
      })}
    </div>
  );
}

const WELCOME_MESSAGE: ChatMessage = {
  id: 'conan-welcome',
  role: 'model',
  text: "Hey! I'm **Conan**, your live CBSE Class 10 AI Board Mentor.\n- Ask me any **Maths, Science, or SST** concept, formula, or NCERT question\n- Tap a quick action below to drill your current chapter\n- Switch to **Quiz** anytime for instant 4-MCQ board practice",
};

export function ConanWidget({
  isOpen,
  activeTab,
  onToggleOpen,
  onChangeTab,
  uid,
  userEmail: _userEmail,
  studentName,
  targetStream,
  watchedVideos,
  watchMinutes,
  focusMinutes,
  focusActive,
  onToggleFocus,
  cloudProgress,
  billingConfig: _billingConfig,
  onBillingUpdated: _onBillingUpdated,
  onCloudProgressPatch,
  onSignInWithGoogle,
  activePageContext,
}: ConanWidgetProps) {
  const scrollBottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const activeAbortRef = useRef<AbortController | null>(null);

  const aiQueriesUsed = cloudProgress?.aiQueriesUsed ?? 0;
  const quizzesCompleted = cloudProgress?.quizzesCompleted ?? 0;
  const quizTotalCorrect = cloudProgress?.quizTotalCorrect ?? 0;
  const quizTotalQuestions = cloudProgress?.quizTotalQuestions ?? 0;

  const rankStats = useMemo(
    () =>
      computeConanRank({
        watchMinutes,
        focusMinutes,
        quizzesCompleted,
        quizTotalCorrect,
        quizTotalQuestions,
      }),
    [watchMinutes, focusMinutes, quizzesCompleted, quizTotalCorrect, quizTotalQuestions],
  );

  // Determine watched chapters from watchedVideos
  const watchedChapterList = useMemo(() => {
    const items: Array<{
      subjectId: SubjectId;
      subjectName: string;
      chapterId: string;
      chapterTitle: string;
      keyTopics: string[];
      watchedVideosCount: number;
    }> = [];

    SUBJECTS.forEach((subj) => {
      subj.chapters.forEach((ch) => {
        const count = ch.videos.filter((v) => Boolean(watchedVideos[v.id])).length;
        if (count > 0) {
          items.push({
            subjectId: subj.id,
            subjectName: subj.shortName,
            chapterId: ch.id,
            chapterTitle: ch.title,
            keyTopics: ch.keyTopics,
            watchedVideosCount: count,
          });
        }
      });
    });
    return items;
  }, [watchedVideos]);

  // --- UI MODE & CHAT STATE ---
  const [windowMode, setWindowMode] = useState<'standard' | 'minimized' | 'fullscreen'>('standard');
  const isFullScreen = windowMode === 'fullscreen';
  const isMinimized = windowMode === 'minimized';
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME_MESSAGE]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  // --- QUIZ STATE ---
  const [selectedSubjectId, setSelectedSubjectId] = useState<SubjectId>('maths');
  const [selectedChapterId, setSelectedChapterId] = useState<string>(SUBJECTS[0].chapters[0].id);
  const [quizLoading, setQuizLoading] = useState(false);
  const [quizError, setQuizError] = useState<string | null>(null);
  const [activeQuiz, setActiveQuiz] = useState<GeneratedQuiz | null>(null);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [quizSaveBanner, setQuizSaveBanner] = useState<string | null>(null);
  const [guestQuizScore, setGuestQuizScore] = useState<{ score: number; total: number } | null>(
    null,
  );

  // --- LEADERBOARD STATE ---
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);
  const [leaderboardError, setLeaderboardError] = useState<string | null>(null);

  // Sync quiz selector to active page context or most recently watched chapter
  useEffect(() => {
    if (activePageContext?.view === 'chapter' && activePageContext.subjectId) {
      setSelectedSubjectId(activePageContext.subjectId);
      if (activePageContext.chapterId) {
        setSelectedChapterId(activePageContext.chapterId);
      }
      return;
    }
    if (activePageContext?.view === 'subject' && activePageContext.subjectId) {
      const subj = SUBJECTS.find((s) => s.id === activePageContext.subjectId);
      if (subj) {
        setSelectedSubjectId(subj.id);
        setSelectedChapterId(subj.chapters[0].id);
      }
      return;
    }
    if (watchedChapterList.length > 0) {
      setSelectedSubjectId(watchedChapterList[0].subjectId);
      setSelectedChapterId(watchedChapterList[0].chapterId);
    }
  }, [
    activePageContext?.view,
    activePageContext?.subjectId,
    activePageContext?.chapterId,
    watchedChapterList,
  ]);

  // Auto-scroll chat bottom cleanly without smooth-scroll jitter during streaming
  useEffect(() => {
    if (isOpen && !isMinimized && activeTab === 'chat') {
      scrollBottomRef.current?.scrollIntoView({
        behavior: chatLoading ? 'auto' : 'smooth',
        block: 'end',
      });
    }
  }, [messages, isOpen, isMinimized, activeTab, chatLoading]);

  // Restore standard panel size automatically whenever reopened from closed state
  useEffect(() => {
    if (!isOpen) {
      setWindowMode((curr) => (curr === 'minimized' ? 'standard' : curr));
    }
  }, [isOpen]);

  // Escape key exits fullscreen first, then closes panel
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (windowMode === 'fullscreen') {
          setWindowMode('standard');
        } else if (windowMode === 'standard') {
          onToggleOpen();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, windowMode, onToggleOpen]);

  // Lock background scroll only when expanded on mobile sheet or fullscreen (never when minimized)
  useEffect(() => {
    if (!isOpen || isMinimized) {
      document.body.style.overflow = '';
      return;
    }
    const syncScrollLock = () => {
      const isMobile = window.innerWidth < 640;
      document.body.style.overflow = isFullScreen || isMobile ? 'hidden' : '';
    };
    syncScrollLock();
    window.addEventListener('resize', syncScrollLock);
    return () => {
      window.removeEventListener('resize', syncScrollLock);
      document.body.style.overflow = '';
    };
  }, [isOpen, isMinimized, isFullScreen]);

  // Auto-resize textarea height cleanly
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 108)}px`;
  }, [chatInput]);

  // Clear auth notice once signed in
  useEffect(() => {
    if (uid) setAuthNotice(null);
  }, [uid]);

  const handleSafeGoogleSignIn = async () => {
    if (authLoading) return;
    setAuthNotice(null);
    setAuthLoading(true);
    try {
      await onSignInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('popup-blocked') || msg.includes('cancelled-popup')) {
        setAuthNotice(
          'Google sign-in popup was blocked by your browser. You can still chat & take quizzes right here, or allow popups to sync Leaderboard points.',
        );
      } else {
        setAuthNotice(
          'Could not complete Google sign-in right now. You can keep chatting and practicing quizzes freely.',
        );
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const loadLeaderboard = useCallback(async () => {
    if (!uid) return;
    setLeaderboardLoading(true);
    setLeaderboardError(null);
    try {
      const entries = await fetchLeaderboard();
      setLeaderboard(entries);
    } catch (err) {
      setLeaderboardError(
        err instanceof Error ? err.message : 'Unable to load live leaderboard.',
      );
    } finally {
      setLeaderboardLoading(false);
    }
  }, [uid]);

  useEffect(() => {
    if (isOpen && activeTab === 'leaderboard' && uid) {
      void loadLeaderboard();
    }
  }, [isOpen, activeTab, uid, loadLeaderboard]);

  const syncQueryCountSafely = useCallback(() => {
    if (!uid) return;
    const nextCount = aiQueriesUsed + 1;
    onCloudProgressPatch({ aiQueriesUsed: nextCount });
    void incrementAiQueryCount(uid, nextCount).catch((err) => {
      console.warn('Non-blocking AI query count sync error:', err);
    });
  }, [uid, aiQueriesUsed, onCloudProgressPatch]);

  const handleSendMessage = async (textOverride?: string, skipUserAppend = false) => {
    const prompt = (textOverride ?? chatInput).trim();
    if (!prompt || chatLoading) return;

    setChatError(null);
    setLastFailedPrompt(null);

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: prompt,
    };

    const baseMessages = skipUserAppend ? messages : [...messages, userMsg];
    const modelMsgId = `m-${Date.now() + 1}`;

    setMessages([
      ...baseMessages,
      {
        id: modelMsgId,
        role: 'model',
        text: '',
        isStreaming: true,
      },
    ]);
    if (!textOverride) setChatInput('');
    setChatLoading(true);

    const payload = {
      messages: baseMessages.slice(-12).map((m) => ({ role: m.role, text: m.text })),
      studentContext: {
        name: studentName,
        watchMinutes,
        focusMinutes,
        quizzesCompleted,
        quizAccuracy: rankStats.quizAccuracy,
        rankScore: rankStats.rankScore,
        rankTier: rankStats.rankTier,
        watchedChapters: watchedChapterList.map((c) => `${c.subjectName}: ${c.chapterTitle}`),
        activePage: activePageContext,
      },
    };

    activeAbortRef.current?.abort();
    const controller = new AbortController();
    activeAbortRef.current = controller;

    let streamedText = '';

    try {
      const res = await fetch('/api/conan/chat/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      const contentType = res.headers.get('content-type') || '';

      if (!res.ok || !contentType.includes('text/event-stream') || !res.body) {
        // Fallback to standard JSON endpoint if SSE isn't active
        const fallbackRes = await fetch('/api/conan/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });
        const rawText = await fallbackRes.text();
        let data: { reply?: string; error?: string } = {};
        try {
          data = JSON.parse(rawText) as { reply?: string; error?: string };
        } catch {
          throw new Error('Conan server returned an unexpected response. Please tap Retry.');
        }
        if (!fallbackRes.ok || !data.reply) {
          throw new Error(data.error || 'Conan could not respond right now.');
        }

        setMessages((prev) =>
          prev.map((m) =>
            m.id === modelMsgId ? { ...m, text: data.reply!, isStreaming: false } : m,
          ),
        );
        syncQueryCountSafely();
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let sseBuffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        sseBuffer += decoder.decode(value, { stream: true });

        const events = sseBuffer.split('\n\n');
        sseBuffer = events.pop() || '';

        for (const evt of events) {
          const dataLines = evt
            .split('\n')
            .filter((l) => l.startsWith('data:'))
            .map((l) => l.slice(5).trim());

          for (const rawData of dataLines) {
            if (!rawData) continue;
            let parsed: { chunk?: string; done?: boolean; error?: string };
            try {
              parsed = JSON.parse(rawData) as { chunk?: string; done?: boolean; error?: string };
            } catch {
              continue;
            }
            if (parsed.error) {
              throw new Error(parsed.error);
            }
            if (parsed.chunk) {
              streamedText += parsed.chunk;
              const snapshot = streamedText;
              setMessages((prev) =>
                prev.map((m) => (m.id === modelMsgId ? { ...m, text: snapshot } : m)),
              );
            }
          }
        }
      }

      if (!streamedText.trim()) {
        throw new Error('Conan did not return any text. Please tap Retry.');
      }

      setMessages((prev) =>
        prev.map((m) =>
          m.id === modelMsgId ? { ...m, text: streamedText.trim(), isStreaming: false } : m,
        ),
      );
      syncQueryCountSafely();
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setMessages((prev) =>
          prev
            .map((m) => (m.id === modelMsgId ? { ...m, isStreaming: false } : m))
            .filter((m) => m.id !== modelMsgId || m.text.trim().length > 0),
        );
        return;
      }
      const errMsg = err instanceof Error ? err.message : 'Unable to reach Conan right now.';
      setChatError(errMsg);
      setLastFailedPrompt(prompt);
      // Remove empty streaming placeholder on failure so user can cleanly retry
      setMessages((prev) => prev.filter((m) => m.id !== modelMsgId || m.text.trim().length > 0));
    } finally {
      setChatLoading(false);
    }
  };

  const handleStopGenerating = () => {
    activeAbortRef.current?.abort();
    setChatLoading(false);
  };

  const handleCopyMessage = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMsgId(id);
      window.setTimeout(() => {
        setCopiedMsgId((curr) => (curr === id ? null : curr));
      }, 1600);
    } catch {
      // Ignore clipboard permissions error
    }
  };

  const handleResetChat = () => {
    activeAbortRef.current?.abort();
    setChatLoading(false);
    setChatError(null);
    setLastFailedPrompt(null);
    setMessages([WELCOME_MESSAGE]);
  };

  const currentSubject = useMemo(
    () => SUBJECTS.find((s) => s.id === selectedSubjectId) || SUBJECTS[0],
    [selectedSubjectId],
  );
  const currentChapter = useMemo(
    () =>
      currentSubject.chapters.find((c) => c.id === selectedChapterId) ||
      currentSubject.chapters[0],
    [currentSubject, selectedChapterId],
  );

  const isSelectedChapterWatched = watchedChapterList.some(
    (c) => c.chapterId === currentChapter.id,
  );

  const handleStartQuiz = async (chapterOverride?: {
    subjectId: SubjectId;
    chapterId: string;
  }) => {
    if (quizLoading) return;

    const targetSubj = chapterOverride
      ? SUBJECTS.find((s) => s.id === chapterOverride.subjectId) || currentSubject
      : currentSubject;
    const targetCh = chapterOverride
      ? targetSubj.chapters.find((c) => c.id === chapterOverride.chapterId) || currentChapter
      : currentChapter;

    if (chapterOverride) {
      setSelectedSubjectId(targetSubj.id);
      setSelectedChapterId(targetCh.id);
    }

    setQuizError(null);
    setQuizSaveBanner(null);
    setGuestQuizScore(null);
    setActiveQuiz(null);
    setSelectedAnswers({});
    setQuizSubmitted(false);
    setQuizLoading(true);

    try {
      const fromWatchedTopic = watchedChapterList.some((c) => c.chapterId === targetCh.id);
      trackQuizStart(targetSubj.id, targetCh.id, fromWatchedTopic);
      const res = await fetch('/api/conan/quiz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subjectName: targetSubj.name,
          chapterTitle: targetCh.title,
          keyTopics: targetCh.keyTopics,
          fromWatchedTopic,
          difficulty: 'CBSE Class 10 2027 Board Exam',
        }),
      });

      const rawText = await res.text();
      let data: Partial<GeneratedQuiz> & { error?: string } = {};
      try {
        data = JSON.parse(rawText) as Partial<GeneratedQuiz> & { error?: string };
      } catch {
        throw new Error('Could not parse quiz response. Please tap Start Quiz again.');
      }

      if (!res.ok || !data.questions || data.questions.length === 0) {
        throw new Error(data.error || 'Could not generate quiz.');
      }

      setActiveQuiz(data as GeneratedQuiz);
      syncQueryCountSafely();
    } catch (err) {
      setQuizError(err instanceof Error ? err.message : 'Quiz generation failed.');
    } finally {
      setQuizLoading(false);
    }
  };

  const handleLaunchQuickQuizFromChat = () => {
    onChangeTab('quiz');
    const override =
      activePageContext?.view === 'chapter' &&
      activePageContext.subjectId &&
      activePageContext.chapterId
        ? {
            subjectId: activePageContext.subjectId,
            chapterId: activePageContext.chapterId,
          }
        : undefined;
    void handleStartQuiz(override);
  };

  const handleSubmitQuiz = async () => {
    if (!activeQuiz || quizSubmitted) return;

    const totalQ = activeQuiz.questions.length;
    let score = 0;
    activeQuiz.questions.forEach((q, idx) => {
      if (selectedAnswers[idx] === q.correctIndex) {
        score += 1;
      }
    });

    setQuizSubmitted(true);
    trackQuizComplete(currentSubject.id, currentChapter.id, score, totalQ);

    if (!uid) {
      setGuestQuizScore({ score, total: totalQ });
      setQuizSaveBanner(
        `Scored ${score}/${totalQ}! Sign in with Google anytime to save points to the Class 10 Leaderboard.`,
      );
      return;
    }

    try {
      const updated = await recordQuizResultToCloud({
        uid,
        displayName: studentName,
        targetStream,
        watchMinutes,
        focusMinutes,
        prevQuizzesCompleted: quizzesCompleted,
        prevTotalCorrect: quizTotalCorrect,
        prevTotalQuestions: quizTotalQuestions,
        subjectId: currentSubject.id,
        chapterId: currentChapter.id,
        chapterTitle: currentChapter.title,
        score,
        totalQuestions: totalQ,
        fromWatchedTopic: isSelectedChapterWatched,
      });

      onCloudProgressPatch(updated);
      const newRank = computeConanRank({
        watchMinutes,
        focusMinutes,
        quizzesCompleted: updated.quizzesCompleted,
        quizTotalCorrect: updated.quizTotalCorrect,
        quizTotalQuestions: updated.quizTotalQuestions,
      });
      setQuizSaveBanner(
        `Recorded ${score}/${totalQ}! Conan Rank Score is now ${newRank.rankScore} (${newRank.rankTier}).`,
      );
      void loadLeaderboard();
    } catch (err) {
      setQuizError(
        err instanceof Error
          ? `Scored ${score}/${totalQ}, but cloud sync failed: ${err.message}`
          : `Scored ${score}/${totalQ}, unable to sync score to cloud.`,
      );
    }
  };

  const handleAskConanToExplainQuizMistakes = () => {
    if (!activeQuiz) return;
    const missed = activeQuiz.questions
      .map((q, idx) => ({ q, idx, picked: selectedAnswers[idx] }))
      .filter((item) => item.picked !== item.q.correctIndex);

    const prompt =
      missed.length > 0
        ? `From my ${currentChapter.title} quiz, explain simply why these answers are correct:\n` +
          missed
            .map(
              (m) =>
                `- Q: "${m.q.question}" | Correct: "${m.q.options[m.q.correctIndex]}"`,
            )
            .join('\n')
        : `I got ${activeQuiz.questions.length}/${activeQuiz.questions.length} on ${currentChapter.title}! Give me 1 harder CBSE 2027 competency challenge question from this chapter.`;

    onChangeTab('chat');
    void handleSendMessage(prompt);
  };

  const myLeaderboardIndex = leaderboard.findIndex((entry) => entry.uid === uid);

  const activeFocusLabel =
    activePageContext?.view === 'chapter' && activePageContext.chapterTitle
      ? `${activePageContext.subjectName}: ${activePageContext.chapterTitle}`
      : activePageContext?.view === 'subject' && activePageContext.subjectName
        ? `${activePageContext.subjectName} Chapters`
        : watchedChapterList.length > 0
          ? `Last watched: ${watchedChapterList[0].chapterTitle}`
          : 'CBSE Class 10 (2026–27)';

  return (
    <>
      {/* Backdrop & Expandable Responsive Conan Overlay (Mobile Sheet / Tablet & Laptop Card / Fullscreen) */}
      <AnimatePresence>
        {isOpen && !isMinimized && (
          <motion.div
            key="conan-overlay-root"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setWindowMode('minimized');
              }
            }}
            className={`fixed inset-0 z-50 flex ${
              isFullScreen
                ? 'items-center justify-center bg-black/80 backdrop-blur-sm lg:p-3'
                : 'items-end justify-center bg-black/55 backdrop-blur-[2px] sm:pointer-events-none sm:items-end sm:justify-end sm:bg-transparent sm:backdrop-blur-none sm:p-4 sm:pb-22 md:p-5 md:pb-22'
            }`}
          >
            <motion.section
              layout
              initial={{ opacity: 0, y: 24, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.98 }}
              transition={{ type: 'spring', stiffness: 360, damping: 32 }}
              aria-label="Quizzes and Queries with Conan"
              className={`pointer-events-auto flex flex-col overflow-hidden border-[#e5c158]/40 bg-[#0a0d16] shadow-2xl ${
                isFullScreen
                  ? 'h-[100dvh] w-full rounded-none border-0 pt-[env(safe-area-inset-top)] lg:h-[calc(100dvh-1.5rem)] lg:w-[calc(100vw-2rem)] lg:max-w-6xl lg:rounded-2xl lg:border lg:pt-0'
                  : 'h-[82dvh] w-full rounded-t-3xl border border-b-0 sm:h-[min(78dvh,640px)] sm:w-[min(92vw,500px)] sm:rounded-2xl sm:border-b lg:h-[min(76dvh,650px)] lg:w-[460px]'
              }`}
            >
              {/* Mobile Sheet Drag Indicator (tap to minimize) */}
              {!isFullScreen && (
                <button
                  type="button"
                  onClick={() => setWindowMode('minimized')}
                  aria-label="Minimize Conan AI to compact bar"
                  className="flex w-full shrink-0 justify-center bg-[#05070d] pt-2 pb-0.5 sm:hidden"
                >
                  <span className="h-1 w-10 rounded-full bg-white/25" />
                </button>
              )}

              {/* Header */}
              <div className="shrink-0 border-b border-white/10 bg-[#05070d] px-3.5 py-2.5 sm:px-4 sm:py-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#e5c158]/60 bg-[#e5c158]/15 font-display text-lg font-bold text-[#e5c158]">
                      C
                      <span
                        aria-hidden="true"
                        className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#05070d] bg-emerald-400"
                      />
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <h3 className="font-display truncate text-base font-semibold leading-none text-[#f4f1ea] sm:text-lg">
                          Conan AI
                        </h3>
                        <span className="inline-flex shrink-0 items-center gap-1 rounded border border-emerald-400/40 bg-emerald-500/10 px-1.5 py-0.5 text-[9px] font-semibold tracking-wider text-emerald-300">
                          {chatLoading ? 'REPLYING' : 'FAST'}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-[10px] text-slate-400">
                        {rankStats.rankTier} · {rankStats.rankScore} pts
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
                    {/* Live Focus Session Toggle */}
                    <button
                      type="button"
                      onClick={onToggleFocus}
                      title="Track active focused study minutes toward your Conan Rank"
                      className={`inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-lg border px-2 text-[10px] font-medium transition-colors ${
                        focusActive
                          ? 'border-emerald-400/50 bg-emerald-500/10 text-emerald-300'
                          : 'border-white/10 bg-[#0a0d16] text-slate-400 hover:border-[#e5c158]/40 hover:text-[#e5c158]'
                      }`}
                    >
                      {focusActive ? (
                        <Pause className="h-2.5 w-2.5" aria-hidden="true" />
                      ) : (
                        <Play className="h-2.5 w-2.5" aria-hidden="true" />
                      )}
                      <span className="font-mono-tabular">
                        <span className="hidden min-[400px]:inline">Focus </span>
                        {focusMinutes}m
                      </span>
                    </button>

                    {activeTab === 'chat' && messages.length > 1 && (
                      <button
                        type="button"
                        onClick={handleResetChat}
                        title="Start fresh conversation"
                        aria-label="Start new chat"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-[#0a0d16] text-slate-400 transition-colors hover:border-[#e5c158]/40 hover:text-[#e5c158]"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}

                    {/* Minimize to Compact Floating Bar */}
                    <button
                      type="button"
                      onClick={() => setWindowMode('minimized')}
                      title="Minimize chat"
                      aria-label="Minimize Conan AI chat"
                      className="inline-flex h-8 w-8 sm:w-auto sm:px-2 items-center justify-center gap-1 whitespace-nowrap rounded-lg border border-white/10 bg-[#0a0d16] text-[10px] font-medium text-slate-300 transition-colors hover:border-[#e5c158]/45 hover:text-[#e5c158]"
                    >
                      <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="hidden md:inline">Min</span>
                    </button>

                    {/* Full Screen / Exit Full Screen Toggle */}
                    <button
                      type="button"
                      onClick={() =>
                        setWindowMode(isFullScreen ? 'standard' : 'fullscreen')
                      }
                      title={isFullScreen ? 'Restore Window' : 'Full Screen'}
                      aria-label={
                        isFullScreen
                          ? 'Exit Conan AI full screen'
                          : 'Expand Conan AI to full screen'
                      }
                      className={`inline-flex h-8 w-8 sm:w-auto sm:px-2 items-center justify-center gap-1 whitespace-nowrap rounded-lg border text-[10px] font-medium transition-colors ${
                        isFullScreen
                          ? 'border-[#e5c158]/50 bg-[#e5c158]/15 text-[#f8e7b0]'
                          : 'border-white/10 bg-[#0a0d16] text-slate-300 hover:border-[#e5c158]/45 hover:text-[#e5c158]'
                      }`}
                    >
                      {isFullScreen ? (
                        <>
                          <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span className="hidden md:inline">Exit Full</span>
                        </>
                      ) : (
                        <>
                          <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span className="hidden md:inline">Full</span>
                        </>
                      )}
                    </button>

                    {/* Close Button */}
                    <button
                      type="button"
                      onClick={onToggleOpen}
                      title="Close Conan AI"
                      aria-label="Close Conan AI panel"
                      className="inline-flex h-8 w-8 sm:w-auto sm:px-2 items-center justify-center gap-1 whitespace-nowrap rounded-lg border border-white/15 bg-[#0a0d16] text-[11px] font-medium text-slate-200 transition-colors hover:border-rose-400/50 hover:bg-rose-500/10 hover:text-rose-200"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="hidden lg:inline">Close</span>
                    </button>
                  </div>
                </div>

                {/* Active Context Strip + Navigation Tabs */}
                <div className={isFullScreen ? 'mx-auto w-full max-w-3xl' : ''}>
                  <div className="mt-2.5 flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#0a0d16] px-2.5 py-1.5 text-[10px]">
                    <span className="truncate text-slate-300">
                      <span className="font-semibold text-[#e5c158]">Context: </span>
                      {activeFocusLabel}
                    </span>
                    <button
                      type="button"
                      onClick={handleLaunchQuickQuizFromChat}
                      className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded border border-[#e5c158]/40 bg-[#e5c158]/10 px-2 py-0.5 text-[10px] font-semibold text-[#f8e7b0] transition-colors hover:bg-[#e5c158]/20"
                    >
                      <Zap className="h-2.5 w-2.5 text-[#e5c158]" aria-hidden="true" />
                      <span>Quick Quiz</span>
                    </button>
                  </div>

                  {/* Navigation Tabs */}
                  <div className="mt-2 grid grid-cols-3 gap-1 rounded-lg border border-white/10 bg-[#0a0d16] p-1">
                    <button
                      type="button"
                      onClick={() => onChangeTab('chat')}
                      className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md py-2 sm:py-1.5 text-xs font-medium transition-colors ${
                        activeTab === 'chat'
                          ? 'bg-[#e5c158] text-[#05070d]'
                          : 'text-slate-400 hover:text-[#f4f1ea]'
                      }`}
                    >
                      <MessageSquare className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Ask Conan</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeTab('quiz')}
                      className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md py-2 sm:py-1.5 text-xs font-medium transition-colors ${
                        activeTab === 'quiz'
                          ? 'bg-[#e5c158] text-[#05070d]'
                          : 'text-slate-400 hover:text-[#f4f1ea]'
                      }`}
                    >
                      <BookOpenCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Quiz</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeTab('leaderboard')}
                      className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md py-2 sm:py-1.5 text-xs font-medium transition-colors ${
                        activeTab === 'leaderboard'
                          ? 'bg-[#e5c158] text-[#05070d]'
                          : 'text-slate-400 hover:text-[#f4f1ea]'
                      }`}
                    >
                      <Trophy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Ranks</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Panel Body */}
              <div className="flex-1 overflow-y-auto overscroll-contain p-3.5 sm:p-5">
                <div className={isFullScreen ? 'mx-auto w-full max-w-3xl' : ''}>
                  {/* Optional Sign-in Sync Bar (non-blocking) */}
              {!uid && (
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#e5c158]/30 bg-[#05070d] px-3 py-2">
                  <p className="min-w-0 flex-1 text-[11px] leading-snug text-slate-300">
                    Chat & quizzes are ready now. Sign in to save ranks to the Leaderboard.
                  </p>
                  <button
                    type="button"
                    disabled={authLoading}
                    onClick={() => void handleSafeGoogleSignIn()}
                    className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#e5c158] px-2.5 py-1.5 text-[11px] font-semibold text-[#05070d] transition-colors hover:bg-[#ecd078] disabled:opacity-60"
                  >
                    <UserCheck className="h-3 w-3" aria-hidden="true" />
                    <span>{authLoading ? 'Signing in...' : 'Sign in'}</span>
                  </button>
                </div>
              )}

              {authNotice && (
                <div className="mb-3 rounded-lg border border-amber-400/35 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
                  {authNotice}
                </div>
              )}

              {/* TAB 1: ASK CONAN CHAT */}
              {activeTab === 'chat' && (
                <div className="flex flex-col gap-3">
                  <div className="space-y-3">
                    {messages.map((msg) => (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${
                          msg.role === 'user' ? 'items-end' : 'items-start'
                        }`}
                      >
                        <div
                          className={`max-w-[90%] rounded-xl px-3.5 py-2.5 ${
                            msg.role === 'user'
                              ? 'bg-[#e5c158] text-xs font-medium leading-relaxed text-[#05070d] whitespace-pre-wrap'
                              : 'border border-white/10 bg-[#05070d]'
                          }`}
                        >
                          {msg.role === 'user' ? (
                            msg.text
                          ) : msg.isStreaming && !msg.text ? (
                            <div className="flex items-center gap-2 text-xs text-[#e5c158]">
                              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                              <span>Conan is thinking...</span>
                            </div>
                          ) : (
                            <div>
                              <FormattedConanText text={msg.text} />
                              {msg.isStreaming && (
                                <span
                                  aria-hidden="true"
                                  className="ml-1 inline-block h-3 w-1.5 animate-pulse bg-[#e5c158] align-middle"
                                />
                              )}
                            </div>
                          )}
                        </div>

                        {/* Interactive Follow-up Bar under Conan responses */}
                        {msg.role === 'model' &&
                          !msg.isStreaming &&
                          msg.id !== 'conan-welcome' && (
                            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 px-0.5">
                              <button
                                type="button"
                                onClick={() => void handleCopyMessage(msg.id, msg.text)}
                                className="inline-flex items-center gap-1 rounded border border-white/10 bg-[#05070d] px-2 py-0.5 text-[10px] text-slate-400 transition-colors hover:border-[#e5c158]/40 hover:text-[#e5c158]"
                              >
                                {copiedMsgId === msg.id ? (
                                  <>
                                    <Check className="h-2.5 w-2.5 text-emerald-400" />
                                    <span className="text-emerald-300">Copied</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-2.5 w-2.5" />
                                    <span>Copy</span>
                                  </>
                                )}
                              </button>
                              <button
                                type="button"
                                disabled={chatLoading}
                                onClick={() =>
                                  void handleSendMessage(
                                    'Explain that more simply with one short NCERT example.',
                                  )
                                }
                                className="rounded border border-white/10 bg-[#05070d] px-2 py-0.5 text-[10px] text-slate-400 transition-colors hover:border-[#e5c158]/40 hover:text-[#e5c158] disabled:opacity-50"
                              >
                                Simplify
                              </button>
                              <button
                                type="button"
                                onClick={handleLaunchQuickQuizFromChat}
                                className="inline-flex items-center gap-1 rounded border border-[#e5c158]/30 bg-[#e5c158]/10 px-2 py-0.5 text-[10px] text-[#f8e7b0] transition-colors hover:bg-[#e5c158]/20"
                              >
                                <Sparkles className="h-2.5 w-2.5" />
                                <span>Test with Quiz</span>
                              </button>
                            </div>
                          )}
                      </div>
                    ))}
                    <div ref={scrollBottomRef} />
                  </div>

                  {chatError && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-500/35 bg-rose-950/35 px-3 py-2 text-[11px] text-rose-200">
                      <span className="min-w-0 flex-1">{chatError}</span>
                      {lastFailedPrompt && (
                        <button
                          type="button"
                          disabled={chatLoading}
                          onClick={() => void handleSendMessage(lastFailedPrompt, true)}
                          className="inline-flex shrink-0 items-center gap-1 rounded border border-rose-400/50 bg-rose-500/20 px-2.5 py-1 text-[10px] font-semibold text-rose-100 hover:bg-rose-500/30"
                        >
                          <RefreshCw className="h-2.5 w-2.5" aria-hidden="true" />
                          <span>Retry</span>
                        </button>
                      )}
                    </div>
                  )}

                  {/* Context-Aware Quick Syllabus & Study Chips (Swipeable row on mobile) */}
                  <div className="no-scrollbar -mx-1 flex flex-nowrap gap-1.5 overflow-x-auto px-1 pt-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
                    {activePageContext?.view === 'chapter' && activePageContext.chapterTitle ? (
                      <>
                        <button
                          type="button"
                          disabled={chatLoading}
                          onClick={() =>
                            void handleSendMessage(
                              `Summarize the key formulas, concepts, and common board exam traps in ${activePageContext.chapterTitle}.`,
                            )
                          }
                          className="shrink-0 whitespace-nowrap rounded-md border border-[#e5c158]/35 bg-[#e5c158]/10 px-2.5 py-1.5 text-[11px] sm:py-1 sm:text-[10px] font-medium text-[#f8e7b0] hover:bg-[#e5c158]/20 disabled:opacity-50"
                        >
                          Key Points: {activePageContext.chapterTitle}
                        </button>
                        <button
                          type="button"
                          disabled={chatLoading}
                          onClick={() =>
                            void handleSendMessage(
                              `Give me 2 expected CBSE 2027 competency questions with hints from ${activePageContext.chapterTitle}.`,
                            )
                          }
                          className="shrink-0 whitespace-nowrap rounded-md border border-white/10 bg-[#05070d] px-2.5 py-1.5 text-[11px] sm:py-1 sm:text-[10px] text-slate-300 hover:border-[#e5c158]/50 hover:text-[#e5c158] disabled:opacity-50"
                        >
                          CBSE 2027 PYQ Drill
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={chatLoading}
                          onClick={() =>
                            void handleSendMessage(
                              watchedChapterList.length > 0
                                ? `Ask me 2 quick conceptual questions from ${watchedChapterList[0].chapterTitle} and explain my weak spots.`
                                : 'Give me the highest-weightage chapters for CBSE Class 10 Maths, Science & SST 2027 Boards.',
                            )
                          }
                          className="shrink-0 whitespace-nowrap rounded-md border border-white/10 bg-[#05070d] px-2.5 py-1.5 text-[11px] sm:py-1 sm:text-[10px] text-slate-300 hover:border-[#e5c158]/50 hover:text-[#e5c158] disabled:opacity-50"
                        >
                          {watchedChapterList.length > 0
                            ? `Drill: ${watchedChapterList[0].chapterTitle}`
                            : 'CBSE 2027 High-Yield Chapters'}
                        </button>
                        <button
                          type="button"
                          disabled={chatLoading}
                          onClick={() =>
                            void handleSendMessage(
                              'Give me a 20-minute smart NCERT revision plan for today.',
                            )
                          }
                          className="shrink-0 whitespace-nowrap rounded-md border border-white/10 bg-[#05070d] px-2.5 py-1.5 text-[11px] sm:py-1 sm:text-[10px] text-slate-300 hover:border-[#e5c158]/50 hover:text-[#e5c158] disabled:opacity-50"
                        >
                          20-Min Revision Plan
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      disabled={chatLoading}
                      onClick={() =>
                        void handleSendMessage(
                          'How is my Conan Rank calculated and what should I do next to climb the Leaderboard?',
                        )
                      }
                      className="shrink-0 whitespace-nowrap rounded-md border border-white/10 bg-[#05070d] px-2.5 py-1.5 text-[11px] sm:py-1 sm:text-[10px] text-slate-300 hover:border-[#e5c158]/50 hover:text-[#e5c158] disabled:opacity-50"
                    >
                      Explain My Rank
                    </button>
                  </div>
                </div>
              )}

              {/* TAB 2: WATCHED & CHAPTER QUIZ */}
              {activeTab === 'quiz' && (
                <div className="space-y-4">
                  {/* Watched Topics Shortcut */}
                  {watchedChapterList.length > 0 && (
                    <div className="rounded-xl border border-[#e5c158]/30 bg-[#05070d] p-3">
                      <p className="text-[10px] font-semibold tracking-[0.16em] text-[#e5c158]">
                        QUIZ FROM YOUR WATCHED CHAPTERS
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {watchedChapterList.slice(0, 4).map((wc) => (
                          <button
                            key={wc.chapterId}
                            type="button"
                            disabled={quizLoading}
                            onClick={() =>
                              void handleStartQuiz({
                                subjectId: wc.subjectId,
                                chapterId: wc.chapterId,
                              })
                            }
                            className="rounded-md border border-[#e5c158]/40 bg-[#e5c158]/10 px-2.5 py-1 text-[11px] font-medium text-[#f8e7b0] hover:bg-[#e5c158]/20 disabled:opacity-50"
                          >
                            {wc.subjectName}: {wc.chapterTitle}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Subject & Chapter Selector */}
                  <div className="space-y-2.5 rounded-xl border border-white/10 bg-[#05070d] p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-semibold tracking-[0.16em] text-slate-400">
                        CUSTOM CHAPTER QUIZ (4 MCQs)
                      </span>
                      {isSelectedChapterWatched && (
                        <span className="rounded border border-emerald-400/35 bg-emerald-500/10 px-1.5 py-0.5 text-[9px] font-medium text-emerald-300">
                          Watched Topic
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <select
                        aria-label="Quiz Subject"
                        value={selectedSubjectId}
                        onChange={(e) => {
                          const nextSubj = e.target.value as SubjectId;
                          setSelectedSubjectId(nextSubj);
                          const firstCh =
                            SUBJECTS.find((s) => s.id === nextSubj)?.chapters[0].id || '';
                          setSelectedChapterId(firstCh);
                        }}
                        className="w-full rounded-lg border border-white/15 bg-[#0a0d16] px-3 py-2.5 sm:px-2.5 sm:py-2 text-[15px] sm:text-xs text-[#f4f1ea] focus:border-[#e5c158] focus:outline-none"
                      >
                        {SUBJECTS.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.shortName}
                          </option>
                        ))}
                      </select>

                      <select
                        aria-label="Quiz Chapter"
                        value={selectedChapterId}
                        onChange={(e) => setSelectedChapterId(e.target.value)}
                        className="w-full rounded-lg border border-white/15 bg-[#0a0d16] px-3 py-2.5 sm:px-2.5 sm:py-2 text-[15px] sm:text-xs text-[#f4f1ea] focus:border-[#e5c158] focus:outline-none"
                      >
                        {currentSubject.chapters.map((ch) => (
                          <option key={ch.id} value={ch.id}>
                            Ch {ch.number}: {ch.title}
                          </option>
                        ))}
                      </select>
                    </div>

                    <button
                      type="button"
                      disabled={quizLoading}
                      onClick={() => void handleStartQuiz()}
                      className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#e5c158] py-2 text-xs font-semibold text-[#05070d] transition-colors hover:bg-[#ecd078] disabled:opacity-50"
                    >
                      {quizLoading ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          <span>Generating Board Quiz...</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{activeQuiz ? 'Generate Fresh Quiz' : 'Start Quiz with Conan'}</span>
                        </>
                      )}
                    </button>
                  </div>

                  {quizError && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-500/35 bg-rose-950/35 px-3 py-2 text-[11px] text-rose-200">
                      <span className="min-w-0 flex-1">{quizError}</span>
                      <button
                        type="button"
                        disabled={quizLoading}
                        onClick={() => void handleStartQuiz()}
                        className="inline-flex shrink-0 items-center gap-1 rounded border border-rose-400/50 bg-rose-500/20 px-2.5 py-1 text-[10px] font-semibold text-rose-100 hover:bg-rose-500/30"
                      >
                        <RefreshCw className="h-2.5 w-2.5" aria-hidden="true" />
                        <span>Retry</span>
                      </button>
                    </div>
                  )}

                  {quizSaveBanner && (
                    <div className="rounded-xl border border-emerald-400/40 bg-emerald-500/10 p-3 text-xs text-emerald-200">
                      <div className="flex items-center gap-2 font-semibold">
                        <Award className="h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
                        <span>{quizSaveBanner}</span>
                      </div>
                      {guestQuizScore && !uid && (
                        <button
                          type="button"
                          onClick={() => void handleSafeGoogleSignIn()}
                          className="mt-2 inline-flex items-center gap-1.5 rounded-md bg-[#e5c158] px-3 py-1 text-[11px] font-semibold text-[#05070d] hover:bg-[#ecd078]"
                        >
                          <UserCheck className="h-3 w-3" aria-hidden="true" />
                          <span>Sign in to Save Score</span>
                        </button>
                      )}
                    </div>
                  )}

                  {/* Active Quiz Questions */}
                  {activeQuiz && (
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2 border-b border-white/10 pb-2">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#e5c158]">
                            {activeQuiz.quizTitle}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            Focus: {activeQuiz.topicFocus}
                          </p>
                        </div>
                        <span className="font-mono-tabular shrink-0 rounded border border-white/15 bg-[#05070d] px-2 py-0.5 text-[10px] text-slate-300">
                          {Object.keys(selectedAnswers).length}/{activeQuiz.questions.length}
                        </span>
                      </div>

                      {activeQuiz.questions.map((q, qIdx) => {
                        const picked = selectedAnswers[qIdx];
                        return (
                          <div
                            key={qIdx}
                            className="rounded-xl border border-white/10 bg-[#05070d] p-3"
                          >
                            <p className="text-xs font-medium leading-relaxed text-[#f4f1ea]">
                              {qIdx + 1}. {q.question}
                            </p>
                            <div className="mt-2.5 space-y-1.5">
                              {q.options.map((opt, optIdx) => {
                                const isChosen = picked === optIdx;
                                const isCorrect = q.correctIndex === optIdx;
                                const letter = String.fromCharCode(65 + optIdx);
                                let btnStyle =
                                  'border-white/10 bg-[#0a0d16] text-slate-300 hover:border-[#e5c158]/40';
                                if (quizSubmitted) {
                                  if (isCorrect) {
                                    btnStyle =
                                      'border-emerald-400/60 bg-emerald-500/15 text-emerald-200';
                                  } else if (isChosen && !isCorrect) {
                                    btnStyle =
                                      'border-rose-400/60 bg-rose-500/15 text-rose-200';
                                  }
                                } else if (isChosen) {
                                  btnStyle =
                                    'border-[#e5c158] bg-[#e5c158]/15 text-[#f8e7b0]';
                                }

                                return (
                                  <button
                                    key={optIdx}
                                    type="button"
                                    disabled={quizSubmitted}
                                    onClick={() =>
                                      setSelectedAnswers((prev) => ({
                                        ...prev,
                                        [qIdx]: optIdx,
                                      }))
                                    }
                                    className={`flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left text-[11px] transition-colors ${btnStyle}`}
                                  >
                                    <span className="flex items-start gap-2">
                                      <span className="font-mono-tabular mt-0.5 shrink-0 font-semibold text-[#e5c158]">
                                        {letter}.
                                      </span>
                                      <span>{opt}</span>
                                    </span>
                                    {quizSubmitted && isCorrect && (
                                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                                    )}
                                    {quizSubmitted && isChosen && !isCorrect && (
                                      <XCircle className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                            {quizSubmitted && (
                              <p className="mt-2 text-[11px] leading-relaxed text-slate-400">
                                <span className="font-semibold text-[#e5c158]">Conan Note: </span>
                                {q.explanation}
                              </p>
                            )}
                          </div>
                        );
                      })}

                      {!quizSubmitted ? (
                        <button
                          type="button"
                          disabled={
                            Object.keys(selectedAnswers).length < activeQuiz.questions.length
                          }
                          onClick={() => void handleSubmitQuiz()}
                          className="w-full rounded-lg bg-[#e5c158] py-2.5 text-xs font-semibold text-[#05070d] transition-colors hover:bg-[#ecd078] disabled:opacity-45"
                        >
                          {uid
                            ? 'Submit & Record Score to Leaderboard'
                            : 'Check Quiz Score'}
                        </button>
                      ) : (
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <button
                            type="button"
                            onClick={handleAskConanToExplainQuizMistakes}
                            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#e5c158]/40 bg-[#e5c158]/10 px-3 py-2 text-[11px] font-semibold text-[#f8e7b0] hover:bg-[#e5c158]/20"
                          >
                            <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Discuss with Conan</span>
                          </button>
                          <button
                            type="button"
                            disabled={quizLoading}
                            onClick={() => void handleStartQuiz()}
                            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#e5c158] px-3 py-2 text-[11px] font-semibold text-[#05070d] hover:bg-[#ecd078]"
                          >
                            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>New Quiz</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: LIVE CONAN LEADERBOARD */}
              {activeTab === 'leaderboard' && (
                <div className="space-y-3">
                  {/* Transparent Formula Card */}
                  <div className="rounded-xl border border-[#e5c158]/30 bg-[#05070d] p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-semibold tracking-[0.16em] text-[#e5c158]">
                        CONAN LIVE RANKING FORMULA
                      </span>
                      <button
                        type="button"
                        onClick={() => void loadLeaderboard()}
                        disabled={leaderboardLoading || !uid}
                        aria-label="Refresh Leaderboard"
                        className="rounded border border-white/10 p-1 text-slate-400 hover:text-[#e5c158] disabled:opacity-50"
                      >
                        <RefreshCw
                          className={`h-3 w-3 ${leaderboardLoading ? 'animate-spin' : ''}`}
                        />
                      </button>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-400">
                      Watch Time (2/min) + Focus Time (3/min) + Correct Quiz Answers (25) + Quizzes Completed (15)
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-3 border-t border-white/10 pt-2 text-[11px]">
                      <span className="text-slate-300">
                        Your Tier:{' '}
                        <strong className="text-[#e5c158]">{rankStats.rankTier}</strong>
                      </span>
                      <span className="font-mono-tabular text-slate-300">
                        Score: <strong>{rankStats.rankScore}</strong>
                      </span>
                      {uid && myLeaderboardIndex >= 0 && (
                        <span className="font-mono-tabular text-emerald-300">
                          Rank #{myLeaderboardIndex + 1}
                        </span>
                      )}
                    </div>
                  </div>

                  {leaderboardError && (
                    <p className="rounded-lg border border-rose-500/30 bg-rose-950/30 px-3 py-2 text-[11px] text-rose-300">
                      {leaderboardError}
                    </p>
                  )}

                  {uid && !leaderboardLoading && leaderboard.length === 0 && !leaderboardError && (
                    <p className="rounded-xl border border-white/10 bg-[#05070d] p-4 text-center text-xs text-slate-400">
                      No ranked sessions recorded yet. Mark a lecture watched, keep Focus mode active, or complete a Conan quiz to appear here!
                    </p>
                  )}

                  {uid && leaderboard.length > 0 && (
                    <ul className="space-y-2">
                      {leaderboard.map((entry, idx) => {
                        const isMe = entry.uid === uid;
                        return (
                          <li
                            key={entry.uid}
                            className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 ${
                              isMe
                                ? 'border-[#e5c158]/60 bg-[#e5c158]/10'
                                : 'border-white/10 bg-[#05070d]'
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span
                                className={`font-mono-tabular flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                                  idx === 0
                                    ? 'bg-[#e5c158] text-[#05070d]'
                                    : idx === 1
                                      ? 'border border-slate-300/50 bg-slate-300/15 text-slate-200'
                                      : idx === 2
                                        ? 'border border-amber-500/50 bg-amber-500/15 text-amber-300'
                                        : 'border border-white/10 text-slate-400'
                                }`}
                              >
                                {idx + 1}
                              </span>
                              <div className="min-w-0">
                                <p className="truncate text-xs font-semibold text-[#f4f1ea]">
                                  {entry.displayName} {isMe ? '(You)' : ''}
                                </p>
                                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-slate-400">
                                  <span className="text-[#e5c158]">{entry.rankTier}</span>
                                  <span>·</span>
                                  <span className="inline-flex items-center gap-0.5">
                                    <Clock className="h-2.5 w-2.5" aria-hidden="true" />
                                    {entry.watchMinutes}m / {entry.focusMinutes}m
                                  </span>
                                  <span>·</span>
                                  <span>
                                    {entry.quizzesCompleted} quizzes ({entry.quizAccuracy}%)
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="shrink-0 text-right">
                              <span className="font-mono-tabular block text-sm font-bold text-[#e5c158]">
                                {entry.rankScore}
                              </span>
                              <span className="text-[9px] uppercase tracking-wider text-slate-500">
                                pts
                              </span>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              )}
                </div>
              </div>

              {/* Chat Input Footer (only on chat tab) */}
              {activeTab === 'chat' && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleSendMessage();
                  }}
                  className="shrink-0 border-t border-white/10 bg-[#05070d] px-3 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-3"
                >
                  <div
                    className={`flex items-end gap-2 ${isFullScreen ? 'mx-auto w-full max-w-3xl' : ''}`}
                  >
                    <textarea
                      ref={textareaRef}
                      rows={1}
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          void handleSendMessage();
                        }
                      }}
                      placeholder={
                        activePageContext?.view === 'chapter' && activePageContext.chapterTitle
                          ? `Ask Conan about ${activePageContext.chapterTitle}...`
                          : 'Ask Conan any Class 10 doubt, formula, or PYQ...'
                      }
                      disabled={chatLoading}
                      className="max-h-28 min-h-[42px] sm:min-h-[38px] min-w-0 flex-1 resize-none rounded-xl border border-white/15 bg-[#0a0d16] px-3.5 py-2.5 sm:px-3 sm:py-2 text-[15px] sm:text-xs leading-relaxed text-[#f4f1ea] placeholder:text-slate-500 focus:border-[#e5c158] focus:outline-none"
                    />
                    {chatLoading ? (
                      <button
                        type="button"
                        onClick={handleStopGenerating}
                        title="Stop response"
                        aria-label="Stop generating response"
                        className="inline-flex h-[42px] w-[42px] sm:h-[38px] sm:w-[38px] shrink-0 items-center justify-center rounded-xl sm:rounded-lg border border-rose-400/50 bg-rose-500/15 text-rose-200 transition-colors hover:bg-rose-500/25"
                      >
                        <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                      </button>
                    ) : (
                      <button
                        type="submit"
                        disabled={!chatInput.trim()}
                        aria-label="Send message to Conan"
                        className="inline-flex h-[42px] w-[42px] sm:h-[38px] sm:w-[38px] shrink-0 items-center justify-center rounded-xl sm:rounded-lg bg-[#e5c158] text-[#05070d] transition-colors hover:bg-[#ecd078] disabled:opacity-45"
                      >
                        <Send className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </form>
              )}
            </motion.section>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Minimized Floating Dock Bar (Mobile, Tablet & Laptop) */}
      <AnimatePresence>
        {isOpen && isMinimized && (
          <motion.div
            key="conan-minimized-dock"
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.96 }}
            transition={{ duration: 0.18 }}
            className="fixed bottom-3 inset-x-3 z-50 mx-auto max-w-md sm:inset-x-auto sm:bottom-5 sm:right-5 sm:w-[360px]"
          >
            <div className="flex items-center justify-between gap-2.5 rounded-2xl border border-[#e5c158]/50 bg-[#0a0d16]/95 px-3 py-2 shadow-2xl backdrop-blur-md">
              <button
                type="button"
                onClick={() => setWindowMode('standard')}
                className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
              >
                <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#e5c158]/60 bg-[#e5c158]/15 font-display text-base font-bold text-[#e5c158]">
                  C
                  <span
                    aria-hidden="true"
                    className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#0a0d16] ${
                      chatLoading || quizLoading ? 'bg-[#e5c158] animate-pulse' : 'bg-emerald-400'
                    }`}
                  />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-[#f4f1ea]">
                    Conan AI {chatLoading ? '· Replying...' : '· Minimized'}
                  </p>
                  <p className="truncate text-[10px] text-slate-400">
                    Tap to restore · {activeFocusLabel}
                  </p>
                </div>
              </button>

              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => setWindowMode('fullscreen')}
                  title="Expand Full Screen"
                  aria-label="Expand Conan AI to full screen"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-[#05070d] text-slate-300 transition-colors hover:border-[#e5c158]/50 hover:text-[#e5c158]"
                >
                  <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={onToggleOpen}
                  title="Close Conan AI"
                  aria-label="Close Conan AI"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-[#05070d] text-slate-300 transition-colors hover:border-rose-400/50 hover:bg-rose-500/10 hover:text-rose-200"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Corner Circle Trigger Button: Shown when closed, or on sm+ when in standard window */}
      {(!isOpen || (!isFullScreen && !isMinimized)) && (
        <div
          className={`fixed bottom-3 right-3 z-40 sm:bottom-5 sm:right-5 ${
            isOpen ? 'hidden sm:block' : 'block'
          }`}
        >
          <button
            type="button"
            onClick={() => {
              if (!isOpen) {
                setWindowMode('standard');
              }
              onToggleOpen();
            }}
            aria-label={
              isOpen
                ? 'Close Quizzes and Queries with Conan AI Chatbot'
                : 'Open Quizzes and Queries with Conan AI Chatbot'
            }
            className="group flex max-w-[calc(100vw-1.5rem)] items-center gap-2 rounded-full border border-[#e5c158]/60 bg-[#0a0d16] p-1.5 pr-3.5 shadow-2xl transition-transform duration-150 hover:scale-[1.03] hover:border-[#e5c158] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e5c158] sm:gap-2.5 sm:pr-4"
          >
            <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#e5c158] text-[#05070d] sm:h-11 sm:w-11">
              {isOpen ? (
                <X className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Flame className="h-5 w-5" aria-hidden="true" />
              )}
              {!isOpen && (
                <span
                  aria-hidden="true"
                  className="absolute right-0 top-0 h-2.5 w-2.5 rounded-full border-2 border-[#0a0d16] bg-emerald-400"
                />
              )}
            </span>
            <div className="min-w-0 text-left">
              <span className="flex items-center gap-1.5 text-[9px] font-semibold tracking-[0.14em] text-[#e5c158] sm:text-[10px]">
                <span>{isOpen ? 'CLOSE CONAN' : 'AI MENTOR · ACTIVE'}</span>
              </span>
              <span className="block truncate text-[11px] font-semibold text-[#f4f1ea] sm:text-xs">
                Quizzes & Queries with Conan
              </span>
            </div>
          </button>
        </div>
      )}
    </>
  );
}
