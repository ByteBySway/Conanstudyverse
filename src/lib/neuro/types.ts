export type NeuroTab = 'home' | 'chat' | 'voice' | 'board' | 'tasks' | 'profile';

export type NeuroLanguage = 'hinglish' | 'en-IN' | 'hi-IN';

export type NeuroOrbState = 'idle' | 'listening' | 'thinking' | 'speaking';

export interface NeuroChartSeriesPoint {
  label: string;
  value: number;
  secondary?: number;
}

export interface NeuroBoardChart {
  title: string;
  xLabel?: string;
  yLabel?: string;
  type: 'line' | 'bar';
  primaryLabel: string;
  secondaryLabel?: string;
  data: NeuroChartSeriesPoint[];
}

export interface NeuroBoardPayload {
  id: string;
  title: string;
  subject: string;
  summary: string;
  updatedAt: string;
  mermaidCode?: string;
  chart?: NeuroBoardChart;
  tableMarkdown?: string;
  formulasMarkdown?: string;
  notesMarkdown?: string;
  narrationScript?: string;
}

export interface NeuroAttachmentPreview {
  kind: 'image' | 'pdf' | 'screen';
  name: string;
  mimeType: string;
  dataUrl?: string;
  base64Data?: string;
  extractedText?: string;
  pageNumber?: number;
  totalPages?: number;
}

export interface NeuroMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  mode?: 'chat' | 'voice' | 'vision' | 'pdf' | 'screen';
  attachmentName?: string;
  attachmentPreviewUrl?: string;
  boardPayload?: NeuroBoardPayload | null;
  error?: boolean;
}

export interface NeuroChatThread {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: NeuroMessage[];
}

export interface NeuroMemoryItem {
  id: string;
  text: string;
  createdAt: string;
}

export interface NeuroPreferences {
  displayName: string;
  selectedClass: string;
  board: string;
  language: NeuroLanguage;
  voicePresetId: string;
  autoSpeakVoiceReplies: boolean;
  continuousVoiceMode: boolean;
  useNeuralTtsWhenAvailable: boolean;
  consentMicProcessing: boolean;
  consentMemoryStorage: boolean;
}

export interface DailyActionLink {
  id: string;
  kind: 'whatsapp' | 'calendar' | 'search';
  title: string;
  subtitle: string;
  href: string;
}
