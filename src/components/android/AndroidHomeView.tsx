import { useState, type FormEvent } from 'react';
import {
  ArrowRight,
  ArrowUp,
  Brain,
  Calculator,
  Clapperboard,
  ImagePlus,
  Lightbulb,
  LogIn,
  MessageSquare,
  Mic,
  Pencil,
  Sparkles,
  Volume2,
} from 'lucide-react';
import type { ConanConversation } from '../../types/conan';
import { triggerHaptic } from '../../lib/capacitorBridge';
import { ConanLogoMark } from '../ConanLogoMark';

interface AndroidHomeViewProps {
  displayName?: string | null;
  isGuest: boolean;
  guestTurnsRemaining?: number;
  guestTurnLimit?: number;
  conversations: ConanConversation[];
  onSubmitPrompt: (text: string) => void;
  onSelectConversation: (convId: string) => void;
  onOpenHistory: () => void;
  onOpenImageStudio: () => void;
  onOpenVideoStudio: () => void;
  onOpenMotion?: () => void;
  onOpenVoiceStudio: () => void;
  onRequireAuth?: () => void;
}

const SUGGESTED_PROMPTS = [
  {
    title: 'Solve step by step',
    subtitle: 'Maths, physics & verified answers',
    prompt: 'Solve this problem step by step, verify the result, and explain each step clearly: ',
    icon: Calculator,
  },
  {
    title: 'Explain simply',
    subtitle: 'Easy words & real-life examples',
    prompt: 'Explain this topic simply like a smart friend, with a real-life example: ',
    icon: Lightbulb,
  },
  {
    title: 'Write & debug code',
    subtitle: 'Clean fixes and root-cause help',
    prompt: 'Help me write or debug this code with a clear root cause and working fix: ',
    icon: Brain,
  },
  {
    title: 'Draft notes or plans',
    subtitle: 'Sharp, concise, ready to use',
    prompt: 'Draft a clear, concise, ready-to-use version of this: ',
    icon: Pencil,
  },
];

function getTimeGreeting(displayName?: string | null, isGuest?: boolean): string {
  const hour = new Date().getHours();
  const base = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  if (isGuest || !displayName) return base;
  const first = displayName.trim().split(/\s+/)[0];
  if (!first || first.toLowerCase() === 'guest') return base;
  return `${base}, ${first}`;
}

