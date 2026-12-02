import { lazy, Suspense, useCallback, useEffect, useState, type ComponentType } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { MotionConfig } from 'motion/react';
import { AuthScreen } from './components/AuthScreen';
import { ConanChatWorkspace } from './components/ConanChatWorkspace';
import { ConanNavbar } from './components/ConanNavbar';
import { DpdpConsentBanner } from './components/DpdpConsentBanner';
import { GalaxyHeroSection } from './components/GalaxyHeroSection';
import { ensureConanProfile, subscribeConanProfile } from './lib/conanFirestore';
import { auth, formatFirestoreErrorForUi } from './lib/firebaseClient';
import {
  applySeoToDocument,
  isCbseClassSlug,
  isSeoLandingSlug,
  parseLocationRoute,
  routeToPath,
  type PublicPageView,
  type RouteState,
} from './lib/seo';
import type { ConanProfile } from './types/conan';

function lazyWithRetry<T extends ComponentType<any>>(
  loader: () => Promise<{ default: T }>,
) {
  return lazy(async () => {
    try {
      return await loader();
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 350));
      return loader();
    }
  });
}

const ConanVerseSection = lazyWithRetry(() =>
  import('./components/ConanVerseSection').then((m) => ({
    default: m.ConanVerseSection,
  })),
);

const AcademicTrustSection = lazyWithRetry(() =>
  import('./components/AcademicTrustSection').then((m) => ({
    default: m.AcademicTrustSection,
  })),
);

const ConanVisionFooter = lazyWithRetry(() =>
  import('./components/ConanVisionFooter').then((m) => ({
    default: m.ConanVisionFooter,
  })),
);

const AboutPage = lazyWithRetry(() =>
  import('./components/pages/AboutPage').then((m) => ({ default: m.AboutPage })),
);

const PrivacyPolicyPage = lazyWithRetry(() =>
  import('./components/pages/PrivacyPolicyPage').then((m) => ({ default: m.PrivacyPolicyPage })),
);

const DpdpCompliancePage = lazyWithRetry(() =>
  import('./components/pages/DpdpCompliancePage').then((m) => ({ default: m.DpdpCompliancePage })),
);

const TermsPage = lazyWithRetry(() =>
  import('./components/pages/TermsPage').then((m) => ({ default: m.TermsPage })),
);

const DisclaimerPage = lazyWithRetry(() =>
  import('./components/pages/DisclaimerPage').then((m) => ({ default: m.DisclaimerPage })),
);

const ContactPage = lazyWithRetry(() =>
  import('./components/pages/ContactPage').then((m) => ({ default: m.ContactPage })),
);

const CbseAiTutorPage = lazyWithRetry(() =>
  import('./components/pages/CbseAiTutorPage').then((m) => ({ default: m.CbseAiTutorPage })),
);

const ClassGuidePage = lazyWithRetry(() =>
  import('./components/pages/ClassGuidePage').then((m) => ({ default: m.ClassGuidePage })),
);

const SeoLandingPage = lazyWithRetry(() =>
  import('./components/pages/SeoLandingPage').then((m) => ({ default: m.SeoLandingPage })),
);

type NavigableView = PublicPageView | 'auth' | 'chat';

function SectionSkeleton({ heightClass }: { heightClass: string }) {
  return <div aria-hidden="true" className={`w-full bg-[#010205] ${heightClass}`} />;
}

