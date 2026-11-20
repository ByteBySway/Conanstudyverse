import { motion } from 'motion/react';
import { Bell, Check, FileText, HelpCircle, Layers } from 'lucide-react';
import { SpotlightCard } from './SpotlightCard';

interface ComingSoonSectionProps {
  bookmarkedModules: Record<string, boolean>;
  onToggleBookmark: (moduleId: string) => void;
}

const UPCOMING_MODULES = [
  {
    id: 'sample-papers',
    title: 'Sample Papers',
    subtitle: 'CBSE 2026 Pattern & Marking Schemes',
    description:
      'Full-length 3-hour timed CBSE Class 10 board sets with official step-wise marking breakdowns and self-evaluation checklists.',
    icon: Layers,
    statusLabel: 'In Preparation',
  },
  {
    id: 'pdf-notes',
    title: 'PDF Notes',
    subtitle: 'Formula Sheets & NCERT Mind Maps',
    description:
      'Clean, printable dark- and light-edition revision briefs covering derivations, chemical equations, ray diagrams, and history timelines.',
    icon: FileText,
    statusLabel: 'In Preparation',
  },
  {
    id: 'quizzes',
    title: 'Quizzes',
    subtitle: 'Competency MCQs & Assertion-Reason',
    description:
      'Chapter-wise interactive practice sets built around CBSE case-based scenarios and assertion-reasoning traps with instant explanations.',
    icon: HelpCircle,
    statusLabel: 'In Preparation',
  },
];

export function ComingSoonSection({
  bookmarkedModules,
  onToggleBookmark,
}: ComingSoonSectionProps) {
  return (
    <section
      id="more-features"
      className="relative mx-auto max-w-7xl border-t border-white/10 px-4 py-16 sm:px-8 sm:py-24"
    >
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: '-80px' }}
        transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
        className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between"
      >
        <div>
          <p className="text-xs font-semibold tracking-[0.22em] text-[#e5c158]">
            MORE FEATURES COMING SOON
          </p>
          <h2 className="font-display mt-2 text-3xl font-semibold tracking-tight text-[#f4f1ea] sm:text-5xl text-balance">
            Expanding Your Class 10 Study Desk
          </h2>
        </div>
        <p className="max-w-md text-sm text-slate-400">
          Chapter Video Lectures are live now. Sample Papers, PDF Notes, and Quizzes are next in line for your board preparation.
        </p>
      </motion.div>

      <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
        {UPCOMING_MODULES.map((mod, idx) => {
          const Icon = mod.icon;
          const isBookmarked = Boolean(bookmarkedModules[mod.id]);

          return (
            <motion.div
              key={mod.id}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-60px' }}
              transition={{ duration: 0.5, delay: idx * 0.08, ease: [0.16, 1, 0.3, 1] }}
            >
              <SpotlightCard className="h-full p-6">
                <div className="flex h-full flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#e5c158]/30 bg-[#e5c158]/10 text-[#e5c158]">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <span className="text-xs font-medium tracking-wide text-[#e5c158]">
                        Coming Soon
                      </span>
                    </div>

                    <h3 className="font-display mt-5 text-2xl font-semibold text-[#f4f1ea]">
                      {mod.title}
                    </h3>
                    <p className="mt-1 text-xs font-medium text-slate-400">{mod.subtitle}</p>
                    <p className="mt-3 text-sm leading-relaxed text-slate-400">
                      {mod.description}
                    </p>
                  </div>

                  <div className="mt-6 flex items-center justify-between border-t border-white/10 pt-4">
                    <span className="text-xs text-slate-500">{mod.statusLabel}</span>
                    <button
                      type="button"
                      onClick={() => onToggleBookmark(mod.id)}
                      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e5c158] ${
                        isBookmarked
                          ? 'border-[#e5c158]/60 bg-[#e5c158]/15 text-[#e5c158]'
                          : 'border-white/15 bg-[#05070d] text-slate-300 hover:border-[#e5c158]/40 hover:text-[#e5c158]'
                      }`}
                    >
                      {isBookmarked ? (
                        <>
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Saved to Watchlist</span>
                        </>
                      ) : (
                        <>
                          <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Notify Me</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </SpotlightCard>
            </motion.div>
          );
        })}
      </div>
    </section>
  );
}
