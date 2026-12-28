import {
  ArrowLeft,
  BookOpen,
  Brain,
  ChevronRight,
  Clapperboard,
  GraduationCap,
  ImagePlus,
  Sparkles,
  Trophy,
  Wand2,
} from 'lucide-react';
import type { ConanProfile, PlanTierId } from '../../types/conan';
import type { MediaStudioCapabilities } from '../../types/mediaStudio';
import { triggerHaptic } from '../../lib/capacitorBridge';
import { ImageStudioView } from '../studio/ImageStudioView';
import { VideoStudioView } from '../studio/VideoStudioView';

export type AndroidDiscoverSubView = 'list' | 'image' | 'video';

interface AndroidDiscoverViewProps {
  subView: AndroidDiscoverSubView;
  onChangeSubView: (next: AndroidDiscoverSubView) => void;
  userId: string | null;
  profile: ConanProfile;
  effectivePlanId: PlanTierId;
  isAdminUser: boolean;
  isGuest: boolean;
  guestImagesRemaining: number;
  guestImageLimit: number;
  entitlementToken?: string;
  mediaCapabilities: MediaStudioCapabilities | null;
  activeMemoryCount: number;
  weeklyStars: number;
  onRequireAuth?: () => void;
  onOpenBilling: () => void;
  onGuestQuotaUpdate: (used: number, remaining: number) => void;
  onPreviewImage: (src: string, name: string) => void;
  onToast: (message: string, kind?: 'info' | 'success' | 'error') => void;
  onOpenLearn?: () => void;
  onOpenMotion?: () => void;
  onOpenVisualNotes: () => void;
  onOpenQuizzes: () => void;
  onOpenAiQuizGenerator: () => void;
  onOpenStudentHub: () => void;
  onOpenMemory: () => void;
}

