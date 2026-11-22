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

export type AgeCategory = 'under_18' | 'adult_18_plus';

export type ParentalConsentStatus = 'not_required' | 'pending' | 'verified' | 'revoked';

export type ConsentCategory =
  | 'essential_account'
  | 'cloud_sync'
  | 'analytics_measurement'
  | 'marketing_updates';

export interface ConsentPreferences {
  essentialAccount: boolean;
  cloudSync: boolean;
  analyticsMeasurement: boolean;
  marketingUpdates: boolean;
  updatedAt?: string;
}

export interface ConsentHistoryEntry {
  id: string;
  category: ConsentCategory;
  granted: boolean;
  source: 'signup' | 'privacy_center' | 'parental_consent' | 'account_deletion';
  policyVersion: string;
  timestampIso: string;
}

export interface ParentalConsentRecord {
  consentId: string;
  childUid: string;
  childDisplayName: string;
  parentEmail: string;
  parentUid?: string;
  parentConfirmedAdult: boolean;
  verificationMethod: 'adult_email_auth_match';
  status: 'pending' | 'verified' | 'revoked';
  purposeSummary: string;
  createdAtIso: string;
  verifiedAtIso?: string;
  revokedAtIso?: string;
}

export interface DeletionRequestRecord {
  requestId: string;
  userId: string;
  email: string;
  reason: string;
  status: 'requested' | 'pending_reauth' | 'completed';
  createdAtIso: string;
  completedAtIso?: string;
}

export interface DataExportRequestRecord {
  requestId: string;
  userId: string;
  status: 'completed';
  exportedAtIso: string;
  sectionsIncluded: string[];
}

export interface SecurityIncidentNotice {
  incidentId: string;
  title: string;
  severity: 'low' | 'moderate' | 'high';
  summary: string;
  affectedDataCategories: string[];
  remediationSteps: string;
  isPublicNotice: boolean;
  reportedAtIso: string;
}

export interface StudentProfile {
  uid?: string;
  name: string;
  email?: string;
  photoURL?: string;
  targetStream: string;
  joinedAt: string;
  ageCategory?: AgeCategory;
  parentalConsentStatus?: ParentalConsentStatus;
  parentEmail?: string;
  consentPrefs?: ConsentPreferences;
  privacyPolicyVersion?: string;
}

export type WatchedVideoMap = Record<string, string>; // videoId -> ISO timestamp watched

export interface FocusLocalStats {
  focusMinutes: number;
  focusSessions: number;
  focusXp: number;
}

export interface ChapterTestSkillProgress {
  bestScore: number;
  lastScore: number;
  attempts: number;
  masteredQuestionIds: string[];
  lastAttemptedAt?: string;
}

export interface TestSkillLocalState {
  version: 1;
  bankedQuestionIds: string[];
  quizzesCompleted: number;
  totalQuestionsAttempted: number;
  chapters: Record<string, ChapterTestSkillProgress>;
}

export interface LeaderboardEntry {
  uid: string;
  displayName: string;
  targetStream: string;
  watchMinutes: number;
  focusMinutes: number;
  focusSessions?: number;
  focusXp?: number;
  avgFocusHours?: number;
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
  focusSessions: number;
  focusXp: number;
  aiQueriesUsed: number;
  freeQueryLimit: number;
  isProUnlocked: boolean;
  quizzesCompleted: number;
  quizTotalCorrect: number;
  quizTotalQuestions: number;
  upiReferenceId: string;
  ageCategory?: AgeCategory;
  parentalConsentStatus?: ParentalConsentStatus;
  parentEmail?: string;
  consentPrefs?: ConsentPreferences;
  privacyPolicyVersion?: string;
}

export interface VerifiedNotesResource {
  sourceName: string;
  title: string;
  subtitle: string;
  url: string;
  verifiedLabel: string;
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

export type PyqSubjectSlug = 'science' | 'mathematics' | 'social-science';
export type PyqSubjectName = 'Science' | 'Mathematics' | 'Social Science';
export type PyqExamType = 'Main Board' | 'Compartment' | 'Sample Paper';
export type PyqMathType = 'Standard' | 'Basic' | null;
export type PyqDownloadType = 'official_link' | 'storage_pdf';

export interface PyqPaperRecord {
  id: string;
  subject: PyqSubjectName;
  subjectSlug: PyqSubjectSlug;
  class: 10;
  year: number;
  examinationType: PyqExamType;
  paperSet: string;
  mathematicsType: PyqMathType;
  downloadType: PyqDownloadType;
  downloadUrl: string;
  sourceUrl: string;
  sourceAttribution: string;
  markingSchemeUrl?: string;
  storagePath?: string;
  fileSize: string;
  isVerified: boolean;
  isPublished: boolean;
  createdAt: string;
}
