import { SUBJECTS } from '../data/curriculum.ts';
import { PYQ_SUBJECT_CARDS, slugToPyqSubjectName } from '../data/pyqCatalog.ts';
import { HERO_SANCTUARY_IMAGE, SUBJECT_THUMBNAILS } from '../data/subjectMedia.ts';
import type { PyqSubjectSlug, SubjectId } from '../types/studyverse.ts';
import type { StudyCircleSection } from '../types/studyCircle.ts';

export const PRODUCTION_SITE_ORIGIN = 'https://conanstudy.co.in';
export const DEFAULT_ADSENSE_CLIENT_ID = 'ca-pub-2382170229648190';

export function resolveSiteOrigin(explicitOrigin?: string | null): string {
  const vercelProdHost =
    typeof process !== 'undefined' ? process.env.VERCEL_PROJECT_PRODUCTION_URL : undefined;
  const nonPreviewVercelHost =
    vercelProdHost &&
    !vercelProdHost.toLowerCase().endsWith('.vercel.app') &&
    !vercelProdHost.toLowerCase().endsWith('.run.app')
      ? `https://${vercelProdHost}`
      : undefined;

  const candidates: Array<string | undefined | null> = [
    explicitOrigin,
    typeof import.meta !== 'undefined' && import.meta.env
      ? (import.meta.env.VITE_SITE_URL as string | undefined)
      : undefined,
    typeof process !== 'undefined' ? process.env.VITE_SITE_URL : undefined,
    typeof process !== 'undefined' ? process.env.SITE_URL : undefined,
    typeof process !== 'undefined' && process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL'
      ? process.env.APP_URL
      : undefined,
    nonPreviewVercelHost,
  ];

  for (const raw of candidates) {
    const trimmed = (raw || '').trim().replace(/\/+$/, '').toLowerCase();
    if (
      /^https?:\/\/[a-z0-9.-]+(:\d+)?$/i.test(trimmed) &&
      !trimmed.includes('.vercel.app') &&
      !trimmed.includes('.run.app') &&
      !trimmed.includes('localhost') &&
      !trimmed.includes('127.0.0.1')
    ) {
      return (raw || '').trim().replace(/\/+$/, '');
    }
  }
  return PRODUCTION_SITE_ORIGIN;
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
    'Disallow: /admin/',
    'Disallow: /parental-consent',
    '',
    `Sitemap: ${cleanOrigin}/sitemap.xml`,
    '',
  ].join('\n');
}

export function normalizeAdsenseClientId(raw?: string | null): string | null {
  const cleaned = (raw || '').trim();
  if (!cleaned) return null;
  if (/^ca-pub-\d{10,}$/i.test(cleaned)) {
    return `ca-pub-${cleaned.slice(7)}`;
  }
  if (/^pub-\d{10,}$/i.test(cleaned)) {
    return `ca-${cleaned.toLowerCase()}`;
  }
  return null;
}

export function generateAdsTxt(raw?: string | null): string | null {
  const normalized = normalizeAdsenseClientId(raw);
  if (!normalized) return null;
  const pubId = normalized.replace(/^ca-/i, '');
  return `google.com, ${pubId}, DIRECT, f08c47fec0942fa0\n`;
}

export type TrustPageKey = 'about' | 'contact' | 'privacy' | 'terms' | 'deletion';

export type RouteState =
  | { view: 'home' }
  | { view: 'subject'; subjectId: SubjectId }
  | { view: 'chapter'; subjectId: SubjectId; chapterId: string }
  | { view: 'pyq-hub' }
  | { view: 'pyq-subject'; pyqSubject: PyqSubjectSlug }
  | { view: 'test-skill'; subjectId?: SubjectId; chapterId?: string }
  | { view: 'study-circle'; section: StudyCircleSection }
  | { view: 'parental-consent' }
  | { view: 'admin-pyq' }
  | { view: 'admin-study-circle' }
  | { view: 'info'; page: TrustPageKey }
  | { view: 'not-found'; path: string };

const TRUST_PAGE_PATHS: Record<TrustPageKey, string> = {
  about: '/about',
  contact: '/contact',
  privacy: '/privacy-policy',
  terms: '/terms-and-conditions',
  deletion: '/data-deletion',
};

export function getTrustPagePath(page: TrustPageKey): string {
  return TRUST_PAGE_PATHS[page];
}

export function getPyqSubjectPath(slug: PyqSubjectSlug): string {
  return `/pyq-bank/${slug}`;
}

export function slugifyTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export function getSubjectPath(subjectId: SubjectId): string {
  return `/class-10/${subjectId}`;
}

export function getChapterPath(subjectId: SubjectId, chapterId: string): string {
  const subj = SUBJECTS.find((s) => s.id === subjectId);
  const ch = subj?.chapters.find((c) => c.id === chapterId);
  const slug = ch ? slugifyTitle(ch.title) : chapterId;
  return `/class-10/${subjectId}/${slug}`;
}

export function getTestSkillPath(subjectId?: SubjectId, chapterId?: string): string {
  if (!subjectId) return '/test-skill';
  if (!chapterId) return `/test-skill/${subjectId}`;
  const subj = SUBJECTS.find((s) => s.id === subjectId);
  const ch = subj?.chapters.find((c) => c.id === chapterId);
  const slug = ch ? slugifyTitle(ch.title) : chapterId;
  return `/test-skill/${subjectId}/${slug}`;
}

export function getStudyCirclePath(section: StudyCircleSection = 'home'): string {
  return section === 'home' ? '/study-circle' : `/study-circle/${section}`;
}

export function routeToPath(route: RouteState): string {
  if (route.view === 'subject') return getSubjectPath(route.subjectId);
  if (route.view === 'chapter') return getChapterPath(route.subjectId, route.chapterId);
  if (route.view === 'pyq-hub') return '/pyq-bank';
  if (route.view === 'pyq-subject') return getPyqSubjectPath(route.pyqSubject);
  if (route.view === 'test-skill') return getTestSkillPath(route.subjectId, route.chapterId);
  if (route.view === 'study-circle') return getStudyCirclePath(route.section);
  if (route.view === 'parental-consent') return '/parental-consent';
  if (route.view === 'admin-pyq') return '/admin/pyq';
  if (route.view === 'admin-study-circle') return '/admin/study-circle';
  if (route.view === 'info') return getTrustPagePath(route.page);
  if (route.view === 'not-found') return route.path || '/404';
  return '/';
}

