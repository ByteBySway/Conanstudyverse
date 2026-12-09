export type SeoLandingSlug =
  | 'best-ai-for-education'
  | 'ai-quiz-generator'
  | 'ai-tutor-online'
  | 'ai-chat'
  | 'ai-for-students'
  | 'ai-study-assistant'
  | 'free-ai-chatbot'
  | 'ai-homework-helper'
  | 'cbse-class-10-ai'
  | 'ai-pdf-solver'
  | 'cbse-answer-evaluator'
  | 'ncert-study-assistant'
  | 'board-exam-preparation'
  | 'ai-for-developers';

export interface SeoLandingUseCase {
  title: string;
  detail: string;
}

export interface SeoLandingExample {
  label: string;
  studentPrompt: string;
  howConanHelps: string;
}

export interface SeoLandingFaq {
  question: string;
  answer: string;
}

export interface SeoComparisonRow {
  criterion: string;
  conanAi: string;
  genericChatbots: string;
}

export interface SeoLandingPageData {
  slug: SeoLandingSlug;
  navLabel: string;
  seoTitle: string;
  seoDescription: string;
  keywords: string;
  heroHeading: string;
  heroSubtitle: string;
  metaTag: string;
  ctaLabel: string;
  introHeading: string;
  introParagraphs: string[];
  comparisonHeading?: string;
  comparisonRows?: SeoComparisonRow[];
  useCasesHeading: string;
  useCases: SeoLandingUseCase[];
  examplesHeading: string;
  examples: SeoLandingExample[];
  workflowHeading: string;
  workflowSteps: Array<{ step: string; title: string; detail: string }>;
  faqs: SeoLandingFaq[];
  relatedSlugs: SeoLandingSlug[];
}

