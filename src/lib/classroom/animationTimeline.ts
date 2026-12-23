import type { AnimationEvent, BoardStep } from './types';

export interface ActiveTimelineState {
  highlightedElementIds: Set<string>;
  revealedTargetIds: Set<string>;
  pulsingEdges: Set<string>; // "from->to"
  pointerTargetId: string | null; // active focal element/organelle/node for laser pointer ring
  activeCueLabel: string | null;
  spokenWordIndex: number; // active word index inside step.spokenText for synced captions
  spokenWords: string[];
}

/**
 * Evaluates structured animation events and synchronized captions against the REAL audio
 * segment playback ratio (0..1). Guarantees:
 * - No element appears before its startRatio during active playback.
 * - Visual elements reveal strictly on time with narration.
 * - Active pointer/highlight cue updates deterministically from the single audio clock.
 */
export function evaluateStepTimeline(
  step: BoardStep | undefined,
  spokenRatio: number,
  allPriorSteps: BoardStep[],
): ActiveTimelineState {
  const highlightedElementIds = new Set<string>();
  const revealedTargetIds = new Set<string>();
  const pulsingEdges = new Set<string>();
  let pointerTargetId: string | null = null;
  let activeCueLabel: string | null = null;

  // Reveal everything already covered in earlier completed scenes
  for (const prev of allPriorSteps) {
    prev.elementIds.forEach((id) => revealedTargetIds.add(id));
    prev.events?.forEach((ev) => {
      if (ev.action === 'reveal' || ev.action === 'show_equation') {
        revealedTargetIds.add(ev.targetId);
      }
    });
  }

  if (!step) {
    return {
      highlightedElementIds,
      revealedTargetIds,
      pulsingEdges,
      pointerTargetId,
      activeCueLabel,
      spokenWordIndex: -1,
      spokenWords: [],
    };
  }

  const ratio = Math.max(0, Math.min(1, spokenRatio));
  const spokenWords = step.spokenText.trim().split(/\s+/).filter(Boolean);
  const spokenWordIndex =
    spokenWords.length === 0
      ? -1
      : ratio <= 0
        ? 0
        : Math.min(spokenWords.length - 1, Math.floor(ratio * spokenWords.length));

  const events: AnimationEvent[] = step.events?.length
    ? step.events
    : step.elementIds.map((id, idx) => {
        const span = 1 / Math.max(1, step.elementIds.length);
        return {
          id: `auto_${step.id}_${idx}`,
          speechSegmentId: step.id,
          startRatio: idx * span,
          endRatio: Math.min(1, (idx + 1) * span),
          targetId: id,
          action: 'highlight',
        };
      });

  for (const ev of events) {
    // Strictly prevent premature display before narration reaches ev.startRatio
    const started = ratio >= ev.startRatio;
    const isNow = started && ratio <= ev.endRatio + 0.01;

    if (started) {
      revealedTargetIds.add(ev.targetId);
    }

    if (isNow) {
      if (ev.action === 'pulse_edge') {
        pulsingEdges.add(ev.targetId);
      } else {
        highlightedElementIds.add(ev.targetId);
      }
      if (!pointerTargetId) {
        pointerTargetId = ev.targetId;
      }
      if (ev.label && !activeCueLabel) {
        activeCueLabel = ev.label;
      }
    }
  }

  // Fallback: if between sparse events, highlight the first already-revealed element
  if (highlightedElementIds.size === 0 && ratio > 0) {
    const firstRevealed = step.elementIds.find((id) => revealedTargetIds.has(id));
    if (firstRevealed) {
      highlightedElementIds.add(firstRevealed);
      if (!pointerTargetId) pointerTargetId = firstRevealed;
    }
  }

  // At ratio === 0 (before narration starts), ensure the primary element starts visible smoothly
  if (ratio === 0 && step.elementIds[0]) {
    const earlyEvents = events.filter((e) => e.startRatio === 0);
    if (earlyEvents.length > 0) {
      earlyEvents.forEach((e) => {
        revealedTargetIds.add(e.targetId);
        if (e.action !== 'pulse_edge') highlightedElementIds.add(e.targetId);
        if (!pointerTargetId) pointerTargetId = e.targetId;
        if (e.label && !activeCueLabel) activeCueLabel = e.label;
      });
    } else {
      revealedTargetIds.add(step.elementIds[0]);
      highlightedElementIds.add(step.elementIds[0]);
      pointerTargetId = step.elementIds[0];
    }
  }

  return {
    highlightedElementIds,
    revealedTargetIds,
    pulsingEdges,
    pointerTargetId,
    activeCueLabel,
    spokenWordIndex,
    spokenWords,
  };
}
