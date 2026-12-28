import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  Download,
  ExternalLink,
  HardDrive,
  Laptop,
  Loader2,
  Lock,
  MoreVertical,
  RefreshCw,
  Share,
  ShieldCheck,
  Smartphone,
  Sparkles,
  WifiOff,
  XCircle,
} from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import {
  ANDROID_PACKAGE_ID,
  DEFAULT_APP_VERSION_CODE,
  DEFAULT_APP_VERSION_NAME,
  downloadAndVerifyApk,
  fetchLatestAndroidRelease,
  formatApkBytes,
  type AndroidReleaseMetadata,
} from '../../lib/appRelease';
import { triggerHaptic } from '../../lib/capacitorBridge';
import type { PublicPageView } from '../../lib/seo';
import { ConanNavbar } from '../ConanNavbar';
import { ConanSiteFooter } from '../ConanVisionFooter';

interface DownloadPageProps {
  isSignedIn: boolean;
  onNavigatePage: (view: PublicPageView) => void;
  onNavigateHomeSection: (sectionId: string) => void;
  onOpenWorkspace: () => void;
}

type DeviceTab = 'android' | 'ios' | 'desktop';
type DownloadPhase = 'idle' | 'downloading' | 'verifying' | 'ready' | 'completed' | 'error' | 'cancelled';

interface SetupStep {
  id: string;
  label: string;
  threshold: number;
}

const VERIFY_STEPS: SetupStep[] = [
  { id: 'connect', label: 'Connecting to verified HTTPS release', threshold: 10 },
  { id: 'download', label: 'Streaming signed APK binary', threshold: 90 },
  { id: 'checksum', label: 'Checking ZIP header, size & SHA-256', threshold: 96 },
  { id: 'saved', label: 'Saved to Downloads / My Files', threshold: 100 },
];

function detectInitialTab(): DeviceTab {
  if (typeof navigator === 'undefined') return 'android';
  const ua = navigator.userAgent.toLowerCase();
  if (/iphone|ipad|ipod/.test(ua)) return 'ios';
  if (/android/.test(ua)) return 'android';
  return 'desktop';
}

