import { Component, lazy, Suspense, useRef, type ComponentType, type ReactNode } from 'react';
import { motion, useScroll, useTransform, type MotionValue } from 'motion/react';
import { ArrowDown, ChevronRight } from 'lucide-react';

interface Stage3DProps {
  scrollMotionValue: MotionValue<number>;
  reducedMotion: boolean;
}

function CosmicEarthFallback() {
  return (
    <div
      aria-hidden="true"
      className="relative flex h-full w-full items-center justify-center overflow-hidden bg-[#03050c]"
    >
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_46%,rgba(79,140,255,0.22),rgba(111,98,245,0.12)_35%,transparent_68%)]" />
      <div className="relative h-56 w-56 rounded-full border border-indigo-300/20 bg-[radial-gradient(circle_at_35%_32%,#3b82f6_0%,#0f295c_42%,#040814_82%)] shadow-[0_0_80px_rgba(79,140,255,0.35)] sm:h-72 sm:w-72">
        <div className="absolute -inset-8 rounded-full border border-blue-300/20" />
        <div className="absolute -inset-14 rotate-12 rounded-full border border-violet-300/15" />
      </div>
    </div>
  );
}

async function loadGalaxyEarthStage3D(): Promise<{ default: ComponentType<Stage3DProps> }> {
  try {
    const mod = await import('./GalaxyEarthStage3D');
    return { default: mod.GalaxyEarthStage3D };
  } catch {
    await new Promise((resolve) => setTimeout(resolve, 350));
    try {
      const mod = await import('./GalaxyEarthStage3D');
      return { default: mod.GalaxyEarthStage3D };
    } catch {
      return { default: () => <CosmicEarthFallback /> };
    }
  }
}

const GalaxyEarthStage3D = lazy(loadGalaxyEarthStage3D);

class Stage3DErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return <CosmicEarthFallback />;
    }
    return this.props.children;
  }
}

interface GalaxyHeroSectionProps {
  reducedMotion: boolean;
  onGoWithConan: () => void;
}

export function GalaxyHeroSection({
  reducedMotion,
  onGoWithConan,
}: GalaxyHeroSectionProps) {
  const stageRef = useRef<HTMLDivElement>(null);

  const { scrollYProgress } = useScroll({
    target: stageRef,
    offset: ['start start', 'end end'],
  });

  // Subtle parallax depth & fade as user finishes approaching Earth
  const heroCopyY = useTransform(scrollYProgress, [0, 0.75, 1], [0, -28, -56]);
  const heroCopyOpacity = useTransform(scrollYProgress, [0, 0.72, 1], [1, 0.92, 0.65]);
  const scrollPromptOpacity = useTransform(scrollYProgress, [0, 0.18], [1, 0]);

  return (
    <section
      id="top"
      ref={stageRef}
      aria-label="CONAN AI Cosmic Hero"
      className="relative h-[165vh] min-h-[1040px] w-full bg-[#03050c]"
    >
      <div className="sticky top-0 h-screen min-h-[640px] w-full overflow-hidden">
        {/* Centered Full-Screen 3D Galaxy + Realistic Illuminated Earth (lazy-loaded so hero paints immediately) */}
        <div className="absolute inset-0 z-0">
          <Stage3DErrorBoundary>
            <Suspense fallback={<CosmicEarthFallback />}>
              <GalaxyEarthStage3D
                scrollMotionValue={scrollYProgress}
                reducedMotion={reducedMotion}
              />
            </Suspense>
          </Stage3DErrorBoundary>
        </div>

        {/* Subtle atmospheric radial vignette keeping monochrome contrast crisp */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 bg-[radial-gradient(circle_at_50%_48%,transparent_24%,rgba(3,5,12,0.52)_72%,rgba(3,5,12,0.88)_100%)]"
        />

        {/* Minimal, High-Impact Hero Copy & Single Prominent CTA — always visible on first paint */}
        <div className="pointer-events-none relative z-30 mx-auto flex h-full max-w-7xl flex-col items-center justify-between px-4 pt-24 pb-10 text-center sm:px-6 lg:px-8 lg:pt-28 lg:pb-12">
          <motion.div
            style={reducedMotion ? undefined : { y: heroCopyY, opacity: heroCopyOpacity }}
            className="flex max-w-2xl flex-col items-center"
          >
            <div className="mb-4 inline-flex items-center gap-2.5 rounded-full border border-white/14 bg-[#070c1b]/75 px-4 py-1.5 backdrop-blur-md">
              <span className="h-1.5 w-1.5 rounded-full bg-indigo-300 shadow-[0_0_10px_rgba(165,180,252,0.9)]" />
              <span className="font-mono-tabular text-[11px] font-medium tracking-[0.22em] text-slate-200 uppercase">
                Student Intelligence Universe
              </span>
            </div>

            <h1 className="font-display text-4xl font-semibold tracking-[0.16em] text-white drop-shadow-[0_6px_30px_rgba(3,5,12,0.9)] sm:text-6xl lg:text-7xl">
              CONAN AI
            </h1>

            <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-200/90 drop-shadow-[0_2px_16px_rgba(3,5,12,0.95)] sm:mt-4 sm:text-base">
              An intelligent frontier built for students — turning every textbook, theory, and frontier into clear mastery.
            </p>
          </motion.div>

          {/* Bottom-Center CTA + Scroll Prompt (positioned cleanly without blocking Earth's center) */}
          <motion.div
            style={reducedMotion ? undefined : { opacity: heroCopyOpacity }}
            className="pointer-events-auto flex flex-col items-center gap-4 self-end sm:self-center"
          >
            <button
              type="button"
              onClick={onGoWithConan}
              className="group relative inline-flex min-h-[52px] items-center gap-3 overflow-hidden rounded-full border border-white/30 bg-white px-7 py-3.5 text-xs font-bold tracking-[0.18em] text-[#03050c] uppercase shadow-[0_0_40px_rgba(124,107,242,0.35)] transition-all duration-300 hover:scale-[1.02] hover:bg-[#eef2ff] hover:shadow-[0_0_52px_rgba(147,197,253,0.55)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo-300 sm:px-9 sm:text-sm"
            >
              <span>GO WITH CONAN AI</span>
              <ChevronRight
                className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1"
                aria-hidden="true"
              />
            </button>

            <motion.div
              style={reducedMotion ? undefined : { opacity: scrollPromptOpacity }}
              className="hidden items-center gap-2 text-[11px] font-medium tracking-[0.2em] text-slate-300/80 uppercase sm:inline-flex"
            >
              <span>Scroll to approach Earth &amp; explore</span>
              <ArrowDown className="h-3.5 w-3.5 text-indigo-300" aria-hidden="true" />
            </motion.div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
