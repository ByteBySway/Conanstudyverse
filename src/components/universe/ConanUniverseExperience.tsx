import {
  Component,
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Compass,
  Layers,
  Shield,
  Sparkles,
  Swords,
  X,
} from 'lucide-react';
import {
  ARC_CAMERA_PRESETS,
  ARC_FEATURE_IDS,
  CLOUD_PASS_CAM,
  createInitialTimelineState,
  ESTABLISHING_CAM,
  getFeatureIndexForProgress,
  type ArcFeatureId,
  type UniverseTimelineState,
} from '../../data/conanUniverseArc';
import {
  CONAN_MASCOT_EXPRESSION_MAP,
  CONAN_MASCOT_EXPRESSIONS,
  CONAN_UNIVERSE_WALL_MAP,
  CONAN_UNIVERSE_WALLS,
  type ConanMascotExpressionId,
  type ConanUniverseWall,
  type ConanWallId,
} from '../../data/conanUniverseWalls';
import { preloadAllMascotFrames } from '../../lib/mascotCutout';
import { isNativeAndroidApp } from '../../lib/platform';
import type { PublicPageView } from '../../lib/seo';
import { ConanMascotPortrait } from './ConanMascotStage';

gsap.registerPlugin(ScrollTrigger);

const ConanUniverseCanvas3D = lazy(() =>
  import('./ConanUniverseCanvas3D').then((m) => ({
    default: m.ConanUniverseCanvas3D,
  })),
);

const ARC_WALLS = ARC_FEATURE_IDS.map((id) => CONAN_UNIVERSE_WALL_MAP[id]);

export interface ConanUniverseExperienceProps {
  reducedMotion: boolean;
  onOpenChat: () => void;
  onOpenMotion: () => void;
  onNavigatePage: (view: PublicPageView) => void;
}

type ChapterId = 'earth' | 'atmosphere' | 'world';

interface ErrorBoundaryState {
  hasError: boolean;
}

class UniverseCanvasErrorBoundary extends Component<
  { children: ReactNode; onError: () => void },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch() {
    this.props.onError();
  }

  render() {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}

function WallGlyphIcon({
  glyph,
  className = 'h-5 w-5',
}: {
  glyph: ConanUniverseWall['glyph'];
  className?: string;
}) {
  switch (glyph) {
    case 'spark':
      return <Sparkles className={className} />;
    case 'swords':
      return <Swords className={className} />;
    case 'book':
      return <BookOpen className={className} />;
    case 'compass':
      return <Compass className={className} />;
    case 'shield':
      return <Shield className={className} />;
    case 'layers':
      return <Layers className={className} />;
  }
}

