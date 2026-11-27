export type SubjectId = 'maths' | 'science' | 'social-science';

export type BoardId = 'CBSE' | 'ICSE';

export type ClassLevel = 6 | 7 | 8 | 9 | 10 | 11 | 12;

export type StudyModeId =
  | 'revision-notes'
  | 'exam-qa'
  | 'formula-sheet'
  | 'quick-quiz'
  | 'doubt-solver';

export interface StudyModeConfig {
  id: StudyModeId;
  label: string;
  shortLabel: string;
  placeholder: string;
}

export interface StudySectionBlock {
  heading: string;
  points: string[];
}

export interface StudyHighlight {
  label: string;
  formulaOrTerm: string;
}

export interface StudyExamTip {
  title: string;
  mistakeToAvoid: string;
  scoringTip: string;
}

export interface StudyMcq {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface AiStudyResponse {
  id: string;
  board: BoardId;
  classLevel: ClassLevel;
  subject: string;
  mode: StudyModeId;
  userPrompt: string;
  title: string;
  languageStyle: 'English' | 'Hinglish';
  mentorIntro: string;
  sections: StudySectionBlock[];
  keyHighlights: StudyHighlight[];
  examTip: StudyExamTip;
  mcqs: StudyMcq[];
  createdAtIso: string;
}

export type ClassBand = 'middle' | 'secondary' | 'senior';

export interface TrendingRevisionCard {
  id: string;
  board: BoardId;
  classLevel: ClassLevel;
  band: ClassBand;
  subject: string;
  chapter: string;
  title: string;
  summaryPoints: string[];
  keyFormulaOrTerm: string;
  examTip: string;
  readSeconds: number;
}

export interface SavedShelfItem {
  id: string;
  kind: 'ai-note' | 'revision-card';
  board: BoardId;
  classLevel: ClassLevel;
  subject: string;
  title: string;
  savedAtIso: string;
  aiNote?: AiStudyResponse;
  revisionCard?: TrendingRevisionCard;
}

export interface StudyPreferences {
  board: BoardId;
  classLevel: ClassLevel;
  subject: string;
  mode: StudyModeId;
}

export interface ExamTargetConfig {
  examName: string;
  examDate: string; // YYYY-MM-DD
  targetScore: number;
}
