export type LearnTeachingMode = 'friend' | 'topper' | 'deep';

export type LearnLanguage = 'hinglish' | 'english' | 'hindi';

export type LearnSubject =
  | 'physics'
  | 'mathematics'
  | 'biology'
  | 'chemistry'
  | 'history'
  | 'geography'
  | 'general';

export type LearnContentType =
  | 'concept'
  | 'equation'
  | 'numerical'
  | 'diagram'
  | 'table'
  | 'question'
  | 'process'
  | 'event';

export type LearnUnderstandingAction =
  | 'teach_selection'
  | 'follow_up'
  | 'explain_again'
  | 'make_simpler'
  | 'give_example'
  | 'show_diagram'
  | 'ask_question';

export type LearnSelectionTool = 'rect' | 'circle' | 'highlight' | 'text';
export type LearnViewerMode = 'scroll' | LearnSelectionTool;

export interface LearnGraphCurve {
  expression: string;
  label: string;
  color?: string;
  dashed?: boolean;
}

export interface LearnGraphPoint {
  x: number;
  y: number;
  label: string;
}

export interface LearnGraphVisual {
  kind: 'graph';
  title: string;
  subtitle?: string;
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  xLabel: string;
  yLabel: string;
  curves: LearnGraphCurve[];
  points?: LearnGraphPoint[];
  note?: string;
}

export type LearnDiagramNodeShape =
  | 'box'
  | 'circle'
  | 'ellipse'
  | 'diamond'
  | 'battery'
  | 'resistor'
  | 'bulb'
  | 'lens'
  | 'mirror'
  | 'label';

export interface LearnDiagramNode {
  id: string;
  label: string;
  sublabel?: string;
  shape: LearnDiagramNodeShape;
  x: number; // 0..600 coordinate space
  y: number; // 0..380 coordinate space
  width?: number;
  height?: number;
  accent?: 'primary' | 'muted' | 'highlight' | 'warn';
}

export interface LearnDiagramEdge {
  from: string;
  to: string;
  label?: string;
  style?: 'solid' | 'dashed' | 'arrow' | 'double-arrow';
}

export interface LearnDiagramVisual {
  kind: 'diagram';
  title: string;
  subtitle?: string;
  nodes: LearnDiagramNode[];
  edges: LearnDiagramEdge[];
  caption?: string;
}

export interface LearnFlowchartStep {
  id: string;
  title: string;
  detail: string;
  branch?: string;
}

export interface LearnFlowchartVisual {
  kind: 'flowchart';
  title: string;
  subtitle?: string;
  direction?: 'vertical' | 'horizontal';
  steps: LearnFlowchartStep[];
}

export interface LearnStepItem {
  stepNumber: number;
  title: string;
  expression?: string;
  explanation: string;
  result?: string;
}

export interface LearnStepsVisual {
  kind: 'steps';
  title: string;
  subtitle?: string;
  given?: string[];
  steps: LearnStepItem[];
  finalAnswer?: string;
}

export interface LearnTableVisual {
  kind: 'table';
  title: string;
  subtitle?: string;
  headers: string[];
  rows: string[][];
  caption?: string;
}

export interface LearnTimelineEvent {
  period: string;
  title: string;
  detail: string;
  significance?: string;
}

export interface LearnTimelineVisual {
  kind: 'timeline';
  title: string;
  subtitle?: string;
  events: LearnTimelineEvent[];
}

export interface LearnEquationVariable {
  symbol: string;
  meaning: string;
  unit?: string;
}

export interface LearnEquationItem {
  name: string;
  latex: string;
  note?: string;
  variables: LearnEquationVariable[];
}

export interface LearnEquationsVisual {
  kind: 'equations';
  title: string;
  subtitle?: string;
  equations: LearnEquationItem[];
}

export interface LearnMindMapBranch {
  id: string;
  label: string;
  summary: string;
  children: string[];
  color?: 'blue' | 'emerald' | 'amber' | 'violet' | 'cyan' | 'rose';
}

export interface LearnMindMapVisual {
  kind: 'mindmap';
  title: string;
  subtitle?: string;
  centerLabel: string;
  centerSublabel?: string;
  branches: LearnMindMapBranch[];
  takeaway?: string;
}

export interface LearnNoneVisual {
  kind: 'none';
}

export type LearnBoardVisual =
  | LearnNoneVisual
  | LearnMindMapVisual
  | LearnGraphVisual
  | LearnDiagramVisual
  | LearnFlowchartVisual
  | LearnStepsVisual
  | LearnTableVisual
  | LearnTimelineVisual
  | LearnEquationsVisual;

export interface LearnQuickQuiz {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface LearnQuotaInfo {
  isGuest: boolean;
  dailyUsed: number;
  dailyLimit: number;
  dailyRemaining: number;
}

export type LearnAnimationStyle =
  | 'pulse'
  | 'flow'
  | 'solve'
  | 'trace'
  | 'scan'
  | 'compare'
  | 'chronicle'
  | 'formula';

export interface LearnDemandProfile {
  id: string;
  label: string;
  animationStyle: LearnAnimationStyle;
  recommendedVisual: Exclude<LearnBoardVisual['kind'], 'none'>;
  scriptStrategy: string;
}

export interface LearnTeachResponse {
  ok: true;
  detectedSubject: LearnSubject;
  detectedTopic: string;
  contentType: LearnContentType;
  explanationMarkdown: string;
  spokenScript: string;
  keyTakeaways: string[];
  boardVisual: LearnBoardVisual;
  understandingPrompt: string;
  quickQuiz?: LearnQuickQuiz | null;
  demandProfile?: LearnDemandProfile;
  modelUsed: string;
  quota?: LearnQuotaInfo;
}

export interface LearnConversationTurn {
  id: string;
  role: 'student' | 'conan';
  text: string;
  spokenScript?: string;
  mode?: LearnTeachingMode;
  subject?: LearnSubject;
  topic?: string;
  keyTakeaways?: string[];
  boardVisual?: LearnBoardVisual;
  understandingPrompt?: string;
  quickQuiz?: LearnQuickQuiz | null;
  demandProfile?: LearnDemandProfile;
  selectionPreviewUrl?: string;
  pageNumber?: number;
  createdAtIso: string;
}

export interface CapturedDocumentSelection {
  imageDataUrl: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  base64Data: string;
  extractedText: string;
  surroundingContext: string;
  pageNumber: number;
  totalPages: number;
  documentName: string;
  documentKind: 'pdf' | 'image' | 'sample';
  selectionMethod: LearnSelectionTool | 'full-page';
}
