import type { ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import type { PublicPageView } from '../lib/seo';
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
  return (
    <div className="flex min-h-screen flex-col bg-[#03050c] text-[#f5f7ff]">
      <ConanNavbar
        activeView={currentView}
        onNavigatePage={onNavigatePage}
        onNavigateToSection={onNavigateHomeSection}
        onOpenWorkspace={onOpenWorkspace}
        isSignedIn={isSignedIn}
      />

      <main className="flex-1 pt-24 pb-20 sm:pt-28 sm:pb-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          {/* Clean Breadcrumb matching BreadcrumbList JSON-LD */}
          <nav aria-label="Breadcrumb" className="mb-8 flex flex-wrap items-center gap-2 text-xs text-slate-400">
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
                  href={`/${parentBreadcrumb.view}`}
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
          </nav>

          {/* Page Header */}
          <header className="max-w-3xl border-b border-white/10 pb-8">
            <h1 className="font-display text-3xl font-semibold tracking-tight text-white [text-wrap:balance] sm:text-4xl lg:text-[42px] lg:leading-[1.15]">
              {title}
            </h1>
            <p className="mt-4 text-base leading-7 text-slate-300 sm:text-lg sm:leading-8">
              {subtitle}
            </p>
            {metaItems.length > 0 && (
              <div className="mt-5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-400">
                {metaItems.map((item, idx) => (
                  <span key={item} className="inline-flex items-center gap-2.5">
                    {idx > 0 && <span aria-hidden="true">·</span>}
                    <span>{item}</span>
                  </span>
                ))}
              </div>
            )}
          </header>

          {/* Content Grid with Optional Sticky Table of Contents */}
          <div
            className={`mt-10 grid grid-cols-1 gap-12 ${
              toc.length > 0 ? 'lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-16' : ''
            }`}
          >
            {toc.length > 0 && (
              <aside aria-label="On this page" className="hidden lg:block">
                <div className="sticky top-24">
                  <p className="text-xs font-semibold tracking-wide text-slate-400">
                    On this page
                  </p>
                  <ul className="mt-4 space-y-2.5 border-t border-white/8 pt-4 text-sm">
                    {toc.map((item) => (
                      <li key={item.id}>
                        <a
                          href={`#${item.id}`}
                          className="block leading-snug text-slate-400 transition-colors hover:text-white"
                        >
                          {item.label}
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              </aside>
            )}

            <article className="max-w-[72ch] space-y-10 text-[15px] leading-7 text-slate-300 sm:text-base sm:leading-8">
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
