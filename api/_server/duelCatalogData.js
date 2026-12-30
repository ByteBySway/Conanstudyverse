import { getSubjectsForClass, getChaptersForClassSubject } from './ncertSyllabusCatalog.js';
import { BUILTIN_QUIZ_CATALOG } from './quizCatalogData.js';

export const DUEL_CLASSES = Object.freeze([
  'Class 6',
  'Class 7',
  'Class 8',
  'Class 9',
  'Class 10',
  'Class 11',
  'Class 12',
]);

export const DUEL_DIFFICULTIES = Object.freeze(['Easy', 'Medium', 'Hard']);

export const DUEL_QUESTION_COUNT = 5;
export const DUEL_TIME_PER_QUESTION_SEC = 25;
export const DUEL_CORRECT_POINTS = 100;
export const DUEL_MAX_SPEED_BONUS = 20;
export const DUEL_MAX_SCORE = DUEL_QUESTION_COUNT * (DUEL_CORRECT_POINTS + DUEL_MAX_SPEED_BONUS); // 600

export const GENERAL_KNOWLEDGE_SUBJECT = 'General Knowledge';

/**
 * Class-strict subject allowlist combining rationalised NCERT syllabus subjects
 * with subjects actually covered by the verified quiz bank and General Knowledge.
 * Never returns Class 11/12-only streams (e.g., Physics/Economics) to Class 6–8.
 */
export function getAllowedSubjectsForClass(classLevel) {
  if (!DUEL_CLASSES.includes(classLevel)) return [];
  const syllabusSubjects = getSubjectsForClass(classLevel) || [];
  const catalogSubjects = BUILTIN_QUIZ_CATALOG
    .filter((q) => q.classLevel === classLevel && q.status === 'published')
    .map((q) => q.subject);

  const merged = new Set();
  for (const s of [...syllabusSubjects, ...catalogSubjects]) {
    const clean = typeof s === 'string' ? s.trim() : '';
    if (clean) merged.add(clean);
  }
  merged.add(GENERAL_KNOWLEDGE_SUBJECT);
  return Array.from(merged);
}

export function getAllowedChaptersForClassSubject(classLevel, subject) {
  if (!DUEL_CLASSES.includes(classLevel)) return [];
  const cleanSubject = typeof subject === 'string' ? subject.trim() : '';
  if (!cleanSubject) return [];
  if (cleanSubject === GENERAL_KNOWLEDGE_SUBJECT) {
    return ['Science & Discovery', 'India & World', 'Logic & Patterns', 'Space & Tech'];
  }
  const syllabusChapters = (getChaptersForClassSubject(classLevel, cleanSubject) || [])
    .map((c) => (typeof c === 'string' ? c : c.title || c.chapter || ''))
    .filter(Boolean);
  const catalogChapters = BUILTIN_QUIZ_CATALOG
    .filter(
      (q) =>
        q.classLevel === classLevel &&
        q.subject.toLowerCase() === cleanSubject.toLowerCase() &&
        q.status === 'published',
    )
    .map((q) => q.chapter)
    .filter(Boolean);
  return Array.from(new Set([...syllabusChapters, ...catalogChapters]));
}

/**
 * Curated, fact-checked General Knowledge & Logic questions for CONAN DUEL.
 * Zero fabricated PYQ claims; every item has 4 distinct options and a concise explanation.
 */
