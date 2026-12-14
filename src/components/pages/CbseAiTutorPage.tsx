import { useState } from 'react';
import { ArrowRight, ChevronDown } from 'lucide-react';
import { CBSE_AI_TUTOR_FAQS, CBSE_CLASS_GUIDES } from '../../data/cbseGuides';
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
  { id: 'overview', label: 'Why CBSE Students Use CONAN AI' },
  { id: 'class-guides', label: 'Class 6–12 CBSE & NCERT Guides' },
  { id: 'specialized-tools', label: 'Specialized CBSE AI Tools' },
  { id: 'subjects-covered', label: 'Subjects & Board Alignment' },
  { id: 'hinglish-support', label: 'English, Hindi & Hinglish' },
  { id: 'faqs', label: 'CBSE AI Tutor FAQs' },
];

export function CbseAiTutorPage(props: PageCommonProps) {
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  return (
    <LegalPageLayout
      currentView="cbse-ai-tutor"
      title="CBSE & NCERT AI Study Tutor (Classes 6–12)"
      subtitle="Free, syllabus-aligned AI study guidance for CBSE, ICSE, and Indian State Board students. Master Maths, Physics, Chemistry, Biology, Social Science, English, and Coding step by step."
      metaItems={[
        'Classes 6–12 (CBSE · ICSE · NCERT)',
        'English, Hindi & Hinglish',
        `Updated: ${SITE_LEGAL_CONFIG.lastUpdated}`,
      ]}
      toc={TOC}
      {...props}
    >
      <section id="overview" className="scroll-mt-24 space-y-4">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
          Built Specifically for Indian School &amp; Board Curricula
        </h2>
        <p>
          Generic chatbots often give university-level formulas to a Class 8 learner or skip the
          intermediate steps required in a CBSE Class 10 or Class 12 board exam.{' '}
          <strong className="text-white">CONAN AI</strong> is built from the ground up for Indian
          school syllabi so every explanation matches your selected class, NCERT terminology, and
          marking-scheme presentation.
        </p>
        <p>
          Whether you need a quick concept check before tomorrow’s unit test, step-by-step
          numericals in Physics and Mathematics, balanced Chemistry equations, or structured 3-mark
          and 5-mark Social Science answers, your study workspace stays organized and private.
        </p>
        <div className="pt-2">
          <button
            type="button"
            onClick={props.onOpenWorkspace}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-[#05060b] transition-colors hover:bg-indigo-100"
          >
            <span>Open Free CBSE AI Workspace</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </section>

      <section id="class-guides" className="scroll-mt-24 space-y-5 border-t border-white/10 pt-8">
        <div>
          <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
            Explore Class-Wise CBSE &amp; NCERT Study Guides
          </h2>
          <p className="mt-2 text-sm leading-7 text-slate-400">
            Select your class to view chapter maps, board exam strategies, and sample doubts tailored
            to your NCERT textbooks.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {CBSE_CLASS_GUIDES.map((guide) => (
            <a
              key={guide.slug}
              href={`/${guide.slug}`}
              onClick={(e) => {
                e.preventDefault();
                props.onNavigatePage(guide.slug);
              }}
              className="group flex flex-col justify-between rounded-2xl border border-white/10 bg-[#070b18] p-5 transition-colors hover:border-indigo-400/45 hover:bg-[#0a1024]"
            >
              <div>
                <p className="font-mono-tabular text-xs text-indigo-300">{guide.shortTag}</p>
                <h3 className="font-display mt-1.5 text-lg font-semibold text-white group-hover:text-indigo-200">
                  {guide.classLabel} CBSE &amp; NCERT Guide
                </h3>
                <p className="mt-2 text-sm leading-6 text-slate-400">{guide.heroSubtitle}</p>
              </div>
              <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-indigo-300 group-hover:text-indigo-200">
                <span>View {guide.classLabel} chapters &amp; tips</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </span>
            </a>
          ))}
        </div>
      </section>

      <section id="specialized-tools" className="scroll-mt-24 space-y-5 border-t border-white/10 pt-8">
        <div>
          <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
            Specialized CBSE &amp; NCERT AI Study Tools
          </h2>
          <p className="mt-2 text-sm leading-7 text-slate-400">
            Jump straight into focused workflows for Class 10 boards, step-by-step homework solving,
            PDF page analysis, and subjective answer checking.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          {(
            [
              {
                view: 'class-10-cbse-study-resources' as PublicPageView,
                title: 'Class 10 CBSE Study Resources',
                desc: 'Rationalised 2025–26 NCERT syllabus map, revision notes workflow & CBSE MCQs.',
              },
              {
                view: 'physics-homework-help' as PublicPageView,
                title: 'Physics Homework Help',
                desc: 'Step-by-step Physics numericals, SI unit checks, circuits & optics sign conventions.',
              },
              {
                view: 'ai-tutor-for-students' as PublicPageView,
                title: 'AI Tutor for Students (Classes 6–12)',
                desc: 'Interactive step-by-step tutoring in English, Hindi & Hinglish with NCERT quizzes.',
              },
              {
                view: 'ai-pdf-question-solver' as PublicPageView,
                title: 'AI PDF Question Solver',
                desc: 'Upload NCERT PDFs or worksheets in Tutor Display Mode & highlight any question.',
              },
              {
                view: 'cbse-class-10-ai' as PublicPageView,
                title: 'CBSE Class 10 AI Tutor',
                desc: 'Board exam Maths, Science numericals, Optics sign convention & 1M–5M answers.',
              },
              {
                view: 'ncert-study-assistant' as PublicPageView,
                title: 'NCERT Study Assistant',
                desc: 'Chapter-by-chapter NCERT explanations, back exercises & Exemplar clarity (Classes 6–12).',
              },
              {
                view: 'board-exam-preparation' as PublicPageView,
                title: 'Board Exam Preparation',
                desc: 'Revision timetables, active recall drills, marking-scheme strategy & student productivity.',
              },
              {
                view: 'cbse-answer-evaluator' as PublicPageView,
                title: 'CBSE Answer Evaluator',
                desc: 'Check written or handwritten 2-, 3-, 4- & 5-mark answers for missing NCERT keywords.',
              },
              {
                view: 'ai-homework-helper' as PublicPageView,
                title: 'AI Homework Helper',
                desc: 'Step-by-step LaTeX derivations, equation balancing & formula verification.',
              },
              {
                view: 'ai-study-assistant' as PublicPageView,
                title: 'AI Study Assistant',
                desc: 'Structured 6-step Teaching Engine, Voice-to-Text doubts & revision sheets.',
              },
            ] as const
          ).map((tool) => (
            <a
              key={tool.view}
              href={`/${tool.view}`}
              onClick={(e) => {
                e.preventDefault();
                props.onNavigatePage(tool.view);
              }}
              className="group rounded-2xl border border-white/10 bg-[#070b18] p-4 transition-colors hover:border-indigo-400/45 hover:bg-[#0a1024]"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-base font-semibold text-white group-hover:text-indigo-200">
                  {tool.title}
                </h3>
                <ArrowRight
                  className="h-4 w-4 shrink-0 text-indigo-300 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </div>
              <p className="mt-1.5 text-xs leading-6 text-slate-400">{tool.desc}</p>
            </a>
          ))}
        </div>
      </section>

      <section id="subjects-covered" className="scroll-mt-24 space-y-4 border-t border-white/10 pt-8">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
          Complete Subject Coverage Across CBSE, ICSE &amp; State Boards
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-white/10 bg-[#070b18] p-4">
            <h3 className="font-display text-base font-semibold text-white">
              Mathematics &amp; Quantitative Reasoning
            </h3>
            <p className="mt-1.5 text-sm leading-6 text-slate-400">
              Arithmetic, Integers, Fractions, Algebra, Polynomials, Geometry Proofs, Trigonometry,
              Matrices, Calculus (Differentiation &amp; Integration), Vectors, 3D Geometry, and
              Probability.
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#070b18] p-4">
            <h3 className="font-display text-base font-semibold text-white">
              Science (Physics, Chemistry &amp; Biology)
            </h3>
            <p className="mt-1.5 text-sm leading-6 text-slate-400">
              Kinematics, Laws of Motion, Light, Electricity, Electrostatics, Optics, Balanced
              Equations, Organic Named Reactions, Electrochemistry, Cell Biology, Genetics, and
              Human Physiology.
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#070b18] p-4">
            <h3 className="font-display text-base font-semibold text-white">
              Social Science &amp; Commerce
            </h3>
            <p className="mt-1.5 text-sm leading-6 text-slate-400">
              Indian &amp; World History timelines, Geography maps &amp; climate concepts, Civics
              Constitutional framework, Microeconomics, Macroeconomics, and Accountancy basics.
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#070b18] p-4">
            <h3 className="font-display text-base font-semibold text-white">
              English &amp; Computer Science
            </h3>
            <p className="mt-1.5 text-sm leading-6 text-slate-400">
              Grammar mechanics, formal letters, analytical paragraphs, NCERT literature analysis,
              Python programming, Data Structures, Networking, and MySQL queries.
            </p>
          </div>
        </div>
      </section>

      <section id="hinglish-support" className="scroll-mt-24 space-y-4 border-t border-white/10 pt-8">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
          Learn Comfortably in English, Hindi, or Hinglish
        </h2>
        <p>
          Students across India naturally switch between English scientific terms and Hindi
          reasoning while studying. Ask doubts exactly the way you speak—such as{' '}
          <em className="text-slate-200">
            “Class 10 Trigonometry identities kaise prove karte hain easy trick se?”
          </em>{' '}
          or{' '}
          <em className="text-slate-200">
            “Class 12 Gauss’s Law derivation exam format mein explain karo”
          </em>
          —and receive clear, structured, textbook-accurate explanations.
        </p>
      </section>

      <section id="faqs" className="scroll-mt-24 space-y-4 border-t border-white/10 pt-8">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
          Frequently Asked Questions
        </h2>
        <div className="divide-y divide-white/10 border-t border-b border-white/10">
          {CBSE_AI_TUTOR_FAQS.map((faq, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={faq.question}>
                <h3 className="m-0">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={`cbse-hub-faq-${idx}`}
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
                  id={`cbse-hub-faq-${idx}`}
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
    </LegalPageLayout>
  );
}
