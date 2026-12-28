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
  { id: 'discover', label: 'Discover', icon: Compass },
  { id: 'profile', label: 'Profile', icon: User },
];

export function AndroidBottomNav({ activeTab, onSelectTab }: AndroidBottomNavProps) {
  return (
    <nav
      aria-label="Primary navigation"
      className="shrink-0 border-t border-slate-900/8 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md dark:border-white/8 dark:bg-[#0c0e14]/95"
    >
      <div className="grid h-16 grid-cols-5 items-stretch">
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
              className="relative flex min-h-[48px] flex-col items-center justify-center gap-1 px-1 transition-colors active:scale-95"
            >
              <span
                aria-hidden="true"
                className={`absolute top-0 h-0.5 w-8 rounded-full bg-blue-600 transition-opacity duration-150 dark:bg-blue-400 ${
                  active ? 'opacity-100' : 'opacity-0'
                }`}
              />
              <span
                className={`flex h-7 w-11 items-center justify-center rounded-xl transition-colors duration-150 ${
                  active
                    ? 'bg-blue-600/12 text-blue-600 dark:bg-blue-400/15 dark:text-blue-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="h-[19px] w-[19px]" strokeWidth={active ? 2.25 : 1.9} aria-hidden="true" />
              </span>
              <span
                className={`text-[11px] leading-none font-medium tracking-tight ${
                  active
                    ? 'text-blue-700 dark:text-blue-300'
                    : 'text-slate-500 dark:text-slate-400'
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
