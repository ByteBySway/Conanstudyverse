/**
 * CONAN AI — Explainer Studio Frontend Types
 * Matches /api/conan/explainer/* payloads exactly.
 */

export type ExplainerDomain = 'math' | 'science' | 'history' | 'technology' | 'general';
export type ExplainerLanguage = 'english' | 'hinglish';
export type ExplainerAspectRatio = '16:9' | '9:16';
export type ExplainerQuality = '480p' | '720p' | '1080p';
export type ExplainerQualityTier = 'high' | 'low';
export type ExplainerNarrationStyle =
  | 'auto'
  | 'educator'
  | 'friendly_teacher'
  | 'energetic'
  | 'cinematic'
  | 'storyteller';

export type ExplainerJobStatus = 'queued' | 'running' | 'completed' | 'failed';

export interface ExplainerPipelineStage {
  id: string;
  label: string;
}

export interface ExplainerVoicePersona {
  id: string;
  name: string;
  label: string;
  role?: string;
  accent?: string;
  gender?: string;
  description?: string;
  tone?: string;
  recommendedFor?: string[];
}

export interface ExplainerVoiceStyleOption {
  id: string;
  label: string;
  defaultPersonaId: string;
  toneCue: string;
}

export interface ExplainerVoiceCatalog {
  personas: ExplainerVoicePersona[];
  geminiTtsAvailable?: boolean;
  elevenLabsConfigured?: boolean;
  supportedLanguages: Array<{ id: ExplainerLanguage; label: string; supported: boolean }>;
  narrationStyles: ExplainerVoiceStyleOption[];
  honestDisclosure: string;
}

export interface ExplainerCapabilities {
  ok: boolean;
  serverMp4Rendering: boolean;
  rendererEngine: string;
  maxDurationSec: number;
  freeLifetimeLimit: number;
  supportedAspectRatios: ExplainerAspectRatio[];
  supportedQualities: ExplainerQuality[];
  pipelineStages: ExplainerPipelineStage[];
  voiceCatalog: ExplainerVoiceCatalog;
}

export interface ExplainerCredits {
  authenticated: boolean;
  planId?: string;
  planName?: string;
  isPaidPlan?: boolean;
  isUnlimited?: boolean;
  displayMode?: 'lifetime_free' | 'daily_metered' | 'unlimited_fair_use';
  totalLifetimeLimit: number | null;
  usedCount: number;
  remainingCount: number | null;
  highQualityLimit?: number | null;
  highQualityUsed?: number;
  highQualityRemaining?: number | null;
  lowQualityLimit?: number | null;
  lowQualityUsed?: number;
  lowQualityRemaining?: number | null;
  totalSuccessfulGenerations?: number;
  priorityRendering?: boolean;
  nextResetAtIso?: string | null;
  fairUseNotice?: string;
  hasActiveReservation: boolean;
  completedJobIds: string[];
}

export interface ExplainerStoryboardSceneSummary {
  id: string;
  index: number;
  role: string;
  template: string;
  headline: string;
  narration: string;
  caption: string;
  startSec: number;
  durationSec: number;
}

export interface ExplainerScript {
  title: string;
  hook?: string;
  takeaway?: string;
  totalEstimatedSec?: number;
  wasTrimmed?: boolean;
  scenes?: Array<{
    role?: string;
    headline?: string;
    narration: string;
    visualCue?: string;
    estimatedSec?: number;
  }>;
}

export interface ExplainerQaReport {
  passed: boolean;
  error?: string | null;
  checks?: Array<{ name: string; passed: boolean; detail?: string }>;
  metadata?: {
    durationSec?: number;
    width?: number;
    height?: number;
    videoCodec?: string;
    audioCodec?: string;
    sizeBytes?: number;
    aspectRatio?: string;
  };
}

export interface ExplainerProductionSummary {
  title: string;
  domain: ExplainerDomain;
  language: ExplainerLanguage;
  aspectRatio: ExplainerAspectRatio;
  animationEngine: string;
  scenesCount: number;
  durationSec: number;
  resolution: string;
  codecs: string;
  voicePersona: string;
  voiceEngine: string;
  fileSizeKb: number;
}

export interface ExplainerJob {
  jobId: string;
  status: ExplainerJobStatus;
  stage: string;
  stageIndex: number;
  totalStages: number;
  progressPct: number;
  statusMessage: string;
  error: string | null;
  createdAtIso: string;
  completedAtIso: string | null;
  productionSummary: ExplainerProductionSummary | null;
  intent: {
    topic?: string;
    domain?: ExplainerDomain;
    language?: ExplainerLanguage;
    aspectRatio?: ExplainerAspectRatio;
    audienceLevel?: string;
    narrationStyle?: string;
    narrationStyleLabel?: string;
    voicePersonaId?: string;
  } | null;
  research: {
    keyFacts?: string[];
    coreConcepts?: string[];
    sourceNote?: string;
  } | null;
  script: ExplainerScript | null;
  storyboard: {
    id: string;
    title: string;
    summaryLine: string;
    domain: ExplainerDomain;
    engineSelected: string;
    language: ExplainerLanguage;
    aspectRatio: ExplainerAspectRatio;
    totalDurationSec: number;
    scenes: ExplainerStoryboardSceneSummary[];
  } | null;
  qaReport: ExplainerQaReport | null;
  voiceMeta: {
    personaId: string;
    personaName: string;
    engine: string;
    modelUsed: string;
    language: ExplainerLanguage;
    styleLabel?: string;
  } | null;
  videoUrl: string | null;
  downloadUrl: string | null;
  captionsUrl: string | null;
  credits: ExplainerCredits;
  completionReceipt: string | null;
}

export interface CreateExplainerJobInput {
  topic: string;
  documentText?: string;
  language?: ExplainerLanguage;
  aspectRatio: ExplainerAspectRatio;
  narrationStyle: ExplainerNarrationStyle;
  voicePersonaId: string;
  qualityTier: ExplainerQualityTier;
  quality: ExplainerQuality;
  clientRequestId: string;
  firestoreUsed?: number;
  entitlementToken?: string;
}