export function AndroidHomeView({
  displayName,
  isGuest,
  guestTurnsRemaining = 0,
  guestTurnLimit = 5,
  conversations,
  onSubmitPrompt,
  onSelectConversation,
  onOpenHistory,
  onOpenImageStudio,
  onOpenVideoStudio,
  onOpenMotion,
  onOpenVoiceStudio,
  onRequireAuth,
}: AndroidHomeViewProps) {
  const [quickDraft, setQuickDraft] = useState('');

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = quickDraft.trim();
    if (!trimmed) return;
    triggerHaptic('light');
    setQuickDraft('');
    onSubmitPrompt(trimmed);
  };

  const recentItems = conversations.slice(0, 3);

  return (
    <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-y-contain px-4 pt-4 pb-6">
      <div className="mx-auto w-full max-w-lg space-y-6">
        {/* Greeting Header */}
        <section className="space-y-1.5 pt-1">
          <div className="flex items-center gap-2.5">
            <ConanLogoMark className="h-8 w-8 shrink-0" />
            <span className="font-display text-xs font-semibold tracking-[0.2em] text-slate-500 uppercase dark:text-slate-400">
              CONAN AI
            </span>
          </div>
          <h1
            className="pt-1 font-display text-[26px] leading-tight font-semibold tracking-tight text-slate-950 dark:text-white"
            style={{ textWrap: 'balance' }}
          >
            {getTimeGreeting(displayName, isGuest)}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {isGuest
              ? `Guest trial · ${guestTurnsRemaining} of ${guestTurnLimit} free chats left`
              : 'What would you like to learn, build, or solve today?'}
          </p>
        </section>

        {/* ChatGPT-style Pill Quick Chat Input */}
        <div className="space-y-3">
          <form
            onSubmit={handleSubmit}
            className="rounded-full border border-slate-900/12 bg-white p-1.5 pl-4 shadow-sm transition-colors focus-within:border-slate-900/35 dark:border-white/12 dark:bg-[#14171f] dark:focus-within:border-white/30"
          >
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={quickDraft}
                onChange={(e) => setQuickDraft(e.target.value)}
                enterKeyHint="send"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                placeholder="Ask anything…"
                aria-label="Ask CONAN anything"
                className="conan-bare-input min-h-[42px] min-w-0 flex-1 bg-transparent text-[15px] text-slate-900 caret-[#10b981] placeholder:text-slate-400 focus:outline-none dark:text-white dark:placeholder:text-slate-500"
              />
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('light');
                  onOpenVoiceStudio();
                }}
                aria-label="Open voice studio"
                className="conan-press flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-600 transition-colors hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10"
              >
                <Mic className="h-[18px] w-[18px]" aria-hidden="true" />
              </button>
              <button
                type="submit"
                disabled={!quickDraft.trim()}
                aria-label="Start chat"
                className="conan-press flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-900 text-white transition-colors hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-400 dark:bg-white dark:text-slate-950 dark:disabled:bg-white/12 dark:disabled:text-slate-500"
              >
                <ArrowUp className="h-[18px] w-[18px]" aria-hidden="true" />
              </button>
            </div>
          </form>

          {/* Horizontal Quick-Action Pill Chips */}
          <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {SUGGESTED_PROMPTS.map((chip) => {
              const ChipIcon = chip.icon;
              return (
                <button
                  key={`chip-${chip.title}`}
                  type="button"
                  onClick={() => {
                    triggerHaptic('light');
                    onSubmitPrompt(chip.prompt);
                  }}
                  className="conan-press inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-slate-900/10 bg-white px-3.5 text-xs font-medium text-slate-700 transition-colors active:bg-slate-100 dark:border-white/10 dark:bg-[#11141c] dark:text-slate-200 dark:active:bg-white/10"
                >
                  <ChipIcon className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                  <span>{chip.title}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Quick-Access Features (2x2 clean grid) */}
        <section className="space-y-2.5">
          <h2 className="px-0.5 text-xs font-semibold tracking-wider text-slate-500 uppercase dark:text-slate-400">
            Quick Access
          </h2>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                onOpenImageStudio();
              }}
              className="conan-press flex min-h-[76px] flex-col items-start justify-between rounded-2xl border border-slate-900/8 bg-white p-3.5 text-left transition-colors hover:border-blue-500/40 dark:border-white/8 dark:bg-[#11141c]"
            >
              <ImagePlus className="h-5 w-5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
              <div className="min-w-0 pt-2">
                <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                  Image Studio
                </p>
                <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                  Study posters
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                onOpenVideoStudio();
              }}
              className="conan-press flex min-h-[76px] flex-col items-start justify-between rounded-2xl border border-slate-900/8 bg-white p-3.5 text-left transition-colors hover:border-indigo-500/40 dark:border-white/8 dark:bg-[#11141c]"
            >
              <Clapperboard className="h-5 w-5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
              <div className="min-w-0 pt-2">
                <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                  Video Studio
                </p>
                <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                  Explainer MP4
                </p>
              </div>
            </button>

            {onOpenMotion && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('light');
                  onOpenMotion();
                }}
                className="conan-press flex min-h-[76px] flex-col items-start justify-between rounded-2xl border border-slate-900/8 bg-white p-3.5 text-left transition-colors hover:border-violet-500/40 dark:border-white/8 dark:bg-[#11141c]"
              >
                <Sparkles className="h-5 w-5 text-violet-600 dark:text-violet-400" aria-hidden="true" />
                <div className="min-w-0 pt-2">
                  <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                    CONAN Motion
                  </p>
                  <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                    Storyboards
                  </p>
                </div>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                onOpenVoiceStudio();
              }}
              className="conan-press flex min-h-[76px] flex-col items-start justify-between rounded-2xl border border-slate-900/8 bg-white p-3.5 text-left transition-colors hover:border-amber-500/40 dark:border-white/8 dark:bg-[#11141c]"
            >
              <Volume2 className="h-5 w-5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              <div className="min-w-0 pt-2">
                <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                  Voice Studio
                </p>
                <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                  Speech presets
                </p>
              </div>
            </button>
          </div>
        </section>

        {/* Suggested Prompts */}
        <section className="space-y-2.5">
          <h2 className="px-0.5 text-xs font-semibold tracking-wider text-slate-500 uppercase dark:text-slate-400">
            Try Asking
          </h2>
          <div className="divide-y divide-slate-900/6 overflow-hidden rounded-2xl border border-slate-900/8 bg-white dark:divide-white/6 dark:border-white/8 dark:bg-[#11141c]">
            {SUGGESTED_PROMPTS.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.title}
                  type="button"
                  onClick={() => {
                    triggerHaptic('light');
                    onSubmitPrompt(item.prompt);
                  }}
                  className="conan-press flex min-h-[56px] w-full items-center gap-3 px-3.5 py-3 text-left transition-colors active:bg-slate-100 dark:active:bg-white/[0.04]"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700 dark:bg-white/[0.06] dark:text-slate-200">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-900 dark:text-white">
                      {item.title}
                    </p>
                    <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                      {item.subtitle}
                    </p>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                </button>
              );
            })}
          </div>
        </section>

        {/* Recent Conversations OR Guest Sign-In Card */}
        {isGuest ? (
          <section className="rounded-2xl border border-slate-900/8 bg-white p-4 dark:border-white/8 dark:bg-[#11141c]">
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              Save your conversations
            </p>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              Sign in free to sync chat history across devices, upload study photos, and unlock higher daily limits.
            </p>
            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                onRequireAuth?.();
              }}
              className="conan-press mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-slate-900 text-sm font-semibold text-white dark:bg-white dark:text-slate-950"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              <span>Sign In Free</span>
            </button>
          </section>
        ) : recentItems.length > 0 ? (
          <section className="space-y-2.5">
            <div className="flex items-center justify-between px-0.5">
              <h2 className="text-xs font-semibold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                Recent Chats
              </h2>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('light');
                  onOpenHistory();
                }}
                className="text-xs font-medium text-blue-600 dark:text-blue-400"
              >
                See all
              </button>
            </div>
            <div className="divide-y divide-slate-900/6 overflow-hidden rounded-2xl border border-slate-900/8 bg-white dark:divide-white/6 dark:border-white/8 dark:bg-[#11141c]">
              {recentItems.map((conv) => (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => {
                    triggerHaptic('light');
                    onSelectConversation(conv.id);
                  }}
                  className="conan-press flex min-h-[56px] w-full items-center gap-3 px-3.5 py-3 text-left transition-colors active:bg-slate-100 dark:active:bg-white/[0.04]"
                >
                  <MessageSquare
                    className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400"
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-900 dark:text-white">
                      {conv.title}
                    </p>
                    {conv.lastMessagePreview && (
                      <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                        {conv.lastMessagePreview}
                      </p>
                    )}
                  </div>
                </button>
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
}
