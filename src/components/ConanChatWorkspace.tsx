import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
} from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowDown,
  BookOpen,
  Calculator,
  Check,
  Clock,
  GraduationCap,
  Home,
  ImagePlus,
  Lightbulb,
  LogIn,
  Menu,
  MessageSquare,
  Pencil,
  Plus,
  Search,
  Settings,
  ShieldAlert,
  Sparkles,
  Star,
  Trash2,
  Trophy,
  Wand2,
  X,
} from 'lucide-react';
import {
  FALLBACK_PLANS,
  syncServerBillingStatus,
} from '../lib/conanBillingClient';
import {
  DEFAULT_MODEL_OPTIONS,
  fetchAvailableModels,
  fetchGuestQuotaStatus,
  streamConanChatReply,
  type GuestQuotaStatus,
} from '../lib/conanChatClient';
import {
  appendMessageToConversation,
  createConversationWithUserMessage,
  createOptimisticId,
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
  ConanStudentHubAccount,
  IstWeekInfo,
  PlanTierId,
  SubscriptionBadgeTier,
} from '../types/conan';
import {
  awardStarsOnServer,
  deriveStarBadgeTier,
  ensureStudentHubAccount,
  getClientIstWeekInfo,
  isLeaderboardClassLevel,
  resolveHigherBadgeTier,
  subscribeStudentHubAccount,
  syncStudentHubWithServer,
  updateStudentHubAccount,
  upsertWeeklyLeaderboardEntry,
} from '../lib/studentHubClient';
import { AccountMenuModal } from './AccountMenuModal';
import { BillingDashboardModal } from './BillingDashboardModal';
import { ChatComposer, type ChatComposerHandle } from './ChatComposer';
import { ChatMessageRow } from './ChatMessageRow';
import { ConanLogoMark } from './ConanLogoMark';
import { ConanMarkdownRenderer } from './ConanMarkdownRenderer';
import { StudentHubModal } from './StudentHubModal';
import { StudentAvatar, SubscriptionBadge } from './SubscriptionBadge';
import { VisualNotesModal } from './VisualNotesModal';

const WELCOME_SUGGESTIONS = [
  {
    title: 'Explain something simply',
    subtitle: 'Easy words & everyday examples',
    prompt:
      'Explain this topic in very simple, easy-to-understand words with a real-life example: ',
    icon: Lightbulb,
  },
  {
    title: 'Solve a question step by step',
    subtitle: 'Maths, science, or homework help',
    prompt:
      'Solve this question step by step and explain each step clearly: ',
    icon: Calculator,
  },
  {
    title: 'Make quick study notes',
    subtitle: 'Key points & formulas in seconds',
    prompt:
      'Make short, easy-to-read study notes with the most important points for: ',
    icon: BookOpen,
  },
  {
    title: 'Quiz me with 5 questions',
    subtitle: 'Quick practice with simple answers',
    prompt:
      'Give me 5 easy-to-medium practice questions with answers to test my understanding of: ',
    icon: GraduationCap,
  },
];

const STREAM_FLUSH_INTERVAL_MS = 20;

function makePreviewKey(convId: string, attachmentName: string, content: string): string {
  return `${convId}::${attachmentName}::${content.slice(0, 80)}`;
}

interface ConanChatWorkspaceProps {
  user: User | null;
  profile: ConanProfile;
  isGuest?: boolean;
  onRequireAuth?: () => void;
  initialBillingPlanId?: 'plus_monthly' | 'plus_quarterly' | 'pro_yearly' | null;
  onInitialBillingPlanConsumed?: () => void;
  onGoHome: () => void;
  onOpenLearn?: () => void;
  onOpenNeuro?: () => void;
  onSignedOut: () => void;
}

