import { useState } from 'react';
import { ArrowUpRight, Menu, X } from 'lucide-react';
import { isCbseClassSlug, type PublicPageView } from '../lib/seo';

interface ConanNavbarProps {
  activeView?: PublicPageView;
  onNavigatePage: (view: PublicPageView) => void;
  onNavigateToSection: (sectionId: string) => void;
  onOpenWorkspace?: () => void;
  isSignedIn?: boolean;
}

export function ConanNavbar({
  activeView = 'home',
  onNavigatePage,
  onNavigateToSection,
  onOpenWorkspace,
  isSignedIn = false,
}: ConanNavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLinkPage = (view: PublicPageView) => {
    setMobileMenuOpen(false);
    onNavigatePage(view);
  };

  const handleSubjectsClick = () => {
    setMobileMenuOpen(false);
    if (activeView === 'home') {
      onNavigateToSection('subjects');
    } else {
      onNavigatePage('home');
      window.setTimeout(() => onNavigateToSection('subjects'), 80);
    }
  };

  const navLinkClasses = (isActive: boolean) =>
    `min-h-[44px] inline-flex items-center text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
      isActive ? 'text-white underline underline-offset-8 decoration-indigo-400' : 'text-slate-300 hover:text-white'
    }`;

  return (
    <header className="fixed top-0 right-0 left-0 z-40 border-b border-white/8 bg-[#03050c]/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-6 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            setMobileMenuOpen(false);
            if (activeView === 'home') {
              window.scrollTo({ top: 0, behavior: 'smooth' });
            } else {
              onNavigatePage('home');
            }
          }}
          className="group inline-flex min-h-[44px] shrink-0 items-center gap-2.5 text-white whitespace-nowrap focus:outline-none"
          aria-label="CONAN AI home"
        >
          <svg
            viewBox="0 0 32 32"
            className="h-7 w-7 shrink-0 text-white transition-transform duration-300 group-hover:scale-105"
            fill="none"
            aria-hidden="true"
          >
            <circle cx="16" cy="16" r="13.5" stroke="currentColor" strokeOpacity="0.24" />
            <ellipse
              cx="16"
              cy="16"
              rx="13.5"
              ry="5.2"
              transform="rotate(-24 16 16)"
              stroke="#93c5fd"
              strokeOpacity="0.85"
              strokeWidth="1.25"
            />
            <circle cx="16" cy="16" r="4.5" fill="currentColor" />
            <circle cx="26.2" cy="11.4" r="1.7" fill="#a78bfa" />
          </svg>
          <span className="font-display text-base font-semibold tracking-[0.18em] text-white sm:text-lg">
            CONAN AI
          </span>
        </a>

        {/* Zone 2: 4 Clean Single-Line Navigation Links */}
        <nav aria-label="Primary navigation" className="hidden items-center gap-7 md:flex">
          <a
            href="/cbse-ai-tutor"
            onClick={(e) => {
              e.preventDefault();
              handleLinkPage('cbse-ai-tutor');
            }}
            className={navLinkClasses(
              activeView === 'cbse-ai-tutor' || isCbseClassSlug(activeView),
            )}
          >
            CBSE Guides
          </a>
          <a
            href="/about"
            onClick={(e) => {
              e.preventDefault();
              handleLinkPage('about');
            }}
            className={navLinkClasses(activeView === 'about')}
          >
            About Us
          </a>
          <a
            href="/privacy-policy"
            onClick={(e) => {
              e.preventDefault();
              handleLinkPage('privacy-policy');
            }}
            className={navLinkClasses(
              activeView === 'privacy-policy' || activeView === 'dpdp-compliance',
            )}
          >
            Privacy
          </a>
          <a
            href="/contact"
            onClick={(e) => {
              e.preventDefault();
              handleLinkPage('contact');
            }}
            className={navLinkClasses(activeView === 'contact')}
          >
            Contact
          </a>
        </nav>

        {/* Zone 3: Single Primary Action + Mobile Menu Trigger */}
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              if (onOpenWorkspace) onOpenWorkspace();
            }}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-[#03050c] transition-colors hover:bg-indigo-100 whitespace-nowrap shrink-0 sm:px-5"
          >
            <span>{isSignedIn ? 'Open Chat' : 'Sign In'}</span>
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/12 text-slate-200 transition-colors hover:border-white/25 hover:text-white md:hidden"
          >
            {mobileMenuOpen ? (
              <X className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Menu className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <nav
          aria-label="Mobile navigation"
          className="border-t border-white/10 bg-[#050814]/98 px-4 py-3 md:hidden"
        >
          <div className="flex flex-col space-y-1 text-sm">
            <a
              href="/cbse-ai-tutor"
              onClick={(e) => {
                e.preventDefault();
                handleLinkPage('cbse-ai-tutor');
              }}
              className="rounded-lg px-3 py-2.5 text-slate-200 hover:bg-white/[0.06] hover:text-white"
            >
              CBSE &amp; NCERT Guides (Class 6–12)
            </a>
            <a
              href="/#subjects"
              onClick={(e) => {
                e.preventDefault();
                handleSubjectsClick();
              }}
              className="rounded-lg px-3 py-2.5 text-slate-200 hover:bg-white/[0.06] hover:text-white"
            >
              Subjects
            </a>
            <a
              href="/about"
              onClick={(e) => {
                e.preventDefault();
                handleLinkPage('about');
              }}
              className="rounded-lg px-3 py-2.5 text-slate-200 hover:bg-white/[0.06] hover:text-white"
            >
              About Us
            </a>
            <a
              href="/privacy-policy"
              onClick={(e) => {
                e.preventDefault();
                handleLinkPage('privacy-policy');
              }}
              className="rounded-lg px-3 py-2.5 text-slate-200 hover:bg-white/[0.06] hover:text-white"
            >
              Privacy Policy
            </a>
            <a
              href="/dpdp-compliance"
              onClick={(e) => {
                e.preventDefault();
                handleLinkPage('dpdp-compliance');
              }}
              className="rounded-lg px-3 py-2.5 text-slate-200 hover:bg-white/[0.06] hover:text-white"
            >
              DPDP Act 2023 Compliance
            </a>
            <a
              href="/contact"
              onClick={(e) => {
                e.preventDefault();
                handleLinkPage('contact');
              }}
              className="rounded-lg px-3 py-2.5 text-slate-200 hover:bg-white/[0.06] hover:text-white"
            >
              Contact Us
            </a>
          </div>
        </nav>
      )}
    </header>
  );
}
