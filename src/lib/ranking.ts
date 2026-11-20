export interface RankComputation {
  rankScore: number;
  quizAccuracy: number;
  rankTier: string;
  nextTierLabel: string;
  pointsToNextTier: number;
}

export function computeConanRank(params: {
  watchMinutes: number;
  focusMinutes: number;
  quizzesCompleted: number;
  quizTotalCorrect: number;
  quizTotalQuestions: number;
}): RankComputation {
  const watchMinutes = Math.max(0, Math.round(params.watchMinutes));
  const focusMinutes = Math.max(0, Math.round(params.focusMinutes));
  const quizzesCompleted = Math.max(0, Math.round(params.quizzesCompleted));
  const quizAccuracy =
    params.quizTotalQuestions > 0
      ? Math.min(100, Math.round((params.quizTotalCorrect / params.quizTotalQuestions) * 100))
      : 0;

  // Transparent Conan Formula:
  // Watch Time (2 pts/min) + Active Focus Time (3 pts/min) + Correct Quiz Answers (25 pts) + Quizzes Completed (15 pts)
  const rankScore =
    watchMinutes * 2 +
    focusMinutes * 3 +
    Math.max(0, params.quizTotalCorrect) * 25 +
    quizzesCompleted * 15;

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
    quizAccuracy,
    rankTier: tiers[currentIdx].label,
    nextTierLabel: nextTier ? nextTier.label : 'Apex Achieved',
    pointsToNextTier: nextTier ? Math.max(0, nextTier.min - rankScore) : 0,
  };
}
