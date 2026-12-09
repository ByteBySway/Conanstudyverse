import { MIDDLE_SCHOOL_QUIZZES } from './quizCatalogMiddle.js';
import { SENIOR_SCHOOL_QUIZZES } from './quizCatalogSenior.js';
import { EXPANSION_QUIZZES } from './quizCatalogExpansion.js';

export const QUIZ_CLASS_LEVELS = Object.freeze([
  'Class 6',
  'Class 7',
  'Class 8',
  'Class 9',
  'Class 10',
  'Class 11',
  'Class 12',
]);

export const QUIZ_CATEGORIES = Object.freeze([
  'Daily Challenge',
  'Chapter-wise Quiz',
  'Speed Test',
  'Concept Master',
  'PYQ Challenge',
  'Mixed Practice',
  'Weekly Challenge',
]);

export const QUIZ_DIFFICULTIES = Object.freeze(['Easy', 'Medium', 'Hard']);

export const QUIZ_STATUSES = Object.freeze(['published', 'draft', 'unpublished']);

export const FREE_STARTER_COUNT_PER_CLASS = 5;
export const DEFAULT_MAX_ATTEMPTS = 3;
export const FIRST_COMPLETION_STARS = 15;
export const PERFECT_SCORE_BONUS_STARS = 5;

const rawCatalog = [
  ...MIDDLE_SCHOOL_QUIZZES,
  ...SENIOR_SCHOOL_QUIZZES,
  ...EXPANSION_QUIZZES,
];

export const BUILTIN_QUIZ_CATALOG = Object.freeze(
  rawCatalog.map((quiz) =>
    Object.freeze({
      ...quiz,
      source: 'builtin',
      syllabusTag: 'NCERT New Syllabus (2025–26)',
      questionCount: quiz.questions.length,
      createdAtIso: '2026-01-01T00:00:00.000Z',
      updatedAtIso: '2026-01-01T00:00:00.000Z',
      questions: Object.freeze(
        quiz.questions.map((q) =>
          Object.freeze({
            ...q,
            options: Object.freeze([...q.options]),
          }),
        ),
      ),
    }),
  ),
);

export const BUILTIN_QUIZ_MAP = new Map(
  BUILTIN_QUIZ_CATALOG.map((quiz) => [quiz.id, quiz]),
);

/**
 * Strips answer keys & explanations before sending catalog to regular students.
 * Verified admins receive full answer keys for editing/seeding.
 */
export function sanitizeQuizForStudent(quiz, includeAnswerKey = false) {
  return {
    id: quiz.id,
    title: quiz.title,
    description: quiz.description,
    classLevel: quiz.classLevel,
    subject: quiz.subject,
    chapter: quiz.chapter,
    topic: quiz.topic,
    difficulty: quiz.difficulty,
    category: quiz.category,
    isFreeStarter: Boolean(quiz.isFreeStarter),
    starterOrder: quiz.starterOrder ?? null,
    timeLimitSec: quiz.timeLimitSec ?? null,
    maxAttempts: Number(quiz.maxAttempts) || DEFAULT_MAX_ATTEMPTS,
    starReward: Number(quiz.starReward) || FIRST_COMPLETION_STARS,
    perfectBonusStars: Number(quiz.perfectBonusStars) || PERFECT_SCORE_BONUS_STARS,
    status: quiz.status || 'published',
    source: quiz.source || 'builtin',
    syllabusTag: quiz.syllabusTag || 'NCERT New Syllabus (2025–26)',
    uid: quiz.uid || undefined,
    questionCount: Array.isArray(quiz.questions) ? quiz.questions.length : 0,
    integrityHash: quiz.integrityHash || '',
    createdAtIso: quiz.createdAtIso || '2026-01-01T00:00:00.000Z',
    updatedAtIso: quiz.updatedAtIso || '2026-01-01T00:00:00.000Z',
    questions: (quiz.questions || []).map((q, idx) => {
      const base = {
        id: q.id || `q${idx + 1}`,
        prompt: q.prompt,
        options: [...q.options],
      };
      if (includeAnswerKey) {
        return {
          ...base,
          correctIndex: q.correctIndex,
          explanation: q.explanation,
        };
      }
      return base;
    }),
  };
}
