import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useMotionValueEvent, useScroll } from 'motion/react';
import {
  ArrowDown,
  ArrowRight,
  Atom,
  Compass,
  Globe2,
  Pause,
  Play,
  Sparkles,
} from 'lucide-react';
import { BackpackStage3D } from './components/BackpackStage3D';
import { ChapterPageFlipView } from './components/ChapterPageFlipView';
import { ComingSoonSection } from './components/ComingSoonSection';
import { ConanWidget, type ConanTab } from './components/ConanWidget';
import { CustomCursor } from './components/CustomCursor';
import { GrowthDashboardModal } from './components/GrowthDashboardModal';
import { HomepageBlurLens } from './components/HomepageBlurLens';
import { Navbar } from './components/Navbar';
import { SideVerticalBadge } from './components/SideVerticalBadge';
import { SpotlightCard } from './components/SpotlightCard';
import { SubjectChaptersPage } from './components/SubjectChaptersPage';
import { SUBJECTS } from './data/curriculum';
import { HERO_SANCTUARY_IMAGE, SUBJECT_THUMBNAILS } from './data/subjectMedia';
import {
  ensureUserCloudProfile,
  fetchBillingConfig,
  signInWithGoogle,
  signOutFirebase,
  subscribeToAuth,
  syncStudyProgressToCloud,
} from './lib/firebase';
import { computeConanRank } from './lib/ranking';
import type {
  BillingConfig,
  StudentProfile,
  SubjectId,
  UserCloudProgress,
  WatchedVideoMap,
} from './types/studyverse';

const STORAGE_KEYS = {
  student: 'studyverse_student_v1',
  watched: 'studyverse_watched_v1',
  bookmarks: 'studyverse_bookmarks_v1',
  focus: 'studyverse_focus_mins_v1',
};

type RouteState =
  | { view: 'home' }
  | { view: 'subject'; subjectId: SubjectId }
  | { view: 'chapter'; subjectId: SubjectId; chapterId: string };

