export type ClassroomMode =
  | 'explain'
  | 'board'
  | 'voice'
  | 'live'
  | 'document'
  | 'math'
  | 'science';

export type ClassroomTheme = 'dark' | 'light';

export type ClassroomLanguage = 'hinglish' | 'en-IN' | 'hi-IN';

export type AnimationAction =
  | 'reveal'
  | 'highlight'
  | 'pulse_edge'
  | 'focus'
  | 'show_equation';

export interface AnimationEvent {
  id: string;
  speechSegmentId: string;
  startRatio: number; // 0..1 normalized to active audio segment duration
  endRatio: number;   // 0..1
  targetId: string;   // elementId, nodeId, or edge "from->to"
  action: AnimationAction;
  label?: string;
}

export interface BoardStep {
  id: string;
  heading: string;
  spokenText: string;
  elementIds: string[];
  events?: AnimationEvent[];
}

export interface ConceptElement {
  id: string;
  kind: 'concept';
  title: string;
  body: string;
  highlights?: string[];
}

export interface DiagramNode {
  id: string;
  label: string;
  sublabel?: string;
  x: number; // 0..100 SVG coords
  y: number; // 0..100 SVG coords
  tone?: 'emerald' | 'sky' | 'amber' | 'neutral';
}

export interface DiagramEdge {
  from: string;
  to: string;
  label?: string;
}

export interface DiagramElement {
  id: string;
  kind: 'diagram';
  title: string;
  caption?: string;
  nodes: DiagramNode[];
  edges: DiagramEdge[];
}

export interface MindmapNodeItem {
  id: string;
  label: string;
  detail?: string;
  children?: MindmapNodeItem[];
}

export interface MindmapElement {
  id: string;
  kind: 'mindmap';
  title: string;
  root: MindmapNodeItem[];
}

export interface FlowchartElement {
  id: string;
  kind: 'flowchart';
  title: string;
  steps: Array<{ id: string; title: string; detail?: string }>;
}

export interface EquationElement {
  id: string;
  kind: 'equation';
  title: string;
  latex: string;
  derivation?: string[];
  note?: string;
}

export interface TableElement {
  id: string;
  kind: 'table';
  title: string;
  headers: string[];
  rows: string[][];
}

export interface GraphElement {
  id: string;
  kind: 'graph';
  title: string;
  type: 'line' | 'bar';
  xLabel?: string;
  yLabel?: string;
  primaryLabel: string;
  secondaryLabel?: string;
  data: Array<{ label: string; value: number; secondary?: number }>;
}

export interface QuizElement {
  id: string;
  kind: 'quiz';
  title: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface HandwritingElement {
  id: string;
  kind: 'handwriting';
  title: string;
  lines: string[];
  accent?: 'emerald' | 'amber' | 'sky';
}

export interface PhysicsElement {
  id: string;
  kind: 'physics';
  title: string;
  simulation: 'pendulum' | 'projectile' | 'wave' | 'circuit';
  caption?: string;
  formula?: string;
  labels?: string[];
}

export interface BioStructurePart {
  id: string;
  label: string;
  detail: string;
  x: number; // 0..100
  y: number; // 0..100
}

export interface BioStructureElement {
  id: string;
  kind: 'bio_structure';
  title: string;
  structure: 'chloroplast' | 'plant_cell' | 'heart' | 'leaf';
  caption?: string;
  parts: BioStructurePart[];
}

export interface GeoMapMarker {
  id: string;
  label: string;
  detail?: string;
  x: number; // 0..100
  y: number; // 0..100
  tone?: 'emerald' | 'sky' | 'amber';
}

export interface GeoMapElement {
  id: string;
  kind: 'geo_map';
  title: string;
  region: 'india' | 'world' | 'water_cycle';
  caption?: string;
  markers: GeoMapMarker[];
  routes?: Array<{ from: string; to: string; label?: string }>;
}

export type BoardElement =
  | ConceptElement
  | DiagramElement
  | MindmapElement
  | FlowchartElement
  | EquationElement
  | TableElement
  | GraphElement
  | QuizElement
  | HandwritingElement
  | PhysicsElement
  | BioStructureElement
  | GeoMapElement;

export interface ClassroomLesson {
  id: string;
  title: string;
  subtitle?: string;
  mode: ClassroomMode;
  steps: BoardStep[];
  elements: BoardElement[];
  updatedAt: string;
}

export interface ClassroomMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  mode: ClassroomMode;
  createdAt: string;
  followUps?: string[];
  lessonId?: string;
  selectionPreview?: string;
  error?: boolean;
}

export interface ClassroomSession {
  id: string;
  title: string;
  mode: ClassroomMode;
  createdAt: string;
  updatedAt: string;
  messages: ClassroomMessage[];
  lesson?: ClassroomLesson | null;
}

export interface ClassroomPrefs {
  theme: ClassroomTheme;
  language: ClassroomLanguage;
  selectedClass: string;
  educationBoard: string;
  voicePresetId: string;
  useNeuralVoice: boolean;
  autoPlaySyncedVoice: boolean;
  voiceSpeed: number;
}
