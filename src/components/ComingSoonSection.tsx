import { memo } from 'react';
import { motion } from 'motion/react';
import { ExternalLink, FileText, ShieldCheck } from 'lucide-react';
import { SUBJECTS } from '../data/curriculum';
import { SUBJECT_VERIFIED_NOTES_HUBS } from '../data/verifiedNotesLinks';
import { SpotlightCard } from './SpotlightCard';

export const ComingSoonSection = memo(function ComingSoonSection() {
  return (
    <section
      id="more-features"
      className="cv-auto relative mx-auto max-w-7xl border-t border-white/10 px-4 py-16 sm:px-8 sm:py-24"
    >
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: '-80px' }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between"
      >
        <div>
          <p className="text-xs font-semibold tracking-[0.22em] text-[#e5c158]">
            TOP 3 VERIFIED FREE NOTES PORTALS
          </p>
          <h2 className="font-display mt-2 text-3xl font-semibold tracking-tight text-[#f4f1ea] sm:text-5xl text-balance">
            Direct Free Class 10 Notes Library
          </h2>
        </div>
        <p className="max-w-md text-sm text-slate-400">
          Open chapter-wise notes directly on verified free NCERT platforms across Mathematics,
          Science, and Social Science—no waitlist, zero dead links.
        </p>
      </motion.div>

      <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
        {SUBJECTS.map((subj, idx) => {
          const links = SUBJECT_VERIFIED_NOTES_HUBS[subj.id];

          return (
            <motion.div
              key={subj.id}
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-60px' }}
              transition={{ duration: 0.4, delay: idx * 0.07, ease: [0.16, 1, 0.3, 1] }}
            >
              <SpotlightCard className="h-full p-6">
                <div className="flex h-full flex-col justify-between gap-5">
                  <div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#e5c158]/30 bg-[#e5c158]/10 text-[#e5c158]">
                        <FileText className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <span className="inline-flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-300">
                        <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Top 3 Verified Free</span>
                      </span>
                    </div>

                    <h3 className="font-display mt-4 text-2xl font-semibold text-[#f4f1ea]">
                      Class 10 {subj.name}
                    </h3>
                    <p className="mt-1 text-xs text-slate-400">
                      {subj.chapters.length} Chapters · {subj.tagline}
                    </p>
                  </div>

                  <div className="space-y-2.5 border-t border-white/10 pt-4">
                    {links.map((item) => (
                      <a
                        key={item.url}
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#05070d] px-3.5 py-2.5 text-xs transition-colors hover:border-[#e5c158]/60 hover:bg-[#e5c158]/10"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-[#f4f1ea]">{item.sourceName}</span>
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-300">
                              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                              <span>{item.verifiedLabel}</span>
                            </span>
                          </div>
                          <p className="mt-0.5 truncate text-[11px] text-slate-400">{item.title}</p>
                        </div>
                        <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[#e5c158]" aria-hidden="true" />
                      </a>
                    ))}
                  </div>
                </div>
              </SpotlightCard>
            </motion.div>
          );
        })}
      </div>
    </section>
  );
});
