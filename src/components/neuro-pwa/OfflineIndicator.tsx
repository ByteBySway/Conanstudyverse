import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-center justify-center gap-2 border-b border-amber-400/25 bg-amber-500/12 px-4 py-1.5 text-xs font-medium text-amber-200"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0" />
      <span>You are offline — saved chats and tutor lessons remain available.</span>
    </div>
  );
}
