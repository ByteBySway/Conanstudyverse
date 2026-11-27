import { ArrowUpRight } from 'lucide-react';

interface ConanNavbarProps {
  onNavigateToSection: (sectionId: string) => void;
  onOpenWorkspace?: () => void;
  isSignedIn?: boolean;
}

export function ConanNavbar({
  onNavigateToSection,
  onOpenWorkspace,
  isSignedIn = false,
}: ConanNavbarProps) {
  return (
    <header className="fixed top-0 right-0 left-0 z-40 border-b border-white/8 bg-[#03050c]/65 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="group inline-flex min-h-[44px] items-center gap-2.5 text-white focus:outline-none"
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
          <span className="font-display text-base font-semibold tracking-[0.22em] text-white sm:text-lg">
            CONAN AI
          </span>
        </a>

        <nav aria-label="Primary navigation" className="hidden items-center gap-8 md:flex">
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="min-h-[44px] text-xs font-medium tracking-[0.14em] text-slate-300 uppercase transition-colors hover:text-white"
          >
            Universe
          </button>
          <button
            type="button"
            onClick={() => onNavigateToSection('subjects')}
            className="min-h-[44px] text-xs font-medium tracking-[0.14em] text-slate-300 uppercase transition-colors hover:text-white"
          >
            Subjects
          </button>
          <button
            type="button"
            onClick={() => onNavigateToSection('vision')}
            className="min-h-[44px] text-xs font-medium tracking-[0.14em] text-slate-300 uppercase transition-colors hover:text-white"
          >
            Vision
          </button>
        </nav>

        <button
          type="button"
          onClick={() => (onOpenWorkspace ? onOpenWorkspace() : onNavigateToSection('subjects'))}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-white/20 bg-white/8 px-4 py-2 text-[11px] font-semibold tracking-[0.14em] text-white uppercase transition-all hover:border-indigo-300/60 hover:bg-white hover:text-[#03050c] sm:px-5 sm:text-xs"
        >
          <span>{isSignedIn ? 'Open Chat' : 'Sign In'}</span>
          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </header>
  );
}
