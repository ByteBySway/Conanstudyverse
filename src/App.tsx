import { lazy, Suspense, useCallback, useEffect, useState, type ComponentType } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { motion, MotionConfig } from 'motion/react';
import { ConanLogoMark } from './components/ConanLogoMark';
import { ConanNavbar } from './components/ConanNavbar';
import { DpdpConsentBanner } from './components/DpdpConsentBanner';
import { GalaxyHeroSection } from './components/GalaxyHeroSection';
import { SmoothScrollProvider } from './components/home/SmoothScrollProvider';
import {
  JourneyTransitionProvider,
  useJourneyTransition,
} from './components/journey/JourneyTransition';
import {
  ensureConanBillingAccount,
  ensureConanProfile,
  subscribeConanBillingAccount,
  subscribeConanProfile,
} from './lib/conanFirestore';
import { trackEvent, trackPageView } from './lib/analytics';
import {
  auth,
  consumeGoogleRedirectResult,
  formatFirestoreErrorForUi,
} from './lib/firebaseClient';
import { isNativeAndroidApp } from './lib/platform';
import {
  applySeoToDocument,
  isCbseClassSlug,
  isSeoLandingSlug,
  parseLocationRoute,
  routeToPath,
  type PublicPageView,
  type RouteState,
} from './lib/seo';
import type { ConanPaidPlanId } from './lib/billing';
import type { ConanBillingAccount, ConanProfile, PlanTierId } from './types/conan';

function lazyWithRetry<T extends ComponentType<any>>(
  loader: () => Promise<{ default: T }>,
) {
  return lazy(async () => {
    try {
      return await loader();
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 150));
      return loader();
    }
  });
}

const loadConanVerseSection = () =>
  import('./components/ConanVerseSection').then((m) => ({
    default: m.ConanVerseSection,
  }));

const loadAcademicTrustSection = () =>
  import('./components/AcademicTrustSection').then((m) => ({
    default: m.AcademicTrustSection,
  }));

const loadConanVisionFooter = () =>
  import('./components/ConanVisionFooter').then((m) => ({
    default: m.ConanVisionFooter,
  }));

const loadAboutPage = () =>
  import('./components/pages/AboutPage').then((m) => ({ default: m.AboutPage }));

const loadPrivacyPolicyPage = () =>
  import('./components/pages/PrivacyPolicyPage').then((m) => ({ default: m.PrivacyPolicyPage }));

const loadContactPage = () =>
  import('./components/pages/ContactPage').then((m) => ({ default: m.ContactPage }));

const loadCbseAiTutorPage = () =>
  import('./components/pages/CbseAiTutorPage').then((m) => ({ default: m.CbseAiTutorPage }));

const loadAuthScreen = () =>
  import('./components/AuthScreen').then((m) => ({ default: m.AuthScreen }));

const loadConanChatWorkspace = () =>
  import('./components/ConanChatWorkspace').then((m) => ({ default: m.ConanChatWorkspace }));

const loadConanMotionWorkspace = () =>
  import('./components/motion/ConanMotionWorkspace').then((m) => ({
    default: m.ConanMotionWorkspace,
  }));

const AuthScreen = lazyWithRetry(loadAuthScreen);
const ConanChatWorkspace = lazyWithRetry(loadConanChatWorkspace);
const ConanMotionWorkspace = lazyWithRetry(loadConanMotionWorkspace);
const ConanVerseSection = lazyWithRetry(loadConanVerseSection);
const AcademicTrustSection = lazyWithRetry(loadAcademicTrustSection);
const ConanVisionFooter = lazyWithRetry(loadConanVisionFooter);

const BillingDashboardModal = lazyWithRetry(() =>
  import('./components/BillingDashboardModal').then((m) => ({
    default: m.BillingDashboardModal,
  })),
);

const AboutPage = lazyWithRetry(loadAboutPage);
const PrivacyPolicyPage = lazyWithRetry(loadPrivacyPolicyPage);

const DpdpCompliancePage = lazyWithRetry(() =>
  import('./components/pages/DpdpCompliancePage').then((m) => ({ default: m.DpdpCompliancePage })),
);

const TermsPage = lazyWithRetry(() =>
  import('./components/pages/TermsPage').then((m) => ({ default: m.TermsPage })),
);

const DisclaimerPage = lazyWithRetry(() =>
  import('./components/pages/DisclaimerPage').then((m) => ({ default: m.DisclaimerPage })),
);

const ContactPage = lazyWithRetry(loadContactPage);
const CbseAiTutorPage = lazyWithRetry(loadCbseAiTutorPage);

