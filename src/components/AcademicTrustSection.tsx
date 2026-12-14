import { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ChevronDown } from 'lucide-react';
import { HOME_FAQ_ITEMS, type PublicPageView } from '../lib/seo';
import type { ConanPaidPlanId } from '../lib/billing';

interface AcademicTrustSectionProps {
  onNavigatePage: (view: PublicPageView) => void;
  onOpenWorkspace: () => void;
  onSelectPlan: (planId: ConanPaidPlanId) => void;
}

const ASTRA_EASE = [0.16, 1, 0.3, 1] as const;

const HOW_IT_WORKS_STEPS = [
  {
    step: '01',
    heading: 'Set Your Class & Board',
    detail:
      'Choose your class (6–12 or Competitive) and board once so explanations match your syllabus automatically.',
  },
  {
    step: '02',
    heading: 'Ask by Text, Voice, or Photo',
    detail:
      'Type a doubt, speak naturally with Conan Voice, or upload a photo of a textbook question or notebook.',
  },
  {
    step: '03',
    heading: 'Learn Step by Step',
    detail:
      'Get clear derivations, worked formulas, searchable chat history, and downloadable visual revision notes.',
  },
] as const;

const PLANS: ReadonlyArray<{
  planId: 'free' | ConanPaidPlanId;
  name: string;
  price: string;
  period: string;
  highlight: boolean;
  points: readonly string[];
  cta: string;
}> = [
  {
    planId: 'free',
    name: 'Free Starter',
    price: '₹0',
    period: 'Free forever',
    highlight: false,
    points: [
      '8 AI turns/day (2 Conan Core)',
      'Photo solving & Conan Voice',
      'English, Hindi & Hinglish',
    ],
    cta: 'Start Free',
  },
  {
    planId: 'plus_monthly',
    name: 'Conan Plus · 28 Days',
    price: '₹49',
    period: 'One-time UPI · 28 days',
    highlight: false,
    points: [
      '25 AI turns/day (10 Conan Core)',
      'HD Visual Notes PNG Studio',
      'Gold badge · Zero auto-debit',
    ],
    cta: 'Choose 28 Days',
  },
  {
    planId: 'plus_quarterly',
    name: 'Conan Plus · 3 Months',
    price: '₹149',
    period: 'One-time UPI · 90 days',
    highlight: true,
    points: [
      '20 AI turns/day (8 Conan Core)',
      'HD Visual Notes PNG Studio',
      'Gold badge · Full 90-day term',
    ],
    cta: 'Choose 3 Months',
  },
  {
    planId: 'pro_yearly',
    name: 'Conan Pro Annual',
    price: '₹599',
    period: 'One-time UPI · 365 days',
    highlight: false,
    points: [
      '45 AI turns/day (25 Conan Core)',
      'Extended memory & Visual Notes',
      'Platinum badge · Full year',
    ],
    cta: 'Choose Annual',
  },
];

