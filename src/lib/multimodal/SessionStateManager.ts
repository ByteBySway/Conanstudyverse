import type { QuantumVectorTelemetry } from './QuantumVectorEngine';
import type { NeuroPerformanceProfile } from './RealtimeVoiceEngine';
import type {
  CaptureSourceKind,
  CompletedExplanationRecord,
  LiveConnectionState,
  LiveDiagramPayload,
  LivePlanExecution,
  NeuroAgentState,
  NeuroOperationMode,
  ScreenAnnotation,
  SensitiveActionPrompt,
  TranscriptEntry,
} from './types';

export interface LiveSessionSnapshot {
  connectionState: LiveConnectionState;
  agentState: NeuroAgentState;
  operationMode: NeuroOperationMode;
  performanceProfile: NeuroPerformanceProfile;
  lastLatencyMs: number | null;
  instantActionsCount: number;
  vectorStats: QuantumVectorTelemetry | null;
  statusDetail: string;
  sourceKind: CaptureSourceKind;
  isSharing: boolean;
  isPaused: boolean;
  isMuted: boolean;
  isAiSpeaking: boolean;
  micLevel: number;
  framesSent: number;
  interimVoiceText: string;
  lastCommandLabel: string;
  escArmCount: 0 | 1;
  activePlan: LivePlanExecution | null;
  activeAnnotations: ScreenAnnotation[];
  activeDiagram: LiveDiagramPayload | null;
  transcript: TranscriptEntry[];
  timeline: CompletedExplanationRecord[];
  replayingRecordId: string | null;
  pendingConfirmations: SensitiveActionPrompt[];
  startedAt: number | null;
  errorMessage: string | null;
}

type StateListener = (snapshot: LiveSessionSnapshot) => void;

const INITIAL_SNAPSHOT: LiveSessionSnapshot = {
  connectionState: 'idle',
  agentState: 'IDLE',
  operationMode: 'live',
  performanceProfile: 'turbo',
  lastLatencyMs: null,
  instantActionsCount: 0,
  vectorStats: null,
  statusDetail: 'Ready to share screen or camera',
  sourceKind: 'screen',
  isSharing: false,
  isPaused: false,
  isMuted: false,
  isAiSpeaking: false,
  micLevel: 0,
  framesSent: 0,
  interimVoiceText: '',
  lastCommandLabel: '',
  escArmCount: 0,
  activePlan: null,
  activeAnnotations: [],
  activeDiagram: null,
  transcript: [],
  timeline: [],
  replayingRecordId: null,
  pendingConfirmations: [],
  startedAt: null,
  errorMessage: null,
};

/**
 * SessionStateManager maintains the authoritative client state snapshot for
 * CONAN NEURO Live Desktop Intelligence, including active annotations,
 * transcript, completed explanation timeline (for replay/rewind), and
 * sensitive-action confirmation queue.
 */
export class SessionStateManager {
  private state: LiveSessionSnapshot = { ...INITIAL_SNAPSHOT };
  private listeners = new Set<StateListener>();

  getSnapshot(): LiveSessionSnapshot {
    return this.state;
  }

  subscribe(listener: StateListener): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(next: Partial<LiveSessionSnapshot>): void {
    this.state = { ...this.state, ...next };
    for (const listener of this.listeners) {
      listener(this.state);
    }
  }

  setConnectionState(connectionState: LiveConnectionState, statusDetail?: string): void {
    this.emit({
      connectionState,
      statusDetail: statusDetail ?? this.state.statusDetail,
      errorMessage: connectionState === 'error' ? statusDetail || this.state.errorMessage : null,
      startedAt:
        connectionState === 'live' && !this.state.startedAt
          ? Date.now()
          : connectionState === 'idle' || connectionState === 'stopped'
            ? null
            : this.state.startedAt,
    });
  }

  setAgentState(agentState: NeuroAgentState, statusDetail?: string): void {
    this.emit({
      agentState,
      statusDetail: statusDetail ?? this.state.statusDetail,
    });
  }

  setInterimVoiceText(interimVoiceText: string): void {
    if (this.state.interimVoiceText === interimVoiceText) return;
    this.emit({ interimVoiceText });
  }

  setLastCommandLabel(lastCommandLabel: string): void {
    this.emit({ lastCommandLabel });
  }

