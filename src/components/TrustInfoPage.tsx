import { ArrowLeft, BookOpen, ChevronRight, Mail, Scale, ShieldCheck, Trash2 } from 'lucide-react';
import { SUBJECTS } from '../data/curriculum';
import { DPDP_POLICY_VERSION, LEGAL_ORG_CONFIG } from '../lib/legalConfig';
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
  onOpenPrivacyControls: () => void;
}

const TRUST_TABS: { key: TrustPageKey; label: string }[] = [
  { key: 'about', label: 'About' },
  { key: 'privacy', label: 'Privacy Policy' },
  { key: 'terms', label: 'Terms & Conditions' },
  { key: 'deletion', label: 'Data Deletion' },
  { key: 'contact', label: 'Contact' },
];

export function TrustInfoPage({
  page,
  onNavigateHome,
  onNavigateTrustPage,
  onNavigateSubject,
  onOpenPrivacyControls,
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
              <span className="text-[#f4f1ea]">conanstudyverse.vercel.app</span>) helps CBSE Class 10
              board students prepare from one distraction-free desk across{' '}
              <strong className="text-[#f4f1ea]">Mathematics (14 chapters)</strong>,{' '}
              <strong className="text-[#f4f1ea]">Science (13 chapters)</strong>,{' '}
              <strong className="text-[#f4f1ea]">Social Science (22 chapters)</strong>, and our{' '}
              <strong className="text-[#f4f1ea]">10 Years PYQ Bank (2017–2026)</strong>.
            </p>

            <section className="border-t border-white/10 pt-6">
              <h2 className="font-display text-2xl font-semibold text-[#f4f1ea]">
                Editorial &amp; Educational Standards
              </h2>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-slate-300">
                <li>
                  <strong className="text-[#f4f1ea]">Typed NCERT Revision Notes &amp; Diagrams:</strong>{' '}
                  Concise derivations, balanced chemical equations, board-trap checks, and labelled
                  SVG schematics aligned with the rationalised 2026–27 CBSE &amp; NCERT syllabus.
                </li>
                <li>
                  <strong className="text-[#f4f1ea]">10 Years PYQ Bank:</strong> Verified direct links
                  to official CBSE board archives and CBSE Academic Sample Question Papers with Marking
                  Schemes, alongside Admin-authorized study uploads.
                </li>
                <li>
                  <strong className="text-[#f4f1ea]">Focus Studio &amp; Child-Safe Design:</strong>{' '}
                  Regain-style focus timer (+10 XP per 30 minutes) built with strict DPDP data
                  minimization and zero behavioral ad targeting for school students.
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
                <span>CONTACT · GRIEVANCE &amp; ACADEMIC SUPPORT</span>
              </p>
              <h1 className="font-display mt-2 text-3xl font-semibold text-[#f4f1ea] sm:text-5xl">
                Contact &amp; Privacy Grievance Desk
              </h1>
            </div>

            <div className="grid grid-cols-1 gap-4 pt-2 sm:grid-cols-2">
              <div className="rounded-2xl border border-white/10 bg-[#05070d] p-5">
                <h2 className="text-sm font-semibold text-[#f4f1ea]">
                  Data Fiduciary &amp; Grievance Officer
                </h2>
                <p className="mt-2 text-xs leading-relaxed text-slate-400">
                  Organization: <strong className="text-slate-200">{LEGAL_ORG_CONFIG.legalEntityName}</strong>
                  <br />
                  Grievance Officer: <strong className="text-slate-200">{LEGAL_ORG_CONFIG.grievanceOfficerName}</strong>
                  <br />
                  Jurisdiction: <span className="text-slate-300">{LEGAL_ORG_CONFIG.registeredJurisdiction}</span>
                  {LEGAL_ORG_CONFIG.postalAddressConfigured && (
                    <>
                      <br />
                      Address: <span className="text-slate-300">{LEGAL_ORG_CONFIG.postalAddress}</span>
                    </>
                  )}
                </p>
                <a
                  href={`mailto:${LEGAL_ORG_CONFIG.privacyContactEmail}?subject=STUDYVERSE%20Privacy%20Grievance`}
                  className="mt-4 inline-flex items-center gap-2 text-xs font-semibold text-[#e5c158] underline-offset-4 hover:underline"
                >
                  <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{LEGAL_ORG_CONFIG.privacyContactEmail}</span>
                </a>
              </div>

              <div className="rounded-2xl border border-white/10 bg-[#05070d] p-5">
                <h2 className="text-sm font-semibold text-[#f4f1ea]">
                  Syllabus, PYQ Attribution &amp; Parental Consent Help
                </h2>
                <p className="mt-2 text-xs leading-relaxed text-slate-400">
                  Report broken CBSE links, formula errata, copyright notices, or request assistance
                  with Verifiable Parental Consent or personal data erasure. Acknowledgment window:{' '}
                  {LEGAL_ORG_CONFIG.grievanceAckHours}.
                </p>
                <button
                  type="button"
                  onClick={onOpenPrivacyControls}
                  className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#e5c158] px-3.5 py-2 text-xs font-semibold text-[#05070d]"
                >
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Open Privacy &amp; Data Controls</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {page === 'privacy' && (
          <div className="space-y-6 text-sm leading-relaxed text-slate-300">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="inline-flex items-center gap-2 text-[11px] font-semibold tracking-[0.2em] text-[#e5c158]">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>POLICY VERSION {DPDP_POLICY_VERSION} · INDIA DPDP ACT READINESS</span>
                </p>
                <h1 className="font-display mt-2 text-3xl font-semibold text-[#f4f1ea] sm:text-5xl">
                  Privacy Policy &amp; DPDP Notice
                </h1>
              </div>
              <button
                type="button"
                onClick={onOpenPrivacyControls}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#e5c158] px-4 py-2 text-xs font-semibold text-[#05070d]"
              >
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                <span>Manage My Data &amp; Consent</span>
              </button>
            </div>

            <p>
              This Privacy Policy describes how <strong className="text-[#f4f1ea]">{LEGAL_ORG_CONFIG.legalEntityName}</strong>{' '}
              (&ldquo;STUDYVERSE&rdquo;) collects, uses, stores, and protects personal data in line
              with India&apos;s <strong className="text-[#f4f1ea]">Digital Personal Data Protection (DPDP) Act, 2023</strong>{' '}
              and the <strong className="text-[#f4f1ea]">DPDP Rules, 2025</strong> (implemented across
              their phased statutory commencement schedule; StudyVerse presents its technical
              controls transparently without claiming third-party regulatory certification).
            </p>

            <section className="space-y-4 border-t border-white/10 pt-6">
              <div>
                <h2 className="text-base font-semibold text-[#f4f1ea]">
                  1. Data Minimization: Strictly What We Collect (and Never Collect)
                </h2>
                <p className="mt-1 text-slate-400">
                  We collect only the minimum data needed to run your Class 10 study desk: optional
                  name, email address, Class 10 goal track, Under-18/Adult age status (plus Parent
                  Email when Under-18), watched chapter video IDs, and Focus Studio study minutes/XP.{' '}
                  <strong className="text-slate-200">
                    STUDYVERSE never collects phone numbers, residential or school street addresses,
                    precise GPS geolocation, biometric data, or Aadhaar / government ID uploads.
                  </strong>
                </p>
              </div>

              <div>
                <h2 className="text-base font-semibold text-[#f4f1ea]">
                  2. How Actual Platform Integrations Process Data
                </h2>
                <ul className="mt-1.5 list-disc space-y-1.5 pl-5 text-slate-400">
                  <li>
                    <strong className="text-slate-200">Firebase Authentication &amp; Cloud Firestore:</strong>{' '}
                    Handles optional account sign-in (Email/Password or Google) and owner-isolated
                    cloud sync for your profile, leaderboard metrics, and immutable DPDP consent
                    audit logs.
                  </li>
                  <li>
                    <strong className="text-slate-200">Firebase Storage:</strong> Used exclusively to
                    serve authorised educational PYQ PDFs uploaded by verified StudyVerse
                    administrators. Student uploads are disabled.
                  </li>
                  <li>
                    <strong className="text-slate-200">AI Prompt Disclosure:</strong> STUDYVERSE does
                    not currently operate an active AI chatbot or collect conversational AI prompts.
                    If optional AI tools are added in future updates, prompts will be disclosed
                    explicitly before opt-in.
                  </li>
                  <li>
                    <strong className="text-slate-200">Google Analytics 4 (G-FZ038QMQEF):</strong>{' '}
                    Configured with anonymized IPs, Google Signals disabled, ad personalization
                    disabled, and toggleable directly from your Privacy Center.
                  </li>
                  <li>
                    <strong className="text-slate-200">Google AdSense (ca-pub-2382170229648190):</strong>{' '}
                    When ad placements are enabled, StudyVerse requests strictly non-personalized
                    ads (<code className="text-slate-200">requestNonPersonalizedAds = 1</code>) and
                    prohibits behavioral profiling or targeted ads directed at minors under 18.
                  </li>
                </ul>
              </div>

              <div>
                <h2 className="text-base font-semibold text-[#f4f1ea]">
                  3. Children&apos;s Data Protection &amp; Verifiable Parental Consent
                </h2>
                <p className="mt-1 text-slate-400">
                  Under DPDP Act Section 9, accounts marked <strong className="text-slate-200">Under 18</strong>{' '}
                  enter Child-Protected Mode automatically: optional marketing is locked off, ad
                  personalization is disabled, and the student nominates a Parent/Guardian email.
                  A child cannot self-approve parental consent; the Parent/Guardian must sign in with
                  their own verified Google/Email account via{' '}
                  <span className="text-[#f4f1ea]">/parental-consent</span> to verify or revoke
                  consent.
                </p>
              </div>

              <div>
                <h2 className="text-base font-semibold text-[#f4f1ea]">
                  4. Your Data Principal Rights, Retention &amp; Breach Preparedness
                </h2>
                <p className="mt-1 text-slate-400">
                  From the in-app <strong className="text-slate-200">Privacy &amp; Data (DPDP)</strong>{' '}
                  dashboard, you can view consent history, withdraw consent anytime, export your data
                  as JSON, or permanently delete your account. Deleted user profiles and consent
                  logs are removed immediately; security incident notices are surfaced transparently
                  both in Privacy Center and via Grievance support ({LEGAL_ORG_CONFIG.privacyContactEmail}).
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
                <span>TERMS &amp; CONDITIONS · COPYRIGHT · CBSE ATTRIBUTION</span>
              </p>
              <h1 className="font-display mt-2 text-3xl font-semibold text-[#f4f1ea] sm:text-5xl">
                Terms &amp; Conditions
              </h1>
            </div>

            <section className="space-y-4 border-t border-white/10 pt-6">
              <div>
                <h2 className="text-base font-semibold text-[#f4f1ea]">
                  1. Educational Fair Use &amp; 10 Years PYQ Bank Copyright Policy
                </h2>
                <p className="mt-1 text-slate-400">
                  Official Class 10 Question Papers, Compartment papers, and Sample Question Papers
                  linked in the 10 Years PYQ Bank remain the copyright of the{' '}
                  <strong className="text-slate-200">Central Board of Secondary Education (CBSE), New Delhi</strong>.
                  STUDYVERSE links directly to official{' '}
                  <span className="text-slate-200">cbse.gov.in</span> and{' '}
                  <span className="text-slate-200">cbseacademic.nic.in</span> portals (or hosts only
                  administrator-authorized PDFs) solely for personal, non-commercial board exam study.
                </p>
              </div>

              <div>
                <h2 className="text-base font-semibold text-[#f4f1ea]">
                  2. Original Notes, Diagrams &amp; NCERT Syllabus Attribution
                </h2>
                <p className="mt-1 text-slate-400">
                  Typed NCERT summaries and SVG schematics are © {new Date().getFullYear()}{' '}
                  {LEGAL_ORG_CONFIG.legalEntityName}. Prescribed textbook names and syllabus sequences
                  belong to NCERT &amp; CBSE.
                </p>
              </div>

              <div>
                <h2 className="text-base font-semibold text-[#f4f1ea]">
                  3. Acceptable Use &amp; Account Integrity
                </h2>
                <p className="mt-1 text-slate-400">
                  Users must not automate scraping, attempt unauthorized Admin/Storage writes, or
                  submit false parental consent attestations. Accounts violating security rules may
                  be suspended or removed.
                </p>
              </div>
            </section>
          </div>
        )}

        {page === 'deletion' && (
          <div className="space-y-6 text-sm leading-relaxed text-slate-300">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="inline-flex items-center gap-2 text-[11px] font-semibold tracking-[0.2em] text-[#e5c158]">
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>RIGHT TO ERASURE · INDIA DPDP ACT</span>
                </p>
                <h1 className="font-display mt-2 text-3xl font-semibold text-[#f4f1ea] sm:text-5xl">
                  Account &amp; Data Deletion
                </h1>
              </div>
              <button
                type="button"
                onClick={onOpenPrivacyControls}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#e5c158] px-4 py-2 text-xs font-semibold text-[#05070d]"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                <span>Open Account Deletion Tool</span>
              </button>
            </div>

            <p>
              You have full control over your study data on STUDYVERSE and may erase both on-device
              browser data and your cloud account at any time.
            </p>

            <ol className="list-decimal space-y-3 border-t border-white/10 pl-5 pt-5 text-slate-400">
              <li>
                <strong className="text-slate-200">Self-Service Cloud Erasure:</strong> Open your
                Study Hub → <strong className="text-[#f4f1ea]">Privacy &amp; Data (DPDP)</strong>{' '}
                tab, download an optional JSON backup first if desired, type{' '}
                <code className="text-[#e5c158]">DELETE</code>, and confirm{' '}
                <em>Delete My Account</em>. This immediately erases your Firestore user profile,
                consent history logs, parental consent link, leaderboard row, and Firebase
                Authentication user record.
              </li>
              <li>
                <strong className="text-slate-200">On-Device Guest Data:</strong> Use{' '}
                <em>Clear On-Device Study Data</em> in the Privacy &amp; Data tab or clear browser
                localStorage to wipe locally cached watched videos and focus minutes.
              </li>
              <li>
                <strong className="text-slate-200">Email Deletion Assistance:</strong> If you cannot
                access your sign-in method, write from your registered email to{' '}
                <a
                  href={`mailto:${LEGAL_ORG_CONFIG.privacyContactEmail}?subject=STUDYVERSE%20Account%20Deletion%20Request`}
                  className="font-semibold text-[#e5c158] underline-offset-4 hover:underline"
                >
                  {LEGAL_ORG_CONFIG.privacyContactEmail}
                </a>
                .
              </li>
            </ol>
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
