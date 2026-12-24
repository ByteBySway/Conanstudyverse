import { useState } from 'react';
import { ArrowRight, ChevronDown } from 'lucide-react';
import { FAQ_PAGE_ITEMS, type PublicPageView } from '../../lib/seo';
import { SITE_LEGAL_CONFIG } from '../../lib/siteConfig';
import { LegalPageLayout } from '../LegalPageLayout';

interface FaqPageProps {
  isSignedIn: boolean;
  onNavigatePage: (view: PublicPageView) => void;
  onNavigateHomeSection: (sectionId: string) => void;
  onOpenWorkspace: () => void;
}

const TOC = [
  { id: 'overview', label: 'Quick Brand Facts' },
  { id: 'all-questions', label: 'All Questions & Answers' },
  { id: 'explore', label: 'Explore CONAN AI' },
];

export function FaqPage(props: FaqPageProps) {
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  return (
    <LegalPageLayout
      currentView="faq"
      title="CONAN AI Frequently Asked Questions"
      subtitle="Clear, factual answers about what CONAN AI is, how free access and UPI plans work, Hinglish support, Tutor Display Mode, developer tools, and India DPDP Act 2023 privacy."
      metaItems={[
        SITE_LEGAL_CONFIG.brandName,
        `${FAQ_PAGE_ITEMS.length} Verified Answers`,
        `Updated: ${SITE_LEGAL_CONFIG.lastUpdated}`,
      ]}
      toc={TOC}
      {...props}
    >
      {/* Section 1: Quick Brand Entity Summary */}
      <section id="overview" className="scroll-mt-24 space-y-4">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
          About CONAN AI at a Glance
        </h2>
        <p>
          <strong className="text-white">CONAN AI</strong> (operated by{' '}
          {SITE_LEGAL_CONFIG.legalEntityName} at{' '}
          <span className="text-indigo-200">{SITE_LEGAL_CONFIG.origin}</span>) is an Indian-first,
          globally accessible AI assistant built for students, developers, creators, and everyday
          users. You can ask questions in English, Hindi, or Hinglish, solve textbook and coding
          doubts, upload photos or PDFs in Tutor Display Mode for visual mind-map and voice
          explanations, or try chat immediately with zero credit card required.
        </p>
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            onClick={props.onOpenWorkspace}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-[#05060b] transition-colors hover:bg-indigo-100"
          >
            <span>Open CONAN AI</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
          <a
            href="/learn"
            onClick={(e) => {
              e.preventDefault();
              window.history.pushState(null, '', '/learn');
              window.dispatchEvent(new PopStateEvent('popstate'));
              window.scrollTo({ top: 0, behavior: 'auto' });
            }}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/15 bg-white/[0.03] px-4 py-2.5 text-sm font-medium text-slate-200 transition-colors hover:border-white/30 hover:text-white"
          >
            <span>Try Tutor Display Mode</span>
          </a>
        </div>
      </section>

      {/* Section 2: Full Verified FAQ List (1:1 synchronized with FAQPage JSON-LD) */}
      <section id="all-questions" className="scroll-mt-24 space-y-5 border-t border-white/10 pt-8">
        <div>
          <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
            Frequently Asked Questions
          </h2>
          <p className="mt-1.5 text-sm text-slate-400">
            Every answer below reflects real, currently available features, quotas, and privacy
            standards on CONAN AI.
          </p>
        </div>

        <div className="divide-y divide-white/10 border-t border-b border-white/10">
          {FAQ_PAGE_ITEMS.map((faq, idx) => {
            const isOpen = openIdx === idx;
            const panelId = `faq-page-panel-${idx}`;
            return (
              <div key={faq.question}>
                <h3 className="m-0">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => setOpenIdx(isOpen ? null : idx)}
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
                  id={panelId}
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

      {/* Section 3: Helpful Internal Links */}
      <section id="explore" className="scroll-mt-24 space-y-5 border-t border-white/10 pt-8">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
          Explore CONAN AI Features &amp; Policies
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {(
            [
              {
                view: 'free-ai-chatbot' as PublicPageView,
                title: 'Free AI Chatbot',
                desc: 'See what is included in the ₹0 Free Starter plan and Guest trial.',
              },
              {
                view: 'ai-study-assistant' as PublicPageView,
                title: 'AI Study Assistant',
                desc: 'Step-by-step NCERT, CBSE, ICSE, Maths, and Science explanations.',
              },
              {
                view: 'ai-for-developers' as PublicPageView,
                title: 'AI for Developers',
                desc: 'Debug Python, JavaScript, TypeScript, SQL, and algorithms clearly.',
              },
              {
                view: 'dpdp-compliance' as PublicPageView,
                title: 'DPDP Act 2023 & Privacy',
                desc: 'Review data protection, Section 9 safeguards, and deletion rights.',
              },
            ] as const
          ).map((item) => (
            <a
              key={item.view}
              href={`/${item.view}`}
              onClick={(e) => {
                e.preventDefault();
                props.onNavigatePage(item.view);
              }}
              className="group rounded-2xl border border-white/10 bg-[#070b18] p-5 transition-colors hover:border-indigo-400/45 hover:bg-[#0a1024]"
            >
              <h3 className="font-display text-base font-semibold text-white group-hover:text-indigo-200">
                {item.title}
              </h3>
              <p className="mt-1.5 text-sm leading-6 text-slate-400">{item.desc}</p>
            </a>
          ))}
        </div>
        <p className="text-sm text-slate-400">
          Still have a question? Reach our support desk directly at{' '}
          <a
            href={`mailto:${SITE_LEGAL_CONFIG.supportEmail}`}
            className="text-indigo-300 underline underline-offset-4 hover:text-indigo-200"
          >
            {SITE_LEGAL_CONFIG.supportEmail}
          </a>{' '}
          or visit the{' '}
          <a
            href="/contact"
            onClick={(e) => {
              e.preventDefault();
              props.onNavigatePage('contact');
            }}
            className="text-indigo-300 underline underline-offset-4 hover:text-indigo-200"
          >
            Contact page
          </a>
          .
        </p>
      </section>
    </LegalPageLayout>
  );
}