export function DownloadPage({
  isSignedIn,
  onNavigatePage,
  onNavigateHomeSection,
  onOpenWorkspace,
}: DownloadPageProps) {
  const {
    isInstallable,
    isInstalled,
    isNativeApp,
    isAndroid,
    isIOS,
    platformHint,
    promptInstall,
  } = usePWAInstall();

  const [release, setRelease] = useState<AndroidReleaseMetadata | null>(null);
  const [loadingRelease, setLoadingRelease] = useState(true);
  const [verifiedSha, setVerifiedSha] = useState('');

  const [activeTab, setActiveTab] = useState<DeviceTab>(() => detectInitialTab());
  const [phase, setPhase] = useState<DownloadPhase>('idle');
  const [progress, setProgress] = useState(0);
  const [statusText, setStatusText] = useState('');
  const [bytesText, setBytesText] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const abortRef = useRef<AbortController | null>(null);
  const progressSectionRef = useRef<HTMLDivElement>(null);

  const hasRealApk = Boolean(release?.apkAvailable);
  const displayVersion = release?.versionName || DEFAULT_APP_VERSION_NAME;
  const displayVersionCode = release?.versionCode || DEFAULT_APP_VERSION_CODE;

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const meta = await fetchLatestAndroidRelease();
        if (active) setRelease(meta);
      } finally {
        if (active) setLoadingRelease(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (isIOS) setActiveTab('ios');
    else if (isAndroid) setActiveTab('android');
  }, [isAndroid, isIOS]);

  const cleanupTimers = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => cleanupTimers();
  }, [cleanupTimers]);

  const deviceLabel = useMemo(() => {
    if (isNativeApp) return 'CONAN AI Android App';
    if (isAndroid) return 'Android Device Detected';
    if (isIOS) return 'iPhone / iPad Detected';
    return 'Desktop / Laptop Detected';
  }, [isAndroid, isIOS, isNativeApp]);

  const scrollToProgress = () => {
    progressSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const handleRealApkDownload = useCallback(async () => {
    if (!release || !release.apkAvailable) {
      setPhase('error');
      setErrorMessage(
        'No signed CONAN AI APK binary is currently published on this server. Use the instant Install App option below or upload your signed release.',
      );
      setStatusText('APK binary not published yet.');
      scrollToProgress();
      return;
    }

    triggerHaptic('light');
    cleanupTimers();
    setErrorMessage('');
    setVerifiedSha('');
    setPhase('downloading');
    setProgress(2);
    setBytesText('');
    setStatusText('Connecting to secure download server...');
    scrollToProgress();

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const result = await downloadAndVerifyApk({
        release,
        signal: controller.signal,
        useNativeInstaller: isNativeApp,
        onProgress: (evt) => {
          setProgress(evt.percent);
          setStatusText(evt.message);
          if (evt.totalBytes > 0) {
            setBytesText(`${formatApkBytes(evt.receivedBytes)} / ${formatApkBytes(evt.totalBytes)}`);
          } else if (evt.receivedBytes > 0) {
            setBytesText(`${formatApkBytes(evt.receivedBytes)} downloaded`);
          }
          if (evt.phase === 'verifying') setPhase('verifying');
          else if (evt.phase === 'downloading') setPhase('downloading');
        },
      });

      triggerHaptic('success');
      setProgress(100);
      setBytesText(`${formatApkBytes(result.fileSizeBytes)} verified`);
      setVerifiedSha(result.sha256);
      setPhase('completed');
      setStatusText(
        result.viaNativeInstaller
          ? 'Verified! Follow Android’s installer prompt to update without uninstalling.'
          : `${result.fileName} verified and saved! Open Downloads / My Files and tap to install.`,
      );
    } catch (err) {
      if (controller.signal.aborted) {
        setPhase('cancelled');
        setStatusText('Download cancelled. Tap Try Again to restart.');
        return;
      }
      setPhase('error');
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Could not download or verify the APK right now. Please retry.',
      );
      setStatusText('APK download failed verification or network check.');
    } finally {
      abortRef.current = null;
    }
  }, [cleanupTimers, isNativeApp, release]);

  const handlePrimaryStart = useCallback(() => {
    if (isInstalled || isNativeApp) {
      onOpenWorkspace();
      return;
    }
    if (hasRealApk) {
      void handleRealApkDownload();
      return;
    }
    if (isInstallable) {
      void promptInstall().then((outcome) => {
        if (outcome === 'accepted') {
          setPhase('completed');
          setProgress(100);
          setStatusText('CONAN AI installed! Open it from your home screen.');
        }
      });
      return;
    }
    scrollToProgress();
  }, [handleRealApkDownload, hasRealApk, isInstallable, isInstalled, isNativeApp, onOpenWorkspace, promptInstall]);

  const handleCancel = useCallback(() => {
    cleanupTimers();
    setPhase('cancelled');
    setStatusText('Download cancelled. You can restart anytime.');
  }, [cleanupTimers]);

  const handleTriggerBrowserInstall = useCallback(async () => {
    if (!isInstallable) return;
    const result = await promptInstall();
    if (result === 'accepted') {
      setPhase('completed');
      setProgress(100);
      setStatusText('CONAN AI has been installed! Open it from your home screen.');
    }
  }, [isInstallable, promptInstall]);

  const faqs = [
    {
      q: 'Is the CONAN AI Android app free?',
      a: 'Yes, downloading and installing CONAN AI is completely free. You get Guest Mode, Free Starter daily turns, and optional one-time UPI study passes starting at ₹4 with zero auto-debit.',
    },
    {
      q: 'Will my chats, stars, and active plan stay synced?',
      a: 'Yes. Sign in with the same Google account and all your saved chats, PDF uploads, generated explanation videos, stars, leaderboard badges, and active pass sync instantly.',
    },
    {
      q: 'Is this app safe to install on my phone?',
      a: 'Yes. CONAN AI uses HTTPS-only connections, stores zero server secret keys inside the app, never caches payment pages or auth tokens in the service worker, and requests only essential permissions.',
    },
    {
      q: 'Why does Chrome offer "Install App" right now?',
      a: 'CONAN AI supports instant Android installation directly from your browser with full-screen standalone mode and no address bar. A signed standalone APK link can also be attached anytime via your release build.',
    },
  ];

  const isBusy = phase === 'downloading' || phase === 'verifying';

  return (
    <div className="min-h-[100dvh] bg-[#010205] text-[#f5f7ff]">
      <ConanNavbar
        activeView="download"
        onNavigatePage={onNavigatePage}
        onNavigateToSection={onNavigateHomeSection}
        onOpenWorkspace={onOpenWorkspace}
        onOpenMotion={() => {
          window.history.pushState(null, '', '/motion');
          window.dispatchEvent(new PopStateEvent('popstate'));
          window.scrollTo({ top: 0, behavior: 'auto' });
        }}
        onOpenDownload={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        isSignedIn={isSignedIn}
      />

      <main className="pt-20 pb-20 sm:pt-24">
        {/* Background Glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-x-0 top-0 -z-0 h-[520px] bg-[radial-gradient(ellipse_60%_50%_at_50%_10%,rgba(99,102,241,0.18),rgba(56,189,248,0.06)_48%,transparent_75%)]"
        />

        <div className="relative z-10 mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
          {/* Back link */}
          <button
            type="button"
            onClick={() => onNavigatePage('home')}
            className="mb-6 inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2 text-xs font-medium text-slate-300 transition hover:border-white/25 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to Home</span>
          </button>

          {/* Hero Card */}
          <section className="overflow-hidden rounded-3xl border border-white/12 bg-gradient-to-b from-[#0b1022]/95 via-[#070b18]/98 to-[#05070E] p-6 shadow-[0_24px_80px_rgba(0,0,0,0.65)] sm:p-10">
            <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
              <div className="flex items-start gap-4 sm:gap-5">
                <img
                  src="/pwa-192x192.png"
                  alt="CONAN AI Android app icon"
                  width={76}
                  height={76}
                  className="h-16 w-16 shrink-0 rounded-2xl border border-indigo-400/35 bg-black object-cover shadow-[0_0_32px_rgba(99,102,241,0.3)] sm:h-20 sm:w-20"
                />
                <div className="min-w-0">
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-indigo-400/30 bg-indigo-500/12 px-3 py-1 text-[11px] font-semibold text-indigo-200">
                    <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{deviceLabel}</span>
                  </div>
                  <h1 className="font-display mt-3 text-2xl font-semibold tracking-tight text-white sm:text-4xl">
                    {isNativeApp ? 'CONAN AI Android App' : 'Download CONAN AI for Android'}
                  </h1>
                  <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-300 sm:text-base">
                    {isNativeApp
                      ? 'You are running the native CONAN AI Android app. Check for verified updates anytime — your chats, account, and active pass stay intact.'
                      : 'Your AI assistant, just one tap away. Full-screen app experience with instant chats, PDF uploads, video explanations, voice input, and secure UPI passes.'}
                  </p>
                  <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-400">
                    <span>Version {displayVersion} (code {displayVersionCode})</span>
                    <span>•</span>
                    <span className="font-mono text-[11px] text-slate-300">{ANDROID_PACKAGE_ID}</span>
                    {release?.fileSizeBytes ? (
                      <>
                        <span>•</span>
                        <span>{formatApkBytes(release.fileSizeBytes)}</span>
                      </>
                    ) : null}
                    <span>•</span>
                    <span className={hasRealApk ? 'text-emerald-300' : 'text-amber-300'}>
                      {loadingRelease
                        ? 'Checking release…'
                        : hasRealApk
                          ? 'Signed APK & SHA-256 Verified'
                          : 'PWA Ready · APK Upload Pending'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Primary Actions */}
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handlePrimaryStart}
                disabled={isBusy || loadingRelease}
                className="conan-press inline-flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-2xl bg-white px-7 py-3 text-sm font-bold text-[#05070E] shadow-[0_0_36px_rgba(124,107,242,0.35)] transition hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-65 sm:w-auto"
              >
                {isBusy || loadingRelease ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : isInstalled || isNativeApp ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                ) : (
                  <Download className="h-4 w-4" aria-hidden="true" />
                )}
                <span>
                  {isInstalled || isNativeApp
                    ? 'Already Installed — Open App'
                    : loadingRelease
                      ? 'Checking latest release...'
                      : isBusy
                        ? 'Downloading & Verifying APK...'
                        : hasRealApk
                          ? `Download CONAN AI APK (v${displayVersion})`
                          : isInstallable
                            ? 'Install CONAN AI App'
                            : 'View Android Setup Steps'}
                </span>
              </button>

              {!isInstalled && !isNativeApp && isInstallable && (
                <button
                  type="button"
                  onClick={() => void handleTriggerBrowserInstall()}
                  className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl border border-indigo-400/40 bg-indigo-500/15 px-6 py-3 text-sm font-semibold text-indigo-100 transition hover:bg-indigo-500/25 sm:w-auto"
                >
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  <span>Quick Install Now</span>
                </button>
              )}

              <button
                type="button"
                onClick={onOpenWorkspace}
                className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl border border-white/15 bg-white/[0.04] px-6 py-3 text-sm font-medium text-slate-200 transition hover:border-white/30 hover:text-white sm:w-auto"
              >
                <span>{isNativeApp ? 'Back to Chat' : 'Open in Browser'}</span>
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* Download / Setup Progress Panel */}
            <div
              ref={progressSectionRef}
              aria-live="polite"
              className="mt-7 rounded-2xl border border-white/10 bg-[#04060d]/90 p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  {phase === 'completed' || phase === 'ready' ? (
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" aria-hidden="true" />
                  ) : phase === 'error' || phase === 'cancelled' ? (
                    <XCircle className="h-5 w-5 shrink-0 text-amber-400" aria-hidden="true" />
                  ) : isBusy ? (
                    <Loader2 className="h-5 w-5 shrink-0 animate-spin text-indigo-400" aria-hidden="true" />
                  ) : (
                    <ShieldCheck className="h-5 w-5 shrink-0 text-indigo-300" aria-hidden="true" />
                  )}
                  <div>
                    <p className="text-sm font-semibold text-white">
                      {phase === 'idle'
                        ? hasRealApk
                          ? 'Ready to download CONAN AI APK'
                          : 'Ready to install CONAN AI'
                        : phase === 'downloading'
                          ? hasRealApk
                            ? 'Downloading package...'
                            : 'Preparing installation...'
                          : phase === 'verifying'
                            ? 'Verifying security...'
                            : phase === 'ready'
                              ? 'Ready to install!'
                              : phase === 'completed'
                                ? 'Done!'
                                : phase === 'cancelled'
                                  ? 'Cancelled'
                                  : 'Action needed'}
                    </p>
                    <p className="text-xs text-slate-400">
                      {statusText ||
                        (hasRealApk
                          ? 'Tap "Download Android APK" above to begin with live progress.'
                          : 'Tap "Download & Install for Android" above to verify compatibility and start setup.')}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  {bytesText && (
                    <span className="font-mono text-xs text-indigo-200">{bytesText}</span>
                  )}
                  <span className="font-mono text-sm font-bold text-white">{progress}%</span>
                </div>
              </div>

              {/* Progress Bar */}
              <div
                role="progressbar"
                aria-valuenow={progress}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Download and installation progress"
                className="mt-4 h-3 w-full overflow-hidden rounded-full bg-white/[0.08]"
              >
                <div
                  className={`h-full rounded-full transition-all duration-200 ${
                    phase === 'completed' || phase === 'ready'
                      ? 'bg-gradient-to-r from-emerald-500 to-teal-300'
                      : phase === 'error' || phase === 'cancelled'
                        ? 'bg-amber-400'
                        : 'bg-gradient-to-r from-indigo-500 via-blue-400 to-cyan-300'
                  }`}
                  style={{ width: `${progress}%` }}
                />
              </div>

              {/* Step Checklist */}
              <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {VERIFY_STEPS.map((step) => {
                  const done = progress >= step.threshold;
                  return (
                    <div
                      key={step.id}
                      className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-[11px] transition-colors ${
                        done
                          ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-100'
                          : 'border-white/8 bg-white/[0.02] text-slate-400'
                      }`}
                    >
                      <CheckCircle2
                        className={`h-3.5 w-3.5 shrink-0 ${
                          done ? 'text-emerald-400' : 'text-slate-600'
                        }`}
                        aria-hidden="true"
                      />
                      <span className="leading-tight">{step.label}</span>
                    </div>
                  );
                })}
              </div>

              {verifiedSha && (
                <div className="mt-3 rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-3 py-2 text-[11px] text-emerald-100">
                  <span className="font-semibold">SHA-256 Verified:</span>{' '}
                  <code className="break-all font-mono text-emerald-200">{verifiedSha}</code>
                </div>
              )}

              {phase === 'completed' && hasRealApk && (
                <div className="mt-3 rounded-xl border border-indigo-400/25 bg-indigo-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-indigo-100">
                  <strong>How to install:</strong> Open <strong>Downloads / My Files</strong> on your Android phone,
                  tap <strong>{release?.apkFileName}</strong>, and follow Android’s normal installer prompt. If Android
                  asks to allow installation from your browser or file manager, toggle <em>Allow from this source</em> once
                  and return to tap <strong>Install / Update</strong>. Your chats and login remain intact.
                </div>
              )}

              {errorMessage && (
                <p className="mt-3 rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                  {errorMessage}
                </p>
              )}

              {/* Contextual controls */}
              <div className="mt-4 flex flex-wrap items-center gap-2.5">
                {isBusy && (
                  <button
                    type="button"
                    onClick={handleCancel}
                    className="conan-press inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/15 px-3.5 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-white/10 hover:text-white"
                  >
                    <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Cancel</span>
                  </button>
                )}

                {(phase === 'error' || phase === 'cancelled') && (
                  <button
                    type="button"
                    onClick={() => void handleRealApkDownload()}
                    className="conan-press inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-white px-4 py-1.5 text-xs font-semibold text-[#05070E] transition hover:bg-indigo-100"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Try Again</span>
                  </button>
                )}

                {!loadingRelease && !hasRealApk && (
                  <div className="w-full rounded-xl border border-amber-400/25 bg-amber-500/10 px-3.5 py-3 text-xs leading-relaxed text-amber-100">
                    <strong>APK binary not uploaded yet:</strong> This server does not fake a download. Publish your
                    signed <code className="text-amber-50">{`CONAN-AI-v${displayVersion}.apk`}</code> to trusted HTTPS
                    storage and configure <code className="text-amber-50">CONAN_APK_DOWNLOAD_URL</code>,{' '}
                    <code className="text-amber-50">CONAN_APK_SHA256</code>, and{' '}
                    <code className="text-amber-50">CONAN_APK_SIZE_BYTES</code> (or use the admin release API). Meanwhile,
                    Android Chrome users can install CONAN AI directly via{' '}
                    {isInstallable ? (
                      <button
                        type="button"
                        onClick={() => void handleTriggerBrowserInstall()}
                        className="underline font-semibold text-white hover:text-amber-200"
                      >
                        Quick Install App
                      </button>
                    ) : (
                      <span>
                        menu <MoreVertical className="inline h-3.5 w-3.5" aria-hidden="true" /> →{' '}
                        <strong>Install app</strong>
                      </span>
                    )}
                    .
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Device Guide Tabs (Mobile & All Other Devices) */}
          <section className="mt-12" aria-labelledby="device-guides-heading">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2
                  id="device-guides-heading"
                  className="font-display text-xl font-semibold text-white sm:text-2xl"
                >
                  Install on any device
                </h2>
                <p className="mt-1 text-sm text-slate-400">
                  Choose your device for clear, step-by-step setup instructions.
                </p>
              </div>

              <div
                role="tablist"
                aria-label="Device platform instructions"
                className="inline-flex rounded-2xl border border-white/10 bg-[#070b16] p-1"
              >
                {(
                  [
                    { id: 'android', label: 'Android', Icon: Smartphone },
                    { id: 'ios', label: 'iPhone / iPad', Icon: Smartphone },
                    { id: 'desktop', label: 'PC / Mac', Icon: Laptop },
                  ] as const
                ).map(({ id, label, Icon }) => {
                  const selected = activeTab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setActiveTab(id)}
                      className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition sm:px-4 ${
                        selected
                          ? 'bg-white text-[#05070E] shadow-sm'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span className="whitespace-nowrap">{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-5 rounded-3xl border border-white/10 bg-[#060914] p-6 sm:p-8">
              {activeTab === 'android' && (
                <div className="grid gap-6 md:grid-cols-2">
                  <div className="space-y-3">
                    <h3 className="text-base font-semibold text-white">
                      Android Chrome / Edge / Samsung Internet
                    </h3>
                    <ol className="space-y-3 text-sm text-slate-300">
                      <li className="flex gap-3">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-500/20 text-xs font-bold text-indigo-300">
                          1
                        </span>
                        <span>
                          Tap <strong className="text-white">Download &amp; Install for Android</strong>{' '}
                          at the top of this page.
                        </span>
                      </li>
                      <li className="flex gap-3">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-500/20 text-xs font-bold text-indigo-300">
                          2
                        </span>
                        <span>
                          When prompted, tap <strong className="text-white">Install</strong> — or
                          open the browser menu{' '}
                          <MoreVertical className="inline h-4 w-4 text-indigo-300" aria-hidden="true" />{' '}
                          and choose <strong className="text-white">Add to Home screen</strong>.
                        </span>
                      </li>
                      <li className="flex gap-3">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-500/20 text-xs font-bold text-indigo-300">
                          3
                        </span>
                        <span>
                          Open <strong className="text-white">CONAN AI</strong> from your app drawer
                          with full-screen mode and no browser bar.
                        </span>
                      </li>
                    </ol>
                  </div>

                  <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-5">
                    <h4 className="text-sm font-semibold text-white">Using a standalone APK?</h4>
                    <p className="mt-2 text-xs leading-relaxed text-slate-400">
                      If you downloaded the `.apk` file directly from the official CONAN AI release
                      link, tap it in your <strong className="text-slate-200">Downloads</strong>{' '}
                      folder and allow installation from your browser if Android asks once.
                    </p>
                    <p className="mt-3 text-xs leading-relaxed text-slate-400">
                      Only install CONAN AI from{' '}
                      <span className="font-mono text-indigo-300">conanstudy.co.in</span> or your
                      official release channel.
                    </p>
                  </div>
                </div>
              )}

              {activeTab === 'ios' && (
                <div className="space-y-4">
                  <h3 className="text-base font-semibold text-white">iPhone &amp; iPad (Safari)</h3>
                  <ol className="grid gap-3 text-sm text-slate-300 sm:grid-cols-3">
                    <li className="rounded-2xl border border-white/8 bg-white/[0.03] p-4">
                      <span className="text-xs font-bold text-indigo-300">Step 1</span>
                      <p className="mt-1.5">
                        Open <strong className="text-white">conanstudy.co.in</strong> in Safari and
                        tap the <Share className="inline h-4 w-4 text-indigo-300" aria-hidden="true" />{' '}
                        <strong className="text-white">Share</strong> icon.
                      </p>
                    </li>
                    <li className="rounded-2xl border border-white/8 bg-white/[0.03] p-4">
                      <span className="text-xs font-bold text-indigo-300">Step 2</span>
                      <p className="mt-1.5">
                        Scroll down and select{' '}
                        <strong className="text-white">Add to Home Screen</strong>.
                      </p>
                    </li>
                    <li className="rounded-2xl border border-white/8 bg-white/[0.03] p-4">
                      <span className="text-xs font-bold text-indigo-300">Step 3</span>
                      <p className="mt-1.5">
                        Tap <strong className="text-white">Add</strong> to place the CONAN AI icon
                        right on your home screen.
                      </p>
                    </li>
                  </ol>
                </div>
              )}

              {activeTab === 'desktop' && (
                <div className="grid gap-6 md:grid-cols-2">
                  <div className="space-y-3">
                    <h3 className="text-base font-semibold text-white">
                      Windows, macOS &amp; Linux (Chrome / Edge / Brave)
                    </h3>
                    <ol className="space-y-3 text-sm text-slate-300">
                      <li className="flex gap-3">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-500/20 text-xs font-bold text-indigo-300">
                          1
                        </span>
                        <span>
                          Click the <strong className="text-white">Install icon</strong> inside the
                          browser address bar (or tap the Install button above).
                        </span>
                      </li>
                      <li className="flex gap-3">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-500/20 text-xs font-bold text-indigo-300">
                          2
                        </span>
                        <span>
                          Confirm <strong className="text-white">Install</strong> to add CONAN AI as
                          a standalone desktop app window.
                        </span>
                      </li>
                    </ol>
                  </div>
                  <div className="flex flex-col justify-center rounded-2xl border border-white/8 bg-white/[0.03] p-5">
                    <p className="text-sm font-semibold text-white">Prefer the web workspace?</p>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                      Every feature — AI chat, PDF upload, video studio, quizzes, and UPI billing —
                      runs seamlessly in your desktop browser without installing anything.
                    </p>
                    <button
                      type="button"
                      onClick={onOpenWorkspace}
                      className="mt-4 inline-flex min-h-[42px] w-fit items-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-bold text-[#05070E] transition hover:bg-indigo-100"
                    >
                      <span>Open CONAN AI Web</span>
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Key Features & Requirements */}
          <section className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                Icon: Lock,
                title: 'HTTPS & Private',
                desc: 'Auth tokens, chats, and payment pages are never cached by the service worker.',
              },
              {
                Icon: WifiOff,
                title: 'Offline Ready Shell',
                desc: 'Clean offline fallback screen automatically reconnects when signal returns.',
              },
              {
                Icon: HardDrive,
                title: 'Lightweight App',
                desc: 'Fast startup with low storage usage, smooth even on budget Android phones.',
              },
              {
                Icon: ShieldCheck,
                title: 'UPI App Safe',
                desc: 'Opens Google Pay and PhonePe securely with zero stored payment secrets.',
              },
            ].map(({ Icon, title, desc }) => (
              <div
                key={title}
                className="rounded-2xl border border-white/10 bg-[#060914] p-5"
              >
                <Icon className="h-5 w-5 text-indigo-300" aria-hidden="true" />
                <h3 className="mt-3 text-sm font-semibold text-white">{title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{desc}</p>
              </div>
            ))}
          </section>

          {/* System Requirements Table */}
          <section className="mt-12 rounded-3xl border border-white/10 bg-[#060914] p-6 sm:p-8">
            <h2 className="font-display text-lg font-semibold text-white">System requirements</h2>
            <div className="mt-4 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-white/8 bg-white/[0.02] p-3.5">
                <p className="text-slate-400">Android</p>
                <p className="mt-1 font-semibold text-white">Android 8.0 or newer</p>
              </div>
              <div className="rounded-xl border border-white/8 bg-white/[0.02] p-3.5">
                <p className="text-slate-400">iPhone / iPad</p>
                <p className="mt-1 font-semibold text-white">iOS 15.0+ (Safari)</p>
              </div>
              <div className="rounded-xl border border-white/8 bg-white/[0.02] p-3.5">
                <p className="text-slate-400">Desktop</p>
                <p className="mt-1 font-semibold text-white">Chrome, Edge, Brave, Firefox</p>
              </div>
              <div className="rounded-xl border border-white/8 bg-white/[0.02] p-3.5">
                <p className="text-slate-400">Storage &amp; Network</p>
                <p className="mt-1 font-semibold text-white">~5 MB · Internet for AI sync</p>
              </div>
            </div>
          </section>

          {/* Quick FAQs */}
          <section className="mt-12" aria-labelledby="download-faq-heading">
            <h2
              id="download-faq-heading"
              className="font-display text-xl font-semibold text-white sm:text-2xl"
            >
              Frequently asked questions
            </h2>
            <div className="mt-4 space-y-2.5">
              {faqs.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div
                    key={item.q}
                    className="overflow-hidden rounded-2xl border border-white/10 bg-[#060914]"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      aria-expanded={isOpen}
                      className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-medium text-white hover:bg-white/[0.03]"
                    >
                      <span>{item.q}</span>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                    {isOpen && (
                      <div className="border-t border-white/8 px-5 py-3.5 text-xs leading-relaxed text-slate-300">
                        {item.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </main>

      <ConanSiteFooter
        onNavigatePage={onNavigatePage}
        onNavigateHomeSection={onNavigateHomeSection}
        onOpenWorkspace={onOpenWorkspace}
      />
    </div>
  );
}