export default function App() {
  const [reducedMotion, setReducedMotion] = useState(false);

  const [route, setRoute] = useState<RouteState>(() => {
    if (typeof window === 'undefined') return { view: 'home' };
    return parseLocationRoute(window.location.pathname);
  });
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<ConanProfile | null>(null);
  const [profileError, setProfileError] = useState('');
  const [profileRetrySeed, setProfileRetrySeed] = useState(0);

  const navigateToView = useCallback(
    (nextView: NavigableView, options?: { replace?: boolean }) => {
      const nextRoute: RouteState = { view: nextView };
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
  }, [route]);

  useEffect(() => {
    const media = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!media) return;
    const sync = () => setReducedMotion(media.matches);
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
      setAuthReady(true);
      if (!user) {
        setProfile(null);
        setProfileError('');
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!authReady) return;
    if (route.view === 'chat' && !authUser) {
      navigateToView('auth', { replace: true });
    } else if (route.view === 'auth' && authUser) {
      navigateToView('chat', { replace: true });
    }
  }, [authReady, authUser, navigateToView, route.view]);

  // Subscribe to owner-only CONAN AI profile once authenticated
  useEffect(() => {
    if (!authReady || !authUser) return;
    let active = true;
    setProfileError('');
    void ensureConanProfile(authUser)
      .then((initial) => {
        if (active) setProfile(initial);
      })
      .catch((err) => {
        if (active) {
          setProfileError(
            formatFirestoreErrorForUi(err, 'Unable to load your student profile.'),
          );
        }
      });
    const unsub = subscribeConanProfile(
      authUser.uid,
      (next) => {
        if (active && next) setProfile(next);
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
      unsub();
    };
  }, [authReady, authUser, profileRetrySeed]);

  const scrollToSection = useCallback(
    (sectionId: string, attempt = 0) => {
      const target = document.getElementById(sectionId);
      if (!target) {
        if (attempt < 12) {
          window.setTimeout(() => scrollToSection(sectionId, attempt + 1), 80);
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
        window.setTimeout(() => scrollToSection(sectionId, 0), 80);
      } else {
        scrollToSection(sectionId, 0);
      }
    },
    [navigateToView, route.view, scrollToSection],
  );

  const handleGoWithConan = useCallback(() => {
    if (authUser) {
      navigateToView('chat');
    } else {
      navigateToView('auth');
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [authUser, navigateToView]);

  if (route.view === 'not-found') {
    return (
      <MotionConfig reducedMotion={reducedMotion ? 'user' : 'never'}>
        <div className="flex min-h-screen flex-col items-center justify-center bg-[#03050c] px-4 text-center text-[#f5f7ff]">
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
        <AuthScreen
          onBackToHome={() => navigateToPublicPage('home')}
          onAuthenticated={() => navigateToView('chat')}
          onNavigatePage={navigateToPublicPage}
        />
      </MotionConfig>
    );
  }

  if ((route.view === 'chat' || route.view === 'auth') && authUser && !profile) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#060810] px-4 text-center text-slate-300">
        {profileError ? (
          <div className="max-w-sm rounded-2xl border border-rose-400/30 bg-rose-500/10 p-6">
            <p className="text-sm font-medium text-rose-100">Could not load your study workspace</p>
            <p className="mt-2 text-xs text-rose-200/80">{profileError}</p>
            <div className="mt-4 flex justify-center gap-2.5">
              <button
                type="button"
                onClick={() => setProfileRetrySeed((n) => n + 1)}
                className="rounded-xl bg-white px-4 py-2 text-xs font-semibold text-[#05060b] hover:bg-indigo-100"
              >
                Retry
              </button>
              <button
                type="button"
                onClick={() => navigateToPublicPage('home')}
                className="rounded-xl border border-white/15 px-4 py-2 text-xs font-medium text-slate-200 hover:bg-white/10"
              >
                Back Home
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="h-7 w-7 animate-spin rounded-full border-2 border-white/15 border-t-indigo-300" />
            <p className="mt-3 text-xs tracking-[0.16em] uppercase text-slate-400">
              Opening CONAN AI...
            </p>
          </>
        )}
      </div>
    );
  }

  if (route.view === 'chat' && authUser && profile) {
    return (
      <MotionConfig reducedMotion={reducedMotion ? 'user' : 'never'}>
        <ConanChatWorkspace
          user={authUser}
          profile={profile}
          onGoHome={() => navigateToPublicPage('home')}
          onSignedOut={() => navigateToView('home', { replace: true })}
        />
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
    route.view === 'contact'
  ) {
    return (
      <MotionConfig reducedMotion={reducedMotion ? 'user' : 'never'}>
        <Suspense fallback={<SectionSkeleton heightClass="min-h-screen" />}>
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
        </Suspense>
        <DpdpConsentBanner onNavigatePage={navigateToPublicPage} />
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion={reducedMotion ? 'user' : 'never'}>
      <div className="min-h-screen bg-[#010205] text-[#f5f7ff]">
        <ConanNavbar
          activeView="home"
          onNavigatePage={navigateToPublicPage}
          onNavigateToSection={navigateToHomeSection}
          onOpenWorkspace={handleGoWithConan}
          isSignedIn={Boolean(authUser)}
        />

        <main>
          <GalaxyHeroSection
            reducedMotion={reducedMotion}
            onGoWithConan={handleGoWithConan}
          />

          <Suspense fallback={<SectionSkeleton heightClass="min-h-[420px]" />}>
            <ConanVerseSection
              reducedMotion={reducedMotion}
              onExploreConanVerse={handleGoWithConan}
            />
          </Suspense>

          <Suspense fallback={<SectionSkeleton heightClass="min-h-[560px]" />}>
            <AcademicTrustSection
              onNavigatePage={navigateToPublicPage}
              onOpenWorkspace={handleGoWithConan}
            />
          </Suspense>

          <Suspense fallback={<SectionSkeleton heightClass="min-h-[380px]" />}>
            <ConanVisionFooter
              reducedMotion={reducedMotion}
              onNavigatePage={navigateToPublicPage}
              onNavigateHomeSection={navigateToHomeSection}
              onOpenWorkspace={handleGoWithConan}
            />
          </Suspense>
        </main>

        <DpdpConsentBanner onNavigatePage={navigateToPublicPage} />
      </div>
    </MotionConfig>
  );
}
