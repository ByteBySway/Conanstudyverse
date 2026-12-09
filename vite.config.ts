import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {
  DEFAULT_ADSENSE_CLIENT_ID,
  generateAdsTxt,
  generateAiInfoJson,
  generateLlmsFullTxt,
  generateLlmsTxt,
  generateRobotsTxt,
  generateSitemapXml,
  getPrerenderRoutes,
  injectSeoIntoHtml,
  resolveSiteOrigin,
  routeToPath,
} from './src/lib/seo.ts';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds, and writes pre-rendered SEO HTML + sitemap.xml + robots.txt + ads.txt.
      {
        name: 'copy-unbundled-src-assets-and-seo-prerender',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }

          const siteOrigin = resolveSiteOrigin();
          const adsenseClientId =
            process.env.VITE_ADSENSE_CLIENT_ID ||
            process.env.ADSENSE_CLIENT_ID ||
            process.env.ADSENSE_PUBLISHER_ID ||
            DEFAULT_ADSENSE_CLIENT_ID;

          const baseIndexPath = path.join(distDir, 'index.html');
          if (fs.existsSync(baseIndexPath)) {
            const baseHtml = fs.readFileSync(baseIndexPath, 'utf8');
            const routes = getPrerenderRoutes();

            for (const route of routes) {
              if (route.view === 'home') {
                const homeHtml = injectSeoIntoHtml(
                  baseHtml,
                  route,
                  siteOrigin,
                  adsenseClientId,
                );
                fs.writeFileSync(baseIndexPath, homeHtml, 'utf8');
                continue;
              }
              const routePath = routeToPath(route).replace(/^\/+/, '');
              const targetDir = path.join(distDir, routePath);
              const cleanHtmlFile = path.join(distDir, `${routePath}.html`);
              fs.mkdirSync(targetDir, {recursive: true});
              fs.mkdirSync(path.dirname(cleanHtmlFile), {recursive: true});
              const routeHtml = injectSeoIntoHtml(
                baseHtml,
                route,
                siteOrigin,
                adsenseClientId,
              );
              fs.writeFileSync(cleanHtmlFile, routeHtml, 'utf8');
              fs.writeFileSync(path.join(targetDir, 'index.html'), routeHtml, 'utf8');
            }

            // Generate dedicated 404.html so Vercel returns genuine HTTP 404 (avoiding Soft 404s)
            const notFoundHtml = injectSeoIntoHtml(
              baseHtml,
              {view: 'not-found', path: '/404'},
              siteOrigin,
              adsenseClientId,
            );
            fs.writeFileSync(path.join(distDir, '404.html'), notFoundHtml, 'utf8');

            const sitemapXml = generateSitemapXml(siteOrigin);
            fs.writeFileSync(path.join(distDir, 'sitemap.xml'), sitemapXml, 'utf8');

            const robotsTxt = generateRobotsTxt(siteOrigin);
            fs.writeFileSync(path.join(distDir, 'robots.txt'), robotsTxt, 'utf8');

            const llmsTxt = generateLlmsTxt(siteOrigin);
            fs.writeFileSync(path.join(distDir, 'llms.txt'), llmsTxt, 'utf8');

            const llmsFullTxt = generateLlmsFullTxt(siteOrigin);
            fs.writeFileSync(path.join(distDir, 'llms-full.txt'), llmsFullTxt, 'utf8');

            const aiInfoJson = generateAiInfoJson(siteOrigin);
            fs.writeFileSync(path.join(distDir, 'ai-info.json'), aiInfoJson, 'utf8');
            const wellKnownDir = path.join(distDir, '.well-known');
            fs.mkdirSync(wellKnownDir, {recursive: true});
            fs.writeFileSync(path.join(wellKnownDir, 'ai-overview.json'), aiInfoJson, 'utf8');

            const adsTxt = generateAdsTxt(adsenseClientId);
            if (adsTxt) {
              fs.writeFileSync(path.join(distDir, 'ads.txt'), adsTxt, 'utf8');
            }
          }
        },
      },
    ],
    build: {
      target: 'es2020',
      chunkSizeWarningLimit: 600,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules/three')) return 'vendor-three';
            if (id.includes('node_modules/pdfjs-dist')) return 'vendor-pdf';
            if (id.includes('node_modules/@firebase/firestore') || id.includes('node_modules/firebase/firestore')) {
              return 'vendor-firestore';
            }
            if (id.includes('node_modules/firebase') || id.includes('node_modules/@firebase')) {
              return 'vendor-firebase';
            }
            if (
              id.includes('node_modules/react-markdown') ||
              id.includes('node_modules/katex') ||
              id.includes('node_modules/rehype-katex') ||
              id.includes('node_modules/remark-')
            ) {
              return 'vendor-markdown';
            }
          },
        },
      },
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    optimizeDeps: {
      holdUntilCrawlEnd: true,
      include: [
        'react',
        'react/jsx-runtime',
        'react/jsx-dev-runtime',
        'react-dom',
        'react-dom/client',
        'firebase/app',
        'firebase/auth',
        'firebase/firestore',
        'lucide-react',
        'motion/react',
        'pdfjs-dist',
        'qrcode',
        'react-markdown',
        'rehype-katex',
        'remark-gfm',
        'remark-math',
        'three',
      ],
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch:
        process.env.DISABLE_HMR === 'true'
          ? null
          : {
              ignored: ['**/server/data/**', '**/server/private_notes/**'],
            },
    },
  };
});
