import { useEffect, useState } from 'react';
import { Check, Loader2, Play, Sparkles, Square, Volume2, X } from 'lucide-react';
import type { UseLearnSpeechReturn } from '../../hooks/useLearnSpeech';
import type {
  LearnVoiceMode,
  VoiceQualityMode,
  VoiceStylePresetId,
} from '../../lib/customVoiceStore';
import type { LearnLanguage } from '../../types/learn';

interface MyVoiceModalProps {
  open: boolean;
  language: LearnLanguage;
  speech: UseLearnSpeechReturn;
  onClose: () => void;
}

const FALLBACK_PERSONAS = [
  { id: 'kabir', name: 'Kabir', role: 'Calm Mentor', gender: 'male' as const, description: 'Warm, reassuring deeper voice' },
  { id: 'aarav', name: 'Aarav', role: 'Friendly Buddy', gender: 'male' as const, description: 'Upbeat, youthful dost voice' },
  { id: 'ananya', name: 'Ananya', role: 'Warm Tutor', gender: 'female' as const, description: 'Soft, clear didi voice' },
  { id: 'rohan', name: 'Rohan', role: 'Hype Coach', gender: 'male' as const, description: 'Energetic, punchy presenter' },
  { id: 'aria', name: 'Aria', role: 'Studio Narrator', gender: 'female' as const, description: 'Crisp documentary narrator' },
  { id: 'vikram', name: 'Vikram', role: 'Storyteller', gender: 'male' as const, description: 'Rich, grounded baritone' },
  { id: 'maya', name: 'Maya', role: 'Lively Guide', gender: 'female' as const, description: 'Breezy, expressive female voice' },
  { id: 'dev', name: 'Dev', role: 'Witty Dost', gender: 'male' as const, description: 'Playful, light-hearted friend' },
];

const FALLBACK_STYLE_PRESETS: Array<{ id: VoiceStylePresetId; label: string; description: string }> = [
  { id: 'friend', label: 'Best Friend', description: 'Casual, warm Hinglish conversation' },
  { id: 'mentor', label: 'Calm Tutor', description: 'Patient explanations with pauses' },
  { id: 'storyteller', label: 'Storyteller', description: 'Expressive highs & lows' },
  { id: 'revision', label: 'Quick Revision', description: 'Crisp, upbeat exam recap' },
  { id: 'calm', label: 'Late-Night Calm', description: 'Soft, soothing close-mic tone' },
];

const FALLBACK_QUALITY_MODES: Array<{ id: VoiceQualityMode; label: string; description: string }> = [
  { id: 'ultra_human', label: 'Ultra Human', description: 'Most natural breathing & warmth' },
  { id: 'live_hinglish', label: 'Live Hinglish', description: 'Native Indian accent, low latency' },
  { id: 'fast_hd', label: 'Fast HD', description: 'Quicker playback, balanced clarity' },
];

