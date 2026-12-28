import { motion } from 'motion/react';
import { ArrowUp } from 'lucide-react';
import { isNativeAndroidApp } from '../lib/platform';
import type { PublicPageView } from '../lib/seo';
import { SITE_LEGAL_CONFIG } from '../lib/siteConfig';
import { ConanLogoMark } from './ConanLogoMark';

interface ConanSiteFooterProps {
  onNavigatePage: (view: PublicPageView) => void;
  onNavigateHomeSection?: (sectionId: string) => void;
  onOpenWorkspace?: () => void;
}

export function ConanSiteFooter({
  onNavigatePage,
}: ConanSiteFooterProps) {
  const isNativeAndroid = isNativeAndroidApp();
  const linkClass =
    'text-sm text-slate-400 transition-colors hover:text-white';

  return (
    <footer className="border-t border-white/10 bg-[#010205] text-slate-400">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-2 lg:grid-cols-12">
          {/* Brand Column */}
          <div className="lg:col-span-3">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                onNavigatePage('home');
              }}
              className="group inline-flex items-center gap-2.5 font-display text-base font-semibold tracking-[0.2em] text-white"
            >
              <ConanLogoMark className="h-8 w-8 transition-transform duration-150 group-hover:scale-105" />
              <span>CONAN AI</span>
            </a>
            <p className="mt-3 max-w-sm text-sm leading-6 text-slate-400">
              An Indian educational AI assistant and study companion built by{' '}
              {SITE_LEGAL_CONFIG.legalEntityName} for students (Classes 6–12), educators, and
              competitive exam aspirants.
            </p>
            <p className="mt-4 text-xs text-slate-400">
              Support &amp; Grievance Desk:{' '}
              <a
                href={`mailto:${SITE_LEGAL_CONFIG.supportEmail}`}
                className="text-slate-200 underline underline-offset-4 hover:text-white"
              >
                {SITE_LEGAL_CONFIG.supportEmail}
              </a>
            </p>
          </div>

          {/* AI Study Tools Links */}
          <div className="lg:col-span-3">
            <h3 className="text-xs font-semibold tracking-wider text-slate-200 uppercase">
              AI Study Tools
            </h3>
            <ul className="mt-4 space-y-2.5">
              {(
                [
                  { view: 'ai-study-assistant' as PublicPageView, label: 'AI Study Assistant' },
                  { view: 'ai-homework-helper' as PublicPageView, label: 'AI Homework Helper' },
                  { view: 'ai-tutor-for-students' as PublicPageView, label: 'AI Tutor for Students' },
                  { view: 'physics-homework-help' as PublicPageView, label: 'Physics Homework Help' },
                  { view: 'ai-pdf-question-solver' as PublicPageView, label: 'AI PDF Question Solver' },
                  { view: 'ai-pdf-solver' as PublicPageView, label: 'AI PDF & Notes Solver' },
                  { view: 'ai-quiz-generator' as PublicPageView, label: 'AI Quiz Generator (NCERT)' },
                  { view: 'free-ai-chatbot' as PublicPageView, label: 'Free AI Chatbot' },
                  { view: 'best-ai-for-education' as PublicPageView, label: 'AI for Education' },
                  { view: 'cbse-answer-evaluator' as PublicPageView, label: 'CBSE Answer Evaluator' },
                  { view: 'ai-chat' as PublicPageView, label: 'AI Chat Online' },
                  { view: 'ai-for-students' as PublicPageView, label: 'AI for Students' },
                  { view: 'ai-for-developers' as PublicPageView, label: 'AI for Developers' },
                ] as const
              ).map((item) => (
                <li key={item.view}>
                  <a
                    href={`/${item.view}`}
                    onClick={(e) => {
                      e.preventDefault();
                      onNavigatePage(item.view);
                    }}
                    className={linkClass}
                  >
                    {item.label}
                  </a>
                </li>
              ))}
              {!isNativeAndroid && (
                <li>
                  <a
                    href="/download"
                    onClick={(e) => {
                      e.preventDefault();
                      onNavigatePage('download');
                    }}
                    className="text-sm font-medium text-emerald-300 transition-colors hover:text-white"
                  >
                    Download for Android
                  </a>
                </li>
              )}
              <li>
                <a
                  href="/motion"
                  onClick={(e) => {
                    e.preventDefault();
                    window.history.pushState(null, '', '/motion');
                    window.dispatchEvent(new PopStateEvent('popstate'));
                    window.scrollTo({ top: 0, behavior: 'auto' });
                  }}
                  className={linkClass}
                >
                  CONAN Motion (2D Animation)
                </a>
              </li>
            </ul>
          </div>

          {/* Class-Wise & Study Resources */}
          <div className="lg:col-span-2">
            <h3 className="text-xs font-semibold tracking-wider text-slate-200 uppercase">
              CBSE &amp; NCERT Guides
            </h3>
            <ul className="mt-4 space-y-2.5">
              {(
                [
                  {
                    view: 'class-10-cbse-study-resources' as PublicPageView,
                    label: 'Class 10 Study Resources',
                  },
                  { view: 'cbse-ai-tutor' as PublicPageView, label: 'CBSE Classes 6–12 Hub' },
                  { view: 'ncert-study-assistant' as PublicPageView, label: 'NCERT Study Assistant' },
                  { view: 'board-exam-preparation' as PublicPageView, label: 'Board Exam Preparation' },
                  { view: 'class-12-cbse' as PublicPageView, label: 'Class 12 CBSE Guide' },
                  { view: 'class-11-cbse' as PublicPageView, label: 'Class 11 CBSE Guide' },
                  { view: 'class-10-cbse' as PublicPageView, label: 'Class 10 CBSE Guide' },
                  { view: 'class-9-cbse' as PublicPageView, label: 'Class 9 CBSE Guide' },
                  { view: 'class-8-cbse' as PublicPageView, label: 'Class 8 CBSE Guide' },
                  { view: 'class-7-cbse' as PublicPageView, label: 'Class 7 CBSE Guide' },
                  { view: 'class-6-cbse' as PublicPageView, label: 'Class 6 CBSE Guide' },
                ] as const
              ).map((item) => (
                <li key={item.view}>
                  <a
                    href={`/${item.view}`}
                    onClick={(e) => {
                      e.preventDefault();
                      onNavigatePage(item.view);
                    }}
                    className={linkClass}
                  >
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {/* Company & Legal */}
          <div className="lg:col-span-2">
            <h3 className="text-xs font-semibold tracking-wider text-slate-200 uppercase">
              Legal &amp; Company
            </h3>
            <ul className="mt-4 space-y-2.5">
              <li>
                <a
                  href="/about"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigatePage('about');
                  }}
                  className={linkClass}
                >
                  About Us
                </a>
              </li>
              <li>
                <a
                  href="/faq"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigatePage('faq');
                  }}
                  className={linkClass}
                >
                  FAQ
                </a>
              </li>
              <li>
                <a
                  href="/contact"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigatePage('contact');
                  }}
                  className={linkClass}
                >
                  Contact Us
                </a>
              </li>
              <li>
                <a
                  href="/privacy-policy"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigatePage('privacy-policy');
                  }}
                  className={linkClass}
                >
                  Privacy Policy
                </a>
              </li>
              <li>
                <a
                  href="/dpdp-compliance"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigatePage('dpdp-compliance');
                  }}
                  className={linkClass}
                >
                  DPDP Act 2023
                </a>
              </li>
              <li>
                <a
                  href="/terms"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigatePage('terms');
                  }}
                  className={linkClass}
                >
                  Terms of Service
                </a>
              </li>
              <li>
                <a
                  href="/disclaimer"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigatePage('disclaimer');
                  }}
                  className={linkClass}
                >
                  Academic Disclaimer
                </a>
              </li>
            </ul>
          </div>

          {/* Student Safety Commitment */}
          <div className="lg:col-span-2">
            <h3 className="text-xs font-semibold tracking-wider text-slate-200 uppercase">
              Student Safety Standards
            </h3>
            <p className="mt-4 text-sm leading-6 text-slate-400">
              Operated under Indian privacy principles (Digital Personal Data Protection Act,
              2023) with child-safe, non-personalized advertising standards and transparent data
              deletion controls.
            </p>
            <a
              href="/dpdp-compliance"
              onClick={(e) => {
                e.preventDefault();
                onNavigatePage('dpdp-compliance');
              }}
              className="mt-3 inline-block text-xs font-medium text-indigo-300 underline underline-offset-4 hover:text-indigo-200"
            >
              Exercise Your Data Rights
            </a>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-3 border-t border-white/8 pt-6 text-xs text-slate-500 sm:flex-row sm:items-center">
          <p>
            © {new Date().getFullYear()} {SITE_LEGAL_CONFIG.legalEntityName}. All rights reserved.
          </p>
          <p>
            {SITE_LEGAL_CONFIG.domain} · {SITE_LEGAL_CONFIG.jurisdiction}
          </p>
        </div>
      </div>
    </footer>
  );
}

