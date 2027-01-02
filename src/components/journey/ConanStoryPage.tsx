import { useRef } from 'react';
import { motion, useScroll, useTransform } from 'motion/react';
import { ArrowRight, BookOpen, Film, MessageSquare, Sparkles, Swords } from 'lucide-react';
import { useJourneyMotionPrefs } from '../../lib/devicePerf';
import type { PublicPageView } from '../../lib/seo';
import { ConanNavbar } from '../ConanNavbar';
import { CosmicBackdrop } from './CosmicBackdrop';
import { NextChapterButton } from './NextChapterButton';

interface ConanStoryPageProps {
  isSignedIn: boolean;
  onNavigatePage: (view: PublicPageView) => void;
  onNavigateHomeSection: (sectionId: string) => void;
  onOpenChat: () => void;
  onOpenMotion: () => void;
}

const STORY_SCENES = [
  {
    index: '01',
    eyebrow: 'The Starting Point',
    title: 'One small light leaves Earth.',
    body: 'Every study session starts the same way — one line in a notebook or textbook that does not click yet. CONAN AI is built around that single moment, so you stay focused instead of jumping across ten tabs.',
    detail: 'Works in English, Hindi, and Hinglish — calm, simple, and free to start.',
    icon: Sparkles,
  },
  {
    index: '02',
    eyebrow: 'Ask Your Way',
    title: 'A tutor that helps you think first.',
    body: 'Type a question, use your mic, or share a clear photo or PDF. Conan asks what you tried and offers one short hint before walking through the steps — and if you ask for the direct answer, you get it right away.',
    detail: 'Open Chat · Guest trial available without signing up.',
    icon: MessageSquare,
  },
  {
    index: '03',
    eyebrow: 'One Calm Room',
    title: 'Everything for your class, neatly placed.',
    body: 'Study Zone brings your CBSE and NCERT Class 6–12 guides, quiz generator, and core study tools together in one place. Pick your class, revise a chapter, and move on without clutter.',
    detail: 'Study Zone · Rationalised NCERT Class 6–12 syllabus guides.',
    icon: BookOpen,
  },
  {
    index: '04',
    eyebrow: 'Practice & Play',
    title: 'A short daily check — or a round with a friend.',
    body: 'Daily Drop gives you one NCERT question, one brain teaser, and one quick fact each day. When you want friendly practice, Duel lets you share a link so both of you answer the same five questions.',
    detail: 'Daily Drop & Duel · Honest scores, no fake streaks.',
    icon: Swords,
  },
  {
    index: '05',
    eyebrow: 'Watch It Move',
    title: 'Turn hard ideas into short visual stories.',
    body: 'Some topics make more sense when you can watch them happen. Motion turns your prompt into a short 2D animated explanation with voice narration that you can replay whenever you revise.',
    detail: 'Motion · Explainer and storyboard animation studio.',
    icon: Film,
  },
] as const;

