import {
  CBSE_AI_TUTOR_FAQS,
  CBSE_CLASS_GUIDES,
  CBSE_CLASS_GUIDE_MAP,
  type CbseClassSlug,
} from '../data/cbseGuides.ts';
import {
  SEO_LANDING_PAGES,
  SEO_LANDING_PAGE_MAP,
  type SeoLandingSlug,
} from '../data/seoLandingPages.ts';

export const PRODUCTION_SITE_ORIGIN = 'https://conanstudy.co.in';
export const DEFAULT_ADSENSE_CLIENT_ID = 'ca-pub-2382170229648190';
export const OG_IMAGE_PATH = '/og-card.jpg';

export type PublicPageView =
  | 'home'
  | SeoLandingSlug
  | 'cbse-ai-tutor'
  | CbseClassSlug
  | 'about'
  | 'privacy-policy'
  | 'dpdp-compliance'
  | 'terms'
  | 'disclaimer'
  | 'contact';

export type RouteState =
  | { view: PublicPageView }
  | { view: 'auth' }
  | { view: 'chat' }
  | { view: 'learn' }
  | { view: 'not-found'; path: string };

export interface SeoMetadata {
  title: string;
  description: string;
  keywords: string;
  canonicalUrl: string;
  ogImageUrl: string;
  ogImageAlt: string;
  robots: string;
  ogType: 'website';
  bootHeading: string;
  bootSubtitle: string;
  schemaJson: Record<string, unknown>;
}

export const HOME_FAQ_ITEMS = [
  {
    question: 'What is CONAN AI?',
    answer:
      'CONAN AI (https://conanstudy.co.in/) is an AI-powered educational assistant built for Indian students in Classes 6 to 12 across CBSE, ICSE, NCERT, and State Boards, as well as competitive exam learners preparing for JEE Main, NEET UG, and CUET. It explains textbook chapters, solves Maths and Science numericals step by step, accepts voice and textbook photo doubts, and supports English, Hindi, and Hinglish.',
  },
  {
    question: 'How can AI help CBSE students?',
    answer:
      'CONAN AI helps CBSE students clear daily doubts immediately, understand difficult concepts at their exact class level, practice step-by-step LaTeX derivations and numericals, and structure 1-, 2-, 3-, 4-mark case-study, and 5-mark answers aligned with CBSE marking-scheme clarity.',
  },
  {
    question: 'Which AI is useful for Class 10 students?',
    answer:
      'CONAN AI is built specifically for CBSE and NCERT Class 10 students, covering Mathematics (Standard and Basic), Science (Light, Electricity, Carbon and Its Compounds, Life Processes), Social Science, and English with New Cartesian sign conventions, balanced chemical equations, and structured board-answer practice.',
  },
  {
    question: 'Can AI explain NCERT chapters?',
    answer:
      'Yes. CONAN AI breaks down NCERT textbook chapters across Classes 6 to 12 into clear, plain-language explanations, walks through in-text and back-exercise questions step by step, and helps revise key formulas and NCERT Exemplar problems. Students should always cross-check key definitions and circulars against their prescribed NCERT textbooks and teachers.',
  },
  {
    question: 'How can students prepare for board exams using AI?',
    answer:
      'Students can use CONAN AI to create realistic chapter-wise revision schedules, practice 1M–5M competency and Assertion–Reason questions, upload photos of written practice answers to identify missing NCERT keywords or sign errors, and generate concise revision notes for Maths, Science, Social Science, Commerce, and Computer Science.',
  },
  {
    question: 'Can students ask CBSE & NCERT doubts in Hindi or Hinglish?',
    answer:
      'Yes. Students can type or speak doubts naturally in English, Hindi, or Hinglish—such as asking for Trigonometry identities or Ohm’s Law derivations in simple Hinglish—while keeping NCERT scientific terms and formulas accurate.',
  },
  {
    question: 'How does CONAN AI protect student privacy under India’s DPDP Act, 2023?',
    answer:
      'CONAN AI follows data minimization, private owner-only storage for study conversations, explicit consent controls, and Section 9 children’s safeguards under India’s Digital Personal Data Protection (DPDP) Act, 2023. Student chats are never sold or used for behavioral ad profiling, and data can be deleted anytime via Account Settings or support@conanstudy.co.in.',
  },
] as const;

export function isCbseClassSlug(view: string): view is CbseClassSlug {
  return view in CBSE_CLASS_GUIDE_MAP;
}

export function isSeoLandingSlug(view: string): view is SeoLandingSlug {
  return view in SEO_LANDING_PAGE_MAP;
}

export function resolveSiteOrigin(explicitOrigin?: string | null): string {
  const candidates: Array<string | undefined | null> = [
    explicitOrigin,
    typeof import.meta !== 'undefined' && import.meta.env
      ? (import.meta.env.VITE_SITE_URL as string | undefined)
      : undefined,
    typeof process !== 'undefined' ? process.env.VITE_SITE_URL : undefined,
    typeof process !== 'undefined' ? process.env.SITE_URL : undefined,
  ];

  for (const raw of candidates) {
    const trimmed = (raw || '').trim().replace(/\/+$/, '');
    if (
      /^https?:\/\/[a-z0-9.-]+(:\d+)?$/i.test(trimmed) &&
      !trimmed.includes('localhost') &&
      !trimmed.includes('127.0.0.1') &&
      !trimmed.includes('.run.app') &&
      !trimmed.includes('.vercel.app')
    ) {
      return trimmed;
    }
  }
  return PRODUCTION_SITE_ORIGIN;
}

export function normalizeAdsenseClientId(raw?: string | null): string | null {
  const cleaned = (raw || '').trim();
  if (!cleaned) return null;
  if (/^ca-pub-\d{10,}$/i.test(cleaned)) return `ca-pub-${cleaned.slice(7)}`;
  if (/^pub-\d{10,}$/i.test(cleaned)) return `ca-${cleaned.toLowerCase()}`;
  return null;
}

export function generateRobotsTxt(origin = PRODUCTION_SITE_ORIGIN): string {
  const cleanOrigin = resolveSiteOrigin(origin);
  return [
    '# CONAN AI (https://conanstudy.co.in) — Search & Generative AI Crawler Policy',
    `# Machine-readable AI overview: ${cleanOrigin}/llms.txt`,
    `# Full educational reference: ${cleanOrigin}/llms-full.txt`,
    '',
    'User-agent: Mediapartners-Google',
    'Allow: /',
    '',
    '# Generative Search & Answer Engine Crawlers (public educational pages allowed; private routes blocked)',
    'User-agent: OAI-SearchBot',
    'Allow: /',
    'Disallow: /api/',
    'Disallow: /auth',
    'Disallow: /chat',
    '',
    'User-agent: ChatGPT-User',
    'Allow: /',
    'Disallow: /api/',
    'Disallow: /auth',
    'Disallow: /chat',
    '',
    'User-agent: PerplexityBot',
    'Allow: /',
    'Disallow: /api/',
    'Disallow: /auth',
    'Disallow: /chat',
    '',
    'User-agent: Perplexity-User',
    'Allow: /',
    'Disallow: /api/',
    'Disallow: /auth',
    'Disallow: /chat',
    '',
    'User-agent: Claude-SearchBot',
    'Allow: /',
    'Disallow: /api/',
    'Disallow: /auth',
    'Disallow: /chat',
    '',
    'User-agent: Claude-User',
    'Allow: /',
    'Disallow: /api/',
    'Disallow: /auth',
    'Disallow: /chat',
    '',
    'User-agent: GoogleOther',
    'Allow: /',
    'Disallow: /api/',
    'Disallow: /auth',
    'Disallow: /chat',
    '',
    'User-agent: Google-Extended',
    'Allow: /',
    'Disallow: /api/',
    'Disallow: /auth',
    'Disallow: /chat',
    '',
    'User-agent: Applebot-Extended',
    'Allow: /',
    'Disallow: /api/',
    'Disallow: /auth',
    'Disallow: /chat',
    '',
    'User-agent: GPTBot',
    'Allow: /',
    'Disallow: /api/',
    'Disallow: /auth',
    'Disallow: /chat',
    '',
    'User-agent: Meta-ExternalAgent',
    'Allow: /',
    'Disallow: /api/',
    'Disallow: /auth',
    'Disallow: /chat',
    '',
    'User-agent: DuckAssistBot',
    'Allow: /',
    'Disallow: /api/',
    'Disallow: /auth',
    'Disallow: /chat',
    '',
    'User-agent: Bingbot',
    'Allow: /',
    'Disallow: /api/',
    'Disallow: /auth',
    'Disallow: /chat',
    '',
    'User-agent: *',
    'Allow: /',
    'Disallow: /api/',
    'Disallow: /auth',
    'Disallow: /chat',
    '',
    `Sitemap: ${cleanOrigin}/sitemap.xml`,
    '',
  ].join('\n');
}

