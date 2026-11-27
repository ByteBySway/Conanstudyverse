export type ConanClassLevel =
  | 'Class 6'
  | 'Class 7'
  | 'Class 8'
  | 'Class 9'
  | 'Class 10'
  | 'Class 11'
  | 'Class 12'
  | 'Competitive Exams';

export type ConanBoard = 'CBSE' | 'ICSE' | 'State Board' | 'Competitive';

export type ConanTheme = 'midnight' | 'obsidian' | 'graphite';

export type ConanModelId = 'gemini-4-hydrogen' | 'gemini-3.1-flash-lite';

export interface ConanModelOption {
  id: ConanModelId;
  label: string;
  tagline: string;
}

export interface ConanProfile {
  uid: string;
  displayName: string;
  email: string;
  selectedClass: ConanClassLevel;
  board: ConanBoard;
  themePreference: ConanTheme;
  preferredModel: ConanModelId;
}

export interface ConanConversation {
  id: string;
  userId: string;
  title: string;
  lastMessagePreview: string;
  messageCount: number;
  selectedClass: string;
  model: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface ConanMessage {
  id: string;
  conversationId: string;
  userId: string;
  role: 'user' | 'assistant';
  content: string;
  model: string;
  attachmentName: string;
  createdAtIso: string;
}

export interface ConanAttachment {
  kind: 'image' | 'text';
  name: string;
  mimeType: string;
  data: string;
  previewUrl?: string;
}
