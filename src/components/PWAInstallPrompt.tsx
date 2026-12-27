import { useEffect, useState } from 'react';
import { CheckCircle2, Download, MoreVertical, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall, type InstallPlatformHint } from '../hooks/usePWAInstall';

function InstallInstructionsModal({
  open,
  hint,
  onClose,
}: {
  open: boolean;
  hint: InstallPlatformHint;
  onClose: () => void;
}) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/75 p-4 backdrop-blur-sm sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="conan-install-guide-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-2xl border border-white/12 bg-[#0a0f1f] p-5 text-[#f5f7ff] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <img
              src="/pwa-192x192.png"
              alt="CONAN AI"
              className="h-10 w-10 rounded-xl border border-indigo-400/30"
            />
            <div>
              <h2 id="conan-install-guide-title" className="text-sm font-semibold text-white">
                Install CONAN AI
              </h2>
              <p className="text-xs text-slate-400">Your AI assistant, just one tap away.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close install instructions"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 space-y-3 text-xs leading-relaxed text-slate-300">
          {hint === 'ios-safari' ? (
            <ol className="space-y-2.5 rounded-xl border border-white/8 bg-white/[0.03] p-3.5">
              <li className="flex items-start gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-500/20 font-semibold text-indigo-300">
                  1
                </span>
                <span>
                  Tap the <Share className="inline h-3.5 w-3.5 text-indigo-300" aria-hidden="true" />{' '}
                  <strong className="text-white">Share</strong> button in Safari.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-500/20 font-semibold text-indigo-300">
                  2
                </span>
                <span>
                  Scroll down and tap <strong className="text-white">Add to Home Screen</strong>.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-500/20 font-semibold text-indigo-300">
                  3
                </span>
                <span>
                  Tap <strong className="text-white">Add</strong> to launch CONAN AI full screen.
                </span>
              </li>
            </ol>
          ) : hint === 'android-firefox' ? (
            <ol className="space-y-2.5 rounded-xl border border-white/8 bg-white/[0.03] p-3.5">
              <li className="flex items-start gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-500/20 font-semibold text-indigo-300">
                  1
                </span>
                <span>
                  Tap the{' '}
                  <MoreVertical className="inline h-3.5 w-3.5 text-indigo-300" aria-hidden="true" />{' '}
                  browser menu button.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-500/20 font-semibold text-indigo-300">
                  2
                </span>
                <span>
                  Tap <strong className="text-white">Install</strong> or{' '}
                  <strong className="text-white">Add to Home screen</strong>.
                </span>
              </li>
            </ol>
          ) : (
            <ol className="space-y-2.5 rounded-xl border border-white/8 bg-white/[0.03] p-3.5">
              <li className="flex items-start gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-500/20 font-semibold text-indigo-300">
                  1
                </span>
                <span>
                  Open your browser menu{' '}
                  <MoreVertical className="inline h-3.5 w-3.5 text-indigo-300" aria-hidden="true" />{' '}
                  (Chrome, Edge, or Samsung Internet).
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-500/20 font-semibold text-indigo-300">
                  2
                </span>
                <span>
                  Select <strong className="text-white">Install app</strong> or{' '}
                  <strong className="text-white">Add to Home screen</strong>.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-500/20 font-semibold text-indigo-300">
                  3
                </span>
                <span>Confirm to launch CONAN AI like a native Android app with no address bar.</span>
              </li>
            </ol>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-4 w-full rounded-xl bg-white py-2.5 text-xs font-semibold text-[#05070E] transition hover:bg-indigo-100"
        >
          Got it
        </button>
      </div>
    </div>
  );
}

/**
 * Floating non-intrusive Android/mobile installation prompt.
 * Respects dismissal cooldown so users are not repeatedly interrupted.
 */
export function PWAInstallPrompt() {
  const {
    isInstallable,
    isInstalled,
    isNativeApp,
    isDismissed,
    isInstalling,
    isAndroid,
    isIOS,
    platformHint,
    promptInstall,
    dismissPrompt,
  } = usePWAInstall();

  const [readyToShow, setReadyToShow] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [justInstalled, setJustInstalled] = useState(false);

  // Brief delay so initial landing/workspace paint stays calm
  useEffect(() => {
    const timer = window.setTimeout(() => setReadyToShow(true), 2200);
    return () => window.clearTimeout(timer);
  }, []);

  if (isNativeApp) return null;

  if (justInstalled) {
    return (
      <div
        role="status"
        className="fixed right-4 bottom-[calc(env(safe-area-inset-bottom)+1rem)] z-40 flex max-w-xs items-center gap-2.5 rounded-2xl border border-emerald-400/30 bg-[#081512]/95 px-4 py-3 text-xs text-emerald-100 shadow-2xl backdrop-blur-xl"
      >
        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
        <span>CONAN AI installed! Launch it anytime from your home screen.</span>
      </div>
    );
  }

  const shouldOfferBanner =
    readyToShow && !isInstalled && !isDismissed && (isInstallable || isAndroid || isIOS);

  if (!shouldOfferBanner && !showGuide) return null;

  const handleInstallClick = async () => {
    if (isInstallable) {
      const outcome = await promptInstall();
      if (outcome === 'accepted') {
        setJustInstalled(true);
        window.setTimeout(() => setJustInstalled(false), 4500);
      }
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      {shouldOfferBanner && (
        <aside
          aria-label="Install CONAN AI"
          className="fixed right-3 bottom-[calc(env(safe-area-inset-bottom)+0.75rem)] left-3 z-40 mx-auto max-w-md rounded-2xl border border-indigo-400/28 bg-[#080d1d]/95 p-3.5 text-[#f5f7ff] shadow-[0_20px_50px_rgba(0,0,0,0.65)] backdrop-blur-xl sm:right-4 sm:left-auto sm:w-[360px]"
        >
          <div className="flex items-start gap-3">
            <img
              src="/pwa-192x192.png"
              alt="CONAN AI app icon"
              width={44}
              height={44}
              className="h-11 w-11 shrink-0 rounded-xl border border-indigo-400/30 bg-black object-cover"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold leading-tight text-white">
                    Install CONAN AI
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-300">
                    Your AI assistant, just one tap away.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={dismissPrompt}
                  aria-label="Not now"
                  className="-mt-1 -mr-1 rounded-lg p-1 text-slate-400 transition hover:bg-white/10 hover:text-white"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleInstallClick}
                  disabled={isInstalling}
                  className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl bg-white px-4 py-1.5 text-xs font-semibold text-[#05070E] transition hover:bg-indigo-100 disabled:opacity-60"
                >
                  {isInstallable ? (
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{isInstalling ? 'Installing...' : 'Install App'}</span>
                </button>
                <button
                  type="button"
                  onClick={dismissPrompt}
                  className="inline-flex min-h-[38px] items-center justify-center rounded-xl border border-white/12 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-white/8 hover:text-white"
                >
                  Not now
                </button>
              </div>
            </div>
          </div>
        </aside>
      )}

      <InstallInstructionsModal
        open={showGuide}
        hint={platformHint}
        onClose={() => setShowGuide(false)}
      />
    </>
  );
}

/**
 * Compact on-demand install button for menus and workspace headers.
 * Displays status if already installed, and hides inside the native Android APK.
 */
export function PWAInstallButton({
  className = '',
  compact = false,
}: {
  className?: string;
  compact?: boolean;
}) {
  const { isInstallable, isInstalled, isNativeApp, isInstalling, platformHint, promptInstall } =
    usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isNativeApp) return null;

  if (isInstalled) {
    if (compact) return null;
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-300 ${className}`}
      >
        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
        <span>App Installed</span>
      </span>
    );
  }

  const handleClick = async () => {
    if (isInstallable) {
      await promptInstall();
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        disabled={isInstalling}
        className={
          className ||
          'inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-indigo-400/35 bg-indigo-500/12 px-3.5 py-2 text-xs font-semibold text-indigo-100 transition hover:bg-indigo-500/22 disabled:opacity-60'
        }
      >
        <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{isInstalling ? 'Installing...' : compact ? 'Install' : 'Install App'}</span>
      </button>

      <InstallInstructionsModal
        open={showGuide}
        hint={platformHint}
        onClose={() => setShowGuide(false)}
      />
    </>
  );
}
