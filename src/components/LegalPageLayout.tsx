import { useEffect, useRef, useState, type ReactNode } from 'react';
import { motion, useReducedMotion, useScroll, useSpring, useTransform } from 'motion/react';
import { ArrowLeft } from 'lucide-react';
import { routeToPath, type PublicPageView } from '../lib/seo';
import { ConanNavbar } from './ConanNavbar';
import { ConanSiteFooter } from './ConanVisionFooter';

export interface LegalSectionTocItem {
  id: string;
  label: string;
}

interface LegalPageLayoutProps {
  currentView: PublicPageView;
  title: string;
  subtitle: string;
  metaItems: string[];
  toc?: LegalSectionTocItem[];
  parentBreadcrumb?: { label: string; view: PublicPageView };
  isSignedIn: boolean;
  onNavigatePage: (view: PublicPageView) => void;
  onNavigateHomeSection: (sectionId: string) => void;
  onOpenWorkspace: () => void;
  children: ReactNode;
}

const ASTRA_EASE = [0.16, 1, 0.3, 1] as const;

export function LegalPageLayout({
  currentView,
  title,
  subtitle,
  metaItems,
  toc = [],
  parentBreadcrumb,
  isSignedIn,
  onNavigatePage,
  onNavigateHomeSection,
  onOpenWorkspace,
  children,
}: LegalPageLayoutProps) {
  const prefersReducedMotion = useReducedMotion();
  const articleRef = useRef<HTMLElement>(null);
  const [activeTocId, setActiveTocId] = useState<string>(toc[0]?.id ?? '');

  // GPU-composited scroll progress rail + parallax header glow (zero React re-renders on scroll)
  const { scrollYProgress, scrollY } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 30,
    restDelta: 0.001,
  });
  const orbY = useTransform(scrollY, [0, 900], [0, 140]);
  const orbScale = useTransform(scrollY, [0, 900], [1, 1.16]);
  const orbOpacity = useTransform(scrollY, [0, 700], [0.95, 0.28]);
  const headerParallaxY = useTransform(scrollY, [0, 420], [0, -24]);
  const headerFade = useTransform(scrollY, [0, 420], [1, 0.72]);

  // Reset active TOC on route change
  useEffect(() => {
    setActiveTocId(toc[0]?.id ?? '');
  }, [currentView, toc]);

  // High-performance IntersectionObserver scroll choreography for every section & card grid
  useEffect(() => {
    const article = articleRef.current;
    if (!article) return;

    const sections = Array.from(article.querySelectorAll<HTMLElement>(':scope > section'));
    if (sections.length === 0) return;

    const reduced =
      prefersReducedMotion ||
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

    if (reduced || typeof IntersectionObserver === 'undefined') {
      article.classList.remove('astra-motion-ready');
      return;
    }

    const revealTargets: HTMLElement[] = [];

    sections.forEach((sec, sectionIdx) => {
      sec.classList.add('astra-section');
      sec.classList.remove('is-revealed');
      revealTargets.push(sec);

      // Automatically cascade card grids inside each section with crisp staggered delays
      const gridCards = Array.from(
        sec.querySelectorAll<HTMLElement>('.grid > a, .grid > div'),
      );
      gridCards.forEach((card, cardIdx) => {
        card.classList.add('astra-card');
        card.classList.remove('is-revealed');
        card.style.setProperty('--astra-delay', `${Math.min(cardIdx, 5) * 24}ms`);
        revealTargets.push(card);
      });

      // Keep the very first section crisp and immediately readable on mount
      if (sectionIdx === 0) {
        requestAnimationFrame(() => {
          sec.classList.add('is-revealed');
          gridCards.forEach((c) => c.classList.add('is-revealed'));
        });
      }
    });

    article.classList.add('astra-motion-ready');

    const revealObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const el = entry.target as HTMLElement;
            el.classList.add('is-revealed');
            revealObserver.unobserve(el);
          }
        }
      },
      {
        rootMargin: '0px 0px -2% 0px',
        threshold: 0.01,
      },
    );

    for (const target of revealTargets) {
      revealObserver.observe(target);
    }

    // Live scrollspy for Table of Contents
    let tocObserver: IntersectionObserver | null = null;
    if (toc.length > 0) {
      const tocSections = sections.filter((s) => Boolean(s.id));
      tocObserver = new IntersectionObserver(
        (entries) => {
          const visible = entries
            .filter((e) => e.isIntersecting)
            .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
          if (visible[0]?.target?.id) {
            setActiveTocId(visible[0].target.id);
          }
        },
        {
          rootMargin: '-18% 0px -62% 0px',
          threshold: 0,
        },
      );
      for (const s of tocSections) {
        tocObserver.observe(s);
      }
    }

    // Safety sweep: ensure anything already above the fold is never stuck hidden
    const sweepTimer = window.setTimeout(() => {
      const vh = window.innerHeight || 900;
      for (const el of revealTargets) {
        if (!el.classList.contains('is-revealed')) {
          const rect = el.getBoundingClientRect();
          if (rect.top < vh * 0.96) {
            el.classList.add('is-revealed');
            revealObserver.unobserve(el);
          }
        }
      }
    }, 180);

    return () => {
      window.clearTimeout(sweepTimer);
      revealObserver.disconnect();
      tocObserver?.disconnect();
    };
  }, [currentView, prefersReducedMotion, toc.length]);

  return (
    <div className="relative flex min-h-[100dvh] flex-col overflow-x-clip bg-[#010205] text-[#f5f7ff]">
      <ConanNavbar
        activeView={currentView}
        onNavigatePage={onNavigatePage}
        onNavigateToSection={onNavigateHomeSection}
        onOpenWorkspace={onOpenWorkspace}
        isSignedIn={isSignedIn}
      />

      {/* Astra-style GPU Scroll Progress Light-Beam pinned neatly beneath navbar */}
      {!prefersReducedMotion && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed top-16 right-0 left-0 z-30 h-[2px] bg-white/[0.04]"
        >
          <motion.div
            style={{ scaleX: smoothProgress, transformOrigin: '0% 50%' }}
            className="h-full w-full bg-gradient-to-r from-indigo-500 via-sky-400 to-violet-400"
          />
        </div>
      )}

      {/* Subtle Scroll-Linked Ambient Depth Glow (single GPU layer, zero layout cost) */}
      <motion.div
        aria-hidden="true"
        style={
          prefersReducedMotion
            ? undefined
            : { y: orbY, scale: orbScale, opacity: orbOpacity }
        }
        className="pointer-events-none fixed inset-x-0 top-0 z-0 h-[520px] bg-[radial-gradient(ellipse_62%_48%_at_50%_0%,rgba(99,102,241,0.16),rgba(56,189,248,0.06)_48%,transparent_78%)]"
      />

      <main className="relative z-10 flex-1 pt-24 pb-20 sm:pt-28 sm:pb-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          {/* Animated Breadcrumb */}
          <motion.nav
            aria-label="Breadcrumb"
            initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: ASTRA_EASE }}
            className="mb-8 flex flex-wrap items-center gap-2 text-xs text-slate-400"
          >
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                onNavigatePage('home');
              }}
              className="inline-flex items-center gap-1.5 text-slate-300 transition-colors hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Home</span>
            </a>
            {parentBreadcrumb && (
              <>
                <span aria-hidden="true">/</span>
                <a
                  href={routeToPath({ view: parentBreadcrumb.view })}
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigatePage(parentBreadcrumb.view);
                  }}
                  className="text-slate-300 transition-colors hover:text-white"
                >
                  {parentBreadcrumb.label}
                </a>
              </>
            )}
            <span aria-hidden="true">/</span>
            <span className="text-slate-200">{title}</span>
          </motion.nav>

          {/* Kinetic Page Header with Parallax Scroll Drift & Masked Title Reveal */}
          <motion.header
            style={
              prefersReducedMotion
                ? undefined
                : { y: headerParallaxY, opacity: headerFade }
            }
            className="relative max-w-3xl pb-8"
          >
            <div className="overflow-hidden">
              <motion.h1
                key={`title-${currentView}`}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 36 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.68, ease: ASTRA_EASE }}
                className="font-display text-3xl font-semibold tracking-tight text-white [text-wrap:balance] sm:text-4xl lg:text-[44px] lg:leading-[1.12]"
              >
                {title}
              </motion.h1>
            </div>

            <motion.p
              key={`sub-${currentView}`}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 22 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.08, ease: ASTRA_EASE }}
              className="mt-4 text-base leading-7 text-slate-300 sm:text-lg sm:leading-8"
            >
              {subtitle}
            </motion.p>

            {metaItems.length > 0 && (
              <motion.div
                key={`meta-${currentView}`}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, delay: 0.16, ease: ASTRA_EASE }}
                className="mt-5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-400"
              >
                {metaItems.map((item, idx) => (
                  <span key={item} className="inline-flex items-center gap-2.5">
                    {idx > 0 && <span aria-hidden="true">·</span>}
                    <span>{item}</span>
                  </span>
                ))}
              </motion.div>
            )}

            {/* Expanding Luminous Hairline Divider */}
            <motion.div
              key={`line-${currentView}`}
              aria-hidden="true"
              initial={prefersReducedMotion ? false : { scaleX: 0, opacity: 0 }}
              animate={{ scaleX: 1, opacity: 1 }}
              transition={{ duration: 0.85, delay: 0.18, ease: ASTRA_EASE }}
              style={{ transformOrigin: '0% 50%' }}
              className="mt-8 h-px w-full bg-gradient-to-r from-indigo-400/50 via-white/15 to-transparent"
            />
          </motion.header>

          {/* Content Grid with Live Scrollspy Sticky Table of Contents */}
          <div
            className={`mt-10 grid grid-cols-1 gap-12 ${
              toc.length > 0 ? 'lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-16' : ''
            }`}
          >
            {toc.length > 0 && (
              <motion.aside
                aria-label="On this page"
                initial={prefersReducedMotion ? false : { opacity: 0, x: -16 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.6, delay: 0.14, ease: ASTRA_EASE }}
                className="hidden lg:block"
              >
                <div className="sticky top-24">
                  <p className="text-xs font-semibold tracking-wide text-slate-400">
                    On this page
                  </p>
                  <ul className="mt-4 space-y-1.5 border-t border-white/8 pt-4 text-sm">
                    {toc.map((item) => {
                      const isActive = activeTocId === item.id;
                      return (
                        <li key={item.id} className="relative">
                          <a
                            href={`#${item.id}`}
                            onClick={() => setActiveTocId(item.id)}
                            className={`block rounded-lg px-2.5 py-1.5 leading-snug transition-colors duration-200 ${
                              isActive
                                ? 'bg-indigo-500/12 font-medium text-white'
                                : 'text-slate-400 hover:text-white'
                            }`}
                          >
                            {item.label}
                          </a>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </motion.aside>
            )}

            <article
              ref={articleRef}
              className="max-w-[72ch] space-y-10 text-[15px] leading-7 text-slate-300 sm:text-base sm:leading-8"
            >
              {children}
            </article>
          </div>
        </div>
      </main>

      <ConanSiteFooter
        onNavigatePage={onNavigatePage}
        onNavigateHomeSection={onNavigateHomeSection}
        onOpenWorkspace={onOpenWorkspace}
      />
    </div>
  );
}
