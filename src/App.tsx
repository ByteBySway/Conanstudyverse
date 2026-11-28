import { lazy, Suspense, useCallback, useEffect, useState, type ComponentType } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { MotionConfig } from 'motion/react';
import { AuthScreen } from './components/AuthScreen';
import { ConanChatWorkspace } from './components/ConanChatWorkspace';
import { ConanNavbar } from './components/ConanNavbar';
import { GalaxyHeroSection } from './components/GalaxyHeroSection';
import { ensureConanProfile, subscribeConanProfile } from './lib/conanFirestore';
import { auth, formatFirestoreErrorForUi } from './lib/firebaseClient';
import {
  getSeoMetadata,
  parseLocationRoute,
  resolveSiteOrigin,
  routeToPath,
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

const SubjectFlashcardsSection = lazyWithRetry(() =>
  import('./components/SubjectFlashcardsSection').then((m) => ({
    default: m.SubjectFlashcardsSection,
  })),
);

const ConanVisionFooter = lazyWithRetry(() =>
  import('./components/ConanVisionFooter').then((m) => ({
    default: m.ConanVisionFooter,
  })),
);

type NavigableView = 'home' | 'auth' | 'chat';

function SectionSkeleton({ heightClass }: { heightClass: string }) {
  return <div aria-hidden="true" className={`w-full bg-[#03050c] ${heightClass}`} />;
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

  useEffect(() => {
    const handlePopState = () => {
      setRoute(parseLocationRoute(window.location.pathname));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    const seo = getSeoMetadata(route, resolveSiteOrigin(window.location.origin));
    document.title = seo.title;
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
    (sectionId: string) => {
      const target = document.getElementById(sectionId);
      if (!target) return;
      target.scrollIntoView({
        behavior: reducedMotion ? 'auto' : 'smooth',
        block: 'start',
      });
    },
    [reducedMotion],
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
            404 · Route Not Found
          </p>
          <h1 className="mt-3 font-['Space_Grotesk'] text-3xl font-semibold tracking-tight sm:text-4xl">
            That orbital path does not exist.
          </h1>
          <p className="mt-2 max-w-md text-sm text-slate-400">
            No page was found at <span className="font-mono text-slate-200">{route.path}</span>.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => navigateToView('home')}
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
        </div>
      </MotionConfig>
    );
  }

  if (route.view === 'auth' && !authUser) {
    return (
      <MotionConfig reducedMotion={reducedMotion ? 'user' : 'never'}>
        <AuthScreen
          onBackToHome={() => navigateToView('home')}
          onAuthenticated={() => navigateToView('chat')}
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
                onClick={() => navigateToView('home')}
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
          onGoHome={() => navigateToView('home')}
          onSignedOut={() => navigateToView('home', { replace: true })}
        />
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion={reducedMotion ? 'user' : 'never'}>
      <div className="min-h-screen bg-[#03050c] text-[#f5f7ff]">
        <ConanNavbar
          onNavigateToSection={scrollToSection}
          onOpenWorkspace={handleGoWithConan}
          isSignedIn={Boolean(authUser)}
        />

        <main>
          <GalaxyHeroSection
            reducedMotion={reducedMotion}
            onGoWithConan={handleGoWithConan}
          />

          <Suspense fallback={<SectionSkeleton heightClass="min-h-[720px]" />}>
            <SubjectFlashcardsSection
              reducedMotion={reducedMotion}
              highlightedBookSubject={null}
            />
          </Suspense>

          <Suspense fallback={<SectionSkeleton heightClass="min-h-[380px]" />}>
            <ConanVisionFooter reducedMotion={reducedMotion} />
          </Suspense>
        </main>
      </div>
    </MotionConfig>
  );
}
