import { memo } from 'react';
import { Archive, ArrowUpRight, Clock, LogIn, Target, Trophy, User, Users } from 'lucide-react';
import type { StudentProfile } from '../types/studyverse';

interface NavbarProps {
  student: StudentProfile | null;
  focusMinutes: number;
  focusRunning: boolean;
  rankScore: number;
  onOpenFocusSection: () => void;
  onOpenPyqBank: () => void;
  onOpenTestSkill: () => void;
  onOpenStudyCircle: () => void;
  onOpenDashboard: () => void;
  onOpenAuth: (mode?: 'login' | 'signup') => void;
  onOpenLeaderboard: () => void;
  onNavigateSection: (sectionId: 'top' | 'subjects' | 'focus-studio') => void;
}

export const Navbar = memo(function Navbar({
  student,
  focusMinutes,
  focusRunning,
  rankScore,
  onOpenFocusSection,
  onOpenPyqBank,
  onOpenTestSkill,
  onOpenStudyCircle,
  onOpenDashboard,
  onOpenAuth,
  onOpenLeaderboard,
  onNavigateSection,
}: NavbarProps) {
  return (
    <header className="fixed inset-x-0 top-0 z-40 border-b border-white/10 bg-[#05070d]/95">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-3 sm:gap-4 sm:px-8">
        {/* Brand + CLASS 10 Badge */}
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            onNavigateSection('top');
          }}
          className="flex items-center gap-2 sm:gap-3 whitespace-nowrap shrink-0 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e5c158]/60"
        >
          <span className="font-display text-xl sm:text-2xl font-semibold tracking-[0.12em] sm:tracking-[0.14em] text-[#f4f1ea]">
            STUDYVERSE
          </span>
          <span className="hidden min-[390px]:inline-block rounded border border-[#e5c158]/45 bg-[#e5c158]/10 px-1.5 py-0.5 sm:px-2 text-[9px] sm:text-[10px] font-semibold tracking-[0.16em] sm:tracking-[0.18em] text-[#e5c158]">
            CLASS 10
          </span>
        </a>

        {/* Navigation Links */}
        <nav aria-label="Primary Navigation" className="hidden md:flex items-center gap-4 lg:gap-5 text-sm font-medium text-slate-300">
          <a
            href="/#subjects"
            onClick={(e) => {
              e.preventDefault();
              onNavigateSection('subjects');
            }}
            className="whitespace-nowrap shrink-0 rounded px-1 py-0.5 transition-colors hover:text-[#e5c158] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e5c158]/60"
          >
            Subjects
          </a>
          <a
            href="/pyq-bank"
            onClick={(e) => {
              e.preventDefault();
              onOpenPyqBank();
            }}
            className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded px-1 py-0.5 transition-colors hover:text-[#e5c158] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e5c158]/60"
          >
            <Archive className="h-3.5 w-3.5 text-[#e5c158]" aria-hidden="true" />
            <span>PYQ Bank</span>
          </a>
          <a
            href="/test-skill"
            onClick={(e) => {
              e.preventDefault();
              onOpenTestSkill();
            }}
            className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded px-1 py-0.5 transition-colors hover:text-[#e5c158] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e5c158]/60"
          >
            <Target className="h-3.5 w-3.5 text-[#e5c158]" aria-hidden="true" />
            <span>Test Skill</span>
          </a>
          <a
            href="/study-circle"
            onClick={(e) => {
              e.preventDefault();
              onOpenStudyCircle();
            }}
            className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded px-1 py-0.5 transition-colors hover:text-[#e5c158] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e5c158]/60"
          >
            <Users className="h-3.5 w-3.5 text-[#e5c158]" aria-hidden="true" />
            <span>Study Circle</span>
          </a>
          <a
            href="/#focus-studio"
            onClick={(e) => {
              e.preventDefault();
              onOpenFocusSection();
            }}
            className="whitespace-nowrap shrink-0 rounded px-1 py-0.5 transition-colors hover:text-[#e5c158] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e5c158]/60"
          >
            Focus Studio
          </a>
          <button
            type="button"
            onClick={onOpenLeaderboard}
            className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded px-1 py-0.5 transition-colors hover:text-[#e5c158] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e5c158]/60"
          >
            <Trophy className="h-3.5 w-3.5 text-[#e5c158]" aria-hidden="true" />
            <span>Leaderboard</span>
          </button>
        </nav>

        {/* Actions: Mobile PYQ, Test Skill & Leaderboard, Focus Studio Trigger + Login / Growth Dashboard */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          <a
            href="/pyq-bank"
            onClick={(e) => {
              e.preventDefault();
              onOpenPyqBank();
            }}
            aria-label="Open 10 Years PYQ Bank"
            className="md:hidden inline-flex h-9 items-center justify-center gap-1 rounded-lg border border-white/15 bg-[#0a0d16] px-2 text-[11px] font-semibold text-[#e5c158] transition-colors hover:border-[#e5c158]/50"
          >
            <Archive className="h-3.5 w-3.5" aria-hidden="true" />
            <span>PYQ</span>
          </a>

          <a
            href="/test-skill"
            onClick={(e) => {
              e.preventDefault();
              onOpenTestSkill();
            }}
            aria-label="Open Test Skill PYQ Quizzes"
            className="md:hidden inline-flex h-9 items-center justify-center gap-1 rounded-lg border border-white/15 bg-[#0a0d16] px-2 text-[11px] font-semibold text-[#e5c158] transition-colors hover:border-[#e5c158]/50"
          >
            <Target className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Quiz</span>
          </a>

          <a
            href="/study-circle"
            onClick={(e) => {
              e.preventDefault();
              onOpenStudyCircle();
            }}
            aria-label="Open Study Circle Peer Community"
            className="md:hidden inline-flex h-9 items-center justify-center gap-1 rounded-lg border border-white/15 bg-[#0a0d16] px-2 text-[11px] font-semibold text-[#e5c158] transition-colors hover:border-[#e5c158]/50"
          >
            <Users className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Circle</span>
          </a>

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
            onClick={onOpenFocusSection}
            title="Open Focus Flash Card Timer (+10 XP / 30 min)"
            className={`hidden sm:inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
              focusRunning
                ? 'border-emerald-400/50 bg-emerald-500/10 text-emerald-300'
                : 'border-white/15 bg-[#0a0d16] text-slate-300 hover:border-[#e5c158]/45 hover:text-[#e5c158]'
            }`}
          >
            <Clock className="h-3.5 w-3.5 text-[#e5c158]" aria-hidden="true" />
            <span className="font-mono-tabular">
              {focusRunning ? `Focusing · ${focusMinutes}m` : `Focus ${focusMinutes}m`}
            </span>
          </button>

          {student ? (
            <button
              type="button"
              onClick={onOpenDashboard}
              className="inline-flex items-center gap-1.5 sm:gap-2 whitespace-nowrap shrink-0 rounded-lg border border-[#e5c158]/50 bg-[#e5c158] px-3 py-2 sm:px-4 text-xs sm:text-sm font-semibold text-[#05070d] transition-transform duration-150 hover:bg-[#ecd078] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e5c158]"
            >
              <User className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="sm:hidden">
                {student.name.split(' ')[0]} · {rankScore}p
              </span>
              <span className="hidden sm:inline">
                {student.name.split(' ')[0]} · {rankScore} pts
              </span>
              <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="inline-flex items-center gap-1.5 sm:gap-2 whitespace-nowrap shrink-0 rounded-lg border border-[#e5c158]/50 bg-[#e5c158] px-3 py-2 sm:px-4 text-xs sm:text-sm font-semibold text-[#05070d] transition-transform duration-150 hover:bg-[#ecd078] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e5c158]"
            >
              <LogIn className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Login / Sign Up</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
});