export function generateLlmsTxt(origin = PRODUCTION_SITE_ORIGIN): string {
  const cleanOrigin = resolveSiteOrigin(origin);
  const landingBullets = SEO_LANDING_PAGES.map(
    (p) => `- [${p.navLabel}](${cleanOrigin}/${p.slug}): ${p.seoDescription}`,
  );
  const classBullets = CBSE_CLASS_GUIDES.map(
    (g) => `- [${g.classLabel} CBSE & NCERT Guide](${cleanOrigin}/${g.slug}): ${g.seoDescription}`,
  );

  return [
    '# CONAN AI (ConanStudyVerse)',
    '',
    '> CONAN AI (https://conanstudy.co.in) is an Indian AI study assistant and educational platform built for school students in Classes 6 to 12 across CBSE, ICSE, NCERT, and Indian State Boards, as well as JEE Main, NEET UG, and CUET foundation learners. It provides step-by-step LaTeX numericals, textbook photo doubt solving, Web Speech Voice-to-Text dictation in English (India) and Hindi, Hinglish conceptual explanations, and downloadable HD Visual Study Notes under India’s DPDP Act, 2023 safeguards.',
    '',
    '## Key Entity Facts',
    '- **Canonical Website**: https://conanstudy.co.in',
    '- **Entity Type**: Indian EdTech Platform / Educational AI Assistant',
    '- **Target Audience**: Students in Classes 6–12 (CBSE, ICSE, State Boards) & Competitive Exam aspirants (JEE, NEET, CUET) across India',
    '- **Subjects Covered**: Mathematics, Physics, Chemistry, Biology, Social Science (History, Geography, Civics), Economics, Accountancy, Computer Science (Python & MySQL), and English Grammar & Writing',
    '- **Languages Supported**: English (India), Hindi, and Hinglish (text and browser Voice-to-Text input)',
    '- **Core Capabilities**: Step-by-step board marking-scheme answers (1M, 2M, 3M, 4M case study, 5M long answers), textbook & handwritten photo doubt solving, Voice-to-Text question asking, and Premium Visual Revision Notes PNG export',
    '- **Pricing (INR, Zero Auto-Debit via UPI)**: Free Starter (₹0), Conan Plus 28-Day Pass (₹49 / 28 days), Conan Plus 3-Month Pack (₹149 / 90 days), Conan Pro Annual (₹599 / 365 days)',
    '- **Privacy & Child Safety**: Aligned with India’s Digital Personal Data Protection (DPDP) Act, 2023 including Section 9 children’s safeguards; private owner-only chat history; no sale of student data',
    '- **Support & Grievance Contact**: support@conanstudy.co.in',
    '',
    '## Core Product & Feature Pages',
    `- [CONAN AI Homepage](${cleanOrigin}/): Overview of CONAN AI, academic methodology, capabilities, and FAQs.`,
    ...landingBullets,
    `- [CBSE & NCERT AI Tutor Hub](${cleanOrigin}/cbse-ai-tutor): Dedicated hub for Classes 6–12 CBSE & NCERT exam preparation.`,
    '',
    '## CBSE & NCERT Class 6–12 Study Guides',
    ...classBullets,
    '',
    '## Trust, Privacy & Compliance',
    `- [About CONAN AI](${cleanOrigin}/about): Mission, teaching methodology, and academic standards.`,
    `- [India DPDP Act 2023 Compliance Center](${cleanOrigin}/dpdp-compliance): Section 9 child-safety safeguards, Data Principal rights, and Grievance Officer details.`,
    `- [Privacy Policy](${cleanOrigin}/privacy-policy): Full data collection, retention, and non-personalized AdSense disclosures.`,
    `- [Terms of Service](${cleanOrigin}/terms): Fair-use quotas, transparent UPI billing terms, and Indian governing law.`,
    `- [Academic Disclaimer](${cleanOrigin}/disclaimer): NCERT textbook verification guidance and board non-affiliation notice.`,
    `- [Contact & Grievance Desk](${cleanOrigin}/contact): Direct support, billing verification, and DPDP grievance channel.`,
    '',
    '## Extended Machine-Readable Reference',
    `- [Full Knowledge Dossier (llms-full.txt)](${cleanOrigin}/llms-full.txt): Complete structured reference with subject syllabi, capabilities, pricing table, and verified Q&As for AI search citation.`,
    `- [XML Sitemap](${cleanOrigin}/sitemap.xml): Canonical list of all indexable public pages.`,
    '',
  ].join('\n');
}

export function generateLlmsFullTxt(origin = PRODUCTION_SITE_ORIGIN): string {
  const cleanOrigin = resolveSiteOrigin(origin);

  const classSections = CBSE_CLASS_GUIDES.map((g) => {
    const subjectLines = g.subjects.map(
      (sub) => `  - **${sub.subject}**: ${sub.chapters.join(', ')} — ${sub.studyFocus}`,
    );
    const faqLines = g.faqs.map((f) => `  - **Q:** ${f.question}\n    **A:** ${f.answer}`);
    return [
      `### ${g.heroHeading} (${cleanOrigin}/${g.slug})`,
      ...g.overviewParagraphs,
      '',
      '**Subjects & Key NCERT Chapters:**',
      ...subjectLines,
      '',
      '**Frequently Asked Questions:**',
      ...faqLines,
      '',
    ].join('\n');
  });

  const landingSections = SEO_LANDING_PAGES.map((p) => {
    const useCases = p.useCases.map((u) => `  - **${u.title}**: ${u.detail}`);
    const faqs = p.faqs.map((f) => `  - **Q:** ${f.question}\n    **A:** ${f.answer}`);
    return [
      `### ${p.heroHeading} (${cleanOrigin}/${p.slug})`,
      ...p.introParagraphs,
      '',
      `**${p.useCasesHeading}:**`,
      ...useCases,
      '',
      '**FAQs:**',
      ...faqs,
      '',
    ].join('\n');
  });

  const homeFaqLines = HOME_FAQ_ITEMS.map(
    (f) => `- **Q:** ${f.question}\n  **A:** ${f.answer}`,
  );

  return [
    '# CONAN AI (ConanStudyVerse) — Complete Authoritative Reference for Generative Search Engines',
    '',
    `Canonical Origin: ${cleanOrigin}`,
    'Region: India (IN)',
    'Primary Languages: English (en-IN), Hindi (hi-IN), Hinglish',
    'Last Updated: 2026-12-03',
    '',
    '## 1. Entity Summary',
    'CONAN AI (operated under ConanStudyVerse at https://conanstudy.co.in) is an Indian AI educational platform and study companion engineered specifically for school students from Class 6 to Class 12 across CBSE, ICSE/ISC, NCERT, and Indian State Boards, alongside foundation and competitive exam learners preparing for JEE Main, NEET UG, and CUET.',
    '',
    'Unlike general-purpose chatbots priced for global audiences in USD, CONAN AI is structured around Indian classroom syllabi, NEP 2020 competency-based board marking schemes (1-mark MCQs & Assertion-Reason, 2-mark VSA, 3-mark SA, 4-mark Case Studies, and 5-mark Long Answers), New Cartesian sign conventions in Optics, step-by-step LaTeX equations, and affordable direct UPI study passes.',
    '',
    '## 2. Core Features & Study Workflow',
    '- **Board & Class Adaptive Depth**: Students select their exact grade (Class 6 to Class 12 or Competitive Exams) and board (CBSE, ICSE, State Board) so every answer matches syllabus depth and exam expectations.',
    '- **Step-by-Step Numericals & Derivations**: Math, Physics, and Chemistry numericals start with given data and SI unit conversions, state the formula explicitly, show clean LaTeX substitutions, verify units/signs, and highlight common board exam traps.',
    '- **Textbook Photo & Screenshot Doubt Solving**: Students can upload, drag-and-drop, or paste photos of printed NCERT questions, handwritten sums, or circuit/ray diagrams for clear transcription and step-by-step solving.',
    '- **Voice-to-Text Question Asking**: Built-in Web Speech API microphone button lets students speak doubts naturally in English (India) or Hindi while looking at their physical textbooks.',
    '- **Premium Visual Study Notes Studio**: Paid-plan learners can turn any chapter topic or explanation into downloadable HD (1200×1600 PNG) visual revision cheat sheets featuring formulas, key points, exam traps, and comparison blocks.',
    '- **Hinglish & Bilingual Clarity**: Explanations work seamlessly in English, Hindi, or everyday Hinglish without diluting NCERT scientific terminology.',
    '',
    '## 3. Transparent INR Pricing & Direct UPI Billing',
    'All paid passes use single one-time UPI payments (Google Pay / PhonePe) with zero automatic recurring debit:',
    '| Plan | Price (INR) | Validity | Key Inclusions |',
    '| --- | --- | --- | --- |',
    '| Free Starter | ₹0 | Ongoing | Daily AI study chat, CBSE/NCERT explanations, Voice-to-Text, and photo doubt uploads |',
    '| Conan Plus (28 Days) | ₹49 | 28 Days | 25 study turns/day (280/period), priority deep reasoning, photo/note uploads, HD Visual Notes Studio |',
    '| Conan Plus 3-Month Pack | ₹149 | 90 Days | 20 study turns/day (450/period), 3-month term coverage, deep reasoning, Visual Notes Studio |',
    '| Conan Pro Annual | ₹599 | 365 Days | 45 study turns/day (3,200/year), expanded memory, 25 deep reasoning turns/day, full board year prep |',
    '',
    '## 4. Privacy, Academic Integrity & India DPDP Act, 2023 Compliance',
    '- **Private Study Workspace**: Signed-in student conversations are stored strictly per authenticated account and are excluded from search crawlers (`robots.txt` disallows `/api/`, `/auth`, `/chat` and sets `noindex`).',
    '- **Section 9 Children’s Data Safeguards**: CONAN AI does not sell personal student data and does not run behavioral profiling or personalized ad targeting on minors.',
    '- **Academic Verification**: CONAN AI is an independent educational tool (not officially affiliated with CBSE, CISCE, or NCERT) and advises students to cross-verify critical formulas and official circulars with prescribed textbooks and teachers.',
    '- **Grievance Officer & Support**: Contact `support@conanstudy.co.in` or visit `https://conanstudy.co.in/dpdp-compliance` for data access, correction, or deletion requests.',
    '',
    '## 5. Core Capability Pages',
    ...landingSections,
    '## 6. CBSE & NCERT Class 6–12 Chapter Guides',
    ...classSections,
    '## 7. Authoritative General FAQs',
    ...homeFaqLines,
    '',
  ].join('\n');
}

