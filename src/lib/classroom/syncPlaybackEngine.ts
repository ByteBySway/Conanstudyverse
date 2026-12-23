import {
  createHybridTtsEngine,
  prefetchNeuralTts,
  type TtsEngine,
} from '../neuro/voiceEngines';
import type { BoardStep, ClassroomLanguage } from './types';

export interface SyncPlaybackCallbacks {
  onStepChange: (stepIndex: number, step: BoardStep, progress: number) => void;
  onEngineLabel: (label: string) => void;
  onStateChange: (playing: boolean) => void;
  onComplete: () => void;
}

export interface SyncResumeSnapshot {
  stepIndex: number;
  heading: string;
  progressRatio: number;
}

export interface SyncPlaybackController {
  playFrom: (
    steps: BoardStep[],
    startIndex: number,
    options: {
      language: ClassroomLanguage;
      presetId: string;
      preferNeural: boolean;
      playbackRate?: number;
      startProgressRatio?: number;
    },
    callbacks: SyncPlaybackCallbacks,
  ) => void;
  interrupt: () => SyncResumeSnapshot | null;
  setPlaybackRate: (rate: number) => void;
  isPlaying: () => boolean;
  getResumeSnapshot: () => SyncResumeSnapshot | null;
  clearResume: () => void;
}

export function createSyncPlaybackController(): SyncPlaybackController {
  let tts: TtsEngine | null = null;
  let playing = false;
  let runToken = 0;
  let lastSnapshot: SyncResumeSnapshot | null = null;

  const ensureTts = () => {
    if (!tts) tts = createHybridTtsEngine();
    return tts;
  };

  const interrupt = (): SyncResumeSnapshot | null => {
    runToken += 1;
    playing = false;
    tts?.stop();
    return lastSnapshot;
  };

  const playFrom = (
    steps: BoardStep[],
    startIndex: number,
    options: {
      language: ClassroomLanguage;
      presetId: string;
      preferNeural: boolean;
      playbackRate?: number;
      startProgressRatio?: number;
    },
    callbacks: SyncPlaybackCallbacks,
  ) => {
    interrupt();
    if (!steps.length) {
      callbacks.onComplete();
      return;
    }

    const myToken = runToken;
    playing = true;
    callbacks.onStateChange(true);

    const safeStart = Math.max(0, Math.min(startIndex, steps.length - 1));
    const initialRatio = Math.max(
      0,
      Math.min(0.98, Number.isFinite(options.startProgressRatio) ? Number(options.startProgressRatio) : 0),
    );

    const runStep = async (index: number, startRatio: number) => {
      if (myToken !== runToken) return;
      if (index >= steps.length) {
        playing = false;
        lastSnapshot = null;
        callbacks.onStateChange(false);
        callbacks.onComplete();
        return;
      }

      const step = steps[index];
      lastSnapshot = { stepIndex: index, heading: step.heading, progressRatio: startRatio };
      callbacks.onStepChange(index, step, startRatio);

      // Look-ahead prefetch next step audio in parallel so transitions feel instantaneous
      if (options.preferNeural && index + 1 < steps.length) {
        void prefetchNeuralTts({
          text: steps[index + 1].spokenText,
          language: options.language,
          presetId: options.presetId,
        });
      }

      await new Promise<void>((resolve) => {
        let finished = false;
        const done = () => {
          if (finished) return;
          finished = true;
          resolve();
        };

        void ensureTts().speak({
          text: step.spokenText,
          language: options.language,
          preferNeural: options.preferNeural,
          presetId: options.presetId,
          playbackRate: options.playbackRate ?? 1,
          startRatio,
          onEngineUsed: (_kind, label) => {
            if (myToken === runToken) callbacks.onEngineLabel(label);
          },
          onProgress: (ratio) => {
            if (myToken === runToken) {
              lastSnapshot = { stepIndex: index, heading: step.heading, progressRatio: ratio };
              callbacks.onStepChange(index, step, ratio);
            }
          },
          onEnd: done,
          onError: done,
        });
      });

      if (myToken !== runToken) return;
      await new Promise((r) => window.setTimeout(r, 220));
      if (myToken === runToken) {
        void runStep(index + 1, 0);
      }
    };

    void runStep(safeStart, initialRatio);
  };

  return {
    playFrom,
    interrupt,
    setPlaybackRate: (rate: number) => {
      tts?.setPlaybackRate?.(rate);
    },
    isPlaying: () => playing,
    getResumeSnapshot: () => lastSnapshot,
    clearResume: () => {
      lastSnapshot = null;
    },
  };
}