function WallIntroPanel({
  wall,
  isExploring,
  onExplore,
  onClose,
  onNavigateSecondary,
  onSelectWall,
}: {
  wall: ConanUniverseWall;
  isExploring: boolean;
  onExplore: (wall: ConanUniverseWall) => void;
  onClose: () => void;
  onNavigateSecondary: (
    route: 'ai-pdf-question-solver' | 'ai-quiz-generator' | 'cbse-ai-tutor',
  ) => void;
  onSelectWall: (id: ConanWallId) => void;
}) {
  const currentIndex = ARC_WALLS.findIndex((w) => w.id === wall.id);
  const safeIdx = currentIndex >= 0 ? currentIndex : 0;
  const prevWall = ARC_WALLS[(safeIdx - 1 + ARC_WALLS.length) % ARC_WALLS.length];
  const nextWall = ARC_WALLS[(safeIdx + 1) % ARC_WALLS.length];

  return (
    <motion.aside
      key={wall.id}
      role="dialog"
      aria-label={`${wall.name} introduction`}
      initial={{ opacity: 0, x: 24, y: 10 }}
      animate={{ opacity: 1, x: 0, y: 0 }}
      exit={{ opacity: 0, x: 20, y: 8 }}
      transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
      className="pointer-events-auto fixed inset-x-3 bottom-3 z-30 max-h-[82dvh] overflow-y-auto border border-white/14 bg-[#08100f]/95 p-5 text-[#f4f7f5] shadow-2xl sm:inset-x-auto sm:right-5 sm:bottom-auto sm:top-1/2 sm:w-[400px] sm:-translate-y-1/2 sm:p-6 lg:right-8 lg:w-[420px]"
    >
      <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
        <div className="flex items-center gap-3">
          <div
            className="flex h-10 w-10 shrink-0 items-center justify-center border border-white/14 bg-[#0e1917]"
            style={{ color: wall.accentHex }}
          >
            <WallGlyphIcon glyph={wall.glyph} className="h-5 w-5" />
          </div>
          <div>
            <p className="font-mono-tabular text-[11px] uppercase tracking-[0.22em] text-slate-400">
              Feature 0{safeIdx + 1} / 0{ARC_WALLS.length}
            </p>
            <h2 className="font-display text-xl font-semibold tracking-[0.06em] text-white">
              {wall.name}
            </h2>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Back to world"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center border border-white/12 bg-white/[0.03] text-slate-300 transition-colors hover:border-white/25 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="h-[2px] w-16" style={{ backgroundColor: wall.accentHex }} />

      <p className="mt-3 text-xs font-medium uppercase tracking-[0.16em] text-slate-300">
        {wall.subtitle}
      </p>
      <p className="mt-2.5 text-sm leading-relaxed text-slate-200/90">{wall.description}</p>

      <ul className="mt-4 space-y-2 border-t border-white/10 pt-4">
        {wall.benefits.map((benefit) => (
          <li
            key={benefit}
            className="flex items-start gap-2.5 text-[13px] leading-snug text-slate-300"
          >
            <span
              aria-hidden="true"
              className="mt-1.5 h-1.5 w-1.5 shrink-0"
              style={{ backgroundColor: wall.accentHex }}
            />
            <span>{benefit}</span>
          </li>
        ))}
      </ul>

      <div className="mt-4 border border-white/10 bg-[#0d1715] px-3.5 py-2.5">
        <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-slate-400">
          {wall.shortLabel} Overview
        </p>
        <p className="mt-1 text-xs leading-relaxed text-slate-200">{wall.mascotReactionLine}</p>
      </div>

      <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
        <button
          type="button"
          disabled={isExploring}
          onClick={() => onExplore(wall)}
          className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 px-4 text-xs font-semibold uppercase tracking-[0.14em] text-white transition-opacity hover:opacity-92 focus:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:opacity-60"
          style={{ backgroundColor: wall.accentHex }}
        >
          <span>{isExploring ? 'Entering...' : wall.ctaLabel}</span>
          <ArrowRight className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 border border-white/18 bg-transparent px-4 text-xs font-medium uppercase tracking-[0.12em] text-slate-200 transition-colors hover:border-white/38 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to World</span>
        </button>
      </div>

      {wall.secondaryLinks && wall.secondaryLinks.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 border-t border-white/10 pt-3">
          {wall.secondaryLinks.map((link) => (
            <button
              key={link.route}
              type="button"
              onClick={() => onNavigateSecondary(link.route)}
              className="text-xs font-medium text-blue-300 underline underline-offset-4 transition-colors hover:text-white"
            >
              {link.label}
            </button>
          ))}
        </div>
      )}

      <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3 text-[11px] uppercase tracking-[0.14em] text-slate-400">
        <button
          type="button"
          onClick={() => onSelectWall(prevWall.id)}
          className="inline-flex items-center gap-1.5 transition-colors hover:text-white"
        >
          <ArrowLeft className="h-3 w-3" />
          <span>{prevWall.shortLabel}</span>
        </button>
        <button
          type="button"
          onClick={() => onSelectWall(nextWall.id)}
          className="inline-flex items-center gap-1.5 transition-colors hover:text-white"
        >
          <span>{nextWall.shortLabel}</span>
          <ArrowRight className="h-3 w-3" />
        </button>
      </div>
    </motion.aside>
  );
}

