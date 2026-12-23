import type { AnimationEvent, BoardStep, ClassroomLesson } from './types';

export interface SceneValidationIssue {
  stepId?: string;
  severity: 'error' | 'warning';
  message: string;
}

export interface SceneValidationResult {
  ok: boolean;
  lesson: ClassroomLesson;
  issues: SceneValidationIssue[];
  totalScenes: number;
  totalElements: number;
  totalEvents: number;
  estimatedTotalSeconds: number;
}

/**
 * Estimates natural narration duration (seconds) for a spoken segment at 1x speed.
 */
export function estimateSegmentDurationSec(spokenText: string, speed = 1): number {
  const words = spokenText.trim().split(/\s+/).filter(Boolean).length;
  const safeSpeed = Math.max(0.75, Math.min(1.5, speed || 1));
  // ~2.6 words/sec matches natural Indian Hinglish tutor cadence with pauses
  return Math.max(2.5, (words / 2.6) / safeSpeed);
}

/**
 * Validates and normalizes a ClassroomLesson before playback:
 * - Every narration segment has at least one valid visual element reference.
 * - Every AnimationEvent is clamped to [0, 1] with startRatio < endRatio.
 * - No dangling targetIds referencing missing elements (auto-repairs warnings).
 * - Captions match spokenText cleanly with normalized whitespace.
 * - Returns ok: false if required scenes or visual assets are missing so playback pauses cleanly.
 */
export function validateAndNormalizeLesson(rawLesson: ClassroomLesson): SceneValidationResult {
  const issues: SceneValidationIssue[] = [];
  const elements = Array.isArray(rawLesson.elements) ? rawLesson.elements : [];
  const elementIdSet = new Set(elements.map((e) => e.id));

  // Collect all valid diagram/bio/geo node IDs & edge keys so events targeting sub-nodes validate cleanly
  const subTargetSet = new Set<string>();
  for (const el of elements) {
    if (el.kind === 'diagram') {
      el.nodes.forEach((n) => subTargetSet.add(n.id));
      el.edges.forEach((edge) => subTargetSet.add(`${edge.from}->${edge.to}`));
    } else if (el.kind === 'bio_structure') {
      el.parts.forEach((p) => subTargetSet.add(p.id));
    } else if (el.kind === 'geo_map') {
      el.markers.forEach((m) => subTargetSet.add(m.id));
      el.routes?.forEach((r) => subTargetSet.add(`${r.from}->${r.to}`));
    }
  }

  if (elements.length === 0) {
    issues.push({
      severity: 'error',
      message: 'No visual elements exist in this lesson. Presentation paused until visuals are ready.',
    });
  }

  const rawSteps = Array.isArray(rawLesson.steps) ? rawLesson.steps : [];
  if (rawSteps.length === 0) {
    issues.push({
      severity: 'error',
      message: 'No narration scenes found for this lesson.',
    });
  }

  let totalEvents = 0;
  let estimatedTotalSeconds = 0;

  const normalizedSteps: BoardStep[] = rawSteps.map((step, sIdx) => {
    const cleanText = String(step.spokenText || '').replace(/\s+/g, ' ').trim();
    if (!cleanText) {
      issues.push({
        stepId: step.id,
        severity: 'error',
        message: `Scene ${sIdx + 1} (${step.heading || 'Untitled'}) is missing narration text.`,
      });
    }

    const validElementIds = (step.elementIds || []).filter((id) => elementIdSet.has(id));
    if (validElementIds.length !== (step.elementIds || []).length) {
      issues.push({
        stepId: step.id,
        severity: 'warning',
        message: `Scene ${sIdx + 1} referenced a missing visual element; removed dangling link.`,
      });
    }

    if (validElementIds.length === 0) {
      issues.push({
        stepId: step.id,
        severity: 'error',
        message: `Scene ${sIdx + 1} (${step.heading || 'Untitled'}) has no linked visual element.`,
      });
    }

    // Validate & clamp animation events to guarantee non-inverted timing and zero invalid targets
    let normalizedEvents: AnimationEvent[];
    if (Array.isArray(step.events) && step.events.length > 0) {
      normalizedEvents = step.events
        .map((ev, eIdx) => {
          const startRatio = Math.max(0, Math.min(0.95, Number.isFinite(ev.startRatio) ? ev.startRatio : 0));
          const rawEnd = Number.isFinite(ev.endRatio) ? ev.endRatio : 1;
          const endRatio = Math.max(startRatio + 0.05, Math.min(1, rawEnd));
          return {
            ...ev,
            id: ev.id || `ev_${step.id}_${eIdx}`,
            speechSegmentId: step.id,
            startRatio,
            endRatio,
          };
        })
        .filter((ev) => {
          const validTarget = elementIdSet.has(ev.targetId) || subTargetSet.has(ev.targetId);
          if (!validTarget) {
            issues.push({
              stepId: step.id,
              severity: 'warning',
              message: `Skipped event "${ev.id}" targeting unknown visual "${ev.targetId}".`,
            });
          }
          return validTarget;
        })
        .sort((a, b) => a.startRatio - b.startRatio);
    } else {
      // Auto-build sequential, non-premature reveal events aligned evenly to narration length
      const count = Math.max(1, validElementIds.length);
      const slice = 1 / count;
      normalizedEvents = validElementIds.map((targetId, idx) => ({
        id: `auto_${step.id}_${idx}`,
        speechSegmentId: step.id,
        startRatio: +(idx * slice).toFixed(3),
        endRatio: +Math.min(1, (idx + 1) * slice).toFixed(3),
        targetId,
        action: idx === 0 ? 'reveal' : 'highlight',
      }));
    }

    // Ensure every element listed in validElementIds is explicitly revealed by the end of its narration segment
    const coveredTargets = new Set(normalizedEvents.map((ev) => ev.targetId));
    validElementIds.forEach((elId, idx) => {
      if (!coveredTargets.has(elId)) {
        const startRatio = Math.min(0.75, idx * 0.25);
        normalizedEvents.push({
          id: `ensure_${step.id}_${idx}`,
          speechSegmentId: step.id,
          startRatio,
          endRatio: 1,
          targetId: elId,
          action: 'reveal',
        });
      }
    });
    normalizedEvents.sort((a, b) => a.startRatio - b.startRatio);

    totalEvents += normalizedEvents.length;
    estimatedTotalSeconds += estimateSegmentDurationSec(cleanText, 1);

    return {
      ...step,
      heading: step.heading?.trim() || `Scene ${sIdx + 1}`,
      spokenText: cleanText,
      elementIds: validElementIds,
      events: normalizedEvents,
    };
  });

  const hasFatalError = issues.some((i) => i.severity === 'error');

  return {
    ok: !hasFatalError,
    lesson: {
      ...rawLesson,
      elements,
      steps: normalizedSteps,
    },
    issues,
    totalScenes: normalizedSteps.length,
    totalElements: elements.length,
    totalEvents,
    estimatedTotalSeconds: Math.round(estimatedTotalSeconds),
  };
}
