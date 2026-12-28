import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Loader2,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  downloadAndVerifyApk,
  formatApkBytes,
  type AndroidReleaseMetadata,
  type InstalledAppInfo,
} from '../lib/appRelease';
import { triggerHaptic } from '../lib/capacitorBridge';

interface AppUpdateModalProps {
  open: boolean;
  installed: InstalledAppInfo;
  release: AndroidReleaseMetadata;
  onDismiss: () => void;
}

export function AppUpdateModal({ open, installed, release, onDismiss }: AppUpdateModalProps) {
  const [phase, setPhase] = useState<'idle' | 'downloading' | 'verifying' | 'done' | 'error'>('idle');
  const [percent, setPercent] = useState(0);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorText, setErrorText] = useState('');
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !release.mandatory && phase !== 'downloading') {
        onDismiss();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onDismiss, phase, release.mandatory]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const handleStartUpdate = useCallback(async () => {
    triggerHaptic('light');
    setErrorText('');
    setPercent(2);
    setPhase('downloading');
    setStatusMessage('Preparing verified update...');
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const result = await downloadAndVerifyApk({
        release,
        signal: controller.signal,
        useNativeInstaller: installed.isNativeAndroid,
        onProgress: (evt) => {
          setPercent(evt.percent);
          setStatusMessage(evt.message);
          if (evt.phase === 'verifying') setPhase('verifying');
          else if (evt.phase === 'downloading') setPhase('downloading');
        },
      });
      triggerHaptic('success');
      setPercent(100);
      setPhase('done');
      setStatusMessage(
        result.viaNativeInstaller
          ? 'Checksum & signing key verified! Confirm the update in Android’s installer popup.'
          : `${result.fileName} (${formatApkBytes(result.fileSizeBytes)}) verified and saved to Downloads.`,
      );
    } catch (err) {
      if (controller.signal.aborted) {
        setPhase('idle');
        setStatusMessage('');
        return;
      }
      setPhase('error');
      setErrorText(
        err instanceof Error ? err.message : 'Update download failed. Please retry.',
      );
    } finally {
      abortRef.current = null;
    }
  }, [installed.isNativeAndroid, release]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="conan-update-title"
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
    >
      <div className="conan-sheet-enter w-full max-w-md rounded-t-3xl border border-white/12 bg-[#0d0f14] px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-slate-100 shadow-2xl sm:rounded-3xl sm:p-6">
        <div aria-hidden="true" className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/20 sm:hidden" />
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src="/pwa-192x192.png"
              alt="CONAN AI"
              width={44}
              height={44}
              className="h-11 w-11 shrink-0 rounded-xl border border-indigo-400/35 bg-black object-cover"
            />
            <div>
              <h2 id="conan-update-title" className="font-display text-base font-semibold text-white">
                {release.mandatory ? 'Required Security Update' : 'Update Available'}
              </h2>
              <p className="text-xs text-slate-400">
                v{installed.versionName} → <span className="font-semibold text-indigo-300">v{release.versionName}</span>
                {release.fileSizeBytes > 0 ? ` · ${formatApkBytes(release.fileSizeBytes)}` : ''}
              </p>
            </div>
          </div>

          {!release.mandatory && phase !== 'downloading' && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss update notice"
              className="conan-press flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/10 text-slate-400 hover:border-white/25 hover:text-white"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        <p className="mt-3 text-xs leading-relaxed text-slate-300">
          {release.mandatory
            ? 'This update includes important security and compatibility fixes. Your chats, stars, and active pass remain untouched when updating.'
            : 'Install the latest CONAN AI update directly over your existing app. No need to uninstall — all your data stays intact.'}
        </p>

        <ul className="mt-3 space-y-1.5 rounded-2xl border border-white/8 bg-white/[0.03] p-3.5 text-xs text-slate-200">
          {release.releaseNotes.slice(0, 5).map((note, idx) => (
            <li key={idx} className="flex items-start gap-2">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-400" />
              <span>{note}</span>
            </li>
          ))}
        </ul>

        {(phase === 'downloading' || phase === 'verifying' || phase === 'done') && (
          <div className="mt-4 space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-slate-300">
              <span className="flex items-center gap-1.5">
                {phase === 'done' ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                ) : (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-400" aria-hidden="true" />
                )}
                <span>{statusMessage}</span>
              </span>
              <span className="font-mono-tabular font-semibold text-white">{percent}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-400 transition-[width] duration-200"
                style={{ width: `${percent}%` }}
              />
            </div>
          </div>
        )}

        {phase === 'error' && errorText && (
          <div className="conan-msg-enter mt-4 flex items-start gap-2 rounded-xl border border-rose-400/35 bg-rose-500/10 px-3 py-2.5 text-xs text-rose-100">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" aria-hidden="true" />
            <span>{errorText}</span>
          </div>
        )}

        <div className="mt-4 flex items-center gap-1.5 text-[11px] text-emerald-300/90">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>SHA-256 &amp; Android signature verified before install</span>
        </div>

        <div className="mt-5 flex flex-wrap gap-2.5">
          <button
            type="button"
            disabled={phase === 'downloading' || phase === 'verifying'}
            onClick={() => void handleStartUpdate()}
            className="conan-press inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-bold text-[#05070E] transition hover:bg-indigo-100 disabled:opacity-60"
          >
            {phase === 'downloading' || phase === 'verifying' ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Download className="h-4 w-4" aria-hidden="true" />
            )}
            <span>
              {phase === 'error'
                ? 'Retry Update'
                : phase === 'done'
                  ? 'Download Again'
                  : 'Download Update'}
            </span>
          </button>

          {!release.mandatory && phase !== 'downloading' && (
            <button
              type="button"
              onClick={onDismiss}
              className="conan-press inline-flex min-h-[44px] items-center justify-center rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2.5 text-xs font-medium text-slate-300 hover:border-white/25 hover:text-white"
            >
              Later
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
