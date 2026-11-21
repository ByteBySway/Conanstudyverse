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
import { CustomCursor } from './components/CustomCursor';
import { FocusFlashCardSection } from './components/FocusFlashCardSection';
import { HomeHeroStage } from './components/HomeHeroStage';
import { Navbar } from './components/Navbar';
import { SideVerticalBadge } from './components/SideVerticalBadge';
import { SiteFooter } from './components/SiteFooter';
import { SpotlightCard } from './components/SpotlightCard';
import { SUBJECTS } from './data/curriculum';
import { SUBJECT_THUMBNAILS } from './data/subjectMedia';
import { initAnalytics, trackChapterVisit, trackFocusSession, trackPageView } from './lib/analytics';
import {
  ensureUserCloudProfile,
  readCachedCloudProfile,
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
import { computeFocusXp, computeStudyRank } from './lib/ranking';
import type {
  FocusLocalStats,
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
const LeaderboardModal = lazy(() =>
  import('./components/LeaderboardModal').then((m) => ({ default: m.LeaderboardModal })),
);

const STORAGE_KEYS = {
  student: 'studyverse_student_v1',
  watched: 'studyverse_watched_v1',
  focusStats: 'studyverse_focus_stats_v1',
  focusLegacy: 'studyverse_focus_mins_v1',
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

function readInitialFocusStats(): FocusLocalStats {
  const stored = readJsonStorage<FocusLocalStats | null>(STORAGE_KEYS.focusStats, null);
  if (stored && typeof stored.focusMinutes === 'number') {
    const mins = Math.max(0, Math.round(stored.focusMinutes));
    const sessions = Math.max(mins > 0 ? 1 : 0, Math.round(stored.focusSessions || 0));
    return {
      focusMinutes: mins,
      focusSessions: sessions,
      focusXp: computeFocusXp(mins),
    };
  }

  const legacyMins = Math.max(0, Math.round(readJsonStorage<number>(STORAGE_KEYS.focusLegacy, 0)));
  const sessions = legacyMins > 0 ? 1 : 0;
  return {
    focusMinutes: legacyMins,
    focusSessions: sessions,
    focusXp: computeFocusXp(legacyMins),
  };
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
  const [focusStats, setFocusStats] = useState<FocusLocalStats>(readInitialFocusStats);

  // Strictly default Focus Flash Card & Timer to OFF / collapsed on initial load and page reload
  const [focusPanelOpen, setFocusPanelOpen] = useState<boolean>(false);
  const [focusRunning, setFocusRunning] = useState<boolean>(false);

  const [cloudProgress, setCloudProgress] = useState<UserCloudProgress | null>(null);

  const [route, setRoute] = useState<RouteState>(() => {
    if (typeof window === 'undefined') return { view: 'home' };
    return parseLocationRoute(window.location.pathname, window.location.hash);
  });
  const [dashboardOpen, setDashboardOpen] = useState(false);
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);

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

  // Refs for latest local values inside auth listener
  const watchedRef = useRef(watchedVideos);
  watchedRef.current = watchedVideos;
  const watchMinutesRef = useRef(watchMinutes);
  watchMinutesRef.current = watchMinutes;
  const focusStatsRef = useRef(focusStats);
  focusStatsRef.current = focusStats;

  // Firebase Auth listener + Optimistic Local/Cache Hydration + Cloud Reconciliation
  useEffect(() => {
    const unsub = subscribeToAuth((firebaseUser) => {
      if (!firebaseUser) {
        setCloudProgress(null);
        setStudent((prev) => (prev?.uid ? null : prev));
        return;
      }

      const cachedProfile = readCachedCloudProfile(firebaseUser.uid);
      if (cachedProfile) {
        setCloudProgress((prev) => prev ?? cachedProfile);
      }
      setStudent((prev) => ({
        uid: firebaseUser.uid,
        name:
          cachedProfile?.displayName ||
          firebaseUser.displayName ||
          firebaseUser.email?.split('@')[0] ||
          prev?.name ||
          'Class 10 Scholar',
        email: cachedProfile?.email || firebaseUser.email || prev?.email || '',
        photoURL: firebaseUser.photoURL || prev?.photoURL,
        targetStream: cachedProfile?.targetStream || prev?.targetStream || 'Board Exam Mastery',
        joinedAt: prev?.joinedAt || new Date().toISOString(),
      }));

      const localWatchedIds = Object.keys(watchedRef.current);
      const localFocus = focusStatsRef.current;

      void ensureUserCloudProfile(
        firebaseUser,
        localWatchedIds,
        watchMinutesRef.current,
        localFocus.focusMinutes,
        localFocus.focusSessions,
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
        })
        .catch((err) => {
          console.error('Failed to hydrate cloud profile:', err);
        });
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.focusStats, JSON.stringify(focusStats));
      window.localStorage.setItem(STORAGE_KEYS.focusLegacy, JSON.stringify(focusStats.focusMinutes));
    } catch {
      // Ignore storage errors
    }
  }, [focusStats]);

  // Debounced sync of watched videos & focus time to Firestore (2.5s coalescing)
  useEffect(() => {
    if (!cloudProgress?.uid) return;
    const timer = window.setTimeout(() => {
      void syncStudyProgressToCloud({
        uid: cloudProgress.uid,
        displayName: student?.name || cloudProgress.displayName,
        targetStream: student?.targetStream || cloudProgress.targetStream,
        watchedVideoIds: Object.keys(watchedVideos),
        watchMinutes,
        focusMinutes: focusStats.focusMinutes,
        focusSessions: focusStats.focusSessions,
        focusXp: focusStats.focusXp,
      }).catch(() => {
        // Error surfaced cleanly in handleFirestoreError logs
      });
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [
    cloudProgress?.uid,
    cloudProgress?.displayName,
    cloudProgress?.targetStream,
    student?.name,
    student?.targetStream,
    watchedVideos,
    watchMinutes,
    focusStats,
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
    (sectionId: 'top' | 'videos' | 'focus-studio' | 'more-features') => {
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

  // Global page scroll progress for bottom hairline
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

  const handleGoogleSignIn = useCallback(async () => {
    await signInWithGoogle();
  }, []);

  const handleSignOut = useCallback(async () => {
    await signOutFirebase();
    setStudent(null);
    setCloudProgress(null);
  }, []);

  const handleOpenDashboard = useCallback(() => setDashboardOpen(true), []);
  const handleCloseDashboard = useCallback(() => setDashboardOpen(false), []);
  const handleOpenLeaderboard = useCallback(() => setLeaderboardOpen(true), []);
  const handleCloseLeaderboard = useCallback(() => setLeaderboardOpen(false), []);
  const handleToggleAutoRotate = useCallback(() => setAutoRotateEnabled((v) => !v), []);
  const handleResetProgress = useCallback(() => setWatchedVideos({}), []);
  const handleNavigateHome = useCallback(() => navigateTo({ view: 'home' }), [navigateTo]);
  const handleNavigateSubject = useCallback(
    (subjectId: SubjectId) => navigateTo({ view: 'subject', subjectId }),
    [navigateTo],
  );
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

  const watchedCount = Object.keys(watchedVideos).length;

  const rankComputation = useMemo(
    () =>
      computeStudyRank({
        watchMinutes,
        focusMinutes: focusStats.focusMinutes,
        focusXp: focusStats.focusXp,
      }),
    [watchMinutes, focusStats.focusMinutes, focusStats.focusXp],
  );

  return (
    <MotionConfig reducedMotion="user">
      <div id="top" className="min-h-screen bg-[#05070d] text-[#f4f1ea]">
        <CustomCursor />

        <Navbar
          student={student}
          watchedCount={watchedCount}
          focusMinutes={focusStats.focusMinutes}
          focusRunning={focusRunning}
          rankScore={rankComputation.rankScore}
          onOpenFocusSection={handleOpenFocusSection}
          onOpenDashboard={handleOpenDashboard}
          onOpenLeaderboard={handleOpenLeaderboard}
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
                transition={{ duration: 0.25 }}
              >
                {/* Scroll-Scrubbed 3D Backpack & 3 Colored Books Stage */}
                <HomeHeroStage
                  activeSubject={activeSubject}
                  onSelectSubject={handleNavigateSubject}
                  autoRotateEnabled={autoRotateEnabled}
                  onToggleAutoRotate={handleToggleAutoRotate}
                  blurLensActive={!dashboardOpen && !leaderboardOpen}
                />

                {/* 3 Interactive Colored Subject Book Flashcards */}
                <section
                  id="videos"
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
                          Focus Studio &amp; Verified Notes
                        </h4>
                        <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                          Run Regain-style focus timers (+10 XP per 30 min), compare logged-in
                          average focus hours, and open top 3 verified free NCERT notes per chapter.
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Reserved Non-Personalized Ad Slot (Disabled by default until AdSense approval) */}
                  <AdSlot placement="home-below-subjects" />
                </section>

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
                  watchMinutes={watchMinutes}
                  onSignInWithGoogle={handleGoogleSignIn}
                />

                {/* Top 3 Verified Free Notes Portals */}
                <ComingSoonSection />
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
                  onBackHome={handleNavigateHome}
                  onSwitchSubject={handleNavigateSubject}
                  onOpenChapter={handleOpenChapterInSubject}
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
                  onBackHome={handleNavigateHome}
                  onBackToChapters={handleBackToActiveSubject}
                  onSwitchSubject={handleNavigateSubject}
                  onOpenChapter={handleOpenChapterInSubject}
                  onToggleWatched={handleToggleWatched}
                  onOpenDashboard={handleOpenDashboard}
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

        {/* Authentic Editorial Footer with About, Contact, Privacy Policy & Terms Links */}
        <SiteFooter
          onNavigateSubject={handleNavigateSubject}
          onNavigateTrustPage={(page) => navigateTo({ view: 'info', page })}
          onNavigateSection={handleNavigateSection}
          onOpenDashboard={handleOpenDashboard}
          onOpenFocusSection={handleOpenFocusSection}
        />

        {/* Student Growth Dashboard & Google Sign-In */}
        {dashboardOpen && (
          <Suspense fallback={null}>
            <GrowthDashboardModal
              isOpen={dashboardOpen}
              student={student}
              watchedVideos={watchedVideos}
              focusMinutes={focusStats.focusMinutes}
              focusSessions={focusStats.focusSessions}
              focusXp={focusStats.focusXp}
              focusRunning={focusRunning}
              onOpenFocusSection={handleOpenFocusSection}
              onClose={handleCloseDashboard}
              onGoogleSignIn={handleGoogleSignIn}
              onSignOut={handleSignOut}
              onToggleWatched={handleToggleWatched}
              onResetProgress={handleResetProgress}
              onJumpToChapter={handleJumpToChapter}
              onOpenLeaderboard={handleOpenLeaderboard}
            />
          </Suspense>
        )}

        {/* Logged-In Student Focus & Study Leaderboard Modal */}
        {leaderboardOpen && (
          <Suspense fallback={null}>
            <LeaderboardModal
              isOpen={leaderboardOpen}
              onClose={handleCloseLeaderboard}
              uid={cloudProgress?.uid ?? student?.uid ?? null}
              studentName={student?.name || 'Class 10 Scholar'}
              targetStream={student?.targetStream || 'Board Exam Mastery'}
              watchMinutes={watchMinutes}
              focusMinutes={focusStats.focusMinutes}
              focusSessions={focusStats.focusSessions}
              focusXp={focusStats.focusXp}
              onSignInWithGoogle={handleGoogleSignIn}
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
