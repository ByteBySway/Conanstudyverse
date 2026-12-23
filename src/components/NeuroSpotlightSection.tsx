import { motion } from 'motion/react';
import {
  ArrowUpRight,
  AudioLines,
  GitBranch,
  Mic,
  Presentation,
  Sigma,
  Sparkles,
} from 'lucide-react';
import { NeuroOrb } from './neuro-pwa/NeuroOrb';
import { NEURO_VOICE_PRESETS } from '../lib/neuro/voicePresets';

interface NeuroSpotlightSectionProps {
  reducedMotion: boolean;
  onOpenNeuro: (tab?: 'home' | 'voice' | 'board') => void;
}

const EASE = [0.16, 1, 0.3, 1] as const;

export function NeuroSpotlightSection({
  reducedMotion,
  onOpenNeuro,
}: NeuroSpotlightSectionProps) {
  return (
    <section
      id="conan-neuro-spotlight"
      aria-labelledby="neuro-spotlight-heading"
      className="relative z-10 overflow-hidden bg-[#010205] py-20 sm:py-28"
    >
      {/* Ambient blue-violet studio halo */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_62%_48%_at_50%_50%,rgba(46,125,255,0.14),rgba(124,58,237,0.08)_45%,transparent_76%)]"
      />

      <div className="relative mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="overflow-hidden rounded-3xl border border-[#2E7DFF]/25 bg-gradient-to-br from-[#080E20] via-[#05070E] to-[#110B26] p-6 shadow-[0_30px_90px_rgba(0,0,0,0.85)] sm:p-10 lg:p-12">
          <div className="grid items-center gap-10 lg:grid-cols-12">
            {/* Left Copy & CTAs */}
            <div className="lg:col-span-6">
              <p className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.24em] text-[#60A5FA]">
                <span className="h-2 w-2 rounded-full bg-[#2E7DFF] shadow-[0_0_10px_#2E7DFF]" />
                <span>New Feature · Live PWA</span>
              </p>

              <h2
                id="neuro-spotlight-heading"
                className="font-display mt-3 text-3xl font-semibold tracking-tight text-white [text-wrap:balance] sm:text-4xl lg:text-5xl"
              >
                Meet CONAN NEURO.
                <span className="block bg-gradient-to-r from-[#60A5FA] via-[#818CF8] to-[#A78BFA] bg-clip-text text-transparent">
                  Speaks human. Draws live.
                </span>
              </h2>

              <p className="mt-4 max-w-lg text-sm leading-relaxed text-slate-300 sm:text-base">
                Pick a natural studio voice preset — Kabir, Ananya, Aarav, or Aria — speak in
                Hinglish, Hindi, or English, and watch flowcharts, formulas, and graphs build
                themselves live right on the board as it explains.
              </p>

              {/* Feature Strip */}
              <div className="mt-6 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <div className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-[#0B1021]/80 px-3 py-2.5">
                  <AudioLines className="h-4 w-4 shrink-0 text-[#60A5FA]" />
                  <span className="text-xs font-medium text-slate-200">Studio Voice Presets</span>
                </div>
                <div className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-[#0B1021]/80 px-3 py-2.5">
                  <Presentation className="h-4 w-4 shrink-0 text-[#A78BFA]" />
                  <span className="text-xs font-medium text-slate-200">Jarvis Live Board</span>
                </div>
                <div className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-[#0B1021]/80 px-3 py-2.5">
                  <Mic className="h-4 w-4 shrink-0 text-[#38BDF8]" />
                  <span className="text-xs font-medium text-slate-200">Hinglish Barge-In</span>
                </div>
              </div>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onOpenNeuro('board')}
                  className="group inline-flex min-h-[48px] items-center gap-2 rounded-full bg-gradient-to-r from-[#2E7DFF] to-[#7C3AED] px-7 py-3 text-sm font-semibold text-white shadow-[0_0_32px_rgba(46,125,255,0.4)] transition hover:brightness-110 active:scale-[0.98]"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>Try Jarvis Live Board</span>
                  <ArrowUpRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenNeuro('voice')}
                  className="inline-flex min-h-[48px] items-center gap-2 rounded-full border border-white/15 bg-white/5 px-6 py-3 text-sm font-semibold text-slate-100 transition hover:border-[#2E7DFF]/55 hover:bg-[#2E7DFF]/12"
                >
                  <Mic className="h-4 w-4 text-[#60A5FA]" />
                  <span>Launch Neuro Voice</span>
                </button>
              </div>
            </div>

            {/* Right Interactive Live Board Preview */}
            <div className="lg:col-span-6">
              <div className="relative rounded-2xl border border-white/12 bg-[#05070E]/90 p-5 backdrop-blur-md">
                <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-4">
                  <div className="flex items-center gap-3">
                    <NeuroOrb state="speaking" size="sm" ariaLabel="CONAN NEURO voice orb preview" />
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#60A5FA]">
                        Live Sync Engine
                      </p>
                      <p className="mt-0.5 text-sm font-medium text-white">
                        Ohm&apos;s Law · Presenting Live
                      </p>
                    </div>
                  </div>
                  <div aria-hidden="true" className="flex h-6 items-center gap-[3px]">
                    {[0.4, 0.9, 0.6, 1, 0.5, 0.85].map((h, idx) => (
                      <motion.span
                        key={idx}
                        animate={
                          reducedMotion
                            ? undefined
                            : { scaleY: [0.3, h, 0.35, 0.3] }
                        }
                        transition={{
                          duration: 0.9 + idx * 0.1,
                          repeat: Infinity,
                          ease: 'easeInOut',
                        }}
                        className="h-full w-[3px] origin-center rounded-full bg-gradient-to-t from-[#2E7DFF] to-[#A78BFA]"
                      />
                    ))}
                  </div>
                </div>

                {/* Live Build-Sequence Teaser Cards */}
                <div className="mt-4 space-y-2.5">
                  <motion.div
                    initial={reducedMotion ? false : { opacity: 0.4, x: -6 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: true, amount: 0.2 }}
                    transition={{ duration: 0.4, ease: EASE }}
                    className="flex items-center justify-between rounded-xl border border-[#2E7DFF]/35 bg-[#0B1021] px-3.5 py-2.5"
                  >
                    <div className="flex items-center gap-2.5 text-xs text-slate-200">
                      <GitBranch className="h-4 w-4 text-[#60A5FA]" />
                      <span>1. Flowchart draws as voice explains</span>
                    </div>
                    <span className="text-[10px] font-medium text-[#60A5FA]">Live</span>
                  </motion.div>
                  <motion.div
                    initial={reducedMotion ? false : { opacity: 0.4, x: -6 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: true, amount: 0.2 }}
                    transition={{ duration: 0.4, delay: 0.1, ease: EASE }}
                    className="flex items-center justify-between rounded-xl border border-[#7C3AED]/35 bg-[#0B1021] px-3.5 py-2.5"
                  >
                    <div className="flex items-center gap-2.5 text-xs text-slate-200">
                      <Sigma className="h-4 w-4 text-[#A78BFA]" />
                      <span>2. KaTeX formulas illuminate: V = I · R</span>
                    </div>
                    <span className="text-[10px] font-medium text-[#A78BFA]">Synced</span>
                  </motion.div>
                </div>

                {/* Voice Preset Roster */}
                <div className="mt-4 border-t border-white/10 pt-3.5">
                  <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">
                    Human-Like Voice Presets
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {NEURO_VOICE_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => onOpenNeuro('voice')}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#0B1021] px-2.5 py-1 text-[11px] font-medium text-slate-200 transition hover:border-[#2E7DFF]/55 hover:text-white"
                      >
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ backgroundColor: preset.accentHex }}
                        />
                        <span>{preset.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
