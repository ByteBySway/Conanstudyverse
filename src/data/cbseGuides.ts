export type CbseClassSlug =
  | 'class-6-cbse'
  | 'class-7-cbse'
  | 'class-8-cbse'
  | 'class-9-cbse'
  | 'class-10-cbse'
  | 'class-11-cbse'
  | 'class-12-cbse';

export interface CbseSubjectSyllabus {
  subject: string;
  chapters: string[];
  studyFocus: string;
}

export interface CbseClassGuide {
  slug: CbseClassSlug;
  classNumber: number;
  classLabel: string;
  shortTag: string;
  seoTitle: string;
  seoDescription: string;
  keywords: string;
  heroHeading: string;
  heroSubtitle: string;
  overviewParagraphs: string[];
  subjects: CbseSubjectSyllabus[];
  examStrategy: { title: string; detail: string }[];
  samplePrompts: string[];
  faqs: { question: string; answer: string }[];
}

export const CBSE_AI_TUTOR_FAQS = [
  {
    question: 'Is CONAN AI free for CBSE and NCERT students in Classes 6 to 12?',
    answer:
      'Yes. Every student gets a permanently free daily starter tier on CONAN AI to ask NCERT, CBSE, ICSE, and State Board doubts across Mathematics, Science, Physics, Chemistry, Biology, Social Science, English, and Computer Science.',
  },
  {
    question: 'How does CONAN AI solve CBSE Mathematics and Science numericals?',
    answer:
      'CONAN AI states the governing NCERT formula first, substitutes values step by step in clean LaTeX mathematical formatting, explains the reasoning behind each step, and verifies final SI units so you learn the method required for full CBSE step-marking.',
  },
  {
    question: 'Can I ask CBSE Class 10 or Class 12 board exam doubts in Hindi or Hinglish?',
    answer:
      'Yes. You can type questions naturally in English, Hindi, or Hinglish (such as "Class 10 Electricity chapter ka Ohm’s law derivation simple mein samjhao") and get accurate board-aligned explanations.',
  },
  {
    question: 'Does CONAN AI cover NCERT chapters for Class 6, 7, 8, 9, 10, 11, and 12?',
    answer:
      'Yes. Inside your study workspace you select your exact class from Class 6 to Class 12 (or Competitive Exams) so every concept explanation, formula depth, and practice question matches your NCERT and board syllabus.',
  },
] as const;

