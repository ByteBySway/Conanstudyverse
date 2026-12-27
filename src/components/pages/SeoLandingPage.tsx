import { useState } from 'react';
import { ArrowRight, ChevronDown } from 'lucide-react';
import { CBSE_CLASS_GUIDES } from '../../data/cbseGuides';
import {
  SEO_LANDING_PAGE_MAP,
  type SeoLandingSlug,
} from '../../data/seoLandingPages';
import type { PublicPageView } from '../../lib/seo';
import { SITE_LEGAL_CONFIG } from '../../lib/siteConfig';
import { LegalPageLayout } from '../LegalPageLayout';

interface SeoLandingPageProps {
  slug: SeoLandingSlug;
  isSignedIn: boolean;
  onNavigatePage: (view: PublicPageView) => void;
  onNavigateHomeSection: (sectionId: string) => void;
  onOpenWorkspace: () => void;
}

export function SeoLandingPage({
  slug,
  isSignedIn,
  onNavigatePage,
  onNavigateHomeSection,
  onOpenWorkspace,
}: SeoLandingPageProps) {
  const page = SEO_LANDING_PAGE_MAP[slug];
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const toc = [
    ...(page.quickAnswerQuestion ? [{ id: 'quick-answer', label: 'Quick Answer' }] : []),
    { id: 'overview', label: 'Overview' },
    ...(page.keyDefinitions && page.keyDefinitions.length > 0
      ? [{ id: 'definitions', label: 'Key Definitions' }]
      : []),
    ...(page.comparisonRows && page.comparisonRows.length > 0
      ? [{ id: 'comparison', label: 'Comparison' }]
      : []),
    { id: 'capabilities', label: 'Key Capabilities' },
    { id: 'examples', label: 'Real Study Examples' },
    { id: 'how-to-start', label: 'How to Start' },
    { id: 'pricing', label: 'Free & Paid Plans' },
    ...(page.externalReferences && page.externalReferences.length > 0
      ? [{ id: 'references', label: 'Official References' }]
      : []),
    { id: 'faqs', label: 'FAQs' },
    { id: 'explore-more', label: 'Related Guides' },
  ];

  const secondaryResourceView: PublicPageView =
    slug === 'class-10-cbse-study-resources' ? 'cbse-ai-tutor' : 'class-10-cbse-study-resources';
  const secondaryResourceLabel =
    slug === 'class-10-cbse-study-resources'
      ? 'Browse All Class 6–12 CBSE Guides'
      : 'Explore Study Resources';

  return (
    <LegalPageLayout
      currentView={slug}
      title={page.heroHeading}
      subtitle={page.heroSubtitle}
      metaItems={[
        page.metaTag,
        'English, Hindi & Hinglish',
        `Updated: ${SITE_LEGAL_CONFIG.lastUpdated}`,
      ]}
      toc={toc}
      isSignedIn={isSignedIn}
      onNavigatePage={onNavigatePage}
      onNavigateHomeSection={onNavigateHomeSection}
      onOpenWorkspace={onOpenWorkspace}
    >
      {/* AEO Quick Answer Block */}
      {page.quickAnswerQuestion && page.quickAnswerSummary && (
        <section
          id="quick-answer"
          data-geo-summary
          className="scroll-mt-24 rounded-2xl border border-indigo-400/25 bg-indigo-500/[0.07] p-5 sm:p-6"
        >
          <p className="font-mono-tabular text-[11px] font-semibold tracking-wider text-indigo-300 uppercase">
            Direct Answer
          </p>
          <h2 className="font-display mt-1.5 text-lg font-semibold tracking-tight text-white sm:text-xl">
            {page.quickAnswerQuestion}
          </h2>
          <p className="mt-2.5 text-sm leading-7 text-slate-200 sm:text-[15px]">
            {page.quickAnswerSummary}
          </p>
        </section>
      )}

      {/* Section 1: Overview */}
      <section id="overview" className="scroll-mt-24 space-y-4">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
          {page.introHeading}
        </h2>
        {page.introParagraphs.map((paragraph) => (
          <p key={paragraph}>{paragraph}</p>
        ))}
        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="button"
            onClick={onOpenWorkspace}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-[#05060b] transition-colors hover:bg-indigo-100"
          >
            <span>{page.ctaLabel}</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
          <a
            href={`/${secondaryResourceView}`}
            onClick={(e) => {
              e.preventDefault();
              onNavigatePage(secondaryResourceView);
            }}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/15 bg-white/[0.03] px-4 py-2.5 text-sm font-medium text-slate-200 transition-colors hover:border-white/30 hover:text-white"
          >
            <span>{secondaryResourceLabel}</span>
          </a>
          {(slug === 'ai-pdf-question-solver' ||
            slug === 'ai-pdf-solver' ||
            slug === 'physics-homework-help' ||
            slug === 'ai-tutor-for-students') && (
            <a
              href="/learn"
              onClick={(e) => {
                e.preventDefault();
                window.history.pushState(null, '', '/learn');
                window.dispatchEvent(new PopStateEvent('popstate'));
                window.scrollTo({ top: 0, behavior: 'auto' });
              }}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-indigo-400/30 bg-indigo-500/10 px-4 py-2.5 text-sm font-medium text-indigo-200 transition-colors hover:border-indigo-300/50 hover:text-white"
            >
              <span>Open PDF Tutor Display Mode</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          )}
        </div>
      </section>

      {/* AEO Key Definitions */}
      {page.keyDefinitions && page.keyDefinitions.length > 0 && (
        <section id="definitions" className="scroll-mt-24 space-y-4 border-t border-white/10 pt-8">
          <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
            {page.keyDefinitionsHeading || 'Key Concepts & Definitions'}
          </h2>
          <dl className="grid grid-cols-1 gap-3.5">
            {page.keyDefinitions.map((item) => (
              <div
                key={item.term}
                className="rounded-2xl border border-white/10 bg-[#070b18] p-5"
              >
                <dt className="font-display text-base font-semibold text-white">{item.term}</dt>
                <dd className="mt-1.5 text-sm leading-6 text-slate-300">{item.definition}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {page.comparisonRows && page.comparisonRows.length > 0 && (
        <section
          id="comparison"
          aria-labelledby="comparison-heading"
          className="scroll-mt-24 space-y-4 border-t border-white/10 pt-8"
        >
          <h2
            id="comparison-heading"
            className="font-display text-2xl font-semibold tracking-tight text-white"
          >
            {page.comparisonHeading || 'CONAN AI vs. Generic AI Chatbots'}
          </h2>
          <div className="overflow-x-auto rounded-2xl border border-white/10 bg-[#070b18]">
            <table className="w-full min-w-[560px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-white/10 bg-white/[0.03]">
                  <th scope="col" className="px-4 py-3 font-semibold text-slate-200">
                    Education Criterion
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold text-emerald-300">
                    CONAN AI (Education-First)
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold text-slate-400">
                    Generic Chatbots
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8">
                {page.comparisonRows.map((row) => (
                  <tr key={row.criterion}>
                    <th scope="row" className="px-4 py-3.5 font-medium text-white align-top">
                      {row.criterion}
                    </th>
                    <td className="px-4 py-3.5 text-slate-200 align-top">{row.conanAi}</td>
                    <td className="px-4 py-3.5 text-slate-400 align-top">{row.genericChatbots}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Section 2: Key Use Cases */}
      <section id="capabilities" className="scroll-mt-24 space-y-5 border-t border-white/10 pt-8">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
          {page.useCasesHeading}
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {page.useCases.map((item, idx) => (
            <div
              key={item.title}
              className="rounded-2xl border border-white/10 bg-[#070b18] p-5"
            >
              <p className="font-mono-tabular text-xs text-indigo-300">0{idx + 1}</p>
              <h3 className="font-display mt-1.5 text-base font-semibold text-white">
                {item.title}
              </h3>
              <p className="mt-2 text-sm leading-6 text-slate-300">{item.detail}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Section 3: Real Examples */}
      <section id="examples" className="scroll-mt-24 space-y-5 border-t border-white/10 pt-8">
        <div>
          <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
            {page.examplesHeading}
          </h2>
          <p className="mt-2 text-sm leading-7 text-slate-400">
            Realistic prompts showing how CONAN AI structures answers so you understand the concept
            and method clearly.
          </p>
        </div>

        <div className="space-y-4">
          {page.examples.map((ex) => (
            <div
              key={ex.label}
              className="rounded-2xl border border-white/10 bg-[#070b18] p-5"
            >
              <p className="font-mono-tabular text-xs font-medium text-indigo-300">{ex.label}</p>
              <p className="mt-2 rounded-xl border border-white/8 bg-black/35 px-4 py-3 text-sm font-medium text-white">
                &ldquo;{ex.studentPrompt}&rdquo;
              </p>
              <p className="mt-3 text-sm leading-6 text-slate-300">
                <strong className="text-slate-100">How CONAN AI responds: </strong>
                {ex.howConanHelps}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Section 4: Workflow Steps */}
      <section id="how-to-start" className="scroll-mt-24 space-y-5 border-t border-white/10 pt-8">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
          {page.workflowHeading}
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {page.workflowSteps.map((step) => (
            <div
              key={step.step}
              className="rounded-2xl border border-white/10 bg-[#070b18] p-5"
            >
              <p className="font-mono-tabular text-xs font-semibold text-indigo-300">
                Step {step.step}
              </p>
              <h3 className="font-display mt-1.5 text-base font-semibold text-white">
                {step.title}
              </h3>
              <p className="mt-2 text-sm leading-6 text-slate-300">{step.detail}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Section 4.5: Transparent Free vs Paid Plans */}
      <section
        id="pricing"
        className="scroll-mt-24 space-y-5 border-t border-white/10 pt-8"
      >
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
              Transparent Free &amp; Student UPI Plans
            </h2>
            <p className="mt-1.5 text-sm text-slate-400">
              Start free with zero card required. Upgrade only when you need higher daily limits or
              HD Visual Study Notes—always one-time UPI with zero auto-debit.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenWorkspace}
            className="inline-flex min-h-[42px] shrink-0 items-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-[#05060b] transition-colors hover:bg-indigo-100 whitespace-nowrap"
          >
            <span>{page.ctaLabel}</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-white/10 bg-[#070b18] p-5">
            <p className="font-mono-tabular text-xs text-slate-400">Free Starter · ₹0 Forever</p>
            <h3 className="font-display mt-1 text-lg font-semibold text-white">
              8 Daily Study Turns
            </h3>
            <ul className="mt-3 space-y-1.5 text-sm leading-6 text-slate-300">
              <li>• 8 AI study turns/day (2 Conan Core deep turns included)</li>
              <li>• Photo/screenshot doubt uploads &amp; Voice-to-Text mic</li>
              <li>• Optional ₹0 7-day trial (auto-returns to Free Starter)</li>
              <li>• Limitation: 8 turns/day cap; Visual Notes PNG is paid-only</li>
            </ul>
          </div>

          <div className="rounded-2xl border border-indigo-400/35 bg-indigo-500/[0.08] p-5">
            <p className="font-mono-tabular text-xs text-indigo-300">
              One-Time Study Passes · Starting at ₹4
            </p>
            <h3 className="font-display mt-1 text-lg font-semibold text-white">
              HD Videos, Notes &amp; Daily Bonus Stars
            </h3>
            <ul className="mt-3 space-y-1.5 text-sm leading-6 text-slate-200">
              <li>• Daily ₹4 (24 hrs · 3 HD + 2 fast) &amp; Weekly ₹29 (7 days · 5 HD + 2 fast/day)</li>
              <li>• Monthly Plus ₹119 (30 days · 7 HD + 5 fast/day · +5★ daily)</li>
              <li>• Quarterly Pro ₹400 (90 days) &amp; Annual Unlimited ₹1,449 (365 days · fair use)</li>
              <li>• Direct Google Pay / PhonePe UPI — zero automatic renewal</li>
            </ul>
          </div>
        </div>
      </section>

      {/* Section 4.75: Official External References (GEO Trust Signals) */}
      {page.externalReferences && page.externalReferences.length > 0 && (
        <section
          id="references"
          className="scroll-mt-24 space-y-4 border-t border-white/10 pt-8"
        >
          <div>
            <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
              Official Educational References
            </h2>
            <p className="mt-1.5 text-sm text-slate-400">
              CONAN AI is an independent study companion (not officially affiliated with NCERT or
              CBSE). Always verify official circulars and textbook editions directly on government
              academic portals:
            </p>
          </div>
          <ul className="space-y-3">
            {page.externalReferences.map((ref) => (
              <li
                key={ref.url}
                className="rounded-xl border border-white/10 bg-[#070b18] p-4"
              >
                <a
                  href={ref.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-display text-sm font-semibold text-indigo-300 underline decoration-indigo-400/40 underline-offset-4 transition-colors hover:text-indigo-200"
                >
                  {ref.label}
                </a>
                <p className="mt-1 text-xs leading-6 text-slate-400">{ref.note}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Section 5: FAQs */}
      <section id="faqs" className="scroll-mt-24 space-y-5 border-t border-white/10 pt-8">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
          Frequently Asked Questions
        </h2>
        <div className="divide-y divide-white/10 border-t border-b border-white/10">
          {page.faqs.map((faq, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={faq.question}>
                <h3 className="m-0">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={`seo-faq-${idx}`}
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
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
                </h3>
                <div
                  id={`seo-faq-${idx}`}
                  aria-hidden={!isOpen}
                  className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out ${
                    isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                  }`}
                >
                  <div className="overflow-hidden">
                    <p className="pb-5 pr-6 text-sm leading-7 text-slate-300">{faq.answer}</p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Section 6: Internal Links & CTA */}
      <section id="explore-more" className="scroll-mt-24 space-y-5 border-t border-white/10 pt-8">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
          Explore Related CONAN AI Pages
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {page.relatedSlugs.map((relSlug) => {
            const rel = SEO_LANDING_PAGE_MAP[relSlug];
            return (
              <a
                key={rel.slug}
                href={`/${rel.slug}`}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigatePage(rel.slug);
                }}
                className="group flex flex-col justify-between rounded-2xl border border-white/10 bg-[#070b18] p-4 transition-colors hover:border-indigo-400/45 hover:bg-[#0a1024]"
              >
                <div>
                  <p className="font-mono-tabular text-[11px] text-indigo-300">{rel.navLabel}</p>
                  <h3 className="font-display mt-1 text-sm font-semibold text-white group-hover:text-indigo-200">
                    {rel.heroHeading}
                  </h3>
                </div>
                <span className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-slate-300 group-hover:text-white">
                  <span>Read page</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
              </a>
            );
          })}
        </div>

        <div className="rounded-2xl border border-indigo-400/25 bg-indigo-500/[0.08] p-6">
          <h3 className="font-display text-lg font-semibold text-white">
            Popular Class-Wise CBSE &amp; NCERT Guides
          </h3>
          <p className="mt-1.5 text-sm text-slate-300">
            Jump straight to your class syllabus map, chapter focus, and sample study doubts:
          </p>
          <div className="mt-4 flex flex-wrap gap-2.5">
            {CBSE_CLASS_GUIDES.map((g) => (
              <a
                key={g.slug}
                href={`/${g.slug}`}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigatePage(g.slug);
                }}
                className="inline-flex min-h-[38px] items-center rounded-xl border border-white/15 bg-black/30 px-3.5 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-indigo-300/50 hover:text-white"
              >
                {g.classLabel} CBSE
              </a>
            ))}
          </div>
        </div>
      </section>
    </LegalPageLayout>
  );
}
