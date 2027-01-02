import { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowRight, Check, Minus } from 'lucide-react';

interface ConanDifferenceSectionProps {
  onOpenWorkspace: () => void;
  onOpenStudyZone: () => void;
}

type ScenarioId = 'optics' | 'assertion' | 'hinglish';

interface ScenarioExample {
  id: ScenarioId;
  tabLabel: string;
  studentPrompt: string;
  contextLine: string;
  genericLabel: string;
  genericPoints: string[];
  conanLabel: string;
  conanPoints: string[];
  conanTakeaway: string;
}

const SCENARIOS: readonly ScenarioExample[] = [
  {
    id: 'optics',
    tabLabel: 'Class 10 Optics',
    studentPrompt: 'An object 4 cm high is placed at 25 cm in front of a concave mirror of f = 15 cm. Solve.',
    contextLine: 'CBSE Class 10 Science · Light — Reflection & Refraction',
    genericLabel: 'Typical free chatbot',
    genericPoints: [
      'Often mixes sign conventions or drops the negative sign on u and f.',
      'Dumps one long paragraph without separating Given, Formula, and Substitution.',
      'Misses the nature/size check expected for 3-mark CBSE board answers.',
    ],
    conanLabel: 'CONAN AI (Board Mode)',
    conanPoints: [
      'Applies New Cartesian signs explicitly: u = −25 cm, f = −15 cm, h = +4 cm.',
      'Solves 1/v = 1/f − 1/u cleanly in KaTeX → v = −37.5 cm, m = −1.5, h′ = −6 cm.',
      'Formats final answer with SI units + board conclusion (real, inverted, enlarged).',
    ],
    conanTakeaway: 'Plus one-tap Quiz practice on the same chapter.',
  },
  {
    id: 'assertion',
    tabLabel: 'Assertion–Reason',
    studentPrompt: 'Give me fresh Assertion–Reason questions on Chemical Reactions for my pre-board.',
    contextLine: 'Rationalised NCERT 2025–26 · Board Exam Pattern',
    genericLabel: 'Typical free chatbot',
    genericPoints: [
      'Repeats the same 3 textbook examples every time you ask.',
      'Shows answers right below the question so you cannot actually test yourself.',
      'No scoring, no timing, and no weak-topic follow-up.',
    ],
    conanLabel: 'CONAN AI (Quiz Engine)',
    conanPoints: [
      'Generates fresh questions per attempt tagged [Board PYQ Pattern] or [NCERT Concept].',
      'Tracks recently asked prompts so you do not see the same question twice.',
      'Interactive quiz player with instant justification, score ring, and retry option.',
    ],
    conanTakeaway: 'Zero copy-pasting prompts just to practice MCQs.',
  },
  {
    id: 'hinglish',
    tabLabel: 'Hinglish Doubt',
    studentPrompt: 'Bhai Ohm’s law samjha do exam ke liye simple language mein, aur resistance kya hota hai?',
    contextLine: 'Class 10 & 12 Physics · Natural Roman-script Hinglish',
    genericLabel: 'Typical free chatbot',
    genericPoints: [
      'Switches into stiff textbook Hindi or overly formal English.',
      'Uses US analogies instead of familiar Indian board exam terms.',
      'Hard to revise quickly from a long chat wall the night before an exam.',
    ],
    conanLabel: 'CONAN AI (Hinglish Tutor)',
    conanPoints: [
      'Explains clearly in natural Roman-script Hinglish while keeping V = IR and SI units exact.',
      'Adds a quick exam trap warning (temperature must stay constant!).',
      'Offers visual mind-map / notes sheet export and voice playback when you need quick revision.',
    ],
    conanTakeaway: 'Built for how Indian students actually talk and revise.',
  },
] as const;

const COMPARISON_ROWS = [
  {
    dimension: 'Syllabus & Marking Scheme',
    conan: 'Rationalised NCERT (2025–26), CBSE 1M–5M steps, New Cartesian signs & SI units',
    generic: 'General global answers; may include deleted chapters or wrong step format',
  },
  {
    dimension: 'Language & Doubt Style',
    conan: 'Native English, Hindi & Roman-script Hinglish with exact scientific notation',
    generic: 'Mostly formal English; Hinglish often drifts into stiff translation',
  },
  {
    dimension: 'Practice Quizzes & PYQs',
    conan: 'Built-in fresh AI quiz generator with anti-repeat memory & Board PYQ pattern tags',
    generic: 'Manual text Q&A only; repeats common questions with answers exposed',
  },
  {
    dimension: 'Visual & Peer Learning',
    conan: 'PDF Tutor Board (/learn), 2D Motion Studio (/motion) & 1v1 Classmate Duels',
    generic: 'Solo text chat thread; no classmate quiz battles or interactive study arena',
  },
  {
    dimension: 'Pricing for Indian Families',
    conan: '₹0 Free Starter + one-time UPI passes from ₹4 (Google Pay / PhonePe, zero auto-debit)',
    generic: 'Strict free caps; paid upgrades often require $20/mo recurring credit cards',
  },
  {
    dimension: 'Student Privacy & Safety',
    conan: 'India DPDP Act 2023 aligned, non-personalized ads & named Grievance Officer',
    generic: 'Complex overseas privacy policies built for general adult audiences',
  },
] as const;

const ASTRA_EASE = [0.16, 1, 0.3, 1] as const;