interface ConanVisionFooterProps {
  reducedMotion: boolean;
  onNavigatePage: (view: PublicPageView) => void;
  onNavigateHomeSection: (sectionId: string) => void;
  onOpenWorkspace: () => void;
}

export function ConanVisionFooter({
  reducedMotion,
  onNavigatePage,
  onNavigateHomeSection,
  onOpenWorkspace,
}: ConanVisionFooterProps) {
  return (
    <div id="vision" className="relative overflow-hidden border-t border-white/8 bg-[#010205]">
      <section aria-labelledby="vision-heading" className="relative py-24 sm:py-32">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_55%_50%_at_50%_45%,rgba(99,102,241,0.08),rgba(59,130,246,0.03)_42%,transparent_75%)]"
        />

        <div className="relative mx-auto max-w-5xl px-4 text-center sm:px-6 lg:px-8">
          <motion.div
            initial={reducedMotion ? false : { opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.05 }}
            transition={{ duration: 0.18, ease: [0.2, 0.8, 0.2, 1] }}
          >
            <h2
              id="vision-heading"
              className="font-display text-3xl font-semibold tracking-tight text-white [text-wrap:balance] sm:text-5xl"
            >
              Start learning with CONAN AI.
            </h2>

            <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-slate-300 sm:text-base">
              Ask your first question by text, voice, photo, or PDF — free to start.
            </p>

            <div className="mt-9 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={onOpenWorkspace}
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-white px-6 py-2.5 text-sm font-semibold text-[#05060b] transition-colors hover:bg-indigo-100 whitespace-nowrap"
              >
                Try CONAN AI Free
              </button>
              <a
                href="/class-10-cbse-study-resources"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigatePage('class-10-cbse-study-resources');
                }}
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-white/15 bg-white/[0.04] px-5 py-2.5 text-sm font-medium text-slate-200 transition-colors hover:border-white/30 hover:text-white whitespace-nowrap"
              >
                Explore Study Resources
              </a>
              <button
                type="button"
                onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-5 py-2.5 text-sm font-medium text-slate-200 transition-colors hover:border-white/30 hover:text-white whitespace-nowrap"
              >
                <ArrowUp className="h-4 w-4" aria-hidden="true" />
                <span>Back to Top</span>
              </button>
            </div>
          </motion.div>
        </div>
      </section>

      <ConanSiteFooter
        onNavigatePage={onNavigatePage}
        onNavigateHomeSection={onNavigateHomeSection}
        onOpenWorkspace={onOpenWorkspace}
      />
    </div>
  );
}
