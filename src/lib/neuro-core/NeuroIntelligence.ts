import type {
  CaptureSourceKind,
  LiveLanguageCode,
  ServerToClientWsMessage,
} from '../multimodal/types';
import { NeuroDecisionEngine, type NeuroDecision } from './NeuroDecisionEngine';
import { NeuroPlanner, type NeuroActionPlan } from './NeuroPlanner';

export type VoiceProviderId = 'gemini-live-ws' | 'elevenlabs' | 'cartesia' | 'browser-fallback';

/**
 * Replaceable Voice Provider Adapter contract.
 * Keeps CONAN NEURO decoupled from any single realtime audio vendor.
 */
export interface VoiceProviderAdapter {
  readonly id: VoiceProviderId;
  readonly label: string;
  connectAndStart(options: {
    language: LiveLanguageCode;
    voiceId: string;
    sourceKind: CaptureSourceKind;
    proactiveVision: boolean;
    idToken?: string | null;
    enableMic: boolean;
  }): Promise<void>;
  sendVideoFrame(
    base64Jpeg: string,
    tabChanged?: boolean,
    force?: boolean,
    frameHash?: string,
  ): boolean;
  sendText(text: string): boolean;
  sendInterrupt(steerText?: string): void;
  sendContextUpdate(update: {
    language?: LiveLanguageCode;
    sourceKind?: CaptureSourceKind;
    note?: string;
  }): void;
  sendConfirmationResponse(id: string, approved: boolean): void;
  setMicMuted(muted: boolean): void;
  flushPlayback(newEpoch?: number): void;
  stop(): void;
}

export interface NeuroIntelligenceDispatchResult {
  decision: NeuroDecision;
  plan: NeuroActionPlan;
  outboundPrompt: string;
}

/**
 * NeuroIntelligence coordinates the fast NeuroDecisionEngine,
 * high-level NeuroPlanner, and active VoiceProviderAdapter so UI layers
 * remain completely independent from AI model and voice vendor specifics.
 */
export class NeuroIntelligence {
  readonly decisionEngine: NeuroDecisionEngine;
  readonly planner: NeuroPlanner;
  private provider: VoiceProviderAdapter | null = null;
  private activeProviderId: VoiceProviderId = 'gemini-live-ws';
  private lastMessageHandler: ((msg: ServerToClientWsMessage) => void) | null = null;

  constructor(options?: {
    decisionEngine?: NeuroDecisionEngine;
    planner?: NeuroPlanner;
    provider?: VoiceProviderAdapter;
  }) {
    this.decisionEngine = options?.decisionEngine ?? new NeuroDecisionEngine();
    this.planner = options?.planner ?? new NeuroPlanner();
    if (options?.provider) {
      this.provider = options.provider;
      this.activeProviderId = options.provider.id;
    }
  }

  setVoiceProvider(provider: VoiceProviderAdapter): void {
    this.provider = provider;
    this.activeProviderId = provider.id;
  }

  getVoiceProvider(): VoiceProviderAdapter | null {
    return this.provider;
  }

  getActiveProviderId(): VoiceProviderId {
    return this.activeProviderId;
  }

  onMessage(handler: (msg: ServerToClientWsMessage) => void): void {
    this.lastMessageHandler = handler;
  }

  forwardServerMessage(msg: ServerToClientWsMessage): void {
    this.lastMessageHandler?.(msg);
  }

  /**
   * Evaluates a user command via the fast Decision Engine, builds a Planner
   * sequence when needed, and formats the enriched instruction for the live model.
   */
  prepareInstruction(
    userText: string,
    context: { hasActiveScreen: boolean; isAiSpeaking: boolean },
  ): NeuroIntelligenceDispatchResult {
    const decision = this.decisionEngine.classifyUtterance(
      userText,
      context.hasActiveScreen,
      context.isAiSpeaking,
    );
    const plan = this.planner.buildPlan(userText, decision, context.hasActiveScreen);

    const outboundPrompt =
      decision.intent === 'visual_explain' || decision.requiresConfirmation
        ? `${userText.trim()}\n\n${plan.promptInstruction}`
        : userText.trim();

    return { decision, plan, outboundPrompt };
  }
}
