import React, { useState } from 'react';
import { Award, BadgeCheck, Flag, ShieldCheck, X } from 'lucide-react';
import type { CircleContributorTier, ReportCategory } from '../../types/studyCircle';

interface CircleAvatarProps {
  name: string;
  avatarUrl?: string;
  size?: 'sm' | 'md' | 'lg';
  goldenVerified?: boolean;
}

export const CircleAvatar: React.FC<CircleAvatarProps> = ({
  name,
  avatarUrl,
  size = 'md',
  goldenVerified = false,
}) => {
  const [imgError, setImgError] = useState(false);
  const initials = (name || 'S')
    .split(/\s+/)
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const sizeClass =
    size === 'sm'
      ? 'h-8 w-8 text-xs'
      : size === 'lg'
        ? 'h-16 w-16 text-lg'
        : 'h-10 w-10 text-sm';

  return (
    <div className="relative inline-flex shrink-0">
      {avatarUrl && !imgError ? (
        <img
          src={avatarUrl}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className={`${sizeClass} rounded-full object-cover border border-zinc-200 bg-zinc-100`}
        />
      ) : (
        <div
          className={`${sizeClass} rounded-full flex items-center justify-center font-semibold bg-violet-100 text-violet-800 border border-violet-200 select-none`}
          aria-hidden="true"
        >
          {initials}
        </div>
      )}
      {goldenVerified && (
        <span
          title="Golden Verified Contributor"
          className="absolute -bottom-0.5 -right-0.5 inline-flex h-4 w-4 items-center justify-center rounded-full bg-amber-400 text-amber-950 ring-2 ring-white"
        >
          <BadgeCheck className="h-3 w-3" />
        </span>
      )}
    </div>
  );
};

export const ContributorTierBadge: React.FC<{
  tier: CircleContributorTier;
  goldenVerified?: boolean;
}> = ({ tier, goldenVerified }) => {
  if (goldenVerified || tier === 'Golden Contributor') {
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 whitespace-nowrap">
        {goldenVerified ? (
          <ShieldCheck className="h-3 w-3 text-amber-600" />
        ) : (
          <Award className="h-3 w-3 text-amber-600" />
        )}
        {goldenVerified ? 'Golden Verified' : 'Golden Contributor'}
      </span>
    );
  }
  if (tier === 'Silver Contributor') {
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-zinc-300 bg-zinc-100 px-2 py-0.5 text-[11px] font-semibold text-zinc-700 whitespace-nowrap">
        <Award className="h-3 w-3 text-zinc-500" />
        Silver Contributor
      </span>
    );
  }
  if (tier === 'Bronze Contributor') {
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-orange-200 bg-orange-50 px-2 py-0.5 text-[11px] font-semibold text-orange-800 whitespace-nowrap">
        <Award className="h-3 w-3 text-orange-600" />
        Bronze Contributor
      </span>
    );
  }
  return null;
};

interface ReportModalProps {
  isOpen: boolean;
  targetLabel: string;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (reason: string, category?: ReportCategory) => Promise<void>;
}

const REPORT_PRESETS: Array<{ label: string; category: ReportCategory }> = [
  { label: 'Copyright infringement or copied/plagiarized notes', category: 'copyright' },
  { label: 'Inappropriate, abusive, or offensive content', category: 'inappropriate' },
  { label: 'Spam or unrelated promotion', category: 'spam' },
  { label: 'Incorrect or misleading academic content', category: 'inaccurate' },
  { label: 'Off-topic / non-academic content', category: 'other' },
];

export const ReportContentModal: React.FC<ReportModalProps> = ({
  isOpen,
  targetLabel,
  submitting,
  onClose,
  onSubmit,
}) => {
  const [selectedPreset, setSelectedPreset] = useState(REPORT_PRESETS[0]);
  const [customNote, setCustomNote] = useState('');
  const [err, setErr] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    const reason = customNote.trim()
      ? `${selectedPreset.label}: ${customNote.trim()}`
      : selectedPreset.label;
    try {
      await onSubmit(reason, selectedPreset.category);
      setCustomNote('');
      onClose();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Unable to submit report.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/45 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Report content"
    >
      <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-5 shadow-xl">
        <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
          <div className="flex items-center gap-2">
            <Flag className="h-4 w-4 text-rose-600" />
            <h3 className="text-base font-semibold text-zinc-900">Report {targetLabel}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800"
            aria-label="Close report dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleConfirm} className="mt-4 space-y-3">
          <p className="text-xs text-zinc-600">
            Help keep Study Circle safe and academically focused. Items with verified copyright or
            inappropriate content reports are held immediately for Admin review.
          </p>

          <div className="space-y-2">
            {REPORT_PRESETS.map((preset) => (
              <label
                key={preset.label}
                className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-sm transition ${
                  selectedPreset.label === preset.label
                    ? 'border-violet-600 bg-violet-50/70 text-zinc-900'
                    : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'
                }`}
              >
                <input
                  type="radio"
                  name="report-reason"
                  checked={selectedPreset.label === preset.label}
                  onChange={() => setSelectedPreset(preset)}
                  className="accent-violet-700"
                />
                <span>{preset.label}</span>
              </label>
            ))}
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">
              Additional context (optional)
            </label>
            <input
              type="text"
              maxLength={140}
              value={customNote}
              onChange={(e) => setCustomNote(e.target.value)}
              placeholder="Briefly explain what is wrong..."
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-900 focus:border-violet-600 focus:bg-white focus:outline-none"
            />
          </div>

          {err && (
            <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 border border-rose-200">
              {err}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-zinc-200 px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
            >
              {submitting ? 'Submitting...' : 'Submit Report'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
