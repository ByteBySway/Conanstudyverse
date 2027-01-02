import type { PublicPageView } from '../../lib/seo';
import { SITE_LEGAL_CONFIG } from '../../lib/siteConfig';
import { LegalPageLayout } from '../LegalPageLayout';

interface PageCommonProps {
  isSignedIn: boolean;
  onNavigatePage: (view: PublicPageView) => void;
  onNavigateHomeSection: (sectionId: string) => void;
  onOpenWorkspace: () => void;
}

const TOC = [
  { id: 'mission', label: 'Our Mission' },
  { id: 'founder', label: 'Founder & Accountability' },
  { id: 'methodology', label: 'Teaching Methodology' },
  { id: 'subjects', label: 'Subjects & Boards Covered' },
  { id: 'editorial', label: 'Academic Integrity & Review' },
  { id: 'privacy-first', label: 'Student Privacy Commitment' },
];

export function AboutPage(props: PageCommonProps) {
  return (
    <LegalPageLayout
      currentView="about"
      title="About CONAN AI"
      subtitle="An Indian-first, globally accessible AI assistant built by ConanStudyVerse for students, developers, creators, and everyday users who want clear explanations and calm visual learning."
      metaItems={[
        `Founded by ${SITE_LEGAL_CONFIG.founderName}`,
        SITE_LEGAL_CONFIG.domain,
        `Operated in ${SITE_LEGAL_CONFIG.jurisdiction}`,
      ]}
      toc={TOC}
      {...props}
    >
      <section id="mission" className="scroll-mt-24 space-y-4">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
          Our Mission
        </h2>
        <p>
          Whether you are a school student stuck on a late-evening derivation, a developer debugging
          an unfamiliar error trace, or an everyday learner exploring a new subject, finding a
          clear, patient explanation should not require expensive overseas USD subscriptions.{' '}
          {SITE_LEGAL_CONFIG.legalEntityName} builds CONAN AI at{' '}
          <strong className="text-white">{SITE_LEGAL_CONFIG.origin}</strong> to deliver structured,
          human-friendly answers in English, Hindi, and Hinglish.
        </p>
        <p>
          Alongside conversational AI chat, CONAN AI includes dedicated depth for{' '}
          <a
            href="/cbse-ai-tutor"
            onClick={(e) => {
              e.preventDefault();
              props.onNavigatePage('cbse-ai-tutor');
            }}
            className="text-indigo-300 underline underline-offset-4 hover:text-indigo-200"
          >
            CBSE &amp; NCERT Classes 6–12
          </a>{' '}
          and{' '}
          <a
            href="/ai-for-developers"
            onClick={(e) => {
              e.preventDefault();
              props.onNavigatePage('ai-for-developers');
            }}
            className="text-indigo-300 underline underline-offset-4 hover:text-indigo-200"
          >
            developers &amp; Computer Science learners
          </a>
          .
        </p>
      </section>

      <section id="founder" className="scroll-mt-24 space-y-5 border-t border-white/10 pt-8">
        <div>
          <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
            Founder &amp; Accountability
          </h2>
          <p className="mt-2 text-slate-400">
            Real software built for Indian students deserves a real, reachable person behind it.
          </p>
        </div>

        <div className="flex flex-col gap-5 rounded-2xl border border-white/10 bg-[#070b18] p-6 sm:flex-row sm:items-start">
          <div
            aria-hidden="true"
            className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-indigo-400/30 bg-indigo-500/12 font-display text-xl font-semibold tracking-tight text-indigo-100"
          >
            HM
          </div>
          <div className="min-w-0 flex-1 space-y-3">
            <div>
              <h3 className="font-display text-lg font-semibold text-white">
                {SITE_LEGAL_CONFIG.founderName}
              </h3>
              <p className="mt-0.5 text-xs text-slate-400">
                {SITE_LEGAL_CONFIG.founderRole} · {SITE_LEGAL_CONFIG.legalEntityName} ·{' '}
                {SITE_LEGAL_CONFIG.jurisdiction}
              </p>
            </div>
            <p className="text-sm leading-6 text-slate-300">
              {SITE_LEGAL_CONFIG.founderSummary}
            </p>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-xs">
              <a
                href={`mailto:${SITE_LEGAL_CONFIG.supportEmail}`}
                className="text-indigo-300 underline underline-offset-4 hover:text-indigo-200"
              >
                {SITE_LEGAL_CONFIG.supportEmail}
              </a>
              <span aria-hidden="true" className="text-slate-600">
                ·
              </span>
              <span className="text-slate-400">
                Replies within {SITE_LEGAL_CONFIG.responseSla}
              </span>
              <span aria-hidden="true" className="text-slate-600">
                ·
              </span>
              <span className="text-slate-400">
                Est. {SITE_LEGAL_CONFIG.foundedYear}
              </span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-white/10 bg-[#070b18] p-4">
            <h3 className="font-display text-sm font-semibold text-white">
              Independent &amp; Honest
            </h3>
            <p className="mt-1.5 text-xs leading-5 text-slate-400">
              Built and maintained independently without hidden recurring mandates or misleading
              “guaranteed marks” claims.
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#070b18] p-4">
            <h3 className="font-display text-sm font-semibold text-white">
              How It Stays Affordable
            </h3>
            <p className="mt-1.5 text-xs leading-5 text-slate-400">
              Server and AI compute are funded by optional one-time UPI passes (₹4–₹1,449) and
              child-safe, non-personalized ads—never by selling student data.
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#070b18] p-4">
            <h3 className="font-display text-sm font-semibold text-white">
              Direct Grievance Desk
            </h3>
            <p className="mt-1.5 text-xs leading-5 text-slate-400">
              Every syllabus correction, billing UTR verification, or DPDP data deletion request is
              handled directly by {SITE_LEGAL_CONFIG.founderName}.
            </p>
          </div>
        </div>
      </section>

      <section id="methodology" className="scroll-mt-24 space-y-4 border-t border-white/10 pt-8">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
          Teaching Methodology
        </h2>
        <p>
          Effective learning follows a predictable progression. Our study workspace is engineered
          around four classroom-tested principles:
        </p>
        <ul className="list-disc space-y-2.5 pl-5 text-slate-300">
          <li>
            <strong className="font-semibold text-white">Concept Before Memorization:</strong>{' '}
            Topic explanations begin with a plain-language definition, build intuition with a
            relatable real-world illustration, and conclude with concise revision takeaways.
          </li>
          <li>
            <strong className="font-semibold text-white">Transparent Step-by-Step Math:</strong>{' '}
            Numerical questions state the governing formula first, show intermediate substitutions
            in readable KaTeX mathematical notation, and verify the final answer with proper units.
          </li>
          <li>
            <strong className="font-semibold text-white">Bilingual &amp; Hinglish Fluency:</strong>{' '}
            Indian classrooms naturally blend English technical terms with Hindi reasoning. Students
            can ask questions in English, Hindi, or Hinglish without losing mathematical accuracy.
          </li>
          <li>
            <strong className="font-semibold text-white">Board Marking-Scheme Structure:</strong>{' '}
            When practicing for exams, students can request structured 1-, 2-, 3-, and 5-mark
            practice answers organized with clear headings and bullet points.
          </li>
        </ul>
      </section>

      <section id="subjects" className="scroll-mt-24 space-y-4 border-t border-white/10 pt-8">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
          Subjects &amp; Boards Covered
        </h2>
        <p>
          CONAN AI supports learners enrolled in <strong className="text-white">CBSE</strong>,{' '}
          <strong className="text-white">ICSE</strong>, and{' '}
          <strong className="text-white">Indian State Boards</strong> from Class 6 through Class 12,
          as well as foundation preparation for competitive exams. Core disciplines include:
        </p>
        <div className="grid grid-cols-1 gap-4 pt-2 sm:grid-cols-2">
          <div className="rounded-xl border border-white/10 bg-[#070b18] p-4">
            <h3 className="font-display text-base font-semibold text-white">
              STEM &amp; Quantitative Subjects
            </h3>
            <p className="mt-1.5 text-sm leading-6 text-slate-400">
              Mathematics (Algebra, Geometry, Trigonometry, Calculus, Statistics), Physics,
              Chemistry (Organic, Inorganic, Physical), Biology, and Computer Science (Python, SQL,
              Algorithms).
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#070b18] p-4">
            <h3 className="font-display text-base font-semibold text-white">
              Humanities &amp; Languages
            </h3>
            <p className="mt-1.5 text-sm leading-6 text-slate-400">
              History, Geography, Political Science &amp; Civics, Economics, English Grammar,
              Literature analysis, and structured essay or letter writing.
            </p>
          </div>
        </div>
      </section>

      <section id="editorial" className="scroll-mt-24 space-y-4 border-t border-white/10 pt-8">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
          Academic Integrity &amp; Editorial Standards
        </h2>
        <p>
          CONAN AI is built as a study companion to reinforce classroom learning—never to replace
          prescribed textbooks, school teachers, or honest exam preparation. We strictly avoid
          misleading claims such as guaranteed exam predictions or leaked question papers.
        </p>
        <p>
          CONAN AI is an independent Indian educational technology platform and is not officially
          affiliated with NCERT, CBSE, or CISCE. For authoritative textbook PDFs, rationalised
          syllabus circulars, and official sample question papers, students should always cross-check{' '}
          <a
            href="https://ncert.nic.in/"
            target="_blank"
            rel="noopener noreferrer"
            className="text-indigo-300 underline underline-offset-4 hover:text-indigo-200"
          >
            NCERT (ncert.nic.in)
          </a>{' '}
          and{' '}
          <a
            href="https://cbseacademic.nic.in/"
            target="_blank"
            rel="noopener noreferrer"
            className="text-indigo-300 underline underline-offset-4 hover:text-indigo-200"
          >
            CBSE Academic (cbseacademic.nic.in)
          </a>
          .
        </p>
        <p>
          If a student, parent, or educator spots a factual inaccuracy, syllabus mismatch, or
          formatting issue anywhere on the platform, it can be reported directly through our{' '}
          <a
            href="/contact"
            onClick={(e) => {
              e.preventDefault();
              props.onNavigatePage('contact');
            }}
            className="text-indigo-300 underline underline-offset-4 hover:text-indigo-200"
          >
            Contact &amp; Content Review Desk
          </a>
          . You can also explore our{' '}
          <a
            href="/class-10-cbse-study-resources"
            onClick={(e) => {
              e.preventDefault();
              props.onNavigatePage('class-10-cbse-study-resources');
            }}
            className="text-indigo-300 underline underline-offset-4 hover:text-indigo-200"
          >
            Class 10 CBSE Study Resources
          </a>{' '}
          and{' '}
          <a
            href="/physics-homework-help"
            onClick={(e) => {
              e.preventDefault();
              props.onNavigatePage('physics-homework-help');
            }}
            className="text-indigo-300 underline underline-offset-4 hover:text-indigo-200"
          >
            Physics Homework Help
          </a>{' '}
          guides.
        </p>
      </section>

      <section id="privacy-first" className="scroll-mt-24 space-y-4 border-t border-white/10 pt-8">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
          Student Privacy &amp; Indian Regulatory Alignment
        </h2>
        <p>
          Because school learners use our workspace every day, privacy is treated as a foundational
          engineering requirement. CONAN AI aligns with India’s{' '}
          <strong className="text-white">
            Digital Personal Data Protection (DPDP) Act, 2023
          </strong>
          , keeps student chats isolated in private owner-only storage, and maintains child-safe,
          non-personalized advertising standards.
        </p>
        <div className="flex flex-wrap gap-x-6 gap-y-2 pt-2 text-sm">
          <a
            href="/privacy-policy"
            onClick={(e) => {
              e.preventDefault();
              props.onNavigatePage('privacy-policy');
            }}
            className="text-indigo-300 underline underline-offset-4 hover:text-indigo-200"
          >
            Read our Privacy Policy
          </a>
          <a
            href="/dpdp-compliance"
            onClick={(e) => {
              e.preventDefault();
              props.onNavigatePage('dpdp-compliance');
            }}
            className="text-indigo-300 underline underline-offset-4 hover:text-indigo-200"
          >
            DPDP Act 2023 Compliance Center
          </a>
          <a
            href="/faq"
            onClick={(e) => {
              e.preventDefault();
              props.onNavigatePage('faq');
            }}
            className="text-indigo-300 underline underline-offset-4 hover:text-indigo-200"
          >
            Frequently Asked Questions
          </a>
          <a
            href="/disclaimer"
            onClick={(e) => {
              e.preventDefault();
              props.onNavigatePage('disclaimer');
            }}
            className="text-slate-300 underline underline-offset-4 hover:text-white"
          >
            Academic Disclaimer
          </a>
        </div>
      </section>
    </LegalPageLayout>
  );
}
