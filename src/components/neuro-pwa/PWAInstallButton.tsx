import { Download, Share, X } from 'lucide-react';
import { useState } from 'react';
import { usePWAInstall } from '../../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  className?: string;
}

export function PWAInstallButton({ compact = false, className = '' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, promptInstall } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  // Show direct install prompt when supported, or iOS Add-to-Home-Screen guide on Safari
  if (!isInstallable && !isIOS) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          if (isInstallable) {
            void promptInstall();
          } else {
            setShowIOSGuide(true);
          }
        }}
        className={`inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[#2E7DFF]/45 bg-[#2E7DFF]/15 text-[#F5F7FF] transition hover:border-[#2E7DFF]/75 hover:bg-[#2E7DFF]/25 ${
          compact ? 'px-3 py-1.5 text-xs font-medium' : 'px-4 py-2.5 text-sm font-semibold'
        } ${className}`}
      >
        {isInstallable ? <Download className="h-3.5 w-3.5 shrink-0" /> : <Share className="h-3.5 w-3.5 shrink-0" />}
        <span>Install App</span>
      </button>

      {showIOSGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#05070E]/80 px-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-white/15 bg-[#0B1021] p-5 text-[#F5F7FF] shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold">Install CONAN NEURO</h3>
                <p className="mt-1 text-xs text-slate-400">
                  Add to your iPhone or iPad Home Screen for full-screen standalone access.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                aria-label="Close install instructions"
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <ol className="mt-4 space-y-2.5 text-sm text-slate-200">
              <li className="flex items-center gap-2.5">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#2E7DFF]/20 text-xs font-semibold text-[#60A5FA]">
                  1
                </span>
                <span>
                  Tap the <strong>Share</strong> icon in Safari&apos;s toolbar.
                </span>
              </li>
              <li className="flex items-center gap-2.5">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#2E7DFF]/20 text-xs font-semibold text-[#60A5FA]">
                  2
                </span>
                <span>
                  Scroll down and tap <strong>Add to Home Screen</strong>.
                </span>
              </li>
              <li className="flex items-center gap-2.5">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#2E7DFF]/20 text-xs font-semibold text-[#60A5FA]">
                  3
                </span>
                <span>
                  Tap <strong>Add</strong> to launch CONAN NEURO like a native app.
                </span>
              </li>
            </ol>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-5 w-full rounded-xl bg-[#2E7DFF] py-2.5 text-sm font-semibold text-white transition hover:bg-[#3B82F6]"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
