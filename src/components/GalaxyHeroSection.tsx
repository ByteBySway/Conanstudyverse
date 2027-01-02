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
      className="relative flex h-full w-full items-center justify-center overflow-hidden bg-[#03050c]"
    >
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_24%_28%,rgba(99,102,241,0.18),transparent_52%),radial-gradient(ellipse_at_78%_70%,rgba(56,189,248,0.12),transparent_54%),radial-gradient(circle_at_50%_46%,rgba(139,92,246,0.12),transparent_64%)]" />
      <div className="relative h-56 w-56 rounded-full border border-indigo-300/25 bg-[radial-gradient(circle_at_34%_30%,#60a5fa_0%,#2563eb_30%,#0f1b4c_66%,#03050c_100%)] shadow-[0_0_80px_rgba(99,102,241,0.32)] sm:h-72 sm:w-72" />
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
      className="relative h-[125vh] min-h-[680px] w-full bg-[#03050c] sm:h-[155vh] sm:min-h-[960px]"
    >
      <div className="sticky top-0 h-[100svh] min-h-[580px] w-full overflow-hidden">
        {/* Instant 0ms blue cosmic backdrop underneath lazy WebGL Earth for zero-flash quick start */}
        <div className="absolute inset-0 z-0">
          <CosmicEarthFallback />
          {!isNativeAndroidApp() && (
            <div className="absolute inset-0">
              <Stage3DErrorBoundary>
                <Suspense fallback={null}>
                  <GalaxyEarthStage3D
                    scrollMotionValue={scrollYProgress}
                    reducedMotion={reducedMotion}
                  />
                </Suspense>
              </Stage3DErrorBoundary>
            </div>
          )}
        </div>

        {/* Deep space radial vignette framing the Earth and sharpening hero contrast */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 bg-[radial-gradient(circle_at_50%_48%,transparent_24%,rgba(3,5,12,0.56)_72%,rgba(3,5,12,0.95)_100%)]"
        />

        {/* Minimal, Clean Hero Copy & Single Prominent CTA */}
        <div className="pointer-events-none relative z-30 mx-auto flex h-full max-w-7xl flex-col items-center justify-between px-4 pt-24 pb-12 text-center sm:px-6 lg:px-8 lg:pt-28 lg:pb-14">
          <motion.div
            style={reducedMotion ? undefined : { y: heroCopyY, opacity: heroCopyOpacity }}
            className="flex max-w-xl transform-gpu flex-col items-center will-change-[transform,opacity]"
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
            className="pointer-events-auto flex transform-gpu flex-col items-center gap-3.5 self-center will-change-opacity"
          >
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={onGoWithConan}
                className="group relative inline-flex min-h-[54px] items-center gap-2.5 overflow-hidden rounded-full border border-indigo-200/35 bg-[#f5f7ff] px-8 py-3.5 text-base font-semibold text-[#050814] shadow-[0_10px_40px_rgba(99,102,241,0.34)] transition-all duration-150 hover:scale-[1.02] hover:bg-indigo-100 hover:shadow-[0_12px_48px_rgba(129,140,248,0.45)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo-400 sm:px-9 whitespace-nowrap"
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
                  className="inline-flex min-h-[54px] items-center gap-2 rounded-full border border-indigo-300/25 bg-[#0b1020]/85 px-6 py-3.5 text-sm font-semibold text-slate-100 transition-colors hover:border-indigo-400/60 hover:bg-[#141c34] hover:text-white sm:text-base whitespace-nowrap"
                >
                  <span>Motion</span>
                </button>
              )}
            </div>

            <motion.button
              type="button"
              onClick={onOpenStory}
              style={reducedMotion ? undefined : { opacity: scrollPromptOpacity }}
              className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-400"
            >
              <span>Scroll to see how it works</span>
              <ArrowDown className="h-3.5 w-3.5 text-indigo-400" aria-hidden="true" />
            </motion.button>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
