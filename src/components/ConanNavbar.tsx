import { useState, type MouseEvent } from 'react';
import { ArrowUpRight, Menu, X } from 'lucide-react';
import { useJourneyMotionPrefs } from '../lib/devicePerf';
import { isCbseClassSlug, type PublicPageView } from '../lib/seo';
import { ConanLogoMark } from './ConanLogoMark';
import { useJourneyTransition } from './journey/JourneyTransition';

export type ConanNavbarActiveView = PublicPageView | 'chat' | 'motion' | 'story';

interface ConanNavbarProps {
  activeView?: ConanNavbarActiveView;
  onNavigatePage: (view: PublicPageView) => void;
  onNavigateToSection?: (sectionId: string) => void;
  onOpenWorkspace?: () => void;
  onOpenMotion?: () => void;
  isSignedIn?: boolean;
}

function ActiveLightDot() {
  return (
    <span
      aria-hidden="true"
      className="h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-400 shadow-[0_0_8px_2px_rgba(129,140,248,0.7)]"
    />
  );
}

export function ConanNavbar({
  activeView = 'home',
  onNavigatePage,
  onNavigateToSection,
  onOpenWorkspace,
  onOpenMotion,
  isSignedIn = false,
}: ConanNavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { liteEffects } = useJourneyMotionPrefs();
  const { transitionTo } = useJourneyTransition();

  const originFromEvent = (e: MouseEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: rect.left + rect.width * 0.5, y: rect.top + rect.height * 0.5 };
  };

  const handleLinkPage = (view: PublicPageView, e?: MouseEvent<HTMLElement>) => {
    setMobileMenuOpen(false);
    if (view === activeView) {
      if (view === 'home') {
        window.scrollTo({ top: 0, behavior: liteEffects ? 'auto' : 'smooth' });
      }
      return;
    }
    const origin = e ? originFromEvent(e) : undefined;
    transitionTo(() => onNavigatePage(view), origin);
  };

  const handleOpenMotionClick = (e: MouseEvent<HTMLElement>) => {
    setMobileMenuOpen(false);
    if (activeView === 'motion') return;
    if (onOpenMotion) {
      onOpenMotion();
      return;
    }
    const origin = originFromEvent(e);
    transitionTo(() => {
      window.history.pushState(null, '', '/motion');
      window.dispatchEvent(new PopStateEvent('popstate'));
      window.scrollTo({ top: 0, behavior: 'auto' });
    }, origin);
  };

  const handleOpenChatClick = () => {
    setMobileMenuOpen(false);
    if (activeView === 'chat') return;
    if (onOpenWorkspace) {
      onOpenWorkspace();
    }
  };

  const handleConanVerseClick = () => {
    setMobileMenuOpen(false);
    if (onNavigateToSection) {
      onNavigateToSection('conan-verse');
    } else {
      onNavigatePage('home');
    }
  };

  const isStoryActive = activeView === 'story';
  const isStudyActive =
    activeView === 'study' || activeView === 'cbse-ai-tutor' || isCbseClassSlug(activeView);
  const isDailyDropActive = activeView === 'daily-drop';
  const isDuelActive = activeView === 'duel';
  const isMotionActive = activeView === 'motion';

  const navLinkClasses = (isActive: boolean) =>
    `min-h-[44px] inline-flex items-center gap-2 text-[13px] lg:text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
      isActive
        ? 'text-white underline underline-offset-8 decoration-indigo-400'
        : 'text-slate-400 hover:text-white'
    }`;

  const mobileLinkClasses = (isActive: boolean) =>
    `flex min-h-[44px] items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-sm transition-colors ${
      isActive
        ? 'border border-indigo-400/35 bg-indigo-500/15 font-semibold text-white'
        : 'text-slate-200 hover:bg-white/[0.06] hover:text-white'
    }`;

  return (
    <header
      className="fixed top-0 right-0 left-0 z-40 border-b border-white/[0.08] bg-[#050814]/90 backdrop-blur-sm"
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-3 sm:gap-3 sm:px-6 lg:gap-6 lg:px-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            handleLinkPage('home', e);
          }}
          aria-current={activeView === 'home' ? 'page' : undefined}
          className="group inline-flex min-h-[44px] shrink-0 items-center gap-2 text-white whitespace-nowrap focus:outline-none sm:gap-2.5"
          aria-label="CONAN AI home"
        >
          <ConanLogoMark className="h-7 w-7 transition-transform duration-150 group-hover:scale-105 sm:h-8 sm:w-8" />
          <span className="font-display text-[15px] font-semibold tracking-[0.16em] text-white sm:text-lg sm:tracking-[0.18em]">
            CONAN AI
          </span>
        </a>

        {/* Zone 2: Clean Single-Line Navigation Links (Story Order) */}
        <nav aria-label="Primary navigation" className="hidden items-center gap-4 md:flex lg:gap-6">
          <a
            href="/story"
            onClick={(e) => {
              e.preventDefault();
              handleLinkPage('story', e);
            }}
            aria-current={isStoryActive ? 'page' : undefined}
            className={navLinkClasses(isStoryActive)}
          >
            {isStoryActive && <ActiveLightDot />}
            <span>Story</span>
          </a>
          <a
            href="/study"
            onClick={(e) => {
              e.preventDefault();
              handleLinkPage('study', e);
            }}
            aria-current={isStudyActive ? 'page' : undefined}
            className={navLinkClasses(isStudyActive)}
          >
            {isStudyActive && <ActiveLightDot />}
            <span>Study Zone</span>
          </a>
          <a
            href="/daily-drop"
            onClick={(e) => {
              e.preventDefault();
              handleLinkPage('daily-drop', e);
            }}
            aria-current={isDailyDropActive ? 'page' : undefined}
            className={navLinkClasses(isDailyDropActive)}
          >
            {isDailyDropActive && <ActiveLightDot />}
            <span>Daily Drop</span>
          </a>
          <a
            href="/duel"
            onClick={(e) => {
              e.preventDefault();
              handleLinkPage('duel', e);
            }}
            aria-current={isDuelActive ? 'page' : undefined}
            className={navLinkClasses(isDuelActive)}
          >
            {isDuelActive && <ActiveLightDot />}
            <span>Duel</span>
          </a>
          <a
            href="/motion"
            onClick={(e) => {
              e.preventDefault();
              handleOpenMotionClick(e);
            }}
            aria-current={isMotionActive ? 'page' : undefined}
            className={navLinkClasses(isMotionActive)}
          >
            {isMotionActive && <ActiveLightDot />}
            <span>Motion</span>
          </a>
        </nav>

        {/* Zone 3: Single Primary Action + Mobile Menu Trigger */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={handleOpenChatClick}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full border border-indigo-200/30 bg-[#f5f7ff] px-3.5 py-2 text-[13px] font-semibold text-[#050814] shadow-[0_6px_24px_rgba(99,102,241,0.28)] transition-all duration-150 hover:bg-indigo-100 sm:min-h-[44px] sm:px-5 sm:text-sm whitespace-nowrap shrink-0"
          >
            <span>Open Chat</span>
            <ArrowUpRight className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/15 text-slate-200 transition-colors hover:border-indigo-400/40 hover:text-white md:hidden"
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
          className="border-t border-white/10 bg-[#050814]/98 px-3 py-3 md:hidden"
        >
          <div className="flex flex-col space-y-1 text-sm">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                handleLinkPage('home', e);
              }}
              aria-current={activeView === 'home' ? 'page' : undefined}
              className={mobileLinkClasses(activeView === 'home')}
            >
              <span>Home</span>
              {activeView === 'home' && <ActiveLightDot />}
            </a>
            <a
              href="/story"
              onClick={(e) => {
                e.preventDefault();
                handleLinkPage('story', e);
              }}
              aria-current={isStoryActive ? 'page' : undefined}
              className={mobileLinkClasses(isStoryActive)}
            >
              <span>Story (What is CONAN AI?)</span>
              {isStoryActive && <ActiveLightDot />}
            </a>
            <a
              href="/chat"
              onClick={(e) => {
                e.preventDefault();
                handleOpenChatClick();
              }}
              aria-current={activeView === 'chat' ? 'page' : undefined}
              className={mobileLinkClasses(activeView === 'chat')}
            >
              <span>Open Chat</span>
              {activeView === 'chat' && <ActiveLightDot />}
            </a>
            <a
              href="/study"
              onClick={(e) => {
                e.preventDefault();
                handleLinkPage('study', e);
              }}
              aria-current={isStudyActive ? 'page' : undefined}
              className={mobileLinkClasses(isStudyActive)}
            >
              <span>Study Zone (Classes 6–12)</span>
              {isStudyActive && <ActiveLightDot />}
            </a>
            <a
              href="/daily-drop"
              onClick={(e) => {
                e.preventDefault();
                handleLinkPage('daily-drop', e);
              }}
              aria-current={isDailyDropActive ? 'page' : undefined}
              className={mobileLinkClasses(isDailyDropActive)}
            >
              <span>Daily Drop</span>
              {isDailyDropActive && <ActiveLightDot />}
            </a>
            <a
              href="/duel"
              onClick={(e) => {
                e.preventDefault();
                handleLinkPage('duel', e);
              }}
              aria-current={isDuelActive ? 'page' : undefined}
              className={mobileLinkClasses(isDuelActive)}
            >
              <span>Duel (1v1 Quiz)</span>
              {isDuelActive && <ActiveLightDot />}
            </a>
            <a
              href="/motion"
              onClick={(e) => {
                e.preventDefault();
                handleOpenMotionClick(e);
              }}
              aria-current={isMotionActive ? 'page' : undefined}
              className={mobileLinkClasses(isMotionActive)}
            >
              <span>Motion (2D Animation)</span>
              {isMotionActive && <ActiveLightDot />}
            </a>

            <div className="my-1.5 border-t border-white/10" />

            <a
              href="/cbse-ai-tutor"
              onClick={(e) => {
                e.preventDefault();
                handleLinkPage('cbse-ai-tutor', e);
              }}
              aria-current={activeView === 'cbse-ai-tutor' ? 'page' : undefined}
              className={mobileLinkClasses(activeView === 'cbse-ai-tutor')}
            >
              <span>CBSE &amp; NCERT Guides</span>
              {activeView === 'cbse-ai-tutor' && <ActiveLightDot />}
            </a>
            <a
              href="/#conan-verse"
              onClick={(e) => {
                e.preventDefault();
                handleConanVerseClick();
              }}
              className={mobileLinkClasses(false)}
            >
              <span>Explore Home</span>
            </a>
            <a
              href="/about"
              onClick={(e) => {
                e.preventDefault();
                handleLinkPage('about', e);
              }}
              aria-current={activeView === 'about' ? 'page' : undefined}
              className={mobileLinkClasses(activeView === 'about')}
            >
              <span>About Us</span>
              {activeView === 'about' && <ActiveLightDot />}
            </a>
            <a
              href="/privacy-policy"
              onClick={(e) => {
                e.preventDefault();
                handleLinkPage('privacy-policy', e);
              }}
              aria-current={activeView === 'privacy-policy' ? 'page' : undefined}
              className={mobileLinkClasses(activeView === 'privacy-policy')}
            >
              <span>Privacy Policy</span>
              {activeView === 'privacy-policy' && <ActiveLightDot />}
            </a>
            <a
              href="/dpdp-compliance"
              onClick={(e) => {
                e.preventDefault();
                handleLinkPage('dpdp-compliance', e);
              }}
              aria-current={activeView === 'dpdp-compliance' ? 'page' : undefined}
              className={mobileLinkClasses(activeView === 'dpdp-compliance')}
            >
              <span>DPDP Act 2023</span>
              {activeView === 'dpdp-compliance' && <ActiveLightDot />}
            </a>
            <a
              href="/contact"
              onClick={(e) => {
                e.preventDefault();
                handleLinkPage('contact', e);
              }}
              aria-current={activeView === 'contact' ? 'page' : undefined}
              className={mobileLinkClasses(activeView === 'contact')}
            >
              <span>Contact Us</span>
              {activeView === 'contact' && <ActiveLightDot />}
            </a>
          </div>
        </nav>
      )}
    </header>
  );
}
