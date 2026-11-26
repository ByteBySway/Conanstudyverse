import type { CircleClassLevel, CircleSubject, QuizCatalogSummary } from '../src/types/studyCircle.ts';

export interface ServerQuizQuestion {
  id: string;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
}

export interface ServerQuizDefinition {
  id: string;
  shareCode: string;
  title: string;
  classLevel: CircleClassLevel;
  subject: CircleSubject;
  chapter: string;
  durationMinutes: number;
  description: string;
  questions: ServerQuizQuestion[];
}

export const SERVER_QUIZ_BANK: ServerQuizDefinition[] = [
  {
    id: 'c8-maths-linear-mensuration',
    shareCode: 'SVQ-8MATH1',
    title: 'Class 8 Sprint: Linear Equations & Mensuration',
    classLevel: 'Class 8',
    subject: 'Mathematics',
    chapter: 'Linear Equations & Mensuration',
    durationMinutes: 5,
    description: 'Timed NCERT practice battle on rational numbers, linear equations, and cylinder surface areas.',
    questions: [
      {
        id: 'c8-m1',
        prompt: 'If 3x - 7 = 2x + 5, what is the value of x?',
        options: ['2', '10', '12', '-2'],
        correctIndex: 2,
        explanation: 'Subtracting 2x gives x - 7 = 5, so x = 12.',
      },
      {
        id: 'c8-m2',
        prompt: 'What is the additive inverse of -7/11?',
        options: ['11/7', '-11/7', '7/11', '0'],
        correctIndex: 2,
        explanation: 'Since (-7/11) + (7/11) = 0, the additive inverse is 7/11.',
      },
      {
        id: 'c8-m3',
        prompt: 'Find the sum of exterior angles of any regular polygon taken in one order.',
        options: ['180°', '270°', '360°', '540°'],
        correctIndex: 2,
        explanation: 'The sum of exterior angles of any convex polygon is always 360°.',
      },
      {
        id: 'c8-m4',
        prompt: 'Area of a trapezium with parallel sides 8 cm & 12 cm and height 5 cm is:',
        options: ['40 cm²', '50 cm²', '60 cm²', '100 cm²'],
        correctIndex: 1,
        explanation: 'Area = ½ × (8 + 12) × 5 = 10 × 5 = 50 cm².',
      },
      {
        id: 'c8-m5',
        prompt: 'What is the cube root of 1331?',
        options: ['9', '11', '13', '21'],
        correctIndex: 1,
        explanation: '11 × 11 × 11 = 1331, so ∛1331 = 11.',
      },
    ],
  },
  {
    id: 'c8-science-force-light',
    shareCode: 'SVQ-8SCI1',
    title: 'Class 8 Science Battle: Force, Sound & Light',
    classLevel: 'Class 8',
    subject: 'Science',
    chapter: 'Force, Pressure & Light',
    durationMinutes: 5,
    description: 'Core Physics and Microbiology NCERT duel for Class 8 guilds and solo learners.',
    questions: [
      {
        id: 'c8-s1',
        prompt: 'Which SI unit measures pressure?',
        options: ['Newton', 'Pascal', 'Joule', 'Watt'],
        correctIndex: 1,
        explanation: 'Pressure = Force / Area, measured in Pascals (N/m²).',
      },
      {
        id: 'c8-s2',
        prompt: 'Loudness of sound is determined by its:',
        options: ['Frequency', 'Amplitude', 'Speed', 'Wavelength'],
        correctIndex: 1,
        explanation: 'Loudness is proportional to the square of amplitude of vibration.',
      },
      {
        id: 'c8-s3',
        prompt: 'Nitrogen fixation in leguminous root nodules is carried out by:',
        options: ['Lactobacillus', 'Rhizobium', 'Yeast', 'Penicillium'],
        correctIndex: 1,
        explanation: 'Rhizobium bacteria live symbiotically in legume root nodules and fix atmospheric nitrogen.',
      },
      {
        id: 'c8-s4',
        prompt: 'According to laws of reflection, if angle of incidence is 38°, angle of reflection is:',
        options: ['19°', '38°', '52°', '90°'],
        correctIndex: 1,
        explanation: 'Angle of incidence always equals angle of reflection (∠i = ∠r = 38°).',
      },
      {
        id: 'c8-s5',
        prompt: 'Which non-metal is stored in water because it catches fire rapidly in air?',
        options: ['Sulphur', 'White Phosphorus', 'Carbon', 'Iodine'],
        correctIndex: 1,
        explanation: 'White phosphorus is very reactive with oxygen in air and is stored under water.',
      },
    ],
  },
  {
    id: 'c9-maths-polynomials-triangles',
    shareCode: 'SVQ-9MATH1',
    title: 'Class 9 Maths Cup: Polynomials & Geometry',
    classLevel: 'Class 9',
    subject: 'Mathematics',
    chapter: 'Polynomials, Lines & Heron’s Formula',
    durationMinutes: 6,
    description: 'Competition quiz testing Class 9 rationalisation, remainder theorem, and Heron’s formula.',
    questions: [
      {
        id: 'c9-m1',
        prompt: 'The decimal expansion of an irrational number is always:',
        options: [
          'Terminating',
          'Non-terminating repeating',
          'Non-terminating non-repeating',
          'Equal to p/q with q ≠ 0',
        ],
        correctIndex: 2,
        explanation: 'Irrational numbers such as √2 and π have non-terminating, non-repeating decimal expansions.',
      },
      {
        id: 'c9-m2',
        prompt: 'Find the remainder when p(x) = x³ - 2x + 1 is divided by (x - 1).',
        options: ['0', '1', '-1', '2'],
        correctIndex: 0,
        explanation: 'By Remainder Theorem, p(1) = 1³ - 2(1) + 1 = 0.',
      },
      {
        id: 'c9-m3',
        prompt: 'What is the area of a triangle with sides 3 cm, 4 cm, and 5 cm?',
        options: ['6 cm²', '10 cm²', '12 cm²', '15 cm²'],
        correctIndex: 0,
        explanation: 's = (3+4+5)/2 = 6 cm; Area = √(6×3×2×1) = 6 cm².',
      },
      {
        id: 'c9-m4',
        prompt: 'If a point has coordinates (-4, 5), which quadrant does it lie in?',
        options: ['Quadrant I', 'Quadrant II', 'Quadrant III', 'Quadrant IV'],
        correctIndex: 1,
        explanation: 'Negative x and positive y place (-4, 5) in Quadrant II.',
      },
      {
        id: 'c9-m5',
        prompt: 'Angles opposite to equal sides of an isosceles triangle are:',
        options: ['Complementary', 'Supplementary', 'Equal', '90°'],
        correctIndex: 2,
        explanation: 'By the isosceles triangle theorem (Class 9 Ch 7), angles opposite equal sides are equal.',
      },
    ],
  },
  {
    id: 'c9-science-motion-cells',
    shareCode: 'SVQ-9SCI1',
    title: 'Class 9 Science Duel: Motion, Atoms & Cells',
    classLevel: 'Class 9',
    subject: 'Science',
    chapter: 'Motion, Gravitation & Cell Biology',
    durationMinutes: 6,
    description: 'High-accuracy NCERT Science round for Class 9 guild competitions.',
    questions: [
      {
        id: 'c9-s1',
        prompt: 'What does the slope of a velocity–time graph represent?',
        options: ['Distance', 'Displacement', 'Acceleration', 'Momentum'],
        correctIndex: 2,
        explanation: 'Slope of v–t graph = Δv / Δt = acceleration.',
      },
      {
        id: 'c9-s2',
        prompt: 'Which cell organelle is known as the powerhouse of the cell?',
        options: ['Lysosome', 'Golgi apparatus', 'Mitochondria', 'Ribosome'],
        correctIndex: 2,
        explanation: 'Mitochondria release ATP energy required for cellular activities.',
      },
      {
        id: 'c9-s3',
        prompt: 'The SI unit of universal gravitational constant G is:',
        options: ['N m/kg', 'N m²/kg²', 'm/s²', 'kg m/s'],
        correctIndex: 1,
        explanation: 'From F = G(Mm)/d², G = Fd²/(Mm), giving N·m²/kg².',
      },
      {
        id: 'c9-s4',
        prompt: 'An isotope of Cobalt is used medically in the treatment of:',
        options: ['Goitre', 'Cancer', 'Anaemia', 'Cholera'],
        correctIndex: 1,
        explanation: 'Cobalt-60 isotope is used in radiation therapy for cancer.',
      },
      {
        id: 'c9-s5',
        prompt: 'Work done on an object is zero when the angle between force and displacement is:',
        options: ['0°', '45°', '90°', '180°'],
        correctIndex: 2,
        explanation: 'W = F s cos 90° = 0.',
      },
    ],
  },
  {
    id: 'c10-maths-board-sprint',
    shareCode: 'SVQ-10MTH1',
    title: 'Class 10 Board Battle: Quadratics, Trig & AP',
    classLevel: 'Class 10',
    subject: 'Mathematics',
    chapter: 'Quadratic Equations & Trigonometry',
    durationMinutes: 6,
    description: 'Board-pattern NCERT Maths quiz battle built for Class 10 guilds.',
    questions: [
      {
        id: 'c10-m1',
        prompt: 'What is the HCF of the smallest prime number and the smallest composite number?',
        options: ['1', '2', '4', '6'],
        correctIndex: 1,
        explanation: 'Smallest prime is 2 and smallest composite is 4. HCF(2, 4) = 2.',
      },
      {
        id: 'c10-m2',
        prompt: 'If the sum of zeroes of 3x² - kx + 6 is 3, find the value of k.',
        options: ['3', '6', '9', '-9'],
        correctIndex: 2,
        explanation: 'α + β = -(-k)/3 = k/3 = 3 ⇒ k = 9.',
      },
      {
        id: 'c10-m3',
        prompt: 'If sin A = 1/2 and cos B = 1/2 (A, B acute), what is A + B?',
        options: ['30°', '60°', '90°', '120°'],
        correctIndex: 2,
        explanation: 'A = 30° and B = 60°, so A + B = 90°.',
      },
      {
        id: 'c10-m4',
        prompt: 'The 10th term of the AP 2, 7, 12, ... is:',
        options: ['42', '47', '52', '45'],
        correctIndex: 1,
        explanation: 'a = 2, d = 5 ⇒ a₁₀ = 2 + 9(5) = 47.',
      },
      {
        id: 'c10-m5',
        prompt: 'For quadratic equation x² - 4x + 4 = 0, the nature of roots is:',
        options: [
          'Two distinct real roots',
          'No real roots',
          'Two equal real roots',
          'Imaginary roots',
        ],
        correctIndex: 2,
        explanation: 'Discriminant D = (-4)² - 4(1)(4) = 0, giving two equal real roots.',
      },
    ],
  },
  {
    id: 'c10-science-electricity-reactions',
    shareCode: 'SVQ-10SCI1',
    title: 'Class 10 Science Relay: Reactions, Light & Circuits',
    classLevel: 'Class 10',
    subject: 'Science',
    chapter: 'Electricity, Light & Chemical Reactions',
    durationMinutes: 6,
    description: 'Compete across CBSE Class 10 Chemistry reactions, Optics, and Ohm’s Law numericals.',
    questions: [
      {
        id: 'c10-s1',
        prompt: 'Which gas is evolved when zinc granules react with dilute HCl?',
        options: ['Oxygen', 'Carbon dioxide', 'Hydrogen', 'Chlorine'],
        correctIndex: 2,
        explanation: 'Zn + 2HCl → ZnCl₂ + H₂↑.',
      },
      {
        id: 'c10-s2',
        prompt: 'A wire of resistance 16 Ω is recast to double its cross-sectional area (same volume). New resistance is:',
        options: ['8 Ω', '4 Ω', '32 Ω', '16 Ω'],
        correctIndex: 1,
        explanation: 'Length halves when area doubles at constant volume, so R′ = R/4 = 4 Ω.',
      },
      {
        id: 'c10-s3',
        prompt: 'SI unit of power of a lens is:',
        options: ['Watt', 'Dioptre', 'Joule', 'Tesla'],
        correctIndex: 1,
        explanation: 'Lens power P = 1 / f(m) is expressed in Dioptre (D).',
      },
      {
        id: 'c10-s4',
        prompt: 'Which blood vessel carries oxygenated blood from lungs to the left atrium?',
        options: ['Aorta', 'Pulmonary artery', 'Pulmonary vein', 'Vena cava'],
        correctIndex: 2,
        explanation: 'Pulmonary veins bring oxygenated blood back to the left atrium.',
      },
      {
        id: 'c10-s5',
        prompt: 'Where should an object be placed in front of a concave mirror for a real, inverted, same-size image?',
        options: ['At Focus (F)', 'Between F and C', 'At Centre of Curvature (C)', 'Beyond C'],
        correctIndex: 2,
        explanation: 'An object placed at C forms a real, inverted image of equal size at C.',
      },
    ],
  },
  {
    id: 'c10-sst-nationalism-federalism',
    shareCode: 'SVQ-10SST1',
    title: 'Class 10 SST Board Cup: History & Civics',
    classLevel: 'Class 10',
    subject: 'Social Science',
    chapter: 'Nationalism & Federalism',
    durationMinutes: 5,
    description: 'High-yield Class 10 Social Science board battle across History, Civics, and Economics.',
    questions: [
      {
        id: 'c10-sst1',
        prompt: 'Who formed the secret society "Young Italy" in Marseilles?',
        options: ['Count Cavour', 'Giuseppe Mazzini', 'Victor Emmanuel II', 'Bismarck'],
        correctIndex: 1,
        explanation: 'Giuseppe Mazzini founded Young Italy in Marseilles.',
      },
      {
        id: 'c10-sst2',
        prompt: 'In India’s federal system, Defence, Banking, and Foreign Affairs belong to:',
        options: ['State List', 'Union List', 'Concurrent List', 'Residuary Powers'],
        correctIndex: 1,
        explanation: 'Subjects of national importance belong to the Union List.',
      },
      {
        id: 'c10-sst3',
        prompt: 'Which movement started with Mahatma Gandhi’s Dandi March in March 1930?',
        options: [
          'Non-Cooperation Movement',
          'Civil Disobedience Movement',
          'Quit India Movement',
          'Khilafat Movement',
        ],
        correctIndex: 1,
        explanation: 'Breaking the salt law at Dandi launched the Civil Disobedience Movement.',
      },
      {
        id: 'c10-sst4',
        prompt: 'Which sector is also called the service sector in the Indian economy?',
        options: ['Primary', 'Secondary', 'Tertiary', 'Quaternary'],
        correctIndex: 2,
        explanation: 'Transport, banking, and communication are part of the Tertiary sector.',
      },
      {
        id: 'c10-sst5',
        prompt: 'Power sharing among legislature, executive, and judiciary represents:',
        options: [
          'Vertical division of power',
          'Horizontal distribution of power',
          'Majoritarianism',
          'Unitarianism',
        ],
        correctIndex: 1,
        explanation: 'Different organs at the same level form horizontal power sharing (checks & balances).',
      },
    ],
  },
  {
    id: 'c11-maths-sets-calculus',
    shareCode: 'SVQ-11MTH1',
    title: 'Class 11 Maths Battle: Sets, Trig & Derivatives',
    classLevel: 'Class 11',
    subject: 'Mathematics',
    chapter: 'Sets, Trigonometry & Limits',
    durationMinutes: 7,
    description: 'Timed Senior Secondary quiz covering Sets, Complex Numbers, P&C, and Limits.',
    questions: [
      {
        id: 'c11-m1',
        prompt: 'If set A has 4 elements, how many elements are in its power set P(A)?',
        options: ['8', '12', '16', '32'],
        correctIndex: 2,
        explanation: 'Number of subsets = 2ⁿ = 2⁴ = 16.',
      },
      {
        id: 'c11-m2',
        prompt: 'What is the value of i⁴ + i² (where i = √-1)?',
        options: ['0', '2', '-2', '1'],
        correctIndex: 0,
        explanation: 'i⁴ = 1 and i² = -1, so i⁴ + i² = 0.',
      },
      {
        id: 'c11-m3',
        prompt: 'Evaluate lim (x → 0) [sin(3x) / x].',
        options: ['0', '1', '3', '1/3'],
        correctIndex: 2,
        explanation: 'Using lim(θ→0) sin(θ)/θ = 1, lim [3 sin(3x)/(3x)] = 3.',
      },
      {
        id: 'c11-m4',
        prompt: 'What is the value of ⁶C₂?',
        options: ['12', '15', '30', '20'],
        correctIndex: 1,
        explanation: '⁶C₂ = (6 × 5) / 2 = 15.',
      },
      {
        id: 'c11-m5',
        prompt: 'Find the derivative of f(x) = x³ + 5x with respect to x.',
        options: ['3x² + 5', '3x² + 5x', 'x² + 5', '3x + 5'],
        correctIndex: 0,
        explanation: 'By power rule, d/dx(x³ + 5x) = 3x² + 5.',
      },
    ],
  },
  {
    id: 'c11-science-kinematics-bonding',
    shareCode: 'SVQ-11SCI1',
    title: 'Class 11 Science Duel: Kinematics & Atomic Orbitals',
    classLevel: 'Class 11',
    subject: 'Science',
    chapter: 'Motion, Quantum Numbers & Bonding',
    durationMinutes: 7,
    description: 'Class 11 Physics & Chemistry NCERT challenge on projectile motion, dimensions, and orbitals.',
    questions: [
      {
        id: 'c11-s1',
        prompt: 'At what angle of projection with the horizontal is the horizontal range of a projectile maximum (neglecting air drag)?',
        options: ['30°', '45°', '60°', '90°'],
        correctIndex: 1,
        explanation: 'Range R = (u² sin 2θ)/g is maximum when sin 2θ = 1 ⇒ θ = 45°.',
      },
      {
        id: 'c11-s2',
        prompt: 'How many orbitals exist in the subshell with quantum number l = 2 (d-subshell)?',
        options: ['3', '5', '7', '9'],
        correctIndex: 1,
        explanation: 'Magnetic quantum number m takes (2l + 1) = 5 values (-2, -1, 0, +1, +2).',
      },
      {
        id: 'c11-s3',
        prompt: 'Dimensional formula for Impulse (Force × Time) is identical to that of:',
        options: ['Energy', 'Linear Momentum', 'Torque', 'Angular Velocity'],
        correctIndex: 1,
        explanation: 'Impulse equals change in momentum: [M L T⁻¹].',
      },
      {
        id: 'c11-s4',
        prompt: 'Which hybridisation describes the geometry of CH₄ (methane)?',
        options: ['sp', 'sp²', 'sp³', 'sp³d'],
        correctIndex: 2,
        explanation: 'Carbon in CH₄ forms 4 sigma bonds with tetrahedral sp³ hybridisation (109.5°).',
      },
      {
        id: 'c11-s5',
        prompt: 'In an adiabatic thermodynamic process, which quantity exchanged with surroundings is zero?',
        options: ['Work (W)', 'Heat (Q)', 'Temperature change (ΔT)', 'Internal energy change (ΔU)'],
        correctIndex: 1,
        explanation: 'An adiabatic process permits zero heat exchange (Q = 0) between system and surroundings.',
      },
    ],
  },
  {
    id: 'c11-english-reading-grammar',
    shareCode: 'SVQ-11ENG1',
    title: 'Class 11 English Arena: Literature & Grammar',
    classLevel: 'Class 11',
    subject: 'English',
    chapter: 'Hornbill, Snapshots & Clauses',
    durationMinutes: 5,
    description: 'Quick NCERT Class 11 comprehension, literary devices, and grammar check.',
    questions: [
      {
        id: 'c11-e1',
        prompt: 'Who is the author of the Hornbill prose piece "The Portrait of a Lady"?',
        options: ['A.R. Williams', 'Khushwant Singh', 'Vikram Seth', 'Amitav Ghosh'],
        correctIndex: 1,
        explanation: 'Khushwant Singh wrote "The Portrait of a Lady" depicting his grandmother.',
      },
      {
        id: 'c11-e2',
        prompt: 'In active-passive transformation, "Someone stole my notes" converts cleanly to:',
        options: [
          'My notes were stolen.',
          'My notes are stolen.',
          'My notes had been steal.',
          'Someone was stolen my notes.',
        ],
        correctIndex: 0,
        explanation: 'Simple past active changes to "was/were + past participle".',
      },
      {
        id: 'c11-e3',
        prompt: 'What was the name of the boat in "We’re Not Afraid to Die... if We Can All Be Together"?',
        options: ['Sea Sparrow', 'Wavewalker', 'Ocean Queen', 'Voyager IV'],
        correctIndex: 1,
        explanation: 'The narrator sailed in the 23-metre wooden hull boat named Wavewalker.',
      },
      {
        id: 'c11-e4',
        prompt: 'In "The Summer of the Beautiful White Horse", Mourad and Aram belong to which tribe known for honesty?',
        options: ['Garoghlanian tribe', 'Assyrian tribe', 'Armenian Highlanders', 'Valkyrie clan'],
        correctIndex: 0,
        explanation: 'William Saroyan describes their Garoghlanian family pride in trust and honesty.',
      },
      {
        id: 'c11-e5',
        prompt: 'Which punctuation best introduces a formal list following an independent clause?',
        options: ['Hyphen', 'Colon (:)', 'Apostrophe', 'Exclamation mark'],
        correctIndex: 1,
        explanation: 'A colon introduces a list or explanation after a complete independent clause.',
      },
    ],
  },
];

export function listPublicQuizzes(classLevel?: CircleClassLevel): QuizCatalogSummary[] {
  return SERVER_QUIZ_BANK.filter((q) => !classLevel || q.classLevel === classLevel).map((q) => ({
    id: q.id,
    shareCode: q.shareCode,
    title: q.title,
    classLevel: q.classLevel,
    subject: q.subject,
    chapter: q.chapter,
    durationMinutes: q.durationMinutes,
    questionCount: q.questions.length,
    description: q.description,
    isCustom: false,
    creatorName: 'StudyVerse Academic',
  }));
}

export function findServerQuizById(quizIdOrCode: string): ServerQuizDefinition | undefined {
  const clean = quizIdOrCode.trim();
  const upper = clean.toUpperCase();
  return SERVER_QUIZ_BANK.find((q) => q.id === clean || q.shareCode === upper);
}
