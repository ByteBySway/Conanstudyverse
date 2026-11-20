import { ArrowUpRight, Pause, Play, Trophy, User } from 'lucide-react';
import type { StudentProfile } from '../types/studyverse';

interface NavbarProps {
  student: StudentProfile | null;
  watchedCount: number;
  focusMinutes: number;
  focusActive: boolean;
  rankScore: number;
  onToggleFocus: () => void;
  onOpenDashboard: () => void;
  onOpenLeaderboard: () => void;
  onNavigateSection: (sectionId: 'top' | 'videos' | 'more-features') => void;
}

export function Navbar({
  student,
  watchedCount,
  focusMinutes,
  focusActive,
  rankScore,
  onToggleFocus,
  onOpenDashboard,
  onOpenLeaderboard,
  onNavigateSection,
}: NavbarProps) {
  return (
    <header className="fixed inset-x-0 top-0 z-40 border-b border-white/10 bg-[#05070d]/95">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-3 sm:gap-4 sm:px-8">
        {/* Brand + CLASS 10 Badge */}
        <button
          type="button"
          onClick={() => onNavigateSection('top')}
          className="flex items-center gap-2 sm:gap-3 whitespace-nowrap shrink-0 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e5c158]/60"
        >
          <span className="font-display text-xl sm:text-2xl font-semibold tracking-[0.12em] sm:tracking-[0.14em] text-[#f4f1ea]">
            STUDYVERSE
          </span>
          <span className="hidden min-[390px]:inline-block rounded border border-[#e5c158]/45 bg-[#e5c158]/10 px-1.5 py-0.5 sm:px-2 text-[9px] sm:text-[10px] font-semibold tracking-[0.16em] sm:tracking-[0.18em] text-[#e5c158]">
            CLASS 10
          </span>
        </button>

        {/* Navigation Links */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300">
          <button
            type="button"
            onClick={() => onNavigateSection('videos')}
            className="whitespace-nowrap shrink-0 rounded px-1 py-0.5 transition-colors hover:text-[#e5c158] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e5c158]/60"
          >
            Videos
          </button>
          <button
            type="button"
            onClick={onOpenLeaderboard}
            className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded px-1 py-0.5 transition-colors hover:text-[#e5c158] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e5c158]/60"
          >
            <Trophy className="h-3.5 w-3.5 text-[#e5c158]" aria-hidden="true" />
            <span>Leaderboard</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateSection('more-features')}
            className="whitespace-nowrap shrink-0 rounded px-1 py-0.5 transition-colors hover:text-[#e5c158] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e5c158]/60"
          >
            More Features
          </button>
        </nav>

        {/* Actions: Mobile Leaderboard, Active Focus Timer + Google Sign-In / Growth Dashboard */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onOpenLeaderboard}
            aria-label="Open Leaderboard"
            className="md:hidden inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-[#0a0d16] text-[#e5c158] transition-colors hover:border-[#e5c158]/50"
          >
            <Trophy className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onToggleFocus}
            title="Active study focus timer for your Conan Leaderboard Rank"
            className={`hidden sm:inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
              focusActive
                ? 'border-emerald-400/50 bg-emerald-500/10 text-emerald-300'
                : 'border-white/15 bg-[#0a0d16] text-slate-300 hover:border-[#e5c158]/45 hover:text-[#e5c158]'
            }`}
          >
            {focusActive ? (
              <Pause className="h-3 w-3" aria-hidden="true" />
            ) : (
              <Play className="h-3 w-3 text-[#e5c158]" aria-hidden="true" />
            )}
            <span className="font-mono-tabular">Focus {focusMinutes}m</span>
          </button>

          <button
            type="button"
            onClick={onOpenDashboard}
            className="inline-flex items-center gap-1.5 sm:gap-2 whitespace-nowrap shrink-0 rounded-lg border border-[#e5c158]/50 bg-[#e5c158] px-3 py-2 sm:px-4 text-xs sm:text-sm font-semibold text-[#05070d] transition-transform duration-150 hover:bg-[#ecd078] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e5c158]"
          >
            <User className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {student ? (
              <>
                <span className="sm:hidden">
                  {student.name.split(' ')[0]} · {rankScore}p
                </span>
                <span className="hidden sm:inline">
                  {student.name.split(' ')[0]} · {watchedCount} Watched · {rankScore} pts
                </span>
              </>
            ) : (
              <span>Sign In</span>
            )}
            <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          </button>
        </div>
      </div>
    </header>
  );
}
