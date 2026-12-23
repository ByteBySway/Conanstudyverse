import {
  Calendar,
  Camera,
  ChevronRight,
  ExternalLink,
  FileText,
  MessageCircle,
  Mic,
  Search,
  Sparkles,
  Youtube,
} from 'lucide-react';
import { NeuroOrb } from './NeuroOrb';
import { getQuickDailyActions } from '../../lib/neuro/dailyActions';
import type { NeuroChatThread, NeuroTab } from '../../lib/neuro/types';

interface NeuroHomeViewProps {
  displayName: string;
  selectedClass: string;
  threads: NeuroChatThread[];
  onStartVoice: () => void;
  onQuickAction: (action: 'photo' | 'pdf' | 'youtube' | 'task') => void;
  onOpenThread: (threadId: string) => void;
  onSwitchTab: (tab: NeuroTab) => void;
}

export function NeuroHomeView({
  displayName,
  selectedClass,
  threads,
  onStartVoice,
  onQuickAction,
  onOpenThread,
  onSwitchTab,
}: NeuroHomeViewProps) {
  const dailyLinks = getQuickDailyActions(`${selectedClass} Revision`);

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-8 px-4 pb-10 pt-6 sm:px-6">
      {/* Minimal Centerpiece Orb & Voice Trigger */}
      <section className="relative flex flex-col items-center overflow-hidden rounded-3xl border border-white/10 bg-[#0B1021]/75 px-5 py-9 text-center backdrop-blur-md sm:py-11">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 h-64 w-64 rounded-full bg-[#2E7DFF]/15 blur-3xl"
        />
        <p className="relative text-[11px] font-semibold uppercase tracking-[0.26em] text-[#60A5FA]">
          CONAN NEURO
        </p>
        <h1 className="font-display relative mt-2 text-2xl font-semibold tracking-tight text-[#F5F7FF] sm:text-3xl">
          Hey {displayName}, ready to think out loud?
        </h1>
        <p className="relative mt-1.5 max-w-md text-sm text-slate-400">
          Speak in Hinglish, Hindi, or English — or snap a doubt and watch it come alive on the
          Live Tutor Board.
        </p>

        <div className="relative mt-6">
          <NeuroOrb
            state="idle"
            size="lg"
            onClick={onStartVoice}
            ariaLabel="Activate Neuro Voice"
          />
        </div>

        <button
          type="button"
          onClick={onStartVoice}
          className="relative mt-5 inline-flex items-center gap-2.5 rounded-full bg-gradient-to-r from-[#2E7DFF] to-[#7C3AED] px-6 py-3 text-sm font-semibold text-white shadow-[0_0_28px_rgba(46,125,255,0.4)] transition hover:brightness-110 active:scale-[0.98]"
        >
          <Mic className="h-4 w-4" />
          <span>Tap to Speak</span>
        </button>
      </section>

      {/* Quick Action Chips */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">
            Quick Actions
          </h2>
          <button
            type="button"
            onClick={() => onSwitchTab('board')}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#60A5FA] hover:text-white"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Open Live Board</span>
          </button>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <button
            type="button"
            onClick={() => onQuickAction('photo')}
            className="group flex flex-col items-start gap-2.5 rounded-2xl border border-white/10 bg-[#0B1021]/80 p-4 text-left transition hover:border-[#2E7DFF]/50 hover:bg-[#101833]"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#2E7DFF]/15 text-[#60A5FA]">
              <Camera className="h-4 w-4" />
            </span>
            <div>
              <p className="text-sm font-semibold text-[#F5F7FF]">Photo Doubt</p>
              <p className="mt-0.5 text-xs text-slate-400">Camera or gallery</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onQuickAction('pdf')}
            className="group flex flex-col items-start gap-2.5 rounded-2xl border border-white/10 bg-[#0B1021]/80 p-4 text-left transition hover:border-[#7C3AED]/50 hover:bg-[#101833]"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#7C3AED]/15 text-[#A78BFA]">
              <FileText className="h-4 w-4" />
            </span>
            <div>
              <p className="text-sm font-semibold text-[#F5F7FF]">PDF Explain</p>
              <p className="mt-0.5 text-xs text-slate-400">Extract &amp; teach</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onQuickAction('youtube')}
            className="group flex flex-col items-start gap-2.5 rounded-2xl border border-white/10 bg-[#0B1021]/80 p-4 text-left transition hover:border-white/25 hover:bg-[#101833]"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 text-slate-200">
              <Youtube className="h-4 w-4" />
            </span>
            <div>
              <p className="text-sm font-semibold text-[#F5F7FF]">YouTube Summary</p>
              <p className="mt-0.5 text-xs text-slate-400">Paste video link</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onQuickAction('task')}
            className="group flex flex-col items-start gap-2.5 rounded-2xl border border-white/10 bg-[#0B1021]/80 p-4 text-left transition hover:border-[#2E7DFF]/50 hover:bg-[#101833]"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#2E7DFF]/15 text-[#60A5FA]">
              <Calendar className="h-4 w-4" />
            </span>
            <div>
              <p className="text-sm font-semibold text-[#F5F7FF]">Daily Task</p>
              <p className="mt-0.5 text-xs text-slate-400">1-tap helper links</p>
            </div>
          </button>
        </div>
      </section>

      {/* 1-Tap Daily Helper Action Links */}
      <section>
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">
          Daily Helper Links
        </h2>
        <div className="grid gap-2.5 sm:grid-cols-3">
          {dailyLinks.map((link) => (
            <a
              key={link.id}
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#0B1021]/70 px-3.5 py-3 transition hover:border-[#2E7DFF]/45 hover:bg-[#101833]"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/5 text-[#60A5FA]">
                  {link.kind === 'whatsapp' && <MessageCircle className="h-4 w-4" />}
                  {link.kind === 'calendar' && <Calendar className="h-4 w-4" />}
                  {link.kind === 'search' && <Search className="h-4 w-4" />}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-[#F5F7FF]">{link.title}</p>
                  <p className="truncate text-[11px] text-slate-400">{link.subtitle}</p>
                </div>
              </div>
              <ExternalLink className="h-3.5 w-3.5 shrink-0 text-slate-500" />
            </a>
          ))}
        </div>
      </section>

      {/* Recent Chats */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">
            Recent Chats
          </h2>
          {threads.length > 0 && (
            <button
              type="button"
              onClick={() => onSwitchTab('chat')}
              className="text-xs font-medium text-slate-400 hover:text-white"
            >
              View all
            </button>
          )}
        </div>

        {threads.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/12 bg-[#0B1021]/45 px-5 py-6 text-center">
            <p className="text-sm text-slate-300">No conversations yet.</p>
            <p className="mt-1 text-xs text-slate-500">
              Start a voice session or ask a study doubt — your recent chats stay saved on this
              device.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {threads.slice(0, 4).map((thread) => (
              <button
                key={thread.id}
                type="button"
                onClick={() => onOpenThread(thread.id)}
                className="flex w-full items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#0B1021]/75 px-4 py-3 text-left transition hover:border-white/20 hover:bg-[#101833]"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-[#F5F7FF]">{thread.title}</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {thread.messages.length} message{thread.messages.length === 1 ? '' : 's'}
                  </p>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
