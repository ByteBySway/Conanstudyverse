import type {
  CompletedExplanationRecord,
  LiveDiagramPayload,
  ScreenAnnotation,
} from './types';

function deriveExplanationTitle(prompt: string, transcript: string, fallbackIdx: number): string {
  const source = (prompt || transcript || '').trim().replace(/\s+/g, ' ');
  if (!source) return `Explanation ${fallbackIdx}`;
  const clean = source.replace(/^\[INTERRUPT & STEER\]\s*/i, '');
  return clean.length > 56 ? `${clean.slice(0, 53).trim()}…` : clean;
}

/**
 * SpeechSynchronizationEngine correlates live spoken output chunks with
 * active on-screen annotations, diagrams, and completed explanation snapshots
 * so users can replay or rewind any completed multimodal explanation cleanly.
 */
export class SpeechSynchronizationEngine {
  private activeTurnStartedAt = 0;
  private activeUserPrompt = '';
  private activeAssistantBuffer = '';
  private activeTurnAnnotations: ScreenAnnotation[] = [];
  private activeTurnDiagram: LiveDiagramPayload | null = null;
  private activeFramePreview: string | undefined;
  private completedRecords: CompletedExplanationRecord[] = [];
  private maxRecords = 24;

  beginUserPrompt(text: string, framePreview?: string): void {
    this.activeUserPrompt = text.trim();
    if (framePreview) {
      this.activeFramePreview = framePreview;
    }
    if (!this.activeTurnStartedAt) {
      this.activeTurnStartedAt = Date.now();
    }
  }

  registerAssistantText(text: string, framePreview?: string): void {
    if (!this.activeTurnStartedAt) {
      this.activeTurnStartedAt = Date.now();
    }
    if (framePreview && !this.activeFramePreview) {
      this.activeFramePreview = framePreview;
    }
    this.activeAssistantBuffer += text;
  }

  registerAnnotation(annotation: ScreenAnnotation, framePreview?: string): void {
    if (!this.activeTurnStartedAt) {
      this.activeTurnStartedAt = Date.now();
    }
    if (framePreview) {
      this.activeFramePreview = framePreview;
    }
    this.activeTurnAnnotations = [...this.activeTurnAnnotations, { ...annotation, active: true }];
  }

  registerDiagram(diagram: LiveDiagramPayload): void {
    this.activeTurnDiagram = diagram;
  }

  /**
   * Computes which annotations should pulse/highlight given the most recent spoken words.
   * Matches normalized keywords between annotation labels and live speech output.
   */
  markActiveAnnotations(
    annotations: ScreenAnnotation[],
    recentSpokenText: string,
  ): ScreenAnnotation[] {
    const normalizedSpeech = recentSpokenText.toLowerCase();
    return annotations.map((ann, idx) => {
      const labelWords = (ann.label || '')
        .toLowerCase()
        .split(/\s+/)
        .filter((w) => w.length >= 3);
      const matched =
        labelWords.length > 0 && labelWords.some((word) => normalizedSpeech.includes(word));
      // Keep the most recent annotation softly active if no explicit word match yet
      const isLatest = idx === annotations.length - 1;
      return {
        ...ann,
        active: matched || (isLatest && Date.now() - ann.createdAt < 4500),
      };
    });
  }

  finalizeTurn(epoch: number): CompletedExplanationRecord | null {
    const transcriptText = this.activeAssistantBuffer.trim();
    const hasContent =
      transcriptText.length > 0 ||
      this.activeTurnAnnotations.length > 0 ||
      Boolean(this.activeTurnDiagram);

    if (!hasContent) {
      this.clearActiveTurn();
      return null;
    }

    const record: CompletedExplanationRecord = {
      id: `exp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: deriveExplanationTitle(
        this.activeUserPrompt,
        transcriptText,
        this.completedRecords.length + 1,
      ),
      transcriptText,
      userPrompt: this.activeUserPrompt,
      annotations: this.activeTurnAnnotations.map((a) => ({ ...a, active: true })),
      diagram: this.activeTurnDiagram,
      framePreviewDataUrl: this.activeFramePreview,
      startedAt: this.activeTurnStartedAt || Date.now(),
      endedAt: Date.now(),
      epoch,
    };

    this.completedRecords = [record, ...this.completedRecords].slice(0, this.maxRecords);
    this.clearActiveTurn();
    return record;
  }

  abortActiveTurn(): void {
    this.clearActiveTurn();
  }

  getCompletedRecords(): CompletedExplanationRecord[] {
    return [...this.completedRecords];
  }

  clearAll(): void {
    this.completedRecords = [];
    this.clearActiveTurn();
  }

  private clearActiveTurn(): void {
    this.activeTurnStartedAt = 0;
    this.activeUserPrompt = '';
    this.activeAssistantBuffer = '';
    this.activeTurnAnnotations = [];
    this.activeTurnDiagram = null;
    this.activeFramePreview = undefined;
  }
}