export const CURATED_GK_QUESTIONS = Object.freeze([
  {
    id: 'gk_space_01',
    classRange: ['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10', 'Class 11', 'Class 12'],
    topic: 'Space & Tech',
    difficulty: 'Easy',
    prompt: 'Which Indian lunar mission achieved the first soft landing near the Moon’s south polar region in August 2023?',
    options: ['Chandrayaan-1', 'Chandrayaan-2', 'Chandrayaan-3', 'Aditya-L1'],
    correctIndex: 2,
    explanation: 'ISRO’s Chandrayaan-3 lander Vikram safely touched down near the lunar south polar region on 23 August 2023.',
  },
  {
    id: 'gk_space_02',
    classRange: ['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10', 'Class 11', 'Class 12'],
    topic: 'Space & Tech',
    difficulty: 'Medium',
    prompt: 'What is the primary scientific objective of ISRO’s Aditya-L1 spacecraft?',
    options: ['Mapping Martian canyons', 'Studying the Sun’s outer atmosphere (corona)', 'Landing on Europa', 'Measuring deep-ocean trenches'],
    correctIndex: 1,
    explanation: 'Aditya-L1 orbits Sun-Earth Lagrange Point L1 to continuously observe the Sun’s photosphere, chromosphere, and corona.',
  },
  {
    id: 'gk_sci_01',
    classRange: ['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10'],
    topic: 'Science & Discovery',
    difficulty: 'Easy',
    prompt: 'Which gas makes up roughly 78% of Earth’s dry atmosphere?',
    options: ['Oxygen', 'Carbon dioxide', 'Nitrogen', 'Argon'],
    correctIndex: 2,
    explanation: 'Dry air consists of about 78% nitrogen, 21% oxygen, nearly 1% argon, and trace gases including carbon dioxide.',
  },
  {
    id: 'gk_sci_02',
    classRange: ['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10', 'Class 11', 'Class 12'],
    topic: 'Science & Discovery',
    difficulty: 'Medium',
    prompt: 'Which Indian physicist won the 1930 Nobel Prize in Physics for discovering the scattering of light?',
    options: ['Satyendra Nath Bose', 'C. V. Raman', 'Homi J. Bhabha', 'Meghnad Saha'],
    correctIndex: 1,
    explanation: 'Sir C. V. Raman received the 1930 Nobel Prize in Physics for discovering the Raman effect on 28 February 1928.',
  },
  {
    id: 'gk_sci_03',
    classRange: ['Class 9', 'Class 10', 'Class 11', 'Class 12'],
    topic: 'Science & Discovery',
    difficulty: 'Hard',
    prompt: 'What SI unit is used to measure electric capacitance?',
    options: ['Henry', 'Weber', 'Farad', 'Tesla'],
    correctIndex: 2,
    explanation: 'Electric capacitance (charge stored per unit potential difference, Q/V) is measured in farads (F).',
  },
  {
    id: 'gk_india_01',
    classRange: ['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10', 'Class 11', 'Class 12'],
    topic: 'India & World',
    difficulty: 'Easy',
    prompt: 'Which longitude serves as the standard meridian for Indian Standard Time (IST, UTC+5:30)?',
    options: ['75°30′ E', '82°30′ E', '90°00′ E', '68°07′ E'],
    correctIndex: 1,
    explanation: 'IST is calculated from the 82°30′ E meridian, which passes near Mirzapur in Uttar Pradesh.',
  },
  {
    id: 'gk_india_02',
    classRange: ['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10', 'Class 11', 'Class 12'],
    topic: 'India & World',
    difficulty: 'Medium',
    prompt: 'Which constitutional body conducts elections to the Parliament and State Legislatures of India?',
    options: ['Finance Commission', 'NITI Aayog', 'Election Commission of India', 'Union Public Service Commission'],
    correctIndex: 2,
    explanation: 'Under Article 324 of the Constitution, the Election Commission of India supervises parliamentary and state assembly elections.',
  },
  {
    id: 'gk_india_03',
    classRange: ['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10'],
    topic: 'India & World',
    difficulty: 'Easy',
    prompt: 'Which is the largest freshwater lake in India by surface area?',
    options: ['Chilika Lake', 'Wular Lake', 'Pulicat Lake', 'Sambhar Lake'],
    correctIndex: 1,
    explanation: 'Wular Lake in Jammu and Kashmir is India’s largest freshwater lake; Chilika and Pulicat are brackish coastal lagoons.',
  },
  {
    id: 'gk_logic_01',
    classRange: ['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10', 'Class 11', 'Class 12'],
    topic: 'Logic & Patterns',
    difficulty: 'Easy',
    prompt: 'What is the next number in the sequence: 2, 6, 12, 20, 30, …?',
    options: ['38', '40', '42', '44'],
    correctIndex: 2,
    explanation: 'The terms are n(n+1): 1×2=2, 2×3=6, 3×4=12, 4×5=20, 5×6=30, so the next term is 6×7 = 42.',
  },
  {
    id: 'gk_logic_02',
    classRange: ['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10', 'Class 11', 'Class 12'],
    topic: 'Logic & Patterns',
    difficulty: 'Medium',
    prompt: 'If 5 machines take 5 minutes to make 5 parts, how long do 100 machines take to make 100 parts?',
    options: ['100 minutes', '20 minutes', '5 minutes', '1 minute'],
    correctIndex: 2,
    explanation: 'Each machine independently produces 1 part in 5 minutes, so 100 machines running in parallel make 100 parts in 5 minutes.',
  },
  {
    id: 'gk_logic_03',
    classRange: ['Class 9', 'Class 10', 'Class 11', 'Class 12'],
    topic: 'Logic & Patterns',
    difficulty: 'Hard',
    prompt: 'In binary (base 2), what is the decimal value of 101101?',
    options: ['41', '43', '45', '47'],
    correctIndex: 2,
    explanation: '101101₂ = 32 + 0 + 8 + 4 + 0 + 1 = 45 in decimal.',
  },
  {
    id: 'gk_tech_01',
    classRange: ['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10', 'Class 11', 'Class 12'],
    topic: 'Space & Tech',
    difficulty: 'Easy',
    prompt: 'Which HTTP status code means a requested web page was not found?',
    options: ['200', '301', '404', '500'],
    correctIndex: 2,
    explanation: 'HTTP 404 indicates the server could not locate the requested resource.',
  },
  {
    id: 'gk_tech_02',
    classRange: ['Class 8', 'Class 9', 'Class 10', 'Class 11', 'Class 12'],
    topic: 'Space & Tech',
    difficulty: 'Medium',
    prompt: 'Which scientist is widely credited with inventing the World Wide Web in 1989?',
    options: ['Alan Turing', 'Tim Berners-Lee', 'Vint Cerf', 'Grace Hopper'],
    correctIndex: 1,
    explanation: 'Sir Tim Berners-Lee proposed and built the World Wide Web at CERN in 1989.',
  },
  {
    id: 'gk_sci_04',
    classRange: ['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10'],
    topic: 'Science & Discovery',
    difficulty: 'Medium',
    prompt: 'Which planet in our Solar System rotates on its side with an axial tilt of about 98 degrees?',
    options: ['Neptune', 'Venus', 'Uranus', 'Saturn'],
    correctIndex: 2,
    explanation: 'Uranus has an extreme axial tilt of roughly 97.8°, causing it to roll sideways along its orbit.',
  },
  {
    id: 'gk_india_04',
    classRange: ['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10', 'Class 11', 'Class 12'],
    topic: 'India & World',
    difficulty: 'Hard',
    prompt: 'What is the minimum age required to be elected as a member of the Lok Sabha in India?',
    options: ['21 years', '25 years', '30 years', '35 years'],
    correctIndex: 1,
    explanation: 'Under Article 84 of the Indian Constitution, a candidate must be at least 25 years old for the Lok Sabha (30 for Rajya Sabha).',
  },
  {
    id: 'gk_logic_04',
    classRange: ['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10', 'Class 11', 'Class 12'],
    topic: 'Logic & Patterns',
    difficulty: 'Hard',
    prompt: 'A clock shows 3:00. What is the smaller angle between the hour and minute hands at 3:30?',
    options: ['90°', '75°', '60°', '82.5°'],
    correctIndex: 1,
    explanation: 'At 3:30, the minute hand is at 180° and the hour hand is at 3.5 × 30° = 105°. The angle between them is |180° − 105°| = 75°.',
  },
  {
    id: 'gk_sci_05',
    classRange: ['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10'],
    topic: 'Science & Discovery',
    difficulty: 'Easy',
    prompt: 'Which mineral is essential for haemoglobin to carry oxygen in human blood?',
    options: ['Calcium', 'Iron', 'Iodine', 'Potassium'],
    correctIndex: 1,
    explanation: 'Iron atoms at the core of haemoglobin bind oxygen molecules in the lungs and deliver them to tissues.',
  },
  {
    id: 'gk_tech_03',
    classRange: ['Class 9', 'Class 10', 'Class 11', 'Class 12'],
    topic: 'Space & Tech',
    difficulty: 'Hard',
    prompt: 'Roughly how long does sunlight take to travel from the Sun to Earth?',
    options: ['49 seconds', '8 minutes 20 seconds', '22 minutes', '1 hour 10 minutes'],
    correctIndex: 1,
    explanation: 'Earth orbits at about 149.6 million km (1 AU); at ~299,792 km/s, sunlight takes roughly 499 seconds (8 min 20 sec).',
  },
]);