export function AcademicTrustSection({
  onNavigatePage,
  onOpenWorkspace,
  onSelectPlan,
}: AcademicTrustSectionProps) {
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const reducedMotion = useReducedMotion();

  return (
    <section
      id="how-it-works"
      aria-labelledby="how-it-works-heading"
      className="relative border-t border-white/8 bg-[#010205] py-20 sm:py-28"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        {/* How CONAN AI Works */}
        <div>
          <motion.p
            initial={reducedMotion ? false : { opacity: 0, y: 8 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.12 }}
            transition={{ duration: 0.22, ease: ASTRA_EASE }}
            className="font-mono-tabular text-[11px] font-medium tracking-[0.22em] text-indigo-300 uppercase"
          >
            How It Works
          </motion.p>

          <div className="overflow-hidden">
            <motion.h2
              id="how-it-works-heading"
              initial={reducedMotion ? false : { opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.12 }}
              transition={{ duration: 0.28, delay: 0.02, ease: ASTRA_EASE }}
              className="font-display mt-3 text-2xl font-semibold tracking-tight text-white [text-wrap:balance] sm:text-4xl"
            >
              How CONAN AI works
            </motion.h2>
          </div>

          <motion.div
            aria-hidden="true"
            initial={reducedMotion ? false : { scaleX: 0, opacity: 0 }}
            whileInView={{ scaleX: 1, opacity: 1 }}
            viewport={{ once: true, amount: 0.12 }}
            transition={{ duration: 0.34, delay: 0.04, ease: ASTRA_EASE }}
            style={{ transformOrigin: '0% 50%' }}
            className="mt-6 h-px w-full bg-gradient-to-r from-indigo-400/45 via-white/12 to-transparent"
          />

          <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
            {HOW_IT_WORKS_STEPS.map((item, idx) => (
              <motion.div
                key={item.step}
                initial={reducedMotion ? false : { opacity: 0, y: 18, scale: 0.98 }}
                whileInView={{ opacity: 1, y: 0, scale: 1 }}
                viewport={{ once: true, amount: 0.1 }}
                transition={{
                  duration: 0.26,
                  delay: idx * 0.035,
                  ease: ASTRA_EASE,
                }}
                whileHover={reducedMotion ? undefined : { y: -4 }}
                className="group relative overflow-hidden rounded-2xl border border-white/10 bg-[#05070e] p-6 transition-colors duration-150 hover:border-indigo-400/40"
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-indigo-400/0 to-transparent transition-opacity duration-150 group-hover:via-indigo-400/60"
                />
                <p className="font-mono-tabular text-xs font-medium text-indigo-300">
                  {item.step}
                </p>
                <h3 className="font-display mt-2.5 text-lg font-semibold text-white">
                  {item.heading}
                </h3>
                <p className="mt-2.5 text-sm leading-6 text-slate-300">
                  {item.detail}
                </p>
              </motion.div>
            ))}
          </div>
        </div>

        {/* Essential Plans */}
        <div
          id="plans"
          className="mt-20 scroll-mt-24 border-t border-white/10 pt-16"
        >
          <motion.div
            initial={reducedMotion ? false : { opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.12 }}
            transition={{ duration: 0.26, ease: ASTRA_EASE }}
            className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"
          >
            <div>
              <p className="font-mono-tabular text-[11px] font-medium tracking-[0.22em] text-indigo-300 uppercase">
                Plans
              </p>
              <h2 className="font-display mt-2 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                Simple, transparent pricing
              </h2>
            </div>
            <p className="text-xs text-slate-400">
              One-time UPI payments · Zero auto-debit
            </p>
          </motion.div>

          <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {PLANS.map((plan, idx) => (
              <motion.div
                key={plan.name}
                initial={reducedMotion ? false : { opacity: 0, y: 18, scale: 0.98 }}
                whileInView={{ opacity: 1, y: 0, scale: 1 }}
                viewport={{ once: true, amount: 0.08 }}
                transition={{
                  duration: 0.26,
                  delay: idx * 0.035,
                  ease: ASTRA_EASE,
                }}
                whileHover={reducedMotion ? undefined : { y: -4 }}
                className={`flex flex-col justify-between rounded-2xl border p-5 transition-colors duration-150 ${
                  plan.highlight
                    ? 'border-indigo-400/50 bg-indigo-500/[0.08] hover:border-indigo-300/75'
                    : 'border-white/10 bg-[#05070e] hover:border-white/25'
                }`}
              >
                <div>
                  <h3 className="font-display text-base font-semibold text-white">
                    {plan.name}
                  </h3>
                  <p className="font-display font-mono-tabular mt-3 text-3xl font-semibold tracking-tight text-white">
                    {plan.price}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">{plan.period}</p>

                  <ul className="mt-5 space-y-2 border-t border-white/8 pt-4 text-xs leading-5 text-slate-300">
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
                  onClick={() => {
                    if (plan.planId === 'free') {
                      onOpenWorkspace();
                    } else {
                      onSelectPlan(plan.planId);
                    }
                  }}
                  className={`mt-6 inline-flex min-h-[42px] w-full items-center justify-center rounded-xl px-4 py-2 text-xs font-semibold transition-all duration-200 active:scale-[0.98] whitespace-nowrap ${
                    plan.highlight
                      ? 'bg-white text-[#05060b] hover:bg-indigo-100'
                      : 'border border-white/15 bg-white/[0.04] text-slate-100 hover:border-white/30 hover:text-white'
                  }`}
                >
                  {plan.cta}
                </button>
              </motion.div>
            ))}
          </div>
        </div>

        {/* Concise GEO Brand Summary & Study Guides Directory */}
        <div
          data-geo-summary=""
          className="mt-20 border-t border-white/10 pt-16"
        >
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <p className="font-mono-tabular text-[11px] font-medium tracking-[0.22em] text-indigo-300 uppercase">
                Academic Coverage
              </p>
              <h2 className="font-display mt-2 text-xl font-semibold tracking-tight text-white sm:text-2xl">
                AI Study Assistant, NCERT Quizzes &amp; Board Exam Guides
              </h2>
              <p className="mt-3 text-sm leading-7 text-slate-300">
                <strong className="text-white">CONAN AI</strong> is an Indian educational AI
                assistant and free online tutor for students in Classes 6–12, educators, and JEE,
                NEET, and CUET aspirants. It combines step-by-step LaTeX doubt solving in English,
                Hindi, and Hinglish, direct PDF question solving in Tutor Display Mode, 93+ curated
                NCERT quizzes, and a rationalised Class 10 AI MCQ generator across 75 chapters.
              </p>
              <div className="mt-5 flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={onOpenWorkspace}
                  className="inline-flex min-h-[42px] items-center justify-center rounded-xl bg-white px-4 py-2 text-xs font-semibold text-[#05060b] transition-colors hover:bg-indigo-100"
                >
                  Ask Your First Question
                </button>
                <a
                  href="/class-10-cbse-study-resources"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigatePage('class-10-cbse-study-resources');
                  }}
                  className="inline-flex min-h-[42px] items-center justify-center rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-white/30 hover:text-white"
                >
                  Explore Study Resources
                </a>
              </div>
            </div>
            <div className="lg:col-span-7">
              <p className="text-xs font-medium tracking-wide text-slate-400">
                Explore AI study tools, subject help &amp; NCERT syllabus guides
              </p>
              <nav
                aria-label="AI education and CBSE NCERT study resources"
                className="mt-3 flex flex-wrap gap-2.5"
              >
                {(
                  [
                    { view: 'ai-study-assistant' as PublicPageView, label: 'AI Study Assistant' },
                    { view: 'ai-homework-helper' as PublicPageView, label: 'AI Homework Helper' },
                    { view: 'ai-tutor-for-students' as PublicPageView, label: 'AI Tutor for Students' },
                    {
                      view: 'class-10-cbse-study-resources' as PublicPageView,
                      label: 'Class 10 CBSE Study Resources',
                    },
                    { view: 'physics-homework-help' as PublicPageView, label: 'Physics Homework Help' },
                    { view: 'ai-pdf-question-solver' as PublicPageView, label: 'AI PDF Question Solver' },
                    { view: 'ai-quiz-generator' as PublicPageView, label: 'AI Quiz Generator (NCERT)' },
                    { view: 'free-ai-chatbot' as PublicPageView, label: 'Free AI Chatbot' },
                    { view: 'best-ai-for-education' as PublicPageView, label: 'AI for Education' },
                    { view: 'cbse-ai-tutor' as PublicPageView, label: 'CBSE Classes 6–12 Hub' },
                    { view: 'ncert-study-assistant' as PublicPageView, label: 'NCERT Study Assistant' },
                    { view: 'board-exam-preparation' as PublicPageView, label: 'Board Exam Preparation' },
                    { view: 'class-10-cbse' as PublicPageView, label: 'Class 10 CBSE Guide' },
                    { view: 'class-12-cbse' as PublicPageView, label: 'Class 12 CBSE Guide' },
                  ] as const
                ).map((item) => (
                  <a
                    key={item.view}
                    href={`/${item.view}`}
                    onClick={(e) => {
                      e.preventDefault();
                      onNavigatePage(item.view);
                    }}
                    className="inline-flex min-h-[38px] items-center rounded-xl border border-white/12 bg-[#05070e] px-3.5 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-indigo-400/50 hover:text-white"
                  >
                    {item.label}
                  </a>
                ))}
              </nav>
            </div>
          </div>
        </div>

        {/* Essential FAQ */}
        <motion.div
          id="faqs"
          initial={reducedMotion ? false : { opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.1 }}
          transition={{ duration: 0.26, ease: ASTRA_EASE }}
          className="mt-20 border-t border-white/10 pt-16"
        >
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <h2 className="font-display text-xl font-semibold tracking-tight text-white sm:text-2xl">
                Frequently Asked Questions
              </h2>
              <p className="mt-2.5 text-sm leading-6 text-slate-400">
                Clear answers on CONAN AI, CBSE &amp; NCERT study help, board exams, and privacy.
              </p>
              <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs">
                <a
                  href="/dpdp-compliance"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigatePage('dpdp-compliance');
                  }}
                  className="text-indigo-300 underline underline-offset-4 transition-colors hover:text-indigo-200"
                >
                  Privacy &amp; DPDP
                </a>
                <a
                  href="/contact"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigatePage('contact');
                  }}
                  className="text-slate-300 underline underline-offset-4 transition-colors hover:text-white"
                >
                  Contact
                </a>
              </div>
            </div>

            <div className="divide-y divide-white/10 border-t border-b border-white/10 lg:col-span-8">
              {HOME_FAQ_ITEMS.map((faq, idx) => {
                const isOpen = openFaqIndex === idx;
                const answerId = `home-faq-answer-${idx}`;
                return (
                  <div key={faq.question}>
                    <h3 className="m-0">
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        aria-controls={answerId}
                        onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                        className="flex min-h-[54px] w-full items-center justify-between gap-4 py-4 text-left text-sm font-medium text-white transition-colors hover:text-indigo-200 sm:text-base"
                      >
                        <span>{faq.question}</span>
                        <ChevronDown
                          className={`h-4 w-4 shrink-0 text-slate-400 transition-transform duration-150 ${
                            isOpen ? 'rotate-180 text-indigo-300' : ''
                          }`}
                          aria-hidden="true"
                        />
                      </button>
                    </h3>
                    <div
                      id={answerId}
                      aria-hidden={!isOpen}
                      className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out ${
                        isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                      }`}
                    >
                      <div className="overflow-hidden">
                        <p className="pb-5 pr-8 text-sm leading-7 text-slate-300">
                          {faq.answer}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
