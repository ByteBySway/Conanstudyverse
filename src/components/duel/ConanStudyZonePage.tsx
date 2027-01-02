import { ArrowUpRight, BookOpen, Film, MessageSquare, Sparkles, Swords } from 'lucide-react';
import { CBSE_CLASS_GUIDES } from '../../data/cbseGuides';
import type { PublicPageView } from '../../lib/seo';
import { ConanNavbar } from '../ConanNavbar';
import { CosmicBackdrop } from '../journey/CosmicBackdrop';
import { JourneyChapterHeader } from '../journey/JourneyChapterHeader';
import { useJourneyTransition } from '../journey/JourneyTransition';
import { NextChapterButton } from '../journey/NextChapterButton';

interface ConanStudyZonePageProps {
  isSignedIn?: boolean;
  onBackHome: () => void;
  onNavigatePage: (view: PublicPageView) => void;
  onOpenChat: () => void;
  onOpenDuel: () => void;
  onOpenDailyDrop: () => void;
  onOpenMotion: () => void;
}

export function ConanStudyZonePage({
  isSignedIn = false,
  onNavigatePage,
  onOpenChat,
  onOpenDuel,
  onOpenDailyDrop,
  onOpenMotion,
}: ConanStudyZonePageProps) {
  const { transitionTo } = useJourneyTransition();

  return (
    <div className="relative min-h-dvh w-full overflow-x-clip bg-[#03050c] text-slate-100">
      <CosmicBackdrop />

      <ConanNavbar
        activeView="study"
        isSignedIn={isSignedIn}
        onNavigatePage={onNavigatePage}
        onOpenWorkspace={onOpenChat}
        onOpenMotion={onOpenMotion}
      />

      <main className="relative z-10 pt-16">
        <JourneyChapterHeader
          chapterId="study"
          title="Study Zone"
          rightSlot={
            <span className="font-mono text-xs uppercase tracking-[0.16em] text-[#a5b4fc]">
              Classes 6–12 · NCERT &amp; CBSE
            </span>
          }
        />

        <div className="mx-auto max-w-6xl px-4 pb-6 sm:px-6">
          {/* Core study tools */}
          <div className="mt-2 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <button
              type="button"
              onClick={onOpenChat}
              className="flex cursor-pointer flex-col justify-between rounded-2xl border border-white/[0.09] bg-[#0d1326]/95 p-5 text-left transition-colors hover:border-[#818cf8]/40"
            >
              <MessageSquare className="h-5 w-5 text-[#a5b4fc]" aria-hidden="true" />
              <div className="mt-4">
                <h2 className="font-display text-base font-semibold text-white">Open Chat</h2>
                <p className="mt-1 text-xs text-slate-400">
                  Step-by-step NCERT, Maths &amp; Science help.
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => transitionTo(onOpenDailyDrop)}
              className="flex cursor-pointer flex-col justify-between rounded-2xl border border-white/[0.09] bg-[#0d1326]/95 p-5 text-left transition-colors hover:border-[#818cf8]/40"
            >
              <Sparkles className="h-5 w-5 text-[#a5b4fc]" aria-hidden="true" />
              <div className="mt-4">
                <h2 className="font-display text-base font-semibold text-white">Daily Drop</h2>
                <p className="mt-1 text-xs text-slate-400">
                  Daily quiz, brain teaser, and quick fact.
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => transitionTo(onOpenDuel)}
              className="flex cursor-pointer flex-col justify-between rounded-2xl border border-[#818cf8]/30 bg-[#141310]/95 p-5 text-left transition-colors hover:border-[#818cf8]/60"
            >
              <Swords className="h-5 w-5 text-[#a5b4fc]" aria-hidden="true" />
              <div className="mt-4">
                <h2 className="font-display text-base font-semibold text-white">Duel</h2>
                <p className="mt-1 text-xs text-slate-300">
                  5-question live battles with friends.
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={onOpenMotion}
              className="flex cursor-pointer flex-col justify-between rounded-2xl border border-white/[0.09] bg-[#0d1326]/95 p-5 text-left transition-colors hover:border-[#818cf8]/40"
            >
              <Film className="h-5 w-5 text-[#a5b4fc]" aria-hidden="true" />
              <div className="mt-4">
                <h2 className="font-display text-base font-semibold text-white">Motion</h2>
                <p className="mt-1 text-xs text-slate-400">
                  Turn chapters into 2D animated explainers.
                </p>
              </div>
            </button>
          </div>

          {/* Class 6–12 guides */}
          <section className="mt-10 sm:mt-12">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-xl font-semibold tracking-[0.02em] text-white">
                Class-Wise CBSE &amp; NCERT Guides
              </h2>
              <button
                type="button"
                onClick={() => transitionTo(() => onNavigatePage('ai-quiz-generator'))}
                className="inline-flex min-h-[40px] cursor-pointer items-center gap-1 rounded-full border border-white/[0.12] bg-white/[0.04] px-3.5 text-xs font-medium text-[#a5b4fc] transition-colors hover:border-white/25 hover:text-white"
              >
                <span>AI Quiz Generator</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {CBSE_CLASS_GUIDES.map((guide) => (
                <button
                  key={guide.slug}
                  type="button"
                  onClick={() => transitionTo(() => onNavigatePage(guide.slug))}
                  className="group cursor-pointer rounded-2xl border border-white/[0.09] bg-[#0d1326]/95 p-5 text-left transition-colors hover:border-[#818cf8]/40"
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-2 font-display text-base font-semibold text-white">
                      <BookOpen className="h-4 w-4 text-[#a5b4fc]" aria-hidden="true" />
                      Class {guide.classNumber}
                    </span>
                    <ArrowUpRight
                      className="h-4 w-4 text-slate-500 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#a5b4fc]"
                      aria-hidden="true"
                    />
                  </div>
                  <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-400">
                    {guide.seoDescription}
                  </p>
                </button>
              ))}
            </div>
          </section>
        </div>

        <NextChapterButton
          currentChapterId="study"
          onNavigateNext={() => transitionTo(onOpenDailyDrop)}
        />
      </main>
    </div>
  );
}
