import {
  ChevronRight,
  Clock,
  CreditCard,
  LogIn,
  Moon,
  Settings,
  Sparkles,
  Sun,
  Trophy,
  Volume2,
} from 'lucide-react';
import type {
  ConanModelId,
  ConanModelOption,
  ConanPaymentTransaction,
  ConanProfile,
  SubscriptionBadgeTier,
} from '../../types/conan';
import { triggerHaptic } from '../../lib/capacitorBridge';
import { StudentAvatar, SubscriptionBadge } from '../SubscriptionBadge';

interface AndroidProfileViewProps {
  profile: ConanProfile;
  userEmail?: string | null;
  photoUrl: string;
  badgeTier: SubscriptionBadgeTier;
  isGuest: boolean;
  guestTurnsRemaining: number;
  guestTurnLimit: number;
  guestImagesRemaining: number;
  guestImageLimit: number;
  activePlanName: string;
  activePlanShortName: string;
  daysLeftLabel: string;
  weeklyStars: number;
  latestPendingTx: ConanPaymentTransaction | null;
  isDark: boolean;
  models: ConanModelOption[];
  selectedModel: ConanModelId;
  onChangeModel: (model: ConanModelId) => void;
  onToggleTheme: () => void;
  onOpenVoiceStudio: () => void;
  onOpenBilling: () => void;
  onOpenStudentHub: () => void;
  onOpenAccountSettings: () => void;
  onRequireAuth?: () => void;
}

