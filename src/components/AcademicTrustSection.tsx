import { useState } from 'react';
import { ArrowRight, ChevronDown } from 'lucide-react';
import { CBSE_CLASS_GUIDES } from '../data/cbseGuides';
import { SEO_LANDING_PAGES } from '../data/seoLandingPages';
import { HOME_FAQ_ITEMS, type PublicPageView } from '../lib/seo';

interface AcademicTrustSectionProps {
  onNavigatePage: (view: PublicPageView) => void;
  onOpenWorkspace: () => void;
}

const CURRICULUM_PILLARS = [
  {
    index: '01',
    title: 'NCERT & Indian Board Alignment',
    description:
      'Every explanation adapts to your selected grade from Class 6 to Class 12 across CBSE, ICSE, and State Boards. Answers follow textbook terminology, SI units, and standard marking-scheme steps rather than generic summaries.',
  },
  {
    index: '02',
    title: 'Step-by-Step Mathematical Clarity',
    description:
      'Instead of jumping straight to final numbers, numericals in Algebra, Calculus, Physics, and Chemistry begin with the governing formula, show clear substitutions in clean LaTeX notation, and verify final units.',
  },
  {
    index: '03',
    title: 'English, Hindi & Hinglish Understanding',
    description:
      'Students learn fastest in the language they think in. Ask conceptual questions in English, Hindi, or natural Hinglish and receive structured definitions, relatable daily examples, and concise revision takeaways.',
  },
  {
    index: '04',
    title: 'Child-Safe & India DPDP Act Compliant',
    description:
      'Built for school learners under India’s Digital Personal Data Protection (DPDP) Act, 2023. Study chats stay private to your signed-in account, we never sell student records, and ad configurations remain strictly non-personalized for minors.',
  },
];

const STUDY_WORKFLOW = [
  {
    step: 'Step 1',
    heading: 'Set Your Class & Board',
    detail:
      'Choose your grade (Classes 6–12 or Competitive Exams) and board (CBSE, ICSE, State Board) once in your profile so depth and syllabus scope match your coursework.',
  },
  {
    step: 'Step 2',
    heading: 'Type, Speak by Voice, or Upload a Photo',
    detail:
      'Type an equation, use the built-in Voice-to-Text mic in English or Hindi, or upload/paste a photo of a textbook or handwritten sum for 1-, 2-, 3-, 4-, and 5-mark board exam answers.',
  },
  {
    step: 'Step 3',
    heading: 'Revise & Export Visual Study Notes',
    detail:
      'Review step-by-step derivations, exam-trap warnings, and formatted formulas—save chats by topic or generate downloadable HD Visual Revision Notes PNGs on Plus and Pro plans.',
  },
];

const PLATFORM_SPECIFICATIONS = [
  {
    label: 'Target Learners & Classes',
    value: 'Classes 6 to 12 across CBSE, ICSE/ISC, NCERT, and Indian State Boards, plus JEE Main, NEET UG, and CUET foundation learners.',
  },
  {
    label: 'Subjects Covered',
    value: 'Mathematics, Physics, Chemistry, Biology, Social Science (History, Geography, Civics), Economics, Accountancy, Computer Science (Python & MySQL), and English.',
  },
  {
    label: 'Languages & Input Modes',
    value: 'English (India), Hindi, and Hinglish — via keyboard chat, browser Web Speech Voice-to-Text dictation, and textbook or handwritten photo uploads.',
  },
  {
    label: 'Exam & Revision Tools',
    value: 'NEP 2020 marking-scheme answers (1M–5M), step-by-step LaTeX derivations, exam-trap alerts, and HD (1200×1600) Visual Study Notes PNG Studio.',
  },
  {
    label: 'Transparent INR Plans (UPI)',
    value: 'Free Starter (₹0), Conan Plus (₹50 / 28 Days), Conan Plus 3-Month Pack (₹75 / 90 Days), and Conan Pro Annual (₹500 / 365 Days) via direct UPI with zero auto-debit.',
  },
  {
    label: 'Privacy & Compliance',
    value: 'Aligned with India’s DPDP Act, 2023 (Section 9 children’s safeguards), private owner-only chat history, no sale of student data, and non-personalized ad settings.',
  },
] as const;

