import { SUBJECTS } from '../data/curriculum.ts';
import type { SubjectId } from '../types/studyverse.ts';

export const PRODUCTION_SITE_ORIGIN = 'https://conanstudyverse.vercel.app';
export const DEFAULT_ADSENSE_CLIENT_ID = 'ca-pub-2382170229648190';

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

export type TrustPageKey = 'about' | 'contact' | 'privacy' | 'terms';

export type RouteState =
  | { view: 'home' }
  | { view: 'subject'; subjectId: SubjectId }
  | { view: 'chapter'; subjectId: SubjectId; chapterId: string }
  | { view: 'info'; page: TrustPageKey }
  | { view: 'not-found'; path: string };

const TRUST_PAGE_PATHS: Record<TrustPageKey, string> = {
  about: '/about',
  contact: '/contact',
  privacy: '/privacy-policy',
  terms: '/terms',
};

export function getTrustPagePath(page: TrustPageKey): string {
  return TRUST_PAGE_PATHS[page];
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

export function routeToPath(route: RouteState): string {
  if (route.view === 'subject') return getSubjectPath(route.subjectId);
  if (route.view === 'chapter') return getChapterPath(route.subjectId, route.chapterId);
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

  if (normalized === '/about' || normalized === '/about-us') {
    return { view: 'info', page: 'about' };
  }
  if (normalized === '/contact' || normalized === '/contact-us') {
    return { view: 'info', page: 'contact' };
  }
  if (normalized === '/privacy-policy' || normalized === '/privacy') {
    return { view: 'info', page: 'privacy' };
  }
  if (normalized === '/terms' || normalized === '/terms-of-use' || normalized === '/copyright') {
    return { view: 'info', page: 'terms' };
  }

  const parts = normalized.split('/').filter(Boolean);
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
  canonicalUrl: string;
  robots: string;
  ogType: 'website' | 'article';
  schemaJson: Record<string, unknown>;
}

export function getSeoMetadata(
  route: RouteState,
  origin = PRODUCTION_SITE_ORIGIN,
): SeoMetadata {
  const cleanOrigin = origin.replace(/\/+$/, '');

  if (route.view === 'subject') {
    const subj = SUBJECTS.find((s) => s.id === route.subjectId) || SUBJECTS[0];
    const path = getSubjectPath(subj.id);
    const canonicalUrl = `${cleanOrigin}${path}`;
    const title = `Class 10 ${subj.name} NCERT Notes, Diagrams & Chapters (2026–27) | STUDYVERSE`;
    const description = `Complete CBSE Class 10 ${subj.name} (${subj.chapters.length} chapters) for 2026–27 boards: structured revision notes, NCERT solutions, labelled diagrams, and curated lectures.`;

    return {
      title,
      description,
      canonicalUrl,
      robots: 'index, follow, max-image-preview:large, max-snippet:-1',
      ogType: 'website',
      schemaJson: {
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'Course',
            name: `CBSE Class 10 ${subj.name} (2026–27)`,
            description,
            url: canonicalUrl,
            provider: {
              '@type': 'EducationalOrganization',
              name: 'STUDYVERSE',
              url: cleanOrigin,
            },
            educationalLevel: 'Class 10 / Secondary Board Exam',
          },
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              {
                '@type': 'ListItem',
                position: 1,
                name: 'Home',
                item: `${cleanOrigin}/`,
              },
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
    const title = `${ch.title} – Class 10 ${subj.shortName} NCERT Notes & Solutions | STUDYVERSE`;
    const description = `Class 10 ${subj.name} Ch ${ch.number} (${ch.title}): typed NCERT notes, labelled diagrams, solutions, and revision lectures covering ${topicsSummary}.`;

    return {
      title,
      description,
      canonicalUrl,
      robots: 'index, follow, max-image-preview:large, max-snippet:-1',
      ogType: 'article',
      schemaJson: {
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'LearningResource',
            name: `${ch.title} — Class 10 ${subj.name} Chapter ${ch.number}`,
            description,
            url: canonicalUrl,
            educationalLevel: 'CBSE Class 10 (2026–27)',
            learningResourceType: 'Study Notes, NCERT Solutions & Video Guide',
            about: ch.keyTopics,
            isPartOf: {
              '@type': 'Course',
              name: `CBSE Class 10 ${subj.name}`,
              url: `${cleanOrigin}${getSubjectPath(subj.id)}`,
            },
          },
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              {
                '@type': 'ListItem',
                position: 1,
                name: 'Home',
                item: `${cleanOrigin}/`,
              },
              {
                '@type': 'ListItem',
                position: 2,
                name: `Class 10 ${subj.name}`,
                item: `${cleanOrigin}${getSubjectPath(subj.id)}`,
              },
              {
                '@type': 'ListItem',
                position: 3,
                name: ch.title,
                item: canonicalUrl,
              },
            ],
          },
        ],
      },
    };
  }

  if (route.view === 'info') {
    const infoMeta: Record<TrustPageKey, { title: string; desc: string; label: string }> = {
      about: {
        title: 'About Us & Editorial Standards | STUDYVERSE CBSE Class 10',
        desc: 'Learn how STUDYVERSE curates rationalised CBSE Class 10 (2026–27) NCERT notes, labelled diagrams, chapter lectures, and practice quizzes.',
        label: 'About Us',
      },
      contact: {
        title: 'Contact & Syllabus Corrections | STUDYVERSE CBSE Class 10',
        desc: 'Reach the STUDYVERSE team for Class 10 syllabus corrections, academic feedback, copyright notices, or student support.',
        label: 'Contact',
      },
      privacy: {
        title: 'Privacy Policy & Student Data Protection | STUDYVERSE',
        desc: 'Read how STUDYVERSE protects Class 10 students with local-first progress tracking, optional Google Sign-In, and child-safe privacy standards.',
        label: 'Privacy Policy',
      },
      terms: {
        title: 'Terms of Use, Copyright & NCERT Attribution | STUDYVERSE',
        desc: 'Terms of use, educational fair-use copyright notice, and official NCERT/CBSE syllabus attribution for STUDYVERSE.',
        label: 'Terms & Copyright',
      },
    };
    const meta = infoMeta[route.page];
    const canonicalUrl = `${cleanOrigin}${getTrustPagePath(route.page)}`;
    return {
      title: meta.title,
      description: meta.desc,
      canonicalUrl,
      robots: 'index, follow',
      ogType: 'website',
      schemaJson: {
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        name: meta.title,
        description: meta.desc,
        url: canonicalUrl,
        breadcrumb: {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: `${cleanOrigin}/` },
            { '@type': 'ListItem', position: 2, name: meta.label, item: canonicalUrl },
          ],
        },
      },
    };
  }

  if (route.view === 'not-found') {
    return {
      title: 'Page Not Found | STUDYVERSE — CBSE Class 10',
      description:
        'The requested Class 10 chapter or study page was not found. Explore Mathematics, Science, and Social Science modules on STUDYVERSE.',
      canonicalUrl: `${cleanOrigin}/`,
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
  const title = 'STUDYVERSE – CBSE Class 10 Notes, NCERT Solutions & Quizzes (2026–27)';
  const description =
    'Complete CBSE Class 10 study platform for 2026–27 boards: typed NCERT notes, labelled diagrams, Maths, Science & Social Science solutions, curated lectures, and Conan AI quizzes.';

  return {
    title,
    description,
    canonicalUrl,
    robots: 'index, follow, max-image-preview:large, max-snippet:-1',
    ogType: 'website',
    schemaJson: {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'WebSite',
          name: 'STUDYVERSE',
          alternateName: 'ConanStudyVerse',
          url: canonicalUrl,
          description,
        },
        {
          '@type': 'EducationalOrganization',
          name: 'STUDYVERSE',
          url: canonicalUrl,
          description,
        },
        {
          '@type': 'ItemList',
          name: 'CBSE Class 10 Subjects (2026–27)',
          itemListElement: SUBJECTS.map((s, idx) => ({
            '@type': 'ListItem',
            position: idx + 1,
            name: `Class 10 ${s.name}`,
            url: `${cleanOrigin}${getSubjectPath(s.id)}`,
          })),
        },
      ],
    },
  };
}

