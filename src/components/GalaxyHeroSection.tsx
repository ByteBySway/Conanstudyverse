import { isNativeAndroidApp } from '../lib/platform';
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
      className="relative flex h-full w-full items-center justify-center overflow-hidden bg-[#050506]"
    >
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_24%_28%,rgba(229,217,195,0.09),transparent_52%),radial-gradient(ellipse_at_78%_70%,rgba(212,212,216,0.07),transparent_54%),radial-gradient(circle_at_50%_46%,rgba(244,244,245,0.08),transparent_64%)]" />
      <div className="relative h-56 w-56 rounded-full border border-white/15 bg-[radial-gradient(circle_at_34%_30%,#e4e4e7_0%,#52525b_30%,#18181b_66%,#050506_100%)] shadow-[0_0_80px_rgba(229,217,195,0.16)] sm:h-72 sm:w-72" />
    </div>
  );
}

async function loadGalaxyEarthStage3D(): Promise<{ default: ComponentType<Stage3DProps> }> {
  try {
    const mod = await import('./GalaxyEarthStage3D');
    return { default: mod.GalaxyEarthStage3D };
  } catch {
    await new Promise((resolve) => setTimeout(resolve, 150));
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
  onOpenMotion?: () => void;
  onOpenStory?: () => void;
}

export function GalaxyHeroSection({
  reducedMotion,
  onGoWithConan,
  onOpenMotion,
  onOpenStory,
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
      className="relative h-[125vh] min-h-[680px] w-full bg-[#050506] sm:h-[155vh] sm:min-h-[960px]"
    >
      <div className="sticky top-0 h-[100svh] min-h-[580px] w-full overflow-hidden">
        {/* Centered Full-Screen 3D Galaxy + Realistic Illuminated Earth (lazy-loaded so hero paints immediately) */}
        <div className="absolute inset-0 z-0">
          {isNativeAndroidApp() ? (
            <CosmicEarthFallback />
          ) : (
            <Stage3DErrorBoundary>
              <Suspense fallback={<CosmicEarthFallback />}>
                <GalaxyEarthStage3D
                  scrollMotionValue={scrollYProgress}
                  reducedMotion={reducedMotion}
                />
              </Suspense>
            </Stage3DErrorBoundary>
          )}
        </div>

        {/* Deep obsidian radial vignette framing the Earth and sharpening hero contrast */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 bg-[radial-gradient(circle_at_50%_48%,transparent_24%,rgba(5,5,6,0.56)_72%,rgba(5,5,6,0.95)_100%)]"
        />

        {/* Minimal, Clean Hero Copy & Single Prominent CTA */}
        <div className="pointer-events-none relative z-30 mx-auto flex h-full max-w-7xl flex-col items-center justify-between px-4 pt-24 pb-12 text-center sm:px-6 lg:px-8 lg:pt-28 lg:pb-14">
          <motion.div
            style={reducedMotion ? undefined : { y: heroCopyY, opacity: heroCopyOpacity }}
            className="flex max-w-xl flex-col items-center"
          >
            <h1 className="font-display text-4xl font-semibold tracking-[0.16em] text-white drop-shadow-[0_6px_30px_rgba(3,5,12,0.9)] sm:text-6xl lg:text-7xl">
              CONAN AI
              <span className="sr-only">
                {' '}
                — Free AI Study Assistant &amp; Tutor for Indian Students
              </span>
            </h1>

            <p className="mt-3 max-w-lg text-base font-medium leading-relaxed text-slate-100/95 [text-wrap:balance] drop-shadow-[0_2px_18px_rgba(3,5,12,0.95)] sm:mt-4 sm:text-xl">
              Ask anything. Learn step by step — by typing, speaking, or sharing a photo or PDF.
            </p>
          </motion.div>

          {/* Bottom-Center CTA + Minimal Scroll Prompt */}
          <motion.div
            style={reducedMotion ? undefined : { opacity: heroCopyOpacity }}
            className="pointer-events-auto flex flex-col items-center gap-3.5 self-center"
          >
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={onGoWithConan}
                className="group relative inline-flex min-h-[54px] items-center gap-2.5 overflow-hidden rounded-full border border-white/30 bg-[#fafafa] px-8 py-3.5 text-base font-semibold text-[#09090b] shadow-[0_10px_40px_rgba(255,255,255,0.16)] transition-all duration-150 hover:scale-[1.02] hover:bg-[#e5d9c3] hover:shadow-[0_12px_48px_rgba(229,217,195,0.28)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#e5d9c3] sm:px-9 whitespace-nowrap"
              >
                <span>Try CONAN AI Free</span>
                <ChevronRight
                  className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-1"
                  aria-hidden="true"
                />
              </button>

              {onOpenMotion && (
                <button
                  type="button"
                  onClick={onOpenMotion}
                  className="inline-flex min-h-[54px] items-center gap-2 rounded-full border border-white/20 bg-[#0d0d10]/85 px-6 py-3.5 text-sm font-semibold text-zinc-100 transition-colors hover:border-[#d6c7ae]/60 hover:bg-[#17171b] hover:text-white sm:text-base whitespace-nowrap"
                >
                  <span>Motion</span>
                </button>
              )}
            </div>

            <motion.button
              type="button"
              onClick={onOpenStory}
              style={reducedMotion ? undefined : { opacity: scrollPromptOpacity }}
              className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium text-zinc-300 transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e5d9c3]"
            >
              <span>Scroll to see how it works</span>
              <ArrowDown className="h-3.5 w-3.5 text-[#d6c7ae]" aria-hidden="true" />
            </motion.button>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
