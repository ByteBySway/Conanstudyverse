import { motion } from 'motion/react';
import { ArrowUp } from 'lucide-react';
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
  const linkClass =
    'text-sm text-slate-400 transition-colors hover:text-white';

  return (
    <footer className="border-t border-white/10 bg-[#010205] text-slate-400">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-2 lg:grid-cols-12">
          {/* Brand Column */}
          <div className="lg:col-span-4">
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
              An Indian-first AI assistant and study companion built by{' '}
              {SITE_LEGAL_CONFIG.legalEntityName} for students, developers, creators, and everyday
              learners.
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
              AI Tools &amp; Guides
            </h3>
            <ul className="mt-4 space-y-2.5">
              <li>
                <a
                  href="/best-ai-for-education"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigatePage('best-ai-for-education');
                  }}
                  className={linkClass}
                >
                  Best AI for Education
                </a>
              </li>
              <li>
                <a
                  href="/ai-quiz-generator"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigatePage('ai-quiz-generator');
                  }}
                  className={linkClass}
                >
                  AI Quiz Generator (NCERT)
                </a>
              </li>
              <li>
                <a
                  href="/ai-tutor-online"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigatePage('ai-tutor-online');
                  }}
                  className={linkClass}
                >
                  Free AI Tutor Online
                </a>
              </li>
              <li>
                <a href="/learn" className={linkClass}>
                  Tutor Display Mode
                </a>
              </li>
              <li>
                <a
                  href="/ai-chat"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigatePage('ai-chat');
                  }}
                  className={linkClass}
                >
                  AI Chat Online
                </a>
              </li>
              <li>
                <a
                  href="/ai-for-students"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigatePage('ai-for-students');
                  }}
                  className={linkClass}
                >
                  AI for Students
                </a>
              </li>
              <li>
                <a
                  href="/ai-for-developers"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigatePage('ai-for-developers');
                  }}
                  className={linkClass}
                >
                  AI for Developers
                </a>
              </li>
              <li>
                <a
                  href="/ai-study-assistant"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigatePage('ai-study-assistant');
                  }}
                  className={linkClass}
                >
                  AI Study Assistant
                </a>
              </li>
              <li>
                <a
                  href="/free-ai-chatbot"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigatePage('free-ai-chatbot');
                  }}
                  className={linkClass}
                >
                  Free AI Chatbot
                </a>
              </li>
              <li>
                <a
                  href="/ai-homework-helper"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigatePage('ai-homework-helper');
                  }}
                  className={linkClass}
                >
                  AI Homework Helper
                </a>
              </li>
              <li>
                <a
                  href="/cbse-class-10-ai"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigatePage('cbse-class-10-ai');
                  }}
                  className={linkClass}
                >
                  CBSE Class 10 AI Tutor
                </a>
              </li>
              <li>
                <a
                  href="/ai-pdf-solver"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigatePage('ai-pdf-solver');
                  }}
                  className={linkClass}
                >
                  AI PDF &amp; Notes Solver
                </a>
              </li>
              <li>
                <a
                  href="/cbse-answer-evaluator"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigatePage('cbse-answer-evaluator');
                  }}
                  className={linkClass}
                >
                  CBSE Answer Evaluator
                </a>
              </li>
              <li>
                <a
                  href="/ncert-study-assistant"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigatePage('ncert-study-assistant');
                  }}
                  className={linkClass}
                >
                  NCERT Study Assistant
                </a>
              </li>
              <li>
                <a
                  href="/board-exam-preparation"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigatePage('board-exam-preparation');
                  }}
                  className={linkClass}
                >
                  Board Exam Preparation
                </a>
              </li>
              <li>
                <a
                  href="/cbse-ai-tutor"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigatePage('cbse-ai-tutor');
                  }}
                  className={linkClass}
                >
                  CBSE &amp; NCERT AI Tutor
                </a>
              </li>
              <li>
                <a
                  href="/class-9-cbse"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigatePage('class-9-cbse');
                  }}
                  className={linkClass}
                >
                  Class 9 CBSE Guide
                </a>
              </li>
              <li>
                <a
                  href="/class-10-cbse"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigatePage('class-10-cbse');
                  }}
                  className={linkClass}
                >
                  Class 10 CBSE Guide
                </a>
              </li>
              <li>
                <a
                  href="/class-12-cbse"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigatePage('class-12-cbse');
                  }}
                  className={linkClass}
                >
                  Class 12 CBSE Guide
                </a>
              </li>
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
          <div className="lg:col-span-3">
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
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.26, ease: [0.2, 0.8, 0.2, 1] }}
          >
            <h2
              id="vision-heading"
              className="font-display text-3xl font-semibold tracking-tight text-white [text-wrap:balance] sm:text-5xl"
            >
              Start learning with CONAN AI.
            </h2>

            <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-slate-300 sm:text-base">
              Ask your first question by text, voice, or photo.
            </p>

            <div className="mt-9 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={onOpenWorkspace}
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-white px-6 py-2.5 text-sm font-semibold text-[#05060b] transition-colors hover:bg-indigo-100 whitespace-nowrap"
              >
                Open CONAN AI
              </button>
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