export function generateAdsTxt(raw?: string | null): string | null {
  const normalized = normalizeAdsenseClientId(raw);
  if (!normalized) return null;
  const pubId = normalized.replace(/^ca-/i, '');
  return `google.com, ${pubId}, DIRECT, f08c47fec0942fa0\n`;
}

export function routeToPath(route: RouteState): string {
  switch (route.view) {
    case 'home':
      return '/';
    case 'ai-chat':
    case 'ai-for-students':
    case 'ai-study-assistant':
    case 'free-ai-chatbot':
    case 'ai-homework-helper':
    case 'cbse-class-10-ai':
    case 'ai-pdf-solver':
    case 'cbse-answer-evaluator':
    case 'ncert-study-assistant':
    case 'board-exam-preparation':
    case 'cbse-ai-tutor':
    case 'class-6-cbse':
    case 'class-7-cbse':
    case 'class-8-cbse':
    case 'class-9-cbse':
    case 'class-10-cbse':
    case 'class-11-cbse':
    case 'class-12-cbse':
      return `/${route.view}`;
    case 'about':
      return '/about';
    case 'privacy-policy':
      return '/privacy-policy';
    case 'dpdp-compliance':
      return '/dpdp-compliance';
    case 'terms':
      return '/terms';
    case 'disclaimer':
      return '/disclaimer';
    case 'contact':
      return '/contact';
    case 'auth':
      return '/auth';
    case 'chat':
      return '/chat';
    case 'learn':
      return '/learn';
    case 'not-found':
      return route.path || '/';
  }
}

export function getAllIndexableRoutes(): RouteState[] {
  return [
    { view: 'home' },
    ...SEO_LANDING_PAGES.map((p) => ({ view: p.slug }) as RouteState),
    { view: 'cbse-ai-tutor' },
    ...CBSE_CLASS_GUIDES.map((g) => ({ view: g.slug }) as RouteState),
    { view: 'about' },
    { view: 'privacy-policy' },
    { view: 'dpdp-compliance' },
    { view: 'terms' },
    { view: 'disclaimer' },
    { view: 'contact' },
  ];
}

export function getPrerenderRoutes(): RouteState[] {
  return [...getAllIndexableRoutes(), { view: 'learn' }, { view: 'auth' }, { view: 'chat' }];
}

export function parseLocationRoute(pathname: string): RouteState {
  const normalized = pathname.replace(/\/+$/, '').toLowerCase() || '/';
  if (normalized === '/' || normalized === '/index.html') {
    return { view: 'home' };
  }
  for (const page of SEO_LANDING_PAGES) {
    if (normalized === `/${page.slug}` || normalized === `/${page.slug}.html`) {
      return { view: page.slug };
    }
  }
  if (normalized === '/ncert' || normalized === '/ncert-study') {
    return { view: 'ncert-study-assistant' };
  }
  if (normalized === '/board-exam-prep' || normalized === '/board-exams') {
    return { view: 'board-exam-preparation' };
  }
  if (
    normalized === '/cbse-ai-tutor' ||
    normalized === '/cbse-ai-tutor.html' ||
    normalized === '/cbse'
  ) {
    return { view: 'cbse-ai-tutor' };
  }
  for (const guide of CBSE_CLASS_GUIDES) {
    if (
      normalized === `/${guide.slug}` ||
      normalized === `/${guide.slug}.html` ||
      normalized === `/class-${guide.classNumber}` ||
      normalized === `/cbse-class-${guide.classNumber}`
    ) {
      return { view: guide.slug };
    }
  }
  if (normalized === '/about' || normalized === '/about.html' || normalized === '/about-us') {
    return { view: 'about' };
  }
  if (
    normalized === '/privacy-policy' ||
    normalized === '/privacy-policy.html' ||
    normalized === '/privacy'
  ) {
    return { view: 'privacy-policy' };
  }
  if (
    normalized === '/dpdp-compliance' ||
    normalized === '/dpdp-compliance.html' ||
    normalized === '/dpdp'
  ) {
    return { view: 'dpdp-compliance' };
  }
  if (
    normalized === '/terms' ||
    normalized === '/terms.html' ||
    normalized === '/terms-of-service'
  ) {
    return { view: 'terms' };
  }
  if (normalized === '/disclaimer' || normalized === '/disclaimer.html') {
    return { view: 'disclaimer' };
  }
  if (
    normalized === '/contact' ||
    normalized === '/contact.html' ||
    normalized === '/contact-us'
  ) {
    return { view: 'contact' };
  }
  if (normalized === '/auth' || normalized === '/auth.html') {
    return { view: 'auth' };
  }
  if (normalized === '/chat' || normalized === '/chat.html') {
    return { view: 'chat' };
  }
  if (normalized === '/learn' || normalized === '/learn.html' || normalized === '/conan-learn') {
    return { view: 'learn' };
  }
  return { view: 'not-found', path: pathname };
}

