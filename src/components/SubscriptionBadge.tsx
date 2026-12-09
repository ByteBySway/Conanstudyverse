import { useId } from 'react';
import { getPresetAvatarMeta } from '../lib/studentHubClient';
import type { SubscriptionBadgeTier } from '../types/conan';

interface SubscriptionBadgeProps {
  tier: SubscriptionBadgeTier;
  size?: 'xs' | 'sm';
  showLabel?: boolean;
  className?: string;
}

const BADGE_CONFIG: Record<
  SubscriptionBadgeTier,
  {
    label: string;
    title: string;
    container: string;
    text: string;
    iconStroke: string;
    sheenClass: string;
  }
> = {
  silver: {
    label: 'Silver',
    title: 'Silver Account · Free Starter (Earn 500 ★ for Gold, 1,000 ★ for Platinum)',
    container:
      'border-slate-300/35 bg-gradient-to-br from-slate-200/18 via-slate-300/10 to-slate-500/18 shadow-[inset_0_1px_0_rgba(255,255,255,0.24)]',
    text: 'text-slate-200',
    iconStroke: '#e2e8f0',
    sheenClass: '',
  },
  gold: {
    label: 'Gold',
    title: 'Gold Badge · 500+ Stars / Conan Plus',
    container: 'conan-badge-gold border-amber-200/75',
    text: 'text-amber-50 drop-shadow-[0_1px_4px_rgba(251,191,36,0.55)]',
    iconStroke: '#fef9c3',
    sheenClass: 'conan-badge-sheen conan-badge-sheen-gold',
  },
  platinum: {
    label: 'Platinum',
    title: 'Platinum Elite · 1,000+ Stars / Conan Pro',
    container: 'conan-badge-platinum border-cyan-100/85',
    text: 'text-white drop-shadow-[0_1px_6px_rgba(186,230,253,0.75)]',
    iconStroke: '#ffffff',
    sheenClass: 'conan-badge-sheen conan-badge-sheen-platinum',
  },
};

export function SubscriptionBadge({
  tier,
  size = 'xs',
  showLabel = true,
  className = '',
}: SubscriptionBadgeProps) {
  const uid = useId();
  const cfg = BADGE_CONFIG[tier] || BADGE_CONFIG.silver;
  const isSm = size === 'sm';
  const gradId = `conan-badge-${tier}-${uid}`;
  const facetGradId = `conan-badge-facet-${tier}-${uid}`;

  return (
    <span
      title={cfg.title}
      aria-label={cfg.title}
      className={`relative inline-flex shrink-0 items-center overflow-hidden rounded-md border font-semibold tracking-wide select-none ${
        isSm ? 'gap-1.5 px-2.5 py-[3px] text-[11px]' : 'gap-1 px-1.5 py-[2px] text-[10px]'
      } ${cfg.container} ${cfg.text} ${className}`}
    >
      {cfg.sheenClass && <span aria-hidden="true" className={cfg.sheenClass} />}
      <svg
        viewBox="0 0 16 16"
        className={`relative z-10 shrink-0 ${isSm ? 'h-3.5 w-3.5' : 'h-3 w-3'} ${
          tier === 'platinum'
            ? 'drop-shadow-[0_0_5px_rgba(186,230,253,0.85)]'
            : tier === 'gold'
              ? 'drop-shadow-[0_0_4px_rgba(253,224,71,0.75)]'
              : ''
        }`}
        aria-hidden="true"
      >
        <defs>
          {tier === 'platinum' ? (
            <>
              <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#ffffff" />
                <stop offset="32%" stopColor="#e0f2fe" />
                <stop offset="66%" stopColor="#a5f3fc" />
                <stop offset="100%" stopColor="#c4b5fd" />
              </linearGradient>
              <linearGradient id={facetGradId} x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
                <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.35" />
              </linearGradient>
            </>
          ) : tier === 'gold' ? (
            <>
              <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#fefce8" />
                <stop offset="30%" stopColor="#fde047" />
                <stop offset="68%" stopColor="#f59e0b" />
                <stop offset="100%" stopColor="#b45309" />
              </linearGradient>
              <linearGradient id={facetGradId} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#ffffff" stopOpacity="0.85" />
                <stop offset="100%" stopColor="#fde047" stopOpacity="0.1" />
              </linearGradient>
            </>
          ) : (
            <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#f8fafc" />
              <stop offset="50%" stopColor="#cbd5e1" />
              <stop offset="100%" stopColor="#94a3b8" />
            </linearGradient>
          )}
        </defs>
        {tier === 'platinum' ? (
          <>
            <path
              d="M4.2 2H11.8L14.5 5.8L8 14.5L1.5 5.8L4.2 2Z"
              fill={`url(#${gradId})`}
              stroke={cfg.iconStroke}
              strokeWidth="0.85"
              strokeLinejoin="round"
            />
            <path
              d="M4.2 2L5.8 5.8L8 14.5M11.8 2L10.2 5.8L8 14.5M1.5 5.8H14.5"
              fill="none"
              stroke={`url(#${facetGradId})`}
              strokeWidth="0.7"
              strokeLinejoin="round"
            />
          </>
        ) : tier === 'gold' ? (
          <>
            <path
              d="M8 1.3 9.95 5.25 14.3 5.88 11.15 8.95 11.9 13.3 8 11.22 4.1 13.3 4.85 8.95 1.7 5.88 6.05 5.25 8 1.3Z"
              fill={`url(#${gradId})`}
              stroke={cfg.iconStroke}
              strokeWidth="0.75"
              strokeLinejoin="round"
            />
            <path
              d="M8 2.4 9.15 5.6 12.6 6.1 8 8.3Z"
              fill={`url(#${facetGradId})`}
            />
          </>
        ) : (
          <path
            d="M8 1.6 13.2 3.8V7.9C13.2 11.15 10.95 13.65 8 14.6 5.05 13.65 2.8 11.15 2.8 7.9V3.8L8 1.6Z"
            fill={`url(#${gradId})`}
            stroke={cfg.iconStroke}
            strokeWidth="0.75"
            strokeLinejoin="round"
          />
        )}
      </svg>
      {showLabel && <span className="relative z-10 leading-none">{cfg.label}</span>}
    </span>
  );
}

interface StudentAvatarProps {
  photoUrl?: string | null;
  displayName: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function StudentAvatar({
  photoUrl,
  displayName,
  size = 'md',
  className = '',
}: StudentAvatarProps) {
  const sizeClass =
    size === 'lg'
      ? 'h-14 w-14 text-lg'
      : size === 'sm'
        ? 'h-8 w-8 text-xs'
        : 'h-10 w-10 text-sm';

  const trimmed = (photoUrl || '').trim();
  const isImageData = trimmed.startsWith('data:image/');
  const preset = getPresetAvatarMeta(trimmed);
  const initial = (displayName || 'S').trim().slice(0, 1).toUpperCase();

  if (isImageData) {
    return (
      <img
        src={trimmed}
        alt={`${displayName} profile picture`}
        loading="lazy"
        decoding="async"
        className={`shrink-0 rounded-full border border-white/20 object-cover ${sizeClass} ${className}`}
      />
    );
  }

  if (preset) {
    return (
      <span
        aria-hidden="true"
        className={`flex shrink-0 items-center justify-center rounded-full border bg-gradient-to-br font-semibold text-white shadow-inner ${preset.gradient} ${preset.ring} ${sizeClass} ${className}`}
      >
        {initial}
      </span>
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-full border border-indigo-300/35 bg-indigo-500/20 font-semibold text-indigo-100 ${sizeClass} ${className}`}
    >
      {initial}
    </span>
  );
}
