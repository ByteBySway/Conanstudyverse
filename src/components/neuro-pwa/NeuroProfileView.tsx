import { useState } from 'react';
import {
  Download,
  ExternalLink,
  Plus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';
import { VoicePresetPicker } from './VoicePresetPicker';
import { exportNeuroDataJson } from '../../lib/neuro/storage';
import type {
  NeuroLanguage,
  NeuroMemoryItem,
  NeuroPreferences,
} from '../../lib/neuro/types';

interface NeuroProfileViewProps {
  prefs: NeuroPreferences;
  memories: NeuroMemoryItem[];
  isSignedIn: boolean;
  userEmail?: string;
  onUpdatePrefs: (patch: Partial<NeuroPreferences>) => void;
  onAddMemory: (text: string) => void;
  onRemoveMemory: (id: string) => void;
  onClearAllData: () => void;
  onOpenOverview: () => void;
  onOpenPrivacyPolicy: () => void;
}

const CLASSES = [
  'Class 6',
  'Class 7',
  'Class 8',
  'Class 9',
  'Class 10',
  'Class 11',
  'Class 12',
  'JEE / NEET',
  'College / Daily',
];

const BOARDS = ['CBSE', 'ICSE', 'NCERT', 'State Board', 'General'];

export function NeuroProfileView({
  prefs,
  memories,
  isSignedIn,
  userEmail,
  onUpdatePrefs,
  onAddMemory,
  onRemoveMemory,
  onClearAllData,
  onOpenOverview,
  onOpenPrivacyPolicy,
}: NeuroProfileViewProps) {
  const [memoryDraft, setMemoryDraft] = useState('');
  const [confirmWipe, setConfirmWipe] = useState(false);

  const handleExport = () => {
    const json = exportNeuroDataJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `conan-neuro-data-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 pb-12 pt-6 sm:px-6">
      {/* Header / Account Card */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#0B1021]/85 p-5">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#60A5FA]">
            {isSignedIn ? 'Signed-in Account' : 'Guest Mode (Local-First)'}
          </p>
          <h2 className="font-display mt-1 text-xl font-semibold text-[#F5F7FF]">
            {prefs.displayName || 'Student'}
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            {userEmail || 'Saved chats & preferences stay inside your browser storage.'}
          </p>
        </div>
        <PWAInstallButton />
      </section>

      {/* Study & Voice Preferences */}
      <section className="space-y-4 rounded-2xl border border-white/10 bg-[#0B1021]/85 p-5">
        <h3 className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-300">
          Preferences
        </h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1.5 text-xs text-slate-300">
            <span>Display Name</span>
            <input
              type="text"
              value={prefs.displayName}
              onChange={(e) => onUpdatePrefs({ displayName: e.target.value.slice(0, 40) })}
              className="w-full rounded-xl border border-white/12 bg-[#05070E] px-3 py-2 text-sm text-white focus:border-[#2E7DFF] focus:outline-none"
            />
          </label>
          <label className="space-y-1.5 text-xs text-slate-300">
            <span>Voice &amp; Reply Language</span>
            <select
              value={prefs.language}
              onChange={(e) => onUpdatePrefs({ language: e.target.value as NeuroLanguage })}
              className="w-full rounded-xl border border-white/12 bg-[#05070E] px-3 py-2 text-sm text-white focus:border-[#2E7DFF] focus:outline-none"
            >
              <option value="hinglish">Hinglish (Natural Mix)</option>
              <option value="en-IN">English (India)</option>
              <option value="hi-IN">Hindi (हिन्दी)</option>
            </select>
          </label>
          <label className="space-y-1.5 text-xs text-slate-300">
            <span>Class / Level</span>
            <select
              value={prefs.selectedClass}
              onChange={(e) => onUpdatePrefs({ selectedClass: e.target.value })}
              className="w-full rounded-xl border border-white/12 bg-[#05070E] px-3 py-2 text-sm text-white focus:border-[#2E7DFF] focus:outline-none"
            >
              {CLASSES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1.5 text-xs text-slate-300">
            <span>Board / Track</span>
            <select
              value={prefs.board}
              onChange={(e) => onUpdatePrefs({ board: e.target.value })}
              className="w-full rounded-xl border border-white/12 bg-[#05070E] px-3 py-2 text-sm text-white focus:border-[#2E7DFF] focus:outline-none"
            >
              {BOARDS.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="space-y-2.5 border-t border-white/10 pt-3">
          <label className="flex cursor-pointer items-center justify-between gap-3 text-sm text-slate-200">
            <span>Prefer neural studio voice when available</span>
            <input
              type="checkbox"
              checked={prefs.useNeuralTtsWhenAvailable}
              onChange={(e) => onUpdatePrefs({ useNeuralTtsWhenAvailable: e.target.checked })}
              className="h-4 w-4 accent-[#2E7DFF]"
            />
          </label>
          <label className="flex cursor-pointer items-center justify-between gap-3 text-sm text-slate-200">
            <span>Use saved study notes as chat context</span>
            <input
              type="checkbox"
              checked={prefs.consentMemoryStorage}
              onChange={(e) => onUpdatePrefs({ consentMemoryStorage: e.target.checked })}
              className="h-4 w-4 accent-[#2E7DFF]"
            />
          </label>
        </div>

        <div className="border-t border-white/10 pt-4">
          <VoicePresetPicker
            selectedPresetId={prefs.voicePresetId}
            language={prefs.language}
            preferNeural={prefs.useNeuralTtsWhenAvailable}
            onSelect={(id) => onUpdatePrefs({ voicePresetId: id })}
          />
        </div>
      </section>

      {/* User-Controlled Saved Memories */}
      <section className="space-y-3 rounded-2xl border border-white/10 bg-[#0B1021]/85 p-5">
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-300">
            Saved Memory Notes
          </h3>
          <p className="mt-1 text-xs text-slate-400">
            Add short preferences CONAN NEURO should remember (stored locally on your device).
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!memoryDraft.trim()) return;
            onAddMemory(memoryDraft.trim());
            setMemoryDraft('');
          }}
          className="flex gap-2"
        >
          <input
            type="text"
            value={memoryDraft}
            onChange={(e) => setMemoryDraft(e.target.value)}
            placeholder="e.g., Explain numericals step by step first"
            className="flex-1 rounded-xl border border-white/12 bg-[#05070E] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-[#2E7DFF] focus:outline-none"
          />
          <button
            type="submit"
            disabled={!memoryDraft.trim()}
            className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-[#2E7DFF] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#3B82F6] disabled:opacity-40"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add</span>
          </button>
        </form>

        {memories.length === 0 ? (
          <p className="text-xs text-slate-500">No saved memory notes yet.</p>
        ) : (
          <ul className="space-y-2">
            {memories.map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#05070E]/70 px-3 py-2 text-xs text-slate-200"
              >
                <span className="min-w-0 flex-1">{item.text}</span>
                <button
                  type="button"
                  onClick={() => onRemoveMemory(item.id)}
                  aria-label="Remove memory"
                  className="rounded p-1 text-slate-500 hover:bg-rose-500/20 hover:text-rose-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* DPDP Act 2023 Privacy & Data Controls */}
      <section className="space-y-3 rounded-2xl border border-white/10 bg-[#0B1021]/85 p-5">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-[#60A5FA]">
          <ShieldCheck className="h-4 w-4" />
          <span>Privacy &amp; Data Control (DPDP Act 2023)</span>
        </div>
        <p className="text-xs leading-relaxed text-slate-400">
          Your CONAN NEURO chat history, memories, and preferences stay on this device unless you
          actively send a doubt to CONAN AI&apos;s server. Export or erase all local data anytime.
        </p>
        <div className="flex flex-wrap gap-2.5 pt-1">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/12 bg-[#05070E] px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-white/25"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export My Data</span>
          </button>
          <button
            type="button"
            onClick={() => setConfirmWipe(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/30 bg-rose-500/10 px-3.5 py-2 text-xs font-medium text-rose-200 hover:bg-rose-500/20"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Delete Local Data</span>
          </button>
          <button
            type="button"
            onClick={onOpenOverview}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/12 bg-[#05070E] px-3.5 py-2 text-xs font-medium text-slate-300 hover:border-[#2E7DFF]/50 hover:text-white"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span>About &amp; Android Build</span>
          </button>
          <button
            type="button"
            onClick={onOpenPrivacyPolicy}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/12 bg-[#05070E] px-3.5 py-2 text-xs font-medium text-slate-300 hover:text-white"
          >
            <span>Privacy Policy</span>
          </button>
        </div>

        {confirmWipe && (
          <div className="mt-2 rounded-xl border border-rose-400/35 bg-rose-500/12 p-3.5 text-xs text-rose-100">
            <p className="font-medium">
              Delete all saved CONAN NEURO chats, memory notes, and preferences from this browser?
            </p>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={() => {
                  onClearAllData();
                  setConfirmWipe(false);
                }}
                className="rounded-lg bg-rose-500 px-3 py-1.5 font-semibold text-white hover:bg-rose-400"
              >
                Yes, Delete All
              </button>
              <button
                type="button"
                onClick={() => setConfirmWipe(false)}
                className="rounded-lg border border-white/15 px-3 py-1.5 text-slate-200 hover:bg-white/10"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