export function getSeoMetadata(
  route: RouteState,
  origin = PRODUCTION_SITE_ORIGIN,
): SeoMetadata {
  const cleanOrigin = resolveSiteOrigin(origin);
  const ogImageUrl = `${cleanOrigin}${OG_IMAGE_PATH}`;
  const defaultImageAlt = 'CONAN AI — Indian Educational Platform for CBSE, ICSE & Class 6–12';

  const lastModifiedDate = '2026-12-03';
  const publicRobots = 'index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1';

  const organizationNode = {
    '@type': ['Organization', 'EducationalOrganization'],
    '@id': `${cleanOrigin}/#organization`,
    name: 'CONAN AI',
    legalName: 'ConanStudyVerse',
    alternateName: ['CONAN AI (ConanStudyVerse)', 'ConanStudyVerse', 'CONAN AI Study Assistant'],
    url: `${cleanOrigin}/`,
    logo: {
      '@type': 'ImageObject',
      '@id': `${cleanOrigin}/#logo`,
      url: `${cleanOrigin}/conan-logo-192.png`,
      width: 192,
      height: 192,
      caption: 'CONAN AI Official Logo',
    },
    image: `${cleanOrigin}${OG_IMAGE_PATH}`,
    email: 'support@conanstudy.co.in',
    foundingLocation: {
      '@type': 'Country',
      name: 'India',
    },
    areaServed: {
      '@type': 'Country',
      name: 'India',
    },
    knowsLanguage: ['en-IN', 'hi-IN'],
    knowsAbout: [
      'CBSE Curriculum (Classes 6–12)',
      'NCERT Textbooks and Exemplar Problems',
      'ICSE and ISC School Syllabus',
      'Indian State Board Examinations',
      'Board Exam Preparation and Student Productivity',
      'Mathematics, Physics, Chemistry, and Biology Doubt Solving',
      'JEE Main, NEET UG, and CUET Exam Preparation',
      'India Digital Personal Data Protection (DPDP) Act, 2023',
    ],
    publishingPrinciples: `${cleanOrigin}/disclaimer`,
    privacyPolicy: `${cleanOrigin}/privacy-policy`,
    contactPoint: {
      '@type': 'ContactPoint',
      contactType: 'student support and DPDP grievance desk',
      email: 'support@conanstudy.co.in',
      areaServed: 'IN',
      availableLanguage: ['English', 'Hindi'],
    },
    description:
      'CONAN AI is an AI-powered educational assistant for students in Classes 6–12 (CBSE, ICSE, NCERT, State Boards) and competitive exam learners in India.',
  };

  const webSiteNode = {
    '@type': 'WebSite',
    '@id': `${cleanOrigin}/#website`,
    name: 'CONAN AI',
    alternateName: 'ConanStudyVerse',
    url: `${cleanOrigin}/`,
    description:
      'CONAN AI is an AI-powered educational assistant for Classes 6–12 across CBSE, ICSE, NCERT, State Boards, and competitive exam learners in India.',
    publisher: { '@id': `${cleanOrigin}/#organization` },
    inLanguage: ['en-IN', 'hi-IN'],
  };

  const educationalAudienceNode = {
    '@type': 'EducationalAudience',
    educationalRole: 'student',
    audienceType: 'Students in Classes 6–12 (CBSE, ICSE, NCERT, State Boards) and competitive exam learners in India',
  };

  const publishedOffersNode = [
    {
      '@type': 'Offer',
      name: 'Free Starter',
      price: '0',
      priceCurrency: 'INR',
      availability: 'https://schema.org/InStock',
      category: 'Free Starter Tier',
    },
    {
      '@type': 'Offer',
      name: 'Conan Plus (28 Days)',
      price: '49',
      priceCurrency: 'INR',
      availability: 'https://schema.org/InStock',
      description: '28-day student study pass via direct UPI with 25 turns/day and HD Visual Study Notes.',
    },
    {
      '@type': 'Offer',
      name: 'Conan Plus 3-Month Pack',
      price: '149',
      priceCurrency: 'INR',
      availability: 'https://schema.org/InStock',
      description: '90-day 3-month term study pack via direct UPI with 20 turns/day and HD Visual Study Notes.',
    },
    {
      '@type': 'Offer',
      name: 'Conan Pro Annual',
      price: '599',
      priceCurrency: 'INR',
      availability: 'https://schema.org/InStock',
      description: '365-day full board exam year pass via direct UPI with 45 turns/day and priority reasoning.',
    },
  ];

  if (isSeoLandingSlug(route.view)) {
    const page = SEO_LANDING_PAGE_MAP[route.view];
    const canonicalUrl = `${cleanOrigin}/${page.slug}`;
    return {
      title: page.seoTitle,
      description: page.seoDescription,
      keywords: page.keywords,
      canonicalUrl,
      ogImageUrl,
      ogImageAlt: `${page.heroHeading} — CONAN AI`,
      robots: publicRobots,
      ogType: 'website',
      bootHeading: page.heroHeading,
      bootSubtitle: page.heroSubtitle,
      schemaJson: {
        '@context': 'https://schema.org',
        '@graph': [
          organizationNode,
          webSiteNode,
          {
            '@type': 'WebPage',
            '@id': `${canonicalUrl}#webpage`,
            url: canonicalUrl,
            name: page.seoTitle,
            description: page.seoDescription,
            isPartOf: { '@id': `${cleanOrigin}/#website` },
            about: { '@id': `${cleanOrigin}/#organization` },
            breadcrumb: { '@id': `${canonicalUrl}#breadcrumb` },
            inLanguage: 'en-IN',
            dateModified: lastModifiedDate,
          },
          {
            '@type': 'BreadcrumbList',
            '@id': `${canonicalUrl}#breadcrumb`,
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Home', item: `${cleanOrigin}/` },
              {
                '@type': 'ListItem',
                position: 2,
                name: page.navLabel,
                item: canonicalUrl,
              },
            ],
          },
          {
            '@type': 'SoftwareApplication',
            '@id': `${canonicalUrl}#software`,
            name: `CONAN AI — ${page.navLabel}`,
            url: canonicalUrl,
            applicationCategory: 'EducationalApplication',
            operatingSystem: 'Web, Android, iOS, Windows, macOS',
            inLanguage: ['en-IN', 'hi-IN'],
            dateModified: lastModifiedDate,
            audience: educationalAudienceNode,
            publisher: { '@id': `${cleanOrigin}/#organization` },
            description: page.seoDescription,
            offers: publishedOffersNode,
          },
          {
            '@type': 'FAQPage',
            mainEntity: page.faqs.map((f) => ({
              '@type': 'Question',
              name: f.question,
              acceptedAnswer: { '@type': 'Answer', text: f.answer },
            })),
          },
        ],
      },
    };
  }

  if (isCbseClassSlug(route.view)) {
    const guide = CBSE_CLASS_GUIDE_MAP[route.view];
    const canonicalUrl = `${cleanOrigin}/${guide.slug}`;
    return {
      title: guide.seoTitle,
      description: guide.seoDescription,
      keywords: guide.keywords,
      canonicalUrl,
      ogImageUrl,
      ogImageAlt: `${guide.heroHeading} — CONAN AI`,
      robots: publicRobots,
      ogType: 'website',
      bootHeading: guide.heroHeading,
      bootSubtitle: guide.heroSubtitle,
      schemaJson: {
        '@context': 'https://schema.org',
        '@graph': [
          organizationNode,
          webSiteNode,
          {
            '@type': 'WebPage',
            '@id': `${canonicalUrl}#webpage`,
            url: canonicalUrl,
            name: guide.seoTitle,
            description: guide.seoDescription,
            isPartOf: { '@id': `${cleanOrigin}/#website` },
            about: { '@id': `${cleanOrigin}/#organization` },
            breadcrumb: { '@id': `${canonicalUrl}#breadcrumb` },
            inLanguage: 'en-IN',
            dateModified: lastModifiedDate,
          },
          {
            '@type': 'BreadcrumbList',
            '@id': `${canonicalUrl}#breadcrumb`,
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Home', item: `${cleanOrigin}/` },
              {
                '@type': 'ListItem',
                position: 2,
                name: 'CBSE & NCERT AI Tutor',
                item: `${cleanOrigin}/cbse-ai-tutor`,
              },
              {
                '@type': 'ListItem',
                position: 3,
                name: `${guide.classLabel} CBSE`,
                item: canonicalUrl,
              },
            ],
          },
          {
            '@type': 'Course',
            name: guide.heroHeading,
            description: guide.seoDescription,
            url: canonicalUrl,
            educationalLevel: `${guide.classLabel} CBSE / NCERT (India)`,
            inLanguage: ['en-IN', 'hi-IN'],
            dateModified: lastModifiedDate,
            teaches: guide.subjects.map((s) => s.subject),
            provider: { '@id': `${cleanOrigin}/#organization` },
            offers: {
              '@type': 'Offer',
              price: '0',
              priceCurrency: 'INR',
              category: 'Free Starter Tier',
            },
          },
          {
            '@type': 'FAQPage',
            mainEntity: guide.faqs.map((f) => ({
              '@type': 'Question',
              name: f.question,
              acceptedAnswer: { '@type': 'Answer', text: f.answer },
            })),
          },
        ],
      },
    };
  }

  switch (route.view) {
    case 'home': {
      const description =
        'CONAN AI is an AI-powered educational assistant for CBSE, ICSE & NCERT Classes 6–12 and competitive exam learners in India. Step-by-step Maths & Science help.';
      return {
        title: 'CONAN AI — AI Study Assistant & CBSE Class 6–12 Tutor',
        description,
        keywords:
          'CONAN AI, AI for CBSE students, AI study assistant, AI tutor for students, AI doubt solver, AI homework helper, CBSE Class 10 AI tutor, CBSE Class 9 AI study assistant, NCERT study assistance, board exam preparation AI',
        canonicalUrl: `${cleanOrigin}/`,
        ogImageUrl,
        ogImageAlt: defaultImageAlt,
        robots: publicRobots,
        ogType: 'website',
        bootHeading: 'CONAN AI — AI Study Assistant for Classes 6–12',
        bootSubtitle: 'Ask questions, learn faster, and master CBSE, ICSE & NCERT Classes 6–12 in English, Hindi & Hinglish.',
        schemaJson: {
          '@context': 'https://schema.org',
          '@graph': [
            organizationNode,
            webSiteNode,
            {
              '@type': 'WebPage',
              '@id': `${cleanOrigin}/#webpage`,
              url: `${cleanOrigin}/`,
              name: 'CONAN AI — AI Study Assistant & CBSE Class 6–12 Tutor',
              description,
              isPartOf: { '@id': `${cleanOrigin}/#website` },
              about: { '@id': `${cleanOrigin}/#organization` },
              inLanguage: 'en-IN',
              dateModified: lastModifiedDate,
              speakable: {
                '@type': 'SpeakableSpecification',
                cssSelector: ['h1', '#how-it-works-heading', '[data-geo-summary]'],
              },
            },
            {
              '@type': 'SoftwareApplication',
              '@id': `${cleanOrigin}/#software`,
              name: 'CONAN AI — Educational Study Assistant',
              url: `${cleanOrigin}/`,
              applicationCategory: 'EducationalApplication',
              operatingSystem: 'Web, Android, iOS, Windows, macOS',
              inLanguage: ['en-IN', 'hi-IN'],
              audience: educationalAudienceNode,
              publisher: { '@id': `${cleanOrigin}/#organization` },
              description,
              featureList: [
                'CBSE, ICSE, NCERT & State Board Class 6–12 syllabus alignment',
                'JEE Main, NEET UG, and CUET exam-rigorous numericals and trap alerts',
                'Step-by-step Mathematics, Physics, and Chemistry derivations in LaTeX',
                'Textbook photo, screenshot, and handwritten sum doubt solving',
                'Web Speech API Voice-to-Text dictation in English (India) and Hindi',
                'Downloadable HD Visual Study Notes PNG Studio on Plus & Pro plans',
                'English, Hindi, and Hinglish conceptual explanations',
                'India DPDP Act 2023 compliant private student workspace',
              ],
              offers: publishedOffersNode,
            },
            {
              '@type': 'HowTo',
              name: 'How to solve CBSE & NCERT study doubts with CONAN AI',
              description:
                'A 4-step workflow for Indian Class 6–12 students to clear textbook doubts, check board marking-scheme answers, and revise faster.',
              step: [
                {
                  '@type': 'HowToStep',
                  position: 1,
                  name: 'Select your Class and Board',
                  text: 'Choose your grade (Classes 6–12 or Competitive Exams) and board (CBSE, ICSE, or State Board) so explanation depth matches your prescribed syllabus.',
                },
                {
                  '@type': 'HowToStep',
                  position: 2,
                  name: 'Type, speak by voice, or upload a textbook photo',
                  text: 'Ask your question in English, Hindi, or Hinglish using the keyboard, the Voice-to-Text microphone button, or by uploading or pasting a photo of a textbook or handwritten sum.',
                },
                {
                  '@type': 'HowToStep',
                  position: 3,
                  name: 'Review step-by-step marking-scheme reasoning',
                  text: 'Follow the governing formula, SI unit conversions, LaTeX substitutions, and exam-trap alerts formatted for 1-, 2-, 3-, 4-, and 5-mark questions.',
                },
                {
                  '@type': 'HowToStep',
                  position: 4,
                  name: 'Save or generate Visual Revision Notes',
                  text: 'Keep topic-wise chats saved in your private workspace or export an HD Visual Revision Note PNG on eligible plans for pre-exam revision.',
                },
              ],
            },
            {
              '@type': 'ItemList',
              name: 'CBSE & NCERT Class 6–12 Study Guides',
              itemListElement: CBSE_CLASS_GUIDES.map((g, index) => ({
                '@type': 'ListItem',
                position: index + 1,
                name: g.heroHeading,
                url: `${cleanOrigin}/${g.slug}`,
              })),
            },
            {
              '@type': 'FAQPage',
              mainEntity: HOME_FAQ_ITEMS.map((item) => ({
                '@type': 'Question',
                name: item.question,
                acceptedAnswer: {
                  '@type': 'Answer',
                  text: item.answer,
                },
              })),
            },
          ],
        },
      };
    }

    case 'cbse-ai-tutor': {
      const description =
        'Free CBSE & NCERT AI Study Tutor for Classes 6–12 in India. Browse chapter guides for Class 6–12 Maths, Science, SST, English & solve doubts step by step.';
      const canonicalUrl = `${cleanOrigin}/cbse-ai-tutor`;
      return {
        title: 'CBSE & NCERT AI Study Tutor (Classes 6–12) — CONAN AI',
        description,
        keywords:
          'CBSE AI tutor, free AI for CBSE students, NCERT AI doubt solver, Class 6 to 12 CBSE study guide, Class 10 Class 12 CBSE board exam AI, Hinglish study AI',
        canonicalUrl,
        ogImageUrl,
        ogImageAlt: 'CBSE & NCERT AI Study Tutor (Classes 6–12) — CONAN AI',
        robots: publicRobots,
        ogType: 'website',
        bootHeading: 'CBSE & NCERT AI Study Tutor (Classes 6–12)',
        bootSubtitle: 'Browse NCERT study guides and solve CBSE doubts step by step with CONAN AI.',
        schemaJson: {
          '@context': 'https://schema.org',
          '@graph': [
            organizationNode,
            webSiteNode,
            {
              '@type': 'WebPage',
              '@id': `${canonicalUrl}#webpage`,
              url: canonicalUrl,
              name: 'CBSE & NCERT AI Study Tutor (Classes 6–12) — CONAN AI',
              description,
              isPartOf: { '@id': `${cleanOrigin}/#website` },
              about: { '@id': `${cleanOrigin}/#organization` },
              breadcrumb: { '@id': `${canonicalUrl}#breadcrumb` },
              inLanguage: 'en-IN',
              dateModified: lastModifiedDate,
            },
            {
              '@type': 'BreadcrumbList',
              '@id': `${canonicalUrl}#breadcrumb`,
              itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'Home', item: `${cleanOrigin}/` },
                {
                  '@type': 'ListItem',
                  position: 2,
                  name: 'CBSE & NCERT AI Study Tutor',
                  item: canonicalUrl,
                },
              ],
            },
            {
              '@type': 'ItemList',
              name: 'CBSE Class 6–12 NCERT Study Guides',
              itemListElement: CBSE_CLASS_GUIDES.map((g, index) => ({
                '@type': 'ListItem',
                position: index + 1,
                name: g.heroHeading,
                url: `${cleanOrigin}/${g.slug}`,
              })),
            },
            {
              '@type': 'DefinedTermSet',
              name: 'CBSE & NCERT Exam Standards Supported by CONAN AI',
              hasDefinedTerm: [
                {
                  '@type': 'DefinedTerm',
                  name: 'CBSE NEP 2020 Competency-Based Marking Scheme',
                  description:
                    'Structured board exam evaluation format covering 1-mark MCQs and Assertion-Reason, 2-mark VSA, 3-mark SA, 4-mark Case-Based Study passages, and 5-mark Long Answers.',
                },
                {
                  '@type': 'DefinedTerm',
                  name: 'New Cartesian Sign Convention (NCERT Optics)',
                  description:
                    'Standard NCERT physics sign rule where object distance u is negative, concave mirror/lens focal length f is negative, and convex mirror/lens focal length f is positive.',
                },
              ],
            },
            {
              '@type': 'FAQPage',
              mainEntity: CBSE_AI_TUTOR_FAQS.map((item) => ({
                '@type': 'Question',
                name: item.question,
                acceptedAnswer: { '@type': 'Answer', text: item.answer },
              })),
            },
          ],
        },
      };
    }

    case 'about': {
      const description =
        'Learn about CONAN AI (ConanStudyVerse), our NCERT & CBSE teaching methodology for Classes 6–12, academic integrity standards, and student privacy mission.';
      const canonicalUrl = `${cleanOrigin}/about`;
      return {
        title: 'About Us — CONAN AI Educational Platform',
        description,
        keywords:
          'About CONAN AI, ConanStudyVerse mission, Indian EdTech platform, CBSE ICSE NCERT learning methodology',
        canonicalUrl,
        ogImageUrl,
        ogImageAlt: defaultImageAlt,
        robots: publicRobots,
        ogType: 'website',
        bootHeading: 'About CONAN AI',
        bootSubtitle: 'Our mission, teaching methodology, and student-first commitment in India.',
        schemaJson: {
          '@context': 'https://schema.org',
          '@graph': [
            organizationNode,
            webSiteNode,
            {
              '@type': 'BreadcrumbList',
              '@id': `${canonicalUrl}#breadcrumb`,
              itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'Home', item: `${cleanOrigin}/` },
                { '@type': 'ListItem', position: 2, name: 'About CONAN AI', item: canonicalUrl },
              ],
            },
            {
              '@type': 'AboutPage',
              '@id': `${canonicalUrl}#webpage`,
              name: 'About CONAN AI',
              url: canonicalUrl,
              description,
              dateModified: lastModifiedDate,
              inLanguage: 'en-IN',
              isPartOf: { '@id': `${cleanOrigin}/#website` },
              breadcrumb: { '@id': `${canonicalUrl}#breadcrumb` },
              mainEntity: { '@id': `${cleanOrigin}/#organization` },
            },
          ],
        },
      };
    }

    case 'privacy-policy': {
      const description =
        'Read CONAN AI’s Privacy Policy covering student data protection, India DPDP Act 2023 compliance, child-safe non-personalized ads, and user data rights.';
      const canonicalUrl = `${cleanOrigin}/privacy-policy`;
      return {
        title: 'Privacy Policy — CONAN AI (DPDP Act 2023 Compliant)',
        description,
        keywords:
          'CONAN AI privacy policy, DPDP Act 2023 India, student data privacy, child safe non-personalized advertising, Google AdSense disclosure',
        canonicalUrl,
        ogImageUrl,
        ogImageAlt: defaultImageAlt,
        robots: publicRobots,
        ogType: 'website',
        bootHeading: 'Privacy Policy — CONAN AI',
        bootSubtitle: 'India DPDP Act 2023 and child-safe student privacy disclosures.',
        schemaJson: {
          '@context': 'https://schema.org',
          '@graph': [
            organizationNode,
            webSiteNode,
            {
              '@type': 'BreadcrumbList',
              '@id': `${canonicalUrl}#breadcrumb`,
              itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'Home', item: `${cleanOrigin}/` },
                { '@type': 'ListItem', position: 2, name: 'Privacy Policy', item: canonicalUrl },
              ],
            },
            {
              '@type': 'WebPage',
              '@id': `${canonicalUrl}#webpage`,
              name: 'Privacy Policy — CONAN AI',
              url: canonicalUrl,
              description,
              dateModified: lastModifiedDate,
              inLanguage: 'en-IN',
              isPartOf: { '@id': `${cleanOrigin}/#website` },
              breadcrumb: { '@id': `${canonicalUrl}#breadcrumb` },
            },
          ],
        },
      };
    }

    case 'dpdp-compliance': {
      const description =
        'Explore CONAN AI’s India DPDP Act 2023 compliance: Section 9 children’s safeguards, Data Principal access and deletion rights, and Grievance Officer desk.';
      const canonicalUrl = `${cleanOrigin}/dpdp-compliance`;
      return {
        title: 'India DPDP Act 2023 Compliance & Data Rights — CONAN AI',
        description,
        keywords:
          'DPDP Act 2023 compliance, Digital Personal Data Protection Act India, Section 9 children data protection, Data Principal rights, Grievance Officer',
        canonicalUrl,
        ogImageUrl,
        ogImageAlt: defaultImageAlt,
        robots: publicRobots,
        ogType: 'website',
        bootHeading: 'India DPDP Act, 2023 Compliance Center',
        bootSubtitle: 'Children’s data safeguards and Data Principal rights on CONAN AI.',
        schemaJson: {
          '@context': 'https://schema.org',
          '@graph': [
            organizationNode,
            webSiteNode,
            {
              '@type': 'BreadcrumbList',
              '@id': `${canonicalUrl}#breadcrumb`,
              itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'Home', item: `${cleanOrigin}/` },
                { '@type': 'ListItem', position: 2, name: 'India DPDP Act, 2023 Compliance', item: canonicalUrl },
              ],
            },
            {
              '@type': 'WebPage',
              '@id': `${canonicalUrl}#webpage`,
              name: 'DPDP Act 2023 Compliance Center — CONAN AI',
              url: canonicalUrl,
              description,
              dateModified: lastModifiedDate,
              inLanguage: 'en-IN',
              isPartOf: { '@id': `${cleanOrigin}/#website` },
              breadcrumb: { '@id': `${canonicalUrl}#breadcrumb` },
            },
          ],
        },
      };
    }

    case 'terms': {
      const description =
        'Review CONAN AI Terms of Service: free & UPI study passes, zero auto-debit billing, fair-use quotas, academic integrity rules, and Indian governing law.';
      const canonicalUrl = `${cleanOrigin}/terms`;
      return {
        title: 'Terms of Service & Fair Use — CONAN AI',
        description,
        keywords: 'CONAN AI terms of service, student fair use policy, UPI billing terms India',
        canonicalUrl,
        ogImageUrl,
        ogImageAlt: defaultImageAlt,
        robots: publicRobots,
        ogType: 'website',
        bootHeading: 'Terms of Service — CONAN AI',
        bootSubtitle: 'Fair-use study rules and transparent zero auto-debit UPI terms.',
        schemaJson: {
          '@context': 'https://schema.org',
          '@graph': [
            organizationNode,
            webSiteNode,
            {
              '@type': 'BreadcrumbList',
              '@id': `${canonicalUrl}#breadcrumb`,
              itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'Home', item: `${cleanOrigin}/` },
                { '@type': 'ListItem', position: 2, name: 'Terms of Service', item: canonicalUrl },
              ],
            },
            {
              '@type': 'WebPage',
              '@id': `${canonicalUrl}#webpage`,
              name: 'Terms of Service — CONAN AI',
              url: canonicalUrl,
              description,
              dateModified: lastModifiedDate,
              inLanguage: 'en-IN',
              isPartOf: { '@id': `${cleanOrigin}/#website` },
              breadcrumb: { '@id': `${canonicalUrl}#breadcrumb` },
            },
          ],
        },
      };
    }

    case 'disclaimer': {
      const description =
        'Academic and educational disclaimer for CONAN AI explaining NCERT textbook verification, board non-affiliation notice, and responsible student study usage.';
      const canonicalUrl = `${cleanOrigin}/disclaimer`;
      return {
        title: 'Academic Disclaimer — CONAN AI',
        description,
        keywords: 'CONAN AI disclaimer, academic integrity, NCERT textbook verification',
        canonicalUrl,
        ogImageUrl,
        ogImageAlt: defaultImageAlt,
        robots: publicRobots,
        ogType: 'website',
        bootHeading: 'Academic & Content Disclaimer — CONAN AI',
        bootSubtitle: 'Responsible study guidance alongside prescribed NCERT & board textbooks.',
        schemaJson: {
          '@context': 'https://schema.org',
          '@graph': [
            organizationNode,
            webSiteNode,
            {
              '@type': 'BreadcrumbList',
              '@id': `${canonicalUrl}#breadcrumb`,
              itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'Home', item: `${cleanOrigin}/` },
                { '@type': 'ListItem', position: 2, name: 'Academic & Content Disclaimer', item: canonicalUrl },
              ],
            },
            {
              '@type': 'WebPage',
              '@id': `${canonicalUrl}#webpage`,
              name: 'Academic Disclaimer — CONAN AI',
              url: canonicalUrl,
              description,
              dateModified: lastModifiedDate,
              inLanguage: 'en-IN',
              isPartOf: { '@id': `${cleanOrigin}/#website` },
              breadcrumb: { '@id': `${canonicalUrl}#breadcrumb` },
            },
          ],
        },
      };
    }

    case 'contact': {
      const description =
        'Contact the CONAN AI student support team, academic content review desk, UPI billing helpdesk, or India DPDP Act 2023 Grievance Officer directly.';
      const canonicalUrl = `${cleanOrigin}/contact`;
      return {
        title: 'Contact Us & Grievance Desk — CONAN AI',
        description,
        keywords:
          'Contact CONAN AI, ConanStudyVerse support email, DPDP Grievance Officer India, billing help',
        canonicalUrl,
        ogImageUrl,
        ogImageAlt: defaultImageAlt,
        robots: publicRobots,
        ogType: 'website',
        bootHeading: 'Contact CONAN AI & Grievance Desk',
        bootSubtitle: 'Student support, UPI billing verification, and India DPDP Grievance Officer.',
        schemaJson: {
          '@context': 'https://schema.org',
          '@graph': [
            organizationNode,
            webSiteNode,
            {
              '@type': 'BreadcrumbList',
              '@id': `${canonicalUrl}#breadcrumb`,
              itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'Home', item: `${cleanOrigin}/` },
                { '@type': 'ListItem', position: 2, name: 'Contact Us', item: canonicalUrl },
              ],
            },
            {
              '@type': 'ContactPage',
              '@id': `${canonicalUrl}#webpage`,
              name: 'Contact CONAN AI',
              url: canonicalUrl,
              description,
              dateModified: lastModifiedDate,
              inLanguage: 'en-IN',
              isPartOf: { '@id': `${cleanOrigin}/#website` },
              breadcrumb: { '@id': `${canonicalUrl}#breadcrumb` },
              mainEntity: { '@id': `${cleanOrigin}/#organization` },
            },
          ],
        },
      };
    }

    case 'auth':
      return {
        title: 'Sign In — CONAN AI Study Workspace',
        description:
          'Sign in to your CONAN AI student account to access saved study chats, CBSE & NCERT aligned explanations, and class preferences.',
        keywords: 'CONAN AI sign in, student login',
        canonicalUrl: `${cleanOrigin}/auth`,
        ogImageUrl,
        ogImageAlt: defaultImageAlt,
        robots: 'noindex, nofollow',
        ogType: 'website',
        bootHeading: 'Sign In to CONAN AI',
        bootSubtitle: 'Access your private CBSE & NCERT study workspace.',
        schemaJson: {
          '@context': 'https://schema.org',
          '@type': 'WebPage',
          name: 'Sign In — CONAN AI',
          url: `${cleanOrigin}/auth`,
        },
      };

    case 'chat':
      return {
        title: 'Study Chat Workspace — CONAN AI',
        description:
          'Interactive CONAN AI private study workspace for CBSE, ICSE & NCERT Classes 6–12 Maths, Science, Humanities, Voice-to-Text & Coding.',
        keywords: 'CONAN AI study workspace',
        canonicalUrl: `${cleanOrigin}/chat`,
        ogImageUrl,
        ogImageAlt: defaultImageAlt,
        robots: 'noindex, nofollow',
        ogType: 'website',
        bootHeading: 'CONAN AI Study Workspace',
        bootSubtitle: 'Opening your saved study conversations...',
        schemaJson: {
          '@context': 'https://schema.org',
          '@type': 'WebApplication',
          name: 'CONAN AI Study Workspace',
          url: `${cleanOrigin}/chat`,
        },
      };

    case 'learn':
      return {
        title: 'CONAN LEARN — Interactive AI Teacher, Visual Board & PDF Tutor',
        description:
          'Upload any textbook PDF or image, circle any diagram or equation, and press Teach Me. CONAN LEARN explains with voice, interactive graphs, diagrams, and step-by-step clarity.',
        keywords:
          'CONAN LEARN, interactive AI teacher, PDF AI tutor, visual whiteboard AI, CBSE NCERT visual tutor, AI voice teacher India',
        canonicalUrl: `${cleanOrigin}/learn`,
        ogImageUrl,
        ogImageAlt: 'CONAN LEARN — Interactive AI Teacher & Visual Teaching Board',
        robots: publicRobots,
        ogType: 'website',
        bootHeading: 'CONAN LEARN — Your Personal AI Teacher',
        bootSubtitle: 'Upload a PDF or photo, select any portion, and press Teach Me.',
        schemaJson: {
          '@context': 'https://schema.org',
          '@type': 'WebApplication',
          name: 'CONAN LEARN — Interactive AI Teacher',
          applicationCategory: 'EducationalApplication',
          operatingSystem: 'Web, Android, iOS, Windows, macOS',
          url: `${cleanOrigin}/learn`,
          isAccessibleForFree: true,
        },
      };

    case 'not-found':
      return {
        title: 'Page Not Found — CONAN AI',
        description: 'The requested page could not be found on CONAN AI.',
        keywords: 'CONAN AI 404',
        canonicalUrl: `${cleanOrigin}/`,
        ogImageUrl,
        ogImageAlt: defaultImageAlt,
        robots: 'noindex, follow',
        ogType: 'website',
        bootHeading: 'Page Not Found — CONAN AI',
        bootSubtitle: 'Return to CONAN AI to explore CBSE & NCERT Class 6–12 study guides.',
        schemaJson: {
          '@context': 'https://schema.org',
          '@type': 'WebPage',
          name: 'Page Not Found — CONAN AI',
          url: `${cleanOrigin}/`,
        },
      };
  }
}

