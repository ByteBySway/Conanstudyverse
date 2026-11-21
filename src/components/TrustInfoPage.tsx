import { ArrowLeft, BookOpen, ChevronRight, Mail, Scale, ShieldCheck } from 'lucide-react';
import { SUBJECTS } from '../data/curriculum';
import {
  type TrustPageKey,
  getSubjectPath,
  getTrustPagePath,
} from '../lib/seo';
import type { SubjectId } from '../types/studyverse';

interface TrustInfoPageProps {
  page: TrustPageKey;
  onNavigateHome: () => void;
  onNavigateTrustPage: (page: TrustPageKey) => void;
  onNavigateSubject: (subjectId: SubjectId) => void;
}

const TRUST_TABS: { key: TrustPageKey; label: string }[] = [
  { key: 'about', label: 'About Us' },
  { key: 'contact', label: 'Contact' },
  { key: 'privacy', label: 'Privacy Policy' },
  { key: 'terms', label: 'Terms & Copyright' },
];

export function TrustInfoPage({
  page,
  onNavigateHome,
  onNavigateTrustPage,
  onNavigateSubject,
}: TrustInfoPageProps) {
  const activeTab = TRUST_TABS.find((t) => t.key === page) ?? TRUST_TABS[0];

  return (
    <article className="mx-auto max-w-5xl px-4 pb-24 pt-8 sm:px-8">
      {/* Semantic Breadcrumb Navigation */}
      <nav aria-label="Breadcrumb" className="mb-5 flex flex-wrap items-center gap-1.5 text-xs text-slate-400">
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            onNavigateHome();
          }}
          className="transition-colors hover:text-[#e5c158]"
        >
          Home
        </a>
        <ChevronRight className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
        <span aria-current="page" className="font-medium text-[#f4f1ea]">
          {activeTab.label}
        </span>
      </nav>

      {/* Top Navigation & Trust Page Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-6">
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            onNavigateHome();
          }}
          className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-white/15 bg-[#0a0d16] px-4 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-[#e5c158]/50 hover:text-[#e5c158]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to STUDYVERSE Home</span>
        </a>

        <div className="flex flex-wrap items-center gap-2">
          {TRUST_TABS.map((tab) => {
            const isActive = tab.key === page;
            return (
              <a
                key={tab.key}
                href={getTrustPagePath(tab.key)}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigateTrustPage(tab.key);
                }}
                aria-current={isActive ? 'page' : undefined}
                className={`rounded-lg border px-3.5 py-1.5 text-xs font-medium transition-colors ${
                  isActive
                    ? 'border-[#e5c158]/70 bg-[#e5c158] text-[#05070d]'
                    : 'border-white/10 bg-[#0a0d16] text-slate-300 hover:border-[#e5c158]/45 hover:text-[#f8e7b0]'
                }`}
              >
                {tab.label}
              </a>
            );
          })}
        </div>
      </div>

      {/* Main Content Card */}
      <div className="mt-8 rounded-3xl border border-[#e5c158]/25 bg-[#080b13] p-6 shadow-2xl sm:p-10">
        {page === 'about' && (
          <div className="space-y-6 text-sm leading-relaxed text-slate-300">
            <div>
              <p className="inline-flex items-center gap-2 text-[11px] font-semibold tracking-[0.2em] text-[#e5c158]">
                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                <span>ABOUT STUDYVERSE · CONANSTUDYVERSE</span>
              </p>
              <h1 className="font-display mt-2 text-3xl font-semibold text-[#f4f1ea] sm:text-5xl">
                Independent CBSE Class 10 Study Sanctuary
              </h1>
            </div>

            <p>
              STUDYVERSE (hosted at{' '}
              <span className="text-[#f4f1ea]">conanstudyverse.vercel.app</span>) was built to solve a
              practical problem faced by CBSE Class 10 board students across India: switching
              constantly between heavy PDF portals, cluttered blogs, and scattered video playlists just
              to revise a single NCERT chapter.
            </p>

            <p>
              Every module across <strong className="text-[#f4f1ea]">Mathematics (14 chapters)</strong>,{' '}
              <strong className="text-[#f4f1ea]">Science (13 chapters)</strong>, and{' '}
              <strong className="text-[#f4f1ea]">Social Science (22 chapters)</strong> is organised
              strictly around the rationalised <strong className="text-[#f4f1ea]">2026–27 CBSE &amp; NCERT</strong>{' '}
              syllabus—readable completely free with no mandatory login wall.
            </p>

            <section className="border-t border-white/10 pt-6">
              <h2 className="font-display text-2xl font-semibold text-[#f4f1ea]">
                Editorial &amp; Educational Quality Standards
              </h2>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-slate-300">
                <li>
                  <strong className="text-[#f4f1ea]">Typed NCERT Revision Notes:</strong> Verified
                  definitions, formulas, balanced chemical equations, and timeline tables aligned with
                  CBSE board marking schemes.
                </li>
                <li>
                  <strong className="text-[#f4f1ea]">Labelled Interactive Blueprints:</strong>{' '}
                  Clean SVG schematics with callouts for human physiology, ray optics, circuits,
                  trigonometry, and Social Science board map work.
                </li>
                <li>
                  <strong className="text-[#f4f1ea]">Curated Chapter Lectures:</strong> Three focused
                  educator playlists per chapter with optional local watch tracking.
                </li>
                <li>
                  <strong className="text-[#f4f1ea]">Focus Studio &amp; Verified Notes:</strong>{' '}
                  Regain-style focus timers (+10 XP per 30 min), average focus hour tracking for
                  signed-in students, and direct links to top 3 verified free NCERT notes portals.
                </li>
              </ul>
            </section>
          </div>
        )}

        {page === 'contact' && (
          <div className="space-y-6 text-sm leading-relaxed text-slate-300">
            <div>
              <p className="inline-flex items-center gap-2 text-[11px] font-semibold tracking-[0.2em] text-[#e5c158]">
                <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                <span>CONTACT &amp; ACADEMIC SUPPORT</span>
              </p>
              <h1 className="font-display mt-2 text-3xl font-semibold text-[#f4f1ea] sm:text-5xl">
                Contact the STUDYVERSE Editorial Desk
              </h1>
            </div>

            <p>
              We review student bug reports, formula corrections, broken educator links, and
              copyright notices continuously throughout the CBSE academic year.
            </p>

            <div className="grid grid-cols-1 gap-4 pt-2 sm:grid-cols-2">
              <div className="rounded-2xl border border-white/10 bg-[#05070d] p-5">
                <h2 className="text-sm font-semibold text-[#f4f1ea]">
                  Syllabus Corrections &amp; General Inquiries
                </h2>
                <p className="mt-2 text-xs leading-relaxed text-slate-400">
                  Include the subject name, chapter number, and section title so our team can verify
                  and update the NCERT reference quickly.
                </p>
                <a
                  href="mailto:support@conanstudyverse.in"
                  className="mt-4 inline-flex items-center gap-2 text-xs font-semibold text-[#e5c158] underline-offset-4 hover:underline"
                >
                  <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>support@conanstudyverse.in</span>
                </a>
              </div>

              <div className="rounded-2xl border border-white/10 bg-[#05070d] p-5">
                <h2 className="text-sm font-semibold text-[#f4f1ea]">
                  Privacy, Copyright &amp; Attribution Requests
                </h2>
                <p className="mt-2 text-xs leading-relaxed text-slate-400">
                  Educators, parents, or rights holders can reach our moderation desk for attribution
                  adjustments, account data deletion, or content takedown requests.
                </p>
                <a
                  href="mailto:support@conanstudyverse.in?subject=STUDYVERSE%20Privacy%20%2F%20Copyright%20Notice"
                  className="mt-4 inline-flex items-center gap-2 text-xs font-semibold text-[#e5c158] underline-offset-4 hover:underline"
                >
                  <span>Email Privacy &amp; Rights Desk</span>
                </a>
              </div>
            </div>

            <p className="text-xs text-slate-400">
              Typical response window: 2–3 business days. Please avoid sending sensitive personal
              phone numbers or home addresses by email.
            </p>
          </div>
        )}

        {page === 'privacy' && (
          <div className="space-y-6 text-sm leading-relaxed text-slate-300">
            <div>
              <p className="inline-flex items-center gap-2 text-[11px] font-semibold tracking-[0.2em] text-[#e5c158]">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>EFFECTIVE NOVEMBER 2026 · CHILD &amp; TEEN SAFETY</span>
              </p>
              <h1 className="font-display mt-2 text-3xl font-semibold text-[#f4f1ea] sm:text-5xl">
                Privacy Policy
              </h1>
            </div>

            <p>
              STUDYVERSE serves Class 10 school students (typically ages 14–16), so we apply strict
              data-minimization and teen/child safety safeguards across every part of the platform.
              All educational notes, diagrams, and chapter pages work without requiring sign-in.
            </p>

            <section className="space-y-4 border-t border-white/10 pt-6">
              <div>
                <h2 className="text-base font-semibold text-[#f4f1ea]">
                  1. Browser Local Storage (On-Device Progress)
                </h2>
                <p className="mt-1 text-slate-400">
                  Watched chapter toggles, bookmarked modules, and focus study minutes are stored
                  locally inside your own browser&apos;s storage so your study progress remains intact
                  when you return. You can reset this local data anytime from the Growth Dashboard.
                </p>
              </div>

              <div>
                <h2 className="text-base font-semibold text-[#f4f1ea]">
                  2. Optional Google Sign-In &amp; Cloud Sync
                </h2>
                <p className="mt-1 text-slate-400">
                  Signing in with Google via Firebase Authentication is completely optional. When you
                  choose to sign in, we store only your public display name, Google account UID,
                  focus minutes, session count, Focus XP, and watched video IDs in Cloud Firestore to
                  sync your Growth Dashboard and the Logged-In Top Focus Hours Leaderboard.
                </p>
              </div>

              <div>
                <h2 className="text-base font-semibold text-[#f4f1ea]">
                  3. Privacy-Safe Analytics (Google Analytics 4)
                </h2>
                <p className="mt-1 text-slate-400">
                  When Google Analytics 4 is configured by the site administrator, only aggregate
                  academic metrics (page views, chapter visits, focus sessions, and verified notes
                  clicks) are measured. IP anonymization is enforced, and Google Signals and
                  ad-personalization data sharing are disabled. No student names, emails, or UIDs are
                  sent to analytics.
                </p>
              </div>

              <div>
                <h2 className="text-base font-semibold text-[#f4f1ea]">
                  4. Google AdSense &amp; Child/Teen Advertising Safeguards
                </h2>
                <p className="mt-1 text-slate-400">
                  STUDYVERSE disables third-party ad serving prior to AdSense approval. When Google
                  AdSense is active on the platform, Google and third-party vendors may use standard
                  cookies to serve and measure non-personalized ads without storing sensitive personal
                  profiles. Because STUDYVERSE serves school students, all ad units explicitly enforce
                  non-personalized serving (<code className="text-slate-200">NPA</code>),
                  child-directed safeguards (<code className="text-slate-200">TFCD</code>), and
                  under-age of consent protections. Visitors may also review or manage Google ad
                  preferences anytime via{' '}
                  <a
                    href="https://adssettings.google.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#e5c158] underline-offset-4 hover:underline"
                  >
                    Google Ad Settings
                  </a>{' '}
                  or disable cookies in browser preferences.
                </p>
              </div>

              <div>
                <h2 className="text-base font-semibold text-[#f4f1ea]">
                  5. Verified External Educational Portals
                </h2>
                <p className="mt-1 text-slate-400">
                  Direct links to external verified notes portals (such as LearnCBSE, Vedantu, and
                  Physics Wallah) open in a new browser tab. Those external websites operate under
                  their own respective privacy policies.
                </p>
              </div>
            </section>
          </div>
        )}

        {page === 'terms' && (
          <div className="space-y-6 text-sm leading-relaxed text-slate-300">
            <div>
              <p className="inline-flex items-center gap-2 text-[11px] font-semibold tracking-[0.2em] text-[#e5c158]">
                <Scale className="h-3.5 w-3.5" aria-hidden="true" />
                <span>TERMS OF USE · COPYRIGHT · NCERT ATTRIBUTION</span>
              </p>
              <h1 className="font-display mt-2 text-3xl font-semibold text-[#f4f1ea] sm:text-5xl">
                Terms of Use &amp; Copyright Notice
              </h1>
            </div>

            <p>
              By accessing STUDYVERSE, you agree to use all notes, SVG diagrams, focus tools,
              and study planners solely for personal, non-commercial educational preparation.
            </p>

            <section className="space-y-4 border-t border-white/10 pt-6">
              <div>
                <h2 className="text-base font-semibold text-[#f4f1ea]">
                  1. Official NCERT &amp; CBSE Attribution
                </h2>
                <p className="mt-1 text-slate-400">
                  Textbook names, chapter sequences, and prescribed syllabus competencies referenced on
                  STUDYVERSE belong to the National Council of Educational Research and Training
                  (NCERT) and the Central Board of Secondary Education (CBSE), New Delhi. STUDYVERSE
                  is an independent study aid and is not officially endorsed by or affiliated with
                  CBSE or NCERT. Always verify official board circulars on{' '}
                  <span className="text-[#f4f1ea]">cbseacademic.nic.in</span>.
                </p>
              </div>

              <div>
                <h2 className="text-base font-semibold text-[#f4f1ea]">
                  2. Original Notes, Diagrams &amp; Third-Party Video Links
                </h2>
                <p className="mt-1 text-slate-400">
                  Original revision summaries, SVG schematic diagrams, interface code, and platform
                  branding are © {new Date().getFullYear()} ConanStudyVerse. Curated lecture links
                  direct students to external YouTube educators and remain the intellectual property of
                  their respective channels and creators.
                </p>
              </div>

              <div>
                <h2 className="text-base font-semibold text-[#f4f1ea]">
                  3. Educational Disclaimer &amp; Fair Use
                </h2>
                <p className="mt-1 text-slate-400">
                  While every formula and NCERT solution is reviewed carefully, revision summaries and
                  external study portals should complement—not replace—your classroom teachers and
                  prescribed NCERT textbooks.
                </p>
              </div>
            </section>
          </div>
        )}
      </div>

      {/* Internal Links to All CBSE Class 10 Subjects */}
      <section className="mt-10 rounded-2xl border border-white/10 bg-[#080b13] p-6">
        <h2 className="text-xs font-semibold tracking-[0.18em] text-[#e5c158]">
          EXPLORE CBSE CLASS 10 SUBJECTS
        </h2>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {SUBJECTS.map((subj) => (
            <a
              key={subj.id}
              href={getSubjectPath(subj.id)}
              onClick={(e) => {
                e.preventDefault();
                onNavigateSubject(subj.id);
              }}
              className="flex items-center justify-between rounded-xl border border-white/10 bg-[#05070d] px-4 py-3 text-xs font-semibold text-[#f4f1ea] transition-colors hover:border-[#e5c158]/60 hover:text-[#f8e7b0]"
            >
              <span>
                {subj.name} ({subj.chapters.length} Chapters)
              </span>
              <ChevronRight className="h-3.5 w-3.5 text-[#e5c158]" aria-hidden="true" />
            </a>
          ))}
        </div>
      </section>
    </article>
  );
}
