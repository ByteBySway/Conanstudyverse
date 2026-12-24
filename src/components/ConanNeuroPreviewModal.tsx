import { useEffect, useState } from 'react';
import { ArrowRight, BookOpen, Brain, Cpu, Globe, Layers, X } from 'lucide-react';
import { fetchCoreCapabilities, type ConanCapabilitiesManifest } from '../lib/conanCore';
import type { ConanCoreMode } from '../types/conan';
import { ConanLogoMark } from './ConanLogoMark';

interface ConanNeuroPreviewModalProps {
  open: boolean;
  onClose: () => void;
  onOpenLearn?: () => void;
  onSelectCoreMode: (mode: ConanCoreMode) => void;
  onOpenMemory: () => void;
  isGuest?: boolean;
}

export function ConanNeuroPreviewModal({
  open,
  onClose,
  onOpenLearn,
  onSelectCoreMode,
  onOpenMemory,
  isGuest = false,
}: ConanNeuroPreviewModalProps) {
  const [manifest, setManifest] = useState<ConanCapabilitiesManifest | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    void fetchCoreCapabilities()
      .then((res) => {
        if (active) setManifest(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open]);

  if (!open) return null;

  const isCoreReady = Boolean(manifest?.neuroIntegrationContract?.ready);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="CONAN NEURO Intelligence Hub"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="conan-fade-up w-full max-w-xl overflow-hidden rounded-2xl border border-slate-900/12 bg-white text-slate-900 shadow-2xl dark:border-white/12 dark:bg-[#0f1219] dark:text-slate-100"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-900/8 px-6 py-5 dark:border-white/8">
          <div className="flex items-center gap-3">
            <ConanLogoMark className="h-10 w-10" />
            <div>
              <h2 className="font-display text-lg font-semibold tracking-tight text-slate-950 dark:text-white">
                CONAN NEURO
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Shared Intelligence Core · {loading ? 'Checking core…' : isCoreReady ? 'Ready for visual teaching' : 'Available via core modes'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close CONAN NEURO panel"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-900/10 text-slate-500 transition-colors hover:bg-slate-900/5 hover:text-slate-900 dark:border-white/10 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4 px-6 py-5">
          <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            The interactive visual teaching workspace is designed to run on top of your active
            CONAN Core 1.0 pipeline. You can already use every underlying intelligence module
            directly inside chat and Tutor Display Mode right now.
          </p>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {onOpenLearn && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenLearn();
                }}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-900/10 bg-slate-50 p-3.5 text-left transition-colors hover:border-blue-500/45 hover:bg-blue-50/50 dark:border-white/10 dark:bg-white/[0.03] dark:hover:border-blue-400/45 dark:hover:bg-blue-500/10"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-sm font-medium text-slate-900 dark:text-white">
                    <BookOpen className="h-4 w-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                    <span>Tutor Display Mode</span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Live voice &amp; visual study board
                  </p>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                onSelectCoreMode('reason');
                onClose();
              }}
              className="flex items-center justify-between gap-3 rounded-xl border border-slate-900/10 bg-slate-50 p-3.5 text-left transition-colors hover:border-blue-500/45 hover:bg-blue-50/50 dark:border-white/10 dark:bg-white/[0.03] dark:hover:border-blue-400/45 dark:hover:bg-blue-500/10"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-sm font-medium text-slate-900 dark:text-white">
                  <Cpu className="h-4 w-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                  <span>Reasoning Mode</span>
                </div>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Multi-step proof &amp; verification
                </p>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => {
                onSelectCoreMode('research');
                onClose();
              }}
              className="flex items-center justify-between gap-3 rounded-xl border border-slate-900/10 bg-slate-50 p-3.5 text-left transition-colors hover:border-blue-500/45 hover:bg-blue-50/50 dark:border-white/10 dark:bg-white/[0.03] dark:hover:border-blue-400/45 dark:hover:bg-blue-500/10"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-sm font-medium text-slate-900 dark:text-white">
                  <Globe className="h-4 w-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                  <span>Research Mode</span>
                </div>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Grounded web search &amp; sources
                </p>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
            </button>

            <button
              type="button"
              disabled={isGuest}
              onClick={() => {
                onClose();
                onOpenMemory();
              }}
              className="flex items-center justify-between gap-3 rounded-xl border border-slate-900/10 bg-slate-50 p-3.5 text-left transition-colors hover:border-blue-500/45 hover:bg-blue-50/50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/10 dark:bg-white/[0.03] dark:hover:border-blue-400/45 dark:hover:bg-blue-500/10"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-sm font-medium text-slate-900 dark:text-white">
                  <Brain className="h-4 w-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                  <span>Memory Context</span>
                </div>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {isGuest ? 'Sign in to unlock' : 'Preferences & project notes'}
                </p>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
            </button>
          </div>

          <div className="flex items-center gap-2 border-t border-slate-900/8 pt-3.5 text-xs text-slate-500 dark:border-white/8 dark:text-slate-400">
            <Layers className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            <span>
              Unified core pipeline active — full interactive visual lessons will plug directly into
              these modes.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
