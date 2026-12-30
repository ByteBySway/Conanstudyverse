export type ConanMascotExpressionId =
  | 'friendly'
  | 'excited'
  | 'shocked'
  | 'determined'
  | 'curious'
  | 'thinking'
  | 'crying'
  | 'calm';

export interface ConanMascotExpression {
  id: ConanMascotExpressionId;
  label: string;
  moodLine: string;
  imageUrl: string;
  accentHex: string;
  particleStyle: 'sparkle' | 'star' | 'swirl' | 'focus' | 'question' | 'tear' | 'zen';
  /** Normalized scroll range inside the universe experience where this expression leads */
  scrollRange: [number, number];
}

export const CONAN_MASCOT_EXPRESSIONS: readonly ConanMascotExpression[] = [
  {
    id: 'friendly',
    label: 'Ready to Explore',
    moodLine: 'Welcome aboard CONAN AI.',
    imageUrl: '/assets/aistudio/IMG-20261213-WA0011_7f618f48.jpg',
    accentHex: '#60a5fa',
    particleStyle: 'sparkle',
    scrollRange: [0.0, 0.14],
  },
  {
    id: 'excited',
    label: 'Eyes on the Stars',
    moodLine: 'Approaching orbital view.',
    imageUrl: '/assets/aistudio/IMG-20261213-WA0012_3477f91b.jpg',
    accentHex: '#fbbf24',
    particleStyle: 'star',
    scrollRange: [0.14, 0.28],
  },
  {
    id: 'shocked',
    label: 'Atmospheric Dive',
    moodLine: 'Crossing the blue horizon.',
    imageUrl: '/assets/aistudio/IMG-20261213-WA0016_29f08675.jpg',
    accentHex: '#818cf8',
    particleStyle: 'swirl',
    scrollRange: [0.28, 0.42],
  },
  {
    id: 'determined',
    label: 'Sanctuary Entered',
    moodLine: 'Pick a wall and begin.',
    imageUrl: '/assets/aistudio/IMG-20261213-WA0018_75516f9d.jpg',
    accentHex: '#3b82f6',
    particleStyle: 'focus',
    scrollRange: [0.42, 0.56],
  },
  {
    id: 'curious',
    label: 'Searching Clues',
    moodLine: 'Every concept connects here.',
    imageUrl: '/assets/aistudio/IMG-20261213-WA0013_8959ce5a.jpg',
    accentHex: '#38bdf8',
    particleStyle: 'question',
    scrollRange: [0.56, 0.7],
  },
  {
    id: 'thinking',
    label: 'Solving the Puzzle',
    moodLine: 'Comparing every angle.',
    imageUrl: '/assets/aistudio/IMG-20261213-WA0015_d40447ab.jpg',
    accentHex: '#a5b4fc',
    particleStyle: 'question',
    scrollRange: [0.7, 0.82],
  },
  {
    id: 'crying',
    label: 'Exam Boss Ahead',
    moodLine: 'Tough chapters made simple.',
    imageUrl: '/assets/aistudio/IMG-20261213-WA0017_515e6b1d.jpg',
    accentHex: '#60a5fa',
    particleStyle: 'tear',
    scrollRange: [0.82, 0.91],
  },
  {
    id: 'calm',
    label: 'Mastered',
    moodLine: 'All set for your next win.',
    imageUrl: '/assets/aistudio/IMG-20261213-WA0014_30369422.jpg',
    accentHex: '#f59e0b',
    particleStyle: 'zen',
    scrollRange: [0.91, 1.01],
  },
] as const;

export const CONAN_MASCOT_EXPRESSION_MAP: Record<ConanMascotExpressionId, ConanMascotExpression> =
  Object.fromEntries(CONAN_MASCOT_EXPRESSIONS.map((e) => [e.id, e])) as Record<
    ConanMascotExpressionId,
    ConanMascotExpression
  >;

export const CONAN_CANONICAL_HAIR_REF_URL =
  '/assets/aistudio/IMG-20261213-WA0018_75516f9d.jpg';
export const CONAN_CANONICAL_ALT_REF_URL =
  '/assets/aistudio/IMG-20261213-WA0011_7f618f48.jpg';

