export type SkydiveMode = 'study' | 'daily' | 'skydive';

export type SkydiveLanguage = 'hinglish' | 'en-IN' | 'hi-IN';

export interface MindmapBranch {
  id: string;
  title: string;
  summary?: string;
  children?: MindmapBranch[];
}

export interface FormulaCard {
  id: string;
  label: string;
  equation: string;
  steps?: string[];
  unitNote?: string;
}

export interface ComparisonTableData {
  title: string;
  headers: string[];
  rows: string[][];
}

export interface FlashcardItem {
  id: string;
  front: string;
  back: string;
}

export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface SkydiveBoardData {
  id: string;
  title: string;
  subtitle?: string;
  mindmap?: MindmapBranch[];
  formulas?: FormulaCard[];
  table?: ComparisonTableData;
  flashcards?: FlashcardItem[];
  quiz?: QuizQuestion;
}

export interface SkydiveAttachment {
  kind: 'image' | 'pdf' | 'youtube';
  name: string;
  mimeType?: string;
  previewUrl?: string;
  base64Data?: string;
  url?: string;
}

export interface SkydiveMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  mode: SkydiveMode;
  attachments?: SkydiveAttachment[];
  followUps?: string[];
  board?: SkydiveBoardData | null;
  error?: boolean;
}

export interface SkydiveThread {
  id: string;
  title: string;
  mode: SkydiveMode;
  createdAt: string;
  updatedAt: string;
  messages: SkydiveMessage[];
  subjectTag?: string;
}

export interface SkydiveSavedNote {
  id: string;
  title: string;
  content: string;
  sourceThreadId?: string;
  createdAt: string;
  board?: SkydiveBoardData | null;
}

export interface SkydivePrefs {
  displayName: string;
  selectedClass: string;
  educationBoard: string;
  language: SkydiveLanguage;
  voicePresetId: string;
  useNeuralVoice: boolean;
}
