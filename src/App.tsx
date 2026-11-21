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
import { ComingSoonSection } from './components/ComingSoonSection';
import type { ConanTab } from './components/ConanWidget';
import { CustomCursor } from './components/CustomCursor';
import { HomeHeroStage } from './components/HomeHeroStage';
import { Navbar } from './components/Navbar';
import { SideVerticalBadge } from './components/SideVerticalBadge';
import { SiteFooter } from './components/SiteFooter';
import { SpotlightCard } from './components/SpotlightCard';
import { SUBJECTS } from './data/curriculum';
import { SUBJECT_THUMBNAILS } from './data/subjectMedia';
import { initAnalytics, trackChapterVisit, trackPageView } from './lib/analytics';
import {
  ensureUserCloudProfile,
  fetchBillingConfig,
  signInWithGoogle,
  signOutFirebase,
  subscribeToAuth,
  syncStudyProgressToCloud,
} from './lib/firebase';
import {
  PRODUCTION_SITE_ORIGIN,
  type RouteState,
  getSeoMetadata,
  getSubjectPath,
  normalizeAdsenseClientId,
  parseLocationRoute,
  routeToPath,
} from './lib/seo';
import { computeConanRank } from './lib/ranking';
import type {
  BillingConfig,
  StudentProfile,
  SubjectId,
  UserCloudProgress,
  WatchedVideoMap,
} from './types/studyverse';

const SubjectChaptersPage = lazy(() =>
  import('./components/SubjectChaptersPage').then((m) => ({ default: m.SubjectChaptersPage })),
);
const ChapterPageFlipView = lazy(() =>
  import('./components/ChapterPageFlipView').then((m) => ({ default: m.ChapterPageFlipView })),
);
const TrustInfoPage = lazy(() =>
  import('./components/TrustInfoPage').then((m) => ({ default: m.TrustInfoPage })),
);
const GrowthDashboardModal = lazy(() =>
  import('./components/GrowthDashboardModal').then((m) => ({ default: m.GrowthDashboardModal })),
);
const ConanWidget = lazy(() =>
  import('./components/ConanWidget').then((m) => ({ default: m.ConanWidget })),
);

const STORAGE_KEYS = {
  student: 'studyverse_student_v1',
  watched: 'studyverse_watched_v1',
  bookmarks: 'studyverse_bookmarks_v1',
  focus: 'studyverse_focus_mins_v1',
};

