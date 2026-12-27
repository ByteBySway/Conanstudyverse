import { useEffect, useRef, useState } from 'react';
import { Wifi, WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  const [showReconnected, setShowReconnected] = useState(false);
  const wasOfflineRef = useRef(false);

  useEffect(() => {
    if (!isOnline) {
      wasOfflineRef.current = true;
      setShowReconnected(false);
      return;
    }
    if (wasOfflineRef.current) {
      wasOfflineRef.current = false;
      setShowReconnected(true);
      const timer = window.setTimeout(() => setShowReconnected(false), 3000);
      return () => window.clearTimeout(timer);
    }
  }, [isOnline]);

  if (isOnline && !showReconnected) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`pointer-events-none fixed top-[calc(env(safe-area-inset-top)+0.75rem)] left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full border px-4 py-2 text-xs font-medium shadow-xl backdrop-blur-md transition-colors ${
        isOnline
          ? 'border-emerald-400/35 bg-emerald-950/90 text-emerald-100'
          : 'border-amber-400/35 bg-amber-950/95 text-amber-100'
      }`}
    >
      {isOnline ? (
        <>
          <Wifi className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
          <span>Back online — synced</span>
        </>
      ) : (
        <>
          <WifiOff className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
          <span>You are offline — reconnect to send doubts or sync</span>
        </>
      )}
    </div>
  );
}