/**
 * Curated Daily Drop rotations (quiz + brain teaser + verified fact + mini activity).
 * Uses deterministic IST day indexing so every student gets the same Daily Drop each day.
 */
export const DAILY_DROP_FACTS = Object.freeze([
  {
    title: 'Zero was formalised as a number in India',
    body: 'In 628 CE, Indian mathematician Brahmagupta wrote explicit arithmetic rules for zero and negative numbers in his treatise Brahmasphutasiddhanta.',
    subject: 'Mathematics History',
  },
  {
    title: 'Diamond and graphite share one element',
    body: 'Both sparkling diamond and soft pencil graphite are pure carbon atoms arranged in different crystal lattices — tetrahedral vs. layered hexagonal sheets.',
    subject: 'Chemistry',
  },
  {
    title: 'A single lightning bolt heats air hotter than the Sun’s surface',
    body: 'The plasma channel of a lightning strike can briefly reach around 30,000 °C — roughly five times hotter than the visible surface of the Sun (~5,500 °C).',
    subject: 'Physics',
  },
  {
    title: 'Your brain uses ~20% of your resting energy',
    body: 'Although the human brain weighs only about 2% of total body mass, maintaining ion gradients across billions of neurons consumes roughly a fifth of resting metabolic energy.',
    subject: 'Biology',
  },
  {
    title: 'India’s coastline spans over 7,500 km',
    body: 'Counting both the mainland and the Andaman, Nicobar, and Lakshadweep islands, India’s coastline stretches approximately 7,516.6 kilometres.',
    subject: 'Geography',
  },
  {
    title: 'Bees communicate direction with math',
    body: 'Honeybees perform a “waggle dance” whose angle relative to gravity encodes the direction to flowers relative to the Sun.',
    subject: 'Biology',
  },
  {
    title: 'Prime numbers protect online banking',
    body: 'Public-key cryptography (like RSA) relies on the fact that multiplying two large prime numbers is fast, while factoring their product back into primes is extraordinarily hard.',
    subject: 'Computer Science',
  },
]);

