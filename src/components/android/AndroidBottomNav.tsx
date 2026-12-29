import { Clock, Compass, Home, MessageSquare, User } from 'lucide-react';
import { triggerHaptic } from '../../lib/capacitorBridge';

export type AndroidTabId = 'home' | 'chat' | 'history' | 'discover' | 'profile';

interface AndroidBottomNavProps {
  activeTab: AndroidTabId;
  onSelectTab: (tab: AndroidTabId) => void;
}

const NAV_ITEMS: Array<{
  id: AndroidTabId;
  label: string;
  icon: typeof Home;
}> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'chat', label: 'Chat', icon: MessageSquare },
  { id: 'history', label: 'History', icon: Clock },
  { id: 'discover', label: 'Studio', icon: Compass },
  { id: 'profile', label: 'Profile', icon: User },
];

export function AndroidBottomNav({ activeTab, onSelectTab }: AndroidBottomNavProps) {
  return (
    <nav
      aria-label="Primary navigation"
      className="shrink-0 border-t border-slate-900/8 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl dark:border-white/8 dark:bg-[#090a0d]/95"
    >
      <div className="grid h-16 grid-cols-5 items-stretch px-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (activeTab !== item.id) {
                  triggerHaptic('light');
                }
                onSelectTab(item.id);
              }}
              aria-current={active ? 'page' : undefined}
              className="relative flex min-h-[48px] flex-col items-center justify-center gap-1 px-1 transition-all active:scale-95"
            >
              <span
                className={`flex h-7 w-12 items-center justify-center rounded-full transition-colors duration-150 ${
                  active
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="h-[18px] w-[18px]" strokeWidth={active ? 2.25 : 1.85} aria-hidden="true" />
              </span>
              <span
                className={`text-[11px] leading-none tracking-tight ${
                  active
                    ? 'font-semibold text-slate-950 dark:text-white'
                    : 'font-medium text-slate-500 dark:text-slate-400'
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
