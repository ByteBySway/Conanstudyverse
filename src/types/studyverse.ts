export type SubjectId = 'maths' | 'science' | 'social-science';

export type CuratedChannel =
  | 'Sunlike Study'
  | 'Physics Wallah (PW)'
  | 'Shobhit Nirwan'
  | 'Next Toppers'
  | 'Exphub';

export interface CuratedVideo {
  id: string;
  title: string;
  channel: CuratedChannel;
  durationMinutes: number;
  durationLabel: string;
  focusTag: string;
  summary: string;
  searchQuery: string;
}

export interface Chapter {
  id: string;
  number: number;
  title: string;
  unit: string;
  keyTopics: string[];
  videos: [CuratedVideo, CuratedVideo, CuratedVideo];
}

export interface SubjectConfig {
  id: SubjectId;
  name: string;
  shortName: string;
  tagline: string;
  colorHex: string;
  accentClass: string;
  borderClass: string;
  softBgClass: string;
  glowRgba: string;
  chapters: Chapter[];
}

export interface StudentProfile {
  uid?: string;
  name: string;
  email?: string;
  photoURL?: string;
  targetStream: string;
  joinedAt: string;
}

export type WatchedVideoMap = Record<string, string>; // videoId -> ISO timestamp watched

export interface QuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface GeneratedQuiz {
  quizTitle: string;
  topicFocus: string;
  questions: QuizQuestion[];
}

export interface QuizAttemptRecord {
  attemptId: string;
  userId: string;
  subjectId: SubjectId;
  chapterId: string;
  chapterTitle: string;
  score: number;
  totalQuestions: number;
  accuracyPercent: number;
  fromWatchedTopic: boolean;
  createdAt?: unknown;
}

export interface LeaderboardEntry {
  uid: string;
  displayName: string;
  targetStream: string;
  watchMinutes: number;
  focusMinutes: number;
  quizzesCompleted: number;
  quizAccuracy: number;
  rankScore: number;
  rankTier: string;
}

export interface UserCloudProgress {
  uid: string;
  displayName: string;
  email: string;
  targetStream: string;
  watchedVideoIds: string[];
  watchMinutes: number;
  focusMinutes: number;
  aiQueriesUsed: number;
  freeQueryLimit: number;
  isProUnlocked: boolean;
  quizzesCompleted: number;
  quizTotalCorrect: number;
  quizTotalQuestions: number;
  upiReferenceId: string;
}

export interface BillingConfig {
  upiNumber: string;
  upiId: string;
  merchantName: string;
  amountInr: number;
  freeQueryLimit: number;
}

export interface DiagramCallout {
  id: string;
  label: string;
  detail: string;
}

export interface NoteEquationOrFact {
  title: string;
  expression: string;
  note?: string;
}

export interface NcertQAItem {
  sourceLabel: string;
  question: string;
  solutionSteps: string[];
  finalAnswer: string;
}

export interface ChapterNotesData {
  chapterId: string;
  rectifiedBadge: string;
  overview: string;
  keyPoints: string[];
  formulasAndFacts: NoteEquationOrFact[];
  commonTrapsRectified: string[];
  diagramTitle: string;
  diagramSubtitle: string;
  diagramCallouts: DiagramCallout[];
  ncertSolutionsAndIntext: NcertQAItem[];
}

