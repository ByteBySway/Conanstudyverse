import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  Award,
  BookOpen,
  Brain,
  Clock,
  ShieldCheck,
  Sparkles,
  Swords,
  Trophy,
} from 'lucide-react';
import { fetchMyDuelProfile, fetchPublicGrowthSummary } from '../../lib/duelClient';
import type { PublicGrowthSummary, StudentDuelProfile } from '../../types/duel';
import {
  BentoSpotlightCard,
  CONAN_EASE,
  TactileShimmerButton,
} from './BentoSpotlightCard';
import {
  ExamScoreRingDemo,
  FlashcardDeckDemo,
  LiveTypingPromptDemo,
} from './BentoMicroDemos';
import { StickyStoryShowcase } from './StickyStoryShowcase';

interface ConanHomeDashboardProps {
  user: User | null;
  onOpenChat: (initialPrompt?: string) => void;
  onOpenDuel: (duelId?: string) => void;
  onOpenDailyDrop: () => void;
  onOpenStudyZone: () => void;
  onOpenPrivacy: () => void;
}

const bentoContainerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.12,
      delayChildren: 0.04,
    },
  },
};

const bentoItemVariants = {
  hidden: { opacity: 0, y: 20, scale: 0.985 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      duration: 0.58,
      ease: CONAN_EASE,
    },
  },
};