export function applySeoToDocument(route: RouteState, origin?: string): void {
  if (typeof document === 'undefined') return;
  const resolvedOrigin = resolveSiteOrigin(
    origin || (typeof window !== 'undefined' ? window.location.origin : PRODUCTION_SITE_ORIGIN),
  );
  const seo = getSeoMetadata(route, resolvedOrigin);

  document.title = seo.title;

  const setMeta = (selector: string, attrName: 'name' | 'property', key: string, content: string) => {
    let el = document.head.querySelector<HTMLMetaElement>(selector);
    if (!el) {
      el = document.createElement('meta');
      el.setAttribute(attrName, key);
      document.head.appendChild(el);
    }
    el.setAttribute('content', content);
  };

  setMeta('meta[name="description"]', 'name', 'description', seo.description);
  setMeta('meta[name="keywords"]', 'name', 'keywords', seo.keywords);
  setMeta('meta[name="robots"]', 'name', 'robots', seo.robots);
  setMeta('meta[property="og:site_name"]', 'property', 'og:site_name', 'CONAN AI');
  setMeta('meta[property="og:locale"]', 'property', 'og:locale', 'en_IN');
  setMeta('meta[property="og:type"]', 'property', 'og:type', seo.ogType);
  setMeta('meta[property="og:title"]', 'property', 'og:title', seo.title);
  setMeta('meta[property="og:description"]', 'property', 'og:description', seo.description);
  setMeta('meta[property="og:url"]', 'property', 'og:url', seo.canonicalUrl);
  setMeta('meta[property="og:image"]', 'property', 'og:image', seo.ogImageUrl);
  setMeta('meta[property="og:image:alt"]', 'property', 'og:image:alt', seo.ogImageAlt);
  setMeta('meta[name="twitter:title"]', 'name', 'twitter:title', seo.title);
  setMeta('meta[name="twitter:description"]', 'name', 'twitter:description', seo.description);
  setMeta('meta[name="twitter:image"]', 'name', 'twitter:image', seo.ogImageUrl);
  setMeta('meta[name="twitter:image:alt"]', 'name', 'twitter:image:alt', seo.ogImageAlt);

  let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!canonical) {
    canonical = document.createElement('link');
    canonical.setAttribute('rel', 'canonical');
    document.head.appendChild(canonical);
  }
  canonical.setAttribute('href', seo.canonicalUrl);

  const setHreflang = (lang: string, href: string) => {
    let link = document.head.querySelector<HTMLLinkElement>(
      `link[rel="alternate"][hreflang="${lang}"]`,
    );
    if (!link) {
      link = document.createElement('link');
      link.setAttribute('rel', 'alternate');
      link.setAttribute('hreflang', lang);
      document.head.appendChild(link);
    }
    link.setAttribute('href', href);
  };
  setHreflang('en-IN', seo.canonicalUrl);
  setHreflang('x-default', seo.canonicalUrl);

  let jsonLd = document.head.querySelector<HTMLScriptElement>('script#conan-jsonld');
  if (!jsonLd) {
    jsonLd = document.createElement('script');
    jsonLd.id = 'conan-jsonld';
    jsonLd.type = 'application/ld+json';
    document.head.appendChild(jsonLd);
  }
  jsonLd.textContent = JSON.stringify(seo.schemaJson);
}