export function ConanDifferenceSection({
  onOpenWorkspace,
  onOpenStudyZone,
}: ConanDifferenceSectionProps) {
  const [activeId, setActiveId] = useState<ScenarioId>('optics');
  const reducedMotion = useReducedMotion();
  const scenario = SCENARIOS.find((s) => s.id === activeId) ?? SCENARIOS[0];

  return (
    <section
      id="why-conan"
      aria-labelledby="why-conan-heading"
      className="relative border-t border-white/[0.08] bg-[#060607] py-20 sm:py-28"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        {/* Heading */}
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{ duration: 0.45, ease: ASTRA_EASE }}
          className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between"
        >
          <div className="max-w-2xl">
            <p className="text-xs font-medium tracking-[0.14em] text-[#a5b4fc]">
              Why Not Just a Generic Chatbot?
            </p>
            <h2
              id="why-conan-heading"
              className="font-display mt-2.5 text-2xl font-semibold tracking-tight text-white [text-wrap:balance] sm:text-4xl"
            >
              Built specifically for Indian exams, not generic global chat.
            </h2>
          </div>
          <p className="max-w-sm text-sm leading-6 text-slate-400">
            Compare the exact difference on a real Class 10 doubt, board MCQ, or Hinglish question.
          </p>
        </motion.div>

        {/* Interactive Scenario Switcher */}
        <div className="mt-10">
          <div
            role="tablist"
            aria-label="Compare real student scenarios"
            className="inline-flex w-full flex-wrap gap-1 rounded-xl border border-white/[0.09] bg-[#0d1326] p-1 sm:w-auto"
          >
            {SCENARIOS.map((item) => {
              const isActive = item.id === activeId;
              return (
                <button
                  key={item.id}
                  role="tab"
                  type="button"
                  aria-selected={isActive}
                  onClick={() => setActiveId(item.id)}
                  className={`min-h-[40px] flex-1 cursor-pointer rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap sm:flex-initial ${
                    isActive
                      ? 'bg-[#f5f7ff] text-[#050814]'
                      : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
                  }`}
                >
                  {item.tabLabel}
                </button>
              );
            })}
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={scenario.id}
              initial={reducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reducedMotion ? undefined : { opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: ASTRA_EASE }}
              className="mt-5 space-y-4"
            >
              {/* Student Question Line */}
              <div className="rounded-xl border border-white/[0.09] bg-[#0d1326] px-5 py-4">
                <p className="text-xs text-slate-400">{scenario.contextLine}</p>
                <p className="mt-1 text-sm font-medium text-white sm:text-base">
                  “{scenario.studentPrompt}”
                </p>
              </div>

              {/* Side-by-Side Output Contrast */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-2xl border border-white/[0.08] bg-[#070b18] p-6">
                  <p className="text-xs font-semibold text-slate-400">{scenario.genericLabel}</p>
                  <ul className="mt-4 space-y-3 text-sm leading-6 text-slate-400">
                    {scenario.genericPoints.map((pt) => (
                      <li key={pt} className="flex items-start gap-2.5">
                        <Minus
                          className="mt-1.5 h-3.5 w-3.5 shrink-0 text-slate-500"
                          aria-hidden="true"
                        />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-2xl border border-[#818cf8]/30 bg-[#12110f] p-6">
                  <p className="text-xs font-semibold text-[#a5b4fc]">{scenario.conanLabel}</p>
                  <ul className="mt-4 space-y-3 text-sm leading-6 text-slate-100">
                    {scenario.conanPoints.map((pt) => (
                      <li key={pt} className="flex items-start gap-2.5">
                        <Check
                          className="mt-1 h-4 w-4 shrink-0 text-[#a5b4fc]"
                          aria-hidden="true"
                        />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-5 border-t border-white/[0.09] pt-3 text-xs text-[#a5b4fc]">
                    {scenario.conanTakeaway}
                  </p>
                </div>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Clean Feature Differentiation Table */}
        <div className="mt-12 overflow-x-auto rounded-2xl border border-white/[0.09] bg-[#0b0b0e]">
          <table className="w-full min-w-[620px] text-left text-sm">
            <thead>
              <tr className="border-b border-white/[0.09] text-xs text-slate-400">
                <th scope="col" className="px-5 py-3.5 font-medium">
                  What matters for students
                </th>
                <th scope="col" className="px-5 py-3.5 font-semibold text-white">
                  CONAN AI
                </th>
                <th scope="col" className="px-5 py-3.5 font-medium text-slate-400">
                  Generic free chatbots
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.07]">
              {COMPARISON_ROWS.map((row) => (
                <tr key={row.dimension} className="align-top">
                  <th scope="row" className="px-5 py-4 text-xs font-semibold text-slate-200 sm:text-sm">
                    {row.dimension}
                  </th>
                  <td className="px-5 py-4 text-xs leading-5 text-slate-100 sm:text-sm">
                    {row.conan}
                  </td>
                  <td className="px-5 py-4 text-xs leading-5 text-slate-400 sm:text-sm">
                    {row.generic}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Transparent Free vs Study Pass note + Action */}
        <div className="mt-8 flex flex-col items-start justify-between gap-4 border-t border-white/[0.08] pt-6 sm:flex-row sm:items-center">
          <p className="max-w-2xl text-xs leading-5 text-slate-400">
            <strong className="text-slate-200">Honest access note:</strong> Doubt chat, Hinglish
            explanations, photo/voice input, 5 starter quizzes, Daily Drop, and 3 lifetime videos
            are free (₹0). HD visual note exports and higher daily video limits unlock on optional
            one-time UPI passes.
          </p>
          <div className="flex shrink-0 flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onOpenWorkspace}
              className="inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-xl bg-[#f5f7ff] px-4 py-2 text-xs font-semibold text-[#050814] transition-colors hover:bg-[#c7d2fe] whitespace-nowrap"
            >
              <span>Test It Free</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onOpenStudyZone}
              className="inline-flex min-h-[42px] cursor-pointer items-center rounded-xl border border-white/[0.14] px-4 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-white/30 hover:text-white whitespace-nowrap"
            >
              Open Study Zone
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