function syncClientSeoHead(route: RouteState) {
  if (typeof document === 'undefined') return;
  const origin =
    typeof window !== 'undefined' && window.location.hostname.endsWith('vercel.app')
      ? window.location.origin
      : PRODUCTION_SITE_ORIGIN;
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
  setMeta('meta[name="robots"]', 'name', 'robots', seo.robots);
  setMeta('meta[property="og:title"]', 'property', 'og:title', seo.title);
  setMeta('meta[property="og:description"]', 'property', 'og:description', seo.description);
  setMeta('meta[property="og:url"]', 'property', 'og:url', seo.canonicalUrl);
  setMeta('meta[property="og:type"]', 'property', 'og:type', seo.ogType);
  setMeta('meta[name="twitter:title"]', 'name', 'twitter:title', seo.title);
  setMeta('meta[name="twitter:description"]', 'name', 'twitter:description', seo.description);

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

  const [route, setRoute] = useState<RouteState>(() => {
    if (typeof window === 'undefined') return { view: 'home' };
    return parseLocationRoute(window.location.pathname, window.location.hash);
  });
  const [dashboardOpen, setDashboardOpen] = useState(false);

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

  // Initialize privacy-safe GA4 once (no-op unless VITE_GA_MEASUREMENT_ID is set)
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
    (sectionId: 'top' | 'videos' | 'more-features') => {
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

  // Global page scroll progress for bottom hairline (no target ref needed)
  const { scrollYProgress: pageScrollProgress } = useScroll();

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
  const activeSubject =
    route.view === 'subject' || route.view === 'chapter' ? route.subjectId : null;
  const activePageContext = useMemo(() => {
    if (route.view !== 'subject' && route.view !== 'chapter') {
      return { view: 'home' as const };
    }
    const subj = SUBJECTS.find((s) => s.id === route.subjectId);
    if (!subj) return { view: 'home' as const };
    if (route.view === 'subject') {
      return {
        view: 'subject' as const,
        subjectId: subj.id,
        subjectName: subj.shortName,
      };
    }
    const ch = subj.chapters.find((c) => c.id === route.chapterId);
    return {
      view: 'chapter' as const,
      subjectId: subj.id,
      subjectName: subj.shortName,
      chapterId: ch?.id,
      chapterTitle: ch?.title,
      keyTopics: ch?.keyTopics,
    };
  }, [route]);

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
    <MotionConfig reducedMotion="user">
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
              <HomeHeroStage
                activeSubject={activeSubject}
                onSelectSubject={(sid) => navigateTo({ view: 'subject', subjectId: sid })}
                autoRotateEnabled={autoRotateEnabled}
                onToggleAutoRotate={() => setAutoRotateEnabled((v) => !v)}
                blurLensActive={!dashboardOpen && !conanOpen}
              />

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
                                  alt={`CBSE Class 10 ${subj.name} NCERT notes, lectures, and diagrams cover`}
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
                    structured revision notes and board-marking trap rectifications with labelled
                    SVG diagrams, NCERT intext Q&amp;A, and distraction-free educator playlists—all
                    accessible immediately without mandatory sign-in.
                  </p>

                  <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
                    <div className="rounded-2xl border border-white/10 bg-[#05070d] p-4">
                      <h4 className="text-sm font-semibold text-[#f4f1ea]">
                        Typed Notes &amp; Trap Checks
                      </h4>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                        Concise derivations, balanced reactions, and historical timelines highlighting
                        common Class 10 board mistakes rectified straight from NCERT guidelines.
                      </p>
                    </div>
                    <div className="rounded-2xl border border-white/10 bg-[#05070d] p-4">
                      <h4 className="text-sm font-semibold text-[#f4f1ea]">
                        Interactive Blueprint Diagrams
                      </h4>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                        Zoom-free vector schematics with clickable callouts for nephrons, optics,
                        electric circuits, geometry proofs, and Social Science map locations.
                      </p>
                    </div>
                    <div className="rounded-2xl border border-white/10 bg-[#05070d] p-4">
                      <h4 className="text-sm font-semibold text-[#f4f1ea]">
                        Chapter Quizzes &amp; Doubt Aid
                      </h4>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                        Test board readiness with 4-question NCERT competency quizzes via Conan and
                        track watched lectures across every chapter unit.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Reserved Non-Personalized Ad Slot (Disabled by default until AdSense approval) */}
                <AdSlot placement="home-below-subjects" />
              </section>

              {/* More Features Coming Soon */}
              <ComingSoonSection
                bookmarkedModules={bookmarkedModules}
                onToggleBookmark={handleToggleBookmark}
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
                watchedVideos={watchedVideos}
                onBackHome={() => navigateTo({ view: 'home' })}
                onBackToChapters={() =>
                  navigateTo({ view: 'subject', subjectId: route.subjectId })
                }
                onSwitchSubject={(sid) => navigateTo({ view: 'subject', subjectId: sid })}
                onOpenChapter={(cid) =>
                  navigateTo({
                    view: 'chapter',
                    subjectId: route.subjectId,
                    chapterId: cid,
                  })
                }
                onToggleWatched={handleToggleWatched}
                onOpenDashboard={() => setDashboardOpen(true)}
                onOpenChapterQuiz={() => {
                  setConanTab('quiz');
                  setConanOpen(true);
                }}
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
                onNavigateHome={() => navigateTo({ view: 'home' })}
                onNavigateTrustPage={(page) => navigateTo({ view: 'info', page })}
                onNavigateSubject={(subjectId) => navigateTo({ view: 'subject', subjectId })}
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
                    navigateTo({ view: 'home' });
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
                      navigateTo({ view: 'subject', subjectId: subj.id });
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

      {/* Authentic Editorial Footer with About, Contact, Privacy Policy & Terms Links */}
      <SiteFooter
        onNavigateSubject={(subjectId) => navigateTo({ view: 'subject', subjectId })}
        onNavigateTrustPage={(page) => navigateTo({ view: 'info', page })}
        onNavigateSection={handleNavigateSection}
        onOpenDashboard={() => setDashboardOpen(true)}
        onOpenConan={() => {
          setConanTab('chat');
          setConanOpen(true);
        }}
      />

      {/* Student Growth Dashboard & Google Sign-In */}
      {dashboardOpen && (
        <Suspense fallback={null}>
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
        </Suspense>
      )}

      {/* Quizzes & Queries with Conan AI Chatbot Corner + Live Leaderboard */}
      <Suspense fallback={null}>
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
          activePageContext={activePageContext}
        />
      </Suspense>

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
