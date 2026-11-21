import type { SubjectId, VerifiedNotesResource } from '../types/studyverse';

export const SUBJECT_VERIFIED_NOTES_HUBS: Record<SubjectId, VerifiedNotesResource[]> = {
  maths: [
    {
      sourceName: 'LearnCBSE',
      title: 'Class 10 Maths NCERT Notes & Solutions',
      subtitle: 'Chapter-wise CBSE board revision sheets, theorems, and solved exercises',
      url: 'https://www.learncbse.in/cbse-notes-class-10-maths/',
      verifiedLabel: 'Verified Free',
    },
    {
      sourceName: 'Vedantu',
      title: 'CBSE Class 10 Maths Revision Notes',
      subtitle: 'Free PDF-style chapter summaries, formulas, and board sample concepts',
      url: 'https://www.vedantu.com/revision-notes/cbse-class-10-maths-notes',
      verifiedLabel: 'Verified Free',
    },
    {
      sourceName: 'Physics Wallah',
      title: 'PW Class 10 Maths NCERT Solutions & Notes',
      subtitle: 'Step-by-step rationalised 2026–27 NCERT Maths exercise solutions',
      url: 'https://www.pw.live/school-prep/exams/ncert-solutions-class-10-maths',
      verifiedLabel: 'Verified Free',
    },
  ],
  science: [
    {
      sourceName: 'LearnCBSE',
      title: 'Class 10 Science NCERT Notes & Equations',
      subtitle: 'Complete Chemistry, Biology & Physics chapter notes and lab activities',
      url: 'https://www.learncbse.in/cbse-notes-class-10-science/',
      verifiedLabel: 'Verified Free',
    },
    {
      sourceName: 'Vedantu',
      title: 'CBSE Class 10 Science Revision Notes',
      subtitle: 'Concise diagrams, NCERT laws, and chapter key points free to study',
      url: 'https://www.vedantu.com/revision-notes/cbse-class-10-science-notes',
      verifiedLabel: 'Verified Free',
    },
    {
      sourceName: 'Physics Wallah',
      title: 'PW Class 10 Science NCERT Solutions & Notes',
      subtitle: 'In-text & end-of-chapter Science answers prepared for CBSE boards',
      url: 'https://www.pw.live/school-prep/exams/ncert-solutions-class-10-science',
      verifiedLabel: 'Verified Free',
    },
  ],
  'social-science': [
    {
      sourceName: 'LearnCBSE',
      title: 'Class 10 Social Science Notes Hub',
      subtitle: 'History, Geography, Political Science & Economics NCERT chapter notes',
      url: 'https://www.learncbse.in/class-10-social-science-notes/',
      verifiedLabel: 'Verified Free',
    },
    {
      sourceName: 'Vedantu',
      title: 'CBSE Class 10 SST Revision Notes',
      subtitle: 'All 4 Social Science books with point-wise 5-mark board summaries',
      url: 'https://www.vedantu.com/revision-notes/cbse-class-10-social-science-notes',
      verifiedLabel: 'Verified Free',
    },
    {
      sourceName: 'Physics Wallah',
      title: 'PW Class 10 Social Science Solutions & Notes',
      subtitle: 'Structured History, Geography, Civics & Economics chapter guides',
      url: 'https://www.pw.live/school-prep/exams/ncert-solutions-class-10-social-science',
      verifiedLabel: 'Verified Free',
    },
  ],
};

interface ChapterLinkTriplet {
  learncbse: string;
  vedantu: string;
  pw: string;
}

