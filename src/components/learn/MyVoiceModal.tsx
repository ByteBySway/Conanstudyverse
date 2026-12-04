import { useEffect } from 'react';
import { Check, Loader2, Volume2, X } from 'lucide-react';
import type { UseLearnSpeechReturn } from '../../hooks/useLearnSpeech';
import type { LearnVoiceMode } from '../../lib/customVoiceStore';
import type { LearnLanguage } from '../../types/learn';

interface MyVoiceModalProps {
  open: boolean;
  language: LearnLanguage;
  speech: UseLearnSpeechReturn;
  onClose: () => void;
}

export function MyVoiceModal({ open, language, speech, onClose }: MyVoiceModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, open]);

  if (!open) return null;

  const handleTestVoice = () => {
    const sampleSentence =
      language === 'hindi'
        ? 'नमस्ते! अब मैं इस टॉपिक को तुम्हारे साथ आसान तरीके से समझाऊँगा।'
        : language === 'english'
          ? 'Hey! I am ready to explain your selected topic clearly step by step.'
          : 'Hey! Ab main is topic ko simple aur easy tarike se tumhare liye explain karunga.';
    speech.speak(sampleSentence, language);
  };

  const cloneConfigured = Boolean(speech.voiceStatus?.cloneConfigured);
  const ownerVoiceName = speech.voiceStatus?.ownerVoiceName || 'CONAN Voice';

  const sourceOptions: Array<{
    id: LearnVoiceMode;
    title: string;
    subtitle: string;
  }> = [
    ...(cloneConfigured
      ? [
          {
            id: 'owner_clone' as const,
            title: `${ownerVoiceName} (Studio Voice)`,
            subtitle: 'Uses CONAN’s dedicated studio voice on every lesson.',
          },
        ]
      : []),
    {
      id: 'studio_ai',
      title: 'CONAN Signature Voice',
      subtitle: 'Calm, warm conversational friend voice for Hinglish, Hindi & English lessons.',
    },
    {
      id: 'browser_tts',
      title: 'Instant Offline Voice',
      subtitle: 'Fast zero-network device speech synthesis.',
    },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="my-voice-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-white/12 bg-[#090c14] text-[#f5f7ff] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-white/10 px-5 py-3.5">
          <div className="min-w-0">
            <h2 id="my-voice-modal-title" className="truncate text-sm font-semibold text-white">
              Voice Settings
            </h2>
            <p className="mt-0.5 truncate text-xs text-slate-400">
              Choose how CONAN speaks while teaching
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Voice Settings"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 text-slate-400 hover:bg-white/[0.06] hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Voice Source Picker */}
        <div className="overflow-y-auto px-5 py-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
            Active Voice Output
          </p>
          <div className="mt-2.5 space-y-2">
            {sourceOptions.map((opt) => {
              const selected = speech.activeVoiceMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => speech.setVoiceMode(opt.id)}
                  className={`flex w-full items-start justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                    selected
                      ? 'border-blue-400/60 bg-blue-500/12 text-white'
                      : 'border-white/10 bg-[#0d111c] text-slate-200 hover:border-white/20'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold">{opt.title}</p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-slate-400">
                      {opt.subtitle}
                    </p>
                  </div>
                  {selected && (
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-blue-400" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 border-t border-white/10 bg-[#0b0e16] px-5 py-3">
          <button
            type="button"
            onClick={handleTestVoice}
            disabled={speech.isSynthesizing}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-slate-100 hover:border-blue-400/50 hover:bg-blue-500/12 disabled:opacity-50"
          >
            {speech.isSynthesizing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-400" aria-hidden="true" />
            ) : (
              <Volume2 className="h-3.5 w-3.5 text-blue-400" aria-hidden="true" />
            )}
            <span>Test Active Voice</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[36px] rounded-lg bg-white/10 px-4 py-1.5 text-xs font-semibold text-white hover:bg-white/15"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
