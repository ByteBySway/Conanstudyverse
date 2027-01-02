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
  Brain,
  Calculator,
  Check,
  ChevronDown,
  Clapperboard,
  Clock,
  CreditCard,
  GraduationCap,
  Home,
  ImagePlus,
  Lightbulb,
  LogIn,
  Menu,
  MessageSquare,
  Moon,
  Pencil,
  Plus,
  Search,
  Settings,
  ShieldAlert,
  Sparkles,
  Star,
  Sun,
  Trash2,
  Trophy,
  Volume2,
  Wand2,
  X,
} from 'lucide-react';
import { useLearnSpeech } from '../hooks/useLearnSpeech';
import { MyVoiceModal } from './learn/MyVoiceModal';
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
  replaceMessagesFromEdit,
  subscribeConanBillingAccount,
  subscribeConversationMessages,
  subscribeUserConversations,
  subscribeUserTransactions,
  updateConanBillingAccount,
  updateConanProfile,
} from '../lib/conanFirestore';
import { trackEvent, trackFirstAnswerOnce } from '../lib/analytics';
import { formatFirestoreErrorForUi } from '../lib/firebaseClient';
import type {
  ConanAttachment,
  ConanBillingAccount,
  ConanConversation,
  ConanCoreMode,
  ConanMemoryItem,
  ConanMessage,
  ConanModelId,
  ConanModelOption,
  ConanPaymentTransaction,
  ConanProfile,
  ConanStudentHubAccount,
  IstWeekInfo,
  PlanTierId,
  SubscriptionBadgeTier,
  AnyPaidPlanId,
  VideoAllowanceSnapshot,
} from '../types/conan';
import { ConanMemory } from '../lib/conanCore';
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
import {
  consumeDailyUsageAtomic,
  readTodayUsageRecord,
  subscribeUserSubscription,
} from '../lib/subscriptionFirestore';
import { ChatComposer, type ChatComposerHandle } from './ChatComposer';
import { ChatMessageRow } from './ChatMessageRow';
import { ConanLogoMark } from './ConanLogoMark';
import { ConanMarkdownRenderer } from './ConanMarkdownRenderer';
import { ConanMemoryModal } from './ConanMemoryModal';
import { ConanModeSelector } from './ConanModeSelector';
import { ConanToastStack, type ConanToastItem, type ConanToastKind } from './ConanToast';
import { StudentHubModal } from './StudentHubModal';
import { PlanExpiryBanner } from './PlanExpiryBanner';
import { StudentAvatar, SubscriptionBadge } from './SubscriptionBadge';
import { VisualNotesModal } from './VisualNotesModal';
import { ImageStudioView } from './studio/ImageStudioView';
import { VideoStudioView } from './studio/VideoStudioView';
import { fetchMediaStudioCapabilities } from '../lib/mediaStudioClient';
import type { ConanActiveSurface, MediaStudioCapabilities } from '../types/mediaStudio';
import { useThemeMode } from '../hooks/useThemeMode';
import { triggerHaptic } from '../lib/capacitorBridge';
import { usePlatform } from '../lib/platform';
import { AndroidBottomNav, type AndroidTabId } from './android/AndroidBottomNav';
import { AndroidHomeView } from './android/AndroidHomeView';
import { AndroidHistoryView } from './android/AndroidHistoryView';
import { AndroidDiscoverView, type AndroidDiscoverSubView } from './android/AndroidDiscoverView';
import { AndroidProfileView } from './android/AndroidProfileView';

const WELCOME_SUGGESTIONS = [
  {
    title: 'Solve step by step',
    subtitle: 'Maths, Physics, logic & verified answers',
    prompt:
      'Solve this problem step by step, verify the result, and explain each step clearly: ',
    icon: Calculator,
  },
  {
    title: 'Write & debug code',
    subtitle: 'Clean solutions, fixes & explanations',
    prompt:
      'Help me write or debug this code with a clear root cause and clean working fix: ',
    icon: Brain,
  },
  {
    title: 'Draft emails or plans',
    subtitle: 'Sharp, ready-to-send writing & strategy',
    prompt:
      'Draft a clear, natural, ready-to-use version of this (keep it concise and impactful): ',
    icon: Pencil,
  },
  {
    title: 'Explain simply',
    subtitle: 'Easy words, visuals & real examples',
    prompt:
      'Explain this topic simply like a smart friend, with a concrete real-life example: ',
    icon: Lightbulb,
  },
];

function getHumanGreeting(displayName?: string | null, isGuest?: boolean): string {
  const hour = new Date().getHours();
  const timeGreeting =
    hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  if (isGuest || !displayName) return `${timeGreeting}. What are we working on?`;
  const firstName = displayName.trim().split(/\s+/)[0];
  if (!firstName || firstName.toLowerCase() === 'guest') {
    return `${timeGreeting}. What are we working on?`;
  }
  return `${timeGreeting}, ${firstName}. What are we working on?`;
}

const STREAM_FLUSH_INTERVAL_MS = 20;

function makePreviewKey(convId: string, attachmentName: string, content: string): string {
  return `${convId}::${attachmentName}::${content.slice(0, 80)}`;
}

