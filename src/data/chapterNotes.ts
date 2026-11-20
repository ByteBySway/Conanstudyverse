import type { ChapterNotesData } from '../types/studyverse';
import { MATHS_NOTES } from './notesMaths';
import { SCIENCE_NOTES } from './notesScience';
import { SOCIAL_SCIENCE_NOTES } from './notesSst';

export const CHAPTER_NOTES_MAP: Record<string, ChapterNotesData> = {
  ...MATHS_NOTES,
  ...SCIENCE_NOTES,
  ...SOCIAL_SCIENCE_NOTES,
};

export function getChapterNotes(chapterId: string): ChapterNotesData | null {
  return CHAPTER_NOTES_MAP[chapterId] ?? null;
}
