import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  Check,
  Loader2,
  Mic,
  Play,
  Square,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import type { UseLearnSpeechReturn } from '../../hooks/useLearnSpeech';
import { analyzeLearnVoiceSample } from '../../lib/conanLearnClient';
import {
  blobToBase64,
  deleteUserVoiceSampleBlob,
  getUserVoiceSampleBlob,
  saveUserVoiceSampleBlob,
  type CustomVoiceProfile,
  type LearnVoiceMode,
} from '../../lib/customVoiceStore';
import type { LearnLanguage } from '../../types/learn';

const MAX_RECORD_SECONDS = 25;
const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // 4 MB

interface MyVoiceModalProps {
  open: boolean;
  language: LearnLanguage;
  speech: UseLearnSpeechReturn;
  onClose: () => void;
}

function pickRecorderMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return '';
}

export function MyVoiceModal({ open, language, speech, onClose }: MyVoiceModalProps) {
  const [voiceLabel, setVoiceLabel] = useState(speech.voiceProfile?.label || 'My Voice');
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [sampleBlob, setSampleBlob] = useState<Blob | null>(null);
  const [samplePreviewUrl, setSamplePreviewUrl] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const stopRecordingStream = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        track.stop();
      }
      mediaStreamRef.current = null;
    }
    setIsRecording(false);
  }, []);

  // Load previously saved sample when modal opens
  useEffect(() => {
    if (!open) {
      stopRecordingStream();
      return;
    }
    setErrorMessage('');
    setStatusMessage('');
    setVoiceLabel(speech.voiceProfile?.label || 'My Voice');
    let cancelled = false;
    void getUserVoiceSampleBlob().then((blob) => {
      if (cancelled || !blob) return;
      setSampleBlob(blob);
    });
    return () => {
      cancelled = true;
      stopRecordingStream();
    };
  }, [open, speech.voiceProfile?.label, stopRecordingStream]);

  // Manage preview object URL cleanly
  useEffect(() => {
    if (!sampleBlob) {
      setSamplePreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(sampleBlob);
    setSamplePreviewUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [sampleBlob]);

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, open]);

  if (!open) return null;

  const canRecord =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== 'undefined';

  const handleStartRecording = async () => {
    setErrorMessage('');
    setStatusMessage('');
    speech.stop();
    if (!canRecord) {
      setErrorMessage('Microphone recording is not supported here. You can upload an MP3/WAV/M4A file instead.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
        },
      });
      mediaStreamRef.current = stream;
      const mimeType = pickRecorderMimeType();
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      chunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const finalType = recorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: finalType });
        chunksRef.current = [];
        if (mediaStreamRef.current) {
          for (const track of mediaStreamRef.current.getTracks()) {
            track.stop();
          }
          mediaStreamRef.current = null;
        }
        if (blob.size > 0) {
          setSampleBlob(blob);
          setStatusMessage('Voice sample captured. Tap "Match & Activate My Voice" below.');
        }
        setIsRecording(false);
      };

      recorder.start(250);
      setIsRecording(true);
      setRecordSeconds(0);
      const startedAt = Date.now();
      timerRef.current = window.setInterval(() => {
        const elapsed = Math.floor((Date.now() - startedAt) / 1000);
        setRecordSeconds(elapsed);
        if (elapsed >= MAX_RECORD_SECONDS) {
          stopRecordingStream();
        }
      }, 250);
    } catch {
      setErrorMessage('Microphone permission denied. Please allow mic access or upload an audio clip.');
    }
  };

  const handleUploadSample = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMessage('');
    setStatusMessage('');
    if (file.size > MAX_UPLOAD_BYTES) {
      setErrorMessage('Audio file is larger than 4 MB. Please upload a 10–25 second clip.');
      return;
    }
    setSampleBlob(file);
    setStatusMessage(`Loaded "${file.name}". Tap "Match & Activate My Voice" below.`);
  };

  const handleAnalyzeAndActivate = async () => {
    if (!sampleBlob || isAnalyzing) return;
    setErrorMessage('');
    setStatusMessage('');
    setIsAnalyzing(true);
    try {
      const base64 = await blobToBase64(sampleBlob);
      const mimeType = (sampleBlob.type || 'audio/webm').split(';')[0].trim();
      const analyzed = await analyzeLearnVoiceSample({
        audioBase64: base64,
        mimeType,
        label: voiceLabel.trim() || 'My Voice',
      });
      await saveUserVoiceSampleBlob(sampleBlob);
      const nextProfile: CustomVoiceProfile = {
        label: analyzed.label,
        voiceName: analyzed.voiceName,
        stylePrompt: analyzed.stylePrompt,
        summary: analyzed.summary,
        mode: 'my_match',
        hasSample: true,
        sampleUpdatedAtIso: new Date().toISOString(),
      };
      speech.setVoiceProfile(nextProfile);
      setStatusMessage(`Active! ${analyzed.summary}`);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Could not analyze your voice sample. Please retry.',
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleClearProfile = async () => {
    speech.stop();
    await deleteUserVoiceSampleBlob();
    setSampleBlob(null);
    speech.setVoiceProfile(null);
    setStatusMessage('Removed saved voice profile.');
  };

  const handleTestVoice = () => {
    const sampleSentence =
      language === 'hindi'
        ? 'नमस्ते! अब मैं तुम्हारी चुनी हुई आवाज़ में इस टॉपिक को आसान तरीके से समझाऊँगा।'
        : language === 'english'
          ? 'Hi! I am ready to explain your selected topic clearly step by step.'
          : 'Hey! Ab main is topic ko simple aur easy tarike se tumhare liye explain karunga.';
    speech.speak(sampleSentence, language);
  };

  const cloneConfigured = Boolean(speech.voiceStatus?.cloneConfigured);
  const ownerVoiceName = speech.voiceStatus?.ownerVoiceName || 'My Voice';

  const sourceOptions: Array<{
    id: LearnVoiceMode;
    title: string;
    subtitle: string;
    disabled?: boolean;
  }> = [
    ...(cloneConfigured
      ? [
          {
            id: 'owner_clone' as const,
            title: `${ownerVoiceName} (Exact Cloned Voice)`,
            subtitle: 'Uses your server-configured exact cloned voice on every lesson.',
          },
        ]
      : []),
    {
      id: 'my_match',
      title: speech.voiceProfile ? `${speech.voiceProfile.label} (Matched Neural Voice)` : 'My Matched Voice',
      subtitle: speech.voiceProfile
        ? speech.voiceProfile.summary
        : 'Record or upload a 10–25s clip below to match your tone & pacing for free.',
      disabled: !speech.voiceProfile,
    },
    {
      id: 'studio_ai',
      title: 'CONAN Signature Voice (Reference Matched)',
      subtitle: 'Calm, warm conversational male voice tuned to your uploaded reference clip.',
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
      <div className="flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-white/12 bg-[#090c14] text-[#f5f7ff] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          <div>
            <h2 id="my-voice-modal-title" className="text-sm font-semibold text-white">
              My Voice Studio
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Use your own voice instead of the default AI narrator
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close My Voice Studio"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 text-slate-400 hover:bg-white/[0.06] hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="space-y-5 overflow-y-auto px-5 py-4">
          {/* Section 1: Voice Source Picker */}
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
              Active Voice Output
            </p>
            <div className="mt-2 space-y-1.5">
              {sourceOptions.map((opt) => {
                const selected = speech.activeVoiceMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={opt.disabled}
                    onClick={() => speech.setVoiceMode(opt.id)}
                    className={`flex w-full items-start justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                      selected
                        ? 'border-blue-400/60 bg-blue-500/12 text-white'
                        : 'border-white/10 bg-[#0d111c] text-slate-200 hover:border-white/20 disabled:cursor-not-allowed disabled:opacity-45'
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

            {/* Uploaded Reference Voice Preview */}
            <div className="mt-3 rounded-xl border border-white/10 bg-[#0d111c] p-3">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-medium text-slate-200">Uploaded AI Voice Reference</span>
                <span className="text-slate-400">Active baseline</span>
              </div>
              <audio
                controls
                preload="none"
                src="/assets/aistudio/voice-preview_1__3926790e.mp3"
                className="mt-2 h-8 w-full"
              />
            </div>
          </div>

          {/* Section 2: Record or Upload Your Voice Sample */}
          <div className="rounded-xl border border-white/10 bg-[#0d111c] p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-white">Record or Upload Your Voice Sample</p>
              {speech.voiceProfile && (
                <button
                  type="button"
                  onClick={() => void handleClearProfile()}
                  className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] text-slate-400 hover:bg-white/[0.06] hover:text-rose-300"
                >
                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                  <span>Reset</span>
                </button>
              )}
            </div>

            <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
              Speak naturally for 10–20 seconds (e.g. &ldquo;Hello, main CONAN LEARN par simple
              Hinglish mein concepts explain karta hoon…&rdquo;). We analyze your tone and pace to
              match our free neural voice, and you can also record your exact real voice directly on
              any explanation card.
            </p>

            {/* Voice Label */}
            <div className="mt-3">
              <label htmlFor="my-voice-name-input" className="block text-[11px] text-slate-400">
                Voice Name
              </label>
              <input
                id="my-voice-name-input"
                type="text"
                maxLength={36}
                value={voiceLabel}
                onChange={(e) => setVoiceLabel(e.target.value)}
                placeholder="My Voice"
                className="mt-1 h-9 w-full rounded-lg border border-white/12 bg-[#070a11] px-3 text-xs text-white placeholder:text-slate-500 focus:border-blue-400/60 focus:outline-none"
              />
            </div>

            {/* Record / Upload Buttons */}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {isRecording ? (
                <button
                  type="button"
                  onClick={stopRecordingStream}
                  className="inline-flex min-h-[38px] items-center gap-2 rounded-lg bg-rose-500 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-400"
                >
                  <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                  <span>Stop Recording ({recordSeconds}s / {MAX_RECORD_SECONDS}s)</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleStartRecording()}
                  disabled={isAnalyzing}
                  className="inline-flex min-h-[38px] items-center gap-2 rounded-lg bg-blue-500 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-400 disabled:opacity-50"
                >
                  <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Record My Voice</span>
                </button>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept="audio/*"
                onChange={handleUploadSample}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isRecording || isAnalyzing}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-white/25 hover:text-white disabled:opacity-50"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Upload Audio</span>
              </button>
            </div>

            {/* Sample Audio Preview */}
            {samplePreviewUrl && (
              <div className="mt-3 space-y-2.5 rounded-lg border border-white/10 bg-[#070a11] p-3">
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span>Your recorded sample</span>
                  <button
                    type="button"
                    onClick={() => sampleBlob && speech.speakAudioBlob(sampleBlob, 'My voice sample')}
                    className="inline-flex items-center gap-1 text-blue-300 hover:text-blue-200"
                  >
                    <Play className="h-3 w-3" aria-hidden="true" />
                    <span>Quick Play</span>
                  </button>
                </div>
                <audio controls src={samplePreviewUrl} className="h-9 w-full" />

                <button
                  type="button"
                  onClick={() => void handleAnalyzeAndActivate()}
                  disabled={isAnalyzing || isRecording}
                  className="flex min-h-[38px] w-full items-center justify-center gap-2 rounded-lg bg-blue-500 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-400 disabled:opacity-50"
                >
                  {isAnalyzing ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      <span>Matching your voice tone…</span>
                    </>
                  ) : (
                    <span>Match &amp; Activate My Voice</span>
                  )}
                </button>
              </div>
            )}

            {statusMessage && (
              <p className="mt-2.5 text-xs text-emerald-300">{statusMessage}</p>
            )}
            {errorMessage && (
              <p role="alert" className="mt-2.5 text-xs text-rose-300">
                {errorMessage}
              </p>
            )}
          </div>

          {/* Transparent Info on 1-to-1 Exact Voice Cloning & Per-Lesson Real Voice */}
          <div className="rounded-xl border border-white/8 bg-[#0b0e16] px-3.5 py-3 text-[11px] leading-relaxed text-slate-400">
            <p className="font-medium text-slate-200">Want 100% your exact voice?</p>
            <p className="mt-1">
              1. <span className="text-slate-200">Instant &amp; Free:</span> Tap{' '}
              <span className="text-blue-300">Record My Voice</span> on any CONAN explanation card
              to attach and play your exact real voice recording.
            </p>
            {!cloneConfigured && (
              <p className="mt-1">
                2. <span className="text-slate-200">Auto-Speak Every Lesson in Your Exact Clone:</span>{' '}
                Add <code className="text-slate-200">ELEVENLABS_API_KEY</code> and{' '}
                <code className="text-slate-200">ELEVENLABS_VOICE_ID</code> in your server
                environment variables to automatically unlock your exact cloned voice here.
              </p>
            )}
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