interface ConanChatWorkspaceProps {
  user: User | null;
  profile: ConanProfile;
  isGuest?: boolean;
  onRequireAuth?: () => void;
  initialBillingPlanId?: AnyPaidPlanId | null;
  onInitialBillingPlanConsumed?: () => void;
  onGoHome: () => void;
  onOpenStudyZone?: () => void;
  onOpenMotion?: () => void;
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
  onOpenStudyZone,
  onOpenMotion,
  onSignedOut,
}: ConanChatWorkspaceProps) {
  const { isNativeAndroid } = usePlatform();
  const [androidTab, setAndroidTab] = useState<AndroidTabId>('home');
  const [androidDiscoverSub, setAndroidDiscoverSub] = useState<AndroidDiscoverSubView>('list');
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
    isGuest ? 'conan-flash' : profile.preferredModel || 'conan-auto',
  );

  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingContent, setStreamingContent] = useState('');
  const [regeneratingMsgId, setRegeneratingMsgId] = useState<string | null>(null);
  const [chatError, setChatError] = useState('');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let pending = '';
    try {
      pending = (window.sessionStorage.getItem('conan_pending_prompt') || '').trim();
      if (pending) {
        window.sessionStorage.removeItem('conan_pending_prompt');
      }
    } catch {
      return;
    }
    if (!pending) return;
    const timer = window.setTimeout(() => {
      composerRef.current?.setTextAndFocus(pending);
    }, 120);
    return () => window.clearTimeout(timer);
  }, []);

  const [editingConvId, setEditingConvId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [confirmDeleteConvId, setConfirmDeleteConvId] = useState<string | null>(null);
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [billingModalOpen, setBillingModalOpen] = useState(
    !isGuest && Boolean(initialBillingPlanId),
  );
  const [billingModalPlanId, setBillingModalPlanId] = useState<AnyPaidPlanId | null>(
    isGuest ? null : initialBillingPlanId,
  );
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
  const [activeVideoAllowance, setActiveVideoAllowance] = useState<VideoAllowanceSnapshot | null>(null);
  const [activePlanExpiresAtIso, setActivePlanExpiresAtIso] = useState<string | null>(null);
  const [activePlanLabel, setActivePlanLabel] = useState<string>('');

  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [showScrollToBottom, setShowScrollToBottom] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<{ src: string; name: string } | null>(null);
  const [sentImagePreviews, setSentImagePreviews] = useState<Record<string, string>>({});
  const [visualNotesOpen, setVisualNotesOpen] = useState(false);
  const [visualNotesTopic, setVisualNotesTopic] = useState('');
  const [coreMode] = useState<ConanCoreMode>('auto');
  const [activeSurface, setActiveSurface] = useState<ConanActiveSurface>('chat');
  const [mediaCapabilities, setMediaCapabilities] = useState<MediaStudioCapabilities | null>(null);
  const [memoryModalOpen, setMemoryModalOpen] = useState(false);
  const [voiceModalOpen, setVoiceModalOpen] = useState(false);
  const chatSpeech = useLearnSpeech('hinglish');
  const [toolsExpanded, setToolsExpanded] = useState(false);
  const [conversationsLoading, setConversationsLoading] = useState(!isGuest && Boolean(user));
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [toasts, setToasts] = useState<ConanToastItem[]>([]);
  const [memories, setMemories] = useState<ConanMemoryItem[]>([]);
  const [memoryEnabled, setMemoryEnabled] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('conan_memory_enabled_v1') !== 'false';
    } catch {
      return true;
    }
  });
  const [mobileViewportHeight, setMobileViewportHeight] = useState<number | null>(null);
  const [isKeyboardOpen, setIsKeyboardOpen] = useState(false);
  const { themeMode, isDark, setThemeMode, toggleThemeMode } = useThemeMode();
  const searchInputRef = useRef<HTMLInputElement>(null);

  const pushToast = useCallback((message: string, kind: ConanToastKind = 'info') => {
    const id = `toast_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-2), { id, message, kind }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 2800);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    let cancelled = false;
    void fetchMediaStudioCapabilities().then((caps) => {
      if (!cancelled) setMediaCapabilities(caps);
    });
    return () => {
      cancelled = true;
    };
  }, []);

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
  const coreModeRef = useRef<ConanCoreMode>(coreMode);
  coreModeRef.current = coreMode;
  const memoriesRef = useRef<ConanMemoryItem[]>(memories);
  memoriesRef.current = memories;
  const memoryEnabledRef = useRef<boolean>(memoryEnabled);
  memoryEnabledRef.current = memoryEnabled;
  const conversationsRef = useRef<ConanConversation[]>(conversations);
  conversationsRef.current = conversations;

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

  // Global keyboard shortcut: Cmd/Ctrl + K opens sidebar & focuses conversation search
  useEffect(() => {
    const onShortcut = (e: globalThis.KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        if (isGuest) return;
        e.preventDefault();
        setSidebarOpen(true);
        window.setTimeout(() => searchInputRef.current?.focus(), 60);
      }
    };
    window.addEventListener('keydown', onShortcut);
    return () => window.removeEventListener('keydown', onShortcut);
  }, [isGuest]);

  // Prevent background scrolling when mobile sidebar drawer is open
  useEffect(() => {
    if (!sidebarOpen || typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 1023px)');
    const syncLock = () => {
      if (mq.matches) {
        document.body.style.overflow = 'hidden';
      } else {
        document.body.style.overflow = '';
      }
    };
    syncLock();
    mq.addEventListener('change', syncLock);
    return () => {
      mq.removeEventListener('change', syncLock);
      document.body.style.overflow = '';
    };
  }, [sidebarOpen]);

  // Close mobile sidebar drawer on Escape key
  useEffect(() => {
    if (!sidebarOpen) return;
    const onEsc = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape' && window.innerWidth < 1024) {
        setSidebarOpen(false);
      }
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [sidebarOpen]);

  // Keep chat composer pinned cleanly above Android/iOS virtual keyboards without panning header away
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const vv = window.visualViewport;
    const rootEl = document.documentElement;
    rootEl.classList.add('conan-workspace-lock');
    let focusTimer: number | null = null;
    let baselineWidth = window.innerWidth;
    let baselineHeight = Math.max(window.innerHeight, vv ? Math.round(vv.height) : 0);

    const resetViewportVar = () => {
      rootEl.style.removeProperty('--conan-vvh');
    };

    const updateHeight = (resetBaseline = false) => {
      const currentWidth = window.innerWidth;
      const layoutHeight = window.innerHeight;
      const vvHeight = vv ? Math.round(vv.height) : layoutHeight;
      const effectiveHeight = Math.min(layoutHeight, vvHeight);

      if (resetBaseline || Math.abs(currentWidth - baselineWidth) > 60) {
        baselineWidth = currentWidth;
        baselineHeight = Math.max(layoutHeight, vvHeight);
      } else if (Math.max(layoutHeight, vvHeight) > baselineHeight) {
        baselineHeight = Math.max(layoutHeight, vvHeight);
      }

      // Prevent Android WebView from panning the fixed top header out of view while keyboard animates,
      // but never fight native scroll-into-view when typing inside an open modal dialog.
      const hasOpenModal = Boolean(document.querySelector('[role="dialog"][aria-modal="true"]'));
      if (!hasOpenModal && ((vv && vv.offsetTop > 0) || window.scrollY > 0)) {
        window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
      }

      // Use baselineHeight (captured when keyboard is closed) so isKeyboardOpen stays true
      // even when native Android adjustResize / IME padding shrinks window.innerHeight.
      const kbdOpen = baselineHeight - effectiveHeight > 120;
      setIsKeyboardOpen(kbdOpen);

      // Only override 100dvh with an explicit pixel height when visualViewport is materially
      // smaller than window.innerHeight (e.g. mobile browsers where adjustResize didn't shrink layout).
      if (layoutHeight - vvHeight > 80) {
        setMobileViewportHeight(vvHeight);
        rootEl.style.setProperty('--conan-vvh', `${vvHeight}px`);
      } else {
        setMobileViewportHeight(null);
        resetViewportVar();
      }

      if (kbdOpen && isNearBottomRef.current) {
        const el = scrollContainerRef.current;
        if (el) {
          el.scrollTop = el.scrollHeight;
          lastScrollTopRef.current = el.scrollTop;
        }
      }
    };

    const handleComposerFocus = () => {
      if (focusTimer !== null) window.clearTimeout(focusTimer);
      focusTimer = window.setTimeout(() => {
        updateHeight(false);
        if (isNearBottomRef.current) {
          const el = scrollContainerRef.current;
          if (el) {
            el.scrollTop = el.scrollHeight;
            lastScrollTopRef.current = el.scrollTop;
          }
        }
      }, 220);
    };

    const handleResize = () => updateHeight(false);
    const handleOrientation = () => {
      window.setTimeout(() => updateHeight(true), 120);
    };

    vv?.addEventListener('resize', handleResize);
    vv?.addEventListener('scroll', handleResize);
    window.addEventListener('resize', handleResize, { passive: true });
    window.addEventListener('conan:composer-focus', handleComposerFocus);
    window.addEventListener('orientationchange', handleOrientation, { passive: true });
    return () => {
      if (focusTimer !== null) window.clearTimeout(focusTimer);
      vv?.removeEventListener('resize', handleResize);
      vv?.removeEventListener('scroll', handleResize);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('conan:composer-focus', handleComposerFocus);
      window.removeEventListener('orientationchange', handleOrientation);
      rootEl.classList.remove('conan-workspace-lock');
      resetViewportVar();
    };
  }, []);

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
    if (isGuest || !user) {
      setMemories([]);
      return;
    }
    const unsub = ConanMemory.subscribe(
      user.uid,
      (items) => setMemories(items),
      () => undefined,
    );
    return () => unsub();
  }, [isGuest, user]);

  const handleToggleMemoryEnabled = useCallback((next: boolean) => {
    setMemoryEnabled(next);
    try {
      window.localStorage.setItem('conan_memory_enabled_v1', String(next));
    } catch {
      // Ignore storage quota / privacy mode failures
    }
  }, []);

  useEffect(() => {
    if (isGuest || !user) return;
    let active = true;
    void ensureConanBillingAccount(user.uid).catch(() => undefined);

    const unsubSub = subscribeUserSubscription(user.uid, (sub) => {
      if (!active || !sub) return;
      if (sub.status === 'PRO_ACTIVE' && sub.entitlementToken) {
        const expMs = Date.parse(sub.expiresAtIso || '');
        if (!Number.isFinite(expMs) || expMs > Date.now()) {
          setEffectivePlanId(sub.planId);
        }
      }
    });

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
              // Never silently downgrade paid users when server signing secret is missing
              if (statusRes.state === 'CONFIG_ERROR') {
                setExpiryNotice(
                  'Subscription verification is temporarily unavailable while the server secret is being configured. Your paid plan has not been downgraded.',
                );
                return;
              }
              setEffectivePlanId(statusRes.planId);
              setActiveVideoAllowance(statusRes.videoAllowance ?? null);
              setActivePlanExpiresAtIso(statusRes.expiresAtIso ?? null);
              setActivePlanLabel(statusRes.planName || '');
              if (statusRes.refreshedEntitlementToken) {
                void updateConanBillingAccount(user.uid, {
                  entitlementToken: statusRes.refreshedEntitlementToken,
                }).catch(() => undefined);
              }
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
      unsubSub();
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
      setConversationsLoading(false);
      return;
    }
    setConversationsLoading(true);
    const unsub = subscribeUserConversations(
      user.uid,
      (list) => {
        setConversations(list);
        setConversationsLoading(false);
      },
      (err) => {
        setConversationsLoading(false);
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
      setMessagesLoading(false);
      return;
    }
    if (isGuest || !user) {
      setMessagesLoading(false);
      return;
    }
    const pendingForConv = pendingLocalMessagesRef.current.get(activeConversationId);
    const hasPending = Boolean(pendingForConv && pendingForConv.length > 0);
    if (hasPending) {
      setMessages((prev) => {
        const sameConv = prev.filter((m) => m.conversationId === activeConversationId);
        return mergeMessagesWithPending(activeConversationId, sameConv);
      });
      setMessagesLoading(false);
    } else {
      setMessagesLoading(true);
    }
    const unsub = subscribeConversationMessages(
      user.uid,
      activeConversationId,
      (list) => {
        setMessages(mergeMessagesWithPending(activeConversationId, list));
        setMessagesLoading(false);
      },
      (err) => {
        setMessagesLoading(false);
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
    setActiveSurface('chat');
    setAndroidTab('chat');
    setActiveConversationId(null);
    setMessages([]);
    setChatError('');
    setShowScrollToBottom(false);
    isNearBottomRef.current = true;
    composerRef.current?.clear();
    if (window.innerWidth < 1024) {
      setSidebarOpen(false);
    } else {
      composerRef.current?.focus();
    }
  }, [cancelScheduledStreamFlush, isGuest]);

  const handleSelectConversation = useCallback(
    (convId: string) => {
      if (isStreamingRef.current) {
        abortControllerRef.current?.abort();
        cancelScheduledStreamFlush();
        setIsStreaming(false);
        setStreamingContent('');
      }
      setActiveSurface('chat');
      setAndroidTab('chat');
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
        const latestPromptText =
          params.historyForAi[params.historyForAi.length - 1]?.content || '';
        const selectedMemories = isGuest
          ? []
          : ConanMemory.selectRelevant(
              memoriesRef.current,
              latestPromptText,
              memoryEnabledRef.current,
            );
        const priorContext = isGuest
          ? []
          : ConanMemory.retrievePriorConversations({
              conversations: conversationsRef.current,
              activeConversationId: params.conversationId,
              prompt: latestPromptText,
              memoryEnabled: memoryEnabledRef.current,
            });
        const persistedUsage =
          !isGuest && user ? await readTodayUsageRecord(user.uid).catch(() => null) : null;

        const result = await streamConanChatReply({
          messages: params.historyForAi,
          selectedClass: profile.selectedClass,
          board: profile.board,
          model: isGuest ? 'gemini-3.1-flash-lite' : selectedModelRef.current,
          mode: isGuest ? 'auto' : coreModeRef.current,
          memories: selectedMemories,
          priorContext,
          entitlementToken: isGuest ? undefined : currentBilling?.entitlementToken,
          persistedTurnsUsed: persistedUsage?.usedTurns,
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
          sources: result.sources,
          intelligence: result.intelligence,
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

        trackFirstAnswerOnce({ surface: 'chat', isGuest: Boolean(isGuest || !user) });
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

          const resolvedPlanForUsage: PlanTierId =
            result.planId === 'free' ||
            result.planId === 'trial' ||
            result.planId === 'daily_pass' ||
            result.planId === 'weekly_pass' ||
            result.planId === 'monthly_plus' ||
            result.planId === 'quarterly_pro' ||
            result.planId === 'annual_unlimited' ||
            result.planId === 'plus_monthly' ||
            result.planId === 'plus_quarterly' ||
            result.planId === 'pro_yearly'
              ? result.planId
              : effectivePlanIdRef.current;

          void consumeDailyUsageAtomic(
            user.uid,
            resolvedPlanForUsage,
          ).catch(() => undefined);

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
          trackEvent('limit_reached', { surface: 'chat', is_guest: true });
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

  const handleEditUserMessage = useCallback(
    async (userMessage: ConanMessage, editedText: string) => {
      const convId = activeConversationIdRef.current;
      if (isStreamingRef.current || !convId) return;
      const clean = editedText.trim();
      if (!clean) return;

      const currentMessages = messagesRef.current;
      const msgIdx = currentMessages.findIndex((m) => m.id === userMessage.id);
      if (msgIdx < 0) return;

      const keptPrefix = currentMessages.slice(0, msgIdx);
      const removedIds = currentMessages.slice(msgIdx).map((m) => m.id);
      const newUserMsgId = createOptimisticId('msg');
      const newCreatedAtIso = new Date().toISOString();
      const actorUid = isGuest || !user ? 'guest' : user.uid;

      const updatedUserMsg: ConanMessage = {
        id: newUserMsgId,
        conversationId: convId,
        userId: actorUid,
        role: 'user',
        content: clean,
        model: isGuest ? 'gemini-3.1-flash-lite' : selectedModelRef.current,
        attachmentName: '',
        createdAtIso: newCreatedAtIso,
      };

      const nextBranch = [...keptPrefix, updatedUserMsg];
      pendingLocalMessagesRef.current.set(convId, [updatedUserMsg]);
      setMessages(nextBranch);
      setChatError('');
      isNearBottomRef.current = true;
      pushToast('Message updated — regenerating reply', 'info');

      const historyForAi = nextBranch.map((m) => ({ role: m.role, content: m.content }));

      if (isGuest || !user) {
        await runAssistantTurn({
          conversationId: convId,
          historyForAi,
          nextCount: nextBranch.length + 1,
        });
        return;
      }

      const persistPromise = replaceMessagesFromEdit({
        uid: user.uid,
        conversationId: convId,
        messageIdsToDelete: removedIds,
        editedText: clean,
        model: selectedModelRef.current,
        selectedClass: profile.selectedClass,
        nextMessageCount: nextBranch.length,
        messageId: newUserMsgId,
        createdAtIso: newCreatedAtIso,
      })
        .then(() => undefined)
        .catch((err) => {
          setChatError(formatFirestoreErrorForUi(err, 'Could not sync edited message.'));
        });

      await runAssistantTurn({
        conversationId: convId,
        historyForAi,
        nextCount: nextBranch.length + 1,
        waitForUserPersist: persistPromise,
      });
    },
    [isGuest, profile.selectedClass, pushToast, runAssistantTurn, user],
  );

  const handleSaveRename = async (convId: string) => {
    if (isGuest || !user) return;
    const clean = editingTitle.trim();
    setEditingConvId(null);
    if (!clean) return;
    try {
      await renameConversation(convId, clean);
      pushToast('Conversation renamed', 'success');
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
      pushToast('Conversation deleted', 'info');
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

  // Native Android hardware back button: step out of studio sub-views or return to Home tab
  useEffect(() => {
    if (!isNativeAndroid) return;
    const onAndroidBack = (e: Event) => {
      if (androidTab === 'discover' && androidDiscoverSub !== 'list') {
        e.preventDefault();
        setAndroidDiscoverSub('list');
        return;
      }
      if (androidTab !== 'home') {
        e.preventDefault();
        setAndroidTab('home');
      }
    };
    window.addEventListener('conan:android-back', onAndroidBack);
    return () => window.removeEventListener('conan:android-back', onAndroidBack);
  }, [isNativeAndroid, androidTab, androidDiscoverSub]);

  const handleAndroidHomePrompt = useCallback(
    (promptText: string) => {
      const trimmed = promptText.trim();
      if (!trimmed) return;
      if (isStreamingRef.current) {
        abortControllerRef.current?.abort();
        cancelScheduledStreamFlush();
        setIsStreaming(false);
        setStreamingContent('');
      }
      setActiveSurface('chat');
      setAndroidTab('chat');
      activeConversationIdRef.current = null;
      setActiveConversationId(null);
      setMessages([]);
      setChatError('');
      isNearBottomRef.current = true;
      setShowScrollToBottom(false);

      // Starter prompts ending with ':' let the student finish typing before sending
      if (trimmed.endsWith(':')) {
        window.setTimeout(() => {
          composerRef.current?.setTextAndFocus(`${trimmed} `);
        }, 40);
      } else {
        void handleSend(trimmed, null);
      }
    },
    [cancelScheduledStreamFlush, handleSend],
  );

  const isEmptyHome = messages.length === 0 && !isStreaming && !messagesLoading;
  const showAndroidBottomNav = isNativeAndroid && !isKeyboardOpen;
  const androidDaysLeftLabel = activeValidityTrack
    ? `${activeValidityTrack.daysLeft}d left`
    : `${dailyTurnsRemaining} left today`;
  const activeMemoryCount = useMemo(
    () => memories.filter((m) => m.enabled).length,
    [memories],
  );

  const renderPlanBanners = () => (
    <>
      {!isGuest && (() => {
        const planMeta = FALLBACK_PLANS.find((p) => p.id === effectivePlanId) || FALLBACK_PLANS[0];
        const todayKey = new Date().toISOString().slice(0, 10);
        const usedToday =
          billingAccount?.dailyResetDate === todayKey ? (billingAccount?.dailyTurnsUsed ?? 0) : 0;
        const remainingTurns = Math.max(0, planMeta.dailyTurnLimit - usedToday);
        const resolvedExpiryIso =
          activePlanExpiresAtIso ||
          (effectivePlanId === 'trial'
            ? billingAccount?.trialExpiresAtIso
            : planMeta.isPaidPlan
              ? billingAccount?.planExpiresAtIso
              : null);
        return (
          <PlanExpiryBanner
            variant="workspace"
            planId={effectivePlanId}
            planName={activePlanLabel || planMeta.name}
            expiresAtIso={resolvedExpiryIso}
            videoAllowance={activeVideoAllowance}
            dailyTurnsRemaining={remainingTurns}
            dailyTurnLimit={planMeta.dailyTurnLimit}
            onRenew={() => setBillingModalOpen(true)}
          />
        );
      })()}

      {expiryNotice && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/25 bg-amber-50 px-4 py-2 text-xs text-amber-900 dark:bg-amber-500/10 dark:text-amber-100">
          <span>{expiryNotice}</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setBillingModalOpen(true)}
              className="rounded-md bg-amber-500 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-amber-600"
            >
              View Plans
            </button>
            <button
              type="button"
              onClick={() => setExpiryNotice('')}
              aria-label="Dismiss notice"
              className="rounded p-1 hover:bg-amber-500/15"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </>
  );

  const renderChatMainAndComposer = (hasBottomNavBelow: boolean) => (
    <>
      {/* Scrollable Conversation Area / Clean Empty State */}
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
        className="min-h-0 w-full min-w-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-y-contain px-3 sm:px-5"
      >
        <div
          className={`mx-auto flex w-full max-w-3xl min-w-0 flex-col ${
            isEmptyHome ? 'min-h-full justify-center py-6' : 'pt-4 pb-6'
          }`}
        >
          {messagesLoading ? (
            <div className="space-y-6 py-4" aria-label="Loading conversation">
              <div className="conan-skeleton ml-auto h-12 w-2/3 rounded-2xl" />
              <div className="flex items-start gap-3.5">
                <div className="conan-skeleton h-8 w-8 shrink-0 rounded-lg" />
                <div className="flex-1 space-y-2.5 pt-1">
                  <div className="conan-skeleton h-3.5 w-5/6 rounded" />
                  <div className="conan-skeleton h-3.5 w-2/3 rounded" />
                  <div className="conan-skeleton h-3.5 w-3/4 rounded" />
                </div>
              </div>
            </div>
          ) : isEmptyHome ? (
            <div className="conan-msg-enter flex flex-col items-center py-2 text-center">
              <div className="mb-3 inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.2em] text-indigo-500 dark:text-indigo-300/90">
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 rounded-full bg-indigo-500 shadow-[0_0_8px_rgba(111,98,245,0.85)] dark:bg-white"
                />
                <span>Chapter 02 · Open Chat</span>
              </div>
              <ConanLogoMark className="mb-4 h-10 w-10" />
              <h1
                className="font-display text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl dark:text-white"
                style={{ textWrap: 'balance' }}
              >
                {getHumanGreeting(profile.displayName, isGuest)}
              </h1>
              <p className="mt-2 max-w-md text-xs text-slate-600 sm:text-sm dark:text-slate-400">
                {isGuest
                  ? `Start with one stuck question. Guest Trial · ${guestQuota.chatTurnsRemaining} chats & ${guestQuota.imageGensRemaining} study images left.`
                  : 'Start with one stuck question — type, speak, or share a photo or PDF.'}
              </p>

              <div className="mt-6 grid w-full grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-2.5">
                {WELCOME_SUGGESTIONS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.title}
                      type="button"
                      onClick={() => {
                        triggerHaptic('light');
                        composerRef.current?.setTextAndFocus(item.prompt);
                      }}
                      className="conan-press flex min-h-[56px] min-w-0 items-start gap-2.5 rounded-xl border border-slate-900/10 bg-white px-3.5 py-3 text-left transition-colors hover:border-blue-500/45 dark:border-white/8 dark:bg-[#12151c] dark:hover:border-blue-400/40"
                    >
                      <Icon
                        className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400"
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                          {item.title}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                          {item.subtitle}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              {onOpenStudyZone && (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('light');
                    onOpenStudyZone();
                  }}
                  className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-full border border-slate-900/12 bg-slate-900 px-5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:border-white/20 dark:bg-white dark:text-[#03050c] dark:hover:bg-[#eef2ff]"
                >
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 rounded-full bg-[#6f62f5] shadow-[0_0_8px_rgba(111,98,245,0.85)]"
                  />
                  <span>Next: Study Zone →</span>
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-6 pb-2">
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
                    isStreaming={isStreaming}
                    localImagePreviewUrl={localPreview}
                    onRegenerate={handleRegenerate}
                    onEditUserMessage={handleEditUserMessage}
                    onPreviewImage={handlePreviewImage}
                    onCreateVisualNotes={handleOpenVisualNotesFromMessage}
                    onCopied={() => pushToast('Copied to clipboard', 'success')}
                  />
                );
              })}

              {isStreaming && (
                <div className="conan-msg-enter flex items-start gap-3.5">
                  <ConanLogoMark className="mt-0.5 h-8 w-8 shrink-0" />
                  <div className="min-w-0 flex-1">
                    {streamingContent ? (
                      <ConanMarkdownRenderer content={streamingContent} />
                    ) : (
                      <div className="flex items-center gap-2 py-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="conan-typing-dot h-1.5 w-1.5 rounded-full bg-blue-600 dark:bg-blue-400" />
                        <span className="conan-typing-dot h-1.5 w-1.5 rounded-full bg-blue-600 [animation-delay:150ms] dark:bg-blue-400" />
                        <span className="conan-typing-dot h-1.5 w-1.5 rounded-full bg-blue-600 [animation-delay:300ms] dark:bg-blue-400" />
                        <span className="ml-1">Thinking…</span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {chatError && (
                <div
                  role="alert"
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-50 px-4 py-3 text-xs text-rose-800 dark:bg-rose-500/10 dark:text-rose-100"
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
                      className="rounded-lg bg-rose-600 px-3 py-1.5 font-semibold text-white hover:bg-rose-500"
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

      {showScrollToBottom && !isEmptyHome && (
        <div className="pointer-events-none relative z-20 flex h-0 justify-center">
          <button
            type="button"
            onClick={() => scrollToBottom('smooth')}
            className="pointer-events-auto inline-flex h-8 -translate-y-10 items-center gap-1.5 rounded-full border border-slate-900/12 bg-white px-3 text-xs font-medium text-slate-800 shadow-md transition-colors hover:border-blue-500/45 dark:border-white/15 dark:bg-[#141822] dark:text-slate-100"
          >
            <ArrowDown className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            <span>Latest</span>
          </button>
        </div>
      )}

      <ChatComposer
        ref={composerRef}
        selectedClass={profile.selectedClass}
        board={profile.board}
        isStreaming={isStreaming}
        isGuest={isGuest}
        hasBottomNavBelow={hasBottomNavBelow}
        onSend={handleSend}
        onStop={handleStopStreaming}
        onPreviewImage={handlePreviewImage}
      />
    </>
  );

  const androidTopBarTitle =
    androidTab === 'home'
      ? 'CONAN'
      : androidTab === 'chat'
        ? 'Chat'
        : androidTab === 'history'
          ? 'History'
          : androidTab === 'discover'
            ? 'Discover'
            : 'Profile';

  return (
    <div
      style={mobileViewportHeight ? { height: `${mobileViewportHeight}px` } : undefined}
      className="conan-ambient-bg flex h-[100dvh] w-full max-w-full overflow-hidden text-slate-900 dark:text-[#f3f5f8]"
    >
      {isNativeAndroid ? (
        /* DEDICATED NATIVE ANDROID SHELL — No desktop sidebar, mobile-first bottom navigation */
        <div className="relative z-10 flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          <header
            style={{ paddingTop: 'env(safe-area-inset-top)' }}
            className="shrink-0 border-b border-slate-900/8 bg-[#f6f7f9] dark:border-white/8 dark:bg-[#090a0d]"
          >
            <div className="flex h-[52px] items-center justify-between gap-2 px-4">
              <div className="flex min-w-0 items-center gap-2.5">
                {androidTab === 'home' && <ConanLogoMark className="h-7 w-7 shrink-0" />}
                <span
                  className={`truncate font-display text-sm font-semibold text-slate-950 dark:text-white ${
                    androidTab === 'home' ? 'tracking-[0.18em]' : 'tracking-tight'
                  }`}
                >
                  {androidTopBarTitle}
                </span>
                {!isGuest && androidTab === 'chat' && (
                  <select
                    aria-label="Choose AI model"
                    value={selectedModel}
                    onChange={(e) => void handleModelSwitch(e.target.value as ConanModelId)}
                    className="h-8 max-w-[152px] truncate rounded-full border border-slate-900/10 bg-white px-3 text-xs font-semibold text-slate-800 shadow-xs focus:border-blue-500/60 focus:outline-none dark:border-white/12 dark:bg-[#161922] dark:text-slate-100"
                  >
                    {models.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                {isGuest && androidTab !== 'profile' ? (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('light');
                      onRequireAuth?.();
                    }}
                    className="conan-press inline-flex h-9 items-center gap-1.5 rounded-xl bg-slate-900 px-3 text-xs font-semibold text-white dark:bg-white dark:text-slate-950"
                  >
                    <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Sign In</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('light');
                      handleNewChat();
                    }}
                    aria-label="New chat"
                    className="conan-press flex h-10 w-10 items-center justify-center rounded-xl text-slate-700 active:bg-slate-900/8 dark:text-slate-200 dark:active:bg-white/10"
                  >
                    <Plus className="h-5 w-5" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
          </header>

          {renderPlanBanners()}

          {androidTab === 'home' ? (
            <AndroidHomeView
              displayName={profile.displayName}
              isGuest={isGuest}
              guestTurnsRemaining={guestQuota.chatTurnsRemaining}
              guestTurnLimit={guestQuota.chatTurnLimit}
              conversations={conversations}
              onSubmitPrompt={handleAndroidHomePrompt}
              onSelectConversation={handleSelectConversation}
              onOpenHistory={() => setAndroidTab('history')}
              onOpenImageStudio={() => {
                setAndroidDiscoverSub('image');
                setAndroidTab('discover');
              }}
              onOpenVideoStudio={() => {
                setAndroidDiscoverSub('video');
                setAndroidTab('discover');
              }}
              onOpenMotion={onOpenMotion}
              onOpenVoiceStudio={() => setVoiceModalOpen(true)}
              onRequireAuth={onRequireAuth}
            />
          ) : androidTab === 'history' ? (
            <AndroidHistoryView
              isGuest={isGuest}
              conversations={filteredConversations}
              loading={conversationsLoading}
              activeConversationId={activeConversationId}
              searchQuery={searchQuery}
              onChangeSearch={setSearchQuery}
              editingConvId={editingConvId}
              editingTitle={editingTitle}
              onStartRename={(conv) => {
                setEditingConvId(conv.id);
                setEditingTitle(conv.title);
              }}
              onChangeEditingTitle={setEditingTitle}
              onSaveRename={(convId) => void handleSaveRename(convId)}
              onCancelRename={() => setEditingConvId(null)}
              confirmDeleteConvId={confirmDeleteConvId}
              onRequestDelete={setConfirmDeleteConvId}
              onConfirmDelete={(convId) => void handleConfirmDeleteConversation(convId)}
              onCancelDelete={() => setConfirmDeleteConvId(null)}
              onSelectConversation={handleSelectConversation}
              onNewChat={handleNewChat}
              onRequireAuth={onRequireAuth}
            />
          ) : androidTab === 'discover' ? (
            <AndroidDiscoverView
              subView={androidDiscoverSub}
              onChangeSubView={setAndroidDiscoverSub}
              userId={user?.uid || null}
              profile={profile}
              effectivePlanId={effectivePlanId}
              isAdminUser={isAdminUser}
              isGuest={isGuest}
              guestImagesRemaining={guestQuota.imageGensRemaining}
              guestImageLimit={guestQuota.imageGenLimit}
              entitlementToken={isGuest ? undefined : billingAccount?.entitlementToken}
              mediaCapabilities={mediaCapabilities}
              activeMemoryCount={activeMemoryCount}
              weeklyStars={currentWeeklyStars}
              onRequireAuth={onRequireAuth}
              onOpenBilling={() => {
                if (isGuest) onRequireAuth?.();
                else setBillingModalOpen(true);
              }}
              onGuestQuotaUpdate={(used, remaining) =>
                setGuestQuota((prev) => ({
                  ...prev,
                  imageGensUsed: used,
                  imageGensRemaining: remaining,
                }))
              }
              onPreviewImage={handlePreviewImage}
              onToast={pushToast}
              onOpenMotion={onOpenMotion}
              onOpenVisualNotes={() => {
                setVisualNotesTopic('');
                setVisualNotesOpen(true);
              }}
              onOpenQuizzes={() => {
                setStudentHubInitialTab('quizzes');
                setStudentHubInitialQuizView('library');
                setStudentHubOpen(true);
              }}
              onOpenAiQuizGenerator={() => {
                setStudentHubInitialTab('quizzes');
                setStudentHubInitialQuizView('ai-generator');
                setStudentHubOpen(true);
              }}
              onOpenStudentHub={() => {
                setStudentHubInitialTab('leaderboard');
                setStudentHubOpen(true);
              }}
              onOpenMemory={() => setMemoryModalOpen(true)}
            />
          ) : androidTab === 'profile' ? (
            <AndroidProfileView
              profile={profile}
              userEmail={user?.email}
              photoUrl={activePhotoUrl}
              badgeTier={badgeTier}
              isGuest={isGuest}
              guestTurnsRemaining={guestQuota.chatTurnsRemaining}
              guestTurnLimit={guestQuota.chatTurnLimit}
              guestImagesRemaining={guestQuota.imageGensRemaining}
              guestImageLimit={guestQuota.imageGenLimit}
              activePlanName={activePlanMeta.name}
              activePlanShortName={activePlanMeta.shortName}
              daysLeftLabel={androidDaysLeftLabel}
              weeklyStars={currentWeeklyStars}
              latestPendingTx={latestPendingTx}
              isDark={isDark}
              models={models}
              selectedModel={selectedModel}
              onChangeModel={(m) => void handleModelSwitch(m)}
              onToggleTheme={() => {
                toggleThemeMode();
                pushToast(isDark ? 'Switched to Light mode' : 'Switched to Dark mode', 'info');
              }}
              onOpenVoiceStudio={() => setVoiceModalOpen(true)}
              onOpenBilling={() => {
                trackEvent('upgrade_clicked', { source: 'android_profile' });
                setBillingModalOpen(true);
              }}
              onOpenStudentHub={() => {
                setStudentHubInitialTab('leaderboard');
                setStudentHubOpen(true);
              }}
              onOpenAccountSettings={() => setAccountModalOpen(true)}
              onRequireAuth={onRequireAuth}
            />
          ) : (
            renderChatMainAndComposer(showAndroidBottomNav)
          )}

          {showAndroidBottomNav && (
            <AndroidBottomNav
              activeTab={androidTab}
              onSelectTab={(tab) => {
                if (tab === 'discover' && androidTab !== 'discover') {
                  setAndroidDiscoverSub('list');
                }
                setAndroidTab(tab);
              }}
            />
          )}
        </div>
      ) : (
        <>
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
          className="fixed inset-0 z-40 bg-black/55 lg:hidden"
        />
      )}

      {/* COLLAPSIBLE RESPONSIVE SIDEBAR */}
      <aside
        aria-label="Conversation sidebar"
        aria-hidden={!sidebarOpen}
        className={`fixed inset-y-0 left-0 z-50 flex h-[100dvh] w-[min(84vw,288px)] max-w-[calc(100vw-2.5rem)] flex-col overflow-hidden border-r border-slate-900/10 bg-[#eef0f4] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] transition-transform duration-200 ease-out lg:static lg:z-auto lg:h-full lg:max-w-none lg:translate-x-0 lg:pt-0 lg:pb-0 lg:pl-0 lg:transition-[width] lg:duration-200 dark:border-white/8 dark:bg-[#0d0f14] ${
          sidebarOpen
            ? 'translate-x-0 lg:w-[272px] lg:shrink-0'
            : 'pointer-events-none -translate-x-full lg:invisible lg:w-0 lg:shrink-0 lg:border-r-0'
        }`}
      >
        <div className="flex h-full min-h-0 w-full min-w-0 flex-col lg:w-[272px]">
          {/* Sidebar Brand Header (fixed top) */}
          <div className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-slate-900/8 px-3.5 dark:border-white/8">
            <button
              type="button"
              onClick={handleNewChat}
              className="flex min-w-0 items-center gap-2.5 text-left"
            >
              <ConanLogoMark className="h-7 w-7 shrink-0" />
              <span className="truncate font-display text-sm font-semibold tracking-[0.2em] text-slate-950 dark:text-white">
                CONAN
              </span>
            </button>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              aria-label="Close sidebar"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-900/8 hover:text-slate-950 lg:hidden dark:text-slate-400 dark:hover:bg-white/8 dark:hover:text-white"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {/* Primary Sidebar Actions (fixed below header, never squished) */}
          <div className="shrink-0 space-y-2 border-b border-slate-900/8 p-3 dark:border-white/8">
            <button
              type="button"
              onClick={handleNewChat}
              className="flex h-10 w-full items-center gap-2.5 rounded-xl bg-slate-900 px-3.5 text-sm font-medium text-white transition-colors hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
            >
              <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{isGuest ? 'Start New Chat' : 'New Chat'}</span>
            </button>

            {!isGuest && (
              <div className="relative">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  ref={searchInputRef}
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder="Search chats…"
                  aria-label="Search conversations"
                  className="h-9 w-full rounded-xl border border-slate-900/10 bg-white pr-3 pl-8.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500/60 focus:outline-none dark:border-white/10 dark:bg-[#14171f] dark:text-slate-100 dark:placeholder:text-slate-500"
                />
              </div>
            )}

            {/* Collapsible Explore Tools (scrolls internally so history stays visible) */}
            <div>
              <button
                type="button"
                onClick={() => setToolsExpanded((prev) => !prev)}
                aria-expanded={toolsExpanded}
                className="flex h-9 w-full items-center justify-between gap-2 rounded-lg px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-900/6 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-white/[0.06] dark:hover:text-white"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <Sparkles className="h-3.5 w-3.5 shrink-0 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                  <span className="truncate">Explore tools</span>
                </span>
                <ChevronDown
                  className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform duration-150 ${
                    toolsExpanded ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {toolsExpanded && (
                <div className="mt-1 max-h-[34dvh] space-y-0.5 overflow-y-auto overscroll-y-contain pl-1">
                  {onOpenMotion && (
                    <button
                      type="button"
                      onClick={() => {
                        if (window.innerWidth < 1024) setSidebarOpen(false);
                        onOpenMotion();
                      }}
                      className="flex min-h-[36px] w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-900/6 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-white/[0.06] dark:hover:text-white"
                    >
                      <Clapperboard className="h-3.5 w-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                      <span className="min-w-0 truncate">CONAN Motion</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      if (window.innerWidth < 1024) setSidebarOpen(false);
                      setVisualNotesTopic('');
                      setVisualNotesOpen(true);
                    }}
                    className="flex min-h-[36px] w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-900/6 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-white/[0.06] dark:hover:text-white"
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <ImagePlus className="h-3.5 w-3.5 shrink-0 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                      <span className="truncate">Notes Image Studio</span>
                    </span>
                    {isGuest && (
                      <span className="shrink-0 font-mono-tabular text-[11px] text-slate-500">
                        {guestQuota.imageGensRemaining}/{guestQuota.imageGenLimit}
                      </span>
                    )}
                  </button>

                  {!isGuest && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          if (window.innerWidth < 1024) setSidebarOpen(false);
                          setMemoryModalOpen(true);
                        }}
                        className="flex min-h-[36px] w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-900/6 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-white/[0.06] dark:hover:text-white"
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <Brain className="h-3.5 w-3.5 shrink-0 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                          <span className="truncate">Memory</span>
                        </span>
                        <span className="shrink-0 font-mono-tabular text-[11px] text-slate-500">
                          {memories.filter((m) => m.enabled).length}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (window.innerWidth < 1024) setSidebarOpen(false);
                          setStudentHubInitialTab('quizzes');
                          setStudentHubInitialQuizView('library');
                          setStudentHubOpen(true);
                        }}
                        className="flex min-h-[36px] w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-900/6 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-white/[0.06] dark:hover:text-white"
                      >
                        <GraduationCap className="h-3.5 w-3.5 shrink-0 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                        <span className="min-w-0 truncate">Quizzes &amp; Practice</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (window.innerWidth < 1024) setSidebarOpen(false);
                          setStudentHubInitialTab('quizzes');
                          setStudentHubInitialQuizView('ai-generator');
                          setStudentHubOpen(true);
                        }}
                        className="flex min-h-[36px] w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-900/6 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-white/[0.06] dark:hover:text-white"
                      >
                        <Wand2 className="h-3.5 w-3.5 shrink-0 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                        <span className="min-w-0 truncate">AI Quiz Generator</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (window.innerWidth < 1024) setSidebarOpen(false);
                          setStudentHubInitialTab('leaderboard');
                          setStudentHubOpen(true);
                        }}
                        className="flex min-h-[36px] w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-900/6 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-white/[0.06] dark:hover:text-white"
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <Trophy className="h-3.5 w-3.5 shrink-0 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                          <span className="truncate">Student Hub</span>
                        </span>
                        <span className="inline-flex shrink-0 items-center gap-1 font-mono-tabular text-[11px] text-amber-600 dark:text-amber-400">
                          <Star className="h-3 w-3 fill-current" aria-hidden="true" />
                          {currentWeeklyStars}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (window.innerWidth < 1024) setSidebarOpen(false);
                          trackEvent('upgrade_clicked', { source: 'chat_sidebar' });
                          setBillingModalOpen(true);
                        }}
                        className="flex min-h-[36px] w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-900/6 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-white/[0.06] dark:hover:text-white"
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <CreditCard className="h-3.5 w-3.5 shrink-0 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                          <span className="truncate">Plans &amp; Billing</span>
                        </span>
                        <span className="shrink-0 text-[11px] text-slate-500">{activePlanMeta.shortName}</span>
                      </button>
                    </>
                  )}
                </div>
              )}
          </div>
        </div>

        {/* Recent Conversations OR Guest Info (independent scroll) */}
        {isGuest ? (
          <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-y-contain px-3 py-2.5">
            <div className="rounded-xl border border-slate-900/10 bg-white p-3.5 dark:border-white/10 dark:bg-[#13161e]">
              <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300">
                <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
                <p className="text-xs font-semibold">Guest Trial</p>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                Chats are temporary in Guest Mode. Sign in free to save history and upload files.
              </p>

              <div className="mt-3 space-y-2 border-t border-slate-900/8 pt-3 text-xs dark:border-white/8">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Free chats left</span>
                  <span className="font-mono-tabular font-semibold text-slate-900 dark:text-white">
                    {guestQuota.chatTurnsRemaining} / {guestQuota.chatTurnLimit}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                  <div
                    className="h-full rounded-full bg-blue-600 transition-all dark:bg-blue-400"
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
                <div className="flex items-center justify-between pt-1">
                  <span className="text-slate-500 dark:text-slate-400">Notes images left</span>
                  <span className="font-mono-tabular font-semibold text-slate-900 dark:text-white">
                    {guestQuota.imageGensRemaining} / {guestQuota.imageGenLimit}
                  </span>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-y-contain px-2.5 py-2">
            <p className="px-2.5 pb-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Recent
            </p>

            {conversationsLoading ? (
              <div className="space-y-2 px-2" aria-label="Loading conversations">
                {[0, 1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="h-8 animate-pulse rounded-lg bg-slate-900/6 dark:bg-white/[0.05]"
                  />
                ))}
              </div>
            ) : filteredConversations.length === 0 ? (
              <p className="px-2.5 py-4 text-xs text-slate-500 dark:text-slate-400">
                {searchQuery ? 'No matching conversations.' : 'Your conversations will appear here.'}
              </p>
            ) : (
              <ul className="space-y-0.5">
                {filteredConversations.map((conv) => {
                  const isActive = conv.id === activeConversationId;
                  const isEditing = editingConvId === conv.id;
                  const isConfirmDelete = confirmDeleteConvId === conv.id;

                  return (
                    <li key={conv.id} className="group relative">
                      {isEditing ? (
                        <div className="flex items-center gap-1 rounded-lg border border-blue-500/50 bg-white px-2 py-1.5 dark:bg-[#161a24]">
                          <input
                            type="text"
                            autoFocus
                            maxLength={120}
                            autoComplete="off"
                            autoCorrect="off"
                            spellCheck={false}
                            value={editingTitle}
                            onChange={(e) => setEditingTitle(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                              if (e.key === 'Enter') void handleSaveRename(conv.id);
                              if (e.key === 'Escape') setEditingConvId(null);
                            }}
                            className="conan-bare-input w-full bg-transparent text-xs text-slate-900 caret-[#10b981] focus:outline-none dark:text-white"
                          />
                          <button
                            type="button"
                            onClick={() => void handleSaveRename(conv.id)}
                            aria-label="Save conversation name"
                            className="rounded p-1 text-blue-600 hover:bg-blue-500/10 dark:text-blue-400"
                          >
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      ) : isConfirmDelete ? (
                        <div className="rounded-lg border border-rose-500/35 bg-rose-50 p-2 text-[11px] text-rose-900 dark:bg-rose-500/10 dark:text-rose-100">
                          <p className="truncate">Delete "{conv.title}"?</p>
                          <div className="mt-1.5 flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleConfirmDeleteConversation(conv.id)}
                              className="rounded bg-rose-600 px-2 py-1 font-semibold text-white hover:bg-rose-500"
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteConvId(null)}
                              className="rounded border border-slate-900/15 px-2 py-1 text-slate-700 hover:bg-white dark:border-white/15 dark:text-slate-200 dark:hover:bg-white/10"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div
                          className={`flex items-center justify-between rounded-lg px-2.5 py-2 transition-colors ${
                            isActive
                              ? 'bg-slate-900/10 text-slate-950 dark:bg-white/10 dark:text-white'
                              : 'text-slate-700 hover:bg-slate-900/5 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-white/[0.05] dark:hover:text-white'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => handleSelectConversation(conv.id)}
                            className="flex min-w-0 flex-1 items-center gap-2 text-left"
                          >
                            <MessageSquare
                              className={`h-3.5 w-3.5 shrink-0 ${
                                isActive
                                  ? 'text-blue-600 dark:text-blue-400'
                                  : 'text-slate-400 dark:text-slate-500'
                              }`}
                              aria-hidden="true"
                            />
                            <span className="truncate text-[13px]">{conv.title}</span>
                          </button>

                          <div className="ml-1 flex shrink-0 items-center gap-0.5 opacity-100 transition-opacity lg:opacity-0 lg:group-hover:opacity-100">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingConvId(conv.id);
                                setEditingTitle(conv.title);
                              }}
                              aria-label={`Rename ${conv.title}`}
                              className="rounded p-1 text-slate-500 hover:bg-slate-900/8 hover:text-slate-950 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
                            >
                              <Pencil className="h-3 w-3" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteConvId(conv.id)}
                              aria-label={`Delete ${conv.title}`}
                              className="rounded p-1 text-slate-500 hover:bg-rose-500/15 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-rose-500/20 dark:hover:text-rose-200"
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
        )}

        {/* Sidebar Quick Controls: Voice Studio & Theme (keeps main chat header clutter-free) */}
        <div className="shrink-0 grid grid-cols-2 gap-1.5 border-t border-slate-900/8 px-3 pt-2.5 pb-1 dark:border-white/8">
          <button
            type="button"
            onClick={() => {
              triggerHaptic('light');
              if (window.innerWidth < 1024) setSidebarOpen(false);
              setVoiceModalOpen(true);
            }}
            className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-slate-900/8 bg-white px-2 text-xs font-medium text-slate-700 transition-colors hover:border-blue-500/40 hover:text-slate-950 dark:border-white/8 dark:bg-white/[0.04] dark:text-slate-300 dark:hover:border-blue-400/40 dark:hover:text-white"
          >
            <Volume2 className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            <span className="truncate">Voice</span>
          </button>
          <button
            type="button"
            onClick={() => {
              triggerHaptic('light');
              toggleThemeMode();
              pushToast(isDark ? 'Switched to Light mode' : 'Switched to Dark mode', 'info');
            }}
            className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-slate-900/8 bg-white px-2 text-xs font-medium text-slate-700 transition-colors hover:border-slate-900/20 hover:text-slate-950 dark:border-white/8 dark:bg-white/[0.04] dark:text-slate-300 dark:hover:border-white/20 dark:hover:text-white"
          >
            {isDark ? (
              <Sun className="h-3.5 w-3.5 shrink-0 text-amber-400" aria-hidden="true" />
            ) : (
              <Moon className="h-3.5 w-3.5 shrink-0 text-slate-600" aria-hidden="true" />
            )}
            <span className="truncate">{isDark ? 'Light' : 'Dark'}</span>
          </button>
        </div>

        {/* Sidebar Footer: Guest Sign-In OR Clean Profile + Settings (fixed bottom) */}
        {isGuest ? (
          <div className="shrink-0 space-y-2 p-3 pt-1.5">
            <button
              type="button"
              onClick={() => onRequireAuth?.()}
              className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-blue-500"
            >
              <LogIn className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Sign In Free</span>
            </button>
            <button
              type="button"
              onClick={onGoHome}
              className="flex h-9 w-full items-center justify-center gap-2 rounded-xl border border-slate-900/10 px-3 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-900/5 hover:text-slate-950 dark:border-white/10 dark:text-slate-400 dark:hover:bg-white/[0.05] dark:hover:text-white"
            >
              <Home className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Back to Home</span>
            </button>
          </div>
        ) : (
          <div className="shrink-0 p-3 pt-1.5">
            {latestPendingTx && (
              <button
                type="button"
                onClick={() => setBillingModalOpen(true)}
                className="mb-2 flex w-full items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] font-medium text-amber-800 dark:text-amber-200"
              >
                <span className="flex min-w-0 items-center gap-1.5">
                  <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span className="truncate">UPI Pending</span>
                </span>
                <span className="shrink-0 font-mono-tabular">₹{latestPendingTx.amountInr}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (window.innerWidth < 1024) setSidebarOpen(false);
                setAccountModalOpen(true);
              }}
              aria-label="Open profile and settings"
              className="flex h-12 w-full items-center gap-2.5 rounded-xl px-2 text-left transition-colors hover:bg-slate-900/6 dark:hover:bg-white/[0.06]"
            >
              <StudentAvatar
                photoUrl={activePhotoUrl}
                displayName={profile.displayName}
                size="sm"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                    {profile.displayName}
                  </p>
                  <SubscriptionBadge tier={badgeTier} size="xs" showLabel={false} />
                </div>
                <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                  {activePlanMeta.shortName} ·{' '}
                  {activeValidityTrack
                    ? `${activeValidityTrack.daysLeft}d left`
                    : `${dailyTurnsRemaining} left today`}
                </p>
              </div>
              <Settings className="h-4 w-4 shrink-0 text-slate-400 dark:text-slate-500" aria-hidden="true" />
            </button>
          </div>
        )}
        </div>
      </aside>

      {/* MAIN CHAT PANEL (supports drag-and-drop file/photo upload anywhere) */}
      <div
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className="relative z-10 flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
      >
        {isDraggingFile && (
          <div className="pointer-events-none absolute inset-3 z-30 flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-blue-500 bg-white/92 text-center dark:bg-[#090a0d]/92">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-blue-500/12 text-blue-600 dark:text-blue-400">
              <ImagePlus className="h-6 w-6" aria-hidden="true" />
            </div>
            <p className="font-display text-lg font-semibold text-slate-950 dark:text-white">
              Drop image or document
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              PNG, JPEG, WebP, PDF, or study notes
            </p>
          </div>
        )}

        {/* Minimal Single-Row Header: Branding/History · Unified Mode Switcher · Primary Action */}
        <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-slate-900/8 bg-[#f6f7f9] px-3 pt-[env(safe-area-inset-top)] sm:px-4 dark:border-white/8 dark:bg-[#090a0d]">
          <div className="flex min-w-0 items-center gap-2 lg:flex-1">
            <button
              type="button"
              onClick={() => setSidebarOpen((prev) => !prev)}
              aria-label={sidebarOpen ? 'Close menu and chat history' : 'Open menu and chat history'}
              title="Menu & history"
              className="conan-press flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-600 transition-colors hover:bg-slate-900/6 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-white/8 dark:hover:text-white"
            >
              <Menu className="h-[18px] w-[18px]" aria-hidden="true" />
            </button>

            <span
              className={`font-display text-sm font-semibold tracking-[0.18em] text-slate-950 whitespace-nowrap dark:text-white ${
                sidebarOpen ? 'lg:hidden' : 'inline'
              }`}
            >
              CONAN AI
            </span>

            {!isGuest && activeSurface === 'chat' && (
              <select
                aria-label="Choose AI model"
                value={selectedModel}
                onChange={(e) => void handleModelSwitch(e.target.value as ConanModelId)}
                className="hidden h-8 min-w-0 max-w-[164px] truncate rounded-lg border border-slate-900/10 bg-white px-2 text-xs font-medium text-slate-800 focus:border-blue-500/60 focus:outline-none sm:block dark:border-white/10 dark:bg-[#14171f] dark:text-slate-100"
              >
                {models.map((m) => (
                  <option key={m.id} value={m.id} className="bg-white text-slate-900 dark:bg-[#14171f] dark:text-white">
                    {m.label}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="hidden shrink-0 lg:flex lg:items-center">
            <ConanModeSelector
              activeMode={activeSurface}
              compact
              onSelectChat={() => setActiveSurface('chat')}
              onSelectMotion={onOpenMotion}
            />
          </div>

          <div className="flex shrink-0 items-center justify-end gap-1.5 lg:flex-1">
            {isGuest ? (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('light');
                  onRequireAuth?.();
                }}
                className="conan-press inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
              >
                <LogIn className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Sign In</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('light');
                  setActiveSurface('chat');
                  handleNewChat();
                }}
                aria-label="New chat"
                title="New chat"
                className="conan-press flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-600 transition-colors hover:bg-slate-900/6 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-white/8 dark:hover:text-white"
              >
                <Plus className="h-[18px] w-[18px]" aria-hidden="true" />
              </button>
            )}
          </div>
        </header>

        {/* Compact Mobile Mode Switcher (keeps sticky chrome minimal & thumb-friendly) */}
        <div className="shrink-0 border-b border-slate-900/8 bg-[#f6f7f9] px-3 py-2 lg:hidden dark:border-white/8 dark:bg-[#090a0d]">
          <ConanModeSelector
            activeMode={activeSurface}
            fullWidthMobile
            onSelectChat={() => {
              triggerHaptic('light');
              setActiveSurface('chat');
            }}
            onSelectMotion={() => {
              triggerHaptic('light');
              onOpenMotion?.();
            }}
          />
        </div>

        {renderPlanBanners()}

        {activeSurface === 'image' ? (
          <ImageStudioView
            profile={profile}
            effectivePlanId={effectivePlanId}
            isAdminUser={isAdminUser}
            isGuest={isGuest}
            guestImagesRemaining={guestQuota.imageGensRemaining}
            guestImageLimit={guestQuota.imageGenLimit}
            entitlementToken={isGuest ? undefined : billingAccount?.entitlementToken}
            capabilities={mediaCapabilities}
            onRequireAuth={onRequireAuth}
            onOpenBilling={() => {
              if (isGuest) onRequireAuth?.();
              else setBillingModalOpen(true);
            }}
            onGuestQuotaUpdate={(used, remaining) =>
              setGuestQuota((prev) => ({
                ...prev,
                imageGensUsed: used,
                imageGensRemaining: remaining,
              }))
            }
            onPreviewImage={handlePreviewImage}
            onToast={pushToast}
          />
        ) : activeSurface === 'video' ? (
          <VideoStudioView
            userId={user?.uid || null}
            isGuest={isGuest}
            capabilities={mediaCapabilities}
            onOpenMotion={onOpenMotion}
          />
        ) : (
          renderChatMainAndComposer(false)
        )}
      </div>
        </>
      )}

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
            uiThemeMode={themeMode}
            onChangeUiThemeMode={(next) => {
              setThemeMode(next);
              pushToast(`Switched to ${next === 'dark' ? 'Dark' : 'Light'} mode`, 'info');
            }}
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

          {/* CONAN Student Hub: All-Time Leaderboard, Profile Customization & Stars */}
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
            isAdminUser={isAdminUser}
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

          {/* CONAN MEMORY Persistent Context Manager */}
          <ConanMemoryModal
            open={memoryModalOpen}
            uid={user.uid}
            memories={memories}
            memoryEnabled={memoryEnabled}
            onToggleMemoryEnabled={handleToggleMemoryEnabled}
            onClose={() => setMemoryModalOpen(false)}
          />
        </>
      )}

      {/* Shared Voice Studio Modal (8 Human Presets + Style & Quality Modes) */}
      <MyVoiceModal
        open={voiceModalOpen}
        language="hinglish"
        speech={chatSpeech}
        onClose={() => {
          chatSpeech.stop();
          setVoiceModalOpen(false);
        }}
      />

      {/* Global Accessible Toast Notifications */}
      <ConanToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
