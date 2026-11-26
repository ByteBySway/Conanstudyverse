import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion, useScroll } from 'motion/react';
import {
  ArrowRight,
  Atom,
  Compass,
  Globe2,
  Sparkles,
} from 'lucide-react';
import { AdSlot } from './components/AdSlot';
import { CustomCursor } from './components/CustomCursor';
import { FocusFlashCardSection } from './components/FocusFlashCardSection';
import { HomeHeroStage } from './components/HomeHeroStage';
import { Navbar } from './components/Navbar';
import { PyqBankFlashcard } from './components/PyqBankFlashcard';
import { SideVerticalBadge } from './components/SideVerticalBadge';
import { SiteFooter } from './components/SiteFooter';
import { SpotlightCard } from './components/SpotlightCard';
import { StudyCircleHomeCard } from './components/StudyCircleHomeCard';
import { TestSkillHomeCard } from './components/TestSkillHomeCard';
import { SUBJECTS } from './data/curriculum';
import { TEST_SKILL_XP_PER_CORRECT } from './data/testSkill';
import { SUBJECT_THUMBNAILS } from './data/subjectMedia';
import { initAnalytics, trackChapterVisit, trackFocusSession, trackPageView } from './lib/analytics';
import {
  checkIsAdminUser,
  ensureUserCloudProfile,
  isFirestoreOfflineError,
  readCachedCloudProfile,
  recordQuizAttemptToCloud,
  reloadCurrentUserAuth,
  signInWithGoogle,
  signOutFirebase,
  subscribeToAuth,
  syncStudyProgressToCloud,
} from './lib/firebase';
import {
  PRODUCTION_SITE_ORIGIN,
  type RouteState,
  getChapterPath,
  getPyqSubjectPath,
  getSeoMetadata,
  getSubjectPath,
  getTestSkillPath,
  normalizeAdsenseClientId,
  parseLocationRoute,
  routeToPath,
} from './lib/seo';
import { computeFocusXp, computeQuizXp, computeStudyRank } from './lib/ranking';
import {
  STUDY_CIRCLE_MODERATION_EVENT,
  type ModerationWarningPayload,
} from './lib/profanityModeration';
import { SESSION_REVOKED_EVENT } from './lib/studyCircleEconomyApi';
import type {
  Chapter,
  FocusLocalStats,
  PyqSubjectSlug,
  StudentProfile,
  SubjectId,
  TestSkillLocalState,
  UserCloudProgress,
} from './types/studyverse';
import type { StudyCircleSection } from './types/studyCircle';

const SubjectChaptersPage = lazy(() =>
  import('./components/SubjectChaptersPage').then((m) => ({ default: m.SubjectChaptersPage })),
);
const ChapterPageFlipView = lazy(() =>
  import('./components/ChapterPageFlipView').then((m) => ({ default: m.ChapterPageFlipView })),
);
const PyqBankPage = lazy(() =>
  import('./components/PyqBankPage').then((m) => ({ default: m.PyqBankPage })),
);
const TestSkillHubPage = lazy(() =>
  import('./components/TestSkillHubPage').then((m) => ({ default: m.TestSkillHubPage })),
);
const StudyCircleShell = lazy(() =>
  import('./components/studyCircle/StudyCircleShell').then((m) => ({
    default: m.StudyCircleShell,
  })),
);
const AdminPyqPage = lazy(() =>
  import('./components/AdminPyqPage').then((m) => ({ default: m.AdminPyqPage })),
);
const AdminStudyCirclePage = lazy(() =>
  import('./components/studyCircle/AdminStudyCirclePage').then((m) => ({
    default: m.AdminStudyCirclePage,
  })),
);
const ParentalConsentPage = lazy(() =>
  import('./components/ParentalConsentPage').then((m) => ({ default: m.ParentalConsentPage })),
);
const TrustInfoPage = lazy(() =>
  import('./components/TrustInfoPage').then((m) => ({ default: m.TrustInfoPage })),
);
const GrowthDashboardModal = lazy(() =>
  import('./components/GrowthDashboardModal').then((m) => ({ default: m.GrowthDashboardModal })),
);
const LeaderboardModal = lazy(() =>
  import('./components/LeaderboardModal').then((m) => ({ default: m.LeaderboardModal })),
);
const AuthModal = lazy(() =>
  import('./components/AuthModal').then((m) => ({ default: m.AuthModal })),
);

const STORAGE_KEYS = {
  student: 'studyverse_student_v1',
  focusGuest: 'studyverse_focus_guest_v1',
  focusLegacyStats: 'studyverse_focus_stats_v1',
  focusLegacyMins: 'studyverse_focus_mins_v1',
  quizGuest: 'studyverse_quiz_guest_v1',
};

const EMPTY_FOCUS_STATS: FocusLocalStats = {
  focusMinutes: 0,
  focusSessions: 0,
  focusXp: 0,
};

const EMPTY_QUIZ_STATE: TestSkillLocalState = {
  version: 1,
  bankedQuestionIds: [],
  quizzesCompleted: 0,
  totalQuestionsAttempted: 0,
  chapters: {},
};

function getFocusStorageKey(uid: string | null): string {
  return uid ? `studyverse_focus_u_${uid}` : STORAGE_KEYS.focusGuest;
}

function getQuizStorageKey(uid: string | null): string {
  return uid ? `studyverse_quiz_u_${uid}` : STORAGE_KEYS.quizGuest;
}

function syncClientSeoHead(route: RouteState) {
  if (typeof document === 'undefined') return;
  const host = typeof window !== 'undefined' ? window.location.hostname.toLowerCase() : '';
  const isCustomOrProdHost =
    typeof window !== 'undefined' &&
    window.location.protocol === 'https:' &&
    host !== '' &&
    host !== 'localhost' &&
    host !== '127.0.0.1' &&
    !host.endsWith('.run.app') &&
    !host.endsWith('.vercel.app') &&
    host !== 'www.conanstudy.co.in';
  const origin = isCustomOrProdHost ? window.location.origin : PRODUCTION_SITE_ORIGIN;
  const seo = getSeoMetadata(route, origin);

  document.title = seo.title;

  const setMeta = (selector: string, attr: 'name' | 'property', key: string, content: string) => {
    let el = document.head.querySelector<HTMLMetaElement>(selector);
    if (!el) {
      el = document.createElement('meta');
      el.setAttribute(attr, key);
      document.head.appendChild(el);
    }
    el.setAttribute('content', content);
  };

  setMeta('meta[name="description"]', 'name', 'description', seo.description);
  setMeta('meta[name="keywords"]', 'name', 'keywords', seo.keywords);
  setMeta('meta[name="robots"]', 'name', 'robots', seo.robots);
  setMeta('meta[property="og:title"]', 'property', 'og:title', seo.title);
  setMeta('meta[property="og:description"]', 'property', 'og:description', seo.description);
  setMeta('meta[property="og:url"]', 'property', 'og:url', seo.canonicalUrl);
  setMeta('meta[property="og:type"]', 'property', 'og:type', seo.ogType);
  setMeta('meta[property="og:image"]', 'property', 'og:image', seo.ogImage);
  setMeta('meta[property="og:image:alt"]', 'property', 'og:image:alt', seo.ogImageAlt);
  setMeta('meta[name="twitter:title"]', 'name', 'twitter:title', seo.title);
  setMeta('meta[name="twitter:description"]', 'name', 'twitter:description', seo.description);
  setMeta('meta[name="twitter:image"]', 'name', 'twitter:image', seo.ogImage);
  setMeta('meta[name="twitter:image:alt"]', 'name', 'twitter:image:alt', seo.ogImageAlt);

  const adsenseAccount = normalizeAdsenseClientId(import.meta.env.VITE_ADSENSE_CLIENT_ID);
  if (adsenseAccount) {
    setMeta('meta[name="google-adsense-account"]', 'name', 'google-adsense-account', adsenseAccount);
  }

  let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!canonical) {
    canonical = document.createElement('link');
    canonical.setAttribute('rel', 'canonical');
    document.head.appendChild(canonical);
  }
  canonical.setAttribute('href', seo.canonicalUrl);

  let jsonLd = document.head.querySelector<HTMLScriptElement>('#studyverse-jsonld');
  if (!jsonLd) {
    jsonLd = document.createElement('script');
    jsonLd.id = 'studyverse-jsonld';
    jsonLd.type = 'application/ld+json';
    document.head.appendChild(jsonLd);
  }
  jsonLd.textContent = JSON.stringify(seo.schemaJson);
}

function readJsonStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJsonStorage(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

function readFocusForOwner(uid: string | null): FocusLocalStats {
  const key = getFocusStorageKey(uid);
  const stored = readJsonStorage<FocusLocalStats | null>(key, null);
  if (stored && typeof stored.focusMinutes === 'number') {
    const mins = Math.max(0, Math.round(stored.focusMinutes));
    const sessions = Math.max(mins > 0 ? 1 : 0, Math.round(stored.focusSessions || 0));
    return {
      focusMinutes: mins,
      focusSessions: sessions,
      focusXp: computeFocusXp(mins),
    };
  }
  if (uid) {
    return { ...EMPTY_FOCUS_STATS };
  }

  const legacyStats = readJsonStorage<FocusLocalStats | null>(STORAGE_KEYS.focusLegacyStats, null);
  if (legacyStats && typeof legacyStats.focusMinutes === 'number') {
    const mins = Math.max(0, Math.round(legacyStats.focusMinutes));
    const sessions = Math.max(mins > 0 ? 1 : 0, Math.round(legacyStats.focusSessions || 0));
    const normalized = {
      focusMinutes: mins,
      focusSessions: sessions,
      focusXp: computeFocusXp(mins),
    };
    writeJsonStorage(STORAGE_KEYS.focusGuest, normalized);
    try {
      window.localStorage.removeItem(STORAGE_KEYS.focusLegacyStats);
      window.localStorage.removeItem(STORAGE_KEYS.focusLegacyMins);
    } catch {
      // Ignore
    }
    return normalized;
  }

  const legacyMins = Math.max(0, Math.round(readJsonStorage<number>(STORAGE_KEYS.focusLegacyMins, 0)));
  if (legacyMins > 0) {
    const normalized = {
      focusMinutes: legacyMins,
      focusSessions: 1,
      focusXp: computeFocusXp(legacyMins),
    };
    writeJsonStorage(STORAGE_KEYS.focusGuest, normalized);
    return normalized;
  }
  return { ...EMPTY_FOCUS_STATS };
}

function readQuizForOwner(uid: string | null): TestSkillLocalState {
  const stored = readJsonStorage<Partial<TestSkillLocalState> | null>(
    getQuizStorageKey(uid),
    null,
  );
  if (!stored || typeof stored !== 'object') {
    return { ...EMPTY_QUIZ_STATE, bankedQuestionIds: [], chapters: {} };
  }
  const banked = Array.isArray(stored.bankedQuestionIds)
    ? Array.from(new Set(stored.bankedQuestionIds.filter((id) => typeof id === 'string')))
    : [];
  const chapters: TestSkillLocalState['chapters'] = {};
  if (stored.chapters && typeof stored.chapters === 'object') {
    Object.entries(stored.chapters).forEach(([chId, val]) => {
      if (!val || typeof val !== 'object') return;
      chapters[chId] = {
        bestScore: Math.max(0, Number(val.bestScore || 0)),
        lastScore: Math.max(0, Number(val.lastScore || 0)),
        attempts: Math.max(0, Number(val.attempts || 0)),
        masteredQuestionIds: Array.isArray(val.masteredQuestionIds)
          ? Array.from(new Set(val.masteredQuestionIds.filter((x) => typeof x === 'string')))
          : [],
        lastAttemptedAt: typeof val.lastAttemptedAt === 'string' ? val.lastAttemptedAt : undefined,
      };
    });
  }
  return {
    version: 1,
    bankedQuestionIds: banked,
    quizzesCompleted: Math.max(0, Math.round(Number(stored.quizzesCompleted || 0))),
    totalQuestionsAttempted: Math.max(
      banked.length,
      Math.round(Number(stored.totalQuestionsAttempted || 0)),
    ),
    chapters,
  };
}

function SubjectCardIcon({ id, className }: { id: SubjectId; className?: string }) {
  if (id === 'maths') return <Compass className={className} aria-hidden="true" />;
  if (id === 'science') return <Atom className={className} aria-hidden="true" />;
  return <Globe2 className={className} aria-hidden="true" />;
}

export default function App() {
  const initialStudent = useMemo(
    () => readJsonStorage<StudentProfile | null>(STORAGE_KEYS.student, null),
    [],
  );
  const initialOwnerUid = initialStudent?.uid ?? null;

  const [student, setStudent] = useState<StudentProfile | null>(initialStudent);
  const [focusStats, setFocusStats] = useState<FocusLocalStats>(() =>
    readFocusForOwner(initialOwnerUid),
  );
  const [quizState, setQuizState] = useState<TestSkillLocalState>(() =>
    readQuizForOwner(initialOwnerUid),
  );

  // Strictly default Focus Flash Card & Timer to OFF / collapsed on initial load and page reload
  const [focusPanelOpen, setFocusPanelOpen] = useState<boolean>(false);
  const [focusRunning, setFocusRunning] = useState<boolean>(false);

  const [cloudProgress, setCloudProgress] = useState<UserCloudProgress | null>(() =>
    initialOwnerUid ? readCachedCloudProfile(initialOwnerUid) : null,
  );
  const [penaltyXp, setPenaltyXp] = useState<number>(() =>
    initialOwnerUid ? Math.max(0, Number(readCachedCloudProfile(initialOwnerUid)?.penaltyXp || 0)) : 0,
  );

  const [route, setRoute] = useState<RouteState>(() => {
    if (typeof window === 'undefined') return { view: 'home' };
    return parseLocationRoute(window.location.pathname, window.location.hash);
  });
  const [dashboardOpen, setDashboardOpen] = useState(false);
  const [dashboardTab, setDashboardTab] = useState<'progress' | 'privacy'>('progress');
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'signup'>('login');
  const [authSuccessMessage, setAuthSuccessMessage] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [emailVerified, setEmailVerified] = useState(false);

  const [autoRotateEnabled, setAutoRotateEnabled] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && window.matchMedia) {
      return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
    return true;
  });

  // Refs to isolate active user progress across multiple accounts on the same browser
  const activeOwnerUidRef = useRef<string | null>(initialOwnerUid);
  const focusStatsRef = useRef(focusStats);
  focusStatsRef.current = focusStats;
  const quizStateRef = useRef(quizState);
  quizStateRef.current = quizState;

  // Firebase Auth listener + Multi-account Isolated Hydration + Cloud Reconciliation
  useEffect(() => {
    const unsub = subscribeToAuth((firebaseUser) => {
      if (!firebaseUser) {
        activeOwnerUidRef.current = null;
        setCloudProgress(null);
        setPenaltyXp(0);
        setStudent(null);
        setIsAdmin(false);
        setEmailVerified(false);
        setFocusStats(readFocusForOwner(null));
        setQuizState(readQuizForOwner(null));
        return;
      }

      const uid = firebaseUser.uid;
      setEmailVerified(Boolean(firebaseUser.emailVerified));
      void checkIsAdminUser(firebaseUser).then((flag) => {
        if (activeOwnerUidRef.current === uid) {
          setIsAdmin(flag);
        }
      });

      const transitioningFromGuest = activeOwnerUidRef.current === null;
      const scopedFocus = readFocusForOwner(uid);
      const scopedQuiz = readQuizForOwner(uid);
      const hasScopedData =
        scopedFocus.focusMinutes > 0 ||
        scopedQuiz.bankedQuestionIds.length > 0 ||
        scopedQuiz.quizzesCompleted > 0;

      // Only carry guest progress over if signing in fresh from guest AND this account has no local scoped cache yet
      let nextFocus = { ...scopedFocus };
      let nextQuiz = scopedQuiz;
      if (transitioningFromGuest && !hasScopedData) {
        const guestFocus = focusStatsRef.current;
        const guestQuiz = quizStateRef.current;
        if (guestFocus.focusMinutes > 0) {
          nextFocus = { ...guestFocus };
        }
        if (
          guestQuiz.bankedQuestionIds.length > 0 ||
          guestQuiz.quizzesCompleted > 0 ||
          guestQuiz.totalQuestionsAttempted > 0
        ) {
          nextQuiz = guestQuiz;
        }
        // Clear guest cache after adoption so a future different account doesn't inherit it
        try {
          window.localStorage.removeItem(STORAGE_KEYS.focusGuest);
          window.localStorage.removeItem(STORAGE_KEYS.quizGuest);
        } catch {
          // Ignore
        }
      }

      activeOwnerUidRef.current = uid;
      setFocusStats(nextFocus);
      setQuizState(nextQuiz);

      const cachedProfile = readCachedCloudProfile(uid);
      if (cachedProfile) {
        setCloudProgress(cachedProfile);
        setPenaltyXp(Math.max(0, Number(cachedProfile.penaltyXp || 0)));
      }
      setStudent((prev) => ({
        uid,
        name:
          cachedProfile?.displayName ||
          firebaseUser.displayName ||
          firebaseUser.email?.split('@')[0] ||
          (prev?.uid === uid ? prev.name : '') ||
          'Class 10 Scholar',
        email: cachedProfile?.email || firebaseUser.email || '',
        photoURL: firebaseUser.photoURL || undefined,
        targetStream: cachedProfile?.targetStream || 'Board Exam Mastery',
        joinedAt: prev?.uid === uid ? prev.joinedAt : new Date().toISOString(),
        ageCategory: cachedProfile?.ageCategory,
        parentalConsentStatus: cachedProfile?.parentalConsentStatus,
        parentEmail: cachedProfile?.parentEmail,
        consentPrefs: cachedProfile?.consentPrefs,
        privacyPolicyVersion: cachedProfile?.privacyPolicyVersion,
      }));

      void ensureUserCloudProfile(
        firebaseUser,
        [],
        0,
        nextFocus.focusMinutes,
        nextFocus.focusSessions,
      )
        .then((profile) => {
          if (activeOwnerUidRef.current !== uid) return;
          setCloudProgress(profile);
          setPenaltyXp(Math.max(0, Number(profile.penaltyXp || 0)));
          setStudent({
            uid: profile.uid,
            name: profile.displayName,
            email: profile.email,
            photoURL: firebaseUser.photoURL || undefined,
            targetStream: profile.targetStream,
            joinedAt: new Date().toISOString(),
            ageCategory: profile.ageCategory,
            parentalConsentStatus: profile.parentalConsentStatus,
            parentEmail: profile.parentEmail,
            consentPrefs: profile.consentPrefs,
            privacyPolicyVersion: profile.privacyPolicyVersion,
          });

          setFocusStats((prev) => {
            const mergedMins = Math.max(prev.focusMinutes, profile.focusMinutes);
            const mergedSessions = Math.max(
              mergedMins > 0 ? 1 : 0,
              prev.focusSessions,
              profile.focusSessions ?? 0,
            );
            const mergedXp = computeFocusXp(mergedMins);
            if (
              mergedMins === prev.focusMinutes &&
              mergedSessions === prev.focusSessions &&
              mergedXp === prev.focusXp
            ) {
              return prev;
            }
            return {
              focusMinutes: mergedMins,
              focusSessions: mergedSessions,
              focusXp: mergedXp,
            };
          });

          setQuizState((prev) => {
            const nextCompleted = Math.max(prev.quizzesCompleted, profile.quizzesCompleted || 0);
            const nextTotalQ = Math.max(
              prev.totalQuestionsAttempted,
              profile.quizTotalQuestions || 0,
            );
            if (
              nextCompleted === prev.quizzesCompleted &&
              nextTotalQ === prev.totalQuestionsAttempted
            ) {
              return prev;
            }
            return {
              ...prev,
              quizzesCompleted: nextCompleted,
              totalQuestionsAttempted: nextTotalQ,
            };
          });
        })
        .catch((err) => {
          if (isFirestoreOfflineError(err)) {
            console.warn('Cloud profile hydration deferred while Firestore is offline.');
            return;
          }
          console.error('Failed to hydrate cloud profile:', err);
        });
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    const onModerationPenalty = (event: Event) => {
      const detail = (event as CustomEvent<ModerationWarningPayload>).detail;
      const deduction = Math.max(0, Number(detail?.deductedExp ?? 5));
      setPenaltyXp((prev) => {
        const next = prev + deduction;
        setCloudProgress((curr) => (curr ? { ...curr, penaltyXp: next } : curr));
        return next;
      });
    };
    window.addEventListener(STUDY_CIRCLE_MODERATION_EVENT, onModerationPenalty);
    return () => window.removeEventListener(STUDY_CIRCLE_MODERATION_EVENT, onModerationPenalty);
  }, []);

  // Scope local persistence strictly to active owner (guest vs uid)
  useEffect(() => {
    const ownerUid = activeOwnerUidRef.current;
    writeJsonStorage(getFocusStorageKey(ownerUid), focusStats);
  }, [focusStats, student?.uid]);

  useEffect(() => {
    const ownerUid = activeOwnerUidRef.current;
    writeJsonStorage(getQuizStorageKey(ownerUid), quizState);
  }, [quizState, student?.uid]);

  useEffect(() => {
    try {
      if (student?.uid) {
        window.localStorage.setItem(STORAGE_KEYS.student, JSON.stringify(student));
      } else {
        window.localStorage.removeItem(STORAGE_KEYS.student);
      }
    } catch {
      // Ignore storage errors
    }
  }, [student]);

  // Debounced sync of focus time & quiz rank metrics to Firestore (2.5s coalescing)
  useEffect(() => {
    if (!cloudProgress?.uid || !student?.uid || cloudProgress.uid !== student.uid) return;
    const totalCorrectCount = Math.max(
      cloudProgress.quizTotalCorrect || 0,
      quizState.bankedQuestionIds.length,
    );
    const totalAttemptedQuestions = Math.max(
      cloudProgress.quizTotalQuestions || 0,
      quizState.totalQuestionsAttempted,
      totalCorrectCount,
    );
    const completedCount = Math.max(
      cloudProgress.quizzesCompleted || 0,
      quizState.quizzesCompleted,
    );

    const timer = window.setTimeout(() => {
      void syncStudyProgressToCloud({
        uid: cloudProgress.uid,
        displayName: student.name || cloudProgress.displayName,
        targetStream: student.targetStream || cloudProgress.targetStream,
        watchedVideoIds: [],
        watchMinutes: 0,
        focusMinutes: focusStats.focusMinutes,
        focusSessions: focusStats.focusSessions,
        focusXp: focusStats.focusXp,
        quizzesCompleted: completedCount,
        quizTotalCorrect: totalCorrectCount,
        quizTotalQuestions: totalAttemptedQuestions,
      }).catch(() => {
        // Error surfaced cleanly in handleFirestoreError logs
      });
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [
    cloudProgress?.uid,
    cloudProgress?.displayName,
    cloudProgress?.targetStream,
    cloudProgress?.quizzesCompleted,
    cloudProgress?.quizTotalCorrect,
    cloudProgress?.quizTotalQuestions,
    student?.uid,
    student?.name,
    student?.targetStream,
    focusStats,
    quizState,
  ]);

  // Upgrade legacy hash links (#/subject/...) to clean SEO URLs & sync Back/Forward navigation
  useEffect(() => {
    if (window.location.hash.startsWith('#/subject/')) {
      const parsed = parseLocationRoute(window.location.pathname, window.location.hash);
      const cleanPath = routeToPath(parsed);
      window.history.replaceState(null, '', cleanPath);
      setRoute(parsed);
    }

    const syncFromLocation = () => {
      const parsed = parseLocationRoute(window.location.pathname, window.location.hash);
      setRoute(parsed);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    window.addEventListener('popstate', syncFromLocation);
    window.addEventListener('hashchange', syncFromLocation);
    return () => {
      window.removeEventListener('popstate', syncFromLocation);
      window.removeEventListener('hashchange', syncFromLocation);
    };
  }, []);

  // Initialize privacy-safe GA4 once
  useEffect(() => {
    initAnalytics();
  }, []);

  // Update <title>, <meta description>, <link rel="canonical">, OpenGraph, JSON-LD & GA4 page view
  useEffect(() => {
    syncClientSeoHead(route);
    const seo = getSeoMetadata(route);
    trackPageView(routeToPath(route), seo.title);
    if (route.view === 'chapter') {
      const subj = SUBJECTS.find((s) => s.id === route.subjectId);
      const ch = subj?.chapters.find((c) => c.id === route.chapterId);
      if (ch) {
        trackChapterVisit(route.subjectId, ch.number, ch.title);
      }
    }
  }, [route]);

  const navigateTo = useCallback((next: RouteState) => {
    const nextPath = routeToPath(next);
    if (window.location.pathname !== nextPath || window.location.hash) {
      window.history.pushState(null, '', nextPath);
    }
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleNavigateSection = useCallback(
    (sectionId: 'top' | 'subjects' | 'focus-studio') => {
      if (sectionId === 'focus-studio') {
        setFocusPanelOpen(true);
      }
      if (route.view !== 'home') {
        window.history.pushState(null, '', '/');
        setRoute({ view: 'home' });
        window.setTimeout(() => {
          document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 120);
      } else {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    },
    [route.view],
  );

  const { scrollYProgress: pageScrollProgress } = useScroll();

  const handleFocusProgress = useCallback((deltaMinutes: number, deltaSessions: number) => {
    if (deltaMinutes <= 0 && deltaSessions <= 0) return;
    setFocusStats((prev) => {
      const nextMins = Math.max(0, prev.focusMinutes + Math.max(0, deltaMinutes));
      const nextSessions = Math.max(
        nextMins > 0 ? 1 : 0,
        prev.focusSessions + Math.max(0, deltaSessions),
      );
      return {
        focusMinutes: nextMins,
        focusSessions: nextSessions,
        focusXp: computeFocusXp(nextMins),
      };
    });
    if (deltaMinutes > 0 && deltaSessions > 0) {
      trackFocusSession(deltaMinutes);
    }
  }, []);

  const handleOpenFocusSection = useCallback(() => {
    handleNavigateSection('focus-studio');
  }, [handleNavigateSection]);

  const handleToggleFocusPanel = useCallback(() => {
    setFocusPanelOpen((v) => !v);
  }, []);

  const handleOpenAuth = useCallback((mode: 'login' | 'signup' = 'login') => {
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  }, []);

  const handleCloseAuth = useCallback(() => {
    setAuthModalOpen(false);
  }, []);

  const handleAuthSuccess = useCallback((mode: 'login' | 'signup') => {
    setAuthModalOpen(false);
    setAuthSuccessMessage(
      mode === 'signup'
        ? 'Account created & signed in! Your progress now syncs to your profile and Leaderboard.'
        : 'Welcome back! Your cloud progress and Focus Rank are synced.',
    );
    setDashboardTab('progress');
    setDashboardOpen(true);
  }, []);

  const handleGoogleSignIn = useCallback(async () => {
    await signInWithGoogle();
    setAuthSuccessMessage('Signed in with Google! Your progress now syncs securely.');
  }, []);

  const handleSignOut = useCallback(async () => {
    activeOwnerUidRef.current = null;
    await signOutFirebase();
    setStudent(null);
    setCloudProgress(null);
    setIsAdmin(false);
    setEmailVerified(false);
    setAuthSuccessMessage(null);
    setFocusStats({ ...EMPTY_FOCUS_STATS });
    setQuizState({ ...EMPTY_QUIZ_STATE, bankedQuestionIds: [], chapters: {} });
    try {
      window.localStorage.removeItem(STORAGE_KEYS.student);
      window.localStorage.removeItem(STORAGE_KEYS.focusGuest);
      window.localStorage.removeItem(STORAGE_KEYS.quizGuest);
    } catch {
      // Ignore
    }
  }, []);

  useEffect(() => {
    const onRevoked = () => {
      void handleSignOut();
    };
    window.addEventListener(SESSION_REVOKED_EVENT, onRevoked);
    return () => window.removeEventListener(SESSION_REVOKED_EVENT, onRevoked);
  }, [handleSignOut]);

  const handleAnswerTestSkillQuestion = useCallback(
    (args: {
      subjectId: SubjectId;
      chapterId: string;
      questionId: string;
      isCorrect: boolean;
    }): { awardedXp: number; alreadyBanked: boolean } => {
      const current = quizStateRef.current;
      const alreadyBanked = current.bankedQuestionIds.includes(args.questionId);
      const awardedXp = args.isCorrect && !alreadyBanked ? TEST_SKILL_XP_PER_CORRECT : 0;

      setQuizState((prev) => {
        const nextBanked =
          args.isCorrect && !prev.bankedQuestionIds.includes(args.questionId)
            ? [...prev.bankedQuestionIds, args.questionId]
            : prev.bankedQuestionIds;

        const existingCh = prev.chapters[args.chapterId] ?? {
          bestScore: 0,
          lastScore: 0,
          attempts: 0,
          masteredQuestionIds: [],
        };

        const nextMasteredCh =
          args.isCorrect && !existingCh.masteredQuestionIds.includes(args.questionId)
            ? [...existingCh.masteredQuestionIds, args.questionId]
            : existingCh.masteredQuestionIds;

        return {
          ...prev,
          bankedQuestionIds: nextBanked,
          totalQuestionsAttempted: prev.totalQuestionsAttempted + 1,
          chapters: {
            ...prev.chapters,
            [args.chapterId]: {
              ...existingCh,
              masteredQuestionIds: nextMasteredCh,
            },
          },
        };
      });

      return { awardedXp, alreadyBanked };
    },
    [],
  );

  const handleCompleteChapterQuiz = useCallback(
    (args: {
      subjectId: SubjectId;
      chapter: Chapter;
      sessionScore: number;
      sessionQuestions: number;
    }) => {
      const latestQuiz = quizStateRef.current;
      const nextCompleted = latestQuiz.quizzesCompleted + 1;
      const totalUniqueCorrect = Math.max(
        cloudProgress?.quizTotalCorrect || 0,
        latestQuiz.bankedQuestionIds.length,
      );
      const totalQuestionsAttempted = Math.max(
        cloudProgress?.quizTotalQuestions || 0,
        latestQuiz.totalQuestionsAttempted,
        totalUniqueCorrect,
      );

      setQuizState((prev) => {
        const existingCh = prev.chapters[args.chapter.id] ?? {
          bestScore: 0,
          lastScore: 0,
          attempts: 0,
          masteredQuestionIds: [],
        };
        return {
          ...prev,
          quizzesCompleted: prev.quizzesCompleted + 1,
          chapters: {
            ...prev.chapters,
            [args.chapter.id]: {
              ...existingCh,
              bestScore: Math.max(existingCh.bestScore, args.sessionScore),
              lastScore: args.sessionScore,
              attempts: existingCh.attempts + 1,
              lastAttemptedAt: new Date().toISOString(),
            },
          },
        };
      });

      const activeUid = cloudProgress?.uid ?? student?.uid;
      if (activeUid) {
        void recordQuizAttemptToCloud({
          uid: activeUid,
          displayName: student?.name || cloudProgress?.displayName || 'Class 10 Scholar',
          targetStream:
            student?.targetStream || cloudProgress?.targetStream || 'Board Exam Mastery',
          watchMinutes: 0,
          focusMinutes: focusStatsRef.current.focusMinutes,
          focusSessions: focusStatsRef.current.focusSessions,
          focusXp: focusStatsRef.current.focusXp,
          subjectId: args.subjectId,
          chapterId: args.chapter.id,
          chapterTitle: args.chapter.title,
          sessionScore: args.sessionScore,
          sessionQuestions: args.sessionQuestions,
          totalUniqueCorrect,
          totalQuestionsAttempted,
          fromWatchedTopic: false,
        })
          .then(() => {
            setCloudProgress((prev) =>
              prev && prev.uid === activeUid
                ? {
                    ...prev,
                    quizzesCompleted: nextCompleted,
                    quizTotalCorrect: Math.max(prev.quizTotalCorrect, totalUniqueCorrect),
                    quizTotalQuestions: Math.max(
                      prev.quizTotalQuestions,
                      totalQuestionsAttempted,
                    ),
                  }
                : prev,
            );
          })
          .catch(() => {
            // Logged internally via handleFirestoreError
          });
      }
    },
    [cloudProgress, student],
  );

  const handleOpenDashboard = useCallback(() => {
    setDashboardTab('progress');
    setDashboardOpen(true);
  }, []);
  const handleOpenPrivacyControls = useCallback(() => {
    setDashboardTab('privacy');
    setDashboardOpen(true);
  }, []);
  const handleCloseDashboard = useCallback(() => setDashboardOpen(false), []);
  const handleOpenLeaderboard = useCallback(() => setLeaderboardOpen(true), []);
  const handleCloseLeaderboard = useCallback(() => setLeaderboardOpen(false), []);
  const handleToggleAutoRotate = useCallback(() => setAutoRotateEnabled((v) => !v), []);
  const handleResetProgress = useCallback(() => {
    setFocusStats({ ...EMPTY_FOCUS_STATS });
    setQuizState({ ...EMPTY_QUIZ_STATE, bankedQuestionIds: [], chapters: {} });
  }, []);
  const handleNavigateHome = useCallback(() => navigateTo({ view: 'home' }), [navigateTo]);
  const handleNavigateSubject = useCallback(
    (subjectId: SubjectId) => navigateTo({ view: 'subject', subjectId }),
    [navigateTo],
  );
  const handleNavigatePyqHub = useCallback(() => navigateTo({ view: 'pyq-hub' }), [navigateTo]);
  const handleNavigatePyqSubject = useCallback(
    (pyqSubject: PyqSubjectSlug) => navigateTo({ view: 'pyq-subject', pyqSubject }),
    [navigateTo],
  );
  const handleNavigateTestSkill = useCallback(
    (subjectId?: SubjectId, chapterId?: string) =>
      navigateTo({ view: 'test-skill', subjectId, chapterId }),
    [navigateTo],
  );
  const handleNavigateStudyCircle = useCallback(
    (section: StudyCircleSection = 'home') =>
      navigateTo({ view: 'study-circle', section }),
    [navigateTo],
  );
  const handleNavigateAdminPyq = useCallback(() => navigateTo({ view: 'admin-pyq' }), [navigateTo]);
  const handleOpenParentalPortal = useCallback((childUid: string) => {
    setDashboardOpen(false);
    const next = `/parental-consent?requestId=${encodeURIComponent(childUid)}`;
    window.history.pushState(null, '', next);
    setRoute({ view: 'parental-consent' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);
  const handleJumpToChapter = useCallback(
    (subjectId: SubjectId, chapterId: string) =>
      navigateTo({ view: 'chapter', subjectId, chapterId }),
    [navigateTo],
  );

  const activeSubject =
    route.view === 'subject' || route.view === 'chapter' ? route.subjectId : null;
  const activeRouteSubjectId =
    route.view === 'subject' || route.view === 'chapter' ? route.subjectId : 'maths';

  const handleOpenChapterInSubject = useCallback(
    (cid: string) =>
      navigateTo({
        view: 'chapter',
        subjectId: activeRouteSubjectId,
        chapterId: cid,
      }),
    [navigateTo, activeRouteSubjectId],
  );
  const handleBackToActiveSubject = useCallback(
    () => navigateTo({ view: 'subject', subjectId: activeRouteSubjectId }),
    [navigateTo, activeRouteSubjectId],
  );

  const effectiveQuizCorrect = Math.max(
    cloudProgress?.quizTotalCorrect || 0,
    quizState.bankedQuestionIds.length,
  );
  const effectiveQuizQuestions = Math.max(
    cloudProgress?.quizTotalQuestions || 0,
    quizState.totalQuestionsAttempted,
    effectiveQuizCorrect,
  );
  const effectiveQuizzesCompleted = Math.max(
    cloudProgress?.quizzesCompleted || 0,
    quizState.quizzesCompleted,
  );
  const quizXp = computeQuizXp(effectiveQuizCorrect);

  const rankComputation = useMemo(
    () =>
      computeStudyRank({
        focusMinutes: focusStats.focusMinutes,
        focusXp: focusStats.focusXp,
        quizXp,
        penaltyXp,
        quizzesCompleted: effectiveQuizzesCompleted,
        quizTotalCorrect: effectiveQuizCorrect,
        quizTotalQuestions: effectiveQuizQuestions,
      }),
    [
      focusStats.focusMinutes,
      focusStats.focusXp,
      quizXp,
      penaltyXp,
      effectiveQuizzesCompleted,
      effectiveQuizCorrect,
      effectiveQuizQuestions,
    ],
  );

  return (
    <MotionConfig reducedMotion="user">
      <div id="top" className="min-h-screen bg-[#05070d] text-[#f4f1ea]">
        <CustomCursor />

        <Navbar
          student={student}
          focusMinutes={focusStats.focusMinutes}
          focusRunning={focusRunning}
          rankScore={rankComputation.rankScore}
          onOpenFocusSection={handleOpenFocusSection}
          onOpenPyqBank={handleNavigatePyqHub}
          onOpenTestSkill={() => handleNavigateTestSkill('maths')}
          onOpenStudyCircle={() => handleNavigateStudyCircle('home')}
          onOpenDashboard={handleOpenDashboard}
          onOpenAuth={handleOpenAuth}
          onOpenLeaderboard={handleOpenLeaderboard}
          onNavigateSection={handleNavigateSection}
        />

        {route.view !== 'study-circle' && <SideVerticalBadge />}

        <main className="pt-16">
          <AnimatePresence mode="wait">
            {route.view === 'home' && (
              <motion.div
                key="home-view"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.25 }}
              >
                {/* Scroll-Scrubbed 3D Backpack & 3 Colored Books Stage */}
                <HomeHeroStage
                  activeSubject={activeSubject}
                  onSelectSubject={handleNavigateSubject}
                  onExploreStudyCircle={() => handleNavigateStudyCircle('home')}
                  autoRotateEnabled={autoRotateEnabled}
                  onToggleAutoRotate={handleToggleAutoRotate}
                  blurLensActive={!dashboardOpen && !leaderboardOpen && !authModalOpen}
                />

                {/* Second Homepage Section: Explore Study Circle Peer Network with Motion */}
                <StudyCircleHomeCard onExploreStudyCircle={handleNavigateStudyCircle} />

                {/* 3 Interactive Colored Subject Book Flashcards */}
                <section
                  id="subjects"
                  className="cv-auto relative mx-auto max-w-7xl px-4 py-16 sm:px-8 sm:py-24"
                >
                  <motion.div
                    initial={{ opacity: 0, y: 22 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, margin: '-80px' }}
                    transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
                    className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between"
                  >
                    <div>
                      <p className="text-xs font-semibold tracking-[0.22em] text-[#e5c158]">
                        SELECT A SUBJECT VOLUME
                      </p>
                      <h2 className="font-display mt-2 text-3xl font-semibold tracking-tight text-[#f4f1ea] sm:text-5xl text-balance">
                        Open Your Class 10 Chapters
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={handleOpenDashboard}
                      className="inline-flex w-fit items-center gap-2 whitespace-nowrap shrink-0 rounded-lg border border-[#e5c158]/35 bg-[#0a0d16] px-4 py-2 text-xs font-medium text-[#e5c158] transition-colors hover:border-[#e5c158] hover:bg-[#e5c158]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e5c158]"
                    >
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Open Personal Growth Dashboard</span>
                    </button>
                  </motion.div>

                  <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
                    {SUBJECTS.map((subj, idx) => {
                      const totalPyqs = subj.chapters.length * 20;
                      const subjectMastered = subj.chapters.reduce(
                        (sum, ch) =>
                          sum + (quizState.chapters[ch.id]?.masteredQuestionIds.length ?? 0),
                        0,
                      );

                      return (
                        <motion.div
                          key={subj.id}
                          initial={{ opacity: 0, y: 24 }}
                          whileInView={{ opacity: 1, y: 0 }}
                          viewport={{ once: true, margin: '-60px' }}
                          transition={{
                            duration: 0.5,
                            delay: idx * 0.09,
                            ease: [0.16, 1, 0.3, 1],
                          }}
                        >
                          <SpotlightCard
                            spotlightColor={subj.glowRgba}
                            cursorIntent="open-book"
                            tiltStrength={6}
                            className="h-full"
                          >
                            <a
                              href={getSubjectPath(subj.id)}
                              onClick={(e) => {
                                e.preventDefault();
                                navigateTo({ view: 'subject', subjectId: subj.id });
                              }}
                              className="flex h-full w-full flex-col justify-between text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e5c158]"
                            >
                              <div>
                                {/* Subject 16:9 Thumbnail Cover Preview */}
                                <div className="relative aspect-video w-full overflow-hidden border-b border-white/10 bg-[#05070d]">
                                  <img
                                    src={SUBJECT_THUMBNAILS[subj.id]}
                                    alt={`CBSE Class 10 ${subj.name} syllabus & Test Skill PYQ cover`}
                                    width={1376}
                                    height={768}
                                    loading="lazy"
                                    decoding="async"
                                    referrerPolicy="no-referrer"
                                    className="h-full w-full object-cover opacity-75 transition-transform duration-500 group-hover:scale-105"
                                  />
                                  <div
                                    aria-hidden="true"
                                    className="absolute inset-0 bg-gradient-to-t from-[#0a0d16] via-[#0a0d16]/35 to-transparent"
                                  />
                                  <div className="absolute left-4 top-4 flex items-center gap-2">
                                    <span
                                      className={`inline-flex h-9 w-9 items-center justify-center rounded-xl border ${subj.borderClass} bg-[#05070d]/90 ${subj.accentClass}`}
                                    >
                                      <SubjectCardIcon id={subj.id} className="h-4 w-4" />
                                    </span>
                                  </div>
                                  <span className="font-mono-tabular absolute right-4 top-4 rounded border border-white/15 bg-[#05070d]/90 px-2.5 py-1 text-[11px] text-slate-200">
                                    {subj.chapters.length} Chapters
                                  </span>
                                </div>

                                <div className="p-6 pb-3">
                                  <div className="flex items-center gap-2.5">
                                    <span
                                      className="h-2.5 w-2.5 rounded-full shrink-0"
                                      style={{ backgroundColor: subj.colorHex }}
                                      aria-hidden="true"
                                    />
                                    <h3 className="font-display text-3xl font-semibold text-[#f4f1ea]">
                                      {subj.name}
                                    </h3>
                                  </div>
                                  <p className="mt-2 text-sm leading-relaxed text-slate-400">
                                    {subj.tagline}
                                  </p>
                                </div>
                              </div>

                              <div className="px-6 pb-6 pt-3">
                                <div className="flex items-center justify-between border-t border-white/10 pt-4 text-xs">
                                  <span className="font-mono-tabular text-slate-400">
                                    {subjectMastered} / {totalPyqs} PYQs Mastered
                                  </span>
                                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#e5c158]">
                                    <span>Open Chapters Page</span>
                                    <ArrowRight
                                      className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1"
                                      aria-hidden="true"
                                    />
                                  </span>
                                </div>
                              </div>
                            </a>
                          </SpotlightCard>
                        </motion.div>
                      );
                    })}
                  </div>

                  {/* Editorial Value & CBSE 2026-27 Study Methodology Overview */}
                  <div className="mt-12 rounded-3xl border border-white/10 bg-[#080b13] p-6 sm:p-8">
                    <p className="text-[11px] font-semibold tracking-[0.2em] text-[#e5c158]">
                      WHY LEARN WITH STUDYVERSE · CBSE 2026–27 EDITION
                    </p>
                    <h3 className="font-display mt-2 text-2xl font-semibold text-[#f4f1ea] sm:text-3xl">
                      49 Rationalised NCERT Chapters, Organised for Board Scoring
                    </h3>
                    <p className="mt-2 max-w-3xl text-xs leading-relaxed text-slate-400 sm:text-sm">
                      Every Class 10 chapter across Mathematics, Science, and Social Science pairs
                      rationalised NCERT syllabus roadmaps with 10 Years previous year board papers,
                      Top 20 Test Skill PYQ quizzes, deep focus tracking, and peer Study Circle worlds.
                    </p>

                    <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
                      <div className="rounded-2xl border border-white/10 bg-[#05070d] p-4">
                        <h4 className="text-sm font-semibold text-[#f4f1ea]">
                          10 Years PYQ Bank (2017–2026)
                        </h4>
                        <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                          Verified official CBSE board, compartment, and sample papers with marking
                          schemes organised across Mathematics, Science, and Social Science.
                        </p>
                      </div>
                      <div className="rounded-2xl border border-white/10 bg-[#05070d] p-4">
                        <h4 className="text-sm font-semibold text-[#f4f1ea]">
                          Test Skill 980 PYQs (+5 XP)
                        </h4>
                        <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                          Solve Top 20 chapter-wise board questions per unit with instant wrong-option
                          reasoning, XP banking, and chapter mastery tracking.
                        </p>
                      </div>
                      <div className="rounded-2xl border border-white/10 bg-[#05070d] p-4">
                        <h4 className="text-sm font-semibold text-[#f4f1ea]">
                          Focus Studio &amp; Study Circle (Class 8–11)
                        </h4>
                        <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                          Run Regain-style focus timers (+10 XP per 30 min) and collaborate in Study
                          Circle guilds, Doubt Arena, quiz battles, and peer study worlds.
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Crawlable CBSE Class 10 Complete 49-Chapter Directory */}
                  <nav
                    aria-label="CBSE Class 10 Complete Chapter Directory"
                    className="mt-8 rounded-3xl border border-white/10 bg-[#080b13] p-6 sm:p-8"
                  >
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                      <div>
                        <p className="text-[11px] font-semibold tracking-[0.2em] text-[#e5c158]">
                          CBSE CLASS 10 COMPLETE NCERT SYLLABUS INDEX
                        </p>
                        <h3 className="font-display mt-1 text-2xl font-semibold text-[#f4f1ea]">
                          Quick Jump to All 49 Chapters, PYQs &amp; Quizzes
                        </h3>
                      </div>
                      <span className="font-mono-tabular text-xs text-slate-400">
                        Maths · Science · Social Science (2026–27)
                      </span>
                    </div>

                    <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
                      {SUBJECTS.map((subj) => {
                        const pyqSlug: PyqSubjectSlug =
                          subj.id === 'maths' ? 'mathematics' : subj.id;
                        return (
                          <div
                            key={subj.id}
                            className="rounded-2xl border border-white/10 bg-[#05070d] p-4"
                          >
                            <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
                              <a
                                href={getSubjectPath(subj.id)}
                                onClick={(e) => {
                                  e.preventDefault();
                                  navigateTo({ view: 'subject', subjectId: subj.id });
                                }}
                                className="font-display text-xl font-semibold text-[#f4f1ea] transition-colors hover:text-[#e5c158]"
                              >
                                {subj.name}
                              </a>
                              <div className="flex items-center gap-2 text-[11px]">
                                <a
                                  href={getTestSkillPath(subj.id)}
                                  onClick={(e) => {
                                    e.preventDefault();
                                    handleNavigateTestSkill(subj.id);
                                  }}
                                  className="text-[#e5c158] hover:underline"
                                >
                                  Quizzes
                                </a>
                                <span aria-hidden="true" className="text-slate-600">
                                  ·
                                </span>
                                <a
                                  href={getPyqSubjectPath(pyqSlug)}
                                  onClick={(e) => {
                                    e.preventDefault();
                                    handleNavigatePyqSubject(pyqSlug);
                                  }}
                                  className="text-slate-300 hover:text-[#e5c158]"
                                >
                                  PYQs
                                </a>
                              </div>
                            </div>

                            <ul className="mt-3 space-y-1.5 text-xs">
                              {subj.chapters.map((ch) => (
                                <li key={ch.id}>
                                  <a
                                    href={getChapterPath(subj.id, ch.id)}
                                    onClick={(e) => {
                                      e.preventDefault();
                                      navigateTo({
                                        view: 'chapter',
                                        subjectId: subj.id,
                                        chapterId: ch.id,
                                      });
                                    }}
                                    className="flex items-baseline gap-2 rounded py-0.5 text-slate-400 transition-colors hover:text-[#f8e7b0]"
                                  >
                                    <span className="font-mono-tabular shrink-0 text-[10px] text-[#e5c158]">
                                      {String(ch.number).padStart(2, '0')}
                                    </span>
                                    <span className="truncate">{ch.title}</span>
                                  </a>
                                </li>
                              ))}
                            </ul>
                          </div>
                        );
                      })}
                    </div>
                  </nav>

                  {/* Reserved Non-Personalized Ad Slot (Disabled by default until AdSense approval) */}
                  <AdSlot placement="home-below-subjects" />
                </section>

                {/* Part 1: 10 YEARS PYQ BANK Homepage Flashcard */}
                <PyqBankFlashcard onExplorePyqBank={handleNavigatePyqHub} />

                {/* Test Skill PYQ Analysis + Top 20 Chapter Quizzes Flashcard */}
                <TestSkillHomeCard
                  quizXp={quizXp}
                  masteredQuestionsCount={effectiveQuizCorrect}
                  onExploreTestSkill={(sid) => handleNavigateTestSkill(sid)}
                />

                {/* Dedicated Focus Flash Card Studio + Top Average Focus Hours (Default OFF) */}
                <FocusFlashCardSection
                  isOpen={focusPanelOpen}
                  onToggleOpen={handleToggleFocusPanel}
                  focusMinutes={focusStats.focusMinutes}
                  focusSessions={focusStats.focusSessions}
                  focusXp={focusStats.focusXp}
                  onFocusProgress={handleFocusProgress}
                  onFocusRunningChange={setFocusRunning}
                  uid={cloudProgress?.uid ?? student?.uid ?? null}
                  studentName={student?.name || 'Class 10 Scholar'}
                  targetStream={student?.targetStream || 'Board Exam Mastery'}
                  onOpenAuth={handleOpenAuth}
                />
              </motion.div>
            )}

            {route.view === 'subject' && (
              <Suspense
                key={`suspense-subject-${route.subjectId}`}
                fallback={<div className="mx-auto min-h-[70vh] max-w-7xl px-4 py-16 sm:px-8" aria-busy="true" />}
              >
                <SubjectChaptersPage
                  key={`subject-${route.subjectId}`}
                  subjectId={route.subjectId}
                  quizState={quizState}
                  onBackHome={handleNavigateHome}
                  onSwitchSubject={handleNavigateSubject}
                  onOpenChapter={handleOpenChapterInSubject}
                  onOpenTestSkill={handleNavigateTestSkill}
                  onOpenPyqSubject={handleNavigatePyqSubject}
                />
              </Suspense>
            )}

            {route.view === 'chapter' && (
              <Suspense
                key={`suspense-chapter-${route.chapterId}`}
                fallback={<div className="mx-auto min-h-[75vh] max-w-7xl px-4 py-16 sm:px-8" aria-busy="true" />}
              >
                <ChapterPageFlipView
                  key={`chapter-${route.chapterId}`}
                  subjectId={route.subjectId}
                  chapterId={route.chapterId}
                  quizState={quizState}
                  isSignedIn={Boolean(student?.uid)}
                  onBackHome={handleNavigateHome}
                  onBackToChapters={handleBackToActiveSubject}
                  onSwitchSubject={handleNavigateSubject}
                  onOpenChapter={handleOpenChapterInSubject}
                  onAnswerQuestion={handleAnswerTestSkillQuestion}
                  onCompleteChapterQuiz={handleCompleteChapterQuiz}
                  onOpenAuth={handleOpenAuth}
                  onOpenDashboard={handleOpenDashboard}
                  onOpenTestSkill={handleNavigateTestSkill}
                  onOpenPyqSubject={handleNavigatePyqSubject}
                />
              </Suspense>
            )}

            {(route.view === 'pyq-hub' || route.view === 'pyq-subject') && (
              <Suspense
                key={`suspense-pyq-${route.view === 'pyq-subject' ? route.pyqSubject : 'hub'}`}
                fallback={<div className="mx-auto min-h-[75vh] max-w-7xl px-4 py-16 sm:px-8" aria-busy="true" />}
              >
                <PyqBankPage
                  activeSubjectSlug={route.view === 'pyq-subject' ? route.pyqSubject : null}
                  isAdmin={isAdmin}
                  onNavigateHome={handleNavigateHome}
                  onNavigatePyqHub={handleNavigatePyqHub}
                  onNavigatePyqSubject={handleNavigatePyqSubject}
                  onNavigateSubject={handleNavigateSubject}
                  onNavigateTestSkill={(sid) => handleNavigateTestSkill(sid)}
                  onNavigateAdminPyq={handleNavigateAdminPyq}
                />
              </Suspense>
            )}

            {route.view === 'test-skill' && (
              <Suspense
                key={`suspense-test-skill-${route.subjectId || 'all'}-${route.chapterId || 'hub'}`}
                fallback={<div className="mx-auto min-h-[75vh] max-w-7xl px-4 py-16 sm:px-8" aria-busy="true" />}
              >
                <TestSkillHubPage
                  activeSubjectId={route.subjectId}
                  activeChapterId={route.chapterId}
                  quizState={quizState}
                  isSignedIn={Boolean(student?.uid)}
                  onNavigateHome={handleNavigateHome}
                  onSelectRoute={handleNavigateTestSkill}
                  onOpenSubjectPage={handleNavigateSubject}
                  onOpenChapterStudyPage={handleJumpToChapter}
                  onAnswerQuestion={handleAnswerTestSkillQuestion}
                  onCompleteChapterQuiz={handleCompleteChapterQuiz}
                  onOpenAuth={handleOpenAuth}
                />
              </Suspense>
            )}

            {route.view === 'study-circle' && (
              <Suspense
                key="suspense-study-circle"
                fallback={
                  <div
                    className="min-h-[85vh] bg-[#FAFAFA] px-4 py-12 text-center text-sm text-zinc-500"
                    aria-busy="true"
                  >
                    Loading Study Circle...
                  </div>
                }
              >
                <StudyCircleShell
                  student={student}
                  emailVerified={emailVerified}
                  isAdmin={isAdmin}
                  activeSection={route.section}
                  onNavigateSection={handleNavigateStudyCircle}
                  onOpenAuth={(mode = 'login') => handleOpenAuth(mode)}
                  onBackToStudyVerse={handleNavigateHome}
                  onOpenAdminStudyCircle={() => navigateTo({ view: 'admin-study-circle' })}
                  onRefreshEmailVerification={async () => {
                    const ok = await reloadCurrentUserAuth();
                    setEmailVerified(ok);
                    return ok;
                  }}
                  onSignOut={handleSignOut}
                />
              </Suspense>
            )}

            {route.view === 'admin-study-circle' && (
              <Suspense
                key="suspense-admin-study-circle"
                fallback={<div className="mx-auto min-h-[75vh] max-w-6xl px-4 py-16 sm:px-8" aria-busy="true" />}
              >
                <AdminStudyCirclePage
                  isAdmin={isAdmin}
                  isSignedIn={Boolean(student?.uid)}
                  emailVerified={emailVerified}
                  onNavigateHome={handleNavigateHome}
                  onNavigateStudyCircle={() => handleNavigateStudyCircle('home')}
                  onOpenAuth={handleOpenAuth}
                />
              </Suspense>
            )}

            {route.view === 'admin-pyq' && (
              <Suspense
                key="suspense-admin-pyq"
                fallback={<div className="mx-auto min-h-[75vh] max-w-6xl px-4 py-16 sm:px-8" aria-busy="true" />}
              >
                <AdminPyqPage
                  isAdmin={isAdmin}
                  isSignedIn={Boolean(student?.uid)}
                  onNavigateHome={handleNavigateHome}
                  onNavigatePyqHub={handleNavigatePyqHub}
                  onOpenAuth={handleOpenAuth}
                />
              </Suspense>
            )}

            {route.view === 'parental-consent' && (
              <Suspense
                key="suspense-parental-consent"
                fallback={<div className="mx-auto min-h-[70vh] max-w-3xl px-4 py-16 sm:px-8" aria-busy="true" />}
              >
                <ParentalConsentPage
                  currentUid={student?.uid ?? null}
                  currentEmail={student?.email ?? null}
                  emailVerified={emailVerified}
                  onNavigateHome={handleNavigateHome}
                  onOpenAuth={handleOpenAuth}
                  onGoogleSignIn={handleGoogleSignIn}
                />
              </Suspense>
            )}

            {route.view === 'info' && (
              <Suspense
                key={`suspense-info-${route.page}`}
                fallback={<div className="mx-auto min-h-[65vh] max-w-5xl px-4 py-16 sm:px-8" aria-busy="true" />}
              >
                <TrustInfoPage
                  key={`info-${route.page}`}
                  page={route.page}
                  onNavigateHome={handleNavigateHome}
                  onNavigateTrustPage={(page) => navigateTo({ view: 'info', page })}
                  onNavigateSubject={handleNavigateSubject}
                  onOpenPrivacyControls={handleOpenPrivacyControls}
                />
              </Suspense>
            )}

            {route.view === 'not-found' && (
              <section
                key="not-found-view"
                className="mx-auto flex min-h-[65vh] max-w-2xl flex-col items-center justify-center px-4 py-20 text-center"
              >
                <p className="text-xs font-semibold tracking-[0.22em] text-[#e5c158]">
                  404 · PAGE NOT FOUND
                </p>
                <h1 className="font-display mt-3 text-4xl font-semibold text-[#f4f1ea] sm:text-5xl">
                  Chapter or Route Not Found
                </h1>
                <p className="mt-3 text-sm leading-relaxed text-slate-400">
                  The page you requested does not exist in our CBSE Class 10 (2026–27) syllabus archive. Choose a subject below to continue studying.
                </p>
                <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
                  <a
                    href="/"
                    onClick={(e) => {
                      e.preventDefault();
                      handleNavigateHome();
                    }}
                    className="rounded-lg bg-[#e5c158] px-4 py-2.5 text-xs font-semibold text-[#05070d] transition-colors hover:bg-[#ecd078]"
                  >
                    Return to Home
                  </a>
                  {SUBJECTS.map((subj) => (
                    <a
                      key={subj.id}
                      href={getSubjectPath(subj.id)}
                      onClick={(e) => {
                        e.preventDefault();
                        handleNavigateSubject(subj.id);
                      }}
                      className="rounded-lg border border-white/15 bg-[#0a0d16] px-4 py-2.5 text-xs font-medium text-slate-200 transition-colors hover:border-[#e5c158]/60 hover:text-[#e5c158]"
                    >
                      Class 10 {subj.shortName}
                    </a>
                  ))}
                </div>
              </section>
            )}
          </AnimatePresence>
        </main>

        {/* Authentic Editorial Footer */}
        <SiteFooter
          onNavigateSubject={handleNavigateSubject}
          onNavigateTrustPage={(page) => navigateTo({ view: 'info', page })}
          onNavigateSection={handleNavigateSection}
          onOpenPyqBank={handleNavigatePyqHub}
          onOpenTestSkill={() => handleNavigateTestSkill('maths')}
          onOpenStudyCircle={() => handleNavigateStudyCircle('home')}
          onOpenDashboard={handleOpenDashboard}
          onOpenFocusSection={handleOpenFocusSection}
        />

        {/* Student Login / Sign Up Modal */}
        {authModalOpen && (
          <Suspense fallback={null}>
            <AuthModal
              isOpen={authModalOpen}
              initialMode={authModalMode}
              onClose={handleCloseAuth}
              onGoogleSignIn={handleGoogleSignIn}
              onAuthSuccess={handleAuthSuccess}
              onOpenPrivacyPolicy={() => {
                setAuthModalOpen(false);
                navigateTo({ view: 'info', page: 'privacy' });
              }}
            />
          </Suspense>
        )}

        {/* Student Growth Dashboard & Profile Hub */}
        {dashboardOpen && (
          <Suspense fallback={null}>
            <GrowthDashboardModal
              isOpen={dashboardOpen}
              initialTab={dashboardTab}
              student={student}
              quizState={quizState}
              focusMinutes={focusStats.focusMinutes}
              focusSessions={focusStats.focusSessions}
              focusXp={focusStats.focusXp}
              focusRunning={focusRunning}
              quizXp={quizXp}
              quizMasteredCount={effectiveQuizCorrect}
              quizzesCompleted={effectiveQuizzesCompleted}
              quizTotalQuestions={effectiveQuizQuestions}
              authSuccessMessage={authSuccessMessage}
              onDismissAuthMessage={() => setAuthSuccessMessage(null)}
              onOpenFocusSection={handleOpenFocusSection}
              onOpenTestSkill={() => handleNavigateTestSkill('maths')}
              onClose={handleCloseDashboard}
              onOpenAuth={handleOpenAuth}
              onGoogleSignIn={handleGoogleSignIn}
              onSignOut={handleSignOut}
              onResetProgress={handleResetProgress}
              onOpenLeaderboard={handleOpenLeaderboard}
              onOpenParentalPortal={handleOpenParentalPortal}
            />
          </Suspense>
        )}

        {/* Focus & Study Leaderboard Modal (Viewable by Guests & Logged-In Users) */}
        {leaderboardOpen && (
          <Suspense fallback={null}>
            <LeaderboardModal
              isOpen={leaderboardOpen}
              onClose={handleCloseLeaderboard}
              uid={cloudProgress?.uid ?? student?.uid ?? null}
              studentName={student?.name || 'Class 10 Scholar'}
              targetStream={student?.targetStream || 'Board Exam Mastery'}
              focusMinutes={focusStats.focusMinutes}
              focusSessions={focusStats.focusSessions}
              focusXp={focusStats.focusXp}
              quizXp={quizXp}
              quizzesCompleted={effectiveQuizzesCompleted}
              quizTotalCorrect={effectiveQuizCorrect}
              quizTotalQuestions={effectiveQuizQuestions}
              onOpenAuth={handleOpenAuth}
              onOpenFocusStudio={handleOpenFocusSection}
            />
          </Suspense>
        )}

        {/* Scroll Progress Hairline */}
        <motion.div
          aria-hidden="true"
          className="pointer-events-none fixed bottom-0 left-0 right-0 z-50 h-0.5 origin-left bg-[#e5c158]/70"
          style={{ scaleX: pageScrollProgress }}
        />
      </div>
    </MotionConfig>
  );
}