export function AndroidProfileView({
  profile,
  userEmail,
  photoUrl,
  badgeTier,
  isGuest,
  guestTurnsRemaining,
  guestTurnLimit,
  guestImagesRemaining,
  guestImageLimit,
  activePlanName,
  activePlanShortName,
  daysLeftLabel,
  weeklyStars,
  latestPendingTx,
  isDark,
  models,
  selectedModel,
  onChangeModel,
  onToggleTheme,
  onOpenVoiceStudio,
  onOpenBilling,
  onOpenStudentHub,
  onOpenAccountSettings,
  onRequireAuth,
}: AndroidProfileViewProps) {
  return (
    <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-y-contain px-4 pt-4 pb-6">
      <div className="mx-auto w-full max-w-lg space-y-5">
        {/* Account Identity Card */}
        <section className="rounded-2xl border border-slate-900/8 bg-white p-4 dark:border-white/8 dark:bg-[#11141c]">
          {isGuest ? (
            <div className="space-y-4">
              <div>
                <p className="font-display text-lg font-semibold text-slate-950 dark:text-white">
                  Guest Trial
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  Sign in free to sync your chats, customize your profile, and unlock uploads.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2.5 border-t border-slate-900/6 pt-3 dark:border-white/6">
                <div className="rounded-xl bg-slate-50 p-3 dark:bg-white/[0.04]">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Chats left</p>
                  <p className="mt-0.5 font-mono-tabular text-base font-semibold text-slate-900 dark:text-white">
                    {guestTurnsRemaining} / {guestTurnLimit}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3 dark:bg-white/[0.04]">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Images left</p>
                  <p className="mt-0.5 font-mono-tabular text-base font-semibold text-slate-900 dark:text-white">
                    {guestImagesRemaining} / {guestImageLimit}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('light');
                  onRequireAuth?.();
                }}
                className="conan-press flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 text-sm font-semibold text-white"
              >
                <LogIn className="h-4 w-4" aria-hidden="true" />
                <span>Sign In Free</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-3.5">
              <StudentAvatar photoUrl={photoUrl} displayName={profile.displayName} size="md" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <h2 className="truncate font-display text-base font-semibold text-slate-950 dark:text-white">
                    {profile.displayName}
                  </h2>
                  <SubscriptionBadge tier={badgeTier} size="xs" showLabel={false} />
                </div>
                {userEmail && (
                  <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                    {userEmail}
                  </p>
                )}
                <p className="mt-1 text-xs font-medium text-blue-600 dark:text-blue-400">
                  {activePlanName} · {daysLeftLabel}
                </p>
              </div>
            </div>
          )}
        </section>

        {!isGuest && latestPendingTx && (
          <button
            type="button"
            onClick={() => {
              triggerHaptic('light');
              onOpenBilling();
            }}
            className="flex min-h-[52px] w-full items-center justify-between gap-3 rounded-2xl border border-amber-500/35 bg-amber-50 px-4 py-3 text-left text-xs font-medium text-amber-900 dark:bg-amber-500/10 dark:text-amber-100"
          >
            <span className="flex min-w-0 items-center gap-2">
              <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">UPI verification pending</span>
            </span>
            <span className="shrink-0 font-mono-tabular font-semibold">
              ₹{latestPendingTx.amountInr}
            </span>
          </button>
        )}

        {/* Preferences */}
        <section className="space-y-2.5">
          <h3 className="px-0.5 text-xs font-semibold tracking-wider text-slate-500 uppercase dark:text-slate-400">
            Preferences
          </h3>
          <div className="divide-y divide-slate-900/6 overflow-hidden rounded-2xl border border-slate-900/8 bg-white dark:divide-white/6 dark:border-white/8 dark:bg-[#11141c]">
            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                onToggleTheme();
              }}
              className="conan-press flex min-h-[56px] w-full items-center gap-3.5 px-4 py-3 text-left"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 dark:bg-white/[0.06]">
                {isDark ? (
                  <Sun className="h-4 w-4 text-amber-400" aria-hidden="true" />
                ) : (
                  <Moon className="h-4 w-4 text-slate-700" aria-hidden="true" />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-slate-900 dark:text-white">Appearance</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {isDark ? 'Dark mode active' : 'Light mode active'}
                </p>
              </div>
              <span className="shrink-0 rounded-lg border border-slate-900/10 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-200">
                Switch
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                onOpenVoiceStudio();
              }}
              className="conan-press flex min-h-[56px] w-full items-center gap-3.5 px-4 py-3 text-left"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-blue-600 dark:bg-white/[0.06] dark:text-blue-400">
                <Volume2 className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-slate-900 dark:text-white">Voice Studio</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Choose speech presets &amp; quality
                </p>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
            </button>

            {!isGuest && (
              <div className="flex min-h-[56px] items-center gap-3.5 px-4 py-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-indigo-600 dark:bg-white/[0.06] dark:text-indigo-400">
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                </span>
                <label htmlFor="android-model-select" className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-slate-900 dark:text-white">
                    AI Model
                  </span>
                  <span className="block text-xs text-slate-500 dark:text-slate-400">
                    Default for new chats
                  </span>
                </label>
                <select
                  id="android-model-select"
                  value={selectedModel}
                  onChange={(e) => {
                    triggerHaptic('light');
                    onChangeModel(e.target.value as ConanModelId);
                  }}
                  className="h-9 max-w-[140px] shrink-0 rounded-lg border border-slate-900/12 bg-slate-50 px-2 text-xs font-medium text-slate-800 focus:border-blue-500/60 focus:outline-none dark:border-white/12 dark:bg-[#191d28] dark:text-slate-100"
                >
                  {models.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </section>

        {/* Account & Subscription */}
        {!isGuest && (
          <section className="space-y-2.5">
            <h3 className="px-0.5 text-xs font-semibold tracking-wider text-slate-500 uppercase dark:text-slate-400">
              Account
            </h3>
            <div className="divide-y divide-slate-900/6 overflow-hidden rounded-2xl border border-slate-900/8 bg-white dark:divide-white/6 dark:border-white/8 dark:bg-[#11141c]">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('light');
                  onOpenBilling();
                }}
                className="conan-press flex min-h-[56px] w-full items-center gap-3.5 px-4 py-3 text-left"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-emerald-600 dark:bg-white/[0.06] dark:text-emerald-400">
                  <CreditCard className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-slate-900 dark:text-white">
                    Plans &amp; Billing
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Current plan: {activePlanShortName}
                  </p>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => {
                  triggerHaptic('light');
                  onOpenStudentHub();
                }}
                className="conan-press flex min-h-[56px] w-full items-center gap-3.5 px-4 py-3 text-left"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-amber-600 dark:bg-white/[0.06] dark:text-amber-400">
                  <Trophy className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-slate-900 dark:text-white">
                    Student Hub &amp; Badges
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {weeklyStars} stars this week
                  </p>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => {
                  triggerHaptic('light');
                  onOpenAccountSettings();
                }}
                className="conan-press flex min-h-[56px] w-full items-center gap-3.5 px-4 py-3 text-left"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600 dark:bg-white/[0.06] dark:text-slate-300">
                  <Settings className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-slate-900 dark:text-white">
                    Account &amp; Data Settings
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Class, board, clear history &amp; sign out
                  </p>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
              </button>
            </div>
          </section>
        )}

        <p className="pt-2 text-center text-[11px] text-slate-400 dark:text-slate-500">
          CONAN AI for Android
        </p>
      </div>
    </div>
  );
}