function UniverseArchitecturalFallback({
  selectedWallId,
  activeExpression,
  exploringWallId,
  onSelectWall,
  onCycleExpression,
  onSelectExpression,
  onExploreWall,
  onOpenChat,
  onOpenMotion,
  onNavigatePage,
}: {
  selectedWallId: ConanWallId | null;
  activeExpression: ConanMascotExpressionId;
  exploringWallId: ConanWallId | null;
  onSelectWall: (id: ConanWallId | null) => void;
  onCycleExpression: () => void;
  onSelectExpression: (idx: number) => void;
  onExploreWall: (wall: ConanUniverseWall) => void;
  onOpenChat: () => void;
  onOpenMotion: () => void;
  onNavigatePage: (view: PublicPageView) => void;
}) {
  const exprMeta = CONAN_MASCOT_EXPRESSION_MAP[activeExpression];
  const selectedWall = selectedWallId ? CONAN_UNIVERSE_WALL_MAP[selectedWallId] : null;

  return (
    <section
      id="top"
      aria-label="CONAN AI Digital Universe"
      className="relative min-h-[100dvh] bg-[#010205] pt-24 pb-16 text-[#f5f7ff]"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_18%,rgba(37,99,235,0.16),transparent_62%),radial-gradient(ellipse_at_80%_75%,rgba(99,102,241,0.10),transparent_58%)]"
      />
      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid items-center gap-10 lg:grid-cols-[1.15fr_0.85fr]">
          <div>
            <p className="font-mono-tabular text-xs uppercase tracking-[0.26em] text-blue-300/85">
              Interactive Study Universe
            </p>
            <h1 className="font-display mt-3 text-4xl font-semibold tracking-tight text-white sm:text-5xl lg:text-6xl">
              CONAN AI
            </h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
              One focused companion for Classes 6–12, live 1v1 academic duels, daily brain drops,
              and visual concept explainers.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onOpenChat}
                className="inline-flex min-h-[46px] items-center gap-2 bg-blue-600 px-6 text-sm font-semibold text-white transition-colors hover:bg-blue-500"
              >
                <span>Try CONAN AI Free</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onOpenMotion}
                className="inline-flex min-h-[46px] items-center gap-2 border border-white/16 bg-[#070c1b] px-5 text-sm font-medium text-slate-200 transition-colors hover:border-white/32 hover:text-white"
              >
                <span>Open Motion Studio</span>
              </button>
            </div>
          </div>

          <div className="flex flex-col items-center">
            <button
              type="button"
              onClick={onCycleExpression}
              className="group relative flex h-64 w-52 items-end justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
              aria-label={`Change mascot expression (currently ${exprMeta.label})`}
            >
              <ConanMascotPortrait expression={activeExpression} className="h-full w-auto" />
            </button>
            <p className="mt-2 text-xs font-medium uppercase tracking-[0.18em] text-slate-300">
              {exprMeta.label}
            </p>
            <p className="mt-0.5 text-xs text-slate-400">{exprMeta.moodLine}</p>
            <div className="mt-3 flex flex-wrap justify-center gap-1.5">
              {CONAN_MASCOT_EXPRESSIONS.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectExpression(idx)}
                  aria-label={`Show ${item.label} expression`}
                  className={`h-2 w-6 transition-colors ${
                    item.id === activeExpression ? 'bg-blue-400' : 'bg-white/16 hover:bg-white/35'
                  }`}
                />
              ))}
            </div>
          </div>
        </div>

        <div id="conan-world" className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {CONAN_UNIVERSE_WALLS.map((wall) => {
            const active = selectedWallId === wall.id;
            return (
              <button
                key={wall.id}
                type="button"
                onClick={() => onSelectWall(active ? null : wall.id)}
                className={`group flex flex-col items-start border p-5 text-left transition-colors ${
                  active
                    ? 'border-white/35 bg-[#0b1328]'
                    : 'border-white/12 bg-[#060a16] hover:border-white/25 hover:bg-[#091024]'
                }`}
              >
                <div className="flex w-full items-center justify-between">
                  <span className="font-mono-tabular text-xs tracking-[0.22em] text-slate-400">
                    {wall.indexLabel}
                  </span>
                  <span style={{ color: wall.accentHex }}>
                    <WallGlyphIcon glyph={wall.glyph} className="h-5 w-5" />
                  </span>
                </div>
                <h2 className="font-display mt-4 text-lg font-semibold tracking-[0.06em] text-white">
                  {wall.name}
                </h2>
                <p className="mt-1 text-xs uppercase tracking-[0.14em] text-slate-400">
                  {wall.subtitle}
                </p>
                <p className="mt-3 text-sm leading-relaxed text-slate-300">{wall.description}</p>
                <div
                  className="mt-4 h-[2px] w-10 transition-all group-hover:w-16"
                  style={{ backgroundColor: wall.accentHex }}
                />
              </button>
            );
          })}
        </div>
      </div>

      <AnimatePresence>
        {selectedWall && (
          <WallIntroPanel
            wall={selectedWall}
            isExploring={exploringWallId === selectedWall.id}
            onExplore={onExploreWall}
            onClose={() => onSelectWall(null)}
            onNavigateSecondary={(route) => onNavigatePage(route)}
            onSelectWall={(id) => onSelectWall(id)}
          />
        )}
      </AnimatePresence>
    </section>
  );
}

