import {
  Loader2,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Square,
  UserRound,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  SPEECH_SPEED_OPTIONS,
  type SpeechSpeed,
  type UseLearnSpeechReturn,
} from '../../hooks/useLearnSpeech';
import type { UseVoiceToTextReturn } from '../../hooks/useVoiceToText';

interface LearnVoiceControlsProps {
  speech: UseLearnSpeechReturn;
  voiceInput: UseVoiceToTextReturn;
  isTeaching: boolean;
  onStopAndAskVoice: () => void;
  onStartVoiceQuestion: () => void;
  onOpenMyVoice: () => void;
}

export function LearnVoiceControls({
  speech,
  voiceInput,
  isTeaching,
  onStopAndAskVoice,
  onStartVoiceQuestion,
  onOpenMyVoice,
}: LearnVoiceControlsProps) {
  const nextSpeed = () => {
    const idx = SPEECH_SPEED_OPTIONS.indexOf(speech.rate);
    const next: SpeechSpeed = SPEECH_SPEED_OPTIONS[(idx + 1) % SPEECH_SPEED_OPTIONS.length];
    speech.setRate(next);
  };

  if (voiceInput.isListening) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-blue-400/30 bg-blue-500/10 px-3 py-2">
        <div className="flex items-center gap-2.5 text-xs text-blue-100">
          <span className="inline-flex h-2.5 w-2.5 rounded-full bg-blue-400 animate-pulse" />
          <span className="font-medium">
            {voiceInput.hasDetectedSpeech ? 'Listening to your question…' : 'Speak your question…'}
          </span>
          <span className="font-mono text-[11px] text-blue-200 tabular-nums">
            {voiceInput.elapsedSeconds}s
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() =>
              voiceInput.setLanguage(voiceInput.language === 'en-IN' ? 'hi-IN' : 'en-IN')
            }
            className="min-h-[34px] rounded-lg border border-white/15 bg-black/30 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:text-white"
          >
            {voiceInput.language === 'hi-IN' ? 'हिन्दी' : 'EN-IN'}
          </button>

          <button
            type="button"
            onClick={voiceInput.cancelListening}
            aria-label="Cancel voice question"
            className="flex h-[34px] w-[34px] items-center justify-center rounded-lg border border-white/15 text-slate-300 hover:bg-white/10 hover:text-white"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onStopAndAskVoice}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-blue-500 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-400 whitespace-nowrap"
          >
            <Square className="h-3 w-3 fill-current" aria-hidden="true" />
            <span>Stop &amp; Ask</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/8 bg-[#0b0d13] px-3 py-1.5">
      {/* TTS Playback & Custom Voice Controls */}
      <div className="flex flex-wrap items-center gap-1">
        {speech.isSupported ? (
          <>
            <button
              type="button"
              onClick={() => speech.setAutoSpeak(!speech.autoSpeak)}
              aria-label={speech.autoSpeak ? 'Mute automatic voice explanations' : 'Enable automatic voice explanations'}
              title={speech.autoSpeak ? 'Auto-speak ON' : 'Auto-speak OFF'}
              className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-[11px] font-medium transition-colors whitespace-nowrap ${
                speech.autoSpeak
                  ? 'border-blue-400/35 bg-blue-500/12 text-blue-200'
                  : 'border-white/10 text-slate-400 hover:text-white'
              }`}
            >
              {speech.autoSpeak ? (
                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">{speech.autoSpeak ? 'Voice On' : 'Muted'}</span>
            </button>

            <button
              type="button"
              onClick={onOpenMyVoice}
              title="Use your own voice or switch voice style"
              className={`inline-flex h-8 max-w-[140px] items-center gap-1 rounded-lg border px-2 text-[11px] font-medium transition-colors whitespace-nowrap ${
                speech.activeVoiceMode === 'my_match' || speech.activeVoiceMode === 'owner_clone'
                  ? 'border-blue-400/45 bg-blue-500/15 text-blue-100'
                  : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25 hover:text-white'
              }`}
            >
              <UserRound className="h-3.5 w-3.5 shrink-0 text-blue-400" aria-hidden="true" />
              <span className="truncate">{speech.activeVoiceLabel}</span>
            </button>

            {speech.isSynthesizing && (
              <button
                type="button"
                onClick={speech.stop}
                title="Cancel voice loading"
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-blue-400/30 bg-blue-500/10 px-2 text-[11px] text-blue-200"
              >
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                <span className="hidden sm:inline">Preparing…</span>
              </button>
            )}

            {speech.isSpeaking && (
              <>
                <button
                  type="button"
                  onClick={speech.isPaused ? speech.resume : speech.pause}
                  aria-label={speech.isPaused ? 'Resume voice explanation' : 'Pause voice explanation'}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 text-slate-200 hover:bg-white/[0.06] hover:text-white"
                >
                  {speech.isPaused ? (
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={speech.stop}
                  aria-label="Stop speaking"
                  title="Stop speaking"
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 text-slate-200 hover:bg-white/[0.06] hover:text-white"
                >
                  <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                </button>
              </>
            )}

            {speech.activeText && !speech.isSynthesizing && (
              <button
                type="button"
                onClick={speech.replay}
                aria-label="Replay explanation"
                title="Replay explanation"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 text-slate-300 hover:bg-white/[0.06] hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}

            <button
              type="button"
              onClick={nextSpeed}
              aria-label={`Playback speed ${speech.rate}x`}
              title="Change voice playback speed"
              className="h-8 rounded-lg border border-white/10 px-2 font-mono text-[11px] text-slate-300 tabular-nums hover:bg-white/[0.06] hover:text-white"
            >
              {speech.rate}x
            </button>
          </>
        ) : (
          <span className="text-[11px] text-slate-500">Voice playback unavailable in this browser</span>
        )}
      </div>

      {/* Stop & Ask / Voice Question Trigger */}
      <button
        type="button"
        onClick={onStartVoiceQuestion}
        disabled={isTeaching || !voiceInput.isSupported}
        title={
          !voiceInput.isSupported
            ? 'Speech recognition is not supported in this browser (try Chrome, Edge, or Safari)'
            : speech.isSpeaking
              ? 'Stop explanation and ask a voice question'
              : 'Ask CONAN a question by voice'
        }
        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-2.5 text-[11px] font-medium text-slate-100 transition-colors hover:border-blue-400/50 hover:bg-blue-500/12 disabled:opacity-40 whitespace-nowrap"
      >
        <Mic className="h-3.5 w-3.5 text-blue-400" aria-hidden="true" />
        <span>{speech.isSpeaking ? 'Stop & Ask' : 'Ask by Voice'}</span>
      </button>
    </div>
  );
}
