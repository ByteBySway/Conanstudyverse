import { memo } from 'react';
import { BookOpen, Mail, Scale, ShieldCheck, Trash2 } from 'lucide-react';
import { SUBJECTS } from '../data/curriculum';
import { getSubjectPath, getTrustPagePath, type TrustPageKey } from '../lib/seo';
import type { SubjectId } from '../types/studyverse';

interface SiteFooterProps {
  onNavigateSubject: (subjectId: SubjectId) => void;
  onNavigateTrustPage: (page: TrustPageKey) => void;
  onNavigateSection: (sectionId: 'top' | 'subjects' | 'focus-studio') => void;
  onOpenPyqBank: () => void;
  onOpenTestSkill: () => void;
  onOpenStudyCircle: () => void;
  onOpenDashboard: () => void;
  onOpenFocusSection: () => void;
}

export const SiteFooter = memo(function SiteFooter({
  onNavigateSubject,
  onNavigateTrustPage,
  onNavigateSection,
  onOpenPyqBank,
  onOpenTestSkill,
  onOpenStudyCircle,
  onOpenDashboard,
  onOpenFocusSection,
}: SiteFooterProps) {
  return (
    <footer
      id="about-privacy"
      className="cv-auto border-t border-white/10 bg-[#05070d] text-slate-400"
    >
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-8 sm:py-16">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-12 md:gap-8">
          {/* Column 1: About Us (Genuine Editorial Identity) */}
          <div className="md:col-span-5">
            <p className="text-[11px] font-semibold tracking-[0.2em] text-[#e5c158]">
              ABOUT STUDYVERSE
            </p>
            <h2 className="font-display mt-2 text-2xl font-semibold text-[#f4f1ea]">
              Built for focused Class 10 board preparation
            </h2>
            <p className="mt-3 max-w-md text-xs leading-relaxed text-slate-400 sm:text-sm">
              STUDYVERSE is an independent CBSE Class 10 study platform curated around the
              rationalised 2026–27 NCERT curriculum. Practice chapter-wise Test Skill PYQ quizzes,
              download verified 10-year board papers, track deep focus hours, and collaborate with
              peers in Study Circle without distractions.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-400">
              <a
                href="mailto:support@conanstudyverse.in"
                className="inline-flex items-center gap-1.5 text-[#f4f1ea] transition-colors hover:text-[#e5c158]"
              >
                <Mail className="h-3.5 w-3.5 text-[#e5c158]" aria-hidden="true" />
                <span>support@conanstudyverse.in</span>
              </a>
              <span aria-hidden="true" className="text-slate-600">
                ·
              </span>
              <a
                href={getTrustPagePath('about')}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigateTrustPage('about');
                }}
                className="font-medium text-[#e5c158] underline-offset-4 hover:underline"
              >
                Read our story &amp; editorial standards
              </a>
            </div>
          </div>

          {/* Column 2: Class 10 Syllabus & Study Tools */}
          <div className="md:col-span-3">
            <p className="text-[11px] font-semibold tracking-[0.2em] text-[#e5c158]">
              CLASS 10 SYLLABUS
            </p>
            <ul className="mt-3 space-y-2.5 text-xs sm:text-sm">
              {SUBJECTS.map((subj) => (
                <li key={subj.id}>
                  <a
                    href={getSubjectPath(subj.id)}
                    onClick={(e) => {
                      e.preventDefault();
                      onNavigateSubject(subj.id);
                    }}
                    className="inline-block text-left text-slate-300 transition-colors hover:text-[#e5c158]"
                  >
                    {subj.name} · {subj.chapters.length} Chapters
                  </a>
                </li>
              ))}
              <li>
                <a
                  href="/test-skill"
                  onClick={(e) => {
                    e.preventDefault();
                    onOpenTestSkill();
                  }}
                  className="inline-block text-left font-medium text-[#e5c158] transition-colors hover:underline"
                >
                  Test Skill · 980 PYQ Quizzes (+5 XP)
                </a>
              </li>
              <li>
                <a
                  href="/pyq-bank"
                  onClick={(e) => {
                    e.preventDefault();
                    onOpenPyqBank();
                  }}
                  className="inline-block text-left font-medium text-[#e5c158] transition-colors hover:underline"
                >
                  10 Years PYQ Bank (2017–2026)
                </a>
              </li>
              <li>
                <a
                  href="/study-circle"
                  onClick={(e) => {
                    e.preventDefault();
                    onOpenStudyCircle();
                  }}
                  className="inline-block text-left font-medium text-[#e5c158] transition-colors hover:underline"
                >
                  Study Circle · Peer Community (Class 9–10)
                </a>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateSection('subjects')}
                  className="text-left text-slate-300 transition-colors hover:text-[#e5c158]"
                >
                  Subject Library
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={onOpenDashboard}
                  className="text-left text-slate-300 transition-colors hover:text-[#e5c158]"
                >
                  Student Growth Dashboard
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={onOpenFocusSection}
                  className="text-left text-slate-300 transition-colors hover:text-[#e5c158]"
                >
                  Focus Studio &amp; Rankings
                </button>
              </li>
            </ul>
          </div>

          {/* Column 3: Privacy Policy & Public Trust Pages */}
          <div className="md:col-span-4">
            <p className="text-[11px] font-semibold tracking-[0.2em] text-[#e5c158]">
              PRIVACY &amp; TRANSPARENCY
            </p>
            <p className="mt-3 text-xs leading-relaxed text-slate-400 sm:text-sm">
              Your quiz mastery, bookmarks, and focus minutes stay on your own device by default.
              Google Sign-In is optional and used strictly if you choose to sync your study profile,
              Study Circle community progress, and Class 10 Leaderboard score. We never sell student
              data or run personalized behavioral ad tracking.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <a
                href={getTrustPagePath('about')}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigateTrustPage('about');
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#0a0d16] px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-[#e5c158]/60 hover:text-[#e5c158]"
              >
                <BookOpen className="h-3.5 w-3.5 text-[#e5c158]" aria-hidden="true" />
                <span>About Us</span>
              </a>
              <a
                href={getTrustPagePath('contact')}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigateTrustPage('contact');
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#0a0d16] px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-[#e5c158]/60 hover:text-[#e5c158]"
              >
                <Mail className="h-3.5 w-3.5 text-[#e5c158]" aria-hidden="true" />
                <span>Contact</span>
              </a>
              <a
                href={getTrustPagePath('privacy')}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigateTrustPage('privacy');
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#0a0d16] px-3 py-1.5 text-xs font-medium text-[#f4f1ea] transition-colors hover:border-[#e5c158]/60 hover:text-[#e5c158]"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-[#e5c158]" aria-hidden="true" />
                <span>Privacy Policy</span>
              </a>
              <a
                href={getTrustPagePath('terms')}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigateTrustPage('terms');
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#0a0d16] px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-[#e5c158]/60 hover:text-[#e5c158]"
              >
                <Scale className="h-3.5 w-3.5 text-[#e5c158]" aria-hidden="true" />
                <span>Terms &amp; Conditions</span>
              </a>
              <a
                href={getTrustPagePath('deletion')}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigateTrustPage('deletion');
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#0a0d16] px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-[#e5c158]/60 hover:text-[#e5c158]"
              >
                <Trash2 className="h-3.5 w-3.5 text-[#e5c158]" aria-hidden="true" />
                <span>Data Deletion</span>
              </a>
            </div>
          </div>
        </div>

        {/* Bottom Legal & Copyright Bar */}
        <div className="mt-10 flex flex-col gap-3 border-t border-white/10 pt-6 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-display text-sm font-semibold tracking-[0.14em] text-[#f4f1ea]">
              STUDYVERSE
            </span>
            <span aria-hidden="true">·</span>
            <span>© {new Date().getFullYear()} ConanStudyVerse. All rights reserved.</span>
          </div>
          <p className="max-w-xl text-[11px] leading-relaxed text-slate-500">
            Independent study aid aligned with CBSE &amp; NCERT Class 10 (2026–27). Not officially
            affiliated with CBSE or NCERT, New Delhi.
          </p>
        </div>
      </div>
    </footer>
  );
});