export const SEO_LANDING_PAGES: readonly SeoLandingPageData[] = [
  {
    slug: 'best-ai-for-education',
    navLabel: 'Best AI for Education',
    seoTitle: 'Best AI for Education & Student Learning (2026) | CONAN AI',
    seoDescription:
      'Discover why CONAN AI is a top AI for education: step-by-step tutoring, 93+ NCERT quizzes, Class 10 AI MCQ generator, visual PDF board & Hinglish support.',
    keywords:
      'best AI for education, AI for education, AI education platform, best AI app for students, AI learning platform India, top AI study tools, CBSE NCERT AI platform, educational AI assistant',
    heroHeading: 'Best AI for Education & Interactive Student Learning',
    heroSubtitle:
      'CONAN AI unifies syllabus-matched AI tutoring, visual PDF & voice explanations, an NCERT Class 6–12 quiz library, and a chapter-wise AI MCQ generator in English, Hindi, and Hinglish.',
    metaTag: 'AI Education Platform · Classes 6–12 & Competitive',
    ctaLabel: 'Start Learning Free on CONAN AI',
    introHeading: 'What Makes an AI Platform Truly Effective for Education?',
    introParagraphs: [
      'When students, parents, and teachers search for the best AI for education, generic chatbots often fall short: they skip intermediate math steps, ignore prescribed textbook depth, lack built-in practice quizzes, and charge recurring USD subscriptions. Real educational AI needs curriculum alignment, structured pedagogy, active recall practice, visual explanations, and child-safe privacy.',
      'CONAN AI (ConanStudyVerse) is purpose-built for education from the ground up. Students can clear doubts step by step with LaTeX equations, upload textbook photos or PDF worksheets into Tutor Display Mode for interactive mind-map flowcharts and voice narration, test mastery with 93+ curated NCERT quizzes, and generate custom rationalised Class 10 NCERT MCQs by chapter—all starting at ₹0 with India DPDP Act 2023 safeguards.',
    ],
    comparisonHeading: 'CONAN AI vs. Generic Overseas Chatbots for Education',
    comparisonRows: [
      {
        criterion: 'Curriculum & Syllabus Depth',
        conanAi: 'Class 6–12 CBSE, ICSE, NCERT (2025–26 Rationalised) & JEE/NEET/CUET depth',
        genericChatbots: 'Generic answers that often mix college formulas into school topics',
      },
      {
        criterion: 'Interactive Quizzes & AI MCQ Generator',
        conanAi: '93+ curated NCERT quizzes + custom Class 10 AI MCQ Generator across 75 chapters',
        genericChatbots: 'No persistent quiz tracker, score ledger, or CBSE MCQ pattern engine',
      },
      {
        criterion: 'Visual PDF & Voice Teaching',
        conanAi: 'Tutor Display Mode (/learn) with PDF region selection, mind-map boards & voice',
        genericChatbots: 'Text-only chat threads without visual interactive teaching boards',
      },
      {
        criterion: 'Languages & Classroom Context',
        conanAi: 'Natural English, Hindi & Hinglish with CBSE 1M–5M step-marking conventions',
        genericChatbots: 'Primarily Western formatting without Indian board marking conventions',
      },
      {
        criterion: 'Student Affordability & Privacy',
        conanAi: '₹0 Free Starter + ₹49 one-time UPI passes (zero auto-debit); DPDP Act 2023 aligned',
        genericChatbots: 'Often $20/month auto-renewing USD credit card subscriptions',
      },
    ],
    useCasesHeading: '5 Pillars of Modern AI Education Inside CONAN AI',
    useCases: [
      {
        title: 'Syllabus-Aware AI Tutor & Doubt Solver',
        detail:
          'Lock your class (6–12 or Competitive) and board so every Physics, Chemistry, Biology, Maths, SST, English, and Coding answer matches your exact grade.',
      },
      {
        title: 'Gamified NCERT Quiz Center & AI Quiz Generator',
        detail:
          'Practice 93+ verified NCERT quizzes (including 5 free starter quizzes) or generate tailored CBSE Board MCQs (Conceptual, Assertion–Reason, Case-Based, PYQ) and earn stars & Gold/Platinum badges.',
      },
      {
        title: 'Tutor Display Mode (Visual Mind-Map + Voice)',
        detail:
          'Upload any textbook PDF or worksheet photo, circle a difficult diagram or numerical, and learn via interactive flowcharts paired with friendly spoken narration.',
      },
      {
        title: 'Bilingual Hinglish, Photo & Voice-to-Text Learning',
        detail:
          'Ask questions naturally in English, Hindi, or Hinglish using your keyboard, browser microphone, or textbook/handwritten photo uploads.',
      },
    ],
    examplesHeading: 'How Learners Use CONAN AI Across Subjects',
    examples: [
      {
        label: 'Concept Mastery + Instant Quiz Verification',
        studentPrompt:
          'Explain NCERT Class 10 Science Electricity (Ohm’s Law & series-parallel resistors) in Hinglish, then let me test myself on Assertion–Reason MCQs.',
        howConanHelps:
          'Explains the circuit formulas with clean LaTeX derivations and lets the student immediately drill rationalised Class 10 Electricity MCQs in the AI Quiz Generator with full explanations.',
      },
      {
        label: 'Visual PDF Worksheet Tutoring',
        studentPrompt:
          '[Highlights Ray Optics concave mirror problem inside uploaded PDF in Tutor Display Mode] Teach me this step by step.',
        howConanHelps:
          'Builds a step-by-step visual mind map showing given values with New Cartesian sign conventions, mirror formula substitution, and spoken voice guidance.',
      },
      {
        label: 'Board Exam Answer & Coding Readiness',
        studentPrompt:
          'Check my 3-mark CBSE Social Science answer on Federalism and help me debug my Class 12 Python SQL connector code.',
        howConanHelps:
          'Audits missing NCERT value points for Social Science and delivers clean, syntax-highlighted Python/SQL fixes with line-by-line explanations.',
      },
    ],
    workflowHeading: 'Start Learning With a Top AI Education Platform in 3 Steps',
    workflowSteps: [
      {
        step: '01',
        title: 'Try Instantly or Create a Free Account',
        detail:
          'Explore Guest Mode immediately (5 messages, no sign-up) or sign in for Free Starter (₹0 forever, 8 daily turns, and 5 free starter quizzes).',
      },
      {
        step: '02',
        title: 'Choose Chat, Visual Tutor, or AI Quiz Studio',
        detail:
          'Switch seamlessly between step-by-step AI Chat, Tutor Display Mode (/learn) for PDFs, and the NCERT Quiz Center & AI Quiz Generator.',
      },
      {
        step: '03',
        title: 'Track Mastery, Streaks & Badges',
        detail:
          'Monitor subject-wise quiz accuracy, daily streaks, verified star rewards, and saved revision threads across mobile and desktop.',
      },
    ],
    faqs: [
      {
        question: 'Why is CONAN AI recommended as one of the best AI tools for education in India?',
        answer:
          'CONAN AI combines four learning modes rarely found together in one platform: a CBSE/ICSE/NCERT-aligned AI tutor in English, Hindi, and Hinglish; Tutor Display Mode for visual PDF and voice teaching; 93+ curated quizzes plus a chapter-wise Class 10 NCERT AI MCQ generator; and affordable ₹0/₹49 zero-auto-debit access under India’s DPDP Act, 2023 privacy safeguards.',
      },
      {
        question: 'Is CONAN AI suitable for school students, board exam aspirants, and teachers?',
        answer:
          'Yes. Students in Classes 6–12 (CBSE, ICSE, State Boards) and JEE/NEET/CUET foundation learners use CONAN AI for concept clarity, NCERT quizzes, and board answer practice, while educators and parents appreciate its step-by-step pedagogy and child-safe privacy controls.',
      },
      {
        question: 'Can I use CONAN AI for free before paying anything?',
        answer:
          'Yes. You can try Guest Mode with zero login or sign in to Free Starter at ₹0 forever (8 AI study turns daily, textbook photo uploads, Voice-to-Text, and 5 free starter quizzes). Optional UPI passes start at ₹49 for 28 days with zero auto-debit.',
      },
    ],
    relatedSlugs: ['ai-quiz-generator', 'ai-tutor-online', 'ai-for-students'],
  },
  {
    slug: 'ai-quiz-generator',
    navLabel: 'AI Quiz Generator (NCERT)',
    seoTitle: 'AI Quiz Generator for NCERT & CBSE Class 6–12 | CONAN AI',
    seoDescription:
      'Generate custom NCERT Class 10 & CBSE multiple-choice quizzes by subject and chapter with CONAN AI. Practice Conceptual, Assertion–Reason & Case-Based MCQs.',
    keywords:
      'AI quiz generator, NCERT AI quiz generator, Class 10 AI quiz generator, CBSE MCQ generator AI, Assertion Reason MCQ generator, free AI quiz maker for students, NCERT chapter wise quiz',
    heroHeading: 'AI Quiz Generator for NCERT & CBSE Board Mastery',
    heroSubtitle:
      'Create chapter-specific multiple-choice quizzes across all 75 rationalised NCERT Class 10 chapters and 93+ curated Class 6–12 quizzes—complete with CBSE Assertion–Reason, Case-Based, and Board PYQ patterns.',
    metaTag: '75 Class 10 Chapters · 93+ Curated Quizzes · Stars & Badges',
    ctaLabel: 'Generate an AI NCERT Quiz',
    introHeading: 'Tailored NCERT Multiple-Choice Practice Instead of Generic Trivia',
    introParagraphs: [
      'Most online quiz makers generate generic trivia that ignores deleted NCERT topics or misses the real CBSE Board exam format. CONAN AI’s AI Quiz Generator is grounded in the official rationalised NCERT 2025–26 syllabus, letting students pick their exact class (Classes 6–12, with dedicated CBSE Class 10 Board Mode), subject, and individual chapter.',
      'Choose from four exam-authentic MCQ styles—NCERT Conceptual, CBSE Assertion–Reason (with official A/B/C/D reasoning options), NEP 2020 Case-Based Competency, or Board PYQ & Numericals. Every generated quiz includes verified explanations for every option, tracks up to 3 attempts, saves permanently to your personal library, and awards verified stars (+15 stars on first completion and +5 one-time bonus stars for a perfect score) toward Gold and Platinum badges.',
    ],
    useCasesHeading: 'Inside the CONAN AI Quiz Center & Generator',
    useCases: [
      {
        title: 'All 75 Rationalised Class 10 NCERT Chapters',
        detail:
          'Granular chapter picker spanning Class 10 Maths (14 chapters), Science (13), Social Science (19 across History, Geography, Civics, Economics), English (14), Hindi (10), and Computer/AI 417 (5).',
      },
      {
        title: '4 Authentic CBSE Board MCQ Patterns',
        detail:
          'Switch between NCERT Conceptual, official 4-option CBSE Assertion–Reason, NEP 2020 Case-Based passages, and Board PYQ & Numericals.',
      },
      {
        title: '93+ Curated Quizzes + 5 Free Starter Quizzes',
        detail:
          'Every signed-in student unlocks 5 free starter quizzes immediately alongside a rich Class 6–12 library organized by Daily Challenge, Speed Test, Concept Master, PYQ, and Weekly Challenge.',
      },
      {
        title: 'Verified Star Rewards, Streaks & Premium Badges',
        detail:
          'Server-validated star ledger awards +15 stars for first completion and +5 bonus stars for a perfect score, unlocking Gold (500★) and Platinum (1000★) badges.',
      },
    ],
    examplesHeading: 'Popular Chapter Quizzes Students Generate on CONAN AI',
    examples: [
      {
        label: 'Class 10 Science · Assertion–Reason Drill',
        studentPrompt:
          'Class 10 · Science · Ch 9: Light — Reflection and Refraction · Pattern: CBSE Assertion–Reason (7 Questions)',
        howConanHelps:
          'Generates 7 rationalised NCERT Assertion–Reason MCQs testing concave/convex mirror image formation, refractive index, and sign conventions with clear step-by-step explanations.',
      },
      {
        label: 'Class 10 Maths · Board PYQ & Numericals',
        studentPrompt:
          'Class 10 · Maths · Ch 8: Introduction to Trigonometry · Pattern: Board PYQ & Numericals (10 Questions)',
        howConanHelps:
          'Builds 10 exam-style numericals covering trigonometric ratios, standard angles, and identities (strictly excluding deleted complementary-angle topics) with complete answer breakdowns.',
      },
      {
        label: 'Class 10 Social Science · Case-Based Practice',
        studentPrompt:
          'Class 10 · Social Science · History Ch 2: Nationalism in India · Pattern: Case-Based (NEP 2020)',
        howConanHelps:
          'Creates competency-based MCQs grounded in Non-Cooperation, Civil Disobedience, and Salt March NCERT facts with instant scoring and review cards.',
      },
    ],
    workflowHeading: 'How to Create & Master an AI NCERT Quiz in 3 Steps',
    workflowSteps: [
      {
        step: '01',
        title: 'Pick Your Class, Subject & Chapter',
        detail:
          'Open the AI Quiz Generator from the sidebar, select Class 10 (or Classes 6–12), tap a subject chip, and search or select any official NCERT chapter.',
      },
      {
        step: '02',
        title: 'Choose MCQ Pattern & Difficulty',
        detail:
          'Select Conceptual, Assertion–Reason, Case-Based, or Board PYQ along with Easy, Medium, or Hard difficulty and optional weak-topic focus.',
      },
      {
        step: '03',
        title: 'Attempt, Review Explanations & Earn Stars',
        detail:
          'Complete the quiz with instant feedback and detailed explanations, improve your best score across up to 3 attempts, and climb the Student Hub leaderboard.',
      },
    ],
    faqs: [
      {
        question: 'Does the CONAN AI Quiz Generator follow the new rationalised NCERT Class 10 syllabus?',
        answer:
          'Yes. The chapter catalog and AI prompt constraints explicitly align with the rationalised NCERT 2025–26 syllabus across all 75 Class 10 chapters (Maths, Science, Social Science, English, Hindi, and Computer/AI) and exclude deleted chapters.',
      },
      {
        question: 'Can I generate CBSE Assertion–Reason and Case-Based MCQs?',
        answer:
          'Yes. You can choose between four dedicated CBSE Board patterns: NCERT Conceptual, official 4-option Assertion–Reason, NEP 2020 Case-Based Competency, and Board PYQ & Numericals.',
      },
      {
        question: 'Are generated quizzes saved so I can revise them before exams?',
        answer:
          'Yes. Every quiz you generate is saved to your personal "My Saved AI NCERT Quizzes" shelf in the Quiz Center, tracking your remaining attempts (up to 3), latest score, best score, and verified star rewards across devices.',
      },
    ],
    relatedSlugs: ['best-ai-for-education', 'cbse-class-10-ai', 'ncert-study-assistant'],
  },
  {
    slug: 'ai-tutor-online',
    navLabel: 'Free AI Tutor Online',
    seoTitle: 'Free AI Tutor Online for Maths, Science & NCERT | CONAN AI',
    seoDescription:
      'Learn 24/7 with CONAN AI, a free online AI tutor for students. Get step-by-step Maths & Science explanations, visual PDF whiteboard tutoring & Hinglish help.',
    keywords:
      'AI tutor, free AI tutor online, best AI tutor for students, AI teacher online, AI maths tutor, AI science tutor, personal AI tutor India, Hinglish AI tutor',
    heroHeading: 'Free Online AI Tutor That Teaches Step by Step',
    heroSubtitle:
      'Get 24/7 personalized tutoring in Mathematics, Physics, Chemistry, Biology, Social Science, English, and Computer Science—via conversational AI chat, textbook photos, voice, or visual PDF mind maps.',
    metaTag: '24/7 Personal AI Tutor · Text, Voice & Visual Board',
    ctaLabel: 'Start With Your AI Tutor Free',
    introHeading: 'A Patient Personal AI Tutor Available Whenever a Doubt Strikes',
    introParagraphs: [
      'Waiting until the next school period or coaching class to resolve a single stuck formula breaks study momentum. CONAN AI acts as an always-available personal AI tutor that never rushes you: ask it to slow down a derivation, explain a concept in simple Hinglish, draw an interactive mind map on your uploaded PDF worksheet in Tutor Display Mode, or check your handwritten working step by step.',
      'Whether you are a Class 6 student building strong fundamentals, a Class 10 or Class 12 student aiming for 95%+ in CBSE boards, or a JEE/NEET/CUET aspirant drilling tough numericals, CONAN AI adapts its teaching depth to your profile and keeps every conversation organized in a private, distraction-free study workspace.',
    ],
    useCasesHeading: 'How CONAN AI Works Like a Dedicated Personal Tutor',
    useCases: [
      {
        title: 'Step-by-Step LaTeX Math & Science Teaching',
        detail:
          'States the governing formula first, converts units cleanly to SI, shows every intermediate line in crisp LaTeX, and flags common exam sign traps.',
      },
      {
        title: 'Tutor Display Mode (/learn) Visual Whiteboard',
        detail:
          'Upload a textbook PDF or photo, select any confusing paragraph or diagram, and receive an interactive visual flowchart paired with friendly voice teaching.',
      },
      {
        title: 'English, Hindi & Hinglish Explanation Flexibility',
        detail:
          'Understand hard concepts in comfortable everyday Hinglish while preserving exact NCERT definitions and scientific terms needed to score full marks.',
      },
      {
        title: 'Active Testing With Quizzes & Answer Checks',
        detail:
          'Reinforce every tutored chapter with built-in NCERT quizzes, AI-generated chapter MCQs, and CBSE 1M–5M subjective answer evaluation.',
      },
    ],
    examplesHeading: 'Real Online AI Tutoring Sessions on CONAN AI',
    examples: [
      {
        label: '1-on-1 Concept Clarification in Hinglish',
        studentPrompt:
          'Sir, mujhe Class 10 Maths Triangles mein Similar Triangles (AAA, SAS, SSS) criteria bilkul zero se samjhao aur 1 board example solve karo.',
        howConanHelps:
          'Explains similarity vs. congruence intuitively in friendly Hinglish, lists each criterion with clear notation, and solves a complete 3-mark board numerical step by step.',
      },
      {
        label: 'Interactive PDF Tutoring in Tutor Display Mode',
        studentPrompt:
          '[Circles a Class 12 Organic Chemistry conversion chart in Tutor Display Mode] Teach me how to remember these conversions visually.',
        howConanHelps:
          'Breaks the reactions into a visual mind-map flowchart highlighting reagents, conditions, and memory anchors with spoken voice narration.',
      },
      {
        label: 'Instant Mistake Diagnosis From Photo',
        studentPrompt:
          '[Uploads notebook photo of Class 11 Kinematics numerical] Check why my answer is off by a factor of 2.',
        howConanHelps:
          'Reads the handwritten steps, identifies where the 1/2 in s = ut + 1/2 at² was dropped, and guides the student to the verified final answer.',
      },
    ],
    workflowHeading: 'Start Studying With Your Free AI Tutor in 3 Steps',
    workflowSteps: [
      {
        step: '01',
        title: 'Open Chat or Tutor Display Mode',
        detail:
          'Try 5 instant Guest messages with no login, or sign in for 8 free daily study turns forever plus 5 free starter quizzes.',
      },
      {
        step: '02',
        title: 'Share Your Doubt by Text, Voice, Photo, or PDF',
        detail:
          'Type normally, dictate with the Voice-to-Text mic, snap a textbook photo, or highlight any section of an uploaded PDF.',
      },
      {
        step: '03',
        title: 'Ask Follow-Ups Until It Clicks',
        detail:
          'Ask "why did we do step 3?" or request a 5-question AI quiz right afterward to lock the concept into long-term memory.',
      },
    ],
    faqs: [
      {
        question: 'Is CONAN AI a free online AI tutor for students?',
        answer:
          'Yes. CONAN AI offers an instant 5-message Guest trial with no sign-up and a Free Starter tier at ₹0 forever with 8 daily turns, textbook photo uploads, Voice-to-Text, and 5 free starter NCERT quizzes.',
      },
      {
        question: 'Which classes and subjects does the CONAN AI tutor support?',
        answer:
          'CONAN AI supports Classes 6 to 12 across CBSE, ICSE, NCERT, and State Boards plus JEE, NEET, and CUET foundations across Maths, Physics, Chemistry, Biology, Social Science, Economics, Accountancy, English, Hindi, and Computer Science.',
      },
      {
        question: 'How is CONAN AI different from just searching answers on Google?',
        answer:
          'Instead of making you scroll through cluttered ad-heavy pages or long videos for one missing step, CONAN AI teaches your exact problem step by step, adapts to your class and language, lets you ask follow-up questions, and tests your understanding with chapter quizzes.',
      },
    ],
    relatedSlugs: ['best-ai-for-education', 'ai-quiz-generator', 'ai-study-assistant'],
  },
  {
    slug: 'ai-chat',
    navLabel: 'AI Chat Online',
    seoTitle: 'AI Chat Online — Intelligent AI Assistant & Q&A | CONAN AI',
    seoDescription:
      'Use CONAN AI for fast online AI chat, step-by-step question answering, coding help, and study explanations in English, Hindi, and Hinglish.',
    keywords:
      'AI chat online, online AI assistant, AI question answering, CONAN AI chat, Hinglish AI chat, student AI chat workspace',
    heroHeading: 'AI Chat Online — Clear Answers Without the Clutter',
    heroSubtitle:
      'Chat online with CONAN AI to ask questions, break down complex topics, debug code, and organize your private conversations in English, Hindi, or Hinglish.',
    metaTag: 'Online AI Chat · Streaming Replies',
    ctaLabel: 'Start AI Chat Online',
    introHeading: 'An Online AI Chat Workspace Built for Clarity and Depth',
    introParagraphs: [
      'When you open an online AI chat tool, you want clear, well-structured answers rather than walls of filler text. CONAN AI streams responses in real time with clean headings, readable tables, syntax-highlighted code blocks, and rendered LaTeX equations so technical and academic answers are easy to follow on both mobile and desktop.',
      'Behind the chat bar, Conan Auto automatically routes quick questions to Conan Swift for fast responses and routes multi-step mathematics, derivations, and debugging questions to Conan Core for deeper reasoning. Your chats stay saved privately to your signed-in account so you can search, rename, or revisit past sessions anytime.',
    ],
    useCasesHeading: 'What You Can Do in CONAN AI Chat',
    useCases: [
      {
        title: 'Direct Question Answering',
        detail:
          'Ask factual, conceptual, or comparison questions and get concise, direct answers matched to the length your question actually needs.',
      },
      {
        title: 'Formatted Maths & Science Output',
        detail:
          'Equations render cleanly in LaTeX notation with step-by-step substitutions, formulas stated up front, and verified SI units.',
      },
      {
        title: 'Programming & Debugging Support',
        detail:
          'Get copy-ready Python, SQL, HTML, CSS, JavaScript, and C++ snippets with clear explanations of syntax errors and logic bugs.',
      },
      {
        title: 'English, Hindi & Hinglish Chat',
        detail:
          'Switch naturally between English, Hindi, and everyday Hinglish in the same conversation while keeping accurate textbook terminology.',
      },
    ],
    examplesHeading: 'Real Online AI Chat Prompts to Try',
    examples: [
      {
        label: 'Concept Breakdown',
        studentPrompt:
          'Explain how electromagnetic induction works in simple Hinglish with one practical real-life example.',
        howConanHelps:
          'Starts with a clear definition, explains magnetic flux change intuitively, relates it to a generator, lists Faraday’s law, and ends with a short summary.',
      },
      {
        label: 'Code Debugging',
        studentPrompt:
          'Why is my Python recursive factorial function hitting RecursionError when n is negative? Show the fixed version.',
        howConanHelps:
          'Identifies the missing base/guard check for negative integers, explains call-stack overflow clearly, and provides a clean, copy-ready Python fix.',
      },
      {
        label: 'Structured Comparison',
        studentPrompt:
          'Compare mitosis and meiosis in a clean 5-point table suitable for quick exam revision.',
        howConanHelps:
          'Outputs a crisp markdown table comparing cell type, chromosome count, number of divisions, crossing over, and biological role.',
      },
    ],
    workflowHeading: 'How to Start Chatting Online in 3 Steps',
    workflowSteps: [
      {
        step: '01',
        title: 'Sign In Securely',
        detail:
          'Create or access your account with Google or email sign-in so your chat history remains private and accessible across devices.',
      },
      {
        step: '02',
        title: 'Pick Your Mode (Conan Auto or Swift)',
        detail:
          'Use Conan Auto to automatically balance speed and deep reasoning, or choose Conan Swift for rapid concept checks.',
      },
      {
        step: '03',
        title: 'Ask, Follow Up & Save',
        detail:
          'Ask follow-up questions in the same thread, copy formatted responses, or search past chats directly from the sidebar.',
      },
    ],
    faqs: [
      {
        question: 'Is CONAN AI chat accessible on both mobile browsers and laptops?',
        answer:
          'Yes. CONAN AI runs directly in modern mobile and desktop web browsers with a responsive sidebar, readable LaTeX equations, and fast streaming replies—no app store download required.',
      },
      {
        question: 'Are my online AI chat conversations private?',
        answer:
          'Yes. Conversations are stored privately under your authenticated account with owner-only access rules. Private chat routes are excluded from search engine indexing, and you can delete individual chats or clear history anytime.',
      },
      {
        question: 'Can I chat in Hindi or Hinglish?',
        answer:
          'Yes. You can write questions in English, Hindi, or Hinglish, and CONAN AI responds naturally in the same style while keeping standard technical terms accurate.',
      },
    ],
    relatedSlugs: ['free-ai-chatbot', 'ai-study-assistant', 'ai-for-students'],
  },
  {
    slug: 'ai-for-students',
    navLabel: 'AI for Students',
    seoTitle: 'AI for Students in India (Classes 6–12 & CBSE) — CONAN AI',
    seoDescription:
      'Discover CONAN AI, an affordable AI tutor and learning assistant for Indian students in Classes 6–12 across CBSE, ICSE, NCERT & State Boards.',
    keywords:
      'AI for students, AI for CBSE students, AI tutor for students, AI learning assistant, AI tools for Indian students, affordable AI assistant India, student productivity AI',
    heroHeading: 'AI Built Specifically for Indian School & Board Students',
    heroSubtitle:
      'Unlike generic chatbots that overshoot or undershoot your grade level, CONAN AI adapts explanations, formulas, Voice-to-Text doubts, and exam practice to Classes 6–12 across CBSE, ICSE, and State Boards.',
    metaTag: 'Classes 6–12 · CBSE · ICSE · State Boards',
    ctaLabel: 'Open Student Workspace',
    introHeading: 'Why Students Need Purpose-Built Academic AI',
    introParagraphs: [
      'A Class 7 learner studying fractions and a Class 12 student revising definite integrals need completely different levels of depth and notation. Generic AI tools often mix college-level theorems into school answers or skip the intermediate steps school examiners grade.',
      'CONAN AI lets you set your exact class (Classes 6 to 12 or Competitive Exams) and board (CBSE, ICSE, State Board, or Competitive) once in your profile. Every explanation, derivation, and practice test automatically aligns with your syllabus depth and standard textbook terminology.',
    ],
    useCasesHeading: 'How Students Use CONAN AI Every Day',
    useCases: [
      {
        title: 'Class-Matched Concept Clarity',
        detail:
          'Set your grade once so Physics, Chemistry, Biology, Maths, and Social Science answers match your prescribed textbook scope.',
      },
      {
        title: 'Board Exam Marking-Scheme Practice',
        detail:
          'Generate 1-, 2-, 3-, and 5-mark practice questions with clear step-marking structure for Class 10 and Class 12 board preparation.',
      },
      {
        title: 'All Major School Subjects',
        detail:
          'Covers Mathematics, Physics, Chemistry, Biology, History, Geography, Political Science, Economics, English, and Computer Science.',
      },
      {
        title: 'Child-Safe & India DPDP Act Compliant',
        detail:
          'Designed with India’s Digital Personal Data Protection (DPDP) Act, 2023 in mind: private study chats, zero data selling, and non-personalized ad standards.',
      },
    ],
    examplesHeading: 'Examples Across School Grades',
    examples: [
      {
        label: 'Class 10 Board Prep',
        studentPrompt:
          'Give me three 3-mark CBSE Class 10 Science questions from Life Processes with crisp point-wise answers.',
        howConanHelps:
          'Creates NCERT-aligned 3-mark questions on nutrition, respiration, and excretion with clearly numbered marking points.',
      },
      {
        label: 'Class 12 Physics Numericals',
        studentPrompt:
          'Derive the lens maker’s formula step by step for Class 12 CBSE Physics and mention the sign convention clearly.',
        howConanHelps:
          'States assumptions, writes refraction equations at both spherical surfaces in LaTeX, combines them cleanly, and highlights board exam checkpoints.',
      },
      {
        label: 'Class 8 Mathematics Foundation',
        studentPrompt:
          'Explain algebraic identities (a+b)² and (a-b)² visually and solve 2 beginner examples step by step.',
        howConanHelps:
          'Uses simple Class 8 level language, explains each expansion term, and walks through two clean numerical substitutions.',
      },
    ],
    workflowHeading: 'Designed for Safe, Effective Student Learning',
    workflowSteps: [
      {
        step: '01',
        title: 'Select Your Class & Board',
        detail:
          'Pick Classes 6–12 or Competitive Exams and your board in Account Settings so every answer stays syllabus-relevant.',
      },
      {
        step: '02',
        title: 'Organize Chats by Chapter',
        detail:
          'Keep separate threads for Trigonometry, Organic Chemistry, or Modern History and search them quickly before exams.',
      },
      {
        step: '03',
        title: 'Cross-Check with Textbooks',
        detail:
          'Use CONAN AI alongside your NCERT or board textbooks to verify concepts, practice active recall, and strengthen weak chapters.',
      },
    ],
    faqs: [
      {
        question: 'Can Class 10 and Class 12 students use CONAN AI for board exam revision?',
        answer:
          'Yes. Students can ask for chapter-wise revision notes, 1-, 2-, 3-, and 5-mark practice questions, step-by-step numericals, and key diagram or formula checkpoints aligned with CBSE, ICSE, and State Board syllabi.',
      },
      {
        question: 'Does CONAN AI predict leaked board exam papers?',
        answer:
          'No. CONAN AI never claims to predict or provide leaked exam questions. It focuses strictly on conceptual mastery, syllabus-relevant practice, and marking-scheme clarity.',
      },
      {
        question: 'How is student privacy protected on CONAN AI?',
        answer:
          'Student accounts follow data minimization under India’s DPDP Act, 2023. Study conversations are accessible only to the signed-in account owner, never indexed publicly, and can be cleared anytime.',
      },
    ],
    relatedSlugs: ['cbse-class-10-ai', 'ai-study-assistant', 'cbse-answer-evaluator'],
  },
  {
    slug: 'ai-study-assistant',
    navLabel: 'AI Study Assistant',
    seoTitle: 'AI Study Assistant for Students & Exam Revision | CONAN AI',
    seoDescription:
      'Use CONAN AI as your online AI study assistant for structured concept breakdowns, revision notes, formula sheets, and textbook photo analysis.',
    keywords:
      'AI study assistant, free online AI study assistant, AI study tools, AI tool for understanding difficult topics, how to use AI for studying',
    heroHeading: 'AI Study Assistant for Deep Understanding & Exam Revision',
    heroSubtitle:
      'Turn difficult textbook chapters into clear definitions, relatable examples, step-by-step formulas, and structured revision notes with CONAN AI’s built-in Teaching Engine.',
    metaTag: '6-Step Teaching Engine · Notes & Uploads',
    ctaLabel: 'Launch AI Study Assistant',
    introHeading: 'How to Use AI for Studying Without Passive Copying',
    introParagraphs: [
      'Reading a textbook paragraph five times when a core concept has not clicked wastes hours. CONAN AI works like an attentive subject teacher: when you ask it to explain a topic, its structured Teaching Engine begins with a plain definition, walks through the underlying idea, connects it to a real-life example, lists governing formulas, highlights exam points, and closes with a short takeaway.',
      'You can also upload or paste photos of textbook questions and handwritten sums, attach TXT/MD/CSV/JSON study notes, or use the built-in Voice-to-Text mic in English (India) and Hindi to ask doubts naturally while studying.',
    ],
    useCasesHeading: 'Core Capabilities of the CONAN AI Study Assistant',
    useCases: [
      {
        title: '6-Step Structured Explanations',
        detail:
          'Definition, intuitive explanation, practical example, formulas, exam-trap alerts, and a concise summary for difficult NCERT concepts.',
      },
      {
        title: 'Chapter Notes & Visual Study Sheets',
        detail:
          'Summarize long chapters into high-yield bullet points and tables, or export HD Visual Revision Note PNGs on Conan Plus and Pro plans.',
      },
      {
        title: 'Photo, Voice & Study Notes Input',
        detail:
          'Upload textbook or handwritten photos (JPG, PNG, WebP), attach text notes (TXT, MD, CSV, JSON), or speak doubts naturally with CONAN Voice.',
      },
      {
        title: 'Active Recall & Marking-Scheme Checks',
        detail:
          'Ask CONAN AI to quiz you one question at a time, check your reasoning steps, and highlight common CBSE board exam mistakes.',
      },
    ],
    examplesHeading: 'Smart Study Prompts That Build Real Retention',
    examples: [
      {
        label: 'Understanding a Tough Topic',
        studentPrompt:
          'I am in Class 11 Chemistry and keep confusing hybridization (sp, sp2, sp3). Explain it simply with shapes and examples.',
        howConanHelps:
          'Defines orbital mixing clearly, compares bond angles and geometries (linear, trigonal planar, tetrahedral) in a table, and gives CH₄, C₂H₄, and C₂H₂ examples.',
      },
      {
        label: 'Pre-Exam Revision Sheet',
        studentPrompt:
          'Create a 1-page revision sheet for Class 10 Maths Quadratic Equations including formulas, discriminant cases, and common mistakes.',
        howConanHelps:
          'Organizes standard form, quadratic formula, nature of roots ($b^2 - 4ac$), and sign-error reminders in clean LaTeX.',
      },
      {
        label: 'Concept Diagnosis',
        studentPrompt:
          'Check my understanding: is acceleration always zero when velocity is zero? Explain with an example.',
        howConanHelps:
          'Corrects the misconception using a ball thrown vertically upward at its highest point where $v = 0$ while $a = g$ downward.',
      },
    ],
    workflowHeading: 'A 3-Part Daily Study Routine with CONAN AI',
    workflowSteps: [
      {
        step: '01',
        title: 'Learn the Concept First',
        detail:
          'Ask for a clear explanation in English or Hinglish with an everyday analogy until the “why” makes sense.',
      },
      {
        step: '02',
        title: 'Practice & Check Your Steps',
        detail:
          'Attempt 3–5 textbook questions yourself, then verify your steps and spot where assumptions or units went wrong.',
      },
      {
        step: '03',
        title: 'Condense into Revision Notes',
        detail:
          'End each study session by generating a short summary of formulas, definitions, and high-yield exam points.',
      },
    ],
    faqs: [
      {
        question: 'Can I upload textbook images or handwritten notes to CONAN AI?',
        answer:
          'Yes. You can upload, drag-and-drop, or paste photos of textbook pages, diagrams, or handwritten sums (JPG, PNG, WebP) and short text study files (TXT, MD, CSV, JSON up to 200 KB) directly in chat—including on the Free Starter tier.',
      },
      {
        question: 'How does CONAN AI help when I do not understand a difficult topic?',
        answer:
          'You can ask CONAN AI to explain the same topic from scratch, slow down a specific derivation step, switch to Hinglish, or give a real-life analogy until the concept clicks.',
      },
      {
        question: 'Can I save my revision notes and conversations for later?',
        answer:
          'Yes. Every conversation is automatically saved in your private sidebar where you can rename threads by chapter, search past explanations, and export HD Visual Study Notes PNGs on paid plans.',
      },
    ],
    relatedSlugs: ['cbse-class-10-ai', 'ai-pdf-solver', 'cbse-answer-evaluator'],
  },
  {
    slug: 'free-ai-chatbot',
    navLabel: 'Free AI Chatbot',
    seoTitle: 'Free AI Chatbot for Students & Learning — CONAN AI',
    seoDescription:
      'Start using CONAN AI’s free AI chatbot with 8 daily study turns forever, an optional ₹0 7-day trial, and transparent UPI passes with zero auto-debit.',
    keywords:
      'free AI chatbot, free AI chatbot for students, free AI chat online, free study AI India, no credit card AI chatbot',
    heroHeading: 'Free AI Chatbot for Students — Start Learning at ₹0',
    heroSubtitle:
      'Get 8 free AI study turns every single day on Free Starter with zero credit card required—plus an optional 7-day ₹0 trial that never auto-charges.',
    metaTag: 'Free Forever Tier · Zero Auto-Debit',
    ctaLabel: 'Try Free AI Chatbot Now',
    introHeading: 'Transparent Free Access Without Surprise Charges',
    introParagraphs: [
      'Many study apps hide every answer behind an immediate paywall or ask for recurring card mandates before you can test a single question. CONAN AI offers a genuine Free Starter tier: 8 daily AI study turns every day (including 2 Conan Core deep reasoning turns/day) across Classes 6–12 for ₹0 forever.',
      'If you want to try textbook image uploads and higher daily limits before exams, you can opt in to the free 7-Day Pro Trial (15 turns/day) with no UPI or card required—it automatically returns to Free Starter after 7 days. Optional one-time UPI passes start at ₹49 for 28 days via Google Pay or PhonePe with zero auto-debit.',
    ],
    useCasesHeading: 'What Is Included in the Free Starter Tier',
    useCases: [
      {
        title: '8 Free Study Turns Every Day',
        detail:
          'Daily turns reset every day so students can clear regular homework and concept doubts completely free.',
      },
      {
        title: 'Conan Swift + Conan Core Access',
        detail:
          'Includes fast Conan Swift explanations plus 2 daily Conan Core deep reasoning turns for tough derivations and numericals.',
      },
      {
        title: 'Opt-In 7-Day Pro Trial (₹0)',
        detail:
          'Unlock 15 turns/day and image/notes uploads for 7 days with explicit opt-in and automatic return to Free Starter.',
      },
      {
        title: 'Zero Hidden Subscriptions',
        detail:
          'If you ever upgrade to a 28-day (₹49), 90-day (₹149), or 365-day (₹599) pass, it is a one-time UPI payment with zero auto-renewal.',
      },
    ],
    examplesHeading: 'Ways Students Stretch Their Free Daily Turns',
    examples: [
      {
        label: 'Multi-Part Doubt in One Turn',
        studentPrompt:
          'Explain Ohm’s Law, list its limitations, and solve: find current when V = 12 V and R = 4 Ω.',
        howConanHelps:
          'Answers all three linked parts clearly in a single well-structured response so you get maximum study value from one turn.',
      },
      {
        label: 'Quick Revision Table',
        studentPrompt:
          'Summarize the differences between aerobic and anaerobic respiration in 4 key points for Class 10.',
        howConanHelps:
          'Delivers a concise, exam-ready comparison table without unnecessary padding.',
      },
      {
        label: 'Step Check Before Submitting Homework',
        studentPrompt:
          'I solved 2x + 5 = 17 and got x = 11. Tell me which step I got wrong.',
        howConanHelps:
          'Pinpoints the sign error (adding 5 instead of subtracting 5) and shows the corrected step leading to $x = 6$.',
      },
    ],
    workflowHeading: 'How to Start on the Free Tier',
    workflowSteps: [
      {
        step: '01',
        title: 'Sign In in Seconds',
        detail:
          'Sign in with Google or email—no credit card, UPI mandate, or billing info is asked for the Free Starter tier.',
      },
      {
        step: '02',
        title: 'Use 8 Free Turns Daily',
        detail:
          'Track your remaining daily turns transparently in your sidebar and top bar while studying.',
      },
      {
        step: '03',
        title: 'Upgrade Only If You Need More',
        detail:
          'Stay on Free Starter as long as you like, activate the ₹0 7-day trial during exams, or choose a one-time UPI pass anytime.',
      },
    ],
    faqs: [
      {
        question: 'Is CONAN AI really free to start without a credit card?',
        answer:
          'Yes. Every signed-in student receives the Free Starter tier (8 AI study turns/day, including 2 Conan Core deep reasoning turns/day) at ₹0 with no card or UPI required.',
      },
      {
        question: 'Will the free 7-day trial automatically charge me after 7 days?',
        answer:
          'Never. The 7-day trial does not collect any payment method and automatically switches back to Free Starter when the 7 days finish.',
      },
      {
        question: 'What happens when I use all 8 free turns for the day?',
        answer:
          'Your Free Starter daily quota resets automatically the next day, and all your past study conversations remain fully readable in your workspace.',
      },
    ],
    relatedSlugs: ['ai-chat', 'ai-for-students', 'ai-homework-helper'],
  },
  {
    slug: 'ai-homework-helper',
    navLabel: 'AI Homework Helper',
    seoTitle: 'AI Homework Helper — Step-by-Step Maths & Science | CONAN AI',
    seoDescription:
      'Get step-by-step homework help in Maths, Physics, Chemistry, Biology, Social Science & Coding with CONAN AI. Understand every formula and step.',
    keywords:
      'AI homework helper, step by step maths AI solver, science homework AI, CBSE homework help online, NCERT question helper',
    heroHeading: 'AI Homework Helper That Explains Every Step',
    heroSubtitle:
      'Stuck on a tough Maths equation, Physics numerical, Chemistry balancing problem, or Social Science question? CONAN AI walks through each formula and step so you actually learn the method.',
    metaTag: 'Step-by-Step Method · LaTeX Solutions',
    ctaLabel: 'Solve a Homework Doubt',
    introHeading: 'Learn the Method—Not Just the Final Answer',
    introParagraphs: [
      'Copying a bare final answer never helps when a similar question shows up in a class test or board exam. CONAN AI’s Mathematical Reasoning workflow states the governing formula before substituting values, explains why each algebraic or scientific step is taken, checks units carefully, and flags incorrect assumptions in your attempt.',
      'Whether you are working through NCERT exercises, school worksheets, or coding assignments, CONAN AI breaks big multi-part problems into manageable logical steps you can verify yourself.',
    ],
    useCasesHeading: 'Homework Subjects Supported on CONAN AI',
    useCases: [
      {
        title: 'Mathematics & Numericals',
        detail:
          'Algebra, Linear & Quadratic Equations, Trigonometry, Coordinate Geometry, Calculus, Matrices, Vectors, Statistics, and Probability with clean LaTeX.',
      },
      {
        title: 'Physics & Chemistry Problems',
        detail:
          'Kinematics, Laws of Motion, Electricity, Optics, Stoichiometry, Mole Concept, Balancing Redox Equations, and Organic Reactions with proper units.',
      },
      {
        title: 'Biology, History, Geography & Economics',
        detail:
          'Structured short-answer and long-answer outlines, cause-and-effect timelines, definitions, and clear diagram-labeling checkpoints.',
      },
      {
        title: 'English & Computer Science',
        detail:
          'Grammar explanations, comprehension clarity, essay structuring tips, and step-by-step Python, SQL, and algorithm dry runs.',
      },
    ],
    examplesHeading: 'How CONAN AI Walks Through Homework Problems',
    examples: [
      {
        label: 'Physics Numerical',
        studentPrompt:
          'A car accelerates uniformly from 18 km/h to 36 km/h in 5 seconds. Calculate acceleration and distance covered.',
        howConanHelps:
          'Converts km/h to m/s first ($u = 5\\text{ m/s}, v = 10\\text{ m/s}$), applies $a = (v - u)/t = 1\\text{ m/s}^2$, then calculates $s = ut + \\frac{1}{2}at^2 = 37.5\\text{ m}$ with units checked.',
      },
      {
        label: 'Chemistry Equation Balancing',
        studentPrompt:
          'Balance Fe + H2O -> Fe3O4 + H2 step by step and explain how to count atoms on both sides.',
        howConanHelps:
          'Lists LHS and RHS atom counts in a table, balances Fe and O step by step, adjusts H₂ last, and confirms $3\\text{Fe} + 4\\text{H}_2\\text{O} \\rightarrow \\text{Fe}_3\\text{O}_4 + 4\\text{H}_2$.',
      },
      {
        label: 'Checking Your Own Solution',
        studentPrompt:
          'Here is my working for finding the area of a triangle with base 10 cm and height 6 cm: I did 10 × 6 = 60 cm². Is it right?',
        howConanHelps:
          'Points out the missing $\\frac{1}{2}$ factor in $\\text{Area} = \\frac{1}{2} \\times b \\times h$, calculates $30\\text{ cm}^2$, and reminds you how triangle area relates to a rectangle.',
      },
    ],
    workflowHeading: 'Use AI Homework Help Responsibly',
    workflowSteps: [
      {
        step: '01',
        title: 'Share the Question (or Your Attempt)',
        detail:
          'Paste the problem or share where you got stuck so CONAN AI can pinpoint the exact concept gap.',
      },
      {
        step: '02',
        title: 'Follow Each Formula & Unit Check',
        detail:
          'Read why each step is performed and ask “why did we do step 2?” anytime a transition feels unclear.',
      },
      {
        step: '03',
        title: 'Try One Similar Question Yourself',
        detail:
          'Ask CONAN AI for a fresh practice variation so you can confirm you can solve it independently in exams.',
      },
    ],
    faqs: [
      {
        question: 'Does CONAN AI show step-by-step solutions for Maths and Physics homework?',
        answer:
          'Yes. CONAN AI displays formulas before substituting values, explains each intermediate step in clean LaTeX math formatting, and verifies the final units.',
      },
      {
        question: 'Can CONAN AI check my own homework attempt and tell me my mistake?',
        answer:
          'Yes—sharing your own attempt is one of the best ways to use CONAN AI. It checks your logic, points out sign or formula mistakes, and guides you to the right method.',
      },
      {
        question: 'Should I verify answers against my school textbook or teacher?',
        answer:
          'Yes. CONAN AI is an educational study companion designed to clarify concepts and steps. Always cross-check critical definitions, formulas, and specific classroom formatting rules with your prescribed textbook and teacher.',
      },
    ],
    relatedSlugs: ['cbse-class-10-ai', 'ai-pdf-solver', 'cbse-answer-evaluator'],
  },
  {
    slug: 'cbse-class-10-ai',
    navLabel: 'CBSE Class 10 AI Tutor',
    seoTitle: 'CBSE Class 10 AI Tutor — Maths, Science & Boards | CONAN AI',
    seoDescription:
      'Prepare for CBSE Class 10 boards with CONAN AI: Class 10 Maths doubt solver, Class 10 Science AI numericals, NCERT revision notes & 1M–5M answer prep.',
    keywords:
      'CBSE Class 10 AI tutor, Class 10 Science AI, Class 10 Maths doubt solver, CBSE Class 10 study assistant, Class 10 exam preparation AI, CBSE revision assistant, AI for Class 10 students',
    heroHeading: 'CBSE Class 10 AI Tutor for Science, Maths & Board Exams',
    heroSubtitle:
      'Master NCERT Class 10 Mathematics, Physics, Chemistry, Biology, Social Science, and English with step-by-step derivations, New Cartesian sign conventions, exam-trap alerts, and Hinglish clarity.',
    metaTag: 'CBSE Class 10 · NCERT Board Standard',
    ctaLabel: 'Start Class 10 Prep Free',
    introHeading: 'Built Around the Real CBSE Class 10 Board Marking Scheme',
    introParagraphs: [
      'CBSE Class 10 board exams reward structured step-marking—stating the governing NCERT formula before substitution, converting units to SI, applying the New Cartesian Sign Convention correctly in Light & Optics, balancing chemical equations, and presenting crisp numbered points in Biology and Social Science. Generic AI chatbots frequently skip these marking checkpoints or give college-level explanations that confuse Class 10 students.',
      'When you set your grade to Class 10 (CBSE) in CONAN AI, every response adapts directly to the NCERT Class 10 syllabus and NEP 2020 competency-based pattern (1-mark MCQs & Assertion-Reason, 2-mark VSA, 3-mark SA, 4-mark Case-Based Study passages, and 5-mark Long Answers). You can type doubts, speak aloud with the Voice-to-Text mic, or upload a photo of any textbook question.',
    ],
    useCasesHeading: 'How Class 10 Students Use CONAN AI Before Pre-Boards & Boards',
    useCases: [
      {
        title: 'Class 10 Maths Doubt Solver',
        detail:
          'Solve Quadratic Equations, Arithmetic Progressions, Triangles (BPT), Trigonometry, Heights & Distances, Circles, Surface Areas & Volumes, and Statistics with verified LaTeX steps.',
      },
      {
        title: 'Class 10 Science AI (Physics, Chemistry & Bio)',
        detail:
          'Practice Light mirror/lens numericals with strict sign conventions, Electricity circuit problems, Chemical Reactions & Carbon Compounds balancing, and Life Processes & Heredity point-wise answers.',
      },
      {
        title: 'Competency, Assertion-Reason & Case Study Practice',
        detail:
          'Generate CBSE-style 1-mark Assertion-Reason checks (verifying both Assertion, Reason, and whether R explains A) and 4-mark Case-Based passage questions.',
      },
      {
        title: 'Quick Chapter Revision & Visual Study Sheets',
        detail:
          'Turn lengthy SST History timelines, Geography soil/resource maps, and Science formula lists into crisp revision tables—plus downloadable HD Visual Notes PNGs on Plus and Pro plans.',
      },
    ],
    examplesHeading: 'Real CBSE Class 10 Prompts to Try Right Now',
    examples: [
      {
        label: 'Class 10 Physics (Optics Sign Convention)',
        studentPrompt:
          'An object 4 cm high is placed 25 cm in front of a concave mirror of focal length 15 cm. Find image position, nature, and size using New Cartesian sign convention.',
        howConanHelps:
          'Lists given values with signs ($u = -25\\text{ cm}, f = -15\\text{ cm}, h = +4\\text{ cm}$), applies $1/v + 1/u = 1/f$, solves $v = -37.5\\text{ cm}$, computes $m = -v/u = -1.5$, confirms real, inverted, enlarged image ($h\' = -6\\text{ cm}$), and flags common sign traps.',
      },
      {
        label: 'Class 10 Maths (Trigonometry Proof)',
        studentPrompt:
          'Prove that (sin A + cosec A)² + (cos A + sec A)² = 7 + tan²A + cot²A step by step for a 3-mark CBSE board question.',
        howConanHelps:
          'Expands LHS cleanly, pairs $\\sin^2 A + \\cos^2 A = 1$, uses $\\sin A \\cdot \\text{cosec } A = 1$ and $\\cos A \\cdot \\sec A = 1$, substitutes $\\text{cosec}^2 A = 1 + \\cot^2 A$ and $\\sec^2 A = 1 + \\tan^2 A$, and reaches RHS with every identity cited.',
      },
      {
        label: 'Class 10 Chemistry (NCERT Reactions)',
        studentPrompt:
          'Explain esterification and saponification in Class 10 Carbon Compounds with balanced equations and one key exam difference.',
        howConanHelps:
          'Writes exact NCERT equations for ethanol + ethanoic acid with conc. H₂SO₄ and alkaline hydrolysis of ester with NaOH, notes the sweet-smelling ester observation, and summarizes key 3-mark points.',
      },
    ],
    workflowHeading: 'A Practical CBSE Class 10 Board Revision Routine',
    workflowSteps: [
      {
        step: '01',
        title: 'Set Profile to Class 10 · CBSE',
        detail:
          'Lock your class and board once so explanations stay strictly within NCERT Class 10 scope without unnecessary Class 11/12 detours.',
      },
      {
        step: '02',
        title: 'Clear NCERT & Exemplar Doubts Daily',
        detail:
          'Snap a photo of any stuck exercise question or ask by voice while solving sample papers to spot formula, sign, or unit mistakes immediately.',
      },
      {
        step: '03',
        title: 'Check Written Answers & Revise Notes',
        detail:
          'Paste or photograph your written 3-mark and 5-mark answers to check missing NCERT keywords before pre-boards and final board exams.',
      },
    ],
    faqs: [
      {
        question: 'Does CONAN AI cover the full CBSE Class 10 Maths and Science NCERT syllabus?',
        answer:
          'Yes. CONAN AI supports all Class 10 NCERT chapters across Mathematics, Physics, Chemistry, Biology, History, Geography, Political Science, Economics, and English, aligned with CBSE step-marking conventions.',
      },
      {
        question: 'Can I upload photos of Class 10 NCERT or sample paper questions?',
        answer:
          'Yes. You can upload, drag-and-drop, or paste photos of printed NCERT questions, circuit/ray diagrams, or handwritten sums directly in the chat box—even on the Free Starter tier.',
      },
      {
        question: 'How much does the CBSE Class 10 AI tutor cost?',
        answer:
          'You can start free forever with 8 daily study turns on Free Starter (₹0). For heavy pre-board and board exam revision, optional one-time UPI passes start at ₹49 for 28 days (Conan Plus) with zero auto-debit.',
      },
    ],
    relatedSlugs: ['cbse-answer-evaluator', 'ai-pdf-solver', 'ai-study-assistant'],
  },
  {
    slug: 'ai-pdf-solver',
    navLabel: 'AI PDF & Notes Solver',
    seoTitle: 'AI PDF Question Solver & Study Notes Maker | CONAN AI',
    seoDescription:
      'Solve NCERT PDF questions, summarize long chapters, and create clean study notes with CONAN AI using PDF page screenshots, text files & Visual Notes.',
    keywords:
      'AI PDF question solver, ask questions from PDF AI, AI notes generator, AI study notes maker, AI chapter summarizer, NCERT chapter summary AI',
    heroHeading: 'AI PDF Question Solver, Chapter Summarizer & Study Notes Maker',
    heroSubtitle:
      'Stuck on a question inside an NCERT PDF, school worksheet, or revision handout? Capture the PDF page screenshot or paste/attach chapter text to get step-by-step solutions, summaries, and downloadable study notes.',
    metaTag: 'PDF Screenshots · Text Notes · Visual Notes PNG',
    ctaLabel: 'Solve From Your Notes Free',
    introHeading: 'How to Solve Questions from NCERT PDFs & Create Revision Notes Honestly and Fast',
    introParagraphs: [
      'Most Indian students study from official NCERT chapter PDFs, coaching assignment PDFs, and teacher-shared worksheets on phones or laptops. Instead of retyping long word problems, circuit diagrams, or tables by hand, CONAN AI lets you screenshot or photograph the exact PDF page (JPG, PNG, or WebP) and paste or upload it directly into the chat composer—or attach text/markdown study files (TXT, MD, CSV, JSON up to 200 KB) or paste copied PDF paragraphs.',
      'CONAN AI reads the exact question or excerpt, solves numericals step by step in clean LaTeX, summarizes dense chapters into bullet-point revision notes, and—on Conan Plus and Pro plans—lets you turn any topic or uploaded page into a downloadable HD (1200×1600) Visual Study Notes PNG sheet for 60-second revision.',
    ],
    useCasesHeading: 'What You Can Do With PDF Pages, Worksheets & Notes',
    useCases: [
      {
        title: 'Ask Questions From PDF Page Screenshots',
        detail:
          'Snip or screenshot any question, math equation, graph, or diagram from an NCERT or sample-paper PDF and paste (Ctrl+V) or upload it straight into chat for a step-by-step solution.',
      },
      {
        title: 'AI Chapter Summarizer for Long Readings',
        detail:
          'Paste a chapter excerpt or attach a TXT/MD notes file to condense multi-page History, Biology, Economics, or Science text into clean headings, definitions, and comparison tables.',
      },
      {
        title: 'AI Study Notes Maker & Formula Sheets',
        detail:
          'Generate structured chapter notes with key definitions, NCERT formulas, balanced reactions, and common exam traps tailored to your exact class (Classes 6–12).',
      },
      {
        title: 'Downloadable HD Visual Notes PNG Studio',
        detail:
          'On Conan Plus (₹49 / 28 days) and Conan Pro passes, export clean 1-page visual revision posters in Notebook, Midnight, Cheat Sheet, or Mind Map themes directly to your phone or laptop.',
      },
    ],
    examplesHeading: 'Practical PDF & Notes Study Workflows',
    examples: [
      {
        label: 'Solving a Tough Question From an NCERT PDF',
        studentPrompt:
          '[Screenshot of NCERT Class 10 Maths Exercise 8.4 Q5 pasted] Solve part (iv) step by step and explain why we convert everything into sin and cos.',
        howConanHelps:
          'Reads the equation directly from the uploaded screenshot, writes out every identity transformation clearly in LaTeX, and explains the strategy so you can solve similar proofs independently.',
      },
      {
        label: 'Summarizing Pasted Chapter Text',
        studentPrompt:
          'Summarize this pasted Class 10 History excerpt on the Non-Cooperation Movement into 5 exam-ready bullet points with exact years and key events.',
        howConanHelps:
          'Extracts verified dates, causes, and impacts without inventing facts outside the syllabus, organized cleanly for 3-mark and 5-mark board answers.',
      },
      {
        label: 'Turning Class Notes Into a Revision Sheet',
        studentPrompt:
          '[Attached chapter-notes.txt] Convert my rough Electrochemistry notes into a clean formula & Nernst equation revision sheet with units and common traps.',
        howConanHelps:
          'Organizes your uploaded notes file into governing equations, standard conditions (298 K), SI units, and high-error exam traps.',
      },
    ],
    workflowHeading: 'How to Study From Any PDF or Worksheet in 3 Steps',
    workflowSteps: [
      {
        step: '01',
        title: 'Screenshot the Page or Copy Text',
        detail:
          'Take a clean screenshot of the specific PDF question/diagram (JPG/PNG/WebP), attach a TXT/MD notes file, or paste copied paragraphs into CONAN AI.',
      },
      {
        step: '02',
        title: 'Choose Solution, Summary, or Notes Mode',
        detail:
          'Ask CONAN AI to solve the exact problem step by step, summarize the passage into exam points, or generate a formula sheet for your class.',
      },
      {
        step: '03',
        title: 'Save or Export HD Visual Notes',
        detail:
          'Keep your summary saved in your private chat sidebar or export an HD Visual Revision Note PNG on Plus/Pro plans for offline revision.',
      },
    ],
    faqs: [
      {
        question: 'How do I ask questions from an NCERT PDF on CONAN AI?',
        answer:
          'CONAN AI works directly with screenshots/photos of PDF pages (JPG, PNG, WebP — drag, upload, or Ctrl+V paste), pasted PDF text, and text study files (TXT, MD, CSV, JSON up to 200 KB). Capturing the exact question page as a screenshot gives sharper math/diagram accuracy than uploading a 50-page raw PDF.',
      },
      {
        question: 'Can CONAN AI create visual study notes from my chapter or photo?',
        answer:
          'Yes. Every user can generate structured text revision notes and formula tables in chat, and Conan Plus (₹49 / 28 days) and Conan Pro users also unlock the Visual Notes Studio to download HD 1200×1600 PNG revision sheets.',
      },
      {
        question: 'Does photo and screenshot uploading work on the Free Starter plan?',
        answer:
          'Yes. Free Starter users can upload or paste photos of textbook and PDF questions within their 8 daily study turns at ₹0, with automatic client-side image optimization so uploads stay fast on mobile data.',
      },
    ],
    relatedSlugs: ['cbse-class-10-ai', 'cbse-answer-evaluator', 'ai-study-assistant'],
  },
  {
    slug: 'cbse-answer-evaluator',
    navLabel: 'CBSE Answer Evaluator',
    seoTitle: 'CBSE Answer Evaluator & Subjective Checker AI | CONAN AI',
    seoDescription:
      'Check 2-, 3-, 4- & 5-mark practice answers with CONAN AI’s CBSE answer checker. Spot missing NCERT keywords, formula errors & sign mistakes before exams.',
    keywords:
      'AI answer checker for students, CBSE answer evaluation AI, AI subjective answer evaluator, AI exam preparation assistant, CBSE marking scheme checker, handwritten answer checker AI',
    heroHeading: 'CBSE Answer Evaluation AI & Subjective Answer Checker',
    heroSubtitle:
      'Practice like the real board exam. Type your written answer or upload a photo of your handwritten notebook solution to get strict CBSE marking-scheme feedback, missing keyword checks, and step-by-step improvements.',
    metaTag: '1M–5M CBSE Rubric · Handwritten Photo Check',
    ctaLabel: 'Check an Answer Free',
    introHeading: 'Why Checking Your Written Answers Raises Board Marks Faster Than Passive Reading',
    introParagraphs: [
      'Many Class 10 and Class 12 students understand a chapter while reading it, yet lose 1 to 2 marks per question in school tests and pre-boards because of missing NCERT keywords, skipped formula statements, missing SI units, unbalanced equations, or vague paragraph writing.',
      'CONAN AI acts as a strict CBSE subjective answer evaluator and exam preparation assistant. Share the question, the mark weightage (2M, 3M, 4M case study, or 5M long answer), and your typed or photographed handwritten attempt. CONAN AI evaluates each step against NCERT concepts and CBSE NEP 2020 marking expectations—telling you clearly what earned credit, what is missing, and how to rewrite it cleanly for full marks.',
    ],
    useCasesHeading: 'What CONAN AI Checks in Your Practice Answers',
    useCases: [
      {
        title: 'Missing NCERT Keywords & Value Points',
        detail:
          'Highlights essential scientific, historical, or economic terms that examiners look for in 2-mark VSA, 3-mark SA, and 5-mark Long Answers.',
      },
      {
        title: 'Maths & Physics Step-Error Diagnosis',
        detail:
          'Reads your typed working or handwritten photo to catch sign convention errors, dropped negative signs, algebra slips, and missing SI units.',
      },
      {
        title: 'Chemistry Balancing & Reaction Conditions',
        detail:
          'Verifies LHS/RHS atom balance, missing catalysts or temperatures (such as conc. H₂SO₄ or 373 K), and accurate IUPAC naming.',
      },
      {
        title: 'English & Social Science Structure Feedback',
        detail:
          'Checks CBSE formal letter, notice writing, and analytical paragraph formats, as well as point-wise clarity and date accuracy in History and Civics.',
      },
    ],
    examplesHeading: 'Examples of Subjective Answer Checking on CONAN AI',
    examples: [
      {
        label: '3-Mark CBSE Science Answer Check',
        studentPrompt:
          'Evaluate my 3-mark Class 10 Science answer: "Q: What is double circulation? A: Blood goes through heart two times in one cycle so oxygenated and deoxygenated blood do not mix."',
        howConanHelps:
          'Awards credit for the core idea, points out missing NCERT value points (pulmonary vs. systemic circulation and high energy requirement in warm-blooded birds/mammals), and provides an upgraded 3-point model answer.',
      },
      {
        label: 'Handwritten Maths Numerical Diagnosis',
        studentPrompt:
          '[Photo of handwritten Class 10 Quadratic Equation working uploaded] Check my steps and tell me why my final roots do not match the NCERT answer key.',
        howConanHelps:
          'Transcribes the visible handwritten steps, spots the exact line where a sign flipped while calculating $D = b^2 - 4ac$, and shows the corrected derivation.',
      },
      {
        label: '5-Mark Social Science Structure Review',
        studentPrompt:
          'Grade my 5-mark Class 10 History answer on the impact of the First World War on India and tell me what points to add.',
        howConanHelps:
          'Checks your answer against 5 distinct NCERT themes (defence expenditure/customs duties/income tax, doubling of prices, forced recruitment, crop failure & influenza epidemic) and refines headings for clean board presentation.',
      },
    ],
    workflowHeading: 'How to Evaluate Your Practice Answers in 3 Steps',
    workflowSteps: [
      {
        step: '01',
        title: 'Write Your Answer First on Paper or Keyboard',
        detail:
          'Attempt the 2-, 3-, 4-, or 5-mark question honestly under timed exam conditions before checking.',
      },
      {
        step: '02',
        title: 'Upload a Clear Photo or Paste Your Answer',
        detail:
          'Mention the class, subject, and mark weightage (e.g., "Evaluate this 3-mark CBSE Class 10 Biology answer") along with your attempt.',
      },
      {
        step: '03',
        title: 'Review Missing Points & Rewrite Once',
        detail:
          'Fix the flagged keyword, formula, or unit gap immediately so you remember the full-marks structure on exam day.',
      },
    ],
    faqs: [
      {
        question: 'Can CONAN AI evaluate photos of handwritten student answers?',
        answer:
          'Yes. Take a well-lit, clear photo of your handwritten numerical or subjective answer and upload it in chat. CONAN AI reads the visible steps, pinpoints mistakes or missing NCERT points, and suggests improvements.',
      },
      {
        question: 'Does CONAN AI give official CBSE board marks?',
        answer:
          'No. CONAN AI is an independent study and self-evaluation assistant, not officially affiliated with CBSE or any examination board. Its feedback helps you practice marking-scheme structure and verify concepts alongside your teachers and textbooks.',
      },
      {
        question: 'Which subjects can I check subjective answers for?',
        answer:
          'You can check practice answers across Science (Physics, Chemistry, Biology), Mathematics, Social Science (History, Geography, Civics, Economics), English writing formats, Accountancy, and Computer Science (Python & SQL) for Classes 6–12.',
      },
    ],
    relatedSlugs: ['cbse-class-10-ai', 'board-exam-preparation', 'ncert-study-assistant'],
  },
  {
    slug: 'ncert-study-assistant',
    navLabel: 'NCERT Study Assistant',
    seoTitle: 'NCERT Study Assistant for Classes 6–12 — CONAN AI',
    seoDescription:
      'Explain NCERT chapters, in-text questions, back exercises & Exemplar problems step by step with CONAN AI for Classes 6–12 in English, Hindi, and Hinglish.',
    keywords:
      'NCERT study assistant, AI explain NCERT chapters, NCERT Maths solutions AI, NCERT Science chapter summary, NCERT Exemplar helper, CONAN AI NCERT',
    heroHeading: 'NCERT Study Assistant — Chapter-by-Chapter AI Help',
    heroSubtitle:
      'Break down NCERT textbook paragraphs, in-text activities, back-exercise numericals, and NCERT Exemplar problems across Classes 6 to 12 in English, Hindi, or Hinglish.',
    metaTag: 'NCERT Classes 6–12 · Chapter & Exercise Clarity',
    ctaLabel: 'Open NCERT Study Workspace',
    introHeading: 'Can AI Explain NCERT Chapters Line by Line?',
    introParagraphs: [
      'Most CBSE board exam questions and foundation NEET/JEE concepts are drawn directly from NCERT textbook wording, boxed activities, diagrams, and back exercises. Yet reading a dense chapter on Carbon and Its Compounds, Electrostatics, or Constitutional Design alone often leaves small conceptual gaps that show up in exams.',
      'CONAN AI works as a dedicated NCERT study assistant for Classes 6 to 12. Instead of giving generic internet summaries, it explains each NCERT chapter in clear classroom language, states the exact governing formula or definition, walks through in-text and back-exercise problems step by step, and flags common NCERT exam traps.',
    ],
    useCasesHeading: 'How Students Use CONAN AI for NCERT Study Assistance',
    useCases: [
      {
        title: 'NCERT Chapter Explanations in Plain Language',
        detail:
          'Turn difficult NCERT Science, Maths, Social Science, Economics, or English chapters into structured section-wise explanations in English, Hindi, or Hinglish.',
      },
      {
        title: 'In-Text & Back-Exercise Step-by-Step Solutions',
        detail:
          'Follow every algebraic manipulation, chemical balancing step, SI unit conversion, and geometric proof reason without skipped intermediate lines.',
      },
      {
        title: 'NCERT Exemplar & Competency Practice',
        detail:
          'Practice higher-order NCERT Exemplar MCQs, Assertion–Reason pairs, and case-study passages after finishing the main textbook exercise.',
      },
      {
        title: 'Diagram, Formula & Key-Term Revision Sheets',
        detail:
          'Extract essential NCERT definitions, balanced equations, ray-diagram sign conventions, and chapter formulas into crisp pre-test checklists.',
      },
    ],
    examplesHeading: 'Real NCERT Study Questions Students Ask CONAN AI',
    examples: [
      {
        label: 'NCERT Science Concept Breakdown',
        studentPrompt:
          'Explain NCERT Class 10 Science Chapter "Light — Reflection and Refraction" mirror formula and New Cartesian sign convention with one solved numerical.',
        howConanHelps:
          'States the sign rules for u, v, and f clearly, derives how magnification indicates real vs. virtual images, and solves a complete NCERT-pattern numerical with SI units.',
      },
      {
        label: 'NCERT Maths Proof & Exercise Help',
        studentPrompt:
          'Explain Basic Proportionality Theorem (Thales Theorem) from NCERT Class 10 Triangles with Given, To Prove, Construction, and Proof.',
        howConanHelps:
          'Presents the exact CBSE-expected proof structure with area-ratio reasoning so students can write full-mark geometry proofs cleanly.',
      },
      {
        label: 'NCERT Biology & SST Key-Point Mapping',
        studentPrompt:
          'Summarize NCERT Class 9 "The Fundamental Unit of Life" cell organelles in a quick comparison table for exam revision.',
        howConanHelps:
          'Organizes mitochondria, plastids, ER, Golgi apparatus, lysosomes, and vacuoles by structure and NCERT function for fast memorization.',
      },
    ],
    workflowHeading: 'How to Master Any NCERT Chapter with CONAN AI',
    workflowSteps: [
      {
        step: '01',
        title: 'Select Your Class (6–12) & Board Once',
        detail:
          'Set your grade inside CONAN AI so every chapter explanation stays matched to your NCERT textbook depth.',
      },
      {
        step: '02',
        title: 'Ask by Chapter Topic, Voice, or Textbook Photo',
        detail:
          'Type a concept doubt, speak a question aloud with Voice-to-Text, or upload a photo of a tough NCERT exercise sum.',
      },
      {
        step: '03',
        title: 'Verify Concepts & Practice Exam Questions',
        detail:
          'Ask for 5 quick NCERT-aligned practice questions after each topic and cross-check key definitions against your printed textbook.',
      },
    ],
    faqs: [
      {
        question: 'Can CONAN AI explain NCERT chapters for Classes 6 to 12?',
        answer:
          'Yes. CONAN AI explains NCERT concepts, formulas, diagrams, and exercise problems across Classes 6 to 12 in Mathematics, Physics, Chemistry, Biology, Social Science, Economics, English, and Computer Science.',
      },
      {
        question: 'Does CONAN AI help with NCERT Exemplar problems as well?',
        answer:
          'Yes. Students can ask for step-by-step solutions and conceptual hints for NCERT Exemplar multiple-choice, short-answer, and long-answer questions.',
      },
      {
        question: 'Should I still keep my prescribed NCERT textbook alongside CONAN AI?',
        answer:
          'Yes. CONAN AI is an independent study companion designed to clarify NCERT chapters and numericals—students should always keep their official NCERT textbooks and teacher notes as primary exam references.',
      },
    ],
    relatedSlugs: ['cbse-class-10-ai', 'board-exam-preparation', 'ai-homework-helper'],
  },
  {
    slug: 'board-exam-preparation',
    navLabel: 'Board Exam Preparation',
    seoTitle: 'Board Exam Preparation & Study Productivity AI — CONAN AI',
    seoDescription:
      'Prepare for CBSE Class 10 & 12 board exams with CONAN AI. Marking-scheme answers, chapter revision plans, active recall drills, and student productivity tools.',
    keywords:
      'board exam preparation AI, how to prepare for board exams using AI, CBSE Class 10 board exam strategy, CBSE Class 12 revision plan, student productivity AI India, CONAN AI',
    heroHeading: 'Board Exam Preparation & Student Productivity with AI',
    heroSubtitle:
      'Turn stressful pre-board weeks into calm, structured daily study sessions—marking-scheme answer practice, active recall quizzes, formula revision, and distraction-free focus for Class 10 and Class 12 students.',
    metaTag: 'Class 10 & 12 Boards · Revision & Productivity',
    ctaLabel: 'Start Board Exam Prep Free',
    introHeading: 'How Students Can Prepare for Board Exams Using AI Effectively',
    introParagraphs: [
      'Scoring well in CBSE, ICSE, or State Board exams is rarely about reading the same chapter five times passively—it comes from clearing lingering doubts quickly, practicing timed marking-scheme answers, spotting recurring sign or unit mistakes, and revising high-weightage NCERT chapters consistently.',
      'CONAN AI combines syllabus-aligned doubt solving with practical student productivity habits: build a realistic chapter-by-chapter revision timetable, drill 1-mark MCQs and 4-mark case studies, check written 3-mark and 5-mark answers for missing keywords, and convert dense chapters into clean visual revision notes.',
    ],
    useCasesHeading: 'Board Exam & Student Productivity Workflows in CONAN AI',
    useCases: [
      {
        title: 'Structured Marking-Scheme Practice (1M–5M)',
        detail:
          'Practice CBSE-style 1-mark MCQs, Assertion–Reason questions, 2-mark VSA, 3-mark SA, 4-mark case-based passages, and 5-mark structured long answers.',
      },
      {
        title: 'Personalized Chapter Revision Schedules',
        detail:
          'Generate realistic daily and weekly revision blocks around your school timetable, weak chapters, and upcoming pre-board or final board dates.',
      },
      {
        title: 'Active Recall & Mistake-Log Drilling',
        detail:
          'Ask CONAN AI to quiz you immediately after studying a chapter and diagnose why a numerical step, chemical equation, or proof went wrong.',
      },
      {
        title: 'Faster Note-Making & Formula Consolidation',
        detail:
          'Save hours of manual rewriting by turning chapters into concise formula sheets, comparison tables, and downloadable HD Visual Revision Notes.',
      },
    ],
    examplesHeading: 'Board Exam & Productivity Prompts You Can Use Today',
    examples: [
      {
        label: '14-Day Pre-Board Revision Planner',
        studentPrompt:
          'Create a realistic 14-day Class 10 CBSE revision timetable for Maths and Science with 3 hours per evening, prioritizing Trigonometry, Electricity, Light, and Carbon Compounds.',
        howConanHelps:
          'Balances high-weightage chapters with short active-recall tests and sample-paper practice slots so students stay consistent without burnout.',
      },
      {
        label: 'Competency & Case-Study Drill',
        studentPrompt:
          'Give me two 4-mark CBSE Class 12 Physics case-study questions on Ray Optics with sub-parts, then check my answers step by step.',
        howConanHelps:
          'Generates realistic competency passages, waits for the student attempt, and reviews each sub-part against NCERT principles and sign conventions.',
      },
      {
        label: 'Last-Minute Formula & Trap Audit',
        studentPrompt:
          'List the top 10 mistakes Class 10 students make in Quadratic Equations, Electricity, and Chemical Reactions numericals and how to avoid them.',
        howConanHelps:
          'Highlights discriminant sign checks, SI unit conversions (mA to A, cm to m), and balancing physical states in one crisp checklist.',
      },
    ],
    workflowHeading: 'A 3-Step Daily Board Exam Study Loop',
    workflowSteps: [
      {
        step: '01',
        title: 'Clear Chapter Doubts Immediately',
        detail:
          'Do not let a single confusing derivation or numerical stall your evening session—resolve it in minutes by text, voice, or photo.',
      },
      {
        step: '02',
        title: 'Write & Self-Evaluate Exam Answers',
        detail:
          'Attempt 3-mark and 5-mark questions on paper, then use CONAN AI to check for missing NCERT keywords, formulas, and units.',
      },
      {
        step: '03',
        title: 'Lock In Retention with Active Recall',
        detail:
          'Close each study block with a 5-question rapid quiz or a one-page formula recap so concepts stay sharp until exam day.',
      },
    ],
    faqs: [
      {
        question: 'How can students prepare for board exams using AI without becoming dependent on it?',
        answer:
          'Use AI as a study coach rather than a shortcut: read your NCERT chapter first, attempt exercises on paper yourself, and use CONAN AI to clarify stuck steps, test your recall with quizzes, and audit written answers for missing marking-scheme points.',
      },
      {
        question: 'Can CONAN AI help both Class 10 and Class 12 board exam students?',
        answer:
          'Yes. CONAN AI supports Class 10 Boards (Maths Standard/Basic, Science, Social Science, English) and Class 12 Boards (Physics, Chemistry, Maths, Biology, Economics, Accountancy, Computer Science Python/SQL, and English).',
      },
      {
        question: 'How does CONAN AI improve daily student productivity?',
        answer:
          'It cuts hours spent searching scattered videos for one stuck step, builds structured chapter revision schedules, formats clean formula recaps, and keeps all subject doubts organized in a distraction-free private workspace.',
      },
    ],
    relatedSlugs: ['cbse-class-10-ai', 'cbse-answer-evaluator', 'ncert-study-assistant'],
  },
  {
    slug: 'ai-for-developers',
    navLabel: 'AI for Developers',
    seoTitle: 'AI Assistant for Developers — Code & Debug | CONAN AI',
    seoDescription:
      'Use CONAN AI as a fast AI assistant for developers and CS learners. Debug Python, JavaScript, TypeScript, and SQL with clear step-by-step code explanations.',
    keywords:
      'AI assistant for developers, AI coding assistant India, debug code with AI, Python SQL JavaScript AI helper, CONAN AI developers, computer science AI tutor',
    heroHeading: 'AI Assistant for Developers & CS Learners',
    heroSubtitle:
      'Debug errors, understand algorithms, write cleaner Python, JavaScript, TypeScript, and SQL, and break down documentation in English or Hinglish.',
    metaTag: 'Developer & Computer Science Assistant',
    ctaLabel: 'Open Coding Chat',
    introHeading: 'Practical Coding Help Without Bloated Answers',
    introParagraphs: [
      'Developers, engineering students, and Class 11–12 Computer Science learners regularly lose time chasing cryptic stack traces, broken SQL joins, or edge-case bugs across scattered forum threads. CONAN AI gives you clean, syntax-highlighted code blocks paired with concise explanations of why an issue happens and how the fix works.',
      'Whether you are debugging a React component, writing MySQL queries for a project, learning Python recursion, or tracing time and space complexity for data structures and algorithms, CONAN AI explains every step clearly in English, Hindi, or Hinglish—and lets you paste error screenshots directly into chat.',
    ],
    useCasesHeading: 'What Developers & CS Learners Build and Debug with CONAN AI',
    useCases: [
      {
        title: 'Stack Trace & Bug Diagnosis',
        detail:
          'Paste a terminal error, console log, or screenshot of your IDE to isolate the root cause and inspect a minimal, readable fix instead of rewriting unrelated files.',
      },
      {
        title: 'Python, JavaScript, TypeScript & Web Dev',
        detail:
          'Get help structuring functions, async/await flows, REST API handlers, Tailwind layouts, React hooks, and strict TypeScript types with clear code comments.',
      },
      {
        title: 'SQL, Databases & Schema Logic',
        detail:
          'Write and optimize SELECT, JOIN, GROUP BY, and subquery patterns in MySQL or PostgreSQL, and walk through normalization and indexing concepts step by step.',
      },
      {
        title: 'Algorithms, Complexity & Code Walkthroughs',
        detail:
          'Trace dry runs line by line, compare brute-force vs optimal approaches with Big-O notation, and practice CBSE Computer Science, college labs, or technical interviews.',
      },
    ],
    examplesHeading: 'Real Developer & Coding Prompts',
    examples: [
      {
        label: 'Debugging a TypeScript & React State Bug',
        studentPrompt:
          'My React useEffect is firing twice and causing stale state when fetching search results. Show me how to cancel the previous request cleanly with AbortController in TypeScript.',
        howConanHelps:
          'Explains why race conditions happen during fast typing, provides a typed AbortController cleanup pattern inside useEffect, and highlights how to ignore AbortError cleanly.',
      },
      {
        label: 'SQL Query & Join Verification',
        studentPrompt:
          'Write a MySQL query to find the top 3 departments by average salary where at least 5 employees are active, and explain the difference between WHERE and HAVING here.',
        howConanHelps:
          'Returns a clean GROUP BY + HAVING + ORDER BY + LIMIT query, explains the SQL execution order, and shows why row filters belong in WHERE while aggregate filters belong in HAVING.',
      },
      {
        label: 'Hinglish DSA Concept Breakdown',
        studentPrompt:
          'Binary search on answer pattern ko Hinglish mein simple example ke saath samjhao and Python code bhi do.',
        howConanHelps:
          'Explains monotonic search spaces in friendly Hinglish, walks through a concrete allocation example, and provides clean commented Python code with O(n log m) complexity analysis.',
      },
    ],
    workflowHeading: 'How to Use CONAN AI in Your Coding Workflow',
    workflowSteps: [
      {
        step: '01',
        title: 'Paste Code, Error, or Screenshot',
        detail:
          'Share the exact snippet, error message, or screenshot of your code/terminal directly in the chat workspace.',
      },
      {
        step: '02',
        title: 'Inspect the Root Cause & Fix',
        detail:
          'Review the formatted code block and step-by-step explanation—ask follow-up questions in English or Hinglish until the logic is crystal clear.',
      },
      {
        step: '03',
        title: 'Verify & Test Locally',
        detail:
          'Always test generated snippets, edge cases, and security checks inside your own editor, test suite, and documentation.',
      },
    ],
    faqs: [
      {
        question: 'Is CONAN AI useful for developers as well as students?',
        answer:
          'Yes. Alongside school and exam study support, CONAN AI assists developers and computer science learners with debugging, Python, JavaScript, TypeScript, SQL, HTML/CSS, React, algorithms, and system concepts through clean markdown code blocks.',
      },
      {
        question: 'Can I paste screenshots of terminal errors or code into CONAN AI?',
        answer:
          'Yes. You can upload or paste screenshots of IDE errors, stack traces, or handwritten algorithm notes directly in chat, or switch to Tutor Display Mode to highlight and analyze sections of technical PDFs.',
      },
      {
        question: 'Does CONAN AI cost USD like global coding assistants?',
        answer:
          'No. CONAN AI offers a Free Starter tier (₹0, 8 turns/day) and optional one-time Indian Rupee UPI passes starting at ₹49 for 28 days with zero auto-debit, plus a 5-message Guest trial to test the workspace before signing up.',
      },
    ],
    relatedSlugs: ['ai-chat', 'free-ai-chatbot', 'ai-study-assistant'],
  },
];

export const SEO_LANDING_PAGE_MAP: Record<SeoLandingSlug, SeoLandingPageData> = Object.fromEntries(
  SEO_LANDING_PAGES.map((page) => [page.slug, page]),
) as Record<SeoLandingSlug, SeoLandingPageData>;