export function getExpressionForScroll(progress: number): ConanMascotExpression {
  const clamped = Math.max(0, Math.min(1, progress));
  for (const expr of CONAN_MASCOT_EXPRESSIONS) {
    if (clamped >= expr.scrollRange[0] && clamped < expr.scrollRange[1]) {
      return expr;
    }
  }
  return CONAN_MASCOT_EXPRESSIONS[CONAN_MASCOT_EXPRESSIONS.length - 1];
}

export type ConanWallId = 'ai' | 'duel' | 'study' | 'play' | 'arena' | 'tools';

export interface ConanUniverseWallToolLink {
  label: string;
  route: 'ai-pdf-question-solver' | 'ai-quiz-generator' | 'cbse-ai-tutor';
}

export interface ConanUniverseWall {
  id: ConanWallId;
  indexLabel: string;
  name: string;
  shortLabel: string;
  subtitle: string;
  description: string;
  benefits: readonly string[];
  ctaLabel: string;
  routeTarget: 'chat' | 'duel' | 'study' | 'daily-drop' | 'motion';
  secondaryLinks?: readonly ConanUniverseWallToolLink[];
  accentHex: string;
  accentRgb: [number, number, number];
  expression: ConanMascotExpressionId;
  mascotReactionLine: string;
  /** Semicircular sanctuary angle in radians (kept for fallback ordering) */
  arcAngleRad: number;
  /** World-space position [x, z] around the central mascot plaza */
  worldPos: [number, number];
  /** Ground pedestal height / architectural terrace offset */
  scale: number;
  /** Slight tilt yaw tweak in radians for natural cinematic framing */
  yawOffsetRad: number;
  /** Normalized scroll range inside the homepage 3D journey when this panel takes focus */
  tourScrollRange: [number, number];
  /** Symbol drawn cleanly into the monolith architectural face */
  glyph: 'spark' | 'swords' | 'book' | 'compass' | 'shield' | 'layers';
}

