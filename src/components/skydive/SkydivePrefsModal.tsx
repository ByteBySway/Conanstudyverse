import { useState } from 'react';
import { Download, Trash2, X } from 'lucide-react';
import { exportSkydiveDataJson } from '../../lib/skydive/storage';
import { VoicePresetPicker } from '../neuro-pwa/VoicePresetPicker';
import type { SkydiveLanguage, SkydivePrefs } from '../../lib/skydive/types';

interface SkydivePrefsModalProps {
  open: boolean;
  prefs: SkydivePrefs;
  onClose: () => void;
  onUpdatePrefs: (patch: Partial<SkydivePrefs>) => void;
  onClearAll: () => void;
}

const CLASSES = ['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10', 'Class 11', 'Class 12', 'College / Work'];
const BOARDS = ['CBSE', 'ICSE', 'State Board', 'JEE / NEET', 'General'];
const LANGUAGES: Array<{ id: SkydiveLanguage; label: string }> = [
  { id: 'hinglish', label: 'Hinglish' },
  { id: 'en-IN', label: 'English' },
  { id: 'hi-IN', label: 'हिन्दी' },
];

export function SkydivePrefsModal({
  open,
  prefs,
  onClose,
  onUpdatePrefs,
  onClearAll,
}: SkydivePrefsModalProps) {
  const [confirmClear, setConfirmClear] = useState(false);

  if (!open) return null;

  const handleExport = () => {
    const json = exportSkydiveDataJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `conan-neuro-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Workspace preferences"
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-xl border border-[#222222] bg-[#121212] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#222222] px-5 py-3.5">
          <h2 className="text-sm font-semibold text-[#F4F4F5]">Preferences</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close preferences"
            className="rounded-md p-1 text-[#A1A1AA] hover:bg-[#1C1C1C] hover:text-[#F4F4F5]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex max-h-[75vh] flex-col gap-4 overflow-y-auto px-5 py-4">
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-[#A1A1AA]">Display Name</span>
            <input
              type="text"
              value={prefs.displayName}
              onChange={(e) => onUpdatePrefs({ displayName: e.target.value })}
              maxLength={32}
              className="rounded-lg border border-[#222222] bg-[#0A0A0A] px-3 py-2 text-sm text-[#F4F4F5] outline-none focus:border-[#059669]"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-[#A1A1AA]">Class / Level</span>
              <select
                value={prefs.selectedClass}
                onChange={(e) => onUpdatePrefs({ selectedClass: e.target.value })}
                className="rounded-lg border border-[#222222] bg-[#0A0A0A] px-3 py-2 text-sm text-[#F4F4F5] outline-none focus:border-[#059669]"
              >
                {CLASSES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-[#A1A1AA]">Board / Track</span>
              <select
                value={prefs.educationBoard}
                onChange={(e) => onUpdatePrefs({ educationBoard: e.target.value })}
                className="rounded-lg border border-[#222222] bg-[#0A0A0A] px-3 py-2 text-sm text-[#F4F4F5] outline-none focus:border-[#059669]"
              >
                {BOARDS.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-[#A1A1AA]">Language</span>
            <div className="grid grid-cols-3 gap-1.5 rounded-lg border border-[#222222] bg-[#0A0A0A] p-1">
              {LANGUAGES.map((lang) => (
                <button
                  key={lang.id}
                  type="button"
                  onClick={() => onUpdatePrefs({ language: lang.id })}
                  className={`rounded-md py-1.5 text-xs font-medium transition-colors duration-150 ${
                    prefs.language === lang.id
                      ? 'bg-[#059669] text-white'
                      : 'text-[#A1A1AA] hover:text-[#F4F4F5]'
                  }`}
                >
                  {lang.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-2 border-t border-[#222222] pt-3">
            <label className="flex cursor-pointer items-center justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-[#F4F4F5]">Human Neural Voice</p>
                <p className="text-[11px] text-[#71717A]">
                  Use ElevenLabs / Neural TTS when listening to replies
                </p>
              </div>
              <input
                type="checkbox"
                checked={prefs.useNeuralVoice}
                onChange={(e) => onUpdatePrefs({ useNeuralVoice: e.target.checked })}
                className="h-4 w-4 accent-[#059669]"
              />
            </label>

            <VoicePresetPicker
              selectedPresetId={prefs.voicePresetId}
              language={prefs.language}
              preferNeural={prefs.useNeuralVoice}
              onSelect={(id) => onUpdatePrefs({ voicePresetId: id })}
              compact
            />
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-[#222222] pt-3">
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#222222] bg-[#0A0A0A] px-3 py-2 text-xs font-medium text-[#F4F4F5] hover:bg-[#171717]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export JSON</span>
            </button>

            {confirmClear ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="rounded-lg px-2.5 py-2 text-xs text-[#A1A1AA] hover:text-[#F4F4F5]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClearAll();
                    setConfirmClear(false);
                    onClose();
                  }}
                  className="rounded-lg bg-rose-600 px-3 py-2 text-xs font-medium text-white hover:bg-rose-500"
                >
                  Confirm Clear
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-300 hover:bg-rose-500/20"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Clear Local Data</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
