export type JourneyChapterId =
  | 'home'
  | 'story'
  | 'chat'
  | 'study'
  | 'daily-drop'
  | 'duel'
  | 'motion';

export interface JourneyChapter {
  id: JourneyChapterId;
  path: string;
  label: string;
  chapterTag: string;
  storyLine: string;
  nextId: JourneyChapterId;
  ctaLabel: string;
}

export const JOURNEY_CHAPTERS: readonly JourneyChapter[] = [
  {
    id: 'home',
    path: '/',
    label: 'Home',
    chapterTag: 'Origin',
    storyLine: 'A single point of light leaves Earth and travels with you through every study tool.',
    nextId: 'story',
    ctaLabel: 'See how it works',
  },
  {
    id: 'story',
    path: '/story',
    label: 'Story',
    chapterTag: 'Chapter 01',
    storyLine: 'What is CONAN AI? Five quiet scenes show how it helps you learn step by step.',
    nextId: 'chat',
    ctaLabel: 'Open Chat',
  },
  {
    id: 'chat',
    path: '/chat',
    label: 'Open Chat',
    chapterTag: 'Chapter 02',
    storyLine: 'Start with one stuck question — type, speak, or share a photo or PDF.',
    nextId: 'study',
    ctaLabel: 'Next: Study Zone',
  },
  {
    id: 'study',
    path: '/study',
    label: 'Study Zone',
    chapterTag: 'Chapter 03',
    storyLine: 'Pick your class guide and see every NCERT tool laid out in one calm room.',
    nextId: 'daily-drop',
    ctaLabel: 'Next: Daily Drop',
  },
  {
    id: 'daily-drop',
    path: '/daily-drop',
    label: 'Daily Drop',
    chapterTag: 'Chapter 04',
    storyLine: 'One NCERT question, one brain teaser, and one fact — fresh every day.',
    nextId: 'duel',
    ctaLabel: 'Next: Duel',
  },
  {
    id: 'duel',
    path: '/duel',
    label: 'Duel',
    chapterTag: 'Chapter 05',
    storyLine: 'Share a link and try the same five questions side by side with a friend.',
    nextId: 'motion',
    ctaLabel: 'Next: Motion',
  },
  {
    id: 'motion',
    path: '/motion',
    label: 'Motion',
    chapterTag: 'Chapter 06',
    storyLine: 'Turn a topic into a short 2D animated explanation you can watch and replay.',
    nextId: 'home',
    ctaLabel: 'Back to Earth',
  },
] as const;

const CHAPTER_MAP = new Map<JourneyChapterId, JourneyChapter>(
  JOURNEY_CHAPTERS.map((chapter) => [chapter.id, chapter]),
);

export function getJourneyChapter(id: JourneyChapterId): JourneyChapter {
  return CHAPTER_MAP.get(id) ?? JOURNEY_CHAPTERS[0];
}

export function getNextJourneyChapter(id: JourneyChapterId): JourneyChapter {
  const current = getJourneyChapter(id);
  return getJourneyChapter(current.nextId);
}
