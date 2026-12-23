import { ShieldAlert } from 'lucide-react';
import type { SensitiveActionPrompt } from '../../lib/multimodal/types';

interface SensitiveActionDialogProps {
  prompt: SensitiveActionPrompt | null;
  onDecision: (id: string, approved: boolean) => void;
}

export function SensitiveActionDialog({ prompt, onDecision }: SensitiveActionDialogProps) {
  if (!prompt) return null;

  const isHigh = prompt.riskLevel === 'high';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="sensitive-action-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-amber-500/40 bg-white p-5 text-zinc-900 shadow-2xl dark:bg-[#141210] dark:text-zinc-100">
        <div className="flex items-start gap-3">
          <span
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
              isHigh
                ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
            }`}
          >
            <ShieldAlert className="h-5 w-5" />
          </span>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-amber-600 dark:text-amber-400">
              {isHigh ? 'High-Impact Action' : 'Confirmation Required'}
            </p>
            <h3 id="sensitive-action-title" className="mt-0.5 text-sm font-semibold">
              {prompt.actionTitle}
            </h3>
          </div>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
          {prompt.description}
        </p>

        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => onDecision(prompt.id, false)}
            className="rounded-xl border border-zinc-200 px-3.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            Decline
          </button>
          <button
            type="button"
            onClick={() => onDecision(prompt.id, true)}
            className={`rounded-xl px-3.5 py-2 text-xs font-semibold text-white ${
              isHigh
                ? 'bg-rose-600 hover:bg-rose-500'
                : 'bg-emerald-600 hover:bg-emerald-500'
            }`}
          >
            Approve
          </button>
        </div>
      </div>
    </div>
  );
}
