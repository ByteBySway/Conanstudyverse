export type SeoLandingSlug =
  | 'ai-chat'
  | 'ai-for-students'
  | 'ai-study-assistant'
  | 'free-ai-chatbot'
  | 'ai-homework-helper'
  | 'cbse-class-10-ai'
  | 'ai-pdf-solver'
  | 'cbse-answer-evaluator';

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
    seoTitle: 'AI Study Assistant — Understand Topics & Revise Faster | CONAN AI',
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
      'If you want to try textbook image uploads and higher daily limits before exams, you can opt in to the free 7-Day Pro Trial (15 turns/day) with no UPI or card required—it automatically returns to Free Starter after 7 days. Optional one-time UPI passes start at ₹50 for 28 days via Google Pay or PhonePe with zero auto-debit.',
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
          'If you ever upgrade to a 28-day (₹50), 90-day (₹75), or 365-day (₹500) pass, it is a one-time UPI payment with zero auto-renewal.',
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
    seoTitle: 'CBSE Class 10 AI Tutor — Science, Maths & Board Prep | CONAN AI',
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
          'You can start free forever with 8 daily study turns on Free Starter (₹0). For heavy pre-board and board exam revision, optional one-time UPI passes start at ₹50 for 28 days (Conan Plus) with zero auto-debit.',
      },
    ],
    relatedSlugs: ['cbse-answer-evaluator', 'ai-pdf-solver', 'ai-study-assistant'],
  },
  {
    slug: 'ai-pdf-solver',
    navLabel: 'AI PDF & Notes Solver',
    seoTitle: 'AI PDF Question Solver, Study Notes & Summarizer | CONAN AI',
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
          'On Conan Plus (₹50 / 28 days) and Conan Pro passes, export clean 1-page visual revision posters in Notebook, Midnight, Cheat Sheet, or Mind Map themes directly to your phone or laptop.',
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
          'Yes. Every user can generate structured text revision notes and formula tables in chat, and Conan Plus (₹50 / 28 days) and Conan Pro users also unlock the Visual Notes Studio to download HD 1200×1600 PNG revision sheets.',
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
    seoTitle: 'CBSE Answer Evaluation AI & Subjective Answer Checker | CONAN AI',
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
    relatedSlugs: ['cbse-class-10-ai', 'ai-homework-helper', 'ai-pdf-solver'],
  },
];

export const SEO_LANDING_PAGE_MAP: Record<SeoLandingSlug, SeoLandingPageData> = Object.fromEntries(
  SEO_LANDING_PAGES.map((page) => [page.slug, page]),
) as Record<SeoLandingSlug, SeoLandingPageData>;
