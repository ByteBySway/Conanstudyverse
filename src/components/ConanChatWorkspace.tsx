import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
} from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowUp,
  BookOpen,
  Calculator,
  Check,
  Clock,
  Copy,
  CreditCard,
  FileText,
  GraduationCap,
  Home,
  Lightbulb,
  Menu,
  MessageSquare,
  Paperclip,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Shield,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import {
  FALLBACK_PLANS,
  syncServerBillingStatus,
} from '../lib/conanBillingClient';
import {
  DEFAULT_MODEL_OPTIONS,
  fetchAvailableModels,
  streamConanChatReply,
} from '../lib/conanChatClient';
import {
  appendMessageToConversation,
  createConversationWithUserMessage,
  deleteConversation,
  ensureConanBillingAccount,
  recordAiUsageLog,
  renameConversation,
  replaceAssistantMessage,
  subscribeConanBillingAccount,
  subscribeConversationMessages,
  subscribeUserConversations,
  subscribeUserTransactions,
  updateConanBillingAccount,
  updateConanProfile,
} from '../lib/conanFirestore';
import { formatFirestoreErrorForUi } from '../lib/firebaseClient';
import type {
  ConanAttachment,
  ConanBillingAccount,
  ConanConversation,
  ConanMessage,
  ConanModelId,
  ConanModelOption,
  ConanPaymentTransaction,
  ConanProfile,
  PlanTierId,
} from '../types/conan';
import { AccountMenuModal } from './AccountMenuModal';
import { AdminAnalyticsModal } from './AdminAnalyticsModal';
import { BillingDashboardModal } from './BillingDashboardModal';
import { ConanMarkdownRenderer } from './ConanMarkdownRenderer';

const WELCOME_SUGGESTIONS = [
  {
    title: 'Explain a difficult concept.',
    prompt:
      'Explain a difficult concept in simple words with a real-life example and key takeaways: ',
    icon: Lightbulb,
  },
  {
    title: 'Solve a Maths problem.',
    prompt:
      'Solve this Maths problem step by step and explain why each step works: ',
    icon: Calculator,
  },
  {
    title: 'Create revision notes.',
    prompt:
      'Create crisp, exam-ready revision notes with key formulas and common mistakes for: ',
    icon: BookOpen,
  },
  {
    title: 'Prepare me for an exam.',
    prompt:
      'Help me prepare for an upcoming exam with high-yield questions and a study plan for: ',
    icon: GraduationCap,
  },
];

function ConanLogoMark({ className = 'h-6 w-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
      <circle cx="16" cy="16" r="13.5" stroke="currentColor" strokeOpacity="0.24" />
      <ellipse
        cx="16"
        cy="16"
        rx="13.5"
        ry="5.2"
        transform="rotate(-24 16 16)"
        stroke="#93c5fd"
        strokeOpacity="0.88"
        strokeWidth="1.25"
      />
      <circle cx="16" cy="16" r="4.5" fill="currentColor" />
      <circle cx="26.2" cy="11.4" r="1.7" fill="#a78bfa" />
    </svg>
  );
}

interface ConanChatWorkspaceProps {
  user: User;
  profile: ConanProfile;
  onGoHome: () => void;
  onSignedOut: () => void;
}