function parseHashRoute(): RouteState {
  if (typeof window === 'undefined') return { view: 'home' };
  const hash = window.location.hash.replace(/^#\/?/, '');
  if (!hash) return { view: 'home' };

  const parts = hash.split('/').filter(Boolean);
  if (parts[0] === 'subject' && parts[1]) {
    const validSubject = SUBJECTS.find((s) => s.id === parts[1]);
    if (!validSubject) return { view: 'home' };
    if (parts[2] === 'chapter' && parts[3]) {
      const validChapter = validSubject.chapters.find((c) => c.id === parts[3]);
      if (validChapter) {
        return {
          view: 'chapter',
          subjectId: validSubject.id,
          chapterId: validChapter.id,
        };
      }
    }
    return { view: 'subject', subjectId: validSubject.id };
  }
  return { view: 'home' };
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

function SubjectCardIcon({ id, className }: { id: SubjectId; className?: string }) {
  if (id === 'maths') return <Compass className={className} aria-hidden="true" />;
  if (id === 'science') return <Atom className={className} aria-hidden="true" />;
  return <Globe2 className={className} aria-hidden="true" />;
}

export default function App() {
  const [student, setStudent] = useState<StudentProfile | null>(() =>
    readJsonStorage<StudentProfile | null>(STORAGE_KEYS.student, null),
  );
  const [watchedVideos, setWatchedVideos] = useState<WatchedVideoMap>(() =>
    readJsonStorage<WatchedVideoMap>(STORAGE_KEYS.watched, {}),
  );
  const [bookmarkedModules, setBookmarkedModules] = useState<Record<string, boolean>>(() =>
    readJsonStorage<Record<string, boolean>>(STORAGE_KEYS.bookmarks, {}),
  );
  const [focusMinutes, setFocusMinutes] = useState<number>(() =>
    readJsonStorage<number>(STORAGE_KEYS.focus, 0),
  );
  const [focusActive, setFocusActive] = useState<boolean>(true);
  const [cloudProgress, setCloudProgress] = useState<UserCloudProgress | null>(null);
  const [billingConfig, setBillingConfig] = useState<BillingConfig | null>(null);
  const [conanOpen, setConanOpen] = useState(false);
  const [conanTab, setConanTab] = useState<ConanTab>('chat');

  const [route, setRoute] = useState<RouteState>(() => parseHashRoute());
  const [dashboardOpen, setDashboardOpen] = useState(false);
  const [heroBgFailed, setHeroBgFailed] = useState(false);

  const [autoRotateEnabled, setAutoRotateEnabled] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && window.matchMedia) {
      return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
    return true;
  });

  // Compute live watched minutes from curriculum durations
  const watchMinutes = useMemo(() => {
    let mins = 0;
    SUBJECTS.forEach((subj) => {
      subj.chapters.forEach((ch) => {
        ch.videos.forEach((v) => {
          if (watchedVideos[v.id]) {
            mins += v.durationMinutes;
          }
        });
      });
    });
    return mins;
  }, [watchedVideos]);

  // Refs for latest local values inside auth listener & focus timer
  const watchedRef = useRef(watchedVideos);
  watchedRef.current = watchedVideos;
  const watchMinutesRef = useRef(watchMinutes);
  watchMinutesRef.current = watchMinutes;
  const focusMinutesRef = useRef(focusMinutes);
  focusMinutesRef.current = focusMinutes;

  // Firebase Auth listener + Cloud Profile Hydration
  useEffect(() => {
    const unsub = subscribeToAuth((firebaseUser) => {
      if (!firebaseUser) {
        setCloudProgress(null);
        setStudent((prev) => (prev?.uid ? null : prev));
        void fetchBillingConfig()
          .then((cfg) => setBillingConfig(cfg))
          .catch(() => {});
        return;
      }

      const localWatchedIds = Object.keys(watchedRef.current);
      void ensureUserCloudProfile(
        firebaseUser,
        localWatchedIds,
        watchMinutesRef.current,
        focusMinutesRef.current,
      )
        .then((profile) => {
          setCloudProgress(profile);
          setStudent({
            uid: profile.uid,
            name: profile.displayName,
            email: profile.email,
            photoURL: firebaseUser.photoURL || undefined,
            targetStream: profile.targetStream,
            joinedAt: new Date().toISOString(),
          });

          // Merge cloud watched IDs & max focus time
          if (profile.watchedVideoIds.length > 0) {
            setWatchedVideos((prev) => {
              const merged = { ...prev };
              let changed = false;
              profile.watchedVideoIds.forEach((vidId) => {
                if (!merged[vidId]) {
                  merged[vidId] = new Date().toISOString();
                  changed = true;
                }
              });
              return changed ? merged : prev;
            });
          }
          if (profile.focusMinutes > focusMinutesRef.current) {
            setFocusMinutes(profile.focusMinutes);
          }
        })
        .catch((err) => {
          console.error('Failed to hydrate cloud profile:', err);
        });

      void fetchBillingConfig()
        .then((cfg) => setBillingConfig(cfg))
        .catch(() => {});
    });
    return () => unsub();
  }, []);

  // Active Focus Study Timer (+1 minute every 60s while tab is visible and focus is active)
  useEffect(() => {
    if (!focusActive) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        setFocusMinutes((prev) => prev + 1);
      }
    }, 60000);
    return () => window.clearInterval(id);
  }, [focusActive]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.focus, JSON.stringify(focusMinutes));
    } catch {
      // Ignore storage errors
    }
  }, [focusMinutes]);

  // Debounced sync of watched videos & focus time to Firestore
  useEffect(() => {
    if (!cloudProgress?.uid) return;
    const timer = window.setTimeout(() => {
      void syncStudyProgressToCloud({
        uid: cloudProgress.uid,
        displayName: student?.name || cloudProgress.displayName,
        targetStream: student?.targetStream || cloudProgress.targetStream,
        watchedVideoIds: Object.keys(watchedVideos),
        watchMinutes,
        focusMinutes,
        quizzesCompleted: cloudProgress.quizzesCompleted,
        quizTotalCorrect: cloudProgress.quizTotalCorrect,
        quizTotalQuestions: cloudProgress.quizTotalQuestions,
      }).catch(() => {
        // Error surfaced cleanly in handleFirestoreError logs
      });
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [
    cloudProgress?.uid,
    cloudProgress?.displayName,
    cloudProgress?.targetStream,
    cloudProgress?.quizzesCompleted,
    cloudProgress?.quizTotalCorrect,
    cloudProgress?.quizTotalQuestions,
    student?.name,
    student?.targetStream,
    watchedVideos,
    watchMinutes,
    focusMinutes,
  ]);

  // Sync browser hash navigation (Back / Forward)
  useEffect(() => {
    const onHashChange = () => {
      setRoute(parseHashRoute());
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const navigateTo = useCallback((next: RouteState) => {
    let nextHash = '#/';
    if (next.view === 'subject') {
      nextHash = `#/subject/${next.subjectId}`;
    } else if (next.view === 'chapter') {
      nextHash = `#/subject/${next.subjectId}/chapter/${next.chapterId}`;
    }
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    }
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleNavigateSection = useCallback(
    (sectionId: 'top' | 'videos' | 'more-features') => {
      if (route.view !== 'home') {
        window.location.hash = '#/';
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

  // Scroll-driven 3D backpack scrub progress (0 -> 1)
  const stageContainerRef = useRef<HTMLDivElement>(null);
  const [scrollProgress, setScrollProgress] = useState(0);
  const { scrollYProgress } = useScroll({
    target: stageContainerRef,
    offset: ['start start', 'end end'],
  });

  useMotionValueEvent(scrollYProgress, 'change', (latest) => {
    setScrollProgress(Math.min(Math.max(latest, 0), 1));
  });

  useEffect(() => {
    try {
      if (student) {
        window.localStorage.setItem(STORAGE_KEYS.student, JSON.stringify(student));
      } else {
        window.localStorage.removeItem(STORAGE_KEYS.student);
      }
    } catch {
      // Ignore storage errors
    }
  }, [student]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.watched, JSON.stringify(watchedVideos));
    } catch {
      // Ignore storage errors
    }
  }, [watchedVideos]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.bookmarks, JSON.stringify(bookmarkedModules));
    } catch {
      // Ignore storage errors
    }
  }, [bookmarkedModules]);

  const handleToggleWatched = useCallback((videoId: string) => {
    setWatchedVideos((prev) => {
      const next = { ...prev };
      if (next[videoId]) {
        delete next[videoId];
      } else {
        next[videoId] = new Date().toISOString();
      }
      return next;
    });
  }, []);

  const handleToggleBookmark = useCallback((moduleId: string) => {
    setBookmarkedModules((prev) => ({
      ...prev,
      [moduleId]: !prev[moduleId],
    }));
  }, []);

  const handleUnpackScroll = () => {
    const el = stageContainerRef.current;
    if (!el) return;
    const targetY = el.offsetTop + el.offsetHeight - window.innerHeight;
    window.scrollTo({ top: Math.max(targetY, 0), behavior: 'smooth' });
  };

  const handleGoogleSignIn = useCallback(async () => {
    await signInWithGoogle();
  }, []);

  const handleSignOut = useCallback(async () => {
    await signOutFirebase();
    setStudent(null);
    setCloudProgress(null);
  }, []);

  const handleCloudProgressPatch = useCallback((patch: Partial<UserCloudProgress>) => {
    setCloudProgress((prev) => (prev ? { ...prev, ...patch } : prev));
  }, []);

  const watchedCount = Object.keys(watchedVideos).length;
  const activeSubject = route.view === 'home' ? null : route.subjectId;
  const rankComputation = useMemo(
    () =>
      computeConanRank({
        watchMinutes,
        focusMinutes,
        quizzesCompleted: cloudProgress?.quizzesCompleted ?? 0,
        quizTotalCorrect: cloudProgress?.quizTotalCorrect ?? 0,
        quizTotalQuestions: cloudProgress?.quizTotalQuestions ?? 0,
      }),
    [
      watchMinutes,
      focusMinutes,
      cloudProgress?.quizzesCompleted,
      cloudProgress?.quizTotalCorrect,
      cloudProgress?.quizTotalQuestions,
    ],
  );

  return (
    <div id="top" className="min-h-screen bg-[#05070d] text-[#f4f1ea]">
      <CustomCursor />

      <Navbar
        student={student}
        watchedCount={watchedCount}
        focusMinutes={focusMinutes}
        focusActive={focusActive}
        rankScore={rankComputation.rankScore}
        onToggleFocus={() => setFocusActive((v) => !v)}
        onOpenDashboard={() => setDashboardOpen(true)}
        onOpenLeaderboard={() => {
          setConanTab('leaderboard');
          setConanOpen(true);
        }}
        onNavigateSection={handleNavigateSection}
      />

      <SideVerticalBadge />

      <main className="pt-16">
        <AnimatePresence mode="wait">
          {route.view === 'home' && (
            <motion.div
              key="home-view"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.28 }}
            >
              {/* Scroll-Scrubbed 3D Backpack & 3 Colored Books Stage */}
              <section
                ref={stageContainerRef}
                aria-label="Interactive 3D Study Backpack"
                className="relative h-[135vh] bg-[#05070d]"
              >
                <div className="sticky top-16 flex h-[calc(100vh-4rem)] w-full items-center overflow-hidden bg-[#05070d]">
                  {/* Subtle Unified Obsidian Backdrop */}
                  {!heroBgFailed && (
                    <img
                      src={HERO_SANCTUARY_IMAGE}
                      alt=""
                      aria-hidden="true"
                      referrerPolicy="no-referrer"
                      onError={() => setHeroBgFailed(true)}
                      className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-[0.07]"
                    />
                  )}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background:
                        'radial-gradient(circle at 30% 48%, rgba(229, 193, 88, 0.08) 0%, rgba(5, 7, 13, 0.96) 66%)',
                    }}
                  />

                  <div className="relative z-10 mx-auto grid h-full w-full max-w-7xl grid-cols-1 items-center gap-4 px-4 py-4 sm:px-8 lg:grid-cols-12 lg:gap-8">
                    {/* Left Side: Large 3D Study Backpack & Emerging Books */}
                    <motion.div
                      initial={{ opacity: 0, x: -24, scale: 0.96 }}
                      animate={{ opacity: 1, x: 0, scale: 1 }}
                      transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
                      className="relative h-[52vh] w-full min-h-[380px] lg:col-span-7 lg:h-[calc(100vh-4.5rem)]"
                    >
                      <BackpackStage3D
                        scrollProgress={scrollProgress}
                        activeSubject={activeSubject}
                        onSelectSubject={(sid) =>
                          navigateTo({ view: 'subject', subjectId: sid })
                        }
                        autoRotateEnabled={autoRotateEnabled}
                      />
                    </motion.div>

                    {/* Right Side: All Text, Subject Pills & Stage Controls */}
                    <motion.div
                      initial={{ opacity: 0, x: 24 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ duration: 0.75, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
                      className="flex flex-col justify-center text-left lg:col-span-5"
                    >
                      <p className="text-[11px] font-semibold tracking-[0.26em] text-[#e5c158]">
                        CBSE CLASS 10 (2026–27) · CURATED STUDY SANCTUARY
                      </p>
                      <h1 className="font-display mt-3 text-4xl font-semibold tracking-tight text-[#f4f1ea] sm:text-5xl lg:text-6xl text-balance">
                        Unpack Your Board Year
                      </h1>
                      <p className="mt-4 max-w-md text-sm leading-relaxed text-slate-400">
                        Move your cursor to reveal and animate the emerging Mathematics, Science, and Social Science volumes—scroll to expand further or tap any book to open its CBSE 2027 chapters.
                      </p>

                      {/* Subject Quick-Open Buttons synced with the 3 Emerged Books */}
                      <div className="mt-6 flex flex-wrap items-center gap-2.5">
                        {SUBJECTS.map((subj) => (
                          <button
                            key={subj.id}
                            type="button"
                            data-cursor="open-book"
                            onClick={() =>
                              navigateTo({ view: 'subject', subjectId: subj.id })
                            }
                            className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-white/15 bg-[#0a0d16] px-3.5 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-[#e5c158]/60 hover:text-[#f8e7b0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e5c158]"
                          >
                            <span
                              className="h-2.5 w-2.5 rounded-full"
                              style={{ backgroundColor: subj.colorHex }}
                              aria-hidden="true"
                            />
                            <span>{subj.shortName}</span>
                            <ArrowRight className="h-3 w-3 text-[#e5c158]" aria-hidden="true" />
                          </button>
                        ))}
                      </div>

                      {/* Stage Actions */}
                      <div className="mt-6 flex flex-wrap items-center gap-3">
                        {scrollProgress < 0.72 ? (
                          <button
                            type="button"
                            onClick={handleUnpackScroll}
                            className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#e5c158] px-4 py-2 text-xs font-semibold text-[#05070d] transition-colors hover:bg-[#ecd078] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e5c158]"
                          >
                            <span>Unpack Books ({Math.round(scrollProgress * 100)}%)</span>
                            <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        ) : (
                          <a
                            href="#videos"
                            className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#e5c158] px-4 py-2 text-xs font-semibold text-[#05070d] transition-colors hover:bg-[#ecd078] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e5c158]"
                          >
                            <span>Choose a Book Below</span>
                            <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                          </a>
                        )}

                        <button
                          type="button"
                          onClick={() => setAutoRotateEnabled((v) => !v)}
                          className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-white/15 bg-[#0a0d16] px-3.5 py-2 text-xs font-medium text-slate-300 transition-colors hover:border-[#e5c158]/45 hover:text-[#e5c158] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e5c158]"
                        >
                          {autoRotateEnabled ? (
                            <Pause className="h-3.5 w-3.5 text-[#e5c158]" aria-hidden="true" />
                          ) : (
                            <Play className="h-3.5 w-3.5 text-[#e5c158]" aria-hidden="true" />
                          )}
                          <span>3D Rotation: {autoRotateEnabled ? 'On' : 'Paused'}</span>
                        </button>
                      </div>
                    </motion.div>
                  </div>

                  {/* Blur + circular clear cursor lens scoped strictly to the first homepage hero */}
                  <HomepageBlurLens active={!dashboardOpen && !conanOpen} />
                </div>
              </section>

              {/* 3 Interactive Colored Subject Book Flashcards */}
              <section
                id="videos"
                className="relative mx-auto max-w-7xl px-4 py-16 sm:px-8 sm:py-24"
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
                    onClick={() => setDashboardOpen(true)}
                    className="inline-flex w-fit items-center gap-2 whitespace-nowrap shrink-0 rounded-lg border border-[#e5c158]/35 bg-[#0a0d16] px-4 py-2 text-xs font-medium text-[#e5c158] transition-colors hover:border-[#e5c158] hover:bg-[#e5c158]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e5c158]"
                  >
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Open Personal Growth Dashboard</span>
                  </button>
                </motion.div>

                <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
                  {SUBJECTS.map((subj, idx) => {
                    const totalVideos = subj.chapters.length * 3;
                    const subjectWatched = subj.chapters.reduce(
                      (sum, ch) =>
                        sum + ch.videos.filter((v) => Boolean(watchedVideos[v.id])).length,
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
                          <button
                            type="button"
                            onClick={() =>
                              navigateTo({ view: 'subject', subjectId: subj.id })
                            }
                            className="flex h-full w-full flex-col justify-between text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e5c158]"
                          >
                            <div>
                              {/* Subject 16:9 Thumbnail Cover Preview */}
                              <div className="relative aspect-video w-full overflow-hidden border-b border-white/10 bg-[#05070d]">
                                <img
                                  src={SUBJECT_THUMBNAILS[subj.id]}
                                  alt={`${subj.name} cover preview`}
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
                                  {subjectWatched} / {totalVideos} Watched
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
                          </button>
                        </SpotlightCard>
                      </motion.div>
                    );
                  })}
                </div>
              </section>

              {/* More Features Coming Soon */}
              <ComingSoonSection
                bookmarkedModules={bookmarkedModules}
                onToggleBookmark={handleToggleBookmark}
              />
            </motion.div>
          )}

          {route.view === 'subject' && (
            <SubjectChaptersPage
              key={`subject-${route.subjectId}`}
              subjectId={route.subjectId}
              watchedVideos={watchedVideos}
              onBackHome={() => navigateTo({ view: 'home' })}
              onSwitchSubject={(sid) => navigateTo({ view: 'subject', subjectId: sid })}
              onOpenChapter={(cid) =>
                navigateTo({
                  view: 'chapter',
                  subjectId: route.subjectId,
                  chapterId: cid,
                })
              }
            />
          )}

          {route.view === 'chapter' && (
            <ChapterPageFlipView
              key={`chapter-${route.chapterId}`}
              subjectId={route.subjectId}
              chapterId={route.chapterId}
              watchedVideos={watchedVideos}
              onBackToChapters={() =>
                navigateTo({ view: 'subject', subjectId: route.subjectId })
              }
              onOpenChapter={(cid) =>
                navigateTo({
                  view: 'chapter',
                  subjectId: route.subjectId,
                  chapterId: cid,
                })
              }
              onToggleWatched={handleToggleWatched}
              onOpenDashboard={() => setDashboardOpen(true)}
            />
          )}
        </AnimatePresence>
      </main>

      {/* Clean Obsidian Footer */}
      <footer className="border-t border-white/10 bg-[#05070d] py-10">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 text-xs text-slate-500 sm:flex-row sm:px-8">
          <div className="flex items-center gap-3">
            <span className="font-display text-base font-semibold tracking-[0.14em] text-[#f4f1ea]">
              STUDYVERSE
            </span>
            <span aria-hidden="true">·</span>
            <span>Exclusively for CBSE Class 10 Students</span>
          </div>
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => handleNavigateSection('videos')}
              className="hover:text-[#e5c158]"
            >
              Videos
            </button>
            <button
              type="button"
              onClick={() => handleNavigateSection('more-features')}
              className="hover:text-[#e5c158]"
            >
              More Features
            </button>
            <button
              type="button"
              onClick={() => setDashboardOpen(true)}
              className="hover:text-[#e5c158]"
            >
              Growth Dashboard
            </button>
          </div>
        </div>
      </footer>

      {/* Student Growth Dashboard & Google Sign-In */}
      <GrowthDashboardModal
        isOpen={dashboardOpen}
        student={student}
        cloudProgress={cloudProgress}
        watchedVideos={watchedVideos}
        focusMinutes={focusMinutes}
        focusActive={focusActive}
        onToggleFocus={() => setFocusActive((v) => !v)}
        onClose={() => setDashboardOpen(false)}
        onGoogleSignIn={handleGoogleSignIn}
        onSignOut={handleSignOut}
        onToggleWatched={handleToggleWatched}
        onResetProgress={() => setWatchedVideos({})}
        onJumpToChapter={(subjectId, chapterId) =>
          navigateTo({ view: 'chapter', subjectId, chapterId })
        }
        onOpenConanTab={(tab) => {
          setConanTab(tab);
          setConanOpen(true);
        }}
      />

      {/* Quizzes & Queries with Conan AI Chatbot Corner + Live Leaderboard */}
      <ConanWidget
        isOpen={conanOpen}
        activeTab={conanTab}
        onToggleOpen={() => setConanOpen((v) => !v)}
        onChangeTab={setConanTab}
        uid={cloudProgress?.uid ?? student?.uid ?? null}
        userEmail={student?.email ?? cloudProgress?.email ?? null}
        studentName={student?.name || 'Class 10 Scholar'}
        targetStream={student?.targetStream || 'Board Exam Mastery'}
        watchedVideos={watchedVideos}
        watchMinutes={watchMinutes}
        focusMinutes={focusMinutes}
        focusActive={focusActive}
        onToggleFocus={() => setFocusActive((v) => !v)}
        cloudProgress={cloudProgress}
        billingConfig={billingConfig}
        onBillingUpdated={(cfg) => setBillingConfig(cfg)}
        onCloudProgressPatch={handleCloudProgressPatch}
        onSignInWithGoogle={handleGoogleSignIn}
      />

      {/* Scroll Progress Hairline */}
      <motion.div
        aria-hidden="true"
        className="pointer-events-none fixed bottom-0 left-0 right-0 z-50 h-0.5 origin-left bg-[#e5c158]/70"
        style={{ scaleX: scrollYProgress }}
      />
    </div>
  );
}
