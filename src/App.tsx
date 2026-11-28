import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { MotionConfig } from 'motion/react';
import { AuthScreen } from './components/AuthScreen';
import { ConanChatWorkspace } from './components/ConanChatWorkspace';
import { ConanNavbar } from './components/ConanNavbar';
import { GalaxyHeroSection } from './components/GalaxyHeroSection';
import { ensureConanProfile, subscribeConanProfile } from './lib/conanFirestore';
import { auth } from './lib/firebaseClient';
import type { ConanProfile } from './types/conan';
import type { SubjectId } from './types/studyverse';

const SubjectFlashcardsSection = lazy(() =>
  import('./components/SubjectFlashcardsSection').then((m) => ({
    default: m.SubjectFlashcardsSection,
  })),
);

const ConanVisionFooter = lazy(() =>
  import('./components/ConanVisionFooter').then((m) => ({
    default: m.ConanVisionFooter,
  })),
);

type AppView = 'home' | 'auth' | 'chat';

function SectionSkeleton({ heightClass }: { heightClass: string }) {
  return <div aria-hidden="true" className={`w-full bg-[#03050c] ${heightClass}`} />;
}

export default function App() {
  const [reducedMotion, setReducedMotion] = useState(false);
  const [activeBookSubject, setActiveBookSubject] = useState<SubjectId | null>(null);

  const [view, setView] = useState<AppView>('home');
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<ConanProfile | null>(null);
  const [profileError, setProfileError] = useState('');
  const [profileRetrySeed, setProfileRetrySeed] = useState(0);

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
            err instanceof Error ? err.message : 'Unable to load your student profile.',
          );
        }
      });
    const unsub = subscribeConanProfile(
      authUser.uid,
      (next) => {
        if (active && next) setProfile(next);
      },
      (err) => {
        if (active) setProfileError(err.message);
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

  const handleSelectBookSubject = useCallback(
    (subjectId: SubjectId) => {
      setActiveBookSubject(subjectId);
      scrollToSection('subjects');
    },
    [scrollToSection],
  );

  const handleGoWithConan = useCallback(() => {
    if (authUser) {
      setView('chat');
    } else {
      setView('auth');
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [authUser]);

  if (view === 'auth' && !authUser) {
    return (
      <MotionConfig reducedMotion={reducedMotion ? 'user' : 'never'}>
        <AuthScreen
          onBackToHome={() => setView('home')}
          onAuthenticated={() => setView('chat')}
        />
      </MotionConfig>
    );
  }

  if ((view === 'chat' || view === 'auth') && authUser && !profile) {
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
                onClick={() => setView('home')}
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

  if (view === 'chat' && authUser && profile) {
    return (
      <MotionConfig reducedMotion={reducedMotion ? 'user' : 'never'}>
        <ConanChatWorkspace
          user={authUser}
          profile={profile}
          onGoHome={() => setView('home')}
          onSignedOut={() => setView('home')}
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
            activeBookSubject={activeBookSubject}
            onSelectBookSubject={handleSelectBookSubject}
            onGoWithConan={handleGoWithConan}
          />

          <Suspense fallback={<SectionSkeleton heightClass="min-h-[720px]" />}>
            <SubjectFlashcardsSection
              reducedMotion={reducedMotion}
              highlightedBookSubject={activeBookSubject}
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
