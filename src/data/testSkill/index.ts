import type { SubjectId } from '../../types/studyverse';
import { CHAPTER_PYQ_ANALYSES, SUBJECT_PYQ_OVERVIEWS } from './pyqAnalysis';
import type { ChapterPyqAnalysis, SubjectPyqOverview, TestSkillQuestion } from './types';

export * from './types';
export { CHAPTER_PYQ_ANALYSES, SUBJECT_PYQ_OVERVIEWS };

export const TEST_SKILL_XP_PER_CORRECT = 5;
export const TEST_SKILL_QUESTIONS_PER_CHAPTER = 20;
export const TEST_SKILL_MAX_CHAPTER_XP =
  TEST_SKILL_QUESTIONS_PER_CHAPTER * TEST_SKILL_XP_PER_CORRECT;
export const TEST_SKILL_TOTAL_CHAPTERS = 49;
export const TEST_SKILL_TOTAL_QUESTIONS =
  TEST_SKILL_TOTAL_CHAPTERS * TEST_SKILL_QUESTIONS_PER_CHAPTER;
export const TEST_SKILL_TOTAL_MAX_XP =
  TEST_SKILL_TOTAL_QUESTIONS * TEST_SKILL_XP_PER_CORRECT;

const subjectQuizCache = new Map<SubjectId, Record<string, TestSkillQuestion[]>>();

export function getChapterPyqAnalysis(chapterId: string): ChapterPyqAnalysis | undefined {
  return CHAPTER_PYQ_ANALYSES[chapterId];
}

export function getSubjectPyqOverview(subjectId: SubjectId): SubjectPyqOverview {
  return SUBJECT_PYQ_OVERVIEWS[subjectId];
}

export async function loadSubjectTestSkill(
  subjectId: SubjectId,
): Promise<Record<string, TestSkillQuestion[]>> {
  const cached = subjectQuizCache.get(subjectId);
  if (cached) return cached;

  let merged: Record<string, TestSkillQuestion[]> = {};

  if (subjectId === 'maths') {
    const [p1, p2] = await Promise.all([
      import('./mathsQuizzesPart1'),
      import('./mathsQuizzesPart2'),
    ]);
    merged = {
      ...p1.MATHS_QUIZZES_PART_1,
      ...p2.MATHS_QUIZZES_PART_2,
    };
  } else if (subjectId === 'science') {
    const [p1, p2a, p2b] = await Promise.all([
      import('./scienceQuizzesPart1'),
      import('./scienceQuizzesPart2a'),
      import('./scienceQuizzesPart2b'),
    ]);
    merged = {
      ...p1.SCIENCE_QUIZZES_PART1,
      ...p2a.SCIENCE_QUIZZES_PART2A,
      ...p2b.SCIENCE_QUIZZES_PART2B,
    };
  } else {
    const [p1a, p1b, p2a, p2b, p2c, p3a, p3b] = await Promise.all([
      import('./sstQuizzesPart1a'),
      import('./sstQuizzesPart1b'),
      import('./sstQuizzesPart2a'),
      import('./sstQuizzesPart2b'),
      import('./sstQuizzesPart2c'),
      import('./sstQuizzesPart3a'),
      import('./sstQuizzesPart3b'),
    ]);
    merged = {
      ...p1a.SST_QUIZZES_PART1A,
      ...p1b.SST_QUIZZES_PART1B,
      ...p2a.SST_QUIZZES_PART2A,
      ...p2b.SST_QUIZZES_PART2B,
      ...p2c.SST_QUIZZES_PART2C,
      ...p3a.SST_QUIZZES_PART3A,
      ...p3b.SST_QUIZZES_PART3B,
    };
  }

  subjectQuizCache.set(subjectId, merged);
  return merged;
}

export async function loadChapterTestSkill(
  subjectId: SubjectId,
  chapterId: string,
): Promise<TestSkillQuestion[]> {
  const subjectBank = await loadSubjectTestSkill(subjectId);
  return subjectBank[chapterId] || [];
}
