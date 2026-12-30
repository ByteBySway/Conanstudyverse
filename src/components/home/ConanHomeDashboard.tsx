import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowRight,
  Award,
  BookOpen,
  Brain,
  Clock,
  MessageSquare,
  ShieldCheck,
  Sparkles,
  Swords,
  Trophy,
} from 'lucide-react';
import { fetchMyDuelProfile, fetchPublicGrowthSummary } from '../../lib/duelClient';
import type { PublicGrowthSummary, StudentDuelProfile } from '../../types/duel';

interface ConanHomeDashboardProps {
  user: User | null;
  onOpenChat: (initialPrompt?: string) => void;
  onOpenDuel: (duelId?: string) => void;
  onOpenDailyDrop: () => void;
  onOpenStudyZone: () => void;
  onOpenPrivacy: () => void;
}

export function ConanHomeDashboard({
  user,
  onOpenChat,
  onOpenDuel,
  onOpenDailyDrop,
  onOpenStudyZone,
  onOpenPrivacy,
}: ConanHomeDashboardProps) {
  const [promptInput, setPromptInput] = useState('');
  const [summary, setSummary] = useState<PublicGrowthSummary | null>(null);
  const [profile, setProfile] = useState<StudentDuelProfile | null>(null);

  useEffect(() => {
    let active = true;
    void fetchPublicGrowthSummary().then((data) => {
      if (active) setSummary(data);
    });
    void fetchMyDuelProfile(user).then((data) => {
      if (active) setProfile(data);
    });
    return () => {
      active = false;
    };
  }, [user]);

  const handlePromptLaunch = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = promptInput.trim();
    if (cleaned && typeof window !== 'undefined') {
      try {
        window.sessionStorage.setItem('conan_pending_prompt', cleaned);
      } catch {
        // ignore
      }
    }
    onOpenChat(cleaned);
  };

  return (
    <section
      id="conan-universe-hub"
      aria-label="CONAN AI Student Universe"
      className="bg-gradient-to-b from-[#05070e] via-[#05070e] to-[#04060c] py-16 text-slate-100 sm:py-20"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Section Heading */}
        <div className="mb-10 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.18em] text-blue-400">
              Growth Edition 2.0 · Classes 6–12
            </p>
            <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight text-white sm:text-4xl">
              Your Study Universe
            </h2>
          </div>
          <p className="max-w-md text-sm text-slate-400">
            Learn with CONAN AI, challenge classmates in live 5-question duels, and sharpen recall
            with each Daily Drop.
          </p>
        </div>

        {/* Row 1: Primary Anchors (CONAN AI Chat Entry + CONAN DUEL Feature Card) */}
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
          {/* 1. CONAN AI Conversation Entry */}
          <div className="flex flex-col justify-between rounded-2xl border border-white/[0.09] bg-[#090e1b] p-6 sm:p-7">
            <div>
              <div className="flex items-center gap-2 text-blue-400">
                <MessageSquare className="h-4 w-4" />
                <span className="text-xs font-semibold uppercase tracking-[0.14em]">
                  CONAN AI Companion
                </span>
              </div>
              <h3 className="mt-3 font-display text-2xl font-semibold text-white">
                Ask any doubt in English, Hindi, or Hinglish
              </h3>
              <p className="mt-2 text-sm text-slate-400">
                Solve Maths &amp; Science numericals, unpack NCERT chapters, upload photos, or
                debug code — built for Classes 6–12.
              </p>
            </div>

            <form onSubmit={handlePromptLaunch} className="mt-6 flex flex-col gap-2.5 sm:flex-row">
              <input
                type="text"
                value={promptInput}
                onChange={(e) => setPromptInput(e.target.value)}
                placeholder="Ask about Ohm’s law, quadratic roots, or photosynthesis…"
                className="conan-dark-input min-h-[48px] flex-1 rounded-xl border border-white/12 bg-[#05070e] px-4 text-sm text-white outline-none focus:border-blue-400"
              />
              <button
                type="submit"
                className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 text-sm font-semibold text-white transition-colors hover:bg-blue-500"
              >
                <span>Ask CONAN</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          </div>

          {/* 2. CONAN DUEL Feature Card */}
          <div className="flex flex-col justify-between rounded-2xl border border-blue-400/35 bg-[#0a1328] p-6 sm:p-7">
            <div>
              <div className="flex items-center gap-2 text-blue-300">
                <Swords className="h-4 w-4" />
                <span className="text-xs font-semibold uppercase tracking-[0.14em]">
                  CONAN DUEL · Viral Arena
                </span>
              </div>
              <h3 className="mt-3 font-display text-2xl font-semibold text-white">
                Challenge a friend in 60 seconds
              </h3>
              <p className="mt-2 text-sm text-slate-300">
                Pick your class, subject, and difficulty. Share a link on WhatsApp — same 5
                questions, fair server speed scoring up to 600 points.
              </p>
            </div>

            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onOpenDuel()}
                className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-white px-5 text-sm font-semibold text-[#05070e] transition-colors hover:bg-blue-100"
              >
                <Swords className="h-4 w-4" />
                <span>Create Duel</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenDuel()}
                className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-blue-300/35 px-4 text-sm font-medium text-blue-100 transition-colors hover:bg-blue-500/15"
              >
                Join by Code
              </button>
            </div>
          </div>
        </div>

        {/* Row 2: Study Zone · Daily Drop · Brain Games */}
        <div className="mt-5 grid gap-5 md:grid-cols-3">
          {/* 3. Study Zone */}
          <button
            type="button"
            onClick={onOpenStudyZone}
            className="group flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#090e1b] p-6 text-left transition-colors hover:border-blue-400/40"
          >
            <div>
              <BookOpen className="h-5 w-5 text-blue-400" />
              <h3 className="mt-4 font-display text-lg font-semibold text-white">Study Zone</h3>
              <p className="mt-1.5 text-sm text-slate-400">
                NCERT &amp; CBSE guides for Classes 6–12, curated quizzes, and CONAN Motion notes.
              </p>
            </div>
            <span className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-blue-300 group-hover:text-blue-200">
              <span>Explore guides</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </button>

          {/* 4. Daily Drop */}
          <button
            type="button"
            onClick={onOpenDailyDrop}
            className="group flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#090e1b] p-6 text-left transition-colors hover:border-blue-400/40"
          >
            <div>
              <Sparkles className="h-5 w-5 text-blue-400" />
              <h3 className="mt-4 font-display text-lg font-semibold text-white">Daily Drop</h3>
              <p className="mt-1.5 text-sm text-slate-400">
                1 daily quiz, 1 brain teaser, 1 science fact, and a 2-minute recall activity.
              </p>
            </div>
            <span className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-blue-300 group-hover:text-blue-200">
              <span>Play today’s drop</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </button>

          {/* 5. Brain Games */}
          <button
            type="button"
            onClick={() => onOpenDuel()}
            className="group flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#090e1b] p-6 text-left transition-colors hover:border-blue-400/40"
          >
            <div>
              <Brain className="h-5 w-5 text-blue-400" />
              <h3 className="mt-4 font-display text-lg font-semibold text-white">Brain Games</h3>
              <p className="mt-1.5 text-sm text-slate-400">
                Quick-fire Logic &amp; General Knowledge duels designed to test clarity and speed.
              </p>
            </div>
            <span className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-blue-300 group-hover:text-blue-200">
              <span>Start a logic duel</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </button>
        </div>

        {/* Row 3: Community Highlights (real data only) · Recent Activity · Profile & Achievements */}
        <div className="mt-5 grid gap-5 lg:grid-cols-3">
          {/* 6. Community Highlights */}
          <div className="rounded-2xl border border-white/[0.08] bg-[#090e1b] p-6">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 font-display text-base font-semibold text-white">
                <Trophy className="h-4 w-4 text-blue-400" />
                Community Highlights
              </h3>
              <span className="text-[11px] text-slate-500">Live records</span>
            </div>

            {summary && summary.recentHighlights.length > 0 ? (
              <div className="mt-4 space-y-2.5">
                {summary.recentHighlights.slice(0, 3).map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-[#05070e] px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-white">{item.winnerName}</p>
                      <p className="truncate text-[11px] text-slate-400">
                        {item.classLevel} · {item.subject}
                      </p>
                    </div>
                    <span className="ml-2 font-mono font-semibold tabular-nums text-blue-300">
                      {item.topScore}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="mt-4 rounded-xl border border-white/[0.06] bg-[#05070e] p-4 text-xs leading-relaxed text-slate-400">
                No completed duels recorded yet. Create the first challenge and claim the opening
                spot here.
              </div>
            )}

            {summary && (
              <div className="mt-4 grid grid-cols-2 gap-3 border-t border-white/[0.07] pt-3 text-xs text-slate-400">
                <div>
                  <span className="font-mono text-base font-semibold tabular-nums text-white">
                    {summary.totalDuelsCompleted}
                  </span>
                  <p>Duels finished</p>
                </div>
                <div>
                  <span className="font-mono text-base font-semibold tabular-nums text-white">
                    {summary.totalDailyDropsCompleted}
                  </span>
                  <p>Daily Drops</p>
                </div>
              </div>
            )}
          </div>

          {/* 7. Recent Learning Activities */}
          <div className="rounded-2xl border border-white/[0.08] bg-[#090e1b] p-6">
            <h3 className="flex items-center gap-2 font-display text-base font-semibold text-white">
              <Clock className="h-4 w-4 text-blue-400" />
              Recent Activity
            </h3>
            {profile && profile.recentActivity.length > 0 ? (
              <div className="mt-4 space-y-2.5">
                {profile.recentActivity.slice(0, 3).map((act, idx) => (
                  <div
                    key={`${act.refId}_${idx}`}
                    className="rounded-xl border border-white/[0.06] bg-[#05070e] px-3.5 py-2.5 text-xs"
                  >
                    <p className="font-medium text-white">{act.title}</p>
                    <p className="mt-0.5 text-[11px] text-slate-400">{act.summary}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-4 rounded-xl border border-white/[0.06] bg-[#05070e] p-4 text-xs leading-relaxed text-slate-400">
                Your completed duels and Daily Drops appear here automatically once you start
                practicing.
              </p>
            )}
          </div>

          {/* 8. Student Profile & Achievements */}
          <div className="flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#090e1b] p-6">
            <div>
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 font-display text-base font-semibold text-white">
                  <Award className="h-4 w-4 text-blue-400" />
                  Achievements &amp; XP
                </h3>
                <span className="font-mono text-xs tabular-nums text-blue-300">
                  {profile?.xp ?? 0} XP
                </span>
              </div>
              <p className="mt-2 text-xs text-slate-400">
                {profile
                  ? `${profile.displayName} · ${profile.achievements.length} of ${profile.availableAchievements.length} badges unlocked`
                  : 'Earn honest XP for real completed duels and daily challenges.'}
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                {(profile?.achievements.length
                  ? profile.achievements.slice(0, 3).map((a) => a.title)
                  : ['First Duel', 'First Victory', 'Daily Drop Completed']
                ).map((label) => (
                  <span
                    key={label}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] ${
                      profile?.achievements.some((a) => a.title === label)
                        ? 'border-blue-400/40 bg-blue-500/15 text-blue-100'
                        : 'border-white/[0.08] bg-[#05070e] text-slate-400'
                    }`}
                  >
                    {label}
                  </span>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenPrivacy}
              className="mt-5 inline-flex items-center gap-1.5 text-[11px] text-slate-400 hover:text-slate-200"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-blue-400" />
              <span>Student-safe privacy &amp; DPDP Act controls</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