export function ConanHomeDashboard({
  user,
  onOpenChat,
  onOpenDuel,
  onOpenDailyDrop,
  onOpenStudyZone,
  onOpenPrivacy,
}: ConanHomeDashboardProps) {
  const prefersReduced = useReducedMotion();
  const [promptInput, setPromptInput] = useState('');
  const [summary, setSummary] = useState<PublicGrowthSummary | null>(null);
  const [profile, setProfile] = useState<StudentDuelProfile | null>(null);

  useEffect(() => {
    let active = true;
    const loadStats = () => {
      void fetchPublicGrowthSummary().then((data) => {
        if (active) setSummary(data);
      });
      void fetchMyDuelProfile(user).then((data) => {
        if (active) setProfile(data);
      });
    };

    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof win.requestIdleCallback === 'function') {
      const id = win.requestIdleCallback(loadStats, { timeout: 1200 });
      return () => {
        active = false;
        win.cancelIdleCallback?.(id);
      };
    }
    const timer = window.setTimeout(loadStats, 800);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [user]);

  const launchPrompt = (rawPrompt = '') => {
    const cleaned = rawPrompt.trim();
    if (cleaned && typeof window !== 'undefined') {
      try {
        window.sessionStorage.setItem('conan_pending_prompt', cleaned);
      } catch {
        // ignore storage errors
      }
    }
    onOpenChat(cleaned);
  };

  const handlePromptLaunch = (e: React.FormEvent) => {
    e.preventDefault();
    launchPrompt(promptInput);
  };

  return (
    <div className="overflow-x-clip bg-[#03050c] text-slate-100">
      {/* 1. Sticky Scroll Storytelling Showcase with Parallax Glows & 3D Preview Mockup */}
      <StickyStoryShowcase
        onOpenChat={launchPrompt}
        onOpenStudyZone={onOpenStudyZone}
        onOpenDuel={() => onOpenDuel()}
      />

      {/* 2. Dark-Mode Luxury Monochrome Bento Grid with Live Micro-UI Demos */}
      <section
        id="conan-universe-hub"
        aria-label="CONAN AI Student Universe"
        className="relative overflow-x-clip py-24 sm:py-32"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/10 to-transparent"
        />

        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          {/* Section Heading */}
          <motion.div
            initial={prefersReduced ? false : { opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.55, ease: CONAN_EASE }}
            className="mb-14 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"
          >
            <div>
              <p className="text-xs font-medium tracking-[0.14em] text-[#a5b4fc]">
                Study Workspace · Classes 6–12
              </p>
              <h2 className="font-display mt-3 text-3xl font-semibold tracking-tight text-white [text-wrap:balance] sm:text-5xl">
                Built to feel{' '}
                <span className="bg-gradient-to-r from-[#f5f7ff] via-[#818cf8] to-[#a1a1aa] bg-clip-text text-transparent">
                  effortlessly fast.
                </span>
              </h2>
            </div>
            <p className="max-w-md text-sm leading-relaxed text-slate-400 sm:text-base">
              Ask doubts with live step-by-step previews, flip tactile recall cards, and track real
              exam progress from one calm workspace.
            </p>
          </motion.div>

          {/* Row 1: Primary Interactive Bento Trio (Card 1 spans wider on desktop) */}
          <motion.div
            variants={bentoContainerVariants}
            initial={prefersReduced ? 'visible' : 'hidden'}
            whileInView="visible"
            viewport={{ once: true, amount: 0.12 }}
            className="grid gap-5 lg:grid-cols-12"
          >
            {/* Card 1: Auto-Typing Prompt Bar + Answer Burst */}
            <BentoSpotlightCard
              variants={bentoItemVariants}
              className="p-6 sm:p-7 lg:col-span-6"
            >
              <div>
                <p className="text-xs font-medium tracking-[0.1em] text-[#a5b4fc]">
                  01. CONAN AI Companion
                </p>
                <h3 className="font-display mt-2 text-2xl font-semibold tracking-tight text-white">
                  Ask any doubt in English, Hindi, or Hinglish
                </h3>
              </div>

              <LiveTypingPromptDemo
                promptInput={promptInput}
                onPromptChange={setPromptInput}
                onSubmitPrompt={handlePromptLaunch}
                onLaunchSample={launchPrompt}
              />
            </BentoSpotlightCard>

            {/* Card 2: Interactive 3D Flip-Card Deck */}
            <BentoSpotlightCard
              variants={bentoItemVariants}
              className="p-6 sm:p-7 lg:col-span-3"
            >
              <div>
                <p className="text-xs font-medium tracking-[0.1em] text-[#a5b4fc]">
                  02. Smart Flashcards
                </p>
                <h3 className="font-display mt-2 text-xl font-semibold tracking-tight text-white">
                  Tap to flip &amp; recall
                </h3>
              </div>

              <FlashcardDeckDemo onOpenStudyZone={onOpenStudyZone} />
            </BentoSpotlightCard>

            {/* Card 3: Animated Exam Score Progress Ring */}
            <BentoSpotlightCard
              variants={bentoItemVariants}
              className="p-6 sm:p-7 lg:col-span-3"
            >
              <div>
                <p className="text-xs font-medium tracking-[0.1em] text-[#a5b4fc]">
                  03. Readiness Ring
                </p>
                <h3 className="font-display mt-2 text-xl font-semibold tracking-tight text-white">
                  {user && (profile?.xp ?? 0) > 0 ? 'Your live progress' : 'Exam score preview'}
                </h3>
              </div>

              <ExamScoreRingDemo
                xp={profile?.xp ?? 0}
                unlockedCount={profile?.achievements.length ?? 0}
                totalBadges={profile?.availableAchievements.length ?? 3}
                isSignedIn={Boolean(user)}
                onAction={onOpenDailyDrop}
              />
            </BentoSpotlightCard>
          </motion.div>

          {/* Row 2: CONAN DUEL + Study Tools */}
          <motion.div
            variants={bentoContainerVariants}
            initial={prefersReduced ? 'visible' : 'hidden'}
            whileInView="visible"
            viewport={{ once: true, amount: 0.12 }}
            className="mt-5 grid gap-5 md:grid-cols-2 lg:grid-cols-12"
          >
            {/* CONAN DUEL Anchor Card */}
            <BentoSpotlightCard
              variants={bentoItemVariants}
              className="p-6 sm:p-7 lg:col-span-6"
            >
              <div className="flex flex-1 flex-col justify-between">
                <div>
                  <p className="inline-flex items-center gap-2 text-xs font-medium tracking-[0.1em] text-[#a5b4fc]">
                    <Swords className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>CONAN DUEL · 60-Second Arena</span>
                  </p>
                  <h3 className="font-display mt-2.5 text-2xl font-semibold tracking-tight text-white">
                    Challenge a classmate on identical questions
                  </h3>
                  <p className="mt-2 max-w-lg text-sm leading-relaxed text-slate-400">
                    Pick your class, subject, and difficulty. Share a link on WhatsApp — 5
                    questions, fair server-verified speed scoring up to 600 points.
                  </p>
                </div>

                <div className="mt-6 flex flex-wrap gap-3">
                  <TactileShimmerButton onClick={() => onOpenDuel()}>
                    <Swords className="h-4 w-4" aria-hidden="true" />
                    <span>Create Duel</span>
                  </TactileShimmerButton>
                  <TactileShimmerButton variant="secondary" onClick={() => onOpenDuel()}>
                    <span>Join by Code</span>
                  </TactileShimmerButton>
                </div>
              </div>
            </BentoSpotlightCard>

            {/* Study Zone */}
            <motion.div variants={bentoItemVariants} className="lg:col-span-2">
              <BentoSpotlightCard className="h-full p-6">
                <button
                  type="button"
                  onClick={onOpenStudyZone}
                  className="group flex h-full w-full cursor-pointer flex-col justify-between text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#818cf8]"
                >
                  <div>
                    <BookOpen className="h-5 w-5 text-[#a5b4fc]" aria-hidden="true" />
                    <h3 className="font-display mt-4 text-lg font-semibold tracking-tight text-white">
                      Study Zone
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                      NCERT &amp; CBSE guides for Classes 6–12, curated quizzes, and Motion notes.
                    </p>
                  </div>
                  <span className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#a5b4fc] transition-colors group-hover:text-white">
                    <span>Explore</span>
                    <ArrowRight
                      className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </span>
                </button>
              </BentoSpotlightCard>
            </motion.div>

            {/* Daily Drop */}
            <motion.div variants={bentoItemVariants} className="lg:col-span-2">
              <BentoSpotlightCard className="h-full p-6">
                <button
                  type="button"
                  onClick={onOpenDailyDrop}
                  className="group flex h-full w-full cursor-pointer flex-col justify-between text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#818cf8]"
                >
                  <div>
                    <Sparkles className="h-5 w-5 text-[#a5b4fc]" aria-hidden="true" />
                    <h3 className="font-display mt-4 text-lg font-semibold tracking-tight text-white">
                      Daily Drop
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                      1 quiz, 1 brain teaser, 1 science fact, and a 2-minute recall drill.
                    </p>
                  </div>
                  <span className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#a5b4fc] transition-colors group-hover:text-white">
                    <span>Play today</span>
                    <ArrowRight
                      className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </span>
                </button>
              </BentoSpotlightCard>
            </motion.div>

            {/* Brain Games */}
            <motion.div variants={bentoItemVariants} className="lg:col-span-2">
              <BentoSpotlightCard className="h-full p-6">
                <button
                  type="button"
                  onClick={() => onOpenDuel()}
                  className="group flex h-full w-full cursor-pointer flex-col justify-between text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#818cf8]"
                >
                  <div>
                    <Brain className="h-5 w-5 text-[#a5b4fc]" aria-hidden="true" />
                    <h3 className="font-display mt-4 text-lg font-semibold tracking-tight text-white">
                      Brain Games
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                      Quick-fire Logic &amp; GK duels built to sharpen clarity and speed.
                    </p>
                  </div>
                  <span className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#a5b4fc] transition-colors group-hover:text-white">
                    <span>Start duel</span>
                    <ArrowRight
                      className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </span>
                </button>
              </BentoSpotlightCard>
            </motion.div>
          </motion.div>

          {/* Row 3: Live Community Records · Recent Activity · Achievements & DPDP Controls */}
          <motion.div
            variants={bentoContainerVariants}
            initial={prefersReduced ? 'visible' : 'hidden'}
            whileInView="visible"
            viewport={{ once: true, amount: 0.12 }}
            className="mt-5 grid gap-5 lg:grid-cols-3"
          >
            {/* Community Highlights (real data only) */}
            <BentoSpotlightCard variants={bentoItemVariants} className="p-6">
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 font-display text-base font-semibold tracking-tight text-white">
                  <Trophy className="h-4 w-4 text-[#a5b4fc]" aria-hidden="true" />
                  <span>Community Highlights</span>
                </h3>
                <span className="text-[11px] text-slate-400">Live records</span>
              </div>

              {summary && summary.recentHighlights.length > 0 ? (
                <div className="mt-4 divide-y divide-white/[0.07]">
                  {summary.recentHighlights.slice(0, 3).map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between py-2.5 text-xs first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-white">{item.winnerName}</p>
                        <p className="truncate text-[11px] text-slate-400">
                          {item.classLevel} · {item.subject}
                        </p>
                      </div>
                      <span className="font-mono-tabular ml-2 font-semibold text-[#a5b4fc]">
                        {item.topScore}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-4 text-xs leading-relaxed text-slate-400">
                  No completed duels recorded yet. Create the first challenge and claim the opening
                  spot here.
                </p>
              )}

              {summary && (
                <div className="mt-5 grid grid-cols-2 gap-3 border-t border-white/[0.08] pt-4 text-xs text-slate-400">
                  <div>
                    <span className="font-mono-tabular text-lg font-semibold text-white">
                      {summary.totalDuelsCompleted}
                    </span>
                    <p>Duels finished</p>
                  </div>
                  <div>
                    <span className="font-mono-tabular text-lg font-semibold text-white">
                      {summary.totalDailyDropsCompleted}
                    </span>
                    <p>Daily Drops</p>
                  </div>
                </div>
              )}
            </BentoSpotlightCard>

            {/* Recent Activity */}
            <BentoSpotlightCard variants={bentoItemVariants} className="p-6">
              <h3 className="flex items-center gap-2 font-display text-base font-semibold tracking-tight text-white">
                <Clock className="h-4 w-4 text-[#a5b4fc]" aria-hidden="true" />
                <span>Recent Activity</span>
              </h3>
              {profile && profile.recentActivity.length > 0 ? (
                <div className="mt-4 divide-y divide-white/[0.07]">
                  {profile.recentActivity.slice(0, 3).map((act, idx) => (
                    <div key={`${act.refId}_${idx}`} className="py-2.5 text-xs first:pt-0 last:pb-0">
                      <p className="font-medium text-white">{act.title}</p>
                      <p className="mt-0.5 text-[11px] text-slate-400">{act.summary}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-4 text-xs leading-relaxed text-slate-400">
                  Your completed duels and Daily Drops appear here automatically once you start
                  practicing.
                </p>
              )}
            </BentoSpotlightCard>

            {/* Achievements & Privacy */}
            <BentoSpotlightCard variants={bentoItemVariants} className="p-6">
              <div className="flex flex-1 flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="flex items-center gap-2 font-display text-base font-semibold tracking-tight text-white">
                      <Award className="h-4 w-4 text-[#a5b4fc]" aria-hidden="true" />
                      <span>Achievements &amp; XP</span>
                    </h3>
                    <span className="font-mono-tabular text-xs text-[#a5b4fc]">
                      {profile?.xp ?? 0} XP
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-slate-400">
                    {profile
                      ? `${profile.displayName} · ${profile.achievements.length} of ${profile.availableAchievements.length} badges unlocked`
                      : 'Earn honest XP for real completed duels and daily challenges.'}
                  </p>
                  <div className="mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs text-slate-300">
                    {(profile?.achievements.length
                      ? profile.achievements.slice(0, 3).map((a) => a.title)
                      : ['First Duel', 'First Victory', 'Daily Drop Completed']
                    ).map((label, i) => {
                      const unlocked = profile?.achievements.some((a) => a.title === label);
                      return (
                        <span key={label} className="inline-flex items-center gap-2.5">
                          {i > 0 && (
                            <span aria-hidden="true" className="text-slate-600">
                              ·
                            </span>
                          )}
                          <span className={unlocked ? 'font-medium text-[#a5b4fc]' : 'text-slate-400'}>
                            {label}
                          </span>
                        </span>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onOpenPrivacy}
                  className="mt-6 inline-flex cursor-pointer items-center gap-1.5 self-start text-[11px] text-slate-400 transition-colors hover:text-slate-200"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-[#a5b4fc]" aria-hidden="true" />
                  <span>Student-safe privacy &amp; DPDP Act controls</span>
                </button>
              </div>
            </BentoSpotlightCard>
          </motion.div>
        </div>
      </section>
    </div>
  );
}