export const CBSE_CLASS_GUIDES: CbseClassGuide[] = [
  {
    slug: 'class-6-cbse',
    classNumber: 6,
    classLabel: 'Class 6',
    shortTag: 'Middle School Foundation',
    seoTitle: 'Class 6 CBSE & NCERT AI Study Guide — CONAN AI',
    seoDescription:
      'Master Class 6 CBSE & NCERT Maths, Science, Social Science, and English with CONAN AI. Clear step-by-step explanations and concept help in English and Hinglish.',
    keywords:
      'Class 6 CBSE AI tutor, Class 6 NCERT Maths solutions, Class 6 Science notes CBSE, Class 6 study helper India, CONAN AI Class 6',
    heroHeading: 'Class 6 CBSE & NCERT Study Guide',
    heroSubtitle:
      'Build rock-solid middle-school fundamentals in Fractions, Algebra basics, Science experiments, History, and English grammar with patient, step-by-step explanations.',
    overviewParagraphs: [
      'Class 6 marks the transition from primary school to structured middle-school subjects across CBSE and NCERT textbooks. Concepts introduced here—such as integers, fractions, basic geometry, separation of substances, and early Indian history—form the foundation for higher classes.',
      'CONAN AI explains Class 6 doubts in friendly, age-appropriate language (English, Hindi, or Hinglish) using everyday Indian examples rather than dense jargon, helping students understand why a method works instead of memorizing steps blindly.',
    ],
    subjects: [
      {
        subject: 'Class 6 Mathematics (NCERT)',
        chapters: [
          'Knowing Our Numbers & Whole Numbers',
          'Playing with Numbers (HCF & LCM)',
          'Integers, Fractions & Decimals',
          'Basic Geometrical Ideas & Mensuration',
          'Introduction to Algebra & Ratio-Proportion',
        ],
        studyFocus:
          'Visualizing number lines, fraction operations, perimeter vs. area units, and translating word problems into simple algebraic expressions.',
      },
      {
        subject: 'Class 6 Science (NCERT)',
        chapters: [
          'Components of Food & Getting to Know Plants',
          'Sorting Materials & Separation of Substances',
          'Body Movements & Living Organisms',
          'Motion, Light Shadows & Reflections',
          'Electricity, Circuits & Fun with Magnets',
        ],
        studyFocus:
          'Understanding everyday observation-based experiments, clear definitions, and neat labeled diagram concepts.',
      },
      {
        subject: 'Class 6 Social Science',
        chapters: [
          'Our Pasts I (Harappan Civilization, Ashoka, New Empires)',
          'The Earth Our Habitat (Latitudes, Longitudes, Landforms)',
          'Social and Political Life (Diversity, Panchayati Raj, Urban Administration)',
        ],
        studyFocus:
          'Timeline clarity in History, map reading in Geography, and simple point-wise civic explanations.',
      },
      {
        subject: 'Class 6 English',
        chapters: [
          'Honeysuckle & A Pact with the Sun Comprehension',
          'Tenses, Parts of Speech, Active–Passive Basics',
          'Paragraph, Notice & Informal Letter Writing',
        ],
        studyFocus:
          'Sentence construction, grammar accuracy, and structured short-answer writing.',
      },
    ],
    examStrategy: [
      {
        title: 'Write Units in Every Maths Answer',
        detail:
          'In Mensuration and Ratio questions, always state cm, m, sq. cm, or Rs. clearly—most avoidable marks in Class 6 are lost to missing units.',
      },
      {
        title: 'Learn Science Through Examples',
        detail:
          'Pair every NCERT term (like filtration, opaque objects, or conductors) with two real household examples so 2-mark and 3-mark answers stay crisp.',
      },
      {
        title: 'Use Bullet Points in Social Science',
        detail:
          'Break History and Civics answers into 3–4 clear bullet points with underlined keywords rather than long unorganized paragraphs.',
      },
    ],
    samplePrompts: [
      'Explain how to find the LCM and HCF of 24 and 36 step by step for Class 6 Maths.',
      'Class 6 Science: Difference between transparent, translucent, and opaque objects with examples.',
      'What are the main features of the Harappan cities in 4 easy points for exam revision?',
      'Fractions aur Decimals ko convert karne ka simple method Hinglish mein samjhao.',
    ],
    faqs: [
      {
        question: 'Is CONAN AI safe for Class 6 students under India’s DPDP Act?',
        answer:
          'Yes. CONAN AI follows Section 9 of India’s DPDP Act, 2023 with private student chats, zero behavioral tracking of minors, and child-safe non-personalized standards. Parents can review or erase data anytime.',
      },
      {
        question: 'Can Class 6 students get step-by-step NCERT Maths homework help?',
        answer:
          'Yes. Type any Class 6 Maths sum from Integers, Fractions, Mensuration, or Algebra and CONAN AI breaks down each step clearly so the student learns the concept.',
      },
      {
        question: 'Does it support ICSE and State Board Class 6 topics too?',
        answer:
          'Yes. Along with CBSE NCERT chapters, you can ask doubts from ICSE or any Indian State Board Class 6 textbook.',
      },
    ],
  },
  {
    slug: 'class-7-cbse',
    classNumber: 7,
    classLabel: 'Class 7',
    shortTag: 'Core Concept Builder',
    seoTitle: 'Class 7 CBSE & NCERT AI Study Guide — CONAN AI',
    seoDescription:
      'Study Class 7 CBSE & NCERT Maths, Science, Social Science, and English with CONAN AI. Instant step-by-step doubt solving, formulas, and revision notes.',
    keywords:
      'Class 7 CBSE AI tutor, Class 7 NCERT solutions, Class 7 Maths Simple Equations, Class 7 Science Acids Bases Salts, CONAN AI Class 7',
    heroHeading: 'Class 7 CBSE & NCERT Study Guide',
    heroSubtitle:
      'Strengthen reasoning across Simple Equations, Triangles, Heat, Acids & Bases, and Medieval Indian History with clear step-by-step guidance.',
    overviewParagraphs: [
      'Class 7 deepens mathematical reasoning and introduces formal scientific principles like heat transfer, neutralization reactions, electric heating effects, and cellular respiration. Getting comfortable with linear equations and algebraic expressions here makes Class 8 and 9 dramatically easier.',
      'CONAN AI adapts explanations to Class 7 NCERT depth, guiding students through multi-step word problems, balanced science definitions, and structured Social Science answers.',
    ],
    subjects: [
      {
        subject: 'Class 7 Mathematics (NCERT)',
        chapters: [
          'Integers, Fractions & Rational Numbers',
          'Simple Equations & Algebraic Expressions',
          'Lines and Angles, Triangle Properties',
          'Comparing Quantities (Percentage, Profit–Loss, Simple Interest)',
          'Perimeter, Area & Exponents and Powers',
        ],
        studyFocus:
          'Transposing terms cleanly in equations, angle-sum reasoning in geometry, and step-wise percentage/interest calculations.',
      },
      {
        subject: 'Class 7 Science (NCERT)',
        chapters: [
          'Nutrition in Plants & Animals',
          'Heat & Transfer (Conduction, Convection, Radiation)',
          'Acids, Bases and Salts; Physical & Chemical Changes',
          'Respiration in Organisms & Transportation in Animals/Plants',
          'Motion and Time, Electric Current & Light',
        ],
        studyFocus:
          'Distinguishing physical vs. chemical changes, litmus indicator tables, distance-time graphs, and biological flowcharts.',
      },
      {
        subject: 'Class 7 Social Science',
        chapters: [
          'Our Pasts II (Delhi Sultans, Mughal Empire, Bhakti Movement)',
          'Our Environment (Interior of Earth, Air, Water, Ecosystems)',
          'Social & Political Life II (Equality, State Government, Media)',
        ],
        studyFocus:
          'Cause-and-effect connections in Medieval History and clear diagrams of rock cycles and atmospheric layers.',
      },
      {
        subject: 'Class 7 English',
        chapters: [
          'Honeycomb & An Alien Hand Chapters',
          'Direct–Indirect Speech, Clauses, Prepositions',
          'Formal Letters, Story Writing & Comprehension',
        ],
        studyFocus:
          'Grammar transformation rules and writing concise literature answers with textual evidence.',
      },
    ],
    examStrategy: [
      {
        title: 'Check Simple Equations by Substitution',
        detail:
          'After solving for x, plug the answer back into the left-hand side of the equation—it takes 10 seconds and guarantees full accuracy.',
      },
      {
        title: 'Use Comparison Tables in Science',
        detail:
          'Topics like Acids vs. Bases, Aerobic vs. Anaerobic respiration, and Conduction vs. Convection earn full marks fastest when presented in crisp side-by-side tables.',
      },
      {
        title: 'Practice Word Problems Daily',
        detail:
          'In Comparing Quantities (Profit, Loss, Simple Interest), list Given values first before applying the formula.',
      },
    ],
    samplePrompts: [
      'Solve 3(x - 4) = 18 step by step and verify the answer for Class 7 Maths.',
      'Difference between Physical Change and Chemical Change with 4 NCERT examples.',
      'Class 7 Geography: Explain the three types of rocks in the rock cycle simply.',
      'Simple Interest aur Percentage word problems ka easy formula Hinglish mein batao.',
    ],
    faqs: [
      {
        question: 'How can Class 7 students practice NCERT Maths formulas on CONAN AI?',
        answer:
          'Students can ask for chapter-wise formula sheets, step-by-step worked examples, or 5 practice sums with hints from any Class 7 NCERT chapter.',
      },
      {
        question: 'Does CONAN AI explain Class 7 Science diagrams and reactions clearly?',
        answer:
          'Yes. It breaks down processes like photosynthesis, neutralization, and electric circuits into clear numbered steps and revision tables.',
      },
      {
        question: 'Can parents monitor or delete their child’s study history?',
        answer:
          'Yes. Signed-in accounts can clear chat history anytime in Settings, and parents can submit any DPDP Act data request via our Compliance Center.',
      },
    ],
  },
  {
    slug: 'class-8-cbse',
    classNumber: 8,
    classLabel: 'Class 8',
    shortTag: 'Pre-High-School Bridge',
    seoTitle: 'Class 8 CBSE & NCERT AI Study Guide — CONAN AI',
    seoDescription:
      'Master Class 8 CBSE & NCERT Maths, Science, Social Science, and English with CONAN AI. Step-by-step algebra, mensuration, force, and exam revision help.',
    keywords:
      'Class 8 CBSE AI study helper, Class 8 NCERT Maths Factorization, Class 8 Science Force and Pressure, Class 8 CBSE notes, CONAN AI',
    heroHeading: 'Class 8 CBSE & NCERT Study Guide',
    heroSubtitle:
      'Bridge cleanly into high-school concepts—Linear Equations, Algebraic Identities, Factorization, Force & Pressure, Sound, Light, and Modern Indian History.',
    overviewParagraphs: [
      'Class 8 is the crucial bridge between middle school and Classes 9–10 board preparation. Algebraic identities, factorization, exponents, quadrilaterals, force, pressure, and sound appear directly again in Classes 9 and 10 at higher rigor.',
      'With CONAN AI, Class 8 students get step-by-step derivations, identity checks, and crystal-clear conceptual explanations in English, Hindi, or Hinglish.',
    ],
    subjects: [
      {
        subject: 'Class 8 Mathematics (NCERT)',
        chapters: [
          'Rational Numbers & Linear Equations in One Variable',
          'Understanding Quadrilaterals & Data Handling',
          'Squares, Square Roots, Cubes & Cube Roots',
          'Algebraic Expressions, Identities & Factorization',
          'Mensuration (Cylinder, Cuboid, Trapezium), Exponents & Direct/Inverse Proportions',
        ],
        studyFocus:
          'Choosing the right algebraic identity, clean factorization steps, and distinguishing TSA vs. LSA vs. Volume in Mensuration.',
      },
      {
        subject: 'Class 8 Science (NCERT)',
        chapters: [
          'Crop Production & Microorganisms: Friend and Foe',
          'Coal, Petroleum, Combustion and Flame',
          'Conservation of Plants & Animals; Reproduction & Adolescence',
          'Force and Pressure, Friction & Sound',
          'Chemical Effects of Electric Current & Light',
        ],
        studyFocus:
          'Applying P = F/A numericals, understanding electroplating, laws of reflection, and frequency–amplitude concepts.',
      },
      {
        subject: 'Class 8 Social Science',
        chapters: [
          'Our Pasts III (1857 Revolt, Colonialism, Indian National Movement)',
          'Resources and Development (Land, Soil, Agriculture, Industries)',
          'Social & Political Life III (Indian Constitution, Parliament, Judiciary)',
        ],
        studyFocus:
          'Understanding Constitutional ideals, Freedom Struggle chronology, and resource conservation case studies.',
      },
      {
        subject: 'Class 8 English',
        chapters: [
          'Honeydew & It So Happened Literature',
          'Modals, Active–Passive Voice, Reported Speech',
          'Article, Debate & Formal Application Writing',
        ],
        studyFocus:
          'Clear grammar mechanics and well-structured long-answer writing.',
      },
    ],
    examStrategy: [
      {
        title: 'Master the Four Core Algebraic Identities',
        detail:
          'Memorize and verify (a+b)², (a-b)², (a+b)(a-b), and (x+a)(x+b)—these unlock both Class 8 Factorization and Class 9 Polynomials.',
      },
      {
        title: 'Separate Surface Area and Volume Formulas',
        detail:
          'Draw a quick rough sketch of the cube, cuboid, or cylinder before picking Total Surface Area, Curved Surface Area, or Volume.',
      },
      {
        title: 'Link Civics Terms to Real Institutions',
        detail:
          'Understand roles of Parliament, Supreme Court, and Fundamental Rights conceptually so case-based questions feel effortless.',
      },
    ],
    samplePrompts: [
      'Factorize x² + 7x + 12 and 49p² - 36 step by step for Class 8 NCERT Maths.',
      'Explain why school bags have wide straps using the Force and Pressure formula.',
      'Summarize the main causes of the Revolt of 1857 in 5 clear points for Class 8 History.',
      'Direct aur Inverse Proportion mein kya difference hai? Simple Hinglish examples do.',
    ],
    faqs: [
      {
        question: 'Can CONAN AI help Class 8 students prepare for Olympiads and school exams?',
        answer:
          'Yes. You can ask for both standard NCERT chapter explanations and slightly higher-order logical reasoning questions for Maths and Science Olympiads.',
      },
      {
        question: 'Does CONAN AI show proper algebraic steps instead of just the final answer?',
        answer:
          'Yes. Every factorization, linear equation, and mensuration problem shows the formula, intermediate substitutions, and unit check.',
      },
      {
        question: 'Can I revise Class 8 Civics and History in point-wise format?',
        answer:
          'Yes. Just ask for 3-mark or 5-mark structured bullet points on any NCERT Social Science topic.',
      },
    ],
  },
  {
    slug: 'class-9-cbse',
    classNumber: 9,
    classLabel: 'Class 9',
    shortTag: 'High School & Board Foundation',
    seoTitle: 'Class 9 CBSE & NCERT AI Tutor & Study Guide — CONAN AI',
    seoDescription:
      'Ace Class 9 CBSE & NCERT Maths, Physics, Chemistry, Biology & SST with CONAN AI. Step-by-step equations of motion, polynomials, mole concept & revision notes.',
    keywords:
      'Class 9 CBSE AI tutor, Class 9 NCERT Maths Polynomials Triangles, Class 9 Science Motion Gravitation Atoms Molecules, CBSE Class 9 study guide, CONAN AI',
    heroHeading: 'Class 9 CBSE & NCERT Study Guide',
    heroSubtitle:
      'Master the big leap into high school—Polynomials, Euclidean Geometry, Equations of Motion, Gravitation, Mole Concept, Cell Biology, and the French Revolution.',
    overviewParagraphs: [
      'Class 9 is widely recognized as the toughest conceptual jump in Indian schooling. Science splits into rigorous Physics numericals (kinematics, Newton’s laws, gravitation, work & energy), quantitative Chemistry (atoms, molecules, atomic structure), and detailed Biology (cells, tissues). Mathematics introduces formal geometric proofs and polynomials.',
      'CONAN AI acts as a patient daily study partner for Class 9 CBSE, ICSE, and State Board students—breaking down theorems, derivations, and numericals step by step in English or Hinglish.',
    ],
    subjects: [
      {
        subject: 'Class 9 Mathematics (NCERT)',
        chapters: [
          'Number Systems & Polynomials (Remainder & Factor Theorems)',
          'Coordinate Geometry & Linear Equations in Two Variables',
          'Lines & Angles, Triangles (Congruence), Quadrilaterals & Circles',
          'Heron’s Formula, Surface Areas and Volumes, Statistics',
        ],
        studyFocus:
          'Structured geometric proof format (Given, To Prove, Construction, Proof), congruence criteria (SAS, ASA, SSS, RHS), and Heron’s formula calculations.',
      },
      {
        subject: 'Class 9 Science — Physics, Chemistry & Biology',
        chapters: [
          'Physics: Motion, Force & Laws of Motion, Gravitation, Work & Energy, Sound',
          'Chemistry: Matter in Our Surroundings, Is Matter Around Us Pure, Atoms & Molecules, Structure of the Atom',
          'Biology: Fundamental Unit of Life (Cell), Tissues, Improvement in Food Resources',
        ],
        studyFocus:
          'Graphical derivation of the three equations of motion, SI unit conversions, writing chemical formulae using valency, and cell organelle comparisons.',
      },
      {
        subject: 'Class 9 Social Science',
        chapters: [
          'History: The French Revolution, Russian Revolution, Nazism & the Rise of Hitler',
          'Geography: India — Size & Location, Physical Features, Drainage, Climate, Population',
          'Civics & Economics: Constitutional Design, Electoral Politics, People as Resource, Poverty',
        ],
        studyFocus:
          'Analytical 3-mark and 5-mark answers, monsoon mechanism clarity, and NCERT Economics case examples.',
      },
      {
        subject: 'Class 9 English & IT/CS',
        chapters: [
          'Beehive & Moments Literature Analysis',
          'Integrated Grammar (Determiners, Tenses, Modals, Reported Speech)',
          'Descriptive Paragraphs, Diary Entry & Story Writing',
        ],
        studyFocus:
          'Theme-based literature answers and zero-error grammar editing.',
      },
    ],
    examStrategy: [
      {
        title: 'Follow Formal Proof Structure in Geometry',
        detail:
          'Every Class 9 Triangles, Quadrilaterals, and Circles proof should explicitly include Given, To Prove, Proof with bracketed reasons, and Q.E.D.',
      },
      {
        title: 'Convert All Physics Units to SI First',
        detail:
          'Always convert km/h to m/s (multiply by 5/18) and minutes to seconds before substituting into v = u + at or s = ut + ½at².',
      },
      {
        title: 'Practice Chemical Formula Criss-Cross Daily',
        detail:
          'Master polyatomic ion valencies (SO₄²⁻, CO₃²⁻, NO₃⁻, NH₄⁺) early—they power both Class 9 and Class 10 Chemistry.',
      },
    ],
    samplePrompts: [
      'Derive the three equations of motion graphically for Class 9 Physics NCERT.',
      'Prove that angles opposite to equal sides of an isosceles triangle are equal (Class 9 Maths).',
      'Explain Rutherford’s gold foil experiment, observations, and drawbacks in exam format.',
      'Class 9 Chemistry: Valency se chemical formula kaise banate hain? Hinglish mein samjhao.',
    ],
    faqs: [
      {
        question: 'Does CONAN AI solve Class 9 Physics numericals with step-by-step formulas?',
        answer:
          'Yes. Every Motion, Force, Gravitation, and Work-Energy numerical lists Given values, SI conversions, formula selection, substitution, and final unit verification.',
      },
      {
        question: 'Can it help with Class 9 NCERT Geometry proofs?',
        answer:
          'Yes. CONAN AI formats proofs cleanly with Given, To Prove, Construction, and step-by-step logical reasons matching CBSE exam standards.',
      },
      {
        question: 'Is Class 9 syllabus useful for Class 10 and JEE/NEET foundations?',
        answer:
          'Absolutely. Strong Class 9 command over Kinematics, Atomic Structure, and Polynomials directly prepares you for Class 11 Science and competitive foundations.',
      },
    ],
  },
  {
    slug: 'class-10-cbse',
    classNumber: 10,
    classLabel: 'Class 10',
    shortTag: 'Board Exam Preparation',
    seoTitle: 'Class 10 CBSE Board Exam AI Tutor & NCERT Guide — CONAN AI',
    seoDescription:
      'Prepare for Class 10 CBSE Board Exams with CONAN AI. Step-by-step NCERT Maths, Science, SST & English doubt solving, formulas, and 3/5-mark board practice.',
    keywords:
      'Class 10 CBSE AI tutor, Class 10 Board Exam preparation AI, Class 10 NCERT Maths Trigonometry Quadratic Equations, Class 10 Science Light Electricity Carbon Compounds, CONAN AI Class 10',
    heroHeading: 'Class 10 CBSE Board Exam & NCERT Study Guide',
    heroSubtitle:
      'Your complete daily companion for Class 10 Board success—NCERT Maths, Physics, Chemistry, Biology, Social Science, and English explained in CBSE marking-scheme clarity.',
    overviewParagraphs: [
      'Class 10 Board Examinations reward conceptual clarity, NCERT accuracy, neat step-wise presentation, and strong command over competency-based and case-study questions. High-weightage chapters like Quadratic Equations, Trigonometry, Triangles, Light, Electricity, Carbon and its Compounds, Life Processes, and Nationalism in India decide top board percentages.',
      'CONAN AI helps Class 10 CBSE, ICSE, and State Board students resolve late-night doubts instantly—showing exact step-marking steps in Maths and Science, balanced chemical equations, ray-diagram sign conventions, and structured 3-mark and 5-mark Social Science points.',
    ],
    subjects: [
      {
        subject: 'Class 10 Mathematics (Standard & Basic NCERT)',
        chapters: [
          'Real Numbers, Polynomials & Pair of Linear Equations',
          'Quadratic Equations & Arithmetic Progressions (AP)',
          'Triangles (BPT / Thales Theorem) & Coordinate Geometry',
          'Introduction to Trigonometry, Identities & Heights and Distances',
          'Circles, Areas Related to Circles, Surface Areas & Volumes, Statistics & Probability',
        ],
        studyFocus:
          'Proving trigonometric identities without skipping steps, BPT riders, AP nth-term/sum word problems, and cumulative frequency (ogive/median) accuracy.',
      },
      {
        subject: 'Class 10 Science (Physics, Chemistry & Biology)',
        chapters: [
          'Chemistry: Chemical Reactions & Equations, Acids Bases & Salts, Metals & Non-metals, Carbon & Its Compounds',
          'Physics: Light (Reflection & Refraction), Human Eye, Electricity, Magnetic Effects of Electric Current',
          'Biology: Life Processes, Control & Coordination, How Do Organisms Reproduce, Heredity, Our Environment',
        ],
        studyFocus:
          'New Cartesian Sign Convention for mirrors/lenses, Ohm’s Law & series-parallel circuit numericals, IUPAC nomenclature & homologous series, and Mendel’s crosses.',
      },
      {
        subject: 'Class 10 Social Science (History, Geography, Civics, Eco)',
        chapters: [
          'History: Rise of Nationalism in Europe, Nationalism in India, Print Culture',
          'Geography: Resources & Development, Agriculture, Minerals, Manufacturing Industries',
          'Civics: Power Sharing, Federalism, Political Parties, Outcomes of Democracy',
          'Economics: Development, Sectors of Indian Economy, Money & Credit, Globalisation',
        ],
        studyFocus:
          'Crisp 3-mark and 5-mark heading-plus-explanation answers aligned with CBSE marking schemes and map-work precision.',
      },
      {
        subject: 'Class 10 English & Computer Applications',
        chapters: [
          'First Flight & Footprints Without Feet Character/Theme Questions',
          'Analytical Paragraph & Formal Letters (Editor, Order, Enquiry, Complaint)',
          'Grammar Gap-Filling, Editing & Reported Speech',
        ],
        studyFocus:
          'Format-accurate letters, data-driven analytical paragraphs, and value-based literature responses.',
      },
    ],
    examStrategy: [
      {
        title: 'Stick Strictly to New Cartesian Sign Convention',
        detail:
          'In Light (1/f = 1/v + 1/u and 1/f = 1/v - 1/u), always write u as negative and verify focal length sign for concave vs. convex before calculating.',
      },
      {
        title: 'Write Balanced Equations with Physical States',
        detail:
          'In Class 10 Chemistry, balancing equations and noting (s), (l), (g), (aq) plus reaction conditions (heat, sunlight, catalyst) secures full board credit.',
      },
      {
        title: 'Structure 5-Mark SST Answers with Subheadings',
        detail:
          'Write 5 distinct, bolded subheadings with 2 crisp lines under each so examiners can award marks smoothly at a glance.',
      },
      {
        title: 'Practice Competency & Assertion–Reason Questions',
        detail:
          'Ask CONAN AI to quiz you with 5 CBSE-pattern Assertion–Reason and Case-Study questions after finishing any chapter.',
      },
    ],
    samplePrompts: [
      'Prove (sin A + cosec A)² + (cos A + sec A)² = 7 + tan² A + cot² A step by step for Class 10 Boards.',
      'Class 10 Electricity: Three resistors 2Ω, 3Ω, 6Ω — how to connect them to get total resistance 4Ω and 1Ω?',
      'Give 5 board-exam points on the Civil Disobedience Movement & Salt March for Class 10 History.',
      'Carbon and its Compounds mein esterification aur saponification reaction Hinglish mein samjhao.',
    ],
    faqs: [
      {
        question: 'Can CONAN AI help prepare for both Class 10 Maths Standard and Basic?',
        answer:
          'Yes. You can practice NCERT textbook questions for Maths Basic as well as NCERT Exemplar and higher-order Trigonometry, Triangles, and Quadratic word problems for Maths Standard.',
      },
      {
        question: 'Does CONAN AI generate CBSE 2-mark, 3-mark, and 5-mark board answers?',
        answer:
          'Yes. Mention the mark weightage (for example, "give a 5-mark CBSE answer on Federalism") and CONAN AI structures headings and key NCERT points accordingly.',
      },
      {
        question: 'Can I upload photos of Class 10 numericals or handwritten doubts?',
        answer:
          'Yes. Eligible plans in the CONAN AI workspace allow uploading clear photos of textbook problems or handwritten sums for step-by-step solving.',
      },
    ],
  },
  {
    slug: 'class-11-cbse',
    classNumber: 11,
    classLabel: 'Class 11',
    shortTag: 'Senior Secondary Stream Foundation',
    seoTitle: 'Class 11 CBSE & NCERT AI Tutor & Study Guide — CONAN AI',
    seoDescription:
      'Master Class 11 CBSE & NCERT Physics, Chemistry, Maths, Biology, Economics & Python with CONAN AI. Derivations, numericals, and conceptual clarity in Hinglish.',
    keywords:
      'Class 11 CBSE AI tutor, Class 11 Physics derivations NCERT, Class 11 Chemistry Thermodynamics Bonding, Class 11 Maths Limits Derivatives, CONAN AI Class 11',
    heroHeading: 'Class 11 CBSE & NCERT Study Guide',
    heroSubtitle:
      'Navigate the senior-secondary jump across Science, Commerce, and Humanities—Calculus foundations, Rotational Mechanics, Organic Chemistry, Economics, and Python.',
    overviewParagraphs: [
      'Class 11 introduces deep specialized streams—PCM, PCB, Commerce, and Humanities—where syllabus depth expands rapidly compared to Class 10. Foundations built in Class 11 directly govern Class 12 Board performance as well as JEE, NEET, and CUET readiness.',
      'CONAN AI delivers rigorous step-by-step derivations, free-body diagram reasoning, organic reaction mechanisms, accounting/economics clarity, and runnable Python programs tailored to NCERT Class 11 syllabi.',
    ],
    subjects: [
      {
        subject: 'Class 11 Physics (NCERT Part I & II)',
        chapters: [
          'Units & Measurements, Motion in a Straight Line & Plane (Vectors, Projectiles)',
          'Laws of Motion, Work Energy & Power, System of Particles & Rotational Motion',
          'Gravitation, Mechanical Properties of Solids & Fluids',
          'Thermodynamics, Kinetic Theory, Oscillations (SHM) & Waves',
        ],
        studyFocus:
          'Vector resolution, free-body diagrams (FBD), conservation of linear/angular momentum, and thermodynamic PV-work sign conventions.',
      },
      {
        subject: 'Class 11 Chemistry (NCERT Part I & II)',
        chapters: [
          'Some Basic Concepts (Mole Concept & Stoichiometry), Structure of Atom',
          'Classification of Elements & Chemical Bonding (VSEPR, Hybridization, MOT)',
          'Thermodynamics, Equilibrium (Chemical & Ionic), Redox Reactions',
          'Organic Chemistry Basics (GOC, Inductive/Resonance Effects) & Hydrocarbons',
        ],
        studyFocus:
          'Limiting reagent stoichiometry, VSEPR geometry predictions, Le Chatelier’s principle, pH numericals, and GOC stability rules.',
      },
      {
        subject: 'Class 11 Mathematics (NCERT)',
        chapters: [
          'Sets, Relations & Functions, Trigonometric Functions',
          'Complex Numbers, Linear Inequalities, Permutations & Combinations, Binomial Theorem',
          'Sequences & Series, Straight Lines, Conic Sections & 3D Geometry',
          'Limits and Derivatives, Statistics & Probability',
        ],
        studyFocus:
          'Trigonometric identities, Permutations vs. Combinations selection logic, Conic standard forms, and first-principle derivatives.',
      },
      {
        subject: 'Class 11 Biology, Commerce & Computer Science',
        chapters: [
          'Biology: Biological Classification, Plant/Animal Kingdom, Cell Cycle, Photosynthesis, Respiration, Human Physiology',
          'Economics & Commerce: Microeconomics Demand/Supply, Statistics for Economics, Financial Accounting',
          'Computer Science: Python Fundamentals, Lists, Tuples, Dictionaries, Boolean Logic',
        ],
        studyFocus:
          'NCERT line-by-line Biology precision, economic curve shifts, and clean dry-run Python code explanations.',
      },
    ],
    examStrategy: [
      {
        title: 'Never Skip General Organic Chemistry (GOC)',
        detail:
          'Inductive effect, resonance, hyperconjugation, and carbocation stability in Class 11 determine 70% of your ease in Class 12 Organic Chemistry.',
      },
      {
        title: 'Draw Free-Body Diagrams Before Equations',
        detail:
          'In Laws of Motion and Rotational Dynamics, resolving all forces along axes first eliminates sign errors.',
      },
      {
        title: 'Build Strong Limits & Trigonometry Early',
        detail:
          'Class 12 Continuity, Differentiation, and Integration rely heavily on Class 11 Trigonometric transformations and standard limits.',
      },
    ],
    samplePrompts: [
      'Derive the trajectory equation, time of flight, and horizontal range of a projectile (Class 11 Physics).',
      'Explain sp, sp², and sp³ hybridization with VSEPR shapes of CH₄, NH₃, and H₂O.',
      'Evaluate lim (x→0) (sin 5x / sin 3x) step by step for Class 11 Maths.',
      'Class 11 Python: Write a program to count frequency of words in a sentence using a dictionary.',
    ],
    faqs: [
      {
        question: 'Does CONAN AI cover Class 11 Physics and Chemistry derivations cleanly?',
        answer:
          'Yes. Every derivation is formatted with clear assumptions, clean LaTeX equations, boundary conditions, and final boxed formulas.',
      },
      {
        question: 'Can Commerce and Humanities Class 11 students use CONAN AI?',
        answer:
          'Yes. CONAN AI supports Microeconomics, Statistics, Accountancy concepts, History, Political Science, Geography, English, and Computer Science.',
      },
      {
        question: 'Does it help connect Class 11 NCERT concepts to JEE/NEET/CUET basics?',
        answer:
          'Yes. You can start with NCERT level clarity and ask for conceptual multi-step application questions whenever you are ready.',
      },
    ],
  },
  {
    slug: 'class-12-cbse',
    classNumber: 12,
    classLabel: 'Class 12',
    shortTag: 'Senior Board & CUET / JEE / NEET Base',
    seoTitle: 'Class 12 CBSE Board Exam AI Tutor & NCERT Guide — CONAN AI',
    seoDescription:
      'Score high in Class 12 CBSE Board Exams with CONAN AI. Step-by-step NCERT Physics, Chemistry, Maths Calculus, Biology, Economics & Python doubt solving.',
    keywords:
      'Class 12 CBSE AI tutor, Class 12 Board Exam NCERT solutions, Class 12 Physics Electrostatics Optics derivations, Class 12 Maths Integrals Matrices, Class 12 Organic Chemistry, CONAN AI Class 12',
    heroHeading: 'Class 12 CBSE Board Exam & NCERT Study Guide',
    heroSubtitle:
      'High-precision preparation for Class 12 Boards and CUET—master Calculus, Electrostatics, Optics, Organic Named Reactions, Genetics, Macroeconomics, and Python/SQL.',
    overviewParagraphs: [
      'Class 12 Board Examinations demand both deep NCERT mastery and crystal-clear written presentation—whether deriving Gauss’s Law applications, solving definite integrals, writing multi-step organic conversions, explaining DNA replication, or analyzing Macroeconomics national income.',
      'CONAN AI gives Class 12 students a calm, distraction-free study desk with exact step-by-step mathematical notation, reaction mechanisms, case-based board practice, and bilingual English/Hinglish explanations.',
    ],
    subjects: [
      {
        subject: 'Class 12 Mathematics (NCERT Part I & II)',
        chapters: [
          'Relations & Functions, Inverse Trigonometric Functions',
          'Matrices & Determinants (Matrix Method for Linear Systems)',
          'Continuity, Differentiability, Applications of Derivatives (Maxima/Minima)',
          'Integrals, Applications of Integrals & Differential Equations',
          'Vectors, 3D Geometry (Shortest Distance), Linear Programming & Bayes’ Theorem Probability',
        ],
        studyFocus:
          'Integration by parts & partial fractions, shortest distance between skew lines, linear differential equations (Integrating Factor), and Bayes’ Theorem tree clarity.',
      },
      {
        subject: 'Class 12 Physics (NCERT Part I & II)',
        chapters: [
          'Electrostatics (Gauss’s Law, Capacitance) & Current Electricity (Kirchhoff’s Rules)',
          'Moving Charges & Magnetism, EMI & Alternating Current (LCR Resonance)',
          'Ray Optics (Lens Maker’s Formula, Instruments) & Wave Optics (YDSE)',
          'Dual Nature, Atoms, Nuclei & Semiconductor Electronics',
        ],
        studyFocus:
          'Clean vector-form derivations, phasor diagrams in AC circuits, optical sign conventions, and NCERT back-exercise numericals.',
      },
      {
        subject: 'Class 12 Chemistry (NCERT Part I & II)',
        chapters: [
          'Physical: Solutions (Colligative Properties), Electrochemistry (Nernst Equation), Chemical Kinetics',
          'Inorganic: d- and f-Block Elements, Coordination Compounds (CFT, IUPAC)',
          'Organic: Haloalkanes, Alcohols Phenols Ethers, Aldehydes Ketones Carboxylic Acids, Amines, Biomolecules',
        ],
        studyFocus:
          'Nernst equation & first-order half-life numericals, Aldol/Cannizzaro/Hoffmann/Reimer-Tiemann named reactions, and distinguishing chemical tests (Tollens, Fehling, Iodoform, Hinsberg).',
      },
      {
        subject: 'Class 12 Biology, Economics & Computer Science',
        chapters: [
          'Biology: Reproduction, Molecular Basis of Inheritance, Biotechnology, Ecology',
          'Economics: Macroeconomics (National Income, Money & Banking, Balance of Payments) & Indian Economic Development',
          'Computer Science: Python File Handling, Stack, Computer Networks, MySQL Queries',
        ],
        studyFocus:
          'Exact NCERT Biology terminology, Macroeconomics numerical methods (Value Added, Income, Expenditure), and error-free SQL queries.',
      },
    ],
    examStrategy: [
      {
        title: 'Revise All Named Organic Reactions & Tests Together',
        detail:
          'Keep a consolidated sheet of Aldol, Cannizzaro, Sandmeyer, Gabriel Phthalimide, Rosenmund, and distinguishing tests—they appear in almost every CBSE paper.',
      },
      {
        title: 'Verify Conditions in Calculus & 3D Geometry',
        detail:
          'Always include "+ C" in indefinite integrals, check second-derivative sign in maxima/minima, and verify unit direction vectors in 3D Geometry.',
      },
      {
        title: 'Practice NCERT Back-Exercise & Exemplar Numericals',
        detail:
          'Over 85% of CBSE Class 12 Physics and Chemistry numericals mirror NCERT in-text examples and back exercises closely.',
      },
      {
        title: 'Master Case-Based & Competency Questions',
        detail:
          'Use CONAN AI to practice 4-mark case-study passages across Physics, Biology, Maths, and Economics before pre-boards.',
      },
    ],
    samplePrompts: [
      'Derive the Lens Maker’s Formula step by step with sign convention for Class 12 Physics Boards.',
      'Solve ∫ (x · e^x) / (1 + x)² dx step by step using Class 12 NCERT Integration.',
      'Distinguish between Propanal and Propanone, and Aniline and Ethanamine using CBSE chemical tests.',
      'Class 12 Macroeconomics: GDP at MP se NNP at FC (National Income) nikalne ka formula Hinglish mein samjhao.',
    ],
    faqs: [
      {
        question: 'Does CONAN AI cover Class 12 CBSE Physics derivations and Maths Calculus?',
        answer:
          'Yes. It provides complete step-by-step NCERT derivations (Electrostatics, AC, Optics, Semiconductors) and full LaTeX-formatted Calculus, Matrices, Vectors, and Probability solutions.',
      },
      {
        question: 'Can Class 12 Chemistry students practice Organic conversions and named reactions?',
        answer:
          'Yes. Ask for any multi-step organic conversion, reagent role, distinguishing test, or named reaction mechanism aligned with NCERT Class 12 Chemistry.',
      },
      {
        question: 'Does CONAN AI support Class 12 Computer Science (Python & SQL) and Economics?',
        answer:
          'Yes. You can debug Python file-handling or stack programs, practice MySQL queries, and solve Macroeconomics National Income numericals step by step.',
      },
    ],
  },
];

export const CBSE_CLASS_GUIDE_MAP: Record<CbseClassSlug, CbseClassGuide> = CBSE_CLASS_GUIDES.reduce(
  (acc, item) => {
    acc[item.slug] = item;
    return acc;
  },
  {} as Record<CbseClassSlug, CbseClassGuide>,
);
