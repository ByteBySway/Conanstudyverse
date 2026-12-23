import {
  buildClassroomPrompt,
  extractClassroomLesson,
  getModeFollowUps,
  stripLessonFence,
} from '../classroom/promptAndParser';
import { validateAndNormalizeLesson } from '../classroom/sceneValidator';
import type { ClassroomLanguage, ClassroomLesson, ClassroomMode } from '../classroom/types';

export interface PlannedLessonResult {
  visibleText: string;
  lesson: ClassroomLesson | null;
  followUps: string[];
  validationIssues: string[];
}

/**
 * System 2 — CONAN NEURO lesson planner facade.
 * Converts user text/voice/document prompts into validated, timestamped visual teaching scenes.
 */
export const NeuroLessonPlanner = {
  buildPrompt(params: {
    userText: string;
    mode: ClassroomMode;
    language: ClassroomLanguage;
    selectedClass: string;
    educationBoard: string;
    forceLesson?: boolean;
    documentContext?: string;
  }): string {
    return buildClassroomPrompt(params);
  },

  stripFence(raw: string): string {
    return stripLessonFence(raw);
  },

  parseAndValidate(rawResponse: string, mode: ClassroomMode): PlannedLessonResult {
    const visibleText = stripLessonFence(rawResponse);
    const extracted = extractClassroomLesson(rawResponse, mode);
    if (!extracted) {
      return {
        visibleText,
        lesson: null,
        followUps: getModeFollowUps(mode, false),
        validationIssues: [],
      };
    }

    const validated = validateAndNormalizeLesson(extracted);
    return {
      visibleText,
      lesson: validated.lesson,
      followUps: getModeFollowUps(mode, validated.ok),
      validationIssues: validated.issues.map((i) => i.message),
    };
  },
} as const;
