import type {
  CaptureSourceKind,
  CompletedExplanationRecord,
  LiveConnectionState,
  LiveDiagramPayload,
  NeuroAgentState,
  ScreenAnnotation,
  SensitiveActionPrompt,
  TranscriptEntry,
} from './types';

export interface LiveSessionSnapshot {
  connectionState: LiveConnectionState;
  agentState: NeuroAgentState;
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
      pendingConfirmations: [],
      startedAt: null,
    });
  }
}