function resolveSubjectId(raw: string): SubjectId | null {
  const norm = raw.toLowerCase().trim();
  if (norm === 'sst' || norm === 'social-science') return 'social-science';
  if (norm === 'maths' || norm === 'mathematics') return 'maths';
  if (norm === 'science') return 'science';
  return null;
}

function resolvePyqSubjectSlug(raw: string): PyqSubjectSlug | null {
  const norm = raw.toLowerCase().trim();
  if (norm === 'science') return 'science';
  if (norm === 'mathematics' || norm === 'maths') return 'mathematics';
  if (norm === 'social-science' || norm === 'sst') return 'social-science';
  return null;
}

export function parseLocationRoute(pathname: string, hash = ''): RouteState {
  // Backward compatibility for legacy hash routes (#/subject/...)
  const cleanHash = hash.replace(/^#\/?/, '').trim();
  if (cleanHash && cleanHash.startsWith('subject/')) {
    const hashParts = cleanHash.split('/').filter(Boolean);
    const sid = hashParts[1] ? resolveSubjectId(hashParts[1]) : null;
    if (sid) {
      const subj = SUBJECTS.find((s) => s.id === sid)!;
      if (hashParts[2] === 'chapter' && hashParts[3]) {
        const ch = subj.chapters.find(
          (c) => c.id === hashParts[3] || slugifyTitle(c.title) === hashParts[3],
        );
        if (ch) {
          return { view: 'chapter', subjectId: sid, chapterId: ch.id };
        }
      }
      return { view: 'subject', subjectId: sid };
    }
  }

  const normalized = pathname.replace(/\/+$/, '') || '/';
  if (normalized === '/' || normalized === '/classes' || normalized === '/class-10') {
    return { view: 'home' };
  }

  if (normalized === '/pyq-bank') {
    return { view: 'pyq-hub' };
  }
  if (normalized === '/test-skill') {
    return { view: 'test-skill' };
  }
  if (normalized === '/parental-consent') {
    return { view: 'parental-consent' };
  }
  if (normalized === '/admin/pyq') {
    return { view: 'admin-pyq' };
  }
  if (normalized === '/admin/study-circle') {
    return { view: 'admin-study-circle' };
  }

  if (normalized === '/about' || normalized === '/about-us') {
    return { view: 'info', page: 'about' };
  }
  if (normalized === '/contact' || normalized === '/contact-us') {
    return { view: 'info', page: 'contact' };
  }
  if (normalized === '/privacy-policy' || normalized === '/privacy') {
    return { view: 'info', page: 'privacy' };
  }
  if (
    normalized === '/terms-and-conditions' ||
    normalized === '/terms' ||
    normalized === '/terms-of-use' ||
    normalized === '/copyright'
  ) {
    return { view: 'info', page: 'terms' };
  }
  if (normalized === '/data-deletion') {
    return { view: 'info', page: 'deletion' };
  }

  const parts = normalized.split('/').filter(Boolean);

  if (parts[0] === 'study-circle') {
    const validSections: StudyCircleSection[] = [
      'home',
      'discover',
      'doubts',
      'groups',
      'library',
      'quizzes',
      'challenges',
      'leaderboard',
      'wallet',
      'creator-dashboard',
      'profile',
    ];
    if (parts.length === 1) {
      return { view: 'study-circle', section: 'home' };
    }
    if (parts.length === 2 && validSections.includes(parts[1] as StudyCircleSection)) {
      return { view: 'study-circle', section: parts[1] as StudyCircleSection };
    }
    return { view: 'not-found', path: normalized };
  }

  if (parts[0] === 'pyq-bank' && parts.length === 2) {
    const pSlug = resolvePyqSubjectSlug(parts[1]);
    if (pSlug) {
      return { view: 'pyq-subject', pyqSubject: pSlug };
    }
    return { view: 'not-found', path: normalized };
  }

  if (parts[0] === 'test-skill' && parts[1]) {
    const sid = resolveSubjectId(parts[1]);
    if (!sid) {
      return { view: 'not-found', path: normalized };
    }
    const subj = SUBJECTS.find((s) => s.id === sid)!;
    if (parts.length === 2) {
      return { view: 'test-skill', subjectId: sid };
    }
    if (parts.length === 3) {
      const targetSlug = parts[2].toLowerCase();
      const ch = subj.chapters.find(
        (c) => slugifyTitle(c.title) === targetSlug || c.id.toLowerCase() === targetSlug,
      );
      if (ch) {
        return { view: 'test-skill', subjectId: sid, chapterId: ch.id };
      }
      return { view: 'not-found', path: normalized };
    }
  }

  if (parts[0] === 'class-10' && parts[1]) {
    const sid = resolveSubjectId(parts[1]);
    if (!sid) {
      return { view: 'not-found', path: normalized };
    }
    const subj = SUBJECTS.find((s) => s.id === sid)!;

    if (parts.length === 2) {
      return { view: 'subject', subjectId: sid };
    }

    if (parts.length === 3) {
      const targetSlug = parts[2].toLowerCase();
      const ch = subj.chapters.find(
        (c) => slugifyTitle(c.title) === targetSlug || c.id.toLowerCase() === targetSlug,
      );
      if (ch) {
        return { view: 'chapter', subjectId: sid, chapterId: ch.id };
      }
      return { view: 'not-found', path: normalized };
    }
  }

  return { view: 'not-found', path: normalized };
}

export interface SeoMetadata {
  title: string;
  description: string;
  keywords: string;
  canonicalUrl: string;
  ogImage: string;
  ogImageAlt: string;
  robots: string;
  ogType: 'website' | 'article';
  schemaJson: Record<string, unknown>;
}

function pyqSlugToSubjectId(slug: PyqSubjectSlug): SubjectId {
  if (slug === 'mathematics') return 'maths';
  if (slug === 'science') return 'science';
  return 'social-science';
}

export function getSeoMetadata(
  route: RouteState,
  origin = PRODUCTION_SITE_ORIGIN,
): SeoMetadata {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const defaultOgImage = `${cleanOrigin}${HERO_SANCTUARY_IMAGE}`;
  const defaultOgImageAlt =
    'STUDYVERSE — CBSE Class 10 10 Years PYQ Bank, Test Skill Quizzes & Study Circle';

  const publisherOrg = {
    '@type': ['Organization', 'EducationalOrganization'],
    '@id': `${cleanOrigin}/#organization`,
    name: 'STUDYVERSE',
    alternateName: 'ConanStudyVerse',
    url: `${cleanOrigin}/`,
    email: 'support@conanstudyverse.in',
  };

  if (route.view === 'test-skill') {
    const subj = route.subjectId ? SUBJECTS.find((s) => s.id === route.subjectId) : undefined;
    const ch =
      subj && route.chapterId
        ? subj.chapters.find((c) => c.id === route.chapterId)
        : undefined;
    const canonicalUrl = `${cleanOrigin}${getTestSkillPath(route.subjectId, route.chapterId)}`;
    const title =
      ch && subj
        ? `${ch.title} Important Questions & PYQ Quiz – Class 10 ${subj.shortName} | STUDYVERSE`
        : subj
          ? `Class 10 ${subj.shortName} Important Questions & PYQ Quizzes | STUDYVERSE`
          : 'CBSE Class 10 PYQ Analysis & Important Questions Quiz (2027) | STUDYVERSE';
    const description =
      ch && subj
        ? `Solve Top 20 CBSE Class 10 previous year questions for ${ch.title} (${subj.name}) with +5 XP rewards and instant wrong-option explanations.`
        : 'Explore 10-year CBSE Class 10 PYQ chapter analysis and practice 980 chapter-wise important questions across Maths, Science, and SST for 2027 boards.';
    const keywords =
      ch && subj
        ? `Class 10 ${subj.name} Important Questions, ${ch.title} PYQ, CBSE Class 10 ${ch.title} MCQ, Board Exam 2027`
        : 'Class 10 Important Questions, Class 10 Previous Year Questions, CBSE Class 10 Board Exam Preparation 2027, Test Skill STUDYVERSE';
    const ogImage = subj ? `${cleanOrigin}${SUBJECT_THUMBNAILS[subj.id]}` : defaultOgImage;
    const ogImageAlt = subj
      ? `CBSE Class 10 ${subj.name} PYQ Quiz and Analysis on STUDYVERSE`
      : defaultOgImageAlt;

    return {
      title,
      description,
      keywords,
      canonicalUrl,
      ogImage,
      ogImageAlt,
      robots: 'index, follow, max-image-preview:large, max-snippet:-1',
      ogType: ch ? 'article' : 'website',
      schemaJson: {
        '@context': 'https://schema.org',
        '@graph': [
          publisherOrg,
          {
            '@type': 'Quiz',
            name: title,
            description,
            url: canonicalUrl,
            educationalLevel: 'CBSE Class 10',
            publisher: { '@id': `${cleanOrigin}/#organization` },
            ...(ch && subj
              ? {
                  about: ch.keyTopics,
                  isPartOf: {
                    '@type': 'LearningResource',
                    name: `Class 10 ${subj.name} Chapter ${ch.number}: ${ch.title}`,
                    url: `${cleanOrigin}${getChapterPath(subj.id, ch.id)}`,
                  },
                }
              : {}),
          },
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Home', item: `${cleanOrigin}/` },
              {
                '@type': 'ListItem',
                position: 2,
                name: 'Test Skill PYQ Quizzes',
                item: `${cleanOrigin}/test-skill`,
              },
              ...(subj
                ? [
                    {
                      '@type': 'ListItem',
                      position: 3,
                      name: `Class 10 ${subj.name}`,
                      item: `${cleanOrigin}${getTestSkillPath(subj.id)}`,
                    },
                  ]
                : []),
              ...(ch && subj
                ? [
                    {
                      '@type': 'ListItem',
                      position: 4,
                      name: ch.title,
                      item: canonicalUrl,
                    },
                  ]
                : []),
            ],
          },
        ],
      },
    };
  }

  if (route.view === 'pyq-hub') {
    const canonicalUrl = `${cleanOrigin}/pyq-bank`;
    const title = 'Class 10 Previous Year Questions – 10 Years PYQ Bank (2017–2026) | STUDYVERSE';
    const description =
      'Download CBSE Class 10 Previous Year Question Papers (2017–2026) for Science, Maths Standard & Basic, and SST with official CBSE marking schemes.';
    return {
      title,
      description,
      keywords:
        'Class 10 Previous Year Questions, CBSE Class 10 PYQ PDF, Class 10 Board Papers 2017-2026, CBSE Class 10 Study Material',
      canonicalUrl,
      ogImage: defaultOgImage,
      ogImageAlt: '10 Years CBSE Class 10 Previous Year Question Papers on STUDYVERSE',
      robots: 'index, follow, max-image-preview:large, max-snippet:-1',
      ogType: 'website',
      schemaJson: {
        '@context': 'https://schema.org',
        '@graph': [
          publisherOrg,
          {
            '@type': 'CollectionPage',
            name: '10 Years PYQ Bank — CBSE Class 10',
            description,
            url: canonicalUrl,
            publisher: { '@id': `${cleanOrigin}/#organization` },
          },
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Home', item: `${cleanOrigin}/` },
              { '@type': 'ListItem', position: 2, name: '10 Years PYQ Bank', item: canonicalUrl },
            ],
          },
        ],
      },
    };
  }

  if (route.view === 'pyq-subject') {
    const subjName = slugToPyqSubjectName(route.pyqSubject);
    const subjId = pyqSlugToSubjectId(route.pyqSubject);
    const canonicalUrl = `${cleanOrigin}${getPyqSubjectPath(route.pyqSubject)}`;
    const title = `Class 10 ${subjName} Previous Year Question Papers (2017–2026) | STUDYVERSE`;
    const description = `Download verified CBSE Class 10 ${subjName} previous year board papers, compartment sets, and CBSE sample papers with marking schemes for 2027 boards.`;
    return {
      title,
      description,
      keywords: `Class 10 ${subjName} Previous Year Questions, Class 10 ${subjName} PYQ PDF, CBSE Class 10 Board Exam Preparation 2027`,
      canonicalUrl,
      ogImage: `${cleanOrigin}${SUBJECT_THUMBNAILS[subjId]}`,
      ogImageAlt: `CBSE Class 10 ${subjName} 10 Years PYQ Papers on STUDYVERSE`,
      robots: 'index, follow, max-image-preview:large, max-snippet:-1',
      ogType: 'website',
      schemaJson: {
        '@context': 'https://schema.org',
        '@graph': [
          publisherOrg,
          {
            '@type': 'LearningResource',
            name: `CBSE Class 10 ${subjName} 10 Years Question Papers`,
            description,
            url: canonicalUrl,
            educationalLevel: 'CBSE Class 10',
            publisher: { '@id': `${cleanOrigin}/#organization` },
          },
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Home', item: `${cleanOrigin}/` },
              {
                '@type': 'ListItem',
                position: 2,
                name: '10 Years PYQ Bank',
                item: `${cleanOrigin}/pyq-bank`,
              },
              { '@type': 'ListItem', position: 3, name: subjName, item: canonicalUrl },
            ],
          },
        ],
      },
    };
  }

  if (route.view === 'study-circle') {
    const canonicalUrl = `${cleanOrigin}${getStudyCirclePath(route.section)}`;
    const sectionTitles: Record<StudyCircleSection, string> = {
      home: 'Study Circle – Class 8–11 Peer Learning & Creator Worlds | STUDYVERSE',
      discover: 'Discover Guilds, Doubts & Notes – Study Circle | STUDYVERSE',
      doubts: 'Doubt Arena – Peer Problem Solving (Class 8–11) | STUDYVERSE',
      groups: 'Academic Guilds & Study Groups (Class 8–11) | STUDYVERSE',
      library: 'Notes Marketplace & Knowledge Library – Study Circle | STUDYVERSE',
      quizzes: 'Guild Quiz Battles – Timed Class 8–11 Quizzes | STUDYVERSE',
      challenges: 'Guild Quiz Battles & Challenges – Study Circle | STUDYVERSE',
      leaderboard: 'Class Worlds & Weekly Creator Leaderboards – Study Circle | STUDYVERSE',
      wallet: 'StudyVerse Stars Wallet & UPI Orders – Study Circle | STUDYVERSE',
      'creator-dashboard': 'Creator Dashboard & Weekly Top 10 Rewards – Study Circle | STUDYVERSE',
      profile: 'Student Profile & Customisation – Study Circle | STUDYVERSE',
    };
    const title = sectionTitles[route.section];
    const description =
      'Connect. Collaborate. Grow Together. Study Circle is the student-powered Class 8, 9, 10, and 11 academic ecosystem inside STUDYVERSE for peer doubt solving, guilds, quiz battles, and notes.';
    return {
      title,
      description,
      keywords:
        'Study Circle STUDYVERSE, CBSE Class 8 9 10 11 Community, Doubt Arena, Academic Guilds, Student Notes Marketplace',
      canonicalUrl,
      ogImage: defaultOgImage,
      ogImageAlt: 'Study Circle — Peer Academic Community on STUDYVERSE',
      robots:
        route.section === 'wallet' || route.section === 'creator-dashboard'
          ? 'noindex, follow'
          : 'index, follow, max-image-preview:large, max-snippet:-1',
      ogType: 'website',
      schemaJson: {
        '@context': 'https://schema.org',
        '@graph': [
          publisherOrg,
          {
            '@type': 'CollectionPage',
            name: title,
            description,
            url: canonicalUrl,
            publisher: { '@id': `${cleanOrigin}/#organization` },
          },
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Home', item: `${cleanOrigin}/` },
              {
                '@type': 'ListItem',
                position: 2,
                name: 'Study Circle',
                item: `${cleanOrigin}/study-circle`,
              },
            ],
          },
        ],
      },
    };
  }

  if (route.view === 'admin-pyq' || route.view === 'admin-study-circle') {
    const isCircleAdmin = route.view === 'admin-study-circle';
    return {
      title: isCircleAdmin
        ? 'Study Circle Admin Control Panel | STUDYVERSE'
        : 'Admin PYQ & Security Console | STUDYVERSE',
      description: 'Authorised STUDYVERSE administration console.',
      keywords: 'STUDYVERSE Admin',
      canonicalUrl: `${cleanOrigin}${isCircleAdmin ? '/admin/study-circle' : '/admin/pyq'}`,
      ogImage: defaultOgImage,
      ogImageAlt: defaultOgImageAlt,
      robots: 'noindex, nofollow',
      ogType: 'website',
      schemaJson: { '@context': 'https://schema.org', '@type': 'WebPage', name: 'Admin Console' },
    };
  }

  if (route.view === 'parental-consent') {
    return {
      title: 'Verifiable Parental Consent (DPDP Act) | STUDYVERSE',
      description: 'Verify or withdraw parent/guardian consent for a minor student on STUDYVERSE.',
      keywords: 'STUDYVERSE Parental Consent',
      canonicalUrl: `${cleanOrigin}/parental-consent`,
      ogImage: defaultOgImage,
      ogImageAlt: defaultOgImageAlt,
      robots: 'noindex, nofollow',
      ogType: 'website',
      schemaJson: {
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        name: 'Parental Consent Verification',
      },
    };
  }

  if (route.view === 'subject') {
    const subj = SUBJECTS.find((s) => s.id === route.subjectId) || SUBJECTS[0];
    const path = getSubjectPath(subj.id);
    const canonicalUrl = `${cleanOrigin}${path}`;
    const title = `Class 10 ${subj.name} Syllabus, PYQs & Quizzes (2027 Boards) | STUDYVERSE`;
    const description = `Complete CBSE Class 10 ${subj.name} (${subj.chapters.length} chapters): rationalised NCERT chapter syllabus, Top 20 Test Skill PYQ quizzes, and 10 Years previous year board papers.`;

    return {
      title,
      description,
      keywords: `Class 10 ${subj.name}, Class 10 ${subj.shortName} Important Questions, Class 10 ${subj.shortName} Previous Year Questions, CBSE Class 10 Board Exam Preparation 2027`,
      canonicalUrl,
      ogImage: `${cleanOrigin}${SUBJECT_THUMBNAILS[subj.id]}`,
      ogImageAlt: `CBSE Class 10 ${subj.name} Syllabus & Test Skill PYQs on STUDYVERSE`,
      robots: 'index, follow, max-image-preview:large, max-snippet:-1',
      ogType: 'website',
      schemaJson: {
        '@context': 'https://schema.org',
        '@graph': [
          publisherOrg,
          {
            '@type': 'Course',
            name: `CBSE Class 10 ${subj.name} (2026–27)`,
            description,
            url: canonicalUrl,
            provider: { '@id': `${cleanOrigin}/#organization` },
            educationalLevel: 'CBSE Class 10 / Secondary Board Exam',
          },
          {
            '@type': 'ItemList',
            name: `Class 10 ${subj.name} NCERT Chapters`,
            itemListElement: subj.chapters.map((ch, idx) => ({
              '@type': 'ListItem',
              position: idx + 1,
              name: `Chapter ${ch.number}: ${ch.title}`,
              url: `${cleanOrigin}${getChapterPath(subj.id, ch.id)}`,
            })),
          },
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Home', item: `${cleanOrigin}/` },
              {
                '@type': 'ListItem',
                position: 2,
                name: `Class 10 ${subj.name}`,
                item: canonicalUrl,
              },
            ],
          },
        ],
      },
    };
  }

  if (route.view === 'chapter') {
    const subj = SUBJECTS.find((s) => s.id === route.subjectId) || SUBJECTS[0];
    const ch = subj.chapters.find((c) => c.id === route.chapterId) || subj.chapters[0];
    const path = getChapterPath(subj.id, ch.id);
    const canonicalUrl = `${cleanOrigin}${path}`;
    const topicsSummary = ch.keyTopics.slice(0, 3).join(', ');
    const title = `${ch.title} – Class 10 ${subj.shortName} PYQs, Syllabus & Quiz | STUDYVERSE`;
    const description = `Class 10 ${subj.name} Ch ${ch.number} (${ch.title}): CBSE syllabus topics (${topicsSummary}), Top 20 PYQ quiz (+5 XP), and previous year board questions.`;
    const ogImage = `${cleanOrigin}${SUBJECT_THUMBNAILS[subj.id]}`;
    const ogImageAlt = `CBSE Class 10 ${subj.name} Chapter ${ch.number}: ${ch.title} Syllabus & PYQ Quiz`;

    return {
      title,
      description,
      keywords: `${ch.title} Class 10 ${subj.shortName}, Class 10 ${subj.shortName} Ch ${ch.number} PYQ, ${topicsSummary}, CBSE Class 10 Important Questions`,
      canonicalUrl,
      ogImage,
      ogImageAlt,
      robots: 'index, follow, max-image-preview:large, max-snippet:-1',
      ogType: 'article',
      schemaJson: {
        '@context': 'https://schema.org',
        '@graph': [
          publisherOrg,
          {
            '@type': ['Article', 'LearningResource'],
            headline: `${ch.title} — CBSE Class 10 ${subj.name} Chapter ${ch.number} PYQs & Syllabus`,
            name: `${ch.title} — Class 10 ${subj.name} Chapter ${ch.number}`,
            description,
            url: canonicalUrl,
            mainEntityOfPage: canonicalUrl,
            image: ogImage,
            educationalLevel: 'CBSE Class 10 (2026–27)',
            learningResourceType: 'CBSE Syllabus Guide, Important Questions & PYQ Quiz',
            about: ch.keyTopics,
            publisher: { '@id': `${cleanOrigin}/#organization` },
            isPartOf: {
              '@type': 'Course',
              name: `CBSE Class 10 ${subj.name}`,
              url: `${cleanOrigin}${getSubjectPath(subj.id)}`,
            },
          },
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Home', item: `${cleanOrigin}/` },
              {
                '@type': 'ListItem',
                position: 2,
                name: `Class 10 ${subj.name}`,
                item: `${cleanOrigin}${getSubjectPath(subj.id)}`,
              },
              { '@type': 'ListItem', position: 3, name: ch.title, item: canonicalUrl },
            ],
          },
        ],
      },
    };
  }

  if (route.view === 'info') {
    const infoMeta: Record<TrustPageKey, { title: string; desc: string; label: string }> = {
      about: {
        title: 'About STUDYVERSE – CBSE Class 10 Editorial Standards',
        desc: 'Learn how STUDYVERSE curates rationalised CBSE Class 10 (2026–27) syllabus guides, 10 Years PYQ Bank links, 980 Test Skill PYQ quizzes, Focus Studio, and Study Circle.',
        label: 'About Us',
      },
      contact: {
        title: 'Contact STUDYVERSE – Class 10 Support & Privacy Desk',
        desc: 'Contact STUDYVERSE for CBSE Class 10 syllabus corrections, copyright attribution, verifiable parental consent help, or DPDP data privacy requests.',
        label: 'Contact',
      },
      privacy: {
        title: 'Privacy Policy & India DPDP Act Compliance | STUDYVERSE',
        desc: 'Read STUDYVERSE Privacy Policy explaining minimal student data collection, Firebase safeguards, child protection controls, and student data rights.',
        label: 'Privacy Policy',
      },
      terms: {
        title: 'Terms & Conditions, Copyright & CBSE Attribution | STUDYVERSE',
        desc: 'Terms & conditions, educational fair use, and official CBSE/NCERT attribution for STUDYVERSE 10 Years PYQ Bank and Test Skill quizzes.',
        label: 'Terms & Conditions',
      },
      deletion: {
        title: 'Account & Personal Data Deletion Guide | STUDYVERSE',
        desc: 'Step-by-step instructions to export your data, withdraw DPDP consent, or permanently erase your STUDYVERSE account and cloud study profile.',
        label: 'Data Deletion',
      },
    };
    const meta = infoMeta[route.page];
    const canonicalUrl = `${cleanOrigin}${getTrustPagePath(route.page)}`;
    return {
      title: meta.title,
      description: meta.desc,
      keywords: `STUDYVERSE, ${meta.label}, CBSE Class 10 Study Platform`,
      canonicalUrl,
      ogImage: defaultOgImage,
      ogImageAlt: defaultOgImageAlt,
      robots: 'index, follow',
      ogType: 'website',
      schemaJson: {
        '@context': 'https://schema.org',
        '@graph': [
          publisherOrg,
          {
            '@type': 'WebPage',
            name: meta.title,
            description: meta.desc,
            url: canonicalUrl,
            isPartOf: { '@id': `${cleanOrigin}/#website` },
          },
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Home', item: `${cleanOrigin}/` },
              { '@type': 'ListItem', position: 2, name: meta.label, item: canonicalUrl },
            ],
          },
        ],
      },
    };
  }

  if (route.view === 'not-found') {
    return {
      title: 'Page Not Found | STUDYVERSE — CBSE Class 10',
      description:
        'The requested Class 10 chapter or study page was not found. Explore Mathematics, Science, Social Science, and 10 Years PYQ Bank on STUDYVERSE.',
      keywords: 'STUDYVERSE, CBSE Class 10',
      canonicalUrl: `${cleanOrigin}/`,
      ogImage: defaultOgImage,
      ogImageAlt: defaultOgImageAlt,
      robots: 'noindex, follow',
      ogType: 'website',
      schemaJson: {
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        name: 'Page Not Found | STUDYVERSE',
      },
    };
  }

  const canonicalUrl = `${cleanOrigin}/`;
  const title = 'STUDYVERSE – CBSE Class 10 10 Years PYQ Bank & Quizzes (2027)';
  const description =
    'CBSE Class 10 board exam platform for 2027: 10 Years PYQ Bank (2017–2026), 980 Test Skill chapter PYQ quizzes, Focus Studio, and Study Circle.';

  return {
    title,
    description,
    keywords:
      'CBSE Class 10 Study Material, Class 10 Important Questions, Class 10 Previous Year Questions, CBSE Class 10 PYQ Bank, CBSE Class 10 Board Exam Preparation 2027, Study Circle STUDYVERSE',
    canonicalUrl,
    ogImage: defaultOgImage,
    ogImageAlt: defaultOgImageAlt,
    robots: 'index, follow, max-image-preview:large, max-snippet:-1',
    ogType: 'website',
    schemaJson: {
      '@context': 'https://schema.org',
      '@graph': [
        publisherOrg,
        {
          '@type': 'WebSite',
          '@id': `${cleanOrigin}/#website`,
          name: 'STUDYVERSE',
          alternateName: 'ConanStudyVerse',
          url: canonicalUrl,
          description,
          publisher: { '@id': `${cleanOrigin}/#organization` },
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Home', item: canonicalUrl }],
        },
        {
          '@type': 'ItemList',
          name: 'CBSE Class 10 Subjects, PYQ Bank & Test Skill Quizzes',
          itemListElement: [
            ...SUBJECTS.map((s, idx) => ({
              '@type': 'ListItem',
              position: idx + 1,
              name: `Class 10 ${s.name}`,
              url: `${cleanOrigin}${getSubjectPath(s.id)}`,
            })),
            {
              '@type': 'ListItem',
              position: SUBJECTS.length + 1,
              name: '10 Years PYQ Bank',
              url: `${cleanOrigin}/pyq-bank`,
            },
            {
              '@type': 'ListItem',
              position: SUBJECTS.length + 2,
              name: 'Test Skill Chapter PYQ Quizzes',
              url: `${cleanOrigin}/test-skill`,
            },
          ],
        },
      ],
    },
  };
}