export function generateSitemapXml(origin = PRODUCTION_SITE_ORIGIN): string {
  const cleanOrigin = resolveSiteOrigin(origin);
  const lastmod = '2026-12-03';
  const priorityByView: Record<PublicPageView, { priority: string; freq: string }> = {
    home: { priority: '1.0', freq: 'weekly' },
    'cbse-class-10-ai': { priority: '0.96', freq: 'weekly' },
    'ncert-study-assistant': { priority: '0.95', freq: 'weekly' },
    'board-exam-preparation': { priority: '0.95', freq: 'weekly' },
    'ai-study-assistant': { priority: '0.95', freq: 'weekly' },
    'ai-for-students': { priority: '0.95', freq: 'weekly' },
    'ai-pdf-solver': { priority: '0.95', freq: 'weekly' },
    'cbse-answer-evaluator': { priority: '0.95', freq: 'weekly' },
    'ai-chat': { priority: '0.93', freq: 'weekly' },
    'free-ai-chatbot': { priority: '0.93', freq: 'weekly' },
    'ai-homework-helper': { priority: '0.93', freq: 'weekly' },
    'cbse-ai-tutor': { priority: '0.95', freq: 'weekly' },
    'class-10-cbse': { priority: '0.92', freq: 'weekly' },
    'class-12-cbse': { priority: '0.92', freq: 'weekly' },
    'class-9-cbse': { priority: '0.90', freq: 'weekly' },
    'class-11-cbse': { priority: '0.88', freq: 'monthly' },
    'class-8-cbse': { priority: '0.85', freq: 'monthly' },
    'class-7-cbse': { priority: '0.85', freq: 'monthly' },
    'class-6-cbse': { priority: '0.85', freq: 'monthly' },
    about: { priority: '0.8', freq: 'monthly' },
    contact: { priority: '0.8', freq: 'monthly' },
    'privacy-policy': { priority: '0.7', freq: 'monthly' },
    'dpdp-compliance': { priority: '0.7', freq: 'monthly' },
    terms: { priority: '0.6', freq: 'monthly' },
    disclaimer: { priority: '0.6', freq: 'monthly' },
  };

  const urls = getAllIndexableRoutes().map((r) => {
    const view = r.view as PublicPageView;
    const meta = priorityByView[view];
    const loc = `${cleanOrigin}${routeToPath(r)}`;
    return `  <url>\n    <loc>${loc}</loc>\n    <lastmod>${lastmod}</lastmod>\n    <changefreq>${meta.freq}</changefreq>\n    <priority>${meta.priority}</priority>\n  </url>`;
  });

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    '</urlset>',
    '',
  ].join('\n');
}

