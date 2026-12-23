import { evaluateStepTimeline, type ActiveTimelineState } from '../classroom/animationTimeline';
import {
  estimateSegmentDurationSec,
  validateAndNormalizeLesson,
  type SceneValidationIssue,
  type SceneValidationResult,
} from '../classroom/sceneValidator';
import type { BoardStep, ClassroomLesson } from '../classroom/types';

export interface SceneTimeWindow {
  stepIndex: number;
  stepId: string;
  heading: string;
  startSec: number;
  endSec: number;
  durationSec: number;
  spokenText: string;
  elementIds: string[];
  ready: boolean;
}

export interface LessonTimelineMap {
  windows: SceneTimeWindow[];
  totalDurationSec: number;
}

export interface TimelineCursor {
  stepIndex: number;
  progressRatio: number; // 0..1 within step
  globalTimeSec: number;
}

/**
 * Formats seconds as mm:ss (e.g. 01:08).
 */
export function formatTimestamp(seconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Builds deterministic start/end timestamps for every scene in a lesson so
 * narration, captions, visual elements, and rewind/forward share one clock.
 */
export function buildLessonTimelineMap(
  lesson: ClassroomLesson,
  speed = 1,
): LessonTimelineMap {
  const elementIdSet = new Set(lesson.elements.map((e) => e.id));
  let cursorSec = 0;
  const windows: SceneTimeWindow[] = lesson.steps.map((step, stepIndex) => {
    const durationSec = estimateSegmentDurationSec(step.spokenText, speed);
    const startSec = cursorSec;
    const endSec = +(startSec + durationSec).toFixed(2);
    cursorSec = endSec;
    const ready =
      Boolean(step.spokenText.trim()) &&
      step.elementIds.length > 0 &&
      step.elementIds.every((id) => elementIdSet.has(id));

    return {
      stepIndex,
      stepId: step.id,
      heading: step.heading,
      startSec: +startSec.toFixed(2),
      endSec,
      durationSec: +durationSec.toFixed(2),
      spokenText: step.spokenText,
      elementIds: step.elementIds,
      ready,
    };
  });

  return {
    windows,
    totalDurationSec: +cursorSec.toFixed(2),
  };
}

/**
 * Converts a (stepIndex, progressRatio) pair to an exact global lesson timestamp in seconds.
 */
export function sceneProgressToGlobalSec(
  map: LessonTimelineMap,
  stepIndex: number,
  progressRatio: number,
): number {
  const win = map.windows[stepIndex];
  if (!win) return 0;
  const clamped = Math.max(0, Math.min(1, Number.isFinite(progressRatio) ? progressRatio : 0));
  return +(win.startSec + win.durationSec * clamped).toFixed(2);
}

/**
 * Converts an arbitrary global timestamp (seconds) back into the exact
 * (stepIndex, progressRatio) so rewind/forward restores audio, captions,
 * diagrams, and animation state together.
 */
export function globalSecToSceneCursor(
  map: LessonTimelineMap,
  targetGlobalSec: number,
): TimelineCursor {
  if (!map.windows.length) {
    return { stepIndex: 0, progressRatio: 0, globalTimeSec: 0 };
  }
  const clampedSec = Math.max(0, Math.min(map.totalDurationSec, targetGlobalSec));
  for (let i = 0; i < map.windows.length; i += 1) {
    const win = map.windows[i];
    const isLast = i === map.windows.length - 1;
    if (clampedSec < win.endSec || isLast) {
      const localOffset = Math.max(0, clampedSec - win.startSec);
      const ratio =
        win.durationSec > 0 ? Math.max(0, Math.min(1, localOffset / win.durationSec)) : 0;
      return {
        stepIndex: i,
        progressRatio: +ratio.toFixed(4),
        globalTimeSec: +clampedSec.toFixed(2),
      };
    }
  }
  const last = map.windows[map.windows.length - 1];
  return {
    stepIndex: last.stepIndex,
    progressRatio: 1,
    globalTimeSec: last.endSec,
  };
}

/**
 * Steps the timeline backward or forward by deltaSec (e.g. -10s rewind / +10s forward).
 */
export function offsetTimelineCursor(
  map: LessonTimelineMap,
  currentStepIndex: number,
  currentProgressRatio: number,
  deltaSec: number,
): TimelineCursor {
  const currentSec = sceneProgressToGlobalSec(map, currentStepIndex, currentProgressRatio);
  return globalSecToSceneCursor(map, currentSec + deltaSec);
}

/**
 * Checks whether a single scene has all required assets ready before playing it.
 */
export function isSceneReady(step: BoardStep | undefined, lesson: ClassroomLesson | null): boolean {
  if (!step || !lesson) return false;
  if (!step.spokenText.trim() || !step.elementIds.length) return false;
  const ids = new Set(lesson.elements.map((e) => e.id));
  return step.elementIds.every((id) => ids.has(id));
}

export const TimelineSynchronizationEngine = {
  validateLesson: validateAndNormalizeLesson,
  buildMap: buildLessonTimelineMap,
  evaluateScene: evaluateStepTimeline,
  sceneToGlobalSec: sceneProgressToGlobalSec,
  globalSecToCursor: globalSecToSceneCursor,
  offsetCursor: offsetTimelineCursor,
  isSceneReady,
  formatTimestamp,
} as const;

export type { ActiveTimelineState, SceneValidationIssue, SceneValidationResult };