export function ConanStoryPage({
  isSignedIn,
  onNavigatePage,
  onNavigateHomeSection,
  onOpenChat,
  onOpenMotion,
}: ConanStoryPageProps) {
  const { liteEffects } = useJourneyMotionPrefs();
  const journeyRef = useRef<HTMLDivElement>(null);

  const { scrollYProgress } = useScroll({
    target: journeyRef,
    offset: ['start 25%', 'end 80%'],
  });

  const threadScaleY = useTransform(scrollYProgress, [0, 1], [0.06, 1]);
  const beaconOpacity = useTransform(scrollYProgress, [0, 0.05, 0.95, 1], [0.85, 1, 1, 0.9]);

  const handleSkipToChat = () => {
    onOpenChat();
  };

  return (
    <div className="relative min-h-dvh w-full overflow-x-clip bg-[#03050c] text-[#f5f7ff]">
      <CosmicBackdrop />

      <ConanNavbar
        activeView="story"
        isSignedIn={isSignedIn}
        onNavigatePage={onNavigatePage}
        onNavigateToSection={onNavigateHomeSection}
        onOpenWorkspace={onOpenChat}
        onOpenMotion={onOpenMotion}
      />

      <main className="relative z-10 pt-20 pb-8 sm:pt-24">
        {/* Intro + Skip control */}
        <section className="mx-auto max-w-4xl px-4 pt-6 pb-10 sm:px-6 sm:pt-10 sm:pb-14">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.22em] text-[#a5b4fc]">
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 rounded-full bg-[#a5b4fc] shadow-[0_0_8px_2px_rgba(129, 140, 248,0.5)]"
              />
              <span>Chapter 01 · What is CONAN AI?</span>
            </div>

            <button
              type="button"
              onClick={handleSkipToChat}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.04] px-4 text-xs font-medium text-slate-200 transition-colors hover:border-white/30 hover:bg-white/[0.08] hover:text-white"
            >
              <span>Skip</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <h1 className="font-display mt-5 max-w-2xl text-3xl font-semibold tracking-[0.04em] text-white [text-wrap:balance] sm:text-5xl lg:text-[54px] lg:leading-[1.08]">
            A quiet place to figure things out, step by step.
          </h1>

          <p className="mt-4 max-w-xl text-sm leading-relaxed text-slate-400 sm:text-base">
            Scroll at your own pace through five short scenes. Everything you see here is built and
            working right inside CONAN AI today.
          </p>
        </section>

        {/* 5 Connected Scenes with a Travelling Thread of Light */}
        <section
          ref={journeyRef}
          aria-label="Five scenes explaining CONAN AI"
          className="relative mx-auto max-w-4xl px-4 sm:px-6"
        >
          {/* Base dim rail */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-4 bottom-4 left-[27px] w-px bg-white/10 sm:left-[35px]"
          />

          {/* Glowing vertical light thread progressing with scroll */}
          <motion.div
            aria-hidden="true"
            style={
              liteEffects
                ? { transformOrigin: 'top', scaleY: 1 }
                : { transformOrigin: 'top', scaleY: threadScaleY, opacity: beaconOpacity }
            }
            className="pointer-events-none absolute top-4 bottom-4 left-[27px] w-px bg-gradient-to-b from-white via-[#818cf8] to-[#71717a] shadow-[0_0_10px_rgba(129, 140, 248,0.45)] will-change-transform sm:left-[35px]"
          />

          <div className="space-y-10 sm:space-y-16">
            {STORY_SCENES.map((scene) => {
              const Icon = scene.icon;
              return (
                <motion.article
                  key={scene.index}
                  initial={liteEffects ? false : { opacity: 0.25, y: 20 }}
                  whileInView={liteEffects ? undefined : { opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                  className="relative grid grid-cols-[24px_1fr] gap-4 sm:grid-cols-[28px_1fr] sm:gap-7"
                >
                  {/* Node marker on the thread */}
                  <div className="relative flex justify-center pt-1.5">
                    <span
                      aria-hidden="true"
                      className="h-3 w-3 rounded-full border border-[#818cf8]/75 bg-[#f5f7ff] shadow-[0_0_12px_3px_rgba(129, 140, 248,0.45)]"
                    />
                  </div>

                  {/* Scene Card */}
                  <div className="min-w-0 rounded-2xl border border-white/[0.09] bg-[#0d1326]/95 p-5 sm:p-8">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.2em] text-[#a5b4fc]">
                        <span>Scene {scene.index}</span>
                        <span aria-hidden="true" className="text-slate-600">
                          ·
                        </span>
                        <span>{scene.eyebrow}</span>
                      </div>
                      <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/12 bg-white/[0.04] text-[#a5b4fc]">
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                    </div>

                    <h2 className="font-display mt-4 text-2xl font-semibold tracking-[0.02em] text-white sm:text-3xl">
                      {scene.title}
                    </h2>

                    <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">
                      {scene.body}
                    </p>

                    <p className="mt-4 font-mono text-xs text-slate-400">
                      {scene.detail}
                    </p>
                  </div>
                </motion.article>
              );
            })}
          </div>
        </section>

        {/* Single Closing Button -> Open Chat */}
        <NextChapterButton
          currentChapterId="story"
          onNavigateNext={() => {
            onOpenChat();
          }}
          className="mt-10 max-w-4xl"
        />
      </main>
    </div>
  );
}
