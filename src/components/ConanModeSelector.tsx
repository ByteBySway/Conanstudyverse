import { BookOpen, Clapperboard, MessageSquare } from 'lucide-react';

export type ConanWorkspaceMode = 'chat' | 'learn' | 'motion';

interface ConanModeSelectorProps {
  activeMode: ConanWorkspaceMode;
  onSelectChat?: () => void;
  onSelectLearn?: () => void;
  onSelectMotion?: () => void;
  compact?: boolean;
}

export function ConanModeSelector({
  activeMode,
  onSelectChat,
  onSelectLearn,
  onSelectMotion,
  compact = false,
}: ConanModeSelectorProps) {
  const items: Array<{
    id: ConanWorkspaceMode;
    label: string;
    shortLabel: string;
    icon: typeof MessageSquare;
    onClick?: () => void;
  }> = [
    {
      id: 'chat',
      label: 'Chat',
      shortLabel: 'Chat',
      icon: MessageSquare,
      onClick: onSelectChat,
    },
    {
      id: 'learn',
      label: 'Tutor Mode',
      shortLabel: 'Tutor',
      icon: BookOpen,
      onClick: onSelectLearn,
    },
    {
      id: 'motion',
      label: 'Motion',
      shortLabel: 'Motion',
      icon: Clapperboard,
      onClick: onSelectMotion,
    },
  ];

  return (
    <div
      role="tablist"
      aria-label="CONAN AI workspace mode"
      className="inline-flex shrink-0 items-center rounded-lg border border-white/12 bg-[#06070b] p-0.5"
    >
      {items.map((item) => {
        const Icon = item.icon;
        const active = activeMode === item.id;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={item.onClick}
            disabled={!item.onClick && !active}
            className={`inline-flex items-center justify-center gap-1.5 rounded-md font-medium transition-colors whitespace-nowrap ${
              compact
                ? 'min-h-[30px] px-2 py-1 text-[11px]'
                : 'min-h-[32px] px-2.5 py-1 text-xs sm:px-3'
            } ${
              active
                ? item.id === 'motion'
                  ? 'bg-indigo-500 text-white'
                  : 'bg-blue-500 text-white'
                : 'text-slate-400 hover:bg-white/[0.05] hover:text-white'
            }`}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="sm:hidden">{item.shortLabel}</span>
            <span className="hidden sm:inline">{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}
