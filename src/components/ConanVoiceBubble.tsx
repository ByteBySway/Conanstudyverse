import { memo, useEffect, useRef, useState } from 'react';
import { Loader2, Sparkles, Square, X } from 'lucide-react';
import {
  VOICE_LANGUAGE_OPTIONS,
  type AudioSampleFrame,
  type VoiceLanguage,
} from '../hooks/useVoiceToText';

interface ConanVoiceBubbleProps {
  phase: 'listening' | 'analyzing';
  elapsedSeconds: number;
  hasDetectedSpeech: boolean;
  language: VoiceLanguage;
  onChangeLanguage: (lang: VoiceLanguage) => void;
  onStopAndAsk: () => void;
  onCancel: () => void;
  sampleAudioFrame: (outBands: Float32Array) => AudioSampleFrame;
}

interface PulseRipple {
  radius: number;
  alpha: number;
  hue: 'violet' | 'cyan';
  speed: number;
}

function formatTimer(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export const ConanVoiceBubble = memo(function ConanVoiceBubble({
  phase,
  elapsedSeconds,
  hasDetectedSpeech,
  language,
  onChangeLanguage,
  onStopAndAsk,
  onCancel,
  sampleAudioFrame,
}: ConanVoiceBubbleProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [liveSpeaking, setLiveSpeaking] = useState(false);

  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const sampleRef = useRef(sampleAudioFrame);
  sampleRef.current = sampleAudioFrame;

  // Escape key cancels listening cleanly
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && phaseRef.current === 'listening') {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onCancel]);

  // 60fps Signature CONAN Orbital Resonance Canvas Animation
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const LOGICAL_SIZE = 232;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = LOGICAL_SIZE * dpr;
    canvas.height = LOGICAL_SIZE * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const cx = LOGICAL_SIZE / 2;
    const cy = LOGICAL_SIZE / 2;
    const BAND_COUNT = 28;
    const rawBands = new Float32Array(BAND_COUNT);
    const smoothBands = new Float32Array(BAND_COUNT);
    const ripples: PulseRipple[] = [];

    let smoothLevel = 0;
    let lastRippleAt = 0;
    let lastSpeakingUiSync = 0;
    let speakingUiState = false;
    let rafId = 0;

    const drawClosedSmoothRing = (
      points: Array<{ x: number; y: number }>,
      strokeStyle: string | CanvasGradient,
      lineWidth: number,
      fillStyle?: string | CanvasGradient,
    ) => {
      const n = points.length;
      if (n < 3) return;
      ctx.beginPath();
      const firstMidX = (points[n - 1].x + points[0].x) / 2;
      const firstMidY = (points[n - 1].y + points[0].y) / 2;
      ctx.moveTo(firstMidX, firstMidY);
      for (let i = 0; i < n; i += 1) {
        const curr = points[i];
        const next = points[(i + 1) % n];
        const midX = (curr.x + next.x) / 2;
        const midY = (curr.y + next.y) / 2;
        ctx.quadraticCurveTo(curr.x, curr.y, midX, midY);
      }
      ctx.closePath();
      if (fillStyle) {
        ctx.fillStyle = fillStyle;
        ctx.fill();
      }
      ctx.strokeStyle = strokeStyle;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
    };

    const drawFourPointStar = (
      x: number,
      y: number,
      outerR: number,
      innerR: number,
      rotation: number,
    ) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rotation);
      ctx.beginPath();
      for (let i = 0; i < 8; i += 1) {
        const angle = (i * Math.PI) / 4;
        const r = i % 2 === 0 ? outerR : innerR;
        const px = Math.cos(angle) * r;
        const py = Math.sin(angle) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      const starGrad = ctx.createRadialGradient(0, 0, 1, 0, 0, outerR);
      starGrad.addColorStop(0, '#ffffff');
      starGrad.addColorStop(0.55, '#ddd6fe');
      starGrad.addColorStop(1, '#818cf8');
      ctx.fillStyle = starGrad;
      ctx.shadowColor = 'rgba(139, 92, 246, 0.9)';
      ctx.shadowBlur = 18;
      ctx.fill();
      ctx.restore();
    };

    const renderFrame = (nowMs: number) => {
      const t = nowMs * 0.001;
      const isAnalyzing = phaseRef.current === 'analyzing';

      let targetLevel = 0;
      if (isAnalyzing) {
        targetLevel = 0.42 + 0.16 * Math.sin(t * 5.2);
        for (let i = 0; i < BAND_COUNT; i += 1) {
          rawBands[i] = 0.25 + 0.35 * Math.sin(t * 6.4 + i * 0.48);
        }
      } else {
        const sample = sampleRef.current(rawBands);
        targetLevel = sample.level;
        if (nowMs - lastSpeakingUiSync > 140) {
          lastSpeakingUiSync = nowMs;
          if (sample.isSpeaking !== speakingUiState) {
            speakingUiState = sample.isSpeaking;
            setLiveSpeaking(sample.isSpeaking);
          }
        }
      }

      smoothLevel += (targetLevel - smoothLevel) * (targetLevel > smoothLevel ? 0.28 : 0.12);
      for (let i = 0; i < BAND_COUNT; i += 1) {
        const target = rawBands[i];
        smoothBands[i] += (target - smoothBands[i]) * (target > smoothBands[i] ? 0.32 : 0.14);
      }

      // Emit organic vocal shockwave ripples on voice bursts
      if (!isAnalyzing && smoothLevel > 0.22 && nowMs - lastRippleAt > 420) {
        lastRippleAt = nowMs;
        ripples.push({
          radius: 44 + smoothLevel * 12,
          alpha: Math.min(0.65, 0.3 + smoothLevel * 0.4),
          hue: ripples.length % 2 === 0 ? 'violet' : 'cyan',
          speed: 0.9 + smoothLevel * 1.15,
        });
      }

      ctx.clearRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);

      // 1. Deep ambient cosmic glow behind the core
      const ambientR = 66 + smoothLevel * 38 + Math.sin(t * 2.1) * 4;
      const ambientGrad = ctx.createRadialGradient(cx, cy, 8, cx, cy, ambientR);
      if (isAnalyzing) {
        ambientGrad.addColorStop(0, 'rgba(34, 211, 238, 0.34)');
        ambientGrad.addColorStop(0.5, 'rgba(99, 102, 241, 0.18)');
        ambientGrad.addColorStop(1, 'rgba(6, 9, 20, 0)');
      } else {
        ambientGrad.addColorStop(0, `rgba(139, 92, 246, ${0.24 + smoothLevel * 0.34})`);
        ambientGrad.addColorStop(0.52, `rgba(56, 189, 248, ${0.09 + smoothLevel * 0.18})`);
        ambientGrad.addColorStop(1, 'rgba(6, 9, 20, 0)');
      }
      ctx.fillStyle = ambientGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, ambientR, 0, Math.PI * 2);
      ctx.fill();

      // 2. Expanding vocal shockwave ripples
      for (let i = ripples.length - 1; i >= 0; i -= 1) {
        const rp = ripples[i];
        rp.radius += rp.speed;
        rp.alpha *= 0.968;
        if (rp.alpha < 0.02 || rp.radius > LOGICAL_SIZE * 0.48) {
          ripples.splice(i, 1);
          continue;
        }
        ctx.beginPath();
        ctx.arc(cx, cy, rp.radius, 0, Math.PI * 2);
        ctx.strokeStyle =
          rp.hue === 'cyan'
            ? `rgba(34, 211, 238, ${rp.alpha.toFixed(3)})`
            : `rgba(167, 139, 250, ${rp.alpha.toFixed(3)})`;
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }

      // 3. Three signature concentric voice-reactive harmonic aurora rings
      const ringConfigs = [
        {
          baseRadius: isAnalyzing ? 52 : 54 + smoothLevel * 12,
          amp: isAnalyzing ? 6 : 7 + smoothLevel * 26,
          speed: isAnalyzing ? 3.2 : 1.15,
          phaseOffset: 0,
          colorA: 'rgba(139, 92, 246, 0.92)',
          colorB: 'rgba(34, 211, 238, 0.78)',
          fill: `rgba(99, 102, 241, ${0.09 + smoothLevel * 0.09})`,
          width: 2.2,
        },
        {
          baseRadius: isAnalyzing ? 44 : 46 + smoothLevel * 8,
          amp: isAnalyzing ? 5 : 5 + smoothLevel * 19,
          speed: isAnalyzing ? -2.6 : -0.9,
          phaseOffset: 2.1,
          colorA: 'rgba(56, 189, 248, 0.85)',
          colorB: 'rgba(192, 132, 252, 0.8)',
          fill: undefined,
          width: 1.75,
        },
        {
          baseRadius: isAnalyzing ? 62 : 63 + smoothLevel * 16,
          amp: isAnalyzing ? 8 : 4 + smoothLevel * 20,
          speed: isAnalyzing ? 2.1 : 0.65,
          phaseOffset: 4.2,
          colorA: 'rgba(167, 139, 250, 0.46)',
          colorB: 'rgba(99, 102, 241, 0.34)',
          fill: undefined,
          width: 1.2,
        },
      ];

      for (const ring of ringConfigs) {
        const pts: Array<{ x: number; y: number }> = [];
        for (let i = 0; i < BAND_COUNT; i += 1) {
          const angle = (i / BAND_COUNT) * Math.PI * 2 + t * ring.speed * 0.35;
          const bandVal = smoothBands[i];
          const organicRipple =
            Math.sin(angle * 3 + t * ring.speed + ring.phaseOffset) * 0.55 +
            Math.cos(angle * 5 - t * ring.speed * 0.8) * 0.45;
          const radius =
            ring.baseRadius +
            organicRipple * (isAnalyzing ? 4.5 : 3.2 + smoothLevel * 7) +
            bandVal * ring.amp;
          pts.push({
            x: cx + Math.cos(angle) * radius,
            y: cy + Math.sin(angle) * radius,
          });
        }
        const grad = ctx.createLinearGradient(
          cx - ring.baseRadius,
          cy - ring.baseRadius,
          cx + ring.baseRadius,
          cy + ring.baseRadius,
        );
        grad.addColorStop(0, ring.colorA);
        grad.addColorStop(1, ring.colorB);
        drawClosedSmoothRing(pts, grad, ring.width, ring.fill);
      }

      // 4. Orbiting micro plasma sparks reacting to voice energy
      const sparkCount = 6;
      for (let s = 0; s < sparkCount; s += 1) {
        const orbitAngle =
          t * (isAnalyzing ? 2.8 : 0.85 + smoothLevel * 1.4) + (s * Math.PI * 2) / sparkCount;
        const orbitR =
          (isAnalyzing ? 58 : 42 + (s % 3) * 14 + smoothLevel * 20) +
          Math.sin(t * 3 + s) * 3;
        const sx = cx + Math.cos(orbitAngle) * orbitR;
        const sy = cy + Math.sin(orbitAngle) * orbitR;
        const dotR = 1.6 + smoothLevel * 1.8;
        ctx.beginPath();
        ctx.arc(sx, sy, dotR, 0, Math.PI * 2);
        ctx.fillStyle = s % 2 === 0 ? 'rgba(34, 211, 238, 0.9)' : 'rgba(221, 214, 254, 0.92)';
        ctx.fill();
      }

      // 5. Central luminous obsidian sphere + CONAN 4-point star core
      const coreR = 27 + smoothLevel * 5.5 + Math.sin(t * 2.8) * 1.2;
      const coreGrad = ctx.createRadialGradient(cx - 5, cy - 6, 2, cx, cy, coreR);
      coreGrad.addColorStop(0, isAnalyzing ? '#1e293b' : '#1e1b4b');
      coreGrad.addColorStop(0.7, '#090d1f');
      coreGrad.addColorStop(1, '#040610');
      ctx.beginPath();
      ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
      ctx.fillStyle = coreGrad;
      ctx.fill();
      ctx.strokeStyle = isAnalyzing
        ? 'rgba(34, 211, 238, 0.7)'
        : `rgba(167, 139, 250, ${0.45 + smoothLevel * 0.5})`;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      const starOuter = 11 + smoothLevel * 6.5 + Math.sin(t * 3.5) * 0.8;
      const starInner = starOuter * 0.34;
      const starRotation = isAnalyzing ? t * 2.4 : Math.sin(t * 0.9) * 0.22;
      drawFourPointStar(cx, cy, starOuter, starInner, starRotation);

      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const isAnalyzing = phase === 'analyzing';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isAnalyzing ? 'Analyzing voice question' : 'CONAN AI Voice Listening'}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 px-3 pb-5 backdrop-blur-md sm:items-center sm:pb-0"
    >
      <div className="relative w-full max-w-sm overflow-hidden rounded-[32px] border border-indigo-400/30 bg-[#070a18]/95 p-5 shadow-[0_24px_80px_rgba(3,5,15,0.85),0_0_48px_rgba(124,107,242,0.22)]">
        {/* Top subtle aurora rim */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-violet-400/70 to-transparent"
        />

        {/* Header: Live acoustic indicator + Language switcher */}
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1">
            {isAnalyzing ? (
              <Sparkles className="h-3.5 w-3.5 animate-pulse text-cyan-300" aria-hidden="true" />
            ) : (
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-violet-400 opacity-80" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-cyan-400" />
              </span>
            )}
            <span className="text-[11px] font-semibold tracking-wider text-slate-200 uppercase">
              {isAnalyzing ? 'Refining' : 'Conan Voice'}
            </span>
            {!isAnalyzing && (
              <span className="font-mono-tabular text-[11px] text-indigo-300">
                {formatTimer(elapsedSeconds)}
              </span>
            )}
          </div>

          {!isAnalyzing ? (
            <div
              className="inline-flex items-center rounded-full border border-white/12 bg-black/40 p-0.5"
              role="group"
              aria-label="Voice recognition language"
            >
              {VOICE_LANGUAGE_OPTIONS.map((opt) => (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => onChangeLanguage(opt.code)}
                  title={opt.label}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    language === opt.code
                      ? 'bg-indigo-500 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {opt.shortLabel}
                </button>
              ))}
            </div>
          ) : (
            <span className="text-[11px] font-medium text-cyan-300">AI Analysis</span>
          )}
        </div>

        {/* Center: Unique Voice-Reactive Orbital Resonance Canvas (No raw text clutter) */}
        <div className="my-4 flex flex-col items-center justify-center">
          <canvas
            ref={canvasRef}
            className="h-[232px] w-[232px] select-none"
            aria-hidden="true"
          />

          <div className="mt-1 text-center">
            <p className="text-base font-semibold tracking-tight text-white">
              {isAnalyzing
                ? 'Analyzing wordings & fixing mistakes…'
                : liveSpeaking
                  ? 'Hearing your voice…'
                  : hasDetectedSpeech
                    ? 'Listening… keep speaking or tap Stop'
                    : 'Listening… speak your question'}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              {isAnalyzing
                ? 'Converting spoken terms cleanly and generating your answer.'
                : 'Mic stays active through pauses until you stop it.'}
            </p>
          </div>
        </div>

        {/* Bottom Controls: Cancel & Explicit Stop-and-Ask */}
        <div className="mt-5 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={isAnalyzing}
            className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-2xl border border-white/12 bg-white/[0.04] px-4 text-sm font-medium text-slate-300 transition-colors hover:bg-white/[0.09] hover:text-white disabled:opacity-40"
          >
            <X className="h-4 w-4" aria-hidden="true" />
            <span>Cancel</span>
          </button>

          <button
            type="button"
            onClick={onStopAndAsk}
            disabled={isAnalyzing}
            className="inline-flex min-h-[46px] flex-[1.45] items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-indigo-500 via-violet-500 to-cyan-500 px-5 text-sm font-semibold text-white shadow-[0_8px_28px_rgba(124,107,242,0.45)] transition-all hover:brightness-110 active:scale-[0.99] disabled:opacity-75"
          >
            {isAnalyzing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Refining…</span>
              </>
            ) : (
              <>
                <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                <span>Stop &amp; Ask</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
});