export const CONAN_UNIVERSE_WALLS: readonly ConanUniverseWall[] = [
  {
    id: 'ai',
    indexLabel: '01',
    name: 'CONAN AI',
    shortLabel: 'AI',
    subtitle: 'Personal Companion & Doubt Solver',
    description:
      'Ask anything by typing, speaking, or uploading a photo or PDF — with clear step-by-step explanations built for Indian students and curious minds.',
    benefits: [
      'Understands English, Hindi, and natural Hinglish',
      'Solves Maths, Physics, Chemistry, and coding doubts step by step',
      'Reads textbook photos, worksheets, and study PDFs directly',
      'Switches smoothly between fast answers and deep reasoning',
    ],
    ctaLabel: 'Open AI Chat',
    routeTarget: 'chat',
    accentHex: '#3b82f6',
    accentRgb: [59, 130, 246],
    expression: 'friendly',
    mascotReactionLine: 'Ready to solve your next doubt.',
    arcAngleRad: -1.04,
    worldPos: [-8.2, -2.4],
    scale: 1.06,
    yawOffsetRad: 0.14,
    tourScrollRange: [0.2, 0.333],
    glyph: 'spark',
  },
  {
    id: 'duel',
    indexLabel: '02',
    name: 'CONAN DUEL',
    shortLabel: 'Duel',
    subtitle: '1v1 Academic Battles',
    description:
      'Challenge your friends. Test your knowledge. Compete through interactive five-question academic challenges with fair speed scoring.',
    benefits: [
      'Share an instant duel invite link with friends on WhatsApp',
      'Same five NCERT or GK questions for both players',
      'Server-verified speed scoring up to 600 points per match',
      'Instant answer explanations right after the battle ends',
    ],
    ctaLabel: 'Start 1v1 Duel',
    routeTarget: 'duel',
    accentHex: '#60a5fa',
    accentRgb: [96, 165, 250],
    expression: 'determined',
    mascotReactionLine: 'Pick a subject and start the match.',
    arcAngleRad: -0.62,
    worldPos: [-5.8, -7.8],
    scale: 1.14,
    yawOffsetRad: 0.06,
    tourScrollRange: [0.333, 0.467],
    glyph: 'swords',
  },
  {
    id: 'study',
    indexLabel: '03',
    name: 'CONAN STUDY',
    shortLabel: 'Study',
    subtitle: 'Classes 6–12 Structured Hub',
    description:
      'Walk through rationalised NCERT & CBSE chapter guides, practice concepts by class, and hand tough topics straight into chat.',
    benefits: [
      'Dedicated study guides covering CBSE Classes 6 through 12',
      'Structured chapter focus aligned with NCERT syllabi',
      'Curated quizzes and active revision checkpoints',
      'One-tap jump to ask follow-up doubts inside CONAN AI',
    ],
    ctaLabel: 'Open Study Hub',
    routeTarget: 'study',
    accentHex: '#38bdf8',
    accentRgb: [56, 189, 248],
    expression: 'curious',
    mascotReactionLine: 'Every chapter becomes clearer here.',
    arcAngleRad: -0.21,
    worldPos: [-2.1, -11.4],
    scale: 1.24,
    yawOffsetRad: -0.02,
    tourScrollRange: [0.467, 0.6],
    glyph: 'book',
  },
  {
    id: 'play',
    indexLabel: '04',
    name: 'CONAN PLAY',
    shortLabel: 'Play',
    subtitle: 'Daily Drop & Brain Teasers',
    description:
      'Keep momentum alive in two minutes a day with today’s quiz question, logic teaser, science fact, and quick active recall prompt.',
    benefits: [
      'Fresh daily NCERT-aligned quiz question every morning',
      'Bite-sized logic teaser designed to sharpen reasoning',
      'Surprising science and mathematics discovery fact',
      'Quick two-minute recall exercise that locks in memory',
    ],
    ctaLabel: 'Play Daily Drop',
    routeTarget: 'daily-drop',
    accentHex: '#f59e0b',
    accentRgb: [245, 158, 11],
    expression: 'excited',
    mascotReactionLine: 'Ooh — let’s crack today’s teaser!',
    arcAngleRad: 0.21,
    worldPos: [2.8, -10.8],
    scale: 1.18,
    yawOffsetRad: 0.04,
    tourScrollRange: [0.6, 0.733],
    glyph: 'compass',
  },
  {
    id: 'arena',
    indexLabel: '05',
    name: 'CONAN ARENA',
    shortLabel: 'Arena',
    subtitle: 'Competitive Lobby & Records',
    description:
      'Join live rooms by code, track honest XP from real completed matches, and climb with friends across subjects and class levels.',
    benefits: [
      'Join existing friend rooms directly with a short duel code',
      'Real-time WebSocket match updates and completion history',
      'Honest XP and achievement badges earned from real play',
      'Class-strict brackets for fair peer competition',
    ],
    ctaLabel: 'Enter Arena',
    routeTarget: 'duel',
    accentHex: '#6366f1',
    accentRgb: [99, 102, 241],
    expression: 'shocked',
    mascotReactionLine: 'Whoa! Big match energy in here!',
    arcAngleRad: 0.62,
    worldPos: [6.4, -7.0],
    scale: 1.12,
    yawOffsetRad: -0.08,
    tourScrollRange: [0.733, 0.867],
    glyph: 'shield',
  },
  {
    id: 'tools',
    indexLabel: '06',
    name: 'CONAN TOOLS',
    shortLabel: 'Tools',
    subtitle: 'Motion Studio, PDF & Quiz Lab',
    description:
      'Turn concepts into narrated 2D animations with CONAN Motion, solve uploaded PDFs, or generate custom NCERT practice MCQs.',
    benefits: [
      'Create multi-scene animated explainers inside CONAN Motion',
      'Choose clean visual styles with English, Hindi, or Hinglish voice',
      'Export downloadable WebM clips for revision and projects',
      'Jump directly into PDF Question Solver and NCERT Quiz Lab',
    ],
    ctaLabel: 'Motion Studio',
    routeTarget: 'motion',
    secondaryLinks: [
      { label: 'PDF Question Solver', route: 'ai-pdf-question-solver' },
      { label: 'NCERT Quiz Generator', route: 'ai-quiz-generator' },
    ],
    accentHex: '#818cf8',
    accentRgb: [129, 140, 248],
    expression: 'calm',
    mascotReactionLine: 'Quiet focus. Clean visual output.',
    arcAngleRad: 1.04,
    worldPos: [8.3, -1.9],
    scale: 1.04,
    yawOffsetRad: -0.15,
    tourScrollRange: [0.867, 1.0],
    glyph: 'layers',
  },
] as const;

export const CONAN_UNIVERSE_WALL_MAP: Record<ConanWallId, ConanUniverseWall> = Object.fromEntries(
  CONAN_UNIVERSE_WALLS.map((w) => [w.id, w]),
) as Record<ConanWallId, ConanUniverseWall>;
