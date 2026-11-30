import { useEffect, useRef, useState } from 'react';
import { signOut, type User } from 'firebase/auth';
import {
  AlertTriangle,
  CreditCard,
  Loader2,
  LogOut,
  Trash2,
  User as UserIcon,
  X,
} from 'lucide-react';
import {
  deleteAllUserConversations,
  deleteUserAccountAndData,
  updateConanProfile,
} from '../lib/conanFirestore';
import { auth, formatFirestoreErrorForUi } from '../lib/firebaseClient';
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
  }, [
    open,
    profile.selectedClass,
    profile.board,
    profile.themePreference,
    profile.preferredModel,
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
      await signOut(auth);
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-white/12 bg-[#0b0e17] p-6 text-slate-100 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div className="flex min-w-0 items-center gap-3">
            <StudentAvatar
              photoUrl={photoUrl || profile.photoUrl}
              displayName={profile.displayName}
              size="md"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 id="account-modal-title" className="truncate font-display text-lg font-semibold text-white">
                  {profile.displayName}
                </h2>
                <SubscriptionBadge tier={badgeTier} size="sm" />
              </div>
              <p className="truncate text-xs text-slate-400">{profile.email}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close account settings"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/10 text-slate-400 transition-colors hover:border-white/25 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-5 space-y-5">
          {/* Profile Identity & Customization Link */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#06080f] p-3.5">
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-300">Display Name &amp; Profile Picture</p>
              <p className="mt-0.5 text-[11px] text-slate-400">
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
                className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl border border-indigo-400/35 bg-indigo-500/15 px-3 py-1.5 text-xs font-semibold text-indigo-100 transition-colors hover:bg-indigo-500/25"
              >
                <UserIcon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Customize Profile</span>
              </button>
            )}
          </div>

          {/* Class & Board */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="settings-class" className="mb-1.5 block text-xs font-medium text-slate-300">
                Selected Class
              </label>
              <select
                id="settings-class"
                value={selectedClass}
                onChange={(e) => setSelectedClass(e.target.value as ConanClassLevel)}
                className="w-full rounded-xl border border-white/12 bg-[#06080f] px-3.5 py-2.5 text-sm text-white focus:border-indigo-400/70 focus:outline-none"
              >
                {CLASS_LEVELS.map((cls) => (
                  <option key={cls} value={cls} className="bg-[#0b0e17]">
                    {cls}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="settings-board" className="mb-1.5 block text-xs font-medium text-slate-300">
                Curriculum / Focus
              </label>
              <select
                id="settings-board"
                value={board}
                onChange={(e) => setBoard(e.target.value as ConanBoard)}
                className="w-full rounded-xl border border-white/12 bg-[#06080f] px-3.5 py-2.5 text-sm text-white focus:border-indigo-400/70 focus:outline-none"
              >
                {BOARDS.map((b) => (
                  <option key={b} value={b} className="bg-[#0b0e17]">
                    {b}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Default AI Model */}
          <div>
            <label htmlFor="settings-model" className="mb-1.5 block text-xs font-medium text-slate-300">
              Default AI Model
            </label>
            <select
              id="settings-model"
              value={preferredModel}
              onChange={(e) => setPreferredModel(e.target.value as ConanProfileStoredModelId)}
              className="w-full rounded-xl border border-white/12 bg-[#06080f] px-3.5 py-2.5 text-sm text-white focus:border-indigo-400/70 focus:outline-none"
            >
              {models.map((m) => (
                <option key={m.id} value={m.id} className="bg-[#0b0e17]">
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
              className="flex min-h-[44px] w-full items-center justify-between rounded-xl border border-indigo-400/30 bg-indigo-500/10 px-3.5 py-2.5 text-xs font-medium text-indigo-100 transition-colors hover:border-indigo-300/50 hover:bg-indigo-500/15"
            >
              <span className="flex items-center gap-2">
                <CreditCard className="h-4 w-4 text-indigo-300" aria-hidden="true" />
                <span>Plan &amp; Google Pay Billing ({activePlanLabel || 'Free Starter'})</span>
              </span>
              <span className="text-[11px] text-indigo-300">Manage →</span>
            </button>
          )}

          {/* Theme Preference */}
          <div>
            <span className="mb-2 block text-xs font-medium text-slate-300">Theme Preference</span>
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
                        ? 'border-indigo-400/70 bg-indigo-500/15 text-white'
                        : 'border-white/10 bg-[#06080f] text-slate-400 hover:border-white/25 hover:text-white'
                    }`}
                  >
                    <span className={`h-3.5 w-3.5 rounded-full border border-white/25 ${t.swatch}`} />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {errorText && (
            <div className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
              {errorText}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-white/12 bg-white/[0.03] px-4 py-2 text-xs font-medium text-slate-300 transition-colors hover:border-white/25 hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign Out</span>
            </button>

            <button
              type="button"
              onClick={handleSave}
              disabled={isSaving}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-white px-5 py-2 text-xs font-semibold text-[#05060b] transition-colors hover:bg-indigo-100 disabled:opacity-50"
            >
              {isSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
              <span>{saveSuccess ? 'Saved' : 'Save Preferences'}</span>
            </button>
          </div>

          {/* Data & Account Deletion */}
          <div className="border-t border-white/10 pt-5">
            <p className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
              Privacy &amp; Data Control
            </p>
            <div className="mt-3 space-y-2.5">
              {!confirmClearChats ? (
                <button
                  type="button"
                  onClick={() => setConfirmClearChats(true)}
                  className="flex min-h-[40px] w-full items-center justify-between rounded-xl border border-white/10 bg-[#06080f] px-3.5 py-2 text-xs text-slate-300 hover:border-white/25 hover:text-white"
                >
                  <span>Clear all saved conversations</span>
                  <Trash2 className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                </button>
              ) : (
                <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 text-xs text-amber-100">
                  <p>Permanently delete every conversation in your history?</p>
                  <div className="mt-2.5 flex gap-2">
                    <button
                      type="button"
                      disabled={isProcessingDanger}
                      onClick={handleClearChats}
                      className="rounded-lg bg-amber-300 px-3 py-1.5 font-semibold text-black hover:bg-amber-200 disabled:opacity-50"
                    >
                      Confirm Clear
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClearChats(false)}
                      className="rounded-lg border border-white/15 px-3 py-1.5 text-slate-200 hover:bg-white/10"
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
                  className="flex min-h-[40px] w-full items-center justify-between rounded-xl border border-rose-500/25 bg-rose-500/5 px-3.5 py-2 text-xs text-rose-200 hover:border-rose-400/45 hover:bg-rose-500/10"
                >
                  <span>Delete account and all data</span>
                  <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ) : (
                <div className="rounded-xl border border-rose-400/40 bg-rose-500/12 p-3 text-xs text-rose-100">
                  <p>
                    This permanently deletes your CONAN AI profile, all conversations, and your authentication account.
                  </p>
                  <div className="mt-2.5 flex gap-2">
                    <button
                      type="button"
                      disabled={isProcessingDanger}
                      onClick={handleDeleteAccount}
                      className="rounded-lg bg-rose-400 px-3 py-1.5 font-semibold text-black hover:bg-rose-300 disabled:opacity-50"
                    >
                      Delete Permanently
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteAccount(false)}
                      className="rounded-lg border border-white/15 px-3 py-1.5 text-slate-200 hover:bg-white/10"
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