export function MyVoiceModal({ open, language, speech, onClose }: MyVoiceModalProps) {
  const [previewingId, setPreviewingId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, open]);

  useEffect(() => {
    if (!speech.isSpeaking && !speech.isSynthesizing) {
      setPreviewingId(null);
    }
  }, [speech.isSpeaking, speech.isSynthesizing]);

  if (!open) return null;

  const getSampleSentence = (personaName?: string) => {
    const who = personaName ? `Main ${personaName} hoon. ` : '';
    if (language === 'hindi') {
      return `${personaName ? `नमस्ते, मैं ${personaName} हूँ। ` : 'नमस्ते! '}अब मैं इस टॉपिक को तुम्हारे साथ बिल्कुल आसान तरीके से समझाऊँगा।`;
    }
    if (language === 'english') {
      return `${personaName ? `Hey, I'm ${personaName}. ` : 'Hey! '}Let me break this down simply so it clicks right away.`;
    }
    return `Hey buddy! ${who}Chalo is topic ko ekdum simple aur natural tarike se samajhte hain.`;
  };

  const handleTestVoice = () => {
    setPreviewingId(speech.voicePersonaId);
    speech.speak(getSampleSentence(speech.activeVoiceLabel), language);
  };

  const handlePreviewPersona = (personaId: string, name: string) => {
    if (previewingId === personaId && (speech.isSpeaking || speech.isSynthesizing)) {
      speech.stop();
      setPreviewingId(null);
      return;
    }
    speech.setVoicePersonaId(personaId);
    setPreviewingId(personaId);
    speech.speak(getSampleSentence(name), language, personaId);
  };

  const cloneConfigured = Boolean(speech.voiceStatus?.cloneConfigured);
  const elevenReady = Boolean(speech.voiceStatus?.elevenLabsConfigured);
  const ownerVoiceName = speech.voiceStatus?.ownerVoiceName || 'CONAN Voice';

  const personas =
    speech.voiceStatus?.personas && speech.voiceStatus.personas.length > 0
      ? speech.voiceStatus.personas
      : FALLBACK_PERSONAS;

  const stylePresets =
    speech.voiceStatus?.stylePresets && speech.voiceStatus.stylePresets.length > 0
      ? (speech.voiceStatus.stylePresets as Array<{ id: VoiceStylePresetId; label: string; description: string }>)
      : FALLBACK_STYLE_PRESETS;

  const qualityModes =
    speech.voiceStatus?.qualityModes && speech.voiceStatus.qualityModes.length > 0
      ? speech.voiceStatus.qualityModes
      : FALLBACK_QUALITY_MODES;

  const sourceOptions: Array<{
    id: LearnVoiceMode;
    title: string;
    subtitle: string;
  }> = [
    ...(cloneConfigured
      ? [
          {
            id: 'owner_clone' as const,
            title: `${ownerVoiceName} (Studio Clone)`,
            subtitle: 'Uses CONAN’s dedicated studio voice on every lesson.',
          },
        ]
      : []),
    {
      id: 'studio_ai',
      title: elevenReady ? 'ElevenLabs Studio Voices' : 'CONAN Human Neural Voices',
      subtitle: elevenReady
        ? 'Powered by ElevenLabs with human pacing, warmth, and emotion.'
        : '8 unique expressive neural voices (Gemini 3.8 Flash TTS + Live Hinglish failover). Applies to Chat, Learn & Motion.',
    },
    {
      id: 'browser_tts',
      title: 'Instant Offline Voice',
      subtitle: 'Zero-network device speech (picks the best natural Indian voice on your device).',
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
      <div className="flex max-h-[90dvh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-white/12 bg-[#090c14] text-[#f5f7ff] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-white/10 px-5 py-3.5">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 id="my-voice-modal-title" className="truncate text-sm font-semibold text-white">
                Voice Studio
              </h2>
              <span
                className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                  elevenReady
                    ? 'bg-emerald-500/15 text-emerald-300'
                    : 'bg-blue-500/15 text-blue-300'
                }`}
              >
                {elevenReady ? 'ElevenLabs Active' : 'Ultra Human HD'}
              </span>
            </div>
            <p className="mt-0.5 truncate text-xs text-slate-400">
              Pick a natural human voice &amp; speaking style for Chat, Learn &amp; Motion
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

        {/* Body */}
        <div className="overflow-y-auto px-5 py-4 space-y-5">
          {/* Voice Engine */}
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
              Voice Engine
            </p>
            <div className="mt-2 space-y-2">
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

          {speech.activeVoiceMode === 'studio_ai' && (
            <>
              {/* Speaker Presets */}
              <div>
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                    Voice Presets ({personas.length} Unique Speakers)
                  </p>
                  <span className="text-[10px] text-slate-500">Tap play to preview</span>
                </div>
                <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {personas.map((p) => {
                    const active = speech.voicePersonaId === p.id;
                    const isThisPreviewing =
                      previewingId === p.id && (speech.isSynthesizing || speech.isSpeaking);
                    return (
                      <div
                        key={p.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => speech.setVoicePersonaId(p.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            speech.setVoicePersonaId(p.id);
                          }
                        }}
                        className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition-colors cursor-pointer ${
                          active
                            ? 'border-blue-400/70 bg-blue-500/14 text-white'
                            : 'border-white/10 bg-[#0d111c] text-slate-200 hover:border-white/25'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-semibold truncate">{p.name}</span>
                            <span className="text-[10px] text-slate-400 truncate">{p.role}</span>
                          </div>
                          <p className="mt-0.5 line-clamp-1 text-[10px] text-slate-400">
                            {p.description}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handlePreviewPersona(p.id, p.name);
                          }}
                          aria-label={`Preview ${p.name} voice`}
                          title={`Preview ${p.name}`}
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                            isThisPreviewing
                              ? 'border-blue-400/60 bg-blue-500/20 text-blue-200'
                              : 'border-white/12 bg-white/[0.04] text-slate-300 hover:border-blue-400/50 hover:text-white'
                          }`}
                        >
                          {previewingId === p.id && speech.isSynthesizing ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          ) : previewingId === p.id && speech.isSpeaking ? (
                            <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                          ) : (
                            <Play className="h-3.5 w-3.5 ml-0.5" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Speaking Style Presets */}
              <div>
                <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                  <Sparkles className="h-3 w-3 text-blue-400" aria-hidden="true" />
                  Speaking Style Preset
                </p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {stylePresets.map((preset) => {
                    const active = speech.stylePresetId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        title={preset.description}
                        onClick={() => speech.setStylePresetId(preset.id)}
                        className={`min-h-[34px] rounded-lg border px-3 py-1.5 text-left transition-colors ${
                          active
                            ? 'border-blue-400/70 bg-blue-500/18 text-white'
                            : 'border-white/10 bg-[#0d111c] text-slate-300 hover:border-white/25 hover:text-white'
                        }`}
                      >
                        <span className="text-xs font-medium">{preset.label}</span>
                      </button>
                    );
                  })}
                </div>
                <p className="mt-1.5 text-[11px] text-slate-400">
                  {stylePresets.find((s) => s.id === speech.stylePresetId)?.description}
                </p>
              </div>

              {/* Voice Quality Mode */}
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                  Quality &amp; Accent Mode
                </p>
                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {qualityModes.map((qm) => {
                    const active = speech.qualityMode === qm.id;
                    return (
                      <button
                        key={qm.id}
                        type="button"
                        onClick={() => speech.setQualityMode(qm.id)}
                        className={`rounded-xl border px-3 py-2 text-left transition-colors ${
                          active
                            ? 'border-blue-400/70 bg-blue-500/15 text-white'
                            : 'border-white/10 bg-[#0d111c] text-slate-300 hover:border-white/25'
                        }`}
                      >
                        <p className="text-xs font-semibold">{qm.label}</p>
                        <p className="mt-0.5 text-[10px] leading-snug text-slate-400">
                          {qm.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 border-t border-white/10 bg-[#0b0e16] px-5 py-3">
          <button
            type="button"
            onClick={handleTestVoice}
            disabled={speech.isSynthesizing}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-3.5 py-1.5 text-xs font-medium text-slate-100 hover:border-blue-400/50 hover:bg-blue-500/12 disabled:opacity-50"
          >
            {speech.isSynthesizing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-400" aria-hidden="true" />
            ) : (
              <Volume2 className="h-3.5 w-3.5 text-blue-400" aria-hidden="true" />
            )}
            <span>Test {speech.activeVoiceLabel}</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-500"
          >
            Save &amp; Done
          </button>
        </div>
      </div>
    </div>
  );
}
