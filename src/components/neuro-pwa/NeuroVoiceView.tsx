import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Presentation,
  Repeat,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { NeuroOrb } from './NeuroOrb';
import { VoicePresetPicker } from './VoicePresetPicker';
import {
  createBrowserSttEngine,
  createHybridTtsEngine,
  refineNeuroVoiceInput,
  type SttEngine,
  type TtsEngine,
} from '../../lib/neuro/voiceEngines';
import { sendNeuroChatStream } from '../../lib/neuro/neuroApi';
import type {
  NeuroBoardPayload,
  NeuroLanguage,
  NeuroMemoryItem,
  NeuroMessage,
  NeuroOrbState,
  NeuroPreferences,
} from '../../lib/neuro/types';

interface NeuroVoiceViewProps {
  prefs: NeuroPreferences;
  memories: NeuroMemoryItem[];
  messages: NeuroMessage[];
  isGuest: boolean;
  onUpdatePrefs: (patch: Partial<NeuroPreferences>) => void;
  onAppendVoiceTurn: (userText: string, assistantText: string, board: NeuroBoardPayload | null) => void;
  onOpenBoard: () => void;
}

const LANGUAGE_LABELS: Record<NeuroLanguage, string> = {
  hinglish: 'Hinglish',
  'en-IN': 'English (IN)',
  'hi-IN': 'हिन्दी',
};