const CHAPTER_LINKS: Record<string, ChapterLinkTriplet> = {
  // Mathematics (14 Chapters)
  'm-1': {
    learncbse: 'https://www.learncbse.in/real-numbers-cbse-notes-class-10-maths/',
    vedantu: 'https://www.vedantu.com/revision-notes/cbse-class-10-maths-notes-chapter-1-real-numbers',
    pw: 'https://www.pw.live/school-prep/exams/ncert-solutions-class-10-maths-chapter-1',
  },
  'm-2': {
    learncbse: 'https://www.learncbse.in/polynomials-cbse-notes-class-10-maths/',
    vedantu: 'https://www.vedantu.com/revision-notes/cbse-class-10-maths-notes-chapter-2-polynomials',
    pw: 'https://www.pw.live/school-prep/exams/ncert-solutions-class-10-maths-chapter-2',
  },
  'm-3': {
    learncbse: 'https://www.learncbse.in/pair-of-linear-equations-in-two-variables-class-10-notes/',
    vedantu: 'https://www.vedantu.com/revision-notes/cbse-class-10-maths-notes-chapter-3-pair-of-linear-equations-in-two-variables',
    pw: 'https://www.pw.live/school-prep/exams/ncert-solutions-class-10-maths-chapter-3',
  },
  'm-4': {
    learncbse: 'https://www.learncbse.in/quadratic-equations-class-10-notes/',
    vedantu: 'https://www.vedantu.com/revision-notes/cbse-class-10-maths-notes-chapter-4-quadratic-equations',
    pw: 'https://www.pw.live/school-prep/exams/ncert-solutions-class-10-maths-chapter-4',
  },
  'm-5': {
    learncbse: 'https://www.learncbse.in/arithmetic-progressions-class-10-notes/',
    vedantu: 'https://www.vedantu.com/revision-notes/cbse-class-10-maths-notes-chapter-5-arithmetic-progressions',
    pw: 'https://www.pw.live/school-prep/exams/ncert-solutions-class-10-maths-chapter-5',
  },
  'm-6': {
    learncbse: 'https://www.learncbse.in/triangles-class-10-notes/',
    vedantu: 'https://www.vedantu.com/revision-notes/cbse-class-10-maths-notes-chapter-6-triangles',
    pw: 'https://www.pw.live/school-prep/exams/ncert-solutions-class-10-maths-chapter-6',
  },
  'm-7': {
    learncbse: 'https://www.learncbse.in/coordinate-geometry-class-10-notes/',
    vedantu: 'https://www.vedantu.com/revision-notes/cbse-class-10-maths-notes-chapter-7-coordinate-geometry',
    pw: 'https://www.pw.live/school-prep/exams/ncert-solutions-class-10-maths-chapter-7',
  },
  'm-8': {
    learncbse: 'https://www.learncbse.in/introduction-to-trigonometry-class-10-notes/',
    vedantu: 'https://www.vedantu.com/revision-notes/cbse-class-10-maths-notes-chapter-8-introduction-to-trigonometry',
    pw: 'https://www.pw.live/school-prep/exams/ncert-solutions-class-10-maths-chapter-8',
  },
  'm-9': {
    learncbse: 'https://www.learncbse.in/some-applications-of-trigonometry-class-10-notes/',
    vedantu: 'https://www.vedantu.com/revision-notes/cbse-class-10-maths-notes-chapter-9-some-applications-of-trigonometry',
    pw: 'https://www.pw.live/school-prep/exams/ncert-solutions-class-10-maths-chapter-9',
  },
  'm-10': {
    learncbse: 'https://www.learncbse.in/circles-class-10-notes/',
    vedantu: 'https://www.vedantu.com/revision-notes/cbse-class-10-maths-notes-chapter-10-circles',
    pw: 'https://www.pw.live/school-prep/exams/ncert-solutions-class-10-maths-chapter-10',
  },
  'm-11': {
    learncbse: 'https://www.learncbse.in/areas-related-to-circles-class-10-notes/',
    vedantu: 'https://www.vedantu.com/revision-notes/cbse-class-10-maths-notes-chapter-11-areas-related-to-circles',
    pw: 'https://www.pw.live/school-prep/exams/ncert-solutions-class-10-maths-chapter-11',
  },
  'm-12': {
    learncbse: 'https://www.learncbse.in/surface-areas-and-volumes-class-10-notes/',
    vedantu: 'https://www.vedantu.com/revision-notes/cbse-class-10-maths-notes-chapter-12-surface-areas-and-volumes',
    pw: 'https://www.pw.live/school-prep/exams/ncert-solutions-class-10-maths-chapter-12',
  },
  'm-13': {
    learncbse: 'https://www.learncbse.in/statistics-class-10-notes/',
    vedantu: 'https://www.vedantu.com/revision-notes/cbse-class-10-maths-notes-chapter-13-statistics',
    pw: 'https://www.pw.live/school-prep/exams/ncert-solutions-class-10-maths-chapter-13',
  },
  'm-14': {
    learncbse: 'https://www.learncbse.in/probability-class-10-notes/',
    vedantu: 'https://www.vedantu.com/revision-notes/cbse-class-10-maths-notes-chapter-14-probability',
    pw: 'https://www.pw.live/school-prep/exams/ncert-solutions-class-10-maths-chapter-14',
  },

  // Science (13 Chapters)
  's-1': {
    learncbse: 'https://www.learncbse.in/chemical-reactions-and-equations-class-10-notes/',
    vedantu: 'https://www.vedantu.com/revision-notes/cbse-class-10-science-notes-chapter-1-chemical-reactions-and-equations',
    pw: 'https://www.pw.live/school-prep/exams/ncert-solutions-class-10-science-chapter-1',
  },
  's-2': {
    learncbse: 'https://www.learncbse.in/acids-bases-and-salts-class-10-notes/',
    vedantu: 'https://www.vedantu.com/revision-notes/cbse-class-10-science-notes-chapter-2-acids-bases-and-salts',
    pw: 'https://www.pw.live/school-prep/exams/ncert-solutions-class-10-science-chapter-2',
  },
  's-3': {
    learncbse: 'https://www.learncbse.in/metals-and-non-metals-class-10-notes/',
    vedantu: 'https://www.vedantu.com/revision-notes/cbse-class-10-science-notes-chapter-3-metals-and-non-metals',
    pw: 'https://www.pw.live/school-prep/exams/ncert-solutions-class-10-science-chapter-3',
  },
  's-4': {
    learncbse: 'https://www.learncbse.in/carbon-compounds-cbse-notes-class-10-science/',
    vedantu: 'https://www.vedantu.com/revision-notes/cbse-class-10-science-notes-chapter-4-carbon-and-its-compounds',
    pw: 'https://www.pw.live/school-prep/exams/ncert-solutions-class-10-science-chapter-4',
  },
  's-5': {
    learncbse: 'https://www.learncbse.in/life-processes-class-10-notes/',
    vedantu: 'https://www.vedantu.com/revision-notes/cbse-class-10-science-notes-chapter-5-life-processes',
    pw: 'https://www.pw.live/school-prep/exams/ncert-solutions-class-10-science-chapter-5',
  },
  's-6': {
    learncbse: 'https://www.learncbse.in/control-and-coordination-class-10-notes/',
    vedantu: 'https://www.vedantu.com/revision-notes/cbse-class-10-science-notes-chapter-6-control-and-coordination',
    pw: 'https://www.pw.live/school-prep/exams/ncert-solutions-class-10-science-chapter-6',
  },
  's-7': {
    learncbse: 'https://www.learncbse.in/how-do-organisms-reproduce-cbse-notes-for-class-10-science/',
    vedantu: 'https://www.vedantu.com/revision-notes/cbse-class-10-science-notes-chapter-7-how-do-organisms-reproduce',
    pw: 'https://www.pw.live/school-prep/exams/ncert-solutions-class-10-science-chapter-7',
  },
  's-8': {
    learncbse: 'https://www.learncbse.in/heredity-and-evolution-cbse-notes-for-class-10-science/',
    vedantu: 'https://www.vedantu.com/revision-notes/cbse-class-10-science-notes-chapter-8-heredity-and-evolution',
    pw: 'https://www.pw.live/school-prep/exams/ncert-solutions-class-10-science-chapter-8',
  },
  's-9': {
    learncbse: 'https://www.learncbse.in/light-reflection-and-refraction-cbse-notes-for-class-10-science/',
    vedantu: 'https://www.vedantu.com/revision-notes/cbse-class-10-science-notes-chapter-9-light-reflection-and-refraction',
    pw: 'https://www.pw.live/school-prep/exams/ncert-solutions-class-10-science-chapter-9',
  },
  's-10': {
    learncbse: 'https://www.learncbse.in/human-eye-and-colourful-world-cbse-notes-for-class-10-science/',
    vedantu: 'https://www.vedantu.com/revision-notes/cbse-class-10-science-notes-chapter-10-human-eye-and-colourful-world',
    pw: 'https://www.pw.live/school-prep/exams/ncert-solutions-class-10-science-chapter-10',
  },
  's-11': {
    learncbse: 'https://www.learncbse.in/electricity-class-10-notes/',
    vedantu: 'https://www.vedantu.com/revision-notes/cbse-class-10-science-notes-chapter-11-electricity',
    pw: 'https://www.pw.live/school-prep/exams/ncert-solutions-class-10-science-chapter-11',
  },
  's-12': {
    learncbse: 'https://www.learncbse.in/magnetic-effects-of-electric-current-class-10-notes/',
    vedantu: 'https://www.vedantu.com/revision-notes/cbse-class-10-science-notes-chapter-12-magnetic-effects-of-electric-current',
    pw: 'https://www.pw.live/school-prep/exams/ncert-solutions-class-10-science-chapter-12',
  },
  's-13': {
    learncbse: 'https://www.learncbse.in/our-environment-cbse-notes-for-class-10-science/',
    vedantu: 'https://www.vedantu.com/revision-notes/cbse-class-10-science-notes-chapter-13-our-environment',
    pw: 'https://www.pw.live/school-prep/exams/ncert-solutions-class-10-science-chapter-13',
  },

  // Social Science (22 Chapters)
  'sst-1': {
    learncbse: 'https://www.learncbse.in/class-10-history-chapter-1-notes/',
    vedantu: 'https://www.vedantu.com/revision-notes/cbse-class-10-social-science-history-chapter-1-notes',
    pw: 'https://www.pw.live/school-prep/exams/ncert-solutions-class-10-social-science-history-chapter-1',
  },
  'sst-2': {
    learncbse: 'https://www.learncbse.in/cbse-class-10-social-science-history-nationalism-in-india-notes/',
    vedantu: 'https://www.vedantu.com/revision-notes/cbse-class-10-social-science-history-chapter-2-notes',
    pw: 'https://www.pw.live/school-prep/exams/ncert-solutions-class-10-social-science-history-chapter-2',
  },
  'sst-3': {
    learncbse: 'https://www.learncbse.in/ncert-solutions-cbse-class-10-history-the-making-of-global-world/',
    vedantu: 'https://www.vedantu.com/revision-notes/cbse-class-10-social-science-history-chapter-3-notes',
    pw: 'https://www.pw.live/school-prep/exams/ncert-solutions-class-10-social-science-history-chapter-3',
  },
  'sst-4': {
    learncbse: 'https://www.learncbse.in/cbse-class-10-social-sciences-the-age-of-industrialisation-notes/',
    vedantu: 'https://www.vedantu.com/revision-notes/cbse-class-10-social-science-history-chapter-4-notes',
    pw: 'https://www.pw.live/school-prep/exams/ncert-solutions-class-10-social-science-history-chapter-4',
  },
  'sst-5': {
    learncbse: 'https://www.learncbse.in/cbse-class-10-social-sciences-print-culture-and-modern-world-notes/',
    vedantu: 'https://www.vedantu.com/revision-notes/cbse-class-10-social-science-history-chapter-5-notes',
    pw: 'https://www.pw.live/school-prep/exams/ncert-solutions-class-10-social-science-history-chapter-5',
  },
  'sst-6': {
    learncbse: 'https://www.learncbse.in/cbse-class-10-geography-resource-and-development-notes/',
    vedantu: 'https://www.vedantu.com/revision-notes/cbse-class-10-social-science-geography-chapter-1-notes',
    pw: 'https://www.pw.live/school-prep/exams/cbse-class-10-social-science-geography-notes-chapter-1',
  },
  'sst-7': {
    learncbse: 'https://www.learncbse.in/cbse-class-10-social-geography-forest-and-wild-resources-notes/',
    vedantu: 'https://www.vedantu.com/revision-notes/cbse-class-10-social-science-geography-chapter-2-notes',
    pw: 'https://www.pw.live/school-prep/exams/cbse-class-10-social-science-geography-notes-chapter-2',
  },
  'sst-8': {
    learncbse: 'https://www.learncbse.in/cbse-class-10-social-geography-water-resources-notes/',
    vedantu: 'https://www.vedantu.com/revision-notes/cbse-class-10-social-science-geography-chapter-3-notes',
    pw: 'https://www.pw.live/school-prep/exams/cbse-class-10-social-science-geography-notes-chapter-3',
  },
  'sst-9': {
    learncbse: 'https://www.learncbse.in/cbse-class-10-social-sciences-geography-agriculture-notes/',
    vedantu: 'https://www.vedantu.com/revision-notes/cbse-class-10-social-science-geography-chapter-4-notes',
    pw: 'https://www.pw.live/school-prep/exams/cbse-class-10-social-science-geography-notes-chapter-4',
  },
  'sst-10': {
    learncbse: 'https://www.learncbse.in/class-10-geography-chapter-5-notes/',
    vedantu: 'https://www.vedantu.com/revision-notes/cbse-class-10-social-science-geography-chapter-5-notes',
    pw: 'https://www.pw.live/school-prep/exams/cbse-class-10-social-science-geography-notes-chapter-5',
  },
  'sst-11': {
    learncbse: 'https://www.learncbse.in/class-10-geography-chapter-6-notes/',
    vedantu: 'https://www.vedantu.com/revision-notes/cbse-class-10-social-science-geography-chapter-6-notes',
    pw: 'https://www.pw.live/school-prep/exams/cbse-class-10-social-science-geography-notes-chapter-6',
  },
  'sst-12': {
    learncbse: 'https://www.learncbse.in/class-10-geography-chapter-7-notes/',
    vedantu: 'https://www.vedantu.com/revision-notes/cbse-class-10-social-science-geography-chapter-7-notes',
    pw: 'https://www.pw.live/school-prep/exams/cbse-class-10-social-science-geography-notes-chapter-7',
  },
  'sst-13': {
    learncbse: 'https://www.learncbse.in/cbse-class-10-social-sciences-civics-power-sharing-notes/',
    vedantu: 'https://www.vedantu.com/revision-notes/cbse-class-10-social-science-political-science-chapter-1-notes',
    pw: 'https://www.pw.live/school-prep/exams/ncert-solutions-class-10-social-science-civics-chapter-1',
  },
  'sst-14': {
    learncbse: 'https://www.learncbse.in/cbse-class-10-social-sciences-civics-federalism-notes/',
    vedantu: 'https://www.vedantu.com/revision-notes/cbse-class-10-social-science-political-science-chapter-2-notes',
    pw: 'https://www.pw.live/school-prep/exams/ncert-solutions-class-10-social-science-civics-chapter-2',
  },
  'sst-15': {
    learncbse: 'https://www.learncbse.in/cbse-class-10-social-civics-gender-religion-and-caste-notes/',
    vedantu: 'https://www.vedantu.com/revision-notes/cbse-class-10-social-science-political-science-chapter-3-notes',
    pw: 'https://www.pw.live/school-prep/exams/ncert-solutions-class-10-social-science-civics-chapter-3',
  },
  'sst-16': {
    learncbse: 'https://www.learncbse.in/class-10-civics-chapter-6-notes/',
    vedantu: 'https://www.vedantu.com/revision-notes/cbse-class-10-social-science-political-science-chapter-4-notes',
    pw: 'https://www.pw.live/school-prep/exams/ncert-solutions-class-10-social-science-civics-chapter-4',
  },
  'sst-17': {
    learncbse: 'https://www.learncbse.in/class-10-civics-chapter-7-notes/',
    vedantu: 'https://www.vedantu.com/revision-notes/cbse-class-10-social-science-political-science-chapter-5-notes',
    pw: 'https://www.pw.live/school-prep/exams/ncert-solutions-class-10-social-science-civics-chapter-5',
  },
  'sst-18': {
    learncbse: 'https://www.learncbse.in/cbse-class-10-social-economics-understanding-economic-development-notes/',
    vedantu: 'https://www.vedantu.com/revision-notes/cbse-class-10-social-science-economics-chapter-1-notes',
    pw: 'https://www.pw.live/school-prep/exams/ncert-solutions-class-10-social-science-economics-chapter-1',
  },
  'sst-19': {
    learncbse: 'https://www.learncbse.in/cbse-class-10-sst-economics-sectors-of-indian-economy-notes/',
    vedantu: 'https://www.vedantu.com/revision-notes/cbse-class-10-social-science-economics-chapter-2-notes',
    pw: 'https://www.pw.live/school-prep/exams/ncert-solutions-class-10-social-science-economics-chapter-2',
  },
  'sst-20': {
    learncbse: 'https://www.learncbse.in/class-10-economics-chapter-3-notes/',
    vedantu: 'https://www.vedantu.com/revision-notes/cbse-class-10-social-science-economics-chapter-3-notes',
    pw: 'https://www.pw.live/school-prep/exams/ncert-solutions-class-10-social-science-economics-chapter-3',
  },
  'sst-21': {
    learncbse: 'https://www.learncbse.in/class-10-economics-chapter-4-notes/',
    vedantu: 'https://www.vedantu.com/revision-notes/cbse-class-10-social-science-economics-chapter-4-notes',
    pw: 'https://www.pw.live/school-prep/exams/ncert-solutions-class-10-social-science-economics-chapter-4',
  },
  'sst-22': {
    learncbse: 'https://www.learncbse.in/class-10-economics-chapter-5-notes/',
    vedantu: 'https://www.vedantu.com/revision-notes/cbse-class-10-social-science-economics-chapter-5-notes',
    pw: 'https://www.pw.live/school-prep/exams/ncert-solutions-class-10-social-science-economics-chapter-5',
  },
};