export function ConanChatWorkspace({
  user,
  profile,
  onGoHome,
  onSignedOut,
}: ConanChatWorkspaceProps) {
  const [sidebarOpen, setSidebarOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true,
  );
  const [conversations, setConversations] = useState<ConanConversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ConanMessage[]>([]);
  const [searchQuery, setSearchQuery] = useState('');

  const [models, setModels] = useState<ConanModelOption[]>(DEFAULT_MODEL_OPTIONS);
  const [selectedModel, setSelectedModel] = useState<ConanModelId>(
    profile.preferredModel === 'gemini-3.1-flash-lite' ? 'gemini-3.1-flash-lite' : 'conan-auto',
  );

  const [inputText, setInputText] = useState('');
  const [attachment, setAttachment] = useState<ConanAttachment | null>(null);
  const [attachmentError, setAttachmentError] = useState('');

  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingContent, setStreamingContent] = useState('');
  const [regeneratingMsgId, setRegeneratingMsgId] = useState<string | null>(null);
  const [chatError, setChatError] = useState('');
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);

  const [editingConvId, setEditingConvId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [confirmDeleteConvId, setConfirmDeleteConvId] = useState<string | null>(null);
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [billingModalOpen, setBillingModalOpen] = useState(false);
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [billingAccount, setBillingAccount] = useState<ConanBillingAccount | null>(null);
  const [effectivePlanId, setEffectivePlanId] = useState<PlanTierId>('free');
  const [latestPendingTx, setLatestPendingTx] = useState<ConanPaymentTransaction | null>(null);
  const [expiryNotice, setExpiryNotice] = useState('');

  const abortControllerRef = useRef<AbortController | null>(null);
  const lastFailedAttachmentRef = useRef<ConanAttachment | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const isAdminUser =
    Boolean(user.emailVerified) &&
    (user.email || '').toLowerCase() === 'mallickhimanshusekhar1@gmail.com';

  useEffect(() => {
    setSelectedModel(profile.preferredModel || 'conan-auto');
  }, [profile.preferredModel]);

  useEffect(() => {
    void fetchAvailableModels().then((res) => {
      setModels(res.models);
    });
  }, []);

  useEffect(() => {
    let active = true;
    void ensureConanBillingAccount(user.uid).catch(() => undefined);
    const unsub = subscribeConanBillingAccount(
      user.uid,
      (account) => {
        if (!active) return;
        setBillingAccount(account);
        if (!account) {
          setEffectivePlanId('free');
          return;
        }
        if (account.entitlementToken) {
          void syncServerBillingStatus(account.entitlementToken)
            .then((statusRes) => {
              if (!active) return;
              setEffectivePlanId(statusRes.planId);
              if (statusRes.status === 'expired' && account.planId !== 'free') {
                setExpiryNotice(
                  'Your 7-day trial or pass has ended. You have been smoothly switched back to Free Starter with zero charges.',
                );
                void updateConanBillingAccount(user.uid, {
                  planId: 'free',
                  status: 'expired',
                  entitlementToken: '',
                }).catch(() => undefined);
              }
            })
            .catch(() => {
              if (active) setEffectivePlanId('free');
            });
        } else {
          setEffectivePlanId('free');
        }
      },
      () => undefined,
    );
    return () => {
      active = false;
      unsub();
    };
  }, [user.uid]);

  useEffect(() => {
    const unsub = subscribeUserTransactions(
      user.uid,
      (txList) => {
        const pending =
          txList.find((tx) => tx.status === 'pending_verification' || tx.status === 'created') ||
          null;
        setLatestPendingTx(pending);
      },
      () => undefined,
    );
    return () => unsub();
  }, [user.uid]);

  // Subscribe to user's private conversations
  useEffect(() => {
    const unsub = subscribeUserConversations(
      user.uid,
      (list) => {
        setConversations(list);
      },
      (err) => {
        setChatError(formatFirestoreErrorForUi(err, 'Unable to load conversation history.'));
      },
    );
    return () => unsub();
  }, [user.uid]);

  // Subscribe to active conversation messages
  useEffect(() => {
    if (!activeConversationId) {
      setMessages([]);
      return;
    }
    const unsub = subscribeConversationMessages(
      user.uid,
      activeConversationId,
      (list) => {
        setMessages(list);
      },
      (err) => {
        setChatError(formatFirestoreErrorForUi(err, 'Unable to load messages for this chat.'));
      },
    );
    return () => unsub();
  }, [user.uid, activeConversationId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, streamingContent, isStreaming]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [inputText]);

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.lastMessagePreview.toLowerCase().includes(q),
    );
  }, [conversations, searchQuery]);

  const themeClasses = useMemo(() => {
    switch (profile.themePreference) {
      case 'obsidian':
        return {
          root: 'bg-[#040406]',
          sidebar: 'bg-[#09090d]',
          surface: 'bg-[#101116]',
        };
      case 'graphite':
        return {
          root: 'bg-[#0c0e14]',
          sidebar: 'bg-[#11141d]',
          surface: 'bg-[#171b26]',
        };
      default:
        return {
          root: 'bg-[#060810]',
          sidebar: 'bg-[#090c16]',
          surface: 'bg-[#0f1320]',
        };
    }
  }, [profile.themePreference]);

  const handleNewChat = useCallback(() => {
    if (isStreaming) {
      abortControllerRef.current?.abort();
      setIsStreaming(false);
      setStreamingContent('');
    }
    setActiveConversationId(null);
    setMessages([]);
    setChatError('');
    setAttachment(null);
    setInputText('');
    if (window.innerWidth < 1024) setSidebarOpen(false);
    textareaRef.current?.focus();
  }, [isStreaming]);

  const handleSelectConversation = (convId: string) => {
    if (isStreaming) {
      abortControllerRef.current?.abort();
      setIsStreaming(false);
      setStreamingContent('');
    }
    setActiveConversationId(convId);
    setChatError('');
    setConfirmDeleteConvId(null);
    if (window.innerWidth < 1024) setSidebarOpen(false);
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    setAttachmentError('');
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const allowedImageTypes = new Set(['image/png', 'image/jpeg', 'image/webp']);
    const isTextLike =
      file.type.startsWith('text/') ||
      /\.(txt|md|csv|json)$/i.test(file.name);

    if (allowedImageTypes.has(file.type)) {
      if (file.size > 4 * 1024 * 1024) {
        setAttachmentError('Please choose an image smaller than 4 MB.');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result || '');
        const commaIdx = result.indexOf(',');
        const base64 = commaIdx >= 0 ? result.slice(commaIdx + 1) : result;
        setAttachment({
          kind: 'image',
          name: file.name,
          mimeType: file.type,
          data: base64,
          previewUrl: result,
        });
      };
      reader.readAsDataURL(file);
      return;
    }

    if (isTextLike) {
      if (file.size > 200 * 1024) {
        setAttachmentError('Please choose a text study file under 200 KB.');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const text = String(reader.result || '').slice(0, 12000);
        setAttachment({
          kind: 'text',
          name: file.name,
          mimeType: file.type || 'text/plain',
          data: text,
        });
      };
      reader.readAsText(file);
      return;
    }

    setAttachmentError(
      'Supported attachments: PNG, JPEG, WebP images or TXT/MD/CSV study files.',
    );
  };

  const runAssistantTurn = async (params: {
    conversationId: string;
    historyForAi: Array<{ role: 'user' | 'assistant'; content: string }>;
    nextCount: number;
    currentAttachment?: ConanAttachment | null;
    replaceMessageId?: string;
  }) => {
    const controller = new AbortController();
    abortControllerRef.current = controller;
    setIsStreaming(true);
    setStreamingContent('');
    setRegeneratingMsgId(params.replaceMessageId ?? null);
    setChatError('');

    try {
      const result = await streamConanChatReply({
        messages: params.historyForAi,
        selectedClass: profile.selectedClass,
        board: profile.board,
        model: selectedModel,
        entitlementToken: billingAccount?.entitlementToken,
        attachment: params.currentAttachment,
        regenerate: Boolean(params.replaceMessageId),
        signal: controller.signal,
        onDelta: (_delta, accumulated) => {
          setStreamingContent(accumulated);
        },
      });

      lastFailedAttachmentRef.current = null;
      if (params.replaceMessageId) {
        await replaceAssistantMessage({
          uid: user.uid,
          conversationId: params.conversationId,
          previousMessageId: params.replaceMessageId,
          content: result.text,
          model: result.model,
          selectedClass: profile.selectedClass,
          nextMessageCount: params.nextCount,
        });
      } else {
        await appendMessageToConversation({
          uid: user.uid,
          conversationId: params.conversationId,
          role: 'assistant',
          content: result.text,
          model: result.model,
          selectedClass: profile.selectedClass,
          nextMessageCount: params.nextCount,
        });
      }

      if (result.usage) {
        const today = new Date().toISOString().slice(0, 10);
        const nextDailyUsed =
          typeof result.dailyTurnsUsed === 'number'
            ? result.dailyTurnsUsed
            : (billingAccount?.dailyResetDate === today ? (billingAccount?.dailyTurnsUsed ?? 0) : 0) + 1;

        void recordAiUsageLog({
          uid: user.uid,
          requestId: result.requestId || `req_${Date.now().toString(36)}`,
          modelUsed: result.model,
          taskCategory: result.task || 'GENERAL_CONVERSATION',
          complexity: result.complexity || 'medium',
          promptTokens: result.usage.promptTokens,
          cachedInputTokens: result.usage.cachedInputTokens,
          outputTokens: result.usage.outputTokens,
          thoughtsTokens: result.usage.thoughtsTokens,
          totalTokens: result.usage.totalTokens,
          estimatedCostUsd: result.estimatedCostUsd ?? 0,
          estimatedCostInr: result.estimatedCostInr ?? 0,
          cacheHit: Boolean(result.cacheHit),
          planId: result.planId || effectivePlanId,
        }).catch(() => undefined);

        void updateConanBillingAccount(user.uid, {
          dailyTurnsUsed: nextDailyUsed,
          dailyResetDate: today,
          periodTurnsUsed: (billingAccount?.periodTurnsUsed ?? 0) + 1,
        }).catch(() => undefined);
      }
    } catch (err) {
      if ((err as Error).name === 'AbortError') {
        return;
      }
      lastFailedAttachmentRef.current = params.currentAttachment ?? null;
      setChatError(
        formatFirestoreErrorForUi(err, 'Unable to complete response. Please retry.'),
      );
    } finally {
      setIsStreaming(false);
      setStreamingContent('');
      setRegeneratingMsgId(null);
      abortControllerRef.current = null;
    }
  };

  const handleSend = async (overrideText?: string) => {
    if (isStreaming) return;
    const previousInput = overrideText ?? inputText;
    const raw = previousInput.trim();
    if (!raw && !attachment) return;

    const promptToSend = raw || `Please analyze the attached file (${attachment?.name}).`;
    const activeAtt = attachment;

    setInputText('');
    setAttachment(null);
    setAttachmentError('');
    setChatError('');

    let persistedUserTurn = false;
    try {
      let convId = activeConversationId;
      let priorHistory: Array<{ role: 'user' | 'assistant'; content: string }> = messages.map(
        (m) => ({
          role: m.role,
          content: m.content,
        }),
      );
      let currentCount = messages.length;

      if (!convId) {
        const created = await createConversationWithUserMessage({
          uid: user.uid,
          userText: promptToSend,
          selectedClass: profile.selectedClass,
          model: selectedModel,
          attachmentName: activeAtt?.name,
        });
        convId = created.conversation.id;
        setActiveConversationId(convId);
        priorHistory = [{ role: 'user', content: promptToSend }];
        currentCount = 1;
      } else {
        await appendMessageToConversation({
          uid: user.uid,
          conversationId: convId,
          role: 'user',
          content: promptToSend,
          model: selectedModel,
          selectedClass: profile.selectedClass,
          nextMessageCount: currentCount + 1,
          attachmentName: activeAtt?.name,
        });
        priorHistory = [...priorHistory, { role: 'user', content: promptToSend }];
        currentCount += 1;
      }
      persistedUserTurn = true;

      await runAssistantTurn({
        conversationId: convId,
        historyForAi: priorHistory,
        nextCount: currentCount + 1,
        currentAttachment: activeAtt,
      });
    } catch (err) {
      if (!persistedUserTurn) {
        setInputText(previousInput);
        setAttachment(activeAtt);
      }
      setChatError(formatFirestoreErrorForUi(err, 'Could not send message.'));
    }
  };

  const handleRegenerate = async (assistantMessage: ConanMessage) => {
    if (isStreaming || !activeConversationId) return;
    const msgIdx = messages.findIndex((m) => m.id === assistantMessage.id);
    if (msgIdx <= 0) return;

    const historyUpToPrompt = messages
      .slice(0, msgIdx)
      .map((m) => ({ role: m.role, content: m.content }));

    try {
      await runAssistantTurn({
        conversationId: activeConversationId,
        historyForAi: historyUpToPrompt,
        nextCount: messages.length,
        replaceMessageId: assistantMessage.id,
      });
    } catch (err) {
      setChatError(formatFirestoreErrorForUi(err, 'Could not regenerate response.'));
    }
  };

  const handleCopyResponse = async (msgId: string, content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedMsgId(msgId);
      setTimeout(() => setCopiedMsgId(null), 1800);
    } catch {
      // Clipboard blocked cleanly ignored
    }
  };

  const handleSaveRename = async (convId: string) => {
    const clean = editingTitle.trim();
    setEditingConvId(null);
    if (!clean) return;
    try {
      await renameConversation(convId, clean);
    } catch (err) {
      setChatError(formatFirestoreErrorForUi(err, 'Could not rename conversation.'));
    }
  };

  const handleConfirmDeleteConversation = async (convId: string) => {
    try {
      await deleteConversation(user.uid, convId);
      setConfirmDeleteConvId(null);
      if (activeConversationId === convId) {
        setActiveConversationId(null);
        setMessages([]);
      }
    } catch (err) {
      setChatError(formatFirestoreErrorForUi(err, 'Could not delete conversation.'));
    }
  };

  const handleInputKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  const handleModelSwitch = async (nextModel: ConanModelId) => {
    setSelectedModel(nextModel);
    try {
      await updateConanProfile(user.uid, { preferredModel: nextModel });
    } catch {
      // Preference still applies for this session
    }
  };

  const activePlanMeta =
    FALLBACK_PLANS.find((p) => p.id === effectivePlanId) || FALLBACK_PLANS[0];
  const todayUtcDate = new Date().toISOString().slice(0, 10);
  const dailyTurnsUsedToday =
    billingAccount?.dailyResetDate === todayUtcDate ? (billingAccount?.dailyTurnsUsed ?? 0) : 0;
  const dailyTurnsRemaining = Math.max(
    0,
    activePlanMeta.dailyTurnLimit - dailyTurnsUsedToday,
  );

  const activeValidityTrack = useMemo(() => {
    const startIso =
      effectivePlanId === 'trial'
        ? billingAccount?.trialStartsAtIso
        : activePlanMeta.isPaidPlan
          ? billingAccount?.planStartsAtIso
          : undefined;
    const expiryIso =
      effectivePlanId === 'trial'
        ? billingAccount?.trialExpiresAtIso
        : activePlanMeta.isPaidPlan
          ? billingAccount?.planExpiresAtIso
          : undefined;
    if (!expiryIso) return null;
    const endMs = Date.parse(expiryIso);
    const nowMs = Date.now();
    if (!Number.isFinite(endMs) || endMs <= nowMs) return null;
    const daysLeft = Math.max(1, Math.ceil((endMs - nowMs) / (1000 * 60 * 60 * 24)));
    const startMs = startIso ? Date.parse(startIso) : endMs - (activePlanMeta.durationDays || 28) * 86400000;
    const totalMs = Math.max(86400000, endMs - startMs);
    const elapsedMs = Math.max(0, Math.min(totalMs, nowMs - startMs));
    const totalDays = Math.max(1, Math.round(totalMs / 86400000));
    const pct = Math.min(100, Math.max(6, Math.round((elapsedMs / totalMs) * 100)));
    return { daysLeft, totalDays, pct };
  }, [effectivePlanId, billingAccount, activePlanMeta]);

  const userInitial = (profile.displayName || profile.email || 'S').slice(0, 1).toUpperCase();

  return (
    <div className={`flex h-dvh w-full overflow-hidden text-[#f5f7ff] ${themeClasses.root}`}>
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
          className="fixed inset-0 z-30 bg-black/65 backdrop-blur-xs lg:hidden"
        />
      )}

      {/* LEFT SIDEBAR */}
      <aside
        aria-label="Chat history sidebar"
        className={`fixed inset-y-0 left-0 z-40 flex w-72 shrink-0 flex-col border-r border-white/10 transition-all duration-300 lg:static ${themeClasses.sidebar} ${
          sidebarOpen ? 'translate-x-0 lg:w-72' : '-translate-x-full lg:w-0 lg:overflow-hidden lg:border-r-0'
        }`}
      >
        <div className="flex h-14 items-center justify-between border-b border-white/8 px-4">
          <div className="flex items-center gap-2.5">
            <ConanLogoMark className="h-6 w-6 text-white" />
            <span className="font-display text-sm font-semibold tracking-[0.2em] text-white">
              CONAN AI
            </span>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-white/8 hover:text-white lg:hidden"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-3">
          <button
            type="button"
            onClick={handleNewChat}
            className="flex min-h-[42px] w-full items-center justify-between rounded-xl border border-white/15 bg-white/[0.04] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:border-indigo-300/40 hover:bg-white/[0.08]"
          >
            <span className="flex items-center gap-2">
              <Plus className="h-4 w-4 text-indigo-300" aria-hidden="true" />
              <span>New Chat</span>
            </span>
            <span className="font-mono-tabular text-[10px] text-slate-400">Study</span>
          </button>

          {/* Search chat history */}
          <div className="relative mt-2.5">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-500"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search chat history..."
              aria-label="Search chat history"
              className="w-full rounded-xl border border-white/10 bg-black/25 py-2 pr-3 pl-8 text-xs text-slate-200 placeholder:text-slate-500 focus:border-indigo-400/60 focus:outline-none"
            />
          </div>
        </div>

        {/* Recent Conversations */}
        <div className="flex-1 overflow-y-auto px-2.5 py-1">
          <p className="px-2 pb-2 text-[10px] font-semibold tracking-[0.18em] text-slate-500 uppercase">
            Recent Conversations
          </p>

          {filteredConversations.length === 0 ? (
            <p className="px-2 py-4 text-xs text-slate-500">
              {searchQuery ? 'No matching chats found.' : 'Your study chats will appear here.'}
            </p>
          ) : (
            <ul className="space-y-1">
              {filteredConversations.map((conv) => {
                const isActive = conv.id === activeConversationId;
                const isEditing = editingConvId === conv.id;
                const isConfirmDelete = confirmDeleteConvId === conv.id;

                return (
                  <li key={conv.id} className="group relative">
                    {isEditing ? (
                      <div className="flex items-center gap-1 rounded-xl border border-indigo-400/50 bg-white/[0.06] px-2 py-1.5">
                        <input
                          type="text"
                          autoFocus
                          maxLength={120}
                          value={editingTitle}
                          onChange={(e) => setEditingTitle(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') void handleSaveRename(conv.id);
                            if (e.key === 'Escape') setEditingConvId(null);
                          }}
                          className="w-full bg-transparent text-xs text-white focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => void handleSaveRename(conv.id)}
                          aria-label="Save conversation name"
                          className="rounded p-1 text-indigo-300 hover:bg-white/10"
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    ) : isConfirmDelete ? (
                      <div className="rounded-xl border border-rose-400/35 bg-rose-500/10 p-2 text-[11px] text-rose-100">
                        <p className="truncate">Delete "{conv.title}"?</p>
                        <div className="mt-1.5 flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleConfirmDeleteConversation(conv.id)}
                            className="rounded bg-rose-400 px-2 py-1 font-semibold text-black hover:bg-rose-300"
                          >
                            Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteConvId(null)}
                            className="rounded border border-white/15 px-2 py-1 text-slate-200 hover:bg-white/10"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div
                        className={`flex items-center justify-between rounded-xl px-2.5 py-2 transition-colors ${
                          isActive
                            ? 'bg-white/10 text-white'
                            : 'text-slate-300 hover:bg-white/[0.05] hover:text-white'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleSelectConversation(conv.id)}
                          className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                        >
                          <MessageSquare
                            className={`h-3.5 w-3.5 shrink-0 ${
                              isActive ? 'text-indigo-300' : 'text-slate-500'
                            }`}
                            aria-hidden="true"
                          />
                          <span className="truncate text-xs font-medium">{conv.title}</span>
                        </button>

                        <div className="ml-1 flex shrink-0 items-center gap-0.5 opacity-100 transition-opacity lg:opacity-0 lg:group-hover:opacity-100">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingConvId(conv.id);
                              setEditingTitle(conv.title);
                            }}
                            aria-label={`Rename ${conv.title}`}
                            className="rounded p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
                          >
                            <Pencil className="h-3 w-3" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteConvId(conv.id)}
                            aria-label={`Delete ${conv.title}`}
                            className="rounded p-1.5 text-slate-400 hover:bg-rose-500/20 hover:text-rose-200"
                          >
                            <Trash2 className="h-3 w-3" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Live Plan & Payment Track Card */}
        <div className="border-t border-white/8 px-3 pt-3">
          <button
            type="button"
            onClick={() => setBillingModalOpen(true)}
            className="w-full rounded-xl border border-indigo-400/25 bg-indigo-500/[0.08] p-3 text-left transition-colors hover:border-indigo-300/45 hover:bg-indigo-500/[0.14]"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-xs font-semibold text-white">
                {activePlanMeta.shortName}
              </span>
              {latestPendingTx ? (
                <span className="inline-flex items-center gap-1 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-200">
                  <Clock className="h-2.5 w-2.5" aria-hidden="true" />
                  UPI Pending
                </span>
              ) : activeValidityTrack ? (
                <span className="font-mono-tabular text-[11px] font-semibold text-emerald-300">
                  {activeValidityTrack.daysLeft}d left
                </span>
              ) : (
                <span className="text-[10px] font-semibold text-indigo-300">
                  ₹50 / 28d
                </span>
              )}
            </div>

            {latestPendingTx ? (
              <p className="mt-1.5 truncate font-mono-tabular text-[10px] text-amber-100/90">
                ₹{latestPendingTx.amountInr} · UTR {latestPendingTx.upiReferenceId}
              </p>
            ) : activeValidityTrack ? (
              <div className="mt-2">
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-emerald-400"
                    style={{ width: `${activeValidityTrack.pct}%` }}
                  />
                </div>
                <p className="mt-1.5 font-mono-tabular text-[10px] text-slate-400">
                  {dailyTurnsRemaining}/{activePlanMeta.dailyTurnLimit} turns today · Track plan
                </p>
              </div>
            ) : (
              <p className="mt-1 font-mono-tabular text-[10px] text-slate-400">
                {dailyTurnsRemaining}/{activePlanMeta.dailyTurnLimit} turns left today · View plans
              </p>
            )}
          </button>
        </div>

        {/* Account Section at Bottom */}
        <div className="border-t border-white/10 p-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setAccountModalOpen(true)}
              className="flex min-h-[46px] min-w-0 flex-1 items-center gap-2.5 rounded-xl border border-transparent px-2.5 py-2 text-left transition-colors hover:border-white/10 hover:bg-white/[0.05]"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-indigo-300/35 bg-indigo-500/20 text-xs font-semibold text-indigo-100">
                {userInitial}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-white">
                  {profile.displayName}
                </p>
                <p className="truncate text-[11px] text-slate-400">
                  {profile.selectedClass} · {profile.board}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setAccountModalOpen(true)}
              aria-label="Open settings"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 text-slate-300 transition-colors hover:border-white/25 hover:bg-white/[0.06] hover:text-white"
            >
              <Settings className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </aside>

      {/* MAIN CHAT PANEL */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="flex h-14 shrink-0 items-center justify-between border-b border-white/8 px-3 sm:px-5">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setSidebarOpen((prev) => !prev)}
              aria-label={sidebarOpen ? 'Close sidebar' : 'Open sidebar'}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 text-slate-300 transition-colors hover:border-white/25 hover:bg-white/[0.06] hover:text-white"
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </button>

            <div className="flex items-center gap-2">
              <ConanLogoMark className="h-5 w-5 text-white lg:hidden" />
              <span className="font-display text-sm font-semibold tracking-[0.18em] text-white">
                CONAN AI
              </span>
            </div>

            <select
              aria-label="Select AI Model"
              value={selectedModel}
              onChange={(e) => void handleModelSwitch(e.target.value as ConanModelId)}
              className="ml-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-xs font-medium text-slate-200 focus:border-indigo-400/60 focus:outline-none"
            >
              {models.map((m) => (
                <option key={m.id} value={m.id} className="bg-[#0b0e17] text-white">
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            {isAdminUser && (
              <button
                type="button"
                onClick={() => setAdminModalOpen(true)}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-amber-300/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] font-medium text-amber-200 transition-colors hover:border-amber-300/50 hover:bg-amber-500/20"
              >
                <Shield className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden md:inline">Admin</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setBillingModalOpen(true)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-indigo-300/30 bg-indigo-500/12 px-2.5 py-1.5 text-[11px] font-medium text-indigo-100 transition-colors hover:border-indigo-300/55 hover:bg-indigo-500/20"
            >
              <CreditCard className="h-3.5 w-3.5 text-indigo-300" aria-hidden="true" />
              <span>{activePlanMeta.shortName}</span>
              {latestPendingTx ? (
                <span className="hidden text-amber-200 sm:inline">· UPI Pending</span>
              ) : activeValidityTrack ? (
                <span className="hidden font-mono-tabular text-emerald-300 sm:inline">
                  · {activeValidityTrack.daysLeft}d left
                </span>
              ) : null}
              <span className="hidden font-mono-tabular text-indigo-300 md:inline">
                · {dailyTurnsRemaining} left
              </span>
            </button>

            <button
              type="button"
              onClick={() => setAccountModalOpen(true)}
              className="hidden min-h-[36px] items-center rounded-full border border-white/12 bg-white/[0.04] px-3 text-[11px] font-medium text-slate-200 transition-colors hover:border-white/25 sm:inline-flex"
            >
              {profile.selectedClass}
            </button>

            <button
              type="button"
              onClick={onGoHome}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.03] px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-white/25 hover:text-white"
            >
              <Home className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Galaxy Home</span>
            </button>
          </div>
        </header>

        {expiryNotice && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-400/25 bg-amber-500/10 px-4 py-2 text-xs text-amber-100">
            <span>{expiryNotice}</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setBillingModalOpen(true)}
                className="rounded-lg bg-amber-300 px-2.5 py-1 text-[11px] font-semibold text-slate-950 hover:bg-amber-200"
              >
                View Plans
              </button>
              <button
                type="button"
                onClick={() => setExpiryNotice('')}
                aria-label="Dismiss notice"
                className="rounded p-1 text-amber-200 hover:bg-white/10"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Scrollable Conversation Area */}
        <main className="flex-1 overflow-y-auto px-3 py-6 sm:px-6">
          <div className="mx-auto flex w-full max-w-3xl flex-col">
            {messages.length === 0 && !isStreaming ? (
              <div className="my-auto flex flex-col items-center py-10 text-center sm:py-16">
                <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-white/14 bg-white/[0.04] shadow-[0_0_32px_rgba(124,107,242,0.2)]">
                  <ConanLogoMark className="h-8 w-8 text-white" />
                </div>

                <h1 className="font-display text-2xl font-semibold tracking-tight text-white sm:text-4xl">
                  What are we learning today?
                </h1>
                <p className="mt-2.5 text-sm text-slate-400 sm:text-base">
                  Your personal AI study companion.
                </p>

                <div className="mt-8 grid w-full grid-cols-1 gap-3 sm:mt-10 sm:grid-cols-2">
                  {WELCOME_SUGGESTIONS.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.title}
                        type="button"
                        onClick={() => {
                          setInputText(item.prompt);
                          textareaRef.current?.focus();
                        }}
                        className={`flex min-h-[72px] items-start gap-3.5 rounded-2xl border border-white/10 p-4 text-left transition-all hover:-translate-y-0.5 hover:border-indigo-300/35 hover:bg-white/[0.06] ${themeClasses.surface}`}
                      >
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-indigo-300">
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <div>
                          <p className="text-sm font-medium text-white">{item.title}</p>
                          <p className="mt-1 text-xs text-slate-400">
                            Tailored for {profile.selectedClass} ({profile.board})
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="space-y-6 pb-4">
                {messages.map((msg, idx) => {
                  if (msg.id === regeneratingMsgId) {
                    return null;
                  }
                  const isUser = msg.role === 'user';
                  const isLastAssistant =
                    !isUser &&
                    idx === messages.length - 1 &&
                    !isStreaming;

                  if (isUser) {
                    return (
                      <div key={msg.id} className="flex justify-end">
                        <div className="max-w-[85%] rounded-2xl border border-white/12 bg-white/[0.08] px-4 py-3 text-sm leading-relaxed text-white sm:max-w-[75%]">
                          {msg.attachmentName && (
                            <div className="mb-2 inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-black/30 px-2.5 py-1 text-[11px] text-indigo-200">
                              <FileText className="h-3 w-3" aria-hidden="true" />
                              <span className="truncate">{msg.attachmentName}</span>
                            </div>
                          )}
                          <p className="whitespace-pre-wrap">{msg.content}</p>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div key={msg.id} className="flex items-start gap-3.5">
                      <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-indigo-300/25 bg-indigo-500/10">
                        <ConanLogoMark className="h-4 w-4 text-white" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <ConanMarkdownRenderer content={msg.content} />
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void handleCopyResponse(msg.id, msg.content)}
                            className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11px] font-medium text-slate-300 transition-colors hover:border-white/25 hover:text-white"
                          >
                            {copiedMsgId === msg.id ? (
                              <>
                                <Check className="h-3 w-3 text-indigo-300" aria-hidden="true" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" aria-hidden="true" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>

                          {isLastAssistant && (
                            <button
                              type="button"
                              onClick={() => void handleRegenerate(msg)}
                              className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11px] font-medium text-slate-300 transition-colors hover:border-indigo-300/35 hover:text-white"
                            >
                              <RefreshCw className="h-3 w-3" aria-hidden="true" />
                              <span>Regenerate</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}

                {isStreaming && (
                  <div className="flex items-start gap-3.5">
                    <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-indigo-300/35 bg-indigo-500/15">
                      <ConanLogoMark className="h-4 w-4 text-white" />
                    </div>
                    <div className="min-w-0 flex-1">
                      {streamingContent ? (
                        <ConanMarkdownRenderer content={streamingContent} />
                      ) : (
                        <div className="flex items-center gap-2 py-2 text-xs text-slate-400">
                          <span className="h-2 w-2 animate-bounce rounded-full bg-indigo-300" />
                          <span className="h-2 w-2 animate-bounce rounded-full bg-indigo-300 [animation-delay:120ms]" />
                          <span className="h-2 w-2 animate-bounce rounded-full bg-indigo-300 [animation-delay:240ms]" />
                          <span className="ml-1">CONAN AI is thinking...</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {chatError && (
                  <div
                    role="alert"
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-100"
                  >
                    <span>{chatError}</span>
                    {messages.length > 0 && messages[messages.length - 1]?.role === 'user' && (
                      <button
                        type="button"
                        onClick={() => {
                          if (!activeConversationId) return;
                          void runAssistantTurn({
                            conversationId: activeConversationId,
                            historyForAi: messages.map((m) => ({
                              role: m.role,
                              content: m.content,
                            })),
                            nextCount: messages.length + 1,
                            currentAttachment: lastFailedAttachmentRef.current,
                          });
                        }}
                        className="rounded-lg border border-rose-300/40 bg-rose-400/15 px-3 py-1.5 font-semibold text-white hover:bg-rose-400/25"
                      >
                        Retry
                      </button>
                    )}
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>
            )}
          </div>
        </main>

        {/* Bottom Chat Input Composer */}
        <div className="shrink-0 px-3 pt-2 pb-4 sm:px-6 sm:pb-6">
          <div className="mx-auto max-w-3xl">
            {attachmentError && (
              <p className="mb-2 text-xs text-rose-300">{attachmentError}</p>
            )}

            {attachment && (
              <div className="mb-2 inline-flex max-w-full items-center gap-2.5 rounded-xl border border-indigo-300/30 bg-indigo-500/10 px-3 py-2 text-xs text-indigo-100">
                {attachment.kind === 'image' && attachment.previewUrl ? (
                  <img
                    src={attachment.previewUrl}
                    alt={attachment.name}
                    className="h-8 w-8 rounded object-cover"
                  />
                ) : (
                  <FileText className="h-4 w-4 shrink-0 text-indigo-300" aria-hidden="true" />
                )}
                <span className="truncate font-medium">{attachment.name}</span>
                <button
                  type="button"
                  onClick={() => setAttachment(null)}
                  aria-label="Remove attachment"
                  className="rounded p-1 text-slate-300 hover:bg-white/10 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            )}

            <div
              className={`flex items-end gap-2 rounded-3xl border border-white/14 px-3 py-2.5 shadow-[0_12px_40px_rgba(0,0,0,0.45)] focus-within:border-indigo-400/55 ${themeClasses.surface}`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,.txt,.md,.csv,.json"
                onChange={handleFileChange}
                className="hidden"
              />

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isStreaming}
                aria-label="Attach image or document"
                title="Attach image or study notes"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-white/8 hover:text-white disabled:opacity-40"
              >
                <Paperclip className="h-4 w-4" aria-hidden="true" />
              </button>

              <textarea
                ref={textareaRef}
                rows={1}
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={handleInputKeyDown}
                placeholder="Ask CONAN AI anything..."
                aria-label="Ask CONAN AI anything"
                className="max-h-44 flex-1 resize-none bg-transparent py-2 text-sm leading-relaxed text-white placeholder:text-slate-500 focus:outline-none sm:text-[15px]"
              />

              {isStreaming ? (
                <button
                  type="button"
                  onClick={() => {
                    abortControllerRef.current?.abort();
                    setIsStreaming(false);
                  }}
                  aria-label="Stop generating"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-[#05060b] transition-colors hover:bg-slate-200"
                >
                  <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleSend()}
                  disabled={!inputText.trim() && !attachment}
                  aria-label="Send message"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-[#05060b] transition-all hover:bg-indigo-100 disabled:bg-white/15 disabled:text-slate-500"
                >
                  <ArrowUp className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>

            <p className="mt-2 text-center text-[11px] text-slate-500">
              CONAN AI explains concepts for {profile.selectedClass}. Verify critical exam formulas with your textbook.
            </p>
          </div>
        </div>
      </div>

      {/* Account & Settings Modal */}
      <AccountMenuModal
        open={accountModalOpen}
        user={user}
        profile={profile}
        models={models}
        activePlanLabel={activePlanMeta.name}
        onOpenBilling={() => setBillingModalOpen(true)}
        onClose={() => setAccountModalOpen(false)}
        onSignedOut={() => {
          setAccountModalOpen(false);
          onSignedOut();
        }}
        onClearedConversations={() => {
          setActiveConversationId(null);
          setMessages([]);
        }}
      />

      {/* User Plans & Google Pay Billing Dashboard */}
      <BillingDashboardModal
        open={billingModalOpen}
        user={user}
        billingAccount={billingAccount}
        effectivePlanId={effectivePlanId}
        onClose={() => setBillingModalOpen(false)}
      />

      {/* Admin Revenue & AI Cost Analytics Dashboard */}
      {isAdminUser && (
        <AdminAnalyticsModal
          open={adminModalOpen}
          onClose={() => setAdminModalOpen(false)}
        />
      )}
    </div>
  );
}