export function getAllIndexableRoutes(): RouteState[] {
  const routes: RouteState[] = [
    { view: 'home' },
    { view: 'study-circle', section: 'home' },
    { view: 'pyq-hub' },
    { view: 'test-skill' },
    ...PYQ_SUBJECT_CARDS.map((card) => ({
      view: 'pyq-subject' as const,
      pyqSubject: card.slug,
    })),
    { view: 'info', page: 'about' },
    { view: 'info', page: 'contact' },
    { view: 'info', page: 'privacy' },
    { view: 'info', page: 'terms' },
    { view: 'info', page: 'deletion' },
  ];
  for (const subj of SUBJECTS) {
    routes.push({ view: 'subject', subjectId: subj.id });
    routes.push({ view: 'test-skill', subjectId: subj.id });
    for (const ch of subj.chapters) {
      routes.push({ view: 'chapter', subjectId: subj.id, chapterId: ch.id });
      routes.push({ view: 'test-skill', subjectId: subj.id, chapterId: ch.id });
    }
  }
  return routes;
}

export function generateSitemapXml(origin = PRODUCTION_SITE_ORIGIN, lastmod = '2026-11-26'): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const routes = getAllIndexableRoutes();

  const entries = routes
    .map((r) => {
      const path = routeToPath(r);
      const priority =
        r.view === 'home'
          ? '1.0'
          : r.view === 'pyq-hub' ||
              r.view === 'study-circle' ||
              r.view === 'subject' ||
              r.view === 'pyq-subject' ||
              (r.view === 'test-skill' && !r.chapterId)
            ? '0.9'
            : r.view === 'chapter'
              ? '0.8'
              : r.view === 'test-skill'
                ? '0.7'
                : '0.5';
      const changefreq = r.view === 'home' ? 'daily' : r.view === 'info' ? 'monthly' : 'weekly';
      return [
        '  <url>',
        `    <loc>${cleanOrigin}${path}</loc>`,
        `    <lastmod>${lastmod}</lastmod>`,
        `    <changefreq>${changefreq}</changefreq>`,
        `    <priority>${priority}</priority>`,
        '  </url>',
      ].join('\n');
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`;
}

export function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeHtmlText(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function buildNoscriptHtml(route: RouteState): string {
  if (route.view === 'test-skill') {
    const subj = route.subjectId ? SUBJECTS.find((s) => s.id === route.subjectId) : undefined;
    const ch =
      subj && route.chapterId
        ? subj.chapters.find((c) => c.id === route.chapterId)
        : undefined;
    if (subj && ch) {
      return `<main style="max-width:860px;margin:40px auto;padding:0 20px;font-family:sans-serif;line-height:1.6;"><nav><a href="/">Home</a> / <a href="/test-skill">Test Skill</a> / <a href="${getTestSkillPath(subj.id)}">Class 10 ${escapeHtmlText(subj.name)}</a></nav><h1>${escapeHtmlText(ch.title)} — Top 20 CBSE Class 10 PYQ Quiz</h1><p>Practice Top 20 Previous Year Questions for Class 10 ${escapeHtmlText(subj.name)} Chapter ${ch.number}: ${escapeHtmlText(ch.title)} (+5 XP per correct answer with wrong-option explanations).</p><p><a href="${getChapterPath(subj.id, ch.id)}">Open ${escapeHtmlText(ch.title)} Syllabus &amp; Quiz</a> · <a href="/pyq-bank/${subj.id === 'maths' ? 'mathematics' : subj.id}">Download 10 Years PYQ Papers</a></p></main>`;
    }
    const listItems = (subj ? [subj] : SUBJECTS)
      .flatMap((s) =>
        s.chapters.map(
          (item) =>
            `<li><a href="${getTestSkillPath(s.id, item.id)}">${escapeHtmlText(s.shortName)} Ch ${item.number}: ${escapeHtmlText(item.title)} (20 PYQs)</a></li>`,
        ),
      )
      .join('');
    return `<main style="max-width:860px;margin:40px auto;padding:0 20px;font-family:sans-serif;line-height:1.6;"><nav><a href="/">Home</a> · <a href="/class-10/maths">Maths</a> · <a href="/class-10/science">Science</a> · <a href="/class-10/social-science">SST</a> · <a href="/pyq-bank">10 Years PYQ Bank</a></nav><h1>Test Skill — CBSE Class 10 PYQ Analysis &amp; Top 20 Chapter Quizzes</h1><p>Practice Top 20 CBSE Previous Year Questions per chapter across all 49 Class 10 chapters (+5 XP per correct answer with detailed wrong-option reasoning).</p><ul>${listItems}</ul></main>`;
  }

  if (route.view === 'study-circle') {
    return `<main style="max-width:860px;margin:40px auto;padding:0 20px;font-family:sans-serif;line-height:1.6;"><nav><a href="/">Home</a> · <a href="/study-circle">Study Circle</a> · <a href="/study-circle/doubts">Doubt Arena</a> · <a href="/study-circle/groups">Guilds &amp; Groups</a> · <a href="/study-circle/library">Notes Library</a></nav><h1>Study Circle — Connect. Collaborate. Grow Together.</h1><p>A peer-powered CBSE Class 8, 9, 10, and 11 academic network inside STUDYVERSE for doubt solving, collaborative guilds, quiz battles, and shared student notes.</p></main>`;
  }

  if (route.view === 'pyq-hub') {
    return `<main style="max-width:860px;margin:40px auto;padding:0 20px;font-family:sans-serif;line-height:1.6;"><nav><a href="/">Home</a> · <a href="/test-skill">Test Skill Quizzes</a></nav><h1>10 Years PYQ Bank — CBSE Class 10</h1><p>Explore official CBSE Class 10 question papers and sample question papers (2017–2026):</p><ul><li><a href="/pyq-bank/science">Class 10 Science PYQ Papers</a></li><li><a href="/pyq-bank/mathematics">Class 10 Mathematics (Standard &amp; Basic) PYQ Papers</a></li><li><a href="/pyq-bank/social-science">Class 10 Social Science PYQ Papers</a></li></ul></main>`;
  }

  if (route.view === 'pyq-subject') {
    const name = slugToPyqSubjectName(route.pyqSubject);
    const subjId = pyqSlugToSubjectId(route.pyqSubject);
    return `<main style="max-width:860px;margin:40px auto;padding:0 20px;font-family:sans-serif;line-height:1.6;"><nav><a href="/">Home</a> / <a href="/pyq-bank">10 Years PYQ Bank</a> / <a href="${getSubjectPath(subjId)}">Class 10 ${escapeHtmlText(name)}</a></nav><h1>Class 10 ${escapeHtmlText(name)} 10 Years PYQ Papers (2017–2026)</h1><p>Verified links to official CBSE board, compartment, and sample question papers with marking schemes.</p><p><a href="${getTestSkillPath(subjId)}">Practice Chapter-Wise ${escapeHtmlText(name)} PYQ Quizzes</a></p></main>`;
  }

  if (route.view === 'subject') {
    const subj = SUBJECTS.find((s) => s.id === route.subjectId) || SUBJECTS[0];
    const pyqSlug = subj.id === 'maths' ? 'mathematics' : subj.id;
    const items = subj.chapters
      .map(
        (ch) =>
          `<li><a href="${getChapterPath(subj.id, ch.id)}">Chapter ${ch.number}: ${escapeHtmlText(ch.title)}</a> — ${escapeHtmlText(ch.keyTopics.join(', '))} (<a href="${getTestSkillPath(subj.id, ch.id)}">20 PYQs Quiz</a>)</li>`,
      )
      .join('');
    return `<main style="max-width:860px;margin:40px auto;padding:0 20px;font-family:sans-serif;line-height:1.6;"><nav><a href="/">Home</a> · <a href="/pyq-bank/${pyqSlug}">10 Years PYQ Papers</a> · <a href="${getTestSkillPath(subj.id)}">Test Skill Quizzes</a></nav><h1>CBSE Class 10 ${escapeHtmlText(subj.name)} (2026–27)</h1><p>${escapeHtmlText(subj.tagline)} (${subj.chapters.length} NCERT chapters with Test Skill PYQ quizzes and 10 Years board papers).</p><ul>${items}</ul></main>`;
  }

  if (route.view === 'chapter') {
    const subj = SUBJECTS.find((s) => s.id === route.subjectId) || SUBJECTS[0];
    const ch = subj.chapters.find((c) => c.id === route.chapterId) || subj.chapters[0];
    const pyqSlug = subj.id === 'maths' ? 'mathematics' : subj.id;
    const topics = ch.keyTopics.map((t) => `<li>${escapeHtmlText(t)}</li>`).join('');
    const summaryHtml = ch.summary ? `<p>${escapeHtmlText(ch.summary)}</p>` : '';
    return `<main style="max-width:860px;margin:40px auto;padding:0 20px;font-family:sans-serif;line-height:1.6;"><nav><a href="/">Home</a> / <a href="${getSubjectPath(subj.id)}">Class 10 ${escapeHtmlText(subj.name)}</a> / <a href="${getTestSkillPath(subj.id, ch.id)}">Chapter PYQ Quiz</a> / <a href="/pyq-bank/${pyqSlug}">10 Years PYQs</a></nav><h1>Chapter ${ch.number}: ${escapeHtmlText(ch.title)}</h1><p>Unit: ${escapeHtmlText(ch.unit)} · CBSE Class 10 (2026–27)</p>${summaryHtml}<h2>Key Syllabus Topics</h2><ul>${topics}</ul><p><a href="${getTestSkillPath(subj.id, ch.id)}">Practice Top 20 PYQ Quiz (+5 XP)</a></p></main>`;
  }

  if (route.view === 'info') {
    const meta = getSeoMetadata(route);
    return `<main style="max-width:860px;margin:40px auto;padding:0 20px;font-family:sans-serif;line-height:1.6;"><nav><a href="/">Home</a> · <a href="/about">About</a> · <a href="/contact">Contact</a> · <a href="/privacy-policy">Privacy Policy</a> · <a href="/terms-and-conditions">Terms &amp; Conditions</a> · <a href="/data-deletion">Data Deletion</a></nav><h1>${escapeHtmlText(meta.title)}</h1><p>${escapeHtmlText(meta.description)}</p></main>`;
  }

  const chapterLinks = SUBJECTS.flatMap((s) =>
    s.chapters.map(
      (c) =>
        `<li><a href="${getChapterPath(s.id, c.id)}">${escapeHtmlText(s.shortName)} Ch ${c.number}: ${escapeHtmlText(c.title)}</a></li>`,
    ),
  ).join('');

  return `<main style="max-width:860px;margin:40px auto;padding:0 20px;font-family:sans-serif;line-height:1.6;"><h1>STUDYVERSE — CBSE Class 10 (2026–27) Study Sanctuary</h1><p>10 Years PYQ Bank (2017–2026), 980 Test Skill chapter PYQ quizzes, Focus Studio, and Study Circle for CBSE Class 10 Mathematics, Science, and Social Science.</p><h2>Class 10 Subjects &amp; Archives</h2><ul><li><a href="/class-10/maths">Class 10 Mathematics — 14 NCERT Chapters</a></li><li><a href="/class-10/science">Class 10 Science — 13 NCERT Chapters</a></li><li><a href="/class-10/social-science">Class 10 Social Science — 22 NCERT Chapters</a></li><li><a href="/pyq-bank">10 Years PYQ Bank (2017–2026)</a></li><li><a href="/test-skill">Test Skill — Top 20 Chapter PYQ Quizzes</a></li><li><a href="/study-circle">Study Circle — Peer Academic Community (Class 8–11)</a></li><li><a href="/about">About</a> · <a href="/contact">Contact</a> · <a href="/privacy-policy">Privacy Policy</a> · <a href="/terms-and-conditions">Terms &amp; Conditions</a> · <a href="/data-deletion">Data Deletion</a></li></ul><h2>All 49 CBSE Class 10 NCERT Chapters</h2><ul>${chapterLinks}</ul></main>`;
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
  const safeOgImage = escapeHtmlAttr(seo.ogImage);
  const safeOgImageAlt = escapeHtmlAttr(seo.ogImageAlt);
  const safeRobots = escapeHtmlAttr(seo.robots);
  const jsonLdScript = `<script id="studyverse-jsonld" type="application/ld+json">${JSON.stringify(seo.schemaJson)}</script>`;
  const adsenseClientId = normalizeAdsenseClientId(rawAdsenseClientId);
  const adsenseMetaTag = adsenseClientId
    ? `<meta name="google-adsense-account" content="${escapeHtmlAttr(adsenseClientId)}" />`
    : '';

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
    /<meta\s+property="og:type"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:type" content="${seo.ogType}" />`,
  );
  html = html.replace(
    /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:url" content="${safeCanonical}" />`,
  );

  const ogImageTag = `<meta property="og:image" content="${safeOgImage}" />`;
  if (/<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i.test(html)) {
    html = html.replace(/<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i, ogImageTag);
  } else {
    html = html.replace('</head>', `  ${ogImageTag}\n  </head>`);
  }

  const ogImageAltTag = `<meta property="og:image:alt" content="${safeOgImageAlt}" />`;
  if (/<meta\s+property="og:image:alt"\s+content="[^"]*"\s*\/?>/i.test(html)) {
    html = html.replace(/<meta\s+property="og:image:alt"\s+content="[^"]*"\s*\/?>/i, ogImageAltTag);
  } else {
    html = html.replace('</head>', `  ${ogImageAltTag}\n  </head>`);
  }

  html = html.replace(
    /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:title" content="${safeTitle}" />`,
  );
  html = html.replace(
    /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:description" content="${safeDesc}" />`,
  );

  const twitterImageTag = `<meta name="twitter:image" content="${safeOgImage}" />`;
  if (/<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i.test(html)) {
    html = html.replace(/<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i, twitterImageTag);
  } else {
    html = html.replace('</head>', `  ${twitterImageTag}\n  </head>`);
  }

  const twitterImageAltTag = `<meta name="twitter:image:alt" content="${safeOgImageAlt}" />`;
  if (/<meta\s+name="twitter:image:alt"\s+content="[^"]*"\s*\/?>/i.test(html)) {
    html = html.replace(
      /<meta\s+name="twitter:image:alt"\s+content="[^"]*"\s*\/?>/i,
      twitterImageAltTag,
    );
  } else {
    html = html.replace('</head>', `  ${twitterImageAltTag}\n  </head>`);
  }

  if (/<script\s+id="studyverse-jsonld"[\s\S]*?<\/script>/i.test(html)) {
    html = html.replace(/<script\s+id="studyverse-jsonld"[\s\S]*?<\/script>/i, jsonLdScript);
  } else {
    html = html.replace('</head>', `  ${jsonLdScript}\n  </head>`);
  }

  if (adsenseMetaTag) {
    if (/<meta\s+name="google-adsense-account"[^>]*>/i.test(html)) {
      html = html.replace(/<meta\s+name="google-adsense-account"[^>]*>/i, adsenseMetaTag);
    } else {
      html = html.replace('</head>', `  ${adsenseMetaTag}\n  </head>`);
    }
  }

  if (/<noscript>[\s\S]*?<\/noscript>/i.test(html)) {
    html = html.replace(
      /<noscript>[\s\S]*?<\/noscript>/i,
      `<noscript>${buildNoscriptHtml(route)}</noscript>`,
    );
  }

  return html;
}