export const DAILY_DROP_TEASERS = Object.freeze([
  {
    id: 'dt_01',
    prompt: 'A bat and a ball cost ₹110 together. The bat costs ₹100 more than the ball. How much does the ball cost?',
    options: ['₹10', '₹5', '₹15', '₹20'],
    correctIndex: 1,
    explanation: 'If the ball costs ₹5, the bat costs ₹105 (₹100 more). Together: ₹5 + ₹105 = ₹110.',
  },
  {
    id: 'dt_02',
    prompt: 'What 3-digit number has its tens digit equal to 3× the units digit, and its hundreds digit equal to 2× the tens digit?',
    options: ['312', '631', '931', '421'],
    correctIndex: 1,
    explanation: 'Set units = 1 → tens = 3 → hundreds = 6, giving 631 (any larger units digit makes the hundreds digit ≥ 12).',
  },
  {
    id: 'dt_03',
    prompt: 'You have a 3-litre jug and a 5-litre jug with unlimited water. What is the smallest number of pours/fills to measure 4 litres?',
    options: ['2 steps', '4 steps', '6 steps', 'Impossible'],
    correctIndex: 2,
    explanation: 'Fill 5L → pour into 3L (2L left) → empty 3L → pour 2L into 3L → fill 5L → pour 1L into 3L (leaving 4L in the 5L jug): 6 actions.',
  },
  {
    id: 'dt_04',
    prompt: 'I speak without a mouth and hear without ears. I have no body, but I come alive with wind. What am I?',
    options: ['A shadow', 'An echo', 'A whisper', 'A clock'],
    correctIndex: 1,
    explanation: 'An echo reflects sound waves across open spaces without having a physical body.',
  },
  {
    id: 'dt_05',
    prompt: 'If you rearrange the letters of “LISTEN”, you get a word that describes something you do when someone speaks:',
    options: ['SILENT', 'ENLIST', 'TINSEL', 'INLETS'],
    correctIndex: 0,
    explanation: 'All four are valid anagrams, and SILENT is what you become to listen carefully.',
  },
  {
    id: 'dt_06',
    prompt: 'In a race, you overtake the person in 2nd place. What place are you in right now?',
    options: ['1st place', '2nd place', '3rd place', '4th place'],
    correctIndex: 1,
    explanation: 'Passing the runner in 2nd place puts you in 2nd place, still behind the leader in 1st.',
  },
  {
    id: 'dt_07',
    prompt: 'Which number replaces the question mark: 1, 1, 2, 3, 5, 8, 13, ?',
    options: ['18', '20', '21', '26'],
    correctIndex: 2,
    explanation: 'Each term in the Fibonacci sequence is the sum of the two previous terms: 8 + 13 = 21.',
  },
]);

