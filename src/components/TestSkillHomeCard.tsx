import { memo } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, BarChart3, CheckCircle2, Sparkles, Target } from 'lucide-react';
import {
  TEST_SKILL_TOTAL_CHAPTERS,
  TEST_SKILL_TOTAL_MAX_XP,
  TEST_SKILL_TOTAL_QUESTIONS,
} from '../data/testSkill';
import { getTestSkillPath } from '../lib/seo';
import type { SubjectId } from '../types/studyverse';

interface TestSkillHomeCardProps {
  quizXp: number;
  masteredQuestionsCount: number;
  onExploreTestSkill: (subjectId?: SubjectId) => void;
}

export const TestSkillHomeCard = memo(function TestSkillHomeCard({
  quizXp,
  masteredQuestionsCount,
  onExploreTestSkill,
}: TestSkillHomeCardProps) {
  return (
    <section
      aria-label="Test Skill PYQ Quiz Lab"
      className="cv-auto mx-auto max-w-7xl px-4 pb-12 sm:px-8"
    >
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: '-80px' }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        className="relative overflow-hidden rounded-3xl border border-[#e5c158]/35 bg-[#080b13] p-6 sm:p-9"
      >
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl">
            <p className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.22em] text-[#e5c158]">
              <Target className="h-3.5 w-3.5" aria-hidden="true" />
              <span>PYQ ANALYSIS + TOP 20 QUIZZES PER CHAPTER</span>
            </p>
            <h2 className="font-display mt-2 text-3xl font-semibold tracking-tight text-[#f4f1ea] sm:text-5xl">
              Test Skill — Chapter PYQ Lab
            </h2>
            <p className="mt-2.5 text-xs leading-relaxed text-slate-300 sm:text-sm">
              Every chapter across Mathematics, Science, and Social Science now includes our 10-year
              CBSE PYQ weightage analysis and Top 20 most-repeated questions. Score{' '}
              <strong className="text-[#e5c158]">+5 XP per correct answer</strong>—and whenever you
              miss a question, see the exact reason why your chosen option was wrong.
            </p>

            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <BarChart3 className="h-3.5 w-3.5 text-[#e5c158]" aria-hidden="true" />
                <span className="font-mono-tabular">
                  {TEST_SKILL_TOTAL_QUESTIONS} Top PYQs ({TEST_SKILL_TOTAL_CHAPTERS} Chapters)
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-[#e5c158]" aria-hidden="true" />
                <span className="font-mono-tabular">
                  {quizXp} / {TEST_SKILL_TOTAL_MAX_XP} XP Earned
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                <span className="font-mono-tabular">{masteredQuestionsCount} PYQs Mastered</span>
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-3 shrink-0 lg:items-end">
            <a
              href="/test-skill"
              onClick={(e) => {
                e.preventDefault();
                onExploreTestSkill('maths');
              }}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#e5c158] px-6 py-3 text-sm font-semibold text-[#05070d] transition-colors hover:bg-[#ecd078]"
            >
              <span>Launch Test Skill</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </a>

            <div className="flex flex-wrap items-center gap-2">
              {(['maths', 'science', 'social-science'] as SubjectId[]).map((sid) => {
                const label =
                  sid === 'maths' ? 'Maths (280)' : sid === 'science' ? 'Science (260)' : 'SST (440)';
                return (
                  <a
                    key={sid}
                    href={getTestSkillPath(sid)}
                    onClick={(e) => {
                      e.preventDefault();
                      onExploreTestSkill(sid);
                    }}
                    className="font-mono-tabular rounded-lg border border-white/15 bg-[#05070d] px-3 py-1.5 text-[11px] font-medium text-slate-300 transition-colors hover:border-[#e5c158]/60 hover:text-[#e5c158]"
                  >
                    {label}
                  </a>
                );
              })}
            </div>
          </div>
        </div>
      </motion.div>
    </section>
  );
});