  setOperationMode(operationMode: NeuroOperationMode): void {
    const label =
      operationMode === 'dry_run'
        ? 'Dry-Run mode — plans wait for approval'
        : operationMode === 'guide'
          ? 'Guide mode — highlights and explains'
          : 'Live mode — full-duplex voice & vision';
    this.emit({ operationMode, statusDetail: label });
  }

  setPerformanceProfile(performanceProfile: NeuroPerformanceProfile): void {
    const label =
      performanceProfile === 'turbo'
        ? 'Turbo speed profile active'
        : performanceProfile === 'detail'
          ? 'High-detail vision profile active'
          : 'Balanced speed profile active';
    this.emit({ performanceProfile, statusDetail: label });
  }

  recordLatencyMs(latencyMs: number): void {
    if (!Number.isFinite(latencyMs) || latencyMs <= 0) return;
    this.emit({ lastLatencyMs: Math.round(latencyMs) });
  }

  incrementInstantActions(): void {
    this.emit({ instantActionsCount: this.state.instantActionsCount + 1 });
  }

  setVectorStats(vectorStats: QuantumVectorTelemetry | null): void {
    this.emit({ vectorStats });
  }

  setEscArmCount(escArmCount: 0 | 1): void {
    if (this.state.escArmCount === escArmCount) return;
    this.emit({ escArmCount });
  }

  setActivePlan(activePlan: LivePlanExecution | null): void {
    this.emit({ activePlan });
  }

  advanceActivePlanStep(): void {
    const plan = this.state.activePlan;
    if (!plan || plan.awaitingApproval || plan.completedAt) return;
    const activeIdx = plan.steps.findIndex((s) => s.status === 'active');
    if (activeIdx === -1) {
      const nextPending = plan.steps.findIndex((s) => s.status === 'pending' || s.status === 'preview');
      if (nextPending === -1) return;
      const steps = plan.steps.map((s, i) => ({
        ...s,
        status: i === nextPending ? ('active' as const) : s.status,
      }));
      this.emit({ activePlan: { ...plan, startedAt: plan.startedAt ?? Date.now(), steps } });
      return;
    }
    if (activeIdx >= plan.steps.length - 1) return;
    const steps = plan.steps.map((s, i) => {
      if (i <= activeIdx) return { ...s, status: 'done' as const };
      if (i === activeIdx + 1) return { ...s, status: 'active' as const };
      return s;
    });
    this.emit({ activePlan: { ...plan, steps } });
  }

  completeActivePlan(): void {
    const plan = this.state.activePlan;
    if (!plan || plan.awaitingApproval || plan.completedAt) return;
    const steps = plan.steps.map((s) =>
      s.status === 'cancelled' ? s : { ...s, status: 'done' as const },
    );
    this.emit({ activePlan: { ...plan, steps, completedAt: Date.now() } });
  }

  cancelActivePlan(): void {
    const plan = this.state.activePlan;
    if (!plan) return;
    const steps = plan.steps.map((s) =>
      s.status === 'done' ? s : { ...s, status: 'cancelled' as const },
    );
    this.emit({
      activePlan: { ...plan, awaitingApproval: false, steps, completedAt: Date.now() },
    });
  }

  setSourceKind(sourceKind: CaptureSourceKind): void {
    this.emit({ sourceKind });
  }

  setSharing(isSharing: boolean): void {
    this.emit({ isSharing });
  }

  setPaused(isPaused: boolean): void {
    const nextAgent: NeuroAgentState = isPaused
      ? 'IDLE'
      : this.state.isAiSpeaking
        ? 'SPEAKING'
        : this.state.isSharing && !this.state.isMuted
          ? 'LISTENING'
          : 'IDLE';
    this.emit({
      isPaused,
      agentState: nextAgent,
      connectionState: isPaused ? 'paused' : this.state.isSharing ? 'live' : this.state.connectionState,
      statusDetail: isPaused ? 'Screen sharing paused' : 'Live screen context active',
    });
  }

  setMuted(isMuted: boolean): void {
    const nextAgent: NeuroAgentState =
      this.state.isAiSpeaking
        ? 'SPEAKING'
        : this.state.connectionState === 'live' && !this.state.isPaused && !isMuted
          ? 'LISTENING'
          : this.state.agentState === 'LISTENING' && isMuted
            ? 'IDLE'
            : this.state.agentState;
    this.emit({ isMuted, agentState: nextAgent });
  }

