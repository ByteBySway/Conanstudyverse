import { memo } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, Award, BookOpen, HelpCircle, Sparkles, Users } from 'lucide-react';
import type { StudyCircleSection } from '../types/studyCircle';

interface StudyCircleHomeCardProps {
  onExploreStudyCircle: (section?: StudyCircleSection) => void;
}

const FEATURE_HIGHLIGHTS = [
  { icon: HelpCircle, label: 'Class 8–11 Doubt Arena', colorClass: 'text-violet-300' },
  { icon: Users, label: 'Competitive Study Guilds', colorClass: 'text-[#e5c158]' },
  { icon: BookOpen, label: 'Notes Marketplace & PYQs', colorClass: 'text-emerald-400' },
  { icon: Award, label: 'Weekly Creator Rewards', colorClass: 'text-amber-300' },
] as const;

export const StudyCircleHomeCard = memo(function StudyCircleHomeCard({
  onExploreStudyCircle,
}: StudyCircleHomeCardProps) {
  return (
    <section
      aria-label="Explore Study Circle Peer Academic Network"
      className="cv-auto mx-auto max-w-7xl px-4 pt-14 pb-4 sm:px-8 sm:pt-20"
    >
      <motion.div
        initial={{ opacity: 0, y: 28, scale: 0.985 }}
        whileInView={{ opacity: 1, y: 0, scale: 1 }}
        viewport={{ once: true, margin: '-60px' }}
        transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
        whileHover={{ y: -3 }}
        className="relative overflow-hidden rounded-3xl border border-violet-400/35 bg-[#080b13] p-6 shadow-2xl shadow-violet-950/20 transition-colors hover:border-violet-400/55 sm:p-9"
      >
        <motion.div
          aria-hidden="true"
          animate={{ scale: [1, 1.12, 1], opacity: [0.35, 0.65, 0.35] }}
          transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}
          className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-violet-500/15 blur-3xl"
        />
        <motion.div
          aria-hidden="true"
          animate={{ scale: [1.08, 0.96, 1.08], opacity: [0.2, 0.45, 0.2] }}
          transition={{ duration: 7.5, repeat: Infinity, ease: 'easeInOut' }}
          className="pointer-events-none absolute -bottom-24 left-1/3 h-60 w-60 rounded-full bg-[#e5c158]/10 blur-3xl"
        />

        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl">
            <motion.p
              initial={{ opacity: 0, x: -12 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.4, delay: 0.08 }}
              className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.22em] text-violet-300"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#e5c158]" aria-hidden="true" />
              <span>PEER ACADEMIC NETWORK · CLASS 8 · 9 · 10 · 11 WORLDS</span>
            </motion.p>

            <motion.h2
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.45, delay: 0.12 }}
              className="font-display mt-2 text-3xl font-semibold tracking-tight text-[#f4f1ea] sm:text-5xl"
            >
              Study Circle
            </motion.h2>

            <motion.p
              initial={{ opacity: 0, y: 10 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.45, delay: 0.16 }}
              className="mt-1.5 text-xs font-medium tracking-wide text-[#e5c158] sm:text-sm"
            >
              Connect. Collaborate. Grow Together.
            </motion.p>

            <motion.p
              initial={{ opacity: 0, y: 10 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.45, delay: 0.2 }}
              className="mt-2.5 text-xs leading-relaxed text-slate-300 sm:text-sm"
            >
              Enter your dedicated Class 8, 9, 10, or 11 peer world—solve doubts, share handwritten notes in the Notes Marketplace, compete in Guild Quiz Battles, and earn StudyVerse Stars &amp; Creator rewards.
            </motion.p>

            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-300">
              {FEATURE_HIGHLIGHTS.map(({ icon: Icon, label, colorClass }, idx) => (
                <motion.span
                  key={label}
                  initial={{ opacity: 0, y: 8 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.35, delay: 0.22 + idx * 0.05 }}
                  className="inline-flex items-center gap-1.5"
                >
                  <Icon className={`h-3.5 w-3.5 ${colorClass}`} aria-hidden="true" />
                  <span>{label}</span>
                </motion.span>
              ))}
            </div>
          </div>

          <div className="flex shrink-0 flex-col gap-3 lg:items-end">
            <motion.a
              href="/study-circle"
              whileHover={{ scale: 1.03, y: -1 }}
              whileTap={{ scale: 0.98 }}
              transition={{ type: 'spring', stiffness: 380, damping: 24 }}
              onClick={(e) => {
                e.preventDefault();
                onExploreStudyCircle('home');
              }}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-violet-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-violet-950/50 transition-colors hover:bg-violet-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
            >
              <span>Explore Study Circle</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </motion.a>

            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: 'doubts', label: 'Doubt Arena' },
                  { id: 'groups', label: 'Guilds' },
                  { id: 'library', label: 'Notes Market' },
                  { id: 'quizzes', label: 'Quiz Battles' },
                ] as const
              ).map((item) => (
                <motion.button
                  key={item.id}
                  type="button"
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.97 }}
                  transition={{ type: 'spring', stiffness: 400, damping: 25 }}
                  onClick={() => onExploreStudyCircle(item.id)}
                  className="rounded-lg border border-white/15 bg-[#05070d] px-3 py-1.5 text-[11px] font-medium text-slate-300 transition-colors hover:border-violet-400/60 hover:text-violet-200"
                >
                  {item.label}
                </motion.button>
              ))}
            </div>
          </div>
        </div>
      </motion.div>
    </section>
  );
});
