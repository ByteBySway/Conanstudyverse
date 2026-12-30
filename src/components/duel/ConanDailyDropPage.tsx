import { useCallback, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowLeft,
  Brain,
  CheckCircle2,
  Clock,
  Flag,
  Lightbulb,
  Loader2,
  Share2,
  Sparkles,
  Swords,
  XCircle,
} from 'lucide-react';
import { trackEvent } from '../../lib/analytics';
import {
  buildWhatsAppShareUrl,
  fetchDailyDrop,
  submitDailyDropAnswers,
  submitSafetyReport,
} from '../../lib/duelClient';
import type { DailyDropPayload, DailyDropResult } from '../../types/duel';

interface ConanDailyDropPageProps {
  user: User | null;
  displayName: string;
  onBackHome: () => void;
  onOpenDuel: () => void;
  onOpenChat: () => void;
}

export function ConanDailyDropPage({
  user,
  displayName,
  onBackHome,
  onOpenDuel,
  onOpenChat,
}: ConanDailyDropPageProps) {
  const [drop, setDrop] = useState<DailyDropPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [quizChoice, setQuizChoice] = useState<number | null>(null);
  const [teaserChoice, setTeaserChoice] = useState<number | null>(null);
  const [miniDone, setMiniDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<DailyDropResult | null>(null);
  const [unlockedBadges, setUnlockedBadges] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);
  const [reportNotice, setReportNotice] = useState('');

  const loadDrop = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const payload = await fetchDailyDrop(user);
      setDrop(payload);
      if (payload.alreadyCompleted && payload.completedResult) {
        setResult(payload.completedResult);
        setQuizChoice(payload.completedResult.quizSelectedIndex);
        setTeaserChoice(payload.completedResult.teaserSelectedIndex);
        setMiniDone(payload.completedResult.miniActivityDone);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load today’s Daily Drop.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadDrop();
  }, [loadDrop]);

  const handleSubmit = async () => {
    if (!drop || quizChoice === null || teaserChoice === null) return;
    setSubmitting(true);
    setError('');
    try {
      const out = await submitDailyDropAnswers({
        user,
        displayName,
        quizAnswerIndex: quizChoice,
        teaserAnswerIndex: teaserChoice,
        miniActivityDone: miniDone,
      });
      setResult(out.result);
      setUnlockedBadges(out.newlyUnlockedAchievements.map((a) => a.title));
      trackEvent('daily_drop_completed', {
        subject: drop.quiz.subject,
        quiz_correct: out.result.quizCorrect,
        teaser_correct: out.result.teaserCorrect,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit your Daily Drop.');
    } finally {
      setSubmitting(false);
    }
  };

  const shareText = drop && result
    ? `I completed today’s CONAN Daily Drop (${drop.dateKey}) — ${(result.quizCorrect ? 1 : 0) + (result.teaserCorrect ? 1 : 0)}/2 right (+${result.xpEarned} XP)! Try it on conanstudy.co.in/daily-drop`
    : 'Check out today’s CONAN Daily Drop quiz, brain teaser, and science fact on conanstudy.co.in/daily-drop';

  const handleCopyShare = async () => {
    try {
      if (navigator.share) {
        await navigator.share({ title: 'CONAN Daily Drop', text: shareText });
        return;
      }
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleReport = async () => {
    if (!drop) return;
    try {
      const res = await submitSafetyReport({
        user,
        targetType: 'daily_drop',
        targetId: drop.dateKey,
        reason: 'Question accuracy or safety issue',
      });
      setReportNotice(res.message);
    } catch (err) {
      setReportNotice(err instanceof Error ? err.message : 'Could not send report.');
    }
  };

  return (
    <div className="min-h-dvh bg-[#05070e] text-slate-100">
      <header className="border-b border-white/[0.08] bg-[#05070e]">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4 sm:px-6">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex min-h-[44px] items-center gap-2 text-sm font-medium text-slate-300 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Home</span>
          </button>
          <span className="font-display text-sm font-semibold tracking-[0.14em] text-blue-300">
            DAILY DROP
          </span>
          <button
            type="button"
            onClick={onOpenDuel}
            className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-medium text-slate-300 hover:text-white"
          >
            <Swords className="h-4 w-4 text-blue-400" />
            <span>Duel</span>
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.16em] text-blue-400">
              {drop ? `IST Edition · ${drop.dateKey}` : 'Today’s Challenge'}
            </p>
            <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-white sm:text-4xl">
              CONAN Daily Drop
            </h1>
            <p className="mt-2 max-w-xl text-sm text-slate-400">
              One sharp NCERT question, one brain teaser, one memorable fact, and an optional
              two-minute recall sprint. One reward claim per day.
            </p>
          </div>
          {result && (
            <div className="rounded-xl border border-blue-400/30 bg-blue-500/10 px-4 py-2.5 text-right">
              <p className="text-[11px] uppercase tracking-wider text-blue-300">Completed</p>
              <p className="font-mono text-xl font-semibold tabular-nums text-white">
                +{result.xpEarned} XP
              </p>
            </div>
          )}
        </div>

        {loading && (
          <div className="flex min-h-[260px] items-center justify-center rounded-2xl border border-white/[0.08] bg-[#090e1b]">
            <Loader2 className="h-6 w-6 animate-spin text-blue-400" />
          </div>
        )}

        {!loading && error && !drop && (
          <div className="rounded-2xl border border-rose-400/30 bg-rose-500/10 p-6 text-sm text-rose-100">
            <p>{error}</p>
            <button
              type="button"
              onClick={() => void loadDrop()}
              className="mt-4 min-h-[40px] rounded-lg bg-white px-4 text-xs font-semibold text-[#05070e]"
            >
              Retry
            </button>
          </div>
        )}

        {!loading && drop && (
          <div className="space-y-6">
            {/* 1. Daily Quiz */}
            <section className="rounded-2xl border border-white/[0.08] bg-[#090e1b] p-5 sm:p-6">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-blue-400">
                  <Sparkles className="h-4 w-4" />
                  <span className="text-xs font-semibold uppercase tracking-[0.14em]">
                    1 · Daily NCERT Question
                  </span>
                </div>
                <span className="text-xs text-slate-400">
                  {drop.quiz.classLevel} · {drop.quiz.subject}
                </span>
              </div>
              <p className="text-base font-medium leading-relaxed text-white sm:text-lg">
                {drop.quiz.prompt}
              </p>
              <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                {drop.quiz.options.map((opt, idx) => {
                  const selected = quizChoice === idx;
                  const isCorrect = result && idx === result.quizCorrectIndex;
                  const isWrongSelected =
                    result && selected && idx !== result.quizCorrectIndex;
                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={Boolean(result)}
                      onClick={() => setQuizChoice(idx)}
                      className={`flex min-h-[48px] items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left text-sm transition-colors ${
                        isCorrect
                          ? 'border-emerald-400/50 bg-emerald-500/12 text-emerald-100'
                          : isWrongSelected
                            ? 'border-rose-400/50 bg-rose-500/12 text-rose-100'
                            : selected
                              ? 'border-blue-400 bg-blue-500/15 text-white'
                              : 'border-white/[0.09] bg-white/[0.02] text-slate-200 hover:border-white/25 hover:bg-white/[0.05]'
                      }`}
                    >
                      <span>{opt}</span>
                      {isCorrect && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />}
                      {isWrongSelected && <XCircle className="h-4 w-4 shrink-0 text-rose-400" />}
                    </button>
                  );
                })}
              </div>
              {result && (
                <p className="mt-4 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5 text-sm leading-relaxed text-slate-300">
                  {result.quizExplanation}
                </p>
              )}
            </section>

            {/* 2. Brain Teaser */}
            <section className="rounded-2xl border border-white/[0.08] bg-[#090e1b] p-5 sm:p-6">
              <div className="mb-3 flex items-center gap-2 text-blue-400">
                <Brain className="h-4 w-4" />
                <span className="text-xs font-semibold uppercase tracking-[0.14em]">
                  2 · Daily Brain Teaser
                </span>
              </div>
              <p className="text-base font-medium leading-relaxed text-white sm:text-lg">
                {drop.teaser.prompt}
              </p>
              <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                {drop.teaser.options.map((opt, idx) => {
                  const selected = teaserChoice === idx;
                  const isCorrect = result && idx === result.teaserCorrectIndex;
                  const isWrongSelected =
                    result && selected && idx !== result.teaserCorrectIndex;
                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={Boolean(result)}
                      onClick={() => setTeaserChoice(idx)}
                      className={`flex min-h-[48px] items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left text-sm transition-colors ${
                        isCorrect
                          ? 'border-emerald-400/50 bg-emerald-500/12 text-emerald-100'
                          : isWrongSelected
                            ? 'border-rose-400/50 bg-rose-500/12 text-rose-100'
                            : selected
                              ? 'border-blue-400 bg-blue-500/15 text-white'
                              : 'border-white/[0.09] bg-white/[0.02] text-slate-200 hover:border-white/25 hover:bg-white/[0.05]'
                      }`}
                    >
                      <span>{opt}</span>
                      {isCorrect && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />}
                      {isWrongSelected && <XCircle className="h-4 w-4 shrink-0 text-rose-400" />}
                    </button>
                  );
                })}
              </div>
              {result && (
                <p className="mt-4 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5 text-sm leading-relaxed text-slate-300">
                  {result.teaserExplanation}
                </p>
              )}
            </section>

            {/* 3. Fact + 4. Mini Activity */}
            <div className="grid gap-6 md:grid-cols-2">
              <section className="rounded-2xl border border-white/[0.08] bg-[#090e1b] p-5 sm:p-6">
                <div className="mb-3 flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-blue-400">
                    <Lightbulb className="h-4 w-4" />
                    3 · Quick Fact
                  </span>
                  <span className="text-xs text-slate-500">{drop.fact.subject}</span>
                </div>
                <h2 className="font-display text-lg font-semibold text-white">
                  {drop.fact.title}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-300">{drop.fact.body}</p>
              </section>

              <section className="rounded-2xl border border-white/[0.08] bg-[#090e1b] p-5 sm:p-6">
                <div className="mb-3 flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-blue-400">
                    <Clock className="h-4 w-4" />
                    4 · Optional Mini Activity
                  </span>
                  <span className="text-xs text-slate-500">
                    {drop.miniActivity.targetMinutes} min · {drop.miniActivity.subjectTag}
                  </span>
                </div>
                <h2 className="font-display text-lg font-semibold text-white">
                  {drop.miniActivity.title}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-300">
                  {drop.miniActivity.prompt}
                </p>
                <label className="mt-4 flex cursor-pointer items-center gap-2.5 text-sm text-slate-200">
                  <input
                    type="checkbox"
                    disabled={Boolean(result)}
                    checked={miniDone}
                    onChange={(e) => setMiniDone(e.target.checked)}
                    className="h-4 w-4 rounded border-white/25 bg-[#05070e] text-blue-500 focus:ring-blue-500"
                  />
                  <span>I tried this activity (+5 XP)</span>
                </label>
              </section>
            </div>

            {error && (
              <p className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-100">
                {error}
              </p>
            )}

            {unlockedBadges.length > 0 && (
              <div className="rounded-xl border border-blue-400/30 bg-blue-500/10 px-4 py-3 text-sm text-blue-100">
                Achievement unlocked: <strong>{unlockedBadges.join(', ')}</strong>
              </div>
            )}

            {/* Submit / Share bar */}
            <div className="flex flex-col gap-3 rounded-2xl border border-white/[0.08] bg-[#090e1b] p-5 sm:flex-row sm:items-center sm:justify-between">
              {!result ? (
                <>
                  <p className="text-sm text-slate-400">
                    Answer both questions above to reveal explanations and claim today’s XP once.
                  </p>
                  <button
                    type="button"
                    disabled={submitting || quizChoice === null || teaserChoice === null}
                    onClick={() => void handleSubmit()}
                    className="inline-flex min-h-[46px] shrink-0 items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 text-sm font-semibold text-white transition-colors hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                    <span>Check Answers & Claim XP</span>
                  </button>
                </>
              ) : (
                <>
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => void handleCopyShare()}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-500"
                    >
                      <Share2 className="h-4 w-4" />
                      <span>{copied ? 'Copied!' : 'Share Result'}</span>
                    </button>
                    <a
                      href={buildWhatsAppShareUrl(shareText)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/12 bg-white/[0.04] px-4 text-sm font-medium text-slate-100 hover:bg-white/[0.08]"
                    >
                      WhatsApp
                    </a>
                    <button
                      type="button"
                      onClick={onOpenDuel}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-blue-400/35 px-4 text-sm font-medium text-blue-200 hover:bg-blue-500/10"
                    >
                      <Swords className="h-4 w-4" />
                      <span>Challenge a Friend</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenChat}
                    className="min-h-[44px] text-sm font-medium text-slate-300 underline-offset-4 hover:text-white hover:underline"
                  >
                    Ask CONAN AI to explain more
                  </button>
                </>
              )}
            </div>

            <div className="flex items-center justify-between pt-2 text-xs text-slate-500">
              <span>Zero ads or manipulative streaks. Come back whenever you want to practice.</span>
              <button
                type="button"
                onClick={() => void handleReport()}
                className="inline-flex items-center gap-1.5 hover:text-slate-300"
              >
                <Flag className="h-3.5 w-3.5" />
                <span>Report issue</span>
              </button>
            </div>
            {reportNotice && (
              <p className="text-right text-xs text-blue-300">{reportNotice}</p>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