  setAiSpeaking(isAiSpeaking: boolean): void {
    let nextAgent = this.state.agentState;
    if (isAiSpeaking) {
      nextAgent = 'SPEAKING';
    } else if (this.state.agentState === 'SPEAKING') {
      nextAgent =
        this.state.connectionState === 'live' && !this.state.isPaused && !this.state.isMuted
          ? 'LISTENING'
          : 'IDLE';
    }
    this.emit({ isAiSpeaking, agentState: nextAgent });
  }

  setMicLevel(micLevel: number): void {
    this.emit({ micLevel });
  }

  incrementFramesSent(serverCount?: number): void {
    this.emit({
      framesSent: typeof serverCount === 'number' ? serverCount : this.state.framesSent + 1,
    });
  }

  addAnnotation(annotation: ScreenAnnotation): void {
    const next = [...this.state.activeAnnotations, annotation].slice(-12);
    this.emit({ activeAnnotations: next });
  }

  setAnnotations(annotations: ScreenAnnotation[]): void {
    this.emit({ activeAnnotations: annotations });
  }

  clearAnnotations(scope: 'all' | 'last'): void {
    if (scope === 'last') {
      this.emit({ activeAnnotations: this.state.activeAnnotations.slice(0, -1) });
      return;
    }
    this.emit({ activeAnnotations: [] });
  }

  setDiagram(diagram: LiveDiagramPayload | null): void {
    this.emit({ activeDiagram: diagram });
  }

  appendTranscript(role: TranscriptEntry['role'], text: string, epoch: number, final: boolean): void {
    const clean = text;
    if (!clean) return;
    const prev = this.state.transcript;
    const last = prev[prev.length - 1];

    // Merge consecutive partial chunks from the same speaker & epoch
    if (last && last.role === role && last.epoch === epoch && !last.final) {
      const updated = [...prev];
      updated[updated.length - 1] = {
        ...last,
        text: `${last.text}${clean}`,
        final,
        ts: Date.now(),
      };
      this.emit({ transcript: updated.slice(-60) });
      return;
    }

    const entry: TranscriptEntry = {
      id: `tr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      role,
      text: clean,
      ts: Date.now(),
      epoch,
      final,
    };
    this.emit({ transcript: [...prev, entry].slice(-60) });
  }

  finalizeLastTranscript(role: TranscriptEntry['role']): void {
    const prev = this.state.transcript;
    if (prev.length === 0) return;
    const last = prev[prev.length - 1];
    if (last.role === role && !last.final) {
      const updated = [...prev];
      updated[updated.length - 1] = { ...last, final: true };
      this.emit({ transcript: updated });
    }
  }

  pushCompletedExplanation(record: CompletedExplanationRecord): void {
    this.emit({
      timeline: [record, ...this.state.timeline].slice(0, 24),
    });
  }

  enterReplay(record: CompletedExplanationRecord): void {
    this.emit({
      replayingRecordId: record.id,
      activeAnnotations: record.annotations.map((a) => ({ ...a, active: true })),
      activeDiagram: record.diagram,
    });
  }

  exitReplay(): void {
    this.emit({ replayingRecordId: null });
  }

  enqueueConfirmation(prompt: SensitiveActionPrompt): void {
    this.emit({
      pendingConfirmations: [...this.state.pendingConfirmations, prompt],
    });
  }

  resolveConfirmation(id: string): void {
    this.emit({
      pendingConfirmations: this.state.pendingConfirmations.filter((p) => p.id !== id),
    });
  }

  setError(message: string): void {
    this.emit({
      connectionState: 'error',
      agentState: 'ERROR',
      statusDetail: message,
      errorMessage: message,
    });
  }

  resetForStop(): void {
    this.emit({
      connectionState: 'stopped',
      agentState: 'IDLE',
      statusDetail: 'Session ended',
      isSharing: false,
      isPaused: false,
      isAiSpeaking: false,
      micLevel: 0,
      interimVoiceText: '',
      lastCommandLabel: '',
      escArmCount: 0,
      activePlan: null,
      vectorStats: null,
      pendingConfirmations: [],
      startedAt: null,
    });
  }
}
