export const PRODUCTION_SITE_ORIGIN = 'https://conanverse.co.in';
export const DEFAULT_ADSENSE_CLIENT_ID = 'ca-pub-2382170229648190';

export type RouteState =
  | { view: 'home' }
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
    'User-agent: *',
    'Allow: /',
    'Disallow: /api/',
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
    case 'auth':
      return '/auth';
    case 'chat':
      return '/chat';
    case 'not-found':
      return route.path || '/';
  }
}

export function getAllIndexableRoutes(): RouteState[] {
  return [{ view: 'home' }];
}

export function getPrerenderRoutes(): RouteState[] {
  return [{ view: 'home' }, { view: 'auth' }, { view: 'chat' }];
}

export function parseLocationRoute(pathname: string): RouteState {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  if (normalized === '/' || normalized === '/index.html') {
    return { view: 'home' };
  }
  if (normalized === '/auth' || normalized === '/auth.html') {
    return { view: 'auth' };
  }
  if (normalized === '/chat' || normalized === '/chat.html') {
    return { view: 'chat' };
  }
  return { view: 'not-found', path: normalized };
}

export function getSeoMetadata(
  route: RouteState,
  origin = PRODUCTION_SITE_ORIGIN,
): SeoMetadata {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const baseDescription =
    'CONAN AI is a cinematic, futuristic student intelligence platform built to illuminate every subject from Mathematics and Physics to History and English.';

  const titleByView: Record<RouteState['view'], string> = {
    home: 'CONAN AI — One Intelligent Companion. Every Subject.',
    auth: 'Sign In — CONAN AI',
    chat: 'Workspace — CONAN AI',
    'not-found': 'Page Not Found — CONAN AI',
  };

  const canonicalPath =
    route.view === 'auth' ? '/auth' : route.view === 'chat' ? '/chat' : '/';

  return {
    title: titleByView[route.view],
    description: baseDescription,
    keywords:
      'CONAN AI, Student AI Platform, Futuristic Learning, Mathematics, Physics, Chemistry, Biology, History, English',
    canonicalUrl: `${cleanOrigin}${canonicalPath}`,
    robots: route.view === 'home' ? 'index, follow' : 'noindex, follow',
    ogType: 'website',
    schemaJson: {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: 'CONAN AI',
      url: `${cleanOrigin}/`,
      description: baseDescription,
    },
  };
}

export function generateSitemapXml(origin = PRODUCTION_SITE_ORIGIN): string {
  const cleanOrigin = resolveSiteOrigin(origin);
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    `  <url><loc>${cleanOrigin}/</loc><changefreq>weekly</changefreq><priority>1.0</priority></url>`,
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
