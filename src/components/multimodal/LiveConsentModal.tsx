import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Lock,
  Mic,
  Monitor,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type {
  BrowserCapabilities,
  CaptureSourceKind,
  LiveLanguageCode,
  MediaPermissionState,
} from '../../lib/multimodal/types';

interface LiveConsentModalProps {
  open: boolean;
  capabilities: BrowserCapabilities;
  initialSource: CaptureSourceKind;
  initialLanguage: LiveLanguageCode;
  micPermission: MediaPermissionState;
  screenPermission: MediaPermissionState;
  cameraPermission: MediaPermissionState;
  onCancel: () => void;
  onRequestMicOnly: () => void;
  onConfirm: (opts: {
    sourceKind: CaptureSourceKind;
    language: LiveLanguageCode;
    proactiveVision: boolean;
    enableMic: boolean;
  }) => void;
}

const LANGUAGES: Array<{ id: LiveLanguageCode; label: string }> = [
  { id: 'hinglish', label: 'Hinglish' },
  { id: 'en-IN', label: 'English' },
  { id: 'hi-IN', label: 'हिन्दी' },
];

function shortPermLabel(state: MediaPermissionState): string {
  switch (state) {
    case 'granted':
      return 'Allowed';
    case 'requesting':
      return 'Waiting…';
    case 'denied':
      return 'Denied';
    case 'dismissed':
      return 'Dismissed';
    case 'unavailable':
      return 'Not found';
    case 'in_use':
      return 'In use';
    case 'insecure_context':
      return 'Needs HTTPS';
    case 'policy_blocked':
      return 'Blocked by policy';
    case 'unsupported':
      return 'Unsupported';
    case 'prompt':
      return 'Will ask';
    case 'error':
      return 'Error';
    default:
      return 'Ready';
  }
}

function permToneClass(state: MediaPermissionState): string {
  if (state === 'granted') {
    return 'text-emerald-600 dark:text-emerald-400';
  }
  if (
    state === 'denied' ||
    state === 'insecure_context' ||
    state === 'policy_blocked' ||
    state === 'unsupported' ||
    state === 'error'
  ) {
    return 'text-rose-600 dark:text-rose-400';
  }
  if (state === 'dismissed' || state === 'in_use' || state === 'unavailable' || state === 'requesting') {
    return 'text-amber-600 dark:text-amber-400';
  }
  return 'text-zinc-500 dark:text-zinc-400';
}