const ClassGuidePage = lazyWithRetry(() =>
  import('./components/pages/ClassGuidePage').then((m) => ({ default: m.ClassGuidePage })),
);

const SeoLandingPage = lazyWithRetry(() =>
  import('./components/pages/SeoLandingPage').then((m) => ({ default: m.SeoLandingPage })),
);

const FaqPage = lazyWithRetry(() =>
  import('./components/pages/FaqPage').then((m) => ({ default: m.FaqPage })),
);

const ConanDifferenceSection = lazyWithRetry(() =>
  import('./components/home/ConanDifferenceSection').then((m) => ({
    default: m.ConanDifferenceSection,
  })),
);

const ConanDuelWorkspace = lazyWithRetry(() =>
  import('./components/duel/ConanDuelWorkspace').then((m) => ({
    default: m.ConanDuelWorkspace,
  })),
);

const ConanDailyDropPage = lazyWithRetry(() =>
  import('./components/duel/ConanDailyDropPage').then((m) => ({
    default: m.ConanDailyDropPage,
  })),
);

const ConanStudyZonePage = lazyWithRetry(() =>
  import('./components/duel/ConanStudyZonePage').then((m) => ({
    default: m.ConanStudyZonePage,
  })),
);

const ConanStoryPage = lazyWithRetry(() =>
  import('./components/journey/ConanStoryPage').then((m) => ({
    default: m.ConanStoryPage,
  })),
);

const ConanHomeDashboard = lazyWithRetry(() =>
  import('./components/home/ConanHomeDashboard').then((m) => ({
    default: m.ConanHomeDashboard,
  })),
);

// Set to true when ready to publish the saved v5 3D Universe homepage ("v5 upload")
const ENABLE_V5_UNIVERSE_HOMEPAGE = false;

const ConanUniverseExperience = lazyWithRetry(() =>
  import('./components/universe/ConanUniverseExperience').then((m) => ({
    default: m.ConanUniverseExperience,
  })),
);

type NavigableView = PublicPageView | 'auth' | 'chat' | 'motion';

function SectionSkeleton({ heightClass }: { heightClass: string }) {
  return <div aria-hidden="true" className={`w-full bg-[#03050c] ${heightClass}`} />;
}

function NativeAppBootSplash({ label }: { label: string }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-[#03050c] px-6 text-center text-slate-200">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-indigo-400/25 bg-[#0b1020] shadow-[0_0_24px_rgba(99,102,241,0.2)]">
        <ConanLogoMark className="h-12 w-12" />
      </div>
      <p className="font-display text-lg font-semibold tracking-[0.22em] text-white">CONAN AI</p>
      <div className="mt-4 h-0.5 w-24 overflow-hidden rounded-full bg-white/10">
        <div className="h-full w-1/2 animate-[conan-skeleton-sweep_1.2s_ease-in-out_infinite] rounded-full bg-indigo-400" />
      </div>
      <p className="mt-3 text-xs text-slate-400">{label}</p>
    </div>
  );
}

export default function App() {
  return (
    <JourneyTransitionProvider>
      <AppContent />
    </JourneyTransitionProvider>
  );
}

