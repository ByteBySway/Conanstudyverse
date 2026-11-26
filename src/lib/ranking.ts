export interface RankComputation {
  rankScore: number;
  quizXp: number;
  quizAccuracy: number;
  rankTier: string;
  nextTierLabel: string;
  pointsToNextTier: number;
}

export function computeFocusXp(focusMinutes: number): number {
  const safeMins = Math.max(0, Math.floor(focusMinutes));
  return Math.floor(safeMins / 30) * 10;
}

export function computeQuizXp(correctCount: number): number {
  const safeCount = Math.max(0, Math.floor(correctCount));
  return safeCount * 5;
}

export function computeAvgFocusHours(focusMinutes: number, focusSessions: number): number {
  const safeMins = Math.max(0, focusMinutes);
  if (safeMins <= 0) return 0;
  const effectiveSessions = Math.max(1, Math.round(focusSessions));
  return Number((safeMins / 60 / effectiveSessions).toFixed(2));
}

export function computeStudyRank(params: {
  watchMinutes?: number;
  focusMinutes: number;
  focusXp?: number;
  quizXp?: number;
  penaltyXp?: number;
  quizzesCompleted?: number;
  quizTotalCorrect?: number;
  quizTotalQuestions?: number;
}): RankComputation {
  const focusMinutes = Math.max(0, Math.round(params.focusMinutes));
  const focusXp =
    typeof params.focusXp === 'number'
      ? Math.max(0, Math.round(params.focusXp))
      : computeFocusXp(focusMinutes);
  const totalQ = Math.max(0, Math.round(params.quizTotalQuestions ?? 0));
  const totalCorrect = Math.max(0, Math.round(params.quizTotalCorrect ?? 0));
  const quizXp =
    typeof params.quizXp === 'number'
      ? Math.max(0, Math.round(params.quizXp))
      : computeQuizXp(totalCorrect);
  const penaltyXp = Math.max(0, Math.round(params.penaltyXp ?? 0));
  const quizAccuracy =
    totalQ > 0 ? Math.min(100, Math.round((totalCorrect / totalQ) * 100)) : 0;

  // Transparent StudyVerse Formula:
  // Active Focus Time (3 pts/min) + Focus Milestone XP (1 pt/XP) + Test Skill PYQ XP (+5 XP/answer) - Moderation Penalty EXP
  const rankScore = Math.max(0, focusMinutes * 3 + focusXp + quizXp - penaltyXp);

  const tiers: Array<{ min: number; label: string }> = [
    { min: 0, label: 'Cadet Scholar' },
    { min: 150, label: 'Board Contender' },
    { min: 450, label: 'Merit Laureate' },
    { min: 1000, label: 'Board Vanguard' },
    { min: 2000, label: 'Grandmaster X' },
  ];

  let currentIdx = 0;
  for (let i = 0; i < tiers.length; i++) {
    if (rankScore >= tiers[i].min) {
      currentIdx = i;
    }
  }

  const nextTier = tiers[currentIdx + 1];

  return {
    rankScore,
    quizXp,
    quizAccuracy,
    rankTier: tiers[currentIdx].label,
    nextTierLabel: nextTier ? nextTier.label : 'Apex Achieved',
    pointsToNextTier: nextTier ? Math.max(0, nextTier.min - rankScore) : 0,
  };
}
