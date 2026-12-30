import { ArrowLeft, ArrowUpRight, BookOpen, Film, MessageSquare, Sparkles, Swords } from 'lucide-react';
import { CBSE_CLASS_GUIDES } from '../../data/cbseGuides';
import type { PublicPageView } from '../../lib/seo';

interface ConanStudyZonePageProps {
  onBackHome: () => void;
  onNavigatePage: (view: PublicPageView) => void;
  onOpenChat: () => void;
  onOpenDuel: () => void;
  onOpenDailyDrop: () => void;
  onOpenMotion: () => void;
}

export function ConanStudyZonePage({
  onBackHome,
  onNavigatePage,
  onOpenChat,
  onOpenDuel,
  onOpenDailyDrop,
  onOpenMotion,
}: ConanStudyZonePageProps) {
  return (
    <div className="min-h-dvh bg-[#05070e] text-slate-100">
      <header className="border-b border-white/[0.08] bg-[#05070e]">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex min-h-[44px] items-center gap-2 text-sm font-medium text-slate-300 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Home</span>
          </button>
          <span className="font-display text-sm font-semibold tracking-[0.14em] text-blue-300">
            STUDY ZONE
          </span>
          <button
            type="button"
            onClick={onOpenChat}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 text-xs font-semibold text-white hover:bg-blue-500"
          >
            <span>Open AI Chat</span>
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="max-w-2xl">
          <p className="font-mono text-xs uppercase tracking-[0.16em] text-blue-400">
            Classes 6–12 · NCERT &amp; CBSE
          </p>
          <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-white sm:text-4xl">
            Study Zone
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-slate-400">
            Pick your class guide, practice concepts in a quick Daily Drop, battle a friend in
            CONAN DUEL, or ask CONAN AI to walk through any chapter step by step.
          </p>
        </div>

        {/* Core study tools */}
        <div className="mt-8 grid gap-4 md:grid-cols-4">
          <button
            type="button"
            onClick={onOpenChat}
            className="flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#090e1b] p-5 text-left transition-colors hover:border-blue-400/40"
          >
            <MessageSquare className="h-5 w-5 text-blue-400" />
            <div className="mt-4">
              <h2 className="font-display text-base font-semibold text-white">AI Doubt Chat</h2>
              <p className="mt-1 text-xs text-slate-400">Step-by-step NCERT, Maths &amp; Science help.</p>
            </div>
          </button>

          <button
            type="button"
            onClick={onOpenDuel}
            className="flex flex-col justify-between rounded-2xl border border-blue-500/25 bg-[#0b1327] p-5 text-left transition-colors hover:border-blue-400/60"
          >
            <Swords className="h-5 w-5 text-blue-400" />
            <div className="mt-4">
              <h2 className="font-display text-base font-semibold text-white">CONAN DUEL</h2>
              <p className="mt-1 text-xs text-slate-300">5-question live battles with friends.</p>
            </div>
          </button>

          <button
            type="button"
            onClick={onOpenDailyDrop}
            className="flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#090e1b] p-5 text-left transition-colors hover:border-blue-400/40"
          >
            <Sparkles className="h-5 w-5 text-blue-400" />
            <div className="mt-4">
              <h2 className="font-display text-base font-semibold text-white">Daily Drop</h2>
              <p className="mt-1 text-xs text-slate-400">Daily quiz, brain teaser, and quick fact.</p>
            </div>
          </button>

          <button
            type="button"
            onClick={onOpenMotion}
            className="flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#090e1b] p-5 text-left transition-colors hover:border-blue-400/40"
          >
            <Film className="h-5 w-5 text-blue-400" />
            <div className="mt-4">
              <h2 className="font-display text-base font-semibold text-white">CONAN Motion</h2>
              <p className="mt-1 text-xs text-slate-400">Turn chapters into 2D animated explainers.</p>
            </div>
          </button>
        </div>

        {/* Class 6–12 guides */}
        <section className="mt-12">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-xl font-semibold text-white">
              Class-Wise CBSE &amp; NCERT Guides
            </h2>
            <button
              type="button"
              onClick={() => onNavigatePage('ai-quiz-generator')}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-300 hover:text-blue-200"
            >
              <span>AI Quiz Generator</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {CBSE_CLASS_GUIDES.map((guide) => (
              <button
                key={guide.slug}
                type="button"
                onClick={() => onNavigatePage(guide.slug)}
                className="group rounded-2xl border border-white/[0.08] bg-[#090e1b] p-5 text-left transition-colors hover:border-blue-400/40"
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 font-display text-base font-semibold text-white">
                    <BookOpen className="h-4 w-4 text-blue-400" />
                    Class {guide.classNumber}
                  </span>
                  <ArrowUpRight className="h-4 w-4 text-slate-500 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-blue-300" />
                </div>
                <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-400">
                  {guide.seoDescription}
                </p>
              </button>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
