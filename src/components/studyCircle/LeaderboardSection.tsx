import React, { useEffect, useState } from 'react';
import { Award, Medal, ShieldCheck, Sparkles, Trophy, Users } from 'lucide-react';
import { fetchWeeklyCreatorsApi } from '../../lib/studyCircleEconomyApi';
import {
  CIRCLE_CLASS_WORLDS,
  ECONOMY_PRICING,
  type CircleClassLevel,
  type CircleGroup,
  type CircleProfile,
  type GuildRecord,
  type StudyCircleSection,
  type WeeklyRewardCycle,
} from '../../types/studyCircle';
import { CircleAvatar, ContributorTierBadge } from './CircleBadge';

interface LeaderboardSectionProps {
  activeWorld: CircleClassLevel;
  contributors: CircleProfile[];
  groups: CircleGroup[];
  guilds: GuildRecord[];
  currentUid?: string;
  onOpenUserProfile: (uid: string) => void;
  onNavigateSection: (sec: StudyCircleSection) => void;
}

export const LeaderboardSection: React.FC<LeaderboardSectionProps> = ({
  activeWorld,
  contributors,
  groups,
  guilds,
  currentUid,
  onOpenUserProfile,
  onNavigateSection,
}) => {
  const [tab, setTab] = useState<'weekly_creators' | 'guilds' | 'individuals'>('weekly_creators');
  const [classScope, setClassScope] = useState<CircleClassLevel>(activeWorld);
  const [weeklyCycle, setWeeklyCycle] = useState<WeeklyRewardCycle | null>(null);
  const [loadingCycle, setLoadingCycle] = useState(true);

  useEffect(() => {
    setClassScope(activeWorld);
  }, [activeWorld]);

  useEffect(() => {
    let cancelled = false;
    setLoadingCycle(true);
    void fetchWeeklyCreatorsApi()
      .then((c) => {
        if (!cancelled) setWeeklyCycle(c);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingCycle(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const worldContributors = contributors.filter((c) => c.classLevel === classScope);
  const worldGuilds = guilds
    .filter((g) => g.classLevel === classScope)
    .sort((a, b) => b.weeklyQuizPoints - a.weeklyQuizPoints || b.totalQuizPoints - a.totalQuizPoints);
  const topWeeklyCreators = weeklyCycle?.classes[classScope] || [];

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-lg font-bold tracking-tight text-zinc-900">
              {classScope} Leaderboards
            </h1>
            <p className="text-xs text-zinc-500">
              Weekly Top 10 Creators (₹{ECONOMY_PRICING.weeklyCreatorRewardInr}/creator after Admin review), Competitive Guilds, and EXP Ranks.
            </p>
          </div>

          <div className="flex flex-wrap gap-1 rounded-xl border border-zinc-200 bg-zinc-50 p-1">
            {(
              [
                ['weekly_creators', 'Top 10 Creators', Sparkles],
                ['guilds', 'Guild Ranks', Trophy],
                ['individuals', 'EXP Ranks', Award],
              ] as const
            ).map(([key, label, Icon]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  tab === key ? 'bg-zinc-900 text-white' : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* 4 Class World Selector */}
        <div className="mt-3 flex flex-wrap gap-1.5 border-t border-zinc-100 pt-3">
          {CIRCLE_CLASS_WORLDS.map((cls) => (
            <button
              key={cls}
              type="button"
              onClick={() => setClassScope(cls)}
              className={`rounded-lg border px-3 py-1 text-xs font-semibold transition ${
                classScope === cls
                  ? 'border-violet-700 bg-violet-50 text-violet-800'
                  : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50'
              }`}
            >
              {cls} World
            </button>
          ))}
        </div>
      </div>

      {/* Weekly Top 10 Creator Leaderboard */}
      {tab === 'weekly_creators' && (
        <div className="space-y-3">
          <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 text-xs text-amber-950">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-bold">
                Weighted Creator Scoring Formula ({weeklyCycle?.weekLabel || 'Current Week'})
              </p>
              <span className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-0.5 text-[11px] font-semibold text-amber-900 border border-amber-200">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                Cycle Status: {weeklyCycle?.status || 'open'}
              </span>
            </div>
            <p className="mt-1 text-[11px] text-amber-900/85">
              30% Quality + 25% Originality + 20% Genuine Likes + 15% Helpful Ratings + 10% Accuracy &amp; Moderation. Duplicate/suspicious spam notes are excluded automatically.
            </p>
          </div>

          <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-xs">
            {loadingCycle ? (
              <div className="h-36 animate-pulse bg-zinc-50" />
            ) : topWeeklyCreators.length === 0 ? (
              <div className="p-8 text-center">
                <Sparkles className="mx-auto h-7 w-7 text-zinc-400" />
                <p className="mt-2 text-sm font-semibold text-zinc-800">
                  No ranked creators in {classScope} yet this week.
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  Publish original notes in the {classScope} Notes Marketplace to qualify for Top 10 (₹20 reward)!
                </p>
              </div>
            ) : (
              <div className="divide-y divide-zinc-100">
                {topWeeklyCreators.map((entry) => (
                  <div
                    key={entry.uid}
                    className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 ${
                      currentUid === entry.uid ? 'bg-violet-50/50' : ''
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold tabular-nums ${
                          entry.rank <= 3
                            ? 'bg-amber-400 text-amber-950'
                            : 'bg-zinc-100 text-zinc-700'
                        }`}
                      >
                        #{entry.rank}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-bold text-zinc-900">
                            {entry.displayName}
                          </span>
                          <span className="text-xs text-zinc-500">@{entry.username}</span>
                          {entry.creatorOfTheWeek && (
                            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                              Creator of the Week
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[11px] text-zinc-500">
                          {entry.notesPublishedCount} notes · {entry.genuineLikesCount} likes ·{' '}
                          {entry.helpfulRatingsCount} helpful · Breakdown: Q
                          {entry.breakdown.qualityScore}/30 · O
                          {entry.breakdown.originalityScore}/25 · L
                          {entry.breakdown.genuineLikesScore}/20 · H
                          {entry.breakdown.helpfulRatingsScore}/15 · A
                          {entry.breakdown.accuracyModerationScore}/10
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <p className="text-sm font-bold text-violet-700 tabular-nums">
                        {entry.breakdown.totalWeightedScore} / 100
                      </p>
                      <p className="text-[11px] font-semibold text-emerald-700">
                        ₹{entry.rewardAmountInr} · {entry.rewardStatus}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Guilds Leaderboard */}
      {tab === 'guilds' && (
        <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-xs">
          {worldGuilds.length === 0 && groups.length === 0 ? (
            <div className="p-8 text-center text-xs text-zinc-500">
              No Guilds in {classScope} yet. Create a free Guild to compete in Quiz Battles!
            </div>
          ) : (
            <div className="divide-y divide-zinc-100">
              {worldGuilds.map((g, idx) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => onNavigateSection('groups')}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-zinc-50"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-violet-50 text-xs font-bold text-violet-800 tabular-nums">
                      #{idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-zinc-900">{g.name}</p>
                      <p className="text-xs text-zinc-500">
                        {g.classLevel} · {g.subjectFocus} · {g.members.length}/{g.maxMembers} Members
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-bold text-zinc-900 tabular-nums">
                      {g.weeklyQuizPoints} weekly pts
                    </p>
                    <p className="text-[11px] text-zinc-500">{g.totalQuizPoints} total</p>
                  </div>
                </button>
              ))}
              {groups
                .filter((grp) => grp.classLevel === classScope || grp.classLevel === 'All Classes')
                .map((grp) => (
                  <button
                    key={grp.id}
                    type="button"
                    onClick={() => onNavigateSection('groups')}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-zinc-50"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-zinc-100 text-xs font-bold text-zinc-700">
                        <Users className="h-3.5 w-3.5" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-zinc-900">{grp.name}</p>
                        <p className="text-xs text-zinc-500">
                          {grp.classLevel} · {grp.subject} · {grp.memberCount} Members
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-bold text-zinc-700 tabular-nums">
                      {grp.groupPoints} pts
                    </span>
                  </button>
                ))}
            </div>
          )}
        </div>
      )}

      {/* Community Contributors EXP */}
      {tab === 'individuals' && (
        <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-xs">
          {worldContributors.length === 0 ? (
            <div className="p-8 text-center">
              <Medal className="mx-auto h-7 w-7 text-zinc-400" />
              <p className="mt-2 text-sm font-semibold text-zinc-800">
                No {classScope} contributor rankings recorded yet.
              </p>
              <p className="mt-1 text-xs text-zinc-500">
                Answer a doubt, upload notes, or finish a Quiz Battle to claim #1!
              </p>
            </div>
          ) : (
            <div className="divide-y divide-zinc-100">
              {worldContributors.map((student, idx) => {
                const isSelf = currentUid === student.uid;
                return (
                  <button
                    key={student.uid}
                    type="button"
                    onClick={() => onOpenUserProfile(student.uid)}
                    className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-zinc-50 ${
                      isSelf ? 'bg-violet-50/50' : ''
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold tabular-nums ${
                          idx === 0
                            ? 'bg-amber-400 text-amber-950'
                            : idx === 1
                              ? 'bg-zinc-200 text-zinc-800'
                              : idx === 2
                                ? 'bg-orange-200 text-orange-900'
                                : 'bg-zinc-100 text-zinc-600'
                        }`}
                      >
                        #{idx + 1}
                      </span>
                      <CircleAvatar
                        name={student.displayName}
                        avatarUrl={student.avatarUrl}
                        size="sm"
                        goldenVerified={student.goldenVerified}
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-sm font-bold text-zinc-900">
                            {student.displayName}
                          </span>
                          {isSelf && (
                            <span className="rounded bg-violet-100 px-1.5 py-0.5 text-[10px] font-semibold text-violet-700">
                              You
                            </span>
                          )}
                          <ContributorTierBadge
                            tier={student.contributorTier}
                            goldenVerified={student.goldenVerified}
                          />
                        </div>
                        <p className="text-xs text-zinc-500">
                          {student.classLevel} · {student.questionsSolved} Solved ·{' '}
                          {student.notesUploaded} Notes
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <p className="text-sm font-bold text-zinc-900 tabular-nums">
                        {student.reputationPoints}
                      </p>
                      <p className="text-[10px] font-medium text-zinc-500 uppercase tracking-wide">
                        Pts
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