export function getAllIndexableRoutes(): RouteState[] {
  const routes: RouteState[] = [
    { view: 'home' },
    { view: 'info', page: 'about' },
    { view: 'info', page: 'contact' },
    { view: 'info', page: 'privacy' },
    { view: 'info', page: 'terms' },
  ];
  for (const subj of SUBJECTS) {
    routes.push({ view: 'subject', subjectId: subj.id });
    for (const ch of subj.chapters) {
      routes.push({ view: 'chapter', subjectId: subj.id, chapterId: ch.id });
    }
  }
  return routes;
}

export function generateSitemapXml(origin = PRODUCTION_SITE_ORIGIN, lastmod = '2026-11-20'): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const routes = getAllIndexableRoutes();

  const entries = routes
    .map((r) => {
      const path = routeToPath(r);
      const priority =
        r.view === 'home'
          ? '1.0'
          : r.view === 'subject'
            ? '0.9'
            : r.view === 'chapter'
              ? '0.8'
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
  if (route.view === 'subject') {
    const subj = SUBJECTS.find((s) => s.id === route.subjectId) || SUBJECTS[0];
    const items = subj.chapters
      .map(
        (ch) =>
          `<li><a href="${getChapterPath(subj.id, ch.id)}">Chapter ${ch.number}: ${escapeHtmlText(ch.title)}</a> — ${escapeHtmlText(ch.keyTopics.join(', '))}</li>`,
      )
      .join('');
    return `<main style="max-width:860px;margin:40px auto;padding:0 20px;font-family:sans-serif;line-height:1.6;"><h1>CBSE Class 10 ${escapeHtmlText(subj.name)} (2026–27)</h1><p>${escapeHtmlText(subj.tagline)} (${subj.chapters.length} NCERT chapters with revision notes, labelled diagrams, and solutions).</p><nav><a href="/">Home</a></nav><ul>${items}</ul></main>`;
  }

  if (route.view === 'chapter') {
    const subj = SUBJECTS.find((s) => s.id === route.subjectId) || SUBJECTS[0];
    const ch = subj.chapters.find((c) => c.id === route.chapterId) || subj.chapters[0];
    const topics = ch.keyTopics.map((t) => `<li>${escapeHtmlText(t)}</li>`).join('');
    const vids = ch.videos
      .map((v) => `<li><strong>${escapeHtmlText(v.title)}</strong> (${escapeHtmlText(v.channel)}) — ${escapeHtmlText(v.summary)}</li>`)
      .join('');
    return `<main style="max-width:860px;margin:40px auto;padding:0 20px;font-family:sans-serif;line-height:1.6;"><nav><a href="/">Home</a> / <a href="${getSubjectPath(subj.id)}">Class 10 ${escapeHtmlText(subj.name)}</a></nav><h1>Chapter ${ch.number}: ${escapeHtmlText(ch.title)}</h1><p>Unit: ${escapeHtmlText(ch.unit)} · CBSE Class 10 (2026–27)</p><h2>Key Syllabus Topics</h2><ul>${topics}</ul><h2>Curated Chapter Lectures</h2><ul>${vids}</ul></main>`;
  }

  if (route.view === 'info') {
    const meta = getSeoMetadata(route);
    const bodyByPage: Record<TrustPageKey, string> = {
      about:
        '<p>STUDYVERSE is an independent CBSE Class 10 study platform aligned with the rationalised 2026–27 NCERT syllabus across Mathematics (14 chapters), Science (13 chapters), and Social Science (22 chapters). Every chapter features typed revision notes, labelled schematic diagrams, NCERT solutions, and curated video guides free of mandatory sign-in.</p>',
      contact:
        '<p>Contact our editorial desk at <a href="mailto:support@conanstudyverse.in">support@conanstudyverse.in</a> for syllabus corrections, formula errata, broken educator links, privacy questions, or copyright notices. Responses are typically sent within 2–3 business days.</p>',
      privacy:
        '<p>STUDYVERSE follows strict student data minimization. Watched chapters, bookmarks, and focus minutes stay on your own device via browser storage. Google Sign-In is optional and syncs only display name, focus time, and quiz scores. When AdSense is active in the future, strictly non-personalized student-safe ads and Google cookie disclosures apply.</p>',
      terms:
        '<p>Educational notes, blueprints, and practice quizzes are intended for personal CBSE Class 10 study. Official NCERT textbook names and CBSE curriculum frameworks remain the property of NCERT and CBSE, New Delhi. Curated video links belong to their respective educators.</p>',
    };
    return `<main style="max-width:860px;margin:40px auto;padding:0 20px;font-family:sans-serif;line-height:1.6;"><nav><a href="/">Home</a> · <a href="/about">About</a> · <a href="/contact">Contact</a> · <a href="/privacy-policy">Privacy Policy</a> · <a href="/terms">Terms</a></nav><h1>${escapeHtmlText(meta.title)}</h1><p>${escapeHtmlText(meta.description)}</p>${bodyByPage[route.page]}<ul><li><a href="/class-10/maths">Class 10 Mathematics</a></li><li><a href="/class-10/science">Class 10 Science</a></li><li><a href="/class-10/social-science">Class 10 Social Science</a></li></ul></main>`;
  }

  return `<main style="max-width:860px;margin:40px auto;padding:0 20px;font-family:sans-serif;line-height:1.6;"><h1>STUDYVERSE — CBSE Class 10 (2026–27) Study Sanctuary</h1><p>Curated NCERT chapter notes, labelled diagrams, NCERT solutions, and board revision lectures for CBSE Class 10 Mathematics, Science, and Social Science.</p><ul><li><a href="/class-10/maths">Class 10 Mathematics</a></li><li><a href="/class-10/science">Class 10 Science</a></li><li><a href="/class-10/social-science">Class 10 Social Science</a></li></ul><nav><a href="/about">About</a> · <a href="/contact">Contact</a> · <a href="/privacy-policy">Privacy Policy</a> · <a href="/terms">Terms &amp; Copyright</a></nav></main>`;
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
  const safeCanonical = escapeHtmlAttr(seo.canonicalUrl);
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
  html = html.replace(
    /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:title" content="${safeTitle}" />`,
  );
  html = html.replace(
    /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:description" content="${safeDesc}" />`,
  );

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

  if (route.view !== 'home' && /<noscript>[\s\S]*?<\/noscript>/i.test(html)) {
    html = html.replace(
      /<noscript>[\s\S]*?<\/noscript>/i,
      `<noscript>${buildNoscriptHtml(route)}</noscript>`,
    );
  }

  return html;
}