const TRANSPARENT_PLANS = [
  {
    name: 'Free Starter',
    price: '₹0',
    period: 'Free forever · No card needed',
    highlight: false,
    summary: 'Ideal for daily homework checks and trying CONAN AI risk-free.',
    points: [
      '8 AI study turns/day (including 2 Conan Core deep turns)',
      'Photo/screenshot doubt uploads & CONAN Voice mic',
      'CBSE, ICSE & NCERT Class 6–12 alignment in Hinglish',
      'Limit: Text-based revision notes only (no HD PNG export)',
    ],
    cta: 'Start Studying Free',
  },
  {
    name: 'Conan Plus (28 Days)',
    price: '₹50',
    period: 'One-time UPI · 28 Days',
    highlight: true,
    summary: 'Built for Class 10 & 12 unit tests, pre-boards, and regular revision.',
    points: [
      '25 AI study turns/day (280 turns across 28 days)',
      'Up to 10 Conan Core deep reasoning turns/day',
      'Unlocks HD Visual Study Notes PNG Studio',
      'Direct Google Pay / PhonePe UPI — zero auto-debit',
    ],
    cta: 'Get Started Free & Upgrade Anytime',
  },
  {
    name: 'Conan Plus 3-Month',
    price: '₹75',
    period: 'One-time UPI · 90 Days (₹25/mo)',
    highlight: false,
    summary: 'Best-value term pass covering full school term & pre-board prep.',
    points: [
      '20 AI study turns/day (450 turns across 90 days)',
      'Conan Auto + up to 8 Conan Core turns/day',
      'Full photo, notes & Visual Notes PNG Studio access',
      'Single ₹75 UPI payment — zero recurring charges',
    ],
    cta: 'View 3-Month Pass in Workspace',
  },
  {
    name: 'Conan Pro Annual',
    price: '₹500',
    period: 'One-time UPI · 365 Days',
    highlight: false,
    summary: 'Full academic year pass for heavy board exam and JEE/NEET prep.',
    points: [
      '45 AI study turns/day (3,200 turns/year fair-use)',
      'Up to 25 priority Conan Core deep turns/day',
      'Expanded 14-turn memory & 1M–5M board answer checks',
      'Full 365-day access via one UPI checkout',
    ],
    cta: 'View Annual Pass in Workspace',
  },
] as const;

