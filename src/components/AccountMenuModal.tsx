import { useEffect, useRef, useState } from 'react';
import { sendEmailVerification, type User } from 'firebase/auth';
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  Download,
  Loader2,
  LogOut,
  Mail,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sun,
  Trash2,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useAppUpdate } from '../hooks/useAppUpdate';
import { downloadAndVerifyApk, formatApkBytes } from '../lib/appRelease';
import { triggerHaptic } from '../lib/capacitorBridge';
import {
  deleteAllUserConversations,
  deleteUserAccountAndData,
  updateConanProfile,
} from '../lib/conanFirestore';
import { formatFirestoreErrorForUi, signOutConan } from '../lib/firebaseClient';
import { isNativeAndroidApp } from '../lib/platform';
import type {
  ConanBoard,
  ConanClassLevel,
  ConanModelOption,
  ConanProfile,
  ConanProfileStoredModelId,
  ConanTheme,
  SubscriptionBadgeTier,
} from '../types/conan';
import { StudentAvatar, SubscriptionBadge } from './SubscriptionBadge';

const CLASS_LEVELS: ConanClassLevel[] = [
  'Class 6',
  'Class 7',
  'Class 8',
  'Class 9',
  'Class 10',
  'Class 11',
  'Class 12',
  'Competitive Exams',
];

const BOARDS: ConanBoard[] = ['CBSE', 'ICSE', 'State Board', 'Competitive'];

const THEMES: Array<{ id: ConanTheme; label: string; swatch: string }> = [
  { id: 'midnight', label: 'Midnight', swatch: 'bg-[#070912]' },
  { id: 'obsidian', label: 'Obsidian', swatch: 'bg-[#050507]' },
  { id: 'graphite', label: 'Graphite', swatch: 'bg-[#12141b]' },
];

interface AccountMenuModalProps {
  open: boolean;
  user: User;
  profile: ConanProfile;
  photoUrl?: string;
  badgeTier: SubscriptionBadgeTier;
  models: ConanModelOption[];
  activePlanLabel?: string;
  uiThemeMode?: 'dark' | 'light';
  onChangeUiThemeMode?: (mode: 'dark' | 'light') => void;
  onOpenBilling?: () => void;
  onOpenCustomizeProfile?: () => void;
  onClose: () => void;
  onSignedOut: () => void;
  onClearedConversations: () => void;
}

