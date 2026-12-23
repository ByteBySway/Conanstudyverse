import { useEffect, useRef, useState } from 'react';
import { AudioLines, Play, Square, Sparkles } from 'lucide-react';
import {
  NEURO_VOICE_PRESETS,
  OWNER_CLONE_PRESET,
  type NeuroVoicePreset,
} from '../../lib/neuro/voicePresets';
import {
  createHybridTtsEngine,
  getCachedVoiceStatus,
  type TtsEngine,
  type TtsEngineKind,
} from '../../lib/neuro/voiceEngines';
import type { NeuroLanguage } from '../../lib/neuro/types';

interface VoicePresetPickerProps {
  selectedPresetId: string;
  language: NeuroLanguage;
  preferNeural: boolean;
  compact?: boolean;
  onSelect: (presetId: string) => void;
}

export function VoicePresetPicker({
  selectedPresetId,
  language,
  preferNeural,
  compact = false,
  onSelect,
}: VoicePresetPickerProps) {
  const [elevenLabsConfigured, setElevenLabsConfigured] = useState(false);
  const [cartesiaConfigured, setCartesiaConfigured] = useState(false);
  const [geminiLiveAvailable, setGeminiLiveAvailable] = useState(false);
  const [cloneConfigured, setCloneConfigured] = useState(false);
  const [neuralReady, setNeuralReady] = useState(false);
  const [ownerVoiceName, setOwnerVoiceName] = useState('Cloned Voice');
  const [previewingId, setPreviewingId] = useState<string | null>(null);
  const [lastEngine, setLastEngine] = useState<TtsEngineKind | null>(null);
  const ttsRef = useRef<TtsEngine | null>(null);

  useEffect(() => {
    ttsRef.current = createHybridTtsEngine();
    void getCachedVoiceStatus().then((status) => {
      setElevenLabsConfigured(Boolean(status.elevenLabsConfigured));
      setCartesiaConfigured(Boolean(status.cartesiaConfigured));
      setGeminiLiveAvailable(Boolean(status.geminiLiveAvailable));
      setCloneConfigured(status.cloneConfigured);
      setNeuralReady(status.neuralTtsAvailable);
      if (status.ownerVoiceName) setOwnerVoiceName(status.ownerVoiceName);
    });
    return () => {
      ttsRef.current?.stop();
    };
  }, []);

  const presets: NeuroVoicePreset[] = cloneConfigured
    ? [{ ...OWNER_CLONE_PRESET, name: ownerVoiceName }, ...NEURO_VOICE_PRESETS]
    : NEURO_VOICE_PRESETS;

  const handlePreview = async (preset: NeuroVoicePreset) => {
    if (previewingId === preset.id) {
      ttsRef.current?.stop();
      setPreviewingId(null);
      return;
    }
    setPreviewingId(preset.id);
    await ttsRef.current?.speak({
      text: preset.sampleLine[language] || preset.sampleLine.hinglish,
      language,
      preferNeural,
      presetId: preset.id,
      onEngineUsed: (engine) => setLastEngine(engine),
      onEnd: () => setPreviewingId(null),
      onError: () => setPreviewingId(null),
    });
  };

  const engineBadge = elevenLabsConfigured
    ? 'ElevenLabs Active'
    : cartesiaConfigured
      ? 'Cartesia Sonic Live'
      : geminiLiveAvailable || (neuralReady && preferNeural)
        ? 'Gemini 4 Live · Hinglish Ready'
        : 'Offline Fallback Mode';

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-300">
          <AudioLines className="h-3.5 w-3.5 text-[#60A5FA]" />
          <span>Voice Presets</span>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-[#0B1021] px-2.5 py-0.5 text-[10px] font-medium text-slate-300">
          <Sparkles className="h-2.5 w-2.5 text-[#A78BFA]" />
          {lastEngine === 'owner_clone'
            ? 'Playing ElevenLabs Clone'
            : lastEngine === 'elevenlabs'
              ? 'Playing ElevenLabs'
              : lastEngine === 'cartesia'
                ? 'Streaming Cartesia Live'
                : lastEngine === 'gemini_live'
                  ? 'Streaming Gemini Live'
                  : lastEngine === 'gemini_neural'
                    ? 'Playing Studio Neural Voice'
                    : lastEngine === 'browser_tts'
                      ? 'Offline Fallback'
                      : engineBadge}
        </span>
      </div>

      <div
        className={
          compact
            ? 'flex items-center gap-2 overflow-x-auto pb-1'
            : 'grid grid-cols-1 gap-2 sm:grid-cols-2'
        }
      >
        {presets.map((preset) => {
          const active = selectedPresetId === preset.id;
          const isPreviewing = previewingId === preset.id;
          return (
            <div
              key={preset.id}
              onClick={() => onSelect(preset.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelect(preset.id);
                }
              }}
              className={`group flex cursor-pointer items-center justify-between gap-2.5 rounded-xl border transition ${
                compact ? 'shrink-0 px-3 py-2' : 'px-3.5 py-2.5'
              } ${
                active
                  ? 'border-[#2E7DFF]/70 bg-[#2E7DFF]/16 text-white shadow-[0_0_20px_rgba(46,125,255,0.2)]'
                  : 'border-white/10 bg-[#0B1021]/80 text-slate-300 hover:border-white/25 hover:text-white'
              }`}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{
                    backgroundColor: preset.accentHex,
                    boxShadow: active ? `0 0 12px ${preset.accentHex}` : undefined,
                  }}
                />
                <div className="min-w-0 text-left">
                  <p className="truncate text-xs font-semibold text-[#F5F7FF]">{preset.name}</p>
                  <p className="truncate text-[10px] text-slate-400">{preset.role}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  void handlePreview(preset);
                }}
                aria-label={isPreviewing ? `Stop ${preset.name} preview` : `Preview ${preset.name} voice`}
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition ${
                  isPreviewing
                    ? 'border-rose-400/50 bg-rose-500/20 text-rose-200'
                    : 'border-white/12 bg-[#05070E]/80 text-slate-200 hover:border-[#2E7DFF]/60 hover:text-white'
                }`}
              >
                {isPreviewing ? (
                  <Square className="h-3 w-3" />
                ) : (
                  <Play className="h-3 w-3 translate-x-[0.5px]" />
                )}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
