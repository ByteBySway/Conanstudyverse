/**
 * Canonical CONAN NEURO modular architecture barrel.
 * Reuses battle-tested Phase 1 Web services without duplication so every
 * layer (vision, voice, intelligence, planner, decision, annotation,
 * interrupt, replay, session state, permissions) remains independent.
 */

export { VisionContextEngine as NeuroLiveVision } from '../multimodal/VisionContextEngine';
export {
  QuantumVectorEngine,
  computeFrameVector,
  cosineDot,
  embedTextQuery,
  hammingDistance64,
  popcount32,
  type QuantumFrameAnalysis,
  type QuantumFrameVector,
  type QuantumVectorTelemetry,
  type ScreenQuadrant,
} from '../multimodal/QuantumVectorEngine';
export { ScreenCaptureService } from '../multimodal/ScreenCaptureService';
export { RealtimeVoiceEngine as NeuroVoiceStream } from '../multimodal/RealtimeVoiceEngine';
export { NeuroIntelligence, type VoiceProviderAdapter, type VoiceProviderId } from './NeuroIntelligence';
export { NeuroPlanner, type NeuroActionPlan, type PlannedExplanationStep } from './NeuroPlanner';
export {
  NeuroDecisionEngine,
  type NeuroDecision,
  type NeuroIntentKind,
  type ScreenTransitionAssessment,
} from './NeuroDecisionEngine';
export {
  computeContainedVideoRect,
  mapAnnotationToViewport,
  pruneExpiredAnnotations,
  ANNOTATION_PALETTES,
} from '../multimodal/AnnotationRenderer';
export { DesktopOverlayService } from '../multimodal/DesktopOverlayService';
export { InterruptController as NeuroInterruptController } from '../multimodal/InterruptController';
export {
  NeuroReplayEngine,
  NEURO_SESSIONS_COLLECTION,
  type NeuroPrivacyPreferences,
  type NeuroRetentionPolicy,
  type SavedNeuroLiveSession,
} from './NeuroReplayEngine';
export {
  SessionStateManager as NeuroSessionManager,
  type LiveSessionSnapshot,
} from '../multimodal/SessionStateManager';
export { PermissionManager as NeuroPermissionManager } from '../multimodal/PermissionManager';
export { SpeechSynchronizationEngine } from '../multimodal/SpeechSynchronizationEngine';
export { PLATFORM_ROADMAP, type OverlayAdapter, type ScreenCaptureAdapter } from './platformAdapters';
export {
  NeuroVoiceCommandRouter,
  parseVoiceCommand,
  type ParsedVoiceCommand,
  type VoiceCommandIntent,
} from './NeuroVoiceCommandRouter';
export {
  WebInWindowNotchAdapter,
  WINDOWS_OVERLAY_IPC_CHANNELS,
  type NotchOverlayHostAdapter,
  type NotchPositionOffset,
  type NotchSnapshotPayload,
} from './NeuroOverlayAdapter';
