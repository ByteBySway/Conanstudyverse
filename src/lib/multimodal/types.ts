export type CaptureSourceKind = 'screen' | 'camera';

export type LiveConnectionState =
  | 'idle'
  | 'consent'
  | 'connecting'
  | 'live'
  | 'paused'
  | 'reconnecting'
  | 'error'
  | 'stopped';

export type NeuroAgentState =
  | 'IDLE'
  | 'LISTENING'
  | 'THINKING'
  | 'WORKING'
  | 'SPEAKING'
  | 'INTERRUPTED'
  | 'ERROR';

export type NeuroOperationMode = 'guide' | 'dry_run' | 'live';

export type LivePlanStepStatus = 'pending' | 'preview' | 'active' | 'done' | 'cancelled';

export interface LivePlanStep {
  stepNumber: number;
  title: string;
  voiceDirective: string;
  status: LivePlanStepStatus;
}

export interface LivePlanExecution {
  id: string;
  goal: string;
  rawCommand: string;
  outboundPrompt: string;
  intentLabel: string;
  decisionReason: string;
  confidence: number;
  visualKind: string;
  mode: NeuroOperationMode;
  awaitingApproval: boolean;
  requiresConfirmation: boolean;
  hasFreshFrame: boolean;
  steps: LivePlanStep[];
  createdAt: number;
  startedAt?: number;
  completedAt?: number;
}

export type LiveLanguageCode = 'hinglish' | 'en-IN' | 'hi-IN';

export type AnnotationShapeType =
  | 'arrow'
  | 'circle'
  | 'rect'
  | 'highlight'
  | 'pointer'
  | 'callout'
  | 'step_marker';

export type AnnotationColorToken = 'blue' | 'violet' | 'emerald' | 'sky' | 'amber' | 'rose';

export interface ScreenAnnotation {
  id: string;
  type: AnnotationShapeType;
  /** Optional sequential number badge for step_marker annotations */
  stepNumber?: number;
  /** Normalized coordinates (0..1) relative to the visible video frame */
  x: number;
  y: number;
  x2?: number;
  y2?: number;
  w?: number;
  h?: number;
  label?: string;
  color: AnnotationColorToken;
  durationMs: number;
  createdAt: number;
  epoch: number;
  active?: boolean;
}

export interface LiveDiagramPayload {
  id: string;
  kind: 'flowchart' | 'equation' | 'graph' | 'concept';
  title: string;
  summary: string;
  latex?: string;
  items?: string[];
  points?: Array<{ label: string; value: number }>;
  createdAt: number;
  epoch: number;
}

export interface SensitiveActionPrompt {
  id: string;
  callId: string;
  actionTitle: string;
  description: string;
  riskLevel: 'medium' | 'high';
  createdAt: number;
}

export interface TranscriptEntry {
  id: string;
  role: 'user' | 'assistant' | 'system';
  text: string;
  ts: number;
  epoch: number;
  final: boolean;
}

export interface VisionContextSnapshot {
  id: string;
  ts: number;
  diffScore: number;
  width: number;
  height: number;
  sourceKind: CaptureSourceKind;
  /** Compact JPEG data URL kept in memory only for timeline replay/rewind */
  previewDataUrl?: string;
}

export interface CompletedExplanationRecord {
  id: string;
  title: string;
  transcriptText: string;
  userPrompt: string;
  annotations: ScreenAnnotation[];
  diagram: LiveDiagramPayload | null;
  framePreviewDataUrl?: string;
  startedAt: number;
  endedAt: number;
  epoch: number;
}

export interface ConsentDecision {
  sourceKind: CaptureSourceKind;
  screenConsentGranted: boolean;
  micConsentGranted: boolean;
  proactiveVision: boolean;
  language: LiveLanguageCode;
  voiceId: string;
  grantedAt: number;
}

export type MediaPermissionTarget = 'screen' | 'camera' | 'microphone';

export type MediaPermissionState =
  | 'idle'
  | 'prompt'
  | 'requesting'
  | 'granted'
  | 'denied'
  | 'dismissed'
  | 'unavailable'
  | 'in_use'
  | 'insecure_context'
  | 'unsupported'
  | 'policy_blocked'
  | 'error';

export type MediaPermissionErrorKind =
  | 'denied'
  | 'system_denied'
  | 'dismissed'
  | 'unavailable'
  | 'in_use'
  | 'overconstrained'
  | 'insecure_context'
  | 'policy_blocked'
  | 'unsupported'
  | 'invalid_state'
  | 'error';

export interface ClassifiedPermissionError {
  kind: MediaPermissionErrorKind;
  permissionState: MediaPermissionState;
  target: MediaPermissionTarget;
  errorName: string;
  rawMessage: string;
  userMessage: string;
  hint: string;
  retryable: boolean;
}

export interface BrowserCapabilities {
  supportsDisplayCapture: boolean;
  supportsCamera: boolean;
  supportsMicrophone: boolean;
  supportsDocumentPiP: boolean;
  supportsWebSocket: boolean;
  isMobileLike: boolean;
  isSecureContext: boolean;
  isInIframe: boolean;
  protocol: string;
  displayCapturePolicyAllowed: boolean | null;
  micPolicyAllowed: boolean | null;
  cameraPolicyAllowed: boolean | null;
}

export interface OverlayState {
  visible: boolean;
  opacity: number;
  showLabels: boolean;
  clickThrough: boolean;
  pipOpen: boolean;
  pipSupported: boolean;
}

export type ServerToClientWsMessage =
  | { type: 'connected'; path: string; model: string; ts: number }
  | {
      type: 'ready';
      model: string;
      voiceName: string;
      language: string;
      sourceKind: CaptureSourceKind;
      authenticated: boolean;
      maxDurationMs: number;
      proactiveVision: boolean;
      samplingMode?: string;
    }
  | { type: 'audio'; data: string; mimeType: string; epoch: number }
  | { type: 'input_transcript'; text: string; final: boolean; epoch: number }
  | { type: 'output_transcript'; text: string; final: boolean; epoch: number }
  | { type: 'interrupted'; epoch: number; ts: number }
  | { type: 'turn_complete'; epoch: number; ts: number }
  | { type: 'annotation_add'; annotation: ScreenAnnotation }
  | { type: 'annotation_clear'; scope: 'all' | 'last'; epoch: number }
  | { type: 'diagram_show'; diagram: LiveDiagramPayload }
  | { type: 'confirmation_request'; prompt: SensitiveActionPrompt }
  | { type: 'frame_ack'; frameCount: number; framesSkipped?: number; ts: number }
  | { type: 'pong'; ts: number }
  | { type: 'session_closed'; code: number; reason: string }
  | { type: 'error'; code: string; message: string };