export function NeuroVoiceView({
  prefs,
  memories,
  messages,
  isGuest,
  onUpdatePrefs,
  onAppendVoiceTurn,
  onOpenBoard,
}: NeuroVoiceViewProps) {
  const [orbState, setOrbState] = useState<NeuroOrbState>('idle');
  const [liveTranscript, setLiveTranscript] = useState('');
  const [spokenReply, setSpokenReply] = useState('');
  const [statusError, setStatusError] = useState('');
  const [muted, setMuted] = useState(!prefs.autoSpeakVoiceReplies);
  const [continuous, setContinuous] = useState(prefs.continuousVoiceMode);
  const [sttSupported, setSttSupported] = useState(true);

  const sttRef = useRef<SttEngine | null>(null);
  const ttsRef = useRef<TtsEngine | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);
  const continuousRef = useRef(continuous);
  const mutedRef = useRef(muted);
  const prefsRef = useRef(prefs);
  const messagesRef = useRef(messages);

  continuousRef.current = continuous;
  mutedRef.current = muted;
  prefsRef.current = prefs;
  messagesRef.current = messages;

  useEffect(() => {
    mountedRef.current = true;
    const stt = createBrowserSttEngine();
    const tts = createHybridTtsEngine();
    sttRef.current = stt;
    ttsRef.current = tts;
    setSttSupported(stt.supported);

    return () => {
      mountedRef.current = false;
      stt.abort();
      tts.stop();
      abortRef.current?.abort();
    };
  }, []);

  const stopAll = useCallback(() => {
    sttRef.current?.abort();
    ttsRef.current?.stop();
    abortRef.current?.abort();
    abortRef.current = null;
    if (mountedRef.current) setOrbState('idle');
  }, []);

  const startListeningRef = useRef<() => void>(() => {});

  const handleFinalTranscript = useCallback(
    async (rawText: string) => {
      const cleaned = rawText.trim();
      if (!cleaned || !mountedRef.current) {
        if (mountedRef.current) setOrbState('idle');
        return;
      }

      setOrbState('thinking');
      setStatusError('');
      setSpokenReply('');

      try {
        const refined = await refineNeuroVoiceInput(
          cleaned,
          prefsRef.current.selectedClass,
          prefsRef.current.board,
          prefsRef.current.language,
        );
        if (!mountedRef.current) return;
        setLiveTranscript(refined);

        const controller = new AbortController();
        abortRef.current = controller;

        const reply = await sendNeuroChatStream({
          history: messagesRef.current,
          prompt: refined,
          prefs: prefsRef.current,
          memories,
          isGuest,
          voiceMode: true,
          includeBoard: false,
          signal: controller.signal,
          onDelta: (partial) => {
            if (mountedRef.current) setSpokenReply(partial);
          },
        });

        if (!mountedRef.current) return;
        setSpokenReply(reply.text);
        onAppendVoiceTurn(refined, reply.text, reply.board);

        if (!mutedRef.current && ttsRef.current) {
          setOrbState('speaking');
          await ttsRef.current.speak({
            text: reply.text,
            language: prefsRef.current.language,
            preferNeural: prefsRef.current.useNeuralTtsWhenAvailable,
            presetId: prefsRef.current.voicePresetId,
            onStart: () => {
              if (mountedRef.current) setOrbState('speaking');
            },
            onEnd: () => {
              if (!mountedRef.current) return;
              setOrbState('idle');
              if (continuousRef.current) {
                window.setTimeout(() => {
                  if (mountedRef.current && continuousRef.current) {
                    startListeningRef.current();
                  }
                }, 380);
              }
            },
            onError: (msg) => {
              if (mountedRef.current) {
                setStatusError(msg);
                setOrbState('idle');
              }
            },
          });
        } else {
          setOrbState('idle');
        }
      } catch (err) {
        if (!mountedRef.current) return;
        if ((err as { name?: string })?.name === 'AbortError') {
          setOrbState('idle');
          return;
        }
        setStatusError(
          err instanceof Error ? err.message : 'Unable to reach CONAN NEURO right now.',
        );
        setOrbState('idle');
      } finally {
        abortRef.current = null;
      }
    },
    [isGuest, memories, onAppendVoiceTurn],
  );

  const startListening = useCallback(() => {
    // Barge-in: immediately interrupt any active TTS or streaming response before listening
    ttsRef.current?.stop();
    abortRef.current?.abort();
    abortRef.current = null;

    if (!sttRef.current?.supported) {
      setStatusError(
        'Web Speech recognition is not supported in this browser. Open in Chrome/Edge on Android or desktop, or use Chat mode.',
      );
      return;
    }

    setStatusError('');
    setLiveTranscript('');
    setOrbState('listening');

    let capturedFinal = '';
    sttRef.current.start(prefsRef.current.language, {
      onInterim: (text) => {
        capturedFinal = text;
        if (mountedRef.current) setLiveTranscript(text);
      },
      onFinal: (finalText) => {
        capturedFinal = finalText;
      },
      onError: (msg) => {
        if (!mountedRef.current) return;
        setStatusError(msg);
        setOrbState('idle');
      },
      onEnd: () => {
        if (!mountedRef.current) return;
        if (capturedFinal.trim()) {
          void handleFinalTranscript(capturedFinal);
        } else {
          setOrbState('idle');
        }
      },
    });
  }, [handleFinalTranscript]);

  startListeningRef.current = startListening;

  const togglePrimaryMic = () => {
    if (orbState === 'listening') {
      sttRef.current?.stop();
    } else if (orbState === 'speaking' || orbState === 'thinking') {
      // Interruptible barge-in: tap orb to cut off AI & speak immediately
      startListening();
    } else {
      startListening();
    }
  };

  const stateLabel =
    orbState === 'listening'
      ? 'Listening… tap to finish'
      : orbState === 'thinking'
        ? 'Thinking… tap to interrupt'
        : orbState === 'speaking'
          ? 'Speaking… tap to interrupt'
          : 'Tap the orb to speak';

  return (
    <div className="mx-auto flex h-full w-full max-w-2xl flex-col items-center justify-between gap-6 px-4 pb-8 pt-6">
      {/* Top Language Selector */}
      <div className="flex flex-wrap items-center justify-center gap-2">
        {(Object.keys(LANGUAGE_LABELS) as NeuroLanguage[]).map((lang) => (
          <button
            key={lang}
            type="button"
            onClick={() => onUpdatePrefs({ language: lang })}
            className={`rounded-xl border px-3.5 py-1.5 text-xs font-medium transition ${
              prefs.language === lang
                ? 'border-[#2E7DFF]/70 bg-[#2E7DFF]/18 text-white'
                : 'border-white/10 bg-[#0B1021]/80 text-slate-300 hover:border-white/20 hover:text-white'
            }`}
          >
            {LANGUAGE_LABELS[lang]}
          </button>
        ))}
      </div>

      {/* Central Orb & Live Transcript */}
      <div className="flex w-full flex-1 flex-col items-center justify-center text-center">
        <NeuroOrb
          state={orbState}
          size="lg"
          onClick={togglePrimaryMic}
          ariaLabel={stateLabel}
        />
        <p className="mt-5 text-xs font-semibold uppercase tracking-[0.2em] text-[#60A5FA]">
          {stateLabel}
        </p>

        <div className="mt-5 min-h-[120px] w-full max-w-lg space-y-3 rounded-2xl border border-white/10 bg-[#0B1021]/80 p-4 text-left backdrop-blur-md">
          {liveTranscript ? (
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                You
              </p>
              <p className="mt-1 text-sm text-[#F5F7FF]">{liveTranscript}</p>
            </div>
          ) : (
            <p className="text-center text-sm text-slate-400">
              Ask naturally — e.g. &ldquo;Bhai Ohm&apos;s law ek minute mein samjha de&rdquo; or
              &ldquo;Help me plan my evening revision.&rdquo;
            </p>
          )}

          {spokenReply && (
            <div className="border-t border-white/10 pt-3">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#A78BFA]">
                CONAN NEURO
              </p>
              <p className="mt-1 text-sm leading-relaxed text-slate-200">{spokenReply}</p>
            </div>
          )}

          {statusError && (
            <p className="rounded-xl border border-amber-400/25 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
              {statusError}
            </p>
          )}

          {!sttSupported && !statusError && (
            <p className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs text-slate-300">
              Voice capture needs Web Speech API support (Chrome / Edge / Android Chrome). You can
              still listen to replies or type in Chat.
            </p>
          )}
        </div>
      </div>

      {/* Voice Presets Strip */}
      <div className="w-full max-w-xl">
        <VoicePresetPicker
          selectedPresetId={prefs.voicePresetId}
          language={prefs.language}
          preferNeural={prefs.useNeuralTtsWhenAvailable}
          compact
          onSelect={(id) => onUpdatePrefs({ voicePresetId: id })}
        />
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => {
            const next = !muted;
            setMuted(next);
            if (next) ttsRef.current?.stop();
            onUpdatePrefs({ autoSpeakVoiceReplies: !next });
          }}
          aria-label={muted ? 'Unmute voice replies' : 'Mute voice replies'}
          className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-medium transition ${
            muted
              ? 'border-amber-400/35 bg-amber-500/12 text-amber-200'
              : 'border-white/12 bg-[#0B1021] text-slate-200 hover:border-white/25'
          }`}
        >
          {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          <span>{muted ? 'Muted' : 'Voice On'}</span>
        </button>

        <button
          type="button"
          onClick={togglePrimaryMic}
          className={`inline-flex h-12 w-12 items-center justify-center rounded-full text-white shadow-lg transition ${
            orbState === 'listening'
              ? 'bg-rose-500 hover:bg-rose-400'
              : 'bg-gradient-to-r from-[#2E7DFF] to-[#7C3AED] hover:brightness-110'
          }`}
          aria-label={orbState === 'listening' ? 'Stop listening' : 'Start listening'}
        >
          {orbState === 'listening' ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
        </button>

        {(orbState === 'speaking' || orbState === 'thinking') && (
          <button
            type="button"
            onClick={stopAll}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/35 bg-rose-500/12 px-3.5 py-2.5 text-xs font-medium text-rose-200 hover:bg-rose-500/20"
          >
            <Square className="h-3.5 w-3.5" />
            <span>Stop</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            const next = !continuous;
            setContinuous(next);
            onUpdatePrefs({ continuousVoiceMode: next });
          }}
          className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium transition ${
            continuous
              ? 'border-[#7C3AED]/60 bg-[#7C3AED]/20 text-white'
              : 'border-white/12 bg-[#0B1021] text-slate-300 hover:border-white/25'
          }`}
        >
          <Repeat className="h-3.5 w-3.5" />
          <span>Continuous</span>
        </button>

        <button
          type="button"
          onClick={onOpenBoard}
          className="inline-flex items-center gap-2 rounded-xl border border-white/12 bg-[#0B1021] px-3.5 py-2.5 text-xs font-medium text-slate-300 hover:border-[#2E7DFF]/45 hover:text-white"
        >
          <Presentation className="h-3.5 w-3.5" />
          <span>Board</span>
        </button>
      </div>
    </div>
  );
}