function AppContent() {
  const { transitionTo } = useJourneyTransition();
  const [reducedMotion, setReducedMotion] = useState(false);
  const isNativeAndroid = isNativeAndroidApp();

  const [route, setRoute] = useState<RouteState>(() => {
    if (typeof window === 'undefined') return { view: 'home' };
    return parseLocationRoute(window.location.pathname);
  });
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [guestMode, setGuestMode] = useState(false);
  const [profile, setProfile] = useState<ConanProfile | null>(null);
  const [profileError, setProfileError] = useState('');
  const [profileRetrySeed, setProfileRetrySeed] = useState(0);
  const [homepageBillingPlan, setHomepageBillingPlan] = useState<ConanPaidPlanId | null>(null);
  const [pendingCheckoutAfterAuth, setPendingCheckoutAfterAuth] =
    useState<ConanPaidPlanId | null>(null);
  const [homepageBillingAccount, setHomepageBillingAccount] =
    useState<ConanBillingAccount | null>(null);

  const navigateToView = useCallback(
    (nextView: NavigableView, options?: { replace?: boolean }) => {
      const nextRoute: RouteState =
        nextView === 'auth'
          ? { view: 'auth' }
          : nextView === 'chat'
            ? { view: 'chat' }
            : nextView === 'motion'
              ? { view: 'motion' }
              : { view: nextView };
      const targetPath = routeToPath(nextRoute);
      setRoute(nextRoute);
      if (typeof window !== 'undefined' && window.location.pathname !== targetPath) {
        if (options?.replace) {
          window.history.replaceState(null, '', targetPath);
        } else {
          window.history.pushState(null, '', targetPath);
        }
      }
    },
    [],
  );

  const navigateToPublicPage = useCallback(
    (nextView: PublicPageView) => {
      navigateToView(nextView);
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    },
    [navigateToView],
  );

  useEffect(() => {
    const handlePopState = () => {
      setRoute(parseLocationRoute(window.location.pathname));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    applySeoToDocument(route, window.location.origin);
    trackPageView(window.location.pathname, document.title);
  }, [route]);

  useEffect(() => {
    const media = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!media) return;
    const sync = () => setReducedMotion(media.matches);
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);

  // Warm only the immediate next homepage/journey chunks during idle time so low-end networks stay snappy
  useEffect(() => {
    const prefetch = () => {
      if (isNativeAndroid) {
        void loadAuthScreen().catch(() => undefined);
        void loadConanChatWorkspace().catch(() => undefined);
        return;
      }
      const nav = navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } };
      if (nav.connection?.saveData || nav.connection?.effectiveType === '2g') return;
      void loadConanVerseSection().catch(() => undefined);
      void loadAcademicTrustSection().catch(() => undefined);
      void loadConanVisionFooter().catch(() => undefined);
    };
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === 'function') {
      const id = w.requestIdleCallback(prefetch, { timeout: 1400 });
      return () => w.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(prefetch, 600);
    return () => window.clearTimeout(timer);
  }, [isNativeAndroid]);

  useEffect(() => {
    let resolved = false;
    const readyTimer = window.setTimeout(() => {
      if (!resolved) {
        setAuthReady(true);
      }
    }, 8000);
    const unsub = onAuthStateChanged(auth, (user) => {
      resolved = true;
      window.clearTimeout(readyTimer);
      setAuthUser(user);
      setAuthReady(true);
      if (user) {
        setGuestMode(false);
      } else {
        setProfile(null);
        setProfileError('');
      }
    });
    void consumeGoogleRedirectResult()
      .then((res) => {
        if (!res) return;
        void ensureConanProfile(res.credential.user).catch(() => undefined);
        if (res.isNewUser) {
          trackEvent('sign_up', { method: 'google' });
        }
      })
      .catch(() => {
        // AuthScreen displays detailed redirect errors when mounted
      });
    return () => {
      window.clearTimeout(readyTimer);
      unsub();
    };
  }, []);

  useEffect(() => {
    if (!authReady) return;
    if (isNativeAndroid && route.view === 'home') {
      navigateToView(authUser || guestMode ? 'chat' : 'auth', { replace: true });
      return;
    }
    if (route.view === 'chat' && !authUser && !guestMode) {
      navigateToView('auth', { replace: true });
    } else if (route.view === 'auth' && authUser) {
      navigateToView('chat', { replace: true });
    }
  }, [authReady, authUser, guestMode, isNativeAndroid, navigateToView, route.view]);

  // Subscribe to owner-only CONAN AI profile once authenticated
  useEffect(() => {
    if (!authReady || !authUser) return;
    let active = true;
    let settled = false;
    setProfileError('');

    const fallbackTimer = window.setTimeout(() => {
      if (!active || settled) return;
      const fallbackEmail = authUser.email || `${authUser.uid}@student.local`;
      const fallbackName =
        authUser.displayName?.trim() || fallbackEmail.split('@')[0] || 'Student';
      setProfile((prev) =>
        prev ?? {
          uid: authUser.uid,
          displayName: fallbackName.slice(0, 80),
          email: fallbackEmail.slice(0, 120),
          photoUrl: authUser.photoURL || '',
          selectedClass: 'Class 10',
          board: 'CBSE',
          themePreference: 'midnight',
          preferredModel: 'conan-auto',
        },
      );
    }, 4500);

    void ensureConanProfile(authUser)
      .then((initial) => {
        settled = true;
        window.clearTimeout(fallbackTimer);
        if (active) setProfile(initial);
      })
      .catch((err) => {
        settled = true;
        window.clearTimeout(fallbackTimer);
        if (active) {
          setProfileError(
            formatFirestoreErrorForUi(err, 'Unable to load your student profile.'),
          );
        }
      });
    const unsub = subscribeConanProfile(
      authUser.uid,
      (next) => {
        if (active && next) {
          settled = true;
          window.clearTimeout(fallbackTimer);
          setProfile(next);
          setProfileError('');
        }
      },
      (err) => {
        if (active) {
          setProfileError(
            formatFirestoreErrorForUi(err, 'Unable to load your student profile.'),
          );
        }
      },
    );
    return () => {
      active = false;
      window.clearTimeout(fallbackTimer);
      unsub();
    };
  }, [authReady, authUser, profileRetrySeed]);

  // Load live billing account only when signed-in user opens the homepage payment modal
  useEffect(() => {
    if (!homepageBillingPlan || !authUser) {
      setHomepageBillingAccount(null);
      return;
    }
    let active = true;
    void ensureConanBillingAccount(authUser.uid)
      .then((initial) => {
        if (active) setHomepageBillingAccount(initial);
      })
      .catch(() => {});
    const unsub = subscribeConanBillingAccount(authUser.uid, (next) => {
      if (active && next) setHomepageBillingAccount(next);
    });
    return () => {
      active = false;
      unsub();
    };
  }, [homepageBillingPlan, authUser]);

  const scrollToSection = useCallback(
    (sectionId: string, attempt = 0) => {
      const target = document.getElementById(sectionId);
      if (!target) {
        if (attempt < 12) {
          window.setTimeout(() => scrollToSection(sectionId, attempt + 1), 35);
        }
        return;
      }
      target.scrollIntoView({
        behavior: reducedMotion ? 'auto' : 'smooth',
        block: 'start',
      });
    },
    [reducedMotion],
  );

  const navigateToHomeSection = useCallback(
    (sectionId: string) => {
      if (route.view !== 'home') {
        navigateToView('home');
        window.setTimeout(() => scrollToSection(sectionId, 0), 35);
      } else {
        scrollToSection(sectionId, 0);
      }
    },
    [navigateToView, route.view, scrollToSection],
  );

  const handleGoWithConan = useCallback(() => {
    transitionTo(() => {
      if (authUser || guestMode) {
        navigateToView('chat');
      } else {
        navigateToView('auth');
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
    });
  }, [authUser, guestMode, navigateToView, transitionTo]);

  const handleContinueAsGuest = useCallback(() => {
    setGuestMode(true);
    navigateToView('chat');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [navigateToView]);

  const handleRequireAuthFromGuest = useCallback(() => {
    setGuestMode(false);
    navigateToView('auth');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [navigateToView]);

  const handleOpenMotion = useCallback(() => {
    transitionTo(() => {
      navigateToView('motion');
      window.scrollTo({ top: 0, behavior: 'auto' });
    });
  }, [navigateToView, transitionTo]);

  const handleSelectHomepagePlan = useCallback((planId: ConanPaidPlanId) => {
    setHomepageBillingPlan(planId);
  }, []);

  const handleRequireAuthForCheckout = useCallback(
    (planId: ConanPaidPlanId) => {
      setHomepageBillingPlan(null);
      setPendingCheckoutAfterAuth(planId);
      navigateToView('auth');
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    [navigateToView],
  );

  const resolveEffectiveHomepagePlanId = (account: ConanBillingAccount | null): PlanTierId => {
    if (!account) return 'free';
    if (account.planId === 'trial' && account.trialExpiresAtIso) {
      if (Date.parse(account.trialExpiresAtIso) > Date.now()) return 'trial';
      return 'free';
    }
    if (
      (account.planId === 'daily_pass' ||
        account.planId === 'weekly_pass' ||
        account.planId === 'monthly_plus' ||
        account.planId === 'quarterly_pro' ||
        account.planId === 'annual_unlimited' ||
        account.planId === 'plus_monthly' ||
        account.planId === 'plus_quarterly' ||
        account.planId === 'pro_yearly') &&
      account.status === 'active'
    ) {
      if (!account.planExpiresAtIso || Date.parse(account.planExpiresAtIso) > Date.now()) {
        return account.planId;
      }
    }
    return 'free';
  };

  if (route.view === 'not-found') {
    return (
      <MotionConfig reducedMotion={reducedMotion ? 'user' : 'never'}>
        <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-[#03050c] px-4 text-center text-[#f5f7ff]">
          <p className="font-mono text-xs uppercase tracking-[0.22em] text-indigo-300/80">
            404 · Page Not Found
          </p>
          <h1 className="font-display mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
            That study route does not exist.
          </h1>
          <p className="mt-2 max-w-md text-sm text-slate-400">
            No page was found at <span className="font-mono text-slate-200">{route.path}</span>.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => navigateToPublicPage('home')}
              className="rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-[#05060b] transition hover:bg-indigo-100"
            >
              Return Home
            </button>
            <button
              type="button"
              onClick={handleGoWithConan}
              className="rounded-xl border border-white/15 bg-white/5 px-5 py-2.5 text-sm font-medium text-slate-100 transition hover:bg-white/10"
            >
              Open CONAN AI
            </button>
          </div>
          <nav
            aria-label="Helpful links"
            className="mt-8 flex flex-wrap justify-center gap-x-5 gap-y-2 text-xs text-slate-400"
          >
            <a
              href="/best-ai-for-education"
              onClick={(e) => {
                e.preventDefault();
                navigateToPublicPage('best-ai-for-education');
              }}
              className="hover:text-white"
            >
              AI for Education
            </a>
            <a
              href="/ai-quiz-generator"
              onClick={(e) => {
                e.preventDefault();
                navigateToPublicPage('ai-quiz-generator');
              }}
              className="hover:text-white"
            >
              AI Quiz Generator
            </a>
            <a
              href="/ai-tutor-online"
              onClick={(e) => {
                e.preventDefault();
                navigateToPublicPage('ai-tutor-online');
              }}
              className="hover:text-white"
            >
              Free AI Tutor Online
            </a>
            <a
              href="/ai-chat"
              onClick={(e) => {
                e.preventDefault();
                navigateToPublicPage('ai-chat');
              }}
              className="hover:text-white"
            >
              AI Chat Online
            </a>
            <a
              href="/ai-for-students"
              onClick={(e) => {
                e.preventDefault();
                navigateToPublicPage('ai-for-students');
              }}
              className="hover:text-white"
            >
              AI for Students
            </a>
            <a
              href="/cbse-class-10-ai"
              onClick={(e) => {
                e.preventDefault();
                navigateToPublicPage('cbse-class-10-ai');
              }}
              className="hover:text-white"
            >
              CBSE Class 10 AI Tutor
            </a>
            <a
              href="/ai-study-assistant"
              onClick={(e) => {
                e.preventDefault();
                navigateToPublicPage('ai-study-assistant');
              }}
              className="hover:text-white"
            >
              AI Study Assistant
            </a>
            <a
              href="/ai-for-developers"
              onClick={(e) => {
                e.preventDefault();
                navigateToPublicPage('ai-for-developers');
              }}
              className="hover:text-white"
            >
              AI for Developers
            </a>
            <a
              href="/faq"
              onClick={(e) => {
                e.preventDefault();
                navigateToPublicPage('faq');
              }}
              className="hover:text-white"
            >
              FAQ
            </a>
            <a
              href="/cbse-ai-tutor"
              onClick={(e) => {
                e.preventDefault();
                navigateToPublicPage('cbse-ai-tutor');
              }}
              className="hover:text-white"
            >
              CBSE AI Tutor
            </a>
            <a
              href="/about"
              onClick={(e) => {
                e.preventDefault();
                navigateToPublicPage('about');
              }}
              className="hover:text-white"
            >
              About Us
            </a>
            <a
              href="/privacy-policy"
              onClick={(e) => {
                e.preventDefault();
                navigateToPublicPage('privacy-policy');
              }}
              className="hover:text-white"
            >
              Privacy Policy
            </a>
            <a
              href="/contact"
              onClick={(e) => {
                e.preventDefault();
                navigateToPublicPage('contact');
              }}
              className="hover:text-white"
            >
              Contact Us
            </a>
          </nav>
        </div>
      </MotionConfig>
    );
  }

  if (route.view === 'auth' && !authUser) {
    return (
      <MotionConfig reducedMotion={reducedMotion ? 'user' : 'never'}>
        <Suspense fallback={<NativeAppBootSplash label="Loading sign in…" />}>
          <AuthScreen
            onBackToHome={() => navigateToPublicPage('home')}
            onAuthenticated={() => navigateToView('chat')}
            onContinueAsGuest={handleContinueAsGuest}
            onNavigatePage={navigateToPublicPage}
          />
        </Suspense>
      </MotionConfig>
    );
  }

  if ((route.view === 'chat' || route.view === 'auth') && authUser && !profile) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-[#06070b] px-4 text-center text-slate-300">
        {profileError ? (
          <div className="max-w-sm rounded-2xl border border-rose-400/30 bg-rose-500/10 p-6">
            <p className="text-sm font-medium text-rose-100">Could not load your study workspace</p>
            <p className="mt-2 text-xs text-rose-200/80">{profileError}</p>
            <div className="mt-4 flex justify-center gap-2.5">
              <button
                type="button"
                onClick={() => setProfileRetrySeed((n) => n + 1)}
                className="min-h-[44px] rounded-xl bg-white px-4 py-2 text-xs font-semibold text-[#05060b] hover:bg-indigo-100"
              >
                Retry
              </button>
              {!isNativeAndroid && (
                <button
                  type="button"
                  onClick={() => navigateToPublicPage('home')}
                  className="min-h-[44px] rounded-xl border border-white/15 px-4 py-2 text-xs font-medium text-slate-200 hover:bg-white/10"
                >
                  Back Home
                </button>
              )}
            </div>
          </div>
        ) : (
          <NativeAppBootSplash label="Opening your study workspace…" />
        )}
      </div>
    );
  }

  if (route.view === 'story') {
    return (
      <MotionConfig reducedMotion={reducedMotion ? 'user' : 'never'}>
        <Suspense fallback={<NativeAppBootSplash label="Opening CONAN AI story…" />}>
          <ConanStoryPage
            isSignedIn={Boolean(authUser)}
            onNavigatePage={navigateToPublicPage}
            onNavigateHomeSection={navigateToHomeSection}
            onOpenChat={handleGoWithConan}
            onOpenMotion={handleOpenMotion}
          />
        </Suspense>
      </MotionConfig>
    );
  }

  if (route.view === 'motion') {
    return (
      <MotionConfig reducedMotion={reducedMotion ? 'user' : 'never'}>
        <Suspense
          fallback={
            <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-[#010205] px-4 text-center text-slate-300">
              <div className="h-7 w-7 animate-spin rounded-full border-2 border-white/15 border-t-indigo-400" />
              <p className="mt-3 text-xs tracking-[0.16em] uppercase text-slate-400">
                Opening Motion · CONAN AI...
              </p>
            </div>
          }
        >
          <ConanMotionWorkspace
            userId={authUser?.uid || null}
            isGuest={!authUser}
            onGoHome={() => navigateToPublicPage('home')}
            onNavigatePage={navigateToPublicPage}
            onOpenChat={handleGoWithConan}
          />
        </Suspense>
      </MotionConfig>
    );
  }

  if (route.view === 'duel') {
    return (
      <MotionConfig reducedMotion={reducedMotion ? 'user' : 'never'}>
        <Suspense fallback={<NativeAppBootSplash label="Opening Duel · CONAN AI…" />}>
          <ConanDuelWorkspace
            user={authUser}
            initialDuelId={route.duelId}
            defaultDisplayName={profile?.displayName || authUser?.displayName || ''}
            defaultClassLevel={profile?.selectedClass || 'Class 10'}
            onBackHome={() => navigateToPublicPage('home')}
            onNavigatePage={navigateToPublicPage}
            onOpenChat={handleGoWithConan}
            onOpenDailyDrop={() => navigateToPublicPage('daily-drop')}
            onOpenMotion={handleOpenMotion}
          />
        </Suspense>
      </MotionConfig>
    );
  }

  if (route.view === 'daily-drop') {
    return (
      <MotionConfig reducedMotion={reducedMotion ? 'user' : 'never'}>
        <Suspense fallback={<NativeAppBootSplash label="Opening Daily Drop · CONAN AI…" />}>
          <ConanDailyDropPage
            user={authUser}
            displayName={profile?.displayName || authUser?.displayName || 'Guest Player'}
            onBackHome={() => navigateToPublicPage('home')}
            onNavigatePage={navigateToPublicPage}
            onOpenDuel={() => navigateToPublicPage('duel')}
            onOpenChat={handleGoWithConan}
            onOpenMotion={handleOpenMotion}
          />
        </Suspense>
      </MotionConfig>
    );
  }

  if (route.view === 'study') {
    return (
      <MotionConfig reducedMotion={reducedMotion ? 'user' : 'never'}>
        <Suspense fallback={<NativeAppBootSplash label="Opening Study Zone · CONAN AI…" />}>
          <ConanStudyZonePage
            isSignedIn={Boolean(authUser)}
            onBackHome={() => navigateToPublicPage('home')}
            onNavigatePage={navigateToPublicPage}
            onOpenChat={handleGoWithConan}
            onOpenDuel={() => navigateToPublicPage('duel')}
            onOpenDailyDrop={() => navigateToPublicPage('daily-drop')}
            onOpenMotion={handleOpenMotion}
          />
        </Suspense>
      </MotionConfig>
    );
  }

  if (route.view === 'chat' && !authUser && guestMode) {
    const guestProfile: ConanProfile = {
      uid: 'guest',
      displayName: 'Guest Student',
      email: '',
      photoUrl: '',
      selectedClass: 'Class 10',
      board: 'CBSE',
      preferredModel: 'gemini-3.1-flash-lite',
      themePreference: 'midnight',
    };
    return (
      <MotionConfig reducedMotion={reducedMotion ? 'user' : 'never'}>
        <Suspense
          fallback={
            <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-[#060810] px-4 text-center text-slate-300">
              <div className="h-7 w-7 animate-spin rounded-full border-2 border-white/15 border-t-indigo-300" />
              <p className="mt-3 text-xs tracking-[0.16em] uppercase text-slate-400">
                Opening Guest Mode...
              </p>
            </div>
          }
        >
          <ConanChatWorkspace
            isGuest={true}
            user={null}
            profile={guestProfile}
            onGoHome={() => navigateToPublicPage('home')}
            onOpenStudyZone={() => transitionTo(() => navigateToPublicPage('study'))}
            onOpenMotion={handleOpenMotion}
            onRequireAuth={handleRequireAuthFromGuest}
            onSignedOut={() => {
              setGuestMode(false);
              navigateToView('home', { replace: true });
            }}
          />
        </Suspense>
      </MotionConfig>
    );
  }

  if (route.view === 'chat' && authUser && profile) {
    return (
      <MotionConfig reducedMotion={reducedMotion ? 'user' : 'never'}>
        <Suspense
          fallback={
            <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-[#060810] px-4 text-center text-slate-300">
              <div className="h-7 w-7 animate-spin rounded-full border-2 border-white/15 border-t-indigo-300" />
              <p className="mt-3 text-xs tracking-[0.16em] uppercase text-slate-400">
                Opening CONAN AI...
              </p>
            </div>
          }
        >
          <ConanChatWorkspace
            user={authUser}
            profile={profile}
            initialBillingPlanId={pendingCheckoutAfterAuth}
            onInitialBillingPlanConsumed={() => setPendingCheckoutAfterAuth(null)}
            onGoHome={() => navigateToPublicPage('home')}
            onOpenStudyZone={() => transitionTo(() => navigateToPublicPage('study'))}
            onOpenMotion={handleOpenMotion}
            onSignedOut={() => navigateToView('home', { replace: true })}
          />
        </Suspense>
      </MotionConfig>
    );
  }

  const publicPageProps = {
    isSignedIn: Boolean(authUser),
    onNavigatePage: navigateToPublicPage,
    onNavigateHomeSection: navigateToHomeSection,
    onOpenWorkspace: handleGoWithConan,
  };

  if (
    isSeoLandingSlug(route.view) ||
    route.view === 'cbse-ai-tutor' ||
    isCbseClassSlug(route.view) ||
    route.view === 'about' ||
    route.view === 'privacy-policy' ||
    route.view === 'dpdp-compliance' ||
    route.view === 'terms' ||
    route.view === 'disclaimer' ||
    route.view === 'contact' ||
    route.view === 'faq'
  ) {
    return (
      <MotionConfig reducedMotion={reducedMotion ? 'user' : 'never'}>
        <Suspense fallback={<SectionSkeleton heightClass="min-h-[100dvh]" />}>
          <motion.div
            key={route.view}
            initial={reducedMotion ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18, ease: [0.2, 0.8, 0.2, 1] }}
          >
            {isSeoLandingSlug(route.view) && (
              <SeoLandingPage slug={route.view} {...publicPageProps} />
            )}
            {route.view === 'cbse-ai-tutor' && <CbseAiTutorPage {...publicPageProps} />}
            {isCbseClassSlug(route.view) && (
              <ClassGuidePage classSlug={route.view} {...publicPageProps} />
            )}
            {route.view === 'about' && <AboutPage {...publicPageProps} />}
            {route.view === 'privacy-policy' && <PrivacyPolicyPage {...publicPageProps} />}
            {route.view === 'dpdp-compliance' && <DpdpCompliancePage {...publicPageProps} />}
            {route.view === 'terms' && <TermsPage {...publicPageProps} />}
            {route.view === 'disclaimer' && <DisclaimerPage {...publicPageProps} />}
            {route.view === 'contact' && <ContactPage {...publicPageProps} />}
            {route.view === 'faq' && <FaqPage {...publicPageProps} />}
          </motion.div>
        </Suspense>
        <DpdpConsentBanner onNavigatePage={navigateToPublicPage} />
      </MotionConfig>
    );
  }

  // Inside the native Android APK, never flash the marketing homepage or download Three.js on startup.
  if (isNativeAndroid && route.view === 'home') {
    return (
      <MotionConfig reducedMotion={reducedMotion ? 'user' : 'never'}>
        <NativeAppBootSplash label="Starting CONAN AI…" />
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion={reducedMotion ? 'user' : 'never'}>
      <SmoothScrollProvider enabled={!reducedMotion && !isNativeAndroid}>
        <div className="min-h-[100dvh] bg-[#03050c] text-[#f5f7ff]">
        <ConanNavbar
          activeView="home"
          onNavigatePage={navigateToPublicPage}
          onNavigateToSection={navigateToHomeSection}
          onOpenWorkspace={handleGoWithConan}
          onOpenMotion={handleOpenMotion}
          isSignedIn={Boolean(authUser)}
        />

        <main>
          {ENABLE_V5_UNIVERSE_HOMEPAGE ? (
            <Suspense fallback={<SectionSkeleton heightClass="min-h-[100dvh]" />}>
              <ConanUniverseExperience
                reducedMotion={reducedMotion}
                onOpenChat={handleGoWithConan}
                onOpenMotion={handleOpenMotion}
                onNavigatePage={navigateToPublicPage}
              />
            </Suspense>
          ) : (
            <GalaxyHeroSection
              reducedMotion={reducedMotion}
              onGoWithConan={handleGoWithConan}
              onOpenMotion={handleOpenMotion}
              onOpenStory={() => transitionTo(() => navigateToPublicPage('story'))}
            />
          )}

          <div className="bg-gradient-to-b from-[#060918] via-[#040712] to-[#03050c]">
            <div className="conan-defer-section">
              <Suspense fallback={<SectionSkeleton heightClass="min-h-[420px]" />}>
                <ConanHomeDashboard
                  user={authUser}
                  onOpenChat={() => handleGoWithConan()}
                  onOpenDuel={(duelId) => {
                    transitionTo(() => {
                      if (duelId) {
                        const nextRoute: RouteState = { view: 'duel', duelId };
                        setRoute(nextRoute);
                        if (typeof window !== 'undefined') {
                          window.history.pushState(null, '', `/duel/${duelId}`);
                          window.scrollTo({ top: 0, behavior: 'auto' });
                        }
                      } else {
                        navigateToPublicPage('duel');
                      }
                    });
                  }}
                  onOpenDailyDrop={() => transitionTo(() => navigateToPublicPage('daily-drop'))}
                  onOpenStudyZone={() => transitionTo(() => navigateToPublicPage('study'))}
                  onOpenPrivacy={() => transitionTo(() => navigateToPublicPage('dpdp-compliance'))}
                />
              </Suspense>
            </div>

            <div className="conan-defer-section">
              <Suspense fallback={<SectionSkeleton heightClass="min-h-[420px]" />}>
                <ConanVerseSection
                  reducedMotion={reducedMotion}
                  onExploreConanVerse={handleGoWithConan}
                />
              </Suspense>
            </div>

            <div className="conan-defer-section">
              <Suspense fallback={<SectionSkeleton heightClass="min-h-[480px]" />}>
                <ConanDifferenceSection
                  onOpenWorkspace={handleGoWithConan}
                  onOpenStudyZone={() => navigateToPublicPage('study')}
                />
              </Suspense>
            </div>

            <div className="conan-defer-section">
              <Suspense fallback={<SectionSkeleton heightClass="min-h-[560px]" />}>
                <AcademicTrustSection
                  onNavigatePage={navigateToPublicPage}
                  onOpenWorkspace={handleGoWithConan}
                  onSelectPlan={handleSelectHomepagePlan}
                />
              </Suspense>
            </div>

            <div className="conan-defer-section">
              <Suspense fallback={<SectionSkeleton heightClass="min-h-[380px]" />}>
                <ConanVisionFooter
                  reducedMotion={reducedMotion}
                  onNavigatePage={navigateToPublicPage}
                  onNavigateHomeSection={navigateToHomeSection}
                  onOpenWorkspace={handleGoWithConan}
                />
              </Suspense>
            </div>
          </div>
        </main>

        {homepageBillingPlan && (
          <Suspense fallback={null}>
            <BillingDashboardModal
              open={Boolean(homepageBillingPlan)}
              user={authUser}
              billingAccount={homepageBillingAccount}
              effectivePlanId={resolveEffectiveHomepagePlanId(homepageBillingAccount)}
              isAdminUser={
                Boolean(authUser?.emailVerified) &&
                (authUser?.email || '').toLowerCase() === 'mallickhimanshusekhar1@gmail.com'
              }
              initialSelectedPlanId={homepageBillingPlan}
              startOnPayment={true}
              onRequireAuth={handleRequireAuthForCheckout}
              onClose={() => setHomepageBillingPlan(null)}
            />
          </Suspense>
        )}

          <DpdpConsentBanner onNavigatePage={navigateToPublicPage} />
        </div>
      </SmoothScrollProvider>
    </MotionConfig>
  );
}