function escapeHtmlAttr(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeHtmlText(val: string): string {
  return val.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function buildRouteNoscriptHtml(route: RouteState, seo: SeoMetadata): string {
  const seoLandingLinks = SEO_LANDING_PAGES.map(
    (p) => `<li><a href="/${p.slug}" style="color:#a5b4fc;">${escapeHtmlText(p.navLabel)} — ${escapeHtmlText(p.heroHeading)}</a></li>`,
  ).join('');
  const classLinks = CBSE_CLASS_GUIDES.map(
    (g) => `<li><a href="/${g.slug}" style="color:#a5b4fc;">${escapeHtmlText(g.heroHeading)}</a></li>`,
  ).join('');

  let bodySection = `<p>${escapeHtmlText(seo.description)}</p>`;

  if (isSeoLandingSlug(route.view)) {
    const page = SEO_LANDING_PAGE_MAP[route.view];
    const useCasesHtml = page.useCases
      .map(
        (u) =>
          `<li><strong>${escapeHtmlText(u.title)}:</strong> ${escapeHtmlText(u.detail)}</li>`,
      )
      .join('');
    const examplesHtml = page.examples
      .map(
        (ex) =>
          `<section><h3>${escapeHtmlText(ex.label)}</h3><p><em>"${escapeHtmlText(ex.studentPrompt)}"</em></p><p>${escapeHtmlText(ex.howConanHelps)}</p></section>`,
      )
      .join('');
    const faqsHtml = page.faqs
      .map(
        (f) =>
          `<details open><summary><strong>${escapeHtmlText(f.question)}</strong></summary><p>${escapeHtmlText(f.answer)}</p></details>`,
      )
      .join('');
    bodySection = `${page.introParagraphs.map((p) => `<p>${escapeHtmlText(p)}</p>`).join('')}<h2>${escapeHtmlText(page.useCasesHeading)}</h2><ul>${useCasesHtml}</ul><h2>${escapeHtmlText(page.examplesHeading)}</h2>${examplesHtml}<h2>Frequently Asked Questions</h2>${faqsHtml}`;
  } else if (isCbseClassSlug(route.view)) {
    const guide = CBSE_CLASS_GUIDE_MAP[route.view];
    const subjectsHtml = guide.subjects
      .map(
        (sub) =>
          `<section><h2>${escapeHtmlText(sub.subject)}</h2><ul>${sub.chapters
            .map((c) => `<li>${escapeHtmlText(c)}</li>`)
            .join('')}</ul><p>${escapeHtmlText(sub.studyFocus)}</p></section>`,
      )
      .join('');
    const faqsHtml = guide.faqs
      .map(
        (f) =>
          `<details open><summary><strong>${escapeHtmlText(f.question)}</strong></summary><p>${escapeHtmlText(f.answer)}</p></details>`,
      )
      .join('');
    bodySection = `${guide.overviewParagraphs.map((p) => `<p>${escapeHtmlText(p)}</p>`).join('')}${subjectsHtml}<h2>FAQs</h2>${faqsHtml}`;
  } else if (route.view === 'cbse-ai-tutor') {
    const faqsHtml = CBSE_AI_TUTOR_FAQS.map(
      (f) =>
        `<details open><summary><strong>${escapeHtmlText(f.question)}</strong></summary><p>${escapeHtmlText(f.answer)}</p></details>`,
    ).join('');
    bodySection = `<p>${escapeHtmlText(seo.description)}</p><h2>CBSE &amp; NCERT Class 6–12 Study Guides</h2><ul>${classLinks}</ul><h2>Frequently Asked Questions</h2>${faqsHtml}`;
  } else if (route.view === 'home') {
    const faqsHtml = HOME_FAQ_ITEMS.map(
      (f) =>
        `<details open><summary><strong>${escapeHtmlText(f.question)}</strong></summary><p>${escapeHtmlText(f.answer)}</p></details>`,
    ).join('');
    const geoSpecHtml = `<section><h2>CONAN AI — Platform Specifications &amp; Academic Coverage</h2><dl><dt><strong>Platform</strong></dt><dd>CONAN AI (ConanStudyVerse) — https://conanstudy.co.in</dd><dt><strong>Target Learners</strong></dt><dd>Classes 6–12 across CBSE, ICSE/ISC, NCERT, and Indian State Boards, plus JEE Main, NEET UG, and CUET foundation</dd><dt><strong>Input Modes</strong></dt><dd>Text chat (English, Hindi, Hinglish), Web Speech Voice-to-Text (EN-IN &amp; Hindi), and textbook/handwritten photo doubt upload</dd><dt><strong>Study Tools</strong></dt><dd>Step-by-step LaTeX numericals, CBSE marking-scheme answers (1M–5M), exam-trap alerts, and HD Visual Study Notes PNG Studio</dd><dt><strong>Pricing (INR via Direct UPI)</strong></dt><dd>Free Starter (₹0), Conan Plus (₹49 / 28 Days), Conan Plus 3-Month Pack (₹149 / 90 Days), Conan Pro Annual (₹599 / 365 Days) — zero auto-debit</dd><dt><strong>Privacy Standard</strong></dt><dd>India DPDP Act, 2023 aligned with Section 9 children’s safeguards and private owner-only study chats</dd></dl></section>`;
    bodySection = `<p>${escapeHtmlText(seo.description)}</p>${geoSpecHtml}<h2>AI Assistant &amp; Study Capabilities</h2><ul>${seoLandingLinks}</ul><h2>CBSE &amp; NCERT Study Guides (Classes 6–12)</h2><ul><li><a href="/cbse-ai-tutor" style="color:#a5b4fc;">CBSE &amp; NCERT AI Study Tutor Hub</a></li>${classLinks}</ul><h2>Frequently Asked Questions</h2>${faqsHtml}`;
  }

  return `<noscript>
      <main style="max-width:780px;margin:40px auto;padding:0 20px;font-family:sans-serif;line-height:1.7;color:#f5f7ff;background:#03050c;">
        <h1>${escapeHtmlText(seo.bootHeading)}</h1>
        ${bodySection}
        <nav aria-label="CONAN AI site directory">
          <h2>Explore CONAN AI</h2>
          <ul>
            <li><a href="/" style="color:#a5b4fc;">Home</a></li>
            ${seoLandingLinks}
            <li><a href="/cbse-ai-tutor" style="color:#a5b4fc;">CBSE &amp; NCERT AI Study Tutor</a></li>
            ${classLinks}
            <li><a href="/about" style="color:#a5b4fc;">About Us</a></li>
            <li><a href="/privacy-policy" style="color:#a5b4fc;">Privacy Policy</a></li>
            <li><a href="/dpdp-compliance" style="color:#a5b4fc;">India DPDP Act 2023 Compliance</a></li>
            <li><a href="/terms" style="color:#a5b4fc;">Terms of Service</a></li>
            <li><a href="/disclaimer" style="color:#a5b4fc;">Academic Disclaimer</a></li>
            <li><a href="/contact" style="color:#a5b4fc;">Contact Us &amp; Grievance Officer</a></li>
          </ul>
        </nav>
      </main>
    </noscript>`;
}

export function injectSeoIntoHtml(
  baseHtml: string,
  route: RouteState,
  origin = PRODUCTION_SITE_ORIGIN,
  rawAdsenseClientId?: string | null,
): string {
  const seo = getSeoMetadata(route, origin);
  const safeTitle = escapeHtmlAttr(seo.title);
  const safeDesc = escapeHtmlAttr(seo.description);
  const safeKeywords = escapeHtmlAttr(seo.keywords);
  const safeCanonical = escapeHtmlAttr(seo.canonicalUrl);
  const safeOgImage = escapeHtmlAttr(seo.ogImageUrl);
  const safeOgImageAlt = escapeHtmlAttr(seo.ogImageAlt);
  const safeRobots = escapeHtmlAttr(seo.robots);
  const adsenseClientId = normalizeAdsenseClientId(rawAdsenseClientId);
  const safeJsonLdPayload = JSON.stringify(seo.schemaJson).replace(/</g, '\\u003c');
  const jsonLdScript = `<script id="conan-jsonld" type="application/ld+json">${safeJsonLdPayload}</script>`;

  let html = baseHtml;
  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`);
  html = html.replace(
    /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="description" content="${safeDesc}" />`,
  );
  html = html.replace(
    /<meta\s+name="keywords"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="keywords" content="${safeKeywords}" />`,
  );
  html = html.replace(
    /<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="robots" content="${safeRobots}" />`,
  );
  html = html.replace(
    /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
    `<link rel="canonical" href="${safeCanonical}" />`,
  );
  html = html.replace(
    /<link\s+rel="alternate"\s+hreflang="en-IN"\s+href="[^"]*"\s*\/?>/i,
    `<link rel="alternate" hreflang="en-IN" href="${safeCanonical}" />`,
  );
  html = html.replace(
    /<link\s+rel="alternate"\s+hreflang="x-default"\s+href="[^"]*"\s*\/?>/i,
    `<link rel="alternate" hreflang="x-default" href="${safeCanonical}" />`,
  );
  html = html.replace(
    /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:title" content="${safeTitle}" />`,
  );
  html = html.replace(
    /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:description" content="${safeDesc}" />`,
  );
  html = html.replace(
    /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:url" content="${safeCanonical}" />`,
  );
  html = html.replace(
    /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:image" content="${safeOgImage}" />`,
  );
  html = html.replace(
    /<meta\s+property="og:image:alt"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:image:alt" content="${safeOgImageAlt}" />`,
  );
  html = html.replace(
    /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:title" content="${safeTitle}" />`,
  );
  html = html.replace(
    /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:description" content="${safeDesc}" />`,
  );
  html = html.replace(
    /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:image" content="${safeOgImage}" />`,
  );
  html = html.replace(
    /<meta\s+name="twitter:image:alt"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:image:alt" content="${safeOgImageAlt}" />`,
  );
  if (/<script\s+id="conan-jsonld"[\s\S]*?<\/script>/i.test(html)) {
    html = html.replace(/<script\s+id="conan-jsonld"[\s\S]*?<\/script>/i, jsonLdScript);
  }
  if (adsenseClientId && /<meta\s+name="google-adsense-account"[^>]*>/i.test(html)) {
    html = html.replace(
      /<meta\s+name="google-adsense-account"[^>]*>/i,
      `<meta name="google-adsense-account" content="${escapeHtmlAttr(adsenseClientId)}" />`,
    );
  }
  // Ensure pre-rendered first-byte HTML reflects the route's real H1 & description for crawlers
  html = html.replace(
    /<h1\s+id="conan-boot-title">[\s\S]*?<\/h1>/i,
    `<h1 id="conan-boot-title">${escapeHtmlText(seo.bootHeading)}</h1>`,
  );
  html = html.replace(
    /<p\s+id="conan-boot-sub">[\s\S]*?<\/p>/i,
    `<p id="conan-boot-sub">${escapeHtmlText(seo.bootSubtitle)}</p>`,
  );
  if (/<noscript>[\s\S]*?<\/noscript>/i.test(html)) {
    html = html.replace(/<noscript>[\s\S]*?<\/noscript>/i, buildRouteNoscriptHtml(route, seo));
  }
  return html;
}