export function ConanUniverseExperience({
  reducedMotion,
  onOpenChat,
  onOpenMotion,
  onNavigatePage,
}: ConanUniverseExperienceProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const heroCopyRef = useRef<HTMLDivElement>(null);
  const atmoCopyRef = useRef<HTMLDivElement>(null);
  const timelineStateRef = useRef<UniverseTimelineState>(createInitialTimelineState());
  const scrollTriggerRef = useRef<ScrollTrigger | null>(null);
  const wallButtonElsRef = useRef<Partial<Record<ArcFeatureId, HTMLButtonElement | null>>>({});
  const navTimerRef = useRef<number | null>(null);
  const isNative = isNativeAndroidApp();

  const [webglUnavailable, setWebglUnavailable] = useState(isNative);
  const [chapter, setChapter] = useState<ChapterId>('earth');
  const [tourWallId, setTourWallId] = useState<ArcFeatureId | null>(null);
  const [scrollExpressionId, setScrollExpressionId] = useState<ConanMascotExpressionId>('friendly');
  const [manualExprIndex, setManualExprIndex] = useState<number | null>(null);
  const [selectedWallId, setSelectedWallId] = useState<ConanWallId | null>(null);
  const [hoveredWallId, setHoveredWallId] = useState<ConanWallId | null>(null);
  const [exploringWallId, setExploringWallId] = useState<ConanWallId | null>(null);
  const [dockOpen, setDockOpen] = useState(true);

  useEffect(() => {
    if (!webglUnavailable) return;
    preloadAllMascotFrames('friendly');
  }, [webglUnavailable]);

  useEffect(() => {
    return () => {
      if (navTimerRef.current !== null) {
        window.clearTimeout(navTimerRef.current);
      }
    };
  }, []);

  // =========================================================================
  // SINGLE MASTER GSAP SCROLLTRIGGER TIMELINE (pin: true, scrub: 1, end: "+=4500")
  //   0–20%  : Stage 1 — Continuous Earth-to-Ground Z-axis zoom through clouds
  //   20–36% : Stage 2 — Duel
  //   36–52% : Stage 3 — Study
  //   52–68% : Stage 4 — Play
  //   68–84% : Stage 5 — Arena
  //   84–100%: Stage 6 — Tools
  // Scrolling UP reverses the exact same trajectory seamlessly back to Earth!
  // =========================================================================
  useEffect(() => {
    if (webglUnavailable) return;
    const triggerEl = containerRef.current;
    if (!triggerEl) return;

    const tlState = timelineStateRef.current;

    const ctx = gsap.context(() => {
      const masterTl = gsap.timeline({
        defaults: { ease: 'power2.inOut' },
        scrollTrigger: {
          trigger: triggerEl,
          start: 'top top',
          end: '+=4500',
          pin: true,
          scrub: 1,
          anticipatePin: 1,
          invalidateOnRefresh: true,
          onUpdate: (self) => {
            const p = self.progress;
            tlState.progress = p;

            const featIdx = getFeatureIndexForProgress(p);
            tlState.activeFeatureIndex = featIdx;

            const nextChapter: ChapterId =
              p < 0.08 ? 'earth' : p < 0.2 ? 'atmosphere' : 'world';
            setChapter((prev) => (prev === nextChapter ? prev : nextChapter));

            const nextWall: ArcFeatureId | null =
              featIdx >= 0 ? ARC_FEATURE_IDS[featIdx] : null;
            setTourWallId((prev) => (prev === nextWall ? prev : nextWall));

            const nextExpr: ConanMascotExpressionId = nextWall
              ? CONAN_UNIVERSE_WALL_MAP[nextWall].expression
              : p < 0.1
                ? 'friendly'
                : 'excited';
            setScrollExpressionId((prev) => {
              if (prev !== nextExpr) setManualExprIndex(null);
              return prev === nextExpr ? prev : nextExpr;
            });

            // Direct GPU transforms on crisp hero/cloud caption text (zero scene crossfade!)
            if (heroCopyRef.current) {
              const alpha = Math.max(0, 1 - p / 0.1);
              heroCopyRef.current.style.opacity = alpha.toFixed(3);
              heroCopyRef.current.style.transform = `translate3d(0, ${(-22 * (1 - alpha)).toFixed(1)}px, 0)`;
              heroCopyRef.current.style.visibility = alpha > 0.01 ? 'visible' : 'hidden';
            }
            if (atmoCopyRef.current) {
              const mid =
                p < 0.09
                  ? 0
                  : p < 0.14
                    ? (p - 0.09) / 0.05
                    : p < 0.21
                      ? 1 - (p - 0.14) / 0.07
                      : 0;
              atmoCopyRef.current.style.opacity = mid.toFixed(3);
              atmoCopyRef.current.style.visibility = mid > 0.01 ? 'visible' : 'hidden';
            }
          },
        },
      });

      scrollTriggerRef.current = masterTl.scrollTrigger ?? null;

      // -------------------------------------------------------------------
      // STAGE 1 (timeline 0 → 20): Continuous Earth-to-Ground Z-axis zoom
      // -------------------------------------------------------------------
      masterTl
        .to(
          tlState,
          {
            camX: CLOUD_PASS_CAM.pos.x,
            camY: CLOUD_PASS_CAM.pos.y,
            camZ: CLOUD_PASS_CAM.pos.z,
            lookX: CLOUD_PASS_CAM.look.x,
            lookY: CLOUD_PASS_CAM.look.y,
            lookZ: CLOUD_PASS_CAM.look.z,
            fov: CLOUD_PASS_CAM.fov,
            duration: 11,
            ease: 'power2.in',
          },
          0,
        )
        .to(
          tlState,
          {
            camX: ESTABLISHING_CAM.pos.x,
            camY: ESTABLISHING_CAM.pos.y,
            camZ: ESTABLISHING_CAM.pos.z,
            lookX: ESTABLISHING_CAM.look.x,
            lookY: ESTABLISHING_CAM.look.y,
            lookZ: ESTABLISHING_CAM.look.z,
            fov: ESTABLISHING_CAM.fov,
            duration: 9,
            ease: 'power2.out',
          },
          11,
        );

      // -------------------------------------------------------------------
      // STAGES 2 TO 7 (timeline 20 → 100): Equal segments across all 6 cards
      //   AI → Duel → Study → Play → Arena → Tools
      // -------------------------------------------------------------------
      const segLen = 80 / Math.max(1, ARC_CAMERA_PRESETS.length);
      ARC_CAMERA_PRESETS.forEach((preset, idx) => {
        const segStart = 20 + idx * segLen;
        const moveDur = segLen * 0.625;
        const holdDur = segLen - moveDur;
        // Smooth camera dolly & lookAt transition into this feature card
        // followed by a gentle reading linger so user can inspect & click cleanly.
        masterTl.to(
          tlState,
          {
            camX: preset.pos.x,
            camY: preset.pos.y,
            camZ: preset.pos.z,
            lookX: preset.look.x,
            lookY: preset.look.y,
            lookZ: preset.look.z,
            fov: preset.fov,
            duration: moveDur,
            ease: 'power2.inOut',
          },
          segStart,
        );
        // Hold tween keeps exact total timeline duration = 100 units
        masterTl.to(
          tlState,
          { fov: preset.fov - 0.5, duration: holdDur, ease: 'none' },
          segStart + moveDur,
        );
      });
    }, containerRef);

    return () => {
      scrollTriggerRef.current = null;
      ctx.revert();
    };
  }, [webglUnavailable]);

  const activeExpression: ConanMascotExpressionId = useMemo(() => {
    if (selectedWallId) return CONAN_UNIVERSE_WALL_MAP[selectedWallId].expression;
    if (hoveredWallId) return CONAN_UNIVERSE_WALL_MAP[hoveredWallId].expression;
    if (manualExprIndex !== null) {
      return CONAN_MASCOT_EXPRESSIONS[manualExprIndex % CONAN_MASCOT_EXPRESSIONS.length].id;
    }
    return scrollExpressionId;
  }, [selectedWallId, hoveredWallId, manualExprIndex, scrollExpressionId]);

  const scrollToProgress = useCallback(
    (fraction: number) => {
      const st = scrollTriggerRef.current;
      if (st) {
        const targetY = st.start + (st.end - st.start) * fraction;
        window.scrollTo({
          top: targetY,
          behavior: reducedMotion ? 'auto' : 'smooth',
        });
        return;
      }
      window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
    },
    [reducedMotion],
  );

  const handleSelectWall = useCallback(
    (id: ConanWallId | null) => {
      setExploringWallId(null);
      setSelectedWallId(id);
      if (id && timelineStateRef.current.progress < 0.2) {
        const preset = ARC_CAMERA_PRESETS.find((p) => p.id === id);
        if (preset) {
          scrollToProgress((preset.scrollRange[0] + preset.scrollRange[1]) * 0.5);
        }
      }
    },
    [scrollToProgress],
  );

  const handleCycleExpression = useCallback(() => {
    setManualExprIndex((prev) => {
      const idx = CONAN_MASCOT_EXPRESSIONS.findIndex((e) => e.id === activeExpression);
      const base = prev !== null ? prev : idx >= 0 ? idx : 0;
      return (base + 1) % CONAN_MASCOT_EXPRESSIONS.length;
    });
  }, [activeExpression]);

  const handleExploreWall = useCallback(
    (wall: ConanUniverseWall) => {
      if (exploringWallId) return;
      setExploringWallId(wall.id);

      if (navTimerRef.current !== null) {
        window.clearTimeout(navTimerRef.current);
      }

      const executeNav = () => {
        setExploringWallId(null);
        switch (wall.routeTarget) {
          case 'chat':
            onOpenChat();
            break;
          case 'motion':
            onOpenMotion();
            break;
          case 'duel':
            onNavigatePage('duel');
            break;
          case 'study':
            onNavigatePage('study');
            break;
          case 'daily-drop':
            onNavigatePage('daily-drop');
            break;
        }
      };

      const delayMs = webglUnavailable || reducedMotion ? 80 : 380;
      navTimerRef.current = window.setTimeout(executeNav, delayMs);
    },
    [exploringWallId, onNavigatePage, onOpenChat, onOpenMotion, reducedMotion, webglUnavailable],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'Escape' && selectedWallId) {
        e.preventDefault();
        setSelectedWallId(null);
        return;
      }

      if (chapter !== 'world' && !selectedWallId) return;

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        const cur = selectedWallId
          ? ARC_WALLS.findIndex((w) => w.id === selectedWallId)
          : -1;
        setSelectedWallId(ARC_WALLS[(cur + 1) % ARC_WALLS.length].id);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        const cur = selectedWallId ? ARC_WALLS.findIndex((w) => w.id === selectedWallId) : 0;
        setSelectedWallId(ARC_WALLS[(cur - 1 + ARC_WALLS.length) % ARC_WALLS.length].id);
      } else if (e.key === 'Enter' && selectedWallId) {
        const wall = CONAN_UNIVERSE_WALL_MAP[selectedWallId];
        if (wall && document.activeElement === document.body) {
          e.preventDefault();
          handleExploreWall(wall);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [chapter, handleExploreWall, selectedWallId]);

  const handleWebglFailure = useCallback(() => {
    setWebglUnavailable(true);
  }, []);

  if (webglUnavailable) {
    return (
      <UniverseArchitecturalFallback
        selectedWallId={selectedWallId}
        activeExpression={activeExpression}
        exploringWallId={exploringWallId}
        onSelectWall={setSelectedWallId}
        onCycleExpression={handleCycleExpression}
        onSelectExpression={(idx) => setManualExprIndex(idx)}
        onExploreWall={handleExploreWall}
        onOpenChat={onOpenChat}
        onOpenMotion={onOpenMotion}
        onNavigatePage={onNavigatePage}
      />
    );
  }

  const selectedWall = selectedWallId ? CONAN_UNIVERSE_WALL_MAP[selectedWallId] : null;
  const hoveredWall =
    hoveredWallId && !selectedWallId ? CONAN_UNIVERSE_WALL_MAP[hoveredWallId] : null;
  const activeTourWall =
    !selectedWallId && !hoveredWallId && tourWallId
      ? CONAN_UNIVERSE_WALL_MAP[tourWallId]
      : null;

  return (
    <section
      id="top"
      ref={containerRef}
      aria-label="CONAN AI Interactive 3D Showcase"
      className="relative h-[100dvh] w-full overflow-hidden bg-[#02040a]"
    >
      <div id="conan-world" aria-hidden="true" className="pointer-events-none absolute top-0 left-0 h-px w-px" />

      {/* Unified Continuous 3D Canvas — Zero CSS opacity crossfades, pure Z-axis flight! */}
      <UniverseCanvasErrorBoundary onError={handleWebglFailure}>
        <Suspense
          fallback={
            <div
              aria-hidden="true"
              className="h-full w-full bg-[radial-gradient(circle_at_50%_46%,rgba(56,118,168,0.22),#02040a_62%)]"
            />
          }
        >
          <ConanUniverseCanvas3D
            timelineStateRef={timelineStateRef}
            reducedMotion={reducedMotion}
            selectedWallId={selectedWallId}
            hoveredWallId={hoveredWallId}
            exploringWallId={exploringWallId}
            activeExpression={activeExpression}
            wallButtonElsRef={wallButtonElsRef}
            onHoverWall={setHoveredWallId}
            onSelectWall={handleSelectWall}
            onTapMascot={handleCycleExpression}
            onWebglUnavailable={handleWebglFailure}
          />
        </Suspense>
      </UniverseCanvasErrorBoundary>

      {/* Real clickable feature buttons projected directly onto the 5 semicircular 3D cards */}
      <div
        aria-label="Interactive feature wall buttons"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        {ARC_WALLS.map((wall, idx) => (
          <button
            key={wall.id}
            ref={(el) => {
              wallButtonElsRef.current[wall.id as ArcFeatureId] = el;
            }}
            type="button"
            style={{
              opacity: 0,
              pointerEvents: 'none',
              transform: 'translate3d(-9999px, -9999px, 0)',
              borderLeftColor: wall.accentHex,
            }}
            onMouseEnter={() => setHoveredWallId(wall.id)}
            onMouseLeave={() => setHoveredWallId((cur) => (cur === wall.id ? null : cur))}
            onFocus={() => setHoveredWallId(wall.id)}
            onBlur={() => setHoveredWallId((cur) => (cur === wall.id ? null : cur))}
            onClick={(e) => {
              e.stopPropagation();
              handleExploreWall(wall);
            }}
            className="group absolute top-0 left-0 inline-flex min-h-[34px] items-center gap-2 whitespace-nowrap border border-white/24 border-l-[3px] bg-[#070f0e]/92 px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.13em] text-white shadow-lg transition-colors duration-150 hover:border-white hover:bg-white hover:text-[#08100f] focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <span className="font-mono-tabular text-[10px] opacity-65">0{idx + 1}</span>
            <span>{wall.ctaLabel}</span>
            <ArrowRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
          </button>
        ))}
      </div>

      {/* Stage 1 Hero Framing over 3D Earth in Space */}
      <div
        ref={heroCopyRef}
        className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-end px-4 pb-8 text-center sm:pb-12"
      >
        <p className="font-mono-tabular text-[11px] uppercase tracking-[0.28em] text-slate-200/85 drop-shadow-[0_1px_8px_rgba(0,0,0,0.65)]">
          Interactive Study Universe
        </p>
        <h1 className="font-display mt-1.5 text-3xl font-semibold tracking-[0.06em] text-white drop-shadow-[0_2px_14px_rgba(0,0,0,0.65)] sm:text-5xl">
          CONAN AI
        </h1>
        <div className="pointer-events-auto mt-4 flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={onOpenChat}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#e8ede9] px-6 text-xs font-semibold uppercase tracking-[0.14em] text-[#08100f] transition-colors hover:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <span>Try CONAN AI Free</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
        <p className="mt-4 inline-flex items-center gap-1.5 font-mono-tabular text-[10px] uppercase tracking-[0.26em] text-slate-200/80 drop-shadow-[0_1px_6px_rgba(0,0,0,0.65)]">
          <span>Scroll to descend</span>
          <ChevronDown className="h-3.5 w-3.5" />
        </p>
      </div>

      {/* Cloud corridor caption */}
      <div
        ref={atmoCopyRef}
        style={{ opacity: 0, visibility: 'hidden' }}
        className="pointer-events-none absolute inset-x-0 bottom-14 z-10 flex flex-col items-center px-4 text-center"
      >
        <p className="font-mono-tabular text-[11px] uppercase tracking-[0.28em] text-white/90 drop-shadow-[0_2px_10px_rgba(0,0,0,0.65)]">
          Descending into CONAN Sanctuary
        </p>
      </div>

      {/* Stages 2–6 Sanctuary HUD */}
      <AnimatePresence>
        {chapter === 'world' && (
          <motion.div
            key="world-hud"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="pointer-events-none absolute inset-0 z-20"
          >
            <AnimatePresence mode="wait">
              {!selectedWall && (hoveredWall || activeTourWall) && (
                <motion.div
                  key={(hoveredWall || activeTourWall)!.id}
                  initial={{ opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -8 }}
                  transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                  style={{ borderLeftColor: (hoveredWall || activeTourWall)!.accentHex }}
                  className="pointer-events-none absolute top-20 left-4 max-w-[300px] border border-white/14 border-l-[3px] bg-[#070e10]/78 px-3.5 py-2.5 backdrop-blur-md sm:top-22 sm:left-6 sm:max-w-[320px]"
                >
                  <p className="font-mono-tabular text-[10px] uppercase tracking-[0.22em] text-slate-300/90">
                    {(hoveredWall || activeTourWall)!.indexLabel} · {(hoveredWall || activeTourWall)!.shortLabel}
                  </p>
                  <h2 className="font-display mt-0.5 text-base font-semibold tracking-[0.06em] text-white">
                    {(hoveredWall || activeTourWall)!.name}
                  </h2>
                  <p className="mt-0.5 text-[11px] font-medium text-slate-200/90">
                    {(hoveredWall || activeTourWall)!.subtitle}
                  </p>
                  <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-slate-300/85">
                    {(hoveredWall || activeTourWall)!.mascotReactionLine}
                  </p>
                </motion.div>
              )}
            </AnimatePresence>

            {!selectedWall && (
              <div className="pointer-events-auto absolute inset-x-0 bottom-4 flex flex-col items-center px-3 sm:bottom-5">
                <button
                  type="button"
                  onClick={() => setDockOpen((open) => !open)}
                  aria-expanded={dockOpen}
                  className="mb-1.5 inline-flex items-center gap-1.5 border border-white/14 bg-[#070f0e]/92 px-3 py-1 text-[10px] font-medium uppercase tracking-[0.2em] text-slate-200 transition-colors hover:text-white"
                >
                  <span>{dockOpen ? 'Hide cards' : 'Show cards'}</span>
                  {dockOpen ? (
                    <ChevronDown className="h-3 w-3" />
                  ) : (
                    <ChevronUp className="h-3 w-3" />
                  )}
                </button>

                {dockOpen && (
                  <nav
                    aria-label="CONAN AI showcase stages"
                    className="flex max-w-full items-center overflow-x-auto border border-white/14 bg-[#08100f]/94"
                  >
                    <button
                      type="button"
                      onClick={() => scrollToProgress(0)}
                      className="min-h-[40px] shrink-0 whitespace-nowrap border-r border-white/10 px-3 text-[11px] font-medium uppercase tracking-[0.14em] text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-white sm:px-3.5"
                    >
                      Earth
                    </button>
                    <button
                      type="button"
                      onClick={onOpenChat}
                      className="min-h-[40px] shrink-0 whitespace-nowrap border-r border-white/10 px-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-sky-300 transition-colors hover:bg-white/[0.06] hover:text-white sm:px-3.5"
                    >
                      AI Chat
                    </button>
                    {ARC_WALLS.map((wall, idx) => {
                      const preset = ARC_CAMERA_PRESETS[idx];
                      const isHighlighted =
                        hoveredWallId === wall.id || (!hoveredWallId && tourWallId === wall.id);
                      return (
                        <button
                          key={wall.id}
                          type="button"
                          onMouseEnter={() => setHoveredWallId(wall.id)}
                          onMouseLeave={() =>
                            setHoveredWallId((cur) => (cur === wall.id ? null : cur))
                          }
                          onFocus={() => setHoveredWallId(wall.id)}
                          onBlur={() =>
                            setHoveredWallId((cur) => (cur === wall.id ? null : cur))
                          }
                          onClick={() =>
                            scrollToProgress((preset.scrollRange[0] + preset.scrollRange[1]) * 0.5)
                          }
                          className={`relative min-h-[40px] shrink-0 whitespace-nowrap px-3 text-[11px] font-medium uppercase tracking-[0.12em] transition-colors sm:px-4 ${
                            isHighlighted
                              ? 'bg-white/[0.09] text-white'
                              : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
                          }`}
                        >
                          <span className="font-mono-tabular mr-1.5 text-[10px] text-slate-500">
                            0{idx + 1}
                          </span>
                          {wall.shortLabel}
                          {isHighlighted && (
                            <span
                              aria-hidden="true"
                              className="absolute right-0 bottom-0 left-0 h-[2px]"
                              style={{ backgroundColor: wall.accentHex }}
                            />
                          )}
                        </button>
                      );
                    })}
                  </nav>
                )}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Architectural Intro Panel on Click-to-Inspect */}
      <AnimatePresence>
        {selectedWall && (
          <WallIntroPanel
            wall={selectedWall}
            isExploring={exploringWallId === selectedWall.id}
            onExplore={handleExploreWall}
            onClose={() => setSelectedWallId(null)}
            onNavigateSecondary={(route) => onNavigatePage(route)}
            onSelectWall={(id) => handleSelectWall(id)}
          />
        )}
      </AnimatePresence>

      {/* Quick-fade obsidian veil during camera launch rush */}
      <AnimatePresence>
        {exploringWallId && (
          <motion.div
            key="explore-veil"
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.92 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-none fixed inset-0 z-50 bg-[#010205]"
          />
        )}
      </AnimatePresence>
    </section>
  );
}
