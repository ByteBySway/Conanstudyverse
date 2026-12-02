import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { HOME_FAQ_ITEMS, type PublicPageView } from '../lib/seo';

interface AcademicTrustSectionProps {
  onNavigatePage: (view: PublicPageView) => void;
  onOpenWorkspace: () => void;
}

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

const PLANS = [
  {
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
    name: 'Conan Plus · 28 Days',
    price: '₹50',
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
    name: 'Conan Plus · 3 Months',
    price: '₹75',
    period: 'One-time UPI · 90 days',
    highlight: true,
    points: [
      '20 AI turns/day (8 Conan Core)',
      'HD Visual Notes PNG Studio',
      'Gold badge · Best value',
    ],
    cta: 'Choose 3 Months',
  },
  {
    name: 'Conan Pro Annual',
    price: '₹500',
    period: 'One-time UPI · 365 days',
    highlight: false,
    points: [
      '45 AI turns/day (25 Conan Core)',
      'Extended memory & Visual Notes',
      'Platinum badge · Full year',
    ],
    cta: 'Choose Annual',
  },
] as const;

export function AcademicTrustSection({
  onNavigatePage,
  onOpenWorkspace,
}: AcademicTrustSectionProps) {
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  return (
    <section
      id="how-it-works"
      aria-labelledby="how-it-works-heading"
      className="relative border-t border-white/8 bg-[#010205] py-20 sm:py-28"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        {/* How CONAN AI Works */}
        <div>
          <p className="font-mono-tabular text-[11px] font-medium tracking-[0.22em] text-indigo-300 uppercase">
            How It Works
          </p>
          <h2
            id="how-it-works-heading"
            className="font-display mt-3 text-2xl font-semibold tracking-tight text-white [text-wrap:balance] sm:text-4xl"
          >
            How CONAN AI works
          </h2>

          <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
            {HOW_IT_WORKS_STEPS.map((item) => (
              <div
                key={item.step}
                className="rounded-2xl border border-white/10 bg-[#05070e] p-6"
              >
                <p className="font-mono-tabular text-xs font-medium text-indigo-300">
                  {item.step}
                </p>
                <h3 className="font-display mt-2.5 text-lg font-semibold text-white">
                  {item.heading}
                </h3>
                <p className="mt-2.5 text-sm leading-6 text-slate-300">
                  {item.detail}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Essential Plans */}
        <div
          id="plans"
          className="mt-20 scroll-mt-24 border-t border-white/10 pt-16"
        >
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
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
          </div>

          <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {PLANS.map((plan) => (
              <div
                key={plan.name}
                className={`flex flex-col justify-between rounded-2xl border p-5 transition-colors ${
                  plan.highlight
                    ? 'border-indigo-400/50 bg-indigo-500/[0.08]'
                    : 'border-white/10 bg-[#05070e]'
                }`}
              >
                <div>
                  <h3 className="font-display text-base font-semibold text-white">
                    {plan.name}
                  </h3>
                  <p className="font-display mt-3 text-3xl font-semibold tracking-tight text-white">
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
                  onClick={onOpenWorkspace}
                  className={`mt-6 inline-flex min-h-[42px] w-full items-center justify-center rounded-xl px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                    plan.highlight
                      ? 'bg-white text-[#05060b] hover:bg-indigo-100'
                      : 'border border-white/15 bg-white/[0.04] text-slate-100 hover:border-white/30 hover:text-white'
                  }`}
                >
                  {plan.cta}
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Essential FAQ */}
        <div className="mt-20 border-t border-white/10 pt-16">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <h2 className="font-display text-xl font-semibold tracking-tight text-white sm:text-2xl">
                Questions
              </h2>
              <p className="mt-2.5 text-sm leading-6 text-slate-400">
                Quick answers on subjects, privacy, and support.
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
                return (
                  <div key={faq.question}>
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                      className="flex min-h-[54px] w-full items-center justify-between gap-4 py-4 text-left text-sm font-medium text-white transition-colors hover:text-indigo-200 sm:text-base"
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