export function ConanChatWorkspace({
  user,
  profile,
  isGuest = false,
  onRequireAuth,
  initialBillingPlanId = null,
  onInitialBillingPlanConsumed,
  onGoHome,
  onOpenLearn,
  onOpenNeuro,
  onSignedOut,
}: ConanChatWorkspaceProps) {
  const [sidebarOpen, setSidebarOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true,
  );
  const [conversations, setConversations] = useState<ConanConversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ConanMessage[]>([]);
  const [searchQuery, setSearchQuery] = useState('');

  const [guestQuota, setGuestQuota] = useState<GuestQuotaStatus>({
    chatTurnsUsed: 0,
    chatTurnLimit: 5,
    chatTurnsRemaining: 5,
    imageGensUsed: 0,
    imageGenLimit: 3,
    imageGensRemaining: 3,
  });

  const [models, setModels] = useState<ConanModelOption[]>(DEFAULT_MODEL_OPTIONS);
  const [selectedModel, setSelectedModel] = useState<ConanModelId>(
    isGuest
      ? 'gemini-3.1-flash-lite'
      : profile.preferredModel === 'gemini-3.1-flash-lite' ||
          profile.preferredModel === 'gemini-4-hydrogen'
        ? profile.preferredModel
        : 'conan-auto',
  );

  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingContent, setStreamingContent] = useState('');
  const [regeneratingMsgId, setRegeneratingMsgId] = useState<string | null>(null);
  const [chatError, setChatError] = useState('');

  const [editingConvId, setEditingConvId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [confirmDeleteConvId, setConfirmDeleteConvId] = useState<string | null>(null);
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [billingModalOpen, setBillingModalOpen] = useState(
    !isGuest && Boolean(initialBillingPlanId),
  );
  const [billingModalPlanId, setBillingModalPlanId] = useState<
    'plus_monthly' | 'plus_quarterly' | 'pro_yearly' | null
  >(isGuest ? null : initialBillingPlanId);
  const [studentHubOpen, setStudentHubOpen] = useState(false);
  const [studentHubInitialTab, setStudentHubInitialTab] = useState<
    'quizzes' | 'leaderboard' | 'customize' | 'stars'
  >('quizzes');
  const [studentHubInitialQuizView, setStudentHubInitialQuizView] = useState<
    'library' | 'ai-generator' | 'dashboard' | 'admin'
  >('library');
  const [billingAccount, setBillingAccount] = useState<ConanBillingAccount | null>(null);
  const [effectivePlanId, setEffectivePlanId] = useState<PlanTierId>('free');
  const [studentHub, setStudentHub] = useState<ConanStudentHubAccount | null>(null);
  const [badgeTier, setBadgeTier] = useState<SubscriptionBadgeTier>('silver');
  const [badgeSignature, setBadgeSignature] = useState<string>('');
  const [weekInfo, setWeekInfo] = useState<IstWeekInfo>(() => getClientIstWeekInfo());
  const [latestPendingTx, setLatestPendingTx] = useState<ConanPaymentTransaction | null>(null);
  const [expiryNotice, setExpiryNotice] = useState('');

  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [showScrollToBottom, setShowScrollToBottom] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<{ src: string; name: string } | null>(null);
  const [sentImagePreviews, setSentImagePreviews] = useState<Record<string, string>>({});
  const [visualNotesOpen, setVisualNotesOpen] = useState(false);
  const [visualNotesTopic, setVisualNotesTopic] = useState('');

  const abortControllerRef = useRef<AbortController | null>(null);
  const lastFailedAttachmentRef = useRef<ConanAttachment | null>(null);
  const composerRef = useRef<ChatComposerHandle>(null);
  const scrollContainerRef = useRef<HTMLElement>(null);
  const isNearBottomRef = useRef(true);
  const lastScrollTopRef = useRef(0);
  const dragDepthRef = useRef(0);
  const pendingLocalMessagesRef = useRef<Map<string, ConanMessage[]>>(new Map());

  // Refs for throttled SSE streaming updates (avoids re-parsing Markdown/KaTeX 60+ times/sec)
  const pendingStreamTextRef = useRef('');
  const streamFlushTimerRef = useRef<number | null>(null);
  const streamFlushRafRef = useRef<number | null>(null);
  const lastStreamFlushAtRef = useRef(0);

  // Refs so callbacks stay referentially stable for memoized child rows & composer
  const messagesRef = useRef<ConanMessage[]>(messages);
  messagesRef.current = messages;
  const activeConversationIdRef = useRef<string | null>(activeConversationId);
  activeConversationIdRef.current = activeConversationId;
  const isStreamingRef = useRef(isStreaming);
  isStreamingRef.current = isStreaming;
  const billingAccountRef = useRef<ConanBillingAccount | null>(billingAccount);
  billingAccountRef.current = billingAccount;
  const effectivePlanIdRef = useRef<PlanTierId>(effectivePlanId);
  effectivePlanIdRef.current = effectivePlanId;
  const studentHubRef = useRef<ConanStudentHubAccount | null>(studentHub);
  studentHubRef.current = studentHub;
  const selectedModelRef = useRef<ConanModelId>(selectedModel);
  selectedModelRef.current = selectedModel;

  const isAdminUser =
    !isGuest &&
    Boolean(user?.emailVerified) &&
    (user?.email || '').toLowerCase() === 'mallickhimanshusekhar1@gmail.com';

  const cancelScheduledStreamFlush = useCallback(() => {
    if (streamFlushTimerRef.current !== null) {
      window.clearTimeout(streamFlushTimerRef.current);
      streamFlushTimerRef.current = null;
    }
    if (streamFlushRafRef.current !== null) {
      cancelAnimationFrame(streamFlushRafRef.current);
      streamFlushRafRef.current = null;
    }
  }, []);

  const scheduleStreamFlush = useCallback(
    (accumulated: string) => {
      pendingStreamTextRef.current = accumulated;
      const now = performance.now();
      const elapsed = now - lastStreamFlushAtRef.current;

      const commit = () => {
        streamFlushTimerRef.current = null;
        streamFlushRafRef.current = requestAnimationFrame(() => {
          streamFlushRafRef.current = null;
          lastStreamFlushAtRef.current = performance.now();
          setStreamingContent(pendingStreamTextRef.current);
        });
      };

      if (lastStreamFlushAtRef.current === 0 || elapsed >= STREAM_FLUSH_INTERVAL_MS) {
        cancelScheduledStreamFlush();
        commit();
      } else if (streamFlushTimerRef.current === null && streamFlushRafRef.current === null) {
        streamFlushTimerRef.current = window.setTimeout(
          commit,
          Math.max(8, STREAM_FLUSH_INTERVAL_MS - elapsed),
        );
      }
    },
    [cancelScheduledStreamFlush],
  );

  useEffect(() => {
    return () => {
      cancelScheduledStreamFlush();
    };
  }, [cancelScheduledStreamFlush]);

  useEffect(() => {
    if (!lightboxImage) return;
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxImage(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxImage]);

  useEffect(() => {
    setSelectedModel(isGuest ? 'gemini-3.1-flash-lite' : profile.preferredModel || 'conan-auto');
  }, [isGuest, profile.preferredModel]);

  useEffect(() => {
    if (!isGuest) return;
    let active = true;
    void fetchGuestQuotaStatus().then((status) => {
      if (active) setGuestQuota(status);
    });
    return () => {
      active = false;
    };
  }, [isGuest]);

  useEffect(() => {
    void fetchAvailableModels().then((res) => {
      setModels(res.models);
    });
  }, []);

  useEffect(() => {
    if (isGuest || !user) return;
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
          const currentBadgeSig = studentHubRef.current?.badgeSignature || '';
          void syncServerBillingStatus(account.entitlementToken, currentBadgeSig)
            .then((statusRes) => {
              if (!active) return;
              setEffectivePlanId(statusRes.planId);
              const starTier = deriveStarBadgeTier(studentHubRef.current?.lifetimeStars ?? 0);
              const nextTier = resolveHigherBadgeTier(statusRes.badgeTier, starTier);
              setBadgeTier(nextTier);
              if (statusRes.badgeSignature) {
                setBadgeSignature(statusRes.badgeSignature);
              }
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
              if (active) {
                setEffectivePlanId('free');
                const starTier = deriveStarBadgeTier(studentHubRef.current?.lifetimeStars ?? 0);
                setBadgeTier((prev) => resolveHigherBadgeTier(prev, starTier));
              }
            });
        } else {
          setEffectivePlanId('free');
          const starTier = deriveStarBadgeTier(studentHubRef.current?.lifetimeStars ?? 0);
          setBadgeTier((prev) => resolveHigherBadgeTier(prev, starTier));
        }
      },
      () => undefined,
    );
    return () => {
      active = false;
      unsub();
    };
  }, [isGuest, user]);

  // Subscribe to Student Hub account (stars, customization counts, quiz/referral history)
  useEffect(() => {
    if (isGuest || !user) return;
    let active = true;
    void ensureStudentHubAccount({
      uid: user.uid,
      initialPhotoUrl: profile.photoUrl || 'preset:nebula',
    })
      .then((initial) => {
        if (active) setStudentHub(initial);
      })
      .catch(() => undefined);

    const unsub = subscribeStudentHubAccount(
      user.uid,
      (hub) => {
        if (active && hub) setStudentHub(hub);
      },
      () => undefined,
    );
    return () => {
      active = false;
      unsub();
    };
  }, [isGuest, user, profile.photoUrl]);

  // Server-authoritative badge, IST weekly rollover, and leaderboard sync
  useEffect(() => {
    if (isGuest || !user || !studentHub) return;
    let active = true;
    const token = billingAccount?.entitlementToken || '';
    const photoUrl = studentHub.photoUrl || profile.photoUrl || 'preset:nebula';

    void syncStudentHubWithServer({
      entitlementToken: token,
      displayName: profile.displayName,
      photoUrl,
      classLevel: profile.selectedClass,
      lifetimeStars: studentHub.lifetimeStars,
      weeklyStars: studentHub.weeklyStars,
      currentWeekKey: studentHub.currentWeekKey,
      nameChangeCount: studentHub.nameChangeCount,
      avatarChangeCount: studentHub.avatarChangeCount,
      customizationStateToken: studentHub.customizationStateToken,
      badgeSignature: studentHub.badgeSignature || '',
    })
      .then((res) => {
        if (!active) return;
        setWeekInfo(res.weekInfo);
        setBadgeTier(res.badge.tier);
        setBadgeSignature(res.badge.signature);

        const needsHubUpdate =
          studentHub.currentWeekKey !== res.weekInfo.weekKey ||
          studentHub.badgeTier !== res.badge.tier ||
          studentHub.badgeSignature !== res.badge.signature ||
          (!studentHub.customizationStateToken && Boolean(res.customization.customizationStateToken));

        if (needsHubUpdate) {
          void updateStudentHubAccount(user.uid, {
            currentWeekKey: res.weekInfo.weekKey,
            weeklyStars: res.stars.weeklyStars,
            badgeTier: res.badge.tier,
            badgeSignature: res.badge.signature,
            customizationStateToken: res.customization.customizationStateToken,
          }).catch(() => undefined);
        }

        if (isLeaderboardClassLevel(profile.selectedClass)) {
          void upsertWeeklyLeaderboardEntry({
            uid: user.uid,
            weekKey: res.weekInfo.weekKey,
            classLevel: profile.selectedClass,
            displayName: profile.displayName,
            photoUrl,
            badgeTier: res.badge.tier,
            badgeSignature: res.badge.signature,
            weeklyStars: res.stars.weeklyStars,
          }).catch(() => undefined);
        }
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, [
    isGuest,
    user,
    profile.displayName,
    profile.selectedClass,
    profile.photoUrl,
    billingAccount?.entitlementToken,
    studentHub?.currentWeekKey,
    studentHub?.lifetimeStars,
    studentHub?.weeklyStars,
    studentHub?.photoUrl,
    studentHub?.badgeTier,
  ]);

  useEffect(() => {
    if (isGuest || !user) return;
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
  }, [isGuest, user]);

  // Subscribe to user's private conversations (disabled completely in Guest Mode)
  useEffect(() => {
    if (isGuest || !user) {
      setConversations([]);
      return;
    }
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
  }, [isGuest, user]);

  const mergeMessagesWithPending = useCallback(
    (convId: string, remoteList: ConanMessage[]): ConanMessage[] => {
      const remoteIds = new Set(remoteList.map((m) => m.id));
      const existingPending = pendingLocalMessagesRef.current.get(convId) || [];
      const stillPending = existingPending.filter((m) => !remoteIds.has(m.id));
      if (stillPending.length > 0) {
        pendingLocalMessagesRef.current.set(convId, stillPending);
      } else {
        pendingLocalMessagesRef.current.delete(convId);
      }

      const byId = new Map<string, ConanMessage>();
      for (const m of remoteList) byId.set(m.id, m);
      for (const m of stillPending) {
        if (!byId.has(m.id)) byId.set(m.id, m);
      }
      const merged = Array.from(byId.values());
      merged.sort((a, b) => a.createdAtIso.localeCompare(b.createdAtIso));
      return merged;
    },
    [],
  );

  const upsertLocalMessage = useCallback(
    (convId: string, nextMsg: ConanMessage, replaceMessageId?: string) => {
      const existingPending = pendingLocalMessagesRef.current.get(convId) || [];
      const filteredPending = existingPending.filter(
        (m) => m.id !== nextMsg.id && (!replaceMessageId || m.id !== replaceMessageId),
      );
      filteredPending.push(nextMsg);
      pendingLocalMessagesRef.current.set(convId, filteredPending);

      if (activeConversationIdRef.current === convId) {
        setMessages((prev) => {
          const next = prev.filter(
            (m) =>
              m.conversationId === convId &&
              m.id !== nextMsg.id &&
              (!replaceMessageId || m.id !== replaceMessageId),
          );
          next.push(nextMsg);
          next.sort((a, b) => a.createdAtIso.localeCompare(b.createdAtIso));
          return next;
        });
      }
    },
    [],
  );

  // Subscribe to active conversation messages (guests keep messages strictly in-memory)
  useEffect(() => {
    if (!activeConversationId) {
      setMessages([]);
      return;
    }
    if (isGuest || !user) {
      return;
    }
    const pendingForConv = pendingLocalMessagesRef.current.get(activeConversationId);
    if (pendingForConv && pendingForConv.length > 0) {
      setMessages((prev) => {
        const sameConv = prev.filter((m) => m.conversationId === activeConversationId);
        return mergeMessagesWithPending(activeConversationId, sameConv);
      });
    }
    const unsub = subscribeConversationMessages(
      user.uid,
      activeConversationId,
      (list) => {
        setMessages(mergeMessagesWithPending(activeConversationId, list));
      },
      (err) => {
        setChatError(formatFirestoreErrorForUi(err, 'Unable to load messages for this chat.'));
      },
    );
    return () => unsub();
  }, [isGuest, user, activeConversationId, mergeMessagesWithPending]);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'auto') => {
    const el = scrollContainerRef.current;
    if (!el) return;
    if (behavior === 'smooth') {
      lastScrollTopRef.current = el.scrollTop;
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    } else {
      el.scrollTop = el.scrollHeight;
      lastScrollTopRef.current = el.scrollTop;
    }
    isNearBottomRef.current = true;
    setShowScrollToBottom(false);
  }, []);

  const handleMainScroll = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const currentTop = el.scrollTop;
    const scrolledUp = currentTop < lastScrollTopRef.current - 4;
    lastScrollTopRef.current = currentTop;

    const distanceFromBottom = el.scrollHeight - currentTop - el.clientHeight;
    if (scrolledUp && distanceFromBottom > 24) {
      isNearBottomRef.current = false;
      setShowScrollToBottom(messagesRef.current.length > 0 || isStreamingRef.current);
      return;
    }

    const nearBottom = distanceFromBottom < 48;
    isNearBottomRef.current = nearBottom;
    setShowScrollToBottom(!nearBottom && (messagesRef.current.length > 0 || isStreamingRef.current));
  }, []);

  // Follow streaming ONLY while user stays pinned at the bottom; never hijack upward scrolling
  useEffect(() => {
    if (!isNearBottomRef.current) return;
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
    lastScrollTopRef.current = el.scrollTop;
  }, [messages.length, streamingContent, isStreaming]);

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

  const handleStopStreaming = useCallback(() => {
    abortControllerRef.current?.abort();
    cancelScheduledStreamFlush();
    setIsStreaming(false);
  }, [cancelScheduledStreamFlush]);

  const handleNewChat = useCallback(() => {
    if (isStreamingRef.current) {
      abortControllerRef.current?.abort();
      cancelScheduledStreamFlush();
      setIsStreaming(false);
      setStreamingContent('');
    }
    if (isGuest) {
      pendingLocalMessagesRef.current.clear();
    }
    setActiveConversationId(null);
    setMessages([]);
    setChatError('');
    setShowScrollToBottom(false);
    isNearBottomRef.current = true;
    composerRef.current?.clear();
    if (window.innerWidth < 1024) setSidebarOpen(false);
    composerRef.current?.focus();
  }, [cancelScheduledStreamFlush, isGuest]);

  const handleSelectConversation = useCallback(
    (convId: string) => {
      if (isStreamingRef.current) {
        abortControllerRef.current?.abort();
        cancelScheduledStreamFlush();
        setIsStreaming(false);
        setStreamingContent('');
      }
      setActiveConversationId(convId);
      setChatError('');
      setConfirmDeleteConvId(null);
      isNearBottomRef.current = true;
      setShowScrollToBottom(false);
      if (window.innerWidth < 1024) setSidebarOpen(false);
    },
    [cancelScheduledStreamFlush],
  );

  const handlePreviewImage = useCallback((src: string, name: string) => {
    setLightboxImage({ src, name });
  }, []);

  const handleOpenVisualNotesFromMessage = useCallback((sourceContent: string) => {
    setVisualNotesTopic(sourceContent.slice(0, 1200));
    setVisualNotesOpen(true);
  }, []);

  const runAssistantTurn = useCallback(
    async (params: {
      conversationId: string;
      historyForAi: Array<{ role: 'user' | 'assistant'; content: string }>;
      nextCount: number;
      currentAttachment?: ConanAttachment | null;
      replaceMessageId?: string;
      waitForUserPersist?: Promise<void>;
    }) => {
      const controller = new AbortController();
      abortControllerRef.current = controller;
      pendingStreamTextRef.current = '';
      lastStreamFlushAtRef.current = 0;
      cancelScheduledStreamFlush();
      setIsStreaming(true);
      setStreamingContent('');
      setRegeneratingMsgId(params.replaceMessageId ?? null);
      setChatError('');

      try {
        const currentBilling = billingAccountRef.current;
        const result = await streamConanChatReply({
          messages: params.historyForAi,
          selectedClass: profile.selectedClass,
          board: profile.board,
          model: isGuest ? 'gemini-3.1-flash-lite' : selectedModelRef.current,
          entitlementToken: isGuest ? undefined : currentBilling?.entitlementToken,
          attachment: isGuest ? null : params.currentAttachment,
          regenerate: Boolean(params.replaceMessageId),
          isGuest,
          signal: controller.signal,
          onDelta: (_delta, accumulated) => {
            scheduleStreamFlush(accumulated);
          },
        });

        cancelScheduledStreamFlush();
        lastFailedAttachmentRef.current = null;

        const actorUid = isGuest || !user ? 'guest' : user.uid;

        // Commit the completed answer locally immediately so the UI unlocks with zero cloud-write delay
        const assistantMsgId = createOptimisticId('msg');
        const assistantCreatedAtIso = new Date().toISOString();
        const optimisticAssistantMsg: ConanMessage = {
          id: assistantMsgId,
          conversationId: params.conversationId,
          userId: actorUid,
          role: 'assistant',
          content: result.text,
          model: result.model,
          attachmentName: '',
          createdAtIso: assistantCreatedAtIso,
        };
        upsertLocalMessage(params.conversationId, optimisticAssistantMsg, params.replaceMessageId);

        // Guest Mode: update server-authoritative quota counters and skip ALL Firestore/history persistence
        if (isGuest || !user) {
          setGuestQuota((prev) => ({
            ...prev,
            chatTurnsUsed:
              typeof result.dailyTurnsUsed === 'number'
                ? result.dailyTurnsUsed
                : Math.min(prev.chatTurnLimit, prev.chatTurnsUsed + 1),
            chatTurnsRemaining:
              typeof result.dailyTurnsRemaining === 'number'
                ? result.dailyTurnsRemaining
                : Math.max(0, prev.chatTurnsRemaining - 1),
          }));
          return;
        }

        // Persist assistant message in the background once the user-turn write settles
        void (async () => {
          try {
            if (params.waitForUserPersist) {
              await params.waitForUserPersist;
            }
            if (params.replaceMessageId) {
              await replaceAssistantMessage({
                uid: user.uid,
                conversationId: params.conversationId,
                previousMessageId: params.replaceMessageId,
                content: result.text,
                model: result.model,
                selectedClass: profile.selectedClass,
                nextMessageCount: params.nextCount,
                messageId: assistantMsgId,
                createdAtIso: assistantCreatedAtIso,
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
                messageId: assistantMsgId,
                createdAtIso: assistantCreatedAtIso,
              });
            }
          } catch (persistErr) {
            setChatError(
              formatFirestoreErrorForUi(
                persistErr,
                'Answer displayed below, but cloud history sync failed temporarily.',
              ),
            );
          }
        })();

        if (result.usage) {
          const today = new Date().toISOString().slice(0, 10);
          const nextDailyUsed =
            typeof result.dailyTurnsUsed === 'number'
              ? result.dailyTurnsUsed
              : (currentBilling?.dailyResetDate === today
                  ? (currentBilling?.dailyTurnsUsed ?? 0)
                  : 0) + 1;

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
            planId: result.planId || effectivePlanIdRef.current,
          }).catch(() => undefined);

          void updateConanBillingAccount(user.uid, {
            dailyTurnsUsed: nextDailyUsed,
            dailyResetDate: today,
            periodTurnsUsed: (currentBilling?.periodTurnsUsed ?? 0) + 1,
          }).catch(() => undefined);

          // Award +5 weekly & lifetime stars for each completed AI study turn
          const hubSnapshot = studentHubRef.current;
          if (hubSnapshot) {
            const actionId = result.requestId || `turn_${Date.now().toString(36)}`;
            void awardStarsOnServer({
              source: 'ai_study_turn',
              actionId,
              stars: 5,
              entitlementToken: currentBilling?.entitlementToken || '',
              badgeSignature: hubSnapshot.badgeSignature || '',
              currentLifetimeStars: hubSnapshot.lifetimeStars,
              currentWeeklyStars: hubSnapshot.weeklyStars,
              currentWeekKey: hubSnapshot.currentWeekKey,
            })
              .then((starRes) => {
                if (starRes.duplicate) return;
                setBadgeTier(starRes.badge.tier);
                setBadgeSignature(starRes.badge.signature);
                const activePhoto = hubSnapshot.photoUrl || profile.photoUrl || 'preset:nebula';
                void updateStudentHubAccount(user.uid, {
                  lifetimeStars: starRes.lifetimeStars,
                  weeklyStars: starRes.weeklyStars,
                  currentWeekKey: starRes.currentWeekKey,
                  badgeTier: starRes.badge.tier,
                  badgeSignature: starRes.badge.signature,
                }).catch(() => undefined);
                if (isLeaderboardClassLevel(profile.selectedClass)) {
                  void upsertWeeklyLeaderboardEntry({
                    uid: user.uid,
                    weekKey: starRes.currentWeekKey,
                    classLevel: profile.selectedClass,
                    displayName: profile.displayName,
                    photoUrl: activePhoto,
                    badgeTier: starRes.badge.tier,
                    badgeSignature: starRes.badge.signature,
                    weeklyStars: starRes.weeklyStars,
                  }).catch(() => undefined);
                }
              })
              .catch(() => undefined);
          }
        }
      } catch (err) {
        if ((err as Error).name === 'AbortError') {
          const partialText = pendingStreamTextRef.current.trim();
          if (partialText && !params.replaceMessageId) {
            if (isGuest || !user) {
              upsertLocalMessage(params.conversationId, {
                id: `local_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
                conversationId: params.conversationId,
                userId: 'guest',
                role: 'assistant',
                content: partialText,
                model: 'gemini-3.1-flash-lite',
                attachmentName: '',
                createdAtIso: new Date().toISOString(),
              });
              return;
            }
            try {
              const savedPartial = await appendMessageToConversation({
                uid: user.uid,
                conversationId: params.conversationId,
                role: 'assistant',
                content: partialText,
                model: selectedModelRef.current,
                selectedClass: profile.selectedClass,
                nextMessageCount: params.nextCount,
              });
              upsertLocalMessage(params.conversationId, savedPartial);
            } catch {
              upsertLocalMessage(params.conversationId, {
                id: `local_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
                conversationId: params.conversationId,
                userId: user.uid,
                role: 'assistant',
                content: partialText,
                model: selectedModelRef.current,
                attachmentName: '',
                createdAtIso: new Date().toISOString(),
              });
            }
          }
          return;
        }
        lastFailedAttachmentRef.current = isGuest ? null : params.currentAttachment ?? null;
        if (isGuest) {
          void fetchGuestQuotaStatus().then((status) => setGuestQuota(status));
        }
        setChatError(
          formatFirestoreErrorForUi(err, 'Unable to complete response. Please retry.'),
        );
      } finally {
        cancelScheduledStreamFlush();
        setIsStreaming(false);
        setStreamingContent('');
        setRegeneratingMsgId(null);
        abortControllerRef.current = null;
      }
    },
    [
      cancelScheduledStreamFlush,
      isGuest,
      profile.board,
      profile.displayName,
      profile.photoUrl,
      profile.selectedClass,
      scheduleStreamFlush,
      upsertLocalMessage,
      user,
    ],
  );

  const handleSend = useCallback(
    async (rawInput: string, activeAtt: ConanAttachment | null) => {
      if (isStreamingRef.current) return;
      const raw = rawInput.trim();
      if (!raw && !activeAtt) return;

      if (isGuest) {
        if (activeAtt) {
          setChatError(
            'Photo & file uploads require a free CONAN AI account. Sign in to unlock uploads.',
          );
          return;
        }
        if (guestQuota.chatTurnsRemaining <= 0) {
          setChatError(
            `Guest chat trial limit reached (${guestQuota.chatTurnLimit} turns). Sign in free for higher limits and saved study history.`,
          );
          return;
        }
      }

      const promptToSend =
        raw ||
        (activeAtt?.kind === 'image'
          ? 'Please read this photo carefully, solve or explain what is shown step by step, and verify all formulas and units.'
          : `Please analyze the attached study file (${activeAtt?.name}).`);

      setChatError('');
      isNearBottomRef.current = true;
      setShowScrollToBottom(false);

      const existingConvId = activeConversationIdRef.current;
      const isNewConversation = !existingConvId;
      const convId = existingConvId || createOptimisticId('conv');
      const userMsgId = createOptimisticId('msg');
      const userCreatedAtIso = new Date().toISOString();
      const actorUid = isGuest || !user ? 'guest' : user.uid;

      const currentMessages = messagesRef.current;
      const priorHistory: Array<{ role: 'user' | 'assistant'; content: string }> = isNewConversation
        ? [{ role: 'user', content: promptToSend }]
        : [
            ...currentMessages.map((m) => ({
              role: m.role,
              content: m.content,
            })),
            { role: 'user', content: promptToSend },
          ];
      const nextUserCount = isNewConversation ? 1 : currentMessages.length + 1;

      const optimisticUserMessage: ConanMessage = {
        id: userMsgId,
        conversationId: convId,
        userId: actorUid,
        role: 'user',
        content: promptToSend,
        model: '',
        attachmentName: isGuest ? '' : (activeAtt?.name || '').slice(0, 160),
        createdAtIso: userCreatedAtIso,
      };

      // Update UI immediately on frame 0 before waiting for Firestore network round-trip
      if (isNewConversation) {
        activeConversationIdRef.current = convId;
        setActiveConversationId(convId);
      }
      upsertLocalMessage(convId, optimisticUserMessage);

      if (!isGuest && activeAtt?.kind === 'image' && activeAtt.previewUrl) {
        const previewKey = makePreviewKey(convId, activeAtt.name, promptToSend);
        setSentImagePreviews((prev) => ({ ...prev, [previewKey]: activeAtt.previewUrl! }));
      }

      requestAnimationFrame(() => scrollToBottom('auto'));

      // Guest Mode: never write chat messages to Firestore or browser storage
      if (isGuest || !user) {
        await runAssistantTurn({
          conversationId: convId,
          historyForAi: priorHistory,
          nextCount: nextUserCount + 1,
          currentAttachment: null,
        });
        return;
      }

      // Persist the user turn in parallel with the AI request (eliminates 300-800ms pre-stream wait)
      const userPersistPromise = (isNewConversation
        ? createConversationWithUserMessage({
            uid: user.uid,
            userText: promptToSend,
            selectedClass: profile.selectedClass,
            model: selectedModelRef.current,
            attachmentName: activeAtt?.name,
            conversationId: convId,
            messageId: userMsgId,
            createdAtIso: userCreatedAtIso,
          }).then(() => undefined)
        : appendMessageToConversation({
            uid: user.uid,
            conversationId: convId,
            role: 'user',
            content: promptToSend,
            model: selectedModelRef.current,
            selectedClass: profile.selectedClass,
            nextMessageCount: nextUserCount,
            attachmentName: activeAtt?.name,
            messageId: userMsgId,
            createdAtIso: userCreatedAtIso,
          }).then(() => undefined)
      ).catch((persistErr) => {
        setChatError(
          formatFirestoreErrorForUi(
            persistErr,
            'Message sent, but cloud history sync had a temporary issue.',
          ),
        );
      });

      await runAssistantTurn({
        conversationId: convId,
        historyForAi: priorHistory,
        nextCount: nextUserCount + 1,
        currentAttachment: activeAtt,
        waitForUserPersist: userPersistPromise,
      });
    },
    [
      guestQuota.chatTurnLimit,
      guestQuota.chatTurnsRemaining,
      isGuest,
      profile.selectedClass,
      runAssistantTurn,
      scrollToBottom,
      upsertLocalMessage,
      user,
    ],
  );

  const handleRegenerate = useCallback(
    (assistantMessage: ConanMessage) => {
      const convId = activeConversationIdRef.current;
      if (isStreamingRef.current || !convId) return;
      const currentMessages = messagesRef.current;
      const msgIdx = currentMessages.findIndex((m) => m.id === assistantMessage.id);
      if (msgIdx <= 0) return;

      const historyUpToPrompt = currentMessages
        .slice(0, msgIdx)
        .map((m) => ({ role: m.role, content: m.content }));

      void runAssistantTurn({
        conversationId: convId,
        historyForAi: historyUpToPrompt,
        nextCount: currentMessages.length,
        replaceMessageId: assistantMessage.id,
      }).catch((err) => {
        setChatError(formatFirestoreErrorForUi(err, 'Could not regenerate response.'));
      });
    },
    [runAssistantTurn],
  );

  const handleSaveRename = async (convId: string) => {
    if (isGuest || !user) return;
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
    if (isGuest || !user) return;
    try {
      await deleteConversation(user.uid, convId);
      pendingLocalMessagesRef.current.delete(convId);
      setConfirmDeleteConvId(null);
      if (activeConversationId === convId) {
        setActiveConversationId(null);
        setMessages([]);
      }
    } catch (err) {
      setChatError(formatFirestoreErrorForUi(err, 'Could not delete conversation.'));
    }
  };

  const handleModelSwitch = async (nextModel: ConanModelId) => {
    if (isGuest || !user) {
      setSelectedModel('gemini-3.1-flash-lite');
      return;
    }
    setSelectedModel(nextModel);
    try {
      await updateConanProfile(user.uid, { preferredModel: nextModel });
    } catch {
      // Preference still applies for this session
    }
  };

  const handleDragEnter = (e: DragEvent<HTMLDivElement>) => {
    if (isGuest || !e.dataTransfer?.types?.includes('Files')) return;
    e.preventDefault();
    dragDepthRef.current += 1;
    setIsDraggingFile(true);
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    if (isGuest || !e.dataTransfer?.types?.includes('Files')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    if (isGuest || !e.dataTransfer?.types?.includes('Files')) return;
    e.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDraggingFile(false);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    dragDepthRef.current = 0;
    setIsDraggingFile(false);
    if (isGuest) return;
    const droppedFile = e.dataTransfer?.files?.[0];
    if (droppedFile && !isStreamingRef.current) {
      composerRef.current?.attachFile(droppedFile);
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
    const startMs = startIso
      ? Date.parse(startIso)
      : endMs - (activePlanMeta.durationDays || 28) * 86400000;
    const totalMs = Math.max(86400000, endMs - startMs);
    const elapsedMs = Math.max(0, Math.min(totalMs, nowMs - startMs));
    const totalDays = Math.max(1, Math.round(totalMs / 86400000));
    const pct = Math.min(100, Math.max(6, Math.round((elapsedMs / totalMs) * 100)));
    return { daysLeft, totalDays, pct };
  }, [effectivePlanId, billingAccount, activePlanMeta]);

  const activePhotoUrl = studentHub?.photoUrl || profile.photoUrl || 'preset:nebula';
  const currentWeeklyStars =
    studentHub && studentHub.currentWeekKey === weekInfo.weekKey ? studentHub.weeklyStars : 0;

  return (
    <div className={`flex h-dvh w-full overflow-hidden text-[#f5f7ff] ${themeClasses.root}`}>
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
          className="fixed inset-0 z-30 bg-black/70 lg:hidden"
        />
      )}

      {/* LEFT SIDEBAR */}
      <aside
        aria-label="Chat history sidebar"
        className={`fixed inset-y-0 left-0 z-40 flex w-72 shrink-0 flex-col border-r border-white/10 transition-transform duration-150 will-change-transform lg:static lg:transition-[width] ${themeClasses.sidebar} ${
          sidebarOpen
            ? 'translate-x-0 lg:w-72'
            : '-translate-x-full lg:w-0 lg:overflow-hidden lg:border-r-0'
        }`}
      >
        <div className="flex h-14 items-center justify-between border-b border-white/8 px-4">
          <div className="flex items-center gap-2.5">
            <ConanLogoMark className="h-7 w-7" />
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

        <div className="space-y-2 p-3">
          <button
            type="button"
            onClick={handleNewChat}
            className="flex min-h-[44px] w-full items-center gap-2.5 rounded-xl bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-indigo-100"
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{isGuest ? 'Start New Chat' : 'New Chat'}</span>
          </button>

          {onOpenNeuro && (
            <button
              type="button"
              onClick={onOpenNeuro}
              className="flex min-h-[44px] w-full items-center gap-2.5 rounded-xl border border-emerald-400/25 bg-emerald-500/[0.08] px-3.5 py-2 text-sm font-medium text-emerald-100 transition-colors hover:border-emerald-400/50 hover:bg-emerald-500/15 hover:text-white"
            >
              <Sparkles className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
              <span className="truncate">CONAN NEURO</span>
            </button>
          )}

          {onOpenLearn && (
            <button
              type="button"
              onClick={onOpenLearn}
              className="flex min-h-[44px] w-full items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2 text-sm font-medium text-slate-100 transition-colors hover:border-blue-400/45 hover:bg-blue-500/12 hover:text-white"
            >
              <BookOpen className="h-4 w-4 shrink-0 text-blue-300" aria-hidden="true" />
              <span className="truncate">Tutor Display Mode</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setVisualNotesTopic('');
              setVisualNotesOpen(true);
            }}
            className="flex min-h-[44px] w-full items-center justify-between rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2 text-sm font-medium text-slate-100 transition-colors hover:border-indigo-400/45 hover:bg-indigo-500/12 hover:text-white"
          >
            <span className="flex items-center gap-2.5">
              <Sparkles className="h-4 w-4 shrink-0 text-indigo-300" aria-hidden="true" />
              <span>Notes Image</span>
            </span>
            {isGuest && (
              <span className="font-mono-tabular text-xs text-indigo-200">
                {guestQuota.imageGensRemaining}/{guestQuota.imageGenLimit}
              </span>
            )}
          </button>

          {/* Search chat history (Signed-in users only) */}
          {!isGuest && (
            <div className="pt-1">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search past chats..."
                  aria-label="Search past chats"
                  className="min-h-[42px] w-full rounded-xl border border-white/10 bg-black/25 py-2 pr-3 pl-9 text-sm text-slate-100 placeholder:text-slate-400 focus:border-indigo-400/60 focus:outline-none"
                />
              </div>
            </div>
          )}
        </div>

        {/* Recent Conversations (Signed-in) OR Guest Resource Limits Panel (Guest Mode) */}
        {isGuest ? (
          <div className="flex-1 overflow-y-auto px-3 py-2">
            <div className="rounded-2xl border border-amber-400/25 bg-amber-500/[0.06] p-3.5">
              <div className="flex items-center gap-2 text-amber-200">
                <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
                <p className="text-xs font-semibold">Guest Mode · Free Trial</p>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-slate-300">
                Your chats are not saved in Guest Mode. Sign in free anytime to keep your history
                and upload photos.
              </p>

              <div className="mt-3.5 space-y-2 border-t border-white/10 pt-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300">Free Chats</span>
                  <span className="font-mono-tabular font-semibold text-white">
                    {guestQuota.chatTurnsRemaining} / {guestQuota.chatTurnLimit} left
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-indigo-400 transition-all"
                    style={{
                      width: `${Math.max(
                        0,
                        Math.min(
                          100,
                          Math.round(
                            (guestQuota.chatTurnsRemaining / Math.max(1, guestQuota.chatTurnLimit)) *
                              100,
                          ),
                        ),
                      )}%`,
                    }}
                  />
                </div>

                <div className="flex items-center justify-between pt-1 text-[11px]">
                  <span className="text-slate-400">Image Generations</span>
                  <span className="font-mono-tabular font-semibold text-white">
                    {guestQuota.imageGensRemaining} / {guestQuota.imageGenLimit} left
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-emerald-400 transition-all"
                    style={{
                      width: `${Math.max(
                        0,
                        Math.min(
                          100,
                          Math.round(
                            (guestQuota.imageGensRemaining / Math.max(1, guestQuota.imageGenLimit)) *
                              100,
                          ),
                        ),
                      )}%`,
                    }}
                  />
                </div>
              </div>

              <ul className="mt-3 space-y-1 text-[11px] text-slate-400">
                <li>• Conan Swift fast model only</li>
                <li>• Photo &amp; file uploads locked</li>
                <li>• Zero saved chat history</li>
              </ul>
            </div>
          </div>
        ) : (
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
                              className={`h-4 w-4 shrink-0 ${
                                isActive ? 'text-indigo-300' : 'text-slate-400'
                              }`}
                              aria-hidden="true"
                            />
                            <span className="truncate text-[13px] font-medium">{conv.title}</span>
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
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteConvId(conv.id)}
                              aria-label={`Delete ${conv.title}`}
                              className="rounded p-1.5 text-slate-400 hover:bg-rose-500/20 hover:text-rose-200"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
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
        )}

        {/* Bottom Sidebar Area: Sign-In CTA for Guests OR Student Hub + Plan + Account for Signed-In Users */}
        {isGuest ? (
          <div className="space-y-2 border-t border-white/10 p-3">
            <button
              type="button"
              onClick={() => onRequireAuth?.()}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-indigo-100"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              <span>Sign In Free</span>
            </button>
            <button
              type="button"
              onClick={onGoHome}
              className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border border-white/10 px-3 py-2 text-xs font-medium text-slate-300 transition-colors hover:border-white/25 hover:text-white"
            >
              <Home className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Back to Home</span>
            </button>
          </div>
        ) : (
          <>
            {/* Quizzes, Student Hub Quick Entry + Live Plan Card */}
            <div className="space-y-2 border-t border-white/8 px-3 pt-3">
              <button
                type="button"
                onClick={() => {
                  setStudentHubInitialTab('quizzes');
                  setStudentHubInitialQuizView('library');
                  setStudentHubOpen(true);
                }}
                className="flex w-full items-center justify-between gap-2 rounded-xl border border-emerald-400/30 bg-emerald-500/[0.09] px-3 py-2.5 text-left transition-colors hover:border-emerald-300/50 hover:bg-emerald-500/[0.15]"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <Sparkles className="h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
                  <span className="truncate text-xs font-semibold text-white">Quizzes &amp; Stars</span>
                </span>
                <span className="shrink-0 rounded-md border border-amber-300/30 bg-amber-400/15 px-1.5 py-0.5 font-mono-tabular text-[10px] font-semibold text-amber-200">
                  5 Free
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setStudentHubInitialTab('quizzes');
                  setStudentHubInitialQuizView('ai-generator');
                  setStudentHubOpen(true);
                }}
                className="flex w-full items-center justify-between gap-2 rounded-xl border border-emerald-300/25 bg-gradient-to-r from-emerald-500/[0.12] via-teal-500/[0.07] to-amber-500/[0.08] px-3 py-2.5 text-left transition-colors hover:border-emerald-300/50 hover:from-emerald-500/[0.18] hover:to-amber-500/[0.14]"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <Wand2 className="h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
                  <span className="truncate text-xs font-semibold text-white">AI Quiz Generator</span>
                </span>
                <span className="shrink-0 rounded-md border border-emerald-300/30 bg-emerald-500/15 px-1.5 py-0.5 font-mono-tabular text-[10px] font-semibold text-emerald-200">
                  Class 10
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setStudentHubInitialTab('leaderboard');
                  setStudentHubOpen(true);
                }}
                className="flex w-full items-center justify-between gap-2 rounded-xl border border-amber-300/25 bg-amber-400/[0.07] px-3 py-2.5 text-left transition-colors hover:border-amber-300/45 hover:bg-amber-400/[0.13]"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <Trophy className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
                  <span className="truncate text-xs font-semibold text-white">Student Hub</span>
                </span>
                <span className="inline-flex shrink-0 items-center gap-1 font-mono-tabular text-[11px] font-semibold text-amber-200">
                  <Star className="h-3 w-3 fill-amber-300 text-amber-300" aria-hidden="true" />
                  {currentWeeklyStars}
                </span>
              </button>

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
                    <span className="text-[10px] font-semibold text-indigo-300">₹49 / 28d</span>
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
                  <StudentAvatar
                    photoUrl={activePhotoUrl}
                    displayName={profile.displayName}
                    size="sm"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-xs font-semibold text-white">{profile.displayName}</p>
                      <SubscriptionBadge tier={badgeTier} size="xs" showLabel={false} />
                    </div>
                    <p className="truncate text-[11px] text-slate-400">
                      {profile.selectedClass} · {profile.board}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setAccountModalOpen(true)}
                  aria-label="Open settings"
                  title="Account & Settings"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 text-slate-300 transition-colors hover:border-white/25 hover:bg-white/[0.06] hover:text-white"
                >
                  <Settings className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              <button
                type="button"
                onClick={onGoHome}
                className="mt-2 flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-white/8 text-xs font-medium text-slate-400 transition-colors hover:border-white/20 hover:bg-white/[0.04] hover:text-white"
              >
                <Home className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Back to Home</span>
              </button>
            </div>
          </>
        )}
      </aside>

      {/* MAIN CHAT PANEL (supports drag-and-drop photo upload anywhere) */}
      <div
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
      >
        {isDraggingFile && (
          <div className="pointer-events-none absolute inset-3 z-30 flex flex-col items-center justify-center rounded-3xl border-2 border-dashed border-indigo-400 bg-[#070a14]/92 text-center">
            <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border border-indigo-400/40 bg-indigo-500/15 text-indigo-300">
              <ImagePlus className="h-7 w-7" aria-hidden="true" />
            </div>
            <p className="font-display text-lg font-semibold text-white">
              Drop your photo or study notes
            </p>
            <p className="mt-1 text-xs text-slate-300">
              Auto-optimized for clear textbook, handwriting, and formula reading
            </p>
          </div>
        )}

        {/* Clean, Uncluttered Top Bar (ChatGPT / Gemini Style) */}
        <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-white/8 px-3 sm:h-16 sm:px-5">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen((prev) => !prev)}
              aria-label={sidebarOpen ? 'Close menu' : 'Open menu'}
              title={sidebarOpen ? 'Close menu' : 'Open menu'}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 text-slate-200 transition-colors hover:border-white/25 hover:bg-white/[0.06] hover:text-white"
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </button>

            <div className="flex shrink-0 items-center gap-2">
              <ConanLogoMark className="h-7 w-7 lg:hidden" />
              <span className="font-display text-sm font-semibold tracking-[0.14em] text-white sm:text-base">
                CONAN AI
              </span>
            </div>

            {isGuest ? (
              <span className="hidden text-xs font-medium text-amber-200/90 sm:inline">
                · Guest Trial
              </span>
            ) : (
              <select
                aria-label="Choose AI speed or depth"
                value={selectedModel}
                onChange={(e) => void handleModelSwitch(e.target.value as ConanModelId)}
                className="min-h-[38px] min-w-0 max-w-[132px] truncate rounded-xl border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-xs font-medium text-slate-100 focus:border-indigo-400/60 focus:outline-none sm:max-w-none sm:px-3"
              >
                {models.map((m) => (
                  <option key={m.id} value={m.id} className="bg-[#0b0e17] text-white">
                    {m.label}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {onOpenNeuro && (
              <button
                type="button"
                onClick={onOpenNeuro}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-emerald-400/35 bg-emerald-500/12 px-3 py-1.5 text-xs font-semibold text-emerald-100 transition-colors hover:border-emerald-300/60 hover:bg-emerald-500/20 hover:text-white whitespace-nowrap sm:px-3.5"
                title="Switch to CONAN NEURO Visual Teaching"
              >
                <Sparkles className="h-3.5 w-3.5 shrink-0 text-emerald-300" aria-hidden="true" />
                <span className="hidden sm:inline">CONAN NEURO</span>
                <span className="sm:hidden">Neuro</span>
              </button>
            )}

            {onOpenLearn && (
              <button
                type="button"
                onClick={onOpenLearn}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-blue-400/35 bg-blue-500/12 px-3 py-1.5 text-xs font-semibold text-blue-100 transition-colors hover:border-blue-300/60 hover:bg-blue-500/20 hover:text-white whitespace-nowrap sm:px-3.5"
                title="Open Tutor Display Mode"
              >
                <BookOpen className="h-4 w-4 shrink-0 text-blue-300" aria-hidden="true" />
                <span className="hidden md:inline">Tutor Display Mode</span>
                <span className="md:hidden">Tutor</span>
              </button>
            )}

            {isGuest ? (
              <button
                type="button"
                onClick={() => onRequireAuth?.()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-indigo-100 whitespace-nowrap sm:px-4"
              >
                <LogIn className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Sign In</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleNewChat}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.05] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:border-white/30 hover:bg-white/[0.1] whitespace-nowrap sm:px-3.5"
              >
                <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">New Chat</span>
              </button>
            )}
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
        <main
          ref={scrollContainerRef}
          onScroll={handleMainScroll}
          onWheel={(e) => {
            if (e.deltaY < 0) {
              isNearBottomRef.current = false;
              if (messagesRef.current.length > 0 || isStreamingRef.current) {
                setShowScrollToBottom(true);
              }
            }
          }}
          className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-6 sm:px-6"
        >
          <div className="mx-auto flex w-full max-w-3xl flex-col">
            {messages.length === 0 && !isStreaming ? (
              <div className="my-auto flex flex-col items-center py-8 text-center sm:py-14">
                <ConanLogoMark className="mb-5 h-14 w-14 rounded-2xl shadow-[0_0_28px_rgba(124,107,242,0.25)]" />

                <h1 className="font-display text-2xl font-semibold tracking-tight text-white sm:text-4xl">
                  How can I help you today?
                </h1>
                <p className="mt-2.5 max-w-lg text-sm leading-relaxed text-slate-300 sm:text-base">
                  {isGuest
                    ? `Free Guest Trial · ${guestQuota.chatTurnsRemaining} chats & ${guestQuota.imageGensRemaining} study images left.`
                    : 'Type any question below, tap Speak to talk, or add a photo.'}
                </p>

                <div className="mt-8 grid w-full grid-cols-1 gap-3 sm:mt-10 sm:grid-cols-2">
                  {WELCOME_SUGGESTIONS.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.title}
                        type="button"
                        onClick={() => composerRef.current?.setTextAndFocus(item.prompt)}
                        className={`flex min-h-[76px] items-center gap-3.5 rounded-2xl border border-white/10 p-4 text-left transition-colors hover:border-indigo-300/40 hover:bg-white/[0.06] ${themeClasses.surface}`}
                      >
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.05] text-indigo-300">
                          <Icon className="h-5 w-5" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-[15px] font-medium text-white">{item.title}</p>
                          <p className="mt-0.5 text-xs text-slate-400">{item.subtitle}</p>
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
                  const isLastAssistant =
                    msg.role === 'assistant' && idx === messages.length - 1 && !isStreaming;
                  const localPreview =
                    msg.role === 'user' && msg.attachmentName && activeConversationId
                      ? sentImagePreviews[
                          makePreviewKey(activeConversationId, msg.attachmentName, msg.content)
                        ]
                      : undefined;

                  return (
                    <ChatMessageRow
                      key={msg.id}
                      message={msg}
                      isLastAssistant={isLastAssistant}
                      localImagePreviewUrl={localPreview}
                      onRegenerate={handleRegenerate}
                      onPreviewImage={handlePreviewImage}
                      onCreateVisualNotes={handleOpenVisualNotesFromMessage}
                    />
                  );
                })}

                {isStreaming && (
                  <div className="flex items-start gap-3.5">
                    <ConanLogoMark
                      framed={false}
                      className="mt-1 h-8 w-8 rounded-full border border-indigo-300/40 shadow-[0_0_16px_rgba(124,107,242,0.25)]"
                    />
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
              </div>
            )}
          </div>
        </main>

        {/* Floating Jump-to-Latest Button (only appears when user scrolls up) */}
        {showScrollToBottom && (
          <div className="pointer-events-none absolute right-0 bottom-28 left-0 z-20 flex justify-center">
            <button
              type="button"
              onClick={() => scrollToBottom('smooth')}
              className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#0e1322]/95 px-3.5 py-1.5 text-xs font-medium text-slate-100 shadow-lg transition-colors hover:border-indigo-400/50 hover:text-white"
            >
              <ArrowDown className="h-3.5 w-3.5 text-indigo-300" aria-hidden="true" />
              <span>Jump to latest</span>
            </button>
          </div>
        )}

        {/* Isolated Bottom Chat Input Composer (typing never re-renders chat history) */}
        <ChatComposer
          ref={composerRef}
          selectedClass={profile.selectedClass}
          board={profile.board}
          surfaceClass={themeClasses.surface}
          isStreaming={isStreaming}
          isGuest={isGuest}
          onSend={handleSend}
          onStop={handleStopStreaming}
          onPreviewImage={handlePreviewImage}
        />
      </div>

      {/* Full-Screen Photo Lightbox Modal */}
      {lightboxImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Photo preview: ${lightboxImage.name}`}
          onClick={() => setLightboxImage(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 sm:p-8"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative flex max-h-[90vh] max-w-4xl flex-col items-center rounded-2xl border border-white/15 bg-[#090c16] p-3 shadow-2xl"
          >
            <div className="mb-2 flex w-full items-center justify-between gap-4 px-1">
              <p className="truncate text-xs font-medium text-slate-200">{lightboxImage.name}</p>
              <button
                type="button"
                onClick={() => setLightboxImage(null)}
                aria-label="Close photo preview"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 text-slate-300 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <img
              src={lightboxImage.src}
              alt={lightboxImage.name}
              className="max-h-[78vh] w-auto max-w-full rounded-xl object-contain"
            />
          </div>
        </div>
      )}

      {/* Premium Visual Notes-on-Image Studio Modal */}
      <VisualNotesModal
        open={visualNotesOpen}
        profile={profile}
        effectivePlanId={effectivePlanId}
        isAdminUser={isAdminUser}
        isGuest={isGuest}
        guestImagesRemaining={guestQuota.imageGensRemaining}
        guestImageLimit={guestQuota.imageGenLimit}
        onRequireAuth={onRequireAuth}
        onGuestQuotaUpdate={(used, remaining) =>
          setGuestQuota((prev) => ({
            ...prev,
            imageGensUsed: used,
            imageGensRemaining: remaining,
          }))
        }
        entitlementToken={isGuest ? undefined : billingAccount?.entitlementToken}
        initialTopic={visualNotesTopic}
        onClose={() => setVisualNotesOpen(false)}
        onOpenBilling={() => {
          if (isGuest) {
            onRequireAuth?.();
          } else {
            setBillingModalOpen(true);
          }
        }}
        onPreviewImage={handlePreviewImage}
      />

      {/* Signed-in Account, Student Hub & Billing Modals */}
      {!isGuest && user && (
        <>
          {/* Account & Settings Modal */}
          <AccountMenuModal
            open={accountModalOpen}
            user={user}
            profile={profile}
            photoUrl={activePhotoUrl}
            badgeTier={badgeTier}
            models={models}
            activePlanLabel={activePlanMeta.name}
            onOpenBilling={() => setBillingModalOpen(true)}
            onOpenCustomizeProfile={() => {
              setStudentHubInitialTab('customize');
              setStudentHubOpen(true);
            }}
            onClose={() => setAccountModalOpen(false)}
            onSignedOut={() => {
              setAccountModalOpen(false);
              onSignedOut();
            }}
            onClearedConversations={() => {
              pendingLocalMessagesRef.current.clear();
              setActiveConversationId(null);
              setMessages([]);
            }}
          />

          {/* CONAN Student Hub: Weekly Leaderboard, Profile Customization & Stars */}
          <StudentHubModal
            open={studentHubOpen}
            initialTab={studentHubInitialTab}
            initialQuizView={studentHubInitialQuizView}
            user={user}
            profile={profile}
            billingAccount={billingAccount}
            effectivePlanId={effectivePlanId}
            studentHub={studentHub}
            badgeTier={badgeTier}
            badgeSignature={badgeSignature}
            weekInfo={weekInfo}
            onBadgeUpdated={(nextTier, nextSig) => {
              setBadgeTier(nextTier);
              if (nextSig) setBadgeSignature(nextSig);
            }}
            onOpenBilling={() => setBillingModalOpen(true)}
            onClose={() => setStudentHubOpen(false)}
          />

          {/* User Plans & Google Pay Billing Dashboard */}
          <BillingDashboardModal
            open={billingModalOpen}
            user={user}
            billingAccount={billingAccount}
            effectivePlanId={effectivePlanId}
            initialSelectedPlanId={billingModalPlanId}
            startOnPayment={Boolean(billingModalPlanId)}
            onClose={() => {
              setBillingModalOpen(false);
              if (billingModalPlanId) {
                setBillingModalPlanId(null);
                onInitialBillingPlanConsumed?.();
              }
            }}
          />
        </>
      )}
    </div>
  );
}
