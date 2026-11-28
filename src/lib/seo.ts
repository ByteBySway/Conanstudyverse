export const PRODUCTION_SITE_ORIGIN = 'https://conanstudy.co.in';
export const DEFAULT_ADSENSE_CLIENT_ID = 'ca-pub-2382170229648190';

export type PublicPageView =
  | 'home'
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
  robots: string;
  ogType: 'website';
  schemaJson: Record<string, unknown>;
}

export const HOME_FAQ_ITEMS = [
  {
    question: 'Which school boards and classes does CONAN AI support?',
    answer:
      'CONAN AI supports students in Classes 6 through 12 across CBSE, ICSE, and Indian State Boards, as well as foundation learners preparing for competitive exams in Mathematics, Physics, Chemistry, Biology, History, Geography, Economics, English, and Computer Science.',
  },
  {
    question: 'Can students ask doubts in Hindi or Hinglish?',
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

  const organizationNode = {
    '@type': 'EducationalOrganization',
    '@id': `${cleanOrigin}/#organization`,
    name: 'CONAN AI (ConanStudyVerse)',
    url: `${cleanOrigin}/`,
    email: 'support@conanstudy.co.in',
    areaServed: {
      '@type': 'Country',
      name: 'India',
    },
    description:
      'An educational study platform built for Indian students in Classes 6 to 12 across CBSE, ICSE, and State Boards.',
  };

  switch (route.view) {
    case 'home': {
      const description =
        'CONAN AI helps Indian students in Classes 6–12 master CBSE, ICSE, and State Board Maths, Science, Social Studies, and English with clear step-by-step explanations.';
      return {
        title: 'CONAN AI — CBSE, ICSE & Class 6–12 Study Companion',
        description,
        keywords:
          'CONAN AI, ConanStudyVerse, CBSE study help, ICSE notes, Class 10 Maths, Class 12 Physics, NCERT explanations, Indian student study platform',
        canonicalUrl: `${cleanOrigin}/`,
        robots: 'index, follow, max-snippet:-1, max-image-preview:large',
        ogType: 'website',
        schemaJson: {
          '@context': 'https://schema.org',
          '@graph': [
            organizationNode,
            {
              '@type': 'WebSite',
              '@id': `${cleanOrigin}/#website`,
              name: 'CONAN AI',
              url: `${cleanOrigin}/`,
              description,
              publisher: { '@id': `${cleanOrigin}/#organization` },
              inLanguage: ['en-IN', 'hi-IN'],
            },
            {
              '@type': 'WebApplication',
              name: 'CONAN AI Study Workspace',
              url: `${cleanOrigin}/chat`,
              applicationCategory: 'EducationalApplication',
              operatingSystem: 'All',
              description,
              offers: {
                '@type': 'Offer',
                price: '0',
                priceCurrency: 'INR',
              },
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

    case 'about': {
      const description =
        'Learn about CONAN AI (ConanStudyVerse), our curriculum methodology for Classes 6–12 CBSE, ICSE, and State Boards, academic integrity standards, and student-first mission in India.';
      return {
        title: 'About Us — CONAN AI Educational Platform',
        description,
        keywords:
          'About CONAN AI, ConanStudyVerse mission, Indian EdTech platform, CBSE ICSE NCERT learning methodology',
        canonicalUrl: `${cleanOrigin}/about`,
        robots: 'index, follow',
        ogType: 'website',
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
        'Read the CONAN AI Privacy Policy covering student data protection, India DPDP Act 2023 compliance, child-safe non-personalized Google AdSense disclosures, and user data rights.';
      return {
        title: 'Privacy Policy — CONAN AI (DPDP Act 2023 Compliant)',
        description,
        keywords:
          'CONAN AI privacy policy, DPDP Act 2023 India, student data privacy, child safe non-personalized advertising, Google AdSense disclosure',
        canonicalUrl: `${cleanOrigin}/privacy-policy`,
        robots: 'index, follow',
        ogType: 'website',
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
        'Explore CONAN AI’s compliance with India’s Digital Personal Data Protection (DPDP) Act, 2023, children’s data safeguards under Section 9, Grievance Officer contact, and data rights requests.';
      return {
        title: 'India DPDP Act 2023 Compliance & Data Rights — CONAN AI',
        description,
        keywords:
          'DPDP Act 2023 compliance, Digital Personal Data Protection Act India, Section 9 children data protection, Data Principal rights, Grievance Officer',
        canonicalUrl: `${cleanOrigin}/dpdp-compliance`,
        robots: 'index, follow',
        ogType: 'website',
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
        'Review CONAN AI Terms of Service covering fair-use study plans, UPI billing transparency, acceptable academic conduct, intellectual property, and Indian governing law.';
      return {
        title: 'Terms of Service — CONAN AI',
        description,
        keywords: 'CONAN AI terms of service, student fair use policy, UPI billing terms India',
        canonicalUrl: `${cleanOrigin}/terms`,
        robots: 'index, follow',
        ogType: 'website',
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
        'Academic and educational disclaimer for CONAN AI explaining textbook verification, syllabus alignment with CBSE, ICSE, and State Boards, and responsible study usage.';
      return {
        title: 'Academic Disclaimer — CONAN AI',
        description,
        keywords: 'CONAN AI disclaimer, academic integrity, NCERT textbook verification',
        canonicalUrl: `${cleanOrigin}/disclaimer`,
        robots: 'index, follow',
        ogType: 'website',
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
        'Contact the CONAN AI support team, academic content review desk, UPI billing support, or DPDP Act 2023 Grievance Officer in India.';
      return {
        title: 'Contact Us & Grievance Desk — CONAN AI',
        description,
        keywords:
          'Contact CONAN AI, ConanStudyVerse support email, DPDP Grievance Officer India, billing help',
        canonicalUrl: `${cleanOrigin}/contact`,
        robots: 'index, follow',
        ogType: 'website',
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
          'Sign in to your CONAN AI student account to access saved study chats, board-aligned explanations, and class preferences.',
        keywords: 'CONAN AI sign in, student login',
        canonicalUrl: `${cleanOrigin}/auth`,
        robots: 'noindex, follow',
        ogType: 'website',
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
        robots: 'noindex, follow',
        ogType: 'website',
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
        robots: 'noindex, follow',
        ogType: 'website',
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
  setMeta('meta[name="twitter:title"]', 'name', 'twitter:title', seo.title);
  setMeta('meta[name="twitter:description"]', 'name', 'twitter:description', seo.description);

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
  const safeRobots = escapeHtmlAttr(seo.robots);
  const adsenseClientId = normalizeAdsenseClientId(rawAdsenseClientId);
  const jsonLdScript = `<script id="conan-jsonld" type="application/ld+json">${JSON.stringify(seo.schemaJson)}</script>`;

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
    /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:title" content="${safeTitle}" />`,
  );
  html = html.replace(
    /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:description" content="${safeDesc}" />`,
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
  return html;
}