export const DAILY_DROP_MINI_ACTIVITIES = Object.freeze([
  {
    id: 'ma_01',
    title: '60-Second Recall Sprint',
    prompt: 'Close your book and write down 3 key formulas from your last chapter before checking your notes.',
    targetMinutes: 1,
    subjectTag: 'Active Recall',
  },
  {
    id: 'ma_02',
    title: 'Explain It in 2 Sentences',
    prompt: 'Pick one science law you studied this week and explain it out loud as if teaching a younger sibling.',
    targetMinutes: 2,
    subjectTag: 'Feynman Technique',
  },
  {
    id: 'ma_03',
    title: 'Mental Estimation Check',
    prompt: 'Without a calculator, estimate 18% of 250 by finding 20% − 2%, then verify.',
    targetMinutes: 1,
    subjectTag: 'Number Sense',
  },
  {
    id: 'ma_04',
    title: 'One-Page Error Log',
    prompt: 'Open your last test or quiz mistake and write one sentence describing the exact concept that tripped you up.',
    targetMinutes: 2,
    subjectTag: 'Exam Craft',
  },
  {
    id: 'ma_05',
    title: 'Vocabulary Anchor',
    prompt: 'Pick one unfamiliar textbook term and create a real-life sentence using it accurately.',
    targetMinutes: 1,
    subjectTag: 'Comprehension',
  },
  {
    id: 'ma_06',
    title: 'Diagram Sketch Challenge',
    prompt: 'Sketch one labeled diagram from memory (e.g., electric circuit, leaf cross-section, or coordinate plane).',
    targetMinutes: 3,
    subjectTag: 'Visual Memory',
  },
  {
    id: 'ma_07',
    title: 'Map Your Tomorrow',
    prompt: 'List the single toughest chapter topic you will tackle first during tomorrow’s study block.',
    targetMinutes: 1,
    subjectTag: 'Planning',
  },
]);