export function getVerifiedChapterNotesLinks(
  subjectId: SubjectId,
  chapterId: string,
  chapterTitle: string,
): [VerifiedNotesResource, VerifiedNotesResource, VerifiedNotesResource] {
  const triplet = CHAPTER_LINKS[chapterId];
  if (!triplet) {
    const fallbackHubs = SUBJECT_VERIFIED_NOTES_HUBS[subjectId];
    return [fallbackHubs[0], fallbackHubs[1], fallbackHubs[2]];
  }

  return [
    {
      sourceName: 'LearnCBSE',
      title: `${chapterTitle} — Chapter Notes`,
      subtitle: 'LearnCBSE CBSE Class 10 NCERT Revision Notes & Key Concepts',
      url: triplet.learncbse,
      verifiedLabel: 'Verified',
    },
    {
      sourceName: 'Vedantu',
      title: `${chapterTitle} — Revision Notes`,
      subtitle: 'Vedantu Free CBSE Class 10 Chapter Revision Summary & Formulas',
      url: triplet.vedantu,
      verifiedLabel: 'Verified',
    },
    {
      sourceName: 'Physics Wallah',
      title: `${chapterTitle} — PW Notes & Solutions`,
      subtitle: 'PW Live Free NCERT Chapter Notes & Step-by-Step Solutions',
      url: triplet.pw,
      verifiedLabel: 'Verified',
    },
  ];
}
