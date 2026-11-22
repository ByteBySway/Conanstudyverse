import type { SubjectId } from '../../types/studyverse';

export type PyqQuestionType =
  | 'MCQ PYQ'
  | 'Assertion-Reason'
  | 'Numerical PYQ'
  | 'Competency PYQ';

export interface TestSkillQuestion {
  id: string;
  pyqTag: string;
  questionType: PyqQuestionType;
  question: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  /** Option-indexed reason explaining why a selected wrong option is incorrect (or why the right one holds). */
  incorrectReasons: [string, string, string, string];
  /** Complete CBSE marking-scheme concept & step-by-step explanation. */
  solutionReason: string;
}

export interface ChapterPyqAnalysis {
  chapterId: string;
  subjectId: SubjectId;
  weightageLabel: string;
  frequencyTier: 'Very High Frequency' | 'High Frequency' | 'Core Weightage';
  yearsCovered: string;
  hotTopics: string[];
  examinerTrapTip: string;
}

export interface SubjectPyqOverview {
  subjectId: SubjectId;
  subjectName: string;
  boardCode: string;
  totalQuestions: number;
  maxXp: number;
  blueprintSummary: string;
  mostRepeatedUnits: Array<{ unit: string; weightage: string; trend: string }>;
}
