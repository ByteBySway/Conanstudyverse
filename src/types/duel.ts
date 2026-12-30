export type DuelDifficulty = 'Easy' | 'Medium' | 'Hard';
export type DuelStatus = 'waiting' | 'active' | 'completed' | 'expired';

export interface DuelCatalogMeta {
  classes: string[];
  difficulties: DuelDifficulty[];
  questionCount: number;
  timePerQuestionSec: number;
  maxScore: number;
  subjects: string[];
  chaptersBySubject: Record<string, string[]>;
}

export interface DuelQuestionView {
  id: string;
  index: number;
  prompt: string;
  options: string[];
  correctIndex?: number;
  explanation?: string;
  mySelectedIndex?: number | null;
  myIsCorrect?: boolean;
  myPoints?: number;
  mySpeedBonus?: number;
  myElapsedMs?: number;
}

export interface DuelParticipantView {
  role: 'creator' | 'challenger';
  displayName: string;
  isGuest: boolean;
  status: 'playing' | 'completed';
  answeredCount: number;
  currentQuestionIndex: number;
  score: number | null;
  correctCount: number | null;
  totalTimeMs: number | null;
  joinedAtIso: string;
  completedAtIso: string | null;
}

export interface DuelResultSummary {
  isDraw: boolean;
  winnerRole: 'creator' | 'challenger' | null;
  winnerName: string | null;
  tieBreaker: string;
  didIWin: boolean;
  receiptSignature: string;
}

export interface DuelView {
  id: string;
  status: DuelStatus;
  classLevel: string;
  subject: string;
  chapter: string;
  difficulty: DuelDifficulty;
  questionCount: number;
  timePerQuestionSec: number;
  maxScore: number;
  createdByName: string;
  createdAtIso: string;
  expiresAtIso: string;
  completedAtIso: string | null;
  participants: DuelParticipantView[];
  myRole: 'creator' | 'challenger' | null;
  myStatus: 'playing' | 'completed' | null;
  myAnsweredCount: number;
  myCurrentQuestionIndex: number;
  myScore: number | null;
  myCorrectCount: number | null;
  myTotalTimeMs: number | null;
  myQuestionStartedAtMs: number | null;
  result: DuelResultSummary | null;
  questions: DuelQuestionView[];
  canJoin: boolean;
  sourceNotice: string;
}

export interface DuelPreview {
  id: string;
  status: DuelStatus;
  classLevel: string;
  subject: string;
  chapter: string;
  difficulty: DuelDifficulty;
  questionCount: number;
  timePerQuestionSec: number;
  createdByName: string;
  participantCount: number;
  canJoin: boolean;
  expiresAtIso: string;
  createdAtIso: string;
  winnerName: string | null;
  isDraw: boolean;
}

export interface MyDuelSummary {
  id: string;
  status: DuelStatus;
  classLevel: string;
  subject: string;
  chapter: string;
  difficulty: DuelDifficulty;
  participantCount: number;
  myScore: number | null;
  myStatus: 'playing' | 'completed';
  isWinner: boolean;
  isDraw: boolean;
  createdAtIso: string;
}

export interface DailyDropPayload {
  dateKey: string;
  quiz: {
    id: string;
    classLevel: string;
    subject: string;
    chapter: string;
    prompt: string;
    options: string[];
    correctIndex?: number;
    explanation?: string;
  };
  teaser: {
    id: string;
    prompt: string;
    options: string[];
    correctIndex?: number;
    explanation?: string;
  };
  fact: {
    title: string;
    body: string;
    subject: string;
  };
  miniActivity: {
    id: string;
    title: string;
    prompt: string;
    targetMinutes: number;
    subjectTag: string;
  };
  alreadyCompleted: boolean;
  completedResult: DailyDropResult | null;
}

export interface DailyDropResult {
  dateKey: string;
  quizSelectedIndex: number;
  quizCorrectIndex: number;
  quizCorrect: boolean;
  quizExplanation: string;
  teaserSelectedIndex: number;
  teaserCorrectIndex: number;
  teaserCorrect: boolean;
  teaserExplanation: string;
  miniActivityDone: boolean;
  xpEarned: number;
  completedAtIso: string;
}

export interface AchievementBadge {
  id: string;
  title: string;
  description: string;
  xpReward?: number;
  xpAwarded?: number;
  category?: string;
  unlocked?: boolean;
  unlockedAtIso?: string;
}

export interface StudentRecentActivity {
  type: string;
  title: string;
  summary: string;
  refId: string;
  atIso: string;
}

export interface StudentDuelProfile {
  displayName: string;
  classLevel: string;
  isGuest: boolean;
  xp: number;
  duelsPlayed: number;
  duelsWon: number;
  duelsDrawn: number;
  perfectDuels: number;
  dailyDropsCompleted: number;
  referralCode: string;
  achievements: AchievementBadge[];
  availableAchievements: AchievementBadge[];
  recentActivity: StudentRecentActivity[];
}

export interface PublicGrowthHighlight {
  id: string;
  classLevel: string;
  subject: string;
  chapter: string;
  winnerName: string;
  isDraw: boolean;
  topScore: number;
  completedAtIso: string;
}

export interface PublicGrowthSummary {
  totalDuelsCreated: number;
  totalDuelsCompleted: number;
  totalDailyDropsCompleted: number;
  activeChallengeCount: number;
  recentHighlights: PublicGrowthHighlight[];
}