export function LiveConsentModal({
  open,
  capabilities,
  initialSource,
  initialLanguage,
  micPermission,
  screenPermission,
  cameraPermission,
  onCancel,
  onRequestMicOnly,
  onConfirm,
}: LiveConsentModalProps) {
  const [sourceKind, setSourceKind] = useState<CaptureSourceKind>(initialSource);
  const [language, setLanguage] = useState<LiveLanguageCode>(initialLanguage);
  const [proactiveVision, setProactiveVision] = useState(true);
  const [enableMic, setEnableMic] = useState(true);
  const [acknowledged, setAcknowledged] = useState(false);

  useEffect(() => {
    if (open) {
      setSourceKind(initialSource);
    }
  }, [initialSource, open]);

  if (!open) return null;

  const screenBlockedByPolicy = capabilities.displayCapturePolicyAllowed === false;
  const cameraBlockedByPolicy = capabilities.cameraPolicyAllowed === false;
  const micBlockedByPolicy = capabilities.micPolicyAllowed === false;

  const screenDisabled = !capabilities.supportsDisplayCapture || screenBlockedByPolicy;
  const cameraDisabled = !capabilities.supportsCamera || cameraBlockedByPolicy;
  const selectedVisualBlocked =
    !capabilities.isSecureContext ||
    (sourceKind === 'screen' ? screenDisabled : cameraDisabled);
  const selectedVisualState = sourceKind === 'screen' ? screenPermission : cameraPermission;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="live-consent-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-zinc-200 bg-white p-6 text-zinc-900 shadow-2xl dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-100">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600/12 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <div>
              <h2 id="live-consent-title" className="text-base font-semibold">
                Start Live Screen &amp; Voice Session
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Browser permissions are requested only when you click below.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close consent dialog"
            className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 space-y-4">
          {/* Insecure Context / Permissions-Policy Blocker */}
          {!capabilities.isSecureContext && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-200">
              <Lock className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-semibold">Insecure connection ({capabilities.protocol || 'HTTP'})</p>
                <p className="mt-0.5 text-[11px] opacity-90">
                  Chrome blocks microphone, camera, and screen sharing unless the page is opened over
                  HTTPS or localhost.
                </p>
              </div>
            </div>
          )}

          {capabilities.isSecureContext &&
            capabilities.isInIframe &&
            (screenBlockedByPolicy || micBlockedByPolicy || cameraBlockedByPolicy) && (
              <div className="flex items-start gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <p className="font-semibold">Blocked by embedded preview policy</p>
                  <p className="mt-0.5 text-[11px] opacity-90">
                    The outer frame does not allow{' '}
                    {[
                      screenBlockedByPolicy ? 'display-capture' : null,
                      cameraBlockedByPolicy ? 'camera' : null,
                      micBlockedByPolicy ? 'microphone' : null,
                    ]
                      .filter(Boolean)
                      .join(', ')}
                    . Open this app directly in its own Chrome desktop tab.
                  </p>
                </div>
              </div>
            )}

          {/* Passive Permission Status Summary */}
          <div className="grid grid-cols-3 gap-2 rounded-xl border border-zinc-200 bg-zinc-50/80 p-2.5 text-[11px] dark:border-zinc-800 dark:bg-zinc-900/60">
            <div className="flex flex-col gap-0.5">
              <span className="text-zinc-500 dark:text-zinc-400">Connection</span>
              <span
                className={`inline-flex items-center gap-1 font-semibold ${
                  capabilities.isSecureContext
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {capabilities.isSecureContext ? (
                  <CheckCircle2 className="h-3 w-3" />
                ) : (
                  <AlertTriangle className="h-3 w-3" />
                )}
                {capabilities.isSecureContext ? 'Secure' : 'Insecure'}
              </span>
            </div>
            <div className="flex flex-col gap-0.5">
              <span className="text-zinc-500 dark:text-zinc-400">
                {sourceKind === 'screen' ? 'Screen' : 'Camera'}
              </span>
              <span className={`font-semibold ${permToneClass(selectedVisualState)}`}>
                {shortPermLabel(selectedVisualState)}
              </span>
            </div>
            <div className="flex flex-col gap-0.5">
              <span className="text-zinc-500 dark:text-zinc-400">Microphone</span>
              <span className={`font-semibold ${permToneClass(micPermission)}`}>
                {shortPermLabel(micPermission)}
              </span>
            </div>
          </div>

          {/* Source Selector */}
          <div>
            <p className="mb-2 text-xs font-medium text-zinc-600 dark:text-zinc-300">
              Choose visual input
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                disabled={screenDisabled}
                onClick={() => setSourceKind('screen')}
                className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition-colors ${
                  sourceKind === 'screen' && !screenDisabled
                    ? 'border-blue-500 bg-blue-500/8'
                    : 'border-zinc-200 hover:border-zinc-300 dark:border-zinc-800 dark:hover:border-zinc-700'
                } ${screenDisabled ? 'cursor-not-allowed opacity-50' : ''}`}
              >
                <Monitor className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
                <div>
                  <p className="text-xs font-semibold">Desktop Screen</p>
                  <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                    {screenBlockedByPolicy
                      ? 'Blocked by Permissions Policy'
                      : !capabilities.supportsDisplayCapture
                        ? 'Unavailable in this browser'
                        : 'Share one window, tab, or screen'}
                  </p>
                </div>
              </button>

              <button
                type="button"
                disabled={cameraDisabled}
                onClick={() => setSourceKind('camera')}
                className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition-colors ${
                  sourceKind === 'camera' && !cameraDisabled
                    ? 'border-blue-500 bg-blue-500/8'
                    : 'border-zinc-200 hover:border-zinc-300 dark:border-zinc-800 dark:hover:border-zinc-700'
                } ${cameraDisabled ? 'cursor-not-allowed opacity-50' : ''}`}
              >
                <Camera className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
                <div>
                  <p className="text-xs font-semibold">Live Camera</p>
                  <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                    {cameraBlockedByPolicy
                      ? 'Blocked by Permissions Policy'
                      : !capabilities.supportsCamera
                        ? 'Unavailable in this browser'
                        : 'Point at notebooks, books, or boards'}
                  </p>
                </div>
              </button>
            </div>
          </div>

          {/* Language */}
          <div>
            <p className="mb-2 text-xs font-medium text-zinc-600 dark:text-zinc-300">
              Spoken language
            </p>
            <div className="flex gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 p-1 dark:border-zinc-800 dark:bg-zinc-900">
              {LANGUAGES.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => setLanguage(l.id)}
                  className={`flex-1 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    language === l.id
                      ? 'bg-blue-600 text-white'
                      : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                  }`}
                >
                  {l.label}
                </button>
              ))}
            </div>
          </div>

          {/* Toggles */}
          <div className="space-y-2.5 rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 text-xs dark:border-zinc-800 dark:bg-zinc-900/50">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="font-medium text-zinc-800 dark:text-zinc-200">Two-way live microphone</p>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Speak naturally and interrupt the AI anytime.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {enableMic && micPermission !== 'granted' && capabilities.supportsMicrophone && !micBlockedByPolicy && (
                  <button
                    type="button"
                    onClick={onRequestMicOnly}
                    className="inline-flex items-center gap-1 rounded-lg border border-blue-500/40 bg-blue-500/10 px-2 py-1 text-[11px] font-medium text-blue-600 hover:bg-blue-500/20 dark:text-blue-400"
                  >
                    <Mic className="h-3 w-3" />
                    Allow Mic
                  </button>
                )}
                <input
                  type="checkbox"
                  checked={enableMic}
                  disabled={micBlockedByPolicy || !capabilities.supportsMicrophone}
                  onChange={(e) => setEnableMic(e.target.checked)}
                  className="h-4 w-4 accent-blue-600"
                  aria-label="Enable two-way live microphone"
                />
              </div>
            </div>

            <label className="flex cursor-pointer items-center justify-between gap-3 border-t border-zinc-200 pt-2.5 dark:border-zinc-800">
              <div>
                <p className="font-medium text-zinc-800 dark:text-zinc-200">Adaptive screen updates</p>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Only sends up to 1 frame/sec when visible content changes.
                </p>
              </div>
              <input
                type="checkbox"
                checked={proactiveVision}
                onChange={(e) => setProactiveVision(e.target.checked)}
                className="h-4 w-4 accent-blue-600"
              />
            </label>
          </div>

          {/* Explicit Disclosure */}
          <div className="rounded-xl border border-blue-500/25 bg-blue-500/5 p-3 text-[11px] leading-relaxed text-zinc-700 dark:text-zinc-300">
            CONAN NEURO never captures silently. Chrome will display its native sharing prompt, a
            visible Stop control stays on screen throughout, and raw video is never saved.
          </div>

          <label className="flex cursor-pointer items-start gap-2.5 text-xs text-zinc-700 dark:text-zinc-300">
            <input
              type="checkbox"
              checked={acknowledged}
              onChange={(e) => setAcknowledged(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 accent-blue-600"
            />
            <span>I understand and choose to share the selected screen or camera feed.</span>
          </label>
        </div>

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl border border-zinc-200 px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!acknowledged || selectedVisualBlocked}
            onClick={() =>
              onConfirm({
                sourceKind,
                language,
                proactiveVision,
                enableMic: enableMic && !micBlockedByPolicy && capabilities.supportsMicrophone,
              })
            }
            className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-45"
          >
            Allow &amp; Start Live
          </button>
        </div>
      </div>
    </div>
  );
}
