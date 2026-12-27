/**
 * Automated SEO & Technical Quality Check Script for CONAN AI
 * Run: npx tsx scripts/seo-audit.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  generateSitemapXml,
  getAllIndexableRoutes,
  getPrerenderRoutes,
  injectSeoIntoHtml,
  PRODUCTION_SITE_ORIGIN,
  routeToPath,
} from '../src/lib/seo.ts';

const rootDir = path.resolve(import.meta.dirname, '..');
const baseHtml = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
const publicSitemapPath = path.join(rootDir, 'public', 'sitemap.xml');
const vercelPath = path.join(rootDir, 'vercel.json');
const errors: string[] = [];
const warnings: string[] = [];

const titles = new Map<string, string>();
const descriptions = new Map<string, string>();
const canonicals = new Map<string, string>();

const indexableRoutes = getAllIndexableRoutes();
const prerenderRoutes = getPrerenderRoutes();

function decodeHtmlEntities(val: string): string {
  return val
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

for (const route of prerenderRoutes) {
  const routePath = routeToPath(route);
  const html = injectSeoIntoHtml(baseHtml, route, PRODUCTION_SITE_ORIGIN);
  const isIndexable = indexableRoutes.some((r) => routeToPath(r) === routePath);

  const titleMatch = html.match(/<title>([^<]*)<\/title>/i);
  const descMatch = html.match(/<meta\s+name="description"\s+content="([^"]*)"/i);
  const canonicalMatch = html.match(/<link\s+rel="canonical"\s+href="([^"]*)"/i);
  const robotsMatch = html.match(/<meta\s+name="robots"\s+content="([^"]*)"/i);
  const jsonLdMatch = html.match(/<script\s+id="conan-jsonld"\s+type="application\/ld\+json">([\s\S]*?)<\/script>/i);
  const noscriptMatch = html.match(/<noscript>([\s\S]*?)<\/noscript>/i);

  const title = decodeHtmlEntities(titleMatch?.[1] || '');
  const desc = decodeHtmlEntities(descMatch?.[1] || '');
  const canonical = canonicalMatch?.[1] || '';
  const robots = robotsMatch?.[1] || '';

  if (!title) errors.push(`[${routePath}] Missing <title>`);
  if (!desc) errors.push(`[${routePath}] Missing meta description`);
  if (!canonical) errors.push(`[${routePath}] Missing canonical URL`);

  if (isIndexable) {
    if (/noindex/i.test(robots)) {
      errors.push(`[${routePath}] Indexable route has noindex robots directive: ${robots}`);
    }
    if (title.length > 60) {
      errors.push(`[${routePath}] Title exceeds 60 chars (${title.length}): "${title}"`);
    }
    if (desc.length < 90 || desc.length > 165) {
      warnings.push(`[${routePath}] Description length ${desc.length} outside 90-165 chars`);
    }
    if (titles.has(title)) {
      errors.push(`[${routePath}] Duplicate title with ${titles.get(title)}: "${title}"`);
    } else {
      titles.set(title, routePath);
    }
    if (descriptions.has(desc)) {
      errors.push(`[${routePath}] Duplicate description with ${descriptions.get(desc)}`);
    } else {
      descriptions.set(desc, routePath);
    }
    if (canonicals.has(canonical)) {
      errors.push(`[${routePath}] Duplicate canonical with ${canonicals.get(canonical)}`);
    } else {
      canonicals.set(canonical, routePath);
    }
    if (!noscriptMatch || !/<h1[^>]*>/.test(noscriptMatch[1])) {
      errors.push(`[${routePath}] Missing <h1> inside <noscript> SSR block`);
    }
  } else {
    if (!/noindex/i.test(robots)) {
      errors.push(`[${routePath}] Private/non-indexable route missing noindex: ${robots}`);
    }
  }

  if (!jsonLdMatch) {
    errors.push(`[${routePath}] Missing JSON-LD script`);
  } else {
    try {
      JSON.parse(jsonLdMatch[1]);
    } catch (e) {
      errors.push(`[${routePath}] Invalid JSON-LD: ${(e as Error).message}`);
    }
  }
}

// Check safe fallback on unknown route shape
try {
  const unknownHtml = injectSeoIntoHtml(
    baseHtml,
    { view: 'unknown-test-route' } as never,
    PRODUCTION_SITE_ORIGIN,
  );
  if (!/noindex/i.test(unknownHtml)) {
    errors.push('Fallback unknown route should emit noindex');
  }
} catch (e) {
  errors.push(`injectSeoIntoHtml threw on unknown route: ${(e as Error).message}`);
}

// Check public/sitemap.xml sync with generateSitemapXml()
const generatedSitemap = generateSitemapXml(PRODUCTION_SITE_ORIGIN);
if (!fs.existsSync(publicSitemapPath)) {
  errors.push('Missing public/sitemap.xml');
} else {
  const diskSitemap = fs.readFileSync(publicSitemapPath, 'utf8');
  if (diskSitemap.trim() !== generatedSitemap.trim()) {
    errors.push('public/sitemap.xml is out of sync with generateSitemapXml()');
  }
}

// Check vercel.json has /motion rewrite and no dead /neuro.html rewrite
if (fs.existsSync(vercelPath)) {
  const vercelJson = JSON.parse(fs.readFileSync(vercelPath, 'utf8')) as {
    rewrites?: Array<{ source: string; destination: string }>;
  };
  const rewrites = vercelJson.rewrites || [];
  if (!rewrites.some((r) => r.source === '/motion' && r.destination === '/motion.html')) {
    errors.push('vercel.json is missing /motion -> /motion.html rewrite');
  }
  if (rewrites.some((r) => r.destination === '/neuro.html')) {
    errors.push('vercel.json still references nonexistent /neuro.html');
  }
}

// Check internal links cover all sitemap URLs in Footer or App/Navbar
const srcFiles = [
  'src/components/ConanVisionFooter.tsx',
  'src/components/ConanNavbar.tsx',
  'src/App.tsx',
].map((rel) => fs.readFileSync(path.join(rootDir, rel), 'utf8')).join('\n');

const unlinked: string[] = [];
for (const route of indexableRoutes) {
  const routePath = routeToPath(route);
  if (routePath === '/') continue;
  const viewSlug = routePath.replace(/^\//, '');
  if (!srcFiles.includes(`href="${routePath}"`) && !srcFiles.includes(`view: '${viewSlug}'`)) {
    unlinked.push(routePath);
  }
}
if (unlinked.length > 0) {
  warnings.push(`Indexable routes not linked in core nav/footer/App: ${unlinked.join(', ')}`);
}

// Check logo asset size used in ConanLogoMark.tsx & index.html
if (baseHtml.includes('file_0000000075c48208a6637fccf45acc5b_17aade77.png')) {
  warnings.push('index.html still references the uncompressed 506 KB logo PNG');
}

console.log(`Checked ${prerenderRoutes.length} prerender routes (${indexableRoutes.length} indexable).`);
if (warnings.length > 0) {
  console.log(`\nWARNINGS (${warnings.length}):`);
  for (const w of warnings) console.log(`  - ${w}`);
}
if (errors.length > 0) {
  console.error(`\nERRORS (${errors.length}):`);
  for (const err of errors) console.error(`  - ${err}`);
  process.exit(1);
}
console.log('\nPASS: 0 SEO errors detected.');
