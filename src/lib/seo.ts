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
    question: 'Which school boards and classes does CONAN AI support?',
    answer:
      'CONAN AI supports students in Classes 6 through 12 across CBSE, ICSE, and Indian State Boards, as well as foundation learners preparing for competitive exams in Mathematics, Physics, Chemistry, Biology, History, Geography, Economics, English, and Computer Science.',
  },
  {
    question: 'Can students ask CBSE & NCERT doubts in Hindi or Hinglish?',
    answer:
      'Yes. Students can ask questions naturally in English, Hindi, or Hinglish. Explanations automatically adapt to the selected class level and board syllabus with step-by-step mathematical equations and exam-oriented key points.',
  },
  {
    question: 'How does CONAN AI protect student privacy under India’s DPDP Act, 2023?',
    answer:
      'We follow data minimization, private owner-only storage for study conversations, explicit consent controls, and strict child-safety rules under Section 9 of the Digital Personal Data Protection Act, 2023. We do not sell student personal data or run behavioral profiling on minors.',
  },
  {
    question: 'Are study notes, formulas, and explanations verified against textbooks?',
    answer:
      'CONAN AI is built around NCERT and Indian board learning outcomes to clarify concepts and solve numericals step by step. Students are always advised to cross-check critical formulas, definitions, and official board circulars with their prescribed textbooks and teachers.',
  },
  {
    question: 'How do I request data deletion or contact the Grievance Officer?',
    answer:
      'Signed-in learners can clear chat history anytime inside Account Settings or submit a formal Data Principal request through our DPDP Compliance Center or by emailing support@conanstudy.co.in.',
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
    'User-agent: Mediapartners-Google',
    'Allow: /',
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
  return [...getAllIndexableRoutes(), { view: 'auth' }, { view: 'chat' }];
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
  if (
    normalized === '/cbse-ai-tutor' ||
    normalized === '/cbse-ai-tutor.html' ||
    normalized === '/cbse' ||
    normalized === '/ncert'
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
  return { view: 'not-found', path: pathname };
}

export function getSeoMetadata(
  route: RouteState,
  origin = PRODUCTION_SITE_ORIGIN,
): SeoMetadata {
  const cleanOrigin = resolveSiteOrigin(origin);
  const ogImageUrl = `${cleanOrigin}${OG_IMAGE_PATH}`;
  const defaultImageAlt = 'CONAN AI — Indian Educational Platform for CBSE, ICSE & Class 6–12';

  const organizationNode = {
    '@type': 'EducationalOrganization',
    '@id': `${cleanOrigin}/#organization`,
    name: 'CONAN AI (ConanStudyVerse)',
    alternateName: ['ConanStudyVerse', 'CONAN AI Study Tutor'],
    url: `${cleanOrigin}/`,
    logo: `${cleanOrigin}/assets/aistudio/Glossy_Neon_C-A_Monogram_on_Black_17aade77.png`,
    email: 'support@conanstudy.co.in',
    areaServed: {
      '@type': 'Country',
      name: 'India',
    },
    description:
      'An AI-powered Indian educational platform for Classes 6 to 12 across CBSE, ICSE, NCERT, and State Boards.',
  };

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
      robots: 'index, follow, max-snippet:-1, max-image-preview:large',
      ogType: 'website',
      bootHeading: page.heroHeading,
      bootSubtitle: page.heroSubtitle,
      schemaJson: {
        '@context': 'https://schema.org',
        '@graph': [
          organizationNode,
          {
            '@type': 'BreadcrumbList',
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
            name: `CONAN AI — ${page.navLabel}`,
            url: canonicalUrl,
            applicationCategory: 'EducationalApplication',
            operatingSystem: 'Web, Android, iOS, Windows, macOS',
            inLanguage: ['en-IN', 'hi-IN'],
            description: page.seoDescription,
            offers: {
              '@type': 'Offer',
              price: '0',
              priceCurrency: 'INR',
              category: 'Free Starter Tier',
            },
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
      robots: 'index, follow, max-snippet:-1, max-image-preview:large',
      ogType: 'website',
      bootHeading: guide.heroHeading,
      bootSubtitle: guide.heroSubtitle,
      schemaJson: {
        '@context': 'https://schema.org',
        '@graph': [
          organizationNode,
          {
            '@type': 'BreadcrumbList',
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
        'Explore CONAN AI, your intelligent AI assistant and free online study chatbot for asking questions, learning concepts, and solving CBSE, ICSE & NCERT Class 6–12 doubts.';
      return {
        title: 'CONAN AI — Your Intelligent AI Assistant & Study Chatbot',
        description,
        keywords:
          'CONAN AI, free AI chatbot, AI chat online, AI study assistant, AI homework helper, AI for students, CBSE AI tutor, NCERT Class 6 to 12 study helper, Hinglish AI assistant',
        canonicalUrl: `${cleanOrigin}/`,
        ogImageUrl,
        ogImageAlt: defaultImageAlt,
        robots: 'index, follow, max-snippet:-1, max-image-preview:large',
        ogType: 'website',
        bootHeading: 'CONAN AI — Your Intelligent AI Assistant & Study Companion',
        bootSubtitle: 'Ask questions, learn faster, and master CBSE, ICSE & NCERT Classes 6–12 in English, Hindi & Hinglish.',
        schemaJson: {
          '@context': 'https://schema.org',
          '@graph': [
            organizationNode,
            {
              '@type': 'WebSite',
              '@id': `${cleanOrigin}/#website`,
              name: 'CONAN AI',
              alternateName: 'ConanStudyVerse',
              url: `${cleanOrigin}/`,
              description,
              publisher: { '@id': `${cleanOrigin}/#organization` },
              inLanguage: ['en-IN', 'hi-IN'],
            },
            {
              '@type': 'SoftwareApplication',
              name: 'CONAN AI — CBSE & NCERT Study Tutor',
              url: `${cleanOrigin}/`,
              applicationCategory: 'EducationalApplication',
              operatingSystem: 'Web, Android, iOS, Windows, macOS',
              inLanguage: ['en-IN', 'hi-IN'],
              description,
              featureList: [
                'CBSE, ICSE & NCERT Class 6–12 syllabus alignment',
                'Step-by-step Mathematics and Physics numericals in LaTeX',
                'English, Hindi, and Hinglish conceptual explanations',
                'India DPDP Act 2023 compliant private student workspace',
              ],
              offers: {
                '@type': 'Offer',
                price: '0',
                priceCurrency: 'INR',
              },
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
      return {
        title: 'CBSE & NCERT AI Study Tutor (Classes 6–12) — CONAN AI',
        description,
        keywords:
          'CBSE AI tutor, free AI for CBSE students, NCERT AI doubt solver, Class 6 to 12 CBSE study guide, Class 10 Class 12 CBSE board exam AI, Hinglish study AI',
        canonicalUrl: `${cleanOrigin}/cbse-ai-tutor`,
        ogImageUrl,
        ogImageAlt: 'CBSE & NCERT AI Study Tutor (Classes 6–12) — CONAN AI',
        robots: 'index, follow, max-snippet:-1, max-image-preview:large',
        ogType: 'website',
        bootHeading: 'CBSE & NCERT AI Study Tutor (Classes 6–12)',
        bootSubtitle: 'Browse NCERT study guides and solve CBSE doubts step by step with CONAN AI.',
        schemaJson: {
          '@context': 'https://schema.org',
          '@graph': [
            organizationNode,
            {
              '@type': 'BreadcrumbList',
              itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'Home', item: `${cleanOrigin}/` },
                {
                  '@type': 'ListItem',
                  position: 2,
                  name: 'CBSE & NCERT AI Study Tutor',
                  item: `${cleanOrigin}/cbse-ai-tutor`,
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
        'Learn about CONAN AI (ConanStudyVerse), our NCERT & CBSE teaching methodology for Classes 6–12, academic integrity standards, and student privacy mission in India.';
      return {
        title: 'About Us — CONAN AI Educational Platform',
        description,
        keywords:
          'About CONAN AI, ConanStudyVerse mission, Indian EdTech platform, CBSE ICSE NCERT learning methodology',
        canonicalUrl: `${cleanOrigin}/about`,
        ogImageUrl,
        ogImageAlt: defaultImageAlt,
        robots: 'index, follow',
        ogType: 'website',
        bootHeading: 'About CONAN AI',
        bootSubtitle: 'Our mission, teaching methodology, and student-first commitment in India.',
        schemaJson: {
          '@context': 'https://schema.org',
          '@type': 'AboutPage',
          name: 'About CONAN AI',
          url: `${cleanOrigin}/about`,
          description,
          mainEntity: organizationNode,
        },
      };
    }

    case 'privacy-policy': {
      const description =
        'Read the CONAN AI Privacy Policy covering student data protection, India DPDP Act 2023 compliance, child-safe non-personalized Google AdSense disclosures, and user rights.';
      return {
        title: 'Privacy Policy — CONAN AI (DPDP Act 2023 Compliant)',
        description,
        keywords:
          'CONAN AI privacy policy, DPDP Act 2023 India, student data privacy, child safe non-personalized advertising, Google AdSense disclosure',
        canonicalUrl: `${cleanOrigin}/privacy-policy`,
        ogImageUrl,
        ogImageAlt: defaultImageAlt,
        robots: 'index, follow',
        ogType: 'website',
        bootHeading: 'Privacy Policy — CONAN AI',
        bootSubtitle: 'India DPDP Act 2023 and child-safe student privacy disclosures.',
        schemaJson: {
          '@context': 'https://schema.org',
          '@type': 'WebPage',
          name: 'Privacy Policy — CONAN AI',
          url: `${cleanOrigin}/privacy-policy`,
          description,
          isPartOf: { '@id': `${cleanOrigin}/#website` },
        },
      };
    }

    case 'dpdp-compliance': {
      const description =
        'Explore CONAN AI’s compliance with India’s Digital Personal Data Protection (DPDP) Act, 2023, Section 9 children’s safeguards, Grievance Officer, and data rights form.';
      return {
        title: 'India DPDP Act 2023 Compliance & Data Rights — CONAN AI',
        description,
        keywords:
          'DPDP Act 2023 compliance, Digital Personal Data Protection Act India, Section 9 children data protection, Data Principal rights, Grievance Officer',
        canonicalUrl: `${cleanOrigin}/dpdp-compliance`,
        ogImageUrl,
        ogImageAlt: defaultImageAlt,
        robots: 'index, follow',
        ogType: 'website',
        bootHeading: 'India DPDP Act, 2023 Compliance Center',
        bootSubtitle: 'Children’s data safeguards and Data Principal rights on CONAN AI.',
        schemaJson: {
          '@context': 'https://schema.org',
          '@type': 'WebPage',
          name: 'DPDP Act 2023 Compliance Center — CONAN AI',
          url: `${cleanOrigin}/dpdp-compliance`,
          description,
          isPartOf: { '@id': `${cleanOrigin}/#website` },
        },
      };
    }

    case 'terms': {
      const description =
        'Review CONAN AI Terms of Service covering fair-use study plans, transparent UPI billing, acceptable academic conduct, intellectual property, and Indian governing law.';
      return {
        title: 'Terms of Service — CONAN AI',
        description,
        keywords: 'CONAN AI terms of service, student fair use policy, UPI billing terms India',
        canonicalUrl: `${cleanOrigin}/terms`,
        ogImageUrl,
        ogImageAlt: defaultImageAlt,
        robots: 'index, follow',
        ogType: 'website',
        bootHeading: 'Terms of Service — CONAN AI',
        bootSubtitle: 'Fair-use study rules and transparent zero auto-debit UPI terms.',
        schemaJson: {
          '@context': 'https://schema.org',
          '@type': 'WebPage',
          name: 'Terms of Service — CONAN AI',
          url: `${cleanOrigin}/terms`,
          description,
        },
      };
    }

    case 'disclaimer': {
      const description =
        'Academic and educational disclaimer for CONAN AI explaining NCERT textbook verification, board non-affiliation notice, and responsible student study usage.';
      return {
        title: 'Academic Disclaimer — CONAN AI',
        description,
        keywords: 'CONAN AI disclaimer, academic integrity, NCERT textbook verification',
        canonicalUrl: `${cleanOrigin}/disclaimer`,
        ogImageUrl,
        ogImageAlt: defaultImageAlt,
        robots: 'index, follow',
        ogType: 'website',
        bootHeading: 'Academic & Content Disclaimer — CONAN AI',
        bootSubtitle: 'Responsible study guidance alongside prescribed NCERT & board textbooks.',
        schemaJson: {
          '@context': 'https://schema.org',
          '@type': 'WebPage',
          name: 'Academic Disclaimer — CONAN AI',
          url: `${cleanOrigin}/disclaimer`,
          description,
        },
      };
    }

    case 'contact': {
      const description =
        'Contact the CONAN AI student support team, academic content review desk, UPI billing helpdesk, or India DPDP Act 2023 Grievance Officer directly.';
      return {
        title: 'Contact Us & Grievance Desk — CONAN AI',
        description,
        keywords:
          'Contact CONAN AI, ConanStudyVerse support email, DPDP Grievance Officer India, billing help',
        canonicalUrl: `${cleanOrigin}/contact`,
        ogImageUrl,
        ogImageAlt: defaultImageAlt,
        robots: 'index, follow',
        ogType: 'website',
        bootHeading: 'Contact CONAN AI & Grievance Desk',
        bootSubtitle: 'Student support, UPI billing verification, and India DPDP Grievance Officer.',
        schemaJson: {
          '@context': 'https://schema.org',
          '@type': 'ContactPage',
          name: 'Contact CONAN AI',
          url: `${cleanOrigin}/contact`,
          description,
          mainEntity: organizationNode,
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
        robots: 'noindex, follow',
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
          'Interactive CONAN AI study workspace for step-by-step Mathematics, Science, Humanities, and Coding help.',
        keywords: 'CONAN AI study workspace',
        canonicalUrl: `${cleanOrigin}/chat`,
        ogImageUrl,
        ogImageAlt: defaultImageAlt,
        robots: 'noindex, follow',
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
  const lastmod = '2026-11-28';
  const priorityByView: Record<PublicPageView, { priority: string; freq: string }> = {
    home: { priority: '1.0', freq: 'weekly' },
    'ai-chat': { priority: '0.95', freq: 'weekly' },
    'ai-for-students': { priority: '0.95', freq: 'weekly' },
    'ai-study-assistant': { priority: '0.95', freq: 'weekly' },
    'free-ai-chatbot': { priority: '0.95', freq: 'weekly' },
    'ai-homework-helper': { priority: '0.95', freq: 'weekly' },
    'cbse-ai-tutor': { priority: '0.95', freq: 'weekly' },
    'class-10-cbse': { priority: '0.92', freq: 'weekly' },
    'class-12-cbse': { priority: '0.92', freq: 'weekly' },
    'class-9-cbse': { priority: '0.88', freq: 'monthly' },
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
    bodySection = `<p>${escapeHtmlText(seo.description)}</p><h2>AI Assistant &amp; Study Capabilities</h2><ul>${seoLandingLinks}</ul><h2>CBSE &amp; NCERT Study Guides (Classes 6–12)</h2><ul><li><a href="/cbse-ai-tutor" style="color:#a5b4fc;">CBSE &amp; NCERT AI Study Tutor Hub</a></li>${classLinks}</ul><h2>Frequently Asked Questions</h2>${faqsHtml}`;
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