export function AcademicTrustSection({
  onNavigatePage,
  onOpenWorkspace,
}: AcademicTrustSectionProps) {
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  return (
    <section
      id="academic-standards"
      aria-labelledby="academic-standards-heading"
      className="relative border-t border-white/8 bg-[#040712] py-20 sm:py-28"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        {/* Editorial Introduction */}
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-12">
          <div className="lg:col-span-5">
            <p className="text-xs font-medium tracking-wide text-indigo-300">
              Built for Indian School &amp; Board Learners
            </p>
            <h2
              id="academic-standards-heading"
              className="font-display mt-3 text-2xl font-semibold tracking-tight text-white [text-wrap:balance] sm:text-4xl"
            >
              Structured academic guidance you can study with every day.
            </h2>
            <p className="mt-4 text-sm leading-7 text-slate-300 sm:text-base">
              CONAN AI (ConanStudyVerse) is designed as a dependable digital study desk for
              students across Classes 6 to 12. Whether you are clearing a late-night Physics
              derivation, practicing CBSE board-style questions, or revising History timelines,
              every response prioritizes conceptual understanding over shortcuts.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={onOpenWorkspace}
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-[#05060b] transition-colors hover:bg-indigo-100 whitespace-nowrap"
              >
                Start Studying Free
              </button>
              <a
                href="/about"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigatePage('about');
                }}
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-white/15 px-5 py-2.5 text-sm font-medium text-slate-200 transition-colors hover:border-white/30 hover:text-white whitespace-nowrap"
              >
                Read Our Academic Mission
              </a>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:col-span-7">
            {CURRICULUM_PILLARS.map((pillar) => (
              <div
                key={pillar.index}
                className="border-t border-white/10 pt-5"
              >
                <p className="font-mono-tabular text-xs text-slate-400">{pillar.index}</p>
                <h3 className="font-display mt-2 text-lg font-semibold text-white">
                  {pillar.title}
                </h3>
                <p className="mt-2.5 text-sm leading-7 text-slate-300">
                  {pillar.description}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* How It Works */}
        <div className="mt-20 border-t border-white/10 pt-14">
          <div className="max-w-2xl">
            <h3 className="font-display text-xl font-semibold tracking-tight text-white sm:text-2xl">
              How students use CONAN AI for daily revision
            </h3>
            <p className="mt-2 text-sm leading-7 text-slate-400 sm:text-base">
              A straightforward workflow built to complement classroom teaching and NCERT textbooks.
            </p>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
            {STUDY_WORKFLOW.map((item) => (
              <div
                key={item.step}
                className="rounded-2xl border border-white/10 bg-[#070b18] p-6"
              >
                <p className="font-mono-tabular text-xs font-medium text-indigo-300">
                  {item.step}
                </p>
                <h4 className="font-display mt-2 text-base font-semibold text-white">
                  {item.heading}
                </h4>
                <p className="mt-2.5 text-sm leading-6 text-slate-300">
                  {item.detail}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* AI Assistant & Study Capabilities Directory */}
        <div className="mt-20 border-t border-white/10 pt-14">
          <div className="max-w-2xl">
            <h3 className="font-display text-xl font-semibold tracking-tight text-white sm:text-2xl">
              Explore CONAN AI Assistant &amp; Study Capabilities
            </h3>
            <p className="mt-2 text-sm leading-7 text-slate-400 sm:text-base">
              Learn how students use CONAN AI for online AI chat, step-by-step homework help, free
              daily doubt solving, and structured board exam revision.
            </p>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {SEO_LANDING_PAGES.map((page) => (
              <a
                key={page.slug}
                href={`/${page.slug}`}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigatePage(page.slug);
                }}
                className="group flex flex-col justify-between rounded-2xl border border-white/10 bg-[#070b18] p-5 transition-colors hover:border-indigo-400/45 hover:bg-[#0a1024]"
              >
                <div>
                  <p className="font-mono-tabular text-[11px] text-indigo-300">{page.metaTag}</p>
                  <h4 className="font-display mt-1.5 text-base font-semibold text-white group-hover:text-indigo-200">
                    {page.navLabel}
                  </h4>
                  <p className="mt-2 line-clamp-3 text-xs leading-5 text-slate-400">
                    {page.heroSubtitle}
                  </p>
                </div>
                <span className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-slate-300 group-hover:text-white">
                  <span>Explore</span>
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                </span>
              </a>
            ))}
          </div>
        </div>

        {/* Class 6–12 CBSE & NCERT Study Directory */}
        <div className="mt-20 border-t border-white/10 pt-14">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div className="max-w-2xl">
              <h3 className="font-display text-xl font-semibold tracking-tight text-white sm:text-2xl">
                CBSE &amp; NCERT Class 6–12 Study Guides
              </h3>
              <p className="mt-2 text-sm leading-7 text-slate-400 sm:text-base">
                Browse NCERT chapter maps, board exam preparation tips, and sample doubts tailored
                for every class from Class 6 to Class 12.
              </p>
            </div>
            <a
              href="/cbse-ai-tutor"
              onClick={(e) => {
                e.preventDefault();
                onNavigatePage('cbse-ai-tutor');
              }}
              className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 text-sm font-medium text-indigo-300 underline underline-offset-4 transition-colors hover:text-indigo-200 whitespace-nowrap"
            >
              <span>CBSE AI Tutor Hub</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </a>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {CBSE_CLASS_GUIDES.map((guide) => (
              <a
                key={guide.slug}
                href={`/${guide.slug}`}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigatePage(guide.slug);
                }}
                className="group flex flex-col justify-between rounded-2xl border border-white/10 bg-[#070b18] p-5 transition-colors hover:border-indigo-400/45 hover:bg-[#0a1024]"
              >
                <div>
                  <p className="font-mono-tabular text-xs text-indigo-300">{guide.shortTag}</p>
                  <h4 className="font-display mt-1.5 text-base font-semibold text-white group-hover:text-indigo-200">
                    {guide.classLabel} CBSE &amp; NCERT
                  </h4>
                  <p className="mt-2 line-clamp-2 text-xs leading-5 text-slate-400">
                    {guide.heroSubtitle}
                  </p>
                </div>
                <span className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-slate-300 group-hover:text-white">
                  <span>Open guide</span>
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                </span>
              </a>
            ))}
            <a
              href="/cbse-ai-tutor"
              onClick={(e) => {
                e.preventDefault();
                onNavigatePage('cbse-ai-tutor');
              }}
              className="group flex flex-col justify-between rounded-2xl border border-indigo-400/25 bg-indigo-500/[0.06] p-5 transition-colors hover:border-indigo-400/50 hover:bg-indigo-500/[0.12]"
            >
              <div>
                <p className="font-mono-tabular text-xs text-indigo-200">All Boards · Free AI</p>
                <h4 className="font-display mt-1.5 text-base font-semibold text-white">
                  CBSE, ICSE &amp; NCERT AI Tutor
                </h4>
                <p className="mt-2 text-xs leading-5 text-slate-300">
                  Explore how CONAN AI solves numericals, derivations, and Hinglish doubts across
                  all grades.
                </p>
              </div>
              <span className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-indigo-200 group-hover:text-white">
                <span>Explore hub</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </span>
            </a>
          </div>
        </div>

        {/* Platform Specifications & Academic Coverage (Citation-Ready Summary) */}
        <div
          data-geo-summary="true"
          className="mt-20 border-t border-white/10 pt-14"
        >
          <div className="max-w-2xl">
            <p className="text-xs font-medium tracking-wide text-indigo-300">
              Platform Overview &amp; Verified Specifications
            </p>
            <h3 className="font-display mt-2 text-xl font-semibold tracking-tight text-white sm:text-2xl">
              CONAN AI at a glance for Indian school students
            </h3>
            <p className="mt-2 text-sm leading-7 text-slate-400 sm:text-base">
              A concise, factual summary of supported boards, study capabilities, transparent INR
              UPI plans, and student privacy protections on conanstudy.co.in.
            </p>
          </div>

          <dl className="mt-8 overflow-hidden rounded-2xl border border-white/10 bg-[#070b18] divide-y divide-white/8">
            {PLATFORM_SPECIFICATIONS.map((spec) => (
              <div
                key={spec.label}
                className="grid grid-cols-1 gap-2 px-5 py-4 sm:grid-cols-12 sm:gap-6 sm:px-6"
              >
                <dt className="text-xs font-semibold tracking-wide text-indigo-200 sm:col-span-4 sm:text-sm">
                  {spec.label}
                </dt>
                <dd className="text-sm leading-6 text-slate-300 sm:col-span-8">
                  {spec.value}
                </dd>
              </div>
            ))}
          </dl>
        </div>

        {/* Transparent Pricing & Free vs Paid Plans (Conversion Clarity) */}
        <div
          id="plans"
          className="mt-20 scroll-mt-24 border-t border-white/10 pt-14"
        >
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div className="max-w-2xl">
              <p className="text-xs font-medium tracking-wide text-indigo-300">
                Transparent Student Pricing · Zero Auto-Debit
              </p>
              <h3 className="font-display mt-2 text-xl font-semibold tracking-tight text-white sm:text-2xl">
                Start free forever—upgrade by UPI only when you need more turns
              </h3>
              <p className="mt-2 text-sm leading-7 text-slate-400 sm:text-base">
                Every student gets 8 free AI study turns daily plus an optional ₹0 7-day trial.
                Paid passes use one-time Google Pay or PhonePe UPI payments with no hidden renewals.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenWorkspace}
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-[#05060b] transition-colors hover:bg-indigo-100 whitespace-nowrap"
            >
              <span>Start Free — No Card Needed</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {TRANSPARENT_PLANS.map((plan) => (
              <div
                key={plan.name}
                className={`flex flex-col justify-between rounded-2xl border p-5 ${
                  plan.highlight
                    ? 'border-indigo-400/45 bg-indigo-500/[0.08]'
                    : 'border-white/10 bg-[#070b18]'
                }`}
              >
                <div>
                  <div className="flex items-baseline justify-between gap-2">
                    <h4 className="font-display text-base font-semibold text-white">
                      {plan.name}
                    </h4>
                    {plan.highlight && (
                      <span className="rounded-md bg-indigo-500/25 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-indigo-200 uppercase">
                        Popular
                      </span>
                    )}
                  </div>
                  <p className="font-display mt-3 text-3xl font-semibold tracking-tight text-white">
                    {plan.price}
                  </p>
                  <p className="mt-1 text-xs text-indigo-200/80">{plan.period}</p>
                  <p className="mt-3 text-xs leading-5 text-slate-400">{plan.summary}</p>
                  <ul className="mt-4 space-y-2 border-t border-white/8 pt-4 text-xs leading-5 text-slate-300">
                    {plan.points.map((pt) => (
                      <li key={pt} className="flex items-start gap-2">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-400" />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={onOpenWorkspace}
                  className={`mt-6 inline-flex min-h-[40px] w-full items-center justify-center rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
                    plan.highlight
                      ? 'bg-white text-[#05060b] hover:bg-indigo-100'
                      : 'border border-white/15 bg-white/[0.04] text-slate-200 hover:border-white/30 hover:text-white'
                  }`}
                >
                  {plan.cta}
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Frequently Asked Questions */}
        <div className="mt-20 border-t border-white/10 pt-14">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <h3 className="font-display text-xl font-semibold tracking-tight text-white sm:text-2xl">
                Frequently asked questions
              </h3>
              <p className="mt-3 text-sm leading-7 text-slate-400">
                Clear answers for students, parents, and educators on syllabus coverage, data
                protection under India’s DPDP Act, and academic integrity.
              </p>
              <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm">
                <a
                  href="/dpdp-compliance"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigatePage('dpdp-compliance');
                  }}
                  className="text-indigo-300 underline underline-offset-4 transition-colors hover:text-indigo-200"
                >
                  DPDP Act 2023 Compliance
                </a>
                <a
                  href="/contact"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigatePage('contact');
                  }}
                  className="text-slate-300 underline underline-offset-4 transition-colors hover:text-white"
                >
                  Contact Support
                </a>
              </div>
            </div>

            <div className="divide-y divide-white/10 border-t border-b border-white/10 lg:col-span-8">
              {HOME_FAQ_ITEMS.map((faq, idx) => {
                const isOpen = openFaqIndex === idx;
                return (
                  <div key={faq.question}>
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                      className="flex min-h-[56px] w-full items-center justify-between gap-4 py-4 text-left text-sm font-medium text-white transition-colors hover:text-indigo-200 sm:text-base"
                    >
                      <span>{faq.question}</span>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200 ${
                          isOpen ? 'rotate-180 text-indigo-300' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                    {isOpen && (
                      <p className="pb-5 pr-8 text-sm leading-7 text-slate-300">
                        {faq.answer}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
