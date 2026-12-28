import { BookOpen, Clapperboard, Image as ImageIcon, MessageSquare } from 'lucide-react';

export type ConanWorkspaceMode = 'chat' | 'image' | 'video' | 'study' | 'learn' | 'motion';

interface ConanModeSelectorProps {
  activeMode: ConanWorkspaceMode;
  onSelectChat?: () => void;
  onSelectImage?: () => void;
  onSelectVideo?: () => void;
  onSelectStudy?: () => void;
  // Backward-compatible callbacks used by ConanLearnWorkspace / ConanMotionWorkspace
  onSelectLearn?: () => void;
  onSelectMotion?: () => void;
  compact?: boolean;
  fullWidthMobile?: boolean;
}

type CanonicalMode = 'chat' | 'image' | 'video' | 'study';

function normalizeMode(mode: ConanWorkspaceMode): CanonicalMode {
  if (mode === 'learn') return 'study';
  if (mode === 'motion') return 'video';
  return mode;
}

export function ConanModeSelector({
  activeMode,
  onSelectChat,
  onSelectImage,
  onSelectVideo,
  onSelectStudy,
  onSelectLearn,
  onSelectMotion,
  compact = false,
  fullWidthMobile = false,
}: ConanModeSelectorProps) {
  const current = normalizeMode(activeMode);

  const items: Array<{
    id: CanonicalMode;
    label: string;
    icon: typeof MessageSquare;
    onClick?: () => void;
  }> = [
    {
      id: 'chat',
      label: 'Chat',
      icon: MessageSquare,
      onClick: onSelectChat,
    },
    ...(onSelectImage
      ? [
          {
            id: 'image' as const,
            label: 'Image',
            icon: ImageIcon,
            onClick: onSelectImage,
          },
        ]
      : []),
    {
      id: 'video',
      label: 'Video',
      icon: Clapperboard,
      onClick: onSelectVideo ?? onSelectMotion,
    },
    {
      id: 'study',
      label: 'Study',
      icon: BookOpen,
      onClick: onSelectStudy ?? onSelectLearn,
    },
  ];

  const activeIndex = Math.max(
    0,
    items.findIndex((item) => item.id === current),
  );
  const count = items.length;

  return (
    <div
      role="tablist"
      aria-label="CONAN AI workspace mode"
      className={`relative grid shrink-0 items-center rounded-xl border border-slate-900/10 bg-slate-200/70 p-0.5 dark:border-white/10 dark:bg-white/[0.06] ${
        fullWidthMobile ? 'w-full' : 'inline-grid'
      }`}
      style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
    >
      {/* Compositor-only sliding active indicator */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-0.5 bottom-0.5 left-0.5 rounded-[10px] bg-white shadow-sm transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] dark:bg-[#1a1f2c]"
        style={{
          width: `calc((100% - 4px) / ${count})`,
          transform: `translate3d(${activeIndex * 100}%, 0, 0)`,
        }}
      />

      {items.map((item) => {
        const Icon = item.icon;
        const active = current === item.id;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={item.onClick}
            disabled={!item.onClick && !active}
            className={`relative z-10 inline-flex items-center justify-center gap-1.5 rounded-[10px] font-medium whitespace-nowrap transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue-500 ${
              compact
                ? 'min-h-[34px] px-2.5 text-xs'
                : 'min-h-[38px] px-3 text-xs sm:min-h-[34px] sm:px-3.5'
            } ${
              active
                ? 'text-slate-950 dark:text-white'
                : 'text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            <Icon
              className={`h-3.5 w-3.5 shrink-0 transition-colors ${
                active ? 'text-blue-600 dark:text-blue-400' : ''
              }`}
              aria-hidden="true"
            />
            <span className="truncate">{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}
