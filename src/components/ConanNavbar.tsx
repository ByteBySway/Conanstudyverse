import { useState } from 'react';
import { ArrowUpRight, Download, Menu, X } from 'lucide-react';
import { usePlatform } from '../lib/platform';
import { isCbseClassSlug, type PublicPageView } from '../lib/seo';
import { ConanLogoMark } from './ConanLogoMark';
import { PWAInstallButton } from './PWAInstallPrompt';

interface ConanNavbarProps {
  activeView?: PublicPageView;
  onNavigatePage: (view: PublicPageView) => void;
  onNavigateToSection: (sectionId: string) => void;
  onOpenWorkspace?: () => void;
  onOpenDownload?: () => void;
  onOpenMotion?: () => void;
  isSignedIn?: boolean;
}

export function ConanNavbar({
  activeView = 'home',
  onNavigatePage,
  onNavigateToSection,
  onOpenWorkspace,
  onOpenDownload,
  onOpenMotion,
  isSignedIn = false,
}: ConanNavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { isNativeAndroid } = usePlatform();

  const handleLinkPage = (view: PublicPageView) => {
    setMobileMenuOpen(false);
    onNavigatePage(view);
  };

  const handleConanVerseClick = () => {
    setMobileMenuOpen(false);
    onNavigateToSection('conan-verse');
  };

  const navLinkClasses = (isActive: boolean) =>
    `min-h-[44px] inline-flex items-center text-[13px] lg:text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
      isActive ? 'text-white underline underline-offset-8 decoration-indigo-400' : 'text-slate-300 hover:text-white'
    }`;

  return (
    <header className="fixed top-0 right-0 left-0 z-40 border-b border-white/8 bg-[#010205]/88 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:gap-6 lg:px-8">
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
          <ConanLogoMark className="h-8 w-8 transition-transform duration-150 group-hover:scale-105" />
          <span className="font-display text-base font-semibold tracking-[0.18em] text-white sm:text-lg">
            CONAN AI
          </span>
        </a>

        {/* Zone 2: Clean Single-Line Navigation Links */}
        <nav aria-label="Primary navigation" className="hidden items-center gap-4 md:flex lg:gap-7">
          {!isNativeAndroid && (
            <a
              href="/download"
              onClick={(e) => {
                e.preventDefault();
                setMobileMenuOpen(false);
                if (onOpenDownload) {
                  onOpenDownload();
                } else {
                  onNavigatePage('download');
                }
              }}
              className={`min-h-[44px] inline-flex items-center gap-1.5 text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 lg:text-sm ${
                activeView === 'download'
                  ? 'text-emerald-200 underline underline-offset-8 decoration-emerald-400'
                  : 'text-emerald-300 hover:text-white'
              }`}
            >
              <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Download App</span>
            </a>
          )}
          <a
            href="/motion"
            onClick={(e) => {
              e.preventDefault();
              setMobileMenuOpen(false);
              if (onOpenMotion) {
                onOpenMotion();
              } else {
                window.history.pushState(null, '', '/motion');
                window.dispatchEvent(new PopStateEvent('popstate'));
              }
            }}
            className="min-h-[44px] inline-flex items-center text-[13px] font-medium text-indigo-300 transition-colors hover:text-white whitespace-nowrap shrink-0 lg:text-sm"
          >
            Motion
          </a>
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
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-[#03050c] transition-colors hover:bg-indigo-100 whitespace-nowrap shrink-0 sm:px-5"
          >
            <span>{isSignedIn ? 'Open Chat' : 'Start Free'}</span>
            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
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
          className="border-t border-white/10 bg-[#010205]/98 px-4 py-3 md:hidden"
        >
          <div className="flex flex-col space-y-1 text-sm">
            {!isNativeAndroid && (
              <a
                href="/download"
                onClick={(e) => {
                  e.preventDefault();
                  setMobileMenuOpen(false);
                  if (onOpenDownload) {
                    onOpenDownload();
                  } else {
                    onNavigatePage('download');
                  }
                }}
                className="flex items-center gap-2 rounded-lg px-3 py-2.5 font-medium text-emerald-300 hover:bg-white/[0.06] hover:text-white"
              >
                <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Download for Android</span>
              </a>
            )}
            <a
              href="/motion"
              onClick={(e) => {
                e.preventDefault();
                setMobileMenuOpen(false);
                if (onOpenMotion) {
                  onOpenMotion();
                } else {
                  window.history.pushState(null, '', '/motion');
                  window.dispatchEvent(new PopStateEvent('popstate'));
                }
              }}
              className="rounded-lg px-3 py-2.5 font-medium text-indigo-300 hover:bg-white/[0.06] hover:text-white"
            >
              CONAN Motion (AI Animation)
            </a>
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
              href="/#conan-verse"
              onClick={(e) => {
                e.preventDefault();
                handleConanVerseClick();
              }}
              className="rounded-lg px-3 py-2.5 text-slate-200 hover:bg-white/[0.06] hover:text-white"
            >
              Conan Verse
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
            <div className="pt-2">
              <PWAInstallButton className="flex w-full min-h-[42px] items-center justify-center gap-2 rounded-xl border border-indigo-400/35 bg-indigo-500/15 px-3 py-2.5 text-xs font-semibold text-indigo-100 transition hover:bg-indigo-500/25" />
            </div>
          </div>
        </nav>
      )}
    </header>
  );
}
