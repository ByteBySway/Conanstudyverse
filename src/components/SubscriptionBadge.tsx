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
  }
> = {
  silver: {
    label: 'Silver',
    title: 'Silver Account · Free Starter',
    container:
      'border-slate-300/35 bg-gradient-to-br from-slate-200/18 via-slate-300/10 to-slate-500/18 shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]',
    text: 'text-slate-200',
    iconStroke: '#e2e8f0',
  },
  gold: {
    label: 'Gold',
    title: 'Gold Member · Conan Plus',
    container:
      'border-amber-300/45 bg-gradient-to-br from-amber-200/24 via-yellow-400/14 to-amber-600/20 shadow-[inset_0_1px_0_rgba(254,243,199,0.35),0_0_10px_rgba(251,191,36,0.14)]',
    text: 'text-amber-100',
    iconStroke: '#fef08a',
  },
  platinum: {
    label: 'Platinum',
    title: 'Platinum Member · Conan Pro Annual',
    container:
      'border-cyan-200/55 bg-gradient-to-br from-cyan-100/24 via-indigo-200/18 to-slate-100/22 shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_0_12px_rgba(165,243,252,0.2)]',
    text: 'text-cyan-50',
    iconStroke: '#e0f2fe',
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

  return (
    <span
      title={cfg.title}
      aria-label={cfg.title}
      className={`inline-flex shrink-0 items-center rounded-md border font-medium tracking-wide select-none ${
        isSm ? 'gap-1.5 px-2 py-0.5 text-[11px]' : 'gap-1 px-1.5 py-[2px] text-[10px]'
      } ${cfg.container} ${cfg.text} ${className}`}
    >
      <svg
        viewBox="0 0 16 16"
        className={isSm ? 'h-3.5 w-3.5 shrink-0' : 'h-3 w-3 shrink-0'}
        aria-hidden="true"
      >
        <defs>
          {tier === 'platinum' ? (
            <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="45%" stopColor="#bae6fd" />
              <stop offset="100%" stopColor="#a5b4fc" />
            </linearGradient>
          ) : tier === 'gold' ? (
            <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#fef9c3" />
              <stop offset="48%" stopColor="#facc15" />
              <stop offset="100%" stopColor="#d97706" />
            </linearGradient>
          ) : (
            <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#f8fafc" />
              <stop offset="50%" stopColor="#cbd5e1" />
              <stop offset="100%" stopColor="#94a3b8" />
            </linearGradient>
          )}
        </defs>
        {tier === 'platinum' ? (
          <path
            d="M8 1.4 13.8 5.8 8 14.6 2.2 5.8 8 1.4Z"
            fill={`url(#${gradId})`}
            stroke={cfg.iconStroke}
            strokeWidth="0.85"
            strokeLinejoin="round"
          />
        ) : tier === 'gold' ? (
          <path
            d="M8 1.6 9.85 5.45 14.1 6.02 11 8.95 11.75 13.15 8 11.12 4.25 13.15 5 8.95 1.9 6.02 6.15 5.45 8 1.6Z"
            fill={`url(#${gradId})`}
            stroke={cfg.iconStroke}
            strokeWidth="0.75"
            strokeLinejoin="round"
          />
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
      {showLabel && <span className="leading-none">{cfg.label}</span>}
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