export function AndroidDiscoverView({
  subView,
  onChangeSubView,
  userId,
  profile,
  effectivePlanId,
  isAdminUser,
  isGuest,
  guestImagesRemaining,
  guestImageLimit,
  entitlementToken,
  mediaCapabilities,
  activeMemoryCount,
  weeklyStars,
  onRequireAuth,
  onOpenBilling,
  onGuestQuotaUpdate,
  onPreviewImage,
  onToast,
  onOpenLearn,
  onOpenMotion,
  onOpenVisualNotes,
  onOpenQuizzes,
  onOpenAiQuizGenerator,
  onOpenStudentHub,
  onOpenMemory,
}: AndroidDiscoverViewProps) {
  if (subView === 'image') {
    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div className="flex h-11 shrink-0 items-center gap-2 border-b border-slate-900/6 bg-[#f6f7f9] px-2 dark:border-white/6 dark:bg-[#090a0d]">
          <button
            type="button"
            onClick={() => {
              triggerHaptic('light');
              onChangeSubView('list');
            }}
            className="conan-press flex h-9 items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-slate-700 dark:text-slate-200"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Discover</span>
          </button>
          <span className="text-slate-300 dark:text-slate-700">/</span>
          <span className="truncate text-xs font-semibold text-slate-950 dark:text-white">
            Image Studio
          </span>
        </div>
        <ImageStudioView
          profile={profile}
          effectivePlanId={effectivePlanId}
          isAdminUser={isAdminUser}
          isGuest={isGuest}
          guestImagesRemaining={guestImagesRemaining}
          guestImageLimit={guestImageLimit}
          entitlementToken={entitlementToken}
          capabilities={mediaCapabilities}
          onRequireAuth={onRequireAuth}
          onOpenBilling={onOpenBilling}
          onGuestQuotaUpdate={onGuestQuotaUpdate}
          onPreviewImage={onPreviewImage}
          onToast={onToast}
        />
      </div>
    );
  }

  if (subView === 'video') {
    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div className="flex h-11 shrink-0 items-center gap-2 border-b border-slate-900/6 bg-[#f6f7f9] px-2 dark:border-white/6 dark:bg-[#090a0d]">
          <button
            type="button"
            onClick={() => {
              triggerHaptic('light');
              onChangeSubView('list');
            }}
            className="conan-press flex h-9 items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-slate-700 dark:text-slate-200"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Discover</span>
          </button>
          <span className="text-slate-300 dark:text-slate-700">/</span>
          <span className="truncate text-xs font-semibold text-slate-950 dark:text-white">
            Video Studio
          </span>
        </div>
        <VideoStudioView
          userId={userId}
          isGuest={isGuest}
          capabilities={mediaCapabilities}
          onOpenMotion={onOpenMotion}
        />
      </div>
    );
  }

  const createItems = [
    {
      id: 'image-studio',
      title: 'Image Studio',
      subtitle: isGuest
        ? `Study posters · ${guestImagesRemaining}/${guestImageLimit} left`
        : 'Study posters & visual diagrams',
      icon: ImagePlus,
      accent: 'text-blue-600 dark:text-blue-400',
      onClick: () => onChangeSubView('image'),
    },
    {
      id: 'video-studio',
      title: 'Video Studio',
      subtitle: 'Explainer MP4 lessons & storyboards',
      icon: Clapperboard,
      accent: 'text-indigo-600 dark:text-indigo-400',
      onClick: () => onChangeSubView('video'),
    },
    ...(onOpenMotion
      ? [
          {
            id: 'motion',
            title: 'CONAN Motion',
            subtitle: 'Interactive storyboard workspace',
            icon: Sparkles,
            accent: 'text-violet-600 dark:text-violet-400',
            onClick: onOpenMotion,
          },
        ]
      : []),
    {
      id: 'visual-notes',
      title: 'Visual Notes Poster',
      subtitle: 'Quick downloadable revision cards',
      icon: ImagePlus,
      accent: 'text-sky-600 dark:text-sky-400',
      onClick: onOpenVisualNotes,
    },
  ];

  const studyItems = [
    ...(onOpenLearn
      ? [
          {
            id: 'tutor',
            title: 'Tutor Display Mode',
            subtitle: 'Guided whiteboard-style learning',
            icon: BookOpen,
            accent: 'text-emerald-600 dark:text-emerald-400',
            onClick: onOpenLearn,
          },
        ]
      : []),
    ...(!isGuest
      ? [
          {
            id: 'quizzes',
            title: 'Quizzes & Practice',
            subtitle: 'Chapter practice tests',
            icon: GraduationCap,
            accent: 'text-amber-600 dark:text-amber-400',
            onClick: onOpenQuizzes,
          },
          {
            id: 'ai-quiz',
            title: 'AI Quiz Generator',
            subtitle: 'Build custom questions from any topic',
            icon: Wand2,
            accent: 'text-rose-600 dark:text-rose-400',
            onClick: onOpenAiQuizGenerator,
          },
        ]
      : []),
  ];

  return (
    <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-y-contain px-4 pt-4 pb-6">
      <div className="mx-auto w-full max-w-lg space-y-6">
        <section className="space-y-2.5">
          <h2 className="px-0.5 text-xs font-semibold tracking-wider text-slate-500 uppercase dark:text-slate-400">
            Create
          </h2>
          <div className="divide-y divide-slate-900/6 overflow-hidden rounded-2xl border border-slate-900/8 bg-white dark:divide-white/6 dark:border-white/8 dark:bg-[#11141c]">
            {createItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    triggerHaptic('light');
                    item.onClick();
                  }}
                  className="conan-press flex min-h-[60px] w-full items-center gap-3.5 px-4 py-3 text-left transition-colors active:bg-slate-100 dark:active:bg-white/[0.04]"
                >
                  <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 dark:bg-white/[0.06] ${item.accent}`}>
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                      {item.title}
                    </p>
                    <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                      {item.subtitle}
                    </p>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                </button>
              );
            })}
          </div>
        </section>

        {studyItems.length > 0 && (
          <section className="space-y-2.5">
            <h2 className="px-0.5 text-xs font-semibold tracking-wider text-slate-500 uppercase dark:text-slate-400">
              Study &amp; Practice
            </h2>
            <div className="divide-y divide-slate-900/6 overflow-hidden rounded-2xl border border-slate-900/8 bg-white dark:divide-white/6 dark:border-white/8 dark:bg-[#11141c]">
              {studyItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      triggerHaptic('light');
                      item.onClick();
                    }}
                    className="conan-press flex min-h-[60px] w-full items-center gap-3.5 px-4 py-3 text-left transition-colors active:bg-slate-100 dark:active:bg-white/[0.04]"
                  >
                    <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 dark:bg-white/[0.06] ${item.accent}`}>
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                        {item.title}
                      </p>
                      <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                        {item.subtitle}
                      </p>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {!isGuest && (
          <section className="space-y-2.5">
            <h2 className="px-0.5 text-xs font-semibold tracking-wider text-slate-500 uppercase dark:text-slate-400">
              Personal
            </h2>
            <div className="divide-y divide-slate-900/6 overflow-hidden rounded-2xl border border-slate-900/8 bg-white dark:divide-white/6 dark:border-white/8 dark:bg-[#11141c]">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('light');
                  onOpenStudentHub();
                }}
                className="conan-press flex min-h-[60px] w-full items-center gap-3.5 px-4 py-3 text-left transition-colors active:bg-slate-100 dark:active:bg-white/[0.04]"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-amber-600 dark:bg-white/[0.06] dark:text-amber-400">
                  <Trophy className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                    Student Hub
                  </p>
                  <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                    Leaderboard, badges &amp; customization
                  </p>
                </div>
                <span className="shrink-0 font-mono-tabular text-xs font-semibold text-amber-600 dark:text-amber-400">
                  {weeklyStars} ★
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  triggerHaptic('light');
                  onOpenMemory();
                }}
                className="conan-press flex min-h-[60px] w-full items-center gap-3.5 px-4 py-3 text-left transition-colors active:bg-slate-100 dark:active:bg-white/[0.04]"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-blue-600 dark:bg-white/[0.06] dark:text-blue-400">
                  <Brain className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                    Memory
                  </p>
                  <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                    Saved study preferences &amp; context
                  </p>
                </div>
                <span className="shrink-0 font-mono-tabular text-xs font-medium text-slate-500 dark:text-slate-400">
                  {activeMemoryCount}
                </span>
              </button>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
