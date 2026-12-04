import { useState } from 'react';
import { ArrowRight, ChevronDown } from 'lucide-react';
import {
  CBSE_CLASS_GUIDES,
  CBSE_CLASS_GUIDE_MAP,
  type CbseClassSlug,
} from '../../data/cbseGuides';
import type { PublicPageView } from '../../lib/seo';
import { SITE_LEGAL_CONFIG } from '../../lib/siteConfig';
import { LegalPageLayout } from '../LegalPageLayout';

interface ClassGuidePageProps {
  classSlug: CbseClassSlug;
  isSignedIn: boolean;
  onNavigatePage: (view: PublicPageView) => void;
  onNavigateHomeSection: (sectionId: string) => void;
  onOpenWorkspace: () => void;
}

const TOC = [
  { id: 'overview', label: 'Overview' },
  { id: 'syllabus', label: 'NCERT Subject & Chapter Map' },
  { id: 'exam-strategy', label: 'Exam & Revision Strategy' },
  { id: 'sample-doubts', label: 'Sample Doubts to Try' },
  { id: 'faqs', label: 'Class FAQs' },
  { id: 'other-classes', label: 'Other CBSE Classes' },
];

export function ClassGuidePage({
  classSlug,
  isSignedIn,
  onNavigatePage,
  onNavigateHomeSection,
  onOpenWorkspace,
}: ClassGuidePageProps) {
  const guide = CBSE_CLASS_GUIDE_MAP[classSlug];
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  return (
    <LegalPageLayout
      currentView={classSlug}
      title={guide.heroHeading}
      subtitle={guide.heroSubtitle}
      metaItems={[
        `${guide.classLabel} · CBSE & NCERT`,
        guide.shortTag,
        `Updated: ${SITE_LEGAL_CONFIG.lastUpdated}`,
      ]}
      toc={TOC}
      parentBreadcrumb={{ label: 'CBSE & NCERT AI Tutor', view: 'cbse-ai-tutor' }}
      isSignedIn={isSignedIn}
      onNavigatePage={onNavigatePage}
      onNavigateHomeSection={onNavigateHomeSection}
      onOpenWorkspace={onOpenWorkspace}
    >
      {/* Overview */}
      <section id="overview" className="scroll-mt-24 space-y-4">
        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400">
          <a
            href="/cbse-ai-tutor"
            onClick={(e) => {
              e.preventDefault();
              onNavigatePage('cbse-ai-tutor');
            }}
            className="text-indigo-300 underline underline-offset-4 hover:text-indigo-200"
          >
            All CBSE &amp; NCERT Guides (Classes 6–12)
          </a>
          <span aria-hidden="true">·</span>
          <span>Compatible with ICSE &amp; State Boards</span>
        </div>

        <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
          Studying {guide.classLabel} with Clarity
        </h2>
        {guide.overviewParagraphs.map((para) => (
          <p key={para}>{para}</p>
        ))}

        <div className="pt-2">
          <button
            type="button"
            onClick={onOpenWorkspace}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-[#05060b] transition-colors hover:bg-indigo-100"
          >
            <span>Ask a {guide.classLabel} Doubt on CONAN AI</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </section>

      {/* NCERT Chapter Map */}
      <section id="syllabus" className="scroll-mt-24 space-y-5 border-t border-white/10 pt-8">
        <div>
          <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
            {guide.classLabel} NCERT Subject &amp; Chapter Map
          </h2>
          <p className="mt-2 text-sm leading-7 text-slate-400">
            Key chapter clusters covered across our study workspace for {guide.classLabel} students.
          </p>
        </div>

        <div className="space-y-4">
          {guide.subjects.map((sub) => (
            <div
              key={sub.subject}
              className="rounded-2xl border border-white/10 bg-[#070b18] p-5"
            >
              <h3 className="font-display text-lg font-semibold text-white">{sub.subject}</h3>
              <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-slate-300">
                {sub.chapters.map((chapter) => (
                  <li key={chapter}>{chapter}</li>
                ))}
              </ul>
              <p className="mt-3 border-t border-white/8 pt-3 text-xs leading-6 text-slate-400">
                <strong className="font-medium text-slate-200">Focus area:</strong>{' '}
                {sub.studyFocus}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Exam & Revision Strategy */}
      <section id="exam-strategy" className="scroll-mt-24 space-y-4 border-t border-white/10 pt-8">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
          {guide.classLabel} Exam &amp; Revision Strategy
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {guide.examStrategy.map((tip, index) => (
            <div
              key={tip.title}
              className="rounded-xl border border-white/10 bg-[#070b18] p-4"
            >
              <p className="font-mono-tabular text-xs text-indigo-300">0{index + 1}</p>
              <h3 className="font-display mt-1.5 text-base font-semibold text-white">
                {tip.title}
              </h3>
              <p className="mt-1.5 text-sm leading-6 text-slate-400">{tip.detail}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Sample Questions */}
      <section id="sample-doubts" className="scroll-mt-24 space-y-4 border-t border-white/10 pt-8">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
          Sample {guide.classLabel} Doubts You Can Ask
        </h2>
        <p className="text-sm text-slate-400">
          Open the study workspace and try questions like these in English, Hindi, or Hinglish:
        </p>
        <ul className="space-y-2.5">
          {guide.samplePrompts.map((prompt) => (
            <li
              key={prompt}
              className="rounded-xl border border-white/10 bg-white/[0.02] px-4 py-3 text-sm text-slate-200"
            >
              “{prompt}”
            </li>
          ))}
        </ul>
      </section>

      {/* Class FAQs */}
      <section id="faqs" className="scroll-mt-24 space-y-4 border-t border-white/10 pt-8">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
          {guide.classLabel} CBSE Frequently Asked Questions
        </h2>
        <div className="divide-y divide-white/10 border-t border-b border-white/10">
          {guide.faqs.map((faq, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={faq.question}>
                <h3 className="m-0">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={`class-faq-${idx}`}
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="flex min-h-[54px] w-full items-center justify-between gap-4 py-4 text-left text-sm font-medium text-white hover:text-indigo-200 sm:text-base"
                  >
                    <span>{faq.question}</span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${
                        isOpen ? 'rotate-180 text-indigo-300' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                </h3>
                <div
                  id={`class-faq-${idx}`}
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

      {/* Internal Links to Sibling Classes */}
      <section id="other-classes" className="scroll-mt-24 space-y-4 border-t border-white/10 pt-8">
        <h2 className="font-display text-xl font-semibold tracking-tight text-white">
          Explore Other CBSE &amp; NCERT Class Guides
        </h2>
        <div className="flex flex-wrap gap-2.5">
          {CBSE_CLASS_GUIDES.map((item) => {
            const isCurrent = item.slug === classSlug;
            return (
              <a
                key={item.slug}
                href={`/${item.slug}`}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigatePage(item.slug);
                }}
                aria-current={isCurrent ? 'page' : undefined}
                className={`rounded-xl border px-4 py-2 text-xs font-medium transition-colors ${
                  isCurrent
                    ? 'border-indigo-400/60 bg-indigo-500/15 text-white'
                    : 'border-white/12 bg-[#070b18] text-slate-300 hover:border-white/30 hover:text-white'
                }`}
              >
                {item.classLabel} CBSE
              </a>
            );
          })}
        </div>

        <div className="pt-4">
          <h3 className="font-display text-base font-semibold text-white">
            Recommended CONAN AI Study Tools for {guide.classLabel}
          </h3>
          <div className="mt-3 flex flex-wrap gap-2.5">
            {(
              [
                ...(guide.classNumber === 10
                  ? [{ view: 'cbse-class-10-ai' as PublicPageView, label: 'CBSE Class 10 AI Tutor' }]
                  : []),
                { view: 'ncert-study-assistant' as PublicPageView, label: 'NCERT Study Assistant' },
                { view: 'board-exam-preparation' as PublicPageView, label: 'Board Exam Preparation' },
                { view: 'ai-homework-helper' as PublicPageView, label: 'AI Homework Helper' },
                { view: 'ai-pdf-solver' as PublicPageView, label: 'AI PDF & Notes Solver' },
                { view: 'cbse-answer-evaluator' as PublicPageView, label: 'CBSE Answer Evaluator' },
                { view: 'ai-study-assistant' as PublicPageView, label: 'AI Study Assistant' },
                { view: 'free-ai-chatbot' as PublicPageView, label: 'Free AI Chatbot (₹0 Starter)' },
              ] as const
            ).map((tool) => (
              <a
                key={tool.view}
                href={`/${tool.view}`}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigatePage(tool.view);
                }}
                className="rounded-xl border border-indigo-400/25 bg-indigo-500/[0.08] px-3.5 py-2 text-xs font-medium text-indigo-200 transition-colors hover:border-indigo-300/55 hover:bg-indigo-500/15 hover:text-white"
              >
                {tool.label}
              </a>
            ))}
          </div>
        </div>
      </section>
    </LegalPageLayout>
  );
}
