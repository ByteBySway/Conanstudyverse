import type { LeaderboardClassLevel } from './conan';

export type QuizClassLevel = LeaderboardClassLevel;

export type QuizDifficulty = 'Easy' | 'Medium' | 'Hard';

export type QuizCategory =
  | 'Daily Challenge'
  | 'Chapter-wise Quiz'
  | 'Speed Test'
  | 'Concept Master'
  | 'PYQ Challenge'
  | 'Mixed Practice'
  | 'Weekly Challenge';

export type QuizStatus = 'published' | 'draft' | 'unpublished';

export const QUIZ_CLASS_LEVELS: readonly QuizClassLevel[] = [
  'Class 6',
  'Class 7',
  'Class 8',
  'Class 9',
  'Class 10',
  'Class 11',
  'Class 12',
] as const;

export const QUIZ_CATEGORIES: readonly QuizCategory[] = [
  'Daily Challenge',
  'Chapter-wise Quiz',
  'Speed Test',
  'Concept Master',
  'PYQ Challenge',
  'Mixed Practice',
  'Weekly Challenge',
] as const;

export const QUIZ_DIFFICULTIES: readonly QuizDifficulty[] = [
  'Easy',
  'Medium',
  'Hard',
] as const;

export const SUBJECTS_BY_CLASS: Record<QuizClassLevel, readonly string[]> = {
  'Class 6': ['Maths', 'Science', 'Social Science', 'English', 'Hindi', 'Computer/AI'],
  'Class 7': ['Maths', 'Science', 'Social Science', 'English', 'Hindi', 'Computer/AI'],
  'Class 8': ['Maths', 'Science', 'Social Science', 'English', 'Hindi', 'Computer/AI'],
  'Class 9': ['Maths', 'Science', 'Social Science', 'English', 'Hindi', 'Computer/AI'],
  'Class 10': ['Maths', 'Science', 'Social Science', 'English', 'Hindi', 'Computer/AI'],
  'Class 11': [
    'Physics',
    'Chemistry',
    'Maths',
    'Biology',
    'Economics',
    'Accountancy',
    'Computer Science',
    'English',
  ],
  'Class 12': [
    'Physics',
    'Chemistry',
    'Maths',
    'Biology',
    'Economics',
    'Accountancy',
    'Computer Science',
    'English',
  ],
};

export interface QuizQuestion {
  id: string;
  prompt: string;
  options: [string, string, string, string];
  /**
   * Present for admin editing & Firestore storage; stripped when returned from
   * student catalog endpoint and revealed only after server grading.
   */
  correctIndex?: number;
  explanation?: string;
}

export interface QuizAdminQuestion {
  id: string;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
}

export interface QuizDefinition {
  id: string;
  title: string;
  description: string;
  classLevel: QuizClassLevel;
  subject: string;
  chapter: string;
  topic: string;
  difficulty: QuizDifficulty;
  category: QuizCategory;
  isFreeStarter: boolean;
  starterOrder: number | null;
  timeLimitSec: number | null;
  maxAttempts: number;
  starReward: number;
  perfectBonusStars: number;
  status: QuizStatus;
  source: 'builtin' | 'firestore';
  questionCount: number;
  questions: QuizQuestion[];
  integrityHash?: string;
  createdByUid?: string;
  createdAtIso?: string;
  updatedAtIso?: string;
}

export interface QuizProgressRecord {
  id: string;
  uid: string;
  quizId: string;
  quizTitle: string;
  classLevel: QuizClassLevel;
  subject: string;
  chapter: string;
  category: QuizCategory;
  isFreeStarter: boolean;
  attemptsUsed: number;
  maxAttempts: number;
  bestScore: number;
  latestScore: number;
  totalQuestions: number;
  bestAccuracy: number;
  completed: boolean;
  completionRewardClaimed: boolean;
  perfectBonusClaimed: boolean;
  totalStarsEarnedOnQuiz: number;
  lastAttemptAtIso: string;
  updatedAtIso: string;
}

export interface QuizQuestionReview {
  questionId: string;
  prompt: string;
  options: [string, string, string, string];
  selectedIndex: number;
  correctIndex: number;
  isCorrect: boolean;
  explanation: string;
}

export interface QuizAttemptRecord {
  id: string;
  uid: string;
  quizId: string;
  quizTitle: string;
  classLevel: QuizClassLevel;
  subject: string;
  chapter: string;
  category: QuizCategory;
  difficulty: QuizDifficulty;
  isFreeStarter: boolean;
  attemptNumber: number;
  score: number;
  totalQuestions: number;
  accuracyPercent: number;
  durationSec: number;
  starsAwarded: number;
  completionStarsAwarded: number;
  perfectBonusAwarded: number;
  answers: number[];
  rewardSignature: string;
  completedAtIso: string;
}

export type StarLedgerRewardType = 'quiz_first_completion' | 'quiz_perfect_bonus';

export interface StarLedgerEntry {
  id: string;
  uid: string;
  quizId: string;
  quizTitle: string;
  attemptId: string;
  classLevel: QuizClassLevel;
  subject: string;
  rewardType: StarLedgerRewardType;
  starsDelta: 5 | 15;
  rewardSignature: string;
  createdAtIso: string;
}

export interface QuizSubmissionResult {
  attempt: QuizAttemptRecord;
  progress: QuizProgressRecord;
  reviews: QuizQuestionReview[];
  ledgerEntriesCreated: StarLedgerEntry[];
  completionStarsAwarded: number;
  perfectBonusAwarded: number;
  totalStarsAwarded: number;
  remainingAttempts: number;
  alreadyClaimedCompletion: boolean;
  alreadyClaimedPerfect: boolean;
}

export interface SubjectPerformanceMetric {
  subject: string;
  attempts: number;
  quizzesCompleted: number;
  averageAccuracy: number;
  bestAccuracy: number;
  starsEarned: number;
}

export interface QuizAchievementBadge {
  id: string;
  title: string;
  description: string;
  unlocked: boolean;
  accent: 'emerald' | 'gold' | 'indigo' | 'amber';
  progressLabel: string;
}

export interface StudentQuizDashboardStats {
  totalStars: number;
  quizStarsEarned: number;
  quizzesCompleted: number;
  freeStarterCompleted: number;
  freeStarterTotal: number;
  remainingStarterAttempts: number;
  maxStarterAttemptsTotal: number;
  averageBestAccuracy: number;
  perfectScoresCount: number;
  dailyStreakDays: number;
  subjectPerformance: SubjectPerformanceMetric[];
  badges: QuizAchievementBadge[];
}