export function AccountMenuModal({
  open,
  user,
  profile,
  photoUrl,
  badgeTier,
  models,
  activePlanLabel,
  uiThemeMode,
  onChangeUiThemeMode,
  onOpenBilling,
  onOpenCustomizeProfile,
  onClose,
  onSignedOut,
  onClearedConversations,
}: AccountMenuModalProps) {
  const [selectedClass, setSelectedClass] = useState<ConanClassLevel>(profile.selectedClass);
  const [board, setBoard] = useState<ConanBoard>(profile.board);
  const [themePreference, setThemePreference] = useState<ConanTheme>(profile.themePreference);
  const [preferredModel, setPreferredModel] = useState<ConanProfileStoredModelId>(
    profile.preferredModel,
  );

  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [confirmClearChats, setConfirmClearChats] = useState(false);
  const [confirmDeleteAccount, setConfirmDeleteAccount] = useState(false);
  const [isProcessingDanger, setIsProcessingDanger] = useState(false);
  const [errorText, setErrorText] = useState('');
  const saveTimerRef = useRef<number | null>(null);

  const {
    installed: appInfo,
    latestRelease,
    checking: checkingUpdate,
    updateAvailable,
    checkForUpdates,
  } = useAppUpdate({ autoCheck: false });
  const [updateBusy, setUpdateBusy] = useState(false);
  const [updatePct, setUpdatePct] = useState(0);
  const [updateMsg, setUpdateMsg] = useState('');
  const [updateErr, setUpdateErr] = useState('');
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifyMsg, setVerifyMsg] = useState('');

  useEffect(() => {
    if (!open) return;
    setSelectedClass(profile.selectedClass);
    setBoard(profile.board);
    setThemePreference(profile.themePreference);
    setPreferredModel(profile.preferredModel);
    setConfirmClearChats(false);
    setConfirmDeleteAccount(false);
    setErrorText('');
    setSaveSuccess(false);
    setUpdateErr('');
    setUpdateMsg('');
    void checkForUpdates(false);
  }, [
    open,
    profile.selectedClass,
    profile.board,
    profile.themePreference,
    profile.preferredModel,
    checkForUpdates,
  ]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape' && !isProcessingDanger) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, isProcessingDanger, onClose]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, []);

  if (!open) return null;

  const handleSave = async () => {
    setErrorText('');
    setSaveSuccess(false);
    setIsSaving(true);
    try {
      await updateConanProfile(user.uid, {
        selectedClass,
        board,
        themePreference,
        preferredModel,
      });
      setSaveSuccess(true);
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
      saveTimerRef.current = window.setTimeout(() => setSaveSuccess(false), 2000);
    } catch (err) {
      setErrorText(formatFirestoreErrorForUi(err, 'Unable to save settings.'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleSignOut = async () => {
    setErrorText('');
    try {
      await signOutConan();
      onSignedOut();
    } catch (err) {
      setErrorText(formatFirestoreErrorForUi(err, 'Unable to sign out right now.'));
    }
  };

  const handleClearChats = async () => {
    setErrorText('');
    setIsProcessingDanger(true);
    try {
      await deleteAllUserConversations(user.uid);
      setConfirmClearChats(false);
      onClearedConversations();
    } catch (err) {
      setErrorText(formatFirestoreErrorForUi(err, 'Could not delete conversations.'));
    } finally {
      setIsProcessingDanger(false);
    }
  };

  const handleDeleteAccount = async () => {
    setErrorText('');
    setIsProcessingDanger(true);
    try {
      await deleteUserAccountAndData(user);
      onSignedOut();
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code: unknown }).code)
          : '';
      if (code === 'auth/requires-recent-login') {
        setErrorText(
          'For your security, please sign out and sign back in right before deleting your account.',
        );
      } else {
        setErrorText(formatFirestoreErrorForUi(err, 'Could not delete account.'));
      }
    } finally {
      setIsProcessingDanger(false);
    }
  };

  const handleDownloadUpdate = async () => {
    if (!latestRelease || !latestRelease.apkAvailable) return;
    triggerHaptic('light');
    setUpdateErr('');
    setUpdateBusy(true);
    setUpdatePct(2);
    setUpdateMsg('Starting verified download...');
    try {
      const res = await downloadAndVerifyApk({
        release: latestRelease,
        useNativeInstaller: appInfo.isNativeAndroid,
        onProgress: (evt) => {
          setUpdatePct(evt.percent);
          setUpdateMsg(evt.message);
        },
      });
      triggerHaptic('success');
      setUpdatePct(100);
      setUpdateMsg(
        res.viaNativeInstaller
          ? 'Verified! Confirm update in Android installer.'
          : `${res.fileName} saved & verified in Downloads.`,
      );
    } catch (err) {
      setUpdateErr(err instanceof Error ? err.message : 'Update failed. Please retry.');
    } finally {
      setUpdateBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isProcessingDanger) {
          onClose();
        }
      }}
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/45 p-0 backdrop-blur-sm sm:items-center sm:p-4 dark:bg-black/75"
    >
      <div className="conan-sheet-enter max-h-[92dvh] w-full max-w-lg overflow-y-auto overscroll-y-contain rounded-t-3xl border border-slate-200 bg-white px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-slate-900 shadow-2xl sm:rounded-3xl sm:p-6 dark:border-white/12 dark:bg-[#0d0f14] dark:text-slate-100">
        <div aria-hidden="true" className="mx-auto mb-3 h-1 w-10 rounded-full bg-slate-300/80 sm:hidden dark:bg-white/20" />
        <div className="flex items-center justify-between border-b border-slate-200 pb-4 dark:border-white/10">
          <div className="flex min-w-0 items-center gap-3">
            <StudentAvatar
              photoUrl={photoUrl || profile.photoUrl}
              displayName={profile.displayName}
              size="md"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 id="account-modal-title" className="truncate font-display text-lg font-semibold text-slate-900 dark:text-white">
                  {profile.displayName}
                </h2>
                <SubscriptionBadge tier={badgeTier} size="sm" />
              </div>
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">{profile.email}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close account settings"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-200 text-slate-500 transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 dark:border-white/10 dark:text-slate-400 dark:hover:border-white/25 dark:hover:bg-white/5 dark:hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-5 space-y-5">
          {!user.emailVerified && user.email && (
            <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-amber-500/35 bg-amber-50 p-3.5 text-amber-900 dark:bg-amber-500/10 dark:text-amber-100">
              <div className="flex min-w-0 items-start gap-2.5">
                <Mail className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold">Email not verified yet</p>
                  <p className="mt-0.5 text-[11px] opacity-85">
                    {verifyMsg || 'Verify your email to secure password recovery and account access.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={verifyBusy}
                onClick={() => {
                  if (verifyBusy) return;
                  setVerifyBusy(true);
                  setVerifyMsg('');
                  void sendEmailVerification(user)
                    .then(() => {
                      triggerHaptic('success');
                      setVerifyMsg('Verification email sent! Check your inbox and spam folder.');
                    })
                    .catch((err) => {
                      setVerifyMsg(formatFirestoreErrorForUi(err, 'Could not send email right now.'));
                    })
                    .finally(() => setVerifyBusy(false));
                }}
                className="conan-press shrink-0 rounded-xl border border-amber-600/30 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 transition-colors hover:bg-amber-100 disabled:opacity-50 dark:border-amber-400/30 dark:bg-amber-500/20 dark:text-amber-100"
              >
                {verifyBusy ? 'Sending…' : 'Send link'}
              </button>
            </div>
          )}

          {/* Profile Identity & Customization Link */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3.5 dark:border-white/10 dark:bg-[#12151c]">
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-800 dark:text-slate-200">Display Name &amp; Profile Picture</p>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                1st name change &amp; 1st picture change are free · ₹5 per additional change.
              </p>
            </div>
            {onOpenCustomizeProfile && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenCustomizeProfile();
                }}
                className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl border border-blue-500/30 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-100 dark:border-blue-400/35 dark:bg-blue-500/15 dark:text-blue-200 dark:hover:bg-blue-500/25"
              >
                <UserIcon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Customize Profile</span>
              </button>
            )}
          </div>

          {/* Class & Board */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="settings-class" className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Selected Class
              </label>
              <select
                id="settings-class"
                value={selectedClass}
                onChange={(e) => setSelectedClass(e.target.value as ConanClassLevel)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-white/12 dark:bg-[#12151c] dark:text-white dark:focus:border-blue-400/70"
              >
                {CLASS_LEVELS.map((cls) => (
                  <option key={cls} value={cls} className="bg-white text-slate-900 dark:bg-[#0d0f14] dark:text-white">
                    {cls}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="settings-board" className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Curriculum / Focus
              </label>
              <select
                id="settings-board"
                value={board}
                onChange={(e) => setBoard(e.target.value as ConanBoard)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-white/12 dark:bg-[#12151c] dark:text-white dark:focus:border-blue-400/70"
              >
                {BOARDS.map((b) => (
                  <option key={b} value={b} className="bg-white text-slate-900 dark:bg-[#0d0f14] dark:text-white">
                    {b}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Default AI Model */}
          <div>
            <label htmlFor="settings-model" className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Default AI Model
            </label>
            <select
              id="settings-model"
              value={preferredModel}
              onChange={(e) => setPreferredModel(e.target.value as ConanProfileStoredModelId)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-white/12 dark:bg-[#12151c] dark:text-white dark:focus:border-blue-400/70"
            >
              {models.map((m) => (
                <option key={m.id} value={m.id} className="bg-white text-slate-900 dark:bg-[#0d0f14] dark:text-white">
                  {m.label} — {m.tagline}
                </option>
              ))}
            </select>
          </div>

          {onOpenBilling && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenBilling();
              }}
              className="flex min-h-[44px] w-full items-center justify-between rounded-xl border border-blue-500/25 bg-blue-50/70 px-3.5 py-2.5 text-xs font-medium text-blue-900 transition-colors hover:border-blue-500/40 hover:bg-blue-50 dark:border-blue-400/25 dark:bg-blue-500/10 dark:text-blue-100 dark:hover:border-blue-300/45 dark:hover:bg-blue-500/15"
            >
              <span className="flex items-center gap-2">
                <CreditCard className="h-4 w-4 text-blue-600 dark:text-blue-300" aria-hidden="true" />
                <span>Plan &amp; Google Pay Billing ({activePlanLabel || 'Free Starter'})</span>
              </span>
              <span className="text-[11px] text-blue-600 dark:text-blue-300">Manage →</span>
            </button>
          )}

          {/* Appearance (Light / Dark) */}
          {uiThemeMode && onChangeUiThemeMode && (
            <div>
              <span className="mb-2 block text-xs font-medium text-slate-700 dark:text-slate-300">Appearance</span>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => onChangeUiThemeMode('dark')}
                  className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
                    uiThemeMode === 'dark'
                      ? 'border-blue-500/60 bg-blue-50 text-blue-700 dark:border-blue-400/60 dark:bg-blue-500/15 dark:text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:border-white/10 dark:bg-[#12151c] dark:text-slate-400 dark:hover:border-white/25 dark:hover:text-white'
                  }`}
                >
                  <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Dark</span>
                </button>
                <button
                  type="button"
                  onClick={() => onChangeUiThemeMode('light')}
                  className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
                    uiThemeMode === 'light'
                      ? 'border-blue-500/60 bg-blue-50 text-blue-700 dark:border-blue-400/60 dark:bg-blue-500/15 dark:text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:border-white/10 dark:bg-[#12151c] dark:text-slate-400 dark:hover:border-white/25 dark:hover:text-white'
                  }`}
                >
                  <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Light</span>
                </button>
              </div>
            </div>
          )}

          {/* Theme Preference */}
          <div>
            <span className="mb-2 block text-xs font-medium text-slate-700 dark:text-slate-300">Dark Tone Preset</span>
            <div className="grid grid-cols-3 gap-2.5">
              {THEMES.map((t) => {
                const active = themePreference === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setThemePreference(t.id)}
                    className={`flex min-h-[44px] items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
                      active
                        ? 'border-blue-500/60 bg-blue-50 text-blue-800 dark:border-blue-400/60 dark:bg-blue-500/15 dark:text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:border-white/10 dark:bg-[#12151c] dark:text-slate-400 dark:hover:border-white/25 dark:hover:text-white'
                    }`}
                  >
                    <span className={`h-3.5 w-3.5 rounded-full border border-black/15 dark:border-white/25 ${t.swatch}`} />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {errorText && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 dark:border-rose-400/30 dark:bg-rose-500/10 dark:text-rose-200">
              {errorText}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 dark:border-white/12 dark:bg-white/[0.03] dark:text-slate-300 dark:hover:border-white/25 dark:hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign Out</span>
            </button>

            <button
              type="button"
              onClick={handleSave}
              disabled={isSaving}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-slate-900 px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-600 disabled:opacity-50 dark:bg-white dark:text-[#090a0d] dark:hover:bg-blue-100"
            >
              {isSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
              <span>{saveSuccess ? 'Saved' : 'Save Preferences'}</span>
            </button>
          </div>

          {/* App Updates Section (Native Android only) */}
          {isNativeAndroidApp() && (
          <div className="border-t border-slate-200 pt-5 dark:border-white/10">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                  App Updates
                </p>
                <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                  Installed: <span className="font-mono font-medium">v{appInfo.versionName}</span> (code {appInfo.versionCode})
                  {latestRelease && (
                    <>
                      {' · '}Latest: <span className="font-mono font-medium">v{latestRelease.versionName}</span>
                    </>
                  )}
                </p>
              </div>
              <button
                type="button"
                disabled={checkingUpdate || updateBusy}
                onClick={() => {
                  triggerHaptic('light');
                  void checkForUpdates(true);
                }}
                className="conan-press inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-semibold text-slate-700 hover:border-slate-300 hover:text-slate-900 disabled:opacity-50 dark:border-white/12 dark:bg-[#12151c] dark:text-slate-200 dark:hover:border-white/25"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${checkingUpdate ? 'animate-spin' : ''}`} aria-hidden="true" />
                <span>{checkingUpdate ? 'Checking…' : 'Check'}</span>
              </button>
            </div>

            {updateAvailable && latestRelease && (
              <div className="mt-3 rounded-2xl border border-indigo-400/35 bg-indigo-50/70 p-3.5 text-xs dark:border-indigo-400/35 dark:bg-indigo-500/10">
                <p className="font-semibold text-indigo-950 dark:text-indigo-100">
                  {latestRelease.mandatory ? 'Required update' : 'New version'} v{latestRelease.versionName} available
                  {latestRelease.fileSizeBytes > 0 ? ` (${formatApkBytes(latestRelease.fileSizeBytes)})` : ''}
                </p>
                <ul className="mt-1.5 space-y-1 text-[11px] text-indigo-900/90 dark:text-indigo-200/90">
                  {latestRelease.releaseNotes.slice(0, 3).map((note, idx) => (
                    <li key={idx}>• {note}</li>
                  ))}
                </ul>
                {updateBusy && (
                  <div className="mt-2.5 space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span>{updateMsg}</span>
                      <span className="font-mono font-semibold">{updatePct}%</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-indigo-200/60 dark:bg-white/10">
                      <div className="h-full rounded-full bg-indigo-500 transition-[width] duration-200" style={{ width: `${updatePct}%` }} />
                    </div>
                  </div>
                )}
                {!updateBusy && updateMsg && (
                  <p className="mt-2 flex items-center gap-1.5 text-[11px] text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{updateMsg}</span>
                  </p>
                )}
                {updateErr && (
                  <p className="mt-2 text-[11px] text-rose-700 dark:text-rose-200">{updateErr}</p>
                )}
                <button
                  type="button"
                  disabled={updateBusy}
                  onClick={() => void handleDownloadUpdate()}
                  className="conan-press mt-3 inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-60 dark:bg-white dark:text-[#05070E] dark:hover:bg-indigo-100"
                >
                  {updateBusy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{updateErr ? 'Retry Update' : 'Download Update'}</span>
                </button>
              </div>
            )}

            {!updateAvailable && latestRelease && (
              <p className="mt-2 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-500" aria-hidden="true" />
                <span>
                  {latestRelease.apkAvailable
                    ? "You're on the latest verified version."
                    : 'No newer signed APK is published right now.'}
                </span>
              </p>
            )}
          </div>
          )}

          {/* Data & Account Deletion */}
          <div className="border-t border-slate-200 pt-5 dark:border-white/10">
            <p className="text-xs font-semibold tracking-wider text-slate-500 uppercase dark:text-slate-400">
              Privacy &amp; Data Control
            </p>
            <div className="mt-3 space-y-2.5">
              {!confirmClearChats ? (
                <button
                  type="button"
                  onClick={() => setConfirmClearChats(true)}
                  className="flex min-h-[40px] w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-700 hover:border-slate-300 hover:text-slate-900 dark:border-white/10 dark:bg-[#12151c] dark:text-slate-300 dark:hover:border-white/25 dark:hover:text-white"
                >
                  <span>Clear all saved conversations</span>
                  <Trash2 className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                </button>
              ) : (
                <div className="rounded-xl border border-amber-500/30 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-400/30 dark:bg-amber-500/10 dark:text-amber-100">
                  <p>Permanently delete every conversation in your history?</p>
                  <div className="mt-2.5 flex gap-2">
                    <button
                      type="button"
                      disabled={isProcessingDanger}
                      onClick={handleClearChats}
                      className="rounded-lg bg-amber-500 px-3 py-1.5 font-semibold text-white hover:bg-amber-400 disabled:opacity-50 dark:bg-amber-300 dark:text-black dark:hover:bg-amber-200"
                    >
                      Confirm Clear
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClearChats(false)}
                      className="rounded-lg border border-amber-500/30 px-3 py-1.5 text-amber-900 hover:bg-amber-100 dark:border-white/15 dark:text-slate-200 dark:hover:bg-white/10"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {!confirmDeleteAccount ? (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteAccount(true)}
                  className="flex min-h-[40px] w-full items-center justify-between rounded-xl border border-rose-500/25 bg-rose-50 px-3.5 py-2 text-xs text-rose-700 hover:border-rose-500/45 hover:bg-rose-100/70 dark:border-rose-500/25 dark:bg-rose-500/5 dark:text-rose-200 dark:hover:border-rose-400/45 dark:hover:bg-rose-500/10"
                >
                  <span>Delete account and all data</span>
                  <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ) : (
                <div className="rounded-xl border border-rose-500/35 bg-rose-50 p-3 text-xs text-rose-900 dark:border-rose-400/40 dark:bg-rose-500/12 dark:text-rose-100">
                  <p>
                    This permanently deletes your CONAN AI profile, all conversations, and your authentication account.
                  </p>
                  <div className="mt-2.5 flex gap-2">
                    <button
                      type="button"
                      disabled={isProcessingDanger}
                      onClick={handleDeleteAccount}
                      className="rounded-lg bg-rose-600 px-3 py-1.5 font-semibold text-white hover:bg-rose-500 disabled:opacity-50 dark:bg-rose-400 dark:text-black dark:hover:bg-rose-300"
                    >
                      Delete Permanently
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteAccount(false)}
                      className="rounded-lg border border-rose-500/30 px-3 py-1.5 text-rose-900 hover:bg-rose-100 dark:border-white/15 dark:text-slate-200 dark:hover:bg-white/10"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
